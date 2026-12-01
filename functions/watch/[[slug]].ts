// Cloudflare Pages Function: Dynamic OG/Twitter Link Preview per /watch/<slug> URL

interface PagesAssetsFetcher {
  fetch(input: Request | string): Promise<Response>;
}

interface PagesFunctionEnv {
  ASSETS: PagesAssetsFetcher;
  VITE_GOOGLE_SHEET_URL?: string;
}

interface PagesContext {
  request: Request;
  env: PagesFunctionEnv;
  params: { slug?: string | string[] };
}

interface DramaPreviewMeta {
  slug: string;
  title: string;
  description: string;
  image: string;
  audio: string;
}

const DEFAULT_SHEET_CSV =
  'https://docs.google.com/spreadsheets/d/1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U/export?format=csv&gid=0';
const DEFAULT_LOGO = 'https://asiaflixprime.pages.dev/pwa-512x512.png';

const BUILTIN_FALLBACKS: DramaPreviewMeta[] = [
  {
    slug: 'family-matters-2026',
    title: 'Family Matters (2026)',
    description:
      'Watch Family Matters (2026) in Clean Hindi Audio & 1080p FHD on AsiaFlix Prime.',
    image: DEFAULT_LOGO,
    audio: 'Hindi Dubbed',
  },
];

function createSlug(title: string): string {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'drama';
}

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current);
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(current);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    if (row.some((c) => c.trim().length > 0)) rows.push(row);
  }
  return rows;
}

function normalizePreviewImageUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return '';
  if (trimmed.includes('huggingface.co') && /\/blob\//i.test(trimmed)) {
    return trimmed.replace(/\/blob\//i, '/resolve/');
  }
  const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveMatch) {
    return `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`;
  }
  return trimmed;
}

async function resolveDramaMeta(slug: string, sheetUrl: string): Promise<DramaPreviewMeta | null> {
  const cleanSlug = slug.replace(/-\d{4}$/, '');
  try {
    const resp = await fetch(sheetUrl, {
      headers: { Accept: 'text/csv' },
    });
    if (resp.ok) {
      const csvText = await resp.text();
      const rows = parseCsvRows(csvText);
      if (rows.length >= 2) {
        const headers = rows[0].map((h) => h.trim().toLowerCase());
        const idxTitle = headers.findIndex((h) => h === 'title' || h.includes('title'));
        const idxThumb = headers.findIndex((h) => h.includes('thumb') || h.includes('backdrop') || h.includes('banner'));
        const idxPoster = headers.findIndex((h) => h.includes('poster') || h.includes('image'));
        const idxAudio = headers.findIndex((h) => h.includes('audio'));
        const idxDesc = headers.findIndex((h) => h.includes('desc') || h.includes('synop'));

        const parsed: DramaPreviewMeta[] = [];
        for (let r = 1; r < rows.length; r++) {
          const cols = rows[r];
          const title = (idxTitle >= 0 ? cols[idxTitle] : cols[0] || '').trim();
          if (!title) continue;
          const rawThumb = idxThumb >= 0 ? (cols[idxThumb] || '').trim() : '';
          const firstThumbUrl = rawThumb.match(/https?:\/\/[^\s"',|<>]+/)?.[0] || rawThumb;
          const thumb = normalizePreviewImageUrl(firstThumbUrl);
          const poster = normalizePreviewImageUrl(idxPoster >= 0 ? (cols[idxPoster] || '').trim() : '');
          const audio = idxAudio >= 0 ? (cols[idxAudio] || '').trim() : 'Hindi Dubbed';
          const rawDesc = idxDesc >= 0 ? (cols[idxDesc] || '').trim() : '';
          const cleanDesc = rawDesc
            .replace(/https?:\/\/[^\s"'<>]+/gi, ' ')
            .replace(/\b(?:huggingface\.co|hf\.co|ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|catbox\.moe|streamtape\.|dood\.|filemoon\.)[^\s"'<>]*/gi, ' ')
            .replace(/\b(?:HD|FD|OS|OD|ES|CS|AFM)\s*\d*\s*[:=\-]\s*/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const image = thumb || poster || DEFAULT_LOGO;
          parsed.push({
            slug: createSlug(title),
            title,
            description:
              (cleanDesc.length > 165 ? `${cleanDesc.slice(0, 162).trim()}...` : cleanDesc) ||
              `Watch ${title} in ${audio || 'Clean Hindi Audio'} & 1080p HD on AsiaFlix Prime.`,
            image,
            audio: audio || 'Hindi Dubbed',
          });
        }

        const exact = parsed.find((item) => item.slug === slug);
        if (exact) return exact;
        const yearNormalized = parsed.find((item) => item.slug.replace(/-\d{4}$/, '') === cleanSlug);
        if (yearNormalized) return yearNormalized;
        const partial = parsed.find(
          (item) => item.slug.includes(slug) || slug.includes(item.slug)
        );
        if (partial) return partial;
      }
    }
  } catch {
    // Fallback below
  }

  return BUILTIN_FALLBACKS.find((item) => item.slug === slug || item.slug.replace(/-\d{4}$/, '') === cleanSlug) || null;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const rawSegments = Array.isArray(context.params.slug)
    ? context.params.slug
    : context.params.slug
      ? [context.params.slug]
      : [];

  const seriesSlug = decodeURIComponent(rawSegments[0] || '').toLowerCase().trim();
  const epSegment = (rawSegments[1] || '').toLowerCase();
  const isFullMovie = epSegment === 'full-movie' || url.searchParams.get('type') === 'full-movie';
  const epMatch = epSegment.match(/ep-(\d+)/i);
  const epLabel = !isFullMovie && epMatch ? ` • Episode ${epMatch[1]}` : '';

  const assetUrl = new URL('/index.html', url.origin);
  const assetResp = await context.env.ASSETS.fetch(new Request(assetUrl.toString()));
  const contentType = assetResp.headers.get('content-type') || '';

  if (!seriesSlug || !contentType.includes('text/html')) {
    return assetResp;
  }

  const sheetUrl = context.env.VITE_GOOGLE_SHEET_URL || DEFAULT_SHEET_CSV;
  const meta = await resolveDramaMeta(seriesSlug, sheetUrl);
  if (!meta) {
    return assetResp;
  }

  const finalTitle = isFullMovie
    ? `${meta.title} — Full Movie (Watch Online in HD) | AsiaFlix Prime`
    : `${meta.title}${epLabel} — Watch in ${meta.audio} | AsiaFlix Prime`;
  const finalDesc = isFullMovie
    ? `Watch ${meta.title} Full Movie online in HD (${meta.audio || 'Hindi Audio'}) on AsiaFlix Prime.`
    : meta.description;
  const finalImage = meta.image;
  const canonicalUrl = url.toString();

  let html = await assetResp.text();
  const t = escapeAttr(finalTitle);
  const d = escapeAttr(finalDesc);
  const img = escapeAttr(finalImage);
  const u = escapeAttr(canonicalUrl);

  const appDeepQs = new URLSearchParams();
  appDeepQs.set('app_mode', '1');
  appDeepQs.set('series', meta.slug);
  if (isFullMovie) {
    appDeepQs.set('ep', 'full-movie');
  } else if (epMatch?.[1]) {
    appDeepQs.set('ep', epMatch[1]);
  }
  const appDeepLink = escapeAttr(`${url.origin}/?${appDeepQs.toString()}`);

  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${d}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${t}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${d}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${img}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${u}" />\n    <meta name="asiaflix:app_link" content="${appDeepLink}" />`
    )
    .replace(
      /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:card" content="summary_large_image" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${t}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${d}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${img}" />`
    );

  const headers = new Headers(assetResp.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=120');
  return new Response(html, { status: 200, headers });
}
