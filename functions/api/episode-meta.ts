// Cloudflare Pages Function: GET /api/episode-meta?title=...&year=...&season=1&type=tv|movie
// Auto-fetches official series/movie ratings, genres, cast, director & episode synopses via TMDB (v3/v4) -> TVMaze -> Wikipedia fallback.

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
  rating?: number;
}

export interface CastProfileEntry {
  name: string;
  photoUrl?: string;
  character?: string;
}

export interface SeriesMetaEntry {
  officialTitle?: string;
  posterUrl?: string;
  backdropUrl?: string;
  rating?: number;
  voteCount?: number;
  status?: string;
  totalEpisodes?: number;
  runtimeMin?: number;
  genres?: string[];
  synopsis?: string;
  releaseYear?: number;
  director?: string;
  cast?: string[];
  castProfiles?: CastProfileEntry[];
  source: 'tmdb' | 'tvmaze' | 'fallback';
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

function normalizeStatusLabel(rawStatus?: string, isMovie = false): string | undefined {
  const s = (rawStatus || '').trim().toLowerCase();
  if (!s) return undefined;
  if (isMovie && (s === 'released' || s === 'ended')) {
    return 'Completed (Full Movie)';
  }
  if (s.includes('returning') || s.includes('running') || s.includes('in production')) {
    return 'Now Streaming (Ongoing)';
  }
  if (s === 'ended' || s === 'canceled' || s === 'cancelled') {
    return 'Completed (Full Series)';
  }
  if (s.includes('planned') || s.includes('announced') || s.includes('development')) {
    return 'Coming Soon';
  }
  return rawStatus?.trim();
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
  const mediaType = (reqUrl.searchParams.get('type') || 'tv').trim().toLowerCase() === 'movie' ? 'movie' : 'tv';

  if (!rawTitle || rawTitle.length > 200) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing title parameter', episodes: {} }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }

  const queryTitle = cleanSeriesTitle(rawTitle) || rawTitle;
  const episodes: Record<number, EpisodeMetaEntry> = {};
  let seriesMeta: SeriesMetaEntry | undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const tmdbKey = (context.env?.TMDB_API_KEY || '').trim();
    const tmdbToken = (context.env?.TMDB_ACCESS_TOKEN || '').trim();

    const tmdbFetch = async (path: string, extraParams: Record<string, string> = {}) => {
      const sp = new URLSearchParams(extraParams);
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (tmdbToken) {
        headers.Authorization = `Bearer ${tmdbToken}`;
      } else if (tmdbKey) {
        sp.set('api_key', tmdbKey);
      }
      const qs = sp.toString();
      const url = `https://api.themoviedb.org${path}${qs ? `?${qs}` : ''}`;
      return fetch(url, { headers, signal: controller.signal });
    };

    // 1. TMDB API (supports both v4 Bearer TMDB_ACCESS_TOKEN and v3 TMDB_API_KEY)
    if (tmdbKey || tmdbToken) {
      try {
        if (mediaType === 'movie') {
          let searchRes = await tmdbFetch('/3/search/movie', {
            query: queryTitle,
            ...(rawYear ? { year: rawYear } : {}),
          });
          let searchJson = searchRes.ok
            ? ((await searchRes.json()) as { results?: Array<{ id?: number }> })
            : undefined;
          let movieId = searchJson?.results?.[0]?.id;

          if (!movieId && rawYear) {
            searchRes = await tmdbFetch('/3/search/movie', { query: queryTitle });
            searchJson = searchRes.ok
              ? ((await searchRes.json()) as { results?: Array<{ id?: number }> })
              : undefined;
            movieId = searchJson?.results?.[0]?.id;
          }

          if (movieId) {
            const detailRes = await tmdbFetch(`/3/movie/${movieId}`, {
              append_to_response: 'credits',
            });
            if (detailRes.ok) {
              const movieJson = (await detailRes.json()) as {
                title?: string;
                overview?: string;
                vote_average?: number;
                vote_count?: number;
                status?: string;
                runtime?: number;
                release_date?: string;
                poster_path?: string;
                backdrop_path?: string;
                genres?: Array<{ name?: string }>;
                credits?: {
                  cast?: Array<{ name?: string; profile_path?: string; character?: string }>;
                  crew?: Array<{ name?: string; job?: string }>;
                };
              };

              const cleanSynopsis = movieJson.overview ? stripHtmlPlainText(movieJson.overview) : undefined;
              const directorName = movieJson.credits?.crew?.find(
                (c) => (c.job || '').toLowerCase() === 'director' && c.name
              )?.name;
              const rawCast = (movieJson.credits?.cast || []).filter((c) => Boolean(c.name?.trim())).slice(0, 8);
              const castList = rawCast.map((c) => c.name!.trim());
              const castProfiles: CastProfileEntry[] = rawCast.map((c) => ({
                name: c.name!.trim(),
                photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
                character: c.character?.trim() || undefined,
              }));
              const parsedYear = movieJson.release_date
                ? parseInt(movieJson.release_date.slice(0, 4), 10)
                : undefined;

              seriesMeta = {
                officialTitle: movieJson.title?.trim() || undefined,
                posterUrl: movieJson.poster_path
                  ? `https://image.tmdb.org/t/p/w500${movieJson.poster_path}`
                  : undefined,
                backdropUrl: movieJson.backdrop_path
                  ? `https://image.tmdb.org/t/p/w1280${movieJson.backdrop_path}`
                  : undefined,
                rating:
                  typeof movieJson.vote_average === 'number' && movieJson.vote_average > 0
                    ? Math.round(movieJson.vote_average * 10) / 10
                    : undefined,
                voteCount:
                  typeof movieJson.vote_count === 'number' && movieJson.vote_count > 0
                    ? Math.round(movieJson.vote_count)
                    : undefined,
                status: normalizeStatusLabel(movieJson.status, true),
                totalEpisodes: 1,
                runtimeMin:
                  typeof movieJson.runtime === 'number' && movieJson.runtime > 0
                    ? Math.round(movieJson.runtime)
                    : undefined,
                genres: (movieJson.genres || [])
                  .map((g) => g.name?.trim())
                  .filter((n): n is string => Boolean(n)),
                synopsis: cleanSynopsis,
                releaseYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
                director: directorName?.trim() || undefined,
                cast: castList.length > 0 ? castList : undefined,
                castProfiles: castProfiles.length > 0 ? castProfiles : undefined,
                source: 'tmdb',
                updatedAt: Date.now(),
              };

              episodes[1] = {
                title: movieJson.title?.trim() || queryTitle,
                summary: cleanSynopsis,
                runtimeMin: seriesMeta.runtimeMin,
                stillUrl: movieJson.backdrop_path
                  ? `https://image.tmdb.org/t/p/w780${movieJson.backdrop_path}`
                  : undefined,
                rating: seriesMeta.rating,
              };

              return new Response(
                JSON.stringify({ ok: true, source: 'tmdb', seriesMeta, episodes }),
                {
                  status: 200,
                  headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'public, max-age=43200',
                    ...CORS_HEADERS,
                  },
                }
              );
            }
          }
        } else {
          let searchRes = await tmdbFetch('/3/search/tv', {
            query: queryTitle,
            ...(rawYear ? { first_air_date_year: rawYear } : {}),
          });
          let searchJson = searchRes.ok
            ? ((await searchRes.json()) as { results?: Array<{ id?: number }> })
            : undefined;
          let tvId = searchJson?.results?.[0]?.id;

          if (!tvId && rawYear) {
            searchRes = await tmdbFetch('/3/search/tv', { query: queryTitle });
            searchJson = searchRes.ok
              ? ((await searchRes.json()) as { results?: Array<{ id?: number }> })
              : undefined;
            tvId = searchJson?.results?.[0]?.id;
          }

          if (tvId) {
            const [detailRes, seasonRes] = await Promise.all([
              tmdbFetch(`/3/tv/${tvId}`, { append_to_response: 'credits' }),
              tmdbFetch(`/3/tv/${tvId}/season/${rawSeason}`),
            ]);

            if (detailRes.ok) {
              const tvJson = (await detailRes.json()) as {
                name?: string;
                overview?: string;
                vote_average?: number;
                vote_count?: number;
                status?: string;
                number_of_episodes?: number;
                episode_run_time?: number[];
                first_air_date?: string;
                poster_path?: string;
                backdrop_path?: string;
                genres?: Array<{ name?: string }>;
                created_by?: Array<{ name?: string }>;
                credits?: {
                  cast?: Array<{ name?: string; profile_path?: string; character?: string }>;
                  crew?: Array<{ name?: string; job?: string; department?: string }>;
                };
              };

              const creatorName =
                tvJson.created_by?.find((c) => c.name)?.name ||
                tvJson.credits?.crew?.find(
                  (c) =>
                    ((c.job || '').toLowerCase() === 'director' ||
                      (c.department || '').toLowerCase() === 'directing') &&
                    c.name
                )?.name;
              const rawCast = (tvJson.credits?.cast || []).filter((c) => Boolean(c.name?.trim())).slice(0, 8);
              const castList = rawCast.map((c) => c.name!.trim());
              const castProfiles: CastProfileEntry[] = rawCast.map((c) => ({
                name: c.name!.trim(),
                photoUrl: c.profile_path ? `https://image.tmdb.org/t/p/w300${c.profile_path}` : undefined,
                character: c.character?.trim() || undefined,
              }));
              const parsedYear = tvJson.first_air_date
                ? parseInt(tvJson.first_air_date.slice(0, 4), 10)
                : undefined;

              seriesMeta = {
                officialTitle: tvJson.name?.trim() || undefined,
                posterUrl: tvJson.poster_path
                  ? `https://image.tmdb.org/t/p/w500${tvJson.poster_path}`
                  : undefined,
                backdropUrl: tvJson.backdrop_path
                  ? `https://image.tmdb.org/t/p/w1280${tvJson.backdrop_path}`
                  : undefined,
                rating:
                  typeof tvJson.vote_average === 'number' && tvJson.vote_average > 0
                    ? Math.round(tvJson.vote_average * 10) / 10
                    : undefined,
                voteCount:
                  typeof tvJson.vote_count === 'number' && tvJson.vote_count > 0
                    ? Math.round(tvJson.vote_count)
                    : undefined,
                status: normalizeStatusLabel(tvJson.status, false),
                totalEpisodes:
                  typeof tvJson.number_of_episodes === 'number' && tvJson.number_of_episodes > 0
                    ? Math.round(tvJson.number_of_episodes)
                    : undefined,
                runtimeMin:
                  typeof tvJson.episode_run_time?.[0] === 'number' && tvJson.episode_run_time[0] > 0
                    ? Math.round(tvJson.episode_run_time[0])
                    : undefined,
                genres: (tvJson.genres || [])
                  .map((g) => g.name?.trim())
                  .filter((n): n is string => Boolean(n)),
                synopsis: tvJson.overview ? stripHtmlPlainText(tvJson.overview) : undefined,
                releaseYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined,
                director: creatorName?.trim() || undefined,
                cast: castList.length > 0 ? castList : undefined,
                castProfiles: castProfiles.length > 0 ? castProfiles : undefined,
                source: 'tmdb',
                updatedAt: Date.now(),
              };
            }

            if (seasonRes.ok) {
              const seasonJson = (await seasonRes.json()) as {
                episodes?: Array<{
                  episode_number?: number;
                  name?: string;
                  overview?: string;
                  runtime?: number;
                  still_path?: string;
                  vote_average?: number;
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
                  rating:
                    typeof ep.vote_average === 'number' && ep.vote_average > 0
                      ? Math.round(ep.vote_average * 10) / 10
                      : undefined,
                };
              }
            }

            if (seriesMeta || Object.keys(episodes).length > 0) {
              return new Response(
                JSON.stringify({ ok: true, source: 'tmdb', seriesMeta, episodes }),
                {
                  status: 200,
                  headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'public, max-age=43200',
                    ...CORS_HEADERS,
                  },
                }
              );
            }
          }
        }
      } catch {
        // Fall through to TVMaze
      }
    }

    // 2. TVMaze Singlesearch + Fuzzy Search fallback (primarily for series)
    if (mediaType === 'tv') {
      try {
        interface TvMazeShowJson {
          id?: number;
          name?: string;
          status?: string;
          runtime?: number;
          averageRuntime?: number;
          premiered?: string;
          genres?: string[];
          summary?: string;
          image?: { medium?: string; original?: string };
          rating?: { average?: number | null };
          _embedded?: {
            episodes?: Array<{
              season?: number;
              number?: number;
              name?: string;
              summary?: string;
              runtime?: number;
              image?: { medium?: string; original?: string };
              rating?: { average?: number | null };
            }>;
            cast?: Array<{
              person?: { name?: string; image?: { medium?: string; original?: string } };
              character?: { name?: string };
            }>;
          };
        }

        let showJson: TvMazeShowJson | null = null;
        const tvmazeRes = await fetch(
          `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}&embed[]=episodes&embed[]=cast`,
          { signal: controller.signal }
        );
        if (tvmazeRes.ok) {
          showJson = (await tvmazeRes.json()) as TvMazeShowJson;
        } else {
          const fuzzyRes = await fetch(
            `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryTitle)}`,
            { signal: controller.signal }
          );
          if (fuzzyRes.ok) {
            const fuzzyList = (await fuzzyRes.json()) as Array<{ show?: { id?: number } }>;
            const matchedId = fuzzyList?.[0]?.show?.id;
            if (matchedId) {
              const detailRes = await fetch(
                `https://api.tvmaze.com/shows/${matchedId}?embed[]=episodes&embed[]=cast`,
                { signal: controller.signal }
              );
              if (detailRes.ok) {
                showJson = (await detailRes.json()) as TvMazeShowJson;
              }
            }
          }
        }

        if (showJson) {
          const allEps = showJson._embedded?.episodes || [];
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
              rating:
                typeof ep.rating?.average === 'number' && ep.rating.average > 0
                  ? Math.round(ep.rating.average * 10) / 10
                  : undefined,
            };
          }

          const mzRawCast = (showJson._embedded?.cast || [])
            .filter((c) => Boolean(c.person?.name?.trim()))
            .slice(0, 8);
          const mzCastList = mzRawCast.map((c) => c.person!.name!.trim());
          const mzCastProfiles: CastProfileEntry[] = mzRawCast.map((c) => ({
            name: c.person!.name!.trim(),
            photoUrl: c.person?.image?.medium || c.person?.image?.original || undefined,
            character: c.character?.name?.trim() || undefined,
          }));
          const mzPoster = showJson.image?.medium || showJson.image?.original || undefined;
          const mzBackdrop = showJson.image?.original || showJson.image?.medium || undefined;
          const mzYear = showJson.premiered ? parseInt(showJson.premiered.slice(0, 4), 10) : undefined;
          seriesMeta = {
            officialTitle: showJson.name?.trim() || undefined,
            posterUrl: mzPoster,
            backdropUrl: mzBackdrop,
            rating:
              typeof showJson.rating?.average === 'number' && showJson.rating.average > 0
                ? Math.round(showJson.rating.average * 10) / 10
                : undefined,
            status: normalizeStatusLabel(showJson.status, false),
            totalEpisodes: seasonEps.length > 0 ? seasonEps.length : allEps.length || undefined,
            runtimeMin:
              typeof showJson.runtime === 'number' && showJson.runtime > 0
                ? Math.round(showJson.runtime)
                : typeof showJson.averageRuntime === 'number' && showJson.averageRuntime > 0
                ? Math.round(showJson.averageRuntime)
                : undefined,
            genres: Array.isArray(showJson.genres) ? showJson.genres.filter(Boolean) : undefined,
            synopsis: showJson.summary ? stripHtmlPlainText(showJson.summary) : undefined,
            releaseYear: mzYear && !Number.isNaN(mzYear) ? mzYear : undefined,
            cast: mzCastList.length > 0 ? mzCastList : undefined,
            castProfiles: mzCastProfiles.length > 0 ? mzCastProfiles : undefined,
            source: 'tvmaze',
            updatedAt: Date.now(),
          };

          if (seriesMeta || Object.keys(episodes).length > 0) {
            return new Response(
              JSON.stringify({ ok: true, source: 'tvmaze', seriesMeta, episodes }),
              {
                status: 200,
                headers: {
                  'Content-Type': 'application/json; charset=utf-8',
                  'Cache-Control': 'public, max-age=43200',
                  ...CORS_HEADERS,
                },
              }
            );
          }
        }
      } catch {
        // Fall through to Wikipedia
      }
    }

    // 3. Wikipedia API fallback
    try {
      const wikiKind = mediaType === 'movie' ? 'film' : 'television series';
      const wikiSearchTerm = `${queryTitle}${rawYear ? ` ${rawYear}` : ''} ${wikiKind}`;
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
              seriesMeta = {
                synopsis: extract.slice(0, 360),
                source: 'fallback',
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
      JSON.stringify({ ok: true, source: 'fallback', seriesMeta, episodes }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=43200',
          ...CORS_HEADERS,
        },
      }
    );
  } finally {
    clearTimeout(timer);
  }
}
