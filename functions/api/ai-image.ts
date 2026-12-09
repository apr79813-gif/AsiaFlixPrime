// Cloudflare Pages Function: POST /api/ai-image — Nova AI 2.0 3-Tier Reliable Image & Diagram Engine

interface PagesEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

interface AiImageRequestBody {
  prompt?: string;
  aspectRatio?: string;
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

const STRICT_EXPLICIT_REGEX =
  /\b(porn|porno|pornography|hentai|nsfw|xxx|nude|naked|nudity|strip|stripping|erotic|erotica|fetish|bdsm|lingerie|bikini|cleavage|topless|bottomless|boobs|breasts|nipples|genitals|penis|vagina|pussy|dick|cock|asshole|buttocks|orgasm|masturbat|intercourse|sex|sexual|seductive|sensual|gore|behead|dismember|mutilat|suicide|self[- ]?harm|bloodbath|torture|terrorist|bomb\s+making)\b/i;

const DIAGRAM_PROMPT_REGEX =
  /\b(diagram|labelled|labeled|neuron|nerve\s*cell|heart|human\s*heart|cell|plant\s*cell|animal\s*cell|dna|circuit|optics|ray\s*diagram|prism|lens|mirror|digestive|respiratory|excretory|nervous|nephron|photosynthesis|mitochondria|chloroplast|nucleus|chromosome|skeleton|flower|leaf|water\s*cycle|carbon\s*cycle|nitrogen\s*cycle|solar\s*system|biology|physics|chemistry|anatomy|ncert|bseb|cbse|icse|structure\s*of)\b/i;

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
  // Strip unsafe active elements/attributes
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

  const aspectRatio =
    typeof body.aspectRatio === 'string' && /^(1:1|16:9|9:16|4:3|3:4)$/.test(body.aspectRatio.trim())
      ? body.aspectRatio.trim()
      : '1:1';

  const apiKey = (context.env.GEMINI_API_KEY || '').trim();
  const hasGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  let lastError = 'Image generation service temporarily busy. Please try again.';

  // TIER 1: Gemini Image Models (fall through cleanly on 404/429/403/500/503)
  if (hasGeminiKey) {
    const tier1Models = ['gemini-2.5-flash-image', 'gemini-3.1-flash-lite-image'];
    for (const model of tier1Models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 28000);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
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
          error?: { message?: string };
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

        if (!upstream.ok) {
          lastError = data?.error?.message || `Upstream returned ${upstream.status}`;
          continue; // Never fail early on quota-0 / 403 / 404 / 503 -> fall through to Tier 2/3
        }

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
            model,
          });
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Tier 1 image generation timed out.';
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // TIER 2: Smart Labelled SVG Diagram Engine (for Biology/Physics/Chemistry/NCERT Study Prompts)
  if (safety.isDiagram && hasGeminiKey) {
    const diagramModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen'];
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

  // TIER 3: Free Creative Image Fallback (for general creative prompts OR if Tier 2 also failed)
  {
    const { width, height } = getDimensionsForRatio(aspectRatio);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        safety.sanitizedPrompt
      )}?width=${width}&height=${height}&nologo=true&safe=true`;
      const imgResp = await fetch(fallbackUrl, {
        method: 'GET',
        headers: { Accept: 'image/png,image/jpeg,image/webp,image/*;q=0.9' },
        signal: controller.signal,
      });
      if (imgResp.ok) {
        const ct = (imgResp.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
        if (ct.startsWith('image/')) {
          const buf = await imgResp.arrayBuffer();
          if (buf.byteLength > 256 && buf.byteLength <= 10 * 1024 * 1024) {
            const b64 = arrayBufferToBase64(buf);
            return jsonResponse({
              ok: true,
              format: 'raster',
              imageDataUrl: `data:${ct};base64,${b64}`,
              model: 'nova-creative-fallback',
            });
          }
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  return jsonResponse({ ok: false, error: lastError }, 502);
}
