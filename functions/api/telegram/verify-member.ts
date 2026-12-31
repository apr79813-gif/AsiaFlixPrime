// Cloudflare Pages Function: Spoof-Proof Telegram Channel Subscriber Verification (@asiaflix_request_bot)
// STRICT NO-CHANNEL-POSTING: Calls getChatMember ONLY. Never posts to public channels.

interface VerifyEnv {
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_CHANNEL_ID?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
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
  email?: string;
  status: 'pending' | 'verified' | 'not_subscribed' | 'device_locked' | 'revoked' | 'expired';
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
const VALID_MEMBER_STATUSES = new Set(['member', 'administrator', 'creator']);

const DEFAULT_CONFIG: TgGateConfig = {
  enabled: false,
  channelId: '@asiaflixprimeofficial',
  channelInviteUrl: 'https://t.me/asiaflixprimeofficial',
  botUsername: 'asiaflix_request_bot',
  maxDevicesPerTelegramId: 1,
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

async function checkTelegramChatMember(
  tokens: string[],
  channelId: string,
  telegramUserId: string
): Promise<{ checked: boolean; isMember: boolean; status: string }> {
  if (!tokens.length || !channelId || !/^\d{5,20}$/.test(telegramUserId)) {
    return { checked: false, isMember: false, status: 'unavailable' };
  }
  const cleanChannel = channelId.trim();
  for (const token of tokens) {
    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(cleanChannel)}&user_id=${encodeURIComponent(telegramUserId)}`
      );
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; result?: { status?: string } };
      if (data.ok && data.result && typeof data.result.status === 'string') {
        const st = data.result.status.toLowerCase();
        return { checked: true, isMember: VALID_MEMBER_STATUSES.has(st), status: st };
      }
    } catch {
      // try next token
    }
  }
  return { checked: false, isMember: false, status: 'check_failed' };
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
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9_]/g, '') || DEFAULT_CONFIG.botUsername;
  const channelId = String(envChannel || stored?.channelId || DEFAULT_CONFIG.channelId).trim();
  const channelInviteUrl = String(stored?.channelInviteUrl || DEFAULT_CONFIG.channelInviteUrl).trim();
  return {
    enabled: Boolean(stored?.enabled),
    channelId,
    channelInviteUrl: /^https?:\/\//i.test(channelInviteUrl) ? channelInviteUrl : DEFAULT_CONFIG.channelInviteUrl,
    botUsername,
    maxDevicesPerTelegramId: 1,
    updatedAt: stored?.updatedAt,
  };
}

function isSameOrigin(request: Request, reqUrl: URL): boolean {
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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  if (!isSameOrigin(context.request, reqUrl)) {
    return Response.json({ ok: false, error: 'Same-origin verification required' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }

  let body: {
    action?: unknown;
    deviceInstallId?: unknown;
    sessionCode?: unknown;
    email?: unknown;
    telegramUserId?: unknown;
    forceFresh?: unknown;
  } = {};
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'recheck';
  const deviceInstallId = typeof body.deviceInstallId === 'string' ? body.deviceInstallId.trim().slice(0, 128) : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const tokens = getVerificationBotTokens(context.env);

  const { value: storedCfg } = await readSupabaseJson<Partial<TgGateConfig>>(context.env, TG_GATE_CONFIG_HEADING);
  const config = resolveGateConfig(storedCfg, context.env);

  if (action === 'init') {
    if (!deviceInstallId) {
      return Response.json({ ok: false, error: 'Missing device identifier' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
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
          sessions[k] = v;
        }
      }
    }
    sessions[sessionCode] = {
      sessionCode,
      deviceInstallId,
      email: email || undefined,
      status: 'pending',
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      updatedAt: now,
    };
    await writeSupabaseJson(context.env, TG_VERIFY_SESSIONS_HEADING, rowId, sessions);

    return Response.json(
      {
        ok: true,
        enabled: config.enabled,
        sessionCode,
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        deepLink: `https://t.me/${config.botUsername}?start=verify_${sessionCode}`,
        expiresAt: now + SESSION_TTL_MS,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }

  if (action === 'status') {
    const code = typeof body.sessionCode === 'string' ? body.sessionCode.trim().toUpperCase() : '';
    if (!code) {
      return Response.json({ ok: false, error: 'Missing sessionCode' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }
    const { value: storedSessions } = await readSupabaseJson<Record<string, TgVerifySession>>(
      context.env,
      TG_VERIFY_SESSIONS_HEADING
    );
    const session = storedSessions?.[code];
    if (!session) {
      return Response.json({ ok: true, status: 'expired', verified: false }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
    }
    if (deviceInstallId && session.deviceInstallId && session.deviceInstallId !== deviceInstallId) {
      return Response.json({ ok: true, status: 'device_locked', verified: false }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
    }
    if (Date.now() > session.expiresAt && session.status === 'pending') {
      return Response.json({ ok: true, status: 'expired', verified: false }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
    }
    return Response.json(
      {
        ok: true,
        status: session.status,
        verified: session.status === 'verified',
        telegramUserId: session.telegramUserId,
        telegramUsername: session.telegramUsername,
        telegramName: session.telegramName,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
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
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }

  const targetTgId = typeof body.telegramUserId === 'string' ? body.telegramUserId.trim() : '';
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
      if (m && m.deviceInstallId === deviceInstallId) {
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
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }

  if (matched.revoked || matched.status === 'revoked') {
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: false,
        status: 'revoked',
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        member: {
          telegramUserId: matched.telegramUserId,
          telegramUsername: matched.telegramUsername,
          telegramName: matched.telegramName,
          deviceInstallId: matched.deviceInstallId,
          status: 'revoked',
          lastCheckedAt: matched.lastCheckedAt,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }

  const now = Date.now();
  const isCacheFresh = !forceFresh && now - (matched.lastCheckedAt || 0) < MEMBER_RECHECK_CACHE_MS;
  if (isCacheFresh) {
    const stillValid = VALID_MEMBER_STATUSES.has(matched.status);
    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: stillValid,
        status: stillValid ? 'verified' : 'not_subscribed',
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        cached: true,
        member: matched,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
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

    return Response.json(
      {
        ok: true,
        enabled: true,
        verified: liveCheck.isMember,
        status: liveCheck.isMember ? 'verified' : 'not_subscribed',
        telegramStatus: liveCheck.status,
        botUsername: config.botUsername,
        channelInviteUrl: config.channelInviteUrl,
        member: matched,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }

  // Fallback if Telegram API is temporarily unreachable: keep previously verified status within grace
  const fallbackValid = VALID_MEMBER_STATUSES.has(matched.status);
  return Response.json(
    {
      ok: true,
      enabled: true,
      verified: fallbackValid,
      status: fallbackValid ? 'verified' : 'check_failed',
      botUsername: config.botUsername,
      channelInviteUrl: config.channelInviteUrl,
      member: matched,
    },
    { status: 200, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
  );
}
