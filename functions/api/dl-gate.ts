// Cloudflare Pages Function: Single-Use Expiring Gateway for FileNext & TeraBox App-First Deep Links

interface DlGateEnv {
  STREAM_SIGNING_SECRET?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

interface PagesContext {
  request: Request;
  env?: DlGateEnv;
}

const DEV_LOCAL_SIGNING_SECRET = 'afp-local-dev-only-key';
const DEFAULT_SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
const NONCE_TTL_MS = 45 * 1000;
const NONCE_RECORD_HEADING = '__DL_GATE_NONCES__';

const FILENEXT_HOSTS = ['filenext.app', 'filenext.in', 'filenext.io', 'filenext.com', 'filenext.net'];
const TERABOX_HOSTS = [
  'terabox.com',
  'terabox.app',
  '1024terabox.com',
  'teraboxapp.com',
  'teraboxlink.com',
  'teraboxurl.com',
  '4funbox.com',
  'mirrobox.com',
  'nephobox.com',
  'freeterabox.com',
  'momerybox.com',
  'tibibox.com',
];

const DEFAULT_STORES = {
  filenext: {
    android: 'https://play.google.com/store/apps/details?id=in.filenext.app',
    ios: 'https://apps.apple.com/us/app/filenext-cloud-drive-player/id6819375603?mt=12',
    desktop: 'https://apps.apple.com/us/app/filenext-cloud-drive-player/id6819375603?mt=12',
  },
  terabox: {
    android: 'https://play.google.com/store/apps/details?id=com.dubox.drive',
    ios: 'https://apps.apple.com/app/terabox-cloud-storage-space/id1509453185',
    desktop: 'https://apps.microsoft.com/detail/xp8bz39v4j50xj',
  },
};

const PACKAGE_IDS = {
  filenext: 'in.filenext.app',
  terabox: 'com.dubox.drive',
};

// Isolate-level fast cache for single-use nonces (backed by Supabase __DL_GATE_NONCES__)
const isolateNonces = new Map<string, { used: boolean; exp: number }>();

function resolveSigningSecret(envSecret: string | undefined, hostname: string): string {
  const configured = (envSecret || '').trim();
  if (configured) return configured;
  return DEV_LOCAL_SIGNING_SECRET;
}

function getSupabaseConfig(env?: DlGateEnv): { url: string; key: string } | null {
  const url = (env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '');
  const key = (env?.SUPABASE_SERVICE_ROLE_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(token: string): Uint8Array | null {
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

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function signPayload(obj: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
  const raw = enc.encode(JSON.stringify(obj));
  const xored = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) xored[i] = raw[i] ^ keyBytes[i % keyBytes.length];
  const encPayload = bytesToBase64Url(xored);
  const hmacKey = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, enc.encode(encPayload))));
  return `${encPayload}.${sig}`;
}

async function verifyPayload(token: string, secret: string): Promise<Record<string, unknown> | null> {
  const cleanToken = (token || '').replace(/^(?:ok|tb|fn|pd|st)\./, '');
  if (!cleanToken || cleanToken.length > 4096) return null;
  const dotIdx = cleanToken.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== cleanToken.lastIndexOf('.')) return null;
  const encPayload = cleanToken.slice(0, dotIdx);
  const providedSig = cleanToken.slice(dotIdx + 1);
  try {
    const enc = new TextEncoder();
    const hmacKey = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expectedSig = bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, enc.encode(encPayload))));
    if (!timingSafeEqualStr(providedSig, expectedSig)) return null;
    const xored = base64UrlToBytes(encPayload);
    if (!xored) return null;
    const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
    const plain = new Uint8Array(xored.length);
    for (let i = 0; i < xored.length; i++) plain[i] = xored[i] ^ keyBytes[i % keyBytes.length];
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function getAllowedHosts(request: Request, reqUrl: URL): Set<string> {
  const hosts = new Set<string>([reqUrl.host.toLowerCase()]);
  const fwd = (request.headers.get('x-forwarded-host') || '').split(',')[0]?.trim().toLowerCase();
  if (fwd) hosts.add(fwd);
  return hosts;
}

function isSameOriginHost(candidateHost: string, allowedHosts: Set<string>): boolean {
  const h = candidateHost.toLowerCase();
  if (!h) return false;
  if (allowedHosts.has(h)) return true;
  const hostNoPort = h.split(':')[0];
  if (hostNoPort === 'localhost' || hostNoPort === '127.0.0.1') return true;
  for (const allowed of allowedHosts) {
    if (allowed.split(':')[0] === hostNoPort) return true;
  }
  return false;
}

function checkSameOrigin(request: Request, reqUrl: URL): boolean {
  const allowed = getAllowedHosts(request, reqUrl);
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  if (secFetchSite === 'same-origin') return true;
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      return isSameOriginHost(new URL(origin).host, allowed);
    } catch {
      return false;
    }
  }
  const referer = (request.headers.get('referer') || '').trim();
  if (referer) {
    try {
      return isSameOriginHost(new URL(referer).host, allowed);
    } catch {
      return false;
    }
  }
  return false;
}

function hostMatches(hostname: string, list: string[]): boolean {
  const h = hostname.toLowerCase();
  return list.some((d) => h === d || h.endsWith(`.${d}`));
}

function validateStoreUrl(raw: unknown, host: 'filenext' | 'terabox', platform: 'android' | 'ios' | 'desktop'): string {
  const fallback = DEFAULT_STORES[host][platform];
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const p = new URL(raw.trim());
    if (p.protocol !== 'https:') return fallback;
    const h = p.hostname.toLowerCase();
    if (h === 'play.google.com' || h === 'apps.apple.com' || h === 'apps.microsoft.com' || hostMatches(h, FILENEXT_HOSTS) || hostMatches(h, TERABOX_HOSTS)) {
      return p.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function readSupabaseNonceMap(env?: DlGateEnv): Promise<{ rowId: string | null; map: Record<string, { u: boolean; e: number }> }> {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return { rowId: null, map: {} };
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/release_notifications?heading=eq.${encodeURIComponent(NONCE_RECORD_HEADING)}&select=id,message&order=created_at.desc&limit=1`,
      {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      }
    );
    if (!resp.ok) return { rowId: null, map: {} };
    const rows = (await resp.json()) as Array<{ id?: string; message?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return { rowId: null, map: {} };
    const parsed = rows[0].message ? (JSON.parse(rows[0].message) as Record<string, { u: boolean; e: number }>) : {};
    return { rowId: rows[0].id ? String(rows[0].id) : null, map: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch {
    return { rowId: null, map: {} };
  }
}

async function writeSupabaseNonceMap(
  env: DlGateEnv | undefined,
  rowId: string | null,
  map: Record<string, { u: boolean; e: number }>
): Promise<void> {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return;
  const now = Date.now();
  const pruned: Record<string, { u: boolean; e: number }> = {};
  for (const [k, v] of Object.entries(map)) {
    if (v && typeof v.e === 'number' && v.e > now - 30_000) {
      pruned[k] = v;
    }
  }
  const bodyStr = JSON.stringify(pruned);
  try {
    if (rowId) {
      await fetch(`${cfg.url}/rest/v1/release_notifications?id=eq.${encodeURIComponent(rowId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ message: bodyStr, is_published: false }),
      });
    } else {
      await fetch(`${cfg.url}/rest/v1/release_notifications`, {
        method: 'POST',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ heading: NONCE_RECORD_HEADING, message: bodyStr, is_published: false }),
      });
    }
  } catch {
    // Fallback remains active in isolate memory
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildGoneHtml(message: string): Response {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Link Expired</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#07070b;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif}.card{max-width:420px;width:100%;background:#11121a;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:28px;text-align:center}h1{margin:0 0 10px;font-size:20px;font-weight:800}p{margin:0;font-size:14px;line-height:1.5;color:#cbd5e1}</style></head><body><div class="card"><h1>Transfer Link Expired</h1><p>${escapeHtml(message)}</p></div></body></html>`;
  return new Response(html, {
    status: 410,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  if (!checkSameOrigin(context.request, reqUrl)) {
    return Response.json({ ok: false, error: 'Same-origin verification required' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());

  let body: { vaultUrl?: unknown; host?: unknown; platform?: unknown; deviceInstallId?: unknown; storeUrl?: unknown } = {};
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON request' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const rawVault = typeof body.vaultUrl === 'string' ? body.vaultUrl.trim() : '';
  const host = body.host === 'terabox' ? 'terabox' : body.host === 'filenext' ? 'filenext' : null;
  const platform = body.platform === 'ios' ? 'ios' : body.platform === 'android' ? 'android' : 'desktop';
  const deviceInstallId = typeof body.deviceInstallId === 'string' ? body.deviceInstallId.trim().slice(0, 128) : '';

  if (!rawVault || !host) {
    return Response.json({ ok: false, error: 'Missing required transfer parameters' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  let resolvedUrl = rawVault;
  if (rawVault.startsWith('afp_vault://')) {
    const unwrapped = await verifyPayload(rawVault.slice('afp_vault://'.length), secret);
    if (!unwrapped || typeof unwrapped.u !== 'string') {
      return Response.json({ ok: false, error: 'Invalid protected link token' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    resolvedUrl = unwrapped.u.trim();
  }

  let parsed: URL;
  try {
    parsed = new URL(resolvedUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('bad protocol');
    }
    parsed.protocol = 'https:';
  } catch {
    return Response.json({ ok: false, error: 'Invalid destination URL' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const allowedList = host === 'filenext' ? FILENEXT_HOSTS : TERABOX_HOSTS;
  if (!hostMatches(parsed.hostname, allowedList)) {
    return Response.json({ ok: false, error: 'Destination host not permitted' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }

  const safeStoreUrl = validateStoreUrl(body.storeUrl, host, platform);
  const nonce = generateNonce();
  const exp = Date.now() + NONCE_TTL_MS;

  // Prune old isolate entries
  const now = Date.now();
  for (const [k, v] of isolateNonces.entries()) {
    if (v.exp < now - 30_000) isolateNonces.delete(k);
  }
  isolateNonces.set(nonce, { used: false, exp });

  const { rowId, map } = await readSupabaseNonceMap(context.env);
  map[nonce] = { u: false, e: exp };
  await writeSupabaseNonceMap(context.env, rowId, map);

  const token = await signPayload(
    {
      u: parsed.toString(),
      h: host,
      p: platform,
      s: safeStoreUrl,
      d: deviceInstallId,
      n: nonce,
      exp,
    },
    secret
  );

  return Response.json(
    {
      ok: true,
      gateUrl: `/api/dl-gate?t=${encodeURIComponent(token)}`,
      storeUrl: safeStoreUrl,
      expiresInMs: NONCE_TTL_MS,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  );
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const token = (reqUrl.searchParams.get('t') || '').trim();
  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());

  if (!token) {
    return buildGoneHtml('This transfer link is missing or expired. Return to the app and tap again.');
  }

  const payload = await verifyPayload(token, secret);
  if (!payload) {
    return buildGoneHtml('This transfer link signature is invalid or expired. Return to the app and tap again.');
  }

  const targetUrlStr = typeof payload.u === 'string' ? payload.u.trim() : '';
  const host = payload.h === 'terabox' ? 'terabox' : payload.h === 'filenext' ? 'filenext' : null;
  const platform = payload.p === 'ios' ? 'ios' : payload.p === 'android' ? 'android' : 'desktop';
  const nonce = typeof payload.n === 'string' ? payload.n.trim() : '';
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const storeUrl = host ? validateStoreUrl(payload.s, host, platform) : '';

  if (!targetUrlStr || !host || !nonce || !Number.isFinite(exp) || Date.now() > exp) {
    return buildGoneHtml('This single-use transfer link has expired. Return to the app to generate a fresh link.');
  }

  // Check single-use nonce in isolate cache first
  const localEntry = isolateNonces.get(nonce);
  if (localEntry && localEntry.used) {
    return buildGoneHtml('This single-use transfer link has already been used.');
  }

  // Verify & consume in shared Supabase ledger
  const { rowId, map } = await readSupabaseNonceMap(context.env);
  if (map[nonce] && map[nonce].u === true) {
    isolateNonces.set(nonce, { used: true, exp });
    return buildGoneHtml('This single-use transfer link has already been used.');
  }

  isolateNonces.set(nonce, { used: true, exp });
  map[nonce] = { u: true, e: exp };
  await writeSupabaseNonceMap(context.env, rowId, map);

  let parsed: URL;
  try {
    parsed = new URL(targetUrlStr);
    parsed.protocol = 'https:';
    const allowedList = host === 'filenext' ? FILENEXT_HOSTS : TERABOX_HOSTS;
    if (!hostMatches(parsed.hostname, allowedList)) {
      return buildGoneHtml('This transfer host is no longer permitted.');
    }
  } catch {
    return buildGoneHtml('Invalid transfer destination.');
  }

  const hostAndPathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}`;
  const location =
    platform === 'android'
      ? `intent://${hostAndPathAndQuery}#Intent;scheme=https;package=${PACKAGE_IDS[host]};S.browser_fallback_url=${encodeURIComponent(storeUrl)};end`
      : parsed.toString();

  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
