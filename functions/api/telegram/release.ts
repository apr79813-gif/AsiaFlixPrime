interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_STREAM_CHAT_ID?: string;
  TELEGRAM_MAIN_CHANNEL_ID?: string;
  RENDER_BOT_URL?: string;
}

const DEFAULT_RENDER_BOT_URL = 'https://asiaflix-bot.onrender.com';

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

const collectCandidateTokens = (bodyToken: unknown, env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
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

const collectTargetChatIds = (body: Record<string, unknown>, env: Env): string[] => {
  const rawTargets: string[] = [];
  if (Array.isArray(body.chatIds)) {
    for (const item of body.chatIds) {
      if (typeof item === 'string') {
        item.split(',').forEach((s) => rawTargets.push(s.trim()));
      }
    }
  }
  if (typeof body.chatId === 'string' && body.chatId.trim()) {
    body.chatId.split(',').forEach((s) => rawTargets.push(s.trim()));
  }
  if (rawTargets.length === 0) {
    const envChat = (env.TELEGRAM_STREAM_CHAT_ID || '').trim();
    const envMain = (env.TELEGRAM_MAIN_CHANNEL_ID || '-1003730319875').trim();
    const defaults = envChat
      ? envChat.split(',').map((s) => s.trim())
      : ['-1005623977250', '@aisaflixprime', envMain];
    rawTargets.push(...defaults);
  }

  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of rawTargets) {
    if (!raw || raw === '9127939787' || raw === '-1004303101631') continue;
    const key = raw.toLowerCase();
    if (isValidChatIdFormat(raw) && !seen.has(key)) {
      seen.add(key);
      valid.push(raw);
    }
  }
  return valid;
};

async function relayReleaseViaRenderBot(
  env: Env,
  payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  messageId?: number;
  messageIds?: Array<{ chatId: string; messageId?: number }>;
  results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
  error?: string;
}> {
  const baseUrl = (env.RENDER_BOT_URL || DEFAULT_RENDER_BOT_URL).replace(/\/+$/, '');
  const candidateRoutes = [`${baseUrl}/announce-stream`, `${baseUrl}/api/telegram/release`];
  let lastErr = 'Render bot relay unreachable.';
  for (const route of candidateRoutes) {
    try {
      const resp = await fetch(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        success?: boolean;
        messageId?: number;
        message_id?: number;
        messageIds?: Array<{ chatId: string; messageId?: number }>;
        results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
        error?: string;
      };
      if (resp.ok && (json.ok || json.success)) {
        return {
          ok: true,
          messageId: json.messageId ?? json.message_id,
          messageIds: json.messageIds,
          results: json.results,
        };
      }
      if (json.error) lastErr = json.error;
    } catch {
      // try next relay route
    }
  }
  return { ok: false, error: lastErr };
}

async function postReleaseToSingleTarget(
  token: string,
  chatId: string,
  caption: string,
  imageBin: Uint8Array | null,
  imageUrl: string,
  replyMarkup: unknown
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  if (imageBin && imageBin.length > 0) {
    try {
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('photo', new Blob([Uint8Array.from(imageBin)], { type: 'image/png' }), 'asiaflix-stream-poster.png');
      form.append('caption', caption.slice(0, 1024));
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));

      const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const data = (await tgResp.json()) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
      };
      if (data.ok) {
        return { ok: true, messageId: data.result?.message_id };
      }
    } catch {
      // fall through to URL / text fallback
    }
  }

  if (imageUrl && /^https:\/\//i.test(imageUrl)) {
    try {
      const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          photo: imageUrl,
          caption: caption.slice(0, 1024),
          parse_mode: 'HTML',
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
      const data = (await tgResp.json()) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
      };
      if (data.ok) {
        return { ok: true, messageId: data.result?.message_id };
      }
    } catch {
      // fall through to sendMessage fallback
    }
  }

  const msgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: caption.slice(0, 4096),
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
    return { ok: true, messageId: msgData.result?.message_id };
  }
  return { ok: false, error: msgData.description || 'Telegram release post failed.' };
}

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawCaption =
      typeof body.caption === 'string' && body.caption.trim()
        ? body.caption.trim()
        : typeof body.text === 'string'
        ? body.text.trim()
        : '';
    const caption = rawCaption.slice(0, 4096);
    const targetChatIds = collectTargetChatIds(body, context.env);
    const candidateTokens = collectCandidateTokens(body.botToken, context.env);

    if (!caption) {
      return Response.json({ ok: false, error: 'Release caption or text is required.' }, { status: 400 });
    }
    if (targetChatIds.length === 0) {
      return Response.json({ ok: false, error: 'No valid Telegram release channel/chat ID provided.' }, { status: 400 });
    }

    const replyMarkup = body.replyMarkup && typeof body.replyMarkup === 'object' ? body.replyMarkup : undefined;
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const imageUrl =
      typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : typeof body.photoUrl === 'string'
        ? body.photoUrl.trim()
        : '';

    const relayPayload: Record<string, unknown> = {
      chatId: targetChatIds[0],
      chatIds: targetChatIds,
      caption,
      text: caption,
      ...(imageUrl ? { imageUrl, photoUrl: imageUrl } : {}),
      ...(imageBase64 ? { imageBase64 } : {}),
      ...(replyMarkup ? { replyMarkup } : {}),
    };

    if (candidateTokens.length === 0) {
      const relayRes = await relayReleaseViaRenderBot(context.env, relayPayload);
      if (relayRes.ok) {
        return Response.json({ ...relayRes, relayedViaRender: true });
      }
      return Response.json(
        {
          ok: false,
          error: relayRes.error || 'Telegram Bot tokens are unavailable on server and Render bot relay failed.',
        },
        { status: 502 }
      );
    }

    let imageBin: Uint8Array | null = null;
    if (imageBase64 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(imageBase64)) {
      const b64 = imageBase64.split(',')[1] || '';
      const rawStr = atob(b64);
      imageBin = new Uint8Array(rawStr.length);
      for (let i = 0; i < rawStr.length; i++) imageBin[i] = rawStr.charCodeAt(i);
    }

    const results: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }> = [];
    for (const chatId of targetChatIds) {
      let targetOutcome: { ok: boolean; messageId?: number; error?: string } = {
        ok: false,
        error: 'All configured bot tokens failed for target.',
      };
      for (const token of candidateTokens) {
        const attempt = await postReleaseToSingleTarget(
          token,
          chatId,
          caption,
          imageBin,
          imageUrl,
          replyMarkup
        );
        targetOutcome = attempt;
        if (attempt.ok) break;
      }
      results.push({ chatId, ...targetOutcome });
    }

    const succeeded = results.filter((r) => r.ok);
    if (succeeded.length > 0) {
      return Response.json({
        ok: true,
        messageId: succeeded[0].messageId,
        messageIds: succeeded.map((s) => ({ chatId: s.chatId, messageId: s.messageId })),
        results,
      });
    }

    const relayFallback = await relayReleaseViaRenderBot(context.env, relayPayload);
    if (relayFallback.ok) {
      return Response.json({ ...relayFallback, relayedViaRender: true });
    }

    return Response.json(
      {
        ok: false,
        error: results[0]?.error || relayFallback.error || 'Telegram release post failed across all targets.',
        results,
      },
      { status: 502 }
    );
  } catch {
    return Response.json({ ok: false, error: 'Telegram release proxy error.' }, { status: 500 });
  }
};
