interface Env {
  TELEGRAM_ASSISTANT_BOT_TOKEN?: string;
  TELEGRAM_STREAM_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_AGENT_BOT_TOKEN?: string;
  TELEGRAM_BACKUP_BOT_TOKEN?: string;
  TELEGRAM_REQUEST_BOT_TOKEN?: string;
  TELEGRAM_BOT_TOKENS?: string;
  TELEGRAM_PARTNER_BOT_TOKEN?: string;
  PARTNER_TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_STREAM_CHAT_ID?: string;
  TELEGRAM_MAIN_CHANNEL_ID?: string;
}

const OFFICIAL_TELEGRAM_CHANNEL_HANDLE = '@asiaflixprimeofficial';
const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/asiaflixprimeofficial';
const OFFICIAL_TELEGRAM_VIP_GROUP_URL = 'https://t.me/+grgdiwbNL6owZWE1';
const DEFAULT_PARTNER_MAIN_CHANNEL_URL = 'https://t.me/+bzp22wC1mkw3NjY1';
const DEFAULT_PARTNER_INDEX_URL = 'https://asiaflixprime.pages.dev/';
const DEFAULT_PARTNER_CREDIT_NAME = 'Kdrama by Pamir';
const BUILTIN_PARTNER_CHANNEL_IDS = ['-1003910670695', '-1004478664202'];
const ASIAFLIX_LOCKED_CHANNEL_IDS = new Set([
  '-1003730319875',
  '-1005611533450',
  '-1004303101631',
  '-1005623977250',
  '@asiaflixprimeofficial',
  '@aisaflixprime',
  '9127939787',
]);

const sanitizePublicHttpUrl = (raw?: string): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid or unsafe URLs
  }
  return '';
};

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

const buildSpacedTelegramTitle = (rawTitle: string, releaseYear?: number | string): string => {
  const titled = formatTitleWithUniqueYear(rawTitle, releaseYear).toUpperCase();
  const words = titled.split(/\s+/).filter(Boolean);
  return words.map((w) => w.split('').join(' ')).join('   ');
};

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
  postFormat?: 'asiaflix' | 'partner_pamir';
  bottomCredit?: string;
  partnerMainChannelUrl?: string;
  partnerIndexUrl?: string;
  statusText?: string;
  synopsis?: string;
}

const buildSpacedSeasonEpisodeLine = (payload: StructuredReleaseFields): string => {
  const seasonPrefix = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();

  if (payload.isMovie || combined.includes('movie')) {
    return 'F u l l   M o v i e  ·  1 0 8 0 p';
  }
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    combined.includes('complete') ||
    (!payload.episodeRangeLabel &&
      Boolean(payload.totalEpisodesCount) &&
      Number(payload.episodeNumber) >= Number(payload.totalEpisodesCount) &&
      Number(payload.totalEpisodesCount) > 1);
  if (isComplete) {
    return `${seasonPrefix} · C o m p l e t e   S e r i e s`;
  }

  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPad = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPad = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return `${seasonPrefix} · E p i s o d e  ${startPad} - ${endPad}`;
  }

  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    const pad = String(parseInt(singleMatch[1], 10)).padStart(2, '0');
    return `${seasonPrefix} · E p i s o d e  ${pad}`;
  }

  return `${seasonPrefix} · N o w   S t r e a m i n g`;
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

const formatTopTwoCastNames = (cast?: string[]): string => {
  if (!Array.isArray(cast) || cast.length === 0) return 'Top Asian Cast';
  const expanded = cast.flatMap((entry) =>
    String(entry || '')
      .replace(/^(?:starring|lead cast|cast)\s*[:\-]\s*/i, '')
      .split(/[,;|•\n/]+/)
  );
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const rawItem of expanded) {
    const clean = rawItem
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2 || INVALID_CAST_PLACEHOLDERS.has(clean.toLowerCase())) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(clean);
      if (cleaned.length >= 2) break;
    }
  }
  return cleaned.length > 0 ? cleaned.join(', ') : 'Top Asian Cast';
};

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

const buildPartnerPamirCaptionAndMarkup = (payload: StructuredReleaseFields): {
  caption: string;
  replyMarkup: { inline_keyboard: Array<Array<{ text: string; url: string }>> };
} => {
  const cleanTitle = (stripRawMediaUrls(payload.title) || payload.title || 'Asian Drama').trim();
  const statusSource = `${payload.statusText || ''} ${payload.episodeRangeLabel || ''}`.toLowerCase();
  const isOngoing =
    !payload.isCompleteSeries &&
    !payload.isMovie &&
    (statusSource.includes('ongoing') || statusSource.includes('airing') || statusSource.includes('streaming now'));
  const statusBadge = isOngoing ? '⏳ ONGOING' : '✅ COMPLETED';
  const audioLabel = (stripRawMediaUrls(payload.audioLabel) || 'HINDI DUBBED').toUpperCase();
  const filesCount = payload.isMovie
    ? '1 MOVIE'
    : payload.totalEpisodesCount && payload.totalEpisodesCount > 0
    ? String(payload.totalEpisodesCount)
    : payload.episodeRangeLabel
    ? stripRawMediaUrls(payload.episodeRangeLabel)
    : String(payload.episodeNumber || '1');
  const rawSynopsis = (stripRawMediaUrls(payload.synopsis) || `${cleanTitle} now streaming in HD with English & Hindi subtitles.`)
    .replace(/\s+/g, ' ')
    .trim();
  const safeSynopsis = rawSynopsis.length > 260 ? `${rawSynopsis.slice(0, 257).trimEnd()}...` : rawSynopsis;
  const creditName = stripRawMediaUrls(payload.bottomCredit) || DEFAULT_PARTNER_CREDIT_NAME;

  const watchInAppUrl = sanitizePublicHttpUrl(buildCanonicalWatchInAppUrl(payload)) || DEFAULT_PARTNER_INDEX_URL;
  const mainChannelUrl = sanitizePublicHttpUrl(payload.partnerMainChannelUrl) || DEFAULT_PARTNER_MAIN_CHANNEL_URL;
  const indexUrl = sanitizePublicHttpUrl(payload.partnerIndexUrl) || DEFAULT_PARTNER_INDEX_URL;

  const caption = [
    '🆕 <b>NEW DRAMA UPLOADED!</b>',
    '',
    `🎬 <b>${escapeTelegramHtml(cleanTitle)}</b> (${escapeTelegramHtml(statusBadge)})`,
    `🔊 <b>AUDIO:</b> ${escapeTelegramHtml(audioLabel)}`,
    '💬 <b>SUBS:</b> ENGLISH + HINDI',
    `🎞 <b>QUALITY:</b> 480P • 720P • 1080P | 📦 <b>FILES:</b> ${escapeTelegramHtml(filesCount)}`,
    '✨ <b>By:</b> Pamir K-Mix',
    '',
    '⚡ <b>Announcement:</b>',
    `<blockquote>${escapeTelegramHtml(safeSynopsis)}</blockquote>`,
    '',
    `<b>${escapeTelegramHtml(creditName)}</b>`,
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '❤️ Download/watch ❤️', url: watchInAppUrl },
        { text: 'Main Channel', url: mainChannelUrl },
      ],
      [{ text: 'Index', url: indexUrl }],
    ],
  };

  return { caption, replyMarkup };
};

const buildSpacedReleaseCaptionAndMarkup = (payload: StructuredReleaseFields): {
  caption: string;
  replyMarkup: { inline_keyboard: Array<Array<{ text: string; url: string }>> };
} => {
  if (payload.postFormat === 'partner_pamir') {
    return buildPartnerPamirCaptionAndMarkup(payload);
  }

  const spacedTitleWithYear = buildSpacedTelegramTitle(payload.title || 'AsiaFlix Prime', payload.releaseYear);
  const spacedSeasonEpisodeLine = buildSpacedSeasonEpisodeLine(payload);
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');

  const audioLabel = stripRawMediaUrls(payload.audioLabel) || 'Hindi Dubbed';
  const episodeProgressLine = isMoviePost ? null : buildSeriesEpisodeProgressLine(payload);
  const rawRatingStr = String(payload.rating ?? '8.5').replace(/\/10/g, '').trim() || '8.5';
  const ageRating = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const top2CastNames = formatTopTwoCastNames(payload.cast);
  const watchInAppUrl = buildCanonicalWatchInAppUrl(payload);
  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl = OFFICIAL_TELEGRAM_CHANNEL_URL;
  const vipGroupUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;
  const bottomCredit = stripRawMediaUrls(payload.bottomCredit) || 'AsiaFlix Prime ✦';

  const caption = [
    `🎬 ${escapeTelegramHtml(spacedTitleWithYear)}`,
    `\u2003\u2003${escapeTelegramHtml(spacedSeasonEpisodeLine)}`,
    '',
    '-_--_--_--_--_--_--_--_--_--_--_--_--_-',
    '',
    `🔊 ${escapeTelegramHtml(audioLabel)} • 1080p FHD`,
    ...(episodeProgressLine ? [escapeTelegramHtml(episodeProgressLine)] : []),
    `⭐️ ${escapeTelegramHtml(rawRatingStr)}/10 • 🔞 ${escapeTelegramHtml(ageRating)}`,
    `👥 ${escapeTelegramHtml(top2CastNames)}`,
    '',
    '-_--_--_--_--_--_--_--_--_--_--_--_--_-',
    '',
    `▶️ <a href="${escapeTelegramHtml(watchInAppUrl)}">${isMoviePost ? 'WATCH FULL MOVIE IN APP' : 'WATCH EPISODE IN APP'}</a>`,
    '',
    `📲 <a href="${escapeTelegramHtml(installUrl)}">Install Official App</a>`,
    '',
    `📢 <a href="${escapeTelegramHtml(channelUrl)}">Official Public Channel (${OFFICIAL_TELEGRAM_CHANNEL_HANDLE})</a> • 🛡️ <a href="${escapeTelegramHtml(vipGroupUrl)}">Backup Channel</a>`,
    '',
    escapeTelegramHtml(bottomCredit),
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '📲 Install App', url: installUrl },
        { text: '📢 Official Channel', url: channelUrl },
      ],
    ],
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
  env: Env,
  botProfile: 'primary' | 'partner'
): string[] => {
  if (botProfile === 'partner') {
    const partnerTok = (
      env.TELEGRAM_PARTNER_BOT_TOKEN ||
      env.PARTNER_TELEGRAM_BOT_TOKEN ||
      ''
    ).trim();
    return partnerTok && isValidBotTokenFormat(partnerTok) ? [partnerTok] : [];
  }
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

const isAsiaFlixLockedTarget = (target: string): boolean => {
  const low = target.trim().toLowerCase();
  return (
    ASIAFLIX_LOCKED_CHANNEL_IDS.has(low) ||
    low.includes('asiaflix') ||
    low.includes('aisaflix')
  );
};

const collectTargetChatIds = (
  body: Record<string, unknown>,
  env: Env,
  botProfile: 'primary' | 'partner'
): { targets: string[]; blockedPartnerTarget: boolean } => {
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
  const callerExplicitlySpecifiedTargets = rawTargets.some((t) => Boolean(t));

  if (botProfile === 'partner') {
    const allowedSet = new Set<string>(BUILTIN_PARTNER_CHANNEL_IDS.map((id) => id.toLowerCase()));
    if (Array.isArray(body.allowedPartnerChatIds)) {
      for (const item of body.allowedPartnerChatIds) {
        if (typeof item === 'string') {
          const clean = item.trim();
          if (clean && isValidChatIdFormat(clean) && !isAsiaFlixLockedTarget(clean)) {
            allowedSet.add(clean.toLowerCase());
          }
        }
      }
    }
    const candidateList = callerExplicitlySpecifiedTargets ? rawTargets : BUILTIN_PARTNER_CHANNEL_IDS;
    const seen = new Set<string>();
    const valid: string[] = [];
    let sawLockedOfficial = false;
    for (const raw of candidateList) {
      if (!raw) continue;
      if (isAsiaFlixLockedTarget(raw)) {
        sawLockedOfficial = true;
        continue;
      }
      const key = raw.toLowerCase();
      if (isValidChatIdFormat(raw) && allowedSet.has(key) && !seen.has(key)) {
        seen.add(key);
        valid.push(raw);
      }
    }
    return {
      targets: valid,
      blockedPartnerTarget: callerExplicitlySpecifiedTargets && valid.length === 0 && sawLockedOfficial,
    };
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
  return { targets: valid, blockedPartnerTarget: false };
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

    const botProfile: 'primary' | 'partner' = body.botProfile === 'partner' ? 'partner' : 'primary';
    const postFormat: 'asiaflix' | 'partner_pamir' =
      body.postFormat === 'partner_pamir' ? 'partner_pamir' : 'asiaflix';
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
            postFormat,
            bottomCredit: typeof body.bottomCredit === 'string' ? body.bottomCredit : undefined,
            partnerMainChannelUrl:
              typeof body.partnerMainChannelUrl === 'string' ? body.partnerMainChannelUrl : undefined,
            partnerIndexUrl:
              typeof body.partnerIndexUrl === 'string' ? body.partnerIndexUrl : undefined,
            statusText: typeof body.statusText === 'string' ? body.statusText : undefined,
            synopsis: typeof body.synopsis === 'string' ? body.synopsis : undefined,
          })
        : null;

    const captionSource = builtFromStructured
      ? builtFromStructured.caption
      : replaceLegacyChannelLinksInText(rawCaptionInput);
    const caption = captionSource.slice(0, 4096);
    const { targets: targetChatIds, blockedPartnerTarget } = collectTargetChatIds(
      body,
      context.env,
      botProfile
    );
    const candidateTokens = collectCandidateTokens(body.botToken, context.env, botProfile);

    if (!caption) {
      return Response.json({ ok: false, error: 'Release caption or text is required.' }, { status: 400 });
    }
    if (blockedPartnerTarget) {
      return Response.json(
        {
          ok: false,
          error: 'Partner bot (@DRAMASERIALAI_bot) is restricted to Partner channels and cannot post to AsiaFlix official channels.',
        },
        { status: 403 }
      );
    }
    if (targetChatIds.length === 0) {
      return Response.json({ ok: false, error: 'No valid Telegram release channel/chat ID provided.' }, { status: 400 });
    }
    if (candidateTokens.length === 0) {
      return Response.json(
        {
          ok: false,
          error:
            botProfile === 'partner'
              ? 'Partner Telegram bot token not configured on server. Add TELEGRAM_PARTNER_BOT_TOKEN in server environment variables.'
              : 'Telegram bot token not configured on server. Add TELEGRAM_STREAM_BOT_TOKEN or TELEGRAM_BOT_TOKEN in server environment variables.',
        },
        { status: 500 }
      );
    }

    const dedupKey = `${botProfile}|${postFormat}|${targetChatIds.slice().sort().join(',')}|${(structuredTitle || caption.slice(0, 120)).toLowerCase()}|${caption.length}`;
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
