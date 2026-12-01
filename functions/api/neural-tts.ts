// Cloudflare Pages Function: Keyless TTS Endpoint with X-TTS-Provider Header

interface PagesContext {
  request: Request;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Expose-Headers': 'X-TTS-Provider',
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  try {
    const reqUrl = new URL(context.request.url);
    const rawText = (reqUrl.searchParams.get('text') || '').trim();
    if (!rawText) {
      return new Response(JSON.stringify({ error: 'Missing text' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const cleanText = rawText
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);

    const rawLang = (reqUrl.searchParams.get('lang') || 'hi').trim();
    const rawPersona = (reqUrl.searchParams.get('persona') || 'auto').trim().toLowerCase();
    const rawEmotion = (reqUrl.searchParams.get('emotion') || 'calm').trim().toLowerCase();
    const rawGender = (reqUrl.searchParams.get('gender') || 'female').trim().toLowerCase();
    const rawRate = parseFloat(reqUrl.searchParams.get('rate') || '1.0');
    const rawPitch = parseFloat(reqUrl.searchParams.get('pitch') || '1.0');
    const emotionRateFactor =
      rawEmotion === 'sad' || rawEmotion === 'romantic'
        ? 0.92
        : rawEmotion === 'angry' || rawEmotion === 'excited'
        ? 1.08
        : 1.0;
    const clampedRate = Number.isFinite(rawRate) ? Math.min(1.45, Math.max(0.75, rawRate * emotionRateFactor)) : 1.0;
    const clampedPitch = Number.isFinite(rawPitch) ? Math.min(1.35, Math.max(0.75, rawPitch)) : 1.0;
    const baseLang = rawLang.split('-')[0].toLowerCase();
    const tl = rawLang.toLowerCase().startsWith('zh')
      ? 'zh-CN'
      : baseLang === 'mai' || baseLang === 'bho' || baseLang === 'hinglish'
        ? 'hi'
        : baseLang || 'hi';

    // Prefer fast, clean sentence chunk for natural TTS speed modulated by emotion
    const ttsspeed = clampedRate >= 1.1 ? '1.0' : clampedRate <= 0.88 ? '0.88' : '0.96';
    const gtxUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
      tl
    )}&ttsspeed=${ttsspeed}&q=${encodeURIComponent(cleanText)}`;

    const upstream = await fetch(gtxUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
      },
    });

    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: `TTS upstream ${upstream.status}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const buffer = await upstream.arrayBuffer();
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-TTS-Provider': 'gtx',
        'X-TTS-Persona': `${rawPersona}:${rawGender}:${clampedPitch.toFixed(2)}`,
        'X-TTS-Emotion': rawEmotion,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'X-TTS-Provider, X-TTS-Persona, X-TTS-Emotion',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Internal TTS error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}
