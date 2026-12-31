// Cloudflare Pages Function: /api/demo-auth
// Owner-only Custom Demo Account manager (Max 12h auto-expire, salted SHA-256 passwords)
// + Demo Account Login / Validation enforcing strict 1 Mobile + 1 Desktop binding.

import {
  AuthEnv,
  MAX_DEMO_DURATION_MS,
  NO_STORE_HEADERS,
  evaluateDeviceSlotBinding,
  generateSaltHex,
  hashPasswordSaltedSha256,
  isSameOriginRequest,
  normalizeSlotState,
  readSupabaseInternalJson,
  resolveAuthSigningSecret,
  resolveVerifiedDeviceType,
  signHmacToken,
  verifyHmacToken,
  verifyOwnerAdminBearer,
  verifyPasswordSaltedSha256,
  writeSupabaseInternalJson,
} from './_deviceAuth';

interface KvNamespaceLike {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

interface DemoEnv extends AuthEnv {
  ASIAFLIX_DEMO_KV?: KvNamespaceLike;
}

interface PagesContext {
  request: Request;
  env?: DemoEnv;
}

export interface StoredDemoAccount {
  email: string;
  passwordHash: string;
  salt: string;
  note: string;
  createdAt: number;
  expiresAt: number;
  boundMobileDeviceId: string | null;
  boundDesktopDeviceId: string | null;
  revoked: boolean;
}

const DEMO_ACCOUNTS_HEADING = '__DEMO_ACCOUNTS__';

function toPublicDemoAccount(acc: StoredDemoAccount) {
  const slots = normalizeSlotState(acc);
  return {
    email: acc.email,
    note: acc.note || '',
    createdAt: acc.createdAt,
    expiresAt: acc.expiresAt,
    boundMobileDeviceId: slots.boundMobileDeviceId,
    boundDesktopDeviceId: slots.boundDesktopDeviceId,
    revoked: Boolean(acc.revoked),
    isExpired: Boolean(acc.revoked || Date.now() >= acc.expiresAt),
  };
}

async function readAllDemoAccounts(env?: DemoEnv): Promise<{ rowId: string | null; map: Record<string, StoredDemoAccount> }> {
  const { rowId, value } = await readSupabaseInternalJson<Record<string, StoredDemoAccount>>(env, DEMO_ACCOUNTS_HEADING);
  const map: Record<string, StoredDemoAccount> = {};
  const now = Date.now();
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (v && typeof v.email === 'string' && typeof v.passwordHash === 'string' && typeof v.salt === 'string') {
        // Keep recently expired entries up to 24h for audit visibility, prune older
        if (now - (v.expiresAt || 0) < 24 * 60 * 60 * 1000) {
          map[k.toLowerCase()] = v;
        }
      }
    }
  }
  return { rowId, map };
}

async function saveDemoAccountKv(env: DemoEnv | undefined, acc: StoredDemoAccount): Promise<void> {
  if (!env?.ASIAFLIX_DEMO_KV) return;
  try {
    const ttlSec = Math.max(60, Math.min(12 * 3600, Math.ceil((acc.expiresAt - Date.now()) / 1000)));
    await env.ASIAFLIX_DEMO_KV.put(`demo:${acc.email}`, JSON.stringify(acc), { expirationTtl: ttlSec });
  } catch {
    // Non-fatal; Supabase store is primary source of truth
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  if (!isSameOriginRequest(context.request, reqUrl)) {
    return Response.json(
      { ok: false, code: 'ORIGIN_BLOCKED', error: 'Same-origin request required.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return Response.json(
      { ok: false, code: 'INVALID_JSON', error: 'Invalid request body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
  const ua = context.request.headers.get('user-agent') || '';
  const secret = resolveAuthSigningSecret(context.env, reqUrl.hostname.toLowerCase());

  // =====================================================================
  // OWNER-ONLY ADMIN ACTIONS (Create / List / Revoke / Reset Devices)
  // =====================================================================
  if (action === 'list' || action === 'create' || action === 'revoke' || action === 'reset_devices') {
    const ownerCheck = await verifyOwnerAdminBearer(context.request, context.env);
    if (!ownerCheck.ok) {
      return Response.json(
        { ok: false, code: 'OWNER_ONLY', error: ownerCheck.error },
        { status: ownerCheck.status, headers: NO_STORE_HEADERS }
      );
    }

    const { rowId, map } = await readAllDemoAccounts(context.env);

    if (action === 'list') {
      const accounts = Object.values(map)
        .map(toPublicDemoAccount)
        .sort((a, b) => b.createdAt - a.createdAt);
      return Response.json({ ok: true, accounts }, { status: 200, headers: NO_STORE_HEADERS });
    }

    if (action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
      const rawHours = Number(body.durationHours);
      const allowedHours = rawHours === 1 || rawHours === 3 || rawHours === 6 || rawHours === 12 ? rawHours : 12;
      const durationMs = Math.min(MAX_DEMO_DURATION_MS, Math.max(60 * 60 * 1000, allowedHours * 60 * 60 * 1000));

      if (!email || email.length < 3) {
        return Response.json(
          { ok: false, code: 'INVALID_EMAIL', error: 'Please enter a valid demo email or login ID.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!password || password.length < 4) {
        return Response.json(
          { ok: false, code: 'INVALID_PASSWORD', error: 'Please enter a password (at least 4 characters).' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const now = Date.now();
      const salt = generateSaltHex(16);
      const passwordHash = await hashPasswordSaltedSha256(password, salt);
      const account: StoredDemoAccount = {
        email,
        passwordHash,
        salt,
        note,
        createdAt: now,
        expiresAt: now + durationMs,
        boundMobileDeviceId: null,
        boundDesktopDeviceId: null,
        revoked: false,
      };
      map[email] = account;
      const saved = await writeSupabaseInternalJson(context.env, DEMO_ACCOUNTS_HEADING, rowId, map);
      await saveDemoAccountKv(context.env, account);
      if (!saved) {
        return Response.json(
          { ok: false, code: 'STORAGE_ERROR', error: 'Failed to save demo account. Please retry.' },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }
      return Response.json(
        { ok: true, account: toPublicDemoAccount(account) },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const targetEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const existing = map[targetEmail];
    if (!existing) {
      return Response.json(
        { ok: false, code: 'NOT_FOUND', error: 'Demo account not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'revoke') {
      existing.revoked = true;
      existing.expiresAt = Math.min(existing.expiresAt, Date.now());
      map[targetEmail] = existing;
      await writeSupabaseInternalJson(context.env, DEMO_ACCOUNTS_HEADING, rowId, map);
      if (context.env?.ASIAFLIX_DEMO_KV) {
        try {
          await context.env.ASIAFLIX_DEMO_KV.delete(`demo:${targetEmail}`);
        } catch {
          // ignore
        }
      }
      return Response.json(
        { ok: true, account: toPublicDemoAccount(existing) },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    // action === 'reset_devices'
    const scope = typeof body.scope === 'string' ? body.scope.trim().toLowerCase() : typeof body.slot === 'string' ? body.slot.trim().toLowerCase() : 'both';
    if (scope === 'mobile' || scope === 'both') existing.boundMobileDeviceId = null;
    if (scope === 'desktop' || scope === 'both') existing.boundDesktopDeviceId = null;
    map[targetEmail] = existing;
    await writeSupabaseInternalJson(context.env, DEMO_ACCOUNTS_HEADING, rowId, map);
    await saveDemoAccountKv(context.env, existing);
    return Response.json(
      { ok: true, account: toPublicDemoAccount(existing) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // =====================================================================
  // PUBLIC DEMO ACCOUNT LOGIN (ZERO VERIFICATION, STRICT 1M + 1D)
  // =====================================================================
  if (action === 'login') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 128) : '';

    if (!email || !password) {
      return Response.json(
        { ok: false, code: 'MISSING_CREDENTIALS', error: 'Please enter both Demo Email and Password.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (!deviceId) {
      return Response.json(
        { ok: false, code: 'MISSING_DEVICE_ID', error: 'Device identifier missing. Please reload the app.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const deviceCheck = resolveVerifiedDeviceType(body.deviceType, ua);
    if (!deviceCheck.ok) {
      return Response.json(
        { ok: false, code: deviceCheck.code, error: deviceCheck.message },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const { deviceType } = deviceCheck;

    const { rowId, map } = await readAllDemoAccounts(context.env);
    const account = map[email];
    if (!account) {
      return Response.json(
        { ok: false, code: 'INVALID_DEMO_CREDENTIALS', error: 'Invalid Demo Email or Password.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const passOk = await verifyPasswordSaltedSha256(password, account.salt, account.passwordHash);
    if (!passOk) {
      return Response.json(
        { ok: false, code: 'INVALID_DEMO_CREDENTIALS', error: 'Invalid Demo Email or Password.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (account.revoked || Date.now() >= account.expiresAt) {
      return Response.json(
        { ok: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const slotRes = evaluateDeviceSlotBinding(account, deviceId, deviceType);
    if (!slotRes.ok) {
      return Response.json(
        { ok: false, code: slotRes.code, error: slotRes.message },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (slotRes.newlyBound) {
      account.boundMobileDeviceId = slotRes.boundMobileDeviceId;
      account.boundDesktopDeviceId = slotRes.boundDesktopDeviceId;
      map[email] = account;
      await writeSupabaseInternalJson(context.env, DEMO_ACCOUNTS_HEADING, rowId, map);
      await saveDemoAccountKv(context.env, account);
    }

    const token = await signHmacToken(
      {
        kind: 'demo',
        email: account.email,
        deviceId,
        deviceType,
        exp: account.expiresAt,
      },
      secret
    );

    return Response.json(
      {
        ok: true,
        bypassVerification: true,
        token,
        email: account.email,
        note: account.note || '',
        expiresAt: account.expiresAt,
        deviceId,
        deviceType,
        boundMobileDeviceId: slotRes.boundMobileDeviceId,
        boundDesktopDeviceId: slotRes.boundDesktopDeviceId,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // =====================================================================
  // PUBLIC DEMO SESSION VALIDATION (Checks live expiry, revoke & device slot)
  // =====================================================================
  if (action === 'validate') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 128) : '';
    const deviceCheck = resolveVerifiedDeviceType(body.deviceType, ua);
    if (!deviceCheck.ok) {
      return Response.json(
        { ok: false, valid: false, code: deviceCheck.code, error: deviceCheck.message },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const { deviceType } = deviceCheck;

    const payload = await verifyHmacToken(token, secret);
    if (!payload || payload.kind !== 'demo' || typeof payload.email !== 'string') {
      return Response.json(
        { ok: false, valid: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const email = payload.email.trim().toLowerCase();
    const { map } = await readAllDemoAccounts(context.env);
    const account = map[email];
    if (!account || account.revoked || Date.now() >= account.expiresAt) {
      return Response.json(
        { ok: false, valid: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const expectedDeviceId = deviceId || (typeof payload.deviceId === 'string' ? payload.deviceId : '');
    const slotRes = evaluateDeviceSlotBinding(account, expectedDeviceId, deviceType);
    if (!slotRes.ok) {
      return Response.json(
        { ok: false, valid: false, code: slotRes.code, error: slotRes.message },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const boundForType = deviceType === 'mobile' ? slotRes.boundMobileDeviceId : slotRes.boundDesktopDeviceId;
    if (!boundForType || boundForType !== expectedDeviceId) {
      return Response.json(
        {
          ok: false,
          valid: false,
          code: deviceType === 'mobile' ? 'DEVICE_LIMIT_MOBILE' : 'DEVICE_LIMIT_DESKTOP',
          error:
            deviceType === 'mobile'
              ? 'Phone limit reached: This account is already active on 1 phone. A second phone is not allowed.'
              : 'Desktop limit reached: This account is already active on 1 Windows/Mac PC. A second PC is not allowed.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(
      {
        ok: true,
        valid: true,
        email: account.email,
        note: account.note || '',
        expiresAt: account.expiresAt,
        deviceType,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  return Response.json(
    { ok: false, code: 'UNKNOWN_ACTION', error: 'Unknown action.' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}
