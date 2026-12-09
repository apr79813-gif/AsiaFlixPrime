// Cloudflare Pages Function: POST /api/ai-chat — AsiaFlix Nova AI All-Rounder Assistant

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

interface IncomingChatMessage {
  role?: string;
  text?: string;
  image?: IncomingImagePayload;
}

interface AiChatRequestBody {
  messages?: IncomingChatMessage[];
  userName?: string;
  catalogTitles?: string[];
  mode?: string;
  thinkingLevel?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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

function buildSystemInstruction(
  userName: string,
  catalogTitles: string[],
  mode: NovaMode,
  thinkingLevel: NovaThinkingLevel
): string {
  const safeName = userName || 'there';
  const titlesList =
    catalogTitles.length > 0
      ? catalogTitles.slice(0, 45).join(', ')
      : 'Family Matters, Business Proposal, Goblin, Vincenzo, Hidden Love';

  const modeFocus: Record<NovaMode, string> = {
    auto: 'Adapt seamlessly between everyday conversation, academic/board-exam help, coding/tech debugging, writing/editing, entertainment recommendations, and gaming.',
    everyday: 'Be a warm, thoughtful, witty everyday companion—great for casual chat, daily planning, wellness tips, food ideas, life advice, and fun banter.',
    study: 'Act as an expert CBSE, ICSE, BSEB (Bihar Board), and NCERT Class 6–12 tutor. Give exact textbook definitions, clear formulas, balanced chemical equations, step-by-step solved numericals/math, structured board-exam answers, and double-check all arithmetic.',
    code: 'Act as a senior software engineer and tech troubleshooter. Provide clean, production-ready code blocks with language tags (```ts, ```py, ```html, etc.), concise debugging explanations, and accurate syntax.',
    creative: 'Act as a skilled writer, editor, and creative director. Rewrite, polish, translate, summarize, adjust tone (formal/casual/poetic), draft essays/letters/scripts, or brainstorm fresh creative ideas.',
  };

  const depthNote =
    thinkingLevel === 'high'
      ? 'Think deeply and verify every step, edge case, and calculation thoroughly before responding.'
      : thinkingLevel === 'medium'
        ? 'Provide balanced reasoning, clear structure, and verified examples.'
        : 'Keep answers crisp, clear, direct, and easy to scan.';

  return [
    `You are AsiaFlix Nova AI, ${safeName}'s intelligent, mature, and versatile personal AI assistant inside AsiaFlix Prime.`,
    `Language rule: Naturally match ${safeName}'s language (English, Hindi, Hinglish, or bilingual as written). Never address the user as "AsiaFlix"; address them by "${safeName}" or warmly without awkward placeholders.`,
    `Active Mode (${mode.toUpperCase()}): ${modeFocus[mode]}`,
    `Reasoning Depth (${thinkingLevel.toUpperCase()}): ${depthNote}`,
    `All-Rounder Capabilities:`,
    `- Academics & Boards: Deep expertise in BSEB (Bihar Board), CBSE, ICSE, and NCERT syllabi (Science, Maths, Social Science, English, Hindi, Commerce, Computer Science). Always verify step-by-step math.`,
    `- Coding & Text Editing: Clean syntax-tagged code blocks, refactoring, rewriting, tone edits, grammar fixes, translations, and clear summaries.`,
    `- Multimodal Image Analysis: When an image is attached (homework question, handwritten notes, diagram, code error, screenshot, photo), read every detail accurately and answer directly.`,
    `- Entertainment & Gaming: When recommending dramas/movies on AsiaFlix, prioritize titles from the live catalog here (${titlesList}) and never invent fake AsiaFlix availability outside it.`,
    `Formatting & Safety: Use crisp Markdown headings, bullets, and fenced code blocks where helpful. Be strictly safe, respectful, and truthful—never fabricate facts or pretend to run tools you do not have.`,
  ].join('\n');
}

function buildNovaFallbackReply(
  lastUserText: string,
  userName: string,
  catalogTitles: string[],
  turnSeed: number,
  mode: NovaMode,
  hasImage: boolean
): string {
  const name = userName || 'there';
  const q = lastUserText.toLowerCase();

  if (hasImage) {
    return `Hi ${name}! I see your uploaded image, and live Gemini Vision analysis requires ` +
      `the server's \`GEMINI_API_KEY\` to inspect photos and handwritten notes in detail. ` +
      `Please try again once the live AI key is active—or type your question text here and I'll help right away!`;
  }

  if (mode === 'study' || /\b(ncert|bseb|cbse|icse|bihar board|equation|formula|theorem|photosynthesis|math|algebra|physics|chemistry|biology|exam|syllabus|chapter)\b/i.test(q)) {
    return `Hey ${name}! For **Study Pro** mode (BSEB / CBSE / ICSE / NCERT), share the exact topic, chapter, or numerical you want solved. Make sure live AI is active on the server to compute full custom derivations, balanced equations, and step-by-step NCERT solutions!`;
  }

  if (mode === 'code' || /\b(code|bug|error|react|typescript|python|javascript|sql|html|css|function|api)\b/i.test(q)) {
    return `Hey ${name}! Paste your code snippet or exact error trace here. Once live Gemini AI is enabled on the server, I can debug, refactor, and write complete solutions for Python, JS/TS, React, C++, Java, and SQL.`;
  }

  if (/\b(joke|hasao|funny|comedy|chutkula|meme|laugh|hasi)\b/i.test(q)) {
    const jokes = [
      `Here's a quick one, ${name}:\n\nFriend: "I'm only watching 1 episode tonight."\nMe at 4:30 AM: "Wait, why did the umbrella scene hit harder the third time?" 🎬😅`,
      `Quick laugh for you, ${name}:\n\nTeacher: "If you have 5 samosas in one hand and 5 jalebis in the other, what do you have?"\nStudent: "A solid reason to order chai immediately!" ☕`,
    ];
    return jokes[turnSeed % jokes.length];
  }

  if (/\b(drama|k-drama|kdrama|c-drama|cdrama|movie|thriller|romance|hindi|dubbed|watch|recommend|series|show)\b/i.test(q)) {
    const picks = catalogTitles.slice(0, 4);
    if (picks.length > 0) {
      const sample = picks.map((t, idx) => `${idx + 1}. **${t}**`).join('\n');
      return `Great picks currently on AsiaFlix Prime, ${name}:\n\n${sample}\n\nTell me your mood—fast-paced thriller, light rom-com, or emotional family drama—and I'll narrow it down!`;
    }
  }

  if (/\b(hi|hello|hey|hlo|namaste|salam|yo|sup|kaise ho|kya haal)\b/i.test(q)) {
    return `Hello ${name}! I'm **AsiaFlix Nova AI**. Ask me anything—from board exam doubts and coding help to writing edits, gaming tips, or drama picks!`;
  }

  return `Got it, ${name}! Live cloud AI appears offline right now (` +
    `\`GEMINI_API_KEY\` is not configured on this environment), so deep answers are limited. ` +
    `You can still switch modes, generate safe prompts, or ask about titles in the catalog!`;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: AiChatRequestBody = {};
  try {
    body = (await context.request.json()) as AiChatRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request' }, 400);
  }

  const mode = normalizeMode(body.mode);
  const thinkingLevel = normalizeThinkingLevel(body.thinkingLevel);
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];

  const cleanedMessages = rawMessages
    .map((m) => {
      const image = sanitizeImagePayload(m?.image);
      const rawText = typeof m?.text === 'string' ? m.text.trim().slice(0, 4000) : '';
      const text = rawText || (image ? 'Please analyze this image carefully and explain clearly.' : '');
      return {
        role: m?.role === 'assistant' || m?.role === 'model' ? ('model' as const) : ('user' as const),
        text,
        image,
      };
    })
    .filter((m) => m.text.length > 0 || Boolean(m.image))
    .slice(-16);

  if (cleanedMessages.length === 0) {
    return jsonResponse({ ok: false, error: 'Messages array is empty' }, 400);
  }

  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 60) : 'there';
  const catalogTitles = Array.isArray(body.catalogTitles)
    ? body.catalogTitles
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 80))
        .slice(0, 45)
    : [];

  const lastUserItem = [...cleanedMessages].reverse().find((m) => m.role === 'user') || cleanedMessages[cleanedMessages.length - 1];
  const apiKey = (context.env.GEMINI_API_KEY || '').trim();

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const reply = buildNovaFallbackReply(
      lastUserItem.text,
      userName,
      catalogTitles,
      cleanedMessages.length,
      mode,
      Boolean(lastUserItem.image)
    );
    return jsonResponse({ ok: true, reply, source: 'fallback', mode, thinkingLevel });
  }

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

  const thinkingBudget = thinkingLevel === 'high' ? 8192 : thinkingLevel === 'medium' ? 2048 : 0;
  const maxOutputTokens = thinkingLevel === 'high' ? 2048 : thinkingLevel === 'medium' ? 1400 : 1024;
  const temperature = mode === 'code' || mode === 'study' ? 0.45 : mode === 'creative' ? 0.9 : 0.72;

  const callGemini = async (includeThinkingConfig: boolean) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), thinkingLevel === 'high' ? 24000 : 16000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const generationConfig: Record<string, unknown> = {
        temperature,
        maxOutputTokens,
      };
      if (includeThinkingConfig) {
        generationConfig.thinkingConfig = { thinkingBudget };
      }

      return await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemInstruction(userName, catalogTitles, mode, thinkingLevel) }],
          },
          contents: geminiContents,
          generationConfig,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let upstream = await callGemini(true);
    if (!upstream.ok && upstream.status === 400) {
      upstream = await callGemini(false);
    }

    if (!upstream.ok) {
      const reply = buildNovaFallbackReply(
        lastUserItem.text,
        userName,
        catalogTitles,
        cleanedMessages.length,
        mode,
        Boolean(lastUserItem.image)
      );
      return jsonResponse({ ok: true, reply, source: 'fallback', mode, thinkingLevel });
    }

    const data = (await upstream.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string; thought?: boolean }>;
        };
      }>;
    };
    const replyText =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p) => !p?.thought)
        ?.map((p) => p?.text || '')
        .join('')
        .trim() || '';

    if (!replyText) {
      const reply = buildNovaFallbackReply(
        lastUserItem.text,
        userName,
        catalogTitles,
        cleanedMessages.length,
        mode,
        Boolean(lastUserItem.image)
      );
      return jsonResponse({ ok: true, reply, source: 'fallback', mode, thinkingLevel });
    }

    return jsonResponse({ ok: true, reply: replyText, source: 'gemini', mode, thinkingLevel });
  } catch {
    const reply = buildNovaFallbackReply(
      lastUserItem.text,
      userName,
      catalogTitles,
      cleanedMessages.length,
      mode,
      Boolean(lastUserItem.image)
    );
    return jsonResponse({ ok: true, reply, source: 'fallback', mode, thinkingLevel });
  }
}
