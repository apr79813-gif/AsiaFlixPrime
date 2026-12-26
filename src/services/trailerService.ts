export interface ResolvedTrailer {
  ok: true;
  kind: 'okru' | 'mp4';
  embedUrl?: string;
  watchUrl: string;
  videoId?: string;
  title: string;
  source: 'sheet';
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

const DIRECT_MEDIA_RE = /\.(mp4|m3u8|webm)(\?|$|#)/i;

/**
 * STRICT manual trailer sanitizer: ONLY accepts OK.ru video URLs or direct MP4/M3U8/WebM media URLs.
 * Rejects YouTube, Vimeo, empty strings, and unsupported hosts.
 */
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
    const isOkRu =
      (host === 'ok.ru' || host.endsWith('.ok.ru')) &&
      /\/(?:video|videoembed)\/\d{5,20}/i.test(path);
    const isDirectMedia =
      DIRECT_MEDIA_RE.test(path) || DIRECT_MEDIA_RE.test(u.search);
    return isOkRu || isDirectMedia ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function hasManualTrailer(rawUrl?: string): boolean {
  return Boolean(sanitizeTrailerUrl(rawUrl));
}

export function parseTrailerSource(
  rawUrl: string,
  fallbackTitle: string
): ResolvedTrailer | null {
  const safe = sanitizeTrailerUrl(rawUrl);
  if (!safe) return null;

  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();
    if (host === 'ok.ru' || host.endsWith('.ok.ru')) {
      const okMatch = u.pathname.match(/\/(?:video|videoembed)\/(\d{5,20})/i);
      if (okMatch?.[1]) {
        return {
          ok: true,
          kind: 'okru',
          videoId: okMatch[1],
          watchUrl: safe,
          title: `${fallbackTitle} — Trailer`,
          source: 'sheet',
        };
      }
    }
    if (DIRECT_MEDIA_RE.test(u.pathname) || DIRECT_MEDIA_RE.test(u.search)) {
      return {
        ok: true,
        kind: 'mp4',
        embedUrl: safe,
        watchUrl: safe,
        title: `${fallbackTitle} — Trailer`,
        source: 'sheet',
      };
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Manual OK.ru / direct MP4 trailer resolver only — makes zero external API or YouTube requests.
 */
export async function resolveSeriesTrailer(params: {
  title: string;
  year?: number | string;
  isMovie?: boolean;
  category?: string;
  sheetTrailerUrl?: string;
}): Promise<{ trailer: ResolvedTrailer | null; fallbackSearchUrl: string }> {
  const direct = params.sheetTrailerUrl
    ? parseTrailerSource(params.sheetTrailerUrl, params.title)
    : null;
  return { trailer: direct, fallbackSearchUrl: '' };
}
