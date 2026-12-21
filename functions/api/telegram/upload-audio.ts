interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_STREAM_CHAT_ID?: string;
  TELEGRAM_AUDIO_CHAT_ID?: string;
  TELEGRAM_MAIN_CHANNEL_ID?: string;
}

const SITE_BASE_URL = 'https://asiaflixprime.pages.dev';
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024;

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

const collectCandidateTokens = (bodyToken: unknown, env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
    ...extraTokens,
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const token of rawList) {
    if (token && isValidBotTokenFormat(token) && !seen.has(token)) {
      seen.add(token);
      valid.push(token);
    }
  }
  return valid;
};

const resolveAudioArchiveChatId = (requestedChatId: unknown, env: Env): string => {
  if (typeof requestedChatId === 'string' && isValidChatIdFormat(requestedChatId.trim())) {
    return requestedChatId.trim();
  }
  const envAudio = (env.TELEGRAM_AUDIO_CHAT_ID || '').trim();
  if (envAudio && isValidChatIdFormat(envAudio)) return envAudio;
  const envStream = (env.TELEGRAM_STREAM_CHAT_ID || '')
    .split(',')
    .map((s) => s.trim())
    .find((s) => isValidChatIdFormat(s) && s.toLowerCase() !== '@aisaflixprime');
  if (envStream) return envStream;
  return '-1005611533450';
};

const inferAudioMimeType = (fileName: string, fallbackType?: string): string => {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga') || lower.endsWith('.opus')) return 'audio/ogg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (fallbackType && fallbackType.startsWith('audio/')) return fallbackType;
  return 'audio/wav';
};

const extractFileIdFromTgResult = (resObj: Record<string, unknown> | undefined): { fileId: string; fileSize: number } | null => {
  if (!resObj) return null;
  const audioObj = resObj.audio as { file_id?: string; file_size?: number } | undefined;
  const docObj = resObj.document as { file_id?: string; file_size?: number } | undefined;
  const voiceObj = resObj.voice as { file_id?: string; file_size?: number } | undefined;
  if (audioObj?.file_id) return { fileId: audioObj.file_id, fileSize: Number(audioObj.file_size || 0) };
  if (docObj?.file_id) return { fileId: docObj.file_id, fileSize: Number(docObj.file_size || 0) };
  if (voiceObj?.file_id) return { fileId: voiceObj.file_id, fileSize: Number(voiceObj.file_size || 0) };
  return null;
};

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
      if (isSameOriginHost(new URL(origin).host, getAllowedHosts(request, reqUrl))) {
        headers['Access-Control-Allow-Origin'] = origin;
      }
    } catch {
      // Omit CORS header on malformed origin
    }
  }
  return headers;
}

export const onRequestOptions = async (context: { request: Request }) => {
  const reqUrl = new URL(context.request.url);
  return new Response(null, {
    status: 204,
    headers: buildSameOriginCorsHeaders(context.request, reqUrl, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }),
  });
};

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const reqUrl = new URL(context.request.url);
  const corsHeaders = buildSameOriginCorsHeaders(context.request, reqUrl);
  const originHeader = (context.request.headers.get('origin') || '').trim();
  if (originHeader && originHeader !== 'null') {
    try {
      if (!isSameOriginHost(new URL(originHeader).host, getAllowedHosts(context.request, reqUrl))) {
        return Response.json({ ok: false, error: 'Cross-origin request blocked' }, { status: 403, headers: corsHeaders });
      }
    } catch {
      return Response.json({ ok: false, error: 'Invalid origin' }, { status: 403, headers: corsHeaders });
    }
  }
  try {
    const contentType = (context.request.headers.get('content-type') || '').toLowerCase();
    let audioBytes: Uint8Array | null = null;
    let fileName = 'dubbed-audio.wav';
    let title = 'AsiaFlix Prime Dubbed Track';
    let performer = 'AsiaFlix Prime Studio';
    let epNum = 1;
    let requestedChatId: unknown = '';
    let requestedBotToken: unknown = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await context.request.formData();
      const fileEntry = formData.get('file') || formData.get('audio');
      if (fileEntry && typeof fileEntry !== 'string') {
        const ab = await fileEntry.arrayBuffer();
        if (ab.byteLength > MAX_UPLOAD_BYTES) {
          return Response.json({ ok: false, error: 'Audio file exceeds 45 MB limit.' }, { status: 413 });
        }
        audioBytes = new Uint8Array(ab);
        fileName = fileEntry.name || fileName;
      }
      title = String(formData.get('title') || title).trim();
      performer = String(formData.get('performer') || performer).trim();
      epNum = Math.max(1, parseInt(String(formData.get('epNum') || '1'), 10) || 1);
      requestedChatId = formData.get('chatId') || '';
      requestedBotToken = formData.get('botToken') || '';
    } else if (contentType.startsWith('audio/') || contentType.includes('application/octet-stream')) {
      const reqUrl = new URL(context.request.url);
      const ab = await context.request.arrayBuffer();
      if (ab.byteLength > MAX_UPLOAD_BYTES) {
        return Response.json({ ok: false, error: 'Audio file exceeds 45 MB limit.' }, { status: 413 });
      }
      audioBytes = new Uint8Array(ab);
      fileName = reqUrl.searchParams.get('fileName') || fileName;
      title = reqUrl.searchParams.get('title') || title;
      performer = reqUrl.searchParams.get('performer') || performer;
      epNum = Math.max(1, parseInt(reqUrl.searchParams.get('epNum') || '1', 10) || 1);
      requestedChatId = reqUrl.searchParams.get('chatId') || '';
    } else {
      const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
      const rawB64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (rawB64) {
        const b64Part = rawB64.includes(',') ? rawB64.split(',')[1] || '' : rawB64;
        const rawStr = atob(b64Part);
        if (rawStr.length > MAX_UPLOAD_BYTES) {
          return Response.json({ ok: false, error: 'Audio file exceeds 45 MB limit.' }, { status: 413 });
        }
        audioBytes = new Uint8Array(rawStr.length);
        for (let i = 0; i < rawStr.length; i++) audioBytes[i] = rawStr.charCodeAt(i);
      }
      if (typeof body.fileName === 'string' && body.fileName.trim()) fileName = body.fileName.trim();
      if (typeof body.title === 'string' && body.title.trim()) title = body.title.trim();
      if (typeof body.performer === 'string' && body.performer.trim()) performer = body.performer.trim();
      if (typeof body.epNum === 'number' || typeof body.epNum === 'string') {
        epNum = Math.max(1, parseInt(String(body.epNum), 10) || 1);
      }
      requestedChatId = body.chatId;
      requestedBotToken = body.botToken;
    }

    if (!audioBytes || audioBytes.byteLength === 0) {
      return Response.json({ ok: false, error: 'Missing audio payload.' }, { status: 400 });
    }

    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || `episode-AD${epNum}.wav`;
    const tokens = collectCandidateTokens(requestedBotToken, context.env);
    if (tokens.length === 0) {
      return Response.json(
        {
          ok: false,
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in environment variables.',
        },
        { status: 500 }
      );
    }

    const chatId = resolveAudioArchiveChatId(requestedChatId, context.env);
    const mimeType = inferAudioMimeType(safeFileName);
    const caption = `🎙️ ${title} — Ep ${epNum} Dubbed Track (${(audioBytes.byteLength / (1024 * 1024)).toFixed(2)} MB)`;
    let lastError = 'Telegram upload failed.';

    for (const token of tokens) {
      for (const method of ['sendAudio', 'sendDocument'] as const) {
        try {
          const tgForm = new FormData();
          tgForm.append('chat_id', chatId);
          tgForm.append(
            method === 'sendAudio' ? 'audio' : 'document',
            new Blob([Uint8Array.from(audioBytes)], { type: mimeType }),
            safeFileName
          );
          if (method === 'sendAudio') {
            tgForm.append('title', title.slice(0, 120));
            tgForm.append('performer', performer.slice(0, 80));
          }
          tgForm.append('caption', caption.slice(0, 1024));
          tgForm.append('disable_notification', 'true');

          const resp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
            method: 'POST',
            body: tgForm,
          });
          const json = (await resp.json().catch(() => ({}))) as {
            ok?: boolean;
            result?: Record<string, unknown>;
            description?: string;
          };
          if (json.ok && json.result) {
            const meta = extractFileIdFromTgResult(json.result);
            if (meta?.fileId) {
              const finalSize = meta.fileSize || audioBytes.byteLength;
              const streamUrl = `${SITE_BASE_URL}/api/okru-proxy?tg_file_id=${encodeURIComponent(meta.fileId)}`;
              return Response.json(
                {
                  ok: true,
                  fileId: meta.fileId,
                  fileSize: finalSize,
                  sizeMb: Number((finalSize / (1024 * 1024)).toFixed(2)),
                  exceedsGetFile20Mb: finalSize > 20 * 1024 * 1024,
                  streamUrl,
                  chatId,
                },
                { headers: corsHeaders }
              );
            }
          }
          if (json.description) lastError = json.description;
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Network error uploading audio to Telegram.';
        }
      }
    }

    return Response.json({ ok: false, error: lastError }, { status: 502, headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Telegram audio upload failed.' },
      { status: 500, headers: corsHeaders }
    );
  }
};
