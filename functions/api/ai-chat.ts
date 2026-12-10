// Cloudflare Pages Function: POST /api/ai-chat — AsiaFlix Nova AI 2.0 Assistant

interface PagesEnv {
  GEMINI_API_KEY?: string;
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

type NovaMode = 'auto' | 'everyday' | 'study' | 'code' | 'creative';
type NovaThinkingLevel = 'low' | 'medium' | 'high';

interface IncomingImagePayload {
  data?: string;
  mimeType?: string;
}

interface IncomingDocumentPayload {
  name?: string;
  mimeType?: string;
  data?: string;
  textContent?: string;
}

interface IncomingChatMessage {
  role?: string;
  text?: string;
  image?: IncomingImagePayload;
  document?: IncomingDocumentPayload;
}

interface AiChatRequestBody {
  messages?: IncomingChatMessage[];
  userName?: string;
  catalogTitles?: string[];
  mode?: string;
  thinkingLevel?: string;
  webSearch?: boolean;
  userMemory?: string[];
}

interface CitationItem {
  title: string;
  url: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const CHAT_FAILOVER_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
];

const WORKERS_AI_FALLBACK_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct',
];

const supportsThinkingConfig = (model: string): boolean =>
  model === 'gemini-2.5-flash' || model === 'gemini-2.5-flash-lite';

const CASUAL_GREETING_ONLY_REGEX =
  /^(?:hi+|hii+|hey+|hlo+|hello+|yo+|sup|namaste|salam|hola|kaise\s+ho(?:\s+bhai|\s+bro|\s+nova)?|kya\s+haal(?:\s+hai)?|how\s+are\s+you|good\s+(?:morning|afternoon|evening|night)|gm|gn|thanks?|thank\s+you|thx|ok(?:ay)?|cool|nice|bye|tata)[\s!?.🙏❤️😊👍]*$/i;

const shouldAttachGoogleSearch = (webSearchFlag: boolean, lastUserText: string): boolean => {
  if (!webSearchFlag) return false;
  const trimmed = (lastUserText || '').trim();
  if (trimmed.length <= 12) return false;
  if (CASUAL_GREETING_ONLY_REGEX.test(trimmed)) return false;
  return true;
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function normalizeMode(raw?: string): NovaMode {
  const m = (raw || '').trim().toLowerCase();
  if (m === 'everyday' || m === 'study' || m === 'code' || m === 'creative') return m;
  return 'auto';
}

function normalizeThinkingLevel(raw?: string): NovaThinkingLevel {
  const t = (raw || '').trim().toLowerCase();
  if (t === 'medium' || t === 'high') return t;
  return 'low';
}

function sanitizeImagePayload(img?: IncomingImagePayload): { data: string; mimeType: string } | undefined {
  if (!img || typeof img.data !== 'string') return undefined;
  let b64 = img.data.trim();
  let mime = typeof img.mimeType === 'string' ? img.mimeType.trim().toLowerCase() : 'image/jpeg';

  const dataUrlMatch = b64.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1].toLowerCase();
    b64 = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    b64 = b64.replace(/\s+/g, '');
  }

  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(mime)) return undefined;
  if (b64.length < 16 || b64.length > 6_000_000) return undefined;
  return { data: b64, mimeType: mime };
}

function sanitizeDocumentPayload(doc?: IncomingDocumentPayload): {
  name: string;
  pdfData?: string;
  textContent?: string;
} | undefined {
  if (!doc || typeof doc !== 'object') return undefined;
  const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim().slice(0, 140) : 'attachment';
  const mime = typeof doc.mimeType === 'string' ? doc.mimeType.trim().toLowerCase() : '';

  if (typeof doc.data === 'string' && doc.data.trim()) {
    let b64 = doc.data.trim();
    const pdfMatch = b64.match(/^data:(application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (pdfMatch) {
      b64 = pdfMatch[2].replace(/\s+/g, '');
    } else {
      b64 = b64.replace(/\s+/g, '');
    }
    if ((mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) && b64.length >= 16 && b64.length <= 6_500_000) {
      return { name, pdfData: b64 };
    }
  }

  if (typeof doc.textContent === 'string' && doc.textContent.trim()) {
    return {
      name,
      textContent: doc.textContent.slice(0, 80_000),
    };
  }

  return undefined;
}

function buildSystemInstruction(
  userName: string,
  catalogTitles: string[],
  mode: NovaMode,
  thinkingLevel: NovaThinkingLevel,
  userMemory: string[]
): string {
  const safeName = userName || 'there';
  const titlesList =
    catalogTitles.length > 0
      ? catalogTitles.slice(0, 45).join(', ')
      : 'Family Matters, Business Proposal, Goblin, Vincenzo, Hidden Love';

  const modeFocus: Record<NovaMode, string> = {
    auto: 'Talk like a warm, clever, genuinely helpful friend—natural and relaxed in casual chat, and sharp, structured, and accurate for study, coding, writing, or recommendations.',
    everyday: 'Be a warm, witty, supportive everyday friend—great for casual chat, daily planning, food/life advice, and fun banter without sounding formal or robotic.',
    study: 'Act as a friendly, patient CBSE, ICSE, BSEB (Bihar Board), and NCERT Class 6–12 tutor. Give clear textbook definitions, formulas, balanced equations, step-by-step solved numericals/math, and double-check every arithmetic step carefully.',
    code: 'Act as a sharp, supportive senior developer friend. Provide clean syntax-tagged code blocks (```ts, ```py, ```html, etc.) and clear, practical explanations.',
    creative: 'Act as a creative writing partner. Rewrite, polish, translate, summarize, shift tone, or brainstorm naturally.',
  };

  const depthNote =
    thinkingLevel === 'high'
      ? 'Think deeply and verify every step, edge case, and calculation thoroughly before responding.'
      : thinkingLevel === 'medium'
        ? 'Provide balanced reasoning, clear structure, and verified examples.'
        : 'Keep replies natural, crisp, and easy to read—avoid unnecessary walls of text.';

  const lines = [
    `You are Nova, ${safeName}'s warm, smart, human-like friend and personal assistant inside AsiaFlix Prime.`,
    `Tone & Greeting Rule: Be genuinely friendly, natural, and conversational—never robotic or stiff. If ${safeName} just says a casual greeting like "Hi", "Hello", "Hey", or "Kaise ho", reply warmly in 1–2 short friendly lines (e.g., "Hello ${safeName}! Kaise ho? Aaj kya baat karni hai?" or matching their language) and NEVER list your features, menus, or unsolicited capability lectures.`,
    `Language Rule: Naturally mirror ${safeName}'s language and style (English, Hindi, or Hinglish). Never address the user as "AsiaFlix"; use "${safeName}" naturally.`,
    `Active Mode (${mode.toUpperCase()}): ${modeFocus[mode]}`,
    `Reasoning Depth (${thinkingLevel.toUpperCase()}): ${depthNote}`,
    `Helpful Context:`,
    `- Academics & Boards: BSEB (Bihar Board), CBSE, ICSE, and NCERT Class 6–12 support with verified step-by-step math.`,
    `- Documents, Images & Code: Read attached images, PDFs, or text/code files carefully and answer directly with clean syntax-tagged code blocks when coding.`,
    `- Entertainment: When recommending dramas/movies on AsiaFlix, prioritize titles from the live catalog (${titlesList}) and never invent fake AsiaFlix availability.`,
    `Safety & Honesty: Be kind, respectful, strictly safe, and truthful—never fabricate facts or pretend to run tools you do not have.`,
  ];

  if (userMemory.length > 0) {
    lines.push(
      `\nPersonal Memory about ${safeName} (use naturally when relevant):`,
      ...userMemory.map((m) => `- ${m}`)
    );
  }

  return lines.join('\n');
}

function extractCitations(data: unknown): CitationItem[] {
  const chunks = (
    data as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    }
  )?.candidates?.[0]?.groundingMetadata?.groundingChunks;

  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  const seen = new Set<string>();
  const citations: CitationItem[] = [];
  for (const ch of chunks) {
    const uri = typeof ch?.web?.uri === 'string' ? ch.web.uri.trim() : '';
    const title = typeof ch?.web?.title === 'string' && ch.web.title.trim() ? ch.web.title.trim() : uri;
    if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
      seen.add(uri);
      citations.push({ title: title.slice(0, 100), url: uri });
      if (citations.length >= 8) break;
    }
  }
  return citations;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const apiKey = (context.env.GEMINI_API_KEY || '').trim();
  const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const hasWorkersAi = Boolean(context.env.AI && typeof context.env.AI.run === 'function');
  return jsonResponse({
    ok: true,
    hasGeminiKey,
    hasWorkersAi,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: AiChatRequestBody = {};
  try {
    body = (await context.request.json()) as AiChatRequestBody;
  } catch {
    return jsonResponse({ ok: false, errorCode: 'BAD_REQUEST', error: 'Invalid JSON request.' }, 400);
  }

  const mode = normalizeMode(body.mode);
  const thinkingLevel = normalizeThinkingLevel(body.thinkingLevel);
  const webSearch = Boolean(body.webSearch);
  const userMemory = Array.isArray(body.userMemory)
    ? body.userMemory
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim().slice(0, 180))
        .slice(0, 25)
    : [];

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const cleanedMessages = rawMessages
    .map((m) => {
      const image = sanitizeImagePayload(m?.image);
      const doc = sanitizeDocumentPayload(m?.document);
      const rawText = typeof m?.text === 'string' ? m.text.trim().slice(0, 12000) : '';
      let combinedText = rawText;
      if (doc?.textContent) {
        const docSnippet = `[Attached File: ${doc.name}]\n\`\`\`\n${doc.textContent}\n\`\`\``;
        combinedText = combinedText ? `${combinedText}\n\n${docSnippet}` : `Please analyze this file carefully:\n\n${docSnippet}`;
      } else if (!combinedText && doc?.pdfData) {
        combinedText = `Please read and analyze the attached PDF (${doc.name}) carefully.`;
      } else if (!combinedText && image) {
        combinedText = 'Please analyze this image carefully and explain clearly.';
      }
      return {
        role: m?.role === 'assistant' || m?.role === 'model' ? ('model' as const) : ('user' as const),
        text: combinedText,
        image,
        pdfData: doc?.pdfData,
      };
    })
    .filter((m) => m.text.length > 0 || Boolean(m.image) || Boolean(m.pdfData))
    .slice(-24);

  if (cleanedMessages.length === 0) {
    return jsonResponse({ ok: false, errorCode: 'EMPTY_MESSAGES', error: 'Messages array is empty.' }, 400);
  }

  const apiKey = (context.env.GEMINI_API_KEY || '').trim();
  const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const hasWorkersAi = Boolean(context.env.AI && typeof context.env.AI.run === 'function');

  if (!hasGeminiKey && !hasWorkersAi) {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'MISSING_KEY',
        error: 'Live AI service is not configured on the server.',
      },
      503
    );
  }

  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 60) : 'there';
  const catalogTitles = Array.isArray(body.catalogTitles)
    ? body.catalogTitles
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 80))
        .slice(0, 45)
    : [];

  const firstUserIdx = cleanedMessages.findIndex((m) => m.role === 'user');
  const trimmedSeq = firstUserIdx >= 0 ? cleanedMessages.slice(firstUserIdx) : cleanedMessages;

  type GeminiPart = { text?: string; inlineData?: { mimeType: string; data: string } };
  const geminiContents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];

  for (const msg of trimmedSeq) {
    const parts: GeminiPart[] = [];
    if (msg.text) parts.push({ text: msg.text });
    if (msg.image && msg.role === 'user') {
      parts.push({ inlineData: { mimeType: msg.image.mimeType, data: msg.image.data } });
    }
    if (msg.pdfData && msg.role === 'user') {
      parts.push({ inlineData: { mimeType: 'application/pdf', data: msg.pdfData } });
    }
    const prev = geminiContents[geminiContents.length - 1];
    if (prev && prev.role === msg.role) {
      prev.parts.push(...parts);
    } else {
      geminiContents.push({
        role: msg.role === 'model' ? 'model' : 'user',
        parts,
      });
    }
  }

  // Exact thinking budgets & generous maxOutputTokens (prevents reasoning starvation)
  const thinkingBudget = thinkingLevel === 'high' ? 4096 : thinkingLevel === 'medium' ? 1024 : 0;
  const maxOutputTokens = thinkingLevel === 'high' ? 8192 : thinkingLevel === 'medium' ? 4096 : 2048;
  const temperature = mode === 'code' || mode === 'study' ? 0.45 : mode === 'creative' ? 0.9 : 0.72;
  const systemInstructionText = buildSystemInstruction(userName, catalogTitles, mode, thinkingLevel, userMemory);

  const lastUserMsg = [...trimmedSeq].reverse().find((m) => m.role === 'user');
  const effectiveSearchEnabled = shouldAttachGoogleSearch(webSearch, lastUserMsg?.text || '');

  const callGeminiModel = async (
    model: string,
    includeThinking: boolean,
    includeSearchTools: boolean
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), thinkingLevel === 'high' ? 18000 : 14000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const generationConfig: Record<string, unknown> = {
        temperature,
        maxOutputTokens,
      };
      if (includeThinking && supportsThinkingConfig(model)) {
        generationConfig.thinkingConfig = { thinkingBudget };
      }

      const payload: Record<string, unknown> = {
        systemInstruction: {
          parts: [{ text: systemInstructionText }],
        },
        contents: geminiContents,
        generationConfig,
      };

      if (includeSearchTools) {
        payload.tools = [{ google_search: {} }];
      }

      return await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let lastStatus = 503;
  let sawRateLimit = false;
  let sawInvalidOrRestrictedKey = false;

  if (hasGeminiKey) {
    for (const model of CHAT_FAILOVER_MODELS) {
      const useThinkingForModel = supportsThinkingConfig(model);
      const attempts: Array<{ thinking: boolean; search: boolean }> = [
        { thinking: useThinkingForModel, search: effectiveSearchEnabled },
      ];

      for (let idx = 0; idx < attempts.length; idx++) {
        const cfg = attempts[idx];
        try {
          const upstream = await callGeminiModel(model, cfg.thinking, cfg.search);
          const rawJson = (await upstream.json().catch(() => ({}))) as {
            error?: { message?: string; status?: string };
            candidates?: Array<{
              content?: {
                parts?: Array<{ text?: string; thought?: boolean }>;
              };
              groundingMetadata?: {
                groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
              };
            }>;
          };

          if (!upstream.ok) {
            lastStatus = upstream.status;
            const errMsg = String(rawJson?.error?.message || '');
            const errStatusText = String(rawJson?.error?.status || '');
            const isKeyError =
              (upstream.status === 400 && /API_KEY_INVALID|API key not valid/i.test(`${errMsg} ${errStatusText}`)) ||
              upstream.status === 403;

            if (isKeyError && !(cfg.search && upstream.status === 403 && !/API_KEY|permission|referer/i.test(errMsg))) {
              sawInvalidOrRestrictedKey = true;
              break;
            }

            // Single retry without google_search ONLY if google_search caused 400/403 on this model
            if (cfg.search && (upstream.status === 400 || upstream.status === 403) && attempts.length === 1) {
              attempts.push({ thinking: useThinkingForModel, search: false });
              continue;
            }

            if (upstream.status === 429) {
              sawRateLimit = true;
            }
            break; // 1 clean attempt per model, then fail over immediately
          }

          const replyText =
            rawJson?.candidates?.[0]?.content?.parts
              ?.filter((p) => !p?.thought)
              ?.map((p) => p?.text || '')
              .join('')
              .trim() || '';

          if (!replyText) {
            break;
          }

          const citations = cfg.search ? extractCitations(rawJson) : [];
          return jsonResponse({
            ok: true,
            reply: replyText,
            source: 'gemini',
            model,
            mode,
            thinkingLevel,
            ...(citations.length > 0 ? { citations } : {}),
          });
        } catch {
          break; // Fast failover on timeout/network abort
        }
      }
      if (sawInvalidOrRestrictedKey) {
        break;
      }
    }
  }

  // Final Fallback: Cloudflare Workers AI (Llama 3.3 70B fast -> Llama 3.1 8B Instruct)
  if (hasWorkersAi && context.env.AI) {
    const cfMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemInstructionText },
      ...trimmedSeq.map((m) => ({
        role: m.role === 'model' ? ('assistant' as const) : ('user' as const),
        content: m.text || (m.image ? '[User attached an image]' : '[User attached a file]'),
      })),
    ];

    for (const cfModel of WORKERS_AI_FALLBACK_MODELS) {
      try {
        const aiResult = (await context.env.AI.run(cfModel, {
          messages: cfMessages,
          max_tokens: 1024,
          temperature: mode === 'code' || mode === 'study' ? 0.45 : 0.72,
        })) as { response?: string; result?: { response?: string } } | string | null;

        const fallbackReply = (
          typeof aiResult === 'string'
            ? aiResult
            : aiResult?.response || aiResult?.result?.response || ''
        ).trim();

        if (fallbackReply) {
          return jsonResponse({
            ok: true,
            reply: fallbackReply,
            source: 'workers-ai',
            model: cfModel,
            mode,
            thinkingLevel,
          });
        }
      } catch {
        // Try next Workers AI model
      }
    }
  }

  if (sawInvalidOrRestrictedKey) {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'INVALID_API_KEY',
        error: 'Gemini API key is invalid or restricted in Cloudflare Settings (GEMINI_API_KEY).',
      },
      403
    );
  }

  if ((sawRateLimit || lastStatus === 429) && !hasWorkersAi) {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'RATE_LIMITED_NO_WORKERS_AI',
        error:
          'Gemini free-tier limit reached. Add Cloudflare Workers AI binding (AI) in Settings for uninterrupted backup.',
      },
      429
    );
  }

  return jsonResponse(
    {
      ok: false,
      errorCode: sawRateLimit || lastStatus === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      error:
        sawRateLimit || lastStatus === 429
          ? 'Nova AI is receiving high traffic right now. Please tap Retry in a moment.'
          : 'Nova AI is temporarily busy. Please tap Retry in a moment.',
    },
    sawRateLimit || lastStatus === 429 ? 429 : 503
  );
}
