// Cloudflare Pages Function: GET /api/episode-meta?title=...&year=...&season=1
// Auto-fetches official episode synopses, runtimes, and stills via TMDB (optional key) -> TVMaze -> Wikipedia fallback.

const FETCH_TIMEOUT_MS = 10000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export interface EpisodeMetaEntry {
  title?: string;
  summary?: string;
  runtimeMin?: number;
  stillUrl?: string;
}

function cleanSeriesTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\(\s*\d{4}\s*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(season|part|vol\.?|volume)\s*\d+\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: {
  request: Request;
  env?: { TMDB_API_KEY?: string };
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const rawTitle = (reqUrl.searchParams.get('title') || '').trim();
  const rawYear = (reqUrl.searchParams.get('year') || '').trim().replace(/[^0-9]/g, '').slice(0, 4);
  const rawSeason = Math.max(1, Math.min(30, parseInt(reqUrl.searchParams.get('season') || '1', 10) || 1));

  if (!rawTitle || rawTitle.length > 200) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing title parameter', episodes: {} }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const queryTitle = cleanSeriesTitle(rawTitle) || rawTitle;
  const episodes: Record<number, EpisodeMetaEntry> = {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    // 1. Optional TMDB API (when TMDB_API_KEY is configured in environment)
    const tmdbKey = (context.env?.TMDB_API_KEY || '').trim();
    if (tmdbKey) {
      try {
        const searchParams = new URLSearchParams({
          api_key: tmdbKey,
          query: queryTitle,
        });
        if (rawYear) searchParams.set('first_air_date_year', rawYear);
        const searchRes = await fetch(`https://api.themoviedb.org/3/search/tv?${searchParams.toString()}`, {
          signal: controller.signal,
        });
        if (searchRes.ok) {
          const searchJson = (await searchRes.json()) as {
            results?: Array<{ id?: number }>;
          };
          const tvId = searchJson?.results?.[0]?.id;
          if (tvId) {
            const seasonRes = await fetch(
              `https://api.themoviedb.org/3/tv/${tvId}/season/${rawSeason}?api_key=${encodeURIComponent(tmdbKey)}`,
              { signal: controller.signal }
            );
            if (seasonRes.ok) {
              const seasonJson = (await seasonRes.json()) as {
                episodes?: Array<{
                  episode_number?: number;
                  name?: string;
                  overview?: string;
                  runtime?: number;
                  still_path?: string;
                }>;
              };
              for (const ep of seasonJson.episodes || []) {
                const num = Number(ep.episode_number);
                if (!Number.isFinite(num) || num <= 0) continue;
                episodes[num] = {
                  title: ep.name ? ep.name.trim() : undefined,
                  summary: ep.overview ? stripHtmlPlainText(ep.overview) : undefined,
                  runtimeMin:
                    typeof ep.runtime === 'number' && ep.runtime > 0 ? Math.round(ep.runtime) : undefined,
                  stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : undefined,
                };
              }
              if (Object.keys(episodes).length > 0) {
                return new Response(JSON.stringify({ ok: true, source: 'tmdb', episodes }), {
                  status: 200,
                  headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'public, max-age=86400',
                    ...CORS_HEADERS,
                  },
                });
              }
            }
          }
        }
      } catch {
        // Fall through to TVMaze
      }
    }

    // 2. TVMaze Singlesearch + Embedded Episodes
    try {
      const tvmazeRes = await fetch(
        `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}&embed=episodes`,
        { signal: controller.signal }
      );
      if (tvmazeRes.ok) {
        const showJson = (await tvmazeRes.json()) as {
          runtime?: number;
          _embedded?: {
            episodes?: Array<{
              season?: number;
              number?: number;
              name?: string;
              summary?: string;
              runtime?: number;
              image?: { medium?: string; original?: string };
            }>;
          };
        };
        const allEps = showJson?._embedded?.episodes || [];
        const seasonEps = allEps.filter((e) => Number(e.season || 1) === rawSeason);
        const list = seasonEps.length > 0 ? seasonEps : allEps;
        for (const ep of list) {
          const num = Number(ep.number);
          if (!Number.isFinite(num) || num <= 0) continue;
          const summaryText = ep.summary ? stripHtmlPlainText(ep.summary) : '';
          const runtimeVal =
            typeof ep.runtime === 'number' && ep.runtime > 0
              ? Math.round(ep.runtime)
              : typeof showJson.runtime === 'number' && showJson.runtime > 0
              ? Math.round(showJson.runtime)
              : undefined;
          episodes[num] = {
            title: ep.name ? ep.name.trim() : undefined,
            summary: summaryText || undefined,
            runtimeMin: runtimeVal,
            stillUrl: ep.image?.medium || ep.image?.original || undefined,
          };
        }
        if (Object.keys(episodes).length > 0) {
          return new Response(JSON.stringify({ ok: true, source: 'tvmaze', episodes }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=86400',
              ...CORS_HEADERS,
            },
          });
        }
      }
    } catch {
      // Fall through to Wikipedia
    }

    // 3. Wikipedia API fallback
    try {
      const wikiSearchTerm = `${queryTitle}${rawYear ? ` ${rawYear}` : ''} television series`;
      const searchRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          wikiSearchTerm
        )}&format=json&origin=*&srlimit=1`,
        { signal: controller.signal }
      );
      if (searchRes.ok) {
        const sJson = (await searchRes.json()) as {
          query?: { search?: Array<{ pageid?: number }> };
        };
        const pageId = sJson?.query?.search?.[0]?.pageid;
        if (pageId) {
          const detailRes = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&pageids=${pageId}&format=json&origin=*`,
            { signal: controller.signal }
          );
          if (detailRes.ok) {
            const dJson = (await detailRes.json()) as {
              query?: { pages?: Record<string, { extract?: string }> };
            };
            const extract = dJson?.query?.pages?.[String(pageId)]?.extract?.trim();
            if (extract) {
              episodes[1] = {
                summary: extract.slice(0, 280),
              };
            }
          }
        }
      }
    } catch {
      // Ignore Wikipedia failure
    }

    return new Response(JSON.stringify({ ok: true, source: 'fallback', episodes }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        ...CORS_HEADERS,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
