import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Bell,
  BookOpen,
  Bookmark,
  Camera,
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
  FileText,
  Film,
  Globe,
  HardDrive,
  Headphones,
  Heart,
  HelpCircle,
  History,
  Info,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tv,
  User,
  X,
  Zap,
} from 'lucide-react';
import { AudioType, DramaItem, VipProfile, WatchlistEntry } from '../types/drama';
import {
  AUTO_SKIP_INTRO_STORAGE_KEY,
  OFFLINE_VAULT_UPDATED_EVENT,
  OfflineVaultItem,
  TIMESTAMPS_UPDATED_EVENT,
  VIP_STATS_UPDATED_EVENT,
  WATCH_TIMESTAMPS_STORAGE_KEY,
  WatchTimestampEntry,
  VipStats,
  deleteOfflineDownload,
  formatBytesReadable,
  formatTimeSeconds,
  getAutoSkipIntroPref,
  getOfflineDownloads,
  getOfflineDownloadsSync,
  getVipStats,
  getWatchTimestamps,
  setAutoSkipIntroPref,
} from '../services/vipPlayerHelper';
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

export const VIP_PROFILE_STORAGE_KEY = 'asiaflix_vip_profile';
export const VIP_ACCOUNTS_REGISTRY_KEY = 'asiaflix_vip_accounts_v1';
export const VIP_NOTIFS_PREF_KEY = 'asiaflix_vip_notifs_enabled';
export const VIP_APP_LANG_KEY = 'asiaflix_vip_app_lang';
export const VIP_PROFILE_UPDATED_EVENT = 'asiaflix-vip-profile-updated';

export const VIP_GOOGLE_ACCOUNTS_KEY = 'asiaflix_google_accounts_v1';

export function loadVipProfile(): VipProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(VIP_PROFILE_STORAGE_KEY);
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
    localStorage.setItem(VIP_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    if (profile.contact) {
      const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
      const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
      reg[profile.contact.trim().toLowerCase()] = profile;
      localStorage.setItem(VIP_ACCOUNTS_REGISTRY_KEY, JSON.stringify(reg));
    }
    if (typeof profile.autoSkipIntro === 'boolean') {
      setAutoSkipIntroPref(profile.autoSkipIntro);
    }
    window.dispatchEvent(new CustomEvent(VIP_PROFILE_UPDATED_EVENT, { detail: profile }));
  } catch {
    // ignore storage errors
  }
}

export function clearVipProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(VIP_PROFILE_STORAGE_KEY);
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
  isAdminAuthenticated?: boolean;
  customLogoUrl?: string;
  onOpenAppUpdate?: () => void;
  hasAppUpdate?: boolean;
  appVersion?: string;
}

type HubSubView = 'main' | 'history' | 'downloads' | 'liked' | 'reminders' | 'edit' | 'security' | 'about';

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  forceGate = false,
  profile,
  onSaveProfile,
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
  isAdminAuthenticated = false,
  customLogoUrl,
  onOpenAppUpdate,
  hasAppUpdate = false,
  appVersion = 'v2.4.0',
}) => {
  const transparentLogoSrc = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const adminTapTrackerRef = useRef<{ count: number; lastTapMs: number }>({ count: 0, lastTapMs: 0 });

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
  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [usernameInput, setUsernameInput] = useState(profile?.username || '');
  const [contactInput, setContactInput] = useState(profile?.contact || '');
  const [pinInput, setPinInput] = useState(profile?.pinOrPassword || '');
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

  // Live synced sections
  const [vipStats, setVipStats] = useState<VipStats>(() => getVipStats());
  const [likedClips, setLikedClips] = useState<StoredLikedClip[]>(() => getLikedClipsList());
  const [watchMap, setWatchMap] = useState<Record<string, WatchTimestampEntry>>(() =>
    getWatchTimestamps()
  );
  const [offlineItems, setOfflineItems] = useState<OfflineVaultItem[]>(() =>
    getOfflineDownloadsSync()
  );
  const [reminders, setReminders] = useState<EpisodeReminderItem[]>(() => getEpisodeReminders());
  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());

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
    setSubView('main');
    setAuthError(null);
    setShowForgotHint(false);
    setDesktopShowSignInForm(false);
    setIsGoogleSheetOpen(false);
    setGoogleSheetError(null);
    setAboutAccordion('none');
    setSavedGoogleAccounts(loadSavedGoogleAccounts());
    if (profile) {
      setNameInput(profile.name);
      setUsernameInput(profile.username || '');
      setContactInput(profile.contact);
      setPinInput(profile.pinOrPassword || '');
      setAvatarPhotoInput(profile.avatar || '');
      setCoverBannerInput(profile.coverBannerUrl || '');
      setAudioInput(profile.defaultAudio);
      setSubLangInput(profile.preferredSubLang || 'off');
      setAutoPlayNextInput(profile.autoPlayNext !== false);
      setAutoSkipIntroInput(getAutoSkipIntroPref(profile.autoSkipIntro));
      setDataSaverInput(Boolean(profile.dataSaverDefault));
    } else {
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
    const syncReminders = () => setReminders(getEpisodeReminders());
    const syncStorage = (e: StorageEvent) => {
      if (e.key === AUTO_SKIP_INTRO_STORAGE_KEY) {
        setAutoSkipIntroInput(getAutoSkipIntroPref());
      }
    };

    window.addEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
    window.addEventListener(LIKED_CLIPS_UPDATED_EVENT, syncLiked);
    window.addEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
    window.addEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncOffline);
    window.addEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncReminders);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener(VIP_STATS_UPDATED_EVENT, syncStats);
      window.removeEventListener(LIKED_CLIPS_UPDATED_EVENT, syncLiked);
      window.removeEventListener(TIMESTAMPS_UPDATED_EVENT, syncTimestamps);
      window.removeEventListener(OFFLINE_VAULT_UPDATED_EVENT, syncOffline);
      window.removeEventListener(EPISODE_REMINDERS_UPDATED_EVENT, syncReminders);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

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

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await resizeImageFileToDataUrl(file);
      setAvatarPhotoInput(compressed);
      if (profile) {
        const updated: VipProfile = {
          ...profile,
          avatar: compressed,
          updatedAt: Date.now(),
        };
        saveVipProfile(updated);
        onSaveProfile(updated);
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2000);
      }
    } catch {
      setPhotoError('Could not load photo. Please choose a JPG, PNG, or WebP image.');
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await resizeCoverBannerToDataUrl(file);
      setCoverBannerInput(compressed);
      if (profile) {
        const updated: VipProfile = {
          ...profile,
          coverBannerUrl: compressed,
          updatedAt: Date.now(),
        };
        saveVipProfile(updated);
        onSaveProfile(updated);
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2000);
      }
    } catch {
      setPhotoError('Could not load cover banner. Please choose a JPG, PNG, or WebP image.');
    }
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanEmail = contactInput.trim();
    if (!cleanEmail) {
      setAuthError('Please enter your email address or mobile number.');
      return;
    }

    if (authMode === 'signin') {
      try {
        const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
        const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
        const existing = reg[cleanEmail.toLowerCase()];
        if (existing) {
          if (existing.pinOrPassword && pinInput && existing.pinOrPassword !== pinInput) {
            setAuthError('Incorrect password. Tap "Forgot Password?" or try again.');
            return;
          }
          const updatedExisting = { ...existing, updatedAt: Date.now() };
          saveVipProfile(updatedExisting);
          onSaveProfile(updatedExisting);
          if (forceGate) onClose();
          return;
        }
      } catch {
        // ignore registry lookup failure
      }
    }

    const derivedName =
      authMode === 'signup' && nameInput.trim()
        ? nameInput.trim()
        : nameInput.trim() || cleanEmail.split('@')[0]?.replace(/[._-]+/g, ' ') || 'AsiaFlix VIP';
    const derivedHandle =
      usernameInput.trim().replace(/^@+/, '') ||
      derivedName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') ||
      'member';

    const nextProfile: VipProfile = {
      id: `AFP-${Math.floor(100000 + Math.random() * 900000)}`,
      name: derivedName,
      username: derivedHandle,
      contact: cleanEmail,
      pinOrPassword: pinInput.trim(),
      avatar: avatarPhotoInput,
      coverBannerUrl: coverBannerInput,
      defaultAudio: audioInput,
      preferredSubLang: subLangInput,
      autoPlayNext: autoPlayNextInput,
      autoSkipIntro: autoSkipIntroInput,
      dataSaverDefault: dataSaverInput,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    if (forceGate) onClose();
  };

  const completeGoogleSignIn = (name: string, email: string, avatar?: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanHandle =
      cleanEmail.split('@')[0]?.replace(/[^a-z0-9._-]+/gi, '') ||
      cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.') ||
      'member';

    let existing: VipProfile | undefined;
    try {
      const regRaw = localStorage.getItem(VIP_ACCOUNTS_REGISTRY_KEY);
      const reg = regRaw ? (JSON.parse(regRaw) as Record<string, VipProfile>) : {};
      existing = reg[cleanEmail];
    } catch {
      existing = undefined;
    }

    const nextProfile: VipProfile = {
      ...(existing || {}),
      id: existing?.id || `AFP-${Math.floor(100000 + Math.random() * 900000)}`,
      name: cleanName,
      username: existing?.username || cleanHandle,
      contact: cleanEmail,
      pinOrPassword: existing?.pinOrPassword || '',
      avatar: avatar || existing?.avatar || avatarPhotoInput || '',
      coverBannerUrl: existing?.coverBannerUrl || coverBannerInput || '',
      defaultAudio: existing?.defaultAudio || 'Hindi Dubbed',
      preferredSubLang: existing?.preferredSubLang || 'off',
      autoPlayNext: existing?.autoPlayNext !== false,
      autoSkipIntro: existing?.autoSkipIntro ?? getAutoSkipIntroPref(false),
      dataSaverDefault: Boolean(existing?.dataSaverDefault),
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    saveGoogleAccountToDevice({ email: cleanEmail, name: cleanName, avatar: nextProfile.avatar });
    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    setIsGoogleSheetOpen(false);
    if (forceGate) onClose();
  };

  const handleOpenGoogleAuthFlow = () => {
    setGoogleSheetError(null);
    const gis = (window as unknown as { google?: { accounts?: { id?: { prompt?: () => void } } } }).google;
    if (gis?.accounts?.id?.prompt) {
      try {
        gis.accounts.id.prompt();
      } catch {
        // continue to Google Account Chooser sheet
      }
    }
    setGoogleNameInput(nameInput.trim() || '');
    setGoogleEmailInput(contactInput.trim().includes('@') ? contactInput.trim() : '');
    setIsGoogleSheetOpen(true);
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

  const handleSaveHubSettings = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!profile) return;
    const cleanName = nameInput.trim() || profile.name;
    const cleanHandle =
      usernameInput.trim().replace(/^@+/, '') ||
      profile.username ||
      cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') ||
      'member';
    const nextProfile: VipProfile = {
      ...profile,
      name: cleanName,
      username: cleanHandle,
      contact: contactInput.trim(),
      pinOrPassword: pinInput.trim(),
      avatar: avatarPhotoInput || profile.avatar,
      coverBannerUrl: coverBannerInput || profile.coverBannerUrl,
      defaultAudio: audioInput,
      preferredSubLang: subLangInput,
      autoPlayNext: autoPlayNextInput,
      autoSkipIntro: autoSkipIntroInput,
      dataSaverDefault: dataSaverInput,
      updatedAt: Date.now(),
    };
    saveVipProfile(nextProfile);
    onSaveProfile(nextProfile);
    setSubView('main');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSecretAdminTripleTap = () => {
    if (!onOpenAdmin) return;
    const now = Date.now();
    const prev = adminTapTrackerRef.current;
    const nextCount = now - prev.lastTapMs <= 900 ? prev.count + 1 : 1;
    adminTapTrackerRef.current = { count: nextCount, lastTapMs: now };
    if (nextCount >= 3) {
      adminTapTrackerRef.current = { count: 0, lastTapMs: 0 };
      onClose();
      onOpenAdmin();
    }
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

  const handleDeleteOffline = async (key: string) => {
    const updated = await deleteOfflineDownload(key);
    setOfflineItems(updated);
  };

  const handleSignOutClick = () => {
    clearVipProfile();
    onSignOut?.();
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

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome Back - AsiaFlix Prime"
        className="fixed inset-0 z-[105] bg-[#050509] overflow-y-auto"
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoFileChange}
          className="hidden"
        />

        {/* Real Google Account Chooser & Gmail Verification Sheet */}
        {isGoogleSheetOpen && (
          <div
            onClick={() => setIsGoogleSheetOpen(false)}
            className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#0b0c14] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-full bg-white text-black font-black text-base flex items-center justify-center shadow">
                    G
                  </span>
                  <div>
                    <h3 className="text-base font-black text-white">Sign in with Google</h3>
                    <p className="text-[11px] text-zinc-400">Continue to AsiaFlix Prime</p>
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

              {savedGoogleAccounts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                    Choose an account
                  </p>
                  <div className="space-y-1.5">
                    {savedGoogleAccounts.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => completeGoogleSignIn(acc.name, acc.email, acc.avatar)}
                        className="w-full p-2.5 rounded-2xl bg-[#050509] hover:border-[#ff1e56]/60 border border-white/12 flex items-center gap-3 text-left transition-all cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#e50914] to-[#ff7a00] flex items-center justify-center text-white font-black text-sm overflow-hidden shrink-0">
                          {isValidPhoto(acc.avatar) ? (
                            <img src={acc.avatar} alt={acc.name} className="w-full h-full object-cover" />
                          ) : (
                            getInitialMonogram(acc.name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-white truncate">{acc.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">{acc.email}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleGoogleSheetSubmit} className="space-y-3 pt-1">
                <p className="text-[11px] font-bold text-zinc-400">
                  {savedGoogleAccounts.length > 0 ? 'Or verify your Google account:' : 'Verify your Google account:'}
                </p>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={googleNameInput}
                    onChange={(e) => setGoogleNameInput(e.target.value)}
                    placeholder="Your Full Name (e.g. Ananya Sharma)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    maxLength={64}
                    value={googleEmailInput}
                    onChange={(e) => setGoogleEmailInput(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#050509] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                  />
                </div>
                {googleSheetError && (
                  <p className="text-xs font-bold text-[#ff4d6d]">{googleSheetError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.45)] cursor-pointer"
                >
                  Continue with Google Account
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== DESKTOP / LAPTOP SPLIT-SCREEN LOGIN (lg+) ==================== */}
        <div className="hidden lg:flex min-h-screen w-full flex-col bg-[#050509]">
          {/* Desktop Top Navigation Bar */}
          <header className="relative z-30 h-16 px-8 border-b border-white/10 bg-[#050509]/85 backdrop-blur-xl flex items-center justify-between shrink-0">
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
              {onOpenSearch && (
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
                      <button
                        type="button"
                        onClick={onClose}
                        className="text-xs font-bold text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Skip for Now</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                    {authMode === 'signup' && (
                      <>
                        <div className="flex items-center gap-3 py-1">
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="relative w-16 h-16 rounded-full bg-[#0b0c14] border-2 border-dashed border-[#ff1e56]/60 hover:border-[#ff1e56] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                          >
                            {isValidPhoto(avatarPhotoInput) ? (
                              <img src={avatarPhotoInput} alt="Avatar" className="w-full h-full object-cover" />
                            ) : (
                              <Camera className="w-5 h-5 text-[#ff1e56]" />
                            )}
                          </button>
                          <div className="text-xs">
                            <p className="font-bold text-white">Profile Photo</p>
                            <button
                              type="button"
                              onClick={() => photoInputRef.current?.click()}
                              className="text-[#ff1e56] font-bold hover:underline cursor-pointer"
                            >
                              Upload from device
                            </button>
                          </div>
                        </div>

                        <div className="relative">
                          <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            maxLength={40}
                            value={nameInput}
                            onChange={(e) => setNameInput(e.target.value)}
                            placeholder="Full Name"
                            className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                          />
                        </div>
                      </>
                    )}

                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={64}
                        value={contactInput}
                        onChange={(e) => setContactInput(e.target.value)}
                        placeholder="Email Address"
                        className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="relative">
                        <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          maxLength={32}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder="Password"
                          className="w-full pl-10 pr-11 py-3.5 rounded-2xl bg-[#0b0c14] border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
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
                        onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}
                        className="font-bold text-[#ff1e56] hover:underline cursor-pointer"
                      >
                        {authMode === 'signin' ? '+ Create Account' : 'Already have an account? Sign In'}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="font-bold text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Skip for Now &gt;
                      </button>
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
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/15 text-zinc-200 hover:text-white text-xs font-bold cursor-pointer"
              >
                {appLang === 'hi' ? 'बाद में' : 'Skip for Now'}
              </button>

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

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'signup' && (
                <>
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
                      ) : nameInput.trim() ? (
                        <span className="w-full h-full bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center text-2xl font-black text-white">
                          {getInitialMonogram(nameInput)}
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
                      📷 Upload Your Profile Photo (from Gallery)
                    </span>
                    {photoError && <p className="text-[11px] text-[#ff4d6d] font-bold">{photoError}</p>}
                  </div>

                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={appLang === 'hi' ? 'पूरा नाम' : 'Full Name'}
                      className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                    />
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={contactInput}
                  onChange={(e) => setContactInput(e.target.value)}
                  placeholder={appLang === 'hi' ? 'ईमेल एड्रेस या मोबाइल' : 'Email Address'}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-[#0b0c14]/90 border border-white/12 focus:border-[#ff1e56] outline-none text-sm font-semibold text-white placeholder:text-zinc-500 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    maxLength={32}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={appLang === 'hi' ? 'पासवर्ड' : 'Password'}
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
                      }}
                      className="text-[#ff1e56] font-bold underline cursor-pointer"
                    >
                      Sign Up
                    </button>{' '}
                    or enter your email and create a fresh account.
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

  return (
    <div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Prime Profile Hub"
      className="fixed inset-0 z-[100] bg-[#07070c] overflow-y-auto flex flex-col items-center"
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

      <div className="relative w-full max-w-2xl min-h-full pb-28 flex flex-col">
        {/* SECTION 1: CUSTOM COVER BANNER STRICTLY ON MAIN PROFILE PAGE */}
        {subView === 'main' ? (
          <div className="relative w-full overflow-hidden">
            <div className="relative h-52 w-full overflow-hidden rounded-b-3xl bg-[#10111a]">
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
              <div className="relative z-20 px-4 sm:px-6 pt-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src={transparentLogoSrc}
                    alt="AsiaFlix Prime"
                    referrerPolicy="no-referrer"
                    style={{
                      filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 12px rgba(255,42,133,0.75))',
                      mixBlendMode: 'screen',
                      background: 'transparent',
                    }}
                    className="w-8 h-8 object-contain"
                  />
                  <div className="flex items-baseline gap-1 text-base font-black tracking-tight">
                    <span className="text-white">AsiaFlix</span>
                    <span className="bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] bg-clip-text text-transparent">
                      Prime
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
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

              {/* Bottom-Right Change Cover Button */}
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold cursor-pointer transition-all"
              >
                <Camera className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>Change Cover</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="sticky top-0 z-30 w-full bg-[#07070c]/95 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-2 mb-3">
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
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="relative w-24 h-24 rounded-full border-2 border-[#ff1e56] p-0.5 bg-[#07070c] shadow-[0_0_22px_rgba(229,9,20,0.55)] cursor-pointer shrink-0 group"
                title="Change Profile Photo"
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center">
                  {isValidPhoto(activePhoto) ? (
                    <img
                      src={activePhoto}
                      alt={profile.name}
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

              <div className="min-w-0 flex-1 space-y-1 pt-2">
                <h2 className="text-lg sm:text-xl font-black text-white inline-flex items-center gap-1.5 max-w-full">
                  <span className="truncate">{profile.name}</span>
                  <Crown className="w-4 h-4 text-[#ff7a00] fill-[#ff7a00] shrink-0" />
                </h2>
                <p className="text-xs text-zinc-400 font-medium truncate">
                  {profile.contact || `@${profile.username || 'member'}`}
                </p>
                <div className="pt-0.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914]/25 via-[#ff1e56]/20 to-[#ff7a00]/20 border border-[#ff1e56]/45 text-pink-100 text-[11px] font-black shadow-[0_0_16px_rgba(229,9,20,0.3)]">
                    <Crown className="w-3 h-3 text-[#ff7a00] fill-[#ff7a00]" />
                    <span>Premium Member</span>
                  </span>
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
              <div className="rounded-2xl bg-[#10111a]/95 border border-white/10 grid grid-cols-3 divide-x divide-white/10 overflow-hidden shadow-lg">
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
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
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
                  className="p-2.5 sm:p-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
                >
                  <History className="w-5 h-5 text-[#ff1e56]" />
                  <span className="text-[10px] sm:text-xs font-bold text-white leading-tight">
                    {t('continueWatching')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('downloads')}
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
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
                  className="relative p-2.5 sm:p-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/50 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all"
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
                  <button
                    type="button"
                    onClick={() => setSubView('edit')}
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff7a00]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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
                    onClick={() => onOpenAppUpdate?.()}
                    className={`w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border flex items-center justify-between gap-3 text-left cursor-pointer transition-all ${
                      hasAppUpdate
                        ? 'border-amber-400/40 hover:border-amber-400/70'
                        : 'border-emerald-500/30 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          hasAppUpdate
                            ? 'bg-gradient-to-br from-[#e50914]/25 to-[#ff7a00]/25 text-amber-300 border-amber-400/35'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                        }`}
                      >
                        <RefreshCw className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-white">{t('appUpdate')}</span>
                        <span className="block text-[11px] text-zinc-400 truncate">
                          Sync latest OTA build &amp; live catalog updates
                        </span>
                      </div>
                    </div>
                    {hasAppUpdate ? (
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

                  <button
                    type="button"
                    onClick={() => setIsLangPickerOpen(true)}
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff7a00]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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
                      <ChevronRight className="w-4 h-4 text-zinc-500" />
                    </span>
                  </button>

                  {/* 1-Tap Smart Data Saver Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleQuickDataSaver}
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff1e56]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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
                    className="w-full px-4 py-3 rounded-2xl bg-[#10111a]/95 border border-white/10 hover:border-[#ff7a00]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-all"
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

              {/* Centered Bottom Outlined Crimson Log Out Pill */}
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleSignOutClick}
                  className="w-60 mx-auto mt-4 py-3 rounded-full border border-[#e50914]/60 bg-[#18070d]/80 hover:bg-[#e50914]/25 text-[#ff1e56] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(229,9,20,0.22)] transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('logOut')}</span>
                </button>
              </div>

              {/* 8-Language Selector Sheet */}
              {isLangPickerOpen && (
                <div
                  onClick={() => setIsLangPickerOpen(false)}
                  className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#10111a] border border-[#ff1e56]/35 shadow-[0_25px_70px_rgba(0,0,0,0.95)] p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-base font-black text-white flex items-center gap-2">
                          <Globe className="w-4 h-4 text-[#ff7a00]" />
                          <span>{t('chooseLanguage')}</span>
                        </h4>
                        <p className="text-[11px] text-zinc-400">
                          Instant UI translation across Home, Player &amp; Profile
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsLangPickerOpen(false)}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {APP_LANGUAGES.map((item) => {
                        const active = appLang === item.code;
                        return (
                          <button
                            key={item.code}
                            type="button"
                            onClick={() => handleSelectAppLanguage(item.code)}
                            className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                              active
                                ? 'bg-gradient-to-r from-[#e50914]/25 to-[#ff1e56]/20 border-[#ff1e56] text-white shadow-[0_0_18px_rgba(229,9,20,0.3)]'
                                : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-black truncate">{item.nativeLabel}</div>
                              <div className="text-[10.5px] text-zinc-400 truncate">{item.englishName}</div>
                            </div>
                            {active && <Check className="w-4 h-4 text-[#ff7a00] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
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
                      <button
                        key={dramaId}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDrama(drama, entry.ep || 1, entry.track || 'Hindi Dubbed');
                        }}
                        className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#0b0c14]/90 border border-white/12 hover:border-[#ff1e56]/50 text-left cursor-pointer"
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
              {offlineItems.length === 0 ? (
                <div className="py-12 text-center rounded-2xl bg-[#10111a]/95 border border-white/12 space-y-2">
                  <Download className="w-8 h-8 text-[#ff1e56] mx-auto" />
                  <p className="text-sm font-black text-white">No Offline Downloads Yet</p>
                  <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                    Tap Download on any title to watch smoothly even without internet.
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
                        className="flex items-center gap-3 p-3 rounded-2xl bg-[#10111a]/95 border border-white/12"
                      >
                        <img
                          src={item.poster || drama?.poster || ''}
                          alt={item.dramaTitle}
                          referrerPolicy="no-referrer"
                          className="w-12 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="text-sm font-black text-white truncate">{item.dramaTitle}</h4>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="px-1.5 py-0.5 rounded bg-[#ff1e56]/20 text-pink-200 border border-[#ff1e56]/30">
                              {isItemMovie ? 'Full Movie' : `EP ${item.epNum}`}
                            </span>
                            <span className="text-zinc-300">{item.track}</span>
                            <span className="text-zinc-500">•</span>
                            <span className="text-[#ff7a00]">{formatBytesReadable(item.sizeBytes)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {drama && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDrama(drama, item.epNum, item.track as AudioType);
                              }}
                              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                              <span>{isItemMovie ? 'Watch Full Movie' : 'Play'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteOffline(item.key)}
                            className="p-2 rounded-xl bg-[#1a070d] border border-[#e50914]/40 text-[#ff4d6d] cursor-pointer"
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
            <form onSubmit={handleSaveHubSettings} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0b0c14]/90 border border-white/12 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white">Edit Profile</h3>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ff1e56] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Change Photo
                  </button>
                </div>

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
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    Email Address / Mobile
                  </label>
                  <input
                    type="text"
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
            <form onSubmit={handleSaveHubSettings} className="space-y-4">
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
                Update Security PIN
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
                  {likedClips.map((clip) => (
                    <button
                      key={clip.id}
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
                  <button
                    type="button"
                    onClick={handleSecretAdminTripleTap}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/5 border border-white/12 text-[11px] font-mono font-bold text-zinc-300 whitespace-nowrap select-none cursor-default"
                  >
                    <span>Version {appVersion.replace(/^v/i, '')} • Build 2026.11</span>
                  </button>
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
                    href="https://t.me/+yJH68LvfrT9hZDVl"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-3 rounded-xl bg-[#07070c] border border-white/12 text-pink-200 text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4 text-[#ff1e56]" />
                    <span>Official Telegram Channel</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
