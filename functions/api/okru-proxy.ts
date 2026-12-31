// Cloudflare Pages Function: CORS & Range-forwarding Video/HLS Proxy for OK.ru / VK direct streams

interface ProxyEnv {
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_BOT_API_SERVER?: string;
  STREAM_SIGNING_SECRET?: string;
}

const DEV_LOCAL_SIGNING_SECRET = 'afp-local-dev-only-key';
const STREAM_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_RANGE_CHUNK_BYTES = 12 * 1024 * 1024;
const VIDEO_AUDIO_BYPASS_RE = /\.(mp4|m4v|m3u8|m3u|ts|m4s|mpd|webm|mkv|mov|mp3|m4a|aac|wav|ogg|oga|opus|flac)(?:$|[?#&])|\/audio\//i;
const AUDIO_EXT_RE = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(?:$|[?#&])|\/audio\//i;
const SUBTITLE_EXT_RE = /\.(srt|vtt|ass|ssa|sub|txt)(?:$|[?#&])/i;

function resolveSigningSecret(envSecret: string | undefined, hostname: string): string {
  const configured = (envSecret || '').trim();
  if (configured) return configured;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  if (!isLocal) {
    console.warn('[AsiaFlix Security] STREAM_SIGNING_SECRET is missing in production environment. Set STREAM_SIGNING_SECRET in Cloudflare/Server environment variables.');
  }
  return DEV_LOCAL_SIGNING_SECRET;
}
const SCRAPER_UA_RE =
  /\b(idm|internet download manager|1dm|adm|yt-dlp|youtube-dl|ffmpeg|curl|wget|aria2|python|scrapy|postman|insomnia|axel|fdm|jdownloader|httrack|shortcuts|backgroundshortcutrunner|apple-shortcuts|scriptable)\b/i;

function getAllowedHosts(request: Request, reqUrl: URL): Set<string> {
  const hosts = new Set<string>([reqUrl.host.toLowerCase()]);
  const fwdHost = (request.headers.get('x-forwarded-host') || '').split(',')[0]?.trim().toLowerCase();
  if (fwdHost) hosts.add(fwdHost);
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

function buildSameOriginCorsHeaders(request: Request, reqUrl: URL, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    ...extra,
  };
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      if (isSameOriginHost(new URL(origin).host, getAllowedHosts(request, reqUrl))) {
        headers['Access-Control-Allow-Origin'] = origin;
      }
    } catch {
      // ignore malformed origin
    }
  }
  return headers;
}

function applySameOriginCorsToHeaders(target: Headers, request: Request, reqUrl: URL): void {
  target.set('Vary', 'Origin');
  target.set('X-Content-Type-Options', 'nosniff');
  target.set('X-Robots-Tag', 'noindex, nofollow');
  target.set('Content-Disposition', 'inline');
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      if (isSameOriginHost(new URL(origin).host, getAllowedHosts(request, reqUrl))) {
        target.set('Access-Control-Allow-Origin', origin);
      }
    } catch {
      // ignore malformed origin
    }
  }
}

function checkAntiTheftRequest(request: Request, reqUrl: URL): string | null {
  const secDest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const secMode = (request.headers.get('sec-fetch-mode') || '').toLowerCase();
  if (secDest === 'document' || secMode === 'navigate') {
    return 'Direct stream navigation blocked';
  }
  const ua = (request.headers.get('user-agent') || '').trim();
  if (!ua || SCRAPER_UA_RE.test(ua)) {
    return 'Download manager or scraper blocked';
  }
  const accept = (request.headers.get('accept') || '').toLowerCase();
  if (
    accept.includes('text/html') &&
    !accept.includes('*/*') &&
    !accept.includes('video/') &&
    !accept.includes('audio/') &&
    !accept.includes('application/json')
  ) {
    return 'Direct browser tab blocked';
  }
  const allowedHosts = getAllowedHosts(request, reqUrl);
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  let hasSameOriginProof = secFetchSite === 'same-origin';
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      if (!isSameOriginHost(new URL(origin).host, allowedHosts)) {
        return 'Cross-origin stream blocked';
      }
      hasSameOriginProof = true;
    } catch {
      return 'Invalid origin';
    }
  }
  const referer = (request.headers.get('referer') || '').trim();
  if (referer) {
    try {
      if (!isSameOriginHost(new URL(referer).host, allowedHosts)) {
        return 'External referer blocked';
      }
      hasSameOriginProof = true;
    } catch {
      return 'Invalid referer';
    }
  }
  const hasSignedToken = Boolean(
    reqUrl.searchParams.get('st') || reqUrl.searchParams.get('t')
  );
  if (!hasSameOriginProof && !hasSignedToken) {
    return 'Same-origin verification required';
  }
  return null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(token: string): Uint8Array | null {
  if (!token) return null;
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function extractIpPrefix(request: Request): string {
  const rawIp =
    (request.headers.get('cf-connecting-ip') || '').trim() ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0]?.trim() ||
    '';
  if (!rawIp) return 'local';
  if (rawIp.includes('.')) {
    const parts = rawIp.split('.');
    return parts.length >= 3 ? `${parts[0]}.${parts[1]}.${parts[2]}` : rawIp;
  }
  if (rawIp.includes(':')) {
    return rawIp.split(':').slice(0, 4).join(':');
  }
  return rawIp;
}

function readCookie(request: Request, name: string): string {
  const cookieHeader = request.headers.get('cookie') || '';
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    if (part.slice(0, eqIdx).trim() === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return '';
}

function readCallerDeviceId(request: Request, reqUrl: URL): string {
  return (
    (request.headers.get('x-afp-device-id') || '').trim() ||
    (reqUrl.searchParams.get('did') || '').trim() ||
    (reqUrl.searchParams.get('deviceId') || '').trim() ||
    ''
  ).slice(0, 128);
}

async function computeBindingHash(request: Request): Promise<string> {
  const ipPrefix = extractIpPrefix(request);
  const ua = (request.headers.get('user-agent') || '').trim().slice(0, 200);
  const material = `${ipPrefix}|${ua}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material)));
  return Array.from(digest.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clampRangeHeader(rangeHeader: string): string {
  const clean = (rangeHeader || '').trim();
  const match = clean.match(/^bytes=(\d+)-(\d*)$/i);
  if (!match) return '';
  const start = parseInt(match[1], 10);
  if (!Number.isFinite(start) || start < 0) return '';
  if (!match[2]) {
    return `bytes=${start}-${start + MAX_RANGE_CHUNK_BYTES - 1}`;
  }
  const end = parseInt(match[2], 10);
  if (!Number.isFinite(end) || end < start) return '';
  const clampedEnd = Math.min(end, start + MAX_RANGE_CHUNK_BYTES - 1);
  return `bytes=${start}-${clampedEnd}`;
}

async function signRawPayload(obj: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
  const rawPayload = enc.encode(JSON.stringify(obj));
  const xored = new Uint8Array(rawPayload.length);
  for (let i = 0; i < rawPayload.length; i++) {
    xored[i] = rawPayload[i] ^ keyBytes[i % keyBytes.length];
  }
  const encPayload = bytesToBase64Url(xored);
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(encPayload));
  const sig = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${encPayload}.${sig}`;
}

async function verifySignedPayload(token: string, secret: string): Promise<Record<string, unknown> | null> {
  if (!token || token.length > 4096) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;
  const encPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encPayload || !providedSig) return null;
  try {
    const enc = new TextEncoder();
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSigBuf = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(encPayload));
    const expectedSig = bytesToBase64Url(new Uint8Array(expectedSigBuf));
    if (!timingSafeEqualStr(providedSig, expectedSig)) return null;

    const xored = base64UrlToBytes(encPayload);
    if (!xored) return null;
    const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
    const plain = new Uint8Array(xored.length);
    for (let i = 0; i < xored.length; i++) {
      plain[i] = xored[i] ^ keyBytes[i % keyBytes.length];
    }
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function unwrapVaultUrlIfSealed(raw: string, secret: string): Promise<string | null> {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('afp_vault://')) return trimmed;
  const rawToken = trimmed.slice('afp_vault://'.length).replace(/^(?:ok|tb|fn|pd|st)\./, '');
  const payload = await verifySignedPayload(rawToken, secret);
  if (!payload || typeof payload.u !== 'string' || !/^https?:\/\//i.test(payload.u)) return null;
  return payload.u.trim();
}

async function signStreamToken(
  payload: { u: string; ck?: string; r?: string; exp?: number; bnd?: string },
  secret: string
): Promise<string> {
  return signRawPayload(
    {
      u: payload.u,
      ck: payload.ck || '',
      r: payload.r || '',
      exp: payload.exp || Date.now() + STREAM_TOKEN_TTL_MS,
      ...(payload.bnd ? { bnd: payload.bnd } : {}),
    },
    secret
  );
}

async function verifyStreamToken(
  token: string,
  secret: string
): Promise<{ u: string; ck: string; r: string; exp: number; bnd: string; expired: boolean } | null> {
  const parsed = await verifySignedPayload(token, secret);
  if (!parsed) return null;
  const u = typeof parsed.u === 'string' ? parsed.u.trim() : '';
  const ck = typeof parsed.ck === 'string' ? parsed.ck.trim() : '';
  const r = typeof parsed.r === 'string' ? parsed.r.trim() : '';
  const exp = typeof parsed.exp === 'number' ? parsed.exp : 0;
  const bnd = typeof parsed.bnd === 'string' ? parsed.bnd.trim() : '';
  if (!u || !Number.isFinite(exp)) return null;
  return { u, ck, r, exp, bnd, expired: Date.now() > exp };
}

interface PagesContext {
  request: Request;
  env?: ProxyEnv;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);

function getTelegramApiBaseUrl(env?: ProxyEnv): string {
  const custom = (env?.TELEGRAM_BOT_API_SERVER || '').trim().replace(/\/+$/, '');
  if (custom && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(custom)) {
    return custom;
  }
  return 'https://api.telegram.org';
}

function collectTelegramFileTokens(env?: ProxyEnv): string[] {
  if (!env) return [];
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const raw = [
    env.TELEGRAM_ASSISTANT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
    ...extraTokens,
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const tk of raw) {
    if (tk && isValidBotTokenFormat(tk) && !seen.has(tk)) {
      seen.add(tk);
      valid.push(tk);
    }
  }
  return valid;
}

function inferTelegramMediaContentType(filePath: string, headerCt: string): string {
  const lower = filePath.split(/[?#]/)[0].toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga') || lower.endsWith('.opus')) return 'audio/ogg';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (headerCt && headerCt !== 'application/octet-stream' && headerCt !== 'binary/octet-stream') return headerCt;
  return 'application/octet-stream';
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const ALLOWED_HOST_SUFFIXES = [
  'ok.ru',
  'okcdn.ru',
  'mycdn.me',
  'mail.ru',
  'vk.com',
  'vkvideo.ru',
  'vkuser.net',
  'vkuservideo.net',
  'vk-cdn.net',
  'userapi.com',
  'vk.me',
  'archive.org',
  'catbox.moe',
  'huggingface.co',
  'hf.co',
  'cdn-lfs.huggingface.co',
  'cdn-lfs-us-1.huggingface.co',
  'cdn-lfs-eu-1.huggingface.co',
  'xethub.hf.co',
  'raw.githubusercontent.com',
  'github.com',
  'objects.githubusercontent.com',
  'drive.google.com',
  'googleusercontent.com',
  'ibb.co',
  'i.ibb.co',
  'upload.wikimedia.org',
  'wsrv.nl',
  'images.unsplash.com',
  'image.tmdb.org',
  'imgur.com',
  'i.imgur.com',
  'postimg.cc',
  'i.postimg.cc',
  'telesco.pe',
  't.me',
  'telegram.org',
  'cdn-telegram.org',
  'telegram-cdn.org',
];

function isPublicNonPrivateHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
    h === '::1' ||
    h === '::'
  ) {
    return false;
  }
  return true;
}

function isAllowedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!isPublicNonPrivateHost(h)) {
    return false;
  }
  return ALLOWED_HOST_SUFFIXES.some((suffix) => h === suffix || h.endsWith(`.${suffix}`));
}

function fromBase64Url(token: string): string {
  if (!token) return '';
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

async function rewriteHlsPlaylist(
  playlist: string,
  baseUrl: URL,
  ckToken: string,
  ref: string,
  secret: string,
  bnd = ''
): Promise<string> {
  const wrapUrl = async (target: string): Promise<string> => {
    const resolved = new URL(target, baseUrl).toString();
    const token = await signStreamToken(
      { u: resolved, ck: ckToken || '', r: ref || '', exp: Date.now() + STREAM_TOKEN_TTL_MS, bnd: bnd || undefined },
      secret
    );
    return `/api/okru-proxy?st=${encodeURIComponent(token)}`;
  };

  const lines = playlist.split(/\r?\n/);
  const out = await Promise.all(
    lines.map(async (line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        const matches = [...line.matchAll(/URI="([^"]+)"/gi)];
        if (matches.length === 0) return line;
        let updated = line;
        for (const m of matches) {
          const uri = m[1];
          try {
            const signed = await wrapUrl(uri);
            updated = updated.replace(`URI="${uri}"`, `URI="${signed}"`);
          } catch {
            // keep original URI if URL parsing fails
          }
        }
        return updated;
      }
      try {
        return await wrapUrl(trimmed);
      } catch {
        return line;
      }
    })
  );
  return out.join('\n');
}

export async function onRequestOptions(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  return new Response(null, {
    status: 204,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type, X-AFP-Stream, X-AFP-Device-Id',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Type',
    }),
  });
}

function readUint32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>>
    0
  );
}

function readBoxHeader(buf: Uint8Array, offset: number, end: number): {
  type: string;
  size: number;
  headerSize: number;
} | null {
  if (offset + 8 > end) return null;
  let size = readUint32BE(buf, offset);
  const type = String.fromCharCode(
    buf[offset + 4],
    buf[offset + 5],
    buf[offset + 6],
    buf[offset + 7]
  );
  let headerSize = 8;
  if (size === 1) {
    if (offset + 16 > end) return null;
    const hi = readUint32BE(buf, offset + 8);
    const lo = readUint32BE(buf, offset + 12);
    size = hi * 4294967296 + lo;
    headerSize = 16;
  } else if (size === 0) {
    size = end - offset;
  }
  if (size < headerSize || offset + size > end) return null;
  return { type, size, headerSize };
}

const PACKED_LANG_OVERRIDES: Record<number, string> = {
  0x1109: 'hin',
  0x212e: 'hin',
  0x25c4: 'ind',
  0x158e: 'jpn',
  0x2a0e: 'jpn',
  0x0c09: 'chi',
  0x0d09: 'chi',
  0x6d0f: 'zho',
  0x15c7: 'eng',
  0x050e: 'eng',
  0x2df2: 'kor',
  0x1404: 'und',
  0x55c4: 'und',
};

function decodeIso639Packed(rawCode: number): string {
  if (PACKED_LANG_OVERRIDES[rawCode]) return PACKED_LANG_OVERRIDES[rawCode];
  const c1 = ((rawCode >> 10) & 0x1f) + 0x60;
  const c2 = ((rawCode >> 5) & 0x1f) + 0x60;
  const c3 = (rawCode & 0x1f) + 0x60;
  if (c1 >= 0x61 && c1 <= 0x7a && c2 >= 0x61 && c2 <= 0x7a && c3 >= 0x61 && c3 <= 0x7a) {
    return String.fromCharCode(c1, c2, c3).toLowerCase();
  }
  return '';
}

const FRIENDLY_LANG_NAMES: Record<string, string> = {
  hi: 'Hindi',
  hin: 'Hindi',
  ind: 'Hindi',
  hindi: 'Hindi',
  ko: 'Korean',
  kor: 'Korean',
  ja: 'Japanese',
  jpn: 'Japanese',
  zh: 'Chinese',
  chi: 'Chinese',
  zho: 'Chinese',
  cmn: 'Chinese',
  en: 'English',
  eng: 'English',
  ta: 'Tamil',
  tam: 'Tamil',
  te: 'Telugu',
  tel: 'Telugu',
  th: 'Thai',
  tha: 'Thai',
  ml: 'Malayalam',
  mal: 'Malayalam',
  kn: 'Kannada',
  kan: 'Kannada',
  mr: 'Marathi',
  mar: 'Marathi',
  bn: 'Bengali',
  ben: 'Bengali',
  es: 'Spanish',
  spa: 'Spanish',
};

function isHindiTrackMatch(lang: string, label: string): boolean {
  return (
    /^(hi|hin|hindi|ind)$/i.test(lang.trim()) ||
    /(hindi|hin|हिंदी|हिन्दी|hinglish)/i.test(label)
  );
}

function formatTrackDisplayLabel(lang: string, rawName: string, index: number): string {
  const cleanLang = lang.trim().toLowerCase();
  const friendlyLang = FRIENDLY_LANG_NAMES[cleanLang] || '';
  const cleanedRaw = rawName
    .replace(/\0/g, '')
    .replace(/^(SoundHandler|AudioHandler|VideoHandler|ISO Media.*|GPAC.*|Bento4.*)$/i, '')
    .trim();

  if (cleanedRaw && !/^track\s*\d+$/i.test(cleanedRaw)) {
    if (friendlyLang && !cleanedRaw.toLowerCase().includes(friendlyLang.toLowerCase())) {
      return `${friendlyLang} (${cleanedRaw})`;
    }
    return cleanedRaw;
  }
  if (friendlyLang) return friendlyLang;
  if (cleanLang && cleanLang !== 'und') return cleanLang.toUpperCase();
  return `Audio Track ${index + 1}`;
}

export interface ProbedAudioTrack {
  index: number;
  trackNumber: number;
  language: string;
  shortCode?: string;
  channels?: number;
  channelLabel?: string;
  label: string;
  isHindi: boolean;
}

const EDGE_SHORT_CODES: Record<string, string> = {
  hi: 'HIN',
  hin: 'HIN',
  ind: 'HIN',
  hindi: 'HIN',
  en: 'ENG',
  eng: 'ENG',
  ko: 'KOR',
  kor: 'KOR',
  ja: 'JPN',
  jpn: 'JPN',
  zh: 'CHI',
  chi: 'CHI',
  zho: 'CHI',
  cmn: 'CHI',
  ta: 'TAM',
  tam: 'TAM',
  te: 'TEL',
  tel: 'TEL',
  th: 'THA',
  tha: 'THA',
  ml: 'MAL',
  mal: 'MAL',
  kn: 'KAN',
  kan: 'KAN',
  mr: 'MAR',
  mar: 'MAR',
  bn: 'BEN',
  ben: 'BEN',
  es: 'SPA',
  spa: 'SPA',
};

function getEdgeTrackShortCode(lang: string, label: string): string {
  const clean = (lang || '').trim().toLowerCase();
  if (EDGE_SHORT_CODES[clean]) return EDGE_SHORT_CODES[clean];
  const low = (label || '').toLowerCase();
  if (/hindi|hinglish|हिंदी|हिन्दी/.test(low)) return 'HIN';
  if (/english/.test(low)) return 'ENG';
  if (/korean/.test(low)) return 'KOR';
  if (/japanese/.test(low)) return 'JPN';
  if (/chinese|mandarin/.test(low)) return 'CHI';
  if (/tamil/.test(low)) return 'TAM';
  if (/telugu/.test(low)) return 'TEL';
  if (/thai/.test(low)) return 'THA';
  if (clean && clean !== 'und') return clean.slice(0, 3).toUpperCase();
  return 'AUD';
}

function getEdgeChannelLabel(channels: number): string {
  if (channels >= 8) return '7.1';
  if (channels >= 6) return '5.1';
  if (channels === 1) return 'Mono';
  return 'Stereo';
}

interface ParsedMp4AudioTrack {
  index: number;
  trackNumber: number;
  tkhdOffset: number;
  hdlrSubtypeOffset: number;
  lang: string;
  rawLangCode: number;
  handlerName: string;
  label: string;
  isHindi: boolean;
}

function readMp4UdtaTrackName(buf: Uint8Array, udtaStart: number, udtaEnd: number): string {
  let pos = udtaStart;
  while (pos + 8 <= udtaEnd) {
    const child = readBoxHeader(buf, pos, udtaEnd);
    if (!child) break;
    if (child.type === 'name' && child.size > child.headerSize) {
      const txt = new TextDecoder()
        .decode(buf.subarray(pos + child.headerSize, pos + child.size))
        .replace(/\0+/g, '')
        .trim();
      if (txt) return txt;
    } else if (child.type === 'meta' && child.size > child.headerSize + 4) {
      // meta is a FullBox (+4 version/flags)
      const txt = readMp4UdtaTrackName(buf, pos + child.headerSize + 4, pos + child.size);
      if (txt) return txt;
    }
    pos += child.size;
  }
  return '';
}

function parseMp4AudioTracksFromMoov(moovBuf: Uint8Array): ParsedMp4AudioTrack[] {
  const moovHdr = readBoxHeader(moovBuf, 0, moovBuf.length);
  if (!moovHdr || moovHdr.type !== 'moov') return [];

  const sounTracks: ParsedMp4AudioTrack[] = [];
  let pos = moovHdr.headerSize;
  const moovEnd = Math.min(moovBuf.length, moovHdr.size);

  while (pos + 8 <= moovEnd) {
    const child = readBoxHeader(moovBuf, pos, moovEnd);
    if (!child) break;
    if (child.type === 'trak') {
      let tkhdOffset = -1;
      let trackId = 0;
      let hdlrSubtypeOffset = -1;
      let handlerType = '';
      let handlerName = '';
      let udtaName = '';
      let lang = '';
      let rawLangCode = 0;

      let tPos = pos + child.headerSize;
      const trakEnd = pos + child.size;
      while (tPos + 8 <= trakEnd) {
        const tChild = readBoxHeader(moovBuf, tPos, trakEnd);
        if (!tChild) break;
        if (tChild.type === 'tkhd' && tChild.size >= 24) {
          tkhdOffset = tPos;
          const version = moovBuf[tPos + tChild.headerSize];
          const idOff = tPos + tChild.headerSize + (version === 1 ? 20 : 12);
          if (idOff + 4 <= tPos + tChild.size) {
            trackId = readUint32BE(moovBuf, idOff);
          }
        } else if (tChild.type === 'udta') {
          udtaName = readMp4UdtaTrackName(moovBuf, tPos + tChild.headerSize, tPos + tChild.size);
        } else if (tChild.type === 'mdia') {
          let mPos = tPos + tChild.headerSize;
          const mdiaEnd = tPos + tChild.size;
          while (mPos + 8 <= mdiaEnd) {
            const mChild = readBoxHeader(moovBuf, mPos, mdiaEnd);
            if (!mChild) break;
            if (mChild.type === 'hdlr' && mChild.size >= 24) {
              hdlrSubtypeOffset = mPos + 16;
              handlerType = String.fromCharCode(
                moovBuf[mPos + 16],
                moovBuf[mPos + 17],
                moovBuf[mPos + 18],
                moovBuf[mPos + 19]
              );
              if (mChild.size > 32) {
                const nameBytes = moovBuf.subarray(mPos + 32, mPos + mChild.size);
                handlerName = new TextDecoder()
                  .decode(nameBytes)
                  .replace(/\0+$/g, '')
                  .trim();
              }
            } else if (mChild.type === 'mdhd' && mChild.size >= 30) {
              const version = moovBuf[mPos + 8];
              const langPos = version === 1 ? mPos + 40 : mPos + 28;
              if (langPos + 2 <= mPos + mChild.size) {
                rawLangCode = (moovBuf[langPos] << 8) | moovBuf[langPos + 1];
                lang = decodeIso639Packed(rawLangCode);
              }
            }
            mPos += mChild.size;
          }
        }
        tPos += tChild.size;
      }

      if (handlerType === 'soun' && tkhdOffset >= 0) {
        const idx = sounTracks.length;
        const rawLabel = udtaName || handlerName;
        const label = formatTrackDisplayLabel(lang, rawLabel, idx);
        const isHindi = isHindiTrackMatch(lang, `${rawLabel} ${label}`);
        sounTracks.push({
          index: idx,
          trackNumber: trackId > 0 ? trackId : idx + 1,
          tkhdOffset,
          hdlrSubtypeOffset,
          lang: lang || 'und',
          rawLangCode,
          handlerName: rawLabel,
          label,
          isHindi,
        });
      }
    }
    pos += child.size;
  }

  return sounTracks;
}

function readEbmlVint(buf: Uint8Array, offset: number, maskWidthBit: boolean): { value: number; length: number } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if (first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > buf.length) return null;
  let value = maskWidthBit ? first & (mask - 1) : first;
  for (let i = 1; i < length; i++) {
    value = value * 256 + buf[offset + i];
  }
  // Check unknown/all-ones size in VINT
  if (maskWidthBit) {
    const allOnes = Math.pow(2, 7 * length) - 1;
    if (value === allOnes) value = -1;
  }
  return { value, length };
}

function parseMkvAudioTracks(buf: Uint8Array): ProbedAudioTrack[] {
  // Find MKV Tracks master element ID: 0x1654AE6B
  let tracksContentStart = -1;
  let tracksContentEnd = buf.length;

  for (let i = 0; i + 8 <= buf.length; i++) {
    if (
      buf[i] === 0x16 &&
      buf[i + 1] === 0x54 &&
      buf[i + 2] === 0xae &&
      buf[i + 3] === 0x6b
    ) {
      const sizeVint = readEbmlVint(buf, i + 4, true);
      if (sizeVint && (sizeVint.value > 2 || sizeVint.value === -1)) {
        const start = i + 4 + sizeVint.length;
        const end = sizeVint.value > 0 ? Math.min(buf.length, start + sizeVint.value) : buf.length;
        // Sanity check: look for TrackEntry (0xAE) quickly inside first 64 bytes
        if (start + 4 <= end) {
          tracksContentStart = start;
          tracksContentEnd = end;
          break;
        }
      }
    }
  }

  if (tracksContentStart < 0) return [];

  const audioTracks: ProbedAudioTrack[] = [];
  let pos = tracksContentStart;

  while (pos + 2 < tracksContentEnd) {
    const idV = readEbmlVint(buf, pos, false);
    if (!idV) break;
    const sizeV = readEbmlVint(buf, pos + idV.length, true);
    if (!sizeV) break;
    const childStart = pos + idV.length + sizeV.length;
    const childEnd = sizeV.value >= 0 ? Math.min(tracksContentEnd, childStart + sizeV.value) : tracksContentEnd;

    // TrackEntry ID = 0xAE
    if (idV.value === 0xae) {
      let trackType = 0;
      let trackNum = 0;
      let lang = '';
      let trackName = '';
      let channels = 2;

      let ep = childStart;
      while (ep + 2 < childEnd) {
        const subId = readEbmlVint(buf, ep, false);
        if (!subId) break;
        const subSz = readEbmlVint(buf, ep + subId.length, true);
        if (!subSz || subSz.value < 0) break;
        const sStart = ep + subId.length + subSz.length;
        const sEnd = Math.min(childEnd, sStart + subSz.value);

        if (subId.value === 0x83) {
          // TrackType
          let v = 0;
          for (let k = sStart; k < sEnd; k++) v = (v << 8) | buf[k];
          trackType = v;
        } else if (subId.value === 0xd7) {
          // TrackNumber
          let v = 0;
          for (let k = sStart; k < sEnd; k++) v = v * 256 + buf[k];
          trackNum = v;
        } else if (subId.value === 0x22b59c || subId.value === 0x22b59d) {
          // Language (0x22B59C) or LanguageBCP47 (0x22B59D)
          const lStr = new TextDecoder().decode(buf.subarray(sStart, sEnd)).replace(/\0+$/g, '').trim();
          if (lStr) lang = lStr;
        } else if (subId.value === 0x536e) {
          // Name
          trackName = new TextDecoder().decode(buf.subarray(sStart, sEnd)).replace(/\0+$/g, '').trim();
        } else if (subId.value === 0xe1) {
          // Audio master element -> read Channels (0x9F)
          let ap = sStart;
          while (ap + 2 < sEnd) {
            const aId = readEbmlVint(buf, ap, false);
            if (!aId) break;
            const aSz = readEbmlVint(buf, ap + aId.length, true);
            if (!aSz || aSz.value < 0) break;
            const aStart = ap + aId.length + aSz.length;
            const aEnd = Math.min(sEnd, aStart + aSz.value);
            if (aId.value === 0x9f && aStart < aEnd) {
              let chVal = 0;
              for (let k = aStart; k < aEnd; k++) chVal = (chVal << 8) | buf[k];
              if (chVal >= 1 && chVal <= 16) channels = chVal;
            }
            ap = aEnd;
          }
        }
        ep = sEnd;
      }

      if (trackType === 2) {
        const idx = audioTracks.length;
        const label = formatTrackDisplayLabel(lang, trackName, idx);
        const normLang = lang || 'und';
        audioTracks.push({
          index: idx,
          trackNumber: trackNum > 0 ? trackNum : idx + 1,
          language: normLang,
          shortCode: getEdgeTrackShortCode(normLang, label),
          channels,
          channelLabel: getEdgeChannelLabel(channels),
          label,
          isHindi: isHindiTrackMatch(lang, `${trackName} ${label}`),
        });
      }
    }

    if (childEnd <= pos) break;
    pos = childEnd;
  }

  return audioTracks;
}

function parseTotalSizeFromContentRange(cr: string | null): number {
  if (!cr) return 0;
  const m = /\/(\d+)\s*$/.exec(cr.trim());
  return m ? parseInt(m[1], 10) || 0 : 0;
}

async function probeUpstreamAudioTracks(
  fetchRange: (rangeValue: string) => Promise<Response>,
  urlHint = ''
): Promise<ProbedAudioTrack[]> {
  try {
    const headResp = await fetchRange('bytes=0-524287');
    if (!headResp.ok && headResp.status !== 206) return [];
    const headBuf = new Uint8Array(await headResp.arrayBuffer());
    if (headBuf.length < 16) return [];

    const totalSize = parseTotalSizeFromContentRange(headResp.headers.get('content-range'));
    const ct = (headResp.headers.get('content-type') || '').toLowerCase();
    const isEbml =
      (headBuf[0] === 0x1a && headBuf[1] === 0x45 && headBuf[2] === 0xdf && headBuf[3] === 0xa3) ||
      ct.includes('matroska') ||
      ct.includes('webm') ||
      /\.(mkv|webm)(\?|$)/i.test(urlHint);

    if (isEbml) {
      const mkvTracks = parseMkvAudioTracks(headBuf);
      if (mkvTracks.length > 0) return mkvTracks;
      if (totalSize > headBuf.length) {
        const tailStart = Math.max(0, totalSize - 524288);
        const tailResp = await fetchRange(`bytes=${tailStart}-${totalSize - 1}`);
        if (tailResp.ok || tailResp.status === 206) {
          const tailBuf = new Uint8Array(await tailResp.arrayBuffer());
          return parseMkvAudioTracks(tailBuf);
        }
      }
      return [];
    }

    // MP4 / MOV box scan from byte 0
    let pos = 0;
    let sawMdatBeforeMoov = false;
    while (pos + 8 <= headBuf.length) {
      let boxSize = readUint32BE(headBuf, pos);
      const boxType = String.fromCharCode(
        headBuf[pos + 4],
        headBuf[pos + 5],
        headBuf[pos + 6],
        headBuf[pos + 7]
      );
      if (boxSize === 1 && pos + 16 <= headBuf.length) {
        boxSize = readUint32BE(headBuf, pos + 8) * 4294967296 + readUint32BE(headBuf, pos + 12);
      }
      if (boxSize < 8) break;

      if (boxType === 'moov') {
        let moovBytes: Uint8Array | null = null;
        if (pos + boxSize <= headBuf.length) {
          moovBytes = headBuf.subarray(pos, pos + boxSize);
        } else if (boxSize <= 16 * 1024 * 1024) {
          const moovResp = await fetchRange(`bytes=${pos}-${pos + boxSize - 1}`);
          if (moovResp.ok || moovResp.status === 206) {
            moovBytes = new Uint8Array(await moovResp.arrayBuffer());
          }
        }
        if (moovBytes) {
          return parseMp4AudioTracksFromMoov(moovBytes).map((t) => ({
            index: t.index,
            trackNumber: t.trackNumber,
            language: t.lang,
            shortCode: getEdgeTrackShortCode(t.lang, t.label),
            channels: 2,
            channelLabel: 'Stereo',
            label: t.label,
            isHindi: t.isHindi,
          }));
        }
        break;
      }

      if (boxType === 'mdat') {
        sawMdatBeforeMoov = true;
        if (totalSize > 0 && pos + boxSize < totalSize && totalSize - (pos + boxSize) <= 16 * 1024 * 1024) {
          const afterMdatStart = pos + boxSize;
          const tailResp = await fetchRange(`bytes=${afterMdatStart}-${Math.min(totalSize - 1, afterMdatStart + 2 * 1024 * 1024 - 1)}`);
          if (tailResp.ok || tailResp.status === 206) {
            const tailBuf = new Uint8Array(await tailResp.arrayBuffer());
            let tp = 0;
            while (tp + 8 <= tailBuf.length) {
              const tb = readBoxHeader(tailBuf, tp, tailBuf.length);
              if (tb && tb.type === 'moov') {
                return parseMp4AudioTracksFromMoov(tailBuf.subarray(tp, tp + tb.size)).map((t) => ({
                  index: t.index,
                  trackNumber: t.trackNumber,
                  language: t.lang,
                  shortCode: getEdgeTrackShortCode(t.lang, t.label),
                  channels: 2,
                  channelLabel: 'Stereo',
                  label: t.label,
                  isHindi: t.isHindi,
                }));
              }
              const sz = readUint32BE(tailBuf, tp);
              if (sz < 8) break;
              tp += sz;
            }
          }
        }
        break;
      }

      pos += boxSize;
    }

    if (sawMdatBeforeMoov && totalSize > 524288) {
      const tailLen = Math.min(1048576, totalSize);
      const tailStart = totalSize - tailLen;
      const tailResp = await fetchRange(`bytes=${tailStart}-${totalSize - 1}`);
      if (tailResp.ok || tailResp.status === 206) {
        const tailBuf = new Uint8Array(await tailResp.arrayBuffer());
        for (let i = 4; i + 8 <= tailBuf.length; i++) {
          if (
            tailBuf[i] === 0x6d &&
            tailBuf[i + 1] === 0x6f &&
            tailBuf[i + 2] === 0x6f &&
            tailBuf[i + 3] === 0x76
          ) {
            const boxStart = i - 4;
            const moovSize = readUint32BE(tailBuf, boxStart);
            if (moovSize >= 32 && moovSize <= 16 * 1024 * 1024) {
              let moovBytes: Uint8Array | null = null;
              if (boxStart + moovSize <= tailBuf.length) {
                moovBytes = tailBuf.subarray(boxStart, boxStart + moovSize);
              } else {
                const absStart = tailStart + boxStart;
                const fullMoovResp = await fetchRange(`bytes=${absStart}-${absStart + moovSize - 1}`);
                if (fullMoovResp.ok || fullMoovResp.status === 206) {
                  moovBytes = new Uint8Array(await fullMoovResp.arrayBuffer());
                }
              }
              if (moovBytes) {
                const parsed = parseMp4AudioTracksFromMoov(moovBytes);
                if (parsed.length > 0) {
                  return parsed.map((t) => ({
                    index: t.index,
                    trackNumber: t.trackNumber,
                    language: t.lang,
                    shortCode: getEdgeTrackShortCode(t.lang, t.label),
                    channels: 2,
                    channelLabel: 'Stereo',
                    label: t.label,
                    isHindi: t.isHindi,
                  }));
                }
              }
            }
          }
        }
      }
    }
  } catch {
    // Ignore probe parse failures safely
  }
  return [];
}

function patchMoovAudioTracksInPlace(moovBuf: Uint8Array, audioTrackParam: string): void {
  const sounTracks = parseMp4AudioTracksFromMoov(moovBuf);
  if (sounTracks.length < 2) return;

  let targetIdx = -1;
  if (/^\d+$/.test(audioTrackParam)) {
    const num = parseInt(audioTrackParam, 10);
    if (num >= 0 && num < sounTracks.length) targetIdx = num;
  }

  if (targetIdx < 0) {
    const hiIdx = sounTracks.findIndex((t) => t.isHindi);
    if (hiIdx >= 0) {
      targetIdx = hiIdx;
    } else {
      const firstIsForeign =
        /^(kor|chi|zho|jpn|eng|tha)$/.test(sounTracks[0].lang) ||
        /(korean|chinese|mandarin|japanese|thai|english|original)/i.test(sounTracks[0].handlerName);
      targetIdx = firstIsForeign ? 1 : 0;
    }
  }

  if (targetIdx < 0 || targetIdx >= sounTracks.length) return;

  sounTracks.forEach((tr, idx) => {
    const enable = idx === targetIdx;
    // tkhd FullBox: bytes +9..+11 are 24-bit flags (0x000003 = enabled+in_movie, 0x000000 = disabled)
    moovBuf[tr.tkhdOffset + 9] = 0x00;
    moovBuf[tr.tkhdOffset + 10] = 0x00;
    moovBuf[tr.tkhdOffset + 11] = enable ? 0x03 : 0x00;

    // Hard demuxer switch: rewrite hdlr component_subtype 'soun' -> 'null' for unselected tracks so Chrome ignores them
    if (tr.hdlrSubtypeOffset >= 0 && tr.hdlrSubtypeOffset + 4 <= moovBuf.length) {
      if (enable) {
        moovBuf[tr.hdlrSubtypeOffset] = 0x73;     // 's'
        moovBuf[tr.hdlrSubtypeOffset + 1] = 0x6f; // 'o'
        moovBuf[tr.hdlrSubtypeOffset + 2] = 0x75; // 'u'
        moovBuf[tr.hdlrSubtypeOffset + 3] = 0x6e; // 'n'
      } else {
        moovBuf[tr.hdlrSubtypeOffset] = 0x6e;     // 'n'
        moovBuf[tr.hdlrSubtypeOffset + 1] = 0x75; // 'u'
        moovBuf[tr.hdlrSubtypeOffset + 2] = 0x6c; // 'l'
        moovBuf[tr.hdlrSubtypeOffset + 3] = 0x6c; // 'l'
      }
    }
  });
}

function wrapMp4AudioTrackStream(
  upstreamBody: ReadableStream<Uint8Array> | null,
  rangeHeader: string | null,
  contentType: string,
  audioTrackParam: string
): ReadableStream<Uint8Array> | null {
  if (!upstreamBody || !audioTrackParam) return upstreamBody;
  if (!contentType.toLowerCase().includes('mp4') && !contentType.toLowerCase().includes('quicktime')) {
    return upstreamBody;
  }
  if (rangeHeader) {
    const m = /^bytes=(\d+)-/i.exec(rangeHeader.trim());
    if (m && parseInt(m[1], 10) !== 0) {
      return upstreamBody;
    }
  }

  const MAX_MOOV_SCAN_BYTES = 16 * 1024 * 1024;
  let pending = new Uint8Array(0);
  let passthrough = false;
  let finishedMoovPatch = false;

  const reader = upstreamBody.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (true) {
          if (passthrough || finishedMoovPatch) {
            if (pending.length > 0) {
              const out = pending;
              pending = new Uint8Array(0);
              controller.enqueue(out);
              return;
            }
            const { value, done } = await reader.read();
            if (done) {
              controller.close();
              return;
            }
            if (value && value.length > 0) {
              controller.enqueue(value);
              return;
            }
            continue;
          }

          while (pending.length < 16) {
            const { value, done } = await reader.read();
            if (done) {
              if (pending.length > 0) {
                controller.enqueue(pending);
                pending = new Uint8Array(0);
              }
              controller.close();
              return;
            }
            if (value && value.length > 0) {
              const next = new Uint8Array(pending.length + value.length);
              next.set(pending, 0);
              next.set(value, pending.length);
              pending = next;
            }
          }

          let boxSize = readUint32BE(pending, 0);
          const boxType = String.fromCharCode(pending[4], pending[5], pending[6], pending[7]);
          if (boxSize === 1 && pending.length >= 16) {
            boxSize = readUint32BE(pending, 8) * 4294967296 + readUint32BE(pending, 12);
          }

          if (boxSize < 8 || boxSize > MAX_MOOV_SCAN_BYTES || boxType === 'mdat') {
            passthrough = true;
            const out = pending;
            pending = new Uint8Array(0);
            controller.enqueue(out);
            return;
          }

          if (boxType === 'moov') {
            while (pending.length < boxSize) {
              const { value, done } = await reader.read();
              if (done) break;
              if (value && value.length > 0) {
                const next = new Uint8Array(pending.length + value.length);
                next.set(pending, 0);
                next.set(value, pending.length);
                pending = next;
              }
            }
            if (pending.length >= boxSize) {
              const moovSlice = pending.subarray(0, boxSize);
              patchMoovAudioTracksInPlace(moovSlice, audioTrackParam);
              finishedMoovPatch = true;
              const rest = pending.subarray(boxSize);
              const outMoov = new Uint8Array(moovSlice);
              pending = rest.length > 0 ? new Uint8Array(rest) : new Uint8Array(0);
              controller.enqueue(outMoov);
              return;
            }
            passthrough = true;
            const out = pending;
            pending = new Uint8Array(0);
            controller.enqueue(out);
            return;
          }

          // Safe leading box (ftyp, free, wide, skip, uuid): wait until complete, emit it, continue scanning
          while (pending.length < boxSize) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              const next = new Uint8Array(pending.length + value.length);
              next.set(pending, 0);
              next.set(value, pending.length);
              pending = next;
            }
          }
          if (pending.length >= boxSize) {
            const boxBytes = new Uint8Array(pending.subarray(0, boxSize));
            const rest = pending.subarray(boxSize);
            pending = rest.length > 0 ? new Uint8Array(rest) : new Uint8Array(0);
            controller.enqueue(boxBytes);
            return;
          }
          passthrough = true;
          const out = pending;
          pending = new Uint8Array(0);
          controller.enqueue(out);
          return;
        }
      } catch (err) {
        controller.error(err);
      }
    },
    cancel(reason) {
      reader.cancel(reason).catch(() => {});
    },
  });
}

async function resolveTelegramFileDownloadUrl(
  tgFileId: string,
  env?: ProxyEnv
): Promise<{ ok: boolean; fileUrl: string; filePath: string; error: string; status: number }> {
  if (!/^[A-Za-z0-9_-]{10,220}$/.test(tgFileId)) {
    return { ok: false, fileUrl: '', filePath: '', error: 'Invalid tg_file_id', status: 400 };
  }

  const tokens = collectTelegramFileTokens(env);
  if (tokens.length === 0) {
    return {
      ok: false,
      fileUrl: '',
      filePath: '',
      error: 'Telegram bot token not configured on server',
      status: 500,
    };
  }

  let resolvedToken = '';
  let resolvedFilePath = '';
  let lastError = 'Telegram getFile failed';
  const apiBase = getTelegramApiBaseUrl(env);

  for (const tk of tokens) {
    try {
      const gfResp = await fetch(
        `${apiBase}/bot${tk}/getFile?file_id=${encodeURIComponent(tgFileId)}`
      );
      const gfJson = (await gfResp.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: { file_path?: string };
        description?: string;
      };
      if (gfJson.ok && gfJson.result?.file_path) {
        resolvedToken = tk;
        resolvedFilePath = gfJson.result.file_path;
        break;
      }
      if (gfJson.description) lastError = gfJson.description;
    } catch {
      // try next token
    }
  }

  if (!resolvedToken || !resolvedFilePath) {
    return { ok: false, fileUrl: '', filePath: '', error: lastError, status: 404 };
  }

  const fileUrl = `${apiBase}/file/bot${resolvedToken}/${resolvedFilePath.replace(/^\/+/, '')}`;
  return { ok: true, fileUrl, filePath: resolvedFilePath, error: '', status: 200 };
}

async function handleTelegramFileProxy(
  tgFileId: string,
  context: PagesContext,
  audioTrackParam = '',
  probeTracks = false
): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const corsBase = buildSameOriginCorsHeaders(context.request, reqUrl);
  const resolved = await resolveTelegramFileDownloadUrl(tgFileId, context.env);
  if (!resolved.ok) {
    return new Response(resolved.error, {
      status: resolved.status,
      headers: corsBase,
    });
  }

  if (probeTracks) {
    const detectedAudioTracks = await probeUpstreamAudioTracks(
      (rangeValue) =>
        fetch(resolved.fileUrl, {
          headers: { 'User-Agent': DESKTOP_UA, Accept: '*/*', Range: rangeValue },
          redirect: 'follow',
        }),
      resolved.filePath
    );
    return new Response(JSON.stringify({ ok: true, detectedAudioTracks }), {
      status: 200,
      headers: {
        ...corsBase,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, max-age=180',
      },
    });
  }

  const reqHeaders: Record<string, string> = {
    'User-Agent': DESKTOP_UA,
    Accept: '*/*',
  };
  const rangeHeader = context.request.headers.get('Range');
  if (rangeHeader) reqHeaders.Range = rangeHeader;

  const upstream = await fetch(resolved.fileUrl, {
    method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: reqHeaders,
    redirect: 'follow',
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`Telegram media stream error (${upstream.status})`, {
      status: upstream.status,
      headers: corsBase,
    });
  }

  const rawCt = upstream.headers.get('content-type') || 'application/octet-stream';
  const contentType = inferTelegramMediaContentType(resolved.filePath, rawCt);

  const respHeaders = new Headers();
  applySameOriginCorsToHeaders(respHeaders, context.request, reqUrl);
  respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
  respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
  respHeaders.set('Content-Type', contentType);
  respHeaders.set('Cache-Control', 'private, max-age=300');
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) respHeaders.set('Content-Range', contentRange);
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) respHeaders.set('Content-Length', contentLength);

  const outBody =
    context.request.method === 'HEAD'
      ? null
      : wrapMp4AudioTrackStream(upstream.body, rangeHeader, contentType, audioTrackParam);

  return new Response(outBody, {
    status: upstream.status,
    headers: respHeaders,
  });
}

async function resolveTelegramChannelTelescopeUrl(
  channelUser: string,
  msgId: number
): Promise<string> {
  if (!/^[A-Za-z0-9_]{3,64}$/.test(channelUser) || !Number.isFinite(msgId) || msgId <= 0) {
    return '';
  }

  try {
    const encodedChan = encodeURIComponent(channelUser);
    const encodedMsg = encodeURIComponent(String(msgId));
    const pageCandidates = [
      `https://t.me/${encodedChan}/${encodedMsg}?embed=1`,
      `https://t.me/${encodedChan}/${encodedMsg}?embed=1&single=1`,
      `https://t.me/s/${encodedChan}/${encodedMsg}`,
    ];

    let resolvedCdnUrl = '';
    for (const pageUrl of pageCandidates) {
      const embedResp = await fetch(pageUrl, {
        headers: {
          'User-Agent': DESKTOP_UA,
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      });
      if (!embedResp.ok) continue;
      const html = await embedResp.text();

      const rawCandidates: string[] = [];
      const videoSrcRegex = /<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = videoSrcRegex.exec(html)) !== null) {
        rawCandidates.push(m[1]);
      }
      const dataVideoRegex = /data-video=["']([^"']+)["']/gi;
      while ((m = dataVideoRegex.exec(html)) !== null) {
        rawCandidates.push(m[1]);
      }
      const telescopeDirectRegex =
        /https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*telesco\.pe(?:\\\/|\/)file(?:\\\/|\/)[^"'\s<>\\]+/gi;
      while ((m = telescopeDirectRegex.exec(html)) !== null) {
        rawCandidates.push(m[0]);
      }
      const cdnDirectRegex =
        /https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*(?:cdn-telegram\.org|telegram-cdn\.org|telegram\.org)(?:\\\/|\/)[^"'\s<>\\]+\.(?:mp4|m4v|webm)[^"'\s<>\\]*/gi;
      while ((m = cdnDirectRegex.exec(html)) !== null) {
        rawCandidates.push(m[0]);
      }

      for (const raw of rawCandidates) {
        const unescaped = raw.replace(/\\\//g, '/').replace(/&amp;/g, '&').trim();
        try {
          const parsed = new URL(unescaped);
          const host = parsed.hostname.toLowerCase();
          if (
            parsed.protocol === 'https:' &&
            isAllowedMediaHost(host) &&
            /(?:^|\.)(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org|telegram\.org)$/i.test(host)
          ) {
            resolvedCdnUrl = parsed.toString();
            break;
          }
        } catch {
          // skip invalid candidate
        }
      }
      if (resolvedCdnUrl) break;
    }

    return resolvedCdnUrl;
  } catch {
    return '';
  }
}

async function handleTelegramChannelTelescopeProxy(
  channelUser: string,
  msgId: number,
  context: PagesContext,
  audioTrackParam = '',
  probeTracks = false
): Promise<Response | null> {
  const resolvedCdnUrl = await resolveTelegramChannelTelescopeUrl(channelUser, msgId);
  if (!resolvedCdnUrl) return null;

  if (probeTracks) {
    const detectedAudioTracks = await probeUpstreamAudioTracks(
      (rangeValue) =>
        fetch(resolvedCdnUrl, {
          headers: {
            'User-Agent': DESKTOP_UA,
            Accept: '*/*',
            Referer: 'https://t.me/',
            Range: rangeValue,
          },
          redirect: 'follow',
        }),
      resolvedCdnUrl
    );
    const reqUrl = new URL(context.request.url);
    return new Response(JSON.stringify({ ok: true, detectedAudioTracks }), {
      status: 200,
      headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, max-age=180',
      }),
    });
  }

  try {
    const reqUrl = new URL(context.request.url);
    const cdnHeaders: Record<string, string> = {
      'User-Agent': DESKTOP_UA,
      Accept: '*/*',
      Referer: 'https://t.me/',
    };
    const rangeHeader = context.request.headers.get('Range');
    const safeRangeHeader = rangeHeader ? clampRangeHeader(rangeHeader) : '';
    if (safeRangeHeader) {
      cdnHeaders.Range = safeRangeHeader;
    }

    const upstream = await fetch(resolvedCdnUrl, {
      method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: cdnHeaders,
      redirect: 'follow',
    });

    if (!upstream.ok && upstream.status !== 206) {
      return null;
    }

    const rawCt = upstream.headers.get('content-type') || '';
    const ct =
      rawCt && rawCt !== 'application/octet-stream'
        ? rawCt
        : inferTelegramMediaContentType(resolvedCdnUrl, rawCt || 'video/mp4');

    const respHeaders = new Headers();
    applySameOriginCorsToHeaders(respHeaders, context.request, reqUrl);
    respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    const resolvedCt = ct === 'application/octet-stream' ? 'video/mp4' : ct;
    respHeaders.set('Content-Type', resolvedCt);
    respHeaders.set('Content-Disposition', 'inline');
    respHeaders.set('X-Content-Type-Options', 'nosniff');
    respHeaders.set('Cache-Control', 'private, no-store, max-age=0');
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) respHeaders.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) respHeaders.set('Content-Length', contentLength);

    const outBody =
      context.request.method === 'HEAD'
        ? null
        : wrapMp4AudioTrackStream(upstream.body, rangeHeader, resolvedCt, audioTrackParam);

    return new Response(outBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return null;
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const corsBase = buildSameOriginCorsHeaders(context.request, reqUrl);
  const blockedReason = checkAntiTheftRequest(context.request, reqUrl);
  if (blockedReason) {
    return new Response(blockedReason, {
      status: 403,
      headers: { ...corsBase, 'Cache-Control': 'no-store' },
    });
  }
  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());

  try {
    const audioTrackParam = (reqUrl.searchParams.get('audio_track') || '').trim().toLowerCase();
    const probeTracks = reqUrl.searchParams.get('probe_tracks') === '1';
    const vcodeParam = (reqUrl.searchParams.get('vcode') || '').trim();
    if (vcodeParam) {
      if (!vcodeParam.startsWith('AFP_') || vcodeParam.length > 1024) {
        return new Response('Invalid vcode', {
          status: 400,
          headers: corsBase,
        });
      }
      const decodedJson = fromBase64Url(vcodeParam.slice(4));
      let payload: { f?: unknown; c?: unknown; m?: unknown; s?: unknown } | null = null;
      try {
        payload = decodedJson ? (JSON.parse(decodedJson) as { f?: unknown; c?: unknown; m?: unknown; s?: unknown }) : null;
      } catch {
        payload = null;
      }
      if (!payload || typeof payload !== 'object') {
        return new Response('Malformed vcode payload', {
          status: 400,
          headers: corsBase,
        });
      }
      const fileId = typeof payload.f === 'string' ? payload.f.trim() : '';
      const channelUser = typeof payload.c === 'string' ? payload.c.replace(/^@/, '').trim() : '';
      const msgId = typeof payload.m === 'number' ? payload.m : Number(payload.m || 0);
      const fileSize = typeof payload.s === 'number' ? payload.s : Number(payload.s || 0);
      const hasCustomApiServer = Boolean(context.env?.TELEGRAM_BOT_API_SERVER?.trim());
      const isOver20Mb = Number.isFinite(fileSize) && fileSize > 20 * 1024 * 1024;

      if (isOver20Mb && !hasCustomApiServer && channelUser && Number.isFinite(msgId) && msgId > 0) {
        const telescopeResp = await handleTelegramChannelTelescopeProxy(channelUser, msgId, context, audioTrackParam, probeTracks);
        if (telescopeResp) {
          return telescopeResp;
        }
      }

      let botApiResp: Response | null = null;
      if (fileId && (!isOver20Mb || hasCustomApiServer || !(channelUser && msgId > 0))) {
        botApiResp = await handleTelegramFileProxy(fileId, context, audioTrackParam, probeTracks);
        if (botApiResp.ok || botApiResp.status === 206) {
          return botApiResp;
        }
      }

      if (channelUser && Number.isFinite(msgId) && msgId > 0) {
        const telescopeResp = await handleTelegramChannelTelescopeProxy(channelUser, msgId, context, audioTrackParam, probeTracks);
        if (telescopeResp) {
          return telescopeResp;
        }
      }

      if (probeTracks) {
        return new Response(JSON.stringify({ ok: true, detectedAudioTracks: [] }), {
          status: 200,
          headers: {
            ...corsBase,
            'Content-Type': 'application/json; charset=utf-8',
          },
        });
      }

      if (isOver20Mb && !hasCustomApiServer) {
        return new Response('Telegram file exceeds 20MB Bot API limit and has no public channel stream fallback', {
          status: 413,
          headers: corsBase,
        });
      }

      return (
        botApiResp ||
        new Response('Vault media stream unavailable', {
          status: 404,
          headers: corsBase,
        })
      );
    }

    const tgFileId = (reqUrl.searchParams.get('tg_file_id') || '').trim();
    if (tgFileId) {
      return await handleTelegramFileProxy(tgFileId, context, audioTrackParam, probeTracks);
    }

    const modeParam = (reqUrl.searchParams.get('mode') || '').trim().toLowerCase();
    const signedToken = (reqUrl.searchParams.get('st') || reqUrl.searchParams.get('t') || '').trim();
    const cookieLeaseRaw = readCookie(context.request, 'afp_play_lease');
    const leasePayload = cookieLeaseRaw ? await verifySignedPayload(cookieLeaseRaw, secret) : null;
    const leaseValid = Boolean(leasePayload && typeof leasePayload.exp === 'number' && Date.now() <= leasePayload.exp);
    const callerBnd = await computeBindingHash(context.request);

    let rawTarget = '';
    let ckToken = '';
    let explicitRefParam = '';
    let tokenBnd = '';
    let isSignedToken = false;

    if (signedToken) {
      const verified = await verifyStreamToken(signedToken, secret);
      if (!verified) {
        return new Response('Stream token invalid', {
          status: 410,
          headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
        });
      }
      if (verified.bnd && verified.bnd !== callerBnd) {
        return new Response('Stream session mismatch', {
          status: 403,
          headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
        });
      }
      if (verified.expired && !leaseValid) {
        return new Response('Stream link expired', {
          status: 410,
          headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
        });
      }
      isSignedToken = true;
      tokenBnd = verified.bnd;
      rawTarget = verified.u;
      ckToken = verified.ck;
      explicitRefParam = verified.r;
    } else {
      const vaultOrLegacy = (reqUrl.searchParams.get('vault') || reqUrl.searchParams.get('url') || '').trim();
      const secFetchSite = (context.request.headers.get('sec-fetch-site') || '').toLowerCase();
      const secFetchMode = (context.request.headers.get('sec-fetch-mode') || '').toLowerCase();
      const isStrictSameOriginNonNavigate = secFetchSite === 'same-origin' && secFetchMode !== 'navigate';
      const hasStreamHeader = context.request.headers.get('x-afp-stream') === '1';

      if (vaultOrLegacy.startsWith('afp_vault://')) {
        if (!isStrictSameOriginNonNavigate && !leaseValid && !hasStreamHeader) {
          return new Response('Protected stream authorization required', {
            status: 403,
            headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
          });
        }
        const unwrapped = await unwrapVaultUrlIfSealed(vaultOrLegacy, secret);
        if (!unwrapped) {
          return new Response('Invalid sealed media reference', {
            status: 403,
            headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
          });
        }
        rawTarget = unwrapped;
        ckToken = (reqUrl.searchParams.get('ck') || '').trim();
        explicitRefParam = (reqUrl.searchParams.get('ref') || '').trim();
        tokenBnd = callerBnd;
      } else {
        // Unsigned legacy ?url= bypass rejected for media streams; allow only allowlisted .vtt/.srt subtitles
        const isAllowedSubtitle = Boolean(vaultOrLegacy) && /\.(vtt|srt)(?:$|[?#&])/i.test(vaultOrLegacy);
        if (!isAllowedSubtitle || !isStrictSameOriginNonNavigate) {
          return new Response('Signed expiring stream token required', {
            status: 403,
            headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
          });
        }
        rawTarget = vaultOrLegacy;
        ckToken = (reqUrl.searchParams.get('ck') || '').trim();
        explicitRefParam = (reqUrl.searchParams.get('ref') || '').trim();
      }
    }

    if (!rawTarget || rawTarget.length > 2500) {
      return new Response('Invalid url', { status: 400, headers: corsBase });
    }

    const parsedTarget = new URL(rawTarget);
    const hostAllowed = isSignedToken
      ? isPublicNonPrivateHost(parsedTarget.hostname)
      : isAllowedMediaHost(parsedTarget.hostname);
    if ((parsedTarget.protocol !== 'https:' && parsedTarget.protocol !== 'http:') || !hostAllowed) {
      return new Response('Forbidden media host', { status: 403, headers: corsBase });
    }

    const targetHostLower = parsedTarget.hostname.toLowerCase();
    const isOkHost =
      targetHostLower.includes('ok.ru') ||
      targetHostLower.includes('okcdn') ||
      targetHostLower.includes('mycdn');
    const isOkOrVkHost =
      isOkHost ||
      targetHostLower.includes('vk.com') ||
      targetHostLower.includes('vkvideo') ||
      targetHostLower.includes('vkuser');
    const isAudioTarget = AUDIO_EXT_RE.test(parsedTarget.pathname + parsedTarget.search);

    if (modeParam === 'download' && (!isOkHost || isAudioTarget)) {
      return new Response('Download disabled for protected stream', {
        status: 403,
        headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
      });
    }

    const resolvedRef = explicitRefParam || (isOkOrVkHost ? 'https://ok.ru/' : '');

    const headers: Record<string, string> = {
      'User-Agent': DESKTOP_UA,
      Accept: '*/*',
      ...(resolvedRef ? { Referer: resolvedRef } : {}),
    };

    const cookieHeader = fromBase64Url(ckToken);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    if (probeTracks) {
      const detectedAudioTracks = await probeUpstreamAudioTracks(
        (rangeValue) =>
          fetch(parsedTarget.toString(), {
            headers: { ...headers, Range: rangeValue },
            redirect: 'follow',
          }),
        parsedTarget.pathname
      );
      return new Response(JSON.stringify({ ok: true, detectedAudioTracks }), {
        status: 200,
        headers: {
          ...corsBase,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, no-store, max-age=0',
        },
      });
    }

    const rangeHeader = context.request.headers.get('Range');
    const isLikelyPlaylistPathPre = parsedTarget.pathname.toLowerCase().endsWith('.m3u8');
    if (rangeHeader && !isLikelyPlaylistPathPre) {
      if (isAudioTarget) {
        headers.Range = rangeHeader;
      } else {
        const clamped = clampRangeHeader(rangeHeader);
        if (clamped) headers.Range = clamped;
      }
    }

    const isLikelyPlaylistPath = parsedTarget.pathname.toLowerCase().endsWith('.m3u8');
    const isCacheableHlsChunk =
      !rangeHeader &&
      !isLikelyPlaylistPath &&
      !audioTrackParam &&
      /\.(ts|m4s|aac|vtt|key)(\?|$)/i.test(parsedTarget.pathname);
    const upstreamController = new AbortController();
    const upstreamTimer = setTimeout(() => upstreamController.abort(), 22000);
    let upstream: Response;
    try {
      const fetchMethod = context.request.method === 'HEAD' ? 'HEAD' : 'GET';
      const followRedirectsWithRange = async (startUrl: string): Promise<Response> => {
        let currentUrl = startUrl;
        let currentHost = parsedTarget.hostname.toLowerCase();
        const hopHeaders: Record<string, string> = { ...headers };
        const visited = new Set<string>();
        const maxHops = 6;
        for (let hop = 0; hop <= maxHops; hop += 1) {
          if (visited.has(currentUrl)) break;
          visited.add(currentUrl);
          const fetchInit: RequestInit & { cf?: { cacheTtl: number; cacheEverything: boolean } } = {
            method: fetchMethod,
            headers: { ...hopHeaders },
            redirect: 'manual',
            signal: upstreamController.signal,
          };
          if (isCacheableHlsChunk && hop === 0) {
            fetchInit.cf = { cacheTtl: 3600, cacheEverything: true };
          }
          const resp = await fetch(currentUrl, fetchInit);
          const isRedirect =
            resp.status === 301 ||
            resp.status === 302 ||
            resp.status === 303 ||
            resp.status === 307 ||
            resp.status === 308;
          if (!isRedirect) return resp;
          const location = resp.headers.get('location');
          if (!location) return resp;
          let nextParsed: URL;
          try {
            nextParsed = new URL(location, currentUrl);
          } catch {
            return resp;
          }
          if (
            (nextParsed.protocol !== 'https:' && nextParsed.protocol !== 'http:') ||
            !isPublicNonPrivateHost(nextParsed.hostname)
          ) {
            return new Response('Forbidden redirect target', { status: 403, headers: corsBase });
          }
          const nextHost = nextParsed.hostname.toLowerCase();
          if (nextHost !== currentHost) {
            delete hopHeaders.Cookie;
            delete hopHeaders.cookie;
            delete hopHeaders.Referer;
            delete hopHeaders.referer;
            if (rangeHeader && !isLikelyPlaylistPathPre) {
              hopHeaders.Range = isAudioTarget ? rangeHeader : (clampRangeHeader(rangeHeader) || rangeHeader);
            }
            hopHeaders.Accept = '*/*';
            currentHost = nextHost;
          }
          currentUrl = nextParsed.toString();
        }
        return new Response('Too many redirects', { status: 502, headers: corsBase });
      };
      upstream = await followRedirectsWithRange(parsedTarget.toString());
    } finally {
      clearTimeout(upstreamTimer);
    }

    if (!upstream.ok && upstream.status !== 206) {
      const mappedStatus = upstream.status === 416 ? 416 : upstream.status;
      const errRespHeaders = new Headers({
        ...corsBase,
        'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Type',
      });
      const errCr = upstream.headers.get('content-range');
      if (errCr) errRespHeaders.set('Content-Range', errCr);
      return new Response(
        upstream.status === 404
          ? 'Media link unavailable'
          : upstream.status === 403 || upstream.status === 401
            ? 'Media source access restricted'
            : `Upstream media error (${upstream.status})`,
        {
          status: mappedStatus,
          headers: errRespHeaders,
        }
      );
    }

    const rawCt = upstream.headers.get('content-type') || 'application/octet-stream';
    const rawCtLower = rawCt.toLowerCase();
    const isHlsPlaylist =
      rawCtLower.includes('mpegurl') || isLikelyPlaylistPath;

    // Reject HTML or JSON error pages disguised as 200 responses on media URLs
    if (!isHlsPlaylist && (rawCtLower.includes('text/html') || rawCtLower.includes('application/json'))) {
      return new Response('Upstream returned non-media response', {
        status: 502,
        headers: corsBase,
      });
    }

    let ct = rawCt;
    if (
      !ct ||
      rawCtLower.startsWith('application/octet-stream') ||
      rawCtLower.startsWith('binary/octet-stream')
    ) {
      const disp = upstream.headers.get('content-disposition') || '';
      const fnMatch = disp.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const fromDisp = fnMatch?.[1] ? inferTelegramMediaContentType(fnMatch[1], rawCt) : 'application/octet-stream';
      const fromPath = inferTelegramMediaContentType(parsedTarget.pathname, rawCt);
      if (fromDisp !== 'application/octet-stream') {
        ct = fromDisp;
      } else if (fromPath !== 'application/octet-stream') {
        ct = fromPath;
      }
    }

    const respHeaders = new Headers();
    applySameOriginCorsToHeaders(respHeaders, context.request, reqUrl);
    respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

    respHeaders.set('Content-Disposition', 'inline');
    respHeaders.set('X-Content-Type-Options', 'nosniff');

    if (modeParam === 'download' && rawCtLower.startsWith('audio/')) {
      return new Response('Download disabled for protected audio stream', {
        status: 403,
        headers: { ...corsBase, 'Cache-Control': 'private, no-store, max-age=0' },
      });
    }

    if (isHlsPlaylist && context.request.method !== 'HEAD') {
      const text = await upstream.text();
      const rewritten = await rewriteHlsPlaylist(text, parsedTarget, ckToken, resolvedRef, secret, tokenBnd);
      respHeaders.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      respHeaders.set('Cache-Control', 'private, no-store, max-age=0');
      respHeaders.set('Content-Disposition', 'inline');
      respHeaders.set('X-Content-Type-Options', 'nosniff');
      return new Response(rewritten, { status: 200, headers: respHeaders });
    }

    respHeaders.set('Content-Type', ct);
    respHeaders.set('Cache-Control', 'private, no-store, max-age=0');
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) respHeaders.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) respHeaders.set('Content-Length', contentLength);

    const isAudioResponse = isAudioTarget || ct.toLowerCase().startsWith('audio/');
    const outBody =
      context.request.method === 'HEAD'
        ? null
        : isAudioResponse
        ? upstream.body
        : wrapMp4AudioTrackStream(
            upstream.body,
            rangeHeader,
            ct === 'application/octet-stream' && parsedTarget.pathname.toLowerCase().endsWith('.mp4') ? 'video/mp4' : ct,
            audioTrackParam
          );

    return new Response(outBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return new Response('Proxy request failed', {
      status: 502,
      headers: corsBase,
    });
  }
}

export const onRequestHead = onRequestGet;
