// Cloudflare Pages Function: GET /api/vast-proxy — CORS-Safe Server VAST 2.0/3.0 XML Proxy

interface PagesContext {
  request: Request;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').trim().toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80') || host === '::') {
      return true;
    }
  }
  return false;
}

function validatePublicVastUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
  if (!rawTarget || rawTarget.length > 3500) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing or invalid url parameter' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const parsed = validatePublicVastUrl(rawTarget);
  if (!parsed) {
    return new Response(JSON.stringify({ ok: false, error: 'Blocked or invalid VAST URL' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstreamHeaders: Record<string, string> = {
      Accept: 'application/xml, text/xml, application/xhtml+xml, */*;q=0.8',
      Referer: context.request.headers.get('referer') || 'https://asiaflixprime.pages.dev/',
      'User-Agent':
        context.request.headers.get('user-agent') ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language':
        context.request.headers.get('accept-language') || 'en-IN,en;q=0.9,hi;q=0.8',
    };
    const clientIp = (context.request.headers.get('cf-connecting-ip') || '').trim();
    if (clientIp) {
      upstreamHeaders['X-Forwarded-For'] = clientIp;
    }

    const upstream = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: upstreamHeaders,
      signal: controller.signal,
    });

    if (upstream.url && !validatePublicVastUrl(upstream.url)) {
      return new Response(JSON.stringify({ ok: false, error: 'Redirect target blocked' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    if (!upstream.ok) {
      return new Response(JSON.stringify({ ok: false, error: `Upstream VAST returned ${upstream.status}` }), {
        status: upstream.status >= 400 ? upstream.status : 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    const xmlText = await upstream.text();
    if (xmlText.length > 2 * 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: 'VAST response exceeds size limit' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return new Response(xmlText, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'VAST proxy fetch error',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      }
    );
  } finally {
    clearTimeout(timer);
  }
}
