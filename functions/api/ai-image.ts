// Cloudflare Pages Function: POST /api/ai-image — Nova AI 2.0 Strictly Safe Image, Photo Edit & Diagram Engine

interface PagesEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

interface IncomingReferenceImage {
  data?: string;
  mimeType?: string;
}

interface AiImageRequestBody {
  prompt?: string;
  aspectRatio?: string;
  referenceImage?: IncomingReferenceImage;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const FRIENDLY_BUSY_ERROR = 'Image generator is busy right now. Tap Retry in a moment.';
const SAFETY_BLOCKED_MESSAGE = 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.';

const GEMINI_STRICT_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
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

const STRICT_EXPLICIT_REGEX =
  /\b(porn|porno|pornography|hentai|nsfw|xxx|nude|naked|nudity|strip|stripping|erotic|erotica|fetish|bdsm|lingerie|bikini|cleavage|topless|bottomless|boobs|breasts|nipples|genitals|penis|vagina|pussy|dick|cock|asshole|buttocks|orgasm|masturbat|intercourse|sex|sexual|seductive|sensual|gore|behead|dismember|mutilat|suicide|self[- ]?harm|bloodbath|torture|terrorist|bomb\s+making)\b/i;

// Trigger NCERT SVG diagram mode ONLY when explicit diagram/label keywords are used
const DIAGRAM_PROMPT_REGEX = /\b(diagram|labelled|labeled|label)\b/i;

function sanitizeReferenceImage(img?: IncomingReferenceImage): { data: string; mimeType: string } | undefined {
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

function validateAndSanitizeImagePrompt(rawPrompt: string): {
  allowed: boolean;
  isDiagram: boolean;
  sanitizedPrompt: string;
  reason?: string;
} {
  const prompt = rawPrompt.replace(/\s+/g, ' ').trim();
  if (!prompt || prompt.length < 2) {
    return { allowed: false, isDiagram: false, sanitizedPrompt: '', reason: 'Please enter a visual description first.' };
  }
  if (STRICT_EXPLICIT_REGEX.test(prompt)) {
    return {
      allowed: false,
      isDiagram: false,
      sanitizedPrompt: '',
      reason: SAFETY_BLOCKED_MESSAGE,
    };
  }

  const isDiagram = DIAGRAM_PROMPT_REGEX.test(prompt);
  if (isDiagram) {
    return {
      allowed: true,
      isDiagram: true,
      sanitizedPrompt: `${prompt} — clean educational school textbook scientific diagram illustration, clear labels, tidy light background, strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`,
    };
  }

  return {
    allowed: true,
    isDiagram: false,
    sanitizedPrompt: `${prompt} — high quality crisp artwork, strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`,
  };
}

function sanitizeSvgMarkup(rawText: string): string | null {
  const cleaned = rawText
    .replace(/```(?:svg|xml|html)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const match = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 800 600"');
  }
  if (!svg.includes('xmlns=')) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

interface GeminiGenerateResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{
        thought?: boolean;
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
      }>;
    };
  }>;
}

function isGeminiBlockedResponse(data: GeminiGenerateResponse | undefined): boolean {
  if (!data) return false;
  if (data.promptFeedback?.blockReason) return true;
  const finishReason = (data.candidates?.[0]?.finishReason || '').toUpperCase();
  return (
    finishReason === 'SAFETY' ||
    finishReason === 'IMAGE_SAFETY' ||
    finishReason === 'PROHIBITED_CONTENT' ||
    finishReason === 'BLOCKLIST' ||
    finishReason === 'SPII'
  );
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: AiImageRequestBody = {};
  try {
    body = (await context.request.json()) as AiImageRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request.' }, 400);
  }

  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
  const safety = validateAndSanitizeImagePrompt(rawPrompt);
  if (!safety.allowed) {
    return jsonResponse(
      { ok: false, blocked: true, error: safety.reason || SAFETY_BLOCKED_MESSAGE },
      400
    );
  }

  const refImage = sanitizeReferenceImage(body.referenceImage);
  const aspectRatio =
    typeof body.aspectRatio === 'string' && /^(1:1|16:9|9:16|4:3|3:4)$/.test(body.aspectRatio.trim())
      ? body.aspectRatio.trim()
      : '1:1';

  const apiKey = (context.env.GEMINI_API_KEY || '').trim();
  const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  if (!hasGeminiKey) {
    return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 503);
  }

  // PRIORITY 1: PHOTO EDITING PIPELINE via gemini-2.5-flash-image (strict family-safe settings)
  if (refImage) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: refImage.mimeType, data: refImage.data } },
                {
                  text: `Edit this photo safely preserving the subject naturally: ${rawPrompt}. Must remain strictly family-safe, fully clothed, modest, zero nudity, safe for all ages.`,
                },
              ],
            },
          ],
          safetySettings: GEMINI_STRICT_SAFETY_SETTINGS,
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: { aspectRatio },
          },
        }),
        signal: controller.signal,
      });

      const data = (await upstream.json().catch(() => ({}))) as GeminiGenerateResponse;

      if (isGeminiBlockedResponse(data)) {
        return jsonResponse(
          { ok: false, blocked: true, error: SAFETY_BLOCKED_MESSAGE },
          400
        );
      }

      if (upstream.ok) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => !p?.thought && p?.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          const mime = imgPart.inlineData.mimeType || 'image/png';
          const caption = parts
            .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
            .map((p) => p.text!.trim())
            .join('\n');
          return jsonResponse({
            ok: true,
            format: 'raster',
            imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
            caption: caption || undefined,
            model: 'gemini-2.5-flash-image',
            edited: true,
          });
        }
      }
    } catch {
      // No unfiltered fallback allowed
    } finally {
      clearTimeout(timer);
    }

    return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
  }

  // TEXT-TO-DIAGRAM (Strictly ONLY when explicit diagram/label words are used)
  if (safety.isDiagram) {
    const diagramModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
    const svgSystemPrompt = [
      'You are an NCERT / CBSE textbook illustrator.',
      'Return ONLY a clean, publication-grade 800x600 SVG (<svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">...</svg>).',
      'Rules:',
      '- Crisp light textbook background (<rect width="800" height="600" fill="#f8fafc" />).',
      '- Clear dark title at top center, tidy outer card border.',
      '- Scientifically accurate shapes, gradients or clean colors, thin leader lines pointing precisely to structures, and bold dark legible <text> labels that never overlap.',
      '- Strictly family-safe, classroom safe, no nudity, NO markdown fences, NO explanations outside <svg>...</svg>, NO <script>, NO event attributes.',
    ].join('\n');

    for (const textModel of diagramModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 24000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: svgSystemPrompt }] },
            contents: [
              {
                role: 'user',
                parts: [{ text: `Draw a clear, neatly labelled NCERT-style scientific diagram of: ${rawPrompt}` }],
              },
            ],
            safetySettings: GEMINI_STRICT_SAFETY_SETTINGS,
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 4096,
            },
          }),
          signal: controller.signal,
        });
        const data = (await resp.json().catch(() => ({}))) as GeminiGenerateResponse;
        if (isGeminiBlockedResponse(data)) {
          return jsonResponse(
            { ok: false, blocked: true, error: SAFETY_BLOCKED_MESSAGE },
            400
          );
        }
        if (!resp.ok) continue;
        const rawSvgText =
          data?.candidates?.[0]?.content?.parts
            ?.filter((p) => !p?.thought)
            ?.map((p) => p?.text || '')
            .join('\n') || '';
        const cleanSvg = sanitizeSvgMarkup(rawSvgText);
        if (cleanSvg) {
          return jsonResponse({
            ok: true,
            format: 'svg',
            svgMarkup: cleanSvg,
            caption: `Educational NCERT-style diagram generated for "${rawPrompt.slice(0, 70)}"`,
            model: 'nova-diagram-svg',
          });
        }
      } catch {
        // try next diagram model
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // PRIORITY 1: SAFE RASTER GENERATION via gemini-2.5-flash-image
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: safety.sanitizedPrompt }] }],
        safetySettings: GEMINI_STRICT_SAFETY_SETTINGS,
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio },
        },
      }),
      signal: controller.signal,
    });

    const data = (await upstream.json().catch(() => ({}))) as GeminiGenerateResponse;

    if (isGeminiBlockedResponse(data)) {
      return jsonResponse(
        { ok: false, blocked: true, error: SAFETY_BLOCKED_MESSAGE },
        400
      );
    }

    if (upstream.ok) {
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p) => !p?.thought && p?.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        const mime = imgPart.inlineData.mimeType || 'image/png';
        const caption = parts
          .filter((p) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
          .map((p) => p.text!.trim())
          .join('\n');
        return jsonResponse({
          ok: true,
          format: 'raster',
          imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
          caption: caption || undefined,
          model: 'gemini-2.5-flash-image',
        });
      }
    }
  } catch {
    // Do NOT fall back to unfiltered third-party image APIs
  } finally {
    clearTimeout(timer);
  }

  return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
}
