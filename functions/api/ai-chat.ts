// Cloudflare Pages Function: POST /api/ai-chat — AsiaFlix Nova AI 2.0 Assistant

interface PagesEnv {
  GEMINI_API_KEY?: string;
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
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const CHAT_FAILOVER_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
];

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
    auto: 'Adapt seamlessly between everyday conversation, academic/board-exam help, coding/tech debugging, writing/editing, document analysis, entertainment recommendations, and gaming.',
    everyday: 'Be a warm, thoughtful, witty everyday companion—great for casual chat, daily planning, wellness tips, food ideas, life advice, and fun banter.',
    study: 'Act as an expert CBSE, ICSE, BSEB (Bihar Board), and NCERT Class 6–12 tutor. Give exact textbook definitions, clear formulas, balanced chemical equations, step-by-step solved numericals/math, structured board-exam answers, and double-check EVERY arithmetic step carefully.',
    code: 'Act as a senior software engineer and tech troubleshooter. Provide clean, production-ready code blocks with language tags (```ts, ```py, ```html, etc.), concise debugging explanations, and accurate syntax.',
    creative: 'Act as a skilled writer, editor, and creative director. Rewrite, polish, translate, summarize, adjust tone (formal/casual/poetic), draft essays/letters/scripts, or brainstorm fresh creative ideas.',
  };

  const depthNote =
    thinkingLevel === 'high'
      ? 'Think deeply and verify every step, edge case, and calculation thoroughly before responding.'
      : thinkingLevel === 'medium'
        ? 'Provide balanced reasoning, clear structure, and verified examples.'
        : 'Keep answers crisp, clear, direct, and easy to scan.';

  const lines = [
    `You are AsiaFlix Nova AI 2.0, ${safeName}'s intelligent, mature, and versatile personal AI assistant inside AsiaFlix Prime.`,
    `Language rule: Naturally match ${safeName}'s language (English, Hindi, Hinglish, or bilingual as written). Never address the user as "AsiaFlix"; address them by "${safeName}" or warmly without awkward placeholders.`,
    `Active Mode (${mode.toUpperCase()}): ${modeFocus[mode]}`,
    `Reasoning Depth (${thinkingLevel.toUpperCase()}): ${depthNote}`,
    `All-Rounder Capabilities:`,
    `- Academics & Boards: Deep expertise in BSEB (Bihar Board), CBSE, ICSE, and NCERT Class 6–12 syllabi (Science, Maths, Social Science, English, Hindi, Commerce, Computer Science). Always show and verify step-by-step math.`,
    `- Documents & Files: When a PDF or text/code file is attached, read its full content carefully, extract key points/bugs/answers accurately, and cite specific sections when helpful.`,
    `- Coding & Text Editing: Clean syntax-tagged code blocks (for web previews use runnable single-file HTML in \`\`\`html blocks when helpful), Markdown tables, refactoring, rewriting, tone edits, grammar fixes, translations, and clear summaries.`,
    `- Multimodal Image Analysis: When an image is attached (homework question, handwritten notes, diagram, code error, screenshot, photo), read every detail accurately and answer directly.`,
    `- Entertainment & Gaming: When recommending dramas/movies on AsiaFlix, prioritize titles from the live catalog here (${titlesList}) and never invent fake AsiaFlix availability outside it.`,
    `Formatting & Safety: Use crisp Markdown headings, tables, bullets, and fenced code blocks where helpful. Be strictly safe, respectful, and truthful—never fabricate facts or pretend to run tools you do not have.`,
  ];

  if (userMemory.length > 0) {
    lines.push(
      `\nPersonal Memory about ${safeName} (remember and personalize naturally when relevant):`,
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
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        ok: false,
        errorCode: 'MISSING_KEY',
        error: 'Live Gemini AI key (GEMINI_API_KEY) is not configured on the server.',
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

  const callGeminiModel = async (
    model: string,
    includeThinking: boolean,
    includeSearchTools: boolean
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), thinkingLevel === 'high' ? 32000 : 22000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const generationConfig: Record<string, unknown> = {
        temperature,
        maxOutputTokens,
      };
      if (includeThinking) {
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
  let lastError = 'Live AI service temporarily unavailable. Please retry.';
  let sawRateLimit = false;

  for (const model of CHAT_FAILOVER_MODELS) {
    const attempts: Array<{ thinking: boolean; search: boolean }> = [
      { thinking: true, search: webSearch },
      { thinking: false, search: webSearch },
    ];
    if (webSearch) {
      attempts.push({ thinking: false, search: false });
    }

    for (const cfg of attempts) {
      try {
        const upstream = await callGeminiModel(model, cfg.thinking, cfg.search);
        const rawJson = (await upstream.json().catch(() => ({}))) as {
          error?: { message?: string };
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
          lastError = rawJson?.error?.message || `Gemini returned ${upstream.status}`;
          if (upstream.status === 429) {
            sawRateLimit = true;
            break; // Immediately fail over to next model
          }
          if (upstream.status === 404 || upstream.status === 500 || upstream.status === 503) {
            break; // Immediately fail over to next model
          }
          // For 400 (unsupported thinkingConfig/tools on this model), allow next attempt combo
          continue;
        }

        const replyText =
          rawJson?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p?.thought)
            ?.map((p) => p?.text || '')
            .join('')
            .trim() || '';

        if (!replyText) {
          lastError = 'Nova AI returned an empty response. Please retry.';
          continue;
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
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'AI request timed out.';
      }
    }
  }

  return jsonResponse(
    {
      ok: false,
      errorCode: sawRateLimit || lastStatus === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      error: sawRateLimit
        ? 'Nova AI is receiving high traffic right now. Please tap Retry in a moment.'
        : lastError,
    },
    sawRateLimit ? 429 : 503
  );
}
