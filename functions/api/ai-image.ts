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

// Trigger NCERT SVG diagram mode ONLY when explicit diagram/educational illustration keywords are used
const DIAGRAM_PROMPT_REGEX =
  /\b(diagram|labelled|labeled|label|human body|anatomy|cell|heart|brain|digestive|respiratory|photosynthesis|water cycle|wave|circuit|solar system|flowchart|structure|cycle)\b/i;

function getPollinationsDimensions(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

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

  // PRIORITY 1: PHOTO EDITING PIPELINE via Gemini image models (strict family-safe settings)
  if (refImage) {
    if (!hasGeminiKey) {
      return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 503);
    }
    const editModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
    for (const editModel of editModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${editModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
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
              model: editModel,
              edited: true,
            });
          }
        }
      } catch {
        // try next edit model; never forward reference photos to third-party fallbacks
      } finally {
        clearTimeout(timer);
      }
    }

    return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
  }

  // TEXT-TO-DIAGRAM (Strictly ONLY when explicit diagram/educational keywords are used)
  if (hasGeminiKey && safety.isDiagram) {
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
              maxOutputTokens: 8192,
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

  // PRIORITY 1 & 2: SAFE RASTER GENERATION via Gemini Image models
  if (hasGeminiKey) {
    const rasterModels = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
    for (const rasterModel of rasterModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${rasterModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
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
              model: rasterModel,
            });
          }
        }
      } catch {
        // continue to next safe model
      } finally {
        clearTimeout(timer);
      }
    }

    // PRIORITY 3: SAFE RASTER GENERATION via Imagen 3
    const imagenController = new AbortController();
    const imagenTimer = setTimeout(() => imagenController.abort(), 28000);
    try {
      const imagenEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`;
      const imagenResp = await fetch(imagenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt: safety.sanitizedPrompt }],
          parameters: {
            sampleCount: 1,
            aspectRatio,
            safetySetting: 'block_low_and_above',
          },
        }),
        signal: imagenController.signal,
      });

      const imagenData = (await imagenResp.json().catch(() => ({}))) as {
        error?: { message?: string };
        predictions?: Array<{
          bytesBase64Encoded?: string;
          mimeType?: string;
          raiFilteredReason?: string;
        }>;
      };

      const errMsg = (imagenData?.error?.message || '').toLowerCase();
      const raiReason = imagenData?.predictions?.[0]?.raiFilteredReason;
      if (raiReason || /safety|blocked|prohibited|policy|nsfw/i.test(errMsg)) {
        return jsonResponse(
          { ok: false, blocked: true, error: SAFETY_BLOCKED_MESSAGE },
          400
        );
      }

      const b64 = imagenData?.predictions?.[0]?.bytesBase64Encoded;
      if (imagenResp.ok && b64) {
        const mime = imagenData.predictions?.[0]?.mimeType || 'image/png';
        return jsonResponse({
          ok: true,
          format: 'raster',
          imageDataUrl: `data:${mime};base64,${b64}`,
          model: 'imagen-3.0-generate-002',
        });
      }
    } catch {
      // continue to safe fallback
    } finally {
      clearTimeout(imagenTimer);
    }
  }

  // PRIORITY 4: ZERO-FAIL FAMILY-SAFE FALLBACK (strictly after passing local safety filter & never on Gemini safety blocks)
  const { width, height } = getPollinationsDimensions(aspectRatio);
  const safeFallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(safety.sanitizedPrompt)}?width=${width}&height=${height}&nologo=true&safe=true`;
  const fbController = new AbortController();
  const fbTimer = setTimeout(() => fbController.abort(), 22000);
  try {
    const fbResp = await fetch(safeFallbackUrl, {
      method: 'GET',
      signal: fbController.signal,
    });
    const contentType = (fbResp.headers.get('content-type') || '').toLowerCase();
    if (fbResp.ok && contentType.startsWith('image/')) {
      const arrBuf = await fbResp.arrayBuffer();
      if (arrBuf.byteLength >= 512) {
        const mime = contentType.split(';')[0] || 'image/jpeg';
        return jsonResponse({
          ok: true,
          format: 'raster',
          imageDataUrl: `data:${mime};base64,${arrayBufferToBase64(arrBuf)}`,
          model: 'nova-safe-fallback',
        });
      }
    }
  } catch {
    // exhausted all tiers
  } finally {
    clearTimeout(fbTimer);
  }

  return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
}
