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

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const update = ((await context.request.json().catch(() => ({}))) || {}) as Record<string, unknown>;
  const msg = (update.message || update.edited_message) as Record<string, unknown> | undefined;

  const msgText = typeof msg?.text === 'string' ? msg.text.trim() : '';
  const isEmptyOrSpam =
    !msgText ||
    /^request\s*:\s*["'""']*\s*$/i.test(msgText) ||
    /^request\s*sent!?$/i.test(msgText);

  if (
    !msg ||
    msg.new_chat_members ||
    msg.left_chat_member ||
    msg.group_chat_created ||
    msg.supergroup_chat_created ||
    msg.channel_chat_created ||
    msg.pinned_message ||
    isEmptyOrSpam
  ) {
    return Response.json({ ok: true, ignored: true }, { status: 200 });
  }

  const chatObj = (msg.chat || {}) as Record<string, unknown>;
  const chatType = typeof chatObj.type === 'string' ? chatObj.type : '';
  const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
  const supportGroupId = (context.env.TELEGRAM_SUPPORT_CHAT_ID || '-1004303101631').trim();
  const tokens = collectWebhookTokens(context.env);

  // Admin reply inside Support Group (-1004303101631) -> forward back to requester User ID
  if (chatIdStr === supportGroupId) {
    const replied = msg.reply_to_message as Record<string, unknown> | undefined;
    const repliedText =
      (typeof replied?.text === 'string' ? replied.text : '') ||
      (typeof replied?.caption === 'string' ? replied.caption : '');
    const userIdMatch = repliedText.match(/User ID:\s*(\d{5,20})/i);
    if (userIdMatch && tokens.length > 0) {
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

  if (/^\/start(\s|$)/i.test(msgText)) {
    if (tokens.length > 0 && fromId) {
      await sendTelegramText(
        tokens,
        fromId,
        `🎬 <b>Welcome to AsiaFlix Prime Support!</b>\n\nSend the name of any Asian Drama, Movie, Episode, or Support question below and our team will reply here directly.`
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
