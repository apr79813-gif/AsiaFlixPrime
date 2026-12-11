// Cloudflare Pages Function: GET /api/image-proxy — CORS-Safe Server Image Proxy (Max 10 MB)

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 12000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function isBlockedHostOrIp(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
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

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();

  if (!rawTarget || rawTarget.length > 3000) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing or invalid url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  let target: URL;
  try {
    target = new URL(rawTarget);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return new Response(JSON.stringify({ ok: false, error: 'Only HTTP/HTTPS image URLs are allowed' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }
    if (isBlockedHostOrIp(target.hostname)) {
      return new Response(JSON.stringify({ ok: false, error: 'Blocked internal host' }), {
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.1',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 AsiaFlixImageProxy/1.0',
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return new Response(JSON.stringify({ ok: false, error: `Upstream returned ${upstream.status}` }), {
        status: upstream.status >= 400 ? upstream.status : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    if (upstream.url) {
      try {
        const finalUrl = new URL(upstream.url);
        if ((finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') || isBlockedHostOrIp(finalUrl.hostname)) {
          return new Response(JSON.stringify({ ok: false, error: 'Blocked redirect host' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
          });
        }
      } catch {
        // Ignore unparseable response URL
      }
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      return new Response(JSON.stringify({ ok: false, error: 'Target URL did not return a valid image' }), {
        status: 415,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    const contentLengthHeader = Number(upstream.headers.get('content-length') || 0);
    if (contentLengthHeader > MAX_IMAGE_BYTES) {
      return new Response(JSON.stringify({ ok: false, error: 'Image exceeds 10 MB limit' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid or oversized image payload' }), {
        status: buffer.byteLength > MAX_IMAGE_BYTES ? 413 : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Image proxy fetch failed' }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      }
    );
  } finally {
    clearTimeout(timer);
  }
}
