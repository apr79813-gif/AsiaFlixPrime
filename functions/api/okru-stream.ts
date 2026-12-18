// Cloudflare Pages Function: Extract direct native MP4 & HLS (.m3u8) streams from OK.ru / VK URLs

interface PagesContext {
  request: Request;
}

interface ExtractedStreamItem {
  quality: string;
  label: string;
  height: number;
  url: string;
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

function buildProxyUrl(targetUrl: string, ckToken: string, referer?: string): string {
  const qs = new URLSearchParams();
  qs.set('url', targetUrl);
  if (ckToken) qs.set('ck', ckToken);
  if (referer) qs.set('ref', referer);
  return `/api/okru-proxy?${qs.toString()}`;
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

function parseOkMetadataFromHtml(html: string): Record<string, unknown> | null {
  const optMatch = html.match(/data-options="([^"]+)"/i) || html.match(/data-options='([^']+)'/i);
  if (!optMatch) return null;
  let optionsObj: Record<string, unknown>;
  try {
    optionsObj = JSON.parse(decodeHtmlEntities(optMatch[1]));
  } catch {
    return null;
  }
  const flashvars = (optionsObj.flashvars as Record<string, unknown> | undefined) || {};
  if (typeof flashvars.metadata === 'string' && flashvars.metadata.trim()) {
    try {
      return JSON.parse(flashvars.metadata) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (flashvars.metadata && typeof flashvars.metadata === 'object') {
    return flashvars.metadata as Record<string, unknown>;
  }
  return null;
}

function parseOkMetadataUrlFromHtml(html: string): string {
  const optMatch = html.match(/data-options="([^"]+)"/i) || html.match(/data-options='([^']+)'/i);
  if (!optMatch) return '';
  try {
    const optionsObj = JSON.parse(decodeHtmlEntities(optMatch[1])) as Record<string, unknown>;
    const flashvars = (optionsObj.flashvars as Record<string, unknown> | undefined) || {};
    return typeof flashvars.metadataUrl === 'string' && flashvars.metadataUrl.startsWith('http')
      ? flashvars.metadataUrl
      : '';
  } catch {
    return '';
  }
}

function buildOkRuPayload(videoId: string, metadata: Record<string, unknown>, ckToken: string): Response | null {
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
    streams.push({
      quality: mapped.quality,
      label: mapped.label,
      height: mapped.height,
      mbPerMin: mapped.mbPerMin,
      url,
      proxiedUrl: buildProxyUrl(url, ckToken, 'https://ok.ru/'),
    });
  }

  streams.sort((a, b) => b.height - a.height);

  if (streams.length === 0 && !hlsManifestUrl) {
    return null;
  }

  const movieObj = (metadata.movie as Record<string, unknown> | undefined) || {};
  return jsonResponse({
    ok: true,
    provider: 'okru',
    id: videoId,
    title: typeof movieObj.title === 'string' ? movieObj.title : '',
    hlsUrl: hlsManifestUrl || undefined,
    proxiedHlsUrl: hlsManifestUrl ? buildProxyUrl(hlsManifestUrl, ckToken, 'https://ok.ru/') : undefined,
    streams,
  });
}

async function extractOkRu(videoId: string): Promise<Response> {
  const embedUrl = `https://ok.ru/videoembed/${videoId}`;
  let cookieStr = '';
  let ckToken = '';
  let metadata: Record<string, unknown> | null = null;

  // Tier 1: Desktop Embed Scrape
  try {
    const resp = await fetchWithTimeout(embedUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://ok.ru/',
      },
    });
    if (resp.ok) {
      cookieStr = collectCookiePairs(resp.headers);
      ckToken = toBase64Url(cookieStr);
      const html = await resp.text();
      metadata = parseOkMetadataFromHtml(html);
      if (!metadata) {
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
            metadata = (await metaResp.json()) as Record<string, unknown>;
          }
        }
      }
      if (metadata) {
        const res = buildOkRuPayload(videoId, metadata, ckToken);
        if (res) return res;
      }
    }
  } catch {
    // Fall through to Tier 2
  }

  // Tier 2: Direct OK Metadata API Fallback
  try {
    const apiResp = await fetchWithTimeout(`https://ok.ru/dk?cmd=videoPlayerMetadata&mid=${videoId}`, {
      method: 'POST',
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: embedUrl,
        Origin: 'https://ok.ru',
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json, text/plain, */*',
        ...(cookieStr ? { Cookie: cookieStr } : {}),
      },
    });
    if (apiResp.ok) {
      const apiCookies = collectCookiePairs(apiResp.headers);
      const mergedCookies = [cookieStr, apiCookies].filter(Boolean).join('; ');
      const mergedCk = toBase64Url(mergedCookies) || ckToken;
      const apiMeta = (await apiResp.json()) as Record<string, unknown>;
      const res = buildOkRuPayload(videoId, apiMeta, mergedCk);
      if (res) return res;
    }
  } catch {
    // Fall through to Tier 3
  }

  // Tier 3: Mobile Page Fallback
  try {
    const mobUrl = `https://m.ok.ru/video/${videoId}`;
    const mobResp = await fetchWithTimeout(mobUrl, {
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://m.ok.ru/',
      },
    });
    if (mobResp.ok) {
      const mobCookies = collectCookiePairs(mobResp.headers);
      const mergedCookies = [mobCookies, cookieStr].filter(Boolean).join('; ');
      const mergedCk = toBase64Url(mergedCookies);
      const mobHtml = await mobResp.text();
      const mobMeta = parseOkMetadataFromHtml(mobHtml);
      if (mobMeta) {
        const res = buildOkRuPayload(videoId, mobMeta, mergedCk);
        if (res) return res;
      }
    }
  } catch {
    // All tiers failed
  }

  return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502);
}

async function extractVkVideo(oid: string, id: string): Promise<Response> {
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
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502);
  }

  if (!resp.ok) {
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 502);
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
        streams.push({
          quality: qp.quality,
          label: qp.label,
          height: qp.height,
          url: cleanUrl,
          proxiedUrl: buildProxyUrl(cleanUrl, ckToken, 'https://vk.com/'),
        });
      }
    }
  }

  const hlsMatch =
    html.match(/"hls(?:_ondemand)?"\s*:\s*"([^"]+\.m3u8[^"]*)"/i) ||
    html.match(/"hls_live"\s*:\s*"([^"]+\.m3u8[^"]*)"/i);
  const hlsUrl = hlsMatch?.[1] ? hlsMatch[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&') : '';

  if (streams.length === 0 && !hlsUrl) {
    return jsonResponse({ ok: false, error: 'Stream node temporarily busy. Please retry.' }, 404);
  }

  return jsonResponse({
    ok: true,
    provider: 'vk',
    id: `${oid}_${id}`,
    hlsUrl: hlsUrl || undefined,
    proxiedHlsUrl: hlsUrl ? buildProxyUrl(hlsUrl, ckToken, 'https://vk.com/') : undefined,
    streams,
  });
}

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
    },
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  try {
    const reqUrl = new URL(context.request.url);
    const rawUrl = (reqUrl.searchParams.get('url') || '').trim();
    const rawId = (reqUrl.searchParams.get('id') || '').trim();

    if (rawId && /^\d+$/.test(rawId)) {
      return await extractOkRu(rawId);
    }

    if (!rawUrl) {
      return jsonResponse({ ok: false, error: 'Missing stream parameters' }, 400);
    }

    const okMatch = rawUrl.match(/(?:ok\.ru|odnoklassniki\.ru)\/(?:video|videoembed|live)\/(\d+)/i);
    if (okMatch) {
      return await extractOkRu(okMatch[1]);
    }

    const vkMatch = rawUrl.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i);
    if (vkMatch) {
      return await extractVkVideo(vkMatch[1], vkMatch[2]);
    }

    return jsonResponse({ ok: false, error: 'Unsupported stream source' }, 400);
  } catch {
    return jsonResponse(
      { ok: false, error: 'Stream node temporarily busy. Please retry.' },
      500
    );
  }
}
