interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_SUPPORT_CHAT_ID?: string;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);

const collectWebhookTokens = (env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
    ...extraTokens,
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const tk of rawList) {
    if (tk && isValidBotTokenFormat(tk) && !seen.has(tk)) {
      seen.add(tk);
      valid.push(tk);
    }
  }
  return valid;
};

async function sendTelegramText(
  tokens: string[],
  chatId: string | number,
  text: string,
  replyToMessageId?: number
): Promise<boolean> {
  for (const token of tokens) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: text.slice(0, 4000),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean };
      if (json.ok) return true;
    } catch {
      // try next token
    }
  }
  return false;
}

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const MEDIA_EXT_REGEX = /\.(mp4|mkv|webm|mov|m4v|mp3|m4a|wav|aac|ogg|opus|flac)$/i;
const SAFE_BOT_ORIGIN = 'https://asiaflixprime.pages.dev';

interface ExtractedTelegramMedia {
  kind: 'Video' | 'Audio' | 'Voice' | 'Document';
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

function extractTelegramMediaFromMessage(msg: Record<string, unknown>): ExtractedTelegramMedia | null {
  const video = msg.video as Record<string, unknown> | undefined;
  if (video && typeof video.file_id === 'string' && video.file_id.trim()) {
    return {
      kind: 'Video',
      fileId: video.file_id.trim(),
      fileName: typeof video.file_name === 'string' && video.file_name.trim() ? video.file_name.trim() : 'telegram-video.mp4',
      mimeType: typeof video.mime_type === 'string' ? video.mime_type : 'video/mp4',
      fileSize: typeof video.file_size === 'number' ? video.file_size : 0,
    };
  }

  const audio = msg.audio as Record<string, unknown> | undefined;
  if (audio && typeof audio.file_id === 'string' && audio.file_id.trim()) {
    return {
      kind: 'Audio',
      fileId: audio.file_id.trim(),
      fileName: typeof audio.file_name === 'string' && audio.file_name.trim() ? audio.file_name.trim() : 'telegram-audio.mp3',
      mimeType: typeof audio.mime_type === 'string' ? audio.mime_type : 'audio/mpeg',
      fileSize: typeof audio.file_size === 'number' ? audio.file_size : 0,
    };
  }

  const voice = msg.voice as Record<string, unknown> | undefined;
  if (voice && typeof voice.file_id === 'string' && voice.file_id.trim()) {
    return {
      kind: 'Voice',
      fileId: voice.file_id.trim(),
      fileName: 'voice-dub.ogg',
      mimeType: typeof voice.mime_type === 'string' ? voice.mime_type : 'audio/ogg',
      fileSize: typeof voice.file_size === 'number' ? voice.file_size : 0,
    };
  }

  const doc = msg.document as Record<string, unknown> | undefined;
  if (doc && typeof doc.file_id === 'string' && doc.file_id.trim()) {
    const fileName = typeof doc.file_name === 'string' ? doc.file_name.trim() : '';
    const mimeType = typeof doc.mime_type === 'string' ? doc.mime_type.toLowerCase() : '';
    if (mimeType.startsWith('video/') || mimeType.startsWith('audio/') || MEDIA_EXT_REGEX.test(fileName)) {
      return {
        kind: 'Document',
        fileId: doc.file_id.trim(),
        fileName: fileName || (mimeType.startsWith('audio/') ? 'telegram-audio.mp3' : 'telegram-video.mp4'),
        mimeType: mimeType || 'application/octet-stream',
        fileSize: typeof doc.file_size === 'number' ? doc.file_size : 0,
      };
    }
  }

  return null;
}

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Unknown size';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const update = ((await context.request.json().catch(() => ({}))) || {}) as Record<string, unknown>;
  const msg = (update.message || update.edited_message) as Record<string, unknown> | undefined;

  if (
    !msg ||
    msg.new_chat_members ||
    msg.left_chat_member ||
    msg.group_chat_created ||
    msg.supergroup_chat_created ||
    msg.channel_chat_created ||
    msg.pinned_message
  ) {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  const chatObj = (msg.chat || {}) as Record<string, unknown>;
  const chatType = typeof chatObj.type === 'string' ? chatObj.type : '';
  const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
  const supportGroupId = (context.env.TELEGRAM_SUPPORT_CHAT_ID || '-1004303101631').trim();
  const tokens = collectWebhookTokens(context.env);
  const msgText = typeof msg.text === 'string' ? msg.text.trim() : '';

  // Admin reply inside Support Group (-1004303101631) -> forward back to requester User ID
  if (chatIdStr === supportGroupId) {
    const replied = msg.reply_to_message as Record<string, unknown> | undefined;
    const repliedText =
      (typeof replied?.text === 'string' ? replied.text : '') ||
      (typeof replied?.caption === 'string' ? replied.caption : '');
    const userIdMatch = repliedText.match(/User ID:\s*(\d{5,20})/i);
    if (userIdMatch && msgText && tokens.length > 0) {
      const targetUserId = userIdMatch[1];
      const delivered = await sendTelegramText(
        tokens,
        targetUserId,
        `💬 <b>AsiaFlix Prime Support Reply:</b>\n\n${escapeHtml(msgText)}`
      );
      return Response.json({ ok: true, forwardedReply: delivered }, { status: 200 });
    }
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  // Strictly ignore non-private group/channel chatter
  if (chatType !== 'private') {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  const fromObj = (msg.from || {}) as Record<string, unknown>;
  const fromId = fromObj.id !== undefined ? String(fromObj.id) : '';
  const fromName = [fromObj.first_name, fromObj.last_name]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' ') || 'Viewer';
  const username = typeof fromObj.username === 'string' && fromObj.username ? `@${fromObj.username}` : '';

  // Handle forwarded or uploaded Video / Audio / Voice / Media Document in Private Chat
  const extractedMedia = extractTelegramMediaFromMessage(msg);
  if (extractedMedia && tokens.length > 0 && fromId) {
    const reqOrigin = (() => {
      try {
        const u = new URL(context.request.url);
        if (u.hostname && !/localhost|127\.0\.0\.1/i.test(u.hostname)) {
          return SAFE_BOT_ORIGIN;
        }
        return SAFE_BOT_ORIGIN;
      } catch {
        return SAFE_BOT_ORIGIN;
      }
    })();
    const proxyStreamUrl = `${reqOrigin}/api/okru-proxy?tg_file_id=${encodeURIComponent(extractedMedia.fileId)}`;
    const sizeLimitWarning =
      extractedMedia.fileSize > 20 * 1024 * 1024
        ? `\n\n⚠️ <b>20MB Telegram Bot API Notice:</b> File size is <b>${escapeHtml(formatBytesMb(extractedMedia.fileSize))}</b>. Standard Telegram Bot API <code>getFile</code> supports files up to 20 MB; larger files may require compressing audio/video or hosting on Archive/Catbox/HuggingFace.`
        : '';

    const replyHtml = [
      `🎬 <b>AsiaFlix Prime Stream Link Ready (${escapeHtml(extractedMedia.kind)})</b>`,
      `📁 <b>File:</b> ${escapeHtml(extractedMedia.fileName)} (${escapeHtml(formatBytesMb(extractedMedia.fileSize))})`,
      '',
      `<b>Copy &amp; Paste into Google Sheet:</b>`,
      `<code>Ep 1 = ${escapeHtml(proxyStreamUrl)}</code>`,
      '',
      `<b>For AsiaFlix Voice-Only Dub (preserves BGM):</b>`,
      `<code>AD1 = ${escapeHtml(proxyStreamUrl)}</code>`,
      '',
      `<b>For Full Fan Dub Audio (replaces video audio):</b>`,
      `<code>FD1 = ${escapeHtml(proxyStreamUrl)}</code>${sizeLimitWarning}`,
    ].join('\n');

    await sendTelegramText(
      tokens,
      fromId,
      replyHtml,
      typeof msg.message_id === 'number' ? msg.message_id : undefined
    );
    return Response.json({ ok: true, mediaLinkGenerated: true }, { status: 200 });
  }

  const isEmptyOrSpam =
    !msgText ||
    /^request\s*:\s*["'""']*\s*$/i.test(msgText) ||
    /^request\s*sent!?$/i.test(msgText);

  if (isEmptyOrSpam) {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  if (/^\/start(\s|$)/i.test(msgText)) {
    if (tokens.length > 0 && fromId) {
      await sendTelegramText(
        tokens,
        fromId,
        `🎬 <b>Welcome to AsiaFlix Prime Support!</b>\n\nSend the name of any Asian Drama, Movie, Episode, or Support question below — or forward any audio/video file to instantly generate a direct stream link (<code>Ep 1</code> / <code>AD1</code> / <code>FD1</code>).`
      );
    }
    return Response.json({ ok: true, started: true }, { status: 200 });
  }

  if (tokens.length > 0 && fromId) {
    const forwardBody = [
      `📩 <b>New Viewer Message / Drama Request</b>`,
      `👤 <b>From:</b> ${escapeHtml(fromName)} ${username ? `(${escapeHtml(username)})` : ''}`,
      `🆔 <b>User ID:</b> <code>${escapeHtml(fromId)}</code>`,
      '',
      `💬 ${escapeHtml(msgText)}`,
    ].join('\n');

    await sendTelegramText(tokens, supportGroupId, forwardBody);
    await sendTelegramText(
      tokens,
      fromId,
      `✅ Received! Your request has been sent to the AsiaFlix Prime team.`,
      typeof msg.message_id === 'number' ? msg.message_id : undefined
    );
  }

  return Response.json({ ok: true, received: true }, { status: 200 });
};
