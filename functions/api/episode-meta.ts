// Cloudflare Pages Function: GET /api/episode-meta?title=...&year=...&season=1&type=tv|movie
// Auto-fetches official episode synopses, runtimes, stills, and real seriesMeta (rating, votes, status, cast, director, genres, synopsis) via TMDB -> TVMaze -> Wikipedia fallback.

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

export interface SeriesMetaCastEntry {
  name: string;
  character?: string;
  photoUrl?: string;
}

export interface SeriesMetaPayload {
  rating?: number;
  voteCount?: number;
  status?: string;
  totalEpisodes?: number;
  runtimeMin?: number;
  genres?: string[];
  synopsis?: string;
  releaseYear?: number;
  director?: string;
  cast?: SeriesMetaCastEntry[];
  source: 'tmdb' | 'tvmaze' | 'wikipedia';
  updatedAt: number;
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

function normalizeStatusLabel(raw?: string): string | undefined {
  const s = (raw || '').trim();
  if (!s) return undefined;
  const low = s.toLowerCase();
  if (low === 'returning series' || low === 'in production' || low === 'running' || low === 'planned') {
    return 'Ongoing';
  }
  if (low === 'ended' || low === 'canceled' || low === 'cancelled' || low === 'released') {
    return 'Completed';
  }
  return s;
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
  const rawTypeParam = (reqUrl.searchParams.get('type') || '').trim().toLowerCase();
  const reqType: 'movie' | 'tv' = rawTypeParam === 'movie' ? 'movie' : 'tv';

  if (!rawTitle || rawTitle.length > 200) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing title parameter', episodes: {} }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const queryTitle = cleanSeriesTitle(rawTitle) || rawTitle;
  const episodes: Record<number, EpisodeMetaEntry> = {};
  let seriesMeta: SeriesMetaPayload | undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    // 1. TMDB API (supporting TMDB_API_KEY query param or TMDB_ACCESS_TOKEN v4 Bearer)
    const tmdbKey = (context.env?.TMDB_API_KEY || '').trim();
    const tmdbToken = (context.env?.TMDB_ACCESS_TOKEN || '').trim();
    if (tmdbKey || tmdbToken) {
      try {
        const tmdbHeaders: Record<string, string> = { Accept: 'application/json' };
        if (tmdbToken) tmdbHeaders['Authorization'] = `Bearer ${tmdbToken}`;

        const fetchTmdbJson = async <T>(url: string): Promise<T | null> => {
          const res = await fetch(url, { headers: tmdbHeaders, signal: controller.signal });
          if (!res.ok) return null;
          return (await res.json()) as T;
        };

        const appendApiKey = (url: string) =>
          tmdbKey ? `${url}${url.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(tmdbKey)}` : url;

        const tryTmdbMovie = async (): Promise<boolean> => {
          let searchUrl = appendApiKey(
            `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(queryTitle)}`
          );
          if (rawYear) searchUrl += `&year=${encodeURIComponent(rawYear)}`;

          let jsonRes = await fetchTmdbJson<{ results?: Array<{ id?: number }> }>(searchUrl);
          if ((!jsonRes?.results || jsonRes.results.length === 0) && rawYear) {
            jsonRes = await fetchTmdbJson<{ results?: Array<{ id?: number }> }>(
              appendApiKey(`https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(queryTitle)}`)
            );
          }

          const movieId = jsonRes?.results?.[0]?.id;
          if (!movieId) return false;

          const detail = await fetchTmdbJson<{
            vote_average?: number;
            vote_count?: number;
            status?: string;
            runtime?: number;
            genres?: Array<{ name?: string }>;
            overview?: string;
            release_date?: string;
            credits?: {
              cast?: Array<{ name?: string; character?: string; profile_path?: string }>;
              crew?: Array<{ name?: string; job?: string }>;
            };
          }>(
            appendApiKey(`https://api.themoviedb.org/3/movie/${movieId}?append_to_response=credits`)
          );
          if (!detail) return false;

          const directorName = detail.credits?.crew?.find(
            (c) => (c.job || '').toLowerCase() === 'director' && c.name
          )?.name;
          const castList: SeriesMetaCastEntry[] = (detail.credits?.cast || [])
            .filter((c) => Boolean(c?.name))
            .slice(0, 8)
            .map((c) => ({
              name: c.name!.trim(),
              character: c.character ? c.character.trim() : undefined,
              photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
            }));

          const yearNum = detail.release_date ? parseInt(detail.release_date.slice(0, 4), 10) : NaN;
          const ratingVal =
            typeof detail.vote_average === 'number' && detail.vote_average > 0
              ? Math.round(detail.vote_average * 10) / 10
              : undefined;

          seriesMeta = {
            ...(ratingVal ? { rating: ratingVal } : {}),
            ...(typeof detail.vote_count === 'number' && detail.vote_count > 0
              ? { voteCount: Math.round(detail.vote_count) }
              : {}),
            status: normalizeStatusLabel(detail.status),
            totalEpisodes: 1,
            ...(typeof detail.runtime === 'number' && detail.runtime > 0
              ? { runtimeMin: Math.round(detail.runtime) }
              : {}),
            ...(detail.genres && detail.genres.length > 0
              ? { genres: detail.genres.map((g) => g.name || '').filter(Boolean) }
              : {}),
            ...(detail.overview ? { synopsis: stripHtmlPlainText(detail.overview) } : {}),
            ...(Number.isFinite(yearNum) && yearNum > 1900 ? { releaseYear: yearNum } : {}),
            ...(directorName ? { director: directorName.trim() } : {}),
            ...(castList.length > 0 ? { cast: castList } : {}),
            source: 'tmdb',
            updatedAt: Date.now(),
          };
          return true;
        };

        const tryTmdbTv = async (): Promise<boolean> => {
          let searchUrl = appendApiKey(
            `https://api.themoviedb.org/3/search/tv?query=${encodeURIComponent(queryTitle)}`
          );
          if (rawYear) searchUrl += `&first_air_date_year=${encodeURIComponent(rawYear)}`;

          let jsonRes = await fetchTmdbJson<{ results?: Array<{ id?: number }> }>(searchUrl);
          if ((!jsonRes?.results || jsonRes.results.length === 0) && rawYear) {
            jsonRes = await fetchTmdbJson<{ results?: Array<{ id?: number }> }>(
              appendApiKey(`https://api.themoviedb.org/3/search/tv?query=${encodeURIComponent(queryTitle)}`)
            );
          }

          const tvId = jsonRes?.results?.[0]?.id;
          if (!tvId) return false;

          const [detail, seasonJson] = await Promise.all([
            fetchTmdbJson<{
              vote_average?: number;
              vote_count?: number;
              status?: string;
              number_of_episodes?: number;
              episode_run_time?: number[];
              genres?: Array<{ name?: string }>;
              overview?: string;
              first_air_date?: string;
              created_by?: Array<{ name?: string }>;
              credits?: {
                cast?: Array<{ name?: string; character?: string; profile_path?: string }>;
                crew?: Array<{ name?: string; job?: string }>;
              };
            }>(appendApiKey(`https://api.themoviedb.org/3/tv/${tvId}?append_to_response=credits`)),
            fetchTmdbJson<{
              episodes?: Array<{
                episode_number?: number;
                name?: string;
                overview?: string;
                runtime?: number;
                still_path?: string;
              }>;
            }>(appendApiKey(`https://api.themoviedb.org/3/tv/${tvId}/season/${rawSeason}`)),
          ]);

          const runtimes: number[] = [];
          for (const ep of seasonJson?.episodes || []) {
            const num = Number(ep.episode_number);
            if (!Number.isFinite(num) || num <= 0) continue;
            const rt = typeof ep.runtime === 'number' && ep.runtime > 0 ? Math.round(ep.runtime) : undefined;
            if (rt) runtimes.push(rt);
            episodes[num] = {
              title: ep.name ? ep.name.trim() : undefined,
              summary: ep.overview ? stripHtmlPlainText(ep.overview) : undefined,
              runtimeMin: rt,
              stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : undefined,
            };
          }

          if (detail) {
            const avgEpRuntime =
              typeof detail.episode_run_time?.[0] === 'number' && detail.episode_run_time[0] > 0
                ? Math.round(detail.episode_run_time[0])
                : runtimes.length > 0
                ? Math.round(runtimes.reduce((a, b) => a + b, 0) / runtimes.length)
                : undefined;
            const directorName =
              detail.credits?.crew?.find((c) => (c.job || '').toLowerCase() === 'director' && c.name)?.name ||
              detail.created_by?.[0]?.name;
            const castList: SeriesMetaCastEntry[] = (detail.credits?.cast || [])
              .filter((c) => Boolean(c?.name))
              .slice(0, 8)
              .map((c) => ({
                name: c.name!.trim(),
                character: c.character ? c.character.trim() : undefined,
                photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
              }));
            const yearNum = detail.first_air_date ? parseInt(detail.first_air_date.slice(0, 4), 10) : NaN;
            const ratingVal =
              typeof detail.vote_average === 'number' && detail.vote_average > 0
                ? Math.round(detail.vote_average * 10) / 10
                : undefined;

            seriesMeta = {
              ...(ratingVal ? { rating: ratingVal } : {}),
              ...(typeof detail.vote_count === 'number' && detail.vote_count > 0
                ? { voteCount: Math.round(detail.vote_count) }
                : {}),
              status: normalizeStatusLabel(detail.status),
              ...(typeof detail.number_of_episodes === 'number' && detail.number_of_episodes > 0
                ? { totalEpisodes: Math.round(detail.number_of_episodes) }
                : Object.keys(episodes).length > 0
                ? { totalEpisodes: Object.keys(episodes).length }
                : {}),
              ...(avgEpRuntime ? { runtimeMin: avgEpRuntime } : {}),
              ...(detail.genres && detail.genres.length > 0
                ? { genres: detail.genres.map((g) => g.name || '').filter(Boolean) }
                : {}),
              ...(detail.overview ? { synopsis: stripHtmlPlainText(detail.overview) } : {}),
              ...(Number.isFinite(yearNum) && yearNum > 1900 ? { releaseYear: yearNum } : {}),
              ...(directorName ? { director: directorName.trim() } : {}),
              ...(castList.length > 0 ? { cast: castList } : {}),
              source: 'tmdb',
              updatedAt: Date.now(),
            };
          }

          return Object.keys(episodes).length > 0 || Boolean(seriesMeta);
        };

        const tmdbFound = reqType === 'movie' ? await tryTmdbMovie() : (await tryTmdbTv()) || (await tryTmdbMovie());
        if (tmdbFound) {
          return new Response(JSON.stringify({ ok: true, source: 'tmdb', episodes, seriesMeta }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=21600',
              ...CORS_HEADERS,
            },
          });
        }
      } catch {
        // Fall through to TVMaze
      }
    }

    // 2. TVMaze Singlesearch + Fuzzy search fallback + Embedded Cast & Episodes
    if (reqType !== 'movie') {
      try {
        interface TvMazeShow {
          id?: number;
          runtime?: number;
          averageRuntime?: number;
          status?: string;
          genres?: string[];
          summary?: string;
          premiered?: string;
          rating?: { average?: number | null };
          _embedded?: {
            cast?: Array<{
              person?: { name?: string; image?: { medium?: string; original?: string } };
              character?: { name?: string };
            }>;
          };
        }

        let showObj: TvMazeShow | null = null;
        const singleRes = await fetch(
          `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}&embed=cast`,
          { signal: controller.signal }
        );
        if (singleRes.ok) {
          const parsed = (await singleRes.json()) as TvMazeShow;
          if (parsed?.id) showObj = parsed;
        }

        if (!showObj?.id) {
          const fuzzyRes = await fetch(
            `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryTitle)}`,
            { signal: controller.signal }
          );
          if (fuzzyRes.ok) {
            const fuzzyList = (await fuzzyRes.json()) as Array<{ show?: TvMazeShow }>;
            const matchedId = fuzzyList?.[0]?.show?.id;
            if (matchedId) {
              const showDetailRes = await fetch(
                `https://api.tvmaze.com/shows/${matchedId}?embed=cast`,
                { signal: controller.signal }
              );
              showObj = showDetailRes.ok
                ? ((await showDetailRes.json()) as TvMazeShow)
                : fuzzyList[0].show || null;
            }
          }
        }

        if (showObj?.id) {
          const showRuntime = showObj.averageRuntime || showObj.runtime;
          const epsRes = await fetch(`https://api.tvmaze.com/shows/${showObj.id}/episodes`, {
            signal: controller.signal,
          });
          let totalEpsCount: number | undefined;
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
            totalEpsCount = list.length > 0 ? list.length : undefined;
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
          }

          const castList: SeriesMetaCastEntry[] = (showObj._embedded?.cast || [])
            .filter((c) => Boolean(c.person?.name))
            .slice(0, 8)
            .map((c) => ({
              name: c.person!.name!.trim(),
              character: c.character?.name ? c.character.name.trim() : undefined,
              photoUrl: c.person?.image?.medium || c.person?.image?.original || undefined,
            }));

          const ratingRaw = showObj.rating?.average;
          const ratingVal =
            typeof ratingRaw === 'number' && ratingRaw > 0 ? Math.round(ratingRaw * 10) / 10 : undefined;
          const yearNum = showObj.premiered ? parseInt(showObj.premiered.slice(0, 4), 10) : NaN;

          seriesMeta = {
            ...(ratingVal ? { rating: ratingVal } : {}),
            status: normalizeStatusLabel(showObj.status),
            ...(totalEpsCount ? { totalEpisodes: totalEpsCount } : {}),
            ...(typeof showRuntime === 'number' && showRuntime > 0
              ? { runtimeMin: Math.round(showRuntime) }
              : {}),
            ...(Array.isArray(showObj.genres) && showObj.genres.length > 0
              ? { genres: showObj.genres }
              : {}),
            ...(showObj.summary ? { synopsis: stripHtmlPlainText(showObj.summary) } : {}),
            ...(Number.isFinite(yearNum) && yearNum > 1900 ? { releaseYear: yearNum } : {}),
            ...(castList.length > 0 ? { cast: castList } : {}),
            source: 'tvmaze',
            updatedAt: Date.now(),
          };

          if (Object.keys(episodes).length > 0 || seriesMeta) {
            return new Response(JSON.stringify({ ok: true, source: 'tvmaze', episodes, seriesMeta }), {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'public, max-age=21600',
                ...CORS_HEADERS,
              },
            });
          }
        }
      } catch {
        // Fall through to Wikipedia
      }
    }

    // 3. Wikipedia API fallback
    try {
      const wikiSuffix = reqType === 'movie' ? 'film' : 'television series';
      const wikiSearchTerm = `${queryTitle}${rawYear ? ` ${rawYear}` : ''} ${wikiSuffix}`;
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
              if (reqType !== 'movie') {
                episodes[1] = {
                  summary: extract.slice(0, 280),
                };
              }
              const yearMatch = extract.match(/\b((?:19|20)\d{2})\b/);
              seriesMeta = {
                synopsis: extract.slice(0, 650),
                ...(yearMatch ? { releaseYear: parseInt(yearMatch[1], 10) } : {}),
                source: 'wikipedia',
                updatedAt: Date.now(),
              };
            }
          }
        }
      }
    } catch {
      // Ignore Wikipedia failure
    }

    return new Response(
      JSON.stringify({ ok: true, source: seriesMeta ? 'wikipedia' : 'fallback', episodes, seriesMeta }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=21600',
          ...CORS_HEADERS,
        },
      }
    );
  } finally {
    clearTimeout(timer);
  }
}
