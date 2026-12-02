interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_BOT_TOKEN?: string;
  TELEGRAM_SUPPORT_CHAT_ID?: string;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const rawChat = typeof body.chatId === 'string' ? body.chatId.trim() : '';
    const chatId = rawChat || context.env.TELEGRAM_SUPPORT_CHAT_ID?.trim() || '-1004303101631';
    const token =
      (typeof body.botToken === 'string' ? body.botToken.trim() : '') ||
      context.env.TELEGRAM_BOT_TOKEN?.trim() ||
      context.env.TELEGRAM_SUPPORT_BOT_TOKEN?.trim() ||
      '';

    const isEmptyRequestSpam =
      !text ||
      /^request\s*:\s*["'""']*\s*$/i.test(text) ||
      /^request\s*sent!?$/i.test(text) ||
      text.replace(/[\s"'`:_-]/g, '').length < 3;

    if (isEmptyRequestSpam) {
      return Response.json({ ok: false, error: 'Meaningful message text is required.' }, { status: 400 });
    }
    if (chatId.toLowerCase() === '@aisaflixprime' || chatId === '9127939787') {
      return Response.json(
        { ok: false, error: 'Support messages cannot be posted to the public stream channel.' },
        { status: 403 }
      );
    }
    if (!isValidChatIdFormat(chatId)) {
      return Response.json({ ok: false, error: 'Invalid Telegram chatId format.' }, { status: 400 });
    }
    if (!isValidBotTokenFormat(token)) {
      return Response.json(
        { ok: false, error: 'Telegram Bot token is not configured on the server (TELEGRAM_BOT_TOKEN).' },
        { status: 503 }
      );
    }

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
    return Response.json(
      { ok: false, error: data.description || 'Telegram support send failed.' },
      { status: 502 }
    );
  } catch {
    return Response.json({ ok: false, error: 'Telegram support proxy error.' }, { status: 500 });
  }
};
