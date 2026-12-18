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

async function extractOkRu(videoId: string): Promise<Response> {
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
        const res = buildOkRuPayload(videoId, metadata, ckToken);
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
          const res = buildOkRuPayload(videoId, metadata, ckToken);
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
        const res = buildOkRuPayload(videoId, metadata, ckToken);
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
          const res = buildOkRuPayload(videoId, metadata, ckToken);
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
      const res = buildOkRuPayload(videoId, apiMeta, ckToken);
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
        const res = buildOkRuPayload(videoId, mobMeta, ckToken);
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
          const res = buildOkRuPayload(videoId, parsedMobMeta, ckToken);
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
          return jsonResponse({
            ok: true,
            provider: 'okru',
            id: videoId,
            title: '',
            streams: [
              {
                quality: mapped.quality,
                label: mapped.label,
                height: mapped.height,
                mbPerMin: mapped.mbPerMin,
                url: finalUrl,
                proxiedUrl: buildProxyUrl(finalUrl, ckToken, 'https://m.ok.ru/'),
              },
            ],
          });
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
      const res = buildOkRuPayload(videoId, mobApiMeta, ckToken);
      if (res) return res;
    }
  } catch {
    // All 5 tiers exhausted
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
