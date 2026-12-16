// Cloudflare Pages Function: GET /api/pd-stream — Zero-Hotlink PixelDrain Stream & Download Proxy

const FETCH_TIMEOUT_MS = 25000;

const ALLOWED_PD_DOMAINS = [
  'pixeldrain.com',
  'pixeldrain.net',
  'pixeldrain.dev',
  'pixeldrain.eu.cc',
];

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
  'Cross-Origin-Resource-Policy': 'cross-origin',
};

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

  // /api/file/<ID> or /u/<ID> or /d/<ID> or /file/<ID>
  if (segments[0] === 'api' && segments[1] === 'file' && segments[2]) {
    const id = segments[2].trim();
    return /^[a-zA-Z0-9_-]{4,64}$/.test(id) ? id : null;
  }
  if ((segments[0] === 'u' || segments[0] === 'd' || segments[0] === 'file') && segments[1]) {
    const id = segments[1].trim();
    return /^[a-zA-Z0-9_-]{4,64}$/.test(id) ? id : null;
  }
  // cdn.pixeldrain.eu.cc/<ID> or similar direct file path
  const candidate = segments[segments.length - 1].replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  return /^[a-zA-Z0-9_-]{4,64}$/.test(candidate) ? candidate : null;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
  const forceDownload = reqUrl.searchParams.get('dl') === '1';

  if (!rawTarget || rawTarget.length > 3000) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing or invalid url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawTarget);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return new Response(JSON.stringify({ ok: false, error: 'Only HTTP/HTTPS URLs are allowed' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }
    if (isBlockedHostOrIp(parsed.hostname) || !isAllowedPixelDrainHost(parsed.hostname)) {
      return new Response(JSON.stringify({ ok: false, error: 'Only PixelDrain hosts are allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Malformed url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const fileId = extractPixelDrainFileId(parsed);
  if (!fileId) {
    return new Response(JSON.stringify({ ok: false, error: 'Unable to extract PixelDrain file ID' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const fallbackPageUrl = `https://pixeldrain.com/u/${encodeURIComponent(fileId)}`;
  const rawHost = parsed.hostname.toLowerCase();
  const isCanonicalPageUrl =
    /^\/(u|d|file)\//i.test(parsed.pathname) && !parsed.pathname.includes('/api/file/');
  const primaryFetchUrl = isCanonicalPageUrl
    ? `https://${rawHost}/api/file/${encodeURIComponent(fileId)}${forceDownload ? '?download' : ''}`
    : parsed.toString();

  const candidateUrls = Array.from(
    new Set([
      primaryFetchUrl,
      `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}${forceDownload ? '?download' : ''}`,
    ])
  );

  const rangeHeader = (context.request.headers.get('range') || '').trim();
  const safeRangeHeader = /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rangeHeader) ? rangeHeader : '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (const candidateUrl of candidateUrls) {
      const fetchHeaders: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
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
      if ((upstream.status === 200 || upstream.status === 206) && !cType.includes('text/html')) {
        const outHeaders: Record<string, string> = {
          'Content-Type': upstream.headers.get('content-type') || 'video/mp4',
          'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
          'Content-Disposition': forceDownload
            ? `attachment; filename="${fileId}.mp4"`
            : 'inline',
          'Cache-Control': 'private, max-age=1800',
          'X-Content-Type-Options': 'nosniff',
          ...CORS_HEADERS,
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
    }

    return Response.redirect(fallbackPageUrl, 302);
  } catch {
    return Response.redirect(fallbackPageUrl, 302);
  } finally {
    clearTimeout(timer);
  }
}
