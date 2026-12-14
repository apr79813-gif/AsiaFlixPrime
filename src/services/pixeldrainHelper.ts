// Dedicated isolated Pixeldrain URL parser, official API resolver & native MediaError mapper
// Plays Pixeldrain directly in HTML5 <video> (never iframe, never browser fetch pre-checks).

export type PixeldrainErrorKind =
  | 'unsupported_format'
  | 'decode_error'
  | 'network'
  | 'unavailable'
  | 'restricted'
  | 'server_busy';

export interface ParsedPixeldrainSource {
  isPixeldrain: boolean;
  fileId: string;
  hostname: string;
  variant: 'api_file' | 'share_page' | 'filesystem' | 'direct_download' | 'list';
  rawUrl: string;
  directStreamUrl: string;
  canonicalApiUrl: string;
  listApiUrl?: string;
  alternateStreamUrl?: string;
  queryString: string;
}

export interface PixeldrainStreamProbeResult {
  ok: boolean;
  playableUrl: string;
  usedFallbackOrigin?: boolean;
  status: number;
  contentType: string;
  errorKind?: PixeldrainErrorKind;
  userMessage?: string;
}

// Trusted Pixeldrain host allowlist (official domain + regional CDN subdomains)
const PIXELDRAIN_HOST_REGEX =
  /^(?:[a-z0-9-]+\.)*pixeldrain\.(?:com|dev|net|cc|eu\.cc|org)$/i;

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(?:localhost|.*\.local|.*\.internal|::1|0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/i;

export const PIXELDRAIN_ERROR_MESSAGES: Record<PixeldrainErrorKind, string> = {
  unsupported_format: 'This video source is currently unavailable or unsupported.',
  decode_error: 'Unable to decode this video stream.',
  network: 'Connection interrupted. Please retry.',
  unavailable: 'This video source is currently unavailable or unsupported.',
  restricted: 'This video cannot currently be played (access restricted).',
  server_busy: 'Temporary provider limit reached. Please retry in a moment.',
};

export function isPixeldrainHostname(hostname: string): boolean {
  const clean = (hostname || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!clean || PRIVATE_OR_LOCAL_HOST_REGEX.test(clean)) return false;
  return PIXELDRAIN_HOST_REGEX.test(clean);
}

export function isPixeldrainUrl(rawUrl?: string | null): boolean {
  return parsePixeldrainUrl(rawUrl) !== null;
}

export function isPixeldrainListUrl(rawUrl?: string | null): boolean {
  return parsePixeldrainUrl(rawUrl)?.variant === 'list';
}

/**
 * Parses and normalizes any Pixeldrain direct API (/api/file/:id), regional CDN
 * (e.g. https://cdn*.pixeldrain.eu.cc/api/file/:id), share (/u/:id),
 * download (/d/:id), list (/l/:id), or filesystem (/api/filesystem/:id...) URL.
 * Dynamically extracts the file/list ID, prefers official https://pixeldrain.com/api/file/:id,
 * and preserves valid query parameters without hardcoding any file IDs.
 */
export function parsePixeldrainUrl(rawUrl?: string | null): ParsedPixeldrainSource | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let normalizedInput = trimmed;
  if (/^\/\//.test(normalizedInput)) {
    normalizedInput = `https:${normalizedInput}`;
  } else if (!/^https?:\/\//i.test(normalizedInput)) {
    if (/^(?:[a-z0-9-]+\.)*pixeldrain\./i.test(normalizedInput)) {
      normalizedInput = `https://${normalizedInput}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const hostname = parsed.hostname.toLowerCase();
  if (!isPixeldrainHostname(hostname)) return null;

  const pathname = parsed.pathname.replace(/\/+$/, '');
  const originalQuery = parsed.search || '';
  const apiQueryParams = new URLSearchParams(parsed.search);
  let cleanQuery = originalQuery;
  if (apiQueryParams.has('embed')) {
    apiQueryParams.delete('embed');
    cleanQuery = apiQueryParams.toString() ? `?${apiQueryParams.toString()}` : '';
  }

  // 1. Direct API File URL: /api/file/<id> (supports both pixeldrain.com and cdn*.pixeldrain.eu.cc)
  const apiFileMatch = pathname.match(/^\/api\/file\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (apiFileMatch) {
    const fileId = apiFileMatch[1];
    const canonicalApiUrl = `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}${originalQuery}`;
    const hostSpecificUrl = `${parsed.protocol}//${parsed.host}/api/file/${encodeURIComponent(fileId)}${originalQuery}`;
    const isOfficialHost = hostname === 'pixeldrain.com' || hostname === 'www.pixeldrain.com';
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: 'api_file',
      rawUrl: normalizedInput,
      // Prefer official pixeldrain.com API endpoint first; keep trusted CDN mirror as secondary fallback on MEDIA_ERR_NETWORK
      directStreamUrl: canonicalApiUrl,
      canonicalApiUrl,
      alternateStreamUrl: !isOfficialHost && hostSpecificUrl !== canonicalApiUrl ? hostSpecificUrl : undefined,
      queryString: originalQuery,
    };
  }

  // 2. Filesystem path: /api/filesystem/<id>...
  const fsMatch = pathname.match(/^\/api\/filesystem\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (fsMatch) {
    const fileId = fsMatch[1];
    const canonicalApiUrl = `https://pixeldrain.com${pathname}${originalQuery}`;
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: 'filesystem',
      rawUrl: normalizedInput,
      directStreamUrl: canonicalApiUrl,
      canonicalApiUrl,
      queryString: originalQuery,
    };
  }

  // 3. Share page URL (/u/<id>) or short download URL (/d/<id>)
  const shareOrDlMatch = pathname.match(/^\/(u|d)\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (shareOrDlMatch) {
    const kind = shareOrDlMatch[1].toLowerCase();
    const fileId = shareOrDlMatch[2];
    const canonicalApiUrl = `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}${cleanQuery}`;
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: kind === 'd' ? 'direct_download' : 'share_page',
      rawUrl: normalizedInput,
      directStreamUrl: canonicalApiUrl,
      canonicalApiUrl,
      queryString: cleanQuery,
    };
  }

  // 4. List URL (/l/<listId>) -> resolves via official /api/list/<listId>
  const listMatch = pathname.match(/^\/l\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (listMatch) {
    const listId = listMatch[1];
    const listApiUrl = `https://pixeldrain.com/api/list/${encodeURIComponent(listId)}`;
    return {
      isPixeldrain: true,
      fileId: listId,
      hostname,
      variant: 'list',
      rawUrl: normalizedInput,
      directStreamUrl: normalizedInput,
      canonicalApiUrl: listApiUrl,
      listApiUrl,
      queryString: cleanQuery,
    };
  }

  return null;
}

export function normalizePixeldrainDirectUrl(rawUrl: string): string {
  const parsed = parsePixeldrainUrl(rawUrl);
  return parsed ? parsed.directStreamUrl : rawUrl;
}

export function mapPixeldrainHttpStatusToError(status: number): {
  kind: PixeldrainErrorKind;
  message: string;
} {
  if (status === 404 || status === 410) {
    return { kind: 'unavailable', message: PIXELDRAIN_ERROR_MESSAGES.unavailable };
  }
  if (status === 401 || status === 403) {
    return { kind: 'restricted', message: PIXELDRAIN_ERROR_MESSAGES.restricted };
  }
  if (status === 415) {
    return { kind: 'unsupported_format', message: PIXELDRAIN_ERROR_MESSAGES.unsupported_format };
  }
  if (status === 429) {
    return {
      kind: 'server_busy',
      message: 'Temporary provider limit reached (429). Please retry in a moment.',
    };
  }
  if (status === 416 || status >= 500) {
    return { kind: 'server_busy', message: 'Video server is busy. Please try again.' };
  }
  return { kind: 'unavailable', message: PIXELDRAIN_ERROR_MESSAGES.unavailable };
}

export function mapVideoMediaErrorForPixeldrain(
  mediaErrorCode?: number | null,
  lastHttpStatus?: number
): { kind: PixeldrainErrorKind; message: string } {
  if (lastHttpStatus && lastHttpStatus >= 400) {
    return mapPixeldrainHttpStatusToError(lastHttpStatus);
  }
  if (mediaErrorCode === 2) {
    return { kind: 'network', message: PIXELDRAIN_ERROR_MESSAGES.network };
  }
  if (mediaErrorCode === 3) {
    return { kind: 'decode_error', message: PIXELDRAIN_ERROR_MESSAGES.decode_error };
  }
  if (mediaErrorCode === 4) {
    return { kind: 'unsupported_format', message: PIXELDRAIN_ERROR_MESSAGES.unsupported_format };
  }
  return { kind: 'network', message: PIXELDRAIN_ERROR_MESSAGES.network };
}

const probeCache = new Map<string, { expiresAt: number; result: PixeldrainStreamProbeResult }>();

async function resolvePixeldrainListToFileUrl(
  parsed: ParsedPixeldrainSource
): Promise<{ ok: true; fileUrl: string } | { ok: false; status: number; isCorsOrNetwork: boolean }> {
  const listApiUrl = parsed.listApiUrl || parsed.canonicalApiUrl;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(listApiUrl, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { ok: false, status: resp.status, isCorsOrNetwork: false };
    }
    const json = (await resp.json().catch(() => null)) as {
      success?: boolean;
      files?: Array<{ id?: string; name?: string; mime_type?: string }>;
    } | null;
    const files = Array.isArray(json?.files) ? json.files : [];
    const selected =
      files.find((f) => typeof f?.mime_type === 'string' && f.mime_type.toLowerCase().startsWith('video/')) ||
      files.find(
        (f) => typeof f?.name === 'string' && /\.(mp4|mkv|webm|mov|m4v|avi)$/i.test(f.name)
      ) ||
      files.find((f) => typeof f?.id === 'string' && f.id.trim().length >= 4);

    if (!selected?.id) {
      return { ok: false, status: 404, isCorsOrNetwork: false };
    }
    return {
      ok: true,
      fileUrl: `https://pixeldrain.com/api/file/${encodeURIComponent(selected.id)}${parsed.queryString}`,
    };
  } catch {
    return { ok: false, status: 0, isCorsOrNetwork: true };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Resolves Pixeldrain URLs without executing browser fetch/HEAD/Range pre-checks on media files.
 * - Direct /api/file/:id, /u/:id, /d/:id, /api/filesystem/:id, and mirror URLs resolve synchronously to directStreamUrl
 * - /l/:listId collection URLs resolve the first playable video item via /api/list/:listId metadata
 */
export async function validateAndResolvePixeldrainStream(
  rawUrl: string,
  forceRefresh = false
): Promise<PixeldrainStreamProbeResult> {
  const parsed = parsePixeldrainUrl(rawUrl);
  if (!parsed) {
    return {
      ok: false,
      playableUrl: rawUrl,
      status: 400,
      contentType: '',
      errorKind: 'unavailable',
      userMessage: PIXELDRAIN_ERROR_MESSAGES.unavailable,
    };
  }

  const cacheKey = parsed.rawUrl;
  if (!forceRefresh) {
    const cached = probeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  let primaryUrl = parsed.directStreamUrl;
  if (parsed.variant === 'list') {
    const resolvedList = await resolvePixeldrainListToFileUrl(parsed);
    if (!resolvedList.ok) {
      if (resolvedList.isCorsOrNetwork) {
        return {
          ok: false,
          playableUrl: rawUrl,
          status: 0,
          contentType: '',
          errorKind: 'network',
          userMessage: PIXELDRAIN_ERROR_MESSAGES.network,
        };
      }
      const mapped = mapPixeldrainHttpStatusToError(resolvedList.status);
      return {
        ok: false,
        playableUrl: rawUrl,
        status: resolvedList.status,
        contentType: '',
        errorKind: mapped.kind,
        userMessage: mapped.message,
      };
    }
    primaryUrl = resolvedList.fileUrl;
  }

  const res: PixeldrainStreamProbeResult = {
    ok: true,
    playableUrl: primaryUrl,
    usedFallbackOrigin: false,
    status: 200,
    contentType: 'video/mp4',
  };
  probeCache.set(cacheKey, { expiresAt: Date.now() + 180_000, result: res });
  return res;
}
