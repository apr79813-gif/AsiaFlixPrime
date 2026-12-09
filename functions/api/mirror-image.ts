// Cloudflare Pages Function: POST /api/mirror-image — Permanent Supabase Storage Poster & Banner Mirror Vault

interface PagesEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

const DEFAULT_SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_JndNcOb-db3xo84Me6FEXA_QqUn2ocY';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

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

function isAlreadyVaultOrLocalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return true;
  if (trimmed.includes('.supabase.co/storage/v1/object/public/media-posters/')) return true;
  return false;
}

function inferImageExt(contentType: string, sourceUrl: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('avif')) return 'avif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const cleanPath = sourceUrl.split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath.endsWith('.png')) return 'png';
  if (cleanPath.endsWith('.webp')) return 'webp';
  if (cleanPath.endsWith('.gif')) return 'gif';
  if (cleanPath.endsWith('.avif')) return 'avif';
  return 'jpg';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: { sourceUrl?: unknown } = {};
  try {
    body = (await context.request.json()) as { sourceUrl?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request.' }, 400);
  }

  const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : '';
  if (!sourceUrl || sourceUrl.length > 2500) {
    return jsonResponse({ ok: false, error: 'Invalid sourceUrl' }, 400);
  }

  if (isAlreadyVaultOrLocalUrl(sourceUrl)) {
    return jsonResponse({ ok: true, permanentUrl: sourceUrl, skipped: true });
  }

  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }
    if (isBlockedHostOrIp(parsed.hostname)) {
      return jsonResponse({ ok: false, error: 'Blocked internal host' }, 403);
    }
  } catch {
    return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
  }

  const supabaseUrl = (
    context.env.SUPABASE_URL ||
    context.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, '');
  const supabaseKey =
    context.env.SUPABASE_SERVICE_ROLE_KEY ||
    context.env.SUPABASE_ANON_KEY ||
    context.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;

  const sbHeaders = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  // 1. Check poster_mirror_cache first
  try {
    const cacheLookupUrl = `${supabaseUrl}/rest/v1/poster_mirror_cache?source_url=eq.${encodeURIComponent(
      sourceUrl
    )}&select=permanent_url&limit=1`;
    const cacheResp = await fetch(cacheLookupUrl, {
      headers: {
        ...sbHeaders,
        Accept: 'application/json',
      },
    });
    if (cacheResp.ok) {
      const rows = (await cacheResp.json().catch(() => [])) as Array<{ permanent_url?: string }>;
      const cachedUrl = rows?.[0]?.permanent_url;
      if (cachedUrl && cachedUrl.startsWith('http')) {
        return jsonResponse({ ok: true, permanentUrl: cachedUrl, cached: true });
      }
    }
  } catch {
    // Continue cleanly to remote download
  }

  // 2. Fetch remote image safely with timeout & image validation
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const imgResp = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.1',
        'User-Agent': 'Mozilla/5.0 (compatible; AsiaFlixImageVault/1.0)',
      },
      signal: controller.signal,
    });

    if (!imgResp.ok) {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }

    const contentType = (imgResp.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }

    const contentLengthHeader = Number(imgResp.headers.get('content-length') || 0);
    if (contentLengthHeader > MAX_IMAGE_BYTES) {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }

    const buffer = await imgResp.arrayBuffer();
    if (buffer.byteLength < 64 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }

    const hash = await sha256Hex(sourceUrl);
    const ext = inferImageExt(contentType, sourceUrl);
    const objectPath = `posters/${hash}.${ext}`;

    // 3. Upload to Supabase Storage bucket 'media-posters'
    const uploadEndpoint = `${supabaseUrl}/storage/v1/object/media-posters/${objectPath}`;
    const uploadResp = await fetch(uploadEndpoint, {
      method: 'POST',
      headers: {
        ...sbHeaders,
        'Content-Type': contentType,
        'x-upsert': 'true',
        'Cache-Control': '31536000',
      },
      body: buffer,
    });

    if (!uploadResp.ok) {
      return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
    }

    const permanentUrl = `${supabaseUrl}/storage/v1/object/public/media-posters/${objectPath}`;

    // 4. Upsert cache mapping into poster_mirror_cache
    await fetch(`${supabaseUrl}/rest/v1/poster_mirror_cache?on_conflict=source_url`, {
      method: 'POST',
      headers: {
        ...sbHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        source_url: sourceUrl,
        permanent_url: permanentUrl,
        content_type: contentType,
        byte_size: buffer.byteLength,
        updated_at: new Date().toISOString(),
      }),
    }).catch(() => undefined);

    return jsonResponse({ ok: true, permanentUrl, mirrored: true });
  } catch {
    return jsonResponse({ ok: true, permanentUrl: sourceUrl, fallback: true });
  } finally {
    clearTimeout(timer);
  }
}
