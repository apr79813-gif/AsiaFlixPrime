// Cloudflare Pages Function: GET /api/pd-stream — Zero-Hotlink PixelDrain Stream & Download Proxy

const FETCH_TIMEOUT_MS = 25000;
const MAX_RANGE_CHUNK_BYTES = 4 * 1024 * 1024;
const DEV_LOCAL_SIGNING_SECRET = 'afp-local-dev-only-key';

interface PdEnv {
  STREAM_SIGNING_SECRET?: string;
}

function resolveSigningSecret(envSecret: string | undefined, hostname: string): string {
  const configured = (envSecret || '').trim();
  if (configured) return configured;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  if (!isLocal) {
    console.warn('[AsiaFlix Security] STREAM_SIGNING_SECRET is missing in production environment.');
  }
  return DEV_LOCAL_SIGNING_SECRET;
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

async function unwrapVaultUrlIfSealed(raw: string, secret: string): Promise<string | null> {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('afp_vault://')) return trimmed;
  const token = trimmed.slice('afp_vault://'.length).replace(/^(?:ok|tb|fn|pd|st)\./, '');
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;
  const encPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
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
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as { u?: unknown };
    return typeof parsed?.u === 'string' && /^https?:\/\//i.test(parsed.u) ? parsed.u.trim() : null;
  } catch {
    return null;
  }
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

const ALLOWED_PD_DOMAINS = [
  'pixeldrain.com',
  'pixeldrain.net',
  'pixeldrain.dev',
  'pixeldrain.eu.cc',
];

const SCRAPER_UA_RE =
  /\b(idm|internet download manager|1dm|adm|yt-dlp|youtube-dl|ffmpeg|curl|wget|aria2|python|scrapy|postman|insomnia|axel|fdm|jdownloader|httrack)\b/i;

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
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type, X-AFP-Stream, X-AFP-Device-Id',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
    ...extra,
  };
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      if (isSameOriginHost(new URL(origin).host, getAllowedHosts(request, reqUrl))) {
        headers['Access-Control-Allow-Origin'] = origin;
      }
    } catch {
      // Omit CORS header for malformed origins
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

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isAllowedPixelDrainHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  return ALLOWED_PD_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function isBlockedHostOrIp(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function extractPixelDrainFileId(parsed: URL): string | null {
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  if (segments[0] === 'api' && segments[1] === 'file' && segments[2]) {
    const id = segments[2].trim();
    return /^[a-zA-Z0-9_-]{4,64}$/.test(id) ? id : null;
  }
  if ((segments[0] === 'u' || segments[0] === 'd' || segments[0] === 'file') && segments[1]) {
    const id = segments[1].trim();
    return /^[a-zA-Z0-9_-]{4,64}$/.test(id) ? id : null;
  }
  const candidate = segments[segments.length - 1].replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  return /^[a-zA-Z0-9_-]{4,64}$/.test(candidate) ? candidate : null;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildMirrorFallbackHtml(
  fileId: string,
  forceDownload: boolean,
  corsHeaders: Record<string, string>
): Response {
  const safeId = encodeURIComponent(fileId);
  const netMirrorUrl = `https://pixeldrain.net/u/${safeId}`;
  const cdnMirrorUrl = `https://cdn.pixeldrain.eu.cc/api/file/${safeId}${forceDownload ? '?download' : ''}`;
  const devMirrorUrl = `https://pixeldrain.dev/u/${safeId}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>AsiaFlix Prime — Mirror Backup (${escapeHtmlAttr(fileId)})</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at top,#2b0812,#07070c 60%);color:#fff;font-family:system-ui,-apple-system,sans-serif;}
    .card{max-width:460px;width:100%;background:rgba(16,17,26,.94);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.6);}
    .badge{display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(229,9,20,.2);border:1px solid rgba(229,9,20,.5);color:#fca5a5;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;}
    h1{margin:12px 0 8px;font-size:20px;font-weight:900;}
    p{margin:0 0 18px;font-size:13px;line-height:1.5;color:#cbd5e1;}
    .btn{display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;padding:12px 16px;border-radius:12px;font-size:13px;font-weight:800;text-decoration:none;cursor:pointer;border:none;margin-bottom:10px;}
    .primary{background:linear-gradient(90deg,#e50914,#ff1e56);color:#fff;}
    .secondary{background:rgba(255,255,255,.08);color:#f8fafc;border:1px solid rgba(255,255,255,.15);}
    .code{background:#0b0c12;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 12px;font-size:11px;word-break:break-all;color:#93c5fd;margin-bottom:14px;}
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">AsiaFlix Prime Shield</span>
    <h1>Direct India-Safe Mirror Ready</h1>
    <p>Upstream direct streaming is temporarily rate-limited on this node. Open the verified PixelDrain .net mirror or copy the direct link below.</p>
    <div class="code" id="mirrorUrl">${escapeHtmlAttr(netMirrorUrl)}</div>
    <a class="btn primary" href="${escapeHtmlAttr(netMirrorUrl)}" rel="noopener noreferrer">Open India-Safe Mirror (.net)</a>
    <a class="btn secondary" href="${escapeHtmlAttr(cdnMirrorUrl)}" rel="noopener noreferrer">Try CDN Mirror (.eu.cc)</a>
    <a class="btn secondary" href="${escapeHtmlAttr(devMirrorUrl)}" rel="noopener noreferrer">Try Backup Mirror (.dev)</a>
    <button class="btn secondary" type="button" id="copyBtn">Copy Mirror Link</button>
  </div>
  <script>
    (function(){
      var btn = document.getElementById('copyBtn');
      var txt = document.getElementById('mirrorUrl') ? document.getElementById('mirrorUrl').textContent : '';
      if(btn && txt){
        btn.addEventListener('click', function(){
          if(navigator.clipboard && navigator.clipboard.writeText){
            navigator.clipboard.writeText(txt).then(function(){ btn.textContent = 'Copied!'; }).catch(function(){});
          }
        });
      }
    })();
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

export async function onRequestOptions(context: { request: Request }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  return new Response(null, { status: 204, headers: buildSameOriginCorsHeaders(context.request, reqUrl) });
}

export async function onRequestGet(context: { request: Request; env?: PdEnv }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const corsHeaders = buildSameOriginCorsHeaders(context.request, reqUrl);
  const blocked = checkAntiTheftRequest(context.request, reqUrl);
  if (blocked) {
    return new Response(JSON.stringify({ ok: false, error: blocked }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store, max-age=0', ...corsHeaders },
    });
  }

  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());
  const rawInput = (reqUrl.searchParams.get('vault') || reqUrl.searchParams.get('url') || '').trim();
  const unwrapped = await unwrapVaultUrlIfSealed(rawInput, secret);
  if (unwrapped === null) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid sealed reference' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store, max-age=0', ...corsHeaders },
    });
  }
  const rawTarget = unwrapped;
  // Direct public ?dl=1 attachment downloads are permanently disabled on the proxy endpoint
  const forceDownload = false;

  if (!rawTarget || rawTarget.length > 3000) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing or invalid url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store, max-age=0', ...corsHeaders },
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawTarget);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return new Response(JSON.stringify({ ok: false, error: 'Only HTTP/HTTPS URLs are allowed' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
      });
    }
    if (isBlockedHostOrIp(parsed.hostname) || !isAllowedPixelDrainHost(parsed.hostname)) {
      return new Response(JSON.stringify({ ok: false, error: 'Only PixelDrain hosts are allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
      });
    }
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Malformed url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
    });
  }

  const fileId = extractPixelDrainFileId(parsed);
  if (!fileId) {
    return new Response(JSON.stringify({ ok: false, error: 'Unable to extract PixelDrain file ID' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
    });
  }

  const rawHost = parsed.hostname.toLowerCase();
  const isCanonicalPageUrl =
    /^\/(u|d|file)\//i.test(parsed.pathname) && !parsed.pathname.includes('/api/file/');
  const dlSuffix = forceDownload ? '?download' : '';
  const encodedId = encodeURIComponent(fileId);
  const primaryFetchUrl = isCanonicalPageUrl
    ? `https://${rawHost}/api/file/${encodedId}${dlSuffix}`
    : parsed.toString();

  const candidateUrls = Array.from(
    new Set([
      primaryFetchUrl,
      `https://cdn.pixeldrain.eu.cc/api/file/${encodedId}${dlSuffix}`,
      `https://pixeldrain.net/api/file/${encodedId}${dlSuffix}`,
      `https://pixeldrain.dev/api/file/${encodedId}${dlSuffix}`,
      `https://pixeldrain.com/api/file/${encodedId}${dlSuffix}`,
    ])
  );

  const rangeHeader = (context.request.headers.get('range') || '').trim();
  const safeRangeHeader = clampRangeHeader(rangeHeader);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (const candidateUrl of candidateUrls) {
      try {
        const fetchHeaders: Record<string, string> = {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: '*/*',
          'Sec-Fetch-Site': 'none',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Dest': 'document',
        };
        if (safeRangeHeader) {
          fetchHeaders.Range = safeRangeHeader;
        }

        const upstream = await fetch(candidateUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: fetchHeaders,
          signal: controller.signal,
        });

        if (upstream.url) {
          try {
            const finalUrl = new URL(upstream.url);
            if (
              (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') ||
              isBlockedHostOrIp(finalUrl.hostname)
            ) {
              try {
                await upstream.body?.cancel();
              } catch {}
              continue;
            }
          } catch {
            // ignore
          }
        }

        const cType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
        if (
          (upstream.status === 200 || upstream.status === 206) &&
          !cType.includes('text/html') &&
          !cType.includes('application/json')
        ) {
          const outHeaders: Record<string, string> = {
            'Content-Type': upstream.headers.get('content-type') || 'video/mp4',
            'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
            'Content-Disposition': 'inline',
            'Cache-Control': 'private, no-store, max-age=0',
            'X-Content-Type-Options': 'nosniff',
            ...corsHeaders,
          };
          const len = upstream.headers.get('content-length');
          if (len) outHeaders['Content-Length'] = len;
          const cRange = upstream.headers.get('content-range');
          if (cRange) outHeaders['Content-Range'] = cRange;

          return new Response(upstream.body, {
            status: upstream.status,
            headers: outHeaders,
          });
        }

        try {
          await upstream.body?.cancel();
        } catch {}
      } catch {
        // try next mirror
      }
    }

    return buildMirrorFallbackHtml(fileId, forceDownload, corsHeaders);
  } catch {
    return buildMirrorFallbackHtml(fileId, forceDownload, corsHeaders);
  } finally {
    clearTimeout(timer);
  }
}
