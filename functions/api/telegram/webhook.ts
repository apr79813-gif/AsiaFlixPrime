import {
  ServerDeviceType,
  evaluateDeviceSlotBinding,
  normalizeSlotState,
} from '../_deviceAuth';

interface Env {
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_SUPPORT_CHAT_ID?: string;
  TELEGRAM_PUBLIC_VAULT_CHANNEL?: string;
  TELEGRAM_VAULT_CHANNEL_ID?: string;
  TELEGRAM_CHANNEL_ID?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

const DEFAULT_SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
const TG_GATE_CONFIG_HEADING = '__TG_GATE_CONFIG__';
const TG_VERIFY_SESSIONS_HEADING = '__TG_VERIFY_SESSIONS__';
const TG_VERIFIED_MEMBERS_HEADING = '__TG_VERIFIED_MEMBERS__';
const VIOLATION_ALERTS_HEADING = '__VIOLATION_ALERTS_LOG__';
const VALID_MEMBER_STATUSES = new Set(['member', 'administrator', 'creator']);

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);

const collectWebhookTokens = (env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_ASSISTANT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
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

function getSupabaseRestConfig(env: Env): { url: string; key: string } | null {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

async function readSupabaseInternalJson<T>(env: Env, heading: string): Promise<{ rowId: string | null; value: T | null }> {
  const cfg = getSupabaseRestConfig(env);
  if (!cfg) return { rowId: null, value: null };
  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/release_notifications?heading=eq.${encodeURIComponent(heading)}&select=id,message&order=created_at.desc&limit=1`,
      { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } }
    );
    if (!resp.ok) return { rowId: null, value: null };
    const rows = (await resp.json()) as Array<{ id?: string; message?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return { rowId: null, value: null };
    return {
      rowId: rows[0].id ? String(rows[0].id) : null,
      value: rows[0].message ? (JSON.parse(rows[0].message) as T) : null,
    };
  } catch {
    return { rowId: null, value: null };
  }
}

async function writeSupabaseInternalJson<T>(env: Env, heading: string, rowId: string | null, value: T): Promise<void> {
  const cfg = getSupabaseRestConfig(env);
  if (!cfg) return;
  const payload = JSON.stringify(value);
  try {
    if (rowId) {
      const resp = await fetch(`${cfg.url}/rest/v1/release_notifications?id=eq.${encodeURIComponent(rowId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ message: payload, is_published: false }),
      });
      if (resp.ok) return;
    }
    await fetch(`${cfg.url}/rest/v1/release_notifications`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ heading, message: payload, is_published: false }),
    });
  } catch {
    // ignore background persistence failure
  }
}

async function logTgSpoofViolation(env: Env, title: string, details: string, deviceInstallId: string, tgUserId: string, tgName: string): Promise<void> {
  const { rowId, value } = await readSupabaseInternalJson<Array<Record<string, unknown>>>(env, VIOLATION_ALERTS_HEADING);
  const list = Array.isArray(value) ? value : [];
  const entry = {
    id: `tgs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    user_id: `tg_${tgUserId}`,
    device_install_id: deviceInstallId || 'unknown',
    activity_type: 'violation_tg_spoof',
    severity: 'high',
    user_name: tgName,
    title,
    episode_label: 'Channel Gate',
    details,
    created_at: new Date().toISOString(),
  };
  await writeSupabaseInternalJson(env, VIOLATION_ALERTS_HEADING, rowId, [entry, ...list].slice(0, 250));
}

async function verifyTelegramMembership(
  tokens: string[],
  channelId: string,
  telegramUserId: string
): Promise<{ checked: boolean; isMember: boolean; status: string; errorCode?: string }> {
  const cleanChannel = (channelId || '').trim();
  const normalizedChannel = /^-?\d+$/.test(cleanChannel)
    ? cleanChannel
    : cleanChannel.startsWith('@')
      ? cleanChannel
      : `@${cleanChannel.replace(/^@+/, '')}`;
  const cleanTgId = (telegramUserId || '').trim();
  if (!tokens.length || !normalizedChannel || !/^\d{5,20}$/.test(cleanTgId)) {
    return { checked: false, isMember: false, status: 'unavailable', errorCode: 'BOT_CONFIG_ERROR' };
  }
  for (const token of tokens) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const resp = await fetch(
          `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(normalizedChannel)}&user_id=${encodeURIComponent(cleanTgId)}`,
          { signal: controller.signal }
        );
        const json = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error_code?: number;
          description?: string;
          result?: { status?: string };
        };
        if (json.ok && json.result && typeof json.result.status === 'string') {
          const st = json.result.status.toLowerCase();
          return { checked: true, isMember: VALID_MEMBER_STATUSES.has(st), status: st };
        }
        const desc = (json.description || '').toLowerCase();
        if (json.error_code === 400 && desc.includes('user not found')) {
          return { checked: true, isMember: false, status: 'left' };
        }
        if (json.error_code === 401 || json.error_code === 403 || desc.includes('chat not found')) {
          break;
        }
      } catch {
        if (attempt === 0) continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return { checked: false, isMember: false, status: 'check_failed', errorCode: 'TELEGRAM_API_UNAVAILABLE' };
}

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

const toBase64Url = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const extractEpisodeNumberFromMediaText = (text: string): number => {
  const s = (text || '').trim();
  if (!s) return 1;
  const seMatch = s.match(/S\d{1,2}\s*E(\d{1,3})/i);
  if (seMatch) {
    const n = parseInt(seMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  const epMatch = s.match(/\bEp(?:isode)?[-_.\s#]*(\d{1,3})\b/i);
  if (epMatch) {
    const n = parseInt(epMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  const eMatch = s.match(/(?:^|[^a-zA-Z])E(\d{1,3})(?:[^0-9]|$)/i);
  if (eMatch) {
    const n = parseInt(eMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  return 1;
};

const computeVaultCode = (
  fileId: string,
  fileName: string,
  kind: ExtractedTelegramMedia['kind'],
  mimeType: string,
  epNum: number
): string => {
  const seed = `${fileId}|${fileName}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const prefix = kind === 'Audio' || kind === 'Voice' || mimeType.startsWith('audio/') ? 'A' : 'V';
  const numTag = String((hash % 900) + 100);
  const letterTag = String.fromCharCode(65 + ((hash >>> 10) % 26));
  const epStr = String(Math.max(1, epNum)).padStart(2, '0');
  return `AFP-${prefix}${numTag}${letterTag}-E${epStr}`;
};

async function sendMaskedTelegramCopy(
  tokens: string[],
  chatId: string | number,
  media: ExtractedTelegramMedia,
  vaultCode: string
): Promise<number | undefined> {
  const caption = `🔒 Vault Code: ${vaultCode}`;
  let method = 'sendDocument';
  const payloadBase: Record<string, unknown> = {
    chat_id: chatId,
    caption,
    disable_notification: true,
  };

  if (media.kind === 'Video') {
    method = 'sendVideo';
    payloadBase.video = media.fileId;
    payloadBase.supports_streaming = true;
  } else if (media.kind === 'Audio') {
    method = 'sendAudio';
    payloadBase.audio = media.fileId;
    payloadBase.title = vaultCode;
    payloadBase.performer = 'AsiaFlix Vault';
  } else if (media.kind === 'Voice') {
    method = 'sendVoice';
    payloadBase.voice = media.fileId;
  } else {
    method = 'sendDocument';
    payloadBase.document = media.fileId;
  }

  for (const token of tokens) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBase),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: { message_id?: number };
      };
      if (json.ok) {
        return typeof json.result?.message_id === 'number' ? json.result.message_id : undefined;
      }
    } catch {
      // try next token
    }
  }
  return undefined;
}

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const update = ((await context.request.json().catch(() => ({}))) || {}) as Record<string, unknown>;

    // Strictly ignore channel posts, membership updates, and non-message events (NEVER reply inside channels)
    if (
      update.channel_post ||
      update.edited_channel_post ||
      update.my_chat_member ||
      update.chat_member ||
      update.chat_join_request ||
      update.callback_query ||
      update.inline_query
    ) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const msg = (update.message || update.edited_message) as Record<string, unknown> | undefined;

    if (
      !msg ||
      msg.new_chat_members ||
      msg.left_chat_member ||
      msg.group_chat_created ||
      msg.supergroup_chat_created ||
      msg.channel_chat_created ||
      msg.pinned_message ||
      msg.migrate_to_chat_id ||
      msg.migrate_from_chat_id ||
      msg.message_auto_delete_timer_changed ||
      msg.video_chat_started ||
      msg.video_chat_ended ||
      msg.video_chat_participants_invited
    ) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const fromObj = (msg.from || {}) as Record<string, unknown>;
    const rawMsgCaption = typeof msg.caption === 'string' ? msg.caption.trim() : '';
    const msgText = typeof msg.text === 'string' ? msg.text.trim() : '';

    // Prevent recursive self-echoes on bot replies or masked Vault copies
    if (
      fromObj.is_bot === true ||
      rawMsgCaption.startsWith('🔒 Vault Code:') ||
      msgText.startsWith('🔒 Vault Code:')
    ) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const chatObj = (msg.chat || {}) as Record<string, unknown>;
    const chatType = typeof chatObj.type === 'string' ? chatObj.type : '';
    const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
    const supportGroupId = (context.env.TELEGRAM_SUPPORT_CHAT_ID || '-1004303101631').trim();

    // Strictly ignore all non-private chats unless it's the dedicated Support Group
    if (chatType !== 'private' && chatIdStr !== supportGroupId) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const tokens = collectWebhookTokens(context.env);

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

    // Double-check private DM only for Vault Code generator and viewer support messages
    if (chatType !== 'private') {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const extractedMedia = extractTelegramMediaFromMessage(msg);
    const fromId = fromObj.id !== undefined ? String(fromObj.id) : '';
    const replyChatId = fromId || chatIdStr;
    const fromName =
      [fromObj.first_name, fromObj.last_name]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' ') || 'Viewer';
    const username = typeof fromObj.username === 'string' && fromObj.username ? `@${fromObj.username}` : '';

    // Handle forwarded or uploaded Video / Audio / Voice / Media Document with Secret Code-Word Vault Masking (Private DM ONLY)
    if (extractedMedia && tokens.length > 0 && replyChatId) {
      const reqOrigin = SAFE_BOT_ORIGIN;

      const epNum = extractEpisodeNumberFromMediaText(`${extractedMedia.fileName} ${rawMsgCaption}`);
      const vaultCode = computeVaultCode(
        extractedMedia.fileId,
        extractedMedia.fileName,
        extractedMedia.kind,
        extractedMedia.mimeType,
        epNum
      );

      const fwdOrigin = (msg.forward_origin || {}) as Record<string, unknown>;
      const fwdOriginChat = (fwdOrigin.chat || {}) as Record<string, unknown>;
      const fwdOriginSenderChat = (fwdOrigin.sender_chat || {}) as Record<string, unknown>;
      const fwdLegacyChat = (msg.forward_from_chat || {}) as Record<string, unknown>;
      const rawChannelUser =
        (typeof fwdOriginChat.username === 'string' && fwdOriginChat.username.trim()) ||
        (typeof fwdOriginSenderChat.username === 'string' && fwdOriginSenderChat.username.trim()) ||
        (typeof fwdLegacyChat.username === 'string' && fwdLegacyChat.username.trim()) ||
        '';
      let cleanChannelUser = rawChannelUser.replace(/^@/, '').trim();
      let rawChannelMsgId =
        (typeof fwdOrigin.message_id === 'number' && fwdOrigin.message_id) ||
        (typeof msg.forward_from_message_id === 'number' && msg.forward_from_message_id) ||
        0;

      // Optional server-configured public vault channel auto-mirror for >20MB private uploads
      if (
        extractedMedia.fileSize > 20 * 1024 * 1024 &&
        (!/^[A-Za-z0-9_]{3,64}$/.test(cleanChannelUser) || rawChannelMsgId <= 0)
      ) {
        const rawVaultTarget = (
          context.env.TELEGRAM_PUBLIC_VAULT_CHANNEL ||
          context.env.TELEGRAM_VAULT_CHANNEL_ID ||
          ''
        ).trim();
        const publicVaultTarget = rawVaultTarget.replace(/^@/, '').trim();
        if (/^[A-Za-z0-9_]{3,64}$/.test(publicVaultTarget)) {
          const publicMirrorMsgId = await sendMaskedTelegramCopy(
            tokens,
            `@${publicVaultTarget}`,
            extractedMedia,
            vaultCode
          );
          if (publicMirrorMsgId && publicMirrorMsgId > 0) {
            cleanChannelUser = publicVaultTarget;
            rawChannelMsgId = publicMirrorMsgId;
          }
        } else if (/^-100\d{6,}$/.test(publicVaultTarget)) {
          await sendMaskedTelegramCopy(
            tokens,
            publicVaultTarget,
            extractedMedia,
            vaultCode
          );
        }
      }

      const vaultPayload: Record<string, string | number> = { f: extractedMedia.fileId };
      const hasPublicChannelFallback =
        /^[A-Za-z0-9_]{3,64}$/.test(cleanChannelUser) && rawChannelMsgId > 0;
      if (hasPublicChannelFallback) {
        vaultPayload.c = cleanChannelUser;
        vaultPayload.m = rawChannelMsgId;
      }
      if (extractedMedia.fileSize > 0) {
        vaultPayload.s = extractedMedia.fileSize;
      }

      const vcode = `AFP_${toBase64Url(JSON.stringify(vaultPayload))}`;
      const vaultStreamUrl = `${reqOrigin}/?vcode=${encodeURIComponent(vcode)}`;

      // Re-send masked clean Vault copy in private chat (never leak original filename or series name)
      const maskedCopyMsgId = await sendMaskedTelegramCopy(tokens, replyChatId, extractedMedia, vaultCode);

      const sizeNotice =
        extractedMedia.fileSize > 20 * 1024 * 1024
          ? hasPublicChannelFallback
            ? `\n\n✅ <b>1GB+ / &gt;20MB Public Channel Telescope &amp; Embed Fallback Active</b> (${escapeHtml(
                formatBytesMb(extractedMedia.fileSize)
              )}) — Full app playback enabled.`
            : `\n\n⚠️ <b>20MB Bot API Notice:</b> File is <b>${escapeHtml(
                formatBytesMb(extractedMedia.fileSize)
              )}</b> from a private chat. Forward from any public channel (or set <code>TELEGRAM_PUBLIC_VAULT_CHANNEL</code>) to unlock 1GB+ Telescope streaming inside the app.`
          : '';

      const replyHtml = [
        `🔒 <b>AsiaFlix Vault Code:</b> <code>${escapeHtml(vaultCode)}</code>`,
        `🎞 <b>Type:</b> ${escapeHtml(extractedMedia.kind)} • ${escapeHtml(formatBytesMb(extractedMedia.fileSize))} • Ep ${epNum}`,
        '',
        `<b>Copy &amp; Paste into Google Sheet:</b>`,
        `<code>Ep ${epNum} = ${escapeHtml(vaultStreamUrl)}</code>`,
        `<code>HD${epNum} = ${escapeHtml(vaultStreamUrl)}</code>`,
        `<code>FD${epNum} = ${escapeHtml(vaultStreamUrl)}</code>`,
        `<code>AD${epNum} = ${escapeHtml(vaultStreamUrl)}</code>${sizeNotice}`,
      ].join('\n');

      await sendTelegramText(
        tokens,
        replyChatId,
        replyHtml,
        maskedCopyMsgId || (typeof msg.message_id === 'number' ? msg.message_id : undefined)
      );
      return Response.json({ ok: true, mediaLinkGenerated: true, vaultCode }, { status: 200 });
    }

    const isEmptyOrSpam =
      !msgText ||
      /^request\s*:\s*["'""']*\s*$/i.test(msgText) ||
      /^request\s*sent!?$/i.test(msgText);

    if (isEmptyOrSpam) {
      return Response.json({ ok: true, ignored: true }, { status: 200 });
    }

    const verifyStartMatch = msgText.match(/^\/start(?:@[A-Za-z0-9_]+)?\s+verify_([A-Za-z0-9]{4,16})/i);
    if (verifyStartMatch && fromId) {
      const code = verifyStartMatch[1].toUpperCase();
      const { value: gateCfg } = await readSupabaseInternalJson<{ channelId?: string; channelInviteUrl?: string }>(
        context.env,
        TG_GATE_CONFIG_HEADING
      );
      const channelId = (context.env.TELEGRAM_CHANNEL_ID || gateCfg?.channelId || '@asiaflixprimeofficial').trim();
      const inviteUrl = (gateCfg?.channelInviteUrl || 'https://t.me/asiaflixprimeofficial').trim();
      const { rowId: sessRowId, value: sessionsRaw } = await readSupabaseInternalJson<Record<string, Record<string, unknown>>>(
        context.env,
        TG_VERIFY_SESSIONS_HEADING
      );
      const sessions = sessionsRaw && typeof sessionsRaw === 'object' ? { ...sessionsRaw } : {};
      const session = sessions[code];

      if (!session || (typeof session.expiresAt === 'number' && Date.now() > session.expiresAt)) {
        if (tokens.length > 0) {
          await sendTelegramText(
            tokens,
            fromId,
            `⚠️ <b>Verification Code Expired</b>\n\nPlease return to the app and tap <b>Verify Membership</b> again to get a fresh link.`
          );
        }
        return Response.json({ ok: true, verifyExpired: true }, { status: 200 });
      }

      const deviceInstallId = typeof session.deviceInstallId === 'string' ? session.deviceInstallId.trim() : '';
      const deviceType: ServerDeviceType = session.deviceType === 'desktop' ? 'desktop' : 'mobile';
      const memberCheck = await verifyTelegramMembership(tokens, channelId, fromId);
      const now = Date.now();

      if (!memberCheck.checked) {
        if (tokens.length > 0) {
          await sendTelegramText(
            tokens,
            fromId,
            `⏳ We could not confirm your channel status right now. Please make sure you joined the official channel and try again in a moment.`
          );
        }
        return Response.json({ ok: true, verifyCheckFailed: true, errorCode: memberCheck.errorCode }, { status: 200 });
      }

      if (!memberCheck.isMember) {
        session.status = 'not_subscribed';
        session.errorCode = 'NOT_JOINED_CHANNEL';
        session.errorMessage = 'You have not joined the official Telegram channel yet. Join first, then tap Verify Again.';
        session.telegramUserId = fromId;
        session.telegramUsername = username.replace(/^@/, '');
        session.telegramName = fromName;
        session.updatedAt = now;
        sessions[code] = session;
        await writeSupabaseInternalJson(context.env, TG_VERIFY_SESSIONS_HEADING, sessRowId, sessions);
        if (tokens.length > 0) {
          await sendTelegramText(
            tokens,
            fromId,
            `🔒 <b>Channel Membership Required</b>\n\nYou have not joined the official channel yet.\n\n1. Join: ${escapeHtml(inviteUrl)}\n2. Then tap <code>/start verify_${escapeHtml(code)}</code> again to unlock the app.`
          );
        }
        return Response.json({ ok: true, notSubscribed: true, code: 'NOT_JOINED_CHANNEL' }, { status: 200 });
      }

      const { rowId: memRowId, value: membersRaw } = await readSupabaseInternalJson<Record<string, Record<string, unknown>>>(
        context.env,
        TG_VERIFIED_MEMBERS_HEADING
      );
      const members = membersRaw && typeof membersRaw === 'object' ? { ...membersRaw } : {};
      const existingMember = members[fromId];

      if (existingMember?.revoked === true || existingMember?.status === 'revoked') {
        session.status = 'revoked';
        session.telegramUserId = fromId;
        session.updatedAt = now;
        sessions[code] = session;
        await writeSupabaseInternalJson(context.env, TG_VERIFY_SESSIONS_HEADING, sessRowId, sessions);
        if (tokens.length > 0) {
          await sendTelegramText(
            tokens,
            fromId,
            `🚫 <b>Verification Revoked</b>\n\nAccess for this Telegram account has been revoked by the administrator.`
          );
        }
        return Response.json({ ok: true, revoked: true }, { status: 200 });
      }

      // Strict 2-device limit: max 1 Mobile Phone + 1 Windows/Mac Desktop (never overwrite the other slot)
      const slotEval = evaluateDeviceSlotBinding(
        existingMember as { boundMobileDeviceId?: string | null; boundDesktopDeviceId?: string | null; deviceInstallId?: string } | undefined,
        deviceInstallId,
        deviceType
      );
      if (!slotEval.ok) {
        session.status = 'device_locked';
        session.errorCode = slotEval.code;
        session.errorMessage = slotEval.message;
        session.telegramUserId = fromId;
        session.telegramUsername = username.replace(/^@/, '');
        session.telegramName = fromName;
        session.updatedAt = now;
        sessions[code] = session;
        await writeSupabaseInternalJson(context.env, TG_VERIFY_SESSIONS_HEADING, sessRowId, sessions);
        await logTgSpoofViolation(
          context.env,
          `Telegram ${deviceType === 'mobile' ? 'Phone' : 'Desktop'} Limit Reached: ${fromName}`,
          `Telegram ID ${fromId} attempted verification on second ${deviceType} device ${deviceInstallId} (${slotEval.code}).`,
          deviceInstallId,
          fromId,
          fromName
        );
        if (tokens.length > 0) {
          await sendTelegramText(
            tokens,
            fromId,
            `⚠️ <b>Device Limit Reached</b>\n\n${escapeHtml(slotEval.message)}\n\nPlease ask the admin to reset your bound ${deviceType === 'mobile' ? 'Phone' : 'Desktop'} slot if you changed devices.`
          );
        }
        return Response.json({ ok: true, deviceLocked: true, code: slotEval.code }, { status: 200 });
      }

      members[fromId] = {
        telegramUserId: fromId,
        telegramUsername: username.replace(/^@/, '') || undefined,
        telegramName: fromName,
        deviceInstallId: slotEval.boundMobileDeviceId || slotEval.boundDesktopDeviceId || deviceInstallId,
        boundMobileDeviceId: slotEval.boundMobileDeviceId,
        boundDesktopDeviceId: slotEval.boundDesktopDeviceId,
        email: typeof session.email === 'string' ? session.email : (typeof existingMember?.email === 'string' ? existingMember.email : undefined),
        status: memberCheck.status,
        revoked: false,
        verifiedAt: typeof existingMember?.verifiedAt === 'number' ? existingMember.verifiedAt : now,
        lastCheckedAt: now,
      };
      await writeSupabaseInternalJson(context.env, TG_VERIFIED_MEMBERS_HEADING, memRowId, members);

      session.status = 'verified';
      session.errorCode = undefined;
      session.errorMessage = undefined;
      session.telegramUserId = fromId;
      session.telegramUsername = username.replace(/^@/, '') || undefined;
      session.telegramName = fromName;
      session.updatedAt = now;
      sessions[code] = session;
      await writeSupabaseInternalJson(context.env, TG_VERIFY_SESSIONS_HEADING, sessRowId, sessions);

      if (tokens.length > 0) {
        const mobLabel = slotEval.boundMobileDeviceId ? 'Bound (1/1)' : 'Free (0/1)';
        const deskLabel = slotEval.boundDesktopDeviceId ? 'Bound (1/1)' : 'Free (0/1)';
        const dmText = `✅ <b>Membership Verified!</b>\n\n👤 <b>Account:</b> ${escapeHtml(fromName)} ${username ? `(${escapeHtml(username)})` : ''}\n📱 <b>Phone Slot:</b> ${mobLabel}\n💻 <b>Desktop Slot:</b> ${deskLabel}\n\nReturn to AsiaFlix Prime — your access unlocks automatically.`;
        await sendTelegramText(tokens, fromId, dmText);
      }
      return Response.json({ ok: true, verified: true, deviceType }, { status: 200 });
    }

    if (/^\/status(?:@[A-Za-z0-9_]+)?(?:\s|$)/i.test(msgText) && fromId) {
      const { value: gateCfg } = await readSupabaseInternalJson<{ channelId?: string }>(
        context.env,
        TG_GATE_CONFIG_HEADING
      );
      const channelId = (context.env.TELEGRAM_CHANNEL_ID || gateCfg?.channelId || '@asiaflixprimeofficial').trim();
      const memberCheck = await verifyTelegramMembership(tokens, channelId, fromId);
      const { value: membersRaw } = await readSupabaseInternalJson<Record<string, Record<string, unknown>>>(
        context.env,
        TG_VERIFIED_MEMBERS_HEADING
      );
      const record = membersRaw?.[fromId];
      const statusText = record?.revoked
        ? '🚫 Revoked by Admin'
        : memberCheck.isMember
          ? `✅ Active Channel Member (${escapeHtml(memberCheck.status)})`
          : '🔒 Not currently subscribed to the official channel';
      const slots = normalizeSlotState(
        record as { boundMobileDeviceId?: string | null; boundDesktopDeviceId?: string | null; deviceInstallId?: string } | undefined
      );
      if (tokens.length > 0) {
        await sendTelegramText(
          tokens,
          fromId,
          `📊 <b>Verification Status</b>\n\n🆔 <b>Telegram ID:</b> <code>${escapeHtml(fromId)}</code>\n📡 <b>Channel:</b> ${statusText}\n📱 <b>Phone:</b> ${slots.boundMobileDeviceId ? 'Bound (1/1)' : 'Free (0/1)'}\n💻 <b>Desktop:</b> ${slots.boundDesktopDeviceId ? 'Bound (1/1)' : 'Free (0/1)'}`
        );
      }
      return Response.json({ ok: true, statusChecked: true }, { status: 200 });
    }

    if (/^\/start(\s|$)/i.test(msgText)) {
      if (tokens.length > 0 && fromId) {
        await sendTelegramText(
          tokens,
          fromId,
          `🎬 <b>Welcome to AsiaFlix Prime Support!</b>\n\nSend the name of any Asian Drama, Movie, Episode, or Support question below — or forward any audio/video file to instantly generate a direct stream link (<code>Ep 1</code> / <code>AD1</code> / <code>FD1</code>).\n\nUse <code>/status</code> anytime to check your channel verification status.`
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
  } catch {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }
};
