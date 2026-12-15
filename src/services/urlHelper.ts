import { DramaItem, AudioType } from '../types/drama';

export function createDramaSlug(drama: Pick<DramaItem, 'title'> & { id?: string }): string {
  const cleaned = (drama.title || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || drama.id || 'drama';
}

export function isMovieContent(
  drama?: Partial<Pick<DramaItem, 'isMovie' | 'category' | 'subCategory' | 'details' | 'episodes'>> | null
): boolean {
  if (!drama) return false;
  if (drama.isMovie === true) return true;
  const cat = (drama.category || '').toLowerCase();
  const sub = (drama.subCategory || '').toLowerCase();
  const details = (drama.details || '').toLowerCase();
  if (
    cat.includes('movie') ||
    cat.includes('film') ||
    sub.includes('movie') ||
    sub.includes('film') ||
    details.includes('full movie')
  ) {
    return true;
  }
  const eps = drama.episodes || [];
  if (
    eps.length === 1 &&
    (eps[0]?.format === 'movie' ||
      String(eps[0]?.episodeNumber || '').toLowerCase().includes('movie'))
  ) {
    return true;
  }
  return false;
}

export function getDramaWatchPath(
  drama: Pick<DramaItem, 'title'> &
    Partial<Pick<DramaItem, 'id' | 'isMovie' | 'category' | 'subCategory' | 'details' | 'episodes'>>,
  epNum?: number | string | null
): string {
  const slug = createDramaSlug(drama);
  if (isMovieContent(drama)) {
    return `/watch/${slug}/full-movie`;
  }
  if (epNum !== undefined && epNum !== null && String(epNum).trim() !== '') {
    const parsedNum =
      typeof epNum === 'number' ? epNum : parseInt(String(epNum).replace(/[^\d]/g, ''), 10);
    if (!Number.isNaN(parsedNum) && parsedNum > 0) {
      return `/watch/${slug}/ep-${parsedNum}`;
    }
  }
  return `/watch/${slug}`;
}

export interface ParsedWatchDeepLink {
  slug: string;
  epNum: number | null;
  isFullMovie?: boolean;
  t?: number | null;
  party?: string | null;
  track?: AudioType | null;
  musicId?: string | null;
  clipId?: string | null;
  vcode?: string | null;
}

function parseTrackQuery(raw: string | null): AudioType | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 't1' || v === 'hindi' || v.includes('hindi dubbed')) return 'Hindi Dubbed';
  if (v === 't2' || v === 'fandub' || v.includes('fan')) return 'Hindi Fan Dubbed';
  if (v === 't3' || v === 'orig' || v.includes('original') || v.includes('eng')) return 'Original / Eng Sub';
  return null;
}

export const isInstallRouteActive = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const q = new URLSearchParams(window.location.search);
    const installParam = (q.get('install') || '').trim().toLowerCase();
    const h = window.location.hash.trim().toLowerCase();
    return (
      p === '/install' ||
      installParam === '1' ||
      installParam === 'app' ||
      installParam === 'true' ||
      h === '#install' ||
      h === '#install-app'
    );
  } catch {
    return false;
  }
};

export function safeHistoryReplaceState(
  data: unknown,
  unused: string,
  url?: string | URL | null,
  options?: { allowExitInstall?: boolean }
): void {
  if (typeof window === 'undefined') return;
  const targetStr = url !== undefined && url !== null ? String(url) : '';
  if (!options?.allowExitInstall && isInstallRouteActive() && (targetStr === '/' || targetStr === '')) {
    return;
  }
  try {
    window.history.replaceState(data, unused, url);
  } catch {
    // ignore restricted WebView history errors
  }
}

export function safeHistoryPushState(
  data: unknown,
  unused: string,
  url?: string | URL | null,
  options?: { allowExitInstall?: boolean }
): void {
  if (typeof window === 'undefined') return;
  const targetStr = url !== undefined && url !== null ? String(url) : '';
  if (!options?.allowExitInstall && isInstallRouteActive() && (targetStr === '/' || targetStr === '')) {
    return;
  }
  try {
    window.history.pushState(data, unused, url);
  } catch {
    // ignore restricted WebView history errors
  }
}

export function isInstallPathOrQuery(
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  hash: string = typeof window !== 'undefined' ? window.location.hash : ''
): boolean {
  const cleanPath = (pathname || '/').replace(/\/+$/, '').toLowerCase();
  if (cleanPath === '/install') return true;
  if (search) {
    const params = new URLSearchParams(search);
    const installParam = (params.get('install') || '').trim().toLowerCase();
    if (installParam === '1' || installParam === 'app' || installParam === 'true') {
      return true;
    }
  }
  const cleanHash = (hash || '').trim().toLowerCase();
  return cleanHash === '#install' || cleanHash === '#install-app';
}

export function parseDeepLinkFromLocation(
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): ParsedWatchDeepLink | null {
  const currentHash = typeof window !== 'undefined' ? window.location.hash : '';
  if (isInstallRouteActive() || isInstallPathOrQuery(pathname, search, currentHash)) {
    return null;
  }
  const params = search ? new URLSearchParams(search) : null;
  const tRaw = params?.get('t');
  const tParsed = tRaw ? parseInt(tRaw, 10) : NaN;
  const t = !Number.isNaN(tParsed) && tParsed > 0 ? tParsed : null;
  const partyRaw = params?.get('party')?.trim() || null;
  const track = parseTrackQuery(params?.get('track') || null);
  const typeParam = (params?.get('type') || '').trim().toLowerCase();
  const isFullMovieParam = typeParam === 'full-movie' || typeParam === 'movie';
  const musicId = params?.get('music')?.trim() || null;
  const clipId = params?.get('clip')?.trim() || null;
  const vcode = params?.get('vcode')?.trim() || null;

  const pathMatch = pathname.match(/^\/watch\/([^/?#]+)(?:\/(full-movie|ep-\d+))?\/?$/i);
  if (pathMatch) {
    const slug = decodeURIComponent(pathMatch[1]).toLowerCase().trim();
    const segment = (pathMatch[2] || '').toLowerCase();
    const isFullMovie = segment === 'full-movie' || isFullMovieParam;
    const epMatch = segment.match(/^ep-(\d+)$/i);
    const epNum = isFullMovie ? 1 : epMatch ? parseInt(epMatch[1], 10) : null;
    if (slug) {
      return {
        slug,
        epNum: epNum && !Number.isNaN(epNum) ? epNum : null,
        isFullMovie,
        t,
        party: partyRaw,
        track,
        musicId,
        clipId,
        vcode,
      };
    }
  }

  if (params) {
    const dramaParam = params.get('series') || params.get('drama') || params.get('watch');
    if (dramaParam && dramaParam.trim()) {
      const epRaw = params.get('ep');
      const epLower = (epRaw || '').trim().toLowerCase();
      const isFullMovie = isFullMovieParam || epLower === 'full-movie' || epLower === 'movie';
      const epParsed = isFullMovie ? 1 : epRaw ? parseInt(epRaw, 10) : null;
      return {
        slug: dramaParam.trim().toLowerCase(),
        epNum: epParsed && !Number.isNaN(epParsed) ? epParsed : null,
        isFullMovie,
        t,
        party: partyRaw,
        track,
        musicId,
        clipId,
        vcode,
      };
    }

    if (musicId || clipId || vcode) {
      return {
        slug: '',
        epNum: null,
        t,
        party: partyRaw,
        track,
        musicId,
        clipId,
        vcode,
      };
    }
  }

  return null;
}

export interface ParsedVoeSource {
  isVoe: true;
  valid: boolean;
  videoId?: string;
  embedUrl?: string;
  errorMessage?: string;
}

export function unwrapGoogleRedirectUrl(rawUrl?: string | null): string {
  let current = (rawUrl || '').trim();
  if (!current) return '';
  for (let depth = 0; depth < 3; depth++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      break;
    }
    const host = parsed.hostname.toLowerCase();
    const isGoogleHost = /(?:^|\.)google\.[a-z.]{2,}$/i.test(host);
    const path = parsed.pathname.toLowerCase();
    if (!isGoogleHost || (path !== '/search' && path !== '/url')) {
      break;
    }
    const candidate =
      parsed.searchParams.get('q') ||
      parsed.searchParams.get('url') ||
      parsed.searchParams.get('u') ||
      '';
    let decoded = candidate.trim();
    if (/^https?%3A/i.test(decoded)) {
      try {
        decoded = decodeURIComponent(decoded).trim();
      } catch {}
    }
    if (!/^https?:\/\//i.test(decoded)) {
      break;
    }
    current = decoded;
  }
  return current;
}

/**
 * Strict Prime Server embed URL validator.
 * Enforces:
 * - Parseable via new URL()
 * - Protocol strictly https:
 * - Hostname allowlist strictly voe.sx
 * - Path strictly /e/<video_id>
 */
export function parseVoeEmbedUrl(rawUrl?: string | null): ParsedVoeSource | null {
  const trimmed = unwrapGoogleRedirectUrl(rawUrl);
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    if (/\bvoe\.sx\b/i.test(trimmed)) {
      return {
        isVoe: true,
        valid: false,
        errorMessage: 'Invalid Prime Server embed link. Please check the episode stream URL.',
      };
    }
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isVoeHost = host === 'voe.sx' || host.endsWith('.voe.sx');
  if (!isVoeHost) return null;

  if (parsed.protocol !== 'https:') {
    return {
      isVoe: true,
      valid: false,
      errorMessage: 'Prime Server embed links must use HTTPS.',
    };
  }

  if (host !== 'voe.sx') {
    return {
      isVoe: true,
      valid: false,
      errorMessage: 'Unsupported Prime Server host. Please use a valid /e/<video_id> link.',
    };
  }

  const pathMatch = parsed.pathname.match(/^\/e\/([A-Za-z0-9_-]{4,64})\/?$/);
  if (!pathMatch) {
    return {
      isVoe: true,
      valid: false,
      errorMessage: 'Invalid Prime Server embed link. Expected /e/<video_id> embed format.',
    };
  }

  const videoId = pathMatch[1];
  return {
    isVoe: true,
    valid: true,
    videoId,
    embedUrl: `https://voe.sx/e/${encodeURIComponent(videoId)}`,
  };
}
