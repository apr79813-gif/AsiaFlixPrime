interface Env {
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_STREAM_CHAT_ID?: string;
  TELEGRAM_MAIN_CHANNEL_ID?: string;
}

const OFFICIAL_TELEGRAM_CHANNEL_HANDLE = '@asiaflixprimeofficial';
const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/asiaflixprimeofficial';
const OFFICIAL_TELEGRAM_VIP_GROUP_URL = 'https://t.me/+grgdiwbNL6owZWE1';

const isValidBotTokenFormat = (t: string): boolean => /^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(t);
const isValidChatIdFormat = (c: string): boolean => /^(@[a-zA-Z0-9_]{4,64}|-?\d{5,20})$/.test(c);

const escapeTelegramHtml = (value: string): string =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const stripRawMediaUrls = (text?: string): string =>
  (text || '')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

const formatTitleWithUniqueYear = (rawTitle: string, releaseYear?: number | string): string => {
  const cleanTitle = (stripRawMediaUrls(rawTitle) || rawTitle || 'AsiaFlix Prime').trim();
  const yr = releaseYear ? String(releaseYear).trim() : '';
  if (!yr) return cleanTitle;
  const escapedYr = yr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (
    new RegExp(`\\(\\s*${escapedYr}\\s*\\)`).test(cleanTitle) ||
    /\(\s*(?:19|20)\d{2}\s*\)$/.test(cleanTitle)
  ) {
    return cleanTitle;
  }
  return `${cleanTitle} (${yr})`;
};

const formatSpacedTitle = (rawTitle: string, releaseYear?: number | string): string => {
  const titled = formatTitleWithUniqueYear(rawTitle, releaseYear).toUpperCase();
  const words = titled.split(/\s+/).filter(Boolean);
  return words.map((w) => w.split('').join('\u202F')).join('   ');
};

const formatSpacedLabel = (text: string): string => {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean
    .split(' ')
    .map((word) => (/^\d+(?:[-–]\d+)?$/.test(word) ? word : word.split('').join('\u202F')))
    .join('  ');
};

const buildSpacedTelegramTitle = (rawTitle: string, releaseYear?: number | string): string =>
  formatSpacedTitle(rawTitle, releaseYear);

interface StructuredReleaseFields {
  title?: string;
  releaseYear?: number | string;
  seasonNumber?: number;
  episodeNumber?: number | string;
  episodeRangeLabel?: string;
  totalEpisodesCount?: number;
  isMovie?: boolean;
  isCompleteSeries?: boolean;
  audioLabel?: string;
  rating?: number | string;
  ageRating?: string;
  cast?: string[];
  slug?: string;
  watchUrl?: string;
  installUrl?: string;
  bottomCredit?: string;
  statusText?: string;
  synopsis?: string;
  isPixelDrainPost?: boolean;
  hasStream?: boolean;
  hasPixelDrain?: boolean;
  hasTeraBox?: boolean;
  hasFileNext?: boolean;
  pixelDrainUrl?: string;
  teraBoxUrl?: string;
  fileNextUrl?: string;
}

const buildCompactSeasonEpisodeLine = (payload: StructuredReleaseFields): string => {
  const seasonPrefix = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();

  if (payload.isMovie || combined.includes('movie')) {
    return 'Full Movie · 1080p HD';
  }
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    combined.includes('complete') ||
    (!payload.episodeRangeLabel &&
      Boolean(payload.totalEpisodesCount) &&
      Number(payload.episodeNumber) >= Number(payload.totalEpisodesCount) &&
      Number(payload.totalEpisodesCount) > 1);
  if (isComplete) {
    return `${seasonPrefix} · Complete Series`;
  }

  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPad = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPad = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return `${seasonPrefix} · Episodes ${startPad}–${endPad}`;
  }

  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    const pad = String(parseInt(singleMatch[1], 10)).padStart(2, '0');
    return `${seasonPrefix} · Episode ${pad}`;
  }

  return `${seasonPrefix} · Now Streaming`;
};

const INVALID_CAST_PLACEHOLDERS = new Set([
  'asiaflix exclusive',
  'asiaflix prime',
  'top asian cast',
  'unknown',
  'n/a',
  'na',
  'none',
  'cast',
  'tbd',
]);

const formatTopCastNames = (cast?: string[], maxCount = 2): string => {
  if (!Array.isArray(cast) || cast.length === 0) return 'Top Asian Cast';
  const expanded = cast.flatMap((entry) =>
    String(entry || '')
      .replace(/^(?:starring|lead cast|cast)\s*[:\-]\s*/i, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\([^)]*$/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .split(/[,;|•\n/]+/)
  );
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const rawItem of expanded) {
    const clean = rawItem
      .replace(/[()[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2 || INVALID_CAST_PLACEHOLDERS.has(clean.toLowerCase())) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(clean);
      if (cleaned.length >= maxCount) break;
    }
  }
  return cleaned.length > 0 ? cleaned.join(', ') : 'Top Asian Cast';
};

const formatTopTwoCastNames = (cast?: string[]): string => formatTopCastNames(cast, 2);
const formatTopThreeCastNames = (cast?: string[]): string => formatTopCastNames(cast, 3);

const buildCanonicalWatchInAppUrl = (payload: StructuredReleaseFields): string => {
  const origin = 'https://asiaflixprime.pages.dev';
  let parsedSlug = '';
  let parsedEp = '';
  let parsedFullMovie = false;

  if (payload.watchUrl) {
    try {
      const parsed = new URL(payload.watchUrl, origin);
      const watchPathMatch = parsed.pathname.match(/^\/watch\/([^/?#]+)(?:\/(full-movie|ep-\d+))?\/?$/i);
      if (watchPathMatch) {
        parsedSlug = decodeURIComponent(watchPathMatch[1]).trim();
        const seg = (watchPathMatch[2] || '').toLowerCase();
        if (seg === 'full-movie') {
          parsedFullMovie = true;
        } else if (seg.startsWith('ep-')) {
          parsedEp = seg.replace(/^ep-/i, '');
        }
      } else {
        parsedSlug = (parsed.searchParams.get('series') || parsed.searchParams.get('drama') || '').trim();
        const rawEpParam = (parsed.searchParams.get('ep') || '').trim().toLowerCase();
        if (rawEpParam === 'full-movie' || rawEpParam === 'movie') {
          parsedFullMovie = true;
        } else if (/^\d+$/.test(rawEpParam)) {
          parsedEp = rawEpParam;
        }
      }
    } catch {
      // ignore invalid watchUrl
    }
  }

  const cleanSlug =
    (payload.slug || '').trim() ||
    parsedSlug ||
    (stripRawMediaUrls(payload.title) || payload.title || 'series')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') ||
    'series';

  const rawEpText = String(payload.episodeRangeLabel || payload.episodeNumber || '').trim();
  const isMoviePost =
    Boolean(payload.isMovie) ||
    parsedFullMovie ||
    rawEpText.toLowerCase().includes('movie');

  if (isMoviePost) {
    return `${origin}/watch/${encodeURIComponent(cleanSlug)}/full-movie`;
  }

  const epMatch = rawEpText.match(/(\d+)/);
  const resolvedEp = epMatch ? epMatch[1] : parsedEp;
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    rawEpText.toLowerCase().includes('complete');

  if (resolvedEp && !isComplete) {
    return `${origin}/watch/${encodeURIComponent(cleanSlug)}/ep-${encodeURIComponent(String(parseInt(resolvedEp, 10) || 1))}`;
  }

  return `${origin}/watch/${encodeURIComponent(cleanSlug)}`;
};

const buildSeriesEpisodeProgressLine = (payload: StructuredReleaseFields): string | null => {
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');
  if (isMoviePost) return null;

  const totalEps =
    typeof payload.totalEpisodesCount === 'number' && payload.totalEpisodesCount > 0
      ? Math.floor(payload.totalEpisodesCount)
      : 0;

  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combinedLower = `${rawRange} ${rawEp}`.toLowerCase();
  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  const singleMatch = (rawRange || rawEp).match(/(\d+)/);

  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    combinedLower.includes('complete') ||
    (!rawRange && totalEps > 1 && Number(payload.episodeNumber) >= totalEps);

  if (isComplete) {
    if (totalEps > 0) {
      const totalPad = String(totalEps).padStart(2, '0');
      return `📺 Episodes: 01–${totalPad} • Total ${totalEps}/${totalEps} (Complete)`;
    }
    if (rangeMatch) {
      const startPad = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
      const endPad = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
      return `📺 Episodes: ${startPad}–${endPad} (Complete)`;
    }
    return '📺 Episodes: Complete Series';
  }

  if (rangeMatch) {
    const startNum = parseInt(rangeMatch[1], 10);
    const endNum = parseInt(rangeMatch[2], 10);
    const startPad = String(startNum).padStart(2, '0');
    const endPad = String(endNum).padStart(2, '0');
    const progressNum = Math.max(startNum, endNum);
    return totalEps > 0
      ? `📺 Episodes: ${startPad}–${endPad} • Total ${progressNum}/${totalEps}`
      : `📺 Episodes: ${startPad}–${endPad}`;
  }

  if (singleMatch) {
    const epNum = parseInt(singleMatch[1], 10);
    const epPad = String(epNum).padStart(2, '0');
    return totalEps > 0
      ? `📺 Episode: ${epPad} • Total ${epNum}/${totalEps}`
      : `📺 Episode: ${epPad}`;
  }

  return totalEps > 0 ? `📺 Episodes: Total ${totalEps}` : null;
};

const buildSpacedReleaseCaptionAndMarkup = (payload: StructuredReleaseFields): {
  caption: string;
  replyMarkup: { inline_keyboard: Array<Array<{ text: string; url: string }>> };
} => {
  const spacedTitleAndYear = formatSpacedTitle(payload.title || 'AsiaFlix Prime', payload.releaseYear);
  const seasonCode = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');
  const rangeMatch = rawEpText.match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  const singleMatch = rawEpText.match(/(\d+)/);
  const totalEps =
    typeof payload.totalEpisodesCount === 'number' && payload.totalEpisodesCount > 0
      ? Math.floor(payload.totalEpisodesCount)
      : 0;
  const uploadedEpNum = rangeMatch
    ? Math.max(parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10))
    : singleMatch
    ? parseInt(singleMatch[1], 10)
    : 0;
  const ep2Digit = singleMatch
    ? String(parseInt(singleMatch[1], 10)).padStart(2, '0')
    : '01';
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    rawEpText.toLowerCase().includes('complete') ||
    (!rangeMatch && totalEps > 1 && uploadedEpNum >= totalEps);

  const dividerLabel = isMoviePost
    ? formatSpacedLabel('Full Movie')
    : isComplete
    ? `${seasonCode} • ${formatSpacedLabel('Complete')}`
    : rangeMatch
    ? `${seasonCode} • ${formatSpacedLabel(
        `Episode ${String(parseInt(rangeMatch[1], 10)).padStart(2, '0')}-${String(
          parseInt(rangeMatch[2], 10)
        ).padStart(2, '0')}`
      )}`
    : `${seasonCode} • ${formatSpacedLabel(`Episode ${ep2Digit}`)}`;

  const totalEpisodesLine = isMoviePost
    ? `📺 Format: Full Movie`
    : isComplete
    ? totalEps > 0
      ? `📺 Total Episodes: ${totalEps}/${totalEps}`
      : `📺 Total Episodes: Complete`
    : totalEps > 0
    ? `📺 Total Episodes: ${uploadedEpNum || 1}/${totalEps}`
    : uploadedEpNum > 0
    ? `📺 Total Episodes: ${uploadedEpNum}`
    : null;

  const audioLabel = stripRawMediaUrls(payload.audioLabel) || 'Hindi Dubbed';
  const rawRatingStr = String(payload.rating ?? '8.5').replace(/\/10/g, '').trim() || '8.5';
  const ageRating = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const leadCastMax3 = formatTopThreeCastNames(payload.cast);
  const watchInAppUrl = buildCanonicalWatchInAppUrl(payload);
  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl = OFFICIAL_TELEGRAM_CHANNEL_URL;
  const backupChannelUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;

  const hasPixelDrain = Boolean(payload.hasPixelDrain || payload.isPixelDrainPost);
  const hasTeraBox = Boolean(payload.hasTeraBox);
  const hasFileNext = Boolean(payload.hasFileNext);
  const hasAnyDownloadHost = hasPixelDrain || hasTeraBox || hasFileNext;
  const hasStream =
    payload.hasStream !== undefined ? Boolean(payload.hasStream) : !hasAnyDownloadHost;
  const isDownloadOnly = !hasStream && hasAnyDownloadHost;

  const availParts: string[] = [];
  if (hasStream) availParts.push('Stream');
  if (hasPixelDrain) availParts.push('PixelDrain');
  if (hasTeraBox) availParts.push('TeraBox');
  if (hasFileNext) availParts.push('FileNext');
  const availableOptionsLine =
    availParts.length > 0
      ? `✅ Available: ${availParts.join(' • ')}`
      : null;

  const isSafeHttpUrl = (u?: string): u is string =>
    Boolean(u && /^https?:\/\//i.test(u.trim()));

  const caption = [
    `🎬 ${escapeTelegramHtml(spacedTitleAndYear)}`,
    `   ———-✨ ${escapeTelegramHtml(dividerLabel)} ✨———-`,
    '',
    `🔊 ${escapeTelegramHtml(audioLabel)} • 1080p FHD`,
    ...(totalEpisodesLine ? [escapeTelegramHtml(totalEpisodesLine)] : []),
    `⭐️ ${escapeTelegramHtml(rawRatingStr)}/10 • 🔞 ${escapeTelegramHtml(ageRating)}`,
    `👥 ${escapeTelegramHtml(leadCastMax3)}`,
    ...(availableOptionsLine ? [escapeTelegramHtml(availableOptionsLine)] : []),
    '',
    isDownloadOnly ? ` 📥 D O W N L O A D  N O W !` : ` 📌W A T C H  N O W !`,
    `  👉 <a href="${escapeTelegramHtml(watchInAppUrl)}">Click here...</a>`,
    '         ',
    `📲 <a href="${escapeTelegramHtml(installUrl)}">Install Official App</a>`,
    '',
    `📢 <a href="${escapeTelegramHtml(channelUrl)}">Official Channel</a> • 🛡 <a href="${escapeTelegramHtml(backupChannelUrl)}">Backup Channel</a>`,
    '',
    `— Team AsiaFlix Prime ✦`,
  ].join('\n');

  const keyboardRows: Array<Array<{ text: string; url: string }>> = [];
  if (isDownloadOnly) {
    keyboardRows.push([
      {
        text: '📥 Open Downloads in App',
        url: watchInAppUrl,
      },
    ]);
  } else {
    keyboardRows.push([
      {
        text: isMoviePost
          ? '▶️ Watch Full Movie in App'
          : '▶️ Watch Episodes in App',
        url: watchInAppUrl,
      },
    ]);
  }
  const hostButtons: Array<{ text: string; url: string }> = [];
  if (hasFileNext) {
    hostButtons.push({
      text: '📂 FileNext Cloud',
      url: isSafeHttpUrl(payload.fileNextUrl) ? payload.fileNextUrl.trim() : watchInAppUrl,
    });
  }
  if (hasTeraBox) {
    hostButtons.push({
      text: '☁️ TeraBox Link',
      url: isSafeHttpUrl(payload.teraBoxUrl) ? payload.teraBoxUrl.trim() : watchInAppUrl,
    });
  }
  if (hasPixelDrain) {
    hostButtons.push({
      text: '🔥 PixelDrain HD',
      url: isSafeHttpUrl(payload.pixelDrainUrl) ? payload.pixelDrainUrl.trim() : watchInAppUrl,
    });
  }
  for (let i = 0; i < hostButtons.length; i += 2) {
    keyboardRows.push(hostButtons.slice(i, i + 2));
  }
  keyboardRows.push([
    { text: '📲 Install App', url: installUrl },
    { text: '📢 Official Channel', url: channelUrl },
  ]);

  const replyMarkup = {
    inline_keyboard: keyboardRows,
  };

  return { caption, replyMarkup };
};

const replaceLegacyChannelLinksInText = (text: string): string =>
  text
    .replace(/https?:\/\/t\.me\/\+yJH68LvfrT9hZDVl\/?/gi, OFFICIAL_TELEGRAM_CHANNEL_URL)
    .replace(/https?:\/\/t\.me\/\+kdsMdfdfnSA1Zjll\/?/gi, OFFICIAL_TELEGRAM_VIP_GROUP_URL)
    .replace(/https?:\/\/t\.me\/aisaflixprime\/?/gi, OFFICIAL_TELEGRAM_CHANNEL_URL);

const normalizeReplyMarkupUrls = (markup: unknown): unknown => {
  if (!markup || typeof markup !== 'object') return markup;
  const obj = markup as { inline_keyboard?: Array<Array<Record<string, unknown>>> };
  if (!Array.isArray(obj.inline_keyboard)) return markup;
  return {
    ...obj,
    inline_keyboard: obj.inline_keyboard.map((row) =>
      Array.isArray(row)
        ? row.map((btn) =>
            btn && typeof btn === 'object' && typeof btn.url === 'string'
              ? { ...btn, url: replaceLegacyChannelLinksInText(btn.url) }
              : btn
          )
        : row
    ),
  };
};

const collectCandidateTokens = (
  bodyToken: unknown,
  env: Env
): string[] => {
  const extraTokens = (env.TELEGRAM_BOT_TOKENS || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim());
  const rawList = [
    typeof bodyToken === 'string' ? bodyToken.trim() : '',
    env.TELEGRAM_ASSISTANT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_STREAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_AGENT_BOT_TOKEN?.trim() || '',
    env.TELEGRAM_BACKUP_BOT_TOKEN?.trim() || '',
    ...extraTokens,
    env.TELEGRAM_REQUEST_BOT_TOKEN?.trim() || '',
  ];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const token of rawList) {
    if (token && isValidBotTokenFormat(token) && !seen.has(token)) {
      seen.add(token);
      valid.push(token);
    }
  }
  return valid;
};

const collectTargetChatIds = (
  body: Record<string, unknown>,
  env: Env
): string[] => {
  const rawTargets: string[] = [];
  if (Array.isArray(body.chatIds)) {
    for (const item of body.chatIds) {
      if (typeof item === 'string') {
        item.split(',').forEach((s) => rawTargets.push(s.trim()));
      }
    }
  }
  if (typeof body.chatId === 'string' && body.chatId.trim()) {
    body.chatId.split(',').forEach((s) => rawTargets.push(s.trim()));
  }

  if (rawTargets.length === 0) {
    const envChat = (env.TELEGRAM_STREAM_CHAT_ID || '').trim();
    const envMain = (env.TELEGRAM_MAIN_CHANNEL_ID || '-1003730319875').trim();
    const defaults = envChat
      ? envChat
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.toLowerCase() !== '@aisaflixprime' && s.toLowerCase() !== OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase())
      : [envMain, '-1005611533450'];
    rawTargets.push(...(defaults.length > 0 ? defaults : [envMain, '-1005611533450']));
  }

  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of rawTargets) {
    if (!raw || raw === '9127939787' || raw === '-1004303101631') continue;
    const key = raw.toLowerCase();
    if (isValidChatIdFormat(raw) && !seen.has(key)) {
      seen.add(key);
      valid.push(raw);
    }
  }
  return valid;
};

const toWsrv16x9Url = (rawUrl: string): string => {
  if (!rawUrl || !/^https:\/\//i.test(rawUrl)) return rawUrl;
  if (rawUrl.includes('wsrv.nl')) return rawUrl;
  return `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=1280&h=720&fit=cover&output=jpg`;
};

const isPermanentTelegramError = (description?: string): boolean =>
  /chat not found|not enough rights|need administrator rights|bot was kicked|forbidden|unauthorized/i.test(
    description || ''
  );

const detectImageMimeAndExt = (
  imageBase64: string,
  imageBin: Uint8Array | null
): { mime: string; ext: string } => {
  const headerMatch = imageBase64.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,/i);
  if (headerMatch) {
    const mime = headerMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : headerMatch[1].toLowerCase();
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    return { mime, ext };
  }
  if (imageBin && imageBin.length >= 4) {
    if (imageBin[0] === 0xff && imageBin[1] === 0xd8) return { mime: 'image/jpeg', ext: 'jpg' };
    if (imageBin[0] === 0x52 && imageBin[1] === 0x49 && imageBin[2] === 0x46 && imageBin[3] === 0x46) {
      return { mime: 'image/webp', ext: 'webp' };
    }
  }
  return { mime: 'image/png', ext: 'png' };
};

async function postReleaseToSingleTarget(
  token: string,
  chatId: string,
  caption: string,
  imageBin: Uint8Array | null,
  imageMime: string,
  imageExt: string,
  imageUrl: string,
  replyMarkup: unknown
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  if (imageBin && imageBin.length > 0) {
    try {
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append(
        'photo',
        new Blob([Uint8Array.from(imageBin)], { type: imageMime }),
        `asiaflix-stream-poster.${imageExt}`
      );
      form.append('caption', caption.slice(0, 1024));
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));

      const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const data = (await tgResp.json()) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
      };
      if (data.ok) {
        return { ok: true, messageId: data.result?.message_id };
      }
      if (isPermanentTelegramError(data.description)) {
        return { ok: false, error: data.description || 'Telegram permission/chat error.' };
      }
    } catch {
      // fall through to wsrv.nl URL / text fallback
    }
  }

  if (imageUrl && /^https:\/\//i.test(imageUrl)) {
    const candidatePhotos = Array.from(new Set([toWsrv16x9Url(imageUrl), imageUrl]));
    for (const photoCandidate of candidatePhotos) {
      try {
        const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            photo: photoCandidate,
            caption: caption.slice(0, 1024),
            parse_mode: 'HTML',
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          }),
        });
        const data = (await tgResp.json()) as {
          ok?: boolean;
          result?: { message_id?: number };
          description?: string;
        };
        if (data.ok) {
          return { ok: true, messageId: data.result?.message_id };
        }
        if (isPermanentTelegramError(data.description)) {
          return { ok: false, error: data.description || 'Telegram permission/chat error.' };
        }
      } catch {
        // try next URL variant
      }
    }
  }

  const msgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: caption.slice(0, 4096),
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
  });
  const msgData = (await msgResp.json()) as {
    ok?: boolean;
    result?: { message_id?: number };
    description?: string;
  };
  if (msgData.ok) {
    return { ok: true, messageId: msgData.result?.message_id };
  }
  return { ok: false, error: msgData.description || 'Telegram release post failed.' };
}

const recentReleaseDedupCache = new Map<string, number>();

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  try {
    const contentType = (context.request.headers.get('content-type') || '').toLowerCase();
    let body: Record<string, unknown> = {};
    let multipartPhotoBin: Uint8Array | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await context.request.formData();
      const photoEntry = formData.get('photo') || formData.get('image') || formData.get('file');
      if (photoEntry && typeof photoEntry !== 'string') {
        const ab = await photoEntry.arrayBuffer();
        if (ab.byteLength > 0) multipartPhotoBin = new Uint8Array(ab);
      }
      const chatIdsRaw = formData.get('chatIds');
      let parsedChatIds: unknown;
      if (typeof chatIdsRaw === 'string' && chatIdsRaw.trim()) {
        try {
          parsedChatIds = JSON.parse(chatIdsRaw);
        } catch {
          parsedChatIds = chatIdsRaw.split(',').map((s) => s.trim());
        }
      }
      const markupRaw = formData.get('replyMarkup');
      let parsedMarkup: unknown;
      if (typeof markupRaw === 'string' && markupRaw.trim()) {
        try {
          parsedMarkup = JSON.parse(markupRaw);
        } catch {}
      }
      body = {
        caption: formData.get('caption') ?? '',
        text: formData.get('text') ?? '',
        chatId: formData.get('chatId') ?? '',
        chatIds: parsedChatIds,
        imageUrl: formData.get('imageUrl') ?? '',
        photoUrl: formData.get('photoUrl') ?? '',
        imageBase64: formData.get('imageBase64') ?? '',
        title: formData.get('title') ?? '',
        botToken: formData.get('botToken') ?? '',
        replyMarkup: parsedMarkup,
      };
    } else {
      body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    }

    const rawCaptionInput =
      typeof body.caption === 'string' && body.caption.trim()
        ? body.caption.trim()
        : typeof body.text === 'string'
        ? body.text.trim()
        : '';

    const structuredTitle = typeof body.title === 'string' ? body.title.trim() : '';
    const hasSpacedTemplateAlready =
      rawCaptionInput.includes('-_--_--_--_-') && rawCaptionInput.includes('AsiaFlix Prime ✦');

    const builtFromStructured =
      structuredTitle && (!rawCaptionInput || body.useSpacedTemplate === true || !hasSpacedTemplateAlready)
        ? buildSpacedReleaseCaptionAndMarkup({
            title: structuredTitle,
            releaseYear:
              typeof body.releaseYear === 'string' || typeof body.releaseYear === 'number'
                ? body.releaseYear
                : undefined,
            seasonNumber: typeof body.seasonNumber === 'number' ? body.seasonNumber : 1,
            episodeNumber:
              typeof body.episodeNumber === 'string' || typeof body.episodeNumber === 'number'
                ? body.episodeNumber
                : undefined,
            episodeRangeLabel:
              typeof body.episodeRangeLabel === 'string' ? body.episodeRangeLabel : undefined,
            totalEpisodesCount:
              typeof body.totalEpisodesCount === 'number' ? body.totalEpisodesCount : undefined,
            isMovie: typeof body.isMovie === 'boolean' ? body.isMovie : undefined,
            isCompleteSeries:
              typeof body.isCompleteSeries === 'boolean' ? body.isCompleteSeries : undefined,
            audioLabel: typeof body.audioLabel === 'string' ? body.audioLabel : undefined,
            rating:
              typeof body.rating === 'string' || typeof body.rating === 'number'
                ? body.rating
                : undefined,
            ageRating: typeof body.ageRating === 'string' ? body.ageRating : undefined,
            cast: Array.isArray(body.cast)
              ? body.cast.filter((c): c is string => typeof c === 'string')
              : undefined,
            slug: typeof body.slug === 'string' ? body.slug : undefined,
            watchUrl: typeof body.watchUrl === 'string' ? body.watchUrl : undefined,
            installUrl: typeof body.installUrl === 'string' ? body.installUrl : undefined,
            bottomCredit: typeof body.bottomCredit === 'string' ? body.bottomCredit : undefined,
            statusText: typeof body.statusText === 'string' ? body.statusText : undefined,
            synopsis: typeof body.synopsis === 'string' ? body.synopsis : undefined,
            isPixelDrainPost:
              typeof body.isPixelDrainPost === 'boolean' ? body.isPixelDrainPost : undefined,
            hasStream: typeof body.hasStream === 'boolean' ? body.hasStream : undefined,
            hasPixelDrain: typeof body.hasPixelDrain === 'boolean' ? body.hasPixelDrain : undefined,
            hasTeraBox: typeof body.hasTeraBox === 'boolean' ? body.hasTeraBox : undefined,
            hasFileNext: typeof body.hasFileNext === 'boolean' ? body.hasFileNext : undefined,
            pixelDrainUrl: typeof body.pixelDrainUrl === 'string' ? body.pixelDrainUrl : undefined,
            teraBoxUrl: typeof body.teraBoxUrl === 'string' ? body.teraBoxUrl : undefined,
            fileNextUrl: typeof body.fileNextUrl === 'string' ? body.fileNextUrl : undefined,
          })
        : null;

    const captionSource = builtFromStructured
      ? builtFromStructured.caption
      : replaceLegacyChannelLinksInText(rawCaptionInput);
    const caption = captionSource.slice(0, 4096);
    const targetChatIds = collectTargetChatIds(body, context.env);
    const candidateTokens = collectCandidateTokens(body.botToken, context.env);

    if (!caption) {
      return Response.json({ ok: false, error: 'Release caption or text is required.' }, { status: 400 });
    }
    if (targetChatIds.length === 0) {
      return Response.json({ ok: false, error: 'No valid Telegram release channel/chat ID provided.' }, { status: 400 });
    }
    if (candidateTokens.length === 0) {
      return Response.json(
        {
          ok: false,
          error:
            'Telegram bot token not configured on server. Add TELEGRAM_STREAM_BOT_TOKEN or TELEGRAM_BOT_TOKEN in server environment variables.',
        },
        { status: 500 }
      );
    }

    const dedupKey = `${targetChatIds.slice().sort().join(',')}|${(structuredTitle || caption.slice(0, 120)).toLowerCase()}|${caption.length}`;
    const now = Date.now();
    for (const [k, ts] of recentReleaseDedupCache.entries()) {
      if (now - ts > 30_000) recentReleaseDedupCache.delete(k);
    }
    const prevTs = recentReleaseDedupCache.get(dedupKey);
    if (prevTs && now - prevTs < 30_000) {
      return Response.json({
        ok: true,
        deduplicated: true,
        skippedDuplicate: true,
      });
    }
    recentReleaseDedupCache.set(dedupKey, now);

    const rawReplyMarkup =
      body.replyMarkup && typeof body.replyMarkup === 'object'
        ? body.replyMarkup
        : builtFromStructured?.replyMarkup;
    const replyMarkup = normalizeReplyMarkupUrls(rawReplyMarkup);
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    const imageUrl =
      typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : typeof body.photoUrl === 'string'
        ? body.photoUrl.trim()
        : '';

    let imageBin: Uint8Array | null = multipartPhotoBin;
    if (!imageBin && imageBase64 && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(imageBase64)) {
      const b64 = imageBase64.split(',')[1] || '';
      const rawStr = atob(b64);
      imageBin = new Uint8Array(rawStr.length);
      for (let i = 0; i < rawStr.length; i++) imageBin[i] = rawStr.charCodeAt(i);
    }

    const { mime: imageMime, ext: imageExt } = detectImageMimeAndExt(imageBase64, imageBin);

    const results = await Promise.all(
      targetChatIds.map(async (chatId) => {
        let targetOutcome: { ok: boolean; messageId?: number; error?: string } = {
          ok: false,
          error: 'All configured bot tokens failed for target.',
        };
        for (const token of candidateTokens) {
          const attempt = await postReleaseToSingleTarget(
            token,
            chatId,
            caption,
            imageBin,
            imageMime,
            imageExt,
            imageUrl,
            replyMarkup
          );
          targetOutcome = attempt;
          if (attempt.ok) break;
        }
        return { chatId, ...targetOutcome };
      })
    );

    const succeeded = results.filter((r) => r.ok);
    if (succeeded.length > 0) {
      return Response.json({
        ok: true,
        messageId: succeeded[0].messageId,
        messageIds: succeeded.map((s) => ({ chatId: s.chatId, messageId: s.messageId })),
        results,
      });
    }

    return Response.json(
      {
        ok: false,
        error: results[0]?.error || 'Telegram release post failed across all targets.',
        results,
      },
      { status: 502 }
    );
  } catch {
    return Response.json({ ok: false, error: 'Telegram release proxy error.' }, { status: 500 });
  }
};
