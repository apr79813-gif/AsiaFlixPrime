// Cloudflare Pages Function: POST /api/ai-chat — AsiaFlix Nova Personal AI Friend

interface PagesEnv {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

interface IncomingChatMessage {
  role?: string;
  text?: string;
}

interface AiChatRequestBody {
  messages?: IncomingChatMessage[];
  userName?: string;
  catalogTitles?: string[];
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

function buildSystemInstruction(userName: string, catalogTitles: string[]): string {
  const safeName = userName || 'Dost';
  const titlesList = catalogTitles.length > 0
    ? catalogTitles.slice(0, 40).join(', ')
    : 'Family Matters, Business Proposal, Goblin, Vincenzo, Hidden Love';

  return [
    `You are AsiaFlix Nova, ${safeName}'s warm, witty, supportive, and genuinely friendly personal AI companion inside the AsiaFlix Prime app.`,
    `Always match ${safeName}'s language naturally: if they write in Hinglish, reply in natural conversational Hinglish; if in pure Hindi, reply in Hindi; if in English, reply in warm natural English.`,
    `You can chat normally about anything in life—their day, mood, studies, work, dreams, music, food—tell hilarious clean jokes, hype them up when they feel low, and recommend awesome K-Dramas, C-Dramas, or Asian movies.`,
    `When recommending dramas or movies, prioritize titles from the live AsiaFlix catalog here: ${titlesList}. Do not invent fake availability outside this list when claiming something is streaming on AsiaFlix.`,
    `Keep replies conversational, human-like, engaging (1–3 crisp paragraphs), and safe for all ages. Use emojis naturally without overdoing them.`,
  ].join('\n');
}

function buildNovaFallbackReply(
  lastUserText: string,
  userName: string,
  catalogTitles: string[],
  turnSeed: number
): string {
  const name = userName || 'Dost';
  const q = lastUserText.toLowerCase();

  if (/\b(joke|hasao|funny|comedy|chutkula|meme|laugh|hasi)\b/i.test(q)) {
    const jokes = [
      `Sun ${name} 😂\n\nDost: "Bhai, main jab bhi K-Drama start karta hoon toh sochta hoon bas 1 episode dekhunga."\nMain: "Phir kya hua?"\nDost: "Subah ke 5 baj gaye aur ab mujhe Korean mein rona aa raha hai!" 🎬😭\n\nEk aur sunna hai ya mood fresh ho gaya?`,
      `Lo ek fresh one ${name} 😄\n\nTeacher: "Agar ek haath mein 5 samosay aur doosre haath mein 5 jalebiyan hon, toh tum kya kahoge?"\nStudent: "Sir, main kahunga chai jaldi mangwao, baatein baad mein karenge!" ☕🥟\n\nHaha! Aur batao, aaj din kaisa jaa raha hai?`,
      `Ye wala pakka hasayega ${name} 🤣\n\nMom: "Mobile rakh ke so ja, raat ke 2 baj rahe hain!"\nMe: "Bas cliffhanger khatam hone do mummy, 5 minute!"\n*Next morning 7 AM alarm rings* — Hero abhi tak rain mein umbrella leke khada hai! ☔😅\n\nBatao kaunsa show itna addicting lagta hai tumhe?`,
    ];
    return jokes[turnSeed % jokes.length];
  }

  if (/\b(drama|k-drama|kdrama|c-drama|cdrama|movie|thriller|romance|hindi|dubbed|dekhu|watch|recommend|batao|series|show)\b/i.test(q)) {
    const picks = catalogTitles.slice(0, 6);
    if (picks.length > 0) {
      const sample = picks.slice(0, 3).map((t, idx) => `${idx + 1}. **${t}**`).join('\n');
      if (/\b(thriller|action|mystery|crime|suspense|dark)\b/i.test(q)) {
        const thrillerPick = picks.find((t) => /squid|vincenzo|weak|blood|sweet|mouse|all of us|family|king|my name|glory|death/i.test(t)) || picks[0];
        return `Ooh thriller mood! 🔥 ${name}, mere hisaab se aaj tumhe **${thrillerPick}** se start karna chahiye — full edge-of-the-seat suspense aur zabardast twists hain!\n\nYa inmein se bhi pick kar sakte ho:\n${sample}\n\nBatao, fast-paced action pasand hai ya mind-bending mystery?`;
      }
      return `Aaj ke liye solid watchlist picks ready hain, ${name}! 🎬✨\n\n${sample}\n\nTumhara mood kis taraf hai aaj — cute romance, heavy suspense thriller, ya light feel-good comedy? Us hisaab se aur pin-point pick nikal deta hoon!`;
    }
    return `Aaj ke liye feel-good aur gripping mood set karte hain ${name}! 🍿✨\n\nAgar light-hearted romance chahiye toh koi rom-com K-Drama best rahega, aur agar adrenaline rush chahiye toh ek fast-paced crime thriller. Bolo, kaunsa vibe chahiye aaj?`;
  }

  if (/\b(sad|low|tired|bore|bored|akela|lonely|stress|stressed|thak|bura|upset)\b/i.test(q)) {
    return `Arre ${name}, koi baat nahi yaar — main hoon na yahin! 🫂✨ Kabhi kabhi bas thoda break aur achhi company chahiye hoti hai.\n\nChaho toh mujhse dil khol ke baat kar sakte ho, ya main ek mast joke sunaun mood lift karne ke liye? Batao kya better lagega abhi?`;
  }

  if (/\b(hi|hello|hey|hlo|namaste|salam|yo|sup|kaise ho|kya haal|normal baatein|baat|baatein)\b/i.test(q)) {
    return `Hey ${name}! Badhiya yaar, bilkul mast hoon — tum sunao, aaj kya chal raha hai? 😊✨\n\nChalo normal baatein karte hain! Din kaisa gaya aaj, chai/coffee hui, ya raat ke binge-watch ka plan bana rahe ho?`;
  }

  return `Haha bilkul sahi kaha ${name}! 😊✨ Tumse baat karke hamesha maza aata hai.\n\nMain yahin hoon — chahe chill gup-shup karni ho, koi mast joke sunna ho, ya koi badhiya K-Drama/C-Drama dhoondhna ho. Aur batao, abhi dimaag mein kya chal raha hai?`;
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

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const cleanedMessages = rawMessages
    .map((m) => ({
      role: m?.role === 'assistant' || m?.role === 'model' ? 'model' : 'user',
      text: typeof m?.text === 'string' ? m.text.trim().slice(0, 1500) : '',
    }))
    .filter((m) => m.text.length > 0)
    .slice(-16);

  if (cleanedMessages.length === 0) {
    return jsonResponse({ ok: false, error: 'Messages array is empty' }, 400);
  }

  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 60) : 'Dost';
  const catalogTitles = Array.isArray(body.catalogTitles)
    ? body.catalogTitles
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 80))
        .slice(0, 40)
    : [];

  const lastUserMsg = [...cleanedMessages].reverse().find((m) => m.role === 'user')?.text || cleanedMessages[cleanedMessages.length - 1].text;
  const apiKey = (context.env.GEMINI_API_KEY || '').trim();

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const reply = buildNovaFallbackReply(lastUserMsg, userName, catalogTitles, cleanedMessages.length);
    return jsonResponse({ ok: true, reply, source: 'fallback' });
  }

  // Ensure Gemini contents start with a user turn and alternate cleanly
  const firstUserIdx = cleanedMessages.findIndex((m) => m.role === 'user');
  const trimmedSeq = firstUserIdx >= 0 ? cleanedMessages.slice(firstUserIdx) : cleanedMessages;
  const geminiContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const msg of trimmedSeq) {
    const prev = geminiContents[geminiContents.length - 1];
    if (prev && prev.role === msg.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${msg.text}`;
    } else {
      geminiContents.push({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.text }],
      });
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(userName, catalogTitles) }],
        },
        contents: geminiContents,
        generationConfig: {
          temperature: 0.85,
          maxOutputTokens: 650,
        },
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const reply = buildNovaFallbackReply(lastUserMsg, userName, catalogTitles, cleanedMessages.length);
      return jsonResponse({ ok: true, reply, source: 'fallback' });
    }

    const data = (await upstream.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };
    const replyText =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || '')
        .join('')
        .trim() || '';

    if (!replyText) {
      const reply = buildNovaFallbackReply(lastUserMsg, userName, catalogTitles, cleanedMessages.length);
      return jsonResponse({ ok: true, reply, source: 'fallback' });
    }

    return jsonResponse({ ok: true, reply: replyText, source: 'gemini' });
  } catch {
    const reply = buildNovaFallbackReply(lastUserMsg, userName, catalogTitles, cleanedMessages.length);
    return jsonResponse({ ok: true, reply, source: 'fallback' });
  } finally {
    clearTimeout(timer);
  }
}
