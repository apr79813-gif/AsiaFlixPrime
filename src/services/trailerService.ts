export interface ResolvedTrailer {
  ok: true;
  kind: 'youtube' | 'vimeo' | 'okru' | 'mp4';
  embedUrl?: string;
  watchUrl: string;
  videoId?: string;
  title: string;
  channelName?: string;
  source: 'sheet' | 'tmdb' | 'youtube';
}

export interface TrailerCacheEntry {
  data: ResolvedTrailer | null;
  expiresAt: number;
}

const TRAILER_CACHE_KEY = 'afp_trailer_cache_v2';
const TRAILER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TRAILER_MISS_TTL_MS = 6 * 60 * 60 * 1000;

export function buildHeroYouTubeEmbedUrl(videoId: string): string {
  const safeId = encodeURIComponent(videoId);
  return `https://www.youtube-nocookie.com/embed/${safeId}?autoplay=1&mute=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&playsinline=1&loop=1&playlist=${safeId}`;
}

export interface NativeOkRuTrailerStream {
  url: string;
  isHls: boolean;
}

const okRuTrailerCache = new Map<string, NativeOkRuTrailerStream | null>();

export async function resolveOkRuTrailerNativeUrl(
  rawUrl: string
): Promise<NativeOkRuTrailerStream | null> {
  const key = (rawUrl || '').trim();
  if (!key) return null;
  if (okRuTrailerCache.has(key)) {
    return okRuTrailerCache.get(key) ?? null;
  }
  try {
    const resp = await fetch(`/api/okru-stream?url=${encodeURIComponent(key)}`);
    if (!resp.ok) {
      okRuTrailerCache.set(key, null);
      return null;
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      hlsUrl?: string;
      proxiedHlsUrl?: string;
      streams?: Array<{ height?: number; url?: string; proxiedUrl?: string }>;
    };
    if (!data?.ok) {
      okRuTrailerCache.set(key, null);
      return null;
    }
    const sorted = Array.isArray(data.streams)
      ? [...data.streams].sort((a, b) => (b.height || 0) - (a.height || 0))
      : [];
    // Prefer 720p/1080p MP4 first for ultra-fast smooth native <video> autoplay
    const preferredMp4 =
      sorted.find((s) => (s.height || 0) <= 720 && (s.proxiedUrl || s.url)) ||
      sorted[0];
    const mp4Url = preferredMp4?.proxiedUrl || preferredMp4?.url || '';
    if (mp4Url) {
      const result: NativeOkRuTrailerStream = { url: mp4Url, isHls: false };
      okRuTrailerCache.set(key, result);
      return result;
    }
    const hls = data.proxiedHlsUrl || data.hlsUrl || '';
    if (hls) {
      const result: NativeOkRuTrailerStream = { url: hls, isHls: true };
      okRuTrailerCache.set(key, result);
      return result;
    }
    okRuTrailerCache.set(key, null);
    return null;
  } catch {
    return null;
  }
}

export function sanitizeTrailerUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/https?:\/\/[^\s"'<>|,;]+/i);
  const candidate = match ? match[0] : trimmed;
  if (!/^https?:\/\//i.test(candidate)) return undefined;
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    const isAllowed =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com') ||
      host === 'vimeo.com' ||
      host.endsWith('.vimeo.com') ||
      host === 'ok.ru' ||
      host.endsWith('.ok.ru') ||
      /\.mp4(\?|$)/i.test(path) ||
      /\.mp4(\?|$)/i.test(u.search);
    return isAllowed ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = u.searchParams.get('v');
      if (vParam && /^[A-Za-z0-9_-]{6,20}$/.test(vParam)) return vParam;
      const shortsMatch = u.pathname.match(/\/shorts\/([A-Za-z0-9_-]{6,20})/);
      if (shortsMatch?.[1]) return shortsMatch[1];
      const embedMatch = u.pathname.match(/\/embed\/([A-Za-z0-9_-]{6,20})/);
      if (embedMatch?.[1]) return embedMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function parseTrailerSource(rawUrl: string, fallbackTitle: string): ResolvedTrailer | null {
  const safe = sanitizeTrailerUrl(rawUrl);
  if (!safe) return null;

  const ytId = extractYouTubeVideoId(safe);
  if (ytId) {
    return {
      ok: true,
      kind: 'youtube',
      videoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`,
      title: `${fallbackTitle} — Official Trailer`,
      source: 'sheet',
    };
  }

  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();
    if (host.includes('vimeo.com')) {
      const vmMatch = u.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (vmMatch?.[1]) {
        return {
          ok: true,
          kind: 'vimeo',
          videoId: vmMatch[1],
          embedUrl: `https://player.vimeo.com/video/${vmMatch[1]}?autoplay=1`,
          watchUrl: safe,
          title: `${fallbackTitle} — Official Trailer`,
          source: 'sheet',
        };
      }
    }
    if (host === 'ok.ru' || host.endsWith('.ok.ru')) {
      const okMatch = u.pathname.match(/\/(?:video|videoembed)\/(\d{5,20})/);
      if (okMatch?.[1]) {
        return {
          ok: true,
          kind: 'okru',
          videoId: okMatch[1],
          embedUrl: `https://ok.ru/videoembed/${okMatch[1]}?autoplay=1`,
          watchUrl: safe,
          title: `${fallbackTitle} — Official Trailer`,
          source: 'sheet',
        };
      }
    }
    if (/\.mp4(\?|$)/i.test(u.pathname) || /\.mp4(\?|$)/i.test(u.search)) {
      return {
        ok: true,
        kind: 'mp4',
        embedUrl: safe,
        watchUrl: safe,
        title: `${fallbackTitle} — Official Trailer`,
        source: 'sheet',
      };
    }
  } catch {
    return null;
  }

  return null;
}

function readTrailerCache(): Record<string, TrailerCacheEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TRAILER_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TrailerCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTrailerCacheEntry(cacheKey: string, data: ResolvedTrailer | null): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readTrailerCache();
    const now = Date.now();
    const next: Record<string, TrailerCacheEntry> = {};
    for (const [k, v] of Object.entries(existing)) {
      if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
        next[k] = v;
      }
    }
    next[cacheKey] = {
      data,
      expiresAt: now + (data ? TRAILER_TTL_MS : TRAILER_MISS_TTL_MS),
    };
    const keys = Object.keys(next);
    if (keys.length > 180) {
      keys.slice(0, keys.length - 180).forEach((oldKey) => delete next[oldKey]);
    }
    localStorage.setItem(TRAILER_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export async function resolveSeriesTrailer(params: {
  title: string;
  year?: number | string;
  isMovie?: boolean;
  category?: string;
  sheetTrailerUrl?: string;
}): Promise<{ trailer: ResolvedTrailer | null; fallbackSearchUrl: string }> {
  const cleanTitle = (params.title || '').replace(/\s*\((?:19|20)\d{2}\)\s*$/g, '').trim();
  const yr = String(params.year || '').replace(/[^0-9]/g, '').slice(0, 4);
  const fallbackSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${cleanTitle} ${yr} official trailer`.trim()
  )}`;

  if (params.sheetTrailerUrl) {
    const direct = parseTrailerSource(params.sheetTrailerUrl, params.title);
    if (direct) return { trailer: direct, fallbackSearchUrl };
  }

  if (!cleanTitle) return { trailer: null, fallbackSearchUrl };

  const cacheKey = `${cleanTitle.toLowerCase()}::${yr}::${params.isMovie ? 'movie' : 'tv'}`;
  const cache = readTrailerCache();
  const hit = cache[cacheKey];
  if (hit && hit.expiresAt > Date.now()) {
    return { trailer: hit.data, fallbackSearchUrl };
  }

  try {
    const qs = new URLSearchParams({
      title: cleanTitle,
      ...(yr ? { year: yr } : {}),
      type: params.isMovie ? 'movie' : 'tv',
      ...(params.category ? { category: params.category } : {}),
    });
    const res = await fetch(`/api/trailer?${qs.toString()}`);
    if (!res.ok) {
      writeTrailerCacheEntry(cacheKey, null);
      return { trailer: null, fallbackSearchUrl };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      videoId?: string;
      embedUrl?: string;
      watchUrl?: string;
      title?: string;
      channelName?: string;
      source?: 'tmdb' | 'youtube';
    };
    if (json?.ok && json.videoId && json.embedUrl) {
      const resolved: ResolvedTrailer = {
        ok: true,
        kind: 'youtube',
        videoId: json.videoId,
        embedUrl: json.embedUrl,
        watchUrl: json.watchUrl || `https://www.youtube.com/watch?v=${json.videoId}`,
        title: json.title || `${params.title} — Official Trailer`,
        ...(json.channelName ? { channelName: json.channelName } : {}),
        source: json.source || 'youtube',
      };
      writeTrailerCacheEntry(cacheKey, resolved);
      return { trailer: resolved, fallbackSearchUrl };
    }
    writeTrailerCacheEntry(cacheKey, null);
    return { trailer: null, fallbackSearchUrl };
  } catch {
    return { trailer: null, fallbackSearchUrl };
  }
}
