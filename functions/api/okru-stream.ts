// Cloudflare Pages Function: Extract direct native MP4 & HLS (.m3u8) streams from OK.ru / VK URLs

import {
  AuthEnv,
  readSupabaseInternalJson,
  resolveAuthSigningSecret,
  resolveVerifiedDeviceType,
  evaluateDeviceSlotBinding,
  verifyHmacToken,
} from './_deviceAuth';

interface PagesContext {
  request: Request;
  env?: AuthEnv;
}

const DEV_LOCAL_SIGNING_SECRET = 'afp-local-dev-only-key';
const STREAM_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const PLAY_LEASE_TTL_SEC = 12 * 60 * 60;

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

function isAllowedSignHost(hostname: string): boolean {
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
      const originUrl = new URL(origin);
      if (isSameOriginHost(originUrl.host, getAllowedHosts(request, reqUrl))) {
        headers['Access-Control-Allow-Origin'] = origin;
      }
    } catch {
      // Ignore malformed Origin
    }
  }
  return headers;
}

function checkAntiTheftRequest(request: Request, reqUrl: URL): string | null {
  const secDest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const secMode = (request.headers.get('sec-fetch-mode') || '').toLowerCase();
  if (secDest === 'document' || secMode === 'navigate') {
    return 'Direct navigation blocked';
  }
  const ua = (request.headers.get('user-agent') || '').trim();
  if (!ua || SCRAPER_UA_RE.test(ua)) {
    return 'Client blocked';
  }
  const accept = (request.headers.get('accept') || '').toLowerCase();
  if (accept.includes('text/html') && !accept.includes('*/*') && !accept.includes('application/json')) {
    return 'Direct browser request blocked';
  }
  const allowedHosts = getAllowedHosts(request, reqUrl);
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  let hasSameOriginProof = secFetchSite === 'same-origin';
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      if (!isSameOriginHost(new URL(origin).host, allowedHosts)) {
        return 'Cross-origin request blocked';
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
  if (!hasSameOriginProof) {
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

async function computeBindingHash(request: Request): Promise<string> {
  const ipPrefix = extractIpPrefix(request);
  const ua = (request.headers.get('user-agent') || '').trim().slice(0, 200);
  const material = `${ipPrefix}|${ua}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material)));
  return Array.from(digest.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
  if (!trimmed) return '';
  if (!trimmed.startsWith('afp_vault://')) return trimmed;
  const token = trimmed.slice('afp_vault://'.length).replace(/^(?:ok|tb|fn|pd|st)\./, '');
  const payload = await verifySignedPayload(token, secret);
  if (!payload || typeof payload.u !== 'string' || !/^https?:\/\//i.test(payload.u)) {
    return null;
  }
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

async function buildPlayLeaseSetCookie(
  reqUrl: URL,
  bnd: string,
  secret: string
): Promise<string> {
  const leaseToken = await signRawPayload(
    {
      bnd,
      exp: Date.now() + PLAY_LEASE_TTL_SEC * 1000,
    },
    secret
  );
  const isHttps = reqUrl.protocol === 'https:';
  return `afp_play_lease=${encodeURIComponent(leaseToken)}; HttpOnly; ${isHttps ? 'Secure; ' : ''}SameSite=Strict; Path=/api/okru-proxy; Max-Age=${PLAY_LEASE_TTL_SEC}`;
}

interface ExtractedStreamItem {
  quality: string;
  label: string;
  height: number;
  proxiedUrl: string;
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function toBase64Url(str: string): string {
  if (!str) return '';
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function collectCookiePairs(headers: Headers): string {
  const anyHeaders = headers as unknown as { getSetCookie?: () => string[] };
  const rawList: string[] =
    typeof anyHeaders.getSetCookie === 'function'
      ? anyHeaders.getSetCookie()
      : headers.get('set-cookie')
        ? [headers.get('set-cookie') as string]
        : [];
  const pairs: string[] = [];
  for (const raw of rawList) {
    // Handle comma-joined cookies safely when getSetCookie isn't available
    const segments = raw.split(/,(?=\s*[A-Za-z0-9_.-]+=)/g);
    for (const seg of segments) {
      const nv = seg.split(';')[0]?.trim();
      if (nv && nv.includes('=')) {
        pairs.push(nv);
      }
    }
  }
  return pairs.join('; ');
}

function mapOkQuality(name: string): { quality: string; label: string; height: number; mbPerMin: number } {
  const n = (name || '').toLowerCase();
  if (n === 'ultra') return { quality: 'ultra', label: '2160p 4K (Ultra)', height: 2160, mbPerMin: 35 };
  if (n === 'quad') return { quality: 'quad', label: '1440p QHD', height: 1440, mbPerMin: 22 };
  if (n === 'full' || n === '1080') return { quality: 'full', label: '1080p FHD', height: 1080, mbPerMin: 15 };
  if (n === 'hd' || n === '720') return { quality: 'hd', label: '720p HD', height: 720, mbPerMin: 8 };
  if (n === 'sd' || n === '480') return { quality: 'sd', label: '480p Saver', height: 480, mbPerMin: 3.5 };
  if (n === 'low' || n === '360') return { quality: 'low', label: '360p Saver', height: 360, mbPerMin: 2.2 };
  if (n === 'lowest' || n === 'mobile' || n === '240' || n === '144') {
    return { quality: 'lowest', label: '240p Mobile', height: 240, mbPerMin: 1.4 };
  }
  return { quality: n || 'sd', label: n.toUpperCase() || 'HD', height: 480, mbPerMin: 3.5 };
}

interface StreamBindingContext {
  bnd: string;
  setCookie: string;
}

async function buildProxyUrl(
  targetUrl: string,
  ckToken: string,
  referer?: string,
  secret = DEV_LOCAL_SIGNING_SECRET,
  binding?: StreamBindingContext
): Promise<string> {
  const token = await signStreamToken(
    {
      u: targetUrl,
      ck: ckToken || '',
      r: referer || '',
      exp: Date.now() + STREAM_TOKEN_TTL_MS,
      bnd: binding?.bnd,
    },
    secret
  );
  const fmtSuffix = /\.m3u8(\?|$)/i.test(targetUrl) ? '&fmt=hls' : '';
  return `/api/okru-proxy?st=${encodeURIComponent(token)}${fmtSuffix}`;
}

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const TIER_TIMEOUT_MS = 10000;

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = TIER_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonMetaCandidate(raw: string): Record<string, unknown> | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(decodeHtmlEntities(raw.trim())) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const flashvars = (parsed.flashvars as Record<string, unknown> | undefined) || undefined;
    if (flashvars) {
      if (typeof flashvars.metadata === 'string' && flashvars.metadata.trim()) {
        return JSON.parse(flashvars.metadata) as Record<string, unknown>;
      }
      if (flashvars.metadata && typeof flashvars.metadata === 'object') {
        return flashvars.metadata as Record<string, unknown>;
      }
    }
    if (typeof parsed.metadata === 'string' && parsed.metadata.trim()) {
      return JSON.parse(parsed.metadata) as Record<string, unknown>;
    }
    if (parsed.metadata && typeof parsed.metadata === 'object') {
      return parsed.metadata as Record<string, unknown>;
    }
    if (
      Array.isArray(parsed.videos) ||
      typeof parsed.hlsManifestUrl === 'string' ||
      typeof parsed.ondemandHls === 'string' ||
      typeof parsed.hlsMasterPlaylistUrl === 'string'
    ) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function unescapeOkHtml(str: string): string {
  return decodeHtmlEntities(str)
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003d/gi, '=')
    .replace(/\\u002f/gi, '/');
}

function parseOkMetadataFromAnyHtml(html: string): Record<string, unknown> | null {
  if (!html) return null;

  // 1. Standard data-options / data-video / OKVideo JSON attribute blocks
  const attrPatterns = [
    /data-options="([^"]+)"/gi,
    /data-options='([^']+)'/gi,
    /data-video="([^"]+)"/gi,
    /data-video='([^']+)'/gi,
    /data-module=["']OKVideo["'][^>]*\sdata-params="([^"]+)"/gi,
    /data-module=["']OKVideo["'][^>]*\sdata-params='([^']+)'/gi,
  ];
  for (const pat of attrPatterns) {
    for (const m of html.matchAll(pat)) {
      if (m[1]) {
        const meta = parseJsonMetaCandidate(m[1]);
        if (meta) return meta;
      }
    }
  }

  // 2. Direct regex fallback over decoded & unescaped HTML
  const decoded = unescapeOkHtml(html);
  const hlsMatch =
    decoded.match(/"hlsManifestUrl"\s*:\s*"(https?:[^"]+)"/i) ||
    decoded.match(/"ondemandHls"\s*:\s*"(https?:[^"]+)"/i) ||
    decoded.match(/"hlsMasterPlaylistUrl"\s*:\s*"(https?:[^"]+)"/i);
  const hlsUrl = hlsMatch?.[1]?.trim() || '';

  let videos: Array<Record<string, unknown>> = [];
  const videosMatch = decoded.match(/"videos"\s*:\s*(\[[\s\S]*?\])/i);
  if (videosMatch?.[1]) {
    try {
      const parsedVideos = JSON.parse(videosMatch[1]);
      if (Array.isArray(parsedVideos)) {
        videos = parsedVideos.filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'));
      }
    } catch {
      // Ignore partial match and check mobile attributes below
    }
  }

  // Mobile direct MP4 attributes (data-mp4src)
  if (videos.length === 0) {
    const mp4Matches = [...decoded.matchAll(/data-mp4src=["'](https?:[^"']+)["']/gi)];
    for (const m of mp4Matches) {
      const u = (m[1] || '').trim();
      if (u && /^https?:\/\//i.test(u)) {
        const qHint =
          /type=5|1080/i.test(u) ? 'full' : /type=3|720/i.test(u) ? 'hd' : /type=1|360/i.test(u) ? 'low' : 'sd';
        videos.push({ name: qHint, url: u });
      }
    }
  }

  if (hlsUrl || videos.length > 0) {
    return {
      ...(hlsUrl ? { hlsManifestUrl: hlsUrl } : {}),
      videos,
    };
  }

  return null;
}

function parseOkMetadataUrlFromHtml(html: string): string {
  const attrPatterns = [/data-options="([^"]+)"/i, /data-options='([^']+)'/i, /data-video="([^"]+)"/i, /data-video='([^']+)'/i];
  for (const pat of attrPatterns) {
    const optMatch = html.match(pat);
    if (!optMatch?.[1]) continue;
    try {
      const optionsObj = JSON.parse(decodeHtmlEntities(optMatch[1])) as Record<string, unknown>;
      const flashvars = (optionsObj.flashvars as Record<string, unknown> | undefined) || {};
      const candidate =
        (typeof flashvars.metadataUrl === 'string' && flashvars.metadataUrl) ||
        (typeof optionsObj.metadataUrl === 'string' && optionsObj.metadataUrl) ||
        '';
      if (candidate.startsWith('http')) return candidate;
    } catch {
      // Try next attribute pattern
    }
  }
  return '';
}

function parseOkPlaybackRedirectFromHtml(html: string): string {
  const decoded = decodeHtmlEntities(html);
  const m =
    decoded.match(/href=["']([^"']*moviePlaybackRedirect[^"']*)["']/i) ||
    unescapeOkHtml(html).match(/["'](https?:\/\/[^"']*moviePlaybackRedirect[^"']*)["']/i);
  if (!m?.[1]) return '';
  const raw = m[1].trim();
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  if (raw.startsWith('//')) return `https:${raw}`;
  if (raw.startsWith('/')) return `https://m.ok.ru${raw}`;
  return '';
}

async function buildOkRuPayload(
  videoId: string,
  metadata: Record<string, unknown>,
  ckToken: string,
  secret: string,
  corsHeaders: Record<string, string>,
  binding?: StreamBindingContext
): Promise<Response | null> {
  const hlsManifestUrl =
    (typeof metadata.hlsManifestUrl === 'string' && metadata.hlsManifestUrl) ||
    (typeof metadata.ondemandHls === 'string' && metadata.ondemandHls) ||
    (typeof metadata.hlsMasterPlaylistUrl === 'string' && metadata.hlsMasterPlaylistUrl) ||
    '';

  const rawVideos = Array.isArray(metadata.videos) ? metadata.videos : [];
  const streams: Array<ExtractedStreamItem & { mbPerMin?: number }> = [];
  const seenQuality = new Set<string>();

  for (const item of rawVideos) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const mapped = mapOkQuality(name);
    if (seenQuality.has(mapped.quality)) continue;
    seenQuality.add(mapped.quality);
    const signedProxy = await buildProxyUrl(url, ckToken, 'https://ok.ru/', secret, binding);
    streams.push({
      quality: mapped.quality,
      label: mapped.label,
      height: mapped.height,
      mbPerMin: mapped.mbPerMin,
      proxiedUrl: signedProxy,
    });
  }

  streams.sort((a, b) => b.height - a.height);

  if (streams.length === 0 && !hlsManifestUrl) {
    return null;
  }

  const signedHls = hlsManifestUrl ? await buildProxyUrl(hlsManifestUrl, ckToken, 'https://ok.ru/', secret, binding) : undefined;
  const movieObj = (metadata.movie as Record<string, unknown> | undefined) || {};
  const extraHeaders: Record<string, string> = { ...corsHeaders };
  if (binding?.setCookie) {
    extraHeaders['Set-Cookie'] = binding.setCookie;
  }
  return jsonResponse(
    {
      ok: true,
      provider: 'okru',
      id: videoId,
      title: typeof movieObj.title === 'string' ? movieObj.title : '',
      proxiedHlsUrl: signedHls,
      ttlMs: STREAM_TOKEN_TTL_MS,
      streams,
    },
    200,
    extraHeaders
  );
}

async function resolvePlaybackRedirectUrl(
  redirectUrl: string,
  cookieStr: string,
  referer: string
): Promise<{ finalUrl: string; extraCookies: string }> {
  try {
    const manualResp = await fetchWithTimeout(redirectUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: '*/*',
        Referer: referer,
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
    });
    const extraCookies = collectCookiePairs(manualResp.headers);
    const loc = manualResp.headers.get('location') || '';
    try {
      await manualResp.body?.cancel();
    } catch {}
    if (loc) {
      const resolvedLoc = loc.startsWith('//')
        ? `https:${loc}`
        : loc.startsWith('/')
          ? `https://m.ok.ru${loc}`
          : loc;
      if (/^https?:\/\//i.test(resolvedLoc) && !/moviePlaybackRedirect/i.test(resolvedLoc)) {
        return { finalUrl: resolvedLoc, extraCookies };
      }
    }

    const followResp = await fetchWithTimeout(redirectUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': MOBILE_UA,
        Range: 'bytes=0-1',
        Accept: '*/*',
        Referer: referer,
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
    });
    const followCookies = collectCookiePairs(followResp.headers);
    const finalUrl = followResp.url || '';
    try {
      await followResp.body?.cancel();
    } catch {}
    if (finalUrl && /^https?:\/\//i.test(finalUrl) && !/moviePlaybackRedirect/i.test(finalUrl)) {
      return { finalUrl, extraCookies: [extraCookies, followCookies].filter(Boolean).join('; ') };
    }
  } catch {
    // Ignore redirect resolution failure
  }
  return { finalUrl: '', extraCookies: '' };
}

async function extractOkRu(
  videoId: string,
  secret: string,
  corsHeaders: Record<string, string>,
  binding?: StreamBindingContext
): Promise<Response> {
  const watchUrl = `https://ok.ru/video/${videoId}`;
  const embedUrl = `https://ok.ru/videoembed/${videoId}`;
  const mobWatchUrl = `https://m.ok.ru/video/${videoId}`;
  let cookieStr = '';
  let ckToken = '';

  const mergeCookies = (incoming: string) => {
    const merged = [cookieStr, incoming].filter(Boolean).join('; ');
    if (merged) {
      cookieStr = merged;
      ckToken = toBase64Url(cookieStr);
    }
  };

  // Tier 1: Desktop Watch Page (works even when embedding is disabled)
  try {
    const resp = await fetchWithTimeout(watchUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://ok.ru/',
      },
    });
    if (resp.ok) {
      mergeCookies(collectCookiePairs(resp.headers));
      const html = await resp.text();
      let metadata = parseOkMetadataFromAnyHtml(html);
      if (metadata) {
        const res = await buildOkRuPayload(videoId, metadata, ckToken, secret, corsHeaders, binding);
        if (res) return res;
      }
      const metaUrl = parseOkMetadataUrlFromHtml(html);
      if (metaUrl) {
        const metaResp = await fetchWithTimeout(metaUrl, {
          method: 'POST',
          headers: {
            'User-Agent': DESKTOP_UA,
            Referer: watchUrl,
            ...(cookieStr ? { Cookie: cookieStr } : {}),
          },
        });
        if (metaResp.ok) {
          mergeCookies(collectCookiePairs(metaResp.headers));
          metadata = (await metaResp.json()) as Record<string, unknown>;
          const res = await buildOkRuPayload(videoId, metadata, ckToken, secret, corsHeaders, binding);
          if (res) return res;
        }
      }
    }
  } catch {
    // Fall through to Tier 2
  }

  // Tier 2: Desktop Embed Page
  try {
    const resp = await fetchWithTimeout(embedUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://ok.ru/',
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
    });
    if (resp.ok) {
      mergeCookies(collectCookiePairs(resp.headers));
      const html = await resp.text();
      let metadata = parseOkMetadataFromAnyHtml(html);
      if (metadata) {
        const res = await buildOkRuPayload(videoId, metadata, ckToken, secret, corsHeaders, binding);
        if (res) return res;
      }
      const metaUrl = parseOkMetadataUrlFromHtml(html);
      if (metaUrl) {
        const metaResp = await fetchWithTimeout(metaUrl, {
          method: 'POST',
          headers: {
            'User-Agent': DESKTOP_UA,
            Referer: embedUrl,
            ...(cookieStr ? { Cookie: cookieStr } : {}),
          },
        });
        if (metaResp.ok) {
          mergeCookies(collectCookiePairs(metaResp.headers));
          metadata = (await metaResp.json()) as Record<string, unknown>;
          const res = await buildOkRuPayload(videoId, metadata, ckToken, secret, corsHeaders, binding);
          if (res) return res;
        }
      }
    }
  } catch {
    // Fall through to Tier 3
  }

  // Tier 3: Watch-Page Metadata API with proper form body & watch Referer
  try {
    const apiResp = await fetchWithTimeout(`https://ok.ru/dk?cmd=videoPlayerMetadata&mid=${videoId}`, {
      method: 'POST',
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: watchUrl,
        Origin: 'https://ok.ru',
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json, text/plain, */*',
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
      body: `st.cmd=videoPlayerMetadata&mid=${videoId}`,
    });
    if (apiResp.ok) {
      mergeCookies(collectCookiePairs(apiResp.headers));
      const apiMeta = (await apiResp.json()) as Record<string, unknown>;
      const res = await buildOkRuPayload(videoId, apiMeta, ckToken, secret, corsHeaders, binding);
      if (res) return res;
    }
  } catch {
    // Fall through to Tier 4
  }

  // Tier 4: Mobile Watch Page + moviePlaybackRedirect resolution
  try {
    const mobResp = await fetchWithTimeout(mobWatchUrl, {
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://m.ok.ru/',
      },
    });
    if (mobResp.ok) {
      mergeCookies(collectCookiePairs(mobResp.headers));
      const mobHtml = await mobResp.text();
      const mobMeta = parseOkMetadataFromAnyHtml(mobHtml);
      if (mobMeta) {
        const res = await buildOkRuPayload(videoId, mobMeta, ckToken, secret, corsHeaders, binding);
        if (res) return res;
      }
      const mobMetaUrl = parseOkMetadataUrlFromHtml(mobHtml);
      if (mobMetaUrl) {
        const mobMetaResp = await fetchWithTimeout(mobMetaUrl, {
          method: 'POST',
          headers: {
            'User-Agent': MOBILE_UA,
            Referer: mobWatchUrl,
            ...(cookieStr ? { Cookie: cookieStr } : {}),
          },
        });
        if (mobMetaResp.ok) {
          mergeCookies(collectCookiePairs(mobMetaResp.headers));
          const parsedMobMeta = (await mobMetaResp.json()) as Record<string, unknown>;
          const res = await buildOkRuPayload(videoId, parsedMobMeta, ckToken, secret, corsHeaders, binding);
          if (res) return res;
        }
      }
      const redirectCandidate = parseOkPlaybackRedirectFromHtml(mobHtml);
      if (redirectCandidate) {
        const { finalUrl, extraCookies } = await resolvePlaybackRedirectUrl(
          redirectCandidate,
          cookieStr,
          mobWatchUrl
        );
        if (finalUrl) {
          mergeCookies(extraCookies);
          const qHint = /type=5|1080/i.test(finalUrl) ? 'full' : /type=3|720/i.test(finalUrl) ? 'hd' : 'sd';
          const mapped = mapOkQuality(qHint);
          const signedProxy = await buildProxyUrl(finalUrl, ckToken, 'https://m.ok.ru/', secret, binding);
          const extraHeaders: Record<string, string> = { ...corsHeaders };
          if (binding?.setCookie) {
            extraHeaders['Set-Cookie'] = binding.setCookie;
          }
          return jsonResponse(
            {
              ok: true,
              provider: 'okru',
              id: videoId,
              title: '',
              ttlMs: STREAM_TOKEN_TTL_MS,
              streams: [
                {
                  quality: mapped.quality,
                  label: mapped.label,
                  height: mapped.height,
                  mbPerMin: mapped.mbPerMin,
                  proxiedUrl: signedProxy,
                },
              ],
            },
            200,
            extraHeaders
          );
        }
      }
    }
  } catch {
    // Fall through to Tier 5
  }

  // Tier 5: Mobile Metadata API
  try {
    const mobApiResp = await fetchWithTimeout(`https://m.ok.ru/dk?cmd=videoPlayerMetadata&mid=${videoId}`, {
      method: 'POST',
      headers: {
        'User-Agent': MOBILE_UA,
        Referer: mobWatchUrl,
        Origin: 'https://m.ok.ru',
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json, text/plain, */*',
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
      body: `st.cmd=videoPlayerMetadata&mid=${videoId}`,
    });
    if (mobApiResp.ok) {
      mergeCookies(collectCookiePairs(mobApiResp.headers));
      const mobApiMeta = (await mobApiResp.json()) as Record<string, unknown>;
      const res = await buildOkRuPayload(videoId, mobApiMeta, ckToken, secret, corsHeaders, binding);
      if (res) return res;
    }
  } catch {
    // All 5 tiers exhausted
  }

  return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502, corsHeaders);
}

async function extractVkVideo(
  oid: string,
  id: string,
  secret: string,
  corsHeaders: Record<string, string>,
  binding?: StreamBindingContext
): Promise<Response> {
  const embedUrl = `https://vk.com/video_ext.php?oid=${oid}&id=${id}&hd=2`;
  let resp: Response;
  try {
    resp = await fetchWithTimeout(embedUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://vk.com/',
      },
    });
  } catch {
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502, corsHeaders);
  }

  if (!resp.ok) {
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502, corsHeaders);
  }

  const cookieStr = collectCookiePairs(resp.headers);
  const ckToken = toBase64Url(cookieStr);
  const html = await resp.text();

  const qualityPatterns: Array<{ key: string; quality: string; label: string; height: number }> = [
    { key: 'url2160', quality: 'full', label: '2160p 4K', height: 2160 },
    { key: 'url1440', quality: 'full', label: '1440p QHD', height: 1440 },
    { key: 'url1080', quality: 'full', label: '1080p FHD', height: 1080 },
    { key: 'url720', quality: 'hd', label: '720p HD', height: 720 },
    { key: 'url480', quality: 'sd', label: '480p Saver', height: 480 },
    { key: 'url360', quality: 'low', label: '360p', height: 360 },
    { key: 'url240', quality: 'lowest', label: '240p', height: 240 },
  ];

  const streams: ExtractedStreamItem[] = [];
  const seenQuality = new Set<string>();

  for (const qp of qualityPatterns) {
    const regex = new RegExp(`"${qp.key}"\\s*:\\s*"([^"]+)"`, 'i');
    const m = html.match(regex);
    if (m && m[1]) {
      const cleanUrl = m[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&');
      if (/^https?:\/\//i.test(cleanUrl) && !seenQuality.has(qp.quality)) {
        seenQuality.add(qp.quality);
        const signedProxy = await buildProxyUrl(cleanUrl, ckToken, 'https://vk.com/', secret, binding);
        streams.push({
          quality: qp.quality,
          label: qp.label,
          height: qp.height,
          proxiedUrl: signedProxy,
        });
      }
    }
  }

  const hlsMatch =
    html.match(/"hls(?:_ondemand)?"\s*:\s*"([^"]+\.m3u8[^"]*)"/i) ||
    html.match(/"hls_live"\s*:\s*"([^"]+\.m3u8[^"]*)"/i);
  const hlsUrl = hlsMatch?.[1] ? hlsMatch[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&') : '';

  if (streams.length === 0 && !hlsUrl) {
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 404, corsHeaders);
  }

  const signedHls = hlsUrl ? await buildProxyUrl(hlsUrl, ckToken, 'https://vk.com/', secret, binding) : undefined;
  const extraHeaders: Record<string, string> = { ...corsHeaders };
  if (binding?.setCookie) {
    extraHeaders['Set-Cookie'] = binding.setCookie;
  }
  return jsonResponse(
    {
      ok: true,
      provider: 'vk',
      id: `${oid}_${id}`,
      proxiedHlsUrl: signedHls,
      ttlMs: STREAM_TOKEN_TTL_MS,
      streams,
    },
    200,
    extraHeaders
  );
}

function jsonResponse(
  payload: Record<string, unknown>,
  status = 200,
  corsHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...corsHeaders,
      'Cache-Control': 'private, no-store, max-age=0',
    },
  });
}

export async function onRequestOptions(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  return new Response(null, {
    status: 204,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-AFP-Stream, X-AFP-Device-Id, X-AFP-Device-Type, X-AFP-Demo-Token, X-AFP-Verify-Token',
    }),
  });
}

async function checkOptionalSessionSlotGuard(
  request: Request,
  env: AuthEnv | undefined,
  reqUrl: URL
): Promise<{ ok: true } | { ok: false; code: string; error: string }> {
  const demoToken = (
    request.headers.get('x-afp-demo-token') ||
    reqUrl.searchParams.get('demoToken') ||
    ''
  ).trim();
  const verifyToken = (request.headers.get('x-afp-verify-token') || '').trim();
  if (!demoToken && !verifyToken) return { ok: true };

  const deviceId = (
    request.headers.get('x-afp-device-id') ||
    reqUrl.searchParams.get('deviceId') ||
    ''
  ).trim();
  const claimedDeviceType = request.headers.get('x-afp-device-type') || reqUrl.searchParams.get('deviceType') || '';
  const dtCheck = resolveVerifiedDeviceType(claimedDeviceType, request.headers.get('user-agent') || '');
  if (!dtCheck.ok) {
    return { ok: false, code: dtCheck.code, error: dtCheck.message };
  }
  const secret = resolveAuthSigningSecret(env, reqUrl.hostname.toLowerCase());

  if (demoToken) {
    const payload = await verifyHmacToken(demoToken, secret);
    if (!payload || payload.kind !== 'demo') {
      return { ok: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' };
    }
    const now = Date.now();
    const exp = typeof payload.exp === 'number' ? payload.exp : 0;
    if (!exp || now >= exp) {
      return { ok: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' };
    }
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const { value: accounts } = await readSupabaseInternalJson<
      Record<string, { revoked?: boolean; expiresAt?: number; boundMobileDeviceId?: string | null; boundDesktopDeviceId?: string | null }>
    >(env, '__DEMO_ACCOUNTS__');
    const acc = email && accounts ? accounts[email] : undefined;
    if (!acc || acc.revoked || typeof acc.expiresAt !== 'number' || now >= acc.expiresAt) {
      return { ok: false, code: 'DEMO_EXPIRED', error: 'This Demo Account has expired.' };
    }
    if (deviceId) {
      const slotEval = evaluateDeviceSlotBinding(acc, deviceId, dtCheck.deviceType);
      if (!slotEval.ok) {
        return { ok: false, code: slotEval.code, error: slotEval.message };
      }
    }
    return { ok: true };
  }

  if (verifyToken) {
    const payload = await verifyHmacToken(verifyToken, secret);
    if (!payload || payload.kind !== 'tg_verify') {
      return { ok: false, code: 'INVALID_VERIFY_TOKEN', error: 'Verification session expired. Please verify again.' };
    }
    const exp = typeof payload.exp === 'number' ? payload.exp : 0;
    if (!exp || Date.now() >= exp) {
      return { ok: false, code: 'INVALID_VERIFY_TOKEN', error: 'Verification session expired. Please verify again.' };
    }
    const tgId = typeof payload.tg === 'string' ? payload.tg.trim() : '';
    if (tgId && deviceId) {
      const { value: members } = await readSupabaseInternalJson<
        Record<string, { revoked?: boolean; status?: string; boundMobileDeviceId?: string | null; boundDesktopDeviceId?: string | null; deviceInstallId?: string }>
      >(env, '__TG_VERIFIED_MEMBERS__');
      const m = members?.[tgId];
      if (m) {
        if (m.revoked || m.status === 'revoked') {
          return { ok: false, code: 'REVOKED', error: 'Access for this Telegram account has been revoked.' };
        }
        const slotEval = evaluateDeviceSlotBinding(m, deviceId, dtCheck.deviceType);
        if (!slotEval.ok) {
          return { ok: false, code: slotEval.code, error: slotEval.message };
        }
      }
    }
  }

  return { ok: true };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const corsHeaders = buildSameOriginCorsHeaders(context.request, reqUrl);
  const blockedReason = checkAntiTheftRequest(context.request, reqUrl);
  if (blockedReason) {
    return jsonResponse({ ok: false, error: blockedReason }, 403, corsHeaders);
  }
  const slotGuard = await checkOptionalSessionSlotGuard(context.request, context.env, reqUrl);
  if (!slotGuard.ok) {
    return jsonResponse({ ok: false, code: slotGuard.code, error: slotGuard.error }, 403, corsHeaders);
  }
  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());
  const bnd = await computeBindingHash(context.request);
  const leaseCookie = await buildPlayLeaseSetCookie(reqUrl, bnd, secret);
  const binding: StreamBindingContext = { bnd, setCookie: leaseCookie };
  const corsWithCookie: Record<string, string> = { ...corsHeaders, 'Set-Cookie': leaseCookie };

  try {
    const action = (reqUrl.searchParams.get('action') || '').trim().toLowerCase();
    if (action === 'refresh') {
      const existingToken = (reqUrl.searchParams.get('st') || reqUrl.searchParams.get('token') || '').trim();
      let refreshedUrl: string | undefined;
      if (existingToken) {
        const verified = await verifySignedPayload(existingToken, secret);
        if (verified && typeof verified.u === 'string' && verified.u.startsWith('http')) {
          if (!verified.bnd || verified.bnd === bnd) {
            refreshedUrl = await buildProxyUrl(
              verified.u,
              typeof verified.ck === 'string' ? verified.ck : '',
              typeof verified.r === 'string' ? verified.r : '',
              secret,
              binding
            );
          }
        }
      }
      const vaultParam = (reqUrl.searchParams.get('vault') || '').trim();
      if (!refreshedUrl && vaultParam) {
        const unwrapped = await unwrapVaultUrlIfSealed(vaultParam, secret);
        if (unwrapped && /^https?:\/\//i.test(unwrapped)) {
          try {
            const p = new URL(unwrapped);
            if (isAllowedSignHost(p.hostname)) {
              const refHint = p.hostname.includes('ok.') || p.hostname.includes('okcdn')
                ? 'https://ok.ru/'
                : p.hostname.includes('vk')
                  ? 'https://vk.com/'
                  : '';
              refreshedUrl = await buildProxyUrl(p.toString(), '', refHint, secret, binding);
            }
          } catch {
            // ignore
          }
        }
      }
      return jsonResponse(
        {
          ok: true,
          leaseTtlMs: PLAY_LEASE_TTL_SEC * 1000,
          ttlMs: STREAM_TOKEN_TTL_MS,
          ...(refreshedUrl ? { proxiedUrl: refreshedUrl, token: new URL(refreshedUrl, reqUrl.origin).searchParams.get('st') || '' } : {}),
        },
        200,
        corsWithCookie
      );
    }

    const rawUrlParam = (reqUrl.searchParams.get('url') || '').trim();
    const rawId = (reqUrl.searchParams.get('id') || '').trim();
    const signOnly = reqUrl.searchParams.get('sign') === '1';

    let rawUrl = rawUrlParam;
    if (rawUrlParam.startsWith('afp_vault://')) {
      const unwrapped = await unwrapVaultUrlIfSealed(rawUrlParam, secret);
      if (!unwrapped) {
        return jsonResponse({ ok: false, error: 'Invalid sealed stream reference' }, 403, corsHeaders);
      }
      rawUrl = unwrapped;
    }

    if (signOnly && rawUrl) {
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid stream URL' }, 400, corsHeaders);
      }
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isAllowedSignHost(parsed.hostname)) {
        return jsonResponse({ ok: false, error: 'Forbidden media host' }, 403, corsHeaders);
      }
      const refHint = parsed.hostname.includes('ok.') || parsed.hostname.includes('okcdn')
        ? 'https://ok.ru/'
        : parsed.hostname.includes('vk')
          ? 'https://vk.com/'
          : '';
      const proxiedUrl = await buildProxyUrl(parsed.toString(), '', refHint, secret, binding);
      return jsonResponse({ ok: true, proxiedUrl, ttlMs: STREAM_TOKEN_TTL_MS }, 200, corsWithCookie);
    }

    if (rawId && /^\d+$/.test(rawId)) {
      return await extractOkRu(rawId, secret, corsHeaders, binding);
    }

    if (!rawUrl) {
      return jsonResponse({ ok: false, error: 'Missing stream parameters' }, 400, corsHeaders);
    }

    const okMatch = rawUrl.match(/(?:ok\.ru|odnoklassniki\.ru)\/(?:video|videoembed|live)\/(\d+)/i);
    if (okMatch) {
      return await extractOkRu(okMatch[1], secret, corsHeaders, binding);
    }

    const vkMatch = rawUrl.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i);
    if (vkMatch) {
      return await extractVkVideo(vkMatch[1], vkMatch[2], secret, corsHeaders, binding);
    }

    // Fallback for unwrapped non-OK/VK protected streams (Archive.org, Dropbox, R2, Supabase Storage, GDrive, direct media)
    if (rawUrlParam.startsWith('afp_vault://')) {
      try {
        const parsedFallback = new URL(rawUrl);
        const hostAllowed =
          isAllowedSignHost(parsedFallback.hostname) ||
          /\.(?:mp4|m4v|m3u8|webm|mov|mp3|m4a|aac|wav|ogg|opus|flac)(?:[?#]|$)/i.test(parsedFallback.pathname);
        if ((parsedFallback.protocol === 'https:' || parsedFallback.protocol === 'http:') && hostAllowed) {
          const h = parsedFallback.hostname.toLowerCase();
          if (
            h === 'localhost' ||
            h.endsWith('.local') ||
            h.endsWith('.internal') ||
            /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
            h === '::1'
          ) {
            return jsonResponse({ ok: false, error: 'Forbidden media host' }, 403, corsHeaders);
          }
          const proxiedUrl = await buildProxyUrl(parsedFallback.toString(), '', '', secret, binding);
          return jsonResponse(
            {
              ok: true,
              proxiedUrl,
              bestUrl: proxiedUrl,
              qualities: [{ label: 'HD', proxiedUrl }],
              ttlMs: STREAM_TOKEN_TTL_MS,
            },
            200,
            corsWithCookie
          );
        }
      } catch {
        // Fall through to 400
      }
    }

    return jsonResponse({ ok: false, error: 'Unsupported stream source' }, 400, corsHeaders);
  } catch {
    return jsonResponse(
      { ok: false, error: 'Stream node temporarily busy. Please retry.' },
      500,
      corsHeaders
    );
  }
}
