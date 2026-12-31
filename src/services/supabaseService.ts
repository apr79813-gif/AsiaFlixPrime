import { supabase, ADMIN_EMAIL, ADMIN_EMAILS, isOwnerAdminEmail } from '../lib/supabase';
import { DramaItem, AudioType, DramaCategory, DramaStatus, ReleaseNotification, EpisodeItem, WatchlistEntry, SubtitleTrackItem, AsiaFlixUseVideoItem } from '../types/drama';
import { formatPermanentTimestamp } from './scheduleHelper';
import { parseSheetSubtitleCell, parseSheetAudioCell, normalizeUniversalAssetUrl } from './vipPlayerHelper';
import { getPersistentDeviceId } from '../utils/deviceIdentity';

export const CATALOG_CACHE_STORAGE_KEY = 'asiaflix_catalog_cache_v2';

export function loadCachedCatalog(): DramaItem[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as DramaItem[]) : null;
  } catch {
    return null;
  }
}

export function saveCachedCatalog(dramas: DramaItem[]): void {
  if (typeof window === 'undefined' || !Array.isArray(dramas) || dramas.length === 0) return;
  try {
    localStorage.setItem(CATALOG_CACHE_STORAGE_KEY, JSON.stringify(dramas));
  } catch {
    // Ignore storage quota overflow
  }
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs = 5000): Promise<T | null> {
  let timer: number | undefined;
  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = window.setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([promise, timeoutPromise]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

export function normalizeApkUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (!/^https?:\/\//i.test(trimmed)) return '';
  if (trimmed.includes('huggingface.co') && /\/blob\//i.test(trimmed)) {
    return trimmed.replace(/\/blob\//i, '/resolve/');
  }
  if (trimmed.includes('github.com') && /\/blob\//i.test(trimmed)) {
    return trimmed
      .replace('https://github.com/', 'https://raw.githubusercontent.com/')
      .replace('http://github.com/', 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }
  return normalizeUniversalAssetUrl(trimmed) || trimmed;
}

export function parseAsiaFlixUseApkUrl(rawCell: string): string | undefined {
  const text = (rawCell || '').trim();
  if (!text) return undefined;
  const lines = text
    .split(/\r?\n|;(?=\s*[^=\n]*https?:\/\/)/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
    if (!urlMatch) continue;
    const rawUrl = urlMatch[0].replace(/[,;]+$/, '');
    const beforeUrl = line.slice(0, line.indexOf(urlMatch[0])).trim().toLowerCase();
    const isApkLabel =
      /^\s*(?:apk|android\s*apk|official\s*apk|app\s*apk|download\s*apk)\s*[:=\-|>]?$/i.test(beforeUrl) ||
      beforeUrl.includes('apk');
    const isApkExt = /\.apk(?:[?#]|$)/i.test(rawUrl);
    if (isApkLabel || isApkExt) {
      const normalized = normalizeApkUrl(rawUrl);
      if (normalized) return normalized;
    }
  }
  return undefined;
}

export function parseAsiaFlixUseCell(rawCell: string): AsiaFlixUseVideoItem[] {
  const text = (rawCell || '').trim();
  if (!text) return [];
  const items: AsiaFlixUseVideoItem[] = [];
  const seenUrls = new Set<string>();
  const lines = text
    .split(/\r?\n|;(?=\s*[^=\n]*https?:\/\/)/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
    if (!urlMatch) return;
    const rawUrl = urlMatch[0].replace(/[,;]+$/, '');
    const beforeUrl = line.slice(0, line.indexOf(urlMatch[0])).trim();
    const lowerBefore = beforeUrl.toLowerCase();
    if (
      /^\s*(?:apk|android\s*apk|official\s*apk|app\s*apk|download\s*apk)\s*[:=\-|>]?$/i.test(beforeUrl) ||
      (lowerBefore.includes('apk') && /\.apk(?:[?#]|$)/i.test(rawUrl)) ||
      /\.apk(?:[?#]|$)/i.test(rawUrl)
    ) {
      return;
    }
    const normalizedUrl = normalizeUniversalAssetUrl(rawUrl) || rawUrl;
    if (!normalizedUrl || seenUrls.has(normalizedUrl)) return;
    seenUrls.add(normalizedUrl);

    const cleanedTitle = beforeUrl
      .replace(/^[\-\*\d.\)]+\s*/, '')
      .replace(/\s*[:=\-|>]+\s*$/, '')
      .trim();

    items.push({
      id: `afp-use-${idx + 1}`,
      title: cleanedTitle || `Official Video Guide #${items.length + 1}`,
      url: normalizedUrl,
    });
  });

  return items;
}

export function parseHeroBanner2Cell(rawCell: string): string | undefined {
  const trimmed = (rawCell || '').trim();
  if (!trimmed) return undefined;
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (!urlMatch) return undefined;
  const rawUrl = urlMatch[0].replace(/[,;]+$/, '');
  return normalizeUniversalAssetUrl(rawUrl) || rawUrl;
}

export function parseGroupPostCell(rawCell: string): string | undefined {
  const trimmed = (rawCell || '').trim();
  if (!trimmed) return undefined;
  const lines = trimmed
    .split(/\r?\n|;(?=\s*[^=\n]*https?:\/\/)/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines.length > 0 ? lines : [trimmed]) {
    const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
    if (!urlMatch) continue;
    const rawUrl = urlMatch[0].replace(/[,;]+$/, '');
    const driveFileMatch =
      rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
      rawUrl.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i);
    if (driveFileMatch) {
      return `https://drive.google.com/thumbnail?id=${driveFileMatch[1]}&sz=w1600`;
    }
    return normalizeUniversalAssetUrl(rawUrl) || rawUrl;
  }
  return undefined;
}

export interface SupabaseTitleRow {
  id: string;
  title: string;
  slug: string;
  content_type: string;
  release_year: number;
  description: string;
  poster_url: string;
  backdrop_url: string;
  status: string;
  is_featured: boolean;
  is_trending: boolean;
  is_published: boolean;
  created_at: string;
}

export interface SupabaseAudioRow {
  id: string;
  title_id: string;
  audio_type: string;
  language_label?: string;
  quality_label?: string;
}

export interface SupabaseUploadRow {
  id: string;
  title_id: string;
  audio_version_id?: string;
  upload_format: string;
  display_label?: string;
  telegram_url: string;
  episode_number?: number;
  episode_start?: number;
  episode_end?: number;
  sort_order: number;
}

// Fetch all published titles with audio versions and uploads
export async function fetchDramasFromSupabase(): Promise<DramaItem[] | null> {
  try {
    const { data: titles, error: titlesError } = await supabase
      .from('titles')
      .select('*')
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    if (titlesError || !titles || titles.length === 0) {
      console.warn('Supabase fetch notice: no published titles or error', titlesError);
      return null;
    }

    const titleIds = titles.map((t) => t.id);

    // Fetch audios
    const { data: audioRows } = await supabase
      .from('audio_versions')
      .select('*')
      .in('title_id', titleIds);

    // Fetch uploads
    const { data: uploadRows } = await supabase
      .from('uploads')
      .select('*')
      .in('title_id', titleIds)
      .order('sort_order', { ascending: true });

    const dramas: DramaItem[] = titles.map((t) => {
      const audios = (audioRows || []).filter((a) => a.title_id === t.id);
      const uploads = (uploadRows || []).filter((u) => u.title_id === t.id);

      const availableAudios: AudioType[] = audios.length > 0
        ? (Array.from(
            new Set(
              audios.map((a) =>
                a.audio_type === 'Original'
                  ? 'Original / Eng Sub'
                  : a.audio_type === 'Fan Dubbed'
                  ? 'Hindi Fan Dubbed'
                  : a.audio_type
              )
            )
          ) as AudioType[])
        : ['Hindi Dubbed'];

      const episodes: EpisodeItem[] = uploads.map((u, idx) => {
        const foundAudio = audios.find((a) => a.id === u.audio_version_id);
        const mappedAudio = foundAudio 
          ? ((foundAudio.audio_type === 'Original'
              ? 'Original / Eng Sub'
              : foundAudio.audio_type === 'Fan Dubbed'
              ? 'Hindi Fan Dubbed'
              : foundAudio.audio_type) as AudioType)
          : availableAudios[0] || 'Hindi Dubbed';

        const epNum = u.episode_number || (u.upload_format === 'complete_series' ? 1 : idx + 1);
        const parsedSubs = u.display_label
          ? parseSheetSubtitleCell(u.display_label, { isDedicatedSubtitleCol: false })
          : [];
        const epSubMap: Record<string, SubtitleTrackItem> = {};
        parsedSubs.forEach((s) => {
          epSubMap[s.code] = { code: s.code, label: s.label, langTag: s.langTag, url: s.url };
        });
        const parsedAudio = u.display_label ? parseSheetAudioCell(u.display_label) : null;
        const isTelegramUrl = /(?:t\.me|telegram\.me|telegram\.dog)\//i.test(u.telegram_url || '');
        const directStreamUrl =
          u.telegram_url && /^https?:\/\//i.test(u.telegram_url) && !isTelegramUrl
            ? normalizeUniversalAssetUrl(u.telegram_url)
            : undefined;

        return {
          id: u.id,
          episodeNumber: u.episode_number || (u.upload_format === 'complete_series' ? 'Full Pack' : idx + 1),
          title: u.display_label || `${t.title} ${u.upload_format}`,
          audio: mappedAudio,
          telegramUrl: isTelegramUrl ? u.telegram_url : '',
          ...(directStreamUrl && mappedAudio === 'Hindi Dubbed' ? { streamLink: directStreamUrl } : {}),
          ...(directStreamUrl && (mappedAudio === 'Hindi Fan Dubbed' || mappedAudio === 'Fan Dubbed')
            ? { hindiFanDubStreamLink: directStreamUrl }
            : {}),
          ...(directStreamUrl && mappedAudio === 'Original / Eng Sub' ? { engSubStreamLink: directStreamUrl } : {}),
          duration: u.upload_format === 'complete_series' ? 'Full Binge' : '60m',
          quality: '1080p FHD',
          isMerged: u.upload_format === 'merged_episodes' || u.upload_format === 'complete_series',
          format: (u.upload_format === 'complete_series' ? 'merged' : 'single') as any,
          ...(Object.keys(epSubMap).length > 0 ? { subtitles: epSubMap } : {}),
          ...(parsedAudio?.hindiAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum)
            ? { hindiCustomAudioLink: parsedAudio?.hindiAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum) }
            : {}),
          ...(parsedAudio?.fanDubAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum)
            ? {
                fanDubCustomAudioLink: parsedAudio?.fanDubAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum),
                fanDubAudioMode: parsedAudio?.fanDubAudioModeMap.get(epNum) || 'full',
              }
            : {}),
          ...(parsedAudio?.origAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum)
            ? { origCustomAudioLink: parsedAudio?.origAudioMap.get(epNum) || parsedAudio?.defaultAudioMap.get(epNum) }
            : {}),
        };
      });

      // Share single video URL across Hindi/Fan/Original tracks for matching episodes, or play external audio URL itself when no video exists
      const borrowedTrackEpisodes: EpisodeItem[] = [];
      episodes.forEach((ep) => {
        const epNum = typeof ep.episodeNumber === 'number' ? ep.episodeNumber : 1;
        const otherWithVideo = episodes.find(
          (other) =>
            (typeof other.episodeNumber === 'number' ? other.episodeNumber : 1) === epNum &&
            (other.engSubStreamLink || other.streamLink || other.hindiFanDubStreamLink)
        );
        const sharedVideo =
          ep.engSubStreamLink ||
          ep.streamLink ||
          ep.hindiFanDubStreamLink ||
          otherWithVideo?.engSubStreamLink ||
          otherWithVideo?.streamLink ||
          otherWithVideo?.hindiFanDubStreamLink;
        if (ep.hindiCustomAudioLink && !ep.streamLink) {
          ep.streamLink = sharedVideo || ep.hindiCustomAudioLink;
          if (!availableAudios.includes('Hindi Dubbed')) availableAudios.push('Hindi Dubbed');
        }
        if (ep.fanDubCustomAudioLink && !ep.hindiFanDubStreamLink) {
          ep.hindiFanDubStreamLink = sharedVideo || ep.fanDubCustomAudioLink;
          if (!availableAudios.includes('Hindi Fan Dubbed')) availableAudios.push('Hindi Fan Dubbed');
        }
        if (ep.origCustomAudioLink && !ep.engSubStreamLink) {
          ep.engSubStreamLink = sharedVideo || ep.origCustomAudioLink;
          if (!availableAudios.includes('Original / Eng Sub')) availableAudios.push('Original / Eng Sub');
        }

        const ensureBorrowedTrackRow = (trackName: AudioType) => {
          const existsInList =
            episodes.some(
              (item) =>
                item.episodeNumber === ep.episodeNumber &&
                (trackName === 'Hindi Fan Dubbed'
                  ? item.audio === 'Hindi Fan Dubbed' || item.audio === 'Fan Dubbed'
                  : item.audio === trackName)
            ) ||
            borrowedTrackEpisodes.some(
              (item) => item.episodeNumber === ep.episodeNumber && item.audio === trackName
            );
          if (!existsInList) {
            borrowedTrackEpisodes.push({
              ...ep,
              id: `${ep.id}-${trackName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              audio: trackName,
            });
          }
        };

        if (ep.hindiCustomAudioLink) ensureBorrowedTrackRow('Hindi Dubbed');
        if (ep.fanDubCustomAudioLink) ensureBorrowedTrackRow('Hindi Fan Dubbed');
        if (ep.origCustomAudioLink) ensureBorrowedTrackRow('Original / Eng Sub');
      });
      if (borrowedTrackEpisodes.length > 0) {
        episodes.push(...borrowedTrackEpisodes);
      }

      // Map content_type (restore 'Anime' if stored via 'Other Drama' + genre/genres tag)
      const rawGenreStr = String(
        (t as unknown as { genre?: string; genres?: string | string[] }).genre ||
          (Array.isArray((t as unknown as { genres?: string[] }).genres)
            ? (t as unknown as { genres?: string[] }).genres?.join(' ')
            : (t as unknown as { genres?: string }).genres) ||
          ''
      ).toLowerCase();
      let category: DramaCategory = 'K-Drama';
      if (t.content_type === 'Anime' || /\b(anime|donghua)\b/i.test(rawGenreStr)) category = 'Anime';
      else if (t.content_type === 'C-Drama') category = 'C-Drama';
      else if (t.content_type === 'Movie') category = 'Asian Movies';
      else if (t.content_type === 'Other Drama') category = 'Hollywood / Bollywood';

      // Map status
      let status: DramaStatus = 'Now Streaming (Ongoing)';
      if (t.status === 'Completed' || t.status === 'Released') status = 'Completed (Full Series)';
      else if (t.status === 'Coming Soon') status = 'Coming Soon';

      const mainTelegram = uploads[0]?.telegram_url || 'https://t.me/+grgdiwbNL6owZWE1';
      const parsedGroupPost = parseGroupPostCell(
        (t as unknown as { group_post_image?: string; group_post?: string; group_post_url?: string }).group_post_image ||
          (t as unknown as { group_post?: string }).group_post ||
          (t as unknown as { group_post_url?: string }).group_post_url ||
          ''
      );

      return {
        id: t.slug || t.id,
        title: t.title,
        category,
        releaseYear: t.release_year || 2026,
        status,
        rating: 9.3,
        poster: t.poster_url || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700',
        backdrop: (t as any).hero_banner || t.backdrop_url || t.poster_url || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1400',
        heroBanner: (t as any).hero_banner || t.backdrop_url || undefined,
        heroBanner2: (t as any).hero_banner_2 || undefined,
        ...(parsedGroupPost ? { groupPostUrl: parsedGroupPost, groupPostImage: parsedGroupPost } : {}),
        director: (t as any).director || undefined,
        synopsis: t.description || 'Watch on AsiaFlix Prime Private Channel in clean 1080p FHD.',
        cast: ['AsiaFlix Exclusive'],
        tags: [category, availableAudios[0] || 'Hindi Dubbed'],
        scheduleInfo: uploads.length > 0 ? `${uploads.length} Uploads` : '1080p FHD Drops',
        availableAudios,
        defaultAudio: availableAudios[0] || 'Hindi Dubbed',
        isFeatured: t.is_featured,
        isTrending: t.is_trending,
        totalEpisodes: uploads.length || 16,
        qualityBadge: '1080p FHD',
        telegramUrl: mainTelegram,
        episodes: episodes.length > 0 ? episodes : [
          {
            id: `ep-${t.id}-1`,
            episodeNumber: 'Full Pack',
            title: `${t.title} 1080p FHD Pack`,
            audio: availableAudios[0] || 'Hindi Dubbed',
            telegramUrl: mainTelegram,
            duration: 'Full Series',
            quality: '1080p FHD',
            isMerged: true,
          },
        ],
      };
    });

    return dramas;
  } catch (err) {
    console.error('Failed to query Supabase database:', err);
    return null;
  }
}

// Fetch published release notifications from Supabase (filtering out hidden system and user rows)
export async function fetchNotificationsFromSupabase(): Promise<ReleaseNotification[] | null> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('*')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !data || data.length === 0) return null;

    // Hide any system snapshot, user account, analytics, or violation rows
    const publicNotifs = data.filter((n) => !isInternalRecord(n.heading));

    return publicNotifs.map((n) => {
      const heading = n.heading || '';
      const msg = n.message || '';
      const headingLower = heading.toLowerCase();
      const msgLower = msg.toLowerCase();
      const createdDate = n.created_at ? new Date(n.created_at) : new Date();
      const createdAtMs = isNaN(createdDate.getTime()) ? Date.now() : createdDate.getTime();

      let type: ReleaseNotification['type'] = 'announcement';
      let badge: string | undefined = undefined;

      if (headingLower.includes('issue fixed') || heading.includes('✅')) {
        type = 'fix';
        badge = '✅ ISSUE FIXED';
      } else if (headingLower.includes('issue reported') || heading.includes('⚠️')) {
        type = 'issue';
        badge = '⚠️ UNDER FIX';
      } else if (/ep\s*\d+|added|full\s*(?:series|movie)|coming\s*soon/i.test(msgLower)) {
        type = 'new_episode';
      }

      return {
        id: n.id,
        title: heading,
        message: msg,
        timestamp: formatPermanentTimestamp(createdDate),
        createdAtMs,
        isRead: false,
        type,
        badge,
      };
    });
  } catch {
    return null;
  }
}

export const SNAPSHOT_SYSTEM_KEY_V2 = '__SYSTEM_SHEET_SNAPSHOT_V2__';

// Fetch Google Sheet catalog snapshot from Supabase hidden system row
export async function fetchSheetSnapshotFromSupabase(key: string = SNAPSHOT_SYSTEM_KEY_V2): Promise<Record<string, any> | null> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('heading', key)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error || !data || data.length === 0) return null;
    const parsed = JSON.parse(data[0].message || '{}');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    console.warn('Error reading sheet snapshot from Supabase:', err);
    return null;
  }
}

// Upsert Google Sheet catalog snapshot into Supabase hidden system row
export async function saveSheetSnapshotToSupabase(snapshotObj: Record<string, any>, key: string = SNAPSHOT_SYSTEM_KEY_V2): Promise<boolean> {
  try {
    const messageJson = JSON.stringify(snapshotObj);

    const { data: existing } = await supabase
      .from('release_notifications')
      .select('id')
      .eq('heading', key)
      .limit(1);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message: messageJson,
          is_published: true,
          published_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);

      return !error;
    } else {
      const { error } = await supabase
        .from('release_notifications')
        .insert({
          heading: key,
          message: messageJson,
          is_published: true,
          published_at: new Date().toISOString(),
        });

      return !error;
    }
  } catch (err) {
    console.warn('Error saving sheet snapshot to Supabase:', err);
    return false;
  }
}

export const DEFAULT_PRIMARY_SHEET_URL = '/api/catalog-sheet';

export function sanitizeHttpUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or dangerous schemes (javascript:, data:, etc.)
  }
  return '';
}

export interface AdConfig {
  enabled: boolean;
  banner728Key: string;
  adDomain: string;
  nativeScriptSrc: string;
  nativeContainerId: string;
  customBannerHtml: string;
  customNativeHtml: string;
  showHomeBanner: boolean;
  showModalBanner: boolean;
  showFooterNative: boolean;
  showPopupAd: boolean;
  popupIntervalSeconds: number;
  showVideoAds?: boolean;
  showMidCatalogBanners?: boolean;
  hideTelegramSeriesLinks?: boolean;
  videoAdUrls?: string[];
  vastTagUrl?: string;
  videoAdClickUrl?: string;
  videoAdSkipAfterSec?: number;
  defaultPartnerIframeScalePct?: number;
  perSeriesIframeScaleMap?: Record<string, number>;
  audioWatermarkEnabled?: boolean;
  audioWatermarkVolume?: number;
  defaultDubbedByName?: string;
  perSeriesDubbedByMap?: Record<string, string>;
  primarySheetUrl?: string;
  installSocialProofBadge?: string;
  directAdLinkUrl?: string;
  verifyDirectAdUrl1?: string;
  verifyDirectAdUrl2?: string;
  verifyDirectAdUrl3?: string;
  popunderScriptCode?: string;
  smartClickAdEnabled?: boolean;
  smartClickAdCooldownSec?: number;
  smartClickAdMaxPerSession?: number;
  popunderGlobalMode?: boolean;
  teraBoxStoreUrl?: string;
  teraBoxIosStoreUrl?: string;
  teraBoxPcStoreUrl?: string;
  fileNextStoreUrl?: string;
  fileNextMacStoreUrl?: string;
  allowIosWebApp?: boolean;
  allowDesktopApp?: boolean;
  allowIosSafariFallback?: boolean;
}

export const AD_CONFIG_KEY = '__AD_CONFIG__';
export const AD_CONFIG_STORAGE_KEY = 'asiaflix_ad_config_v2';
export const AD_CONFIG_UPDATED_EVENT = 'asiaflix_ad_config_updated';

export const DEFAULT_AD_CONFIG: AdConfig = {
  enabled: false,
  banner728Key: 'feba36fe11182be18bd172b85f043722',
  adDomain: 'bancadeltempoidea.org',
  nativeScriptSrc: 'https://bancadeltempoidea.org/21/bb8e0cf142cc695370f42b82967f601b',
  nativeContainerId: 'container-bb8e0cf142cc695370f42b82967f601b',
  customBannerHtml: '',
  customNativeHtml: '',
  showHomeBanner: true,
  showModalBanner: true,
  showFooterNative: true,
  showPopupAd: false,
  popupIntervalSeconds: 90,
  showVideoAds: false,
  showMidCatalogBanners: true,
  hideTelegramSeriesLinks: true,
  videoAdUrls: [],
  vastTagUrl: '',
  videoAdClickUrl: '',
  videoAdSkipAfterSec: 5,
  defaultPartnerIframeScalePct: 1000,
  perSeriesIframeScaleMap: {},
  audioWatermarkEnabled: true,
  audioWatermarkVolume: 0.22,
  defaultDubbedByName: 'AsiaFlix Prime',
  perSeriesDubbedByMap: {},
  primarySheetUrl: DEFAULT_PRIMARY_SHEET_URL,
  installSocialProofBadge: '1.2M+ Installs • 4.9★',
  directAdLinkUrl: '',
  verifyDirectAdUrl1: '',
  verifyDirectAdUrl2: '',
  verifyDirectAdUrl3: '',
  popunderScriptCode: '',
  smartClickAdEnabled: false,
  smartClickAdCooldownSec: 120,
  smartClickAdMaxPerSession: 8,
  popunderGlobalMode: false,
  teraBoxStoreUrl: 'https://play.google.com/store/apps/details?id=com.dubox.drive',
  teraBoxIosStoreUrl: 'https://apps.apple.com/app/terabox-cloud-storage-space/id1509453185',
  teraBoxPcStoreUrl: 'https://apps.microsoft.com/detail/xp8bz39v4j50xj',
  fileNextStoreUrl: 'https://play.google.com/store/apps/details?id=in.filenext.app',
  fileNextMacStoreUrl: 'https://apps.apple.com/us/app/filenext-cloud-drive-player/id6819375603?mt=12',
  allowIosWebApp: true,
  allowDesktopApp: false,
  allowIosSafariFallback: true,
};

export function getMidRollAdBreakThresholds(durationSeconds: number): number[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 90) return [];
  // Strictly 1 single skippable Mid-Roll Ad break per episode/movie at 35% progress
  return [0.35];
}

function normalizeAdConfig(raw: any): AdConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AD_CONFIG };

  const cleanKey =
    typeof raw.banner728Key === 'string' && raw.banner728Key.trim()
      ? raw.banner728Key.trim().replace(/[^a-zA-Z0-9_-]/g, '')
      : DEFAULT_AD_CONFIG.banner728Key;

  const cleanDomain =
    typeof raw.adDomain === 'string' && raw.adDomain.trim()
      ? raw.adDomain
          .trim()
          .replace(/^https?:\/\//i, '')
          .replace(/\/.*$/, '')
          .replace(/[^a-zA-Z0-9.-]/g, '')
      : DEFAULT_AD_CONFIG.adDomain;

  const cleanNativeSrc =
    typeof raw.nativeScriptSrc === 'string' && raw.nativeScriptSrc.trim()
      ? raw.nativeScriptSrc.trim()
      : DEFAULT_AD_CONFIG.nativeScriptSrc;

  const cleanContainerId =
    typeof raw.nativeContainerId === 'string' && raw.nativeContainerId.trim()
      ? raw.nativeContainerId.trim().replace(/[^a-zA-Z0-9_-]/g, '')
      : DEFAULT_AD_CONFIG.nativeContainerId;

  const rawInterval = Number(raw.popupIntervalSeconds);
  const safeInterval =
    Number.isFinite(rawInterval) && rawInterval > 0
      ? Math.max(15, Math.min(3600, Math.round(rawInterval)))
      : DEFAULT_AD_CONFIG.popupIntervalSeconds;

  const rawVideoAdCandidates: string[] = Array.isArray(raw.videoAdUrls)
    ? raw.videoAdUrls
    : typeof raw.videoAdUrls === 'string'
    ? raw.videoAdUrls.split(/[\n,]+/)
    : [];
  const cleanVideoAdUrls = Array.from(
    new Set(
      rawVideoAdCandidates
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, 30);

  const rawVastCandidates: string[] = Array.isArray(raw.vastTagUrl)
    ? raw.vastTagUrl
    : typeof raw.vastTagUrl === 'string'
    ? raw.vastTagUrl.split(/[\r\n,\s]+/)
    : [];
  const cleanVastTagUrl = Array.from(
    new Set(
      rawVastCandidates
        .map((u) => {
          const t = typeof u === 'string' ? u.trim() : '';
          if (!t) return '';
          return t.startsWith('//') ? `https:${t}` : t;
        })
        .filter((u) => /^https?:\/\//i.test(u))
    )
  )
    .slice(0, 5)
    .join('\n');

  const cleanVideoAdClickUrl =
    typeof raw.videoAdClickUrl === 'string' && /^https?:\/\//i.test(raw.videoAdClickUrl.trim())
      ? raw.videoAdClickUrl.trim()
      : '';

  const rawSkipSec = Number(raw.videoAdSkipAfterSec);
  const safeSkipAfterSec =
    Number.isFinite(rawSkipSec) && rawSkipSec > 0
      ? Math.max(1, Math.min(30, Math.round(rawSkipSec)))
      : 5;

  const rawDefaultScale = Number(raw.defaultPartnerIframeScalePct);
  const safeDefaultScalePct =
    Number.isFinite(rawDefaultScale) && rawDefaultScale >= 100
      ? Math.max(100, Math.min(1500, Math.round(rawDefaultScale)))
      : 1000;

  const cleanPerSeriesScaleMap: Record<string, number> = {};
  if (raw.perSeriesIframeScaleMap && typeof raw.perSeriesIframeScaleMap === 'object' && !Array.isArray(raw.perSeriesIframeScaleMap)) {
    for (const [k, v] of Object.entries(raw.perSeriesIframeScaleMap)) {
      const key = typeof k === 'string' ? k.trim() : '';
      const num = Number(v);
      if (key && Number.isFinite(num) && num >= 100) {
        cleanPerSeriesScaleMap[key] = Math.max(100, Math.min(1500, Math.round(num)));
      }
    }
  }

  const rawWatermarkVol = Number(raw.audioWatermarkVolume);
  const safeWatermarkVolume =
    Number.isFinite(rawWatermarkVol) && rawWatermarkVol > 0
      ? Math.round(Math.max(0.1, Math.min(0.45, rawWatermarkVol)) * 100) / 100
      : 0.22;

  const cleanDefaultDubbedBy =
    typeof raw.defaultDubbedByName === 'string' && raw.defaultDubbedByName.trim()
      ? raw.defaultDubbedByName.trim().slice(0, 80)
      : 'AsiaFlix Prime';

  const cleanPerSeriesDubbedByMap: Record<string, string> = {};
  if (raw.perSeriesDubbedByMap && typeof raw.perSeriesDubbedByMap === 'object' && !Array.isArray(raw.perSeriesDubbedByMap)) {
    for (const [k, v] of Object.entries(raw.perSeriesDubbedByMap)) {
      const key = typeof k === 'string' ? k.trim() : '';
      const val = typeof v === 'string' ? v.trim().slice(0, 80) : '';
      if (key && val) {
        cleanPerSeriesDubbedByMap[key] = val;
      }
    }
  }

  const cleanPrimarySheetUrl = DEFAULT_PRIMARY_SHEET_URL;
  const cleanInstallSocialProofBadge =
    typeof raw.installSocialProofBadge === 'string' && raw.installSocialProofBadge.trim()
      ? raw.installSocialProofBadge.trim().slice(0, 80)
      : DEFAULT_AD_CONFIG.installSocialProofBadge;
  const cleanDirectAdLinkUrl = sanitizeHttpUrl(raw.directAdLinkUrl);
  const cleanVerifyDirectAdUrl1 = sanitizeHttpUrl(raw.verifyDirectAdUrl1);
  const cleanVerifyDirectAdUrl2 = sanitizeHttpUrl(raw.verifyDirectAdUrl2);
  const cleanVerifyDirectAdUrl3 = sanitizeHttpUrl(raw.verifyDirectAdUrl3);
  const cleanPopunderScriptCode =
    typeof raw.popunderScriptCode === 'string' ? raw.popunderScriptCode.trim().slice(0, 6000) : '';
  const rawSmartCooldown = Number(raw.smartClickAdCooldownSec);
  const safeSmartClickAdCooldownSec =
    Number.isFinite(rawSmartCooldown) && rawSmartCooldown > 0
      ? Math.max(30, Math.min(600, Math.round(rawSmartCooldown)))
      : 120;
  const rawSmartMaxPerSession = Number(raw.smartClickAdMaxPerSession);
  const safeSmartClickAdMaxPerSession =
    Number.isFinite(rawSmartMaxPerSession) && rawSmartMaxPerSession > 0
      ? Math.max(1, Math.min(30, Math.round(rawSmartMaxPerSession)))
      : 8;

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : false,
    banner728Key: cleanKey || DEFAULT_AD_CONFIG.banner728Key,
    adDomain: cleanDomain || DEFAULT_AD_CONFIG.adDomain,
    nativeScriptSrc: cleanNativeSrc || DEFAULT_AD_CONFIG.nativeScriptSrc,
    nativeContainerId: cleanContainerId || DEFAULT_AD_CONFIG.nativeContainerId,
    customBannerHtml: typeof raw.customBannerHtml === 'string' ? raw.customBannerHtml : '',
    customNativeHtml: typeof raw.customNativeHtml === 'string' ? raw.customNativeHtml : '',
    showHomeBanner: raw.showHomeBanner !== undefined ? Boolean(raw.showHomeBanner) : true,
    showModalBanner: raw.showModalBanner !== undefined ? Boolean(raw.showModalBanner) : true,
    showFooterNative:
      raw.showFooterNative !== undefined
        ? Boolean(raw.showFooterNative)
        : raw.showFooterBanner !== undefined
        ? Boolean(raw.showFooterBanner)
        : true,
    showPopupAd: raw.showPopupAd !== undefined ? Boolean(raw.showPopupAd) : false,
    popupIntervalSeconds: safeInterval,
    showVideoAds: raw.showVideoAds !== undefined ? Boolean(raw.showVideoAds) : false,
    showMidCatalogBanners:
      raw.showMidCatalogBanners !== undefined ? Boolean(raw.showMidCatalogBanners) : true,
    hideTelegramSeriesLinks:
      raw.hideTelegramSeriesLinks !== undefined ? Boolean(raw.hideTelegramSeriesLinks) : true,
    videoAdUrls: cleanVideoAdUrls,
    vastTagUrl: cleanVastTagUrl,
    videoAdClickUrl: cleanVideoAdClickUrl,
    videoAdSkipAfterSec: safeSkipAfterSec,
    defaultPartnerIframeScalePct: safeDefaultScalePct,
    perSeriesIframeScaleMap: cleanPerSeriesScaleMap,
    audioWatermarkEnabled:
      raw.audioWatermarkEnabled !== undefined ? Boolean(raw.audioWatermarkEnabled) : true,
    audioWatermarkVolume: safeWatermarkVolume,
    defaultDubbedByName: cleanDefaultDubbedBy,
    perSeriesDubbedByMap: cleanPerSeriesDubbedByMap,
    primarySheetUrl: cleanPrimarySheetUrl,
    installSocialProofBadge: cleanInstallSocialProofBadge,
    directAdLinkUrl: cleanDirectAdLinkUrl,
    verifyDirectAdUrl1: cleanVerifyDirectAdUrl1,
    verifyDirectAdUrl2: cleanVerifyDirectAdUrl2,
    verifyDirectAdUrl3: cleanVerifyDirectAdUrl3,
    popunderScriptCode: cleanPopunderScriptCode,
    smartClickAdEnabled:
      raw.smartClickAdEnabled !== undefined ? Boolean(raw.smartClickAdEnabled) : false,
    smartClickAdCooldownSec: safeSmartClickAdCooldownSec,
    smartClickAdMaxPerSession: safeSmartClickAdMaxPerSession,
    popunderGlobalMode:
      raw.popunderGlobalMode !== undefined ? Boolean(raw.popunderGlobalMode) : false,
    teraBoxStoreUrl:
      sanitizeHttpUrl(raw.teraBoxStoreUrl) || DEFAULT_AD_CONFIG.teraBoxStoreUrl,
    teraBoxIosStoreUrl:
      sanitizeHttpUrl(raw.teraBoxIosStoreUrl) || DEFAULT_AD_CONFIG.teraBoxIosStoreUrl,
    teraBoxPcStoreUrl:
      sanitizeHttpUrl(raw.teraBoxPcStoreUrl) || DEFAULT_AD_CONFIG.teraBoxPcStoreUrl,
    fileNextStoreUrl:
      sanitizeHttpUrl(raw.fileNextStoreUrl) || DEFAULT_AD_CONFIG.fileNextStoreUrl,
    fileNextMacStoreUrl:
      sanitizeHttpUrl(raw.fileNextMacStoreUrl) || DEFAULT_AD_CONFIG.fileNextMacStoreUrl,
    allowIosWebApp: raw.allowIosWebApp !== undefined ? Boolean(raw.allowIosWebApp) : true,
    allowDesktopApp: raw.allowDesktopApp !== undefined ? Boolean(raw.allowDesktopApp) : false,
    allowIosSafariFallback:
      raw.allowIosSafariFallback !== undefined
        ? Boolean(raw.allowIosSafariFallback)
        : raw.allowIosWebApp !== undefined
          ? Boolean(raw.allowIosWebApp)
          : true,
  };
}

export function getLocalAdConfig(): AdConfig {
  try {
    const saved = localStorage.getItem(AD_CONFIG_STORAGE_KEY);
    if (saved) {
      return normalizeAdConfig(JSON.parse(saved));
    }
  } catch {
    // Fallback to defaults
  }
  return { ...DEFAULT_AD_CONFIG };
}

// Fetch live Ad configuration from Supabase (__AD_CONFIG__) with instant localStorage fallback
export async function fetchAdConfigFromSupabase(): Promise<AdConfig> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('heading', AD_CONFIG_KEY)
      .order('created_at', { ascending: false })
      .limit(1);

    if (!error && data && data.length > 0 && data[0].message) {
      const parsed = normalizeAdConfig(JSON.parse(data[0].message));
      try {
        localStorage.setItem(AD_CONFIG_STORAGE_KEY, JSON.stringify(parsed));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(AD_CONFIG_UPDATED_EVENT));
        }
      } catch {}
      return parsed;
    }
  } catch {
    // Fallback to local cache
  }
  return getLocalAdConfig();
}

// Save and publish Ad configuration into Supabase (__AD_CONFIG__) and localStorage
export async function saveAdConfigToSupabase(config: AdConfig): Promise<{ success: boolean; error?: string }> {
  const normalized = normalizeAdConfig(config);
  try {
    localStorage.setItem(AD_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AD_CONFIG_UPDATED_EVENT));
    }
  } catch {}

  try {
    const messageJson = JSON.stringify(normalized);
    const { data: existing } = await supabase
      .from('release_notifications')
      .select('id')
      .eq('heading', AD_CONFIG_KEY)
      .limit(1);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message: messageJson,
          is_published: true,
          published_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);

      if (error) return { success: false, error: error.message };
      return { success: true };
    } else {
      const { error } = await supabase
        .from('release_notifications')
        .insert({
          heading: AD_CONFIG_KEY,
          message: messageJson,
          is_published: true,
          published_at: new Date().toISOString(),
        });

      if (error) return { success: false, error: error.message };
      return { success: true };
    }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to sync ad configuration to Supabase.' };
  }
}

// Purge old spam notifications and historical completed catalog blasts from Supabase
export async function cleanupOldSpamNotificationsFromSupabase(): Promise<boolean> {
  try {
    const { data: rows, error: fetchErr } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('is_published', true);

    if (fetchErr || !rows || rows.length === 0) return true;

    const spamIds: string[] = [];
    const oldYearsPattern = /\((?:201[0-9]|202[0-4])\)/; // (2010)-(2024)

    rows.forEach((r) => {
      if (r.heading?.startsWith('__')) return; // keep system snapshots and accounts
      const msg = r.message || '';
      const heading = r.heading || '';

      const isOldSpamTemplate = 
        msg.includes('Audio Added —') ||
        msg.includes('New Episodes Added (') ||
        msg.includes('New Series/Movie Added (') ||
        msg.includes('Ep Added (') ||
        msg.includes('Episodes Added (');

      // Purge notifications on old catalog titles (2016-2024) unless they explicitly indicate Coming Soon
      const isOldCatalogSpam = oldYearsPattern.test(heading) && !msg.toLowerCase().includes('coming soon');

      if (isOldSpamTemplate || isOldCatalogSpam) {
        spamIds.push(r.id);
      }
    });

    if (spamIds.length > 0) {
      await supabase
        .from('release_notifications')
        .delete()
        .in('id', spamIds);
    }

    return true;
  } catch (err) {
    console.warn('Error cleaning old spam notifications from Supabase:', err);
    return false;
  }
}

// Delete a single notification from Supabase
export async function deleteNotificationFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('release_notifications')
      .delete()
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

// Clear all public notifications from Supabase
export async function clearAllNotificationsFromSupabase(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, heading');
    
    if (error || !data) return false;
    const deleteIds = data.filter((r) => !isInternalRecord(r.heading)).map((r) => r.id);
    if (deleteIds.length > 0) {
      await supabase
        .from('release_notifications')
        .delete()
        .in('id', deleteIds);
    }
    return true;
  } catch {
    return false;
  }
}

// Admin add drama to Supabase
export async function insertDramaIntoSupabase(drama: {
  title: string;
  category: DramaCategory;
  releaseYear: number;
  description: string;
  posterUrl: string;
  backdropUrl?: string;
  status: string;
  audio: AudioType;
  telegramUrl: string;
  uploadFormat?: string;
  episodesCount?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const slug = drama.title.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

    // Map category to schema check constraint ('K-Drama','C-Drama','Other Drama','Movie')
    let contentType = 'K-Drama';
    if (drama.category === 'C-Drama') contentType = 'C-Drama';
    else if (drama.category === 'Asian Movies') contentType = 'Movie';
    else if (drama.category === 'Hollywood / Bollywood' || drama.category === 'Anime') contentType = 'Other Drama';

    // Map status to schema check ('Coming Soon','Ongoing','Completed','Released')
    let status = 'Ongoing';
    if (drama.status.includes('Completed')) status = 'Completed';
    else if (drama.status.includes('Coming')) status = 'Coming Soon';

    // 1. Insert title (for Anime, persist genre marker safely if schema allows or fallback cleanly)
    const insertPayload: Record<string, unknown> = {
      title: drama.title,
      slug,
      content_type: contentType,
      release_year: drama.releaseYear,
      description: drama.description,
      poster_url: drama.posterUrl,
      backdrop_url: drama.backdropUrl || drama.posterUrl,
      status,
      is_featured: false,
      is_trending: true,
      is_published: true,
    };
    if (drama.category === 'Anime') {
      insertPayload.genre = 'Anime';
    }
    let { data: titleData, error: titleError } = await supabase
      .from('titles')
      .insert(insertPayload)
      .select()
      .single();
    if (titleError && drama.category === 'Anime' && /genre/i.test(titleError.message || '')) {
      delete insertPayload.genre;
      insertPayload.genres = ['Anime'];
      ({ data: titleData, error: titleError } = await supabase
        .from('titles')
        .insert(insertPayload)
        .select()
        .single());
      if (titleError && /genres/i.test(titleError.message || '')) {
        delete insertPayload.genres;
        ({ data: titleData, error: titleError } = await supabase
          .from('titles')
          .insert(insertPayload)
          .select()
          .single());
      }
    }

    if (titleError) {
      return { success: false, error: titleError.message };
    }

    // 2. Insert audio version
    const { data: audioData, error: audioError } = await supabase
      .from('audio_versions')
      .insert({
        title_id: titleData.id,
        audio_type: drama.audio,
        language_label: drama.audio,
        quality_label: '1080p FHD',
      })
      .select()
      .single();

    if (audioError) {
      console.warn('Audio version insert error:', audioError);
    }

    // 3. Insert upload
    const { error: uploadError } = await supabase
      .from('uploads')
      .insert({
        title_id: titleData.id,
        audio_version_id: audioData ? audioData.id : null,
        upload_format: drama.uploadFormat || 'complete_series',
        display_label: `${drama.title} FHD Pack`,
        telegram_url: drama.telegramUrl,
        sort_order: 1,
      });

    if (uploadError) {
      console.warn('Upload row insert error:', uploadError);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Database error' };
  }
}

// Admin add notification into Supabase
export async function insertNotificationIntoSupabase(
  heading: string,
  message: string,
  titleId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('release_notifications')
      .insert({
        title_id: titleId || null,
        heading,
        message,
        is_published: true,
        published_at: new Date().toISOString(),
      });

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Database error' };
  }
}

export const createNotificationInSupabase = insertNotificationIntoSupabase;

export interface CloudUserData {
  email: string;
  password?: string;
  watchlist: WatchlistEntry[];
  watchedEpisodesMap: Record<string, (number | string)[]>;
  readNotifIds?: string[];
}

// 100% persistent Cloud Account & Watchlist Sync stored in Supabase release_notifications
export async function syncUserAccountWithSupabase(
  email: string,
  password?: string,
  mode: 'login' | 'signup' | 'fetch' = 'login',
  currentLocalWatchlist: WatchlistEntry[] = [],
  currentLocalWatchedEpisodes: Record<string, (number | string)[]> = {},
  currentLocalReadNotifIds: string[] = []
): Promise<{
  success: boolean;
  user?: { id: string; email: string };
  watchlist?: WatchlistEntry[];
  watchedEpisodesMap?: Record<string, (number | string)[]>;
  readNotifIds?: string[];
  error?: string;
}> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return { success: false, error: 'Please enter a valid email address' };
    }
    const headingKey = `__USER_ACCOUNT__:${normalizedEmail}`;

    const { data: rows, error: selectError } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('heading', headingKey)
      .limit(1);

    if (selectError) {
      console.warn('Account lookup notice:', selectError);
    }

    const existingRow = rows && rows.length > 0 ? rows[0] : null;

    if (mode === 'signup') {
      if (!password || password.length < 4) {
        return { success: false, error: 'Password must be at least 4 characters' };
      }

      if (existingRow) {
        // If account already exists and password matches, log the user in seamlessly!
        try {
          const accountData: CloudUserData = JSON.parse(existingRow.message || '{}');
          if (accountData.password === password) {
            return {
              success: true,
              user: { id: normalizedEmail, email: normalizedEmail },
              watchlist: accountData.watchlist || currentLocalWatchlist,
              watchedEpisodesMap: accountData.watchedEpisodesMap || currentLocalWatchedEpisodes,
              readNotifIds: Array.from(new Set([...(accountData.readNotifIds || []), ...currentLocalReadNotifIds])),
            };
          } else {
            return {
              success: false,
              error: 'An account with this email already exists. Please switch to Sign In with your password.',
            };
          }
        } catch {}
      }

      // Create new account row with current local watchlist, episodes, and read notifications
      const newAccountData: CloudUserData = {
        email: normalizedEmail,
        password,
        watchlist: currentLocalWatchlist,
        watchedEpisodesMap: currentLocalWatchedEpisodes,
        readNotifIds: currentLocalReadNotifIds,
      };

      if (existingRow) {
        await supabase
          .from('release_notifications')
          .update({
            message: JSON.stringify(newAccountData),
            is_published: true,
            published_at: new Date().toISOString(),
          })
          .eq('id', existingRow.id);
      } else {
        await supabase
          .from('release_notifications')
          .insert({
            heading: headingKey,
            message: JSON.stringify(newAccountData),
            is_published: true,
            published_at: new Date().toISOString(),
          });
      }

      return {
        success: true,
        user: { id: normalizedEmail, email: normalizedEmail },
        watchlist: newAccountData.watchlist,
        watchedEpisodesMap: newAccountData.watchedEpisodesMap,
        readNotifIds: newAccountData.readNotifIds,
      };
    }

    if (mode === 'login') {
      if (!existingRow) {
        return {
          success: false,
          error: 'Account not found — click Sign Up to create your free account.',
        };
      }

      try {
        const accountData: CloudUserData = JSON.parse(existingRow.message || '{}');
        if (accountData.password && password && accountData.password !== password) {
          return { success: false, error: 'Incorrect password. Please try again.' };
        }

        return {
          success: true,
          user: { id: normalizedEmail, email: normalizedEmail },
          watchlist: accountData.watchlist || [],
          watchedEpisodesMap: accountData.watchedEpisodesMap || {},
          readNotifIds: accountData.readNotifIds || [],
        };
      } catch {
        return { success: false, error: 'Failed to read account data' };
      }
    }

    // mode === 'fetch' (silent session restoration on page load)
    if (mode === 'fetch') {
      if (!existingRow) {
        return {
          success: true,
          user: { id: normalizedEmail, email: normalizedEmail },
          watchlist: [],
          watchedEpisodesMap: {},
          readNotifIds: [],
        };
      }

      try {
        const accountData: CloudUserData = JSON.parse(existingRow.message || '{}');
        return {
          success: true,
          user: { id: normalizedEmail, email: normalizedEmail },
          watchlist: accountData.watchlist || [],
          watchedEpisodesMap: accountData.watchedEpisodesMap || {},
          readNotifIds: accountData.readNotifIds || [],
        };
      } catch {
        return {
          success: true,
          user: { id: normalizedEmail, email: normalizedEmail },
          watchlist: [],
          watchedEpisodesMap: {},
          readNotifIds: [],
        };
      }
    }

    return { success: false, error: 'Invalid mode' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Cloud account sync failed' };
  }
}

// Save updated user watchlist, watched episodes, and read notification IDs to Supabase
export async function saveUserWatchlistToSupabase(
  email: string,
  watchlist: WatchlistEntry[],
  watchedEpisodesMap: Record<string, (number | string)[]>,
  readNotifIds?: string[]
): Promise<boolean> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return false;
    const headingKey = `__USER_ACCOUNT__:${normalizedEmail}`;

    const { data: rows } = await supabase
      .from('release_notifications')
      .select('id, message')
      .eq('heading', headingKey)
      .limit(1);

    if (rows && rows.length > 0) {
      let existingData: CloudUserData = { email: normalizedEmail, watchlist: [], watchedEpisodesMap: {}, readNotifIds: [] };
      try {
        existingData = JSON.parse(rows[0].message || '{}');
      } catch {}

      existingData.watchlist = watchlist;
      existingData.watchedEpisodesMap = watchedEpisodesMap;
      if (readNotifIds !== undefined) {
        existingData.readNotifIds = Array.from(new Set(readNotifIds));
      }

      const { error } = await supabase
        .from('release_notifications')
        .update({
          message: JSON.stringify(existingData),
          is_published: true,
          published_at: new Date().toISOString(),
        })
        .eq('id', rows[0].id);

      return !error;
    } else {
      const accountData: CloudUserData = {
        email: normalizedEmail,
        watchlist,
        watchedEpisodesMap,
        readNotifIds: readNotifIds || [],
      };

      const { error } = await supabase
        .from('release_notifications')
        .insert({
          heading: headingKey,
          message: JSON.stringify(accountData),
          is_published: true,
          published_at: new Date().toISOString(),
        });

      return !error;
    }
  } catch (err) {
    console.warn('Error saving user watchlist to Supabase:', err);
    return false;
  }
}

export interface FollowedSeriesCloudEntry {
  dramaId: string;
  title: string;
  lastSeenEpCount: number;
  followedAt: number;
}

export interface CloudResumeTimestampEntry {
  ep: number;
  track: string;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface UserOttSyncPayload {
  followedSeriesMap: Record<string, FollowedSeriesCloudEntry>;
  resumeTimestamps: Record<string, CloudResumeTimestampEntry>;
  updatedAt: number;
}

export async function loadUserOttSyncFromSupabase(email: string): Promise<UserOttSyncPayload | null> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) return null;
    const headingKey = `__USER_OTT_SYNC__:${normalizedEmail}`;
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, message')
      .eq('heading', headingKey)
      .order('published_at', { ascending: false })
      .limit(1);

    if (error || !data || data.length === 0 || !data[0]?.message) return null;
    const parsed = JSON.parse(data[0].message) as Partial<UserOttSyncPayload>;
    return {
      followedSeriesMap:
        parsed.followedSeriesMap && typeof parsed.followedSeriesMap === 'object'
          ? parsed.followedSeriesMap
          : {},
      resumeTimestamps:
        parsed.resumeTimestamps && typeof parsed.resumeTimestamps === 'object'
          ? parsed.resumeTimestamps
          : {},
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

export async function saveUserOttSyncToSupabase(
  email: string,
  patch: {
    followedSeriesMap?: Record<string, FollowedSeriesCloudEntry>;
    resumeEntry?: { dramaId: string; entry: CloudResumeTimestampEntry };
  }
): Promise<boolean> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) return false;
    const headingKey = `__USER_OTT_SYNC__:${normalizedEmail}`;

    const { data: rows } = await supabase
      .from('release_notifications')
      .select('id, message')
      .eq('heading', headingKey)
      .limit(1);

    const existingRow = rows && rows.length > 0 ? rows[0] : null;
    let payload: UserOttSyncPayload = {
      followedSeriesMap: {},
      resumeTimestamps: {},
      updatedAt: Date.now(),
    };

    if (existingRow?.message) {
      try {
        const parsed = JSON.parse(existingRow.message) as Partial<UserOttSyncPayload>;
        payload = {
          followedSeriesMap:
            parsed.followedSeriesMap && typeof parsed.followedSeriesMap === 'object'
              ? parsed.followedSeriesMap
              : {},
          resumeTimestamps:
            parsed.resumeTimestamps && typeof parsed.resumeTimestamps === 'object'
              ? parsed.resumeTimestamps
              : {},
          updatedAt: Date.now(),
        };
      } catch {}
    }

    if (patch.followedSeriesMap !== undefined) {
      payload.followedSeriesMap = patch.followedSeriesMap;
    }
    if (patch.resumeEntry?.dramaId && patch.resumeEntry.entry) {
      payload.resumeTimestamps[patch.resumeEntry.dramaId] = patch.resumeEntry.entry;
    }
    payload.updatedAt = Date.now();

    if (existingRow) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message: JSON.stringify(payload),
          is_published: true,
          published_at: new Date().toISOString(),
        })
        .eq('id', existingRow.id);
      return !error;
    }

    const { error } = await supabase.from('release_notifications').insert({
      heading: headingKey,
      message: JSON.stringify(payload),
      is_published: true,
      published_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

export interface CoAdminPermissions {
  canManageCatalog: boolean;
  canManageDownloads: boolean;
  canManageBanners: boolean;
  canManageAds: boolean;
}

export type CoAdminRoleLabel = 'Co-Admin' | 'Moderator' | 'Content Manager';

export interface CoAdminAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  roleLabel: CoAdminRoleLabel;
  sheetUrl?: string;
  permissions: CoAdminPermissions;
  active: boolean;
  createdAt: number;
}

export const CO_ADMINS_CONFIG_KEY = '__CO_ADMINS_CONFIG__';
export const CO_ADMINS_STORAGE_KEY = 'asiaflix_co_admins_v1';
export const CO_ADMINS_UPDATED_EVENT = 'asiaflix_co_admins_updated';

function normalizeCoAdminPermissions(raw: unknown): CoAdminPermissions {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    canManageCatalog: Boolean(rec.canManageCatalog),
    canManageDownloads: Boolean(rec.canManageDownloads),
    canManageBanners: Boolean(rec.canManageBanners),
    canManageAds: Boolean(rec.canManageAds),
  };
}

function normalizeCoAdminSheetUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    const h = parsed.hostname.toLowerCase();
    const isGoogleSheet = h === 'docs.google.com' && /\/spreadsheets\/d\/[A-Za-z0-9_-]{20,80}/.test(parsed.pathname);
    const isAppsScript = h === 'script.google.com' && /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(parsed.pathname);
    if (!isGoogleSheet && !isAppsScript) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function normalizeCoAdminsList(rawList: unknown): CoAdminAccount[] {
  if (!Array.isArray(rawList)) return [];
  const seenEmails = new Set<string>();
  const seenUsernames = new Set<string>();
  const out: CoAdminAccount[] = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const email = typeof rec.email === 'string' ? rec.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (isOwnerAdminEmail(email)) continue;
    if (seenEmails.has(email)) continue;

    const rawUsername = typeof rec.username === 'string' ? rec.username.trim().replace(/^@+/, '').toLowerCase() : '';
    const safeUsername = rawUsername.replace(/[^a-z0-9._-]/g, '').slice(0, 32) || email.split('@')[0];
    if (safeUsername === 'asiaflixprimeofficial' || seenUsernames.has(safeUsername)) continue;

    const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 60) : '';
    const name = rawName || safeUsername;
    const rawRole = typeof rec.roleLabel === 'string' ? rec.roleLabel.trim() : '';
    const roleLabel: CoAdminRoleLabel =
      rawRole === 'Moderator' || rawRole === 'Content Manager' ? rawRole : 'Co-Admin';
    const id =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim().slice(0, 80)
        : `coadmin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    seenEmails.add(email);
    seenUsernames.add(safeUsername);
    out.push({
      id,
      name,
      username: safeUsername,
      email,
      roleLabel,
      sheetUrl: normalizeCoAdminSheetUrl(rec.sheetUrl),
      permissions: normalizeCoAdminPermissions(rec.permissions),
      active: rec.active !== undefined ? Boolean(rec.active) : true,
      createdAt: typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : Date.now(),
    });
  }
  return out.slice(0, 30);
}

export function getLocalCoAdmins(): CoAdminAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(CO_ADMINS_STORAGE_KEY);
    if (!saved) return [];
    return normalizeCoAdminsList(JSON.parse(saved));
  } catch {
    return [];
  }
}

export async function fetchCoAdminsFromSupabase(): Promise<CoAdminAccount[]> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('heading', CO_ADMINS_CONFIG_KEY)
      .order('created_at', { ascending: false })
      .limit(1);

    if (!error && data && data.length > 0 && data[0].message) {
      const parsed = normalizeCoAdminsList(JSON.parse(data[0].message));
      try {
        localStorage.setItem(CO_ADMINS_STORAGE_KEY, JSON.stringify(parsed));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(CO_ADMINS_UPDATED_EVENT));
        }
      } catch {
        // ignore storage errors
      }
      return parsed;
    }
  } catch {
    // Fallback to local cache
  }
  return getLocalCoAdmins();
}

export async function saveCoAdminsToSupabase(
  list: CoAdminAccount[]
): Promise<{ success: boolean; error?: string; list: CoAdminAccount[] }> {
  const normalized = normalizeCoAdminsList(list);
  try {
    localStorage.setItem(CO_ADMINS_STORAGE_KEY, JSON.stringify(normalized));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CO_ADMINS_UPDATED_EVENT));
    }
  } catch {
    // ignore storage errors
  }

  try {
    const messageJson = JSON.stringify(normalized);
    const { data: existing } = await supabase
      .from('release_notifications')
      .select('id')
      .eq('heading', CO_ADMINS_CONFIG_KEY)
      .limit(1);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message: messageJson,
          is_published: true,
          published_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);
      if (error) return { success: false, error: error.message, list: normalized };
      return { success: true, list: normalized };
    }

    const { error } = await supabase.from('release_notifications').insert({
      heading: CO_ADMINS_CONFIG_KEY,
      message: messageJson,
      is_published: true,
      published_at: new Date().toISOString(),
    });
    if (error) return { success: false, error: error.message, list: normalized };
    return { success: true, list: normalized };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save co-admins', list: normalized };
  }
}

export async function resolveAdminAccessByEmail(email?: string | null): Promise<{
  isAdmin: boolean;
  adminRole: 'owner' | 'co_admin' | null;
  coAdminProfile: CoAdminAccount | null;
}> {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) {
    return { isAdmin: false, adminRole: null, coAdminProfile: null };
  }
  if (isOwnerAdminEmail(clean)) {
    return { isAdmin: true, adminRole: 'owner', coAdminProfile: null };
  }
  const coAdmins = await fetchCoAdminsFromSupabase();
  const matched = coAdmins.find((a) => a.active && a.email.toLowerCase() === clean) || null;
  if (matched) {
    return { isAdmin: true, adminRole: 'co_admin', coAdminProfile: matched };
  }
  return { isAdmin: false, adminRole: null, coAdminProfile: null };
}

export function findCoAdminByIdentifier(identifier?: string | null): CoAdminAccount | null {
  const clean = (identifier || '').trim().toLowerCase().replace(/^@+/, '');
  if (!clean) return null;
  const list = getLocalCoAdmins();
  return (
    list.find(
      (a) =>
        a.active &&
        (a.email.toLowerCase() === clean || a.username.toLowerCase() === clean)
    ) || null
  );
}

// Supabase Email & Password Login for Admin, Co-Admin or User
export async function loginWithSupabaseAuth(email: string, password: string): Promise<{
  user: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>['data']['user'] | null;
  isAdmin: boolean;
  adminRole: 'owner' | 'co_admin' | null;
  coAdminProfile: CoAdminAccount | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { user: null, isAdmin: false, adminRole: null, coAdminProfile: null, error: error.message };
    }

    const userEmail = data.user?.email?.toLowerCase();
    const access = await resolveAdminAccessByEmail(userEmail);
    return {
      user: data.user,
      isAdmin: access.isAdmin,
      adminRole: access.adminRole,
      coAdminProfile: access.coAdminProfile,
      error: null,
    };
  } catch (err: any) {
    return {
      user: null,
      isAdmin: false,
      adminRole: null,
      coAdminProfile: null,
      error: err?.message || 'Authentication failed',
    };
  }
}

// User Sign Up
export async function signUpWithSupabaseAuth(email: string, password: string) {
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) return { user: null, error: error.message };
    return { user: data.user, error: null };
  } catch (err: any) {
    return { user: null, error: err?.message || 'Sign up failed' };
  }
}

// User Sign Out
export async function signOutFromSupabase() {
  try {
    await supabase.auth.signOut();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// Get current Supabase user session
export async function getActiveSupabaseUser() {
  try {
    const { data } = await supabase.auth.getUser();
    return data.user || null;
  } catch {
    return null;
  }
}

// Fetch Supabase Table Counts and Connectivity Stats
export async function fetchSupabaseStats(): Promise<{
  connected: boolean;
  titlesCount: number;
  audiosCount: number;
  uploadsCount: number;
  notificationsCount: number;
  error?: string;
}> {
  try {
    const [titlesRes, audiosRes, uploadsRes, notifsRes] = await Promise.all([
      supabase.from('titles').select('*', { count: 'exact', head: true }),
      supabase.from('audio_versions').select('*', { count: 'exact', head: true }),
      supabase.from('uploads').select('*', { count: 'exact', head: true }),
      supabase.from('release_notifications').select('*', { count: 'exact', head: true }),
    ]);

    const hasError = titlesRes.error && titlesRes.error.code !== 'PGRST116';
    if (hasError) {
      return {
        connected: false,
        titlesCount: 0,
        audiosCount: 0,
        uploadsCount: 0,
        notificationsCount: 0,
        error: titlesRes.error?.message,
      };
    }

    return {
      connected: true,
      titlesCount: titlesRes.count || 0,
      audiosCount: audiosRes.count || 0,
      uploadsCount: uploadsRes.count || 0,
      notificationsCount: notifsRes.count || 0,
    };
  } catch (err: any) {
    return {
      connected: false,
      titlesCount: 0,
      audiosCount: 0,
      uploadsCount: 0,
      notificationsCount: 0,
      error: err?.message,
    };
  }
}

// 1-Click Seeder: Push initial Asian drama catalog into Supabase tables
export async function seedCatalogToSupabase(
  dramas: DramaItem[],
  onProgress?: (current: number, total: number, name: string) => void
): Promise<{ seeded: number; errors: number; lastError?: string }> {
  let seeded = 0;
  let errors = 0;
  let lastError: string | undefined = undefined;

  for (let i = 0; i < dramas.length; i++) {
    const d = dramas[i];
    if (onProgress) onProgress(i + 1, dramas.length, d.title);

    try {
      const slug = d.id || d.title.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
      let contentType = 'K-Drama';
      if (d.category === 'C-Drama') contentType = 'C-Drama';
      else if (d.category === 'Asian Movies') contentType = 'Movie';
      else if (d.category === 'Hollywood / Bollywood' || d.category === 'Anime') contentType = 'Other Drama';

      let status = 'Ongoing';
      if (d.status.includes('Completed')) status = 'Completed';
      else if (d.status.includes('Coming')) status = 'Coming Soon';

      // 1. Insert title (preserve Anime tag safely without violating content_type SQL CHECK)
      const upsertPayload: Record<string, unknown> = {
        title: d.title,
        slug,
        content_type: contentType,
        release_year: d.releaseYear,
        description: d.synopsis || `${d.title} in clean 1080p FHD.`,
        poster_url: d.poster,
        backdrop_url: d.backdrop,
        status,
        is_featured: !!d.isFeatured,
        is_trending: !!d.isTrending,
        is_published: true,
      };
      if (d.category === 'Anime') {
        const mergedGenres = Array.from(new Set(['Anime', ...(d.tags || [])]));
        upsertPayload.genre = mergedGenres.join(', ');
      }
      let { data: titleData, error: tErr } = await supabase
        .from('titles')
        .upsert(upsertPayload, { onConflict: 'slug' })
        .select()
        .single();
      if (tErr && d.category === 'Anime' && /genre/i.test(tErr.message || '')) {
        delete upsertPayload.genre;
        upsertPayload.genres = Array.from(new Set(['Anime', ...(d.tags || [])]));
        ({ data: titleData, error: tErr } = await supabase
          .from('titles')
          .upsert(upsertPayload, { onConflict: 'slug' })
          .select()
          .single());
        if (tErr && /genres/i.test(tErr.message || '')) {
          delete upsertPayload.genres;
          ({ data: titleData, error: tErr } = await supabase
            .from('titles')
            .upsert(upsertPayload, { onConflict: 'slug' })
            .select()
            .single());
        }
      }

      if (tErr || !titleData) {
        errors++;
        lastError = tErr ? tErr.message : 'Unknown database error';
        console.error('Supabase title insert error:', tErr);
        continue;
      }

      // 2. Insert audio versions
      const audiosToInsert = d.availableAudios && d.availableAudios.length > 0 
        ? d.availableAudios 
        : [d.defaultAudio || 'Hindi Dubbed'];

      for (const aud of audiosToInsert) {
        const { data: audioData, error: aErr } = await supabase
          .from('audio_versions')
          .insert({
            title_id: titleData.id,
            audio_type: aud,
            language_label: aud,
            quality_label: d.qualityBadge || '1080p FHD',
          })
          .select()
          .single();

        if (aErr) {
          console.warn('Audio insert error:', aErr);
        }

        // 3. Insert upload row
        await supabase
          .from('uploads')
          .insert({
            title_id: titleData.id,
            audio_version_id: audioData ? audioData.id : null,
            upload_format: d.episodes.length > 1 ? 'single_episode' : 'complete_series',
            display_label: `${d.title} (${aud})`,
            telegram_url: d.telegramUrl || 'https://t.me/+grgdiwbNL6owZWE1',
            sort_order: 1,
          });
      }

      seeded++;
    } catch (err: any) {
      errors++;
      lastError = err?.message || 'Exception during seeding';
    }
  }

  return { seeded, errors, lastError };
}

export type InstallPlatformType = 'Android' | 'iOS' | 'Desktop';

export interface AppInstallEventRecord {
  device_install_id: string;
  platform: InstallPlatformType;
  user_agent: string;
  installed_at: string;
}

export interface InstallAnalyticsBarPoint {
  key: string;
  label: string;
  count: number;
}

export interface RecentInstallEventItem {
  deviceInstallId: string;
  shortHash: string;
  platform: InstallPlatformType;
  installedAt: string;
  sourceTag?: 'pwa' | 'apk' | 'standalone';
  deviceName?: string;
  userName?: string;
  username?: string;
  email?: string;
  lastActiveAt?: string;
  visitCount?: number;
}

export interface AppInstallAnalyticsSummary {
  todayCount: number;
  weekCount: number;
  monthCount: number;
  allTimeCount: number;
  platformSplit: {
    Android: number;
    iOS: number;
    Desktop: number;
  };
  dailySeries: InstallAnalyticsBarPoint[];
  weeklySeries: InstallAnalyticsBarPoint[];
  monthlySeries: InstallAnalyticsBarPoint[];
  recentInstalls: RecentInstallEventItem[];
  source: 'supabase' | 'local';
  cloudError?: string;
}

const DEVICE_INSTALL_ID_KEY = 'asiaflix_device_install_id';
export const INSTALL_EVENT_RECORDED_KEY = 'asiaflix_install_event_recorded_v1';
export const INSTALL_CLOUD_SYNCED_KEY = 'asiaflix_install_synced_cloud_v2';
const INSTALL_APK_SYNCED_KEY = 'asiaflix_install_apk_synced_v2';
const LOCAL_INSTALL_EVENTS_KEY = 'asiaflix_local_install_events_v1';

export function detectInstallPlatform(): InstallPlatformType {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  return 'Desktop';
}

export function getOrCreateDeviceInstallId(): string {
  return getPersistentDeviceId();
}

function loadLocalInstallEvents(): AppInstallEventRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_INSTALL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((r) => r && typeof r.device_install_id === 'string' && typeof r.installed_at === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveLocalInstallEvent(record: AppInstallEventRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalInstallEvents().filter(
      (r) => r.device_install_id !== record.device_install_id
    );
    localStorage.setItem(LOCAL_INSTALL_EVENTS_KEY, JSON.stringify([record, ...existing].slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
}

function parseSourceTagFromUserAgent(ua?: string): 'pwa' | 'apk' | 'standalone' | undefined {
  if (!ua) return undefined;
  const match = ua.match(/^\[(pwa|apk|standalone)\]/i);
  if (!match) return undefined;
  return match[1].toLowerCase() as 'pwa' | 'apk' | 'standalone';
}

export async function recordAppInstallEvent(
  source: 'pwa' | 'apk' | 'standalone' = 'pwa'
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isOwnerExcludedFromAnalytics()) return false;

  const deviceInstallId = getOrCreateDeviceInstallId();
  const platform = detectInstallPlatform();
  const rawUa = (navigator.userAgent || '').slice(0, 260);
  const userAgent = `[${source}] ${rawUa}`.slice(0, 280);
  const installedAt = new Date().toISOString();
  const deviceName = await detectRealDeviceName();
  const profileMeta = readActiveLocalUserIdentity();

  const sourceLabel: RealInstallDirEntry['source'] =
    source === 'apk' ? 'Android APK' : source === 'standalone' ? 'Standalone' : 'Installed PWA';

  // Always update lastActiveAt / visit info in __REAL_INSTALL_DIR__ even if already installed
  void upsertRealInstallDirEntry({
    deviceInstallId,
    deviceName,
    platform,
    source: sourceLabel,
    userName: profileMeta.name,
    username: profileMeta.username,
    email: profileMeta.email,
    installedAt,
    lastActiveAt: installedAt,
    visitCount: 1,
    bumpVisit: true,
  });

  try {
    const cloudSynced = localStorage.getItem(INSTALL_CLOUD_SYNCED_KEY) === '1';
    const apkSynced = localStorage.getItem(INSTALL_APK_SYNCED_KEY) === '1';
    if (cloudSynced && (source !== 'apk' || apkSynced)) {
      return true;
    }
  } catch {
    // ignore localStorage restrictions
  }

  const record: AppInstallEventRecord = {
    device_install_id: deviceInstallId,
    platform,
    user_agent: userAgent,
    installed_at: installedAt,
  };

  saveLocalInstallEvent(record);

  try {
    const { error } = await supabase
      .from('app_install_events')
      .upsert(record, { onConflict: 'device_install_id', ignoreDuplicates: true });

    if (!error) {
      try {
        localStorage.setItem(INSTALL_CLOUD_SYNCED_KEY, '1');
        localStorage.setItem(INSTALL_EVENT_RECORDED_KEY, '1');
        if (source === 'apk') {
          localStorage.setItem(INSTALL_APK_SYNCED_KEY, '1');
        }
      } catch {
        // ignore storage quota errors
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function fetchAppInstallAnalytics(): Promise<AppInstallAnalyticsSummary> {
  const rows: AppInstallEventRecord[] = [];
  let source: 'supabase' | 'local' = 'local';
  let cloudError: string | undefined;
  let exactTotalCount = 0;

  try {
    const pageSize = 1000;
    const maxRows = 10000;

    for (let offset = 0; offset < maxRows; offset += pageSize) {
      const { data, error, count } = await supabase
        .from('app_install_events')
        .select('device_install_id, platform, user_agent, installed_at', offset === 0 ? { count: 'exact' } : undefined)
        .order('installed_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        cloudError = error.message || 'Failed to query app_install_events in Supabase';
        break;
      }

      source = 'supabase';
      if (offset === 0 && typeof count === 'number') {
        exactTotalCount = count;
      }

      if (!Array.isArray(data) || data.length === 0) {
        break;
      }

      rows.push(...(data as AppInstallEventRecord[]));

      if (data.length < pageSize) {
        break;
      }
    }
  } catch (err: any) {
    cloudError = err?.message || 'Unable to connect to Supabase app_install_events';
  }

  const [excludedDevices, installDirMap] = await Promise.all([
    fetchOwnerExcludedDeviceIds(),
    fetchRealInstallDirMap(),
  ]);
  const ownerSelfDeviceId = isOwnerExcludedFromAnalytics() ? getOrCreateDeviceInstallId() : '';
  const isDeviceExcluded = (id: string) =>
    !id || excludedDevices.has(id) || (ownerSelfDeviceId !== '' && id === ownerSelfDeviceId);

  const localRows = loadLocalInstallEvents();
  const mergedMap = new Map<string, AppInstallEventRecord>();
  for (const r of [...rows, ...localRows]) {
    if (r?.device_install_id && !isDeviceExcluded(r.device_install_id) && !mergedMap.has(r.device_install_id)) {
      mergedMap.set(r.device_install_id, r);
    }
  }
  // Merge devices captured solely inside zero-SQL __REAL_INSTALL_DIR__
  for (const [devId, entry] of Object.entries(installDirMap)) {
    if (!devId || isDeviceExcluded(devId)) continue;
    if (entry.email && isOwnerAdminEmail(entry.email)) continue;
    if (!mergedMap.has(devId)) {
      mergedMap.set(devId, {
        device_install_id: devId,
        platform: entry.platform || 'Desktop',
        user_agent:
          entry.source === 'Android APK'
            ? '[apk]'
            : entry.source === 'Standalone'
            ? '[standalone]'
            : '[pwa]',
        installed_at: entry.installedAt || entry.lastActiveAt || new Date().toISOString(),
      });
    }
  }
  const allEvents = Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.installed_at).getTime() - new Date(a.installed_at).getTime()
  );

  const now = new Date();
  const todayStr = toLocalDateStr(now);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekCutoff = startOfToday - 6 * 86400000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  let todayCount = 0;
  let weekCount = 0;
  let monthCount = 0;
  const platformSplit = { Android: 0, iOS: 0, Desktop: 0 };

  const dayCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();

  for (const evt of allEvents) {
    const dt = new Date(evt.installed_at);
    if (Number.isNaN(dt.getTime())) continue;
    const ms = dt.getTime();
    const dStr = toLocalDateStr(dt);
    const mStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;

    dayCounts.set(dStr, (dayCounts.get(dStr) || 0) + 1);
    monthCounts.set(mStr, (monthCounts.get(mStr) || 0) + 1);

    if (dStr === todayStr) todayCount += 1;
    if (ms >= weekCutoff) weekCount += 1;
    if (ms >= startOfMonth) monthCount += 1;

    const p = (evt.platform || '').toLowerCase();
    if (p === 'android') platformSplit.Android += 1;
    else if (p === 'ios') platformSplit.iOS += 1;
    else platformSplit.Desktop += 1;
  }

  const weekdayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailySeries: InstallAnalyticsBarPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = toLocalDateStr(d);
    dailySeries.push({
      key: k,
      label: i === 0 ? 'Today' : weekdayShort[d.getDay()],
      count: dayCounts.get(k) || 0,
    });
  }

  const weeklySeries: InstallAnalyticsBarPoint[] = [];
  for (let w = 3; w >= 0; w -= 1) {
    const endDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7);
    const startDay = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() - 6);
    const startMs = startDay.getTime();
    const endMs = endDay.getTime() + 86399999;
    let count = 0;
    for (const evt of allEvents) {
      const ms = new Date(evt.installed_at).getTime();
      if (ms >= startMs && ms <= endMs) count += 1;
    }
    weeklySeries.push({
      key: `w-${w}`,
      label: w === 0 ? 'This Wk' : `-${w}w`,
      count,
    });
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlySeries: InstallAnalyticsBarPoint[] = [];
  for (let mOff = 5; mOff >= 0; mOff -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - mOff, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlySeries.push({
      key: k,
      label: monthNames[d.getMonth()],
      count: monthCounts.get(k) || 0,
    });
  }

  const recentInstalls: RecentInstallEventItem[] = allEvents.slice(0, 60).map((evt) => {
    const rawId = String(evt.device_install_id || '');
    const cleanedHash = rawId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase() || 'UNKNOWN';
    const dir = installDirMap[rawId];
    return {
      deviceInstallId: rawId,
      shortHash: cleanedHash,
      platform: dir?.platform || evt.platform || 'Desktop',
      installedAt: dir?.installedAt || evt.installed_at,
      sourceTag: parseSourceTagFromUserAgent(evt.user_agent),
      deviceName: dir?.deviceName || `${evt.platform || 'Device'}`,
      userName: dir?.userName || undefined,
      username: dir?.username || undefined,
      email: dir?.email || undefined,
      lastActiveAt: dir?.lastActiveAt || evt.installed_at,
      visitCount: dir?.visitCount || 1,
    };
  });

  return {
    todayCount,
    weekCount,
    monthCount,
    allTimeCount: allEvents.length,
    platformSplit,
    dailySeries,
    weeklySeries,
    monthlySeries,
    recentInstalls,
    source: Object.keys(installDirMap).length > 0 ? 'supabase' : source,
    cloudError,
  };
}

// =====================================================================
// CLOUD ALL-USERS DIRECTORY & IN-APP ACTIVITY TELEMETRY
// =====================================================================
export type UserInAppActivityType =
  | 'app_install'
  | 'app_open'
  | 'sign_in'
  | 'watch_start'
  | 'download_click'
  | 'search'
  | 'comment_post'
  | 'watchlist_add'
  | 'game_play'
  | 'violation_devtools'
  | 'violation_capture'
  | 'violation_device_limit'
  | 'violation_spam'
  | 'violation_admin_probe'
  | 'violation_virtual_env'
  | 'violation_tg_spoof';

export interface AppUserDirectoryRow {
  id?: string;
  user_id: string;
  device_install_id: string;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  name: string;
  dob: string;
  avatar: string;
  platform: InstallPlatformType;
  is_installed: boolean;
  total_watch_minutes: number;
  last_active_at: string;
  created_at?: string;
}

export interface UserActivityLogRow {
  id?: string;
  user_id: string;
  device_install_id: string;
  activity_type: UserInAppActivityType;
  severity?: 'info' | 'low' | 'medium' | 'high';
  device_name?: string;
  user_name?: string;
  email?: string;
  title: string;
  episode_label: string;
  details: string;
  created_at: string;
}

const LOCAL_APP_USERS_CACHE_KEY = 'asiaflix_local_app_users_v1';
const LOCAL_ACTIVITY_LOGS_CACHE_KEY = 'asiaflix_local_activity_logs_v1';

function loadLocalAppUsersCache(): AppUserDirectoryRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_APP_USERS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((u) => u && typeof u.user_id === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveLocalAppUserCache(row: AppUserDirectoryRow): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalAppUsersCache().filter((u) => u.user_id !== row.user_id);
    localStorage.setItem(LOCAL_APP_USERS_CACHE_KEY, JSON.stringify([row, ...existing].slice(0, 500)));
  } catch {
    // ignore storage quota overflow
  }
}

function loadLocalActivityLogsCache(): UserActivityLogRow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_ACTIVITY_LOGS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((l) => l && typeof l.user_id === 'string' && typeof l.activity_type === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveLocalActivityLogCache(row: UserActivityLogRow): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalActivityLogsCache();
    localStorage.setItem(LOCAL_ACTIVITY_LOGS_CACHE_KEY, JSON.stringify([row, ...existing].slice(0, 600)));
  } catch {
    // ignore storage quota overflow
  }
}

export interface SyncAppUserPayload {
  userId?: string;
  email?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  dob?: string;
  avatar?: string;
  isInstalled?: boolean;
  totalWatchMinutes?: number;
}

export async function syncAppUserProfileToSupabase(
  payload: SyncAppUserPayload
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const deviceInstallId = getOrCreateDeviceInstallId();
  const cleanEmail = (payload.email || '').trim().toLowerCase().slice(0, 140);
  const cleanName = (payload.name || '').trim().slice(0, 120);
  const nameParts = cleanName ? cleanName.split(/\s+/) : [];
  const cleanFirst = (payload.firstName || nameParts[0] || (cleanEmail ? cleanEmail.split('@')[0] : 'Guest')).trim().slice(0, 60);
  const cleanLast = (payload.lastName || nameParts.slice(1).join(' ') || (cleanName ? '' : 'Viewer')).trim().slice(0, 60);
  const cleanUsername = (payload.username || (cleanEmail ? cleanEmail.split('@')[0] : '') || `guest-${deviceInstallId.slice(0, 6)}`)
    .trim()
    .replace(/^@+/, '')
    .slice(0, 60);
  const resolvedUserId = (payload.userId || deviceInstallId).trim().slice(0, 120);
  const cleanAvatar =
    payload.avatar && (payload.avatar.startsWith('http://') || payload.avatar.startsWith('https://'))
      ? payload.avatar.slice(0, 500)
      : '';
  const nowIso = new Date().toISOString();

  const row: AppUserDirectoryRow = {
    user_id: resolvedUserId,
    device_install_id: deviceInstallId,
    email: cleanEmail,
    username: cleanUsername,
    first_name: cleanFirst,
    last_name: cleanLast,
    name: cleanName || `${cleanFirst} ${cleanLast}`.trim() || 'Guest Viewer',
    dob: (payload.dob || '').trim().slice(0, 32),
    avatar: cleanAvatar,
    platform: detectInstallPlatform(),
    is_installed: Boolean(payload.isInstalled),
    total_watch_minutes: Math.max(0, Math.round(Number(payload.totalWatchMinutes) || 0)),
    last_active_at: nowIso,
  };

  saveLocalAppUserCache(row);

  try {
    const { error } = await supabase
      .from('app_users')
      .upsert(row, { onConflict: 'user_id' });
    return !error;
  } catch {
    return false;
  }
}

export interface LogUserActivityPayload {
  userId?: string;
  activityType: UserInAppActivityType;
  severity?: 'info' | 'low' | 'medium' | 'high';
  deviceName?: string;
  userName?: string;
  email?: string;
  title?: string;
  episodeLabel?: string;
  details?: string;
}

export async function logUserInAppActivity(
  payload: LogUserActivityPayload
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isOwnerExcludedFromAnalytics()) return false;
  const deviceInstallId = getOrCreateDeviceInstallId();
  const ident = readActiveLocalUserIdentity();
  const resolvedEmail = (payload.email || ident.email || '').trim().toLowerCase().slice(0, 140);
  if (resolvedEmail && isOwnerAdminEmail(resolvedEmail)) return false;

  const deviceName = (payload.deviceName || (await detectRealDeviceName())).slice(0, 120);
  const userName = (payload.userName || ident.name || ident.username || 'Guest Viewer').trim().slice(0, 120);
  const resolvedUserId = (payload.userId || ident.userId || deviceInstallId).trim().slice(0, 120);
  const severity: 'info' | 'low' | 'medium' | 'high' =
    payload.severity || (payload.activityType.startsWith('violation_') ? 'medium' : 'info');

  const entry: UserActivityLogRow = {
    user_id: resolvedUserId,
    device_install_id: deviceInstallId,
    activity_type: payload.activityType,
    severity,
    device_name: deviceName,
    user_name: userName,
    email: resolvedEmail,
    title: (payload.title || '').trim().slice(0, 160),
    episode_label: (payload.episodeLabel || '').trim().slice(0, 80),
    details: (payload.details || '').trim().slice(0, 320),
    created_at: new Date().toISOString(),
  };

  saveLocalActivityLogCache(entry);

  // Zero-SQL persistent activity stream per device inside release_notifications
  void appendUserActivityStreamEntry(deviceInstallId, entry);

  // If this is a policy/security violation, also push to global violation alerts log
  if (payload.activityType.startsWith('violation_')) {
    void appendGlobalViolationAlert(entry);
  }

  try {
    const { error } = await supabase.from('user_activity_logs').insert(entry);
    return !error;
  } catch {
    return true;
  }
}

export async function fetchAllAppUsersFromSupabase(): Promise<{
  users: AppUserDirectoryRow[];
  source: 'supabase' | 'local';
  cloudError?: string;
}> {
  const localFallback = loadLocalAppUsersCache();
  try {
    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .order('last_active_at', { ascending: false })
      .limit(500);

    if (!error && Array.isArray(data)) {
      const cloudRows = data as AppUserDirectoryRow[];
      const seen = new Set(cloudRows.map((u) => u.user_id));
      const merged = [...cloudRows];
      for (const localRow of localFallback) {
        if (!seen.has(localRow.user_id)) {
          merged.push(localRow);
        }
      }
      merged.sort(
        (a, b) => new Date(b.last_active_at || 0).getTime() - new Date(a.last_active_at || 0).getTime()
      );
      return { users: merged, source: 'supabase' };
    }

    return {
      users: localFallback,
      source: 'local',
      cloudError: error?.message || 'Unable to query app_users table in Supabase.',
    };
  } catch (err: any) {
    return {
      users: localFallback,
      source: 'local',
      cloudError: err?.message || 'Network error reading app_users.',
    };
  }
}

export async function fetchUserActivityHistoryFromSupabase(
  userId: string,
  deviceInstallId?: string
): Promise<{
  logs: UserActivityLogRow[];
  source: 'supabase' | 'local';
  cloudError?: string;
}> {
  const cleanUserId = (userId || '').trim();
  const cleanDeviceId = (deviceInstallId || '').trim();
  const localLogs = loadLocalActivityLogsCache().filter(
    (l) =>
      (cleanUserId && l.user_id === cleanUserId) ||
      (cleanDeviceId && l.device_install_id === cleanDeviceId)
  );

  try {
    const queries = [];
    if (cleanUserId) {
      queries.push(
        supabase
          .from('user_activity_logs')
          .select('*')
          .eq('user_id', cleanUserId)
          .order('created_at', { ascending: false })
          .limit(200)
      );
    }
    if (cleanDeviceId && cleanDeviceId !== cleanUserId) {
      queries.push(
        supabase
          .from('user_activity_logs')
          .select('*')
          .eq('device_install_id', cleanDeviceId)
          .order('created_at', { ascending: false })
          .limit(200)
      );
    }

    if (queries.length === 0) {
      return { logs: localLogs, source: 'local' };
    }

    const results = await Promise.all(queries);
    const anySuccess = results.some((r) => !r.error && Array.isArray(r.data));
    const firstError = results.find((r) => r.error)?.error?.message;

    if (anySuccess) {
      const mergedMap = new Map<string, UserActivityLogRow>();
      results.forEach((res) => {
        if (!res.error && Array.isArray(res.data)) {
          (res.data as UserActivityLogRow[]).forEach((row) => {
            const key = row.id || `${row.created_at}|${row.activity_type}|${row.title}`;
            if (!mergedMap.has(key)) mergedMap.set(key, row);
          });
        }
      });
      localLogs.forEach((row) => {
        const key = row.id || `${row.created_at}|${row.activity_type}|${row.title}`;
        if (!mergedMap.has(key)) mergedMap.set(key, row);
      });
      const sorted = Array.from(mergedMap.values())
        .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
        .slice(0, 200);
      return { logs: sorted, source: 'supabase' };
    }

    return {
      logs: localLogs,
      source: 'local',
      cloudError: firstError || 'Unable to query user_activity_logs table in Supabase.',
    };
  } catch (err: any) {
    return {
      logs: localLogs,
      source: 'local',
      cloudError: err?.message || 'Network error reading user_activity_logs.',
    };
  }
}

// ============================================================================
// STRICT 2-DEVICE SESSION LOCK (MAX 1 PHONE + 1 LAPTOP)
// Stored inside existing `release_notifications` table via __USER_DEVICE_LOCK__:<email>
// ============================================================================
export const DEVICE_LOCK_HEADING_PREFIX = '__USER_DEVICE_LOCK__:';
export const DEVICE_UID_STORAGE_KEY = 'asiaflix_device_uid_v1';

let memoryDeviceUidFallback = '';

export interface DeviceSlotInfo {
  deviceUid: string;
  label: string;
  updatedAt: string;
}

export interface UserDeviceLockPayload {
  mobile?: DeviceSlotInfo | null;
  desktop?: DeviceSlotInfo | null;
}

function normalizeLockEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function getOrCreateDeviceUid(): string {
  try {
    if (typeof window !== 'undefined') {
      const nativeHwId =
        (window as any).AsiaFlixNative?.getHardwareDeviceId?.() ||
        (window as any).__ASIAFLIX_DEVICE_ID__;
      if (typeof nativeHwId === 'string' && nativeHwId.trim().length >= 8) {
        return nativeHwId.trim();
      }
    }
  } catch {
    // Native bridge unavailable
  }
  try {
    const existing = localStorage.getItem(DEVICE_UID_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
  } catch {
    // Restricted WebView fallback
  }
  if (memoryDeviceUidFallback) return memoryDeviceUidFallback;

  let generated = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      generated = `af_${crypto.randomUUID().replace(/-/g, '')}`;
    }
  } catch {
    // ignore
  }
  if (!generated) {
    generated = `af_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
  memoryDeviceUidFallback = generated;
  try {
    localStorage.setItem(DEVICE_UID_STORAGE_KEY, generated);
  } catch {
    // keep memory fallback
  }
  return generated;
}

export function getCurrentDeviceSlotType(): 'mobile' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const hasNativeApk = typeof window !== 'undefined' && Boolean((window as any).AsiaFlixNative);
  if (hasNativeApk) return 'mobile';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return 'mobile';
  }
  const isTouchMac =
    /Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  if (isTouchMac) return 'mobile';
  return 'desktop';
}

export function getCurrentDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Device';
  const ua = navigator.userAgent || '';
  const hasNativeApk = typeof window !== 'undefined' && Boolean((window as any).AsiaFlixNative);
  if (hasNativeApk) return 'AsiaFlix Android App';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/Windows/i.test(ua)) return 'Windows Laptop/PC';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux PC';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  return getCurrentDeviceSlotType() === 'mobile' ? 'Mobile Device' : 'Desktop Browser';
}

function getDeviceLockHeading(email: string): string {
  return `${DEVICE_LOCK_HEADING_PREFIX}${normalizeLockEmail(email)}`;
}

function parseDeviceLockJson(raw?: string | null): UserDeviceLockPayload {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: UserDeviceLockPayload = {};
    if (parsed.mobile && typeof parsed.mobile === 'object' && typeof parsed.mobile.deviceUid === 'string') {
      out.mobile = {
        deviceUid: String(parsed.mobile.deviceUid).trim(),
        label: String(parsed.mobile.label || 'Phone').slice(0, 80),
        updatedAt: String(parsed.mobile.updatedAt || new Date().toISOString()),
      };
    }
    if (parsed.desktop && typeof parsed.desktop === 'object' && typeof parsed.desktop.deviceUid === 'string') {
      out.desktop = {
        deviceUid: String(parsed.desktop.deviceUid).trim(),
        label: String(parsed.desktop.label || 'Laptop').slice(0, 80),
        updatedAt: String(parsed.desktop.updatedAt || new Date().toISOString()),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export async function fetchUserDeviceLock(email: string): Promise<{
  id: string | null;
  lock: UserDeviceLockPayload;
  error?: string;
}> {
  const cleanEmail = normalizeLockEmail(email);
  if (!cleanEmail) return { id: null, lock: {} };
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, heading, message')
      .eq('heading', getDeviceLockHeading(cleanEmail))
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      return { id: null, lock: {}, error: error.message };
    }
    if (data && data.length > 0) {
      return {
        id: String(data[0].id || '') || null,
        lock: parseDeviceLockJson(data[0].message),
      };
    }
    return { id: null, lock: {} };
  } catch (err: any) {
    return { id: null, lock: {}, error: err?.message || 'Device lock check failed' };
  }
}

async function writeUserDeviceLock(
  email: string,
  existingRowId: string | null,
  payload: UserDeviceLockPayload
): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = normalizeLockEmail(email);
  if (!cleanEmail) return { success: false, error: 'Missing email' };
  const heading = getDeviceLockHeading(cleanEmail);
  const message = JSON.stringify(payload);
  const nowIso = new Date().toISOString();
  try {
    if (existingRowId) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message,
          is_published: false,
          published_at: nowIso,
        })
        .eq('id', existingRowId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }
    const { error } = await supabase.from('release_notifications').insert({
      heading,
      message,
      is_published: false,
      published_at: nowIso,
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save device lock' };
  }
}

export async function claimOrCheckUserDeviceSlot(
  email: string,
  options?: { forceTakeover?: boolean; checkOnly?: boolean }
): Promise<{
  allowed: boolean;
  exempt?: boolean;
  slot: 'mobile' | 'desktop';
  currentDeviceUid: string;
  conflict?: DeviceSlotInfo | null;
  lock: UserDeviceLockPayload;
  reason?: 'limit' | 'evicted';
}> {
  const cleanEmail = normalizeLockEmail(email);
  const slot = getCurrentDeviceSlotType();
  const currentDeviceUid = getOrCreateDeviceUid();

  // Verified Owner account is always exempt from the 2-device lock
  if (!cleanEmail || isOwnerAdminEmail(cleanEmail)) {
    return { allowed: true, exempt: true, slot, currentDeviceUid, lock: {} };
  }

  const { id: rowId, lock, error } = await fetchUserDeviceLock(cleanEmail);
  // Fail-open gracefully on transient network outages so users aren't falsely locked out offline
  if (error) {
    return { allowed: true, slot, currentDeviceUid, lock };
  }

  const slotHolder = lock[slot] || null;
  const nowIso = new Date().toISOString();
  const thisDeviceInfo: DeviceSlotInfo = {
    deviceUid: currentDeviceUid,
    label: getCurrentDeviceLabel(),
    updatedAt: nowIso,
  };

  if (options?.checkOnly) {
    if (slotHolder && slotHolder.deviceUid && slotHolder.deviceUid !== currentDeviceUid) {
      return {
        allowed: false,
        slot,
        currentDeviceUid,
        conflict: slotHolder,
        lock,
        reason: 'evicted',
      };
    }
    return { allowed: true, slot, currentDeviceUid, lock };
  }

  // Slot is occupied by another device
  if (slotHolder && slotHolder.deviceUid && slotHolder.deviceUid !== currentDeviceUid) {
    if (!options?.forceTakeover) {
      return {
        allowed: false,
        slot,
        currentDeviceUid,
        conflict: slotHolder,
        lock,
        reason: 'limit',
      };
    }
    // Force takeover: replace old device in this slot
    const nextLock: UserDeviceLockPayload = {
      ...lock,
      [slot]: thisDeviceInfo,
    };
    await writeUserDeviceLock(cleanEmail, rowId, nextLock);
    return { allowed: true, slot, currentDeviceUid, lock: nextLock };
  }

  // Slot is empty or already belongs to this device -> claim / heartbeat refresh
  const nextLock: UserDeviceLockPayload = {
    ...lock,
    [slot]: thisDeviceInfo,
  };
  await writeUserDeviceLock(cleanEmail, rowId, nextLock);
  return { allowed: true, slot, currentDeviceUid, lock: nextLock };
}

export async function releaseUserDeviceSlot(email: string): Promise<boolean> {
  const cleanEmail = normalizeLockEmail(email);
  if (!cleanEmail || isOwnerAdminEmail(cleanEmail)) return true;
  const slot = getCurrentDeviceSlotType();
  const currentDeviceUid = getOrCreateDeviceUid();
  try {
    const { id: rowId, lock, error } = await fetchUserDeviceLock(cleanEmail);
    if (error || !rowId) return true;
    const holder = lock[slot];
    if (!holder || holder.deviceUid !== currentDeviceUid) {
      return true;
    }
    const nextLock: UserDeviceLockPayload = { ...lock, [slot]: null };
    const saved = await writeUserDeviceLock(cleanEmail, rowId, nextLock);
    return saved.success;
  } catch {
    return false;
  }
}

export async function resetAllUserDeviceSlots(
  email: string
): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = normalizeLockEmail(email);
  if (!cleanEmail) return { success: false, error: 'Missing user email' };
  try {
    const { id: rowId, error } = await fetchUserDeviceLock(cleanEmail);
    if (error) return { success: false, error };
    if (!rowId) return { success: true };
    const emptyLock: UserDeviceLockPayload = { mobile: null, desktop: null };
    return await writeUserDeviceLock(cleanEmail, rowId, emptyLock);
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to reset device slots' };
  }
}

// ============================================================================
// CLOUD DEVICE QUOTA & DAILY 2-ACCOUNT SIGNUP LIMIT
// Stored inside existing `release_notifications` table via __DEVICE_QUOTA__:<deviceId>
// ============================================================================
export const DEVICE_QUOTA_HEADING_PREFIX = '__DEVICE_QUOTA__:';
export const DEVICE_QUOTA_CACHE_KEY = 'asiaflix_device_quota_cache_v1';
export const MAX_DAILY_SIGNUPS_PER_DEVICE = 2;

export interface DeviceQuotaRecord {
  deviceId: string;
  screenshotsUsed: number;
  recordingSecondsUsed: number;
  signupDateIst: string;
  signupEmailsToday: string[];
  updatedAt: number;
}

export function getTodayIstDateKey(): string {
  try {
    const istMs = Date.now() + 5.5 * 3600 * 1000;
    return new Date(istMs).toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function clampInt(val: unknown, min: number, max: number): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeEmailList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const e = typeof item === 'string' ? item.trim().toLowerCase() : '';
    if (e && e.includes('@') && !seen.has(e)) {
      seen.add(e);
      out.push(e);
    }
  }
  return out;
}

function readLocalDeviceQuotaCache(deviceId: string): DeviceQuotaRecord | null {
  try {
    const raw = localStorage.getItem(DEVICE_QUOTA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.deviceId && String(parsed.deviceId).trim() !== deviceId) {
      return null;
    }
    const todayIst = getTodayIstDateKey();
    const signupDateIst = typeof parsed.signupDateIst === 'string' ? parsed.signupDateIst.trim() : todayIst;
    return {
      deviceId,
      screenshotsUsed: clampInt(parsed.screenshotsUsed, 0, 10),
      recordingSecondsUsed: clampInt(parsed.recordingSecondsUsed, 0, 600),
      signupDateIst: todayIst,
      signupEmailsToday: signupDateIst === todayIst ? sanitizeEmailList(parsed.signupEmailsToday) : [],
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function writeLocalDeviceQuotaCache(rec: DeviceQuotaRecord): void {
  try {
    localStorage.setItem(DEVICE_QUOTA_CACHE_KEY, JSON.stringify(rec));
  } catch {
    // Restricted storage fallback
  }
}

function parseCloudDeviceQuotaJson(raw: string | null | undefined, deviceId: string): DeviceQuotaRecord | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const todayIst = getTodayIstDateKey();
    const signupDateIst = typeof parsed.signupDateIst === 'string' ? parsed.signupDateIst.trim() : '';
    return {
      deviceId,
      screenshotsUsed: clampInt(parsed.screenshotsUsed, 0, 10),
      recordingSecondsUsed: clampInt(parsed.recordingSecondsUsed, 0, 600),
      signupDateIst: todayIst,
      signupEmailsToday: signupDateIst === todayIst ? sanitizeEmailList(parsed.signupEmailsToday) : [],
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function mergeQuotaRecords(
  deviceId: string,
  localRec: DeviceQuotaRecord | null,
  cloudRec: DeviceQuotaRecord | null
): DeviceQuotaRecord {
  const todayIst = getTodayIstDateKey();
  const emails = sanitizeEmailList([
    ...(localRec && localRec.signupDateIst === todayIst ? localRec.signupEmailsToday : []),
    ...(cloudRec && cloudRec.signupDateIst === todayIst ? cloudRec.signupEmailsToday : []),
  ]);
  return {
    deviceId,
    screenshotsUsed: clampInt(
      Math.max(localRec?.screenshotsUsed || 0, cloudRec?.screenshotsUsed || 0),
      0,
      10
    ),
    recordingSecondsUsed: clampInt(
      Math.max(localRec?.recordingSecondsUsed || 0, cloudRec?.recordingSecondsUsed || 0),
      0,
      600
    ),
    signupDateIst: todayIst,
    signupEmailsToday: emails,
    updatedAt: Math.max(localRec?.updatedAt || 0, cloudRec?.updatedAt || 0, Date.now()),
  };
}

async function fetchDeviceQuotaRow(deviceId: string): Promise<{
  rowId: string | null;
  cloudRec: DeviceQuotaRecord | null;
}> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, message')
      .eq('heading', `${DEVICE_QUOTA_HEADING_PREFIX}${deviceId}`)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) {
      return { rowId: null, cloudRec: null };
    }
    return {
      rowId: String(data[0].id || '') || null,
      cloudRec: parseCloudDeviceQuotaJson(data[0].message, deviceId),
    };
  } catch {
    return { rowId: null, cloudRec: null };
  }
}

async function upsertDeviceQuotaRow(rowId: string | null, rec: DeviceQuotaRecord): Promise<boolean> {
  const heading = `${DEVICE_QUOTA_HEADING_PREFIX}${rec.deviceId}`;
  const message = JSON.stringify(rec);
  const nowIso = new Date().toISOString();
  try {
    if (rowId) {
      const { error } = await supabase
        .from('release_notifications')
        .update({
          message,
          is_published: false,
          published_at: nowIso,
        })
        .eq('id', rowId);
      return !error;
    }
    const { error } = await supabase.from('release_notifications').insert({
      heading,
      message,
      is_published: false,
      published_at: nowIso,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchDeviceQuotaRecord(deviceId?: string): Promise<DeviceQuotaRecord> {
  const id = (deviceId && deviceId.trim()) || getOrCreateDeviceUid();
  const localRec = readLocalDeviceQuotaCache(id);
  try {
    const { cloudRec } = await fetchDeviceQuotaRow(id);
    const merged = mergeQuotaRecords(id, localRec, cloudRec);
    writeLocalDeviceQuotaCache(merged);
    return merged;
  } catch {
    const fallback = mergeQuotaRecords(id, localRec, null);
    writeLocalDeviceQuotaCache(fallback);
    return fallback;
  }
}

export async function syncDeviceCaptureQuotaToCloud(
  screenshotsUsed: number,
  recordingSecondsUsed: number
): Promise<DeviceQuotaRecord> {
  const id = getOrCreateDeviceUid();
  const localRec = readLocalDeviceQuotaCache(id);
  const incoming: DeviceQuotaRecord = {
    deviceId: id,
    screenshotsUsed: clampInt(screenshotsUsed, 0, 10),
    recordingSecondsUsed: clampInt(recordingSecondsUsed, 0, 600),
    signupDateIst: getTodayIstDateKey(),
    signupEmailsToday: localRec?.signupEmailsToday || [],
    updatedAt: Date.now(),
  };
  try {
    const { rowId, cloudRec } = await fetchDeviceQuotaRow(id);
    const merged = mergeQuotaRecords(id, mergeQuotaRecords(id, localRec, incoming), cloudRec);
    merged.updatedAt = Date.now();
    writeLocalDeviceQuotaCache(merged);
    await upsertDeviceQuotaRow(rowId, merged);
    return merged;
  } catch {
    const fallback = mergeQuotaRecords(id, localRec, incoming);
    writeLocalDeviceQuotaCache(fallback);
    return fallback;
  }
}

export async function checkAndRecordDailyDeviceSignup(
  email: string,
  options?: { dryRun?: boolean }
): Promise<{ allowed: boolean; usedToday: number; limit: number; remaining: number; error?: string }> {
  const limit = MAX_DAILY_SIGNUPS_PER_DEVICE;
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { allowed: true, usedToday: 0, limit, remaining: limit };
  }

  // Exempt Owner & active Co-Admin emails
  try {
    if (isOwnerAdminEmail(cleanEmail)) {
      return { allowed: true, usedToday: 0, limit, remaining: limit };
    }
    const localCoAdmins = getLocalCoAdmins();
    if (localCoAdmins.some((c) => c.active !== false && (c.email || '').trim().toLowerCase() === cleanEmail)) {
      return { allowed: true, usedToday: 0, limit, remaining: limit };
    }
  } catch {
    // continue gracefully
  }

  const id = getOrCreateDeviceUid();
  try {
    const localRec = readLocalDeviceQuotaCache(id);
    const { rowId, cloudRec } = await fetchDeviceQuotaRow(id);
    const merged = mergeQuotaRecords(id, localRec, cloudRec);
    const usedToday = merged.signupEmailsToday.length;

    // Existing signup on this device today -> allowed without consuming a new slot
    if (merged.signupEmailsToday.includes(cleanEmail)) {
      return {
        allowed: true,
        usedToday,
        limit,
        remaining: Math.max(0, limit - usedToday),
      };
    }

    // Existing user already registered in Supabase app_users -> Sign In, not a brand-new signup
    try {
      const { data: existingUserRows } = await supabase
        .from('app_users')
        .select('email')
        .ilike('email', cleanEmail)
        .limit(1);
      if (Array.isArray(existingUserRows) && existingUserRows.length > 0) {
        return {
          allowed: true,
          usedToday,
          limit,
          remaining: Math.max(0, limit - usedToday),
        };
      }
    } catch {
      // Fail-open on user lookup failure only if quota itself isn't exceeded
    }

    if (usedToday >= limit) {
      return {
        allowed: false,
        usedToday,
        limit,
        remaining: 0,
        error:
          'Is device par aaj ki account create limit (2/2) poori ho gayi hai. Kal phir try karein ya apna purana account Sign In karein.',
      };
    }

    if (!options?.dryRun) {
      const nextRec: DeviceQuotaRecord = {
        ...merged,
        signupDateIst: getTodayIstDateKey(),
        signupEmailsToday: sanitizeEmailList([...merged.signupEmailsToday, cleanEmail]),
        updatedAt: Date.now(),
      };
      writeLocalDeviceQuotaCache(nextRec);
      await upsertDeviceQuotaRow(rowId, nextRec);
      const nextUsed = nextRec.signupEmailsToday.length;
      return {
        allowed: true,
        usedToday: nextUsed,
        limit,
        remaining: Math.max(0, limit - nextUsed),
      };
    }

    return {
      allowed: true,
      usedToday,
      limit,
      remaining: Math.max(0, limit - usedToday),
    };
  } catch {
    // Fail-safe: never crash signup flow on unexpected runtime/network issue
    return { allowed: true, usedToday: 0, limit, remaining: limit };
  }
}

export async function resetDeviceQuotaByDeviceId(deviceId: string): Promise<boolean> {
  const id = (deviceId || '').trim();
  if (!id) return false;
  try {
    const { rowId } = await fetchDeviceQuotaRow(id);
    const emptyRec: DeviceQuotaRecord = {
      deviceId: id,
      screenshotsUsed: 0,
      recordingSecondsUsed: 0,
      signupDateIst: getTodayIstDateKey(),
      signupEmailsToday: [],
      updatedAt: Date.now(),
    };
    if (getOrCreateDeviceUid() === id) {
      writeLocalDeviceQuotaCache(emptyRec);
    }
    return await upsertDeviceQuotaRow(rowId, emptyRec);
  } catch {
    return false;
  }
}

// ============================================================================
// SECTION: INTERNAL RECORD FILTER + STRICT OWNER EXCLUSION + REAL ANALYTICS,
// DEVICE INSTALL DIRECTORY, ACTIVITY STREAM, VIOLATIONS & USER SUSPENSION
// Zero-SQL persistence stored cleanly inside `release_notifications`
// ============================================================================

export const OWNER_DEVICE_EXCLUDE_KEY = 'asiaflix_owner_device_exclude_v1';
export const ADMIN_REAL_MODE_KEY = 'asiaflix_admin_real_mode_v1';

const INTERNAL_OWNER_EXCLUDED_HEADING = '__OWNER_EXCLUDED_DEVICES__';
const INTERNAL_REAL_METRICS_GLOBAL_HEADING = '__REAL_METRICS_GLOBAL__';
const INTERNAL_REAL_ITEM_STAT_PREFIX = '__REAL_ITEM_STAT__:';
const INTERNAL_REAL_INSTALL_DIR_HEADING = '__REAL_INSTALL_DIR__';
const INTERNAL_USER_ACTIVITY_PREFIX = '__USER_ACTIVITY_STREAM__:';
const INTERNAL_VIOLATION_ALERTS_HEADING = '__VIOLATION_ALERTS_LOG__';
const INTERNAL_SUSPENDED_USERS_HEADING = '__SUSPENDED_USERS_LIST__';

const INTERNAL_RECORD_TOKENS = [
  '__CATALOG_SYNC__',
  '__ANALYTICS_EVENT__',
  '__USER_WATCHLIST__',
  '__USER_ACCOUNT__',
  '__ADMIN_NOTICE__',
  '__SYSTEM_SHEET_SNAPSHOT',
  INTERNAL_OWNER_EXCLUDED_HEADING,
  INTERNAL_REAL_METRICS_GLOBAL_HEADING,
  INTERNAL_REAL_ITEM_STAT_PREFIX,
  INTERNAL_REAL_INSTALL_DIR_HEADING,
  INTERNAL_USER_ACTIVITY_PREFIX,
  INTERNAL_VIOLATION_ALERTS_HEADING,
  INTERNAL_SUSPENDED_USERS_HEADING,
  '__DL_GATE_NONCES__',
  '__TG_GATE_CONFIG__',
  '__TG_VERIFY_SESSIONS__',
  '__TG_VERIFIED_MEMBERS__',
  '__DEMO_ACCOUNTS__',
];

export function isInternalRecord(heading?: string | null): boolean {
  if (!heading) return true;
  const h = String(heading).trim();
  if (h.startsWith('__')) return true;
  return INTERNAL_RECORD_TOKENS.some((token) => h.includes(token));
}

function readActiveLocalUserIdentity(): {
  userId?: string;
  email?: string;
  name?: string;
  username?: string;
} {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('asiaflix_vip_profile');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return {
      userId: typeof parsed.id === 'string' ? parsed.id : typeof parsed.email === 'string' ? parsed.email.toLowerCase() : undefined,
      email: typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : undefined,
      name: typeof parsed.name === 'string' ? parsed.name.trim() : undefined,
      username: typeof parsed.username === 'string' ? parsed.username.trim().replace(/^@+/, '') : undefined,
    };
  } catch {
    return {};
  }
}

export function isAdminRealModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(ADMIN_REAL_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminRealModeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ADMIN_REAL_MODE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent('asiaflix-admin-real-mode-changed', { detail: { enabled } }));
  } catch {
    // ignore storage errors
  }
}

export function isOwnerExcludedFromAnalytics(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(OWNER_DEVICE_EXCLUDE_KEY) === '1') return true;
    const rawAdmin = localStorage.getItem('asiaflix_admin_persist_v1');
    if (rawAdmin) {
      const parsed = JSON.parse(rawAdmin);
      if (parsed && (!parsed.expiresAt || Number(parsed.expiresAt) > Date.now())) {
        if (parsed.unlocked === true || parsed.isAdmin === true || parsed.role === 'owner' || parsed.role === 'co_admin') {
          return true;
        }
      }
    }
    const ident = readActiveLocalUserIdentity();
    if (ident.email && isOwnerAdminEmail(ident.email)) return true;
  } catch {
    // ignore parse errors
  }
  return false;
}

async function readInternalJsonRow<T>(heading: string): Promise<{ rowId: string | null; value: T | null }> {
  try {
    const { data, error } = await supabase
      .from('release_notifications')
      .select('id, message')
      .eq('heading', heading)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) {
      return { rowId: null, value: null };
    }
    const row = data[0];
    let value: T | null = null;
    if (row.message) {
      try {
        value = JSON.parse(row.message) as T;
      } catch {
        value = null;
      }
    }
    return { rowId: String(row.id), value };
  } catch {
    return { rowId: null, value: null };
  }
}

async function writeInternalJsonRow<T>(heading: string, value: T, existingRowId?: string | null): Promise<boolean> {
  const payload = JSON.stringify(value);
  try {
    if (existingRowId) {
      const { error } = await supabase
        .from('release_notifications')
        .update({ message: payload, is_published: false })
        .eq('id', existingRowId);
      if (!error) return true;
    }
    const { rowId } = await readInternalJsonRow<T>(heading);
    if (rowId) {
      const { error } = await supabase
        .from('release_notifications')
        .update({ message: payload, is_published: false })
        .eq('id', rowId);
      return !error;
    }
    const { error } = await supabase.from('release_notifications').insert({
      heading,
      message: payload,
      is_published: false,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchOwnerExcludedDeviceIds(): Promise<Set<string>> {
  const { value } = await readInternalJsonRow<{ deviceIds?: string[] }>(INTERNAL_OWNER_EXCLUDED_HEADING);
  const set = new Set<string>();
  if (Array.isArray(value?.deviceIds)) {
    value.deviceIds.forEach((id) => {
      if (typeof id === 'string' && id.trim()) set.add(id.trim());
    });
  }
  return set;
}

export async function excludeDeviceIdFromAnalytics(deviceInstallId: string): Promise<boolean> {
  const cleanId = (deviceInstallId || '').trim();
  if (!cleanId) return false;
  try {
    const { rowId, value } = await readInternalJsonRow<{ deviceIds?: string[]; updatedAt?: string }>(
      INTERNAL_OWNER_EXCLUDED_HEADING
    );
    const next = new Set<string>(Array.isArray(value?.deviceIds) ? value.deviceIds : []);
    next.add(cleanId);
    const ok = await writeInternalJsonRow(
      INTERNAL_OWNER_EXCLUDED_HEADING,
      { deviceIds: Array.from(next).slice(-500), updatedAt: new Date().toISOString() },
      rowId
    );
    try {
      await supabase.from('app_install_events').delete().eq('device_install_id', cleanId);
    } catch {
      // ignore if table absent
    }
    // Also clean from __REAL_INSTALL_DIR__
    const dirRow = await readInternalJsonRow<Record<string, RealInstallDirEntry>>(INTERNAL_REAL_INSTALL_DIR_HEADING);
    if (dirRow.value && dirRow.value[cleanId]) {
      const nextMap = { ...dirRow.value };
      delete nextMap[cleanId];
      await writeInternalJsonRow(INTERNAL_REAL_INSTALL_DIR_HEADING, nextMap, dirRow.rowId);
    }
    return ok;
  } catch {
    return false;
  }
}

export async function markCurrentDeviceAsOwnerExcluded(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OWNER_DEVICE_EXCLUDE_KEY, '1');
  } catch {
    // ignore storage errors
  }
  const deviceInstallId = getOrCreateDeviceInstallId();
  await excludeDeviceIdFromAnalytics(deviceInstallId);
}

let cachedDeviceModelName = '';
export async function detectRealDeviceName(): Promise<string> {
  if (cachedDeviceModelName) return cachedDeviceModelName;
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const nav = navigator as Navigator & {
    userAgentData?: {
      getHighEntropyValues?: (hints: string[]) => Promise<{
        model?: string;
        platform?: string;
        platformVersion?: string;
      }>;
    };
  };
  try {
    if (nav.userAgentData?.getHighEntropyValues) {
      const hv = await nav.userAgentData.getHighEntropyValues(['model', 'platform', 'platformVersion']);
      const model = (hv?.model || '').trim();
      const plat = (hv?.platform || '').trim();
      if (model) {
        cachedDeviceModelName = plat ? `${model} (${plat})` : model;
        return cachedDeviceModelName;
      }
    }
  } catch {
    // fall through to UA parser
  }
  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  if (/android/i.test(ua)) {
    const m = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const model = m?.[1]?.trim();
    if (model && model.toLowerCase() !== 'k') {
      cachedDeviceModelName = `${model} · Android`;
      return cachedDeviceModelName;
    }
    cachedDeviceModelName = isStandalone ? 'Android APK / PWA' : 'Android Phone';
    return cachedDeviceModelName;
  }
  if (/iphone/i.test(ua)) {
    cachedDeviceModelName = isStandalone ? 'iPhone · Safari PWA' : 'iPhone · Safari';
    return cachedDeviceModelName;
  }
  if (/ipad/i.test(ua)) {
    cachedDeviceModelName = 'iPad · Safari';
    return cachedDeviceModelName;
  }
  if (/windows/i.test(ua)) {
    const browser = /edg/i.test(ua) ? 'Edge' : /chrome/i.test(ua) ? 'Chrome' : /firefox/i.test(ua) ? 'Firefox' : 'Browser';
    cachedDeviceModelName = `Windows PC · ${browser}`;
    return cachedDeviceModelName;
  }
  if (/macintosh|mac os x/i.test(ua)) {
    const browser = /chrome/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Browser';
    cachedDeviceModelName = `Mac · ${browser}`;
    return cachedDeviceModelName;
  }
  cachedDeviceModelName = isStandalone ? 'Installed App' : 'Web Device';
  return cachedDeviceModelName;
}

export interface RealInstallDirEntry {
  deviceInstallId: string;
  deviceName: string;
  platform: InstallPlatformType;
  source: 'Android APK' | 'Installed PWA' | 'Standalone';
  userName?: string;
  username?: string;
  email?: string;
  installedAt: string;
  lastActiveAt: string;
  visitCount: number;
}

async function fetchRealInstallDirMap(): Promise<Record<string, RealInstallDirEntry>> {
  const { value } = await readInternalJsonRow<Record<string, RealInstallDirEntry>>(INTERNAL_REAL_INSTALL_DIR_HEADING);
  return value && typeof value === 'object' ? value : {};
}

async function upsertRealInstallDirEntry(
  incoming: Partial<RealInstallDirEntry> & { deviceInstallId: string; bumpVisit?: boolean }
): Promise<boolean> {
  if (!incoming.deviceInstallId || isOwnerExcludedFromAnalytics()) return false;
  if (incoming.email && isOwnerAdminEmail(incoming.email)) return false;
  try {
    const { rowId, value } = await readInternalJsonRow<Record<string, RealInstallDirEntry>>(
      INTERNAL_REAL_INSTALL_DIR_HEADING
    );
    const map: Record<string, RealInstallDirEntry> = value && typeof value === 'object' ? { ...value } : {};
    const prev = map[incoming.deviceInstallId];
    const nowIso = new Date().toISOString();
    map[incoming.deviceInstallId] = {
      deviceInstallId: incoming.deviceInstallId,
      deviceName: incoming.deviceName || prev?.deviceName || detectInstallPlatform(),
      platform: incoming.platform || prev?.platform || detectInstallPlatform(),
      source: incoming.source || prev?.source || 'Installed PWA',
      userName: incoming.userName || prev?.userName || '',
      username: incoming.username || prev?.username || '',
      email: incoming.email || prev?.email || '',
      installedAt: prev?.installedAt || incoming.installedAt || nowIso,
      lastActiveAt: nowIso,
      visitCount: (prev?.visitCount || 0) + (incoming.bumpVisit ? 1 : prev ? 0 : 1),
    };
    return await writeInternalJsonRow(INTERNAL_REAL_INSTALL_DIR_HEADING, map, rowId);
  } catch {
    return false;
  }
}

export async function syncInstalledDeviceUserIdentity(profile: {
  name?: string;
  username?: string;
  email?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isOwnerExcludedFromAnalytics()) return false;
  const cleanEmail = (profile.email || '').trim().toLowerCase();
  if (cleanEmail && isOwnerAdminEmail(cleanEmail)) return false;
  const deviceInstallId = getOrCreateDeviceInstallId();
  const deviceName = await detectRealDeviceName();
  const isNative = Boolean((window as unknown as { AsiaFlixNative?: unknown }).AsiaFlixNative);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  return upsertRealInstallDirEntry({
    deviceInstallId,
    deviceName,
    platform: detectInstallPlatform(),
    source: isNative ? 'Android APK' : isStandalone ? 'Standalone' : 'Installed PWA',
    userName: (profile.name || '').trim(),
    username: (profile.username || '').trim().replace(/^@+/, ''),
    email: cleanEmail,
  });
}

export interface RealGlobalMetrics {
  totalVisits: number;
  todayDateKey: string;
  todayVisits: number;
  uniqueVisitorDeviceIds: string[];
  totalEpisodeViews: number;
  totalLikes: number;
  totalDownloads: number;
  updatedAt: string;
}

export interface RealItemStat {
  itemId: string;
  title: string;
  views: number;
  likes: number;
  downloads: number;
  shares: number;
  comments: number;
  updatedAt: string;
}

export async function recordRealAppVisit(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isOwnerExcludedFromAnalytics()) return;
  try {
    if (sessionStorage.getItem('asiaflix_real_visit_recorded_v1') === '1') return;
    sessionStorage.setItem('asiaflix_real_visit_recorded_v1', '1');
  } catch {
    // proceed
  }
  const deviceInstallId = getOrCreateDeviceInstallId();
  const todayKey = getTodayIstDateKey();
  try {
    const { rowId, value } = await readInternalJsonRow<RealGlobalMetrics>(INTERNAL_REAL_METRICS_GLOBAL_HEADING);
    const prev: RealGlobalMetrics = value || {
      totalVisits: 0,
      todayDateKey: todayKey,
      todayVisits: 0,
      uniqueVisitorDeviceIds: [],
      totalEpisodeViews: 0,
      totalLikes: 0,
      totalDownloads: 0,
      updatedAt: new Date().toISOString(),
    };
    const uniqueSet = new Set(Array.isArray(prev.uniqueVisitorDeviceIds) ? prev.uniqueVisitorDeviceIds : []);
    uniqueSet.add(deviceInstallId);
    const next: RealGlobalMetrics = {
      ...prev,
      totalVisits: (prev.totalVisits || 0) + 1,
      todayDateKey: todayKey,
      todayVisits: prev.todayDateKey === todayKey ? (prev.todayVisits || 0) + 1 : 1,
      uniqueVisitorDeviceIds: Array.from(uniqueSet).slice(-2000),
      updatedAt: new Date().toISOString(),
    };
    await writeInternalJsonRow(INTERNAL_REAL_METRICS_GLOBAL_HEADING, next, rowId);
  } catch {
    // non-fatal
  }
  const deviceName = await detectRealDeviceName();
  const ident = readActiveLocalUserIdentity();
  const isNative = Boolean((window as unknown as { AsiaFlixNative?: unknown }).AsiaFlixNative);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;
  if (isNative || isStandalone) {
    void upsertRealInstallDirEntry({
      deviceInstallId,
      deviceName,
      platform: detectInstallPlatform(),
      source: isNative ? 'Android APK' : 'Standalone',
      userName: ident.name,
      username: ident.username,
      email: ident.email,
      bumpVisit: true,
    });
  }
}

export async function recordRealItemEvent(
  itemId: string,
  title: string,
  eventType: 'view' | 'like' | 'unlike' | 'download' | 'share' | 'comment'
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isOwnerExcludedFromAnalytics()) return;
  const cleanId = (itemId || '').trim().slice(0, 120);
  if (!cleanId) return;

  if (eventType === 'view') {
    const viewKey = `afp_real_view_${cleanId}`;
    try {
      if (sessionStorage.getItem(viewKey) === '1') return;
      sessionStorage.setItem(viewKey, '1');
    } catch {
      // continue
    }
  }

  const heading = `${INTERNAL_REAL_ITEM_STAT_PREFIX}${cleanId}`;
  try {
    const { rowId, value } = await readInternalJsonRow<RealItemStat>(heading);
    const prev: RealItemStat = value || {
      itemId: cleanId,
      title: (title || cleanId).slice(0, 140),
      views: 0,
      likes: 0,
      downloads: 0,
      shares: 0,
      comments: 0,
      updatedAt: new Date().toISOString(),
    };
    const next: RealItemStat = {
      ...prev,
      title: (title || prev.title || cleanId).slice(0, 140),
      views: prev.views + (eventType === 'view' ? 1 : 0),
      likes: Math.max(0, prev.likes + (eventType === 'like' ? 1 : eventType === 'unlike' ? -1 : 0)),
      downloads: prev.downloads + (eventType === 'download' ? 1 : 0),
      shares: prev.shares + (eventType === 'share' ? 1 : 0),
      comments: prev.comments + (eventType === 'comment' ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
    await writeInternalJsonRow(heading, next, rowId);

    if (eventType === 'view' || eventType === 'like' || eventType === 'unlike' || eventType === 'download') {
      const gRow = await readInternalJsonRow<RealGlobalMetrics>(INTERNAL_REAL_METRICS_GLOBAL_HEADING);
      const todayKey = getTodayIstDateKey();
      const gPrev: RealGlobalMetrics = gRow.value || {
        totalVisits: 0,
        todayDateKey: todayKey,
        todayVisits: 0,
        uniqueVisitorDeviceIds: [],
        totalEpisodeViews: 0,
        totalLikes: 0,
        totalDownloads: 0,
        updatedAt: new Date().toISOString(),
      };
      const gNext: RealGlobalMetrics = {
        ...gPrev,
        totalEpisodeViews: gPrev.totalEpisodeViews + (eventType === 'view' ? 1 : 0),
        totalLikes: Math.max(0, gPrev.totalLikes + (eventType === 'like' ? 1 : eventType === 'unlike' ? -1 : 0)),
        totalDownloads: gPrev.totalDownloads + (eventType === 'download' ? 1 : 0),
        updatedAt: new Date().toISOString(),
      };
      await writeInternalJsonRow(INTERNAL_REAL_METRICS_GLOBAL_HEADING, gNext, gRow.rowId);
    }
  } catch {
    // non-fatal
  }
}

export async function fetchRealItemStats(itemId: string): Promise<RealItemStat | null> {
  const cleanId = (itemId || '').trim();
  if (!cleanId) return null;
  const { value } = await readInternalJsonRow<RealItemStat>(`${INTERNAL_REAL_ITEM_STAT_PREFIX}${cleanId}`);
  return value || null;
}

export interface RealAnalyticsDashboardSummary {
  global: RealGlobalMetrics;
  topItems: RealItemStat[];
}

export async function fetchAllRealAnalyticsSummary(): Promise<RealAnalyticsDashboardSummary> {
  const todayKey = getTodayIstDateKey();
  const emptyGlobal: RealGlobalMetrics = {
    totalVisits: 0,
    todayDateKey: todayKey,
    todayVisits: 0,
    uniqueVisitorDeviceIds: [],
    totalEpisodeViews: 0,
    totalLikes: 0,
    totalDownloads: 0,
    updatedAt: new Date().toISOString(),
  };
  try {
    const [gRes, itemsRes] = await Promise.all([
      readInternalJsonRow<RealGlobalMetrics>(INTERNAL_REAL_METRICS_GLOBAL_HEADING),
      supabase
        .from('release_notifications')
        .select('heading, message')
        .like('heading', `${INTERNAL_REAL_ITEM_STAT_PREFIX}%`)
        .limit(200),
    ]);
    const global = gRes.value || emptyGlobal;
    const topItems: RealItemStat[] = [];
    if (!itemsRes.error && Array.isArray(itemsRes.data)) {
      for (const r of itemsRes.data) {
        if (!r.message) continue;
        try {
          const parsed = JSON.parse(r.message) as RealItemStat;
          if (parsed && parsed.itemId) topItems.push(parsed);
        } catch {
          // skip corrupt row
        }
      }
    }
    topItems.sort((a, b) => b.views + b.downloads * 2 + b.likes - (a.views + a.downloads * 2 + a.likes));
    return { global, topItems: topItems.slice(0, 30) };
  } catch {
    return { global: emptyGlobal, topItems: [] };
  }
}

async function appendUserActivityStreamEntry(deviceInstallId: string, entry: UserActivityLogRow): Promise<void> {
  const cleanId = (deviceInstallId || '').trim();
  if (!cleanId) return;
  const heading = `${INTERNAL_USER_ACTIVITY_PREFIX}${cleanId}`;
  try {
    const { rowId, value } = await readInternalJsonRow<UserActivityLogRow[]>(heading);
    const list = Array.isArray(value) ? value : [];
    const next = [entry, ...list].slice(0, 120);
    await writeInternalJsonRow(heading, next, rowId);
  } catch {
    // non-fatal
  }
}

async function appendGlobalViolationAlert(entry: UserActivityLogRow): Promise<void> {
  try {
    const { rowId, value } = await readInternalJsonRow<UserActivityLogRow[]>(INTERNAL_VIOLATION_ALERTS_HEADING);
    const list = Array.isArray(value) ? value : [];
    const next = [entry, ...list].slice(0, 300);
    await writeInternalJsonRow(INTERNAL_VIOLATION_ALERTS_HEADING, next, rowId);
  } catch {
    // non-fatal
  }
}

const violationCooldownMap = new Map<string, number>();

export async function logPolicyViolationEvent(params: {
  violationType:
    | 'violation_devtools'
    | 'violation_capture'
    | 'violation_device_limit'
    | 'violation_spam'
    | 'violation_admin_probe'
    | 'violation_virtual_env'
    | 'violation_tg_spoof';
  severity?: 'low' | 'medium' | 'high';
  title: string;
  details: string;
  userId?: string;
  email?: string;
  userName?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isOwnerExcludedFromAnalytics()) return false;
  const now = Date.now();
  const prev = violationCooldownMap.get(params.violationType) || 0;
  if (now - prev < 15_000) return false;
  violationCooldownMap.set(params.violationType, now);
  return logUserInAppActivity({
    userId: params.userId,
    activityType: params.violationType,
    severity: params.severity || 'high',
    title: params.title,
    details: params.details,
    email: params.email,
    userName: params.userName,
  });
}

export async function fetchCompleteUserActivityReport(
  userId: string,
  deviceInstallId?: string
): Promise<{ logs: UserActivityLogRow[]; source: 'supabase' | 'local' }> {
  const cleanDevId = (deviceInstallId || '').trim();
  const [tableRes, streamRes] = await Promise.all([
    fetchUserActivityHistoryFromSupabase(userId, cleanDevId),
    cleanDevId
      ? readInternalJsonRow<UserActivityLogRow[]>(`${INTERNAL_USER_ACTIVITY_PREFIX}${cleanDevId}`)
      : Promise.resolve({ rowId: null, value: [] as UserActivityLogRow[] }),
  ]);
  const map = new Map<string, UserActivityLogRow>();
  for (const row of [...(streamRes.value || []), ...(tableRes.logs || [])]) {
    if (!row) continue;
    const key = row.id || `${row.created_at}|${row.activity_type}|${row.title}|${row.details}`;
    if (!map.has(key)) map.set(key, row);
  }
  const merged = Array.from(map.values())
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 250);
  return {
    logs: merged,
    source: streamRes.value || tableRes.source === 'supabase' ? 'supabase' : 'local',
  };
}

export async function fetchAllPolicyViolationsReport(): Promise<UserActivityLogRow[]> {
  const [excludedDevices, logRes] = await Promise.all([
    fetchOwnerExcludedDeviceIds(),
    readInternalJsonRow<UserActivityLogRow[]>(INTERNAL_VIOLATION_ALERTS_HEADING),
  ]);
  const list = Array.isArray(logRes.value) ? logRes.value : [];
  return list.filter((row) => {
    if (!row) return false;
    if (row.device_install_id && excludedDevices.has(row.device_install_id)) return false;
    if (row.email && isOwnerAdminEmail(row.email)) return false;
    return true;
  });
}

export interface SuspendedUserEntry {
  deviceInstallId?: string;
  email?: string;
  reason?: string;
  suspendedAt: string;
}

async function fetchSuspendedUsersList(): Promise<{ rowId: string | null; list: SuspendedUserEntry[] }> {
  const { rowId, value } = await readInternalJsonRow<SuspendedUserEntry[]>(INTERNAL_SUSPENDED_USERS_HEADING);
  return { rowId, list: Array.isArray(value) ? value : [] };
}

export async function setUserSuspensionStatus(
  deviceInstallId: string | undefined,
  email: string | undefined,
  suspended: boolean,
  reason = 'Account suspended by AsiaFlix Prime Admin.'
): Promise<boolean> {
  const cleanDev = (deviceInstallId || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanDev && !cleanEmail) return false;
  if (cleanEmail && isOwnerAdminEmail(cleanEmail)) return false;
  const { rowId, list } = await fetchSuspendedUsersList();
  const filtered = list.filter((entry) => {
    if (cleanDev && entry.deviceInstallId === cleanDev) return false;
    if (cleanEmail && entry.email && entry.email.toLowerCase() === cleanEmail) return false;
    return true;
  });
  const next = suspended
    ? [{ deviceInstallId: cleanDev || undefined, email: cleanEmail || undefined, reason, suspendedAt: new Date().toISOString() }, ...filtered]
    : filtered;
  return writeInternalJsonRow(INTERNAL_SUSPENDED_USERS_HEADING, next.slice(0, 500), rowId);
}

export async function clearUserViolationsAndQuota(
  deviceInstallId?: string,
  email?: string
): Promise<boolean> {
  const cleanDev = (deviceInstallId || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanDev && !cleanEmail) return false;

  const isTargetMatch = (recDev?: string, recEmail?: string): boolean => {
    if (cleanDev && recDev && recDev.trim() === cleanDev) return true;
    if (cleanEmail && recEmail && recEmail.trim().toLowerCase() === cleanEmail) return true;
    return false;
  };

  try {
    // 1. Clear matching entries from __VIOLATION_ALERTS_LOG__
    const vioRes = await readInternalJsonRow<UserActivityLogRow[]>(INTERNAL_VIOLATION_ALERTS_HEADING);
    if (Array.isArray(vioRes.value)) {
      const nextVio = vioRes.value.filter(
        (row) => row && !isTargetMatch(row.device_install_id, row.email)
      );
      await writeInternalJsonRow(INTERNAL_VIOLATION_ALERTS_HEADING, nextVio, vioRes.rowId);
    }

    // 2. Clear violation entries from __USER_ACTIVITY_STREAM__:<deviceInstallId>
    if (cleanDev) {
      const streamHeading = `${INTERNAL_USER_ACTIVITY_PREFIX}${cleanDev}`;
      const streamRes = await readInternalJsonRow<UserActivityLogRow[]>(streamHeading);
      if (Array.isArray(streamRes.value)) {
        const nextStream = streamRes.value.filter(
          (row) => row && !String(row.activity_type || '').startsWith('violation_')
        );
        await writeInternalJsonRow(streamHeading, nextStream, streamRes.rowId);
      }

      // 3. Reset device capture quota row
      const { rowId: quotaRowId, cloudRec } = await fetchDeviceQuotaRow(cleanDev);
      if (quotaRowId || cloudRec) {
        const resetQuota: DeviceQuotaRecord = {
          deviceId: cleanDev,
          screenshotsUsed: 0,
          recordingSecondsUsed: 0,
          signupDateIst: getTodayIstDateKey(),
          signupEmailsToday: [],
          updatedAt: Date.now(),
        };
        await upsertDeviceQuotaRow(quotaRowId, resetQuota);
      }
      try {
        if (typeof window !== 'undefined' && getOrCreateDeviceUid() === cleanDev) {
          localStorage.removeItem(DEVICE_QUOTA_CACHE_KEY);
        }
      } catch {
        // ignore localStorage error
      }
    }

    // 4. Remove from __SUSPENDED_USERS_LIST__
    await setUserSuspensionStatus(cleanDev || undefined, cleanEmail || undefined, false, '');

    return true;
  } catch {
    return false;
  }
}

export async function checkIfCurrentDeviceOrUserSuspended(email?: string): Promise<{
  suspended: boolean;
  reason?: string;
}> {
  if (typeof window === 'undefined') return { suspended: false };
  if (isOwnerExcludedFromAnalytics()) return { suspended: false };
  const cleanEmail = (email || readActiveLocalUserIdentity().email || '').trim().toLowerCase();
  if (cleanEmail && isOwnerAdminEmail(cleanEmail)) return { suspended: false };
  const devId = getOrCreateDeviceInstallId();
  const { list } = await fetchSuspendedUsersList();
  const match = list.find(
    (entry) =>
      (devId && entry.deviceInstallId === devId) ||
      (cleanEmail && entry.email && entry.email.toLowerCase() === cleanEmail)
  );
  if (match) {
    return {
      suspended: true,
      reason: match.reason || 'Your account or device has been suspended by AsiaFlix Prime Admin.',
    };
  }
  return { suspended: false };
}

export interface InstalledUserActivitySummary {
  userId: string;
  deviceInstallId: string;
  name: string;
  username: string;
  email: string;
  deviceName: string;
  platform: InstallPlatformType;
  source: string;
  installedAt: string;
  lastActiveAt: string;
  visitCount: number;
  totalWatchMinutes: number;
  totalDownloads: number;
  violationCount: number;
  highSeverityCount: number;
  riskStatus: 'clean' | 'warning' | 'flagged';
  isSuspended: boolean;
}

export async function fetchInstalledUsersWithActivitySummary(): Promise<InstalledUserActivitySummary[]> {
  const [excluded, dirMap, usersRes, violations, suspendedRes] = await Promise.all([
    fetchOwnerExcludedDeviceIds(),
    fetchRealInstallDirMap(),
    fetchAllAppUsersFromSupabase(),
    fetchAllPolicyViolationsReport(),
    fetchSuspendedUsersList(),
  ]);

  const ownerSelfDev = isOwnerExcludedFromAnalytics() ? getOrCreateDeviceInstallId() : '';
  const suspendedSet = new Set<string>();
  const suspendedEmails = new Set<string>();
  suspendedRes.list.forEach((s) => {
    if (s.deviceInstallId) suspendedSet.add(s.deviceInstallId);
    if (s.email) suspendedEmails.add(s.email.toLowerCase());
  });

  const violationByKey = new Map<string, { total: number; high: number }>();
  for (const v of violations) {
    const keys = [v.device_install_id, v.email?.toLowerCase(), v.user_id].filter(Boolean) as string[];
    for (const k of keys) {
      const cur = violationByKey.get(k) || { total: 0, high: 0 };
      cur.total += 1;
      if (v.severity === 'high') cur.high += 1;
      violationByKey.set(k, cur);
    }
  }

  const byDevice = new Map<string, InstalledUserActivitySummary>();

  for (const u of usersRes.users) {
    const devId = (u.device_install_id || u.user_id || '').trim();
    const em = (u.email || '').trim().toLowerCase();
    if (!devId || excluded.has(devId) || (ownerSelfDev && devId === ownerSelfDev)) continue;
    if (em && isOwnerAdminEmail(em)) continue;
    const dir = dirMap[devId];
    const vStat = violationByKey.get(devId) || (em ? violationByKey.get(em) : undefined) || { total: 0, high: 0 };
    const riskStatus: InstalledUserActivitySummary['riskStatus'] =
      vStat.high > 0 || vStat.total >= 3 ? 'flagged' : vStat.total > 0 ? 'warning' : 'clean';
    byDevice.set(devId, {
      userId: u.user_id || devId,
      deviceInstallId: devId,
      name: u.name || dir?.userName || 'Guest Viewer',
      username: u.username || dir?.username || '',
      email: em || dir?.email || '',
      deviceName: dir?.deviceName || u.platform || 'Unknown Device',
      platform: dir?.platform || u.platform || 'Desktop',
      source: dir?.source || (u.is_installed ? 'Installed App' : 'Web Browser'),
      installedAt: dir?.installedAt || u.created_at || u.last_active_at,
      lastActiveAt:
        new Date(dir?.lastActiveAt || 0).getTime() > new Date(u.last_active_at || 0).getTime()
          ? dir?.lastActiveAt || u.last_active_at
          : u.last_active_at,
      visitCount: dir?.visitCount || 1,
      totalWatchMinutes: u.total_watch_minutes || 0,
      totalDownloads: 0,
      violationCount: vStat.total,
      highSeverityCount: vStat.high,
      riskStatus,
      isSuspended: suspendedSet.has(devId) || (em !== '' && suspendedEmails.has(em)),
    });
  }

  for (const [devId, dir] of Object.entries(dirMap)) {
    if (!devId || excluded.has(devId) || (ownerSelfDev && devId === ownerSelfDev)) continue;
    const em = (dir.email || '').trim().toLowerCase();
    if (em && isOwnerAdminEmail(em)) continue;
    if (byDevice.has(devId)) continue;
    const vStat = violationByKey.get(devId) || (em ? violationByKey.get(em) : undefined) || { total: 0, high: 0 };
    const riskStatus: InstalledUserActivitySummary['riskStatus'] =
      vStat.high > 0 || vStat.total >= 3 ? 'flagged' : vStat.total > 0 ? 'warning' : 'clean';
    byDevice.set(devId, {
      userId: em || devId,
      deviceInstallId: devId,
      name: dir.userName || 'Installed Viewer',
      username: dir.username || '',
      email: em,
      deviceName: dir.deviceName || dir.platform || 'Unknown Device',
      platform: dir.platform || 'Desktop',
      source: dir.source || 'Installed PWA',
      installedAt: dir.installedAt || dir.lastActiveAt,
      lastActiveAt: dir.lastActiveAt,
      visitCount: dir.visitCount || 1,
      totalWatchMinutes: 0,
      totalDownloads: 0,
      violationCount: vStat.total,
      highSeverityCount: vStat.high,
      riskStatus,
      isSuspended: suspendedSet.has(devId) || (em !== '' && suspendedEmails.has(em)),
    });
  }

  return Array.from(byDevice.values()).sort(
    (a, b) => new Date(b.lastActiveAt || 0).getTime() - new Date(a.lastActiveAt || 0).getTime()
  );
}

// =====================================================================
// TELEGRAM CHANNEL SUBSCRIBER GATE CONFIG & VERIFIED MEMBERS DIRECTORY
// =====================================================================
export const INTERNAL_TG_GATE_CONFIG_HEADING = '__TG_GATE_CONFIG__';
export const INTERNAL_TG_VERIFIED_MEMBERS_HEADING = '__TG_VERIFIED_MEMBERS__';

export interface TelegramGateConfig {
  enabled: boolean;
  channelId: string;
  channelInviteUrl: string;
  botUsername: string;
  maxDevicesPerTelegramId: number;
  updatedAt?: string;
}

export interface TelegramVerifiedMember {
  telegramUserId: string;
  telegramUsername?: string;
  telegramName?: string;
  deviceInstallId: string;
  boundMobileDeviceId?: string | null;
  boundDesktopDeviceId?: string | null;
  email?: string;
  status: 'member' | 'administrator' | 'creator' | 'left' | 'kicked' | 'revoked';
  revoked?: boolean;
  verifiedAt: number;
  lastCheckedAt: number;
}

export const DEFAULT_TELEGRAM_GATE_CONFIG: TelegramGateConfig = {
  enabled: false,
  channelId: '@asiaflixprimeofficial',
  channelInviteUrl: 'https://t.me/asiaflixprimeofficial',
  botUsername: 'asiaflix_request_bot',
  maxDevicesPerTelegramId: 2,
};

export async function fetchTelegramGateConfig(): Promise<TelegramGateConfig> {
  const { value } = await readInternalJsonRow<Partial<TelegramGateConfig>>(INTERNAL_TG_GATE_CONFIG_HEADING);
  if (!value || typeof value !== 'object') return { ...DEFAULT_TELEGRAM_GATE_CONFIG };
  return {
    enabled: Boolean(value.enabled),
    channelId: String(value.channelId || DEFAULT_TELEGRAM_GATE_CONFIG.channelId).trim(),
    channelInviteUrl: String(value.channelInviteUrl || DEFAULT_TELEGRAM_GATE_CONFIG.channelInviteUrl).trim(),
    botUsername:
      String(value.botUsername || DEFAULT_TELEGRAM_GATE_CONFIG.botUsername)
        .replace(/^@+/, '')
        .trim() || DEFAULT_TELEGRAM_GATE_CONFIG.botUsername,
    maxDevicesPerTelegramId: 2,
    updatedAt: value.updatedAt,
  };
}

export async function saveTelegramGateConfig(cfg: Partial<TelegramGateConfig>): Promise<boolean> {
  const { rowId } = await readInternalJsonRow<Partial<TelegramGateConfig>>(INTERNAL_TG_GATE_CONFIG_HEADING);
  const next: TelegramGateConfig = {
    enabled: Boolean(cfg.enabled),
    channelId: String(cfg.channelId || DEFAULT_TELEGRAM_GATE_CONFIG.channelId).trim(),
    channelInviteUrl: String(cfg.channelInviteUrl || DEFAULT_TELEGRAM_GATE_CONFIG.channelInviteUrl).trim(),
    botUsername:
      String(cfg.botUsername || DEFAULT_TELEGRAM_GATE_CONFIG.botUsername)
        .replace(/^@+/, '')
        .trim() || DEFAULT_TELEGRAM_GATE_CONFIG.botUsername,
    maxDevicesPerTelegramId: 2,
    updatedAt: new Date().toISOString(),
  };
  return await writeInternalJsonRow(INTERNAL_TG_GATE_CONFIG_HEADING, next, rowId);
}

export async function fetchTelegramVerifiedMembers(): Promise<TelegramVerifiedMember[]> {
  const { value } = await readInternalJsonRow<Record<string, TelegramVerifiedMember>>(INTERNAL_TG_VERIFIED_MEMBERS_HEADING);
  if (!value || typeof value !== 'object') return [];
  return Object.values(value)
    .filter((m): m is TelegramVerifiedMember => Boolean(m && typeof m.telegramUserId === 'string'))
    .map((m) => ({
      ...m,
      boundMobileDeviceId:
        m.boundMobileDeviceId !== undefined
          ? m.boundMobileDeviceId
          : m.boundDesktopDeviceId === undefined && m.deviceInstallId
            ? m.deviceInstallId
            : null,
      boundDesktopDeviceId: m.boundDesktopDeviceId ?? null,
    }))
    .sort((a, b) => (b.verifiedAt || 0) - (a.verifiedAt || 0));
}

export async function updateTelegramVerifiedMember(
  telegramUserId: string,
  patch: {
    revoked?: boolean;
    unbindDevice?: boolean;
    resetDevices?: 'mobile' | 'desktop' | 'both';
    status?: TelegramVerifiedMember['status'];
  }
): Promise<boolean> {
  const cleanId = String(telegramUserId || '').trim();
  if (!cleanId) return false;
  const { rowId, value } = await readInternalJsonRow<Record<string, TelegramVerifiedMember>>(
    INTERNAL_TG_VERIFIED_MEMBERS_HEADING
  );
  const map: Record<string, TelegramVerifiedMember> = value && typeof value === 'object' ? { ...value } : {};
  const existing = map[cleanId];
  if (!existing) return false;

  const resetMode = patch.resetDevices || (patch.unbindDevice ? 'both' : undefined);
  let nextMobile = existing.boundMobileDeviceId !== undefined ? existing.boundMobileDeviceId : existing.deviceInstallId || null;
  let nextDesktop = existing.boundDesktopDeviceId ?? null;
  if (resetMode === 'mobile') nextMobile = null;
  else if (resetMode === 'desktop') nextDesktop = null;
  else if (resetMode === 'both') {
    nextMobile = null;
    nextDesktop = null;
  }

  const next: TelegramVerifiedMember = {
    ...existing,
    ...(typeof patch.revoked === 'boolean'
      ? { revoked: patch.revoked, status: patch.revoked ? 'revoked' : existing.status === 'revoked' ? 'member' : existing.status }
      : {}),
    ...(patch.status ? { status: patch.status } : {}),
    boundMobileDeviceId: nextMobile,
    boundDesktopDeviceId: nextDesktop,
    deviceInstallId: nextMobile || nextDesktop || '',
    lastCheckedAt: Date.now(),
  };
  map[cleanId] = next;
  return await writeInternalJsonRow(INTERNAL_TG_VERIFIED_MEMBERS_HEADING, map, rowId);
}


