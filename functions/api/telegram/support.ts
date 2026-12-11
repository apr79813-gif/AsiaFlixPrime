interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_SUPPORT_CHAT_ID?: string;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

const collectSupportTokens = (bodyToken: unknown, env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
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

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const rawChat = typeof body.chatId === 'string' ? body.chatId.trim() : '';
    const chatId = rawChat || context.env.TELEGRAM_SUPPORT_CHAT_ID?.trim() || '-1004303101631';
    const candidateTokens = collectSupportTokens(body.botToken, context.env);

    const isEmptyRequestSpam =
      !text ||
      /^request\s*:\s*["'""']*\s*$/i.test(text) ||
      /^request\s*sent!?$/i.test(text) ||
      text.replace(/[\s"'`:_-]/g, '').length < 3;

    if (isEmptyRequestSpam) {
      return Response.json({ ok: false, error: 'Meaningful message text is required.' }, { status: 400 });
    }
    const lowerChat = chatId.toLowerCase();
    if (
      lowerChat === '@aisaflixprime' ||
      lowerChat === '@asiaflixprimeofficial' ||
      lowerChat === 'https://t.me/aisaflixprime' ||
      lowerChat === 'https://t.me/asiaflixprimeofficial' ||
      lowerChat === 'https://t.me/+yjh68lvfrt9hzdvl' ||
      lowerChat === 'https://t.me/+grgdiwbnl6owzwe1' ||
      chatId === '9127939787' ||
      chatId === '-1003730319875' ||
      chatId === '-1005611533450' ||
      chatId === '-1005623977250'
    ) {
      return Response.json(
        { ok: false, error: 'Support messages cannot be posted to public stream channels.' },
        { status: 403 }
      );
    }
    if (!isValidChatIdFormat(chatId)) {
      return Response.json({ ok: false, error: 'Invalid Telegram chatId format.' }, { status: 400 });
    }
    if (candidateTokens.length === 0) {
      return Response.json(
        {
          ok: false,
          error: 'Telegram bot token not configured on server. Add TELEGRAM_BOT_TOKEN or TELEGRAM_REQUEST_BOT_TOKEN in server environment variables.',
        },
        { status: 500 }
      );
    }

    let lastError = 'Telegram support send failed.';
    for (const token of candidateTokens) {
      try {
        const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        const data = (await tgResp.json()) as {
          ok?: boolean;
          result?: { message_id?: number };
          description?: string;
        };
        if (data.ok) {
          return Response.json({ ok: true, messageId: data.result?.message_id });
        }
        lastError = data.description || lastError;
      } catch {
        // try next failover token
      }
    }

    return Response.json({ ok: false, error: lastError }, { status: 502 });
  } catch {
    return Response.json({ ok: false, error: 'Telegram support proxy error.' }, { status: 500 });
  }
};
