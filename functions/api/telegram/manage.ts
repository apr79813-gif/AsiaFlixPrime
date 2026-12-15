interface CfPagesContext {
  request: Request;
  env: {
    TELEGRAM_BOT_TOKEN?: string;
    TELEGRAM_REQUEST_BOT_TOKEN?: string;
    TELEGRAM_AGENT_BOT_TOKEN?: string;
    TELEGRAM_STREAM_BOT_TOKEN?: string;
    TELEGRAM_BACKUP_BOT_TOKEN?: string;
    TELEGRAM_BOT_TOKENS?: string;
    TELEGRAM_PARTNER_BOT_TOKEN?: string;
    PARTNER_TELEGRAM_BOT_TOKEN?: string;
  };
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

const ASIAFLIX_LOCKED_CHANNEL_IDS = new Set([
  '-1003730319875',
  '-1005611533450',
  '-1004303101631',
  '-1005623977250',
  '@asiaflixprimeofficial',
  '@aisaflixprime',
  '9127939787',
]);

const collectCandidateTokens = (
  bodyToken: unknown,
  env: CfPagesContext['env'],
  botProfile: 'primary' | 'partner'
): string[] => {
  if (botProfile === 'partner') {
    const partnerTok = (
      env?.TELEGRAM_PARTNER_BOT_TOKEN ||
      env?.PARTNER_TELEGRAM_BOT_TOKEN ||
      ''
    ).trim();
    return partnerTok && isValidBotTokenFormat(partnerTok) ? [partnerTok] : [];
  }
  const extraTokens = (env?.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    (env?.TELEGRAM_REQUEST_BOT_TOKEN || '').trim(),
    (env?.TELEGRAM_BOT_TOKEN || '').trim(),
    (env?.TELEGRAM_STREAM_BOT_TOKEN || '').trim(),
    (env?.TELEGRAM_AGENT_BOT_TOKEN || '').trim(),
    (env?.TELEGRAM_BACKUP_BOT_TOKEN || '').trim(),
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

async function manageSingleMessage(
  token: string,
  chatId: string,
  messageId: number,
  action: 'edit' | 'editCaption' | 'pin' | 'delete',
  text: string,
  replyMarkup?: unknown,
  disableNotification?: boolean
): Promise<{ ok: boolean; method?: string; error?: string }> {
  let tgMethod = 'editMessageText';
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
  };

  if (action === 'editCaption') {
    tgMethod = 'editMessageCaption';
    payload.caption = text;
    payload.parse_mode = 'HTML';
    if (replyMarkup) payload.reply_markup = replyMarkup;
  } else if (action === 'pin') {
    tgMethod = 'pinChatMessage';
    payload.disable_notification = Boolean(disableNotification ?? true);
  } else if (action === 'delete') {
    tgMethod = 'deleteMessage';
  } else {
    tgMethod = 'editMessageText';
    payload.text = text;
    payload.parse_mode = 'HTML';
    payload.disable_web_page_preview = false;
    if (replyMarkup) payload.reply_markup = replyMarkup;
  }

  const tgResp = await fetch(`https://api.telegram.org/bot${token}/${tgMethod}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const tgJson = (await tgResp.json()) as { ok?: boolean; description?: string };

  if (!tgJson.ok && action === 'edit' && /message has no text|there is no text/i.test(tgJson.description || '')) {
    const capResp = await fetch(`https://api.telegram.org/bot${token}/editMessageCaption`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        caption: text,
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    const capJson = (await capResp.json()) as { ok?: boolean; description?: string };
    if (capJson.ok) {
      return { ok: true, method: 'editMessageCaption' };
    }
    return { ok: false, error: capJson.description || 'Failed editing Telegram caption.' };
  }

  if (tgJson.ok) {
    return { ok: true, method: tgMethod };
  }
  return { ok: false, error: tgJson.description || 'Telegram manage action failed.' };
}

export const onRequestPost = async (context: CfPagesContext): Promise<Response> => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as {
      action?: 'edit' | 'editCaption' | 'pin' | 'delete';
      chatId?: string;
      chatIds?: string[];
      messageId?: number | string;
      text?: string;
      replyMarkup?: unknown;
      disableNotification?: boolean;
      botToken?: string;
      botProfile?: 'primary' | 'partner';
    };

    const botProfile: 'primary' | 'partner' = body.botProfile === 'partner' ? 'partner' : 'primary';
    const candidateTokens = collectCandidateTokens(body.botToken, context.env, botProfile);
    if (candidateTokens.length === 0) {
      return Response.json(
        {
          ok: false,
          error:
            botProfile === 'partner'
              ? 'Partner Telegram bot token not configured on server. Add TELEGRAM_PARTNER_BOT_TOKEN in server environment variables.'
              : 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
        },
        { status: 500 }
      );
    }

    const rawTargets: string[] = [];
    if (Array.isArray(body.chatIds)) {
      body.chatIds.forEach((c) => typeof c === 'string' && c.split(',').forEach((s) => rawTargets.push(s.trim())));
    }
    if (typeof body.chatId === 'string' && body.chatId.trim()) {
      body.chatId.split(',').forEach((s) => rawTargets.push(s.trim()));
    }
    if (rawTargets.length === 0) {
      if (botProfile === 'partner') {
        rawTargets.push('-1003910670695', '-1004478664202');
      } else {
        rawTargets.push('-1003730319875');
      }
    }
    let targetChats = Array.from(new Set(rawTargets.filter((c) => isValidChatIdFormat(c))));
    if (botProfile === 'partner') {
      targetChats = targetChats.filter(
        (c) =>
          !ASIAFLIX_LOCKED_CHANNEL_IDS.has(c.toLowerCase()) &&
          !c.toLowerCase().includes('asiaflix') &&
          !c.toLowerCase().includes('aisaflix')
      );
      if (targetChats.length === 0) {
        return Response.json(
          { ok: false, error: 'Partner bot cannot manage messages in official AsiaFlix channels.' },
          { status: 403 }
        );
      }
    }
    if (targetChats.length === 0) {
      return Response.json({ ok: false, error: 'Valid Telegram chatId is required.' }, { status: 400 });
    }

    const messageId = Number(body.messageId);
    if (!Number.isFinite(messageId) || messageId <= 0) {
      return Response.json({ ok: false, error: 'Valid numeric messageId is required.' }, { status: 400 });
    }

    const action = body.action || 'edit';
    const text = String(body.text || '').trim();
    let lastError = 'Telegram manage action failed.';

    for (const chatId of targetChats) {
      for (const token of candidateTokens) {
        const res = await manageSingleMessage(
          token,
          chatId,
          messageId,
          action,
          text,
          body.replyMarkup,
          body.disableNotification
        );
        if (res.ok) {
          return Response.json({ ok: true, method: res.method, chatId });
        }
        lastError = res.error || lastError;
      }
    }

    return Response.json({ ok: false, error: lastError }, { status: 502 });
  } catch {
    return Response.json({ ok: false, error: 'Telegram manage proxy error.' }, { status: 500 });
  }
};
