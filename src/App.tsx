import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { canStartAudioContext } from './services/audioGestureGate';
import { sanitizeTrailerUrl } from './services/trailerService';
import { DramaItem, DramaSeasonItem, EpisodeItem, ClipItem, MusicVideoItem, VipProfile, WatchlistEntry, WatchlistStatus, ReleaseNotification, SupportTicket, AudioType, DramaCategory, DramaStatus, WeekendSettings, HeroBannerSlide, TelegramBotSettings, MoodFilterType, SubtitleTrack, SubtitleTrackItem, AsiaFlixUseVideoItem, DownloadQualityLinks } from './types/drama';
import { INITIAL_DRAMAS, INITIAL_NOTIFICATIONS, INITIAL_TICKETS, INITIAL_HERO_BANNERS } from './data/initialCatalog';
import { SakuraCanvas, ParticleMode } from './components/SakuraCanvas';
import {
  FestivalThemeConfig,
  detectActiveFestival,
  applyFestivalThemeToDocument,
  isFestivalGreetingDismissed,
  dismissFestivalGreeting,
  isNewYear2027WindowActive,
  isNewYear2027CountdownActive,
  getNewYear2027CountdownMs,
  formatCountdownHms,
  isNewYear2027OwnerPreviewEnabled,
  hasNewYear2027SplashBeenShown,
  markNewYear2027SplashShown,
} from './services/festivalThemeService';
import {
  NewYear2027Splash,
  NewYear2027HomeAtmosphere,
  NewYear2027CelebrationCard,
  NewYear2027CountdownPill,
} from './components/NewYear2027Celebration';
import { MarqueeNotice } from './components/MarqueeNotice';
import { AudienceNotificationBanner } from './components/AudienceNotificationBanner';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Search, X, Play, Star, Clock, Film, Mic, ShieldCheck, Eye, Users, RefreshCw, CheckCircle2, Sparkles, Lock, Globe, Check, Download, Monitor, Smartphone } from 'lucide-react';
import { HeroBanner } from './components/HeroBanner';
import { SpotlightBar } from './components/SpotlightBar';
import { LiveIssueBoard } from './components/LiveIssueBoard';
import { WeekendMegaLineupSection } from './components/WeekendMegaLineupSection';
import { FilterBar } from './components/FilterBar';
import { DramaRow } from './components/DramaRow';
import { DramaCard } from './components/DramaCard';
import { SmartImage } from './components/SmartImage';
import { WatchlistDrawer } from './components/WatchlistDrawer';
import { NotificationDrawer } from './components/NotificationDrawer';
import { RequestDramaModal } from './components/RequestDramaModal';
import { SupportDeskModal } from './components/SupportDeskModal';
import { VIP_PROFILE_UPDATED_EVENT, loadVipProfile, saveVipProfile, clearVipProfile } from './components/UserProfileModal';
import { PolicySafetySection } from './components/PolicySafetySection';
import { Footer } from './components/Footer';
import { LiveToastNotification } from './components/LiveToastNotification';
import { AdBannerSlot } from './components/AdBannerSlot';
import { FloatingPopupAd } from './components/FloatingPopupAd';
import { AppNavigationDrawer } from './components/AppNavigationDrawer';
import {
  AppHomeFeed,
  AsiaFlixAnimeLogo,
  AnimeCyberSakuraBackdrop,
} from './components/AppHomeFeed';
import { AsiaFlixUseModal } from './components/AsiaFlixUseModal';
import { NovaBoyAvatar } from './components/AsiaFlixAiChatModal';

const LazyDramaDetailModal = React.lazy(() => import('./components/DramaDetailModal').then((m) => ({ default: m.DramaDetailModal })));
const LazyArcadeHubModal = React.lazy(() => import('./components/ArcadeHubModal').then((m) => ({ default: m.ArcadeHubModal })));
const LazyAdminStudioModal = React.lazy(() => import('./components/AdminStudioModal').then((m) => ({ default: m.AdminStudioModal })));
const LazyClipsFeedModal = React.lazy(() => import('./components/ClipsFeedModal').then((m) => ({ default: m.ClipsFeedModal })));
const LazyUserProfileModal = React.lazy(() => import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal })));
const LazyAsiaFlixMusicModal = React.lazy(() => import('./components/AsiaFlixMusicModal').then((m) => ({ default: m.AsiaFlixMusicModal })));
const LazyAsiaFlixAiChatModal = React.lazy(() => import('./components/AsiaFlixAiChatModal').then((m) => ({ default: m.AsiaFlixAiChatModal })));
import { AppRequiredGate } from './components/AppRequiredGate';
import { TelegramChannelGateModal } from './components/TelegramChannelGateModal';
import {
  DemoSessionState,
  clearDemoSession,
  detectClientDeviceType,
  detectIsIosDevice,
  isAnyProtectedNativeApp,
  loadDemoSession,
  saveTgVerifyToken,
  setNativeScreenProtection,
} from './utils/deviceIdentity';
import { APP_LANGUAGES, useAppTranslation } from './services/i18nEngine';
import { isUnder18User } from './services/ageRatingHelper';
import {
  AppLaunchSplash,
  TRANSPARENT_PIXEL_DATA_URI,
  getTransparentLogoUrl,
  getTransparentOfficialLogoDataUrl,
  useTransparentLogo,
} from './components/AnimatedChannelLogo';
import {
  sendNativeBrowserNotification,
  registerServiceWorker,
  requestBrowserNotificationPermission,
  syncShownIdsToServiceWorker,
  LATEST_APP_VERSION,
  CURRENT_BUILD_HASH,
  APP_VERSION_STORAGE_KEY,
  APP_BUILD_HASH_STORAGE_KEY,
  computeClientBundleHash,
  fetchLiveDeploymentMeta,
  subscribeServiceWorkerUpdate,
  activateWaitingServiceWorkerAndClearUiCache,
  sendVegaStyleTelegramReleasePost,
  isAutoBroadcastTelegramEnabled,
  markStreamAnnounced,
  OFFICIAL_TELEGRAM_CHANNEL_HANDLE,
  DEFAULT_STREAM_RELEASE_ID,
  DEFAULT_CHAT_SUPPORT_ID,
  getResolvedStreamReleaseDestination,
  setupTelegramWebhook,
} from './services/notificationService';
import { getTrackEpisodeCounts, formatPermanentTimestamp } from './services/scheduleHelper';
import {
  createDramaSlug,
  getDramaWatchPath,
  isMovieContent,
  parseDeepLinkFromLocation,
  safeHistoryPushState,
  safeHistoryReplaceState,
} from './services/urlHelper';
import {
  getVipStats,
  VipStats,
  VIP_STATS_UPDATED_EVENT,
  getAdminSubtitleOverrides,
  getWatchTimestamps,
  TIMESTAMPS_UPDATED_EVENT,
  parseSheetSubtitleCell,
  parseSheetAudioCell,
  parseSheetClipsCell,
  parseSheetMusicVideosCell,
  resolveSubtitleLangMeta,
  isExternalAudioFileUrl,
  applyAppThemeToDom,
  encodeTelegramVaultCode,
  extractEpisodeNumberFromMediaText,
  maskFilenameToVaultCode,
  getFollowedSeriesMap,
  mergeFollowedSeriesMaps,
  mergeWatchTimestamps,
  FOLLOWED_SERIES_UPDATED_EVENT,
  FollowedSeriesLocalEntry,
  getGamificationState,
  recordWatchActivityGamification,
  setActiveVisualTheme,
  applyVisualThemeToDocument,
  GAMIFICATION_UPDATED_EVENT,
  UnlockableThemeId,
} from './services/vipPlayerHelper';
import { 
  fetchDramasFromSupabase, 
  fetchNotificationsFromSupabase, 
  createNotificationInSupabase,
  fetchSheetSnapshotFromSupabase,
  saveSheetSnapshotToSupabase,
  cleanupOldSpamNotificationsFromSupabase,
  deleteNotificationFromSupabase,
  clearAllNotificationsFromSupabase,
  syncUserAccountWithSupabase,
  saveUserWatchlistToSupabase,
  getActiveSupabaseUser,
  AdConfig,
  getLocalAdConfig,
  fetchAdConfigFromSupabase,
  saveAdConfigToSupabase,
  normalizeApkUrl,
  parseAsiaFlixUseApkUrl,
  parseAsiaFlixUseCell,
  parseHeroBanner2Cell,
  parseGroupPostCell,
  loadCachedCatalog,
  saveCachedCatalog,
  withTimeout,
  recordAppInstallEvent,
  INSTALL_EVENT_RECORDED_KEY,
  INSTALL_CLOUD_SYNCED_KEY,
  signOutFromSupabase,
  syncAppUserProfileToSupabase,
  logUserInAppActivity,
  DEFAULT_PRIMARY_SHEET_URL,
  sanitizeHttpUrl,
  loadUserOttSyncFromSupabase,
  CoAdminAccount,
  resolveAdminAccessByEmail,
  claimOrCheckUserDeviceSlot,
  releaseUserDeviceSlot,
  DeviceSlotInfo,
  fetchDeviceQuotaRecord,
  syncDeviceCaptureQuotaToCloud,
  checkAndRecordDailyDeviceSignup,
  recordRealAppVisit,
  markCurrentDeviceAsOwnerExcluded,
  syncInstalledDeviceUserIdentity,
  checkIfCurrentDeviceOrUserSuspended,
  logPolicyViolationEvent,
  getOrCreateDeviceInstallId,
} from './services/supabaseService';
import {
  supabase,
  ADMIN_EMAILS,
  isOwnerAdminEmail,
  hydrateAuthStorageFromIdb,
} from './lib/supabase';
import {
  isAppInstallEnabled,
  useAppInstallEnabled,
  useAppLockState,
  verifyAppLockPin,
  setAppLockUnlockedInSession,
} from './services/videoEditsService';
import {
  hydratePosterMirrorCache,
  resolvePermanentImageUrl,
  POSTER_MIRROR_UPDATED_EVENT,
} from './services/imageVaultService';

export const OFFICIAL_SITE_URL = 'https://asiaflixprime.pages.dev';
const DEFAULT_DOC_TITLE = 'AsiaFlix Prime — K-Dramas, C-Dramas, Anime & Movies';
const SHEET_CSV_URL = "/api/catalog-sheet";

const ADMIN_PERSIST_STORAGE_KEY = 'asiaflix_admin_persist_v1';
const ADMIN_SESSION_IDB_NAME = 'asiaflix_admin_session_idb_v1';
const ADMIN_SESSION_IDB_STORE = 'sessions';
const ADMIN_SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

const sanitizeStreamOrVaultUrl = (rawUrl: unknown): string => {
  if (typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if (/^afp_vault:\/\/[A-Za-z0-9._-]+$/i.test(trimmed)) return trimmed;
  }
  return sanitizeHttpUrl(rawUrl);
};

interface PersistedAdminSessionRecord {
  authenticated: boolean;
  role: 'owner' | 'co_admin';
  coAdmin: CoAdminAccount | null;
  viewMode: 'admin' | 'user';
  expiresAt: number;
}

function openAdminPersistIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(ADMIN_SESSION_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ADMIN_SESSION_IDB_STORE)) {
          db.createObjectStore(ADMIN_SESSION_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

function savePersistedAdminSession(
  role: 'owner' | 'co_admin',
  coAdmin: CoAdminAccount | null,
  viewMode: 'admin' | 'user'
): void {
  const payload: PersistedAdminSessionRecord = {
    authenticated: true,
    role,
    coAdmin: role === 'co_admin' ? (coAdmin || null) : null,
    viewMode,
    expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
  };
  try {
    localStorage.setItem(ADMIN_PERSIST_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
  void openAdminPersistIdb()
    .then(
      (db) =>
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(ADMIN_SESSION_IDB_STORE, 'readwrite');
            tx.objectStore(ADMIN_SESSION_IDB_STORE).put(payload, ADMIN_PERSIST_STORAGE_KEY);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => {
              db.close();
              resolve();
            };
          } catch {
            db.close();
            resolve();
          }
        })
    )
    .catch(() => undefined);
}

function clearPersistedAdminSession(): void {
  try {
    localStorage.removeItem(ADMIN_PERSIST_STORAGE_KEY);
  } catch {}
  void openAdminPersistIdb()
    .then(
      (db) =>
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(ADMIN_SESSION_IDB_STORE, 'readwrite');
            tx.objectStore(ADMIN_SESSION_IDB_STORE).delete(ADMIN_PERSIST_STORAGE_KEY);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => {
              db.close();
              resolve();
            };
          } catch {
            db.close();
            resolve();
          }
        })
    )
    .catch(() => undefined);
}

async function readPersistedAdminSessionFromIdb(): Promise<PersistedAdminSessionRecord | null> {
  try {
    const db = await openAdminPersistIdb();
    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(ADMIN_SESSION_IDB_STORE, 'readonly');
        const req = tx.objectStore(ADMIN_SESSION_IDB_STORE).get(ADMIN_PERSIST_STORAGE_KEY);
        req.onsuccess = () => {
          const val = req.result as Partial<PersistedAdminSessionRecord> | undefined;
          db.close();
          if (val?.authenticated && typeof val.expiresAt === 'number' && val.expiresAt > Date.now()) {
            resolve({
              authenticated: true,
              role: val.role === 'co_admin' ? 'co_admin' : 'owner',
              coAdmin: val.role === 'co_admin' ? (val.coAdmin || null) : null,
              viewMode: val.viewMode === 'user' ? 'user' : 'admin',
              expiresAt: val.expiresAt,
            });
          } else {
            resolve(null);
          }
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

const isHollyBollyTitle = (d: DramaItem): boolean => {
  const cat = (d.category || '').toLowerCase();
  const sub = (d.subCategory || '').toLowerCase();
  const country = (d.country || '').toLowerCase();
  const title = (d.title || '').toLowerCase();
  return (
    cat === 'holly/bolly' ||
    cat.includes('holly') ||
    cat.includes('bolly') ||
    sub.includes('holly') ||
    sub.includes('bolly') ||
    sub.includes('indian') ||
    country.includes('india') ||
    country.includes('usa') ||
    country.includes('uk') ||
    title.includes('ramayana') ||
    title.includes('hanuman') ||
    title.includes('dhamaal')
  );
};

const isAsianMovieTitle = (d: DramaItem): boolean => {
  if (isHollyBollyTitle(d)) return false;
  const cat = (d.category || '').toLowerCase();
  const sub = (d.subCategory || '').toLowerCase();
  return (
    d.category === 'Asian Movies' ||
    cat === 'movies' ||
    sub.includes('asian movie') ||
    sub.includes('movie') ||
    Boolean(d.isMovie)
  );
};

const normalizeSearchText = (input?: string | null): string =>
  String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`"]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const extractValidYears = (text?: string | number | null): string[] => {
  if (text === undefined || text === null) return [];
  const matches = String(text).match(/\b(19[5-9]\d|20[0-3]\d)\b/g);
  return matches ? matches : [];
};

const getDramaAllYears = (d: DramaItem): Set<string> => {
  const years = new Set<string>();
  const primary = Number(d.releaseYear);
  if (Number.isFinite(primary) && primary >= 1950 && primary <= 2030) {
    years.add(String(primary));
  }
  extractValidYears(d.title).forEach((y) => years.add(y));
  extractValidYears(d.originalTitle).forEach((y) => years.add(y));
  extractValidYears(d.details).forEach((y) => years.add(y));
  extractValidYears(d.statusText).forEach((y) => years.add(y));
  (d.seasons || []).forEach((s) => {
    const sy = Number(s?.releaseYear);
    if (Number.isFinite(sy) && sy >= 1950 && sy <= 2030) {
      years.add(String(sy));
    }
  });
  return years;
};

const editDistance = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
};

const matchesFuzzyToken = (tok: string, words: string[]): boolean => {
  if (tok.length < 3) return false;
  const maxDist = tok.length <= 5 ? 1 : 2;
  for (const w of words) {
    if (!w) continue;
    if (w.length >= 2 && Math.abs(w.length - tok.length) <= maxDist && editDistance(tok, w) <= maxDist) {
      return true;
    }
    if (w.length > tok.length) {
      const prefix = w.slice(0, tok.length);
      if (editDistance(tok, prefix) <= maxDist) {
        return true;
      }
    }
  }
  return false;
};

const scoreDramaSearch = (d: DramaItem, rawQuery: string): number => {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;
  const qCompact = qNorm.replace(/\s+/g, '');
  const tokens = qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return 1;

  const titleNorm = normalizeSearchText(d.title);
  const titleCompact = titleNorm.replace(/\s+/g, '');
  const origNorm = normalizeSearchText(d.originalTitle);
  const origCompact = origNorm.replace(/\s+/g, '');

  if (titleNorm === qNorm || (origNorm && origNorm === qNorm)) return 1000;
  if (titleCompact === qCompact || (origCompact && origCompact === qCompact)) return 960;
  if (titleNorm.startsWith(qNorm) || (origNorm && origNorm.startsWith(qNorm))) return 880;
  if (titleNorm.includes(qNorm) || (origNorm && origNorm.includes(qNorm))) return 800;

  const yearsStr = Array.from(getDramaAllYears(d)).join(' ');
  const castNorm = normalizeSearchText([...(d.leadCast || []), ...(d.cast || [])].join(' '));
  const tagsNorm = normalizeSearchText([...(d.hashtags || []), ...(d.tags || [])].join(' '));
  const metaNorm = normalizeSearchText(
    [d.category, d.country, d.subCategory, d.director, d.details, d.statusText, yearsStr].filter(Boolean).join(' ')
  );
  const synopsisNorm = normalizeSearchText(d.synopsis);
  const fullHay = `${titleNorm} ${origNorm} ${castNorm} ${tagsNorm} ${metaNorm} ${synopsisNorm}`;
  const fullCompact = fullHay.replace(/\s+/g, '');

  if (qCompact.length >= 3 && fullCompact.includes(qCompact)) {
    return titleCompact.includes(qCompact) ? 740 : 560;
  }

  const titleWords = `${titleNorm} ${origNorm}`.split(' ').filter(Boolean);
  const castWords = castNorm.split(' ').filter(Boolean);

  let score = 0;
  for (const tok of tokens) {
    if (titleNorm.includes(tok) || origNorm.includes(tok)) {
      score += 120;
    } else if (castNorm.includes(tok)) {
      score += 90;
    } else if (tagsNorm.includes(tok)) {
      score += 75;
    } else if (metaNorm.includes(tok)) {
      score += 65;
    } else if (synopsisNorm.includes(tok)) {
      score += 40;
    } else if (matchesFuzzyToken(tok, titleWords)) {
      score += 60;
    } else if (matchesFuzzyToken(tok, castWords)) {
      score += 40;
    } else if (tok.length >= 4 && fullHay.includes(tok.slice(0, tok.length - 1))) {
      score += 20;
    } else {
      return 0;
    }
  }
  return score;
};

const isInsideAdminPhonePreviewFrame = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('adminPhonePreview') === '1';
  } catch {
    return false;
  }
};

export interface SocialLinksConfig {
  instagram?: string;
  facebook?: string;
  youtube?: string;
}

const detectPhoneOrPortrait = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (isInsideAdminPhonePreviewFrame()) return true;
  const isPortrait =
    window.innerHeight > window.innerWidth ||
    (window.screen && window.screen.height > window.screen.width);
  const isTouch =
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window ||
    window.matchMedia('(pointer: coarse)').matches;
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isNarrow = window.outerWidth <= 1024 || window.innerWidth <= 1024;
  return isPortrait || isTouch || isMobileUA || isNarrow;
};

const PENDING_DEEPLINK_STORAGE_KEY = 'asiaflix_pending_deeplink';

interface StoredPendingDeepLink {
  seriesSlug: string;
  episode: number | null;
  isFullMovie?: boolean;
  track?: AudioType | null;
  t?: number | null;
  savedAt: number;
}

const savePendingDeepLinkToStorage = (entry: Omit<StoredPendingDeepLink, 'savedAt'>) => {
  if (typeof window === 'undefined' || !entry.seriesSlug) return;
  try {
    localStorage.setItem(
      PENDING_DEEPLINK_STORAGE_KEY,
      JSON.stringify({ ...entry, savedAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors
  }
};

const readPendingDeepLinkFromStorage = (): StoredPendingDeepLink | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_DEEPLINK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPendingDeepLink>;
    if (!parsed?.seriesSlug) return null;
    // Expire stale queued links older than 24 hours
    if (parsed.savedAt && Date.now() - Number(parsed.savedAt) > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(PENDING_DEEPLINK_STORAGE_KEY);
      return null;
    }
    return {
      seriesSlug: String(parsed.seriesSlug).toLowerCase().trim(),
      episode: typeof parsed.episode === 'number' && parsed.episode > 0 ? parsed.episode : null,
      isFullMovie: Boolean(parsed.isFullMovie),
      track: parsed.track ?? null,
      t: typeof parsed.t === 'number' && parsed.t > 0 ? parsed.t : null,
      savedAt: Number(parsed.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
};

const clearPendingDeepLinkFromStorage = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_DEEPLINK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

const INSTALL_INTENT_SESSION_KEY = 'asiaflix_intent_install';

const safeStorageGet = (key: string): string | null => {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeStorageSet = (key: string, value: string): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore restricted WebView storage errors
  }
};

const safeStorageRemove = (key: string): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore restricted WebView storage errors
  }
};

const safeSessionGet = (key: string): string | null => {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeSessionSet = (key: string, value: string): void => {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // ignore restricted WebView sessionStorage errors
  }
};

const safeSessionRemove = (key: string): void => {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore restricted WebView sessionStorage errors
  }
};

export const isInstallRouteActive = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const q = new URLSearchParams(window.location.search);
    const installParam = (q.get('install') || '').trim().toLowerCase();
    const h = window.location.hash.trim().toLowerCase();
    return (
      p === '/install' ||
      installParam === '1' ||
      installParam === 'app' ||
      installParam === 'true' ||
      h === '#install' ||
      h === '#install-app'
    );
  } catch {
    return false;
  }
};

if (typeof window !== 'undefined' && isInstallRouteActive()) {
  safeSessionSet(INSTALL_INTENT_SESSION_KEY, '1');
}

const checkIsInstallRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (isInstallRouteActive()) return true;
  const p = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (p === '/') {
    safeSessionRemove(INSTALL_INTENT_SESSION_KEY);
    return false;
  }
  return safeSessionGet(INSTALL_INTENT_SESSION_KEY) === '1';
};

const buildAndroidInstalledAppIntentUrl = (
  slug?: string | null,
  ep?: number | null,
  isMovie = false
): string => {
  if (typeof window === 'undefined') return '/';
  const host = window.location.host;
  const scheme = window.location.protocol.replace(':', '') || 'https';
  const cleanSlug = (slug || '').trim();
  let targetPath = '/?source=pwa';
  if (cleanSlug) {
    if (isMovie) {
      targetPath = `/watch/${encodeURIComponent(cleanSlug)}/full-movie`;
    } else if (ep && ep > 0) {
      targetPath = `/watch/${encodeURIComponent(cleanSlug)}/ep-${encodeURIComponent(String(ep))}`;
    } else {
      targetPath = `/watch/${encodeURIComponent(cleanSlug)}`;
    }
  }
  const fallbackUrl = `${window.location.origin}${targetPath}`;
  return `intent://${host}${targetPath}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;launchFlags=0x10000000;S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
};

const detectInstalledAppMode = (
  overrideAdCfg?: Pick<AdConfig, 'allowIosWebApp' | 'allowDesktopApp' | 'allowIosSafariFallback'>
): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    // 1. Real Protected Native App wrapper (Android APK / Windows .EXE / macOS .DMG / iOS Native) -> ALWAYS allowed
    if (isAnyProtectedNativeApp()) {
      return true;
    }

    // 2. iOS Safari fallback (when Owner enables allowIosSafariFallback; default true)
    const cfg = overrideAdCfg || getLocalAdConfig();
    const allowIosFallback =
      cfg.allowIosSafariFallback !== undefined
        ? Boolean(cfg.allowIosSafariFallback)
        : cfg.allowIosWebApp !== false;
    if (detectIsIosDevice()) {
      return allowIosFallback;
    }

    // 3. Android / Windows / macOS regular browsers AND ALL standalone/PWA shortcuts -> LOCKED to native app download gate
    return false;
  } catch {
    return false;
  }
};

const detectIsOldAndroidPwaUpgrade = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const hasNativeApk = Boolean((window as unknown as { AsiaFlixNative?: unknown }).AsiaFlixNative);
    if (hasNativeApk) return false;
    const ua = navigator.userAgent || '';
    if (!/Android/i.test(ua)) return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        window.matchMedia?.('(display-mode: fullscreen)').matches ||
        document.referrer.startsWith('android-app://')
    );
  } catch {
    return false;
  }
};

function AppContent() {
  useEffect(() => {
    applyAppThemeToDom('dark');
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      !/localhost|127\.0\.0\.1/i.test(window.location.hostname) &&
      !safeSessionGet('asiaflix_tg_webhook_bound_v1')
    ) {
      safeSessionSet('asiaflix_tg_webhook_bound_v1', '1');
      void setupTelegramWebhook();
    }
  }, []);

  // --- GOOGLE SHEETS DYNAMIC URL STATE (permanently locked to server-vault proxy) ---
  const [googleSheetUrl, setGoogleSheetUrl] = useState<string>(() => {
    const stored = safeStorageGet('asiaflix_google_sheet_url_v4') || '';
    if (stored && /docs\.google\.com/i.test(stored)) {
      safeStorageSet('asiaflix_google_sheet_url_v4', SHEET_CSV_URL);
    }
    return SHEET_CSV_URL;
  });

  // --- CUSTOM BRAND LOGO URL (FROM SHEET OR SETTINGS) ---
  const [customLogoUrl, setCustomLogoUrl] = useState<string>(() => {
    return safeStorageGet('asiaflix_custom_logo_url') || '';
  });
  const transparentAppLogo = useTransparentLogo(customLogoUrl);
  const isInsideAdminPhonePreview = useMemo(() => isInsideAdminPhonePreviewFrame(), []);
  const [showAppSplash, setShowAppSplash] = useState<boolean>(() => {
    if (isInsideAdminPhonePreviewFrame()) return false;
    try {
      const isNativeApk = Boolean(
        (window as any).AsiaFlixNative ||
          (window as any).__ASIAFLIX_NATIVE_APK__ ||
          /AsiaFlixNativeAPK/i.test(navigator.userAgent || '')
      );
      if (isNativeApk) return false;
    } catch {}
    return true;
  });
  const [adminPhonePreview, setAdminPhonePreview] = useState<boolean>(false);
  const [adminPhoneSize, setAdminPhoneSize] = useState<'android' | 'iphone' | 'large'>('iphone');
  const [profileInitialSubView, setProfileInitialSubView] = useState<'main' | 'downloads'>('main');
  const [socialLinks, setSocialLinks] = useState<SocialLinksConfig>(() => {
    try {
      const saved = safeStorageGet('asiaflix_social_links_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as SocialLinksConfig;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore invalid stored JSON
    }
    return {};
  });
  const { lang: appLang, setLang: setAppLang, t: tApp } = useAppTranslation();
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const lastCatalogSignatureRef = useRef<string>('');
  const lastAdConfigJsonRef = useRef<string>('');
  const lastHeroBannersSigRef = useRef<string>('');
  const lastNotifsSignatureRef = useRef<string>('');

  useEffect(() => {
    if (customLogoUrl) {
      safeStorageSet('asiaflix_custom_logo_url', customLogoUrl);
    }
    void getTransparentOfficialLogoDataUrl(customLogoUrl || '/logo-watermark.png');
  }, [customLogoUrl]);

  // --- TELEGRAM BOT BROADCAST CONFIG STATE (Single Bot -> Public Releases @aisaflixprime & Support -1004303101631) ---
  const [telegramBotSettings, setTelegramBotSettings] = useState<TelegramBotSettings>(() => {
    const saved = safeStorageGet('asiaflix_telegram_bot_settings_v1');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          botUsername: 'asiaflix_request_bot',
          botToken: '',
          streamBotToken: '',
          supportBotToken: '',
          ...parsed,
          channelId:
            parsed?.channelId &&
            parsed.channelId !== '9127939787' &&
            parsed.channelId !== '-1005623977250'
              ? parsed.channelId
              : DEFAULT_STREAM_RELEASE_ID,
          streamReleaseChatId:
            parsed?.streamReleaseChatId &&
            parsed.streamReleaseChatId !== '9127939787' &&
            parsed.streamReleaseChatId !== '-1005623977250'
              ? parsed.streamReleaseChatId
              : DEFAULT_STREAM_RELEASE_ID,
          adminSupportChatId:
            parsed?.adminSupportChatId &&
            parsed.adminSupportChatId !== '7817480736' &&
            parsed.adminSupportChatId !== '9127939787' &&
            parsed.adminSupportChatId !== '@aisaflixprime'
              ? parsed.adminSupportChatId
              : DEFAULT_CHAT_SUPPORT_ID,
          isEnabled: false,
        };
      } catch (e) {
        console.error(e);
      }
    }
    return {
      botUsername: 'asiaflix_request_bot',
      botToken: '',
      streamBotToken: '',
      supportBotToken: '',
      channelId: DEFAULT_STREAM_RELEASE_ID,
      streamReleaseChatId: DEFAULT_STREAM_RELEASE_ID,
      adminSupportChatId: DEFAULT_CHAT_SUPPORT_ID,
      isEnabled: false,
    };
  });

  // --- CATALOG VIEW LAYOUT MODE ('grid' | 'cinema' for laptop-style feed on phone) ---
  const [catalogLayoutMode, setCatalogLayoutMode] = useState<'grid' | 'cinema'>(() => {
    return (safeStorageGet('asiaflix_catalog_layout_mode_v1') as 'grid' | 'cinema') || 'grid';
  });

  const applyAdminSubtitleOverrides = (list: DramaItem[]): DramaItem[] => {
    const overridesMap = getAdminSubtitleOverrides();
    if (!overridesMap || Object.keys(overridesMap).length === 0) return list;
    return list.map((d) => {
      const entries = overridesMap[d.id];
      if (!entries || entries.length === 0) return d;
      const dramaSubMap: Record<string, SubtitleTrackItem> = { ...(d.subtitles || {}) };
      entries
        .filter((e) => e.epNum === 'all')
        .forEach((e) => {
          dramaSubMap[e.code] = { code: e.code, label: e.label, langTag: e.langTag, url: e.url };
        });
      const updatedEpisodes = d.episodes.map((ep) => {
        const epNum =
          typeof ep.episodeNumber === 'number'
            ? ep.episodeNumber
            : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '1', 10);
        const epSubMap: Record<string, SubtitleTrackItem> = { ...(ep.subtitles || {}) };
        entries
          .filter((e) => e.epNum === epNum)
          .forEach((e) => {
            epSubMap[e.code] = { code: e.code, label: e.label, langTag: e.langTag, url: e.url };
          });
        return Object.keys(epSubMap).length > 0
          ? { ...ep, subtitles: epSubMap, subtitleLink: Object.values(epSubMap)[0]?.url || ep.subtitleLink }
          : ep;
      });
      return {
        ...d,
        subtitles: Object.keys(dramaSubMap).length > 0 ? dramaSubMap : d.subtitles,
        subtitleLink: Object.values(dramaSubMap)[0]?.url || d.subtitleLink,
        episodes: updatedEpisodes,
      };
    });
  };

  // --- DRAMA CATALOG STATE WITH INSTANT CACHE + CURATION RECOVERY (<100ms FIRST PAINT) ---
  const [dramas, setDramas] = useState<DramaItem[]>(() => {
    // 1. Load custom-added dramas
    const savedCustom = safeStorageGet('asiaflix_custom_dramas');
    let customList: DramaItem[] = [];
    if (savedCustom) {
      try {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          customList = parsed.filter((p) => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-'));
        }
      } catch (e) {
        console.error('Error loading custom dramas:', e);
      }
    }

    const cleanDeadHfEpisodes = (p: DramaItem): DramaItem => ({
      ...p,
      episodes: Array.isArray(p.episodes)
        ? p.episodes.map((ep: EpisodeItem) => {
            const isDeadHf = (u?: string) =>
              Boolean(u && u.toLowerCase().includes('huggingface.co/datasets/asiaflixprime/') && isExternalAudioFileUrl(u));
            if (!isDeadHf(ep.hindiCustomAudioLink) && !isDeadHf(ep.fanDubCustomAudioLink) && !isDeadHf(ep.origCustomAudioLink)) {
              return ep;
            }
            return {
              ...ep,
              hindiCustomAudioLink: isDeadHf(ep.hindiCustomAudioLink) ? undefined : ep.hindiCustomAudioLink,
              fanDubCustomAudioLink: isDeadHf(ep.fanDubCustomAudioLink) ? undefined : ep.fanDubCustomAudioLink,
              origCustomAudioLink: isDeadHf(ep.origCustomAudioLink) ? undefined : ep.origCustomAudioLink,
            };
          })
        : p.episodes,
    });

    // 2. Load from instant catalog cache first, then fallback to v4 curated cache
    const cachedCatalog = loadCachedCatalog();
    if (cachedCatalog && cachedCatalog.length > 0) {
      const nonCustomCached = cachedCatalog
        .filter((p: DramaItem) => !customList.some((c) => c.id === p.id))
        .map(cleanDeadHfEpisodes);
      return applyAdminSubtitleOverrides([...customList, ...nonCustomCached]);
    }

    const savedCurated = safeStorageGet('asiaflix_curated_dramas_v4');
    if (savedCurated) {
      try {
        const parsed = JSON.parse(savedCurated) as DramaItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const nonCustomCurated = parsed
            .filter((p: DramaItem) => !customList.some((c) => c.id === p.id))
            .map(cleanDeadHfEpisodes);
          return applyAdminSubtitleOverrides([...customList, ...nonCustomCurated]);
        }
      } catch (e) {
        console.error('Error loading curated dramas:', e);
      }
    }

    // 3. Synchronous fallback to INITIAL_DRAMAS so cards paint immediately with zero blank screen
    const fallbackInitial = INITIAL_DRAMAS.filter((p) => !customList.some((c) => c.id === p.id));
    return applyAdminSubtitleOverrides([...customList, ...fallbackInitial]);
  });

  // --- WEEKEND MEGA LINEUP SETTINGS ---
  const [weekendSettings, setWeekendSettings] = useState<WeekendSettings>(() => {
    const saved = safeStorageGet('asiaflix_weekend_settings_v2');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Error parsing weekend settings:', e);
      }
    }
    return {
      isActive: true,
      title: 'Weekend Mega Lineup is Active!',
      announcement: 'Weekend Mega Lineup is Active! New Hindi Dubbed Episodes Dropping Sat & Sun 7:00 PM IST • Zero Ads.',
      timing: 'Sat & Sun 7:00 PM IST Mega Drops',
      noticeText: '🌸 Weekend Mega Lineup is Active! New Hindi Dubbed Drops Sat & Sun 7:00 PM IST • Zero Ads. 100% Free VIP Network 🌸',
    };
  });

  // --- READ NOTIFICATION IDS STATE (PERSISTED LOCALLY & IN SUPABASE CLOUD) ---
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    const saved = safeStorageGet('asiaflix_read_notif_ids_v1');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((id) => typeof id === 'string');
      } catch {}
    }
    return [];
  });
  const readNotifIdsRef = useRef<string[]>(readNotifIds);
  useEffect(() => {
    readNotifIdsRef.current = readNotifIds;
  }, [readNotifIds]);

  const applyReadStateToNotifs = (
    list: ReleaseNotification[],
    ids: string[] = readNotifIdsRef.current
  ): ReleaseNotification[] => {
    const readSet = new Set(ids);
    return list.map((n) => ({
      ...n,
      isRead: Boolean(n.isRead || readSet.has(n.id)),
    }));
  };

  // --- NOTIFICATIONS STATE (Prune to last 14 days, max 25 items; auto-mark >48h as read) ---
  const [notifications, setNotifications] = useState<ReleaseNotification[]>(() => {
    const saved = safeStorageGet('asiaflix_notifications');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const readSet = new Set(readNotifIdsRef.current);
          const nowInit = Date.now();
          const keepCutoffMs = nowInit - 14 * 24 * 3600 * 1000;
          const autoReadCutoffMs = nowInit - 48 * 3600 * 1000;
          return parsed
            .filter((n: ReleaseNotification) => n && (!n.createdAtMs || n.createdAtMs >= keepCutoffMs))
            .slice(0, 25)
            .map((n: ReleaseNotification) => ({
              ...n,
              isRead: Boolean(n.isRead || readSet.has(n.id) || (n.createdAtMs && n.createdAtMs < autoReadCutoffMs)),
            }));
        }
      } catch (e) {
        console.error('Error parsing notifications:', e);
      }
    }
    return [];
  });

  // --- FLOATING LIVE PUSH NOTIFICATION TOAST QUEUE & PER-DEVICE ALERT TRACKING ---
  const [toastQueue, setToastQueue] = useState<ReleaseNotification[]>([]);
  const activeToastNotif = toastQueue[0] || null;
  const handleDismissToast = React.useCallback(() => {
    setToastQueue((prev) => prev.slice(1));
  }, []);

  const deviceAlertedIdsRef = useRef<Set<string>>((() => {
    try {
      const saved = localStorage.getItem('asiaflix_device_alerted_ids_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set(parsed.filter((x) => typeof x === 'string'));
      }
    } catch {}
    return new Set<string>();
  })());

  const dramasRef = useRef<DramaItem[]>(dramas);
  useEffect(() => {
    dramasRef.current = dramas;
  }, [dramas]);

  const enqueueDeviceAlerts = React.useCallback((candidateNotifs: ReleaseNotification[]) => {
    if (!candidateNotifs || candidateNotifs.length === 0) return;

    const nowMs = Date.now();
    const cutoffMs = nowMs - 24 * 60 * 60 * 1000;
    const readSet = new Set(readNotifIdsRef.current);

    // Immediately record all older (>24h) notification IDs so they never pop up as alerts
    let staleAdded = false;
    candidateNotifs.forEach((n) => {
      const isStale = Boolean(n?.createdAtMs && n.createdAtMs < cutoffMs);
      if (n?.id && isStale && !deviceAlertedIdsRef.current.has(n.id)) {
        deviceAlertedIdsRef.current.add(n.id);
        staleAdded = true;
      }
    });
    if (staleAdded) {
      const pruned = Array.from(deviceAlertedIdsRef.current).slice(-400);
      deviceAlertedIdsRef.current = new Set(pruned);
      try {
        localStorage.setItem('asiaflix_device_alerted_ids_v2', JSON.stringify(pruned));
      } catch {}
    }

    const priorityScore = (n: ReleaseNotification) => {
      if (n.type === 'new_episode' || n.type === 'new_drama') return 0;
      if (n.type === 'fix') return 1;
      if (n.type === 'issue') return 2;
      return 3;
    };

    const unalerted = candidateNotifs
      .filter((n) => {
        if (!n || !n.id) return false;
        if (n.isRead || readSet.has(n.id)) return false;
        if (deviceAlertedIdsRef.current.has(n.id)) return false;
        if (!n.createdAtMs || nowMs - n.createdAtMs > 24 * 3600 * 1000) return false;
        return true;
      })
      .sort((a, b) => {
        const pDiff = priorityScore(a) - priorityScore(b);
        if (pDiff !== 0) return pDiff;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      })
      .slice(0, 3);

    if (unalerted.length === 0) return;

    unalerted.forEach((n) => deviceAlertedIdsRef.current.add(n.id));
    const persistedArr = Array.from(deviceAlertedIdsRef.current).slice(-400);
    deviceAlertedIdsRef.current = new Set(persistedArr);
    try {
      localStorage.setItem('asiaflix_device_alerted_ids_v2', JSON.stringify(persistedArr));
    } catch {}

    const enrichedAlerts = unalerted.map((n) => {
      const matchedDrama = n.posterUrl
        ? null
        : dramasRef.current.find(
            (d) =>
              (n.dramaId && d.id === n.dramaId) ||
              d.title.toLowerCase() === n.title.toLowerCase() ||
              n.title.toLowerCase().includes(d.title.toLowerCase())
          );
      const posterUrl = n.posterUrl || matchedDrama?.poster;

      try {
        const nativeBridge = typeof window !== 'undefined' ? (window as any).AsiaFlixNative : undefined;
        let sentNative = false;
        if (typeof nativeBridge?.showNativeNotification === 'function') {
          sentNative = Boolean(
            nativeBridge.showNativeNotification(
              n.title,
              n.message,
              posterUrl || '',
              n.id,
              'https://asiaflixprime.pages.dev/'
            )
          );
        }
        if (
          !sentNative &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          sendNativeBrowserNotification(n.title, n.message, posterUrl, n.id);
        }
      } catch {
        // ignore restricted WebView Notification API
      }

      return posterUrl && !n.posterUrl ? { ...n, posterUrl } : n;
    });

    setToastQueue((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const toAdd = enrichedAlerts.filter((e) => !existingIds.has(e.id));
      return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
    });

    if (typeof window !== 'undefined' && Boolean((window as any).AsiaFlixNative) && 'serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.controller?.postMessage({ type: 'DISABLE_SW_NOTIFS' });
        navigator.serviceWorker.ready
          .then((reg) => reg.active?.postMessage({ type: 'DISABLE_SW_NOTIFS' }))
          .catch(() => {});
      } catch {}
    }

    syncShownIdsToServiceWorker([...persistedArr, ...readNotifIdsRef.current]);
  }, []);

  // --- WATCHLIST STATE (CLEAN & CLOUD-SYNCABLE) ---
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => {
    const saved = safeStorageGet('asiaflix_watchlist_v3');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error('Error parsing watchlist:', e);
      }
    }
    return [];
  });
  const watchlistRef = useRef<WatchlistEntry[]>(watchlist);
  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);

  // --- WATCHED EPISODES MAPPING (dramaId -> array of episodeNumber) ---
  const [watchedEpisodesMap, setWatchedEpisodesMap] = useState<Record<string, (number | string)[]>>(() => {
    const saved = safeStorageGet('asiaflix_watched_episodes_v3');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (e) {
        console.error('Error parsing watched episodes:', e);
      }
    }
    return {};
  });
  const watchedEpisodesRef = useRef<Record<string, (number | string)[]>>(watchedEpisodesMap);
  useEffect(() => {
    watchedEpisodesRef.current = watchedEpisodesMap;
  }, [watchedEpisodesMap]);

  // --- SUPABASE & CLOUD USER ACCOUNT STATE ---
  const [supabaseUser, setSupabaseUser] = useState<{ id: string; email: string } | null>(() => {
    const saved = safeStorageGet('asiaflix_logged_in_user_v1');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.email) return parsed;
      } catch {}
    }
    return null;
  });
  const supabaseUserRef = useRef<{ id: string; email: string } | null>(supabaseUser);
  useEffect(() => {
    supabaseUserRef.current = supabaseUser;
  }, [supabaseUser]);

  const markNotificationIdsAsRead = (idsToMark: string[], syncCloud = true) => {
    const validIds = idsToMark.filter(Boolean);
    if (validIds.length === 0) return;

    const nextSet = new Set([...readNotifIdsRef.current, ...validIds]);
    const nextIds = Array.from(nextSet);

    if (nextIds.length !== readNotifIdsRef.current.length) {
      readNotifIdsRef.current = nextIds;
      setReadNotifIds(nextIds);
      safeStorageSet('asiaflix_read_notif_ids_v1', JSON.stringify(nextIds));

      if (syncCloud && supabaseUserRef.current?.email) {
        saveUserWatchlistToSupabase(
          supabaseUserRef.current.email,
          watchlistRef.current,
          watchedEpisodesRef.current,
          nextIds
        );
      }
    }

    setNotifications((prev) =>
      prev.map((n) => (nextSet.has(n.id) ? { ...n, isRead: true } : n))
    );
  };

  const handleUserChange = (
    user: any | null,
    cloudWatchlist?: WatchlistEntry[],
    cloudWatchedEpisodesMap?: Record<string, (number | string)[]>,
    cloudReadNotifIds?: string[]
  ) => {
    setSupabaseUser(user);
    supabaseUserRef.current = user;
    if (user && user.email) {
      safeStorageSet('asiaflix_logged_in_user_v1', JSON.stringify(user));
      const nextWatchlist = cloudWatchlist && cloudWatchlist.length > 0 ? cloudWatchlist : watchlistRef.current;
      const nextWatched =
        cloudWatchedEpisodesMap && Object.keys(cloudWatchedEpisodesMap).length > 0
          ? cloudWatchedEpisodesMap
          : watchedEpisodesRef.current;

      if (cloudWatchlist && cloudWatchlist.length > 0) {
        setWatchlist(cloudWatchlist);
      }
      if (cloudWatchedEpisodesMap && Object.keys(cloudWatchedEpisodesMap).length > 0) {
        setWatchedEpisodesMap(cloudWatchedEpisodesMap);
      }

      const mergedReadIds = Array.from(new Set([...readNotifIdsRef.current, ...(cloudReadNotifIds || [])]));
      readNotifIdsRef.current = mergedReadIds;
      setReadNotifIds(mergedReadIds);
      safeStorageSet('asiaflix_read_notif_ids_v1', JSON.stringify(mergedReadIds));
      setNotifications((prev) => applyReadStateToNotifs(prev, mergedReadIds));

      if (mergedReadIds.length > (cloudReadNotifIds?.length || 0)) {
        saveUserWatchlistToSupabase(user.email, nextWatchlist, nextWatched, mergedReadIds);
      }
      try {
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
          requestBrowserNotificationPermission();
        }
      } catch {
        // ignore restricted WebView Notification API
      }
      syncShownIdsToServiceWorker(mergedReadIds);
      void hydrateOttCloudSync(user.email);
    } else {
      safeStorageRemove('asiaflix_logged_in_user_v1');
    }
  };

  // --- SUPPORT TICKETS ---
  const [tickets, setTickets] = useState<SupportTicket[]>(INITIAL_TICKETS);

  // --- MARQUEE NOTICE TEXT ---
  const [marqueeText, setMarqueeText] = useState('Weekend Mega Lineup is Active! New Hindi Dubbed Episodes Dropping Sat & Sun 7:00 PM IST • Zero Ads.');

  // --- FALLING PARTICLE AMBIENCE & UNLOCKABLE VISUAL THEME MODE ---
  const [particleMode, setParticleMode] = useState<ParticleMode>(() => {
    const gState = getGamificationState();
    if (gState?.activeTheme) {
      return gState.activeTheme as ParticleMode;
    }
    const saved = safeStorageGet('asiaflix_particle_mode');
    if (
      saved === 'snow' ||
      saved === 'sakura' ||
      saved === 'embers' ||
      saved === 'seoul_neon' ||
      saved === 'rainy_cafe' ||
      saved === 'retro_90s' ||
      saved === 'off'
    ) {
      return saved;
    }
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'off' : 'snow';
  });

  useEffect(() => {
    safeStorageSet('asiaflix_particle_mode', particleMode);
    applyVisualThemeToDocument(particleMode as UnlockableThemeId);
  }, [particleMode]);

  useEffect(() => {
    const onGamificationUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ activeTheme?: UnlockableThemeId }>).detail;
      const nextTheme = detail?.activeTheme || getGamificationState().activeTheme;
      if (nextTheme) {
        setParticleMode(nextTheme as ParticleMode);
      }
    };
    window.addEventListener(GAMIFICATION_UPDATED_EVENT, onGamificationUpdated);
    return () => window.removeEventListener(GAMIFICATION_UPDATED_EVENT, onGamificationUpdated);
  }, []);

  const handleCycleParticleMode = () => {
    const baseOrder: ParticleMode[] = ['snow', 'sakura', 'embers', 'seoul_neon', 'rainy_cafe', 'retro_90s', 'off'];
    const unlocked = new Set(getGamificationState().unlockedThemes);
    const availableOrder = baseOrder.filter((m) => m === 'off' || unlocked.has(m as UnlockableThemeId));
    const currentIdx = availableOrder.indexOf(particleMode);
    const nextMode = availableOrder[(currentIdx + 1) % Math.max(1, availableOrder.length)] || 'snow';
    setParticleMode(nextMode);
    setActiveVisualTheme(nextMode as UnlockableThemeId);
  };

  // --- FILTER STATES ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAudio, setSelectedAudio] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedMood, setSelectedMood] = useState<MoodFilterType>('all');

  // --- VIP BINGE STATS & PWA INSTALL / DUAL-MODE STATE ---
  const [vipStats, setVipStats] = useState<VipStats>(() => getVipStats());
  const deferredInstallPromptRef = useRef<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [isInstalledApp, setIsInstalledApp] = useState<boolean>(() => detectInstalledAppMode());
  const isAppInstalled = isInstalledApp;
  const [allowInAppWebPlayer, setAllowInAppWebPlayer] = useState<boolean>(false);
  const [installGuideToast, setInstallGuideToast] = useState<string | null>(null);
  const [gamificationUnlockToast, setGamificationUnlockToast] = useState<string | null>(null);
  const [isAppDrawerOpen, setIsAppDrawerOpen] = useState<boolean>(false);
  const [activeAppTab, setActiveAppTab] = useState<'home' | 'stream' | 'clips' | 'search' | 'watchlist' | 'profile'>('home');
  const [streamYearFilter, setStreamYearFilter] = useState<string>('all');
  const [streamTabFilter, setStreamTabFilter] = useState<'all' | 'stream' | 'download'>('all');
  const [streamSearchInput, setStreamSearchInput] = useState<string>('');
  const [streamSearchQuery, setStreamSearchQuery] = useState<string>('');
  const streamableDramas = useMemo(() => {
    const q = streamSearchQuery.trim().toLowerCase();
    return dramas.filter((d) => {
      const hasStream = Boolean(
        d.movieStreamLink ||
          d.moviePixelDrainUrl ||
          d.movieFanDubStreamLink ||
          d.movieEngSubStreamLink ||
          d.episodes?.some(
            (e) => e.streamLink || e.pixelDrainUrl || e.hindiFanDubStreamLink || e.engSubStreamLink
          )
      );
      const hasDownloads = Boolean(
        d.completeZipDownloads?.q480 ||
          d.completeZipDownloads?.q720 ||
          d.completeZipDownloads?.q1080 ||
          d.movieDownloadLinks?.q480 ||
          d.movieDownloadLinks?.q720 ||
          d.movieDownloadLinks?.q1080 ||
          d.episodes?.some(
            (e) => e.downloadLinks?.q480 || e.downloadLinks?.q720 || e.downloadLinks?.q1080
          )
      );
      if (streamTabFilter === 'stream' && !hasStream) return false;
      if (streamTabFilter === 'download' && !hasDownloads) return false;
      if (!hasStream && !hasDownloads) return false;
      if (q) {
        const haystack = [
          d.title,
          d.category,
          d.subCategory,
          ...(d.tags || []),
          ...(d.cast || []),
          ...(d.leadCast || []),
          String(d.releaseYear || ''),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (streamYearFilter === 'all') return true;
      const y = Number(d.releaseYear) || 0;
      if (streamYearFilter === 'older') return y > 0 && y < 2022;
      return String(y) === streamYearFilter;
    });
  }, [dramas, streamYearFilter, streamTabFilter, streamSearchQuery]);
  const [installStatusFeedback, setInstallStatusFeedback] = useState<'idle' | 'installing' | 'adding' | 'installed'>('idle');
  const [isInstallPage, setIsInstallPage] = useState<boolean>(
    () => !detectInstalledAppMode() && checkIsInstallRoute()
  );
  const isInstallRoute = !isInstalledApp && isInstallPage;
  const [isAlreadyInstalledDevice, setIsAlreadyInstalledDevice] = useState<boolean>(() =>
    detectInstalledAppMode()
  );

  useEffect(() => {
    if (isInstalledApp) {
      if (isInstallPage) {
        safeSessionRemove(INSTALL_INTENT_SESSION_KEY);
        setIsInstallPage(false);
      }
      if (typeof window !== 'undefined' && checkIsInstallRoute()) {
        window.history.replaceState({}, '', '/');
      }
    }
  }, [isInstalledApp, isInstallPage]);
  const [webGateSelection, setWebGateSelection] = useState<{
    drama: DramaItem;
    epNum: number | null;
  } | null>(null);
  const installFinishTimerRef = useRef<number | null>(null);
  const [vipProfile, setVipProfile] = useState<VipProfile | null>(() => loadVipProfile());
  const [demoSession, setDemoSession] = useState<DemoSessionState | null>(() => loadDemoSession());
  const [suspendedNotice, setSuspendedNotice] = useState<{ suspended: boolean; reason?: string } | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isFirstTimeProfileGateOpen, setIsFirstTimeProfileGateOpen] = useState<boolean>(false);
  const [isAuthSessionHydrated, setIsAuthSessionHydrated] = useState<boolean>(false);
  const persistRestoreSnapshotRef = useRef<() => void>(() => {});
  const [isClipsOpen, setIsClipsOpen] = useState<boolean>(false);
  const [initialClipId, setInitialClipId] = useState<string | null>(null);
  const [isAsiaFlixUseOpen, setIsAsiaFlixUseOpen] = useState<boolean>(false);
  const [isMusicOpen, setIsMusicOpen] = useState<boolean>(false);
  const [initialMusicVideo, setInitialMusicVideo] = useState<MusicVideoItem | null>(null);
  const [isAiChatOpen, setIsAiChatOpen] = useState<boolean>(false);
  const [asiaFlixUseVideos, setAsiaFlixUseVideos] = useState<AsiaFlixUseVideoItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('asiaflix_use_videos_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [];
  });
  const [isInstantVoiceListening, setIsInstantVoiceListening] = useState<boolean>(false);
  const [isResumeBarDismissed, setIsResumeBarDismissed] = useState<boolean>(false);
  const [activeFestival, setActiveFestival] = useState<FestivalThemeConfig | null>(() =>
    detectActiveFestival()
  );
  const [festivalGreetingDismissed, setFestivalGreetingDismissed] = useState<boolean>(() => {
    const f = detectActiveFestival();
    return f ? isFestivalGreetingDismissed(f.id) : true;
  });
  const [ny2027PreviewActive, setNy2027PreviewActive] = useState<boolean>(() =>
    isNewYear2027OwnerPreviewEnabled()
  );
  const [ny2027CountdownMs, setNy2027CountdownMs] = useState<number>(() =>
    getNewYear2027CountdownMs()
  );
  const [ny2027CountdownVisible, setNy2027CountdownVisible] = useState<boolean>(() =>
    isNewYear2027CountdownActive()
  );
  const [ny2027SplashOpen, setNy2027SplashOpen] = useState<boolean>(() => {
    const preview = isNewYear2027OwnerPreviewEnabled();
    const realWindow = isNewYear2027WindowActive();
    if (!preview && !realWindow) return false;
    return !hasNewYear2027SplashBeenShown(preview);
  });
  const [ny2027SplashKey, setNy2027SplashKey] = useState<number>(0);
  const restoreAppliedRef = useRef<boolean>(false);

  const isNewYear2027Live = activeFestival?.id === 'new_year';

  useEffect(() => {
    applyFestivalThemeToDocument(activeFestival);
  }, [activeFestival]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFestival = () => {
      const now = new Date();
      const preview = isNewYear2027OwnerPreviewEnabled();
      setNy2027PreviewActive(preview);
      const f = detectActiveFestival(now);
      setActiveFestival(f);
      setFestivalGreetingDismissed(f ? isFestivalGreetingDismissed(f.id) : true);
      applyFestivalThemeToDocument(f);
      setNy2027CountdownVisible(isNewYear2027CountdownActive(now));
      setNy2027CountdownMs(getNewYear2027CountdownMs(now));
      if (f?.id === 'new_year' && !hasNewYear2027SplashBeenShown(preview)) {
        setNy2027SplashKey((k) => k + 1);
        setNy2027SplashOpen(true);
      } else if (f?.id !== 'new_year') {
        setNy2027SplashOpen(false);
      }
    };
    // 1-second tick during pre-midnight countdown so midnight IST flips automatically with zero reload
    const tickMs = ny2027CountdownVisible && !isNewYear2027Live ? 1000 : 30_000;
    const intervalId = window.setInterval(syncFestival, tickMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') syncFestival();
    };
    window.addEventListener('asiaflix:festival-changed', syncFestival);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('asiaflix:festival-changed', syncFestival);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [ny2027CountdownVisible, isNewYear2027Live]);
  const [watchTimestampsVersion, setWatchTimestampsVersion] = useState<number>(0);
  const [followedSeriesMap, setFollowedSeriesMap] = useState<Record<string, FollowedSeriesLocalEntry>>(() =>
    getFollowedSeriesMap()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFollowedUpdated = () => {
      setFollowedSeriesMap(getFollowedSeriesMap());
    };
    window.addEventListener(FOLLOWED_SERIES_UPDATED_EVENT, onFollowedUpdated);
    window.addEventListener('storage', onFollowedUpdated);
    return () => {
      window.removeEventListener(FOLLOWED_SERIES_UPDATED_EVENT, onFollowedUpdated);
      window.removeEventListener('storage', onFollowedUpdated);
    };
  }, []);

  const hydrateOttCloudSync = useCallback(async (email: string) => {
    if (!email || !email.includes('@')) return;
    const sync = await loadUserOttSyncFromSupabase(email);
    if (!sync) return;
    if (sync.resumeTimestamps && Object.keys(sync.resumeTimestamps).length > 0) {
      mergeWatchTimestamps(sync.resumeTimestamps);
      setWatchTimestampsVersion((v) => v + 1);
    }
    if (sync.followedSeriesMap && Object.keys(sync.followedSeriesMap).length > 0) {
      const merged = mergeFollowedSeriesMaps(sync.followedSeriesMap);
      setFollowedSeriesMap({ ...merged });
    }
  }, []);
  const appInstallEnabled = useAppInstallEnabled();
  const appLockState = useAppLockState();
  const [lockPinInput, setLockPinInput] = useState<string>('');
  const [lockPinError, setLockPinError] = useState<string>('');
  const [lockPinChecking, setLockPinChecking] = useState<boolean>(false);
  const [birthdayClockTick, setBirthdayClockTick] = useState<number>(() => Date.now());
  const [isBirthdayModalOpen, setIsBirthdayModalOpen] = useState<boolean>(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [mirrorVaultTick, setMirrorVaultTick] = useState<number>(0);

  const [isAppDownloadModalOpen, setIsAppDownloadModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!appInstallEnabled && isAppDownloadModalOpen) {
      setIsAppDownloadModalOpen(false);
    }
  }, [appInstallEnabled, isAppDownloadModalOpen]);
  const [directAppLinkCopied, setDirectAppLinkCopied] = useState<boolean>(false);
  const [liveInstallProgress, setLiveInstallProgress] = useState<number | null>(null);
  const [liveInstallStepText, setLiveInstallStepText] = useState<string>('');
  const [customApkUrl, setCustomApkUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const officialSaved = (safeStorageGet('asiaflix_official_apk_url') || '').trim();
    const legacySaved = (safeStorageGet('asiaflix_custom_apk_url') || '').trim();
    const candidate = officialSaved || legacySaved;
    if (!candidate || candidate === '/AsiaFlix-Prime.apk') {
      return '';
    }
    return normalizeApkUrl(candidate);
  });
  const handleUpdateCustomApkUrl = (nextUrl: string) => {
    const rawTrimmed = (nextUrl || '').trim();
    const normalized = rawTrimmed ? normalizeApkUrl(rawTrimmed) : '';
    const cleaned =
      !normalized || normalized === '/AsiaFlix-Prime.apk'
        ? ''
        : normalized;
    setCustomApkUrl(cleaned);
    try {
      if (cleaned) {
        localStorage.setItem('asiaflix_custom_apk_url', cleaned);
        localStorage.setItem('asiaflix_official_apk_url', cleaned);
      } else {
        localStorage.removeItem('asiaflix_custom_apk_url');
        localStorage.removeItem('asiaflix_official_apk_url');
      }
    } catch {
      // ignore storage quota errors
    }
  };
  const [liveAppVersion, setLiveAppVersion] = useState<string>(LATEST_APP_VERSION);
  const [liveBuildHash, setLiveBuildHash] = useState<string>(
    () => CURRENT_BUILD_HASH || computeClientBundleHash()
  );
  const [seenBuildHash, setSeenBuildHash] = useState<string>(() => {
    if (typeof window === 'undefined') return CURRENT_BUILD_HASH;
    try {
      return localStorage.getItem(APP_BUILD_HASH_STORAGE_KEY) || CURRENT_BUILD_HASH;
    } catch {
      return CURRENT_BUILD_HASH;
    }
  });

  const handleStartLiveInstallProgress = async () => {
    if (isInstalledApp || isAlreadyInstalledDevice) {
      setInstallStatusFeedback('installed');
      setLiveInstallProgress(100);
      setLiveInstallStepText('✅ App Already Installed — Tap to Open App');
      setInstallGuideToast('✅ App Already Installed — Tap to Open App');
      window.setTimeout(() => setInstallGuideToast(null), 4000);
      return;
    }
    if (installStatusFeedback === 'adding' || installStatusFeedback === 'installing') return;
    await handleInstallApp(true);
  };

  // --- IN-APP 1-TAP OTA UPDATE MANAGER STATE (Real Deploy + SW Waiting Sync) ---
  const [installedAppVersion, setInstalledAppVersion] = useState<string>(() => {
    if (typeof window === 'undefined') return LATEST_APP_VERSION;
    try {
      return localStorage.getItem(APP_VERSION_STORAGE_KEY) || LATEST_APP_VERSION;
    } catch {
      return LATEST_APP_VERSION;
    }
  });
  const ASIAFLIX_OTA_CONFIRMED_KEY = 'asiaflix_ota_user_confirmed_v1';
  const [hasSwWaitingUpdate, setHasSwWaitingUpdate] = useState<boolean>(false);
  const [pendingUpdateAck, setPendingUpdateAck] = useState<boolean>(false);
  const [isAppUpdateModalOpen, setIsAppUpdateModalOpen] = useState<boolean>(false);
  const [isAppUpdating, setIsAppUpdating] = useState<boolean>(false);
  const [appUpdateProgress, setAppUpdateProgress] = useState<number>(0);
  const [appUpdateStepText, setAppUpdateStepText] = useState<string>('');
  const [appUpdateDone, setAppUpdateDone] = useState<boolean>(false);
  const [appUpdatedToast, setAppUpdatedToast] = useState<string | null>(null);
  const hasVersionUpdate = Boolean(
    liveBuildHash &&
      ((CURRENT_BUILD_HASH && liveBuildHash !== CURRENT_BUILD_HASH) ||
        (seenBuildHash && liveBuildHash !== seenBuildHash) ||
        (liveAppVersion && installedAppVersion && liveAppVersion !== installedAppVersion))
  );
  const hasAppUpdate = isInstalledApp && (hasSwWaitingUpdate || hasVersionUpdate || pendingUpdateAck);
  const autoPromptedHashRef = useRef<string>('');

  useEffect(() => {
    if (!isInstalledApp) return;
    const unsubscribe = subscribeServiceWorkerUpdate((waiting) => {
      setHasSwWaitingUpdate(waiting);
    });

    let active = true;
    const syncRemoteDeploymentStatus = async () => {
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          reg?.update().catch(() => {});
        } catch {
          // ignore SW update check error
        }
      }

      const meta = await fetchLiveDeploymentMeta();
      if (!active) return;
      setLiveAppVersion(meta.version);
      setLiveBuildHash(meta.buildHash);

      try {
        const storedHash = localStorage.getItem(APP_BUILD_HASH_STORAGE_KEY);
        const storedVersion = localStorage.getItem(APP_VERSION_STORAGE_KEY);
        let confirmedHash = '';
        try {
          confirmedHash = sessionStorage.getItem(ASIAFLIX_OTA_CONFIRMED_KEY) || '';
        } catch {
          confirmedHash = '';
        }
        const isUserConfirmedReload = Boolean(CURRENT_BUILD_HASH && confirmedHash === CURRENT_BUILD_HASH);

        // Post-update confirmation: ONLY after the user explicitly tapped "UPDATE NOW" and reloaded
        if (isUserConfirmedReload) {
          try {
            sessionStorage.removeItem(ASIAFLIX_OTA_CONFIRMED_KEY);
          } catch {
            // ignore sessionStorage restrictions
          }
          localStorage.setItem(APP_BUILD_HASH_STORAGE_KEY, CURRENT_BUILD_HASH);
          localStorage.setItem(APP_VERSION_STORAGE_KEY, LATEST_APP_VERSION);
          setSeenBuildHash(CURRENT_BUILD_HASH);
          setInstalledAppVersion(LATEST_APP_VERSION);
          setPendingUpdateAck(false);
          const msg = `✨ App Updated Successfully! Now running ${LATEST_APP_VERSION}`;
          setAppUpdatedToast(msg);
          const updatedNotif: ReleaseNotification = {
            id: `app-updated-${CURRENT_BUILD_HASH}`,
            title: `🚀 App Updated to ${LATEST_APP_VERSION}`,
            message: `AsiaFlix Prime has been updated to ${LATEST_APP_VERSION} with the latest fixes and improvements.`,
            type: 'announcement',
            timestamp: 'Just now',
            createdAtMs: Date.now(),
            isRead: false,
          };
          setNotifications((prev) =>
            prev.some((n) => n.id === updatedNotif.id) ? prev : [updatedNotif, ...prev]
          );
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            sendNativeBrowserNotification(updatedNotif.title, updatedNotif.message, undefined, updatedNotif.id);
          }
          window.setTimeout(() => {
            setAppUpdatedToast((cur) => (cur === msg ? null : cur));
          }, 7000);
        } else if (storedHash && CURRENT_BUILD_HASH && storedHash !== CURRENT_BUILD_HASH) {
          // New deploy opened without user clicking "UPDATE NOW" yet: keep old hash and open Update Modal
          setSeenBuildHash(storedHash);
          if (storedVersion) setInstalledAppVersion(storedVersion);
          setPendingUpdateAck(true);
        } else if (!storedHash || !storedVersion) {
          // Initialize baseline ONLY on first run
          const initHash = CURRENT_BUILD_HASH || computeClientBundleHash() || meta.buildHash;
          const initVersion = LATEST_APP_VERSION;
          if (!storedHash && initHash) {
            localStorage.setItem(APP_BUILD_HASH_STORAGE_KEY, initHash);
            setSeenBuildHash(initHash);
          } else if (storedHash) {
            setSeenBuildHash(storedHash);
          }
          if (!storedVersion) {
            localStorage.setItem(APP_VERSION_STORAGE_KEY, initVersion);
            setInstalledAppVersion(initVersion);
          } else {
            setInstalledAppVersion(storedVersion);
          }
        } else {
          setSeenBuildHash(storedHash);
          setInstalledAppVersion(storedVersion);
        }
      } catch {
        // ignore storage restrictions
      }
    };

    void syncRemoteDeploymentStatus();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncRemoteDeploymentStatus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(() => {
      void syncRemoteDeploymentStatus();
    }, 90_000);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
      unsubscribe();
    };
  }, [isInstalledApp]);

  // Push waiting update to Bell drawer + native notification and auto-open Update Available popup modal
  useEffect(() => {
    if (!isInstalledApp) return;
    const isLiveWaiting =
      pendingUpdateAck ||
      Boolean(liveBuildHash && CURRENT_BUILD_HASH && liveBuildHash !== CURRENT_BUILD_HASH) ||
      hasSwWaitingUpdate;
    if (!isLiveWaiting && !hasAppUpdate) return;

    const updateKey =
      pendingUpdateAck && CURRENT_BUILD_HASH
        ? CURRENT_BUILD_HASH
        : liveBuildHash || liveAppVersion || 'sw';
    const availNotif: ReleaseNotification = {
      id: `app-update-avail-${updateKey}`,
      title: `🚀 Update Available: ${liveAppVersion || LATEST_APP_VERSION}`,
      message: `A new AsiaFlix Prime update (${liveAppVersion || LATEST_APP_VERSION}) is ready. Tap to update now for the latest improvements.`,
      type: 'announcement',
      timestamp: 'Just now',
      createdAtMs: Date.now(),
      isRead: false,
    };
    setNotifications((prev) =>
      prev.some((n) => n.id === availNotif.id) ? prev : [availNotif, ...prev]
    );
    const nativeSentKey = `asiaflix_ota_native_notified_${updateKey}`;
    try {
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        sessionStorage.getItem(nativeSentKey) !== '1'
      ) {
        sessionStorage.setItem(nativeSentKey, '1');
        sendNativeBrowserNotification(availNotif.title, availNotif.message, undefined, availNotif.id);
      }
    } catch {
      // ignore sessionStorage restrictions
    }

    if (checkIsInstallRoute() || showAppSplash) return;
    const promptKey = `asiaflix_ota_prompt_shown_${updateKey}`;
    if (autoPromptedHashRef.current === promptKey) return;
    try {
      if (sessionStorage.getItem(promptKey) === '1') {
        autoPromptedHashRef.current = promptKey;
        return;
      }
    } catch {
      // ignore sessionStorage restrictions
    }
    const timer = window.setTimeout(() => {
      autoPromptedHashRef.current = promptKey;
      try {
        sessionStorage.setItem(promptKey, '1');
      } catch {
        // ignore sessionStorage restrictions
      }
      setAppUpdateProgress(0);
      setAppUpdateStepText('');
      setAppUpdateDone(false);
      setIsAppUpdateModalOpen(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [isInstalledApp, showAppSplash, hasAppUpdate, pendingUpdateAck, hasSwWaitingUpdate, liveBuildHash, liveAppVersion]);

  const handleOpenAppUpdateModal = () => {
    if (!isInstalledApp) return;
    setAppUpdateProgress(0);
    setAppUpdateStepText('');
    setAppUpdateDone(false);
    setIsAppUpdateModalOpen(true);
  };

  const handleRunAppOtaUpdate = async () => {
    if (isAppUpdating) return;
    setIsAppUpdating(true);
    setAppUpdateDone(false);
    setAppUpdateProgress(1);
    setAppUpdateStepText('Preparing latest AsiaFlix Prime update...');

    const netConn = (navigator as unknown as { connection?: { downlink?: number } }).connection;
    const downlinkMbps = typeof netConn?.downlink === 'number' && netConn.downlink > 0 ? netConn.downlink : 6;
    const baseTickStep = Math.max(0.65, Math.min(2.2, downlinkMbps * 0.22));
    let floatPct = 1;
    let finishSweep = false;

    const tickTimer = window.setInterval(() => {
      if (!finishSweep) {
        const headroom = 94 - floatPct;
        const delta = Math.max(0.32, Math.min(baseTickStep, headroom * 0.085));
        floatPct = Math.min(94, floatPct + delta);
      } else {
        floatPct = Math.min(100, floatPct + 3.5);
      }
      setAppUpdateProgress(Math.min(100, Math.max(1, Math.round(floatPct))));
    }, 50);

    const triggerCleanCacheBustReload = () => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('_ota', String(Date.now()));
        window.location.replace(nextUrl.toString());
      } catch {
        window.location.reload();
      }
    };

    try {
      setAppUpdateStepText('Checking latest AsiaFlix Prime deployment...');
      const latestMeta = await fetchLiveDeploymentMeta();
      const targetVersion = latestMeta.version || liveAppVersion || LATEST_APP_VERSION;
      setLiveAppVersion(targetVersion);
      setLiveBuildHash(latestMeta.buildHash);

      setAppUpdateStepText('Refreshing offline service worker & assets...');
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          reg.active?.postMessage({ type: 'FORCE_REFRESH' });
        } catch {
          // ignore SW messaging error
        }
      }
      await activateWaitingServiceWorkerAndClearUiCache();

      setAppUpdateStepText('Syncing latest dramas, Hero banners, audio & subtitles...');
      await fetchGoogleSheetData();

      try {
        localStorage.setItem(APP_VERSION_STORAGE_KEY, targetVersion);
        localStorage.setItem(APP_BUILD_HASH_STORAGE_KEY, latestMeta.buildHash || CURRENT_BUILD_HASH);
        sessionStorage.setItem(ASIAFLIX_OTA_CONFIRMED_KEY, latestMeta.buildHash || CURRENT_BUILD_HASH);
      } catch {
        // ignore storage errors
      }

      finishSweep = true;
      await new Promise<void>((resolve) => {
        const waitFinish = window.setInterval(() => {
          if (floatPct >= 100) {
            window.clearInterval(waitFinish);
            resolve();
          }
        }, 50);
        window.setTimeout(() => {
          window.clearInterval(waitFinish);
          resolve();
        }, 1200);
      });

      window.clearInterval(tickTimer);
      setInstalledAppVersion(targetVersion);
      setSeenBuildHash(latestMeta.buildHash || CURRENT_BUILD_HASH);
      setPendingUpdateAck(false);
      setHasSwWaitingUpdate(false);
      setAppUpdateProgress(100);
      setAppUpdateStepText(`Updated to ${targetVersion}. Restarting AsiaFlix Prime...`);
      setAppUpdateDone(true);

      window.setTimeout(triggerCleanCacheBustReload, 650);
    } catch {
      const targetVersion = liveAppVersion || LATEST_APP_VERSION;
      const confirmedTargetHash = liveBuildHash || CURRENT_BUILD_HASH;
      try {
        localStorage.setItem(APP_VERSION_STORAGE_KEY, targetVersion);
        if (confirmedTargetHash) localStorage.setItem(APP_BUILD_HASH_STORAGE_KEY, confirmedTargetHash);
        if (confirmedTargetHash) sessionStorage.setItem(ASIAFLIX_OTA_CONFIRMED_KEY, confirmedTargetHash);
      } catch {
        // ignore storage errors
      }
      window.clearInterval(tickTimer);
      setInstalledAppVersion(targetVersion);
      if (confirmedTargetHash) setSeenBuildHash(confirmedTargetHash);
      setPendingUpdateAck(false);
      setHasSwWaitingUpdate(false);
      setAppUpdateProgress(100);
      setAppUpdateStepText(`Updated to ${targetVersion}. Restarting AsiaFlix Prime...`);
      setAppUpdateDone(true);
      window.setTimeout(triggerCleanCacheBustReload, 650);
    }
  };

  // --- EXACT 24-HOUR LOCAL BIRTHDAY CELEBRATION ENGINE (00:00:00 -> 23:59:59) ---
  useEffect(() => {
    const getDateKey = (ms: number) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    };
    let lastDateKey = getDateKey(Date.now());
    const tick = () => {
      const now = Date.now();
      const nextKey = getDateKey(now);
      if (nextKey !== lastDateKey) {
        lastDateKey = nextKey;
        setBirthdayClockTick(now);
      }
    };
    const interval = window.setInterval(tick, 15 * 60 * 1000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
    };
  }, []);

  const isUserBirthdayToday = useMemo(() => {
    if (!vipProfile?.dob) return false;
    const trimmed = vipProfile.dob.trim();
    const mMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    let bMonth = 0;
    let bDay = 0;
    if (mMatch) {
      bMonth = Number(mMatch[2]);
      bDay = Number(mMatch[3]);
    } else {
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) return false;
      bMonth = parsed.getMonth() + 1;
      bDay = parsed.getDate();
    }
    const now = new Date(birthdayClockTick);
    return now.getMonth() + 1 === bMonth && now.getDate() === bDay;
  }, [vipProfile?.dob, birthdayClockTick]);

  const playBirthdayChime = () => {
    if (!canStartAudioContext()) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [
        { freq: 392.0, start: 0.0, dur: 0.16 },
        { freq: 392.0, start: 0.18, dur: 0.14 },
        { freq: 440.0, start: 0.34, dur: 0.24 },
        { freq: 392.0, start: 0.6, dur: 0.24 },
        { freq: 523.25, start: 0.86, dur: 0.26 },
        { freq: 493.88, start: 1.15, dur: 0.42 },
      ];
      const base = ctx.currentTime + 0.03;
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, base + n.start);
        gain.gain.setValueAtTime(0.0001, base + n.start);
        gain.gain.exponentialRampToValueAtTime(0.11, base + n.start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(base + n.start);
        osc.stop(base + n.start + n.dur + 0.04);
      });
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 2200);
    } catch {
      // ignore WebAudio restrictions before gesture
    }
  };

  useEffect(() => {
    if (!isUserBirthdayToday || !vipProfile) {
      setIsBirthdayModalOpen(false);
      return;
    }
    if (showAppSplash || appLockState.isLocked) return;
    const now = new Date(birthdayClockTick);
    const mmdd = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const bdayKey = `asiaflix_bday_shown_${now.getFullYear()}_${mmdd}_${vipProfile.id}`;
    try {
      if (localStorage.getItem(bdayKey) === '1') return;
      localStorage.setItem(bdayKey, '1');
    } catch {
      // ignore storage quota errors
    }
    const timer = window.setTimeout(() => {
      setIsBirthdayModalOpen(true);
      playBirthdayChime();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [isUserBirthdayToday, vipProfile, showAppSplash, appLockState.isLocked, birthdayClockTick]);

  useEffect(() => {
    // STRICT APP-ONLY RULE: Mandatory profile gate inside standalone app (never on web browser or /install)
    if (
      !isAuthSessionHydrated ||
      !isInstalledApp ||
      checkIsInstallRoute() ||
      showAppSplash ||
      vipProfile ||
      demoSession ||
      appLockState.isLocked
    ) {
      return;
    }
    const gateTimer = window.setTimeout(() => {
      if (!loadVipProfile() && !loadDemoSession()) {
        setIsFirstTimeProfileGateOpen(true);
      }
    }, 450);
    return () => window.clearTimeout(gateTimer);
  }, [isAuthSessionHydrated, isInstalledApp, showAppSplash, vipProfile, demoSession, appLockState.isLocked]);

  useEffect(() => {
    // Preload & pre-key Official Channel Logo so first-click 8s Cinema Intro & Watermark render at 0ms
    const preloadWatermark = new Image();
    preloadWatermark.src = '/logo-watermark.png';
    void getTransparentLogoUrl('/logo-watermark.png');

    const syncStats = () => setVipStats(getVipStats());
    const syncProfile = () => setVipProfile(loadVipProfile());
    const syncTimestamps = () => setWatchTimestampsVersion((v) => v + 1);
    const syncDisplayMode = () => setIsInstalledApp(detectInstalledAppMode());
    syncDisplayMode();
    void recordRealAppVisit();
    if (detectInstalledAppMode()) {
      void recordAppInstallEvent('standalone');
    } else {
      try {
        const hadLegacyInstall = localStorage.getItem(INSTALL_EVENT_RECORDED_KEY) === '1';
        const hadCloudSync = localStorage.getItem(INSTALL_CLOUD_SYNCED_KEY) === '1';
        if (hadLegacyInstall && !hadCloudSync) {
          void recordAppInstallEvent('pwa');
        }
      } catch {
        // ignore storage access errors
      }
    }

    const navWithRelated = navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
    };
    if (typeof navWithRelated.getInstalledRelatedApps === 'function') {
      void navWithRelated
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            setIsAlreadyInstalledDevice(true);
            void recordAppInstallEvent('standalone');
          }
        })
        .catch(() => {});
    }

    const handleHashInstall = () => {
      if (detectInstalledAppMode()) {
        safeSessionRemove(INSTALL_INTENT_SESSION_KEY);
        setIsInstallPage(false);
        if (checkIsInstallRoute()) {
          window.history.replaceState({}, '', '/');
        }
        return;
      }
      if (isInstallRouteActive()) {
        safeSessionSet(INSTALL_INTENT_SESSION_KEY, '1');
        setIsInstallPage(true);
        return;
      }
      setIsInstallPage(checkIsInstallRoute());
    };

    window.addEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
    window.addEventListener(VIP_PROFILE_UPDATED_EVENT, syncProfile);
    window.addEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
    window.addEventListener('storage', syncStats);
    window.addEventListener('storage', syncProfile);
    window.addEventListener('storage', syncTimestamps);
    window.addEventListener('hashchange', handleHashInstall);
    window.addEventListener('popstate', handleHashInstall);

    const standaloneMq = window.matchMedia?.('(display-mode: standalone)');
    const fullscreenMq = window.matchMedia?.('(display-mode: fullscreen)');
    standaloneMq?.addEventListener?.('change', syncDisplayMode);
    fullscreenMq?.addEventListener?.('change', syncDisplayMode);

    return () => {
      if (installFinishTimerRef.current !== null) {
        window.clearTimeout(installFinishTimerRef.current);
        installFinishTimerRef.current = null;
      }
      window.removeEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
      window.removeEventListener(VIP_PROFILE_UPDATED_EVENT, syncProfile);
      window.removeEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
      window.removeEventListener('storage', syncStats);
      window.removeEventListener('storage', syncProfile);
      window.removeEventListener('storage', syncTimestamps);
      window.removeEventListener('hashchange', handleHashInstall);
      window.removeEventListener('popstate', handleHashInstall);
      standaloneMq?.removeEventListener?.('change', syncDisplayMode);
      fullscreenMq?.removeEventListener?.('change', syncDisplayMode);
    };
  }, []);

  const handleInstallApp = async (fromModalOrGate = false) => {
    if (!isAppInstallEnabled()) return;
    if (isInstalledApp || isAlreadyInstalledDevice) {
      setInstallStatusFeedback('installed');
      setInstallGuideToast('✅ App Already Installed — Tap to Open App');
      window.setTimeout(() => setInstallGuideToast(null), 4000);
      return;
    }
    const winWithPrompt = window as unknown as {
      __deferredInstallPrompt?: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null;
    };
    const promptEvt = deferredInstallPromptRef.current || winWithPrompt.__deferredInstallPrompt;
    if (promptEvt) {
      try {
        await promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice?.outcome === 'accepted') {
          void recordAppInstallEvent('pwa');
          const activeProf = loadVipProfile();
          void logUserInAppActivity({
            userId: activeProf?.id,
            activityType: 'app_install',
            title: 'PWA App Install Accepted',
            details: 'Home Screen prompt accepted',
          });
          deferredInstallPromptRef.current = null;
          winWithPrompt.__deferredInstallPrompt = null;
          setInstallStatusFeedback('adding');
          setLiveInstallProgress(65);
          setLiveInstallStepText(
            '⏳ Adding AsiaFlix Prime to your Home Screen... Please keep this tab open for 10 seconds'
          );
          setInstallGuideToast(
            '⏳ Adding AsiaFlix Prime to your Home Screen... Please keep this tab open for 10 seconds'
          );
          if (installFinishTimerRef.current !== null) {
            window.clearTimeout(installFinishTimerRef.current);
          }
          installFinishTimerRef.current = window.setTimeout(() => {
            installFinishTimerRef.current = null;
            setInstallStatusFeedback('installed');
            setLiveInstallProgress(100);
            setLiveInstallStepText('✅ Added to Home Screen! Open AsiaFlix from your Home Screen.');
            setInstallGuideToast('✅ Added to Home Screen! Open AsiaFlix from your Home Screen.');
            window.setTimeout(() => setInstallGuideToast(null), 5000);
          }, 12000);
          return;
        }
      } catch {
        // open guide modal below if browser did not trigger prompt
      }
    }
    if (!fromModalOrGate) {
      setIsAppDownloadModalOpen(true);
    } else {
      setInstallGuideToast(
        'Tap Chrome Menu (⋮) → "Install app" or Safari Share (⬆️) → "Add to Home Screen".'
      );
      window.setTimeout(() => setInstallGuideToast(null), 5500);
    }
  };

  const navigateToInstallPage = () => {
    if (!isAppInstallEnabled()) return;
    setIsAppDownloadModalOpen(false);
    setIsAppDrawerOpen(false);
    setIsAsiaFlixUseOpen(false);
    setWebGateSelection(null);
    safeSessionSet(INSTALL_INTENT_SESSION_KEY, '1');
    if (window.location.pathname.replace(/\/+$/, '').toLowerCase() !== '/install') {
      safeHistoryPushState({ installPage: true }, '', '/install');
    }
    setIsInstallPage(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // --- DRAMA ROULETTE (SURPRISE ME) STATE ---
  const [rouletteState, setRouletteState] = useState<{
    isOpen: boolean;
    displayTitle: string;
    chosenTitle: string | null;
  }>({ isOpen: false, displayTitle: '', chosenTitle: null });
  const rouletteTimerRef = useRef<number | null>(null);

  // --- MODAL, MINI-PLAYER & DEEP-LINK ROUTING STATES ---
  const urlDeepLink = parseDeepLinkFromLocation();
  const storedPendingDeepLink = !urlDeepLink ? readPendingDeepLinkFromStorage() : null;
  if (urlDeepLink?.slug) {
    savePendingDeepLinkToStorage({
      seriesSlug: urlDeepLink.slug,
      episode: urlDeepLink.epNum ?? (urlDeepLink.isFullMovie ? 1 : null),
      isFullMovie: urlDeepLink.isFullMovie,
      track: urlDeepLink.track ?? null,
      t: urlDeepLink.t ?? null,
    });
  } else if (!urlDeepLink && typeof window !== 'undefined' && window.location.pathname === '/') {
    // Ordinary '/' launch: never auto-open previously viewed videos from storage
    clearPendingDeepLinkFromStorage();
  }
  const initialDeepLink = urlDeepLink || null;
  const gateDeepLink =
    urlDeepLink ||
    (storedPendingDeepLink
      ? {
          slug: storedPendingDeepLink.seriesSlug,
          epNum: storedPendingDeepLink.episode,
          isFullMovie: storedPendingDeepLink.isFullMovie,
          t: storedPendingDeepLink.t ?? null,
          party: null,
          track: storedPendingDeepLink.track ?? null,
          musicId: null,
          clipId: null,
          vcode: null,
        }
      : null);

  const [selectedDrama, setSelectedDrama] = useState<DramaItem | null>(null);
  const [isMiniPlayer, setIsMiniPlayer] = useState<boolean>(false);
  const [deepLinkEpisode, setDeepLinkEpisode] = useState<number | null>(() => initialDeepLink?.epNum ?? null);
  const [deepLinkTime, setDeepLinkTime] = useState<number | null>(() => initialDeepLink?.t ?? null);
  const [deepLinkParty, setDeepLinkParty] = useState<string | null>(() => initialDeepLink?.party ?? null);
  const [deepLinkTrack, setDeepLinkTrack] = useState<AudioType | null>(() => initialDeepLink?.track ?? null);
  const pendingDeepLinkRef = useRef(initialDeepLink);
  const isHandlingPopStateRef = useRef<boolean>(false);
  const savedScrollYRef = useRef<number>(0);

  // Attempt 1-time native Android app handoff when a Telegram deep-link opens in regular Android browser
  useEffect(() => {
    if (isInstalledApp || !urlDeepLink?.slug || typeof window === 'undefined') return;
    if (!/Android/i.test(navigator.userAgent || '')) return;
    const guardKey = `asiaflix_intent_attempted_${urlDeepLink.slug}_${urlDeepLink.epNum ?? 'main'}`;
    try {
      if (sessionStorage.getItem(guardKey) === '1') return;
      sessionStorage.setItem(guardKey, '1');
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        window.location.href = buildAndroidInstalledAppIntentUrl(
          urlDeepLink.slug,
          urlDeepLink.epNum,
          Boolean(urlDeepLink.isFullMovie)
        );
      } catch {
        // user stays on AppRequiredGate cleanly
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isInstalledApp, urlDeepLink?.slug, urlDeepLink?.epNum]);

  const findDramaBySlug = (list: DramaItem[], slug: string): DramaItem | undefined => {
    const cleanSlug = (slug || '').toLowerCase().trim();
    if (!cleanSlug) return undefined;
    return (
      list.find((d) => createDramaSlug(d) === cleanSlug) ||
      list.find((d) => d.id.toLowerCase() === cleanSlug || d.id.toLowerCase() === `sheet-${cleanSlug}`) ||
      list.find((d) => createDramaSlug(d).replace(/-\d{4}$/, '') === cleanSlug.replace(/-\d{4}$/, ''))
    );
  };

  const updateClientShareMetaTags = (drama: DramaItem | null, epNum: number | null) => {
    if (typeof document === 'undefined') return;
    const setMetaTag = (attr: 'property' | 'name', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    if (!drama) {
      document.title = DEFAULT_DOC_TITLE;
      const defaultDesc =
        'Stream Asian Dramas & Movies in Clean Hindi Audio & 1080p HD. Private VIP network with Watchlist, notifications, and instant Telegram episode links.';
      const defaultImg = 'https://asiaflixprime.pages.dev/pwa-512x512.png';
      setMetaTag('name', 'description', defaultDesc);
      setMetaTag('property', 'og:title', DEFAULT_DOC_TITLE);
      setMetaTag('property', 'og:description', defaultDesc);
      setMetaTag('property', 'og:image', defaultImg);
      setMetaTag('property', 'og:url', 'https://asiaflixprime.pages.dev/');
      setMetaTag('name', 'twitter:card', 'summary_large_image');
      setMetaTag('name', 'twitter:title', DEFAULT_DOC_TITLE);
      setMetaTag('name', 'twitter:description', defaultDesc);
      setMetaTag('name', 'twitter:image', defaultImg);
      return;
    }

    const slug = createDramaSlug(drama);
    const isFilm = isMovieContent(drama);
    const shareTitle = isFilm
      ? `${drama.title} — Full Movie (Watch Online in HD) | AsiaFlix Prime`
      : epNum !== null
      ? `Ep ${epNum} • ${drama.title} | AsiaFlix Prime`
      : `${drama.title} — Watch Online in HD | AsiaFlix Prime`;
    const shareDesc =
      (drama.synopsis || '').trim().slice(0, 175) ||
      (isFilm
        ? `Watch ${drama.title} Full Movie online in HD (${drama.defaultAudio || 'Hindi Dubbed'}) on AsiaFlix Prime.`
        : `Watch ${drama.title} in ${drama.defaultAudio || 'Hindi Dubbed'} & 1080p HD on AsiaFlix Prime.`);
    const shareImage =
      drama.thumbnailUrl ||
      drama.backdrop ||
      drama.poster ||
      'https://asiaflixprime.pages.dev/pwa-512x512.png';
    const watchPath = getDramaWatchPath(drama, epNum);
    const shareUrl = `https://asiaflixprime.pages.dev${watchPath}`;

    document.title = shareTitle;
    setMetaTag('name', 'description', shareDesc);
    setMetaTag('property', 'og:title', shareTitle);
    setMetaTag('property', 'og:description', shareDesc);
    setMetaTag('property', 'og:image', shareImage);
    setMetaTag('property', 'og:url', shareUrl);
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', shareTitle);
    setMetaTag('name', 'twitter:description', shareDesc);
    setMetaTag('name', 'twitter:image', shareImage);
  };

  const handleOpenDrama = (drama: DramaItem, epOverride: number | null = null) => {
    if (!isInstalledApp && !allowInAppWebPlayer) {
      savePendingDeepLinkToStorage({
        seriesSlug: createDramaSlug(drama),
        episode: epOverride ?? (isMovieContent(drama) ? 1 : null),
        isFullMovie: isMovieContent(drama),
        track: null,
        t: null,
      });
      setWebGateSelection({ drama, epNum: epOverride });
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (!selectedDrama) {
      savedScrollYRef.current = window.scrollY;
    }
    const streakRes = recordWatchActivityGamification();
    if (streakRes.newlyUnlockedThemes.length > 0 && streakRes.state.lastUnlockNotice?.label) {
      setGamificationUnlockToast(`🎉 ${streakRes.state.lastUnlockNotice.label} Check Profile to apply.`);
      window.setTimeout(() => setGamificationUnlockToast(null), 5000);
    }
    setIsMiniPlayer(false);
    setDeepLinkTime(null);
    setDeepLinkParty(null);
    setDeepLinkTrack(null);
    setDeepLinkEpisode(epOverride);
    setSelectedDrama(drama);
    const slug = createDramaSlug(drama);
    const targetPath = getDramaWatchPath(drama, epOverride);
    updateClientShareMetaTags(drama, epOverride);
    if (!checkIsInstallRoute() && !isHandlingPopStateRef.current && window.location.pathname !== targetPath) {
      safeHistoryPushState({ dramaSlug: slug, epNum: epOverride }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleActiveEpisodeChange = (epNum: number | null) => {
    if (!selectedDrama) return;
    const slug = createDramaSlug(selectedDrama);
    const targetPath = getDramaWatchPath(selectedDrama, epNum);
    updateClientShareMetaTags(selectedDrama, epNum);
    if (!checkIsInstallRoute() && !isHandlingPopStateRef.current && window.location.pathname !== targetPath) {
      safeHistoryPushState({ dramaSlug: slug, epNum }, '', targetPath);
    }
  };

  const handleCloseDrama = () => {
    const restoreY = savedScrollYRef.current;
    pendingDeepLinkRef.current = null;
    setAllowInAppWebPlayer(false);
    setIsMiniPlayer(false);
    setDeepLinkEpisode(null);
    setDeepLinkTime(null);
    setDeepLinkParty(null);
    setDeepLinkTrack(null);
    setSelectedDrama(null);
    try {
      const closedSnapshot = JSON.stringify({
        dramaId: null,
        epNum: null,
        track: null,
        timeSec: 0,
        selectedCategory,
        activeAppTab,
        scrollY: restoreY,
        ts: Date.now(),
      });
      safeSessionSet('afp_restore_state_v1', closedSnapshot);
      safeStorageSet('afp_restore_state_v1', closedSnapshot);
    } catch {}
    updateClientShareMetaTags(null, null);
    if (!checkIsInstallRoute() && !isHandlingPopStateRef.current && (window.location.pathname !== '/' || window.location.search)) {
      safeHistoryPushState({}, '', '/');
    }
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: restoreY, behavior: 'auto' });
    });
  };
  const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isArcadeOpen, setIsArcadeOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isInstantSearchOpen, setIsInstantSearchOpen] = useState(false);
  const [instantSearchQuery, setInstantSearchQuery] = useState('');
  const deferredInstantSearchQuery = useDeferredValue(instantSearchQuery);
  const [instantFilter, setInstantFilter] = useState<'All' | 'Hindi Dubbed' | 'Hindi Fan Dubbed' | 'Original / Eng Sub' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Other Series'>('All');
  const [instantYear, setInstantYear] = useState<string>('all');
  const [instantVisibleLimit, setInstantVisibleLimit] = useState<number>(48);
  const globalPopunderInjectedRef = useRef<boolean>(false);

  useEffect(() => {
    setInstantVisibleLimit(48);
    if (isInstantSearchOpen && !instantSearchQuery.trim()) {
      setInstantYear('all');
      setInstantFilter('All');
    }
  }, [isInstantSearchOpen]);

  useEffect(() => {
    setInstantVisibleLimit(48);
  }, [instantSearchQuery, instantFilter, instantYear]);
  const [adminInitialTab, setAdminInitialTab] = useState<'menu' | 'install_controller' | 'app_lock' | 'users' | 'trending' | 'weekend' | 'banners' | 'new_drama' | 'subtitles' | 'edits' | 'migrator' | 'broadcast' | 'sheets' | 'supabase' | 'ads' | 'security'>('menu');

  // --- CLOUD-SYNCED AD CONFIGURATION STATE ---
  const [adConfig, setAdConfig] = useState<AdConfig>(() => getLocalAdConfig());

  const handleUpdateAdConfig = async (nextConfig: AdConfig) => {
    setAdConfig(nextConfig);
    return await saveAdConfigToSupabase(nextConfig);
  };

  // Re-evaluate native/iOS fallback mode whenever Owner toggles allowIosSafariFallback
  useEffect(() => {
    setIsInstalledApp(detectInstalledAppMode(adConfig));
  }, [adConfig.allowIosSafariFallback, adConfig.allowIosWebApp, adConfig.allowDesktopApp]);

  // --- OFFLINE / ?offline_vault=1 SCREEN STATE ---
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('offline_vault') === '1' || navigator.onLine === false;
    } catch {
      return typeof navigator !== 'undefined' ? navigator.onLine === false : false;
    }
  });
  const [offlineVaultForced, setOfflineVaultForced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get('offline_vault') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleOnline = () => {
      if (!offlineVaultForced) setIsOfflineMode(false);
    };
    const handleOffline = () => setIsOfflineMode(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [offlineVaultForced]);

  // --- 2-DEVICE SESSION LOCK STATE (MAX 1 PHONE + 1 LAPTOP) ---
  const [deviceLockConflict, setDeviceLockConflict] = useState<{
    email: string;
    slot: 'mobile' | 'desktop';
    conflict?: DeviceSlotInfo | null;
  } | null>(null);
  const [deviceLockBusy, setDeviceLockBusy] = useState<boolean>(false);
  const [deviceLockToast, setDeviceLockToast] = useState<string | null>(null);

  const showDeviceLockToast = useCallback((msg: string) => {
    setDeviceLockToast(msg);
    window.setTimeout(() => {
      setDeviceLockToast((cur) => (cur === msg ? null : cur));
    }, 5000);
  }, []);

  // --- REAL GOOGLE OAUTH SYNC INTO VIP PROFILE + DAILY 2-ACCOUNT DEVICE LIMIT ---
  useEffect(() => {
    let cancelled = false;
    const applySupabaseAuthUser = async (authUser: {
      id: string;
      email?: string | null;
      created_at?: string | null;
      user_metadata?: Record<string, unknown>;
      app_metadata?: Record<string, unknown>;
    } | null) => {
      if (!authUser?.email) return;
      const meta = authUser.user_metadata || {};
      const realName = String(
        meta.full_name || meta.name || authUser.email.split('@')[0] || 'AsiaFlix Member'
      ).trim();
      const realAvatar = String(meta.avatar_url || meta.picture || '').trim();
      const normalizedEmail = authUser.email.trim().toLowerCase();

      const existing = loadVipProfile();
      const existingMatchesEmail =
        Boolean(existing) && (existing?.contact || '').trim().toLowerCase() === normalizedEmail;
      // Only enforce the daily device signup quota for genuinely brand-new accounts created within the last 10 minutes
      const createdAtMs = authUser.created_at ? new Date(authUser.created_at).getTime() : NaN;
      const isBrandNewAccount =
        Number.isFinite(createdAtMs) && Date.now() - createdAtMs <= 10 * 60 * 1000;

      if (!isOwnerAdminEmail(normalizedEmail) && !existingMatchesEmail && isBrandNewAccount) {
        try {
          const quotaRes = await checkAndRecordDailyDeviceSignup(normalizedEmail);
          if (cancelled) return;
          if (!quotaRes.allowed) {
            void logPolicyViolationEvent({
              violationType: 'violation_device_limit',
              severity: 'medium',
              title: 'Daily Signup Quota Hit (2/2)',
              details: quotaRes.error || `Blocked signup for ${normalizedEmail}`,
              email: normalizedEmail,
            });
            try { await signOutFromSupabase(); } catch {}
            try { clearVipProfile(); } catch {}
            setVipProfile(null);
            showDeviceLockToast(
              quotaRes.error || 'Is device par aaj ki account create limit (2/2) poori ho gayi hai.'
            );
            return;
          }
        } catch {
          // Fail-safe: do not crash auth listener
        }
      }

      if (cancelled) return;
      const latestExisting = loadVipProfile();
      const nextProfile: VipProfile = {
        id: latestExisting?.id || authUser.id,
        name: realName || latestExisting?.name || 'AsiaFlix Member',
        username: latestExisting?.username || normalizedEmail.split('@')[0] || 'member',
        contact: normalizedEmail,
        pinOrPassword: latestExisting?.pinOrPassword,
        avatar: realAvatar || latestExisting?.avatar || 'crown',
        dob: latestExisting?.dob,
        coverBannerUrl: latestExisting?.coverBannerUrl,
        defaultAudio: latestExisting?.defaultAudio || 'Hindi Dubbed',
        preferredSubLang: latestExisting?.preferredSubLang,
        autoPlayNext: latestExisting?.autoPlayNext,
        autoSkipIntro: latestExisting?.autoSkipIntro,
        dataSaverDefault: latestExisting?.dataSaverDefault,
        createdAt: latestExisting?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      saveVipProfile(nextProfile);
      setVipProfile(nextProfile);
      setIsFirstTimeProfileGateOpen(false);
    };

    const bootHydrateAuth = async () => {
      try {
        await hydrateAuthStorageFromIdb();
        if (cancelled) return;
        // Mirror persisted Admin session from IndexedDB if Android WebView/PWA cleared localStorage
        const idbAdmin = await readPersistedAdminSessionFromIdb();
        if (!cancelled && idbAdmin) {
          try {
            localStorage.setItem(ADMIN_PERSIST_STORAGE_KEY, JSON.stringify(idbAdmin));
          } catch {}
          setIsAdminAuthenticated(true);
          setAdminRole(idbAdmin.role);
          setActiveCoAdmin(idbAdmin.coAdmin);
          setAdminViewMode(idbAdmin.viewMode);
        }
        const restoredProfile = loadVipProfile();
        if (restoredProfile) {
          setVipProfile((prev) => prev || restoredProfile);
          setIsFirstTimeProfileGateOpen(false);
        }
        const { data } = await supabase.auth.getSession();
        if (!cancelled && data?.session?.user) {
          await applySupabaseAuthUser(data.session.user);
        }
      } catch {
        // fail-safe
      } finally {
        if (!cancelled) {
          setIsAuthSessionHydrated(true);
        }
      }
    };

    void bootHydrateAuth();

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        (event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED') &&
        session?.user
      ) {
        const provider = String(session.user.app_metadata?.provider || '');
        if (provider === 'google' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          void applySupabaseAuthUser(session.user);
        }
      }
    });
    return () => {
      cancelled = true;
      authSub?.subscription?.unsubscribe();
    };
  }, [showDeviceLockToast]);

  // --- CLOUD-SYNC NATIVE CAPTURE QUOTA (SCREENSHOTS & SCREEN RECORDING) ---
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastSyncedScreenshots = -1;
    let lastSyncedRecSec = -1;
    let recDebounceTimer: number | null = null;
    let pendingScreenshots = 0;
    let pendingRecSec = 0;

    const nativeBridge = (window as any).AsiaFlixNative;
    if (typeof nativeBridge?.syncCaptureQuotaFromCloud === 'function') {
      void fetchDeviceQuotaRecord()
        .then((rec) => {
          lastSyncedScreenshots = rec.screenshotsUsed;
          lastSyncedRecSec = rec.recordingSecondsUsed;
          pendingScreenshots = rec.screenshotsUsed;
          pendingRecSec = rec.recordingSecondsUsed;
          try {
            nativeBridge.syncCaptureQuotaFromCloud(rec.screenshotsUsed, rec.recordingSecondsUsed);
          } catch {}
        })
        .catch(() => {});
    }

    const flushQuotaSync = (ss: number, recSec: number) => {
      if (recDebounceTimer !== null) {
        window.clearTimeout(recDebounceTimer);
        recDebounceTimer = null;
      }
      lastSyncedScreenshots = Math.max(lastSyncedScreenshots, ss);
      lastSyncedRecSec = Math.max(lastSyncedRecSec, recSec);
      void syncDeviceCaptureQuotaToCloud(ss, recSec).catch(() => {});
    };

    const onQuotaEvent = (evt: Event) => {
      try {
        const detail = (evt as CustomEvent<any>)?.detail || {};
        const ss = Math.max(0, Math.min(10, Math.floor(Number(detail.screenshotsUsed) || 0)));
        const recSec = Math.max(0, Math.min(600, Math.floor(Number(detail.recordingSecondsUsed) || 0)));
        pendingScreenshots = Math.max(pendingScreenshots, ss);
        pendingRecSec = Math.max(pendingRecSec, recSec);

        // Immediately sync screenshot changes or recording hitting cap (600s)
        if (pendingScreenshots > lastSyncedScreenshots || pendingRecSec >= 600) {
          if (pendingScreenshots > lastSyncedScreenshots) {
            void logPolicyViolationEvent({
              violationType: 'violation_capture',
              severity: 'high',
              title: 'Screen Capture Detected (App)',
              details: `Screenshots used: ${pendingScreenshots}, recording seconds: ${pendingRecSec}s`,
            });
          }
          flushQuotaSync(pendingScreenshots, pendingRecSec);
          return;
        }
        // Debounce recordingSecondsUsed writes to once every 15s
        if (pendingRecSec > lastSyncedRecSec && recDebounceTimer === null) {
          recDebounceTimer = window.setTimeout(() => {
            recDebounceTimer = null;
            flushQuotaSync(pendingScreenshots, pendingRecSec);
          }, 15000);
        }
      } catch {}
    };

    window.addEventListener('asiaflix:capture-quota', onQuotaEvent);
    return () => {
      window.removeEventListener('asiaflix:capture-quota', onQuotaEvent);
      if (recDebounceTimer !== null) {
        window.clearTimeout(recDebounceTimer);
        recDebounceTimer = null;
      }
    };
  }, []);

  // --- ENFORCE 2-DEVICE LOCK ON BOOT, SIGN-IN, 60s HEARTBEAT & VISIBILITYCHANGE ---
  const activeLockEmail = useMemo(() => {
    const raw = (supabaseUser?.email || vipProfile?.contact || '').trim().toLowerCase();
    return raw.includes('@') ? raw : '';
  }, [supabaseUser?.email, vipProfile?.contact]);

  useEffect(() => {
    if (!activeLockEmail || isOwnerAdminEmail(activeLockEmail)) {
      setDeviceLockConflict(null);
      return;
    }
    let cancelled = false;
    const runCheck = async (checkOnly: boolean) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const res = await claimOrCheckUserDeviceSlot(activeLockEmail, { checkOnly });
      if (cancelled || res.exempt) return;
      if (!res.allowed) {
        if (checkOnly && res.reason === 'evicted') {
          // Evicted by a newer login on the same slot type
          void signOutFromSupabase();
          clearVipProfile();
          setVipProfile(null);
          setDeviceLockConflict(null);
          showDeviceLockToast(
            `Signed out because your account was opened on another ${res.slot === 'mobile' ? 'Phone' : 'Laptop'}.`
          );
        } else {
          void logPolicyViolationEvent({
            violationType: 'violation_device_limit',
            severity: 'medium',
            title: '2-Device Login Conflict',
            details: `Account ${activeLockEmail} blocked on ${res.slot} slot`,
            email: activeLockEmail,
          });
          setDeviceLockConflict({
            email: activeLockEmail,
            slot: res.slot,
            conflict: res.conflict,
          });
        }
      } else {
        setDeviceLockConflict(null);
      }
    };

    void runCheck(false);
    const heartbeat = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void runCheck(true);
    }, 300_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void runCheck(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activeLockEmail, showDeviceLockToast]);

  // --- HOMEPAGE HERO BANNERS / BACKGROUND POSTERS STATE ---
  const [heroBanners, setHeroBanners] = useState<HeroBannerSlide[]>(() => {
    const saved = safeStorageGet('asiaflix_hero_banners_v5');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch (e) {
        console.error('Error parsing hero banners:', e);
      }
    }
    return [];
  });

  // --- ADMIN AUTH STATE (30-day persistent localStorage session; clears only on Lock Panel / Logout) ---
  const readPersistedAdminSession = (): {
    authenticated: boolean;
    role: 'owner' | 'co_admin' | null;
    coAdmin: CoAdminAccount | null;
    viewMode: 'admin' | 'user';
  } => {
    try {
      const raw = safeStorageGet('asiaflix_admin_persist_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          authenticated?: boolean;
          role?: 'owner' | 'co_admin';
          coAdmin?: CoAdminAccount | null;
          viewMode?: 'admin' | 'user';
          expiresAt?: number;
        };
        if (parsed?.authenticated && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
          return {
            authenticated: true,
            role: parsed.role === 'co_admin' ? 'co_admin' : 'owner',
            coAdmin: parsed.role === 'co_admin' ? (parsed.coAdmin || null) : null,
            viewMode: parsed.viewMode === 'user' ? 'user' : 'admin',
          };
        }
        safeStorageRemove('asiaflix_admin_persist_v1');
      }
    } catch {}
    return { authenticated: false, role: null, coAdmin: null, viewMode: 'admin' };
  };
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    return readPersistedAdminSession().authenticated || safeSessionGet('asiaflix_admin_session') === 'true';
  });
  const [adminRole, setAdminRole] = useState<'owner' | 'co_admin' | null>(() => {
    const persisted = readPersistedAdminSession();
    if (persisted.authenticated && persisted.role) return persisted.role;
    const saved = safeSessionGet('asiaflix_admin_role');
    return saved === 'owner' || saved === 'co_admin' ? saved : null;
  });
  const [activeCoAdmin, setActiveCoAdmin] = useState<CoAdminAccount | null>(() => {
    const persisted = readPersistedAdminSession();
    if (persisted.authenticated) return persisted.coAdmin;
    try {
      const raw = safeSessionGet('asiaflix_coadmin_profile');
      return raw ? (JSON.parse(raw) as CoAdminAccount) : null;
    } catch {
      return null;
    }
  });
  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'user'>(() => {
    if (typeof window === 'undefined') return 'admin';
    const persisted = readPersistedAdminSession();
    if (persisted.authenticated) return persisted.viewMode;
    return safeSessionGet('asiaflix_admin_view_mode') === 'user' ? 'user' : 'admin';
  });
  const [isAdminModeSwitcherOpen, setIsAdminModeSwitcherOpen] = useState<boolean>(false);
  const effectiveAdminUi = isAdminAuthenticated && adminViewMode === 'admin';

  // --- DEMO ACCOUNT SESSION & STRICT SCREEN-PROTECTION BRIDGE ---
  // (demoSession state hoisted beside vipProfile so initial gate effect can read it)

  // Owner Admin Screen-Recording Auto-Unlock Bridge:
  // ONLY verified Owner Admin inside native APK/Desktop gets screen recording unlocked;
  // ALL regular users, Demo accounts, unauthenticated visitors, logouts & focus restores stay strictly protected.
  useEffect(() => {
    const applyProtection = () => {
      const isVerifiedOwner = Boolean(isAdminAuthenticated && adminRole === 'owner' && !demoSession);
      setNativeScreenProtection(!isVerifiedOwner);
    };
    applyProtection();
    const delayedTimer = window.setTimeout(applyProtection, 1000);
    document.addEventListener('visibilitychange', applyProtection);
    window.addEventListener('focus', applyProtection);
    return () => {
      window.clearTimeout(delayedTimer);
      document.removeEventListener('visibilitychange', applyProtection);
      window.removeEventListener('focus', applyProtection);
    };
  }, [isAdminAuthenticated, adminRole, demoSession]);

  // --- TELEGRAM CHANNEL SUBSCRIBER GATE (OWNER/CO-ADMIN & ACTIVE DEMO ACCOUNT BYPASSED) ---
  const [tgGateOpen, setTgGateOpen] = useState<boolean>(false);
  const [tgGateStatus, setTgGateStatus] = useState<string>('idle');
  const [tgGateError, setTgGateError] = useState<string>('');
  const [tgBotUsername, setTgBotUsername] = useState<string>('asiaflix_request_bot');
  const [tgInviteUrl, setTgInviteUrl] = useState<string>('https://t.me/asiaflixprimeofficial');
  const tgRecheckInFlightRef = useRef<boolean>(false);

  const expireDemoSessionNow = useCallback((message?: string) => {
    try {
      document.querySelectorAll('video, audio').forEach((el) => {
        try {
          (el as HTMLMediaElement).pause();
        } catch {}
      });
    } catch {}
    const expiringEmail = (demoSession?.email || '').trim().toLowerCase();
    clearDemoSession();
    setDemoSession(null);
    setVipProfile((prev) => {
      if (prev && (prev.isDemo || (expiringEmail && (prev.contact || '').trim().toLowerCase() === expiringEmail))) {
        clearVipProfile();
        return null;
      }
      return prev;
    });
    setNativeScreenProtection(true);
    setTgGateStatus('demo_expired');
    setTgGateError(message || 'This Demo Account has expired.');
    setTgGateOpen(true);
  }, [demoSession?.email]);

  // Revalidate active Demo Account every 30s and on visibility restore (plus immediate event from stream API)
  useEffect(() => {
    if (!demoSession) return;
    let cancelled = false;
    const validateDemo = async () => {
      if (Date.now() >= demoSession.expiresAt) {
        if (!cancelled) expireDemoSessionNow('This Demo Account has expired.');
        return;
      }
      try {
        const resp = await fetch('/api/demo-auth', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'validate',
            token: demoSession.token,
            deviceId: getOrCreateDeviceInstallId(),
            deviceType: detectClientDeviceType(),
          }),
        });
        const data = (await resp.json().catch(() => null)) as { ok?: boolean; valid?: boolean; code?: string; error?: string } | null;
        if (!cancelled && data && (resp.status === 403 || data.valid === false || data.ok === false)) {
          expireDemoSessionNow(data.error || 'This Demo Account has expired.');
        }
      } catch {
        // Keep active only until local expiry if offline
      }
    };
    void validateDemo();
    const intervalId = window.setInterval(() => {
      void validateDemo();
    }, 30_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void validateDemo();
    };
    const onExpiredEvt = (evt: Event) => {
      const msg = (evt as CustomEvent<{ message?: string }>).detail?.message;
      expireDemoSessionNow(msg);
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('asiaflix-demo-expired', onExpiredEvt);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('asiaflix-demo-expired', onExpiredEvt);
    };
  }, [demoSession, expireDemoSessionNow]);

  const runTelegramGateRecheck = useCallback(async () => {
    if (isAdminAuthenticated || effectiveAdminUi || adminRole === 'owner' || adminRole === 'co_admin') {
      setTgGateOpen(false);
      return;
    }
    if (demoSession && Date.now() < demoSession.expiresAt) {
      setTgGateOpen(false);
      return;
    }
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/install')) {
      return;
    }
    if (!isInstalledApp) {
      return;
    }
    if (tgRecheckInFlightRef.current) return;
    tgRecheckInFlightRef.current = true;
    try {
      const deviceInstallId = getOrCreateDeviceInstallId();
      const deviceType = detectClientDeviceType();
      const email = supabaseUser?.email || '';
      const resp = await fetch('/api/telegram/verify-member', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'recheck',
          deviceId: deviceInstallId,
          deviceInstallId,
          deviceType,
          email,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        enabled?: boolean;
        verified?: boolean;
        status?: string;
        code?: string;
        error?: string;
        verifyToken?: string;
        botUsername?: string;
        channelInviteUrl?: string;
      } | null;
      if (!data) return;
      if (data.botUsername) setTgBotUsername(data.botUsername);
      if (data.channelInviteUrl) setTgInviteUrl(data.channelInviteUrl);
      if (data.verifyToken) saveTgVerifyToken(data.verifyToken);
      if (data.enabled && !data.verified) {
        try {
          document.querySelectorAll('video, audio').forEach((el) => {
            try {
              (el as HTMLMediaElement).pause();
            } catch {}
          });
        } catch {}
        setTgGateStatus(data.status || 'unverified');
        setTgGateError(data.error || '');
        setTgGateOpen(true);
      } else if (data.verified || data.enabled === false) {
        setTgGateOpen(false);
        setTgGateError('');
        setTgGateStatus('verified');
      }
    } catch {
      // Transient network errors should not falsely lock out viewers
    } finally {
      tgRecheckInFlightRef.current = false;
    }
  }, [adminRole, demoSession, effectiveAdminUi, isAdminAuthenticated, isInstalledApp, supabaseUser?.email]);

  useEffect(() => {
    if (isAdminAuthenticated || effectiveAdminUi || (demoSession && Date.now() < demoSession.expiresAt)) {
      setTgGateOpen(false);
      return;
    }
    void runTelegramGateRecheck();
    const intervalId = window.setInterval(() => {
      void runTelegramGateRecheck();
    }, 5 * 60 * 1000);
    const onRecheckRequest = () => {
      void runTelegramGateRecheck();
    };
    window.addEventListener('asiaflix-tg-recheck-request', onRecheckRequest);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('asiaflix-tg-recheck-request', onRecheckRequest);
    };
  }, [demoSession, effectiveAdminUi, isAdminAuthenticated, runTelegramGateRecheck]);

  // --- SMART COOLDOWN CLICK-AD & GLOBAL POPUNDER ENGINE ---
  const rotatingDirectAdUrls = useMemo(() => {
    const candidates = [
      adConfig?.directAdLinkUrl,
      adConfig?.verifyDirectAdUrl1,
      adConfig?.verifyDirectAdUrl2,
      adConfig?.verifyDirectAdUrl3,
    ];
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const raw of candidates) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !seen.has(parsed.href)) {
          seen.add(parsed.href);
          valid.push(parsed.href);
        }
      } catch {
        // Skip invalid URL
      }
    }
    return valid;
  }, [
    adConfig?.directAdLinkUrl,
    adConfig?.verifyDirectAdUrl1,
    adConfig?.verifyDirectAdUrl2,
    adConfig?.verifyDirectAdUrl3,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!adConfig?.enabled || !adConfig?.popunderGlobalMode || isAdminAuthenticated || tgGateOpen) return;
    const isStandalonePwa =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    const isNativeApk = Boolean(
      (window as any).AsiaFlixNative ||
        (window as any).__ASIAFLIX_NATIVE_APK__ ||
        /AsiaFlixNativeAPK/i.test(navigator.userAgent || '')
    );
    if (isStandalonePwa || isNativeApk) return;
    const rawCode = adConfig.popunderScriptCode?.trim() || '';
    if (!rawCode || globalPopunderInjectedRef.current) return;
    if (document.querySelector('[data-afp-popunder="1"]')) {
      globalPopunderInjectedRef.current = true;
      return;
    }
    globalPopunderInjectedRef.current = true;
    try {
      const container = document.createElement('div');
      container.setAttribute('data-afp-popunder', '1');
      container.style.display = 'none';
      const srcMatch = rawCode.match(/<script[^>]+src=["']([^"']+)["']/i);
      const scriptEl = document.createElement('script');
      scriptEl.async = true;
      if (srcMatch?.[1]) {
        const parsed = new URL(srcMatch[1].trim(), window.location.origin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
        scriptEl.src = parsed.href;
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
  }, [adConfig?.enabled, adConfig?.popunderGlobalMode, adConfig?.popunderScriptCode, isAdminAuthenticated, tgGateOpen]);

  // Non-admin anti-theft shield: block Inspect/DevTools/Save/View-Source shortcuts & right-click on video/modal stages
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (isAdminAuthenticated) return;

    const handleBlockedShortcut = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isF12 = e.key === 'F12' || e.keyCode === 123;
      const isDevToolsCombo =
        (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c'));
      const isSourceOrSave = ctrlOrMeta && (key === 'u' || key === 's');
      if (isF12 || isDevToolsCombo || isSourceOrSave) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleStageContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      if (
        target.closest('video, .drm-protected-stage, .afp-app-modal-frame, [data-afp-protect-stage="true"]')
      ) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleBlockedShortcut, true);
    document.addEventListener('contextmenu', handleStageContextMenu, true);
    return () => {
      window.removeEventListener('keydown', handleBlockedShortcut, true);
      document.removeEventListener('contextmenu', handleStageContextMenu, true);
    };
  }, [isAdminAuthenticated]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let isStandalonePwa = false;
    let isNativeApk = false;
    try {
      isStandalonePwa = Boolean(
        window.matchMedia?.('(display-mode: standalone)').matches ||
          window.matchMedia?.('(display-mode: fullscreen)').matches ||
          window.matchMedia?.('(display-mode: minimal-ui)').matches ||
          (window.navigator as { standalone?: boolean }).standalone === true ||
          safeSessionGet('asiaflix_pwa_installed_session') === '1'
      );
      isNativeApk = Boolean(
        (window as any).AsiaFlixNative ||
          (window as any).__ASIAFLIX_NATIVE_APK__ ||
          /AsiaFlixNativeAPK/i.test(navigator.userAgent || '')
      );
    } catch {}
    if (isStandalonePwa || isNativeApk) return;
    if (
      !adConfig?.enabled ||
      !adConfig?.smartClickAdEnabled ||
      isAdminAuthenticated ||
      isAdminOpen ||
      tgGateOpen ||
      rotatingDirectAdUrls.length === 0
    ) {
      return;
    }
    const cooldownMs = Math.max(30, Math.min(600, Number(adConfig.smartClickAdCooldownSec) || 120)) * 1000;
    const maxPerSession = Math.max(1, Math.min(30, Number(adConfig.smartClickAdMaxPerSession) || 8));

    const handleSmartClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      if (
        target.closest('[data-afp-no-click-ad="true"]') ||
        target.closest('video, input, textarea, select, option')
      ) {
        return;
      }
      const meaningful = target.closest(
        'button, a, [role="button"], .afp-cinema-card, [data-drama-card="true"]'
      );
      if (!meaningful) return;

      const lastTs = Number(safeSessionGet('afp_smart_click_last_ts') || '0');
      const count = Number(safeSessionGet('afp_smart_click_count') || '0');
      const now = Date.now();
      if (count >= maxPerSession) return;
      if (lastTs > 0 && now - lastTs < cooldownMs) return;

      const idx = Number(safeSessionGet('afp_smart_click_idx') || '0') % rotatingDirectAdUrls.length;
      const nextUrl = rotatingDirectAdUrls[idx];
      if (!nextUrl) return;

      safeSessionSet('afp_smart_click_last_ts', String(now));
      safeSessionSet('afp_smart_click_count', String(count + 1));
      safeSessionSet('afp_smart_click_idx', String((idx + 1) % rotatingDirectAdUrls.length));

      try {
        persistRestoreSnapshotRef.current();
      } catch {}
      try {
        window.open(nextUrl, '_blank', 'noopener,noreferrer');
      } catch {
        // Ignore popup blocker errors cleanly
      }
    };

    document.addEventListener('click', handleSmartClick, false);
    return () => {
      document.removeEventListener('click', handleSmartClick, false);
    };
  }, [
    adConfig?.enabled,
    adConfig?.smartClickAdEnabled,
    adConfig?.smartClickAdCooldownSec,
    adConfig?.smartClickAdMaxPerSession,
    isAdminAuthenticated,
    isAdminOpen,
    tgGateOpen,
    rotatingDirectAdUrls,
  ]);

  const handleAdminAuthSuccess = (role: 'owner' | 'co_admin' = 'owner', coAdmin?: CoAdminAccount | null) => {
    const normalizedCoAdmin = role === 'co_admin' ? (coAdmin || null) : null;
    setIsAdminAuthenticated(true);
    setAdminRole(role);
    setActiveCoAdmin(normalizedCoAdmin);
    setAdminViewMode('admin');
    safeSessionSet('asiaflix_admin_session', 'true');
    safeSessionSet('asiaflix_admin_role', role);
    if (normalizedCoAdmin) {
      safeSessionSet('asiaflix_coadmin_profile', JSON.stringify(normalizedCoAdmin));
    } else {
      safeSessionRemove('asiaflix_coadmin_profile');
    }
    safeSessionSet('asiaflix_admin_view_mode', 'admin');
    savePersistedAdminSession(role, normalizedCoAdmin, 'admin');
    if (role === 'owner') {
      void markCurrentDeviceAsOwnerExcluded();
      setSuspendedNotice(null);
    }
  };

  const handleAdminAuthLogout = () => {
    setIsAdminAuthenticated(false);
    setAdminRole(null);
    setActiveCoAdmin(null);
    setAdminViewMode('admin');
    setIsAdminModeSwitcherOpen(false);
    safeSessionRemove('asiaflix_admin_session');
    safeSessionRemove('asiaflix_admin_role');
    safeSessionRemove('asiaflix_coadmin_profile');
    safeSessionRemove('asiaflix_admin_unlocked');
    safeSessionRemove('asiaflix_admin_view_mode');
    safeStorageRemove('asiaflix_admin_unlocked');
    clearPersistedAdminSession();
  };

  const handleSwitchAdminViewMode = (nextMode: 'admin' | 'user') => {
    setAdminViewMode(nextMode);
    safeSessionSet('asiaflix_admin_view_mode', nextMode);
    try {
      const raw = safeStorageGet(ADMIN_PERSIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.authenticated) {
          savePersistedAdminSession(
            parsed.role === 'co_admin' ? 'co_admin' : 'owner',
            parsed.coAdmin || null,
            nextMode
          );
        }
      }
    } catch {}
    setIsAdminModeSwitcherOpen(false);
  };

  const handleAdminEntryTrigger = () => {
    if (isAdminAuthenticated) {
      setIsAdminModeSwitcherOpen(true);
    } else {
      setIsAdminOpen(true);
    }
  };

  const handleOpenAdminWithTab = (tab: 'menu' | 'install_controller' | 'app_lock' | 'users' | 'trending' | 'weekend' | 'banners' | 'new_drama' | 'subtitles' | 'edits' | 'migrator' | 'broadcast' | 'sheets' | 'supabase' | 'ads' | 'security') => {
    setAdminInitialTab(tab);
    setIsAdminOpen(true);
  };

  const handleVerifyMasterLockPin = async (pinOverride?: string) => {
    const candidate = (pinOverride ?? lockPinInput).trim();
    if (candidate.length < 4 || candidate.length > 6 || lockPinChecking) return;
    setLockPinChecking(true);
    setLockPinError('');
    try {
      const ok = await verifyAppLockPin(candidate);
      if (ok) {
        setAppLockUnlockedInSession(true);
        appLockState.unlockSession();
        setLockPinInput('');
        setLockPinError('');
      } else {
        setLockPinError('Incorrect Master PIN. Please try again.');
        setLockPinInput('');
      }
    } finally {
      setLockPinChecking(false);
    }
  };

  const handleUpdateDramasCuration = (updatedDramas: DramaItem[]) => {
    setDramas(updatedDramas);
    safeStorageSet('asiaflix_curated_dramas_v4', JSON.stringify(updatedDramas));
    saveCachedCatalog(updatedDramas);
  };

  // Persistent storage effects
  useEffect(() => {
    safeStorageSet('asiaflix_hero_banners_v5', JSON.stringify(heroBanners));
  }, [heroBanners]);

  useEffect(() => {
    safeStorageSet('asiaflix_weekend_settings_v2', JSON.stringify(weekendSettings));
    if (weekendSettings.noticeText) {
      setMarqueeText(weekendSettings.noticeText);
    }
  }, [weekendSettings]);

  useEffect(() => {
    safeStorageSet('asiaflix_watchlist_v3', JSON.stringify(watchlist));
    if (supabaseUser?.email) {
      saveUserWatchlistToSupabase(supabaseUser.email, watchlist, watchedEpisodesMap, readNotifIdsRef.current);
    }
  }, [watchlist, supabaseUser?.email]);

  useEffect(() => {
    safeStorageSet('asiaflix_watched_episodes_v3', JSON.stringify(watchedEpisodesMap));
    if (supabaseUser?.email) {
      saveUserWatchlistToSupabase(supabaseUser.email, watchlist, watchedEpisodesMap, readNotifIdsRef.current);
    }
  }, [watchedEpisodesMap, supabaseUser?.email]);

  useEffect(() => {
    safeStorageSet('asiaflix_notifications', JSON.stringify(notifications));
  }, [notifications]);

  // Immediately mark notifications as read & sync to localStorage + Supabase when NotificationDrawer opens
  useEffect(() => {
    if (isNotificationsOpen && notifications.some((n) => !n.isRead)) {
      markNotificationIdsAsRead(notifications.map((n) => n.id));
    }
  }, [isNotificationsOpen, notifications]);

  useEffect(() => {
    safeStorageSet('asiaflix_google_sheet_url_v4', googleSheetUrl);
  }, [googleSheetUrl]);

  useEffect(() => {
    safeStorageSet('asiaflix_telegram_bot_settings_v1', JSON.stringify(telegramBotSettings));
  }, [telegramBotSettings]);

  // Guarded optional client-side getUpdates Vault responder (ONLY runs if Admin saved a runtime bot token & polling is active)
  useEffect(() => {
    const activeToken = (telegramBotSettings.streamBotToken || telegramBotSettings.botToken || '').trim();
    if (!/^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(activeToken)) return;

    let cancelled = false;
    let inFlight = false;

    const pollVaultUpdates = async () => {
      if (cancelled || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const lastOffset = Number(safeStorageGet('asiaflix_tg_vault_last_update_id') || '0') || 0;
        const allowed = encodeURIComponent(
          JSON.stringify(['message', 'edited_message', 'channel_post', 'edited_channel_post'])
        );
        const resp = await fetch(
          `https://api.telegram.org/bot${activeToken}/getUpdates?limit=20&offset=${lastOffset}&allowed_updates=${allowed}`
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          result?: Array<Record<string, unknown>>;
        };
        if (!data.ok || !Array.isArray(data.result) || data.result.length === 0) return;

        let maxUpdateId = lastOffset;
        const repliedSet = new Set<number>(
          (() => {
            try {
              const raw = localStorage.getItem('asiaflix_tg_vault_replied_updates_v1');
              const arr = raw ? JSON.parse(raw) : [];
              return Array.isArray(arr) ? arr : [];
            } catch {
              return [];
            }
          })()
        );
        const addedEntries: Array<Record<string, unknown>> = [];

        for (const upd of data.result) {
          const updateId = typeof upd.update_id === 'number' ? upd.update_id : 0;
          if (updateId >= maxUpdateId) maxUpdateId = updateId + 1;
          const isChannelPost = Boolean(upd.channel_post || upd.edited_channel_post);
          const msg = (
            upd.message ||
            upd.edited_message ||
            upd.channel_post ||
            upd.edited_channel_post
          ) as Record<string, unknown> | undefined;
          if (!msg) continue;

          const fromObj = (msg.from || {}) as Record<string, unknown>;
          const caption = typeof msg.caption === 'string' ? msg.caption.trim() : '';
          const txt = typeof msg.text === 'string' ? msg.text.trim() : '';
          if (fromObj.is_bot === true || caption.startsWith('🔒 Vault Code:') || txt.startsWith('🔒 Vault Code:')) {
            continue;
          }

          const vid = msg.video as Record<string, unknown> | undefined;
          const aud = msg.audio as Record<string, unknown> | undefined;
          const voice = msg.voice as Record<string, unknown> | undefined;
          const doc = msg.document as Record<string, unknown> | undefined;
          let media: {
            kind: 'Video' | 'Audio' | 'Voice' | 'Document';
            fileId: string;
            fileName: string;
            fileSize: number;
            mimeType: string;
          } | null = null;

          if (vid && typeof vid.file_id === 'string') {
            media = {
              kind: 'Video',
              fileId: vid.file_id,
              fileName: typeof vid.file_name === 'string' ? vid.file_name : 'video.mp4',
              fileSize: typeof vid.file_size === 'number' ? vid.file_size : 0,
              mimeType: typeof vid.mime_type === 'string' ? vid.mime_type : 'video/mp4',
            };
          } else if (aud && typeof aud.file_id === 'string') {
            media = {
              kind: 'Audio',
              fileId: aud.file_id,
              fileName: typeof aud.file_name === 'string' ? aud.file_name : 'audio.mp3',
              fileSize: typeof aud.file_size === 'number' ? aud.file_size : 0,
              mimeType: typeof aud.mime_type === 'string' ? aud.mime_type : 'audio/mpeg',
            };
          } else if (voice && typeof voice.file_id === 'string') {
            media = {
              kind: 'Voice',
              fileId: voice.file_id,
              fileName: 'voice-dub.ogg',
              fileSize: typeof voice.file_size === 'number' ? voice.file_size : 0,
              mimeType: typeof voice.mime_type === 'string' ? voice.mime_type : 'audio/ogg',
            };
          } else if (doc && typeof doc.file_id === 'string') {
            const fn = typeof doc.file_name === 'string' ? doc.file_name : '';
            const mt = typeof doc.mime_type === 'string' ? doc.mime_type.toLowerCase() : '';
            if (mt.startsWith('video/') || mt.startsWith('audio/') || /\.(mp4|mkv|webm|mov|mp3|m4a|wav|ogg|aac)$/i.test(fn)) {
              media = {
                kind: 'Document',
                fileId: doc.file_id,
                fileName: fn || 'media.mp4',
                fileSize: typeof doc.file_size === 'number' ? doc.file_size : 0,
                mimeType: mt,
              };
            }
          }
          if (!media) continue;

          const epNum = extractEpisodeNumberFromMediaText(`${media.fileName} ${caption}`);
          const mediaKindForHash =
            media.kind === 'Audio' || media.kind === 'Voice' || media.mimeType.startsWith('audio/') ? 'audio' : 'video';
          const vaultCode = maskFilenameToVaultCode(media.fileName, media.fileId, mediaKindForHash, epNum);

          const chatObj = (msg.chat || {}) as Record<string, unknown>;
          const fwdOrigin = (msg.forward_origin || {}) as Record<string, unknown>;
          const fwdOriginChat = (fwdOrigin.chat || {}) as Record<string, unknown>;
          const fwdOriginSenderChat = (fwdOrigin.sender_chat || {}) as Record<string, unknown>;
          const fwdLegacyChat = (msg.forward_from_chat || {}) as Record<string, unknown>;
          const rawChanUser =
            (typeof fwdOriginChat.username === 'string' && fwdOriginChat.username.trim()) ||
            (typeof fwdOriginSenderChat.username === 'string' && fwdOriginSenderChat.username.trim()) ||
            (typeof fwdLegacyChat.username === 'string' && fwdLegacyChat.username.trim()) ||
            (isChannelPost && typeof chatObj.username === 'string' ? chatObj.username.trim() : '') ||
            '';
          const cleanChanUser = rawChanUser.replace(/^@/, '').trim();
          const fwdMsgId =
            (typeof fwdOrigin.message_id === 'number' && fwdOrigin.message_id) ||
            (typeof msg.forward_from_message_id === 'number' && msg.forward_from_message_id) ||
            (isChannelPost && typeof msg.message_id === 'number' ? msg.message_id : 0);

          const hasChannelFallback = /^[A-Za-z0-9_]{3,64}$/.test(cleanChanUser) && fwdMsgId > 0;
          const vcode = encodeTelegramVaultCode({
            f: media.fileId,
            ...(hasChannelFallback ? { c: cleanChanUser, m: fwdMsgId } : {}),
            ...(media.fileSize > 0 ? { s: media.fileSize } : {}),
          });
          const vaultStreamUrl = `${OFFICIAL_SITE_URL}/?vcode=${encodeURIComponent(vcode)}`;
          const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
          const msgIdNum = typeof msg.message_id === 'number' ? msg.message_id : 0;
          const sizeMb = media.fileSize > 0 ? `${(media.fileSize / (1024 * 1024)).toFixed(2)} MB` : 'Stream Ready';

          addedEntries.push({
            updateId,
            messageId: msgIdNum,
            chatId: chatIdStr,
            vaultCode,
            kind: media.kind,
            epNum,
            fileSizeMb: sizeMb,
            hasChannelFallback,
            vcode,
            vaultStreamUrl,
            receivedAt: Date.now(),
          });

          if (chatIdStr && !repliedSet.has(updateId)) {
            repliedSet.add(updateId);
            let maskedMsgId: number | undefined;
            if (!isChannelPost) {
              const sendMethod =
                media.kind === 'Video'
                  ? 'sendVideo'
                  : media.kind === 'Audio'
                  ? 'sendAudio'
                  : media.kind === 'Voice'
                  ? 'sendVoice'
                  : 'sendDocument';
              const mediaField =
                media.kind === 'Video'
                  ? 'video'
                  : media.kind === 'Audio'
                  ? 'audio'
                  : media.kind === 'Voice'
                  ? 'voice'
                  : 'document';
              try {
                const cpResp = await fetch(`https://api.telegram.org/bot${activeToken}/${sendMethod}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    chat_id: chatIdStr,
                    [mediaField]: media.fileId,
                    caption: `🔒 Vault Code: ${vaultCode}`,
                    disable_notification: true,
                    ...(media.kind === 'Video' ? { supports_streaming: true } : {}),
                  }),
                });
                const cpJson = (await cpResp.json().catch(() => ({}))) as {
                  ok?: boolean;
                  result?: { message_id?: number };
                };
                if (cpJson.ok && typeof cpJson.result?.message_id === 'number') {
                  maskedMsgId = cpJson.result.message_id;
                }
              } catch {}
            }
            const replyLines = [
              `🔒 <b>AsiaFlix Vault Code:</b> <code>${vaultCode}</code>`,
              `🎞 <b>Type:</b> ${media.kind} • ${sizeMb} • Ep ${epNum}`,
              '',
              `<b>Copy &amp; Paste into Google Sheet:</b>`,
              `<code>Ep ${epNum} = ${vaultStreamUrl}</code>`,
              `<code>HD${epNum} = ${vaultStreamUrl}</code>`,
              `<code>FD${epNum} = ${vaultStreamUrl}</code>`,
              `<code>AD${epNum} = ${vaultStreamUrl}</code>`,
            ].join('\n');
            try {
              await fetch(`https://api.telegram.org/bot${activeToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chat_id: chatIdStr,
                  text: replyLines,
                  parse_mode: 'HTML',
                  disable_web_page_preview: true,
                  ...(maskedMsgId || msgIdNum ? { reply_to_message_id: maskedMsgId || msgIdNum } : {}),
                }),
              });
            } catch {}
          }
        }

        if (maxUpdateId > lastOffset) {
          safeStorageSet('asiaflix_tg_vault_last_update_id', String(maxUpdateId));
        }
        safeStorageSet('asiaflix_tg_vault_replied_updates_v1', JSON.stringify(Array.from(repliedSet).slice(-120)));

        if (addedEntries.length > 0) {
          try {
            const rawPrev = safeStorageGet('asiaflix_tg_vault_inbox_v1');
            const prev = rawPrev ? (JSON.parse(rawPrev) as Array<{ vcode?: string }>) : [];
            const seen = new Set(Array.isArray(prev) ? prev.map((x) => x.vcode) : []);
            const merged = [...addedEntries.filter((x) => !seen.has(x.vcode as string)).reverse(), ...(Array.isArray(prev) ? prev : [])].slice(0, 30);
            safeStorageSet('asiaflix_tg_vault_inbox_v1', JSON.stringify(merged));
            window.dispatchEvent(new CustomEvent('asiaflix-vault-inbox-updated'));
          } catch {}
        }
      } catch {
        // silent fail when offline or webhook-bound
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(pollVaultUpdates, 45000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [telegramBotSettings.botToken, telegramBotSettings.streamBotToken]);

  useEffect(() => {
    safeStorageSet('asiaflix_catalog_layout_mode_v1', catalogLayoutMode);
  }, [catalogLayoutMode]);

  // Auto-resolve /watch/:slug[/ep-:epNum] & ?app_mode=1&series=... & pending localStorage deep links inside Installed App
  useEffect(() => {
    dramasRef.current = dramas;

    // Strictly block auto-opening player or home streams on regular web browsers
    if (!isInstalledApp) return;

    const pending = pendingDeepLinkRef.current;

    if (pending && dramas.length > 0) {
      if (pending.vcode) {
        pendingDeepLinkRef.current = null;
        const matchedVcodeDrama = dramas.find(
          (d) =>
            d.movieStreamLink?.includes(pending.vcode!) ||
            d.movieFanDubStreamLink?.includes(pending.vcode!) ||
            d.movieEngSubStreamLink?.includes(pending.vcode!) ||
            d.episodes?.some(
              (ep) =>
                ep.streamLink?.includes(pending.vcode!) ||
                ep.hindiFanDubStreamLink?.includes(pending.vcode!) ||
                ep.engSubStreamLink?.includes(pending.vcode!)
            )
        );
        if (matchedVcodeDrama) {
          const epMatch = matchedVcodeDrama.episodes?.find(
            (ep) =>
              ep.streamLink?.includes(pending.vcode!) ||
              ep.hindiFanDubStreamLink?.includes(pending.vcode!) ||
              ep.engSubStreamLink?.includes(pending.vcode!)
          );
          const epNumResolved =
            typeof epMatch?.episodeNumber === 'number' ? epMatch.episodeNumber : 1;
          setDeepLinkEpisode(epNumResolved);
          setSelectedDrama(matchedVcodeDrama);
          updateClientShareMetaTags(matchedVcodeDrama, epNumResolved);
        } else {
          const vaultStreamUrl = `${OFFICIAL_SITE_URL}/?vcode=${encodeURIComponent(pending.vcode)}`;
          const fallbackPoster = dramas[0]?.backdrop || dramas[0]?.poster || '/pwa-512x512.png';
          const syntheticDrama: DramaItem = {
            id: `vcode-${pending.vcode.slice(0, 14)}`,
            title: 'AsiaFlix Vault Stream',
            category: 'K-Drama',
            releaseYear: new Date().getFullYear(),
            rating: 9.2,
            status: 'Completed (Full Series)',
            defaultAudio: 'Hindi Dubbed',
            availableAudios: ['Hindi Dubbed'],
            poster: fallbackPoster,
            backdrop: fallbackPoster,
            synopsis: 'Direct AsiaFlix Prime encrypted stream playback.',
            tags: ['VIP Stream'],
            cast: [],
            scheduleInfo: 'Now Streaming',
            telegramUrl: 'https://t.me/+grgdiwbNL6owZWE1',
            qualityBadge: '1080p FHD',
            episodes: [],
            isMovie: true,
            movieStreamLink: vaultStreamUrl,
          };
          setDeepLinkEpisode(1);
          setSelectedDrama(syntheticDrama);
        }
        return;
      }
      if (pending.clipId) {
        pendingDeepLinkRef.current = null;
        setInitialClipId(pending.clipId === 'reels' ? null : pending.clipId);
        setIsClipsOpen(true);
        return;
      }
      if (pending.musicId) {
        pendingDeepLinkRef.current = null;
        const allMvs = dramas.flatMap((d) => d.musicVideos || []);
        const matchedMv =
          allMvs.find(
            (mv) =>
              mv.id === pending.musicId ||
              createDramaSlug({ title: mv.songTitle || mv.dramaTitle }) === pending.musicId?.toLowerCase()
          ) || null;
        setInitialMusicVideo(matchedMv);
        setIsMusicOpen(true);
        return;
      }
      const matched = pending.slug ? findDramaBySlug(dramas, pending.slug) : undefined;
      if (matched) {
        pendingDeepLinkRef.current = null;
        clearPendingDeepLinkFromStorage();
        const isMatchedMovie = isMovieContent(matched);
        const targetEp =
          pending.epNum && pending.epNum > 0
            ? pending.epNum
            : isMatchedMovie ||
                pending.isFullMovie ||
                (typeof window !== 'undefined' && window.location.search.includes('app_mode=1'))
              ? 1
              : null;
        setDeepLinkEpisode(targetEp);
        setDeepLinkTime(pending.t ?? null);
        setDeepLinkParty(pending.party ?? null);
        setDeepLinkTrack(pending.track ?? null);
        setSelectedDrama(matched);
        updateClientShareMetaTags(matched, isMatchedMovie ? null : targetEp);
        if (!checkIsInstallRoute() && !isHandlingPopStateRef.current) {
          const canonicalPath = getDramaWatchPath(matched, isMatchedMovie ? null : targetEp);
          if (window.location.pathname !== canonicalPath || window.location.search.includes('app_mode=1')) {
            safeHistoryReplaceState(
              { dramaSlug: createDramaSlug(matched), epNum: isMatchedMovie ? null : targetEp },
              '',
              canonicalPath
            );
          }
        }
        return;
      }
    }

    if (selectedDrama) {
      const updatedSelected = dramas.find((d) => d.id === selectedDrama.id);
      if (updatedSelected && updatedSelected !== selectedDrama) {
        setSelectedDrama(updatedSelected);
      }
    }
  }, [dramas, isInstalledApp]);

  const hasPushedModalHistoryRef = useRef<boolean>(false);

  // Push lightweight history sentinel whenever an in-app overlay opens so Hardware Back closes it cleanly
  useEffect(() => {
    const hasOverlayOpen =
      isAdminOpen ||
      isMusicOpen ||
      isAiChatOpen ||
      isClipsOpen ||
      isProfileModalOpen ||
      isWatchlistOpen ||
      isInstantSearchOpen ||
      isAppDrawerOpen ||
      isNotificationsOpen ||
      isSupportOpen ||
      isRequestOpen ||
      isArcadeOpen ||
      isAsiaFlixUseOpen;

    if (!checkIsInstallRoute() && hasOverlayOpen && !selectedDrama && !hasPushedModalHistoryRef.current && !isHandlingPopStateRef.current) {
      hasPushedModalHistoryRef.current = true;
      safeHistoryPushState({ asiaflixOverlay: true }, '', window.location.pathname + window.location.search);
    } else if (!hasOverlayOpen) {
      hasPushedModalHistoryRef.current = false;
    }
  }, [
    selectedDrama,
    isAdminOpen,
    isMusicOpen,
    isAiChatOpen,
    isClipsOpen,
    isProfileModalOpen,
    isWatchlistOpen,
    isInstantSearchOpen,
    isAppDrawerOpen,
    isNotificationsOpen,
    isSupportOpen,
    isRequestOpen,
    isArcadeOpen,
    isAsiaFlixUseOpen,
  ]);

  // Handle Browser / Android Hardware Back Button cleanly across modals & /watch/... routes
  useEffect(() => {
    const handlePopState = () => {
      isHandlingPopStateRef.current = true;
      setIsInstallPage(checkIsInstallRoute());

      const finishTick = () => {
        window.setTimeout(() => {
          isHandlingPopStateRef.current = false;
        }, 0);
      };

      // Priority 1: Close top-most open modal/drawer without exiting the app
      if (isAdminOpen) {
        setIsAdminOpen(false);
        finishTick();
        return;
      }
      if (isInstantSearchOpen) {
        setIsInstantSearchOpen(false);
        setActiveAppTab('home');
        finishTick();
        return;
      }
      if (isNotificationsOpen) {
        setIsNotificationsOpen(false);
        finishTick();
        return;
      }
      if (isSupportOpen) {
        setIsSupportOpen(false);
        finishTick();
        return;
      }
      if (isRequestOpen) {
        setIsRequestOpen(false);
        finishTick();
        return;
      }
      if (isArcadeOpen) {
        setIsArcadeOpen(false);
        finishTick();
        return;
      }
      if (isAsiaFlixUseOpen) {
        setIsAsiaFlixUseOpen(false);
        finishTick();
        return;
      }
      if (isAppDrawerOpen) {
        setIsAppDrawerOpen(false);
        finishTick();
        return;
      }
      if (isWatchlistOpen) {
        setIsWatchlistOpen(false);
        setActiveAppTab('home');
        finishTick();
        return;
      }
      if (isAiChatOpen) {
        setIsAiChatOpen(false);
        finishTick();
        return;
      }
      if (isMusicOpen) {
        setIsMusicOpen(false);
        setInitialMusicVideo(null);
        setActiveAppTab('home');
        finishTick();
        return;
      }
      if (isClipsOpen) {
        setIsClipsOpen(false);
        setInitialClipId(null);
        setActiveAppTab('home');
        finishTick();
        return;
      }
      if (isProfileModalOpen || isFirstTimeProfileGateOpen) {
        setIsProfileModalOpen(false);
        setIsFirstTimeProfileGateOpen(false);
        setActiveAppTab('home');
        finishTick();
        return;
      }

      const parsed = parseDeepLinkFromLocation();
      if (!parsed) {
        pendingDeepLinkRef.current = null;
        setIsMiniPlayer(false);
        setDeepLinkEpisode(null);
        setDeepLinkTime(null);
        setDeepLinkParty(null);
        setDeepLinkTrack(null);
        setSelectedDrama(null);
        setActiveAppTab('home');
        updateClientShareMetaTags(null, null);
      } else if (parsed.clipId) {
        pendingDeepLinkRef.current = null;
        setInitialClipId(parsed.clipId === 'reels' ? null : parsed.clipId);
        setIsClipsOpen(true);
      } else if (parsed.musicId) {
        pendingDeepLinkRef.current = null;
        const allMvs = dramasRef.current.flatMap((d) => d.musicVideos || []);
        const matchedMv =
          allMvs.find(
            (mv) =>
              mv.id === parsed.musicId ||
              createDramaSlug({ title: mv.songTitle || mv.dramaTitle }) === parsed.musicId?.toLowerCase()
          ) || null;
        setInitialMusicVideo(matchedMv);
        setIsMusicOpen(true);
      } else {
        const matched = parsed.slug ? findDramaBySlug(dramasRef.current, parsed.slug) : undefined;
        if (matched) {
          pendingDeepLinkRef.current = null;
          setIsMiniPlayer(false);
          setSelectedDrama(matched);
          setDeepLinkEpisode(parsed.epNum);
          setDeepLinkTime(parsed.t ?? null);
          setDeepLinkParty(parsed.party ?? null);
          setDeepLinkTrack(parsed.track ?? null);
          updateClientShareMetaTags(matched, parsed.epNum);
        } else {
          pendingDeepLinkRef.current = parsed;
        }
      }
      finishTick();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    isAdminOpen,
    isInstantSearchOpen,
    isNotificationsOpen,
    isSupportOpen,
    isRequestOpen,
    isArcadeOpen,
    isAsiaFlixUseOpen,
    isAppDrawerOpen,
    isWatchlistOpen,
    isMusicOpen,
    isAiChatOpen,
    isClipsOpen,
    isProfileModalOpen,
    isFirstTimeProfileGateOpen,
  ]);

  // Global Admin Shortcut (Ctrl+Shift+A or Alt+A)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) || (e.altKey && (e.key === 'a' || e.key === 'A'))) {
        e.preventDefault();
        setIsAdminOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Dual-Mode Viewport Engine:
  // - Installed App Mode (isInstalledApp): Always use native responsive viewport + pinch-zoom lock across Phone, Tablet & Laptop App
  // - Website Mode (!isInstalledApp): Keep 100% exact Laptop layout (1360px scaling) on Home Page & switch only on mobile DramaDetailModal
  useEffect(() => {
    const viewportMeta = document.querySelector('meta[name="viewport"]');
    const isMobileModalOpen = Boolean(
      selectedDrama &&
        !isMiniPlayer &&
        (window.innerWidth < 1024 ||
          (window.screen && window.screen.width < 1024) ||
          /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent))
    );

    const applyViewportAndScale = () => {
      if (isInstalledApp) {
        document.documentElement.classList.add('installed-app-mode');
        if (viewportMeta) {
          viewportMeta.setAttribute(
            'content',
            'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover'
          );
        }
        document.body.style.minWidth = '0px';
        (document.documentElement.style as any).zoom = '1';
      } else {
        document.documentElement.classList.remove('installed-app-mode');
        if (viewportMeta) {
          viewportMeta.setAttribute(
            'content',
            'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=2.0, user-scalable=yes, viewport-fit=cover'
          );
        }
        document.body.style.minWidth = '0px';
        (document.documentElement.style as any).zoom = '1';
      }
    };

    applyViewportAndScale();
    window.addEventListener('resize', applyViewportAndScale);
    return () => {
      window.removeEventListener('resize', applyViewportAndScale);
    };
  }, [selectedDrama, isMiniPlayer, isInstalledApp]);

  // Initial sync: Restore cloud watchlist & read notifications if user is logged in, then sync catalog & notifications
  useEffect(() => {
    const savedUserStr = safeStorageGet('asiaflix_logged_in_user_v1');
    if (savedUserStr) {
      try {
        const savedUser = JSON.parse(savedUserStr);
        if (savedUser && savedUser.email) {
          syncUserAccountWithSupabase(savedUser.email, undefined, 'fetch').then((res) => {
            if (res.success) {
              if (res.watchlist && res.watchlist.length > 0) {
                setWatchlist(res.watchlist);
              }
              if (res.watchedEpisodesMap && Object.keys(res.watchedEpisodesMap).length > 0) {
                setWatchedEpisodesMap(res.watchedEpisodesMap);
              }
              if (res.readNotifIds && res.readNotifIds.length > 0) {
                const mergedReadIds = Array.from(new Set([...readNotifIdsRef.current, ...res.readNotifIds]));
                readNotifIdsRef.current = mergedReadIds;
                setReadNotifIds(mergedReadIds);
                safeStorageSet('asiaflix_read_notif_ids_v1', JSON.stringify(mergedReadIds));
                setNotifications((prev) => applyReadStateToNotifs(prev, mergedReadIds));
              }
            }
          });
          void hydrateOttCloudSync(savedUser.email);
        }
      } catch (e) {
        console.warn('Error restoring user session:', e);
      }
    } else {
      // Also check native Supabase auth session if present
      getActiveSupabaseUser().then((u) => {
        if (u && u.email) {
          const userObj = { id: u.id, email: u.email };
          setSupabaseUser(userObj);
          supabaseUserRef.current = userObj;
          safeStorageSet('asiaflix_logged_in_user_v1', JSON.stringify(userObj));
          void resolveAdminAccessByEmail(u.email).then((access) => {
            if (access.isAdmin && access.adminRole) {
              handleAdminAuthSuccess(access.adminRole, access.coAdminProfile);
            }
          });
          syncUserAccountWithSupabase(u.email, undefined, 'fetch').then((res) => {
            if (res.success && res.readNotifIds && res.readNotifIds.length > 0) {
              const mergedReadIds = Array.from(new Set([...readNotifIdsRef.current, ...res.readNotifIds]));
              readNotifIdsRef.current = mergedReadIds;
              setReadNotifIds(mergedReadIds);
              safeStorageSet('asiaflix_read_notif_ids_v1', JSON.stringify(mergedReadIds));
              setNotifications((prev) => applyReadStateToNotifs(prev, mergedReadIds));
            }
          });
          void hydrateOttCloudSync(u.email);
        }
      });
    }

    // Sync Admin / Co-Admin auth session unconditionally if an active Supabase session exists
    getActiveSupabaseUser().then((u) => {
      if (!u?.email) return;
      if (isOwnerAdminEmail(u.email)) {
        handleAdminAuthSuccess('owner', null);
        return;
      }
      void resolveAdminAccessByEmail(u.email).then((access) => {
        if (access.isAdmin && access.adminRole) {
          handleAdminAuthSuccess(access.adminRole, access.coAdminProfile);
        }
      });
    });

    // Log session app_open once per tab/app launch
    try {
      if (sessionStorage.getItem('asiaflix_app_open_logged_v1') !== '1') {
        sessionStorage.setItem('asiaflix_app_open_logged_v1', '1');
        const activeProf = loadVipProfile();
        void logUserInAppActivity({
          userId: activeProf?.id,
          activityType: 'app_open',
          title: detectInstalledAppMode() ? 'Opened Installed App' : 'Opened Web Portal',
          details: window.location.pathname || '/',
        });
      }
    } catch {
      // ignore sessionStorage restrictions
    }

    void hydratePosterMirrorCache();
    syncCatalogAndNotifs();
  }, []);

  // Keep Supabase app_users directory synced for current profile / installed device
  useEffect(() => {
    const firstName = vipProfile?.name ? vipProfile.name.trim().split(/\s+/)[0] : undefined;
    const lastName = vipProfile?.name ? vipProfile.name.trim().split(/\s+/).slice(1).join(' ') : undefined;
    void syncAppUserProfileToSupabase({
      userId: vipProfile?.id,
      email: vipProfile?.contact,
      username: vipProfile?.username,
      firstName,
      lastName,
      name: vipProfile?.name,
      dob: vipProfile?.dob,
      avatar: vipProfile?.avatar,
      isInstalled: isInstalledApp || isAlreadyInstalledDevice,
      totalWatchMinutes: vipStats.totalMinutes,
    });
    if (vipProfile?.contact && isOwnerAdminEmail(vipProfile.contact)) {
      void markCurrentDeviceAsOwnerExcluded();
      setSuspendedNotice(null);
      return;
    }
    if (vipProfile?.name || vipProfile?.contact || vipProfile?.username) {
      void syncInstalledDeviceUserIdentity({
        name: vipProfile?.name,
        username: vipProfile?.username,
        email: vipProfile?.contact,
      });
    }
    let alive = true;
    void checkIfCurrentDeviceOrUserSuspended(vipProfile?.contact).then((res) => {
      if (!alive) return;
      if (res.suspended) {
        setSuspendedNotice({ suspended: true, reason: res.reason });
      } else {
        setSuspendedNotice(null);
      }
    });
    return () => {
      alive = false;
    };
  }, [
    vipProfile?.id,
    vipProfile?.contact,
    vipProfile?.username,
    vipProfile?.name,
    vipProfile?.dob,
    vipProfile?.avatar,
    isInstalledApp,
    isAlreadyInstalledDevice,
    vipStats.totalMinutes,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMirrorUpdated = () => setMirrorVaultTick((n) => n + 1);
    window.addEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
    return () => window.removeEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
  }, []);

  // Background catalog mass-mirroring paused on initial load to avoid choking device bandwidth.

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFullscreen = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      setIsNativeFullscreen(Boolean(fsEl));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  // Register background Service Worker & auto-request OS notification permission on first interaction
  useEffect(() => {
    try {
      const isNativeApk = Boolean(
        (window as any).AsiaFlixNative ||
          (window as any).__ASIAFLIX_NATIVE_APK__ ||
          /AsiaFlixNativeAPK/i.test(navigator.userAgent || '')
      );
      if (isNativeApk && 'serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations?.().then((regs) => {
          regs.forEach((reg) => {
            try {
              (reg.active || reg.waiting || reg.installing)?.postMessage({ type: 'DISABLE_SW_NOTIFS' });
            } catch {}
          });
        }).catch(() => {});
        try {
          navigator.serviceWorker.controller?.postMessage({ type: 'DISABLE_SW_NOTIFS' });
        } catch {}
        registerServiceWorker();
        return;
      }
    } catch {}

    registerServiceWorker();

    try {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'default') return;
    } catch {
      return;
    }

    const handleFirstInteraction = () => {
      window.removeEventListener('click', handleFirstInteraction, true);
      window.removeEventListener('touchstart', handleFirstInteraction, true);
      try {
        if ('Notification' in window && Notification.permission === 'default') {
          requestBrowserNotificationPermission();
        }
      } catch {
        // ignore restricted WebView Notification API
      }
    };

    window.addEventListener('click', handleFirstInteraction, { capture: true, once: true });
    window.addEventListener('touchstart', handleFirstInteraction, { capture: true, once: true });

    return () => {
      window.removeEventListener('click', handleFirstInteraction, true);
      window.removeEventListener('touchstart', handleFirstInteraction, true);
    };
  }, []);

  // Part 4: Persist & restore navigation/playback state across ad tab switches / reloads (60-min TTL)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saveRestoreSnapshot = () => {
      try {
        const snapshot = JSON.stringify({
          dramaId: selectedDrama?.id || null,
          epNum: deepLinkEpisode ?? null,
          track: deepLinkTrack ?? null,
          timeSec: deepLinkTime ?? 0,
          selectedCategory,
          activeAppTab,
          scrollY: window.scrollY || 0,
          ts: Date.now(),
        });
        safeSessionSet('afp_restore_state_v1', snapshot);
        safeStorageSet('afp_restore_state_v1', snapshot);
      } catch {}
    };
    persistRestoreSnapshotRef.current = saveRestoreSnapshot;
    saveRestoreSnapshot();
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') saveRestoreSnapshot();
    };
    window.addEventListener('pagehide', saveRestoreSnapshot);
    window.addEventListener('blur', saveRestoreSnapshot);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('pagehide', saveRestoreSnapshot);
      window.removeEventListener('blur', saveRestoreSnapshot);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [selectedDrama?.id, deepLinkEpisode, deepLinkTrack, deepLinkTime, selectedCategory, activeAppTab]);

  useEffect(() => {
    if (restoreAppliedRef.current || dramas.length === 0) return;
    restoreAppliedRef.current = true;
    try {
      const hasExplicitDeepLink = Boolean(
        window.location.pathname.startsWith('/watch/') ||
          window.location.search.includes('vcode=') ||
          window.location.search.includes('drama=')
      );
      if (hasExplicitDeepLink) return;
      const raw = safeSessionGet('afp_restore_state_v1') || safeStorageGet('afp_restore_state_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        dramaId?: string | null;
        epNum?: number | null;
        track?: string | null;
        timeSec?: number;
        selectedCategory?: string;
        activeAppTab?: 'home' | 'stream' | 'clips' | 'search' | 'watchlist' | 'profile';
        scrollY?: number;
        ts?: number;
      };
      if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > 60 * 60 * 1000) {
        return;
      }
      if (parsed.activeAppTab) setActiveAppTab(parsed.activeAppTab);
      if (parsed.selectedCategory && parsed.selectedCategory !== 'all') {
        setSelectedCategory(parsed.selectedCategory as DramaCategory | 'all');
      }
      if (parsed.dramaId) {
        const match = dramas.find((d) => d.id === parsed.dramaId);
        if (match) {
          setDeepLinkEpisode(typeof parsed.epNum === 'number' ? parsed.epNum : null);
          if (parsed.track) {
            setDeepLinkTrack(parsed.track as AudioType);
          }
          if (typeof parsed.timeSec === 'number' && parsed.timeSec > 0) {
            setDeepLinkTime(parsed.timeSec);
          }
          setSelectedDrama(match);
          return;
        }
      }
      if (typeof parsed.scrollY === 'number' && parsed.scrollY > 80) {
        window.setTimeout(() => {
          try {
            window.scrollTo({ top: parsed.scrollY || 0, behavior: 'auto' });
          } catch {}
        }, 120);
      }
    } catch {}
  }, [dramas]);

  // Auto-trigger on-screen toast queue & native phone push notification for un-alerted notifications
  useEffect(() => {
    if (notifications.length === 0) return;
    const timer = setTimeout(() => {
      enqueueDeviceAlerts(notifications);
    }, 900);
    return () => clearTimeout(timer);
  }, [notifications, enqueueDeviceAlerts]);

  // Background live sync: check Google Sheet & notifications every 60s + on tab focus/visibility + Realtime INSERT push
  useEffect(() => {
    let lastAdConfigPollMs = Date.now();
    let lastNotifCheckMs = 0;

    const refreshNotificationsQuick = () => {
      const now = Date.now();
      if (now - lastNotifCheckMs < 8_000) return;
      lastNotifCheckMs = now;
      void fetchNotificationsFromSupabase()
        .then((cloudRows) => {
          if (!cloudRows) return;
          const keepCutoff = Date.now() - 14 * 24 * 3600 * 1000;
          let storedSheetRel: ReleaseNotification[] = [];
          try {
            const rawRel = localStorage.getItem('asiaflix_sheet_release_notifs_v1');
            if (rawRel) {
              const parsed = JSON.parse(rawRel);
              if (Array.isArray(parsed)) storedSheetRel = parsed;
            }
          } catch {}
          setNotifications((prev) => {
            const localKeep = prev.filter(
              (n) =>
                n &&
                n.id &&
                (n.id.startsWith('app-update') ||
                  n.id.startsWith('sheet-issue-') ||
                  n.id.startsWith('sheet-fixed-') ||
                  n.id.startsWith('sheet-'))
            );
            const map = new Map<string, ReleaseNotification>();
            [...localKeep, ...storedSheetRel, ...cloudRows].forEach((n) => {
              if (!n || !n.id) return;
              if (n.createdAtMs && n.createdAtMs < keepCutoff) return;
              if (!map.has(n.id)) map.set(n.id, n);
            });
            const merged = applyReadStateToNotifs(
              Array.from(map.values())
                .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
                .slice(0, 30)
            );
            safeStorageSet('asiaflix_notifications', JSON.stringify(merged));
            enqueueDeviceAlerts(merged);
            return merged;
          });
        })
        .catch(() => {});
    };

    const pollInterval = setInterval(() => {
      void fetchGoogleSheetData(undefined, true);
      refreshNotificationsQuick();
      if (Date.now() - lastAdConfigPollMs >= 15 * 60 * 1000) {
        lastAdConfigPollMs = Date.now();
        fetchAdConfigFromSupabase()
          .then((cfg) => {
            const sig = JSON.stringify(cfg);
            if (sig !== lastAdConfigJsonRef.current) {
              lastAdConfigJsonRef.current = sig;
              setAdConfig(cfg);
            }
          })
          .catch(() => {});
      }
    }, 60_000);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshNotificationsQuick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    // Supabase Realtime INSERT subscription for 1-2s instant delivery of Admin broadcasts & episode alerts
    let rtChannel: ReturnType<typeof supabase.channel> | null = null;
    try {
      rtChannel = supabase
        .channel('asiaflix-live-notifs')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'release_notifications' },
          (payload) => {
            const row = payload.new as {
              id?: string;
              heading?: string;
              message?: string;
              created_at?: string;
              is_published?: boolean;
            } | null;
            if (!row || !row.id || row.is_published === false) return;
            if (!row.heading || row.heading.startsWith('__')) return;
            const createdMs = row.created_at ? Date.parse(row.created_at) : Date.now();
            const headingLower = row.heading.toLowerCase();
            const msgLower = (row.message || '').toLowerCase();
            const inferredType: ReleaseNotification['type'] =
              headingLower.includes('issue fixed') || headingLower.includes('✅')
                ? 'fix'
                : headingLower.includes('issue reported') || headingLower.includes('⚠️')
                ? 'issue'
                : headingLower.includes('new added') || headingLower.includes('new series') || headingLower.includes('new movie')
                ? 'new_drama'
                : headingLower.includes('ep ') || headingLower.includes('episode') || msgLower.includes('episode')
                ? 'new_episode'
                : 'announcement';
            const liveNotif: ReleaseNotification = {
              id: row.id,
              title: row.heading,
              message: row.message || '',
              timestamp: 'Just now',
              createdAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
              isRead: false,
              type: inferredType,
            };
            setNotifications((prev) => {
              if (prev.some((n) => n.id === liveNotif.id)) return prev;
              const next = applyReadStateToNotifs([liveNotif, ...prev].slice(0, 30));
              safeStorageSet('asiaflix_notifications', JSON.stringify(next));
              return next;
            });
            enqueueDeviceAlerts([liveNotif]);
          }
        )
        .subscribe();
    } catch {
      // Realtime optional fallback; 60s poll + focus check handles delivery
    }

    return () => {
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      if (rtChannel) {
        try {
          void supabase.removeChannel(rtChannel);
        } catch {}
      }
    };
  }, [enqueueDeviceAlerts]);

  // --- GOOGLE SHEET SYNC STATE ---
  const [sheetSyncState, setSheetSyncState] = useState<{
    isSyncing: boolean;
    lastSyncedCount: number;
    lastSyncedTime: string;
    error?: string;
  }>(() => ({
    isSyncing: false,
    lastSyncedCount: 0,
    lastSyncedTime: 'Ready',
  }));

  const applyBuiltInAudioFallbacks = (list: DramaItem[]): DramaItem[] => {
    const isDeadHfAudio = (u?: string) =>
      Boolean(u && u.toLowerCase().includes('huggingface.co/datasets/asiaflixprime/') && isExternalAudioFileUrl(u));

    let hasFamilyMatters = false;
    const mapped = list.map((d) => {
      if (d.title && d.title.toLowerCase().includes('family matters')) {
        hasFamilyMatters = true;
      }
      const updatedEps = (d.episodes || []).map((ep) => {
        if (
          !isDeadHfAudio(ep.hindiCustomAudioLink) &&
          !isDeadHfAudio(ep.fanDubCustomAudioLink) &&
          !isDeadHfAudio(ep.origCustomAudioLink)
        ) {
          return ep;
        }
        return {
          ...ep,
          hindiCustomAudioLink: isDeadHfAudio(ep.hindiCustomAudioLink) ? undefined : ep.hindiCustomAudioLink,
          fanDubCustomAudioLink: isDeadHfAudio(ep.fanDubCustomAudioLink) ? undefined : ep.fanDubCustomAudioLink,
          origCustomAudioLink: isDeadHfAudio(ep.origCustomAudioLink) ? undefined : ep.origCustomAudioLink,
        };
      });
      return { ...d, episodes: updatedEps };
    });

    if (!hasFamilyMatters) {
      const builtInFamilyMatters = INITIAL_DRAMAS.find((d) =>
        d.title.toLowerCase().includes('family matters')
      );
      if (builtInFamilyMatters) {
        return [...mapped, builtInFamilyMatters];
      }
    }
    return mapped;
  };

  // Merge external items (Google Sheets):
  // Fresh Google Sheet data always takes 1st priority and completely overwrites old cached items.
  const mergePreservingCuratedAndCustom = (incoming: DramaItem[]) => {
    // 1. Get custom dramas from storage (preserve user-created custom dramas)
    const savedCustom = safeStorageGet('asiaflix_custom_dramas');
    let customDramas: DramaItem[] = [];
    if (savedCustom) {
      try {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          customDramas = parsed.filter((p) => p && p.id && typeof p.id === 'string' && p.id.startsWith('custom-'));
        }
      } catch (e) {
        console.error('Error parsing custom dramas:', e);
      }
    }

    const incomingIds = new Set(incoming.map((item) => item.id));
    const filteredCustom = customDramas.filter((c) => !incomingIds.has(c.id));
    const result = applyBuiltInAudioFallbacks(applyAdminSubtitleOverrides([...filteredCustom, ...incoming]));

    const nextSig = result
      .map(
        (d) =>
          `${d.id}:${d.episodes.length}:${d.movieStreamLink || ''}:${d.movieFanDubStreamLink || ''}:${d.movieEngSubStreamLink || ''}:${d.moviePixelDrainUrl || ''}:${d.movieTeraBoxUrl || ''}:${d.movieFileNextUrl || ''}:${d.movieDownloadLinks?.q1080 || ''}:${d.episodes.map((e) => `${e.id}=${e.streamLink || e.hindiFanDubStreamLink || e.engSubStreamLink || ''}:${e.pixelDrainUrl || ''}:${e.teraBoxUrl || ''}:${e.fileNextUrl || ''}:${e.downloadLinks?.q1080 || ''}`).join(',')}:${d.poster}:${d.backdrop || ''}:${d.statusText || ''}:${d.details || ''}:${d.telegramHindi || ''}:${d.telegramFanDub || ''}:${d.telegramOrig || ''}`
      )
      .join('|');
    if (nextSig === lastCatalogSignatureRef.current) {
      return;
    }
    lastCatalogSignatureRef.current = nextSig;

    safeStorageSet('asiaflix_curated_dramas_v4', JSON.stringify(result));
    saveCachedCatalog(result);
    setDramas(result);
  };

  const syncCatalogAndNotifs = async () => {
    const [adRes, , notifRes, sheetRes, sbDramasRes] = await Promise.allSettled([
      withTimeout(fetchAdConfigFromSupabase(), 5000),
      withTimeout(cleanupOldSpamNotificationsFromSupabase(), 5000),
      withTimeout(fetchNotificationsFromSupabase(), 5000),
      withTimeout(fetchGoogleSheetData(), 18000),
      withTimeout(fetchDramasFromSupabase(), 5000),
    ]);

    if (adRes.status === 'fulfilled' && adRes.value) {
      const sig = JSON.stringify(adRes.value);
      if (sig !== lastAdConfigJsonRef.current) {
        lastAdConfigJsonRef.current = sig;
        setAdConfig(adRes.value);
      }
    }

    if (notifRes.status === 'fulfilled' && notifRes.value) {
      const keepCutoff = Date.now() - 14 * 24 * 3600 * 1000;
      let storedSheetRel: ReleaseNotification[] = [];
      try {
        const rawRel = localStorage.getItem('asiaflix_sheet_release_notifs_v1');
        if (rawRel) {
          const parsed = JSON.parse(rawRel);
          if (Array.isArray(parsed)) storedSheetRel = parsed;
        }
      } catch {}
      setNotifications((prev) => {
        const localKeep = prev.filter(
          (n) =>
            n &&
            n.id &&
            (n.id.startsWith('app-update') ||
              n.id.startsWith('sheet-issue-') ||
              n.id.startsWith('sheet-fixed-') ||
              n.id.startsWith('sheet-'))
        );
        const dedup = new Map<string, ReleaseNotification>();
        [...localKeep, ...storedSheetRel, ...(notifRes.value || [])].forEach((n) => {
          if (!n || !n.id) return;
          if (n.createdAtMs && n.createdAtMs < keepCutoff) return;
          if (!dedup.has(n.id)) dedup.set(n.id, n);
        });
        const mergedNotifs = applyReadStateToNotifs(
          Array.from(dedup.values())
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
            .slice(0, 30)
        );
        try {
          localStorage.setItem('asiaflix_notifications', JSON.stringify(mergedNotifs));
        } catch {
          // Ignore storage quota overflow
        }
        return mergedNotifs;
      });
    }

    const sheetSucceeded = sheetRes.status === 'fulfilled' && Boolean(sheetRes.value?.success);
    const hasLoadedDramas = dramasRef.current.length > 0;
    const instantCached = loadCachedCatalog();
    const hasInstantCached = Boolean(instantCached && instantCached.length > 0);
    let hasLegacyCuratedCache = false;
    try {
      const rawCurated = safeStorageGet('asiaflix_curated_dramas_v4');
      if (rawCurated) {
        const parsedCurated = JSON.parse(rawCurated);
        hasLegacyCuratedCache = Array.isArray(parsedCurated) && parsedCurated.length > 0;
      }
    } catch {
      hasLegacyCuratedCache = false;
    }

    // Never let Supabase fallback rows overwrite an already-loaded or cached Google Sheet catalog
    if (
      !sheetSucceeded &&
      !hasLoadedDramas &&
      !hasInstantCached &&
      !hasLegacyCuratedCache &&
      sbDramasRes.status === 'fulfilled' &&
      sbDramasRes.value &&
      sbDramasRes.value.length > 0
    ) {
      mergePreservingCuratedAndCustom(sbDramasRes.value);
    }
  };

  // RFC 4180 compliant CSV parser that supports multiline cells and quotes
  const parseCSV = (text: string) => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          currentCell += '"';
          i++; // skip next quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        if (char === '\r' && nextChar === '\n') {
          i++; // skip \n of \r\n
        }
        currentRow.push(currentCell.trim());
        if (currentRow.some((c) => c.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    if (currentCell.length > 0 || currentRow.length > 0) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) {
        rows.push(currentRow);
      }
    }
    return rows;
  };

  // Normalize direct video/audio media URLs (e.g. convert HuggingFace /blob/ pages into direct /resolve/ media streams)
  const normalizeDirectMediaUrl = (rawUrl: string): string => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('afp_vault://')) return trimmed;
    if (/[?&](?:vcode|tg_file_id)=/i.test(trimmed) || trimmed.startsWith('/api/okru-proxy')) {
      return trimmed;
    }
    if (trimmed.includes('huggingface.co') && trimmed.includes('/blob/')) {
      return trimmed.replace('/blob/', '/resolve/');
    }
    return trimmed;
  };

  // Helper to parse multi-line or single episode links + Es1/Es2/Es3 stream links from T1/T2/T3 columns
  const parseTitleSeasonInfo = (
    rawTitle: string,
    rawSeasonCell?: string
  ): { baseTitle: string; seasonNumber: number; hasExplicitSeason: boolean } => {
    const trimmed = (rawTitle || '').trim();
    const yearMatches = trimmed.match(/\(\s*(?:19|20)\d{2}\s*\)/g);
    const trailingYear = yearMatches && yearMatches.length > 0 ? yearMatches[yearMatches.length - 1] : '';
    let working = trimmed.replace(/\(\s*(?:19|20)\d{2}\s*\)/g, ' ').replace(/\s{2,}/g, ' ').trim();
    let extractedSeason: number | null = null;

    const seasonMatch = working.match(/(?:^|[\s\-:|–—(,]+)(?:season\s*[-_:]?\s*0?(\d{1,2})|s\s*0?(\d{1,2}))\s*\)?$/i);
    if (seasonMatch) {
      const candidate = parseInt(seasonMatch[1] || seasonMatch[2], 10);
      if (!Number.isNaN(candidate) && candidate >= 1 && candidate <= 30) {
        extractedSeason = candidate;
        working = working
          .slice(0, seasonMatch.index)
          .replace(/[\s\-:|–—(]+$/, '')
          .trim();
      }
    }

    let colSeason: number | null = null;
    if (rawSeasonCell && rawSeasonCell.trim()) {
      const colMatch = rawSeasonCell.trim().match(/(?:season|s)?\s*0?(\d{1,2})/i);
      if (colMatch) {
        const parsedCol = parseInt(colMatch[1], 10);
        if (!Number.isNaN(parsedCol) && parsedCol >= 1 && parsedCol <= 30) {
          colSeason = parsedCol;
        }
      }
    }

    const finalSeason = colSeason ?? extractedSeason ?? 1;
    const hasExplicitSeason = colSeason !== null || extractedSeason !== null;
    const baseWithoutYear = working || trimmed;
    const baseTitle = trailingYear && !/\(\s*(?:19|20)\d{2}\s*\)/.test(baseWithoutYear)
      ? `${baseWithoutYear} ${trailingYear}`.trim()
      : baseWithoutYear;

    return {
      baseTitle,
      seasonNumber: finalSeason,
      hasExplicitSeason,
    };
  };

  const parseTrackEpisodesAndStreams = (
    rawText: string,
    audio: AudioType,
    dramaId: string,
    cleanTitle: string,
    isFilm: boolean,
    detailsRaw?: string,
    defaultSeasonNumber = 1
  ): { episodes: EpisodeItem[]; movieStreamUrl?: string } => {
    if (!rawText || !rawText.trim()) return { episodes: [] };

    const audioLabel = audio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : audio;
    const isT1 = audio === 'Hindi Dubbed';
    const isT2 = audio === 'Hindi Fan Dubbed' || audio === 'Fan Dubbed';
    const isT3 = audio === 'Original / Eng Sub';
    const audioKey = audio.replace(/[^a-z0-9]/gi, '');

    const assignStream = (ep: EpisodeItem, url: string) => {
      if (!url) return;
      if (isT1) ep.streamLink = url;
      else if (isT2) ep.hindiFanDubStreamLink = url;
      else if (isT3) ep.engSubStreamLink = url;
    };

    const makeStreamKey = (sNum: number, epNum: number) => `${sNum}:${epNum}`;

    // 1. Extract numbered Es1, S2 Ep 1, S2 Es1, Stream 1 links across entire cell
    const streamMap = new Map<string, { seasonNumber: number; epNum: number; url: string }>();
    const numberedStreamRegex =
      /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:es|stream)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
    let sm: RegExpExecArray | null;
    while ((sm = numberedStreamRegex.exec(rawText)) !== null) {
      const sNum = sm[1] ? Math.max(1, parseInt(sm[1], 10)) : defaultSeasonNumber;
      const epNum = parseInt(sm[2], 10);
      const sUrl = normalizeDirectMediaUrl(sm[3]);
      const k = makeStreamKey(sNum, epNum);
      if (!Number.isNaN(epNum) && sUrl && !streamMap.has(k)) {
        streamMap.set(k, { seasonNumber: sNum, epNum, url: sUrl });
      }
    }

    // 2. Extract unnumbered single-cell / movie stream link (e.g. "Es = https://..." or "Stream: https://...")
    const textWithoutNumberedStreams = rawText.replace(
      /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:es|stream)\s*[-_#]?\s*\d+\s*[:=\-|]?\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi,
      ' '
    );
    const unnumberedStreamMatch = textWithoutNumberedStreams.match(
      /\b(?:es|stream)\b\s*[:=\-|]*\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i
    );
    const unnumberedStreamUrl = unnumberedStreamMatch ? normalizeDirectMediaUrl(unnumberedStreamMatch[1]) : undefined;

    const rawLines = rawText.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
    const episodes: EpisodeItem[] = [];

    rawLines.forEach((line, idx) => {
      // Strip Es/Stream clauses from line before extracting Telegram URL so Es URLs are never misread as Telegram URLs
      const lineForTelegram = line
        .replace(/(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:es|stream)\s*(?:[-_#]?\s*\d+)?\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ')
        .trim();

      if (!lineForTelegram) return;

      const urlMatch = lineForTelegram.match(/(?:https?|afp_vault):\/\/[^\s"',|<>]+/);
      if (!urlMatch) return;
      const rawMatchedUrl = urlMatch[0];
      const isTelegramVaultStream = /[?&](?:vcode|tg_file_id)=/i.test(rawMatchedUrl);
      const isTelegramUrl = !isTelegramVaultStream && /(?:t\.me|telegram\.me|telegram\.dog)\//i.test(rawMatchedUrl);
      const url = isTelegramUrl ? rawMatchedUrl : normalizeDirectMediaUrl(rawMatchedUrl);

      // Extract optional season prefix like S2 Ep 1, Season 2 Ep 3, S02 = ...
      const lineSeasonMatch = lineForTelegram.match(/\b(?:season|s)\s*0?(\d{1,2})\b/i);
      const epSeason = lineSeasonMatch
        ? Math.max(1, parseInt(lineSeasonMatch[1], 10))
        : defaultSeasonNumber;
      const seasonPrefixTag = epSeason > 1 || /\b(?:season|s)\s*0?\d+\b/i.test(lineForTelegram)
        ? `s${epSeason}-`
        : '';

      // Match explicit episode range or episode number (e.g. "S2 Ep 1-3", "Ep 1-3", "Episodes 7-10", "Ep 4", "Part 2", "E05")
      const rangeMatch =
        lineForTelegram.match(/(?:ep|episode|part|e)\s*[:=\.\-]?\s*(\d+\s*-\s*\d+)/i) ||
        lineForTelegram.match(/^(\d+\s*-\s*\d+)\s*[:=\.\-]/);
      const singleMatch =
        lineForTelegram.match(/(?:ep|episode|part|e)\s*[:=\.\-]?\s*(\d+)/i) ||
        lineForTelegram.match(/^(\d+)\s*[:=\.\-]/);

      if (rangeMatch) {
        const epRange = rangeMatch[1].replace(/\s+/g, '');
        const newEp: EpisodeItem = {
          id: `ep-${dramaId}-${seasonPrefixTag}${audioKey}-${epRange}`,
          episodeNumber: epRange,
          title: `${cleanTitle} — ${epSeason > 1 ? `S${epSeason} ` : ''}Episodes ${epRange} (${audioLabel})`,
          audio,
          seasonNumber: epSeason,
          telegramUrl: isTelegramUrl ? url : '',
          duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
          quality: '1080p FHD',
          isMerged: true,
          format: 'merged',
        };
        if (!isTelegramUrl) assignStream(newEp, url);
        episodes.push(newEp);
      } else if (singleMatch) {
        const epNum = parseInt(singleMatch[1], 10);
        const newEp: EpisodeItem = {
          id: `ep-${dramaId}-${seasonPrefixTag}${audioKey}-${epNum}`,
          episodeNumber: epNum,
          title: isFilm
            ? `${cleanTitle} (1080p FHD Movie)`
            : `${cleanTitle} — ${epSeason > 1 ? `S${epSeason} ` : ''}Episode ${epNum} (${audioLabel})`,
          audio,
          seasonNumber: epSeason,
          telegramUrl: isTelegramUrl ? url : '',
          duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
          quality: '1080p FHD',
          isMerged: false,
          format: isFilm ? 'movie' : 'single',
        };
        if (!isTelegramUrl) {
          assignStream(newEp, url);
          const k = makeStreamKey(epSeason, epNum);
          if (!streamMap.has(k)) streamMap.set(k, { seasonNumber: epSeason, epNum, url });
        }
        episodes.push(newEp);
      } else {
        // Direct link without explicit Ep label (e.g. "S2 = https://..." or "https://t.me/c/...")
        const telegramOnlyLineCount = rawLines.filter(
          (l) =>
            l
              .replace(/(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:es|stream)\s*(?:[-_#]?\s*\d+)?\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ')
              .match(/(?:https?|afp_vault):\/\/[^\s"',|<>]+/) !== null
        ).length;
        const isMulti = telegramOnlyLineCount > 1;
        const fallbackEp = isFilm ? 'Full Movie' : isMulti ? idx + 1 : 'Full Series Batch';
        const newEp: EpisodeItem = {
          id: `ep-${dramaId}-${seasonPrefixTag}${audioKey}-${isMulti ? idx + 1 : 'batch'}`,
          episodeNumber: fallbackEp,
          title: isFilm
            ? `${cleanTitle} (1080p FHD Movie)`
            : isMulti
            ? `${cleanTitle} — ${epSeason > 1 ? `S${epSeason} ` : ''}Episode ${idx + 1} (${audioLabel})`
            : `${cleanTitle} — ${epSeason > 1 ? `Season ${epSeason} ` : ''}Full Series Batch (${audioLabel})`,
          audio,
          seasonNumber: epSeason,
          telegramUrl: isTelegramUrl ? url : '',
          duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
          quality: '1080p FHD',
          isMerged: !isFilm,
          format: isFilm ? 'movie' : isMulti ? 'single' : 'merged',
        };
        if (!isTelegramUrl) {
          assignStream(newEp, url);
          const epIdxNum = isFilm ? 1 : isMulti ? idx + 1 : 1;
          const k = makeStreamKey(epSeason, epIdxNum);
          if (!streamMap.has(k)) streamMap.set(k, { seasonNumber: epSeason, epNum: epIdxNum, url });
        }
        episodes.push(newEp);
      }
    });

    // 3. Merge Es<N> stream links into matching episodes (respecting seasonNumber) or create stream-only episode entries
    streamMap.forEach(({ seasonNumber: sNum, epNum, url: sUrl }) => {
      const targetEp =
        episodes.find((ep) => ep.episodeNumber === epNum && (ep.seasonNumber || defaultSeasonNumber) === sNum) ||
        (isFilm && epNum === 1 && episodes.length === 1 ? episodes[0] : undefined);

      if (targetEp) {
        assignStream(targetEp, sUrl);
      } else {
        const prefixTag = sNum > 1 ? `s${sNum}-` : '';
        const newEp: EpisodeItem = {
          id: `ep-${dramaId}-${prefixTag}${audioKey}-${epNum}`,
          episodeNumber: epNum,
          title: isFilm
            ? `${cleanTitle} (1080p FHD Movie)`
            : `${cleanTitle} — ${sNum > 1 ? `S${sNum} ` : ''}Episode ${epNum} (${audioLabel})`,
          audio,
          seasonNumber: sNum,
          telegramUrl: '',
          duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
          quality: '1080p FHD',
          isMerged: false,
          format: isFilm ? 'movie' : 'single',
        };
        assignStream(newEp, sUrl);
        episodes.push(newEp);
      }
    });

    // 4. Attach unnumbered movie/single stream URL (e.g. Es = https://...) to Episode 1 / Full Movie
    if (unnumberedStreamUrl) {
      const targetEp =
        episodes.find((ep) => ep.episodeNumber === 1 || ep.episodeNumber === 'Full Movie') || episodes[0];
      if (targetEp) {
        assignStream(targetEp, unnumberedStreamUrl);
      } else {
        const newEp: EpisodeItem = {
          id: `ep-${dramaId}-${audioKey}-${isFilm ? 'movie' : '1'}`,
          episodeNumber: isFilm ? 'Full Movie' : 1,
          title: isFilm ? `${cleanTitle} (1080p FHD Movie)` : `${cleanTitle} — Episode 1 (${audioLabel})`,
          audio,
          seasonNumber: defaultSeasonNumber,
          telegramUrl: '',
          duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
          quality: '1080p FHD',
          isMerged: false,
          format: isFilm ? 'movie' : 'single',
        };
        assignStream(newEp, unnumberedStreamUrl);
        episodes.push(newEp);
      }
    }

    // 5. Sort by season then ascending episode number
    episodes.sort((a, b) => {
      const sDiff = (a.seasonNumber || 1) - (b.seasonNumber || 1);
      if (sDiff !== 0) return sDiff;
      const aNum = typeof a.episodeNumber === 'number' ? a.episodeNumber : parseInt(String(a.episodeNumber), 10);
      const bNum = typeof b.episodeNumber === 'number' ? b.episodeNumber : parseInt(String(b.episodeNumber), 10);
      if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum;
      if (!Number.isNaN(aNum)) return -1;
      if (!Number.isNaN(bNum)) return 1;
      return 0;
    });

    const movieStreamUrl =
      unnumberedStreamUrl ||
      streamMap.get(makeStreamKey(defaultSeasonNumber, 1))?.url ||
      (isFilm ? Array.from(streamMap.values())[0]?.url : undefined);

    return { episodes, movieStreamUrl };
  };

  const parsePlannedEpisodesFromDetails = (detailsStr: string): number => {
    if (!detailsStr) return 0;
    const explicitMatch =
      detailsStr.match(/\b(?:episodes?|eps?)\s*[:=\-]\s*(\d+)\b/i) ||
      detailsStr.match(/(\d+)\s*(?:ep|eps|episode|episodes)\b/i);
    if (explicitMatch) {
      return parseInt(explicitMatch[1], 10) || 0;
    }
    if (!/\byear\b|\bstatus\b/i.test(detailsStr)) {
      const fallbackMatch = detailsStr.match(/(\d+)/);
      if (fallbackMatch) return parseInt(fallbackMatch[1], 10) || 0;
    }
    return 0;
  };

  const buildSheetCsvCandidates = (_rawUrl: string, includeLocalFallback: boolean): string[] => {
    const ts = Date.now();
    // Always fetch strictly from the server-vault proxy (never send ?sid= or ?gid= from client)
    const candidates: string[] = [`/api/catalog-sheet?t=${ts}`];
    if (includeLocalFallback) {
      candidates.push('/assets/aistudio/AsiaFlix_Catalog_5a28a2f8');
    }
    return candidates;
  };

  const tryFetchSheetCsvFromCandidates = async (
    candidateUrls: string[],
    perCandidateMs: number
  ): Promise<string> => {
    for (const candidate of candidateUrls) {
      const abortCtrl = new AbortController();
      const timeoutId = window.setTimeout(() => abortCtrl.abort(), perCandidateMs);
      try {
        const res = await fetch(candidate, { cache: 'no-store', signal: abortCtrl.signal });
        if (res.ok) {
          const body = await res.text();
          if (body && body.length >= 50 && !body.trim().startsWith('<!DOCTYPE') && !body.trim().startsWith('<html')) {
            return body;
          }
        }
      } catch {
        // Silent fallback
      } finally {
        window.clearTimeout(timeoutId);
      }
    }
    return '';
  };

  const parseSheetCsvToDramas = (
    csvText: string
  ): {
    dramas: DramaItem[];
    heroBanners: HeroBannerSlide[];
    asiaFlixUseVideos: AsiaFlixUseVideoItem[];
    hasAsiaFlixUseCol: boolean;
    foundOfficialApkUrl: string;
    foundNotice: string;
    hasNoticeCol: boolean;
    foundSocialLinks: SocialLinksConfig;
    foundLogoUrl: string;
    foundTrendingTitles: string[];
  } => {
    const rows = parseCSV(csvText);
    if (rows.length < 2) {
      return {
        dramas: [],
        heroBanners: [],
        asiaFlixUseVideos: [],
        hasAsiaFlixUseCol: false,
        foundOfficialApkUrl: '',
        foundNotice: '',
        hasNoticeCol: false,
        foundSocialLinks: {},
        foundLogoUrl: '',
        foundTrendingTitles: [],
      };
    }

    // Find header row dynamically (by looking for the row where a cell equals 'title')
    let headerRowIdx = rows.findIndex((row) => row.some((cell) => cell.trim().toLowerCase() === 'title'));
    if (headerRowIdx === -1) headerRowIdx = 0;
    const header = rows[headerRowIdx].map((h) => h.toLowerCase().trim());

      const findHeaderCol = (matchers: Array<(h: string) => boolean>, fallbackIdx = -1): number => {
        for (const matcher of matchers) {
          const found = header.findIndex(matcher);
          if (found >= 0) return found;
        }
        return fallbackIdx;
      };

      const isNotEpCol = (h: string) => !/\b(ep|eps|episode|episodes)\b/i.test(h);

      const titleIdx = findHeaderCol([(h) => h === 'title' || h === 'name', (h) => h.includes('title')]);
      const catIdx = findHeaderCol([(h) => h === 'category', (h) => !h.includes('sub') && h.includes('category')]);
      const countryIdx = findHeaderCol([(h) => h === 'country' || h === 'origin', (h) => h.includes('country')]);
      const ageRatingIdx = findHeaderCol([(h) => h.includes('age')]);
      const posterIdx = findHeaderCol([(h) => h.includes('poster') || h === 'image' || h.includes('cover')]);
      const audioIdx = findHeaderCol(
        [
          (h) => h === 'audio' || h === 'custom audio' || h.includes('audio track'),
          (h) => h.includes('audio') && !h.includes('sub'),
        ],
        !header[13] || header[13].includes('audio') ? 13 : -1
      );
      const thumbnailIdx = findHeaderCol(
        [
          (h) => h === 'thumbnail' || h === 'thumb',
          (h) => h.includes('thumbnail') || h.includes('thumb url'),
        ],
        header[14] && (header[14].includes('thumbnail') || header[14] === 'thumb') ? 14 : -1
      );
      const subtitleIdx = findHeaderCol(
        [
          (h) => h === 'subtitle' || h === 'subtitles' || h === 'sub' || h === 'subs',
          (h) => (h.includes('subtitle') || /\bsubs?\b/.test(h)) && !h.includes('category') && !h.includes('genre'),
        ],
        header[16] && (header[16].includes('sub') || !header[16]) ? 16 : -1
      );
      const clipsIdx = findHeaderCol([
        (h) => h === 'clips' || h === 'clip' || h === 'reels' || h === 'reel' || h === 'shorts' || h === 'short clips',
        (h) => h.includes('clip') || h.includes('reel'),
      ]);
      const subCategoryIdx = findHeaderCol([
        (h) => h.includes('sub-category') || h.includes('sub category') || h.includes('sub-genre') || h.includes('content type'),
      ]);
      const synopsisIdx = findHeaderCol([(h) => h.includes('synopsis') || h.includes('desc') || h.includes('plot')]);
      const castIdx = findHeaderCol([(h) => h.includes('lead cast') || h.includes('cast') || h.includes('actor')]);
      const ratingIdx = findHeaderCol([(h) => h === 'rating' || h === 'score']);
      const genresIdx = findHeaderCol([
        (h) => h === 'genre' || h === 'genres',
        (h) => h.includes('genre') && !h.includes('sub'),
      ]);
      const tagsIdx = findHeaderCol([(h) => h.includes('hashtag') || h.includes('hastag') || h.includes('tags')]);
      const detailsIdx = findHeaderCol([(h) => h === 'details' || h.includes('detail')]);
      const yearIdx = findHeaderCol([
        (h) => h === 'year' || h === 'release year' || h === 'released' || h === 'air year' || h === 'release date',
        (h) => h.includes('release year') || h.includes('air year') || /\byear\b/.test(h),
      ]);
      const trailerIdx = findHeaderCol([
        (h) => h === 'trailer' || h === 'trailer url' || h === 'trailer link',
        (h) => h.includes('trailer'),
      ]);

      // Telegram / Stream 1, 2, 3 indices (exclude terabox & filenext so T1 in TeraBox never collides with Telegram 1)
      const isNotExternalHostCol = (h: string) =>
        !h.includes('terabox') && !h.includes('tera box') && !h.includes('filenext') && !h.includes('file next');
      const telegramHindiIdx = findHeaderCol([
        (h) => isNotExternalHostCol(h) && (h === 't1' || h === 'telegram 1' || h === 'telegram1'),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && (h.includes('telegram 1') || h.includes('telegram1') || h.startsWith('t1 ')),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && h.includes('hindi') && !h.includes('fan'),
      ]);
      const telegramFanDubIdx = findHeaderCol([
        (h) => isNotExternalHostCol(h) && (h === 't2' || h === 'telegram 2' || h === 'telegram2'),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && (h.includes('telegram 2') || h.includes('telegram2') || h.startsWith('t2 ')),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && h.includes('fan'),
      ]);
      const telegramOrigIdx = findHeaderCol([
        (h) => isNotExternalHostCol(h) && (h === 't3' || h === 'telegram 3' || h === 'telegram3'),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && (h.includes('telegram 3') || h.includes('telegram3') || h.startsWith('t3 ')),
        (h) => isNotEpCol(h) && isNotExternalHostCol(h) && (h.includes('orig') || h.includes('eng sub')),
      ]);
      const pixelDrainIdx = findHeaderCol([
        (h) =>
          h === 'pixeldrain' ||
          h === 'pixel drain' ||
          h === 'px' ||
          h === 'pd' ||
          h === 'px link' ||
          h === 'px links' ||
          h === 'pd link' ||
          h === 'pd links' ||
          h === 'pixeldrain link' ||
          h === 'pixeldrain links' ||
          h === 'pixel drain link' ||
          h === 'pixel drain links',
        (h) => h.includes('pixel') || /\b(?:px|pd)\b/.test(h),
      ]);
      const teraBoxIdx = findHeaderCol([
        (h) =>
          h === 'terabox' ||
          h === 'tera box' ||
          h === 'terabox link' ||
          h === 'terabox links' ||
          h === 'tb',
        (h) => h.includes('terabox') || h.includes('tera box'),
      ]);
      const fileNextIdx = findHeaderCol([
        (h) =>
          h === 'filenext' ||
          h === 'file next' ||
          h === 'filenext link' ||
          h === 'filenext links' ||
          h === 'openfile',
        (h) => h.includes('filenext') || h.includes('file next') || h.includes('openfile'),
      ]);
      const downloadIdx = findHeaderCol([
        (h) =>
          h === 'download' ||
          h === 'downloads' ||
          h === 'download link' ||
          h === 'download links',
        (h) =>
          h.includes('download') &&
          !h.includes('pixel') &&
          !h.includes('terabox') &&
          !h.includes('tera box') &&
          !h.includes('filenext') &&
          !h.includes('file next'),
      ]);

      const scheduleIdx = findHeaderCol([(h) => h.includes('schedule') || h.includes('shedule')]);
      const statusIdx = findHeaderCol([(h) => h === 'status' || h.includes('status')]);
      const bannerIdx = findHeaderCol([
        (h) => h === 'hero banner' || h === 'home banner' || h === 'banner',
        (h) => (h.includes('hero banner') || h.includes('home banner') || h.includes('banner')) && !h.includes('2') && !h.includes('mobile') && !h.includes('phone') && !h.includes('group'),
      ]);
      const banner2Idx = findHeaderCol([
        (h) => h === 'hero banner 2' || h === 'home banner 2' || h === 'herobanner2' || h === 'homebanner2' || h === 'mobile banner' || h === 'phone banner' || h === 'banner 2' || h === 'banner2',
        (h) => (h.includes('hero banner') || h.includes('home banner') || h.includes('banner')) && (h.includes('2') || h.includes('mobile') || h.includes('phone')),
      ]);
      const groupPostIdx = findHeaderCol([
        (h) =>
          h === 'group post' ||
          h === 'grouppost' ||
          h === 'group_post' ||
          h === 'group poster' ||
          h === 'telegram poster' ||
          h === 'telegram post',
        (h) => h.includes('group post') || h.includes('grouppost') || h.includes('group_post') || h.includes('group poster'),
      ]);
      const seasonIdx = findHeaderCol([
        (h) => h === 'season' || h === 'seasons' || h === 'season no' || h === 'season number',
      ]);
      const directorIdx = findHeaderCol([
        (h) => h === 'director' || h === 'created by' || h === 'filmmaker',
        (h) => h.includes('director'),
      ]);
      const asiaFlixUseIdx = findHeaderCol([
        (h) => h === 'asiaflix use' || h === 'asiaflixuse',
        (h) => h.includes('asiaflix use') || h === 'how to use' || h === 'tutorial video' || h === 'guide video',
      ]);
      const apkLinkIdx = findHeaderCol([
        (h) => h === 'apk' || h === 'apk link' || h === 'apk url' || h === 'android apk' || h === 'official apk',
        (h) => h.includes('apk'),
      ]);
      const noticeIdx = findHeaderCol([(h) => h.includes('notice')]);
      const trendingIdx = findHeaderCol([
        (h) => h.includes('top trending') || h.includes('trending now') || h.includes('trending'),
      ]);
      const logoIdx = findHeaderCol([(h) => h.includes('logo')]);
      const weekendIdx = findHeaderCol([(h) => h.includes('weekend') || h.includes('lineup') || h.includes('mega')]);
      const issueFixedIdx = findHeaderCol([
        (h) => h === 'issuefixed' || h === 'issue fixed' || h.includes('issue fixed') || h === 'fixed' || h === 'resolved',
      ]);
      const issueIdx = findHeaderCol([
        (h) =>
          (h === 'issue' ||
            h === 'issues' ||
            h === 'reportedissue' ||
            h === 'reported issue' ||
            h === 'active issue' ||
            (h.includes('issue') && !h.includes('fix'))) &&
          header.indexOf(h) !== issueFixedIdx,
      ]);

      const normalizeSheetThumbnailUrl = (rawImgUrl: string): string => {
        const trimmedUrl = (rawImgUrl || '').trim();
        if (!/^https?:\/\//i.test(trimmedUrl)) return '';
        const driveFileMatch =
          trimmedUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
          trimmedUrl.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i);
        if (driveFileMatch) {
          return `https://drive.google.com/thumbnail?id=${driveFileMatch[1]}&sz=w1600`;
        }
        return trimmedUrl;
      };

      // Global sheet settings (Notice, Social Links, Trending list, Logo URL)
      let foundNotice = '';
      const foundSocialLinks: SocialLinksConfig = {};
      let foundTrendingTitles: string[] = [];
      let foundLogoUrl = '';

      const sanitizeSocialUrl = (raw: string): string | undefined => {
        const cleaned = (raw || '').trim().replace(/[,;)\]]+$/, '');
        if (!cleaned) return undefined;
        try {
          const parsed = new URL(cleaned);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
          }
        } catch {
          // ignore malformed URL
        }
        return undefined;
      };

      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (noticeIdx >= 0 && row[noticeIdx]?.trim()) {
          const rawNoticeCell = row[noticeIdx].trim();
          const segments = rawNoticeCell.split(/\r?\n|\|/);
          const cleanedNoticeSegments: string[] = [];

          for (const seg of segments) {
            const line = seg.trim();
            if (!line) continue;
            let matchedSocial = false;

            const instaLabeled = line.match(/(?:instagram|insta|ig)\s*[:=\-]\s*(https?:\/\/\S+)/i);
            const fbLabeled = line.match(/(?:facebook|fb)\s*[:=\-]\s*(https?:\/\/\S+)/i);
            const ytLabeled = line.match(/(?:youtube|yt)\s*[:=\-]\s*(https?:\/\/\S+)/i);

            if (instaLabeled?.[1]) {
              const safe = sanitizeSocialUrl(instaLabeled[1]);
              if (safe && !foundSocialLinks.instagram) foundSocialLinks.instagram = safe;
              matchedSocial = true;
            }
            if (fbLabeled?.[1]) {
              const safe = sanitizeSocialUrl(fbLabeled[1]);
              if (safe && !foundSocialLinks.facebook) foundSocialLinks.facebook = safe;
              matchedSocial = true;
            }
            if (ytLabeled?.[1]) {
              const safe = sanitizeSocialUrl(ytLabeled[1]);
              if (safe && !foundSocialLinks.youtube) foundSocialLinks.youtube = safe;
              matchedSocial = true;
            }

            if (!matchedSocial) {
              const bareMatches = line.match(/https?:\/\/\S+/gi) || [];
              let remainingLine = line;
              for (const rawUrl of bareMatches) {
                const safe = sanitizeSocialUrl(rawUrl);
                if (!safe) continue;
                if (/instagram\.com/i.test(safe)) {
                  if (!foundSocialLinks.instagram) foundSocialLinks.instagram = safe;
                  remainingLine = remainingLine.replace(rawUrl, '').trim();
                  matchedSocial = true;
                } else if (/facebook\.com|fb\.com|fb\.me/i.test(safe)) {
                  if (!foundSocialLinks.facebook) foundSocialLinks.facebook = safe;
                  remainingLine = remainingLine.replace(rawUrl, '').trim();
                  matchedSocial = true;
                } else if (/youtube\.com|youtu\.be/i.test(safe)) {
                  if (!foundSocialLinks.youtube) foundSocialLinks.youtube = safe;
                  remainingLine = remainingLine.replace(rawUrl, '').trim();
                  matchedSocial = true;
                }
              }
              if (matchedSocial) {
                const scrubbed = remainingLine
                  .replace(/(?:instagram|insta|ig|facebook|fb|youtube|yt)\s*[:=\-]?\s*/gi, '')
                  .trim();
                if (scrubbed) cleanedNoticeSegments.push(scrubbed);
                continue;
              }
            }

            if (!matchedSocial) {
              cleanedNoticeSegments.push(line);
            }
          }

          if (!foundNotice && cleanedNoticeSegments.length > 0) {
            foundNotice = cleanedNoticeSegments.join(' | ');
          }
        }
        if (foundTrendingTitles.length === 0 && trendingIdx >= 0 && row[trendingIdx]?.trim()) {
          foundTrendingTitles = row[trendingIdx]
            .split(',')
            .map((t) => t.trim().toLowerCase().replace(/\s*\(\d{4}\)/g, '').replace(/[^a-z0-9]/g, ' ').trim())
            .filter(Boolean);
        }
        if (!foundLogoUrl && logoIdx >= 0 && row[logoIdx]?.trim()) {
          let rawLogo = row[logoIdx].trim();
          if (rawLogo.includes('github.com') && rawLogo.includes('/blob/')) {
            rawLogo = "https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png";
          }
          foundLogoUrl = rawLogo;
        }
      }

      const parsedDramasMap = new Map<string, DramaItem>();
      const parsedHeroBanners: HeroBannerSlide[] = [];
      const collectedAsiaFlixUseVideos: AsiaFlixUseVideoItem[] = [];
      let foundOfficialApkUrl = '';

      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r];

        // Extract "Asiaflix Use" tutorial/guide entries & optional APK = https://... link
        const rawAsiaFlixUseCell = asiaFlixUseIdx >= 0 ? row[asiaFlixUseIdx]?.trim() || '' : '';
        if (rawAsiaFlixUseCell) {
          const parsedGuideEntries = parseAsiaFlixUseCell(rawAsiaFlixUseCell);
          parsedGuideEntries.forEach((entry) => collectedAsiaFlixUseVideos.push(entry));
          if (!foundOfficialApkUrl) {
            const parsedApkFromUse = parseAsiaFlixUseApkUrl(rawAsiaFlixUseCell);
            if (parsedApkFromUse) foundOfficialApkUrl = parsedApkFromUse;
          }
        }
        if (!foundOfficialApkUrl && apkLinkIdx >= 0 && row[apkLinkIdx]?.trim()) {
          const parsedColApk = normalizeApkUrl(row[apkLinkIdx].trim());
          if (parsedColApk) foundOfficialApkUrl = parsedColApk;
        }

        const title = row[titleIdx >= 0 ? titleIdx : 0];
        if (!title || !title.trim()) continue;

        const rawTitleClean = title.trim();
        const rawSeasonCell = seasonIdx >= 0 ? row[seasonIdx]?.trim() || '' : '';
        const titleSeasonInfo = parseTitleSeasonInfo(rawTitleClean, rawSeasonCell);
        const cleanTitle = titleSeasonInfo.hasExplicitSeason ? titleSeasonInfo.baseTitle : rawTitleClean;
        const rowSeasonNumber = titleSeasonInfo.seasonNumber;
        const normalizedKey = titleSeasonInfo.baseTitle
          .toLowerCase()
          .replace(/\s*\(\d{4}\)/g, '')
          .replace(/[^a-z0-9]/g, ' ')
          .trim();
        const dramaId = `sheet-${normalizedKey.replace(/\s+/g, '-')}`;

        // Extract Telegram 1, 2, 3
        const tHindi = telegramHindiIdx >= 0 ? row[telegramHindiIdx]?.trim() || '' : '';
        const tFanDub = telegramFanDubIdx >= 0 ? row[telegramFanDubIdx]?.trim() || '' : '';
        const tOrig = telegramOrigIdx >= 0 ? row[telegramOrigIdx]?.trim() || '' : '';

        const hasLinkToken = (v?: string) => Boolean(v && /(?:https?|afp_vault):\/\//i.test(v));
        const hasHindiHttp = hasLinkToken(tHindi);
        const hasFanDubHttp = hasLinkToken(tFanDub);
        const hasOrigHttp = hasLinkToken(tOrig);

        const isComingSoonPattern = /coming\s*soon|upcoming|soon/i;
        const isHindiComingSoon = !hasHindiHttp && isComingSoonPattern.test(tHindi);
        const isFanDubComingSoon = !hasFanDubHttp && isComingSoonPattern.test(tFanDub);
        const isOrigComingSoon = !hasOrigHttp && isComingSoonPattern.test(tOrig);

        const rawAudioCell = audioIdx >= 0 ? row[audioIdx]?.trim() || '' : '';
        const rawClipsCell = clipsIdx >= 0 ? row[clipsIdx]?.trim() || '' : '';
        const rawPixelDrainCell = pixelDrainIdx >= 0 ? row[pixelDrainIdx]?.trim() || '' : '';
        const rawTeraBoxCell = teraBoxIdx >= 0 ? row[teraBoxIdx]?.trim() || '' : '';
        const rawFileNextCell = fileNextIdx >= 0 ? row[fileNextIdx]?.trim() || '' : '';
        const rawDownloadCell = downloadIdx >= 0 ? row[downloadIdx]?.trim() || '' : '';
        const hasAudioCellHttp = hasLinkToken(rawAudioCell);
        const hasClipsCellHttp = hasLinkToken(rawClipsCell);
        const hasPixelDrainHttp = hasLinkToken(rawPixelDrainCell);
        const hasTeraBoxHttp = hasLinkToken(rawTeraBoxCell);
        const hasFileNextHttp = hasLinkToken(rawFileNextCell);
        const hasDownloadHttp = hasLinkToken(rawDownloadCell);
        const hasAnyHttp =
          hasHindiHttp ||
          hasFanDubHttp ||
          hasOrigHttp ||
          hasAudioCellHttp ||
          hasClipsCellHttp ||
          hasPixelDrainHttp ||
          hasTeraBoxHttp ||
          hasFileNextHttp ||
          hasDownloadHttp;
        const hasAnyComingSoon = isHindiComingSoon || isFanDubComingSoon || isOrigComingSoon;

        const rawPosterPreview = posterIdx >= 0 ? row[posterIdx]?.trim() || '' : '';
        const rawCategoryPreview = catIdx >= 0 ? row[catIdx]?.trim() || '' : '';
        const hasValidPosterOrCategory =
          /^https?:\/\//i.test(rawPosterPreview) ||
          /(?:k-?drama|c-?drama|j-?drama|thai|anime|donghua|ova|movie|film|series|variety|bl|gl|pak|indian|hollywood|turkish|action|romance|comedy|thriller)/i.test(
            rawCategoryPreview
          );

        // Keep row if it has ANY link, coming soon text, OR valid Title + (Poster URL or Category)
        if (!hasAnyHttp && !hasAnyComingSoon && !hasValidPosterOrCategory) {
          continue;
        }

        // Track comingSoonAudios
        const comingSoonAudios: AudioType[] = [];
        if (isHindiComingSoon) comingSoonAudios.push('Hindi Dubbed');
        if (isFanDubComingSoon) comingSoonAudios.push('Hindi Fan Dubbed');
        if (isOrigComingSoon) comingSoonAudios.push('Original / Eng Sub');

        const categoryRaw = catIdx >= 0 ? row[catIdx]?.trim() || 'K-Drama' : 'K-Drama';
        const countryVal = countryIdx >= 0 ? row[countryIdx]?.trim() || '' : '';
        const ageRating = ageRatingIdx >= 0 ? row[ageRatingIdx]?.trim() || '' : '';
        const poster = posterIdx >= 0 ? row[posterIdx]?.trim() || '' : '';
        const rawThumbnailCell = thumbnailIdx >= 0 ? row[thumbnailIdx]?.trim() || '' : '';
        const rawSubtitleCell = subtitleIdx >= 0 ? row[subtitleIdx]?.trim() || '' : '';

        // Parse Multi-Language Subtitles from dedicated Subtitle column (Column Q) and Audio column fallback
        const episodeSubtitles: Record<number, Record<string, SubtitleTrackItem>> = {};
        const dramaSubtitles: Record<string, SubtitleTrackItem> = {};
        const parsedSubtitleTracks: SubtitleTrack[] = [];

        const registerParsedSubEntries = (entries: ReturnType<typeof parseSheetSubtitleCell>) => {
          entries.forEach((entry) => {
            const meta = resolveSubtitleLangMeta(entry.code);
            if (!episodeSubtitles[entry.epNum]) episodeSubtitles[entry.epNum] = {};
            if (!episodeSubtitles[entry.epNum][meta.code]) {
              episodeSubtitles[entry.epNum][meta.code] = {
                code: meta.code,
                label: meta.label,
                langTag: meta.langTag,
                url: entry.url,
              };
            }
            if (!dramaSubtitles[meta.code]) {
              dramaSubtitles[meta.code] = {
                code: meta.code,
                label: meta.label,
                langTag: meta.langTag,
                url: entry.url,
              };
            }
            if (!parsedSubtitleTracks.some((s) => s.url === entry.url)) {
              parsedSubtitleTracks.push({
                label: `${meta.label} (Ep ${entry.epNum})`,
                url: entry.url,
              });
            }
          });
        };

        registerParsedSubEntries(parseSheetSubtitleCell(rawSubtitleCell, { isDedicatedSubtitleCol: true }));
        registerParsedSubEntries(parseSheetSubtitleCell(rawAudioCell, { isDedicatedSubtitleCol: false }));

        // Parse Column N (Audio) -> HD/Hin (Hindi Dub), FD/ED/AD/Fan (Fan Dub), OS/OD/Orig (Original), Ep/Es/A (Default)
        const { hindiAudioMap, fanDubAudioMap, fanDubAudioModeMap, origAudioMap, defaultAudioMap } = parseSheetAudioCell(rawAudioCell);

        let parsedDefaultThumbnail: string | undefined;
        let parsedEpisodeThumbnails: Record<number, string> | undefined;
        if (rawThumbnailCell) {
          const epThumbMap: Record<number, string> = {};
          const epThumbRegex = /\b(?:ep|episode|es)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*(https?:\/\/[^\s,\n|"'<>]+)/gi;
          let tm: RegExpExecArray | null;
          let firstEpThumb: string | undefined;
          while ((tm = epThumbRegex.exec(rawThumbnailCell)) !== null) {
            const epNum = parseInt(tm[1], 10);
            const normalizedThumb = normalizeSheetThumbnailUrl(tm[2]);
            if (!Number.isNaN(epNum) && normalizedThumb) {
              if (!epThumbMap[epNum]) epThumbMap[epNum] = normalizedThumb;
              if (!firstEpThumb) firstEpThumb = normalizedThumb;
            }
          }

          if (Object.keys(epThumbMap).length > 0) {
            parsedEpisodeThumbnails = epThumbMap;
            parsedDefaultThumbnail = firstEpThumb;
          } else {
            const directThumbMatch = rawThumbnailCell.match(/https?:\/\/[^\s"',|<>]+/);
            if (directThumbMatch) {
              const normalizedDirect = normalizeSheetThumbnailUrl(directThumbMatch[0]);
              if (normalizedDirect) {
                parsedDefaultThumbnail = normalizedDirect;
              }
            }
          }
        }

        const subCategory = subCategoryIdx >= 0 ? row[subCategoryIdx]?.trim() || '' : '';
        const synopsisVal = synopsisIdx >= 0 ? row[synopsisIdx]?.trim() || '' : '';
        const castRaw = castIdx >= 0 ? row[castIdx]?.trim() || '' : '';
        const ratingVal = ratingIdx >= 0 && row[ratingIdx]?.trim() ? parseFloat(row[ratingIdx]) : 9.3;
        const genresRaw = genresIdx >= 0 ? row[genresIdx]?.trim() || '' : '';
        const tagsRaw = tagsIdx >= 0 ? row[tagsIdx]?.trim() || '' : '';
        const detailsRaw = detailsIdx >= 0 ? row[detailsIdx]?.trim() || '' : '';
        const scheduleRaw = scheduleIdx >= 0 ? row[scheduleIdx]?.trim() || '' : '';
        const parsedTrailerUrl =
          trailerIdx >= 0 ? sanitizeTrailerUrl(row[trailerIdx]?.trim() || '') : undefined;
        
        // STRICT HERO BANNER RULE: Only include if explicitly set to yes, true, 1, or valid image/http URL
        const rawBannerCell = bannerIdx >= 0 ? row[bannerIdx]?.trim() || '' : '';
        const rawBannerVal = rawBannerCell.toLowerCase();
        const rawBanner2Cell = banner2Idx >= 0 ? row[banner2Idx]?.trim() || '' : '';
        const rawGroupPostCell = groupPostIdx >= 0 ? row[groupPostIdx]?.trim() || '' : '';
        const rawHeroBannerUrl = rawBannerVal.startsWith('http')
          ? normalizeSheetThumbnailUrl(rawBannerCell) || rawBannerCell
          : undefined;
        const parsedHeroBanner2 = parseHeroBanner2Cell(rawBanner2Cell);
        const rawHeroBanner2Url = parsedHeroBanner2
          ? normalizeSheetThumbnailUrl(parsedHeroBanner2) || parsedHeroBanner2
          : undefined;
        const rawGroupPostUrl = parseGroupPostCell(rawGroupPostCell);
        const directorVal = directorIdx >= 0 ? row[directorIdx]?.trim() || '' : '';
        const isBannerRow = rawBannerVal === 'yes' || 
          rawBannerVal === 'true' || 
          rawBannerVal === '1' || 
          rawBannerVal.startsWith('http');

        const isWeekendRow = weekendIdx >= 0 && (row[weekendIdx]?.trim().toLowerCase() === 'yes' || row[weekendIdx]?.trim().toLowerCase() === 'true' || row[weekendIdx]?.trim() === '1');
        const issueVal = issueIdx >= 0 ? row[issueIdx]?.trim() || '' : '';
        const issueFixedVal = issueFixedIdx >= 0 ? row[issueFixedIdx]?.trim() || '' : '';

        // Check if Movie or Holly/Bolly
        const catLower = categoryRaw.toLowerCase();
        const subLower = subCategory.toLowerCase();
        const countryLower = countryVal.toLowerCase();
        const titleLower = cleanTitle.toLowerCase();
        const isHollyBollyRow =
          catLower === 'holly/bolly' ||
          catLower.includes('bolly') ||
          catLower.includes('holly') ||
          subLower.includes('bolly') ||
          subLower.includes('holly') ||
          subLower.includes('indian') ||
          countryLower.includes('india') ||
          countryLower.includes('usa') ||
          countryLower.includes('uk') ||
          titleLower.includes('ramayana') ||
          titleLower.includes('hanuman') ||
          titleLower.includes('dhamaal');
        const isFilm = catLower.includes('movie') || catLower.includes('film') || catLower.includes('bolly') || catLower.includes('holly') ||
          subLower.includes('movie') || subLower.includes('film') ||
          Boolean(detailsRaw && /\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(detailsRaw) && !detailsRaw.toLowerCase().includes('ep'));

        const isAnimeRow =
          catLower.includes('anime') ||
          catLower.includes('donghua') ||
          /\b(?:ova|ona)\b/i.test(catLower) ||
          subLower.includes('anime') ||
          subLower.includes('donghua') ||
          /\b(?:ova|ona)\b/i.test(subLower);
        const isAnimeMovieRow =
          isAnimeRow &&
          (catLower.includes('movie') ||
            catLower.includes('film') ||
            subLower.includes('movie') ||
            subLower.includes('film'));

        let dramaCategory: DramaCategory = 'K-Drama';
        if (isAnimeRow) dramaCategory = 'Anime';
        else if (isHollyBollyRow) dramaCategory = 'Hollywood / Bollywood';
        else if (catLower.includes('movie') || catLower.includes('film')) dramaCategory = 'Asian Movies';
        else if (
          catLower.includes('c-drama') ||
          catLower.includes('chinese') ||
          catLower.includes('china') ||
          catLower.includes('mandarin') ||
          countryLower.includes('china') ||
          countryLower.includes('chinese') ||
          countryLower.includes('mandarin')
        ) {
          dramaCategory = 'C-Drama';
        } else if (
          catLower.includes('k-drama') ||
          catLower.includes('korean') ||
          catLower.includes('korea') ||
          countryLower.includes('korea')
        ) {
          dramaCategory = 'K-Drama';
        } else {
          dramaCategory = 'Other Series';
        }

        // Preserve specific label (like Anime Movie, Donghua, Anime Series, J-Drama, Thai Drama) in subCategory if not explicitly given
        const effectiveSubCategory = isAnimeMovieRow
          ? 'Anime Movie'
          : subCategory || (
              isAnimeRow
                ? catLower.includes('donghua') || subLower.includes('donghua')
                  ? 'Donghua'
                  : 'Anime Series'
                : catLower.includes('j-drama') || catLower.includes('japanese') || catLower.includes('japan') || countryLower.includes('japan')
                ? 'J-Drama'
                : catLower.includes('thai') || catLower.includes('t-drama') || catLower.includes('thailand') || countryLower.includes('thai')
                ? 'Thai Drama'
                : categoryRaw && !['K-Drama', 'C-Drama', 'Anime', 'Other Series'].includes(categoryRaw)
                ? categoryRaw
                : ''
            );

        // Parse lead cast (supports comma, pipe, semicolon, bullet, slash, and newline delimiters)
        const parsedCast = castRaw
          ? castRaw
              .replace(/^(?:starring|lead cast|cast)\s*[:\-]\s*/i, '')
              .split(/[,;|•\n/]+/)
              .map((c) => c.trim())
              .filter((c) => Boolean(c) && !/^(?:asiaflix exclusive|asiaflix prime|unknown|n\/a|none)$/i.test(c))
          : [];

        // Parse dedicated Genres + Hashtags cleanly (never inject audio labels as genres)
        const parsedGenres = genresRaw
          ? genresRaw
              .split(/[,;|•\n/]+/)
              .map((g) => g.trim().replace(/^#/, ''))
              .filter((g) => Boolean(g) && !/dubbed|eng sub/i.test(g))
          : [];

        const parsedTags = tagsRaw
          ? tagsRaw
              .split(/[\s,;|•]+/)
              .map((t) => t.trim().replace(/^#/, ''))
              .filter((t) => Boolean(t) && !/dubbed|eng sub/i.test(t))
          : [];

        // Check if Trending
        const isTrendingInSheet = foundTrendingTitles.some((t) => {
          return normalizedKey === t || normalizedKey.includes(t) || t.includes(normalizedKey);
        });

        const extractFirstUrl = (text: string) => {
          const withoutStreams = text.replace(
            /\b(?:es|stream)\s*(?:[-_#]?\s*\d+)?\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi,
            ' '
          );
          const telegramM = withoutStreams.match(/(?:https?|afp_vault):\/\/[^\s"',|<>]+/);
          if (telegramM) return telegramM[0];
          const anyM = text.match(/(?:https?|afp_vault):\/\/[^\s"',|<>]+/);
          return anyM ? anyM[0] : text;
        };

        const primaryLink = hasHindiHttp
          ? extractFirstUrl(tHindi)
          : hasFanDubHttp
          ? extractFirstUrl(tFanDub)
          : hasOrigHttp
          ? extractFirstUrl(tOrig)
          : 'https://t.me/+grgdiwbNL6owZWE1';

        const rawYearCell = yearIdx >= 0 ? row[yearIdx]?.trim() || '' : '';
        const colYearMatches = extractValidYears(rawYearCell);
        const explicitDetailsYearMatch = detailsRaw.match(/\b(?:year|released|aired)\s*[:=\-]?\s*(19[5-9]\d|20[0-3]\d)\b/i);
        const detailsYearMatches = extractValidYears(detailsRaw);
        const titleYearMatches = extractValidYears(cleanTitle);
        const synopsisYearMatch = synopsisVal.match(/(?:\(|(?:released|aired)\s+(?:in\s+)?)(19[5-9]\d|20[0-3]\d)\b/i);
        const releaseYear = colYearMatches.length > 0
          ? parseInt(colYearMatches[colYearMatches.length - 1], 10)
          : explicitDetailsYearMatch
          ? parseInt(explicitDetailsYearMatch[1], 10)
          : detailsYearMatches.length > 0
          ? parseInt(detailsYearMatches[detailsYearMatches.length - 1], 10)
          : titleYearMatches.length > 0
          ? parseInt(titleYearMatches[titleYearMatches.length - 1], 10)
          : synopsisYearMatch
          ? parseInt(synopsisYearMatch[1], 10)
          : 2026;
        const hasExplicitReleaseYear = Boolean(
          colYearMatches.length > 0 ||
            explicitDetailsYearMatch ||
            detailsYearMatches.length > 0 ||
            titleYearMatches.length > 0 ||
            synopsisYearMatch
        );

        // Parse multi-line or single episode links + Es1/Es2/Es3 stream links from all 3 columns
        const hindiParsed = hasHindiHttp
          ? parseTrackEpisodesAndStreams(tHindi, 'Hindi Dubbed', dramaId, cleanTitle, isFilm, detailsRaw, rowSeasonNumber)
          : { episodes: [] };
        const fanParsed = hasFanDubHttp
          ? parseTrackEpisodesAndStreams(tFanDub, 'Hindi Fan Dubbed', dramaId, cleanTitle, isFilm, detailsRaw, rowSeasonNumber)
          : { episodes: [] };
        const origParsed = hasOrigHttp
          ? parseTrackEpisodesAndStreams(tOrig, 'Original / Eng Sub', dramaId, cleanTitle, isFilm, detailsRaw, rowSeasonNumber)
          : { episodes: [] };

        const hindiEpisodes = hindiParsed.episodes;
        const fanEpisodes = fanParsed.episodes;
        const origEpisodes = origParsed.episodes;

        // Smart Video + Audio Pairing across Track 1 (HD), Track 2 (FD), Track 3 (OS)
        const getEpNumValue = (ep: EpisodeItem): number | null => {
          if (typeof ep.episodeNumber === 'number') return ep.episodeNumber;
          if (ep.episodeNumber === 'Full Movie' || (isFilm && String(ep.episodeNumber).toLowerCase().includes('movie'))) {
            return 1;
          }
          const m = String(ep.episodeNumber).match(/(\d+)/);
          return m ? parseInt(m[1], 10) : null;
        };

        const findEpByNum = (list: EpisodeItem[], epNum: number): EpisodeItem | undefined =>
          list.find((ep) => getEpNumValue(ep) === epNum) ||
          (isFilm && epNum === 1 && list.length === 1 ? list[0] : undefined);

        const allPairableEpNums = new Set<number>();
        hindiEpisodes.forEach((ep) => { const n = getEpNumValue(ep); if (n !== null) allPairableEpNums.add(n); });
        fanEpisodes.forEach((ep) => { const n = getEpNumValue(ep); if (n !== null) allPairableEpNums.add(n); });
        origEpisodes.forEach((ep) => { const n = getEpNumValue(ep); if (n !== null) allPairableEpNums.add(n); });
        hindiAudioMap.forEach((_, n) => allPairableEpNums.add(n));
        fanDubAudioMap.forEach((_, n) => allPairableEpNums.add(n));
        origAudioMap.forEach((_, n) => allPairableEpNums.add(n));
        defaultAudioMap.forEach((_, n) => allPairableEpNums.add(n));

        const createBorrowedEpisode = (audio: AudioType, epNum: number): EpisodeItem => {
          const audioLabel = audio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : audio;
          return {
            id: `ep-${dramaId}-${audio.replace(/[^a-z0-9]/gi, '')}-${isFilm ? 'movie' : epNum}`,
            episodeNumber: isFilm ? 'Full Movie' : epNum,
            title: isFilm ? `${cleanTitle} (1080p FHD Movie)` : `${cleanTitle} — Episode ${epNum} (${audioLabel})`,
            audio,
            telegramUrl: '',
            duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
            quality: '1080p FHD',
            isMerged: false,
            format: isFilm ? 'movie' : 'single',
          };
        };

        Array.from(allPairableEpNums)
          .sort((a, b) => a - b)
          .forEach((epNum) => {
            let hEp = findEpByNum(hindiEpisodes, epNum);
            let fEp = findEpByNum(fanEpisodes, epNum);
            let oEp = findEpByNum(origEpisodes, epNum);

            const fallbackVideoForEp =
              oEp?.engSubStreamLink ||
              hEp?.streamLink ||
              fEp?.hindiFanDubStreamLink ||
              (isFilm
                ? origParsed.movieStreamUrl || hindiParsed.movieStreamUrl || fanParsed.movieStreamUrl
                : undefined);

            const defaultAudioUrl = defaultAudioMap.get(epNum);

            const hdAudioUrl = hindiAudioMap.get(epNum) || (hEp && !hEp.hindiCustomAudioLink ? defaultAudioUrl : undefined);
            if (hdAudioUrl) {
              if (!hEp) {
                hEp = createBorrowedEpisode('Hindi Dubbed', epNum);
                hindiEpisodes.push(hEp);
              }
              hEp.hindiCustomAudioLink = hdAudioUrl;
              if (!hEp.streamLink) {
                hEp.streamLink = fallbackVideoForEp || hdAudioUrl;
              }
            }

            const fdAudioUrl = fanDubAudioMap.get(epNum) || (fEp && !fEp.fanDubCustomAudioLink ? defaultAudioUrl : undefined);
            const fdAudioMode = fanDubAudioModeMap.get(epNum);
            if (fdAudioUrl) {
              if (!fEp) {
                fEp = createBorrowedEpisode('Hindi Fan Dubbed', epNum);
                fanEpisodes.push(fEp);
              }
              fEp.fanDubCustomAudioLink = fdAudioUrl;
              fEp.fanDubAudioMode = fdAudioMode || fEp.fanDubAudioMode || 'full';
              if (!fEp.hindiFanDubStreamLink) {
                fEp.hindiFanDubStreamLink = fallbackVideoForEp || fdAudioUrl;
              }
            } else if (fEp && fdAudioMode) {
              fEp.fanDubAudioMode = fdAudioMode;
            }

            const osAudioUrl = origAudioMap.get(epNum) || (oEp && !oEp.origCustomAudioLink ? defaultAudioUrl : undefined);
            if (osAudioUrl) {
              if (!oEp) {
                oEp = createBorrowedEpisode('Original / Eng Sub', epNum);
                origEpisodes.push(oEp);
              }
              oEp.origCustomAudioLink = osAudioUrl;
              if (!oEp.engSubStreamLink) {
                oEp.engSubStreamLink = fallbackVideoForEp || osAudioUrl;
              }
            }

            if (defaultAudioUrl && !hEp && !fEp && !oEp) {
              hEp = createBorrowedEpisode('Hindi Dubbed', epNum);
              hEp.hindiCustomAudioLink = defaultAudioUrl;
              hEp.streamLink = fallbackVideoForEp || defaultAudioUrl;
              hindiEpisodes.push(hEp);
            }
          });

        const sortTrackEpisodes = (list: EpisodeItem[]) => {
          list.sort((a, b) => {
            const aNum = typeof a.episodeNumber === 'number' ? a.episodeNumber : parseInt(String(a.episodeNumber), 10);
            const bNum = typeof b.episodeNumber === 'number' ? b.episodeNumber : parseInt(String(b.episodeNumber), 10);
            if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum;
            if (!Number.isNaN(aNum)) return -1;
            if (!Number.isNaN(bNum)) return 1;
            return 0;
          });
        };
        sortTrackEpisodes(hindiEpisodes);
        sortTrackEpisodes(fanEpisodes);
        sortTrackEpisodes(origEpisodes);

        // Detect row's default audio track for neutral numbered markers (F1=, FN1=, T1=, TB1=, Px1=, PD1=, Ep 1=, bare movie URL)
        const rawAudioCellLower = (rawAudioCell || '').toLowerCase();
        const hasFanAudioLabel =
          /\bfan[\s-]*dub(?:bed)?\b|\bfandub\b|\bfan\b/.test(rawAudioCellLower) &&
          !/official\s*hindi/.test(rawAudioCellLower);
        const hasOrigAudioLabel =
          /\b(?:orig(?:inal)?|eng(?:lish)?\s*sub)\b/.test(rawAudioCellLower) &&
          !/hindi|fan/.test(rawAudioCellLower);
        const hasRowFanLinks = fanEpisodes.length > 0 || hasFanDubHttp || isFanDubComingSoon;
        const hasRowHindiLinks = hindiEpisodes.length > 0 || hasHindiHttp || isHindiComingSoon;
        const defaultRowTrack: 'fan' | 'orig' | 'hindi' =
          hasFanAudioLabel || (hasRowFanLinks && !hasRowHindiLinks)
            ? 'fan'
            : hasOrigAudioLabel && !hasRowHindiLinks && !hasRowFanLinks
            ? 'orig'
            : 'hindi';

        // Unified HD1/FD1/OD1 (+ backward-compatible Px1/PD1/T1/TB1/F1/FN1/Ep/Fan/Orig) parser for PixelDrain, TeraBox & FileNext
        const parseUnifiedHostCell = (
          rawCell: string,
          opts: { isFileNextColumn: boolean; isTeraBoxColumn: boolean; isPixelDrainColumn?: boolean }
        ) => {
          const hindiMap = new Map<string, { seasonNumber: number; epNum: number; url: string }>();
          const fanMap = new Map<string, { seasonNumber: number; epNum: number; url: string }>();
          const origMap = new Map<string, { seasonNumber: number; epNum: number; url: string }>();
          let movieUrl: string | undefined;
          let movieFanUrl: string | undefined;
          let movieOrigUrl: string | undefined;
          if (!rawCell) {
            return { hindiMap, fanMap, origMap, movieUrl, movieFanUrl, movieOrigUrl };
          }
          const neutralTargetMap =
            defaultRowTrack === 'fan' ? fanMap : defaultRowTrack === 'orig' ? origMap : hindiMap;
          let rem = rawCell;
          const collect = (
            regex: RegExp,
            target: Map<string, { seasonNumber: number; epNum: number; url: string }>
          ) => {
            regex.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = regex.exec(rem)) !== null) {
              const sNum = m[1] ? Math.max(1, parseInt(m[1], 10)) : rowSeasonNumber;
              const epNum = parseInt(m[2], 10);
              const safeUrl = sanitizeStreamOrVaultUrl(m[3]);
              if (!Number.isNaN(epNum) && safeUrl) {
                const k = `${sNum}:${epNum}`;
                if (!target.has(k)) target.set(k, { seasonNumber: sNum, epNum, url: safeUrl });
              }
            }
            rem = rem.replace(regex, ' ');
          };

          // 1. Fan Dubbed numbered markers (ALWAYS fanMap)
          collect(
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:fd|fan\s*dub(?:bed)?|fan\s*file\s*next|file\s*next\s*fan|fn\s*fan|fan\s*fn|fan\s*f|fan\s*tera\s*box|tera\s*box\s*fan|tb\s*fan|fan\s*tb|fan\s*t|fan\s*pixel\s*drain|pixel\s*drain\s*fan|fan\s*px|fan\s*pd|fan)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi,
            fanMap
          );
          // 2. Original / Eng Sub numbered markers (ALWAYS origMap)
          collect(
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:od|os|orig(?:inal)?\s*(?:px|pd|pixel\s*drain|tb|terabox|fn|filenext)?|eng(?:lish)?\s*sub)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi,
            origMap
          );
          // 3. Explicit Hindi Dubbed numbered markers (ALWAYS hindiMap)
          collect(
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:hd|hindi\s*(?:px|pd|pixel\s*drain|tb|terabox|fn|filenext)?)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi,
            hindiMap
          );
          // 4. Neutral numbered markers -> route based on defaultRowTrack
          collect(
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(?:px|pd|pixel\s*drain|tb|t|terabox|tera\s*box|fn|f|filenext|file\s*next|ep|episode)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi,
            neutralTargetMap
          );

          // 5. Unnumbered movie-level markers: FD=, OD=, HD=, and neutral host prefixes
          const movieFanMatch = rem.match(/\b(?:fd|fan\s*dub(?:bed)?|fan)\b\s*[:=\-|]\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          if (movieFanMatch) {
            movieFanUrl = sanitizeStreamOrVaultUrl(movieFanMatch[1]) || undefined;
            rem = rem.replace(movieFanMatch[0], ' ');
          }
          const movieOrigMatch = rem.match(/\b(?:od|os|orig(?:inal)?)\b\s*[:=\-|]\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          if (movieOrigMatch) {
            movieOrigUrl = sanitizeStreamOrVaultUrl(movieOrigMatch[1]) || undefined;
            rem = rem.replace(movieOrigMatch[0], ' ');
          }
          const movieHindiExplicit = rem.match(/\bhd\b\s*[:=\-|]\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          if (movieHindiExplicit) {
            movieUrl = sanitizeStreamOrVaultUrl(movieHindiExplicit[1]) || undefined;
            rem = rem.replace(movieHindiExplicit[0], ' ');
          }
          const movieNeutralMatch = rem.match(/\b(?:px|pd|pixel\s*drain|tb|t|terabox|fn|f|filenext)\b\s*[:=\-|]\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          if (movieNeutralMatch) {
            const safeNeutral = sanitizeStreamOrVaultUrl(movieNeutralMatch[1]) || undefined;
            if (safeNeutral) {
              if (defaultRowTrack === 'fan' && !movieFanUrl) movieFanUrl = safeNeutral;
              else if (defaultRowTrack === 'orig' && !movieOrigUrl) movieOrigUrl = safeNeutral;
              else if (!movieUrl) movieUrl = safeNeutral;
            }
            rem = rem.replace(movieNeutralMatch[0], ' ');
          }

          // 6. Bare URL fallback for single-movie rows -> route based on defaultRowTrack
          const bareMatch = rem.match(/((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          const isKnownFnHost = (u: string) => /(?:filenext\.(?:in|com|net)|openfile\.one)/i.test(u);
          const isKnownTbHost = (u: string) => /(?:terabox|1024tera|1024terabox|terasharelink|nephobox|mirrobox|momerybox|tibibox|freeterabox)/i.test(u);
          const isKnownPxHost = (u: string) => /pixeldrain\.(?:com|net|dev|eu\.cc)/i.test(u);
          if (bareMatch) {
            const safeBare = sanitizeStreamOrVaultUrl(bareMatch[1]) || undefined;
            if (
              safeBare &&
              (opts.isTeraBoxColumn ||
                isKnownTbHost(safeBare) ||
                opts.isFileNextColumn ||
                isKnownFnHost(safeBare) ||
                Boolean(opts.isPixelDrainColumn) ||
                isKnownPxHost(safeBare))
            ) {
              if (defaultRowTrack === 'fan' && !movieFanUrl) movieFanUrl = safeBare;
              else if (defaultRowTrack === 'orig' && !movieOrigUrl) movieOrigUrl = safeBare;
              else if (!movieUrl) movieUrl = safeBare;
            }
          }
          if (!movieUrl && isFilm && hindiMap.has(`${rowSeasonNumber}:1`)) {
            movieUrl = hindiMap.get(`${rowSeasonNumber}:1`)?.url;
          } else if (!movieUrl && isFilm && hindiMap.size === 1) {
            movieUrl = Array.from(hindiMap.values())[0]?.url;
          }
          if (!movieFanUrl && isFilm && fanMap.has(`${rowSeasonNumber}:1`)) {
            movieFanUrl = fanMap.get(`${rowSeasonNumber}:1`)?.url;
          } else if (!movieFanUrl && isFilm && fanMap.size === 1) {
            movieFanUrl = Array.from(fanMap.values())[0]?.url;
          }
          if (!movieOrigUrl && isFilm && origMap.has(`${rowSeasonNumber}:1`)) {
            movieOrigUrl = origMap.get(`${rowSeasonNumber}:1`)?.url;
          } else if (!movieOrigUrl && isFilm && origMap.size === 1) {
            movieOrigUrl = Array.from(origMap.values())[0]?.url;
          }
          return { hindiMap, fanMap, origMap, movieUrl, movieFanUrl, movieOrigUrl };
        };

        const attachHostUrlsToTrack = (
          map: Map<string, { seasonNumber: number; epNum: number; url: string }>,
          episodes: EpisodeItem[],
          track: AudioType,
          idSuffix: string,
          field: 'teraBoxUrl' | 'fileNextUrl' | 'pixelDrainUrl',
          movieLevelUrl?: string
        ) => {
          map.forEach(({ seasonNumber: sNum, epNum, url }) => {
            let targetEp = episodes.find(
              (ep) => getEpNumValue(ep) === epNum && (ep.seasonNumber || rowSeasonNumber) === sNum
            );
            if (!targetEp && isFilm && epNum === 1 && episodes.length === 1) targetEp = episodes[0];
            if (!targetEp) {
              targetEp = createBorrowedEpisode(track, epNum);
              targetEp.seasonNumber = sNum;
              if (sNum > 1) targetEp.id = `ep-${dramaId}-s${sNum}-${idSuffix}-${isFilm ? 'movie' : epNum}`;
              episodes.push(targetEp);
            }
            targetEp[field] = url;
          });
          if (movieLevelUrl && isFilm) {
            if (episodes.length === 0) {
              const mEp = createBorrowedEpisode(track, 1);
              mEp[field] = movieLevelUrl;
              episodes.push(mEp);
            } else if (episodes[0] && !episodes[0][field]) {
              episodes[0][field] = movieLevelUrl;
            }
          }
        };

        // Parse PixelDrain column (HD1=/Px1=/PD1= -> Hindi Dubbed; FD1=/Fan Px1= -> Hindi Fan Dubbed; OD1=/Orig Px1= -> Original / Eng Sub)
        const pxParsed = parseUnifiedHostCell(rawPixelDrainCell || '', {
          isFileNextColumn: false,
          isTeraBoxColumn: false,
          isPixelDrainColumn: pixelDrainIdx >= 0,
        });
        const parsedMoviePixelDrain: string | undefined = pxParsed.movieUrl;
        if (rawPixelDrainCell) {
          attachHostUrlsToTrack(pxParsed.hindiMap, hindiEpisodes, 'Hindi Dubbed', 'HindiDubbed', 'pixelDrainUrl', pxParsed.movieUrl);
          attachHostUrlsToTrack(pxParsed.fanMap, fanEpisodes, 'Hindi Fan Dubbed', 'HindiFanDubbed', 'pixelDrainUrl', pxParsed.movieFanUrl);
          attachHostUrlsToTrack(pxParsed.origMap, origEpisodes, 'Original / Eng Sub', 'OriginalEngSub', 'pixelDrainUrl', pxParsed.movieOrigUrl);
          sortTrackEpisodes(hindiEpisodes);
          sortTrackEpisodes(fanEpisodes);
          sortTrackEpisodes(origEpisodes);
        }

        // Parse TeraBox column (HD1=/T1=/TB1= -> Hindi Dubbed; FD1=/Fan 1=/Fan T1= -> Hindi Fan Dubbed; OD1=/Orig 1= -> Original / Eng Sub)
        const tbParsed = parseUnifiedHostCell(rawTeraBoxCell || '', {
          isFileNextColumn: false,
          isTeraBoxColumn: teraBoxIdx >= 0,
        });
        const parsedMovieTeraBox: string | undefined = tbParsed.movieUrl;
        if (rawTeraBoxCell) {
          attachHostUrlsToTrack(tbParsed.hindiMap, hindiEpisodes, 'Hindi Dubbed', 'HindiDubbed', 'teraBoxUrl', tbParsed.movieUrl);
          attachHostUrlsToTrack(tbParsed.fanMap, fanEpisodes, 'Hindi Fan Dubbed', 'HindiFanDubbed', 'teraBoxUrl', tbParsed.movieFanUrl);
          attachHostUrlsToTrack(tbParsed.origMap, origEpisodes, 'Original / Eng Sub', 'OriginalEngSub', 'teraBoxUrl', tbParsed.movieOrigUrl);
          sortTrackEpisodes(hindiEpisodes);
          sortTrackEpisodes(fanEpisodes);
          sortTrackEpisodes(origEpisodes);
        }

        // Parse FileNext column (HD1=/F1=/FN1= -> Hindi Dubbed; FD1=/Fan F1= -> Hindi Fan Dubbed; OD1=/Orig 1= -> Original / Eng Sub)
        const fnParsed = parseUnifiedHostCell(rawFileNextCell || '', {
          isFileNextColumn: fileNextIdx >= 0,
          isTeraBoxColumn: false,
        });
        const parsedMovieFileNext: string | undefined = fnParsed.movieUrl;
        if (rawFileNextCell) {
          attachHostUrlsToTrack(fnParsed.hindiMap, hindiEpisodes, 'Hindi Dubbed', 'HindiDubbed', 'fileNextUrl', fnParsed.movieUrl);
          attachHostUrlsToTrack(fnParsed.fanMap, fanEpisodes, 'Hindi Fan Dubbed', 'HindiFanDubbed', 'fileNextUrl', fnParsed.movieFanUrl);
          attachHostUrlsToTrack(fnParsed.origMap, origEpisodes, 'Original / Eng Sub', 'OriginalEngSub', 'fileNextUrl', fnParsed.movieOrigUrl);
          sortTrackEpisodes(hindiEpisodes);
          sortTrackEpisodes(fanEpisodes);
          sortTrackEpisodes(origEpisodes);
        }

        // Parse Download column (d1=, d2=, S2 d1=, bare d= -> ALWAYS 1080p q1080; legacy dy=480p, dp=720p, di=1080p kept silently)
        const downloadByEpKey = new Map<
          string,
          { seasonNumber: number; epNum: number; links: DownloadQualityLinks }
        >();
        const parsedCompleteZipDownloads: DownloadQualityLinks = {};
        if (rawDownloadCell) {
          const numberedDlRegex =
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(dy|dp|di|d)\s*[-_#]?\s*(\d+)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
          let dm: RegExpExecArray | null;
          while ((dm = numberedDlRegex.exec(rawDownloadCell)) !== null) {
            const sNum = dm[1] ? Math.max(1, parseInt(dm[1], 10)) : rowSeasonNumber;
            const prefix = dm[2].toLowerCase();
            const epNum = parseInt(dm[3], 10);
            const safeDlUrl = sanitizeStreamOrVaultUrl(dm[4]);
            if (!Number.isNaN(epNum) && safeDlUrl) {
              const k = `${sNum}:${epNum}`;
              const entry = downloadByEpKey.get(k) || { seasonNumber: sNum, epNum, links: {} };
              if (prefix === 'dy' && !entry.links.q480) entry.links.q480 = safeDlUrl;
              else if (prefix === 'dp' && !entry.links.q720) entry.links.q720 = safeDlUrl;
              else if ((prefix === 'di' || prefix === 'd') && !entry.links.q1080) entry.links.q1080 = safeDlUrl;
              downloadByEpKey.set(k, entry);
            }
          }

          let strippedDl = rawDownloadCell.replace(
            /(?:\b(?:season|s)\s*0?(\d{1,2})\s*[-_:.\s]*)?\b(dy|dp|di|d)\s*[-_#]?\s*\d+\s*[:=\-|]?\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi,
            ' '
          );

          const unnumberedDlRegex =
            /\b(dy|dp|di|d)\b(?![-_#]?\s*\d)\s*[:=\-|]?\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
          let udm: RegExpExecArray | null;
          while ((udm = unnumberedDlRegex.exec(strippedDl)) !== null) {
            const prefix = udm[1].toLowerCase();
            const safeDlUrl = sanitizeStreamOrVaultUrl(udm[2]);
            if (safeDlUrl) {
              if (prefix === 'dy' && !parsedCompleteZipDownloads.q480) parsedCompleteZipDownloads.q480 = safeDlUrl;
              else if (prefix === 'dp' && !parsedCompleteZipDownloads.q720) parsedCompleteZipDownloads.q720 = safeDlUrl;
              else if ((prefix === 'di' || prefix === 'd') && !parsedCompleteZipDownloads.q1080) parsedCompleteZipDownloads.q1080 = safeDlUrl;
            }
          }

          strippedDl = strippedDl.replace(
            /\b(dy|dp|di|d)\b(?![-_#]?\s*\d)\s*[:=\-|]?\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi,
            ' '
          );
          const rawFallbackDlMatch = strippedDl.match(/((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
          if (rawFallbackDlMatch) {
            const safeRawDl = sanitizeStreamOrVaultUrl(rawFallbackDlMatch[1]);
            if (safeRawDl && !parsedCompleteZipDownloads.q1080) {
              parsedCompleteZipDownloads.q1080 = safeRawDl;
            }
          }

          downloadByEpKey.forEach(({ seasonNumber: sNum, epNum, links }) => {
            let hEp = hindiEpisodes.find(
              (ep) =>
                getEpNumValue(ep) === epNum &&
                (ep.seasonNumber || rowSeasonNumber) === sNum
            );
            if (!hEp && isFilm && epNum === 1 && hindiEpisodes.length === 1) {
              hEp = hindiEpisodes[0];
            }
            if (!hEp) {
              hEp = createBorrowedEpisode('Hindi Dubbed', epNum);
              hEp.seasonNumber = sNum;
              if (sNum > 1) {
                hEp.id = `ep-${dramaId}-s${sNum}-HindiDubbed-${isFilm ? 'movie' : epNum}`;
              }
              hindiEpisodes.push(hEp);
            }
            hEp.downloadLinks = {
              ...(hEp.downloadLinks || {}),
              ...links,
            };
          });

          if (
            isFilm &&
            (parsedCompleteZipDownloads.q480 ||
              parsedCompleteZipDownloads.q720 ||
              parsedCompleteZipDownloads.q1080)
          ) {
            if (hindiEpisodes.length === 0) {
              const mEp = createBorrowedEpisode('Hindi Dubbed', 1);
              mEp.downloadLinks = { ...parsedCompleteZipDownloads };
              hindiEpisodes.push(mEp);
            } else if (hindiEpisodes[0]) {
              hindiEpisodes[0].downloadLinks = {
                ...parsedCompleteZipDownloads,
                ...(hindiEpisodes[0].downloadLinks || {}),
              };
            }
          }
          sortTrackEpisodes(hindiEpisodes);
        }

        const hasCompleteZipDl = Boolean(
          parsedCompleteZipDownloads.q480 ||
            parsedCompleteZipDownloads.q720 ||
            parsedCompleteZipDownloads.q1080
        );
        const resolvedCompleteZipDownloads: DownloadQualityLinks | undefined =
          !isFilm && hasCompleteZipDl ? { ...parsedCompleteZipDownloads } : undefined;
        const resolvedMovieDownloadLinks: DownloadQualityLinks | undefined = isFilm
          ? (() => {
              const epDl = hindiEpisodes[0]?.downloadLinks;
              const merged: DownloadQualityLinks = {
                q480: epDl?.q480 || parsedCompleteZipDownloads.q480,
                q720: epDl?.q720 || parsedCompleteZipDownloads.q720,
                q1080: epDl?.q1080 || parsedCompleteZipDownloads.q1080,
              };
              return merged.q480 || merged.q720 || merged.q1080 ? merged : undefined;
            })()
          : undefined;

        const resolvedMovieHindiStream =
          hindiParsed.movieStreamUrl ||
          (isFilm && hindiAudioMap.size > 0
            ? hindiEpisodes[0]?.streamLink || origParsed.movieStreamUrl || fanParsed.movieStreamUrl
            : undefined);
        const resolvedMovieFanDubStream =
          fanParsed.movieStreamUrl ||
          (isFilm && fanDubAudioMap.size > 0
            ? fanEpisodes[0]?.hindiFanDubStreamLink || origParsed.movieStreamUrl || hindiParsed.movieStreamUrl
            : undefined);
        const resolvedMovieOrigStream =
          origParsed.movieStreamUrl ||
          (isFilm && origAudioMap.size > 0
            ? origEpisodes[0]?.engSubStreamLink || hindiParsed.movieStreamUrl || fanParsed.movieStreamUrl
            : undefined);
        const resolvedMoviePixelDrain = parsedMoviePixelDrain;
        const resolvedMovieTeraBox = parsedMovieTeraBox;
        const resolvedMovieFileNext = parsedMovieFileNext;

        // Strict Official Hindi Dubbed check: NEVER mark as Hindi Dubbed solely from neutral download/PixelDrain/TeraBox/FileNext links
        const hasHindiPlayable =
          hasHindiHttp ||
          hindiAudioMap.size > 0 ||
          hindiEpisodes.some((ep) =>
            Boolean(ep.streamLink || ep.hindiCustomAudioLink)
          ) ||
          Boolean(resolvedMovieHindiStream);
        const hasFanDubPlayable =
          hasFanDubHttp ||
          fanDubAudioMap.size > 0 ||
          fanEpisodes.some((ep) =>
            Boolean(ep.hindiFanDubStreamLink || ep.fanDubCustomAudioLink)
          ) ||
          Boolean(resolvedMovieFanDubStream);
        const hasOrigPlayable =
          hasOrigHttp ||
          origAudioMap.size > 0 ||
          origEpisodes.some((ep) =>
            Boolean(ep.engSubStreamLink || ep.origCustomAudioLink || ep.pixelDrainUrl || ep.teraBoxUrl || ep.fileNextUrl)
          ) ||
          Boolean(resolvedMovieOrigStream || resolvedMoviePixelDrain || resolvedMovieTeraBox || resolvedMovieFileNext);

        const availableAudios: AudioType[] = [];
        if (hasHindiPlayable) availableAudios.push('Hindi Dubbed');
        if (hasFanDubPlayable) availableAudios.push('Hindi Fan Dubbed');
        if (hasOrigPlayable) availableAudios.push('Original / Eng Sub');

        const filteredComingSoonAudios = comingSoonAudios.filter((a) => {
          if (a === 'Hindi Dubbed' && hasHindiPlayable) return false;
          if ((a === 'Hindi Fan Dubbed' || a === 'Fan Dubbed') && hasFanDubPlayable) return false;
          if (a === 'Original / Eng Sub' && hasOrigPlayable) return false;
          return true;
        });

        const defaultAudio: AudioType =
          availableAudios[0] || (filteredComingSoonAudios[0] ? filteredComingSoonAudios[0] : 'Original / Eng Sub');

        const applyEpisodeThumbnailsAndSubtitles = (eps: EpisodeItem[]) => {
          const hasDramaSubs = Object.keys(dramaSubtitles).length > 0;
          eps.forEach((ep) => {
            const epNum =
              typeof ep.episodeNumber === 'number'
                ? ep.episodeNumber
                : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
            const matchedThumb =
              (epNum > 0 && parsedEpisodeThumbnails?.[epNum]) || parsedDefaultThumbnail;
            if (matchedThumb) {
              ep.thumbnailUrl = matchedThumb;
            }
            const epSubsMap =
              (epNum > 0 && episodeSubtitles[epNum]) ||
              ((isFilm || ep.episodeNumber === 'Full Movie') && episodeSubtitles[1]) ||
              (isFilm && hasDramaSubs ? dramaSubtitles : undefined);
            if (epSubsMap && Object.keys(epSubsMap).length > 0) {
              ep.subtitles = { ...epSubsMap };
              ep.subtitleLink = Object.values(epSubsMap)[0]?.url;
            }
          });
        };

        const parsedEpisodes = [...hindiEpisodes, ...fanEpisodes, ...origEpisodes];
        applyEpisodeThumbnailsAndSubtitles(parsedEpisodes);
        if (parsedSubtitleTracks.length > 0) {
          parsedEpisodes.forEach((ep) => {
            const epNum =
              typeof ep.episodeNumber === 'number'
                ? ep.episodeNumber
                : ep.episodeNumber === 'Full Movie'
                ? 1
                : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
            const scoped = isFilm
              ? parsedSubtitleTracks
              : epNum > 0
              ? parsedSubtitleTracks.filter((s) =>
                  s.label.toLowerCase().includes(`(ep ${epNum})`)
                )
              : [];
            ep.subtitleTracks = scoped.length > 0 ? scoped : undefined;
          });
        }

        // Parse total planned episodes from Details (supports both "16 Episodes" and "Year: 2024, Episodes: 40, Status: ...")
        const plannedTotal = parsePlannedEpisodesFromDetails(detailsRaw);

        const computeTrackStats = (eps: EpisodeItem[]) => {
          let maxEp = 0;
          let hasExplicitEp = false;
          let isFullPack = false;

          eps.forEach((ep) => {
            if (typeof ep.episodeNumber === 'number') {
              hasExplicitEp = true;
              if (ep.episodeNumber > maxEp) maxEp = ep.episodeNumber;
            } else if (typeof ep.episodeNumber === 'string') {
              const rangeParts = ep.episodeNumber.match(/(\d+)\s*-\s*(\d+)/);
              if (rangeParts) {
                hasExplicitEp = true;
                const endNum = parseInt(rangeParts[2], 10);
                if (endNum > maxEp) maxEp = endNum;
              } else {
                const singleInStr = ep.episodeNumber.match(/(\d+)/);
                if (singleInStr) {
                  hasExplicitEp = true;
                  const n = parseInt(singleInStr[1], 10);
                  if (n > maxEp) maxEp = n;
                } else {
                  isFullPack = true;
                }
              }
            }
          });

          return { maxEp, hasExplicitEp, isFullPack };
        };

        const parseActiveTrackSchedules = (
          schedStr: string,
          allEps: EpisodeItem[],
          t1Val: string | undefined,
          t2Val: string | undefined,
          t3Val: string | undefined,
          csAudios: AudioType[] | undefined,
          plannedTotalVal: number,
          isMovieVal: boolean
        ) => {
          const cleanSched = (schedStr || '').trim();
          if (!cleanSched) return [];

          const prefixRegex = /\b(t1|t2|t3|hindi\s*dub(?:bed)?|fan\s*dub(?:bed)?|orig(?:inal)?)\b\s*[:=\-]?\s*([^,|;\n]+)/gi;
          const perTrackMap: Partial<Record<'t1' | 't2' | 't3', string>> = {};
          let hasPerTrackPrefixes = false;
          let m: RegExpExecArray | null;

          while ((m = prefixRegex.exec(cleanSched)) !== null) {
            hasPerTrackPrefixes = true;
            const tag = m[1].toLowerCase();
            const val = m[2].trim();
            if (!val) continue;
            if (tag === 't1' || tag.startsWith('hindi')) {
              perTrackMap.t1 = val;
            } else if (tag === 't2' || tag.startsWith('fan')) {
              perTrackMap.t2 = val;
            } else if (tag === 't3' || tag.startsWith('orig')) {
              perTrackMap.t3 = val;
            }
          }

          const tracksConfig: Array<{
            key: 't1' | 't2' | 't3';
            audio: AudioType;
            shortLabel: string;
            rawVal: string | undefined;
            eps: EpisodeItem[];
            isCs: boolean;
          }> = [
            {
              key: 't1',
              audio: 'Hindi Dubbed',
              shortLabel: 'Hindi',
              rawVal: t1Val,
              eps: allEps.filter((e) => e.audio === 'Hindi Dubbed'),
              isCs: Boolean(csAudios?.includes('Hindi Dubbed')),
            },
            {
              key: 't2',
              audio: 'Hindi Fan Dubbed',
              shortLabel: 'Fan Dub',
              rawVal: t2Val,
              eps: allEps.filter((e) => e.audio === 'Hindi Fan Dubbed' || e.audio === 'Fan Dubbed'),
              isCs: Boolean(csAudios?.some((a) => a.toLowerCase().includes('fan'))),
            },
            {
              key: 't3',
              audio: 'Original / Eng Sub',
              shortLabel: 'Orig',
              rawVal: t3Val,
              eps: allEps.filter((e) => e.audio === 'Original / Eng Sub'),
              isCs: Boolean(csAudios?.includes('Original / Eng Sub')),
            },
          ];

          const activeList: NonNullable<DramaItem['activeTrackSchedules']> = [];

          tracksConfig.forEach((tr) => {
            const hasHttpLink = Boolean(tr.rawVal && /(?:https?|afp_vault):\/\//i.test(tr.rawVal));
            const stats = computeTrackStats(tr.eps);
            const trackMaxEp = stats.maxEp;
            const isFullPack = stats.isFullPack;
            const isComingSoon = tr.isCs && !hasHttpLink;

            const isCompleted = !isComingSoon && hasHttpLink && (
              (plannedTotalVal > 0 && trackMaxEp >= plannedTotalVal) ||
              isFullPack ||
              isMovieVal
            );
            if (isCompleted) return;

            const isOngoing = hasHttpLink && trackMaxEp > 0 && (plannedTotalVal === 0 || trackMaxEp < plannedTotalVal) && !isFullPack;
            if (!isOngoing && !isComingSoon) return;

            const scheduleText = hasPerTrackPrefixes
              ? (perTrackMap[tr.key] || '')
              : cleanSched;

            if (!scheduleText) return;

            activeList.push({
              key: tr.key,
              audio: tr.audio,
              shortLabel: tr.shortLabel,
              scheduleText,
              currentEp: trackMaxEp,
              totalEp: plannedTotalVal,
              isComingSoon,
            });
          });

          return activeList;
        };

        // Find highest uploaded episode number and explicit episode tags across all tracks
        const overallStats = computeTrackStats(parsedEpisodes);
        const maxUploadedEp = overallStats.maxEp;
        const hasExplicitEpNumbers = overallStats.hasExplicitEp;
        const hasSingleFullPack = overallStats.isFullPack;

        // AUTOMATIC STATUS DETECTION + structured Details Status fallback:
        const statusColRaw = statusIdx >= 0 ? row[statusIdx]?.trim() || '' : '';
        const detailsStatusFragment = detailsRaw.match(/\bstatus\s*[:=\-]?\s*([^\n;]+)/i)?.[1]?.trim() || '';
        const effectiveStatusSource = statusColRaw || detailsStatusFragment;

        let dramaStatus: DramaStatus = 'Completed (Full Series)';
        let statusText = isFilm ? 'Completed (Full Movie)' : 'Completed (Full Series)';

        if (!hasAnyHttp) {
          dramaStatus = 'Coming Soon';
          statusText = 'Coming Soon';
        } else if (isFilm) {
          dramaStatus = 'Completed (Full Series)';
          statusText = 'Completed (Full Movie)';
        } else if (/completed|complete|finished|full\s*series/i.test(effectiveStatusSource) && !/ongoing|coming\s*soon/i.test(effectiveStatusSource)) {
          dramaStatus = 'Completed (Full Series)';
          statusText = 'Completed (Full Series)';
        } else if (hasExplicitEpNumbers && plannedTotal > 0 && maxUploadedEp < plannedTotal && !hasSingleFullPack) {
          dramaStatus = 'Now Streaming (Ongoing)';
          statusText = `Now Streaming Ep ${maxUploadedEp}`;
        } else if (hasExplicitEpNumbers && plannedTotal === 0 && maxUploadedEp > 0 && !hasSingleFullPack) {
          dramaStatus = 'Now Streaming (Ongoing)';
          statusText = `Now Streaming Ep ${maxUploadedEp}`;
        } else if (/ongoing|airing|streaming/i.test(effectiveStatusSource)) {
          dramaStatus = 'Now Streaming (Ongoing)';
          statusText = 'Now Streaming (Ongoing)';
        } else {
          dramaStatus = 'Completed (Full Series)';
          statusText = 'Completed (Full Series)';
        }

        let totalEpCount = plannedTotal > 0 ? plannedTotal : parsedEpisodes.length > 0 ? parsedEpisodes.length : (isFilm ? 1 : 16);

        const parsedSheetClips: ClipItem[] = parseSheetClipsCell(rawClipsCell).map((entry) => ({
          id: `sheet-clip-${dramaId}-${entry.index}`,
          dramaId,
          title: cleanTitle,
          label: entry.label,
          episodeNumber: 1,
          streamUrl: entry.url,
          poster: (poster && poster.startsWith('http')) ? poster : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700',
          backdrop: (poster && poster.startsWith('http')) ? poster : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200',
          thumbnailUrl: parsedDefaultThumbnail,
          audio: defaultAudio,
          sourceType: 'sheet',
          category: dramaCategory,
          tags: parsedTags.length > 0 ? Array.from(new Set(parsedTags)) : [dramaCategory, defaultAudio],
          synopsis: synopsisVal || `Watch ${cleanTitle} highlight clip on AsiaFlix Prime.`,
          telegramUrl: primaryLink,
        }));

        const parsedSheetMusicVideos: MusicVideoItem[] = parseSheetMusicVideosCell(
          rawClipsCell,
          rawAudioCell,
          rawThumbnailCell,
          rawSubtitleCell,
          {
            dramaId,
            dramaTitle: cleanTitle,
            cast: parsedCast.length > 0 ? parsedCast : undefined,
            director: directorVal || undefined,
            category: dramaCategory,
            subCategory: effectiveSubCategory || undefined,
            releaseYear,
            fallbackThumbnail:
              parsedDefaultThumbnail ||
              rawHeroBanner2Url ||
              rawHeroBannerUrl ||
              (poster && poster.startsWith('http') ? poster : undefined),
          }
        );

        // Build current row's season metadata snapshot
        const resolvedPosterUrl = (poster && poster.startsWith('http')) ? poster : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700';
        const resolvedBackdropUrl = rawHeroBannerUrl || ((poster && poster.startsWith('http')) ? poster : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200');
        const currentRowSeasonItem: DramaSeasonItem = {
          seasonNumber: rowSeasonNumber,
          label: `Season ${rowSeasonNumber}`,
          title: rawTitleClean,
          releaseYear,
          poster: poster && poster.startsWith('http') ? poster : undefined,
          backdrop: rawHeroBannerUrl || (poster && poster.startsWith('http') ? poster : undefined),
          heroBanner: rawHeroBannerUrl,
          heroBanner2: rawHeroBanner2Url,
          groupPostUrl: rawGroupPostUrl,
          groupPostImage: rawGroupPostUrl,
          thumbnailUrl: parsedDefaultThumbnail,
          synopsis: synopsisVal || undefined,
          totalEpisodes: plannedTotal > 0 ? plannedTotal : parsedEpisodes.length || undefined,
          statusText: statusText || undefined,
          details: detailsRaw || undefined,
          schedule: scheduleRaw || undefined,
          telegramUrl: primaryLink,
          episodes: [...parsedEpisodes],
        };

        // If title already seen in another row
        if (parsedDramasMap.has(dramaId)) {
          const prev = parsedDramasMap.get(dramaId)!;
          if (titleSeasonInfo.hasExplicitSeason) {
            prev.title = titleSeasonInfo.baseTitle;
          }
          if (hasHindiHttp && !prev.telegramHindi) prev.telegramHindi = tHindi;
          if (hasFanDubHttp && !prev.telegramFanDub) prev.telegramFanDub = tFanDub;
          if (hasOrigHttp && !prev.telegramOrig) prev.telegramOrig = tOrig;
          if (poster && poster.startsWith('http') && !prev.poster.startsWith('http')) {
            prev.poster = poster;
            prev.backdrop = poster;
          }
          if (rawHeroBannerUrl && !prev.heroBanner) {
            prev.heroBanner = rawHeroBannerUrl;
          }
          if (rawHeroBanner2Url && !prev.heroBanner2) {
            prev.heroBanner2 = rawHeroBanner2Url;
          }
          if (rawGroupPostUrl && !prev.groupPostUrl) {
            prev.groupPostUrl = rawGroupPostUrl;
          }
          if (rawGroupPostUrl && !prev.groupPostImage) {
            prev.groupPostImage = rawGroupPostUrl;
          }
          if (directorVal && !prev.director) {
            prev.director = directorVal;
          }
          if (parsedDefaultThumbnail && !prev.thumbnailUrl) {
            prev.thumbnailUrl = parsedDefaultThumbnail;
          }
          if (parsedEpisodeThumbnails) {
            prev.episodeThumbnails = { ...(prev.episodeThumbnails || {}), ...parsedEpisodeThumbnails };
          }
          if (detailsRaw && !prev.details) prev.details = detailsRaw;
          if (hasExplicitReleaseYear && releaseYear >= 1950 && releaseYear <= 2030 && prev.releaseYear === 2026 && releaseYear !== 2026) {
            prev.releaseYear = releaseYear;
          }
          if (scheduleRaw && !prev.schedule) prev.schedule = scheduleRaw;
          else if (scheduleRaw && prev.schedule && !prev.schedule.includes(scheduleRaw)) {
            prev.schedule = `${prev.schedule}, ${scheduleRaw}`;
          }
          if (statusText && !prev.statusText) prev.statusText = statusText;
          if (ageRating && !prev.ageRating) prev.ageRating = ageRating;
          if (subCategory && !prev.subCategory) prev.subCategory = subCategory;
          if (issueVal && !prev.issueText) prev.issueText = issueVal;
          if (issueFixedVal && !prev.issueFixedText) prev.issueFixedText = issueFixedVal;
          if (dramaStatus === 'Now Streaming (Ongoing)') {
            prev.status = 'Now Streaming (Ongoing)';
          }
          availableAudios.forEach((a) => {
            if (!prev.availableAudios.includes(a)) prev.availableAudios.push(a);
          });
          if (filteredComingSoonAudios.length > 0) {
            const filteredCs = filteredComingSoonAudios.filter((a) => {
              if (a === 'Hindi Dubbed' && (prev.telegramHindi || prev.episodes.some((e) => e.audio === 'Hindi Dubbed' && Boolean(e.streamLink)))) return false;
              if ((a === 'Hindi Fan Dubbed' || a === 'Fan Dubbed') && (prev.telegramFanDub || prev.episodes.some((e) => (e.audio === 'Hindi Fan Dubbed' || e.audio === 'Fan Dubbed') && Boolean(e.hindiFanDubStreamLink)))) return false;
              if (a === 'Original / Eng Sub' && (prev.telegramOrig || prev.episodes.some((e) => e.audio === 'Original / Eng Sub' && Boolean(e.engSubStreamLink)))) return false;
              return true;
            });
            prev.comingSoonAudios = Array.from(new Set([...(prev.comingSoonAudios || []), ...filteredCs]));
          }
          if (parsedCast.length > 0) {
            const cleanExistingCast = (prev.cast || []).filter(
              (c) => c && !/^(?:asiaflix exclusive|asiaflix prime|top asian cast)$/i.test(c.trim())
            );
            const mergedCastList = Array.from(new Set([...cleanExistingCast, ...parsedCast]));
            prev.cast = mergedCastList;
            prev.leadCast = Array.from(new Set([...(prev.leadCast || []), ...parsedCast]));
          }
          if (parsedGenres.length > 0 || parsedTags.length > 0) {
            const cleanExistingTags = (prev.tags || []).filter(
              (t) => t && !/dubbed|eng sub/i.test(t)
            );
            prev.tags = Array.from(new Set([...parsedGenres, ...cleanExistingTags, ...parsedTags]));
            prev.hashtags = Array.from(new Set([...(prev.hashtags || []), ...parsedTags, ...parsedGenres]));
          }
          // Merge parsed episodes avoiding duplicates while combining Telegram, Stream & Custom Audio links
          const existingEpById = new Map(prev.episodes.map((e) => [e.id, e]));
          parsedEpisodes.forEach((ep) => {
            const existing = existingEpById.get(ep.id);
            if (!existing) {
              prev.episodes.push(ep);
              existingEpById.set(ep.id, ep);
            } else {
              if (ep.telegramUrl && !existing.telegramUrl) existing.telegramUrl = ep.telegramUrl;
              if (ep.streamLink && !existing.streamLink) existing.streamLink = ep.streamLink;
              if (ep.pixelDrainUrl && !existing.pixelDrainUrl) existing.pixelDrainUrl = ep.pixelDrainUrl;
              if (ep.teraBoxUrl && !existing.teraBoxUrl) existing.teraBoxUrl = ep.teraBoxUrl;
              if (ep.fileNextUrl && !existing.fileNextUrl) existing.fileNextUrl = ep.fileNextUrl;
              if (ep.downloadLinks) {
                existing.downloadLinks = {
                  ...(ep.downloadLinks || {}),
                  ...(existing.downloadLinks || {}),
                };
              }
              if (ep.hindiFanDubStreamLink && !existing.hindiFanDubStreamLink) existing.hindiFanDubStreamLink = ep.hindiFanDubStreamLink;
              if (ep.engSubStreamLink && !existing.engSubStreamLink) existing.engSubStreamLink = ep.engSubStreamLink;
              if (ep.hindiCustomAudioLink && !existing.hindiCustomAudioLink) existing.hindiCustomAudioLink = ep.hindiCustomAudioLink;
              if (ep.fanDubCustomAudioLink && !existing.fanDubCustomAudioLink) existing.fanDubCustomAudioLink = ep.fanDubCustomAudioLink;
              if (ep.fanDubAudioMode && (!existing.fanDubAudioMode || ep.fanDubAudioMode === 'voice_only')) existing.fanDubAudioMode = ep.fanDubAudioMode;
              if (ep.origCustomAudioLink && !existing.origCustomAudioLink) existing.origCustomAudioLink = ep.origCustomAudioLink;
              if (ep.thumbnailUrl && !existing.thumbnailUrl) existing.thumbnailUrl = ep.thumbnailUrl;
              if (ep.subtitles) {
                existing.subtitles = { ...(existing.subtitles || {}), ...ep.subtitles };
              }
              if (ep.subtitleLink && !existing.subtitleLink) existing.subtitleLink = ep.subtitleLink;
            }
          });
          // Cross-row single-video sharing: scoped by (seasonNumber + epNum) so S1 and S2 never cross-borrow streams
          const sharedVideoByEp = new Map<string, string>();
          prev.episodes.forEach((ep) => {
            const epNum =
              typeof ep.episodeNumber === 'number'
                ? ep.episodeNumber
                : ep.episodeNumber === 'Full Movie'
                ? 1
                : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
            const sKey = `${ep.seasonNumber || 1}:${epNum}`;
            const candidateVid = ep.engSubStreamLink || ep.streamLink || ep.hindiFanDubStreamLink;
            if (epNum > 0 && candidateVid && !sharedVideoByEp.has(sKey)) {
              sharedVideoByEp.set(sKey, candidateVid);
            }
          });
          prev.episodes.forEach((ep) => {
            const epNum =
              typeof ep.episodeNumber === 'number'
                ? ep.episodeNumber
                : ep.episodeNumber === 'Full Movie'
                ? 1
                : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
            const sKey = `${ep.seasonNumber || 1}:${epNum}`;
            const sharedVid = epNum > 0 ? sharedVideoByEp.get(sKey) : undefined;
            if (ep.audio === 'Hindi Dubbed' && ep.hindiCustomAudioLink && !ep.streamLink) {
              ep.streamLink = sharedVid || ep.hindiCustomAudioLink;
              if (!prev.availableAudios.includes('Hindi Dubbed')) prev.availableAudios.push('Hindi Dubbed');
            }
            if ((ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed') && ep.fanDubCustomAudioLink && !ep.hindiFanDubStreamLink) {
              ep.hindiFanDubStreamLink = sharedVid || ep.fanDubCustomAudioLink;
              if (!prev.availableAudios.includes('Hindi Fan Dubbed')) prev.availableAudios.push('Hindi Fan Dubbed');
            }
            if (ep.audio === 'Original / Eng Sub' && ep.origCustomAudioLink && !ep.engSubStreamLink) {
              ep.engSubStreamLink = sharedVid || ep.origCustomAudioLink;
              if (!prev.availableAudios.includes('Original / Eng Sub')) prev.availableAudios.push('Original / Eng Sub');
            }
          });
          if (prev.thumbnailUrl || prev.episodeThumbnails) {
            prev.episodes.forEach((ep) => {
              if (!ep.thumbnailUrl) {
                const epNum =
                  typeof ep.episodeNumber === 'number'
                    ? ep.episodeNumber
                    : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
                const fallbackThumb = (epNum > 0 && prev.episodeThumbnails?.[epNum]) || prev.thumbnailUrl;
                if (fallbackThumb) ep.thumbnailUrl = fallbackThumb;
              }
            });
          }
          if (parsedTrailerUrl && !prev.trailerUrl) prev.trailerUrl = parsedTrailerUrl;
          if (resolvedMovieHindiStream && !prev.movieStreamLink) prev.movieStreamLink = resolvedMovieHindiStream;
          if (resolvedMoviePixelDrain && !prev.moviePixelDrainUrl) prev.moviePixelDrainUrl = resolvedMoviePixelDrain;
          if (resolvedMovieTeraBox && !prev.movieTeraBoxUrl) prev.movieTeraBoxUrl = resolvedMovieTeraBox;
          if (resolvedMovieFileNext && !prev.movieFileNextUrl) prev.movieFileNextUrl = resolvedMovieFileNext;
          if (resolvedMovieFanDubStream && !prev.movieFanDubStreamLink) prev.movieFanDubStreamLink = resolvedMovieFanDubStream;
          if (resolvedMovieOrigStream && !prev.movieEngSubStreamLink) prev.movieEngSubStreamLink = resolvedMovieOrigStream;
          if (resolvedMovieDownloadLinks) {
            prev.movieDownloadLinks = {
              ...(resolvedMovieDownloadLinks || {}),
              ...(prev.movieDownloadLinks || {}),
            };
          }
          if (resolvedCompleteZipDownloads) {
            prev.completeZipDownloads = {
              ...(resolvedCompleteZipDownloads || {}),
              ...(prev.completeZipDownloads || {}),
            };
          }
          if (Object.keys(dramaSubtitles).length > 0) {
            prev.subtitles = { ...(prev.subtitles || {}), ...dramaSubtitles };
            if (!prev.subtitleLink) prev.subtitleLink = Object.values(dramaSubtitles)[0]?.url;
          }
          if (parsedSubtitleTracks.length > 0) {
            const existingSubs = prev.subtitleTracks || [];
            const mergedSubs = [...existingSubs];
            parsedSubtitleTracks.forEach((s) => {
              if (!mergedSubs.some((x) => x.url === s.url)) mergedSubs.push(s);
            });
            prev.subtitleTracks = mergedSubs;
          }
          if (parsedSheetClips.length > 0) {
            const existingClips = prev.clips || [];
            const mergedClips = [...existingClips];
            parsedSheetClips.forEach((c) => {
              if (!mergedClips.some((x) => x.streamUrl === c.streamUrl)) {
                mergedClips.push(c);
              }
            });
            prev.clips = mergedClips;
          }
          if (parsedSheetMusicVideos.length > 0) {
            const existingMvs = prev.musicVideos || [];
            const mergedMvs = [...existingMvs];
            parsedSheetMusicVideos.forEach((mv) => {
              if (!mergedMvs.some((x) => x.id === mv.id || x.streamUrl === mv.streamUrl)) {
                mergedMvs.push(mv);
              }
            });
            prev.musicVideos = mergedMvs;
          }
          if (prev.episodes.length > (prev.totalEpisodes || 0)) {
            prev.totalEpisodes = prev.episodes.length;
          }
          // Recompute activeTrackSchedules for merged item
          const prevPlannedTotal = prev.details ? parsePlannedEpisodesFromDetails(prev.details) : 0;
          prev.activeTrackSchedules = parseActiveTrackSchedules(
            prev.schedule || '',
            prev.episodes,
            prev.telegramHindi,
            prev.telegramFanDub,
            prev.telegramOrig,
            prev.comingSoonAudios,
            prevPlannedTotal,
            Boolean(prev.isMovie)
          );
          // Consolidate seasons list cleanly across merged rows
          const mergedSeasons: DramaSeasonItem[] = prev.seasons && prev.seasons.length > 0
            ? [...prev.seasons]
            : [
                {
                  seasonNumber: prev.seasonNumber || 1,
                  label: `Season ${prev.seasonNumber || 1}`,
                  title: prev.title,
                  releaseYear: prev.releaseYear,
                  poster: prev.poster,
                  backdrop: prev.backdrop,
                  heroBanner: prev.heroBanner,
                  heroBanner2: prev.heroBanner2,
                  groupPostUrl: prev.groupPostUrl,
                  groupPostImage: prev.groupPostImage || prev.groupPostUrl,
                  thumbnailUrl: prev.thumbnailUrl,
                  synopsis: prev.synopsis,
                  totalEpisodes: prev.totalEpisodes,
                  statusText: prev.statusText,
                  details: prev.details,
                  schedule: prev.schedule,
                  telegramUrl: prev.telegramUrl,
                  episodes: prev.episodes.filter((e) => (e.seasonNumber || prev.seasonNumber || 1) === (prev.seasonNumber || 1)),
                },
              ];
          const existingSeasonIdx = mergedSeasons.findIndex((s) => s.seasonNumber === rowSeasonNumber);
          if (existingSeasonIdx >= 0) {
            const prevS = mergedSeasons[existingSeasonIdx];
            const epMap = new Map(prevS.episodes.map((e) => [e.id, e]));
            currentRowSeasonItem.episodes.forEach((ep) => {
              if (!epMap.has(ep.id)) prevS.episodes.push(ep);
            });
            if (currentRowSeasonItem.poster && !prevS.poster) prevS.poster = currentRowSeasonItem.poster;
            if (currentRowSeasonItem.heroBanner && !prevS.heroBanner) prevS.heroBanner = currentRowSeasonItem.heroBanner;
            if (currentRowSeasonItem.heroBanner2 && !prevS.heroBanner2) prevS.heroBanner2 = currentRowSeasonItem.heroBanner2;
            if (currentRowSeasonItem.groupPostUrl && !prevS.groupPostUrl) prevS.groupPostUrl = currentRowSeasonItem.groupPostUrl;
            if (currentRowSeasonItem.groupPostImage && !prevS.groupPostImage) prevS.groupPostImage = currentRowSeasonItem.groupPostImage;
            if (currentRowSeasonItem.synopsis && !prevS.synopsis) prevS.synopsis = currentRowSeasonItem.synopsis;
          } else {
            mergedSeasons.push(currentRowSeasonItem);
          }
          mergedSeasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
          prev.seasons = mergedSeasons;

          // Move duplicate drama to the latest position in the map
          parsedDramasMap.delete(dramaId);
          parsedDramasMap.set(dramaId, prev);
          if (isBannerRow) {
            const existingBannerIdx = parsedHeroBanners.findIndex((b) => b.dramaId === prev.id);
            const updatedBanner: HeroBannerSlide = {
              id: `banner-${dramaId}`,
              title: prev.title,
              backdropUrl: rawHeroBannerUrl || prev.heroBanner || prev.backdrop,
              backdropUrl2: rawHeroBanner2Url || prev.heroBanner2,
              posterUrl: prev.poster,
              audio: prev.defaultAudio,
              category: prev.category,
              releaseYear: prev.releaseYear,
              rating: prev.rating,
              scheduleInfo: prev.details || prev.schedule || '1080p FHD',
              synopsis: prev.synopsis,
              badge: prev.subCategory || '🔥 VIP PICK',
              telegramUrl: prev.telegramUrl,
              isActive: true,
              dramaId: prev.id,
            };
            if (existingBannerIdx >= 0) {
              parsedHeroBanners[existingBannerIdx] = updatedBanner;
            } else {
              parsedHeroBanners.push(updatedBanner);
            }
          }
          continue;
        }

        // Build episodes array
        const dramaEpisodes: EpisodeItem[] = parsedEpisodes.length > 0
          ? parsedEpisodes
          : [
              {
                id: `ep-${dramaId}-1`,
                episodeNumber: isFilm ? 'Full Movie' : 'Batch / Latest Drop',
                title: isFilm ? `${cleanTitle} (1080p FHD Movie)` : `${cleanTitle} · Master Pack`,
                audio: defaultAudio,
                telegramUrl: primaryLink,
                thumbnailUrl: parsedDefaultThumbnail || parsedEpisodeThumbnails?.[1],
                subtitles:
                  episodeSubtitles[1] || (Object.keys(dramaSubtitles).length > 0 ? dramaSubtitles : undefined),
                subtitleLink:
                  Object.values(episodeSubtitles[1] || dramaSubtitles)[0]?.url,
                duration: detailsRaw || (isFilm ? 'Full Movie' : '1080p FHD'),
                quality: '1080p FHD',
                isMerged: !isFilm,
                format: isFilm ? ('movie' as const) : ('merged' as const),
              },
            ];

        const activeTrackSchedules = parseActiveTrackSchedules(
          scheduleRaw,
          dramaEpisodes,
          hasHindiHttp ? tHindi : undefined,
          hasFanDubHttp ? tFanDub : undefined,
          hasOrigHttp ? tOrig : undefined,
          filteredComingSoonAudios.length > 0 ? filteredComingSoonAudios : undefined,
          plannedTotal,
          isFilm
        );

        const item: DramaItem = {
          id: dramaId,
          title: cleanTitle,
          category: dramaCategory,
          country: countryVal || undefined,
          releaseYear,
          status: dramaStatus,
          statusText: statusText || undefined,
          ageRating: ageRating || undefined,
          subCategory: effectiveSubCategory || undefined,
          rating: ratingVal || 9.2,
          poster: resolvedPosterUrl,
          backdrop: resolvedBackdropUrl,
          heroBanner: rawHeroBannerUrl,
          heroBanner2: rawHeroBanner2Url,
          groupPostUrl: rawGroupPostUrl,
          groupPostImage: rawGroupPostUrl,
          seasonNumber: rowSeasonNumber,
          seasons: [
            {
              ...currentRowSeasonItem,
              episodes: [...dramaEpisodes],
            },
          ],
          director: directorVal || undefined,
          thumbnailUrl: parsedDefaultThumbnail,
          episodeThumbnails: parsedEpisodeThumbnails,
          synopsis: synopsisVal || `Watch ${cleanTitle} in high definition on AsiaFlix Prime Private Channel.`,
          cast: parsedCast.length > 0 ? Array.from(new Set(parsedCast)) : [],
          tags:
            parsedGenres.length > 0
              ? Array.from(new Set([...parsedGenres, ...parsedTags]))
              : parsedTags.length > 0
              ? Array.from(new Set(parsedTags))
              : Array.from(new Set([subCategory, dramaCategory].filter(Boolean))),
          scheduleInfo: scheduleRaw || detailsRaw || '2026 VIP Release',
          availableAudios,
          defaultAudio,
          comingSoonAudios: filteredComingSoonAudios.length > 0 ? filteredComingSoonAudios : undefined,
          activeTrackSchedules,
          isFeatured: isTrendingInSheet,
          isTrending: isTrendingInSheet || true,
          isSpotlight: isTrendingInSheet,
          spotlightTag: isTrendingInSheet ? '🔥 TOP TRENDING' : undefined,
          isWeekendLineup: isWeekendRow,
          weekendSlot: isWeekendRow ? 'Sat & Sun Drop' : undefined,
          totalEpisodes: totalEpCount,
          qualityBadge: subCategory || '1080p FHD',
          telegramUrl: primaryLink,
          trailerUrl: parsedTrailerUrl,
          movieStreamLink: resolvedMovieHindiStream,
          moviePixelDrainUrl: resolvedMoviePixelDrain,
          movieTeraBoxUrl: resolvedMovieTeraBox,
          movieFileNextUrl: resolvedMovieFileNext,
          movieFanDubStreamLink: resolvedMovieFanDubStream,
          movieEngSubStreamLink: resolvedMovieOrigStream,
          movieDownloadLinks: resolvedMovieDownloadLinks,
          completeZipDownloads: resolvedCompleteZipDownloads,
          subtitles: Object.keys(dramaSubtitles).length > 0 ? dramaSubtitles : undefined,
          subtitleLink: Object.values(dramaSubtitles)[0]?.url,
          subtitleTracks: parsedSubtitleTracks.length > 0 ? parsedSubtitleTracks : undefined,
          episodes: dramaEpisodes,
          clips: parsedSheetClips.length > 0 ? parsedSheetClips : undefined,
          musicVideos: parsedSheetMusicVideos.length > 0 ? parsedSheetMusicVideos : undefined,
          
          // Google Sheet Fields
          telegramHindi: hasHindiHttp ? tHindi : undefined,
          telegramFanDub: hasFanDubHttp ? tFanDub : undefined,
          telegramOrig: hasOrigHttp ? tOrig : undefined,
          details: detailsRaw,
          schedule: scheduleRaw,
          leadCast: parsedCast,
          hashtags: parsedTags,
          isMovie: isFilm,
          issueText: issueVal || undefined,
          issueFixedText: issueFixedVal || undefined,
        };

        parsedDramasMap.set(dramaId, item);

        if (isBannerRow) {
          const customBannerBackdrop = rawHeroBannerUrl || item.backdrop;
          parsedHeroBanners.push({
            id: `banner-${dramaId}`,
            title: cleanTitle,
            backdropUrl: customBannerBackdrop,
            backdropUrl2: rawHeroBanner2Url,
            posterUrl: item.poster,
            audio: defaultAudio,
            category: dramaCategory,
            releaseYear,
            rating: item.rating,
            scheduleInfo: detailsRaw || scheduleRaw || '1080p FHD',
            synopsis: item.synopsis,
            badge: subCategory || '🔥 VIP PICK',
            telegramUrl: primaryLink,
            isActive: true,
            dramaId: item.id,
          });
        }
      }

      // Normalize multi-season entries and sync thumbnails across all audio tracks
      parsedDramasMap.forEach((dramaObj) => {
        const sharedThumbByEpNum = new Map<number, string>();
        if (dramaObj.episodeThumbnails) {
          Object.entries(dramaObj.episodeThumbnails).forEach(([k, v]) => {
            const n = parseInt(k, 10);
            if (!Number.isNaN(n) && n > 0 && v) sharedThumbByEpNum.set(n, v);
          });
        }
        dramaObj.episodes.forEach((ep) => {
          const epNum =
            typeof ep.episodeNumber === 'number'
              ? ep.episodeNumber
              : ep.episodeNumber === 'Full Movie'
              ? 1
              : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
          if (epNum > 0 && ep.thumbnailUrl && !sharedThumbByEpNum.has(epNum)) {
            sharedThumbByEpNum.set(epNum, ep.thumbnailUrl);
          }
        });
        dramaObj.episodes.forEach((ep) => {
          const epNum =
            typeof ep.episodeNumber === 'number'
              ? ep.episodeNumber
              : ep.episodeNumber === 'Full Movie'
              ? 1
              : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
          const resolvedThumb =
            (epNum > 0 ? dramaObj.episodeThumbnails?.[epNum] || sharedThumbByEpNum.get(epNum) : undefined) ||
            ep.thumbnailUrl ||
            dramaObj.thumbnailUrl ||
            dramaObj.backdrop ||
            dramaObj.poster;
          if (resolvedThumb) {
            ep.thumbnailUrl = resolvedThumb;
          }
        });

        const epSeasonSet = new Set<number>();
        dramaObj.episodes.forEach((ep) => {
          epSeasonSet.add(ep.seasonNumber || 1);
        });
        const existingSeasonsMap = new Map<number, DramaSeasonItem>(
          (dramaObj.seasons || []).map((s) => [s.seasonNumber, s])
        );
        epSeasonSet.forEach((sNum) => {
          const matchingEps = dramaObj.episodes.filter((ep) => (ep.seasonNumber || 1) === sNum);
          const existingS = existingSeasonsMap.get(sNum);
          if (existingS) {
            existingS.episodes = matchingEps.length > 0 ? matchingEps : existingS.episodes;
            if (!existingS.thumbnailUrl && dramaObj.thumbnailUrl) {
              existingS.thumbnailUrl = dramaObj.thumbnailUrl;
            }
          } else {
            existingSeasonsMap.set(sNum, {
              seasonNumber: sNum,
              label: `Season ${sNum}`,
              title: dramaObj.title,
              releaseYear: dramaObj.releaseYear,
              poster: dramaObj.poster,
              backdrop: dramaObj.backdrop,
              heroBanner: dramaObj.heroBanner,
              heroBanner2: dramaObj.heroBanner2,
              groupPostUrl: dramaObj.groupPostUrl,
              thumbnailUrl: dramaObj.thumbnailUrl,
              synopsis: dramaObj.synopsis,
              totalEpisodes: matchingEps.length || dramaObj.totalEpisodes,
              episodes: matchingEps,
            });
          }
        });
        const sortedSeasons = Array.from(existingSeasonsMap.values()).sort(
          (a, b) => a.seasonNumber - b.seasonNumber
        );
        dramaObj.seasons = sortedSeasons.length > 1 ? sortedSeasons : undefined;
      });

    const seenUseUrls = new Set<string>();
    const dedupedUseVideos = collectedAsiaFlixUseVideos.filter((v) => {
      const key = (v.url || '').trim();
      if (!key || seenUseUrls.has(key)) return false;
      seenUseUrls.add(key);
      return true;
    });

    return {
      dramas: Array.from(parsedDramasMap.values()),
      heroBanners: parsedHeroBanners,
      asiaFlixUseVideos: dedupedUseVideos,
      hasAsiaFlixUseCol: asiaFlixUseIdx >= 0,
      foundOfficialApkUrl,
      foundNotice,
      hasNoticeCol: noticeIdx >= 0,
      foundSocialLinks,
      foundLogoUrl,
      foundTrendingTitles,
    };
  };

  const fetchGoogleSheetData = async (
    targetUrl?: string,
    silentBackground = false
  ): Promise<{ success: boolean; count?: number; error?: string }> => {
    if (!silentBackground) {
      setSheetSyncState((prev) => ({ ...prev, isSyncing: true }));
    }
    const rawPrimaryUrl = targetUrl || googleSheetUrl || adConfig.primarySheetUrl || SHEET_CSV_URL;
    const primaryCandidates = buildSheetCsvCandidates(rawPrimaryUrl, true);

    try {
      let text = await tryFetchSheetCsvFromCandidates(primaryCandidates, 8000);
      if (!text) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 600));
        text = await tryFetchSheetCsvFromCandidates(primaryCandidates, 7500);
      }

      if (!text) {
        setSheetSyncState((prev) => ({ ...prev, isSyncing: false, error: 'Failed to fetch catalog.' }));
        return { success: false, error: 'Google Sheet fetch failed and local catalog unavailable.' };
      }

      const primaryParsed = parseSheetCsvToDramas(text);
      if (primaryParsed.dramas.length === 0) {
        setSheetSyncState((prev) => ({ ...prev, isSyncing: false, error: 'No rows in sheet.' }));
        return { success: false, error: 'Google Sheet khali hai ya koi rows nahi mili.' };
      }

      if (primaryParsed.foundNotice) setMarqueeText(primaryParsed.foundNotice);
      if (primaryParsed.hasNoticeCol) {
        setSocialLinks(primaryParsed.foundSocialLinks);
        try {
          localStorage.setItem('asiaflix_social_links_v1', JSON.stringify(primaryParsed.foundSocialLinks));
        } catch {
          // ignore storage quota errors
        }
      }
      if (primaryParsed.foundLogoUrl) setCustomLogoUrl(primaryParsed.foundLogoUrl);

      if (primaryParsed.hasAsiaFlixUseCol) {
        setAsiaFlixUseVideos(primaryParsed.asiaFlixUseVideos);
        try {
          localStorage.setItem('asiaflix_use_videos_v1', JSON.stringify(primaryParsed.asiaFlixUseVideos));
        } catch {
          // ignore storage quota errors
        }
      }

      if (primaryParsed.foundOfficialApkUrl) {
        handleUpdateCustomApkUrl(primaryParsed.foundOfficialApkUrl);
      }

      // 100% strict control from Primary Google Sheet: reverse parsedHeroBanners so newest added slide appears first
      if (primaryParsed.heroBanners.length > 0) {
        const nextBanners = [...primaryParsed.heroBanners].reverse();
        const bannerSig = JSON.stringify(nextBanners.map((b) => `${b.id}:${b.backdropUrl}:${b.backdropUrl2 || ''}`));
        if (bannerSig !== lastHeroBannersSigRef.current) {
          lastHeroBannersSigRef.current = bannerSig;
          setHeroBanners(nextBanners);
        }
      }

      const uniqueParsed = [...primaryParsed.dramas].reverse();
      const prevValidCount = dramasRef.current.length || loadCachedCatalog()?.length || 0;
      if (prevValidCount > 0 && uniqueParsed.length < Math.ceil(prevValidCount * 0.5)) {
        setSheetSyncState((prev) => ({
          ...prev,
          isSyncing: false,
          error: 'Ignored partial Sheet response to keep full catalog intact.',
        }));
        return {
          success: false,
          count: dramasRef.current.length,
          error: 'Partial sheet response ignored to keep cached episodes & streams intact.',
        };
      }
      // Strict Owner-Wins Co-Admin Sheet Sync (server-env ASIAFLIX_COADMIN_SHEET_URLS only — zero SSRF)
      let mergedWithCoAdmins = [...uniqueParsed];
      try {
        const coCtrl = new AbortController();
        const coTimer = window.setTimeout(() => coCtrl.abort(), 7000);
        const coResp = await fetch(`/api/catalog-sheet?slot=coadmin&t=${Date.now()}`, {
          cache: 'no-store',
          signal: coCtrl.signal,
        });
        window.clearTimeout(coTimer);
        if (coResp.ok) {
          const coPayload = (await coResp.json()) as {
            ok?: boolean;
            sheets?: Array<{ slot: number; kind: 'csv' | 'json'; data: string | unknown }>;
          };
          const sheetsList = Array.isArray(coPayload?.sheets) ? coPayload.sheets : [];
          if (sheetsList.length > 0) {
            const normalizeTitleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '').trim();
            const ownerByKey = new Map<string, DramaItem>();
            mergedWithCoAdmins.forEach((d) => {
              const k = normalizeTitleKey(d.title);
              if (k && !ownerByKey.has(k)) ownerByKey.set(k, d);
            });

            const sanitizeCoAdminDrama = (d: DramaItem): DramaItem => {
              // Allow safe metadata + player stream links + Download q1080 links.
              // Keep stripping telegram*, customAudioLink, fanDubCustomAudioLink, subtitleTracks, scheduleInfo, clips, notice, heroBanner.
              const safeEpisodes: EpisodeItem[] = (d.episodes || [])
                .map((ep) => {
                  const streamLink = sanitizeStreamOrVaultUrl(ep.streamLink) || '';
                  const engSubStreamLink = sanitizeStreamOrVaultUrl(ep.engSubStreamLink) || '';
                  const hindiFanDubStreamLink = sanitizeStreamOrVaultUrl(ep.hindiFanDubStreamLink) || '';
                  const q1080 = sanitizeStreamOrVaultUrl(ep.downloadLinks?.q1080) || sanitizeStreamOrVaultUrl(ep.pixelDrainUrl) || '';
                  const teraBoxUrl = sanitizeStreamOrVaultUrl(ep.teraBoxUrl) || '';
                  const fileNextUrl = sanitizeStreamOrVaultUrl(ep.fileNextUrl) || '';
                  if (!streamLink && !engSubStreamLink && !hindiFanDubStreamLink && !q1080 && !teraBoxUrl && !fileNextUrl) {
                    return null;
                  }
                  const normalizedAudio: AudioType =
                    ep.audio === 'Original / Eng Sub'
                      ? 'Original / Eng Sub'
                      : ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed'
                      ? ep.audio
                      : !streamLink && !q1080 && !hindiFanDubStreamLink && engSubStreamLink
                      ? 'Original / Eng Sub'
                      : 'Hindi Dubbed';
                  const cleanEp: EpisodeItem = {
                    id: ep.id,
                    episodeNumber: ep.episodeNumber,
                    title: ep.title,
                    audio: normalizedAudio,
                    telegramUrl: '',
                    ...(streamLink ? { streamLink } : {}),
                    ...(engSubStreamLink ? { engSubStreamLink } : {}),
                    ...(hindiFanDubStreamLink ? { hindiFanDubStreamLink } : {}),
                    ...(q1080 ? { downloadLinks: { q1080 }, pixelDrainUrl: q1080 } : {}),
                    ...(teraBoxUrl ? { teraBoxUrl } : {}),
                    ...(fileNextUrl ? { fileNextUrl } : {}),
                    thumbnailUrl: ep.thumbnailUrl,
                    seasonNumber: ep.seasonNumber,
                    quality: '1080p FHD',
                  };
                  return cleanEp;
                })
                .filter((ep): ep is EpisodeItem => ep !== null);

              const safeMovieStreamLink = sanitizeStreamOrVaultUrl(d.movieStreamLink) || '';
              const safeMovieEngSubStreamLink = sanitizeStreamOrVaultUrl(d.movieEngSubStreamLink) || '';
              const safeMovieQ1080 =
                sanitizeStreamOrVaultUrl(d.movieDownloadLinks?.q1080) ||
                sanitizeStreamOrVaultUrl(d.moviePixelDrainUrl) ||
                sanitizeStreamOrVaultUrl(d.completeZipDownloads?.q1080) ||
                '';
              const safeMovieTeraBoxUrl = sanitizeStreamOrVaultUrl(d.movieTeraBoxUrl) || '';
              const safeMovieFileNextUrl = sanitizeStreamOrVaultUrl(d.movieFileNextUrl) || '';

              const audioSet = new Set<AudioType>();
              for (const ep of safeEpisodes) {
                if (
                  ep.audio === 'Hindi Dubbed' ||
                  ((ep.streamLink || ep.downloadLinks?.q1080) &&
                    ep.audio !== 'Original / Eng Sub' &&
                    ep.audio !== 'Hindi Fan Dubbed' &&
                    ep.audio !== 'Fan Dubbed')
                ) {
                  audioSet.add('Hindi Dubbed');
                }
                if (ep.hindiFanDubStreamLink || ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed') {
                  audioSet.add(ep.audio === 'Fan Dubbed' ? 'Fan Dubbed' : 'Hindi Fan Dubbed');
                }
                if (ep.engSubStreamLink || ep.audio === 'Original / Eng Sub') {
                  audioSet.add('Original / Eng Sub');
                }
              }
              if (safeMovieStreamLink || safeMovieQ1080) audioSet.add('Hindi Dubbed');
              if (safeMovieEngSubStreamLink) audioSet.add('Original / Eng Sub');
              const computedAudios = Array.from(audioSet);

              return {
                id: d.id,
                title: d.title,
                category: d.category,
                releaseYear: d.releaseYear,
                status: d.status,
                rating: d.rating,
                poster: d.poster,
                backdrop: d.backdrop || d.poster,
                thumbnailUrl: d.thumbnailUrl,
                synopsis: d.synopsis,
                cast: d.leadCast || d.cast || [],
                leadCast: d.leadCast || [],
                tags: d.hashtags || d.tags || [],
                hashtags: d.hashtags || [],
                scheduleInfo: '',
                ageRating: d.ageRating,
                subCategory: d.subCategory,
                details: d.details,
                isMovie: d.isMovie,
                availableAudios: computedAudios,
                defaultAudio: computedAudios[0] || 'Hindi Dubbed',
                episodes: safeEpisodes,
                telegramUrl: '',
                ...(d.trailerUrl ? { trailerUrl: sanitizeTrailerUrl(d.trailerUrl) } : {}),
                ...(safeMovieStreamLink ? { movieStreamLink: safeMovieStreamLink } : {}),
                ...(safeMovieEngSubStreamLink ? { movieEngSubStreamLink: safeMovieEngSubStreamLink } : {}),
                movieDownloadLinks: safeMovieQ1080 ? { q1080: safeMovieQ1080 } : undefined,
                moviePixelDrainUrl: safeMovieQ1080 || undefined,
                movieTeraBoxUrl: safeMovieTeraBoxUrl || undefined,
                movieFileNextUrl: safeMovieFileNextUrl || undefined,
                qualityBadge: '1080p FHD',
              };
            };

            const extractCoAdminDramas = (entry: { kind: 'csv' | 'json'; data: string | unknown }): DramaItem[] => {
              if (entry.kind === 'csv' && typeof entry.data === 'string') {
                return parseSheetCsvToDramas(entry.data).dramas.map(sanitizeCoAdminDrama);
              }
              if (entry.kind === 'json' && entry.data) {
                const rawRows = Array.isArray(entry.data)
                  ? entry.data
                  : Array.isArray((entry.data as Record<string, unknown>).rows)
                  ? ((entry.data as Record<string, unknown>).rows as unknown[])
                  : [];
                const jsonDramas: DramaItem[] = [];
                for (const rawRow of rawRows) {
                  if (!rawRow || typeof rawRow !== 'object') continue;
                  const r = rawRow as Record<string, unknown>;
                  const title = String(r.Title || r.title || '').trim();
                  if (!title) continue;
                  const rawDl = String(r.Download || r.download || r.d1 || '').trim();
                  const dlMatch = rawDl.match(/(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/i);
                  const safeQ1080 = dlMatch ? sanitizeStreamOrVaultUrl(dlMatch[0]) : '';
                  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'coadmin';
                  jsonDramas.push(
                    sanitizeCoAdminDrama({
                      id: `coadmin-${slug}`,
                      title,
                      category: (String(r.Category || r.category || 'K-Drama').trim() as DramaCategory) || 'K-Drama',
                      releaseYear: Number(r.Year || r.releaseYear) || new Date().getFullYear(),
                      status: 'Now Streaming (Ongoing)',
                      rating: Number(r.Rating || r.rating) || 8.0,
                      poster: String(r.Poster || r.poster || '').trim(),
                      backdrop: String(r.Thumbnail || r.thumbnail || r.Poster || r.poster || '').trim(),
                      thumbnailUrl: String(r.Thumbnail || r.thumbnail || '').trim() || undefined,
                      synopsis: String(r.Synopsis || r.synopsis || '').trim(),
                      cast: String(r['Lead Cast'] || r.leadCast || '').split(',').map((s) => s.trim()).filter(Boolean),
                      leadCast: String(r['Lead Cast'] || r.leadCast || '').split(',').map((s) => s.trim()).filter(Boolean),
                      tags: String(r.Hashtags || r.hashtags || '').split(/[,\s]+/).filter(Boolean),
                      hashtags: String(r.Hashtags || r.hashtags || '').split(/[,\s]+/).filter(Boolean),
                      scheduleInfo: '',
                      ageRating: String(r['Age Rating'] || r.ageRating || '').trim() || undefined,
                      subCategory: String(r['Sub-Genre'] || r.subCategory || '').trim() || undefined,
                      details: String(r.Details || r.details || '').trim() || undefined,
                      availableAudios: safeQ1080 ? ['Hindi Dubbed'] : [],
                      defaultAudio: 'Hindi Dubbed',
                      episodes: safeQ1080
                        ? [
                            {
                              id: `ep-coadmin-${slug}-1`,
                              episodeNumber: 1,
                              title: `${title} Episode 1`,
                              audio: 'Hindi Dubbed',
                              telegramUrl: '',
                              downloadLinks: { q1080: safeQ1080 },
                              pixelDrainUrl: safeQ1080,
                              quality: '1080p FHD',
                            },
                          ]
                        : [],
                      telegramUrl: '',
                      movieDownloadLinks: safeQ1080 ? { q1080: safeQ1080 } : undefined,
                      qualityBadge: '1080p FHD',
                    })
                  );
                }
                return jsonDramas;
              }
              return [];
            };

            const addedFromCoAdmins: DramaItem[] = [];
            for (const sheetEntry of sheetsList) {
              const coDramas = extractCoAdminDramas(sheetEntry);
              for (const coItem of coDramas) {
                const k = normalizeTitleKey(coItem.title);
                if (!k) continue;
                const existing = ownerByKey.get(k);
                if (!existing) {
                  if (coItem.title) {
                    ownerByKey.set(k, coItem);
                    addedFromCoAdmins.push(coItem);
                  }
                  continue;
                }
                // STRICT OWNER-WINS MERGE: fill missing metadata, missing stream links, and missing q1080 download links only
                if (!existing.poster && coItem.poster) existing.poster = coItem.poster;
                if (!existing.thumbnailUrl && coItem.thumbnailUrl) existing.thumbnailUrl = coItem.thumbnailUrl;
                if (!existing.synopsis && coItem.synopsis) existing.synopsis = coItem.synopsis;
                if (!existing.ageRating && coItem.ageRating) existing.ageRating = coItem.ageRating;
                if (!existing.subCategory && coItem.subCategory) existing.subCategory = coItem.subCategory;
                if (!existing.details && coItem.details) existing.details = coItem.details;
                if ((!existing.leadCast || existing.leadCast.length === 0) && coItem.leadCast && coItem.leadCast.length > 0) {
                  existing.leadCast = coItem.leadCast;
                }
                if ((!existing.hashtags || existing.hashtags.length === 0) && coItem.hashtags && coItem.hashtags.length > 0) {
                  existing.hashtags = coItem.hashtags;
                }
                if (!existing.trailerUrl && coItem.trailerUrl) {
                  existing.trailerUrl = coItem.trailerUrl;
                }
                if (!existing.movieStreamLink && coItem.movieStreamLink) {
                  existing.movieStreamLink = coItem.movieStreamLink;
                }
                if (!existing.movieEngSubStreamLink && coItem.movieEngSubStreamLink) {
                  existing.movieEngSubStreamLink = coItem.movieEngSubStreamLink;
                }
                if (!existing.movieDownloadLinks?.q1080 && coItem.movieDownloadLinks?.q1080) {
                  existing.movieDownloadLinks = {
                    ...(existing.movieDownloadLinks || {}),
                    q1080: coItem.movieDownloadLinks.q1080,
                  };
                }
                if (!existing.moviePixelDrainUrl && coItem.moviePixelDrainUrl) {
                  existing.moviePixelDrainUrl = coItem.moviePixelDrainUrl;
                }
                if (!existing.movieTeraBoxUrl && coItem.movieTeraBoxUrl) {
                  existing.movieTeraBoxUrl = coItem.movieTeraBoxUrl;
                }
                if (!existing.movieFileNextUrl && coItem.movieFileNextUrl) {
                  existing.movieFileNextUrl = coItem.movieFileNextUrl;
                }
                const existingAudioSet = new Set<AudioType>(existing.availableAudios || []);
                for (const coEp of coItem.episodes) {
                  const streamLink = sanitizeStreamOrVaultUrl(coEp.streamLink) || '';
                  const engSubStreamLink = sanitizeStreamOrVaultUrl(coEp.engSubStreamLink) || '';
                  const hindiFanDubStreamLink = sanitizeStreamOrVaultUrl(coEp.hindiFanDubStreamLink) || '';
                  const q1080 = sanitizeStreamOrVaultUrl(coEp.downloadLinks?.q1080) || '';
                  const teraBoxUrl = sanitizeStreamOrVaultUrl(coEp.teraBoxUrl) || '';
                  const fileNextUrl = sanitizeStreamOrVaultUrl(coEp.fileNextUrl) || '';
                  if (!streamLink && !engSubStreamLink && !hindiFanDubStreamLink && !q1080 && !teraBoxUrl && !fileNextUrl) continue;
                  const matchEp = existing.episodes.find(
                    (e) =>
                      e.audio === coEp.audio &&
                      String(e.episodeNumber) === String(coEp.episodeNumber) &&
                      (e.seasonNumber || 1) === (coEp.seasonNumber || 1)
                  );
                  if (matchEp) {
                    if (!matchEp.streamLink && streamLink) matchEp.streamLink = streamLink;
                    if (!matchEp.engSubStreamLink && engSubStreamLink) matchEp.engSubStreamLink = engSubStreamLink;
                    if (!matchEp.hindiFanDubStreamLink && hindiFanDubStreamLink) matchEp.hindiFanDubStreamLink = hindiFanDubStreamLink;
                    if (!matchEp.downloadLinks?.q1080 && q1080) {
                      matchEp.downloadLinks = { ...(matchEp.downloadLinks || {}), q1080 };
                    }
                    if (!matchEp.teraBoxUrl && teraBoxUrl) matchEp.teraBoxUrl = teraBoxUrl;
                    if (!matchEp.fileNextUrl && fileNextUrl) matchEp.fileNextUrl = fileNextUrl;
                  } else {
                    existing.episodes.push({
                      id: `ep-${existing.id}-co-${coEp.audio}-${coEp.seasonNumber || 1}-${coEp.episodeNumber}`,
                      episodeNumber: coEp.episodeNumber,
                      title: coEp.title || `${existing.title} Ep ${coEp.episodeNumber}`,
                      audio: coEp.audio,
                      telegramUrl: '',
                      ...(streamLink ? { streamLink } : {}),
                      ...(engSubStreamLink ? { engSubStreamLink } : {}),
                      ...(hindiFanDubStreamLink ? { hindiFanDubStreamLink } : {}),
                      ...(q1080 ? { downloadLinks: { q1080 } } : {}),
                      ...(teraBoxUrl ? { teraBoxUrl } : {}),
                      ...(fileNextUrl ? { fileNextUrl } : {}),
                      seasonNumber: coEp.seasonNumber,
                      quality: '1080p FHD',
                    });
                    existingAudioSet.add(coEp.audio);
                  }
                }
                if (coItem.movieStreamLink || coItem.movieDownloadLinks?.q1080) {
                  existingAudioSet.add('Hindi Dubbed');
                }
                if (coItem.movieEngSubStreamLink) {
                  existingAudioSet.add('Original / Eng Sub');
                }
                if (existingAudioSet.size > 0) {
                  existing.availableAudios = Array.from(existingAudioSet);
                }
              }
            }
            if (addedFromCoAdmins.length > 0) {
              mergedWithCoAdmins = [...mergedWithCoAdmins, ...addedFromCoAdmins];
            }
          }
        }
      } catch {
        // Silent — co-admin sync never blocks Owner catalog
      }

      if (mergedWithCoAdmins.length > 0) {
        mergePreservingCuratedAndCustom(mergedWithCoAdmins);

        // --- GLOBAL SUPABASE AUTO-NOTIFICATIONS FOR GOOGLE SHEET UPDATES ---
        try {
          // Helper to get highest episode number and episode count
          const getEpStats = (eps: EpisodeItem[]) => {
            let maxEp = 0;
            eps.forEach((ep) => {
              if (typeof ep.episodeNumber === 'number') {
                if (ep.episodeNumber > maxEp) maxEp = ep.episodeNumber;
              } else if (typeof ep.episodeNumber === 'string') {
                const rangeParts = ep.episodeNumber.match(/(\d+)\s*-\s*(\d+)/);
                if (rangeParts) {
                  const endNum = parseInt(rangeParts[2], 10);
                  if (endNum > maxEp) maxEp = endNum;
                } else {
                  const singleMatch = ep.episodeNumber.match(/(\d+)/);
                  if (singleMatch) {
                    const n = parseInt(singleMatch[1], 10);
                    if (n > maxEp) maxEp = n;
                  }
                }
              }
            });
            return { maxEp, epCount: eps.length };
          };

          const isComingSoonPattern = /coming\s*soon|upcoming|soon/i;

          // Track T1 (Hindi Dubbed), T2 (Hindi Fan Dubbed), and T3 (Original / Eng Sub) SEPARATELY
          const currentSnapshot: Record<string, {
            title: string;
            isMovie: boolean;
            t1: { state: 'streaming' | 'coming_soon' | 'none'; maxEp: number; epCount: number };
            t2: { state: 'streaming' | 'coming_soon' | 'none'; maxEp: number; epCount: number };
            t3: { state: 'streaming' | 'coming_soon' | 'none'; maxEp: number; epCount: number };
          }> = {};

          uniqueParsed.forEach((d) => {
            const hindiEpisodes = d.episodes.filter((e) => e.audio === 'Hindi Dubbed');
            const fanEpisodes = d.episodes.filter((e) => e.audio === 'Hindi Fan Dubbed' || e.audio === 'Fan Dubbed');
            const origEpisodes = d.episodes.filter((e) => e.audio === 'Original / Eng Sub');

            const hasHindiHttp = Boolean(d.telegramHindi && d.telegramHindi.toLowerCase().includes('http'));
            const hasFanDubHttp = Boolean(d.telegramFanDub && d.telegramFanDub.toLowerCase().includes('http'));
            const hasOrigHttp = Boolean(d.telegramOrig && d.telegramOrig.toLowerCase().includes('http'));

            const isHindiComingSoon = !hasHindiHttp && (Boolean(d.comingSoonAudios?.includes('Hindi Dubbed')) || isComingSoonPattern.test(d.telegramHindi || ''));
            const isFanDubComingSoon = !hasFanDubHttp && (Boolean(d.comingSoonAudios?.some((a) => a.toLowerCase().includes('fan'))) || isComingSoonPattern.test(d.telegramFanDub || ''));
            const isOrigComingSoon = !hasOrigHttp && (Boolean(d.comingSoonAudios?.includes('Original / Eng Sub')) || isComingSoonPattern.test(d.telegramOrig || ''));

            const hindiStats = getEpStats(hindiEpisodes);
            const fanStats = getEpStats(fanEpisodes);
            const origStats = getEpStats(origEpisodes);

            currentSnapshot[d.id] = {
              title: d.title,
              isMovie: Boolean(d.isMovie),
              t1: {
                state: hasHindiHttp ? 'streaming' : isHindiComingSoon ? 'coming_soon' : 'none',
                maxEp: hindiStats.maxEp,
                epCount: hindiStats.epCount,
              },
              t2: {
                state: hasFanDubHttp ? 'streaming' : isFanDubComingSoon ? 'coming_soon' : 'none',
                maxEp: fanStats.maxEp,
                epCount: fanStats.epCount,
              },
              t3: {
                state: hasOrigHttp ? 'streaming' : isOrigComingSoon ? 'coming_soon' : 'none',
                maxEp: origStats.maxEp,
                epCount: origStats.epCount,
              },
            };
          });

          // Always save sheet snapshot silently to Supabase (auto-sheet notification blasts disabled)
          await saveSheetSnapshotToSupabase(currentSnapshot);

          // Smart Google Sheet diff notifications for new series/movies, episodes & audio tracks
          const currLocalEpSnap: Record<string, string> = {};
          const nowMs = Date.now();
          const keepReleaseCutoffMs = nowMs - 14 * 24 * 3600 * 1000;

          let prevLocalSnap: Record<string, string> | null = null;
          try {
            const rawPrevSnap = localStorage.getItem('asiaflix_sheet_ep_snapshot_v2');
            if (rawPrevSnap) {
              const parsedPrev = JSON.parse(rawPrevSnap);
              if (parsedPrev && typeof parsedPrev === 'object' && Object.keys(parsedPrev).length > 0) {
                prevLocalSnap = parsedPrev;
              }
            }
          } catch {
            prevLocalSnap = null;
          }

          let storedSheetReleaseNotifs: ReleaseNotification[] = [];
          try {
            const rawRelNotifs = localStorage.getItem('asiaflix_sheet_release_notifs_v1');
            if (rawRelNotifs) {
              const parsedRel = JSON.parse(rawRelNotifs);
              if (Array.isArray(parsedRel)) {
                storedSheetReleaseNotifs = parsedRel.filter(
                  (n: ReleaseNotification) => n && n.id && (!n.createdAtMs || n.createdAtMs >= keepReleaseCutoffMs)
                );
              }
            }
          } catch {
            storedSheetReleaseNotifs = [];
          }

          const parseLocalSnapEntry = (raw?: string) => {
            if (!raw) return { t1: 0, t2: 0, t3: 0 };
            const m1 = raw.match(/t1:(\d+)/);
            const m2 = raw.match(/t2:(\d+)/);
            const m3 = raw.match(/t3:(\d+)/);
            return {
              t1: m1 ? parseInt(m1[1], 10) : 0,
              t2: m2 ? parseInt(m2[1], 10) : 0,
              t3: m3 ? parseInt(m3[1], 10) : 0,
            };
          };

          const hasPlayableLinks = (d: DramaItem) => {
            const isPlayable = (u?: string) => Boolean(u && /^(?:https?|afp_vault):\/\//i.test(u.trim()));
            if (
              isPlayable(d.movieStreamLink) ||
              isPlayable(d.movieEngSubStreamLink) ||
              isPlayable(d.movieFanDubStreamLink) ||
              isPlayable(d.telegramHindi) ||
              isPlayable(d.telegramFanDub) ||
              isPlayable(d.telegramOrig) ||
              isPlayable(d.telegramUrl)
            ) {
              return true;
            }
            return (d.episodes || []).some(
              (ep) =>
                isPlayable(ep.streamLink) ||
                isPlayable(ep.engSubStreamLink) ||
                isPlayable(ep.hindiFanDubStreamLink) ||
                isPlayable(ep.hindiCustomAudioLink) ||
                isPlayable(ep.fanDubCustomAudioLink) ||
                isPlayable(ep.origCustomAudioLink)
            );
          };

          let announcedFanDubSet = new Set<string>();
          try {
            const rawFanAnn = localStorage.getItem('asiaflix_announced_fandub_keys_v1');
            if (rawFanAnn) {
              const parsedArr = JSON.parse(rawFanAnn);
              if (Array.isArray(parsedArr)) {
                announcedFanDubSet = new Set(parsedArr.filter((k) => typeof k === 'string'));
              }
            }
          } catch {
            announcedFanDubSet = new Set<string>();
          }

          const newDiffNotifs: ReleaseNotification[] = [];
          const existingRelIds = new Set(storedSheetReleaseNotifs.map((n) => n.id));
          const nowLabel = formatPermanentTimestamp(new Date(nowMs));

          uniqueParsed.forEach((d) => {
            const { t1Ep, t2Ep, t3Ep } = getTrackEpisodeCounts(d);
            currLocalEpSnap[d.id] = `t1:${t1Ep}|t2:${t2Ep}|t3:${t3Ep}`;
            if (t2Ep > 0) announcedFanDubSet.add(`${d.id}:t2:${t2Ep}`);

            if (!prevLocalSnap) return; // Brand-new install: save baseline silently

            if (!(d.id in prevLocalSnap)) {
              const newId = `sheet-new-drama-${d.id}`;
              if (hasPlayableLinks(d) && !existingRelIds.has(newId)) {
                newDiffNotifs.push({
                  id: newId,
                  type: 'new_drama',
                  dramaId: d.id,
                  posterUrl: d.poster,
                  title: `🎬 New Added: ${d.title}`,
                  message: `${d.isMovie ? 'Full Movie' : 'Episodes'} now streaming on AsiaFlix Prime!`,
                  timestamp: nowLabel,
                  createdAtMs: nowMs,
                  isRead: false,
                });
              }
              return;
            }

            const prevCounts = parseLocalSnapEntry(prevLocalSnap[d.id]);
            if (t1Ep > prevCounts.t1) {
              const id1 = `sheet-ep-${d.id}-t1-${t1Ep}`;
              if (!existingRelIds.has(id1)) {
                newDiffNotifs.push({
                  id: id1,
                  type: 'new_episode',
                  audioType: 'Hindi Dubbed',
                  dramaId: d.id,
                  posterUrl: d.poster,
                  title: `🔥 ${d.title} — Ep ${t1Ep} Added`,
                  message: `Hindi Dubbed Episode ${t1Ep} is now streaming in HD!`,
                  timestamp: nowLabel,
                  createdAtMs: nowMs,
                  isRead: false,
                });
              }
            }
            if (t2Ep > prevCounts.t2) {
              const id2 = `sheet-ep-${d.id}-t2-${t2Ep}`;
              if (!existingRelIds.has(id2)) {
                newDiffNotifs.push({
                  id: id2,
                  type: 'new_episode',
                  audioType: 'Hindi Fan Dubbed',
                  dramaId: d.id,
                  posterUrl: d.poster,
                  title: `🎙️ ${d.title} — Ep ${t2Ep} Fan Dubbed`,
                  message: `Hindi Fan Dubbed Episode ${t2Ep} is now live!`,
                  timestamp: nowLabel,
                  createdAtMs: nowMs,
                  isRead: false,
                });
              }
            }
            if (t3Ep > prevCounts.t3) {
              const id3 = `sheet-ep-${d.id}-t3-${t3Ep}`;
              if (!existingRelIds.has(id3)) {
                newDiffNotifs.push({
                  id: id3,
                  type: 'new_episode',
                  audioType: 'Original / Eng Sub',
                  dramaId: d.id,
                  posterUrl: d.poster,
                  title: `✨ ${d.title} — Ep ${t3Ep} Added`,
                  message: `Original / Eng Sub Episode ${t3Ep} is now streaming!`,
                  timestamp: nowLabel,
                  createdAtMs: nowMs,
                  isRead: false,
                });
              }
            }
          });

          // Cap auto-generated diff alerts to max 5 per sync cycle
          const cappedNewDiffNotifs = newDiffNotifs.slice(0, 5);
          const sheetReleaseNotifs = [...cappedNewDiffNotifs, ...storedSheetReleaseNotifs]
            .filter((n) => !n.createdAtMs || n.createdAtMs >= keepReleaseCutoffMs)
            .slice(0, 30);

          try {
            localStorage.setItem('asiaflix_sheet_ep_snapshot_v2', JSON.stringify(currLocalEpSnap));
            localStorage.setItem('asiaflix_sheet_release_notifs_v1', JSON.stringify(sheetReleaseNotifs));
            localStorage.setItem(
              'asiaflix_announced_fandub_keys_v1',
              JSON.stringify(Array.from(announcedFanDubSet).slice(-500))
            );
          } catch {}

          // Refresh notifications from Supabase (manual Admin Studio broadcasts / releases + active Issue/Fix entries)
          const cloudNotifs = await fetchNotificationsFromSupabase();

          // Load permanent timestamps store for Column T (Issue) & Column U (Issue Fixed)
          let issueTimestampsMap: Record<string, { label: string; ms: number } | string> = {};
          try {
            const savedTs = localStorage.getItem('asiaflix_issue_timestamps_v2');
            if (savedTs) {
              const parsedTs = JSON.parse(savedTs);
              if (parsedTs && typeof parsedTs === 'object') issueTimestampsMap = parsedTs;
            }
          } catch {
            issueTimestampsMap = {};
          }

          const parseBracketTs = (raw: string) => {
            const match = raw.match(/\[([^\]]+)\]/);
            if (!match) return { cleanText: raw.trim(), customTs: '' };
            const customTs = match[1].trim();
            const cleanText = raw.replace(/\s*\[[^\]]+\]\s*/g, ' ').trim();
            return { cleanText, customTs };
          };

          const sheetIssueNotifs: ReleaseNotification[] = [];
          const newIssuesToPushSupabase: Array<{ title: string; message: string }> = [];

          uniqueParsed.forEach((d) => {
            if (d.issueFixedText && d.issueFixedText.trim()) {
              const rawFixed = d.issueFixedText.trim();
              const { cleanText, customTs } = parseBracketTs(rawFixed);
              const notifId = `sheet-fixed-${d.id}-${rawFixed}`;
              const notifTitle = `✅ Issue Fixed: ${d.title}`;

              const cloudMatch = (cloudNotifs || []).find(
                (c) =>
                  c.id === notifId ||
                  (c.title.trim().toLowerCase() === notifTitle.trim().toLowerCase() &&
                    (c.message.trim().toLowerCase() === cleanText.toLowerCase() ||
                      c.message.trim().toLowerCase() === rawFixed.toLowerCase()))
              );

              const storedEntry = issueTimestampsMap[notifId];
              let resolvedLabel = '';
              let resolvedMs = nowMs;

              if (customTs) {
                resolvedLabel = customTs;
                resolvedMs = typeof storedEntry === 'object' && storedEntry ? storedEntry.ms : nowMs;
              } else if (cloudMatch) {
                resolvedLabel = cloudMatch.timestamp;
                resolvedMs = cloudMatch.createdAtMs || nowMs;
                issueTimestampsMap[notifId] = { label: resolvedLabel, ms: resolvedMs };
              } else if (storedEntry) {
                resolvedLabel = typeof storedEntry === 'string' ? storedEntry : storedEntry.label;
                resolvedMs = typeof storedEntry === 'string' ? nowMs : storedEntry.ms;
              } else {
                resolvedLabel = formatPermanentTimestamp(new Date(nowMs));
                resolvedMs = nowMs;
                issueTimestampsMap[notifId] = { label: resolvedLabel, ms: resolvedMs };
                newIssuesToPushSupabase.push({ title: notifTitle, message: cleanText });
              }

              sheetIssueNotifs.push({
                id: notifId,
                title: notifTitle,
                message: cleanText,
                timestamp: resolvedLabel,
                createdAtMs: resolvedMs,
                isRead: Boolean(cloudMatch && readNotifIdsRef.current.includes(cloudMatch.id)),
                type: 'fix',
                dramaId: d.id,
                posterUrl: d.poster,
                badge: '✅ ISSUE FIXED',
              });
            }

            if (d.issueText && d.issueText.trim()) {
              const rawIssue = d.issueText.trim();
              const { cleanText, customTs } = parseBracketTs(rawIssue);
              const notifId = `sheet-issue-${d.id}-${rawIssue}`;
              const notifTitle = `⚠️ Issue Reported: ${d.title}`;
              const notifMessage = `${cleanText} (Our team is fixing this right now)`;

              const cloudMatch = (cloudNotifs || []).find(
                (c) =>
                  c.id === notifId ||
                  (c.title.trim().toLowerCase() === notifTitle.trim().toLowerCase() &&
                    (c.message.trim().toLowerCase() === notifMessage.toLowerCase() ||
                      c.message.trim().toLowerCase().includes(cleanText.toLowerCase())))
              );

              const storedEntry = issueTimestampsMap[notifId];
              let resolvedLabel = '';
              let resolvedMs = nowMs;

              if (customTs) {
                resolvedLabel = customTs;
                resolvedMs = typeof storedEntry === 'object' && storedEntry ? storedEntry.ms : nowMs;
              } else if (cloudMatch) {
                resolvedLabel = cloudMatch.timestamp;
                resolvedMs = cloudMatch.createdAtMs || nowMs;
                issueTimestampsMap[notifId] = { label: resolvedLabel, ms: resolvedMs };
              } else if (storedEntry) {
                resolvedLabel = typeof storedEntry === 'string' ? storedEntry : storedEntry.label;
                resolvedMs = typeof storedEntry === 'string' ? nowMs : storedEntry.ms;
              } else {
                resolvedLabel = formatPermanentTimestamp(new Date(nowMs));
                resolvedMs = nowMs;
                issueTimestampsMap[notifId] = { label: resolvedLabel, ms: resolvedMs };
                newIssuesToPushSupabase.push({ title: notifTitle, message: notifMessage });
              }

              sheetIssueNotifs.push({
                id: notifId,
                title: notifTitle,
                message: notifMessage,
                timestamp: resolvedLabel,
                createdAtMs: resolvedMs,
                isRead: Boolean(cloudMatch && readNotifIdsRef.current.includes(cloudMatch.id)),
                type: 'issue',
                dramaId: d.id,
                posterUrl: d.poster,
                badge: '⚠️ UNDER FIX',
              });
            }
          });

          try {
            localStorage.setItem('asiaflix_issue_timestamps_v2', JSON.stringify(issueTimestampsMap));
          } catch {}

          // Push newly created first-time sheet issues/fixes once to Supabase
          if (newIssuesToPushSupabase.length > 0 && newIssuesToPushSupabase.length <= 8) {
            for (const item of newIssuesToPushSupabase) {
              await createNotificationInSupabase(item.title, item.message);
            }
          }

          // Deduplicate combined notifications (sheet release diffs + sheet issue/fix alerts + Supabase rows) while keeping read state
          const combinedRaw = [...sheetReleaseNotifs, ...sheetIssueNotifs, ...(cloudNotifs || [])];
          const dedupedMap = new Map<string, ReleaseNotification>();
          const seenTitleMsg = new Set<string>();

          combinedRaw.forEach((n) => {
            if (dedupedMap.has(n.id)) return;
            const sig = `${n.title.trim().toLowerCase()}||${n.message.trim().toLowerCase()}`;
            if (seenTitleMsg.has(sig)) return;
            seenTitleMsg.add(sig);
            dedupedMap.set(n.id, n);
          });

          const keepNotifCutoffMs = nowMs - 14 * 24 * 3600 * 1000;
          const autoReadCutoffMs = nowMs - 48 * 3600 * 1000;
          const prunedNotifs = Array.from(dedupedMap.values())
            .filter((n) => !n.createdAtMs || n.createdAtMs >= keepNotifCutoffMs)
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
            .slice(0, 25)
            .map((n) => ({
              ...n,
              isRead: Boolean(n.isRead || (n.createdAtMs && n.createdAtMs < autoReadCutoffMs)),
            }));
          const mergedAllNotifs = applyReadStateToNotifs(prunedNotifs);

          if (mergedAllNotifs.length > 0) {
            const notifSig = mergedAllNotifs.map((n) => `${n.id}:${n.isRead}`).join('|');
            if (notifSig !== lastNotifsSignatureRef.current || cappedNewDiffNotifs.length > 0) {
              lastNotifsSignatureRef.current = notifSig;
              setNotifications((prev) => {
                const otaNotifs = prev.filter((n) => n.id.startsWith('app-update'));
                if (otaNotifs.length === 0) return mergedAllNotifs;
                const mergedIds = new Set(mergedAllNotifs.map((n) => n.id));
                const keepOta = otaNotifs.filter((n) => !mergedIds.has(n.id));
                return keepOta.length > 0 ? [...keepOta, ...mergedAllNotifs] : mergedAllNotifs;
              });
              safeStorageSet('asiaflix_notifications', JSON.stringify(mergedAllNotifs));
              enqueueDeviceAlerts(mergedAllNotifs);
            }
          }
        } catch {
          // Silent cloud notification sync catch
        }
      }

      if (!silentBackground) {
        setSheetSyncState({
          isSyncing: false,
          lastSyncedCount: uniqueParsed.length,
          lastSyncedTime: new Date().toLocaleTimeString(),
        });
      } else {
        setSheetSyncState((prev) =>
          prev.lastSyncedCount === uniqueParsed.length && !prev.isSyncing
            ? prev
            : {
                isSyncing: false,
                lastSyncedCount: uniqueParsed.length,
                lastSyncedTime: new Date().toLocaleTimeString(),
              }
        );
      }

      return { success: true, count: uniqueParsed.length };
    } catch (err: any) {
      setSheetSyncState((prev) => ({
        ...prev,
        isSyncing: false,
        error: err.message || 'Sync failed',
      }));
      return { success: false, error: err.message || 'Google Sheet fetch failed.' };
    }
  };

  const handleUpdateGoogleSheetUrl = async (_newUrl: string) => {
    setGoogleSheetUrl(SHEET_CSV_URL);
    safeStorageSet('asiaflix_google_sheet_url_v4', SHEET_CSV_URL);
    return await fetchGoogleSheetData(SHEET_CSV_URL, false);
  };

  const handleSubscribeDubAlert = (dramaTitle: string, audio: string) => {
    const newNotif: ReleaseNotification = {
      id: `dub-alert-${Date.now()}`,
      title: `🔔 Subscribed to ${dramaTitle}`,
      message: `You are subscribed for ${audio} release alerts. We will ping you the moment links are live on Telegram!`,
      audioType: audio as AudioType,
      timestamp: 'Just now',
      isRead: false,
      type: 'announcement',
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  // --- WATCHLIST ACTIONS ---
  const handleToggleWatchlist = (drama: DramaItem, newStatus?: WatchlistStatus) => {
    setWatchlist((prev) => {
      const existing = prev.find((w) => w.dramaId === drama.id);
      if (existing) {
        if (newStatus && existing.status !== newStatus) {
          // Update status
          return prev.map((w) => (w.dramaId === drama.id ? { ...w, status: newStatus, lastUpdated: Date.now() } : w));
        }
        // Remove if clicking toggle without specific new status
        return prev.filter((w) => w.dramaId !== drama.id);
      } else {
        // Add new
        void logUserInAppActivity({
          userId: vipProfile?.id,
          activityType: 'watchlist_add',
          title: drama.title,
          details: newStatus || 'want_to_watch',
        });
        return [
          {
            dramaId: drama.id,
            dramaTitle: drama.title,
            status: newStatus || 'want_to_watch',
            watchedEpisodes: [],
            addedAt: Date.now(),
            lastUpdated: Date.now(),
          },
          ...prev,
        ];
      }
    });
  };

  const handleRemoveFromWatchlist = (dramaId: string) => {
    setWatchlist((prev) => prev.filter((w) => w.dramaId !== dramaId));
  };

  const handleUpdateWatchlistStatus = (dramaId: string, status: WatchlistStatus) => {
    setWatchlist((prev) =>
      prev.map((w) => (w.dramaId === dramaId ? { ...w, status, lastUpdated: Date.now() } : w))
    );
  };

  const handleToggleEpisodeWatched = (dramaId: string, episodeNum: number | string) => {
    setWatchedEpisodesMap((prev) => {
      const currentList = prev[dramaId] || [];
      const isAlready = currentList.includes(episodeNum);
      const updatedList = isAlready
        ? currentList.filter((n) => n !== episodeNum)
        : [...currentList, episodeNum];

      // Also ensure it is in the watchlist as 'watching'
      setWatchlist((wList) => {
        const found = wList.find((w) => w.dramaId === dramaId);
        if (!found) {
          const dramaObj = dramas.find((d) => d.id === dramaId);
          return [
            {
              dramaId,
              dramaTitle: dramaObj?.title,
              status: 'watching',
              watchedEpisodes: updatedList,
              addedAt: Date.now(),
              lastUpdated: Date.now(),
            },
            ...wList,
          ];
        } else {
          return wList.map((w) =>
            w.dramaId === dramaId
              ? {
                  ...w,
                  status: w.status === 'want_to_watch' ? 'watching' : w.status,
                  watchedEpisodes: updatedList,
                  lastUpdated: Date.now(),
                }
              : w
          );
        }
      });

      return {
        ...prev,
        [dramaId]: updatedList,
      };
    });
  };

  const isDramaWatchlisted = (dramaId: string) => {
    return watchlist.some((w) => w.dramaId === dramaId);
  };

  const getDramaWatchlistStatus = (dramaId: string): WatchlistStatus => {
    const item = watchlist.find((w) => w.dramaId === dramaId);
    return item ? item.status : 'want_to_watch';
  };

  // --- NOTIFICATIONS ACTIONS ---
  const handleMarkAllNotifsAsRead = () => {
    markNotificationIdsAsRead(notifications.map((n) => n.id));
  };

  const handleClearAllNotifications = async () => {
    setNotifications([]);
    safeStorageRemove('asiaflix_notifications');
    safeStorageRemove('asiaflix_sheet_release_notifs_v1');
    try {
      await clearAllNotificationsFromSupabase();
    } catch (e) {
      console.warn('Error clearing notifications from Supabase:', e);
    }
  };

  const handleDeleteNotification = async (notifId: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notifId));
    try {
      const rawRel = localStorage.getItem('asiaflix_sheet_release_notifs_v1');
      if (rawRel) {
        const parsedRel = JSON.parse(rawRel);
        if (Array.isArray(parsedRel)) {
          localStorage.setItem(
            'asiaflix_sheet_release_notifs_v1',
            JSON.stringify(parsedRel.filter((n: ReleaseNotification) => n?.id !== notifId))
          );
        }
      }
    } catch {}
    try {
      await deleteNotificationFromSupabase(notifId);
    } catch (e) {
      console.warn('Error deleting notification from Supabase:', e);
    }
  };

  const handleSelectNotification = (notif: ReleaseNotification) => {
    markNotificationIdsAsRead([notif.id]);
    let matched: DramaItem | undefined = notif.dramaId
      ? dramas.find((d) => d.id === notif.dramaId)
      : undefined;

    if (!matched) {
      const normalizeLookupText = (raw: string) =>
        raw
          .toLowerCase()
          .replace(/^(?:hindi\s+fan\s+dubbed\s+added|hindi\s+dubbed\s+added|original\s*\/?\s*eng\s+sub\s+added|fan\s+dubbed\s+added|new\s+release|issue\s+fixed|now\s+streaming|episode\s+drop|new\s+episodes?)\s*[:\-–|]*\s*/gi, '')
          .replace(/\((?:ep|episode|full\s*movie|hindi|fan\s*dub|eng\s*sub)[^)]*\)/gi, ' ')
          .replace(/\[[^\]]*\]/g, ' ')
          .replace(/\b(?:ep|episode)\s*\d+(?:\s*[-–to]+\s*\d+)?\b/gi, ' ')
          .replace(/\bfull\s+movie\b/gi, ' ')
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();

      const notifTitleNorm = normalizeLookupText(notif.title || '');
      const notifMsgNorm = normalizeLookupText(notif.message || '');
      const combinedNotifNorm = `${notifTitleNorm} ${notifMsgNorm}`.trim();

      if (notifTitleNorm) {
        matched = dramas.find((d) => {
          const dTitleNorm = normalizeLookupText(d.title);
          const dOrigNorm = d.originalTitle ? normalizeLookupText(d.originalTitle) : '';
          return (dTitleNorm && dTitleNorm === notifTitleNorm) || (dOrigNorm && dOrigNorm === notifTitleNorm);
        });
      }

      if (!matched && combinedNotifNorm) {
        const sortedByTitleLen = [...dramas].sort(
          (a, b) => normalizeLookupText(b.title).length - normalizeLookupText(a.title).length
        );
        matched = sortedByTitleLen.find((d) => {
          const dTitleNorm = normalizeLookupText(d.title);
          const dOrigNorm = d.originalTitle ? normalizeLookupText(d.originalTitle) : '';
          return (
            (dTitleNorm.length >= 3 && (notifTitleNorm.includes(dTitleNorm) || combinedNotifNorm.includes(dTitleNorm))) ||
            (dOrigNorm.length >= 3 && (notifTitleNorm.includes(dOrigNorm) || combinedNotifNorm.includes(dOrigNorm)))
          );
        });
      }
    }

    if (matched) {
      handleOpenDrama(matched);
    }
  };

  const handleAddNotification = (newNotif: ReleaseNotification) => {
    setNotifications((prev) => [newNotif, ...prev]);
  };

  const handleAddDrama = (newDrama: DramaItem) => {
    const taggedDrama: DramaItem = {
      ...newDrama,
    };
    setDramas((prev) => {
      const rest = prev.filter((d) => d.id !== taggedDrama.id);
      // Sabse Aage at index 0 (#1 priority)
      const updated = [taggedDrama, ...rest];

      // Update custom storage
      const savedCustom = safeStorageGet('asiaflix_custom_dramas');
      let customList: DramaItem[] = [];
      if (savedCustom) {
        try {
          const parsed = JSON.parse(savedCustom);
          if (Array.isArray(parsed)) customList = parsed;
        } catch (e) {
          console.error(e);
        }
      }
      const updatedCustom = [taggedDrama, ...customList.filter((d) => d.id !== taggedDrama.id)];
      safeStorageSet('asiaflix_custom_dramas', JSON.stringify(updatedCustom));
      safeStorageSet('asiaflix_curated_dramas_v4', JSON.stringify(updated));
      return updated;
    });
  };

  const handleMoveDramaToFront = (dramaId: string) => {
    setDramas((prev) => {
      const target = prev.find((d) => d.id === dramaId);
      if (!target) return prev;
      const rest = prev.filter((d) => d.id !== dramaId);
      const updatedTarget = {
        ...target,
        isSpotlight: true,
        isTrending: true,
      };
      // Sabse Aage at index 0
      const updated = [updatedTarget, ...rest];
      safeStorageSet('asiaflix_curated_dramas_v4', JSON.stringify(updated));
      return updated;
    });
  };

  // --- FILTERED DRAMAS ENGINE ---
  const filteredDramas = useMemo(() => {
    const trimmedQ = searchQuery.trim();
    const scoreMap = new Map<string, number>();

    const list = dramas.filter((d: DramaItem) => {
      // 1. Unified Smart Search Query (Title, Original, Lead Cast, Tags, Category, Details, Synopsis, Year)
      if (trimmedQ) {
        const sc = scoreDramaSearch(d, trimmedQ);
        if (sc <= 0) return false;
        scoreMap.set(d.id, sc);
      }

      // 2. Audio Filter (Telegram 1: Hindi, Telegram 2: Fan Dub, Telegram 3: Orig)
      if (selectedAudio !== 'all') {
        if (selectedAudio === 'Hindi Dubbed') {
          const hasHindi = Boolean(
            (d.telegramHindi && /https?:\/\//i.test(d.telegramHindi)) ||
              (d.episodes || []).some(
                (ep) =>
                  ep.audio === 'Hindi Dubbed' &&
                  Boolean(ep.streamLink || ep.hindiCustomAudioLink)
              ) ||
              d.movieStreamLink ||
              (d.availableAudios || []).some((a) => a === 'Hindi Dubbed')
          );
          if (!hasHindi) return false;
        } else if (selectedAudio === 'Fan Dubbed' || selectedAudio === 'Hindi Fan Dubbed') {
          const hasFan = Boolean(
            d.telegramFanDub ||
            d.availableAudios.some((a) => a.toLowerCase().includes('fan')) ||
            d.defaultAudio.toLowerCase().includes('fan') ||
            d.comingSoonAudios?.includes('Fan Dubbed') ||
            d.comingSoonAudios?.includes('Hindi Fan Dubbed')
          );
          if (!hasFan) return false;
        } else if (selectedAudio === 'Original / Eng Sub') {
          const hasOrig = Boolean(
            d.telegramOrig ||
            d.availableAudios.some((a) => a.toLowerCase().includes('orig') || a.toLowerCase().includes('sub')) ||
            d.defaultAudio.toLowerCase().includes('orig') ||
            d.comingSoonAudios?.includes('Original / Eng Sub')
          );
          if (!hasOrig) return false;
        }
      }

      // 3. Category Filter
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'Asian Movies' || selectedCategory === 'Movies') {
          if (!isAsianMovieTitle(d)) return false;
        } else if (selectedCategory === 'Hollywood / Bollywood' || selectedCategory === 'Holly/Bolly') {
          if (!isHollyBollyTitle(d)) return false;
        } else if (selectedCategory === 'Anime') {
          if (d.category !== 'Anime') return false;
        } else if (selectedCategory === 'Other Series' || selectedCategory === 'J-Drama') {
          const isMovie = d.isMovie || d.category === 'Asian Movies' || d.category.toLowerCase().includes('movie');
          const isOther =
            !isMovie &&
            !isHollyBollyTitle(d) &&
            d.category !== 'K-Drama' &&
            d.category !== 'C-Drama' &&
            d.category !== 'Anime' &&
            d.category !== 'Asian Movies' &&
            d.category !== 'Hollywood / Bollywood';
          if (!isOther) return false;
        } else if (d.category !== selectedCategory) {
          return false;
        }
      }

      // 4. Exact Multi-Source Release Year Filter
      if (selectedYear !== 'all') {
        if (!getDramaAllYears(d).has(selectedYear)) {
          return false;
        }
      }

      // 5. Status Filter
      if (selectedStatus !== 'all') {
        if (selectedStatus === 'Coming Soon') {
          const isComing = d.status.includes('Coming') || d.status.includes('Upcoming') || (d.comingSoonAudios && d.comingSoonAudios.length > 0);
          if (!isComing) return false;
        } else if (selectedStatus === 'Now Streaming (Ongoing)') {
          const isOngoing = d.status.includes('Now Streaming') || d.status.includes('Ongoing') || d.status.includes('Streaming');
          if (!isOngoing) return false;
        } else if (selectedStatus === 'Completed (Full Series)') {
          const isCompleted = d.status.includes('Completed') || d.status.includes('Full');
          if (!isCompleted) return false;
        } else if (d.status !== selectedStatus) {
          return false;
        }
      }

      // 6. Mood & Trope Quick-Filter
      if (selectedMood !== 'all') {
        if (selectedMood === 'short') {
          const isShort =
            (typeof d.totalEpisodes === 'number' && d.totalEpisodes <= 12) ||
            Boolean(d.isMovie) ||
            d.category === 'Asian Movies';
          if (!isShort) return false;
        } else {
          const haystack = [
            d.title,
            d.subCategory,
            d.synopsis,
            ...(d.tags || []),
            ...(d.hashtags || []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

          if (selectedMood === 'romance') {
            if (!/(romance|youth|love|comedy|idol|ceo|sweet|rom-com)/i.test(haystack)) return false;
          } else if (selectedMood === 'thriller') {
            if (!/(thriller|crime|action|mystery|supernatural|dark|revenge|horror|suspense)/i.test(haystack)) return false;
          } else if (selectedMood === 'fantasy') {
            if (!/(fantasy|historical|wuxia|period|sci-fi|palace|xianxia|myth|time travel)/i.test(haystack)) return false;
          }
        }
      }

      return true;
    });

    // Guarantee unique IDs across all search and filter views
    const seen = new Set<string>();
    const unique = list.filter((d: DramaItem) => {
      if (!d || !d.id || seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
    if (trimmedQ) {
      return unique.sort((a, b) => (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0));
    }
    return unique;
  }, [dramas, searchQuery, selectedAudio, selectedCategory, selectedYear, selectedStatus, selectedMood]);

  // Featured dramas for Hero Carousel (unique by ID)
  const featuredDramas = useMemo(() => {
    const seen = new Set<string>();
    const list = dramas.filter((d) => (d.isFeatured || d.isSpotlight) && !seen.has(d.id) && seen.add(d.id));
    return list.length > 0 ? list : Array.from(new Map(dramas.map((d) => [d.id, d])).values()).slice(0, 4);
  }, [dramas]);

  // Top Trending Spotlight items
  const spotlightDramas = useMemo(() => {
    const seen = new Set<string>();
    const customSpotlights = dramas.filter((d) => d.isSpotlight && !seen.has(d.id) && seen.add(d.id));
    if (customSpotlights.length > 0) return customSpotlights;
    const trendings = dramas.filter((d) => d.isTrending && !seen.has(d.id) && seen.add(d.id));
    if (trendings.length > 0) return trendings.slice(0, 4);
    return dramas.slice(0, 4);
  }, [dramas]);

  // Weekly Episode Drops & Airing Lineup items (STRICT: only titles that have active per-track schedules)
  const weekendDramas = useMemo(() => {
    const seen = new Set<string>();
    return dramas.filter((d) => {
      if (!d || !d.id || seen.has(d.id)) return false;
      const hasActiveSchedules = Boolean(d.activeTrackSchedules && d.activeTrackSchedules.length > 0);
      if (hasActiveSchedules) {
        seen.add(d.id);
        return true;
      }
      return false;
    });
  }, [dramas]);

  // Followed Ongoing Series with New Episode Drops
  const followedNewDropDramas = useMemo(() => {
    return dramas.filter((d) => {
      const entry = followedSeriesMap[d.id];
      if (!entry) return false;
      return (d.episodes?.length || 0) > (entry.lastSeenEpCount || 0);
    });
  }, [dramas, followedSeriesMap]);

  // Continue Watching dramas (combines watchlist progress and saved playback timestamps)
  const continueWatchingDramas = useMemo(() => {
    const timestampsMap = getWatchTimestamps();
    const watchingIds = new Set(
      watchlist
        .filter((w) => w.status === 'watching' || w.watchedEpisodes.length > 0)
        .map((w) => w.dramaId)
    );
    Object.keys(timestampsMap).forEach((id) => watchingIds.add(id));
    return dramas
      .filter((d) => watchingIds.has(d.id))
      .sort((a, b) => (timestampsMap[b.id]?.updatedAt || 0) - (timestampsMap[a.id]?.updatedAt || 0));
  }, [dramas, watchlist, watchTimestampsVersion]);

  // Recommended for You
  const recommendedDramas = useMemo(() => {
    const preferredGenres = new Set<string>();
    watchlist.forEach((w) => {
      const d = dramas.find((item) => item.id === w.dramaId);
      if (d) {
        d.tags.forEach((t) => preferredGenres.add(t.toLowerCase()));
      }
    });

    if (preferredGenres.size > 0) {
      const recs = dramas.filter((d) => {
        if (watchlist.some((w) => w.dramaId === d.id)) return false;
        return d.tags.some((t) => preferredGenres.has(t.toLowerCase())) || d.rating >= 9.2;
      });
      if (recs.length >= 3) return recs.slice(0, 10);
    }

    return dramas.filter((d) => d.rating >= 9.0).slice(0, 10);
  }, [dramas, watchlist]);

  // Section Collections
  const comingSoonDramas = useMemo(() => dramas.filter((d) => 
    d.status.includes('Coming') || d.status.includes('Upcoming') || (d.comingSoonAudios && d.comingSoonAudios.length > 0)
  ), [dramas]);
  const trendingDramas = useMemo(() => {
    const seen = new Set<string>();
    const curatedTrending = dramas.filter((d) => d.isTrending && !seen.has(d.id) && seen.add(d.id));
    if (curatedTrending.length > 0) return curatedTrending;
    return dramas.filter((d) => (d.status.includes('Ongoing') || d.status.includes('Now Streaming')) && !seen.has(d.id) && seen.add(d.id));
  }, [dramas]);
  const ongoingDramas = useMemo(() => dramas.filter((d) => d.status.includes('Ongoing') || d.status.includes('Now Streaming')), [dramas]);
  
  // STRICT: Only include titles with verified Official Hindi Dubbed video stream or explicit HD Hindi audio
  const hindiDubbedList = useMemo(
    () =>
      dramas.filter((d) =>
        Boolean(
          (d.telegramHindi && /https?:\/\//i.test(d.telegramHindi)) ||
            d.movieStreamLink ||
            (d.episodes || []).some(
              (ep) =>
                ep.audio === 'Hindi Dubbed' &&
                Boolean(ep.streamLink || ep.hindiCustomAudioLink)
            )
        )
      ),
    [dramas]
  );
  const fanDubbedList = useMemo(() => dramas.filter((d) => 
    Boolean(d.telegramFanDub && d.telegramFanDub.toLowerCase().includes('http'))
  ), [dramas]);
  const origEngSubList = useMemo(() => dramas.filter((d) => 
    Boolean(d.telegramOrig && d.telegramOrig.toLowerCase().includes('http'))
  ), [dramas]);
  const kdramaList = useMemo(() => dramas.filter((d) => d.category === 'K-Drama'), [dramas]);
  const cdramaList = useMemo(() => dramas.filter((d) => d.category === 'C-Drama'), [dramas]);
  const animeList = useMemo(() => dramas.filter((d) => d.category === 'Anime'), [dramas]);
  const otherSeriesList = useMemo(() => dramas.filter((d) => {
    const isMovie = d.isMovie || d.category === 'Asian Movies' || d.category.toLowerCase().includes('movie');
    return !isMovie && !isHollyBollyTitle(d) && d.category !== 'K-Drama' && d.category !== 'C-Drama' && d.category !== 'Anime' && d.category !== 'Asian Movies' && d.category !== 'Hollywood / Bollywood';
  }), [dramas]);
  const asianMoviesList = useMemo(() => dramas.filter((d) => isAsianMovieTitle(d)), [dramas]);
  const hollyBollyList = useMemo(() => dramas.filter((d) => isHollyBollyTitle(d)), [dramas]);
  const completedList = useMemo(() => dramas.filter((d) => d.status.includes('Completed') || d.status.includes('Full')), [dramas]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const handleFocusSearch = () => {
    window.scrollTo({ top: 400, behavior: 'smooth' });
  };

  const handleSurpriseMe = () => {
    const preferredAudio = vipProfile?.defaultAudio;
    const streamPool = dramas.filter((d) =>
      Boolean(
        d.movieStreamLink ||
          d.movieFanDubStreamLink ||
          d.movieEngSubStreamLink ||
          d.episodes?.some((e) => e.streamLink || e.hindiFanDubStreamLink || e.engSubStreamLink)
      )
    );
    const audioMatchedPool = preferredAudio
      ? (streamPool.length > 0 ? streamPool : dramas).filter((d) => {
          if (d.defaultAudio === preferredAudio || d.availableAudios.includes(preferredAudio)) {
            return true;
          }
          if (preferredAudio === 'Hindi Dubbed') {
            return Boolean(d.telegramHindi || d.movieStreamLink || d.episodes?.some((e) => e.streamLink));
          }
          if (preferredAudio === 'Hindi Fan Dubbed' || preferredAudio === 'Fan Dubbed') {
            return Boolean(d.telegramFanDub || d.movieFanDubStreamLink || d.episodes?.some((e) => e.hindiFanDubStreamLink));
          }
          return Boolean(d.telegramOrig || d.movieEngSubStreamLink || d.episodes?.some((e) => e.engSubStreamLink));
        })
      : [];
    const basePool = audioMatchedPool.length > 0 ? audioMatchedPool : streamPool.length > 0 ? streamPool : dramas;
    const topPool = basePool.filter((d) => d.rating >= 8.8);
    const pool = topPool.length > 0 ? topPool : basePool;
    if (pool.length === 0) return;

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (rouletteTimerRef.current) window.clearInterval(rouletteTimerRef.current);

    let tick = 0;
    setRouletteState({
      isOpen: true,
      displayTitle: pool[0].title,
      chosenTitle: null,
    });

    rouletteTimerRef.current = window.setInterval(() => {
      tick += 1;
      const sample = pool[Math.floor(Math.random() * pool.length)];
      if (tick >= 11) {
        if (rouletteTimerRef.current) window.clearInterval(rouletteTimerRef.current);
        setRouletteState({
          isOpen: true,
          displayTitle: chosen.title,
          chosenTitle: chosen.title,
        });
        window.setTimeout(() => {
          setRouletteState({ isOpen: false, displayTitle: '', chosenTitle: null });
          handleOpenDrama(chosen);
          if (preferredAudio) setDeepLinkTrack(preferredAudio);
        }, 280);
      } else {
        setRouletteState({
          isOpen: true,
          displayTitle: sample.title,
          chosenTitle: null,
        });
      }
    }, 75);
  };

  const closeAllOverlaysAndDramas = () => {
    pendingDeepLinkRef.current = null;
    setIsMiniPlayer(false);
    setDeepLinkEpisode(null);
    setDeepLinkTime(null);
    setDeepLinkParty(null);
    setDeepLinkTrack(null);
    setSelectedDrama(null);
    document.title = DEFAULT_DOC_TITLE;
    if (!checkIsInstallRoute() && !isHandlingPopStateRef.current && (window.location.pathname !== '/' || window.location.search)) {
      safeHistoryPushState({}, '', '/');
    }
    setIsWatchlistOpen(false);
    setIsNotificationsOpen(false);
    setIsRequestOpen(false);
    setIsSupportOpen(false);
    setIsArcadeOpen(false);
    setIsAdminOpen(false);
    setIsInstantSearchOpen(false);
    setIsAppDrawerOpen(false);
    setIsClipsOpen(false);
    setInitialClipId(null);
    setIsMusicOpen(false);
    setInitialMusicVideo(null);
    setIsAiChatOpen(false);
    setIsAsiaFlixUseOpen(false);
    setIsProfileModalOpen(false);
    setIsFirstTimeProfileGateOpen(false);
    setIsAppDownloadModalOpen(false);
    setIsBirthdayModalOpen(false);
  };

  const handleGoHome = () => {
    setSearchQuery('');
    setInstantSearchQuery('');
    setInstantFilter('All');
    setSelectedAudio('all');
    setSelectedCategory('all');
    setSelectedYear('all');
    setSelectedStatus('all');
    setSelectedMood('all');
    closeAllOverlaysAndDramas();
    setActiveAppTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Most recent unfinished episode for Installed App Mode "Resume Watching" Floating Mini-Bar
  const latestResumeItem = useMemo(() => {
    const map = getWatchTimestamps();
    const entries = Object.entries(map)
      .filter(([, entry]) => {
        if (!entry || entry.currentTime < 2) return false;
        if (entry.duration > 30 && entry.currentTime / entry.duration >= 0.94) return false;
        return true;
      })
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));

    for (const [dramaId, entry] of entries) {
      const matched = dramas.find((d) => d.id === dramaId);
      if (matched) {
        return { drama: matched, entry };
      }
    }
    return null;
  }, [dramas, watchTimestampsVersion]);

  const activeAppQuickChip: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule' = useMemo(() => {
    if (selectedCategory === 'K-Drama') return 'K-Drama';
    if (selectedCategory === 'C-Drama') return 'C-Drama';
    if (selectedCategory === 'Anime') return 'Anime';
    if (selectedCategory === 'Asian Movies') return 'Asian Movies';
    if (selectedAudio === 'Hindi Dubbed') return 'Hindi Dubbed';
    return 'all';
  }, [selectedCategory, selectedAudio]);

  const handleSelectAppQuickChip = (
    chip: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule'
  ) => {
    if (chip === 'schedule') {
      setSearchQuery('');
      setSelectedCategory('all');
      setSelectedAudio('all');
      setSelectedStatus('all');
      setActiveAppTab('home');
      window.setTimeout(() => {
        document.getElementById('app-sec-schedule')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    if (chip === 'all') {
      setSearchQuery('');
      setSelectedCategory('all');
      setSelectedAudio('all');
      setSelectedStatus('all');
      return;
    }
    if (chip === 'Hindi Dubbed') {
      setSelectedCategory('all');
      setSelectedStatus('all');
      setSelectedAudio('Hindi Dubbed');
      return;
    }
    setSelectedAudio('all');
    setSelectedStatus('all');
    setSelectedCategory(chip);
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const [isPhoneDevice, setIsPhoneDevice] = useState<boolean>(() => detectPhoneOrPortrait());
  const [isNarrowMobileWeb, setIsNarrowMobileWeb] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isInsideAdminPhonePreviewFrame() || window.innerWidth < 768 : false
  );

  useEffect(() => {
    const updatePhoneState = () => {
      if (isInsideAdminPhonePreview) {
        setIsPhoneDevice(true);
        setIsNarrowMobileWeb(true);
        return;
      }
      setIsPhoneDevice(detectPhoneOrPortrait());
      setIsNarrowMobileWeb(window.innerWidth < 768);
    };
    updatePhoneState();
    window.addEventListener('resize', updatePhoneState);
    window.addEventListener('orientationchange', updatePhoneState);
    return () => {
      window.removeEventListener('resize', updatePhoneState);
      window.removeEventListener('orientationchange', updatePhoneState);
    };
  }, [isInsideAdminPhonePreview]);

  const hasBlockingModalOpen = Boolean(
    (selectedDrama && !isMiniPlayer) ||
      isWatchlistOpen ||
      isNotificationsOpen ||
      isRequestOpen ||
      isSupportOpen ||
      isArcadeOpen ||
      isAdminOpen ||
      isInstantSearchOpen ||
      isAppDrawerOpen ||
      isClipsOpen ||
      isMusicOpen ||
      isAiChatOpen ||
      isAsiaFlixUseOpen ||
      isProfileModalOpen ||
      isFirstTimeProfileGateOpen ||
      isAppDownloadModalOpen ||
      isAppUpdateModalOpen ||
      isAdminModeSwitcherOpen ||
      isLanguageModalOpen ||
      rouletteState.isOpen ||
      isBirthdayModalOpen ||
      (appLockState.isLocked && !isAdminOpen)
  );

  useEffect(() => {
    if (!hasBlockingModalOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [hasBlockingModalOpen]);

  const shouldShowInstalledBottomNav = Boolean(
    isInstalledApp &&
      !isInstallRoute &&
      !appLockState.isLocked &&
      Boolean(vipProfile || demoSession) &&
      !isFirstTimeProfileGateOpen &&
      !isAdminOpen &&
      !isNativeFullscreen
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-afp-nav-hidden', shouldShowInstalledBottomNav ? 'false' : 'true');
  }, [shouldShowInstalledBottomNav]);

  return (
    <div
      className={`min-h-screen bg-black text-white flex flex-col relative selection:bg-[#e50914] selection:text-white w-full ${
        appLockState.isLocked && !isAdminOpen ? 'overflow-hidden max-h-screen' : ''
      }`}
    >
      {suspendedNotice?.suspended && !isAdminAuthenticated && (
        <div
          className="fixed inset-0 z-[100200] bg-[#05060b] flex items-center justify-center p-6 text-center"
          role="alertdialog"
          aria-label="Account suspended"
        >
          <div className="max-w-md w-full rounded-2xl bg-[#0e111b] border border-rose-500/40 p-6 space-y-3 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 flex items-center justify-center mx-auto text-xl font-black">
              !
            </div>
            <h2 className="text-xl font-black text-white">Access Suspended</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {suspendedNotice.reason ||
                'Your account or device has been temporarily blocked due to a policy violation.'}
            </p>
            <p className="text-xs text-zinc-500">
              If you believe this was a mistake, please contact AsiaFlix Prime support.
            </p>
          </div>
        </div>
      )}
      {isInstalledApp && tgGateOpen && !isAdminAuthenticated && !effectiveAdminUi && (
        <TelegramChannelGateModal
          isOpen={tgGateOpen}
          deviceInstallId={getOrCreateDeviceInstallId()}
          email={supabaseUser?.email || ''}
          botUsername={tgBotUsername}
          channelInviteUrl={tgInviteUrl}
          initialStatus={tgGateStatus}
          initialError={tgGateError}
          onVerified={() => {
            setTgGateOpen(false);
            setTgGateError('');
            setTgGateStatus('verified');
          }}
          onDemoVerified={(session) => {
            setDemoSession(session);
            setNativeScreenProtection(true);
            setTgGateOpen(false);
            setTgGateError('');
            setTgGateStatus('verified');
            setIsFirstTimeProfileGateOpen(false);
            setIsProfileModalOpen(false);
          }}
        />
      )}
      {/* Global 0ms GPU Alpha-Key SVG Filter for Black-Background Logos */}
      <svg width="0" height="0" className="absolute pointer-events-none opacity-0" aria-hidden="true">
        <defs>
          <filter id="asiaflix-remove-black" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  3.3 3.3 3.3 0 -0.42" />
          </filter>
        </defs>
      </svg>

      {/* Cinematic App Launch Splash Animation (Always plays on app/portal open, never blocks /install) */}
      {showAppSplash && !isInstallPage && (
        <AppLaunchSplash
          logoUrl={customLogoUrl}
          onComplete={() => setShowAppSplash(false)}
        />
      )}

      {/* Full-Screen Welcome 2027 Celebration Splash (strict Jan 1 IST 24h window or Owner Preview; paused during video playback) */}
      {!isInstallPage &&
        !showAppSplash &&
        isNewYear2027Live &&
        ny2027SplashOpen &&
        !(selectedDrama && !isMiniPlayer) && (
          <NewYear2027Splash
            key={`ny27-splash-${ny2027SplashKey}`}
            isOwnerPreview={ny2027PreviewActive}
            paused={Boolean(selectedDrama && !isMiniPlayer)}
            onComplete={() => {
              markNewYear2027SplashShown(ny2027PreviewActive);
              setNy2027SplashOpen(false);
            }}
          />
        )}

      {/* Welcome 2027 Home Festive Atmosphere (completely unmounted behind games/video/modals for zero GPU lag) */}
      {!isInstallPage &&
        isNewYear2027Live &&
        !isArcadeOpen &&
        !(selectedDrama && !isMiniPlayer) && (
          <NewYear2027HomeAtmosphere
            paused={Boolean(
              isClipsOpen ||
                isMusicOpen ||
                isAiChatOpen ||
                isAdminOpen ||
                isAppDrawerOpen ||
                isInstantSearchOpen ||
                isLanguageModalOpen ||
                isProfileModalOpen ||
                isFirstTimeProfileGateOpen ||
                isWatchlistOpen ||
                isNotificationsOpen ||
                isRequestOpen ||
                isSupportOpen ||
                isAsiaFlixUseOpen ||
                isAppDownloadModalOpen ||
                isAppUpdateModalOpen ||
                isAdminModeSwitcherOpen ||
                isBirthdayModalOpen ||
                rouletteState.isOpen
            )}
          />
        )}

      {/* Crisp Falling Particle Ambience Canvas (Completely unmounted behind games/video playback) */}
      {!isInstallPage && !isArcadeOpen && !(selectedDrama && !isMiniPlayer) && (
        <SakuraCanvas
          enabled={Boolean(activeFestival) || particleMode !== 'off'}
          mode={activeFestival ? activeFestival.particleMode : particleMode}
          paused={Boolean(
            isClipsOpen ||
              isMusicOpen ||
              isAiChatOpen ||
              isAdminOpen ||
              isAppDrawerOpen ||
              isInstantSearchOpen ||
              isLanguageModalOpen ||
              isProfileModalOpen ||
              isFirstTimeProfileGateOpen ||
              isWatchlistOpen ||
              isNotificationsOpen ||
              isRequestOpen ||
              isSupportOpen ||
              isAsiaFlixUseOpen ||
              isAppDownloadModalOpen ||
              isAppUpdateModalOpen ||
              isAdminModeSwitcherOpen ||
              isBirthdayModalOpen ||
              rouletteState.isOpen
          )}
        />
      )}

      {!isInstalledApp &&
        !isAdminAuthenticated &&
        !effectiveAdminUi &&
        (isInstallRoute || Boolean(webGateSelection) || Boolean(urlDeepLink?.slug)) && (
        <div className="fixed inset-0 z-[9990] overflow-y-auto bg-black">
          <AppRequiredGate
            logoUrl={transparentAppLogo}
            clickedDrama={
              webGateSelection?.drama ||
              (gateDeepLink?.slug ? findDramaBySlug(dramas, gateDeepLink.slug) || null : null)
            }
            deepLinkSlug={
              webGateSelection ? createDramaSlug(webGateSelection.drama) : gateDeepLink?.slug ?? null
            }
            deepLinkEp={webGateSelection ? webGateSelection.epNum : gateDeepLink?.epNum ?? null}
            isFullMovie={Boolean(
              webGateSelection
                ? isMovieContent(webGateSelection.drama)
                : gateDeepLink?.isFullMovie
            )}
            isInstallPage={isInstallRoute}
            allowIosSafariFallback={adConfig.allowIosSafariFallback !== false}
            onBackToPortal={() => {
              setWebGateSelection(null);
              clearPendingDeepLinkFromStorage();
              safeSessionRemove(INSTALL_INTENT_SESSION_KEY);
              setIsInstallPage(false);
              if (typeof window !== 'undefined' && window.location.pathname !== '/') {
                safeHistoryPushState({}, '', '/');
              }
            }}
            onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
            installHintToast={installGuideToast}
            installSocialProofBadge={adConfig.installSocialProofBadge}
          />
        </div>
      )}

      {(isInstalledApp || isAdminAuthenticated || effectiveAdminUi) && selectedDrama && (
        <Suspense fallback={null}>
          <LazyDramaDetailModal
            drama={selectedDrama}
            allDramas={dramas}
            onSelectDrama={(nextDrama) => handleOpenDrama(nextDrama)}
            initialEpisode={deepLinkEpisode}
            initialTimestamp={deepLinkTime}
            initialPartyRoom={deepLinkParty}
            initialTrack={deepLinkTrack}
            isMiniPlayer={isMiniPlayer}
            onToggleMiniPlayer={() => setIsMiniPlayer((prev) => !prev)}
            onActiveEpisodeChange={handleActiveEpisodeChange}
            onClose={handleCloseDrama}
            onToggleWatchlist={handleToggleWatchlist}
            isWatchlisted={isDramaWatchlisted(selectedDrama.id)}
            watchlistStatus={getDramaWatchlistStatus(selectedDrama.id)}
            watchedEpisodes={watchedEpisodesMap[selectedDrama.id] || []}
            onToggleEpisodeWatched={handleToggleEpisodeWatched}
            onMoveToFront={handleMoveDramaToFront}
            isAdminAuthenticated={effectiveAdminUi}
            isOwnerRole={Boolean(effectiveAdminUi && adminRole === 'owner')}
            canBypassCaptureProtection={isAdminAuthenticated}
            isUnder18={isUnder18User(vipProfile)}
            vipProfileId={vipProfile?.id}
            vipDob={vipProfile?.dob}
            isInstalledApp={isInstalledApp}
            onRequestInstallApp={() => {
              if (isAppInstallEnabled()) setIsAppDownloadModalOpen(true);
            }}
            isTopOne={dramas[0]?.id === selectedDrama.id || selectedDrama.spotlightTag === 'TOP #1'}
            onSubscribeDubAlert={handleSubscribeDubAlert}
            customLogoUrl={customLogoUrl}
            adConfig={adConfig}
            userEmail={supabaseUser?.email ?? null}
            onReportIssue={() => {
              handleCloseDrama();
              setIsSupportOpen(true);
            }}
            onPlayMusicVideo={(mv) => {
              setInitialMusicVideo(mv);
              setIsMusicOpen(true);
            }}
            onToggleDataSaver={(enabled) => {
              if (!vipProfile) return;
              const nextProfile: VipProfile = {
                ...vipProfile,
                dataSaverDefault: enabled,
                updatedAt: Date.now(),
              };
              saveVipProfile(nextProfile);
              setVipProfile(nextProfile);
            }}
            onOpenOfflineVault={() => {
              handleCloseDrama();
              setProfileInitialSubView('downloads');
              setIsProfileModalOpen(true);
            }}
            vipProfileDefaults={
              vipProfile
                ? {
                    preferredSubLang: vipProfile.preferredSubLang,
                    autoPlayNext: vipProfile.autoPlayNext,
                    dataSaverDefault: vipProfile.dataSaverDefault,
                    autoSkipIntro: vipProfile.autoSkipIntro,
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      {!(
        !isInstalledApp &&
        !isAdminAuthenticated &&
        !effectiveAdminUi &&
        (isInstallRoute || Boolean(webGateSelection) || Boolean(urlDeepLink?.slug))
      ) &&
        (!isInstalledApp || !selectedDrama || isMiniPlayer) && (
        <>
          {/* Header / Navbar (Website Mode Only — fixed top-0 with blurred dark glass & quick category strip) */}
          {!isInstalledApp && (
            <Navbar
              unreadNotifsCount={unreadCount}
              watchlistCount={watchlist.length}
              sakuraEnabled={particleMode !== 'off'}
              particleMode={particleMode}
              onToggleSakura={handleCycleParticleMode}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              onOpenWatchlist={() => setIsWatchlistOpen(true)}
              onOpenArcade={() => setIsArcadeOpen(true)}
              onOpenSupport={() => setIsSupportOpen(true)}
              onOpenRequest={() => setIsRequestOpen(true)}
              onOpenAdmin={handleAdminEntryTrigger}
              isAdminAuthenticated={effectiveAdminUi}
              logoUrl={customLogoUrl}
              sheetSyncCount={dramas.length}
              isSheetSyncing={sheetSyncState.isSyncing}
              onRefreshSheet={() => fetchGoogleSheetData()}
              onOpenSearch={() => setIsInstantSearchOpen(true)}
              onOpenSearchModal={() => setIsInstantSearchOpen(true)}
              onGoHome={handleGoHome}
              vipStats={vipStats}
              vipProfile={vipProfile}
              onSurpriseMe={handleSurpriseMe}
              onInstallApp={navigateToInstallPage}
              onOpenAppDownloadModal={navigateToInstallPage}
              isAppInstalled={false}
              isInstalledApp={isInstalledApp}
              onOpenAppMenu={() => setIsAppDrawerOpen(true)}
              onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
              onOpenAppUpdate={handleOpenAppUpdateModal}
              hasAppUpdate={hasAppUpdate}
              activeAppQuickChip={activeAppQuickChip}
              onSelectAppQuickChip={handleSelectAppQuickChip}
              isUserBirthdayToday={isUserBirthdayToday}
              isMusicOpen={isMusicOpen}
              isRouletteOpen={rouletteState.isOpen}
              onOpenLanguage={() => setIsLanguageModalOpen(true)}
              activeAppTab={activeAppTab}
              isNewYear2027Active={isNewYear2027Live && !(selectedDrama && !isMiniPlayer)}
            />
          )}

          {!isInstalledApp && (
            <div className="pt-[84px] md:pt-[104px] w-full overflow-x-hidden">
              {/* Top Notice Running Marquee (Website Mode Only) */}
              <MarqueeNotice noticeText={marqueeText} isLiveSynced={true} />

              {/* Audience Instant Push & Telegram Bot Alerts Banner (Website Mode Only) */}
              <AudienceNotificationBanner
                botUsername={telegramBotSettings.botUsername}
                onOpenNotificationsDrawer={() => setIsNotificationsOpen(true)}
                isWebPortal={true}
              />
            </div>
          )}

          {/* Pre-Midnight Sleek 2027 Countdown Pill & Festival Celebration Card (Rendered inline on Web/Stream; passed below fixed header into AppHomeFeed on Installed Home) */}
          {(() => {
            const festivalBannerNode = (
              <>
                {!isNewYear2027Live && ny2027CountdownVisible && !selectedDrama && (
                  <NewYear2027CountdownPill
                    countdownText={formatCountdownHms(ny2027CountdownMs)}
                    className={isInstalledApp ? 'pt-0.5' : 'pt-1.5'}
                  />
                )}
                {activeFestival && !festivalGreetingDismissed && !selectedDrama && (
                  activeFestival.id === 'new_year' ? (
                    <NewYear2027CelebrationCard
                      isOwnerPreview={ny2027PreviewActive}
                      className={isInstalledApp ? 'pt-0.5' : 'pt-1.5'}
                      onReplayFireworks={() => {
                        setNy2027SplashKey((k) => k + 1);
                        setNy2027SplashOpen(true);
                      }}
                      onDismiss={() => {
                        dismissFestivalGreeting(activeFestival.id);
                        setFestivalGreetingDismissed(true);
                      }}
                    />
                  ) : (() => {
                    const borderGrad =
                      activeFestival.id === 'christmas'
                        ? 'from-amber-300/70 via-rose-500/65 to-amber-200/50'
                        : activeFestival.id === 'republic_day' || activeFestival.id === 'independence_day'
                        ? 'from-orange-400/75 via-white/55 to-emerald-400/75'
                        : activeFestival.id === 'eid_ul_fitr' || activeFestival.id === 'eid_ul_adha'
                        ? 'from-emerald-400/70 via-amber-300/60 to-teal-400/55'
                        : activeFestival.id === 'valentine'
                        ? 'from-rose-400/75 via-amber-200/55 to-pink-400/65'
                        : activeFestival.id === 'holi'
                        ? 'from-fuchsia-400/65 via-amber-300/60 to-cyan-400/65'
                        : 'from-amber-300/80 via-amber-500/60 to-orange-400/55';
                    const kickerColor =
                      activeFestival.id === 'republic_day' || activeFestival.id === 'independence_day'
                        ? 'text-amber-200'
                        : activeFestival.id === 'eid_ul_fitr' || activeFestival.id === 'eid_ul_adha'
                        ? 'text-emerald-300'
                        : activeFestival.id === 'valentine'
                        ? 'text-rose-300'
                        : 'text-amber-300';
                    return (
                      <div className={`w-full px-3 sm:px-6 ${isInstalledApp ? 'pt-0.5' : 'pt-1.5'} max-w-[1440px] mx-auto`}>
                        <div className={`relative p-[1px] rounded-2xl bg-gradient-to-r ${borderGrad} shadow-[0_12px_36px_rgba(0,0,0,0.55)]`}>
                          <div className="relative overflow-hidden flex items-center justify-between gap-3 px-3 sm:px-4 py-2 sm:py-2.5 rounded-[15px] bg-[#0d0f18]/90 backdrop-blur-xl">
                            <div
                              className="pointer-events-none absolute -top-10 -left-10 w-36 h-36 rounded-full blur-2xl opacity-30"
                              style={{ backgroundColor: activeFestival.accentHex }}
                            />
                            <div
                              className="pointer-events-none absolute -bottom-10 -right-10 w-36 h-36 rounded-full blur-2xl opacity-20"
                              style={{ backgroundColor: activeFestival.accentHex }}
                            />
                            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                              <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-festival-sheen" />
                            </div>
                            <div className="relative z-10 flex items-center gap-2.5 sm:gap-3 min-w-0">
                              <div
                                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full shrink-0 flex items-center justify-center bg-white/[0.08] border border-white/15 shadow-inner"
                                style={{ boxShadow: `0 0 18px ${activeFestival.accentHex}44` }}
                              >
                                <span className="text-base sm:text-lg leading-none select-none">{activeFestival.emoji}</span>
                              </div>
                              <div className="min-w-0 flex flex-col leading-tight">
                                <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.18em] ${kickerColor} truncate`}>
                                  ✨ FESTIVE SPECIAL · ASIAFLIX PRIME
                                </span>
                                <span className="text-xs sm:text-sm font-extrabold tracking-tight text-white truncate mt-0.5">
                                  {activeFestival.greeting}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                dismissFestivalGreeting(activeFestival.id);
                                setFestivalGreetingDismissed(true);
                              }}
                              aria-label="Dismiss festival greeting"
                              className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center bg-white/[0.07] hover:bg-white/[0.16] text-zinc-200 hover:text-white border border-white/10 cursor-pointer shrink-0 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </>
            );
            return !isInstalledApp || activeAppTab === 'stream' ? festivalBannerNode : null;
          })()}

          {isInstalledApp ? (
            <>
              {activeAppTab === 'stream' ? (
                <div className="min-h-screen w-full pb-28 bg-black">
                  <Navbar
                    unreadNotifsCount={unreadCount}
                    watchlistCount={watchlist.length}
                    sakuraEnabled={particleMode !== 'off'}
                    particleMode={particleMode}
                    onToggleSakura={handleCycleParticleMode}
                    onOpenNotifications={() => setIsNotificationsOpen(true)}
                    onOpenWatchlist={() => setIsWatchlistOpen(true)}
                    onOpenArcade={() => setIsArcadeOpen(true)}
                    onOpenSupport={() => setIsSupportOpen(true)}
                    onOpenRequest={() => setIsRequestOpen(true)}
                    onOpenAdmin={handleAdminEntryTrigger}
                    isAdminAuthenticated={effectiveAdminUi}
                    logoUrl={customLogoUrl}
                    sheetSyncCount={dramas.length}
                    isSheetSyncing={sheetSyncState.isSyncing}
                    onRefreshSheet={() => fetchGoogleSheetData()}
                    onOpenSearch={() => setIsInstantSearchOpen(true)}
                    onOpenSearchModal={() => setIsInstantSearchOpen(true)}
                    onGoHome={handleGoHome}
                    vipStats={vipStats}
                    vipProfile={vipProfile}
                    onOpenProfile={() => setIsProfileModalOpen(true)}
                    onSurpriseMe={handleSurpriseMe}
                    onInstallApp={handleInstallApp}
                    onOpenAppDownloadModal={() => {
                      if (isAppInstallEnabled()) setIsAppDownloadModalOpen(true);
                    }}
                    isAppInstalled={isAppInstalled}
                    isInstalledApp={true}
                    onOpenAppMenu={() => setIsAppDrawerOpen(true)}
                    onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
                    onOpenMusic={() => {
                      setInitialMusicVideo(null);
                      setIsMusicOpen(true);
                    }}
                    onOpenAppUpdate={handleOpenAppUpdateModal}
                    hasAppUpdate={hasAppUpdate}
                    activeAppQuickChip={activeAppQuickChip}
                    onSelectAppQuickChip={(chip) => {
                      setActiveAppTab('home');
                      handleSelectAppQuickChip(chip);
                    }}
                    isUserBirthdayToday={isUserBirthdayToday}
                    isMusicOpen={isMusicOpen}
                    isRouletteOpen={rouletteState.isOpen}
                    onOpenLanguage={() => setIsLanguageModalOpen(true)}
                    activeAppTab={activeAppTab}
                    onOpenStreamTab={() => {
                      closeAllOverlaysAndDramas();
                      setActiveAppTab('stream');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    isNewYear2027Active={isNewYear2027Live && !(selectedDrama && !isMiniPlayer)}
                  />

                  <section className="max-w-[1440px] mx-auto px-3 sm:px-6 pt-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h1 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2">
                          <span>📡 Direct Stream Directory</span>
                        </h1>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          All streamable series &amp; movies organized by release year with 1-tap episode playback
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleGoHome}
                        className="self-start px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer"
                      >
                        ← Back to Home
                      </button>
                    </div>

                    {/* Sticky Stream Directory Search Bar */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setStreamSearchQuery(streamSearchInput);
                      }}
                      className="sticky top-[58px] z-30 py-2 bg-black/95 border-b border-white/10 flex items-center gap-2"
                    >
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={streamSearchInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStreamSearchInput(val);
                            setStreamSearchQuery(val);
                          }}
                          placeholder="Search stream series or movies by title, cast, category..."
                          className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 focus:border-[#e50914] text-xs sm:text-sm text-white placeholder-zinc-400 outline-none transition-colors"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-[#e50914] hover:bg-[#ff1e56] text-white text-xs font-black shrink-0 flex items-center gap-1.5 shadow-[0_0_12px_rgba(229,9,20,0.4)] cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Search</span>
                      </button>
                      {(streamSearchInput || streamSearchQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            setStreamSearchInput('');
                            setStreamSearchQuery('');
                          }}
                          className="px-3 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-zinc-200 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </form>

                    {/* Segmented Mode Filter: All | ▶ Stream HD | ⬇️ Download Hub */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'all', label: 'All Titles' },
                          { id: 'stream', label: '▶ Stream HD' },
                          { id: 'download', label: '⬇️ Download Hub' },
                        ] as const
                      ).map((tab) => {
                        const isSel = streamTabFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStreamTabFilter(tab.id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-black whitespace-nowrap border transition-all cursor-pointer ${
                              isSel
                                ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                                : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/15'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Release Year Filter Pills */}
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {[
                        { id: 'all', label: 'All Years' },
                        { id: '2026', label: '2026' },
                        { id: '2025', label: '2025' },
                        { id: '2024', label: '2024' },
                        { id: '2023', label: '2023' },
                        { id: '2022', label: '2022' },
                        { id: 'older', label: 'Older' },
                      ].map((yr) => {
                        const isSel = streamYearFilter === yr.id;
                        return (
                          <button
                            key={yr.id}
                            type="button"
                            onClick={() => setStreamYearFilter(yr.id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                              isSel
                                ? 'bg-[#e50914] text-white border-[#e50914] shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                                : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border-white/10'
                            }`}
                          >
                            {yr.label}
                          </button>
                        );
                      })}
                    </div>

                    {streamableDramas.length === 0 ? (
                      <div className="py-16 px-4 text-center rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                        <p className="text-sm font-bold text-zinc-200">
                          No streamable or downloadable series found matching your search or filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStreamTabFilter('all');
                            setStreamYearFilter('all');
                            setStreamSearchInput('');
                            setStreamSearchQuery('');
                          }}
                          className="px-4 py-2 rounded-xl bg-[#e50914] text-white text-xs font-bold cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {streamableDramas.map((d) => {
                          const isFilm = isMovieContent(d);
                          const streamEpisodes = (d.episodes || []).filter(
                            (e) =>
                              e.streamLink ||
                              e.pixelDrainUrl ||
                              e.hindiFanDubStreamLink ||
                              e.engSubStreamLink ||
                              e.downloadLinks?.q480 ||
                              e.downloadLinks?.q720 ||
                              e.downloadLinks?.q1080
                          );
                          const hasFullZip = Boolean(
                            d.completeZipDownloads?.q480 ||
                              d.completeZipDownloads?.q720 ||
                              d.completeZipDownloads?.q1080
                          );
                          const hasHindiDownloads = Boolean(
                            hasFullZip ||
                              d.movieDownloadLinks?.q480 ||
                              d.movieDownloadLinks?.q720 ||
                              d.movieDownloadLinks?.q1080 ||
                              (d.episodes || []).some(
                                (e) => e.downloadLinks?.q480 || e.downloadLinks?.q720 || e.downloadLinks?.q1080
                              )
                          );
                          const seenEpNums = new Set<number>();
                          const uniqueEpNums: number[] = [];
                          streamEpisodes.forEach((e, idx) => {
                            const num =
                              typeof e.episodeNumber === 'number'
                                ? e.episodeNumber
                                : parseInt(String(e.episodeNumber || idx + 1).replace(/[^\d]/g, ''), 10) ||
                                  idx + 1;
                            if (!seenEpNums.has(num)) {
                              seenEpNums.add(num);
                              uniqueEpNums.push(num);
                            }
                          });
                          uniqueEpNums.sort((a, b) => a - b);

                          return (
                            <article
                              key={`stream-dir-${d.id}`}
                              className="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden p-3 md:p-4 flex flex-col md:flex-row gap-3 md:gap-4"
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenDrama(d, uniqueEpNums[0] ?? 1)}
                                className="relative w-full md:w-72 lg:w-80 aspect-video shrink-0 self-start rounded-xl overflow-hidden bg-black border border-white/10 cursor-pointer group"
                              >
                                <SmartImage
                                  urls={[d.thumbnailUrl, d.backdrop, d.heroBanner2, d.heroBanner, d.poster]}
                                  alt={d.title}
                                  wsrvSuffix="&w=640&output=webp&n=-1"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#e50914] text-white text-[10px] font-black shadow">
                                  {d.releaseYear || 2026}
                                </span>
                                {transparentAppLogo.startsWith('data:image/png') && (
                                  <img
                                    src={transparentAppLogo}
                                    alt="AsiaFlix Prime"
                                    referrerPolicy="no-referrer"
                                    style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
                                    className="absolute top-2.5 right-2.5 z-10 w-9 h-9 object-contain pointer-events-none select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
                                  />
                                )}
                                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[10px] font-bold text-white flex items-center gap-1">
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  <span>Watch</span>
                                </span>
                              </button>

                              <div className="flex-1 min-w-0 space-y-2.5">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                                      {d.title}
                                    </h2>
                                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-zinc-200 text-[10px] font-bold">
                                      {d.category}
                                    </span>
                                    {hasFullZip && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black">
                                        📦 Full ZIP
                                      </span>
                                    )}
                                    {hasHindiDownloads && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black">
                                        ⬇️ Hindi Download
                                      </span>
                                    )}
                                    {d.details && (
                                      <span className="text-[11px] font-semibold text-zinc-400">
                                        • {d.details}
                                      </span>
                                    )}
                                  </div>
                                  {d.synopsis && (
                                    <p className="text-xs text-zinc-400 line-clamp-2 leading-snug">
                                      {d.synopsis}
                                    </p>
                                  )}
                                </div>

                                {/* Complete Series ZIP Quality Row (when present) */}
                                {hasFullZip && d.completeZipDownloads && (
                                  <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-emerald-950/35 border border-emerald-500/25">
                                    <span className="text-[11px] font-black text-emerald-200 mr-1 flex items-center gap-1">
                                      <Download className="w-3 h-3" />
                                      <span>📦 Full Series ZIP (Hindi):</span>
                                    </span>
                                    {d.completeZipDownloads.q480 && (
                                      <a
                                        href={d.completeZipDownloads.q480}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-emerald-600 text-white text-[10px] font-black transition-colors"
                                      >
                                        480p ZIP
                                      </a>
                                    )}
                                    {d.completeZipDownloads.q720 && (
                                      <a
                                        href={d.completeZipDownloads.q720}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-emerald-600 text-white text-[10px] font-black transition-colors"
                                      >
                                        720p ZIP
                                      </a>
                                    )}
                                    {d.completeZipDownloads.q1080 && (
                                      <a
                                        href={d.completeZipDownloads.q1080}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black transition-colors"
                                      >
                                        1080p ZIP
                                      </a>
                                    )}
                                  </div>
                                )}

                                {/* Compact Scrollable Episode / Download List */}
                                <div className="flex flex-col max-h-[164px] overflow-y-auto overscroll-contain pr-1.5 space-y-1.5 custom-scrollbar">
                                  {isFilm || uniqueEpNums.length === 0 ? (
                                    <div className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenDrama(d, 1)}
                                        className="text-left text-xs font-bold text-white hover:text-[#ff1e56] flex items-center gap-2 cursor-pointer"
                                      >
                                        <Play className="w-3.5 h-3.5 fill-current text-[#ff1e56]" />
                                        <span>▶ {isFilm ? 'Full Movie' : 'Episode 01'}</span>
                                      </button>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {d.movieDownloadLinks?.q480 && (
                                          <a
                                            href={d.movieDownloadLinks.q480}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-600 border border-emerald-400/35 text-emerald-200 hover:text-white text-[10px] font-black"
                                          >
                                            ⬇️ 480p
                                          </a>
                                        )}
                                        {d.movieDownloadLinks?.q720 && (
                                          <a
                                            href={d.movieDownloadLinks.q720}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-600 border border-emerald-400/35 text-emerald-200 hover:text-white text-[10px] font-black"
                                          >
                                            ⬇️ 720p
                                          </a>
                                        )}
                                        {d.movieDownloadLinks?.q1080 && (
                                          <a
                                            href={d.movieDownloadLinks.q1080}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-2 py-0.5 rounded-md bg-emerald-500/25 hover:bg-emerald-600 border border-emerald-400/50 text-emerald-100 hover:text-white text-[10px] font-black"
                                          >
                                            ⬇️ 1080p
                                          </a>
                                        )}
                                        <span className="text-[10px] text-zinc-300">{d.defaultAudio}</span>
                                      </div>
                                    </div>
                                  ) : (
                                    uniqueEpNums.map((epNum) => {
                                      const epDl = (d.episodes || []).find(
                                        (ep) =>
                                          ep.audio === 'Hindi Dubbed' &&
                                          (typeof ep.episodeNumber === 'number'
                                            ? ep.episodeNumber
                                            : parseInt(String(ep.episodeNumber).replace(/[^\d]/g, ''), 10)) === epNum &&
                                          Boolean(ep.downloadLinks?.q480 || ep.downloadLinks?.q720 || ep.downloadLinks?.q1080)
                                      )?.downloadLinks;
                                      return (
                                        <div
                                          key={`stream-ep-${d.id}-${epNum}`}
                                          className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => handleOpenDrama(d, epNum)}
                                            className="text-left text-xs font-bold text-white hover:text-[#ff1e56] flex items-center gap-2 cursor-pointer"
                                          >
                                            <Play className="w-3.5 h-3.5 fill-current text-[#ff1e56]" />
                                            <span>▶ Episode {String(epNum).padStart(2, '0')}</span>
                                          </button>
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            {epDl?.q480 && (
                                              <a
                                                href={epDl.q480}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-600 border border-emerald-400/35 text-emerald-200 hover:text-white text-[10px] font-black"
                                              >
                                                ⬇️ 480p
                                              </a>
                                            )}
                                            {epDl?.q720 && (
                                              <a
                                                href={epDl.q720}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-600 border border-emerald-400/35 text-emerald-200 hover:text-white text-[10px] font-black"
                                              >
                                                ⬇️ 720p
                                              </a>
                                            )}
                                            {epDl?.q1080 && (
                                              <a
                                                href={epDl.q1080}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-2 py-0.5 rounded-md bg-emerald-500/25 hover:bg-emerald-600 border border-emerald-400/50 text-emerald-100 hover:text-white text-[10px] font-black"
                                              >
                                                ⬇️ 1080p
                                              </a>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => handleOpenDrama(d, epNum)}
                                              className="text-[10px] font-bold text-zinc-300 hover:text-white cursor-pointer"
                                            >
                                              1080p HD
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
              <AppHomeFeed
                dramas={dramas}
                featuredDramas={featuredDramas}
                heroBanners={heroBanners}
                spotlightDramas={spotlightDramas}
                weekendDramas={weekendDramas}
                filteredDramas={filteredDramas}
                followedNewDropDramas={followedNewDropDramas}
                followedSeriesMap={followedSeriesMap}
                continueWatchingDramas={continueWatchingDramas}
                recommendedDramas={recommendedDramas}
                comingSoonDramas={comingSoonDramas}
                trendingDramas={trendingDramas}
                hindiDubbedList={hindiDubbedList}
                fanDubbedList={fanDubbedList}
                origEngSubList={origEngSubList}
                ongoingDramas={ongoingDramas}
                kdramaList={kdramaList}
                cdramaList={cdramaList}
                animeList={animeList}
                otherSeriesList={otherSeriesList}
                asianMoviesList={asianMoviesList}
                hollyBollyList={hollyBollyList}
                completedList={completedList}
                searchQuery={searchQuery}
                selectedAudio={selectedAudio}
                selectedCategory={selectedCategory}
                selectedStatus={selectedStatus}
                onResetFilters={() => {
                  setSearchQuery('');
                  setSelectedAudio('all');
                  setSelectedCategory('all');
                  setSelectedStatus('all');
                }}
                onOpenRequest={() => setIsRequestOpen(true)}
                onSelectDrama={(drama, epNum) => handleOpenDrama(drama, epNum ?? null)}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                onOpenAdminWeekend={() => handleOpenAdminWithTab('weekend')}
                weekendAnnouncement={weekendSettings.announcement}
                weekendTiming={weekendSettings.timing}
                weekendActive={weekendSettings.isActive}
                isAdminAuthenticated={effectiveAdminUi}
                logoUrl={customLogoUrl}
                vipProfile={vipProfile}
                unreadNotifsCount={unreadCount}
                watchlistEntries={watchlist}
                onGoHome={handleGoHome}
                onOpenSearch={() => setIsInstantSearchOpen(true)}
                onOpenNotifications={() => setIsNotificationsOpen(true)}
                onOpenProfile={() => setIsProfileModalOpen(true)}
                onOpenWatchlist={() => setIsWatchlistOpen(true)}
                onOpenAppMenu={() => setIsAppDrawerOpen(true)}
                onOpenMusic={() => {
                  setInitialMusicVideo(null);
                  setIsMusicOpen(true);
                }}
                onOpenAdmin={handleAdminEntryTrigger}
                onOpenAppUpdate={handleOpenAppUpdateModal}
                hasAppUpdate={hasAppUpdate}
                onSurpriseMe={handleSurpriseMe}
                activeAppQuickChip={activeAppQuickChip}
                onSelectAppQuickChip={handleSelectAppQuickChip}
                isUserBirthdayToday={isUserBirthdayToday}
                adConfig={adConfig}
                isMusicOpen={isMusicOpen}
                isRouletteOpen={rouletteState.isOpen}
                onOpenLanguage={() => setIsLanguageModalOpen(true)}
                onOpenStreamTab={() => {
                  closeAllOverlaysAndDramas();
                  setActiveAppTab('stream');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                isNewYear2027Active={isNewYear2027Live && !(selectedDrama && !isMiniPlayer)}
                topBannerSlot={
                  <>
                    <div className="w-full overflow-x-hidden">
                      <MarqueeNotice noticeText={marqueeText} isLiveSynced={true} />
                      <AudienceNotificationBanner
                        botUsername={telegramBotSettings.botUsername}
                        onOpenNotificationsDrawer={() => setIsNotificationsOpen(true)}
                        isWebPortal={false}
                      />
                    </div>
                    {!isNewYear2027Live && ny2027CountdownVisible && !selectedDrama && (
                      <NewYear2027CountdownPill
                        countdownText={formatCountdownHms(ny2027CountdownMs)}
                        className="pt-0.5"
                      />
                    )}
                    {activeFestival && !festivalGreetingDismissed && !selectedDrama && activeFestival.id === 'new_year' && (
                      <NewYear2027CelebrationCard
                        isOwnerPreview={ny2027PreviewActive}
                        className="pt-0.5"
                        onReplayFireworks={() => {
                          setNy2027SplashKey((k) => k + 1);
                          setNy2027SplashOpen(true);
                        }}
                        onDismiss={() => {
                          dismissFestivalGreeting(activeFestival.id);
                          setFestivalGreetingDismissed(true);
                        }}
                      />
                    )}
                  </>
                }
              />
              )}

              {/* App-Exclusive: "Resume Watching" Floating Mini-Bar */}
              {latestResumeItem && !isResumeBarDismissed && (
                <div className="fixed bottom-20 sm:bottom-24 left-3 right-4 sm:left-auto sm:right-4 sm:w-[340px] z-40 rounded-2xl bg-[#12141c] border border-[#ff1e56]/50 shadow-[0_12px_35px_rgba(0,0,0,0.8)] p-2.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenDrama(latestResumeItem.drama, latestResumeItem.entry.ep);
                      setDeepLinkTime(latestResumeItem.entry.currentTime);
                      setDeepLinkTrack(latestResumeItem.entry.track);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#e50914] text-white flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">
                        {isMovieContent(latestResumeItem.drama)
                          ? `▶ Continue Full Movie • ${latestResumeItem.drama.title}`
                          : `▶ Continue Ep ${latestResumeItem.entry.ep} • ${latestResumeItem.drama.title}`}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        Tap to resume playback
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsResumeBarDismissed(true)}
                    className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Dismiss Resume Watching bar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <Footer
                onOpenSupport={() => setIsSupportOpen(true)}
                onOpenRequest={() => setIsRequestOpen(true)}
                onOpenAdmin={handleAdminEntryTrigger}
                socialLinks={socialLinks}
              />

              {/* Bottom nav rendered globally for Installed App Mode below so 1-tap switching works from any open modal */}

              {/* 3-Lines / 3-Dots Slide-Out App Drawer Menu */}
              <AppNavigationDrawer
                isOpen={isAppDrawerOpen}
                onClose={() => setIsAppDrawerOpen(false)}
                logoUrl={customLogoUrl}
                socialLinks={socialLinks}
                watchlistCount={watchlist.length}
                unreadNotifsCount={unreadCount}
                selectedCategory={selectedCategory}
                selectedAudio={selectedAudio}
                selectedStatus={selectedStatus}
                isAdminAuthenticated={effectiveAdminUi}
                onGoHome={handleGoHome}
                onOpenSearch={() => setIsInstantSearchOpen(true)}
                onOpenWatchlist={() => setIsWatchlistOpen(true)}
                onJumpToTrending={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedAudio('all');
                  setSelectedStatus('all');
                  window.setTimeout(() => {
                    document.getElementById('app-sec-trending')?.scrollIntoView({ behavior: 'smooth' });
                  }, 80);
                }}
                onJumpToSchedule={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedAudio('all');
                  setSelectedStatus('all');
                  window.setTimeout(() => {
                    document.getElementById('app-sec-schedule')?.scrollIntoView({ behavior: 'smooth' });
                  }, 80);
                }}
                onSelectCategoryFilter={(cat) => {
                  setSearchQuery('');
                  setSelectedAudio('all');
                  setSelectedStatus('all');
                  setSelectedCategory(cat);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onSelectComingSoonFilter={() => {
                  setSearchQuery('');
                  setSelectedAudio('all');
                  setSelectedCategory('all');
                  setSelectedStatus('Coming Soon');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onSelectAudioFilter={(audio) => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedStatus('all');
                  setSelectedAudio(audio);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenRequest={() => setIsRequestOpen(true)}
                onOpenArcade={() => setIsArcadeOpen(true)}
                onOpenSupport={() => setIsSupportOpen(true)}
                onOpenNotifications={() => setIsNotificationsOpen(true)}
                onOpenAdmin={handleAdminEntryTrigger}
                onOpenAppDownloadModal={() => setIsAppDownloadModalOpen(true)}
                isAppInstalled={isAppInstalled}
                onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
                onOpenMusic={() => {
                  setInitialMusicVideo(null);
                  setIsMusicOpen(true);
                }}
                onOpenAppUpdate={handleOpenAppUpdateModal}
                hasAppUpdate={hasAppUpdate}
                appVersion={installedAppVersion}
                onOpenLanguage={() => setIsLanguageModalOpen(true)}
              />
            </>
          ) : (
            <div className="asiaflix-web-portal w-full overflow-x-hidden pb-24 md:pb-8">
      {/* VIP Perks Bar - Compact Single-Row Horizontal Strip */}
      <section className="bg-black border-b border-white/[0.08] py-1.5 px-2.5 sm:px-6 lg:px-8 relative z-30">
        <div className="max-w-[1600px] mx-auto">
          <div className="flex items-center md:justify-center gap-1.5 md:gap-3 overflow-x-auto no-scrollbar">
            {/* Perk 1: 100% Free Access */}
            <div className="flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full bg-[#12141c] border border-white/15 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="text-[10.5px] md:text-xs font-extrabold text-white whitespace-nowrap">100% Free Access</span>
            </div>

            {/* Perk 2: Fast Cloud Stream */}
            <div className="flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-[#12141c] border border-white/15 shrink-0">
              <span className="text-[10px] shrink-0">⚡</span>
              <span className="text-[10.5px] md:text-xs font-extrabold text-white whitespace-nowrap">Fast Cloud Stream</span>
            </div>

            {/* Perk 3: Zero Ads / Direct Cloud Links */}
            <div className="flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-[#1a0e12] border border-red-500/35 shrink-0">
              <span className="text-[10px] shrink-0">{adConfig.enabled ? '⚡' : '🛡️'}</span>
              <span className="text-[10.5px] md:text-xs font-extrabold text-red-200 whitespace-nowrap">
                {adConfig.enabled ? 'Direct Cloud Links' : 'Zero Ads / No Token'}
              </span>
            </div>

            {/* Perk 4: Weekend Drops */}
            <div className="flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-[#1a150b] border border-amber-500/35 shrink-0">
              <span className="text-[10px] shrink-0">🌸</span>
              <span className="text-[10.5px] md:text-xs font-extrabold text-amber-300 whitespace-nowrap">Weekend Drops 7 PM</span>
            </div>
          </div>
        </div>
      </section>

      {/* Cinematic Hero Banner Carousel */}
      <HeroBanner
        featuredDramas={featuredDramas}
        banners={heroBanners}
        onSelectDrama={handleOpenDrama}
        onToggleWatchlist={handleToggleWatchlist}
        isWatchlisted={isDramaWatchlisted}
        onOpenAdminBanners={() => handleOpenAdminWithTab('banners')}
        isAdminAuthenticated={effectiveAdminUi}
        isWebPortal={true}
      />

      {/* Top Trending Spotlight Strip */}
      <SpotlightBar
        spotlightDramas={spotlightDramas}
        onSelectDrama={handleOpenDrama}
        onOpenAdminSpotlight={() => handleOpenAdminWithTab('trending')}
        isAdminAuthenticated={effectiveAdminUi}
        isPhoneDevice={isPhoneDevice}
        isWebPortal={true}
      />

      {/* Live Issue & Issue Fixed Notice Board (Directly Powered by Sheet Column T & U) */}
      <LiveIssueBoard
        dramas={dramas}
        onSelectDrama={handleOpenDrama}
        onOpenSupport={() => setIsSupportOpen(true)}
        isPhoneDevice={isPhoneDevice}
        isWebPortal={true}
      />

      {/* Weekend Mega Lineup Special Section */}
      <WeekendMegaLineupSection
        weekendDramas={weekendDramas}
        onSelectDrama={handleOpenDrama}
        onToggleWatchlist={handleToggleWatchlist}
        isWatchlisted={isDramaWatchlisted}
        onOpenAdminWeekend={() => handleOpenAdminWithTab('weekend')}
        announcementText={weekendSettings.announcement}
        timingText={weekendSettings.timing}
        isActive={weekendSettings.isActive}
        isAdminAuthenticated={effectiveAdminUi}
        isPhoneDevice={isPhoneDevice}
        isWebPortal={true}
      />

      {/* AD SLOT 1: HOME 728x90 LEADERBOARD BANNER (Right below WeekendMegaLineupSection) */}
      <AdBannerSlot slot="home" adConfig={adConfig} isPhoneDevice={isPhoneDevice} />

      {/* Catalog Search & Multi-Track Audio Filter Bar */}
      <FilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedAudio={selectedAudio}
        onSelectAudio={setSelectedAudio}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        selectedStatus={selectedStatus}
        onSelectStatus={setSelectedStatus}
        selectedMood={selectedMood}
        onSelectMood={setSelectedMood}
        onSurpriseMe={handleSurpriseMe}
        totalFilteredCount={filteredDramas.length}
        isPhoneDevice={isPhoneDevice}
        isWebPortal={true}
      />

      {/* MAIN CATALOG CONTENT */}
      <main className="flex-1 pb-8 md:pb-12 w-full">
        {/* If search query or specific filter is active: show isolated instant search results */}
        {searchQuery.trim() !== '' || selectedAudio !== 'all' || selectedCategory !== 'all' || selectedYear !== 'all' || selectedStatus !== 'all' || selectedMood !== 'all' ? (
          <section className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 mb-12 w-full">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className={`font-black text-white flex items-center gap-2 ${isPhoneDevice ? 'text-2xl' : 'text-xl'}`}>
                  <span>Filtered Releases</span>
                  <span className={`font-bold text-zinc-400 bg-white/10 px-2.5 py-0.5 rounded-full ${isPhoneDevice ? 'text-sm' : 'text-xs'}`}>
                    {filteredDramas.length} Results
                  </span>
                </h2>
                <p className={`text-zinc-400 mt-1 ${isPhoneDevice ? 'text-sm' : 'text-xs'}`}>
                  Matching: {searchQuery ? `"${searchQuery}" · ` : ''}
                  {selectedAudio !== 'all' ? `${selectedAudio} · ` : ''}
                  {selectedMood !== 'all' ? `${selectedMood.toUpperCase()} · ` : ''}
                  {selectedCategory !== 'all' ? `${selectedCategory} · ` : ''}
                  {selectedYear !== 'all' ? `Year ${selectedYear} · ` : ''}
                  {selectedStatus !== 'all' ? `${selectedStatus}` : ''}
                </p>
              </div>

              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedAudio('all');
                  setSelectedCategory('all');
                  setSelectedYear('all');
                  setSelectedStatus('all');
                  setSelectedMood('all');
                }}
                className={`font-bold text-red-400 hover:text-red-300 underline cursor-pointer ${isPhoneDevice ? 'text-sm' : 'text-xs'}`}
              >
                Reset All Filters
              </button>
            </div>

            {filteredDramas.length === 0 ? (
              <div className="py-20 text-center bg-white/[0.02] border border-white/5 rounded-2xl p-8">
                <p className="text-base font-bold text-zinc-300">No drama or movie found matching your criteria.</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Try searching for another title, or click "Request Drama" to ask the admin to upload it to the VIP channel!
                </p>
                <button
                  onClick={() => setIsRequestOpen(true)}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#e50914] text-white text-xs font-black shadow-lg"
                >
                  🎬 Request This Drama Now
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4">
                {filteredDramas.map((drama, idx) => (
                  <DramaCard
                    key={drama.id}
                    drama={drama}
                    onSelect={handleOpenDrama}
                    onToggleWatchlist={handleToggleWatchlist}
                    isWatchlisted={isDramaWatchlisted(drama.id)}
                    rank={idx + 1}
                    isTopOne={idx === 0}
                    activeAudioContext={selectedAudio}
                    rowAudioContext={
                      selectedAudio === 'Hindi Dubbed'
                        ? 'hindi'
                        : selectedAudio === 'Fan Dubbed' || selectedAudio === 'Hindi Fan Dubbed'
                        ? 'fandub'
                        : selectedAudio === 'Original / Eng Sub'
                        ? 'orig'
                        : undefined
                    }
                    isComingSoonContext={selectedStatus === 'Coming Soon'}
                    isPhoneDevice={isPhoneDevice}
                    isGrid={true}
                    isWebPortal={true}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* STANDARD CURATED OTT ROWS */
          <div className="space-y-3 md:space-y-6">
            {/* 0. Followed Series New Episode Drops */}
            {followedNewDropDramas.length > 0 && (
              <section id="sec-followed-drops" className="max-w-[1600px] mx-auto w-full px-3 sm:px-6 lg:px-8 mb-6 md:mb-8">
                <div className="flex items-center justify-between gap-3 mb-3 sm:mb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-1 h-6 rounded-full bg-gradient-to-b from-[#e50914] to-[#ff2b54] shadow-[0_0_12px_#e50914] shrink-0" />
                    <div className="min-w-0">
                      <h2 className="font-black text-white tracking-tight text-base sm:text-xl flex items-center gap-2">
                        <span>🔔 New Episodes Dropped for You</span>
                        <span className="text-[11px] font-extrabold text-white bg-[#e50914] px-2 py-0.5 rounded-full">
                          {followedNewDropDramas.length}
                        </span>
                      </h2>
                      <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5 truncate">
                        Fresh episodes arrived in series you follow
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar">
                  {followedNewDropDramas.map((d) => {
                    const fEntry = followedSeriesMap[d.id];
                    const newDelta = Math.max(1, (d.episodes?.length || 0) - (fEntry?.lastSeenEpCount || 0));
                    return (
                      <button
                        key={`followed-drop-${d.id}`}
                        type="button"
                        onClick={() => handleOpenDrama(d)}
                        className="group w-[160px] sm:w-[190px] shrink-0 text-left rounded-2xl bg-[#11121a] border border-white/10 hover:border-[#ff1e56]/70 overflow-hidden shadow-lg transition-all cursor-pointer flex flex-col"
                      >
                        <div className="relative w-full aspect-[2/3] bg-zinc-900 overflow-hidden">
                          <SmartImage
                            urls={[d.poster, d.thumbnailUrl, d.heroBanner, d.backdrop]}
                            alt={d.title}
                            wsrvSuffix="&w=420&h=630&fit=cover&output=webp&n=-1"
                            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[10px] font-black tracking-wide shadow-[0_0_12px_rgba(229,9,20,0.6)]">
                            +{newDelta} NEW EP
                          </span>
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                          <p className="text-xs sm:text-sm font-black text-white line-clamp-2 leading-snug">
                            {d.title}
                          </p>
                          <p className="text-[10px] text-emerald-300 font-bold">
                            {d.episodes?.length || 0} Episodes Now Live
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 1. Continue Watching (if user has active progress) */}
            {continueWatchingDramas.length > 0 && (
              <DramaRow
                id="sec-continue-watching"
                title="Continue Watching"
                subtitle="Pick up where you left off"
                icon="▶️"
                dramas={continueWatchingDramas}
                onSelectDrama={handleOpenDrama}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                isPhoneDevice={isPhoneDevice}
                isWebPortal={true}
              />
            )}

            {/* 2. Personalized Recommended for You */}
            <DramaRow
              id="sec-recommended"
              title="Recommended for You"
              subtitle="Personalized VIP picks tailored to your taste"
              icon="🎯"
              dramas={recommendedDramas}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* 3. Coming Soon & Premieres */}
            <DramaRow
              id="sec-coming-soon"
              title="Coming Soon & Upcoming Premieres"
              subtitle="Upcoming Asian blockbuster premieres for 2026"
              icon="🌸🔥"
              dramas={comingSoonDramas}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isComingSoonContext={true}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* 3. Trending Now (Curated VIP Picks) */}
            <DramaRow
              id="sec-trending"
              title="Trending Now (Top VIP Binge Picks)"
              subtitle="Curated popular series with high bit-rate audio"
              icon="🐰🔥"
              dramas={trendingDramas}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* 4. Hindi Dubbed Collection (Clean VIP Audio) */}
            {hindiDubbedList.length > 0 && (
              <DramaRow
                id="sec-hindi-dubbed"
                title="Hindi Dubbed Collection (VIP Audio)"
                subtitle="Clean studio dubbing in crystal clear 1080p FHD"
                icon="🔊✨"
                dramas={hindiDubbedList}
                onSelectDrama={handleOpenDrama}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                activeAudioContext="Hindi Dubbed"
                rowAudioContext="hindi"
                isPhoneDevice={isPhoneDevice}
                isWebPortal={true}
              />
            )}

            {/* 5. Hindi Fan Dubbed & Special Dubs */}
            {fanDubbedList.length > 0 && (
              <DramaRow
                id="sec-fan-dubbed"
                title="Hindi Fan Dubbed Collection"
                subtitle="Community voice projects and fast releases in Hindi audio"
                icon="🎙️🌸"
                dramas={fanDubbedList}
                onSelectDrama={handleOpenDrama}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                activeAudioContext="Hindi Fan Dubbed"
                rowAudioContext="fandub"
                isPhoneDevice={isPhoneDevice}
                isWebPortal={true}
              />
            )}

            {/* Original Audio / Eng Sub Collection */}
            {origEngSubList.length > 0 && (
              <DramaRow
                id="sec-orig-sub"
                title="Original Audio / Eng Sub Collection"
                subtitle="Authentic native audio with high quality English subtitles in 1080p FHD"
                icon="💬🌐"
                dramas={origEngSubList}
                onSelectDrama={handleOpenDrama}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                activeAudioContext="Original / Eng Sub"
                rowAudioContext="orig"
                isPhoneDevice={isPhoneDevice}
                isWebPortal={true}
              />
            )}

            {/* 6. Ongoing Drops & Latest */}
            <DramaRow
              id="sec-ongoing"
              title="Ongoing Drops & Latest Releases"
              subtitle="Fresh episodes uploaded every Saturday & Sunday 7:00 PM"
              icon="✨🆕"
              dramas={ongoingDramas}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* AD SLOT MID 1: WEBSITE-ONLY RESPONSIVE LEADERBOARD BANNER */}
            <AdBannerSlot slot="mid_1" adConfig={adConfig} isPhoneDevice={isPhoneDevice} />

            {/* 7. K-Dramas (Korean) */}
            <DramaRow
              id="sec-kdrama"
              title="K-Dramas (Korean)"
              subtitle="Heartwarming romances, thrilling revenge, and comedy in clean Hindi audio"
              icon="🇰🇷🌸"
              dramas={kdramaList}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* 7. C-Dramas (Chinese) */}
            <DramaRow
              id="sec-cdrama"
              title="C-Dramas (Chinese)"
              subtitle="Top sweet romance, wuxia, and modern acoustic series"
              icon="🇨🇳✨"
              dramas={cdramaList}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* AsiaFlix Anime (Hindi Dubbed, Fan Dubbed & Sub) */}
            {animeList.length > 0 && (
              <div className="relative overflow-hidden mx-2 sm:mx-6 max-w-[1600px] xl:mx-auto rounded-3xl border border-fuchsia-500/30 bg-gradient-to-br from-[#0e071a] via-[#130a24] to-[#081221] shadow-[0_0_48px_rgba(168,85,247,0.2)] pt-4 pb-1">
                <AnimeCyberSakuraBackdrop />
                <div className="relative z-10 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 pb-1">
                  <AsiaFlixAnimeLogo size="lg" />
                  <span className="px-2.5 py-1 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-100 text-[10.5px] font-black uppercase tracking-wider">
                    Hindi Dub · Fan Dub · Sub
                  </span>
                </div>
                <div className="relative z-10">
                  <DramaRow
                    id="sec-anime-universe"
                    title="AsiaFlix Anime"
                    subtitle="Epic shonen, isekai, fantasy, romance & anime movies in 1080p"
                    icon="⚡"
                    dramas={animeList}
                    onSelectDrama={handleOpenDrama}
                    onToggleWatchlist={handleToggleWatchlist}
                    isWatchlisted={isDramaWatchlisted}
                    isPhoneDevice={isPhoneDevice}
                    isWebPortal={true}
                  />
                </div>
              </div>
            )}

            {/* 🌐 Other Series (J-Drama, T-Drama & More) */}
            {otherSeriesList.length > 0 && (
              <DramaRow
                id="sec-other-series"
                title="🌐 Other Series (J-Drama, T-Drama & More)"
                subtitle="Captivating Japanese, Taiwanese, Thai, and regional Asian dramas"
                icon="🌐✨"
                dramas={otherSeriesList}
                onSelectDrama={handleOpenDrama}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={isDramaWatchlisted}
                isPhoneDevice={isPhoneDevice}
                isWebPortal={true}
              />
            )}

            {/* 8. Asian Blockbuster Movies */}
            <DramaRow
              id="sec-asian-movies"
              title="Asian Movies & Blockbusters in Hindi Dubbed 1080p"
              subtitle="Complete full-length cinematic experiences"
              icon="🎬🍿"
              dramas={asianMoviesList.length > 0 ? asianMoviesList : dramas.filter((d) => !isHollyBollyTitle(d) && d.totalEpisodes === 1)}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* 9. Hollywood & Bollywood in Hindi Dubbed */}
            <DramaRow
              id="sec-holly-bolly"
              title="Hollywood & Bollywood in Hindi Dubbed"
              subtitle="Epic action and supernatural adventures"
              icon="🍿🎬"
              dramas={hollyBollyList}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />

            {/* AD SLOT MID 2: WEBSITE-ONLY RESPONSIVE LEADERBOARD BANNER */}
            <AdBannerSlot slot="mid_2" adConfig={adConfig} isPhoneDevice={isPhoneDevice} />

            {/* 10. Completed Full Series (Binge Ready) */}
            <DramaRow
              id="sec-completed"
              title="Completed Full Series (Binge Ready)"
              subtitle="All episodes available for non-stop weekend marathon"
              icon="🟢✨"
              dramas={completedList}
              onSelectDrama={handleOpenDrama}
              onToggleWatchlist={handleToggleWatchlist}
              isWatchlisted={isDramaWatchlisted}
              isPhoneDevice={isPhoneDevice}
              isWebPortal={true}
            />
          </div>
        )}

        {/* AD SLOT 3: PRE-FOOTER NATIVE BANNER (Right above PolicySafetySection) */}
        <AdBannerSlot slot="footer" adConfig={adConfig} isPhoneDevice={isPhoneDevice} />

        {/* Channel Policy & Safety Section */}
        <PolicySafetySection adsEnabled={adConfig.enabled} isWebPortal={true} />
      </main>

      {/* Footer */}
      <Footer
        onOpenSupport={() => setIsSupportOpen(true)}
        onOpenRequest={() => setIsRequestOpen(true)}
        onOpenAdmin={handleAdminEntryTrigger}
        socialLinks={socialLinks}
      />

      {/* ALWAYS-VISIBLE FLOATING QUICK ACTION DOCK (WEBSITE MODE: Home, Guide, Search ONLY) */}
      {!(showAppSplash && !isInstallPage) && (
        <MobileBottomNav
          isInstalledApp={false}
          isUserBirthdayToday={isUserBirthdayToday}
          onGoHome={handleGoHome}
          onFocusSearch={() => setIsInstantSearchOpen(true)}
          onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
        />
      )}
            </div>
          )}
        </>
      )}

      {/* --- MODALS & DRAWERS --- */}

      {/* 2. Watchlist Drawer */}
      <WatchlistDrawer
        isOpen={isWatchlistOpen}
        onClose={() => setIsWatchlistOpen(false)}
        watchlist={watchlist}
        allDramas={dramas}
        onSelectDrama={handleOpenDrama}
        onRemoveFromWatchlist={handleRemoveFromWatchlist}
        onUpdateStatus={handleUpdateWatchlistStatus}
        supabaseUser={supabaseUser}
        onUserChange={handleUserChange}
        watchedEpisodesMap={watchedEpisodesMap}
        readNotifIds={readNotifIds}
      />

      {/* 3. Notifications Drawer */}
      <NotificationDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        onMarkAllAsRead={handleMarkAllNotifsAsRead}
        onClearAll={handleClearAllNotifications}
        onDeleteNotification={handleDeleteNotification}
        onSelectNotification={handleSelectNotification}
        botUsername={telegramBotSettings.botUsername}
      />

      {/* 4. Request Drama Modal */}
      <RequestDramaModal
        isOpen={isRequestOpen}
        onClose={() => setIsRequestOpen(false)}
        telegramBotSettings={telegramBotSettings}
      />

      {/* 5. Support Desk Modal */}
      <SupportDeskModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        tickets={tickets}
        telegramBotSettings={telegramBotSettings}
        isOwnerAdmin={Boolean(isAdminAuthenticated && adminRole === 'owner' && !demoSession)}
      />

      {/* 6. Arcade Hub Modal */}
      {isArcadeOpen && (
        <Suspense fallback={null}>
          <LazyArcadeHubModal
            isOpen={isArcadeOpen}
            onClose={() => setIsArcadeOpen(false)}
            dramas={dramas}
            onSelectDrama={handleOpenDrama}
            adConfig={adConfig}
            isPhoneDevice={isPhoneDevice}
          />
        </Suspense>
      )}

      {/* 7. Admin / Partner Studio Modal */}
      {isAdminOpen && (
        <Suspense fallback={null}>
          <LazyAdminStudioModal
            isOpen={isAdminOpen}
          onClose={() => setIsAdminOpen(false)}
          onForceSync={syncCatalogAndNotifs}
          onAddDrama={handleAddDrama}
          onAddNotification={handleAddNotification}
          onUpdateMarquee={setMarqueeText}
          currentMarquee={marqueeText}
          dramas={dramas}
          onUpdateDramasCuration={handleUpdateDramasCuration}
          weekendSettings={weekendSettings}
          onUpdateWeekendSettings={setWeekendSettings}
          heroBanners={heroBanners}
          onUpdateHeroBanners={setHeroBanners}
          initialTab={adminInitialTab}
          isAuthenticatedParent={isAdminAuthenticated}
          adminRole={adminRole}
          coAdminProfile={activeCoAdmin}
          onAuthSuccess={handleAdminAuthSuccess}
          onAuthLogout={handleAdminAuthLogout}
          googleSheetUrl={googleSheetUrl}
          onUpdateGoogleSheetUrl={handleUpdateGoogleSheetUrl}
          telegramBotSettings={telegramBotSettings}
          onUpdateTelegramBotSettings={setTelegramBotSettings}
          adConfig={adConfig}
          onUpdateAdConfig={handleUpdateAdConfig}
          customApkUrl={customApkUrl}
          onUpdateCustomApkUrl={handleUpdateCustomApkUrl}
          customLogoUrl={customLogoUrl}
          onOpenPhonePreview={() => {
            setIsAdminOpen(false);
            setAdminPhonePreview(true);
          }}
          />
        </Suspense>
      )}

      {/* 8. Instant Search Popup Modal */}

      {/* 9. INSTANT SEARCH POPUP MODAL (ALWAYS ACCESSIBLE ACROSS ALL DEVICES) */}
      {isInstantSearchOpen && typeof document !== 'undefined' && createPortal(
        <div 
          onClick={() => setIsInstantSearchOpen(false)}
          onWheel={(e) => e.stopPropagation()}
          className="afp-app-modal-frame fixed inset-0 z-[99999] flex items-start justify-center p-4 sm:p-6 pt-14 sm:pt-20 bg-black/88 backdrop-blur-xl overscroll-contain animate-fade-in"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#090b13]/95 backdrop-blur-2xl rounded-2xl border border-white/[0.12] shadow-[0_30px_80px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-full sm:max-h-[85vh] animate-slide-down"
          >
            {/* Search Input Bar */}
            <div className="p-4 border-b border-white/[0.09] flex items-center gap-3 bg-[#0c0f1a]/90">
              <Search className="w-5 h-5 text-[#ff1e56] shrink-0" />
              <input
                type="text"
                autoFocus
                value={instantSearchQuery}
                onChange={(e) => setInstantSearchQuery(e.target.value)}
                placeholder="Search Asian dramas, movies, actors, year, or genres..."
                className="w-full bg-transparent text-white text-sm sm:text-base font-semibold outline-none placeholder-zinc-500"
              />
              {typeof window !== 'undefined' &&
                ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) && (
                  <button
                    type="button"
                    onClick={() => {
                      const SpeechRec =
                        (
                          window as unknown as {
                            SpeechRecognition?: new () => {
                              lang: string;
                              interimResults: boolean;
                              maxAlternatives: number;
                              onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                              onerror: (() => void) | null;
                              onend: (() => void) | null;
                              start: () => void;
                            };
                            webkitSpeechRecognition?: new () => {
                              lang: string;
                              interimResults: boolean;
                              maxAlternatives: number;
                              onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                              onerror: (() => void) | null;
                              onend: (() => void) | null;
                              start: () => void;
                            };
                          }
                        ).SpeechRecognition ||
                        (
                          window as unknown as {
                            webkitSpeechRecognition?: new () => {
                              lang: string;
                              interimResults: boolean;
                              maxAlternatives: number;
                              onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                              onerror: (() => void) | null;
                              onend: (() => void) | null;
                              start: () => void;
                            };
                          }
                        ).webkitSpeechRecognition;
                      if (!SpeechRec || isInstantVoiceListening) return;
                      try {
                        const rec = new SpeechRec();
                        rec.lang = 'en-IN';
                        rec.interimResults = false;
                        rec.maxAlternatives = 1;
                        setIsInstantVoiceListening(true);
                        rec.onresult = (ev) => {
                          const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
                          if (spoken) setInstantSearchQuery(spoken);
                        };
                        rec.onerror = () => setIsInstantVoiceListening(false);
                        rec.onend = () => setIsInstantVoiceListening(false);
                        rec.start();
                      } catch {
                        setIsInstantVoiceListening(false);
                      }
                    }}
                    className={`p-1.5 rounded-full transition-all cursor-pointer shrink-0 ${
                      isInstantVoiceListening
                        ? 'bg-[#e50914] text-white animate-pulse shadow-[0_0_12px_rgba(229,9,20,0.65)]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                    title="Voice Search"
                    aria-label="Voice Search"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
              {instantSearchQuery && (
                <button
                  onClick={() => setInstantSearchQuery('')}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => setIsInstantSearchOpen(false)}
                className="px-2.5 py-1 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 text-xs font-bold shrink-0 ml-1 border border-white/[0.11] cursor-pointer"
              >
                Esc
              </button>
            </div>

            {/* Quick Audio, Category & Year Filter Bar */}
            <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#06080f]/80 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
              <span className="text-zinc-500 font-bold shrink-0 text-[10px] uppercase tracking-[0.14em] mr-0.5">Filter:</span>
              <select
                value={instantYear}
                onChange={(e) => setInstantYear(e.target.value)}
                aria-label="Filter instant search by release year"
                className={`px-2.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer outline-none border transition-all ${
                  instantYear !== 'all'
                    ? 'bg-[#e50914] text-white border-red-400/50 shadow-[0_0_12px_rgba(229,9,20,0.4)]'
                    : 'bg-[#0f121e] text-zinc-200 border-white/[0.11] hover:border-white/25'
                }`}
              >
                <option value="all" className="bg-[#0b0d16] text-white">All Years ▾</option>
                {Array.from({ length: new Date().getFullYear() - 1995 + 1 }).map((_, idx) => {
                  const yr = String(new Date().getFullYear() - idx);
                  return (
                    <option key={`is-yr-${yr}`} value={yr} className="bg-[#0b0d16] text-white">
                      {yr}
                    </option>
                  );
                })}
              </select>
              {([
                { id: 'All', label: 'All', icon: '✨' },
                { id: 'Hindi Dubbed', label: 'Hindi Dubbed', icon: '🇮🇳' },
                { id: 'Hindi Fan Dubbed', label: 'Hindi Fan Dubbed', icon: '🎙️' },
                { id: 'Original / Eng Sub', label: 'Original / Eng Sub', icon: '💬' },
                { id: 'K-Drama', label: 'K-Drama', icon: '🇰🇷' },
                { id: 'C-Drama', label: 'C-Drama', icon: '🇨🇳' },
                { id: 'Anime', label: 'AsiaFlix Anime', icon: '⚡' },
                { id: 'Other Series', label: 'Other Series', icon: '🌐' },
                { id: 'Asian Movies', label: 'Asian Movies', icon: '🎬' },
              ] as const).map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setInstantFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 border ${
                    instantFilter === pill.id
                      ? 'bg-[#e50914] text-white shadow-[0_0_12px_rgba(229,9,20,0.45)] border-red-400/50'
                      : 'bg-[#0f121e] hover:bg-white/10 text-zinc-300 border-white/[0.1]'
                  }`}
                >
                  {pill.icon && <span>{pill.icon}</span>}
                  <span>{pill.label}</span>
                </button>
              ))}
            </div>

            {/* Instant Filter Results Header & Full Ranked Results */}
            {(() => {
              const trimmedInstantQ = deferredInstantSearchQuery.trim();
              const matchesInstantPill = (d: DramaItem) => {
                if (instantFilter === 'All') return true;
                if (instantFilter === 'Hindi Dubbed') {
                  return Boolean(d.telegramHindi) || d.availableAudios.some((a) => a.toLowerCase().includes('hindi') && !a.toLowerCase().includes('fan')) || d.defaultAudio === 'Hindi Dubbed';
                }
                if (instantFilter === 'Hindi Fan Dubbed') {
                  return Boolean(d.telegramFanDub) || d.availableAudios.some((a) => a.toLowerCase().includes('fan')) || d.defaultAudio.toLowerCase().includes('fan');
                }
                if (instantFilter === 'Original / Eng Sub') {
                  return Boolean(d.telegramOrig) || d.availableAudios.some((a) => a.toLowerCase().includes('original') || a.toLowerCase().includes('eng')) || d.defaultAudio.toLowerCase().includes('original');
                }
                if (instantFilter === 'K-Drama') return d.category === 'K-Drama';
                if (instantFilter === 'C-Drama') return d.category === 'C-Drama';
                if (instantFilter === 'Anime') return d.category === 'Anime';
                if (instantFilter === 'Other Series') {
                  const isMovie = d.isMovie || d.category === 'Asian Movies' || d.category.toLowerCase().includes('movie');
                  return !isMovie && !isHollyBollyTitle(d) && d.category !== 'K-Drama' && d.category !== 'C-Drama' && d.category !== 'Anime' && d.category !== 'Asian Movies' && d.category !== 'Hollywood / Bollywood';
                }
                if (instantFilter === 'Asian Movies') return isAsianMovieTitle(d);
                return true;
              };

              const scoreMap = new Map<string, number>();
              const textMatches = dramas.filter((d) => {
                if (!trimmedInstantQ) return true;
                const sc = scoreDramaSearch(d, trimmedInstantQ);
                if (sc <= 0) return false;
                scoreMap.set(d.id, sc);
                return true;
              });

              const strictMatches = textMatches.filter((d) => {
                if (instantYear !== 'all' && !getDramaAllYears(d).has(instantYear)) return false;
                return matchesInstantPill(d);
              });

              const usedAllCategoryFallback =
                strictMatches.length === 0 &&
                Boolean(trimmedInstantQ) &&
                (instantFilter !== 'All' || instantYear !== 'all') &&
                textMatches.length > 0;

              const finalResults = (usedAllCategoryFallback ? textMatches : strictMatches).slice();
              if (trimmedInstantQ) {
                finalResults.sort((a, b) => (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0));
              }

              return (
                <>
                  <div className="px-4 py-2 bg-[#0a0d17] border-b border-white/[0.06] flex items-center justify-between gap-2 text-xs text-zinc-400">
                    <span>
                      {usedAllCategoryFallback ? (
                        <>
                          Showing <strong className="text-white font-bold">{finalResults.length}</strong> matches across <strong className="text-amber-300">All Categories</strong>
                        </>
                      ) : (
                        <>
                          Found <strong className="text-white font-bold">{finalResults.length}</strong> matching titles
                          {instantYear !== 'all' ? ` · ${instantYear}` : ''}
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      {(instantFilter !== 'All' || instantYear !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setInstantFilter('All');
                            setInstantYear('all');
                          }}
                          className="text-zinc-300 hover:text-white font-semibold cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (trimmedInstantQ) {
                            void logUserInAppActivity({
                              userId: vipProfile?.id,
                              activityType: 'search',
                              title: trimmedInstantQ,
                              details: `Filtered results: ${finalResults.length}`,
                            });
                          }
                          setSearchQuery(instantSearchQuery);
                          if (!usedAllCategoryFallback) {
                            if (instantFilter === 'Hindi Dubbed' || instantFilter === 'Hindi Fan Dubbed' || instantFilter === 'Original / Eng Sub') {
                              setSelectedAudio(instantFilter);
                            } else if (instantFilter === 'K-Drama' || instantFilter === 'C-Drama' || instantFilter === 'Other Series' || instantFilter === 'Asian Movies') {
                              setSelectedCategory(instantFilter);
                            } else {
                              setSelectedAudio('all');
                              setSelectedCategory('all');
                            }
                            setSelectedYear(instantYear);
                          } else {
                            setSelectedAudio('all');
                            setSelectedCategory('all');
                            setSelectedYear('all');
                          }
                          setIsInstantSearchOpen(false);
                          window.scrollTo({ top: 480, behavior: 'smooth' });
                        }}
                        className="text-[#ff3b6b] hover:text-white font-bold hover:underline cursor-pointer"
                      >
                        View on Home Grid →
                      </button>
                    </div>
                  </div>

                  {/* Instant Results List */}
                  <div
                    onWheel={(e) => e.stopPropagation()}
                    className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-2"
                  >
                    {finalResults.length === 0 ? (
                      <div className="py-12 text-center text-zinc-400">
                        <p className="text-sm font-bold text-zinc-200">
                          {trimmedInstantQ
                            ? `No drama found for "${trimmedInstantQ}"`
                            : `No titles found for "${instantFilter}"${instantYear !== 'all' ? ` in ${instantYear}` : ''}`}
                        </p>
                        <p className="text-xs text-zinc-500 mt-1">Try another title, actor name, year, or request it to be uploaded.</p>
                        <button
                          onClick={() => {
                            setIsInstantSearchOpen(false);
                            setIsRequestOpen(true);
                          }}
                          className="mt-3 px-4 py-1.5 rounded-full bg-[#e50914] hover:bg-[#ff1e56] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                        >
                          Request This Title
                        </button>
                      </div>
                    ) : (
                      finalResults.slice(0, instantVisibleLimit).map((d) => (
                        <div
                          key={`search-res-${d.id}`}
                          onClick={() => {
                            if (trimmedInstantQ) {
                              void logUserInAppActivity({
                                userId: vipProfile?.id,
                                activityType: 'search',
                                title: trimmedInstantQ,
                                details: `Selected: ${d.title}`,
                              });
                            }
                            handleOpenDrama(d);
                            setIsInstantSearchOpen(false);
                          }}
                          className="p-2.5 rounded-xl bg-[#0e111b]/90 hover:bg-[#141826] border border-white/[0.07] hover:border-[#ff1e56]/45 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={d.poster}
                              alt={d.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-10 h-14 rounded-lg object-cover shrink-0 bg-zinc-900 border border-white/10"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700";
                              }}
                            />
                            <div className="min-w-0">
                              <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-[#ff3b6b] transition-colors truncate">
                                {d.title}
                              </h4>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-zinc-400 flex-wrap">
                                <span className="text-zinc-200 font-bold">{d.category}</span>
                                <span>•</span>
                                <span className="text-amber-300 font-bold flex items-center gap-0.5">
                                  <Star className="w-2.5 h-2.5 fill-amber-400" />
                                  {d.rating}
                                </span>
                                <span>•</span>
                                <span className="text-zinc-300 font-semibold">{d.releaseYear}</span>
                                {d.details && (
                                  <>
                                    <span>•</span>
                                    <span className="text-sky-400 font-bold">{d.details}</span>
                                  </>
                                )}
                              </div>
                              {d.subCategory && (
                                <p className="text-[10px] text-zinc-500 truncate mt-0.5">{d.subCategory}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] bg-white/[0.06] border border-white/[0.1] text-zinc-200 px-2 py-0.5 rounded-full font-semibold">
                              {d.defaultAudio === 'Fan Dubbed' ? 'Hindi Fan Dubbed' : d.defaultAudio}
                            </span>
                            <button
                              className="p-2 rounded-full bg-white/[0.08] group-hover:bg-[#e50914] text-white transition-colors"
                              title="View Episodes & Telegram Links"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                    {finalResults.length > instantVisibleLimit && (
                      <div className="pt-2 pb-1 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setInstantVisibleLimit(finalResults.length)}
                          className="px-4 py-2 rounded-full bg-[#0e111d] hover:bg-[#e50914] border border-white/[0.14] hover:border-[#ff1e56] text-xs font-bold text-zinc-100 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-all cursor-pointer"
                        >
                          Show All {finalResults.length} Results (+{finalResults.length - instantVisibleLimit} more)
                        </button>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>,
        document.body
      )}

      {/* 10. PHONE-STYLE FLOATING LIVE PUSH NOTIFICATION TOAST POPUP */}
      {!isInstallPage && (
        <LiveToastNotification
          notification={activeToastNotif}
          drama={
            activeToastNotif
              ? dramas.find((d) => 
                  (activeToastNotif.dramaId && d.id === activeToastNotif.dramaId) ||
                  d.title.toLowerCase() === activeToastNotif.title.toLowerCase() ||
                  activeToastNotif.title.toLowerCase().includes(d.title.toLowerCase())
                ) || null
              : null
          }
          onOpenDrama={handleOpenDrama}
          onDismiss={handleDismissToast}
        />
      )}

      {/* 11. FLOATING & CENTER VIP POP-UP AD SYSTEM */}
      {!isInstallPage && !(showAppSplash && !isInstallPage) && (
        <FloatingPopupAd
          adConfig={adConfig}
          isDramaModalOpen={Boolean(selectedDrama)}
          isPlayerOpen={Boolean(selectedDrama)}
          isAdminOpen={isAdminOpen}
          isPhoneDevice={isPhoneDevice}
        />
      )}

      {/* 12. DRAMA ROULETTE SLOT-MACHINE MODAL */}
      {rouletteState.isOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 backdrop-blur-md p-6">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#161824] to-[#0a0b10] border-2 border-amber-400/60 shadow-[0_0_50px_rgba(245,158,11,0.4)] p-6 text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e50914]/20 border border-[#e50914]/50 text-xs font-black text-red-300 uppercase tracking-wider">
              <span>🎲</span>
              <span>AsiaFlix Drama Roulette</span>
            </div>
            <div className="py-5 px-4 rounded-2xl bg-black/70 border border-white/15">
              <p className="text-xl sm:text-2xl font-black text-white tracking-tight truncate animate-pulse">
                {rouletteState.displayTitle}
              </p>
            </div>
            <p className="text-xs font-bold text-amber-300">
              {rouletteState.chosenTitle ? '✨ Locked In! Launching HD Player...' : 'Spinning top-rated VIP series...'}
            </p>
          </div>
        </div>,
        document.body
      )}

      {/* 13. PWA INSTALL IN-APP GUIDE & GAMIFICATION UNLOCK TOAST */}
      {(installGuideToast || gamificationUnlockToast) && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[90] px-5 py-3 rounded-2xl bg-emerald-950/95 border border-emerald-400/60 text-emerald-100 text-xs sm:text-sm font-black shadow-[0_0_30px_rgba(16,185,129,0.45)] backdrop-blur-xl animate-fade-in">
          {gamificationUnlockToast || installGuideToast}
        </div>
      )}

      {/* 14. OFFICIAL ASIAFLIX PRIME 14.8 MB LIVE APP DOWNLOAD PROGRESS INSTALLER MODAL (/install) */}
      {appInstallEnabled && isAppDownloadModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsAppDownloadModalOpen(false)}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in overflow-y-auto overscroll-contain touch-pan-y"
          role="dialog"
          aria-modal="true"
          aria-label="Download Official AsiaFlix Prime App"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#131522] to-[#07070c] border border-white/15 shadow-[0_25px_70px_rgba(0,0,0,0.95)] p-5 sm:p-6 space-y-4 relative my-auto"
          >
            <button
              type="button"
              onClick={() => setIsAppDownloadModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-xl bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close App Download Modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <img
                src={transparentAppLogo.startsWith('data:image/png') ? transparentAppLogo : TRANSPARENT_PIXEL_DATA_URI}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
                className={`w-12 h-12 object-contain shrink-0 drop-shadow-[0_0_12px_rgba(255,42,133,0.65)] transition-opacity duration-150 ${
                  transparentAppLogo.startsWith('data:image/png') ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <div>
                <h2 className="text-lg font-black text-white tracking-tight">
                  📲 AsiaFlix Prime Official App
                </h2>
                <p className="text-xs text-zinc-400 font-medium mt-0.5">
                  Standalone Fullscreen App • {LATEST_APP_VERSION} • Zero URL Bar
                </p>
              </div>
            </div>

            {/* Verified Trust Bar */}
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-200">
              <span>🛡️ Official Single-App Installer • Ad-Free • 1080p HD</span>
              <span className="font-mono text-amber-300 shrink-0">
                {adConfig.installSocialProofBadge || '1.2M+ Installs • 4.9★'}
              </span>
            </div>

            <div className="space-y-3">
              {/* Single 1-Click Direct App Install (PWA — Never installs duplicate icons) */}
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#ff7a00]">
                    1-Click Direct App Install
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                    Zero URL Bar
                  </span>
                </div>

                {liveInstallProgress !== null && (
                  <div className="p-3 rounded-xl bg-black/55 border border-[#ff1e56]/35 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="text-white truncate">{liveInstallStepText}</span>
                      <span className="font-mono text-[#ff7a00] shrink-0">{liveInstallProgress}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{ width: `${liveInstallProgress}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] transition-all duration-200"
                      />
                    </div>
                    <p className="text-[10.5px] font-bold text-amber-200 leading-snug">
                      {installStatusFeedback === 'installed'
                        ? '✅ Added to Home Screen! Open AsiaFlix from your Home Screen.'
                        : '⏳ Adding AsiaFlix Prime to your Home Screen... Please keep this tab open for 10 seconds'}
                    </p>
                  </div>
                )}

                {isAlreadyInstalledDevice || installStatusFeedback === 'installed' ? (
                  <a
                    href={buildAndroidInstalledAppIntentUrl(null, null)}
                    onClick={(e) => {
                      if (!/Android/i.test(navigator.userAgent || '')) {
                        e.preventDefault();
                        setInstallGuideToast('✅ App Already Installed — Open AsiaFlix from your Home Screen!');
                        window.setTimeout(() => setInstallGuideToast(null), 4000);
                      }
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <span>✅ App Already Installed — Tap to Open App</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartLiveInstallProgress()}
                    disabled={installStatusFeedback === 'adding' || installStatusFeedback === 'installing'}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] hover:brightness-110 disabled:opacity-75 text-white text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99]"
                  >
                    <span>
                      {installStatusFeedback === 'adding' || installStatusFeedback === 'installing'
                        ? '⏳ Adding to Home Screen (Keep Tab Open 10s)...'
                        : '📲 1-Click Direct App Install'}
                    </span>
                  </button>
                )}

                {typeof window !== 'undefined' && (
                  <a
                    href={`intent://${window.location.host}/install#Intent;scheme=${window.location.protocol.replace(':', '') || 'https'};package=com.android.chrome;end`}
                    onClick={() => void recordAppInstallEvent('apk')}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-zinc-200 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <span>🌐 Open in Chrome for 1-Tap Android Install</span>
                  </a>
                )}
              </div>

              {/* Copy Direct /install Link */}
              <button
                type="button"
                onClick={() => {
                  const directUrl = `${window.location.origin}/install`;
                  navigator.clipboard?.writeText(directUrl).catch(() => {});
                  setDirectAppLinkCopied(true);
                  window.setTimeout(() => setDirectAppLinkCopied(false), 2600);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-zinc-200 hover:text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>
                  {directAppLinkCopied
                    ? '✅ Copied Direct Install Link!'
                    : '🔗 Copy Direct Install Link'}
                </span>
              </button>
            </div>

            <p className="text-[11px] text-zinc-400 text-center leading-relaxed">
              Share <span className="text-[#ff7a00] font-semibold">{typeof window !== 'undefined' ? `${window.location.origin}/install` : 'https://asiaflixprime.pages.dev/install'}</span> on Telegram for direct 1-tap app install.
            </p>
          </div>
        </div>,
        document.body
      )}

      {/* 15. NETFLIX-STYLE VERTICAL SHORT CLIPS FEED (INSTALLED APP EXCLUSIVE) */}
      {isInstalledApp && isClipsOpen && (
        <Suspense fallback={null}>
          <LazyClipsFeedModal
            isOpen={isInstalledApp && isClipsOpen}
            onClose={() => {
              setIsClipsOpen(false);
              setInitialClipId(null);
              if (activeAppTab === 'clips') setActiveAppTab('home');
            }}
            dramas={dramas}
            onOpenDramaEpisode={(drama, epNum, track, startTime) => {
              handleOpenDrama(drama, epNum);
              setDeepLinkTrack(track);
              setDeepLinkTime(startTime && startTime > 0 ? startTime : null);
            }}
            onToggleWatchlist={handleToggleWatchlist}
            isWatchlisted={(dramaId) => isDramaWatchlisted(dramaId)}
            preferredAudio={vipProfile?.defaultAudio}
            initialClipId={initialClipId}
            customLogoUrl={customLogoUrl}
            isAdminAuthenticated={effectiveAdminUi}
            canBypassCaptureProtection={isAdminAuthenticated}
            isInstalledApp={isInstalledApp}
            onRequestInstallApp={() => {
              if (isAppInstallEnabled()) setIsAppDownloadModalOpen(true);
            }}
            showAdminClipCount={effectiveAdminUi}
          />
        </Suspense>
      )}

      {/* 16. APP-ONLY VIP USER PROFILE HUB & FIRST-TIME PROFILE GATE */}
      {isInstalledApp && (isProfileModalOpen || isFirstTimeProfileGateOpen) && (
        <Suspense fallback={null}>
          <LazyUserProfileModal
            isOpen={isInstalledApp && (isProfileModalOpen || isFirstTimeProfileGateOpen)}
        onClose={() => {
          if (isInstalledApp && !vipProfile && !demoSession) return;
          setIsProfileModalOpen(false);
          setIsFirstTimeProfileGateOpen(false);
          setProfileInitialSubView('main');
          if (activeAppTab === 'profile') setActiveAppTab('home');
        }}
        forceGate={isInstalledApp && !vipProfile && !demoSession}
        initialSubView={profileInitialSubView}
        profile={vipProfile}
        demoSession={demoSession}
        onDemoAuthenticated={(session) => {
          setDemoSession(session);
          setNativeScreenProtection(true);
          setTgGateOpen(false);
          setTgGateError('');
          setTgGateStatus('verified');
          setIsFirstTimeProfileGateOpen(false);
          setIsProfileModalOpen(false);
        }}
        onSaveProfile={(next) => {
          setVipProfile(next);
          setIsFirstTimeProfileGateOpen(false);
        }}
        onSignOut={() => {
          const emailToRelease = (supabaseUser?.email || vipProfile?.contact || '').trim().toLowerCase();
          if (emailToRelease && emailToRelease.includes('@')) {
            void releaseUserDeviceSlot(emailToRelease);
          }
          void signOutFromSupabase();
          clearDemoSession();
          setDemoSession(null);
          clearVipProfile();
          setVipProfile(null);
          setDeviceLockConflict(null);
          handleAdminAuthLogout();
        }}
        dramas={dramas}
        watchlistCount={watchlist.length}
        watchlistEntries={watchlist}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenDrama={(drama, epNum, track) => {
          handleOpenDrama(drama, epNum ?? null);
          if (track) setDeepLinkTrack(track);
        }}
        onOpenClipById={(clipId) => {
          if (!isInstalledApp) return;
          setInitialClipId(clipId);
          setIsClipsOpen(true);
        }}
        onInstallApp={handleInstallApp}
        onOpenAppDownloadModal={() => {
          if (isAppInstallEnabled()) setIsAppDownloadModalOpen(true);
        }}
        isAppInstalled={isAppInstalled}
        onOpenAdmin={() => {
          setAdminInitialTab('menu');
          setIsAdminOpen(true);
        }}
        onAdminAuthSuccess={handleAdminAuthSuccess}
        isAdminAuthenticated={isAdminAuthenticated}
        adminRole={adminRole}
        coAdminProfile={activeCoAdmin}
        customLogoUrl={customLogoUrl}
        unreadNotifsCount={unreadCount}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenSupport={() => setIsSupportOpen(true)}
        onOpenSearch={() => setIsInstantSearchOpen(true)}
        onOpenAsiaFlixUse={() => setIsAsiaFlixUseOpen(true)}
        onOpenAppUpdate={handleOpenAppUpdateModal}
        hasAppUpdate={hasAppUpdate}
        appVersion={installedAppVersion}
            socialLinks={socialLinks}
          />
        </Suspense>
      )}

      {/* 17. ASIAFLIX USE — WEBSITE & APP GUIDE MODAL */}
      <AsiaFlixUseModal
        isOpen={isAsiaFlixUseOpen}
        onClose={() => setIsAsiaFlixUseOpen(false)}
        videos={asiaFlixUseVideos}
        onOpenInstallModal={() => {
          if (!isInstalledApp) {
            navigateToInstallPage();
          } else if (isAppInstallEnabled()) {
            setIsAppDownloadModalOpen(true);
          }
        }}
        customLogoUrl={customLogoUrl}
      />

      {/* 17B. ASIAFLIX MUSIC — DEDICATED OST & KINETIC LYRIC VIDEO STUDIO */}
      {isInstalledApp && isMusicOpen && (
        <Suspense fallback={null}>
          <LazyAsiaFlixMusicModal
            isOpen={isInstalledApp && isMusicOpen}
            onClose={() => {
              setIsMusicOpen(false);
              setInitialMusicVideo(null);
            }}
            dramas={dramas}
            initialMusicVideo={initialMusicVideo}
            onOpenDrama={(d) => {
              setIsMusicOpen(false);
              setInitialMusicVideo(null);
              handleOpenDrama(d);
            }}
            customLogoUrl={customLogoUrl}
            isInstalledApp={isInstalledApp}
            isAdminAuthenticated={effectiveAdminUi}
            canBypassCaptureProtection={isAdminAuthenticated}
            onRequestInstallApp={() => {
              if (isAppInstallEnabled()) setIsAppDownloadModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* 17C. GLOBAL NATIVE BOTTOM NAV FOR INSTALLED APP (1-Tap Switching Across Every Screen & Modal) */}
      {shouldShowInstalledBottomNav && !(showAppSplash && !isInstallPage) && (
        <MobileBottomNav
          isInstalledApp={true}
          activeAppTab={activeAppTab}
          watchlistCount={watchlist.length}
          vipAvatar={vipProfile?.avatar}
          isUserBirthdayToday={isUserBirthdayToday}
          onGoHome={handleGoHome}
          onOpenStreamTab={() => {
            closeAllOverlaysAndDramas();
            setActiveAppTab('stream');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenClips={() => {
            closeAllOverlaysAndDramas();
            setActiveAppTab('clips');
            setIsClipsOpen(true);
          }}
          onFocusSearch={() => {
            closeAllOverlaysAndDramas();
            setActiveAppTab('search');
            setIsInstantSearchOpen(true);
          }}
          onOpenWatchlist={() => {
            closeAllOverlaysAndDramas();
            setActiveAppTab('watchlist');
            setIsWatchlistOpen(true);
          }}
          onOpenProfile={() => {
            closeAllOverlaysAndDramas();
            setActiveAppTab('profile');
            setIsProfileModalOpen(true);
          }}
        />
      )}

      {/* 17D. ASIAFLIX NOVA — FLOATING AI ASSISTANT LAUNCHER (INSTALLED APP ONLY) */}
      {isInstalledApp &&
        !(showAppSplash && !isInstallPage) &&
        !isInstallRoute &&
        !appLockState.isLocked &&
        !selectedDrama &&
        !isAdminOpen &&
        !isClipsOpen &&
        !isMusicOpen &&
        !isAiChatOpen && (() => {
          const hasFloatingContinueBar = Boolean(latestResumeItem && !isResumeBarDismissed);
          return (
            <button
              type="button"
              onClick={() => setIsAiChatOpen(true)}
              aria-label="Open AsiaFlix Nova AI Assistant"
              title="Chat with AsiaFlix Nova AI"
              className={`fixed right-4 md:right-6 z-40 group p-1 rounded-full bg-[#141722] border border-white/15 shadow-lg hover:border-white/30 hover:scale-105 active:scale-95 transition-all cursor-pointer ${
                hasFloatingContinueBar
                  ? 'bottom-[142px] md:bottom-[152px]'
                  : 'bottom-20 md:bottom-24'
              }`}
            >
              <div className="relative rounded-full">
                <NovaBoyAvatar size="md" showOnlineDot />
                <span className="absolute -top-1 -left-1 px-1.5 py-0.5 rounded-full bg-[#1A1F30] border border-white/20 text-[9px] font-bold tracking-wider text-sky-300 shadow">
                  AI
                </span>
              </div>
            </button>
          );
        })()}

      {/* 17E. ASIAFLIX NOVA — PERSONAL AI CHAT COMPANION MODAL */}
      {isInstalledApp && isAiChatOpen && (
        <Suspense fallback={null}>
          <LazyAsiaFlixAiChatModal
            isOpen={isInstalledApp && isAiChatOpen}
            onClose={() => setIsAiChatOpen(false)}
            vipProfile={vipProfile}
            dramas={dramas}
          />
        </Suspense>
      )}

      {/* 18. TRIPLE-TAP ADMIN VIEW MODE SWITCHER (ADMIN VS NORMAL USER PREVIEW) */}
      {isAdminModeSwitcherOpen && isAdminAuthenticated && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsAdminModeSwitcherOpen(false)}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Select View Mode"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#131522] to-[#090a10] border border-white/15 shadow-[0_25px_70px_rgba(0,0,0,0.95)] p-5 space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setIsAdminModeSwitcherOpen(false)}
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-xl bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close View Switcher"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 pr-8">
              <div className="w-10 h-10 rounded-2xl bg-[#e50914]/15 border border-[#e50914]/40 flex items-center justify-center text-[#ff3b5c] shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white leading-tight">
                  View Mode Switcher
                </h3>
                <p className="text-[11px] text-zinc-400 font-medium mt-0.5">
                  Preview as a regular viewer or stay in Admin Mode
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleSwitchAdminViewMode('admin')}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                  adminViewMode === 'admin'
                    ? 'bg-emerald-500/15 border-emerald-400/60 text-white shadow-[0_0_18px_rgba(16,185,129,0.2)]'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black">🛡️ Admin Full View</span>
                    {adminViewMode === 'admin' && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-black">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Show clip counters &amp; admin tools; capture shield stays unlocked
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchAdminViewMode('user')}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                  adminViewMode === 'user'
                    ? 'bg-[#e50914]/15 border-[#e50914]/60 text-white shadow-[0_0_18px_rgba(229,9,20,0.25)]'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black">👤 Normal User Demo Recording View</span>
                    {adminViewMode === 'user' && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#e50914] text-white">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Clean viewer UI — hides admin badges &amp; clip counters
                  </p>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsAdminModeSwitcherOpen(false);
                setIsAdminOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white text-xs font-black tracking-wide shadow-[0_0_18px_rgba(229,9,20,0.4)] cursor-pointer transition-all"
            >
              Open Admin Control Studio
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* 19. MANDATORY "NEW UPDATE AVAILABLE!" POPUP CARD (NETWORK-ADAPTIVE MB + % UPDATER) */}
      {isInstalledApp && isAppUpdateModalOpen && typeof document !== 'undefined' && createPortal(
        (() => {
          let canSkipNow = false;
          let hoursLeft = 24;
          if (installedAppVersion !== '1.0.0') {
            if (liveBuildHash) {
              try {
                const firstSeenKey = `asiaflix_update_first_seen_${liveBuildHash}`;
                let firstSeenTs = Number(localStorage.getItem(firstSeenKey) || '0');
                if (!firstSeenTs || !Number.isFinite(firstSeenTs)) {
                  firstSeenTs = Date.now();
                  localStorage.setItem(firstSeenKey, String(firstSeenTs));
                }
                const elapsedMs = Date.now() - firstSeenTs;
                const graceMs = 24 * 60 * 60 * 1000;
                if (elapsedMs < graceMs) {
                  canSkipNow = true;
                  hoursLeft = Math.max(1, Math.ceil((graceMs - elapsedMs) / (60 * 60 * 1000)));
                }
              } catch {
                canSkipNow = true;
              }
            } else {
              canSkipNow = true;
            }
          }
          const isMandatoryUpdate = !canSkipNow;

          return (
        <div
          onClick={() => {
            if (!isAppUpdating && !isMandatoryUpdate) setIsAppUpdateModalOpen(false);
          }}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overscroll-contain animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="New Update Available!"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#11131e] border border-white/10 p-6 text-center shadow-2xl relative overflow-hidden space-y-4"
          >
            {!isAppUpdating && canSkipNow && (
              <button
                type="button"
                onClick={() => setIsAppUpdateModalOpen(false)}
                className="absolute top-3.5 right-3.5 px-2.5 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-zinc-200 hover:text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                aria-label="Skip Update Temporarily"
              >
                <span>Skip ({hoursLeft}h)</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <img
              src={transparentAppLogo.startsWith('data:image/png') ? transparentAppLogo : TRANSPARENT_PIXEL_DATA_URI}
              alt="AsiaFlix Prime"
              style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
              className={`w-20 h-20 mx-auto mb-4 object-contain drop-shadow-[0_2px_12px_rgba(255,30,86,0.4)] transition-opacity duration-150 ${
                transparentAppLogo.startsWith('data:image/png') ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {hasAppUpdate || isAppUpdating || appUpdateDone ? (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-extrabold">
                    <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${isAppUpdating && !appUpdateDone ? 'animate-spin' : ''}`} />
                    <span>{installedAppVersion} → {liveAppVersion || LATEST_APP_VERSION}</span>
                  </div>
                  <h3 className="text-xl font-black text-white tracking-tight">
                    {appUpdateDone ? 'Update Installed!' : 'New Update Available!'}
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    A new version of AsiaFlix Prime is available with performance improvements and new features. Please update to continue.
                  </p>
                </div>

                {(isAppUpdating || appUpdateProgress > 0) && (
                  <div className="space-y-2 p-3.5 rounded-2xl bg-[#07070c]/85 border border-white/10 text-left">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className={appUpdateDone ? 'text-emerald-300' : 'text-zinc-200'}>
                        {appUpdateDone ? 'Update Complete' : 'Downloading Update...'}
                      </span>
                      <span className="font-mono text-[#ff1e56]">
                        {((16.4 * appUpdateProgress) / 100).toFixed(1)} MB / 16.4 MB ({appUpdateProgress}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${
                          appUpdateDone
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                            : 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00]'
                        }`}
                        style={{ width: `${appUpdateProgress}%` }}
                      />
                    </div>
                    {appUpdateStepText && (
                      <p className="text-[11px] font-semibold text-zinc-400 truncate">
                        {appUpdateStepText}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isAppUpdating}
                  onClick={handleRunAppOtaUpdate}
                  className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 disabled:opacity-75 text-white text-sm font-black tracking-wide shadow-[0_0_24px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isAppUpdating && !appUpdateDone ? 'animate-spin' : ''}`} />
                  <span>
                    {isAppUpdating
                      ? appUpdateDone
                        ? 'RESTARTING APP...'
                        : `UPDATING (${appUpdateProgress}%)`
                      : 'UPDATE NOW'}
                  </span>
                </button>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Up to Date ({installedAppVersion})</span>
                  </div>
                  <h3 className="text-lg font-black text-white">AsiaFlix Prime is Updated</h3>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    You are running the latest build ({liveBuildHash}). Tap below to force a fresh catalog &amp; app sync.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRunAppOtaUpdate}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white text-xs font-black tracking-wide shadow-[0_0_18px_rgba(229,9,20,0.4)] flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>FORCE SYNC UPDATE</span>
                </button>
              </>
            )}
          </div>
        </div>
          );
        })(),
        document.body
      )}

      {/* 19B. OFFLINE MODE DARK-GLASS SCREEN (When !navigator.onLine or ?offline_vault=1) */}
      {isOfflineMode && isInstalledApp && !isProfileModalOpen && !selectedDrama && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99980] bg-[#07070c]/98 backdrop-blur-2xl flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="You're Offline"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white/[0.04] border border-white/10 p-6 text-center shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#e50914]/15 border border-[#e50914]/40 flex items-center justify-center">
              <Download className="w-7 h-7 text-rose-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-white">You&apos;re Offline</h2>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                No internet connection detected. Watch your saved episodes anytime inside Offline Downloads.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsOfflineMode(false);
                  setProfileInitialSubView('downloads');
                  setIsProfileModalOpen(true);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:brightness-110 text-white text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.4)] cursor-pointer transition-all"
              >
                Go to Offline Downloads
              </button>
              <button
                type="button"
                onClick={() => {
                  setOfflineVaultForced(false);
                  if (navigator.onLine) {
                    setIsOfflineMode(false);
                    void fetchGoogleSheetData();
                  } else {
                    window.location.reload();
                  }
                }}
                className="w-full py-3 px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-xs sm:text-sm font-bold text-zinc-200 cursor-pointer transition-all"
              >
                Retry Connection
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 19C. STRICT 2-DEVICE SESSION LOCK BLOCKING MODAL */}
      {deviceLockConflict && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100020] bg-black/90 backdrop-blur-xl flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Device Limit Reached"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#11131e] border border-[#e50914]/40 p-6 text-center shadow-2xl space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#e50914]/15 border border-[#e50914]/40 flex items-center justify-center">
              <Lock className="w-6 h-6 text-rose-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white">
                Device Limit Reached
              </h2>
              <p className="text-[11px] font-bold text-rose-300 uppercase tracking-wider">
                Max 1 Phone + 1 Laptop Allowed
              </p>
              <p className="text-xs text-zinc-300 leading-relaxed pt-1">
                Your account is already active on another{' '}
                <strong className="text-white">
                  {deviceLockConflict.slot === 'mobile' ? 'Phone' : 'Laptop'}
                </strong>
                {deviceLockConflict.conflict?.label ? ` (${deviceLockConflict.conflict.label})` : ''}.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={deviceLockBusy}
                onClick={async () => {
                  setDeviceLockBusy(true);
                  const res = await claimOrCheckUserDeviceSlot(deviceLockConflict.email, { forceTakeover: true });
                  setDeviceLockBusy(false);
                  if (res.allowed) {
                    setDeviceLockConflict(null);
                  }
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:brightness-110 disabled:opacity-60 text-white text-xs sm:text-sm font-black cursor-pointer transition-all"
              >
                {deviceLockBusy
                  ? 'Switching Device...'
                  : `Log Out Old ${deviceLockConflict.slot === 'mobile' ? 'Phone' : 'Laptop'} & Use Here`}
              </button>
              <button
                type="button"
                onClick={() => {
                  void signOutFromSupabase();
                  clearVipProfile();
                  setVipProfile(null);
                  setDeviceLockConflict(null);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-zinc-300 cursor-pointer transition-all"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 19D. EVICTION SIGN-OUT TOAST */}
      {deviceLockToast && typeof document !== 'undefined' && createPortal(
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100030] max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-2xl bg-[#181016] border border-[#e50914]/60 text-xs font-bold text-rose-100 shadow-2xl text-center">
          {deviceLockToast}
        </div>,
        document.body
      )}
      {/* 19E. POST-UPDATE CONFIRMATION TOAST */}
      {isInstalledApp && appUpdatedToast && typeof document !== 'undefined' && createPortal(
        <div
          role="status"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-[100035] max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-2xl bg-[#0e1a14]/95 border border-emerald-400/50 text-xs font-extrabold text-emerald-100 shadow-[0_12px_36px_rgba(16,185,129,0.28)] flex items-center justify-center gap-2 backdrop-blur-xl animate-fade-in"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{appUpdatedToast}</span>
          <button
            type="button"
            onClick={() => setAppUpdatedToast(null)}
            className="ml-1 text-emerald-200/70 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss update confirmation"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>,
        document.body
      )}
      {/* 20. EXACT 24-HOUR BIRTHDAY CELEBRATION POPUP MODAL */}
      {isBirthdayModalOpen && isUserBirthdayToday && vipProfile && !appLockState.isLocked && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsBirthdayModalOpen(false)}
          className="fixed inset-0 z-[100000] bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Birthday Celebration"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#16121d] via-[#10111a] to-[#07070c] border border-[#ff7a00]/40 shadow-[0_0_60px_rgba(229,9,20,0.45)] p-6 text-center relative overflow-hidden space-y-4"
          >
            {/* Floating Party Balloons & Confetti Sparkles (Crimson / Neon Pink / Sunset Gold) */}
            <div className="pointer-events-none select-none flex items-center justify-center gap-4 text-3xl">
              <span className="animate-bounce" style={{ animationDelay: '0ms' }}>🎈</span>
              <span className="animate-pulse text-[#ff7a00]">✨</span>
              <span className="text-4xl animate-bounce" style={{ animationDelay: '150ms' }}>🎂</span>
              <span className="animate-pulse text-[#ff1e56]">🎉</span>
              <span className="animate-bounce" style={{ animationDelay: '300ms' }}>🎈</span>
            </div>

            <button
              type="button"
              onClick={() => setIsBirthdayModalOpen(false)}
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-xl bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close Birthday Celebration"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914]/25 via-[#ff1e56]/25 to-[#ff7a00]/25 border border-[#ff7a00]/45 text-[11px] font-black uppercase tracking-wider text-[#ff7a00]">
                24-Hour VIP Birthday Mode Active
              </span>
              <h2 className="text-2xl sm:text-[26px] font-black text-white tracking-tight leading-snug">
                🎉 Happy Birthday, {(vipProfile.name || vipProfile.username || 'VIP Member').trim().split(/\s+/)[0]}! 🎂
              </h2>
            </div>

            <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-2">
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium">
                Wishing you an unforgettable year filled with joy, comfort, and endless binge-worthy K-Dramas, C-Dramas, Anime &amp; blockbusters! Thank you for being part of the AsiaFlix Prime VIP family.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1 text-[11px] font-bold text-[#ff7a00]">
                <span>🎈 Enjoy 1080p Ultra-Clear VIP Cinema All Day</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsBirthdayModalOpen(false)}
              className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] hover:brightness-110 text-white text-sm font-black tracking-wide shadow-[0_0_25px_rgba(255,30,86,0.45)] flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap"
            >
              <span>🎬 Start Birthday Binge</span>
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* 21. APP MASTER PIN LOCK SHIELD (BLURRED FULLSCREEN LOCK SCREEN + 3-TAP ADMIN RECOVERY) */}
      {appLockState.isLocked && !isAdminOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100000] backdrop-blur-2xl bg-[#07070c]/92 flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="App Master PIN Lock Shield"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#10111a]/95 border border-white/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 text-center space-y-5 relative overflow-hidden">
            <div className="flex flex-col items-center gap-3">
              <div
                className="relative bg-transparent rounded-full p-2"
                aria-label="AsiaFlix Prime Shield"
              >
                <img
                  src={transparentAppLogo.startsWith('data:image/png') ? transparentAppLogo : TRANSPARENT_PIXEL_DATA_URI}
                  alt="AsiaFlix Prime"
                  referrerPolicy="no-referrer"
                  style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
                  className={`w-16 h-16 object-contain border-0 shadow-none transition-opacity duration-150 ${
                    transparentAppLogo.startsWith('data:image/png') ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914]/15 border border-[#e50914]/40 text-[11px] font-black uppercase tracking-wider text-[#ff1e56]">
                <Lock className="w-3.5 h-3.5" />
                <span>App Master PIN Lock</span>
              </div>
              <h2 className="text-lg font-black text-white tracking-tight">
                AsiaFlix Prime is Locked. Enter VIP PIN to Unlock.
              </h2>
            </div>

            {/* 4-to-6 Digit PIN Dot Display */}
            <div className="flex items-center justify-center gap-2.5 py-2">
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const filled = idx < lockPinInput.length;
                return (
                  <div
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full border transition-all ${
                      filled
                        ? 'bg-gradient-to-br from-[#e50914] to-[#ff7a00] border-[#ff7a00] scale-110 shadow-[0_0_10px_rgba(255,30,86,0.7)]'
                        : 'bg-white/5 border-white/20'
                    }`}
                  />
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleVerifyMasterLockPin();
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={lockPinInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setLockPinInput(digits);
                  if (lockPinError) setLockPinError('');
                }}
                placeholder="Enter 4–6 digit PIN"
                className="w-full px-4 py-3 rounded-2xl bg-black/60 border border-white/15 focus:border-[#ff1e56] text-center text-lg font-black tracking-[0.45em] text-white outline-none placeholder:tracking-normal placeholder:text-xs placeholder:font-semibold placeholder:text-zinc-500"
              />

              {lockPinError && (
                <p className="text-xs font-bold text-[#ff1e56] bg-[#e50914]/15 border border-[#e50914]/35 rounded-xl py-2 px-3">
                  {lockPinError}
                </p>
              )}

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => {
                      if (lockPinInput.length < 6) {
                        setLockPinInput((prev) => prev + digit);
                        if (lockPinError) setLockPinError('');
                      }
                    }}
                    className="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-base font-black text-white cursor-pointer transition-colors active:scale-95"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setLockPinInput('');
                    setLockPinError('');
                  }}
                  className="py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (lockPinInput.length < 6) {
                      setLockPinInput((prev) => prev + '0');
                      if (lockPinError) setLockPinError('');
                    }
                  }}
                  className="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-base font-black text-white cursor-pointer transition-colors active:scale-95"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setLockPinInput((prev) => prev.slice(0, -1))}
                  className="py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                >
                  ⌫
                </button>
              </div>

              <button
                type="submit"
                disabled={lockPinInput.length < 4 || lockPinChecking}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] hover:brightness-110 disabled:opacity-45 text-white text-sm font-black tracking-wide shadow-[0_0_24px_rgba(229,9,20,0.45)] cursor-pointer transition-all"
              >
                {lockPinChecking ? 'Verifying PIN...' : '🔓 Unlock AsiaFlix Prime'}
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 22. CENTERED VIEWPORT APP LANGUAGE PICKER MODAL */}
      {isLanguageModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsLanguageModalOpen(false)}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="App Language"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0e101c] border border-white/15 shadow-[0_25px_70px_rgba(0,0,0,0.95)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-sky-400" />
                <h2 className="text-base font-black text-white">{tApp('chooseLanguage')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsLanguageModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-[#e50914] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close Language Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto overscroll-contain pr-0.5">
              {APP_LANGUAGES.map((item) => {
                const isActive = appLang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setAppLang(item.code);
                      setIsLanguageModalOpen(false);
                    }}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#e50914]/20 border-[#e50914]/70 text-white shadow-[0_0_16px_rgba(229,9,20,0.28)]'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-zinc-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-black truncate">{item.nativeLabel}</p>
                      <p className="text-[11px] text-zinc-400 font-semibold truncate">{item.englishName}</p>
                    </div>
                    {isActive && <Check className="w-4 h-4 text-[#ff1e56] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 19. ADMIN DESKTOP LIVE PHONE PREVIEW (BEZEL IFRAME + FLOATING SWITCHER PILL) */}
      {isAdminAuthenticated && !isInsideAdminPhonePreview && typeof document !== 'undefined' && createPortal(
        <>
          {/* Centered Obsidian Phone Bezel Overlay */}
          {adminPhonePreview && (() => {
            const dims =
              adminPhoneSize === 'android'
                ? { w: 360, h: 800, label: 'Android 360×800' }
                : adminPhoneSize === 'large'
                ? { w: 430, h: 932, label: 'Large 430×932' }
                : { w: 390, h: 844, label: 'iPhone 390×844' };
            let previewSrc = '/?adminPhonePreview=1';
            try {
              const u = new URL(window.location.href);
              u.searchParams.set('adminPhonePreview', '1');
              previewSrc = u.pathname + u.search + u.hash;
            } catch {}

            return (
              <div className="hidden lg:flex fixed inset-0 z-[99990] bg-black/90 backdrop-blur-md flex-col items-center justify-center p-4 gap-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0b0d16]/95 border border-white/15 shadow-2xl">
                  <span className="text-[11px] font-black text-emerald-400 px-2 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    {dims.label}
                  </span>
                  {([
                    { id: 'android', label: 'Android 360×800' },
                    { id: 'iphone', label: 'iPhone 390×844' },
                    { id: 'large', label: 'Large 430×932' },
                  ] as const).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAdminPhoneSize(preset.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        adminPhoneSize === preset.id
                          ? 'bg-[#e50914] text-white'
                          : 'bg-white/5 text-zinc-300 hover:bg-white/15'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAdminPhonePreview(false)}
                    className="ml-1 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Close Preview</span>
                  </button>
                </div>

                {/* Obsidian Phone Frame */}
                <div
                  className="relative rounded-[42px] bg-[#07080d] border-[10px] border-[#1f2330] shadow-[0_28px_90px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.12)] overflow-hidden flex items-center justify-center"
                  style={{
                    maxHeight: 'calc(100vh - 96px)',
                  }}
                >
                  <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-24 h-4 rounded-full bg-[#131620] z-20" />
                  <iframe
                    key={adminPhoneSize}
                    src={previewSrc}
                    title="Admin Live Phone Preview"
                    style={{
                      width: `${dims.w}px`,
                      height: `min(${dims.h}px, calc(100vh - 116px))`,
                      border: 'none',
                      backgroundColor: '#07070c',
                    }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Bottom-Left Floating Desktop / Phone Switcher Pill */}
          <div className="hidden lg:flex fixed bottom-5 left-5 z-[99992] items-center gap-1 p-1 rounded-full bg-[#090b14]/95 border border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.75)]">
            <button
              type="button"
              onClick={() => setAdminPhonePreview(false)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer ${
                !adminPhonePreview ? 'bg-[#e50914] text-white' : 'text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminPhonePreview(true)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer ${
                adminPhonePreview ? 'bg-[#e50914] text-white' : 'text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Phone ({adminPhoneSize === 'android' ? '360×800' : adminPhoneSize === 'large' ? '430×932' : '390×844'})</span>
            </button>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('AsiaFlix Prime ErrorBoundary caught error:', error, info);
  }

  private async clearStaleCachesAndTempKeys(clearAllNonProfile = false) {
    try {
      if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k !== 'asiaflix_offline_vault')
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
    } catch {
      // ignore cache API errors
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
      }
    } catch {
      // ignore SW update errors
    }

    try {
      localStorage.removeItem('asiaflix_cached_catalog_v2');
      localStorage.removeItem('asiaflix_social_links_v1');
      if (clearAllNonProfile) {
        const preservePrefixes = [
          'asiaflix_vip_profile',
          'asiaflix_watchlist',
          'asiaflix_watched',
          'asiaflix_watch_timestamps',
          'asiaflix_offline',
          'asiaflix_lang',
          'asiaflix_app_lock',
          'asiaflix_admin',
          'sb-',
        ];
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key) continue;
          const keep = preservePrefixes.some((p) => key.startsWith(p));
          if (!keep) toRemove.push(key);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        sessionStorage.clear();
      }
    } catch {
      // ignore storage errors
    }
  }

  private handleSelfHealReload = async () => {
    await this.clearStaleCachesAndTempKeys(false);
    try {
      window.location.replace(`${window.location.pathname}?_r=${Date.now()}`);
    } catch {
      window.location.href = '/';
    }
  };

  private handleResetCacheAndReopen = async () => {
    await this.clearStaleCachesAndTempKeys(true);
    try {
      window.location.replace('/');
    } catch {
      window.location.href = '/';
    }
  };

  render() {
    if (this.state.hasError) {
      const sanitizedMsg = String(this.state.message || 'Unexpected error')
        .replace(/https?:\/\/\S+/gi, '[url]')
        .slice(0, 180);
      return (
        <div className="min-h-screen w-full bg-[#07070c] text-white flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="w-3.5 h-3.5 rounded-full bg-[#e50914] shadow-[0_0_16px_rgba(229,9,20,0.8)]" />
          <h1 className="text-xl font-black text-white">Something went wrong</h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-sm">
            AsiaFlix Prime encountered a temporary browser error. Tap below to reload cleanly.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void this.handleSelfHealReload()}
              className="px-5 py-2.5 rounded-xl bg-[#e50914] hover:bg-red-600 text-white text-sm font-black shadow-[0_0_20px_rgba(229,9,20,0.45)] cursor-pointer transition-all"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetCacheAndReopen()}
              className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-zinc-200 text-xs font-bold cursor-pointer transition-all"
            >
              Reset Cache &amp; Reopen
            </button>
          </div>
          <p className="max-w-md text-[10px] text-zinc-500 font-mono break-words px-3">
            {sanitizedMsg}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}
