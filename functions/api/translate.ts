// Cloudflare Pages Function: Subtitle / Dialect Translation Proxy (/api/translate)
// Uses Gemini (gemini-2.5-flash-lite -> gemini-2.5-flash) when dialectName + GEMINI_API_KEY are present,
// and falls back seamlessly to Google GTX (translate_a/single?client=gtx).

interface PagesEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env?: PagesEnv;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  ...CORS_HEADERS,
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: JSON_HEADERS,
  });
}

async function translateDialectWithGemini(
  text: string,
  dialectName: string,
  apiKey: string
): Promise<string | null> {
  const safeKey = (apiKey || '').trim();
  if (!safeKey || safeKey === 'MY_GEMINI_API_KEY') return null;
  const safeDialect = dialectName.replace(/[\r\n\t\u0000-\u001F]/g, ' ').trim().slice(0, 60);
  if (!safeDialect) return null;

  const expectedParts = text.includes('@@AFP@@')
    ? text.split(/\s*@@\s*AFP\s*@@\s*/i).length
    : 1;
  const dialectModels = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  const prompt =
    `Translate the following drama subtitle text into natural, authentic, conversational ${safeDialect} ` +
    `(using genuine ${safeDialect} vocabulary, grammar, and idiomatic expressions rather than generic standard language).\n` +
    `CRITICAL RULES:\n` +
    `1. Preserve every "@@AFP@@" separator verbatim in the exact same positions so the output has exactly ${expectedParts} segment(s).\n` +
    `2. Return ONLY the translated subtitle text with no notes, labels, quotes, or markdown.\n\n` +
    text.slice(0, 4500);

  for (const model of dialectModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        safeKey
      )}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const json = (await resp.json().catch(() => ({}))) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const out = (json?.candidates?.[0]?.content?.parts || [])
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
      if (!out) continue;
      if (expectedParts > 1) {
        const outParts = out.split(/\s*@@\s*AFP\s*@@\s*/i);
        if (outParts.length !== expectedParts) continue;
      }
      return out;
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

async function handleTranslate(
  text: string,
  targetLang: string,
  dialectName: string,
  apiKey: string
): Promise<Response> {
  try {
    if (!text || !targetLang) {
      return jsonResponse({ error: 'Missing text or targetLang' }, 400);
    }

    if (dialectName) {
      const geminiOut = await translateDialectWithGemini(text, dialectName, apiKey);
      if (geminiOut) {
        return jsonResponse({
          ok: true,
          translatedText: geminiOut,
          provider: 'gemini',
          dialect: dialectName,
        });
      }
    }

    const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text.slice(0, 4500))}`;
    const resp = await fetch(endpoint, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      },
    });
    if (!resp.ok) {
      return jsonResponse({ error: `Translate upstream ${resp.status}` }, 502);
    }
    const data = (await resp.json()) as unknown[];
    const sentences = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
    const translatedText = sentences
      .map((s) => (typeof s?.[0] === 'string' ? s[0] : ''))
      .join('');
    return jsonResponse({ ok: true, translatedText, provider: 'gtx' });
  } catch {
    return jsonResponse({ error: 'Translate proxy failed' }, 500);
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const text = url.searchParams.get('text') || '';
  const targetLang = (url.searchParams.get('targetLang') || '').trim();
  const dialectName = (url.searchParams.get('dialectName') || '').trim();
  return handleTranslate(text, targetLang, dialectName, context.env?.GEMINI_API_KEY || '');
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
  const text = typeof body.text === 'string' ? body.text : '';
  const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : '';
  const dialectName = typeof body.dialectName === 'string' ? body.dialectName.trim() : '';
  return handleTranslate(text, targetLang, dialectName, context.env?.GEMINI_API_KEY || '');
}
