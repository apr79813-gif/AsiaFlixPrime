// Cloudflare Pages Function: Server-side Google Sheet CSV proxy (hides raw Sheet URL from browser)

interface CatalogEnv {
  ASIAFLIX_SHEET_URL?: string;
  ASIAFLIX_COADMIN_SHEET_URLS?: string;
  STREAM_SIGNING_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env?: CatalogEnv;
}

const DEV_LOCAL_SIGNING_SECRET = 'afp-local-dev-only-key';
const DEFAULT_SHEET_ID = '1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U';
const DEFAULT_SHEET_GID = '0';

const SCRAPER_UA_RE =
  /\b(idm|internet download manager|1dm|adm|yt-dlp|youtube-dl|ffmpeg|curl|wget|aria2|python|scrapy|postman|insomnia|axel|fdm|jdownloader|httrack)\b/i;

function resolveSigningSecret(envSecret: string | undefined, hostname: string): string {
  const configured = (envSecret || '').trim();
  if (configured) return configured;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  if (!isLocal) {
    console.warn('[AsiaFlix Security] STREAM_SIGNING_SECRET is missing in production environment.');
  }
  return DEV_LOCAL_SIGNING_SECRET;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getVaultTag(urlStr: string): 'ok' | 'tb' | 'fn' | 'pd' | 'st' {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    if (/(?:^|\.)(?:ok\.ru|odnoklassniki\.ru|okcdn\.ru)$/i.test(host)) return 'ok';
    if (/(?:terabox|1024tera|terasharelink|4funbox|mirrobox|momerybox|nephobox|tibibox)/i.test(host)) return 'tb';
    if (/(?:filenext|openfile\.one)/i.test(host)) return 'fn';
    if (/pixeldrain/i.test(host)) return 'pd';
    return 'st';
  } catch {
    return 'st';
  }
}

async function sealVaultUrl(rawUrl: string, secret: string): Promise<string> {
  const clean = (rawUrl || '').trim();
  if (!clean || clean.startsWith('afp_vault://')) return clean;
  if (!/^https?:\/\//i.test(clean)) return clean;
  const enc = new TextEncoder();
  const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(secret)));
  const rawPayload = enc.encode(JSON.stringify({ u: clean, v: 1 }));
  const xored = new Uint8Array(rawPayload.length);
  for (let i = 0; i < rawPayload.length; i++) {
    xored[i] = rawPayload[i] ^ keyBytes[i % keyBytes.length];
  }
  const encPayload = bytesToBase64Url(xored);
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(encPayload));
  const sig = bytesToBase64Url(new Uint8Array(sigBuf));
  const tag = getVaultTag(clean);
  return `afp_vault://${tag}.${encPayload}.${sig}`;
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif|svg|ico|bmp)(?:[?#]|$)/i;
const IMAGE_HOST_RE = /(?:^|\.)(?:ibb\.co|imgur\.com|postimg\.cc|unsplash\.com|tmdb\.org|wikimedia\.org|wsrv\.nl|supabase\.co|googleusercontent\.com|gstatic\.com)$/i;
const PROTECTED_URL_RE = /https?:\/\/[^\s"'<>|;,)\]]+/gi;
const PROTECTED_TARGET_RE =
  /(?:ok\.ru|odnoklassniki\.ru|okcdn\.ru|mycdn\.me|vk\.com|vkvideo\.ru|vkuser\.net|userapi\.com|filenext\.|terabox\.|1024terabox\.|teraboxapp\.|4funbox\.|mirrobox\.|nephobox\.|pixeldrain\.|voe\.|hdplay4u\.|playdrive\.|dood\.|streamtape\.|mixdrop\.|filemoon\.|streamwish\.|huggingface\.co|hf\.co|catbox\.moe|archive\.org|drive\.google\.com|raw\.githubusercontent\.com|t\.me\/|telesco\.pe|\.(?:mp4|m4v|m3u8|mkv|webm|mov|mp3|m4a|aac|wav|ogg|opus|flac)(?:[?#]|$))/i;

function shouldSealUrl(urlStr: string, columnHeaderHint: string): boolean {
  const hint = columnHeaderHint.toLowerCase();
  if (/(poster|banner|backdrop|thumb|thumbnail|logo|avatar|icon|image|img|cover|apk|subtitle|srt|vtt|trailer)/.test(hint)) {
    return false;
  }
  if (urlStr.startsWith('afp_vault://') || urlStr.includes('/api/')) return false;
  if (/(?:^|\/\/|\.)t\.me\//i.test(urlStr)) return false;
  if (/(?:hdplay4u\.net|voe\.sx|voe\.to|streamwish|vidhide|streamtape|dood|filemoon|mixdrop|youtube\.com|youtu\.be)/i.test(urlStr)) {
    return false;
  }
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (/(?:^|\.)(?:hdplay4u\.net|voe\.sx|voe\.to|youtube\.com|youtu\.be)$/i.test(host)) return false;
    if (/(?:streamwish|vidhide|streamtape|dood|filemoon|mixdrop)/i.test(host)) return false;
    if (IMAGE_EXT_RE.test(parsed.pathname)) return false;
    if (IMAGE_HOST_RE.test(host) && !/drive\.google\.com/i.test(host)) {
      if (!/storage\/v1\/object\/public\/media-posters/i.test(parsed.pathname) && !/\.(mp3|m4a|mp4|m3u8)/i.test(parsed.pathname)) {
        return false;
      }
      if (/media-posters/i.test(parsed.pathname)) return false;
    }
    if (/(stream|video|episode|ep\b|hd|fd|ad|audio|dub|download|terabox|filenext|pixeldrain|mirror|embed|server|link|source)/.test(hint)) {
      return PROTECTED_TARGET_RE.test(urlStr) || !IMAGE_EXT_RE.test(parsed.pathname);
    }
    return PROTECTED_TARGET_RE.test(urlStr);
  } catch {
    return false;
  }
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (csv[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function serializeCsvCell(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

async function sealUrlsInText(text: string, headerHint: string, secret: string, cache: Map<string, string>): Promise<string> {
  if (!text || !text.includes('http')) return text;
  const matches = text.match(PROTECTED_URL_RE);
  if (!matches || matches.length === 0) return text;
  let result = text;
  const unique = Array.from(new Set(matches));
  for (const rawMatch of unique) {
    const cleanUrl = rawMatch.replace(/[,;]+$/, '');
    if (!shouldSealUrl(cleanUrl, headerHint)) continue;
    let sealed = cache.get(cleanUrl);
    if (!sealed) {
      sealed = await sealVaultUrl(cleanUrl, secret);
      cache.set(cleanUrl, sealed);
    }
    result = result.split(cleanUrl).join(sealed);
  }
  return result;
}

async function sealCsvCatalog(csv: string, secret: string): Promise<string> {
  const rows = parseCsvRows(csv);
  if (rows.length < 2) return csv;
  const headers = rows[0];
  const cache = new Map<string, string>();
  const outRows: string[] = [headers.map(serializeCsvCell).join(',')];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const nextCols: string[] = new Array(cols.length);
    for (let c = 0; c < cols.length; c++) {
      nextCols[c] = await sealUrlsInText(cols[c] || '', headers[c] || '', secret, cache);
    }
    outRows.push(nextCols.map(serializeCsvCell).join(','));
  }
  return outRows.join('\n');
}

async function sealJsonValue(value: unknown, keyHint: string, secret: string, cache: Map<string, string>): Promise<unknown> {
  if (typeof value === 'string') {
    return await sealUrlsInText(value, keyHint, secret, cache);
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value) {
      out.push(await sealJsonValue(item, keyHint, secret, cache));
    }
    return out;
  }
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      out[k] = await sealJsonValue(v, k, secret, cache);
    }
    return out;
  }
  return value;
}

function getAllowedHosts(request: Request, reqUrl: URL): Set<string> {
  const hosts = new Set<string>([reqUrl.host.toLowerCase()]);
  const fwdHost = (request.headers.get('x-forwarded-host') || '').split(',')[0]?.trim().toLowerCase();
  if (fwdHost) hosts.add(fwdHost);
  return hosts;
}

function isSameOriginHost(candidateHost: string, allowedHosts: Set<string>): boolean {
  const h = candidateHost.toLowerCase();
  if (!h) return false;
  if (allowedHosts.has(h)) return true;
  const hostNoPort = h.split(':')[0];
  if (hostNoPort === 'localhost' || hostNoPort === '127.0.0.1') return true;
  for (const allowed of allowedHosts) {
    if (allowed.split(':')[0] === hostNoPort) return true;
  }
  return false;
}

function buildSameOriginCorsHeaders(request: Request, reqUrl: URL, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    ...extra,
  };
  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      const originUrl = new URL(origin);
      if (isSameOriginHost(originUrl.host, getAllowedHosts(request, reqUrl))) {
        headers['Access-Control-Allow-Origin'] = origin;
      }
    } catch {
      // Omit CORS header on malformed Origin
    }
  }
  return headers;
}

function checkAntiTheftRequest(request: Request, reqUrl: URL): string | null {
  const secDest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const secMode = (request.headers.get('sec-fetch-mode') || '').toLowerCase();
  if (secDest === 'document' || secMode === 'navigate') {
    return 'Direct navigation blocked';
  }

  const ua = (request.headers.get('user-agent') || '').trim();
  if (!ua || SCRAPER_UA_RE.test(ua)) {
    return 'Client blocked';
  }

  const accept = (request.headers.get('accept') || '').toLowerCase();
  if (
    accept.includes('text/html') &&
    !accept.includes('*/*') &&
    !accept.includes('text/csv') &&
    !accept.includes('application/json')
  ) {
    return 'Direct browser request blocked';
  }

  const allowedHosts = getAllowedHosts(request, reqUrl);
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  let hasSameOriginProof = secFetchSite === 'same-origin';

  const origin = (request.headers.get('origin') || '').trim();
  if (origin && origin !== 'null') {
    try {
      const originUrl = new URL(origin);
      if (!isSameOriginHost(originUrl.host, allowedHosts)) {
        return 'Cross-origin request blocked';
      }
      hasSameOriginProof = true;
    } catch {
      return 'Invalid origin';
    }
  }

  const referer = (request.headers.get('referer') || '').trim();
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (!isSameOriginHost(refUrl.host, allowedHosts)) {
        return 'External referer blocked';
      }
      hasSameOriginProof = true;
    } catch {
      return 'Invalid referer';
    }
  }

  if (!hasSameOriginProof) {
    return 'Same-origin verification required';
  }

  return null;
}

function parseSheetCoords(rawUrl: string): { sheetId: string; gid: string } | null {
  const idMatch = rawUrl.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})/);
  if (!idMatch?.[1]) return null;
  const gidMatch = rawUrl.match(/[?&#]gid=(\d{1,12})/);
  return { sheetId: idMatch[1], gid: gidMatch?.[1] || DEFAULT_SHEET_GID };
}

function parseCoAdminSource(rawUrl: string): { kind: 'sheet'; sheetId: string; gid: string } | { kind: 'script'; url: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const h = parsed.hostname.toLowerCase();
    if (h === 'docs.google.com') {
      const coords = parseSheetCoords(trimmed);
      if (coords) return { kind: 'sheet', ...coords };
      return null;
    }
    if (h === 'script.google.com' && /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(parsed.pathname)) {
      return { kind: 'script', url: parsed.toString() };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchGoogleSheetCsv(sheetId: string, gid: string): Promise<string | null> {
  const ts = Date.now();
  const candidateUrls = [
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}&t=${ts}`,
    `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}&t=${ts}`,
  ];
  for (const upstreamUrl of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch(upstreamUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/csv,text/plain,*/*',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!resp.ok) continue;
      const body = await resp.text();
      if (!body || body.length < 50) continue;
      const trimmed = body.trim();
      if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;
      return body.replace(/^\uFEFF/, '');
    } catch {
      // Try next upstream CSV endpoint
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function onRequestOptions(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  return new Response(null, {
    status: 204,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-AFP-Stream, X-AFP-Device-Id',
    }),
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const blockedReason = checkAntiTheftRequest(context.request, reqUrl);
  if (blockedReason) {
    return new Response(blockedReason, {
      status: 403,
      headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
        'Cache-Control': 'no-store',
      }),
    });
  }

  const secret = resolveSigningSecret(context.env?.STREAM_SIGNING_SECRET, reqUrl.hostname.toLowerCase());

  // Safe Co-Admin Sheet Sync — strictly limited to server-env ASIAFLIX_COADMIN_SHEET_URLS (zero client ?url= SSRF)
  const slot = (reqUrl.searchParams.get('slot') || '').trim().toLowerCase();
  if (slot === 'coadmin') {
    const rawEnvList = (context.env?.ASIAFLIX_COADMIN_SHEET_URLS || '').trim();
    const entries = rawEnvList
      .split(',')
      .map((s) => parseCoAdminSource(s))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 12);

    const requestedIdxRaw = (reqUrl.searchParams.get('id') || '').trim();
    const requestedIdx = /^\d+$/.test(requestedIdxRaw) ? parseInt(requestedIdxRaw, 10) : -1;
    const targets = requestedIdx >= 0 && requestedIdx < entries.length ? [entries[requestedIdx]] : entries;

    const jsonCache = new Map<string, string>();
    const results: Array<{ slot: number; kind: 'csv' | 'json'; data: string | unknown }> = [];
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const slotIndex = requestedIdx >= 0 ? requestedIdx : i;
      if (target.kind === 'sheet') {
        const csv = await fetchGoogleSheetCsv(target.sheetId, target.gid);
        if (csv) {
          results.push({ slot: slotIndex, kind: 'csv', data: await sealCsvCatalog(csv, secret) });
        }
      } else {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          const resp = await fetch(target.url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              Accept: 'application/json,text/csv,text/plain,*/*',
            },
            redirect: 'follow',
            signal: controller.signal,
          });
          if (!resp.ok) continue;
          const text = await resp.text();
          if (!text || text.length < 2) continue;
          const trimmed = text.trim();
          if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) continue;
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
              const parsedJson = JSON.parse(trimmed);
              results.push({
                slot: slotIndex,
                kind: 'json',
                data: await sealJsonValue(parsedJson, '', secret, jsonCache),
              });
              continue;
            } catch {
              // fall back to CSV text if malformed JSON
            }
          }
          if (trimmed.length >= 20) {
            results.push({
              slot: slotIndex,
              kind: 'csv',
              data: await sealCsvCatalog(trimmed.replace(/^\uFEFF/, ''), secret),
            });
          }
        } catch {
          // Skip unavailable co-admin endpoint
        } finally {
          clearTimeout(timer);
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, sheets: results }), {
      status: 200,
      headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
      }),
    });
  }

  const envSheetRaw = (context.env?.ASIAFLIX_SHEET_URL || '').trim();
  const envCoords = envSheetRaw ? parseSheetCoords(envSheetRaw) : null;

  // Permanently locked strictly to server environment ASIAFLIX_SHEET_URL (zero client query overrides)
  const sheetId = envCoords?.sheetId || DEFAULT_SHEET_ID;
  const gid = envCoords?.gid || DEFAULT_SHEET_GID;
  const cleaned = await fetchGoogleSheetCsv(sheetId, gid);

  if (cleaned) {
    const sealedCsv = await sealCsvCatalog(cleaned, secret);
    return new Response(sealedCsv, {
      status: 200,
      headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'Content-Disposition': 'inline',
      }),
    });
  }

  return new Response('Catalog temporarily unavailable', {
    status: 502,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Cache-Control': 'no-store',
    }),
  });
}
