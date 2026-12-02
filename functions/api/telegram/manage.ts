interface CfPagesContext {
  request: Request;
  env: {
    TELEGRAM_BOT_TOKEN?: string;
  };
}

export const onRequestPost = async (context: CfPagesContext): Promise<Response> => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as {
      action?: 'edit' | 'editCaption' | 'pin' | 'delete';
      chatId?: string;
      messageId?: number | string;
      text?: string;
      replyMarkup?: unknown;
      disableNotification?: boolean;
      botToken?: string;
    };

    const token =
      (typeof body.botToken === 'string' && body.botToken.trim()) ||
      (context.env?.TELEGRAM_BOT_TOKEN || '').trim();

    if (!token) {
      return new Response(
        JSON.stringify({ ok: false, error: 'TELEGRAM_BOT_TOKEN secret not configured.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const chatId = (body.chatId || '@aisaflixprime').trim() || '@aisaflixprime';
    const messageId = Number(body.messageId);
    if (!Number.isFinite(messageId) || messageId <= 0) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid numeric messageId is required.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const action = body.action || 'edit';
    let tgMethod = 'editMessageText';
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      message_id: messageId,
    };

    if (action === 'editCaption') {
      tgMethod = 'editMessageCaption';
      payload.caption = String(body.text || '').trim();
      payload.parse_mode = 'HTML';
      if (body.replyMarkup) payload.reply_markup = body.replyMarkup;
    } else if (action === 'pin') {
      tgMethod = 'pinChatMessage';
      payload.disable_notification = Boolean(body.disableNotification ?? true);
    } else if (action === 'delete') {
      tgMethod = 'deleteMessage';
    } else {
      tgMethod = 'editMessageText';
      payload.text = String(body.text || '').trim();
      payload.parse_mode = 'HTML';
      payload.disable_web_page_preview = false;
      if (body.replyMarkup) payload.reply_markup = body.replyMarkup;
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
          caption: String(body.text || '').trim(),
          parse_mode: 'HTML',
          ...(body.replyMarkup ? { reply_markup: body.replyMarkup } : {}),
        }),
      });
      const capJson = (await capResp.json()) as { ok?: boolean; description?: string };
      if (capJson.ok) {
        return new Response(JSON.stringify({ ok: true, method: 'editMessageCaption' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ ok: false, error: capJson.description || 'Failed editing Telegram caption.' }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (tgJson.ok) {
      return new Response(JSON.stringify({ ok: true, method: tgMethod }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({ ok: false, error: tgJson.description || 'Telegram manage action failed.' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Telegram manage proxy error.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
