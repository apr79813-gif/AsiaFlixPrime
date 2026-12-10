// Cloudflare Pages Function: POST /api/ai-image — Nova AI 2.0 Safe Unlimited Image, Photo Edit & Diagram Engine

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

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

async function resolveWorkersAiImageDataUrl(result: unknown): Promise<string | null> {
  if (!result) return null;
  if (typeof result === 'object' && result !== null && 'image' in result && typeof (result as { image?: unknown }).image === 'string') {
    const b64 = (result as { image: string }).image.trim();
    if (b64.startsWith('data:image/')) return b64;
    if (b64.length > 64) return `data:image/png;base64,${b64}`;
  }
  if (result instanceof ArrayBuffer && result.byteLength > 256) {
    return `data:image/png;base64,${arrayBufferToBase64(result)}`;
  }
  if (ArrayBuffer.isView(result) && result.byteLength > 256) {
    const view = new Uint8Array(result.buffer, result.byteOffset, result.byteLength);
    const copy = new Uint8Array(view.byteLength);
    copy.set(view);
    return `data:image/png;base64,${arrayBufferToBase64(copy.buffer)}`;
  }
  if (result instanceof Response) {
    const buf = await result.arrayBuffer();
    if (buf.byteLength > 256) {
      return `data:image/png;base64,${arrayBufferToBase64(buf)}`;
    }
    return null;
  }
  if (typeof (result as ReadableStream<Uint8Array>)?.getReader === 'function') {
    const reader = (result as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
        if (total > 10 * 1024 * 1024) break;
      }
    }
    if (total > 256) {
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      return `data:image/png;base64,${arrayBufferToBase64(merged.buffer)}`;
    }
  }
  return null;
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
      reason: 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.',
    };
  }

  const isDiagram = DIAGRAM_PROMPT_REGEX.test(prompt);
  if (isDiagram) {
    return {
      allowed: true,
      isDiagram: true,
      sanitizedPrompt: `${prompt} — clean educational school textbook scientific diagram illustration, clear labels, tidy light background, strictly non-explicit and classroom safe.`,
    };
  }

  return {
    allowed: true,
    isDiagram: false,
    sanitizedPrompt: `${prompt} — high quality, tasteful, family-safe illustration.`,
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

function getDimensionsForRatio(ratio: string): { width: number; height: number } {
  switch (ratio) {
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

async function generateViaWorkersAiFlux(env: PagesEnv, prompt: string): Promise<string | null> {
  if (!env.AI || typeof env.AI.run !== 'function') return null;
  try {
    const output = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
      prompt,
      num_steps: 4,
    });
    return await resolveWorkersAiImageDataUrl(output);
  } catch {
    return null;
  }
}

async function generateViaPollinations(prompt: string, aspectRatio: string): Promise<string | null> {
  const { width, height } = getDimensionsForRatio(aspectRatio);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt
    )}?width=${width}&height=${height}&model=flux&nologo=true&private=true&safe=true`;
    const imgResp = await fetch(fallbackUrl, {
      method: 'GET',
      headers: { Accept: 'image/png,image/jpeg,image/webp,image/*;q=0.9' },
      signal: controller.signal,
    });
    if (!imgResp.ok) return null;
    const ct = (imgResp.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!ct.startsWith('image/')) return null;
    const buf = await imgResp.arrayBuffer();
    if (buf.byteLength <= 256 || buf.byteLength > 10 * 1024 * 1024) return null;
    return `data:${ct};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
      { ok: false, blocked: true, error: safety.reason || 'Prompt blocked by safety filter.' },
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

  // PHOTO EDITING PIPELINE (when referenceImage is uploaded)
  if (refImage) {
    if (hasGeminiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 28000);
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
                  { text: `Edit this photo safely according to these instructions, preserving the subject naturally: ${rawPrompt}` },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ['TEXT', 'IMAGE'],
              imageConfig: { aspectRatio },
            },
          }),
          signal: controller.signal,
        });

        const data = (await upstream.json().catch(() => ({}))) as {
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
        };

        if (data?.candidates?.[0]?.finishReason === 'SAFETY') {
          return jsonResponse(
            { ok: false, blocked: true, error: 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.' },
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
        // Fall through to Vision-guided re-render
      } finally {
        clearTimeout(timer);
      }

      // Vision Fallback: Describe uploaded photo + edits -> render via Workers AI Flux or Pollinations
      const visionController = new AbortController();
      const visionTimer = setTimeout(() => visionController.abort(), 20000);
      try {
        const visionEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
        const visionResp = await fetch(visionEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType: refImage.mimeType, data: refImage.data } },
                  {
                    text: `Write a single concise, family-safe image generation prompt (max 90 words) describing the person/subject, pose, outfit, and scene from this photo with the following edit applied: "${rawPrompt}". Return ONLY the visual prompt text.`,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0.4, maxOutputTokens: 220 },
          }),
          signal: visionController.signal,
        });
        if (visionResp.ok) {
          const vData = (await visionResp.json().catch(() => ({}))) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const describedPrompt =
            vData?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join(' ').trim() || '';
          if (describedPrompt && !STRICT_EXPLICIT_REGEX.test(describedPrompt)) {
            const fluxUrl = await generateViaWorkersAiFlux(context.env, describedPrompt);
            if (fluxUrl) {
              return jsonResponse({
                ok: true,
                format: 'raster',
                imageDataUrl: fluxUrl,
                model: 'workers-ai-flux-edit',
                edited: true,
              });
            }
            const pollinationsUrl = await generateViaPollinations(describedPrompt, aspectRatio);
            if (pollinationsUrl) {
              return jsonResponse({
                ok: true,
                format: 'raster',
                imageDataUrl: pollinationsUrl,
                model: 'nova-creative-edit',
                edited: true,
              });
            }
          }
        }
      } catch {
        // Fall through
      } finally {
        clearTimeout(visionTimer);
      }
    }

    // Final photo edit fallback if Gemini unavailable
    const fallbackFlux = await generateViaWorkersAiFlux(context.env, safety.sanitizedPrompt);
    if (fallbackFlux) {
      return jsonResponse({
        ok: true,
        format: 'raster',
        imageDataUrl: fallbackFlux,
        model: 'workers-ai-flux',
        edited: true,
      });
    }
    const fallbackPollinations = await generateViaPollinations(safety.sanitizedPrompt, aspectRatio);
    if (fallbackPollinations) {
      return jsonResponse({
        ok: true,
        format: 'raster',
        imageDataUrl: fallbackPollinations,
        model: 'nova-creative-fallback',
        edited: true,
      });
    }

    return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
  }

  // TEXT-TO-DIAGRAM (ONLY when explicit diagram/label words are used)
  if (safety.isDiagram && hasGeminiKey) {
    const diagramModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
    const svgSystemPrompt = [
      'You are an NCERT / CBSE textbook illustrator.',
      'Return ONLY a clean, publication-grade 800x600 SVG (<svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">...</svg>).',
      'Rules:',
      '- Crisp light textbook background (<rect width="800" height="600" fill="#f8fafc" />).',
      '- Clear dark title at top center, tidy outer card border.',
      '- Scientifically accurate shapes, gradients or clean colors, thin leader lines pointing precisely to structures, and bold dark legible <text> labels that never overlap.',
      '- Strictly NO markdown fences, NO explanations outside <svg>...</svg>, NO <script>, NO event attributes.',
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
            contents: [{ role: 'user', parts: [{ text: `Draw a clear, neatly labelled NCERT-style scientific diagram of: ${rawPrompt}` }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 4096,
            },
          }),
          signal: controller.signal,
        });
        if (!resp.ok) continue;
        const data = (await resp.json().catch(() => ({}))) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
        };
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

  // RASTER PRIORITY 1: Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
  const workersAiImg = await generateViaWorkersAiFlux(context.env, safety.sanitizedPrompt);
  if (workersAiImg) {
    return jsonResponse({
      ok: true,
      format: 'raster',
      imageDataUrl: workersAiImg,
      model: '@cf/black-forest-labs/flux-1-schnell',
    });
  }

  // RASTER PRIORITY 2: Gemini Image Model
  if (hasGeminiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: safety.sanitizedPrompt }] }],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: { aspectRatio },
          },
        }),
        signal: controller.signal,
      });

      const data = (await upstream.json().catch(() => ({}))) as {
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
      };

      if (data?.candidates?.[0]?.finishReason === 'SAFETY') {
        return jsonResponse(
          {
            ok: false,
            blocked: true,
            error: 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.',
          },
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
      // Fall through cleanly to Priority 3
    } finally {
      clearTimeout(timer);
    }
  }

  // RASTER PRIORITY 3: Free Creative Image Fallback (Pollinations Flux)
  const pollinationsImg = await generateViaPollinations(safety.sanitizedPrompt, aspectRatio);
  if (pollinationsImg) {
    return jsonResponse({
      ok: true,
      format: 'raster',
      imageDataUrl: pollinationsImg,
      model: 'nova-creative-fallback',
    });
  }

  return jsonResponse({ ok: false, error: FRIENDLY_BUSY_ERROR }, 502);
}
