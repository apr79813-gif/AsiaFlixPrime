// Shared server-side helpers for strict 2-device limits (1 Mobile + 1 Desktop),
// UA cross-checking, salted SHA-256 hashing, HMAC tokens, Owner JWT auth, and Supabase KV persistence.

export type ServerDeviceType = 'mobile' | 'desktop';

export interface TwoSlotBinding {
  boundMobileDeviceId?: string | null;
  boundDesktopDeviceId?: string | null;
  /** Legacy single-slot field migrated automatically when present */
  deviceInstallId?: string;
}

export interface AuthEnv {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  STREAM_SIGNING_SECRET?: string;
  DEMO_AUTH_SECRET?: string;
  OWNER_ADMIN_EMAIL?: string;
}

export const DEFAULT_SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
export const DEFAULT_OWNER_ADMIN_EMAIL = 'asiaflixprime@gmail.com';
export const MAX_DEMO_DURATION_MS = 12 * 60 * 60 * 1000;

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

export function inferDeviceTypeFromUa(userAgent: string): ServerDeviceType {
  const ua = (userAgent || '').trim();
  if (/AsiaFlixNativeAPK|AsiaFlixNativeIOS/i.test(ua)) return 'mobile';
  if (/AsiaFlixNativeDesktop/i.test(ua)) return 'desktop';
  if (/iPad|iPhone|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

/**
 * Cross-checks claimed deviceType against User-Agent so mobile clients cannot spoof desktop slots and vice versa.
 */
export function resolveVerifiedDeviceType(claimed: unknown, userAgent: string): {
  ok: true;
  deviceType: ServerDeviceType;
} | {
  ok: false;
  code: 'DEVICE_TYPE_SPOOFED';
  message: string;
} {
  const detected = inferDeviceTypeFromUa(userAgent);
  const rawClaim = typeof claimed === 'string' ? claimed.trim().toLowerCase() : '';
  if (rawClaim === 'mobile' || rawClaim === 'desktop') {
    if (rawClaim !== detected) {
      return {
        ok: false,
        code: 'DEVICE_TYPE_SPOOFED',
        message: 'Device type mismatch detected. Please refresh the app and try again.',
      };
    }
    return { ok: true, deviceType: rawClaim };
  }
  return { ok: true, deviceType: detected };
}

export function normalizeSlotState(record: TwoSlotBinding | null | undefined): {
  boundMobileDeviceId: string | null;
  boundDesktopDeviceId: string | null;
} {
  let mob = typeof record?.boundMobileDeviceId === 'string' && record.boundMobileDeviceId.trim()
    ? record.boundMobileDeviceId.trim()
    : null;
  let desk = typeof record?.boundDesktopDeviceId === 'string' && record.boundDesktopDeviceId.trim()
    ? record.boundDesktopDeviceId.trim()
    : null;

  // Migrate legacy single-slot field only if both new slots are empty
  if (!mob && !desk && typeof record?.deviceInstallId === 'string' && record.deviceInstallId.trim()) {
    mob = record.deviceInstallId.trim();
  }
  return { boundMobileDeviceId: mob, boundDesktopDeviceId: desk };
}

export function evaluateDeviceSlotBinding(
  record: TwoSlotBinding | null | undefined,
  deviceId: string,
  deviceType: ServerDeviceType
): {
  ok: true;
  boundMobileDeviceId: string | null;
  boundDesktopDeviceId: string | null;
  newlyBound: boolean;
} | {
  ok: false;
  code: 'DEVICE_LIMIT_MOBILE' | 'DEVICE_LIMIT_DESKTOP';
  message: string;
} {
  const cleanDid = (deviceId || '').trim();
  const { boundMobileDeviceId, boundDesktopDeviceId } = normalizeSlotState(record);

  if (deviceType === 'mobile') {
    if (!boundMobileDeviceId) {
      return {
        ok: true,
        boundMobileDeviceId: cleanDid || null,
        boundDesktopDeviceId,
        newlyBound: Boolean(cleanDid),
      };
    }
    if (cleanDid && boundMobileDeviceId === cleanDid) {
      return {
        ok: true,
        boundMobileDeviceId,
        boundDesktopDeviceId,
        newlyBound: false,
      };
    }
    return {
      ok: false,
      code: 'DEVICE_LIMIT_MOBILE',
      message: 'Phone limit reached: This account is already active on 1 phone. A second phone is not allowed.',
    };
  }

  // desktop slot
  if (!boundDesktopDeviceId) {
    return {
      ok: true,
      boundMobileDeviceId,
      boundDesktopDeviceId: cleanDid || null,
      newlyBound: Boolean(cleanDid),
    };
  }
  if (cleanDid && boundDesktopDeviceId === cleanDid) {
    return {
      ok: true,
      boundMobileDeviceId,
      boundDesktopDeviceId,
      newlyBound: false,
    };
  }
  return {
    ok: false,
    code: 'DEVICE_LIMIT_DESKTOP',
    message: 'Desktop limit reached: This account is already active on 1 Windows/Mac PC. A second PC is not allowed.',
  };
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(token: string): Uint8Array | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function generateSaltHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPasswordSaltedSha256(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPasswordSaltedSha256(password: string, saltHex: string, expectedHash: string): Promise<boolean> {
  if (!password || !saltHex || !expectedHash) return false;
  const computed = await hashPasswordSaltedSha256(password, saltHex);
  return timingSafeEqualStr(computed, expectedHash);
}

let ephemeralFallbackSecret: string | null = null;

export function resolveAuthSigningSecret(env: AuthEnv | undefined, hostname: string): string {
  const configured = (env?.DEMO_AUTH_SECRET || env?.STREAM_SIGNING_SECRET || '').trim();
  if (configured) return configured;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'afp-local-dev-only-auth-key';
  }
  if (!ephemeralFallbackSecret) {
    console.warn('[AsiaFlix Security] Set STREAM_SIGNING_SECRET or DEMO_AUTH_SECRET in environment variables for persistent signed tokens.');
    ephemeralFallbackSecret = generateSaltHex(32);
  }
  return ephemeralFallbackSecret;
}

export async function signHmacToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const payloadB64 = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  return `${payloadB64}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifyHmacToken(token: string, secret: string): Promise<Record<string, unknown> | null> {
  if (!token || token.length > 4096) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expectedSig = bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))));
    if (!timingSafeEqualStr(providedSig, expectedSig)) return null;
    const rawBytes = base64UrlToBytes(payloadB64);
    if (!rawBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(rawBytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function getSupabaseEnvConfig(env?: AuthEnv): { url: string; key: string } | null {
  const url = (env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '');
  const key = (env?.SUPABASE_SERVICE_ROLE_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

export async function readSupabaseInternalJson<T>(
  env: AuthEnv | undefined,
  heading: string
): Promise<{ rowId: string | null; value: T | null }> {
  const cfg = getSupabaseEnvConfig(env);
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

export async function writeSupabaseInternalJson<T>(
  env: AuthEnv | undefined,
  heading: string,
  rowId: string | null,
  value: T
): Promise<boolean> {
  const cfg = getSupabaseEnvConfig(env);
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

/**
 * Verifies the caller is the authenticated Owner Admin via Supabase Bearer JWT.
 */
export async function verifyOwnerAdminBearer(
  request: Request,
  env?: AuthEnv
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = (request.headers.get('authorization') || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return { ok: false, status: 401, error: 'Owner authentication required.' };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Owner access token.' };
  }
  const cfg = getSupabaseEnvConfig(env);
  if (!cfg) {
    return { ok: false, status: 500, error: 'Auth backend is not configured.' };
  }
  try {
    const resp = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: { apikey: cfg.key, Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired Owner session.' };
    }
    const user = (await resp.json().catch(() => null)) as { email?: string } | null;
    const email = (user?.email || '').trim().toLowerCase();
    const ownerEmail = (env?.OWNER_ADMIN_EMAIL || DEFAULT_OWNER_ADMIN_EMAIL).trim().toLowerCase();
    if (!email || email !== ownerEmail) {
      return { ok: false, status: 403, error: 'Owner-only access required.' };
    }
    return { ok: true, email };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify Owner session.' };
  }
}

export function isSameOriginRequest(request: Request, reqUrl: URL): boolean {
  const hosts = new Set<string>([reqUrl.host.toLowerCase()]);
  const fwd = (request.headers.get('x-forwarded-host') || '').split(',')[0]?.trim().toLowerCase();
  if (fwd) hosts.add(fwd);
  const match = (h: string) => {
    const low = h.toLowerCase();
    if (hosts.has(low)) return true;
    const noPort = low.split(':')[0];
    if (noPort === 'localhost' || noPort === '127.0.0.1') return true;
    for (const a of hosts) if (a.split(':')[0] === noPort) return true;
    return false;
  };
  if ((request.headers.get('sec-fetch-site') || '').toLowerCase() === 'same-origin') return true;
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      return match(new URL(origin).host);
    } catch {
      return false;
    }
  }
  const ref = (request.headers.get('referer') || '').trim();
  if (ref) {
    try {
      return match(new URL(ref).host);
    } catch {
      return false;
    }
  }
  return false;
}
