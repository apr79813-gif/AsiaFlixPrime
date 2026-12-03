interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
}

const OFFICIAL_SITE_ORIGIN = 'https://asiaflixprime.pages.dev';
const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);

const collectWebhookTokens = (bodyToken: unknown, env: Env): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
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

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const body = (await context.request.json().catch(() => ({}))) as { botToken?: string };
    const tokens = collectWebhookTokens(body.botToken, context.env);
    if (tokens.length === 0) {
      return Response.json(
        { ok: false, error: 'Telegram bot tokens are not configured in server secrets.' },
        { status: 400 }
      );
    }

    const reqUrl = new URL(context.request.url);
    const webhookOrigin = reqUrl.protocol === 'https:' && !/localhost|127\.0\.0\.1/i.test(reqUrl.hostname)
      ? reqUrl.origin
      : OFFICIAL_SITE_ORIGIN;
    const webhookUrl = `${webhookOrigin}/api/telegram/webhook`;

    const outcomes: Array<{ ok: boolean; description?: string }> = [];
    for (const token of tokens) {
      try {
        const tgUrl = `https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(
          webhookUrl
        )}&drop_pending_updates=true`;
        const resp = await fetch(tgUrl, { method: 'POST' });
        const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; description?: string };
        outcomes.push({ ok: Boolean(json.ok), description: json.description });
      } catch {
        outcomes.push({ ok: false, description: 'Network error contacting Telegram.' });
      }
    }

    const anyOk = outcomes.some((o) => o.ok);
    return Response.json(
      { ok: anyOk, webhookUrl, boundCount: outcomes.filter((o) => o.ok).length, outcomes },
      { status: anyOk ? 200 : 502 }
    );
  } catch {
    return Response.json({ ok: false, error: 'Webhook setup proxy failed.' }, { status: 500 });
  }
};
