interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_STREAM_CHAT_ID?: string;
}

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 1024) : '';
    const rawChat = typeof body.chatId === 'string' ? body.chatId.trim() : '';
    const chatId = rawChat || context.env.TELEGRAM_STREAM_CHAT_ID?.trim() || '@aisaflixprime';
    const token =
      (typeof body.botToken === 'string' ? body.botToken.trim() : '') ||
      context.env.TELEGRAM_BOT_TOKEN?.trim() ||
      context.env.TELEGRAM_STREAM_BOT_TOKEN?.trim() ||
      '';

    if (!caption) {
      return Response.json({ ok: false, error: 'Release caption is required.' }, { status: 400 });
    }
    if (!isValidChatIdFormat(chatId)) {
      return Response.json({ ok: false, error: 'Invalid Telegram channel/chat ID format.' }, { status: 400 });
    }
    if (!isValidBotTokenFormat(token)) {
      return Response.json(
        { ok: false, error: 'Telegram Bot token is not configured on the server (TELEGRAM_BOT_TOKEN).' },
        { status: 503 }
      );
    }

    const replyMarkup = body.replyMarkup && typeof body.replyMarkup === 'object' ? body.replyMarkup : undefined;
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

    if (imageBase64 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(imageBase64)) {
      const b64 = imageBase64.split(',')[1] || '';
      const rawStr = atob(b64);
      const bin = new Uint8Array(rawStr.length);
      for (let i = 0; i < rawStr.length; i++) bin[i] = rawStr.charCodeAt(i);
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('photo', new Blob([bin], { type: 'image/png' }), 'asiaflix-stream-poster.png');
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));

      const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const data = (await tgResp.json()) as { ok?: boolean; result?: { message_id?: number } };
      if (data.ok) {
        return Response.json({ ok: true, messageId: data.result?.message_id });
      }
    }

    if (imageUrl && /^https:\/\//i.test(imageUrl)) {
      const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          photo: imageUrl,
          caption,
          parse_mode: 'HTML',
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
      const data = (await tgResp.json()) as { ok?: boolean; result?: { message_id?: number } };
      if (data.ok) {
        return Response.json({ ok: true, messageId: data.result?.message_id });
      }
    }

    const msgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: caption,
        parse_mode: 'HTML',
        disable_web_page_preview: false,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    const msgData = (await msgResp.json()) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    };
    if (msgData.ok) {
      return Response.json({ ok: true, messageId: msgData.result?.message_id });
    }
    return Response.json(
      { ok: false, error: msgData.description || 'Telegram release post failed.' },
      { status: 502 }
    );
  } catch {
    return Response.json({ ok: false, error: 'Telegram release proxy error.' }, { status: 500 });
  }
};
