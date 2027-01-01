import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import { buildStreamAuthHeaders } from '../utils/deviceIdentity';
import { TrailerLightboxModal } from './TrailerLightboxModal';
import { CaptureQuotaPanel } from './CaptureQuotaPanel';
import {
  ResolvedTrailer,
  NativeOkRuTrailerStream,
  hasManualTrailer,
  resolveSeriesTrailer,
  resolveOkRuTrailerNativeUrl,
} from '../services/trailerService';
import { DramaItem, EpisodeItem, AudioType, WatchlistStatus, SubtitleTrackItem, MusicVideoItem } from '../types/drama';
import {
  X,
  Play,
  Pause,
  Send,
  Star,
  CheckCircle2,
  Circle,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  Headphones,
  Clock,
  Calendar,
  Film,
  Check,
  Lightbulb,
  Maximize2,
  Minimize2,
  SkipBack,
  SkipForward,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  RotateCw,
  ArrowLeft,
  Gauge,
  Gem,
  Server,
  Maximize,
  Link2,
  Lock,
  Unlock,
  Camera,
  Repeat,
  Bookmark,
  Captions,
  Users,
  Moon,
  PictureInPicture2,
  Eye,
  EyeOff,
  Sliders,
  Trash2,
  Bell,
  Download,
  DownloadCloud,
  Search,
  GripHorizontal,
  HardDrive,
  Loader2,
  BookOpen,
  Tv,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  User,
  Music,
  Smartphone,
  ExternalLink,
  Mic,
  Flame,
  Copy,
  Palette,
  Cast,
  WifiOff,
} from 'lucide-react';
import {
  isAiringToday,
  isDramaReminded,
  toggleEpisodeReminder,
  getNextEpisodeDropDate,
  formatDropCountdown,
  EPISODE_REMINDERS_UPDATED_EVENT,
} from '../services/scheduleHelper';
import { getAgeRatingMeta, isUnder18User } from '../services/ageRatingHelper';
import {
  recordScreenTimeSeconds,
  getScreenTimeStatus,
  consumeMonthlyScreenTimePass,
  formatMinutesReadable,
  SCREEN_TIME_UPDATED_EVENT,
  ScreenTimeStatus,
} from '../services/screenTimeService';
import { createDramaSlug, getDramaWatchPath, isMovieContent } from '../services/urlHelper';
import {
  SubtitleVoiceEngine,
  AI_DUB_AUDIO_TRACKS,
  CORE_4_PERSONAS,
  STUDIO_15_PERSONAS,
  CHARACTER_PROFILES,
  VoicePersonaMode,
  cleanSpokenTextForDub,
  clearAutoSubtitlesOnOfficialUpload,
  generateAutoEpisodeSubtitles,
  getAutoSubtitles,
  applyAdVocalRemoverFilter,
  restoreAdVocalRemoverFilter,
  silenceVideoForFdTrack,
} from '../services/subtitleVoiceEngine';
import {
  VIDEO_EDITS_UPDATED_EVENT,
  VideoEditProfile,
  buildAppDeepLink,
  buildVideoEditCssFilter,
  buildVideoTransformStyle,
  getVideoEditForItem,
  isRunningInInstalledApp,
  openTelegramDeepLink,
  paintDelogoOverlay,
  useAppInstallEnabled,
  useDrmCaptureShield,
  detectVirtualEnvironment,
} from '../services/videoEditsService';
import { AdultsOnlyBadge } from './AdultsOnlyBadge';
import { canStartAudioContext, markAudioGestureUnlocked } from '../services/audioGestureGate';
import {
  AnimatedChannelLogo,
  AsiaFlixCinematicIntro,
  IntroAudioHandle,
  startAsiaFlixIntroAudio,
  useTransparentLogo,
} from './AnimatedChannelLogo';
import {
  recordWatchSeconds,
  recordEpisodeCompleted,
  getWatchTimestampForDrama,
  saveWatchTimestamp,
  formatTimeSeconds,
  getSceneBookmarks,
  saveSceneBookmark,
  deleteSceneBookmark,
  SceneBookmark,
  getHypeVotes,
  toggleHypeVote,
  HYPE_REACTIONS,
  HypeKey,
  getDanmakuCues,
  addDanmakuCue,
  DanmakuCue,
  parseSrtOrVttContent,
  convertToNaturalHinglish,
  normalizeSubtitleUrl,
  fetchSubtitleTextWithFallback,
  resolveUniversalVideoSource,
  resolveArchiveOrgDirectStream,
  resolveArchiveOrgMultiQualityStreams,
  resolveOkRuOrVkNativeStream,
  resolveTelegramVaultStream,
  getCachedArchiveOrgDirectStream,
  getCachedArchiveOrgMultiQualityStreams,
  getCachedOkRuOrVkNativeStream,
  getCachedTelegramVaultStream,
  getTelegramVaultMeta,
  UniversalResolvedVideo,
  ExtractedQualityStream,
  normalizeUniversalAssetUrl,
  sanitizeExternalAudioUrl,
  isExtractorAudioUrl,
  isExternalAudioFileUrl,
  buildRawAudioFallbackUrl,
  resolveExternalAudioStream,
  getCachedExternalAudioResolution,
  SubtitleCue,
  SUBTITLE_LANGUAGE_CATALOG,
  resolveSubtitleLangMeta,
  translateSubtitleCues,
  TIMESTAMPS_UPDATED_EVENT,
  WatchTimestampEntry,
  OFFLINE_VAULT_UPDATED_EVENT,
  OFFLINE_ACTIVE_PROGRESS_EVENT,
  OfflineVaultItem,
  OfflineDownloadProgressState,
  getOfflineDownloadsSync,
  getOfflineDownloads,
  getActiveOfflineTransfers,
  cancelOfflineTransfer,
  downloadEpisodeToOfflineVault,
  resolveOfflineCachedStream,
  makeOfflineVaultKey,
  ActorWikiProfile,
  CastMemberProfile,
  DirectorProfile,
  fetchActorWikiProfile,
  fetchExtendedActorProfile,
  batchFetchActorPortraits,
  DramaWikiDetails,
  fetchDramaWikiDetails,
  generateCastPortraitFallbackUrl,
  resolveSeriesCastAndDirector,
  AUTO_SKIP_INTRO_STORAGE_KEY,
  getAutoSkipIntroPref,
  setAutoSkipIntroPref,
  getPosterTitleStyleClass,
  trackStreamNetworkUsageMB,
  lockHindiAudioTrackOnly,
  DetectedAudioTrackInfo,
  mergeDetectedAudioTracks,
  getFollowedSeriesMap,
  isSeriesFollowed,
  toggleFollowSeries,
  markFollowedSeriesSeen,
  FOLLOWED_SERIES_UPDATED_EVENT,
  useLiveSeriesMeta,
  formatLiveRating,
  formatLiveRatingNumber,
  recordWatchActivityGamification,
  getOrInitLinkAddedTimestamp,
} from '../services/vipPlayerHelper';
import { VideoEngagementBar } from './VideoEngagementBar';
import { useAppTranslation } from '../services/i18nEngine';
import {
  AdConfig,
  DEFAULT_AD_CONFIG,
  getMidRollAdBreakThresholds,
  logPolicyViolationEvent,
  logUserInAppActivity,
  recordRealItemEvent,
  sanitizeHttpUrl,
  saveUserOttSyncToSupabase,
} from '../services/supabaseService';
import { AdBannerSlot } from './AdBannerSlot';
import { SmartImage } from './SmartImage';
import {
  buildImageFallbackCandidates,
  markImageUrlFailed,
  POSTER_MIRROR_UPDATED_EVENT,
} from '../services/imageVaultService';

const OFFICIAL_LOGO_URL = '/logo-watermark.png';

const sessionWatermarkAudioCache = new Map<string, string>();
const sessionWatermarkFetchMap = new Map<string, Promise<string | null>>();

async function prefetchSessionAudioWatermark(phrase: string): Promise<string | null> {
  const cleanPhrase = (phrase || 'AsiaFlix Prime').trim() || 'AsiaFlix Prime';
  const cachedUrl = sessionWatermarkAudioCache.get(cleanPhrase);
  if (cachedUrl) return cachedUrl;
  const inflight = sessionWatermarkFetchMap.get(cleanPhrase);
  if (inflight) return inflight;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;

  const reqPromise = fetch('/api/neural-tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: cleanPhrase,
      lang: 'en',
      gender: 'female',
      emotion: 'calm',
      rate: 0.96,
    }),
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.includes('audio')) return null;
      const blob = await res.blob();
      if (!blob || blob.size < 200) return null;
      const objUrl = URL.createObjectURL(blob);
      sessionWatermarkAudioCache.set(cleanPhrase, objUrl);
      return objUrl;
    })
    .catch(() => null)
    .finally(() => {
      sessionWatermarkFetchMap.delete(cleanPhrase);
    });

  sessionWatermarkFetchMap.set(cleanPhrase, reqPromise);
  return reqPromise;
}

function speakAudioWatermarkFallback(volume: number, phrase: string): void {
  const cleanPhrase = (phrase || 'AsiaFlix Prime').trim() || 'AsiaFlix Prime';
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const utter = new SpeechSynthesisUtterance(cleanPhrase);
    utter.lang = 'en-US';
    utter.volume = Math.min(1, Math.max(0.05, volume));
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore browser speechSynthesis restrictions
  }
}

interface CulturalGlossaryEntry {
  term: string;
  lang: 'K-Drama' | 'C-Drama' | 'J-Drama' | 'Anime';
  meaning: string;
  pattern: RegExp;
}

const RAW_CULTURAL_TERMS: Array<{ term: string; lang: 'K-Drama' | 'C-Drama' | 'J-Drama' | 'Anime'; meaning: string }> = [
  { term: 'Oppa', lang: 'K-Drama', meaning: 'Older brother or affectionate older male (used by women).' },
  { term: 'Hyung', lang: 'K-Drama', meaning: 'Older brother or trusted older male friend (used by men).' },
  { term: 'Unnie', lang: 'K-Drama', meaning: 'Older sister or close older female friend (used by women).' },
  { term: 'Noona', lang: 'K-Drama', meaning: 'Older sister or respected older woman (used by men).' },
  { term: 'Sunbae', lang: 'K-Drama', meaning: 'Senior colleague or upperclassman in school or work.' },
  { term: 'Hoobae', lang: 'K-Drama', meaning: 'Junior colleague or underclassman.' },
  { term: 'Chaebol', lang: 'K-Drama', meaning: 'Wealthy family-owned South Korean business conglomerate.' },
  { term: 'Ahjumma', lang: 'K-Drama', meaning: 'Respectful or casual term for a middle-aged woman.' },
  { term: 'Ahjussi', lang: 'K-Drama', meaning: 'Casual or respectful term for a middle-aged man.' },
  { term: 'Maknae', lang: 'K-Drama', meaning: 'The youngest member of a family, friend group, or team.' },
  { term: 'Soju', lang: 'K-Drama', meaning: 'Traditional clear Korean distilled spirit shared at meals.' },
  { term: 'Aegyo', lang: 'K-Drama', meaning: 'Playful, charming, or affectionate expression.' },
  { term: 'Daebak', lang: 'K-Drama', meaning: 'Expression of amazement meaning "incredible" or "jackpot."' },
  { term: 'Aigoo', lang: 'K-Drama', meaning: 'Exclamation used for sighing, shock, or sympathy ("oh my").' },
  { term: 'Chingu', lang: 'K-Drama', meaning: 'Close friend of the exact same birth year.' },
  { term: 'Saranghae', lang: 'K-Drama', meaning: 'Casual heartfelt way to say "I love you."' },
  { term: 'Gomawo', lang: 'K-Drama', meaning: 'Informal "thank you" between close friends or family.' },
  { term: 'Mianhae', lang: 'K-Drama', meaning: 'Informal apology meaning "I am sorry."' },
  { term: 'Jebal', lang: 'K-Drama', meaning: 'Earnest plea meaning "please" or "I beg you."' },
  { term: 'Yobo', lang: 'K-Drama', meaning: 'Affectionate term meaning "honey" or "darling" between spouses.' },
  { term: 'Appa', lang: 'K-Drama', meaning: 'Affectionate word for "Dad" or "Father."' },
  { term: 'Eomma', lang: 'K-Drama', meaning: 'Affectionate word for "Mom" or "Mother."' },
  { term: 'Harabeoji', lang: 'K-Drama', meaning: 'Respectful Korean word for Grandfather.' },
  { term: 'Halmeoni', lang: 'K-Drama', meaning: 'Respectful Korean word for Grandmother.' },
  { term: 'Dongsaeng', lang: 'K-Drama', meaning: 'Younger sibling or cherished younger friend.' },
  { term: 'Seonsaengnim', lang: 'K-Drama', meaning: 'Honorific title for a teacher, doctor, or master.' },
  { term: 'Sajangnim', lang: 'K-Drama', meaning: 'Honorific title for a company CEO, boss, or owner.' },
  { term: 'Samonim', lang: 'K-Drama', meaning: 'Formal respectful address for a married upper-class lady.' },
  { term: 'Gege', lang: 'C-Drama', meaning: 'Older brother or affectionate address for an older male.' },
  { term: 'Jiejie', lang: 'C-Drama', meaning: 'Older sister or respectful affectionate term for an older woman.' },
  { term: 'Didi', lang: 'C-Drama', meaning: 'Younger brother or younger male confidant.' },
  { term: 'Meimei', lang: 'C-Drama', meaning: 'Younger sister or younger female friend.' },
  { term: 'Shifu', lang: 'C-Drama', meaning: 'Revered martial arts master or mentor.' },
  { term: 'Shixiong', lang: 'C-Drama', meaning: 'Senior male martial brother under the same sect master.' },
  { term: 'Shijie', lang: 'C-Drama', meaning: 'Senior female martial sister under the same sect master.' },
  { term: 'Gongzi', lang: 'C-Drama', meaning: 'Polite historical title for a noble young gentleman.' },
  { term: 'Wuxia', lang: 'C-Drama', meaning: 'Chivalric martial-arts heroes and historical adventure genre.' },
  { term: 'Xianxia', lang: 'C-Drama', meaning: 'Mythological fantasy realm of immortals and cultivation.' },
  { term: 'Jianghu', lang: 'C-Drama', meaning: 'The underground martial-arts world of wandering heroes.' },
  { term: 'Bixia', lang: 'C-Drama', meaning: 'Imperial title meaning "Your Majesty" addressed to the Emperor.' },
  { term: 'Senpai', lang: 'J-Drama', meaning: 'Senior mentor or upperclassman at school or workplace.' },
  { term: 'Kohai', lang: 'J-Drama', meaning: 'Junior student or newer colleague mentored by a senior.' },
  { term: 'Sensei', lang: 'J-Drama', meaning: 'Respectful honorific for a teacher, doctor, or specialist.' },
  { term: 'Oniisan', lang: 'J-Drama', meaning: 'Polite word for older brother.' },
  { term: 'Oneesan', lang: 'J-Drama', meaning: 'Polite word for older sister.' },
  { term: 'Senpai', lang: 'Anime', meaning: 'Upperclassman, senior mentor, or admired veteran in school or guild.' },
  { term: 'Sensei', lang: 'Anime', meaning: 'Respected teacher, martial master, or doctor.' },
  { term: 'Nakama', lang: 'Anime', meaning: 'Deeply bonded comrades or crewmates who fight together like family.' },
  { term: 'Shonen', lang: 'Anime', meaning: 'High-energy action/adventure anime aimed at young fans.' },
  { term: 'Isekai', lang: 'Anime', meaning: 'Fantasy genre where a hero is transported or reincarnated into another world.' },
  { term: 'Onii-chan', lang: 'Anime', meaning: 'Affectionate or playful way to call an older brother.' },
  { term: 'Kawaii', lang: 'Anime', meaning: 'Japanese expression meaning cute, adorable, or charming.' },
  { term: 'Nani', lang: 'Anime', meaning: 'Shocked or surprised exclamation meaning "What?!"' },
];

const CULTURAL_PHRASE_GLOSSARY: CulturalGlossaryEntry[] = RAW_CULTURAL_TERMS.map((item) => ({
  ...item,
  pattern: new RegExp(`\\b${item.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
}));

function findCulturalPhraseMatch(
  text: string | undefined,
  seenTerms: Set<string>
): { term: string; lang: 'K-Drama' | 'C-Drama' | 'J-Drama' | 'Anime'; meaning: string } | null {
  if (!text) return null;
  for (const entry of CULTURAL_PHRASE_GLOSSARY) {
    if (seenTerms.has(entry.term)) continue;
    if (entry.pattern.test(text)) {
      return { term: entry.term, lang: entry.lang, meaning: entry.meaning };
    }
  }
  return null;
}

function sanitizeStreamUiText(message?: string | null): string {
  const raw = (message || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\b(?:https?:\/\/)?(?:www\.)?(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|mycdn\.me|okcdn\.ru|playdrive\.vip|voe\.sx|voe\.to|voe-unblock\.[a-z]+)\S*/gi, 'Prime Server')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildSmoothSvgCurve(pts: Array<{ x: number; y: number }>): { linePath: string; areaPath: string } {
  if (pts.length === 0) return { linePath: '', areaPath: '' };
  if (pts.length === 1) {
    const p = pts[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} 64 L ${p.x} ${p.y} L ${p.x} 64 Z`,
    };
  }
  let line = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(2);
    line += ` C ${cx} ${p0.y.toFixed(2)}, ${cx} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  const area = `${line} L ${last.x.toFixed(2)} 64 L ${pts[0].x.toFixed(2)} 64 Z`;
  return { linePath: line, areaPath: area };
}

export type VideoFilterCategory =
  | 'Natural'
  | 'Cool'
  | 'Warm'
  | 'Light'
  | 'Dark'
  | 'Mono / B&W'
  | 'Cinematic'
  | 'Film';

export const VIDEO_FILTER_CATEGORIES: Array<'All' | VideoFilterCategory> = [
  'All',
  'Natural',
  'Cool',
  'Warm',
  'Light',
  'Dark',
  'Mono / B&W',
  'Cinematic',
  'Film',
];

export interface VideoColorFilterPreset {
  id: string;
  label: string;
  category: VideoFilterCategory;
  swatch: string;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  hueRotate: number;
  grayscale: number;
  tintColor?: string;
  tintOpacity?: number;
  filter: string;
}

export function buildScaledVideoFilterCss(
  preset: VideoColorFilterPreset,
  intensityPct: number
): string {
  const t = Math.min(1, Math.max(0, Number(intensityPct) / 100));
  if (preset.id === 'normal' || t <= 0.01) return 'none';
  const lerp1 = (target: number) => 1 + (target - 1) * t;
  const lerp0 = (target: number) => target * t;
  const parts: string[] = [];
  const br = lerp1(preset.brightness);
  const ct = lerp1(preset.contrast);
  const sat = lerp1(preset.saturate);
  const sep = lerp0(preset.sepia);
  const hue = lerp0(preset.hueRotate);
  const gs = lerp0(preset.grayscale);
  if (Math.abs(br - 1) > 0.005) parts.push(`brightness(${br.toFixed(3)})`);
  if (Math.abs(ct - 1) > 0.005) parts.push(`contrast(${ct.toFixed(3)})`);
  if (Math.abs(sat - 1) > 0.005) parts.push(`saturate(${sat.toFixed(3)})`);
  if (sep > 0.005) parts.push(`sepia(${sep.toFixed(3)})`);
  if (Math.abs(hue) > 0.2) parts.push(`hue-rotate(${hue.toFixed(1)}deg)`);
  if (gs > 0.005) parts.push(`grayscale(${gs.toFixed(3)})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

const makeLut = (
  id: string,
  label: string,
  category: VideoFilterCategory,
  swatch: string,
  opts: Partial<Omit<VideoColorFilterPreset, 'id' | 'label' | 'category' | 'swatch' | 'filter'>>
): VideoColorFilterPreset => {
  const preset: VideoColorFilterPreset = {
    id,
    label,
    category,
    swatch,
    brightness: opts.brightness ?? 1,
    contrast: opts.contrast ?? 1,
    saturate: opts.saturate ?? 1,
    sepia: opts.sepia ?? 0,
    hueRotate: opts.hueRotate ?? 0,
    grayscale: opts.grayscale ?? 0,
    tintColor: opts.tintColor,
    tintOpacity: opts.tintOpacity ?? 0,
    filter: 'none',
  };
  preset.filter = buildScaledVideoFilterCss(preset, 100);
  return preset;
};

export const VIDEO_COLOR_FILTERS: VideoColorFilterPreset[] = [
  // Natural (3)
  makeLut('normal', 'Original', 'Natural', '#9ca3af', {}),
  makeLut('true_hd', 'True HD', 'Natural', '#34d399', {
    contrast: 1.09,
    saturate: 1.1,
    brightness: 1.02,
  }),
  makeLut('pure_skin', 'Pure Skin', 'Natural', '#fda4af', {
    brightness: 1.04,
    contrast: 0.98,
    saturate: 1.08,
    sepia: 0.06,
    tintColor: '#ffedd5',
    tintOpacity: 0.06,
  }),

  // Cool (3)
  makeLut('arctic_teal', 'Arctic Teal', 'Cool', '#22d3ee', {
    contrast: 1.12,
    saturate: 1.06,
    hueRotate: -8,
    tintColor: '#0ea5e9',
    tintOpacity: 0.08,
  }),
  makeLut('seoul_rain', 'Seoul Rain', 'Cool', '#60a5fa', {
    brightness: 0.97,
    contrast: 1.1,
    saturate: 0.92,
    tintColor: '#3b82f6',
    tintOpacity: 0.1,
  }),
  makeLut('ice_mint', 'Ice Mint', 'Cool', '#2dd4bf', {
    brightness: 1.03,
    contrast: 1.06,
    saturate: 1.08,
    hueRotate: -5,
    tintColor: '#14b8a6',
    tintOpacity: 0.07,
  }),

  // Warm (3)
  makeLut('golden_sunset', 'Golden Sunset', 'Warm', '#f59e0b', {
    brightness: 1.04,
    contrast: 1.07,
    saturate: 1.24,
    sepia: 0.18,
    tintColor: '#f59e0b',
    tintOpacity: 0.1,
  }),
  makeLut('honey_amber', 'Honey Amber', 'Warm', '#d97706', {
    brightness: 1.01,
    contrast: 1.1,
    saturate: 1.18,
    sepia: 0.24,
    tintColor: '#d97706',
    tintOpacity: 0.09,
  }),
  makeLut('rose_warmth', 'Rose Warmth', 'Warm', '#fb7185', {
    brightness: 1.04,
    contrast: 1.05,
    saturate: 1.18,
    sepia: 0.1,
    hueRotate: -5,
    tintColor: '#f43f5e',
    tintOpacity: 0.08,
  }),

  // Light (3)
  makeLut('daylight_glow', 'Daylight Glow', 'Light', '#fef08a', {
    brightness: 1.12,
    contrast: 0.98,
    saturate: 1.1,
    tintColor: '#fef3c7',
    tintOpacity: 0.07,
  }),
  makeLut('pastel_spring', 'Pastel Spring', 'Light', '#f9a8d4', {
    brightness: 1.09,
    contrast: 0.93,
    saturate: 1.12,
    tintColor: '#fbcfe8',
    tintOpacity: 0.09,
  }),
  makeLut('airy_cream', 'Airy Cream', 'Light', '#fde68a', {
    brightness: 1.08,
    contrast: 0.95,
    saturate: 1.04,
    sepia: 0.09,
    tintColor: '#fef9c3',
    tintOpacity: 0.06,
  }),

  // Dark (3)
  makeLut('midnight_noir', 'Midnight', 'Dark', '#1d4ed8', {
    brightness: 0.89,
    contrast: 1.22,
    saturate: 1.08,
    tintColor: '#1e3a8a',
    tintOpacity: 0.11,
  }),
  makeLut('deep_shadow', 'Deep Shadow', 'Dark', '#334155', {
    brightness: 0.91,
    contrast: 1.26,
    saturate: 0.96,
    tintColor: '#0f172a',
    tintOpacity: 0.1,
  }),
  makeLut('velvet_night', 'Velvet Night', 'Dark', '#7e22ce', {
    brightness: 0.92,
    contrast: 1.2,
    saturate: 1.14,
    tintColor: '#581c87',
    tintOpacity: 0.1,
  }),

  // Mono / B&W (3)
  makeLut('classic_bw', 'Classic B&W', 'Mono / B&W', '#e5e7eb', {
    grayscale: 1,
    contrast: 1.18,
    brightness: 1.02,
  }),
  makeLut('noir_contrast', 'Noir Contrast', 'Mono / B&W', '#52525b', {
    grayscale: 1,
    contrast: 1.36,
    brightness: 0.94,
  }),
  makeLut('silver_matte', 'Silver Matte', 'Mono / B&W', '#cbd5e1', {
    grayscale: 0.82,
    contrast: 1.04,
    brightness: 1.05,
  }),

  // Cinematic (3)
  makeLut('blockbuster', 'Teal & Orange', 'Cinematic', '#0ea5e9', {
    contrast: 1.18,
    saturate: 1.22,
    brightness: 0.97,
    hueRotate: -6,
    tintColor: '#ea580c',
    tintOpacity: 0.08,
  }),
  makeLut('k_drama_dream', 'K-Drama Dream', 'Cinematic', '#f43f5e', {
    brightness: 1.05,
    contrast: 1.08,
    saturate: 1.18,
    sepia: 0.08,
    tintColor: '#fb7185',
    tintOpacity: 0.08,
  }),
  makeLut('hdr_cinema', 'HDR Cinema', 'Cinematic', '#ec4899', {
    contrast: 1.24,
    saturate: 1.28,
    brightness: 1.02,
    tintColor: '#be185d',
    tintOpacity: 0.05,
  }),

  // Film (3)
  makeLut('kodak_90s', 'Kodak 90s', 'Film', '#b45309', {
    contrast: 1.08,
    saturate: 0.96,
    sepia: 0.28,
    brightness: 0.98,
    tintColor: '#d97706',
    tintOpacity: 0.1,
  }),
  makeLut('fuji_vintage', 'Fuji Vintage', 'Film', '#10b981', {
    contrast: 1.06,
    saturate: 1.06,
    sepia: 0.14,
    hueRotate: 4,
    tintColor: '#059669',
    tintOpacity: 0.08,
  }),
  makeLut('faded_35mm', 'Faded 35mm', 'Film', '#71717a', {
    contrast: 0.91,
    brightness: 1.05,
    saturate: 0.88,
    sepia: 0.16,
    tintColor: '#78716c',
    tintOpacity: 0.08,
  }),
];

interface DramaDetailModalProps {
  drama: DramaItem | null;
  allDramas?: DramaItem[];
  onSelectDrama?: (drama: DramaItem) => void;
  initialEpisode?: number | null;
  initialTimestamp?: number | null;
  initialPartyRoom?: string | null;
  initialTrack?: AudioType | null;
  isMiniPlayer?: boolean;
  onToggleMiniPlayer?: () => void;
  onActiveEpisodeChange?: (epNum: number | null) => void;
  onClose: () => void;
  onToggleWatchlist: (drama: DramaItem, status?: WatchlistStatus) => void;
  isWatchlisted: boolean;
  watchlistStatus?: WatchlistStatus;
  watchedEpisodes: (number | string)[];
  onToggleEpisodeWatched: (dramaId: string, episodeNum: number | string) => void;
  onMoveToFront?: (dramaId: string) => void;
  isAdminAuthenticated?: boolean;
  isOwnerRole?: boolean;
  isTopOne?: boolean;
  onSubscribeDubAlert?: (dramaTitle: string, audio: string) => void;
  customLogoUrl?: string;
  onReportIssue?: () => void;
  vipProfileDefaults?: {
    preferredSubLang?: string;
    autoPlayNext?: boolean;
    dataSaverDefault?: boolean;
    autoSkipIntro?: boolean;
  };
  onToggleDataSaver?: (enabled: boolean) => void;
  onPlayMusicVideo?: (mv: MusicVideoItem) => void;
  isInstalledApp?: boolean;
  onRequestInstallApp?: () => void;
  canBypassCaptureProtection?: boolean;
  isUnder18?: boolean;
  vipProfileId?: string | null;
  vipDob?: string | null;
  adConfig?: AdConfig;
  userEmail?: string | null;
  onOpenOfflineVault?: () => void;
}

export interface VideoMirrorOption {
  label: string;
  url: string;
}

export interface VastTrackingEvents {
  impression: string[];
  start: string[];
  firstQuartile: string[];
  midpoint: string[];
  thirdQuartile: string[];
  complete: string[];
  clickTracking: string[];
}

interface ResolvedVideoAdCreative {
  videoUrl: string;
  isHls: boolean;
  clickThroughUrl: string;
  durationSec: number;
  trackingEvents?: VastTrackingEvents;
}

function fireVastTrackingBeacons(urls?: string[]): void {
  if (!Array.isArray(urls) || urls.length === 0 || typeof window === 'undefined') return;
  for (const rawUrl of urls) {
    const clean = (rawUrl || '').trim();
    if (!/^https?:\/\//i.test(clean)) continue;
    try {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = clean;
    } catch {
      // ignore beacon failures
    }
  }
}

function parseVastTimeToSeconds(raw?: string | null): number {
  if (!raw) return 15;
  const trimmed = raw.trim();
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return Math.max(5, Math.min(60, Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])));
  }
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) return Math.max(5, Math.min(60, Math.round(num)));
  return 15;
}

function normalizeVastUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withProto = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  return /^https?:\/\//i.test(withProto) ? withProto : '';
}

function isPlayableVastMedia(url: string, type: string): boolean {
  if (/javascript|ecmascript|flash|shockwave|vpaid/i.test(type)) return false;
  if (/\.(js|mjs|swf|flv)(\?|$)/i.test(url)) return false;
  return true;
}

async function fetchVastXmlWithProxy(tagUrl: string): Promise<string | null> {
  const normalized = normalizeVastUrl(tagUrl);
  if (!normalized) return null;
  const cbVal = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const directUrl = `${normalized}${normalized.includes('?') ? '&' : '?'}cb=${encodeURIComponent(cbVal)}`;
  const proxyUrl = `/api/vast-proxy?url=${encodeURIComponent(directUrl)}`;
  const attempts: Array<{ endpoint: string; init: RequestInit }> = [
    {
      endpoint: directUrl,
      init: {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      },
    },
    {
      endpoint: proxyUrl,
      init: {
        method: 'GET',
        cache: 'no-store',
      },
    },
  ];
  for (const attempt of attempts) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(attempt.endpoint, { ...attempt.init, signal: controller.signal });
      window.clearTimeout(timeoutId);
      if (res.ok) {
        const text = await res.text();
        if (text && /<(?:MediaFile|VASTAdTagURI)\b/i.test(text)) return text;
      }
    } catch {
      window.clearTimeout(timeoutId);
    }
  }
  return null;
}

function splitVastTagUrls(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,\s]+/)
        .map((u) => normalizeVastUrl(u))
        .filter(Boolean)
    )
  ).slice(0, 5);
}

interface VastMediaCandidate {
  url: string;
  type: string;
  width: number;
  height: number;
}

function pickBestVastMediaFile(candidates: VastMediaCandidate[]): VastMediaCandidate | undefined {
  if (candidates.length === 0) return undefined;
  const formatRank = (m: VastMediaCandidate): number => {
    if (/mp4|webm|video\/mp4|video\/webm/i.test(m.type) || /\.(mp4|webm)(\?|$)/i.test(m.url)) return 0;
    if (/mpegurl|m3u8/i.test(m.type) || /\.m3u8(\?|$)/i.test(m.url)) return 1;
    if (m.type.startsWith('video/') || /\.(mov|m4v|ogv)(\?|$)/i.test(m.url)) return 2;
    return 3;
  };
  const orientationRank = (m: VastMediaCandidate): number => {
    if (m.width > 0 && m.height > 0) {
      return m.width > m.height ? 0 : 2;
    }
    return 1;
  };
  const sorted = [...candidates].sort((a, b) => {
    const oA = orientationRank(a);
    const oB = orientationRank(b);
    if (oA !== oB) return oA - oB;
    if (oA === 0 && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0) {
      const diffA = Math.abs(a.width / a.height - 16 / 9);
      const diffB = Math.abs(b.width / b.height - 16 / 9);
      if (Math.abs(diffA - diffB) > 0.08) return diffA - diffB;
    }
    const fA = formatRank(a);
    const fB = formatRank(b);
    if (fA !== fB) return fA - fB;
    return b.width * b.height - a.width * a.height;
  });
  return sorted[0];
}

async function resolveVideoMidRollCreative(
  adConfig: AdConfig | undefined,
  breakIdx: number
): Promise<ResolvedVideoAdCreative | null> {
  if (!adConfig || !adConfig.enabled || adConfig.showVideoAds === false) return null;
  const fallbackClickUrl = normalizeVastUrl(adConfig.videoAdClickUrl);
  const vastUrls = splitVastTagUrls(adConfig.vastTagUrl);

  if (vastUrls.length > 0 && typeof DOMParser !== 'undefined') {
    for (const startVastUrl of vastUrls) {
      try {
        const trackingEvents: VastTrackingEvents = {
          impression: [],
          start: [],
          firstQuartile: [],
          midpoint: [],
          thirdQuartile: [],
          complete: [],
          clickTracking: [],
        };
        let currentUrl = startVastUrl;
        const visited = new Set<string>();

        for (let hop = 0; hop < 5; hop++) {
          if (!currentUrl || visited.has(currentUrl)) break;
          visited.add(currentUrl);

          const xmlText = await fetchVastXmlWithProxy(currentUrl);
          if (!xmlText) break;

          const doc = new DOMParser().parseFromString(xmlText, 'text/xml');

          for (const impEl of Array.from(doc.querySelectorAll('Impression'))) {
            const impUrl = normalizeVastUrl(impEl.textContent);
            if (impUrl && !trackingEvents.impression.includes(impUrl)) {
              trackingEvents.impression.push(impUrl);
            }
          }

          for (const trkEl of Array.from(doc.querySelectorAll('Tracking'))) {
            const evt = (trkEl.getAttribute('event') || '').trim();
            const trkUrl = normalizeVastUrl(trkEl.textContent);
            if (!trkUrl) continue;
            if (evt === 'start' && !trackingEvents.start.includes(trkUrl)) {
              trackingEvents.start.push(trkUrl);
            } else if (evt === 'firstQuartile' && !trackingEvents.firstQuartile.includes(trkUrl)) {
              trackingEvents.firstQuartile.push(trkUrl);
            } else if (evt === 'midpoint' && !trackingEvents.midpoint.includes(trkUrl)) {
              trackingEvents.midpoint.push(trkUrl);
            } else if (evt === 'thirdQuartile' && !trackingEvents.thirdQuartile.includes(trkUrl)) {
              trackingEvents.thirdQuartile.push(trkUrl);
            } else if (evt === 'complete' && !trackingEvents.complete.includes(trkUrl)) {
              trackingEvents.complete.push(trkUrl);
            }
          }

          for (const clkEl of Array.from(doc.querySelectorAll('VideoClicks > ClickTracking, ClickTracking'))) {
            const clkUrl = normalizeVastUrl(clkEl.textContent);
            if (clkUrl && !trackingEvents.clickTracking.includes(clkUrl)) {
              trackingEvents.clickTracking.push(clkUrl);
            }
          }

          const mediaFiles: VastMediaCandidate[] = Array.from(doc.querySelectorAll('MediaFile'))
            .map((el) => ({
              url: normalizeVastUrl(el.textContent),
              type: (el.getAttribute('type') || '').toLowerCase(),
              width: Number(el.getAttribute('width') || 0),
              height: Number(el.getAttribute('height') || 0),
            }))
            .filter((m) => m.url && isPlayableVastMedia(m.url, m.type));

          const preferredMedia = pickBestVastMediaFile(mediaFiles);

          if (preferredMedia) {
            const clickThrough =
              normalizeVastUrl(doc.querySelector('VideoClicks > ClickThrough, ClickThrough')?.textContent) ||
              fallbackClickUrl;
            const durationText = doc.querySelector('Linear > Duration, Duration')?.textContent;
            return {
              videoUrl: preferredMedia.url,
              isHls: /\.m3u8(\?|$)/i.test(preferredMedia.url) || /mpegurl/i.test(preferredMedia.type),
              clickThroughUrl: clickThrough,
              durationSec: parseVastTimeToSeconds(durationText),
              trackingEvents,
            };
          }

          const wrapperUri = normalizeVastUrl(
            doc.querySelector('Wrapper > VASTAdTagURI, VASTAdTagURI')?.textContent
          );
          if (wrapperUri) {
            currentUrl = wrapperUri;
            continue;
          }
          break;
        }
      } catch {
        // Continue waterfall to next VAST tag
      }
    }
  }

  const directUrls = Array.isArray(adConfig.videoAdUrls)
    ? adConfig.videoAdUrls.map((u) => normalizeVastUrl(u)).filter(Boolean)
    : [];
  if (directUrls.length > 0) {
    const chosenUrl = directUrls[Math.abs(breakIdx) % directUrls.length];
    return {
      videoUrl: chosenUrl,
      isHls: /\.m3u8(\?|$)/i.test(chosenUrl),
      clickThroughUrl: fallbackClickUrl,
      durationSec: 15,
    };
  }

  return null;
}

export type ResolvedVideoSource = UniversalResolvedVideo;

export function resolveVideoPlayerSource(rawUrl: string, mirrorIndex = 0): ResolvedVideoSource {
  return resolveUniversalVideoSource(rawUrl, mirrorIndex);
}

interface SmartHeroPosterVisuals {
  objectPosition: string;
  accentRgb: string;
}

const DEFAULT_SMART_HERO_VISUALS: SmartHeroPosterVisuals = {
  objectPosition: '50% 18%',
  accentRgb: '229, 9, 20',
};

const smartHeroVisualsCache = new Map<string, SmartHeroPosterVisuals>();

function buildCorsSafePosterAnalysisUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (/wsrv\.nl/i.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=320&output=webp&n=-1`;
  }
  return trimmed;
}

function useSmartHeroPosterVisuals(imageSrc?: string, dramaId?: string): SmartHeroPosterVisuals {
  const cacheKey = `${dramaId || 'global'}::${imageSrc || ''}`;
  const [visuals, setVisuals] = useState<SmartHeroPosterVisuals>(() => {
    if (imageSrc && smartHeroVisualsCache.has(cacheKey)) {
      return smartHeroVisualsCache.get(cacheKey)!;
    }
    if (dramaId) {
      for (const [k, val] of smartHeroVisualsCache.entries()) {
        if (k.startsWith(`${dramaId}::`)) return val;
      }
    }
    return DEFAULT_SMART_HERO_VISUALS;
  });

  useEffect(() => {
    if (!imageSrc) {
      setVisuals(DEFAULT_SMART_HERO_VISUALS);
      return;
    }
    const existing = smartHeroVisualsCache.get(cacheKey);
    if (existing) {
      setVisuals(existing);
      return;
    }
    const corsUrl = buildCorsSafePosterAnalysisUrl(imageSrc);
    if (!corsUrl || typeof window === 'undefined' || typeof document === 'undefined') return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = async () => {
      if (cancelled) return;
      const iw = img.naturalWidth || img.width || 0;
      const ih = img.naturalHeight || img.height || 0;
      if (!iw || !ih) return;

      let posX = 50;
      let posY = 18;
      let faceDetected = false;

      // Tier 1: Native Browser FaceDetector API when available
      try {
        const FaceDetectorCtor = (
          window as unknown as {
            FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
              detect: (source: HTMLImageElement) => Promise<
                Array<{ boundingBox: { x: number; y: number; width: number; height: number } }>
              >;
            };
          }
        ).FaceDetector;
        if (FaceDetectorCtor) {
          const detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 3 });
          const faces = await detector.detect(img);
          if (!cancelled && Array.isArray(faces) && faces.length > 0) {
            const best = faces.reduce((acc, cur) =>
              cur.boundingBox.width * cur.boundingBox.height > acc.boundingBox.width * acc.boundingBox.height
                ? cur
                : acc
            );
            const rawX = ((best.boundingBox.x + best.boundingBox.width * 0.5) / iw) * 100;
            const rawY = ((best.boundingBox.y + best.boundingBox.height * 0.36) / ih) * 100;
            posX = Math.round(Math.min(75, Math.max(25, rawX)));
            posY = Math.round(Math.min(35, Math.max(8, rawY)));
            faceDetected = true;
          }
        }
      } catch {
        // Fallback smoothly to canvas cluster scan
      }

      // Tier 2: Offscreen 64x96 Canvas Upper-65% Skin-Tone/Contrast Cluster Scan + Accent RGB Extraction
      let accentRgb = '229, 9, 20';
      try {
        const cw = 64;
        const ch = 96;
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, cw, ch);
          const pixels = ctx.getImageData(0, 0, cw, ch).data;

          let skinWeightSum = 0;
          let skinXSum = 0;
          let skinYSum = 0;
          const maxSkinY = Math.floor(ch * 0.65);

          const buckets = new Map<string, { score: number; rSum: number; gSum: number; bSum: number; count: number }>();

          for (let y = 0; y < ch; y++) {
            for (let x = 0; x < cw; x++) {
              const i = (y * cw + x) * 4;
              const r = pixels[i];
              const g = pixels[i + 1];
              const b = pixels[i + 2];
              const maxC = Math.max(r, g, b);
              const minC = Math.min(r, g, b);
              const diff = maxC - minC;

              if (y < maxSkinY && r > 65 && g > 40 && b > 24 && r > g && r > b && diff > 15 && Math.abs(r - g) > 9) {
                let contrastBoost = 1;
                if (x + 1 < cw) {
                  const ni = (y * cw + (x + 1)) * 4;
                  const lumDelta = Math.abs((r + g + b) - (pixels[ni] + pixels[ni + 1] + pixels[ni + 2])) / 3;
                  contrastBoost += Math.min(2.5, lumDelta / 22);
                }
                const w = (1 + (diff / 90)) * contrastBoost;
                skinWeightSum += w;
                skinXSum += (x / cw) * 100 * w;
                skinYSum += (y / ch) * 100 * w;
              }

              if (diff > 28 && maxC > 48 && minC < 220) {
                const qr = Math.round(r / 32) * 32;
                const qg = Math.round(g / 32) * 32;
                const qb = Math.round(b / 32) * 32;
                const bKey = `${qr},${qg},${qb}`;
                const satWeight = diff / 255;
                const cur = buckets.get(bKey) || { score: 0, rSum: 0, gSum: 0, bSum: 0, count: 0 };
                cur.score += satWeight;
                cur.rSum += r;
                cur.gSum += g;
                cur.bSum += b;
                cur.count += 1;
                buckets.set(bKey, cur);
              }
            }
          }

          if (!faceDetected && skinWeightSum >= 12) {
            const rawX = skinXSum / skinWeightSum;
            const rawY = skinYSum / skinWeightSum;
            posX = Math.round(Math.min(75, Math.max(25, rawX)));
            posY = Math.round(Math.min(35, Math.max(8, rawY)));
          }

          let bestBucket: { score: number; rSum: number; gSum: number; bSum: number; count: number } | null = null;
          for (const bucket of buckets.values()) {
            if (!bestBucket || bucket.score > bestBucket.score) {
              bestBucket = bucket;
            }
          }
          if (bestBucket && bestBucket.count > 0) {
            accentRgb = `${Math.round(bestBucket.rSum / bestBucket.count)}, ${Math.round(
              bestBucket.gSum / bestBucket.count
            )}, ${Math.round(bestBucket.bSum / bestBucket.count)}`;
          }
        }
      } catch {
        // Ignore CORS-tainted canvas fallback cleanly
      }

      if (!cancelled) {
        const computed: SmartHeroPosterVisuals = {
          objectPosition: `${posX}% ${posY}%`,
          accentRgb,
        };
        smartHeroVisualsCache.set(cacheKey, computed);
        setVisuals(computed);
      }
    };

    img.src = corsUrl;
    return () => {
      cancelled = true;
    };
  }, [cacheKey, imageSrc]);

  return visuals;
}

function isAudioOnlyFileUrl(url?: string): boolean {
  return Boolean(url && /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(\?|#|$)/i.test(url.trim()));
}

function isRealVideoStreamUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  return /^(?:https?|afp_vault):\/\//i.test(trimmed) && !isAudioOnlyFileUrl(trimmed);
}

function isHostPlayDriveOrEmbedOnly(url?: string): boolean {
  if (!url || !url.trim()) return false;
  const trimmed = url.trim();
  const partnerEmbedRegex =
    /playdrive|voe\.sx|streamtape|dood|filemoon|mixdrop|upstream|vidhide|strmup|filelions|streamwish|earnvids|vidguard|rpmshare|luluvdo|hglink|abyss|short\.ink|terabox|filenext|openfile|pixeldrain|drive\.google\.com|vk\.com|dailymotion|youtube|youtu\.be|\/e\/|\/embed\/|\/iframe\/|\/v\//i;
  if (partnerEmbedRegex.test(trimmed)) return true;
  try {
    const resolved = resolveUniversalVideoSource(trimmed);
    if (resolved.type === 'iframe' || resolved.isExternalEmbed === true) {
      return true;
    }
  } catch {
    // fallback safely to regex result
  }
  return false;
}

function openMobileSafeAdUrl(url?: string | null): boolean {
  const safe = sanitizeHttpUrl(url || '');
  if (!safe || typeof window === 'undefined') return false;
  try {
    const nativeBridge = (window as unknown as {
      AsiaFlixNative?: { openExternalBrowser?: (u: string) => void; openExternalApp?: (u: string) => void };
    }).AsiaFlixNative;
    if (typeof nativeBridge?.openExternalBrowser === 'function') {
      nativeBridge.openExternalBrowser(safe);
      return true;
    }
    if (typeof nativeBridge?.openExternalApp === 'function') {
      nativeBridge.openExternalApp(safe);
      return true;
    }
  } catch {}
  try {
    const w = window.open(safe, '_blank', 'noopener,noreferrer');
    if (w) return true;
  } catch {}
  try {
    const a = document.createElement('a');
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {}
  return false;
}

function renderCircularDownloadRing(pct: number, size = 16) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const r = (size - 3) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="2.2"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="#fbbf24"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

function sanitizeMediaOrVaultUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^afp_vault:\/\/[A-Za-z0-9_.-]+$/i.test(trimmed)) return trimmed;
  return sanitizeHttpUrl(trimmed);
}

function canShowOfflineSaveButton(url?: string, _isFanDub = false): boolean {
  if (!url || !url.trim()) return false;
  const trimmed = url.trim();
  if (/<\s*iframe\b/i.test(trimmed)) return false;
  if (trimmed.startsWith('afp_vault://')) {
    return trimmed.startsWith('afp_vault://ok.');
  }

  // Proxy endpoints: ONLY allow when pointing strictly to an OK.ru source
  if (/^\/api\/okru-(?:stream|proxy)\b/i.test(trimmed) || /^https?:\/\/[^/]+\/api\/okru-(?:stream|proxy)\b/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed, 'https://asiaflix.local');
      const targetUrl = parsed.searchParams.get('url') || parsed.searchParams.get('src') || '';
      const hasNonOkTarget = Boolean(parsed.searchParams.get('tg_file_id') || parsed.searchParams.get('vcode'));
      if (hasNonOkTarget && !targetUrl) return false;
      if (targetUrl) {
        if (/\/(?:embed|videoembed)\//i.test(targetUrl)) return false;
        return /(?:^|\.)(?:ok\.ru|odnoklassniki\.ru|okcdn\.ru)$/i.test(new URL(targetUrl).hostname);
      }
      return /\/api\/okru-(?:stream|proxy)\b/i.test(parsed.pathname);
    } catch {
      return false;
    }
  }

  // Raw external links: strictly OK.ru direct/page hosts only, never iframe/embed paths
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/hdplay4u\.net|playdrive|voe\.sx|voe\.to|voe-unblock|\/embed\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isOkHost = /(?:^|\.)(?:ok\.ru|odnoklassniki\.ru|okcdn\.ru)$/i.test(host);
    if (!isOkHost) return false;
    if (/\/videoembed\//i.test(parsed.pathname)) return false;
  } catch {
    return false;
  }
  try {
    if (resolveUniversalVideoSource(trimmed).type === 'iframe') return false;
  } catch {
    return false;
  }
  return true;
}

function getEpisodeSeasonNum(ep: EpisodeItem): number {
  if (typeof ep.seasonNumber === 'number' && ep.seasonNumber > 0) return ep.seasonNumber;
  const m = String(ep.title || '').match(/\bS(?:eason)?\s*0?(\d+)\b/i);
  return m ? Number(m[1]) : 1;
}

function getStreamLinkForTrack(ep: EpisodeItem, track: AudioType, dramaObj?: DramaItem): string | undefined {
  // Step 1: Return this track's own direct real video stream if present
  const direct =
    track === 'Hindi Dubbed'
      ? ep.streamLink
      : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
      ? ep.hindiFanDubStreamLink
      : track === 'Original / Eng Sub'
      ? ep.engSubStreamLink
      : undefined;
  if (direct && isRealVideoStreamUrl(direct)) return direct;

  if (!dramaObj) return direct && !isAudioOnlyFileUrl(direct) ? direct : undefined;

  const epNum = extractNumericEp(ep.episodeNumber);
  const epSeason = getEpisodeSeasonNum(ep);
  const dramaHasMultiSeasons =
    (dramaObj.seasons?.length || 0) > 1 ||
    new Set((dramaObj.episodes || []).map((candidate) => getEpisodeSeasonNum(candidate))).size > 1;

  const matchingEpisodes = (dramaObj.episodes || []).filter(
    (candidate) =>
      extractNumericEp(candidate.episodeNumber) === epNum &&
      (!dramaHasMultiSeasons || getEpisodeSeasonNum(candidate) === epSeason)
  );

  // Step 2: Check whether THIS specific track has its own custom audio link
  const customField =
    track === 'Hindi Dubbed'
      ? 'hindiCustomAudioLink'
      : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
      ? 'fanDubCustomAudioLink'
      : 'origCustomAudioLink';
  const ownCustomAudio =
    ep[customField] ||
    matchingEpisodes.find((candidate) => Boolean(candidate[customField]))?.[customField];
  const hasOwnCustomAudio = Boolean(ownCustomAudio && /^(?:https?|afp_vault):\/\//i.test(ownCustomAudio.trim()));

  // Never borrow another track's video for a track that has neither its own video stream nor its own custom audio link
  if (!hasOwnCustomAudio) return undefined;

  // Step 3: Track has its own custom audio link -> borrow shared real video URL from matching (epNum, season) rows
  for (const candidate of matchingEpisodes) {
    const candidates = [candidate.streamLink, candidate.engSubStreamLink, candidate.hindiFanDubStreamLink];
    const validVideo = candidates.find((url) => isRealVideoStreamUrl(url));
    if (validVideo) return validVideo;
  }

  // For movies (or Ep 1 movie fallback), borrow movie-level shared video URLs
  if (isMovieContent(dramaObj) || epNum === 1) {
    const movieCandidates = [
      dramaObj.movieStreamLink,
      dramaObj.movieEngSubStreamLink,
      dramaObj.movieFanDubStreamLink,
    ];
    const validMovieVideo = movieCandidates.find((url) => isRealVideoStreamUrl(url));
    if (validMovieVideo) return validMovieVideo;
  }

  if (ownCustomAudio && isRealVideoStreamUrl(ownCustomAudio)) {
    return ownCustomAudio;
  }

  return undefined;
}

function extractNumericEp(episodeNumber: number | string): number {
  if (typeof episodeNumber === 'number') return episodeNumber;
  const m = String(episodeNumber).match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 1;
}

const WIKI_STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'tv', 'series', 'drama', 'film', 'movie', 'miniseries', 'season']);

function normalizeStrictTitleTokens(raw: string): { base: string; tokens: string[] } {
  const stripped = String(raw || '')
    .toLowerCase()
    .replace(/\((?:19|20)\d{2}\)/g, ' ')
    .replace(/\([^)]*(?:tv\s*series|television\s*series|web\s*series|miniseries|film|movie|season)[^)]*\)/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = stripped.split(' ').filter(Boolean);
  const meaningful = words.filter((w) => !WIKI_STOP_WORDS.has(w));
  return {
    base: stripped,
    tokens: meaningful.length > 0 ? meaningful : words,
  };
}

function isStrictWikiTitleMatch(
  requestedTitle: string,
  wikiTitle?: string,
  wikiSummary?: string,
  category?: string
): boolean {
  if (!requestedTitle || !wikiTitle) return false;
  const req = normalizeStrictTitleTokens(requestedTitle);
  const wik = normalizeStrictTitleTokens(wikiTitle);
  if (!req.base || !wik.base) return false;

  // Reject blatant American/British Western series mismatch when catalog entry is Asian Drama/Movie
  const summaryLow = (wikiSummary || '').toLowerCase();
  const isAsianCatalog = /k-drama|c-drama|asian|korean|chinese|japanese|thai/i.test(category || '');
  if (
    isAsianCatalog &&
    /\b(?:american television|american comedy-drama|american drama series|hbo|showtime|british television)\b/i.test(summaryLow) &&
    !/\b(?:south korean|korean|chinese|japanese|taiwanese|thai|asian)\b/i.test(summaryLow)
  ) {
    return false;
  }

  if (req.base === wik.base) return true;

  // Every meaningful token from both titles must align closely (prevents "Nine to Six" matching "Six Feet Under")
  const reqSet = new Set(req.tokens);
  const wikSet = new Set(wik.tokens);
  const commonCount = req.tokens.filter((t) => wikSet.has(t)).length;
  const allReqMatched = commonCount === req.tokens.length;
  const allWikMatched = wik.tokens.every((t) => reqSet.has(t));

  if (allReqMatched && allWikMatched) return true;
  if (allReqMatched && wik.tokens.length <= req.tokens.length + 1) return true;

  return false;
}

interface StreamableEpisodeEntry {
  epNum: number;
  label: string;
  streamUrl: string;
  telegramUrl?: string;
  episodeKey: number | string;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4] as const;
const QUALITY_OPTIONS = [
  {
    id: 'Auto (Recommended)',
    label: 'Auto (Recommended)',
    shortBadge: 'Adaptive Bitrate • Best Speed',
    filter: '',
    hudText: '💎 Auto (Recommended) • Adaptive Clarity',
  },
  {
    id: '1080p FHD (Ultra)',
    label: '1080p Full HD',
    shortBadge: '1080p Full HD • High Clarity',
    filter: '',
    hudText: '💎 1080p Full HD • High Clarity',
  },
  {
    id: '720p HD',
    label: '720p HD',
    shortBadge: '720p HD • Standard',
    filter: '',
    hudText: '💎 720p HD • Standard',
  },
  {
    id: '480p Saver',
    label: '480p Standard',
    shortBadge: '480p Standard • ~3.5 MB/min',
    filter: '',
    hudText: '📶 480p Standard • Data Saver',
  },
  {
    id: '360p Data Saver',
    label: '360p Data Saver',
    shortBadge: '360p Data Saver • ~1.8 MB/min',
    filter: '',
    hudText: '📶 360p Data Saver • Ultra Low Data',
  },
] as const;

type AudioEqMode = 'normal' | 'dialogue' | 'bass3d' | 'night';
type VideoFitMode = 'contain' | 'cover' | 'stretch';
type StudioTab = 'audio' | 'screen' | 'vault' | 'party';
type SleepTimerMode = 'off' | '15m' | '30m' | '45m' | '60m' | 'end_of_ep';

interface PrimeEmbedFrameProps {
  src: string;
  title: string;
  episodeKey: string;
  reloadNonce: number;
  errorMessage?: string;
  onRetry: () => void;
}

const TERABOX_HOST_RE =
  /(?:^|\.)(?:terabox\.com|1024terabox\.com|teraboxapp\.com|teraboxlink\.com|terasharelink\.com|4funbox\.com|mirrobox\.com|momerybox\.com|nephobox\.com|tibibox\.com|1024tera\.com|freeterabox\.com)$/i;

function isTeraBoxHostUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  if (rawUrl.trim().startsWith('afp_vault://tb.')) return true;
  try {
    const parsed = new URL(rawUrl);
    return TERABOX_HOST_RE.test(parsed.hostname.toLowerCase());
  } catch {
    return /terabox|1024tera|terasharelink|4funbox|mirrobox|momerybox|nephobox|tibibox/i.test(rawUrl);
  }
}

const TeraBoxLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5 shrink-0' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="afp-terabox-cloud-grad" x1="3" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="52%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
    </defs>
    <rect x="1.2" y="1.2" width="21.6" height="21.6" rx="6" fill="#FFFFFF" />
    <path
      d="M7.3 17.1h9.2a3.35 3.35 0 0 0 .35-6.68 4.9 4.9 0 0 0-9.36-1.26A3.6 3.6 0 0 0 7.3 17.1Z"
      fill="url(#afp-terabox-cloud-grad)"
    />
    <path
      d="M12 14.9V9.6m0 0-2.35 2.35M12 9.6l2.35 2.35"
      stroke="#FFFFFF"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FILENEXT_HOST_RE = /(?:^|\.)(?:filenext\.(?:in|com|net)|openfile\.one)$/i;

function isFileNextHostUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  if (rawUrl.trim().startsWith('afp_vault://fn.')) return true;
  try {
    const parsed = new URL(rawUrl);
    return FILENEXT_HOST_RE.test(parsed.hostname.toLowerCase());
  } catch {
    return /filenext\.(?:in|com|net)|openfile\.one/i.test(rawUrl);
  }
}

const FileNextLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5 shrink-0' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="afp-filenext-folder-grad" x1="4" y1="8" x2="20" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FF8A00" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
    <rect x="1.2" y="1.2" width="21.6" height="21.6" rx="6" fill="#161922" stroke="#F97316" strokeWidth="1.15" strokeOpacity="0.65" />
    <path d="M6.2 7.2h11.6a1.1 1.1 0 0 1 1.1 1.1v2.2H5.1V8.3a1.1 1.1 0 0 1 1.1-1.1Z" fill="#FFFFFF" opacity="0.95" />
    <path d="M7.6 5.6h8.8a0.9 0.9 0 0 1 0.9 0.9v1.1H6.7V6.5a0.9 0.9 0 0 1 0.9-0.9Z" fill="#E2E8F0" opacity="0.88" />
    <path
      d="M4.2 9.4h4.7l1.35 1.45H19.8a1.1 1.1 0 0 1 1.1 1.1v6.05a1.6 1.6 0 0 1-1.6 1.6H4.7a1.6 1.6 0 0 1-1.6-1.6V10.5a1.1 1.1 0 0 1 1.1-1.1Z"
      fill="url(#afp-filenext-folder-grad)"
    />
    <path
      d="M12.95 11.15 9.85 15.2h2.25l-.65 3.15 3.1-4.05h-2.25l.65-3.15Z"
      fill="#FFFFFF"
    />
  </svg>
);

const PrimeEmbedFrame = React.memo<PrimeEmbedFrameProps>(
  ({ src, title, episodeKey, reloadNonce, errorMessage, onRetry }) => {
    const [isLoading, setIsLoading] = useState<boolean>(!errorMessage && Boolean(src));
    const [hasLoadError, setHasLoadError] = useState<boolean>(Boolean(errorMessage || !src));
    const [isSandboxed, setIsSandboxed] = useState<boolean>(true);
    const [showVoeFallbackBar, setShowVoeFallbackBar] = useState<boolean>(false);
    const didLoadRef = useRef<boolean>(false);
    const prevEpisodeKeyRef = useRef<string>(episodeKey);
    const prevReloadNonceRef = useRef<number>(reloadNonce);

    const isVoeHost = /\b(?:voe\.sx|voe\.to|voe-unblock)\b/i.test(src);
    const isTeraBoxPlayerHost = /\b(?:player\.teraboxdl\.site|teraboxdl\.site|linkplay\.in)\b/i.test(src);
    const isPixelDrainEmbed = /\bpixeldrain\.(?:com|net|dev|org)\b/i.test(src);
    const isLockedNonScrollEmbed = isTeraBoxPlayerHost || isPixelDrainEmbed;
    const effectiveSandbox = isSandboxed && !isVoeHost && !isLockedNonScrollEmbed;

    useEffect(() => {
      const episodeChanged = prevEpisodeKeyRef.current !== episodeKey;
      const reloadClicked = !episodeChanged && prevReloadNonceRef.current !== reloadNonce;
      prevEpisodeKeyRef.current = episodeKey;
      prevReloadNonceRef.current = reloadNonce;

      const noSandboxHost =
        /\b(?:voe\.sx|voe\.to|voe-unblock|player\.teraboxdl\.site|teraboxdl\.site|linkplay\.in)\b/i.test(src) ||
        /\bpixeldrain\.(?:com|net|dev|org)\b/i.test(src);
      if (episodeChanged) {
        setIsSandboxed(!noSandboxHost);
      } else if (reloadClicked && isSandboxed) {
        setIsSandboxed(false);
      }
    }, [episodeKey, reloadNonce, isSandboxed, src]);

    useEffect(() => {
      didLoadRef.current = false;
      setShowVoeFallbackBar(false);
      if (errorMessage || !src) {
        setIsLoading(false);
        setHasLoadError(true);
        return;
      }
      setHasLoadError(false);
      setIsLoading(true);
      const safetyTimer = window.setTimeout(
        () => {
          if (!didLoadRef.current && effectiveSandbox) {
            setIsSandboxed(false);
          } else {
            setIsLoading(false);
          }
        },
        effectiveSandbox ? 6000 : 4500
      );
      const voeTimer = isVoeHost
        ? window.setTimeout(() => {
            setShowVoeFallbackBar(true);
          }, 3500)
        : null;
      return () => {
        window.clearTimeout(safetyTimer);
        if (voeTimer !== null) window.clearTimeout(voeTimer);
      };
    }, [src, episodeKey, reloadNonce, errorMessage, effectiveSandbox, isVoeHost]);

    if (hasLoadError || errorMessage || !src) {
      const safeErrorMsg = sanitizeStreamUiText(errorMessage);
      return (
        <div className="relative w-full h-full overflow-hidden bg-black flex flex-col items-center justify-center p-4 sm:p-6 text-center">
          <div className="max-w-md w-full space-y-3.5 rounded-2xl bg-[#090b12]/90 max-md:bg-[#0c0e18] backdrop-blur-3xl border border-white/15 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
            <div className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-[#ff1e56] animate-pulse" />
              <span>ASIAFLIX PRIME · STREAM RECOVERY</span>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-zinc-200 leading-relaxed">
              {safeErrorMsg || 'Reconnecting to our high-speed edge server...'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry();
                }}
                className="px-4 py-2 rounded-xl bg-[#e50914] hover:bg-red-600 text-white text-xs font-black transition-colors cursor-pointer"
              >
                Reconnect Stream
              </button>
              {src &&
                /^https?:\/\//i.test(src) &&
                !/ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|mycdn|okcdn|playdrive|voe\.sx|voe\.to|voe-unblock/i.test(src) && (
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 transition-colors"
                >
                  ↗ Open in Chrome
                </a>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full overflow-hidden bg-black">
        <iframe
          key={`prime-embed-${episodeKey}-${effectiveSandbox ? 'sb' : 'un'}-${reloadNonce}`}
          src={src}
          title={title}
          sandbox={effectiveSandbox ? 'allow-scripts allow-same-origin allow-presentation allow-forms' : undefined}
          scrolling={isLockedNonScrollEmbed ? 'no' : undefined}
          allowFullScreen
          referrerPolicy={isVoeHost ? 'origin' : 'no-referrer'}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          onLoad={() => {
            didLoadRef.current = true;
            setIsLoading(false);
          }}
          onError={() => {
            if (isSandboxed) {
              setIsSandboxed(false);
            } else {
              setIsLoading(false);
              setHasLoadError(true);
            }
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            border: 0,
            display: 'block',
            overflow: isLockedNonScrollEmbed ? 'hidden' : undefined,
          }}
        />
        {isVoeHost && showVoeFallbackBar && !isLoading && (
          <div className="absolute bottom-2.5 right-2.5 z-[23] flex items-center gap-1.5">
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="px-2.5 py-1 rounded-lg bg-black/80 hover:bg-[#e50914] text-zinc-100 border border-white/20 text-[10px] font-black shadow-lg backdrop-blur-md transition-colors"
            >
              ↗ Black Screen? Open in Chrome
            </a>
          </div>
        )}
        {isLoading && (
          <div className="pointer-events-none absolute inset-0 z-[24] flex flex-col items-center justify-center gap-2 bg-black/75">
            <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-[#e50914] animate-spin" />
            <span className="text-[11px] font-bold text-zinc-200 tracking-wide">
              Loading Prime Server...
            </span>
          </div>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.src === next.src &&
    prev.title === next.title &&
    prev.episodeKey === next.episodeKey &&
    prev.reloadNonce === next.reloadNonce &&
    prev.errorMessage === next.errorMessage
);

const ReleaseCountdownBadge = React.memo(({ schedText }: { schedText?: string }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!schedText || !schedText.trim()) return;
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [schedText]);
  if (!schedText || !schedText.trim()) return null;
  const nextDrop = getNextEpisodeDropDate(schedText, new Date(nowMs));
  const countdown = formatDropCountdown(nextDrop, nowMs);
  if (!countdown) return null;
  return (
    <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-[11px] font-black text-amber-200 tabular-nums">
      ⏳ Next Ep in {countdown.formatted}
    </div>
  );
});

export const DramaDetailModal: React.FC<DramaDetailModalProps> = ({
  drama,
  allDramas = [],
  onSelectDrama,
  initialEpisode = null,
  initialTimestamp = null,
  initialPartyRoom = null,
  initialTrack = null,
  isMiniPlayer = false,
  onToggleMiniPlayer,
  onActiveEpisodeChange,
  onClose,
  onToggleWatchlist,
  isWatchlisted,
  watchlistStatus = 'want_to_watch',
  watchedEpisodes,
  onToggleEpisodeWatched,
  onMoveToFront,
  isAdminAuthenticated = false,
  isOwnerRole = false,
  isTopOne = false,
  customLogoUrl,
  onReportIssue,
  vipProfileDefaults,
  onToggleDataSaver,
  onPlayMusicVideo,
  isInstalledApp,
  onRequestInstallApp,
  canBypassCaptureProtection = false,
  isUnder18,
  vipProfileId = null,
  vipDob = null,
  adConfig = DEFAULT_AD_CONFIG,
  userEmail = null,
  onOpenOfflineVault,
}) => {
  const { t } = useAppTranslation();
  const effectiveInstalledApp = isInstalledApp ?? isRunningInInstalledApp();
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const embedCinemaFrameRef = useRef<HTMLDivElement>(null);
  const iosFocusDropsRef = useRef<number[]>([]);
  const modalScrollRef = useRef<HTMLDivElement>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const downloadAbortMapRef = useRef<Record<string, AbortController>>({});
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLMediaElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hudTimerRef = useRef<number | null>(null);
  const pendingRestoreTimeRef = useRef<{ time: number; shouldPlay: boolean } | null>(
    initialTimestamp && initialTimestamp > 0 ? { time: initialTimestamp, shouldPlay: true } : null
  );
  const videoAudioNodeRef = useRef<{
    el: HTMLVideoElement;
    ctx: AudioContext;
    gain: GainNode;
    gainLL?: GainNode;
    gainLR?: GainNode;
    gainRL?: GainNode;
    gainRR?: GainNode;
  } | null>(null);
  const studioAudioGraphRef = useRef<{
    el: HTMLMediaElement;
    ctx: AudioContext;
    highpass: BiquadFilterNode;
    lowshelf: BiquadFilterNode;
    peaking: BiquadFilterNode;
    highshelf: BiquadFilterNode;
    compressor: DynamicsCompressorNode;
    gain: GainNode;
  } | null>(null);
  const corsCheckCacheRef = useRef<Record<string, boolean>>({});
  const prevInitialEpisodeRef = useRef<number | null>(initialEpisode);
  const lastSavedTsWallRef = useRef<number>(0);
  const watchSecondsAccRef = useRef<number>(0);
  const screenTimeAccRef = useRef<number>(0);
  const lastPlaybackTickMsRef = useRef<number | null>(null);
  const lastTapLeftRef = useRef<number>(0);
  const lastTapRightRef = useRef<number>(0);
  const lastTapUnlockRef = useRef<number>(0);
  const lastDanmakuIdShownRef = useRef<Record<string, number>>({});
  const subtitleFileInputRef = useRef<HTMLInputElement>(null);
  const hardSubCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastHardSubScanMsRef = useRef<number>(0);
  const hardSubCorsBlockedRef = useRef<boolean>(false);
  const seekRippleTimerRef = useRef<number | null>(null);
  const controlsFadeTimerRef = useRef<number | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const audioHlsInstanceRef = useRef<Hls | null>(null);
  const voiceEngineRef = useRef<SubtitleVoiceEngine | null>(null);
  if (!voiceEngineRef.current) {
    voiceEngineRef.current = new SubtitleVoiceEngine();
    voiceEngineRef.current.setBgmMode('keep_bgm');
  }

  const isAdmin = Boolean(isAdminAuthenticated);
  const isStrictOwner = Boolean(isOwnerRole);
  const effectiveCaptureBypass = canBypassCaptureProtection || isAdmin;
  const isIosDevice = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  }, []);
  const isBlockedUnder18User = useMemo(() => {
    if (typeof isUnder18 === 'boolean') return isUnder18;
    try {
      const raw = localStorage.getItem('asiaflix_vip_profile');
      if (!raw) return false;
      return isUnder18User(JSON.parse(raw));
    } catch {
      return false;
    }
  }, [isUnder18]);
  const [selectedSeason, setSelectedSeason] = useState<number>(() => drama?.seasonNumber || 1);

  const availableSeasonsList = useMemo(() => {
    if (!drama) return [1];
    const set = new Set<number>();
    if (drama.seasons && drama.seasons.length > 0) {
      drama.seasons.forEach((s) => {
        if (s.seasonNumber > 0) set.add(s.seasonNumber);
      });
    }
    (drama.episodes || []).forEach((ep) => {
      set.add(getEpisodeSeasonNum(ep));
    });
    if (set.size === 0) set.add(1);
    return Array.from(set).sort((a, b) => a - b);
  }, [drama]);

  const hasMultipleSeasons = availableSeasonsList.length > 1;
  const selectedSeasonMeta = useMemo(
    () => drama?.seasons?.find((s) => s.seasonNumber === selectedSeason),
    [drama?.seasons, selectedSeason]
  );

  const [heroMirrorTick, setHeroMirrorTick] = useState(0);
  const [heroArtworkIdx, setHeroArtworkIdx] = useState(0);
  const [heroArtworkLoaded, setHeroArtworkLoaded] = useState(false);

  useEffect(() => {
    const onMirrorUpdated = () => setHeroMirrorTick((t) => t + 1);
    window.addEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
    return () => window.removeEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
  }, []);

  useEffect(() => {
    setHeroArtworkIdx(0);
    setHeroArtworkLoaded(false);
  }, [drama?.id, selectedSeason]);

  const heroArtworkCandidates = useMemo(() => {
    if (!drama) return [] as string[];
    const primaryPosters = [selectedSeasonMeta?.poster, drama.poster].filter(
      (u): u is string => Boolean(u && u.trim())
    );
    const orderedSources =
      primaryPosters.length > 0
        ? [
            selectedSeasonMeta?.poster,
            drama.poster,
            selectedSeasonMeta?.backdrop,
            drama.backdrop,
            selectedSeasonMeta?.thumbnailUrl,
            drama.thumbnailUrl,
          ]
        : [
            selectedSeasonMeta?.backdrop,
            drama.backdrop,
            selectedSeasonMeta?.heroBanner,
            drama.heroBanner,
            selectedSeasonMeta?.heroBanner2,
            drama.heroBanner2,
            selectedSeasonMeta?.thumbnailUrl,
            drama.thumbnailUrl,
          ];
    return buildImageFallbackCandidates(orderedSources, {
      wsrvSuffix: '&w=1200&output=webp&n=-1',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    drama?.id,
    drama?.heroBanner2,
    drama?.heroBanner,
    drama?.backdrop,
    drama?.thumbnailUrl,
    drama?.poster,
    selectedSeasonMeta?.heroBanner2,
    selectedSeasonMeta?.heroBanner,
    selectedSeasonMeta?.backdrop,
    selectedSeasonMeta?.thumbnailUrl,
    selectedSeasonMeta?.poster,
    heroMirrorTick,
  ]);

  const activeHeroArtworkSrc = heroArtworkCandidates[heroArtworkIdx] || '';
  const heroVisuals = useSmartHeroPosterVisuals(activeHeroArtworkSrc, drama?.id);
  const liveSeriesMeta = useLiveSeriesMeta(drama);

  useEffect(() => {
    setHeroArtworkLoaded(false);
  }, [activeHeroArtworkSrc]);

  // Extract a clean single Telegram URL per audio track (excluding Es/Stream links)
  const extractCleanTrackTelegram = (track: AudioType): string | undefined => {
    if (!drama) return undefined;
    const epWithTg = drama.episodes.find(
      (e) =>
        (!hasMultipleSeasons || getEpisodeSeasonNum(e) === selectedSeason) &&
        (track === 'Hindi Fan Dubbed'
          ? e.audio === 'Hindi Fan Dubbed' || e.audio === 'Fan Dubbed'
          : e.audio === track) &&
        e.telegramUrl &&
        e.telegramUrl.startsWith('http')
    );
    if (epWithTg?.telegramUrl) return epWithTg.telegramUrl;

    if (selectedSeasonMeta?.telegramUrl && selectedSeasonMeta.telegramUrl.startsWith('http')) {
      return selectedSeasonMeta.telegramUrl;
    }

    const raw =
      track === 'Hindi Dubbed'
        ? drama.telegramHindi
        : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
        ? drama.telegramFanDub
        : drama.telegramOrig;

    if (raw) {
      const stripped = raw.replace(
        /\b(?:es|stream)\s*(?:[-_#]?\s*\d+)?\s*[:=\-|]*\s*https?:\/\/[^\s,\n|"'<>]+/gi,
        ' '
      );
      const m = stripped.match(/https?:\/\/[^\s"',|<>]+/);
      if (m) return m[0];
    }

    if (drama.availableAudios.includes(track) && drama.telegramUrl?.startsWith('http')) {
      return drama.telegramUrl;
    }
    return undefined;
  };

  // Helper to get streamable episodes list for any track (season-scoped when multiple seasons exist)
  const getStreamableEpisodesForTrack = (
    track: AudioType,
    seasonOverride?: number
  ): StreamableEpisodeEntry[] => {
    if (!drama) return [];
    const targetSeason = seasonOverride ?? selectedSeason;
    const seasonScopedEpisodes = hasMultipleSeasons
      ? drama.episodes.filter((ep) => getEpisodeSeasonNum(ep) === targetSeason)
      : drama.episodes;
    const workingPool = seasonScopedEpisodes.length > 0 ? seasonScopedEpisodes : drama.episodes;

    const matched = workingPool.filter((e) =>
      track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
        ? e.audio === 'Hindi Fan Dubbed' || e.audio === 'Fan Dubbed'
        : e.audio === track
    );

    const list: StreamableEpisodeEntry[] = [];
    const seenEpNums = new Set<number>();

    matched.forEach((ep) => {
      const sUrl = getStreamLinkForTrack(ep, track, drama);
      if (sUrl && /^(?:https?|afp_vault):\/\//i.test(sUrl)) {
        const epNum = extractNumericEp(ep.episodeNumber);
        if (!seenEpNums.has(epNum)) {
          seenEpNums.add(epNum);
          list.push({
            epNum,
            label:
              typeof ep.episodeNumber === 'number' || /^\d+/.test(String(ep.episodeNumber))
                ? `Ep ${ep.episodeNumber}`
                : String(ep.episodeNumber),
            streamUrl: sUrl,
            telegramUrl: ep.telegramUrl && ep.telegramUrl.startsWith('http') ? ep.telegramUrl : undefined,
            episodeKey: ep.episodeNumber,
          });
        }
      }
    });

    // Ensure episodes whose custom audio lives on another track row also become streamable on this track (using shared real video)
    const customField =
      track === 'Hindi Dubbed'
        ? 'hindiCustomAudioLink'
        : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
        ? 'fanDubCustomAudioLink'
        : 'origCustomAudioLink';
    workingPool.forEach((ep) => {
      const customAudio = ep[customField];
      if (!customAudio || !/^(?:https?|afp_vault):\/\//i.test(customAudio)) return;
      const epNum = extractNumericEp(ep.episodeNumber);
      if (seenEpNums.has(epNum)) return;
      const resolvedUrl = getStreamLinkForTrack(ep, track, drama);
      if (resolvedUrl && /^(?:https?|afp_vault):\/\//i.test(resolvedUrl)) {
        seenEpNums.add(epNum);
        list.push({
          epNum,
          label:
            typeof ep.episodeNumber === 'number' || /^\d+/.test(String(ep.episodeNumber))
              ? `Ep ${ep.episodeNumber}`
              : String(ep.episodeNumber),
          streamUrl: resolvedUrl,
          telegramUrl: matched.find((m) => extractNumericEp(m.episodeNumber) === epNum)?.telegramUrl,
          episodeKey: ep.episodeNumber,
        });
      }
    });

    const ownMovieStream =
      track === 'Hindi Dubbed'
        ? drama.movieStreamLink
        : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
        ? drama.movieFanDubStreamLink
        : drama.movieEngSubStreamLink;
    const hasMovieTrackCustomAudio = workingPool.some((ep) => {
      const epNum = extractNumericEp(ep.episodeNumber);
      const isMovieRow = epNum === 1 || /full\s*movie/i.test(String(ep.episodeNumber || ''));
      const customAudio = ep[customField];
      return isMovieRow && Boolean(customAudio && /^(?:https?|afp_vault):\/\//i.test(customAudio.trim()));
    });
    const movieFallbackStream = isRealVideoStreamUrl(ownMovieStream)
      ? ownMovieStream
      : hasMovieTrackCustomAudio
      ? [drama.movieStreamLink, drama.movieEngSubStreamLink, drama.movieFanDubStreamLink].find((url) =>
          isRealVideoStreamUrl(url)
        )
      : undefined;

    if (list.length === 0 && movieFallbackStream && /^(?:https?|afp_vault):\/\//i.test(movieFallbackStream)) {
      list.push({
        epNum: 1,
        label: 'Full Movie',
        streamUrl: movieFallbackStream,
        telegramUrl: extractCleanTrackTelegram(track),
        episodeKey: 'Full Movie',
      });
    }

    return list.sort((a, b) => a.epNum - b.epNum);
  };

  // Link for each audio track strictly from drama
  const audioLinkMap: Record<string, string | undefined> = {
    'Hindi Dubbed': extractCleanTrackTelegram('Hindi Dubbed'),
    'Hindi Fan Dubbed': extractCleanTrackTelegram('Hindi Fan Dubbed'),
    'Fan Dubbed': extractCleanTrackTelegram('Hindi Fan Dubbed'),
    'Original / Eng Sub': extractCleanTrackTelegram('Original / Eng Sub'),
  };

  const hasOfficialHindiEvidence = Boolean(
    (audioLinkMap['Hindi Dubbed'] && audioLinkMap['Hindi Dubbed']!.startsWith('http')) ||
      (drama?.movieStreamLink && isRealVideoStreamUrl(drama.movieStreamLink)) ||
      (drama?.episodes || []).some(
        (ep) => ep.audio === 'Hindi Dubbed' && Boolean(ep.streamLink || ep.hindiCustomAudioLink)
      ) ||
      (drama?.episodes || []).some((ep) => Boolean(ep.hindiCustomAudioLink && /^(?:https?|afp_vault):\/\//i.test(ep.hindiCustomAudioLink)))
  );

  // Strict Rule A: ONLY expose audio tracks that have an actual HTTP link or verified streamable episode
  const availableTrackList = (['Hindi Dubbed', 'Hindi Fan Dubbed', 'Original / Eng Sub'] as AudioType[]).filter(
    (audio) => {
      if (audio === 'Hindi Dubbed' && !hasOfficialHindiEvidence) return false;
      const link = audioLinkMap[audio];
      if (link && link.startsWith('http')) return true;
      if (getStreamableEpisodesForTrack(audio).length > 0) return true;
      return false;
    }
  );

  // If availableTrackList is empty but drama has a valid telegramUrl, ensure at least defaultAudio is available
  if (availableTrackList.length === 0 && drama?.telegramUrl && drama.telegramUrl.startsWith('http')) {
    const rawFallback =
      drama.defaultAudio === 'Fan Dubbed'
        ? 'Hindi Fan Dubbed'
        : drama.defaultAudio === 'Hindi Dubbed' && !hasOfficialHindiEvidence
        ? 'Original / Eng Sub'
        : drama.defaultAudio || 'Original / Eng Sub';
    availableTrackList.push(rawFallback as AudioType);
    if (!audioLinkMap[rawFallback]) {
      audioLinkMap[rawFallback] = drama.telegramUrl;
    }
  }

  // Determine initial active audio track based on what's available
  const [activeAudio, setActiveAudio] = useState<AudioType>(() => {
    if (!drama) return 'Original / Eng Sub';
    if (
      hasOfficialHindiEvidence &&
      (audioLinkMap['Hindi Dubbed']?.startsWith('http') || getStreamableEpisodesForTrack('Hindi Dubbed').length > 0)
    )
      return 'Hindi Dubbed';
    if (
      audioLinkMap['Hindi Fan Dubbed']?.startsWith('http') ||
      getStreamableEpisodesForTrack('Hindi Fan Dubbed').length > 0
    )
      return 'Hindi Fan Dubbed';
    if (
      audioLinkMap['Original / Eng Sub']?.startsWith('http') ||
      getStreamableEpisodesForTrack('Original / Eng Sub').length > 0
    )
      return 'Original / Eng Sub';
    return availableTrackList[0] || (hasOfficialHindiEvidence ? 'Hindi Dubbed' : 'Original / Eng Sub');
  });

  // Protected IMAX Cyber-Cinema Player State
  const [activeStreamEp, setActiveStreamEp] = useState<number | null>(null);
  const [activeMirrorIndex, setActiveMirrorIndex] = useState<number>(0);
  const [isStreamUnlocked, setIsStreamUnlocked] = useState<boolean>(false);
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [isCinemaFocusMode, setIsCinemaFocusMode] = useState<boolean>(false);
  const [cinemaAspectFraming, setCinemaAspectFraming] = useState<'16:9' | '21:9'>('16:9');
  const [isLightsOff, setIsLightsOff] = useState<boolean>(false);
  const [isCulturalGlossaryOn, setIsCulturalGlossaryOn] = useState<boolean>(true);
  const [culturalLensToast, setCulturalLensToast] = useState<{
    term: string;
    lang: 'K-Drama' | 'C-Drama' | 'J-Drama' | 'Anime';
    meaning: string;
  } | null>(null);
  const seenCulturalTermsRef = useRef<Set<string>>(new Set());
  const culturalLensTimerRef = useRef<number | null>(null);
  const [hoveredCurveEp, setHoveredCurveEp] = useState<number | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [selectedQuality, setSelectedQuality] = useState<string>('Auto (Recommended)');
  const [isAutoHdrOn, setIsAutoHdrOn] = useState<boolean>(false);
  const [isUltraClearOn, setIsUltraClearOn] = useState<boolean>(true);
  const [streamReloadNonce, setStreamReloadNonce] = useState<number>(0);
  const [hudToast, setHudToast] = useState<string | null>(null);
  const [iframeControlNotice, setIframeControlNotice] = useState<boolean>(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [isVideoLoading, setIsVideoLoading] = useState<boolean>(true);
  const [videoPlaybackError, setVideoPlaybackError] = useState<string | null>(null);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState<boolean>(false);
  const [hasPlaybackStarted, setHasPlaybackStarted] = useState<boolean>(false);
  const hasPlaybackStartedRef = useRef<boolean>(false);
  const bufferingPausedRef = useRef<boolean>(false);
  const bufferingPausedStartedAtRef = useRef<number>(0);
  const isMidStreamBufferingRef = useRef<boolean>(false);
  const lastVideoTimeRef = useRef<{ time: number; ts: number }>({ time: 0, ts: 0 });
  const midBufferTimerRef = useRef<number | null>(null);
  const [isMidStreamBuffering, setIsMidStreamBuffering] = useState<boolean>(false);
  const [loadPercent, setLoadPercent] = useState<number>(1);
  const lastTimeCommitMsRef = useRef<number>(0);
  const lastExternalAudioSyncMsRef = useRef<number>(0);
  const networkUsageMbAccRef = useRef<number>(0);
  const autoSwitchAttemptRef = useRef<number>(0);
  const [detectedAudioTracks, setDetectedAudioTracks] = useState<DetectedAudioTrackInfo[]>([]);
  const probedAudioTracksRef = useRef<DetectedAudioTrackInfo[]>([]);
  const [selectedEmbeddedTrackIdx, setSelectedEmbeddedTrackIdx] = useState<number | null>(null);
  const [proxyAudioTrackParam, setProxyAudioTrackParam] = useState<string | null>(null);
  const [stereoChannelMode, setStereoChannelMode] = useState<'stereo' | 'left' | 'right'>('stereo');
  const [screenTimeStatus, setScreenTimeStatus] = useState<ScreenTimeStatus>(() =>
    getScreenTimeStatus(vipProfileId, vipDob)
  );
  const [screenTimePassMessage, setScreenTimePassMessage] = useState<string | null>(null);

  // Holographic 3-Level Gateway -> Zero-Loop Direct / PixelDrain / TeraBox Resolution
  const [verifyFlowState, setVerifyFlowState] = useState<{
    targetUrl: string;
    epNum: number;
    epLabel: string;
    step: 1 | 2 | 3;
    qualityBadge?: string;
  } | null>(null);
  const [verifyCountdown, setVerifyCountdown] = useState<number>(3);
  const [verifyStep2ProgressPct, setVerifyStep2ProgressPct] = useState<number>(0);
  const [verifyWaitingForTabReturn, setVerifyWaitingForTabReturn] = useState<boolean>(false);
  const [step3AdCleared, setStep3AdCleared] = useState<boolean>(false);
  const [verifyLinkCopied, setVerifyLinkCopied] = useState<boolean>(false);
  const verifyPrevUrlRef = useRef<string | null>(null);
  const popunderInjectedSessionRef = useRef<boolean>(false);
  const verifyStep2AccumulatedMsRef = useRef<number>(0);
  const verifyStep2WaitingRef = useRef<boolean>(false);
  const verifyStep2SafetyTimerRef = useRef<number | null>(null);

  const activeUserEmail = useMemo(() => {
    if (userEmail && userEmail.trim()) return userEmail.trim().toLowerCase();
    try {
      const raw = localStorage.getItem('asiaflix_logged_in_user_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.email) return String(parsed.email).trim().toLowerCase();
      }
    } catch {}
    return null;
  }, [userEmail]);

  const getVerifyDirectAdUrl = (slotNum: 1 | 2 | 3): string => {
    const u1 = sanitizeHttpUrl(adConfig?.verifyDirectAdUrl1);
    const u2 = sanitizeHttpUrl(adConfig?.verifyDirectAdUrl2);
    const u3 = sanitizeHttpUrl(adConfig?.verifyDirectAdUrl3);
    const legacy = sanitizeHttpUrl(adConfig?.directAdLinkUrl || adConfig?.videoAdClickUrl);
    if (slotNum === 1) return u1 || u2 || u3 || legacy || '';
    if (slotNum === 2) return u2 || u1 || u3 || legacy || '';
    return u3 || u2 || u1 || legacy || '';
  };

  // Step 1: 3-second session verification countdown
  useEffect(() => {
    if (!verifyFlowState || verifyFlowState.step !== 1 || verifyCountdown <= 0) return;
    const t = window.setTimeout(() => {
      setVerifyCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [verifyFlowState?.step, verifyCountdown]);

  // Step 2: Visible-and-Focused Return-To-Tab 60fps Plasma Ring Accumulation (0% -> 100% over 6000ms)
  useEffect(() => {
    if (!verifyFlowState || verifyFlowState.step !== 2) {
      verifyStep2WaitingRef.current = false;
      setVerifyWaitingForTabReturn(false);
      if (verifyStep2SafetyTimerRef.current !== null) {
        window.clearTimeout(verifyStep2SafetyTimerRef.current);
        verifyStep2SafetyTimerRef.current = null;
      }
      return;
    }

    const STEP2_DURATION_MS = 6000;
    let rafId = 0;
    let lastTickTs = performance.now();

    const releaseTabReturnGate = () => {
      if (verifyStep2WaitingRef.current) {
        verifyStep2WaitingRef.current = false;
        setVerifyWaitingForTabReturn(false);
        lastTickTs = performance.now();
      }
      if (verifyStep2SafetyTimerRef.current !== null) {
        window.clearTimeout(verifyStep2SafetyTimerRef.current);
        verifyStep2SafetyTimerRef.current = null;
      }
    };

    const onReturnCheck = () => {
      if (typeof document === 'undefined') return;
      const isVisible = !document.hidden && document.visibilityState === 'visible';
      if (isVisible) {
        releaseTabReturnGate();
      }
    };

    window.addEventListener('focus', onReturnCheck);
    window.addEventListener('pageshow', onReturnCheck);
    document.addEventListener('visibilitychange', onReturnCheck);

    // Hard 3.5-second safety auto-release whenever tab is visible (fixes Android PWA hasFocus() false lock)
    const hardSafetyReleaseId = window.setTimeout(() => {
      if (typeof document !== 'undefined' && !document.hidden && document.visibilityState === 'visible') {
        releaseTabReturnGate();
      }
    }, 3500);

    const tick = (now: number) => {
      const dt = Math.min(200, Math.max(0, now - lastTickTs));
      lastTickTs = now;

      const isVisible = typeof document !== 'undefined' && !document.hidden && document.visibilityState === 'visible';

      if (!verifyStep2WaitingRef.current && isVisible) {
        verifyStep2AccumulatedMsRef.current = Math.min(
          STEP2_DURATION_MS,
          verifyStep2AccumulatedMsRef.current + dt
        );
        const pct = Math.min(100, Math.round((verifyStep2AccumulatedMsRef.current / STEP2_DURATION_MS) * 100));
        const remSec = Math.max(0, Math.ceil((STEP2_DURATION_MS - verifyStep2AccumulatedMsRef.current) / 1000));
        setVerifyStep2ProgressPct((prev) => (prev !== pct ? pct : prev));
        setVerifyCountdown((prev) => (prev !== remSec ? remSec : prev));
      }

      if (verifyStep2AccumulatedMsRef.current < STEP2_DURATION_MS) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setVerifyStep2ProgressPct(100);
        setVerifyCountdown(0);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(hardSafetyReleaseId);
      window.removeEventListener('focus', onReturnCheck);
      window.removeEventListener('pageshow', onReturnCheck);
      document.removeEventListener('visibilitychange', onReturnCheck);
    };
  }, [verifyFlowState?.step, verifyFlowState?.targetUrl]);

  // Auto-mount optional popunder script once per session when gateway opens (never inside standalone PWA)
  useEffect(() => {
    if (!verifyFlowState || popunderInjectedSessionRef.current) return;
    if (typeof window !== 'undefined') {
      const isStandalonePwa =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (isStandalonePwa) return;
    }
    if (!adConfig?.enabled || !adConfig?.popunderScriptCode?.trim()) return;
    const rawCode = adConfig.popunderScriptCode.trim();
    popunderInjectedSessionRef.current = true;
    try {
      const container = document.createElement('div');
      container.setAttribute('data-afp-popunder', '1');
      container.style.display = 'none';
      const srcMatch = rawCode.match(/<script[^>]+src=["']([^"']+)["']/i);
      const scriptEl = document.createElement('script');
      scriptEl.async = true;
      if (srcMatch?.[1]) {
        const safeSrc = sanitizeHttpUrl(srcMatch[1]);
        if (!safeSrc) return;
        scriptEl.src = safeSrc;
      } else {
        const stripped = rawCode.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
        if (!stripped) return;
        scriptEl.text = stripped;
      }
      container.appendChild(scriptEl);
      document.body.appendChild(container);
    } catch {
      // Ignore script injection errors cleanly
    }
  }, [verifyFlowState, adConfig?.enabled, adConfig?.popunderScriptCode]);

  const startPixelDrainVerification = (
    rawPxUrl: string,
    epNum: number,
    epLabel: string,
    qualityBadge?: string
  ) => {
    const safeTarget = sanitizeMediaOrVaultUrl(rawPxUrl);
    if (!safeTarget) {
      showHudFeedback('❌ Invalid external link');
      return;
    }
    if (typeof window !== 'undefined') {
      if (!verifyPrevUrlRef.current && !window.location.pathname.startsWith('/verify-step-')) {
        verifyPrevUrlRef.current = window.location.pathname + window.location.search;
      }
      try {
        window.history.pushState({ verifyStep: 1 }, '', '/verify-step-1');
      } catch {}
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (verifyStep2SafetyTimerRef.current !== null) {
      window.clearTimeout(verifyStep2SafetyTimerRef.current);
      verifyStep2SafetyTimerRef.current = null;
    }
    verifyStep2AccumulatedMsRef.current = 0;
    verifyStep2WaitingRef.current = false;
    setVerifyStep2ProgressPct(0);
    setVerifyWaitingForTabReturn(false);
    setStep3AdCleared(false);
    setVerifyLinkCopied(false);
    setVerifyCountdown(3);
    setVerifyFlowState({
      targetUrl: safeTarget,
      epNum,
      epLabel,
      step: 1,
      qualityBadge,
    });
  };

  const handleAdvanceVerifyStep = () => {
    if (!verifyFlowState) return;
    if (verifyFlowState.step === 1 && verifyCountdown > 0) return;
    if (verifyFlowState.step === 2 && verifyStep2ProgressPct < 100 && verifyCountdown > 0) return;

    const promoSlot: 1 | 2 | 3 = verifyFlowState.step === 1 ? 1 : verifyFlowState.step === 2 ? 2 : 3;
    const safePromoUrl = adConfig?.enabled !== false ? getVerifyDirectAdUrl(promoSlot) : '';
    let openedNewTab = false;
    if (safePromoUrl && typeof window !== 'undefined') {
      openedNewTab = openMobileSafeAdUrl(safePromoUrl);
    }

    if (verifyFlowState.step === 1) {
      const nextStep: 2 = 2;
      if (typeof window !== 'undefined') {
        try {
          window.history.pushState({ verifyStep: nextStep }, '', `/verify-step-${nextStep}`);
        } catch {}
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      verifyStep2AccumulatedMsRef.current = 0;
      setVerifyStep2ProgressPct(0);
      setVerifyCountdown(6);
      const shouldWaitForReturn = Boolean(safePromoUrl && openedNewTab);
      verifyStep2WaitingRef.current = shouldWaitForReturn;
      setVerifyWaitingForTabReturn(shouldWaitForReturn);
      if (verifyStep2SafetyTimerRef.current !== null) {
        window.clearTimeout(verifyStep2SafetyTimerRef.current);
        verifyStep2SafetyTimerRef.current = null;
      }
      if (shouldWaitForReturn) {
        // Hard 3.5s safety release whenever tab is visible (do NOT block on document.hasFocus())
        verifyStep2SafetyTimerRef.current = window.setTimeout(() => {
          const isVis = typeof document !== 'undefined' && !document.hidden && document.visibilityState === 'visible';
          if (isVis && verifyStep2WaitingRef.current) {
            verifyStep2WaitingRef.current = false;
            setVerifyWaitingForTabReturn(false);
          }
        }, 3500);
      }
      setVerifyFlowState({ ...verifyFlowState, step: nextStep });
    } else if (verifyFlowState.step === 2) {
      const nextStep: 3 = 3;
      if (typeof window !== 'undefined') {
        try {
          window.history.pushState({ verifyStep: nextStep }, '', `/verify-step-${nextStep}`);
        } catch {}
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      setVerifyCountdown(0);
      setStep3AdCleared(!getVerifyDirectAdUrl(3));
      setVerifyFlowState({ ...verifyFlowState, step: nextStep });
    }
  };

  const closeVerifyFlow = () => {
    if (verifyStep2SafetyTimerRef.current !== null) {
      window.clearTimeout(verifyStep2SafetyTimerRef.current);
      verifyStep2SafetyTimerRef.current = null;
    }
    verifyStep2WaitingRef.current = false;
    setVerifyWaitingForTabReturn(false);
    setStep3AdCleared(false);
    if (typeof window !== 'undefined' && verifyPrevUrlRef.current) {
      try {
        window.history.replaceState({}, '', verifyPrevUrlRef.current);
      } catch {}
    }
    verifyPrevUrlRef.current = null;
    setVerifyFlowState(null);
  };

  useEffect(() => {
    const syncScreenTime = () => {
      setScreenTimeStatus(getScreenTimeStatus(vipProfileId, vipDob));
    };
    syncScreenTime();
    window.addEventListener(SCREEN_TIME_UPDATED_EVENT, syncScreenTime);
    return () => window.removeEventListener(SCREEN_TIME_UPDATED_EVENT, syncScreenTime);
  }, [vipProfileId, vipDob]);

  // Daily watch limit enforcement removed — unlimited streaming for all viewers.

  const [activeMidRollAd, setActiveMidRollAd] = useState<{
    breakIdx: number;
    totalBreaks: number;
    remainingSec: number;
    totalDurationSec: number;
    elapsedSec: number;
    skipAfterSec: number;
    resumeTime: number;
    videoUrl: string;
    isHls: boolean;
    clickThroughUrl: string;
    trackingEvents?: VastTrackingEvents;
  } | null>(null);
  const activeMidRollAdRef = useRef<{
    breakIdx: number;
    totalBreaks: number;
    remainingSec: number;
    totalDurationSec: number;
    elapsedSec: number;
    skipAfterSec: number;
    resumeTime: number;
    videoUrl: string;
    isHls: boolean;
    clickThroughUrl: string;
    trackingEvents?: VastTrackingEvents;
  } | null>(null);
  const shownMidRollBreaksRef = useRef<Set<number>>(new Set());
  const firedMidRollEventsRef = useRef<Set<string>>(new Set());
  const firedAudioWatermarkIdxRef = useRef<Set<number>>(new Set());
  const isResolvingMidRollRef = useRef<boolean>(false);
  const midRollVideoRef = useRef<HTMLVideoElement>(null);
  const midRollAmbientCanvasRef = useRef<HTMLCanvasElement>(null);
  const midRollHlsRef = useRef<Hls | null>(null);
  const [isMidRollMuted, setIsMidRollMuted] = useState<boolean>(false);
  const [isMidRollVerticalAd, setIsMidRollVerticalAd] = useState<boolean>(false);

  useEffect(() => {
    activeMidRollAdRef.current = activeMidRollAd;
    if (!activeMidRollAd) {
      setIsMidRollVerticalAd(false);
    }
  }, [activeMidRollAd]);

  useEffect(() => {
    if (!activeMidRollAd || !isMidRollVerticalAd) return;
    let corsTainted = false;
    const drawAmbientFrame = () => {
      if (corsTainted) return;
      const vid = midRollVideoRef.current;
      const canvas = midRollAmbientCanvasRef.current;
      if (!vid || !canvas || vid.readyState < 2) return;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        // Probe for CORS taint once so we stop polling if browser forbids frame read
        ctx.getImageData(0, 0, 1, 1);
      } catch {
        corsTainted = true;
      }
    };
    drawAmbientFrame();
    const timer = window.setInterval(drawAmbientFrame, 250);
    return () => window.clearInterval(timer);
  }, [activeMidRollAd?.videoUrl, isMidRollVerticalAd]);

  const finishOrSkipMidRollAd = () => {
    const currentAd = activeMidRollAdRef.current;
    if (midRollHlsRef.current) {
      try {
        midRollHlsRef.current.destroy();
      } catch {}
      midRollHlsRef.current = null;
    }
    if (!currentAd) return;
    const resumeTarget = currentAd.resumeTime;
    activeMidRollAdRef.current = null;
    setActiveMidRollAd(null);
    const vid = videoRef.current;
    if (vid) {
      if (
        Number.isFinite(resumeTarget) &&
        resumeTarget > 0 &&
        Math.abs(vid.currentTime - resumeTarget) > 1.2
      ) {
        try {
          vid.currentTime = resumeTarget;
        } catch {
          // Ignore seek restrictions
        }
      }
      vid.play().catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
      syncAudioToVideo(true, true);
    }
  };

  useEffect(() => {
    shownMidRollBreaksRef.current = new Set();
    firedAudioWatermarkIdxRef.current = new Set();
    isResolvingMidRollRef.current = false;
    activeMidRollAdRef.current = null;
    setActiveMidRollAd(null);
  }, [drama?.id, activeStreamEp, activeAudio]);

  const currentDubbedByCredit =
    (
      (drama?.id ? adConfig?.perSeriesDubbedByMap?.[drama.id] : '') ||
      adConfig?.defaultDubbedByName ||
      'AsiaFlix Prime'
    ).trim() || 'AsiaFlix Prime';
  const activeWatermarkPhrase = activeAudio.includes('Fan')
    ? `Dubbed by ${currentDubbedByCredit}`
    : 'AsiaFlix Prime';

  const isFanDubActiveTrack = activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed';
  const [fanDubWatermarkZone, setFanDubWatermarkZone] = useState<number>(0);

  const viewerWatermarkSessionId = useMemo(() => {
    const seedSource = (vipProfileId || '').trim();
    if (seedSource) {
      let hash = 2166136261;
      for (let i = 0; i < seedSource.length; i++) {
        hash ^= seedSource.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16).toUpperCase().padStart(4, '0').slice(-4);
    }
    try {
      const existing = window.sessionStorage.getItem('afp_wm_sid');
      if (existing && /^[A-Z0-9]{4}$/.test(existing)) return existing;
      const bytes = new Uint8Array(2);
      if (window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        bytes[0] = Math.floor(Math.random() * 256);
        bytes[1] = Math.floor(Math.random() * 256);
      }
      const generated = Array.from(bytes)
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join('');
      window.sessionStorage.setItem('afp_wm_sid', generated);
      return generated;
    } catch {
      return 'A7F2';
    }
  }, [vipProfileId]);

  useEffect(() => {
    if (!isFanDubActiveTrack || !isStreamUnlocked || effectiveCaptureBypass) return;
    const timer = window.setInterval(() => {
      setFanDubWatermarkZone((prev) => (prev + 1) % 4);
    }, 35000);
    return () => window.clearInterval(timer);
  }, [isFanDubActiveTrack, isStreamUnlocked, effectiveCaptureBypass]);

  useEffect(() => {
    if (adConfig?.audioWatermarkEnabled === false) return;
    void prefetchSessionAudioWatermark(activeWatermarkPhrase);
  }, [adConfig?.audioWatermarkEnabled, activeWatermarkPhrase, drama?.id, activeAudio]);

  useEffect(() => {
    if (!isStreamUnlocked) {
      activeMidRollAdRef.current = null;
      setActiveMidRollAd(null);
    }
    if (typeof document !== 'undefined') {
      if (isStreamUnlocked) {
        document.documentElement.dataset.afpPlayerActive = 'true';
      } else {
        delete document.documentElement.dataset.afpPlayerActive;
      }
    }
    return () => {
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.afpPlayerActive;
      }
    };
  }, [isStreamUnlocked]);

  useEffect(() => {
    if (!activeMidRollAd) return;
    firedMidRollEventsRef.current = new Set();
    const adVid = midRollVideoRef.current;
    if (!adVid || !activeMidRollAd.videoUrl) {
      finishOrSkipMidRollAd();
      return;
    }

    if (midRollHlsRef.current) {
      try {
        midRollHlsRef.current.destroy();
      } catch {}
      midRollHlsRef.current = null;
    }

    let cancelled = false;
    setIsMidRollMuted(false);
    adVid.muted = false;

    const startAdPlayback = () => {
      if (cancelled) return;
      adVid.play().catch(() => {
        if (cancelled) return;
        adVid.muted = true;
        setIsMidRollMuted(true);
        adVid.play().catch(() => {
          if (!cancelled) finishOrSkipMidRollAd();
        });
      });
    };

    if (activeMidRollAd.isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      midRollHlsRef.current = hls;
      hls.loadSource(activeMidRollAd.videoUrl);
      hls.attachMedia(adVid);
      hls.on(Hls.Events.MANIFEST_PARSED, startAdPlayback);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data?.fatal && !cancelled) {
          finishOrSkipMidRollAd();
        }
      });
    } else {
      adVid.src = activeMidRollAd.videoUrl;
      startAdPlayback();
    }

    // 3s Watchdog: if video ad creative fails to load/buffer a first frame, auto-resume cleanly
    const loadWatchdog = window.setTimeout(() => {
      if (cancelled) return;
      if (adVid.readyState < 2 && adVid.currentTime <= 0.05) {
        finishOrSkipMidRollAd();
      }
    }, 3000);

    // 4s Stall Watchdog: sample currentTime every 1.5s; auto-skip if frozen at start OR mid-ad
    let lastSampleTime = adVid.currentTime || 0;
    let stalledMs = 0;
    const stallWatchdogId = window.setInterval(() => {
      if (cancelled) return;
      const cur = adVid.currentTime || 0;
      if (Math.abs(cur - lastSampleTime) < 0.05) {
        stalledMs += 1500;
        if (stalledMs >= 4000) {
          finishOrSkipMidRollAd();
        }
      } else {
        lastSampleTime = cur;
        stalledMs = 0;
      }
    }, 1500);

    const timerId = window.setInterval(() => {
      setActiveMidRollAd((prev) => {
        if (!prev) return null;
        const nextElapsed = prev.elapsedSec + 1;
        const nextRemaining = Math.max(0, prev.remainingSec - 1);
        if (prev.remainingSec <= 1 || nextElapsed >= prev.skipAfterSec + 25) {
          window.setTimeout(() => {
            finishOrSkipMidRollAd();
          }, 0);
          return {
            ...prev,
            remainingSec: 0,
            elapsedSec: nextElapsed,
          };
        }
        return {
          ...prev,
          remainingSec: nextRemaining,
          elapsedSec: nextElapsed,
        };
      });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(loadWatchdog);
      window.clearInterval(stallWatchdogId);
      window.clearInterval(timerId);
      if (midRollHlsRef.current) {
        try {
          midRollHlsRef.current.destroy();
        } catch {}
        midRollHlsRef.current = null;
      }
    };
  }, [Boolean(activeMidRollAd), activeMidRollAd?.breakIdx, activeMidRollAd?.videoUrl]);

  const freshRecoveryAttemptedKeyRef = useRef<string>('');
  const midStreamStallRecoveryTimerRef = useRef<number | null>(null);
  const clearMidStreamStallRecoveryTimer = () => {
    if (midStreamStallRecoveryTimerRef.current !== null) {
      window.clearTimeout(midStreamStallRecoveryTimerRef.current);
      midStreamStallRecoveryTimerRef.current = null;
    }
  };

  useEffect(() => {
    autoSwitchAttemptRef.current = 0;
    freshRecoveryAttemptedKeyRef.current = '';
    clearMidStreamStallRecoveryTimer();
    probedAudioTracksRef.current = [];
    setDetectedAudioTracks([]);
    setSelectedEmbeddedTrackIdx(null);
    setProxyAudioTrackParam(null);
  }, [drama?.id, activeStreamEp, activeAudio, activeMirrorIndex]);

  const clearMidBufferTimer = () => {
    if (midBufferTimerRef.current !== null) {
      window.clearTimeout(midBufferTimerRef.current);
      midBufferTimerRef.current = null;
    }
    clearMidStreamStallRecoveryTimer();
  };

  const getBufferedAheadSeconds = (vid: HTMLVideoElement | null): number => {
    if (!vid || !vid.buffered || vid.buffered.length === 0) return 0;
    const t = vid.currentTime || 0;
    for (let i = 0; i < vid.buffered.length; i += 1) {
      const start = vid.buffered.start(i);
      const end = vid.buffered.end(i);
      if (t >= start - 0.25 && t <= end) {
        return Math.max(0, end - t);
      }
    }
    return 0;
  };
  const [fanDubVaultProgress, setFanDubVaultProgress] = useState<{ storedCount: number; totalCues: number }>({
    storedCount: 0,
    totalCues: 0,
  });
  const [isCinematicIntroPlaying, setIsCinematicIntroPlaying] = useState<boolean>(false);
  const isCinematicIntroPlayingRef = useRef<boolean>(false);
  const introAudioRef = useRef<IntroAudioHandle | null>(null);
  const [userMasterVolume, setUserMasterVolume] = useState<number>(1);
  const [userMasterMuted, setUserMasterMuted] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(1);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [audioSyncOffset, setAudioSyncOffset] = useState<number>(0);
  const [forceBuiltinAudio, setForceBuiltinAudio] = useState<boolean>(false);
  const [isExternalAudioConfirmedPlaying, setIsExternalAudioConfirmedPlaying] = useState<boolean>(false);
  const [isAudioCorsFallback, setIsAudioCorsFallback] = useState<boolean>(false);
  const [resolvedExternalAudioSrc, setResolvedExternalAudioSrc] = useState<{
    rawKey: string;
    src: string;
    isHls: boolean;
    resolving: boolean;
  }>({ rawKey: '', src: '', isHls: false, resolving: false });
  const [pendingDownloadPrompt, setPendingDownloadPrompt] = useState<{
    epNum: number;
    rawVideoUrl: string;
    rawAudioUrl?: string;
    rawSubUrl?: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [epLinkCopied, setEpLinkCopied] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [frontSuccess, setFrontSuccess] = useState(false);

  // --- VIP STUDIO DECK & NEXT-GEN PLAYER STATES ---
  const [isStudioToolsOpen, setIsStudioToolsOpen] = useState<boolean>(false);
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTab>('audio');
  const [audioEqMode, setAudioEqMode] = useState<AudioEqMode>('normal');
  const [volumeBoost, setVolumeBoost] = useState<number>(100);
  const [audibleCorsSupported, setAudibleCorsSupported] = useState<boolean>(false);
  const [videoFitMode, setVideoFitMode] = useState<VideoFitMode>('contain');
  const [isAmbilightOn, setIsAmbilightOn] = useState<boolean>(false);
  const [isEyeCareOn, setIsEyeCareOn] = useState<boolean>(false);
  const [isTouchLocked, setIsTouchLocked] = useState<boolean>(false);
  const [touchLockPillFlash, setTouchLockPillFlash] = useState<boolean>(false);
  const [seekRipple, setSeekRipple] = useState<{ side: 'left' | 'right'; nonce: number } | null>(null);

  // Saved Timestamp Auto-Resume
  const [savedDramaProgress, setSavedDramaProgress] = useState<WatchTimestampEntry | null>(() =>
    drama ? getWatchTimestampForDrama(drama.id) : null
  );

  // A-B Looper & Personal Scene Vault
  const [loopPointA, setLoopPointA] = useState<number | null>(null);
  const [loopPointB, setLoopPointB] = useState<number | null>(null);
  const [sceneBookmarks, setSceneBookmarks] = useState<SceneBookmark[]>(() =>
    drama ? getSceneBookmarks(drama.id) : []
  );

  // Multi-Language Subtitles (CC) & Smart Hard-Sub Auto-Blur / Pure Transparent Engine
  const [activeSubLang, setActiveSubLang] = useState<string>(() => {
    const pref = (vipProfileDefaults?.preferredSubLang || '').trim().toLowerCase();
    if (pref === 'off') return 'off';
    if (!pref || pref === 'hinglish' || pref === 'hng') return 'hinglish';
    if (pref === 'hi' || pref === 'hin' || pref === 'hindi') return 'hi';
    return pref;
  });
  const [uploadedSubCues, setUploadedSubCues] = useState<{ label: string; cues: SubtitleCue[] } | null>(null);
  const [parsedSubCues, setParsedSubCues] = useState<Array<{ id: number; start: number; end: number; text: string }>>([]);
  const [activeCue, setActiveCue] = useState<{ id: number; start: number; end: number; text: string } | null>(null);
  const [subBackdropMode, setSubBackdropMode] = useState<'auto' | 'blur' | 'transparent'>('auto');
  const [hasHardcodedSubtitles, setHasHardcodedSubtitles] = useState<boolean>(false);
  const [detectedHardcodedSubs, setDetectedHardcodedSubs] = useState<boolean>(false);
  const [isPlayerControlsActive, setIsPlayerControlsActive] = useState<boolean>(false);
  const [subFontSize, setSubFontSize] = useState<'sm' | 'md' | 'lg' | 'xl'>('md');
  const [subColor, setSubColor] = useState<'white' | 'silver' | 'slate' | 'yellow' | 'cyan' | 'pink'>('white');
  const [subBgStyle, setSubBgStyle] = useState<'off' | 'soft' | 'dark'>('off');
  const [subPosOffset, setSubPosOffset] = useState<'low' | 'mid' | 'high'>('low');
  const [subSyncOffset, setSubSyncOffset] = useState<number>(0);
  const [pinchZoom, setPinchZoom] = useState<number>(1);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const [doubleTapRipple, setDoubleTapRipple] = useState<{ side: 'left' | 'right'; totalSec: number } | null>(null);
  const doubleTapRippleTimerRef = useRef<number | null>(null);
  const doubleTapAccumRef = useRef<{ side: 'left' | 'right'; totalSec: number; lastTs: number }>({
    side: 'right',
    totalSec: 0,
    lastTs: 0,
  });
  const [isSubLoading, setIsSubLoading] = useState<boolean>(false);
  const [isCaptionMenuOpen, setIsCaptionMenuOpen] = useState<boolean>(false);
  const [subLangSearch, setSubLangSearch] = useState<string>('');
  const [secondarySubLangSearch, setSecondarySubLangSearch] = useState<string>('');
  const [bgmMode, setBgmMode] = useState<'keep_bgm' | 'mute_original'>('keep_bgm');
  const [downloadViewMode, setDownloadViewMode] = useState<'rail' | 'grid'>('rail');
  const [isInCaptionGapWatermark, setIsInCaptionGapWatermark] = useState<boolean>(false);
  const [captionShowBrandPrefix, setCaptionShowBrandPrefix] = useState<boolean>(false);
  const activeCueRef = useRef<{ id: number; start: number; end: number; text: string } | null>(null);
  const userManualSubSelectionKeyRef = useRef<string | null>(null);
  const [secondarySubLang, setSecondarySubLang] = useState<string>('off');
  const [parsedSecondarySubCues, setParsedSecondarySubCues] = useState<Array<{ id: number; start: number; end: number; text: string }>>([]);
  const [activeSecondaryCue, setActiveSecondaryCue] = useState<{ id: number; start: number; end: number; text: string } | null>(null);
  const [isSecondarySubLoading, setIsSecondarySubLoading] = useState<boolean>(false);
  const activeSecondaryCueRef = useRef<{ id: number; start: number; end: number; text: string } | null>(null);
  const [activeVideoFilterId, setActiveVideoFilterId] = useState<string>('normal');
  const [videoFilterIntensity, setVideoFilterIntensity] = useState<number>(100);
  const [activeFilterCategory, setActiveFilterCategory] = useState<'All' | VideoFilterCategory>('All');
  const [activeEditProfile, setActiveEditProfile] = useState<VideoEditProfile | null>(null);
  const appInstallEnabled = useAppInstallEnabled();
  const effectivePlaybackRate = Number((playbackSpeed * (activeEditProfile?.speedRate || 1)).toFixed(2));
  const [isFullscreenActive, setIsFullscreenActive] = useState<boolean>(false);
  const [isIosCssFullscreen, setIsIosCssFullscreen] = useState<boolean>(false);
  const [isIosFocusBlackout, setIsIosFocusBlackout] = useState<boolean>(false);
  const [isEmbedLightsOff, setIsEmbedLightsOff] = useState<boolean>(false);
  const [embedPopupShieldOn, setEmbedPopupShieldOn] = useState<boolean>(true);
  const [embedPicturePreset, setEmbedPicturePreset] = useState<'normal' | 'vivid' | 'warm' | 'night'>('normal');
  const [embedFrameZoom, setEmbedFrameZoom] = useState<100 | 108 | 116>(100);
  const [isDevToolsShieldOpen, setIsDevToolsShieldOpen] = useState<boolean>(false);
  const [isScreenCaptureBlurred, setIsScreenCaptureBlurred] = useState<boolean>(false);
  const [isVirtualEnvBlocked, setIsVirtualEnvBlocked] = useState<boolean>(false);
  const [isExtensionShieldActive, setIsExtensionShieldActive] = useState<boolean>(false);
  const [offlineAntiCamPaused, setOfflineAntiCamPaused] = useState<boolean>(false);
  const [dlGateLoadingHost, setDlGateLoadingHost] = useState<'filenext' | 'terabox' | null>(null);
  const [dlGateError, setDlGateError] = useState<string>('');
  const [watermarkPosIdx, setWatermarkPosIdx] = useState<number>(0);
  const activeRotatedTokenRef = useRef<string>('');
  const fanDubBlobUrlRef = useRef<string | null>(null);
  const offlineAntiCamTimerRef = useRef<number | null>(null);
  const virtualEnvLoggedRef = useRef<boolean>(false);
  const extShieldLoggedRef = useRef<boolean>(false);
  const lastPlaybackTimeRef = useRef<number>(0);
  const stallRetryTimerRef = useRef<number | null>(null);
  const stallRetryCountRef = useRef<number>(0);

  // Danmaku Live Hype & Watch Party
  const [isDanmakuOn, setIsDanmakuOn] = useState<boolean>(true);
  const [danmakuCues, setDanmakuCues] = useState<DanmakuCue[]>([]);
  const [floatingDanmaku, setFloatingDanmaku] = useState<Array<{ id: string; text: string; topPct: number }>>([]);
  const [watchPartyRoom, setWatchPartyRoom] = useState<string | null>(initialPartyRoom || null);
  const [partyReactions, setPartyReactions] = useState<Array<{ id: string; emoji: string; leftPct: number }>>([]);

  // Auto-Next 5s Countdown & Sleep Timer
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');

  // Part C: Hype Vibe Meter & Anti-Spoiler Shield
  const [hypeState, setHypeState] = useState(() =>
    drama ? getHypeVotes(drama.id, drama.rating) : { counts: { must_watch: 0, chemistry: 0, mind_blowing: 0, emotional: 0 }, userVoted: { must_watch: false, chemistry: false, mind_blowing: false, emotional: false } }
  );
  const [isAntiSpoilerOn, setIsAntiSpoilerOn] = useState<boolean>(false);
  const [revealedSpoilerEpKeys, setRevealedSpoilerEpKeys] = useState<Record<string, boolean>>({});
  const [showStoryGuide, setShowStoryGuide] = useState<boolean>(false);

  // Mobile (< 1024px) Segmented Tabs, Subtitle Voice Engine, & Black-Key Transparent Logo Watermark
  const [isMobileView, setIsMobileView] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024;
  });
  const [isSubtitleAudioOn, setIsSubtitleAudioOn] = useState<boolean>(false);
  const [activeAiDubTrack, setActiveAiDubTrack] = useState<string | null>(null);
  const [aiDubCues, setAiDubCues] = useState<SubtitleCue[]>([]);
  const [isAiDubLoading, setIsAiDubLoading] = useState<boolean>(false);
  const [voicePersona, setVoicePersona] = useState<VoicePersonaMode>('auto');
  const aiDubBaseCuesCacheRef = useRef<Record<string, SubtitleCue[]>>({});
  const transparentLogoUrl = useTransparentLogo(customLogoUrl || OFFICIAL_LOGO_URL);
  const [asyncResolvedStream, setAsyncResolvedStream] = useState<{
    key: string;
    status: 'idle' | 'loading' | 'ready' | 'iframe' | 'error';
    src: string;
    hlsUrl?: string;
    qualities?: ExtractedQualityStream[];
    provider?: 'archive' | 'okru' | 'vk' | 'telegram';
    errorMsg?: string;
  }>({ key: '', status: 'idle', src: '' });
  const [centerTapFlash, setCenterTapFlash] = useState<'play' | 'pause' | null>(null);
  const centerTapFlashTimerRef = useRef<number | null>(null);
  const [currentVideoTime, setCurrentVideoTime] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [bufferedEnd, setBufferedEnd] = useState<number>(0);
  const [activeHudPopover, setActiveHudPopover] = useState<'none' | 'audio' | 'quality' | 'speed' | 'sleep' | 'filters'>('none');
  const hudControlDeckRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (activeHudPopover === 'none' && !isCaptionMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (hudControlDeckRef.current && !hudControlDeckRef.current.contains(e.target as Node)) {
        setActiveHudPopover('none');
        setIsCaptionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [activeHudPopover, isCaptionMenuOpen]);
  const [hoverSeekInfo, setHoverSeekInfo] = useState<{ pct: number; time: number } | null>(null);
  const [hoverThumbUrl, setHoverThumbUrl] = useState<string | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewHlsRef = useRef<Hls | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewFramesCacheRef = useRef<Record<number, string>>({});
  const previewCorsBlockedRef = useRef<boolean>(false);
  const previewLastSeekMsRef = useRef<number>(0);
  const lastCloudResumeSyncMsRef = useRef<number>(0);
  const [isXrayDismissed, setIsXrayDismissed] = useState<boolean>(false);
  const [isXrayExpandedMobile, setIsXrayExpandedMobile] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  const [episodeMetaMap, setEpisodeMetaMap] = useState<
    Record<number, { title?: string; runtimeMin?: number; summary?: string; stillUrl?: string; rating?: number }>
  >({});
  const [isFollowedSeries, setIsFollowedSeries] = useState<boolean>(() =>
    drama ? isSeriesFollowed(drama.id) : false
  );
  const [isAutoSkipIntro, setIsAutoSkipIntro] = useState<boolean>(() =>
    getAutoSkipIntroPref(vipProfileDefaults?.autoSkipIntro)
  );
  const [sessionDataMb, setSessionDataMb] = useState<number>(0);
  const sessionDataMbRef = useRef<number>(0);
  const lastSessionDataMbCommitMsRef = useRef<number>(0);
  const liveDownlinkMbs = useMemo(() => {
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { downlink?: number } }).connection
        : undefined;
    const rawMbs = Math.max(0.2, (Number(conn?.downlink) || 12.4) / 8);
    if (selectedQuality.includes('360')) {
      return Math.min(0.36, Math.max(0.22, rawMbs * 0.25));
    }
    if (selectedQuality.includes('480')) {
      return Math.min(0.68, Math.max(0.45, rawMbs * 0.45));
    }
    if (selectedQuality.includes('720')) {
      return Math.min(1.4, rawMbs);
    }
    return rawMbs;
  }, [sessionDataMb, activeStreamEp, selectedQuality]);
  const autoSkippedEpKeyRef = useRef<string>('');
  const stageSingleTapTimerRef = useRef<number | null>(null);
  const audioRetryStageRef = useRef<number>(0);
  const hold2xTimerRef = useRef<number | null>(null);
  const hold2xPrevSpeedRef = useRef<number>(1);
  const hold2xActivatedRef = useRef<boolean>(false);
  const [isHolding2x, setIsHolding2x] = useState<boolean>(false);
  const [sleepTimerPausedNotice, setSleepTimerPausedNotice] = useState<boolean>(false);
  const autoNextCancelledForEpRef = useRef<boolean>(false);
  const audioStallTimerRef = useRef<number | null>(null);
  const userPausedRef = useRef<boolean>(false);
  const cushionPausedRef = useRef<boolean>(false);
  const cushionStartedAtRef = useRef<number>(0);
  const abrHoldUntilRef = useRef<number>(0);
  const abrReleaseTimerRef = useRef<number | null>(null);
  const isPreviewAttachedRef = useRef<boolean>(false);
  const hlsStallTimestampsRef = useRef<number[]>([]);
  const audioWatermarkActiveRef = useRef<boolean>(false);
  const [stageBrightness, setStageBrightness] = useState<number>(1);
  const [edgeSwipeHud, setEdgeSwipeHud] = useState<{ type: 'brightness' | 'volume'; valuePct: number } | null>(null);
  const edgeSwipeHudTimerRef = useRef<number | null>(null);
  const edgeSwipeStartRef = useRef<{
    x: number;
    y: number;
    zone: 'left' | 'right' | 'center';
    height: number;
    initialBrightness: number;
    initialVolume: number;
    active: boolean;
  } | null>(null);

  // Flagship OTT Features 1-6 States
  const [offlineItems, setOfflineItems] = useState<OfflineVaultItem[]>(() => getOfflineDownloadsSync());
  const [downloadProgressMap, setDownloadProgressMap] = useState<Record<string, number>>({});
  const [isCaptureQuotaOpen, setIsCaptureQuotaOpen] = useState<boolean>(false);
  const [activeTransferMap, setActiveTransferMap] = useState<Record<string, OfflineDownloadProgressState>>(() =>
    Object.fromEntries(getActiveOfflineTransfers().map((t) => [t.key, t]))
  );
  const [offlinePlayableUrls, setOfflinePlayableUrls] = useState<{
    key: string;
    videoUrl: string;
    audioUrl?: string;
  } | null>(null);
  const [isTrailerModalOpen, setIsTrailerModalOpen] = useState(false);
  const [heroTrailer, setHeroTrailer] = useState<ResolvedTrailer | null>(null);
  const [heroOkRuStream, setHeroOkRuStream] = useState<NativeOkRuTrailerStream | null>(null);
  const [isHeroTrailerMuted, setIsHeroTrailerMuted] = useState<boolean>(true);
  const [isHeroTrailerDismissed, setIsHeroTrailerDismissed] = useState<boolean>(false);
  const heroTrailerVideoRef = useRef<HTMLVideoElement | null>(null);
  const seekWatchdogTimerRef = useRef<number | null>(null);
  const hasManualSeriesTrailer = hasManualTrailer(drama?.trailerUrl);

  // Auto-resolve ONLY manual OK.ru / direct MP4 inline hero trailer (muted by default)
  useEffect(() => {
    if (!drama) return;
    setHeroTrailer(null);
    setHeroOkRuStream(null);
    setIsHeroTrailerMuted(true);
    setIsHeroTrailerDismissed(false);

    if (!hasManualSeriesTrailer) return;

    let cancelled = false;
    const dramaIsMovie = isMovieContent(drama);
    resolveSeriesTrailer({
      title: drama.title,
      year: drama.releaseYear,
      isMovie: dramaIsMovie,
      category: drama.category,
      sheetTrailerUrl: drama.trailerUrl,
    })
      .then(async (res) => {
        if (cancelled || !res.trailer) return;
        if (res.trailer.kind === 'okru') {
          const native = await resolveOkRuTrailerNativeUrl(res.trailer.watchUrl);
          if (cancelled || !native) return;
          setHeroOkRuStream(native);
          setHeroTrailer(res.trailer);
          return;
        }
        if (res.trailer.kind === 'mp4') {
          setHeroTrailer(res.trailer);
        }
      })
      .catch(() => {
        // Keep static hero artwork silently on any failure
      });

    return () => {
      cancelled = true;
    };
  }, [drama?.id, drama?.trailerUrl, drama?.title, drama?.releaseYear, drama?.category, drama, hasManualSeriesTrailer]);

  const shouldShowInlineHeroTrailer =
    !isStreamUnlocked &&
    activeStreamEp === null &&
    !isMiniPlayer &&
    !isTrailerModalOpen &&
    !isHeroTrailerDismissed &&
    Boolean(
      heroTrailer &&
        ((heroTrailer.kind === 'okru' && heroOkRuStream?.url) ||
          (heroTrailer.kind === 'mp4' && heroTrailer.embedUrl))
    );

  // Pause & release native hero trailer immediately when unlocking stream / opening full player / lightbox
  useEffect(() => {
    if (!shouldShowInlineHeroTrailer) {
      const vid = heroTrailerVideoRef.current;
      if (vid) {
        try {
          vid.pause();
        } catch {}
      }
      if (!isHeroTrailerMuted) {
        setIsHeroTrailerMuted(true);
      }
    }
  }, [shouldShowInlineHeroTrailer, isHeroTrailerMuted]);

  // Attach HLS.js if OK.ru or direct media URL returns an HLS playlist
  useEffect(() => {
    if (!shouldShowInlineHeroTrailer) return;
    const videoEl = heroTrailerVideoRef.current;
    if (!videoEl) return;

    const hlsUrl =
      heroTrailer?.kind === 'okru' && heroOkRuStream?.isHls
        ? heroOkRuStream.url
        : heroTrailer?.kind === 'mp4' && heroTrailer.embedUrl && /\.m3u8(\?|$|#)/i.test(heroTrailer.embedUrl)
        ? heroTrailer.embedUrl
        : null;
    if (!hlsUrl) return;

    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = hlsUrl;
      videoEl.muted = isHeroTrailerMuted;
      videoEl.play().catch(() => {});
      return;
    }
    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(hlsUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoEl.muted = isHeroTrailerMuted;
        videoEl.play().catch(() => {});
      });
      return () => {
        hls.destroy();
      };
    }
  }, [shouldShowInlineHeroTrailer, heroTrailer, heroOkRuStream, isHeroTrailerMuted]);

  const toggleHeroTrailerMute = () => {
    const nextMuted = !isHeroTrailerMuted;
    setIsHeroTrailerMuted(nextMuted);

    const vid = heroTrailerVideoRef.current;
    if (vid) {
      try {
        vid.muted = nextMuted;
        vid.play().catch(() => {});
      } catch {}
    }
  };

  const renderInlineHeroTrailerOverlay = () => {
    if (!drama || !heroTrailer || !hasManualSeriesTrailer) return null;
    const hasPlayableTrailer =
      (heroTrailer.kind === 'okru' && Boolean(heroOkRuStream?.url)) ||
      (heroTrailer.kind === 'mp4' && Boolean(heroTrailer.embedUrl));
    if (!hasPlayableTrailer || isStreamUnlocked || activeStreamEp !== null || isMiniPlayer) return null;

    if (isHeroTrailerDismissed) {
      return (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsHeroTrailerMuted(true);
              setIsHeroTrailerDismissed(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold shadow-lg cursor-pointer transition-all"
          >
            <Play className="w-3 h-3 fill-white" />
            <span>Preview</span>
          </button>
        </div>
      );
    }

    return (
      <>
        {shouldShowInlineHeroTrailer && (
          <div className="absolute inset-0 z-10 overflow-hidden bg-black">
            {heroTrailer.kind === 'okru' && heroOkRuStream ? (
              <video
                ref={heroTrailerVideoRef}
                src={heroOkRuStream.isHls ? undefined : heroOkRuStream.url}
                poster={activeHeroArtworkSrc || undefined}
                autoPlay
                muted={isHeroTrailerMuted}
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : heroTrailer.kind === 'mp4' && heroTrailer.embedUrl ? (
              <video
                ref={heroTrailerVideoRef}
                src={/\.m3u8(\?|$|#)/i.test(heroTrailer.embedUrl) ? undefined : heroTrailer.embedUrl}
                poster={activeHeroArtworkSrc || undefined}
                autoPlay
                muted={isHeroTrailerMuted}
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : null}
          </div>
        )}

        {/* Bottom gradient veil so pills and metadata always read crisply */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 sm:h-20 z-10 bg-gradient-to-t from-[#07070c] via-[#07070c]/55 to-transparent" />

        {/* Sleek obsidian glass bottom-left AsiaFlix PRIME Trailer lockup */}
        <div className="pointer-events-none absolute bottom-2 left-2 sm:bottom-3 sm:left-3 z-20 max-w-[56%] sm:max-w-[60%] px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-black/60 backdrop-blur-xl border border-white/15 shadow-lg flex items-center gap-1 sm:gap-1.5 text-[9.5px] sm:text-[10.5px] font-bold tracking-wide text-white/95">
          <span className="w-1.5 h-1.5 rounded-full bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.9)] shrink-0" />
          <span className="truncate flex items-center gap-1 sm:gap-1.5">
            <span className="font-extrabold">AsiaFlix</span>
            <span className="px-1 py-[1px] rounded bg-[#e50914] text-white text-[7.5px] sm:text-[8px] font-black uppercase tracking-wider leading-tight">
              PRIME
            </span>
            <span className="text-white/80 font-semibold">Trailer</span>
          </span>
        </div>

        {/* Sleek bottom-right floating control pill: Sound On/Off, Fullscreen, Poster */}
        <div className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 z-20 flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleHeroTrailerMute();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/25 text-white text-[9.5px] sm:text-[11px] font-bold shadow-lg cursor-pointer transition-all"
            aria-label={isHeroTrailerMuted ? 'Turn trailer sound on' : 'Mute trailer'}
          >
            {isHeroTrailerMuted ? (
              <>
                <VolumeX className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300" />
                <span className="hidden sm:inline">Sound Off</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-300" />
                <span className="hidden sm:inline">Sound On</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsHeroTrailerMuted(true);
              setIsTrailerModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/20 text-white text-[9.5px] sm:text-[11px] font-bold shadow-lg cursor-pointer transition-all"
            aria-label="Open Fullscreen Trailer"
            title="Fullscreen Trailer"
          >
            <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Fullscreen</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsHeroTrailerMuted(true);
              setIsHeroTrailerDismissed(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-full bg-black/60 hover:bg-black/85 backdrop-blur-md border border-white/15 text-zinc-200 hover:text-white text-[9.5px] sm:text-[10.5px] font-bold shadow-lg cursor-pointer transition-all"
            aria-label="Show static poster"
            title="Show Poster"
          >
            <span>Poster</span>
          </button>
        </div>
      </>
    );
  };
  const [activeActorModal, setActiveActorModal] = useState<{
    name: string;
    roleLabel?: string;
    character?: string;
    loading: boolean;
    profile: ActorWikiProfile | null;
  } | null>(null);
  const [detailSubView, setDetailSubView] = useState<'main' | 'cast-directory' | 'actor-profile' | 'director-profile'>('main');
  const [castDirFilter, setCastDirFilter] = useState<'all' | 'lead' | 'supporting' | 'crew'>('all');
  const [selectedDirector, setSelectedDirector] = useState<DirectorProfile | null>(null);
  const [directorPhotoUrl, setDirectorPhotoUrl] = useState<string | null>(null);
  const [isAboutExpanded, setIsAboutExpanded] = useState<boolean>(false);
  const [activeDetailNav, setActiveDetailNav] = useState<'about' | 'cast' | 'director' | 'episodes' | 'download' | 'similar'>('about');
  const [wikiDetails, setWikiDetails] = useState<DramaWikiDetails | null>(null);
  const [wikiLoading, setWikiLoading] = useState<boolean>(false);
  const [castPhotoMap, setCastPhotoMap] = useState<Record<string, string | null>>({});
  const [isReminded, setIsReminded] = useState<boolean>(() => (drama ? isDramaReminded(drama.id) : false));
  const [miniPlayerOffset, setMiniPlayerOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const miniDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (!drama) return;
    setIsFollowedSeries(isSeriesFollowed(drama.id));
    markFollowedSeriesSeen(drama.id, drama.episodes?.length || 0);
    if (activeUserEmail) {
      void saveUserOttSyncToSupabase(activeUserEmail, {
        followedSeriesMap: getFollowedSeriesMap(),
      });
    }
    const onFollowChanged = () => setIsFollowedSeries(isSeriesFollowed(drama.id));
    window.addEventListener(FOLLOWED_SERIES_UPDATED_EVENT, onFollowChanged);
    return () => window.removeEventListener(FOLLOWED_SERIES_UPDATED_EVENT, onFollowChanged);
  }, [drama?.id, drama?.episodes?.length, activeUserEmail]);

  const [episodeSectionMode, setEpisodeSectionMode] = useState<'watch' | 'download'>('watch');
  const [pendingMovieDirectDownload, setPendingMovieDirectDownload] = useState<boolean>(false);
  const [showBingePlanner, setShowBingePlanner] = useState<boolean>(false);
  const [isFallbackIframeLoading, setIsFallbackIframeLoading] = useState<boolean>(true);
  const watchStreakTriggeredSessionRef = useRef<string | null>(null);
  const activeWatchSecondsStreakRef = useRef<number>(0);
  const [ambilightRgb, setAmbilightRgb] = useState<string>('229, 9, 20');
  const ambilightCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!drama) {
      setEpisodeMetaMap({});
      return;
    }
    const isMovieTitle = isMovieContent(drama);
    const cacheKey = `${drama.id}::S${selectedSeason}`;
    try {
      const rawCache = localStorage.getItem('asiaflix_ep_meta_cache_v1');
      if (rawCache) {
        const parsedCache = JSON.parse(rawCache);
        const cachedEntry = parsedCache?.[cacheKey];
        if (cachedEntry && cachedEntry.fetchedAt && Date.now() - cachedEntry.fetchedAt < 24 * 60 * 60 * 1000) {
          setEpisodeMetaMap(isMovieTitle ? {} : cachedEntry.episodes || {});
          return;
        }
      }
    } catch {}

    let cancelled = false;
    const yearParam = (drama.releaseYear || '').toString().trim();
    fetch(
      `/api/episode-meta?title=${encodeURIComponent(drama.title)}&year=${encodeURIComponent(yearParam)}&season=${selectedSeason}&type=${isMovieTitle ? 'movie' : 'tv'}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.episodes && !isMovieTitle) {
          setEpisodeMetaMap(data.episodes);
          try {
            const rawCache = localStorage.getItem('asiaflix_ep_meta_cache_v1');
            const parsedCache = rawCache ? JSON.parse(rawCache) : {};
            parsedCache[cacheKey] = {
              fetchedAt: Date.now(),
              episodes: data.episodes,
            };
            localStorage.setItem('asiaflix_ep_meta_cache_v1', JSON.stringify(parsedCache));
          } catch {}
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [drama?.id, drama?.title, drama?.releaseYear, selectedSeason]);

  useEffect(() => {
    const checkViewport = () => {
      setIsMobileView(window.innerWidth < 1024);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, []);

  const showHudFeedback = (msg: string) => {
    setHudToast(msg);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudToast(null);
    }, 1800);
  };

  // Sync saved watch progress on mount / update
  useEffect(() => {
    if (!drama) return;
    setSavedDramaProgress(getWatchTimestampForDrama(drama.id));
    setSceneBookmarks(getSceneBookmarks(drama.id));
    setHypeState(getHypeVotes(drama.id, drama.rating));
    const syncTs = () => setSavedDramaProgress(getWatchTimestampForDrama(drama.id));
    window.addEventListener(TIMESTAMPS_UPDATED_EVENT, syncTs);
    return () => window.removeEventListener(TIMESTAMPS_UPDATED_EVENT, syncTs);
  }, [drama?.id]);

  // Reset server mirror index, embed notice & video overlay state whenever episode or drama changes
  useEffect(() => {
    setActiveMirrorIndex(0);
    setIframeControlNotice(false);
    setIsVideoPlaying(false);
    setIsVideoLoading(true);
    setIsFallbackIframeLoading(true);
    setIsIosFocusBlackout(false);
    setVideoPlaybackError(null);
    setIsVideoFrameReady(false);
    activeWatchSecondsStreakRef.current = 0;
    hasPlaybackStartedRef.current = false;
    bufferingPausedRef.current = false;
    cushionPausedRef.current = false;
    cushionStartedAtRef.current = 0;
    abrHoldUntilRef.current = 0;
    if (abrReleaseTimerRef.current !== null) {
      window.clearTimeout(abrReleaseTimerRef.current);
      abrReleaseTimerRef.current = null;
    }
    setHasPlaybackStarted(false);
    clearMidBufferTimer();
    setIsMidStreamBuffering(false);
    setForceBuiltinAudio(false);
    setIsAudioCorsFallback(false);
    setCurrentVideoTime(0);
    setVideoDuration(0);
    setBufferedEnd(0);
    setActiveHudPopover('none');
    setHoverSeekInfo(null);
    setHoverThumbUrl(null);
    previewFramesCacheRef.current = {};
    previewCorsBlockedRef.current = false;
    setIsXrayDismissed(false);
    audioRetryStageRef.current = 0;
    setIsHolding2x(false);
    hold2xActivatedRef.current = false;
    setSleepTimerPausedNotice(false);
    autoNextCancelledForEpRef.current = false;
    setLoopPointA(null);
    setLoopPointB(null);
    setAutoNextCountdown(null);
    setFloatingDanmaku([]);
    setActiveCue(null);
    setActiveSecondaryCue(null);
    setIsInCaptionGapWatermark(false);
    setCaptionShowBrandPrefix(false);
    activeCueRef.current = null;
    activeSecondaryCueRef.current = null;
    setDetectedHardcodedSubs(false);
    hardSubCorsBlockedRef.current = false;
    seenCulturalTermsRef.current.clear();
    setCulturalLensToast(null);
    if (culturalLensTimerRef.current !== null) {
      window.clearTimeout(culturalLensTimerRef.current);
      culturalLensTimerRef.current = null;
    }
    lastPlaybackTickMsRef.current = null;
    if (drama && activeStreamEp !== null) {
      setDanmakuCues(getDanmakuCues(drama.id, activeStreamEp));
    } else {
      setDanmakuCues([]);
    }
  }, [activeStreamEp, drama?.id]);

  // Reset mirror & custom audio override when switching audio tracks without dropping playback if same video source
  useEffect(() => {
    setActiveMirrorIndex(0);
    setIframeControlNotice(false);
    setForceBuiltinAudio(false);
    setIsExternalAudioConfirmedPlaying(false);
    audioRetryStageRef.current = 0;
  }, [activeAudio]);

  // Synchronize activeAudio & reset/auto-open player from deep link when drama or initialEpisode changes
  useEffect(() => {
    setActiveMirrorIndex(0);
    setIsLightsOff(false);
    setIsTheaterMode(false);
    setIsCinemaFocusMode(false);
    setCinemaAspectFraming('16:9');
    setHoveredCurveEp(null);
    seenCulturalTermsRef.current.clear();
    setCulturalLensToast(null);
    setPlaybackSpeed(1);
    const navConn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
        : undefined;
    const isSlowNet = Boolean(
      navConn?.saveData ||
        navConn?.effectiveType === '2g' ||
        navConn?.effectiveType === '3g' ||
        navConn?.effectiveType === 'slow-2g'
    );
    setSelectedQuality(vipProfileDefaults?.dataSaverDefault || isSlowNet ? '480p Saver' : 'Auto (Recommended)');
    setStreamReloadNonce(0);
    setHudToast(null);
    setIframeControlNotice(false);
    setIsVideoPlaying(false);
    setIsVideoLoading(true);
    setVideoPlaybackError(null);
    setIsVideoFrameReady(false);
    hasPlaybackStartedRef.current = false;
    bufferingPausedRef.current = false;
    cushionPausedRef.current = false;
    cushionStartedAtRef.current = 0;
    abrHoldUntilRef.current = 0;
    if (abrReleaseTimerRef.current !== null) {
      window.clearTimeout(abrReleaseTimerRef.current);
      abrReleaseTimerRef.current = null;
    }
    setHasPlaybackStarted(false);
    clearMidBufferTimer();
    setIsMidStreamBuffering(false);
    setIsCaptionMenuOpen(false);
    setActiveHudPopover('none');
    setCurrentVideoTime(0);
    setVideoDuration(0);
    setBufferedEnd(0);
    audioRetryStageRef.current = 0;
    setIsHolding2x(false);
    hold2xActivatedRef.current = false;
    setSleepTimerPausedNotice(false);
    autoNextCancelledForEpRef.current = false;
    isCinematicIntroPlayingRef.current = false;
    setIsCinematicIntroPlaying(false);
    if (introAudioRef.current) {
      introAudioRef.current.stop();
      introAudioRef.current = null;
    }
    setAudioSyncOffset(0);
    setUserMasterVolume(1);
    setUserMasterMuted(false);
    setAudioVolume(1);
    setIsAudioMuted(false);
    setForceBuiltinAudio(false);
    setIsExternalAudioConfirmedPlaying(false);
    setIsAudioCorsFallback(false);
    setIsTouchLocked(false);
    setLoopPointA(null);
    setLoopPointB(null);
    setAutoNextCountdown(null);
    setWatchPartyRoom(initialPartyRoom || null);
    setSelectedSeason(drama?.seasonNumber || availableSeasonsList[0] || 1);
    const rawPrefSub = (vipProfileDefaults?.preferredSubLang || '').trim().toLowerCase();
    setActiveSubLang(
      rawPrefSub === 'off'
        ? 'off'
        : !rawPrefSub || rawPrefSub === 'hinglish' || rawPrefSub === 'hng'
        ? 'hinglish'
        : rawPrefSub === 'hi' || rawPrefSub === 'hin' || rawPrefSub === 'hindi'
        ? 'hi'
        : rawPrefSub
    );
    setParsedSubCues([]);
    setActiveCue(null);
    activeCueRef.current = null;
    setDetectedHardcodedSubs(false);
    hardSubCorsBlockedRef.current = false;
    setUploadedSubCues(null);
    setActiveAiDubTrack(null);
    setAiDubCues([]);
    setIsAiDubLoading(false);
    setIsSubtitleAudioOn(false);
    voiceEngineRef.current?.disable();
    setRevealedSpoilerEpKeys({});
    userPausedRef.current = false;
    if (audioStallTimerRef.current) {
      window.clearTimeout(audioStallTimerRef.current);
      audioStallTimerRef.current = null;
    }
    const queryTimeSec =
      typeof window !== 'undefined'
        ? Number.parseInt(new URLSearchParams(window.location.search).get('t') || '', 10)
        : 0;
    const resolvedInitTimestamp =
      initialTimestamp && initialTimestamp > 0
        ? initialTimestamp
        : Number.isFinite(queryTimeSec) && queryTimeSec > 0
        ? queryTimeSec
        : 0;
    pendingRestoreTimeRef.current =
      resolvedInitTimestamp > 0 ? { time: resolvedInitTimestamp, shouldPlay: true } : null;

    if (!drama) {
      setActiveStreamEp(null);
      setIsStreamUnlocked(false);
      return;
    }

    const pickPreferredTrackForEp = (targetEp: number | null): AudioType => {
      const tracksOrder: AudioType[] = ['Hindi Dubbed', 'Hindi Fan Dubbed', 'Original / Eng Sub'];
      if (targetEp !== null) {
        const matchTrack = tracksOrder.find((tr) =>
          getStreamableEpisodesForTrack(tr).some((e) => e.epNum === targetEp)
        );
        if (matchTrack) return matchTrack;
      }
      if (
        audioLinkMap['Hindi Dubbed']?.startsWith('http') ||
        getStreamableEpisodesForTrack('Hindi Dubbed').length > 0
      ) {
        return 'Hindi Dubbed';
      }
      if (
        audioLinkMap['Hindi Fan Dubbed']?.startsWith('http') ||
        getStreamableEpisodesForTrack('Hindi Fan Dubbed').length > 0
      ) {
        return 'Hindi Fan Dubbed';
      }
      if (
        audioLinkMap['Original / Eng Sub']?.startsWith('http') ||
        getStreamableEpisodesForTrack('Original / Eng Sub').length > 0
      ) {
        return 'Original / Eng Sub';
      }
      return availableTrackList[0] || 'Hindi Dubbed';
    };

    type ModalSubstate = {
      dramaId?: string;
      activeAudio?: AudioType;
      activeTab?: 'watch' | 'download';
      activeStreamEp?: number | null;
      scrollTop?: number;
      ts?: number;
    };
    let savedSubstate: ModalSubstate | null = null;
    try {
      const rawSub = localStorage.getItem('afp_modal_substate_v1');
      if (rawSub) {
        const parsedSub = JSON.parse(rawSub) as ModalSubstate | null;
        if (
          parsedSub &&
          parsedSub.dramaId === drama.id &&
          typeof parsedSub.ts === 'number' &&
          Date.now() - parsedSub.ts <= 60 * 60 * 1000
        ) {
          savedSubstate = parsedSub;
        }
      }
    } catch {
      // ignore storage errors
    }

    const chosenTrack = initialTrack || savedSubstate?.activeAudio || pickPreferredTrackForEp(initialEpisode);
    setActiveAudio(chosenTrack);

    if (savedSubstate?.activeTab === 'watch' || savedSubstate?.activeTab === 'download') {
      setEpisodeSectionMode(savedSubstate.activeTab);
    }

    if (initialEpisode !== null && initialEpisode !== undefined) {
      setActiveStreamEp(initialEpisode);
      setIsStreamUnlocked(true);
    } else if (initialTimestamp && initialTimestamp > 0) {
      const fallbackEp = getStreamableEpisodesForTrack(chosenTrack)[0]?.epNum ?? 1;
      setActiveStreamEp(fallbackEp);
      setIsStreamUnlocked(true);
    } else if (typeof savedSubstate?.activeStreamEp === 'number') {
      setActiveStreamEp(savedSubstate.activeStreamEp);
      setIsStreamUnlocked(true);
    } else {
      setActiveStreamEp(null);
      setIsStreamUnlocked(false);
    }

    if (typeof savedSubstate?.scrollTop === 'number' && savedSubstate.scrollTop > 40) {
      const targetTop = savedSubstate.scrollTop;
      window.setTimeout(() => {
        window.requestAnimationFrame(() => {
          try {
            modalScrollRef.current?.scrollTo({ top: targetTop, behavior: 'auto' });
          } catch {}
        });
      }, 120);
    }
    prevInitialEpisodeRef.current = initialEpisode;
  }, [drama?.id]);

  // Persist modal substate (audio track, Watch/Download tab, active episode, scrollTop) for 60 min across ad tab switches
  useEffect(() => {
    if (!drama?.id || typeof window === 'undefined') return;
    let scrollTimer: number | null = null;
    const writeSubstate = () => {
      try {
        localStorage.setItem(
          'afp_modal_substate_v1',
          JSON.stringify({
            dramaId: drama.id,
            activeAudio,
            activeTab: episodeSectionMode,
            activeStreamEp,
            scrollTop: modalScrollRef.current?.scrollTop || 0,
            ts: Date.now(),
          })
        );
      } catch {}
    };
    writeSubstate();

    const scrollEl = modalScrollRef.current;
    const onScroll = () => {
      if (scrollTimer !== null) return;
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        writeSubstate();
      }, 220);
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') writeSubstate();
    };
    scrollEl?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', writeSubstate);
    window.addEventListener('blur', writeSubstate);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollEl?.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', writeSubstate);
      window.removeEventListener('blur', writeSubstate);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [drama?.id, activeAudio, episodeSectionMode, activeStreamEp]);

  // Sync deep-link initialEpisode changes on browser Back/Forward (popstate)
  useEffect(() => {
    if (!drama) return;
    if (prevInitialEpisodeRef.current === initialEpisode) return;
    prevInitialEpisodeRef.current = initialEpisode;

    if (initialEpisode !== null && initialEpisode !== undefined) {
      const tracksOrder: AudioType[] = ['Hindi Dubbed', 'Hindi Fan Dubbed', 'Original / Eng Sub'];
      const matchTrack = tracksOrder.find((tr) =>
        getStreamableEpisodesForTrack(tr).some((e) => e.epNum === initialEpisode)
      );
      if (matchTrack) setActiveAudio(matchTrack);
      setActiveStreamEp(initialEpisode);
      setIsStreamUnlocked(true);
    } else {
      if (audioRef.current) audioRef.current.pause();
      setActiveStreamEp(null);
      setIsStreamUnlocked(false);
    }
  }, [initialEpisode, drama?.id]);

  // Apply playbackRate to native <video> & synced <audio> whenever speed or active video changes
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = effectivePlaybackRate;
    }
    if (audioRef.current) {
      audioRef.current.playbackRate = effectivePlaybackRate;
    }
  }, [effectivePlaybackRate, activeStreamEp, activeAudio, isStreamUnlocked, streamReloadNonce, activeMirrorIndex]);

  // Keep SubtitleVoiceEngine & active visual cue synced whenever parsed/translated/AI-dub cues update
  const activeVoiceCues = activeAiDubTrack ? aiDubCues : parsedSubCues;

  useEffect(() => {
    const engine = voiceEngineRef.current;
    const tNow = videoRef.current?.currentTime ?? 0;
    if (activeSubLang !== 'off' && parsedSubCues.length > 0) {
      const idxNow = parsedSubCues.findIndex((c) => tNow >= c.start && tNow <= c.end);
      const cueNow = idxNow >= 0 ? parsedSubCues[idxNow] : null;
      activeCueRef.current = cueNow;
      setActiveCue(cueNow);
    } else {
      activeCueRef.current = null;
      setActiveCue(null);
    }
    if (!engine) return;
    if (drama?.id) {
      const epForSub = activeStreamEp || 1;
      const matchedEpForVault =
        drama.episodes.find(
          (ep) =>
            extractNumericEp(ep.episodeNumber) === epForSub &&
            (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason)
        ) || drama.episodes.find((ep) => extractNumericEp(ep.episodeNumber) === epForSub);
      const activeSubUrlForVault =
        matchedEpForVault?.subtitles?.[activeSubLang]?.url ||
        (activeSubLang === 'hinglish' ? matchedEpForVault?.subtitles?.['hi']?.url : undefined) ||
        matchedEpForVault?.subtitleLink ||
        matchedEpForVault?.subtitleTracks?.[0]?.url ||
        '';
      engine.setEpisodeVaultContext(drama.id, epForSub, activeSubUrlForVault, selectedSeason);
    }
    engine.setCues(activeVoiceCues);
    if (isSubtitleAudioOn && activeVoiceCues.length > 0 && (Boolean(activeAiDubTrack) || activeSubLang !== 'off')) {
      const idx = activeVoiceCues.findIndex((c) => tNow >= c.start && tNow <= c.end);
      const upcoming = idx >= 0 ? idx : activeVoiceCues.findIndex((c) => c.start > tNow);
      engine.enable(idx, upcoming, videoRef.current ? videoRef.current.paused : true);
    }
  }, [parsedSubCues, aiDubCues, activeSubLang, activeAiDubTrack, isSubtitleAudioOn, drama?.id, activeStreamEp, selectedSeason]);

  useEffect(() => {
    const engine = voiceEngineRef.current;
    if (!engine) return;
    return engine.onVaultProgress(setFanDubVaultProgress);
  }, []);

  // Sync live AsiaFlix Edits profile for current drama/episode & render live Delogo canvas overlay
  useEffect(() => {
    if (!drama) {
      setActiveEditProfile(null);
      return;
    }
    const itemId =
      activeStreamEp !== null && !isMovieContent(drama)
        ? `${drama.id}::ep${activeStreamEp}`
        : `${drama.id}::movie`;
    const refreshEdit = () => {
      setActiveEditProfile(getVideoEditForItem(itemId));
    };
    refreshEdit();
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, refreshEdit);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, refreshEdit);
  }, [drama?.id, activeStreamEp]);

  useEffect(() => {
    const syncTransfers = () =>
      setActiveTransferMap(Object.fromEntries(getActiveOfflineTransfers().map((t) => [t.key, t])));
    window.addEventListener(OFFLINE_ACTIVE_PROGRESS_EVENT, syncTransfers);
    return () => window.removeEventListener(OFFLINE_ACTIVE_PROGRESS_EVENT, syncTransfers);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const docWithWebkit = document as Document & { webkitFullscreenElement?: Element | null };
      const fs = Boolean(document.fullscreenElement || docWithWebkit.webkitFullscreenElement);
      setIsFullscreenActive(fs);
      if (!fs) {
        try {
          (screen.orientation as { unlock?: () => void })?.unlock?.();
        } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    try {
      (window as any).AsiaFlixNative?.setVideoPlaying?.(Boolean(isVideoPlaying));
    } catch {}
    return () => {
      try {
        (window as any).AsiaFlixNative?.setVideoPlaying?.(false);
      } catch {}
    };
  }, [isVideoPlaying]);

  useEffect(() => {
    const masks = activeEditProfile?.watermarkRemovalMasks;
    if (!masks || masks.length === 0 || !isStreamUnlocked) {
      if (delogoCanvasRef.current) {
        const ctx = delogoCanvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, delogoCanvasRef.current.width, delogoCanvasRef.current.height);
      }
      return;
    }
    let rafId = 0;
    let lastPaint = 0;
    const tick = (ts: number) => {
      if (ts - lastPaint >= 90) {
        lastPaint = ts;
        paintDelogoOverlay(delogoCanvasRef.current, videoRef.current, masks);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeEditProfile?.watermarkRemovalMasks, isStreamUnlocked, activeStreamEp]);

  // Keep ref in sync with state
  useEffect(() => {
    isMidStreamBufferingRef.current = isMidStreamBuffering;
  }, [isMidStreamBuffering]);

  // Network-adaptive Loading 1%..100% progress sweep + 250ms watchdog to immediately clear stuck Loading overlays once playing
  useEffect(() => {
    if (!isVideoLoading && !isMidStreamBuffering) {
      setLoadPercent(100);
      return;
    }
    setLoadPercent((p) => (p >= 98 ? 1 : Math.max(1, p)));
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { downlink?: number } }).connection
        : undefined;
    const downlink = Number(conn?.downlink) || 5;
    const stepMs = downlink >= 10 ? 90 : downlink >= 4 ? 140 : 220;
    const stepSize = downlink >= 10 ? 6 : downlink >= 4 ? 4 : 2;
    const timer = window.setInterval(() => {
      setLoadPercent((prev) => (prev >= 94 ? 94 : Math.min(94, prev + stepSize)));
    }, stepMs);
    const watchdog = window.setInterval(() => {
      const vid = videoRef.current;
      if (!vid || vid.ended || isCinematicIntroPlayingRef.current) return;

      if (cushionPausedRef.current) {
        const ahead = getBufferedAheadSeconds(vid);
        const targetCushionSec = isMobileView ? 6 : 8;
        const nearEnd =
          Number.isFinite(vid.duration) &&
          vid.duration > 0 &&
          vid.duration - vid.currentTime <= targetCushionSec + 1;
        const waitedMs = Date.now() - cushionStartedAtRef.current;
        if (ahead >= targetCushionSec || nearEnd || (waitedMs >= 6500 && vid.readyState >= 3)) {
          cushionPausedRef.current = false;
          cushionStartedAtRef.current = 0;
          if (midBufferTimerRef.current !== null) {
            window.clearTimeout(midBufferTimerRef.current);
            midBufferTimerRef.current = null;
          }
          clearMidStreamStallRecoveryTimer();
          isMidStreamBufferingRef.current = false;
          setLoadPercent(100);
          setIsVideoLoading(false);
          setIsMidStreamBuffering(false);
          setIsVideoFrameReady(true);
          if (!userPausedRef.current) {
            vid.play().catch(() => {});
            syncAudioToVideo(true, false);
          }
        }
        return;
      }

      if (bufferingPausedRef.current && vid.readyState >= 2) {
        const waitedForAudioMs = bufferingPausedStartedAtRef.current
          ? Date.now() - bufferingPausedStartedAtRef.current
          : 0;
        const aud = audioRef.current;
        if (
          !isExternalAudioActive ||
          !aud ||
          aud.readyState >= 2 ||
          waitedForAudioMs > 4000
        ) {
          bufferingPausedRef.current = false;
          bufferingPausedStartedAtRef.current = 0;
          isMidStreamBufferingRef.current = false;
          if (midBufferTimerRef.current !== null) {
            window.clearTimeout(midBufferTimerRef.current);
            midBufferTimerRef.current = null;
          }
          clearMidStreamStallRecoveryTimer();
          setLoadPercent(100);
          setIsMidStreamBuffering(false);
          setIsVideoLoading(false);
          setIsVideoFrameReady(true);
          if (!userPausedRef.current) {
            vid.play().catch(() => {});
            syncAudioToVideo(true, false);
          }
          return;
        }
      }

      if (
        vid.readyState >= 3 &&
        vid.paused &&
        !hasPlaybackStartedRef.current &&
        !bufferingPausedRef.current
      ) {
        vid.play().catch(() => {
          vid.muted = true;
          vid.play().catch(() => {});
        });
      }

      if (
        (vid.currentTime > 0 && !vid.paused && vid.readyState >= 3) ||
        vid.readyState >= 3
      ) {
        if (midBufferTimerRef.current !== null) {
          window.clearTimeout(midBufferTimerRef.current);
          midBufferTimerRef.current = null;
        }
        isMidStreamBufferingRef.current = false;
        setLoadPercent(100);
        setIsVideoLoading(false);
        setIsMidStreamBuffering(false);
        setIsVideoFrameReady(true);
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(watchdog);
    };
  }, [isVideoLoading, isMidStreamBuffering, activeStreamEp, drama?.id]);

  const streamSyncFlagsRef = useRef<{ isExternalEmbed: boolean; isExternalAudio: boolean }>({
    isExternalEmbed: false,
    isExternalAudio: false,
  });

  // 1200ms Video Frame-Freeze Watchdog for smooth External Audio Lockstep without false pauses
  useEffect(() => {
    if (!isStreamUnlocked || streamSyncFlagsRef.current.isExternalEmbed) return;
    lastVideoTimeRef.current = {
      time: videoRef.current?.currentTime || 0,
      ts: Date.now(),
    };
    const freezeWatchdog = window.setInterval(() => {
      if (streamSyncFlagsRef.current.isExternalEmbed) return;
      const vid = videoRef.current;
      const aud = audioRef.current;
      if (!vid || vid.ended || isCinematicIntroPlayingRef.current || activeMidRollAdRef.current) {
        if (aud && !aud.paused) aud.pause();
        return;
      }
      const now = Date.now();
      if (vid.paused) {
        lastVideoTimeRef.current = { time: vid.currentTime, ts: now };
        if (!bufferingPausedRef.current && aud && !aud.paused) aud.pause();
        return;
      }
      if (vid.readyState < 2 || vid.seeking) {
        isMidStreamBufferingRef.current = true;
        if (aud && !aud.paused) aud.pause();
        return;
      }
      const advanced = Math.abs(vid.currentTime - lastVideoTimeRef.current.time);
      if (advanced >= 0.02) {
        lastVideoTimeRef.current = { time: vid.currentTime, ts: now };
        if (isMidStreamBufferingRef.current && vid.readyState >= 2) {
          isMidStreamBufferingRef.current = false;
          setIsMidStreamBuffering(false);
          syncAudioToVideo(true, false);
        }
      } else if (now - lastVideoTimeRef.current.ts >= 3500) {
        if (aud && !aud.paused) aud.pause();
        if (!isMidStreamBufferingRef.current) {
          isMidStreamBufferingRef.current = true;
          setIsMidStreamBuffering(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(freezeWatchdog);
  }, [isStreamUnlocked, activeStreamEp, drama?.id]);

  useEffect(() => {
    voiceEngineRef.current?.setPlaybackRate(effectivePlaybackRate);
  }, [effectivePlaybackRate]);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
      if (seekRippleTimerRef.current !== null) {
        window.clearTimeout(seekRippleTimerRef.current);
      }
      if (controlsFadeTimerRef.current !== null) {
        window.clearTimeout(controlsFadeTimerRef.current);
      }
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
      }
      if (audioHlsInstanceRef.current) {
        audioHlsInstanceRef.current.destroy();
        audioHlsInstanceRef.current = null;
      }
      voiceEngineRef.current?.dispose();
      if (videoAudioNodeRef.current) {
        videoAudioNodeRef.current.ctx.close().catch(() => {});
        videoAudioNodeRef.current = null;
      }
      if (studioAudioGraphRef.current) {
        studioAudioGraphRef.current.ctx.close().catch(() => {});
        studioAudioGraphRef.current = null;
      }
      if (introAudioRef.current) {
        introAudioRef.current.stop();
        introAudioRef.current = null;
      }
    };
  }, []);

  // Precompute streamable lists per track
  const streamablesByTrack = useMemo(() => {
    return {
      'Hindi Dubbed': getStreamableEpisodesForTrack('Hindi Dubbed'),
      'Hindi Fan Dubbed': getStreamableEpisodesForTrack('Hindi Fan Dubbed'),
      'Original / Eng Sub': getStreamableEpisodesForTrack('Original / Eng Sub'),
    };
  }, [drama]);

  const resolvedCastAndDirector = useMemo<{
    cast: CastMemberProfile[];
    director: DirectorProfile;
    directors: DirectorProfile[];
  }>(() => {
    if (!drama) {
      return {
        cast: [],
        director: { name: 'Studio Director', role: 'Director', knownFor: '', bio: '', filmography: [] },
        directors: [],
      };
    }
    const base = resolveSeriesCastAndDirector(drama, wikiDetails);
    const liveCastList: CastMemberProfile[] =
      base.cast.length > 0
        ? base.cast
        : (liveSeriesMeta?.castProfiles || []).slice(0, 12).map((cp, idx) => ({
            name: cp.name,
            roleType: idx < 3 ? 'Lead Actor' : 'Supporting',
            roleTier: idx < 3 ? 'Main / Lead' : 'Supporting',
            characterName: cp.character || 'Starring',
            photoUrl: cp.photoUrl,
          }));
    const liveDirector: DirectorProfile =
      base.director && !base.director.name.toLowerCase().includes('studio director')
        ? base.director
        : liveSeriesMeta?.director
        ? {
            name: liveSeriesMeta.director,
            role: 'Director',
            knownFor: drama.title,
            bio: `${liveSeriesMeta.director} directed ${drama.title}.`,
            filmography: [{ title: drama.title }],
          }
        : base.director;
    return {
      cast: liveCastList,
      director: liveDirector,
      directors: base.directors.length > 0 ? base.directors : [liveDirector],
    };
  }, [drama, wikiDetails, liveSeriesMeta?.castProfiles, liveSeriesMeta?.director]);

  // Auto-Fetch Full Wikipedia Storyline, Production Metadata, Director & HD Cast Portraits
  useEffect(() => {
    setDetailSubView('main');
    setCastDirFilter('all');
    setActiveActorModal(null);
    setSelectedDirector(null);
    setDirectorPhotoUrl(null);
    setIsAboutExpanded(false);
    setSelectedSeason(1);
    setActiveDetailNav('about');

    if (!drama) {
      setWikiDetails(null);
      setWikiLoading(false);
      setCastPhotoMap({});
      return;
    }
    let cancelled = false;
    setWikiLoading(true);
    setWikiDetails(null);
    setCastPhotoMap({});

    const initialResolved = resolveSeriesCastAndDirector(drama, null);
    const loadActorPortraits = (actorsList: string[]) => {
      const targetActors = actorsList.slice(0, 20);
      if (targetActors.length === 0) return;
      void batchFetchActorPortraits(targetActors).then((batchMap) => {
        if (cancelled) return;
        setCastPhotoMap((prev) => ({
          ...prev,
          ...batchMap,
        }));
      });
    };

    if (initialResolved.cast.length > 0) {
      loadActorPortraits(initialResolved.cast.map((c) => c.name));
    }

    if (initialResolved.director?.name && !initialResolved.director.name.toLowerCase().includes('studio director')) {
      void fetchActorWikiProfile(initialResolved.director.name).then((prof) => {
        if (cancelled) return;
        setDirectorPhotoUrl(prof?.photoUrl || generateCastPortraitFallbackUrl(initialResolved.director.name));
      });
    }

    void fetchDramaWikiDetails(drama.title).then((details) => {
      if (cancelled) return;
      const verifiedDetails =
        details && isStrictWikiTitleMatch(drama.title, details.title, details.summary, drama.category)
          ? details
          : null;
      setWikiDetails(verifiedDetails);
      setWikiLoading(false);
      const nextResolved = resolveSeriesCastAndDirector(drama, verifiedDetails);
      if (nextResolved.cast.length > 0) {
        loadActorPortraits(nextResolved.cast.map((c) => c.name));
      }
      if (nextResolved.director?.name) {
        void fetchActorWikiProfile(nextResolved.director.name).then((prof) => {
          if (cancelled) return;
          setDirectorPhotoUrl(prof?.photoUrl || generateCastPortraitFallbackUrl(nextResolved.director.name));
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [drama?.id, drama?.title]);

  // Merge verified TMDB/TVMaze cast portrait URLs into castPhotoMap when portraits are missing
  useEffect(() => {
    const profiles = liveSeriesMeta?.castProfiles;
    if (!profiles || profiles.length === 0) return;
    setCastPhotoMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of profiles) {
        if (p.name && p.photoUrl && !next[p.name]) {
          next[p.name] = p.photoUrl;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [liveSeriesMeta?.castProfiles]);

  // Sync Auto-Skip preference when profile defaults update (only if user has no explicit local override)
  useEffect(() => {
    try {
      const explicit = localStorage.getItem(AUTO_SKIP_INTRO_STORAGE_KEY);
      if (explicit === null && vipProfileDefaults?.autoSkipIntro !== undefined) {
        setIsAutoSkipIntro(Boolean(vipProfileDefaults.autoSkipIntro));
      }
    } catch {
      // ignore
    }
  }, [vipProfileDefaults?.autoSkipIntro]);

  // Hydrate & subscribe to Offline Downloads Vault
  useEffect(() => {
    void getOfflineDownloads().then((items) => setOfflineItems(items));
    const syncVault = () => {
      void getOfflineDownloads().then((items) => setOfflineItems(items));
    };
    window.addEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncVault);
    return () => window.removeEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncVault);
  }, []);

  // Resolve cached Blob URL when playing an episode saved in Offline Vault
  const activeVaultKeyForEffect =
    drama && activeStreamEp !== null && isStreamUnlocked
      ? makeOfflineVaultKey(drama.id, activeStreamEp, activeAudio)
      : '';
  const matchedOfflineForEffect = activeVaultKeyForEffect
    ? offlineItems.find((it) => it.key === activeVaultKeyForEffect)
    : undefined;
  const matchedCachedVideoUrl = matchedOfflineForEffect?.cachedVideoUrl || '';
  const matchedCachedAudioUrl = matchedOfflineForEffect?.cachedAudioUrl || '';

  useEffect(() => {
    if (!activeVaultKeyForEffect || !isStreamUnlocked || !matchedCachedVideoUrl) {
      setOfflinePlayableUrls((prev) => {
        if (prev?.videoUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.videoUrl);
        if (prev?.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.audioUrl);
        return null;
      });
      try {
        window.dispatchEvent(new CustomEvent('asiaflix:offline-playback', { detail: { active: false } }));
      } catch {}
      return;
    }

    let cancelled = false;
    let createdVid = '';
    let createdAud = '';
    void (async () => {
      const vidBlobUrl = await resolveOfflineCachedStream(matchedCachedVideoUrl);
      const audBlobUrl = matchedCachedAudioUrl
        ? await resolveOfflineCachedStream(matchedCachedAudioUrl)
        : null;
      if (cancelled) {
        if (vidBlobUrl?.startsWith('blob:')) URL.revokeObjectURL(vidBlobUrl);
        if (audBlobUrl?.startsWith('blob:')) URL.revokeObjectURL(audBlobUrl);
        return;
      }
      if (vidBlobUrl) {
        createdVid = vidBlobUrl;
        if (audBlobUrl) createdAud = audBlobUrl;
        setOfflinePlayableUrls((prev) => {
          if (prev?.videoUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.videoUrl);
          if (prev?.audioUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.audioUrl);
          return { key: activeVaultKeyForEffect, videoUrl: vidBlobUrl, audioUrl: audBlobUrl || undefined };
        });
        try {
          window.dispatchEvent(new CustomEvent('asiaflix:offline-playback', { detail: { active: true } }));
        } catch {}
      }
    })();

    return () => {
      cancelled = true;
      if (createdVid.startsWith('blob:')) URL.revokeObjectURL(createdVid);
      if (createdAud.startsWith('blob:')) URL.revokeObjectURL(createdAud);
      try {
        window.dispatchEvent(new CustomEvent('asiaflix:offline-playback', { detail: { active: false } }));
      } catch {}
    };
  }, [activeVaultKeyForEffect, isStreamUnlocked, matchedCachedVideoUrl, matchedCachedAudioUrl]);

  // Auto-unlock immediately when launched with initialEpisode pointing to a cached Offline Vault item (zero internet safe)
  useEffect(() => {
    if (!drama || initialEpisode === null || initialEpisode === undefined) return;
    const candidateTrack = (initialTrack || activeAudio) as AudioType;
    const directKey = makeOfflineVaultKey(drama.id, initialEpisode, candidateTrack);
    const matched = offlineItems.find(
      (it) =>
        it.key === directKey ||
        (it.dramaId === drama.id && Number(it.epNum) === Number(initialEpisode))
    );
    if (matched) {
      if (matched.track && matched.track !== activeAudio) {
        setActiveAudio(matched.track as AudioType);
      }
      if (activeStreamEp !== initialEpisode) {
        setActiveStreamEp(initialEpisode);
      }
      if (!isStreamUnlocked) {
        setIsStreamUnlocked(true);
      }
    }
  }, [drama?.id, initialEpisode, initialTrack, offlineItems]);

  // Keep ambient SakuraCanvas paused while active cinema video is playing for smooth GPU playback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isVideoPlaying && isStreamUnlocked) {
      try {
        window.dispatchEvent(new CustomEvent('asiaflix:offline-playback', { detail: { active: true } }));
      } catch {}
      return () => {
        try {
          window.dispatchEvent(new CustomEvent('asiaflix:offline-playback', { detail: { active: false } }));
        } catch {}
      };
    }
  }, [isVideoPlaying, isStreamUnlocked]);

  // Subscribe to Episode Drop Reminders + 1s live countdown timer when ongoing schedule exists
  useEffect(() => {
    if (!drama) return;
    setIsReminded(isDramaReminded(drama.id));
    const syncRem = () => setIsReminded(isDramaReminded(drama.id));
    window.addEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncRem);
    return () => window.removeEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncRem);
  }, [drama?.id]);

  // Reset Mini-Player drag position when returning to full cinema mode
  useEffect(() => {
    if (!isMiniPlayer) {
      setMiniPlayerOffset({ x: 0, y: 0 });
    }
  }, [isMiniPlayer]);

  // Lock-screen & system MediaSession API integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !drama || activeStreamEp === null || !isStreamUnlocked) {
      return;
    }
    const ms = navigator.mediaSession;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: `Ep ${activeStreamEp} · ${drama.title}`,
          artist: 'AsiaFlix Prime',
          album: activeAudio,
          artwork: [
            {
              src: drama.thumbnailUrl || drama.backdrop || drama.poster || '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
          ],
        });
      }
      ms.setActionHandler('play', () => {
        userPausedRef.current = false;
        cushionPausedRef.current = false;
        cushionStartedAtRef.current = 0;
        videoRef.current?.play().catch(() => {});
      });
      ms.setActionHandler('pause', () => {
        userPausedRef.current = true;
        cushionPausedRef.current = false;
        cushionStartedAtRef.current = 0;
        videoRef.current?.pause();
      });
      ms.setActionHandler('seekbackward', () => {
        if (videoRef.current) {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
        }
      });
      ms.setActionHandler('seekforward', () => {
        if (videoRef.current) {
          videoRef.current.currentTime = videoRef.current.currentTime + 10;
        }
      });
      ms.setActionHandler('previoustrack', () => {
        const list = streamablesByTrack[activeAudio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : (activeAudio as keyof typeof streamablesByTrack)] || [];
        const idx = list.findIndex((s) => s.epNum === activeStreamEp);
        if (idx > 0) {
          setActiveStreamEp(list[idx - 1].epNum);
        }
      });
      ms.setActionHandler('nexttrack', () => {
        const list = streamablesByTrack[activeAudio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : (activeAudio as keyof typeof streamablesByTrack)] || [];
        const idx = list.findIndex((s) => s.epNum === activeStreamEp);
        if (idx >= 0 && idx < list.length - 1) {
          setActiveStreamEp(list[idx + 1].epNum);
        }
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
    return () => {
      try {
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('seekbackward', null);
        ms.setActionHandler('seekforward', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('nexttrack', null);
      } catch {
        // ignore
      }
    };
  }, [drama?.id, drama?.title, drama?.poster, drama?.backdrop, drama?.thumbnailUrl, activeStreamEp, activeAudio, isStreamUnlocked, streamablesByTrack]);

  // Stealth Forensic Watermark (gently repositions every 30s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setWatermarkPosIdx((idx) => (idx + 1) % 6);
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // External iframe loading safety timeout (auto-hide blurred backdrop overlay after 4s max)
  useEffect(() => {
    if (!isFallbackIframeLoading) return;
    const t = window.setTimeout(() => setIsFallbackIframeLoading(false), 4000);
    return () => window.clearTimeout(t);
  }, [isFallbackIframeLoading, activeStreamEp, activeMirrorIndex, streamReloadNonce]);

  // Hardened iOS / iPhone Focus-Loss Blackout Shield (no visible user/email watermark on iOS)
  useEffect(() => {
    if (!isIosDevice || !drama || activeStreamEp === null || !isStreamUnlocked || isMiniPlayer) return;
    if (isStrictOwner || effectiveCaptureBypass) return;

    const triggerIosBlackout = (reasonLabel: string) => {
      const vid = videoRef.current;
      const aud = audioRef.current;
      const wasPlaying = Boolean(
        (vid && !vid.paused) || (aud && !aud.paused) || isVideoPlaying
      );
      if (!wasPlaying && reasonLabel === 'blur') return;
      try {
        if (vid) {
          vid.muted = true;
          vid.pause();
        }
        if (aud) {
          aud.muted = true;
          aud.pause();
        }
        voiceEngineRef.current?.onPausedOrEnded();
      } catch {}
      setIsIosFocusBlackout(true);
      const now = Date.now();
      iosFocusDropsRef.current = [...iosFocusDropsRef.current.filter((ts) => now - ts < 25_000), now];
      if (iosFocusDropsRef.current.length >= 2) {
        iosFocusDropsRef.current = [];
        void logPolicyViolationEvent({
          violationType: 'violation_capture',
          severity: 'high',
          title: `iOS Focus Drop (${reasonLabel}): ${drama?.title || 'Player'}`,
          details: `Playback focus dropped >=2 times in 25s on iOS during ${/movie/i.test(drama?.category || '') ? 'Full Movie' : `Ep ${activeStreamEp || 1}`}`,
        });
      }
    };

    const onBlur = () => triggerIosBlackout('blur');
    const onVisibility = () => {
      if (document.hidden) triggerIosBlackout('visibilitychange');
    };
    const onPageHide = () => triggerIosBlackout('pagehide');
    const onEndFs = () => triggerIosBlackout('webkitendfullscreen');

    const vidEl = videoRef.current;
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    vidEl?.addEventListener('webkitendfullscreen', onEndFs);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      vidEl?.removeEventListener('webkitendfullscreen', onEndFs);
    };
  }, [isIosDevice, drama?.id, drama?.title, drama?.category, activeStreamEp, isStreamUnlocked, isMiniPlayer, isStrictOwner, effectiveCaptureBypass, isVideoPlaying]);

  // Desktop Anti-Theft: block DevTools shortcuts, PrintScreen blur, and 1.5s DevTools detector overlay (NEVER on mobile/touch/APK)
  useEffect(() => {
    const isNativeOrTouchDevice =
      typeof window !== 'undefined' &&
      (Boolean((window as any).AsiaFlixNative) ||
        Boolean((window as any).__ASIAFLIX_NATIVE_APK__) ||
        (typeof navigator !== 'undefined' &&
          (/Android|iPhone|iPad|iPod|Mobile|MIUI|wv/i.test(navigator.userAgent || '') ||
            navigator.maxTouchPoints > 0)) ||
        window.innerWidth <= 1024 ||
        Boolean(window.matchMedia?.('(pointer: coarse)')?.matches));

    if (effectiveCaptureBypass || isNativeOrTouchDevice) {
      setIsDevToolsShieldOpen(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      if (key === 'printscreen') {
        e.preventDefault();
        setIsScreenCaptureBlurred(true);
        window.setTimeout(() => setIsScreenCaptureBlurred(false), 1800);
        try {
          navigator.clipboard?.writeText('').catch(() => {});
        } catch {}
        void logPolicyViolationEvent({
          violationType: 'violation_capture',
          severity: 'high',
          title: `Screenshot Attempt: ${drama?.title || 'Player'}`,
          details: `PrintScreen pressed on desktop during ${isMovie ? 'Full Movie' : `Ep ${activeStreamEp || 1}`}`,
        });
        return;
      }
      const isDevShortcut =
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        ((e.ctrlKey || e.metaKey) && (key === 'u' || key === 's' || key === 'p'));
      if (isDevShortcut) {
        e.preventDefault();
        e.stopPropagation();
        setIsDevToolsShieldOpen(true);
        videoRef.current?.pause();
        void logPolicyViolationEvent({
          violationType: 'violation_devtools',
          severity: 'high',
          title: `DevTools Shortcut: ${drama?.title || 'Player'}`,
          details: `Pressed ${e.key} (Ctrl/Meta=${e.ctrlKey || e.metaKey}, Shift=${e.shiftKey})`,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    const devTimer = window.setInterval(() => {
      const wDiff = Math.abs(window.outerWidth - window.innerWidth);
      const hDiff = Math.abs(window.outerHeight - window.innerHeight);
      const likelyOpen = wDiff > 170 || hDiff > 210;
      if (likelyOpen) {
        setIsDevToolsShieldOpen(true);
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
          videoRef.current.muted = true;
        }
        void logPolicyViolationEvent({
          violationType: 'violation_devtools',
          severity: 'high',
          title: `DevTools Window Detected: ${drama?.title || 'Player'}`,
          details: `Viewport delta wDiff=${wDiff}, hDiff=${hDiff}`,
        });
      } else {
        setIsDevToolsShieldOpen(false);
      }
    }, 1500);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.clearInterval(devTimer);
    };
  }, [effectiveCaptureBypass]);

  // Non-Owner Virtual Environment / Emulator Shield + Downloader Extension DOM Detection
  useEffect(() => {
    if (!isStreamUnlocked || effectiveCaptureBypass) {
      setIsVirtualEnvBlocked(false);
      setIsExtensionShieldActive(false);
      return;
    }

    const vmCheck = detectVirtualEnvironment();
    if (vmCheck.isVirtual && vmCheck.confidence === 'high') {
      setIsVirtualEnvBlocked(true);
      try {
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.pause();
        }
        if (audioRef.current) {
          audioRef.current.muted = true;
          audioRef.current.pause();
        }
      } catch {}
      if (!virtualEnvLoggedRef.current) {
        virtualEnvLoggedRef.current = true;
        void logPolicyViolationEvent({
          violationType: 'violation_virtual_env',
          severity: 'high',
          title: `Virtual Environment Blocked: ${drama?.title || 'Player'}`,
          details: `Markers: ${vmCheck.reasons.slice(0, 6).join(', ')}${vmCheck.renderer ? ` | GPU: ${vmCheck.renderer.slice(0, 80)}` : ''}`,
        });
      }
      return;
    }

    const extSelectors =
      '#idm-video-panel,.idm-panel,[data-idm],[data-cococut],.cococut-btn,[id*="fetchv" i],[class*="fetchv" i],[id*="vdh-" i],[data-vdh],[id*="downloadhelper" i]';
    const scanExtensions = () => {
      try {
        const hit = document.querySelector(extSelectors);
        if (hit) {
          setIsExtensionShieldActive(true);
          if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.muted = true;
            videoRef.current.pause();
          }
          if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.muted = true;
            audioRef.current.pause();
          }
          if (!extShieldLoggedRef.current) {
            extShieldLoggedRef.current = true;
            void logPolicyViolationEvent({
              violationType: 'violation_capture',
              severity: 'high',
              title: `Downloader Extension Detected: ${drama?.title || 'Player'}`,
              details: `Matched DOM element <${hit.tagName.toLowerCase()}> id="${hit.id || ''}" class="${String(hit.className || '').slice(0, 60)}"`,
            });
          }
        }
      } catch {}
    };
    scanExtensions();
    const extTimer = window.setInterval(scanExtensions, 4000);
    return () => window.clearInterval(extTimer);
  }, [isStreamUnlocked, effectiveCaptureBypass, drama?.title]);

  // Pre-unlock Telegram channel recheck hook whenever a stream is unlocked by a non-owner
  useEffect(() => {
    if (!isStreamUnlocked || effectiveCaptureBypass) return;
    try {
      window.dispatchEvent(new CustomEvent('asiaflix-tg-recheck-request'));
    } catch {}
  }, [isStreamUnlocked, effectiveCaptureBypass]);


  // Screen off/on & network resume recovery + 9s "Loading 1%" stall auto-retry watchdog
  useEffect(() => {
    const recoverPlayback = () => {
      const vid = videoRef.current;
      if (!vid || userPausedRef.current || isOffline) return;
      if (lastPlaybackTimeRef.current > 1 && Math.abs(vid.currentTime - lastPlaybackTimeRef.current) > 2) {
        try {
          vid.currentTime = lastPlaybackTimeRef.current;
        } catch {}
      }
      if (vid.readyState < 2 && isVideoLoading) {
        setStreamReloadNonce((n) => n + 1);
      } else if (vid.paused && !isCinematicIntroPlayingRef.current) {
        vid.play().catch(() => {});
      }
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') recoverPlayback();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', recoverPlayback);
    window.addEventListener('online', recoverPlayback);
    window.addEventListener('asiaflix:native-resume', recoverPlayback as EventListener);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', recoverPlayback);
      window.removeEventListener('online', recoverPlayback);
      window.removeEventListener('asiaflix:native-resume', recoverPlayback as EventListener);
    };
  }, [isOffline, isVideoLoading]);

  useEffect(() => {
    if (stallRetryTimerRef.current !== null) {
      window.clearTimeout(stallRetryTimerRef.current);
      stallRetryTimerRef.current = null;
    }
    if (!isVideoLoading || loadPercent > 5 || isOffline || !isStreamUnlocked) {
      if (!isVideoLoading) stallRetryCountRef.current = 0;
      return;
    }
    if (stallRetryCountRef.current >= 2) return;
    stallRetryTimerRef.current = window.setTimeout(() => {
      const vid = videoRef.current;
      if (vid && vid.readyState < 2 && !userPausedRef.current) {
        stallRetryCountRef.current += 1;
        setStreamReloadNonce((n) => n + 1);
      }
    }, 9000);
    return () => {
      if (stallRetryTimerRef.current !== null) {
        window.clearTimeout(stallRetryTimerRef.current);
        stallRetryTimerRef.current = null;
      }
    };
  }, [isVideoLoading, loadPercent, isOffline, isStreamUnlocked]);

  if (!drama) return null;

  const isMovie = isMovieContent(drama);
  const activeSeasons = availableSeasonsList;
  const effectiveHeroBackdrop =
    selectedSeasonMeta?.backdrop ||
    selectedSeasonMeta?.heroBanner ||
    drama.backdrop ||
    drama.poster ||
    liveSeriesMeta?.backdropUrl ||
    liveSeriesMeta?.posterUrl ||
    '';
  const effectiveHeroBanner2 =
    selectedSeasonMeta?.heroBanner2 || drama.heroBanner2 || effectiveHeroBackdrop;
  const effectiveHeroYear =
    selectedSeasonMeta?.releaseYear ||
    drama.releaseYear ||
    (liveSeriesMeta?.releaseYear ? String(liveSeriesMeta.releaseYear) : '') ||
    '';
  const effectiveSynopsis: string = (
    selectedSeasonMeta?.synopsis ||
    drama.synopsis ||
    liveSeriesMeta?.overview ||
    ''
  ).trim();
  const effectiveSeasonDetails =
    selectedSeasonMeta?.details ||
    drama.details ||
    (liveSeriesMeta?.runtimeMin ? `${liveSeriesMeta.runtimeMin} min` : undefined);
  const effectiveSeasonStatus =
    selectedSeasonMeta?.statusText || drama.statusText || drama.status || liveSeriesMeta?.status || '';
  const effectiveSeasonSchedule =
    selectedSeasonMeta?.schedule !== undefined ? selectedSeasonMeta.schedule : drama.schedule;

  const hasActiveTrackSchedules = Boolean(drama.activeTrackSchedules && drama.activeTrackSchedules.length > 0);
  const isDroppingToday = hasActiveTrackSchedules
    ? Boolean(drama.activeTrackSchedules?.some((t) => isAiringToday(t.scheduleText)))
    : Boolean(drama.activeTrackSchedules === undefined && effectiveSeasonSchedule && isAiringToday(effectiveSeasonSchedule));

  const hideTelegramSeriesLinks = adConfig?.hideTelegramSeriesLinks !== false;
  const currentAudioLink = hideTelegramSeriesLinks
    ? undefined
    : audioLinkMap[activeAudio] || audioLinkMap[availableTrackList[0]];

  const activeTrackStreamables =
    streamablesByTrack[
      activeAudio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : (activeAudio as keyof typeof streamablesByTrack)
    ] || [];

  // Hero stream target: prefers activeAudio, else first available track with online streams
  const heroStreamTarget: { track: AudioType; ep: StreamableEpisodeEntry } | null = (() => {
    if (activeTrackStreamables.length > 0) {
      return { track: activeAudio, ep: activeTrackStreamables[0] };
    }
    for (const tr of ['Hindi Dubbed', 'Hindi Fan Dubbed', 'Original / Eng Sub'] as AudioType[]) {
      const list = streamablesByTrack[tr as keyof typeof streamablesByTrack];
      if (list && list.length > 0) {
        return { track: tr, ep: list[0] };
      }
    }
    return null;
  })();

  // Current playing stream item (never resolve or expose raw stream src in DOM unless isStreamUnlocked is true)
  const currentPlayingStream: StreamableEpisodeEntry | null =
    activeStreamEp !== null
      ? activeTrackStreamables.find((item) => item.epNum === activeStreamEp) || activeTrackStreamables[0] || null
      : null;

  // Track active embedded iframe playback every 5 seconds for screen-time analytics & limits
  useEffect(() => {
    if (
      !drama ||
      !isStreamUnlocked ||
      isCinematicIntroPlaying ||
      screenTimeStatus.isLimitReached
    ) {
      return;
    }
    const streamObj = currentPlayingStream;
    const isEmbed = Boolean(
      streamObj &&
        resolveVideoPlayerSource(streamObj.streamUrl, activeMirrorIndex).type === 'iframe'
    );
    if (!isEmbed) return;

    const timer = window.setInterval(() => {
      recordScreenTimeSeconds(vipProfileId, 5);
      setScreenTimeStatus(getScreenTimeStatus(vipProfileId, vipDob));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [
    drama,
    isStreamUnlocked,
    isCinematicIntroPlaying,
    screenTimeStatus.isLimitReached,
    currentPlayingStream,
    activeMirrorIndex,
    vipProfileId,
    vipDob,
  ]);

  const currentEpObj =
    drama.episodes.find(
      (ep) =>
        (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
        extractNumericEp(ep.episodeNumber) === (currentPlayingStream?.epNum ?? activeStreamEp) &&
        (activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed'
          ? ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed'
          : ep.audio === activeAudio)
    ) ||
    drama.episodes.find(
      (ep) =>
        (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
        extractNumericEp(ep.episodeNumber) === (currentPlayingStream?.epNum ?? activeStreamEp)
    ) ||
    drama.episodes.find(
      (ep) => extractNumericEp(ep.episodeNumber) === (currentPlayingStream?.epNum ?? activeStreamEp)
    );
  const activeCustomThumbnail =
    currentEpObj?.thumbnailUrl ||
    selectedSeasonMeta?.thumbnailUrl ||
    (activeStreamEp !== null ? drama.episodeThumbnails?.[activeStreamEp] : undefined) ||
    drama.thumbnailUrl;

  const activeEpNumForLookup = currentPlayingStream?.epNum ?? activeStreamEp;

  const sheetSubtitleTracks = useMemo(() => {
    const matchesCurrentEp = (label: string): boolean => {
      if (isMovie || activeEpNumForLookup === null || drama.episodes.length <= 1) return true;
      const epTag = label.match(/\(ep\s*(\d+)\)/i);
      if (!epTag) return activeEpNumForLookup === 1;
      return parseInt(epTag[1], 10) === activeEpNumForLookup;
    };
    const epSubs = (currentEpObj?.subtitleTracks || []).filter((s) => matchesCurrentEp(s.label));
    const allowDramaFallback = isMovie || drama.episodes.length <= 1 || activeEpNumForLookup === 1;
    const dramaSubs = allowDramaFallback
      ? (drama.subtitleTracks || []).filter((s) => matchesCurrentEp(s.label))
      : [];
    const merged = [...epSubs];
    dramaSubs.forEach((s) => {
      if (!merged.some((x) => x.url === s.url)) merged.push(s);
    });
    return merged;
  }, [currentEpObj, drama.subtitleTracks, drama.episodes.length, isMovie, activeEpNumForLookup]);

  const availableSubLanguages = useMemo(() => {
    const epMatch =
      (currentEpObj?.subtitles && Object.keys(currentEpObj.subtitles).length > 0 ? currentEpObj : undefined) ||
      (activeEpNumForLookup !== null
        ? drama.episodes.find(
            (ep) =>
              extractNumericEp(ep.episodeNumber) === activeEpNumForLookup &&
              (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
              ep.subtitles &&
              Object.keys(ep.subtitles).length > 0
          )
        : undefined);

    const allowDramaFallback = isMovie || drama.episodes.length <= 1 || activeEpNumForLookup === 1;
    const subMap: Record<string, SubtitleTrackItem> =
      epMatch?.subtitles ||
      (allowDramaFallback && drama.subtitles && Object.keys(drama.subtitles).length > 0 ? drama.subtitles : {});

    type SubOptionItem = SubtitleTrackItem & {
      displayLabel: string;
      isDirect: boolean;
      gtxCode: string;
      englishName: string;
      nativeName?: string;
      aliases?: string[];
      useGeminiDialect?: boolean;
    };

    const directByCode = new Map<string, SubOptionItem>();

    Object.values(subMap).forEach((item) => {
      const rawMeta = resolveSubtitleLangMeta(item.code);
      const normCode = rawMeta.code;
      const normLabel = rawMeta.label;
      const normShort = rawMeta.shortPrefix;
      const normGtx = rawMeta.gtxCode;
      const epTag =
        activeEpNumForLookup !== null && !isMovie ? `${normShort}${activeEpNumForLookup}` : normShort;
      if (!directByCode.has(normCode)) {
        directByCode.set(normCode, {
          code: normCode,
          label: normLabel,
          langTag: rawMeta.langTag,
          url: item.url,
          displayLabel: `${normLabel} (${epTag})`,
          isDirect: true,
          gtxCode: normGtx,
          englishName: rawMeta.englishName,
          nativeName: rawMeta.nativeName,
          aliases: rawMeta.aliases,
          useGeminiDialect: rawMeta.useGeminiDialect,
        });
      }
    });

    if (directByCode.size === 0 && sheetSubtitleTracks.length > 0) {
      sheetSubtitleTracks.forEach((legacy, idx) => {
        const lower = legacy.label.toLowerCase();
        const guessedToken = lower.includes('eng')
          ? 'en'
          : lower.includes('kor')
          ? 'ko'
          : lower.includes('hing')
          ? 'hinglish'
          : lower.includes('hin')
          ? 'hi'
          : `sub${idx + 1}`;
        const rawMeta = resolveSubtitleLangMeta(guessedToken);
        const normCode = rawMeta.code;
        if (!directByCode.has(normCode)) {
          directByCode.set(normCode, {
            code: normCode,
            label: rawMeta.label || legacy.label,
            langTag: rawMeta.langTag,
            url: legacy.url,
            displayLabel: legacy.label,
            isDirect: true,
            gtxCode: rawMeta.gtxCode,
            englishName: rawMeta.englishName,
            nativeName: rawMeta.nativeName,
            aliases: rawMeta.aliases,
            useGeminiDialect: rawMeta.useGeminiDialect,
          });
        }
      });
    }

    const directList = Array.from(directByCode.values());

    // Prefer English or Hindi/Hinglish as base source track for auto-translating into all 130+ languages
    const primaryBaseTrack =
      directByCode.get('en') ||
      directByCode.get('hi') ||
      directByCode.get('hinglish') ||
      directList[0];

    const finalOptions: SubOptionItem[] = [];
    const includedCodes = new Set<string>();

    // Include ALL 130+ catalog languages (both Hindi & Hinglish available) in strict A-Z order
    SUBTITLE_LANGUAGE_CATALOG.forEach((cat) => {
      includedCodes.add(cat.code);
      const directHit = directByCode.get(cat.code);
      if (directHit) {
        finalOptions.push(directHit);
      } else {
        finalOptions.push({
          code: cat.code,
          label: cat.label,
          langTag: cat.langTag,
          url: primaryBaseTrack?.url || '',
          displayLabel: `${cat.label} (${primaryBaseTrack?.url ? 'Auto' : 'Auto AI'})`,
          isDirect: false,
          gtxCode: cat.gtxCode,
          englishName: cat.englishName,
          nativeName: cat.nativeName,
          aliases: cat.aliases,
          useGeminiDialect: cat.useGeminiDialect,
        });
      }
    });

    // Append any custom uploaded languages outside the catalog
    directList.forEach((d) => {
      if (!includedCodes.has(d.code)) {
        finalOptions.push(d);
      }
    });

    // Enforce strict A-Z alphabetical sort by English name (never pin Indian languages separately)
    return finalOptions.sort((a, b) =>
      (a.englishName || a.label).localeCompare(b.englishName || b.label, 'en', { sensitivity: 'base' })
    );
  }, [currentEpObj, activeEpNumForLookup, drama.episodes, drama.subtitles, sheetSubtitleTracks, isMovie, hasMultipleSeasons, selectedSeason]);

  const hasEpisodeSubtitles = useMemo(() => {
    if (isAdmin && uploadedSubCues) return true;
    if (sheetSubtitleTracks.length > 0) return true;
    const epMatch =
      (currentEpObj?.subtitles && Object.keys(currentEpObj.subtitles).length > 0 ? currentEpObj : undefined) ||
      (activeEpNumForLookup !== null
        ? drama.episodes.find(
            (ep) =>
              extractNumericEp(ep.episodeNumber) === activeEpNumForLookup &&
              (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
              ep.subtitles &&
              Object.keys(ep.subtitles).length > 0
          )
        : undefined);
    const allowDramaFallback = isMovie || drama.episodes.length <= 1 || activeEpNumForLookup === 1;
    const subMap: Record<string, SubtitleTrackItem> =
      epMatch?.subtitles ||
      (allowDramaFallback && drama.subtitles && Object.keys(drama.subtitles).length > 0 ? drama.subtitles : {});
    return Object.keys(subMap).length > 0;
  }, [
    isAdmin,
    uploadedSubCues,
    sheetSubtitleTracks.length,
    currentEpObj,
    activeEpNumForLookup,
    drama.episodes,
    drama.subtitles,
    hasMultipleSeasons,
    selectedSeason,
    isMovie,
  ]);

  // Smart Track-Based Default Subtitles:
  // Original / Eng Sub -> Hinglish (fallback English); Hindi Dubbed / Fan Dubbed -> English
  const currentSubScopeKey = `${drama?.id || ''}::S${selectedSeason}::E${activeEpNumForLookup ?? 'none'}::${activeAudio}`;
  useEffect(() => {
    if (!drama?.id) return;
    if (availableSubLanguages.length === 0) {
      if (activeSubLang !== 'off' && activeSubLang !== 'local') {
        setActiveSubLang('off');
        setParsedSubCues([]);
        setActiveCue(null);
        activeCueRef.current = null;
        if (isSubtitleAudioOn) {
          voiceEngineRef.current?.disable();
          setIsSubtitleAudioOn(false);
        }
      }
      return;
    }
    if (userManualSubSelectionKeyRef.current === currentSubScopeKey) return;
    if (activeSubLang === 'local' && uploadedSubCues) return;
    const pref = (vipProfileDefaults?.preferredSubLang || '').trim().toLowerCase();
    if (pref === 'off') {
      if (activeSubLang !== 'off') {
        setActiveSubLang('off');
      }
      return;
    }

    const isHindiDubTrack =
      activeAudio === 'Hindi Dubbed' ||
      activeAudio === 'Hindi Fan Dubbed' ||
      activeAudio === 'Fan Dubbed';
    const hasCode = (c: string) => availableSubLanguages.some((s) => s.code === c);
    const targetCode = isHindiDubTrack
      ? hasCode('en')
        ? 'en'
        : availableSubLanguages[0]?.code || 'off'
      : hasCode('hinglish')
      ? 'hinglish'
      : hasCode('en')
      ? 'en'
      : availableSubLanguages[0]?.code || 'off';

    if (targetCode && targetCode !== activeSubLang) {
      setActiveSubLang(targetCode);
    }
  }, [
    drama?.id,
    selectedSeason,
    activeEpNumForLookup,
    activeAudio,
    availableSubLanguages,
    vipProfileDefaults?.preferredSubLang,
    currentSubScopeKey,
    uploadedSubCues,
  ]);
  const trackCustomAudio = (() => {
    if (activeEpNumForLookup === null) return undefined;
    const lookupField =
      activeAudio === 'Hindi Dubbed'
        ? 'hindiCustomAudioLink'
        : activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed'
        ? 'fanDubCustomAudioLink'
        : 'origCustomAudioLink';
    const raw =
      currentEpObj?.[lookupField] ||
      drama.episodes.find(
        (ep) =>
          extractNumericEp(ep.episodeNumber) === activeEpNumForLookup &&
          (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
          Boolean(ep[lookupField])
      )?.[lookupField];
    const sanitized = raw ? sanitizeExternalAudioUrl(raw) : undefined;
    if (!sanitized) return undefined;
    const primarySanitized = currentPlayingStream?.streamUrl
      ? sanitizeExternalAudioUrl(currentPlayingStream.streamUrl)
      : undefined;
    if (
      primarySanitized &&
      (sanitized === primarySanitized || raw?.trim() === currentPlayingStream?.streamUrl?.trim())
    ) {
      return undefined;
    }
    return sanitized;
  })();

  const resolvedPlayerSource =
    isStreamUnlocked && currentPlayingStream
      ? resolveVideoPlayerSource(currentPlayingStream.streamUrl, activeMirrorIndex)
      : null;

  const asyncResolveKey =
    isStreamUnlocked && resolvedPlayerSource?.asyncProvider
      ? `${resolvedPlayerSource.asyncProvider.provider}:${resolvedPlayerSource.asyncProvider.rawUrl}:${streamReloadNonce}`
      : '';

  const pickStreamQualityUrl = (
    qualities: ExtractedQualityStream[] | undefined,
    hlsUrl: string | undefined,
    qualityId: string
  ): string => {
    if (!qualities || qualities.length === 0) return hlsUrl || '';
    const sortedDesc = [...qualities].sort((a, b) => (b.height || 0) - (a.height || 0));
    if (qualityId.startsWith('Auto')) {
      const conn =
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { connection?: { saveData?: boolean } }).connection
          : undefined;
      const isPhoneViewport =
        isMobileView || (typeof window !== 'undefined' && window.innerWidth < 768);
      if (isPhoneViewport) {
        if (conn?.saveData === true) {
          return (
            sortedDesc.find((q) => q.quality === 'sd' || (q.height >= 420 && q.height <= 540))?.proxiedUrl ||
            sortedDesc.find((q) => q.height > 0 && q.height <= 480)?.proxiedUrl ||
            sortedDesc[sortedDesc.length - 1]?.proxiedUrl ||
            hlsUrl ||
            ''
          );
        }
        return (
          sortedDesc.find((q) => q.quality === 'hd' || (q.height >= 640 && q.height <= 800))?.proxiedUrl ||
          sortedDesc.find((q) => q.height > 0 && q.height <= 720)?.proxiedUrl ||
          sortedDesc[Math.min(1, sortedDesc.length - 1)]?.proxiedUrl ||
          sortedDesc[0]?.proxiedUrl ||
          hlsUrl ||
          ''
        );
      }
      return (
        sortedDesc.find((q) => q.height >= 1080)?.proxiedUrl ||
        sortedDesc[0]?.proxiedUrl ||
        hlsUrl ||
        ''
      );
    }
    const targetHeight =
      qualityId.includes('1080') || qualityId === 'Auto HDR'
        ? 1080
        : qualityId.includes('720')
        ? 720
        : qualityId.includes('480')
        ? 480
        : qualityId.includes('360')
        ? 360
        : 1080;

    if (targetHeight >= 1080) {
      return (
        sortedDesc.find((q) => q.quality === 'full' || q.quality === 'quad' || q.quality === 'ultra' || q.height >= 1080)
          ?.proxiedUrl ||
        sortedDesc[0]?.proxiedUrl ||
        hlsUrl ||
        ''
      );
    }
    if (targetHeight === 720) {
      return (
        sortedDesc.find((q) => q.quality === 'hd' || (q.height >= 640 && q.height <= 800))?.proxiedUrl ||
        sortedDesc.find((q) => q.height <= 720)?.proxiedUrl ||
        sortedDesc[Math.min(1, sortedDesc.length - 1)]?.proxiedUrl ||
        sortedDesc[0]?.proxiedUrl ||
        hlsUrl ||
        ''
      );
    }
    if (targetHeight === 360) {
      return (
        sortedDesc.find((q) => q.quality === 'low' || (q.height > 0 && q.height <= 360))?.proxiedUrl ||
        sortedDesc[sortedDesc.length - 1]?.proxiedUrl ||
        hlsUrl ||
        ''
      );
    }
    return (
      sortedDesc.find((q) => q.quality === 'sd' || (q.height >= 420 && q.height <= 540))?.proxiedUrl ||
      sortedDesc.find((q) => q.quality === 'low' || q.height <= 480)?.proxiedUrl ||
      sortedDesc[sortedDesc.length - 1]?.proxiedUrl ||
      hlsUrl ||
      ''
    );
  };

  // Async Native Stream Extractor for Archive.org item URLs and OK.ru / VK video URLs (ZERO Iframe)
  useEffect(() => {
    // True Zero-Data Offline Playback: short-circuit all network resolvers when saved offline
    if (activeVaultKeyForEffect && matchedCachedVideoUrl) {
      setAsyncResolvedStream({ key: '', status: 'idle', src: '' });
      setIsVideoLoading(false);
      return;
    }
    const meta = resolvedPlayerSource?.asyncProvider;
    if (!asyncResolveKey || !meta) {
      setAsyncResolvedStream({ key: '', status: 'idle', src: '' });
      return;
    }

    // 0ms Instant Hydrate from Memory / sessionStorage pre-resolution cache
    if (meta.provider === 'telegram') {
      const tgMeta = getTelegramVaultMeta(meta.rawUrl);
      const instantTgUrl = getCachedTelegramVaultStream(meta.rawUrl);
      if (instantTgUrl && (!tgMeta.isOver20Mb || !tgMeta.hasChannelFallback)) {
        setAsyncResolvedStream({
          key: asyncResolveKey,
          status: 'ready',
          src: instantTgUrl,
          provider: 'telegram',
        });
        return;
      }
    } else if (meta.provider === 'archive') {
      const instantArchiveStreams = getCachedArchiveOrgMultiQualityStreams(meta.id);
      const instantArchiveUrl = instantArchiveStreams?.length
        ? pickStreamQualityUrl(instantArchiveStreams, undefined, selectedQuality)
        : getCachedArchiveOrgDirectStream(meta.id);
      if (instantArchiveUrl) {
        setAsyncResolvedStream({
          key: asyncResolveKey,
          status: 'ready',
          src: instantArchiveUrl,
          qualities: instantArchiveStreams || undefined,
          provider: 'archive',
        });
        return;
      }
    } else if (streamReloadNonce === 0) {
      const instantOkVk = getCachedOkRuOrVkNativeStream(meta.rawUrl);
      if (instantOkVk && instantOkVk.ok && (instantOkVk.streams.length > 0 || instantOkVk.proxiedHlsUrl)) {
        const pickedUrl = pickStreamQualityUrl(instantOkVk.streams, instantOkVk.proxiedHlsUrl, selectedQuality);
        setAsyncResolvedStream({
          key: asyncResolveKey,
          status: 'ready',
          src: pickedUrl || instantOkVk.proxiedHlsUrl || '',
          hlsUrl: instantOkVk.proxiedHlsUrl,
          qualities: instantOkVk.streams,
          provider: meta.provider,
        });
        return;
      }
    }

    let cancelled = false;
    setAsyncResolvedStream({
      key: asyncResolveKey,
      status: 'loading',
      src: '',
      provider: meta.provider,
    });
    setIsVideoLoading(true);

    if (meta.provider === 'telegram') {
      const tgMeta = getTelegramVaultMeta(meta.rawUrl);
      resolveTelegramVaultStream(meta.rawUrl).then((resolvedUrl) => {
        if (cancelled) return;
        if (resolvedUrl) {
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'ready',
            src: resolvedUrl,
            provider: 'telegram',
          });
        } else if (tgMeta.embedFallbackUrl) {
          setIsVideoLoading(false);
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'iframe',
            src: tgMeta.embedFallbackUrl,
            provider: 'telegram',
          });
        } else if (
          currentSourceMeta &&
          currentSourceMeta.mirrors.length > 1 &&
          autoSwitchAttemptRef.current < currentSourceMeta.mirrors.length - 1
        ) {
          autoSwitchAttemptRef.current += 1;
          setIsVideoLoading(false);
          window.setTimeout(() => handleSwitchBackupServer(), 80);
        } else {
          setIsVideoLoading(false);
          if (autoSwitchAttemptRef.current < 3) {
            autoSwitchAttemptRef.current += 1;
            window.setTimeout(() => handleSwitchBackupServer(), 80);
          }
        }
      });
    } else if (meta.provider === 'archive') {
      resolveArchiveOrgMultiQualityStreams(meta.id).then((archiveStreams) => {
        if (cancelled) return;
        const picked = pickStreamQualityUrl(archiveStreams, undefined, selectedQuality);
        if (picked) {
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'ready',
            src: picked,
            qualities: archiveStreams,
            provider: 'archive',
          });
        } else {
          setIsVideoLoading(false);
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'iframe',
            src: `https://archive.org/embed/${encodeURIComponent(meta.id)}?autoplay=1`,
            provider: 'archive',
          });
        }
      });
    } else {
      resolveOkRuOrVkNativeStream(meta.rawUrl, streamReloadNonce > 0).then((res) => {
        if (cancelled) return;
        if (res.ok && (res.streams.length > 0 || res.proxiedHlsUrl)) {
          const pickedUrl = pickStreamQualityUrl(res.streams, res.proxiedHlsUrl, selectedQuality);
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'ready',
            src: pickedUrl || res.proxiedHlsUrl || '',
            hlsUrl: res.proxiedHlsUrl,
            qualities: res.streams,
            provider: meta.provider,
          });
        } else if (meta.provider === 'okru' || meta.provider === 'vk') {
          setIsVideoLoading(false);
          setIsVideoPlaying(false);
          setVideoPlaybackError('Stream node temporarily busy. Please tap Retry Fresh Node.');
        } else {
          setIsVideoLoading(false);
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'iframe',
            src: resolvedPlayerSource?.src || meta.rawUrl,
            provider: meta.provider,
          });
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [asyncResolveKey, activeVaultKeyForEffect, matchedCachedVideoUrl]);

  const activeOfflineKey =
    drama && activeStreamEp !== null ? makeOfflineVaultKey(drama.id, activeStreamEp, activeAudio) : '';

  const isIframeFallbackActive = Boolean(
    resolvedPlayerSource?.asyncProvider &&
      asyncResolvedStream.key === asyncResolveKey &&
      asyncResolvedStream.status === 'iframe'
  );

  const baseVideoSrcWithoutTrack = useMemo(() => {
    let baseSrc = '';
    if (
      offlinePlayableUrls &&
      activeOfflineKey &&
      offlinePlayableUrls.key === activeOfflineKey &&
      offlinePlayableUrls.videoUrl
    ) {
      return offlinePlayableUrls.videoUrl;
    }
    if (!resolvedPlayerSource || resolvedPlayerSource.type !== 'video') {
      return '';
    }
    if (resolvedPlayerSource.asyncProvider) {
      baseSrc =
        asyncResolvedStream.key === asyncResolveKey && asyncResolvedStream.status === 'ready'
          ? asyncResolvedStream.src
          : '';
    } else {
      baseSrc = resolvedPlayerSource.src;
    }
    return baseSrc;
  }, [
    resolvedPlayerSource,
    asyncResolvedStream,
    asyncResolveKey,
    offlinePlayableUrls,
    activeOfflineKey,
  ]);

  const effectiveVideoSrc = useMemo(() => {
    const baseSrc = baseVideoSrcWithoutTrack;
    if (!baseSrc || baseSrc.startsWith('blob:')) return baseSrc;
    const looksHls =
      /\.m3u8(\?|$)/i.test(baseSrc) ||
      /[?&]url=[^&]*\.m3u8/i.test(baseSrc);
    const hasCustomExternalDub = Boolean(trackCustomAudio && !forceBuiltinAudio);
    if (proxyAudioTrackParam !== null && !looksHls && !hasCustomExternalDub) {
      if (baseSrc.includes('/api/okru-proxy')) {
        const cleaned = baseSrc.replace(/[&?]audio_track=[^&]*/gi, '');
        return `${cleaned}${cleaned.includes('?') ? '&' : '?'}audio_track=${proxyAudioTrackParam}`;
      }
    }
    return baseSrc;
  }, [baseVideoSrcWithoutTrack, proxyAudioTrackParam, trackCustomAudio, forceBuiltinAudio, activeAudio]);

  // Silent 40s rolling stream lease heartbeat (runs ONLY while actively playing online streams)
  useEffect(() => {
    const isOfflinePlayback = Boolean(
      offlinePlayableUrls && activeOfflineKey && offlinePlayableUrls.key === activeOfflineKey
    );
    if (!isStreamUnlocked || !isVideoPlaying || isOfflinePlayback) return;

    const getDeviceId = () => {
      try {
        return (
          localStorage.getItem('asiaflix_device_install_id_v1') ||
          localStorage.getItem('afp_device_install_id') ||
          ''
        );
      } catch {
        return '';
      }
    };

    const runHeartbeat = () => {
      try {
        const curSrc = effectiveVideoSrc || '';
        const tokenFromSrc = curSrc.includes('/api/okru-proxy')
          ? new URL(curSrc, window.location.origin).searchParams.get('st') || ''
          : '';
        const activeToken = activeRotatedTokenRef.current || tokenFromSrc;
        const qs = new URLSearchParams({ action: 'refresh' });
        if (activeToken) qs.set('st', activeToken);
        const authHeaders = buildStreamAuthHeaders();
        fetch(`/api/okru-stream?${qs.toString()}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: Object.keys(authHeaders).length ? authHeaders : undefined,
        })
          .then(async (r) => {
            if (r.status === 403) {
              const errData = (await r.json().catch(() => null)) as { code?: string; error?: string } | null;
              if (errData?.code === 'DEMO_EXPIRED') {
                window.dispatchEvent(new CustomEvent('asiaflix-demo-expired', { detail: { message: errData.error } }));
              }
              return;
            }
            if (!r.ok) return;
            const d = (await r.json().catch(() => null)) as { token?: string } | null;
            if (d?.token) {
              activeRotatedTokenRef.current = d.token;
            }
          })
          .catch(() => {});
      } catch {}
    };

    const hbTimer = window.setInterval(runHeartbeat, 40_000);
    return () => {
      window.clearInterval(hbTimer);
    };
  }, [isStreamUnlocked, isVideoPlaying, effectiveVideoSrc, offlinePlayableUrls, activeOfflineKey]);

  // Offline Downloaded Video Anti-Cam Periodic Random Pause (7–12 min of active playback for non-owner)
  useEffect(() => {
    const isOfflinePlayback = Boolean(
      offlinePlayableUrls && activeOfflineKey && offlinePlayableUrls.key === activeOfflineKey
    );
    if (!isOfflinePlayback || effectiveCaptureBypass || !isVideoPlaying || offlineAntiCamPaused) {
      if (offlineAntiCamTimerRef.current !== null) {
        window.clearTimeout(offlineAntiCamTimerRef.current);
        offlineAntiCamTimerRef.current = null;
      }
      return;
    }

    const delayMs = 420_000 + Math.floor(Math.random() * 300_000); // 7 to 12 minutes
    offlineAntiCamTimerRef.current = window.setTimeout(() => {
      offlineAntiCamTimerRef.current = null;
      try {
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.pause();
        }
        if (audioRef.current) {
          audioRef.current.muted = true;
          audioRef.current.pause();
        }
      } catch {}
      setOfflineAntiCamPaused(true);
    }, delayMs);

    return () => {
      if (offlineAntiCamTimerRef.current !== null) {
        window.clearTimeout(offlineAntiCamTimerRef.current);
        offlineAntiCamTimerRef.current = null;
      }
    };
  }, [offlinePlayableUrls, activeOfflineKey, effectiveCaptureBypass, isVideoPlaying, offlineAntiCamPaused]);

  const isHlsVideoSrc = useMemo(() => {
    if (!effectiveVideoSrc || effectiveVideoSrc.startsWith('blob:')) return false;
    if (/\.m3u8(\?|$)/i.test(effectiveVideoSrc)) return true;
    if (/[?&]fmt=hls(?:&|$)/i.test(effectiveVideoSrc)) return true;
    if (asyncResolvedStream.hlsUrl && effectiveVideoSrc === asyncResolvedStream.hlsUrl) return true;
    if (/[?&]url=[^&]*\.m3u8/i.test(effectiveVideoSrc)) return true;
    try {
      return decodeURIComponent(effectiveVideoSrc).toLowerCase().includes('.m3u8');
    } catch {
      return false;
    }
  }, [effectiveVideoSrc, asyncResolvedStream.hlsUrl]);

  // Resolve external audio tracks (OK.ru, VK, Archive.org item/embed, or direct MP3/M4A/MP4 media URLs)
  useEffect(() => {
    // True Zero-Data Offline Audio: skip external audio resolver when saved offline
    if (activeVaultKeyForEffect && matchedCachedVideoUrl && matchedCachedAudioUrl) {
      setResolvedExternalAudioSrc({ rawKey: trackCustomAudio || '', src: '', isHls: false, resolving: false });
      return;
    }
    if (!trackCustomAudio || forceBuiltinAudio) {
      setResolvedExternalAudioSrc({ rawKey: '', src: '', isHls: false, resolving: false });
      return;
    }

    const cached = getCachedExternalAudioResolution(trackCustomAudio);
    if (cached && cached.src) {
      setResolvedExternalAudioSrc({
        rawKey: trackCustomAudio,
        src: cached.src,
        isHls: cached.isHls,
        resolving: false,
      });
      return;
    }

    if (!isExtractorAudioUrl(trackCustomAudio)) {
      const normalized = trackCustomAudio.startsWith('afp_vault://')
        ? trackCustomAudio
        : normalizeUniversalAssetUrl(trackCustomAudio);
      const isHls = !normalized.startsWith('afp_vault://') && /\.m3u8(\?|$)/i.test(normalized);
      const isVaultRef = normalized.startsWith('afp_vault://');
      const shouldSignExternalAudioProxy =
        isVaultRef ||
        (/^https?:\/\//i.test(normalized) &&
          !normalized.includes('/api/okru-proxy') &&
          /(?:^|\.|\/)(ok\.ru|okcdn\.ru|mycdn\.me|vk\.com|vkvideo\.ru|vkuser\.net|vkuservideo\.net|archive\.org|catbox\.moe|huggingface\.co|hf\.co|raw\.githubusercontent\.com|github\.com|drive\.google\.com|googleusercontent\.com|telesco\.pe|t\.me|telegram\.org)|\.(mp3|m4a|aac|ogg|oga|opus|wav|mp4)(?:$|[?#&])/i.test(
            normalized
          ));

      if (!shouldSignExternalAudioProxy) {
        setResolvedExternalAudioSrc({
          rawKey: trackCustomAudio,
          src: normalized,
          isHls,
          resolving: false,
        });
        return;
      }

      let cancelledDirect = false;
      setResolvedExternalAudioSrc({ rawKey: trackCustomAudio, src: '', isHls, resolving: true });
      const authHeaders = buildStreamAuthHeaders();
      fetch(`/api/okru-stream?sign=1&url=${encodeURIComponent(normalized)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: Object.keys(authHeaders).length ? authHeaders : undefined,
      })
        .then(async (r) => {
          if (r.status === 403) {
            const errData = (await r.json().catch(() => null)) as { code?: string; error?: string } | null;
            if (errData?.code === 'DEMO_EXPIRED') {
              window.dispatchEvent(new CustomEvent('asiaflix-demo-expired', { detail: { message: errData.error } }));
            }
          }
          if (!r.ok) throw new Error('sign_failed');
          const data = (await r.json()) as { ok?: boolean; proxiedUrl?: string };
          if (cancelledDirect) return;
          if (data?.ok && data.proxiedUrl) {
            setResolvedExternalAudioSrc({
              rawKey: trackCustomAudio,
              src: data.proxiedUrl,
              isHls,
              resolving: false,
            });
          } else {
            throw new Error('sign_missing');
          }
        })
        .catch(() => {
          if (!cancelledDirect) {
            setResolvedExternalAudioSrc({
              rawKey: trackCustomAudio,
              src: isVaultRef ? '' : normalized,
              isHls,
              resolving: false,
            });
          }
        });
      return () => {
        cancelledDirect = true;
      };
    }

    let cancelled = false;
    setResolvedExternalAudioSrc({ rawKey: trackCustomAudio, src: '', isHls: false, resolving: true });
    resolveExternalAudioStream(trackCustomAudio)
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.src) {
          setResolvedExternalAudioSrc({
            rawKey: trackCustomAudio,
            src: res.src,
            isHls: res.isHls,
            resolving: false,
          });
        } else {
          setResolvedExternalAudioSrc({ rawKey: trackCustomAudio, src: '', isHls: false, resolving: false });
          setForceBuiltinAudio(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedExternalAudioSrc({ rawKey: trackCustomAudio, src: '', isHls: false, resolving: false });
          setForceBuiltinAudio(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [trackCustomAudio, forceBuiltinAudio, activeVaultKeyForEffect, matchedCachedVideoUrl, matchedCachedAudioUrl]);

  // Attach HLS.js onto hidden <audio> element whenever an OK.ru/VK external audio track returns an HLS stream
  useEffect(() => {
    if (audioHlsInstanceRef.current) {
      audioHlsInstanceRef.current.destroy();
      audioHlsInstanceRef.current = null;
    }
    const aud = audioRef.current;
    const isOfflineBlobAudio = Boolean(
      activeVaultKeyForEffect &&
        matchedCachedVideoUrl &&
        matchedCachedAudioUrl
    );
    if (!aud || isOfflineBlobAudio || !resolvedExternalAudioSrc.isHls || !resolvedExternalAudioSrc.src || forceBuiltinAudio) {
      return;
    }
    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: isMobileView ? 20 : 40,
        maxMaxBufferLength: isMobileView ? 35 : 70,
        backBufferLength: 8,
        maxBufferHole: 1.0,
        fragLoadingMaxRetry: 8,
        fragLoadingRetryDelay: 600,
      });
      audioHlsInstanceRef.current = hls;
      hls.loadSource(resolvedExternalAudioSrc.src);
      hls.attachMedia(aud);
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          setForceBuiltinAudio(true);
        }
      });
      return () => {
        hls.destroy();
        if (audioHlsInstanceRef.current === hls) audioHlsInstanceRef.current = null;
      };
    } else if (aud.canPlayType('application/vnd.apple.mpegurl')) {
      aud.src = resolvedExternalAudioSrc.src;
    }
  }, [resolvedExternalAudioSrc.src, resolvedExternalAudioSrc.isHls, forceBuiltinAudio, isMobileView, activeVaultKeyForEffect, matchedCachedVideoUrl, matchedCachedAudioUrl]);

  const rawExternalAudioUrl =
    offlinePlayableUrls &&
    activeOfflineKey &&
    offlinePlayableUrls.key === activeOfflineKey &&
    offlinePlayableUrls.audioUrl
      ? offlinePlayableUrls.audioUrl
      : resolvedExternalAudioSrc.rawKey === (trackCustomAudio || '')
      ? resolvedExternalAudioSrc.src
      : '';
  const activeExternalAudioUrl = useMemo(() => {
    if (!rawExternalAudioUrl || rawExternalAudioUrl.startsWith('blob:') || resolvedExternalAudioSrc.isHls) {
      return rawExternalAudioUrl;
    }
    if (proxyAudioTrackParam !== null) {
      if (rawExternalAudioUrl.includes('/api/okru-proxy')) {
        const cleaned = rawExternalAudioUrl.replace(/[&?]audio_track=[^&]*/gi, '');
        return `${cleaned}${cleaned.includes('?') ? '&' : '?'}audio_track=${proxyAudioTrackParam}`;
      }
    }
    return rawExternalAudioUrl;
  }, [rawExternalAudioUrl, resolvedExternalAudioSrc.isHls, proxyAudioTrackParam]);
  const isSameExternalAndMain =
    Boolean(activeExternalAudioUrl) &&
    Boolean(effectiveVideoSrc) &&
    activeExternalAudioUrl.trim() === effectiveVideoSrc.trim();
  const isOfflineFanDubAudioActive = Boolean(
    offlinePlayableUrls &&
    activeOfflineKey &&
    offlinePlayableUrls.key === activeOfflineKey &&
    offlinePlayableUrls.audioUrl
  );
  const isExternalAudioActive =
    (Boolean(trackCustomAudio) || isOfflineFanDubAudioActive) &&
    !forceBuiltinAudio &&
    !isSameExternalAndMain &&
    (isOfflineFanDubAudioActive || resolvedPlayerSource?.type === 'video' || isIframeFallbackActive || resolvedPlayerSource?.type === 'iframe');
  const activeEpForMode = (() => {
    if (activeStreamEp === null || !drama?.episodes?.length) return undefined;
    const seasonMatches = drama.episodes.filter(
      (ep) =>
        extractNumericEp(ep.episodeNumber) === activeStreamEp &&
        (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason)
    );
    const pool =
      seasonMatches.length > 0
        ? seasonMatches
        : drama.episodes.filter((ep) => extractNumericEp(ep.episodeNumber) === activeStreamEp);
    return (
      pool.find((ep) => ep.fanDubAudioMode === 'voice_only') ||
      pool.find(
        (ep) =>
          (ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed') &&
          Boolean(ep.fanDubCustomAudioLink)
      ) ||
      pool.find((ep) => ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed') ||
      pool[0]
    );
  })();
  const isVoiceOnlyAdMode =
    isExternalAudioActive &&
    !isOfflineFanDubAudioActive &&
    (activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed') &&
    activeEpForMode?.fanDubAudioMode === 'voice_only';
  const shouldMuteVideoForExternalAudio = isOfflineFanDubAudioActive || (isExternalAudioActive && !isVoiceOnlyAdMode);

  // Reset confirmed external audio state whenever episode/track/source changes
  useEffect(() => {
    setIsExternalAudioConfirmedPlaying(false);
    audioRetryStageRef.current = 0;
  }, [activeStreamEp, activeAudio, trackCustomAudio, forceBuiltinAudio, streamReloadNonce]);

  // Silent fallback timeout: allow enough time for HF/proxy retries, NEVER switch away during pause or buffering
  useEffect(() => {
    if (!isExternalAudioActive || isExternalAudioConfirmedPlaying || !isStreamUnlocked || !effectiveVideoSrc) {
      return;
    }
    const timeoutMs =
      isExtractorAudioUrl(trackCustomAudio) ||
      isExternalAudioFileUrl(trackCustomAudio) ||
      activeExternalAudioUrl.includes('/api/okru-proxy')
        ? 9500
        : 6500;
    const timer = window.setTimeout(() => {
      const vid = videoRef.current;
      const aud = audioRef.current;
      // Do NOT abandon the dubbed audio track while the main video is paused or still buffering
      if (!vid || vid.paused || vid.readyState < 3) {
        return;
      }
      if (aud && !aud.error) {
        if (aud.paused) {
          try {
            if (Math.abs(aud.currentTime - (vid.currentTime + audioSyncOffset)) > 0.3) {
              aud.currentTime = Math.max(0, vid.currentTime + audioSyncOffset);
            }
            aud.play().catch(() => {});
          } catch {}
        }
        return;
      }
      setIsExternalAudioConfirmedPlaying(false);
      setForceBuiltinAudio(true);
      restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
      vid.muted = userMasterMuted;
      if (!isSubtitleAudioOn) {
        vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
      }
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [
    isExternalAudioActive,
    isExternalAudioConfirmedPlaying,
    isStreamUnlocked,
    effectiveVideoSrc,
    trackCustomAudio,
    isAudioMuted,
    audioVolume,
    isSubtitleAudioOn,
    audioSyncOffset,
  ]);

  const currentSourceMeta = currentPlayingStream
    ? resolveVideoPlayerSource(currentPlayingStream.streamUrl, activeMirrorIndex)
    : null;

  const syncDetectedTracksState = (next: DetectedAudioTrackInfo[]) => {
    setDetectedAudioTracks((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (p, idx) =>
            p.enabled === next[idx].enabled &&
            p.label === next[idx].label &&
            p.language === next[idx].language &&
            p.isHindi === next[idx].isHindi
        )
      ) {
        return prev;
      }
      return next;
    });
  };

  const enforceHindiEmbeddedAudioLock = (
    vid: HTMLMediaElement | null,
    explicitTrackIdx: number | null = selectedEmbeddedTrackIdx
  ) => {
    const wantsHindi =
      activeAudio === 'Hindi Dubbed' ||
      activeAudio === 'Hindi Fan Dubbed' ||
      activeAudio === 'Fan Dubbed';

    if (vid) {
      lockHindiAudioTrackOnly(vid, explicitTrackIdx, wantsHindi);
    }

    const hlsTarget =
      isExternalAudioActive && audioHlsInstanceRef.current
        ? audioHlsInstanceRef.current
        : hlsInstanceRef.current;
    if (hlsTarget && hlsTarget.audioTracks && hlsTarget.audioTracks.length >= 2) {
      const hTracks = hlsTarget.audioTracks;
      let targetIdx =
        explicitTrackIdx !== null && explicitTrackIdx >= 0 && explicitTrackIdx < hTracks.length
          ? explicitTrackIdx
          : -1;
      if (targetIdx < 0) {
        if (wantsHindi) {
          const hiIdx = hTracks.findIndex(
            (t) =>
              /^(hi|hin|hindi|ind)$/i.test(t.lang || '') ||
              /(hindi|hin|हिंदी|हिन्दी|hinglish)/i.test(t.name || '')
          );
          if (hiIdx >= 0) {
            targetIdx = hiIdx;
          } else {
            const firstIsForeign =
              /^(ko|kor|zh|chi|cmn|zho|ja|jpn|th|tha|en|eng)$/i.test(hTracks[0]?.lang || '') ||
              /(korean|chinese|mandarin|japanese|thai|english|original)/i.test(hTracks[0]?.name || '');
            targetIdx = firstIsForeign ? 1 : 0;
          }
        } else {
          const origIdx = hTracks.findIndex(
            (t) =>
              /^(ko|kor|zh|chi|cmn|ja|jpn|th|tha|en|eng)/i.test(t.lang || '') ||
              /(original|korean|chinese|english|sub)/i.test(t.name || '')
          );
          targetIdx = origIdx >= 0 ? origIdx : 0;
        }
      }
      if (targetIdx >= 0 && hlsTarget.audioTrack !== targetIdx) {
        hlsTarget.audioTrack = targetIdx;
      }
    }

    const activeIdxFromState =
      explicitTrackIdx !== null
        ? explicitTrackIdx
        : proxyAudioTrackParam !== null && /^\d+$/.test(proxyAudioTrackParam)
        ? parseInt(proxyAudioTrackParam, 10)
        : null;

    const merged = mergeDetectedAudioTracks(
      probedAudioTracksRef.current,
      vid,
      hlsTarget?.audioTracks,
      activeIdxFromState
    );
    if (merged.length > 0) {
      syncDetectedTracksState(merged);
    }
  };

  const handleSelectAudioTrack = (trackIdx: number, trackLabel?: string) => {
    const vid = videoRef.current;
    const targetEl = isExternalAudioActive && audioRef.current ? audioRef.current : vid;
    const hlsTarget =
      isExternalAudioActive && audioHlsInstanceRef.current
        ? audioHlsInstanceRef.current
        : hlsInstanceRef.current;
    const targetIsHls = isExternalAudioActive ? resolvedExternalAudioSrc.isHls : isHlsVideoSrc;
    const hasNativeTracks = Boolean(
      ((targetEl as unknown as { audioTracks?: { length: number } })?.audioTracks?.length || 0) >= 2 ||
        (hlsTarget?.audioTracks?.length || 0) >= 2
    );

    setSelectedEmbeddedTrackIdx(trackIdx);
    setDetectedAudioTracks((prev) =>
      prev.map((tr) => ({ ...tr, enabled: tr.index === trackIdx }))
    );

    if (hasNativeTracks) {
      enforceHindiEmbeddedAudioLock(targetEl, trackIdx);
    } else if (!targetIsHls && vid) {
      if (!isExternalAudioActive) {
        pendingRestoreTimeRef.current = {
          time: Number.isFinite(vid.currentTime) ? vid.currentTime : 0,
          shouldPlay: !vid.paused,
        };
      }
      setProxyAudioTrackParam(String(trackIdx));
    } else {
      enforceHindiEmbeddedAudioLock(targetEl, trackIdx);
    }

    const labelText = trackLabel || detectedAudioTracks[trackIdx]?.label || `Track ${trackIdx + 1}`;
    showHudFeedback(`🔊 Audio Track ${trackIdx + 1}: ${labelText}`);
  };


  const enforceExternalAudioRouting = (vid: HTMLVideoElement | null) => {
    if (!vid) return;
    enforceHindiEmbeddedAudioLock(vid);
    if (shouldMuteVideoForExternalAudio) {
      if (audioRef.current) {
        enforceHindiEmbeddedAudioLock(audioRef.current);
      }
      silenceVideoForFdTrack(vid);
      if (videoAudioNodeRef.current && videoAudioNodeRef.current.el === vid) {
        videoAudioNodeRef.current.gain.gain.value = 0.0001;
      }
      if (studioAudioGraphRef.current && studioAudioGraphRef.current.el === vid) {
        studioAudioGraphRef.current.gain.gain.value = 0.0001;
      }
      return;
    }
    if (isVoiceOnlyAdMode) {
      if (audioRef.current) {
        enforceHindiEmbeddedAudioLock(audioRef.current);
      }
      if (videoAudioNodeRef.current && videoAudioNodeRef.current.el === vid) {
        videoAudioNodeRef.current.gain.gain.value = 1;
      }
      vid.muted = userMasterMuted;
      applyAdVocalRemoverFilter(vid);
      return;
    }
    if (videoAudioNodeRef.current && videoAudioNodeRef.current.el === vid) {
      videoAudioNodeRef.current.gain.gain.value = 1;
    }
    restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
    vid.muted = userMasterMuted;
    if (!isSubtitleAudioOn) {
      vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
    }
  };

  const applyStereoNodesMode = (
    entry: NonNullable<typeof videoAudioNodeRef.current>,
    mode: 'stereo' | 'left' | 'right'
  ) => {
    if (!entry.gainLL || !entry.gainLR || !entry.gainRL || !entry.gainRR) return;
    if (mode === 'left') {
      entry.gainLL.gain.value = 1;
      entry.gainLR.gain.value = 1;
      entry.gainRL.gain.value = 0;
      entry.gainRR.gain.value = 0;
    } else if (mode === 'right') {
      entry.gainLL.gain.value = 0;
      entry.gainLR.gain.value = 0;
      entry.gainRL.gain.value = 1;
      entry.gainRR.gain.value = 1;
    } else {
      entry.gainLL.gain.value = 1;
      entry.gainLR.gain.value = 0;
      entry.gainRL.gain.value = 0;
      entry.gainRR.gain.value = 1;
    }
  };

  const attachVideoSilenceRouter = (
    vid: HTMLVideoElement,
    shouldSilence: boolean,
    explicitStereoMode: 'stereo' | 'left' | 'right' = stereoChannelMode
  ) => {
    try {
      const srcUrl = vid.currentSrc || vid.src || '';
      const isSameOrigin =
        srcUrl.startsWith('/') ||
        srcUrl.startsWith('blob:') ||
        (typeof window !== 'undefined' && srcUrl.startsWith(window.location.origin));
      if (!isSameOrigin && vid.crossOrigin !== 'anonymous') {
        if (shouldSilence) setIsAudioCorsFallback((prev) => (prev ? prev : true));
        return;
      }

      let entry = videoAudioNodeRef.current;
      if (!entry || entry.el !== vid) {
        if (!canStartAudioContext()) {
          if (shouldSilence) setIsAudioCorsFallback((prev) => (prev ? prev : true));
          return;
        }
        if (entry) {
          entry.ctx.close().catch(() => {});
          videoAudioNodeRef.current = null;
        }
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          if (shouldSilence) setIsAudioCorsFallback((prev) => (prev ? prev : true));
          return;
        }
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(vid);
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const gainLL = ctx.createGain();
        const gainLR = ctx.createGain();
        const gainRL = ctx.createGain();
        const gainRR = ctx.createGain();
        const gain = ctx.createGain();
        gain.gain.value = shouldSilence ? 0.0001 : 1;

        source.connect(splitter);
        splitter.connect(gainLL, 0);
        splitter.connect(gainLR, 0);
        splitter.connect(gainRL, 1);
        splitter.connect(gainRR, 1);
        gainLL.connect(merger, 0, 0);
        gainRL.connect(merger, 0, 0);
        gainLR.connect(merger, 0, 1);
        gainRR.connect(merger, 0, 1);
        merger.connect(gain);
        gain.connect(ctx.destination);

        entry = { el: vid, ctx, gain, gainLL, gainLR, gainRL, gainRR };
        applyStereoNodesMode(entry, explicitStereoMode);
        videoAudioNodeRef.current = entry;
      } else {
        entry.gain.gain.value = shouldSilence ? 0.0001 : 1;
        applyStereoNodesMode(entry, explicitStereoMode);
      }
      if (entry.ctx.state === 'suspended' && canStartAudioContext()) {
        entry.ctx.resume().catch(() => {});
      }
      setIsAudioCorsFallback((prev) => (prev ? false : prev));
    } catch {
      if (shouldSilence) {
        setIsAudioCorsFallback((prev) => (prev ? prev : true));
      }
    }
  };

  const syncAudioToVideo = (forcePlay = false, immediateSeek = false) => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (!vid) return;

    // Strictly hold both streams paused at 0:00 while the 8-second Cinema Intro plays
    if (isCinematicIntroPlayingRef.current) {
      if (!vid.paused) vid.pause();
      if (aud && !aud.paused) aud.pause();
      if (!pendingRestoreTimeRef.current && vid.currentTime > 0.05) {
        try {
          vid.currentTime = 0;
        } catch {}
      }
      return;
    }

    if (!isExternalAudioActive || !aud) {
      restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
      vid.muted = userMasterMuted;
      if (!isSubtitleAudioOn && !audioWatermarkActiveRef.current) {
        vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
      }
      return;
    }

    if (aud.error) {
      setIsExternalAudioConfirmedPlaying(false);
      setForceBuiltinAudio(true);
      restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
      vid.muted = userMasterMuted;
      if (!isSubtitleAudioOn && !audioWatermarkActiveRef.current) {
        vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
      }
      return;
    }

    if (!audioWatermarkActiveRef.current) {
      aud.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
    }
    aud.muted = userMasterMuted;

    // FD{ep} full mode: strictly mute native <video> + all WebAudio gains; AD{ep} voice-only mode: keep <video> unmuted with -16dB vocal-remover + 45% BGM
    enforceExternalAudioRouting(vid);

    const baseRate = vid.playbackRate || playbackSpeed || 1;
    // Relaxed lockstep gate: allow audio to play once current video frame is ready (readyState >= 2)
    const videoReadyAndPlaying =
      vid.readyState >= 2 &&
      !vid.paused &&
      !vid.seeking &&
      !isMidStreamBufferingRef.current &&
      !bufferingPausedRef.current;

    const effectiveSyncOffset = audioSyncOffset + (activeEditProfile?.lipSyncOffsetSec || 0);
    const targetTime = Math.max(0, vid.currentTime + effectiveSyncOffset);
    const signedDrift = targetTime - aud.currentTime;
    const absDrift = Math.abs(signedDrift);

    if (
      Number.isFinite(targetTime) &&
      ((immediateSeek && absDrift > 0.35) || absDrift > 0.55)
    ) {
      try {
        aud.currentTime = targetTime;
        aud.playbackRate = baseRate;
      } catch {
        // Audio metadata not ready yet; onLoadedMetadata/onCanPlay will sync
      }
    } else if (videoReadyAndPlaying && absDrift >= 0.08 && absDrift <= 0.55) {
      // Smooth micro-rate nudge (0.96–1.04x) to avoid robotic hard jumps
      const nudgeFactor = signedDrift > 0 ? 1.04 : 0.96;
      aud.playbackRate = Number(Math.min(2.0, Math.max(0.25, baseRate * nudgeFactor)).toFixed(3));
    } else {
      aud.playbackRate = baseRate;
    }

    if (videoReadyAndPlaying && (forcePlay || aud.readyState >= 2)) {
      if (aud.paused && aud.readyState >= 2) {
        aud
          .play()
          .then(() => {
            setIsExternalAudioConfirmedPlaying(true);
            enforceExternalAudioRouting(videoRef.current);
          })
          .catch(() => {
            setIsExternalAudioConfirmedPlaying(false);
            if (videoRef.current) {
              restoreAdVocalRemoverFilter(videoRef.current, userMasterVolume, userMasterMuted);
              videoRef.current.muted = userMasterMuted;
              if (!isSubtitleAudioOn && !audioWatermarkActiveRef.current) {
                videoRef.current.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
              }
            }
          });
      }
    } else if (!aud.paused) {
      aud.pause();
    }
  };

  const applyHlsQualitySelection = (hls: Hls, qualityId: string) => {
    const levels = hls.levels || [];
    if (qualityId.startsWith('Auto')) {
      hls.config.maxBufferLength = isMobileView ? 15 : 35;
      hls.config.maxMaxBufferLength = isMobileView ? 30 : 60;
      if (Date.now() >= abrHoldUntilRef.current) {
        if (isMobileView && levels.length > 0) {
          const capIdx = levels.reduce((acc, lvl, idx) => {
            const h = lvl.height || 0;
            if (h > 0 && h <= 720 && h >= (levels[acc]?.height || 0)) {
              return idx;
            }
            return acc;
          }, -1);
          hls.autoLevelCapping = capIdx >= 0 ? capIdx : -1;
        } else {
          hls.autoLevelCapping = -1;
        }
      }
      hls.currentLevel = -1;
      hls.nextLevel = -1;
      hls.loadLevel = -1;
      return;
    }
    abrHoldUntilRef.current = 0;
    if (abrReleaseTimerRef.current !== null) {
      window.clearTimeout(abrReleaseTimerRef.current);
      abrReleaseTimerRef.current = null;
    }
    hls.autoLevelCapping = -1;
    const targetH =
      qualityId.includes('1080')
        ? 1080
        : qualityId.includes('720')
        ? 720
        : qualityId.includes('360')
        ? 360
        : 480;
    if (targetH >= 1080) {
      hls.config.maxBufferLength = isMobileView ? 18 : 35;
      hls.config.maxMaxBufferLength = isMobileView ? 32 : 60;
    } else if (targetH === 720) {
      hls.config.maxBufferLength = isMobileView ? 20 : 30;
      hls.config.maxMaxBufferLength = isMobileView ? 35 : 55;
    } else {
      hls.config.maxBufferLength = isMobileView ? 12 : 18;
      hls.config.maxMaxBufferLength = isMobileView ? 22 : 36;
    }
    if (levels.length > 0) {
      let bestIdx = levels.length - 1;
      if (targetH >= 1080) {
        bestIdx = levels.reduce((acc, lvl, idx) =>
          (lvl.height || 0) >= (levels[acc]?.height || 0) ? idx : acc, 0
        );
      } else if (targetH === 720) {
        bestIdx = levels.reduce((acc, lvl, idx) => {
          const dCurr = Math.abs((lvl.height || 0) - 720);
          const dBest = Math.abs((levels[acc]?.height || 0) - 720);
          return dCurr <= dBest ? idx : acc;
        }, 0);
      } else if (targetH === 360) {
        const idx360 = levels.findIndex((l) => (l.height || 9999) <= 360);
        bestIdx = idx360 >= 0 ? idx360 : 0;
      } else {
        const idx480 = levels.findIndex((l) => (l.height || 9999) <= 480);
        bestIdx = idx480 >= 0 ? idx480 : 0;
      }
      hls.currentLevel = bestIdx;
      hls.nextLevel = bestIdx;
      hls.loadLevel = bestIdx;
    }
  };

  // Attach HLS.js whenever an adaptive .m3u8 stream (direct or /api/okru-proxy) is loaded
  useEffect(() => {
    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.destroy();
      hlsInstanceRef.current = null;
    }
    hlsStallTimestampsRef.current = [];
    const vid = videoRef.current;
    if (!vid || !isHlsVideoSrc || !effectiveVideoSrc) return;

    const tryProgressiveMp4Fallback = (): boolean => {
      const candidates = (asyncResolvedStream.qualities || []).filter((q) => {
        const playableUrl = q.proxiedUrl || q.url;
        return Boolean(
          playableUrl &&
            !/\.m3u8(\?|#|$)/i.test(playableUrl) &&
            playableUrl !== effectiveVideoSrc
        );
      });
      if (candidates.length === 0) return false;
      const parseHeight = (label?: string): number => {
        const m = String(label || '').match(/(\d{3,4})p?/i);
        return m ? parseInt(m[1], 10) : 480;
      };
      const capH = isMobileView ? 480 : 720;
      const preferred =
        candidates
          .filter((c) => parseHeight(c.label) <= capH)
          .sort((a, b) => parseHeight(b.label) - parseHeight(a.label))[0] || candidates[0];
      const preferredPlayableUrl = preferred?.proxiedUrl || preferred?.url;
      if (!preferredPlayableUrl) return false;
      const resumeAt = vid.currentTime || 0;
      if (resumeAt > 1) {
        pendingRestoreTimeRef.current = { time: resumeAt, shouldPlay: !vid.paused };
      }
      hlsStallTimestampsRef.current = [];
      setAsyncResolvedStream((prev) => ({
        ...prev,
        key: asyncResolveKey,
        status: 'ready',
        src: preferredPlayableUrl,
      }));
      showHudFeedback('⚡ Switched to High-Speed Stable Stream');
      return true;
    };

    if (Hls.isSupported()) {
      const isLowDataQuality = selectedQuality.includes('360') || selectedQuality.includes('480');
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        capLevelToPlayerSize: true,
        startFragPrefetch: !isLowDataQuality,
        startLevel: 0,
        maxBufferHole: 1.0,
        backBufferLength: isMobileView ? 15 : 15,
        maxBufferSize: isMobileView ? 24 * 1000 * 1000 : 50 * 1000 * 1000,
        highBufferWatchdogPeriod: 2,
        nudgeMaxRetry: 5,
        abrEwmaDefaultEstimate: isMobileView ? 1000000 : 3500000,
        abrBandWidthFactor: 0.8,
        abrBandWidthUpFactor: 0.55,
        maxBufferLength: isMobileView ? 15 : isLowDataQuality ? 18 : 35,
        maxMaxBufferLength: isMobileView ? 30 : isLowDataQuality ? 36 : 60,
        manifestLoadingTimeOut: 12000,
        fragLoadingTimeOut: 15000,
        fragLoadingMaxRetry: 8,
        fragLoadingRetryDelay: 600,
        xhrSetup: (xhr, reqUrlStr) => {
          try {
            if (reqUrlStr.includes('/api/okru-proxy')) {
              xhr.withCredentials = true;
              xhr.setRequestHeader('X-AFP-Stream', '1');
              const did =
                localStorage.getItem('asiaflix_device_install_id_v1') ||
                localStorage.getItem('afp_device_install_id') ||
                '';
              if (did) xhr.setRequestHeader('X-AFP-Device-Id', did);
              if (activeRotatedTokenRef.current && reqUrlStr.includes('st=')) {
                const u = new URL(reqUrlStr, window.location.origin);
                if (u.pathname === '/api/okru-proxy' && u.pathname.endsWith('.m3u8')) {
                  u.searchParams.set('st', activeRotatedTokenRef.current);
                  xhr.open('GET', u.pathname + u.search, true);
                }
              }
            }
          } catch {}
        },
      });
      hlsInstanceRef.current = hls;
      hls.loadSource(effectiveVideoSrc);
      hls.attachMedia(vid);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        applyHlsQualitySelection(hls, selectedQuality);
        enforceHindiEmbeddedAudioLock(vid);
        setIsVideoLoading(false);
        setIsVideoFrameReady(true);
        const pending = pendingRestoreTimeRef.current;
        if (pending) {
          try {
            vid.currentTime = pending.time;
          } catch {}
          pendingRestoreTimeRef.current = null;
        }
        if (!isCinematicIntroPlayingRef.current) {
          vid.play().catch(() => {});
        }
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        enforceHindiEmbeddedAudioLock(vid);
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (
          data.type === Hls.ErrorTypes.NETWORK_ERROR ||
          data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR
        ) {
          const nowTs = Date.now();
          hlsStallTimestampsRef.current = [
            ...hlsStallTimestampsRef.current.filter((ts) => nowTs - ts <= 25000),
            nowTs,
          ];
          const recent20sCount = hlsStallTimestampsRef.current.filter((ts) => nowTs - ts <= 20000).length;
          if (
            recent20sCount >= 2 &&
            selectedQuality.startsWith('Auto') &&
            hls.currentLevel > 0 &&
            nowTs >= abrHoldUntilRef.current
          ) {
            const nextSafeIdx = Math.max(0, hls.currentLevel - 1);
            hls.autoLevelCapping = nextSafeIdx;
            hls.nextLevel = nextSafeIdx;
            abrHoldUntilRef.current = nowTs + 45000;
            showHudFeedback('Adapting quality for smooth playback');
            if (abrReleaseTimerRef.current !== null) {
              window.clearTimeout(abrReleaseTimerRef.current);
            }
            abrReleaseTimerRef.current = window.setTimeout(() => {
              abrReleaseTimerRef.current = null;
              const activeHls = hlsInstanceRef.current;
              if (!activeHls || !selectedQuality.startsWith('Auto')) return;
              if (isMobileView && (activeHls.levels || []).length > 0) {
                const capIdx = activeHls.levels.reduce((acc, lvl, idx) => {
                  const h = lvl.height || 0;
                  if (h > 0 && h <= 720 && h >= (activeHls.levels[acc]?.height || 0)) {
                    return idx;
                  }
                  return acc;
                }, -1);
                activeHls.autoLevelCapping = capIdx >= 0 ? capIdx : -1;
              } else {
                activeHls.autoLevelCapping = -1;
              }
            }, 45000);
          }
          if (hlsStallTimestampsRef.current.length >= 4 && tryProgressiveMp4Fallback()) {
            return;
          }
        }
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            if (tryProgressiveMp4Fallback()) return;
            if (attemptFreshOkVkRecovery()) return;
            setIsVideoLoading(false);
            setIsMidStreamBuffering(false);
            const tgMetaFallback =
              resolvedPlayerSource?.asyncProvider?.provider === 'telegram'
                ? getTelegramVaultMeta(resolvedPlayerSource.asyncProvider.rawUrl)
                : null;
            const prov = resolvedPlayerSource?.asyncProvider?.provider;
            if (tgMetaFallback?.embedFallbackUrl) {
              setAsyncResolvedStream({
                key: asyncResolveKey,
                status: 'iframe',
                src: tgMetaFallback.embedFallbackUrl,
                provider: 'telegram',
              });
            } else if (
              resolvedPlayerSource?.asyncProvider &&
              prov !== 'telegram' &&
              prov !== 'okru' &&
              prov !== 'vk' &&
              resolvedPlayerSource.src
            ) {
              setAsyncResolvedStream({
                key: asyncResolveKey,
                status: 'iframe',
                src: resolvedPlayerSource.src,
                provider: prov,
              });
            } else if (autoSwitchAttemptRef.current < 3 && (currentSourceMeta?.mirrors?.length || 0) > 1) {
              autoSwitchAttemptRef.current += 1;
              handleSwitchBackupServer();
            } else {
              setIsVideoPlaying(false);
              setVideoPlaybackError('Stream node temporarily busy. Please tap Retry Fresh Node.');
            }
          }
        }
      });
      return () => {
        if (abrReleaseTimerRef.current !== null) {
          window.clearTimeout(abrReleaseTimerRef.current);
          abrReleaseTimerRef.current = null;
        }
        hls.destroy();
        if (hlsInstanceRef.current === hls) hlsInstanceRef.current = null;
      };
    } else if (vid.canPlayType('application/vnd.apple.mpegurl')) {
      vid.src = effectiveVideoSrc;
    }
  }, [effectiveVideoSrc, isHlsVideoSrc, streamReloadNonce, activeStreamEp, activeAudio]);

  // Progressive MP4 background pre-buffer trigger ONLY if network is idle
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || isHlsVideoSrc || !effectiveVideoSrc) return;
    if (vid.networkState === 0) {
      try {
        vid.load();
      } catch {
        // ignore load errors
      }
    }
  }, [effectiveVideoSrc, isHlsVideoSrc]);

  // CORS-safe probe on active video load ONLY (includes AD{ep} voice-only mode so WebAudio BGM filter works)
  const activeAudibleUrl =
    (!isExternalAudioActive || isVoiceOnlyAdMode) && resolvedPlayerSource?.type === 'video' ? effectiveVideoSrc : '';
  const wantsAudioStudio =
    (!isExternalAudioActive || isVoiceOnlyAdMode) &&
    !shouldMuteVideoForExternalAudio &&
    !isSubtitleAudioOn &&
    (audioEqMode !== 'normal' || volumeBoost > 100);
  const wantsCorsVideo = Boolean(activeAudibleUrl);

  useEffect(() => {
    if (!wantsCorsVideo || !activeAudibleUrl) {
      setAudibleCorsSupported(false);
      return;
    }
    if (activeAudibleUrl.startsWith('/')) {
      setAudibleCorsSupported(true);
      return;
    }
    if (!/^https?:\/\//i.test(activeAudibleUrl)) {
      setAudibleCorsSupported(false);
      return;
    }
    if (activeAudibleUrl in corsCheckCacheRef.current) {
      setAudibleCorsSupported(corsCheckCacheRef.current[activeAudibleUrl]);
      return;
    }
    let cancelled = false;
    fetch(activeAudibleUrl, { method: 'HEAD', mode: 'cors' })
      .then((res) => {
        const ok = res.ok;
        corsCheckCacheRef.current[activeAudibleUrl] = ok;
        if (!cancelled) {
          setAudibleCorsSupported(ok);
        }
      })
      .catch(() => {
        corsCheckCacheRef.current[activeAudibleUrl] = false;
        if (!cancelled) setAudibleCorsSupported(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wantsCorsVideo, activeAudibleUrl]);

  const applyStudioEqGraph = (audibleEl: HTMLMediaElement | null) => {
    if (!audibleEl || !wantsAudioStudio || !audibleCorsSupported) {
      if (studioAudioGraphRef.current) {
        try {
          const g = studioAudioGraphRef.current;
          g.highpass.frequency.value = 10;
          g.lowshelf.gain.value = 0;
          g.peaking.gain.value = 0;
          g.highshelf.gain.value = 0;
          g.compressor.threshold.value = 0;
          g.compressor.ratio.value = 1;
          g.gain.gain.value = isAudioMuted ? 0 : Math.min(1, Math.max(0, audioVolume));
        } catch {
          // ignore
        }
      }
      return;
    }
    try {
      let graph = studioAudioGraphRef.current;
      if (!graph || graph.el !== audibleEl) {
        if (!canStartAudioContext()) return;
        if (graph) {
          graph.ctx.close().catch(() => {});
          studioAudioGraphRef.current = null;
        }
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audibleEl);

        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 10;

        const lowshelf = ctx.createBiquadFilter();
        lowshelf.type = 'lowshelf';
        lowshelf.frequency.value = 95;
        lowshelf.gain.value = 0;

        const peaking = ctx.createBiquadFilter();
        peaking.type = 'peaking';
        peaking.frequency.value = 2200;
        peaking.Q.value = 1.1;
        peaking.gain.value = 0;

        const highshelf = ctx.createBiquadFilter();
        highshelf.type = 'highshelf';
        highshelf.frequency.value = 8000;
        highshelf.gain.value = 0;

        const compressor = ctx.createDynamicsCompressor();
        const gain = ctx.createGain();

        source.connect(highpass);
        highpass.connect(lowshelf);
        lowshelf.connect(peaking);
        peaking.connect(highshelf);
        highshelf.connect(compressor);
        compressor.connect(gain);
        gain.connect(ctx.destination);

        graph = { el: audibleEl, ctx, highpass, lowshelf, peaking, highshelf, compressor, gain };
        studioAudioGraphRef.current = graph;
      }

      if (graph.ctx.state === 'suspended' && canStartAudioContext()) {
        graph.ctx.resume().catch(() => {});
      }

      // Reset then apply active EQ profile
      graph.highpass.frequency.value = audioEqMode === 'dialogue' ? 110 : 10;
      graph.peaking.gain.value = audioEqMode === 'dialogue' ? 7 : 0;
      graph.lowshelf.gain.value = audioEqMode === 'bass3d' ? 8 : 0;
      graph.highshelf.gain.value = audioEqMode === 'bass3d' ? 4 : 0;
      if (audioEqMode === 'night') {
        graph.compressor.threshold.value = -28;
        graph.compressor.ratio.value = 8;
        graph.compressor.knee.value = 20;
      } else {
        graph.compressor.threshold.value = 0;
        graph.compressor.ratio.value = 1;
      }

      const effectiveBoost = Math.max(100, volumeBoost, activeEditProfile?.audioGainBoost || 100);
      const boostMult = effectiveBoost / 100;
      graph.gain.gain.value = isAudioMuted ? 0 : Math.min(2.2, Math.max(0, audioVolume * boostMult));
    } catch {
      // Fallback safely to native audio
    }
  };

  // Keep master audio volume, mute, EQ, 200% boost & lip-sync offset synchronized cleanly
  useEffect(() => {
    const aud = audioRef.current;
    const vid = videoRef.current;
    const effectiveBoost = Math.max(100, volumeBoost, activeEditProfile?.audioGainBoost || 100);
    const effectiveSync = audioSyncOffset + (activeEditProfile?.lipSyncOffsetSec || 0);
    const nativeVol = userMasterMuted
      ? 0
      : Math.min(1, Math.max(0, userMasterVolume * (audibleCorsSupported && wantsAudioStudio ? 1 : effectiveBoost / 100)));

    voiceEngineRef.current?.setExternalAudioMode(shouldMuteVideoForExternalAudio);
    voiceEngineRef.current?.attachVideo(vid);

    if (isExternalAudioActive) {
      if (vid) {
        enforceExternalAudioRouting(vid);
        if (!shouldMuteVideoForExternalAudio && !isVoiceOnlyAdMode && !isSubtitleAudioOn) {
          vid.volume = audibleCorsSupported && wantsAudioStudio ? (userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume))) : nativeVol;
        }
      }
      if (aud && vid) {
        if (isCinematicIntroPlayingRef.current) {
          if (!vid.paused) vid.pause();
          if (!aud.paused) aud.pause();
          return;
        }
        aud.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
        aud.muted = userMasterMuted;
        aud.playbackRate = vid.playbackRate || playbackSpeed;
        const targetTime = Math.max(0, vid.currentTime + effectiveSync);
        if (Number.isFinite(targetTime) && Math.abs(aud.currentTime - targetTime) > 0.45) {
          try {
            aud.currentTime = targetTime;
          } catch {
            // Audio not loaded yet
          }
        }
        if (vid.readyState >= 2 && !vid.paused) {
          if (aud.paused) {
            aud
              .play()
              .then(() => {
                setIsExternalAudioConfirmedPlaying(true);
                enforceExternalAudioRouting(videoRef.current);
              })
              .catch(() => {});
          }
        } else if (!aud.paused) {
          aud.pause();
        }
      }
    } else {
      if (aud && !aud.paused) {
        aud.pause();
      }
      if (vid) {
        if (videoAudioNodeRef.current && videoAudioNodeRef.current.el === vid) {
          videoAudioNodeRef.current.gain.gain.value = 1;
        }
        if (!isSubtitleAudioOn) {
          restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
          vid.volume = audibleCorsSupported && wantsAudioStudio ? (userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume))) : nativeVol;
        }
        vid.muted = userMasterMuted;
        applyStudioEqGraph(vid);
      }
    }
  }, [userMasterVolume, userMasterMuted, audioVolume, isAudioMuted, audioSyncOffset, activeEditProfile?.lipSyncOffsetSec, activeEditProfile?.audioGainBoost, isExternalAudioActive, isVoiceOnlyAdMode, shouldMuteVideoForExternalAudio, trackCustomAudio, activeAudio, audioEqMode, volumeBoost, audibleCorsSupported, wantsAudioStudio, isSubtitleAudioOn]);

  // Detect burned-in subtitles in lower video subtitle zone (78%–92% height) via canvas pixel contrast
  const detectLowerRegionHardSubs = (vid: HTMLVideoElement) => {
    if (isMobileView) return;
    if (subBackdropMode !== 'auto' || hardSubCorsBlockedRef.current || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
      return;
    }
    const now = Date.now();
    if (now - lastHardSubScanMsRef.current < 2500) return;
    lastHardSubScanMsRef.current = now;

    try {
      if (!hardSubCanvasRef.current) {
        hardSubCanvasRef.current = document.createElement('canvas');
        hardSubCanvasRef.current.width = 160;
        hardSubCanvasRef.current.height = 28;
      }
      const canvas = hardSubCanvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const sx = Math.floor(vid.videoWidth * 0.18);
      const sw = Math.max(16, Math.floor(vid.videoWidth * 0.64));
      const sy = Math.floor(vid.videoHeight * 0.78);
      const sh = Math.max(8, Math.floor(vid.videoHeight * 0.14));

      ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

      let brightContrastHits = 0;
      let rowsWithText = 0;
      for (let y = 0; y < canvas.height; y++) {
        let rowHits = 0;
        let prevLuma = 0;
        for (let x = 0; x < canvas.width; x++) {
          const idx = (y * canvas.width + x) * 4;
          const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (x > 0 && ((luma >= 210 && Math.abs(luma - prevLuma) >= 75) || (prevLuma >= 210 && Math.abs(luma - prevLuma) >= 75))) {
            rowHits++;
          }
          prevLuma = luma;
        }
        if (rowHits >= 4 && rowHits <= 70) {
          rowsWithText++;
          brightContrastHits += rowHits;
        }
      }

      const detected = rowsWithText >= 2 && brightContrastHits >= 14;
      setDetectedHardcodedSubs((prev) => (prev === detected ? prev : detected));
    } catch {
      hardSubCorsBlockedRef.current = true;
    }
  };

  const shouldBlurSubArea =
    subBackdropMode === 'blur' ||
    (subBackdropMode === 'auto' &&
      (hardSubCorsBlockedRef.current ? hasHardcodedSubtitles : detectedHardcodedSubs));

  const getSubtitleIndicesAtTime = (tNow: number) => {
    if (activeSubLang === 'off' || parsedSubCues.length === 0) {
      return { matchedIdx: -1, matchedCue: null, upcomingIdx: -1 };
    }
    const adjTime = tNow - subSyncOffset;
    const matchedIdx = parsedSubCues.findIndex((c) => adjTime >= c.start && adjTime <= c.end);
    const matchedCue = matchedIdx >= 0 ? parsedSubCues[matchedIdx] : null;
    const upcomingIdx =
      matchedIdx >= 0 ? matchedIdx : parsedSubCues.findIndex((c) => c.start > adjTime);
    return { matchedIdx, matchedCue, upcomingIdx };
  };

  const getVoiceIndicesAtTime = (tNow: number) => {
    const voiceCues = activeAiDubTrack ? aiDubCues : parsedSubCues;
    if (!isSubtitleAudioOn || voiceCues.length === 0) {
      return { matchedIdx: -1, matchedCue: null, upcomingIdx: -1 };
    }
    const matchedIdx = voiceCues.findIndex((c) => tNow >= c.start && tNow <= c.end);
    const matchedCue = matchedIdx >= 0 ? voiceCues[matchedIdx] : null;
    const upcomingIdx =
      matchedIdx >= 0 ? matchedIdx : voiceCues.findIndex((c) => c.start > tNow);
    return { matchedIdx, matchedCue, upcomingIdx };
  };

  const getSecondarySubtitleCueAtTime = (tNow: number) => {
    if (secondarySubLang === 'off' || parsedSecondarySubCues.length === 0) return null;
    return parsedSecondarySubCues.find((c) => tNow >= c.start && tNow <= c.end) || null;
  };

  const syncSubtitleAndVoiceOnTime = (tNow: number, isSeekEvent: boolean, isPaused: boolean) => {
    const { matchedIdx, matchedCue } = getSubtitleIndicesAtTime(tNow);
    const secCue = getSecondarySubtitleCueAtTime(tNow);
    const voiceIdxState = getVoiceIndicesAtTime(tNow);

    // Zero caption-gap flashing brand watermark
    setIsInCaptionGapWatermark((prev) => (prev ? false : prev));

    if ((activeCueRef.current?.id ?? null) !== (matchedCue?.id ?? null)) {
      activeCueRef.current = matchedCue;
      setActiveCue(matchedCue);
      if (matchedCue && matchedIdx >= 0) {
        const len = parsedSubCues.length;
        const p35 = Math.floor(len * 0.35);
        const p70 = Math.floor(len * 0.7);
        const pEnd = Math.max(0, len - 2);
        const shouldPrefix =
          len < 4
            ? matchedIdx === 0
            : matchedIdx === 2 || matchedIdx === p35 || matchedIdx === p70 || matchedIdx === pEnd;
        setCaptionShowBrandPrefix(shouldPrefix);
      } else {
        setCaptionShowBrandPrefix(false);
      }
    }

    if ((activeSecondaryCueRef.current?.id ?? null) !== (secCue?.id ?? null)) {
      activeSecondaryCueRef.current = secCue;
      setActiveSecondaryCue(secCue);
    }

    if (isSubtitleAudioOn && !isSeekEvent && !isPaused) {
      voiceEngineRef.current?.onActiveCueChanged(voiceIdxState.matchedIdx);
    }
    if (isSeekEvent && isSubtitleAudioOn) {
      voiceEngineRef.current?.handleSeek(voiceIdxState.matchedIdx, voiceIdxState.upcomingIdx, isPaused);
    }
  };

  useEffect(() => {
    if (!isCulturalGlossaryOn || activeSubLang === 'off' || isMiniPlayer || !activeCue?.text) {
      return;
    }
    const match = findCulturalPhraseMatch(activeCue.text, seenCulturalTermsRef.current);
    if (!match) return;
    seenCulturalTermsRef.current.add(match.term);
    setCulturalLensToast(match);
    if (culturalLensTimerRef.current !== null) {
      window.clearTimeout(culturalLensTimerRef.current);
    }
    culturalLensTimerRef.current = window.setTimeout(() => {
      setCulturalLensToast(null);
      culturalLensTimerRef.current = null;
    }, 4500);
  }, [activeCue?.id, activeCue?.text, isCulturalGlossaryOn, activeSubLang, isMiniPlayer]);

  const buildFallbackStoryGuideCues = (): SubtitleCue[] => {
    const baseText =
      (wikiDetails?.storyParagraphs && wikiDetails.storyParagraphs.length > 0
        ? wikiDetails.storyParagraphs.slice(0, 3).join(' ')
        : drama?.synopsis) ||
      `${drama?.title || 'This series'} brings intense drama, unforgettable emotions, and gripping twists.`;
    const sentences = baseText
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10)
      .slice(0, 8);
    if (sentences.length === 0) {
      sentences.push(`Now streaming ${drama?.title || 'this series'} with AI voice narration and original background music.`);
    }
    return sentences.map((text, i) => ({
      id: 9000 + i + 1,
      start: 2 + i * 22,
      end: 2 + i * 22 + 12,
      text,
    }));
  };

  const handleSelectAiDubTrack = async (langCode: string | null) => {
    const engine = voiceEngineRef.current;
    const vid = videoRef.current;

    if (!langCode) {
      setActiveAiDubTrack(null);
      setAiDubCues([]);
      setIsAiDubLoading(false);
      if (isSubtitleAudioOn) {
        engine?.disable();
        setIsSubtitleAudioOn(false);
      }
      showHudFeedback('🔊 Studio Audio Active (AI Dub Off)');
      return;
    }

    const normalizedDubCode =
      langCode === 'hi' || langCode === 'hindi' || langCode === 'hin' ? 'hinglish' : langCode;
    const option = AI_DUB_AUDIO_TRACKS.find((t) => t.code === normalizedDubCode);
    if (!option || !engine) {
      setIsAiDubLoading(false);
      return;
    }

    setActiveAiDubTrack(option.code);
    setIsAiDubLoading(true);
    showHudFeedback(`🎙️ Preparing ${option.label} AI Dub (BGM Preserved)...`);

    try {
      let baseCues: SubtitleCue[] = [];
      let baseLang = 'auto';

      const directMatch = availableSubLanguages.find(
        (s) => s.code === option.code && s.isDirect && s.url
      );
      if (directMatch?.url) {
        const normUrl = normalizeSubtitleUrl(directMatch.url);
        if (aiDubBaseCuesCacheRef.current[normUrl]) {
          baseCues = aiDubBaseCuesCacheRef.current[normUrl];
        } else {
          const txt = await fetchSubtitleTextWithFallback(normUrl);
          baseCues = parseSrtOrVttContent(txt);
          if (baseCues.length > 0) aiDubBaseCuesCacheRef.current[normUrl] = baseCues;
        }
        baseLang = option.gtxCode;
      } else if (parsedSubCues.length > 0 && activeSubLang !== 'off') {
        baseCues = parsedSubCues;
        const activeMeta = availableSubLanguages.find((s) => s.code === activeSubLang);
        baseLang = activeMeta?.gtxCode || activeSubLang;
      } else {
        const preferredBase =
          availableSubLanguages.find((s) => s.isDirect && s.code === 'en' && s.url) ||
          availableSubLanguages.find((s) => s.isDirect && s.code === 'hinglish' && s.url) ||
          availableSubLanguages.find((s) => s.isDirect && s.url) ||
          availableSubLanguages.find((s) => s.url);
        if (preferredBase?.url) {
          const normUrl = normalizeSubtitleUrl(preferredBase.url);
          if (aiDubBaseCuesCacheRef.current[normUrl]) {
            baseCues = aiDubBaseCuesCacheRef.current[normUrl];
          } else {
            const txt = await fetchSubtitleTextWithFallback(normUrl);
            baseCues = parseSrtOrVttContent(txt);
            if (baseCues.length > 0) aiDubBaseCuesCacheRef.current[normUrl] = baseCues;
          }
          baseLang = preferredBase.gtxCode || preferredBase.code;
        }
      }

      if (baseCues.length === 0 && drama?.id) {
        const storedAuto = await getAutoSubtitles(drama.id, activeStreamEp || 1, selectedSeason);
        if (storedAuto.length > 0) {
          baseCues = storedAuto;
          baseLang = 'en';
        } else {
          const generatedAuto = await generateAutoEpisodeSubtitles({
            dramaId: drama.id,
            dramaTitle: drama.title,
            epNum: activeStreamEp || 1,
            seasonNum: selectedSeason,
            synopsis: effectiveSynopsis || drama.synopsis,
            storyParagraphs: wikiDetails?.storyParagraphs,
            cast: resolvedCastAndDirector.cast.map((c) => c.name),
            durationSec: videoDuration || 2700,
          });
          if (generatedAuto.length > 0) {
            baseCues = generatedAuto;
            baseLang = 'en';
          }
        }
      }

      if (baseCues.length === 0) {
        baseCues = buildFallbackStoryGuideCues();
        baseLang = 'en';
      }

      const cleanedBaseCues = baseCues
        .map((c) => ({ ...c, text: cleanSpokenTextForDub(c.text) }))
        .filter((c) => Boolean(c.text.trim()));
      const cuesToTranslate = cleanedBaseCues.length > 0 ? cleanedBaseCues : baseCues;

      const finalCues =
        baseLang.toLowerCase() === option.gtxCode.toLowerCase() && option.code !== 'hinglish'
          ? cuesToTranslate
          : (
              await translateSubtitleCues(
                cuesToTranslate,
                option.code === 'hinglish' ? 'hinglish' : option.gtxCode,
                `aidub:${drama?.id || 'ep'}:s${selectedSeason}:ep${activeStreamEp || 1}:${option.code}`
              )
            ).map((c) => ({ ...c, text: cleanSpokenTextForDub(c.text) || c.text }));

      setAiDubCues(finalCues);
      setIsAiDubLoading(false);

      const curTime = vid?.currentTime ?? 0;
      const isPaused = vid ? vid.paused : true;
      if (vid && !shouldMuteVideoForExternalAudio && !isAudioMuted && vid.volume < 0.99) {
        vid.volume = 1.0;
      }
      if (drama?.id) {
        engine.setEpisodeVaultContext(drama.id, activeStreamEp || 1, '', selectedSeason);
      }
      engine.setLanguage(option.code, option.langTag);
      engine.setVoicePersona(voicePersona);
      engine.attachVideo(vid);
      engine.setExternalAudioMode(false);
      engine.setPlaybackRate(effectivePlaybackRate);
      engine.setCues(finalCues);
      const matchedIdx = finalCues.findIndex((c) => curTime >= c.start && curTime <= c.end);
      const upcomingIdx =
        matchedIdx >= 0 ? matchedIdx : finalCues.findIndex((c) => c.start > curTime);
      engine.enable(matchedIdx, upcomingIdx, isPaused);
      setIsSubtitleAudioOn(true);
      showHudFeedback(`🎙️ ${option.label} AI Dub Active • Original BGM Preserved`);
    } catch {
      setIsAiDubLoading(false);
    }
  };

  const handleToggleSubtitleAudio = () => {
    const engine = voiceEngineRef.current;
    if (!engine) return;
    const vid = videoRef.current;
    if (isSubtitleAudioOn) {
      engine.disable();
      setIsSubtitleAudioOn(false);
      setActiveAiDubTrack(null);
      showHudFeedback('🔇 Subtitle Audio: OFF');
      return;
    }

    // Auto-select unified Hinglish track if Subtitles are currently OFF
    let selectedTrack = availableSubLanguages.find((s) => s.code === activeSubLang);
    if (activeSubLang === 'off' && availableSubLanguages.length > 0) {
      selectedTrack =
        availableSubLanguages.find((s) => s.code === 'hinglish') || availableSubLanguages[0];
      setActiveSubLang(selectedTrack.code);
    }

    const curTime = vid?.currentTime ?? 0;
    const isPaused = vid ? vid.paused : true;
    if (selectedTrack) {
      engine.setLanguage(selectedTrack.code, selectedTrack.langTag);
    }
    engine.setVoicePersona(voicePersona);
    engine.attachVideo(vid);
    engine.setExternalAudioMode(shouldMuteVideoForExternalAudio);
    engine.setPlaybackRate(playbackSpeed);
    engine.setCues(parsedSubCues);
    const matchedIdx = parsedSubCues.findIndex((c) => curTime >= c.start && curTime <= c.end);
    const upcomingIdx =
      matchedIdx >= 0 ? matchedIdx : parsedSubCues.findIndex((c) => c.start > curTime);
    engine.enable(matchedIdx, upcomingIdx, isPaused);
    setIsSubtitleAudioOn(true);
    showHudFeedback('🔊 Subtitle Audio: ON (BGM-Preserved Mode)');
  };

  const handleSelectSubLang = (langCode: string) => {
    const lowerLang = (langCode || '').trim().toLowerCase();
    const normCode =
      lowerLang === 'hin' || lowerLang === 'hindi'
        ? 'hi'
        : lowerLang === 'hng' || lowerLang === 'hinglish'
        ? 'hinglish'
        : langCode;
    userManualSubSelectionKeyRef.current = currentSubScopeKey;
    setActiveSubLang(normCode);
    setActiveCue(null);
    activeCueRef.current = null;
    const isFanDubActiveLocked = activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed';
    if (normCode === 'off') {
      if (isSubtitleAudioOn && !activeAiDubTrack && !isFanDubActiveLocked) {
        voiceEngineRef.current?.disable();
        setIsSubtitleAudioOn(false);
      }
      showHudFeedback('💬 Subtitles: Off');
    } else if (normCode === 'local') {
      if (!activeAiDubTrack && !isFanDubActiveLocked) {
        voiceEngineRef.current?.setLanguage('hinglish', 'hi-IN');
      }
      showHudFeedback('💬 Subtitles: Local File Active');
    } else {
      const matched = availableSubLanguages.find((s) => s.code === normCode);
      if (matched) {
        if (!activeAiDubTrack && !isFanDubActiveLocked) {
          voiceEngineRef.current?.setLanguage(matched.code, matched.langTag);
        }
        showHudFeedback(
          matched.isDirect
            ? `💬 ${matched.label} Active`
            : `🌐 Translating to ${matched.label}...`
        );
      }
    }
  };

  // Auto-Fetch & Parse Remote .SRT / .MD.SRT / .VTT Subtitle File (+ On-The-Fly Auto-Translation + Zero Stuck Errors)
  useEffect(() => {
    // Strictly clear previous episode/track captions before loading to prevent Episode 1 bleed into Episode 2+
    setParsedSubCues([]);
    setActiveCue(null);
    activeCueRef.current = null;
    if (activeSubLang === 'off') {
      setIsSubLoading(false);
      return;
    }
    if (activeSubLang === 'local' && uploadedSubCues) {
      if (activeAudio !== 'Hindi Fan Dubbed' && activeAudio !== 'Fan Dubbed' && !activeAiDubTrack) {
        voiceEngineRef.current?.setLanguage('hinglish', 'hi-IN');
      }
      setParsedSubCues(uploadedSubCues.cues);
      setIsSubLoading(false);
      return;
    }
    const track = availableSubLanguages.find((s) => s.code === activeSubLang);
    const directEpTrack =
      currentEpObj?.subtitles?.[activeSubLang] ||
      (activeSubLang === 'hinglish' ? currentEpObj?.subtitles?.['hi'] : undefined);
    const resolvedUrl = (directEpTrack?.url || track?.url) ? normalizeSubtitleUrl(directEpTrack?.url || track?.url || '') : '';
    const needsAutoTranslate = Boolean(track && !track.isDirect && !directEpTrack?.url);

    // Keep Fan Dubbed AI voice locked to Hinglish even when user switches displayed subtitle text language
    if (track && activeAudio !== 'Hindi Fan Dubbed' && activeAudio !== 'Fan Dubbed' && !activeAiDubTrack) {
      voiceEngineRef.current?.setLanguage(track.code, track.langTag);
    }

    if (resolvedUrl && (/^https?:\/\//i.test(resolvedUrl) || /^data:/i.test(resolvedUrl))) {
      let cancelled = false;
      setIsSubLoading(true);
      const loadingGuardTimer = window.setTimeout(() => {
        if (!cancelled) setIsSubLoading(false);
      }, 9000);
      fetchSubtitleTextWithFallback(resolvedUrl)
        .then(async (txt) => {
          const baseCues = parseSrtOrVttContent(txt);
          if (cancelled) return;
          if (baseCues.length === 0) {
            setParsedSubCues([]);
            setIsSubLoading(false);
            return;
          }
          if (drama?.id) {
            clearAutoSubtitlesOnOfficialUpload(drama.id, activeEpNumForLookup || 1, selectedSeason);
          }
          if (needsAutoTranslate && track) {
            const curVidTime = videoRef.current?.currentTime || 0;
            const priorityIndex = Math.max(0, baseCues.findIndex((c) => c.end >= curVidTime));
            const translatedCues = await translateSubtitleCues(
              baseCues,
              track.gtxCode,
              `${drama?.id || 'ep'}::S${selectedSeason}::E${activeEpNumForLookup || 1}::${track.code}::${resolvedUrl}`,
              {
                ...(track.useGeminiDialect
                  ? { dialectName: track.englishName, useGeminiDialect: true }
                  : {}),
                priorityIndex,
                onPartialCues: (partial) => {
                  if (!cancelled) {
                    setParsedSubCues(partial);
                    setIsSubLoading(false);
                  }
                },
              }
            );
            if (!cancelled) {
              setParsedSubCues(translatedCues);
              setIsSubLoading(false);
              showHudFeedback(`💬 ${track.label} Captions Ready`);
            }
          } else {
            const finalCues =
              activeSubLang === 'hinglish'
                ? baseCues.map((c) =>
                    /[\u0900-\u097F]/.test(c.text)
                      ? { ...c, text: convertToNaturalHinglish(c.text) }
                      : c
                  )
                : baseCues;
            setParsedSubCues(finalCues);
            setIsSubLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setParsedSubCues([]);
            setIsSubLoading(false);
          }
        })
        .finally(() => {
          window.clearTimeout(loadingGuardTimer);
          if (!cancelled) setIsSubLoading(false);
        });
      return () => {
        cancelled = true;
        window.clearTimeout(loadingGuardTimer);
      };
    } else if (drama?.id) {
      let cancelled = false;
      setIsSubLoading(true);
      generateAutoEpisodeSubtitles({
        dramaId: drama.id,
        dramaTitle: drama.title,
        epNum: activeEpNumForLookup || 1,
        seasonNum: selectedSeason,
        synopsis: effectiveSynopsis || drama.synopsis,
        storyParagraphs: wikiDetails?.storyParagraphs,
        cast: resolvedCastAndDirector.cast.map((c) => c.name),
        durationSec: videoDuration || 2700,
      })
        .then((autoCues) => {
          if (!cancelled) {
            setParsedSubCues(autoCues);
            setIsSubLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setParsedSubCues([]);
            setIsSubLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    } else {
      setParsedSubCues([]);
      setIsSubLoading(false);
    }
  }, [activeSubLang, availableSubLanguages, currentEpObj, uploadedSubCues, drama?.id, activeEpNumForLookup, selectedSeason]);

  // Dual / Bilingual Secondary Subtitle Track Loader
  useEffect(() => {
    setParsedSecondarySubCues([]);
    setActiveSecondaryCue(null);
    activeSecondaryCueRef.current = null;
    if (secondarySubLang === 'off' || secondarySubLang === activeSubLang) {
      setIsSecondarySubLoading(false);
      return;
    }
    const track = availableSubLanguages.find((s) => s.code === secondarySubLang);
    const directEpTrack =
      currentEpObj?.subtitles?.[secondarySubLang] ||
      (secondarySubLang === 'hinglish' ? currentEpObj?.subtitles?.['hi'] : undefined);
    const resolvedUrl =
      directEpTrack?.url || track?.url ? normalizeSubtitleUrl(directEpTrack?.url || track?.url || '') : '';
    const needsAutoTranslate = Boolean(track && !track.isDirect && !directEpTrack?.url);

    if (resolvedUrl && (/^https?:\/\//i.test(resolvedUrl) || /^data:/i.test(resolvedUrl))) {
      let cancelled = false;
      setIsSecondarySubLoading(true);
      const secGuardTimer = window.setTimeout(() => {
        if (!cancelled) setIsSecondarySubLoading(false);
      }, 9000);
      fetchSubtitleTextWithFallback(resolvedUrl)
        .then(async (txt) => {
          const baseCues = parseSrtOrVttContent(txt);
          if (cancelled || baseCues.length === 0) {
            if (!cancelled) setIsSecondarySubLoading(false);
            return;
          }
          if (needsAutoTranslate && track) {
            const curVidTime = videoRef.current?.currentTime || 0;
            const priorityIndex = Math.max(0, baseCues.findIndex((c) => c.end >= curVidTime));
            const translatedCues = await translateSubtitleCues(
              baseCues,
              track.gtxCode,
              `${drama?.id || 'ep'}::S${selectedSeason}::E${activeEpNumForLookup || 1}::sec::${track.code}::${resolvedUrl}`,
              {
                ...(track.useGeminiDialect
                  ? { dialectName: track.englishName, useGeminiDialect: true }
                  : {}),
                priorityIndex,
                onPartialCues: (partial) => {
                  if (!cancelled) {
                    setParsedSecondarySubCues(partial);
                    setIsSecondarySubLoading(false);
                  }
                },
              }
            );
            if (!cancelled) {
              setParsedSecondarySubCues(translatedCues);
              setIsSecondarySubLoading(false);
            }
          } else {
            const finalCues =
              secondarySubLang === 'hinglish'
                ? baseCues.map((c) =>
                    /[\u0900-\u097F]/.test(c.text)
                      ? { ...c, text: convertToNaturalHinglish(c.text) }
                      : c
                  )
                : baseCues;
            setParsedSecondarySubCues(finalCues);
            setIsSecondarySubLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setParsedSecondarySubCues([]);
            setIsSecondarySubLoading(false);
          }
        })
        .finally(() => {
          window.clearTimeout(secGuardTimer);
          if (!cancelled) setIsSecondarySubLoading(false);
        });
      return () => {
        cancelled = true;
        window.clearTimeout(secGuardTimer);
      };
    } else if (drama?.id) {
      let cancelled = false;
      setIsSecondarySubLoading(true);
      generateAutoEpisodeSubtitles({
        dramaId: drama.id,
        dramaTitle: drama.title,
        epNum: activeEpNumForLookup || 1,
        seasonNum: selectedSeason,
        synopsis: effectiveSynopsis || drama.synopsis,
        storyParagraphs: wikiDetails?.storyParagraphs,
        cast: resolvedCastAndDirector.cast.map((c) => c.name),
        durationSec: videoDuration || 2700,
      })
        .then((autoCues) => {
          if (!cancelled) {
            setParsedSecondarySubCues(autoCues);
            setIsSecondarySubLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setParsedSecondarySubCues([]);
            setIsSecondarySubLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }
  }, [secondarySubLang, activeSubLang, availableSubLanguages, currentEpObj, drama?.id, activeEpNumForLookup, selectedSeason]);

  const handleToggleFollowSeries = () => {
    if (!drama) return;
    const epCount = drama.episodes?.length || 0;
    const res = toggleFollowSeries(drama.id, drama.title, epCount);
    setIsFollowedSeries(res.followed);
    if (activeUserEmail) {
      void saveUserOttSyncToSupabase(activeUserEmail, {
        followedSeriesMap: res.map,
      });
    }
    showHudFeedback(
      res.followed
        ? `🔔 Following "${drama.title}" for new drops!`
        : `🔕 Unfollowed "${drama.title}"`
    );
  };

  const handleCastVideo = async () => {
    const vid = videoRef.current as (HTMLVideoElement & {
      remote?: { state?: string; prompt: () => Promise<void> };
      webkitShowPlaybackTargetPicker?: () => void;
    }) | null;
    if (!vid) {
      showHudFeedback('📺 Start video playback first to Cast');
      return;
    }
    try {
      if (vid.remote && typeof vid.remote.prompt === 'function') {
        await vid.remote.prompt();
        showHudFeedback('📺 Cast device selector opened');
        return;
      }
      if (typeof vid.webkitShowPlaybackTargetPicker === 'function') {
        vid.webkitShowPlaybackTargetPicker();
        showHudFeedback('📺 AirPlay / Cast selector opened');
        return;
      }
      showHudFeedback('📺 Use browser Cast or AirPlay menu on this device');
    } catch (err: any) {
      if (err?.name === 'AbortError' || err?.name === 'NotFoundError') {
        showHudFeedback('📺 No Smart TV / Chromecast found nearby');
      } else {
        showHudFeedback('📺 Cast requires Chrome Desktop/Android or Safari AirPlay');
      }
    }
  };

  // Strict Rule C: Caption Audio (Speak Subtitles) stays strictly OFF by default until viewer explicitly enables it.

  // Auto-Next 5-Second Countdown interval
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      setAutoNextCountdown(null);
      if (nextStreamItem) {
        pendingRestoreTimeRef.current = null;
        setActiveStreamEp(nextStreamItem.epNum);
        onActiveEpisodeChange?.(nextStreamItem.epNum);
        setIsStreamUnlocked(true);
        const markKey = nextStreamItem.episodeKey ?? nextStreamItem.epNum;
        if (drama && !watchedEpisodes.includes(markKey) && !watchedEpisodes.includes('all')) {
          onToggleEpisodeWatched(drama.id, markKey);
        }
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoNextCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoNextCountdown]);

  // Sleep Timer (15m / 30m / 45m / 60m) fade & pause
  useEffect(() => {
    if (
      sleepTimerMode !== '15m' &&
      sleepTimerMode !== '30m' &&
      sleepTimerMode !== '45m' &&
      sleepTimerMode !== '60m'
    ) {
      return;
    }
    const ms =
      sleepTimerMode === '15m'
        ? 15 * 60 * 1000
        : sleepTimerMode === '30m'
        ? 30 * 60 * 1000
        : sleepTimerMode === '45m'
        ? 45 * 60 * 1000
        : 60 * 60 * 1000;
    const timer = window.setTimeout(() => {
      const vid = videoRef.current;
      const aud = audioRef.current;
      if (vid) {
        let step = 0;
        const startVol = vid.volume;
        const fade = window.setInterval(() => {
          step += 1;
          const factor = Math.max(0, 1 - step / 10);
          vid.volume = shouldMuteVideoForExternalAudio ? 0 : startVol * factor;
          if (aud) aud.volume = startVol * factor;
          if (step >= 10) {
            window.clearInterval(fade);
            vid.pause();
            if (aud) aud.pause();
            vid.volume = shouldMuteVideoForExternalAudio ? 0 : startVol;
            if (aud) aud.volume = startVol;
          }
        }, 200);
      } else if (aud) {
        aud.pause();
      }
      setSleepTimerMode('off');
      setSleepTimerPausedNotice(true);
      showHudFeedback('🌙 Sleep Timer Paused Playback');
    }, ms);
    return () => window.clearTimeout(timer);
  }, [sleepTimerMode, shouldMuteVideoForExternalAudio]);

  const currentStreamIndex = currentPlayingStream
    ? activeTrackStreamables.findIndex((item) => item.epNum === currentPlayingStream.epNum)
    : -1;
  const prevStreamItem = currentStreamIndex > 0 ? activeTrackStreamables[currentStreamIndex - 1] : null;
  const nextStreamItem =
    currentStreamIndex >= 0 && currentStreamIndex < activeTrackStreamables.length - 1
      ? activeTrackStreamables[currentStreamIndex + 1]
      : null;

  const totalEpisodesNum =
    selectedSeasonMeta?.totalEpisodes ||
    drama.totalEpisodes ||
    liveSeriesMeta?.totalEpisodes ||
    (() => {
      const m = effectiveSeasonDetails?.match(/(\d+)/);
      return m ? parseInt(m[1], 10) : activeTrackStreamables.length || 16;
    })();

  // Quick audio tracks inside player that have stream link for the currently playing episode
  const playerTrackSwitcherList = (
    [
      { track: 'Hindi Dubbed' as AudioType, label: '🔊 Hindi Dub' },
      { track: 'Hindi Fan Dubbed' as AudioType, label: '🎙️ Fan Dub' },
      { track: 'Original / Eng Sub' as AudioType, label: '💬 Original' },
    ] as const
  ).filter((item) => {
    const list = streamablesByTrack[item.track as keyof typeof streamablesByTrack];
    if (!list || list.length === 0) return false;
    if (activeStreamEp === null) return true;
    return list.some((s) => s.epNum === activeStreamEp);
  });

  const activeAiDubMeta = activeAiDubTrack
    ? AI_DUB_AUDIO_TRACKS.find((t) => t.code === activeAiDubTrack)
    : null;

  const activeAudioBadgeText = activeAiDubMeta
    ? `🎙️ ${activeAiDubMeta.shortLabel.toUpperCase()} + BGM`
    : activeAudio === 'Hindi Dubbed'
      ? '🔊 HINDI DUBBED'
      : activeAudio.includes('Fan')
      ? '🎙️ FAN DUBBED'
      : '💬 ORIGINAL';

  const effectiveDubbedBy =
    (
      adConfig?.perSeriesDubbedByMap?.[drama.id] ||
      adConfig?.defaultDubbedByName ||
      'AsiaFlix Prime'
    ).trim() || 'AsiaFlix Prime';

  const handleSwitchPlayerTrack = (nextTrack: AudioType) => {
    if (activeAiDubTrack) {
      setActiveAiDubTrack(null);
      setAiDubCues([]);
      voiceEngineRef.current?.disable();
      setIsSubtitleAudioOn(false);
    }
    if (nextTrack === activeAudio) {
      showHudFeedback(`🎧 Audio: ${nextTrack} (Original Audio)`);
      return;
    }
    const vid = videoRef.current;
    const currentTime = vid && Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
    const wasPlaying = vid ? !vid.paused : false;

    const nextList =
      streamablesByTrack[
        nextTrack === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : (nextTrack as keyof typeof streamablesByTrack)
      ] || [];
    const nextEpEntry =
      activeStreamEp !== null
        ? nextList.find((item) => item.epNum === activeStreamEp) || nextList[0]
        : nextList[0];
    const nextResolved = nextEpEntry ? resolveVideoPlayerSource(nextEpEntry.streamUrl, 0) : null;
    const prevIdentity = resolvedPlayerSource?.asyncProvider?.rawUrl || resolvedPlayerSource?.src || '';
    const nextIdentity = nextResolved?.asyncProvider?.rawUrl || nextResolved?.src || '';
    const isDifferentVideoSrc = Boolean(nextIdentity) && prevIdentity !== nextIdentity;

    // Always reset external audio fallback state when switching tracks on a shared single-video stream
    setForceBuiltinAudio(false);
    setIsExternalAudioConfirmedPlaying(false);
    audioRetryStageRef.current = 0;

    if (currentTime > 0.5 && isDifferentVideoSrc) {
      pendingRestoreTimeRef.current = { time: currentTime, shouldPlay: wasPlaying };
    } else {
      pendingRestoreTimeRef.current = null;
    }

    if (isDifferentVideoSrc) {
      setIsVideoFrameReady(false);
      setIsVideoLoading(true);
    } else if (vid && activeEpNumForLookup !== null) {
      // Shared video stays loaded and playing smoothly while the new track's external audio syncs in
      const nextLookupField =
        nextTrack === 'Hindi Dubbed'
          ? 'hindiCustomAudioLink'
          : nextTrack === 'Hindi Fan Dubbed' || nextTrack === 'Fan Dubbed'
          ? 'fanDubCustomAudioLink'
          : 'origCustomAudioLink';
      const nextHasExternalAudio = Boolean(
        currentEpObj?.[nextLookupField] ||
          drama.episodes.find(
            (ep) =>
              extractNumericEp(ep.episodeNumber) === activeEpNumForLookup &&
              (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
              Boolean(ep[nextLookupField])
          )?.[nextLookupField]
      );
      if (nextHasExternalAudio) {
        vid.muted = true;
      }
      if (wasPlaying && vid.paused) {
        vid.play().catch(() => {});
      }
    }
    setActiveAudio(nextTrack);
    showHudFeedback(`🎧 Audio: ${nextTrack}`);
  };

  const stopCinematicIntroAudio = () => {
    if (introAudioRef.current) {
      introAudioRef.current.stop();
      introAudioRef.current = null;
    }
  };

  const launchCinematicIntro = () => {
    stopCinematicIntroAudio();
    isCinematicIntroPlayingRef.current = true;
    setIsCinematicIntroPlaying(true);
    setHasPlaybackStarted(false);
    setIsMidStreamBuffering(false);
    introAudioRef.current = startAsiaFlixIntroAudio();
  };

  const finishOrSkipCinematicIntro = () => {
    stopCinematicIntroAudio();
    isCinematicIntroPlayingRef.current = false;
    setIsCinematicIntroPlaying(false);
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (vid) {
      const pending = pendingRestoreTimeRef.current;
      if (pending) {
        try {
          vid.currentTime = pending.time;
        } catch {}
        pendingRestoreTimeRef.current = null;
      } else if (vid.currentTime > 0.05) {
        try {
          vid.currentTime = 0;
        } catch {}
      }

      if (vid.readyState >= 2) {
        clearMidBufferTimer();
        setLoadPercent(100);
        setIsVideoLoading(false);
        setIsMidStreamBuffering(false);
        setIsVideoFrameReady(true);
      }

      const startVideoWithAutoplayFallback = () => {
        vid
          .play()
          .then(() => {
            if (vid.readyState >= 2) {
              clearMidBufferTimer();
              setLoadPercent(100);
              setIsVideoLoading(false);
              setIsMidStreamBuffering(false);
              setIsVideoFrameReady(true);
            }
          })
          .catch(() => {
            // Browser autoplay policy blocked unmuted play() — mute native element silently without resetting visible 100% UI slider
            vid.muted = true;
            vid
              .play()
              .then(() => {
                setLoadPercent(100);
                setIsVideoLoading(false);
                setIsMidStreamBuffering(false);
                setIsVideoFrameReady(true);
                showHudFeedback('🔇 Auto-muted for instant play — tap volume to unmute');
              })
              .catch(() => {});
          });
      };

      if (isExternalAudioActive && aud && !aud.error && !forceBuiltinAudio) {
        enforceExternalAudioRouting(vid);
        const targetAudioTime = Math.max(0, vid.currentTime + audioSyncOffset);
        try {
          aud.currentTime = targetAudioTime;
        } catch {}
        aud.playbackRate = vid.playbackRate || playbackSpeed;
        aud.muted = userMasterMuted;
        aud.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
        startVideoWithAutoplayFallback();
        aud
          .play()
          .then(() => {
            setIsExternalAudioConfirmedPlaying(true);
            enforceExternalAudioRouting(videoRef.current);
          })
          .catch(() => {});
      } else {
        vid.muted = userMasterMuted;
        if (!isSubtitleAudioOn) {
          restoreAdVocalRemoverFilter(vid, userMasterVolume, userMasterMuted);
          vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
        }
        startVideoWithAutoplayFallback();
      }
    }
  };

  const primeVideoPlaybackInGesture = () => {
    markAudioGestureUnlocked();
    const vid = videoRef.current;
    if (!vid) return;
    try {
      if (!shouldMuteVideoForExternalAudio) {
        vid.muted = isAudioMuted;
        vid.volume = isAudioMuted ? 0 : Math.min(1, Math.max(0, audioVolume));
      }
      const p = vid.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (isCinematicIntroPlayingRef.current && !vid.paused) {
            vid.pause();
          }
        }).catch(() => {});
      }
    } catch {}
  };

  const attemptFreshOkVkRecovery = (): boolean => {
    const meta = resolvedPlayerSource?.asyncProvider;
    if (!meta || (meta.provider !== 'okru' && meta.provider !== 'vk')) return false;
    const epRecoveryKey = `${drama?.id || ''}:${activeStreamEp ?? ''}:${activeAudio}:${meta.rawUrl}`;
    if (freshRecoveryAttemptedKeyRef.current === epRecoveryKey) return false;
    freshRecoveryAttemptedKeyRef.current = epRecoveryKey;
    clearMidStreamStallRecoveryTimer();
    const curTime = videoRef.current?.currentTime || 0;
    if (curTime > 1) {
      pendingRestoreTimeRef.current = { time: curTime, shouldPlay: true };
    }
    setIsVideoFrameReady(false);
    setVideoPlaybackError(null);
    setIsVideoLoading(true);
    void resolveOkRuOrVkNativeStream(meta.rawUrl, true)
      .then((res) => {
        if (res.ok && (res.streams.length > 0 || res.proxiedHlsUrl)) {
          const pickedUrl = pickStreamQualityUrl(res.streams, res.proxiedHlsUrl, selectedQuality);
          setAsyncResolvedStream({
            key: asyncResolveKey,
            status: 'ready',
            src: pickedUrl || res.proxiedHlsUrl || '',
            hlsUrl: res.proxiedHlsUrl,
            qualities: res.streams,
            provider: meta.provider,
          });
        } else {
          setIsVideoLoading(false);
          setIsVideoPlaying(false);
          setVideoPlaybackError('Stream node temporarily busy. Please tap Retry Fresh Node.');
        }
      })
      .catch(() => {
        setIsVideoLoading(false);
        setIsVideoPlaying(false);
        setVideoPlaybackError('Stream node temporarily busy. Please tap Retry Fresh Node.');
      });
    return true;
  };

  const handleOpenStream = (
    epNum: number,
    trackOverride?: AudioType,
    epKey?: number | string,
    clickEvent?: React.MouseEvent
  ) => {
    pendingRestoreTimeRef.current = null;
    if (epNum !== activeStreamEp) {
      setParsedSubCues([]);
      setActiveCue(null);
      activeCueRef.current = null;
      sessionDataMbRef.current = 0;
      lastSessionDataMbCommitMsRef.current = 0;
      setSessionDataMb(0);
      autoSkippedEpKeyRef.current = '';
      if (drama?.id) {
        const nextEpObj =
          drama.episodes.find(
            (ep) =>
              extractNumericEp(ep.episodeNumber) === epNum &&
              (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason)
          ) || drama.episodes.find((ep) => extractNumericEp(ep.episodeNumber) === epNum);
        const nextSubUrl =
          nextEpObj?.subtitles?.[activeSubLang]?.url ||
          (activeSubLang === 'hinglish' ? nextEpObj?.subtitles?.['hi']?.url : undefined) ||
          nextEpObj?.subtitleLink ||
          nextEpObj?.subtitleTracks?.[0]?.url ||
          '';
        voiceEngineRef.current?.resetForEpisode(drama.id, epNum, nextSubUrl, selectedSeason);
      }
    }
    setActiveAiDubTrack(null);
    setAiDubCues([]);
    voiceEngineRef.current?.disable();
    setIsSubtitleAudioOn(false);
    setForceBuiltinAudio(false);
    setIsExternalAudioConfirmedPlaying(false);
    setIsVideoFrameReady(false);
    setIsVideoLoading(true);
    hasPlaybackStartedRef.current = false;
    bufferingPausedRef.current = false;
    userPausedRef.current = false;
    cushionPausedRef.current = false;
    cushionStartedAtRef.current = 0;
    if (audioStallTimerRef.current) {
      window.clearTimeout(audioStallTimerRef.current);
      audioStallTimerRef.current = null;
    }
    setHasPlaybackStarted(false);
    clearMidBufferTimer();
    setIsMidStreamBuffering(false);
    if (trackOverride) {
      setActiveAudio(trackOverride);
    }
    setActiveStreamEp(epNum);
    onActiveEpisodeChange?.(epNum);
    void logUserInAppActivity({
      userId: vipProfileId || undefined,
      activityType: 'watch_start',
      title: drama.title,
      episodeLabel: isMovie ? 'Full Movie' : `Ep ${epNum}`,
      details: trackOverride || activeAudio || 'Hindi Dubbed',
    });
    void recordRealItemEvent(
      isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${epNum}`,
      isMovie ? drama.title : `${drama.title} Ep ${epNum}`,
      'view'
    );
    showHudFeedback(
      `▶ ${isMovie ? 'Full Movie' : `Episode ${epNum}`} • ${trackOverride || activeAudio}`
    );

    if (videoRef.current && !shouldMuteVideoForExternalAudio) {
      videoRef.current.muted = isAudioMuted;
      videoRef.current.volume = isAudioMuted ? 0 : Math.min(1, Math.max(0, audioVolume));
    }

    // Immediately unlock and play in-place on trusted click
    if (!clickEvent || clickEvent.nativeEvent?.isTrusted !== false) {
      setIsStreamUnlocked(true);
      launchCinematicIntro();
      primeVideoPlaybackInGesture();
    }

    const markKey = epKey ?? epNum;
    if (!watchedEpisodes.includes(markKey) && !watchedEpisodes.includes('all')) {
      onToggleEpisodeWatched(drama.id, markKey);
    }

    setTimeout(() => {
      modalScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 30);
  };

  const handleUnlockPrivacyGate = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.nativeEvent?.isTrusted !== false) {
      setIsStreamUnlocked(true);
      launchCinematicIntro();
      primeVideoPlaybackInGesture();
    }
  };

  const handleClosePlayer = () => {
    stopCinematicIntroAudio();
    isCinematicIntroPlayingRef.current = false;
    setIsCinematicIntroPlaying(false);
    hasPlaybackStartedRef.current = false;
    cushionPausedRef.current = false;
    cushionStartedAtRef.current = 0;
    if (abrReleaseTimerRef.current !== null) {
      window.clearTimeout(abrReleaseTimerRef.current);
      abrReleaseTimerRef.current = null;
    }
    setHasPlaybackStarted(false);
    clearMidBufferTimer();
    setIsMidStreamBuffering(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    pendingRestoreTimeRef.current = null;
    setActiveStreamEp(null);
    onActiveEpisodeChange?.(null);
    setActiveMirrorIndex(0);
    setIsStreamUnlocked(false);
    setIsLightsOff(false);
    setIsTheaterMode(false);
    setIsCinemaFocusMode(false);
    setCinemaAspectFraming('16:9');
    setCulturalLensToast(null);
    setHudToast(null);
    setIframeControlNotice(false);
  };

  const triggerSeekRipple = (side: 'left' | 'right') => {
    if (seekRippleTimerRef.current !== null) {
      window.clearTimeout(seekRippleTimerRef.current);
    }
    setSeekRipple({ side, nonce: Date.now() });
    seekRippleTimerRef.current = window.setTimeout(() => {
      setSeekRipple(null);
    }, 500);
  };

  const bumpPlayerControlsActivity = () => {
    setIsPlayerControlsActive(true);
    if (controlsFadeTimerRef.current !== null) {
      window.clearTimeout(controlsFadeTimerRef.current);
    }
    controlsFadeTimerRef.current = window.setTimeout(() => {
      setIsPlayerControlsActive(false);
    }, isCinemaFocusMode ? 2000 : 3000);
  };

  const togglePlayerControlsVisibility = () => {
    setActiveHudPopover('none');
    setIsCaptionMenuOpen(false);
    if (isPlayerControlsActive && isVideoPlaying) {
      if (controlsFadeTimerRef.current !== null) {
        window.clearTimeout(controlsFadeTimerRef.current);
      }
      setIsPlayerControlsActive(false);
    } else {
      bumpPlayerControlsActivity();
    }
  };

  useEffect(() => {
    if (isStreamUnlocked && activeStreamEp !== null) {
      bumpPlayerControlsActivity();
    }
  }, [isStreamUnlocked, activeStreamEp]);

  const handleSeek = (deltaSeconds: number, feedbackLabel: string) => {
    if (resolvedPlayerSource?.type === 'iframe') {
      iframeRef.current?.focus();
      setIframeControlNotice(true);
      return;
    }

    if (videoRef.current) {
      const vid = videoRef.current;
      userPausedRef.current = false;
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDuration;
      const rawNext = Math.max(0, vid.currentTime + deltaSeconds);
      const nextTime = dur > 0 ? Math.min(dur, rawNext) : rawNext;
      voiceEngineRef.current?.onSeekingStop();
      try {
        vid.currentTime = nextTime;
      } catch {}
      lastTimeCommitMsRef.current = Date.now();
      setCurrentVideoTime(nextTime);
      syncAudioToVideo(!vid.paused, true);
      syncSubtitleAndVoiceOnTime(nextTime, true, vid.paused);
      if (deltaSeconds === -10 || deltaSeconds === 10) {
        triggerSeekRipple(deltaSeconds < 0 ? 'left' : 'right');
      } else {
        showHudFeedback(feedbackLabel);
      }
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackSpeed(rate);
    const nextEffective = Number((rate * (activeEditProfile?.speedRate || 1)).toFixed(2));
    if (resolvedPlayerSource?.type === 'iframe') {
      iframeRef.current?.focus();
      setIframeControlNotice(true);
      return;
    }

    if (videoRef.current) {
      videoRef.current.playbackRate = nextEffective;
      voiceEngineRef.current?.setPlaybackRate(nextEffective);
      if (audioRef.current) {
        audioRef.current.playbackRate = nextEffective;
      }
      showHudFeedback(`⚡ Speed: ${rate}x`);
    }
  };

  const handleToggleAutoHdr = () => {
    setIsAutoHdrOn((prev) => {
      const next = !prev;
      showHudFeedback(next ? '✨ Auto HDR Cinema Boost: ON' : '✨ Auto HDR: OFF');
      return next;
    });
  };

  const handleQualityChange = (qualityId: string) => {
    if (qualityId === 'Auto HDR') {
      handleToggleAutoHdr();
      return;
    }
    setSelectedQuality(qualityId);
    onToggleDataSaver?.(qualityId.includes('480') || qualityId.includes('360'));
    if (resolvedPlayerSource?.type === 'iframe') {
      iframeRef.current?.focus();
      setIframeControlNotice(true);
      return;
    }

    // 1. Live HLS adaptive level & buffer-depth switching
    if (isHlsVideoSrc && hlsInstanceRef.current && (hlsInstanceRef.current.levels?.length || 0) > 0) {
      applyHlsQualitySelection(hlsInstanceRef.current, qualityId);
      const meta = QUALITY_OPTIONS.find((q) => q.id === qualityId);
      showHudFeedback(meta ? meta.hudText : `💎 Quality: ${qualityId}`);
      return;
    }

    // 2. Archive.org / OK.ru / VK multi-bitrate MP4 stream swap while preserving exact timestamp
    if (asyncResolvedStream.key === asyncResolveKey && asyncResolvedStream.status === 'ready') {
      const nextUrl = pickStreamQualityUrl(
        asyncResolvedStream.qualities,
        asyncResolvedStream.hlsUrl,
        qualityId
      );
      if (nextUrl && nextUrl !== asyncResolvedStream.src) {
        const vid = videoRef.current;
        const curTime = vid && Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
        const wasPlaying = vid ? !vid.paused : true;
        pendingRestoreTimeRef.current = { time: curTime, shouldPlay: wasPlaying };
        setIsVideoFrameReady(false);
        setIsVideoLoading(true);
        setAsyncResolvedStream((prev) => ({ ...prev, src: nextUrl }));
      }
    }
    const meta = QUALITY_OPTIONS.find((q) => q.id === qualityId);
    showHudFeedback(meta ? meta.hudText : `💎 Quality: ${qualityId}`);
  };

  const handleMirrorSelect = (idx: number, label: string) => {
    setActiveMirrorIndex(idx);
    setIframeControlNotice(false);
    setIsVideoPlaying(false);
    setIsVideoFrameReady(false);
    setVideoPlaybackError(null);
    setIsVideoLoading(true);
    setStreamReloadNonce((n) => n + 1);
    showHudFeedback(`Switched to ${label}`);
  };

  const handleFullscreen = () => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isIosDevice =
      /iPad|iPhone|iPod/i.test(ua) ||
      (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);

    // iOS: STRICT CSS Cinema Fullscreen (NEVER call webkitEnterFullscreen which exposes native download/AirPlay)
    if (isIosDevice) {
      setIsIosCssFullscreen((prev) => {
        const next = !prev;
        setIsFullscreenActive(next);
        return next;
      });
      return;
    }

    const target = (
      (resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive
        ? embedCinemaFrameRef.current
        : playerContainerRef.current) || playerContainerRef.current
    ) as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    if (!target) return;
    const docWithWebkit = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || docWithWebkit.webkitFullscreenElement) {
      try {
        (screen.orientation as { unlock?: () => void })?.unlock?.();
      } catch {}
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else {
        docWithWebkit.webkitExitFullscreen?.();
      }
      return;
    }
    const enterFs = target.requestFullscreen
      ? target.requestFullscreen()
      : target.webkitRequestFullscreen
      ? Promise.resolve(target.webkitRequestFullscreen())
      : null;
    enterFs
      ?.then(() => {
        try {
          (screen.orientation as { lock?: (mode: string) => Promise<void> })
            ?.lock?.('landscape')
            .catch(() => {});
        } catch {}
      })
      .catch(() => {
        // Fallback to CSS cinema fullscreen if browser blocks native FS
        setIsIosCssFullscreen((prev) => {
          const next = !prev;
          setIsFullscreenActive(next);
          return next;
        });
      });
  };

  const handleReloadStream = () => {
    setIframeControlNotice(false);
    setIsVideoPlaying(false);
    setIsVideoFrameReady(false);
    setVideoPlaybackError(null);
    setIsVideoLoading(true);
    setStreamReloadNonce((n) => n + 1);
    showHudFeedback('🔄 Stream Reloaded');
  };

  const handleSwitchBackupServer = () => {
    if (currentSourceMeta && currentSourceMeta.mirrors.length > 1) {
      const nextIdx = (activeMirrorIndex + 1) % currentSourceMeta.mirrors.length;
      const nextMirror = currentSourceMeta.mirrors[nextIdx];
      handleMirrorSelect(nextIdx, nextMirror?.label || `Server ${nextIdx + 1}`);
      return;
    }
    handleReloadStream();
  };

  const triggerShareToast = (msg: string) => {
    setShareToast(msg);
    window.setTimeout(() => {
      setShareToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const handleShare = () => {
    const seriesUrl = `https://asiaflixprime.pages.dev/watch/${createDramaSlug(drama)}`;
    navigator.clipboard?.writeText(seriesUrl).catch(() => {});
    setCopied(true);
    triggerShareToast('✅ Direct Series Link Copied!');
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyEpisodeLink = () => {
    if (activeStreamEp === null) return;
    const epUrl = `https://asiaflixprime.pages.dev${getDramaWatchPath(drama, activeStreamEp)}`;
    navigator.clipboard?.writeText(epUrl).catch(() => {});
    setEpLinkCopied(true);
    triggerShareToast(isMovie ? '✅ Direct Full Movie Link Copied!' : `✅ Direct Episode ${activeStreamEp} Link Copied!`);
    showHudFeedback(isMovie ? '🔗 Full Movie Link Copied!' : `🔗 Ep ${activeStreamEp} Link Copied!`);
    setTimeout(() => setEpLinkCopied(false), 2500);
  };

  const handleCancelEpisodeDownload = (key: string) => {
    try {
      downloadAbortMapRef.current[key]?.abort();
    } catch {}
    delete downloadAbortMapRef.current[key];
    cancelOfflineTransfer(key);
    setDownloadProgressMap((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    showHudFeedback('⏹️ Download Canceled');
  };

  const resolveTrackAudioForEpisode = (epNum: number, track: AudioType): string | undefined => {
    const field: 'hindiCustomAudioLink' | 'fanDubCustomAudioLink' | 'origCustomAudioLink' =
      track === 'Hindi Dubbed'
        ? 'hindiCustomAudioLink'
        : track === 'Hindi Fan Dubbed' || track === 'Fan Dubbed'
        ? 'fanDubCustomAudioLink'
        : 'origCustomAudioLink';
    const exactMatch = drama.episodes.find(
      (ep) =>
        extractNumericEp(ep.episodeNumber) === epNum &&
        (!hasMultipleSeasons || getEpisodeSeasonNum(ep) === selectedSeason) &&
        Boolean(ep[field] && /^https?:\/\//i.test(ep[field]!))
    );
    if (exactMatch?.[field]) return exactMatch[field];
    const anyMatch = drama.episodes.find(
      (ep) =>
        extractNumericEp(ep.episodeNumber) === epNum &&
        Boolean(ep[field] && /^https?:\/\//i.test(ep[field]!))
    );
    return anyMatch?.[field];
  };

  const trackDownloadSpamAndTelemetry = (epNum: number, rawVideoUrl: string, chosenQuality: string) => {
    const itemKey = isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${epNum}`;
    const itemLabel = isMovie ? drama.title : `${drama.title} Ep ${epNum}`;
    let hostLabel = 'direct';
    try {
      hostLabel = new URL(rawVideoUrl).hostname;
    } catch {}
    void recordRealItemEvent(itemKey, itemLabel, 'download');
    void logUserInAppActivity({
      userId: vipProfileId || undefined,
      activityType: 'download_click',
      title: drama.title,
      episodeLabel: isMovie ? 'Full Movie' : `Ep ${epNum}`,
      details: `${activeAudio} • ${chosenQuality} • ${hostLabel}`,
    });
    try {
      const stampKey = 'afp_dl_rate_ts_v1';
      const now = Date.now();
      const prevRaw = JSON.parse(sessionStorage.getItem(stampKey) || '[]');
      const prev: number[] = Array.isArray(prevRaw) ? prevRaw.filter((n) => typeof n === 'number' && now - n < 60_000) : [];
      prev.push(now);
      sessionStorage.setItem(stampKey, JSON.stringify(prev.slice(-20)));
      if (prev.length > 10) {
        void logPolicyViolationEvent({
          violationType: 'violation_spam',
          severity: 'medium',
          title: `Rapid Download Burst: ${drama.title}`,
          details: `${prev.length} download triggers in 60s (Ep ${epNum})`,
        });
      }
    } catch {}
  };

  const handleDownloadEpisode = async (
    epNum: number,
    rawVideoUrl: string,
    rawAudioUrl?: string,
    rawSubUrl?: string,
    qualityOverride?: string
  ) => {
    const chosenQuality = qualityOverride || selectedQuality;
    const key = makeOfflineVaultKey(drama.id, epNum, activeAudio);
    if (downloadProgressMap[key] !== undefined && downloadProgressMap[key] < 100) {
      handleCancelEpisodeDownload(key);
      return;
    }
    const resolvedPairedAudio = rawAudioUrl || resolveTrackAudioForEpisode(epNum, activeAudio);
    trackDownloadSpamAndTelemetry(epNum, rawVideoUrl, chosenQuality);
    const controller = new AbortController();
    downloadAbortMapRef.current[key] = controller;
    setDownloadProgressMap((prev) => ({ ...prev, [key]: 1 }));
    showHudFeedback(
      resolvedPairedAudio
        ? `🎙️ Saving ${activeAudio} Audio + Video (Ep ${epNum})...`
        : `📥 Saving Ep ${epNum} (${chosenQuality}) to Offline Vault...`
    );
    const matchedEpForSubs = drama.episodes.find(
      (ep) => extractNumericEp(ep.episodeNumber) === epNum && ep.audio === activeAudio
    ) || drama.episodes.find((ep) => extractNumericEp(ep.episodeNumber) === epNum);
    const extraSubTracks = Object.values(matchedEpForSubs?.subtitles || drama.subtitles || {})
      .filter((t) => t && t.url && /^https?:\/\//i.test(t.url))
      .slice(0, 8)
      .map((t) => ({ code: t.code, label: t.label, url: t.url }));

    const res = await downloadEpisodeToOfflineVault({
      dramaId: drama.id,
      dramaTitle: drama.title,
      poster: drama.poster,
      epNum,
      track: activeAudio,
      quality: chosenQuality,
      rawVideoUrl,
      rawAudioUrl: resolvedPairedAudio,
      rawSubUrl,
      extraSubTracks,
      signal: controller.signal,
      onProgress: (pct) => {
        setDownloadProgressMap((prev) => ({ ...prev, [key]: pct }));
      },
    });
    delete downloadAbortMapRef.current[key];
    if (res.ok && res.item) {
      setOfflineItems((prev) => [res.item!, ...prev.filter((i) => i.key !== res.item!.key)]);
      setDownloadProgressMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      showHudFeedback(
        res.item.cachedAudioUrl
          ? `✅ Ep ${epNum} Saved Offline with Fan-Dub Audio!`
          : `✅ Ep ${epNum} Saved Offline!`
      );
    } else {
      setDownloadProgressMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (!controller.signal.aborted) {
        showHudFeedback(`⚠️ ${res.error || 'Offline cache unavailable for this host'}`);
      }
    }
  };

  const openDownloadQualityPrompt = (
    epNum: number,
    rawVideoUrl: string,
    rawAudioUrl?: string,
    rawSubUrl?: string
  ) => {
    const key = makeOfflineVaultKey(drama.id, epNum, activeAudio);
    if (downloadProgressMap[key] !== undefined && downloadProgressMap[key] < 100) {
      handleCancelEpisodeDownload(key);
      return;
    }
    const resolvedAudio = rawAudioUrl || resolveTrackAudioForEpisode(epNum, activeAudio);
    setPendingDownloadPrompt({ epNum, rawVideoUrl, rawAudioUrl: resolvedAudio, rawSubUrl });
  };

  const renderDownloadQualityPickerModal = () => {
    if (!pendingDownloadPrompt) return null;
    const rawDlUrl = pendingDownloadPrompt.rawVideoUrl || '';
    const isAdaptiveHost =
      /\.m3u8(\?|$)/i.test(rawDlUrl) ||
      /(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru)/i.test(rawDlUrl);
    const tiers = isAdaptiveHost
      ? [
          { quality: '480p', label: '480p Data Saver', approxMb: '~260 MB', desc: 'Fast download • Low mobile data usage' },
          { quality: '720p', label: '720p HD', approxMb: '~520 MB', desc: 'Balanced crisp clarity (Recommended)' },
          { quality: '1080p', label: '1080p Full HD', approxMb: '~950 MB', desc: 'Maximum theatre quality & sharp detail' },
        ]
      : [
          {
            quality: 'Source',
            label: 'Source Quality (Direct MP4)',
            approxMb: 'Original',
            desc: 'This host provides a single fixed-resolution stream file.',
          },
        ];
    const activePromptKey = makeOfflineVaultKey(drama.id, pendingDownloadPrompt.epNum, activeAudio);
    const activePromptTransfer = activeTransferMap[activePromptKey];
    const isAlreadySavedOffline = offlineItems.some((it) => it.key === activePromptKey);
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          setPendingDownloadPrompt(null);
        }}
        className="fixed inset-0 z-[260] bg-black/85 flex items-center justify-center p-4"
        role="dialog"
        aria-label="Choose Download Quality"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-[#0e1018] border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.95)] p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-base font-black text-white">Download Center</h4>
                {isAlreadySavedOffline && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                    Saved Offline ✓
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-0.5 truncate">
                {drama.title} • Ep {pendingDownloadPrompt.epNum} • Saved 7 days offline
              </p>
              {pendingDownloadPrompt.rawAudioUrl && (
                <p className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-[#2a0c14] border border-rose-500/45 text-[10px] font-black text-rose-200">
                  <span>🎙️ Includes {activeAudio} Audio + Subtitles</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPendingDownloadPrompt(null)}
              className="p-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#e50914] text-white border border-white/15 cursor-pointer shrink-0 transition-colors"
              aria-label="Close quality picker"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activePromptTransfer && (
            <div className="rounded-xl bg-[#12141c] border border-amber-500/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-white tabular-nums">
                  {activePromptTransfer.pct}% · {(activePromptTransfer.speedBps / (1024 * 1024)).toFixed(1)} MB/s
                  {activePromptTransfer.speedBps > 0 && activePromptTransfer.totalBytes > activePromptTransfer.loadedBytes
                    ? ` · ~${Math.max(1, Math.ceil((activePromptTransfer.totalBytes - activePromptTransfer.loadedBytes) / activePromptTransfer.speedBps))}s left`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => handleCancelEpisodeDownload(activePromptKey)}
                  className="px-2 py-0.5 rounded bg-[#e50914] hover:bg-[#ff1e56] text-white text-[10px] font-black cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#f59e0b] transition-all duration-150"
                  style={{ width: `${activePromptTransfer.pct}%` }}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            {tiers.map((tier) => (
              <button
                key={tier.quality}
                type="button"
                onClick={() => {
                  const target = pendingDownloadPrompt;
                  setPendingDownloadPrompt(null);
                  if (!isAdmin && adConfig?.enabled !== false) {
                    try {
                      const cdKey = 'afp_dl_quality_ad_cd';
                      const lastMs = Number(sessionStorage.getItem(cdKey) || 0);
                      const now = Date.now();
                      const adUrl = getVerifyDirectAdUrl(1);
                      if (adUrl && now - lastMs > 60_000) {
                        sessionStorage.setItem(cdKey, String(now));
                        openMobileSafeAdUrl(adUrl);
                      }
                    } catch {}
                  }
                  void handleDownloadEpisode(
                    target.epNum,
                    target.rawVideoUrl,
                    target.rawAudioUrl,
                    target.rawSubUrl,
                    tier.quality
                  );
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#12141c] hover:bg-[#1e1217] border border-white/15 hover:border-[#e50914] text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-black text-white">{tier.label}</div>
                  <div className="text-[11px] text-zinc-400">{tier.desc}</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#1d202c] border border-amber-400/35 text-[11px] font-extrabold text-amber-300 shrink-0 tabular-nums">
                  {tier.approxMb}
                </span>
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-zinc-400 text-center">
            Actual download size adjusts automatically based on the host&apos;s available stream resolution.
          </p>
        </div>
      </div>
    );
  };

  const renderDirectDownloadQualityModal = () => {
    if (!pendingMovieDirectDownload || !drama) return null;
    const dlLinks = drama.movieDownloadLinks || drama.completeZipDownloads;
    if (!dlLinks) return null;
    const options = [
      { key: '480p SD', label: '480p (Standard Definition)', desc: 'Fastest download • Data saver', url: dlLinks.q480 },
      { key: '720p HD', label: '720p (High Definition)', desc: 'Balanced crisp clarity', url: dlLinks.q720 },
      { key: '1080p FHD', label: '1080p (Full HD Master)', desc: 'Maximum theatre quality', url: dlLinks.q1080 },
    ].filter((opt) => Boolean(opt.url && /^https?:\/\//i.test(opt.url)));
    if (options.length === 0) return null;

    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          setPendingMovieDirectDownload(false);
        }}
        className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        role="dialog"
        aria-label="Choose Movie Download Quality"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-[#0e1018] border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.95)] p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-base font-black text-white">Download Full Movie</h4>
              <p className="text-xs text-zinc-400 mt-0.5">{drama.title} • Choose Direct Quality</p>
            </div>
            <button
              type="button"
              onClick={() => setPendingMovieDirectDownload(false)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300 cursor-pointer"
              aria-label="Close download picker"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            {options.map((opt) => (
              <button
                key={`direct-dl-${opt.key}`}
                type="button"
                onClick={() => {
                  setPendingMovieDirectDownload(false);
                  if (opt.url) {
                    startPixelDrainVerification(opt.url, 1, 'Full Movie', opt.key);
                  }
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.05] hover:bg-[#e50914]/20 border border-white/10 hover:border-[#e50914]/50 text-left transition-all cursor-pointer"
              >
                <div>
                  <div className="text-sm font-black text-white">{opt.label}</div>
                  <div className="text-[11px] text-zinc-400">{opt.desc}</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-extrabold text-cyan-300 shrink-0">
                  {opt.key}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const handleOpenActorHub = (actorName: string, member?: CastMemberProfile) => {
    setActiveActorModal({
      name: actorName,
      roleLabel: member?.roleType || 'Lead Cast',
      character: member?.characterName,
      loading: true,
      profile: null,
    });
    setDetailSubView('actor-profile');
    void fetchExtendedActorProfile(actorName).then((profile) => {
      setActiveActorModal((curr) =>
        curr && curr.name === actorName ? { ...curr, loading: false, profile } : curr
      );
    });
  };

  const handleOpenDirectorHub = (directorItem?: DirectorProfile) => {
    const targetDir = directorItem || resolvedCastAndDirector.director;
    setSelectedDirector(targetDir);
    setDetailSubView('director-profile');
    if (targetDir?.name) {
      void fetchActorWikiProfile(targetDir.name).then((prof) => {
        if (prof?.photoUrl) {
          setDirectorPhotoUrl(prof.photoUrl);
        }
      });
    }
  };

  const handleToggleReminder = () => {
    const res = toggleEpisodeReminder({
      id: drama.id,
      title: drama.title,
      poster: drama.poster,
      schedule: drama.activeTrackSchedules?.[0]?.scheduleText || drama.schedule || 'Weekly Drop 7:00 PM IST',
    });
    setIsReminded(res.reminded);
    showHudFeedback(res.reminded ? '🔔 Drop Reminder Armed!' : '🔕 Reminder Removed');
  };

  const handleResumeSavedProgress = (clickEvent?: React.MouseEvent) => {
    if (!savedDramaProgress) return;
    pendingRestoreTimeRef.current = { time: savedDramaProgress.currentTime, shouldPlay: true };
    const trackToUse = savedDramaProgress.track || activeAudio;
    setActiveAudio(trackToUse);
    setActiveStreamEp(savedDramaProgress.ep);
    onActiveEpisodeChange?.(savedDramaProgress.ep);
    if (!clickEvent || clickEvent.nativeEvent?.isTrusted !== false) {
      setIsStreamUnlocked(true);
      primeVideoPlaybackInGesture();
    }
    showHudFeedback(
      isMovie
        ? `▶ Resuming Full Movie from ${formatTimeSeconds(savedDramaProgress.currentTime)}`
        : `▶ Resuming Ep ${savedDramaProgress.ep} from ${formatTimeSeconds(savedDramaProgress.currentTime)}`
    );
  };

  const handleSceneSnapshot = () => {
    const vid = videoRef.current;
    const t = vid ? vid.currentTime : 0;
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const triggerDownload = (dataUrl: string) => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${createDramaSlug(drama)}-ep${activeStreamEp ?? 1}-${Math.floor(t)}s.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showHudFeedback('📸 HD Scene Snapshot Saved!');
    };

    const stampCollectorOverlayAndDownload = (drawBaseFrame: () => void) => {
      drawBaseFrame();
      const grad = ctx.createLinearGradient(0, canvas.height - 115, 0, canvas.height);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, canvas.height - 115, canvas.width, 115);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      const labelText = `${drama.title} • ${isMovie ? 'Full Movie' : `Ep ${activeStreamEp ?? 1}`} [${formatTimeSeconds(t)}]`;
      ctx.fillText(labelText.slice(0, 68), 32, canvas.height - 36);

      // Stamp transparent AsiaFlix Prime logo cleanly in bottom-right & top-right
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      logoImg.onload = () => {
        try {
          const targetH = 68;
          const aspect = (logoImg.naturalWidth || 160) / Math.max(1, logoImg.naturalHeight || 80);
          const targetW = targetH * aspect;
          ctx.save();
          ctx.shadowColor = 'rgba(255,42,133,0.75)';
          ctx.shadowBlur = 16;
          ctx.drawImage(logoImg, canvas.width - targetW - 28, canvas.height - targetH - 18, targetW, targetH);
          ctx.restore();
        } catch {
          // ignore logo stamp issues
        }
        try {
          triggerDownload(canvas.toDataURL('image/png'));
        } catch {
          showHudFeedback('⚠️ Snapshot blocked by video CORS');
        }
      };
      logoImg.onerror = () => {
        try {
          triggerDownload(canvas.toDataURL('image/png'));
        } catch {
          showHudFeedback('⚠️ Snapshot blocked by video CORS');
        }
      };
      logoImg.src = transparentLogoUrl || OFFICIAL_LOGO_URL;
    };

    let drewVideo = false;
    try {
      if (vid && vid.videoWidth > 0 && resolvedPlayerSource?.type === 'video') {
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        // Probe taint before async logo load
        ctx.getImageData(0, 0, 1, 1);
        drewVideo = true;
      }
    } catch {
      drewVideo = false;
    }

    if (drewVideo) {
      stampCollectorOverlayAndDownload(() => {});
      return;
    }

    stampCollectorOverlayAndDownload(() => {
      const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      bgGrad.addColorStop(0, '#0a0b12');
      bgGrad.addColorStop(0.5, '#250912');
      bgGrad.addColorStop(1, '#08090f');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('✨ ASIAFLIX PRIME VIP SCENE COLLECTOR CARD', 60, 120);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 50px sans-serif';
      ctx.fillText(drama.title.slice(0, 38), 60, 220);

      ctx.fillStyle = '#e4e4e7';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(`${isMovie ? 'Full Movie' : `Episode ${activeStreamEp ?? 1}`}  •  Timestamp ${formatTimeSeconds(t)}`, 60, 290);
    });
  };

  const handleToggleABLoop = () => {
    const vid = videoRef.current;
    if (!vid || resolvedPlayerSource?.type === 'iframe') {
      setIframeControlNotice(true);
      return;
    }
    const nowT = Math.floor(vid.currentTime * 10) / 10;
    if (loopPointA === null) {
      setLoopPointA(nowT);
      setLoopPointB(null);
      showHudFeedback(`🔁 Loop Point A Set (${formatTimeSeconds(nowT)})`);
    } else if (loopPointB === null) {
      const pointA = loopPointA;
      const pointB = nowT <= pointA + 0.5 ? pointA + 5 : nowT;
      setLoopPointB(pointB);
      showHudFeedback(`🔁 Looping ${formatTimeSeconds(pointA)} → ${formatTimeSeconds(pointB)}`);
    } else {
      setLoopPointA(null);
      setLoopPointB(null);
      showHudFeedback('🔁 A–B Scene Loop Cleared');
    }
  };

  const handleCopyClipLink = () => {
    if (activeStreamEp === null) return;
    const t = Math.floor(loopPointA ?? videoRef.current?.currentTime ?? 0);
    const clipUrl = `https://asiaflixprime.pages.dev${getDramaWatchPath(drama, activeStreamEp)}?t=${t}`;
    navigator.clipboard?.writeText(clipUrl).catch(() => {});
    triggerShareToast(`🔗 Clip Link Copied (${formatTimeSeconds(t)})!`);
    showHudFeedback(`🔗 Clip Link Copied (${formatTimeSeconds(t)})`);
  };

  const handleSaveMoment = () => {
    if (!drama || activeStreamEp === null) return;
    const t = Math.floor(videoRef.current?.currentTime ?? 0);
    const bm: SceneBookmark = {
      id: `bm-${Date.now()}`,
      ep: activeStreamEp,
      time: t,
      label: isMovie ? `Full Movie • ${formatTimeSeconds(t)}` : `Ep ${activeStreamEp} • ${formatTimeSeconds(t)}`,
      createdAt: Date.now(),
    };
    const next = saveSceneBookmark(drama.id, bm);
    setSceneBookmarks(next);
    showHudFeedback(`🔖 Saved ${bm.label}`);
  };

  const handleJumpToBookmark = (bm: SceneBookmark) => {
    pendingRestoreTimeRef.current = { time: bm.time, shouldPlay: true };
    if (activeStreamEp === bm.ep && videoRef.current) {
      videoRef.current.currentTime = bm.time;
      if (isExternalAudioActive && audioRef.current) {
        try {
          audioRef.current.currentTime = Math.max(0, bm.time + audioSyncOffset);
        } catch {}
      }
      videoRef.current.play().catch(() => {});
      pendingRestoreTimeRef.current = null;
    } else {
      setActiveStreamEp(bm.ep);
      onActiveEpisodeChange?.(bm.ep);
      setIsStreamUnlocked(true);
    }
    showHudFeedback(`🔖 Jumped to ${bm.label}`);
  };

  const handleStartWatchParty = () => {
    if (activeStreamEp === null) return;
    const code = watchPartyRoom || Math.random().toString(36).slice(2, 7).toUpperCase();
    setWatchPartyRoom(code);
    const t = Math.floor(videoRef.current?.currentTime ?? 0);
    const trackParam =
      activeAudio === 'Hindi Dubbed' ? 't1' : activeAudio.includes('Fan') ? 't2' : 't3';
    const partyUrl = `https://asiaflixprime.pages.dev${getDramaWatchPath(drama, activeStreamEp)}?party=${code}&t=${t}&track=${trackParam}`;
    navigator.clipboard?.writeText(partyUrl).catch(() => {});
    triggerShareToast(`👯‍♂️ Watch Party Room #${code} Link Copied!`);
    showHudFeedback(`👯‍♂️ Party #${code} Active!`);
  };

  const handleSendPartyBurst = (emoji: string) => {
    const id = `pr-${Date.now()}-${Math.random()}`;
    const leftPct = 15 + Math.random() * 70;
    setPartyReactions((prev) => [...prev.slice(-10), { id, emoji, leftPct }]);
    window.setTimeout(() => {
      setPartyReactions((prev) => prev.filter((p) => p.id !== id));
    }, 2200);
  };

  const handleStampDanmaku = (text: string) => {
    if (!drama || activeStreamEp === null) return;
    const t = videoRef.current?.currentTime ?? 0;
    const updated = addDanmakuCue(drama.id, activeStreamEp, t, text);
    setDanmakuCues(updated);
    const floatId = `dm-now-${Date.now()}`;
    const topPct = 14 + Math.floor(Math.random() * 14);
    setFloatingDanmaku((prev) => [...prev.slice(-6), { id: floatId, text, topPct }]);
    window.setTimeout(() => {
      setFloatingDanmaku((prev) => prev.filter((d) => d.id !== floatId));
    }, 6600);
    if (watchPartyRoom) {
      handleSendPartyBurst(text.split(' ')[0] || '🔥');
    }
  };

  const handleSubtitleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const cues = parseSrtOrVttContent(content);
      setUploadedSubCues({ label: file.name.slice(0, 22), cues });
      setActiveSubLang('local');
      setActiveCue(null);
      activeCueRef.current = null;
      setParsedSubCues(cues);
      showHudFeedback(`💬 Loaded ${cues.length} CC lines`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleNativePiP = () => {
    try {
      const nativePiP = (window as any).AsiaFlixNative?.enterPictureInPicture;
      if (typeof nativePiP === 'function') {
        nativePiP();
        return;
      }
    } catch {}
    if (videoRef.current && document.pictureInPictureEnabled) {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      } else {
        videoRef.current.requestPictureInPicture().catch(() => {});
      }
    }
  };

  // Recommended "More Like This" dramas (Part C)
  const moreLikeThisDramas = useMemo(() => {
    if (!drama || !allDramas || allDramas.length === 0) return [];
    const baseTags = new Set([...(drama.tags || []), ...(drama.hashtags || [])].map((t) => t.toLowerCase()));
    return allDramas
      .filter((d) => d.id !== drama.id)
      .map((d) => {
        let score = 0;
        if (d.category === drama.category) score += 4;
        if (d.subCategory && drama.subCategory && d.subCategory === drama.subCategory) score += 3;
        const dTags = [...(d.tags || []), ...(d.hashtags || [])];
        dTags.forEach((t) => {
          if (baseTags.has(t.toLowerCase())) score += 2;
        });
        score += (d.rating || 8) * 0.1;
        return { drama: d, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.drama);
  }, [drama?.id, allDramas]);

  const hasActiveStudioEffects =
    audioEqMode !== 'normal' ||
    volumeBoost > 100 ||
    videoFitMode !== 'contain' ||
    isAmbilightOn ||
    isEyeCareOn ||
    activeVideoFilterId !== 'normal' ||
    loopPointA !== null ||
    activeSubLang !== 'off' ||
    sleepTimerMode !== 'off' ||
    Boolean(watchPartyRoom);

  // Episodes matching active season + audio category tab (strictly HTTP-backed links only)
  const episodesForActiveAudio = (() => {
    const seasonScoped = hasMultipleSeasons
      ? drama.episodes.filter((ep) => getEpisodeSeasonNum(ep) === selectedSeason)
      : drama.episodes;
    const pool = seasonScoped.length > 0 ? seasonScoped : drama.episodes;

    const directMatches = pool.filter((ep) => {
      const hasAnyDownloadLink =
        Boolean(sanitizeMediaOrVaultUrl(ep.fileNextUrl)) ||
        Boolean(sanitizeMediaOrVaultUrl(ep.teraBoxUrl)) ||
        Boolean(sanitizeMediaOrVaultUrl(ep.pixelDrainUrl)) ||
        Boolean(
          ep.downloadLinks &&
            (sanitizeMediaOrVaultUrl(ep.downloadLinks.q480) ||
              sanitizeMediaOrVaultUrl(ep.downloadLinks.q720) ||
              sanitizeMediaOrVaultUrl(ep.downloadLinks.q1080))
        );
      if (activeAudio === 'Hindi Fan Dubbed' || activeAudio === 'Fan Dubbed') {
        const hasRealFanLink =
          Boolean(ep.hindiFanDubStreamLink && /^(?:https?|afp_vault):\/\//i.test(ep.hindiFanDubStreamLink)) ||
          Boolean(ep.fanDubCustomAudioLink && /^(?:https?|afp_vault):\/\//i.test(ep.fanDubCustomAudioLink));
        return (ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed')
          ? hasRealFanLink || hasAnyDownloadLink || Boolean(ep.telegramUrl && /^https?:\/\//i.test(ep.telegramUrl))
          : hasRealFanLink;
      }
      return ep.audio === activeAudio;
    });
    return directMatches;
  })();

  const showIndividualEpisodeCards =
    episodesForActiveAudio.length > 1 ||
    episodesForActiveAudio.some(
      (ep) =>
        Boolean(getStreamLinkForTrack(ep, activeAudio, drama)?.match(/^(?:https?|afp_vault):\/\//i)) ||
        Boolean(sanitizeMediaOrVaultUrl(ep.pixelDrainUrl)) ||
        Boolean(sanitizeMediaOrVaultUrl(ep.teraBoxUrl)) ||
        Boolean(sanitizeMediaOrVaultUrl(ep.fileNextUrl)) ||
        Boolean(
          ep.downloadLinks &&
            (sanitizeMediaOrVaultUrl(ep.downloadLinks.q480) ||
              sanitizeMediaOrVaultUrl(ep.downloadLinks.q720) ||
              sanitizeMediaOrVaultUrl(ep.downloadLinks.q1080))
        ) ||
        typeof ep.episodeNumber === 'number'
    );

  const hasCompleteZipDownloads = Boolean(
    drama.completeZipDownloads &&
      (sanitizeMediaOrVaultUrl(drama.completeZipDownloads.q480) ||
        sanitizeMediaOrVaultUrl(drama.completeZipDownloads.q720) ||
        sanitizeMediaOrVaultUrl(drama.completeZipDownloads.q1080))
  );
  const hasMovieDownloadLinks = Boolean(
    drama.movieDownloadLinks &&
      (sanitizeMediaOrVaultUrl(drama.movieDownloadLinks.q480) ||
        sanitizeMediaOrVaultUrl(drama.movieDownloadLinks.q720) ||
        sanitizeMediaOrVaultUrl(drama.movieDownloadLinks.q1080))
  );
  const hasEpisodeDownloadLinks = episodesForActiveAudio.some((ep) =>
    Boolean(
      (ep.downloadLinks &&
        (sanitizeMediaOrVaultUrl(ep.downloadLinks.q480) ||
          sanitizeMediaOrVaultUrl(ep.downloadLinks.q720) ||
          sanitizeMediaOrVaultUrl(ep.downloadLinks.q1080))) ||
        sanitizeMediaOrVaultUrl(ep.pixelDrainUrl) ||
        sanitizeMediaOrVaultUrl(ep.teraBoxUrl) ||
        sanitizeMediaOrVaultUrl(ep.fileNextUrl)
    )
  );
  const hasMovieHostDownloads = Boolean(
    hasEpisodeDownloadLinks ||
      (isMovie &&
        (sanitizeMediaOrVaultUrl(drama.moviePixelDrainUrl) ||
          sanitizeMediaOrVaultUrl(drama.movieTeraBoxUrl) ||
          sanitizeMediaOrVaultUrl(drama.movieFileNextUrl)))
  );
  const hasAnyHindiDownloadCenterData =
    hasEpisodeDownloadLinks ||
    (isMovie && hasMovieHostDownloads) ||
    (activeAudio === 'Hindi Dubbed' && (hasCompleteZipDownloads || (isMovie && hasMovieDownloadLinks)));

  const hasHindiWatchableStreams = episodesForActiveAudio.some(
    (ep) =>
      Boolean(getStreamLinkForTrack(ep, activeAudio, drama)?.match(/^(?:https?|afp_vault):\/\//i)) ||
      Boolean(activeAudio === 'Hindi Dubbed' && sanitizeMediaOrVaultUrl(ep.pixelDrainUrl))
  );

  useEffect(() => {
    setShowBingePlanner(false);
    if (hasAnyHindiDownloadCenterData && !hasHindiWatchableStreams) {
      setEpisodeSectionMode('download');
    } else {
      setEpisodeSectionMode('watch');
    }
  }, [drama?.id, activeAudio, hasAnyHindiDownloadCenterData, hasHindiWatchableStreams]);

  const bingePlannerData = useMemo(() => {
    if (!drama || isMovie) return null;
    const totalEps = Math.max(1, totalEpisodesNum || episodesForActiveAudio.length || 1);
    const completedEps = watchedEpisodes.includes('all')
      ? totalEps
      : Math.min(totalEps, watchedEpisodes.length);
    const remainingEps = Math.max(0, totalEps - completedEps);
    const runtimeSamples = Object.values(episodeMetaMap)
      .map((m) => m?.runtimeMin)
      .filter((n): n is number => typeof n === 'number' && n > 10);
    const avgRuntimeMin =
      runtimeSamples.length > 0
        ? Math.round(runtimeSamples.reduce((acc, cur) => acc + cur, 0) / runtimeSamples.length)
        : 45;
    const remainingMinsTotal = remainingEps * avgRuntimeMin;
    const hrs = Math.floor(remainingMinsTotal / 60);
    const mins = remainingMinsTotal % 60;
    const formattedLeft =
      remainingEps === 0
        ? 'Completed ✓'
        : hrs > 0
        ? `${hrs}h ${mins}m left`
        : `${mins}m left`;

    const formatTargetDate = (daysAhead: number) =>
      new Date(Date.now() + Math.max(1, daysAhead) * 86400000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });

    return {
      totalEps,
      completedEps,
      remainingEps,
      avgRuntimeMin,
      formattedLeft,
      finish1PerDay: remainingEps === 0 ? 'Finished' : formatTargetDate(remainingEps),
      finish2PerDay: remainingEps === 0 ? 'Finished' : formatTargetDate(Math.ceil(remainingEps / 2)),
      finishWeekendBinge:
        remainingEps === 0 ? 'Finished' : formatTargetDate(Math.max(1, Math.ceil(remainingEps / 5))),
    };
  }, [drama?.id, isMovie, totalEpisodesNum, episodesForActiveAudio.length, watchedEpisodes, episodeMetaMap]);

  const isPlayerActive = activeStreamEp !== null && Boolean(currentPlayingStream);

  // Docked Floating Mini-Player fallback: if user activates Mini-Player without an open stream, auto-unlock first stream
  useEffect(() => {
    if (isMiniPlayer && !isPlayerActive && heroStreamTarget) {
      setActiveAudio(heroStreamTarget.track);
      setActiveStreamEp(heroStreamTarget.ep.epNum);
      setIsStreamUnlocked(true);
    }
  }, [isMiniPlayer, isPlayerActive]);

  const videoFitClass =
    videoFitMode === 'cover'
      ? 'object-cover scale-[1.03]'
      : videoFitMode === 'stretch'
      ? 'object-fill'
      : 'object-contain';

  const activeQualityMeta =
    QUALITY_OPTIONS.find((q) => q.id === selectedQuality) || QUALITY_OPTIONS[0];
  const selectedVideoFilterMeta =
    VIDEO_COLOR_FILTERS.find((f) => f.id === activeVideoFilterId) || VIDEO_COLOR_FILTERS[0];
  const scaledFilterCss = buildScaledVideoFilterCss(selectedVideoFilterMeta, videoFilterIntensity);
  const presetFilterClause =
    scaledFilterCss && scaledFilterCss !== 'none' ? ` ${scaledFilterCss}` : '';
  const effectiveFilterTintOpacity =
    selectedVideoFilterMeta.id === 'normal'
      ? 0
      : (selectedVideoFilterMeta.tintOpacity || 0) * Math.min(1, Math.max(0, videoFilterIntensity / 100));
  const baseQualityFilter = activeQualityMeta.filter.trim();
  const hdrCssFilter = isAutoHdrOn
    ? ' contrast(1.12) saturate(1.22) brightness(1.04)'
    : isUltraClearOn
    ? ' contrast(1.07) saturate(1.14) brightness(1.02)'
    : '';
  const edgeBrightnessClause =
    Math.abs(stageBrightness - 1) > 0.02 ? ` brightness(${stageBrightness.toFixed(2)})` : '';
  const baseCombinedFilter = `${baseQualityFilter}${hdrCssFilter}${presetFilterClause}${isEyeCareOn ? ' sepia(0.16) brightness(0.95)' : ''}${edgeBrightnessClause}`.trim();
  const combinedVideoFilter = buildVideoEditCssFilter(activeEditProfile, baseCombinedFilter);
  const editTransformStyle = useMemo(
    () => buildVideoTransformStyle(activeEditProfile),
    [activeEditProfile]
  );

  const handlePreviewSeeked = () => {
    const pVid = previewVideoRef.current;
    if (!pVid || previewCorsBlockedRef.current) return;
    const bucket = Math.floor(pVid.currentTime / 10) * 10;
    try {
      if (!previewCanvasRef.current && typeof document !== 'undefined') {
        const c = document.createElement('canvas');
        c.width = 192;
        c.height = 108;
        previewCanvasRef.current = c;
      }
      const canvas = previewCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.drawImage(pVid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      previewFramesCacheRef.current[bucket] = dataUrl;
      setHoverThumbUrl(dataUrl);
    } catch {
      previewCorsBlockedRef.current = true;
    }
  };

  const updateHoverSeekPreview = (pct: number, clientTime: number) => {
    const clampedPct = Math.min(100, Math.max(0, pct));
    const dur = videoDuration > 0 ? videoDuration : 0;
    const clampedTime = dur > 0 ? Math.min(dur, Math.max(0, clientTime)) : 0;
    setHoverSeekInfo({ pct: clampedPct, time: clampedTime });

    const fallbackThumb =
      (activeEpNumForLookup ? episodeMetaMap[activeEpNumForLookup]?.stillUrl : undefined) ||
      activeCustomThumbnail ||
      drama?.backdrop ||
      drama?.poster ||
      null;

    const bucket = Math.floor(clampedTime / 10) * 10;
    const cachedFrame = previewFramesCacheRef.current[bucket];
    if (cachedFrame) {
      setHoverThumbUrl(cachedFrame);
      return;
    }

    setHoverThumbUrl(fallbackThumb);
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
        : undefined;
    const isSlowNet =
      Boolean(conn?.saveData) ||
      ['slow-2g', '2g', '3g'].includes(String(conn?.effectiveType || '').toLowerCase());
    if (isSlowNet) return;

    const pVid = previewVideoRef.current;
    if (!pVid || previewCorsBlockedRef.current || isExternalEmbedActive || !effectiveVideoSrc) return;

    if (!isPreviewAttachedRef.current) {
      isPreviewAttachedRef.current = true;
      if (isHlsVideoSrc && Hls.isSupported()) {
        if (previewHlsRef.current) {
          previewHlsRef.current.destroy();
          previewHlsRef.current = null;
        }
        const hls = new Hls({
          enableWorker: true,
          autoStartLoad: false,
          startLevel: 0,
          maxBufferLength: 3,
        });
        hls.loadSource(effectiveVideoSrc);
        hls.attachMedia(pVid);
        previewHlsRef.current = hls;
      } else {
        pVid.src = effectiveVideoSrc;
      }
    }

    const nowMs = Date.now();
    if (nowMs - previewLastSeekMsRef.current < 160) return;
    previewLastSeekMsRef.current = nowMs;
    try {
      if (Math.abs(pVid.currentTime - clampedTime) > 1.2 && Number.isFinite(clampedTime)) {
        previewHlsRef.current?.startLoad(clampedTime);
        pVid.currentTime = clampedTime;
      }
    } catch {}
  };

  const flushCloudResumeEntry = (vidEl: HTMLVideoElement | null, force = false) => {
    if (!activeUserEmail || !drama || !currentPlayingStream || !vidEl) return;
    const curT = vidEl.currentTime || 0;
    if (curT < 2) return;
    const now = Date.now();
    if (!force && now - lastCloudResumeSyncMsRef.current < 15000) return;
    lastCloudResumeSyncMsRef.current = now;
    void saveUserOttSyncToSupabase(activeUserEmail, {
      resumeEntry: {
        dramaId: drama.id,
        entry: {
          ep: currentPlayingStream.epNum,
          track: activeAudio,
          currentTime: curT,
          duration: Number.isFinite(vidEl.duration) ? vidEl.duration : 0,
          updatedAt: now,
        },
      },
    });
  };

  const drmShield = useDrmCaptureShield({
    active: Boolean(drama && activeStreamEp !== null && isStreamUnlocked && !isMiniPlayer),
    isAdminBypass: effectiveCaptureBypass,
    videoRef,
    audioRef,
    voiceEngineRef,
    onBlocked: (reason) => showHudFeedback(reason),
    onCaptureViolation: (reason, type) => {
      if (isStrictOwner || effectiveCaptureBypass) return;
      void logPolicyViolationEvent({
        violationType: 'violation_capture',
        severity: 'high',
        title: `iOS Capture (${type || 'capture'}): ${drama?.title || 'Player'}`,
        details: `${reason} during ${isMovie ? 'Full Movie' : `Ep ${activeStreamEp || 1}`}`,
      });
    },
  });

  const seriesCaptionFontFamily = useMemo(() => {
    const genreStr = `${drama?.category || ''} ${drama?.subCategory || ''} ${(drama?.tags || []).join(' ')}`;
    if (/romance|historical|melodrama|fantasy|period/i.test(genreStr)) {
      return '"Playfair Display", Georgia, serif';
    }
    if (/thriller|action|crime|mystery|horror|sci-fi|suspense/i.test(genreStr)) {
      return '"Plus Jakarta Sans", "Inter", sans-serif';
    }
    return '"Outfit", sans-serif';
  }, [drama?.category, drama?.subCategory, drama?.tags]);

  const activeSubtitleLabel =
    activeSubLang === 'off'
      ? '💬 Captions'
      : availableSubLanguages.find((s) => s.code === activeSubLang)?.label || '💬 Captions';

  const triggerCenterTapFlash = (state: 'play' | 'pause') => {
    setCenterTapFlash(state);
    if (centerTapFlashTimerRef.current !== null) {
      window.clearTimeout(centerTapFlashTimerRef.current);
    }
    centerTapFlashTimerRef.current = window.setTimeout(() => {
      setCenterTapFlash(null);
    }, 520);
  };

  const handleTogglePlayPause = () => {
    markAudioGestureUnlocked();
    const vid = videoRef.current;
    videoAudioNodeRef.current?.ctx.resume().catch(() => {});
    bumpPlayerControlsActivity();
    if (!vid || resolvedPlayerSource?.type !== 'video' || isIframeFallbackActive) return;
    if (vid.paused) {
      userPausedRef.current = false;
      cushionPausedRef.current = false;
      cushionStartedAtRef.current = 0;
      if (!shouldMuteVideoForExternalAudio) {
        vid.muted = userMasterMuted;
        if (isVoiceOnlyAdMode) {
          applyAdVocalRemoverFilter(vid);
        } else if (!isSubtitleAudioOn && !audioWatermarkActiveRef.current) {
          vid.volume = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
        }
      }
      vid.play().catch(() => {});
      triggerCenterTapFlash('play');
    } else {
      userPausedRef.current = true;
      cushionPausedRef.current = false;
      cushionStartedAtRef.current = 0;
      vid.pause();
      triggerCenterTapFlash('pause');
    }
  };

  const handleToggleMute = () => {
    markAudioGestureUnlocked();
    const nextMuted = !userMasterMuted;
    setUserMasterMuted(nextMuted);
    setIsAudioMuted(nextMuted);
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (vid && !shouldMuteVideoForExternalAudio) {
      vid.muted = nextMuted;
      if (isVoiceOnlyAdMode && !nextMuted) {
        applyAdVocalRemoverFilter(vid);
      } else if (!isSubtitleAudioOn) {
        vid.volume = nextMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
      }
    }
    if (aud && isExternalAudioActive) {
      aud.muted = nextMuted;
      aud.volume = nextMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
    }
    showHudFeedback(nextMuted ? '🔇 Audio Muted' : '🔊 Audio Unmuted');
  };

  const handleVolumeSliderChange = (nextVol: number) => {
    const clamped = Math.min(1, Math.max(0, nextVol));
    setUserMasterVolume(clamped);
    setAudioVolume(clamped);
    const muted = clamped === 0;
    setUserMasterMuted(muted);
    setIsAudioMuted(muted);
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (vid && !shouldMuteVideoForExternalAudio) {
      vid.muted = muted;
      if (isVoiceOnlyAdMode && !muted) {
        applyAdVocalRemoverFilter(vid);
      } else if (!isSubtitleAudioOn) {
        vid.volume = clamped;
      }
    }
    if (aud && isExternalAudioActive) {
      aud.muted = muted;
      aud.volume = clamped;
    }
  };

  const handleTimelineScrub = (nextSec: number) => {
    const vid = videoRef.current;
    if (!vid || resolvedPlayerSource?.type !== 'video') return;
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDuration;
    const clamped = Math.max(0, dur > 0 ? Math.min(dur, nextSec) : nextSec);
    voiceEngineRef.current?.onSeekingStop();
    try {
      vid.currentTime = clamped;
    } catch {}
    lastTimeCommitMsRef.current = Date.now();
    setCurrentVideoTime(clamped);
    syncAudioToVideo(!vid.paused, true);
    syncSubtitleAndVoiceOnTime(clamped, true, vid.paused);
    bumpPlayerControlsActivity();
  };

  const handleCycleFitMode = () => {
    const order: Array<{ id: VideoFitMode; label: string }> = [
      { id: 'contain', label: '16:9 Fit' },
      { id: 'cover', label: 'Fill / Zoom' },
      { id: 'stretch', label: 'Full Stretch' },
    ];
    const curIdx = order.findIndex((o) => o.id === videoFitMode);
    const next = order[(curIdx + 1) % order.length];
    setVideoFitMode(next.id);
    showHudFeedback(`↔️ Screen: ${next.label}`);
  };

  const isExternalEmbedActive = Boolean(
    resolvedPlayerSource?.type === 'iframe' || isIframeFallbackActive
  );
  streamSyncFlagsRef.current = {
    isExternalEmbed: isExternalEmbedActive,
    isExternalAudio: isExternalAudioActive,
  };

  // Reset seekbar preview video lazily when source changes (attaches on first hover)
  useEffect(() => {
    const pVid = previewVideoRef.current;
    if (previewHlsRef.current) {
      previewHlsRef.current.destroy();
      previewHlsRef.current = null;
    }
    isPreviewAttachedRef.current = false;
    previewFramesCacheRef.current = {};
    previewCorsBlockedRef.current = false;
    if (pVid) {
      try {
        pVid.removeAttribute('src');
        pVid.load();
      } catch {}
    }
    return () => {
      if (previewHlsRef.current) {
        previewHlsRef.current.destroy();
        previewHlsRef.current = null;
      }
      isPreviewAttachedRef.current = false;
    };
  }, [effectiveVideoSrc, isHlsVideoSrc, isExternalEmbedActive]);

  // Desktop Live Video Ambilight Low-Overhead Sampler (never runs on mobile/tablet)
  useEffect(() => {
    if (!isAmbilightOn || isMobileView || (typeof window !== 'undefined' && window.innerWidth < 1024)) return;
    if (!isVideoPlaying || isExternalEmbedActive) {
      setAmbilightRgb(heroVisuals.accentRgb || '229, 9, 20');
      return;
    }
    let corsTainted = false;
    const interval = window.setInterval(() => {
      const vid = videoRef.current;
      if (!vid || vid.paused || vid.videoWidth <= 0 || corsTainted) {
        setAmbilightRgb(heroVisuals.accentRgb || '229, 9, 20');
        return;
      }
      try {
        if (!ambilightCanvasRef.current && typeof document !== 'undefined') {
          const c = document.createElement('canvas');
          c.width = 16;
          c.height = 9;
          ambilightCanvasRef.current = c;
        }
        const canvas = ambilightCanvasRef.current;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (!canvas || !ctx) return;
        ctx.drawImage(vid, 0, 0, 16, 9);
        const { data } = ctx.getImageData(0, 0, 16, 9);
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (lum > 18) {
            rAcc += data[i];
            gAcc += data[i + 1];
            bAcc += data[i + 2];
            count += 1;
          }
        }
        if (count > 0) {
          setAmbilightRgb(
            `${Math.round(rAcc / count)}, ${Math.round(gAcc / count)}, ${Math.round(bAcc / count)}`
          );
        }
      } catch {
        corsTainted = true;
        setAmbilightRgb(heroVisuals.accentRgb || '229, 9, 20');
      }
    }, 1800);
    return () => window.clearInterval(interval);
  }, [isAmbilightOn, isMobileView, isVideoPlaying, isExternalEmbedActive, heroVisuals.accentRgb]);
  const externalSourceLabel = useMemo(() => {
    const src =
      (isIframeFallbackActive ? asyncResolvedStream.src : resolvedPlayerSource?.src) ||
      currentPlayingStream?.streamUrl ||
      '';
    const low = src.toLowerCase();
    if (low.includes('voe.sx')) return 'Prime Server';
    if (low.includes('playdrive')) return 'VIP Server';
    if (low.includes('ok.ru') || low.includes('odnoklassniki') || low.includes('vk.com') || low.includes('vkvideo')) {
      return 'AsiaFlix Edge Server';
    }
    if (low.includes('t.me') || low.includes('telegram')) return 'AsiaFlix Cloud';
    if (low.includes('archive.org')) return 'AsiaFlix Vault';
    return 'AsiaFlix HD Server';
  }, [isIframeFallbackActive, asyncResolvedStream.src, resolvedPlayerSource?.src, currentPlayingStream?.streamUrl]);

  // Standard OTT Desktop/Tablet Keyboard Shortcuts (Space/K Play-Pause, Left/Right/J/L Seek, M Mute, F Fullscreen)
  useEffect(() => {
    if (
      !drama ||
      activeStreamEp === null ||
      !isStreamUnlocked ||
      isMiniPlayer ||
      isCinematicIntroPlaying
    ) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      if (isTouchLocked) return;
      const targetEl = ev.target as HTMLElement | null;
      const tag = targetEl?.tagName?.toUpperCase() || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || targetEl?.isContentEditable) {
        return;
      }
      if (ev.key === 'Escape' && isCinemaFocusMode) {
        ev.preventDefault();
        setIsCinemaFocusMode(false);
        return;
      }
      if (resolvedPlayerSource?.type !== 'video' || isIframeFallbackActive) return;

      const key = ev.key.toLowerCase();
      if (key === ' ' || key === 'k') {
        ev.preventDefault();
        handleTogglePlayPause();
      } else if (ev.key === 'ArrowLeft' || key === 'j') {
        ev.preventDefault();
        handleSeek(-10, '-10s');
      } else if (ev.key === 'ArrowRight' || key === 'l') {
        ev.preventDefault();
        handleSeek(10, '+10s');
      } else if (key === 'm') {
        ev.preventDefault();
        handleToggleMute();
      } else if (key === 'f') {
        ev.preventDefault();
        handleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drama,
    activeStreamEp,
    isStreamUnlocked,
    isMiniPlayer,
    isCinematicIntroPlaying,
    isTouchLocked,
    isCinemaFocusMode,
    resolvedPlayerSource?.type,
    isIframeFallbackActive,
    userMasterMuted,
    userMasterVolume,
  ]);

  const isDrama18Plus = getAgeRatingMeta(drama.ageRating).is18Plus;
  const isAgeRestrictedBlocked = isDrama18Plus && isBlockedUnder18User;

  const renderVideoViewport = () => {
    if (!currentPlayingStream) return null;
    return (
      <div
        ref={playerContainerRef}
        data-afp-no-click-ad="true"
        onMouseEnter={bumpPlayerControlsActivity}
        onMouseMove={bumpPlayerControlsActivity}
        onMouseLeave={() => setIsPlayerControlsActive(false)}
        onContextMenu={(e) => {
          if (!effectiveCaptureBypass) e.preventDefault();
        }}
        onDragStart={(e) => {
          if (!effectiveCaptureBypass) e.preventDefault();
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchStartDistRef.current = Math.hypot(dx, dy);
            pinchStartZoomRef.current = pinchZoom;
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchStartDistRef.current && pinchStartDistRef.current > 10) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const nextZoom = Math.min(2.5, Math.max(1, Number((pinchStartZoomRef.current * (dist / pinchStartDistRef.current)).toFixed(2))));
            setPinchZoom(nextZoom);
          }
        }}
        onTouchEnd={(e) => {
          if (e.touches.length < 2) {
            pinchStartDistRef.current = null;
          }
        }}
        className={`drm-protected-stage afp-keep-dark bg-black relative overflow-hidden flex items-center justify-center select-none ${
          isIosCssFullscreen
            ? 'fixed inset-0 z-[260] w-screen h-[100dvh] bg-black'
            : isCinemaFocusMode
            ? 'w-full h-full bg-[#000000]'
            : isFullscreenActive
            ? 'w-full h-full aspect-video'
            : 'w-full aspect-video max-md:max-h-[34dvh]'
        }`}
        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
      >
        {/* Strict 16:9 / 21:9 Inner Stage Wrapper — locks subtitles & watermark strictly inside the active cinema frame */}
        <div
          className={`relative overflow-hidden bg-black flex items-center justify-center ${
            isCinemaFocusMode && cinemaAspectFraming === '21:9'
              ? 'aspect-[21/9] w-full max-w-full max-h-full my-auto mx-auto'
              : isCinemaFocusMode
              ? 'aspect-video w-full max-w-full max-h-full my-auto mx-auto'
              : isFullscreenActive
              ? 'aspect-video w-full h-full max-w-full max-h-full'
              : 'aspect-video w-full h-full max-w-full max-h-full my-auto mx-auto'
          }`}
        >
          {/* Sleek Floating Top Cinema Bar — auto-hides with controls */}
          {!isExternalEmbedActive && !isCinematicIntroPlaying && !isTouchLocked && !isMiniPlayer && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-4 pt-2 sm:pt-3.5 pb-4 sm:pb-6 bg-gradient-to-b from-black/80 via-black/35 to-transparent transition-opacity duration-250 ${
                isPlayerControlsActive || !isVideoPlaying
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-nowrap">
                <button
                  type="button"
                  onClick={handleClosePlayer}
                  aria-label="Back to series details"
                  className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-[#e50914]/90 border border-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <div className="min-w-0 flex flex-col leading-tight">
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-nowrap">
                    <span className="text-white font-black text-[11px] sm:text-sm truncate drop-shadow">
                      {drama.title}
                    </span>
                    {!isMovie && activeStreamEp !== null && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 sm:px-2 py-0.5 rounded-full bg-[#e50914]/90 border border-pink-300/45 text-white text-[9px] sm:text-[10.5px] font-black tracking-wide shrink-0 shadow-[0_0_14px_rgba(229,9,20,0.5)]">
                        EP {String(activeStreamEp).padStart(2, '0')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5 mt-0.5 flex-nowrap">
                    <span className="px-1.5 py-0.2 rounded-full bg-white/12 border border-white/15 text-[8.5px] sm:text-[9.5px] font-bold text-zinc-100 uppercase tracking-wider truncate">
                      {activeAiDubMeta ? activeAiDubMeta.shortLabel : activeAudio}
                    </span>
                    <span className="px-1.5 py-0.2 rounded-full bg-gradient-to-r from-[#ff1e56]/30 to-[#ff7a00]/30 border border-amber-300/35 text-[8.5px] sm:text-[9.5px] font-black text-amber-200 uppercase shrink-0">
                      {selectedQuality.startsWith('Auto')
                        ? '1080p HD'
                        : selectedQuality.includes('1080')
                        ? '1080p FHD'
                        : selectedQuality.includes('720')
                        ? '720p HD'
                        : selectedQuality.includes('360')
                        ? '360p'
                        : '480p SD'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveHudPopover('none');
                    setIsCaptionMenuOpen(false);
                    setIsTouchLocked(true);
                  }}
                  title="Lock screen"
                  aria-label="Lock screen"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-white/20 border border-white/15 text-zinc-100 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLightsOff((prev) => !prev)}
                  title={isLightsOff ? 'Lights On' : 'Lights Off'}
                  aria-label={isLightsOff ? 'Lights On' : 'Lights Off'}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                    isLightsOff
                      ? 'bg-amber-400 text-black border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.5)]'
                      : 'bg-black/55 hover:bg-white/20 border-white/15 text-zinc-100'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    bumpPlayerControlsActivity();
                    setIsCinemaFocusMode((prev) => !prev);
                  }}
                  title="Cinema Focus"
                  aria-label="Cinema Focus"
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                    isCinemaFocusMode
                      ? 'bg-[#e50914] text-white border-pink-300/60 shadow-[0_0_14px_rgba(229,9,20,0.55)]'
                      : 'bg-black/55 hover:bg-white/20 border-white/15 text-zinc-100'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      bumpPlayerControlsActivity();
                      handleNativePiP();
                    }}
                    title="Picture-in-Picture"
                    aria-label="Picture-in-Picture"
                    className="hidden sm:flex w-9 h-9 rounded-full bg-black/55 hover:bg-white/20 border border-white/15 text-zinc-100 items-center justify-center cursor-pointer transition-colors"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Brand Logo Watermark — respects AsiaFlix Edits corner/opacity/hidden override */}
          {activeEditProfile?.brandWatermarkCorner !== 'hidden' && (
            <div
              style={{
                opacity: activeEditProfile?.brandWatermarkOpacity ?? 1,
                transform:
                  activeEditProfile?.brandWatermarkSize === 'sm'
                    ? 'scale(0.8)'
                    : activeEditProfile?.brandWatermarkSize === 'lg'
                    ? 'scale(1.18)'
                    : undefined,
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 28,
              }}
              className={
                activeEditProfile?.brandWatermarkCorner === 'top-left'
                  ? '[&>div]:!right-auto [&>div]:!left-[18px]'
                  : activeEditProfile?.brandWatermarkCorner === 'bottom-right'
                  ? '[&>div]:!top-auto [&>div]:!bottom-[46px]'
                  : activeEditProfile?.brandWatermarkCorner === 'bottom-left'
                  ? '[&>div]:!top-auto [&>div]:!right-auto [&>div]:!bottom-[46px] [&>div]:!left-[18px]'
                  : ''
              }
            >
              <AnimatedChannelLogo src={transparentLogoUrl} />
            </div>
          )}

          {/* Clean Compact Floating HUD Toast (Top-Center, Auto-Fades cleanly without full-bar blur) */}
          {hudToast && (
            <div
              style={{
                position: 'absolute',
                top: '14px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 30,
                pointerEvents: 'none',
                background: 'rgba(8, 10, 18, 0.82)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                boxShadow: '0 6px 24px rgba(0, 0, 0, 0.55)',
                borderRadius: '9999px',
                padding: '5px 14px',
              }}
              className="whitespace-nowrap max-w-[90%] truncate text-white text-[11px] sm:text-xs font-black tracking-wide animate-fade-in"
            >
              {hudToast}
            </div>
          )}

          {/* Live Floating Danmaku Reactions Overlay */}
          {isDanmakuOn && !isMiniPlayer && floatingDanmaku.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-12 h-28 z-30 overflow-hidden">
              {floatingDanmaku.map((dm) => (
                <div
                  key={dm.id}
                  style={{ top: `${dm.topPct}%` }}
                  className="absolute right-0 whitespace-nowrap px-3.5 py-1 rounded-full bg-black/75 border border-amber-400/50 text-xs sm:text-sm font-black text-white shadow-[0_0_15px_rgba(245,158,11,0.4)] animate-danmaku"
                >
                  {dm.text}
                </div>
              ))}
            </div>
          )}

          {/* Floating Watch Party Emoji Bursts */}
          {watchPartyRoom && partyReactions.length > 0 && (
            <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
              {partyReactions.map((pr) => (
                <div
                  key={pr.id}
                  style={{ left: `${pr.leftPct}%` }}
                  className="absolute bottom-14 text-2xl sm:text-3xl animate-bounce drop-shadow-[0_0_12px_rgba(229,9,20,0.8)]"
                >
                  {pr.emoji}
                </div>
              ))}
            </div>
          )}

          {/* Netflix-Style Translucent Semi-Circular Glass Ripple Seek Wave (auto-fades in 500ms) */}
          {seekRipple && (
            <div
              key={seekRipple.nonce}
              className={`pointer-events-none absolute inset-y-0 w-[38%] z-30 flex flex-col items-center justify-center animate-fade-in ${
                seekRipple.side === 'left'
                  ? 'left-0 rounded-r-full border-r border-white/25 bg-gradient-to-r from-white/20 via-white/10 to-transparent shadow-[12px_0_40px_rgba(255,255,255,0.12)]'
                  : 'right-0 rounded-l-full border-l border-white/25 bg-gradient-to-l from-white/20 via-white/10 to-transparent shadow-[-12px_0_40px_rgba(255,255,255,0.12)]'
              } backdrop-blur-md`}
            >
              <div className="px-3.5 py-1.5 rounded-full bg-black/45 border border-white/25 text-white text-xs sm:text-sm font-black tracking-wide shadow-lg">
                {seekRipple.side === 'left' ? '⏪ -10s' : '+10s ⏩'}
              </div>
            </div>
          )}

          {/* Subtle Color LUT Soft-Light Tint Layer */}
          {effectiveFilterTintOpacity > 0.005 && selectedVideoFilterMeta.tintColor && (
            <div
              aria-hidden="true"
              style={{
                backgroundColor: selectedVideoFilterMeta.tintColor,
                opacity: effectiveFilterTintOpacity,
              }}
              className="pointer-events-none absolute inset-0 z-[11] mix-blend-soft-light transition-opacity duration-300"
            />
          )}

          {/* Amazon Prime Style Left-Side X-Ray Pause Overlay (compact pill on mobile until tapped) */}
          {hasPlaybackStarted &&
            userPausedRef.current &&
            !isVideoPlaying &&
            !isVideoLoading &&
            !isMidStreamBuffering &&
            !isCinematicIntroPlaying &&
            !isTouchLocked &&
            !isMiniPlayer &&
            !videoPlaybackError &&
            !activeMidRollAd &&
            !screenTimeStatus.isLimitReached &&
            !isXrayDismissed &&
            !isExternalEmbedActive &&
            resolvedCastAndDirector.cast.length > 0 && (
              isMobileView && !isXrayExpandedMobile ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsXrayExpandedMobile(true);
                  }}
                  className="absolute left-3 top-12 z-[29] px-2.5 py-1 rounded-full bg-[#090b14]/92 border border-amber-400/60 text-amber-300 text-[10px] font-black tracking-wider flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <span className="px-1 py-0.5 rounded bg-amber-400 text-black text-[8px] font-black leading-none">
                    X-RAY
                  </span>
                  <span>Cast & Info</span>
                </button>
              ) : (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col gap-2.5 absolute left-3 sm:left-4 top-14 sm:top-16 z-[29] w-56 sm:w-72 max-h-[62%] overflow-y-auto no-scrollbar rounded-2xl bg-black/35 max-md:bg-[#090b14]/95 md:backdrop-blur-2xl border border-white/25 ring-1 ring-inset ring-white/10 p-3 shadow-[0_8px_32px_rgba(0,0,0,0.45)] animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black tracking-wider shrink-0">
                      X-RAY
                    </span>
                    <span className="text-[11px] font-black text-white truncate">
                      {isMovie ? 'In This Scene' : `Ep ${activeEpNumForLookup ?? 1} Cast & Info`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (isMobileView) setIsXrayExpandedMobile(false);
                      else setIsXrayDismissed(true);
                    }}
                    className="w-5 h-5 rounded-md bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="Close X-Ray"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {activeEpNumForLookup && episodeMetaMap[activeEpNumForLookup] && (
                  <div className="space-y-0.5 text-[10.5px]">
                    {episodeMetaMap[activeEpNumForLookup].title && (
                      <p className="font-black text-amber-200 truncate">
                        {episodeMetaMap[activeEpNumForLookup].title}
                      </p>
                    )}
                    <p className="text-zinc-200 font-semibold flex items-center gap-1.5">
                      <span>⭐ {formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)}</span>
                      {episodeMetaMap[activeEpNumForLookup].runtimeMin ? (
                        <span>• ⏱️ {episodeMetaMap[activeEpNumForLookup].runtimeMin}m</span>
                      ) : null}
                    </p>
                    {episodeMetaMap[activeEpNumForLookup].summary && (
                      <p className="text-[10px] text-zinc-300 line-clamp-2 leading-snug">
                        {episodeMetaMap[activeEpNumForLookup].summary}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {resolvedCastAndDirector.cast.slice(0, 3).map((member, idx) => {
                    const portrait = castPhotoMap[member.name] || generateCastPortraitFallbackUrl(member.name);
                    return (
                      <button
                        key={`xray-cast-${member.name}-${idx}`}
                        type="button"
                        onClick={() => handleOpenActorHub(member.name, member)}
                        className="w-full flex items-center gap-2 p-1.5 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/15 text-left cursor-pointer transition-colors"
                      >
                        <img
                          src={portrait}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover object-top shrink-0 bg-zinc-900 border border-white/20"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-black text-white truncate">{member.name}</p>
                          <p className="text-[9.5px] text-zinc-300 truncate">
                            {member.characterName || member.roleType}
                          </p>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
              )
            )}

          {/* Thin, Sleek Modern Sans-Serif Video Subtitles (Dual / Bilingual Supported) */}
          {!isMiniPlayer &&
          ((activeSubLang !== 'off' && activeCue?.text) ||
            (secondarySubLang !== 'off' && activeSecondaryCue?.text)) ? (
            <div
              className={`pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center justify-center gap-1 px-4 transition-all duration-200 ${
                subPosOffset === 'high'
                  ? 'bottom-[20%] sm:bottom-[19%]'
                  : subPosOffset === 'mid'
                  ? 'bottom-[15%] sm:bottom-[14%]'
                  : isPlayerControlsActive || !isVideoPlaying
                  ? 'bottom-[13%] sm:bottom-[12%]'
                  : 'bottom-[6%] sm:bottom-[8%]'
              }`}
            >
              {secondarySubLang !== 'off' && activeSecondaryCue?.text && (
                <div className="inline-flex flex-col items-center justify-center text-center max-w-[90%] sm:max-w-[80%] px-2.5 py-0.5 rounded-md bg-black/45">
                  <span
                    style={{
                      fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
                      fontSize:
                        subFontSize === 'sm'
                          ? 'clamp(0.72rem, 1.25vw, 0.9rem)'
                          : subFontSize === 'lg'
                          ? 'clamp(0.88rem, 1.6vw, 1.12rem)'
                          : subFontSize === 'xl'
                          ? 'clamp(0.98rem, 1.85vw, 1.28rem)'
                          : 'clamp(0.8rem, 1.4vw, 0.98rem)',
                      lineHeight: 1.35,
                      textShadow: '0 2px 6px rgba(0,0,0,0.95)',
                    }}
                    className="font-semibold text-amber-200/95 whitespace-pre-line"
                  >
                    {activeSecondaryCue.text}
                  </span>
                </div>
              )}

              {activeSubLang !== 'off' && activeCue?.text && (
                <div
                  style={
                    subBgStyle === 'dark'
                      ? {
                          background: 'rgba(0, 0, 0, 0.82)',
                          borderRadius: '8px',
                          padding: '4px 12px',
                        }
                      : subBgStyle === 'soft'
                      ? {
                          background: 'rgba(0, 0, 0, 0.45)',
                          backdropFilter: 'blur(8px)',
                          WebkitBackdropFilter: 'blur(8px)',
                          borderRadius: '8px',
                          padding: '3px 11px',
                        }
                      : shouldBlurSubArea
                      ? {
                          backdropFilter: 'blur(14px)',
                          WebkitBackdropFilter: 'blur(14px)',
                          background: 'transparent',
                          borderRadius: '8px',
                          padding: '4px 12px',
                        }
                      : {
                          background: 'transparent',
                          padding: '2px 10px',
                        }
                  }
                  className="inline-flex flex-col items-center justify-center text-center max-w-[92%] sm:max-w-[84%] transition-all duration-200"
                >
                  <span
                    style={{
                      fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
                      fontSize:
                        subFontSize === 'sm'
                          ? 'clamp(0.84rem, 1.45vw, 1.05rem)'
                          : subFontSize === 'lg'
                          ? 'clamp(1.02rem, 1.9vw, 1.32rem)'
                          : subFontSize === 'xl'
                          ? 'clamp(1.15rem, 2.25vw, 1.56rem)'
                          : 'clamp(0.9rem, 1.65vw, 1.15rem)',
                      fontWeight: 600,
                      lineHeight: 1.4,
                      letterSpacing: '0.02em',
                      textShadow: '0 2px 8px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.9)',
                      color:
                        subColor === 'silver'
                          ? '#d4dae4'
                          : subColor === 'slate'
                          ? '#a8b0be'
                          : subColor === 'yellow'
                          ? '#FFEA3B'
                          : subColor === 'cyan'
                          ? '#00F2FE'
                          : subColor === 'pink'
                          ? '#FF2A85'
                          : 'rgba(255, 255, 255, 0.96)',
                    }}
                    className="font-['Plus_Jakarta_Sans','Inter',sans-serif] font-semibold tracking-wide text-sm sm:text-base text-white/95 bg-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-pre-line"
                  >
                    {captionShowBrandPrefix && (
                      <span className="text-[9px] leading-none opacity-65 font-semibold tracking-wider text-[#d4dae4] mr-1.5">
                        AsiaFlix Prime •
                      </span>
                    )}
                    {activeCue.text}
                  </span>
                </div>
              )}
            </div>
          ) : null}

          {/* Cultural Phrase Lens Live Context Pill (Top-Right, Auto-Dismisses 4.5s) */}
          {culturalLensToast && isCulturalGlossaryOn && activeSubLang !== 'off' && !isMiniPlayer && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCulturalLensToast(null);
              }}
              className="absolute top-3 right-3 z-[43] max-w-[240px] text-left bg-black/55 hover:bg-black/75 backdrop-blur-xl border border-white/15 px-3 py-1.5 rounded-xl text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.6)] transition-all animate-fade-in cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-white tracking-tight">{culturalLensToast.term}</span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                  {culturalLensToast.lang}
                </span>
              </div>
              <p className="text-[10.5px] text-zinc-300 leading-snug mt-0.5 line-clamp-2">
                {culturalLensToast.meaning}
              </p>
            </button>
          )}

          {/* OLED Cinema Focus Mode Floating Top Control Pill */}
          {isCinemaFocusMode && !isMiniPlayer && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute top-3 left-1/2 -translate-x-1/2 z-[46] flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 max-md:bg-[#090b14]/95 md:backdrop-blur-2xl border border-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.8)] transition-opacity duration-300 ${
                isPlayerControlsActive || !isVideoPlaying
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  bumpPlayerControlsActivity();
                  setCinemaAspectFraming((prev) => (prev === '16:9' ? '21:9' : '16:9'));
                }}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10.5px] font-black text-white border border-white/10 cursor-pointer whitespace-nowrap"
              >
                {cinemaAspectFraming === '16:9' ? '16:9 Standard' : '21:9 Cinema'}
              </button>
              <button
                type="button"
                onClick={() => setIsCinemaFocusMode(false)}
                className="px-2.5 py-1 rounded-full bg-[#e50914] hover:bg-red-600 text-[10.5px] font-black text-white cursor-pointer whitespace-nowrap flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>Exit Focus</span>
              </button>
            </div>
          )}

          {/* Floating Hold-for-2x Speed Pill */}
          {isHolding2x && !isMiniPlayer && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-[44] px-3.5 py-1.5 rounded-full bg-black/60 border border-white/25 text-white text-xs font-black tracking-wide shadow-[0_0_20px_rgba(229,9,20,0.6)] backdrop-blur-xl flex items-center gap-1.5 animate-fade-in">
              <span>⚡ 2x Speed</span>
            </div>
          )}

          {/* Double-Tap Left/Right Seek Cumulative Ripple Badge */}
          {doubleTapRipple && !isMiniPlayer && (
            <div
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-[44] w-20 h-20 rounded-full bg-black/55 border border-white/25 backdrop-blur-md flex flex-col items-center justify-center text-white shadow-[0_0_28px_rgba(229,9,20,0.45)] animate-ping-once ${
                doubleTapRipple.side === 'left' ? 'left-[10%]' : 'right-[10%]'
              }`}
            >
              <span className="text-lg font-black leading-none">
                {doubleTapRipple.side === 'left' ? '«' : '»'} {doubleTapRipple.totalSec}s
              </span>
            </div>
          )}

          {/* Reset Pinch-to-Zoom Pill */}
          {pinchZoom > 1.03 && !isMiniPlayer && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPinchZoom(1);
              }}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-[46] px-3 py-1 rounded-full bg-black/75 hover:bg-[#e50914] border border-white/25 text-white text-[10.5px] font-black shadow-lg backdrop-blur-md cursor-pointer transition-colors"
            >
              🔍 {pinchZoom.toFixed(1)}x • Reset Zoom
            </button>
          )}

          {/* MX Player Edge-Swipe Brightness / Volume Floating HUD Pill */}
          {edgeSwipeHud && !isMiniPlayer && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-[45] px-4 py-2 rounded-2xl bg-black/75 border border-white/25 text-white text-xs font-black tracking-wide shadow-[0_8px_28px_rgba(0,0,0,0.8)] backdrop-blur-xl flex items-center gap-2 animate-fade-in">
              <span>{edgeSwipeHud.type === 'brightness' ? '☀️' : '🔊'}</span>
              <span>{edgeSwipeHud.type === 'brightness' ? 'Brightness' : 'Volume'}</span>
              <span className="text-cyan-300 tabular-nums">{edgeSwipeHud.valuePct}%</span>
            </div>
          )}

          {/* Sleep Timer Paused Dismissible Overlay */}
          {sleepTimerPausedNotice && !isMiniPlayer && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[46] bg-black/75 backdrop-blur-xl flex flex-col items-center justify-center p-5 text-center gap-3 animate-fade-in"
            >
              <div className="w-12 h-12 rounded-2xl bg-white/[0.08] backdrop-blur-xl border border-amber-400/45 flex items-center justify-center shadow-[0_0_25px_rgba(255,122,0,0.35)]">
                <Moon className="w-6 h-6 text-amber-300" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm sm:text-base font-black text-white">
                  🌙 Sleep Timer Paused Playback
                </h4>
                <p className="text-xs text-zinc-400">Playback gently faded out to let you rest.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSleepTimerPausedNotice(false);
                    videoRef.current?.play().catch(() => {});
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black shadow-[0_0_18px_rgba(229,9,20,0.5)] cursor-pointer"
                >
                  ▶ Resume Watching
                </button>
                <button
                  type="button"
                  onClick={() => setSleepTimerPausedNotice(false)}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-bold border border-white/15 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Mobile Touch-Lock Screen Shield (1-tap pill unlock; stage tap flashes pill) */}
          {isTouchLocked && (
            <div
              onClick={() => {
                setTouchLockPillFlash(true);
                window.setTimeout(() => setTouchLockPillFlash(false), 1100);
              }}
              className="absolute inset-0 z-40 flex items-end justify-center pb-6 select-none"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsTouchLocked(false);
                  setTouchLockPillFlash(false);
                  showHudFeedback('🔓 Screen Touch Unlocked');
                }}
                className={`px-4 py-2 rounded-full bg-black/85 border text-xs font-black shadow-[0_0_25px_rgba(0,0,0,0.9)] flex items-center gap-2 backdrop-blur-md cursor-pointer transition-all ${
                  touchLockPillFlash
                    ? 'border-[#ff1e56] text-white scale-105 shadow-[0_0_22px_rgba(255,30,86,0.7)]'
                    : 'border-amber-400/60 text-amber-200 hover:border-white'
                }`}
              >
                <Unlock className="w-3.5 h-3.5 text-amber-400" />
                <span>🔓 Tap to Unlock Screen</span>
              </button>
            </div>
          )}

          {/* Netflix-Style Auto-Next Episode Countdown Card with Circular SVG Progress Ring + Episode Thumbnail */}
          {autoNextCountdown !== null && nextStreamItem && (() => {
            const nextThumbUrl =
              episodeMetaMap[nextStreamItem.epNum]?.stillUrl ||
              drama.episodeThumbnails?.[nextStreamItem.epNum] ||
              activeCustomThumbnail ||
              drama.backdrop ||
              drama.poster ||
              '';
            const ringRadius = 15;
            const ringCirc = 2 * Math.PI * ringRadius;
            const ringProgress = Math.min(1, Math.max(0, (8 - autoNextCountdown) / 8));
            const ringDashOffset = ringCirc * (1 - ringProgress);
            return (
              <div className="absolute bottom-14 sm:bottom-16 right-3 sm:right-5 z-[42] w-[270px] sm:w-[320px] rounded-2xl bg-[#0b0d17]/88 max-md:bg-[#090b14]/95 md:backdrop-blur-2xl border border-[#e50914]/55 shadow-[0_14px_45px_rgba(0,0,0,0.92)] p-3 space-y-2.5 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#e50914]/25 border border-[#e50914]/50 text-[9.5px] font-black text-red-200 uppercase tracking-wider">
                    Up Next
                  </span>
                  <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
                    <svg className="w-9 h-9 -rotate-90" viewBox="0 0 38 38">
                      <circle
                        cx="19"
                        cy="19"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="3"
                      />
                      <circle
                        cx="19"
                        cy="19"
                        r={ringRadius}
                        fill="none"
                        stroke="#ff1e56"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringDashOffset}
                      />
                    </svg>
                    <span className="absolute text-[10px] font-black text-amber-300 tabular-nums">
                      {autoNextCountdown}s
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {nextThumbUrl ? (
                    <img
                      src={nextThumbUrl}
                      alt={`Episode ${nextStreamItem.epNum}`}
                      referrerPolicy="no-referrer"
                      className="w-20 aspect-video rounded-lg object-cover border border-white/15 shrink-0 bg-zinc-900"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-white leading-snug truncate">
                      Episode {nextStreamItem.epNum}
                    </p>
                    <p className="text-[10.5px] text-zinc-300 truncate">
                      {episodeMetaMap[nextStreamItem.epNum]?.title || drama.title}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoNextCountdown(0)}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#e50914] hover:bg-[#f6121d] text-white text-xs font-black shadow-[0_0_16px_rgba(229,9,20,0.5)] cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Play Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      autoNextCancelledForEpRef.current = true;
                      setAutoNextCountdown(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-black border border-white/15 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Active Screen-Recording 6-Minute Support Quota Live Countdown Pill */}
          {drmShield.isTimerRunning && !effectiveCaptureBypass && (
            <div className="pointer-events-none absolute top-12 right-3 z-[75] px-2.5 py-1 rounded-full bg-red-950/90 border border-[#ff1e56]/70 text-white text-[10px] font-black tracking-wide flex items-center gap-1.5 shadow-[0_0_16px_rgba(229,9,20,0.6)] tabular-nums">
              <span className="w-2 h-2 rounded-full bg-[#ff1e56] animate-ping" />
              <span>🔴 REC Support Quota: {drmShield.formattedRemaining}</span>
            </div>
          )}

          {/* Visible Fan-Dub text watermark intentionally replaced by single Netflix-style stealth forensic trace inside active frame */}

          {/* In-App Only Offline Fan-Dub Audio Pill (ONLY shown when offline audio blob is actually saved!) */}
          {isFanDubActiveTrack &&
            isStreamUnlocked &&
            Boolean(
              offlinePlayableUrls &&
                activeOfflineKey &&
                offlinePlayableUrls.key === activeOfflineKey &&
                offlinePlayableUrls.audioUrl
            ) && (
              <div className="pointer-events-none absolute top-3 left-3 z-[39] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-emerald-400/45 text-emerald-200 text-[10px] font-black shadow-lg backdrop-blur-md">
                <span>🔒 Saved with Hindi Fan-Dub Audio · In-App Only</span>
              </div>
            )}

          {/* Screen-Recording Detected Prompt Modal (6-Min Daily Support Quota) */}
          {drmShield.isRecordingPromptOpen && !drmShield.isQuotaExhausted && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[82] bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-5 text-center select-none animate-fade-in"
            >
              <div className="max-w-md w-full rounded-2xl bg-[#0b0d17]/85 max-md:bg-[#090b14]/95 md:backdrop-blur-2xl border border-[#ff1e56]/55 p-5 shadow-[0_20px_60px_rgba(0,0,0,0.95)] space-y-3">
                <div className="w-11 h-11 mx-auto rounded-2xl bg-gradient-to-br from-[#e50914] to-[#ff1e56] flex items-center justify-center shadow-[0_0_20px_rgba(229,9,20,0.5)]">
                  <Camera className="w-5 h-5 text-white" />
                </div>
                <h4 className="text-sm sm:text-base font-black text-white leading-snug">
                  🎥 Screen Recording Detected — Daily Support Quota
                </h4>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  You have <strong className="text-amber-300 tabular-nums">{drmShield.formattedRemaining}</strong> (out of 6:00 minutes/day) of screen recording allowed today so you can record and report any app issue to support. Once your 6-minute daily limit ends, video &amp; audio will be blacked out.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      drmShield.confirmStartRecordingTimer();
                      videoRef.current?.play().catch(() => {});
                    }}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black shadow-[0_0_18px_rgba(229,9,20,0.5)] cursor-pointer"
                  >
                    ▶ Continue &amp; Start 6-Min Recording Timer
                  </button>
                  <button
                    type="button"
                    onClick={() => drmShield.dismissPrompt()}
                    className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-bold border border-white/15 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* DRM Screen-Recording Limit Reached / iOS Focus Blackout — 100% Pitch Black #000000 Shield */}
          {(drmShield.isQuotaExhausted || drmShield.isBlackoutActive || isIosFocusBlackout) && (
            <div className="absolute inset-0 z-[85] bg-[#000000] flex flex-col items-center justify-center p-6 text-center gap-3 select-none">
              <div className="w-12 h-12 rounded-2xl bg-[#e50914]/20 border border-[#e50914]/50 flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#ff1e56]" />
              </div>
              <p className="text-sm sm:text-base font-black text-white max-w-md">
                {drmShield.isIosCapturedBlackout
                  ? 'Protected Playback Paused'
                  : isIosFocusBlackout
                  ? 'Playback Paused for Protection'
                  : '🛡️ Daily Screen Recording Limit Reached (6 Min / Day)'}
              </p>
              <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">
                {drmShield.isIosCapturedBlackout
                  ? 'Stop screen recording or capture to continue watching.'
                  : isIosFocusBlackout
                  ? 'Tap Play below to resume your episode.'
                  : 'Your 5–7 minute daily screen-recording allowance for reporting issues has been used for today. Please stop your screen recorder to resume watching.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (isIosFocusBlackout) {
                    setIsIosFocusBlackout(false);
                    try {
                      if (videoRef.current) {
                        videoRef.current.muted = shouldMuteVideoForExternalAudio || userMasterMuted;
                        videoRef.current.play().catch(() => {});
                      }
                      if (audioRef.current && isExternalAudioActive) {
                        audioRef.current.muted = userMasterMuted;
                        audioRef.current.play().catch(() => {});
                      }
                    } catch {}
                  } else {
                    drmShield.dismissBlackout();
                  }
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{isIosFocusBlackout ? 'Tap to Resume' : 'Check Status / Resume'}</span>
              </button>
            </div>
          )}

          {isAgeRestrictedBlocked ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#16060b] via-[#0b070f] to-black">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#e50914]/20 border border-[#e50914]/60 flex items-center justify-center text-2xl mb-2.5 shadow-[0_0_25px_rgba(229,9,20,0.45)]">
                🔞
              </div>
              <h3 className="text-sm sm:text-lg font-black text-white">🔞 Age Restricted (18+ Only)</h3>
              <p className="text-[11px] sm:text-xs text-zinc-300 max-w-sm mt-1 leading-relaxed">
                This 18+ rated title is automatically locked because your profile is registered as under 18.
              </p>
            </div>
          ) : isOffline && !(effectiveVideoSrc || '').startsWith('blob:') ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[60] flex flex-col items-center justify-center p-5 text-center bg-[#07080f]/95 gap-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#e50914]/15 border border-red-400/35 flex items-center justify-center text-[#ff4d6d]">
                <WifiOff className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h4 className="text-base font-black text-white">You are Offline</h4>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Connect to the internet to stream this episode, or open your saved episodes in the Offline Vault.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleReloadStream()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                {onOpenOfflineVault && (
                  <button
                    type="button"
                    onClick={() => onOpenOfflineVault()}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Open Offline Vault</span>
                  </button>
                )}
              </div>
            </div>
          ) : !isStreamUnlocked || !resolvedPlayerSource ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center overflow-hidden">
              <img
                src={activeCustomThumbnail || drama.backdrop || drama.poster}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover filter blur-md brightness-[0.28] scale-105 pointer-events-none"
              />
              <div className="relative z-10 max-w-lg space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Anti-Bot Privacy Shield Active</span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-300 font-semibold">
                  Stream link stays shielded from automated crawlers until unlocked by viewer action.
                </p>
                <button
                  onClick={handleUnlockPrivacyGate}
                  className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#b20710] hover:from-[#f6121d] hover:to-[#e50914] text-white text-xs sm:text-sm font-black shadow-[0_0_30px_rgba(229,9,20,0.55)] hover:scale-105 active:scale-95 transition-all cursor-pointer border border-red-400/40"
                >
                  🛡️ Click to Unlock &amp; Start Secure 1080p Stream (Anti-Bot Protected)
                </button>
              </div>
            </div>
          ) : resolvedPlayerSource.type === 'video' && !isIframeFallbackActive ? (
            <div
              className="relative w-full h-full bg-black flex items-center justify-center transition-transform duration-100"
              style={pinchZoom > 1.01 ? { transform: `scale(${pinchZoom})` } : undefined}
            >
              {/* Clean 1-Tap Play/Pause Surface + Double-Tap Left/Right Seek + Full-Stage Hold-for-2x & Edge-Swipe Gestures */}
              {!isTouchLocked && !isMiniPlayer && (() => {
                const startHold2x = (e: React.PointerEvent<HTMLDivElement>, zone: 'left' | 'right' | 'center') => {
                  const stageRect = playerContainerRef.current?.getBoundingClientRect();
                  const relX = stageRect && stageRect.width > 0 ? (e.clientX - stageRect.left) / stageRect.width : 0.5;
                  const exactZone: 'left' | 'right' | 'center' =
                    zone === 'left' && relX <= 0.25
                      ? 'left'
                      : zone === 'right' && relX >= 0.75
                      ? 'right'
                      : 'center';
                  edgeSwipeStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    zone: exactZone,
                    height: stageRect?.height || 240,
                    initialBrightness: stageBrightness,
                    initialVolume: userMasterVolume,
                    active: false,
                  };
                  if (hold2xTimerRef.current) window.clearTimeout(hold2xTimerRef.current);
                  hold2xActivatedRef.current = false;
                  hold2xTimerRef.current = window.setTimeout(() => {
                    if (edgeSwipeStartRef.current?.active) return;
                    const vid = videoRef.current;
                    if (!vid || vid.paused) return;
                    hold2xPrevSpeedRef.current = playbackSpeed;
                    hold2xActivatedRef.current = true;
                    vid.playbackRate = 2;
                    if (audioRef.current) audioRef.current.playbackRate = 2;
                    setIsHolding2x(true);
                  }, 350);
                };
                const moveEdgeSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
                  const st = edgeSwipeStartRef.current;
                  if (!st || st.zone === 'center') return;
                  const dy = st.y - e.clientY;
                  const dx = Math.abs(e.clientX - st.x);
                  if (!st.active && (Math.abs(dy) <= 12 || Math.abs(dy) < dx)) return;
                  if (!st.active) {
                    st.active = true;
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    if (hold2xTimerRef.current) {
                      window.clearTimeout(hold2xTimerRef.current);
                      hold2xTimerRef.current = null;
                    }
                  }
                  const ratioDelta = dy / Math.max(120, st.height * 0.72);
                  if (st.zone === 'left') {
                    const nextB = Math.min(1.25, Math.max(0.5, st.initialBrightness + ratioDelta * 0.75));
                    setStageBrightness(nextB);
                    const pct = Math.round(((nextB - 0.5) / 0.75) * 100);
                    setEdgeSwipeHud({ type: 'brightness', valuePct: pct });
                  } else {
                    const nextV = Math.min(1, Math.max(0, st.initialVolume + ratioDelta));
                    handleVolumeSliderChange(nextV);
                    setEdgeSwipeHud({ type: 'volume', valuePct: Math.round(nextV * 100) });
                  }
                  if (edgeSwipeHudTimerRef.current) window.clearTimeout(edgeSwipeHudTimerRef.current);
                  edgeSwipeHudTimerRef.current = window.setTimeout(() => {
                    setEdgeSwipeHud(null);
                  }, 1000);
                };
                const endHold2x = (resetActivatedFlag: boolean) => {
                  if (hold2xTimerRef.current) {
                    window.clearTimeout(hold2xTimerRef.current);
                    hold2xTimerRef.current = null;
                  }
                  if (hold2xActivatedRef.current) {
                    const restoreRate = hold2xPrevSpeedRef.current || 1;
                    if (videoRef.current) videoRef.current.playbackRate = restoreRate;
                    if (audioRef.current) audioRef.current.playbackRate = restoreRate;
                    setIsHolding2x(false);
                    if (resetActivatedFlag) hold2xActivatedRef.current = false;
                  }
                  if (resetActivatedFlag && edgeSwipeStartRef.current) {
                    edgeSwipeStartRef.current = null;
                  }
                };
                return (
                <>
                  <div
                    onPointerDown={(e) => startHold2x(e, 'left')}
                    onPointerMove={moveEdgeSwipe}
                    onPointerUp={() => endHold2x(false)}
                    onPointerLeave={() => endHold2x(true)}
                    onPointerCancel={() => endHold2x(true)}
                    onClick={() => {
                      if (edgeSwipeStartRef.current?.active) {
                        edgeSwipeStartRef.current = null;
                        return;
                      }
                      edgeSwipeStartRef.current = null;
                      if (hold2xActivatedRef.current) {
                        hold2xActivatedRef.current = false;
                        return;
                      }
                      const now = Date.now();
                      if (now - lastTapLeftRef.current <= 300) {
                        if (stageSingleTapTimerRef.current) {
                          window.clearTimeout(stageSingleTapTimerRef.current);
                          stageSingleTapTimerRef.current = null;
                        }
                        handleSeek(-10, '-10s');
                        {
                          const prevAcc = doubleTapAccumRef.current;
                          const total = prevAcc.side === 'left' && now - prevAcc.lastTs < 950 ? prevAcc.totalSec + 10 : 10;
                          doubleTapAccumRef.current = { side: 'left', totalSec: total, lastTs: now };
                          setDoubleTapRipple({ side: 'left', totalSec: total });
                          if (doubleTapRippleTimerRef.current) window.clearTimeout(doubleTapRippleTimerRef.current);
                          doubleTapRippleTimerRef.current = window.setTimeout(() => setDoubleTapRipple(null), 700);
                        }
                        lastTapLeftRef.current = 0;
                        bumpPlayerControlsActivity();
                      } else {
                        lastTapLeftRef.current = now;
                        if (stageSingleTapTimerRef.current) window.clearTimeout(stageSingleTapTimerRef.current);
                        stageSingleTapTimerRef.current = window.setTimeout(() => {
                          handleTogglePlayPause();
                        }, 220);
                      }
                    }}
                    className="absolute top-0 bottom-0 left-0 w-[35%] z-20 cursor-pointer touch-none"
                    aria-label="Tap to play or pause, double tap left to rewind 10 seconds, swipe left edge for brightness"
                  />
                  <div
                    onPointerDown={(e) => startHold2x(e, 'center')}
                    onPointerUp={() => endHold2x(false)}
                    onPointerLeave={() => endHold2x(true)}
                    onPointerCancel={() => endHold2x(true)}
                    onClick={() => {
                      edgeSwipeStartRef.current = null;
                      if (hold2xActivatedRef.current) {
                        hold2xActivatedRef.current = false;
                        return;
                      }
                      handleTogglePlayPause();
                    }}
                    className="absolute top-0 bottom-0 left-[35%] right-[35%] z-20 cursor-pointer"
                    aria-label="Tap center to play or pause video, hold for 2x speed"
                  />
                  <div
                    onPointerDown={(e) => startHold2x(e, 'right')}
                    onPointerMove={moveEdgeSwipe}
                    onPointerUp={() => endHold2x(false)}
                    onPointerLeave={() => endHold2x(true)}
                    onPointerCancel={() => endHold2x(true)}
                    onClick={() => {
                      if (edgeSwipeStartRef.current?.active) {
                        edgeSwipeStartRef.current = null;
                        return;
                      }
                      edgeSwipeStartRef.current = null;
                      if (hold2xActivatedRef.current) {
                        hold2xActivatedRef.current = false;
                        return;
                      }
                      const now = Date.now();
                      if (now - lastTapRightRef.current <= 300) {
                        if (stageSingleTapTimerRef.current) {
                          window.clearTimeout(stageSingleTapTimerRef.current);
                          stageSingleTapTimerRef.current = null;
                        }
                        handleSeek(10, '+10s');
                        {
                          const prevAcc = doubleTapAccumRef.current;
                          const total = prevAcc.side === 'right' && now - prevAcc.lastTs < 950 ? prevAcc.totalSec + 10 : 10;
                          doubleTapAccumRef.current = { side: 'right', totalSec: total, lastTs: now };
                          setDoubleTapRipple({ side: 'right', totalSec: total });
                          if (doubleTapRippleTimerRef.current) window.clearTimeout(doubleTapRippleTimerRef.current);
                          doubleTapRippleTimerRef.current = window.setTimeout(() => setDoubleTapRipple(null), 700);
                        }
                        lastTapRightRef.current = 0;
                        bumpPlayerControlsActivity();
                      } else {
                        lastTapRightRef.current = now;
                        if (stageSingleTapTimerRef.current) window.clearTimeout(stageSingleTapTimerRef.current);
                        stageSingleTapTimerRef.current = window.setTimeout(() => {
                          handleTogglePlayPause();
                        }, 220);
                      }
                    }}
                    className="absolute top-0 bottom-0 right-0 w-[35%] z-20 cursor-pointer touch-none"
                    aria-label="Tap to play or pause, double tap right to forward 10 seconds, swipe right edge for volume"
                  />
                </>
                );
              })()}

              {/* Full-Bleed Episode/Series Thumbnail Backdrop (ONLY before first playback starts — NEVER flashes mid-episode!) */}
              <div
                aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `url("${activeCustomThumbnail || drama.backdrop || drama.poster || ''}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    zIndex: 5,
                    opacity:
                      hasPlaybackStarted || hasPlaybackStartedRef.current
                        ? 0
                        : !isVideoFrameReady || isVideoLoading
                        ? 1
                        : 0,
                    transition: 'opacity 0.35s ease',
                    pointerEvents: 'none',
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/30" />
                </div>

              <video
                ref={videoRef}
                key={`${effectiveVideoSrc || asyncResolveKey || resolvedPlayerSource.src}-${streamReloadNonce}`}
                src={isHlsVideoSrc || (isOffline && !(effectiveVideoSrc || '').startsWith('blob:')) ? undefined : effectiveVideoSrc || undefined}
                crossOrigin={
                  (effectiveVideoSrc || '').startsWith('blob:')
                    ? undefined
                    : (!isExternalAudioActive || isVoiceOnlyAdMode) &&
                      (!(
                        resolvedPlayerSource?.asyncProvider?.provider === 'telegram' ||
                        /\/api\/okru-proxy\?(?:.*&)?(?:vcode|tg_file_id)=/i.test(effectiveVideoSrc || '')
                      ) ||
                        isVoiceOnlyAdMode) &&
                      audibleCorsSupported
                    ? 'anonymous'
                    : undefined
                }
                poster={activeCustomThumbnail || drama.backdrop || drama.poster || ''}
                controls={false}
                controlsList="nodownload noplaybackrate noremoteplayback"
                disablePictureInPicture
                disableRemotePlayback
                x-webkit-airplay="deny"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                preload={
                  (effectiveVideoSrc || '').startsWith('blob:') ||
                  Boolean(offlinePlayableUrls && activeOfflineKey && offlinePlayableUrls.key === activeOfflineKey)
                    ? 'auto'
                    : selectedQuality.includes('360') || selectedQuality.includes('480')
                    ? 'metadata'
                    : 'auto'
                }
                autoPlay={!isCinematicIntroPlaying}
                playsInline
                {...({ 'webkit-playsinline': 'true' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
                muted={shouldMuteVideoForExternalAudio || userMasterMuted}
                onLoadStart={() => {
                  setIsVideoFrameReady(false);
                  setVideoPlaybackError(null);
                  setIsVideoLoading(true);
                  setLoadPercent(1);
                  if (audioRef.current && !audioRef.current.paused) {
                    audioRef.current.pause();
                  }
                }}
                onProgress={(e) => {
                  const vid = e.currentTarget;
                  if (Number.isFinite(vid.duration) && vid.duration > 0 && vid.buffered.length > 0) {
                    try {
                      const pct = Math.min(
                        96,
                        Math.round((vid.buffered.end(vid.buffered.length - 1) / vid.duration) * 100)
                      );
                      setLoadPercent((p) => Math.max(p, pct));
                    } catch {}
                  }
                }}
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  vid.playbackRate = effectivePlaybackRate;
                  setLoadPercent(100);
                  setIsVideoLoading(false);
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  if (Number.isFinite(vid.duration) && vid.duration > 0) {
                    setVideoDuration(vid.duration);
                  }
                  voiceEngineRef.current?.attachVideo(vid);
                  enforceExternalAudioRouting(vid);
                  if (!shouldMuteVideoForExternalAudio && !isVoiceOnlyAdMode && !isSubtitleAudioOn) {
                    applyStudioEqGraph(vid);
                  }
                  const trimStart = activeEditProfile?.trimStartSec || 0;
                  const pending = pendingRestoreTimeRef.current;
                  if (isCinematicIntroPlayingRef.current) {
                    if (!vid.paused) vid.pause();
                    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                    if (!pending && vid.currentTime > 0.05) {
                      try {
                        vid.currentTime = 0;
                      } catch {}
                    }
                  } else if (pending) {
                    try {
                      vid.currentTime = Math.max(trimStart, pending.time);
                    } catch {
                      // Ignore
                    }
                    if (pending.shouldPlay) {
                      vid.play().catch(() => {});
                    }
                    pendingRestoreTimeRef.current = null;
                  } else if (trimStart > 0 && vid.currentTime < trimStart) {
                    try {
                      vid.currentTime = trimStart;
                    } catch {}
                  }
                  syncAudioToVideo(false, true);
                  syncSubtitleAndVoiceOnTime(vid.currentTime, true, vid.paused);
                }}
                onLoadedData={(e) => {
                  const vid = e.currentTarget;
                  enforceExternalAudioRouting(vid);
                  clearMidBufferTimer();
                  setLoadPercent(100);
                  setIsVideoLoading(false);
                  isMidStreamBufferingRef.current = false;
                  setIsMidStreamBuffering(false);
                  setIsVideoFrameReady(true);
                }}
                onError={(e) => {
                  const mediaErrorCode = e.currentTarget?.error?.code;

                  // Auto-fallback from OK.ru progressive MP4 to proxied HLS manifest if available
                  if (
                    asyncResolvedStream.key === asyncResolveKey &&
                    asyncResolvedStream.status === 'ready' &&
                    asyncResolvedStream.hlsUrl &&
                    asyncResolvedStream.src !== asyncResolvedStream.hlsUrl
                  ) {
                    const curTime = videoRef.current?.currentTime || 0;
                    pendingRestoreTimeRef.current = { time: curTime, shouldPlay: true };
                    setIsVideoFrameReady(false);
                    setVideoPlaybackError(null);
                    setIsVideoLoading(true);
                    setAsyncResolvedStream((prev) => ({
                      ...prev,
                      src: prev.hlsUrl || prev.src,
                    }));
                    return;
                  }

                  // One-shot fresh-token recovery for OK.ru / VK expired stream tokens
                  if (attemptFreshOkVkRecovery()) {
                    return;
                  }

                  // Silent auto-switch to next backup mirror before ever falling back to embed
                  const mirrorsLen = currentSourceMeta?.mirrors?.length || 1;
                  if (mirrorsLen > 1 && autoSwitchAttemptRef.current < mirrorsLen - 1) {
                    autoSwitchAttemptRef.current += 1;
                    setIsVideoLoading(true);
                    window.setTimeout(() => handleSwitchBackupServer(), 80);
                    return;
                  }

                  setIsVideoLoading(false);
                  setIsMidStreamBuffering(false);
                  const tgMetaFallback =
                    resolvedPlayerSource?.asyncProvider?.provider === 'telegram'
                      ? getTelegramVaultMeta(resolvedPlayerSource.asyncProvider.rawUrl)
                      : null;
                  if (tgMetaFallback?.embedFallbackUrl) {
                    setAsyncResolvedStream({
                      key: asyncResolveKey,
                      status: 'iframe',
                      src: tgMetaFallback.embedFallbackUrl,
                      provider: 'telegram',
                    });
                    return;
                  }
                  {
                    const errProv = resolvedPlayerSource?.asyncProvider?.provider;
                    if (
                      resolvedPlayerSource?.asyncProvider &&
                      errProv !== 'telegram' &&
                      errProv !== 'okru' &&
                      errProv !== 'vk' &&
                      resolvedPlayerSource.src
                    ) {
                      setAsyncResolvedStream({
                        key: asyncResolveKey,
                        status: 'iframe',
                        src: resolvedPlayerSource.src,
                        provider: errProv,
                      });
                      return;
                    }
                  }

                  const isCodecOrFormatUnsupported =
                    mediaErrorCode === 3 ||
                    mediaErrorCode === 4 ||
                    /\.mkv(\?|#|$)/i.test(effectiveVideoSrc || '');
                  if (!isCodecOrFormatUnsupported && autoSwitchAttemptRef.current < 1) {
                    autoSwitchAttemptRef.current += 1;
                    window.setTimeout(() => handleSwitchBackupServer(), 80);
                    return;
                  }
                  setIsVideoPlaying(false);
                  setVideoPlaybackError(
                    isCodecOrFormatUnsupported
                      ? 'This video format is not supported.'
                      : 'Connection interrupted. Please retry.'
                  );
                }}
                onCanPlay={(e) => {
                  const vid = e.currentTarget;
                  setLoadPercent(100);
                  setVideoPlaybackError(null);
                  setIsVideoLoading(false);
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  setIsVideoFrameReady(true);
                  enforceExternalAudioRouting(vid);
                  if (!shouldMuteVideoForExternalAudio && !isVoiceOnlyAdMode && !isSubtitleAudioOn) {
                    applyStudioEqGraph(vid);
                  }
                  if (isCinematicIntroPlayingRef.current) {
                    if (!vid.paused) vid.pause();
                  } else if (vid.paused && (!hasPlaybackStartedRef.current || bufferingPausedRef.current)) {
                    bufferingPausedRef.current = false;
                    bufferingPausedStartedAtRef.current = 0;
                    vid.play().catch(() => {
                      vid.muted = true;
                      vid.play().catch(() => {});
                    });
                  }
                  syncAudioToVideo();
                }}
                onCanPlayThrough={() => {
                  setLoadPercent(100);
                  setIsVideoLoading(false);
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  setIsVideoFrameReady(true);
                }}
                onPlay={() => {
                  const vid = videoRef.current;
                  if (isCinematicIntroPlayingRef.current) {
                    if (vid && !vid.paused) vid.pause();
                    return;
                  }
                  setIsXrayDismissed(false);
                  bufferingPausedRef.current = false;
                  bufferingPausedStartedAtRef.current = 0;
                  lastPlaybackTickMsRef.current = Date.now();
                  bumpPlayerControlsActivity();
                  enforceExternalAudioRouting(vid);
                  voiceEngineRef.current?.attachVideo(vid);
                  syncAudioToVideo(false);
                  if (vid) {
                    if (vid.readyState >= 2) setIsVideoFrameReady(true);
                    const { matchedCue } = getSubtitleIndicesAtTime(vid.currentTime);
                    activeCueRef.current = matchedCue;
                    setActiveCue(matchedCue);
                    const secCue = getSecondarySubtitleCueAtTime(vid.currentTime);
                    activeSecondaryCueRef.current = secCue;
                    setActiveSecondaryCue(secCue);
                    const vIdx = getVoiceIndicesAtTime(vid.currentTime);
                    voiceEngineRef.current?.syncResume(vIdx.matchedIdx, vIdx.upcomingIdx);
                  }
                }}
                onPlaying={() => {
                  const vid = videoRef.current;
                  if (isCinematicIntroPlayingRef.current) {
                    if (vid && !vid.paused) vid.pause();
                    return;
                  }
                  setIsXrayDismissed(false);
                  hasPlaybackStartedRef.current = true;
                  bufferingPausedRef.current = false;
                  bufferingPausedStartedAtRef.current = 0;
                  cushionPausedRef.current = false;
                  cushionStartedAtRef.current = 0;
                  isMidStreamBufferingRef.current = false;
                  if (vid) {
                    lastVideoTimeRef.current = { time: vid.currentTime, ts: Date.now() };
                  }
                  setHasPlaybackStarted(true);
                  setIsVideoPlaying(true);
                  setLoadPercent(100);
                  setIsVideoLoading(false);
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  setIsVideoFrameReady(true);
                  lastPlaybackTickMsRef.current = Date.now();
                  enforceExternalAudioRouting(vid);
                  voiceEngineRef.current?.attachVideo(vid);
                  if (vid && vid.readyState >= 3) {
                    syncAudioToVideo(true, true);
                  } else {
                    syncAudioToVideo(true);
                  }
                  if (vid) {
                    const { matchedCue } = getSubtitleIndicesAtTime(vid.currentTime);
                    activeCueRef.current = matchedCue;
                    setActiveCue(matchedCue);
                    const secCue = getSecondarySubtitleCueAtTime(vid.currentTime);
                    activeSecondaryCueRef.current = secCue;
                    setActiveSecondaryCue(secCue);
                    const vIdx = getVoiceIndicesAtTime(vid.currentTime);
                    voiceEngineRef.current?.syncResume(vIdx.matchedIdx, vIdx.upcomingIdx);
                  }
                }}
                onPause={() => {
                  setIsVideoPlaying(false);
                  if (!cushionPausedRef.current) {
                    clearMidBufferTimer();
                  }
                  if (!bufferingPausedRef.current && !cushionPausedRef.current) {
                    isMidStreamBufferingRef.current = false;
                    setIsMidStreamBuffering(false);
                  }
                  lastPlaybackTickMsRef.current = null;
                  voiceEngineRef.current?.onPausedOrEnded();
                  if (!bufferingPausedRef.current && audioRef.current && !audioRef.current.paused) {
                    audioRef.current.pause();
                  }
                  flushCloudResumeEntry(videoRef.current, true);
                }}
                onWaiting={() => {
                  if (!isCinematicIntroPlayingRef.current) {
                    const v = videoRef.current;
                    if (!hasPlaybackStartedRef.current) {
                      setIsVideoFrameReady(false);
                    }
                    if (v && v.readyState < 3 && !v.paused) {
                      clearMidBufferTimer();
                      isMidStreamBufferingRef.current = true;
                      audioRef.current?.pause();
                      voiceEngineRef.current?.onPausedOrEnded();
                      midBufferTimerRef.current = window.setTimeout(() => {
                        const vidNow = videoRef.current;
                        if (
                          vidNow &&
                          hasPlaybackStartedRef.current &&
                          !userPausedRef.current &&
                          !vidNow.ended &&
                          !vidNow.seeking &&
                          vidNow.readyState < 3 &&
                          !vidNow.paused
                        ) {
                          setLoadPercent((p) => (p >= 98 || p <= 1 ? 18 : p));
                          setIsMidStreamBuffering(true);
                        }
                      }, 800);
                      if (
                        resolvedPlayerSource?.asyncProvider?.provider === 'okru' ||
                        resolvedPlayerSource?.asyncProvider?.provider === 'vk'
                      ) {
                        midStreamStallRecoveryTimerRef.current = window.setTimeout(() => {
                          const vidNow = videoRef.current;
                          if (
                            vidNow &&
                            vidNow.readyState < 3 &&
                            !vidNow.paused &&
                            !vidNow.ended
                          ) {
                            attemptFreshOkVkRecovery();
                          }
                        }, 16000);
                      }
                    }
                  }
                  lastPlaybackTickMsRef.current = null;
                }}
                onStalled={() => {
                  if (!isCinematicIntroPlayingRef.current) {
                    const v = videoRef.current;
                    if (v && v.readyState < 3 && !v.paused) {
                      clearMidBufferTimer();
                      isMidStreamBufferingRef.current = true;
                      audioRef.current?.pause();
                      voiceEngineRef.current?.onPausedOrEnded();
                      midBufferTimerRef.current = window.setTimeout(() => {
                        const vidNow = videoRef.current;
                        if (
                          vidNow &&
                          hasPlaybackStartedRef.current &&
                          !userPausedRef.current &&
                          !vidNow.ended &&
                          !vidNow.seeking &&
                          vidNow.readyState < 3 &&
                          !vidNow.paused
                        ) {
                          setLoadPercent((p) => (p >= 98 || p <= 1 ? 18 : p));
                          setIsMidStreamBuffering(true);
                        }
                      }, 800);
                      if (
                        resolvedPlayerSource?.asyncProvider?.provider === 'okru' ||
                        resolvedPlayerSource?.asyncProvider?.provider === 'vk'
                      ) {
                        midStreamStallRecoveryTimerRef.current = window.setTimeout(() => {
                          const vidNow = videoRef.current;
                          if (
                            vidNow &&
                            vidNow.readyState < 3 &&
                            !vidNow.paused &&
                            !vidNow.ended
                          ) {
                            attemptFreshOkVkRecovery();
                          }
                        }, 16000);
                      }
                    }
                  }
                  lastPlaybackTickMsRef.current = null;
                }}
                onSeeking={() => {
                  cushionPausedRef.current = false;
                  cushionStartedAtRef.current = 0;
                  if (!hasPlaybackStartedRef.current) {
                    setIsVideoFrameReady(false);
                  }
                  voiceEngineRef.current?.onSeekingStop();
                  if (audioRef.current && !audioRef.current.paused) {
                    audioRef.current.pause();
                  }
                  const vid = videoRef.current;
                  if (vid) {
                    lastTimeCommitMsRef.current = Date.now();
                    setCurrentVideoTime(vid.currentTime || 0);
                    const { matchedCue } = getSubtitleIndicesAtTime(vid.currentTime);
                    activeCueRef.current = matchedCue;
                    setActiveCue(matchedCue);
                    const secCue = getSecondarySubtitleCueAtTime(vid.currentTime);
                    activeSecondaryCueRef.current = secCue;
                    setActiveSecondaryCue(secCue);
                  }
                  syncAudioToVideo(false, true);
                }}
                onSeeked={() => {
                  const vid = videoRef.current;
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  setIsVideoLoading(false);
                  setLoadPercent(100);
                  if (seekWatchdogTimerRef.current) {
                    window.clearTimeout(seekWatchdogTimerRef.current);
                    seekWatchdogTimerRef.current = null;
                  }
                  if (vid) {
                    if (vid.readyState >= 2) {
                      setIsVideoFrameReady(true);
                    }
                    vid.playbackRate = effectivePlaybackRate;
                    lastTimeCommitMsRef.current = Date.now();
                    setCurrentVideoTime(vid.currentTime || 0);
                    const aud = audioRef.current;
                    if (aud && isExternalAudioActive) {
                      try {
                        if (Math.abs((aud.currentTime || 0) - (vid.currentTime || 0)) > 0.25) {
                          aud.currentTime = vid.currentTime || 0;
                        }
                      } catch {}
                    }
                    if (!userPausedRef.current && !isCinematicIntroPlayingRef.current) {
                      if (vid.paused) {
                        vid.play().catch(() => {});
                      }
                      if (aud && isExternalAudioActive && aud.paused) {
                        aud.play().catch(() => {});
                      }
                      // 600ms anti-freeze watchdog after seek
                      const seekTargetTime = vid.currentTime || 0;
                      seekWatchdogTimerRef.current = window.setTimeout(() => {
                        const vNow = videoRef.current;
                        const aNow = audioRef.current;
                        if (
                          vNow &&
                          !userPausedRef.current &&
                          !isCinematicIntroPlayingRef.current &&
                          !vNow.ended &&
                          Math.abs((vNow.currentTime || 0) - seekTargetTime) < 0.08
                        ) {
                          if (aNow && isExternalAudioActive) {
                            try {
                              aNow.currentTime = vNow.currentTime || 0;
                              aNow.play().catch(() => {});
                            } catch {}
                          }
                          vNow.play().catch(() => {});
                        }
                      }, 600);
                    }
                  }
                  syncAudioToVideo(!vid?.paused, true);
                  if (vid) {
                    syncSubtitleAndVoiceOnTime(vid.currentTime, true, vid.paused);
                  }
                }}
                onRateChange={(e) => {
                  const rate = e.currentTarget.playbackRate;
                  voiceEngineRef.current?.setPlaybackRate(rate);
                  if (audioRef.current) {
                    audioRef.current.playbackRate = rate;
                  }
                }}
                onVolumeChange={(e) => {
                  const vid = e.currentTarget;
                  if (shouldMuteVideoForExternalAudio) {
                    silenceVideoForFdTrack(vid);
                    if (videoAudioNodeRef.current && videoAudioNodeRef.current.el === vid) {
                      videoAudioNodeRef.current.gain.gain.value = 0.0001;
                    }
                    if (studioAudioGraphRef.current && studioAudioGraphRef.current.el === vid) {
                      studioAudioGraphRef.current.gain.gain.value = 0.0001;
                    }
                    return;
                  }
                  if (vid.dataset.afpInternalDuck === '1' || isSubtitleAudioOn || isVoiceOnlyAdMode) {
                    return;
                  }
                  if (audioRef.current) {
                    audioRef.current.volume = userMasterMuted ? 0 : userMasterVolume;
                    audioRef.current.muted = userMasterMuted;
                  }
                }}
                onEnded={() => {
                  setIsVideoPlaying(false);
                  clearMidBufferTimer();
                  setIsMidStreamBuffering(false);
                  lastPlaybackTickMsRef.current = null;
                  voiceEngineRef.current?.onPausedOrEnded();
                  recordEpisodeCompleted();
                  if (sleepTimerMode === 'end_of_ep') {
                    setSleepTimerMode('off');
                    setSleepTimerPausedNotice(true);
                    showHudFeedback('🌙 Sleep Timer Paused Playback');
                    return;
                  }
                  if (
                    nextStreamItem &&
                    !isMovie &&
                    vipProfileDefaults?.autoPlayNext !== false &&
                    !autoNextCancelledForEpRef.current
                  ) {
                    setAutoNextCountdown(8);
                  }
                }}
                onTimeUpdate={(e) => {
                  const vid = e.currentTarget;
                  if (isCinematicIntroPlayingRef.current) {
                    if (!vid.paused) vid.pause();
                    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                    if (!pendingRestoreTimeRef.current && vid.currentTime > 0.05) {
                      try {
                        vid.currentTime = 0;
                      } catch {}
                    }
                    return;
                  }
                  if (activeMidRollAdRef.current) {
                    if (!vid.paused) vid.pause();
                    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                    return;
                  }
                  const nowTimeTick = Date.now();
                  const timeCommitInterval = isPlayerControlsActive ? 250 : 1000;
                  if (nowTimeTick - lastTimeCommitMsRef.current >= timeCommitInterval || vid.paused) {
                    lastTimeCommitMsRef.current = nowTimeTick;
                    setCurrentVideoTime(vid.currentTime || 0);
                    if (Number.isFinite(vid.duration) && vid.duration > 0) {
                      setVideoDuration(vid.duration);
                      if (vid.buffered && vid.buffered.length > 0) {
                        try {
                          setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
                        } catch {}
                      }
                    }
                  }
                  // Strictly 1 YouTube-Style Skippable Mid-Roll Video Ad Break per episode/movie at 35%
                  if (
                    adConfig?.enabled &&
                    adConfig?.showVideoAds !== false &&
                    !isExternalEmbedActive &&
                    isStreamUnlocked &&
                    !videoPlaybackError &&
                    !screenTimeStatus.isLimitReached &&
                    !vid.paused &&
                    !vid.ended &&
                    shownMidRollBreaksRef.current.size === 0 &&
                    Number.isFinite(vid.duration) &&
                    vid.duration >= 90
                  ) {
                    const breakThresholds = getMidRollAdBreakThresholds(vid.duration);
                    if (breakThresholds.length > 0) {
                      const progressRatio = vid.currentTime / vid.duration;
                      const triggerIdx =
                        progressRatio >= breakThresholds[0] && !shownMidRollBreaksRef.current.has(0) ? 0 : -1;
                      if (triggerIdx >= 0) {
                        shownMidRollBreaksRef.current.add(0);
                        const hasConfiguredVideoAd = Boolean(
                          splitVastTagUrls(adConfig?.vastTagUrl).length > 0 ||
                            (Array.isArray(adConfig?.videoAdUrls) &&
                              adConfig.videoAdUrls.some((u) => /^https?:\/\//i.test((u || '').trim())))
                        );
                        if (hasConfiguredVideoAd && !isResolvingMidRollRef.current) {
                          isResolvingMidRollRef.current = true;
                          const skipAfter = Math.max(
                            5,
                            Math.min(15, Math.round(Number(adConfig?.videoAdSkipAfterSec) || 5))
                          );
                          void resolveVideoMidRollCreative(adConfig, triggerIdx)
                            .then((creative) => {
                              if (!creative || !creative.videoUrl) return;
                              const activeVid = videoRef.current;
                              if (
                                !activeVid ||
                                activeVid.paused ||
                                activeVid.ended ||
                                !isStreamUnlocked ||
                                activeMidRollAdRef.current
                              ) {
                                return;
                              }
                              const pauseTimestamp = activeVid.currentTime;
                              try {
                                activeVid.pause();
                                if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                                voiceEngineRef.current?.onPausedOrEnded();
                              } catch {}
                              const adTotalSec = creative.durationSec || 15;
                              const nextBreak = {
                                breakIdx: 0,
                                totalBreaks: 1,
                                remainingSec: adTotalSec,
                                totalDurationSec: adTotalSec,
                                elapsedSec: 0,
                                skipAfterSec: skipAfter,
                                resumeTime: pauseTimestamp,
                                videoUrl: creative.videoUrl,
                                isHls: creative.isHls,
                                clickThroughUrl: creative.clickThroughUrl,
                                trackingEvents: creative.trackingEvents,
                              };
                              activeMidRollAdRef.current = nextBreak;
                              setActiveMidRollAd(nextBreak);
                            })
                            .finally(() => {
                              isResolvingMidRollRef.current = false;
                            });
                        }
                      }
                    }
                  }

                  // Mid-Scene Smart Dialogue-Gap Spoken Audio Brand Watermark ("Dubbed by ..." on Fan Dubbed, "AsiaFlix Prime" on other tracks)
                  const watermarkDur =
                    Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDuration;
                  const isPlayerAudiblyUnmuted =
                    !userMasterMuted &&
                    (isExternalAudioActive ? !Boolean(audioRef.current?.muted) : !vid.muted);
                  if (
                    adConfig?.audioWatermarkEnabled !== false &&
                    !vid.paused &&
                    !vid.ended &&
                    isPlayerAudiblyUnmuted &&
                    !audioWatermarkActiveRef.current &&
                    Number.isFinite(watermarkDur) &&
                    watermarkDur >= 180
                  ) {
                    const isFanDubTrack = activeAudio.includes('Fan');
                    const wmTriggers = isFanDubTrack
                      ? watermarkDur < 1500
                        ? [0.32, 0.72]
                        : [0.20, 0.52, 0.82]
                      : watermarkDur <= 3600
                      ? [0.31, 0.67]
                      : [0.24, 0.52, 0.78];
                    const wmVol = isFanDubTrack
                      ? Math.max(0.36, Math.min(0.65, Number(adConfig?.audioWatermarkVolume ?? 0.36) || 0.36))
                      : Math.min(0.45, Math.max(0.1, Number(adConfig?.audioWatermarkVolume ?? 0.22) || 0.22));
                    const checkSubGapNow = () => {
                      if (parsedSubCues.length === 0) return true;
                      if (activeCueRef.current) return false;
                      const nextCue = parsedSubCues.find((c) => c.start > vid.currentTime);
                      return !nextCue || nextCue.start - vid.currentTime >= 1.6;
                    };
                    for (let wmIdx = 0; wmIdx < wmTriggers.length; wmIdx++) {
                      const triggerTime = wmTriggers[wmIdx] * watermarkDur;
                      if (firedAudioWatermarkIdxRef.current.has(wmIdx)) continue;
                      const withinWindow = isFanDubTrack
                        ? vid.currentTime >= triggerTime - 10 &&
                          vid.currentTime <= triggerTime + 50 &&
                          (vid.currentTime >= triggerTime + 45 ||
                            (vid.currentTime >= triggerTime && checkSubGapNow()))
                        : vid.currentTime >= triggerTime && vid.currentTime <= triggerTime + 3;
                      if (withinWindow) {
                        firedAudioWatermarkIdxRef.current.add(wmIdx);
                        audioWatermarkActiveRef.current = true;
                        const audEl = audioRef.current;
                        const prevVidVol = vid.volume;
                        const prevAudVol = audEl ? audEl.volume : userMasterVolume;
                        const duckPlaybackForWatermark = () => {
                          try {
                            if (isExternalAudioActive && audEl && !audEl.muted) {
                              audEl.volume = Math.max(0, Math.min(1, prevAudVol * 0.75));
                            } else if (!vid.muted && !shouldMuteVideoForExternalAudio && !isSubtitleAudioOn) {
                              vid.volume = Math.max(0, Math.min(1, prevVidVol * 0.75));
                            }
                          } catch {}
                        };
                        const restorePlaybackAfterWatermark = () => {
                          audioWatermarkActiveRef.current = false;
                          try {
                            const restoreVol = userMasterMuted ? 0 : Math.min(1, Math.max(0, userMasterVolume));
                            if (isExternalAudioActive && audEl) {
                              audEl.volume = restoreVol;
                            } else if (!shouldMuteVideoForExternalAudio && !isSubtitleAudioOn) {
                              vid.volume = restoreVol;
                            }
                          } catch {}
                        };
                        const playWmClip = (clipUrl: string) => {
                          try {
                            duckPlaybackForWatermark();
                            const wmAudio = new Audio(clipUrl);
                            wmAudio.volume = wmVol;
                            wmAudio.onended = restorePlaybackAfterWatermark;
                            wmAudio.onerror = restorePlaybackAfterWatermark;
                            wmAudio.play().catch(() => {
                              restorePlaybackAfterWatermark();
                              speakAudioWatermarkFallback(wmVol, activeWatermarkPhrase);
                            });
                          } catch {
                            restorePlaybackAfterWatermark();
                            speakAudioWatermarkFallback(wmVol, activeWatermarkPhrase);
                          }
                        };
                        const cachedWmUrl = sessionWatermarkAudioCache.get(activeWatermarkPhrase);
                        if (cachedWmUrl) {
                          playWmClip(cachedWmUrl);
                        } else {
                          void prefetchSessionAudioWatermark(activeWatermarkPhrase).then((blobUrl) => {
                            if (blobUrl) {
                              playWmClip(blobUrl);
                            } else {
                              restorePlaybackAfterWatermark();
                              speakAudioWatermarkFallback(wmVol, activeWatermarkPhrase);
                            }
                          });
                        }
                        break;
                      }
                    }
                  }

                  if (vid.currentTime > 0 && !vid.paused && !vid.ended && vid.readyState >= 2) {
                    clearMidBufferTimer();
                    if (audioStallTimerRef.current) {
                      window.clearTimeout(audioStallTimerRef.current);
                      audioStallTimerRef.current = null;
                    }
                    setLoadPercent((prev) => (prev === 100 ? prev : 100));
                    setIsVideoFrameReady((prev) => (prev ? prev : true));
                    setIsVideoLoading((prev) => (prev ? false : prev));
                    setIsMidStreamBuffering((prev) => (prev ? false : prev));
                  }
                  if (vid.currentTime > 0.1 && !vid.paused) {
                    if (!hasPlaybackStartedRef.current) {
                      hasPlaybackStartedRef.current = true;
                      setHasPlaybackStarted((prev) => (prev ? prev : true));
                    }
                    setIsVideoPlaying((prev) => (prev ? prev : true));
                  }

                  // 1. Track latest time for screen off/on recovery + A-B Scene Looper
                  if (Number.isFinite(vid.currentTime) && vid.currentTime > 0) {
                    lastPlaybackTimeRef.current = vid.currentTime;
                  }
                  if (loopPointA !== null && loopPointB !== null && vid.currentTime >= loopPointB) {
                    vid.currentTime = loopPointA;
                    syncAudioToVideo(!vid.paused, true);
                  }

                  // 2. Active Subtitle Cue Matcher + Neural Subtitle/AI-Dub Voice Engine + Hard-Sub Detector
                  if (
                    (activeSubLang !== 'off' && parsedSubCues.length > 0) ||
                    (secondarySubLang !== 'off' && parsedSecondarySubCues.length > 0) ||
                    (isSubtitleAudioOn && activeVoiceCues.length > 0)
                  ) {
                    syncSubtitleAndVoiceOnTime(vid.currentTime, false, vid.paused);
                    if (!vid.paused && activeSubLang !== 'off') {
                      detectLowerRegionHardSubs(vid);
                    }
                  } else {
                    if (activeCueRef.current) {
                      activeCueRef.current = null;
                      setActiveCue(null);
                    }
                    if (activeSecondaryCueRef.current) {
                      activeSecondaryCueRef.current = null;
                      setActiveSecondaryCue(null);
                    }
                  }

                  // 3. Live Danmaku Matching
                  if (isDanmakuOn && danmakuCues.length > 0 && !vid.paused) {
                    const tNow = vid.currentTime;
                    const wallNow = Date.now();
                    danmakuCues.forEach((cue) => {
                      if (
                        Math.abs(tNow - cue.time) <= 1.2 &&
                        wallNow - (lastDanmakuIdShownRef.current[cue.id] || 0) > 12000
                      ) {
                        lastDanmakuIdShownRef.current[cue.id] = wallNow;
                        const floatId = `${cue.id}-${wallNow}`;
                        const topPct = 14 + (Math.abs(cue.time * 7) % 16);
                        setFloatingDanmaku((prev) => [...prev.slice(-6), { id: floatId, text: cue.text, topPct }]);
                        window.setTimeout(() => {
                          setFloatingDanmaku((prev) => prev.filter((x) => x.id !== floatId));
                        }, 6600);
                      }
                    });
                  }

                  // 4. Exact Timestamp Auto-Resume Save (every 3s when currentTime >= 2) + Cross-Device Cloud Sync (15s)
                  const nowWall = Date.now();
                  if (currentPlayingStream && vid.currentTime >= 2 && nowWall - lastSavedTsWallRef.current >= 3000) {
                    lastSavedTsWallRef.current = nowWall;
                    saveWatchTimestamp(drama.id, {
                      ep: currentPlayingStream.epNum,
                      track: activeAudio,
                      currentTime: vid.currentTime,
                      duration: Number.isFinite(vid.duration) ? vid.duration : 0,
                      updatedAt: nowWall,
                    });
                    flushCloudResumeEntry(vid, false);
                  }

                  // 5. VIP Watch Minutes, Live MB Data Usage & Auto-Skip Intro
                  if (!vid.paused) {
                    if (lastPlaybackTickMsRef.current !== null) {
                      const dt = (nowWall - lastPlaybackTickMsRef.current) / 1000;
                      if (dt > 0 && dt < 5) {
                        const mbPerSec =
                          selectedQuality.includes('360')
                            ? 1.8 / 60
                            : selectedQuality.includes('480')
                            ? 3.5 / 60
                            : selectedQuality.includes('720')
                            ? 8.5 / 60
                            : 16.5 / 60;
                        const deltaMb = dt * mbPerSec;
                        sessionDataMbRef.current += deltaMb;
                        if (nowWall - lastSessionDataMbCommitMsRef.current >= 5000) {
                          lastSessionDataMbCommitMsRef.current = nowWall;
                          setSessionDataMb(sessionDataMbRef.current);
                        }
                        networkUsageMbAccRef.current += deltaMb;
                        if (networkUsageMbAccRef.current >= 0.25) {
                          const flushMb = networkUsageMbAccRef.current;
                          networkUsageMbAccRef.current = 0;
                          trackStreamNetworkUsageMB(flushMb);
                        }
                        watchSecondsAccRef.current += dt;
                        if (watchSecondsAccRef.current >= 15) {
                          const flush = watchSecondsAccRef.current;
                          watchSecondsAccRef.current = 0;
                          recordWatchSeconds(flush);
                        }
                        activeWatchSecondsStreakRef.current += dt;
                        const streakKey = `${drama.id}::${activeStreamEp}`;
                        if (
                          activeWatchSecondsStreakRef.current >= 120 &&
                          watchStreakTriggeredSessionRef.current !== streakKey
                        ) {
                          watchStreakTriggeredSessionRef.current = streakKey;
                          recordWatchActivityGamification();
                        }
                        screenTimeAccRef.current += dt;
                        if (screenTimeAccRef.current >= 5) {
                          const flushScreen = screenTimeAccRef.current;
                          screenTimeAccRef.current = 0;
                          recordScreenTimeSeconds(vipProfileId, flushScreen);
                          const updatedLimit = getScreenTimeStatus(vipProfileId, vipDob);
                          setScreenTimeStatus(updatedLimit);
                          if (updatedLimit.isLimitReached) {
                            try {
                              vid.pause();
                              audioRef.current?.pause();
                            } catch {}
                          }
                        }
                      }
                    }
                    lastPlaybackTickMsRef.current = nowWall;

                    const epSkipKey = `${drama.id}-${activeStreamEp}-${activeAudio}`;
                    if (
                      isAutoSkipIntro &&
                      vid.currentTime >= 2 &&
                      vid.currentTime < 82 &&
                      Number.isFinite(vid.duration) &&
                      vid.duration > 100 &&
                      autoSkippedEpKeyRef.current !== epSkipKey
                    ) {
                      autoSkippedEpKeyRef.current = epSkipKey;
                      try {
                        vid.currentTime = 85;
                      } catch {}
                      syncAudioToVideo(true, true);
                      showHudFeedback('⚡ Auto-Skipped Intro (+85s)');
                    }
                  }

                  // 6. Lockstep External Audio Sync (throttled every 250ms for smooth 60fps) + Trim End Clamping
                  const trimEnd = activeEditProfile?.trimEndSec || 0;
                  if (trimEnd > 5 && vid.currentTime >= trimEnd && !vid.paused) {
                    vid.pause();
                    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                    if (nextStreamItem && !isMovie && vipProfileDefaults?.autoPlayNext !== false && autoNextCountdown === null) {
                      setAutoNextCountdown(5);
                    }
                  }

                  if (isExternalAudioActive && audioRef.current && nowWall - lastExternalAudioSyncMsRef.current >= 250) {
                    lastExternalAudioSyncMsRef.current = nowWall;
                    syncAudioToVideo(false, false);
                  }

                  // 7. Final 25-Second Auto-Next Episode Countdown Card (8s Circular Countdown)
                  if (
                    nextStreamItem &&
                    !isMovie &&
                    vipProfileDefaults?.autoPlayNext !== false &&
                    Number.isFinite(vid.duration) &&
                    vid.duration > 30 &&
                    vid.duration - vid.currentTime <= 25 &&
                    vid.duration - vid.currentTime > 0.4 &&
                    autoNextCountdown === null &&
                    !autoNextCancelledForEpRef.current
                  ) {
                    setAutoNextCountdown(8);
                  }
                }}
                {...({
                  referrerPolicy: 'origin',
                } as Record<string, string>)}
                style={{
                  filter: combinedVideoFilter,
                  transform: editTransformStyle.transform
                    ? `${editTransformStyle.transform} translateZ(0)`
                    : 'translateZ(0)',
                  backfaceVisibility: 'hidden',
                  willChange: 'transform',
                  clipPath: editTransformStyle.clipPath,
                  WebkitTouchCallout: 'none',
                  userSelect: 'none',
                }}
                className={`w-full h-full pointer-events-none select-none ${
                  isCinemaFocusMode && cinemaAspectFraming === '21:9' ? 'object-cover' : videoFitClass
                } bg-black transition-[filter] duration-300 transform-gpu`}
              />

              {/* Live Canvas Neighbor-Interpolation Watermark Delogo Overlay (Synced with Transform) */}
              {(activeEditProfile?.watermarkRemovalMasks?.length || 0) > 0 && (
                <canvas
                  ref={delogoCanvasRef}
                  width={320}
                  height={180}
                  style={{
                    transform: editTransformStyle.transform,
                    clipPath: editTransformStyle.clipPath,
                  }}
                  className="pointer-events-none absolute inset-0 w-full h-full z-[12]"
                />
              )}

              {/* AsiaFlix Edits Cinema Vignette Layer */}
              {(activeEditProfile?.vignette || 0) > 0 && (
                <div
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle, transparent 42%, rgba(0, 0, 0, ${Math.min(
                      0.92,
                      (activeEditProfile?.vignette || 0) * 0.88
                    ).toFixed(2)}) 100%)`,
                  }}
                  className="pointer-events-none absolute inset-0 z-[13]"
                />
              )}

              {/* AsiaFlix Edits Custom Text / Lyric Overlay Layers */}
              {(activeEditProfile?.textLayers?.length || 0) > 0 && (
                <div className="pointer-events-none absolute inset-0 z-[26] overflow-hidden">
                  {activeEditProfile?.textLayers?.map((layer) => (
                    <div
                      key={layer.id}
                      style={{
                        left: `${layer.xPct}%`,
                        top: `${layer.yPct}%`,
                        color: layer.color || '#ffffff',
                        transform: 'translate(-50%, -50%)',
                        textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                      }}
                      className={`absolute px-2 py-0.5 whitespace-nowrap select-none text-sm sm:text-base font-black ${
                        layer.fontStyle === 'serif'
                          ? 'font-serif'
                          : layer.fontStyle === 'neon'
                          ? 'tracking-wider drop-shadow-[0_0_12px_rgba(255,30,86,0.9)]'
                          : ''
                      } ${layer.motion === 'pulse' ? 'animate-pulse' : ''}`}
                    >
                      {layer.text}
                    </div>
                  ))}
                </div>
              )}

              {/* External Audio moved just below video/iframe branch so both native <video> and OK.ru/VK iframe fallback share it cleanly */}

              {/* Dual-Ring Crimson-Gold Cinema Loading Spinner */}
              {(isVideoLoading || isMidStreamBuffering) && !isCinematicIntroPlaying && !isOffline && (
                <div className="pointer-events-none absolute inset-0 z-[25] flex flex-col items-center justify-center gap-2.5 bg-black/35">
                  <div className="relative w-16 h-16 sm:w-[72px] sm:h-[72px] flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full border-[2.5px] border-white/10 border-t-[#ff1e56] border-r-[#e50914] animate-spin shadow-[0_0_18px_rgba(255,30,86,0.4)]" />
                    <div className="absolute inset-1.5 rounded-full border-2 border-white/5 border-b-amber-400 border-l-[#ff7a00] afp-cinema-ring-reverse" />
                    <img
                      src={transparentLogoUrl}
                      alt="AsiaFlix Prime"
                      className="w-7 h-7 sm:w-8 sm:h-8 object-contain pointer-events-none select-none opacity-95"
                    />
                  </div>
                  <span className="px-3 py-0.5 rounded-full bg-black/80 border border-white/15 text-[11px] font-black text-white tabular-nums tracking-wide shadow-lg">
                    Loading {Math.min(100, Math.max(1, loadPercent))}%
                  </span>
                </div>
              )}

              {/* Netflix-Style Stealth Forensic Watermark (disabled on iOS so zero user/email/ID overlays appear) */}
              {!isIosDevice && !effectiveCaptureBypass && isStreamUnlocked && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none select-none absolute z-[24] opacity-[0.018] mix-blend-soft-light text-[9px] font-mono tracking-[0.2em] text-white transition-all duration-1000 whitespace-nowrap ${
                    [
                      'top-6 left-6',
                      'top-6 right-6',
                      'bottom-14 left-6',
                      'bottom-14 right-6',
                      'top-1/2 left-8',
                      'top-1/3 right-8',
                    ][watermarkPosIdx % 6]
                  }`}
                >
                  {`AFP:${viewerWatermarkSessionId}:${(vipProfileId || 'dev').slice(-6)}`}
                </div>
              )}

              {/* Desktop PrintScreen Blur Shield, DevTools, VM/Emulator & Extension Protection Overlay */}
              {(isScreenCaptureBlurred || isDevToolsShieldOpen || isVirtualEnvBlocked || isExtensionShieldActive) && !effectiveCaptureBypass && (
                <div className={`absolute inset-0 z-[45] ${isVirtualEnvBlocked ? 'bg-black' : 'bg-black/95 backdrop-blur-2xl'} flex flex-col items-center justify-center p-6 text-center gap-2`}>
                  <ShieldCheck className="w-8 h-8 text-rose-500" />
                  <p className="text-sm font-black text-white">Protected Stream</p>
                  <p className="text-xs text-zinc-400 max-w-xs">
                    {isVirtualEnvBlocked
                      ? 'Playback is disabled in virtualized or emulated environments.'
                      : isExtensionShieldActive
                        ? 'Disable browser download extensions to continue watching.'
                        : isDevToolsShieldOpen
                          ? 'Close Developer Tools to resume protected playback.'
                          : 'Screen capture protection active.'}
                  </p>
                </div>
              )}

              {/* Offline Anti-Cam Periodic Resume Overlay */}
              {offlineAntiCamPaused && !effectiveCaptureBypass && (
                <div className="absolute inset-0 z-[46] bg-black/95 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <ShieldCheck className="w-8 h-8 text-amber-400" />
                  <p className="text-sm font-black text-white">Playback Paused</p>
                  <p className="text-xs text-zinc-400 max-w-xs">
                    Tap Continue Watching to resume your offline playback.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOfflineAntiCamPaused(false);
                      try {
                        if (videoRef.current) {
                          videoRef.current.muted = isAudioMuted;
                          videoRef.current.play().catch(() => {});
                        }
                        if (audioRef.current && isExternalAudioActive) {
                          audioRef.current.muted = isAudioMuted;
                          syncAudioToVideo(true, true);
                        }
                      } catch {}
                    }}
                    className="mt-1 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white font-black text-xs cursor-pointer"
                  >
                    Continue Watching
                  </button>
                </div>
              )}

              {/* Obsidian Luxury Glass Stream Recovery Card (Zero Host-Leak) */}
              {videoPlaybackError && !isVideoLoading && !isCinematicIntroPlaying && !isOffline && (
                <div className="absolute inset-0 z-[28] flex flex-col items-center justify-center p-4 sm:p-6 text-center bg-black/80 max-md:bg-[#090b14]/95 md:backdrop-blur-xl overflow-hidden">
                  {(activeCustomThumbnail || drama.backdrop || drama.poster) && (
                    <img
                      src={activeCustomThumbnail || drama.backdrop || drama.poster}
                      alt=""
                      referrerPolicy="no-referrer"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 blur-2xl scale-110"
                    />
                  )}
                  <div className="relative z-10 max-w-md w-full space-y-4 rounded-2xl bg-[#090b12]/90 max-md:bg-[#090b14]/95 md:backdrop-blur-3xl border border-white/15 p-5 sm:p-6 shadow-[0_24px_70px_rgba(0,0,0,0.9)]">
                    <div className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">
                      <span className="w-2 h-2 rounded-full bg-[#ff1e56] animate-pulse" />
                      <span>ASIAFLIX PRIME · STREAM RECOVERY</span>
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-base sm:text-lg font-black text-white tracking-tight">
                        Stream Temporarily Interrupted
                      </h4>
                      <p className="text-xs text-zinc-300/90 leading-relaxed line-clamp-2">
                        {sanitizeStreamUiText(videoPlaybackError) ||
                          'Reconnecting to our high-speed edge server...'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!attemptFreshOkVkRecovery()) {
                            handleReloadStream();
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:brightness-110 text-white text-xs font-black flex items-center gap-1.5 shadow-[0_8px_24px_rgba(229,9,20,0.4)] cursor-pointer transition-all"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Reconnect Stream</span>
                      </button>
                      {playerTrackSwitcherList.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const curIdx = playerTrackSwitcherList.findIndex((t) => t.track === activeAudio);
                            const nextTrackItem =
                              playerTrackSwitcherList[(curIdx + 1) % playerTrackSwitcherList.length];
                            if (nextTrackItem) handleSwitchPlayerTrack(nextTrackItem.track);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Headphones className="w-3.5 h-3.5 text-zinc-200" />
                          <span>Switch Audio</span>
                        </button>
                      )}
                      {onReportIssue && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReportIssue();
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Report Issue</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tactile Center Cinema Controls Trio (Rewind 10s / Glowing Play-Pause Orb / Forward 10s) */}
              {!isCinematicIntroPlaying &&
                !isTouchLocked &&
                !isMiniPlayer &&
                !isVideoLoading &&
                !isMidStreamBuffering &&
                !videoPlaybackError &&
                !isOffline &&
                (isPlayerControlsActive || !isVideoPlaying || centerTapFlash !== null) && (
                  <div
                    className={`pointer-events-none absolute inset-0 z-[26] flex items-center justify-center gap-4 sm:gap-9 bg-transparent transition-opacity duration-250 ${
                      isPlayerControlsActive || !isVideoPlaying || centerTapFlash !== null
                        ? 'opacity-100'
                        : 'opacity-0'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        bumpPlayerControlsActivity();
                        handleSeek(-10, '-10s');
                      }}
                      aria-label="Rewind 10 seconds"
                      className="pointer-events-auto w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/75 border border-white/25 text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span className="text-[7.5px] sm:text-[8.5px] font-black leading-none tracking-tight">10s</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePlayPause();
                      }}
                      aria-label={isVideoPlaying ? 'Pause video' : 'Paused — Tap to Play'}
                      className="pointer-events-auto w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#ff1e56]/90 via-[#e50914]/90 to-[#ff7a00]/90 border border-white/30 relative flex items-center justify-center cursor-pointer group active:scale-90 transition-transform shadow-[0_0_30px_rgba(255,30,86,0.55)] overflow-hidden"
                    >
                      {!isVideoPlaying ? (
                        <Play className="w-5 h-5 sm:w-7 sm:h-7 text-white fill-white ml-0.5 relative z-10 group-hover:scale-110 transition-transform duration-200" />
                      ) : (
                        <Pause className="w-5 h-5 sm:w-7 sm:h-7 text-white fill-current relative z-10 group-hover:scale-110 transition-transform duration-200" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        bumpPlayerControlsActivity();
                        handleSeek(10, '+10s');
                      }}
                      aria-label="Forward 10 seconds"
                      className="pointer-events-auto w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/75 border border-white/25 text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-90 transition-transform shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
                    >
                      <RotateCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span className="text-[7.5px] sm:text-[8.5px] font-black leading-none tracking-tight">10s</span>
                    </button>
                  </div>
                )}

              {/* Floating Cinema Bottom Bar + Laser-Glow Scrub Timeline (Auto-Hides After 3s) */}
              {!isCinematicIntroPlaying && !isTouchLocked && !isMiniPlayer && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute inset-x-0 bottom-0 z-[32] px-2.5 sm:px-4 pb-2.5 sm:pb-3 pt-8 bg-gradient-to-t from-black/92 via-black/55 to-transparent transition-opacity duration-250 ${
                    isPlayerControlsActive || !isVideoPlaying
                      ? 'opacity-100 pointer-events-auto'
                      : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {/* Hidden Muted Preview Video for Instant 16:9 Scene Thumbnails */}
                  <video
                    ref={previewVideoRef}
                    preload="metadata"
                    crossOrigin="anonymous"
                    muted
                    playsInline
                    controlsList="nodownload noplaybackrate noremoteplayback"
                    disablePictureInPicture
                    disableRemotePlayback
                    onContextMenu={(e) => e.preventDefault()}
                    onDragStart={(e) => e.preventDefault()}
                    onSeeked={handlePreviewSeeked}
                    className="hidden"
                  />

                  {/* Timestamps & Floating Skip Intro Pill */}
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10.5px] sm:text-xs font-mono font-bold text-white/95 tabular-nums whitespace-nowrap drop-shadow">
                      {formatTimeSeconds(currentVideoTime)}
                      <span className="text-white/45 mx-1">/</span>
                      <span className="text-white/75">{formatTimeSeconds(videoDuration)}</span>
                    </span>
                    {!isMovie && currentVideoTime >= 0 && currentVideoTime <= 110 && (
                      <button
                        type="button"
                        onClick={() => handleSeek(85, '⚡ +85s Intro Skipped!')}
                        className="px-3 py-1 rounded-full bg-white text-black text-[10.5px] sm:text-xs font-black shadow-xl hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>Skip Intro</span>
                        <SkipForward className="w-3 h-3 fill-black" />
                      </button>
                    )}
                  </div>

                  {/* Cinema Laser Scrubber + Live 16:9 Scene Preview Thumbnail */}
                  <div
                    className="relative w-full h-5 flex items-center group/inscrub"
                    onMouseMove={(e) => {
                      if (videoDuration <= 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
                      updateHoverSeekPreview(pct, (pct / 100) * videoDuration);
                    }}
                    onMouseLeave={() => {
                      setHoverSeekInfo(null);
                      setHoverThumbUrl(null);
                      previewHlsRef.current?.stopLoad();
                    }}
                    onTouchMove={(e) => {
                      if (videoDuration <= 0 || !e.touches[0]) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = Math.min(
                        100,
                        Math.max(0, ((e.touches[0].clientX - rect.left) / rect.width) * 100)
                      );
                      updateHoverSeekPreview(pct, (pct / 100) * videoDuration);
                    }}
                    onTouchEnd={() => {
                      setHoverSeekInfo(null);
                      setHoverThumbUrl(null);
                      previewHlsRef.current?.stopLoad();
                    }}
                  >
                    <div
                      style={{
                        left: `clamp(76px, ${hoverSeekInfo?.pct ?? 50}%, calc(100% - 76px))`,
                      }}
                      className={`pointer-events-none absolute bottom-7 -translate-x-1/2 z-[45] flex flex-col items-center transition-all duration-150 ${
                        hoverSeekInfo && videoDuration > 0
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 scale-95'
                      }`}
                    >
                      <div className="w-36 sm:w-44 aspect-video rounded-xl overflow-hidden bg-black border border-white/30 shadow-[0_8px_28px_rgba(0,0,0,0.9)] relative">
                        {hoverThumbUrl ? (
                          <img
                            src={hoverThumbUrl}
                            alt="Scene Preview"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-zinc-900 flex items-center justify-center text-[10px] font-bold text-zinc-400">
                            Preview
                          </div>
                        )}
                        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/85 text-white text-xs font-mono font-black tabular-nums border border-white/15">
                          {formatTimeSeconds(hoverSeekInfo?.time ?? 0)}
                        </span>
                      </div>
                    </div>

                    <div className="relative w-full h-1.5 group-hover/inscrub:h-2.5 transition-all rounded-full bg-white/20 overflow-hidden pointer-events-none">
                      <div
                        style={{
                          width: `${videoDuration > 0 ? Math.min(100, (bufferedEnd / videoDuration) * 100) : 0}%`,
                        }}
                        className="absolute inset-y-0 left-0 bg-white/35 rounded-full"
                      />
                      <div
                        style={{
                          width: `${videoDuration > 0 ? Math.min(100, (currentVideoTime / videoDuration) * 100) : 0}%`,
                        }}
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff7a00] rounded-full shadow-[0_0_12px_rgba(255,30,86,0.75)]"
                      />
                    </div>
                    <div
                      style={{
                        left: `${videoDuration > 0 ? Math.min(100, (currentVideoTime / videoDuration) * 100) : 0}%`,
                      }}
                      className="pointer-events-none absolute w-3.5 h-3.5 sm:w-4 sm:h-4 -translate-x-1/2 rounded-full bg-white ring-4 ring-[#ff1e56]/45 shadow-[0_0_14px_rgba(255,30,86,0.9)] transition-transform group-hover/inscrub:scale-110"
                    />
                    <input
                      type="range"
                      min={0}
                      max={videoDuration > 0 ? videoDuration : 100}
                      step={0.1}
                      value={Math.min(currentVideoTime, videoDuration > 0 ? videoDuration : 100)}
                      onTouchStart={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      onInput={(e) => handleTimelineScrub(Number((e.target as HTMLInputElement).value))}
                      onChange={(e) => handleTimelineScrub(Number(e.target.value))}
                      aria-label="Seek video timeline"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>

                  {/* Unified Bottom Cinema Action Row */}
                  <div className="flex items-center justify-between gap-2 text-white mt-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        className="w-8 h-8 rounded-full bg-white/12 hover:bg-[#e50914] border border-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        aria-label={isVideoPlaying ? 'Pause' : 'Play'}
                      >
                        {isVideoPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>

                      {!isMovie && nextStreamItem && (
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOpenStream(nextStreamItem.epNum, activeAudio, nextStreamItem.episodeKey, e)
                          }
                          title="Next Episode"
                          aria-label="Next Episode"
                          className="w-8 h-8 rounded-full bg-white/12 hover:bg-[#e50914] border border-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <div className="flex items-center gap-1 group/vol shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            bumpPlayerControlsActivity();
                            handleToggleMute();
                          }}
                          className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          aria-label={userMasterMuted ? 'Unmute' : 'Mute'}
                        >
                          {userMasterMuted || userMasterVolume === 0 ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={userMasterMuted ? 0 : userMasterVolume}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setUserMasterVolume(val);
                            setUserMasterMuted(val <= 0);
                            if (videoRef.current) {
                              videoRef.current.volume = val;
                              videoRef.current.muted = val <= 0;
                            }
                          }}
                          aria-label="Volume"
                          className="hidden sm:block w-16 h-1 accent-[#ff1e56] cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          bumpPlayerControlsActivity();
                          setIsCaptionMenuOpen(false);
                          setActiveHudPopover((p) => (p === 'audio' ? 'none' : 'audio'));
                        }}
                        className={`px-2 sm:px-2.5 h-7 rounded-full text-[10px] font-black border flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                          activeHudPopover === 'audio' || activeAiDubTrack
                            ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white border-pink-300/60'
                            : 'bg-white/10 hover:bg-white/20 text-zinc-100 border-white/15'
                        }`}
                      >
                        <Headphones className="w-3 h-3" />
                        <span className="hidden sm:inline">{activeAiDubMeta ? activeAiDubMeta.shortLabel : 'Audio'}</span>
                      </button>

                      {hasEpisodeSubtitles && (
                        <button
                          type="button"
                          onClick={() => {
                            bumpPlayerControlsActivity();
                            setActiveHudPopover('none');
                            setIsCaptionMenuOpen((prev) => !prev);
                          }}
                          className={`px-2 sm:px-2.5 h-7 rounded-full text-[10px] font-black border flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                            isCaptionMenuOpen || activeSubLang !== 'off'
                              ? 'bg-cyan-400 text-black border-cyan-200'
                              : 'bg-white/10 hover:bg-white/20 text-zinc-100 border-white/15'
                          }`}
                        >
                          <Captions className="w-3 h-3" />
                          <span className="hidden sm:inline">CC</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          bumpPlayerControlsActivity();
                          setIsCaptionMenuOpen(false);
                          setActiveHudPopover((p) => (p === 'speed' ? 'none' : 'speed'));
                        }}
                        className={`hidden sm:flex px-2.5 h-7 rounded-full text-[10px] font-black border items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                          activeHudPopover === 'speed' || playbackSpeed !== 1
                            ? 'bg-pink-500/90 text-white border-pink-300/60'
                            : 'bg-white/10 hover:bg-white/20 text-zinc-100 border-white/15'
                        }`}
                      >
                        <Gauge className="w-3 h-3" />
                        <span>{playbackSpeed}x</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          bumpPlayerControlsActivity();
                          setIsCaptionMenuOpen(false);
                          setActiveHudPopover((p) => (p === 'quality' ? 'none' : 'quality'));
                        }}
                        className={`hidden md:flex px-2.5 h-7 rounded-full text-[10px] font-black border items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                          activeHudPopover === 'quality'
                            ? 'bg-[#e50914] text-white border-pink-300/60'
                            : 'bg-white/10 hover:bg-white/20 text-zinc-100 border-white/15'
                        }`}
                      >
                        <Gem className="w-3 h-3" />
                        <span>
                          {selectedQuality.startsWith('Auto')
                            ? 'Auto'
                            : selectedQuality.includes('1080')
                            ? '1080p'
                            : selectedQuality.includes('720')
                            ? '720p'
                            : selectedQuality.includes('360')
                            ? '360p'
                            : '480p'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          bumpPlayerControlsActivity();
                          handleCycleFitMode();
                        }}
                        title="Fit / Zoom"
                        aria-label="Fit or Zoom"
                        className="hidden sm:flex px-2.5 h-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-black items-center cursor-pointer shrink-0 transition-colors"
                      >
                        ↔ Fit
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          bumpPlayerControlsActivity();
                          handleFullscreen();
                        }}
                        className="w-8 h-8 rounded-full bg-white/12 hover:bg-[#e50914] border border-white/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        aria-label="Fullscreen"
                      >
                        <Maximize className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : !isCinematicIntroPlaying ? (
            resolvedPlayerSource.provider === 'voe' ? (
              <div
                style={{
                  filter:
                    combinedVideoFilter && combinedVideoFilter !== 'none'
                      ? combinedVideoFilter
                      : undefined,
                }}
                className="w-full h-full transition-[filter] duration-300"
              >
                <PrimeEmbedFrame
                  src={resolvedPlayerSource.src}
                  title={`${drama.title} Ep ${activeStreamEp}`}
                  episodeKey={`${drama.id}-${activeStreamEp ?? ''}-${activeAudio}-${resolvedPlayerSource.src}`}
                  reloadNonce={streamReloadNonce}
                  errorMessage={sanitizeStreamUiText(resolvedPlayerSource.errorMessage) || undefined}
                  onRetry={handleReloadStream}
                />
              </div>
            ) : (() => {
              const baseIframeSrc = isIframeFallbackActive ? asyncResolvedStream.src : resolvedPlayerSource.src;
              const isNonScrollLockedHost =
                /teraboxdl\.site|linkplay\.in|pixeldrain\.(?:com|net|dev|org)/i.test(baseIframeSrc || '');
              const isCleanResponsiveEmbed =
                isNonScrollLockedHost ||
                /player\.vimeo\.com\/video\/|odysee\.com\/\$\/embed\/|\/videos\/embed\/|youtube-nocookie\.com\/embed\/|dailymotion\.com\/embed\//i.test(
                  baseIframeSrc || ''
                );
              const embedPresetFilter =
                embedPicturePreset === 'vivid'
                  ? 'contrast(1.12) saturate(1.22) brightness(1.03)'
                  : embedPicturePreset === 'warm'
                  ? 'sepia(0.16) saturate(1.1) contrast(1.04) brightness(0.98)'
                  : embedPicturePreset === 'night'
                  ? 'brightness(0.84) contrast(1.06) sepia(0.22)'
                  : '';
              const finalEmbedFilter = [
                combinedVideoFilter && combinedVideoFilter !== 'none' ? combinedVideoFilter : '',
                embedPresetFilter,
              ]
                .filter(Boolean)
                .join(' ');
              const isExternalEmbed =
                !isCleanResponsiveEmbed && /hdplay4u\.net|playdrive\.vip|\/e\/|\/embed\//i.test(baseIframeSrc || '');
              const effectiveScalePct = Math.max(
                100,
                Math.min(
                  1500,
                  Number(
                    isMobileView
                      ? adConfig?.perSeriesIframeScaleMobileMap?.[drama.id] ??
                          adConfig?.defaultPartnerIframeScaleMobilePct ??
                          adConfig?.perSeriesIframeScaleMap?.[drama.id] ??
                          adConfig?.defaultPartnerIframeScalePct ??
                          1000
                      : adConfig?.perSeriesIframeScaleDesktopMap?.[drama.id] ??
                          adConfig?.defaultPartnerIframeScaleDesktopPct ??
                          adConfig?.perSeriesIframeScaleMap?.[drama.id] ??
                          adConfig?.defaultPartnerIframeScalePct ??
                          1000
                  ) || 1000
                )
              );
              const finalIframeSrc = (() => {
                if (!isExternalAudioActive || !baseIframeSrc) return baseIframeSrc;
                const sep = baseIframeSrc.includes('?') ? '&' : '?';
                return `${baseIframeSrc}${sep}muted=1&volume=0`;
              })();
              const isHdPlay4u = /hdplay4u\.net/i.test(baseIframeSrc || '');
              return (
                <div className="relative w-full h-full flex flex-col bg-[#06070d]">
                  <div
                    style={{
                      filter: finalEmbedFilter || undefined,
                      transform: embedFrameZoom > 100 ? `scale(${embedFrameZoom / 100})` : undefined,
                      transformOrigin: 'center center',
                    }}
                    className="relative flex-1 min-h-0 w-full overflow-hidden bg-black transition-[filter,transform] duration-300"
                  >
                    <iframe
                      ref={iframeRef}
                      key={`${baseIframeSrc}-${activeMirrorIndex}-${streamReloadNonce}-${isExternalAudioActive ? 'muted' : 'audio'}-${embedPopupShieldOn ? 'shield' : 'open'}`}
                      src={finalIframeSrc}
                      scrolling={isNonScrollLockedHost ? 'no' : undefined}
                      sandbox={
                        embedPopupShieldOn
                          ? 'allow-scripts allow-same-origin allow-presentation allow-forms'
                          : undefined
                      }
                      onLoad={(e) => {
                        setIsFallbackIframeLoading(false);
                        if (isExternalAudioActive) {
                          try {
                            e.currentTarget.contentWindow?.postMessage(
                              JSON.stringify({ method: 'setVolume', value: 0 }),
                              '*'
                            );
                          } catch {
                            // Ignore cross-origin iframe restriction
                          }
                        }
                      }}
                      title={`${drama.title} Ep ${activeStreamEp}`}
                      style={
                        isExternalEmbed && !isHdPlay4u
                          ? {
                              width: `${effectiveScalePct}%`,
                              height: `${effectiveScalePct}%`,
                              transform: `scale(${100 / effectiveScalePct})`,
                              transformOrigin: 'top left',
                              border: 'none',
                            }
                          : {
                              position: 'absolute',
                              inset: 0,
                              width: '100%',
                              height: '100%',
                              border: 'none',
                              overflow: isNonScrollLockedHost ? 'hidden' : undefined,
                            }
                      }
                      className="border-0 bg-black block"
                      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                    {/* Branded Blurred-Backdrop Loading Overlay (pointer-events-none, fades onLoad or 4s timeout) */}
                    <div
                      className={`pointer-events-none absolute inset-0 z-[24] flex flex-col items-center justify-center gap-2.5 transition-opacity duration-500 ${
                        isFallbackIframeLoading ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      {(drama.backdrop || drama.poster) && (
                        <img
                          src={drama.backdrop || drama.poster}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-45"
                        />
                      )}
                      <div className="absolute inset-0 bg-[#06070d]/70" />
                      <div className="relative z-10 w-12 h-12 flex items-center justify-center">
                        <div className="absolute inset-0 rounded-full border-2 border-white/15 border-t-[#ff1e56] animate-spin" />
                        <div className="absolute inset-1.5 rounded-full border-2 border-white/10 border-b-amber-400 afp-cinema-ring-reverse" />
                      </div>
                      <span className="relative z-10 text-[11px] font-black text-white tracking-wide drop-shadow">
                        AsiaFlix Prime · Loading Stream...
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="w-full h-full bg-black" />
          )}

          {/* Track-Specific Synced External Dubbed Media Element (<audio> for pure audio files like HF .mp3; sr-only avoids WebView/Electron throttling) */}
          {isExternalAudioActive && activeExternalAudioUrl && (() => {
            const isPureAudioExternalTrack =
              !resolvedExternalAudioSrc.isHls &&
              (isExternalAudioFileUrl(trackCustomAudio) || isAudioOnlyFileUrl(activeExternalAudioUrl));
            const sharedSrc = activeExternalAudioUrl.startsWith('blob:')
              ? activeExternalAudioUrl
              : resolvedExternalAudioSrc.isHls
              ? undefined
              : activeExternalAudioUrl;
            const handleExtLoadedMetadata = (e: React.SyntheticEvent<HTMLMediaElement>) => {
              const aud = e.currentTarget;
              enforceHindiEmbeddedAudioLock(aud);
              const vid = videoRef.current;
              if (
                isCinematicIntroPlayingRef.current ||
                !vid ||
                vid.paused ||
                vid.seeking ||
                vid.readyState < 3 ||
                isMidStreamBufferingRef.current
              ) {
                if (!aud.paused) aud.pause();
                return;
              }
              syncAudioToVideo(false, true);
            };
            const handleExtLoadedData = (e: React.SyntheticEvent<HTMLMediaElement>) => {
              enforceHindiEmbeddedAudioLock(e.currentTarget);
            };
            const handleExtCanPlay = (e: React.SyntheticEvent<HTMLMediaElement>) => {
              const aud = e.currentTarget;
              enforceHindiEmbeddedAudioLock(aud);
              if (audioStallTimerRef.current) {
                window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = null;
              }
              const vid = videoRef.current;
              if (isCinematicIntroPlayingRef.current) {
                if (!aud.paused) aud.pause();
                return;
              }
              if (bufferingPausedRef.current && aud.readyState >= 2 && vid && !vid.ended) {
                bufferingPausedRef.current = false;
                bufferingPausedStartedAtRef.current = 0;
                isMidStreamBufferingRef.current = false;
                setIsMidStreamBuffering(false);
                setIsVideoLoading(false);
                vid.play().catch(() => {});
                syncAudioToVideo(true, false);
                return;
              }
              if (
                !vid ||
                vid.paused ||
                vid.seeking ||
                vid.readyState < 2 ||
                isMidStreamBufferingRef.current
              ) {
                if (!aud.paused) aud.pause();
                return;
              }
              syncAudioToVideo(true, false);
            };
            const handleExtCanPlayThrough = (e: React.SyntheticEvent<HTMLMediaElement>) => {
              const aud = e.currentTarget;
              if (audioStallTimerRef.current) {
                window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = null;
              }
              const vid = videoRef.current;
              if (bufferingPausedRef.current && aud.readyState >= 2 && vid && !vid.ended && !isCinematicIntroPlayingRef.current) {
                bufferingPausedRef.current = false;
                bufferingPausedStartedAtRef.current = 0;
                isMidStreamBufferingRef.current = false;
                setIsMidStreamBuffering(false);
                setIsVideoLoading(false);
                vid.play().catch(() => {});
                syncAudioToVideo(true, false);
              }
            };
            const handleExtWaiting = () => {
              const vid = videoRef.current;
              const aud = audioRef.current;
              if (
                vid &&
                !vid.paused &&
                !vid.seeking &&
                isExternalAudioActive &&
                !isCinematicIntroPlayingRef.current &&
                aud &&
                aud.readyState < 2
              ) {
                if (audioStallTimerRef.current) window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = window.setTimeout(() => {
                  audioStallTimerRef.current = null;
                  const vNow = videoRef.current;
                  const aNow = audioRef.current;
                  if (
                    vNow &&
                    !vNow.paused &&
                    !vNow.seeking &&
                    isExternalAudioActive &&
                    !isCinematicIntroPlayingRef.current &&
                    aNow &&
                    aNow.readyState < 2
                  ) {
                    bufferingPausedRef.current = true;
                    bufferingPausedStartedAtRef.current = Date.now();
                    isMidStreamBufferingRef.current = true;
                    setIsMidStreamBuffering(true);
                    vNow.pause();
                  }
                }, 1800);
              }
            };
            const handleExtPlaying = (e: React.SyntheticEvent<HTMLMediaElement>) => {
              if (audioStallTimerRef.current) {
                window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = null;
              }
              enforceHindiEmbeddedAudioLock(e.currentTarget);
              setIsExternalAudioConfirmedPlaying(true);
              enforceExternalAudioRouting(videoRef.current);
            };
            const handleExtPause = () => {
              if (audioStallTimerRef.current) {
                window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = null;
              }
              setIsExternalAudioConfirmedPlaying(false);
            };
            const handleExtError = () => {
              if (audioStallTimerRef.current) {
                window.clearTimeout(audioStallTimerRef.current);
                audioStallTimerRef.current = null;
              }
              const stage = audioRetryStageRef.current;
              const rawTrackUrl = trackCustomAudio || activeExternalAudioUrl;
              const hfFallback = buildRawAudioFallbackUrl(rawTrackUrl);
              const cleanDirectTarget = /^https?:\/\//i.test(rawTrackUrl)
                ? normalizeUniversalAssetUrl(rawTrackUrl)
                : '';

              const fallbackToBuiltinAudio = () => {
                audioRetryStageRef.current = 3;
                setIsExternalAudioConfirmedPlaying(false);
                setForceBuiltinAudio(true);
                const vid = videoRef.current;
                if (vid) {
                  vid.muted = isAudioMuted;
                  if (!isSubtitleAudioOn) {
                    vid.volume = isAudioMuted ? 0 : Math.min(1, Math.max(0, audioVolume));
                  }
                  if (vid.paused && isStreamUnlocked) {
                    vid.play().catch(() => {});
                  }
                }
              };

              // Stage 0 -> 1: Request a fresh signed /api/okru-stream?sign=1&url=... using HuggingFace ?download=true fallback
              if (stage === 0 && (hfFallback || cleanDirectTarget)) {
                audioRetryStageRef.current = 1;
                const signCandidate = hfFallback || cleanDirectTarget;
                const authHeaders = buildStreamAuthHeaders();
                void fetch(`/api/okru-stream?sign=1&url=${encodeURIComponent(signCandidate)}`, {
                  cache: 'no-store',
                  credentials: 'same-origin',
                  headers: Object.keys(authHeaders).length ? authHeaders : undefined,
                })
                  .then(async (r) => {
                    if (!r.ok) throw new Error('resign_failed');
                    const data = (await r.json()) as { ok?: boolean; proxiedUrl?: string };
                    if (!data?.ok || !data.proxiedUrl) throw new Error('resign_missing');
                    setResolvedExternalAudioSrc((prev) =>
                      prev.rawKey === trackCustomAudio
                        ? { ...prev, src: data.proxiedUrl as string, isHls: false }
                        : prev
                    );
                  })
                  .catch(() => {
                    const directNext = hfFallback || cleanDirectTarget;
                    if (directNext && directNext !== activeExternalAudioUrl) {
                      audioRetryStageRef.current = 2;
                      setResolvedExternalAudioSrc((prev) =>
                        prev.rawKey === trackCustomAudio
                          ? { ...prev, src: directNext, isHls: false }
                          : prev
                      );
                    } else {
                      fallbackToBuiltinAudio();
                    }
                  });
                return;
              }

              // Stage 1 -> 2: Try normalized direct URL before giving up (never unsigned /api/okru-proxy?url=)
              if (stage <= 1 && cleanDirectTarget && cleanDirectTarget !== activeExternalAudioUrl) {
                audioRetryStageRef.current = 2;
                setResolvedExternalAudioSrc((prev) =>
                  prev.rawKey === trackCustomAudio
                    ? { ...prev, src: cleanDirectTarget, isHls: false }
                    : prev
                );
                return;
              }

              // Stage 3: Final safe fallback to built-in video audio
              fallbackToBuiltinAudio();
            };

            const sharedKey = `${activeAudio}-${activeStreamEp}-${activeExternalAudioUrl}`;
            if (isPureAudioExternalTrack) {
              return (
                <audio
                  ref={audioRef as React.RefObject<HTMLAudioElement>}
                  key={sharedKey}
                  src={sharedSrc}
                  preload="auto"
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  onLoadedMetadata={handleExtLoadedMetadata}
                  onLoadedData={handleExtLoadedData}
                  onCanPlay={handleExtCanPlay}
                  onCanPlayThrough={handleExtCanPlayThrough}
                  onWaiting={handleExtWaiting}
                  onPlaying={handleExtPlaying}
                  onPause={handleExtPause}
                  onError={handleExtError}
                  className="sr-only pointer-events-none"
                />
              );
            }
            return (
              <video
                ref={audioRef as React.RefObject<HTMLVideoElement>}
                key={sharedKey}
                src={sharedSrc}
                playsInline
                preload="auto"
                controlsList="nodownload noplaybackrate noremoteplayback"
                disablePictureInPicture
                disableRemotePlayback
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onLoadedMetadata={handleExtLoadedMetadata}
                onLoadedData={handleExtLoadedData}
                onCanPlay={handleExtCanPlay}
                onCanPlayThrough={handleExtCanPlayThrough}
                onWaiting={handleExtWaiting}
                onPlaying={handleExtPlaying}
                onPause={handleExtPause}
                onError={handleExtError}
                className="sr-only pointer-events-none"
              />
            );
          })()}

          {/* 3-Second Classic "AsiaFlix Prime" Cinematic Intro Overlay */}
          {isStreamUnlocked && isCinematicIntroPlaying && (
            <AsiaFlixCinematicIntro
              logoSrc={transparentLogoUrl}
              previewStreamUrl={currentPlayingStream?.streamUrl}
              posterUrl={activeCustomThumbnail || effectiveHeroBanner2}
              seriesThumbnails={allDramas
                .slice(0, 9)
                .map((d) => d.heroBanner2 || d.thumbnailUrl || d.heroBanner || d.backdrop || d.poster)
                .filter(Boolean)}
              title={drama.title}
              onComplete={finishOrSkipCinematicIntro}
              onSkip={finishOrSkipCinematicIntro}
            />
          )}

          {/* YouTube-Style Skippable 16:9 Full-Bleed Real Video Mid-Roll Ad Overlay */}
          {isStreamUnlocked &&
            !isCinematicIntroPlaying &&
            !screenTimeStatus.isLimitReached &&
            activeMidRollAd && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-[65] bg-black overflow-hidden select-none"
                role="dialog"
                aria-label="Sponsored Mid-Roll Video Ad Break"
              >
                {isMidRollVerticalAd && (
                  <>
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-br from-zinc-900 via-[#1f131b] to-zinc-950 scale-110 pointer-events-none"
                    />
                    <canvas
                      ref={midRollAmbientCanvasRef}
                      width={64}
                      height={36}
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl brightness-50 pointer-events-none"
                    />
                  </>
                )}
                <video
                  ref={midRollVideoRef}
                  autoPlay
                  playsInline
                  muted={isMidRollMuted}
                  controlsList="nodownload noplaybackrate noremoteplayback"
                  disablePictureInPicture
                  disableRemotePlayback
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    const isVertical =
                      el.videoWidth > 0 && el.videoHeight > 0 && el.videoWidth / el.videoHeight < 1.15;
                    setIsMidRollVerticalAd(isVertical);
                    const dur = el.duration;
                    if (Number.isFinite(dur) && dur >= 2) {
                      const clampedDur = Math.max(2, Math.min(60, Math.round(dur)));
                      setActiveMidRollAd((prev) =>
                        prev ? { ...prev, remainingSec: clampedDur, totalDurationSec: clampedDur } : prev
                      );
                    }
                  }}
                  onPlaying={() => {
                    const events = activeMidRollAd.trackingEvents;
                    if (!events) return;
                    if (!firedMidRollEventsRef.current.has('impression')) {
                      firedMidRollEventsRef.current.add('impression');
                      fireVastTrackingBeacons(events.impression);
                    }
                    if (!firedMidRollEventsRef.current.has('start')) {
                      firedMidRollEventsRef.current.add('start');
                      fireVastTrackingBeacons(events.start);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    const el = e.currentTarget;
                    if (Number.isFinite(el.duration) && el.duration >= 2) {
                      const ratio = el.currentTime / el.duration;
                      const events = activeMidRollAd.trackingEvents;
                      if (events) {
                        if (ratio >= 0.25 && !firedMidRollEventsRef.current.has('firstQuartile')) {
                          firedMidRollEventsRef.current.add('firstQuartile');
                          fireVastTrackingBeacons(events.firstQuartile);
                        }
                        if (ratio >= 0.5 && !firedMidRollEventsRef.current.has('midpoint')) {
                          firedMidRollEventsRef.current.add('midpoint');
                          fireVastTrackingBeacons(events.midpoint);
                        }
                        if (ratio >= 0.75 && !firedMidRollEventsRef.current.has('thirdQuartile')) {
                          firedMidRollEventsRef.current.add('thirdQuartile');
                          fireVastTrackingBeacons(events.thirdQuartile);
                        }
                      }
                      const rem = Math.max(0, Math.ceil(el.duration - el.currentTime));
                      const elap = Math.floor(el.currentTime);
                      const tot = Math.max(2, Math.round(el.duration));
                      setActiveMidRollAd((prev) => {
                        if (!prev) return null;
                        const nextElap = Math.max(prev.elapsedSec, elap);
                        return prev.remainingSec !== rem || prev.elapsedSec !== nextElap || prev.totalDurationSec !== tot
                          ? { ...prev, remainingSec: rem, elapsedSec: nextElap, totalDurationSec: tot }
                          : prev;
                      });
                    }
                  }}
                  onEnded={() => {
                    const events = activeMidRollAd.trackingEvents;
                    if (events && !firedMidRollEventsRef.current.has('complete')) {
                      firedMidRollEventsRef.current.add('complete');
                      fireVastTrackingBeacons(events.complete);
                    }
                    finishOrSkipMidRollAd();
                  }}
                  onError={() => finishOrSkipMidRollAd()}
                  onClick={() => {
                    const events = activeMidRollAd.trackingEvents;
                    if (events?.clickTracking?.length) {
                      fireVastTrackingBeacons(events.clickTracking);
                    }
                    if (activeMidRollAd.clickThroughUrl) {
                      window.open(activeMidRollAd.clickThroughUrl, '_blank', 'noopener,noreferrer');
                    }
                  }}
                  className={`${
                    isMidRollVerticalAd
                      ? 'relative z-10 h-full w-auto max-w-full mx-auto object-contain shadow-[0_0_40px_rgba(0,0,0,0.85)]'
                      : 'w-full h-full object-cover'
                  } ${activeMidRollAd.clickThroughUrl ? 'cursor-pointer' : ''}`}
                />

                {/* Top Overlay Controls: Subtle Ad Label + Sound Toggle + Optional Sponsor Link */}
                <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                  <span className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] sm:text-[11px] font-black text-amber-300 tracking-wide uppercase">
                    Ad Break • 1 of 1
                  </span>

                  <div className="pointer-events-auto flex items-center gap-2">
                    {activeMidRollAd.clickThroughUrl && (
                      <a
                        href={activeMidRollAd.clickThroughUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          const events = activeMidRollAd.trackingEvents;
                          if (events?.clickTracking?.length) {
                            fireVastTrackingBeacons(events.clickTracking);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/95 hover:bg-amber-400 text-[#090b10] text-[11px] sm:text-xs font-black shadow-lg transition-colors"
                      >
                        <span>Visit Sponsor</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextMuted = !isMidRollMuted;
                        setIsMidRollMuted(nextMuted);
                        if (midRollVideoRef.current) {
                          midRollVideoRef.current.muted = nextMuted;
                        }
                      }}
                      className="p-2 rounded-full bg-black/75 hover:bg-black text-white border border-white/20 cursor-pointer transition-colors"
                      aria-label={isMidRollMuted ? 'Unmute Ad' : 'Mute Ad'}
                      title={isMidRollMuted ? 'Unmute Ad' : 'Mute Ad'}
                    >
                      {isMidRollMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* YouTube-Style Bottom Bar: Sponsored Timer Pill (Left) + Circular 5s Skip Countdown / Skip Ad Button (Right) */}
                <div className="absolute bottom-3.5 left-3 right-3 z-30 flex items-end justify-between gap-3 pointer-events-none">
                  <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/80 border border-white/15 text-[11px] sm:text-xs font-black text-amber-300 tabular-nums shadow-lg">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                    <span>Sponsored · 0:{String(Math.max(0, activeMidRollAd.remainingSec)).padStart(2, '0')}</span>
                  </div>

                  <div className="pointer-events-auto relative z-30">
                    {(() => {
                      const skipAfter = Math.max(5, activeMidRollAd.skipAfterSec || 5);
                      const remainingSkip = Math.max(0, skipAfter - activeMidRollAd.elapsedSec);
                      const ringProgress = Math.min(1, Math.max(0, activeMidRollAd.elapsedSec / skipAfter));
                      const circumference = 2 * Math.PI * 10;
                      const dashOffset = circumference * (1 - ringProgress);
                      return remainingSkip > 0 ? (
                        <div className="inline-flex items-center gap-2.5 pl-3 pr-3.5 py-2 min-h-[42px] rounded-full bg-black/85 border border-white/20 text-xs sm:text-sm font-bold text-white tabular-nums shadow-[0_6px_24px_rgba(0,0,0,0.65)] transition-all">
                          <span>You can skip in {remainingSkip}s</span>
                          <span className="relative w-6 h-6 inline-flex items-center justify-center shrink-0">
                            <svg className="w-6 h-6 -rotate-90" viewBox="0 0 24 24">
                              <circle cx="12" cy="12" r="10" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
                              <circle
                                cx="12"
                                cy="12"
                                r="10"
                                fill="none"
                                stroke="#fbbf24"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={dashOffset}
                                className="transition-all duration-300"
                              />
                            </svg>
                            <span className="absolute text-[10px] font-black text-amber-300 leading-none">
                              {remainingSkip}
                            </span>
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            finishOrSkipMidRollAd();
                          }}
                          className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 min-h-[42px] rounded-full bg-white hover:bg-amber-300 text-[#090b10] text-xs sm:text-sm font-black shadow-[0_0_24px_rgba(255,255,255,0.38)] cursor-pointer transition-all duration-200 active:scale-95"
                        >
                          <span>Skip Ad ⏭</span>
                        </button>
                      );
                    })()}
                  </div>
                </div>

                {/* YouTube-Style Subtle Amber Progress Bar Along Bottom Edge */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-1 bg-white/15">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          2,
                          ((Math.max(0, (activeMidRollAd.totalDurationSec || 15) - activeMidRollAd.remainingSec)) /
                            Math.max(1, activeMidRollAd.totalDurationSec || 15)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

          {/* Daily Screen Time Limit Reached Overlay disabled — unlimited streaming enabled */}
          {false && isStreamUnlocked && screenTimeStatus.isLimitReached && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[75] bg-[#0B0D14]/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-6 text-center overflow-y-auto"
            >
              <div className="max-w-md w-full rounded-2xl bg-[#131724] border border-white/10 p-5 sm:p-6 shadow-2xl space-y-3.5">
                <div className="w-11 h-11 rounded-full bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mx-auto">
                  <Clock className="w-5 h-5 text-amber-300" />
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    Daily Screen Time Limit Reached
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Today&apos;s watch time:{' '}
                    <span className="text-white font-semibold">
                      {formatMinutesReadable(screenTimeStatus.todayMinutes)}
                    </span>{' '}
                    /{' '}
                    <span className="text-amber-300 font-semibold">
                      {formatMinutesReadable(screenTimeStatus.dailyLimitMinutes)}
                    </span>{' '}
                    ({screenTimeStatus.ageGroupLabel})
                  </p>
                </div>

                <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3 text-[11.5px] text-zinc-300 leading-relaxed">
                  <p className="font-semibold text-emerald-300">
                    Unlimited Watch Holidays: Every Wednesday &amp; Sunday
                  </p>
                  <p className="text-zinc-400 mt-0.5">
                    Next unlimited watch holiday: <strong className="text-white">{screenTimeStatus.nextHolidayLabel}</strong>. Take a quick break for your eyes!
                  </p>
                </div>

                {screenTimePassMessage && (
                  <p className="text-[11px] font-semibold text-amber-300">
                    {screenTimePassMessage}
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  {screenTimeStatus.passesRemaining > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const result = consumeMonthlyScreenTimePass(vipProfileId);
                        if (result.success) {
                          setScreenTimeStatus(getScreenTimeStatus(vipProfileId, vipDob));
                          setScreenTimePassMessage(null);
                          try {
                            videoRef.current?.play().catch(() => {});
                          } catch {}
                        } else {
                          setScreenTimePassMessage(
                            'All 3 Monthly Binge Passes used this month.'
                          );
                        }
                      }}
                      className="w-full px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-[#0B0D14] text-xs font-bold cursor-pointer transition-colors"
                    >
                      🎬 Ignore Limit &amp; Finish Today (Monthly Pass:{' '}
                      {screenTimeStatus.passesRemaining}/{screenTimeStatus.maxPassesPerMonth} left)
                    </button>
                  ) : (
                    <p className="text-xs font-semibold text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                      All 3 Monthly Binge Passes used this month. Resets next month or watch unlimited on {screenTimeStatus.nextHolidayLabel}!
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full px-4 py-2 rounded-xl bg-[#1A1F30] hover:bg-[#232940] border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
                  >
                    Take a Break (Close Player)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Sleek Cinema Audio Attribution Credit Bar (shown below player & title across all audio tracks)
  const renderDubbingCreditStrip = () => {
    const isFanDub = activeAudio.includes('Fan');
    const isOfficialHindi = activeAudio === 'Hindi Dubbed';
    const eyebrowLabel = isFanDub ? 'FAN DUB CREDIT' : 'OFFICIAL CHANNEL STREAM';
    const rightBadgeLabel = isFanDub
      ? '🎙️ Fan Dub'
      : isOfficialHindi
      ? '✨ Official Hindi'
      : '🌐 Original Audio';
    const highlightName = isFanDub ? effectiveDubbedBy || 'AsiaFlix Prime' : 'AsiaFlix Prime';

    return (
      <div className="w-full rounded-xl px-3.5 py-2.5 bg-gradient-to-r from-[#16101d] via-[#1f0e17] to-[#111320] border border-[#ff1e56]/25 shadow-[0_6px_24px_rgba(0,0,0,0.45)] flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e50914] to-[#ff2a85] text-white flex items-center justify-center shadow-[0_0_14px_rgba(229,9,20,0.55)] shrink-0">
            <Mic className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-300/90 leading-tight">
              {eyebrowLabel}
            </div>
            <div className="text-xs sm:text-[13px] font-extrabold text-white leading-snug break-words">
              {isFanDub ? 'Dubbed by ' : 'Now Streaming on '}
              <span className="bg-gradient-to-r from-amber-200 via-pink-200 to-white bg-clip-text text-transparent">
                {highlightName}
              </span>
            </div>
          </div>
        </div>
        <div className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/15 text-[10px] font-bold text-zinc-200 flex items-center gap-1 shrink-0">
          <span>{rightBadgeLabel}</span>
        </div>
      </div>
    );
  };

  // Dedicated Solid Control Deck & Inline Menus Strictly OUTSIDE and BELOW the 16:9 Video Screen
  const renderPlayerControlDeck = () => {
    if (!currentPlayingStream || isCinematicIntroPlaying || isTouchLocked || isMiniPlayer || isAgeRestrictedBlocked) {
      return null;
    }

    // For external embeds / iframe players, render a sleek solid #080a12 bottom bar strictly OUTSIDE clickable iframe
    if (resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive) {
      const embedOpenHref = sanitizeHttpUrl(
        (isIframeFallbackActive ? asyncResolvedStream.src : resolvedPlayerSource?.src) ||
          currentPlayingStream?.streamUrl ||
          ''
      );
      const presetOptions: Array<{ key: 'normal' | 'vivid' | 'warm' | 'night'; label: string }> = [
        { key: 'normal', label: 'Normal' },
        { key: 'vivid', label: 'Vivid HD' },
        { key: 'warm', label: 'Warm Cinema' },
        { key: 'night', label: 'Night Care' },
      ];
      const zoomOptions: Array<{ val: 100 | 108 | 116; label: string }> = [
        { val: 100, label: '100% Fit' },
        { val: 108, label: '108% Fill' },
        { val: 116, label: '116% Wide' },
      ];
      return (
        <div
          ref={hudControlDeckRef}
          data-afp-no-click-ad="true"
          onClick={(e) => e.stopPropagation()}
          className="w-full bg-[#080a12] border-t border-white/10 px-3 sm:px-4 py-2 relative z-40"
        >
          <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar whitespace-nowrap py-0.5">
            <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
              {!isMovie && (
                <>
                  <button
                    type="button"
                    onClick={(e) =>
                      prevStreamItem &&
                      handleOpenStream(prevStreamItem.epNum, activeAudio, prevStreamItem.episodeKey, e)
                    }
                    disabled={!prevStreamItem}
                    className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
                      prevStreamItem
                        ? 'bg-white/[0.08] hover:bg-white/[0.16] text-white border-white/15 cursor-pointer'
                        : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                    }`}
                  >
                    <SkipBack className="w-3 h-3" />
                    <span>Prev Ep</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      nextStreamItem &&
                      handleOpenStream(nextStreamItem.epNum, activeAudio, nextStreamItem.episodeKey, e)
                    }
                    disabled={!nextStreamItem}
                    className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
                      nextStreamItem
                        ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] hover:brightness-110 text-white border-pink-300/45 shadow-[0_0_12px_rgba(255,30,86,0.35)] cursor-pointer'
                        : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                    }`}
                  >
                    <span>Next Ep</span>
                    <SkipForward className="w-3 h-3" />
                  </button>
                </>
              )}

              <span className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

              {presetOptions.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => setEmbedPicturePreset(preset.key)}
                  className={`px-2.5 h-7 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    embedPicturePreset === preset.key
                      ? 'bg-amber-400 text-black border-amber-200'
                      : 'bg-white/[0.05] hover:bg-white/[0.12] text-zinc-300 border-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <span className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

              {zoomOptions.map((z) => (
                <button
                  key={z.val}
                  type="button"
                  onClick={() => setEmbedFrameZoom(z.val)}
                  className={`px-2 h-7 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    embedFrameZoom === z.val
                      ? 'bg-sky-400 text-black border-sky-200'
                      : 'bg-white/[0.05] hover:bg-white/[0.12] text-zinc-300 border-white/10'
                  }`}
                >
                  {z.label}
                </button>
              ))}

              {embedOpenHref &&
                !/ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|mycdn|okcdn|playdrive|hdplay4u|voe\.sx|voe\.to|voe-unblock/i.test(embedOpenHref) && (
                <a
                  href={embedOpenHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 h-7 rounded-lg bg-white/[0.08] hover:bg-[#e50914] text-zinc-100 border border-white/15 flex items-center gap-1 text-[10px] font-bold shrink-0 whitespace-nowrap transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open</span>
                </a>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setEmbedPopupShieldOn((prev) => !prev)}
                title={embedPopupShieldOn ? 'Popup Shield ON (toggle off if player blocks sandbox)' : 'Popup Shield OFF (unsandboxed fallback active)'}
                className={`px-2.5 h-7 rounded-lg text-[10px] font-black border flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap transition-all ${
                  embedPopupShieldOn
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>{embedPopupShieldOn ? 'Shield ON' : 'Shield OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleFullscreen()}
                className="px-2.5 h-7 rounded-lg bg-white/12 hover:bg-[#e50914] text-white border border-white/20 flex items-center gap-1 text-[10px] font-black shrink-0 cursor-pointer whitespace-nowrap transition-colors"
                aria-label="Fullscreen"
              >
                <Maximize className="w-3 h-3" />
                <span>{isFullscreenActive ? 'Exit' : 'Fullscreen'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={hudControlDeckRef}
        data-afp-no-click-ad="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-gradient-to-r from-[#0e0e18]/95 via-[#131120]/95 to-[#0e0e18]/95 border-t border-white/[0.08] md:rounded-b-2xl px-2.5 sm:px-4 py-1.5 md:py-2.5 md:space-y-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] relative z-40"
      >
        <div className="max-md:flex max-md:flex-nowrap max-md:items-center max-md:gap-1.5 max-md:overflow-x-auto max-md:no-scrollbar max-md:whitespace-nowrap max-md:[&>button]:h-7 max-md:[&>button]:px-2.5 max-md:[&>button]:text-[10px] max-md:[&>button]:rounded-full md:space-y-2">
        {/* Row 1: Floating Obsidian Pill Dock — Navigation, Audio & Core Actions */}
        <div className="max-md:contents md:flex md:flex-nowrap md:items-center md:gap-2 md:overflow-x-auto md:no-scrollbar md:whitespace-nowrap md:py-0.5 md:[&>button]:rounded-full md:[&>button]:px-3 md:[&>button]:h-7.5">
          {hasEpisodeSubtitles && (
            <button
              type="button"
              onClick={() => {
                bumpPlayerControlsActivity();
                setActiveHudPopover('none');
                setIsCaptionMenuOpen((prev) => !prev);
              }}
              className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                isCaptionMenuOpen || activeSubLang !== 'off'
                  ? 'bg-cyan-400 text-black border-cyan-200'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
              }`}
            >
              <Captions className="w-3 h-3" />
              <span>Captions</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCaptionMenuOpen(false);
              setActiveHudPopover((p) => (p === 'quality' ? 'none' : 'quality'));
            }}
            className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              activeHudPopover === 'quality'
                ? 'bg-[#e50914] text-white border-red-300 shadow-[0_0_12px_rgba(229,9,20,0.45)]'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
            }`}
          >
            <Gem className="w-3 h-3" />
            <span>
              {selectedQuality.startsWith('Auto')
                ? 'Auto Quality'
                : selectedQuality.includes('1080')
                ? '1080p Quality'
                : selectedQuality.includes('720')
                ? '720p Quality'
                : selectedQuality.includes('360')
                ? '360p Quality'
                : '480p Quality'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsUltraClearOn((prev) => {
                const next = !prev;
                showHudFeedback(next ? '✨ Ultra Clear 4K Clarity: ON' : '✨ Ultra Clear Clarity: Standard');
                return next;
              });
            }}
            className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              isUltraClearOn
                ? 'bg-gradient-to-r from-[#ff1e56]/90 to-[#ff7a00]/90 text-white border-pink-300/70 shadow-[0_0_12px_rgba(255,30,86,0.45)]'
                : 'bg-white/10 hover:bg-white/20 text-zinc-200 border-white/15'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>Ultra Clear</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCaptionMenuOpen(false);
              setActiveHudPopover((p) => (p === 'filters' ? 'none' : 'filters'));
            }}
            className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              activeHudPopover === 'filters' || activeVideoFilterId !== 'normal'
                ? 'bg-gradient-to-r from-[#ff1e56] to-[#ff7a00] text-white border-pink-300 shadow-[0_0_12px_rgba(255,30,86,0.45)]'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
            }`}
          >
            <Palette className="w-3 h-3" />
            <span>
              {activeVideoFilterId === 'normal'
                ? 'Filters (24)'
                : `Filter: ${selectedVideoFilterMeta.label}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCaptionMenuOpen(false);
              setActiveHudPopover((p) => (p === 'speed' ? 'none' : 'speed'));
            }}
            className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              activeHudPopover === 'speed'
                ? 'bg-pink-500 text-white border-pink-300'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
            }`}
          >
            <Gauge className="w-3 h-3" />
            <span>{playbackSpeed}x Speed</span>
          </button>

          {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => {
                bumpPlayerControlsActivity();
                handleNativePiP();
              }}
              className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap text-[10.5px] font-black"
            >
              <PictureInPicture2 className="w-3 h-3" />
              <span>PiP</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              void handleCastVideo();
            }}
            className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap text-[10.5px] font-black"
          >
            <Cast className="w-3 h-3" />
            <span>Cast</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              const sec = Math.max(0, Math.floor(videoRef.current?.currentTime || 0));
              const shareUrl = `${window.location.origin}${getDramaWatchPath(drama, activeStreamEp || 1)}?t=${sec}`;
              navigator.clipboard?.writeText(shareUrl).catch(() => {});
              if (isMobileView && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                void navigator.share({ title: drama.title, url: shareUrl }).catch(() => {});
              }
              showHudFeedback(`Scene link copied at ${formatTimeSeconds(sec)}`);
            }}
            className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap text-[10.5px] font-black"
          >
            <Share2 className="w-3 h-3 text-cyan-300" />
            <span>Share Scene</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              handleCycleFitMode();
            }}
            className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap text-[10.5px] font-black"
          >
            <span>↔ Fit</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCaptionMenuOpen(false);
              setActiveHudPopover((p) => (p === 'sleep' ? 'none' : 'sleep'));
            }}
            className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              sleepTimerMode !== 'off' || activeHudPopover === 'sleep'
                ? 'bg-amber-400 text-black border-amber-200'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
            }`}
          >
            <Moon className="w-3 h-3" />
            <span>
              {sleepTimerMode === 'off' ? 'Sleep' : sleepTimerMode === 'end_of_ep' ? 'End Ep' : sleepTimerMode}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveHudPopover('none');
              setIsCaptionMenuOpen(false);
              setIsTouchLocked(true);
            }}
            className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap text-[10.5px] font-black"
          >
            <Lock className="w-3 h-3" />
            <span>Lock</span>
          </button>

          {isAdmin && !effectiveCaptureBypass && (
            <button
              type="button"
              onClick={() => drmShield.triggerSupportRecordMode()}
              className={`px-2.5 h-7 rounded-lg text-[10.5px] font-black border flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
                drmShield.isTimerRunning
                  ? 'bg-[#e50914] text-white border-red-300'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
              }`}
              title="Screen Record Support Mode (6 Min / Day Quota)"
            >
              <Camera className="w-3 h-3" />
              <span>{drmShield.isTimerRunning ? `REC ${drmShield.formattedRemaining}` : 'Record Mode'}</span>
            </button>
          )}
        </div>

        {/* Row 2: Single-line Horizontally Scrollable Navigation, Audio & Actions (Obsidian Pill Dock) */}
        <div className="max-md:contents md:flex md:flex-nowrap md:items-center md:gap-2 md:overflow-x-auto md:no-scrollbar md:whitespace-nowrap md:py-0.5 md:[&>button]:rounded-full md:[&>button]:px-3 md:[&>button]:h-7.5">
          <button
            type="button"
            onClick={() => handleSeek(85, '⚡ +85s Intro Skipped!')}
            className="px-3 h-7.5 rounded-full bg-gradient-to-r from-[#ff1e56] to-[#e50914] hover:brightness-110 text-white border border-pink-300/45 shadow-[0_0_14px_rgba(255,30,86,0.35)] text-[10.5px] font-black shrink-0 cursor-pointer whitespace-nowrap"
          >
            ⚡ Skip Intro
          </button>

          {!isMovie && (
            <>
              <button
                type="button"
                onClick={(e) =>
                  prevStreamItem &&
                  handleOpenStream(prevStreamItem.epNum, activeAudio, prevStreamItem.episodeKey, e)
                }
                disabled={!prevStreamItem}
                className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
                  prevStreamItem
                    ? 'bg-white/[0.08] hover:bg-white/[0.16] text-white border-white/15 cursor-pointer'
                    : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                }`}
              >
                <SkipBack className="w-3 h-3" />
                <span>Prev Ep</span>
              </button>
              <button
                type="button"
                onClick={(e) =>
                  nextStreamItem &&
                  handleOpenStream(nextStreamItem.epNum, activeAudio, nextStreamItem.episodeKey, e)
                }
                disabled={!nextStreamItem}
                className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 flex items-center gap-1 transition-all ${
                  nextStreamItem
                    ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] hover:brightness-110 text-white border-pink-300/45 shadow-[0_0_16px_rgba(255,30,86,0.45)] cursor-pointer'
                    : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                }`}
              >
                <span>Next Ep</span>
                <SkipForward className="w-3 h-3" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleReloadStream}
            className="px-3 h-7.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-zinc-100 border border-white/15 flex items-center gap-1 text-[10.5px] font-black shrink-0 cursor-pointer whitespace-nowrap transition-all"
          >
            <RotateCw className="w-3 h-3" />
            <span>Reload</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCaptionMenuOpen(false);
              setActiveHudPopover((p) => (p === 'audio' ? 'none' : 'audio'));
            }}
            className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
              activeHudPopover === 'audio' || activeAiDubTrack
                ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white border-pink-300/60 shadow-[0_0_14px_rgba(255,30,86,0.4)]'
                : 'bg-white/[0.08] hover:bg-white/[0.16] text-white border-white/15'
            }`}
          >
            <Headphones className="w-3 h-3" />
            <span>{activeAiDubMeta ? activeAiDubMeta.shortLabel : 'Audio'}</span>
          </button>

          {isOfflineFanDubAudioActive && (
            <span className="px-2.5 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[10px] font-black text-emerald-200 flex items-center gap-1 shrink-0 whitespace-nowrap">
              <span>📥 Offline • 🎙️ {activeAudio} Audio</span>
            </span>
          )}

          {!isExternalEmbedActive && canShowOfflineSaveButton(currentPlayingStream?.streamUrl) && (
            <button
              type="button"
              onClick={() =>
                currentPlayingStream &&
                openDownloadQualityPrompt(
                  currentPlayingStream.epNum,
                  currentPlayingStream.streamUrl,
                  trackCustomAudio || resolveTrackAudioForEpisode(currentPlayingStream.epNum, activeAudio),
                  currentEpObj?.subtitleTracks?.[0]?.url
                )
              }
              title="Save inside AsiaFlix App for offline viewing"
              className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-all ${
                downloadProgressMap[activeOfflineKey] !== undefined
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : offlineItems.some((it) => it.key === activeOfflineKey)
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/15 text-zinc-100'
              }`}
            >
              {activeTransferMap[activeOfflineKey]?.status === 'queued' ? (
                <>
                  <Clock className="w-3 h-3 text-amber-300" />
                  <span>{activeTransferMap[activeOfflineKey]?.statusLabel || 'Queued'}</span>
                </>
              ) : downloadProgressMap[activeOfflineKey] !== undefined ? (
                <>
                  {renderCircularDownloadRing(downloadProgressMap[activeOfflineKey], 15)}
                  <span className="tabular-nums">
                    {downloadProgressMap[activeOfflineKey] < 20 && isFanDubActiveTrack
                      ? `Audio ${downloadProgressMap[activeOfflineKey]}%`
                      : `${downloadProgressMap[activeOfflineKey]}%`}
                  </span>
                </>
              ) : offlineItems.some((it) => it.key === activeOfflineKey) ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span>Offline ✓</span>
                </>
              ) : (
                <>
                  <Download className="w-3 h-3" />
                  <span>Offline</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !isAmbilightOn;
              setIsAmbilightOn(next);
              showHudFeedback(next ? '🌈 Ambilight Glow ON' : '🌈 Ambilight Glow OFF');
            }}
            className={`hidden lg:flex px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 cursor-pointer items-center gap-1 transition-all ${
              isAmbilightOn
                ? 'bg-gradient-to-r from-[#ff1e56]/85 to-[#ff7a00]/85 text-white border-pink-300/60 shadow-[0_0_12px_rgba(255,30,86,0.4)]'
                : 'bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 border-white/15'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>Ambilight</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLightsOff((prev) => !prev)}
            className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 transition-all ${
              isLightsOff
                ? 'bg-amber-400 text-black border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
                : 'bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 border-white/15'
            }`}
          >
            <Lightbulb className="w-3 h-3" />
            <span>{isLightsOff ? 'Lights On' : 'Lights Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              setIsCinemaFocusMode((prev) => !prev);
            }}
            className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 transition-all ${
              isCinemaFocusMode
                ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white border-pink-300/50 shadow-[0_0_14px_rgba(255,30,86,0.45)]'
                : 'bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 border-white/15'
            }`}
          >
            <Maximize2 className="w-3 h-3" />
            <span>Focus</span>
          </button>

          <button
            type="button"
            onClick={() => {
              bumpPlayerControlsActivity();
              handleFullscreen();
            }}
            className="px-3 h-7.5 rounded-full bg-[#12141c] hover:bg-[#e50914] text-white border border-white/20 flex items-center gap-1 text-[10.5px] font-black shrink-0 cursor-pointer whitespace-nowrap transition-colors"
            aria-label="Fullscreen"
          >
            <Maximize className="w-3 h-3" />
            <span>{isFullscreenActive ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          {!isAdmin && (
            <button
              type="button"
              onClick={() => setIsCaptureQuotaOpen((prev) => !prev)}
              className="px-3 h-7.5 rounded-full bg-[#12141c] hover:bg-[#1a1d28] text-amber-200 border border-amber-400/40 flex items-center gap-1 text-[10.5px] font-black shrink-0 cursor-pointer whitespace-nowrap transition-colors"
              title="Report Issue Capture (Daily device allowance)"
            >
              <Camera className="w-3 h-3" />
              <span>Report Issue Capture</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsStudioToolsOpen((prev) => !prev)}
              className={`px-3 h-7.5 rounded-full text-[10.5px] font-black border whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 transition-all ${
                isStudioToolsOpen || hasActiveStudioEffects
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/15 text-zinc-200'
              }`}
            >
              <Sliders className="w-3 h-3" />
              <span>VIP Tools</span>
            </button>
          )}
        </div>
        </div>

        {isStudioToolsOpen && renderStudioToolsDeck()}

        {detectedAudioTracks.length >= 2 && (
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 mr-0.5 shrink-0">
              🎧 Choose Audio ({detectedAudioTracks.length}):
            </span>
            {detectedAudioTracks.map((tr) => {
              const isSelected =
                selectedEmbeddedTrackIdx !== null
                  ? selectedEmbeddedTrackIdx === tr.index
                  : proxyAudioTrackParam !== null
                  ? Number(proxyAudioTrackParam) === tr.index
                  : tr.enabled;
              return (
                <button
                  type="button"
                  key={`quick-audio-trk-${tr.index}`}
                  onClick={() => {
                    bumpPlayerControlsActivity();
                    handleSelectAudioTrack(tr.index, tr.label);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-500 text-black border-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.35)]'
                      : 'bg-white/[0.07] text-zinc-200 border-white/15 hover:bg-white/15'
                  }`}
                >
                  🔊 Track {tr.index + 1} ({tr.label})
                </button>
              );
            })}
          </div>
        )}

        {/* Inline Below-Bar Dropdown: Audio & Multi-Audio Track Isolation */}
        {activeHudPopover === 'audio' && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-red-400/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-3 text-xs animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[#ff2a85]" />
                <span>Audio, Multi-Track Hindi Lock &amp; Lip-Sync</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveHudPopover('none')}
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {playerTrackSwitcherList.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                  Uploaded Studio Tracks
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {playerTrackSwitcherList.map((item) => (
                    <button
                      type="button"
                      key={`hud-aud-${item.track}`}
                      onClick={() => handleSwitchPlayerTrack(item.track)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                        activeAudio === item.track && !activeAiDubTrack
                          ? 'bg-[#e50914] text-white border-red-300'
                          : 'bg-white/[0.06] text-zinc-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {detectedAudioTracks.length >= 2 ? (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block">
                    🎧 Choose Audio ({detectedAudioTracks.length} Embedded Tracks • {isExternalAudioActive ? 'Audio Column File' : 'Video File'})
                  </span>
                  {detectedAudioTracks.some((t) => t.isHindi) && (
                    <button
                      type="button"
                      onClick={() => {
                        const hiTrack = detectedAudioTracks.find((t) => t.isHindi);
                        if (hiTrack) {
                          handleSelectAudioTrack(hiTrack.index, hiTrack.label);
                        }
                      }}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-black border cursor-pointer bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500 hover:text-black transition-colors"
                    >
                      🇮🇳 Auto Hindi Track
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detectedAudioTracks.map((tr) => {
                    const isSelected =
                      selectedEmbeddedTrackIdx !== null
                        ? selectedEmbeddedTrackIdx === tr.index
                        : proxyAudioTrackParam !== null
                        ? Number(proxyAudioTrackParam) === tr.index
                        : tr.enabled;
                    return (
                      <button
                        type="button"
                        key={`emb-tr-${tr.index}`}
                        onClick={() => handleSelectAudioTrack(tr.index, tr.label)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500 text-black border-emerald-300'
                            : 'bg-white/[0.06] text-zinc-200 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        🔊 Track {tr.index + 1} ({tr.label})
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10.5px] text-zinc-300">
                <span className="font-bold text-emerald-300">🎧 Single Audio Track</span>
                <span className="text-zinc-400">Playing directly at 100% volume</span>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                Dual-Audio Stereo Splitter (Hindi Left / Right Channel Lock)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'stereo', label: 'Stereo (Both)' },
                    { id: 'right', label: '🔊 Right-Channel Hindi' },
                    { id: 'left', label: '🔊 Left-Channel Hindi' },
                  ] as const
                ).map((ch) => (
                  <button
                    type="button"
                    key={`st-ch-${ch.id}`}
                    onClick={() => {
                      setStereoChannelMode(ch.id);
                      const vid = videoRef.current;
                      if (vid) {
                        attachVideoSilenceRouter(vid, shouldMuteVideoForExternalAudio, ch.id);
                      }
                      showHudFeedback(`🎧 Audio Channel: ${ch.label}`);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                      stereoChannelMode === ch.id
                        ? 'bg-[#e50914] text-white border-red-300'
                        : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#ff7a00] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  <span>🗣️ Caption Audio (Speak Subtitles)</span>
                </span>
                {activeAiDubTrack && (
                  <button
                    type="button"
                    onClick={() => void handleSelectAiDubTrack(null)}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-[#e50914] text-[9.5px] font-black text-zinc-200 hover:text-white cursor-pointer"
                  >
                    Turn Off
                  </button>
                )}
              </div>
              <p className="text-[10px] text-zinc-400 leading-snug">
                On-demand spoken subtitles (Off by default). Preserves original background BGM &amp; SFX synced at 1x–2x.
              </p>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSelectAiDubTrack(null)}
                  className={`px-2 py-1.5 rounded-xl text-[10px] font-black border text-center cursor-pointer transition-all ${
                    !activeAiDubTrack
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                      : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  Off (Original)
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelectAiDubTrack(activeAiDubTrack === 'hinglish' ? null : 'hinglish')}
                  className={`px-2 py-1.5 rounded-xl text-[10px] font-black border flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    activeAiDubTrack === 'hinglish'
                      ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-red-300 shadow-[0_0_12px_rgba(229,9,20,0.5)]'
                      : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="truncate">🇮🇳 Hinglish</span>
                  {activeAiDubTrack === 'hinglish' && isAiDubLoading ? (
                    <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                  ) : activeAiDubTrack === 'hinglish' ? (
                    <Check className="w-2.5 h-2.5 shrink-0" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelectAiDubTrack(activeAiDubTrack === 'en' ? null : 'en')}
                  className={`px-2 py-1.5 rounded-xl text-[10px] font-black border flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    activeAiDubTrack === 'en'
                      ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-red-300 shadow-[0_0_12px_rgba(229,9,20,0.5)]'
                      : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="truncate">🇬🇧 English</span>
                  {activeAiDubTrack === 'en' && isAiDubLoading ? (
                    <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                  ) : activeAiDubTrack === 'en' ? (
                    <Check className="w-2.5 h-2.5 shrink-0" />
                  ) : null}
                </button>
              </div>

              {fanDubVaultProgress.totalCues > 0 && (
                <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-[10px] font-bold text-emerald-300 flex items-center justify-between gap-2">
                  <span>
                    💾 Episode Dub Cache: {fanDubVaultProgress.storedCount}/{fanDubVaultProgress.totalCues} Cues Ready
                  </span>
                </div>
              )}

              <div className="space-y-1.5 py-1">
                <span className="text-[10px] font-bold text-zinc-400 block">
                  Character Voice Cast (Zero Reload):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 max-h-32 overflow-y-auto pr-0.5">
                  {(
                    [
                      { id: 'auto' as VoicePersonaMode, label: '🎭 Auto (4-Cast)' },
                      ...CORE_4_PERSONAS.map((pid) => ({
                        id: pid as VoicePersonaMode,
                        label: CHARACTER_PROFILES[pid].label.split('/')[0].trim(),
                      })),
                      ...(isAdmin
                        ? STUDIO_15_PERSONAS.filter((pid) => !CORE_4_PERSONAS.includes(pid)).map((pid) => ({
                            id: pid as VoicePersonaMode,
                            label: CHARACTER_PROFILES[pid].label.split('/')[0].trim(),
                          }))
                        : []),
                    ] as const
                  ).map((vp) => (
                    <button
                      key={`aud-vp-${vp.id}`}
                      type="button"
                      onClick={() => {
                        setVoicePersona(vp.id);
                        voiceEngineRef.current?.setVoicePersona(vp.id);
                        showHudFeedback(`🎙️ AI Voice Cast: ${vp.label}`);
                      }}
                      className={`px-2 py-1 rounded-lg text-[9.5px] font-black border cursor-pointer transition-all truncate ${
                        voicePersona === vp.id
                          ? 'bg-[#ff1e56] text-white border-pink-300 shadow-[0_0_10px_rgba(255,30,86,0.45)]'
                          : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {vp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Lip-Sync Offset
                </span>
                <span className="text-[11px] font-mono font-black text-cyan-300">
                  {audioSyncOffset >= 0 ? `+${audioSyncOffset.toFixed(1)}s` : `${audioSyncOffset.toFixed(1)}s`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = Number((audioSyncOffset - 0.25).toFixed(2));
                    setAudioSyncOffset(next);
                    showHudFeedback(`🎧 Audio Sync: ${next >= 0 ? '+' : ''}${next}s`);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-black cursor-pointer"
                >
                  -0.25s
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAudioSyncOffset(0);
                    showHudFeedback('🎧 Audio Sync Reset (0.0s)');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = Number((audioSyncOffset + 0.25).toFixed(2));
                    setAudioSyncOffset(next);
                    showHudFeedback(`🎧 Audio Sync: ${next >= 0 ? '+' : ''}${next}s`);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-black cursor-pointer"
                >
                  +0.25s
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  🔊 Volume Boost
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black tabular-nums">
                  {volumeBoost}%
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={200}
                step={5}
                value={volumeBoost}
                onChange={(e) => setVolumeBoost(Number(e.target.value))}
                className="w-full h-1.5 accent-amber-400 cursor-pointer"
                aria-label="Volume Boost Percentage"
              />
              <div className="flex items-center justify-between text-[9px] font-bold text-zinc-500">
                <span>100% Standard</span>
                <span>150% Cinema</span>
                <span>200% Ultra</span>
              </div>
            </div>
          </div>
        )}

        {/* Inline Below-Bar Dropdown: Stream Quality Selection List */}
        {activeHudPopover === 'quality' && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-[#ff1e56]/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-2.5 text-xs animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Gem className="w-3.5 h-3.5 text-[#ff2a85]" />
                <span>Select Stream Quality</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveHudPopover('none')}
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {QUALITY_OPTIONS.map((q) => {
                const isSelected = selectedQuality === q.id;
                return (
                  <button
                    type="button"
                    key={`hud-q-${q.id}`}
                    onClick={() => {
                      handleQualityChange(q.id);
                      setActiveHudPopover('none');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-[#e50914]/20 border-[#ff1e56] text-white font-black shadow-[0_0_12px_rgba(229,9,20,0.28)]'
                        : 'bg-white/[0.05] hover:bg-white/10 text-zinc-200 border-white/10 font-bold'
                    }`}
                  >
                    <div>
                      <div className="text-[11.5px]">{q.label}</div>
                      <div className={`text-[9.5px] ${isSelected ? 'text-rose-200' : 'text-zinc-400'}`}>
                        {q.shortBadge}
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#ff2a85] shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-zinc-200">✨ Auto HDR Clarity</span>
                <button
                  type="button"
                  onClick={handleToggleAutoHdr}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                    isAutoHdrOn
                      ? 'bg-emerald-500 text-black border-emerald-300'
                      : 'bg-white/10 text-zinc-300 border-white/15'
                  }`}
                >
                  {isAutoHdrOn ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-zinc-200">🔋 {t('dataSaver')}</span>
                <button
                  type="button"
                  onClick={() => {
                    const isCurrentlySaver = selectedQuality.includes('480') || selectedQuality.includes('360');
                    const nextQ = isCurrentlySaver ? 'Auto (Recommended)' : '480p Saver';
                    handleQualityChange(nextQ);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                    selectedQuality.includes('480') || selectedQuality.includes('360')
                      ? 'bg-[#e50914] text-white border-[#ff1e56]'
                      : 'bg-white/10 text-zinc-300 border-white/15'
                  }`}
                >
                  {selectedQuality.includes('360')
                    ? 'ON (360p)'
                    : selectedQuality.includes('480')
                    ? 'ON (480p)'
                    : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Below-Bar Dropdown: Playback Speed */}
        {activeHudPopover === 'speed' && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-pink-400/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-2.5 text-xs animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#ff2a85]" />
                <span>Playback Speed</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveHudPopover('none')}
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto overscroll-contain flex flex-col gap-1.5 pr-1">
              {SPEED_OPTIONS.map((rate) => {
                const isSelected = playbackSpeed === rate;
                return (
                  <button
                    type="button"
                    key={`hud-spd-${rate}`}
                    onClick={() => {
                      handleSpeedChange(rate);
                      setActiveHudPopover('none');
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-[11px] font-black border flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#e50914] to-[#ff2a85] text-white border-pink-300 shadow-[0_4px_16px_rgba(255,42,133,0.35)]'
                        : 'bg-white/[0.06] hover:bg-white/15 text-zinc-200 border-white/10'
                    }`}
                  >
                    <span>{rate === 1 ? '1.0x Normal' : `${rate}x`}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inline Below-Bar Dropdown: Sleep Timer */}
        {activeHudPopover === 'sleep' && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-amber-400/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-2.5 text-xs animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-amber-300" />
                <span>Auto Sleep Timer</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveHudPopover('none')}
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {(
                [
                  { id: 'off' as SleepTimerMode, label: '🚫 Off' },
                  { id: '15m' as SleepTimerMode, label: '15 Mins' },
                  { id: '30m' as SleepTimerMode, label: '30 Mins' },
                  { id: '45m' as SleepTimerMode, label: '45 Mins' },
                  { id: '60m' as SleepTimerMode, label: '60 Mins' },
                  { id: 'end_of_ep' as SleepTimerMode, label: 'End of Ep' },
                ] as const
              ).map((st) => (
                <button
                  type="button"
                  key={`hud-slp-${st.id}`}
                  onClick={() => {
                    setSleepTimerMode(st.id);
                    setSleepTimerPausedNotice(false);
                    setActiveHudPopover('none');
                    showHudFeedback(st.id === 'off' ? '🌙 Sleep Timer Off' : `🌙 Sleep Timer: ${st.label}`);
                  }}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black border cursor-pointer ${
                    sleepTimerMode === st.id
                      ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-amber-200'
                      : 'bg-white/[0.06] hover:bg-white/15 text-zinc-200 border-white/10'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Below-Bar Dropdown: 24 Cinema LUT Filters with Live 16:9 Thumbnails & Intensity */}
        {activeHudPopover === 'filters' && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-pink-400/40 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-3 text-xs animate-fade-in max-md:max-h-[48dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2 gap-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#ff2a85]" />
                <span>Cinema Filters (24 Presets)</span>
              </span>
              <div className="flex items-center gap-1.5">
                {activeVideoFilterId !== 'normal' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveVideoFilterId('normal');
                      setVideoFilterIntensity(100);
                      showHudFeedback('🎨 Video Filter Reset (Original)');
                    }}
                    className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-[#e50914] text-[10px] font-black text-zinc-200 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveHudPopover('none')}
                  className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {VIDEO_FILTER_CATEGORIES.map((cat) => {
                const isCatActive = activeFilterCategory === cat;
                return (
                  <button
                    key={`flt-cat-${cat}`}
                    type="button"
                    onClick={() => setActiveFilterCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black whitespace-nowrap shrink-0 border cursor-pointer transition-all ${
                      isCatActive
                        ? 'bg-[#e50914] text-white border-red-300/60 shadow-[0_0_10px_rgba(229,9,20,0.4)]'
                        : 'bg-white/[0.05] hover:bg-white/10 text-zinc-300 border-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Intensity Slider (0-100%) */}
            <div className="flex items-center gap-3 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10">
              <span className="text-[10.5px] font-black text-zinc-300 whitespace-nowrap">
                Intensity
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={videoFilterIntensity}
                onChange={(e) => setVideoFilterIntensity(Number(e.target.value))}
                className="flex-1 accent-[#ff1e56] cursor-pointer"
                aria-label="Filter intensity"
              />
              <span className="text-[10.5px] font-mono font-black text-amber-300 tabular-nums w-9 text-right">
                {videoFilterIntensity}%
              </span>
            </div>

            {/* Visual 16:9 Live Preview Filter Cards */}
            <div className="flex sm:grid sm:grid-cols-4 md:grid-cols-6 gap-2 overflow-x-auto sm:overflow-y-auto sm:max-h-60 overscroll-contain pb-1 pr-1 custom-scrollbar">
              {VIDEO_COLOR_FILTERS.filter(
                (flt) => activeFilterCategory === 'All' || flt.category === activeFilterCategory
              ).map((flt) => {
                const isSelected = activeVideoFilterId === flt.id;
                const thumbCss = buildScaledVideoFilterCss(flt, videoFilterIntensity);
                const thumbTintOpacity =
                  flt.id === 'normal'
                    ? 0
                    : (flt.tintOpacity || 0) * Math.min(1, Math.max(0, videoFilterIntensity / 100));
                return (
                  <button
                    type="button"
                    key={`hud-flt-${flt.id}`}
                    onClick={() => {
                      setActiveVideoFilterId(flt.id);
                      showHudFeedback(`🎨 Filter: ${flt.label} (${videoFilterIntensity}%)`);
                    }}
                    className={`w-28 sm:w-auto shrink-0 rounded-xl overflow-hidden border text-left cursor-pointer transition-all group ${
                      isSelected
                        ? 'border-[#ff2a85] ring-2 ring-[#ff2a85]/60 shadow-[0_0_16px_rgba(255,42,133,0.45)]'
                        : 'border-white/10 hover:border-white/30 bg-white/[0.03]'
                    }`}
                  >
                    <div className="relative aspect-video w-full bg-zinc-900 overflow-hidden">
                      <div
                        style={{ filter: thumbCss !== 'none' ? thumbCss : undefined }}
                        className="w-full h-full"
                      >
                        <SmartImage
                          urls={[
                            activeCustomThumbnail,
                            drama.thumbnailUrl,
                            drama.heroBanner2,
                            drama.backdrop,
                            drama.poster,
                          ]}
                          alt={flt.label}
                          wsrvSuffix="&w=320&output=webp&n=-1"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      {thumbTintOpacity > 0.005 && flt.tintColor && (
                        <div
                          style={{ backgroundColor: flt.tintColor, opacity: thumbTintOpacity }}
                          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
                        />
                      )}
                      {isSelected && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#ff1e56] text-white flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 bg-[#0b0d17]/95 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black text-white truncate">{flt.label}</span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: flt.swatch }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inline Below-Bar Dropdown: Captions & Voice Dub */}
        {isCaptionMenuOpen && (
          <div className="mt-2 w-full rounded-2xl bg-[#0e101c] border border-cyan-400/35 shadow-[0_12px_40px_rgba(0,0,0,0.65)] p-3.5 space-y-3 text-xs animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-black text-white flex items-center gap-1.5">
                <Captions className="w-3.5 h-3.5 text-[#00f2fe]" />
                <span>Captions &amp; Voice Dub</span>
                {(isSubLoading || isSecondarySubLoading) && (
                  <span className="text-[10px] text-cyan-300 font-bold animate-pulse">Loading...</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setIsCaptionMenuOpen(false)}
                className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                {availableSubLanguages.length > 0
                  ? `PRIMARY SUBTITLE (${availableSubLanguages.length} Languages · A–Z)`
                  : 'PRIMARY SUBTITLE (None)'}
              </span>
              {availableSubLanguages.length > 0 && (
                <div className="sticky top-0 z-10 bg-[#0e101c] pb-1.5">
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={subLangSearch}
                      onChange={(e) => setSubLangSearch(e.target.value)}
                      placeholder={`Search ${availableSubLanguages.length}+ languages...`}
                      className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-black/60 border border-white/15 text-[11.5px] font-semibold text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400/70 transition-colors"
                    />
                    {subLangSearch && (
                      <button
                        type="button"
                        onClick={() => setSubLangSearch('')}
                        aria-label="Clear language search"
                        className="absolute right-2 w-4 h-4 rounded-full bg-white/10 hover:bg-white/25 text-zinc-200 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-1 custom-scrollbar">
                <button
                  type="button"
                  onClick={() => handleSelectSubLang('off')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                    activeSubLang === 'off'
                      ? 'bg-[#e50914] text-white border-red-400 shadow-[0_0_12px_rgba(229,9,20,0.35)]'
                      : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span>🚫 Off</span>
                  {activeSubLang === 'off' && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
                {availableSubLanguages
                  .filter((sub) => {
                    const q = subLangSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      sub.englishName.toLowerCase().includes(q) ||
                      sub.label.toLowerCase().includes(q) ||
                      sub.code.toLowerCase().includes(q) ||
                      (sub.nativeName || '').toLowerCase().includes(q) ||
                      (sub.aliases || []).some((al) => al.toLowerCase().includes(q))
                    );
                  })
                  .map((sub) => {
                    const isActive = activeSubLang === sub.code;
                    return (
                      <button
                        type="button"
                        key={`pop-sub-${sub.code}`}
                        onClick={() => handleSelectSubLang(sub.code)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                          isActive
                            ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56]/70 shadow-[0_0_12px_rgba(229,9,20,0.4)]'
                            : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate">{sub.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {sub.isDirect ? (
                            <span className="px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                              SRT
                            </span>
                          ) : sub.useGeminiDialect ? (
                            <span
                              title={`AI dialect translation (${sub.englishName})`}
                              className="px-1 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/30 text-[9px] font-black uppercase"
                            >
                              AI
                            </span>
                          ) : null}
                          {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </span>
                      </button>
                    );
                  })}
                {isAdmin && uploadedSubCues && (
                  <button
                    type="button"
                    onClick={() => handleSelectSubLang('local')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                      activeSubLang === 'local'
                        ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56]/70'
                        : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">📄 {uploadedSubCues.label}</span>
                    {activeSubLang === 'local' && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                )}
              </div>
              {availableSubLanguages.length === 0 && !(isAdmin && uploadedSubCues) && (
                <p className="text-[11px] text-zinc-400 pt-1">
                  No captions uploaded for this episode
                </p>
              )}
            </div>

            {availableSubLanguages.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Dual / Bilingual Secondary Subtitle
                  </span>
                  {secondarySubLang !== 'off' && (
                    <button
                      type="button"
                      onClick={() => setSecondarySubLang('off')}
                      className="text-[10px] font-black text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Disable
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={secondarySubLangSearch}
                    onChange={(e) => setSecondarySubLangSearch(e.target.value)}
                    placeholder="Filter secondary language (A–Z)..."
                    className="w-full pl-7 pr-6 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] font-semibold text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/70"
                  />
                  {secondarySubLangSearch && (
                    <button
                      type="button"
                      onClick={() => setSecondarySubLangSearch('')}
                      aria-label="Clear secondary language search"
                      className="absolute right-1.5 w-4 h-4 rounded-full bg-white/10 hover:bg-white/25 text-zinc-200 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
                <select
                  value={secondarySubLang}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setSecondarySubLang(nextCode);
                    if (nextCode === 'off') {
                      showHudFeedback('💬 Dual Subtitle: OFF');
                    } else {
                      const lbl = availableSubLanguages.find((s) => s.code === nextCode)?.label || nextCode;
                      showHudFeedback(`💬 Dual Subtitle: ${lbl}`);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-white outline-none focus:border-amber-400"
                >
                  <option value="off">🚫 Secondary Subtitle: Off</option>
                  {availableSubLanguages
                    .filter((s) => {
                      if (s.code === activeSubLang) return false;
                      const q = secondarySubLangSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        s.englishName.toLowerCase().includes(q) ||
                        s.label.toLowerCase().includes(q) ||
                        s.code.toLowerCase().includes(q) ||
                        (s.nativeName || '').toLowerCase().includes(q) ||
                        (s.aliases || []).some((al) => al.toLowerCase().includes(q))
                      );
                    })
                    .map((sub) => (
                      <option key={`sec-sub-${sub.code}`} value={sub.code}>
                        {sub.label}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {(availableSubLanguages.length > 0 || uploadedSubCues) && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-zinc-200">🔊 Caption Voice Dub</span>
                  <button
                    type="button"
                    onClick={handleToggleSubtitleAudio}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition-all ${
                      isSubtitleAudioOn
                        ? 'bg-emerald-500 text-black border-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                        : 'bg-white/[0.06] text-zinc-300 border-white/15 hover:text-white'
                    }`}
                  >
                    {isSubtitleAudioOn ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBgmMode('keep_bgm');
                      voiceEngineRef.current?.setBgmMode('keep_bgm');
                      showHudFeedback('🎵 Keep BGM (Original Voice Removed)');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black border cursor-pointer transition-all truncate ${
                      bgmMode === 'keep_bgm'
                        ? 'bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 text-cyan-200 border-cyan-400/70 shadow-[0_0_10px_rgba(0,242,254,0.25)]'
                        : 'bg-white/[0.05] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    🎵 Keep BGM (Remove Voice)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBgmMode('mute_original');
                      voiceEngineRef.current?.setBgmMode('mute_original');
                      showHudFeedback('🔇 Original Audio Muted');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black border cursor-pointer transition-all truncate ${
                      bgmMode === 'mute_original'
                        ? 'bg-[#e50914]/25 text-red-200 border-red-400/70 shadow-[0_0_10px_rgba(229,9,20,0.3)]'
                        : 'bg-white/[0.05] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    🔇 Mute Original
                  </button>
                </div>
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-zinc-400 block">
                    AI Character Voice Cast:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 max-h-32 overflow-y-auto pr-0.5">
                    {(
                      [
                        { id: 'auto' as VoicePersonaMode, label: '🎭 Auto (4-Cast)' },
                        ...CORE_4_PERSONAS.map((pid) => ({
                          id: pid as VoicePersonaMode,
                          label: CHARACTER_PROFILES[pid].label.split('/')[0].trim(),
                        })),
                        ...(isAdmin
                          ? STUDIO_15_PERSONAS.filter((pid) => !CORE_4_PERSONAS.includes(pid)).map((pid) => ({
                              id: pid as VoicePersonaMode,
                              label: CHARACTER_PROFILES[pid].label.split('/')[0].trim(),
                            }))
                          : []),
                      ] as const
                    ).map((vp) => (
                      <button
                        key={`cap-vp-${vp.id}`}
                        type="button"
                        onClick={() => {
                          setVoicePersona(vp.id);
                          voiceEngineRef.current?.setVoicePersona(vp.id);
                          showHudFeedback(`🎙️ AI Voice Cast: ${vp.label}`);
                        }}
                        className={`px-2 py-1 rounded-lg text-[9.5px] font-black border cursor-pointer transition-all truncate ${
                          voicePersona === vp.id
                            ? 'bg-[#ff1e56] text-white border-pink-300 shadow-[0_0_10px_rgba(255,30,86,0.45)]'
                            : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {vp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-zinc-200 block">Cultural Phrase Lens</span>
                <span className="text-[10px] text-zinc-400 block truncate">
                  Subtle honorific &amp; K/C-drama term definitions
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCulturalGlossaryOn((prev) => {
                    const next = !prev;
                    if (!next) setCulturalLensToast(null);
                    showHudFeedback(next ? 'Cultural Phrase Lens: ON' : 'Cultural Phrase Lens: OFF');
                    return next;
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition-all shrink-0 ${
                  isCulturalGlossaryOn
                    ? 'bg-cyan-400 text-black border-cyan-200'
                    : 'bg-white/[0.06] text-zinc-300 border-white/15 hover:text-white'
                }`}
              >
                {isCulturalGlossaryOn ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'white', label: 'White', hex: '#ffffff' },
                    { id: 'silver', label: 'Silver', hex: '#d4dae4' },
                    { id: 'slate', label: 'Slate', hex: '#a8b0be' },
                    { id: 'yellow', label: 'Gold', hex: '#FFEA3B' },
                    { id: 'cyan', label: 'Cyan', hex: '#00F2FE' },
                  ] as const
                ).map((col) => (
                  <button
                    type="button"
                    key={`pop-col-${col.id}`}
                    onClick={() => setSubColor(col.id)}
                    title={col.label}
                    style={{ backgroundColor: col.hex }}
                    className={`w-5 h-5 rounded-full cursor-pointer border-2 transition-transform ${
                      subColor === col.id ? 'border-white scale-110 shadow-[0_0_10px_#fff]' : 'border-black/60 opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                  <button
                    type="button"
                    key={`pop-sz-${sz}`}
                    onClick={() => setSubFontSize(sz)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase cursor-pointer ${
                      subFontSize === sz ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : sz === 'lg' ? 'L' : 'XL'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[10px]">
              <div className="flex items-center gap-1">
                <span className="text-zinc-400 font-bold mr-0.5">BG:</span>
                {(['off', 'soft', 'dark'] as const).map((bg) => (
                  <button
                    type="button"
                    key={`pop-bg-${bg}`}
                    onClick={() => setSubBgStyle(bg)}
                    className={`px-1.5 py-0.5 rounded font-black capitalize cursor-pointer ${
                      subBgStyle === bg ? 'bg-cyan-400 text-black' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {bg}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-zinc-400 font-bold mr-0.5">Pos:</span>
                {(['low', 'mid', 'high'] as const).map((pos) => (
                  <button
                    type="button"
                    key={`pop-pos-${pos}`}
                    onClick={() => setSubPosOffset(pos)}
                    className={`px-1.5 py-0.5 rounded font-black capitalize cursor-pointer ${
                      subPosOffset === pos ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-white/10 text-[10px]">
              <span className="text-zinc-400 font-bold">
                CC Sync:{' '}
                <strong className="text-cyan-300 font-mono">
                  {subSyncOffset >= 0 ? `+${subSyncOffset.toFixed(1)}s` : `${subSyncOffset.toFixed(1)}s`}
                </strong>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSubSyncOffset((v) => Number((v - 0.5).toFixed(1)))}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-black cursor-pointer"
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  onClick={() => setSubSyncOffset(0)}
                  className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/15 text-zinc-300 font-bold cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setSubSyncOffset((v) => Number((v + 0.5).toFixed(1)))}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-black cursor-pointer"
                >
                  +0.5s
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderStudioToolsDeck = () => (
    <div className="rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-2xl border border-white/15 p-3.5 space-y-3 animate-fade-in max-md:max-h-[42dvh] max-md:overflow-y-auto overscroll-contain touch-pan-y pb-20">
      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-2.5">
        {(
          [
            { id: 'audio' as StudioTab, label: '🔊 Audio & 200% Boost' },
            { id: 'screen' as StudioTab, label: '🎬 Screen, Zoom & Ambilight' },
            { id: 'vault' as StudioTab, label: '🔖 Scene Snap, Loop & Vault' },
            { id: 'party' as StudioTab, label: '👯‍♂️ Watch Party, CC & Timer' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveStudioTab(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
              activeStudioTab === tab.id
                ? 'bg-[#e50914] text-white border-red-400/50 shadow-[0_0_14px_rgba(229,9,20,0.4)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 border-white/10'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Audio EQ & 200% Volume Booster */}
      {activeStudioTab === 'audio' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider mr-1">
              🎛️ Cinema EQ:
            </span>
            {(
              [
                { id: 'normal' as AudioEqMode, label: 'Normal', msg: '🎛️ EQ: Normal Studio' },
                { id: 'dialogue' as AudioEqMode, label: '🗣️ Clear Dialogue', msg: '🗣️ Dialogue Vocal Booster (+7dB) ON' },
                { id: 'bass3d' as AudioEqMode, label: '🔊 3D Cinema Bass', msg: '🔊 3D Surround Bass (+8dB) ON' },
                { id: 'night' as AudioEqMode, label: '🌙 Night Mode', msg: '🌙 Night Volume Compressor ON' },
              ] as const
            ).map((eq) => (
              <button
                key={eq.id}
                onClick={() => {
                  setAudioEqMode(eq.id);
                  showHudFeedback(eq.msg);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                  audioEqMode === eq.id
                    ? 'bg-emerald-500 text-black border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.45)]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
                }`}
              >
                {eq.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 min-w-[220px] items-center gap-3">
              <span className="text-[11px] font-black text-amber-300 uppercase tracking-wider shrink-0">
                ⚡ Volume Boost:
              </span>
              <input
                type="range"
                min={100}
                max={200}
                step={5}
                value={volumeBoost}
                onChange={(e) => setVolumeBoost(Number(e.target.value))}
                className="flex-1 h-1.5 accent-amber-400 cursor-pointer"
                aria-label="VIP Volume Boost Slider"
              />
              <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-xs font-black tabular-nums shrink-0">
                {volumeBoost}%
              </span>
            </div>

            {wantsAudioStudio && !audibleCorsSupported && resolvedPlayerSource?.type === 'video' && (
              <span className="text-[10px] font-bold text-zinc-400">
                ℹ️ Direct playback safe mode active on this CDN host
              </span>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Screen Fit, Ambilight, Eye-Care, Touch Lock & Mini-Player */}
      {activeStudioTab === 'screen' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider mr-1">
              📐 Screen Fit:
            </span>
            {(
              [
                { id: 'contain' as VideoFitMode, label: 'Default (16:9)' },
                { id: 'cover' as VideoFitMode, label: '🔍 Fill / Zoom' },
                { id: 'stretch' as VideoFitMode, label: '↔ Stretch' },
              ] as const
            ).map((fit) => (
              <button
                key={fit.id}
                onClick={() => {
                  setVideoFitMode(fit.id);
                  showHudFeedback(`📐 Screen Fit: ${fit.label}`);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                  videoFitMode === fit.id
                    ? 'bg-sky-500 text-black border-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
                }`}
              >
                {fit.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setIsAmbilightOn((v) => !v);
                showHudFeedback(!isAmbilightOn ? '🌈 Ambilight Glow ON' : '🌈 Ambilight Glow OFF');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                isAmbilightOn
                  ? 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white border-[#ff1e56]/60 shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
              }`}
            >
              🌈 Ambilight Glow
            </button>

            <button
              onClick={() => {
                setIsEyeCareOn((v) => !v);
                showHudFeedback(!isEyeCareOn ? '🕶️ 2 AM Eye-Care Filter ON' : '🕶️ Eye-Care Filter OFF');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                isEyeCareOn
                  ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
              }`}
            >
              🕶️ 2 AM Eye-Care
            </button>

            <button
              onClick={() => setIsTouchLocked(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-black bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/15 flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>🔒 Lock Screen Touch</span>
            </button>

            {onToggleMiniPlayer && (
              <button
                onClick={onToggleMiniPlayer}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-500/20 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-400/45 flex items-center gap-1.5 cursor-pointer"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
                <span>🖼️ Mini-Player (Browse Home)</span>
              </button>
            )}

            {resolvedPlayerSource?.type === 'video' &&
              typeof document !== 'undefined' &&
              document.pictureInPictureEnabled && (
              <button
                onClick={handleNativePiP}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/15 cursor-pointer"
              >
                📺 OS PiP Window
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HD Scene Snapshot, A-B Looper & Personal Scene Vault */}
      {activeStudioTab === 'vault' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSceneSnapshot}
              className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/15 flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span>📸 Snap HD Scene</span>
            </button>

            <button
              onClick={handleToggleABLoop}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 cursor-pointer transition-all ${
                loopPointA !== null
                  ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56]/60 shadow-[0_0_15px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>
                {loopPointA === null
                  ? '🔁 Set Loop A'
                  : loopPointB === null
                  ? `🔁 Set Loop B (A: ${formatTimeSeconds(loopPointA)})`
                  : `🔁 Clear Loop (${formatTimeSeconds(loopPointA)} → ${formatTimeSeconds(loopPointB)})`}
              </span>
            </button>

            {loopPointA !== null && (
              <button
                onClick={handleCopyClipLink}
                className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/45 flex items-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>🔗 Copy Clip Link</span>
              </button>
            )}

            <button
              onClick={handleSaveMoment}
              className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-[#e50914]/20 hover:bg-[#e50914] text-red-200 hover:text-white border border-red-400/40 flex items-center gap-1.5 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>🔖 Save Moment</span>
            </button>
          </div>

          {sceneBookmarks.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              <span className="text-[10px] font-black text-zinc-400 uppercase tracking-wider">
                Scene Vault:
              </span>
              {sceneBookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] border border-white/15 pl-2.5 pr-1 py-1 text-[11px] font-black text-zinc-200"
                >
                  <button onClick={() => handleJumpToBookmark(bm)} className="hover:text-amber-300 cursor-pointer">
                    🔖 {bm.label}
                  </button>
                  <button
                    onClick={() => setSceneBookmarks(deleteSceneBookmark(drama.id, bm.id))}
                    className="p-0.5 text-zinc-400 hover:text-red-400 cursor-pointer"
                    title="Remove Bookmark"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400">
              Tap 🔖 Save Moment during your favorite scene to jump back anytime.
            </p>
          )}
        </div>
      )}

      {/* TAB 4: Watch Party, Custom Subtitles (CC), Danmaku & Sleep Timer */}
      {activeStudioTab === 'party' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleStartWatchParty}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 cursor-pointer ${
                watchPartyRoom
                  ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56]/60 shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{watchPartyRoom ? `👯‍♂️ Copy Party #${watchPartyRoom} Link` : '👯‍♂️ 1-Click Watch Party'}</span>
            </button>

            <button
              onClick={() => setIsDanmakuOn((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                isDanmakuOn
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                  : 'bg-white/[0.04] text-zinc-400 border-white/10'
              }`}
            >
              💬 Live Hype: {isDanmakuOn ? 'ON' : 'OFF'}
            </button>

            {(['🔥 Goosebumps!', '😍 Best Scene!', '🤯 Plot Twist!', '😭 Crying!'] as const).map((stamp) => (
              <button
                key={stamp}
                onClick={() => handleStampDanmaku(stamp)}
                className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-[#e50914] text-white text-[11px] font-black border border-white/10 cursor-pointer transition-all"
              >
                {stamp}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            {availableSubLanguages.length > 0 || isAdmin ? (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
                <span className="text-[11px] font-black text-sky-300 uppercase tracking-wider flex items-center gap-1 mr-1 shrink-0">
                  <Captions className="w-3.5 h-3.5" />
                  <span>CC ({availableSubLanguages.length} A–Z):</span>
                </span>
                <button
                  onClick={() => handleSelectSubLang('off')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer shrink-0 ${
                    activeSubLang === 'off'
                      ? 'bg-sky-500 text-black border-sky-300'
                      : 'bg-[#141622] text-zinc-300 border-white/10'
                  }`}
                >
                  Off
                </button>
                {availableSubLanguages.map((sub) => (
                  <button
                    key={`studio-sub-${sub.code}`}
                    onClick={() => handleSelectSubLang(sub.code)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer whitespace-nowrap shrink-0 ${
                      activeSubLang === sub.code
                        ? 'bg-sky-500 text-black border-sky-300'
                        : 'bg-[#141622] text-zinc-300 border-white/10'
                    }`}
                  >
                    {sub.englishName || sub.label}
                  </button>
                ))}
                {isAdmin && uploadedSubCues && (
                  <button
                    onClick={() => handleSelectSubLang('local')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                      activeSubLang === 'local'
                        ? 'bg-sky-500 text-black border-sky-300'
                        : 'bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl text-zinc-300 border-white/10'
                    }`}
                  >
                    📄 {uploadedSubCues.label}
                  </button>
                )}
                {isAdmin && (
                  <>
                    <input
                      ref={subtitleFileInputRef}
                      type="file"
                      accept=".srt,.vtt,.md.srt,.txt"
                      onChange={handleSubtitleFileUpload}
                      className="hidden"
                    />
                    <button
                      onClick={() => subtitleFileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-white/[0.06] hover:bg-white/[0.12] text-amber-200 border border-amber-400/30 cursor-pointer"
                    >
                      + Admin Upload .SRT/.MD.SRT
                    </button>
                  </>
                )}

                {activeSubLang !== 'off' && (
                  <>
                    <span className="text-zinc-600 mx-0.5">|</span>
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => setSubFontSize(sz)}
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase cursor-pointer ${
                          subFontSize === sz ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
                      </button>
                    ))}
                    {(['white', 'silver', 'slate', 'yellow', 'cyan'] as const).map((col) => (
                      <button
                        key={col}
                        onClick={() => setSubColor(col)}
                        className={`px-2 py-0.5 rounded text-[10px] font-black capitalize cursor-pointer border ${
                          subColor === col ? 'border-white scale-105' : 'border-white/15 opacity-70'
                        } ${col === 'silver' ? 'text-[#d4dae4]' : col === 'slate' ? 'text-[#a8b0be]' : col === 'yellow' ? 'text-[#FFEA3B]' : col === 'cyan' ? 'text-[#00F2FE]' : 'text-white'}`}
                      >
                        {col}
                      </button>
                    ))}
                  </>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-indigo-300 uppercase tracking-wider flex items-center gap-1 mr-1">
                <Moon className="w-3.5 h-3.5" />
                <span>Sleep:</span>
              </span>
              {(
                [
                  { id: 'off' as SleepTimerMode, label: 'OFF' },
                  { id: '15m' as SleepTimerMode, label: '15m' },
                  { id: '30m' as SleepTimerMode, label: '30m' },
                  { id: '45m' as SleepTimerMode, label: '45m' },
                  { id: '60m' as SleepTimerMode, label: '60m' },
                  { id: 'end_of_ep' as SleepTimerMode, label: 'End of Ep' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => {
                    setSleepTimerMode(st.id);
                    showHudFeedback(st.id === 'off' ? '🌙 Sleep Timer Off' : `🌙 Sleep Timer: ${st.label}`);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                    sleepTimerMode === st.id
                      ? 'bg-indigo-500 text-white border-indigo-300'
                      : 'bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl text-zinc-300 border-white/10'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const scrollToDetailSection = (sec: 'about' | 'cast' | 'director' | 'episodes' | 'download' | 'similar') => {
    setActiveDetailNav(sec);
    const el = document.getElementById(`detail-sec-${sec}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Unified 3 Full-Screen Drill-Down Sub-Views (Cast Directory / Actor Profile / Director Profile)
  const renderDrillDownSubView = () => {
    if (detailSubView === 'cast-directory') {
      const members = resolvedCastAndDirector.cast;
      const directorsList = resolvedCastAndDirector.directors;
      const isLeadMember = (m: CastMemberProfile) =>
        m.roleTier === 'Main / Lead' || m.roleType === 'Lead Actor' || m.roleType === 'Main Cast';
      const filteredMembers =
        castDirFilter === 'lead'
          ? members.filter(isLeadMember)
          : castDirFilter === 'supporting'
          ? members.filter((m) => !isLeadMember(m))
          : castDirFilter === 'crew'
          ? []
          : members;

      const leadMembersGroup = filteredMembers.filter(isLeadMember);
      const supportingMembersGroup = filteredMembers.filter((m) => !isLeadMember(m));

      const renderCastCard = (member: CastMemberProfile, idx: number, prefix: string) => {
        const portrait = castPhotoMap[member.name] || generateCastPortraitFallbackUrl(member.name);
        const isLead = isLeadMember(member);
        return (
          <button
            key={`${prefix}-${member.name}-${idx}`}
            type="button"
            onClick={() => handleOpenActorHub(member.name, member)}
            className="rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-[#ff1e56]/60 overflow-hidden text-left cursor-pointer group transition-all flex flex-col"
          >
            <div className="aspect-[3/4] w-full bg-zinc-900 relative overflow-hidden">
              <img
                src={portrait}
                alt={member.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black via-black/60 to-transparent" />
              <span
                className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                  isLead
                    ? 'bg-[#e50914]/90 text-white border-red-300/40'
                    : 'bg-black/75 text-zinc-200 border-white/20'
                }`}
              >
                {member.roleTier || member.roleType}
              </span>
            </div>
            <div className="p-2.5 space-y-1 flex-1 flex flex-col">
              <p className="text-xs sm:text-sm font-black text-white truncate">{member.name}</p>
              <p className="text-[10.5px] text-[#ff7a00] font-bold truncate">
                {member.characterName ? `as ${member.characterName}` : 'Series Cast'}
              </p>
              {member.characterDescription && (
                <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2 pt-0.5">
                  {member.characterDescription}
                </p>
              )}
            </div>
          </button>
        );
      };

      const subJsx = (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="afp-app-modal-frame fixed inset-0 z-[99999] overflow-y-auto overscroll-contain touch-pan-y bg-[#07070c] text-white flex flex-col pb-28 animate-fade-in"
        >
          <header className="sticky top-0 z-40 px-4 sm:px-8 h-14 bg-[#0b0d17]/70 max-md:bg-[#080a12] backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDetailSubView('main')}
              className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#e50914] text-white text-xs sm:text-sm font-black border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Cast &amp; Crew</span>
            </button>
            <span className="text-xs sm:text-sm font-black text-zinc-300 truncate">
              {drama.title} • Characters Encyclopedia
            </span>
          </header>

          <div className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-5 space-y-6">
            {/* Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: 'all', label: `All (${members.length + directorsList.length})` },
                  { id: 'lead', label: `🌟 Main & Lead (${members.filter(isLeadMember).length})` },
                  { id: 'supporting', label: `🎭 Supporting (${members.filter((m) => !isLeadMember(m)).length})` },
                  { id: 'crew', label: '🎬 Crew & Director' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCastDirFilter(tab.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-black whitespace-nowrap border transition-all cursor-pointer ${
                    castDirFilter === tab.id
                      ? 'bg-[#e50914] text-white border-red-400/60 shadow-[0_0_16px_rgba(229,9,20,0.4)]'
                      : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {leadMembersGroup.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <span>🌟 Main &amp; Lead Characters</span>
                  <span className="text-[11px] font-bold text-zinc-400">({leadMembersGroup.length})</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4">
                  {leadMembersGroup.map((member, idx) => renderCastCard(member, idx, 'dir-lead'))}
                </div>
              </div>
            )}

            {supportingMembersGroup.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-black text-zinc-200 uppercase tracking-wider flex items-center gap-2">
                  <span>🎭 Supporting Characters &amp; Cameos</span>
                  <span className="text-[11px] font-bold text-zinc-400">({supportingMembersGroup.length})</span>
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4">
                  {supportingMembersGroup.map((member, idx) => renderCastCard(member, idx, 'dir-supp'))}
                </div>
              </div>
            )}

            {(castDirFilter === 'all' || castDirFilter === 'crew') && directorsList.length > 0 && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-black text-zinc-400 uppercase tracking-wider">Director &amp; Creative Team</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {directorsList.map((dir, i) => {
                    const dirPortrait =
                      (i === 0 ? directorPhotoUrl : castPhotoMap[dir.name]) ||
                      generateCastPortraitFallbackUrl(dir.name);
                    return (
                      <button
                        key={`dir-crew-${dir.name}-${i}`}
                        type="button"
                        onClick={() => handleOpenDirectorHub(dir)}
                        className="p-3.5 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-amber-400/50 flex items-center gap-3.5 text-left cursor-pointer transition-all"
                      >
                        <img
                          src={dirPortrait}
                          alt={dir.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-2xl object-cover object-top border border-white/15 shrink-0 bg-zinc-900"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9.5px] font-black uppercase">
                            🎬 {dir.role}
                          </span>
                          <p className="text-sm font-black text-white truncate">{dir.name}</p>
                          <p className="text-[11px] text-zinc-400 line-clamp-1">{dir.bio}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      );
      return typeof document !== 'undefined' ? createPortal(subJsx, document.body) : null;
    }

    if (detailSubView === 'actor-profile' && activeActorModal) {
      const actorName = activeActorModal.profile?.name || activeActorModal.name;
      const portrait =
        activeActorModal.profile?.photoUrl ||
        castPhotoMap[activeActorModal.name] ||
        generateCastPortraitFallbackUrl(actorName);
      const needle = actorName.trim().toLowerCase();
      const asiaFlixMatches = allDramas.filter((d) => {
        const pool = [...(d.leadCast || []), ...(d.cast || [])].map((c) => c.toLowerCase());
        return pool.some((c) => c.includes(needle) || needle.includes(c));
      });

      const actorJsx = (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="afp-app-modal-frame fixed inset-0 z-[99999] overflow-y-auto overscroll-contain touch-pan-y bg-[#07070c] text-white flex flex-col pb-28 animate-fade-in"
        >
          <header className="sticky top-0 z-40 px-4 sm:px-8 h-14 bg-[#0b0d17]/70 max-md:bg-[#080a12] backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDetailSubView('main')}
              className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#e50914] text-white text-xs sm:text-sm font-black border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setDetailSubView('cast-directory')}
              className="text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
            >
              All Cast &amp; Crew
            </button>
          </header>

          <div className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
            {activeActorModal.loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2 className="w-8 h-8 animate-spin text-[#e50914]" />
                <p className="text-xs font-bold">Loading actor biography &amp; filmography...</p>
              </div>
            ) : (
              <>
                <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#121420] to-[#0a0b12] border border-white/10 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                  <img
                    src={portrait}
                    alt={actorName}
                    referrerPolicy="no-referrer"
                    className="w-32 h-32 sm:w-36 sm:h-44 rounded-3xl object-cover object-top border-2 border-[#ff1e56]/40 shadow-[0_12px_40px_rgba(229,9,20,0.28)] shrink-0 bg-zinc-900"
                  />
                  <div className="flex-1 min-w-0 text-center sm:text-left space-y-2.5">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#e50914]/20 border border-[#ff1e56]/40 text-[#ff8aa6] text-[10.5px] font-black uppercase">
                        🎭 {activeActorModal.roleLabel || 'Featured Cast'}
                      </span>
                      {activeActorModal.profile?.country && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-200 text-[10.5px] font-bold">
                          {activeActorModal.profile.country}
                        </span>
                      )}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{actorName}</h2>
                    {activeActorModal.character && (
                      <p className="text-xs font-bold text-amber-300">
                        Role in {drama.title}: {activeActorModal.character}
                      </p>
                    )}

                    {/* Quick Facts Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-left">
                      <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block">Born</span>
                        <span className="text-xs font-black text-white">
                          {activeActorModal.profile?.dob || 'Asian Entertainment Star'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block">Active / Debut</span>
                        <span className="text-xs font-black text-white">
                          {activeActorModal.profile?.debutYear || `${drama.releaseYear} Era`}
                        </span>
                      </div>
                      <div className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-black/40 border border-white/10">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block">Origin</span>
                        <span className="text-xs font-black text-white">
                          {activeActorModal.profile?.country || drama.country || drama.category}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Biography */}
                <div className="p-5 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 space-y-2.5">
                  <h3 className="text-xs font-black text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#ff1e56]" />
                    <span>Biography</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {activeActorModal.profile?.bio || `${actorName} is a featured cast member in ${drama.title}.`}
                  </p>
                  {activeActorModal.profile?.wikiUrl && (
                    <a
                      href={activeActorModal.profile.wikiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:underline pt-1"
                    >
                      Read Full Biography ↗
                    </a>
                  )}
                </div>

                {/* Notable Filmography */}
                {activeActorModal.profile?.notableWorks && activeActorModal.profile.notableWorks.length > 0 && (
                  <div className="p-5 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 space-y-2.5">
                    <h3 className="text-xs font-black text-zinc-400 uppercase tracking-wider">Notable Credits</h3>
                    <div className="flex flex-wrap gap-2">
                      {activeActorModal.profile.notableWorks.map((work, wi) => (
                        <span
                          key={`work-${wi}`}
                          className="px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-bold text-zinc-200"
                        >
                          🎬 {work}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Streaming on AsiaFlix */}
                {asiaFlixMatches.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-zinc-400 uppercase tracking-wider">
                      Streaming on AsiaFlix ({asiaFlixMatches.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {asiaFlixMatches.map((m) => (
                        <button
                          key={`actor-af-${m.id}`}
                          type="button"
                          onClick={() => {
                            setDetailSubView('main');
                            onSelectDrama?.(m);
                          }}
                          className="p-3 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-[#e50914]/60 flex items-center gap-3 text-left cursor-pointer transition-all"
                        >
                          <img
                            src={m.poster}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="w-14 h-20 rounded-xl object-cover shrink-0 bg-zinc-900 border border-white/10"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-black text-white truncate">{m.title}</p>
                            <p className="text-[11px] text-zinc-400 font-semibold truncate">
                              {m.category} · ⭐ {m.rating}
                            </p>
                            <span className="inline-block px-2 py-0.5 rounded bg-[#e50914]/20 text-red-300 text-[10px] font-black">
                              {m.defaultAudio}
                            </span>
                          </div>
                          <Play className="w-4 h-4 text-[#e50914] fill-current shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      );
      return typeof document !== 'undefined' ? createPortal(actorJsx, document.body) : null;
    }

    // Sub-View 3: Director Profile & Filmography
    const activeDir = selectedDirector || resolvedCastAndDirector.director;
    const dirPortrait =
      directorPhotoUrl ||
      castPhotoMap[activeDir.name] ||
      generateCastPortraitFallbackUrl(activeDir.name);
    const dirNeedle = activeDir.name.trim().toLowerCase();
    const directedShows = allDramas.filter((d) => {
      if (d.id === drama.id) return true;
      const dDir = (d.director || '').toLowerCase();
      return dirNeedle && !dirNeedle.includes('studio director') && dDir.includes(dirNeedle);
    });

    const dirJsx = (
      <div
        onWheel={(e) => e.stopPropagation()}
        className="afp-app-modal-frame fixed inset-0 z-[99999] overflow-y-auto overscroll-contain touch-pan-y bg-[#07070c] text-white flex flex-col pb-28 animate-fade-in"
      >
        <header className="sticky top-0 z-40 px-4 sm:px-8 h-14 bg-[#0b0d17]/70 max-md:bg-[#080a12] backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDetailSubView('main')}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#e50914] text-white text-xs sm:text-sm font-black border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Director</span>
          </button>
          <span className="text-xs font-bold text-zinc-400 truncate">{drama.title}</span>
        </header>

        <div className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#141522] to-[#0a0b12] border border-amber-500/25 flex flex-col sm:flex-row items-center sm:items-start gap-5">
            <img
              src={dirPortrait}
              alt={activeDir.name}
              referrerPolicy="no-referrer"
              className="w-28 h-28 sm:w-32 sm:h-36 rounded-3xl object-cover object-top border-2 border-amber-400/50 shadow-xl shrink-0 bg-zinc-900"
            />
            <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10.5px] font-black uppercase">
                <Clapperboard className="w-3 h-3" />
                <span>{activeDir.role || 'Film & Television Director'}</span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">{activeDir.name}</h2>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{activeDir.bio}</p>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-black text-zinc-400 uppercase tracking-wider">
              Works Directed on AsiaFlix ({directedShows.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {directedShows.map((show) => (
                <button
                  key={`dir-work-${show.id}`}
                  type="button"
                  onClick={() => {
                    setDetailSubView('main');
                    if (show.id !== drama.id) onSelectDrama?.(show);
                  }}
                  className="p-3 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-amber-400/50 flex items-center gap-3 text-left cursor-pointer transition-all"
                >
                  <SmartImage
                    urls={[show.poster, show.thumbnailUrl, show.heroBanner2, show.heroBanner, show.backdrop]}
                    alt={show.title}
                    wsrvSuffix="&w=400&output=webp&n=-1"
                    className="w-16 h-24 rounded-xl object-cover shrink-0 bg-zinc-900 border border-white/10"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-black text-white truncate">{show.title}</p>
                    <p className="text-[11px] text-zinc-400 font-semibold">
                      {show.releaseYear} · {show.category} · ⭐ {show.rating}
                    </p>
                    <p className="text-[11px] text-zinc-300 line-clamp-2">{show.synopsis}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(dirJsx, document.body) : null;
  };

  // Unified 5-Section Series Details Architecture (Mobile + Desktop)
  const renderSeriesDetailsSections = (compactMobile: boolean) => {
    const authenticSynopsis = effectiveSynopsis;
    const synopsisParagraphs = authenticSynopsis
      ? authenticSynopsis
          .split(/\n{2,}|\r?\n/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0)
      : [];
    const visibleStoryParagraphs = isAboutExpanded
      ? synopsisParagraphs
      : synopsisParagraphs.slice(0, 2);
    const hasMoreStoryline =
      synopsisParagraphs.length > 2 ||
      synopsisParagraphs.join('\n').length > 520;
    const totalEpDisplay = isMovie
      ? 'Full Movie'
      : `${Math.max(episodesForActiveAudio.length, activeTrackStreamables.length, totalEpisodesNum)} Episodes`;
    const castPreview = resolvedCastAndDirector.cast.slice(0, compactMobile ? 6 : 10);
    const directorObj = resolvedCastAndDirector.director;
    const directorPortrait =
      directorPhotoUrl ||
      castPhotoMap[directorObj.name] ||
      generateCastPortraitFallbackUrl(directorObj.name);

    return (
      <div className={compactMobile ? 'px-3 pt-2.5 space-y-5 flex-1' : 'space-y-6'}>
        {frontSuccess && (
          <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black flex items-center justify-between shadow-lg">
            <span>👑 "{drama.title}" is now #1 Front Spotlight on the portal!</span>
            <span className="text-[10px] bg-amber-500 text-black px-2 py-0.5 rounded font-black">#1 FRONT</span>
          </div>
        )}

        {(drama.issueText || drama.issueFixedText) && (
          <div className="space-y-2">
            {drama.issueText && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
                <span className="font-black text-amber-300">⚠️ Known Issue Under Fix: </span>
                <span>{drama.issueText}</span>
              </div>
            )}
            {drama.issueFixedText && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 text-xs">
                <span className="font-black text-emerald-300">✅ Resolved: </span>
                <span>{drama.issueFixedText}</span>
              </div>
            )}
          </div>
        )}

        {/* 5-Section Navigation Bar (scrolls naturally with page) */}
        <nav
          aria-label="Series Details Sections"
          className="relative z-20 -mx-1 px-2 py-2 bg-[#07070c]/92 max-md:bg-[#080a12] backdrop-blur-xl border-y border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {(
            [
              { id: 'about', label: 'About' },
              { id: 'cast', label: 'Cast & Crew' },
              { id: 'director', label: 'Director' },
              { id: 'episodes', label: isMovie ? 'Audio & Play' : 'Episodes' },
              ...(activeAudio === 'Hindi Dubbed' &&
              (episodesForActiveAudio.some((ep) => Boolean(sanitizeMediaOrVaultUrl(ep.pixelDrainUrl))) ||
                (isMovie && Boolean(sanitizeMediaOrVaultUrl(drama.moviePixelDrainUrl || episodesForActiveAudio[0]?.pixelDrainUrl))))
                ? [{ id: 'download' as const, label: 'Download' }]
                : []),
              { id: 'similar', label: 'Similar Series' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToDetailSection(item.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                activeDetailNav === item.id
                  ? 'bg-[#e50914] text-white shadow-[0_0_14px_rgba(229,9,20,0.4)]'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* SECTION 1: ABOUT THIS SERIES + 6-ITEM SPECS CARD */}
        <section id="detail-sec-about" className="scroll-mt-28 space-y-3.5">
          <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#ff1e56]" />
                <span>About This Series</span>
              </h3>
              {!isMovie && (
                <button
                  type="button"
                  onClick={handleToggleFollowSeries}
                  className={`px-3 py-1 rounded-xl text-xs font-black border flex items-center gap-1.5 cursor-pointer transition-all ${
                    isFollowedSeries
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.3)]'
                      : 'bg-white/[0.07] hover:bg-[#e50914] border-white/15 text-white'
                  }`}
                >
                  <Bell className={`w-3.5 h-3.5 ${isFollowedSeries ? 'fill-emerald-300 text-emerald-300' : ''}`} />
                  <span>{isFollowedSeries ? '✅ Following' : '🔔 Follow'}</span>
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {visibleStoryParagraphs.map((paragraph, pIdx) => (
                <p
                  key={`about-para-${pIdx}`}
                  className={`text-xs sm:text-sm text-zinc-300 leading-relaxed whitespace-pre-line ${
                    !isAboutExpanded && synopsisParagraphs.length === 1 ? 'line-clamp-4' : ''
                  }`}
                >
                  {paragraph}
                </p>
              ))}
              {hasMoreStoryline && (
                <button
                  type="button"
                  onClick={() => setIsAboutExpanded((prev) => !prev)}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914]/20 to-[#ff1e56]/20 border border-[#ff1e56]/40 text-xs font-black text-[#ff4d6d] hover:text-white hover:border-[#ff1e56] shadow-[0_0_14px_rgba(255,30,86,0.2)] cursor-pointer transition-all"
                >
                  <span>{isAboutExpanded ? 'Show Less' : 'Read Full Storyline'}</span>
                  {isAboutExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            {/* 2-Column 6-Item Series Specs Card */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Category</span>
                <span className="text-xs sm:text-sm font-black text-white truncate block">{drama.category}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Audio Tracks</span>
                <span className="text-xs sm:text-sm font-black text-emerald-300 truncate block">
                  {availableTrackList.length} {availableTrackList.length > 1 ? 'Tracks' : 'Track'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Episodes</span>
                <span className="text-xs sm:text-sm font-black text-white truncate block">{totalEpDisplay}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Quality</span>
                <span className="text-xs sm:text-sm font-black text-amber-300 truncate block">1080p FHD</span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Rating</span>
                <span className="text-xs sm:text-sm font-black text-white flex items-center gap-1">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <span>{formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)}</span>
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.07]">
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Year</span>
                <span className="text-xs sm:text-sm font-black text-white">{effectiveHeroYear}</span>
              </div>
            </div>

            {((drama.hashtags && drama.hashtags.length > 0) || (drama.tags && drama.tags.length > 0)) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Array.from(new Set(drama.hashtags && drama.hashtags.length > 0 ? drama.hashtags : drama.tags)).map(
                  (tag, idx) => (
                    <span
                      key={`det-tag-${tag}-${idx}`}
                      className="text-[11px] font-bold text-red-400 bg-red-500/10 px-2.5 py-0.5 rounded-lg border border-red-500/20"
                    >
                      {tag.startsWith('#') ? tag : `#${tag}`}
                    </span>
                  )
                )}
              </div>
            )}
          </div>

          {/* Watchlist Status & Release Schedule Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 space-y-2">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                Watchlist Status
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(drama, 'want_to_watch')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    isWatchlisted && watchlistStatus === 'want_to_watch'
                      ? 'bg-amber-500 text-black'
                      : 'bg-white/[0.06] text-zinc-300 hover:text-white'
                  }`}
                >
                  🔖 Want to Watch
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(drama, 'watching')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    isWatchlisted && watchlistStatus === 'watching'
                      ? 'bg-sky-500 text-white'
                      : 'bg-white/[0.06] text-zinc-300 hover:text-white'
                  }`}
                >
                  ▶️ Watching
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(drama, 'completed')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    isWatchlisted && watchlistStatus === 'completed'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/[0.06] text-zinc-300 hover:text-white'
                  }`}
                >
                  ✅ Completed
                </button>
              </div>
            </div>

            <div
              className={`p-3.5 rounded-2xl border space-y-2 ${
                isDroppingToday
                  ? 'bg-gradient-to-r from-emerald-950/40 via-black/40 to-amber-950/30 border-emerald-500/40'
                  : 'bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Release Schedule</span>
                </span>
                {(drama.schedule || hasActiveTrackSchedules) && (
                  <button
                    type="button"
                    onClick={handleToggleReminder}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black border flex items-center gap-1 cursor-pointer ${
                      isReminded
                        ? 'bg-amber-400 text-black border-amber-200'
                        : 'bg-white/[0.06] text-amber-200 border-amber-400/35'
                    }`}
                  >
                    <Bell className={`w-3 h-3 ${isReminded ? 'fill-current' : ''}`} />
                    <span>{isReminded ? 'Reminded' : 'Remind Me'}</span>
                  </button>
                )}
              </div>
              <ReleaseCountdownBadge
                schedText={drama.activeTrackSchedules?.[0]?.scheduleText || drama.schedule}
              />
              {drama.schedule && drama.schedule.trim() ? (
                <p className="text-xs font-black text-amber-300">🗓️ Drops: {drama.schedule}</p>
              ) : (
                <p className="text-xs font-black text-emerald-300">✅ Full Series Completed</p>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 2: CAST & CREW HORIZONTAL PORTRAIT ROW */}
        <section id="detail-sec-cast" className="scroll-mt-28 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#ff1e56]" />
              <span>Cast &amp; Crew</span>
            </h3>
            {resolvedCastAndDirector.cast.length > 0 && (
              <button
                type="button"
                onClick={() => setDetailSubView('cast-directory')}
                className="text-xs font-black text-[#ff4d6d] hover:text-white flex items-center gap-0.5 cursor-pointer"
              >
                <span>See All</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {castPreview.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {castPreview.map((member, idx) => {
                const portrait = castPhotoMap[member.name] || generateCastPortraitFallbackUrl(member.name);
                return (
                  <button
                    key={`sec-cast-${member.name}-${idx}`}
                    type="button"
                    onClick={() => handleOpenActorHub(member.name, member)}
                    className="w-[120px] sm:w-[144px] shrink-0 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-[#ff1e56]/60 overflow-hidden text-left cursor-pointer group transition-all"
                  >
                    <div className="aspect-[3/4] w-full bg-zinc-900 relative overflow-hidden">
                      <img
                        src={portrait}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black via-black/60 to-transparent" />
                      <span
                        className={`absolute top-2 left-2 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${
                          member.roleType === 'Lead Actor' || member.roleType === 'Main Cast'
                            ? 'bg-[#e50914]/90 text-white border-red-300/40'
                            : 'bg-black/75 text-zinc-200 border-white/20'
                        }`}
                      >
                        {member.roleType}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs font-black text-white truncate">{member.name}</p>
                      <p className="text-[10px] text-zinc-400 font-semibold truncate">
                        {member.characterName || 'Starring'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 text-xs text-zinc-400">
              {wikiLoading ? 'Fetching verified cast portraits...' : 'Featured ensemble cast curated by AsiaFlix Studios.'}
            </div>
          )}
        </section>

        {/* SECTION 3: DIRECTOR FEATURE CARD */}
        <section id="detail-sec-director" className="scroll-mt-28 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <Clapperboard className="w-4 h-4 text-amber-400" />
              <span>Director</span>
            </h3>
            <button
              type="button"
              onClick={() => handleOpenDirectorHub(directorObj)}
              className="text-xs font-black text-amber-300 hover:text-white flex items-center gap-0.5 cursor-pointer"
            >
              <span>See All</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleOpenDirectorHub(directorObj)}
            className="w-full p-4 rounded-2xl bg-gradient-to-r from-[#11131e] to-[#0b0d14] hover:from-[#171a29] border border-white/10 hover:border-amber-400/50 flex items-center gap-4 text-left cursor-pointer group transition-all"
          >
            <img
              src={directorPortrait}
              alt={directorObj.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover object-top border border-amber-400/35 shrink-0 bg-zinc-900"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/35 text-amber-300 text-[9.5px] font-black uppercase">
                🎬 {directorObj.role}
              </span>
              <h4 className="text-sm sm:text-base font-black text-white truncate group-hover:text-amber-300 transition-colors">
                {directorObj.name}
              </h4>
              <p className="text-[11px] sm:text-xs text-zinc-400 line-clamp-2">{directorObj.bio}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-white shrink-0" />
          </button>
        </section>

        {/* EXCLUSIVE PRO FEATURE: Interactive Episode Peak Curve (TMDB Episode Ratings Arc) */}
        {!isMovie && (() => {
          const epNumsSource =
            episodesForActiveAudio.length > 0
              ? episodesForActiveAudio.map((ep) => extractNumericEp(ep.episodeNumber))
              : Object.keys(episodeMetaMap).map((k) => Number(k));
          const uniqueEpNums = Array.from(new Set(epNumsSource))
            .filter((n) => Number.isFinite(n) && n > 0)
            .sort((a, b) => a - b);
          const ratedPoints = uniqueEpNums
            .map((epNum) => {
              const meta = episodeMetaMap[epNum];
              const rating = typeof meta?.rating === 'number' && meta.rating > 0 ? meta.rating : 0;
              if (!rating) return null;
              return {
                ep: epNum,
                rating,
                title: meta?.title || `Episode ${epNum}`,
              };
            })
            .filter((item): item is { ep: number; rating: number; title: string } => Boolean(item));
          if (ratedPoints.length < 3) return null;

          const minRating = Math.min(...ratedPoints.map((p) => p.rating));
          const maxRating = Math.max(...ratedPoints.map((p) => p.rating));
          const span = Math.max(0.4, maxRating - minRating);
          const padX = 16;
          const width = 600;
          const coords = ratedPoints.map((pt, idx) => {
            const x =
              ratedPoints.length === 1
                ? width / 2
                : padX + (idx / (ratedPoints.length - 1)) * (width - padX * 2);
            const norm = (pt.rating - minRating) / span;
            const y = 52 - norm * 38;
            return { ...pt, x, y };
          });
          const peakPt = coords.reduce((best, cur) => (cur.rating > best.rating ? cur : best), coords[0]);
          const activeHoverPt =
            hoveredCurveEp !== null ? coords.find((c) => c.ep === hoveredCurveEp) || null : null;
          const { linePath, areaPath } = buildSmoothSvgCurve(coords);

          return (
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ff1e56]" />
                  <span className="text-[10.5px] font-black uppercase tracking-[0.18em] text-zinc-300">
                    Episode Rating Arc
                  </span>
                </div>
                <span className="text-[11px] font-bold text-zinc-300 tabular-nums truncate">
                  {activeHoverPt ? (
                    <>
                      <span className="text-white font-black">EP {activeHoverPt.ep}</span>
                      {' · '}
                      <span className="text-amber-300">★ {activeHoverPt.rating.toFixed(1)}</span>
                      {activeHoverPt.title ? ` — ${activeHoverPt.title}` : ''}
                    </>
                  ) : (
                    <>
                      Peak · <span className="text-white font-black">EP {peakPt.ep}</span>
                      {' · '}
                      <span className="text-amber-300">★ {peakPt.rating.toFixed(1)}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="relative w-full h-16">
                <svg
                  viewBox="0 0 600 64"
                  preserveAspectRatio="none"
                  className="w-full h-full overflow-visible"
                >
                  <defs>
                    <linearGradient id="afpCurveStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#ff1e56" />
                      <stop offset="50%" stopColor="#e50914" />
                      <stop offset="100%" stopColor="#ff4d6d" />
                    </linearGradient>
                    <linearGradient id="afpCurveFill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="rgba(229, 9, 20, 0.28)" />
                      <stop offset="100%" stopColor="rgba(229, 9, 20, 0.0)" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="url(#afpCurveFill)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="url(#afpCurveStroke)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  {coords.map((pt) => {
                    const isPeak = pt.ep === peakPt.ep;
                    const isHovered = hoveredCurveEp === pt.ep;
                    return (
                      <g
                        key={`arc-ep-${pt.ep}`}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredCurveEp(pt.ep)}
                        onMouseLeave={() => setHoveredCurveEp(null)}
                        onClick={() => {
                          const targetEp = activeTrackStreamables.find((s) => s.epNum === pt.ep);
                          if (targetEp) {
                            handleOpenStream(targetEp.epNum, activeAudio, targetEp.episodeKey);
                          }
                        }}
                      >
                        <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                        {(isPeak || isHovered) && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="5.5"
                            fill="rgba(255, 30, 86, 0.28)"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isPeak || isHovered ? 3.2 : 2.1}
                          fill={isPeak ? '#fbbf24' : isHovered ? '#ffffff' : '#ff1e56'}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          );
        })()}

        {/* SECTION 4: EPISODES & AUDIO TRACKS */}
        <section id="detail-sec-episodes" className="scroll-mt-28 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <Tv className="w-4 h-4 text-[#e50914]" />
              <span>{isMovie ? 'Audio Tracks & Stream' : 'Episodes'}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {!isMovie && activeSeasons.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeSeasons.map((s) => {
                    const isSelectedSeason = selectedSeason === s;
                    return (
                      <button
                        key={`season-pill-${s}`}
                        type="button"
                        onClick={() => setSelectedSeason(s)}
                        className={`px-3 py-1 rounded-full text-xs font-black border backdrop-blur-xl transition-all cursor-pointer ${
                          isSelectedSeason
                            ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white border-red-300/60 shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                            : 'bg-white/[0.07] hover:bg-white/[0.14] text-zinc-300 border-white/15'
                        }`}
                      >
                        Season {String(s).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsAntiSpoilerOn((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border flex items-center gap-1.5 cursor-pointer ${
                  isAntiSpoilerOn
                    ? 'bg-amber-500 text-black border-amber-300'
                    : 'bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl text-zinc-300 border-white/10'
                }`}
              >
                {isAntiSpoilerOn ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>Anti-Spoiler: {isAntiSpoilerOn ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>

          {/* Crisp Horizontal Stream Audio Category Tab Bar (Switches Episode List In-Place) */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1">
            <div className="flex items-center gap-2 shrink-0">
              {(['Original / Eng Sub', 'Hindi Fan Dubbed', 'Hindi Dubbed'] as AudioType[])
                .filter((tr) => availableTrackList.includes(tr))
                .map((audio) => {
                  const isSelected = activeAudio === audio;
                  const icon = audio === 'Hindi Dubbed' ? '🇮🇳' : audio.includes('Fan') ? '🎙️' : '🌐';
                  const tabLabel =
                    audio === 'Original / Eng Sub'
                      ? 'Original'
                      : audio.includes('Fan')
                      ? 'Hindi Fan Dubbed'
                      : 'Hindi Dubbed';
                  const trackCount =
                    streamablesByTrack[
                      audio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : (audio as keyof typeof streamablesByTrack)
                    ]?.length || 0;
                  return (
                    <button
                      key={`stream-tab-${audio}`}
                      type="button"
                      onClick={() => setActiveAudio(audio)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-[#e50914] text-white border-[#ff4d6d] shadow-[0_4px_14px_rgba(229,9,20,0.4)]'
                          : 'bg-[#12141c] hover:bg-[#1a1d28] text-zinc-200 border-white/15'
                      }`}
                    >
                      <span>{icon}</span>
                      <span>{tabLabel}</span>
                      {trackCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                            isSelected ? 'bg-black/30 text-white' : 'bg-white/10 text-zinc-400'
                          }`}
                        >
                          {trackCount}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            {currentAudioLink && (
              <button
                type="button"
                onClick={() => openTelegramDeepLink(currentAudioLink)}
                className="px-3 py-2 rounded-xl bg-[#0088cc]/20 hover:bg-[#0088cc]/35 border border-[#0088cc]/45 text-[#38bdf8] text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Open Track on Telegram"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </button>
            )}
          </div>

          {hasAnyHindiDownloadCenterData && (
            <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/[0.04] max-md:bg-[#0c0e18] border border-white/10 backdrop-blur-xl w-full sm:w-fit">
              {hasHindiWatchableStreams && (
                <button
                  type="button"
                  onClick={() => setEpisodeSectionMode('watch')}
                  className={`flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    episodeSectionMode === 'watch'
                      ? 'bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] text-white shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Stream</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setEpisodeSectionMode('download')}
                className={`flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  episodeSectionMode === 'download' || !hasHindiWatchableStreams
                    ? 'bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] text-white shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                    : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          )}

          {/* UNIFIED HORIZONTAL SINGLE-ROW DOWNLOAD TAB (PixelDrain, TeraBox, FileNext across Hindi Dubbed, Fan Dubbed & Original/Eng Sub) */}
          {episodeSectionMode === 'download' && hasAnyHindiDownloadCenterData ? (
            <div className="space-y-2.5">
              {(() => {
                type DlBtn = { key: string; label: string; url: string; host: 'pixeldrain' | 'terabox' | 'filenext' | 'generic' };
                const makeBtns = (
                  px?: string,
                  tb?: string,
                  fn?: string,
                  q1080?: string,
                  q720?: string,
                  q480?: string
                ): DlBtn[] => {
                  const list: DlBtn[] = [];
                  const seen = new Set<string>();
                  const pushUrl = (raw: string | undefined, forcedHost?: DlBtn['host'], customLabel?: string) => {
                    const clean = sanitizeMediaOrVaultUrl(raw);
                    if (!clean || seen.has(clean)) return;
                    const isTb = forcedHost === 'terabox' || isTeraBoxHostUrl(clean);
                    const isFn = forcedHost === 'filenext' || isFileNextHostUrl(clean);
                    const isPx = forcedHost === 'pixeldrain' || clean.startsWith('afp_vault://pd.') || /pixeldrain\.|pd\./i.test(clean);
                    const host: DlBtn['host'] = isTb ? 'terabox' : isFn ? 'filenext' : isPx ? 'pixeldrain' : 'generic';
                    seen.add(clean);
                    list.push({
                      key: `${host}-${clean.slice(-12)}`,
                      label:
                        customLabel ||
                        (host === 'pixeldrain'
                          ? 'Watch / Download'
                          : 'Download'),
                      url: clean,
                      host,
                    });
                  };
                  pushUrl(px, 'pixeldrain', 'Watch / Download');
                  pushUrl(q1080);
                  pushUrl(q720);
                  pushUrl(q480);
                  pushUrl(tb, 'terabox', 'TeraBox');
                  pushUrl(fn, 'filenext', 'FileNext');
                  return list;
                };

                const isHindiMainTrack = activeAudio === 'Hindi Dubbed';
                const rows: Array<{
                  id: string;
                  epNum: number;
                  badge: string;
                  title: string;
                  thumbUrls: Array<string | undefined>;
                  buttons: DlBtn[];
                }> = isMovie
                  ? [
                      {
                        id: `unified-mv-${drama.id}`,
                        epNum: 1,
                        badge: 'FULL MOVIE',
                        title: drama.title,
                        thumbUrls: [drama.thumbnailUrl, drama.heroBanner2, drama.backdrop, drama.poster],
                        buttons: makeBtns(
                          episodesForActiveAudio[0]?.pixelDrainUrl || (isHindiMainTrack ? drama.moviePixelDrainUrl : undefined) || drama.moviePixelDrainUrl,
                          episodesForActiveAudio[0]?.teraBoxUrl || (isHindiMainTrack ? drama.movieTeraBoxUrl : undefined) || drama.movieTeraBoxUrl,
                          episodesForActiveAudio[0]?.fileNextUrl || (isHindiMainTrack ? drama.movieFileNextUrl : undefined) || drama.movieFileNextUrl,
                          episodesForActiveAudio[0]?.downloadLinks?.q1080 || (isHindiMainTrack ? (drama.movieDownloadLinks?.q1080 || drama.completeZipDownloads?.q1080) : undefined),
                          episodesForActiveAudio[0]?.downloadLinks?.q720 || (isHindiMainTrack ? (drama.movieDownloadLinks?.q720 || drama.completeZipDownloads?.q720) : undefined),
                          episodesForActiveAudio[0]?.downloadLinks?.q480 || (isHindiMainTrack ? (drama.movieDownloadLinks?.q480 || drama.completeZipDownloads?.q480) : undefined)
                        ),
                      },
                    ].filter((r) => r.buttons.length > 0)
                  : episodesForActiveAudio
                      .map((ep) => {
                        const numericEp = extractNumericEp(ep.episodeNumber);
                        const epMeta = episodeMetaMap[numericEp];
                        const cleanTitle =
                          ep.title && !/^ep(isode)?\s*\d+$/i.test(ep.title.trim())
                            ? ep.title
                            : epMeta?.title || drama.title;
                        const btns = makeBtns(
                          ep.pixelDrainUrl,
                          ep.teraBoxUrl,
                          ep.fileNextUrl,
                          ep.downloadLinks?.q1080,
                          ep.downloadLinks?.q720,
                          ep.downloadLinks?.q480
                        );
                        return {
                          id: `unified-ep-${ep.id}`,
                          epNum: numericEp,
                          badge: `EP ${String(numericEp).padStart(2, '0')}`,
                          title:
                            cleanTitle !== drama.title
                              ? `Episode ${numericEp} · ${cleanTitle}`
                              : `Episode ${numericEp} — ${drama.title}`,
                          thumbUrls: [
                            ep.thumbnailUrl,
                            epMeta?.stillUrl,
                            drama.episodeThumbnails?.[numericEp],
                            drama.thumbnailUrl,
                            drama.backdrop,
                            drama.poster,
                          ],
                          buttons: btns,
                        };
                      })
                      .filter((r) => r.buttons.length > 0);

                return rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-24 sm:w-28 aspect-video rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0 relative">
                        <SmartImage
                          urls={row.thumbUrls}
                          alt={row.title}
                          wsrvSuffix="&w=480&output=webp&n=-1"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/85 border border-white/15 text-white text-[9px] font-black leading-none">
                          {row.badge}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs sm:text-sm font-black text-white truncate">{row.title}</h4>
                        <p className="text-[11px] text-emerald-400 font-semibold mt-0.5 truncate">
                          {activeAudio} · 1080p FHD
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                      {row.buttons.map((btn) => {
                        const btnThemeClass =
                          btn.host === 'terabox'
                            ? 'bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#2563eb] border border-sky-300/45 text-white shadow-[0_6px_18px_rgba(14,165,233,0.35)] hover:brightness-110'
                            : btn.host === 'filenext'
                            ? 'bg-gradient-to-r from-[#18181f] via-[#261710] to-[#ea580c] border border-orange-400/50 text-white shadow-[0_6px_18px_rgba(249,115,22,0.35)] hover:brightness-110'
                            : 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#be123c] border border-pink-400/35 text-white shadow-[0_6px_16px_rgba(229,9,20,0.4)] hover:brightness-110';
                        return (
                          <button
                            key={`${row.id}-${btn.key}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startPixelDrainVerification(btn.url, row.epNum, row.title, '1080p FHD');
                            }}
                            className={`flex-1 sm:flex-none justify-center px-3.5 py-2 h-9 sm:min-h-[38px] rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-all active:scale-[0.98] ${btnThemeClass}`}
                          >
                            {btn.host === 'terabox' ? (
                              <TeraBoxLogo className="w-5 h-5 shrink-0" />
                            ) : btn.host === 'filenext' ? (
                              <FileNextLogo className="w-5 h-5 shrink-0" />
                            ) : (
                              <DownloadCloud className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{btn.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}
            </div>
          ) : !isMovie && showIndividualEpisodeCards ? (
            <div className="space-y-2.5">
              {(() => {
                const streamableList = episodesForActiveAudio.filter((ep) => {
                  const sUrl = getStreamLinkForTrack(ep, activeAudio, drama);
                  const hasStream = Boolean(sUrl && /^(?:https?|afp_vault):\/\//i.test(sUrl));
                  const pUrl = activeAudio === 'Hindi Dubbed' ? sanitizeMediaOrVaultUrl(ep.pixelDrainUrl) : null;
                  return hasStream || !pUrl;
                });
                if (streamableList.length === 0) {
                  return null;
                }
                return streamableList.map((ep) => {
                const isWatched = watchedEpisodes.includes(ep.episodeNumber) || watchedEpisodes.includes('all');
                const streamUrl = getStreamLinkForTrack(ep, activeAudio, drama);
                const hasStreamLink = Boolean(streamUrl && /^(?:https?|afp_vault):\/\//i.test(streamUrl));
                const hasTelegramLink =
                  !hideTelegramSeriesLinks && Boolean(ep.telegramUrl && /^https?:\/\//i.test(ep.telegramUrl));
                const numericEp = extractNumericEp(ep.episodeNumber);
                const isCurrentlyPlaying = activeStreamEp === numericEp;
                const isSpoilerBlurred =
                  isAntiSpoilerOn && !isWatched && !isCurrentlyPlaying && !revealedSpoilerEpKeys[ep.id];

                const epVaultKey = makeOfflineVaultKey(drama.id, numericEp, activeAudio);
                const isSavedOffline = offlineItems.some((it) => it.key === epVaultKey);
                const dlPct = downloadProgressMap[epVaultKey];
                const epAudioLink = resolveTrackAudioForEpisode(numericEp, activeAudio);
                const pxUrl = activeAudio === 'Hindi Dubbed' ? sanitizeMediaOrVaultUrl(ep.pixelDrainUrl) : null;
                const hideSaveForHost = !canShowOfflineSaveButton(streamUrl);
                const triggerRowPrimaryAction = (e: React.MouseEvent) => {
                  if (hasStreamLink) {
                    handleOpenStream(numericEp, activeAudio, ep.episodeNumber, e);
                  } else if (pxUrl) {
                    startPixelDrainVerification(pxUrl, numericEp, ep.title);
                  }
                };

                return (
                  <div
                    key={`sec-ep-${ep.id}`}
                    className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      isCurrentlyPlaying
                        ? 'bg-[#250a10] border-[#e50914]'
                        : 'bg-[#12141c] hover:bg-[#1a1d28] border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleEpisodeWatched(drama.id, ep.episodeNumber)}
                        className="shrink-0 cursor-pointer p-0.5"
                        title={isWatched ? 'Mark as Unwatched' : 'Mark as Watched'}
                      >
                        {isWatched ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Circle className="w-5 h-5 text-zinc-500" />
                        )}
                      </button>

                      {(() => {
                        const epMeta = episodeMetaMap[numericEp];
                        const displayEpTitle =
                          ep.title && !/^ep(isode)?\s*\d+$/i.test(ep.title.trim())
                            ? ep.title
                            : epMeta?.title || drama.title;
                        return (
                          <>
                            <div
                              onClick={triggerRowPrimaryAction}
                              className="w-24 sm:w-32 aspect-video rounded-lg shrink-0 relative overflow-hidden bg-zinc-900 border border-white/10 cursor-pointer"
                            >
                              <SmartImage
                                urls={[
                                  ep.thumbnailUrl,
                                  epMeta?.stillUrl,
                                  drama.episodeThumbnails?.[numericEp],
                                  drama.thumbnailUrl,
                                  drama.heroBanner2,
                                  drama.backdrop,
                                  drama.poster,
                                ]}
                                alt={ep.title}
                                wsrvSuffix="&w=480&output=webp&n=-1"
                                className={`w-full h-full object-cover ${isSpoilerBlurred ? 'blur-md brightness-50 scale-110' : ''}`}
                              />
                              {hasStreamLink && (
                                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                  <div className="w-7 h-7 rounded-full flex items-center justify-center shadow bg-[#e50914]/90">
                                    <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                                  </div>
                                </div>
                              )}
                              <span className="absolute top-1 left-1 z-10 px-1.5 py-0.5 rounded bg-black/85 border border-white/15 text-white text-[9px] font-black leading-none shadow">
                                EP {numericEp}
                              </span>
                            </div>

                            <div className="flex-1 min-w-0 pr-2 sm:pr-4">
                              <h4
                                onClick={triggerRowPrimaryAction}
                                className={`text-xs sm:text-sm font-black text-white line-clamp-1 cursor-pointer ${
                                  isSpoilerBlurred ? 'blur-sm select-none' : ''
                                }`}
                              >
                                {displayEpTitle !== drama.title
                                  ? `Episode ${numericEp} • ${displayEpTitle}`
                                  : `Episode ${numericEp} — ${drama.title}`}
                              </h4>
                              <p className="text-[11px] text-emerald-400 font-semibold mt-0.5 truncate">
                                {ep.audio} • {ep.quality || '1080p FHD'}
                                {epMeta?.runtimeMin ? ` • ${epMeta.runtimeMin}m` : ''}
                              </p>
                              {epMeta?.summary && (
                                <p
                                  className={`max-w-full sm:max-w-[420px] md:max-w-[460px] lg:max-w-[500px] text-[11px] sm:text-xs text-zinc-400/95 leading-relaxed mt-1 whitespace-normal break-words line-clamp-2 sm:line-clamp-3 ${
                                    isSpoilerBlurred ? 'blur-sm select-none' : ''
                                  }`}
                                >
                                  {epMeta.summary}
                                </p>
                              )}
                              {isSpoilerBlurred && (
                                <button
                                  type="button"
                                  onClick={() => setRevealedSpoilerEpKeys((prev) => ({ ...prev, [ep.id]: true }))}
                                  className="mt-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
                                >
                                  👁 Reveal
                                </button>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                      {hasStreamLink && (
                        <button
                          type="button"
                          onClick={(e) => handleOpenStream(numericEp, activeAudio, ep.episodeNumber, e)}
                          className="flex-1 sm:flex-none justify-center px-3.5 py-2 min-h-[40px] rounded-lg bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:from-[#ff1e56] hover:to-[#e50914] text-white border border-red-400/35 shadow-[0_6px_18px_rgba(229,9,20,0.45)] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>Stream HD</span>
                        </button>
                      )}
                      {hasStreamLink && streamUrl && !hideSaveForHost && !pxUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDownloadQualityPrompt(numericEp, streamUrl, epAudioLink, ep.subtitleTracks?.[0]?.url);
                          }}
                          className={`px-3 py-2 rounded-lg text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
                            dlPct !== undefined
                              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                              : isSavedOffline
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                              : 'bg-white/[0.06] border-white/15 text-zinc-200'
                          }`}
                          title={dlPct !== undefined ? 'Tap to cancel download' : 'Save inside AsiaFlix App for offline viewing'}
                        >
                          {dlPct !== undefined ? (
                            renderCircularDownloadRing(dlPct, 16)
                          ) : isSavedOffline ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span className="tabular-nums">
                            {dlPct !== undefined
                              ? activeTransferMap[epVaultKey]
                                ? `${dlPct < 20 && epAudioLink ? 'Audio · ' : ''}${(activeTransferMap[epVaultKey].loadedBytes / (1024 * 1024)).toFixed(1)} MB · ${dlPct}% ✕`
                                : `${dlPct < 20 && epAudioLink ? 'Saving Audio ' : ''}${dlPct}% ✕`
                              : isSavedOffline
                              ? 'Offline ✓'
                              : 'Offline'}
                          </span>
                        </button>
                      )}
                      {hasTelegramLink && (
                        <button
                          type="button"
                          onClick={() => ep.telegramUrl && openTelegramDeepLink(ep.telegramUrl)}
                          className="px-3 py-2 rounded-lg bg-[#0088cc]/20 border border-[#0088cc]/50 text-[#38bdf8] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>TG</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              });
              })()}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-black text-white">
                  {drama.title} · {activeAudio}
                  {activeTrackStreamables.length > 0 ? ' Master Stream' : ''}
                </p>
                <p
                  className={`text-xs font-semibold ${
                    activeTrackStreamables.length > 0
                      ? 'text-emerald-400'
                      : hasAnyHindiDownloadCenterData
                      ? 'text-sky-300'
                      : 'text-zinc-400'
                  }`}
                >
                  {activeTrackStreamables.length > 0
                    ? '1080p FHD Full Stream Ready'
                    : hasAnyHindiDownloadCenterData
                    ? 'Cloud Download Links Available'
                    : 'Episodes / Download Links Coming Soon'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTrackStreamables.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) =>
                      handleOpenStream(activeTrackStreamables[0].epNum, activeAudio, activeTrackStreamables[0].episodeKey, e)
                    }
                    className="px-4 py-2 rounded-lg bg-[#e50914] hover:bg-[#f6121d] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Stream HD</span>
                  </button>
                )}
                {activeTrackStreamables.length === 0 && hasAnyHindiDownloadCenterData && (
                  <button
                    type="button"
                    onClick={() => setEpisodeSectionMode('download')}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0284c7] to-[#2563eb] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span>Open Downloads</span>
                  </button>
                )}
                {currentAudioLink && (
                  <a
                    href={currentAudioLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-[#0088cc]/25 border border-[#0088cc]/50 text-[#38bdf8] text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Duplicated bottom #detail-sec-download removed — all downloads now live cleanly inside #detail-sec-episodes Download tab */}

        {/* Official OST & Music Videos (AFM) */}
        {drama.musicVideos && drama.musicVideos.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <Music className="w-4 h-4 text-[#ff1e56]" />
                <span>🎵 Music Videos &amp; Official OST</span>
              </h3>
              <span className="text-[10.5px] font-bold text-zinc-400">
                {drama.musicVideos.length} {drama.musicVideos.length === 1 ? 'Track' : 'Tracks'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {drama.musicVideos.map((mv) => (
                <button
                  key={mv.id}
                  type="button"
                  onClick={() => onPlayMusicVideo?.(mv)}
                  className="group rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-white/[0.11] border border-white/10 hover:border-[#ff1e56]/55 overflow-hidden text-left transition-all cursor-pointer shadow-lg"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-black">
                    <SmartImage
                      urls={[mv.thumbnailUrl, drama.thumbnailUrl, drama.heroBanner2, drama.heroBanner, drama.backdrop, drama.poster]}
                      alt={mv.songTitle}
                      wsrvSuffix="&w=640&output=webp&n=-1"
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[9.5px] font-black tracking-wide shadow">
                      🎵 OST #{mv.index}
                    </span>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-11 h-11 rounded-full bg-[#e50914]/90 group-hover:bg-[#ff1e56] text-white flex items-center justify-center shadow-[0_0_20px_rgba(229,9,20,0.65)] group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-xs sm:text-sm font-black text-white truncate">{mv.songTitle}</p>
                    <p className="text-[10.5px] text-zinc-400 font-semibold truncate">
                      {drama.title} • Kinetic Lyric Video
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Audience Hype Vibe Meter */}
        <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black text-white uppercase tracking-wider">⚡ Audience Hype Vibe Meter</h4>
            <span className="text-[11px] text-zinc-400 font-semibold">Tap to vote</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {HYPE_REACTIONS.map((item) => {
              const count = hypeState.counts[item.key] || 0;
              const voted = Boolean(hypeState.userVoted[item.key]);
              const totalAll = Math.max(1, Object.values(hypeState.counts).reduce((acc, v) => acc + v, 0));
              const pct = Math.round((count / totalAll) * 100);
              return (
                <button
                  key={`vibe-${item.key}`}
                  type="button"
                  onClick={() => setHypeState(toggleHypeVote(drama.id, item.key, drama.rating))}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                    voted ? item.glowClass : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/10 text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black flex items-center gap-1">
                      <span>{item.emoji}</span>
                      <span>{item.label}</span>
                    </span>
                    <span className="text-xs font-black tabular-nums">{count}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#e50914] to-amber-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* SECTION 5: SIMILAR SERIES */}
        {moreLikeThisDramas.length > 0 && onSelectDrama && (
          <section id="detail-sec-similar" className="scroll-mt-28 space-y-3 pb-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#ff1e56]" />
                <span>Similar Series</span>
              </h3>
              {onReportIssue && (
                <button
                  type="button"
                  onClick={onReportIssue}
                  className="text-[11px] font-bold text-amber-300 hover:text-white cursor-pointer"
                >
                  ⚠️ Report Broken Link
                </button>
              )}
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
              {moreLikeThisDramas.map((rec) => (
                <button
                  key={`sim-${rec.id}`}
                  type="button"
                  onClick={() => onSelectDrama(rec)}
                  className="w-[132px] sm:w-[162px] shrink-0 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl hover:bg-[#171a29] border border-white/10 hover:border-[#e50914]/60 overflow-hidden text-left cursor-pointer group transition-all"
                >
                  <div className="aspect-[2/3] w-full bg-zinc-900 relative overflow-hidden">
                    <SmartImage
                      urls={[rec.poster, rec.thumbnailUrl, rec.heroBanner2, rec.heroBanner, rec.backdrop]}
                      alt={rec.title}
                      wsrvSuffix="&w=500&h=750&fit=cover&output=webp&n=-1"
                      className="w-full h-full object-cover object-[center_14%] group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-amber-300 text-[10px] font-black flex items-center gap-0.5">
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      {rec.rating}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="text-xs font-black text-white truncate">{rec.title}</p>
                    <p className="text-[10px] text-zinc-400 font-semibold truncate">{rec.category}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  };

  const renderVerifyFlowOverlay = () => {
    if (!verifyFlowState) return null;
    const pdFileIdMatch =
      verifyFlowState.targetUrl.match(/\/u\/([a-zA-Z0-9_-]+)/i) ||
      verifyFlowState.targetUrl.match(/\/api\/file\/([a-zA-Z0-9_-]+)/i) ||
      verifyFlowState.targetUrl.match(/\/d\/([a-zA-Z0-9_-]+)/i) ||
      verifyFlowState.targetUrl.match(/pixeldrain\.[^/]+\/([a-zA-Z0-9_-]{4,24})/i);
    const pdDirectStreamCopyUrl = verifyFlowState.targetUrl.startsWith('afp_vault://')
      ? `${typeof window !== 'undefined' ? window.location.origin : ''}/api/pd-stream?url=${encodeURIComponent(verifyFlowState.targetUrl)}`
      : /\/api\/file\/|cdn\d*\.pixeldrain\./i.test(verifyFlowState.targetUrl)
      ? verifyFlowState.targetUrl
      : pdFileIdMatch?.[1]
      ? `https://pixeldrain.net/api/file/${pdFileIdMatch[1]}`
      : verifyFlowState.targetUrl;
    const isTeraBoxTarget = isTeraBoxHostUrl(verifyFlowState.targetUrl);
    const isFileNextTarget = !isTeraBoxTarget && isFileNextHostUrl(verifyFlowState.targetUrl);
    const isPixelDrainTarget =
      !isTeraBoxTarget &&
      !isFileNextTarget &&
      (verifyFlowState.targetUrl.startsWith('afp_vault://pd.') ||
        /pixeldrain\.|pd\./i.test(verifyFlowState.targetUrl) ||
        Boolean(pdFileIdMatch?.[1]));

    const posterThumbUrl = activeHeroArtworkSrc || drama.poster || drama.backdrop || '';
    const epBadgeText = `${
      isMovie ? 'Full Movie' : `Episode ${verifyFlowState.epNum}`
    }${verifyFlowState.qualityBadge ? ` • ${verifyFlowState.qualityBadge}` : ''}`;
    const promo3Url = getVerifyDirectAdUrl(3);

    const reactorSize = isMobileView ? 112 : 136;
    const outerRadius = isMobileView ? 48 : 58;
    const innerRadius = isMobileView ? 38 : 46;
    const outerCirc = 2 * Math.PI * outerRadius;
    const innerCirc = 2 * Math.PI * innerRadius;
    const pctClamped = Math.min(100, Math.max(0, verifyStep2ProgressPct));
    const outerOffset = outerCirc * (1 - pctClamped / 100);
    const innerOffset = innerCirc * (1 - Math.min(100, pctClamped * 1.15) / 100);
    const step2StatusLabel = verifyWaitingForTabReturn
      ? 'Return to this screen to start secure tunnel...'
      : pctClamped < 34
      ? 'Checking encrypted cloud node...'
      : pctClamped < 72
      ? 'Connecting direct edge tunnel...'
      : pctClamped < 100
      ? 'Optimizing zero-loop HD link...'
      : 'High-speed node locked & ready!';

    const stepperBar = (
      <div className="flex items-center gap-1.5 sm:gap-2">
        {[
          { s: 1, title: 'Verify Session' },
          { s: 2, title: 'Edge Tunnel' },
          { s: 3, title: 'Vault Ready' },
        ].map((item, idx) => {
          const active = verifyFlowState.step === item.s;
          const completed = verifyFlowState.step > item.s;
          return (
            <React.Fragment key={`vstep-${item.s}`}>
              <div
                className={`flex-1 min-w-0 px-2 py-2 rounded-xl border text-center transition-all backdrop-blur-xl ${
                  completed
                    ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.25)]'
                    : active
                    ? 'bg-gradient-to-r from-[#ff1e56]/30 via-[#e50914]/25 to-cyan-500/20 border-cyan-300/60 text-white shadow-[0_0_18px_rgba(6,182,212,0.3)]'
                    : 'bg-white/[0.04] border-white/10 text-zinc-500'
                }`}
              >
                <p className="text-[9.5px] font-black uppercase tracking-wider">Node 0{item.s}</p>
                <p className="text-[11px] font-bold mt-0.5 truncate">{item.title}</p>
              </div>
              {idx < 2 && (
                <div
                  aria-hidden="true"
                  className={`h-0.5 w-4 sm:w-8 rounded-full shrink-0 transition-all ${
                    verifyFlowState.step > item.s
                      ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.65)]'
                      : 'bg-white/15'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );

    const stepContentCard = (
      <div className="relative p-[1.5px] rounded-2xl overflow-hidden shadow-[0_0_45px_rgba(229,9,20,0.25)]">
        <div
          aria-hidden="true"
          className="animate-afp-spin-beam pointer-events-none absolute -inset-[80%] bg-[conic-gradient(from_0deg,#ff1e56_0deg,#06b6d4_110deg,transparent_180deg,#ff6b35_260deg,#ff1e56_360deg)] opacity-85"
        />
        <div className="relative rounded-[14.5px] bg-[#080a14]/82 max-md:bg-[#0c0e18] backdrop-blur-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10 text-[10px] font-black">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              <ShieldCheck className="w-3 h-3" />
              <span>AES-256 Encrypted</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span>Node Ping: 14ms • Cloud Edge</span>
            </span>
          </div>

          {verifyFlowState.step === 1 && (
            <div className="text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-cyan-400/40 text-cyan-100 text-[11px] font-black">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                <span>{epBadgeText}</span>
                <span>•</span>
                <span>Hindi Dubbed</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight">
                Holographic Security Gateway
              </h2>
              <p className="text-xs sm:text-sm text-zinc-300 max-w-md mx-auto">
                Automated shield verifies your session before unlocking your high-speed encrypted host link.
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-left">
                <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10">
                  <p className="text-[10px] uppercase font-bold text-zinc-400">Host Status</p>
                  <p className="text-xs font-black text-emerald-300 mt-0.5">⚡ HD Edge Node</p>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10">
                  <p className="text-[10px] uppercase font-bold text-zinc-400">Protection</p>
                  <p className="text-xs font-black text-cyan-200 mt-0.5">🛡️ TLS Vault Active</p>
                </div>
              </div>

              <button
                type="button"
                disabled={verifyCountdown > 0}
                onClick={handleAdvanceVerifyStep}
                className={`relative overflow-hidden w-full py-3.5 px-6 rounded-xl font-black text-sm transition-all flex items-center justify-center gap-2 ${
                  verifyCountdown > 0
                    ? 'bg-zinc-800/90 text-zinc-400 border border-white/10 cursor-not-allowed'
                    : 'bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] hover:brightness-110 text-white border border-orange-300/60 shadow-[0_0_26px_rgba(255,45,32,0.55)] cursor-pointer'
                }`}
              >
                {verifyCountdown === 0 && (
                  <span
                    aria-hidden="true"
                    className="animate-afp-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"
                  />
                )}
                <ShieldCheck className="w-4 h-4 relative z-10" />
                <span className="relative z-10">
                  {verifyCountdown > 0 ? `Verifying Session (${verifyCountdown}s)...` : 'Verify & Continue →'}
                </span>
              </button>
            </div>
          )}

          {verifyFlowState.step === 2 && (
            <div className="text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-cyan-400/40 text-cyan-100 text-[11px] font-black">
                <span>{drama.title}</span>
                <span>•</span>
                <span>{epBadgeText}</span>
              </div>

              <h2 className="text-lg sm:text-2xl font-black text-white">
                Preparing Secure Tunnel
              </h2>

              <div
                className="relative mx-auto flex items-center justify-center"
                style={{ width: reactorSize, height: reactorSize }}
              >
                {!verifyWaitingForTabReturn && (
                  <div
                    aria-hidden="true"
                    className="animate-afp-pulse-ripple pointer-events-none absolute inset-1 rounded-full border-2 border-cyan-400/60"
                  />
                )}
                <svg
                  className="w-full h-full -rotate-90 drop-shadow-[0_0_16px_rgba(6,182,212,0.45)]"
                  viewBox={`0 0 ${reactorSize} ${reactorSize}`}
                >
                  <circle
                    cx={reactorSize / 2}
                    cy={reactorSize / 2}
                    r={outerRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.10)"
                    strokeWidth="6"
                  />
                  <circle
                    cx={reactorSize / 2}
                    cy={reactorSize / 2}
                    r={outerRadius}
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={outerCirc}
                    strokeDashoffset={outerOffset}
                  />
                  <circle
                    cx={reactorSize / 2}
                    cy={reactorSize / 2}
                    r={innerRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="5"
                  />
                  <circle
                    cx={reactorSize / 2}
                    cy={reactorSize / 2}
                    r={innerRadius}
                    fill="none"
                    stroke="#ff1e56"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={innerCirc}
                    strokeDashoffset={innerOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-black text-white tabular-nums">{pctClamped}%</span>
                  <span className="text-[10px] font-bold text-cyan-300 tabular-nums">
                    {verifyWaitingForTabReturn ? 'Paused' : `${verifyCountdown}s`}
                  </span>
                </div>
              </div>

              <p
                className={`text-xs sm:text-sm font-bold ${
                  verifyWaitingForTabReturn ? 'text-amber-300 animate-pulse' : 'text-zinc-200'
                }`}
              >
                {step2StatusLabel}
              </p>

              <button
                type="button"
                disabled={pctClamped < 100 && verifyCountdown > 0}
                onClick={handleAdvanceVerifyStep}
                className={`relative overflow-hidden w-full py-3.5 px-6 rounded-xl font-black text-sm transition-all flex items-center justify-center gap-2 ${
                  pctClamped < 100 && verifyCountdown > 0
                    ? 'bg-zinc-800/90 text-zinc-400 border border-white/10 cursor-not-allowed'
                    : 'bg-gradient-to-r from-cyan-500 via-[#ff1e56] to-amber-500 hover:brightness-110 text-white border border-cyan-300/60 shadow-[0_0_26px_rgba(6,182,212,0.5)] cursor-pointer'
                }`}
              >
                {!(pctClamped < 100 && verifyCountdown > 0) && (
                  <span
                    aria-hidden="true"
                    className="animate-afp-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"
                  />
                )}
                <Flame className="w-4 h-4 text-amber-200 fill-orange-400 relative z-10" />
                <span className="relative z-10">
                  {pctClamped < 100 && verifyCountdown > 0
                    ? verifyWaitingForTabReturn
                      ? 'Waiting for Tab Return...'
                      : `Locking Tunnel (${verifyCountdown}s)...`
                    : 'Continue to Host Vault →'}
                </span>
              </button>
            </div>
          )}

          {verifyFlowState.step === 3 && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#090b12]/90 border border-white/15 flex items-center justify-center mx-auto shadow-[0_10px_30px_rgba(229,9,20,0.25)]">
                <ShieldCheck className="w-6 h-6 text-[#ff1e56]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">Vault Link Unlocked</h2>
                <p className="text-xs sm:text-sm text-zinc-300">
                  {drama.title} · {epBadgeText} · Hindi Dubbed
                </p>
              </div>

              {!step3AdCleared && promo3Url ? (
                <div className="max-w-md mx-auto space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (adConfig?.enabled !== false && promo3Url) {
                        openMobileSafeAdUrl(promo3Url);
                      }
                      setStep3AdCleared(true);
                    }}
                    className="relative overflow-hidden w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff4d6d] hover:brightness-110 text-white font-black text-sm border border-red-300/45 shadow-[0_12px_30px_rgba(229,9,20,0.4)] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className="animate-afp-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"
                    />
                    <ShieldCheck className="w-4 h-4 relative z-10" />
                    <span className="relative z-10">Unlock Direct Host Link</span>
                  </button>
                  <p className="text-[11px] text-zinc-400">
                    One click unlocks your direct download and watch link below.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 max-w-md mx-auto pt-1">
                  {isPixelDrainTarget ? (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard?.writeText(pdDirectStreamCopyUrl).catch(() => {});
                          setVerifyLinkCopied(true);
                          showHudFeedback('Link Copied! Paste in Browser Bar');
                          window.setTimeout(() => setVerifyLinkCopied(false), 3500);
                        }}
                        className={`relative overflow-hidden w-full py-3.5 px-5 rounded-xl font-black text-xs sm:text-sm border flex items-center justify-center gap-2 cursor-pointer transition-all ${
                          verifyLinkCopied
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.4)]'
                            : 'bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-cyan-500 hover:brightness-110 border-cyan-300/60 text-white shadow-[0_0_28px_rgba(6,182,212,0.4)]'
                        }`}
                      >
                        {!verifyLinkCopied && (
                          <span
                            aria-hidden="true"
                            className="animate-afp-shimmer pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
                          />
                        )}
                        {verifyLinkCopied ? (
                          <Check className="w-4 h-4 text-emerald-300 shrink-0 relative z-10" />
                        ) : (
                          <Copy className="w-4 h-4 text-white shrink-0 relative z-10" />
                        )}
                        <span className="relative z-10">
                          {verifyLinkCopied
                            ? 'Link Copied! Paste in Browser Bar'
                            : 'Copy Link (Watch / Download in Browser)'}
                        </span>
                      </button>

                      <div className="rounded-xl bg-[#070910]/95 border border-white/10 p-3.5 text-left space-y-1.5">
                        <p className="text-[11px] font-bold text-zinc-200">
                          <span className="text-cyan-300 font-black">Step 1:</span> Tap Copy Link above
                        </p>
                        <p className="text-[11px] text-zinc-400 leading-relaxed">
                          <span className="text-cyan-300 font-black">Step 2:</span> Open Chrome / any browser, paste in the address bar &amp; press Go to watch in HD or download directly.
                        </p>
                      </div>
                    </div>
                  ) : isTeraBoxTarget || isFileNextTarget ? (
                    (() => {
                      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
                      const isIos = /iPad|iPhone|iPod/i.test(ua);
                      const isAndroid = /Android/i.test(ua);
                      const platform: 'android' | 'ios' | 'desktop' = isAndroid ? 'android' : isIos ? 'ios' : 'desktop';
                      const hostKey: 'terabox' | 'filenext' = isTeraBoxTarget ? 'terabox' : 'filenext';
                      const hostName = isTeraBoxTarget ? 'TeraBox' : 'FileNext';
                      const androidPkg = isTeraBoxTarget ? 'com.dubox.drive' : 'in.filenext.app';
                      const storeUrl = isTeraBoxTarget
                        ? isIos
                          ? sanitizeHttpUrl(adConfig?.teraBoxIosStoreUrl) || 'https://apps.apple.com/app/terabox-cloud-storage-space/id1509453185'
                          : isAndroid
                          ? sanitizeHttpUrl(adConfig?.teraBoxStoreUrl) || 'https://play.google.com/store/apps/details?id=com.dubox.drive'
                          : sanitizeHttpUrl(adConfig?.teraBoxPcStoreUrl) || 'https://apps.microsoft.com/detail/xp8bz39v4j50xj'
                        : isAndroid
                        ? sanitizeHttpUrl(adConfig?.fileNextStoreUrl) || 'https://play.google.com/store/apps/details?id=in.filenext.app'
                        : sanitizeHttpUrl(adConfig?.fileNextMacStoreUrl) || 'https://apps.apple.com/us/app/filenext-cloud-drive-player/id6819375603?mt=12';

                      const openDirectlyInHostApp = () => {
                        setDlGateError('');
                        const directTargetUrl = sanitizeHttpUrl(verifyFlowState.targetUrl);
                        if (!directTargetUrl) {
                          setDlGateError(`Could not open ${hostName} link. Please try again.`);
                          return;
                        }
                        const nativeBridge = (
                          window as unknown as {
                            AsiaFlixNative?: {
                              openExternalApp?: (u: string) => void;
                              openPackageOrStore?: (pkg: string, store: string) => void;
                            };
                          }
                        ).AsiaFlixNative;

                        if (isAndroid) {
                          let launchUrl = directTargetUrl;
                          try {
                            const parsedTarget = new URL(directTargetUrl);
                            const scheme = parsedTarget.protocol.replace(':', '') || 'https';
                            const pathAndQuery = `${parsedTarget.host}${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}`;
                            launchUrl = `intent://${pathAndQuery}#Intent;scheme=${scheme};package=${androidPkg};S.browser_fallback_url=${encodeURIComponent(storeUrl)};end`;
                          } catch {
                            launchUrl = directTargetUrl;
                          }
                          if (nativeBridge && typeof nativeBridge.openExternalApp === 'function') {
                            nativeBridge.openExternalApp(directTargetUrl);
                          } else if (nativeBridge && typeof nativeBridge.openPackageOrStore === 'function') {
                            nativeBridge.openPackageOrStore(androidPkg, storeUrl);
                          } else {
                            window.location.href = launchUrl;
                          }
                          return;
                        }

                        if (isIos) {
                          const startTs = Date.now();
                          const fallbackTimer = window.setTimeout(() => {
                            if (document.visibilityState === 'visible' && Date.now() - startTs < 3500) {
                              try {
                                window.location.href = storeUrl;
                              } catch {}
                            }
                          }, 2000);
                          const onVis = () => {
                            if (document.visibilityState !== 'visible') {
                              window.clearTimeout(fallbackTimer);
                              document.removeEventListener('visibilitychange', onVis);
                            }
                          };
                          document.addEventListener('visibilitychange', onVis);
                          window.location.href = directTargetUrl;
                          return;
                        }

                        window.open(directTargetUrl, '_blank', 'noopener,noreferrer');
                      };

                      // STRICT APP-ONLY GATEWAY: NEVER display raw URL text or Copy Link button for TeraBox/FileNext
                      return (
                        <div className="space-y-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDirectlyInHostApp();
                            }}
                            className={`w-full py-3.5 px-5 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 disabled:opacity-60 ${
                              isTeraBoxTarget
                                ? 'bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#2563eb] border border-sky-300/45 text-white shadow-[0_6px_18px_rgba(14,165,233,0.35)]'
                                : 'bg-gradient-to-r from-[#18181f] via-[#261710] to-[#ea580c] border border-orange-400/50 text-white shadow-[0_6px_18px_rgba(249,115,22,0.35)]'
                            }`}
                          >
                            {isTeraBoxTarget ? (
                              <TeraBoxLogo className="w-5 h-5 shrink-0" />
                            ) : (
                              <FileNextLogo className="w-5 h-5 shrink-0" />
                            )}
                            <span>{`Open in ${hostName} App`}</span>
                          </button>

                          {dlGateError && (
                            <p className="text-[11px] font-semibold text-rose-300">{dlGateError}</p>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const nativeBridge = (
                                window as unknown as {
                                  AsiaFlixNative?: {
                                    openExternalApp?: (u: string) => void;
                                    openPackageOrStore?: (pkg: string, store: string) => void;
                                  };
                                }
                              ).AsiaFlixNative;
                              if (isAndroid && nativeBridge && typeof nativeBridge.openPackageOrStore === 'function') {
                                nativeBridge.openPackageOrStore(androidPkg, storeUrl);
                                return;
                              }
                              if (nativeBridge && typeof nativeBridge.openExternalApp === 'function') {
                                nativeBridge.openExternalApp(storeUrl);
                                return;
                              }
                              try {
                                window.open(storeUrl, '_blank', 'noopener,noreferrer');
                              } catch {}
                            }}
                            className="w-full py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-zinc-100 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                          >
                            <Download className="w-4 h-4 text-zinc-300 shrink-0" />
                            <span>Get {hostName} App ({isIos ? 'App Store' : isAndroid ? 'Play Store' : 'PC / Mac'})</span>
                          </button>

                          <p className="text-[11px] text-zinc-400 leading-relaxed pt-1">
                            App-only protected transfer — opens directly inside the official {hostName} app via single-use expiring gateway.
                          </p>
                        </div>
                      );
                    })()
                  ) : (
                    <>
                      <a
                        href={verifyFlowState.targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:brightness-110 text-white font-black text-sm border border-red-300/45 shadow-[0_12px_28px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Now →</span>
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard?.writeText(verifyFlowState.targetUrl).catch(() => {});
                          setVerifyLinkCopied(true);
                          window.setTimeout(() => setVerifyLinkCopied(false), 2500);
                        }}
                        className="w-full py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-zinc-100 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        {verifyLinkCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        <span>{verifyLinkCopied ? 'Link Copied to Clipboard' : 'Copy Link'}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );

    const posterScannerCard = (
      <div className="relative rounded-2xl overflow-hidden border border-cyan-400/25 bg-[#080a14]/80 max-md:bg-[#0c0e18] backdrop-blur-2xl shadow-2xl">
        <div className="relative aspect-[2/3] max-h-[340px] w-full overflow-hidden bg-zinc-950">
          {posterThumbUrl ? (
            <img
              src={posterThumbUrl}
              alt={drama.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              style={{ objectPosition: heroVisuals.objectPosition }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1f0a14] to-[#080a14] p-4 text-center">
              <span className="text-sm font-black text-white">{drama.title}</span>
            </div>
          )}
          {/* 4 Neon Corner Reticles */}
          <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-cyan-400 rounded-tl" />
          <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-pink-500 rounded-tr" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-pink-500 rounded-bl" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-cyan-400 rounded-br" />
          <div
            aria-hidden="true"
            className="animate-afp-laser-sweep pointer-events-none absolute inset-x-0 h-14 bg-gradient-to-b from-transparent via-cyan-400/50 to-transparent border-b border-cyan-300/90 shadow-[0_0_24px_rgba(6,182,212,0.85)]"
          />
          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black via-black/80 to-transparent">
            <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[9.5px] font-black uppercase tracking-wider">
              Encrypted Vault
            </span>
            <h3 className="text-sm font-black text-white line-clamp-2 mt-1">{drama.title}</h3>
            <p className="text-[11px] text-zinc-300 mt-0.5">{epBadgeText}</p>
          </div>
        </div>
      </div>
    );

    const releaseVerifyWaitOnInteraction = () => {
      if (verifyStep2WaitingRef.current) {
        verifyStep2WaitingRef.current = false;
        setVerifyWaitingForTabReturn(false);
        if (verifyStep2SafetyTimerRef.current !== null) {
          window.clearTimeout(verifyStep2SafetyTimerRef.current);
          verifyStep2SafetyTimerRef.current = null;
        }
      }
    };

    return (
      <div
        data-afp-no-click-ad="true"
        onPointerDown={releaseVerifyWaitOnInteraction}
        onTouchStart={releaseVerifyWaitOnInteraction}
        className="fixed inset-0 z-[100050] bg-[#05060c] text-white overflow-y-auto flex flex-col"
      >
        {/* Blurred Poster Obsidian-Aurora + Floating Nebula Orbs + Cyber Dot-Grid Backdrop */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
          {posterThumbUrl && (
            <img
              src={posterThumbUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-125 blur-3xl opacity-25"
            />
          )}
          <div className="animate-pulse absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#ff1e56]/18 blur-3xl" />
          <div className="animate-pulse absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-cyan-500/18 blur-3xl" />
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage: 'radial-gradient(rgba(56, 189, 248, 0.28) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#05060c]/80 via-[#070914]/88 to-[#05060c]" />
        </div>

        <header className="sticky top-0 z-30 px-4 py-3 bg-[#090b16]/85 max-md:bg-[#080a12] backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-orange-400 fill-orange-500 shrink-0" />
            <span className="text-xs sm:text-sm font-black truncate">
              {verifyFlowState.step < 3
                ? `Holographic Gateway • Step ${verifyFlowState.step} of 3`
                : 'Vault Unlocked • AsiaFlix Prime'}
            </span>
          </div>
          <button
            type="button"
            onClick={closeVerifyFlow}
            className="relative z-30 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#e50914] text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </header>

        <div className="max-w-4xl w-full mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4 flex-1 flex flex-col">
          <div className="w-full shrink-0">
            <AdBannerSlot
              key="verify-top-single"
              slot="modal"
              adConfig={adConfig}
              isPhoneDevice={isMobileView}
            />
          </div>

          {isMobileView ? (
            <div className="space-y-4">
              {stepperBar}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#090b16]/80 max-md:bg-[#0c0e18] border border-cyan-400/20 backdrop-blur-xl">
                <div className="relative w-16 aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-cyan-400/50 shadow-[0_0_16px_rgba(34,211,238,0.28)]">
                  {posterThumbUrl && (
                    <img
                      src={posterThumbUrl}
                      alt={drama.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      style={{ objectPosition: heroVisuals.objectPosition }}
                    />
                  )}
                  <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-cyan-300" />
                  <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-pink-400" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-pink-400" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-cyan-300" />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/75 border border-cyan-300/60 text-[7px] font-black tracking-wider text-cyan-200 flex items-center gap-1"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                    SCAN
                  </span>
                  <div
                    aria-hidden="true"
                    className="animate-afp-laser-sweep pointer-events-none absolute inset-x-0 top-0 h-7 bg-gradient-to-b from-transparent via-cyan-300/75 to-transparent border-b-2 border-cyan-200 shadow-[0_2px_12px_rgba(34,211,238,0.85)]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                    Encrypted Vault
                  </span>
                  <h3 className="text-sm font-black text-white truncate">{drama.title}</h3>
                  <p className="text-[11px] text-zinc-300 truncate">{epBadgeText}</p>
                </div>
              </div>
              {stepContentCard}
            </div>
          ) : (
            <div className="space-y-4">
              {stepperBar}
              <div className="grid grid-cols-12 gap-5 items-start">
                <div className="col-span-4">{posterScannerCard}</div>
                <div className="col-span-8">{stepContentCard}</div>
              </div>
            </div>
          )}

          <div className="w-full shrink-0 pt-1">
            <AdBannerSlot
              key="verify-bottom-single"
              slot="footer"
              adConfig={adConfig}
              isPhoneDevice={isMobileView}
            />
          </div>
        </div>
      </div>
    );
  };

  // EDGE-TO-EDGE FULL-SCREEN MOBILE VIEW (< 1024px)
  if (isMobileView && !isMiniPlayer) {
    if (detailSubView !== 'main') {
      return renderDrillDownSubView();
    }
    const mobileJsx = (
      <div
        ref={modalScrollRef}
        data-afp-protect-stage="true"
        onContextMenu={(e) => {
          if (!effectiveCaptureBypass) e.preventDefault();
        }}
        onWheel={(e) => e.stopPropagation()}
        className={`afp-app-modal-frame ${
          isCinemaFocusMode ? 'afp-focus-active z-[100080] bg-black' : 'z-[99999] animate-fade-in'
        } fixed inset-0 w-full text-white max-md:h-[100dvh] max-md:overflow-hidden max-md:flex max-md:flex-col md:block md:h-screen md:overflow-y-auto overscroll-contain touch-pan-y pb-4 md:pb-24 transition-colors duration-300 ${
          isLightsOff && isPlayerActive ? 'bg-black' : 'bg-[#07070c]'
        }`}
      >
        {/* Compact Mobile Header Bar (scrolls away during active playback so ONLY the 16:9 video sticks at top-0) */}
        {!isCinemaFocusMode && (
          <header
            className={`${
              isPlayerActive ? 'relative' : 'sticky top-0'
            } z-40 w-full h-11 px-3 ${
              isPlayerActive && isVideoPlaying ? 'bg-[#07070c]' : 'bg-[#0b0d17]/70 max-md:bg-[#080a12] backdrop-blur-2xl'
            } border-b border-white/10 flex items-center justify-between gap-2 shrink-0 shadow-lg`}
          >
            <button
              onClick={onClose}
              className="text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#e50914] text-white font-bold border border-white/15 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            <h1 className="text-sm font-bold text-white truncate text-center flex-1 px-1">
              {drama.title}
            </h1>

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-[#e50914] text-white border border-white/15 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Close Drama Page"
            >
              <X className="w-4 h-4" />
            </button>
          </header>
        )}

        {/* Share Toast */}
        {shareToast && (
          <div className="fixed top-13 right-3 z-50 px-3 py-1.5 rounded-xl bg-emerald-950/95 border border-emerald-400/50 text-emerald-200 text-xs font-bold shadow-lg flex items-center gap-1.5 backdrop-blur-xl animate-fade-in">
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{shareToast}</span>
          </div>
        )}

        {/* Lights-Off Mobile Dimmer */}
        {isLightsOff && isPlayerActive && (
          <div
            onClick={() => setIsLightsOff(false)}
            className={`fixed inset-0 z-20 ${
              isVideoPlaying ? 'bg-black/95' : 'bg-black/92 backdrop-blur-sm'
            } cursor-pointer`}
          />
        )}

        {!isPlayerActive || !currentPlayingStream ? (
          <div className="w-full max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto md:overflow-visible pb-24 md:pb-16">
          <div className="w-full shrink-0 flex flex-col bg-[#07070c]">
            {/* Clean Uncovered 16:9 Widescreen Series Artwork */}
            <div className="relative aspect-video w-full overflow-hidden bg-black shrink-0">
              {activeHeroArtworkSrc ? (
                <img
                  src={activeHeroArtworkSrc}
                  alt={drama.title}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: heroVisuals.objectPosition }}
                  onLoad={() => setHeroArtworkLoaded(true)}
                  onError={() => {
                    markImageUrlFailed(activeHeroArtworkSrc, drama.heroBanner2 || drama.poster);
                    setHeroArtworkIdx((idx) => idx + 1);
                  }}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2a0814] via-[#120b18] to-[#08080e] flex flex-col items-center justify-center p-4 text-center select-none">
                  <span className="text-[9px] font-black uppercase tracking-[0.26em] text-amber-400/80 mb-1">
                    AsiaFlix Prime
                  </span>
                  <span className="text-base font-black text-white/95 line-clamp-2 max-w-xs">
                    {drama.title}
                  </span>
                  {effectiveHeroYear ? (
                    <span className="mt-1 text-[11px] font-bold text-zinc-400">{effectiveHeroYear}</span>
                  ) : null}
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#07070c] to-transparent" />
              {renderInlineHeroTrailerOverlay()}
            </div>

            {/* Metadata, Title & Primary Actions cleanly BELOW the banner */}
            <div
              className="relative px-4 pt-2 pb-3.5 flex flex-col gap-2.5 bg-[#07070c]"
              style={{
                backgroundImage: `radial-gradient(circle at 50% 0%, rgba(${heroVisuals.accentRgb}, 0.28), transparent 72%)`,
              }}
            >
              {/* Compact Metadata Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="bg-[#e50914] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                  {drama.category}
                </span>
                {drama.ageRating &&
                  (() => {
                    const ageInfo = getAgeRatingMeta(drama.ageRating);
                    return ageInfo.is18Plus ? (
                      <AdultsOnlyBadge size="sm" />
                    ) : (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${ageInfo.pillClass}`}>
                        {ageInfo.label}
                      </span>
                    );
                  })()}
                <span className="bg-white/10 text-zinc-100 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/10">
                  {effectiveHeroYear}
                </span>
                <span className="flex items-center gap-1 bg-amber-500/15 text-amber-300 border border-amber-500/35 px-2 py-0.5 rounded text-[10px] font-bold">
                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                  <span>{formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)}</span>
                </span>
                {effectiveSeasonDetails && (
                  <span className="bg-sky-500/20 text-sky-200 border border-sky-400/35 px-2 py-0.5 rounded text-[10px] font-bold">
                    {effectiveSeasonDetails}
                  </span>
                )}
                {effectiveSeasonSchedule && effectiveSeasonSchedule.trim() && (
                  <span className="bg-amber-500/20 text-amber-200 border border-amber-400/35 px-2 py-0.5 rounded text-[10px] font-bold">
                    {effectiveSeasonSchedule}
                  </span>
                )}
                {!isMovie && bingePlannerData && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowBingePlanner((v) => !v)}
                      className="flex items-center gap-1 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                    >
                      <Clock className="w-2.5 h-2.5 text-cyan-300" />
                      <span>⏱️ {bingePlannerData.formattedLeft}</span>
                    </button>
                    {showBingePlanner && (
                      <div className="absolute left-0 top-full mt-1.5 z-40 w-60 p-3 rounded-xl bg-[#0c1020]/95 max-md:bg-[#0c0e18] backdrop-blur-2xl border border-cyan-400/40 shadow-2xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-white">Smart Binge Planner</span>
                          <button
                            type="button"
                            onClick={() => setShowBingePlanner(false)}
                            className="text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[10px] text-zinc-400">
                          {bingePlannerData.remainingEps} eps left (~{bingePlannerData.avgRuntimeMin}m avg)
                        </p>
                        <div className="space-y-1 text-[10.5px]">
                          <div className="flex justify-between text-zinc-200">
                            <span>1 Ep / day</span>
                            <span className="font-black text-cyan-300">{bingePlannerData.finish1PerDay}</span>
                          </div>
                          <div className="flex justify-between text-zinc-200">
                            <span>2 Eps / day</span>
                            <span className="font-black text-emerald-300">{bingePlannerData.finish2PerDay}</span>
                          </div>
                          <div className="flex justify-between text-zinc-200">
                            <span>Weekend Binge</span>
                            <span className="font-black text-amber-300">{bingePlannerData.finishWeekendBinge}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Series Title + Genre / Original Title Line */}
              <div className="space-y-1">
                <h2 className="font-cinema-display text-xl sm:text-2xl font-extrabold bg-gradient-to-r from-white via-pink-100 to-amber-100 bg-clip-text text-transparent tracking-tight leading-tight">
                  {drama.title || liveSeriesMeta?.officialTitle || 'Untitled Series'}
                </h2>
                {((drama.subCategory || (liveSeriesMeta?.genres?.length ? liveSeriesMeta.genres.slice(0, 2).join(', ') : '')) || drama.originalTitle) && (
                  <p className="text-xs text-zinc-300 font-medium leading-snug">
                    {[
                      drama.subCategory || (liveSeriesMeta?.genres?.length ? liveSeriesMeta.genres.slice(0, 2).join(', ') : ''),
                      drama.originalTitle,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>

              {renderDubbingCreditStrip()}

              {/* Compact Saved Resume CTA when viewer has unfinished progress */}
              {savedDramaProgress && savedDramaProgress.currentTime >= 2 && (
                <button
                  onClick={handleResumeSavedProgress}
                  className="w-full h-10 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-black text-xs font-extrabold flex items-center justify-center gap-2 shadow cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-black" />
                  <span>
                    {isMovie
                      ? `Continue Full Movie (${formatTimeSeconds(savedDramaProgress.currentTime)})`
                      : `Continue Ep ${savedDramaProgress.ep} (${formatTimeSeconds(savedDramaProgress.currentTime)})`}
                  </span>
                </button>
              )}

              {/* Sleek Action Bar: Primary Gradient Pill + Secondary Row */}
              <div className="flex flex-col gap-2 pt-0.5">
                {(() => {
                  const moviePxHero =
                    isMovie && activeAudio === 'Hindi Dubbed'
                      ? sanitizeMediaOrVaultUrl(drama.moviePixelDrainUrl || episodesForActiveAudio[0]?.pixelDrainUrl)
                      : null;
                  if (moviePxHero) {
                    const isTbHero = isTeraBoxHostUrl(moviePxHero);
                    const isFnHero = !isTbHero && isFileNextHostUrl(moviePxHero);
                    const heroThemeClass = isTbHero
                      ? 'bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#2563eb] border border-sky-300/45 text-white shadow-[0_6px_18px_rgba(14,165,233,0.35)] hover:brightness-110'
                      : isFnHero
                      ? 'bg-gradient-to-r from-[#18181f] via-[#261710] to-[#ea580c] border border-orange-400/50 text-white shadow-[0_6px_18px_rgba(249,115,22,0.35)] hover:brightness-110'
                      : 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#be123c] border border-pink-400/35 text-white shadow-[0_6px_18px_rgba(229,9,20,0.45)] hover:brightness-110';
                    return (
                      <button
                        type="button"
                        onClick={() => startPixelDrainVerification(moviePxHero, 1, 'Full Movie')}
                        className={`group relative overflow-hidden w-full min-h-[46px] px-4 py-2 rounded-xl flex items-center justify-center gap-2.5 cursor-pointer transition-all active:scale-[0.98] ${heroThemeClass}`}
                      >
                        <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                        <span className="flex items-center gap-1 shrink-0 relative">
                          {isTbHero ? (
                            <TeraBoxLogo className="w-5 h-5 shrink-0" />
                          ) : isFnHero ? (
                            <FileNextLogo className="w-5 h-5 shrink-0" />
                          ) : (
                            <DownloadCloud className="w-4 h-4" />
                          )}
                        </span>
                        <span className="flex flex-col items-start leading-tight text-left relative">
                          <span className="text-sm font-black tracking-wide">
                            {isTbHero ? 'TeraBox' : isFnHero ? 'FileNext' : 'Watch / Download'}
                          </span>
                          <span className="text-[10px] font-bold text-white/85">1080p FHD Server · Tap to Open</span>
                        </span>
                      </button>
                    );
                  }
                  if (!heroStreamTarget) {
                    if (!hasManualSeriesTrailer) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsTrailerModalOpen(true)}
                        className="w-full h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-amber-300/45 text-amber-100 font-black text-xs shadow-[0_0_20px_rgba(245,158,11,0.2)] flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.99]"
                      >
                        <Film className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>Watch Trailer</span>
                      </button>
                    );
                  }
                  return (
                    <>
                      <button
                        type="button"
                        onClick={(e) =>
                          handleOpenStream(
                            heroStreamTarget.ep.epNum,
                            heroStreamTarget.track,
                            heroStreamTarget.ep.episodeKey,
                            e
                          )
                        }
                        className="w-full h-11 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-red-600/25 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
                      >
                        <Play className="w-4 h-4 fill-white shrink-0" />
                        <span className="truncate">
                          {isMovie ? 'Watch Full Movie' : `Play Episode ${heroStreamTarget.ep.epNum} (HD)`}
                        </span>
                      </button>
                      {hasManualSeriesTrailer && (
                        <button
                          type="button"
                          onClick={() => setIsTrailerModalOpen(true)}
                          className="w-full h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-md border border-amber-300/45 text-amber-100 font-black text-xs shadow-[0_0_20px_rgba(245,158,11,0.2)] flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.99]"
                        >
                          <Film className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          <span>Watch Trailer</span>
                        </button>
                      )}
                      {appInstallEnabled && !effectiveInstalledApp && (
                        <a
                          href={buildAppDeepLink({
                            seriesTitle: drama.title,
                            dramaId: drama.id,
                            epNum: heroStreamTarget.ep.epNum,
                            track: heroStreamTarget.track,
                          })}
                          className="w-full h-9 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] backdrop-blur-md border border-white/15 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                        >
                          <Smartphone className="w-3.5 h-3.5 shrink-0" />
                          <span>📲 Open in AsiaFlix Prime App</span>
                        </a>
                      )}
                    </>
                  );
                })()}

                {isMovie && activeAudio === 'Hindi Dubbed' && (hasMovieDownloadLinks || hasCompleteZipDownloads) && (
                  <button
                    type="button"
                    onClick={() => setPendingMovieDirectDownload(true)}
                    className="w-full h-10 rounded-xl bg-gradient-to-r from-cyan-500/25 to-indigo-600/25 hover:brightness-115 border border-cyan-400/50 text-cyan-100 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-300" />
                    <span>📥 Download Movie (480p / 720p / 1080p)</span>
                  </button>
                )}

                <div className={`grid gap-2 ${currentAudioLink ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {currentAudioLink && (
                    <a
                      href={currentAudioLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 text-xs font-semibold rounded-lg bg-gradient-to-r from-[#e50914]/20 to-[#ff2b54]/20 hover:from-[#e50914]/35 hover:to-[#ff2b54]/35 border border-[#ff2b54]/45 text-pink-100 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0 text-pink-300" />
                      <span>Telegram</span>
                    </a>
                  )}

                  <button
                    onClick={() => onToggleWatchlist(drama)}
                    className={`h-9 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      isWatchlisted
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/15 text-white'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 shrink-0 ${isWatchlisted ? 'fill-amber-400 text-amber-400' : ''}`} />
                    <span>{isWatchlisted ? t('saved') : t('addToWatchlist')}</span>
                  </button>

                  <button
                    onClick={handleShare}
                    className={`h-9 text-xs font-semibold rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      copied
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/15 text-white'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Link2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{copied ? 'Copied!' : 'Share Link'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          {renderSeriesDetailsSections(true)}
          </div>
        ) : (
          <>
            {/* Compact Top Status Bar (hidden on mobile native player where floating bar handles navigation) */}
            {!isTouchLocked && (
              <div className={`${isExternalEmbedActive ? 'flex' : 'hidden md:flex'} px-2.5 py-1.5 ${isVideoPlaying ? 'bg-[#07070c]' : 'bg-[#0b0d17]/75 max-md:bg-[#080a12] backdrop-blur-xl'} border-b border-white/10 items-center justify-between gap-2 shrink-0`}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-[#e50914] text-white text-[10px] font-black uppercase shrink-0">
                    {isMovie ? '🔴 Full Movie' : `EP ${String(activeStreamEp).padStart(2, '0')} / ${totalEpisodesNum}`}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#f59e0b]/20 border border-[#f59e0b]/50 text-[10px] font-bold text-amber-300 uppercase truncate">
                    {activeAudio === 'Hindi Dubbed'
                      ? 'HINDI DUBBED'
                      : activeAudio.includes('Fan')
                      ? 'FAN DUBBED'
                      : 'ORIGINAL'}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={handleCopyEpisodeLink}
                    className="px-2 py-1 rounded bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {epLinkCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Link2 className="w-3 h-3" />}
                    <span>{epLinkCopied ? 'Copied' : 'Link'}</span>
                  </button>
                  <button
                    onClick={handleClosePlayer}
                    className="w-6 h-6 rounded bg-red-500/20 border border-red-500/40 text-red-200 flex items-center justify-center cursor-pointer"
                    aria-label="Close Video Player"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Lights Off dimmer backdrop for external embed cinema frame */}
            {isEmbedLightsOff && (resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive) && (
              <div
                onClick={() => setIsEmbedLightsOff(false)}
                className="fixed inset-0 z-[90] bg-black/90 cursor-pointer"
                aria-label="Turn lights back on"
              />
            )}

            {/* Mobile-Only Sticky 16:9 Video + Control Bar Below (OLED Focus Mode turns fixed #000000 without unmounting <video>) */}
            <div
              ref={embedCinemaFrameRef}
              className={
                isCinemaFocusMode
                  ? 'fixed inset-0 w-screen h-[100dvh] z-[100080] bg-[#000000] flex flex-col items-center justify-center overflow-hidden'
                  : resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive
                  ? `max-md:shrink-0 md:relative w-full bg-[#06070d] rounded-2xl overflow-hidden border border-white/12 border-t-2 border-t-[#ff1e56]/80 shadow-[0_24px_80px_rgba(0,0,0,0.85)] ${isEmbedLightsOff ? 'relative z-[95]' : ''}`
                  : 'max-md:shrink-0 md:relative w-full bg-[#07070c] md:rounded-2xl overflow-hidden md:border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.85)]'
              }
            >
              {(resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive) && !isCinemaFocusMode && currentPlayingStream && (
                <div className="w-full bg-[#080a12] border-b border-white/10 px-2.5 sm:px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#ff1e56] shrink-0" />
                    <span className="text-[11px] font-black text-white truncate">
                      {drama.title}
                    </span>
                    {!isMovie && (
                      <span className="text-[10px] font-bold text-zinc-400 shrink-0">
                        Ep {activeStreamEp || 1}
                      </span>
                    )}
                    <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded bg-white/10 text-amber-300 shrink-0">
                      {activeAudio}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsEmbedLightsOff((prev) => !prev)}
                      title="Lights Off"
                      className={`px-2 h-6 rounded-md text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                        isEmbedLightsOff ? 'bg-amber-400 text-black border-amber-200' : 'bg-white/[0.06] text-zinc-200 border-white/10'
                      }`}
                    >
                      <Lightbulb className="w-3 h-3" />
                      <span className="hidden sm:inline">{isEmbedLightsOff ? 'Lights On' : 'Lights Off'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReloadStream}
                      title="Reload Stream"
                      className="px-2 h-6 rounded-md bg-white/[0.06] hover:bg-white/[0.15] text-zinc-200 border border-white/10 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmbedPopupShieldOn((prev) => !prev)}
                      title="Toggle Popup Shield"
                      className={`px-2 h-6 rounded-md text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                        embedPopupShieldOn ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' : 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span className="hidden sm:inline">{embedPopupShieldOn ? 'Shield ON' : 'Shield OFF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFullscreen()}
                      title="Fullscreen"
                      className="px-2 h-6 rounded-md bg-white/10 hover:bg-[#e50914] text-white border border-white/15 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Maximize className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
              {renderVideoViewport()}
              {!isCinemaFocusMode && renderPlayerControlDeck()}
            </div>

            <div className="w-full max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto md:overflow-visible pb-24 md:pb-16">
            {!isTouchLocked && (
              <div className="px-2 pt-2 bg-[#0b0d17]/65">
                {renderDubbingCreditStrip()}
              </div>
            )}
            {!isTouchLocked && (
              <div className={`px-2 py-1.5 ${isVideoPlaying ? 'bg-[#07070c]' : 'bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-xl'} border-t border-b border-white/10 space-y-1.5`}>
                {/* Track & Cloud Server Pills (when available) */}
                {(playerTrackSwitcherList.length > 1 || (currentSourceMeta && currentSourceMeta.mirrors.length > 0)) && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
                    {playerTrackSwitcherList.map((item) => (
                      <button
                        key={`mob-trk-${item.track}`}
                        onClick={() => handleSwitchPlayerTrack(item.track)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                          activeAudio === item.track ? 'bg-[#e50914] text-white' : 'bg-white/5 text-zinc-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                    {currentSourceMeta?.mirrors.map((mirror, idx) => (
                      <button
                        key={`mob-srv-${idx}`}
                        onClick={() => handleMirrorSelect(idx, mirror.label)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shrink-0 border cursor-pointer ${
                          activeMirrorIndex === idx
                            ? 'bg-emerald-600 text-white border-emerald-400/50'
                            : isVideoPlaying
                            ? 'bg-[#12141e] text-zinc-300 border-white/10'
                            : 'bg-white/[0.07] backdrop-blur-md text-zinc-300 border-white/10'
                        }`}
                      >
                        {mirror.label}
                      </button>
                    ))}
                  </div>
                )}

                {isStudioToolsOpen && renderStudioToolsDeck()}

                {/* Row 3: Compact Quick Episode Jump Pills (Hidden for single-part movies) */}
                {!isMovie && activeTrackStreamables.length > 0 && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-1 border-t border-white/[0.06]">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 mr-1">
                      EPISODES:
                    </span>
                    {activeTrackStreamables.map((item) => {
                      const isPlayingThis = item.epNum === currentPlayingStream.epNum;
                      return (
                        <button
                          key={`mob-quick-ep-${activeAudio}-${item.epNum}`}
                          onClick={(e) => handleOpenStream(item.epNum, activeAudio, item.episodeKey, e)}
                          className={`text-[10px] px-2 py-0.5 rounded font-bold whitespace-nowrap shrink-0 border cursor-pointer ${
                            isPlayingThis
                              ? 'bg-[#e50914] text-white border-red-400/50'
                              : isVideoPlaying
                              ? 'bg-[#12141e] text-zinc-300 border-white/10'
                              : 'bg-white/[0.07] backdrop-blur-md text-zinc-300 border-white/10'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* DMCA Notice Box */}
            {!isTouchLocked && (
              <div className={`px-3 py-1.5 ${isVideoPlaying ? 'bg-[#07070c]' : 'bg-white/[0.04] max-md:bg-[#0c0e18] backdrop-blur-xl'} border-b border-white/[0.07] flex items-center justify-between gap-2`}>
                <p className="text-[10px] text-zinc-400 leading-snug">
                  🛡️ DMCA Safe-Harbor: AsiaFlix Prime embeds third-party cloud hosts and stores no video files.
                </p>
                {onReportIssue && (
                  <button
                    onClick={onReportIssue}
                    className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Report
                  </button>
                )}
              </div>
            )}
            {/* Mobile Player Engagement Action Bar & Live Comments */}
            {!isTouchLocked && currentPlayingStream && (
              <div className={`px-3 py-2 ${isVideoPlaying ? 'bg-[#07070c]' : 'bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-xl'} border-b border-white/[0.08]`}>
                <VideoEngagementBar
                  itemId={isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${activeStreamEp || 1}`}
                  title={isMovie ? drama.title : `${drama.title} Ep ${activeStreamEp || 1}`}
                  rating={parseFloat(formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)) || drama.rating}
                  releasedAtMs={
                    getOrInitLinkAddedTimestamp(
                      isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${activeStreamEp || 1}`,
                      isMovie ? drama.streamAddedAt || undefined : currentEpObj?.addedAt || undefined,
                      Boolean(currentPlayingStream?.streamUrl && /^https?:\/\//i.test(currentPlayingStream.streamUrl)),
                      currentPlayingStream?.streamUrl
                    ) || undefined
                  }
                  hasStreamLink={Boolean(currentPlayingStream?.streamUrl && /^https?:\/\//i.test(currentPlayingStream.streamUrl))}
                  dramaMeta={{
                    releaseYear: drama.releaseYear,
                    cast: resolvedCastAndDirector.cast.map((c) => c.name).slice(0, 4),
                    director: resolvedCastAndDirector.director?.name || drama.director,
                    genre: drama.tags?.join(', ') || drama.subCategory || drama.category,
                    synopsis: wikiDetails?.storyParagraphs?.[0] || drama.synopsis,
                  }}
                  isSaved={isWatchlisted}
                  isOwnerRole={isStrictOwner}
                  onToggleSave={onToggleWatchlist ? () => onToggleWatchlist(drama) : undefined}
                  onShare={handleShare}
                  onDownload={
                    isExternalEmbedActive || !canShowOfflineSaveButton(currentPlayingStream?.streamUrl)
                      ? undefined
                      : () =>
                          currentPlayingStream &&
                          openDownloadQualityPrompt(
                            currentPlayingStream.epNum,
                            currentPlayingStream.streamUrl,
                            trackCustomAudio || resolveTrackAudioForEpisode(currentPlayingStream.epNum, activeAudio),
                            currentEpObj?.subtitleTracks?.[0]?.url
                          )
                  }
                />
              </div>
            )}
            {/* 2. Rebuilt 5-Section Series Details */}
            {renderSeriesDetailsSections(true)}
            </div>
          </>
        )}
        {renderDownloadQualityPickerModal()}
        {renderDirectDownloadQualityModal()}
        {isCaptureQuotaOpen && !isAdmin && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsCaptureQuotaOpen(false);
            }}
            className="fixed inset-0 z-[270] bg-black/85 flex items-center justify-center p-4"
            role="dialog"
            aria-label="Report Issue Capture"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#0e1018] border border-white/15 p-4 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white">Report Issue Capture</h4>
                <button
                  type="button"
                  onClick={() => setIsCaptureQuotaOpen(false)}
                  className="p-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#e50914] text-white border border-white/15 cursor-pointer"
                  aria-label="Close capture dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <CaptureQuotaPanel
                isOwnerAdmin={isStrictOwner}
                compact
                onStatusMessage={(msg) => showHudFeedback(msg)}
              />
            </div>
          </div>
        )}
      </div>
    );
    return typeof document !== 'undefined'
      ? createPortal(
          <>
            {mobileJsx}
            {renderVerifyFlowOverlay()}
            <TrailerLightboxModal
              drama={drama}
              isOpen={isTrailerModalOpen}
              onClose={() => setIsTrailerModalOpen(false)}
              onStartWatching={
                heroStreamTarget
                  ? () => {
                      handleOpenStream(
                        heroStreamTarget.ep.epNum,
                        heroStreamTarget.track,
                        heroStreamTarget.ep.episodeKey
                      );
                    }
                  : undefined
              }
            />
          </>,
          document.body
        )
      : null;
  }

  if (!isMiniPlayer && detailSubView !== 'main') {
    return renderDrillDownSubView();
  }

  const desktopJsx = (
    <div
      ref={!isMiniPlayer ? modalScrollRef : undefined}
      style={
        isMiniPlayer
          ? { transform: `translate3d(${miniPlayerOffset.x}px, ${miniPlayerOffset.y}px, 0)` }
          : undefined
      }
      onWheel={(e) => {
        if (!isMiniPlayer) e.stopPropagation();
      }}
      className={
        isMiniPlayer
          ? 'fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[99990] w-60 sm:w-72 rounded-2xl border-2 border-[#e50914] bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.95)] overflow-hidden text-white touch-none'
          : `afp-app-modal-frame ${
              isCinemaFocusMode ? 'afp-focus-active z-[100080] bg-black' : 'z-[99999] animate-fade-in'
            } fixed inset-0 max-md:h-[100dvh] max-md:overflow-hidden max-md:flex max-md:flex-col md:block md:h-screen md:overflow-y-auto overscroll-contain touch-pan-y text-white pb-24 transition-colors duration-300 ${
              isLightsOff && isPlayerActive ? 'bg-black' : 'bg-[#07070c]'
            }`
      }
    >
      {/* Draggable Mini-Player Compact Header Bar */}
      {isMiniPlayer && (
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            miniDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: miniPlayerOffset.x,
              origY: miniPlayerOffset.y,
            };
          }}
          onPointerMove={(e) => {
            if (!miniDragRef.current) return;
            const dx = e.clientX - miniDragRef.current.startX;
            const dy = e.clientY - miniDragRef.current.startY;
            setMiniPlayerOffset({
              x: miniDragRef.current.origX + dx,
              y: miniDragRef.current.origY + dy,
            });
          }}
          onPointerUp={() => {
            miniDragRef.current = null;
          }}
          onPointerCancel={() => {
            miniDragRef.current = null;
          }}
          className="px-2.5 py-1.5 bg-white/[0.07] max-md:bg-[#080a12] backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#e50914] animate-pulse shrink-0" />
            <span className="text-[11px] font-black text-white truncate">
              {drama.title} · {isMovie ? 'Movie' : `Ep ${activeStreamEp ?? 1}`}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {resolvedPlayerSource?.type === 'video' && (
              <button
                onClick={() => {
                  const vid = videoRef.current;
                  if (!vid) return;
                  if (vid.paused) vid.play().catch(() => {});
                  else vid.pause();
                }}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title={isVideoPlaying ? 'Pause' : 'Play'}
              >
                {isVideoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-white" />}
              </button>
            )}
            {onToggleMiniPlayer && (
              <button
                onClick={onToggleMiniPlayer}
                className="px-1.5 py-1 rounded-lg bg-[#e50914] hover:bg-red-600 text-white text-[10px] font-black cursor-pointer flex items-center gap-0.5"
                title="Expand Full Cinema Page"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1 rounded-lg bg-white/10 hover:bg-red-600 text-white cursor-pointer"
              title="Close Mini-Player"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Sticky Full-Width Page Top Navigation Bar */}
      {!isMiniPlayer && !isCinemaFocusMode && (
        <header className="sticky top-0 z-40 w-full px-4 sm:px-8 py-3.5 bg-[#0b0d17]/70 max-md:bg-[#080a12] backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-3 shrink-0 shadow-[0_8px_30px_rgba(0,0,0,0.85)]">
          <button
            onClick={onClose}
            className="px-5 py-2.5 text-base sm:text-lg font-black rounded-xl bg-white/10 hover:bg-[#e50914] text-white border border-white/15 flex items-center gap-2 transition-all cursor-pointer shrink-0 shadow-lg"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center justify-center gap-2.5 min-w-0 flex-1 px-2">
            <h1 className="text-base sm:text-xl font-black text-white truncate">{drama.title}</h1>
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-[11px] font-black text-amber-300 uppercase tracking-wider shrink-0">
              {activeAudioBadgeText}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-3 rounded-xl bg-white/10 hover:bg-[#e50914] text-white border border-white/15 transition-all cursor-pointer shrink-0 shadow-lg"
            aria-label="Close Drama Page"
          >
            <X className="w-5 h-5" />
          </button>
        </header>
      )}

      {/* Glowing Share / Deep-Link Copy Toast */}
      {shareToast && !isMiniPlayer && (
        <div className="fixed top-20 right-4 sm:right-8 z-50 px-4 py-2.5 rounded-xl bg-emerald-950/95 border border-emerald-400/50 text-emerald-200 text-xs sm:text-sm font-black shadow-[0_0_25px_rgba(16,185,129,0.45)] flex items-center gap-2 backdrop-blur-xl animate-fade-in">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{shareToast}</span>
        </div>
      )}

      {/* Lights-Off Cinema Overlay Dimmer inside page */}
      {isLightsOff && isPlayerActive && !isMiniPlayer && (
        <div
          onClick={() => setIsLightsOff(false)}
          className="absolute inset-0 z-20 bg-black/92 backdrop-blur-sm transition-opacity duration-300 cursor-pointer"
          title="Click anywhere outside the player to turn lights back on"
        />
      )}

      <div
        className={
          isMiniPlayer
            ? 'w-full flex flex-col'
            : 'relative w-full mx-auto bg-transparent text-white transition-all duration-300'
        }
      >
        {/* Desktop Pre-Playback Uncovered Banner + Metadata & Actions Cleanly Below */}
        {!isPlayerActive && !isMiniPlayer && (
          <div className="w-full shrink-0 flex flex-col bg-[#07070c]">
            <div className="relative w-full aspect-[21/9] min-h-[280px] max-h-[460px] overflow-hidden bg-black sm:rounded-b-2xl shrink-0">
              {activeHeroArtworkSrc ? (
                <img
                  src={activeHeroArtworkSrc}
                  alt={drama.title}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: heroVisuals.objectPosition }}
                  onLoad={() => setHeroArtworkLoaded(true)}
                  onError={() => {
                    markImageUrlFailed(activeHeroArtworkSrc, drama.heroBanner2 || drama.poster);
                    setHeroArtworkIdx((idx) => idx + 1);
                  }}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2a0814] via-[#120b18] to-[#08080e] flex flex-col items-center justify-center p-6 text-center select-none">
                  <span className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-400/80 mb-1.5">
                    AsiaFlix Prime
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-white/95 line-clamp-2 max-w-xl">
                    {drama.title}
                  </span>
                  {effectiveHeroYear ? (
                    <span className="mt-1.5 text-xs font-bold text-zinc-400">{effectiveHeroYear}</span>
                  ) : null}
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#07070c] to-transparent" />
              {renderInlineHeroTrailerOverlay()}
            </div>

            {/* Banner Metadata, Title & Quick Actions Cleanly Below the Artwork */}
            <div
              className="relative px-4 sm:px-8 pt-3.5 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 bg-[#07070c]"
              style={{
                backgroundImage: `radial-gradient(circle at 30% 0%, rgba(${heroVisuals.accentRgb}, 0.28), transparent 65%)`,
              }}
            >
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="bg-[#e50914] text-white text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded shadow">
                    {drama.category}
                  </span>

                  {/* Color-Coded Age Rating Badge */}
                  {drama.ageRating &&
                    (() => {
                      const ageInfo = getAgeRatingMeta(drama.ageRating);
                      return ageInfo.is18Plus ? (
                        <AdultsOnlyBadge size="sm" />
                      ) : (
                        <span className={`text-xs font-black px-2.5 py-0.5 rounded ${ageInfo.pillClass}`}>
                          {ageInfo.label}
                        </span>
                      );
                    })()}

                  {/* Sub-Category / Content Type Badge */}
                  {drama.subCategory && (
                    <span className="bg-white/10 text-zinc-200 text-xs font-semibold px-2 py-0.5 rounded backdrop-blur-sm">
                      {drama.subCategory}
                    </span>
                  )}

                  <span className="bg-white/10 text-zinc-200 text-xs font-semibold px-2 py-0.5 rounded backdrop-blur-sm">
                    {effectiveHeroYear}
                  </span>

                  <div className="flex items-center gap-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded text-xs font-black">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)}</span>
                  </div>

                  {/* Exact Details Pill (Episode Count or Runtime) */}
                  {effectiveSeasonDetails && (
                    <span className="bg-sky-500/20 text-sky-300 border border-sky-500/30 px-2 py-0.5 rounded text-xs font-bold flex items-center gap-1">
                      {isMovie ? <Film className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                      <span>{effectiveSeasonDetails}</span>
                    </span>
                  )}

                  {/* Smart Binge Finish Planner Pill */}
                  {!isMovie && bingePlannerData && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowBingePlanner((v) => !v)}
                        className="bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 px-2.5 py-0.5 rounded text-xs font-black flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <Clock className="w-3 h-3 text-cyan-300" />
                        <span>⏱️ {bingePlannerData.formattedLeft}</span>
                      </button>
                      {showBingePlanner && (
                        <div className="absolute left-0 top-full mt-2 z-50 w-64 p-3.5 rounded-2xl bg-[#0c1020]/95 max-md:bg-[#0c0e18] backdrop-blur-2xl border border-cyan-400/40 shadow-2xl space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-white">Smart Binge Planner</span>
                            <button
                              type="button"
                              onClick={() => setShowBingePlanner(false)}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            {bingePlannerData.remainingEps} episodes remaining (~{bingePlannerData.avgRuntimeMin}m avg)
                          </p>
                          <div className="space-y-1.5 text-xs border-t border-white/10 pt-2">
                            <div className="flex justify-between text-zinc-200">
                              <span>1 Ep / day</span>
                              <span className="font-black text-cyan-300">{bingePlannerData.finish1PerDay}</span>
                            </div>
                            <div className="flex justify-between text-zinc-200">
                              <span>2 Eps / day</span>
                              <span className="font-black text-emerald-300">{bingePlannerData.finish2PerDay}</span>
                            </div>
                            <div className="flex justify-between text-zinc-200">
                              <span>Weekend Binge</span>
                              <span className="font-black text-amber-300">{bingePlannerData.finishWeekendBinge}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status Pill (Exact Status Text) */}
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded text-xs font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{effectiveSeasonStatus}</span>
                  </span>

                  {/* Schedule Pill if ongoing */}
                  {effectiveSeasonSchedule && effectiveSeasonSchedule.trim() ? (
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded text-xs font-bold flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>{effectiveSeasonSchedule}</span>
                    </span>
                  ) : null}

                  {isTopOne || drama.spotlightTag === 'TOP #1' ? (
                    <span className="bg-gradient-to-r from-amber-400 to-yellow-500 text-black px-2.5 py-0.5 rounded text-xs font-black flex items-center gap-1 shadow-lg shadow-amber-500/30 animate-pulse">
                      <span>👑</span>
                      <span>TOP 1 IN ASIAFLIX</span>
                    </span>
                  ) : null}
                </div>

                <h2 className={`${getPosterTitleStyleClass(drama)} text-2xl sm:text-3xl lg:text-4xl`}>
                  {drama.title || liveSeriesMeta?.officialTitle || 'Untitled Series'}
                </h2>
                {(drama.originalTitle || (!drama.subCategory && liveSeriesMeta?.genres?.length)) && (
                  <p className="text-zinc-400 text-xs font-semibold mt-0.5">
                    {drama.originalTitle || liveSeriesMeta?.genres?.slice(0, 3).join(' · ')}
                  </p>
                )}
                <div className="mt-3">
                  {renderDubbingCreditStrip()}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {savedDramaProgress && savedDramaProgress.currentTime >= 2 && (
                  <button
                    onClick={handleResumeSavedProgress}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-black text-xs font-black shadow-[0_0_25px_rgba(245,158,11,0.5)] hover:scale-105 active:scale-95 transition-all cursor-pointer border border-amber-300/60"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>
                      {isMovie
                        ? `▶ Resume Full Movie from ${formatTimeSeconds(savedDramaProgress.currentTime)}`
                        : `▶ Resume Ep ${savedDramaProgress.ep} from ${formatTimeSeconds(savedDramaProgress.currentTime)}`}
                    </span>
                  </button>
                )}

                {(() => {
                  const moviePxDesktop =
                    isMovie && activeAudio === 'Hindi Dubbed'
                      ? sanitizeMediaOrVaultUrl(drama.moviePixelDrainUrl || episodesForActiveAudio[0]?.pixelDrainUrl)
                      : null;
                  if (moviePxDesktop) {
                    const isTbDesk = isTeraBoxHostUrl(moviePxDesktop);
                    const isFnDesk = !isTbDesk && isFileNextHostUrl(moviePxDesktop);
                    const deskThemeClass = isTbDesk
                      ? 'bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#2563eb] border border-sky-300/45 text-white shadow-[0_6px_18px_rgba(14,165,233,0.35)] hover:brightness-110'
                      : isFnDesk
                      ? 'bg-gradient-to-r from-[#18181f] via-[#261710] to-[#ea580c] border border-orange-400/50 text-white shadow-[0_6px_18px_rgba(249,115,22,0.35)] hover:brightness-110'
                      : 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#be123c] border border-pink-400/35 text-white shadow-[0_6px_18px_rgba(229,9,20,0.45)] hover:brightness-110';
                    return (
                      <button
                        type="button"
                        onClick={() => startPixelDrainVerification(moviePxDesktop, 1, 'Full Movie')}
                        className={`group relative overflow-hidden flex items-center gap-2.5 min-h-[44px] px-5 py-2.5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${deskThemeClass}`}
                      >
                        <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                        <span className="flex items-center gap-1 shrink-0 relative">
                          {isTbDesk ? (
                            <TeraBoxLogo className="w-5 h-5 shrink-0" />
                          ) : isFnDesk ? (
                            <FileNextLogo className="w-5 h-5 shrink-0" />
                          ) : (
                            <DownloadCloud className="w-4 h-4" />
                          )}
                        </span>
                        <span className="flex flex-col items-start leading-tight text-left relative">
                          <span className="text-xs font-black tracking-wide">
                            {isTbDesk ? 'TeraBox' : isFnDesk ? 'FileNext' : 'Watch / Download'}
                          </span>
                          <span className="text-[10px] font-bold text-white/85">1080p FHD Server · Tap to Open</span>
                        </span>
                      </button>
                    );
                  }
                  if (!heroStreamTarget) {
                    if (!hasManualSeriesTrailer) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsTrailerModalOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.18] backdrop-blur-md border border-amber-300/45 text-amber-100 text-xs font-black shadow-[0_0_22px_rgba(245,158,11,0.22)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5 text-amber-300" />
                        <span>Watch Trailer</span>
                      </button>
                    );
                  }
                  return (
                    <>
                      <button
                        type="button"
                        onClick={(e) =>
                          handleOpenStream(
                            heroStreamTarget.ep.epNum,
                            heroStreamTarget.track,
                            heroStreamTarget.ep.episodeKey,
                            e
                          )
                        }
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] hover:brightness-110 text-white text-xs font-black shadow-[0_0_25px_rgba(229,9,20,0.5)] hover:scale-105 active:scale-95 transition-all cursor-pointer border border-red-400/35"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>
                          {isMovie
                            ? 'Watch Full Movie (1080p HD)'
                            : `Stream Online in HD (Ep ${heroStreamTarget.ep.epNum})`}
                        </span>
                      </button>
                      {hasManualSeriesTrailer && (
                        <button
                          type="button"
                          onClick={() => setIsTrailerModalOpen(true)}
                          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.18] backdrop-blur-md border border-amber-300/45 text-amber-100 text-xs font-black shadow-[0_0_22px_rgba(245,158,11,0.22)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          <Film className="w-3.5 h-3.5 text-amber-300" />
                          <span>Watch Trailer</span>
                        </button>
                      )}
                      {appInstallEnabled && !effectiveInstalledApp && (
                        <a
                          href={buildAppDeepLink({
                            seriesTitle: drama.title,
                            dramaId: drama.id,
                            epNum: heroStreamTarget.ep.epNum,
                            track: heroStreamTarget.track,
                          })}
                          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] backdrop-blur-md border border-white/15 text-white text-xs font-bold hover:scale-105 active:scale-95 transition-all"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>📲 Open in AsiaFlix Prime App</span>
                        </a>
                      )}
                    </>
                  );
                })()}

                {isMovie && activeAudio === 'Hindi Dubbed' && (hasMovieDownloadLinks || hasCompleteZipDownloads) && (
                  <button
                    type="button"
                    onClick={() => setPendingMovieDirectDownload(true)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500/25 to-indigo-600/25 hover:brightness-115 border border-cyan-400/50 text-cyan-100 text-xs font-black transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-300" />
                    <span>📥 Download Movie</span>
                  </button>
                )}

                {currentAudioLink && (
                  <a
                    href={currentAudioLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-105 active:scale-95 transition-all"
                  >
                    <Send className="w-4 h-4" />
                    <span>Open in Telegram ({activeAudio})</span>
                  </a>
                )}

                {/* Sabse Aage (#1) Button: STRICTLY visible only when admin is authenticated */}
                {isAdminAuthenticated && onMoveToFront && (
                  <button
                    onClick={() => {
                      onMoveToFront(drama.id);
                      setFrontSuccess(true);
                      setTimeout(() => setFrontSuccess(false), 3500);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-red-500/20 hover:from-amber-500 hover:to-red-600 text-amber-300 hover:text-white border border-amber-500/30 text-xs font-black transition-all shadow-sm cursor-pointer"
                    title="Admin Control: Is drama ko portal par sabse aage (#1 position) par set karein"
                  >
                    <span>👑 Set #1 Front</span>
                  </button>
                )}

                <button
                  onClick={handleShare}
                  className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                    copied
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.35)]'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/10 text-white'
                  }`}
                  title="Copy Direct Shareable Series Link"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                  <span>{copied ? 'Series Link Copied!' : 'Copy Series Link'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Page Body Container */}
        {isMiniPlayer ? (
          <div className="w-full">
            {isPlayerActive && currentPlayingStream && (
              <div className="relative z-30">
                <div className="bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-2xl overflow-hidden flex flex-col">
                  {renderVideoViewport()}
                </div>
              </div>
            )}
          </div>
        ) : isPlayerActive && currentPlayingStream ? (
          <>
            {/* DESKTOP/LAPTOP NATURAL SCROLL PLAYER VIEW — Sticky ONLY on Mobile (<768px), Scrolls Naturally on Laptop */}
            <div className="w-full bg-[#07070c] border-b border-white/10 shadow-[0_14px_40px_rgba(0,0,0,0.92)]">
              <div className="mx-auto w-full">
                <div className="relative">
                  {/* Subtle Crimson-Violet Ambient Cinema Glow Halo (GPU opacity pulse only) */}
                  {!isCinemaFocusMode && (
                    <div
                      aria-hidden="true"
                      style={{
                        background: isAmbilightOn
                          ? `radial-gradient(circle at 50% 50%, rgba(${ambilightRgb || heroVisuals.accentRgb}, 0.5), rgba(168, 85, 247, 0.24) 55%, transparent 80%)`
                          : 'radial-gradient(circle at 32% 45%, rgba(255, 30, 86, 0.28), rgba(139, 92, 246, 0.2) 52%, transparent 78%)',
                      }}
                      className={`pointer-events-none hidden md:block absolute -inset-5 -z-10 rounded-3xl afp-cinema-halo transition-opacity duration-500 ${
                        isVideoPlaying ? 'opacity-90' : 'opacity-45'
                      }`}
                    />
                  )}
                  <div
                    className={
                      isCinemaFocusMode
                        ? 'bg-[#000000] flex flex-col'
                        : 'sm:rounded-2xl overflow-hidden border border-white/[0.1] bg-[#0b0d17]/90 shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col'
                    }
                  >
                    {!isTouchLocked && !isCinemaFocusMode && (
                      <div className="px-4 py-2.5 bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#e50914] text-white text-xs sm:text-sm font-black uppercase tracking-wider shadow-[0_0_18px_rgba(229,9,20,0.45)] border border-red-400/40 shrink-0">
                            <span>
                              {isMovie
                                ? '🎬 FULL MOVIE • 1080P FHD'
                                : `🎬 EPISODE ${String(activeStreamEp).padStart(2, '0')} / ${totalEpisodesNum}`}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <h3 className="text-sm sm:text-base font-black text-white truncate max-w-[280px] sm:max-w-[380px]">
                              {drama.title}
                            </h3>
                            {(isAdmin || !activeAiDubMeta) && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-[10px] font-black text-amber-300 uppercase tracking-wider shrink-0">
                                {isAdmin
                                  ? activeAudioBadgeText
                                  : activeAudio === 'Hindi Dubbed'
                                  ? '🔊 HINDI DUBBED'
                                  : activeAudio.includes('Fan')
                                  ? '🎙️ FAN DUBBED'
                                  : '💬 ORIGINAL'}
                              </span>
                            )}
                            {watchPartyRoom && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#ff1e56]/25 border border-[#ff1e56]/50 text-pink-200 text-[10px] font-black uppercase tracking-wider shrink-0">
                                <span>👯‍♂️ PARTY #{watchPartyRoom}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {activeStreamEp !== null && (
                            <button
                              onClick={handleCopyEpisodeLink}
                              className={`px-3 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                                epLinkCopied
                                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                                  : 'bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 text-amber-200 border-[#f59e0b]/40'
                              }`}
                            >
                              {epLinkCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                              <span>{epLinkCopied ? (isMovie ? 'Copied Movie!' : `Copied Ep ${activeStreamEp}!`) : isMovie ? 'Copy Movie Link' : `Copy Ep ${activeStreamEp}`}</span>
                            </button>
                          )}
                          <button
                            onClick={handleClosePlayer}
                            className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 hover:text-white border border-white/15 text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Info</span>
                          </button>
                          <button
                            onClick={handleClosePlayer}
                            className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-[#e50914] text-red-200 hover:text-white border border-red-500/40 text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Close</span>
                          </button>
                        </div>
                      </div>
                    )}
                    {isEmbedLightsOff && (resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive) && (
                      <div
                        onClick={() => setIsEmbedLightsOff(false)}
                        className="fixed inset-0 z-[90] bg-black/90 cursor-pointer"
                        aria-label="Turn lights back on"
                      />
                    )}
                    <div
                      ref={embedCinemaFrameRef}
                      className={
                        isCinemaFocusMode
                          ? 'fixed inset-0 w-screen h-[100dvh] z-[100080] bg-[#000000] flex flex-col items-center justify-center overflow-hidden'
                          : resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive
                          ? `max-md:shrink-0 md:relative w-full bg-[#06070d] rounded-2xl overflow-hidden border border-white/12 border-t-2 border-t-[#ff1e56]/80 shadow-[0_24px_80px_rgba(0,0,0,0.85)] ${isEmbedLightsOff ? 'relative z-[95]' : ''}`
                          : 'max-md:shrink-0 md:relative w-full bg-black'
                      }
                    >
                      {(resolvedPlayerSource?.type === 'iframe' || isExternalEmbedActive) && !isCinemaFocusMode && currentPlayingStream && (
                        <div className="w-full bg-[#080a12] border-b border-white/10 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-[#ff1e56] shrink-0" />
                            <span className="text-xs font-black text-white truncate">
                              {drama.title}
                            </span>
                            {!isMovie && (
                              <span className="text-[11px] font-bold text-zinc-400 shrink-0">
                                Ep {activeStreamEp || 1}
                              </span>
                            )}
                            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white/10 text-amber-300 shrink-0">
                              {activeAudio}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setIsEmbedLightsOff((prev) => !prev)}
                              className={`px-2.5 h-7 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 cursor-pointer ${
                                isEmbedLightsOff ? 'bg-amber-400 text-black border-amber-200' : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 border-white/10'
                              }`}
                            >
                              <Lightbulb className="w-3 h-3" />
                              <span>{isEmbedLightsOff ? 'Lights On' : 'Lights Off'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleReloadStream}
                              className="px-2.5 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 border border-white/10 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>Reload</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEmbedPopupShieldOn((prev) => !prev)}
                              className={`px-2.5 h-7 rounded-lg text-[10.5px] font-bold border flex items-center gap-1 cursor-pointer ${
                                embedPopupShieldOn ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' : 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                              }`}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>{embedPopupShieldOn ? 'Popup Shield ON' : 'Popup Shield OFF'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFullscreen()}
                              className="px-2.5 h-7 rounded-lg bg-white/10 hover:bg-[#e50914] text-white border border-white/15 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Maximize className="w-3 h-3" />
                              <span>{isFullscreenActive ? 'Exit' : 'Fullscreen'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                      {renderVideoViewport()}
                      {!isCinemaFocusMode && renderPlayerControlDeck()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* LOWER STUDIO CONTROLS, EPISODES, ENGAGEMENT & DETAILS */}
            <div className="w-full max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto md:overflow-visible pb-24">
              <div className={`mx-auto w-full space-y-6 p-3 sm:p-6 pt-3 ${isTheaterMode ? 'max-w-none' : 'max-w-[1600px]'}`}>
                {!isTouchLocked && renderDubbingCreditStrip()}
                <div className="rounded-2xl border border-white/15 bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col">
                  {!isTouchLocked && (
                    <>
                    {isAdmin && (
                      <div className="bg-[#0b0d17]/65 max-md:bg-[#0c0e18] backdrop-blur-2xl border-t border-b border-white/10 px-4 py-2.5 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-zinc-400">
                            {activeQualityMeta.shortBadge} • Speed {playbackSpeed}x
                          </span>
                        </div>
                        {/* EXPANDABLE 4-TAB VIP STUDIO DECK (EQ / Loop / Vault / Watch Party — Admin Only) */}
                        {isStudioToolsOpen && renderStudioToolsDeck()}
                      </div>
                    )}

                    {/* 4. Cloud Servers (India No-VPN) + Episode Navigation, Audio Switcher & Utility Modes */}
                    <div className="px-4 py-3 bg-white/[0.04] max-md:bg-[#0c0e18] backdrop-blur-xl space-y-2.5">
                      {/* Cloud Server Switcher Row (shown whenever mirrors exist) */}
                      {currentSourceMeta && currentSourceMeta.mirrors.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black text-emerald-300 uppercase tracking-wider flex items-center gap-1 mr-1">
                              <Server className="w-3.5 h-3.5 text-emerald-400" />
                              <span>🇮🇳 Cloud Servers:</span>
                            </span>
                            {currentSourceMeta.mirrors.map((mirror, idx) => {
                              const isMirrorActive = activeMirrorIndex === idx;
                              return (
                                <button
                                  key={`${mirror.label}-${idx}`}
                                  onClick={() => handleMirrorSelect(idx, mirror.label)}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-all cursor-pointer whitespace-nowrap ${
                                    isMirrorActive
                                      ? 'bg-emerald-600 text-white border-emerald-400/50 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 hover:text-white border-white/15'
                                  }`}
                                >
                                  {mirror.label}
                                </button>
                              );
                            })}
                          </div>
                          <span className="text-[11px] font-semibold text-zinc-400">
                            💡 No VPN needed on Server 1/2 in India
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        {/* Left: Prev/Next Ep + 1-Click Audio Switcher */}
                        <div className="flex flex-wrap items-center gap-2">
                          {!isMovie && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={(e) =>
                                  prevStreamItem &&
                                  handleOpenStream(prevStreamItem.epNum, activeAudio, prevStreamItem.episodeKey, e)
                                }
                                disabled={!prevStreamItem}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1 border transition-all whitespace-nowrap ${
                                  prevStreamItem
                                    ? 'bg-white/[0.08] hover:bg-white/[0.15] text-white border-white/15 cursor-pointer'
                                    : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                                }`}
                              >
                                <SkipBack className="w-3.5 h-3.5" />
                                <span>Prev Ep</span>
                              </button>

                              <button
                                onClick={(e) =>
                                  nextStreamItem &&
                                  handleOpenStream(nextStreamItem.epNum, activeAudio, nextStreamItem.episodeKey, e)
                                }
                                disabled={!nextStreamItem}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1 border transition-all whitespace-nowrap ${
                                  nextStreamItem
                                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white border-red-400/40 shadow cursor-pointer'
                                    : 'bg-white/[0.02] text-zinc-600 border-white/5 cursor-not-allowed'
                                }`}
                              >
                                <span>Next Ep</span>
                                <SkipForward className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {playerTrackSwitcherList.length > 0 && (
                            <div className="flex items-center gap-1 bg-white/[0.04] p-0.5 rounded-lg border border-white/10">
                              {playerTrackSwitcherList.map((item) => {
                                const isTrackActive = activeAudio === item.track;
                                return (
                                  <button
                                    key={item.track}
                                    onClick={() => handleSwitchPlayerTrack(item.track)}
                                    className={`px-2.5 py-1 rounded-md text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
                                      isTrackActive
                                        ? 'bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white shadow'
                                        : 'text-zinc-300 hover:text-white hover:bg-white/[0.08]'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right: Lights Off, Theater, Fullscreen & Telegram Backup Link */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => setIsLightsOff((prev) => !prev)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              isLightsOff
                                ? 'bg-amber-400 text-black border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.6)]'
                                : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/10'
                            }`}
                          >
                            <Lightbulb className="w-3.5 h-3.5" />
                            <span>{isLightsOff ? 'Lights On' : 'Lights Off'}</span>
                          </button>

                          <button
                            onClick={() => setIsTheaterMode((prev) => !prev)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              isTheaterMode
                                ? 'bg-[#f59e0b] text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.5)]'
                                : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/10'
                            }`}
                          >
                            {isTheaterMode ? (
                              <Minimize2 className="w-3.5 h-3.5" />
                            ) : (
                              <Maximize2 className="w-3.5 h-3.5" />
                            )}
                            <span>Theater</span>
                          </button>

                          {resolvedPlayerSource?.type === 'video' &&
                            typeof document !== 'undefined' &&
                            document.pictureInPictureEnabled && (
                            <button
                              onClick={handleNativePiP}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                            >
                              <PictureInPicture2 className="w-3.5 h-3.5 text-cyan-400" />
                              <span>PiP</span>
                            </button>
                          )}

                          <button
                            onClick={handleFullscreen}
                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-white border border-white/15 text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                          >
                            <Maximize className="w-3.5 h-3.5" />
                            <span>Fullscreen</span>
                          </button>

                          {!hideTelegramSeriesLinks && currentPlayingStream.telegramUrl && (
                            <a
                              href={currentPlayingStream.telegramUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-[#e50914]/90 hover:bg-[#e50914] text-white text-[11px] font-black flex items-center gap-1.5 shadow whitespace-nowrap"
                            >
                              <Send className="w-3 h-3" />
                              <span>Telegram Backup Link</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Horizontal Quick Episode Selector Pills (Hidden for single-part movies) */}
                      {!isMovie && activeTrackStreamables.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-white/[0.06]">
                          <span className="text-[10px] font-black text-zinc-400 uppercase tracking-wider shrink-0 mr-1">
                            Episodes:
                          </span>
                          {activeTrackStreamables.map((item) => {
                            const isPlayingThis = item.epNum === currentPlayingStream.epNum;
                            return (
                              <button
                                key={`quick-ep-${activeAudio}-${item.epNum}`}
                                onClick={(e) => handleOpenStream(item.epNum, activeAudio, item.episodeKey, e)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 border transition-all cursor-pointer ${
                                  isPlayingThis
                                    ? 'bg-[#e50914] text-white border-red-400/50 shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 border-white/10'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 5. DMCA Safe-Harbor & Third-Party Host Disclaimer Bar */}
                    <div className="px-4 py-2.5 bg-white/[0.04] max-md:bg-[#0c0e18] backdrop-blur-xl border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        🛡️ Fair-Use &amp; DMCA Safe-Harbor Notice: AsiaFlix Prime does not host, upload, or store any video files on its servers. This player only embeds third-party cloud links provided by independent web hosts.
                      </p>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {isExternalEmbedActive && externalSourceLabel && (
                          <span className="sr-only">{externalSourceLabel}</span>
                        )}
                        {onReportIssue && (
                          <button
                            onClick={onReportIssue}
                            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[11px] font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Report / DMCA Takedown</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
                </div>

                {/* Desktop Player Engagement Action Bar & Live Comments */}
                {!isTouchLocked && currentPlayingStream && (
                  <div>
                    <VideoEngagementBar
                      itemId={isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${activeStreamEp || 1}`}
                      title={isMovie ? drama.title : `${drama.title} Ep ${activeStreamEp || 1}`}
                      rating={parseFloat(formatLiveRatingNumber(liveSeriesMeta?.rating, drama.rating)) || drama.rating}
                      releasedAtMs={
                        getOrInitLinkAddedTimestamp(
                          isMovie ? `movie:${drama.id}` : `ep:${drama.id}:${activeStreamEp || 1}`,
                          isMovie ? drama.streamAddedAt || undefined : currentEpObj?.addedAt || undefined,
                          Boolean(currentPlayingStream?.streamUrl && /^https?:\/\//i.test(currentPlayingStream.streamUrl)),
                          currentPlayingStream?.streamUrl
                        ) || undefined
                      }
                      hasStreamLink={Boolean(currentPlayingStream?.streamUrl && /^https?:\/\//i.test(currentPlayingStream.streamUrl))}
                      dramaMeta={{
                        releaseYear: drama.releaseYear,
                        cast: resolvedCastAndDirector.cast.map((c) => c.name).slice(0, 4),
                        director: resolvedCastAndDirector.director?.name || drama.director,
                        genre: drama.tags?.join(', ') || drama.subCategory || drama.category,
                        synopsis: wikiDetails?.storyParagraphs?.[0] || drama.synopsis,
                      }}
                      isSaved={isWatchlisted}
                      isOwnerRole={isStrictOwner}
                      onToggleSave={onToggleWatchlist ? () => onToggleWatchlist(drama) : undefined}
                      onShare={handleShare}
                      onDownload={
                        isExternalEmbedActive || !canShowOfflineSaveButton(currentPlayingStream?.streamUrl)
                          ? undefined
                          : () =>
                              currentPlayingStream &&
                              openDownloadQualityPrompt(
                                currentPlayingStream.epNum,
                                currentPlayingStream.streamUrl,
                                trackCustomAudio || resolveTrackAudioForEpisode(currentPlayingStream.epNum, activeAudio),
                                currentEpObj?.subtitleTracks?.[0]?.url
                              )
                      }
                    />
                  </div>
                )}

                {renderSeriesDetailsSections(false)}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-6 flex-1 p-4 sm:p-8">
            {renderSeriesDetailsSections(false)}
          </div>
        )}
        {renderDownloadQualityPickerModal()}
        {renderDirectDownloadQualityModal()}
        {isCaptureQuotaOpen && !isAdmin && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setIsCaptureQuotaOpen(false);
            }}
            className="fixed inset-0 z-[270] bg-black/85 flex items-center justify-center p-4"
            role="dialog"
            aria-label="Report Issue Capture"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#0e1018] border border-white/15 p-4 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white">Report Issue Capture</h4>
                <button
                  type="button"
                  onClick={() => setIsCaptureQuotaOpen(false)}
                  className="p-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#e50914] text-white border border-white/15 cursor-pointer"
                  aria-label="Close capture dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <CaptureQuotaPanel
                isOwnerAdmin={isStrictOwner}
                compact
                onStatusMessage={(msg) => showHudFeedback(msg)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
  return typeof document !== 'undefined'
    ? createPortal(
        <>
          {desktopJsx}
          {renderVerifyFlowOverlay()}
          <TrailerLightboxModal
            drama={drama}
            isOpen={isTrailerModalOpen}
            onClose={() => setIsTrailerModalOpen(false)}
            onStartWatching={
              heroStreamTarget
                ? () => {
                    handleOpenStream(
                      heroStreamTarget.ep.epNum,
                      heroStreamTarget.track,
                      heroStreamTarget.ep.episodeKey
                    );
                  }
                : undefined
            }
          />
        </>,
        document.body
      )
    : null;
};
