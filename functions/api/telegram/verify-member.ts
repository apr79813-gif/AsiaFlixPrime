// Cloudflare Pages Function: Spoof-Proof Telegram Channel Subscriber Verification (@asiaflix_request_bot)
// STRICT NO-CHANNEL-POSTING: Calls getChatMember ONLY. Never posts to public channels.

import {
  AuthEnv,
  NO_STORE_HEADERS,
  ServerDeviceType,
  evaluateDeviceSlotBinding,
  isSameOriginRequest,
  normalizeSlotState,
  resolveAuthSigningSecret,
  resolveVerifiedDeviceType,
  signHmacToken,
} from '../_deviceAuth';

interface VerifyEnv extends AuthEnv {
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_CHANNEL_ID?: string;
}

interface PagesContext {
  request: Request;
  env?: VerifyEnv;
}

interface TgGateConfig {
  enabled: boolean;
  channelId: string;
  channelInviteUrl: string;
  botUsername: string;
  maxDevicesPerTelegramId: number;
  updatedAt?: string;
}

interface TgVerifySession {
  sessionCode: string;
  deviceInstallId: string;
  deviceType?: ServerDeviceType;
  email?: string;
  status: 'pending' | 'verified' | 'not_subscribed' | 'device_locked' | 'revoked' | 'expired';
  errorCode?: string;
  errorMessage?: string;
  telegramUserId?: string;
  telegramUsername?: string;
  telegramName?: string;
  createdAt: number;
  expiresAt: number;
  updatedAt: number;
}

interface TgVerifiedMember {
  telegramUserId: string;
  telegramUsername?: string;
  telegramName?: string;
  deviceInstallId: string;
  boundMobileDeviceId?: string | null;
  boundDesktopDeviceId?: string | null;
  email?: string;
  status: 'member' | 'administrator' | 'creator' | 'left' | 'kicked' | 'revoked';
  revoked?: boolean;
  verifiedAt: number;
  lastCheckedAt: number;
  switchTimestamps?: number[];
}

const DEFAULT_SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
const TG_GATE_CONFIG_HEADING = '__TG_GATE_CONFIG__';
const TG_VERIFY_SESSIONS_HEADING = '__TG_VERIFY_SESSIONS__';
const TG_VERIFIED_MEMBERS_HEADING = '__TG_VERIFIED_MEMBERS__';
const SESSION_TTL_MS = 10 * 60 * 1000;
const MEMBER_RECHECK_CACHE_MS = 2 * 60 * 1000;
const TG_API_TIMEOUT_MS = 8000;
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const VALID_MEMBER_STATUSES = new Set(['member', 'administrator', 'creator']);

const DEFAULT_CONFIG: TgGateConfig = {
  enabled: false,
  channelId: '@asiaflixprimeofficial',
  channelInviteUrl: 'https://t.me/asiaflixprimeofficial',
  botUsername: 'asiaflix_request_bot',
  maxDevicesPerTelegramId: 2,
};

function isValidBotTokenFormat(t: string): boolean {
  return /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
}

function getVerificationBotTokens(env?: VerifyEnv): string[] {
  const candidates = [
    env?.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env?.TELEGRAM_BOT_TOKEN?.trim() || '',
    env?.TELEGRAM_ASSISTANT_BOT_TOKEN?.trim() || '',
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const t of candidates) {
    if (t && isValidBotTokenFormat(t) && !seen.has(t)) {
      seen.add(t);
      valid.push(t);
    }
  }
  return valid;
}

function getSupabaseConfig(env?: VerifyEnv): { url: string; key: string } | null {
  const url = (env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '');
  const key = (env?.SUPABASE_SERVICE_ROLE_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

async function readSupabaseJson<T>(env: VerifyEnv | undefined, heading: string): Promise<{ rowId: string | null; value: T | null }> {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return { rowId: null, value: null };
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/release_notifications?heading=eq.${encodeURIComponent(heading)}&select=id,message&order=created_at.desc&limit=1`,
      { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } }
    );
    if (!resp.ok) return { rowId: null, value: null };
    const rows = (await resp.json()) as Array<{ id?: string; message?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return { rowId: null, value: null };
    const value = rows[0].message ? (JSON.parse(rows[0].message) as T) : null;
    return { rowId: rows[0].id ? String(rows[0].id) : null, value };
  } catch {
    return { rowId: null, value: null };
  }
}

async function writeSupabaseJson<T>(env: VerifyEnv | undefined, heading: string, rowId: string | null, value: T): Promise<boolean> {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return false;
  const payload = JSON.stringify(value);
  try {
    if (rowId) {
      const resp = await fetch(`${cfg.url}/rest/v1/release_notifications?id=eq.${encodeURIComponent(rowId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ message: payload, is_published: false }),
      });
      if (resp.ok) return true;
    }
    const resp = await fetch(`${cfg.url}/rest/v1/release_notifications`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ heading, message: payload, is_published: false }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url: string, timeoutMs = TG_API_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeChannelId(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return DEFAULT_CONFIG.channelId;
  if (/^-?\d+$/.test(clean)) return clean;
  return clean.startsWith('@') ? clean : `@${clean.replace(/^@+/, '')}`;
}

async function checkTelegramChatMember(
  tokens: string[],
  channelId: string,
  telegramUserId: string
): Promise<{ checked: boolean; isMember: boolean; status: string; errorCode?: string }> {
  if (!tokens.length) {
    return { checked: false, isMember: false, status: 'unavailable', errorCode: 'BOT_CONFIG_ERROR' };
  }
  const cleanChannel = normalizeChannelId(channelId);
  const cleanTgId = (telegramUserId || '').trim();
  if (!cleanChannel || !/^\d{5,20}$/.test(cleanTgId)) {
    return { checked: false, isMember: false, status: 'unavailable', errorCode: 'BOT_CONFIG_ERROR' };
  }

  let sawConfigError = false;
  for (const token of tokens) {
    // Try up to 2 times (initial + 1 retry) for transient network/timeout blips
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await fetchWithTimeout(
          `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(cleanChannel)}&user_id=${encodeURIComponent(cleanTgId)}`,
          TG_API_TIMEOUT_MS
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error_code?: number;
          description?: string;
          result?: { status?: string };
        };
        if (data.ok && data.result && typeof data.result.status === 'string') {
          const st = data.result.status.toLowerCase();
          return { checked: true, isMember: VALID_MEMBER_STATUSES.has(st), status: st };
        }
        const desc = (data.description || '').toLowerCase();
        if (
          data.error_code === 401 ||
          data.error_code === 403 ||
          desc.includes('chat not found') ||
          desc.includes('bot is not a member') ||
          desc.includes('member list is inaccessible')
        ) {
          sawConfigError = true;
          break; // try next token immediately instead of retrying bad config
        }
        if (data.error_code === 400 && desc.includes('user not found')) {
          return { checked: true, isMember: false, status: 'left' };
        }
      } catch {
        // retry once on timeout/network failure
        if (attempt === 0) continue;
      }
    }
  }
  return {
    checked: false,
    isMember: false,
    status: 'check_failed',
    errorCode: sawConfigError ? 'BOT_CONFIG_ERROR' : 'TELEGRAM_API_UNAVAILABLE',
  };
}

function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 8; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function resolveGateConfig(stored: Partial<TgGateConfig> | null, env?: VerifyEnv): TgGateConfig {
  const envChannel = (env?.TELEGRAM_CHANNEL_ID || '').trim();
  const botUsername = String(stored?.botUsername || DEFAULT_CONFIG.botUsername)
    .trim()
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9_]/g, '') || DEFAULT_CONFIG.botUsername;
  const channelId = normalizeChannelId(String(envChannel || stored?.channelId || DEFAULT_CONFIG.channelId));
  const channelInviteUrl = String(stored?.channelInviteUrl || DEFAULT_CONFIG.channelInviteUrl).trim();
  return {
    enabled: Boolean(stored?.enabled),
    channelId,
    channelInviteUrl: /^https?:\/\//i.test(channelInviteUrl) ? channelInviteUrl : DEFAULT_CONFIG.channelInviteUrl,
    botUsername,
    maxDevicesPerTelegramId: 2,
    updatedAt: stored?.updatedAt,
  };
}

function sanitizeMemberForClient(m: TgVerifiedMember): TgVerifiedMember {
  const slots = normalizeSlotState(m);
  return {
    ...m,
    boundMobileDeviceId: slots.boundMobileDeviceId,
    boundDesktopDeviceId: slots.boundDesktopDeviceId,
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  if (!isSameOriginRequest(context.request, reqUrl)) {
    return Response.json(
      { ok: false, code: 'FORBIDDEN_ORIGIN', error: 'Same-origin verification required' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: {
    action?: unknown;
    deviceInstallId?: unknown;
    deviceId?: unknown;
    deviceType?: unknown;
    sessionCode?: unknown;
    email?: unknown;
    telegramUserId?: unknown;
    forceFresh?: unknown;
  } = {};
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return Response.json(
      { ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'recheck';
  const rawDeviceId =
    typeof body.deviceId === 'string' && body.deviceId.trim()
      ? body.deviceId
      : typeof body.deviceInstallId === 'string'
        ? body.deviceInstallId
        : '';
  const deviceInstallId = rawDeviceId.trim().slice(0, 128);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const userAgent = context.request.headers.get('user-agent') || '';
  const deviceTypeCheck = resolveVerifiedDeviceType(body.deviceType, userAgent);
  if (!deviceTypeCheck.ok) {
    return Response.json(
      { ok: false, code: deviceTypeCheck.code, error: deviceTypeCheck.message },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  const deviceType = deviceTypeCheck.deviceType;
  const signingSecret = resolveAuthSigningSecret(context.env, reqUrl.hostname.toLowerCase());
  const tokens = getVerificationBotTokens(context.env);

  const { value: storedCfg } = await readSupabaseJson<Partial<TgGateConfig>>(context.env, TG_GATE_CONFIG_HEADING);
  const config = resolveGateConfig(storedCfg, context.env);

  const issueVerifyToken = async (tgUserId: string, did: string, dType: ServerDeviceType): Promise<string> => {
    const now = Date.now();
    return signHmacToken(
      {
        kind: 'tg_verify',
        tg: tgUserId,
        did,
        dt: dType,
        iat: now,
        exp: now + VERIFY_TOKEN_TTL_MS,
      },
      signingSecret
    );
  };

  if (action === 'init') {
    if (!deviceInstallId) {
      return Response.json(
        { ok: false, code: 'MISSING_DEVICE_ID', error: 'Missing device identifier. Please refresh the app and try again.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const now = Date.now();
    const sessionCode = generateSessionCode();
    const { rowId, value: storedSessions } = await readSupabaseJson<Record<string, TgVerifySession>>(
      context.env,
      TG_VERIFY_SESSIONS_HEADING
    );
    const sessions: Record<string, TgVerifySession> = {};
    if (storedSessions && typeof storedSessions === 'object') {
      for (const [k, v] of Object.entries(storedSessions)) {
        if (v && typeof v.expiresAt === 'number' && v.expiresAt > now - 5 * 60_000) {
          sessions[k.trim().toUpperCase()] = v;
        }
      }
    }
    sessions[sessionCode] = {
      sessionCode,
      deviceInstallId,
      deviceType,
      email: email || undefined,
      status: 'pending',
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      updatedAt: now,
    };
    const saved = await writeSupabaseJson(context.env, TG_VERIFY_SESSIONS_HEADING, rowId, sessions);
    if (!saved) {
      return Response.json(
        {
          ok: false,
          code: 'BOT_CONFIG_ERROR',
          error: 'Could not start verification session. Please try again in a moment.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(
      {
        ok: true,
        enabled: config.enabled,
        sessionCode,
        deviceType,
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        deepLink: `https://t.me/${config.botUsername}?start=verify_${sessionCode}`,
        expiresAt: now + SESSION_TTL_MS,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (action === 'status') {
    const code = typeof body.sessionCode === 'string' ? body.sessionCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    if (!code) {
      return Response.json(
        {
          ok: false,
          code: 'INVALID_OR_EXPIRED_CODE',
          error: 'Verification code is missing or expired. Please generate a new code and try again.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const { value: storedSessions } = await readSupabaseJson<Record<string, TgVerifySession>>(
      context.env,
      TG_VERIFY_SESSIONS_HEADING
    );
    const session = storedSessions?.[code];
    if (!session) {
      return Response.json(
        {
          ok: true,
          status: 'expired',
          verified: false,
          code: 'INVALID_OR_EXPIRED_CODE',
          error: 'This verification code is invalid or expired. Please tap "Get New Code" and verify again.',
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }
    if (deviceInstallId && session.deviceInstallId && session.deviceInstallId !== deviceInstallId) {
      return Response.json(
        {
          ok: true,
          status: 'device_locked',
          verified: false,
          code: deviceType === 'mobile' ? 'DEVICE_LIMIT_MOBILE' : 'DEVICE_LIMIT_DESKTOP',
          error:
            deviceType === 'mobile'
              ? 'Phone limit reached: This account is already active on 1 phone. A second phone is not allowed.'
              : 'Desktop limit reached: This account is already active on 1 Windows/Mac PC. A second PC is not allowed.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    if (session.status === 'device_locked') {
      const errCode =
        session.errorCode || (deviceType === 'mobile' ? 'DEVICE_LIMIT_MOBILE' : 'DEVICE_LIMIT_DESKTOP');
      return Response.json(
        {
          ok: true,
          status: 'device_locked',
          verified: false,
          code: errCode,
          error:
            session.errorMessage ||
            (errCode === 'DEVICE_LIMIT_MOBILE'
              ? 'Phone limit reached: This account is already active on 1 phone. A second phone is not allowed.'
              : 'Desktop limit reached: This account is already active on 1 Windows/Mac PC. A second PC is not allowed.'),
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    if (session.status === 'not_subscribed') {
      return Response.json(
        {
          ok: true,
          status: 'not_subscribed',
          verified: false,
          code: 'NOT_JOINED_CHANNEL',
          error: 'You have not joined the official Telegram channel yet. Join the channel first, then tap Verify Again.',
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }
    if (Date.now() > session.expiresAt && session.status === 'pending') {
      return Response.json(
        {
          ok: true,
          status: 'expired',
          verified: false,
          code: 'INVALID_OR_EXPIRED_CODE',
          error: 'This verification code expired. Tap "Get New Code" to verify again.',
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const isVerified = session.status === 'verified' && Boolean(session.telegramUserId);
    let verifyToken: string | undefined;
    if (isVerified && session.telegramUserId) {
      verifyToken = await issueVerifyToken(session.telegramUserId, deviceInstallId || session.deviceInstallId, session.deviceType || deviceType);
    }
    return Response.json(
      {
        ok: true,
        status: session.status,
        verified: isVerified,
        verifyToken,
        telegramUserId: session.telegramUserId,
        telegramUsername: session.telegramUsername,
        telegramName: session.telegramName,
        deviceType: session.deviceType || deviceType,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // action === 'recheck'
  if (!config.enabled) {
    return Response.json(
      {
        ok: true,
        enabled: false,
        verified: true,
        status: 'disabled',
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const targetTgId = typeof body.telegramUserId === 'string' ? body.telegramUserId.trim().replace(/[^0-9]/g, '') : '';
  const forceFresh = body.forceFresh === true;
  const { rowId: membersRowId, value: storedMembers } = await readSupabaseJson<Record<string, TgVerifiedMember>>(
    context.env,
    TG_VERIFIED_MEMBERS_HEADING
  );
  const members: Record<string, TgVerifiedMember> = storedMembers && typeof storedMembers === 'object' ? { ...storedMembers } : {};

  let matched: TgVerifiedMember | null = null;
  if (targetTgId && members[targetTgId]) {
    matched = members[targetTgId];
  } else if (deviceInstallId) {
    for (const m of Object.values(members)) {
      if (!m) continue;
      const slots = normalizeSlotState(m);
      if (
        slots.boundMobileDeviceId === deviceInstallId ||
        slots.boundDesktopDeviceId === deviceInstallId ||
        m.deviceInstallId === deviceInstallId
      ) {
        matched = m;
        break;
      }
    }
  }

  if (!matched) {
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: false,
        status: 'unverified',
        code: 'NOT_JOINED_CHANNEL',
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (matched.revoked || matched.status === 'revoked') {
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: false,
        status: 'revoked',
        code: 'REVOKED',
        error: 'Access for this Telegram account has been revoked by the administrator.',
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        member: sanitizeMemberForClient({ ...matched, status: 'revoked' }),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // Enforce strict 2-device slot binding (1 Mobile + 1 Desktop) without overwriting the other slot
  let didUpdateSlots = false;
  if (deviceInstallId) {
    const slotEval = evaluateDeviceSlotBinding(matched, deviceInstallId, deviceType);
    if (!slotEval.ok) {
      return Response.json(
        {
          ok: false,
          enabled: true,
          verified: false,
          status: 'device_locked',
          code: slotEval.code,
          error: slotEval.message,
          botUsername: config.botUsername,
          channelInviteUrl: config.channelInviteUrl,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const prevSlots = normalizeSlotState(matched);
    if (
      prevSlots.boundMobileDeviceId !== slotEval.boundMobileDeviceId ||
      prevSlots.boundDesktopDeviceId !== slotEval.boundDesktopDeviceId
    ) {
      matched.boundMobileDeviceId = slotEval.boundMobileDeviceId;
      matched.boundDesktopDeviceId = slotEval.boundDesktopDeviceId;
      didUpdateSlots = true;
    }
  }

  const now = Date.now();
  const isCacheFresh = !forceFresh && now - (matched.lastCheckedAt || 0) < MEMBER_RECHECK_CACHE_MS;
  if (isCacheFresh) {
    if (didUpdateSlots) {
      members[matched.telegramUserId] = matched;
      await writeSupabaseJson(context.env, TG_VERIFIED_MEMBERS_HEADING, membersRowId, members);
    }
    const stillValid = VALID_MEMBER_STATUSES.has(matched.status);
    const verifyToken = stillValid
      ? await issueVerifyToken(matched.telegramUserId, deviceInstallId || matched.deviceInstallId, deviceType)
      : undefined;
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: stillValid,
        status: stillValid ? 'verified' : 'not_subscribed',
        code: stillValid ? undefined : 'NOT_JOINED_CHANNEL',
        error: stillValid
          ? undefined
          : 'You are not currently joined to the official Telegram channel. Join first, then tap Verify Again.',
        verifyToken,
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        cached: true,
        member: sanitizeMemberForClient(matched),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const liveCheck = await checkTelegramChatMember(tokens, config.channelId, matched.telegramUserId);
  if (liveCheck.checked) {
    matched.status = (VALID_MEMBER_STATUSES.has(liveCheck.status)
      ? liveCheck.status
      : liveCheck.status === 'kicked'
        ? 'kicked'
        : 'left') as TgVerifiedMember['status'];
    matched.lastCheckedAt = now;
    members[matched.telegramUserId] = matched;
    await writeSupabaseJson(context.env, TG_VERIFIED_MEMBERS_HEADING, membersRowId, members);

    const verifyToken = liveCheck.isMember
      ? await issueVerifyToken(matched.telegramUserId, deviceInstallId || matched.deviceInstallId, deviceType)
      : undefined;
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: liveCheck.isMember,
        status: liveCheck.isMember ? 'verified' : 'not_subscribed',
        code: liveCheck.isMember ? undefined : 'NOT_JOINED_CHANNEL',
        error: liveCheck.isMember
          ? undefined
          : 'You have not joined the official Telegram channel yet. Please join and tap Verify Again.',
        verifyToken,
        telegramStatus: liveCheck.status,
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        member: sanitizeMemberForClient(matched),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (didUpdateSlots) {
    members[matched.telegramUserId] = matched;
    await writeSupabaseJson(context.env, TG_VERIFIED_MEMBERS_HEADING, membersRowId, members);
  }

  // Fallback if Telegram API is temporarily unreachable: keep previously verified status within grace
  const fallbackValid = VALID_MEMBER_STATUSES.has(matched.status);
  const verifyToken = fallbackValid
    ? await issueVerifyToken(matched.telegramUserId, deviceInstallId || matched.deviceInstallId, deviceType)
    : undefined;
  return Response.json(
    {
      ok: true,
      enabled: true,
      verified: fallbackValid,
      status: fallbackValid ? 'verified' : 'check_failed',
      code: fallbackValid ? undefined : liveCheck.errorCode || 'TELEGRAM_API_UNAVAILABLE',
      error: fallbackValid
        ? undefined
        : liveCheck.errorCode === 'BOT_CONFIG_ERROR'
          ? 'Verification bot configuration error. Please contact the admin.'
          : 'Telegram verification is temporarily unavailable. Please tap Retry in a moment.',
      verifyToken,
      botUsername: config.botUsername,
      channelInviteUrl: config.channelInviteUrl,
      member: sanitizeMemberForClient(matched),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
