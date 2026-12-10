// Dedicated isolated Pixeldrain URL parser, multi-CDN resolver, stream validator & error mapper
// Zero interference with OK.ru, VK, Archive.org, Telegram Vault, MP4, HLS, or external embed players.

export type PixeldrainErrorKind =
  | 'unsupported_format'
  | 'network'
  | 'unavailable'
  | 'restricted'
  | 'server_busy';

export interface ParsedPixeldrainSource {
  isPixeldrain: boolean;
  fileId: string;
  hostname: string;
  variant: 'api_file' | 'share_page' | 'filesystem' | 'direct_download';
  rawUrl: string;
  directStreamUrl: string;
  canonicalApiUrl: string;
  proxiedStreamUrl: string;
  queryString: string;
}

export interface PixeldrainStreamProbeResult {
  ok: boolean;
  playableUrl: string;
  proxiedUrl: string;
  usedProxy: boolean;
  status: number;
  contentType: string;
  errorKind?: PixeldrainErrorKind;
  userMessage?: string;
}

const PIXELDRAIN_HOST_REGEX =
  /^(?:[a-z0-9-]+\.)*pixeldrain\.(?:com|dev|net|cc|org|eu\.cc|eu|in|co|to|me|io|bz|xyz)$/i;

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(?:localhost|.*\.local|.*\.internal|::1|0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/i;

export const PIXELDRAIN_ERROR_MESSAGES: Record<PixeldrainErrorKind, string> = {
  unsupported_format: 'This video format is not supported.',
  network: 'Connection interrupted. Please retry.',
  unavailable: 'This video link is unavailable.',
  restricted: 'This video cannot currently be played from this source.',
  server_busy: 'Video server is busy. Please try again.',
};

export function isPixeldrainHostname(hostname: string): boolean {
  const clean = (hostname || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!clean || PRIVATE_OR_LOCAL_HOST_REGEX.test(clean)) return false;
  return PIXELDRAIN_HOST_REGEX.test(clean);
}

export function isPixeldrainUrl(rawUrl?: string | null): boolean {
  return parsePixeldrainUrl(rawUrl) !== null;
}

export function buildPixeldrainProxyUrl(targetUrl: string): string {
  return `/api/okru-proxy?url=${encodeURIComponent(targetUrl)}`;
}

/**
 * Parses and normalizes any Pixeldrain direct API, CDN subdomain, share (/u/:id),
 * download (/d/:id), or filesystem (/api/filesystem/:id...) URL.
 * Dynamically extracts the file ID and preserves the exact CDN hostname + query parameters.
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
  // Strip pure viewer-page flags if converting a share page URL to a direct file API URL
  const apiQueryParams = new URLSearchParams(parsed.search);
  let cleanQuery = originalQuery;
  if (apiQueryParams.has('embed')) {
    apiQueryParams.delete('embed');
    cleanQuery = apiQueryParams.toString() ? `?${apiQueryParams.toString()}` : '';
  }

  // 1. Direct API File URL: /api/file/<id> (e.g. https://cdn39.pixeldrain.eu.cc/api/file/GcruTc1V)
  const apiFileMatch = pathname.match(/^\/api\/file\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (apiFileMatch) {
    const fileId = apiFileMatch[1];
    const directStreamUrl = `${parsed.protocol}//${parsed.host}/api/file/${encodeURIComponent(fileId)}${originalQuery}`;
    const canonicalApiUrl = `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}${originalQuery}`;
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: 'api_file',
      rawUrl: normalizedInput,
      directStreamUrl,
      canonicalApiUrl,
      proxiedStreamUrl: buildPixeldrainProxyUrl(directStreamUrl),
      queryString: originalQuery,
    };
  }

  // 2. Filesystem path: /api/filesystem/<id>...
  const fsMatch = pathname.match(/^\/api\/filesystem\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (fsMatch) {
    const fileId = fsMatch[1];
    const directStreamUrl = `${parsed.protocol}//${parsed.host}${pathname}${originalQuery}`;
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: 'filesystem',
      rawUrl: normalizedInput,
      directStreamUrl,
      canonicalApiUrl: `https://pixeldrain.com${pathname}${originalQuery}`,
      proxiedStreamUrl: buildPixeldrainProxyUrl(directStreamUrl),
      queryString: originalQuery,
    };
  }

  // 3. Share page URL (/u/<id>) or short download URL (/d/<id>)
  const shareOrDlMatch = pathname.match(/^\/(u|d)\/([A-Za-z0-9_-]{4,64})(?:\/.*)?$/i);
  if (shareOrDlMatch) {
    const kind = shareOrDlMatch[1].toLowerCase();
    const fileId = shareOrDlMatch[2];
    const directStreamUrl = `${parsed.protocol}//${parsed.host}/api/file/${encodeURIComponent(fileId)}${cleanQuery}`;
    return {
      isPixeldrain: true,
      fileId,
      hostname,
      variant: kind === 'd' ? 'direct_download' : 'share_page',
      rawUrl: normalizedInput,
      directStreamUrl,
      canonicalApiUrl: `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}${cleanQuery}`,
      proxiedStreamUrl: buildPixeldrainProxyUrl(directStreamUrl),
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
  if (status === 429 || status === 416 || status >= 500) {
    return { kind: 'server_busy', message: PIXELDRAIN_ERROR_MESSAGES.server_busy };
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
  if (mediaErrorCode === 3 || mediaErrorCode === 4) {
    return { kind: 'unsupported_format', message: PIXELDRAIN_ERROR_MESSAGES.unsupported_format };
  }
  return { kind: 'network', message: PIXELDRAIN_ERROR_MESSAGES.network };
}

function isPlayableMediaHeader(contentType: string, firstBytes?: Uint8Array): boolean {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (
    ct.startsWith('text/') ||
    ct.includes('json') ||
    ct.includes('html') ||
    ct.includes('xml')
  ) {
    return false;
  }
  if (firstBytes && firstBytes.length >= 2) {
    const trimmedChar = firstBytes[0];
    // Reject JSON ('{', '[') or HTML ('<') disguise responses
    if (trimmedChar === 0x7b || trimmedChar === 0x5b || trimmedChar === 0x3c) {
      const preview = new TextDecoder().decode(firstBytes.subarray(0, 64)).trim().toLowerCase();
      if (
        preview.startsWith('<!doctype') ||
        preview.startsWith('<html') ||
        preview.startsWith('{"success":false') ||
        preview.startsWith('{"error"')
      ) {
        return false;
      }
    }
  }
  if (
    ct.startsWith('video/') ||
    ct.startsWith('audio/') ||
    ct === 'application/octet-stream' ||
    ct === 'binary/octet-stream' ||
    ct === 'application/x-matroska' ||
    ct === ''
  ) {
    return true;
  }
  return false;
}

const probeCache = new Map<string, { expiresAt: number; result: PixeldrainStreamProbeResult }>();

async function performTinyRangeCheck(
  targetUrl: string,
  timeoutMs = 7000
): Promise<{
  ok: boolean;
  status: number;
  contentType: string;
  networkOrCorsError: boolean;
}> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(targetUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-63' },
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
    });
    const ct = resp.headers.get('content-type') || '';
    let firstBytes: Uint8Array | undefined;
    try {
      const buf = new Uint8Array(await resp.arrayBuffer());
      firstBytes = buf.subarray(0, 64);
    } catch {
      firstBytes = undefined;
    }

    if (!resp.ok && resp.status !== 206) {
      return {
        ok: false,
        status: resp.status,
        contentType: ct,
        networkOrCorsError: false,
      };
    }

    const playable = isPlayableMediaHeader(ct, firstBytes);
    if (!playable) {
      return {
        ok: false,
        status: 415,
        contentType: ct,
        networkOrCorsError: false,
      };
    }

    return {
      ok: true,
      status: resp.status,
      contentType: ct,
      networkOrCorsError: false,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      contentType: '',
      networkOrCorsError: true,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Validates a Pixeldrain media URL using a lightweight 64-byte Range request (zero full download).
 * Falls back cleanly through:
 *  1) Direct CDN stream (preserves CDN host like cdn39.pixeldrain.eu.cc & query params)
 *  2) Compliant server-side Range proxy (/api/okru-proxy?url=...) if direct CORS/network blocked
 *  3) Canonical pixeldrain.com proxy fallback if custom CDN node returned 404/unavailable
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
      proxiedUrl: rawUrl,
      usedProxy: false,
      status: 400,
      contentType: '',
      errorKind: 'unavailable',
      userMessage: PIXELDRAIN_ERROR_MESSAGES.unavailable,
    };
  }

  const cacheKey = parsed.directStreamUrl;
  if (!forceRefresh) {
    const cached = probeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  // 1. Lightweight direct Range check (works directly when CDN sends ACAO: *)
  const directCheck = await performTinyRangeCheck(parsed.directStreamUrl);
  if (directCheck.ok) {
    const res: PixeldrainStreamProbeResult = {
      ok: true,
      playableUrl: parsed.directStreamUrl,
      proxiedUrl: parsed.proxiedStreamUrl,
      usedProxy: false,
      status: directCheck.status,
      contentType: directCheck.contentType,
    };
    probeCache.set(cacheKey, { expiresAt: Date.now() + 180_000, result: res });
    return res;
  }

  // 2. If direct failed via CORS/network or host restriction, verify via compliant server proxy
  const shouldTryProxy =
    directCheck.networkOrCorsError || directCheck.status === 403 || directCheck.status === 0;
  if (shouldTryProxy) {
    const proxyCheck = await performTinyRangeCheck(parsed.proxiedStreamUrl, 9000);
    if (proxyCheck.ok) {
      const res: PixeldrainStreamProbeResult = {
        ok: true,
        playableUrl: parsed.proxiedStreamUrl,
        proxiedUrl: parsed.proxiedStreamUrl,
        usedProxy: true,
        status: proxyCheck.status,
        contentType: proxyCheck.contentType,
      };
      probeCache.set(cacheKey, { expiresAt: Date.now() + 180_000, result: res });
      return res;
    }

    if (proxyCheck.status >= 400) {
      const mapped = mapPixeldrainHttpStatusToError(proxyCheck.status);
      return {
        ok: false,
        playableUrl: parsed.proxiedStreamUrl,
        proxiedUrl: parsed.proxiedStreamUrl,
        usedProxy: true,
        status: proxyCheck.status,
        contentType: proxyCheck.contentType,
        errorKind: mapped.kind,
        userMessage: mapped.message,
      };
    }

    return {
      ok: false,
      playableUrl: parsed.directStreamUrl,
      proxiedUrl: parsed.proxiedStreamUrl,
      usedProxy: false,
      status: 0,
      contentType: '',
      errorKind: 'network',
      userMessage: PIXELDRAIN_ERROR_MESSAGES.network,
    };
  }

  // 3. If CDN node explicitly returned HTTP error (403/404/415/429/5xx)
  const mapped = mapPixeldrainHttpStatusToError(directCheck.status);
  return {
    ok: false,
    playableUrl: parsed.directStreamUrl,
    proxiedUrl: parsed.proxiedStreamUrl,
    usedProxy: false,
    status: directCheck.status,
    contentType: directCheck.contentType,
    errorKind: mapped.kind,
    userMessage: mapped.message,
  };
}
