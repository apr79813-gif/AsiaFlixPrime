import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Bell,
  BookOpen,
  Bookmark,
  Camera,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Facebook,
  FileText,
  Film,
  Gauge,
  Globe,
  HardDrive,
  Headphones,
  Heart,
  HelpCircle,
  History,
  Info,
  Instagram,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Maximize,
  Minimize,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tv,
  User,
  Volume2,
  VolumeX,
  X,
  Youtube,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { AudioType, DramaItem, VipProfile, WatchlistEntry } from '../types/drama';
import {
  APP_STORAGE_UPDATED_EVENT,
  AUTO_SKIP_INTRO_STORAGE_KEY,
  OFFLINE_VAULT_UPDATED_EVENT,
  OFFLINE_ACTIVE_PROGRESS_EVENT,
  OfflineVaultItem,
  OfflineDownloadProgressState,
  SubtitleCue,
  TIMESTAMPS_UPDATED_EVENT,
  VIP_STATS_UPDATED_EVENT,
  WATCH_TIMESTAMPS_STORAGE_KEY,
  WatchTimestampEntry,
  VipStats,
  cancelOfflineTransfer,
  cleanAppStorage,
  deleteOfflineDownload,
  formatBytesReadable,
  formatTimeSeconds,
  APP_STORAGE_MAX_MB,
  getActiveOfflineTransfers,
  getAppStorageBreakdown,
  getAutoSkipIntroPref,
  getOfflineDownloads,
  getOfflineDownloadsSync,
  getVipStats,
  getWatchTimestamps,
  parseSrtOrVttContent,
  removeWatchTimestampItem,
  resolveOfflineCachedStream,
  setAutoSkipIntroPref,
  GAMIFICATION_UPDATED_EVENT,
  GAMIFICATION_BADGE_CATALOG,
  UNLOCKABLE_THEME_CATALOG,
  GamificationState,
  getGamificationState,
  setActiveVisualTheme,
  UnlockableThemeId,
} from '../services/vipPlayerHelper';
import { openTelegramDeepLink } from '../services/videoEditsService';
import {
  EPISODE_REMINDERS_UPDATED_EVENT,
  EpisodeReminderItem,
  formatDropCountdown,
  getEpisodeReminders,
  getNextEpisodeDropDate,
  toggleEpisodeReminder,
} from '../services/scheduleHelper';
import { isMovieContent } from '../services/urlHelper';
import {
  LIKED_CLIPS_UPDATED_EVENT,
  StoredLikedClip,
  getLikedClipsList,
} from './ClipsFeedModal';
import { OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';
import {
  APP_LANGUAGES,
  AppLanguageCode,
  getLanguageNativeLabel,
  setSavedAppLanguage,
  useAppTranslation,
} from '../services/i18nEngine';
import {
  SCREEN_TIME_UPDATED_EVENT,
  ScreenTimeChartRange,
  formatMinutesReadable,
  getScreenTimeChartData,
  getScreenTimeStatus,
} from '../services/screenTimeService';
import {
  supabase,
  ADMIN_EMAIL,
  ADMIN_EMAILS,
  isOwnerAdminEmail,
  mirrorAuthVaultKey,
  removeAuthVaultKey,
} from '../lib/supabase';
import {
  loginWithSupabaseAuth,
  signOutFromSupabase,
  syncAppUserProfileToSupabase,
  logUserInAppActivity,
  CoAdminAccount,
  getLocalCoAdmins,
  fetchCoAdminsFromSupabase,
  checkAndRecordDailyDeviceSignup,
} from '../services/supabaseService';
import {
  DemoSessionState,
  detectClientDeviceType,
  getPersistentDeviceId,
  saveDemoSession,
} from '../utils/deviceIdentity';

export const VIP_PROFILE_STORAGE_KEY = 'asiaflix_vip_profile';
export const VIP_ACCOUNTS_REGISTRY_KEY = 'asiaflix_vip_accounts_v1';
export const REGISTERED_USERS_STORAGE_KEY = 'asiaflix_registered_users';
export const VIP_NOTIFS_PREF_KEY = 'asiaflix_vip_notifs_enabled';
export const VIP_APP_LANG_KEY = 'asiaflix_vip_app_lang';
export const VIP_PROFILE_UPDATED_EVENT = 'asiaflix-vip-profile-updated';

export const VIP_GOOGLE_ACCOUNTS_KEY = 'asiaflix_google_accounts_v1';

export interface RegisteredUserRecord {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  username: string;
  dob: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  avatar?: string;
  coverBannerUrl?: string;
  createdAt: number;
  updatedAt: number;
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPasswordSalted(password: string, salt: string): Promise<string> {
  const payload = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    h1 ^= payload.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `h_${(h1 >>> 0).toString(16)}`;
}

export function loadRegisteredUsers(): RegisteredUserRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (u): u is RegisteredUserRecord =>
        Boolean(u && typeof u.email === 'string' && typeof u.username === 'string')
    );
  } catch {
    return [];
  }
}

function saveRegisteredUsers(users: RegisteredUserRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REGISTERED_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

function upsertRegisteredUser(record: RegisteredUserRecord): void {
  const existing = loadRegisteredUsers();
  const next = [
    record,
    ...existing.filter(
      (u) =>
        u.id !== record.id &&
        u.email.toLowerCase() !== record.email.toLowerCase()
    ),
  ];
  saveRegisteredUsers(next);
}

function generateCaptchaCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i += 1) {
    out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return out;
}

const VisualCaptchaBox: React.FC<{
  code: string;
  onRefresh: () => void;
}> = ({ code, onRefresh }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#07070c');
    bgGrad.addColorStop(1, '#140812');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const colors = ['#ff1e56', '#ff7a00', '#ffffff', '#ff4d6d', '#ffb347'];
    for (let i = 0; i < 5; i += 1) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,30,86,0.35)' : 'rgba(255,122,0,0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.random() * 20, Math.random() * h);
      ctx.bezierCurveTo(
        w * 0.35,
        Math.random() * h,
        w * 0.65,
        Math.random() * h,
        w - Math.random() * 15,
        Math.random() * h
      );
      ctx.stroke();
    }

    for (let i = 0; i < 24; i += 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }

    const chars = code.split('');
    chars.forEach((ch, idx) => {
      ctx.save();
      const x = 22 + idx * 28;
      const y = h / 2 + (idx % 2 === 0 ? -2 : 3);
      const angle = ((idx % 2 === 0 ? 1 : -1) * (8 + ((ch.charCodeAt(0) + idx) % 10)) * Math.PI) / 180;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = '900 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colors[(idx + ch.charCodeAt(0)) % colors.length];
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  }, [code]);

  return (
    <div className="flex items-center gap-2">
      <canvas
        ref={canvasRef}
        width={160}
        height={44}
        className="rounded-xl border border-[#ff1e56]/40 bg-[#07070c] shrink-0 select-none"
        aria-label="Security captcha image"
      />
      <button
        type="button"
        onClick={onRefresh}
        className="w-10 h-11 rounded-xl bg-[#10111a] hover:bg-[#1a1018] border border-white/15 hover:border-[#ff1e56]/60 text-zinc-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        title="Refresh Captcha"
        aria-label="Refresh Captcha"
      >
        <RefreshCw className="w-4 h-4 text-[#ff7a00]" />
      </button>
    </div>
  );
};

export function loadVipProfile(): VipProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(VIP_PROFILE_STORAGE_KEY);
    } catch {}
    if (!raw) {
      try {
        const nativeBridge = (window as any).AsiaFlixNative;
        const nativeRaw =
          (typeof nativeBridge?.getPersistentProfile === 'function'
            ? nativeBridge.getPersistentProfile()
            : null) || (window as any).__ASIAFLIX_NATIVE_PROFILE__;
        if (typeof nativeRaw === 'string' && nativeRaw.trim().startsWith('{')) {
          raw = nativeRaw.trim();
          try {
            localStorage.setItem(VIP_PROFILE_STORAGE_KEY, raw);
          } catch {}
        } else if (nativeRaw && typeof nativeRaw === 'object') {
          raw = JSON.stringify(nativeRaw);
          try {
            localStorage.setItem(VIP_PROFILE_STORAGE_KEY, raw);
          } catch {}
        }
      } catch {}
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VipProfile>;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) return null;
    const cleanName = parsed.name.trim();
    const rawUsername = typeof parsed.username === 'string' ? parsed.username.trim().replace(/^@+/, '') : '';
    return {
      id: parsed.id || `AFP-${Math.floor(100000 + Math.random() * 900000)}`,
      name: cleanName,
      username:
        rawUsername ||
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.+|\.+$/g, '') ||
        'member',
      dob: typeof parsed.dob === 'string' ? parsed.dob.trim() : '',
      contact: typeof parsed.contact === 'string' ? parsed.contact.trim() : '',
      pinOrPassword: typeof parsed.pinOrPassword === 'string' ? parsed.pinOrPassword : '',
      avatar:
        typeof parsed.avatar === 'string' &&
        (parsed.avatar.startsWith('data:') || parsed.avatar.startsWith('http'))
          ? parsed.avatar
          : '',
      coverBannerUrl:
        typeof parsed.coverBannerUrl === 'string' &&
        (parsed.coverBannerUrl.startsWith('data:') || parsed.coverBannerUrl.startsWith('http'))
          ? parsed.coverBannerUrl
          : '',
      defaultAudio: (parsed.defaultAudio as AudioType) || 'Hindi Dubbed',
      preferredSubLang: typeof parsed.preferredSubLang === 'string' ? parsed.preferredSubLang : 'off',
      autoPlayNext: parsed.autoPlayNext !== false,
      autoSkipIntro:
        typeof parsed.autoSkipIntro === 'boolean'
          ? parsed.autoSkipIntro
          : getAutoSkipIntroPref(false),
      dataSaverDefault: Boolean(parsed.dataSaverDefault),
      createdAt: Number(parsed.createdAt) || Date.now(),
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveVipProfile(profile: VipProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const safeProfile: VipProfile = {
      ...profile,
      pinOrPassword: '',
    };
    const serialized = JSON.stringify(safeProfile);
    try {
      localStorage.setItem(VIP_PROFILE_STORAGE_KEY, serialized);
    } catch {}
    try {
      const nativeBridge = (window as any).AsiaFlixNative;
      (window as any).__ASIAFLIX_NATIVE_PROFILE__ = serialized;
      if (typeof nativeBridge?.savePersistentProfile === 'function') {
        nativeBridge.savePersistentProfile(serialized);
      }
      if (typeof nativeBridge?.flushSessionStorage === 'function') {
        nativeBridge.flushSessionStorage();
      }
    } catch {}
    void mirrorAuthVaultKey(VIP_PROFILE_STORAGE_KEY, serialized);
    if (safeProfile.contact) {
      const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
      const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
      reg[safeProfile.contact.trim().toLowerCase()] = safeProfile;
      localStorage.setItem(VIP_ACCOUNTS_REGISTRY_KEY, JSON.stringify(reg));
    }
    if (typeof safeProfile.autoSkipIntro === 'boolean') {
      setAutoSkipIntroPref(safeProfile.autoSkipIntro);
    }
    window.dispatchEvent(new CustomEvent(VIP_PROFILE_UPDATED_EVENT, { detail: safeProfile }));
  } catch {
    // ignore storage errors
  }
}

export function clearVipProfile(options?: { clearPersistentBackup?: boolean }): void {
  if (typeof window === 'undefined') return;
  const clearBackup = options?.clearPersistentBackup !== false;
  try {
    try {
      localStorage.removeItem(VIP_PROFILE_STORAGE_KEY);
    } catch {}
    if (clearBackup) {
      try {
        const nativeBridge = (window as any).AsiaFlixNative;
        delete (window as any).__ASIAFLIX_NATIVE_PROFILE__;
        if (typeof nativeBridge?.clearPersistentProfile === 'function') {
          nativeBridge.clearPersistentProfile();
        }
      } catch {}
      void removeAuthVaultKey(VIP_PROFILE_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(VIP_PROFILE_UPDATED_EVENT, { detail: null }));
  } catch {
    // ignore
  }
}

async function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        const minSide = Math.min(img.naturalWidth || size, img.naturalHeight || size);
        const sx = Math.max(0, Math.floor(((img.naturalWidth || size) - minSide) / 2));
        const sy = Math.max(0, Math.floor(((img.naturalHeight || size) - minSide) / 2));
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        let out = '';
        try {
          out = canvas.toDataURL('image/webp', 0.82);
        } catch {
          out = '';
        }
        if (!out || !out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', 0.82);
        }
        resolve(out);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

async function resizeCoverBannerToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read cover file'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty cover image'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid cover image'));
      img.onload = () => {
        const targetW = 960;
        const targetH = 400;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        const imgAspect = (img.naturalWidth || targetW) / Math.max(1, img.naturalHeight || targetH);
        const boxAspect = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth || targetW;
        let sh = img.naturalHeight || targetH;
        if (imgAspect > boxAspect) {
          sw = Math.round(sh * boxAspect);
          sx = Math.max(0, Math.floor(((img.naturalWidth || targetW) - sw) / 2));
        } else {
          sh = Math.round(sw / boxAspect);
          sy = Math.max(0, Math.floor(((img.naturalHeight || targetH) - sh) / 2));
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        let out = '';
        try {
          out = canvas.toDataURL('image/jpeg', 0.82);
        } catch {
          out = '';
        }
        resolve(out || src);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function getInitialMonogram(name?: string): string {
  const clean = (name || 'A').trim();
  return clean ? clean.charAt(0).toUpperCase() : 'A';
}

interface StoredGoogleAccount {
  email: string;
  name: string;
  avatar?: string;
}

function loadSavedGoogleAccounts(): StoredGoogleAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(VIP_GOOGLE_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a): a is StoredGoogleAccount => Boolean(a && typeof a.email === 'string' && typeof a.name === 'string')
    );
  } catch {
    return [];
  }
}

function saveGoogleAccountToDevice(acc: StoredGoogleAccount): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadSavedGoogleAccounts().filter(
      (a) => a.email.toLowerCase() !== acc.email.toLowerCase()
    );
    localStorage.setItem(VIP_GOOGLE_ACCOUNTS_KEY, JSON.stringify([acc, ...existing].slice(0, 5)));
  } catch {
    // ignore
  }
}

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  forceGate?: boolean;
  profile: VipProfile | null;
  onSaveProfile: (profile: VipProfile) => void;
  onDemoAuthenticated?: (session: DemoSessionState) => void;
  demoSession?: DemoSessionState | null;
  onSignOut?: () => void;
  dramas: DramaItem[];
  watchlistCount: number;
  watchlistEntries?: WatchlistEntry[];
  unreadNotifsCount?: number;
  onOpenWatchlist: () => void;
  onOpenNotifications?: () => void;
  onOpenSupport?: () => void;
  onOpenAsiaFlixUse?: () => void;
  onOpenSearch?: () => void;
  onOpenDrama: (drama: DramaItem, epNum?: number, track?: AudioType) => void;
  onOpenClipById: (clipId: string) => void;
  onInstallApp?: () => void;
  onOpenAppDownloadModal?: () => void;
  isAppInstalled?: boolean;
  onOpenAdmin?: () => void;
  onAdminAuthSuccess?: (role?: 'owner' | 'co_admin', coAdmin?: CoAdminAccount | null) => void;
  isAdminAuthenticated?: boolean;
  adminRole?: 'owner' | 'co_admin' | null;
  coAdminProfile?: CoAdminAccount | null;
  customLogoUrl?: string;
  onOpenAppUpdate?: () => void;
  hasAppUpdate?: boolean;
  appVersion?: string;
  initialSubView?: HubSubView;
  socialLinks?: { instagram?: string; facebook?: string; youtube?: string };
}

type HubSubView = 'main' | 'history' | 'downloads' | 'liked' | 'reminders' | 'edit' | 'security' | 'about';

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  forceGate = false,
  profile,
  onSaveProfile,
  onDemoAuthenticated,
  onSignOut,
  dramas,
  watchlistCount,
  watchlistEntries = [],
  unreadNotifsCount = 0,
  onOpenWatchlist,
  onOpenNotifications,
  onOpenSupport,
  onOpenAsiaFlixUse,
  onOpenSearch,
  onOpenDrama,
  onOpenClipById,
  onInstallApp,
  onOpenAppDownloadModal,
  isAppInstalled = false,
  onOpenAdmin,
  onAdminAuthSuccess,
  isAdminAuthenticated = false,
  adminRole = null,
  coAdminProfile = null,
  customLogoUrl,
  onOpenAppUpdate,
  hasAppUpdate = false,
  appVersion = 'v2.4.0',
  initialSubView,
  socialLinks,
}) => {
  const transparentLogoSrc = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Screen A state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [desktopShowSignInForm, setDesktopShowSignInForm] = useState<boolean>(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState<number>(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Real Google Sign-In Flow states
  const [isGoogleSheetOpen, setIsGoogleSheetOpen] = useState(false);
  const [googleNameInput, setGoogleNameInput] = useState('');
  const [googleEmailInput, setGoogleEmailInput] = useState('');
  const [googleSheetError, setGoogleSheetError] = useState<string | null>(null);
  const [savedGoogleAccounts, setSavedGoogleAccounts] = useState<StoredGoogleAccount[]>(() =>
    loadSavedGoogleAccounts()
  );

  const { lang: appLang, setLang: setAppLang, t } = useAppTranslation();
  const [isLangPickerOpen, setIsLangPickerOpen] = useState(false);
  const langAccordionRef = useRef<HTMLDivElement | null>(null);
  const [swUpdateCheckState, setSwUpdateCheckState] = useState<'idle' | 'checking' | 'available' | 'latest'>('idle');
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VIP_NOTIFS_PREF_KEY) !== '0';
    } catch {
      return true;
    }
  });

  // Hub Subview & About accordion
  const [subView, setSubView] = useState<HubSubView>('main');
  const [historyCarouselIdx, setHistoryCarouselIdx] = useState<number>(0);
  const [aboutAccordion, setAboutAccordion] = useState<'none' | 'terms' | 'privacy' | 'dmca' | 'guidelines'>('none');

  // Auth / Edit Form states
  const [firstNameInput, setFirstNameInput] = useState('');
  const [lastNameInput, setLastNameInput] = useState('');
  const [dobInput, setDobInput] = useState('');
  const [captchaCode, setCaptchaCode] = useState<string>(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [usernameInput, setUsernameInput] = useState(profile?.username || '');
  const [contactInput, setContactInput] = useState(profile?.contact || '');
  const [pinInput, setPinInput] = useState('');
  const [avatarPhotoInput, setAvatarPhotoInput] = useState(profile?.avatar || '');
  const [coverBannerInput, setCoverBannerInput] = useState(profile?.coverBannerUrl || '');
  const [audioInput, setAudioInput] = useState<AudioType>(profile?.defaultAudio || 'Hindi Dubbed');
  const [subLangInput, setSubLangInput] = useState(profile?.preferredSubLang || 'off');
  const [autoPlayNextInput, setAutoPlayNextInput] = useState<boolean>(profile?.autoPlayNext !== false);
  const [autoSkipIntroInput, setAutoSkipIntroInput] = useState<boolean>(() =>
    getAutoSkipIntroPref(profile?.autoSkipIntro)
  );
  const [dataSaverInput, setDataSaverInput] = useState<boolean>(Boolean(profile?.dataSaverDefault));
  const [savedNotice, setSavedNotice] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Delete Account Security Verification Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteEmailInput, setDeleteEmailInput] = useState('');
  const [deletePasswordInput, setDeletePasswordInput] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteCountdownStep, setDeleteCountdownStep] = useState<number | null>(null);
  const [deleteSuccessDone, setDeleteSuccessDone] = useState(false);

  // Live synced sections
  const [vipStats, setVipStats] = useState<VipStats>(() => getVipStats());
  const [likedClips, setLikedClips] = useState<StoredLikedClip[]>(() => getLikedClipsList());
  const [watchMap, setWatchMap] = useState<Record<string, WatchTimestampEntry>>(() =>
    getWatchTimestamps()
  );
  const [offlineItems, setOfflineItems] = useState<OfflineVaultItem[]>(() =>
    getOfflineDownloadsSync()
  );
  const [activeTransfers, setActiveTransfers] = useState<Record<string, OfflineDownloadProgressState>>(() =>
    Object.fromEntries(getActiveOfflineTransfers().map((t) => [t.key, t]))
  );
  const [offlinePlayerState, setOfflinePlayerState] = useState<{
    item: OfflineVaultItem;
    videoUrl: string;
    audioUrl?: string;
    subUrl?: string;
    cues?: SubtitleCue[];
    subTracks?: Array<{ code: string; label: string; cues: SubtitleCue[] }>;
  } | null>(null);
  const offlineStageRef = useRef<HTMLDivElement | null>(null);
  const offlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const offlineAudioRef = useRef<HTMLAudioElement | null>(null);
  const offlineHideControlsTimerRef = useRef<number | null>(null);
  const [offlineIsPlaying, setOfflineIsPlaying] = useState(false);
  const [offlineCurrentTime, setOfflineCurrentTime] = useState(0);
  const [offlineDuration, setOfflineDuration] = useState(0);
  const [offlineMuted, setOfflineMuted] = useState(false);
  const [offlineSpeed, setOfflineSpeed] = useState(1);
  const [offlineShowControls, setOfflineShowControls] = useState(true);
  const [offlineCcEnabled, setOfflineCcEnabled] = useState(true);
  const [offlineSelectedSubCode, setOfflineSelectedSubCode] = useState<string>('off');
  const [offlineSubMenuOpen, setOfflineSubMenuOpen] = useState(false);
  const [offlineIsFullscreen, setOfflineIsFullscreen] = useState(false);
  const [offlineSpeedMenuOpen, setOfflineSpeedMenuOpen] = useState(false);
  const [cropEditor, setCropEditor] = useState<{
    mode: 'avatar' | 'cover';
    rawUrl: string;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);
  const cropDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [reminders, setReminders] = useState<EpisodeReminderItem[]>(() => getEpisodeReminders());
  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());
  const [storageTick, setStorageTick] = useState(0);
  const [isCleanStorageOpen, setIsCleanStorageOpen] = useState(false);
  const [cleanStorageMode, setCleanStorageMode] = useState<'cache' | 'full'>('cache');
  const [cleanSweepProgress, setCleanSweepProgress] = useState<number | null>(null);
  const [cleanStorageBanner, setCleanStorageBanner] = useState<string | null>(null);

  // Top 12 highest-rated series for dynamic tilted Netflix-style collage
  const topRatedSeries = useMemo(() => {
    const sorted = [...dramas].sort(
      (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)
    );
    const base = sorted.slice(0, 12);
    if (base.length === 0) return [];
    const filled: DramaItem[] = [];
    for (let i = 0; i < 12; i++) {
      filled.push(base[i % base.length]);
    }
    return filled;
  }, [dramas]);

  useEffect(() => {
    if (!isOpen) return;
    setSubView(initialSubView || 'main');
    setAuthError(null);
    setShowForgotHint(false);
    setDesktopShowSignInForm(false);
    setIsGoogleSheetOpen(false);
    setGoogleSheetError(null);
    setAboutAccordion('none');
    setSavedGoogleAccounts(loadSavedGoogleAccounts());
    setIsDeleteModalOpen(false);
    setDeleteEmailInput('');
    setDeletePasswordInput('');
    setDeleteConfirmChecked(false);
    setDeleteError(null);
    setDeleteCountdownStep(null);
    setDeleteSuccessDone(false);
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
    if (profile) {
      const parts = profile.name.trim().split(/\s+/);
      setFirstNameInput(parts[0] || '');
      setLastNameInput(parts.slice(1).join(' ') || '');
      setNameInput(profile.name);
      setUsernameInput(profile.username || '');
      setDobInput(profile.dob || '');
      setContactInput(profile.contact);
      setPinInput('');
      setAvatarPhotoInput(profile.avatar || '');
      setCoverBannerInput(profile.coverBannerUrl || '');
      setAudioInput(profile.defaultAudio);
      setSubLangInput(profile.preferredSubLang || 'off');
      setAutoPlayNextInput(profile.autoPlayNext !== false);
      setAutoSkipIntroInput(getAutoSkipIntroPref(profile.autoSkipIntro));
      setDataSaverInput(Boolean(profile.dataSaverDefault));
    } else {
      setFirstNameInput('');
      setLastNameInput('');
      setDobInput('');
      setNameInput('');
      setUsernameInput('');
      setContactInput('');
      setPinInput('');
      setAvatarPhotoInput('');
      setCoverBannerInput('');
    }
    setPhotoError(null);
    setVipStats(getVipStats());
    setLikedClips(getLikedClipsList());
    setWatchMap(getWatchTimestamps());
    setReminders(getEpisodeReminders());
    void getOfflineDownloads().then(setOfflineItems);
  }, [isOpen, profile]);

  useEffect(() => {
    if (isOpen && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [isOpen, subView, profile?.id]);

  // 5-second auto-rotating backdrop slide on Desktop Split-Screen Login
  useEffect(() => {
    if (!isOpen || profile || topRatedSeries.length < 2) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % Math.min(6, topRatedSeries.length));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isOpen, profile, topRatedSeries.length]);

  useEffect(() => {
    const syncStats = () => setVipStats(getVipStats());
    const syncLiked = () => setLikedClips(getLikedClipsList());
    const syncTimestamps = () => setWatchMap(getWatchTimestamps());
    const syncOffline = () => void getOfflineDownloads().then(setOfflineItems);
    const syncTransfers = () =>
      setActiveTransfers(Object.fromEntries(getActiveOfflineTransfers().map((t) => [t.key, t])));
    const syncReminders = () => setReminders(getEpisodeReminders());
    const syncAppStorage = () => setStorageTick((t) => t + 1);
    const syncStorage = (e: StorageEvent) => {
      if (e.key === AUTO_SKIP_INTRO_STORAGE_KEY) {
        setAutoSkipIntroInput(getAutoSkipIntroPref());
      }
      setStorageTick((t) => t + 1);
    };

    window.addEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
    window.addEventListener(LIKED_CLIPS_UPDATED_EVENT, syncLiked);
    window.addEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
    window.addEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncOffline);
    window.addEventListener(OFFLINE_ACTIVE_PROGRESS_EVENT, syncTransfers);
    window.addEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncReminders);
    window.addEventListener(APP_STORAGE_UPDATED_EVENT, syncAppStorage);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
      window.removeEventListener(LIKED_CLIPS_UPDATED_EVENT, syncLiked);
      window.removeEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
      window.removeEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncOffline);
      window.removeEventListener(OFFLINE_ACTIVE_PROGRESS_EVENT, syncTransfers);
      window.removeEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncReminders);
      window.removeEventListener(APP_STORAGE_UPDATED_EVENT, syncAppStorage);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

  const storageBreakdown = useMemo(
    () => getAppStorageBreakdown(offlineItems),
    [offlineItems, storageTick]
  );

  const [screenTimeRange, setScreenTimeRange] = useState<ScreenTimeChartRange>('today');
  const [screenTimeTick, setScreenTimeTick] = useState(0);
  const [gamification, setGamification] = useState<GamificationState>(() => getGamificationState());

  useEffect(() => {
    const syncScreenTime = () => setScreenTimeTick((t) => t + 1);
    const syncGamification = () => setGamification(getGamificationState());
    syncGamification();
    window.addEventListener(SCREEN_TIME_UPDATED_EVENT, syncScreenTime);
    window.addEventListener(GAMIFICATION_UPDATED_EVENT, syncGamification);
    return () => {
      window.removeEventListener(SCREEN_TIME_UPDATED_EVENT, syncScreenTime);
      window.removeEventListener(GAMIFICATION_UPDATED_EVENT, syncGamification);
    };
  }, [isOpen]);

  const screenTimeStatus = useMemo(
    () => getScreenTimeStatus(profile?.id, profile?.dob),
    [profile?.id, profile?.dob, screenTimeTick, isOpen]
  );

  const screenTimeChart = useMemo(
    () => getScreenTimeChartData(profile?.id, screenTimeRange),
    [profile?.id, screenTimeRange, screenTimeTick, isOpen]
  );

  const screenTimeMaxMin = useMemo(
    () => Math.max(10, ...screenTimeChart.bars.map((b) => b.minutes)),
    [screenTimeChart.bars]
  );

  const handleRunCleanStorage = async (mode: 'cache' | 'full') => {
    setCleanStorageMode(mode);
    setCleanStorageBanner(null);
    setCleanSweepProgress(5);
    for (const step of [22, 46, 71, 90]) {
      await new Promise((r) => window.setTimeout(r, 120));
      setCleanSweepProgress(step);
    }
    const nextStats = await cleanAppStorage(mode);
    setOfflineItems(getOfflineDownloadsSync());
    setStorageTick((t) => t + 1);
    setCleanSweepProgress(100);
    setCleanStorageBanner(
      mode === 'full'
        ? `✅ Storage Cleaned! ${nextStats.freeGB.toFixed(2)} GB Free Space Available`
        : `✅ Stream Cache Freed! ${nextStats.freeGB.toFixed(2)} GB Free Space Remaining`
    );
  };

  useEffect(() => {
    if (!isOpen || subView !== 'reminders' || reminders.length === 0) return;
    const timer = window.setInterval(() => setCountdownNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, subView, reminders.length]);

  const dramaById = useMemo(() => {
    const map = new Map<string, DramaItem>();
    dramas.forEach((d) => map.set(d.id, d));
    return map;
  }, [dramas]);

  const watchHistoryItems = useMemo(() => {
    return Object.entries(watchMap)
      .map(([dramaId, entry]) => ({
        dramaId,
        drama: dramaById.get(dramaId),
        entry,
      }))
      .filter((item): item is { dramaId: string; drama: DramaItem; entry: WatchTimestampEntry } =>
        Boolean(item.drama)
      )
      .sort((a, b) => (b.entry.updatedAt || 0) - (a.entry.updatedAt || 0));
  }, [watchMap, dramaById]);

  const savedWatchlistDramas = useMemo(() => {
    return watchlistEntries
      .map((entry) => ({ entry, drama: dramaById.get(entry.dramaId) }))
      .filter((x): x is { entry: WatchlistEntry; drama: DramaItem } => Boolean(x.drama));
  }, [watchlistEntries, dramaById]);

  const handleSelectAppLanguage = (code: AppLanguageCode) => {
    setAppLang(code);
    setSavedAppLanguage(code);
    setIsLangPickerOpen(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleToggleInlineLangAccordion = () => {
    setIsLangPickerOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          langAccordionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 70);
      }
      return next;
    });
  };

  const handleRunFastSwUpdateCheck = async () => {
    setSwUpdateCheckState('checking');
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await Promise.race([
          navigator.serviceWorker.getRegistration(),
          new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 1000)),
        ]);
        if (reg) {
          await Promise.race([
            reg.update(),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ]);
          if (reg.waiting) {
            setSwUpdateCheckState('available');
            onOpenAppUpdate?.();
            return;
          }
        }
      }
    } catch {
      // fallback to prop state
    }
    if (hasAppUpdate) {
      setSwUpdateCheckState('available');
      onOpenAppUpdate?.();
    } else {
      setSwUpdateCheckState('latest');
    }
  };

  const handleToggleQuickDataSaver = () => {
    const nextVal = !dataSaverInput;
    setDataSaverInput(nextVal);
    if (profile) {
      const nextProfile: VipProfile = {
        ...profile,
        dataSaverDefault: nextVal,
        updatedAt: Date.now(),
      };
      saveVipProfile(nextProfile);
      onSaveProfile(nextProfile);
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const toggleNotificationsPref = () => {
    setNotificationsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(VIP_NOTIFS_PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const readRawImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const rawUrl = await readRawImageFile(file);
      setCropEditor({ mode: 'avatar', rawUrl, zoom: 1, panX: 0, panY: 0 });
    } catch {
      try {
        const compressed = await resizeImageFileToDataUrl(file);
        setCropEditor({ mode: 'avatar', rawUrl: compressed, zoom: 1, panX: 0, panY: 0 });
      } catch {
        setPhotoError('Could not load photo. Please choose a JPG, PNG, or WebP image.');
      }
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const rawUrl = await readRawImageFile(file);
      setCropEditor({ mode: 'cover', rawUrl, zoom: 1, panX: 0, panY: 0 });
    } catch {
      try {
        const compressed = await resizeCoverBannerToDataUrl(file);
        setCropEditor({ mode: 'cover', rawUrl: compressed, zoom: 1, panX: 0, panY: 0 });
      } catch {
        setPhotoError('Could not load cover banner. Please choose a JPG, PNG, or WebP image.');
      }
    }
  };

  const handleRemovePhoto = (target: 'avatar' | 'cover') => {
    if (target === 'avatar') {
      setAvatarPhotoInput('');
    } else {
      setCoverBannerInput('');
    }
    if (profile) {
      const updated: VipProfile = {
        ...profile,
        avatar: target === 'avatar' ? '' : avatarPhotoInput || profile.avatar,
        coverBannerUrl: target === 'cover' ? '' : coverBannerInput || profile.coverBannerUrl,
        updatedAt: Date.now(),
      };
      saveVipProfile(updated);
      onSaveProfile(updated);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
    }
  };

  const handleApplyCroppedPhoto = async () => {
    if (!cropEditor) return;
    const { mode, rawUrl, zoom, panX, panY } = cropEditor;
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load error'));
        el.src = rawUrl;
      });
      const outW = mode === 'avatar' ? 400 : 1280;
      const outH = mode === 'avatar' ? 400 : 720;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const natW = img.naturalWidth || img.width || outW;
      const natH = img.naturalHeight || img.height || outH;
      const coverScale = Math.max(outW / natW, outH / natH) * zoom;
      const drawW = natW * coverScale;
      const drawH = natH * coverScale;
      const maxOffsetX = Math.max(0, (drawW - outW) / 2);
      const maxOffsetY = Math.max(0, (drawH - outH) / 2);
      const dx = (outW - drawW) / 2 + (panX / 100) * Math.max(maxOffsetX, outW * 0.25);
      const dy = (outH - drawH) / 2 + (panY / 100) * Math.max(maxOffsetY, outH * 0.25);

      ctx.fillStyle = '#07070c';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);

      if (mode === 'avatar') {
        setAvatarPhotoInput(dataUrl);
      } else {
        setCoverBannerInput(dataUrl);
      }
      if (profile) {
        const updated: VipProfile = {
          ...profile,
          avatar: mode === 'avatar' ? dataUrl : profile.avatar,
          coverBannerUrl: mode === 'cover' ? dataUrl : profile.coverBannerUrl,
          updatedAt: Date.now(),
        };
        saveVipProfile(updated);
        onSaveProfile(updated);
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2000);
      }
      setCropEditor(null);
    } catch {
      setPhotoError('Unable to crop this image due to host CORS rules. Try uploading a local image.');
      setCropEditor(null);
    }
  };

  const matchedCoAdminForProfile = useMemo(() => {
    if (coAdminProfile && profile?.contact && coAdminProfile.email.toLowerCase() === profile.contact.trim().toLowerCase()) {
      return coAdminProfile;
    }
    if (adminRole === 'co_admin' && coAdminProfile) return coAdminProfile;
    const emailLower = (profile?.contact || '').trim().toLowerCase();
    const handleLower = (profile?.username || '').trim().toLowerCase();
    if (!emailLower && !handleLower) return null;
    const list = getLocalCoAdmins();
    return (
      list.find(
        (a) =>
          a.active &&
          ((emailLower && a.email.toLowerCase() === emailLower) ||
            (handleLower && a.username.toLowerCase() === handleLower))
      ) || null
    );
  }, [adminRole, coAdminProfile, profile?.contact, profile?.username]);

  const isOwnerProfile = Boolean(
    profile &&
      ((isAdminAuthenticated && adminRole === 'owner') ||
        isOwnerAdminEmail(profile.contact) ||
        profile.username?.trim().toLowerCase() === 'asiaflixprimeofficial')
  );

  const isCoAdminProfile = Boolean(profile && !isOwnerProfile && (matchedCoAdminForProfile || (isAdminAuthenticated && adminRole === 'co_admin')));

  const isOfficialAdminProfile = isOwnerProfile || isCoAdminProfile;

  const buildOfficialAdminProfile = (
    userId?: string,
    existingMeta?: VipProfile
  ): VipProfile => ({
    id: userId || existingMeta?.id || 'AFP-ADMIN-OFFICIAL',
    name: 'AsiaFlix Prime Official',
    username: 'asiaflixprimeofficial',
    dob: '2007-08-30',
    contact: ADMIN_EMAIL,
    pinOrPassword: '',
    avatar: existingMeta?.avatar || avatarPhotoInput || '',
    coverBannerUrl: existingMeta?.coverBannerUrl || coverBannerInput || '',
    defaultAudio: existingMeta?.defaultAudio || audioInput || 'Hindi Dubbed',
    preferredSubLang: existingMeta?.preferredSubLang || subLangInput || 'off',
    autoPlayNext: existingMeta?.autoPlayNext ?? autoPlayNextInput,
    autoSkipIntro: existingMeta?.autoSkipIntro ?? autoSkipIntroInput,
    dataSaverDefault: existingMeta?.dataSaverDefault ?? dataSaverInput,
    createdAt: existingMeta?.createdAt || Date.now(),
    updatedAt: Date.now(),
  });

  const buildCoAdminVipProfile = (
    coAdmin: CoAdminAccount,
    userId?: string,
    existingMeta?: VipProfile
  ): VipProfile => ({
    id: userId || existingMeta?.id || coAdmin.id,
    name: coAdmin.name,
    username: coAdmin.username,
    dob: existingMeta?.dob || '',
    contact: coAdmin.email,
    pinOrPassword: '',
    avatar: existingMeta?.avatar || avatarPhotoInput || '',
    coverBannerUrl: existingMeta?.coverBannerUrl || coverBannerInput || '',
    defaultAudio: existingMeta?.defaultAudio || audioInput || 'Hindi Dubbed',
    preferredSubLang: existingMeta?.preferredSubLang || subLangInput || 'off',
    autoPlayNext: existingMeta?.autoPlayNext ?? autoPlayNextInput,
    autoSkipIntro: existingMeta?.autoSkipIntro ?? autoSkipIntroInput,
    dataSaverDefault: existingMeta?.dataSaverDefault ?? dataSaverInput,
    createdAt: existingMeta?.createdAt || coAdmin.createdAt || Date.now(),
    updatedAt: Date.now(),
  });

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const identifier = contactInput.trim();
    const identLower = identifier.toLowerCase();
    const identUsername = identLower.replace(/^@+/, '');

    if (authMode === 'signin') {
      if (!identifier) {
        setAuthError('Please enter your Username or Email Address.');
        return;
      }
      if (!pinInput) {
        setAuthError('Please enter your Password.');
        return;
      }

      const mappedOwnerLogin =
        identUsername === 'asiaflixprimeofficial' ||
        identLower === ADMIN_EMAIL.toLowerCase() ||
        ADMIN_EMAILS.some((adm) => adm.toLowerCase() === identLower);

      // 1. Official Owner Admin Login via real Supabase Auth (zero hardcoded passwords)
      if (mappedOwnerLogin) {
        const targetAdminEmail =
          identUsername === 'asiaflixprimeofficial' ? ADMIN_EMAIL : identLower;
        const { user, isAdmin, adminRole: loginRole, coAdminProfile: loginCoAdmin, error } = await loginWithSupabaseAuth(
          targetAdminEmail,
          pinInput
        );
        if (error || !user || !isAdmin) {
          setAuthError(
            error ||
              'Authentication failed. Only verified Supabase Admin credentials are accepted.'
          );
          return;
        }
        let existingMeta: VipProfile | undefined;
        try {
          const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
          const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
          existingMeta = reg[ADMIN_EMAIL.toLowerCase()];
        } catch {
          existingMeta = undefined;
        }
        const adminProfile = buildOfficialAdminProfile(user.id, existingMeta);
        saveVipProfile(adminProfile);
        onSaveProfile(adminProfile);
        onAdminAuthSuccess?.(loginRole || 'owner', loginCoAdmin);
        void syncAppUserProfileToSupabase({
          userId: adminProfile.id,
          email: ADMIN_EMAIL,
          username: 'asiaflixprimeofficial',
          firstName: 'AsiaFlix Prime',
          lastName: 'Official',
          name: 'AsiaFlix Prime Official',
          dob: '2007-08-30',
          avatar: adminProfile.avatar,
          isInstalled: isAppInstalled,
          totalWatchMinutes: vipStats.totalMinutes,
        });
        void logUserInAppActivity({
          userId: adminProfile.id,
          activityType: 'sign_in',
          title: 'Official Admin Signed In',
          details: ADMIN_EMAIL,
        });
        if (forceGate) onClose();
        return;
      }

      // 1B. Registered Co-Admin Login (handle or email verified via Supabase Auth — zero hardcoded passwords)
      const coAdminsRegistry = await fetchCoAdminsFromSupabase().catch(() => getLocalCoAdmins());
      const matchedCoAdmin = coAdminsRegistry.find(
        (a) =>
          a.active &&
          (a.email.toLowerCase() === identLower || a.username.toLowerCase() === identUsername)
      );
      if (matchedCoAdmin) {
        const { user, isAdmin, adminRole: loginRole, coAdminProfile: loginCoAdmin, error } = await loginWithSupabaseAuth(
          matchedCoAdmin.email,
          pinInput
        );
        if (error || !user || !isAdmin) {
          setAuthError(
            error ||
              'Authentication failed. Ensure this Co-Admin email & password exist in Supabase Authentication.'
          );
          return;
        }
        let existingMeta: VipProfile | undefined;
        try {
          const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
          const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
          existingMeta = reg[matchedCoAdmin.email.toLowerCase()];
        } catch {
          existingMeta = undefined;
        }
        const resolvedCo = loginCoAdmin || matchedCoAdmin;
        const coProfile = buildCoAdminVipProfile(resolvedCo, user.id, existingMeta);
        saveVipProfile(coProfile);
        onSaveProfile(coProfile);
        onAdminAuthSuccess?.(loginRole || 'co_admin', resolvedCo);
        void syncAppUserProfileToSupabase({
          userId: coProfile.id,
          email: resolvedCo.email,
          username: resolvedCo.username,
          name: resolvedCo.name,
          avatar: coProfile.avatar,
          isInstalled: isAppInstalled,
          totalWatchMinutes: vipStats.totalMinutes,
        });
        void logUserInAppActivity({
          userId: coProfile.id,
          activityType: 'sign_in',
          title: `${resolvedCo.roleLabel} Signed In`,
          details: resolvedCo.email,
        });
        if (forceGate) onClose();
        return;
      }

      // 2. Standard User Sign In (local registered users or Supabase Auth)
      const registeredUsers = loadRegisteredUsers();
      const matchedRegistered = registeredUsers.find(
        (u) =>
          u.email.toLowerCase() === identLower ||
          u.username.toLowerCase() === identUsername
      );

      if (matchedRegistered) {
        if (matchedRegistered.passwordHash) {
          const computedHash = await hashPasswordSalted(pinInput, matchedRegistered.passwordSalt);
          if (computedHash !== matchedRegistered.passwordHash) {
            setAuthError('Incorrect password. Tap "Forgot Password?" or try again.');
            return;
          }
        }
        let existingMeta: VipProfile | undefined;
        try {
          const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
          const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
          existingMeta = reg[matchedRegistered.email.toLowerCase()];
        } catch {
          existingMeta = undefined;
        }
        const signedProfile: VipProfile = {
          id: matchedRegistered.id,
          name: matchedRegistered.name,
          username: matchedRegistered.username,
          dob: matchedRegistered.dob || existingMeta?.dob || '',
          contact: matchedRegistered.email,
          pinOrPassword: '',
          avatar: existingMeta?.avatar || matchedRegistered.avatar || avatarPhotoInput || '',
          coverBannerUrl:
            existingMeta?.coverBannerUrl || matchedRegistered.coverBannerUrl || coverBannerInput || '',
          defaultAudio: existingMeta?.defaultAudio || audioInput,
          preferredSubLang: existingMeta?.preferredSubLang || subLangInput,
          autoPlayNext: existingMeta?.autoPlayNext ?? autoPlayNextInput,
          autoSkipIntro: existingMeta?.autoSkipIntro ?? autoSkipIntroInput,
          dataSaverDefault: existingMeta?.dataSaverDefault ?? dataSaverInput,
          createdAt: matchedRegistered.createdAt,
          updatedAt: Date.now(),
        };
        saveVipProfile(signedProfile);
        onSaveProfile(signedProfile);
        void syncAppUserProfileToSupabase({
          userId: signedProfile.id,
          email: signedProfile.contact,
          username: signedProfile.username,
          firstName: matchedRegistered.firstName,
          lastName: matchedRegistered.lastName,
          name: signedProfile.name,
          dob: signedProfile.dob,
          avatar: signedProfile.avatar,
          isInstalled: isAppInstalled,
          totalWatchMinutes: vipStats.totalMinutes,
        });
        void logUserInAppActivity({
          userId: signedProfile.id,
          activityType: 'sign_in',
          title: 'Member Signed In',
          details: signedProfile.contact || signedProfile.username,
        });
        if (forceGate) onClose();
        return;
      }

      // Legacy fallback lookup in VIP_ACCOUNTS_REGISTRY_KEY
      try {
        const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
        const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
        const existing =
          reg[identLower] ||
          Object.values(reg).find((p) => (p.username || '').toLowerCase() === identUsername);
        if (existing) {
          if (existing.pinOrPassword && existing.pinOrPassword !== pinInput) {
            setAuthError('Incorrect password. Tap "Forgot Password?" or try again.');
            return;
          }
          const updatedExisting = { ...existing, pinOrPassword: '', updatedAt: Date.now() };
          saveVipProfile(updatedExisting);
          onSaveProfile(updatedExisting);
          void syncAppUserProfileToSupabase({
            userId: updatedExisting.id,
            email: updatedExisting.contact,
            username: updatedExisting.username,
            name: updatedExisting.name,
            dob: updatedExisting.dob,
            avatar: updatedExisting.avatar,
            isInstalled: isAppInstalled,
            totalWatchMinutes: vipStats.totalMinutes,
          });
          void logUserInAppActivity({
            userId: updatedExisting.id,
            activityType: 'sign_in',
            title: 'Member Signed In',
            details: updatedExisting.contact || updatedExisting.username,
          });
          if (forceGate) onClose();
          return;
        }
      } catch {
        // ignore registry lookup failure
      }

      // Fallback Supabase email+password sign-in for cross-device accounts
      if (identLower.includes('@')) {
        const { user, isAdmin, adminRole: loginRole, coAdminProfile: loginCoAdmin, error } = await loginWithSupabaseAuth(identLower, pinInput);
        if (user && !error) {
          if (isAdmin) {
            const adminProfile =
              loginRole === 'co_admin' && loginCoAdmin
                ? buildCoAdminVipProfile(loginCoAdmin, user.id)
                : buildOfficialAdminProfile(user.id);
            saveVipProfile(adminProfile);
            onSaveProfile(adminProfile);
            onAdminAuthSuccess?.(loginRole || 'owner', loginCoAdmin);
            void syncAppUserProfileToSupabase({
              userId: adminProfile.id,
              email: adminProfile.contact,
              username: adminProfile.username || 'member',
              firstName: loginRole === 'co_admin' ? adminProfile.name : 'AsiaFlix Prime',
              lastName: loginRole === 'co_admin' ? '' : 'Official',
              name: adminProfile.name,
              dob: adminProfile.dob || '',
              avatar: adminProfile.avatar,
              isInstalled: isAppInstalled,
              totalWatchMinutes: vipStats.totalMinutes,
            });
            void logUserInAppActivity({
              userId: adminProfile.id,
              activityType: 'sign_in',
              title: loginRole === 'co_admin' ? `${loginCoAdmin?.roleLabel || 'Co-Admin'} Signed In` : 'Official Admin Signed In',
              details: adminProfile.contact,
            });
            if (forceGate) onClose();
            return;
          }
          const emailHandle = identLower.split('@')[0] || 'member';
          const sbProfile: VipProfile = {
            id: user.id,
            name: emailHandle,
            username: emailHandle,
            dob: '',
            contact: identLower,
            pinOrPassword: '',
            avatar: '',
            coverBannerUrl: '',
            defaultAudio: audioInput,
            preferredSubLang: subLangInput,
            autoPlayNext: autoPlayNextInput,
            autoSkipIntro: autoSkipIntroInput,
            dataSaverDefault: dataSaverInput,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          saveVipProfile(sbProfile);
          onSaveProfile(sbProfile);
          void syncAppUserProfileToSupabase({
            userId: sbProfile.id,
            email: sbProfile.contact,
            username: sbProfile.username,
            name: sbProfile.name,
            isInstalled: isAppInstalled,
            totalWatchMinutes: vipStats.totalMinutes,
          });
          void logUserInAppActivity({
            userId: sbProfile.id,
            activityType: 'sign_in',
            title: 'Member Signed In',
            details: sbProfile.contact,
          });
          if (forceGate) onClose();
          return;
        }
      }

      // 3. Demo Account Fallback via /api/demo-auth (12h temporary viewer accounts with strict 1 Phone + 1 Desktop slot limit)
      if (identLower.includes('@') && pinInput) {
        try {
          const demoResp = await fetch('/api/demo-auth', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'login',
              email: identLower,
              password: pinInput,
              deviceId: getPersistentDeviceId(),
              deviceType: detectClientDeviceType(),
            }),
          });
          const demoData = (await demoResp.json().catch(() => null)) as {
            ok?: boolean;
            code?: string;
            error?: string;
            token?: string;
            email?: string;
            note?: string;
            expiresAt?: number;
            deviceId?: string;
            deviceType?: 'mobile' | 'desktop';
          } | null;

          if (demoResp.ok && demoData?.ok && demoData.token && demoData.expiresAt) {
            const session: DemoSessionState = {
              email: demoData.email || identLower,
              token: demoData.token,
              expiresAt: demoData.expiresAt,
              note: demoData.note || '',
              deviceId: demoData.deviceId || getPersistentDeviceId(),
              deviceType: demoData.deviceType || detectClientDeviceType(),
            };
            saveDemoSession(session);
            onDemoAuthenticated?.(session);
            const demoProfile: VipProfile = {
              id: `demo_${session.email}`,
              name: session.note?.trim() || 'Demo Viewer',
              username: session.email.split('@')[0] || 'demo',
              contact: session.email,
              pinOrPassword: '',
              avatar: '',
              coverBannerUrl: '',
              defaultAudio: audioInput,
              preferredSubLang: subLangInput,
              autoPlayNext: autoPlayNextInput,
              autoSkipIntro: autoSkipIntroInput,
              dataSaverDefault: dataSaverInput,
              isDemo: true,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
            saveVipProfile(demoProfile);
            onSaveProfile(demoProfile);
            onClose();
            return;
          }

          if (
            demoResp.status === 403 ||
            demoData?.code === 'DEMO_EXPIRED' ||
            demoData?.code === 'DEVICE_LIMIT_MOBILE' ||
            demoData?.code === 'DEVICE_LIMIT_DESKTOP' ||
            demoData?.code === 'DEVICE_TYPE_SPOOFED'
          ) {
            setAuthError(demoData?.error || 'Demo account access denied.');
            return;
          }
        } catch {
          // Network or local dev without CF functions; fall through to standard error message
        }
      }

      setAuthError('No account found with that Username or Email. Please Sign Up first.');
      return;
    }

    // SIGN UP FLOW (Full 7-Field Validation + Salted SHA-256 + Captcha)
    const cleanFirst = firstNameInput.trim();
    const cleanLast = lastNameInput.trim();
    const cleanHandle = usernameInput.trim().replace(/^@+/, '').replace(/\s+/g, '');
    const cleanDob = dobInput.trim();
    const cleanEmail = identifier.toLowerCase();
    const cleanPassword = pinInput;

    if (cleanFirst.length < 1 || cleanLast.length < 1) {
      setAuthError('Please enter both your First Name and Last Name.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,24}$/.test(cleanHandle)) {
      setAuthError('Username must be 3–24 characters (letters, numbers, dot, underscore, or dash).');
      return;
    }
    if (!cleanDob) {
      setAuthError('Please select your Date of Birth.');
      return;
    }
    const birthDate = new Date(`${cleanDob}T00:00:00`);
    if (Number.isNaN(birthDate.getTime())) {
      setAuthError('Please select a valid Date of Birth.');
      return;
    }
    const todayNow = new Date();
    let ageYears = todayNow.getFullYear() - birthDate.getFullYear();
    const monthDiff = todayNow.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && todayNow.getDate() < birthDate.getDate())) {
      ageYears -= 1;
    }
    if (ageYears < 15) {
      setAuthError('🔞 Age Restriction: You must be at least 15 years old to create an AsiaFlix Prime profile.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Please enter a valid Email (Gmail) address.');
      return;
    }
    if (cleanPassword.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }
    if (captchaInput.trim().toUpperCase() !== captchaCode.toUpperCase()) {
      setAuthError('Captcha code did not match. Please enter the new verification code.');
      setCaptchaCode(generateCaptchaCode());
      setCaptchaInput('');
      return;
    }

    if (
      ADMIN_EMAILS.some((adm) => adm.toLowerCase() === cleanEmail) ||
      cleanHandle.toLowerCase() === 'asiaflixprimeofficial'
    ) {
      setAuthError('This reserved Official identity can only be accessed via Sign In.');
      return;
    }

    const existingUsers = loadRegisteredUsers();
    if (existingUsers.some((u) => u.email.toLowerCase() === cleanEmail)) {
      setAuthError('An account with this Email already exists. Please Sign In.');
      return;
    }
    if (existingUsers.some((u) => u.username.toLowerCase() === cleanHandle.toLowerCase())) {
      setAuthError(`Username "@${cleanHandle}" is already taken. Please choose another.`);
      return;
    }

    try {
      const signupQuota = await checkAndRecordDailyDeviceSignup(cleanEmail);
      if (!signupQuota.allowed) {
        setAuthError(
          signupQuota.error ||
            'Daily device account limit (2/2) reached. Please sign in to an existing account or try tomorrow.'
        );
        return;
      }
    } catch {
      // Fail-safe so restricted browsers never crash
    }

    const fullName = `${cleanFirst} ${cleanLast}`.trim();
    const salt = generateSaltHex();
    const passwordHash = await hashPasswordSalted(cleanPassword, salt);
    const now = Date.now();
    const newId = `AFP-${Math.floor(100000 + Math.random() * 900000)}`;

    upsertRegisteredUser({
      id: newId,
      firstName: cleanFirst,
      lastName: cleanLast,
      name: fullName,
      username: cleanHandle,
      dob: cleanDob,
      email: cleanEmail,
      passwordSalt: salt,
      passwordHash,
      avatar: avatarPhotoInput,
      coverBannerUrl: coverBannerInput,
      createdAt: now,
      updatedAt: now,
    });

    const nextProfile: VipProfile = {
      id: newId,
      name: fullName,
      username: cleanHandle,
      dob: cleanDob,
      contact: cleanEmail,
      pinOrPassword: '',
      avatar: avatarPhotoInput,
      coverBannerUrl: coverBannerInput,
      defaultAudio: audioInput,
      preferredSubLang: subLangInput,
      autoPlayNext: autoPlayNextInput,
      autoSkipIntro: autoSkipIntroInput,
      dataSaverDefault: dataSaverInput,
      createdAt: now,
      updatedAt: now,
    };
    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    void syncAppUserProfileToSupabase({
      userId: nextProfile.id,
      email: cleanEmail,
      username: cleanHandle,
      firstName: cleanFirst,
      lastName: cleanLast,
      name: fullName,
      dob: cleanDob,
      avatar: nextProfile.avatar,
      isInstalled: isAppInstalled,
      totalWatchMinutes: vipStats.totalMinutes,
    });
    void logUserInAppActivity({
      userId: nextProfile.id,
      activityType: 'sign_in',
      title: 'New Member Signed Up',
      details: cleanEmail,
    });
    if (forceGate) onClose();
  };

  const completeGoogleSignIn = (name: string, email: string, avatar?: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (ADMIN_EMAILS.some((adm) => adm.toLowerCase() === cleanEmail)) {
      setGoogleSheetError('Official Admin accounts must sign in with password.');
      return;
    }
    const cleanHandle =
      cleanEmail.split('@')[0]?.replace(/[^a-z0-9._-]+/gi, '') ||
      cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.') ||
      'member';

    const registeredUsers = loadRegisteredUsers();
    const matchedRegistered = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);

    let existing: VipProfile | undefined;
    try {
      const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
      const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
      existing = reg[cleanEmail];
    } catch {
      existing = undefined;
    }

    const now = Date.now();
    const resolvedId = matchedRegistered?.id || existing?.id || `AFP-${Math.floor(100000 + Math.random() * 900000)}`;
    const resolvedName = matchedRegistered?.name || existing?.name || cleanName;
    const resolvedUsername = matchedRegistered?.username || existing?.username || cleanHandle;
    const resolvedAvatar = avatar || existing?.avatar || matchedRegistered?.avatar || avatarPhotoInput || '';
    const resolvedCover = existing?.coverBannerUrl || matchedRegistered?.coverBannerUrl || coverBannerInput || '';

    if (!matchedRegistered) {
      const parts = resolvedName.split(/\s+/);
      upsertRegisteredUser({
        id: resolvedId,
        firstName: parts[0] || resolvedName,
        lastName: parts.slice(1).join(' ') || 'Member',
        name: resolvedName,
        username: resolvedUsername,
        dob: '',
        email: cleanEmail,
        passwordSalt: '',
        passwordHash: '',
        avatar: resolvedAvatar,
        coverBannerUrl: resolvedCover,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
    }

    const nextProfile: VipProfile = {
      ...(existing || {}),
      id: resolvedId,
      name: resolvedName,
      username: resolvedUsername,
      dob: matchedRegistered?.dob || existing?.dob || '',
      contact: cleanEmail,
      pinOrPassword: '',
      avatar: resolvedAvatar,
      coverBannerUrl: resolvedCover,
      defaultAudio: existing?.defaultAudio || 'Hindi Dubbed',
      preferredSubLang: existing?.preferredSubLang || 'off',
      autoPlayNext: existing?.autoPlayNext !== false,
      autoSkipIntro: existing?.autoSkipIntro ?? getAutoSkipIntroPref(false),
      dataSaverDefault: Boolean(existing?.dataSaverDefault),
      createdAt: matchedRegistered?.createdAt || existing?.createdAt || now,
      updatedAt: now,
    };
    saveGoogleAccountToDevice({ email: cleanEmail, name: resolvedName, avatar: nextProfile.avatar });
    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    void syncAppUserProfileToSupabase({
      userId: nextProfile.id,
      email: cleanEmail,
      username: nextProfile.username,
      name: resolvedName,
      dob: nextProfile.dob,
      avatar: nextProfile.avatar,
      isInstalled: isAppInstalled,
      totalWatchMinutes: vipStats.totalMinutes,
    });
    void logUserInAppActivity({
      userId: nextProfile.id,
      activityType: 'sign_in',
      title: 'Signed In with Google',
      details: cleanEmail,
    });
    setIsGoogleSheetOpen(false);
    if (forceGate) onClose();
  };

  const handleOpenGoogleAuthFlow = async () => {
    setGoogleSheetError(null);
    const nativeBridge = (window as unknown as {
      AsiaFlixNative?: { openGoogleAuth?: (url: string) => void };
    }).AsiaFlixNative;
    const isNativeApk = Boolean(nativeBridge && typeof nativeBridge.openGoogleAuth === 'function');
    const redirectTo = isNativeApk
      ? 'asiaflixprime://auth-callback'
      : typeof window !== 'undefined'
      ? window.location.origin
      : 'https://asiaflixprime.pages.dev';

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: isNativeApk,
        },
      });
      if (error) {
        setGoogleSheetError(error.message || 'Google Sign-In failed. Please try again.');
        setIsGoogleSheetOpen(true);
        return;
      }
      if (isNativeApk && data?.url) {
        nativeBridge!.openGoogleAuth!(data.url);
      }
    } catch (err: any) {
      setGoogleSheetError(err?.message || 'Unable to start Google Sign-In.');
      setIsGoogleSheetOpen(true);
    }
  };

  const handleGoogleSheetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGoogleSheetError(null);
    const cleanName = googleNameInput.trim();
    const cleanEmail = googleEmailInput.trim();
    if (cleanName.length < 2) {
      setGoogleSheetError('Please enter your real full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setGoogleSheetError('Please enter a valid Google / Gmail email address.');
      return;
    }
    completeGoogleSignIn(cleanName, cleanEmail, avatarPhotoInput);
  };

  const handleSaveHubSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!profile) return;
    const cleanName = nameInput.trim() || profile.name;
    const cleanHandle =
      usernameInput.trim().replace(/^@+/, '') ||
      profile.username ||
      cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') ||
      'member';
    const cleanEmail = contactInput.trim().toLowerCase();
    const nextProfile: VipProfile = {
      ...profile,
      name: cleanName,
      username: cleanHandle,
      dob: profile.dob || dobInput.trim() || '',
      contact: cleanEmail,
      pinOrPassword: '',
      avatar: avatarPhotoInput,
      coverBannerUrl: coverBannerInput,
      defaultAudio: audioInput,
      preferredSubLang: subLangInput,
      autoPlayNext: autoPlayNextInput,
      autoSkipIntro: autoSkipIntroInput,
      dataSaverDefault: dataSaverInput,
      updatedAt: Date.now(),
    };

    // Sync edits & optional new password hash into asiaflix_registered_users
    const registered = loadRegisteredUsers();
    const existingRec = registered.find(
      (u) =>
        u.id === profile.id ||
        u.email.toLowerCase() === (profile.contact || '').toLowerCase()
    );
    let nextSalt = existingRec?.passwordSalt || '';
    let nextHash = existingRec?.passwordHash || '';
    if (pinInput.trim()) {
      nextSalt = generateSaltHex();
      nextHash = await hashPasswordSalted(pinInput.trim(), nextSalt);
    }
    const nameParts = cleanName.split(/\s+/);
    upsertRegisteredUser({
      id: existingRec?.id || profile.id,
      firstName: nameParts[0] || cleanName,
      lastName: nameParts.slice(1).join(' ') || existingRec?.lastName || 'Member',
      name: cleanName,
      username: cleanHandle,
      dob: existingRec?.dob || '',
      email: cleanEmail || existingRec?.email || `${cleanHandle}@asiaflix.local`,
      passwordSalt: nextSalt,
      passwordHash: nextHash,
      avatar: nextProfile.avatar,
      coverBannerUrl: nextProfile.coverBannerUrl,
      createdAt: existingRec?.createdAt || profile.createdAt,
      updatedAt: Date.now(),
    });

    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    void syncAppUserProfileToSupabase({
      userId: nextProfile.id,
      email: nextProfile.contact,
      username: nextProfile.username,
      firstName: nameParts[0] || cleanName,
      lastName: nameParts.slice(1).join(' ') || existingRec?.lastName || 'Member',
      name: cleanName,
      dob: nextProfile.dob,
      avatar: nextProfile.avatar,
      isInstalled: isAppInstalled,
      totalWatchMinutes: vipStats.totalMinutes,
    });
    setPinInput('');
    setSubView('main');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleClearHistory = () => {
    try {
      localStorage.removeItem(WATCH_TIMESTAMPS_STORAGE_KEY);
      setWatchMap({});
      window.dispatchEvent(new CustomEvent(TIMESTAMPS_UPDATED_EVENT));
    } catch {
      // ignore
    }
  };

  const handleRemoveHistoryItem = (dramaId: string) => {
    const next = removeWatchTimestampItem(dramaId);
    setWatchMap(next);
  };

  const handleDeleteOffline = async (key: string) => {
    const updated = await deleteOfflineDownload(key);
    setOfflineItems(updated);
  };

  const closeOfflinePlayer = () => {
    if (offlineHideControlsTimerRef.current) {
      window.clearTimeout(offlineHideControlsTimerRef.current);
      offlineHideControlsTimerRef.current = null;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    setOfflinePlayerState((prev) => {
      if (prev?.videoUrl?.startsWith('blob:')) {
        try { URL.revokeObjectURL(prev.videoUrl); } catch {}
      }
      if (prev?.audioUrl?.startsWith('blob:')) {
        try { URL.revokeObjectURL(prev.audioUrl); } catch {}
      }
      if (prev?.subUrl?.startsWith('blob:')) {
        try { URL.revokeObjectURL(prev.subUrl); } catch {}
      }
      return null;
    });
    setOfflineIsPlaying(false);
    setOfflineCurrentTime(0);
    setOfflineDuration(0);
    setOfflineSpeed(1);
    setOfflineSpeedMenuOpen(false);
    setOfflineShowControls(true);
    setOfflineIsFullscreen(false);
  };

  const scheduleOfflineControlsHide = (playingNow: boolean) => {
    if (offlineHideControlsTimerRef.current) {
      window.clearTimeout(offlineHideControlsTimerRef.current);
      offlineHideControlsTimerRef.current = null;
    }
    if (playingNow) {
      offlineHideControlsTimerRef.current = window.setTimeout(() => {
        setOfflineShowControls(false);
        setOfflineSpeedMenuOpen(false);
      }, 3000);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setOfflineIsFullscreen(Boolean(document.fullscreenElement && offlineStageRef.current && document.fullscreenElement === offlineStageRef.current));
      if (!document.fullscreenElement) {
        try { (window as any).AsiaFlixNative?.exitLandscape?.(); } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (offlineHideControlsTimerRef.current) {
        window.clearTimeout(offlineHideControlsTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const active = Boolean(offlinePlayerState && offlineIsPlaying);
    try {
      (window as any).AsiaFlixNative?.setVideoPlaying?.(active);
    } catch {}
    return () => {
      try {
        (window as any).AsiaFlixNative?.setVideoPlaying?.(false);
      } catch {}
    };
  }, [offlinePlayerState, offlineIsPlaying]);

  const handlePlayOfflineVaultItem = async (item: OfflineVaultItem) => {
    const normalizedTitle = (item.dramaTitle || '').trim().toLowerCase();
    const matchedDrama =
      dramaById.get(item.dramaId) ||
      dramas.find(
        (d) =>
          d.id === item.dramaId ||
          (normalizedTitle && d.title.trim().toLowerCase() === normalizedTitle)
      );

    const trackAudio = (item.track || 'Hindi Dubbed') as AudioType;
    const targetDrama: DramaItem = matchedDrama || {
      id: item.dramaId,
      title: item.dramaTitle,
      poster: item.poster,
      backdrop: item.poster,
      category: 'K-Drama',
      releaseYear: new Date().getFullYear(),
      status: 'Completed (Full Series)',
      rating: 9.0,
      synopsis: 'Saved in your AsiaFlix Prime Offline Vault for instant playback.',
      cast: [],
      tags: ['Offline Vault'],
      scheduleInfo: 'Offline Vault',
      isFeatured: false,
      isTrending: false,
      totalEpisodes: Math.max(1, Number(item.epNum) || 1),
      qualityBadge: item.quality || '1080p FHD',
      telegramUrl: '',
      availableAudios: [trackAudio],
      defaultAudio: trackAudio,
      episodes: [
        {
          id: item.key,
          episodeNumber: item.epNum,
          title: `Episode ${item.epNum}`,
          audio: trackAudio,
          telegramUrl: '',
          streamLink: item.cachedVideoUrl,
        },
      ],
    };

    onClose();
    onOpenDrama(targetDrama, item.epNum, trackAudio);
  };

  const handleSignOutClick = () => {
    void signOutFromSupabase();
    clearVipProfile({ clearPersistentBackup: true });
    onSignOut?.();
    setSubView('main');
  };

  const handleStartDeleteAccountFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || deleteCountdownStep !== null) return;
    setDeleteError(null);

    const enteredEmail = deleteEmailInput.trim().toLowerCase();
    if (!enteredEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enteredEmail)) {
      setDeleteError('Please enter your registered Gmail / Email address.');
      return;
    }

    const activeEmail = (profile.contact || '').trim().toLowerCase();
    if (activeEmail && enteredEmail !== activeEmail) {
      setDeleteError('Entered email does not match your signed-in account email.');
      return;
    }

    const registered = loadRegisteredUsers();
    const matchedReg = registered.find(
      (u) => u.id === profile.id || u.email.toLowerCase() === enteredEmail
    );

    if (matchedReg?.passwordHash) {
      if (!deletePasswordInput) {
        setDeleteError('Please enter your account password to confirm deletion.');
        return;
      }
      const computed = await hashPasswordSalted(deletePasswordInput, matchedReg.passwordSalt);
      if (computed !== matchedReg.passwordHash) {
        setDeleteError('Incorrect password. Please verify your password and try again.');
        return;
      }
    } else {
      try {
        const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
        const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
        const legacyRec = reg[enteredEmail];
        if (legacyRec?.pinOrPassword && legacyRec.pinOrPassword !== deletePasswordInput) {
          setDeleteError('Incorrect password. Please verify your password and try again.');
          return;
        }
      } catch {
        // ignore
      }
    }

    if (!deleteConfirmChecked) {
      setDeleteError('Please check "Confirm you want to permanently delete your account".');
      return;
    }

    // 1 to 10 Countdown Progress Ring over 3.5 seconds (350ms per step)
    setDeleteSuccessDone(false);
    setDeleteCountdownStep(1);
    for (let step = 2; step <= 10; step += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      setDeleteCountdownStep(step);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 350));

    // Delete account records from localStorage
    const remaining = loadRegisteredUsers().filter(
      (u) => u.id !== profile.id && u.email.toLowerCase() !== enteredEmail
    );
    saveRegisteredUsers(remaining);

    try {
      const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
      if (regRaw) {
        const reg = JSON.parse(regRaw) as Record<string, VipProfile>;
        delete reg[enteredEmail];
        if (activeEmail) delete reg[activeEmail];
        localStorage.setItem(VIP_ACCOUNTS_REGISTRY_KEY, JSON.stringify(reg));
      }
    } catch {
      // ignore
    }

    try {
      const remainingGoogle = loadSavedGoogleAccounts().filter(
        (g) => g.email.toLowerCase() !== enteredEmail
      );
      localStorage.setItem(VIP_GOOGLE_ACCOUNTS_KEY, JSON.stringify(remainingGoogle));
    } catch {
      // ignore
    }

    setDeleteSuccessDone(true);
    await new Promise((resolve) => window.setTimeout(resolve, 1100));

    clearVipProfile();
    onSignOut?.();
    setIsDeleteModalOpen(false);
    setDeleteCountdownStep(null);
    setDeleteSuccessDone(false);
    setDeleteEmailInput('');
    setDeletePasswordInput('');
    setDeleteConfirmChecked(false);
    setFirstNameInput('');
    setLastNameInput('');
    setUsernameInput('');
    setDobInput('');
    setContactInput('');
    setPinInput('');
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
    setAuthError(null);
    setAuthMode('signup');
    setDesktopShowSignInForm(true);
    setSubView('main');
  };

  if (!isOpen) return null;

  const isValidPhoto = (val?: string) =>
    Boolean(val && (val.startsWith('data:image/') || /^https?:\/\//i.test(val)));

  // ============================================================
  // SCREEN A: DESKTOP SPLIT-SCREEN + MOBILE COLLAGE LOGIN / SIGN-UP
  // ============================================================
  if (!profile) {
    const rotatingBackdropDrama =
      topRatedSeries[heroSlideIdx % Math.max(1, topRatedSeries.length)] || topRatedSeries[0];
    const tiltedDesktopPosters = topRatedSeries.slice(0, 5);

    const screenAContent = (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome Back - AsiaFlix Prime"
        onWheel={(e) => e.stopPropagation()}
        className="fixed inset-0 z-[99999] bg-[#050509] overflow-y-auto overscroll-contain touch-pan-y pb-28 lg:pb-0"
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoFileChange}
          className="hidden"
        />

        {/* Real Google OAuth Status / Retry Sheet (no fake manual Gmail form) */}
        {isGoogleSheetOpen && (
          <div
            onClick={() => setIsGoogleSheetOpen(false)}
            className="fixed inset-0 z-[130] bg-black/80 max-md:bg-[#07080f] backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#0b0c14] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-6 space-y-4 text-center"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-left">
                  <span className="w-8 h-8 rounded-full bg-white text-black font-black text-base flex items-center justify-center shadow">
                    G
                  </span>
                  <div>
                    <h3 className="text-base font-black text-white">Sign in with Google</h3>
                    <p className="text-[11px] text-zinc-400">Official OAuth Verification</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGoogleSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {googleSheetError && (
                <p className="text-xs font-bold text-[#ff4d6d] bg-red-500/10 border border-red-400/30 rounded-xl p-3">
                  {googleSheetError}
                </p>
              )}
              <button
                type="button"
                onClick={() => void handleOpenGoogleAuthFlow()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] text-white text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.45)] cursor-pointer"
              >
                Retry Google Sign-In
              </button>
            </div>
          </div>
        )}

        {/* ==================== DESKTOP / LAPTOP SPLIT-SCREEN LOGIN (lg+) ==================== */}
        <div className="hidden lg:flex min-h-screen w-full flex-col bg-[#050509]">
          {/* Desktop Top Navigation Bar */}
          <header className="relative z-30 h-16 px-8 border-b border-white/10 bg-[#050509]/85 max-md:bg-[#090b14] backdrop-blur-xl flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <img
                src={transparentLogoSrc}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{
                  filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 14px rgba(255,42,133,0.75))',
                  mixBlendMode: 'screen',
                  background: 'transparent',
                }}
                className="w-10 h-10 object-contain"
              />
              <div className="flex items-baseline gap-1 text-xl font-black tracking-tight">
                <span className="text-white">AsiaFlix</span>
                <span className="bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] bg-clip-text text-transparent">
                  Prime
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {!forceGate && onOpenSearch && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSearch();
                  }}
                  className="w-9 h-9 rounded-full bg-[#0b0c14] border border-white/12 hover:border-[#ff1e56]/50 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Search Catalog"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}
              {!forceGate && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSupport) {
                      onClose();
                      onOpenSupport();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0b0c14] border border-white/12 hover:border-[#ff1e56]/50 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#ff7a00]" />
                  <span>Help</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSelectAppLanguage(appLang === 'hi' ? 'en' : 'hi')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0b0c14] border border-white/12 hover:border-[#ff1e56]/50 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>{appLang === 'hi' ? 'हिंदी' : 'English'}</span>
              </button>
            </div>
          </header>

          {/* Split Body: Left 56% Dynamic Rotating Posters Hero | Right 44% Auth Panel */}
          <div className="flex-1 flex min-h-0">
            {/* Left Cinema Showcase */}
            <div className="relative w-[56%] overflow-hidden p-12 flex flex-col justify-between">
              {rotatingBackdropDrama && (
                <img
                  key={rotatingBackdropDrama.id}
                  src={rotatingBackdropDrama.backdrop || rotatingBackdropDrama.poster}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-50 scale-105 transition-all duration-1000"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-[#050509] via-[#050509]/80 to-[#050509]/95" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050509] via-transparent to-[#050509]/70" />

              {/* Tilted Top-Rated Posters Collage */}
              <div className="relative z-10 flex items-center gap-4 pt-2">
                {tiltedDesktopPosters.map((d, idx) => (
                  <div
                    key={`desk-tilt-${d.id}-${idx}`}
                    style={{
                      transform: `rotate(${idx % 2 === 0 ? -4 : 4}deg) translateY(${idx === 2 ? -8 : 0}px)`,
                    }}
                    className={`w-28 xl:w-32 aspect-[2/3] rounded-2xl overflow-hidden border transition-all duration-700 shadow-2xl ${
                      idx === heroSlideIdx % Math.max(1, tiltedDesktopPosters.length)
                        ? 'border-[#ff1e56] shadow-[0_0_25px_rgba(255,30,86,0.55)] scale-105'
                        : 'border-white/15 opacity-80'
                    }`}
                  >
                    <img
                      src={d.poster}
                      alt={d.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>

              {/* Left Hero Headline + Features */}
              <div className="relative z-10 max-w-xl space-y-6 py-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e50914]/20 border border-[#ff1e56]/40 text-pink-200 text-xs font-black tracking-wide">
                  <Sparkles className="w-3.5 h-3.5 text-[#ff7a00]" />
                  <span>ASIAFLIX PRIME VIP CINEMA</span>
                </div>
                <div className="space-y-2">
                  <h1 className="text-4xl xl:text-5xl font-black text-white leading-[1.08] tracking-tight">
                    Your Ultimate K-Drama Destination
                  </h1>
                  <p className="text-base xl:text-lg font-bold bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] bg-clip-text text-transparent">
                    Watch • Binge • Feel the Magic
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div className="p-3.5 rounded-2xl bg-[#0b0c14]/85 border border-white/10 space-y-1">
                    <Tv className="w-4 h-4 text-[#ff1e56]" />
                    <p className="text-xs font-black text-white">1080p Ultra-Clear</p>
                    <p className="text-[11px] text-zinc-400">Zero-lag HDR stream engine</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#0b0c14]/85 border border-white/10 space-y-1">
                    <Headphones className="w-4 h-4 text-[#ff7a00]" />
                    <p className="text-xs font-black text-white">Hindi &amp; Multi-Audio</p>
                    <p className="text-[11px] text-zinc-400">Dubbed + Fan Dub + Subs</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#0b0c14]/85 border border-white/10 space-y-1">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <p className="text-xs font-black text-white">Personal Sync Hub</p>
                    <p className="text-[11px] text-zinc-400">Watchlist, cover &amp; history</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Auth Panel */}
            <div className="w-[44%] flex items-center justify-center p-10 bg-[#050509] border-l border-white/10">
              <div className="w-full max-w-md space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-3xl font-black text-white">
                    {authMode === 'signup' ? 'Create Your VIP Account' : 'Welcome Back!'}
                  </h2>
                  <p className="text-xs text-zinc-400 font-medium">
                    Sign in to sync your Watchlist, Downloads, Cover Banner &amp; Resume History.
                  </p>
                </div>

                {/* Primary Desktop Action Stack */}
                {!desktopShowSignInForm && authMode === 'signin' ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signin');
                        setDesktopShowSignInForm(true);
                      }}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_25px_rgba(229,9,20,0.45)] hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <User className="w-4 h-4" />
                      <span>Sign In</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setDesktopShowSignInForm(true);
                        setAuthError(null);
                      }}
                      className="w-full py-3.5 rounded-2xl bg-[#0b0c14] hover:border-[#ff1e56]/60 border border-white/15 text-white text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>+ Create Account</span>
                    </button>

                    <div className="flex items-center gap-3 py-1">
                      <div className="h-px flex-1 bg-white/12" />
                      <span className="text-[11px] font-semibold text-zinc-400">Or</span>
                      <div className="h-px flex-1 bg-white/12" />
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenGoogleAuthFlow}
                      className="w-full py-3.5 rounded-2xl bg-white text-black hover:bg-zinc-100 text-sm font-black flex items-center justify-center gap-2.5 shadow-lg transition-all cursor-pointer"
                    >
                      <span className="font-black text-[#e50914] text-base">G</span>
                      <span>Continue with Google</span>
                    </button>

                    <div className="pt-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#ff1e56]" />
                        <span>Your data is safe with us</span>
                      </span>
                      {!forceGate && (
                        <button
                          type="button"
                          onClick={onClose}
                          className="text-xs font-bold text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Skip for Now</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
                    {authMode === 'signup' && (
                      <>
                        <div className="flex justify-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 text-[10px] font-bold text-amber-200">
                            Device Daily Limit: Max 2 new accounts / day
                          </span>
                        </div>
                        <div className="flex items-center gap-3 py-0.5">
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="relative w-14 h-14 rounded-full bg-[#0b0c14] border-2 border-dashed border-[#ff1e56]/60 hover:border-[#ff1e56] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                          >
                            {isValidPhoto(avatarPhotoInput) ? (
                              <img src={avatarPhotoInput} alt="Avatar" className="w-full h-full object-cover" />
                            ) : (
                              <Camera className="w-5 h-5 text-[#ff1e56]" />
                            )}
                          </button>
                          <div className="text-xs">
                            <p className="font-bold text-white">Profile Photo (Optional)</p>
                            <button
                              type="button"
                              onClick={() => photoInputRef.current?.click()}
                              className="text-[#ff1e56] font-bold hover:underline cursor-pointer"
                            >
                              Upload from device
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="relative">
                            <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              maxLength={25}
                              value={firstNameInput}
                              onChange={(e) => setFirstNameInput(e.target.value)}
                              placeholder="First Name"
                              className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500"
                            />
                          </div>
                          <div className="relative">
                            <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              maxLength={25}
                              value={lastNameInput}
                              onChange={(e) => setLastNameInput(e.target.value)}
                              placeholder="Last Name"
                              className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="relative">
                            <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              maxLength={24}
                              value={usernameInput}
                              onChange={(e) => setUsernameInput(e.target.value.replace(/\s+/g, ''))}
                              placeholder="Username"
                              className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500"
                            />
                          </div>
                          <div>
                            <input
                              type="date"
                              required
                              max={new Date().toISOString().split('T')[0]}
                              value={dobInput}
                              onChange={(e) => setDobInput(e.target.value)}
                              aria-label="Date of Birth"
                              className="w-full px-3 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white [color-scheme:dark]"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={authMode === 'signup' ? 'email' : 'text'}
                        required
                        maxLength={64}
                        value={contactInput}
                        onChange={(e) => setContactInput(e.target.value)}
                        placeholder={authMode === 'signup' ? 'Email (Gmail)' : 'Username or Email Address'}
                        className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="relative">
                        <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          maxLength={32}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder={authMode === 'signup' ? 'Password (min 6 chars)' : 'Password'}
                          className="w-full pl-10 pr-11 py-3 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      {authMode === 'signup' && (
                        <div className="p-3 rounded-2xl bg-[#0b0c14] border border-white/12 space-y-2">
                          <span className="block text-[11px] font-bold text-zinc-400">
                            Security Captcha Verification
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <VisualCaptchaBox
                              code={captchaCode}
                              onRefresh={() => {
                                setCaptchaCode(generateCaptchaCode());
                                setCaptchaInput('');
                              }}
                            />
                            <input
                              type="text"
                              required
                              maxLength={5}
                              value={captchaInput}
                              onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
                              placeholder="Enter 5-char code"
                              className="flex-1 min-w-[120px] px-3 py-2.5 rounded-xl bg-[#050509] border border-white/15 focus:border-[#ff1e56] outline-none text-sm font-mono font-black tracking-widest text-white uppercase placeholder:text-zinc-500 placeholder:font-sans placeholder:tracking-normal"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <button
                          type="button"
                          onClick={() => setDesktopShowSignInForm(false)}
                          className="text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                        >
                          ← Back
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowForgotHint((v) => !v)}
                          className="text-xs font-bold text-[#ff1e56] hover:text-[#ff7a00] cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                    </div>

                    {authError && (
                      <p className="text-xs font-bold text-[#ff4d6d] bg-[#1a070d] border border-[#e50914]/40 rounded-xl px-3 py-2">
                        {authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_25px_rgba(229,9,20,0.45)] cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>{authMode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenGoogleAuthFlow}
                      className="w-full py-3 rounded-2xl bg-white text-black hover:bg-zinc-100 text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="font-black text-[#e50914]">G</span>
                      <span>Continue with Google</span>
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs text-zinc-400">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                          setAuthError(null);
                          setCaptchaCode(generateCaptchaCode());
                          setCaptchaInput('');
                        }}
                        className="font-bold text-[#ff1e56] hover:underline cursor-pointer"
                      >
                        {authMode === 'signin' ? '+ Create Account' : 'Already have an account? Sign In'}
                      </button>
                      {!forceGate && (
                        <button
                          type="button"
                          onClick={onClose}
                          className="font-bold text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Skip for Now &gt;
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ==================== MOBILE / TABLET LOGIN (< lg) ==================== */}
        <div className="lg:hidden flex flex-col items-center">
          {/* Upper Dynamic Highest-Rated Tilted Mosaic Collage */}
          <div className="relative w-full h-[38vh] min-h-[240px] max-h-[360px] overflow-hidden shrink-0 bg-[#050509]">
            <div className="absolute inset-0 grid grid-cols-3 sm:grid-cols-4 gap-2 -rotate-6 scale-110 opacity-85 pointer-events-none">
              {topRatedSeries.map((d, idx) => (
                <div
                  key={`collage-${d.id}-${idx}`}
                  className="relative aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 border border-white/10"
                >
                  <img
                    src={idx % 3 === 1 && d.backdrop ? d.backdrop : d.poster}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>

            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-[#050509]/80 to-[#050509] pointer-events-none" />

            <div className="relative z-20 max-w-md mx-auto w-full px-4 pt-4 flex items-center justify-between">
              {!forceGate ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/15 text-zinc-200 hover:text-white text-xs font-bold cursor-pointer"
                >
                  {appLang === 'hi' ? 'बाद में' : 'Skip for Now'}
                </button>
              ) : (
                <span className="px-3 py-1 rounded-full bg-[#e50914]/20 border border-[#ff1e56]/40 text-pink-100 text-[11px] font-black">
                  🔒 Account Required
                </span>
              )}

              <button
                type="button"
                onClick={() => handleSelectAppLanguage(appLang === 'hi' ? 'en' : 'hi')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-white text-xs font-bold cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>{appLang === 'hi' ? 'हिंदी' : 'English'}</span>
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </button>
            </div>

            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              className="absolute bottom-0 inset-x-0 w-full h-12 pointer-events-none"
            >
              <defs>
                <linearGradient id="afpCollageWave" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#e50914" />
                  <stop offset="50%" stopColor="#ff1e56" />
                  <stop offset="100%" stopColor="#ff7a00" />
                </linearGradient>
              </defs>
              <path d="M0,45 Q360,115 720,55 T1440,50 L1440,120 L0,120 Z" fill="#050509" />
              <path
                d="M0,45 Q360,115 720,55 T1440,50"
                fill="none"
                stroke="url(#afpCollageWave)"
                strokeWidth="3"
                opacity="0.85"
              />
            </svg>
          </div>

          <div className="relative z-20 w-full max-w-md px-5 pb-10 -mt-6 space-y-5">
            <div className="flex flex-col items-center text-center space-y-1.5">
              <div className="flex items-center gap-2">
                <img
                  src={transparentLogoSrc}
                  alt="AsiaFlix Prime"
                  referrerPolicy="no-referrer"
                  style={{
                    filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 16px rgba(255,42,133,0.75))',
                    mixBlendMode: 'screen',
                    background: 'transparent',
                  }}
                  className="w-11 h-11 object-contain"
                />
                <div className="flex items-baseline gap-1 text-2xl font-black tracking-tight">
                  <span className="text-white">AsiaFlix</span>
                  <span className="bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] bg-clip-text text-transparent">
                    Prime
                  </span>
                </div>
              </div>
              <p className="text-xs font-semibold text-zinc-400 tracking-wide">
                Watch • Binge • Feel the Magic
              </p>
              <div className="w-14 h-1 rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_12px_rgba(255,30,86,0.7)]" />
              <h1 className="text-2xl sm:text-3xl font-black text-white pt-1.5">
                {authMode === 'signin'
                  ? appLang === 'hi'
                    ? 'वापसी पर स्वागत है!'
                    : 'Welcome Back!'
                  : appLang === 'hi'
                  ? 'अपना VIP अकाउंट बनाएं'
                  : 'Create Your VIP Account'}
              </h1>
            </div>

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
              {authMode === 'signup' && (
                <>
                  <div className="flex justify-center">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 text-[10px] font-bold text-amber-200">
                      Device Daily Limit: Max 2 new accounts / day
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="relative w-20 h-20 rounded-full bg-[#0b0c14]/90 border-2 border-dashed border-[#ff1e56]/60 hover:border-[#ff1e56] flex items-center justify-center overflow-hidden transition-all cursor-pointer group"
                      title="Upload Your Profile Photo"
                    >
                      {isValidPhoto(avatarPhotoInput) ? (
                        <img
                          src={avatarPhotoInput}
                          alt="Profile preview"
                          className="w-full h-full object-cover"
                        />
                      ) : firstNameInput.trim() ? (
                        <span className="w-full h-full bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center text-2xl font-black text-white">
                          {getInitialMonogram(firstNameInput)}
                        </span>
                      ) : (
                        <div className="flex flex-col items-center gap-0.5 text-zinc-400 group-hover:text-white">
                          <Camera className="w-5 h-5 text-[#ff1e56]" />
                          <span className="text-[9px] font-bold">Upload</span>
                        </div>
                      )}
                      <span className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border border-[#050509] flex items-center justify-center shadow">
                        <Camera className="w-3 h-3" />
                      </span>
                    </button>
                    <span className="text-[11px] font-semibold text-zinc-400">
                      📷 Upload Your Profile Photo (Optional)
                    </span>
                    {photoError && <p className="text-[11px] text-[#ff4d6d] font-bold">{photoError}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="relative">
                      <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={25}
                        value={firstNameInput}
                        onChange={(e) => setFirstNameInput(e.target.value)}
                        placeholder="First Name"
                        className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                      />
                    </div>
                    <div className="relative">
                      <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={25}
                        value={lastNameInput}
                        onChange={(e) => setLastNameInput(e.target.value)}
                        placeholder="Last Name"
                        className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={24}
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value.replace(/\s+/g, ''))}
                        placeholder="Username"
                        className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                      />
                    </div>
                    <div>
                      <input
                        type="date"
                        required
                        max={new Date().toISOString().split('T')[0]}
                        value={dobInput}
                        onChange={(e) => setDobInput(e.target.value)}
                        aria-label="Date of Birth"
                        className="w-full px-3 py-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-xs sm:text-sm font-semibold text-white [color-scheme:dark] transition-colors"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={authMode === 'signup' ? 'email' : 'text'}
                  required
                  maxLength={64}
                  value={contactInput}
                  onChange={(e) => setContactInput(e.target.value)}
                  placeholder={
                    authMode === 'signup'
                      ? 'Email (Gmail)'
                      : appLang === 'hi'
                      ? 'यूज़रनेम या ईमेल एड्रेस'
                      : 'Username or Email Address'
                  }
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    maxLength={32}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={
                      authMode === 'signup'
                        ? 'Password (min 6 chars)'
                        : appLang === 'hi'
                        ? 'पासवर्ड'
                        : 'Password'
                    }
                    className="w-full pl-10 pr-11 py-3.5 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {authMode === 'signup' && (
                  <div className="p-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-2">
                    <span className="block text-[11px] font-bold text-zinc-400">
                      Security Captcha Verification
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <VisualCaptchaBox
                        code={captchaCode}
                        onRefresh={() => {
                          setCaptchaCode(generateCaptchaCode());
                          setCaptchaInput('');
                        }}
                      />
                      <input
                        type="text"
                        required
                        maxLength={5}
                        value={captchaInput}
                        onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())}
                        placeholder="Enter 5-char code"
                        className="flex-1 min-w-[120px] px-3 py-2.5 rounded-xl bg-[#050509] border border-white/15 focus:border-[#ff1e56] outline-none text-sm font-mono font-black tracking-widest text-white uppercase placeholder:text-zinc-500 placeholder:font-sans placeholder:tracking-normal"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setShowForgotHint((v) => !v)}
                    className="text-xs font-bold text-[#ff1e56] hover:text-[#ff7a00] cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                {showForgotHint && (
                  <div className="p-3 rounded-xl bg-[#0b0c14]/90 border border-[#ff1e56]/40 text-[11px] text-zinc-300 leading-relaxed">
                    Local VIP accounts are stored securely on your device. To reset your password, switch to{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setShowForgotHint(false);
                        setCaptchaCode(generateCaptchaCode());
                        setCaptchaInput('');
                      }}
                      className="text-[#ff1e56] font-bold underline cursor-pointer"
                    >
                      Sign Up
                    </button>{' '}
                    or create a fresh account.
                  </div>
                )}
              </div>

              {authError && (
                <p className="text-xs font-bold text-[#ff4d6d] bg-[#1a070d] border border-[#e50914]/40 rounded-xl px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_25px_rgba(229,9,20,0.5)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{authMode === 'signin' ? 'Sign In' : 'Sign Up'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-white/12" />
              <span className="text-[11px] font-semibold text-zinc-400">Or continue with</span>
              <div className="h-px flex-1 bg-white/12" />
            </div>

            <button
              type="button"
              onClick={handleOpenGoogleAuthFlow}
              className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-zinc-100 text-black text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
            >
              <span className="font-black text-[#e50914] text-sm">G</span>
              <span>Continue with Google</span>
            </button>

            <div className="text-center space-y-2.5 pt-1">
              <p className="text-xs text-zinc-400 font-medium">
                {authMode === 'signin' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setAuthError(null);
                      }}
                      className="font-black text-[#ff1e56] hover:text-[#ff7a00] cursor-pointer"
                    >
                      Create Account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signin');
                        setAuthError(null);
                      }}
                      className="font-black text-[#ff1e56] hover:text-[#ff7a00] cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                <ShieldCheck className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>Your data is safe with us</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(screenAContent, document.body) : null;
  }

  // ============================================================
  // SCREEN B: EXACT 4-SECTION LOGGED-IN PROFILE HUB
  // ============================================================
  const activePhoto = avatarPhotoInput || profile.avatar;
  const topRatedBackdrop = topRatedSeries[0]?.backdrop || topRatedSeries[0]?.poster || '';
  const activeCoverBanner = coverBannerInput || profile.coverBannerUrl || topRatedBackdrop;
  const watchedCount = Math.max(vipStats.episodesCompleted, watchHistoryItems.length);
  const watchTimeLabel =
    vipStats.totalMinutes >= 60
      ? `${Math.floor(vipStats.totalMinutes / 60)}h+`
      : `${Math.max(1, vipStats.totalMinutes)}m`;

  const historyCarouselPool = watchHistoryItems.slice(0, 4);
  const featuredHistoryItem =
    historyCarouselPool[historyCarouselIdx % Math.max(1, historyCarouselPool.length)] || null;
  const featuredFallbackDrama = topRatedSeries[0] || null;
  const featuredRemainingMins =
    featuredHistoryItem && featuredHistoryItem.entry.duration > 0
      ? Math.max(
          1,
          Math.round((featuredHistoryItem.entry.duration - featuredHistoryItem.entry.currentTime) / 60)
        )
      : 42;
  const featuredProgressPct =
    featuredHistoryItem && featuredHistoryItem.entry.duration > 0
      ? Math.min(
          100,
          Math.max(
            8,
            Math.round((featuredHistoryItem.entry.currentTime / featuredHistoryItem.entry.duration) * 100)
          )
        )
      : 32;

  const screenBContent = (
    <div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Prime Profile Hub"
      onWheel={(e) => e.stopPropagation()}
      className="afp-app-modal-frame fixed inset-0 z-[99999] bg-black/55 max-md:bg-[#07080f] backdrop-blur-2xl overflow-y-auto overscroll-contain touch-pan-y pt-0 pb-[calc(84px+env(safe-area-inset-bottom))]"
    >
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoFileChange}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={handleCoverFileChange}
        className="hidden"
      />

      <div className="relative w-full max-w-2xl mx-auto pb-32 flex flex-col justify-start items-stretch">
        {/* SECTION 1: CUSTOM COVER BANNER STRICTLY ON MAIN PROFILE PAGE */}
        {subView === 'main' ? (
          <div className="relative w-full shrink-0">
            <div className="afp-keep-dark relative h-56 min-h-[224px] shrink-0 w-full overflow-hidden rounded-b-3xl bg-[#0b0d17] backdrop-blur-xl">
              {activeCoverBanner && (
                <img
                  src={activeCoverBanner}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-80"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-black/25 to-[#07070c]" />

              {/* Top Bar Inside Cover Banner */}
              <div className="relative z-20 px-3.5 sm:px-6 pt-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={transparentLogoSrc}
                    alt="AsiaFlix Prime"
                    referrerPolicy="no-referrer"
                    style={{
                      filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 12px rgba(255,42,133,0.75))',
                      mixBlendMode: 'screen',
                      background: 'transparent',
                    }}
                    className="w-8 h-8 object-contain shrink-0"
                  />
                  <div className="flex items-baseline gap-1 text-base font-black tracking-tight whitespace-nowrap">
                    <span className="text-white">AsiaFlix</span>
                    <span className="bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] bg-clip-text text-transparent">
                      Prime
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {savedNotice && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-black">
                      <Check className="w-3 h-3" /> Saved
                    </span>
                  )}
                  {onOpenSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSearch();
                      }}
                      className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:border-[#ff1e56]/60 cursor-pointer"
                      aria-label="Search"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  )}
                  {onOpenNotifications && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenNotifications();
                      }}
                      className="relative w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:border-[#ff1e56]/60 cursor-pointer"
                      aria-label="Notifications"
                    >
                      <Bell className="w-4 h-4" />
                      {unreadNotifsCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[9px] font-black flex items-center justify-center">
                          {unreadNotifsCount}
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubView('edit')}
                    className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:border-[#ff1e56]/60 cursor-pointer"
                    aria-label="Edit Profile"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:bg-[#e50914] cursor-pointer"
                    aria-label="Close Profile"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="sticky top-0 z-30 w-full bg-white/[0.06] max-md:bg-[#090b14] backdrop-blur-2xl border-b border-white/15 px-4 sm:px-6 py-3 flex items-center justify-between gap-2 mb-3">
            <button
              type="button"
              onClick={() => setSubView('main')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Profile</span>
            </button>

            <div className="flex items-center gap-1.5">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-black">
                  <Check className="w-3 h-3" /> Saved
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/[0.07] border border-white/15 text-white flex items-center justify-center hover:bg-[#e50914] cursor-pointer"
                aria-label="Close Profile"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

          {/* Side-by-Side Avatar & Member Identity Row */}
          {subView === 'main' && (
            <div className="px-4 -mt-16 relative z-20 flex items-center gap-4 pb-5">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setCropEditor({
                      mode: 'avatar',
                      rawUrl: isValidPhoto(activePhoto) ? activePhoto : '',
                      zoom: 1,
                      panX: 0,
                      panY: 0,
                    })
                  }
                  className="relative w-24 h-24 rounded-full border-2 border-[#ff1e56] p-0.5 bg-[#07070c] shadow-[0_0_22px_rgba(229,9,20,0.55)] cursor-pointer shrink-0 group"
                  title="Edit Profile Photo & Cover"
                  aria-label="Edit Profile Photo & Cover"
                >
                  <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center">
                    {isValidPhoto(activePhoto) ? (
                      <img
                        src={activePhoto}
                        alt={profile.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-3xl font-black text-white">
                        {getInitialMonogram(profile.name)}
                      </span>
                    )}
                  </div>
                  <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] border-2 border-[#07070c] text-white flex items-center justify-center shadow-lg">
                    <Pencil className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>

              <div className="min-w-0 flex-1 space-y-1 pt-2">
                <h2 className="text-lg sm:text-xl font-black text-white inline-flex items-center gap-1.5 max-w-full">
                  <span className="truncate">{profile.name}</span>
                  <Crown className="w-4 h-4 text-[#ff7a00] fill-[#ff7a00] shrink-0" />
                </h2>
                <p className="text-xs text-zinc-400 font-medium truncate">
                  @{profile.username || 'member'}
                  {profile.contact ? ` • ${profile.contact}` : ''}
                </p>
                <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
                  {isOwnerProfile ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] border border-amber-300/60 text-white text-[11px] font-black shadow-[0_0_18px_rgba(229,9,20,0.5)]">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-200" />
                      <span>OFFICIAL ADMIN</span>
                    </span>
                  ) : isCoAdminProfile ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-fuchsia-600 via-[#e50914] to-rose-600 border border-pink-300/60 text-white text-[11px] font-black shadow-[0_0_18px_rgba(229,9,20,0.45)] uppercase tracking-wide">
                      <ShieldCheck className="w-3.5 h-3.5 text-pink-100" />
                      <span>{matchedCoAdminForProfile?.roleLabel || 'CO-ADMIN'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914]/25 via-[#ff1e56]/20 to-[#ff7a00]/20 border border-[#ff1e56]/45 text-pink-100 text-[11px] font-black shadow-[0_0_16px_rgba(229,9,20,0.3)]">
                      <Crown className="w-3 h-3 text-[#ff7a00] fill-[#ff7a00]" />
                      <span>Premium Member</span>
                    </span>
                  )}
                </div>
                {photoError && <p className="text-[11px] text-[#ff1e56] font-bold">{photoError}</p>}
              </div>
            </div>
          )}

        {/* Sub-Views or 4-Section Main Hub Content */}
        <div className="px-4 sm:px-6 space-y-5 flex-1">
          {subView === 'main' && (
            <>
              {/* Single-Piece 3-Column Stats Bar (Horizontal Icon LEFT + Number & Label RIGHT) */}
              <div className="rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 grid grid-cols-3 divide-x divide-white/15 overflow-hidden shadow-lg">
                <button
                  type="button"
                  onClick={() => setSubView('history')}
                  className="py-3.5 px-1.5 sm:px-3.5 hover:bg-white/[0.04] flex items-center justify-center gap-1.5 sm:gap-2.5 text-left cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 text-[#ff1e56] fill-[#ff1e56] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div className="text-sm sm:text-lg font-black text-white">{watchedCount}</div>
                    <p className="text-[10px] sm:text-[10.5px] font-semibold text-zinc-400 whitespace-nowrap">{t('watched')}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWatchlist();
                  }}
                  className="py-3.5 px-1.5 sm:px-3.5 hover:bg-white/[0.04] flex items-center justify-center gap-1.5 sm:gap-2.5 text-left cursor-pointer transition-colors"
                >
                  <Bookmark className="w-4 h-4 sm:w-5 sm:h-5 text-[#ff7a00] fill-[#ff7a00] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div className="text-sm sm:text-lg font-black text-white">{watchlistCount}</div>
                    <p className="text-[10px] sm:text-[10.5px] font-semibold text-zinc-400 whitespace-nowrap">{t('inWatchlist')}</p>
                  </div>
                </button>

                <div className="py-3.5 px-1.5 sm:px-3.5 flex items-center justify-center gap-1.5 sm:gap-2.5 text-left">
                  <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-[#ff1e56] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div className="text-sm sm:text-lg font-black text-white">{watchTimeLabel}</div>
                    <p className="text-[10px] sm:text-[10.5px] font-semibold text-zinc-400 whitespace-nowrap">{t('watchTime')}</p>
                  </div>
                </div>
              </div>

              {/* SECTION 2: MY WATCH HISTORY WIDE FEATURED BACKDROP CARD */}
              <div className="space-y-2">
                {featuredHistoryItem ? (
                  <div className="space-y-2">
                    <div
                      onClick={() => {
                        onClose();
                        onOpenDrama(
                          featuredHistoryItem.drama,
                          featuredHistoryItem.entry.ep || 1,
                          featuredHistoryItem.entry.track || 'Hindi Dubbed'
                        );
                      }}
                      className="relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-[#ff1e56]/30 bg-[#10111a] cursor-pointer group shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
                    >
                      <img
                        src={
                          featuredHistoryItem.drama.thumbnailUrl ||
                          featuredHistoryItem.drama.episodeThumbnails?.[featuredHistoryItem.entry.ep || 1] ||
                          featuredHistoryItem.drama.heroBanner2 ||
                          featuredHistoryItem.drama.heroBanner ||
                          featuredHistoryItem.drama.poster
                        }
                        alt={featuredHistoryItem.drama.title}
                        referrerPolicy="no-referrer"
                        className="absolute right-0 inset-y-0 w-[68%] h-full object-cover object-[center_18%] group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-[#10111a] via-[#10111a]/88 to-transparent" />

                      <div className="relative z-10 h-full px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                          <div className="space-y-0.5 min-w-0">
                            <h3 className="text-sm sm:text-base font-black text-white truncate">
                              {t('myWatchHistory')}
                            </h3>
                            <p className="text-[11px] text-zinc-300 font-semibold truncate">
                              {t('continueWhereLeftOff')} • {featuredHistoryItem.drama.title}
                            </p>
                          </div>

                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSubView('history');
                              }}
                              className="inline-flex items-center gap-0.5 px-3 py-1 rounded-full bg-white/10 hover:bg-[#ff1e56]/30 border border-white/15 text-[10.5px] font-black text-[#ff7a00] cursor-pointer"
                            >
                              <span>{t('viewAll')}</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label="Resume watching"
                          className="w-11 h-11 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white flex items-center justify-center shrink-0 shadow-[0_0_22px_rgba(229,9,20,0.65)] group-hover:scale-105 transition-transform"
                        >
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </button>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10 z-20">
                        <div
                          style={{ width: `${featuredProgressPct}%` }}
                          className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00]"
                        />
                      </div>
                    </div>

                    {historyCarouselPool.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5">
                        {historyCarouselPool.map((item, idx) => (
                          <button
                            key={`hist-dot-${item.dramaId}`}
                            type="button"
                            onClick={() => setHistoryCarouselIdx(idx)}
                            aria-label={`Preview history item ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === historyCarouselIdx % historyCarouselPool.length
                                ? 'w-5 bg-gradient-to-r from-[#e50914] to-[#ff1e56]'
                                : 'w-1.5 bg-white/25 hover:bg-white/50'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : featuredFallbackDrama ? (
                  <div
                    onClick={() => {
                      onClose();
                      onOpenDrama(featuredFallbackDrama);
                    }}
                    className="relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-[#ff1e56]/30 bg-[#10111a] cursor-pointer group"
                  >
                    <img
                      src={
                        featuredFallbackDrama.thumbnailUrl ||
                        featuredFallbackDrama.heroBanner2 ||
                        featuredFallbackDrama.heroBanner ||
                        featuredFallbackDrama.poster
                      }
                      alt={featuredFallbackDrama.title}
                      referrerPolicy="no-referrer"
                      className="absolute right-0 inset-y-0 w-[68%] h-full object-cover object-[center_18%] opacity-80 group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#10111a] via-[#10111a]/88 to-transparent px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                        <div className="space-y-0.5 min-w-0">
                          <h3 className="text-sm sm:text-base font-black text-white truncate">
                            {t('myWatchHistory')}
                          </h3>
                          <p className="text-[11px] text-zinc-300 truncate">
                            {t('continueWhereLeftOff')} • {featuredFallbackDrama.title}
                          </p>
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSubView('history');
                            }}
                            className="inline-flex items-center gap-0.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-black text-[#ff7a00] cursor-pointer"
                          >
                            <span>{t('viewAll')}</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <span className="w-11 h-11 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(229,9,20,0.55)]">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* SECTION 3: 4-TILE QUICK ACTION GRID (CRIMSON-PINK-GOLD ONLY) */}
              <div className="grid grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWatchlist();
                  }}
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <Bookmark className="w-5 h-5 text-[#ff7a00]" />
                  <span className="text-[10.5px] sm:text-xs font-bold text-white leading-tight">
                    {t('myList')}
                  </span>
                  {watchlistCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.9)]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('history')}
                  className="p-2.5 sm:p-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <History className="w-5 h-5 text-[#ff1e56]" />
                  <span className="text-[10.5px] sm:text-xs font-bold text-white leading-tight">
                    {t('continueWatching')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('downloads')}
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <Download className="w-5 h-5 text-[#e50914]" />
                  <span className="text-[10.5px] sm:text-xs font-bold text-white leading-tight">
                    {t('downloads')}
                  </span>
                  {offlineItems.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[9px] font-black flex items-center justify-center">
                      {offlineItems.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onOpenNotifications) {
                      onClose();
                      onOpenNotifications();
                    } else {
                      setSubView('reminders');
                    }
                  }}
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <Bell className="w-5 h-5 text-[#ff7a00]" />
                  <span className="text-[10.5px] sm:text-xs font-bold text-white leading-tight">
                    {t('notifications')}
                  </span>
                  {unreadNotifsCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#e50914] text-white text-[9px] font-black flex items-center justify-center">
                      {unreadNotifsCount}
                    </span>
                  )}
                </button>
              </div>

              {typeof window !== 'undefined' &&
                typeof (window as any).AsiaFlixNative?.openNotificationSettings === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        (window as any).AsiaFlixNative.openNotificationSettings();
                      } catch {}
                    }}
                    className="w-full py-2.5 px-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-zinc-100 flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Bell className="w-4 h-4 text-amber-400" />
                    <span>Open App Notification Settings</span>
                  </button>
                )}

              <button
                type="button"
                onClick={(e) => {
                  try {
                    const cur = localStorage.getItem('afp_festival_auto_enabled_v1') !== 'false';
                    const next = !cur;
                    localStorage.setItem('afp_festival_auto_enabled_v1', next ? 'true' : 'false');
                    window.dispatchEvent(new CustomEvent('asiaflix:festival-changed'));
                    const badge = e.currentTarget.querySelector('[data-fest-badge]');
                    if (badge) badge.textContent = next ? 'ON' : 'OFF';
                  } catch {}
                }}
                className="w-full py-2.5 px-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-zinc-100 flex items-center justify-between gap-2 cursor-pointer transition-all"
              >
                <span>🎉 Auto Festival Theme (Christmas, Diwali, Eid &amp; more)</span>
                <span
                  data-fest-badge="true"
                  className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 border border-amber-400/40 text-amber-200"
                >
                  {(() => {
                    try {
                      return localStorage.getItem('afp_festival_auto_enabled_v1') !== 'false'
                        ? 'ON'
                        : 'OFF';
                    } catch {
                      return 'ON';
                    }
                  })()}
                </span>
              </button>

              {/* SECTION 3B: REALISTIC 1 TB (1024 GB) APP STORAGE & NETWORK DATA MONITOR */}
              <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 shadow-lg space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        storageBreakdown.isNearLimit
                          ? 'bg-red-500/20 border-red-400/50 text-red-400'
                          : 'bg-[#ff1e56]/15 border-[#ff1e56]/35 text-[#ff7a00]'
                      }`}
                    >
                      <HardDrive className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-black text-white">App Storage</h3>
                        {storageBreakdown.isNearLimit && (
                          <span className="px-2 py-0.5 rounded-full bg-red-500/20 border border-red-400/50 text-red-300 text-[10px] font-black">
                            Near 1 TB Limit
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-zinc-300 tabular-nums">
                        {storageBreakdown.usedGB >= 1024
                          ? `${(storageBreakdown.usedGB / 1024).toFixed(2)} TB`
                          : `${storageBreakdown.usedGB.toFixed(2)} GB`}{' '}
                        / 1.00 TB Used ({storageBreakdown.usedPercent}%)
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCleanSweepProgress(null);
                      setCleanStorageBanner(null);
                      setCleanStorageMode('cache');
                      setIsCleanStorageOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:brightness-110 text-white text-xs font-black shadow-[0_0_16px_rgba(229,9,20,0.4)] flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>🧹 Clean Storage</span>
                  </button>
                </div>

                {/* 4-Segment Stacked Progress Bar */}
                <div className="h-2.5 w-full rounded-full bg-slate-900 border border-white/10 overflow-hidden flex">
                  <div
                    style={{
                      width: `${Math.min(100, (storageBreakdown.downloadsMB / APP_STORAGE_MAX_MB) * 100)}%`,
                    }}
                    className="h-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] transition-all duration-300"
                    title="Offline Video Downloads"
                  />
                  <div
                    style={{
                      width: `${Math.min(100, (storageBreakdown.streamCacheMB / APP_STORAGE_MAX_MB) * 100)}%`,
                    }}
                    className="h-full bg-[#ff7a00] transition-all duration-300"
                    title="Stream Cache & Network Data"
                  />
                  <div
                    style={{
                      width: `${Math.min(100, (storageBreakdown.audioVaultMB / APP_STORAGE_MAX_MB) * 100)}%`,
                    }}
                    className="h-full bg-emerald-400 transition-all duration-300"
                    title="Fan-Dub Audio Cache"
                  />
                </div>

                {/* Breakdown Legend */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] text-zinc-300 tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#ff1e56] shrink-0" />
                    <span className="truncate">
                      Downloads:{' '}
                      {storageBreakdown.downloadsMB / 1024 >= 1024
                        ? `${(storageBreakdown.downloadsMB / (1024 * 1024)).toFixed(2)} TB`
                        : `${(storageBreakdown.downloadsMB / 1024).toFixed(2)} GB`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#ff7a00] shrink-0" />
                    <span className="truncate">Stream: {storageBreakdown.streamCacheMB.toFixed(1)} MB</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span className="truncate">Fan-Dub: {storageBreakdown.audioVaultMB.toFixed(1)} MB</span>
                  </div>
                  <div className="flex items-center gap-1.5 justify-end font-bold text-zinc-200">
                    <span className="w-2 h-2 rounded-full bg-slate-600 shrink-0" />
                    <span>
                      Free:{' '}
                      {storageBreakdown.freeGB >= 1024
                        ? `${(storageBreakdown.freeGB / 1024).toFixed(2)} TB`
                        : `${storageBreakdown.freeGB.toFixed(2)} GB`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Clean Storage Interactive Sweep Modal */}
              {isCleanStorageOpen && (
                <div
                  onClick={() => {
                    if (cleanSweepProgress === null || cleanSweepProgress >= 100) {
                      setIsCleanStorageOpen(false);
                    }
                  }}
                  className="fixed inset-0 z-[155] bg-black/85 max-md:bg-[#07080f] backdrop-blur-md flex items-center justify-center p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md rounded-3xl bg-[#10111a] border border-[#ff1e56]/40 shadow-[0_25px_80px_rgba(229,9,20,0.35)] p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-black text-white flex items-center gap-2">
                        <HardDrive className="w-4 h-4 text-[#ff7a00]" />
                        <span>🧹 Clean AsiaFlix Storage</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsCleanStorageOpen(false)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                        aria-label="Close Clean Storage"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {cleanStorageBanner ? (
                      <div className="py-5 text-center space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-black text-emerald-300">{cleanStorageBanner}</p>
                        <button
                          type="button"
                          onClick={() => setIsCleanStorageOpen(false)}
                          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    ) : cleanSweepProgress !== null ? (
                      <div className="py-6 space-y-3 text-center">
                        <Loader2 className="w-8 h-8 mx-auto text-[#ff1e56] animate-spin" />
                        <p className="text-xs font-bold text-white">
                          {cleanStorageMode === 'full'
                            ? 'Clearing Offline Vault, Fan-Dub Audio & Stream Cache...'
                            : 'Sweeping Stream Cache & Buffer History...'}
                        </p>
                        <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${cleanSweepProgress}%` }}
                            className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] transition-all duration-150"
                          />
                        </div>
                        <p className="text-xs font-mono font-black text-[#ff7a00] tabular-nums">
                          {cleanSweepProgress}%
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          Choose whether to sweep only temporary streaming cache or perform a full clean including offline downloaded episodes &amp; Fan-Dub audio vaults.
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleRunCleanStorage('cache')}
                          className="w-full p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/15 text-left space-y-1 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-white">⚡ Stream Cache Only</span>
                            <span className="text-[11px] font-bold text-[#ff7a00] tabular-nums">
                              Frees {storageBreakdown.streamCacheMB.toFixed(1)} MB
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Keeps offline episodes &amp; Fan-Dub audio intact while clearing stream data.
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRunCleanStorage('full')}
                          className="w-full p-3.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-left space-y-1 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-red-300">
                              🧹 Full Clean (Incl. Offline Downloads)
                            </span>
                            <span className="text-[11px] font-bold text-red-200 tabular-nums">
                              Frees {storageBreakdown.usedGB.toFixed(2)} GB
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Resets all 1.00 TB app storage (Offline Downloads, Fan-Dub audio, and stream cache).
                          </p>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 3C: SCREEN TIME & WATCH ANALYTICS */}
              <div className="p-4 rounded-2xl bg-[#131724] border border-white/10 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-sky-400" />
                      <span>⏱️ Screen Time &amp; Watch Analytics</span>
                    </h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {screenTimeStatus.ageGroupLabel} • Unlimited Holidays: Wed &amp; Sun
                    </p>
                  </div>

                  {screenTimeStatus.isHoliday ? (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
                      🎉 Unlimited Watch Holiday Today!
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-[#0B0D14] border border-white/10 text-[11px] font-bold text-zinc-200 tabular-nums">
                      {formatMinutesReadable(screenTimeStatus.todayMinutes)} /{' '}
                      {formatMinutesReadable(screenTimeStatus.dailyLimitMinutes)}
                    </span>
                  )}
                </div>

                {/* Daily Progress Bar */}
                {!screenTimeStatus.isHoliday && (
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-[#0B0D14] border border-white/10 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (screenTimeStatus.todayMinutes /
                                Math.max(1, screenTimeStatus.dailyLimitMinutes)) *
                                100
                            )
                          )}%`,
                        }}
                        className={`h-full rounded-full transition-all duration-300 ${
                          screenTimeStatus.isLimitReached
                            ? 'bg-red-500'
                            : screenTimeStatus.todayMinutes >=
                                screenTimeStatus.dailyLimitMinutes * 0.8
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-zinc-400">
                      <span>
                        Monthly Binge Passes:{' '}
                        <strong className="text-white">
                          {screenTimeStatus.passesRemaining}/
                          {screenTimeStatus.maxPassesPerMonth} left
                        </strong>
                      </span>
                      <span>Next Holiday: {screenTimeStatus.nextHolidayLabel}</span>
                    </div>
                  </div>
                )}

                {/* 5-Range Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: 'this_week', label: 'This Week' },
                      { id: 'last_week', label: 'Last Week' },
                      { id: 'monthly', label: 'Monthly' },
                    ] as Array<{ id: ScreenTimeChartRange; label: string }>
                  ).map((tab) => {
                    const active = screenTimeRange === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setScreenTimeRange(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#0B0D14] border-white'
                            : 'bg-[#0B0D14] hover:bg-[#1A1F30] text-zinc-300 border-white/10'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Responsive Watch Time Bar Chart */}
                <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3">
                  <div className="h-28 flex items-end gap-1">
                    {screenTimeChart.bars.map((bar) => {
                      const heightPct =
                        bar.minutes > 0
                          ? Math.max(8, Math.round((bar.minutes / screenTimeMaxMin) * 100))
                          : 3;
                      return (
                        <div
                          key={bar.key}
                          title={`${bar.sublabel || bar.label || 'Time'}: ${formatMinutesReadable(
                            bar.minutes
                          )}`}
                          className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0 group"
                        >
                          <div className="w-full flex-1 flex items-end justify-center">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full max-w-[18px] rounded-t-md transition-all ${
                                bar.minutes === 0
                                  ? 'bg-white/10'
                                  : bar.isToday
                                    ? 'bg-sky-400'
                                    : bar.isHoliday
                                      ? 'bg-emerald-400/80'
                                      : 'bg-zinc-400/75 group-hover:bg-sky-300'
                              }`}
                            />
                          </div>
                          <span className="text-[9px] text-zinc-500 h-3 leading-none truncate max-w-full">
                            {bar.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Totals Row */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#0B0D14] border border-white/10 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Total Watch Time
                    </p>
                    <p className="text-sm font-bold text-white mt-0.5 tabular-nums">
                      {formatMinutesReadable(screenTimeChart.totalMinutes)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B0D14] border border-white/10 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Daily Average
                    </p>
                    <p className="text-sm font-bold text-sky-300 mt-0.5 tabular-nums">
                      {formatMinutesReadable(screenTimeChart.dailyAvgMinutes)}
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION 3B: DAILY WATCH STREAK, DRAMA BADGES & UNLOCKABLE VISUAL THEMES */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#12101d] via-[#0d0d16] to-[#170b14] border border-white/15 space-y-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-[0.14em] text-amber-300 flex items-center gap-1.5">
                      <span>🔥 Watch Streak, Themes &amp; Badges</span>
                    </h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Keep watching daily or win Drama Arcade games to unlock exclusive themes.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black">
                      🔥 {gamification.streakDays}d Streak
                    </span>
                  </div>
                </div>

                {/* Streak & Arcade Progress Summary */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-black/40 border border-white/10 p-2">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Current</div>
                    <div className="text-sm font-black text-amber-300 mt-0.5">{gamification.streakDays} Days</div>
                  </div>
                  <div className="rounded-xl bg-black/40 border border-white/10 p-2">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Best Streak</div>
                    <div className="text-sm font-black text-emerald-300 mt-0.5">{gamification.bestStreak} Days</div>
                  </div>
                  <div className="rounded-xl bg-black/40 border border-white/10 p-2">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Arcade Wins</div>
                    <div className="text-sm font-black text-sky-300 mt-0.5">{gamification.quizWins} Wins</div>
                  </div>
                </div>

                {/* Earned Badges */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Earned Badges ({gamification.badges.length}/{Object.keys(GAMIFICATION_BADGE_CATALOG).length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(GAMIFICATION_BADGE_CATALOG).map((badge) => {
                      const earned = gamification.badges.includes(badge.id);
                      return (
                        <span
                          key={badge.id}
                          title={badge.description}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                            earned
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                              : 'bg-white/[0.03] border-white/10 text-zinc-500 opacity-70'
                          }`}
                        >
                          <span>{earned ? badge.emoji : '🔒'}</span>
                          <span>{badge.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Visual Theme Selector */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    App Visual Theme &amp; Ambience
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'snow' as UnlockableThemeId, label: 'First Snow', emoji: '❄️', hint: 'Default' },
                        { id: 'sakura' as UnlockableThemeId, label: 'Sakura Petals', emoji: '🌸', hint: 'Default' },
                        { id: 'embers' as UnlockableThemeId, label: 'Crimson Embers', emoji: '🔥', hint: 'Default' },
                        ...UNLOCKABLE_THEME_CATALOG.map((tMeta) => ({
                          id: tMeta.id,
                          label: tMeta.label,
                          emoji: tMeta.emoji,
                          hint: tMeta.unlockHint,
                        })),
                      ]
                    ).map((themeOpt) => {
                      const isUnlocked = gamification.unlockedThemes.includes(themeOpt.id);
                      const isActive = gamification.activeTheme === themeOpt.id;
                      return (
                        <button
                          key={themeOpt.id}
                          type="button"
                          disabled={!isUnlocked}
                          onClick={() => {
                            if (!isUnlocked) return;
                            const next = setActiveVisualTheme(themeOpt.id);
                            setGamification(next);
                          }}
                          title={themeOpt.hint}
                          className={`p-2 rounded-xl border text-left transition-all flex items-center gap-2 ${
                            isActive
                              ? 'bg-[#e50914]/25 border-[#ff1e56] text-white shadow-[0_0_14px_rgba(255,30,86,0.3)] cursor-pointer'
                              : isUnlocked
                              ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/15 text-zinc-200 cursor-pointer'
                              : 'bg-black/30 border-white/5 text-zinc-500 opacity-65 cursor-not-allowed'
                          }`}
                        >
                          <span className="text-base shrink-0">{isUnlocked ? themeOpt.emoji : '🔒'}</span>
                          <div className="min-w-0">
                            <div className="text-[11px] font-extrabold truncate">{themeOpt.label}</div>
                            <div className="text-[9px] text-zinc-400 truncate">
                              {isActive ? 'Active' : isUnlocked ? 'Tap to apply' : themeOpt.hint}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SECTION 4: ACCOUNT OPTIONS (CRIMSON-PINK-GOLD ONLY) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-black text-white">{t('accountOptions')}</h3>
                  <button
                    type="button"
                    onClick={() => setSubView('edit')}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[#ff2a85] hover:text-[#ff7a00] cursor-pointer"
                  >
                    <span>{t('seeAll')}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2">
                  {isOfficialAdminProfile && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="w-full px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914]/25 via-[#ff1e56]/20 to-[#ff7a00]/20 hover:from-[#e50914]/35 hover:to-[#ff7a00]/30 border border-[#ff1e56]/60 flex items-center justify-between gap-3 text-left cursor-pointer transition-all shadow-[0_0_24px_rgba(229,9,20,0.28)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e50914] to-[#ff7a00] text-white flex items-center justify-center shrink-0 shadow">
                          <ShieldCheck className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-black text-white">Open Admin Studio</span>
                          <span className="block text-[11px] text-amber-200/90 truncate">
                            {isCoAdminProfile
                              ? `Open your permitted ${matchedCoAdminForProfile?.roleLabel || 'Co-Admin'} modules`
                              : 'Manage users, catalog, ads, broadcasts & analytics'}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-200 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSubView('edit')}
                    className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#ff1e56]/15 text-[#ff1e56] border border-[#ff1e56]/30 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('editProfile')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          Name, avatar &amp; playback preferences
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubView('security')}
                    className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff7a00]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#ff7a00]/15 text-[#ff7a00] border border-[#ff7a00]/30 flex items-center justify-center shrink-0">
                        <Shield className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('accountSecurity')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          Update sign-in password &amp; security PIN
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleRunFastSwUpdateCheck()}
                    className={`w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-all ${
                      swUpdateCheckState === 'available' || hasAppUpdate
                        ? 'border-amber-400/40 hover:border-amber-400/70'
                        : 'border-emerald-500/30 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          swUpdateCheckState === 'available' || hasAppUpdate
                            ? 'bg-gradient-to-br from-[#e50914]/25 to-[#ff7a00]/25 text-amber-300 border-amber-400/35'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                        }`}
                      >
                        <RefreshCw className={`w-4 h-4 ${swUpdateCheckState === 'checking' ? 'animate-spin' : ''}`} />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('appUpdate')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          {swUpdateCheckState === 'checking'
                            ? 'Checking Service Worker build...'
                            : swUpdateCheckState === 'available' || hasAppUpdate
                            ? '🚀 App Update Available — Tap to Update'
                            : '✅ App is Up to Date (Latest Version)'}
                        </span>
                      </div>
                    </div>
                    {swUpdateCheckState === 'available' || hasAppUpdate ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#e50914]/25 to-[#ff7a00]/25 border border-amber-400/45 text-amber-200 text-[11px] font-black shrink-0">
                        <span>{appVersion} • {t('update')}</span>
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black shrink-0">
                        <span>✅ {appVersion} • {t('updated')}</span>
                      </span>
                    )}
                  </button>

                  <div ref={langAccordionRef} className="rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 overflow-hidden transition-all">
                    <button
                      type="button"
                      onClick={handleToggleInlineLangAccordion}
                      className="w-full px-4 py-3 hover:bg-white/[0.04] flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#ff7a00]/15 text-[#ff7a00] border border-[#ff7a00]/30 flex items-center justify-center shrink-0">
                          <Globe className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-white">{t('language')}</span>
                          <span className="block text-[11px] text-zinc-400 truncate">
                            App interface &amp; subtitle language preference
                          </span>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#ff7a00] shrink-0">
                        <span>{getLanguageNativeLabel(appLang)}</span>
                        {isLangPickerOpen ? (
                          <ChevronUp className="w-4 h-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-400" />
                        )}
                      </span>
                    </button>

                    {isLangPickerOpen && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-white/10 space-y-2.5 bg-black/25">
                        <p className="text-[11px] text-zinc-400 px-0.5">
                          {t('chooseLanguage')} • Instant UI translation
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {APP_LANGUAGES.map((item) => {
                            const active = appLang === item.code;
                            return (
                              <button
                                key={item.code}
                                type="button"
                                onClick={() => handleSelectAppLanguage(item.code)}
                                className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                  active
                                    ? 'bg-gradient-to-r from-[#e50914]/25 to-[#ff1e56]/20 border-[#ff1e56] text-white shadow-[0_0_16px_rgba(229,9,20,0.28)]'
                                    : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-black truncate">{item.nativeLabel}</div>
                                  <div className="text-[10px] text-zinc-400 truncate">{item.englishName}</div>
                                </div>
                                {active && <Check className="w-3.5 h-3.5 text-[#ff7a00] shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 1-Tap Smart Data Saver Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleQuickDataSaver}
                    className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('dataSaver')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          {t('dataSaverSub')}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black border shrink-0 transition-all ${
                        dataSaverInput
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-white/5 border-white/15 text-zinc-400'
                      }`}
                    >
                      {dataSaverInput ? '🔋 ON (480p)' : 'OFF (HD)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenSupport) {
                        onClose();
                        onOpenSupport();
                      } else if (onOpenAsiaFlixUse) {
                        onClose();
                        onOpenAsiaFlixUse();
                      }
                    }}
                    className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#e50914]/15 text-[#ff1e56] border border-[#e50914]/30 flex items-center justify-center shrink-0">
                        <HelpCircle className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('helpSupport')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          24/7 VIP support desk &amp; troubleshooting
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubView('about')}
                    className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff7a00]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#ff1e56]/15 text-[#ff7a00] border border-[#ff1e56]/30 flex items-center justify-center shrink-0">
                        <Info className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('aboutApp')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          Terms, privacy, legal &amp; app guide
                        </span>
                      </div>
                    </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-400 shrink-0">
                        <span>Version {appVersion.replace(/^v/i, '')}</span>
                        <ChevronRight className="w-4 h-4 text-zinc-500" />
                      </span>
                    </button>
                </div>
              </div>

              {/* Centered Bottom Outlined Sign Out & Delete My Account Controls */}
              <div className="flex flex-col items-center gap-2.5 pt-2 pb-4">
                <button
                  type="button"
                  onClick={handleSignOutClick}
                  className="w-64 mx-auto py-3 rounded-full border border-[#e50914]/60 bg-[#18070d]/80 hover:bg-[#e50914]/25 text-[#ff1e56] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(229,9,20,0.22)] transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('logOut')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeleteEmailInput(profile.contact || '');
                    setDeletePasswordInput('');
                    setDeleteConfirmChecked(false);
                    setDeleteError(null);
                    setDeleteCountdownStep(null);
                    setDeleteSuccessDone(false);
                    setIsDeleteModalOpen(true);
                  }}
                  className="w-64 mx-auto py-2.5 rounded-full border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-black inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete My Account</span>
                </button>
              </div>

              {/* Delete Account Security Verification & 1-10 Countdown Modal */}
              {isDeleteModalOpen && (
                <div
                  onClick={() => {
                    if (deleteCountdownStep === null) setIsDeleteModalOpen(false);
                  }}
                  className="fixed inset-0 z-[150] bg-black/85 max-md:bg-[#07080f] backdrop-blur-md flex items-center justify-center p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-md rounded-3xl bg-[#10111a] border border-red-500/40 shadow-[0_25px_80px_rgba(229,9,20,0.35)] p-6 space-y-4"
                  >
                    {deleteCountdownStep !== null ? (
                      <div className="py-6 flex flex-col items-center text-center space-y-4">
                        <div className="relative w-28 h-28 flex items-center justify-center">
                          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                            <circle
                              cx="60"
                              cy="60"
                              r="48"
                              fill="none"
                              stroke="rgba(255,255,255,0.1)"
                              strokeWidth="8"
                            />
                            <circle
                              cx="60"
                              cy="60"
                              r="48"
                              fill="none"
                              stroke={deleteSuccessDone ? '#10b981' : 'url(#afpDeleteGrad)'}
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray={2 * Math.PI * 48}
                              strokeDashoffset={
                                2 * Math.PI * 48 * (1 - Math.min(10, deleteCountdownStep) / 10)
                              }
                              className="transition-all duration-300 ease-linear"
                            />
                            <defs>
                              <linearGradient id="afpDeleteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#e50914" />
                                <stop offset="50%" stopColor="#ff1e56" />
                                <stop offset="100%" stopColor="#ff7a00" />
                              </linearGradient>
                            </defs>
                          </svg>
                          <span className="absolute text-2xl font-black text-white font-mono">
                            {deleteSuccessDone ? '✓' : deleteCountdownStep}
                          </span>
                        </div>

                        {deleteSuccessDone ? (
                          <div className="space-y-1">
                            <h4 className="text-base font-black text-emerald-400">
                              ✅ Account Deleted Successfully
                            </h4>
                            <p className="text-xs text-zinc-400">
                              Redirecting to Sign Up...
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <h4 className="text-base font-black text-white">
                              Verifying &amp; Deleting Account ({deleteCountdownStep}/10)
                            </h4>
                            <p className="text-xs text-zinc-400">
                              Permanently removing your account credentials from this device...
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/40 text-red-400 flex items-center justify-center">
                              <Trash2 className="w-4 h-4" />
                            </span>
                            <div>
                              <h4 className="text-base font-black text-white">
                                Delete My Account
                              </h4>
                              <p className="text-[11px] text-zinc-400">
                                Security verification required
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsDeleteModalOpen(false)}
                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <form onSubmit={(e) => void handleStartDeleteAccountFlow(e)} className="space-y-3">
                          <div className="relative">
                            <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              maxLength={64}
                              value={deleteEmailInput}
                              onChange={(e) => setDeleteEmailInput(e.target.value)}
                              placeholder="Registered Gmail / Email"
                              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#07070c] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                            />
                          </div>

                          <div className="relative">
                            <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type={showDeletePassword ? 'text' : 'password'}
                              maxLength={32}
                              value={deletePasswordInput}
                              onChange={(e) => setDeletePasswordInput(e.target.value)}
                              placeholder="Account Password"
                              className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#07070c] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowDeletePassword((v) => !v)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              {showDeletePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>

                          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={deleteConfirmChecked}
                              onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                              className="w-4 h-4 mt-0.5 accent-[#e50914] shrink-0"
                            />
                            <span className="text-xs font-bold text-red-200 leading-snug">
                              Confirm you want to permanently delete your account
                            </span>
                          </label>

                          {deleteError && (
                            <p className="text-xs font-bold text-[#ff4d6d] bg-[#1a070d] border border-[#e50914]/40 rounded-xl px-3 py-2">
                              {deleteError}
                            </p>
                          )}

                          <div className="flex items-center gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setIsDeleteModalOpen(false)}
                              className="flex-1 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-xs font-black text-white shadow-[0_0_20px_rgba(229,9,20,0.45)] cursor-pointer"
                            >
                              Delete Account
                            </button>
                          </div>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              )}

            </>
          )}

          {/* SUBVIEW: FULL WATCH HISTORY */}
          {subView === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-white">Watch History</h3>
                {watchHistoryItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1a070d] border border-[#e50914]/40 text-[#ff4d6d] text-xs font-black cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All</span>
                  </button>
                )}
              </div>
              {watchHistoryItems.length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-2">
                  <History className="w-8 h-8 text-zinc-500 mx-auto" />
                  <p className="text-sm font-black text-white">Watch History Is Empty</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {watchHistoryItems.map(({ dramaId, drama, entry }) => {
                    const pct =
                      entry.duration > 0
                        ? Math.min(100, Math.round((entry.currentTime / entry.duration) * 100))
                        : 0;
                    return (
                      <div
                        key={dramaId}
                        className="w-full flex items-center gap-2.5 p-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 hover:border-[#ff1e56]/50"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDrama(drama, entry.ep || 1, entry.track || 'Hindi Dubbed');
                          }}
                          className="min-w-0 flex-1 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <img
                            src={drama.poster}
                            alt={drama.title}
                            referrerPolicy="no-referrer"
                            className="w-12 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-black text-white truncate">{drama.title}</h4>
                              <span className="text-[11px] font-bold text-[#ff7a00] shrink-0">
                                {isMovieContent(drama) ? 'Full Movie' : `EP ${entry.ep || 1}`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-zinc-400">
                              <span>{entry.track}</span>
                              <span>
                                {formatTimeSeconds(entry.currentTime)} / {formatTimeSeconds(entry.duration)}
                              </span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveHistoryItem(dramaId)}
                          className="p-2 rounded-xl bg-[#1a070d] border border-[#e50914]/40 text-[#ff4d6d] hover:bg-[#e50914] hover:text-white cursor-pointer shrink-0"
                          title="Remove from Watch History"
                          aria-label="Remove from Watch History"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW: FULL OFFLINE DOWNLOADS */}
          {subView === 'downloads' && (
            <div className="space-y-3">
              <h3 className="text-base font-black text-white">Offline Downloads Vault</h3>
              {Object.values(activeTransfers).length > 0 && (
                <div className="space-y-2">
                  {Object.values(activeTransfers).map((tr) => (
                    <div
                      key={tr.key}
                      className="p-3.5 rounded-2xl bg-[#12141c] border border-amber-500/45 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-white truncate">
                            {tr.dramaTitle} • Ep {tr.epNum}
                          </p>
                          <p className="text-[11px] text-amber-300 font-bold tabular-nums">
                            {(tr.loadedBytes / (1024 * 1024)).toFixed(1)} MB
                            {tr.totalBytes > 0 ? ` / ${(tr.totalBytes / (1024 * 1024)).toFixed(1)} MB` : ''} · {tr.pct}% · {(tr.speedBps / (1024 * 1024)).toFixed(1)} MB/s
                            {tr.speedBps > 0 && tr.totalBytes > tr.loadedBytes
                              ? ` · ~${Math.max(1, Math.ceil((tr.totalBytes - tr.loadedBytes) / tr.speedBps))}s`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => cancelOfflineTransfer(tr.key)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#e50914] hover:bg-[#ff1e56] text-white text-[11px] font-black cursor-pointer shrink-0 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#f59e0b] transition-all duration-150"
                          style={{ width: `${tr.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {offlineItems.length === 0 && Object.values(activeTransfers).length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-[#12141c] border border-white/15 space-y-2">
                  <Download className="w-8 h-8 text-[#ff1e56] mx-auto" />
                  <p className="text-sm font-black text-white">No Offline Downloads Yet</p>
                  <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                    Tap Save on any episode inside the installed app to watch smoothly offline.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {offlineItems.map((item) => {
                    const drama = dramaById.get(item.dramaId);
                    const isItemMovie = isMovieContent(drama);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 p-3 rounded-2xl bg-[#12141c] border border-white/15 hover:border-[#e50914]/55 transition-colors"
                      >
                        <img
                          src={item.poster || drama?.poster || ''}
                          alt={item.dramaTitle}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-14 h-20 rounded-xl object-cover shrink-0 border border-white/15 bg-zinc-900"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h4 className="text-sm font-black text-white truncate">{item.dramaTitle}</h4>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-[#e50914] text-white text-[10px] font-black">
                              {isItemMovie ? 'Full Movie' : `EP ${item.epNum}`}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#1d202c] border border-white/10 text-zinc-200 text-[10px]">
                              {item.track}
                            </span>
                            <span className="text-amber-300 tabular-nums text-[10.5px]">
                              {formatBytesReadable(item.sizeBytes)}
                            </span>
                          </div>
                          {item.track.toLowerCase().includes('fan') && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0d241b] border border-emerald-500/40 text-emerald-300 text-[9.5px] font-extrabold">
                              🔒 Saved with Hindi Fan-Dub Audio · In-App Only
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handlePlayOfflineVaultItem(item)}
                            className="px-3.5 py-2 rounded-xl bg-[#e50914] hover:bg-[#ff1e56] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                            <span>Play Offline</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOffline(item.key)}
                            className="p-2 rounded-xl bg-[#1a1d28] hover:bg-[#e50914] border border-white/15 text-zinc-200 hover:text-white cursor-pointer transition-colors"
                            aria-label="Delete Offline Episode"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW: EDIT PROFILE & PLAYBACK PREFERENCES */}
          {subView === 'edit' && (
            <form onSubmit={(e) => void handleSaveHubSettings(e)} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-white">Edit Profile</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCropEditor({
                        mode: 'avatar',
                        rawUrl: isValidPhoto(activePhoto) ? activePhoto : '',
                        zoom: 1,
                        panX: 0,
                        panY: 0,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#e50914]/20 to-[#ff1e56]/20 border border-[#ff1e56]/40 text-xs font-bold text-white cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#ff1e56]" />
                    <span>Edit Photo &amp; Cover</span>
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] text-sm font-bold text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">Username</label>
                    <input
                      type="text"
                      maxLength={24}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value.replace(/\s+/g, ''))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] text-sm font-bold text-white outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Email Address / Gmail
                  </label>
                  <input
                    type="email"
                    maxLength={64}
                    value={contactInput}
                    onChange={(e) => setContactInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] text-sm font-bold text-white outline-none"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Default Audio Track
                    </label>
                    <select
                      value={audioInput}
                      onChange={(e) => setAudioInput(e.target.value as AudioType)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#050509] border border-white/12 text-xs font-bold text-white outline-none"
                    >
                      <option value="Hindi Dubbed">Hindi Dubbed (Official)</option>
                      <option value="Hindi Fan Dubbed">Hindi Fan Dubbed</option>
                      <option value="Original / Eng Sub">Original / Eng Sub</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Default Subtitles
                    </label>
                    <select
                      value={subLangInput}
                      onChange={(e) => setSubLangInput(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#050509] border border-white/12 text-xs font-bold text-white outline-none"
                    >
                      <option value="off">Off</option>
                      <option value="hi">Hindi</option>
                      <option value="hinglish">Hinglish</option>
                      <option value="en">English</option>
                      <option value="ur">Urdu</option>
                      <option value="bn">Bengali</option>
                      <option value="ta">Tamil</option>
                      <option value="te">Telugu</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <label className="flex items-center justify-between p-3 rounded-xl bg-[#050509] border border-white/10 cursor-pointer">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#ff7a00]" />
                      Auto-Skip Intro (+85s)
                    </span>
                    <input
                      type="checkbox"
                      checked={autoSkipIntroInput}
                      onChange={(e) => {
                        setAutoSkipIntroInput(e.target.checked);
                        setAutoSkipIntroPref(e.target.checked);
                      }}
                      className="w-4 h-4 accent-[#ff1e56]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl bg-[#050509] border border-white/10 cursor-pointer">
                    <span className="text-xs font-bold text-white">Auto-Play Next Episode</span>
                    <input
                      type="checkbox"
                      checked={autoPlayNextInput}
                      onChange={(e) => setAutoPlayNextInput(e.target.checked)}
                      className="w-4 h-4 accent-[#ff1e56]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl bg-[#050509] border border-white/10 cursor-pointer">
                    <span className="text-xs font-bold text-white">Data Saver Mode (480p)</span>
                    <input
                      type="checkbox"
                      checked={dataSaverInput}
                      onChange={(e) => setDataSaverInput(e.target.checked)}
                      className="w-4 h-4 accent-[#ff1e56]"
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_25px_rgba(229,9,20,0.45)] cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}

          {/* SUBVIEW: ACCOUNT SECURITY */}
          {subView === 'security' && (
            <form onSubmit={(e) => void handleSaveHubSettings(e)} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-3">
                <h3 className="text-sm font-black text-white">Account Security</h3>
                <p className="text-xs text-zinc-400">
                  Update your local sign-in password or security PIN for {profile.contact || profile.name}.
                </p>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    maxLength={32}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="New Password or Security PIN"
                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] text-sm font-bold text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_25px_rgba(229,9,20,0.45)] cursor-pointer"
              >
                Update Security Password
              </button>
            </form>
          )}

          {/* SUBVIEW: LIKED REELS */}
          {subView === 'liked' && (
            <div className="space-y-3">
              <h3 className="text-base font-black text-white">Liked Reels ({likedClips.length})</h3>
              {likedClips.length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-2">
                  <Heart className="w-8 h-8 text-[#ff1e56] mx-auto" />
                  <p className="text-sm font-black text-white">No Liked Reels Yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {likedClips.map((clip, idx) => (
                    <button
                      key={`${clip.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenClipById(clip.id);
                      }}
                      className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 border border-white/12 hover:border-[#ff1e56] text-left cursor-pointer"
                    >
                      <img
                        src={clip.poster}
                        alt={clip.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />
                      <div className="absolute bottom-2 inset-x-2">
                        <h4 className="text-xs font-black text-white line-clamp-2">{clip.title}</h4>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW: REMINDERS */}
          {subView === 'reminders' && (
            <div className="space-y-3">
              <h3 className="text-base font-black text-white">Episode Drop Reminders</h3>
              {reminders.length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-2">
                  <Bell className="w-8 h-8 text-[#ff7a00] mx-auto" />
                  <p className="text-sm font-black text-white">No Active Reminders</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reminders.map((rem) => {
                    const drama = dramaById.get(rem.dramaId);
                    const nextDrop = getNextEpisodeDropDate(
                      drama?.schedule || rem.schedule,
                      new Date(countdownNowMs)
                    );
                    const countdown = formatDropCountdown(nextDrop, countdownNowMs);
                    return (
                      <div
                        key={rem.dramaId}
                        className="flex items-center gap-3 p-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12"
                      >
                        <img
                          src={drama?.poster || rem.poster}
                          alt={rem.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-16 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="text-xs font-black text-white truncate">
                            {drama?.title || rem.title}
                          </h4>
                          <p className="text-[11px] text-[#ff7a00] font-bold truncate">
                            {drama?.schedule || rem.schedule}
                          </p>
                          {countdown && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300">
                              <Clock className="w-3 h-3" /> {countdown.formatted}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {drama && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDrama(drama);
                              }}
                              className="p-2 rounded-xl bg-white/10 text-white cursor-pointer"
                            >
                              <Film className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = toggleEpisodeReminder({
                                id: rem.dramaId,
                                title: rem.title,
                                poster: rem.poster,
                                schedule: rem.schedule,
                              });
                              setReminders(res.list);
                            }}
                            className="p-2 rounded-xl bg-[#1a070d] border border-[#e50914]/40 text-[#ff4d6d] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW: EXECUTIVE ABOUT ASIAFLIX PRIME PAGE */}
          {subView === 'about' && (
            <div className="space-y-4">
              <div className="p-5 sm:p-6 rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-4 text-center">
                <img
                  src={transparentLogoSrc}
                  alt="AsiaFlix Prime"
                  referrerPolicy="no-referrer"
                  style={{
                    filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 14px rgba(255,42,133,0.75))',
                    mixBlendMode: 'screen',
                    background: 'transparent',
                  }}
                  className="w-16 h-16 object-contain mx-auto"
                />
                <div className="space-y-2.5">
                  <h3 className="text-xl font-black text-white">AsiaFlix Prime</h3>
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/5 border border-white/12 text-[11px] font-mono font-bold text-zinc-300 whitespace-nowrap select-none">
                    <span>Version {appVersion.replace(/^v/i, '')} • Build 2026.11</span>
                  </div>
                  <div className="text-xs text-zinc-400 max-w-lg mx-auto leading-relaxed pt-1 space-y-2.5 text-left sm:text-center">
                    <p>
                      AsiaFlix Prime is a next-generation Asian cinema, series, and OST streaming platform crafted for instant 1080p playback across K-Dramas, C-Dramas, Asian Movies, and Hindi Dubbed releases.
                    </p>
                    <p>
                      Powered by our Neural AI Voice Dubbing Engine (BGM-Preserved across Hindi, Hinglish, English, Tamil, Telugu, Bengali, Urdu, Marathi, Bhojpuri &amp; Korean) with Male/Female voice personas, multi-language subtitles, and full Wikipedia cast encyclopedias.
                    </p>
                    <p>
                      Enjoy Kinetic Lyric Music Studios (🎵 AsiaFlix Music), Offline Vault caching, Cross-Device Resume Progress, Live Schedule Countdowns, and 1-Tap OTA updates — with zero ads or interruptions.
                    </p>
                  </div>
                </div>

                {/* Official 6-Card Specs Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-left pt-1">
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Launch Edition</p>
                    <p className="text-xs font-black text-white">November 2026</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Stream Engine</p>
                    <p className="text-xs font-black text-white">1080p Ultra-Clear HLS/MP4</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Audio Architecture</p>
                    <p className="text-xs font-black text-white">Hindi • FanDub • AI Dub</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Subtitle Engine</p>
                    <p className="text-xs font-black text-white">15+ Auto-Translated CC</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Music Studio</p>
                    <p className="text-xs font-black text-white">Synced OST &amp; Kinetic Lyrics</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#050509] border border-white/10 space-y-0.5">
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Privacy &amp; Security</p>
                    <p className="text-xs font-black text-white">Device Vault • Zero Tracking</p>
                  </div>
                </div>

                {/* Expandable Legal & Safe-Harbor Cards */}
                <div className="rounded-xl bg-[#050509] border border-white/10 divide-y divide-white/10 text-left overflow-hidden">
                  <div>
                    <button
                      type="button"
                      onClick={() => setAboutAccordion((v) => (v === 'terms' ? 'none' : 'terms'))}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-[#ff1e56]" />
                        <span>Terms of Use</span>
                      </span>
                      {aboutAccordion === 'terms' ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>
                    {aboutAccordion === 'terms' && (
                      <div className="px-3.5 pb-3.5 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
                        <p>
                          1. Personal Streaming Only: AsiaFlix Prime provides a curated catalog interface strictly for personal, non-commercial home viewing.
                        </p>
                        <p>
                          2. Catalog &amp; Track Availability: Episode schedules, Hindi Dubbed / Fan Dubbed tracks, and third-party media mirrors depend on upstream host availability and may update dynamically.
                        </p>
                        <p>
                          3. Responsible Usage: Users agree not to redistribute, scrape, or bypass stream integrity protections across linked external endpoints.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setAboutAccordion((v) => (v === 'privacy' ? 'none' : 'privacy'))}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Privacy Policy</span>
                      </span>
                      {aboutAccordion === 'privacy' ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>
                    {aboutAccordion === 'privacy' && (
                      <div className="px-3.5 pb-3.5 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
                        <p>
                          1. On-Device Data Ownership: Your profile photo, cover banner, watchlist, scene bookmarks, and resume history remain stored securely in local browser/app storage on your device.
                        </p>
                        <p>
                          2. Zero Ad Tracking or Selling: AsiaFlix Prime does not sell, rent, or broker user viewing activity or email data to third-party ad networks.
                        </p>
                        <p>
                          3. Full Control: Signing out or clearing app data immediately erases local preferences without server lock-in.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setAboutAccordion((v) => (v === 'dmca' ? 'none' : 'dmca'))}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Shield className="w-3.5 h-3.5 text-[#ff7a00]" />
                        <span>DMCA Safe-Harbor Notice</span>
                      </span>
                      {aboutAccordion === 'dmca' ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>
                    {aboutAccordion === 'dmca' && (
                      <div className="px-3.5 pb-3.5 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
                        <p>
                          1. Media Indexing Client: AsiaFlix Prime acts strictly as a visual discovery and player interface and does not upload, transcode, or host copyright video binaries on its servers.
                        </p>
                        <p>
                          2. Third-Party Hosts: All linked streams, audio files, and subtitles resolve directly from independent external CDN/cloud storage providers.
                        </p>
                        <p>
                          3. Rapid Takedown Compliance: Valid rights-holder notices submitted through our Support Center or Telegram Help Desk are processed promptly.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setAboutAccordion((v) => (v === 'guidelines' ? 'none' : 'guidelines'))}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                        <span>Community &amp; Content Safety Guidelines</span>
                      </span>
                      {aboutAccordion === 'guidelines' ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>
                    {aboutAccordion === 'guidelines' && (
                      <div className="px-3.5 pb-3.5 text-[11px] text-zinc-400 leading-relaxed space-y-1.5">
                        <p>
                          • Respectful Requests &amp; Support: Keep drama requests, support tickets, and Hype Vibe votes courteous so everyone enjoys timely replies.
                        </p>
                        <p>
                          • Age Ratings &amp; Spoiler Protection: Titles carry clear UA/18+ tags and built-in Anti-Spoiler blur toggles inside episode lists.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Official Support & App Actions */}
                <div className="space-y-2 pt-1">
                  {!isAppInstalled && (onOpenAppDownloadModal || onInstallApp) && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onOpenAppDownloadModal) onOpenAppDownloadModal();
                        else if (onInstallApp) onInstallApp();
                      }}
                      className="w-full p-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Install Official App</span>
                    </button>
                  )}

                  {onOpenAsiaFlixUse && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAsiaFlixUse();
                      }}
                      className="w-full p-3 rounded-xl bg-[#10111a] border border-[#ff7a00]/30 text-[#ff7a00] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>AsiaFlix Use (App &amp; Website Video Guide)</span>
                    </button>
                  )}

                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport();
                      }}
                      className="w-full p-3 rounded-xl bg-[#07070c] border border-white/12 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-[#ff7a00]" />
                      <span>Official Support Center</span>
                    </button>
                  )}

                  <a
                    href="https://t.me/asiaflixprimeofficial"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-3 rounded-xl bg-[#07070c] border border-white/12 text-pink-200 text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4 text-[#ff1e56]" />
                    <span>Official Telegram Channel</span>
                  </a>

                  <a
                    href="https://t.me/+grgdiwbNL6owZWE1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-3 rounded-xl bg-[#07070c] border border-amber-400/30 text-amber-200 text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4 text-[#ff7a00]" />
                    <span>Join Telegram VIP Group</span>
                  </a>

                  {socialLinks?.instagram && (
                    <a
                      href={socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full p-3 rounded-xl bg-gradient-to-r from-fuchsia-500/15 via-pink-500/15 to-amber-500/15 border border-pink-400/35 text-pink-200 text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Instagram className="w-4 h-4 text-fuchsia-400" />
                      <span>Follow on Instagram</span>
                    </a>
                  )}

                  {socialLinks?.facebook && (
                    <a
                      href={socialLinks.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full p-3 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-200 text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Facebook className="w-4 h-4 text-sky-400" />
                      <span>Follow on Facebook</span>
                    </a>
                  )}

                  {socialLinks?.youtube && (
                    <a
                      href={socialLinks.youtube}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full p-3 rounded-xl bg-red-500/15 border border-red-400/35 text-red-200 text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Youtube className="w-4 h-4 text-[#e50914]" />
                      <span>Subscribe on YouTube</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unified Instagram-Style 2-Tab Profile Photo (1:1) & Back Cover Banner (16:9) Editor */}
      {cropEditor && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[130] bg-black/90 max-md:bg-[#07080f] backdrop-blur-xl flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#10111a] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#ff1e56]" />
                <span>Profile Media Studio</span>
              </h4>
              <button
                type="button"
                onClick={() => setCropEditor(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2-Tab Switcher: Main Profile Photo vs Back Cover Banner */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#07070c] border border-white/10">
              <button
                type="button"
                onClick={() =>
                  setCropEditor({
                    mode: 'avatar',
                    rawUrl: isValidPhoto(activePhoto) ? activePhoto : '',
                    zoom: 1,
                    panX: 0,
                    panY: 0,
                  })
                }
                className={`py-2 px-2.5 rounded-xl text-[11px] font-black cursor-pointer transition-all whitespace-nowrap ${
                  cropEditor.mode === 'avatar'
                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                👤 Main Profile Photo
              </button>
              <button
                type="button"
                onClick={() =>
                  setCropEditor({
                    mode: 'cover',
                    rawUrl: coverBannerInput || profile.coverBannerUrl || '',
                    zoom: 1,
                    panX: 0,
                    panY: 0,
                  })
                }
                className={`py-2 px-2.5 rounded-xl text-[11px] font-black cursor-pointer transition-all whitespace-nowrap ${
                  cropEditor.mode === 'cover'
                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                🖼️ Back Cover Banner
              </button>
            </div>

            {cropEditor.rawUrl ? (
              <>
                <div
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    cropDragRef.current = {
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: cropEditor.panX,
                      origY: cropEditor.panY,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!cropDragRef.current) return;
                    const dx = (e.clientX - cropDragRef.current.startX) / 2.2;
                    const dy = (e.clientY - cropDragRef.current.startY) / 2.2;
                    setCropEditor((curr) =>
                      curr
                        ? {
                            ...curr,
                            panX: Math.max(-60, Math.min(60, Math.round(cropDragRef.current!.origX + dx))),
                            panY: Math.max(-60, Math.min(60, Math.round(cropDragRef.current!.origY + dy))),
                          }
                        : null
                    );
                  }}
                  onPointerUp={() => {
                    cropDragRef.current = null;
                  }}
                  onPointerCancel={() => {
                    cropDragRef.current = null;
                  }}
                  className={`relative mx-auto overflow-hidden bg-[#07070c] border-2 border-[#ff1e56] cursor-grab active:cursor-grabbing touch-none select-none ${
                    cropEditor.mode === 'avatar' ? 'w-56 h-56 rounded-full' : 'w-full aspect-video rounded-2xl'
                  }`}
                >
                  <img
                    src={cropEditor.rawUrl}
                    alt="Crop Preview"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={{
                      transform: `translate(${cropEditor.panX}%, ${cropEditor.panY}%) scale(${cropEditor.zoom})`,
                    }}
                    className="w-full h-full object-cover pointer-events-none select-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
                    <span className="flex items-center gap-1">
                      <ZoomIn className="w-3.5 h-3.5 text-[#ff7a00]" />
                      <span>Zoom ({cropEditor.mode === 'avatar' ? '1:1' : '16:9'})</span>
                    </span>
                    <span className="text-[#ff7a00] tabular-nums">{cropEditor.zoom.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={cropEditor.zoom}
                    onChange={(e) =>
                      setCropEditor((curr) => (curr ? { ...curr, zoom: Number(e.target.value) } : null))
                    }
                    className="w-full accent-[#ff1e56] cursor-pointer"
                  />
                  <p className="text-[11px] text-zinc-400 text-center">Drag image to reposition · Use slider to zoom</p>
                </div>
              </>
            ) : (
              <div
                onClick={() =>
                  cropEditor.mode === 'avatar' ? photoInputRef.current?.click() : coverInputRef.current?.click()
                }
                className={`mx-auto border-2 border-dashed border-white/20 hover:border-[#ff1e56] bg-[#07070c] flex flex-col items-center justify-center gap-2 text-center p-4 cursor-pointer transition-colors ${
                  cropEditor.mode === 'avatar' ? 'w-52 h-52 rounded-full' : 'w-full aspect-video rounded-2xl'
                }`}
              >
                <Camera className="w-7 h-7 text-[#ff1e56]" />
                <p className="text-xs font-black text-white">
                  {cropEditor.mode === 'avatar' ? 'Upload Profile Photo (1:1)' : 'Upload Back Cover (16:9)'}
                </p>
                <p className="text-[10px] text-zinc-400">Tap to browse JPG, PNG or WebP</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  cropEditor.mode === 'avatar' ? photoInputRef.current?.click() : coverInputRef.current?.click()
                }
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-black text-white cursor-pointer whitespace-nowrap"
              >
                📤 Upload
              </button>
              {Boolean(cropEditor.rawUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    handleRemovePhoto(cropEditor.mode);
                    setCropEditor((curr) => (curr ? { ...curr, rawUrl: '', zoom: 1, panX: 0, panY: 0 } : null));
                  }}
                  className="py-2.5 px-3 rounded-xl bg-[#e50914]/15 hover:bg-[#e50914]/30 border border-[#e50914]/40 text-xs font-black text-[#ff4d6d] cursor-pointer whitespace-nowrap"
                >
                  🗑️ Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => setCropEditor(null)}
                className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              {Boolean(cropEditor.rawUrl) && (
                <button
                  type="button"
                  onClick={() => void handleApplyCroppedPhoto()}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-xs font-black text-white cursor-pointer shadow-lg whitespace-nowrap"
                >
                  💾 Save Photo
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Offline Vault In-Profile Custom DRM Cinema Player Modal */}
      {offlinePlayerState && (() => {
        const hasAudioTrack = Boolean(offlinePlayerState.audioUrl);
        const subTracks = offlinePlayerState.subTracks || [];
        const activeTrackObj =
          offlineSelectedSubCode !== 'off'
            ? subTracks.find((t) => t.code === offlineSelectedSubCode) ||
              (offlinePlayerState.cues?.length ? { code: 'default', label: 'Subtitles', cues: offlinePlayerState.cues } : undefined)
            : undefined;
        const hasCues = subTracks.length > 0 || Boolean(offlinePlayerState.cues && offlinePlayerState.cues.length > 0);
        const rawOfflineCueText =
          activeTrackObj && offlineCcEnabled
            ? activeTrackObj.cues.find(
                (c) => offlineCurrentTime >= c.start && offlineCurrentTime <= c.end
              )?.text || ''
            : '';
        // Strip SDH noise tags cleanly
        const activeOfflineCue = rawOfflineCueText
          .replace(/\[\s*(?:कोरियाई में|संगीत|हँसी|in korean|in hindi|music|applause|laughter|sighs?)\s*\]/gi, '')
          .replace(/\(\s*(?:कोरियाई में|संगीत|in korean|music|applause|laughter)\s*\)/gi, '')
          .replace(/\n{2,}/g, '\n')
          .trim();

        const syncOfflineAudio = (forceSeek = false) => {
          const vid = offlineVideoRef.current;
          const aud = offlineAudioRef.current;
          if (!vid || !aud || !hasAudioTrack) return;
          if (aud.playbackRate !== vid.playbackRate) aud.playbackRate = vid.playbackRate;
          if (forceSeek || Math.abs(aud.currentTime - vid.currentTime) > 0.3) {
            try { aud.currentTime = vid.currentTime; } catch {}
          }
          aud.muted = offlineMuted;
        };

        const toggleOfflinePlayPause = () => {
          const vid = offlineVideoRef.current;
          if (!vid) return;
          setOfflineShowControls(true);
          if (vid.paused) {
            vid.play().catch(() => {});
            scheduleOfflineControlsHide(true);
          } else {
            vid.pause();
            scheduleOfflineControlsHide(false);
          }
        };

        const seekOfflineBy = (deltaSec: number) => {
          const vid = offlineVideoRef.current;
          if (!vid) return;
          const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : offlineDuration || 0;
          const next = Math.max(0, Math.min(maxDur || vid.currentTime + deltaSec, vid.currentTime + deltaSec));
          vid.currentTime = next;
          setOfflineCurrentTime(next);
          syncOfflineAudio(true);
          setOfflineShowControls(true);
          scheduleOfflineControlsHide(!vid.paused);
        };

        const handleOfflineSeekInput = (val: number) => {
          const vid = offlineVideoRef.current;
          if (!vid) return;
          vid.currentTime = val;
          setOfflineCurrentTime(val);
          syncOfflineAudio(true);
          setOfflineShowControls(true);
          scheduleOfflineControlsHide(!vid.paused);
        };

        const handleOfflineSpeedSelect = (rate: number) => {
          setOfflineSpeed(rate);
          if (offlineVideoRef.current) offlineVideoRef.current.playbackRate = rate;
          if (offlineAudioRef.current) offlineAudioRef.current.playbackRate = rate;
          setOfflineSpeedMenuOpen(false);
          setOfflineShowControls(true);
          scheduleOfflineControlsHide(offlineIsPlaying);
        };

        const handleOfflineToggleMute = () => {
          const nextMuted = !offlineMuted;
          setOfflineMuted(nextMuted);
          if (offlineAudioRef.current && hasAudioTrack) {
            offlineAudioRef.current.muted = nextMuted;
          } else if (offlineVideoRef.current) {
            offlineVideoRef.current.muted = nextMuted;
          }
          setOfflineShowControls(true);
          scheduleOfflineControlsHide(offlineIsPlaying);
        };

        const handleOfflineToggleFullscreen = () => {
          const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
          const isIos =
            /iPad|iPhone|iPod/i.test(ua) ||
            (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
          const stage = offlineStageRef.current;
          if (!stage) return;
          if (isIos) {
            setOfflineIsFullscreen((v) => !v);
            setOfflineShowControls(true);
            scheduleOfflineControlsHide(offlineIsPlaying);
            return;
          }
          if (document.fullscreenElement) {
            try { (screen.orientation as { unlock?: () => void })?.unlock?.(); } catch {}
            try { (window as any).AsiaFlixNative?.exitLandscape?.(); } catch {}
            document.exitFullscreen?.().catch(() => {});
          } else {
            try { (window as any).AsiaFlixNative?.enterLandscape?.(); } catch {}
            stage
              .requestFullscreen?.()
              .then(() => {
                try {
                  (screen.orientation as { lock?: (m: string) => Promise<void> })
                    ?.lock?.('landscape')
                    .catch(() => {});
                } catch {}
              })
              .catch(() => setOfflineIsFullscreen((v) => !v));
          }
          setOfflineShowControls(true);
          scheduleOfflineControlsHide(offlineIsPlaying);
        };

        const progressPct = offlineDuration > 0 ? Math.min(100, Math.max(0, (offlineCurrentTime / offlineDuration) * 100)) : 0;

        return (
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[260] bg-[#07070c] flex flex-col"
          >
            <div className="w-full h-full flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-[#07070c]/95">
                <div className="min-w-0">
                  <p className="text-sm font-black text-white truncate">
                    {offlinePlayerState.item.dramaTitle} · Ep {offlinePlayerState.item.epNum}
                  </p>
                  <p className="text-[11px] text-emerald-400 font-bold truncate">
                    🔒 Offline Vault Protected · {offlinePlayerState.item.track} · {offlinePlayerState.item.quality}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeOfflinePlayer}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Close offline player"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                ref={offlineStageRef}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                className="drm-protected-stage relative flex-1 w-full bg-black select-none overflow-hidden flex items-center justify-center"
              >
                <video
                  ref={offlineVideoRef}
                  src={offlinePlayerState.videoUrl}
                  controls={false}
                  controlsList="nodownload noplaybackrate noremoteplayback"
                  disablePictureInPicture
                  disableRemotePlayback
                  preload="metadata"
                  autoPlay
                  playsInline
                  muted={hasAudioTrack ? true : offlineMuted}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) setOfflineDuration(dur);
                    e.currentTarget.playbackRate = offlineSpeed;
                  }}
                  onPlay={() => {
                    setOfflineIsPlaying(true);
                    scheduleOfflineControlsHide(true);
                    if (hasAudioTrack && offlineAudioRef.current) {
                      syncOfflineAudio(true);
                      offlineAudioRef.current.play().catch(() => {});
                    }
                  }}
                  onPause={() => {
                    setOfflineIsPlaying(false);
                    setOfflineShowControls(true);
                    scheduleOfflineControlsHide(false);
                    offlineAudioRef.current?.pause();
                  }}
                  onWaiting={() => offlineAudioRef.current?.pause()}
                  onPlaying={() => {
                    if (hasAudioTrack && offlineAudioRef.current) {
                      syncOfflineAudio(true);
                      offlineAudioRef.current.play().catch(() => {});
                    }
                  }}
                  onSeeking={() => syncOfflineAudio(true)}
                  onSeeked={() => syncOfflineAudio(true)}
                  onRateChange={(e) => {
                    if (offlineAudioRef.current) offlineAudioRef.current.playbackRate = e.currentTarget.playbackRate;
                  }}
                  onTimeUpdate={(e) => {
                    const ct = e.currentTarget.currentTime;
                    setOfflineCurrentTime(ct);
                    if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                      setOfflineDuration(e.currentTarget.duration);
                    }
                    syncOfflineAudio(false);
                  }}
                  className="w-full h-full object-contain bg-black pointer-events-none"
                />

                {offlinePlayerState.audioUrl && (
                  <audio ref={offlineAudioRef} src={offlinePlayerState.audioUrl} className="hidden" />
                )}

                {/* Transparent DRM overlay to block native long-press Save Video menus on Android/iOS */}
                <div
                  onClick={() => {
                    const next = !offlineShowControls;
                    setOfflineShowControls(next);
                    if (next) scheduleOfflineControlsHide(offlineIsPlaying);
                    else setOfflineSpeedMenuOpen(false);
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  className="absolute inset-0 z-10 cursor-pointer touch-manipulation"
                />

                {/* Cached Offline Subtitles Overlay (bottom-3 hidden / bottom-16 visible) */}
                {activeOfflineCue && (
                  <div
                    className={`pointer-events-none absolute left-3 right-3 z-20 flex justify-center transition-all duration-200 ${
                      offlineShowControls ? 'bottom-16 sm:bottom-20' : 'bottom-3 sm:bottom-6'
                    }`}
                  >
                    <div className="max-w-[92%] rounded-xl bg-black/75 px-3 py-1.5 text-center text-xs sm:text-base font-bold text-white shadow-lg leading-snug whitespace-pre-line">
                      {activeOfflineCue}
                    </div>
                  </div>
                )}

                {/* Center Playback Controls */}
                <div
                  className={`absolute inset-0 z-20 flex items-center justify-center gap-6 sm:gap-10 pointer-events-none transition-opacity duration-200 ${
                    offlineShowControls ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      seekOfflineBy(-10);
                    }}
                    className="pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/65 border border-white/25 text-white flex flex-col items-center justify-center hover:bg-black/85 active:scale-95 transition cursor-pointer"
                    aria-label="Rewind 10 seconds"
                  >
                    <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="text-[8px] font-black -mt-0.5">10</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOfflinePlayPause();
                    }}
                    className="pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#e50914]/90 border border-white/30 text-white flex items-center justify-center shadow-[0_0_24px_rgba(229,9,20,0.55)] hover:bg-[#ff1e56] active:scale-95 transition cursor-pointer"
                    aria-label={offlineIsPlaying ? 'Pause' : 'Play'}
                  >
                    {offlineIsPlaying ? (
                      <Pause className="w-7 h-7 fill-white" />
                    ) : (
                      <Play className="w-7 h-7 fill-white ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      seekOfflineBy(10);
                    }}
                    className="pointer-events-auto w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/65 border border-white/25 text-white flex flex-col items-center justify-center hover:bg-black/85 active:scale-95 transition cursor-pointer"
                    aria-label="Forward 10 seconds"
                  >
                    <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="text-[8px] font-black -mt-0.5">10</span>
                  </button>
                </div>

                {/* Bottom Custom Seek & Control Bar */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 sm:px-4 pt-8 pb-3 transition-opacity duration-200 ${
                    offlineShowControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {/* Draggable Progress Bar */}
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] font-mono font-bold text-white/90 min-w-[40px]">
                      {formatTimeSeconds(offlineCurrentTime)}
                    </span>
                    <div className="relative flex-1 flex items-center">
                      <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#e50914] to-[#ff4d6d]"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={offlineDuration > 0 ? offlineDuration : 100}
                        step={0.1}
                        value={Math.min(offlineCurrentTime, offlineDuration > 0 ? offlineDuration : 100)}
                        onChange={(e) => handleOfflineSeekInput(Number(e.target.value))}
                        aria-label="Seek offline video"
                        className="absolute inset-0 w-full h-5 opacity-0 cursor-pointer"
                      />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-white/75 min-w-[40px] text-right">
                      {formatTimeSeconds(offlineDuration)}
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={toggleOfflinePlayPause}
                        className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        aria-label={offlineIsPlaying ? 'Pause' : 'Play'}
                      >
                        {offlineIsPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                      </button>
                      <button
                        type="button"
                        onClick={handleOfflineToggleMute}
                        className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        aria-label={offlineMuted ? 'Unmute' : 'Mute'}
                      >
                        {offlineMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 relative">
                      {hasCues && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setOfflineSubMenuOpen((prev) => !prev);
                              setOfflineSpeedMenuOpen(false);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                              offlineCcEnabled && offlineSelectedSubCode !== 'off'
                                ? 'bg-[#e50914]/90 border-red-300/60 text-white'
                                : 'bg-white/10 border-white/15 text-zinc-300 hover:text-white'
                            }`}
                          >
                            <Captions className="w-3.5 h-3.5" />
                            <span>
                              {offlineSelectedSubCode === 'off'
                                ? 'CC Off'
                                : (subTracks.find((t) => t.code === offlineSelectedSubCode)?.label || 'CC').slice(0, 10)}
                            </span>
                          </button>
                          {offlineSubMenuOpen && (
                            <div className="absolute right-0 bottom-10 rounded-xl bg-[#0b0d16] border border-white/20 shadow-2xl p-1 flex flex-col min-w-[130px] z-40">
                              <button
                                type="button"
                                onClick={() => {
                                  setOfflineSelectedSubCode('off');
                                  setOfflineCcEnabled(false);
                                  setOfflineSubMenuOpen(false);
                                }}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold text-left cursor-pointer ${
                                  offlineSelectedSubCode === 'off' || !offlineCcEnabled
                                    ? 'bg-[#e50914] text-white'
                                    : 'text-zinc-200 hover:bg-white/10'
                                }`}
                              >
                                Off
                              </button>
                              {subTracks.map((tr) => (
                                <button
                                  key={tr.code}
                                  type="button"
                                  onClick={() => {
                                    setOfflineSelectedSubCode(tr.code);
                                    setOfflineCcEnabled(true);
                                    setOfflineSubMenuOpen(false);
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold text-left cursor-pointer ${
                                    offlineCcEnabled && offlineSelectedSubCode === tr.code
                                      ? 'bg-[#e50914] text-white'
                                      : 'text-zinc-200 hover:bg-white/10'
                                  }`}
                                >
                                  {tr.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setOfflineSpeedMenuOpen((prev) => !prev)}
                          className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                        >
                          <Gauge className="w-3.5 h-3.5" />
                          <span>{offlineSpeed}x</span>
                        </button>
                        {offlineSpeedMenuOpen && (
                          <div className="absolute right-0 bottom-10 rounded-xl bg-[#0b0d16] border border-white/20 shadow-2xl p-1 flex flex-col min-w-[74px] z-40">
                            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => handleOfflineSpeedSelect(rate)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left cursor-pointer ${
                                  offlineSpeed === rate
                                    ? 'bg-[#e50914] text-white'
                                    : 'text-zinc-200 hover:bg-white/10'
                                }`}
                              >
                                {rate}x
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleOfflineToggleFullscreen}
                        className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        aria-label={offlineIsFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      >
                        {offlineIsFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(screenBContent, document.body) : null;
};
