// Cloudflare Pages Function: CORS & Range-forwarding Video/HLS Proxy for OK.ru / VK direct streams

interface ProxyEnv {
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_BOT_API_SERVER?: string;
}

interface PagesContext {
  request: Request;
  env?: ProxyEnv;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);

function getTelegramApiBaseUrl(env?: ProxyEnv): string {
  const custom = (env?.TELEGRAM_BOT_API_SERVER || '').trim().replace(/\/+$/, '');
  if (custom && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(custom)) {
    return custom;
  }
  return 'https://api.telegram.org';
}

function collectTelegramFileTokens(env?: ProxyEnv): string[] {
  if (!env) return [];
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const raw = [
    env.TELEGRAM_ASSISTANT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
    ...extraTokens,
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const tk of raw) {
    if (tk && isValidBotTokenFormat(tk) && !seen.has(tk)) {
      seen.add(tk);
      valid.push(tk);
    }
  }
  return valid;
}

function inferTelegramMediaContentType(filePath: string, headerCt: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga') || lower.endsWith('.opus')) return 'audio/ogg';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (headerCt && headerCt !== 'application/octet-stream') return headerCt;
  return 'application/octet-stream';
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const ALLOWED_HOST_SUFFIXES = [
  'ok.ru',
  'okcdn.ru',
  'mycdn.me',
  'mail.ru',
  'vk.com',
  'vkvideo.ru',
  'vkuser.net',
  'vkuservideo.net',
  'vk-cdn.net',
  'userapi.com',
  'vk.me',
  'archive.org',
  'catbox.moe',
  'huggingface.co',
  'hf.co',
  'cdn-lfs.huggingface.co',
  'cdn-lfs-us-1.huggingface.co',
  'raw.githubusercontent.com',
  'github.com',
  'objects.githubusercontent.com',
  'drive.google.com',
  'googleusercontent.com',
  'ibb.co',
  'i.ibb.co',
  'upload.wikimedia.org',
  'wsrv.nl',
  'images.unsplash.com',
  'image.tmdb.org',
  'imgur.com',
  'i.imgur.com',
  'postimg.cc',
  'i.postimg.cc',
  'telesco.pe',
  't.me',
  'telegram.org',
  'cdn-telegram.org',
  'telegram-cdn.org',
];

function isAllowedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
    h === '::1'
  ) {
    return false;
  }
  return ALLOWED_HOST_SUFFIXES.some((suffix) => h === suffix || h.endsWith(`.${suffix}`));
}

function fromBase64Url(token: string): string {
  if (!token) return '';
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function rewriteHlsPlaylist(playlist: string, baseUrl: URL, ckToken: string, ref: string): string {
  const wrapUrl = (target: string): string => {
    const resolved = new URL(target, baseUrl).toString();
    const qs = new URLSearchParams();
    qs.set('url', resolved);
    if (ckToken) qs.set('ck', ckToken);
    if (ref) qs.set('ref', ref);
    return `/api/okru-proxy?${qs.toString()}`;
  };

  return playlist
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
          try {
            return `URI="${wrapUrl(uri)}"`;
          } catch {
            return `URI="${uri}"`;
          }
        });
      }
      try {
        return wrapUrl(trimmed);
      } catch {
        return line;
      }
    })
    .join('\n');
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Type',
    },
  });
}

async function handleTelegramFileProxy(
  tgFileId: string,
  context: PagesContext
): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{10,220}$/.test(tgFileId)) {
    return new Response('Invalid tg_file_id', {
      status: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }

  const tokens = collectTelegramFileTokens(context.env);
  if (tokens.length === 0) {
    return new Response('Telegram bot token not configured on server', {
      status: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }

  let resolvedToken = '';
  let resolvedFilePath = '';
  let lastError = 'Telegram getFile failed';
  const apiBase = getTelegramApiBaseUrl(context.env);

  for (const tk of tokens) {
    try {
      const gfResp = await fetch(
        `${apiBase}/bot${tk}/getFile?file_id=${encodeURIComponent(tgFileId)}`
      );
      const gfJson = (await gfResp.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: { file_path?: string };
        description?: string;
      };
      if (gfJson.ok && gfJson.result?.file_path) {
        resolvedToken = tk;
        resolvedFilePath = gfJson.result.file_path;
        break;
      }
      if (gfJson.description) lastError = gfJson.description;
    } catch {
      // try next token
    }
  }

  if (!resolvedToken || !resolvedFilePath) {
    return new Response(lastError, {
      status: 404,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }

  const fileUrl = `${apiBase}/file/bot${resolvedToken}/${resolvedFilePath.replace(/^\/+/, '')}`;
  const reqHeaders: Record<string, string> = {
    'User-Agent': DESKTOP_UA,
    Accept: '*/*',
  };
  const rangeHeader = context.request.headers.get('Range');
  if (rangeHeader) reqHeaders.Range = rangeHeader;

  const upstream = await fetch(fileUrl, {
    method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: reqHeaders,
    redirect: 'follow',
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(`Telegram media stream error (${upstream.status})`, {
      status: upstream.status,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }

  const rawCt = upstream.headers.get('content-type') || 'application/octet-stream';
  const contentType = inferTelegramMediaContentType(resolvedFilePath, rawCt);

  const respHeaders = new Headers();
  respHeaders.set('Access-Control-Allow-Origin', '*');
  respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
  respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
  respHeaders.set('Content-Type', contentType);
  respHeaders.set('Cache-Control', 'private, max-age=300');
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) respHeaders.set('Content-Range', contentRange);
  const contentLength = upstream.headers.get('content-length');
  if (contentLength) respHeaders.set('Content-Length', contentLength);

  return new Response(context.request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

async function handleTelegramChannelTelescopeProxy(
  channelUser: string,
  msgId: number,
  context: PagesContext
): Promise<Response | null> {
  if (!/^[A-Za-z0-9_]{3,64}$/.test(channelUser) || !Number.isFinite(msgId) || msgId <= 0) {
    return null;
  }

  try {
    const encodedChan = encodeURIComponent(channelUser);
    const encodedMsg = encodeURIComponent(String(msgId));
    const pageCandidates = [
      `https://t.me/${encodedChan}/${encodedMsg}?embed=1`,
      `https://t.me/${encodedChan}/${encodedMsg}?embed=1&single=1`,
      `https://t.me/s/${encodedChan}/${encodedMsg}`,
    ];

    let resolvedCdnUrl = '';
    for (const pageUrl of pageCandidates) {
      const embedResp = await fetch(pageUrl, {
        headers: {
          'User-Agent': DESKTOP_UA,
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      });
      if (!embedResp.ok) continue;
      const html = await embedResp.text();

      const rawCandidates: string[] = [];
      const videoSrcRegex = /<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = videoSrcRegex.exec(html)) !== null) {
        rawCandidates.push(m[1]);
      }
      const dataVideoRegex = /data-video=["']([^"']+)["']/gi;
      while ((m = dataVideoRegex.exec(html)) !== null) {
        rawCandidates.push(m[1]);
      }
      const telescopeDirectRegex =
        /https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*telesco\.pe(?:\\\/|\/)file(?:\\\/|\/)[^"'\s<>\\]+/gi;
      while ((m = telescopeDirectRegex.exec(html)) !== null) {
        rawCandidates.push(m[0]);
      }
      const cdnDirectRegex =
        /https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*(?:cdn-telegram\.org|telegram-cdn\.org|telegram\.org)(?:\\\/|\/)[^"'\s<>\\]+\.(?:mp4|m4v|webm)[^"'\s<>\\]*/gi;
      while ((m = cdnDirectRegex.exec(html)) !== null) {
        rawCandidates.push(m[0]);
      }

      for (const raw of rawCandidates) {
        const unescaped = raw.replace(/\\\//g, '/').replace(/&amp;/g, '&').trim();
        try {
          const parsed = new URL(unescaped);
          const host = parsed.hostname.toLowerCase();
          if (
            parsed.protocol === 'https:' &&
            isAllowedMediaHost(host) &&
            /(?:^|\.)(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org|telegram\.org)$/i.test(host)
          ) {
            resolvedCdnUrl = parsed.toString();
            break;
          }
        } catch {
          // skip invalid candidate
        }
      }
      if (resolvedCdnUrl) break;
    }

    if (!resolvedCdnUrl) return null;

    const cdnHeaders: Record<string, string> = {
      'User-Agent': DESKTOP_UA,
      Accept: '*/*',
      Referer: 'https://t.me/',
    };
    const rangeHeader = context.request.headers.get('Range');
    if (rangeHeader) {
      cdnHeaders.Range = rangeHeader;
    }

    const upstream = await fetch(resolvedCdnUrl, {
      method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: cdnHeaders,
      redirect: 'follow',
    });

    if (!upstream.ok && upstream.status !== 206) {
      return null;
    }

    const rawCt = upstream.headers.get('content-type') || '';
    const ct =
      rawCt && rawCt !== 'application/octet-stream'
        ? rawCt
        : inferTelegramMediaContentType(resolvedCdnUrl, rawCt || 'video/mp4');

    const respHeaders = new Headers();
    respHeaders.set('Access-Control-Allow-Origin', '*');
    respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    respHeaders.set('Content-Type', ct === 'application/octet-stream' ? 'video/mp4' : ct);
    respHeaders.set('Cache-Control', 'private, max-age=180');
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) respHeaders.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) respHeaders.set('Content-Length', contentLength);

    return new Response(context.request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return null;
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  try {
    const reqUrl = new URL(context.request.url);
    const vcodeParam = (reqUrl.searchParams.get('vcode') || '').trim();
    if (vcodeParam) {
      if (!vcodeParam.startsWith('AFP_') || vcodeParam.length > 1024) {
        return new Response('Invalid vcode', {
          status: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
      const decodedJson = fromBase64Url(vcodeParam.slice(4));
      let payload: { f?: unknown; c?: unknown; m?: unknown; s?: unknown } | null = null;
      try {
        payload = decodedJson ? (JSON.parse(decodedJson) as { f?: unknown; c?: unknown; m?: unknown; s?: unknown }) : null;
      } catch {
        payload = null;
      }
      if (!payload || typeof payload !== 'object') {
        return new Response('Malformed vcode payload', {
          status: 400,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
      const fileId = typeof payload.f === 'string' ? payload.f.trim() : '';
      const channelUser = typeof payload.c === 'string' ? payload.c.replace(/^@/, '').trim() : '';
      const msgId = typeof payload.m === 'number' ? payload.m : Number(payload.m || 0);
      const fileSize = typeof payload.s === 'number' ? payload.s : Number(payload.s || 0);
      const hasCustomApiServer = Boolean(context.env?.TELEGRAM_BOT_API_SERVER?.trim());
      const isOver20Mb = Number.isFinite(fileSize) && fileSize > 20 * 1024 * 1024;

      if (isOver20Mb && !hasCustomApiServer && channelUser && Number.isFinite(msgId) && msgId > 0) {
        const telescopeResp = await handleTelegramChannelTelescopeProxy(channelUser, msgId, context);
        if (telescopeResp) {
          return telescopeResp;
        }
      }

      let botApiResp: Response | null = null;
      if (fileId && (!isOver20Mb || hasCustomApiServer || !(channelUser && msgId > 0))) {
        botApiResp = await handleTelegramFileProxy(fileId, context);
        if (botApiResp.ok || botApiResp.status === 206) {
          return botApiResp;
        }
      }

      if (channelUser && Number.isFinite(msgId) && msgId > 0) {
        const telescopeResp = await handleTelegramChannelTelescopeProxy(channelUser, msgId, context);
        if (telescopeResp) {
          return telescopeResp;
        }
      }

      if (isOver20Mb && !hasCustomApiServer) {
        return new Response('Telegram file exceeds 20MB Bot API limit and has no public channel stream fallback', {
          status: 413,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }

      return (
        botApiResp ||
        new Response('Vault media stream unavailable', {
          status: 404,
          headers: { 'Access-Control-Allow-Origin': '*' },
        })
      );
    }

    const tgFileId = (reqUrl.searchParams.get('tg_file_id') || '').trim();
    if (tgFileId) {
      return await handleTelegramFileProxy(tgFileId, context);
    }

    const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
    const ckToken = (reqUrl.searchParams.get('ck') || '').trim();
    const refParam = (reqUrl.searchParams.get('ref') || 'https://ok.ru/').trim();

    if (!rawTarget || rawTarget.length > 2500) {
      return new Response('Invalid url', { status: 400 });
    }

    const parsedTarget = new URL(rawTarget);
    if ((parsedTarget.protocol !== 'https:' && parsedTarget.protocol !== 'http:') || !isAllowedMediaHost(parsedTarget.hostname)) {
      return new Response('Forbidden media host', { status: 403 });
    }

    const headers: Record<string, string> = {
      'User-Agent': DESKTOP_UA,
      Accept: '*/*',
      Referer: refParam,
    };

    const rangeHeader = context.request.headers.get('Range');
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }

    const cookieHeader = fromBase64Url(ckToken);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    const upstream = await fetch(parsedTarget.toString(), {
      method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers,
      redirect: 'follow',
    });

    if (!upstream.ok && upstream.status !== 206) {
      return new Response(`Upstream error (${upstream.status})`, {
        status: upstream.status,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }

    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    const isHlsPlaylist =
      ct.toLowerCase().includes('mpegurl') || parsedTarget.pathname.toLowerCase().endsWith('.m3u8');

    const respHeaders = new Headers();
    respHeaders.set('Access-Control-Allow-Origin', '*');
    respHeaders.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    respHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

    if (isHlsPlaylist && context.request.method !== 'HEAD') {
      const text = await upstream.text();
      const rewritten = rewriteHlsPlaylist(text, parsedTarget, ckToken, refParam);
      respHeaders.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      respHeaders.set('Cache-Control', 'no-store');
      return new Response(rewritten, { status: 200, headers: respHeaders });
    }

    respHeaders.set('Content-Type', ct);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) respHeaders.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) respHeaders.set('Content-Length', contentLength);

    return new Response(context.request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return new Response('Proxy request failed', {
      status: 502,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }
}

export const onRequestHead = onRequestGet;
