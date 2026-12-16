// Cloudflare Pages Function: GET /api/episode-meta?title=...&year=...&season=1
// Auto-fetches official episode synopses, runtimes, and stills via TMDB (API key or v4 Bearer token with year fallback) -> TVMaze singlesearch/fuzzy search -> Wikipedia fallback.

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
  env?: { TMDB_API_KEY?: string; TMDB_ACCESS_TOKEN?: string };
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
    // 1. TMDB API (supporting TMDB_API_KEY query param or TMDB_ACCESS_TOKEN v4 Bearer)
    const tmdbKey = (context.env?.TMDB_API_KEY || '').trim();
    const tmdbToken = (context.env?.TMDB_ACCESS_TOKEN || '').trim();
    if (tmdbKey || tmdbToken) {
      try {
        const fetchTmdb = async (searchUrl: string) => {
          const hdrs: Record<string, string> = { Accept: 'application/json' };
          if (tmdbToken) hdrs['Authorization'] = `Bearer ${tmdbToken}`;
          const res = await fetch(searchUrl, { headers: hdrs, signal: controller.signal });
          if (!res.ok) return null;
          return (await res.json()) as { results?: Array<{ id?: number }> };
        };

        let tvId: number | undefined;
        let searchUrlWithYear = `https://api.themoviedb.org/3/search/tv?query=${encodeURIComponent(queryTitle)}`;
        if (tmdbKey) searchUrlWithYear += `&api_key=${encodeURIComponent(tmdbKey)}`;
        if (rawYear) searchUrlWithYear += `&first_air_date_year=${encodeURIComponent(rawYear)}`;

        let jsonRes = await fetchTmdb(searchUrlWithYear);
        if (!jsonRes?.results || jsonRes.results.length === 0 && rawYear) {
          // Retry without year if zero results
          let searchUrlNoYear = `https://api.themoviedb.org/3/search/tv?query=${encodeURIComponent(queryTitle)}`;
          if (tmdbKey) searchUrlNoYear += `&api_key=${encodeURIComponent(tmdbKey)}`;
          jsonRes = await fetchTmdb(searchUrlNoYear);
        }

        tvId = jsonRes?.results?.[0]?.id;
        if (tvId) {
          let seasonUrl = `https://api.themoviedb.org/3/tv/${tvId}/season/${rawSeason}`;
          if (tmdbKey) seasonUrl += `?api_key=${encodeURIComponent(tmdbKey)}`;
          const hdrs: Record<string, string> = { Accept: 'application/json' };
          if (tmdbToken) hdrs['Authorization'] = `Bearer ${tmdbToken}`;
          const seasonRes = await fetch(seasonUrl, { headers: hdrs, signal: controller.signal });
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
      } catch {
        // Fall through to TVMaze
      }
    }

    // 2. TVMaze Singlesearch + Fuzzy search fallback + Embedded Episodes
    try {
      let tvShowId: number | undefined;
      let showRuntime: number | undefined;

      const singleRes = await fetch(
        `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}`,
        { signal: controller.signal }
      );
      if (singleRes.ok) {
        const showObj = (await singleRes.json()) as { id?: number; runtime?: number };
        if (showObj?.id) {
          tvShowId = showObj.id;
          showRuntime = showObj.runtime;
        }
      }

      if (!tvShowId) {
        const fuzzyRes = await fetch(
          `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryTitle)}`,
          { signal: controller.signal }
        );
        if (fuzzyRes.ok) {
          const fuzzyList = (await fuzzyRes.json()) as Array<{ show?: { id?: number; runtime?: number } }>;
          if (fuzzyList?.[0]?.show?.id) {
            tvShowId = fuzzyList[0].show.id;
            showRuntime = fuzzyList[0].show.runtime;
          }
        }
      }

      if (tvShowId) {
        const epsRes = await fetch(`https://api.tvmaze.com/shows/${tvShowId}/episodes`, {
          signal: controller.signal,
        });
        if (epsRes.ok) {
          const allEps = (await epsRes.json()) as Array<{
            season?: number;
            number?: number;
            name?: string;
            summary?: string;
            runtime?: number;
            image?: { medium?: string; original?: string };
          }>;
          const seasonEps = allEps.filter((e) => Number(e.season || 1) === rawSeason);
          const list = seasonEps.length > 0 ? seasonEps : allEps;
          for (const ep of list) {
            const num = Number(ep.number);
            if (!Number.isFinite(num) || num <= 0) continue;
            const summaryText = ep.summary ? stripHtmlPlainText(ep.summary) : '';
            const runtimeVal =
              typeof ep.runtime === 'number' && ep.runtime > 0
                ? Math.round(ep.runtime)
                : typeof showRuntime === 'number' && showRuntime > 0
                ? Math.round(showRuntime)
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
