interface Env {
  TMDB_API_KEY?: string;
  TMDB_READ_TOKEN?: string;
}

interface TrailerResult {
  ok: true;
  videoId: string;
  embedUrl: string;
  watchUrl: string;
  title: string;
  channelName?: string;
  source: 'tmdb' | 'youtube';
}

const PREFERRED_OFFICIAL_CHANNELS = [
  'netflix',
  'netflix k-content',
  'netflix india',
  'netflix anime',
  'netflix asia',
  'crunchyroll',
  'muse asia',
  'muse india',
  'ani-one',
  'ani-one asia',
  'tvn',
  'tvn drama',
  'kbs',
  'kbs world',
  'kbs drama',
  'jtbc',
  'sbs',
  'sbs drama',
  'mbc',
  'mbcdrama',
  'prime video',
  'amazon prime',
  'youku',
  'iqiyi',
  'wetv',
  'tencent video',
  'viki',
  'disney+',
  'disney plus',
  'hotstar',
  'toho',
  'bandai namco',
  'aniplex',
  'viz media',
  'funimation',
  'sony pictures',
  'warner bros',
  'universal pictures',
  'official',
];

const REJECT_TITLE_RE =
  /\b(reaction|reacts|review|explained|ending explained|breakdown|recap|fan[\s-]?edit|amv|edit|tribute|status|whatsapp|shorts|theory|easter egg|soundtrack|ost|full episode|full movie|episode \d+|ep\.?\s*\d+|live stream|interview|behind the scenes|making of|blooper|tiktok|compilation|top \d+|ranked|podcast|vs\.|debate|spoilers)\b/i;

const POSITIVE_TITLE_RE = /\b(official trailer|main trailer|teaser trailer|trailer|official teaser|preview|pv)\b/i;

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
  'access-control-allow-origin': '*',
};

function buildEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
}

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCandidate(params: {
  candidateTitle: string;
  channelName: string;
  queryTitle: string;
  year: string;
  isOfficialFlag?: boolean;
}): number {
  const { candidateTitle, channelName, queryTitle, year, isOfficialFlag } = params;
  const titleLower = (candidateTitle || '').toLowerCase();
  const chanLower = (channelName || '').toLowerCase();

  if (!titleLower) return -999;
  if (REJECT_TITLE_RE.test(titleLower)) return -250;

  let score = 0;

  if (isOfficialFlag) score += 80;
  if (titleLower.includes('official trailer')) score += 65;
  else if (titleLower.includes('main trailer')) score += 55;
  else if (titleLower.includes('teaser trailer')) score += 45;
  else if (/\btrailer\b/.test(titleLower)) score += 35;
  else if (/\b(official teaser|teaser|pv)\b/.test(titleLower)) score += 20;
  else score -= 40;

  const isPreferredChannel = PREFERRED_OFFICIAL_CHANNELS.some((ch) => chanLower.includes(ch));
  if (isPreferredChannel) score += 55;

  const normQuery = normalizeText(queryTitle);
  const normCand = normalizeText(candidateTitle);
  if (normQuery && normCand.includes(normQuery)) {
    score += 45;
  } else {
    const qWords = normQuery.split(' ').filter((w) => w.length >= 2);
    if (qWords.length > 0) {
      const hits = qWords.filter((w) => normCand.includes(w)).length;
      const ratio = hits / qWords.length;
      score += Math.round(ratio * 40);
      if (ratio < 0.45) score -= 70;
    }
  }

  if (year && candidateTitle.includes(year)) score += 18;
  if (titleLower.includes('hindi') || titleLower.includes('dubbed') || titleLower.includes('english sub')) {
    score += 8;
  }

  return score;
}

async function resolveViaTmdb(
  env: Env,
  title: string,
  year: string,
  mediaType: 'tv' | 'movie'
): Promise<TrailerResult | null> {
  const token = (env.TMDB_READ_TOKEN || '').trim();
  const apiKey = (env.TMDB_API_KEY || '').trim();
  if (!token && !apiKey) return null;

  const headers: Record<string, string> = { accept: 'application/json' };
  const authQuery = token ? '' : `&api_key=${encodeURIComponent(apiKey)}`;
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const yearParam = year ? (mediaType === 'movie' ? `&year=${encodeURIComponent(year)}` : `&first_air_date_year=${encodeURIComponent(year)}`) : '';
    const searchUrl = `https://api.themoviedb.org/3/search/${mediaType}?query=${encodeURIComponent(title)}&include_adult=false&language=en-US${yearParam}${authQuery}`;
    const searchRes = await fetch(searchUrl, { headers });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as {
      results?: Array<{ id?: number; name?: string; title?: string; original_name?: string; original_title?: string }>;
    };

    let bestItem = searchJson.results?.[0];
    if (!bestItem && year) {
      // Retry without year filter if exact year missed
      const retryUrl = `https://api.themoviedb.org/3/search/${mediaType}?query=${encodeURIComponent(title)}&include_adult=false&language=en-US${authQuery}`;
      const retryRes = await fetch(retryUrl, { headers });
      if (retryRes.ok) {
        const retryJson = (await retryRes.json()) as {
          results?: Array<{ id?: number; name?: string; title?: string; original_name?: string; original_title?: string }>;
        };
        bestItem = retryJson.results?.[0];
      }
    }

    if (!bestItem?.id) return null;

    const videosUrl = `https://api.themoviedb.org/3/${mediaType}/${bestItem.id}/videos?language=en-US${authQuery}`;
    const videosRes = await fetch(videosUrl, { headers });
    if (!videosRes.ok) return null;
    const videosJson = (await videosRes.json()) as {
      results?: Array<{
        key?: string;
        site?: string;
        type?: string;
        official?: boolean;
        name?: string;
      }>;
    };

    const ytVideos = (videosJson.results || []).filter(
      (v) => v && v.site === 'YouTube' && typeof v.key === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(v.key)
    );
    if (ytVideos.length === 0) return null;

    ytVideos.sort((a, b) => {
      const rank = (v: typeof a) => {
        let r = 0;
        if (v.official) r += 100;
        if (v.type === 'Trailer') r += 60;
        else if (v.type === 'Teaser') r += 30;
        if (/official trailer/i.test(v.name || '')) r += 20;
        return r;
      };
      return rank(b) - rank(a);
    });

    const chosen = ytVideos[0];
    if (!chosen.key) return null;

    return {
      ok: true,
      videoId: chosen.key,
      embedUrl: buildEmbedUrl(chosen.key),
      watchUrl: `https://www.youtube.com/watch?v=${chosen.key}`,
      title: chosen.name || `${title} Official Trailer`,
      source: 'tmdb',
    };
  } catch {
    return null;
  }
}

function extractYtInitialData(html: string): Record<string, unknown> | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  for (const marker of markers) {
    const startIdx = html.indexOf(marker);
    if (startIdx < 0) continue;
    const jsonStart = html.indexOf('{', startIdx + marker.length);
    if (jsonStart < 0) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = jsonStart; i < html.length && i - jsonStart < 900_000; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(jsonStart, i + 1)) as Record<string, unknown>;
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function collectVideoRenderers(node: unknown, out: Array<Record<string, unknown>>, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 22 || out.length >= 25) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, out, depth + 1);
      if (out.length >= 25) break;
    }
    return;
  }
  const rec = node as Record<string, unknown>;
  if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
    out.push(rec.videoRenderer as Record<string, unknown>);
  }
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out, depth + 1);
      if (out.length >= 25) break;
    }
  }
}

function readYtText(obj: unknown): string {
  if (!obj || typeof obj !== 'object') return '';
  const rec = obj as Record<string, unknown>;
  if (typeof rec.simpleText === 'string') return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string' ? (r as Record<string, unknown>).text : ''))
      .join('');
  }
  return '';
}

async function resolveViaYouTubeSearch(
  title: string,
  year: string,
  category: string
): Promise<TrailerResult | null> {
  const catLower = (category || '').toLowerCase();
  const suffix = catLower.includes('anime')
    ? 'official anime trailer'
    : catLower.includes('movie')
    ? 'official trailer'
    : 'official trailer';
  const queryParts = [title.trim()];
  if (year && !title.includes(year)) queryParts.push(year);
  queryParts.push(suffix);
  const query = queryParts.join(' ');

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`;
    const res = await fetch(searchUrl, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const initialData = extractYtInitialData(html);
    if (!initialData) return null;

    const renderers: Array<Record<string, unknown>> = [];
    collectVideoRenderers(initialData, renderers);
    if (renderers.length === 0) return null;

    let best: { videoId: string; title: string; channelName?: string; score: number } | null = null;
    for (const vr of renderers) {
      const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      if (!/^[A-Za-z0-9_-]{8,15}$/.test(videoId)) continue;
      const vidTitle = readYtText(vr.title);
      const chanName = readYtText(vr.ownerText) || readYtText(vr.longBylineText) || readYtText(vr.shortBylineText);
      const lengthText = readYtText(vr.lengthText);

      // Skip full episodes / ultra-long uploads (> 10 min) for trailers
      if (lengthText) {
        const parts = lengthText.split(':').map((p) => Number(p));
        if (parts.length >= 3) continue;
        if (parts.length === 2 && Number.isFinite(parts[0]) && parts[0] >= 10) continue;
      }

      if (!POSITIVE_TITLE_RE.test(vidTitle) && !PREFERRED_OFFICIAL_CHANNELS.some((c) => chanName.toLowerCase().includes(c))) {
        continue;
      }

      const score = scoreCandidate({
        candidateTitle: vidTitle,
        channelName: chanName,
        queryTitle: title,
        year,
      });

      if (score > 10 && (!best || score > best.score)) {
        best = {
          videoId,
          title: vidTitle || `${title} Official Trailer`,
          channelName: chanName ? chanName.trim() : undefined,
          score,
        };
      }
    }

    if (!best) return null;
    return {
      ok: true,
      videoId: best.videoId,
      embedUrl: buildEmbedUrl(best.videoId),
      watchUrl: `https://www.youtube.com/watch?v=${best.videoId}`,
      title: best.title,
      ...(best.channelName ? { channelName: best.channelName } : {}),
      source: 'youtube',
    };
  } catch {
    return null;
  }
}

export async function onRequestGet(context: { request: Request; env: Env }): Promise<Response> {
  try {
    const url = new URL(context.request.url);
    const rawTitle = (url.searchParams.get('title') || '').trim();
    const cleanTitle = rawTitle.replace(/\s*\((?:19|20)\d{2}\)\s*$/g, '').trim();
    const year = (url.searchParams.get('year') || '').replace(/[^0-9]/g, '').slice(0, 4);
    const typeParam = (url.searchParams.get('type') || 'tv').toLowerCase();
    const mediaType: 'tv' | 'movie' = typeParam === 'movie' ? 'movie' : 'tv';
    const category = (url.searchParams.get('category') || '').trim();

    if (!cleanTitle || cleanTitle.length < 2) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Missing series title.' }),
        { status: 400, headers: { ...jsonHeaders, 'cache-control': 'no-store' } }
      );
    }

    // Tier 1: Official TMDB Videos API (if key/token configured)
    const tmdbHit = await resolveViaTmdb(context.env || {}, cleanTitle, year, mediaType);
    if (tmdbHit) {
      return new Response(JSON.stringify(tmdbHit), { status: 200, headers: jsonHeaders });
    }

    // Tier 2: Zero-Key YouTube official trailer search fallback
    const ytHit = await resolveViaYouTubeSearch(cleanTitle, year, category);
    if (ytHit) {
      return new Response(JSON.stringify(ytHit), { status: 200, headers: jsonHeaders });
    }

    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Official trailer not found.',
        watchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${cleanTitle} ${year} official trailer`.trim())}`,
      }),
      { status: 404, headers: { ...jsonHeaders, 'cache-control': 'public, max-age=3600' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Trailer resolver failed.',
      }),
      { status: 500, headers: { ...jsonHeaders, 'cache-control': 'no-store' } }
    );
  }
}

export function onRequestOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}
