// Cloudflare Pages Function: Server-side Google Sheet CSV proxy (hides raw Sheet URL from browser)

interface CatalogEnv {
  ASIAFLIX_SHEET_URL?: string;
}

interface PagesContext {
  request: Request;
  env?: CatalogEnv;
}

const DEFAULT_SHEET_ID = '1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U';
const DEFAULT_SHEET_GID = '0';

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
      // Omit CORS header on malformed Origin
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
  if (
    accept.includes('text/html') &&
    !accept.includes('*/*') &&
    !accept.includes('text/csv') &&
    !accept.includes('application/json')
  ) {
    return 'Direct browser request blocked';
  }

  const allowedHosts = getAllowedHosts(request, reqUrl);
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      const originUrl = new URL(origin);
      if (!isSameOriginHost(originUrl.host, allowedHosts)) {
        return 'Cross-origin request blocked';
      }
    } catch {
      return 'Invalid origin';
    }
  }

  const referer = (request.headers.get('referer') || '').trim();
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (!isSameOriginHost(refUrl.host, allowedHosts)) {
        return 'External referer blocked';
      }
    } catch {
      return 'Invalid referer';
    }
  }

  return null;
}

function parseSheetCoords(rawUrl: string): { sheetId: string; gid: string } | null {
  const idMatch = rawUrl.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})/);
  if (!idMatch?.[1]) return null;
  const gidMatch = rawUrl.match(/[?&#]gid=(\d{1,12})/);
  return { sheetId: idMatch[1], gid: gidMatch?.[1] || DEFAULT_SHEET_GID };
}

export async function onRequestOptions(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  return new Response(null, {
    status: 204,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }),
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const blockedReason = checkAntiTheftRequest(context.request, reqUrl);
  if (blockedReason) {
    return new Response(blockedReason, {
      status: 403,
      headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
        'Cache-Control': 'no-store',
      }),
    });
  }

  const envSheetRaw = (context.env?.ASIAFLIX_SHEET_URL || '').trim();
  const envCoords = envSheetRaw ? parseSheetCoords(envSheetRaw) : null;

  // Optional strictly validated sheetId/gid override (never accepts arbitrary URLs to prevent SSRF)
  const reqSid = (reqUrl.searchParams.get('sid') || '').trim();
  const reqGid = (reqUrl.searchParams.get('gid') || '').trim();
  const validSid = /^[A-Za-z0-9_-]{20,80}$/.test(reqSid) ? reqSid : '';
  const validGid = /^\d{1,12}$/.test(reqGid) ? reqGid : '';

  const sheetId = validSid || envCoords?.sheetId || DEFAULT_SHEET_ID;
  const gid = validGid || envCoords?.gid || DEFAULT_SHEET_GID;
  const ts = Date.now();

  const candidateUrls = [
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}&t=${ts}`,
    `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}&t=${ts}`,
  ];

  for (const upstreamUrl of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch(upstreamUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/csv,text/plain,*/*',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!resp.ok) continue;
      const body = await resp.text();
      if (!body || body.length < 50) continue;
      const trimmed = body.trim();
      if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;

      const cleaned = body.replace(/^\uFEFF/, '');
      return new Response(cleaned, {
        status: 200,
        headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Cache-Control': 'private, max-age=120',
          'Content-Disposition': 'inline',
        }),
      });
    } catch {
      // Try next upstream CSV endpoint
    } finally {
      clearTimeout(timer);
    }
  }

  return new Response('Catalog temporarily unavailable', {
    status: 502,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Cache-Control': 'no-store',
    }),
  });
}
