// Cloudflare Pages Function: POST /api/ai-image — Safe AsiaFlix Nova AI Image Generation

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

const EDUCATIONAL_DIAGRAM_REGEX =
  /\b(plant\s*cell|animal\s*cell|human\s*heart|digestive\s*system|respiratory\s*system|nervous\s*system|excretory\s*system|nephron|neuron|photosynthesis|mitochondria|chloroplast|nucleus|dna|chromosome|skeleton|flower\s*parts|leaf\s*cross|water\s*cycle|carbon\s*cycle|solar\s*system|ncert|bseb|cbse|icse|biology|anatomy|diagram|labelled|labeled)\b/i;

function validateAndSanitizeImagePrompt(rawPrompt: string): {
  allowed: boolean;
  sanitizedPrompt: string;
  reason?: string;
} {
  const prompt = rawPrompt.replace(/\s+/g, ' ').trim();
  if (!prompt || prompt.length < 2) {
    return { allowed: false, sanitizedPrompt: '', reason: 'Please enter a visual description first.' };
  }
  if (STRICT_EXPLICIT_REGEX.test(prompt)) {
    return {
      allowed: false,
      sanitizedPrompt: '',
      reason: 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.',
    };
  }

  if (EDUCATIONAL_DIAGRAM_REGEX.test(prompt)) {
    return {
      allowed: true,
      sanitizedPrompt: `${prompt} — clean educational school textbook scientific diagram illustration, clear labels, tidy light background, strictly non-explicit and classroom safe.`,
    };
  }

  return {
    allowed: true,
    sanitizedPrompt: `${prompt} — high quality, tasteful, family-safe illustration.`,
  };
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

  const apiKey = (context.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        ok: false,
        error: 'AI image generation service is not configured on the server (`GEMINI_API_KEY` missing).',
      },
      503
    );
  }

  const aspectRatio =
    typeof body.aspectRatio === 'string' && /^(1:1|16:9|9:16|4:3|3:4)$/.test(body.aspectRatio.trim())
      ? body.aspectRatio.trim()
      : '1:1';

  const modelsToTry = ['gemini-3.1-flash-lite-image', 'gemini-2.5-flash-image'];
  let lastError = 'Image generation failed. Please refine your prompt and try again.';

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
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
        error?: { message?: string; status?: string };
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
        const msg = data?.error?.message || `Upstream returned ${upstream.status}`;
        if (upstream.status === 404 || /not found/i.test(msg)) {
          lastError = msg;
          continue;
        }
        return jsonResponse({ ok: false, error: msg }, upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502);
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
          imageDataUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
          caption: caption || undefined,
          model,
        });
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
      lastError = 'No image was returned for that prompt. Try describing it clearly.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Image request timed out.';
    } finally {
      clearTimeout(timer);
    }
  }

  return jsonResponse({ ok: false, error: lastError }, 502);
}
