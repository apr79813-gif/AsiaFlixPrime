import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';
const VoiceStudioModal = React.lazy(() => import('./VoiceStudioModal'));
import { 
  X, 
  Lock, 
  ShieldCheck, 
  Database, 
  RefreshCw, 
  PlusCircle, 
  Megaphone, 
  ExternalLink, 
  Check, 
  Flame, 
  Calendar, 
  Star, 
  ArrowUp, 
  ArrowDown, 
  Search, 
  Sparkles,
  Clock,
  Layers,
  CheckCircle2,
  Image as ImageIcon,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  Send,
  Table,
  Bell,
  FileText,
  Copy,
  Code,
  DollarSign,
  Captions,
  Upload,
  Link2,
  Film,
  ArrowLeft,
  ChevronRight,
  Users,
  Smartphone,
  Download,
  Loader2,
  Volume2,
  Play,
  Globe,
  Mic,
  Activity,
  Bookmark,
} from 'lucide-react';
import { DramaItem, AudioType, DramaCategory, ReleaseNotification, WeekendSettings, HeroBannerSlide, TelegramBotSettings } from '../types/drama';
import { AsiaFlixEditsStudio } from './AsiaFlixEditsStudio';
import { SmartImage } from './SmartImage';
import {
  saveAppLockConfig,
  setAppInstallEnabled,
  setAppLockUnlockedInSession,
  useAppInstallEnabled,
  useAppLockState,
} from '../services/videoEditsService';
import { 
  insertDramaIntoSupabase, 
  insertNotificationIntoSupabase, 
  loginWithSupabaseAuth, 
  fetchDramasFromSupabase,
  fetchSupabaseStats,
  seedCatalogToSupabase,
  fetchAppInstallAnalytics,
  AppInstallAnalyticsSummary,
  fetchAllAppUsersFromSupabase,
  fetchUserActivityHistoryFromSupabase,
  AppUserDirectoryRow,
  UserActivityLogRow,
  AdConfig,
  DEFAULT_AD_CONFIG,
  sanitizeHttpUrl,
  saveAdConfigToSupabase,
  CoAdminAccount,
  CoAdminRoleLabel,
  CoAdminPermissions,
  fetchCoAdminsFromSupabase,
  saveCoAdminsToSupabase,
  getLocalCoAdmins,
  resetAllUserDeviceSlots,
  isAdminRealModeEnabled,
  setAdminRealModeEnabled,
  markCurrentDeviceAsOwnerExcluded,
  excludeDeviceIdFromAnalytics,
  fetchAllRealAnalyticsSummary,
  RealAnalyticsDashboardSummary,
  fetchInstalledUsersWithActivitySummary,
  InstalledUserActivitySummary,
  fetchCompleteUserActivityReport,
  fetchAllPolicyViolationsReport,
  setUserSuspensionStatus,
  clearUserViolationsAndQuota,
  logPolicyViolationEvent,
  TelegramGateConfig,
  TelegramVerifiedMember,
  DEFAULT_TELEGRAM_GATE_CONFIG,
  fetchTelegramGateConfig,
  saveTelegramGateConfig,
  fetchTelegramVerifiedMembers,
  updateTelegramVerifiedMember,
} from '../services/supabaseService';
import { OWNER_ADMIN_EMAIL, supabase } from '../lib/supabase';
import {
  sendTelegramBroadcast,
  sendBrandedTelegramEpisodePost,
  sendVegaStyleTelegramReleasePost,
  detectUnannouncedSheetStreams,
  markStreamAnnounced,
  OFFICIAL_TELEGRAM_CHANNEL_HANDLE,
  OFFICIAL_STREAM_GROUP_ID,
  OFFICIAL_MAIN_CHANNEL_ID,
  OFFICIAL_RELEASE_CHAT_IDS,
  resolveReleaseTargetChatIds,
  sendNativePushNotification,
  DEFAULT_STREAM_RELEASE_ID,
  DEFAULT_CHAT_SUPPORT_ID,
  CHAT_SUPPORT_BOT_NAME,
  getResolvedStreamReleaseDestination,
  getResolvedChatSupportDestination,
  getTelegramSentHistory,
  saveTelegramSentEntry,
  manageTelegramMessage,
  sendCustomTelegramGroupPost,
  isAutoBroadcastTelegramEnabled,
  setAutoBroadcastTelegramEnabled,
  setupTelegramWebhook,
  TelegramSentMessageEntry,
} from '../services/notificationService';
import { createDramaSlug, getDramaWatchPath, parseVoeEmbedUrl } from '../services/urlHelper';
import {
  parseSrtOrVttContent,
  normalizeSubtitleUrl,
  normalizeUniversalAssetUrl,
  getAdminSubtitleOverrides,
  saveAdminSubtitleOverrides,
  AdminSubtitleEntry,
  encodeTelegramVaultCode,
  extractEpisodeNumberFromMediaText,
  maskFilenameToVaultCode,
} from '../services/vipPlayerHelper';
import {
  generateFullEpisodeDubbedAudioWav,
  loadAndPrepareDubberCues,
  retranslateDubberCues,
  speakDubberCuePreview,
  assignDubberPersonaForLine,
  DUBBER_16_PERSONAS,
  CHARACTER_PROFILES,
  DubberCuePreviewItem,
  ProfileId,
} from '../services/subtitleVoiceEngine';
import { INITIAL_DRAMAS } from '../data/initialCatalog';
import {
  uploadDirectImageToVault,
  mirrorExternalImageNow,
  mirrorExternalUrlsBatch,
  isPermanentVaultUrl,
} from '../services/imageVaultService';
import {
  isNewYear2027OwnerPreviewEnabled,
  setNewYear2027OwnerPreviewEnabled,
} from '../services/festivalThemeService';

// Secure SHA-256 Hashing using Native Web Crypto API
async function sha256Hex(text: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface AdminStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onForceSync: () => Promise<void>;
  onAddDrama: (drama: DramaItem) => void;
  onAddNotification: (notif: ReleaseNotification) => void;
  onUpdateMarquee: (text: string) => void;
  currentMarquee: string;
  dramas: DramaItem[];
  onUpdateDramasCuration: (updatedDramas: DramaItem[]) => void;
  weekendSettings: WeekendSettings;
  onUpdateWeekendSettings: (settings: WeekendSettings) => void;
  heroBanners: HeroBannerSlide[];
  onUpdateHeroBanners: (banners: HeroBannerSlide[]) => void;
  initialTab?:
    | 'menu'
    | 'install_controller'
    | 'app_lock'
    | 'users'
    | 'trending'
    | 'weekend'
    | 'banners'
    | 'new_drama'
    | 'subtitles'
    | 'edits'
    | 'migrator'
    | 'broadcast'
    | 'sheets'
    | 'supabase'
    | 'ads'
    | 'security'
    | 'voice_studio';
  onAuthSuccess?: (role?: 'owner' | 'co_admin', coAdmin?: CoAdminAccount | null) => void;
  onAuthLogout?: () => void;
  isAuthenticatedParent?: boolean;
  adminRole?: 'owner' | 'co_admin' | null;
  coAdminProfile?: CoAdminAccount | null;
  googleSheetUrl?: string;
  onUpdateGoogleSheetUrl?: (url: string) => Promise<{ success: boolean; count?: number; error?: string }>;
  telegramBotSettings?: TelegramBotSettings;
  onUpdateTelegramBotSettings?: (settings: TelegramBotSettings) => void;
  adConfig?: AdConfig;
  onUpdateAdConfig?: (config: AdConfig) => Promise<{ success: boolean; error?: string }>;
  customApkUrl?: string;
  onUpdateCustomApkUrl?: (url: string) => void;
  customLogoUrl?: string;
  onOpenPhonePreview?: () => void;
}

const ADMIN_PERSIST_KEY = 'asiaflix_admin_persist_v1';
const ADMIN_IDB_NAME = 'asiaflix_admin_session_idb_v1';
const ADMIN_IDB_STORE = 'sessions';
const ADMIN_PERSIST_TTL_MS = 30 * 24 * 3600 * 1000;

interface PersistedAdminSessionRecord {
  authenticated: boolean;
  role: 'owner' | 'co_admin';
  coAdmin: CoAdminAccount | null;
  viewMode: 'admin' | 'user';
  expiresAt: number;
}

function readPersistedAdminSessionLocal(): {
  authenticated: boolean;
  role: 'owner' | 'co_admin' | null;
  coAdmin: CoAdminAccount | null;
  viewMode: 'admin' | 'user';
} {
  try {
    const raw = localStorage.getItem(ADMIN_PERSIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedAdminSessionRecord>;
      if (parsed?.authenticated && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
        return {
          authenticated: true,
          role: parsed.role === 'co_admin' ? 'co_admin' : 'owner',
          coAdmin: parsed.role === 'co_admin' ? (parsed.coAdmin || null) : null,
          viewMode: parsed.viewMode === 'user' ? 'user' : 'admin',
        };
      }
      localStorage.removeItem(ADMIN_PERSIST_KEY);
    }
  } catch {}
  return { authenticated: false, role: null, coAdmin: null, viewMode: 'admin' };
}

function openAdminSessionIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(ADMIN_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ADMIN_IDB_STORE)) {
          db.createObjectStore(ADMIN_IDB_STORE);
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
  role: 'owner' | 'co_admin' = 'owner',
  coAdmin: CoAdminAccount | null = null,
  viewMode: 'admin' | 'user' = 'admin'
): void {
  const payload: PersistedAdminSessionRecord = {
    authenticated: true,
    role,
    coAdmin: role === 'co_admin' ? (coAdmin || null) : null,
    viewMode,
    expiresAt: Date.now() + ADMIN_PERSIST_TTL_MS,
  };
  try {
    localStorage.setItem(ADMIN_PERSIST_KEY, JSON.stringify(payload));
  } catch {}
  void openAdminSessionIdb()
    .then(
      (db) =>
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(ADMIN_IDB_STORE, 'readwrite');
            tx.objectStore(ADMIN_IDB_STORE).put(payload, ADMIN_PERSIST_KEY);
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
    localStorage.removeItem(ADMIN_PERSIST_KEY);
    localStorage.removeItem('asiaflix_admin_unlocked');
    sessionStorage.removeItem('asiaflix_admin_unlocked');
  } catch {}
  void openAdminSessionIdb()
    .then(
      (db) =>
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(ADMIN_IDB_STORE, 'readwrite');
            tx.objectStore(ADMIN_IDB_STORE).delete(ADMIN_PERSIST_KEY);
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
    const db = await openAdminSessionIdb();
    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(ADMIN_IDB_STORE, 'readonly');
        const req = tx.objectStore(ADMIN_IDB_STORE).get(ADMIN_PERSIST_KEY);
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

export const AdminStudioModal: React.FC<AdminStudioModalProps> = ({
  isOpen,
  onClose,
  onForceSync,
  onAddDrama,
  onAddNotification,
  onUpdateMarquee,
  currentMarquee,
  dramas,
  onUpdateDramasCuration,
  weekendSettings,
  onUpdateWeekendSettings,
  heroBanners = [],
  onUpdateHeroBanners,
  initialTab = 'menu',
  onAuthSuccess,
  onAuthLogout,
  isAuthenticatedParent = false,
  adminRole = null,
  coAdminProfile = null,
  googleSheetUrl = '',
  onUpdateGoogleSheetUrl,
  telegramBotSettings,
  onUpdateTelegramBotSettings,
  adConfig,
  onUpdateAdConfig,
  customApkUrl = '',
  onUpdateCustomApkUrl,
  customLogoUrl,
  onOpenPhonePreview,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(isAuthenticatedParent) || readPersistedAdminSessionLocal().authenticated
  );
  const [sessionAdminRole, setSessionAdminRole] = useState<'owner' | 'co_admin' | null>(
    () => adminRole || readPersistedAdminSessionLocal().role
  );
  const [sessionCoAdmin, setSessionCoAdmin] = useState<CoAdminAccount | null>(
    () => coAdminProfile || readPersistedAdminSessionLocal().coAdmin
  );
  useEffect(() => {
    const localPersisted = readPersistedAdminSessionLocal();
    if (adminRole) {
      setSessionAdminRole(adminRole);
      setSessionCoAdmin(coAdminProfile);
    } else if (localPersisted.authenticated) {
      setSessionAdminRole(localPersisted.role);
      setSessionCoAdmin(localPersisted.coAdmin);
    }
  }, [adminRole, coAdminProfile]);
  const effectiveAdminRole: 'owner' | 'co_admin' =
    sessionAdminRole === 'co_admin' ? 'co_admin' : 'owner';
  const isOwnerRole = effectiveAdminRole === 'owner';
  const coPerms: CoAdminPermissions = sessionCoAdmin?.permissions || {
    canManageCatalog: false,
    canManageDownloads: false,
    canManageBanners: false,
    canManageAds: false,
  };
  const canAccessTab = (tabId: string): boolean => {
    if (isOwnerRole) return true;
    if (tabId === 'menu') return true;
    if (tabId === 'install_controller' || tabId === 'app_lock' || tabId === 'security' || tabId === 'supabase' || tabId === 'sheets' || tabId === 'migrator' || tabId === 'voice_studio') {
      return false;
    }
    if (tabId === 'ads') return coPerms.canManageAds;
    if (tabId === 'banners' || tabId === 'trending' || tabId === 'weekend') return coPerms.canManageBanners;
    if (tabId === 'new_drama') return coPerms.canManageCatalog;
    if (tabId === 'subtitles' || tabId === 'edits') return coPerms.canManageCatalog || coPerms.canManageDownloads;
    if (tabId === 'broadcast') return coPerms.canManageCatalog || coPerms.canManageDownloads;
    if (tabId === 'users') return false;
    return false;
  };
  const [authMethod, setAuthMethod] = useState<'pin' | 'password'>('password');
  const [pinInput, setPinInput] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    | 'menu'
    | 'install_controller'
    | 'app_lock'
    | 'users'
    | 'trending'
    | 'weekend'
    | 'banners'
    | 'new_drama'
    | 'subtitles'
    | 'edits'
    | 'migrator'
    | 'broadcast'
    | 'sheets'
    | 'supabase'
    | 'ads'
    | 'security'
    | 'voice_studio'
  >(initialTab || 'menu');
  const [editsInitialMode, setEditsInitialMode] = useState<'editor' | 'trailer'>('editor');

  const appInstallEnabled = useAppInstallEnabled();
  const appLockState = useAppLockState();
  const [masterLockPinInput, setMasterLockPinInput] = useState('');
  const [masterLockConfirmInput, setMasterLockConfirmInput] = useState('');
  const [masterLockFeedback, setMasterLockFeedback] = useState<string | null>(null);
  const [usersSearchQuery, setUsersSearchQuery] = useState('');
  const [appUsersList, setAppUsersList] = useState<AppUserDirectoryRow[]>([]);
  const [isLoadingAppUsers, setIsLoadingAppUsers] = useState(false);
  const [appUsersSource, setAppUsersSource] = useState<'supabase' | 'local'>('supabase');
  const [appUsersError, setAppUsersError] = useState<string | null>(null);
  const [selectedDirectoryUser, setSelectedDirectoryUser] = useState<AppUserDirectoryRow | null>(null);
  const [selectedUserActivityLogs, setSelectedUserActivityLogs] = useState<UserActivityLogRow[]>([]);
  const [isLoadingUserActivity, setIsLoadingUserActivity] = useState(false);
  const [activityFilter, setActivityFilter] = useState<
    'all' | 'violations' | 'watched' | 'downloads' | 'searches' | 'comments' | 'opens'
  >('all');
  const [adminRealModeOn, setAdminRealModeOn] = useState<boolean>(() => isAdminRealModeEnabled());
  const [ny2027PreviewOn, setNy2027PreviewOn] = useState<boolean>(() =>
    isNewYear2027OwnerPreviewEnabled()
  );
  const [usersSubTab, setUsersSubTab] = useState<'directory' | 'violations' | 'tg_gate' | 'demo_accounts'>('directory');
  const [usersFilterChip, setUsersFilterChip] = useState<'all' | 'installed' | 'today' | 'flagged' | 'blocked'>('all');
  const [violationTypeFilter, setViolationTypeFilter] = useState<string>('all');
  const [realAnalyticsSummary, setRealAnalyticsSummary] = useState<RealAnalyticsDashboardSummary | null>(null);
  const [installedSummaryList, setInstalledSummaryList] = useState<InstalledUserActivitySummary[]>([]);
  const [violationsFeed, setViolationsFeed] = useState<UserActivityLogRow[]>([]);
  const [installSearchQuery, setInstallSearchQuery] = useState<string>('');
  const [tgGateConfig, setTgGateConfig] = useState<TelegramGateConfig>({ ...DEFAULT_TELEGRAM_GATE_CONFIG });
  const [tgVerifiedMembers, setTgVerifiedMembers] = useState<TelegramVerifiedMember[]>([]);
  const [tgGateLoading, setTgGateLoading] = useState<boolean>(false);
  const [tgGateSaving, setTgGateSaving] = useState<boolean>(false);
  const [tgGateSearch, setTgGateSearch] = useState<string>('');
  const [tgRecheckingId, setTgRecheckingId] = useState<string | null>(null);
  const [tgGateFeedback, setTgGateFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Owner-only Demo Accounts (Max 12h auto-expire)
  type AdminDemoAccountItem = {
    email: string;
    note?: string;
    createdAt: number;
    expiresAt: number;
    revoked?: boolean;
    boundMobileDeviceId?: string | null;
    boundDesktopDeviceId?: string | null;
  };
  const [demoAccounts, setDemoAccounts] = useState<AdminDemoAccountItem[]>([]);
  const [demoLoading, setDemoLoading] = useState<boolean>(false);
  const [demoError, setDemoError] = useState<string>('');
  const [demoNotice, setDemoNotice] = useState<string>('');
  const [demoEmailInput, setDemoEmailInput] = useState<string>('');
  const [demoPasswordInput, setDemoPasswordInput] = useState<string>('');
  const [demoDurationHours, setDemoDurationHours] = useState<1 | 3 | 6 | 12>(6);
  const [demoNoteInput, setDemoNoteInput] = useState<string>('');
  const [demoCreatedPasswords, setDemoCreatedPasswords] = useState<Record<string, string>>({});
  const [demoTick, setDemoTick] = useState<number>(() => Date.now());

  const getOwnerBearerToken = async (): Promise<string> => {
    try {
      const { data } = await supabase.auth.getSession();
      return data?.session?.access_token || '';
    } catch {
      return '';
    }
  };

  const fetchAdminDemoAccounts = async () => {
    setDemoLoading(true);
    setDemoError('');
    try {
      const token = await getOwnerBearerToken();
      if (!token) {
        setDemoError('Please sign in as Owner via Supabase Auth to manage Demo Accounts.');
        setDemoLoading(false);
        return;
      }
      const resp = await fetch('/api/demo-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'list' }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        accounts?: AdminDemoAccountItem[];
      };
      if (!resp.ok || !data.ok) {
        setDemoError(data.error || 'Could not load demo accounts.');
        return;
      }
      setDemoAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch {
      setDemoError('Network error loading demo accounts.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleCreateDemoAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError('');
    setDemoNotice('');
    const cleanEmail = demoEmailInput.trim();
    if (!cleanEmail || demoPasswordInput.length < 4) {
      setDemoError('Enter an email/username and a password (at least 4 characters).');
      return;
    }
    setDemoLoading(true);
    try {
      const token = await getOwnerBearerToken();
      if (!token) {
        setDemoError('Owner Supabase session required.');
        return;
      }
      const resp = await fetch('/api/demo-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'create',
          email: cleanEmail,
          password: demoPasswordInput,
          durationHours: demoDurationHours,
          note: demoNoteInput.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        account?: AdminDemoAccountItem;
      };
      if (!resp.ok || !data.ok) {
        setDemoError(data.error || 'Failed to create demo account.');
        return;
      }
      const savedKey = (data.account?.email || cleanEmail).toLowerCase();
      setDemoCreatedPasswords((prev) => ({ ...prev, [savedKey]: demoPasswordInput }));
      setDemoEmailInput('');
      setDemoPasswordInput('');
      setDemoNoteInput('');
      setDemoNotice(`Demo account created (${demoDurationHours}h auto-expire).`);
      await fetchAdminDemoAccounts();
    } catch {
      setDemoError('Network error creating demo account.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRevokeDemoAccount = async (email: string) => {
    setDemoError('');
    setDemoNotice('');
    try {
      const token = await getOwnerBearerToken();
      const resp = await fetch('/api/demo-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'revoke', email }),
      });
      if (!resp.ok) {
        const d = (await resp.json().catch(() => ({}))) as { error?: string };
        setDemoError(d.error || 'Could not revoke demo account.');
        return;
      }
      setDemoNotice(`Revoked ${email}. Active sessions will terminate immediately.`);
      await fetchAdminDemoAccounts();
    } catch {
      setDemoError('Network error revoking demo account.');
    }
  };

  const handleResetDemoDevices = async (email: string, slot: 'mobile' | 'desktop' | 'both') => {
    setDemoError('');
    setDemoNotice('');
    try {
      const token = await getOwnerBearerToken();
      const resp = await fetch('/api/demo-auth', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'reset_devices', email, slot }),
      });
      if (!resp.ok) {
        const d = (await resp.json().catch(() => ({}))) as { error?: string };
        setDemoError(d.error || 'Could not reset bound devices.');
        return;
      }
      setDemoNotice(`Reset ${slot === 'both' ? 'Phone & Desktop' : slot} slot for ${email}.`);
      await fetchAdminDemoAccounts();
    } catch {
      setDemoError('Network error resetting device slot.');
    }
  };

  const formatDemoRemaining = (expiresAt: number, revoked?: boolean): string => {
    if (revoked) return 'Revoked';
    const ms = expiresAt - demoTick;
    if (ms <= 0) return 'Expired';
    const totalSec = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  };

  useEffect(() => {
    if (usersSubTab !== 'demo_accounts') return;
    const id = window.setInterval(() => setDemoTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [usersSubTab]);

  // Owner-only Co-Admin Team Manager state
  const [coAdminsList, setCoAdminsList] = useState<CoAdminAccount[]>(() => getLocalCoAdmins());
  const [coAdminFeedback, setCoAdminFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [coAdminSaving, setCoAdminSaving] = useState(false);
  const [editingCoAdminId, setEditingCoAdminId] = useState<string | null>(null);
  const [coNameInput, setCoNameInput] = useState('');
  const [coUsernameInput, setCoUsernameInput] = useState('');
  const [coEmailInput, setCoEmailInput] = useState('');
  const [coRoleInput, setCoRoleInput] = useState<CoAdminRoleLabel>('Co-Admin');
  const [coSheetUrlInput, setCoSheetUrlInput] = useState('');
  const [coPermCatalog, setCoPermCatalog] = useState(true);
  const [coPermDownloads, setCoPermDownloads] = useState(true);
  const [coPermBanners, setCoPermBanners] = useState(false);
  const [coPermAds, setCoPermAds] = useState(false);
  const [coActiveInput, setCoActiveInput] = useState(true);

  useEffect(() => {
    if (isOpen && isOwnerRole) {
      void fetchCoAdminsFromSupabase().then((list) => setCoAdminsList(list));
    }
  }, [isOpen, isOwnerRole]);

  const resetCoAdminForm = () => {
    setEditingCoAdminId(null);
    setCoNameInput('');
    setCoUsernameInput('');
    setCoEmailInput('');
    setCoRoleInput('Co-Admin');
    setCoSheetUrlInput('');
    setCoPermCatalog(true);
    setCoPermDownloads(true);
    setCoPermBanners(false);
    setCoPermAds(false);
    setCoActiveInput(true);
  };

  const handleSaveCoAdminForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerRole) return;
    setCoAdminFeedback(null);
    const cleanName = coNameInput.trim();
    const cleanEmail = coEmailInput.trim().toLowerCase();
    const cleanUser = coUsernameInput.trim().replace(/^@+/, '').toLowerCase();
    if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCoAdminFeedback({ ok: false, msg: 'Enter a valid Display Name and Gmail email.' });
      return;
    }
    if (cleanEmail === OWNER_ADMIN_EMAIL.toLowerCase()) {
      setCoAdminFeedback({ ok: false, msg: 'Owner email is permanently reserved and cannot be added as Co-Admin.' });
      return;
    }
    const nextItem: CoAdminAccount = {
      id: editingCoAdminId || `coadmin_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      username: cleanUser || cleanEmail.split('@')[0],
      email: cleanEmail,
      roleLabel: coRoleInput,
      sheetUrl: coSheetUrlInput.trim() || undefined,
      permissions: {
        canManageCatalog: coPermCatalog,
        canManageDownloads: coPermDownloads,
        canManageBanners: coPermBanners,
        canManageAds: coPermAds,
      },
      active: coActiveInput,
      createdAt: editingCoAdminId
        ? coAdminsList.find((c) => c.id === editingCoAdminId)?.createdAt || Date.now()
        : Date.now(),
    };
    const nextList = editingCoAdminId
      ? coAdminsList.map((c) => (c.id === editingCoAdminId ? nextItem : c))
      : [nextItem, ...coAdminsList.filter((c) => c.email.toLowerCase() !== cleanEmail)];
    setCoAdminSaving(true);
    const res = await saveCoAdminsToSupabase(nextList);
    setCoAdminSaving(false);
    setCoAdminsList(res.list);
    if (res.success) {
      setCoAdminFeedback({ ok: true, msg: editingCoAdminId ? 'Co-Admin profile updated in cloud!' : 'Co-Admin added & synced to cloud!' });
      resetCoAdminForm();
    } else {
      setCoAdminFeedback({ ok: false, msg: `Saved locally; cloud sync error: ${res.error || 'unknown'}` });
    }
  };

  const handleToggleCoAdminActive = async (id: string) => {
    if (!isOwnerRole) return;
    const nextList = coAdminsList.map((c) => (c.id === id ? { ...c, active: !c.active } : c));
    const res = await saveCoAdminsToSupabase(nextList);
    setCoAdminsList(res.list);
    setCoAdminFeedback({ ok: res.success, msg: res.success ? 'Co-Admin status updated.' : res.error || 'Sync failed' });
  };

  const handleDeleteCoAdmin = async (id: string) => {
    if (!isOwnerRole) return;
    const nextList = coAdminsList.filter((c) => c.id !== id);
    const res = await saveCoAdminsToSupabase(nextList);
    setCoAdminsList(res.list);
    if (editingCoAdminId === id) resetCoAdminForm();
    setCoAdminFeedback({ ok: res.success, msg: res.success ? 'Co-Admin removed.' : res.error || 'Sync failed' });
  };

  useEffect(() => {
    if (isAuthenticated && !isOwnerRole && activeTab !== 'menu' && !canAccessTab(activeTab)) {
      setActiveTab('menu');
    }
  }, [isAuthenticated, isOwnerRole, activeTab, sessionCoAdmin]);

  const refreshAppUsersDirectory = async () => {
    setIsLoadingAppUsers(true);
    setAppUsersError(null);
    try {
      const [res, realSum, instSummary, viols] = await Promise.all([
        fetchAllAppUsersFromSupabase(),
        fetchAllRealAnalyticsSummary(),
        fetchInstalledUsersWithActivitySummary(),
        fetchAllPolicyViolationsReport(),
      ]);
      const cloudRows = [...res.users];
      try {
        const raw = localStorage.getItem('asiaflix_registered_users');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          const seenIds = new Set(cloudRows.map((r) => r.user_id));
          const seenEmails = new Set(
            cloudRows.map((r) => (r.email || '').toLowerCase()).filter(Boolean)
          );
          for (const localU of parsed) {
            if (!localU || typeof localU.id !== 'string') continue;
            const em = typeof localU.email === 'string' ? localU.email.toLowerCase() : '';
            if (seenIds.has(localU.id) || (em && seenEmails.has(em))) continue;
            cloudRows.push({
              user_id: localU.id,
              device_install_id: localU.id,
              email: localU.email || '',
              username: localU.username || '',
              first_name: localU.firstName || localU.name || '',
              last_name: localU.lastName || '',
              name: localU.name || 'Member',
              dob: localU.dob || '',
              avatar: localU.avatar || '',
              platform: 'Desktop',
              is_installed: false,
              total_watch_minutes: 0,
              last_active_at: new Date(localU.updatedAt || localU.createdAt || Date.now()).toISOString(),
            });
          }
        }
      } catch {}
      setAppUsersList(cloudRows);
      setAppUsersSource(res.source);
      if (res.cloudError) setAppUsersError(res.cloudError);
      setRealAnalyticsSummary(realSum);
      setInstalledSummaryList(instSummary);
      setViolationsFeed(viols);
    } finally {
      setIsLoadingAppUsers(false);
    }
  };

  const handleInspectDirectoryUser = async (userRow: AppUserDirectoryRow) => {
    setSelectedDirectoryUser(userRow);
    setActivityFilter('all');
    setIsLoadingUserActivity(true);
    try {
      const res = await fetchCompleteUserActivityReport(
        userRow.user_id,
        userRow.device_install_id
      );
      setSelectedUserActivityLogs(res.logs);
    } finally {
      setIsLoadingUserActivity(false);
    }
  };

  useEffect(() => {
    const syncMode = () => setAdminRealModeOn(isAdminRealModeEnabled());
    window.addEventListener('asiaflix-admin-real-mode-changed', syncMode);
    return () => window.removeEventListener('asiaflix-admin-real-mode-changed', syncMode);
  }, []);

  const refreshTelegramGateData = async () => {
    setTgGateLoading(true);
    try {
      const [cfg, members] = await Promise.all([
        fetchTelegramGateConfig(),
        fetchTelegramVerifiedMembers(),
      ]);
      setTgGateConfig(cfg);
      setTgVerifiedMembers(members);
    } finally {
      setTgGateLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'users') {
      void refreshAppUsersDirectory();
      void refreshTelegramGateData();
    }
  }, [isOpen, activeTab]);
  const [isPostingVega, setIsPostingVega] = useState(false);
  const [vegaPostLog, setVegaPostLog] = useState<string | null>(null);
  const [broadcastingSeriesId, setBroadcastingSeriesId] = useState<string | null>(null);
  const [broadcastedSeriesId, setBroadcastedSeriesId] = useState<string | null>(null);

  // Ads Manager Local Draft State
  const [adDraft, setAdDraft] = useState<AdConfig>(() => adConfig || { ...DEFAULT_AD_CONFIG });
  const [videoAdUrlsDraftText, setVideoAdUrlsDraftText] = useState<string>(
    () => (adConfig?.videoAdUrls || []).join('\n')
  );
  const [scaleSeriesSearch, setScaleSeriesSearch] = useState<string>('');
  const [scaleSelectedDramaId, setScaleSelectedDramaId] = useState<string>('');
  const [scaleOverrideInputPct, setScaleOverrideInputPct] = useState<number>(1000);
  const [scaleOverrideMobilePct, setScaleOverrideMobilePct] = useState<number>(1000);
  const [scaleOverrideDesktopPct, setScaleOverrideDesktopPct] = useState<number>(1000);
  const [dubberSeriesSearch, setDubberSeriesSearch] = useState<string>('');
  const [dubberSelectedDramaId, setDubberSelectedDramaId] = useState<string>('');
  const [dubberOverrideInputName, setDubberOverrideInputName] = useState<string>('');
  const [isSavingAds, setIsSavingAds] = useState(false);
  const [adsSaveFeedback, setAdsSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (adConfig) {
      setAdDraft(adConfig);
      setVideoAdUrlsDraftText((adConfig.videoAdUrls || []).join('\n'));
    }
  }, [adConfig]);

  const handlePublishAdConfigDraft = async (overrideDraft?: AdConfig) => {
    const parsedVideoUrls = Array.from(
      new Set(
        videoAdUrlsDraftText
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u))
      )
    ).slice(0, 30);

    const payload: AdConfig = {
      ...(overrideDraft || adDraft),
      videoAdUrls: parsedVideoUrls,
    };
    setAdDraft(payload);
    setIsSavingAds(true);
    setAdsSaveFeedback(null);
    if (onUpdateAdConfig) {
      const res = await onUpdateAdConfig(payload);
      setIsSavingAds(false);
      if (res.success) {
        setAdsSaveFeedback({
          type: 'success',
          message: '✅ Ads, Video Mid-Roll & Player Scale settings saved & published live across all devices via Supabase!',
        });
        setSuccessMessage('💰 Ads & Player Scale Controller published live!');
        setTimeout(() => setSuccessMessage(null), 3500);
      } else {
        setAdsSaveFeedback({
          type: 'error',
          message: `Saved locally, Supabase notice: ${res.error || 'Check database permissions'}`,
        });
      }
    } else {
      setIsSavingAds(false);
    }
  };

  // Google Sheets Local State
  const [sheetUrlDraft, setSheetUrlDraft] = useState(googleSheetUrl);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [sheetSyncFeedback, setSheetSyncFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [appsScriptUrlDraft, setAppsScriptUrlDraft] = useState<string>(() => {
    try {
      return localStorage.getItem('asiaflix_google_apps_script_url') || '';
    } catch {
      return '';
    }
  });
  const [appsScriptFeedback, setAppsScriptFeedback] = useState<string | null>(null);
  const [apkUrlDraft, setApkUrlDraft] = useState<string>(customApkUrl);
  const [apkSaveFeedback, setApkSaveFeedback] = useState<string | null>(null);
  const [installLinkCopied, setInstallLinkCopied] = useState<boolean>(false);
  const [isUploadingBannerVault, setIsUploadingBannerVault] = useState<boolean>(false);
  const [isUploadingPosterVault, setIsUploadingPosterVault] = useState<boolean>(false);
  const [vaultUploadStatus, setVaultUploadStatus] = useState<string | null>(null);
  const [vaultBackupProgress, setVaultBackupProgress] = useState<{
    running: boolean;
    completed: number;
    total: number;
    mirroredCount: number;
    message?: string;
  } | null>(null);
  const bannerVaultFileInputRef = useRef<HTMLInputElement | null>(null);
  const posterVaultFileInputRef = useRef<HTMLInputElement | null>(null);
  const [installAnalytics, setInstallAnalytics] = useState<AppInstallAnalyticsSummary | null>(null);
  const [isLoadingInstallAnalytics, setIsLoadingInstallAnalytics] = useState<boolean>(false);
  const [installChartTab, setInstallChartTab] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const loadInstallAnalytics = async () => {
    setIsLoadingInstallAnalytics(true);
    try {
      const summary = await fetchAppInstallAnalytics();
      setInstallAnalytics(summary);
    } finally {
      setIsLoadingInstallAnalytics(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'install_controller') {
      void loadInstallAnalytics();
    }
  }, [isOpen, activeTab]);

  // Telegram Bot Local State (Official Stream Release Groups & Admin Support -1004303101631)
  const [botDraft, setBotDraft] = useState<TelegramBotSettings>(() => {
    return telegramBotSettings || {
      botUsername: 'asiaflix_request_bot',
      botToken: '',
      streamBotToken: '',
      supportBotToken: '',
      channelId: DEFAULT_STREAM_RELEASE_ID,
      streamReleaseChatId: DEFAULT_STREAM_RELEASE_ID,
      adminSupportChatId: DEFAULT_CHAT_SUPPORT_ID,
      isEnabled: true,
    };
  });
  const [isTestingBot, setIsTestingBot] = useState(false);
  const [botTestFeedback, setBotTestFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [broadcastToTelegram, setBroadcastToTelegram] = useState(true);
  const [broadcastToWebPush, setBroadcastToWebPush] = useState(true);
  const [notifButtonText, setNotifButtonText] = useState('▶ Stream 1080p Episodes');
  const [notifButtonUrl, setNotifButtonUrl] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [autoPostNewDramaTelegram, setAutoPostNewDramaTelegram] = useState(true);

  // Telegram Group Message Controller & Custom Admin PIN States
  const [autoBroadcastTg, setAutoBroadcastTg] = useState<boolean>(() => isAutoBroadcastTelegramEnabled());
  const [tgSentHistory, setTgSentHistory] = useState<TelegramSentMessageEntry[]>(() => getTelegramSentHistory());
  const [tgComposeTitle, setTgComposeTitle] = useState('');
  const [tgComposeBody, setTgComposeBody] = useState('');
  const [tgComposePhoto, setTgComposePhoto] = useState('');
  const [tgComposeBtnLabel, setTgComposeBtnLabel] = useState('▶ Watch Now in HD');
  const [tgComposeBtnUrl, setTgComposeBtnUrl] = useState('https://asiaflixprime.pages.dev/');
  const [tgComposeBtnLabel2, setTgComposeBtnLabel2] = useState('');
  const [tgComposeBtnUrl2, setTgComposeBtnUrl2] = useState('');
  const [tgComposePin, setTgComposePin] = useState(false);
  const [isSendingCustomTgPost, setIsSendingCustomTgPost] = useState(false);
  const [tgControllerFeedback, setTgControllerFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [editingTgMessageId, setEditingTgMessageId] = useState<number | null>(null);
  const [editingTgText, setEditingTgText] = useState('');
  const [tgControllerStreamFilter, setTgControllerStreamFilter] = useState<'all' | 'stream' | 'non_stream'>('all');
  const [tgControllerSeriesSearch, setTgControllerSeriesSearch] = useState<string>('');
  const [selectedControllerSeriesId, setSelectedControllerSeriesId] = useState<string>(() => dramas[0]?.id || '');
  const [tgControllerEpInput, setTgControllerEpInput] = useState<string>(() =>
    dramas[0]?.isMovie ? 'Full Movie' : '1'
  );
  const [tgControllerAudio, setTgControllerAudio] = useState<AudioType>('Hindi Dubbed');
  const [tgControllerPostMode, setTgControllerPostMode] = useState<'auto' | 'stream' | 'pixeldrain'>('auto');
  const [tgControllerMultiHosts, setTgControllerMultiHosts] = useState<{
    autoAll: boolean;
    stream: boolean;
    pixeldrain: boolean;
    terabox: boolean;
    filenext: boolean;
  }>({
    autoAll: true,
    stream: true,
    pixeldrain: false,
    terabox: false,
    filenext: false,
  });
  const [tgTargetScope, setTgTargetScope] = useState<string>('ALL_OFFICIAL');
  const [isSendingSeriesCard, setIsSendingSeriesCard] = useState(false);

  const [currentAdminPinInput, setCurrentAdminPinInput] = useState('');
  const [newAdminPinInput, setNewAdminPinInput] = useState('');
  const [confirmAdminPinInput, setConfirmAdminPinInput] = useState('');
  const [adminPinFeedback, setAdminPinFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Quick Add Episode Stream Link + Branded Telegram Auto-Post State
  const [quickEpDramaId, setQuickEpDramaId] = useState<string>(() => dramas[0]?.id || '');
  const [quickEpNumber, setQuickEpNumber] = useState<string>('1');
  const [quickEpAudio, setQuickEpAudio] = useState<AudioType>('Hindi Dubbed');
  const [quickEpStreamUrl, setQuickEpStreamUrl] = useState('');
  const [quickEpPixelDrainUrl, setQuickEpPixelDrainUrl] = useState('');
  const [quickEpCustomAudioUrl, setQuickEpCustomAudioUrl] = useState('');
  const [quickEpTelegramUrl, setQuickEpTelegramUrl] = useState('');
  const [quickEpAutoPostTelegram, setQuickEpAutoPostTelegram] = useState(true);
  const [quickEpSendInAppNotif, setQuickEpSendInAppNotif] = useState(true);
  const [isPushingQuickEp, setIsPushingQuickEp] = useState(false);

  // Bot Forwarded Videos (Code-Word Vault) State
  interface TelegramVaultInboxItem {
    updateId: number;
    messageId: number;
    chatId: string;
    vaultCode: string;
    kind: 'Video' | 'Audio' | 'Voice' | 'Document';
    epNum: number;
    fileSizeMb: string;
    hasChannelFallback: boolean;
    vcode: string;
    vaultStreamUrl: string;
    receivedAt: number;
  }
  const [vaultInboxItems, setVaultInboxItems] = useState<TelegramVaultInboxItem[]>(() => {
    try {
      const raw = localStorage.getItem('asiaflix_tg_vault_inbox_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isPollingVault, setIsPollingVault] = useState(false);
  const [vaultAutoReply, setVaultAutoReply] = useState(true);
  const [vaultPollNotice, setVaultPollNotice] = useState<string | null>(null);
  const [copiedVaultKey, setCopiedVaultKey] = useState<string | null>(null);

  useEffect(() => {
    const onVaultUpdate = () => {
      try {
        const raw = localStorage.getItem('asiaflix_tg_vault_inbox_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setVaultInboxItems(parsed);
      } catch {}
    };
    window.addEventListener('asiaflix-vault-inbox-updated', onVaultUpdate);
    return () => window.removeEventListener('asiaflix-vault-inbox-updated', onVaultUpdate);
  }, []);

  const handleCopyVaultLine = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVaultKey(key);
      window.setTimeout(() => setCopiedVaultKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setVaultPollNotice('❌ Clipboard copy blocked by browser permission.');
    }
  };

  const handlePollTelegramVault = async () => {
    const activeToken = (botDraft.streamBotToken || botDraft.botToken || '').trim();
    if (!/^\d{6,15}:[A-Za-z0-9_-]{20,80}$/.test(activeToken)) {
      setVaultPollNotice('⚠️ Enter your Telegram Bot Token in Dual-Bot settings below before polling.');
      return;
    }
    setIsPollingVault(true);
    setVaultPollNotice(null);

    try {
      const lastOffset = Number(localStorage.getItem('asiaflix_tg_vault_last_update_id') || '0') || 0;
      const allowedUpdates = encodeURIComponent(
        JSON.stringify(['message', 'edited_message', 'channel_post', 'edited_channel_post'])
      );
      const pollOnce = async () => {
        const resp = await fetch(
          `https://api.telegram.org/bot${activeToken}/getUpdates?limit=30&offset=${lastOffset}&allowed_updates=${allowedUpdates}`
        );
        return (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          description?: string;
          error_code?: number;
          result?: Array<Record<string, unknown>>;
        };
      };

      let data = await pollOnce();
      let switchedFromWebhook = false;
      if (!data.ok && (data.error_code === 409 || /webhook/i.test(data.description || ''))) {
        await fetch(`https://api.telegram.org/bot${activeToken}/deleteWebhook?drop_pending_updates=false`);
        switchedFromWebhook = true;
        data = await pollOnce();
      }

      if (!data.ok) {
        setVaultPollNotice(`❌ Telegram getUpdates error: ${data.description || 'Failed to read bot inbox'}`);
        return;
      }

      const updates = Array.isArray(data.result) ? data.result : [];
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

      const newlyAdded: TelegramVaultInboxItem[] = [];
      for (const upd of updates) {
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
        const mediaKindForHash = media.kind === 'Audio' || media.kind === 'Voice' || media.mimeType.startsWith('audio/') ? 'audio' : 'video';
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
        const vaultStreamUrl = `https://asiaflixprime.pages.dev/?vcode=${encodeURIComponent(vcode)}`;
        const chatIdStr = chatObj.id !== undefined ? String(chatObj.id) : '';
        const msgIdNum = typeof msg.message_id === 'number' ? msg.message_id : 0;
        const sizeMb = media.fileSize > 0 ? `${(media.fileSize / (1024 * 1024)).toFixed(2)} MB` : 'Stream Ready';

        newlyAdded.push({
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

        if (vaultAutoReply && chatIdStr && !repliedSet.has(updateId)) {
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
              const cpJson = (await cpResp.json().catch(() => ({}))) as { ok?: boolean; result?: { message_id?: number } };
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

      try {
        if (maxUpdateId > lastOffset) {
          localStorage.setItem('asiaflix_tg_vault_last_update_id', String(maxUpdateId));
        }
        localStorage.setItem('asiaflix_tg_vault_replied_updates_v1', JSON.stringify(Array.from(repliedSet).slice(-120)));
      } catch {}

      if (newlyAdded.length > 0) {
        setVaultInboxItems((prev) => {
          const seen = new Set(prev.map((x) => x.vcode));
          const merged = [...newlyAdded.filter((x) => !seen.has(x.vcode)).reverse(), ...prev].slice(0, 30);
          try {
            localStorage.setItem('asiaflix_tg_vault_inbox_v1', JSON.stringify(merged));
          } catch {}
          return merged;
        });
        setVaultPollNotice(
          `✅ Detected ${newlyAdded.length} new forwarded media item(s) & masked into Secret Vault Codes!${
            switchedFromWebhook ? ' (Switched bot from webhook to polling mode.)' : ''
          }`
        );
      } else {
        setVaultPollNotice(
          `✅ Bot inbox checked — no new forwarded media updates since last poll.${
            switchedFromWebhook ? ' (Switched from webhook to polling mode.)' : ''
          }`
        );
      }
    } catch {
      setVaultPollNotice('❌ Network error while polling Telegram Bot getUpdates.');
    } finally {
      setIsPollingVault(false);
    }
  };

  useEffect(() => {
    if (googleSheetUrl) {
      setSheetUrlDraft(googleSheetUrl);
    }
  }, [googleSheetUrl]);

  useEffect(() => {
    setApkUrlDraft(customApkUrl);
  }, [customApkUrl]);

  useEffect(() => {
    if (telegramBotSettings) {
      setBotDraft(telegramBotSettings);
    }
  }, [telegramBotSettings]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setTgTargetScope('ALL_OFFICIAL');
    }
  }, [initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const localPersisted = readPersistedAdminSessionLocal();
    if (isAuthenticatedParent || localPersisted.authenticated) {
      setIsAuthenticated(true);
      if (!isAuthenticatedParent && localPersisted.role) {
        setSessionAdminRole(localPersisted.role);
        setSessionCoAdmin(localPersisted.coAdmin);
      }
    } else {
      void readPersistedAdminSessionFromIdb().then((idbRec) => {
        if (cancelled || !idbRec) return;
        try {
          localStorage.setItem(ADMIN_PERSIST_KEY, JSON.stringify(idbRec));
        } catch {}
        setIsAuthenticated(true);
        setSessionAdminRole(idbRec.role);
        setSessionCoAdmin(idbRec.coAdmin);
        onAuthSuccess?.(idbRec.role, idbRec.coAdmin);
      });
    }
    setPinInput('');
    setAuthError(null);
    setTgSentHistory(getTelegramSentHistory());
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAuthenticatedParent]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [isSavingSupabase, setIsSavingSupabase] = useState(false);

  // Supabase Live Stats State
  const [sbStats, setSbStats] = useState<{
    connected: boolean;
    titlesCount: number;
    audiosCount: number;
    uploadsCount: number;
    notificationsCount: number;
    error?: string;
  } | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  // Seeder State
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedProgress, setSeedProgress] = useState<{ current: number; total: number; name: string } | null>(null);

  // Curated Dramas Local Work Copy
  const [localDramas, setLocalDramas] = useState<DramaItem[]>(dramas);
  const [curationSearch, setCurationSearch] = useState('');
  const [curationFilter, setCurationFilter] = useState<'all' | 'spotlight' | 'trending' | 'weekend'>('all');

  const getEffectiveTelegramTargets = (scope: string): string => {
    const cleanScope = (scope || '').trim();
    if (cleanScope === 'CUSTOM') {
      const { chatId } = getResolvedStreamReleaseDestination(botDraft);
      return chatId || `${OFFICIAL_STREAM_GROUP_ID},${OFFICIAL_MAIN_CHANNEL_ID}`;
    }
    return cleanScope || 'ALL_OFFICIAL';
  };

  const commitScopedDramasUpdate = (nextScoped: DramaItem[]) => {
    setLocalDramas(nextScoped);
    onUpdateDramasCuration(nextScoped);
    return nextScoped;
  };

  // Weekend settings local copy
  const [localWeekend, setLocalWeekend] = useState<WeekendSettings>(weekendSettings);

  // Sync props to local on open
  React.useEffect(() => {
    setLocalDramas(dramas);
  }, [dramas]);

  React.useEffect(() => {
    setLocalWeekend(weekendSettings);
  }, [weekendSettings]);

  // Homepage Banners Local State
  const [localBanners, setLocalBanners] = useState<HeroBannerSlide[]>(heroBanners);
  const [bannerFormMode, setBannerFormMode] = useState<'create' | 'edit'>('create');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerBackdropUrl, setBannerBackdropUrl] = useState('');
  const [bannerAudio, setBannerAudio] = useState('Hindi Dubbed');
  const [bannerCategory, setBannerCategory] = useState('K-Drama');
  const [bannerYear, setBannerYear] = useState('2026');
  const [bannerRating, setBannerRating] = useState('9.8');
  const [bannerScheduleInfo, setBannerScheduleInfo] = useState('Sat & Sun Mega Drops · 1080p FHD');
  const [bannerSynopsis, setBannerSynopsis] = useState('');
  const [bannerTelegramUrl, setBannerTelegramUrl] = useState('');
  const [bannerBadge, setBannerBadge] = useState('👑 TOP 1');
  const [bannerSetAsFront, setBannerSetAsFront] = useState(true);

  useEffect(() => {
    setLocalBanners(heroBanners);
  }, [heroBanners]);

  // Load stats when modal opens and is authenticated
  React.useEffect(() => {
    if (isOpen && isAuthenticated) {
      loadStats();
    }
  }, [isOpen, isAuthenticated]);

  const loadStats = async () => {
    setIsLoadingStats(true);
    const stats = await fetchSupabaseStats();
    setSbStats(stats);
    setIsLoadingStats(false);
  };

  const handleSeedSupabase = async () => {
    if (!window.confirm('Sync master catalog titles into cloud database? This will update all 1080p metadata and links.')) {
      return;
    }

    setIsSeeding(true);
    setSeedProgress({ current: 0, total: INITIAL_DRAMAS.length, name: 'Starting sync...' });

    const result = await seedCatalogToSupabase(INITIAL_DRAMAS, (curr, tot, name) => {
      setSeedProgress({ current: curr, total: tot, name });
    });

    setIsSeeding(false);
    setSeedProgress(null);
    if (result.seeded > 0) {
      setSuccessMessage(`Synced ${result.seeded} titles to cloud database successfully! 🎉`);
    } else {
      setSuccessMessage(`⚠️ Cloud Sync failed: ${result.lastError || 'Permission Denied'}. Please run the GRANT query in Supabase SQL Editor.`);
    }
    loadStats();
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  // New Drama Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DramaCategory>('K-Drama');
  const [year, setYear] = useState('2026');
  const [audio, setAudio] = useState<AudioType>('Hindi Dubbed');
  const [poster, setPoster] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [episodesCount, setEpisodesCount] = useState('16');
  const [synopsis, setSynopsis] = useState('');
  const [makeSpotlight, setMakeSpotlight] = useState(true);
  const [makeWeekend, setMakeWeekend] = useState(false);

  // Admin Subtitles Manager State
  const [adminSubOverrides, setAdminSubOverrides] = useState<Record<string, AdminSubtitleEntry[]>>(() =>
    getAdminSubtitleOverrides()
  );
  const [subTargetDramaId, setSubTargetDramaId] = useState<string>(() => dramas[0]?.id || '');
  const [subTargetEp, setSubTargetEp] = useState<string>('all');
  const [subLangCode, setSubLangCode] = useState<string>('hin_eng');
  const [subUrlInput, setSubUrlInput] = useState<string>('');
  const [subUploadPreview, setSubUploadPreview] = useState<{ fileName: string; cueCount: number; dataUrl: string } | null>(null);
  const [subSaveFeedback, setSubSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!subTargetDramaId && localDramas.length > 0) {
      setSubTargetDramaId(localDramas[0].id);
    }
  }, [localDramas, subTargetDramaId]);

  // Admin Caption-to-Audio Dubbing Generator (.WAV) & AsiaFlix Prime Dubber Workstation State
  const [dubGenDramaId, setDubGenDramaId] = useState<string>(() => dramas[0]?.id || '');
  const [dubGenEpNum, setDubGenEpNum] = useState<string>('1');
  const [dubGenTargetLang, setDubGenTargetLang] = useState<'hinglish' | 'hi' | 'en'>('hinglish');
  const [dubGenSubSource, setDubGenSubSource] = useState<string>('');
  const [dubGenFetchUrlInput, setDubGenFetchUrlInput] = useState<string>('');
  const [dubGenCues, setDubGenCues] = useState<DubberCuePreviewItem[]>([]);
  const [isPreparingDubCues, setIsPreparingDubCues] = useState<boolean>(false);
  const [previewingCueId, setPreviewingCueId] = useState<string | null>(null);
  const [isGeneratingDubWav, setIsGeneratingDubWav] = useState<boolean>(false);
  const [dubGenProgress, setDubGenProgress] = useState<{ completed: number; total: number; stage: string } | null>(null);
  const [dubGenError, setDubGenError] = useState<string | null>(null);
  const [dubGenResult, setDubGenResult] = useState<{
    blob: Blob;
    url: string;
    fileName: string;
    sizeMb: string;
    durationSec: number;
    synthesizedCues: number;
    totalCues: number;
    epNum: number;
  } | null>(null);
  const [isUploadingDubTg, setIsUploadingDubTg] = useState<boolean>(false);
  const [dubTgUploadResult, setDubTgUploadResult] = useState<{
    fileId: string;
    streamUrl: string;
    sizeMb: number;
    exceedsGetFile20Mb?: boolean;
  } | null>(null);
  const [dubCopiedTag, setDubCopiedTag] = useState<string | null>(null);
  const dubGenAbortRef = useRef<AbortController | null>(null);

  const findSubtitleSourceForEpisode = (dramaId: string, epNumRaw: string): string => {
    const targetDrama = localDramas.find((d) => d.id === dramaId);
    if (!targetDrama) return '';
    const epNum = Math.max(1, parseInt(epNumRaw, 10) || 1);
    const matchedEp =
      (targetDrama.episodes || []).find((ep) => {
        const n = typeof ep.episodeNumber === 'number'
          ? ep.episodeNumber
          : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
        return n === epNum;
      }) || targetDrama.episodes?.[0];
    return (
      matchedEp?.subtitles?.en?.url ||
      matchedEp?.subtitles?.hinglish?.url ||
      matchedEp?.subtitles?.hi?.url ||
      matchedEp?.subtitleLink ||
      matchedEp?.subtitleTracks?.[0]?.url ||
      (matchedEp?.subtitles ? Object.values(matchedEp.subtitles)[0]?.url : '') ||
      targetDrama.subtitles?.en?.url ||
      targetDrama.subtitles?.hinglish?.url ||
      targetDrama.subtitleLink ||
      targetDrama.subtitleTracks?.[0]?.url ||
      ''
    );
  };

  useEffect(() => {
    if (!dubGenDramaId && localDramas.length > 0) {
      setDubGenDramaId(localDramas[0].id);
      return;
    }
    const autoUrl = findSubtitleSourceForEpisode(dubGenDramaId, dubGenEpNum);
    if (autoUrl && !dubGenSubSource.trim().includes('-->')) {
      setDubGenSubSource(autoUrl);
      setDubGenFetchUrlInput(autoUrl);
    }
  }, [dubGenDramaId, dubGenEpNum, localDramas]);

  useEffect(() => {
    return () => {
      if (dubGenResult?.url) {
        try {
          URL.revokeObjectURL(dubGenResult.url);
        } catch {}
      }
      dubGenAbortRef.current?.abort();
    };
  }, [dubGenResult?.url]);

  const handleLoadAndTranslateDubCues = async (overrideSource?: string, autoTranslate = true) => {
    const src = (overrideSource ?? (dubGenFetchUrlInput.trim() || dubGenSubSource)).trim();
    if (!src) {
      setDubGenError('Please upload an .srt/.vtt file, enter a Subtitle URL, or paste raw captions first.');
      return;
    }
    dubGenAbortRef.current?.abort();
    const ctrl = new AbortController();
    dubGenAbortRef.current = ctrl;
    setDubGenError(null);
    setIsPreparingDubCues(true);
    setDubGenProgress({ completed: 0, total: 1, stage: 'Fetching captions & stripping SFX tags...' });
    try {
      const cues = await loadAndPrepareDubberCues({
        subtitleUrlOrText: src,
        targetLang: dubGenTargetLang,
        autoTranslate,
        signal: ctrl.signal,
        onProgress: (info) => setDubGenProgress(info),
      });
      setDubGenCues(cues);
      if (/^https?:\/\//i.test(src)) {
        setDubGenFetchUrlInput(src);
        setDubGenSubSource(src);
      }
    } catch (err) {
      setDubGenError(err instanceof Error ? err.message : 'Failed loading subtitle cues.');
    } finally {
      setIsPreparingDubCues(false);
    }
  };

  const handleAutoTranslateLoadedDubCues = async () => {
    if (dubGenCues.length === 0) {
      await handleLoadAndTranslateDubCues(undefined, true);
      return;
    }
    dubGenAbortRef.current?.abort();
    const ctrl = new AbortController();
    dubGenAbortRef.current = ctrl;
    setDubGenError(null);
    setIsPreparingDubCues(true);
    setDubGenProgress({ completed: 0, total: dubGenCues.length, stage: 'Translating lines to Hinglish/Hindi...' });
    try {
      const translated = await retranslateDubberCues(
        dubGenCues,
        dubGenTargetLang,
        (info) => setDubGenProgress(info),
        ctrl.signal
      );
      setDubGenCues(translated);
    } catch (err) {
      setDubGenError(err instanceof Error ? err.message : 'Failed translating cues.');
    } finally {
      setIsPreparingDubCues(false);
    }
  };

  const handleSpeakPreviewDubCue = async (cue: DubberCuePreviewItem) => {
    setDubGenError(null);
    setPreviewingCueId(cue.id);
    try {
      await speakDubberCuePreview({
        text: cue.translatedText || cue.spokenText,
        persona: cue.persona,
        targetLang: dubGenTargetLang,
      });
    } catch (err) {
      setDubGenError(err instanceof Error ? err.message : 'Preview playback failed.');
    } finally {
      setPreviewingCueId((prev) => (prev === cue.id ? null : prev));
    }
  };

  const handleGenerateEpisodeDubWav = async (directNoTranslate = false) => {
    const targetDrama = localDramas.find((d) => d.id === dubGenDramaId);
    const epNum = Math.max(1, parseInt(dubGenEpNum, 10) || 1);
    const sourceText = dubGenSubSource.trim() || dubGenFetchUrlInput.trim() || findSubtitleSourceForEpisode(dubGenDramaId, dubGenEpNum);
    if (!sourceText && dubGenCues.length === 0) {
      setDubGenError('Please upload an .srt/.vtt file, enter a subtitle URL, or paste raw captions first.');
      return;
    }

    if (dubGenResult?.url) {
      try {
        URL.revokeObjectURL(dubGenResult.url);
      } catch {}
    }
    dubGenAbortRef.current?.abort();
    const ctrl = new AbortController();
    dubGenAbortRef.current = ctrl;

    setDubGenError(null);
    setDubGenResult(null);
    setDubTgUploadResult(null);
    setIsGeneratingDubWav(true);
    setDubGenProgress({
      completed: 0,
      total: 1,
      stage: directNoTranslate
        ? 'Initializing Direct Dubbing (Keeping Hinglish/Hindi script as-is)...'
        : 'Initializing AsiaFlix Prime Dubber synthesizer...',
    });

    try {
      const useFreshRawScript = directNoTranslate && sourceText.includes('-->');
      const out = await generateFullEpisodeDubbedAudioWav({
        subtitleUrlOrText: sourceText,
        targetLang: dubGenTargetLang,
        dramaTitle: targetDrama?.title || 'episode',
        epNum,
        preparedCues: !useFreshRawScript && dubGenCues.length > 0 ? dubGenCues : undefined,
        skipTranslate: directNoTranslate,
        signal: ctrl.signal,
        onProgress: (info) => setDubGenProgress(info),
      });
      const blobUrl = URL.createObjectURL(out.wavBlob);
      setDubGenResult({
        blob: out.wavBlob,
        url: blobUrl,
        fileName: out.fileName,
        sizeMb: (out.wavBlob.size / (1024 * 1024)).toFixed(2),
        durationSec: out.durationSec,
        synthesizedCues: out.synthesizedCues,
        totalCues: out.totalCues,
        epNum,
      });
    } catch (err) {
      setDubGenError(err instanceof Error ? err.message : 'Failed to generate dubbed audio.');
    } finally {
      setIsGeneratingDubWav(false);
    }
  };

  const handleUploadDubWavToTelegram = async () => {
    if (!dubGenResult?.blob) return;
    const targetDrama = localDramas.find((d) => d.id === dubGenDramaId);
    const { token, chatId } = getResolvedStreamReleaseDestination(botDraft);
    setDubGenError(null);
    setIsUploadingDubTg(true);
    try {
      const qs = new URLSearchParams({
        fileName: dubGenResult.fileName,
        title: `${targetDrama?.title || 'AsiaFlix Prime'} Ep ${dubGenResult.epNum} (${dubGenTargetLang.toUpperCase()})`,
        performer: 'AsiaFlix Prime Dubber',
        epNum: String(dubGenResult.epNum),
      });
      if (chatId) qs.set('chatId', chatId);

      let resp = await fetch(`/api/telegram/upload-audio?${qs.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: dubGenResult.blob,
      });

      if (resp.status === 400 || resp.status === 415) {
        const audioBase64 = await new Promise<string>((resolve) => {
          const rd = new FileReader();
          rd.onloadend = () => resolve(typeof rd.result === 'string' ? rd.result : '');
          rd.readAsDataURL(dubGenResult.blob);
        });
        resp = await fetch('/api/telegram/upload-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            fileName: dubGenResult.fileName,
            title: `${targetDrama?.title || 'AsiaFlix Prime'} Ep ${dubGenResult.epNum}`,
            performer: 'AsiaFlix Prime Dubber',
            epNum: dubGenResult.epNum,
            ...(chatId ? { chatId } : {}),
            ...(token ? { botToken: token } : {}),
          }),
        });
      }

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        fileId?: string;
        streamUrl?: string;
        sizeMb?: number;
        exceedsGetFile20Mb?: boolean;
        error?: string;
      };
      if (!data.ok || !data.fileId || !data.streamUrl) {
        throw new Error(data.error || 'Telegram Bot audio upload failed.');
      }
      setDubTgUploadResult({
        fileId: data.fileId,
        streamUrl: data.streamUrl,
        sizeMb: data.sizeMb || Number(dubGenResult.sizeMb),
        exceedsGetFile20Mb: data.exceedsGetFile20Mb,
      });
    } catch (err) {
      setDubGenError(err instanceof Error ? err.message : 'Failed uploading dubbed audio to Telegram Bot.');
    } finally {
      setIsUploadingDubTg(false);
    }
  };

  // Bulk Link & Host Migrator State
  const [migratorOldHost, setMigratorOldHost] = useState<string>(
    'https://huggingface.co/datasets/asiaflixprime/dramas/resolve/main/'
  );
  const [migratorNewHost, setMigratorNewHost] = useState<string>('');
  const [migratorScope, setMigratorScope] = useState<string>('all');
  const [migratorIncludeSubtitles, setMigratorIncludeSubtitles] = useState<boolean>(true);
  const [migratorIncludeAudio, setMigratorIncludeAudio] = useState<boolean>(true);
  const [migratorFeedback, setMigratorFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Batch Episode URL Paster State
  const [batchTargetDramaId, setBatchTargetDramaId] = useState<string>(() => dramas[0]?.id || '');
  const [batchTrack, setBatchTrack] = useState<'Hindi Dubbed' | 'Hindi Fan Dubbed' | 'Original / Eng Sub'>('Hindi Dubbed');
  const [batchField, setBatchField] = useState<'video' | 'audio' | 'subtitle'>('video');
  const [batchSubLangCode, setBatchSubLangCode] = useState<string>('hin_eng');
  const [batchUrlsText, setBatchUrlsText] = useState<string>('');
  const [batchAutoPostTelegram, setBatchAutoPostTelegram] = useState<boolean>(true);
  const [batchFeedback, setBatchFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (localDramas.length === 0) {
      return;
    }
    if (!localDramas.some((d) => d.id === batchTargetDramaId)) {
      setBatchTargetDramaId(localDramas[0].id);
    }
    if (!localDramas.some((d) => d.id === quickEpDramaId)) {
      setQuickEpDramaId(localDramas[0].id);
    }
    if (migratorScope !== 'all' && !localDramas.some((d) => d.id === migratorScope)) {
      setMigratorScope('all');
    }
  }, [localDramas, batchTargetDramaId, quickEpDramaId, migratorScope]);

  const migratorMatchSummary = useMemo(() => {
    const oldTrimmed = migratorOldHost.trim().toLowerCase();
    if (!oldTrimmed) return { matchedLinks: 0, matchedTitles: 0 };
    let matchedLinks = 0;
    let matchedTitles = 0;
    const targetDramas =
      migratorScope === 'all' ? localDramas : localDramas.filter((d) => d.id === migratorScope);

    for (const d of targetDramas) {
      let titleHit = false;
      const checkUrl = (u?: string) => {
        if (u && u.toLowerCase().includes(oldTrimmed)) {
          matchedLinks += 1;
          titleHit = true;
        }
      };
      checkUrl(d.movieStreamLink);
      checkUrl(d.movieFanDubStreamLink);
      checkUrl(d.movieEngSubStreamLink);
      if (migratorIncludeSubtitles) {
        checkUrl(d.subtitleLink);
        Object.values(d.subtitles || {}).forEach((s) => checkUrl(s?.url));
        (d.subtitleTracks || []).forEach((s) => checkUrl(s?.url));
      }
      for (const ep of d.episodes || []) {
        checkUrl(ep.streamLink);
        checkUrl(ep.hindiFanDubStreamLink);
        checkUrl(ep.engSubStreamLink);
        if (migratorIncludeAudio) {
          checkUrl(ep.hindiCustomAudioLink);
          checkUrl(ep.fanDubCustomAudioLink);
          checkUrl(ep.origCustomAudioLink);
        }
        if (migratorIncludeSubtitles) {
          checkUrl(ep.subtitleLink);
          Object.values(ep.subtitles || {}).forEach((s) => checkUrl(s?.url));
          (ep.subtitleTracks || []).forEach((s) => checkUrl(s?.url));
        }
      }
      if (titleHit) matchedTitles += 1;
    }
    return { matchedLinks, matchedTitles };
  }, [localDramas, migratorOldHost, migratorScope, migratorIncludeSubtitles, migratorIncludeAudio]);

  const handleApplyHostMigration = (e: React.FormEvent) => {
    e.preventDefault();
    setMigratorFeedback(null);
    const oldPrefix = migratorOldHost.trim();
    const newPrefix = migratorNewHost.trim();
    if (!oldPrefix || !newPrefix) {
      setMigratorFeedback({
        type: 'error',
        message: 'Enter both the Old Host / URL Prefix and the New Host / URL Prefix.',
      });
      return;
    }

    const escapedOld = oldPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixRegex = new RegExp(escapedOld, 'gi');
    let replacedCount = 0;
    let affectedTitles = 0;

    const replaceUrl = (u?: string): string | undefined => {
      if (!u) return u;
      if (u.toLowerCase().includes(oldPrefix.toLowerCase())) {
        replacedCount += 1;
        return normalizeUniversalAssetUrl(u.replace(prefixRegex, newPrefix));
      }
      return u;
    };

    const updatedScoped = localDramas.map((d) => {
      if (migratorScope !== 'all' && d.id !== migratorScope) return d;
      const before = replacedCount;

      const nextSubs = d.subtitles
        ? Object.fromEntries(
            Object.entries(d.subtitles).map(([k, v]) => [
              k,
              migratorIncludeSubtitles && v?.url
                ? { ...v, url: replaceUrl(v.url) || v.url }
                : v,
            ])
          )
        : d.subtitles;

      const nextSubTracks = d.subtitleTracks
        ? d.subtitleTracks.map((t) =>
            migratorIncludeSubtitles ? { ...t, url: replaceUrl(t.url) || t.url } : t
          )
        : d.subtitleTracks;

      const nextEpisodes = (d.episodes || []).map((ep) => {
        const nextEpSubs = ep.subtitles
          ? Object.fromEntries(
              Object.entries(ep.subtitles).map(([k, v]) => [
                k,
                migratorIncludeSubtitles && v?.url
                  ? { ...v, url: replaceUrl(v.url) || v.url }
                  : v,
              ])
            )
          : ep.subtitles;

        const nextEpSubTracks = ep.subtitleTracks
          ? ep.subtitleTracks.map((t) =>
              migratorIncludeSubtitles ? { ...t, url: replaceUrl(t.url) || t.url } : t
            )
          : ep.subtitleTracks;

        return {
          ...ep,
          streamLink: replaceUrl(ep.streamLink),
          hindiFanDubStreamLink: replaceUrl(ep.hindiFanDubStreamLink),
          engSubStreamLink: replaceUrl(ep.engSubStreamLink),
          hindiCustomAudioLink: migratorIncludeAudio
            ? replaceUrl(ep.hindiCustomAudioLink)
            : ep.hindiCustomAudioLink,
          fanDubCustomAudioLink: migratorIncludeAudio
            ? replaceUrl(ep.fanDubCustomAudioLink)
            : ep.fanDubCustomAudioLink,
          origCustomAudioLink: migratorIncludeAudio
            ? replaceUrl(ep.origCustomAudioLink)
            : ep.origCustomAudioLink,
          subtitleLink: migratorIncludeSubtitles ? replaceUrl(ep.subtitleLink) : ep.subtitleLink,
          subtitles: nextEpSubs,
          subtitleTracks: nextEpSubTracks,
        };
      });

      const nextDrama: DramaItem = {
        ...d,
        movieStreamLink: replaceUrl(d.movieStreamLink),
        movieFanDubStreamLink: replaceUrl(d.movieFanDubStreamLink),
        movieEngSubStreamLink: replaceUrl(d.movieEngSubStreamLink),
        subtitleLink: migratorIncludeSubtitles ? replaceUrl(d.subtitleLink) : d.subtitleLink,
        subtitles: nextSubs,
        subtitleTracks: nextSubTracks,
        episodes: nextEpisodes,
      };

      if (replacedCount > before) affectedTitles += 1;
      return nextDrama;
    });

    if (replacedCount === 0) {
      setMigratorFeedback({
        type: 'error',
        message: 'No existing episode, audio, or subtitle links matched that Old Host prefix.',
      });
      return;
    }

    commitScopedDramasUpdate(updatedScoped);
    setSuccessMessage(`Migrated ${replacedCount} links across ${affectedTitles} title(s) live!`);
    setMigratorFeedback({
      type: 'success',
      message: `Replaced ${replacedCount} URL(s) across ${affectedTitles} title(s) and saved to live catalog.`,
    });
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleApplyBatchEpisodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchFeedback(null);
    if (!batchTargetDramaId) {
      setBatchFeedback({ type: 'error', message: 'Select a target series first.' });
      return;
    }
    const rawLines = batchUrlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      setBatchFeedback({ type: 'error', message: 'Paste at least one episode URL (one per line, HD1 = URL, FD1 = URL, OD1 = URL, or EpNum|URL).' });
      return;
    }

    const parsedEntries: Array<{ epNum: number; url: string }> = [];
    let autoIndex = 1;
    for (const line of rawLines) {
      const labeledMatch = line.match(
        /^(?:(?:hd|fd|os|ep|episode|e|sub|s\d{1,2}e)\s*[-_#]?\s*)?(\d+)\s*[|=,:\t]+\s*(https?:\/\/.+)$/i
      );
      const urlRaw = labeledMatch ? labeledMatch[2] : line;
      if (batchField === 'video') {
        const voeCheck = parseVoeEmbedUrl(urlRaw);
        if (voeCheck && !voeCheck.valid) {
          setBatchFeedback({
            type: 'error',
            message: voeCheck.errorMessage || 'Invalid Prime Server embed URL. Expected /e/<video_id> format.',
          });
          return;
        }
      }
      const seInsideUrl = !labeledMatch ? urlRaw.match(/S\d{1,2}E(\d{1,3})/i) : null;
      const epNum = labeledMatch
        ? Math.max(1, parseInt(labeledMatch[1], 10))
        : seInsideUrl
          ? Math.max(1, parseInt(seInsideUrl[1], 10))
          : autoIndex;
      const normalized = normalizeUniversalAssetUrl(urlRaw);
      if (/^https?:\/\//i.test(normalized)) {
        parsedEntries.push({ epNum, url: normalized });
      }
      autoIndex = epNum + 1;
    }

    if (parsedEntries.length === 0) {
      setBatchFeedback({
        type: 'error',
        message: 'No valid http(s) URLs found. Supports "HD1 = URL", "FD1 = URL", "OD1 = URL", "1|URL", or plain URLs.',
      });
      return;
    }

    const targetDrama = localDramas.find((d) => d.id === batchTargetDramaId);
    if (!targetDrama) return;

    const getEpNumeric = (epNo: number | string) => {
      if (typeof epNo === 'number') return epNo;
      const m = String(epNo).match(/(\d+)/);
      return m ? parseInt(m[1], 10) : 1;
    };

    const nextEpisodes = [...(targetDrama.episodes || [])];
    const subMeta = ADMIN_SUB_LANG_META[batchSubLangCode] || {
      label: batchSubLangCode.toUpperCase(),
      langTag: 'en-US',
    };

    for (const entry of parsedEntries) {
      const idx = nextEpisodes.findIndex((ep) => getEpNumeric(ep.episodeNumber) === entry.epNum);
      const existing = idx >= 0
        ? nextEpisodes[idx]
        : {
            id: `${targetDrama.id}-ep-${entry.epNum}`,
            episodeNumber: entry.epNum,
            title: `Episode ${entry.epNum}`,
            audio: batchTrack as AudioType,
            telegramUrl: targetDrama.telegramUrl || '',
            quality: targetDrama.qualityBadge || '1080p FHD',
          };

      const patched = { ...existing };
      if (batchField === 'video') {
        if (batchTrack === 'Hindi Dubbed') patched.streamLink = entry.url;
        else if (batchTrack === 'Hindi Fan Dubbed') patched.hindiFanDubStreamLink = entry.url;
        else patched.engSubStreamLink = entry.url;
      } else if (batchField === 'audio') {
        if (batchTrack === 'Hindi Dubbed') patched.hindiCustomAudioLink = entry.url;
        else if (batchTrack === 'Hindi Fan Dubbed') patched.fanDubCustomAudioLink = entry.url;
        else patched.origCustomAudioLink = entry.url;
      } else {
        patched.subtitleLink = entry.url;
        patched.subtitles = {
          ...(patched.subtitles || {}),
          [batchSubLangCode]: {
            code: batchSubLangCode,
            label: subMeta.label,
            langTag: subMeta.langTag,
            url: entry.url,
          },
        };
      }

      if (batchField === 'video') {
        const hadPriorStream = Boolean(
          batchTrack === 'Hindi Dubbed'
            ? existing.streamLink
            : batchTrack === 'Hindi Fan Dubbed'
              ? existing.hindiFanDubStreamLink
              : existing.engSubStreamLink
        );
        if (!hadPriorStream) {
          patched.addedAt = Date.now();
        }
      }

      if (idx >= 0) nextEpisodes[idx] = patched;
      else nextEpisodes.push(patched);
    }

    nextEpisodes.sort((a, b) => getEpNumeric(a.episodeNumber) - getEpNumeric(b.episodeNumber));

    const updatedScoped = localDramas.map((d) =>
      d.id === batchTargetDramaId
        ? {
            ...d,
            episodes: nextEpisodes,
            totalEpisodes: Math.max(d.totalEpisodes || 0, nextEpisodes.length),
          }
        : d
    );

    commitScopedDramasUpdate(updatedScoped);
    setBatchUrlsText('');

    let tgFeedback = '';
    const streamDest = getResolvedStreamReleaseDestination(botDraft);
    const tgDestToken = streamDest.token;
    const tgDestChat = streamDest.chatId;
    if (
      batchAutoPostTelegram &&
      batchField === 'video' &&
      tgDestChat
    ) {
      const latestEpNum = Math.max(...parsedEntries.map((item) => item.epNum));
      const slug = createDramaSlug(targetDrama);
      const watchUrl = `https://asiaflixprime.pages.dev/watch/${slug}/ep-${latestEpNum}`;
      const isFilm = targetDrama.isMovie || targetDrama.category === 'Asian Movies';
      const totalEpsNum = targetDrama.totalEpisodes || nextEpisodes.length;
      const tgRes = await sendBrandedTelegramEpisodePost(tgDestToken, tgDestChat, {
        title: targetDrama.title,
        episodeNumber: latestEpNum,
        totalEpisodesCount: totalEpsNum,
        isMovie: isFilm,
        isFinalEpisode: !isFilm && totalEpsNum > 0 && latestEpNum >= totalEpsNum,
        audioLabel: batchTrack,
        totalEpisodesText: targetDrama.details || `${nextEpisodes.length} Episodes`,
        genres: (targetDrama.tags && targetDrama.tags.length > 0 ? targetDrama.tags.slice(0, 2).join(', ') : targetDrama.subCategory || targetDrama.category) || 'Asian Drama',
        hashtags: targetDrama.tags,
        ageRating: targetDrama.ageRating || 'UA 13+',
        statusText: isFilm ? 'Full Movie Now Streaming' : `Now Streaming Ep ${latestEpNum}`,
        storyline: targetDrama.synopsis,
        rating: targetDrama.rating,
        releaseYear: targetDrama.releaseYear,
        imageUrl: targetDrama.thumbnailUrl || (targetDrama as { groupPostImage?: string }).groupPostImage || targetDrama.groupPostUrl || targetDrama.episodeThumbnails?.[latestEpNum] || targetDrama.heroBanner2 || targetDrama.heroBanner || targetDrama.poster,
        fallbackImageUrls: [
          targetDrama.thumbnailUrl,
          targetDrama.episodeThumbnails?.[latestEpNum],
          targetDrama.backdrop,
          targetDrama.heroBanner,
          targetDrama.heroBanner2,
          targetDrama.poster,
        ].filter((u): u is string => Boolean(u)),
        watchUrl,
      });
      tgFeedback = tgRes.success ? ` + Branded 16:9 Telegram Post Sent (${tgDestChat})!` : ` (Telegram: ${tgRes.error})`;
    }

    setSuccessMessage(`Applied ${parsedEntries.length} ${batchField} links to "${targetDrama.title}"!${tgFeedback}`);
    setBatchFeedback({
      type: 'success',
      message: `Updated ${parsedEntries.length} episode(s) (${batchTrack} • ${batchField.toUpperCase()}) on "${targetDrama.title}".${tgFeedback}`,
    });
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const ADMIN_SUB_LANG_META: Record<string, { label: string; langTag: string }> = {
    hin_eng: { label: '🇮🇳 Hindi + Eng Mix', langTag: 'hi-IN' },
    hin: { label: '🇮🇳 Hindi', langTag: 'hi-IN' },
    eng: { label: '🇬🇧 English', langTag: 'en-US' },
    ur: { label: '🇵🇰 Urdu', langTag: 'ur-PK' },
    tam: { label: '🇮🇳 Tamil', langTag: 'ta-IN' },
    tel: { label: '🇮🇳 Telugu', langTag: 'te-IN' },
    ben: { label: '🇮🇳 Bengali', langTag: 'bn-IN' },
    mar: { label: '🇮🇳 Marathi', langTag: 'mr-IN' },
    kor: { label: '🇰🇷 Korean', langTag: 'ko-KR' },
    chi: { label: '🇨🇳 Chinese', langTag: 'zh-CN' },
    ind: { label: '🇮🇩 Indonesian', langTag: 'id-ID' },
  };

  const handleAdminSubFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const cues = parseSrtOrVttContent(content);
      if (cues.length === 0) {
        setSubSaveFeedback({
          type: 'error',
          message: `No valid subtitle timestamps found in "${file.name}". Please upload a valid .srt, .md.srt, or .vtt file.`,
        });
        return;
      }
      const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(content)}`;
      setSubUploadPreview({ fileName: file.name, cueCount: cues.length, dataUrl });
      setSubSaveFeedback({
        type: 'success',
        message: `Parsed ${cues.length} subtitle cues from "${file.name}". Click Save Subtitle Track to publish.`,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyAdminSubEntryToDramas = (
    dramaId: string,
    entriesForDrama: AdminSubtitleEntry[]
  ) => {
    const updated = localDramas.map((d) => {
      if (d.id !== dramaId) return d;
      const dramaSubMap: Record<string, { code: string; label: string; langTag: string; url: string }> = {
        ...(d.subtitles || {}),
      };
      entriesForDrama
        .filter((item) => item.epNum === 'all')
        .forEach((item) => {
          dramaSubMap[item.code] = {
            code: item.code,
            label: item.label,
            langTag: item.langTag,
            url: item.url,
          };
        });

      const updatedEpisodes = d.episodes.map((ep) => {
        const epNum =
          typeof ep.episodeNumber === 'number'
            ? ep.episodeNumber
            : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '1', 10);
        const epSubMap = { ...(ep.subtitles || {}) };
        entriesForDrama
          .filter((item) => item.epNum === epNum)
          .forEach((item) => {
            epSubMap[item.code] = {
              code: item.code,
              label: item.label,
              langTag: item.langTag,
              url: item.url,
            };
          });
        return {
          ...ep,
          subtitles: Object.keys(epSubMap).length > 0 ? epSubMap : ep.subtitles,
          subtitleLink: Object.values(epSubMap)[0]?.url || ep.subtitleLink,
        };
      });

      return {
        ...d,
        subtitles: Object.keys(dramaSubMap).length > 0 ? dramaSubMap : d.subtitles,
        subtitleLink: Object.values(dramaSubMap)[0]?.url || d.subtitleLink,
        episodes: updatedEpisodes,
      };
    });
    setLocalDramas(updated);
    onUpdateDramasCuration(updated);
  };

  const handleSaveAdminSubtitle = (e: React.FormEvent) => {
    e.preventDefault();
    setSubSaveFeedback(null);
    if (!subTargetDramaId) {
      setSubSaveFeedback({ type: 'error', message: 'Please select a drama first.' });
      return;
    }
    const rawUrl = subUploadPreview?.dataUrl || normalizeSubtitleUrl(subUrlInput);
    if (!rawUrl || (!/^https?:\/\//i.test(rawUrl) && !/^data:/i.test(rawUrl))) {
      setSubSaveFeedback({
        type: 'error',
        message: 'Paste a valid Hugging Face / direct .srt or .md.srt URL, or upload a local file.',
      });
      return;
    }

    const meta = ADMIN_SUB_LANG_META[subLangCode] || { label: subLangCode.toUpperCase(), langTag: 'en-US' };
    const parsedEp: number | 'all' =
      subTargetEp === 'all' ? 'all' : Math.max(1, parseInt(subTargetEp, 10) || 1);

    const newEntry: AdminSubtitleEntry = {
      code: subLangCode,
      label: meta.label,
      langTag: meta.langTag,
      url: rawUrl,
      epNum: parsedEp,
    };

    const existingList = adminSubOverrides[subTargetDramaId] || [];
    const nextList = [
      ...existingList.filter((item) => !(item.code === newEntry.code && item.epNum === newEntry.epNum)),
      newEntry,
    ];
    const nextMap = { ...adminSubOverrides, [subTargetDramaId]: nextList };
    setAdminSubOverrides(nextMap);
    saveAdminSubtitleOverrides(nextMap);
    applyAdminSubEntryToDramas(subTargetDramaId, nextList);

    setSubUrlInput('');
    setSubUploadPreview(null);
    setSubSaveFeedback({
      type: 'success',
      message: `Saved ${meta.label} (${parsedEp === 'all' ? 'All Episodes / Movie' : `Ep ${parsedEp}`})! Live in player immediately.`,
    });
  };

  const handleRemoveAdminSubtitle = (dramaId: string, code: string, epNum: number | 'all') => {
    const existingList = adminSubOverrides[dramaId] || [];
    const nextList = existingList.filter((item) => !(item.code === code && item.epNum === epNum));
    const nextMap = { ...adminSubOverrides };
    if (nextList.length > 0) {
      nextMap[dramaId] = nextList;
    } else {
      delete nextMap[dramaId];
    }
    setAdminSubOverrides(nextMap);
    saveAdminSubtitleOverrides(nextMap);

    const updated = localDramas.map((d) => {
      if (d.id !== dramaId) return d;
      if (epNum === 'all') {
        const nextDramaSubs = { ...(d.subtitles || {}) };
        delete nextDramaSubs[code];
        return {
          ...d,
          subtitles: Object.keys(nextDramaSubs).length > 0 ? nextDramaSubs : undefined,
        };
      }
      return {
        ...d,
        episodes: d.episodes.map((ep) => {
          const n =
            typeof ep.episodeNumber === 'number'
              ? ep.episodeNumber
              : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '1', 10);
          if (n !== epNum || !ep.subtitles) return ep;
          const nextEpSubs = { ...ep.subtitles };
          delete nextEpSubs[code];
          return {
            ...ep,
            subtitles: Object.keys(nextEpSubs).length > 0 ? nextEpSubs : undefined,
          };
        }),
      };
    });
    setLocalDramas(updated);
    onUpdateDramasCuration(updated);
    setSubSaveFeedback({ type: 'success', message: 'Removed subtitle track.' });
  };

  // Broadcast state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [marqueeDraft, setMarqueeDraft] = useState(currentMarquee);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Brute-force protection & Lockout state
  const [failedAttempts, setFailedAttempts] = useState<number>(() => {
    try {
      return parseInt(localStorage.getItem('asiaflix_failed_attempts') || '0', 10) || 0;
    } catch {
      return 0;
    }
  });
  const [lockoutUntil, setLockoutUntil] = useState<number>(() => {
    try {
      return parseInt(localStorage.getItem('asiaflix_lockout_until') || '0', 10) || 0;
    } catch {
      return 0;
    }
  });
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);

  // Change Password state
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [passChangeSuccess, setPassChangeSuccess] = useState<string | null>(null);
  const [passChangeError, setPassChangeError] = useState<string | null>(null);

  // Cooldown interval effect
  useEffect(() => {
    if (lockoutUntil <= Date.now()) {
      setCooldownRemaining(0);
      return;
    }
    const updateCountdown = () => {
      const left = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setCooldownRemaining(left);
      if (left <= 0) {
        try {
          localStorage.removeItem('asiaflix_lockout_until');
        } catch {}
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [lockoutUntil]);

  const recordFailedAttempt = (customMsg?: string) => {
    const nextFailed = failedAttempts + 1;
    setFailedAttempts(nextFailed);
    try {
      localStorage.setItem('asiaflix_failed_attempts', String(nextFailed));
    } catch {}

    if (nextFailed >= 2) {
      void logPolicyViolationEvent({
        violationType: 'violation_admin_probe',
        severity: 'high',
        title: 'Admin Studio Unauthorized Attempt',
        details: `Failed Admin Studio login attempt #${nextFailed}${emailInput ? ` (email: ${emailInput.trim().toLowerCase().slice(0, 80)})` : ' (PIN mode)'}`,
      });
    }

    if (nextFailed >= 5) {
      const lockTime = Date.now() + 60000; // 60s lockdown
      setLockoutUntil(lockTime);
      try {
        localStorage.setItem('asiaflix_lockout_until', String(lockTime));
      } catch {}
      setAuthError('🚨 Security Alert: 5 incorrect attempts detected! System is locked down for 60 seconds to protect from unauthorized brute-force hacking.');
    } else {
      setAuthError(customMsg || `Access denied! Incorrect password / PIN. (${5 - nextFailed} attempts remaining before security lockdown)`);
    }
  };

  const resetFailedAttempts = () => {
    setFailedAttempts(0);
    setLockoutUntil(0);
    setCooldownRemaining(0);
    try {
      localStorage.removeItem('asiaflix_failed_attempts');
      localStorage.removeItem('asiaflix_lockout_until');
    } catch {}
  };

  const handlePinAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownRemaining > 0) {
      setAuthError(`🚨 Security Lockdown Active: Please wait ${cooldownRemaining}s before attempting again.`);
      return;
    }

    const inputTrimmed = pinInput.trim();
    if (!inputTrimmed) {
      setAuthError('Please enter your security master password / PIN.');
      return;
    }

    const inputHash = await sha256Hex(inputTrimmed);
    let storedHash: string | null = null;
    let customAdminPin: string | null = null;
    try {
      storedHash = localStorage.getItem('asiaflix_master_hash');
      customAdminPin = localStorage.getItem('asiaflix_admin_master_pin');
    } catch {}

    let isValid = false;
    if (customAdminPin) {
      isValid = inputTrimmed === customAdminPin || (storedHash ? inputHash === storedHash : false);
    } else if (storedHash) {
      isValid = inputHash === storedHash;
    }

    if (!customAdminPin && !storedHash) {
      setAuthError('Please sign in with your Supabase Admin email & password in the Password tab.');
      return;
    }

    if (isValid) {
      resetFailedAttempts();
      setIsAuthenticated(true);
      savePersistedAdminSession('owner', null, 'admin');
      setAuthError(null);
      void markCurrentDeviceAsOwnerExcluded();
      onAuthSuccess?.();
    } else {
      recordFailedAttempt();
    }
  };

  const handleSupabaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownRemaining > 0) {
      setAuthError(`🚨 Security Lockdown Active: Please wait ${cooldownRemaining}s before attempting again.`);
      return;
    }
    setAuthError(null);
    if (!passwordInput || !emailInput) {
      setAuthError('Please enter both your admin email and password.');
      return;
    }

    const { user, isAdmin, adminRole: nextRole, coAdminProfile: nextCoAdmin, error } = await loginWithSupabaseAuth(emailInput, passwordInput);
    if (error) {
      recordFailedAttempt(`Authentication failed: ${error}`);
      return;
    }

    // STRICT CHECK: Only verified Owner or Active Co-Admin accounts are granted Studio access!
    if (!user || !isAdmin || !nextRole) {
      recordFailedAttempt('⛔ Access Denied: This account is NOT an authorized Admin or active Co-Admin.');
      return;
    }

    resetFailedAttempts();
    setIsAuthenticated(true);
    setSessionAdminRole(nextRole);
    setSessionCoAdmin(nextCoAdmin);
    savePersistedAdminSession(nextRole, nextCoAdmin || null, 'admin');
    if (nextRole === 'owner') {
      void markCurrentDeviceAsOwnerExcluded();
    }
    setAuthError(null);
    onAuthSuccess?.(nextRole, nextCoAdmin);
  };

  const handleChangeMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassChangeError(null);
    setPassChangeSuccess(null);

    if (newPassInput.length < 6) {
      setPassChangeError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassInput !== confirmPassInput) {
      setPassChangeError('New passwords do not match. Please re-enter.');
      return;
    }

    // Verify current master hash if one was previously configured
    let storedHash: string | null = null;
    try {
      storedHash = localStorage.getItem('asiaflix_master_hash');
    } catch {}
    if (storedHash) {
      const currentHash = await sha256Hex(currentPassInput.trim());
      if (currentHash !== storedHash) {
        setPassChangeError('Current master password is incorrect. Verification failed.');
        return;
      }
    }

    // Hash and store the new master password
    const newHash = await sha256Hex(newPassInput.trim());
    try {
      localStorage.setItem('asiaflix_master_hash', newHash);
    } catch {}
    setPassChangeSuccess('Master Password successfully updated and encrypted with SHA-256! 🛡️');
    setCurrentPassInput('');
    setNewPassInput('');
    setConfirmPassInput('');
    setTimeout(() => setPassChangeSuccess(null), 4000);
  };

  // --- HOMEPAGE BACKGROUND POSTER / BANNER ACTIONS ---
  const handleDirectUploadBannerVault = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingBannerVault(true);
    setVaultUploadStatus(null);
    const res = await uploadDirectImageToVault(file);
    setIsUploadingBannerVault(false);
    if (res.ok && res.url) {
      setBannerBackdropUrl(res.url);
      setVaultUploadStatus('✅ Banner uploaded permanently to Supabase Vault!');
    } else {
      setVaultUploadStatus(`⚠️ ${res.error || 'Upload failed'}`);
    }
  };

  const handleDirectUploadPosterVault = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingPosterVault(true);
    setVaultUploadStatus(null);
    const res = await uploadDirectImageToVault(file);
    setIsUploadingPosterVault(false);
    if (res.ok && res.url) {
      setPoster(res.url);
      setVaultUploadStatus('✅ Poster uploaded permanently to Supabase Vault!');
    } else {
      setVaultUploadStatus(`⚠️ ${res.error || 'Upload failed'}`);
    }
  };

  const handleBackupAllSheetPostersToVault = async () => {
    const urlSet = new Set<string>();
    localDramas.forEach((d) => {
      [d.poster, d.backdrop, d.heroBanner, d.heroBanner2, d.thumbnailUrl].forEach((u) => {
        if (u && /^https?:\/\//i.test(u.trim())) urlSet.add(u.trim());
      });
    });
    localBanners.forEach((b) => {
      [b.backdropUrl, b.backdropUrl2, b.posterUrl].forEach((u) => {
        if (u && /^https?:\/\//i.test(u.trim())) urlSet.add(u.trim());
      });
    });
    const urls = Array.from(urlSet);
    if (urls.length === 0) {
      setVaultBackupProgress({
        running: false,
        completed: 0,
        total: 0,
        mirroredCount: 0,
        message: 'No external posters or banners found to mirror.',
      });
      return;
    }

    setVaultBackupProgress({
      running: true,
      completed: 0,
      total: urls.length,
      mirroredCount: 0,
    });

    const summary = await mirrorExternalUrlsBatch(urls, (completed, total, mirroredCount) => {
      setVaultBackupProgress({
        running: true,
        completed,
        total,
        mirroredCount,
      });
    });

    setVaultBackupProgress({
      running: false,
      completed: summary.total,
      total: summary.total,
      mirroredCount: summary.mirroredCount,
      message: `🛡️ Backup Complete: Mirrored ${summary.mirroredCount} / ${summary.total} images permanently to Supabase Vault!`,
    });
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim() || !bannerBackdropUrl.trim()) {
      setSuccessMessage('Please provide at least a Title and Backdrop image URL.');
      return;
    }

    const rawUrl = bannerBackdropUrl.trim();
    const resolvedUrl = isPermanentVaultUrl(rawUrl) ? rawUrl : await mirrorExternalImageNow(rawUrl);

    if (bannerFormMode === 'create') {
      const newSlide: HeroBannerSlide = {
        id: `banner-${Date.now()}`,
        title: bannerTitle.trim(),
        backdropUrl: resolvedUrl,
        posterUrl: resolvedUrl,
        audio: bannerAudio,
        category: bannerCategory,
        releaseYear: parseInt(bannerYear) || 2026,
        rating: parseFloat(bannerRating) || 9.8,
        scheduleInfo: bannerScheduleInfo.trim() || '1080p FHD · Zero Ads',
        synopsis: bannerSynopsis.trim() || 'AsiaFlix Prime VIP Exclusive Stream.',
        telegramUrl: bannerTelegramUrl.trim() || 'https://t.me/+grgdiwbNL6owZWE1',
        badge: bannerSetAsFront ? '👑 TOP 1' : bannerBadge,
        isActive: true,
      };

      let updated: HeroBannerSlide[];
      if (bannerSetAsFront) {
        updated = [newSlide, ...localBanners];
      } else {
        updated = [...localBanners, newSlide];
      }
      setLocalBanners(updated);
      onUpdateHeroBanners(updated);
      setSuccessMessage(`Homepage background poster "${bannerTitle}" add ho gaya aur sabse aage (#1) live hai! 🖼️`);
    } else if (bannerFormMode === 'edit' && editingBannerId) {
      const updated = localBanners.map((b) => {
        if (b.id !== editingBannerId) return b;
        return {
          ...b,
          title: bannerTitle.trim(),
          backdropUrl: resolvedUrl,
          audio: bannerAudio,
          category: bannerCategory,
          releaseYear: parseInt(bannerYear) || 2026,
          rating: parseFloat(bannerRating) || 9.8,
          scheduleInfo: bannerScheduleInfo.trim(),
          synopsis: bannerSynopsis.trim(),
          telegramUrl: bannerTelegramUrl.trim() || 'https://t.me/+grgdiwbNL6owZWE1',
          badge: bannerBadge,
        };
      });
      setLocalBanners(updated);
      onUpdateHeroBanners(updated);
      setSuccessMessage(`Homepage background poster "${bannerTitle}" update ho gaya! 🖼️`);
      setBannerFormMode('create');
      setEditingBannerId(null);
    }

    setBannerTitle('');
    setBannerBackdropUrl('');
    setBannerSynopsis('');
    setBannerTelegramUrl('');
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  const handleEditBannerClick = (banner: HeroBannerSlide) => {
    setBannerFormMode('edit');
    setEditingBannerId(banner.id);
    setBannerTitle(banner.title);
    setBannerBackdropUrl(banner.backdropUrl);
    setBannerAudio(banner.audio || 'Hindi Dubbed');
    setBannerCategory(banner.category || 'K-Drama');
    setBannerYear(String(banner.releaseYear || '2026'));
    setBannerRating(String(banner.rating || '9.8'));
    setBannerScheduleInfo(banner.scheduleInfo || '1080p FHD · Zero Ads');
    setBannerSynopsis(banner.synopsis || '');
    setBannerTelegramUrl(banner.telegramUrl || '');
    setBannerBadge(banner.badge || '👑 TOP 1');
    setSuccessMessage(`Editing "${banner.title}". Neeche form me details edit karein.`);
    setTimeout(() => setSuccessMessage(null), 2500);
  };

  const handleCancelBannerEdit = () => {
    setBannerFormMode('create');
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerBackdropUrl('');
    setBannerSynopsis('');
    setBannerTelegramUrl('');
  };

  const moveBannerToFront = (id: string) => {
    setLocalBanners((prev) => {
      const target = prev.find((b) => b.id === id);
      if (!target) return prev;
      const updatedTarget = { ...target, badge: '👑 TOP 1' };
      const rest = prev.filter((b) => b.id !== id);
      const updated = [updatedTarget, ...rest];
      onUpdateHeroBanners(updated);
      return updated;
    });
    setSuccessMessage('Background poster ko homepage par sabse aage (#1 position) par set kar diya gaya hai! 👑');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const moveBannerOrder = (id: string, direction: 'up' | 'down') => {
    setLocalBanners((prev) => {
      const index = prev.findIndex((b) => b.id === id);
      if (index < 0) return prev;
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;

      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[targetIndex];
      updated[targetIndex] = temp;
      onUpdateHeroBanners(updated);
      return updated;
    });
  };

  const handleDeleteBanner = (id: string) => {
    if (!window.confirm('Is background poster banner ko homepage carousel se delete karna chahte hain?')) return;
    setLocalBanners((prev) => {
      const updated = prev.filter((b) => b.id !== id);
      onUpdateHeroBanners(updated);
      return updated;
    });
    setSuccessMessage('Banner deleted from homepage carousel.');
    setTimeout(() => setSuccessMessage(null), 2500);
  };

  const handleToggleBannerActive = (id: string) => {
    setLocalBanners((prev) => {
      const updated = prev.map((b) => b.id === id ? { ...b, isActive: b.isActive === false ? true : false } : b);
      onUpdateHeroBanners(updated);
      return updated;
    });
  };

  const handlePopulateFromDrama = (dramaId: string) => {
    const drama = localDramas.find((d) => d.id === dramaId);
    if (!drama) return;
    setBannerTitle(drama.title);
    setBannerBackdropUrl(drama.backdrop || drama.poster);
    setBannerAudio(drama.defaultAudio);
    setBannerCategory(drama.category);
    setBannerYear(String(drama.releaseYear));
    setBannerRating(String(drama.rating));
    setBannerScheduleInfo(drama.scheduleInfo);
    setBannerSynopsis(drama.synopsis);
    setBannerTelegramUrl(drama.telegramUrl);
  };

  const handleSyncClick = async () => {
    setIsSyncing(true);
    setSyncSuccess(false);

    const supabaseDramas = await fetchDramasFromSupabase();
    if (supabaseDramas && supabaseDramas.length > 0) {
      supabaseDramas.forEach((d) => onAddDrama(d));
      setSuccessMessage(`Loaded ${supabaseDramas.length} titles from cloud database! ⚡`);
    } else {
      await onForceSync();
      setSuccessMessage('Synced catalog with master database! ⚡');
    }

    setIsSyncing(false);
    setSyncSuccess(true);
    setTimeout(() => {
      setSyncSuccess(false);
      setSuccessMessage(null);
    }, 3000);
  };

  // --- TOP TRENDING & SPOTLIGHT CURATION ACTIONS ---
  const moveToFront = (id: string) => {
    setLocalDramas((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const rest = prev.filter((d) => d.id !== id);
      const updated = [target, ...rest];
      onUpdateDramasCuration(updated);
      return updated;
    });
    const dramaTitle = localDramas.find((d) => d.id === id)?.title || 'Title';
    setSuccessMessage(`"${dramaTitle}" ko sabse aage (#1 position) kar diya gaya hai! 🚀`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const toggleSpotlight = (id: string) => {
    setLocalDramas((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const willBeSpotlight = !target.isSpotlight;
      const updatedTarget = { ...target, isSpotlight: willBeSpotlight };
      const rest = prev.filter((d) => d.id !== id);
      // Sabse Aage: if toggling ON, automatically place at index 0 (sabse pehle position par)
      const updated = willBeSpotlight ? [updatedTarget, ...rest] : [...rest, updatedTarget];
      onUpdateDramasCuration(updated);
      return updated;
    });
    setSuccessMessage('Spotlight updated! Naya item sabse aage set ho gaya. ⭐');
    setTimeout(() => setSuccessMessage(null), 2500);
  };

  const toggleTrending = (id: string) => {
    setLocalDramas((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const willBeTrending = !target.isTrending;
      const updatedTarget = { ...target, isTrending: willBeTrending };
      const rest = prev.filter((d) => d.id !== id);
      // Sabse Aage: if toggling ON, place at index 0
      const updated = willBeTrending ? [updatedTarget, ...rest] : [...rest, updatedTarget];
      onUpdateDramasCuration(updated);
      return updated;
    });
    setSuccessMessage('Trending updated! Naya item sabse aage set ho gaya. 🔥');
    setTimeout(() => setSuccessMessage(null), 2500);
  };

  const moveDramaOrder = (id: string, direction: 'up' | 'down') => {
    setLocalDramas((prev) => {
      const index = prev.findIndex((d) => d.id === id);
      if (index < 0) return prev;
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;

      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[targetIndex];
      updated[targetIndex] = temp;
      onUpdateDramasCuration(updated);
      return updated;
    });
  };

  const setSpotlightTag = (id: string, tag: string) => {
    setLocalDramas((prev) =>
      prev.map((d) => (d.id === id ? { ...d, spotlightTag: tag } : d))
    );
  };

  const handleSaveTrendingCuration = () => {
    onUpdateDramasCuration(localDramas);
    setSuccessMessage('Top Trending & Spotlight curation saved and applied to live portal! 🔥');
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // --- WEEKEND LINEUP ACTIONS ---
  const toggleWeekendDrama = (id: string) => {
    setLocalDramas((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const willBeWeekend = !target.isWeekendLineup;
      const updatedTarget = {
        ...target,
        isWeekendLineup: willBeWeekend,
        weekendSlot: target.weekendSlot || 'Saturday Drop - 7:00 PM',
      };
      const rest = prev.filter((d) => d.id !== id);
      // Sabse Aage: if toggling ON, place at index 0 (sabse pehle position par)
      const updated = willBeWeekend ? [updatedTarget, ...rest] : [...rest, updatedTarget];
      onUpdateDramasCuration(updated);
      return updated;
    });
    setSuccessMessage('Weekend Mega Lineup updated! Title sabse aage add ho gaya. 🌸');
    setTimeout(() => setSuccessMessage(null), 2500);
  };

  const updateDramaWeekendSlot = (id: string, slot: string) => {
    setLocalDramas((prev) =>
      prev.map((d) => (d.id === id ? { ...d, weekendSlot: slot } : d))
    );
  };

  const handleSaveWeekendLineup = () => {
    onUpdateDramasCuration(localDramas);
    onUpdateWeekendSettings(localWeekend);
    if (localWeekend.noticeText) {
      onUpdateMarquee(localWeekend.noticeText);
    }
    setSuccessMessage('Weekend Mega Lineup updated and published live! 🌸');
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // Filtered Dramas for Curation Tab
  const displayCurationDramas = useMemo(() => {
    return localDramas.filter((d) => {
      const matchSearch =
        curationSearch.trim() === '' ||
        d.title.toLowerCase().includes(curationSearch.toLowerCase()) ||
        d.category.toLowerCase().includes(curationSearch.toLowerCase());

      if (!matchSearch) return false;

      if (curationFilter === 'spotlight') return Boolean(d.isSpotlight);
      if (curationFilter === 'trending') return Boolean(d.isTrending);
      if (curationFilter === 'weekend') return Boolean(d.isWeekendLineup);
      return true;
    });
  }, [localDramas, curationSearch, curationFilter]);

  const currentSpotlightCount = localDramas.filter((d) => d.isSpotlight).length;
  const currentTrendingCount = localDramas.filter((d) => d.isTrending).length;
  const currentWeekendCount = localDramas.filter((d) => d.isWeekendLineup).length;

  const handleCreateDrama = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSavingSupabase(true);

    const rawPosterInput = poster.trim();
    const resolvedPosterUrl = rawPosterInput
      ? isPermanentVaultUrl(rawPosterInput)
        ? rawPosterInput
        : await mirrorExternalImageNow(rawPosterInput)
      : 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700';

    const nowTs = Date.now();
    const newDrama: DramaItem = {
      id: `custom-${nowTs}`,
      title: title.trim(),
      category,
      releaseYear: parseInt(year) || 2026,
      streamAddedAt: nowTs,
      status: 'Now Streaming (Ongoing)',
      rating: 9.3,
      poster: resolvedPosterUrl,
      backdrop: resolvedPosterUrl,
      synopsis: synopsis.trim() || 'Uploaded directly to AsiaFlix Prime VIP Private Channel.',
      cast: ['AsiaFlix Exclusive'],
      tags: [category, audio],
      scheduleInfo: `${episodesCount} Episodes`,
      availableAudios: [audio],
      defaultAudio: audio,
      qualityBadge: '1080p FHD',
      isSpotlight: makeSpotlight,
      isTrending: true,
      isWeekendLineup: makeWeekend,
      weekendSlot: makeWeekend ? 'Saturday Drop - 7:00 PM' : undefined,
      telegramUrl: telegramUrl.trim() || 'https://t.me/+grgdiwbNL6owZWE1',
      episodes: [
        {
          id: `ep-full-${Date.now()}`,
          episodeNumber: 'Full Pack',
          title: `${title} 1080p FHD Pack`,
          audio,
          telegramUrl: telegramUrl.trim() || 'https://t.me/+grgdiwbNL6owZWE1',
          duration: `${episodesCount} Episodes`,
          quality: '1080p FHD',
          isMerged: true,
        },
      ],
    };

    const sbResult = await insertDramaIntoSupabase({
      title: title.trim(),
      category,
      releaseYear: parseInt(year) || 2026,
      description: synopsis.trim() || 'AsiaFlix Prime VIP upload',
      posterUrl: resolvedPosterUrl,
      status: 'Ongoing',
      audio,
      telegramUrl: telegramUrl.trim() || 'https://t.me/+grgdiwbNL6owZWE1',
      episodesCount,
    });

    onAddDrama(newDrama);
    const updatedScoped = [newDrama, ...localDramas.filter((d) => d.id !== newDrama.id)];
    commitScopedDramasUpdate(updatedScoped);
    setIsSavingSupabase(false);

    // Auto-Save to Google Sheet via Google Apps Script Webhook
    let storedWebhookUrl = '';
    try {
      storedWebhookUrl = localStorage.getItem('asiaflix_google_apps_script_url') || '';
    } catch {}
    const webhookUrl = (appsScriptUrlDraft || storedWebhookUrl).trim();
    let sheetAppended = false;
    if (webhookUrl && webhookUrl.startsWith('http')) {
      const payload = {
        title: title.trim(),
        category,
        audio,
        poster: resolvedPosterUrl,
        telegramUrl: telegramUrl.trim(),
        status: 'Now Streaming (Ongoing)',
        schedule: `${episodesCount} Episodes`,
        badge: audio,
      };

      try {
        // Dual delivery: text/plain POST + GET query beacon (guaranteed delivery)
        fetch(webhookUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        }).catch((err) => console.warn('Google Sheet webhook post failed:', err));

        const query = new URLSearchParams(payload as any).toString();
        const beaconUrl = `${webhookUrl}${webhookUrl.includes('?') ? '&' : '?'}${query}`;
        fetch(beaconUrl, { method: 'GET', mode: 'no-cors' }).catch(() => {});

        sheetAppended = true;
      } catch (err) {
        console.warn('Google Sheet dispatch error:', err);
      }
    }

    let tgPosted = false;
    let tgErrMsg = '';
    const streamDest = getResolvedStreamReleaseDestination(botDraft);
    const tgDestToken = streamDest.token;
    const tgDestChat = streamDest.chatId;
    if (autoPostNewDramaTelegram && tgDestChat) {
      const slug = createDramaSlug({ title: title.trim(), id: newDrama.id });
      const watchUrl = `https://asiaflixprime.pages.dev/watch/${slug}`;
      const isFilm = newDrama.isMovie || newDrama.category === 'Asian Movies';
      const tgRes = await sendBrandedTelegramEpisodePost(tgDestToken, tgDestChat, {
        title: newDrama.title,
        audioLabel: audio,
        totalEpisodesCount: parseInt(String(episodesCount), 10) || (isFilm ? 1 : 16),
        isMovie: isFilm,
        totalEpisodesText: isFilm ? 'Full Movie' : `${episodesCount} Episodes`,
        genres: (newDrama.tags && newDrama.tags.length > 0 ? newDrama.tags.slice(0, 2).join(', ') : newDrama.subCategory || category) || 'Asian Drama',
        hashtags: newDrama.tags,
        ageRating: 'UA 13+',
        statusText: 'Now Streaming',
        storyline: newDrama.synopsis,
        rating: newDrama.rating,
        releaseYear: newDrama.releaseYear,
        imageUrl: newDrama.thumbnailUrl || (newDrama as { groupPostImage?: string }).groupPostImage || newDrama.groupPostUrl || newDrama.heroBanner2 || newDrama.heroBanner || newDrama.poster,
        fallbackImageUrls: [
          newDrama.thumbnailUrl,
          newDrama.backdrop,
          newDrama.heroBanner,
          newDrama.heroBanner2,
          newDrama.poster,
        ].filter((u): u is string => Boolean(u)),
        watchUrl,
      });
      if (tgRes.success) tgPosted = true;
      else tgErrMsg = tgRes.error || '';
    }

    if (tgPosted) {
      setSuccessMessage(`Title "${title}" live hai + Branded 16:9 Telegram Channel Post deliver ho gaya! 🚀📣`);
    } else if (sheetAppended) {
      setSuccessMessage(`Title "${title}" add ho gaya, live portal par #1 set ho gaya aur Google Sheet me bhi auto-save dispatch ho gaya! ⚡📊`);
    } else if (sbResult.success) {
      setSuccessMessage(`Title "${title}" add ho gaya aur sabse aage (#1 position) par live hai! 🚀`);
    } else {
      setSuccessMessage(
        tgErrMsg
          ? `Title "${title}" live hai! (Telegram Auto-Post skipped: ${tgErrMsg})`
          : `Title "${title}" add ho gaya aur sabse aage (#1 position) par live hai! 🌸`
      );
    }

    setTitle('');
    setPoster('');
    setTelegramUrl('');
    setSynopsis('');
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handlePushQuickEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDrama = localDramas.find((d) => d.id === quickEpDramaId) || localDramas[0];
    if (!targetDrama) return;
    const epNum = Math.max(1, parseInt(quickEpNumber, 10) || 1);
    const rawStreamInput = quickEpStreamUrl.trim();
    const voeQuickCheck = rawStreamInput ? parseVoeEmbedUrl(rawStreamInput) : null;
    if (voeQuickCheck && !voeQuickCheck.valid) {
      setSuccessMessage(`❌ ${voeQuickCheck.errorMessage || 'Invalid Prime Server embed link.'}`);
      setTimeout(() => setSuccessMessage(null), 4000);
      return;
    }
    const cleanStream = rawStreamInput ? normalizeUniversalAssetUrl(rawStreamInput) : '';
    const rawPxInput = quickEpPixelDrainUrl.trim();
    const cleanPx =
      quickEpAudio === 'Hindi Dubbed' && /^https?:\/\//i.test(rawPxInput) ? rawPxInput : '';
    const cleanAudio = quickEpCustomAudioUrl.trim();
    const cleanTg = quickEpTelegramUrl.trim() || targetDrama.telegramUrl || 'https://t.me/+grgdiwbNL6owZWE1';
    if (!cleanStream && !cleanPx && !cleanAudio && !quickEpTelegramUrl.trim()) {
      setSuccessMessage('❌ Kam se kam Stream Link, PixelDrain URL, Audio Track URL, ya Telegram Link enter karein.');
      setTimeout(() => setSuccessMessage(null), 3000);
      return;
    }

    setIsPushingQuickEp(true);
    const updatedEpisodes = [...(targetDrama.episodes || [])];
    const existingIdx = updatedEpisodes.findIndex((ep) => {
      const n = typeof ep.episodeNumber === 'number' ? ep.episodeNumber : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
      return n === epNum && ep.audio === quickEpAudio;
    });

    const epPatch: any = {
      id: existingIdx >= 0 ? updatedEpisodes[existingIdx].id : `ep-${targetDrama.id}-${quickEpAudio.replace(/[^a-z0-9]/gi, '')}-${epNum}`,
      episodeNumber: epNum,
      title: `${targetDrama.title} — Episode ${epNum} (${quickEpAudio})`,
      audio: quickEpAudio,
      telegramUrl: cleanTg,
      duration: targetDrama.details || '1080p FHD',
      quality: '1080p FHD',
      isMerged: false,
      format: 'single',
    };
    if (cleanStream) {
      if (quickEpAudio === 'Hindi Dubbed') epPatch.streamLink = cleanStream;
      else if (quickEpAudio === 'Hindi Fan Dubbed' || quickEpAudio === 'Fan Dubbed') epPatch.hindiFanDubStreamLink = cleanStream;
      else epPatch.engSubStreamLink = cleanStream;
      epPatch.addedAt = Date.now();
    } else if (cleanAudio) {
      const isRealVideoUrl = (u?: string) =>
        Boolean(
          u &&
            /^(?:https?|afp_vault):\/\//i.test(u.trim()) &&
            !/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(\?|#|$)/i.test(u.trim())
        );
      let borrowedVideoUrl = '';
      for (const ep of targetDrama.episodes || []) {
        const n =
          typeof ep.episodeNumber === 'number'
            ? ep.episodeNumber
            : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
        if (n !== epNum) continue;
        const candidates = [ep.streamLink, ep.engSubStreamLink, ep.hindiFanDubStreamLink];
        const found = candidates.find((u) => isRealVideoUrl(u));
        if (found) {
          borrowedVideoUrl = found.trim();
          break;
        }
      }
      if (!borrowedVideoUrl && (targetDrama.isMovie || targetDrama.category === 'Asian Movies' || epNum === 1)) {
        const movieCandidates = [
          targetDrama.movieStreamLink,
          targetDrama.movieEngSubStreamLink,
          targetDrama.movieFanDubStreamLink,
        ];
        const foundMovie = movieCandidates.find((u) => isRealVideoUrl(u));
        if (foundMovie) borrowedVideoUrl = foundMovie.trim();
      }
      if (borrowedVideoUrl) {
        if (quickEpAudio === 'Hindi Dubbed') epPatch.streamLink = borrowedVideoUrl;
        else if (quickEpAudio === 'Hindi Fan Dubbed' || quickEpAudio === 'Fan Dubbed') {
          epPatch.hindiFanDubStreamLink = borrowedVideoUrl;
        } else {
          epPatch.engSubStreamLink = borrowedVideoUrl;
        }
        epPatch.addedAt = Date.now();
      }
    }
    if (cleanPx) {
      epPatch.pixelDrainUrl = cleanPx;
      epPatch.addedAt = epPatch.addedAt || Date.now();
    }
    if (cleanAudio) {
      if (quickEpAudio === 'Hindi Dubbed') epPatch.hindiCustomAudioLink = cleanAudio;
      else if (quickEpAudio === 'Hindi Fan Dubbed' || quickEpAudio === 'Fan Dubbed') epPatch.fanDubCustomAudioLink = cleanAudio;
      else epPatch.origCustomAudioLink = cleanAudio;
    }

    if (existingIdx >= 0) {
      updatedEpisodes[existingIdx] = { ...updatedEpisodes[existingIdx], ...epPatch };
    } else {
      updatedEpisodes.push(epPatch);
    }

    const updatedDrama: DramaItem = {
      ...targetDrama,
      streamAddedAt: cleanStream ? targetDrama.streamAddedAt || Date.now() : targetDrama.streamAddedAt,
      episodes: updatedEpisodes,
      availableAudios: targetDrama.availableAudios.includes(quickEpAudio)
        ? targetDrama.availableAudios
        : [...targetDrama.availableAudios, quickEpAudio],
      statusText: `Now Streaming Ep ${epNum}`,
    };

    const nextScoped = [updatedDrama, ...localDramas.filter((d) => d.id !== updatedDrama.id)];
    commitScopedDramasUpdate(nextScoped);

    let tgFeedback = '';
    const quickStreamDest = getResolvedStreamReleaseDestination(botDraft);
    const quickTgToken = quickStreamDest.token;
    const quickTgChat = quickStreamDest.chatId;
    if (quickEpAutoPostTelegram && quickTgChat) {
      const slug = createDramaSlug(updatedDrama);
      const watchUrl = `https://asiaflixprime.pages.dev/watch/${slug}/ep-${epNum}`;
      const isFilm = updatedDrama.isMovie || updatedDrama.category === 'Asian Movies';
      const totalEpsNum = updatedDrama.totalEpisodes || updatedDrama.episodes.length;
      const tgRes = await sendBrandedTelegramEpisodePost(quickTgToken, quickTgChat, {
        title: updatedDrama.title,
        episodeNumber: epNum,
        totalEpisodesCount: totalEpsNum,
        isMovie: isFilm,
        isFinalEpisode: !isFilm && totalEpsNum > 0 && epNum >= totalEpsNum,
        audioLabel: quickEpAudio,
        totalEpisodesText: updatedDrama.details || `${updatedDrama.episodes.length} Episodes`,
        genres: (updatedDrama.tags && updatedDrama.tags.length > 0 ? updatedDrama.tags.slice(0, 2).join(', ') : updatedDrama.subCategory || updatedDrama.category) || 'Asian Drama',
        hashtags: updatedDrama.tags,
        ageRating: updatedDrama.ageRating || 'UA 13+',
        statusText: isFilm ? 'Full Movie Now Streaming' : `Now Streaming Ep ${epNum}`,
        storyline: updatedDrama.synopsis,
        rating: updatedDrama.rating,
        releaseYear: updatedDrama.releaseYear,
        imageUrl: updatedDrama.thumbnailUrl || updatedDrama.episodeThumbnails?.[epNum] || (updatedDrama as { groupPostImage?: string }).groupPostImage || updatedDrama.groupPostUrl || updatedDrama.heroBanner2 || updatedDrama.heroBanner || updatedDrama.poster,
        fallbackImageUrls: [
          updatedDrama.thumbnailUrl,
          updatedDrama.episodeThumbnails?.[epNum],
          updatedDrama.backdrop,
          updatedDrama.heroBanner,
          updatedDrama.heroBanner2,
          updatedDrama.poster,
        ].filter((u): u is string => Boolean(u)),
        watchUrl,
      });
      tgFeedback = tgRes.success ? ` + Branded 16:9 Telegram Post Sent (${quickTgChat})! 📣` : ` (Telegram: ${tgRes.error})`;
    }

    if (quickEpSendInAppNotif) {
      const bellTitle = `🔥 New Episode ${epNum} Added — ${updatedDrama.title} (${quickEpAudio})`;
      const bellMessage = `Episode ${epNum} (${quickEpAudio}) is now streaming in HD on AsiaFlix Prime. Tap to watch now!`;
      const bellNotif: ReleaseNotification = {
        id: `quick-ep-${updatedDrama.id}-${epNum}-${Date.now()}`,
        title: bellTitle,
        message: bellMessage,
        dramaId: updatedDrama.id,
        audioType: quickEpAudio,
        type: 'new_episode',
        timestamp: 'Just now',
        createdAtMs: Date.now(),
        isRead: false,
        posterUrl: updatedDrama.poster,
      };
      void insertNotificationIntoSupabase(bellTitle, bellMessage);
      onAddNotification(bellNotif);
      tgFeedback += ' + Bell Alert 🔔';
    }

    setIsPushingQuickEp(false);
    setQuickEpStreamUrl('');
    setQuickEpCustomAudioUrl('');
    setQuickEpTelegramUrl('');
    setSuccessMessage(`✅ Ep ${epNum} (${updatedDrama.title}) live portal par update ho gaya${tgFeedback}`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleSendTestRowToSheet = async () => {
    let storedScriptUrl = '';
    try {
      storedScriptUrl = localStorage.getItem('asiaflix_google_apps_script_url') || '';
    } catch {}
    const url = (appsScriptUrlDraft || storedScriptUrl).trim();
    if (!url || !url.startsWith('http')) {
      setAppsScriptFeedback('❌ Pehle upar apna Google Apps Script Web App URL daalein aur Save karein.');
      return;
    }

    setAppsScriptFeedback('⏳ Google Sheet me Test Row bhej rahe hain...');
    const testPayload = {
      title: 'AsiaFlix VIP Test Row (2026)',
      category: 'K-Drama',
      audio: 'Hindi Dubbed',
      poster: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=700',
      telegramUrl: 'https://t.me/c/3730319875/9999',
      status: 'Now Streaming (Ongoing)',
      schedule: '16 Episodes',
      badge: 'Test Badge',
    };

    try {
      // POST text/plain
      fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(testPayload),
      }).catch((e) => console.warn(e));

      // GET beacon
      const query = new URLSearchParams(testPayload as any).toString();
      const beaconUrl = `${url}${url.includes('?') ? '&' : '?'}${query}`;
      fetch(beaconUrl, { method: 'GET', mode: 'no-cors' }).catch((e) => console.warn(e));

      setAppsScriptFeedback('✅ Test Row dispatch ho gayi hai! Apni Google Sheet khol kar aakhri row check karein. Agar row dikh rahi hai toh connection 100% SUCCESS hai! 🚀');
    } catch (e: any) {
      setAppsScriptFeedback(`❌ Error: ${e.message}`);
    }
  };

  const handleSaveBotSettings = () => {
    if (onUpdateTelegramBotSettings) {
      onUpdateTelegramBotSettings(botDraft);
    }
    setBotTestFeedback({ type: 'success', message: 'Telegram Bot settings saved successfully!' });
    setTimeout(() => setBotTestFeedback(null), 3000);
  };

  const handleTestBotPing = async () => {
    const supportDest = getResolvedChatSupportDestination(botDraft);
    const streamDest = getResolvedStreamReleaseDestination(botDraft);
    const tokenToUse = supportDest.token || streamDest.token;
    const chatToUse = supportDest.chatId || streamDest.chatId;
    if (!chatToUse) {
      setBotTestFeedback({ type: 'error', message: 'Please enter a valid Destination Chat ID first.' });
      return;
    }
    setIsTestingBot(true);
    setBotTestFeedback(null);
    const text = `🌸 <b>${CHAT_SUPPORT_BOT_NAME} Support &amp; Multi-Target Stream Bot Connected!</b>\n\n📣 <b>Stream Release IDs:</b> <code>${OFFICIAL_RELEASE_CHAT_IDS.join(', ')}</code>\n💬 <b>Chat &amp; Support ID:</b> <code>${supportDest.chatId}</code>\n\nAudience release cards &amp; private user support tickets are strictly isolated and active! 🔥`;
    const res = await sendTelegramBroadcast(tokenToUse, chatToUse, text);
    setIsTestingBot(false);
    if (res.success) {
      setBotTestFeedback({
        type: 'success',
        message: `✅ Test ping delivered to ${CHAT_SUPPORT_BOT_NAME} (${chatToUse}, Msg ID #${res.messageId})!`,
      });
    } else {
      setBotTestFeedback({ type: 'error', message: `❌ Failed: ${res.error}` });
    }
  };

  const handleSaveAndSyncSheet = async () => {
    setIsSyncingSheet(true);
    setSheetSyncFeedback(null);
    if (onUpdateGoogleSheetUrl) {
      const res = await onUpdateGoogleSheetUrl('/api/catalog-sheet');
      setIsSyncingSheet(false);
      if (res.success) {
        setSheetSyncFeedback({ type: 'success', message: `✅ Primary Google Sheet Synced! Loaded ${res.count || 0} titles.` });
      } else {
        setSheetSyncFeedback({ type: 'error', message: `❌ Sync error: ${res.error || 'Check that sheet is Published to Web as CSV.'}` });
      }
    } else {
      setIsSyncingSheet(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;

    setIsBroadcasting(true);
    const newNotif: ReleaseNotification = {
      id: `notif-${Date.now()}`,
      title: notifTitle.trim(),
      message: notifMessage.trim(),
      timestamp: 'Just now',
      isRead: false,
      type: 'announcement',
    };

    // 1. Supabase notification
    await insertNotificationIntoSupabase(notifTitle.trim(), notifMessage.trim());

    // 2. In-app notification
    onAddNotification(newNotif);

    // 3. Native Browser Push Notification
    if (broadcastToWebPush) {
      sendNativePushNotification(`🌸 ${notifTitle.trim()}`, {
        body: notifMessage.trim(),
      });
    }

    // 4. Telegram Bot Broadcast
    let tgMsg = '';
    const streamDest = getResolvedStreamReleaseDestination(botDraft);
    const broadcastToken = streamDest.token;
    const broadcastChat = streamDest.chatId;
    if (broadcastToTelegram && broadcastChat) {
      const formattedTgText = `🌸 <b>${notifTitle.trim()}</b> 🌸\n\n${notifMessage.trim()}\n\n🎬 <i>Stream 1080p FHD Audio on AsiaFlix Prime VIP Network</i>`;
      const tgRes = await sendTelegramBroadcast(
        broadcastToken,
        broadcastChat,
        formattedTgText,
        notifButtonText.trim() || undefined,
        notifButtonUrl.trim() || undefined
      );
      if (tgRes.success) {
        tgMsg = ` + Telegram Broadcast sent to ${broadcastChat}! 🚀`;
      } else {
        tgMsg = ` (Telegram error: ${tgRes.error})`;
      }
    }

    setIsBroadcasting(false);
    setSuccessMessage(`Notification broadcasted successfully! 🔔${tgMsg}`);
    setNotifTitle('');
    setNotifMessage('');
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleSaveMarquee = () => {
    onUpdateMarquee(marqueeDraft);
    setSuccessMessage('Top Marquee announcement text updated!');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  if (!isOpen) return null;

  return (
    <div
      data-afp-no-click-ad="true"
      className="fixed inset-0 z-[10020] flex items-center justify-center p-2 sm:p-5 bg-black/80 max-md:bg-[#07080f] backdrop-blur-md animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[#0b0d17]/90 max-md:bg-[#07080f] backdrop-blur-2xl border border-white/15 shadow-2xl relative flex flex-col overflow-x-hidden rounded-2xl p-3 sm:p-6 max-h-[94vh]"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-white rounded-lg transition-colors z-20"
        >
          <X className="w-5 h-5" />
        </button>

        {/* AUTH SCREEN (PIN OR PASSWORD) */}
        {!isAuthenticated ? (
          <div className="py-6 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#e50914]/15 border border-[#e50914]/30 flex items-center justify-center mx-auto mb-3 text-xl text-[#ff2b54]">
              <Lock className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-white px-8 sm:px-0">Admin Control Studio</h3>
            <p className="text-xs text-zinc-400 mt-0.5 mb-5 px-4 sm:px-0">
              Curate Top Trending, Weekend Mega Lineup, Catalog & Notices
            </p>

            {/* Auth Method Selector */}
            <div className="flex bg-white/[0.04] p-1 rounded-xl mb-4 border border-white/5 max-w-xs mx-auto text-xs font-bold">
              <button
                type="button"
                onClick={() => { setAuthMethod('pin'); setAuthError(null); }}
                className={`flex-1 py-1.5 rounded-lg transition-all ${
                  authMethod === 'pin' ? 'bg-[#e50914] text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                🔢 PIN Login
              </button>
              <button
                type="button"
                onClick={() => { setAuthMethod('password'); setAuthError(null); }}
                className={`flex-1 py-1.5 rounded-lg transition-all ${
                  authMethod === 'password' ? 'bg-[#e50914] text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                🔒 Password
              </button>
            </div>

            {cooldownRemaining > 0 && (
              <div className="p-3 rounded-xl bg-red-600/25 border border-red-500/50 text-red-200 text-xs font-bold mb-4 flex items-center gap-2.5 text-left animate-pulse">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                <div>
                  <div className="font-black text-red-100 flex items-center gap-1.5">
                    <span>🚨 Security Lockdown Active</span>
                  </div>
                  <div className="text-[11px] text-red-300 mt-0.5">
                    5 failed attempts detected. Retrying is locked for <strong>{cooldownRemaining}s</strong>.
                  </div>
                </div>
              </div>
            )}

            {authError && cooldownRemaining <= 0 && (
              <div className="p-2.5 rounded-xl bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold mb-4 text-left">
                {authError}
              </div>
            )}

            {authMethod === 'pin' ? (
              <form onSubmit={handlePinAuth} className="max-w-xs mx-auto space-y-3">
                <div>
                  <div className="flex justify-between items-center text-xs font-bold text-zinc-400 mb-1.5 text-left">
                    <span>Master Security Password / PIN:</span>
                  </div>
                  <div className="relative">
                    <input
                      type={showPinInput ? 'text' : 'password'}
                      required
                      disabled={cooldownRemaining > 0}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full py-3 pl-4 pr-10 rounded-xl bg-white/[0.04] border border-white/10 text-white tracking-[4px] text-base font-black focus:border-[#e50914] outline-none disabled:opacity-40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPinInput(!showPinInput)}
                      className="absolute right-3 top-3.5 text-zinc-400 hover:text-white"
                      tabIndex={-1}
                    >
                      {showPinInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={cooldownRemaining > 0}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-40 disabled:hover:scale-100"
                >
                  {cooldownRemaining > 0 ? `Locked (${cooldownRemaining}s)` : 'Unlock Admin Studio'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSupabaseAuth} className="max-w-xs mx-auto space-y-3 text-left">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    Authorized Admin Email:
                  </label>
                  <input
                    type="email"
                    required
                    disabled={cooldownRemaining > 0}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Enter Admin email"
                    className="w-full py-2.5 px-3 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914] disabled:opacity-40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    Password:
                  </label>
                  <input
                    type="password"
                    required
                    disabled={cooldownRemaining > 0}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full py-2.5 px-3 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914] disabled:opacity-40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={cooldownRemaining > 0}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-40 disabled:hover:scale-100"
                >
                  {cooldownRemaining > 0 ? `Locked (${cooldownRemaining}s)` : 'Sign In to Studio'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* AUTHENTICATED CONSOLE */
          <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 pr-0.5 sm:pr-1">
            {/* Status Bar */}
            <div className="p-3 pr-12 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-bold border bg-emerald-500/10 border-emerald-500/30">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <span className="text-emerald-300 font-black">Admin Access Unlocked</span>
                  <span className="text-[10px] text-zinc-400 ml-2 hidden sm:inline">
                    Live Portal Curate Mode
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                {isOwnerRole && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !adminRealModeOn;
                      setAdminRealModeOn(next);
                      setAdminRealModeEnabled(next);
                      setSuccessMessage(
                        next
                          ? '🟢 Real Data Mode ON (Admin Only — real stats & comments shown)'
                          : '👁️ Public Audience Mode ON (standard viewer display)'
                      );
                      window.setTimeout(() => setSuccessMessage(null), 2600);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-black cursor-pointer whitespace-nowrap transition-all ${
                      adminRealModeOn
                        ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                        : 'bg-white/[0.08] border-white/15 text-zinc-200 hover:bg-white/[0.14]'
                    }`}
                  >
                    {adminRealModeOn ? '🟢 Real Data (Admin Only)' : '👁️ View: Public (Audience)'}
                  </button>
                )}
                {isOwnerRole && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !ny2027PreviewOn;
                      setNy2027PreviewOn(next);
                      setNewYear2027OwnerPreviewEnabled(next);
                      setSuccessMessage(
                        next
                          ? '🎆 Preview 2027 Celebration Mode ON (Owner session only — regular users see countdown until 12:00 AM IST)'
                          : '✨ Preview 2027 Celebration Mode OFF (back to live IST schedule)'
                      );
                      window.setTimeout(() => setSuccessMessage(null), 3200);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-black cursor-pointer whitespace-nowrap transition-all ${
                      ny2027PreviewOn
                        ? 'bg-gradient-to-r from-amber-500/30 to-purple-500/35 border-amber-300/70 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.3)]'
                        : 'bg-purple-500/15 border-purple-400/40 text-purple-200 hover:bg-purple-500/25'
                    }`}
                  >
                    {ny2027PreviewOn ? '🎆 2027 Preview: ON' : '✨ Preview 2027 Celebration Mode'}
                  </button>
                )}
                {onOpenPhonePreview && (
                  <button
                    type="button"
                    onClick={onOpenPhonePreview}
                    className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e50914]/20 hover:bg-[#e50914] border border-red-400/40 text-red-100 hover:text-white text-[11px] font-black transition cursor-pointer shadow-sm"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Live Phone Preview</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setIsAuthenticated(false);
                    clearPersistedAdminSession();
                    onAuthLogout?.();
                  }}
                  className="text-zinc-400 hover:text-white underline text-[11px] shrink-0"
                >
                  Lock Panel
                </button>
              </div>
            </div>

            {successMessage && (
              <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
                <Check className="w-4 h-4" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Line-by-Line Vertical Admin Menu List vs Active Sub-Panel Header */}
            {activeTab === 'menu' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 pr-10 pb-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                    {isOwnerRole ? 'Admin Studio Control Menu (8 Modules)' : `${sessionCoAdmin?.roleLabel || 'Co-Admin'} Permitted Modules`}
                  </span>
                  <span className="text-[10px] font-bold text-amber-300">
                    {isOwnerRole ? 'Owner Full Access' : `@${sessionCoAdmin?.username || 'coadmin'} • Scoped Access`}
                  </span>
                </div>
                {(
                  [
                    {
                      id: 'install_controller' as const,
                      icon: '📲',
                      title: 'App Install Controller (ON / OFF)',
                      desc: appInstallEnabled
                        ? 'LIVE ON — Native PWA & APK Install buttons are visible across app & web'
                        : 'OFF — All Install App buttons, banners & download CTAs are hidden',
                      badge: appInstallEnabled ? 'ON' : 'OFF',
                      badgeColor: appInstallEnabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-[#e50914]/20 text-red-300 border-red-400/40',
                    },
                    {
                      id: 'app_lock' as const,
                      icon: '🔒',
                      title: 'App Master PIN Lock (Blur & Lock Screen)',
                      desc: appLockState.config.enabled
                        ? 'ACTIVE — Whole app blurred until 4–6 digit Master PIN is entered'
                        : 'UNLOCKED — Protect entire AsiaFlix Prime with a Master PIN shield',
                      badge: appLockState.config.enabled ? 'LOCKED' : 'OFF',
                      badgeColor: appLockState.config.enabled
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                        : 'bg-white/10 text-zinc-300 border-white/15',
                    },
                    {
                      id: 'edits' as const,
                      key: 'edits',
                      icon: '🎬',
                      title: 'AsiaFlix Edits (CapCut / Canva Pro Video Editor)',
                      desc: 'Timeline trim, speed curve, LUT color grade, AI delogo masks & watermark placement',
                      badge: 'PRO STUDIO',
                      badgeColor: 'bg-[#ff1e56]/20 text-pink-200 border-[#ff1e56]/40',
                      mode: 'editor' as const,
                    },
                    {
                      id: 'edits' as const,
                      key: 'trailer_maker',
                      icon: '🎞️',
                      title: 'Full-Series Auto Trailer Maker',
                      desc: 'Drop 1 or full season episodes — 100% local 3-act cinema trailer with SFX & title slams',
                      badge: 'AUTO TRAILER',
                      badgeColor: 'bg-[#e50914]/25 text-red-200 border-[#e50914]/50',
                      mode: 'trailer' as const,
                    },
                    {
                      id: 'banners' as const,
                      icon: '📚',
                      title: 'Series & Episode Catalog Manager',
                      desc: `${localBanners.length} Hero Banners • ${currentSpotlightCount} Spotlight • ${currentWeekendCount} Weekend • Add Title`,
                      badge: `${localDramas.length} Titles`,
                      badgeColor: 'bg-white/10 text-zinc-200 border-white/15',
                    },
                    {
                      id: 'sheets' as const,
                      icon: '📊',
                      title: 'Google Sheet Live Sync & Stream Broadcaster',
                      desc: 'Live CSV sync, Bulk URL Migrator & Supabase Cloud Catalog Backup',
                      badge: 'SYNC',
                      badgeColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
                    },
                    {
                      id: 'broadcast' as const,
                      icon: '📢',
                      title: 'Telegram Group Message Controller',
                      desc: 'Auto-broadcast toggle, Series poster cards, Compose, Edit, Pin & Delete live posts',
                      badge: 'LIVE',
                      badgeColor: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
                    },
                    {
                      id: 'subtitles' as const,
                      icon: '🎙️',
                      title: 'AsiaFlix Prime Dubber & Subtitle Vault',
                      desc: 'Real spoken Hindi caption-to-audio dubber, .SRT/.VTT loader & Telegram Bot uploader',
                      badge: 'DUBBER PRO',
                      badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
                    },
                    ...(isOwnerRole
                      ? [
                          {
                            id: 'voice_studio' as const,
                            icon: '🎛️',
                            title: 'Voice Studio',
                            desc: 'Multi-Part Dub Auto-Sync, Missing Dialogue Auto-Fill, Crackle Repair & Original Song Preserver',
                            badge: 'CREATOR PRO',
                            badgeColor: 'bg-gradient-to-r from-[#ff1e56]/25 to-amber-500/20 text-rose-200 border-[#ff1e56]/55',
                          },
                        ]
                      : []),
                    {
                      id: 'users' as const,
                      icon: '👥',
                      title: 'Registered Users & Analytics',
                      desc: 'Inspect member profiles, DOB birthdays, Ads Manager & Admin Security PIN',
                      badge: 'MEMBERS',
                      badgeColor: 'bg-white/10 text-zinc-200 border-white/15',
                    },
                    ...(coPerms.canManageAds && !isOwnerRole
                      ? [
                          {
                            id: 'ads' as const,
                            icon: '💰',
                            title: 'Ads Manager',
                            desc: 'Manage ad slots and monetization settings',
                            badge: 'ADS',
                            badgeColor: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
                          },
                        ]
                      : []),
                  ] as const
                ).filter((row) => canAccessTab(row.id) || (row.id === 'banners' && !isOwnerRole && (coPerms.canManageBanners || coPerms.canManageCatalog))).map((row) => (
                  <button
                    key={'key' in row ? row.key : row.id}
                    type="button"
                    onClick={() => {
                      if ('mode' in row && row.mode) {
                        setEditsInitialMode(row.mode);
                      }
                      setActiveTab(row.id);
                    }}
                    className="w-full p-3.5 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl hover:bg-white/[0.11] border border-white/10 hover:border-[#ff1e56]/50 transition-all flex items-center justify-between gap-3 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-10 h-10 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center text-lg shrink-0">
                        {row.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-black text-white truncate group-hover:text-[#ff1e56] transition-colors">
                          {row.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">{row.desc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${row.badgeColor}`}>
                        {row.badge}
                      </span>
                      <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab('menu')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#e50914] border border-white/15 text-xs font-black text-white cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>← Back to Admin Menu</span>
                </button>

                {/* Contextual Sub-Module Switchers */}
                {(['banners', 'trending', 'weekend', 'new_drama'] as const).includes(
                  activeTab as 'banners' | 'trending' | 'weekend' | 'new_drama'
                ) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'banners', label: `Banners (${localBanners.length})` },
                        { id: 'trending', label: `Spotlight (${currentSpotlightCount})` },
                        { id: 'weekend', label: `Weekend (${currentWeekendCount})` },
                        { id: 'new_drama', label: '+ Add Title' },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveTab(sub.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                          activeTab === sub.id
                            ? 'bg-[#e50914] text-white border-[#ff1e56]'
                            : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}

                {(['sheets', 'migrator', 'broadcast', 'supabase'] as const).includes(
                  activeTab as 'sheets' | 'migrator' | 'broadcast' | 'supabase'
                ) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'sheets', label: 'Google Sheets' },
                        { id: 'migrator', label: 'Bulk Migrator' },
                        { id: 'broadcast', label: 'Telegram & Alerts' },
                        { id: 'supabase', label: 'Database Sync' },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveTab(sub.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                          activeTab === sub.id
                            ? 'bg-[#e50914] text-white border-[#ff1e56]'
                            : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}

                {(['users', 'ads', 'security'] as const).includes(
                  activeTab as 'users' | 'ads' | 'security'
                ) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'users', label: '👥 Members' },
                        { id: 'ads', label: '💰 Ads Manager' },
                        { id: 'security', label: '🔐 Admin Password' },
                      ] as const
                    ).filter((sub) => canAccessTab(sub.id)).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveTab(sub.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                          activeTab === sub.id
                            ? 'bg-[#e50914] text-white border-[#ff1e56]'
                            : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: APP INSTALL CONTROLLER */}
            {activeTab === 'install_controller' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl border border-white/12 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-[#ff1e56]" />
                        <span>App Install Controller (Global Live Toggle)</span>
                      </h4>
                      <p className="text-xs text-zinc-400 mt-1">
                        Turn OFF to hide every "Install App" button, APK prompt, and install modal across the website &amp; players immediately.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !appInstallEnabled;
                        setAppInstallEnabled(next);
                        setSuccessMessage(
                          next
                            ? '📲 App Install Controller turned ON across AsiaFlix Prime.'
                            : '🚫 App Install Controller turned OFF — all Install CTAs hidden.'
                        );
                        window.setTimeout(() => setSuccessMessage(null), 2600);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-black border cursor-pointer shrink-0 transition-all ${
                        appInstallEnabled
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-[#e50914]/20 border-[#ff1e56]/50 text-red-200'
                      }`}
                    >
                      {appInstallEnabled ? '✅ INSTALL ON' : '⛔ INSTALL OFF'}
                    </button>
                  </div>

                  {onUpdateCustomApkUrl && (
                    <div className="pt-3 border-t border-white/10 space-y-2">
                      <label className="block text-[11px] font-bold text-zinc-300">
                        Custom Android APK Download URL (Optional)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={apkUrlDraft}
                          onChange={(e) => setApkUrlDraft(e.target.value)}
                          placeholder="https://.../AsiaFlixPrime.apk"
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white/[0.05] border border-white/12 text-sm sm:text-xs text-white outline-none focus:border-[#ff1e56]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCustomApkUrl(apkUrlDraft.trim());
                            setSuccessMessage('✅ Custom APK link saved.');
                            window.setTimeout(() => setSuccessMessage(null), 2200);
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-xs font-black text-white cursor-pointer"
                        >
                          Save URL
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Editable Public Social-Proof Badge (Hidden Internal Real Analytics remain Owner-Only) */}
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block text-[11px] font-bold text-zinc-300">
                        Public Install Social-Proof Badge (Shown on /install &amp; Install Prompt)
                      </label>
                      <span className="text-[10px] font-semibold text-zinc-500">
                        Real device analytics stay Owner-only
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={adDraft.installSocialProofBadge ?? DEFAULT_AD_CONFIG.installSocialProofBadge ?? '1.2M+ Installs • 4.9★'}
                        onChange={(e) =>
                          setAdDraft((prev) => ({
                            ...prev,
                            installSocialProofBadge: e.target.value,
                          }))
                        }
                        placeholder="1.2M+ Installs • 4.9★"
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white/[0.05] border border-white/12 text-sm sm:text-xs text-white outline-none focus:border-[#ff1e56]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const badgeText =
                            (adDraft.installSocialProofBadge || '').trim().slice(0, 80) ||
                            '1.2M+ Installs • 4.9★';
                          const nextCfg: AdConfig = {
                            ...adDraft,
                            installSocialProofBadge: badgeText,
                          };
                          setAdDraft(nextCfg);
                          setIsSavingAds(true);
                          const res = await saveAdConfigToSupabase(nextCfg);
                          setIsSavingAds(false);
                          if (res.success) {
                            await onUpdateAdConfig?.(nextCfg);
                            setSuccessMessage('✅ Public Install Social-Proof Badge saved & synced!');
                          } else {
                            setSuccessMessage(`⚠️ Saved locally (${res.error || 'cloud sync warning'})`);
                          }
                          window.setTimeout(() => setSuccessMessage(null), 2600);
                        }}
                        disabled={isSavingAds}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-black text-white cursor-pointer shrink-0"
                      >
                        {isSavingAds ? 'Saving...' : 'Save Badge'}
                      </button>
                    </div>
                  </div>

                  {/* Platform Web-App Access Controls (Owner toggles: iOS & Desktop) */}
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-white">Platform App Access Toggles</p>
                        <p className="text-[11px] text-zinc-400">
                          Protected Native Apps (Android .APK, Windows .EXE, macOS .DMG) are always allowed. PWA shortcuts are retired on Android, Windows, and macOS.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5">
                      <button
                        type="button"
                        disabled={isSavingAds}
                        onClick={async () => {
                          const currentVal =
                            adDraft.allowIosSafariFallback !== undefined
                              ? adDraft.allowIosSafariFallback
                              : adDraft.allowIosWebApp !== false;
                          const nextVal = !currentVal;
                          const nextCfg: AdConfig = {
                            ...adDraft,
                            allowIosSafariFallback: nextVal,
                            allowIosWebApp: nextVal,
                            allowDesktopApp: false,
                          };
                          setAdDraft(nextCfg);
                          setIsSavingAds(true);
                          await saveAdConfigToSupabase(nextCfg);
                          await onUpdateAdConfig?.(nextCfg);
                          setIsSavingAds(false);
                          setSuccessMessage(
                            nextVal
                              ? '✅ iOS Safari Fallback enabled'
                              : '🔒 iOS Safari Fallback disabled (showing unsigned .IPA sideload screen)'
                          );
                          window.setTimeout(() => setSuccessMessage(null), 2600);
                        }}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                          (adDraft.allowIosSafariFallback !== undefined
                            ? adDraft.allowIosSafariFallback
                            : adDraft.allowIosWebApp !== false)
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
                            : 'bg-white/[0.04] border-white/12 text-zinc-300'
                        }`}
                      >
                        <div>
                          <span className="text-xs font-black block">Allow iOS Safari Fallback</span>
                          <span className="text-[10.5px] text-zinc-400 block">
                            When ON, iPhone/iPad visitors can watch in Safari. When OFF, they see iOS Coming Soon + unsigned .IPA download.
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                            (adDraft.allowIosSafariFallback !== undefined
                              ? adDraft.allowIosSafariFallback
                              : adDraft.allowIosWebApp !== false)
                              ? 'bg-emerald-500 text-black'
                              : 'bg-zinc-700 text-zinc-200'
                          }`}
                        >
                          {(adDraft.allowIosSafariFallback !== undefined
                            ? adDraft.allowIosSafariFallback
                            : adDraft.allowIosWebApp !== false)
                            ? 'ON'
                            : 'OFF'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* External Host Official App Store Links (TeraBox & FileNext App-Only Step 3) */}
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5">
                    <p className="text-xs font-black text-white">TeraBox &amp; FileNext Official Store Links</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { key: 'teraBoxStoreUrl' as const, label: 'TeraBox Android (Play Store)' },
                        { key: 'teraBoxIosStoreUrl' as const, label: 'TeraBox iOS (App Store)' },
                        { key: 'teraBoxPcStoreUrl' as const, label: 'TeraBox PC / Desktop' },
                        { key: 'fileNextStoreUrl' as const, label: 'FileNext Android (Play Store)' },
                        { key: 'fileNextMacStoreUrl' as const, label: 'FileNext PC / Mac' },
                      ].map((field) => (
                        <div key={field.key} className="space-y-1">
                          <label className="text-[10.5px] font-bold text-zinc-400">{field.label}</label>
                          <input
                            type="url"
                            value={adDraft[field.key] ?? DEFAULT_AD_CONFIG[field.key] ?? ''}
                            onChange={(e) =>
                              setAdDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder="https://..."
                            className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/12 text-xs text-white outline-none focus:border-[#e50914]"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={isSavingAds}
                      onClick={async () => {
                        setIsSavingAds(true);
                        const res = await saveAdConfigToSupabase(adDraft);
                        if (res.success) await onUpdateAdConfig?.(adDraft);
                        setIsSavingAds(false);
                        setSuccessMessage(
                          res.success
                            ? '✅ TeraBox & FileNext store links synced!'
                            : `⚠️ ${res.error || 'Saved locally'}`
                        );
                        window.setTimeout(() => setSuccessMessage(null), 2600);
                      }}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#be123c] hover:brightness-110 disabled:opacity-50 text-xs font-black text-white cursor-pointer"
                    >
                      {isSavingAds ? 'Saving...' : 'Save Store Links'}
                    </button>
                  </div>
                </div>

                {/* App Install Analytics Card */}
                <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl border border-white/12 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2 flex-wrap">
                        <span>📲 App Install Analytics</span>
                        {installAnalytics && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              installAnalytics.source === 'supabase'
                                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                                : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                            }`}
                          >
                            {installAnalytics.source === 'supabase'
                              ? '🟢 Live Cloud Sync'
                              : '⚠️ Local Cache — Run SQL in Supabase'}
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Deduplicated per-device installs across Android, iOS &amp; Desktop
                      </p>
                      {installAnalytics?.cloudError && (
                        <p className="text-[11px] text-amber-300 mt-1 font-semibold">
                          Cloud Sync Notice: {installAnalytics.cloudError}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadInstallAnalytics()}
                      disabled={isLoadingInstallAnalytics}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isLoadingInstallAnalytics ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Today
                      </p>
                      <p className="text-lg font-black text-emerald-300 mt-0.5 tabular-nums">
                        {installAnalytics?.todayCount ?? 0}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        This Week
                      </p>
                      <p className="text-lg font-black text-sky-300 mt-0.5 tabular-nums">
                        {installAnalytics?.weekCount ?? 0}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        This Month
                      </p>
                      <p className="text-lg font-black text-amber-300 mt-0.5 tabular-nums">
                        {installAnalytics?.monthCount ?? 0}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        All-Time Installs
                      </p>
                      <p className="text-lg font-black text-white mt-0.5 tabular-nums">
                        {installAnalytics?.allTimeCount ?? 0}
                      </p>
                    </div>
                  </div>

                  {/* Chart Tabs */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'daily', label: 'Daily (7D)' },
                          { id: 'weekly', label: 'Weekly (4W)' },
                          { id: 'monthly', label: 'Monthly (6M)' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setInstallChartTab(tab.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            installChartTab === tab.id
                              ? 'bg-white text-[#0B0D14] border-white'
                              : 'bg-[#0B0D14] hover:bg-white/10 text-zinc-300 border-white/10'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Platform Breakdown */}
                    <div className="flex items-center gap-3 text-[11px] font-semibold text-zinc-300">
                      <span>🤖 Android: {installAnalytics?.platformSplit.Android ?? 0}</span>
                      <span>🍎 iOS: {installAnalytics?.platformSplit.iOS ?? 0}</span>
                      <span>💻 Desktop: {installAnalytics?.platformSplit.Desktop ?? 0}</span>
                    </div>
                  </div>

                  {/* Interactive Install Chart */}
                  {(() => {
                    const activeSeries =
                      installChartTab === 'daily'
                        ? installAnalytics?.dailySeries || []
                        : installChartTab === 'weekly'
                          ? installAnalytics?.weeklySeries || []
                          : installAnalytics?.monthlySeries || [];
                    const maxVal = Math.max(1, ...activeSeries.map((pt) => pt.count));

                    return (
                      <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3">
                        {activeSeries.length === 0 ? (
                          <div className="h-28 flex items-center justify-center text-xs text-zinc-500">
                            No install events recorded yet.
                          </div>
                        ) : (
                          <div className="h-32 flex items-end gap-2">
                            {activeSeries.map((pt, idx) => {
                              const pct =
                                pt.count > 0
                                  ? Math.max(10, Math.round((pt.count / maxVal) * 100))
                                  : 4;
                              return (
                                <div
                                  key={`${installChartTab}-${pt.label}-${idx}`}
                                  className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0"
                                >
                                  <span className="text-[10px] font-bold text-zinc-300 tabular-nums">
                                    {pt.count}
                                  </span>
                                  <div className="w-full flex-1 flex items-end justify-center">
                                    <div
                                      style={{ height: `${pct}%` }}
                                      className={`w-full max-w-[32px] rounded-t-lg transition-all ${
                                        pt.count > 0
                                          ? 'bg-gradient-to-t from-[#e50914] to-[#ff1e56]'
                                          : 'bg-white/10'
                                      }`}
                                    />
                                  </div>
                                  <span className="text-[10px] text-zinc-400 truncate max-w-full">
                                    {pt.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Recent Installs List (Owner Excluded, Real Device Models & User Identity) */}
                  <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-[11px] font-black uppercase tracking-wider text-zinc-300">
                        Real Device Installs (Owner Excluded • Latest {installAnalytics?.recentInstalls?.length ?? 0})
                      </h5>
                      <input
                        type="text"
                        value={installSearchQuery}
                        onChange={(e) => setInstallSearchQuery(e.target.value)}
                        placeholder="Search device, user, email..."
                        className="px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/12 text-[11px] text-white outline-none focus:border-emerald-400"
                      />
                    </div>
                    {(() => {
                      const q = installSearchQuery.trim().toLowerCase();
                      const filteredInstalls = (installAnalytics?.recentInstalls || []).filter((item) => {
                        if (!q) return true;
                        return (
                          (item.deviceName || '').toLowerCase().includes(q) ||
                          (item.userName || '').toLowerCase().includes(q) ||
                          (item.username || '').toLowerCase().includes(q) ||
                          (item.email || '').toLowerCase().includes(q) ||
                          (item.platform || '').toLowerCase().includes(q) ||
                          (item.shortHash || '').toLowerCase().includes(q)
                        );
                      });
                      if (filteredInstalls.length === 0) {
                        return (
                          <p className="text-xs text-zinc-500 py-2 text-center">
                            No matching real install events recorded yet.
                          </p>
                        );
                      }
                      return (
                        <div className="max-h-64 overflow-y-auto divide-y divide-white/5 pr-1">
                          {filteredInstalls.map((item) => {
                            const parsedDt = new Date(item.installedAt);
                            const dateStr = Number.isNaN(parsedDt.getTime())
                              ? item.installedAt
                              : parsedDt.toLocaleString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                });
                            const lastActiveStr = item.lastActiveAt
                              ? new Date(item.lastActiveAt).toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                })
                              : '';
                            const platformIcon =
                              item.platform === 'Android'
                                ? '🤖'
                                : item.platform === 'iOS'
                                  ? '🍎'
                                  : '💻';
                            return (
                              <div
                                key={item.deviceInstallId}
                                className="py-2.5 flex items-center justify-between gap-2 flex-wrap text-[11px]"
                              >
                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                  <span className="mt-0.5">{platformIcon}</span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold text-white truncate">
                                        {item.deviceName || item.platform}
                                      </span>
                                      {item.sourceTag && (
                                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-black uppercase text-zinc-300 shrink-0">
                                          {item.sourceTag}
                                        </span>
                                      )}
                                      {item.visitCount && item.visitCount > 1 && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-[9px] font-bold text-sky-300">
                                          {item.visitCount} visits
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[10px] text-zinc-400 truncate">
                                      {item.userName || item.username || 'Guest Viewer'}
                                      {item.email ? ` • ${item.email}` : ''}
                                      {lastActiveStr ? ` • Active ${lastActiveStr}` : ''}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 ml-auto">
                                  <span className="text-zinc-400 whitespace-nowrap">{dateStr}</span>
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-emerald-300 whitespace-nowrap">
                                    #{item.shortHash}
                                  </span>
                                  {isOwnerRole && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await excludeDeviceIdFromAnalytics(item.deviceInstallId);
                                        if (ok) {
                                          setSuccessMessage('🚫 Device excluded from real analytics.');
                                          window.setTimeout(() => setSuccessMessage(null), 2400);
                                          void loadInstallAnalytics();
                                        }
                                      }}
                                      className="px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-[9.5px] font-bold text-rose-200 cursor-pointer whitespace-nowrap"
                                    >
                                      🚫 Exclude
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: APP MASTER PIN LOCK SHIELD */}
            {activeTab === 'app_lock' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl border border-white/12 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#ff7a00]" />
                        <span>App Master PIN Lock Shield (SHA-256)</span>
                      </h4>
                      <p className="text-xs text-zinc-400 mt-1">
                        When enabled, blurs the entire AsiaFlix Prime stage behind a full-screen Master PIN Lock until the viewer enters the 4–6 digit PIN.
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-black border shrink-0 ${
                        appLockState.config.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                          : 'bg-white/10 text-zinc-300 border-white/15'
                      }`}
                    >
                      {appLockState.config.enabled ? '🔒 SHIELD ON' : '🔓 SHIELD OFF'}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                        Set Master PIN (4–6 Digits)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={masterLockPinInput}
                        onChange={(e) => setMasterLockPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="e.g. 2468"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/15 focus:border-[#ff1e56] text-sm font-mono font-black text-white outline-none tracking-widest"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                        Confirm Master PIN
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={masterLockConfirmInput}
                        onChange={(e) => setMasterLockConfirmInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Re-enter PIN"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/15 focus:border-[#ff1e56] text-sm font-mono font-black text-white outline-none tracking-widest"
                      />
                    </div>
                  </div>

                  {masterLockFeedback && (
                    <p className="text-xs font-bold text-amber-300">{masterLockFeedback}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setMasterLockFeedback(null);
                        if (!/^\d{4,6}$/.test(masterLockPinInput)) {
                          setMasterLockFeedback('PIN must be 4 to 6 numeric digits.');
                          return;
                        }
                        if (masterLockPinInput !== masterLockConfirmInput) {
                          setMasterLockFeedback('Confirmation PIN does not match.');
                          return;
                        }
                        await saveAppLockConfig({ enabled: true, pin: masterLockPinInput });
                        setMasterLockPinInput('');
                        setMasterLockConfirmInput('');
                        setSuccessMessage('🔒 App Master PIN Lock saved & activated (salted SHA-256).');
                        window.setTimeout(() => setSuccessMessage(null), 2800);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-xs font-black text-white cursor-pointer shadow"
                    >
                      🔒 Save PIN &amp; Enable Lock Shield
                    </button>

                    {appLockState.config.enabled && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAppLockUnlockedInSession(false);
                            onClose();
                          }}
                          className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-black text-amber-200 cursor-pointer"
                        >
                          🔐 Lock Screen Immediately
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await saveAppLockConfig({ enabled: false });
                            setMasterLockFeedback('🔓 App Master PIN Lock disabled.');
                          }}
                          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer"
                        >
                          Disable Lock
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: REAL ANALYTICS, INSTALLED USERS DIRECTORY & SECURITY VIOLATIONS */}
            {activeTab === 'users' && (() => {
              const todayStr = new Date().toDateString();
              const summaryByDev = new Map(installedSummaryList.map((s) => [s.deviceInstallId, s]));
              const summaryByEmail = new Map(
                installedSummaryList.filter((s) => s.email).map((s) => [s.email.toLowerCase(), s])
              );
              const lookupSummary = (u: AppUserDirectoryRow) =>
                summaryByDev.get(u.device_install_id) ||
                summaryByDev.get(u.user_id) ||
                (u.email ? summaryByEmail.get(u.email.toLowerCase()) : undefined);

              const mergedUsersForDir: AppUserDirectoryRow[] = (() => {
                const seen = new Set<string>();
                const list: AppUserDirectoryRow[] = [];
                for (const u of appUsersList) {
                  const k = (u.device_install_id || u.user_id || '').trim();
                  if (k) seen.add(k);
                  list.push(u);
                }
                for (const s of installedSummaryList) {
                  if (seen.has(s.deviceInstallId) || seen.has(s.userId)) continue;
                  seen.add(s.deviceInstallId);
                  list.push({
                    user_id: s.userId,
                    device_install_id: s.deviceInstallId,
                    email: s.email,
                    username: s.username,
                    first_name: s.name,
                    last_name: '',
                    name: s.name,
                    dob: '',
                    avatar: '',
                    platform: s.platform,
                    is_installed: true,
                    total_watch_minutes: s.totalWatchMinutes,
                    last_active_at: s.lastActiveAt,
                  });
                }
                return list;
              })();

              const installedUsersCount = installedSummaryList.length || appUsersList.filter((u) => u.is_installed).length;
              const activeTodayCount = installedSummaryList.filter(
                (u) => u.lastActiveAt && new Date(u.lastActiveAt).toDateString() === todayStr
              ).length;
              const flaggedUsersCount = installedSummaryList.filter((u) => u.riskStatus === 'flagged' || u.violationCount > 0).length;
              const cleanUsersCount = Math.max(0, installedSummaryList.length - flaggedUsersCount);

              const filteredDirectoryUsers = mergedUsersForDir.filter((u) => {
                const meta = lookupSummary(u);
                if (usersFilterChip === 'installed' && !u.is_installed && !meta) return false;
                if (usersFilterChip === 'today') {
                  const dt = meta?.lastActiveAt || u.last_active_at;
                  if (!dt || new Date(dt).toDateString() !== todayStr) return false;
                }
                if (usersFilterChip === 'flagged' && (!meta || (meta.riskStatus !== 'flagged' && meta.violationCount === 0))) return false;
                if (usersFilterChip === 'blocked' && !meta?.isSuspended) return false;

                const q = usersSearchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (u.name || '').toLowerCase().includes(q) ||
                  (u.username || '').toLowerCase().includes(q) ||
                  (u.email || '').toLowerCase().includes(q) ||
                  (meta?.deviceName || '').toLowerCase().includes(q) ||
                  (u.device_install_id || '').toLowerCase().includes(q) ||
                  (u.user_id || '').toLowerCase().includes(q)
                );
              });

              const filteredViolations = violationsFeed.filter((v) => {
                if (violationTypeFilter === 'all') return true;
                return v.activity_type === violationTypeFilter;
              });

              const filteredActivityLogs = selectedUserActivityLogs.filter((log) => {
                if (activityFilter === 'all') return true;
                if (activityFilter === 'violations') return log.activity_type.startsWith('violation_');
                if (activityFilter === 'watched') return log.activity_type === 'watch_start';
                if (activityFilter === 'downloads') return log.activity_type === 'download_click';
                if (activityFilter === 'searches') return log.activity_type === 'search';
                if (activityFilter === 'comments') return log.activity_type === 'comment_post';
                if (activityFilter === 'opens') {
                  return (
                    log.activity_type === 'app_open' ||
                    log.activity_type === 'app_install' ||
                    log.activity_type === 'sign_in'
                  );
                }
                return true;
              });

              const exportFullCsvReport = () => {
                const headers = ['User', 'Username', 'Email', 'Device Model', 'Platform', 'Source', 'Visits', 'Watch Min', 'Violations', 'Status', 'Last Active'];
                const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
                const rows = installedSummaryList.map((s) =>
                  [
                    s.name,
                    s.username,
                    s.email,
                    s.deviceName,
                    s.platform,
                    s.source,
                    s.visitCount,
                    s.totalWatchMinutes,
                    s.violationCount,
                    s.isSuspended ? 'BLOCKED' : s.riskStatus.toUpperCase(),
                    s.lastActiveAt,
                  ]
                    .map(esc)
                    .join(',')
                );
                const csv = [headers.map(esc).join(','), ...rows].join('\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `asiaflix_real_users_report_${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              };

              const selectedMeta = selectedDirectoryUser ? lookupSummary(selectedDirectoryUser) : undefined;
              const globalStats = realAnalyticsSummary?.global;

              return (
                <div className="space-y-4">
                  {/* Top Live Real Analytics Strip (Owner Excluded) */}
                  <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#111422] border border-emerald-400/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-white flex items-center gap-2">
                          <span>🟢 Real Live Analytics (Owner Excluded)</span>
                        </h4>
                        <p className="text-[11px] text-zinc-400">
                          Zero-SQL cloud tracking • Real devices, visits, views, downloads &amp; security alerts
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={exportFullCsvReport}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-black text-emerald-200 cursor-pointer"
                        >
                          📥 Export CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => void refreshAppUsersDirectory()}
                          disabled={isLoadingAppUsers}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAppUsers ? 'animate-spin' : ''}`} />
                          <span>Refresh Live</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">App Visits (Today)</p>
                        <p className="text-base font-black text-sky-300 tabular-nums">{globalStats?.todayVisits ?? 0}</p>
                        <p className="text-[9.5px] text-zinc-500 tabular-nums">All: {globalStats?.totalVisits ?? 0}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">Unique Devices</p>
                        <p className="text-base font-black text-white tabular-nums">{globalStats?.uniqueVisitorDeviceIds?.length ?? 0}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">📲 Installed</p>
                        <p className="text-base font-black text-emerald-300 tabular-nums">{installedUsersCount}</p>
                        <p className="text-[9.5px] text-zinc-500 tabular-nums">Active Today: {activeTodayCount}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">✅ Clean Users</p>
                        <p className="text-base font-black text-emerald-200 tabular-nums">{cleanUsersCount}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">🚨 Flagged</p>
                        <p className="text-base font-black text-rose-400 tabular-nums">{flaggedUsersCount}</p>
                        <p className="text-[9.5px] text-zinc-500 tabular-nums">Alerts: {violationsFeed.length}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#0B0D14] border border-white/10">
                        <p className="text-[9.5px] font-bold text-zinc-400 uppercase">Views / Likes / DL</p>
                        <p className="text-xs font-black text-amber-300 tabular-nums mt-1">
                          {globalStats?.totalEpisodeViews ?? 0} / {globalStats?.totalLikes ?? 0} / {globalStats?.totalDownloads ?? 0}
                        </p>
                      </div>
                    </div>

                    {realAnalyticsSummary && realAnalyticsSummary.topItems.length > 0 && (
                      <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                          Top Watched &amp; Downloaded Titles (Real Data)
                        </p>
                        <div className="max-h-32 overflow-y-auto divide-y divide-white/5 text-[11px]">
                          {realAnalyticsSummary.topItems.slice(0, 8).map((it) => (
                            <div key={it.itemId} className="py-1.5 flex items-center justify-between gap-2">
                              <span className="font-bold text-zinc-100 truncate">{it.title || it.itemId}</span>
                              <span className="text-[10.5px] text-zinc-400 tabular-nums shrink-0">
                                👁 {it.views} · 👍 {it.likes} · 📥 {it.downloads} · 💬 {it.comments}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Sub-Tab Switcher */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUsersSubTab('directory');
                        setSelectedDirectoryUser(null);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                        usersSubTab === 'directory'
                          ? 'bg-[#e50914] text-white border-red-400/60'
                          : 'bg-white/[0.06] text-zinc-300 border-white/12 hover:bg-white/[0.1]'
                      }`}
                    >
                      👥 Installed Users &amp; Activity Directory ({mergedUsersForDir.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUsersSubTab('violations')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                        usersSubTab === 'violations'
                          ? 'bg-rose-600 text-white border-rose-300/60'
                          : 'bg-white/[0.06] text-zinc-300 border-white/12 hover:bg-white/[0.1]'
                      }`}
                    >
                      🚨 Security &amp; Policy Violations ({violationsFeed.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUsersSubTab('tg_gate');
                        void refreshTelegramGateData();
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                        usersSubTab === 'tg_gate'
                          ? 'bg-sky-600 text-white border-sky-300/60'
                          : 'bg-white/[0.06] text-zinc-300 border-white/12 hover:bg-white/[0.1]'
                      }`}
                    >
                      ✈️ Telegram Gate ({tgVerifiedMembers.length})
                    </button>
                    {isOwnerRole && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsersSubTab('demo_accounts');
                          void fetchAdminDemoAccounts();
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                          usersSubTab === 'demo_accounts'
                            ? 'bg-amber-500 text-black border-amber-300/80'
                            : 'bg-white/[0.06] text-zinc-300 border-white/12 hover:bg-white/[0.1]'
                        }`}
                      >
                        🔑 Demo Accounts (Max 12h) ({demoAccounts.length})
                      </button>
                    )}
                  </div>

                  {appUsersError && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 font-semibold">
                      Cloud notice: {appUsersError} (Zero-SQL real stream data still active.)
                    </div>
                  )}

                  {usersSubTab === 'tg_gate' ? (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#111422] border border-sky-500/30 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-black text-white">✈️ Telegram Subscriber Gate Control</h4>
                            <p className="text-[11px] text-zinc-400">
                              Verify channel subscribers in private DM only via @{tgGateConfig.botUsername || 'asiaflix_request_bot'} (1 Telegram = 1 device).
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setTgGateConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
                            }
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                              tgGateConfig.enabled
                                ? 'bg-emerald-600 text-white border-emerald-300/60'
                                : 'bg-zinc-800 text-zinc-300 border-white/15'
                            }`}
                          >
                            {tgGateConfig.enabled ? 'Gate Enabled' : 'Gate Disabled'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <label className="space-y-1">
                            <span className="text-[10.5px] font-bold text-zinc-300">Channel ID or @handle</span>
                            <input
                              type="text"
                              value={tgGateConfig.channelId}
                              onChange={(e) => setTgGateConfig((prev) => ({ ...prev, channelId: e.target.value }))}
                              placeholder="@asiaflixprimeofficial"
                              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[10.5px] font-bold text-zinc-300">Channel Invite Link</span>
                            <input
                              type="url"
                              value={tgGateConfig.channelInviteUrl}
                              onChange={(e) => setTgGateConfig((prev) => ({ ...prev, channelInviteUrl: e.target.value }))}
                              placeholder="https://t.me/asiaflixprimeofficial"
                              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[10.5px] font-bold text-zinc-300">Verification Bot Username</span>
                            <input
                              type="text"
                              value={tgGateConfig.botUsername}
                              onChange={(e) =>
                                setTgGateConfig((prev) => ({ ...prev, botUsername: e.target.value.replace(/^@+/, '') }))
                              }
                              placeholder="asiaflix_request_bot"
                              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {tgGateFeedback ? (
                            <span
                              className={`text-xs font-bold ${
                                tgGateFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {tgGateFeedback.msg}
                            </span>
                          ) : (
                            <span className="text-[10.5px] text-zinc-500">
                              Owner and Co-Admin accounts automatically bypass this gate.
                            </span>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void refreshTelegramGateData()}
                              disabled={tgGateLoading}
                              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
                            >
                              {tgGateLoading ? 'Loading...' : 'Refresh'}
                            </button>
                            <button
                              type="button"
                              disabled={tgGateSaving}
                              onClick={async () => {
                                setTgGateSaving(true);
                                setTgGateFeedback(null);
                                try {
                                  const ok = await saveTelegramGateConfig(tgGateConfig);
                                  setTgGateFeedback(
                                    ok
                                      ? { ok: true, msg: 'Telegram gate settings saved live.' }
                                      : { ok: false, msg: 'Could not save settings. Please retry.' }
                                  );
                                } finally {
                                  setTgGateSaving(false);
                                }
                              }}
                              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-black text-white cursor-pointer disabled:opacity-50"
                            >
                              {tgGateSaving ? 'Saving...' : 'Save Settings'}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#111422] border border-white/10 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-black text-white">
                            Verified Telegram Members ({tgVerifiedMembers.length})
                          </h4>
                          <input
                            type="text"
                            value={tgGateSearch}
                            onChange={(e) => setTgGateSearch(e.target.value)}
                            placeholder="Search name, @username, TG ID, device..."
                            className="w-full sm:w-64 px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                          />
                        </div>

                        {(() => {
                          const q = tgGateSearch.trim().toLowerCase();
                          const list = tgVerifiedMembers.filter((m) => {
                            if (!q) return true;
                            return (
                              (m.telegramName || '').toLowerCase().includes(q) ||
                              (m.telegramUsername || '').toLowerCase().includes(q) ||
                              (m.telegramUserId || '').toLowerCase().includes(q) ||
                              (m.deviceInstallId || '').toLowerCase().includes(q) ||
                              (m.email || '').toLowerCase().includes(q)
                            );
                          });
                          if (list.length === 0) {
                            return (
                              <p className="text-xs text-zinc-400 py-8 text-center">
                                {tgGateLoading ? 'Loading verified members...' : 'No verified Telegram members found.'}
                              </p>
                            );
                          }
                          return (
                            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                              {list.map((m) => {
                                const isActive =
                                  !m.revoked &&
                                  (m.status === 'member' || m.status === 'administrator' || m.status === 'creator');
                                return (
                                  <div
                                    key={m.telegramUserId}
                                    className="p-3 rounded-xl bg-black/50 border border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-black text-white">
                                          {m.telegramName || 'Telegram User'}
                                        </span>
                                        {m.telegramUsername && (
                                          <span className="text-sky-300 font-semibold">@{m.telegramUsername}</span>
                                        )}
                                        <span
                                          className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase ${
                                            m.revoked || m.status === 'revoked'
                                              ? 'bg-rose-600 text-white'
                                              : isActive
                                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                                : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                          }`}
                                        >
                                          {m.revoked || m.status === 'revoked' ? 'Revoked' : m.status}
                                        </span>
                                      </div>
                                      <p className="text-[10.5px] text-zinc-400 truncate">
                                        TG ID: {m.telegramUserId} · Phone:{' '}
                                        <span className={m.boundMobileDeviceId ? 'text-emerald-300 font-bold' : 'text-zinc-400'}>
                                          {m.boundMobileDeviceId ? 'Bound' : 'Free'}
                                        </span>{' '}
                                        • Desktop:{' '}
                                        <span className={m.boundDesktopDeviceId ? 'text-sky-300 font-bold' : 'text-zinc-400'}>
                                          {m.boundDesktopDeviceId ? 'Bound' : 'Free'}
                                        </span>
                                        {m.lastCheckedAt ? ` · Checked ${new Date(m.lastCheckedAt).toLocaleString()}` : ''}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={tgRecheckingId === m.telegramUserId}
                                        onClick={async () => {
                                          setTgRecheckingId(m.telegramUserId);
                                          try {
                                            await fetch('/api/telegram/verify-member', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({
                                                action: 'recheck',
                                                telegramUserId: m.telegramUserId,
                                                forceFresh: true,
                                              }),
                                            });
                                            await refreshTelegramGateData();
                                          } finally {
                                            setTgRecheckingId(null);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[10px] font-bold text-sky-100 cursor-pointer disabled:opacity-50"
                                      >
                                        {tgRecheckingId === m.telegramUserId ? 'Checking...' : 'Live Recheck'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const ok = await updateTelegramVerifiedMember(m.telegramUserId, {
                                            revoked: !m.revoked,
                                          });
                                          if (ok) await refreshTelegramGateData();
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer border ${
                                          m.revoked
                                            ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/40 text-emerald-100'
                                            : 'bg-rose-600/25 hover:bg-rose-600/45 border-rose-400/40 text-rose-100'
                                        }`}
                                      >
                                        {m.revoked ? 'Restore' : 'Revoke / Lock'}
                                      </button>
                                      {isOwnerRole && (m.boundMobileDeviceId || m.boundDesktopDeviceId || m.deviceInstallId) && (
                                        <>
                                          {m.boundMobileDeviceId && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                const ok = await updateTelegramVerifiedMember(m.telegramUserId, {
                                                  resetDevices: 'mobile',
                                                });
                                                if (ok) await refreshTelegramGateData();
                                              }}
                                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-zinc-200 cursor-pointer"
                                            >
                                              Reset Phone
                                            </button>
                                          )}
                                          {m.boundDesktopDeviceId && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                const ok = await updateTelegramVerifiedMember(m.telegramUserId, {
                                                  resetDevices: 'desktop',
                                                });
                                                if (ok) await refreshTelegramGateData();
                                              }}
                                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-zinc-200 cursor-pointer"
                                            >
                                              Reset Desktop
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              const ok = await updateTelegramVerifiedMember(m.telegramUserId, {
                                                resetDevices: 'both',
                                              });
                                              if (ok) await refreshTelegramGateData();
                                            }}
                                            className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-[10px] font-bold text-amber-100 cursor-pointer"
                                          >
                                            Reset Both
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  ) : usersSubTab === 'demo_accounts' && isOwnerRole ? (
                    <div className="space-y-4">
                      <form
                        onSubmit={handleCreateDemoAccount}
                        className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#111422] border border-amber-500/30 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-black text-white">🔑 Demo Accounts (Max 12h Auto-Expire)</h4>
                            <p className="text-[11px] text-zinc-400">
                              Owner-only temporary accounts. Bypass Telegram Gate, enforce 1 Phone + 1 PC limit, keep screen protection strictly ON, and auto-expire.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void fetchAdminDemoAccounts()}
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-white cursor-pointer flex items-center gap-1"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${demoLoading ? 'animate-spin' : ''}`} />
                            Refresh
                          </button>
                        </div>

                        {demoError && (
                          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 font-semibold">
                            {demoError}
                          </div>
                        )}
                        {demoNotice && (
                          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 font-semibold">
                            {demoNotice}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <input
                            type="text"
                            required
                            value={demoEmailInput}
                            onChange={(e) => setDemoEmailInput(e.target.value)}
                            placeholder="Email / username (no OTP)"
                            className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-zinc-500"
                          />
                          <input
                            type="text"
                            required
                            value={demoPasswordInput}
                            onChange={(e) => setDemoPasswordInput(e.target.value)}
                            placeholder="Password (min 4 chars)"
                            className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-zinc-500"
                          />
                          <select
                            value={demoDurationHours}
                            onChange={(e) => setDemoDurationHours(Number(e.target.value) as 1 | 3 | 6 | 12)}
                            className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                          >
                            <option value={1}>1 Hour</option>
                            <option value={3}>3 Hours</option>
                            <option value={6}>6 Hours</option>
                            <option value={12}>12 Hours (Max)</option>
                          </select>
                          <input
                            type="text"
                            value={demoNoteInput}
                            onChange={(e) => setDemoNoteInput(e.target.value)}
                            placeholder="Optional note (e.g. Reviewer)"
                            className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-zinc-500"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={demoLoading}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer disabled:opacity-50"
                        >
                          {demoLoading ? 'Creating...' : 'Create Temporary Demo Account'}
                        </button>
                      </form>

                      <div className="p-4 rounded-2xl bg-white/[0.04] max-md:bg-[#111422] border border-white/10 space-y-2.5">
                        {demoAccounts.length === 0 ? (
                          <p className="text-xs text-zinc-400 py-6 text-center">
                            {demoLoading ? 'Loading demo accounts...' : 'No demo accounts created yet.'}
                          </p>
                        ) : (
                          demoAccounts.map((acc) => {
                            const isExpired = Boolean(acc.revoked || Date.now() >= acc.expiresAt);
                            const phoneCount = acc.boundMobileDeviceId ? 1 : 0;
                            const deskCount = acc.boundDesktopDeviceId ? 1 : 0;
                            const lastPwd = demoCreatedPasswords[acc.email.toLowerCase()];
                            return (
                              <div
                                key={acc.email}
                                className="p-3 rounded-xl bg-black/50 border border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-black text-white">{acc.email}</span>
                                    {acc.note && <span className="text-zinc-400 text-[10.5px]">({acc.note})</span>}
                                    <span
                                      className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase ${
                                        isExpired
                                          ? 'bg-rose-600/80 text-white'
                                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                      }`}
                                    >
                                      {formatDemoRemaining(acc.expiresAt, acc.revoked)}
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-zinc-400">
                                    Phone: {phoneCount}/1 • Desktop: {deskCount}/1
                                    {` · Expires ${new Date(acc.expiresAt).toLocaleString()}`}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const text = lastPwd
                                        ? `AsiaFlix Demo Account\nEmail: ${acc.email}\nPassword: ${lastPwd}\nExpires: ${new Date(acc.expiresAt).toLocaleString()}`
                                        : `AsiaFlix Demo Account\nEmail: ${acc.email}\nExpires: ${new Date(acc.expiresAt).toLocaleString()}`;
                                      void navigator.clipboard?.writeText(text);
                                      setDemoNotice(`Copied credentials for ${acc.email}.`);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer flex items-center gap-1"
                                  >
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                  {(phoneCount > 0 || deskCount > 0) && (
                                    <>
                                      {phoneCount > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => void handleResetDemoDevices(acc.email, 'mobile')}
                                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-zinc-200 cursor-pointer"
                                        >
                                          Reset Phone
                                        </button>
                                      )}
                                      {deskCount > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => void handleResetDemoDevices(acc.email, 'desktop')}
                                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-zinc-200 cursor-pointer"
                                        >
                                          Reset Desktop
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => void handleResetDemoDevices(acc.email, 'both')}
                                        className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[10px] font-bold text-sky-100 cursor-pointer"
                                      >
                                        Reset Both
                                      </button>
                                    </>
                                  )}
                                  {!isExpired && (
                                    <button
                                      type="button"
                                      onClick={() => void handleRevokeDemoAccount(acc.email)}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600/55 border border-rose-400/40 text-[10px] font-black text-rose-100 cursor-pointer"
                                    >
                                      Revoke / Expire Now
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ) : usersSubTab === 'violations' ? (
                    <div className="p-4 rounded-2xl bg-white/[0.05] max-md:bg-[#111422] border border-rose-500/30 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-black text-white">🚨 Security &amp; Policy Violations Feed</h4>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { id: 'all', label: 'All' },
                            { id: 'violation_capture', label: 'Capture' },
                            { id: 'violation_devtools', label: 'DevTools' },
                            { id: 'violation_spam', label: 'Spam' },
                            { id: 'violation_device_limit', label: 'Device Limit' },
                            { id: 'violation_admin_probe', label: 'Admin Probe' },
                            { id: 'violation_virtual_env', label: 'VM / Emulator' },
                            { id: 'violation_tg_spoof', label: 'TG Spoof' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setViolationTypeFilter(f.id)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                                violationTypeFilter === f.id
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredViolations.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-8 text-center">
                          No security or policy violations recorded for this filter.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                          {filteredViolations.map((v, idx) => (
                            <div
                              key={v.id || `${v.created_at}-${idx}`}
                              className="p-3 rounded-xl bg-black/50 border border-rose-500/25 flex flex-wrap items-start justify-between gap-2.5 text-xs"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase ${
                                      v.severity === 'high'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                    }`}
                                  >
                                    {v.severity || 'MEDIUM'}
                                  </span>
                                  <span className="font-black text-white">{v.title}</span>
                                </div>
                                <p className="text-[11px] text-zinc-300">{v.details}</p>
                                <p className="text-[10px] text-zinc-400">
                                  User: {v.user_name || v.email || 'Guest'} · Device: {v.device_name || v.device_install_id} ·{' '}
                                  {new Date(v.created_at).toLocaleString()}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUsersSubTab('directory');
                                    void handleInspectDirectoryUser({
                                      user_id: v.user_id || v.device_install_id,
                                      device_install_id: v.device_install_id,
                                      email: v.email || '',
                                      username: '',
                                      first_name: v.user_name || 'Guest',
                                      last_name: '',
                                      name: v.user_name || 'Guest Viewer',
                                      dob: '',
                                      avatar: '',
                                      platform: 'Desktop',
                                      is_installed: true,
                                      total_watch_minutes: 0,
                                      last_active_at: v.created_at,
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer"
                                >
                                  Inspect
                                </button>
                                {isOwnerRole && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const ok = await setUserSuspensionStatus(
                                        v.device_install_id,
                                        v.email,
                                        true,
                                        `Blocked due to policy violation: ${v.title}`
                                      );
                                      if (ok) {
                                        setSuccessMessage('🚫 User/device blocked successfully.');
                                        window.setTimeout(() => setSuccessMessage(null), 2600);
                                        void refreshAppUsersDirectory();
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600 border border-rose-400/50 text-[10px] font-black text-rose-100 cursor-pointer"
                                  >
                                    Block
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : selectedDirectoryUser ? (
                    <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl border border-[#ff1e56]/40 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDirectoryUser(null);
                            setSelectedUserActivityLogs([]);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Back to All Users</span>
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isOwnerRole && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextBlocked = !selectedMeta?.isSuspended;
                                  const ok = await setUserSuspensionStatus(
                                    selectedDirectoryUser.device_install_id,
                                    selectedDirectoryUser.email,
                                    nextBlocked,
                                    nextBlocked ? 'Suspended by Admin Audit.' : ''
                                  );
                                  if (ok) {
                                    setSuccessMessage(nextBlocked ? '🚫 User blocked.' : '✅ User unblocked.');
                                    window.setTimeout(() => setSuccessMessage(null), 2400);
                                    void refreshAppUsersDirectory();
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                                  selectedMeta?.isSuspended
                                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                                    : 'bg-rose-600/30 border border-rose-400/50 text-rose-100 hover:bg-rose-600'
                                }`}
                              >
                                {selectedMeta?.isSuspended ? '✅ Unblock User' : '🚫 Block User'}
                              </button>
                              {(selectedMeta?.isSuspended ||
                                selectedMeta?.riskStatus === 'flagged' ||
                                (selectedMeta?.violationCount || 0) > 0) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await clearUserViolationsAndQuota(
                                      selectedDirectoryUser.device_install_id,
                                      selectedDirectoryUser.email
                                    );
                                    if (ok) {
                                      setSuccessMessage('🧹 Flag cleared, suspension lifted & quota reset.');
                                      window.setTimeout(() => setSuccessMessage(null), 2600);
                                      void refreshAppUsersDirectory();
                                      void handleInspectDirectoryUser(selectedDirectoryUser);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-xs font-black cursor-pointer"
                                >
                                  🧹 Clear Flag &amp; Reset
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await excludeDeviceIdFromAnalytics(
                                    selectedDirectoryUser.device_install_id || selectedDirectoryUser.user_id
                                  );
                                  if (ok) {
                                    setSuccessMessage('🚫 Excluded test device from real stats.');
                                    window.setTimeout(() => setSuccessMessage(null), 2400);
                                    setSelectedDirectoryUser(null);
                                    void refreshAppUsersDirectory();
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-zinc-200 cursor-pointer"
                              >
                                🚫 Exclude Device
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleInspectDirectoryUser(selectedDirectoryUser)}
                            disabled={isLoadingUserActivity}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUserActivity ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#e50914] to-[#ff7a00] flex items-center justify-center text-base font-black text-white overflow-hidden shrink-0">
                            {(selectedDirectoryUser.name?.[0] || 'U').toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h5 className="text-sm font-black text-white truncate">
                                {selectedDirectoryUser.name || 'Guest Viewer'}
                              </h5>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  selectedMeta?.isSuspended
                                    ? 'bg-rose-600 text-white'
                                    : selectedMeta?.riskStatus === 'flagged'
                                      ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                                      : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                                }`}
                              >
                                {selectedMeta?.isSuspended
                                  ? '🚫 BLOCKED'
                                  : selectedMeta?.riskStatus === 'flagged'
                                    ? `🚨 FLAGGED (${selectedMeta.violationCount})`
                                    : '✅ CLEAN'}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 truncate">
                              {selectedMeta?.deviceName || selectedDirectoryUser.platform} •{' '}
                              {selectedDirectoryUser.email || 'Guest Device'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h6 className="text-xs font-black text-white flex items-center gap-1.5">
                            <Activity className="w-4 h-4 text-[#ff1e56]" />
                            <span>Chronological Activity &amp; Violation Audit ({filteredActivityLogs.length})</span>
                          </h6>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'all', label: 'All' },
                                { id: 'violations', label: '🚨 Violations' },
                                { id: 'watched', label: 'Watched' },
                                { id: 'downloads', label: 'Downloads' },
                                { id: 'searches', label: 'Searches' },
                                { id: 'comments', label: 'Comments' },
                                { id: 'opens', label: 'Installs & Logins' },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActivityFilter(tab.id)}
                                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                                  activityFilter === tab.id
                                    ? 'bg-[#e50914] text-white shadow'
                                    : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {isLoadingUserActivity ? (
                          <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                            <Loader2 className="w-4 h-4 animate-spin text-[#ff1e56]" />
                            <span>Loading live cloud activity logs...</span>
                          </div>
                        ) : filteredActivityLogs.length === 0 ? (
                          <p className="text-xs text-zinc-400 py-6 text-center bg-black/30 rounded-xl border border-white/5">
                            No matching activity recorded for this filter yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                            {filteredActivityLogs.map((log, idx) => (
                              <div
                                key={log.id || `${log.created_at}-${idx}`}
                                className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                                  log.activity_type.startsWith('violation_')
                                    ? 'bg-rose-950/40 border-rose-500/40'
                                    : 'bg-black/40 border-white/10'
                                }`}
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-black text-amber-200">
                                      {log.activity_type}
                                    </span>
                                    <span className="font-bold text-white truncate">{log.title || 'Event'}</span>
                                    {log.episode_label && (
                                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-sky-200 text-[10px] font-bold">
                                        {log.episode_label}
                                      </span>
                                    )}
                                  </div>
                                  {log.details && (
                                    <p className="text-[10.5px] text-zinc-400 truncate">{log.details}</p>
                                  )}
                                </div>
                                <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                  {new Date(log.created_at).toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-white/[0.06] max-md:bg-[#111422] backdrop-blur-xl border border-white/12 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'installed', label: 'Installed App' },
                              { id: 'today', label: 'Active Today' },
                              { id: 'flagged', label: '🚨 Flagged' },
                              { id: 'blocked', label: '🚫 Blocked' },
                            ] as const
                          ).map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setUsersFilterChip(chip.id)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                                usersFilterChip === chip.id
                                  ? 'bg-[#e50914] text-white'
                                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={usersSearchQuery}
                          onChange={(e) => setUsersSearchQuery(e.target.value)}
                          placeholder="Search name, email, device model..."
                          className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/12 text-xs text-white outline-none focus:border-[#ff1e56]"
                        />
                      </div>

                      {isLoadingAppUsers && mergedUsersForDir.length === 0 ? (
                        <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                          <Loader2 className="w-4 h-4 animate-spin text-[#ff1e56]" />
                          <span>Syncing real user directory...</span>
                        </div>
                      ) : filteredDirectoryUsers.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-6 text-center">
                          No users match this filter yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                          {filteredDirectoryUsers.map((u) => {
                            const meta = lookupSummary(u);
                            return (
                              <div
                                key={`${u.user_id}-${u.device_install_id}`}
                                className="w-full p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 hover:border-[#ff1e56]/50 flex items-center justify-between gap-2.5 transition-all"
                              >
                                <button
                                  type="button"
                                  onClick={() => void handleInspectDirectoryUser(u)}
                                  className="flex-1 text-left flex items-center gap-2.5 min-w-0 cursor-pointer"
                                >
                                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#e50914] to-[#ff7a00] flex items-center justify-center text-xs font-black text-white shrink-0">
                                    {(u.name?.[0] || 'U').toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="text-xs font-black text-white truncate">
                                        {u.name || 'Guest Viewer'}
                                      </p>
                                      {meta?.isSuspended ? (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black">
                                          BLOCKED
                                        </span>
                                      ) : meta && meta.violationCount > 0 ? (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[9px] font-black">
                                          🚨 {meta.violationCount}
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">
                                          CLEAN
                                        </span>
                                      )}
                                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[9px] font-bold">
                                        {meta?.deviceName || u.platform || 'Desktop'}
                                      </span>
                                    </div>
                                    <p className="text-[10.5px] text-zinc-400 truncate">
                                      {u.email || `Device: ${(u.device_install_id || u.user_id).slice(0, 12)}`}
                                      {meta?.visitCount ? ` • ${meta.visitCount} visits` : ''}
                                      {` • ⏱ ${u.total_watch_minutes || 0}m`}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isOwnerRole && u.email && u.email.includes('@') && (
                                    <button
                                      type="button"
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        const res = await resetAllUserDeviceSlots(u.email!);
                                        setSuccessMessage(
                                          res.success
                                            ? `✅ Reset all device slots for ${u.email}`
                                            : `⚠️ ${res.error || 'Could not reset device slots'}`
                                        );
                                        window.setTimeout(() => setSuccessMessage(null), 2800);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-[#e50914]/20 hover:bg-[#e50914] border border-red-400/40 text-[10px] font-black text-rose-100 cursor-pointer whitespace-nowrap"
                                    >
                                      Reset Devices
                                    </button>
                                  )}
                                  <ChevronRight className="w-4 h-4 text-zinc-500" />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* TAB: HOMEPAGE BACKGROUND BANNERS MANAGER */}
            {activeTab === 'banners' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent border border-red-500/20">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-[#ff2b54]" />
                        <span>Homepage Background Posters & Banners Manager</span>
                      </h4>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Add and edit background poster banners shown on the homepage Hero carousel. Change wallpaper images, titles, descriptions, and set #1 position.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBannerFormMode('create');
                        setEditingBannerId(null);
                        setBannerTitle('');
                        setBannerBackdropUrl('');
                        setBannerSynopsis('');
                        setBannerTelegramUrl('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#e50914] hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all shadow"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>New Banner</span>
                    </button>
                  </div>
                </div>

                {/* Banner Add/Edit Form */}
                <form onSubmit={handleSaveBanner} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                      {bannerFormMode === 'create' ? (
                        <>
                          <PlusCircle className="w-4 h-4 text-emerald-400" />
                          <span>Add New Background Poster / Banner</span>
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-4 h-4 text-amber-400" />
                          <span>Edit Background Poster: {bannerTitle || 'Selected Banner'}</span>
                        </>
                      )}
                    </h5>

                    {bannerFormMode === 'edit' && (
                      <button
                        type="button"
                        onClick={handleCancelBannerEdit}
                        className="text-[11px] text-zinc-400 hover:text-white underline"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  {/* Quick Auto-fill from Catalog Drama Dropdown */}
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                      ⚡ Quick Fill: Select Drama from Catalog (Optional)
                    </label>
                    <select
                      onChange={(e) => {
                        if (e.target.value) handlePopulateFromDrama(e.target.value);
                      }}
                      defaultValue=""
                      className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                    >
                      <option value="" disabled className="bg-zinc-900 text-zinc-400">
                        -- Pick a drama to copy image & details instantly --
                      </option>
                      {localDramas.map((d) => (
                        <option key={d.id} value={d.id} className="bg-zinc-900 text-white">
                          {d.title} ({d.category} · {d.defaultAudio})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Banner Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={bannerTitle}
                        onChange={(e) => setBannerTitle(e.target.value)}
                        placeholder="e.g. Queen of Tears: Special Premiere"
                        className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-bold text-zinc-300">
                          Background Poster Image URL (Backdrop) *
                        </label>
                        <input
                          ref={bannerVaultFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleDirectUploadBannerVault}
                        />
                        <button
                          type="button"
                          onClick={() => bannerVaultFileInputRef.current?.click()}
                          disabled={isUploadingBannerVault}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-black transition-all cursor-pointer disabled:opacity-60"
                        >
                          {isUploadingBannerVault ? 'Uploading...' : '📤 Upload Direct (Permanent)'}
                        </button>
                      </div>
                      <input
                        type="url"
                        required
                        value={bannerBackdropUrl}
                        onChange={(e) => setBannerBackdropUrl(e.target.value)}
                        placeholder="https://... (horizontal high-res poster image)"
                        className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                      {vaultUploadStatus && (
                        <p className="text-[10px] text-emerald-300 font-semibold mt-1">{vaultUploadStatus}</p>
                      )}
                    </div>
                  </div>

                  {/* Live Poster Image Preview if URL entered */}
                  {bannerBackdropUrl.trim() && (
                    <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center gap-3">
                      <div className="w-24 h-14 rounded-lg overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                        <img
                          src={bannerBackdropUrl}
                          alt="Banner Preview"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      </div>
                      <div className="text-xs min-w-0">
                        <div className="font-bold text-white truncate">{bannerTitle || 'Poster Preview'}</div>
                        <div className="text-[10px] text-emerald-400 mt-0.5">Image URL detected · Live Preview</div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Audio Track</label>
                      <select
                        value={bannerAudio}
                        onChange={(e) => setBannerAudio(e.target.value)}
                        className="w-full py-1.5 px-2 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white outline-none"
                      >
                        <option value="Hindi Dubbed" className="bg-zinc-900">Hindi Dubbed</option>
                        <option value="Fan Dubbed" className="bg-zinc-900">Fan Dubbed</option>
                        <option value="Original / Eng Sub" className="bg-zinc-900">Original / Eng Sub</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Category</label>
                      <select
                        value={bannerCategory}
                        onChange={(e) => setBannerCategory(e.target.value)}
                        className="w-full py-1.5 px-2 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white outline-none"
                      >
                        <option value="K-Drama" className="bg-zinc-900">K-Drama</option>
                        <option value="C-Drama" className="bg-zinc-900">C-Drama</option>
                        <option value="Anime" className="bg-zinc-900">Anime</option>
                        <option value="Asian Movies" className="bg-zinc-900">Asian Movies</option>
                        <option value="Hollywood / Bollywood" className="bg-zinc-900">Hollywood / Bollywood</option>
                        <option value="J-Drama" className="bg-zinc-900">J-Drama</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Year</label>
                      <input
                        type="text"
                        value={bannerYear}
                        onChange={(e) => setBannerYear(e.target.value)}
                        className="w-full py-1.5 px-2 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Rating</label>
                      <input
                        type="text"
                        value={bannerRating}
                        onChange={(e) => setBannerRating(e.target.value)}
                        className="w-full py-1.5 px-2 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Telegram Direct Stream Link
                      </label>
                      <input
                        type="url"
                        value={bannerTelegramUrl}
                        onChange={(e) => setBannerTelegramUrl(e.target.value)}
                        placeholder="https://t.me/..."
                        className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Badge Text (e.g. 👑 TOP 1)
                      </label>
                      <input
                        type="text"
                        value={bannerBadge}
                        onChange={(e) => setBannerBadge(e.target.value)}
                        placeholder="👑 TOP 1"
                        className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                      Synopsis / Tagline
                    </label>
                    <textarea
                      rows={2}
                      value={bannerSynopsis}
                      onChange={(e) => setBannerSynopsis(e.target.value)}
                      placeholder="Write brief description for this background banner..."
                      className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                    />
                  </div>

                  {bannerFormMode === 'create' && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="bannerFront"
                        checked={bannerSetAsFront}
                        onChange={(e) => setBannerSetAsFront(e.target.checked)}
                        className="w-4 h-4 accent-[#e50914] rounded cursor-pointer"
                      />
                      <label htmlFor="bannerFront" className="text-xs font-bold text-amber-300 cursor-pointer flex items-center gap-1">
                        <span>👑 Set as #1 Background Poster (Sabse Aage homepage pe dikhega)</span>
                      </label>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>{bannerFormMode === 'create' ? 'Add Background Poster to Homepage' : 'Save Changes to Background Poster'}</span>
                  </button>
                </form>

                {/* Existing Banners Management List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-white px-1">
                    <span>Active Homepage Background Posters ({localBanners.length})</span>
                    <span className="text-[10px] text-zinc-400">Click #1 to set at front</span>
                  </div>

                  <div className="space-y-2">
                    {localBanners.map((banner, idx) => (
                      <div
                        key={banner.id}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                          idx === 0 
                            ? 'bg-amber-500/10 border-amber-500/40 shadow-md' 
                            : 'bg-white/[0.02] border-white/5 hover:border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Position Rank */}
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                            idx === 0 ? 'bg-amber-400 text-black shadow-md' : 'bg-white/10 text-white'
                          }`}>
                            {idx === 0 ? '👑 #1' : `#${idx + 1}`}
                          </div>

                          {/* Image preview */}
                          <div className="w-20 h-12 rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                            <img
                              src={banner.backdropUrl}
                              alt={banner.title}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h5 className="text-xs font-black text-white truncate max-w-[200px] sm:max-w-[280px]">
                                {banner.title}
                              </h5>
                              {idx === 0 && (
                                <span className="bg-amber-400 text-black text-[9px] font-black px-1.5 py-0.2 rounded shrink-0">
                                  TOP 1
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-0.5">
                              <span className="text-red-400 font-bold">{banner.audio}</span>
                              <span>·</span>
                              <span>{banner.category}</span>
                              <span>·</span>
                              <span>★ {banner.rating}</span>
                              {banner.isActive === false && (
                                <span className="text-zinc-500 bg-white/5 px-1 rounded">(Hidden)</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                          {/* Move to Front */}
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => moveBannerToFront(banner.id)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/30 text-[10px] font-black transition-all"
                              title="Is poster ko homepage par sabse aage (#1 position) par set karein"
                            >
                              <span>👑 Sabse Aage (#1)</span>
                            </button>
                          )}

                          {/* Up & Down */}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBannerOrder(banner.id, 'up')}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 disabled:opacity-30 text-xs"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === localBanners.length - 1}
                            onClick={() => moveBannerOrder(banner.id, 'down')}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 disabled:opacity-30 text-xs"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>

                          {/* Toggle Active */}
                          <button
                            type="button"
                            onClick={() => handleToggleBannerActive(banner.id)}
                            className={`p-1.5 rounded-lg border text-xs transition-colors ${
                              banner.isActive !== false
                                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-500'
                            }`}
                            title={banner.isActive !== false ? 'Active on Homepage' : 'Hidden from Homepage'}
                          >
                            {banner.isActive !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleEditBannerClick(banner)}
                            className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.15] border border-white/10 text-white text-xs"
                            title="Edit this background poster"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-300" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => handleDeleteBanner(banner.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/30 border border-red-500/20 text-red-400 text-xs"
                            title="Delete this banner"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 1: TOP TRENDING & SPOTLIGHT MANAGER */}
            {activeTab === 'trending' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent border border-red-500/20">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                        <Flame className="w-4 h-4 text-[#ff2b54]" />
                        <span>Curate Top Trending Spotlight (VIP Picks)</span>
                      </h4>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Select which dramas appear in the top VIP spotlight bar and the "Trending Now" binge row.
                      </p>
                    </div>

                    <button
                      onClick={handleSaveTrendingCuration}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-[0_0_15px_rgba(229,9,20,0.4)] hover:scale-105 active:scale-95 transition-all shrink-0 flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save & Apply Trending</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-3 pt-2 border-t border-white/5 text-[11px] font-bold">
                    <span className="text-amber-400 flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      Spotlight VIP (Top Bar): {currentSpotlightCount} selected
                    </span>
                    <span className="text-zinc-500">·</span>
                    <span className="text-red-400 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      Trending Now Row: {currentTrendingCount} selected
                    </span>
                  </div>
                </div>

                {/* Search & Sub-Filter Bar */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-zinc-400" />
                    <input
                      type="text"
                      value={curationSearch}
                      onChange={(e) => setCurationSearch(e.target.value)}
                      placeholder="Find drama to toggle trending / spotlight..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                    />
                  </div>

                  <div className="flex flex-wrap bg-white/[0.04] p-0.5 rounded-lg border border-white/5 text-[11px] font-bold gap-0.5">
                    <button
                      onClick={() => setCurationFilter('all')}
                      className={`px-2 py-1 rounded ${curationFilter === 'all' ? 'bg-[#e50914] text-white' : 'text-zinc-400'}`}
                    >
                      All ({localDramas.length})
                    </button>
                    <button
                      onClick={() => setCurationFilter('spotlight')}
                      className={`px-2 py-1 rounded ${curationFilter === 'spotlight' ? 'bg-amber-500 text-black font-black' : 'text-zinc-400'}`}
                    >
                      ⭐ Spotlight ({currentSpotlightCount})
                    </button>
                    <button
                      onClick={() => setCurationFilter('trending')}
                      className={`px-2 py-1 rounded ${curationFilter === 'trending' ? 'bg-[#e50914] text-white' : 'text-zinc-400'}`}
                    >
                      🔥 Trending ({currentTrendingCount})
                    </button>
                  </div>
                </div>

                {/* Dramas List */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {displayCurationDramas.map((drama, idx) => (
                    <div
                      key={drama.id}
                      className={`p-2.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        drama.isSpotlight
                          ? 'bg-amber-500/[0.07] border-amber-500/30'
                          : drama.isTrending
                          ? 'bg-red-500/[0.05] border-red-500/25'
                          : 'bg-white/[0.02] border-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <img
                          src={drama.poster}
                          alt={drama.title}
                          className="w-10 h-14 object-cover rounded-md bg-zinc-900 border border-white/10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h5 className="text-xs font-black text-white truncate">
                              {drama.title}
                            </h5>
                            {drama.isSpotlight && (
                              <span className="text-[9px] font-black bg-amber-500 text-black px-1.5 py-0.2 rounded shrink-0">
                                ⭐ SPOTLIGHT #{idx + 1}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-0.5">
                            <span className="text-red-400 font-bold">{drama.defaultAudio}</span>
                            <span>·</span>
                            <span>{drama.category}</span>
                            <span>·</span>
                            <span>{drama.releaseYear}</span>
                          </div>
                          <div className="text-[10px] text-sky-400 mt-0.5 truncate">
                            {drama.scheduleInfo}
                          </div>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        {/* Move Up/Down in sequence */}
                        <div className="flex flex-col gap-0.5 mr-1">
                          <button
                            onClick={() => moveDramaOrder(drama.id, 'up')}
                            className="p-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-zinc-400 hover:text-white"
                            title="Move Up in Rank"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => moveDramaOrder(drama.id, 'down')}
                            className="p-1 rounded bg-white/[0.04] hover:bg-white/[0.1] text-zinc-400 hover:text-white"
                            title="Move Down in Rank"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Move to Front (#1 / Sabse Aage) Button */}
                        <button
                          onClick={() => moveToFront(drama.id)}
                          className="px-2 py-1.5 rounded-lg bg-red-600/25 hover:bg-[#e50914] text-red-300 hover:text-white border border-red-500/40 text-[10px] font-black transition-all flex items-center gap-1 shadow-sm shrink-0"
                          title="Is drama ko website par sabse aage (#1 position) par set karein"
                        >
                          <span>📌 Sabse Aage</span>
                        </button>

                        {/* Toggle Spotlight Button */}
                        <button
                          onClick={() => toggleSpotlight(drama.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                            drama.isSpotlight
                              ? 'bg-amber-500 text-black shadow font-black'
                              : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/10'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${drama.isSpotlight ? 'fill-black' : ''}`} />
                          <span>Spotlight</span>
                        </button>

                        {/* Toggle Trending Button */}
                        <button
                          onClick={() => toggleTrending(drama.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                            drama.isTrending
                              ? 'bg-[#e50914] text-white shadow font-black'
                              : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/10'
                          }`}
                        >
                          <Flame className="w-3 h-3" />
                          <span>Trending</span>
                        </button>

                        {/* 1-Tap Broadcast Latest Stream to Official Groups */}
                        <button
                          type="button"
                          disabled={broadcastingSeriesId === drama.id}
                          onClick={async () => {
                            setBroadcastingSeriesId(drama.id);
                            try {
                              const { token } = getResolvedStreamReleaseDestination(botDraft);
                              const playableEps = (drama.episodes || [])
                                .filter((ep) =>
                                  Boolean(
                                    (ep.streamLink && /^https?:\/\//i.test(ep.streamLink)) ||
                                      (ep.hindiFanDubStreamLink && /^https?:\/\//i.test(ep.hindiFanDubStreamLink)) ||
                                      (ep.engSubStreamLink && /^https?:\/\//i.test(ep.engSubStreamLink))
                                  )
                                )
                                .sort((a, b) => Number(b.episodeNumber) - Number(a.episodeNumber));
                              const latestEp = playableEps[0];
                              const epNum = latestEp
                                ? parseInt(String(latestEp.episodeNumber).match(/(\d+)/)?.[1] || '1', 10)
                                : undefined;
                              const isMovie = Boolean(drama.isMovie);
                              const audioLabel = latestEp?.streamLink
                                ? 'Hindi Dubbed'
                                : latestEp?.hindiFanDubStreamLink
                                ? 'Hindi Fan Dubbed'
                                : latestEp?.engSubStreamLink
                                ? 'Original / Eng Sub'
                                : drama.defaultAudio || 'Hindi Dubbed';
                              const origin =
                                typeof window !== 'undefined' ? window.location.origin : 'https://asiaflixprime.pages.dev';
                              const slug = createDramaSlug(drama);
                              const watchUrl = `${origin}${getDramaWatchPath(drama, isMovie ? null : epNum || 1)}`;
                              const poster16x9 =
                                drama.thumbnailUrl ||
                                (drama as { groupPostImage?: string }).groupPostImage ||
                                drama.groupPostUrl ||
                                (epNum && drama.episodeThumbnails?.[epNum]) ||
                                drama.heroBanner2 ||
                                drama.heroBanner ||
                                drama.backdrop ||
                                drama.poster;
                              const cleanGenres = (drama.tags || []).filter(
                                (t) => t && !/dubbed|eng sub|other series|asiaflix/i.test(t.trim())
                              );
                              const genres =
                                (cleanGenres.length > 0 ? cleanGenres.slice(0, 2).join(', ') : drama.category) ||
                                'Asian Drama';

                                const res = await sendVegaStyleTelegramReleasePost(token, OFFICIAL_TELEGRAM_CHANNEL_HANDLE, {
                                  title: drama.title,
                                  releaseYear: drama.releaseYear || 2026,
                                  genres,
                                  hashtags: drama.tags,
                                  cast: drama.cast,
                                  slug,
                                  ageRating: drama.ageRating || 'UA 13+',
                                  rating: drama.rating || 9.2,
                                  isMovie,
                                  episodeNumber: isMovie ? undefined : epNum,
                                  totalEpisodesCount: drama.totalEpisodes || drama.episodes?.length || 1,
                                  audioLabel,
                                  statusText: isMovie
                                    ? 'Full Movie 1080p HD'
                                    : epNum
                                    ? `Episode ${epNum} Now Streaming`
                                    : 'Now Streaming',
                                  storyline: drama.synopsis,
                                  imageUrl: poster16x9,
                                  fallbackImageUrls: [
                                    drama.thumbnailUrl,
                                    epNum ? drama.episodeThumbnails?.[epNum] : undefined,
                                    drama.backdrop,
                                    drama.heroBanner,
                                    drama.heroBanner2,
                                    drama.poster,
                                  ].filter((u): u is string => Boolean(u)),
                                  watchUrl,
                                });

                                if (res.success) {
                                  if (isMovie) {
                                    markStreamAnnounced(`${drama.id}::movie::${audioLabel}`);
                                  } else if (epNum) {
                                    markStreamAnnounced(`${drama.id}::ep${epNum}::${audioLabel}`);
                                  }
                                  setBroadcastedSeriesId(drama.id);
                                  const deliveredCount = res.messageIds?.length || 1;
                                  setSuccessMessage(`✅ Posted to ${deliveredCount} official Telegram target(s)! (${drama.title})`);
                                window.setTimeout(() => {
                                  setBroadcastedSeriesId((prev) => (prev === drama.id ? null : prev));
                                  setSuccessMessage(null);
                                }, 4000);
                              } else {
                                setSuccessMessage(`⚠️ Telegram broadcast failed: ${res.error || 'Unknown error'}`);
                                window.setTimeout(() => setSuccessMessage(null), 5000);
                              }
                            } finally {
                              setBroadcastingSeriesId(null);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer shrink-0 border ${
                            broadcastedSeriesId === drama.id
                              ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                              : 'bg-[#ff7a00]/20 hover:bg-[#ff7a00] border-[#ff7a00]/45 text-amber-200 hover:text-black'
                          } disabled:opacity-50`}
                          title={`Broadcast latest stream of ${drama.title} directly to ${OFFICIAL_TELEGRAM_CHANNEL_HANDLE}`}
                        >
                          <Send className="w-3 h-3" />
                          <span>
                            {broadcastingSeriesId === drama.id
                              ? 'Posting...'
                              : broadcastedSeriesId === drama.id
                              ? `✅ Posted to ${OFFICIAL_TELEGRAM_CHANNEL_HANDLE}!`
                              : `📢 Broadcast to ${OFFICIAL_TELEGRAM_CHANNEL_HANDLE}`}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleSaveTrendingCuration}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Top Trending & Spotlight Setup</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: WEEKEND MEGA LINEUP MANAGER */}
            {activeTab === 'weekend' && (
              <div className="space-y-4">
                {/* Master Weekend Settings Card */}
                <div className="p-4 rounded-xl bg-gradient-to-br from-[#240e16] via-[#14151f] to-transparent border border-red-500/20 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-black text-white flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-red-400" />
                        <span>Weekend Mega Lineup Configuration</span>
                      </h4>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Manage weekend live drops, announcement text, drop timings, and featured dramas.
                      </p>
                    </div>

                    {/* Active Mode Switch */}
                    <button
                      onClick={() => setLocalWeekend((prev) => ({ ...prev, isActive: !prev.isActive }))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shrink-0 ${
                        localWeekend.isActive
                          ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                          : 'bg-zinc-700 text-zinc-300'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${localWeekend.isActive ? 'bg-white animate-pulse' : 'bg-zinc-500'}`} />
                      <span>{localWeekend.isActive ? 'Weekend Drops: ACTIVE' : 'Weekend Mode: OFF'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Drop Timing Tag:
                      </label>
                      <input
                        type="text"
                        value={localWeekend.timing}
                        onChange={(e) => setLocalWeekend((prev) => ({ ...prev, timing: e.target.value }))}
                        placeholder="e.g. Sat & Sun 7:00 PM IST Mega Drops"
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Marquee & Banner Notice:
                      </label>
                      <input
                        type="text"
                        value={localWeekend.noticeText}
                        onChange={(e) => setLocalWeekend((prev) => ({ ...prev, noticeText: e.target.value }))}
                        placeholder="e.g. Weekend Mega Lineup is Active! New Hindi Dubbed Episodes Dropping Sat & Sun 7:00 PM IST • Zero Ads."
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                      />
                    </div>
                  </div>
                </div>

                {/* Curated Weekend Dramas Selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Select Titles For Weekend Mega Lineup ({currentWeekendCount})</span>
                    </span>

                    <button
                      onClick={handleSaveWeekendLineup}
                      className="px-3.5 py-1.5 rounded-xl bg-[#e50914] text-white text-xs font-black shadow flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Publish Weekend Lineup</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                    {localDramas.map((drama) => (
                      <div
                        key={drama.id}
                        className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          drama.isWeekendLineup
                            ? 'bg-red-500/[0.08] border-red-500/35'
                            : 'bg-white/[0.02] border-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={Boolean(drama.isWeekendLineup)}
                            onChange={() => toggleWeekendDrama(drama.id)}
                            className="w-4 h-4 rounded text-red-600 focus:ring-red-500 accent-red-600 cursor-pointer"
                          />
                          <img
                            src={drama.poster}
                            alt={drama.title}
                            className="w-9 h-12 object-cover rounded bg-zinc-900 border border-white/10 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <h5 className="text-xs font-black text-white truncate">
                              {drama.title}
                            </h5>
                            <div className="text-[10px] text-zinc-400 flex items-center gap-2 mt-0.5">
                              <span className="text-red-400 font-bold">{drama.defaultAudio}</span>
                              <span>·</span>
                              <span>{drama.category}</span>
                            </div>
                          </div>
                        </div>

                        {drama.isWeekendLineup && (
                          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-zinc-400 font-bold">Slot:</span>
                            <input
                              type="text"
                              value={drama.weekendSlot || 'Saturday Drop - 7:00 PM'}
                              onChange={(e) => updateDramaWeekendSlot(drama.id, e.target.value)}
                              placeholder="e.g. Saturday 7:00 PM Drop"
                              className="px-2.5 py-1 rounded bg-black/40 border border-white/10 text-white text-xs font-bold w-48 outline-none focus:border-red-500"
                            />
                            {/* Preset Buttons */}
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => updateDramaWeekendSlot(drama.id, 'Saturday Drop - 7:00 PM')}
                                className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold text-zinc-300 hover:text-white"
                              >
                                Sat
                              </button>
                              <button
                                type="button"
                                onClick={() => updateDramaWeekendSlot(drama.id, 'Sunday Mega Drop - 7:00 PM')}
                                className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold text-zinc-300 hover:text-white"
                              >
                                Sun
                              </button>
                              <button
                                type="button"
                                onClick={() => updateDramaWeekendSlot(drama.id, 'Sat & Sun Drops')}
                                className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold text-zinc-300 hover:text-white"
                              >
                                Both
                              </button>
                              <button
                                type="button"
                                onClick={() => moveToFront(drama.id)}
                                className="px-2 py-0.5 rounded bg-red-600/30 hover:bg-[#e50914] text-red-300 hover:text-white border border-red-500/40 text-[9px] font-black transition-all ml-1"
                                title="Weekend Lineup mein sabse aage (#1 position) par set karein"
                              >
                                📌 Sabse Aage
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={handleSaveWeekendLineup}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save & Publish Weekend Mega Lineup Live</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: ADD NEW TITLE & SERIES / EPISODE MANAGER */}
            {activeTab === 'new_drama' && (
              <>
              <form onSubmit={handleCreateDrama} className="space-y-3">
                <div className="text-[11px] text-zinc-400 bg-white/[0.02] p-2.5 rounded-lg border border-white/5 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    ⚡ Title will be saved directly into catalog, Supabase <strong className="text-white">titles</strong>, aur live portal par sabse aage #1 set hoga!
                  </span>
                  {appsScriptUrlDraft ? (
                    <span className="text-[10px] font-bold text-sky-300 bg-sky-500/20 px-2 py-0.5 rounded border border-sky-500/30">
                      📊 Google Sheet Auto-Save Active
                    </span>
                  ) : null}
                </div>

                <div>
                  <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Drama Title *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. My Demon (2026)"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Content Type</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as DramaCategory)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-sm sm:text-xs outline-none"
                    >
                      <option value="K-Drama">K-Drama</option>
                      <option value="C-Drama">C-Drama</option>
                      <option value="Anime">Anime</option>
                      <option value="Asian Movies">Asian Movie</option>
                      <option value="Hollywood / Bollywood">Hollywood / Bollywood</option>
                      <option value="J-Drama">J-Drama</option>
                      <option value="Sci-Fi Series">Sci-Fi Series</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Audio Track</label>
                    <select
                      value={audio}
                      onChange={(e) => setAudio(e.target.value as AudioType)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-sm sm:text-xs outline-none"
                    >
                      <option value="Hindi Dubbed">Hindi Dubbed</option>
                      <option value="Fan Dubbed">Fan Dubbed</option>
                      <option value="Original / Eng Sub">Original / Eng Sub</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Release Year</label>
                    <input
                      type="text"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="2026"
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Upload Format / Episodes</label>
                    <input
                      type="text"
                      value={episodesCount}
                      onChange={(e) => setEpisodesCount(e.target.value)}
                      placeholder="16 Episodes / Batch"
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                    />
                  </div>
                </div>

                {/* Instant Curation Checkboxes */}
                <div className="flex flex-wrap gap-4 p-2.5 rounded-lg bg-black/40 border border-white/5 text-xs font-bold">
                  <label className="flex items-center gap-2 cursor-pointer text-amber-300">
                    <input
                      type="checkbox"
                      checked={makeSpotlight}
                      onChange={(e) => setMakeSpotlight(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-500 accent-amber-500 cursor-pointer"
                    />
                    <span>⭐ Add to Top Spotlight Bar</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-red-300">
                    <input
                      type="checkbox"
                      checked={makeWeekend}
                      onChange={(e) => setMakeWeekend(e.target.checked)}
                      className="w-4 h-4 rounded text-red-500 accent-red-500 cursor-pointer"
                    />
                    <span>🌸 Add to Weekend Mega Lineup</span>
                  </label>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-xs sm:text-[11px] font-bold text-zinc-400">Poster Image URL</label>
                    <input
                      ref={posterVaultFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleDirectUploadPosterVault}
                    />
                    <button
                      type="button"
                      onClick={() => posterVaultFileInputRef.current?.click()}
                      disabled={isUploadingPosterVault}
                      className="min-h-[40px] sm:min-h-0 px-3 py-1.5 sm:py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs sm:text-[10px] font-black transition-all cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingPosterVault ? 'Uploading...' : '📤 Upload Direct (Permanent)'}
                    </button>
                  </div>
                  <input
                    type="url"
                    value={poster}
                    onChange={(e) => setPoster(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                  />
                  {vaultUploadStatus && (
                    <p className="text-[10px] text-emerald-300 font-semibold mt-1">{vaultUploadStatus}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Telegram Direct Link *</label>
                  <input
                    type="url"
                    required
                    value={telegramUrl}
                    onChange={(e) => setTelegramUrl(e.target.value)}
                    placeholder="https://t.me/c/3730319875/..."
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-[11px] font-bold text-zinc-400 mb-1">Synopsis</label>
                  <textarea
                    rows={3}
                    value={synopsis}
                    onChange={(e) => setSynopsis(e.target.value)}
                    placeholder="Brief plot synopsis..."
                    className="w-full min-h-[84px] px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none focus:border-[#e50914]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs font-bold">
                  <label className="flex items-center gap-2.5 min-h-[32px] cursor-pointer text-sky-300">
                    <input
                      type="checkbox"
                      checked={autoPostNewDramaTelegram}
                      onChange={(e) => setAutoPostNewDramaTelegram(e.target.checked)}
                      className="w-5 h-5 rounded text-sky-500 accent-sky-500 cursor-pointer shrink-0"
                    />
                    <span>📣 Auto-Post Branded 16:9 Banner to Telegram Channel</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSavingSupabase}
                  className="w-full min-h-[48px] py-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-sm sm:text-xs font-black shadow-lg hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{isSavingSupabase ? 'Inserting...' : '📌 Publish to Live Portal (Sabse Aage #1)'}</span>
                </button>
              </form>

              {/* Quick Add Episode Stream Link + Branded 16:9 Telegram Channel Auto-Post */}
              <form
                onSubmit={handlePushQuickEpisode}
                className="mt-4 p-3.5 sm:p-4 rounded-xl bg-gradient-to-br from-[#0088cc]/10 via-white/[0.02] to-transparent border border-[#0088cc]/30 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-white font-black text-xs">
                    <Send className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Quick Add Episode Stream Link &amp; Branded Telegram Auto-Post</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    16:9 Canvas Banner
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs sm:text-[10px] font-bold text-zinc-400 mb-1">Target Series</label>
                    <select
                      value={quickEpDramaId}
                      onChange={(e) => setQuickEpDramaId(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-sm sm:text-xs outline-none"
                    >
                      {localDramas.map((d) => (
                        <option key={`qep-${d.id}`} value={d.id}>
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs sm:text-[10px] font-bold text-zinc-400 mb-1">Episode #</label>
                    <input
                      type="number"
                      min={1}
                      value={quickEpNumber}
                      onChange={(e) => setQuickEpNumber(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs sm:text-[10px] font-bold text-zinc-400 mb-1">Audio Track</label>
                    <select
                      value={quickEpAudio}
                      onChange={(e) => setQuickEpAudio(e.target.value as AudioType)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-sm sm:text-xs outline-none"
                    >
                      <option value="Hindi Dubbed">Hindi Dubbed</option>
                      <option value="Hindi Fan Dubbed">Hindi Fan Dubbed</option>
                      <option value="Original / Eng Sub">Original / Eng Sub</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <input
                    type="url"
                    value={quickEpStreamUrl}
                    onChange={(e) => setQuickEpStreamUrl(e.target.value)}
                    placeholder="Video Stream URL (.mp4 / OK.ru / Cloud Embed)"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none"
                  />
                  <input
                    type="url"
                    value={quickEpPixelDrainUrl}
                    onChange={(e) => setQuickEpPixelDrainUrl(e.target.value)}
                    disabled={quickEpAudio !== 'Hindi Dubbed'}
                    placeholder={
                      quickEpAudio === 'Hindi Dubbed'
                        ? 'PixelDrain URL (Hindi Dubbed External Chrome)'
                        : 'PixelDrain (Hindi Dubbed Only)'
                    }
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none disabled:opacity-45"
                  />
                  <input
                    type="url"
                    value={quickEpCustomAudioUrl}
                    onChange={(e) => setQuickEpCustomAudioUrl(e.target.value)}
                    placeholder="External Audio URL (.mp3 Optional)"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none"
                  />
                  <input
                    type="url"
                    value={quickEpTelegramUrl}
                    onChange={(e) => setQuickEpTelegramUrl(e.target.value)}
                    placeholder="Telegram Episode Link (Optional)"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl sm:rounded-lg bg-white/[0.04] border border-white/10 text-white text-sm sm:text-xs outline-none"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-sky-300">
                      <input
                        type="checkbox"
                        checked={quickEpAutoPostTelegram}
                        onChange={(e) => setQuickEpAutoPostTelegram(e.target.checked)}
                        className="w-5 h-5 rounded accent-sky-500 cursor-pointer shrink-0"
                      />
                      <span>Send 16:9 Branded Photo + Inline "✨ WATCH NOW ✔️" to Telegram</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-300">
                      <input
                        type="checkbox"
                        checked={quickEpSendInAppNotif}
                        onChange={(e) => setQuickEpSendInAppNotif(e.target.checked)}
                        className="w-5 h-5 rounded accent-emerald-500 cursor-pointer shrink-0"
                      />
                      <span>Also send In-App Notification Bell Alert</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={isPushingQuickEp}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0088cc] to-sky-500 hover:brightness-110 text-white text-sm sm:text-xs font-black shadow-md transition-all cursor-pointer"
                  >
                    {isPushingQuickEp ? 'Publishing...' : '⚡ Add Episode & Auto-Post'}
                  </button>
                </div>
              </form>

            </>
            )}

            {/* TAB: ADMIN-ONLY SUBTITLES MANAGER (.SRT / .MD.SRT & HUGGING FACE URLS) */}
            {activeTab === 'subtitles' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-gradient-to-r from-sky-500/15 via-black/40 to-transparent border border-sky-400/30 space-y-1.5">
                  <div className="flex items-center gap-2 text-white font-black text-xs">
                    <Captions className="w-4 h-4 text-sky-400" />
                    <span>Admin Subtitle Manager (.SRT / .MD.SRT &amp; Hugging Face Direct URLs)</span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Attach <strong>.srt</strong>, <strong>.md.srt</strong> (e.g. Hugging Face <code className="text-sky-300">resolve/main/...md.srt?download=true</code>), or <strong>.vtt</strong> subtitle tracks to any drama or episode. Audience viewers only see the Subtitle bar on titles where tracks exist—upload buttons remain strictly Admin-only.
                  </p>
                </div>

                {subSaveFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold border ${
                      subSaveFeedback.type === 'success'
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                        : 'bg-red-500/20 border-red-500/40 text-red-200'
                    }`}
                  >
                    {subSaveFeedback.message}
                  </div>
                )}

                <form onSubmit={handleSaveAdminSubtitle} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Select Drama / Movie
                      </label>
                      <select
                        value={subTargetDramaId}
                        onChange={(e) => setSubTargetDramaId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-xs outline-none focus:border-sky-400"
                      >
                        {localDramas.map((d) => (
                          <option key={`sub-opt-${d.id}`} value={d.id}>
                            {d.title} ({d.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Episode Number
                      </label>
                      <input
                        type="text"
                        value={subTargetEp}
                        onChange={(e) => setSubTargetEp(e.target.value)}
                        placeholder="all (or 1, 2, 3...)"
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Subtitle Language
                      </label>
                      <select
                        value={subLangCode}
                        onChange={(e) => setSubLangCode(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.06] backdrop-blur-md border border-white/10 text-white text-xs outline-none focus:border-sky-400"
                      >
                        {Object.entries(ADMIN_SUB_LANG_META).map(([code, meta]) => (
                          <option key={`sub-lang-${code}`} value={code}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                      Hugging Face / Direct .SRT or .MD.SRT URL
                    </label>
                    <input
                      type="url"
                      value={subUrlInput}
                      onChange={(e) => {
                        setSubUrlInput(e.target.value);
                        if (e.target.value.trim()) setSubUploadPreview(null);
                      }}
                      placeholder="https://huggingface.co/datasets/asiaflixprime/dramas/resolve/main/series_subtitles_hindi_english_mix.md.srt?download=true"
                      className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs font-mono outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-black text-amber-200 cursor-pointer flex items-center gap-1.5 transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Local .SRT / .MD.SRT / .VTT</span>
                      <input
                        type="file"
                        accept=".srt,.vtt,.md.srt,.txt"
                        onChange={handleAdminSubFileSelect}
                        className="hidden"
                      />
                    </label>

                    {subUploadPreview && (
                      <span className="text-[11px] font-bold text-emerald-300">
                        ✅ {subUploadPreview.fileName} ({subUploadPreview.cueCount} cues parsed)
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white text-xs font-black shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save &amp; Publish Subtitle Track Live</span>
                  </button>
                </form>

                {/* Active Admin Subtitle Overrides List */}
                {subTargetDramaId && (adminSubOverrides[subTargetDramaId]?.length || 0) > 0 && (
                  <div className="p-3 sm:p-4 rounded-xl bg-white/[0.02] border border-white/10 space-y-2">
                    <div className="text-xs font-black text-white">
                      Attached Admin Subtitles for Selected Title
                    </div>
                    <div className="space-y-1.5">
                      {(adminSubOverrides[subTargetDramaId] || []).map((entry) => (
                        <div
                          key={`${entry.code}-${entry.epNum}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-black text-sky-300">{entry.label}</span>
                            <span className="text-zinc-400 mx-2">•</span>
                            <span className="font-bold text-amber-200">
                              {entry.epNum === 'all' ? 'All Episodes / Movie' : `Episode ${entry.epNum}`}
                            </span>
                            <p className="text-[10px] text-zinc-500 truncate mt-0.5 font-mono">
                              {entry.url.startsWith('data:') ? 'Uploaded Local Subtitle File (Embedded)' : entry.url}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveAdminSubtitle(subTargetDramaId, entry.code, entry.epNum)}
                            className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition-all shrink-0 cursor-pointer"
                            title="Remove Subtitle Track"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ASIAFLIX PRIME DUBBER WORKSTATION (.WAV + REAL SPOKEN HINDI TTS + TELEGRAM UPLOADER) */}
                <div className="p-3 sm:p-4 rounded-xl bg-gradient-to-br from-[#e50914]/15 via-black/45 to-[#ff7a00]/10 border border-[#ff1e56]/35 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-white font-black text-xs sm:text-sm">
                      <Mic className="w-4 h-4 text-[#ff2a85] shrink-0" />
                      <span>🎙️ AsiaFlix Prime Dubber</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#ff1e56]/20 text-pink-200 border border-[#ff1e56]/40">
                      ⚡ 64x Turbo • 16-Character Engine • AD/FD/HD&#123;ep&#125;
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Load any <strong>.SRT / .VTT</strong> file or URL, strip <code className="text-zinc-200">[SFX]</code> tags, run <strong>64x Turbo</strong> translation &amp; neural synthesis across <strong>16 distinct character voices</strong>, export 16-bit <code className="text-amber-300">.wav</code>, and upload straight to your Telegram Bot for instant <code className="text-emerald-300">AD&#123;ep&#125;</code> / <code className="text-sky-300">FD&#123;ep&#125;</code> / <code className="text-pink-300">HD&#123;ep&#125;</code> Sheet links.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Series / Movie
                      </label>
                      <select
                        value={dubGenDramaId}
                        onChange={(e) => {
                          setDubGenDramaId(e.target.value);
                          const src = findSubtitleSourceForEpisode(e.target.value, dubGenEpNum);
                          setDubGenSubSource(src);
                          setDubGenFetchUrlInput(src);
                          setDubGenCues([]);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.06] border border-white/10 text-white text-xs outline-none focus:border-[#ff1e56]"
                      >
                        {localDramas.map((d) => (
                          <option key={`dubgen-${d.id}`} value={d.id} className="bg-[#0b0d17] text-white">
                            {d.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Episode Number
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={dubGenEpNum}
                        onChange={(e) => {
                          setDubGenEpNum(e.target.value);
                          const src = findSubtitleSourceForEpisode(dubGenDramaId, e.target.value);
                          setDubGenSubSource(src);
                          setDubGenFetchUrlInput(src);
                          setDubGenCues([]);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#ff1e56]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Dub Language
                      </label>
                      <select
                        value={dubGenTargetLang}
                        onChange={(e) => setDubGenTargetLang(e.target.value as 'hinglish' | 'hi' | 'en')}
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.06] border border-white/10 text-white text-xs outline-none focus:border-[#ff1e56]"
                      >
                        <option value="hinglish" className="bg-[#0b0d17] text-white">🇮🇳 Hinglish (Natural Mix)</option>
                        <option value="hi" className="bg-[#0b0d17] text-white">🇮🇳 Hindi (Pure)</option>
                        <option value="en" className="bg-[#0b0d17] text-white">🇬🇧 English (Neutral)</option>
                      </select>
                    </div>
                  </div>

                  {/* Loader 1 + 2: Upload .SRT/.VTT File & Fetch Subtitle URL */}
                  <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] font-black text-sky-200 cursor-pointer flex items-center gap-1.5 shrink-0 transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        <span>📂 Upload .SRT / .VTT</span>
                        <input
                          type="file"
                          accept=".srt,.vtt,.md.srt,.txt"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            if (!f) return;
                            const rd = new FileReader();
                            rd.onload = () => {
                              if (typeof rd.result === 'string') {
                                setDubGenSubSource(rd.result);
                                setDubGenFetchUrlInput('');
                                void handleLoadAndTranslateDubCues(rd.result, true);
                              }
                            };
                            rd.readAsText(f);
                            ev.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>

                      <input
                        type="url"
                        value={dubGenFetchUrlInput}
                        onChange={(e) => setDubGenFetchUrlInput(e.target.value)}
                        placeholder="https://huggingface.co/.../subtitle.srt"
                        className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs font-mono outline-none focus:border-sky-400"
                      />

                      <button
                        type="button"
                        disabled={isPreparingDubCues}
                        onClick={() => void handleLoadAndTranslateDubCues(dubGenFetchUrlInput.trim(), true)}
                        className="px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-black text-sky-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Fetch Subtitle URL</span>
                      </button>
                    </div>

                    {/* Loader 3: Paste Raw .SRT / .VTT Text */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                          Or Paste Raw .SRT / .VTT Captions
                        </label>
                        <button
                          type="button"
                          disabled={isPreparingDubCues}
                          onClick={() => void handleAutoTranslateLoadedDubCues()}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[10.5px] font-black text-amber-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isPreparingDubCues ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                          <span>Auto-Translate to Hinglish/Hindi</span>
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={dubGenSubSource}
                        onChange={(e) => setDubGenSubSource(e.target.value)}
                        placeholder="Paste raw .srt or .vtt content (or subtitle URL) here..."
                        className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs font-mono outline-none focus:border-[#ff1e56]"
                      />
                    </div>
                  </div>

                  {/* Live Cues Preview & Character Resampling Table with Per-Line Spoken MP3 Preview */}
                  {dubGenCues.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-black text-emerald-300">
                          🎬 {dubGenCues.length} Spoken Cues Loaded (16-Character Cast • [SFX] stripped)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDubGenCues((prev) =>
                                prev.map((c, idx) => ({
                                  ...c,
                                  persona: assignDubberPersonaForLine(c.spokenText, c.translatedText, idx),
                                }))
                              );
                            }}
                            className="px-2 py-1 rounded-md bg-pink-500/20 hover:bg-pink-500/35 border border-pink-400/40 text-[10px] font-black text-pink-200 cursor-pointer"
                          >
                            🎭 Re-Assign 16 Voices
                          </button>
                          <span className="text-zinc-400 hidden sm:inline">Edit lines or switch voice before export</span>
                        </div>
                      </div>
                      <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                        {dubGenCues.slice(0, 120).map((cue) => (
                          <div
                            key={cue.id}
                            className="p-2 rounded-lg bg-white/[0.04] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-2 text-xs"
                          >
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                                #{cue.index} ({Math.floor(cue.start / 60)}:{String(Math.floor(cue.start % 60)).padStart(2, '0')})
                              </span>
                              <select
                                value={cue.persona}
                                onChange={(ev) => {
                                  const nextPersona = ev.target.value as ProfileId;
                                  setDubGenCues((prev) =>
                                    prev.map((c) => (c.id === cue.id ? { ...c, persona: nextPersona } : c))
                                  );
                                }}
                                className="px-2 py-1 rounded bg-[#0b0d17] border border-white/15 text-[10px] font-bold text-pink-200 outline-none max-w-[165px]"
                              >
                                {DUBBER_16_PERSONAS.map((pid) => {
                                  const p = CHARACTER_PROFILES[pid];
                                  return (
                                    <option key={pid} value={pid}>
                                      {p.label} ({p.gender} • {p.baseRate.toFixed(2)}x)
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                            <input
                              type="text"
                              value={cue.translatedText}
                              onChange={(ev) => {
                                const val = ev.target.value;
                                setDubGenCues((prev) =>
                                  prev.map((c) => (c.id === cue.id ? { ...c, translatedText: val } : c))
                                );
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded bg-black/50 border border-white/10 text-white text-xs outline-none focus:border-[#ff1e56]"
                            />
                            <button
                              type="button"
                              disabled={previewingCueId === cue.id}
                              onClick={() => void handleSpeakPreviewDubCue(cue)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[10.5px] font-black text-emerald-200 flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {previewingCueId === cue.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              <span>Speak</span>
                            </button>
                          </div>
                        ))}
                        {dubGenCues.length > 120 && (
                          <p className="text-[10.5px] text-zinc-400 text-center py-1">
                            Showing first 120 cues in preview table (all {dubGenCues.length} cues will be synthesized into WAV).
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {dubGenError && (
                    <div className="p-2.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-bold">
                      ❌ {dubGenError}
                    </div>
                  )}

                  {(isGeneratingDubWav || isPreparingDubCues) && dubGenProgress && (
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-200">
                        <span className="truncate">{dubGenProgress.stage}</span>
                        <span className="shrink-0 tabular-nums">
                          {dubGenProgress.completed}/{dubGenProgress.total}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#e50914] to-[#ff7a00] transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.round((dubGenProgress.completed / Math.max(1, dubGenProgress.total)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isGeneratingDubWav || isPreparingDubCues}
                      onClick={() => void handleGenerateEpisodeDubWav(false)}
                      className="flex-1 min-w-[210px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-600 hover:to-pink-600 text-white text-xs font-black shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingDubWav ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>
                        {isGeneratingDubWav
                          ? 'Synthesizing 16-Voice Verified .WAV...'
                          : '⚡ Generate Master Audio (16-Voice .WAV)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isGeneratingDubWav || isPreparingDubCues}
                      onClick={() => void handleGenerateEpisodeDubWav(true)}
                      className="flex-1 min-w-[220px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-black shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingDubWav ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                      <span>⚡ Direct Generate Dub (No Translate • Keep Script As-Is)</span>
                    </button>

                    {(isGeneratingDubWav || isPreparingDubCues) && (
                      <button
                        type="button"
                        onClick={() => dubGenAbortRef.current?.abort()}
                        className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-red-600/80 border border-white/15 text-xs font-black text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {dubGenResult && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-emerald-200">
                        <span>
                          ✅ Ready: {dubGenResult.fileName} ({dubGenResult.sizeMb} MB)
                        </span>
                        <span className="text-[10.5px] font-bold text-emerald-300">
                          {dubGenResult.synthesizedCues}/{dubGenResult.totalCues} cues • {Math.round(dubGenResult.durationSec)}s
                        </span>
                      </div>
                      <audio controls src={dubGenResult.url} className="w-full h-9" />
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={dubGenResult.url}
                          download={dubGenResult.fileName}
                          className="flex-1 min-w-[180px] py-2 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          <span>📥 Download Master .WAV</span>
                        </a>
                        <button
                          type="button"
                          disabled={isUploadingDubTg}
                          onClick={() => void handleUploadDubWavToTelegram()}
                          className="flex-1 min-w-[180px] py-2 px-4 rounded-xl bg-[#0088cc] hover:bg-[#0099e6] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {isUploadingDubTg ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>{isUploadingDubTg ? 'Uploading to Telegram Bot...' : '☁️ Upload to Telegram Bot'}</span>
                        </button>
                      </div>

                      {dubTgUploadResult && (
                        <div className="p-2.5 rounded-xl bg-black/55 border border-sky-400/35 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-black text-sky-200">
                            <span>✅ Telegram Audio Hosted ({dubTgUploadResult.sizeMb} MB)</span>
                            {dubTgUploadResult.exceedsGetFile20Mb && (
                              <span className="text-amber-300">⚠️ Over 20MB Telegram getFile proxy limit</span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {(['AD', 'FD', 'HD'] as const).map((prefix) => {
                              const tagText = `${prefix}${dubGenResult.epNum} = ${dubTgUploadResult.streamUrl}`;
                              const isCopied = dubCopiedTag === prefix;
                              return (
                                <button
                                  key={prefix}
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tagText).catch(() => {});
                                    setDubCopiedTag(prefix);
                                    setTimeout(() => setDubCopiedTag((p) => (p === prefix ? null : p)), 2200);
                                  }}
                                  className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                >
                                  <div className="min-w-0">
                                    <span className="block text-[11px] font-black text-white">
                                      Copy {prefix}{dubGenResult.epNum} Tag
                                    </span>
                                    <span className="block text-[9.5px] font-mono text-zinc-400 truncate">
                                      {tagText}
                                    </span>
                                  </div>
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: BROADCAST NOTIFICATIONS & TELEGRAM GROUP MESSAGE CONTROLLER */}
            {activeTab === 'broadcast' && (
              <div className="space-y-4">
                {/* 0. In-App Telegram Group Message Controller */}
                <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-[#0088cc]/15 via-white/[0.05] to-[#ff1e56]/10 backdrop-blur-xl border border-[#0088cc]/40 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                        <Send className="w-4 h-4 text-sky-400" />
                        <span>📢 Telegram Group Message Controller (Official Groups)</span>
                      </h4>
                      <p className="text-[11px] text-zinc-300 mt-0.5">
                        Send new 16:9 poster announcements or custom HTML posts, toggle Auto-Broadcast, and edit, pin, or delete sent group messages right here.
                      </p>
                    </div>
                    {isOwnerRole && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          setTgControllerFeedback(null);
                          const { token } = getResolvedStreamReleaseDestination(botDraft);
                          const hookRes = await setupTelegramWebhook(token);
                          setTgControllerFeedback({
                            type: hookRes.ok ? 'success' : 'error',
                            message: hookRes.ok
                              ? `✅ Built-in webhook bound directly to ${hookRes.webhookUrl} (${hookRes.boundCount || 1} bot active — zero external server required).`
                              : `⚠️ Webhook bind failed: ${hookRes.error || 'Ensure TELEGRAM_BOT_TOKEN is configured in server environment secrets.'}`,
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] font-black text-white cursor-pointer transition-all"
                      >
                        🔗 Bind Bot Webhook
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !autoBroadcastTg;
                          setAutoBroadcastTg(next);
                          setAutoBroadcastTelegramEnabled(next);
                          setTgControllerFeedback({
                            type: 'success',
                            message: next
                              ? '✅ Auto-Broadcast New Releases turned ON for Official Release Groups.'
                              : '⏸ Auto-Broadcast New Releases paused.',
                          });
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black border cursor-pointer shrink-0 transition-all ${
                          autoBroadcastTg
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-white/[0.07] border-white/15 text-zinc-300'
                        }`}
                      >
                        {autoBroadcastTg ? '🟢 Auto-Broadcast: ON' : '⚪ Auto-Broadcast: OFF'}
                      </button>
                    </div>
                    )}
                  </div>

                  {tgControllerFeedback && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-bold border ${
                        tgControllerFeedback.type === 'success'
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-red-500/20 border-red-400/40 text-red-200'
                      }`}
                    >
                      {tgControllerFeedback.message}
                    </div>
                  )}

                  {/* One-Click Cloud-Synced Sheet Telegram Link Visibility Toggle (Owner Only) */}
                  {isOwnerRole && (() => {
                    const isSheetTgHidden = adDraft.hideTelegramSeriesLinks !== false;
                    return (
                      <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <span className="text-[11px] font-black text-white block">
                            🔒 Hide Sheet Telegram Links (Series &amp; Movies)
                          </span>
                          <span className="text-[10px] text-zinc-400 block">
                            Google Sheet ke series/movie Telegram links users ko hide ya show karein (Live Supabase sync).
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextHidden = !isSheetTgHidden;
                            const nextConfig: AdConfig = {
                              ...adDraft,
                              hideTelegramSeriesLinks: nextHidden,
                            };
                            setAdDraft(nextConfig);
                            const res = onUpdateAdConfig
                              ? await onUpdateAdConfig(nextConfig)
                              : await saveAdConfigToSupabase(nextConfig);
                            if (res.success) {
                              setTgControllerFeedback({
                                type: 'success',
                                message: nextHidden
                                  ? '🔒 Sheet Telegram Links HIDDEN — Users ko series/movies par Telegram buttons nahi dikhenge.'
                                  : '👁️ Sheet Telegram Links VISIBLE — Users ko series/movies par Telegram buttons dikhenge.',
                              });
                            } else {
                              setTgControllerFeedback({
                                type: 'error',
                                message: `❌ Failed saving toggle: ${res.error || 'Unknown error'}`,
                              });
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black border cursor-pointer shrink-0 transition-all flex items-center gap-1.5 ${
                            isSheetTgHidden
                              ? 'bg-red-500/20 border-red-400/50 text-red-200 hover:bg-red-500/30'
                              : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                          }`}
                        >
                          {isSheetTgHidden ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>HIDDEN (Users ko nahi dikhenge)</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>VISIBLE (Users ko dikhenge)</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })()}

                  {/* Official Channel Target Selector */}
                  <div className="p-3 rounded-xl bg-white/[0.04] border border-sky-400/25 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-sky-200 mb-1">
                        🎯 Target Channel(s)
                      </label>
                      <select
                        value={tgTargetScope}
                        onChange={(e) => setTgTargetScope(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-[#0b0d17] border border-sky-400/35 text-sm sm:text-[11px] font-bold text-white outline-none"
                      >
                        <option value="ALL_OFFICIAL">
                          AsiaFlix Official Channels ({OFFICIAL_TELEGRAM_CHANNEL_HANDLE} + Backup)
                        </option>
                        <option value={OFFICIAL_MAIN_CHANNEL_ID}>
                          AsiaFlix Main Channel ({OFFICIAL_TELEGRAM_CHANNEL_HANDLE} • {OFFICIAL_MAIN_CHANNEL_ID})
                        </option>
                        <option value={OFFICIAL_STREAM_GROUP_ID}>
                          AsiaFlix Backup Channel ({OFFICIAL_STREAM_GROUP_ID})
                        </option>
                        {isOwnerRole && (
                          <option value="CUSTOM">
                            Custom Config ({botDraft.streamReleaseChatId || DEFAULT_STREAM_RELEASE_ID})
                          </option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Simple 3-Field Branded Series Release Poster With Live Episode Verification (Full Catalog) */}
                  {(() => {
                    const isStreamCapableSeries = (d: DramaItem) =>
                      Boolean(
                        (d.movieStreamLink && /^https?:\/\//i.test(d.movieStreamLink)) ||
                          (d.moviePixelDrainUrl && /^https?:\/\//i.test(d.moviePixelDrainUrl)) ||
                          (d.movieTeraBoxUrl && /^https?:\/\//i.test(d.movieTeraBoxUrl)) ||
                          (d.movieFileNextUrl && /^https?:\/\//i.test(d.movieFileNextUrl)) ||
                          (d.movieFanDubStreamLink && /^https?:\/\//i.test(d.movieFanDubStreamLink)) ||
                          (d.movieEngSubStreamLink && /^https?:\/\//i.test(d.movieEngSubStreamLink)) ||
                          (d.episodes || []).some(
                            (ep) =>
                              (ep.streamLink && /^https?:\/\//i.test(ep.streamLink)) ||
                              (ep.pixelDrainUrl && /^https?:\/\//i.test(ep.pixelDrainUrl)) ||
                              (ep.teraBoxUrl && /^https?:\/\//i.test(ep.teraBoxUrl)) ||
                              (ep.fileNextUrl && /^https?:\/\//i.test(ep.fileNextUrl)) ||
                              (ep.hindiFanDubStreamLink && /^https?:\/\//i.test(ep.hindiFanDubStreamLink)) ||
                              (ep.engSubStreamLink && /^https?:\/\//i.test(ep.engSubStreamLink))
                          )
                      );
                    const streamSeriesList = localDramas.filter(isStreamCapableSeries);
                    const nonStreamSeriesList = localDramas.filter((d) => !isStreamCapableSeries(d));
                    const baseControllerDramas =
                      tgControllerStreamFilter === 'all'
                        ? localDramas
                        : tgControllerStreamFilter === 'stream'
                        ? streamSeriesList
                        : nonStreamSeriesList;
                    const searchNeedle = tgControllerSeriesSearch.trim().toLowerCase();
                    const filteredControllerDramas = searchNeedle
                      ? baseControllerDramas.filter(
                          (d) =>
                            d.title.toLowerCase().includes(searchNeedle) ||
                            (d.category || '').toLowerCase().includes(searchNeedle) ||
                            String(d.releaseYear || '').includes(searchNeedle)
                        )
                      : baseControllerDramas;
                    const activeControllerId = filteredControllerDramas.some((d) => d.id === selectedControllerSeriesId)
                      ? selectedControllerSeriesId
                      : filteredControllerDramas[0]?.id || '';
                    const selectedControllerDrama =
                      filteredControllerDramas.find((d) => d.id === activeControllerId) ||
                      localDramas.find((d) => d.id === activeControllerId) ||
                      null;
                    const isValidHttp = (u?: string) => Boolean(u && /^https?:\/\//i.test(u.trim()));
                    const selectedHasStream = Boolean(
                      selectedControllerDrama &&
                        (isValidHttp(selectedControllerDrama.movieStreamLink) ||
                          isValidHttp(selectedControllerDrama.movieFanDubStreamLink) ||
                          isValidHttp(selectedControllerDrama.movieEngSubStreamLink) ||
                          selectedControllerDrama.episodes?.some(
                            (ep) =>
                              isValidHttp(ep.streamLink) ||
                              isValidHttp(ep.hindiFanDubStreamLink) ||
                              isValidHttp(ep.engSubStreamLink)
                          ))
                    );
                    const selectedHasPixelDrain = Boolean(
                      selectedControllerDrama &&
                        (isValidHttp(selectedControllerDrama.moviePixelDrainUrl) ||
                          selectedControllerDrama.episodes?.some((ep) => isValidHttp(ep.pixelDrainUrl)))
                    );
                    const selectedHasTeraBox = Boolean(
                      selectedControllerDrama &&
                        (isValidHttp(selectedControllerDrama.movieTeraBoxUrl) ||
                          selectedControllerDrama.episodes?.some((ep) => isValidHttp(ep.teraBoxUrl)))
                    );
                    const selectedHasFileNext = Boolean(
                      selectedControllerDrama &&
                        (isValidHttp(selectedControllerDrama.movieFileNextUrl) ||
                          selectedControllerDrama.episodes?.some((ep) => isValidHttp(ep.fileNextUrl)))
                    );
                    const effHasStream = tgControllerMultiHosts.autoAll ? selectedHasStream : tgControllerMultiHosts.stream;
                    const effHasPixelDrain = tgControllerMultiHosts.autoAll ? selectedHasPixelDrain : tgControllerMultiHosts.pixeldrain;
                    const effHasTeraBox = tgControllerMultiHosts.autoAll ? selectedHasTeraBox : tgControllerMultiHosts.terabox;
                    const effHasFileNext = tgControllerMultiHosts.autoAll ? selectedHasFileNext : tgControllerMultiHosts.filenext;
                    const previewParts: string[] = [];
                    if (effHasStream) previewParts.push('Stream');
                    if (effHasPixelDrain) previewParts.push('PixelDrain');
                    if (effHasTeraBox) previewParts.push('TeraBox');
                    if (effHasFileNext) previewParts.push('FileNext');
                    const effectiveIsPixelDrainPost = effHasPixelDrain && !effHasStream;

                    return (
                  <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-amber-300">
                        🎬 Drop 16:9 Release Card to{' '}
                        {tgTargetScope === 'ALL_OFFICIAL'
                          ? 'All Official Groups/Channels'
                          : getEffectiveTelegramTargets(tgTargetScope)}
                      </span>
                      <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setTgControllerStreamFilter('all');
                            const firstAny = localDramas[0];
                            if (firstAny) {
                              setSelectedControllerSeriesId(firstAny.id);
                              setTgControllerEpInput(
                                firstAny.isMovie
                                  ? 'Full Movie'
                                  : String(firstAny.episodes?.length || 1)
                              );
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg text-[11px] sm:text-[10px] font-black transition-all cursor-pointer ${
                            tgControllerStreamFilter === 'all'
                              ? 'bg-[#e50914] text-white shadow-sm'
                              : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                          }`}
                        >
                          🌐 All Series ({localDramas.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTgControllerStreamFilter('stream');
                            const firstStream = streamSeriesList[0];
                            if (firstStream) {
                              setSelectedControllerSeriesId(firstStream.id);
                              setTgControllerEpInput(
                                firstStream.isMovie
                                  ? 'Full Movie'
                                  : String(firstStream.episodes?.length || 1)
                              );
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg text-xs sm:text-[10px] font-black transition-all cursor-pointer ${
                            tgControllerStreamFilter === 'stream'
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                          }`}
                        >
                          📡 Stream ({streamSeriesList.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTgControllerStreamFilter('non_stream');
                            const firstNonStream = nonStreamSeriesList[0];
                            if (firstNonStream) {
                              setSelectedControllerSeriesId(firstNonStream.id);
                              setTgControllerEpInput(
                                firstNonStream.isMovie
                                  ? 'Full Movie'
                                  : String(firstNonStream.episodes?.length || 1)
                              );
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg text-xs sm:text-[10px] font-black transition-all cursor-pointer ${
                            tgControllerStreamFilter === 'non_stream'
                              ? 'bg-amber-500 text-black shadow-sm'
                              : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                          }`}
                        >
                          🎬 Non-Stream ({nonStreamSeriesList.length})
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3 sm:top-2.5 pointer-events-none" />
                        <input
                          type="text"
                          value={tgControllerSeriesSearch}
                          onChange={(e) => setTgControllerSeriesSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (filteredControllerDramas[0]) {
                                setSelectedControllerSeriesId(filteredControllerDramas[0].id);
                              }
                            }
                          }}
                          placeholder={`Quick search across all ${baseControllerDramas.length} series...`}
                          className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 sm:py-1.5 rounded-xl bg-black/50 border border-white/15 text-sm sm:text-xs text-white outline-none focus:border-amber-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (filteredControllerDramas[0]) {
                            setSelectedControllerSeriesId(filteredControllerDramas[0].id);
                          }
                        }}
                        className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Search</span>
                      </button>
                      {tgControllerSeriesSearch.trim() !== '' && (
                        <button
                          type="button"
                          onClick={() => setTgControllerSeriesSearch('')}
                          className="min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-zinc-200 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={activeControllerId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedControllerSeriesId(nextId);
                          const nextDrama = filteredControllerDramas.find((d) => d.id === nextId);
                          if (nextDrama?.isMovie) {
                            setTgControllerEpInput('Full Movie');
                          } else if (nextDrama?.episodes?.length) {
                            setTgControllerEpInput(String(nextDrama.episodes.length));
                          }
                        }}
                        aria-label="Select Series"
                        className="sm:col-span-2 w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/15 text-sm sm:text-xs font-bold text-white outline-none"
                      >
                        {filteredControllerDramas.length === 0 ? (
                          <option value="" className="bg-[#0b0d17] text-zinc-400">
                            No series matching search
                          </option>
                        ) : (
                          filteredControllerDramas.map((d) => (
                            <option key={`tg-ctrl-${d.id}`} value={d.id} className="bg-[#0b0d17] text-white">
                              {d.title} ({d.releaseYear || 2026}) — {d.defaultAudio}
                            </option>
                          ))
                        )}
                      </select>

                      <input
                        type="text"
                        value={tgControllerEpInput}
                        onChange={(e) => setTgControllerEpInput(e.target.value)}
                        placeholder="Ep (e.g. 2, 2-5, Full Movie, Complete)"
                        aria-label="Episode Number or Range"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/15 text-sm sm:text-xs font-bold text-white outline-none focus:border-amber-400"
                      />

                      <select
                        value={tgControllerAudio}
                        onChange={(e) => setTgControllerAudio(e.target.value as AudioType)}
                        aria-label="Select Audio"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/15 text-sm sm:text-xs font-bold text-white outline-none"
                      >
                        <option value="Hindi Dubbed" className="bg-[#0b0d17] text-white">
                          🇮🇳 Hindi Dubbed
                        </option>
                        <option value="Hindi Fan Dubbed" className="bg-[#0b0d17] text-white">
                          🎙️ Hinglish Fan Dubbed
                        </option>
                        <option value="Original / Eng Sub" className="bg-[#0b0d17] text-white">
                          🌐 Original / Eng Sub
                        </option>
                      </select>
                    </div>

                    {/* Telegram Release Multi-Host Format Toggles */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mr-1">
                          Card Format:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTgControllerPostMode('auto');
                            setTgControllerMultiHosts({
                              autoAll: true,
                              stream: selectedHasStream,
                              pixeldrain: selectedHasPixelDrain,
                              terabox: selectedHasTeraBox,
                              filenext: selectedHasFileNext,
                            });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer ${
                            tgControllerMultiHosts.autoAll
                              ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white border-cyan-300/60 shadow'
                              : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/[0.12]'
                          }`}
                        >
                          ✨ Auto-Detect All
                        </button>
                        {([
                          { key: 'stream', label: '🎬 In-App Stream', detected: selectedHasStream, activeCls: 'bg-[#e50914] text-white border-red-400/60' },
                          { key: 'pixeldrain', label: '🔥 PixelDrain', detected: selectedHasPixelDrain, activeCls: 'bg-gradient-to-r from-[#ff2d20] to-[#ff6b35] text-white border-orange-300/60' },
                          { key: 'terabox', label: '☁️ TeraBox', detected: selectedHasTeraBox, activeCls: 'bg-sky-600 text-white border-sky-300/60' },
                          { key: 'filenext', label: '📂 FileNext', detected: selectedHasFileNext, activeCls: 'bg-emerald-600 text-white border-emerald-300/60' },
                        ] as const).map((item) => {
                          const isActive = tgControllerMultiHosts.autoAll
                            ? item.detected
                            : tgControllerMultiHosts[item.key];
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() =>
                                setTgControllerMultiHosts((prev) => {
                                  const base = prev.autoAll
                                    ? {
                                        stream: selectedHasStream,
                                        pixeldrain: selectedHasPixelDrain,
                                        terabox: selectedHasTeraBox,
                                        filenext: selectedHasFileNext,
                                      }
                                    : {
                                        stream: prev.stream,
                                        pixeldrain: prev.pixeldrain,
                                        terabox: prev.terabox,
                                        filenext: prev.filenext,
                                      };
                                  return {
                                    ...base,
                                    autoAll: false,
                                    [item.key]: !base[item.key],
                                  };
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer ${
                                isActive
                                  ? `${item.activeCls} shadow`
                                  : 'bg-white/[0.05] text-zinc-400 border-white/10 hover:bg-white/[0.12]'
                              }`}
                            >
                              {item.label}
                              {item.detected ? ' •' : ''}
                            </button>
                          );
                        })}
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/40 border border-white/10 text-[10px] font-bold text-emerald-300">
                        <span>Will send:</span>
                        <span className="text-white">
                          {previewParts.length > 0 ? previewParts.join(' + ') : 'In-App Watch Fallback'}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isSendingSeriesCard || !activeControllerId}
                        onClick={async () => {
                          const target =
                            filteredControllerDramas.find((d) => d.id === activeControllerId) ||
                            localDramas.find((d) => d.id === activeControllerId);
                          if (!target) return;
                          setTgControllerFeedback(null);

                          const rawEpInput = tgControllerEpInput.trim();
                          const lowEpInput = rawEpInput.toLowerCase();
                          const isFilmMode = Boolean(target.isMovie) || lowEpInput.includes('movie');
                          const isCompleteMode = lowEpInput.includes('complete');
                          const rangeMatch = rawEpInput.match(/^(\d+)\s*[-–to]+\s*(\d+)$/i);
                          const singleEpMatch = rawEpInput.match(/(\d+)/);

                          const isHttpLink = (u?: string) => Boolean(u && /^https?:\/\//i.test(u.trim()));
                          const epHasAnyDownload = (ep: (typeof target.episodes)[number]) =>
                            isHttpLink(ep.fileNextUrl) ||
                            isHttpLink(ep.teraBoxUrl) ||
                            isHttpLink(ep.pixelDrainUrl) ||
                            isHttpLink(ep.downloadLinks?.q1080) ||
                            isHttpLink(ep.downloadLinks?.q720) ||
                            isHttpLink(ep.downloadLinks?.q480);

                          const epMatchesAudioTrack = (ep: (typeof target.episodes)[number]) => {
                            if (tgControllerAudio === 'Hindi Fan Dubbed' || tgControllerAudio === 'Fan Dubbed') {
                              return ep.audio === 'Hindi Fan Dubbed' || ep.audio === 'Fan Dubbed';
                            }
                            return ep.audio === tgControllerAudio;
                          };

                          const checkEpisodeHasPlayableStream = (epNumToCheck: number): boolean => {
                            const matchingEps = target.episodes.filter((ep) => {
                              const n =
                                typeof ep.episodeNumber === 'number'
                                  ? ep.episodeNumber
                                  : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
                              return n === epNumToCheck;
                            });
                            if (matchingEps.length === 0) return false;
                            return matchingEps.some((ep) => {
                              if (tgControllerAudio === 'Hindi Dubbed') {
                                return isHttpLink(ep.streamLink) || isHttpLink(ep.hindiCustomAudioLink);
                              }
                              if (tgControllerAudio === 'Hindi Fan Dubbed' || tgControllerAudio === 'Fan Dubbed') {
                                return (
                                  isHttpLink(ep.hindiFanDubStreamLink) ||
                                  (epMatchesAudioTrack(ep) &&
                                    (isHttpLink(ep.fanDubCustomAudioLink) || isHttpLink(ep.streamLink)))
                                );
                              }
                              return isHttpLink(ep.engSubStreamLink) || isHttpLink(ep.origCustomAudioLink);
                            });
                          };

                          const checkEpisodeHasAudioStream = (epNumToCheck: number): boolean => {
                            const matchingEps = target.episodes.filter((ep) => {
                              const n =
                                typeof ep.episodeNumber === 'number'
                                  ? ep.episodeNumber
                                  : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
                              return n === epNumToCheck;
                            });
                            if (matchingEps.length === 0) return false;
                            return matchingEps.some((ep) => {
                              if (checkEpisodeHasPlayableStream(epNumToCheck)) return true;
                              return epMatchesAudioTrack(ep) && epHasAnyDownload(ep);
                            });
                          };

                          const checkEpisodeHasHost = (
                            epNumToCheck: number,
                            field: 'pixelDrainUrl' | 'teraBoxUrl' | 'fileNextUrl'
                          ): boolean => {
                            return target.episodes.some((ep) => {
                              const n =
                                typeof ep.episodeNumber === 'number'
                                  ? ep.episodeNumber
                                  : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
                              return n === epNumToCheck && epMatchesAudioTrack(ep) && isHttpLink(ep[field]);
                            });
                          };

                          let isVerifiedAvailable = false;
                          let resolvedDeepLinkEp: number | string = 1;
                          let selectionHasPlayableStream = false;
                          let selectionHasPixelDrain = false;
                          let selectionHasTeraBox = false;
                          let selectionHasFileNext = false;

                          const movieHasHostLinks =
                            isHttpLink(target.movieFileNextUrl) ||
                            isHttpLink(target.movieTeraBoxUrl) ||
                            isHttpLink(target.moviePixelDrainUrl) ||
                            isHttpLink(target.movieDownloadLinks?.q1080) ||
                            isHttpLink(target.movieDownloadLinks?.q720) ||
                            isHttpLink(target.movieDownloadLinks?.q480);

                          if (isFilmMode) {
                            const directMovieStreamUrl =
                              tgControllerAudio === 'Hindi Dubbed'
                                ? target.movieStreamLink
                                : tgControllerAudio === 'Hindi Fan Dubbed' || tgControllerAudio === 'Fan Dubbed'
                                ? target.movieFanDubStreamLink
                                : target.movieEngSubStreamLink;
                            selectionHasPlayableStream =
                              isHttpLink(directMovieStreamUrl) || checkEpisodeHasPlayableStream(1);
                            selectionHasPixelDrain =
                              isHttpLink(target.moviePixelDrainUrl) || checkEpisodeHasHost(1, 'pixelDrainUrl');
                            selectionHasTeraBox =
                              isHttpLink(target.movieTeraBoxUrl) || checkEpisodeHasHost(1, 'teraBoxUrl');
                            selectionHasFileNext =
                              isHttpLink(target.movieFileNextUrl) || checkEpisodeHasHost(1, 'fileNextUrl');
                            isVerifiedAvailable =
                              selectionHasPlayableStream ||
                              movieHasHostLinks ||
                              checkEpisodeHasAudioStream(1);
                            resolvedDeepLinkEp = 1;
                          } else if (isCompleteMode) {
                            const epNums = target.episodes
                              .map((ep) =>
                                typeof ep.episodeNumber === 'number'
                                  ? ep.episodeNumber
                                  : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10)
                              )
                              .filter((n) => n > 0);
                            selectionHasPlayableStream = epNums.some((n) => checkEpisodeHasPlayableStream(n));
                            selectionHasPixelDrain =
                              isHttpLink(target.moviePixelDrainUrl) ||
                              epNums.some((n) => checkEpisodeHasHost(n, 'pixelDrainUrl'));
                            selectionHasTeraBox =
                              isHttpLink(target.movieTeraBoxUrl) ||
                              epNums.some((n) => checkEpisodeHasHost(n, 'teraBoxUrl'));
                            selectionHasFileNext =
                              isHttpLink(target.movieFileNextUrl) ||
                              epNums.some((n) => checkEpisodeHasHost(n, 'fileNextUrl'));
                            isVerifiedAvailable =
                              epNums.some((n) => checkEpisodeHasAudioStream(n)) ||
                              selectionHasPixelDrain ||
                              selectionHasTeraBox ||
                              selectionHasFileNext ||
                              movieHasHostLinks;
                            resolvedDeepLinkEp = 1;
                          } else if (rangeMatch) {
                            const startEp = Math.max(1, parseInt(rangeMatch[1], 10));
                            const endEp = Math.max(startEp, parseInt(rangeMatch[2], 10));
                            let allPresent = true;
                            for (let eNum = startEp; eNum <= endEp; eNum++) {
                              if (!checkEpisodeHasAudioStream(eNum)) {
                                allPresent = false;
                                break;
                              }
                              if (checkEpisodeHasPlayableStream(eNum)) selectionHasPlayableStream = true;
                              if (checkEpisodeHasHost(eNum, 'pixelDrainUrl')) selectionHasPixelDrain = true;
                              if (checkEpisodeHasHost(eNum, 'teraBoxUrl')) selectionHasTeraBox = true;
                              if (checkEpisodeHasHost(eNum, 'fileNextUrl')) selectionHasFileNext = true;
                            }
                            isVerifiedAvailable = allPresent;
                            resolvedDeepLinkEp = startEp;
                          } else if (singleEpMatch) {
                            const targetEpNum = Math.max(1, parseInt(singleEpMatch[1], 10));
                            isVerifiedAvailable = checkEpisodeHasAudioStream(targetEpNum);
                            selectionHasPlayableStream = checkEpisodeHasPlayableStream(targetEpNum);
                            selectionHasPixelDrain = checkEpisodeHasHost(targetEpNum, 'pixelDrainUrl');
                            selectionHasTeraBox = checkEpisodeHasHost(targetEpNum, 'teraBoxUrl');
                            selectionHasFileNext = checkEpisodeHasHost(targetEpNum, 'fileNextUrl');
                            resolvedDeepLinkEp = targetEpNum;
                          }

                          if (!isVerifiedAvailable) {
                            setTgControllerFeedback({
                              type: 'error',
                              message:
                                '❌ Episode not added in this audio yet! Add a Stream, FileNext, TeraBox, or PixelDrain link first.',
                            });
                            return;
                          }

                          const usePixelDrainTemplate =
                            tgControllerPostMode === 'pixeldrain' ||
                            (tgControllerPostMode === 'auto' && selectionHasPixelDrain);

                          setIsSendingSeriesCard(true);
                          const { token, chatId } = getResolvedStreamReleaseDestination(botDraft);
                          const destToken = token;
                          const destChat =
                            tgTargetScope === 'CUSTOM'
                              ? chatId || `${OFFICIAL_STREAM_GROUP_ID},${OFFICIAL_MAIN_CHANNEL_ID}`
                              : getEffectiveTelegramTargets(tgTargetScope);
                          if (!destChat) {
                            setTgControllerFeedback({
                              type: 'error',
                              message: '❌ No official Telegram destination chat ID configured.',
                            });
                            setIsSendingSeriesCard(false);
                            return;
                          }
                          const slug = createDramaSlug(target);
                          const watchUrl = `${window.location.origin}${getDramaWatchPath(
                            target,
                            isFilmMode ? null : isCompleteMode ? null : resolvedDeepLinkEp
                          )}`;
                          const totalEps = target.totalEpisodes || target.episodes.length || 1;
                          const poster16x9 =
                            target.thumbnailUrl ||
                            (target as { groupPostImage?: string }).groupPostImage ||
                            target.groupPostUrl ||
                            (!rangeMatch && !isFilmMode && !isCompleteMode && singleEpMatch
                              ? target.episodeThumbnails?.[parseInt(singleEpMatch[1], 10)]
                              : undefined) ||
                            target.heroBanner2 ||
                            target.heroBanner ||
                            target.backdrop ||
                            target.poster;

                          const firstMatchedEp = (() => {
                            const trackEps = target.episodes.filter((ep) => epMatchesAudioTrack(ep));
                            const pool = trackEps.length > 0 ? trackEps : target.episodes;
                            if (isFilmMode) return pool[0] || null;
                            const targetNum = typeof resolvedDeepLinkEp === 'number'
                              ? resolvedDeepLinkEp
                              : parseInt(String(resolvedDeepLinkEp).match(/(\d+)/)?.[1] || '1', 10);
                            return (
                              pool.find((ep) => {
                                const n =
                                  typeof ep.episodeNumber === 'number'
                                    ? ep.episodeNumber
                                    : parseInt(String(ep.episodeNumber).match(/(\d+)/)?.[1] || '0', 10);
                                return n === targetNum;
                              }) || pool[0] || null
                            );
                          })();
                          const resolvedPxUrl =
                            (isFilmMode ? target.moviePixelDrainUrl : undefined) || firstMatchedEp?.pixelDrainUrl || undefined;
                          const resolvedTbUrl =
                            (isFilmMode ? target.movieTeraBoxUrl : undefined) || firstMatchedEp?.teraBoxUrl || undefined;
                          const resolvedFnUrl =
                            (isFilmMode ? target.movieFileNextUrl : undefined) || firstMatchedEp?.fileNextUrl || undefined;
                          const finalHasStream = tgControllerMultiHosts.autoAll
                            ? selectionHasPlayableStream
                            : tgControllerMultiHosts.stream && selectionHasPlayableStream;
                          const finalHasPixelDrain = tgControllerMultiHosts.autoAll
                            ? Boolean(resolvedPxUrl || selectionHasPixelDrain)
                            : tgControllerMultiHosts.pixeldrain;
                          const finalHasTeraBox = tgControllerMultiHosts.autoAll
                            ? Boolean(resolvedTbUrl || selectionHasTeraBox)
                            : tgControllerMultiHosts.terabox;
                          const finalHasFileNext = tgControllerMultiHosts.autoAll
                            ? Boolean(resolvedFnUrl || selectionHasFileNext)
                            : tgControllerMultiHosts.filenext;

                          const res = await sendVegaStyleTelegramReleasePost(destToken, destChat, {
                            title: target.title,
                            episodeNumber: isFilmMode ? undefined : resolvedDeepLinkEp,
                            episodeRangeLabel: isFilmMode
                              ? undefined
                              : isCompleteMode
                              ? 'Complete'
                              : rawEpInput || String(resolvedDeepLinkEp),
                            isCompleteSeries: isCompleteMode,
                            totalEpisodesCount: totalEps,
                            seasonNumber: target.seasonNumber || 1,
                            releaseYear: target.releaseYear || 2026,
                            genres:
                              (target.tags || [])
                                .filter((t) => t && !/dubbed|eng sub|other series|asiaflix/i.test(t.trim()))
                                .slice(0, 2)
                                .join(', ') || target.category,
                            hashtags: target.tags,
                            cast: target.cast?.length ? target.cast : target.leadCast,
                            slug,
                            ageRating: target.ageRating || 'UA 13+',
                            rating: target.rating || 9.0,
                            isMovie: isFilmMode,
                            audioLabel: tgControllerAudio,
                            statusText: isFilmMode
                              ? 'Full Movie 1080p HD'
                              : isCompleteMode || target.status === 'Completed (Full Series)'
                              ? 'Completed Series Streaming Now'
                              : target.statusText || 'Ongoing — Now Streaming in 1080p HD',
                            storyline: target.synopsis || '',
                            synopsis: target.synopsis || '',
                            imageUrl: poster16x9,
                            fallbackImageUrls: [
                              target.thumbnailUrl,
                              target.backdrop,
                              target.heroBanner,
                              target.heroBanner2,
                              target.poster,
                            ].filter((u): u is string => Boolean(u)),
                            watchUrl,
                            bottomCredit: 'AsiaFlix Prime ✦',
                            isPixelDrainPost: usePixelDrainTemplate || finalHasPixelDrain,
                            hasStream: finalHasStream,
                            hasPixelDrain: finalHasPixelDrain,
                            hasTeraBox: finalHasTeraBox,
                            hasFileNext: finalHasFileNext,
                            pixelDrainUrl: resolvedPxUrl,
                            teraBoxUrl: resolvedTbUrl,
                            fileNextUrl: resolvedFnUrl,
                          });
                          if (res.success && res.messageId) {
                            const deliveredPairs =
                              res.messageIds && res.messageIds.length > 0
                                ? res.messageIds
                                : [{ chatId: destChat, messageId: res.messageId }];
                            let updated = tgSentHistory;
                            for (const pair of deliveredPairs) {
                              if (!pair.messageId) continue;
                              updated = saveTelegramSentEntry({
                                messageId: pair.messageId,
                                chatId: pair.chatId,
                                title: `🎬 ${target.title}`,
                                text: `🎬 <b>${target.title}</b> (${target.releaseYear || 2026})\n\n${target.synopsis || ''}`,
                                photoUrl: poster16x9,
                                sentAt: Date.now(),
                              });
                            }
                            setTgSentHistory(updated);
                            setTgControllerFeedback({
                              type: 'success',
                              message: `✅ ${usePixelDrainTemplate ? 'PixelDrain Chrome Watch/Download' : '16:9 Stream'} poster card dropped to ${deliveredPairs
                                .map((p) => `${p.chatId} (#${p.messageId})`)
                                .join(', ')}!`,
                            });
                          } else {
                            setTgControllerFeedback({
                              type: 'error',
                              message: `❌ Failed sending card: ${res.error || 'Unknown error'}`,
                            });
                          }
                          setIsSendingSeriesCard(false);
                        }}
                        className="w-full sm:w-auto min-h-[48px] sm:min-h-0 px-4 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] text-white text-sm sm:text-xs font-black cursor-pointer disabled:opacity-50 shadow-[0_0_16px_rgba(229,9,20,0.4)]"
                      >
                        {isSendingSeriesCard
                          ? 'Posting 16:9 Banner...'
                          : effectiveIsPixelDrainPost
                          ? '🔥 Drop PixelDrain Card to Group'
                          : '🚀 Drop Post to Group'}
                      </button>
                    </div>
                  </div>
                    );
                  })()}

                  {/* Custom Group Post Composer (Owner Only) */}
                  {isOwnerRole && (
                  <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10 space-y-2.5">
                    <span className="text-[11px] font-black text-sky-300 block">
                      ✍️ Compose Custom Group Post ({tgTargetScope === 'ALL_OFFICIAL' ? 'All Official Channels' : getEffectiveTelegramTargets(tgTargetScope)})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={tgComposeTitle}
                        onChange={(e) => setTgComposeTitle(e.target.value)}
                        placeholder="Post Title (Bold HTML Heading)..."
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none focus:border-sky-400"
                      />
                      <input
                        type="url"
                        value={tgComposePhoto}
                        onChange={(e) => setTgComposePhoto(e.target.value)}
                        placeholder="Optional Photo / Poster URL (https://...)"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none focus:border-sky-400"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={tgComposeBody}
                      onChange={(e) => setTgComposeBody(e.target.value)}
                      placeholder="Write your announcement message (supports <b>bold</b>, <i>italic</i>, <a href='...'>links</a>)..."
                      className="w-full min-h-[84px] px-3 py-2.5 sm:py-2 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none focus:border-sky-400"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={tgComposeBtnLabel}
                        onChange={(e) => setTgComposeBtnLabel(e.target.value)}
                        placeholder="Button 1 Label (e.g. ▶ Watch Now)"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none"
                      />
                      <input
                        type="url"
                        value={tgComposeBtnUrl}
                        onChange={(e) => setTgComposeBtnUrl(e.target.value)}
                        placeholder="Button 1 URL (https://...)"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={tgComposeBtnLabel2}
                        onChange={(e) => setTgComposeBtnLabel2(e.target.value)}
                        placeholder="Button 2 Label (Optional)"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none"
                      />
                      <input
                        type="url"
                        value={tgComposeBtnUrl2}
                        onChange={(e) => setTgComposeBtnUrl2(e.target.value)}
                        placeholder="Button 2 URL (Optional)"
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl bg-white/[0.06] border border-white/12 text-sm sm:text-xs text-white outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-zinc-200 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tgComposePin}
                          onChange={(e) => setTgComposePin(e.target.checked)}
                        />
                        <span>📌 Auto-Pin Message in Group</span>
                      </label>
                      <button
                        type="button"
                        disabled={isSendingCustomTgPost || (!tgComposeTitle.trim() && !tgComposeBody.trim())}
                        onClick={async () => {
                          setIsSendingCustomTgPost(true);
                          setTgControllerFeedback(null);
                          const { token, chatId } = getResolvedStreamReleaseDestination(botDraft);
                          const chosenTarget =
                            tgTargetScope === 'CUSTOM'
                              ? chatId || OFFICIAL_STREAM_GROUP_ID
                              : getEffectiveTelegramTargets(tgTargetScope);
                          const targetChatIds = resolveReleaseTargetChatIds(chosenTarget);
                          const res = await sendCustomTelegramGroupPost({
                            title: tgComposeTitle,
                            bodyText: tgComposeBody,
                            photoUrl: tgComposePhoto,
                            buttonLabel: tgComposeBtnLabel,
                            buttonUrl: tgComposeBtnUrl,
                            buttonLabel2: tgComposeBtnLabel2,
                            buttonUrl2: tgComposeBtnUrl2,
                            chatId: targetChatIds[0] || OFFICIAL_STREAM_GROUP_ID,
                            chatIds: targetChatIds,
                            botToken: token,
                            pinAfterSend: tgComposePin,
                          });
                          setTgSentHistory(getTelegramSentHistory());
                          if (res.ok) {
                            const deliveredSummary =
                              res.messageIds && res.messageIds.length > 0
                                ? res.messageIds.map((p) => `${p.chatId} (#${p.messageId})`).join(', ')
                                : `${targetChatIds[0]} (Msg #${res.messageId})`;
                            setTgControllerFeedback({
                              type: 'success',
                              message: `✅ Custom post published to ${deliveredSummary}!`,
                            });
                            setTgComposeTitle('');
                            setTgComposeBody('');
                          } else {
                            setTgControllerFeedback({
                              type: 'error',
                              message: `❌ Send failed: ${res.error || 'Verify bot permissions & token.'}`,
                            });
                          }
                          setIsSendingCustomTgPost(false);
                        }}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                      >
                        {isSendingCustomTgPost ? 'Publishing...' : '🚀 Send Group Message'}
                      </button>
                    </div>
                  </div>
                  )}

                  {/* Sent History List with Inline Edit, Pin, Delete */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-white">
                        📜 Sent Group Messages ({tgSentHistory.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setTgSentHistory(getTelegramSentHistory())}
                        className="text-[10.5px] font-bold text-sky-300 hover:underline cursor-pointer"
                      >
                        Refresh History
                      </button>
                    </div>

                    {tgSentHistory.length === 0 ? (
                      <p className="text-[11px] text-zinc-400 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                        No managed Telegram posts tracked yet. Send a post or series card above to control live edit, pin &amp; delete here.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {tgSentHistory.map((item) => {
                          const isEditing = editingTgMessageId === item.messageId;
                          const { token } = getResolvedStreamReleaseDestination(botDraft);
                          return (
                            <div
                              key={item.id}
                              className="p-3 rounded-xl bg-white/[0.05] border border-white/10 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-white truncate">
                                    {item.pinned ? '📌 ' : ''}
                                    {item.title}
                                  </p>
                                  <p className="text-[10px] text-zinc-400 font-mono">
                                    Msg #{item.messageId} • {item.chatId} • {new Date(item.sentAt).toLocaleString()}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTgMessageId(isEditing ? null : item.messageId);
                                      setEditingTgText(item.text);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-white cursor-pointer flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await manageTelegramMessage({
                                        action: 'pin',
                                        messageId: item.messageId,
                                        chatId: item.chatId,
                                        botToken: token,
                                      });
                                      setTgSentHistory(getTelegramSentHistory());
                                      setTgControllerFeedback({
                                        type: res.ok ? 'success' : 'error',
                                        message: res.ok
                                          ? `📌 Pinned message #${item.messageId} in ${item.chatId}`
                                          : `❌ Pin failed: ${res.error}`,
                                      });
                                    }}
                                    className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[10.5px] font-bold text-amber-200 cursor-pointer"
                                  >
                                    📌 Pin
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await manageTelegramMessage({
                                        action: 'delete',
                                        messageId: item.messageId,
                                        chatId: item.chatId,
                                        botToken: token,
                                      });
                                      setTgSentHistory(getTelegramSentHistory());
                                      setTgControllerFeedback({
                                        type: res.ok ? 'success' : 'error',
                                        message: res.ok
                                          ? `🗑 Deleted message #${item.messageId} from ${item.chatId}`
                                          : `❌ Delete failed: ${res.error}`,
                                      });
                                    }}
                                    className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-400/35 cursor-pointer"
                                    title="Delete Telegram Message"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isEditing ? (
                                <div className="space-y-2 pt-1">
                                  <textarea
                                    rows={3}
                                    value={editingTgText}
                                    onChange={(e) => setEditingTgText(e.target.value)}
                                    className="w-full px-2.5 py-2 rounded-lg bg-black/45 border border-sky-400/50 text-xs text-white outline-none font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await manageTelegramMessage({
                                        action: item.photoUrl ? 'editCaption' : 'edit',
                                        messageId: item.messageId,
                                        chatId: item.chatId,
                                        text: editingTgText,
                                        botToken: token,
                                      });
                                      setTgSentHistory(getTelegramSentHistory());
                                      if (res.ok) {
                                        setEditingTgMessageId(null);
                                        setTgControllerFeedback({
                                          type: 'success',
                                          message: `✅ Live message #${item.messageId} updated in ${item.chatId}!`,
                                        });
                                      } else {
                                        setTgControllerFeedback({
                                          type: 'error',
                                          message: `❌ Edit failed: ${res.error}`,
                                        });
                                      }
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
                                  >
                                    Save Live Update
                                  </button>
                                </div>
                              ) : (
                                <p className="text-[11px] text-zinc-300 line-clamp-2 whitespace-pre-line">
                                  {item.text.replace(/<[^>]+>/g, '')}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                {/* 0C. 🤖 Bot Forwarded Videos (Code-Word Vault) Panel */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/35 via-[#0b101b] to-indigo-950/25 border border-emerald-500/35 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Lock className="w-4 h-4 text-emerald-400" />
                      <span>🤖 Bot Forwarded Videos (Code-Word Vault)</span>
                    </div>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                      Original Filenames Masked
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Forward any video, audio (<code>.mp3/.wav</code>), or public channel post to your bot. Every filename is masked into a Secret Code Word (<code>AFP-Vxxx-E01</code>) with instant 1-click Google Sheet lines (<code>Ep</code> / <code>HD</code> / <code>FD</code> / <code>AD</code>).
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <label className="inline-flex items-center gap-2 text-[11px] font-bold text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={vaultAutoReply}
                        onChange={(e) => setVaultAutoReply(e.target.checked)}
                        className="accent-emerald-500 w-3.5 h-3.5"
                      />
                      <span>Auto-Reply Masked Vault Copy &amp; Codes to Telegram Chat</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isPollingVault}
                        onClick={handlePollTelegramVault}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 disabled:opacity-60 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isPollingVault ? 'animate-spin' : ''}`} />
                        <span>{isPollingVault ? 'Checking Bot...' : 'Fetch Forwarded Bot Media'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await setupTelegramWebhook();
                          setVaultPollNotice(
                            ok
                              ? '✅ Cloud Webhook re-bound cleanly for 24/7 automatic Telegram replies.'
                              : '⚠️ Could not bind webhook from current host (try on production domain).'
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[10.5px] font-bold text-zinc-200 cursor-pointer"
                      >
                        Restore Webhook
                      </button>
                    </div>
                  </div>

                  {vaultPollNotice && (
                    <div className="p-2.5 rounded-lg bg-black/50 border border-white/10 text-[11px] font-semibold text-emerald-200">
                      {vaultPollNotice}
                    </div>
                  )}

                  {vaultInboxItems.length > 0 && (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                          Masked Vault Links ({vaultInboxItems.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setVaultInboxItems([]);
                            try {
                              localStorage.removeItem('asiaflix_tg_vault_inbox_v1');
                            } catch {}
                          }}
                          className="text-[10px] font-bold text-zinc-400 hover:text-red-300 cursor-pointer"
                        >
                          Clear Inbox
                        </button>
                      </div>
                      {vaultInboxItems.map((entry) => (
                        <div
                          key={`${entry.updateId}-${entry.vaultCode}`}
                          className="p-2.5 rounded-lg bg-black/55 border border-emerald-500/25 space-y-2"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-1.5">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-[11px] font-black">
                                🔒 {entry.vaultCode}
                              </span>
                              <span className="text-[10.5px] font-bold text-zinc-300">
                                {entry.kind} • Ep {entry.epNum} • {entry.fileSizeMb}
                              </span>
                            </div>
                            {entry.hasChannelFallback && (
                              <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300">
                                &gt;20MB Telescope CDN Ready
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { id: `${entry.updateId}-ep`, label: `Copy Ep ${entry.epNum}`, value: `Ep ${entry.epNum} = ${entry.vaultStreamUrl}` },
                              { id: `${entry.updateId}-hd`, label: `Copy HD${entry.epNum}`, value: `HD${entry.epNum} = ${entry.vaultStreamUrl}` },
                              { id: `${entry.updateId}-fd`, label: `Copy FD${entry.epNum}`, value: `FD${entry.epNum} = ${entry.vaultStreamUrl}` },
                              { id: `${entry.updateId}-ad`, label: `Copy AD${entry.epNum}`, value: `AD${entry.epNum} = ${entry.vaultStreamUrl}` },
                            ].map((btn) => (
                              <button
                                key={btn.id}
                                type="button"
                                onClick={() => void handleCopyVaultLine(btn.id, btn.value)}
                                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-emerald-600/80 border border-white/15 text-[10px] font-black text-white flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiedVaultKey === btn.id ? 'Copied!' : btn.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 1. Dual Telegram Bot Integration Card */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-[#0088cc]/15 via-black/40 to-white/[0.02] border border-[#0088cc]/30 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Send className="w-4 h-4 text-sky-400" />
                      <span>Dual-Bot Multi-Target Routing &amp; Failover</span>
                    </div>
                    <span className="text-[10px] text-sky-300 font-bold bg-[#0088cc]/20 px-2 py-0.5 rounded border border-[#0088cc]/40">
                      Strict Channel Isolation
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Episodes, Final Episodes, aur Full Movies strictly <strong>Official Public Channel ({OFFICIAL_TELEGRAM_CHANNEL_HANDLE} • {OFFICIAL_MAIN_CHANNEL_ID})</strong> aur <strong>Backup Channel ({OFFICIAL_STREAM_GROUP_ID})</strong> ko route hote hain, jabki Drama Requests, Support Tickets aur Help pings strictly <strong>{CHAT_SUPPORT_BOT_NAME} Private Admin Group ({DEFAULT_CHAT_SUPPORT_ID})</strong> ko jaate hain. Server par <code>TELEGRAM_BOT_TOKEN</code> + <code>TELEGRAM_BACKUP_BOT_TOKEN</code> multi-bot failover auto-apply hota hai.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Bot Username
                      </label>
                      <input
                        type="text"
                        value={botDraft.botUsername}
                        onChange={(e) => setBotDraft({ ...botDraft, botUsername: e.target.value.replace('@', '') })}
                        placeholder="asiaflix_request_bot"
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-white text-xs outline-none focus:border-sky-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Shared Fallback Bot Token
                      </label>
                      <input
                        type="password"
                        value={botDraft.botToken}
                        onChange={(e) => setBotDraft({ ...botDraft, botToken: e.target.value })}
                        placeholder="7123456789:ABCDef..."
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-white text-xs outline-none focus:border-sky-400 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        Default Channel / Chat ID
                      </label>
                      <input
                        type="text"
                        value={botDraft.channelId}
                        onChange={(e) => setBotDraft({ ...botDraft, channelId: e.target.value })}
                        placeholder={DEFAULT_STREAM_RELEASE_ID}
                        className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-white text-xs outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {/* Two Dedicated Bot Destination Sub-Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                          📣 Bot 1 • Stream Release
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
                          ID: {DEFAULT_STREAM_RELEASE_ID}
                        </span>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                          Stream Release Channel / Bot ID (16:9 Posters Only)
                        </label>
                        <input
                          type="text"
                          value={botDraft.streamReleaseChatId ?? DEFAULT_STREAM_RELEASE_ID}
                          onChange={(e) => setBotDraft({ ...botDraft, streamReleaseChatId: e.target.value })}
                          placeholder={DEFAULT_STREAM_RELEASE_ID}
                          className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-emerald-500/30 text-white text-xs font-mono outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-400 mb-1">
                          Dedicated Stream Bot Token (Optional)
                        </label>
                        <input
                          type="password"
                          value={botDraft.streamBotToken ?? ''}
                          onChange={(e) => setBotDraft({ ...botDraft, streamBotToken: e.target.value })}
                          placeholder="Uses shared token if blank"
                          className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-emerald-500/20 text-white text-xs font-mono outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          💬 Bot 2 • {CHAT_SUPPORT_BOT_NAME}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">
                          ID: {DEFAULT_CHAT_SUPPORT_ID}
                        </span>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-300 mb-1">
                          Chat, Requests &amp; Support ID
                        </label>
                        <input
                          type="text"
                          value={botDraft.adminSupportChatId ?? DEFAULT_CHAT_SUPPORT_ID}
                          onChange={(e) => setBotDraft({ ...botDraft, adminSupportChatId: e.target.value })}
                          placeholder={DEFAULT_CHAT_SUPPORT_ID}
                          className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-amber-500/30 text-white text-xs font-mono outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-400 mb-1">
                          Dedicated Support Bot Token (Optional)
                        </label>
                        <input
                          type="password"
                          value={botDraft.supportBotToken ?? ''}
                          onChange={(e) => setBotDraft({ ...botDraft, supportBotToken: e.target.value })}
                          placeholder="Uses shared token if blank"
                          className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-amber-500/20 text-white text-xs font-mono outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                  </div>

                  {botTestFeedback && (
                    <div className={`p-2.5 rounded-lg text-xs font-bold ${
                      botTestFeedback.type === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-red-500/20 text-red-300 border border-red-500/40'
                    }`}>
                      {botTestFeedback.message}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={handleSaveBotSettings}
                      className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-black shadow transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Dual Bot Config</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTestBotPing}
                      disabled={isTestingBot}
                      className="px-3.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-sky-300 text-xs font-bold border border-white/10 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isTestingBot ? 'Testing...' : `Ping ${CHAT_SUPPORT_BOT_NAME} (${DEFAULT_CHAT_SUPPORT_ID})`}</span>
                    </button>
                  </div>
                </div>

                {/* 1B. Auto-Post Unannounced Google Sheet Streams */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-[#e50914]/15 via-[#14151f] to-[#ff7a00]/10 border border-[#ff1e56]/30 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Megaphone className="w-4 h-4 text-[#ff7a00]" />
                      <span>📢 Auto-Post New Sheet Streams to Group</span>
                    </div>
                    <span className="text-[10px] text-amber-300 font-bold bg-[#ff7a00]/15 px-2 py-0.5 rounded border border-[#ff7a00]/30">
                      {detectUnannouncedSheetStreams(localDramas).length} unannounced streams
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Detects newly added Google Sheet episodes/movies not yet announced and publishes 16:9 poster release cards with Hindi/Eng audio details and direct App Watch links cleanly without spam.
                  </p>
                  {vegaPostLog && (
                    <div className="p-2.5 rounded-lg bg-black/50 border border-white/10 text-[11px] font-semibold text-emerald-300">
                      {vegaPostLog}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isPostingVega}
                      onClick={async () => {
                        const pending = detectUnannouncedSheetStreams(localDramas);
                        if (pending.length === 0) {
                          setVegaPostLog('✅ All current Google Sheet streams are already announced.');
                          return;
                        }
                        setIsPostingVega(true);
                        const { token, chatId } = getResolvedStreamReleaseDestination(botDraft);
                        const targetChat = chatId || OFFICIAL_STREAM_GROUP_ID;
                        let posted = 0;
                        const batch = pending.slice(0, 10);
                        for (const item of batch) {
                          setVegaPostLog(`Posting (${posted + 1}/${batch.length}): ${item.title}${item.isMovie ? ' (Full Movie)' : ` Ep ${item.epNum}`}...`);
                          const res = await sendVegaStyleTelegramReleasePost(token, targetChat, {
                            title: item.title,
                            releaseYear: item.releaseYear,
                            genres: item.genres,
                            hashtags: item.hashtags,
                            cast: item.cast,
                            slug: item.slug,
                            ageRating: item.ageRating,
                            rating: item.rating,
                            isMovie: item.isMovie,
                            episodeNumber: item.isMovie ? undefined : item.epNum,
                            totalEpisodesCount: item.totalEpisodesCount,
                            audioLabel: item.audioLabel,
                            statusText: item.statusText,
                            storyline: item.storyline,
                            imageUrl: item.imageUrl,
                            fallbackImageUrls: item.fallbackImageUrls,
                            watchUrl: item.watchUrl,
                          });
                          if (res.success) {
                            markStreamAnnounced(item.streamKey);
                            posted++;
                          } else {
                            setVegaPostLog(`⚠️ Stopped after ${posted} posts: ${res.error || 'Telegram error'}`);
                            setIsPostingVega(false);
                            return;
                          }
                        }
                        setVegaPostLog(`✅ Published ${posted} stream release cards! (${Math.max(0, pending.length - batch.length)} remaining)`);
                        setIsPostingVega(false);
                      }}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black shadow flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPostingVega ? 'Posting Release Cards...' : '📢 Auto-Post New Sheet Streams to Group'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const pending = detectUnannouncedSheetStreams(localDramas);
                        pending.forEach((p) => markStreamAnnounced(p.streamKey));
                        setVegaPostLog(`✅ Marked ${pending.length} existing Sheet streams as already announced.`);
                      }}
                      className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 text-xs font-bold cursor-pointer"
                    >
                      Mark Existing Synced
                    </button>
                  </div>
                </div>

                {/* 2. Broadcast Release Alert Form */}
                <form onSubmit={handleSendBroadcast} className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Megaphone className="w-4 h-4 text-red-400" />
                      <span>Send Instant Release Alert to Audience</span>
                    </div>
                    <span className="text-[10px] text-zinc-400 font-bold">Multi-Channel Dispatch</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                      Alert Heading / Title
                    </label>
                    <input
                      type="text"
                      required
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      placeholder="e.g. Episode 12 Hindi Dubbed Released!"
                      className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                      Alert Description / Episode Details
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={notifMessage}
                      onChange={(e) => setNotifMessage(e.target.value)}
                      placeholder="e.g. Clean 1080p FHD Hindi audio track uploaded with zero ads. Download link live on Telegram VIP..."
                      className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Telegram Button Label (Optional)
                      </label>
                      <input
                        type="text"
                        value={notifButtonText}
                        onChange={(e) => setNotifButtonText(e.target.value)}
                        placeholder="▶ Stream 1080p Episodes"
                        className="w-full px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Episode Telegram Post URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={notifButtonUrl}
                        onChange={(e) => setNotifButtonUrl(e.target.value)}
                        placeholder="https://t.me/c/3730319875/123"
                        className="w-full px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                      />
                    </div>
                  </div>

                  {/* Channels selection checkboxes */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={broadcastToTelegram}
                        onChange={(e) => setBroadcastToTelegram(e.target.checked)}
                        className="rounded border-white/20 text-[#0088cc] focus:ring-0"
                      />
                      <span className="font-bold flex items-center gap-1">
                        <Send className="w-3.5 h-3.5 text-sky-400" />
                        <span>Broadcast to Telegram Channel & Bot</span>
                      </span>
                    </label>

                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={broadcastToWebPush}
                        onChange={(e) => setBroadcastToWebPush(e.target.checked)}
                        className="rounded border-white/20 text-[#e50914] focus:ring-0"
                      />
                      <span className="font-bold flex items-center gap-1">
                        <Bell className="w-3.5 h-3.5 text-red-400" />
                        <span>Send Native Phone/PC Push</span>
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isBroadcasting}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-lg hover:shadow-[0_0_15px_rgba(229,9,20,0.6)] transition-all flex items-center justify-center gap-1.5"
                  >
                    <Megaphone className="w-4 h-4" />
                    <span>{isBroadcasting ? 'Dispatching Broadcast...' : '📢 Dispatch Broadcast to Audience'}</span>
                  </button>
                </form>

                {/* 3. Update Marquee */}
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-2">
                  <label className="block text-xs font-bold text-white">Live Top Notice Ticker</label>
                  <input
                    type="text"
                    value={marqueeDraft}
                    onChange={(e) => setMarqueeDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-white text-xs outline-none focus:border-[#e50914]"
                  />
                  <button
                    onClick={handleSaveMarquee}
                    className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold transition-all"
                  >
                    Update Top Marquee
                  </button>
                </div>
              </div>
            )}

            {/* TAB: GOOGLE SHEETS LIVE SYNC */}
            {activeTab === 'sheets' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/30 via-[#14151f] to-emerald-900/10 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Table className="w-4 h-4 text-emerald-400" />
                      <span>Primary Catalog Sheet — AsiaFlix Prime</span>
                    </div>
                    <span className="text-[10px] text-emerald-300 font-bold bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/40">
                      Primary Priority
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Primary Sheet metadata (posters, banners, synopsis, cast, and episodes) syncs 100% live across the AsiaFlix Prime portal.
                  </p>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-zinc-300">
                        Primary Catalog Endpoint (Server-Vault Locked)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value="/api/catalog-sheet (Locked via Cloudflare ASIAFLIX_SHEET_URL)"
                        className="w-full px-3 py-2.5 rounded-lg bg-black/50 border border-emerald-500/30 text-emerald-300 text-xs outline-none font-mono cursor-default select-all"
                      />
                    </div>

                    {sheetSyncFeedback && (
                      <div className={`p-3 rounded-lg text-xs font-bold ${
                        sheetSyncFeedback.type === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-red-500/20 text-red-300 border border-red-500/40'
                      }`}>
                        {sheetSyncFeedback.message}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleSaveAndSyncSheet}
                        disabled={isSyncingSheet}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                        <span>{isSyncingSheet ? 'Syncing Catalog...' : '⚡ Sync Live Catalog Now'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleBackupAllSheetPostersToVault()}
                        disabled={Boolean(vaultBackupProgress?.running)}
                        className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-lg transition-all flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {vaultBackupProgress?.running
                            ? `Mirrored ${vaultBackupProgress.completed} / ${vaultBackupProgress.total}...`
                            : '🛡️ Backup All Sheet Posters to Vault'}
                        </span>
                      </button>
                    </div>

                    {vaultBackupProgress && (
                      <div className="p-2.5 rounded-lg bg-indigo-500/15 border border-indigo-400/35 text-[11px] font-bold text-indigo-200">
                        {vaultBackupProgress.running
                          ? `⏳ Backing up external posters & banners into Supabase Vault: ${vaultBackupProgress.completed} / ${vaultBackupProgress.total} (Mirrored ${vaultBackupProgress.mirroredCount})...`
                          : vaultBackupProgress.message}
                      </div>
                    )}
                </div>

                {/* Direct 1-Click App Install Link (?install=app) & Custom .APK Download URL */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-red-950/30 via-[#14151f] to-amber-950/20 border border-red-500/30 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Link2 className="w-4 h-4 text-red-400" />
                      <span>📲 Direct App Install Link &amp; Official .APK URL</span>
                    </div>
                    <span className="text-[10px] text-amber-300 font-bold bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/40">
                      Telegram Share Ready
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Share the direct 1-click install URL on Telegram to open the app installer immediately, and optionally link your custom hosted Android <strong>.apk</strong> release file.
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={typeof window !== 'undefined' ? `${window.location.origin}/install` : 'https://asiaflixprime.pages.dev/install'}
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-sky-300 text-xs font-mono outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const directUrl = `${window.location.origin}/install`;
                        navigator.clipboard?.writeText(directUrl).catch(() => {});
                        setInstallLinkCopied(true);
                        window.setTimeout(() => setInstallLinkCopied(false), 2400);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#e50914] hover:bg-[#f6121d] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{installLinkCopied ? 'Copied!' : 'Copy /install Link'}</span>
                    </button>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <label className="block text-[11px] font-bold text-zinc-300">
                      Custom Verified HTTPS Android .APK URL (optional — leave blank for WebAPK Instant Install)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="url"
                        value={apkUrlDraft}
                        onChange={(e) => setApkUrlDraft(e.target.value)}
                        placeholder="https://github.com/.../AsiaFlix-Prime.apk"
                        className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-white text-xs font-mono outline-none focus:border-red-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw = apkUrlDraft.trim();
                          const normalized = raw.includes('huggingface.co') && /\/blob\//i.test(raw)
                            ? raw.replace(/\/blob\//i, '/resolve/')
                            : raw;
                          setApkUrlDraft(normalized);
                          onUpdateCustomApkUrl?.(normalized);
                          setApkSaveFeedback('✅ Official .APK URL saved for all Download buttons!');
                          window.setTimeout(() => setApkSaveFeedback(null), 3000);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                      >
                        Save .APK URL
                      </button>
                    </div>
                    {apkSaveFeedback && (
                      <p className="text-[11px] text-emerald-300 font-bold">{apkSaveFeedback}</p>
                    )}
                  </div>
                </div>

                {/* Two-Way Auto-Save (Website ➡️ Google Sheet Auto-Save Webhook) */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-blue-950/30 via-[#14151f] to-indigo-950/30 border border-blue-500/30 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Sparkles className="w-4 h-4 text-sky-400" />
                      <span>⚡ Two-Way Auto Sync (Website ➡️ Google Sheet Auto-Save)</span>
                    </div>
                    <span className="text-[10px] text-sky-300 font-bold bg-sky-500/20 px-2 py-0.5 rounded border border-sky-500/40">
                      100% Free Built-in Webhook
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Agar aap chahte hain ki <strong>Website ke Admin panel se aap jo bhi Drama/Movie add karein, woh apne aap aapki Google Sheet me new row ban kar save ho jaye</strong>, toh yeh 1-minute setup karein:
                  </p>

                  <div className="p-3 rounded-lg bg-black/50 border border-white/10 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sky-300">Google Apps Script Code (Sheet me paste karne ke liye):</span>
                      <button
                        type="button"
                        onClick={() => {
                          const scriptCode = `function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheets()[0];
    
    var data = {};
    if (e && e.postData && e.postData.contents) {
      try {
        data = JSON.parse(e.postData.contents);
      } catch (err) {
        data = (e && e.parameter) || {};
      }
    } else if (e && e.parameter) {
      data = e.parameter;
    }
    
    sheet.appendRow([
      data.title || "New Title",
      data.category || "K-Drama",
      data.audio || "Hindi Dubbed",
      data.poster || "",
      data.telegramUrl || "",
      data.status || "Now Streaming (Ongoing)",
      data.schedule || "16 Episodes",
      data.badge || data.audio || "Hindi Dubbed",
      "", // Notice
      "", // Trending
      ""  // Logo
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({ result: "success", title: data.title }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ result: "error", error: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
                          navigator.clipboard.writeText(scriptCode);
                          setAppsScriptFeedback('Google Apps Script Code copied to clipboard! Ab Sheet me paste karke Deploy karein. 📋');
                          setTimeout(() => setAppsScriptFeedback(null), 3500);
                        }}
                        className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-[11px] flex items-center gap-1 border border-sky-500/40 transition-all"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Apps Script Code</span>
                      </button>
                    </div>

                    <div className="space-y-1 text-[11px] text-zinc-400">
                      <p><strong className="text-white">Step 1:</strong> Apni Google Sheet kholein ➡️ Upar menu me <strong>Extensions</strong> (या विस्तार) ➡️ <strong>Apps Script</strong> par click karein.</p>
                      <p><strong className="text-white">Step 2:</strong> Jo code khule, use delete karke upar ka copied code paste karein aur upar <strong>Save (💾)</strong> dabayein.</p>
                      <p><strong className="text-white">Step 3:</strong> Upar right me <strong>Deploy</strong> ➡️ <strong>Manage deployments</strong> (ya New deployment) ➡️ Pencil icon (Edit) ➡️ Version me <strong>New version</strong> ➡️ Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong> karke <strong>Deploy</strong> karein.</p>
                      <p className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px]">
                        ⚠️ <strong>"Google hasn't verified this app" warning aaye toh:</strong> Neeche <strong>Advanced</strong> par click karein ➡️ <strong>Go to Untitled project (unsafe)</strong> par click karein ➡️ <strong>Allow</strong> kar dein.
                      </p>
                      <p><strong className="text-white">Step 4:</strong> Wahan se jo <strong>Web App URL</strong> (`/exec` wala) mile, use neeche daalkar Test Row bhejein:</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-zinc-300">
                      Google Apps Script Webhook URL (Ending with /exec)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="url"
                        value={appsScriptUrlDraft}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAppsScriptUrlDraft(val);
                          try {
                            localStorage.setItem('asiaflix_google_apps_script_url', val.trim());
                          } catch {}
                        }}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-white text-xs outline-none focus:border-sky-400 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            localStorage.setItem('asiaflix_google_apps_script_url', appsScriptUrlDraft.trim());
                          } catch {}
                          setAppsScriptFeedback('Google Apps Script URL saved! ⚡');
                          setTimeout(() => setAppsScriptFeedback(null), 3000);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-black transition-all"
                      >
                        Save URL
                      </button>
                      <button
                        type="button"
                        onClick={handleSendTestRowToSheet}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-md"
                      >
                        <span>⚡ Send Test Row Now</span>
                      </button>
                    </div>
                  </div>

                  {appsScriptFeedback && (
                    <div className="p-2.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/40 text-xs font-bold">
                      {appsScriptFeedback}
                    </div>
                  )}
                </div>

                {/* Google Sheet All Columns Guide */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-400" />
                      <span>Aapki Sheet Ke 20 Columns Ka Complete Live Guide</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        const csvHeader = "Title,Category,Audio,Poster,Telegram (Hindi),Telegram2  (Fan Dub),Telegram3 (Orig),Status,Details,Schedule,Badge,Hero Banner,Synopsis,Rating,Lead Cast,Hastags,Notice,Top Trending Spotlight,Trending Now (Top VIP Binge Picks),Logo";
                        navigator.clipboard.writeText(csvHeader);
                        setSuccessMessage('Full 20-Column CSV Header copied to clipboard!');
                        setTimeout(() => setSuccessMessage(null), 3000);
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 bg-white/[0.05] px-2 py-1 rounded cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy Full 20 Headers</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-zinc-400">
                    Aapki Google Sheet ke sabhi 20 columns website se directly connected hain. Telegram 1, 2, 3 ke alag alag audio links, Details, Schedule, Lead Cast aur Hashtags sab live portal par render hote hain:
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-emerald-400 font-bold">1. Title</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Series/Movie name with year e.g. Doctor X (2026)</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-sky-400 font-bold">2. Category</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">K-Drama, C-Drama, Asian Movie, Bollywood, J-Drama</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-red-400 font-bold">3. Audio</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Primary Audio: Hindi Dubbed, Fan Dubbed, Original</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-amber-400 font-bold">4. Poster</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Direct image URL (ibb.co, wikimedia, justwatch, etc.)</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-emerald-500/30">
                      <span className="font-mono text-emerald-400 font-bold">5. Telegram (Hindi)</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Telegram 1: Hindi Dubbed Episode/Stream post link</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-purple-500/30">
                      <span className="font-mono text-purple-400 font-bold">6. Telegram2 (Fan Dub)</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Telegram 2: Hindi Fan Dubbed stream post link</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-blue-500/30">
                      <span className="font-mono text-blue-400 font-bold">7. Telegram3 (Orig)</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Telegram 3: Original Audio + Eng Sub stream post link</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-purple-300 font-bold">8. Status</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Now Streaming Ep X, Completed (Full Series), Coming Soon</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-sky-500/30">
                      <span className="font-mono text-sky-300 font-bold">9. Details</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">16 Episodes, 1:44:00, 2:14:19, Full Movie runtime</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-amber-500/30">
                      <span className="font-mono text-amber-300 font-bold">10. Schedule</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Sat-Sat, Sat & Sun 7:00 PM (Completed ho toh blank)</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-pink-400 font-bold">11. Badge</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Hindi Dubbed, Eng Sub, Full Movie tag</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-indigo-400 font-bold">12. Hero Banner</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Put "YES" for big homepage sliding banner</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-teal-400 font-bold">13. Synopsis</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Plot and story synopsis</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-yellow-400 font-bold">14. Rating</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">IMDB/VIP Rating (e.g. 9.4)</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-pink-500/30">
                      <span className="font-mono text-pink-300 font-bold">15. Lead Cast</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Comma-separated actors: Song Joong-ki, Song Hye-kyo</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-red-500/30">
                      <span className="font-mono text-red-300 font-bold">16. Hastags</span>
                      <p className="text-[10px] text-zinc-300 mt-0.5">Space-separated tags: #Romance #Action #Kdrama</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-rose-400 font-bold">17. Notice</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Top marquee announcement ticker text</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-orange-400 font-bold">18. Top Trending Spotlight</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Spotlight featured titles list</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-orange-300 font-bold">19. Trending Now</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Top VIP binge pick titles</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="font-mono text-yellow-300 font-bold">20. Logo</span>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Custom website brand logo URL</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: DATABASE DASHBOARD & SYNC */}
            {activeTab === 'supabase' && (
              <div className="space-y-3.5">
                {/* Cloud Live Stats Card */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-white font-black text-xs">
                      <Database className="w-4 h-4 text-emerald-400" />
                      <span>Cloud Database Metrics</span>
                    </div>
                    <button
                      onClick={loadStats}
                      disabled={isLoadingStats}
                      className="text-[10px] text-zinc-400 hover:text-white flex items-center gap-1 font-mono"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingStats ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {sbStats ? (
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                        <div className="text-sm font-black text-white">{sbStats.titlesCount}</div>
                        <div className="text-[10px] font-bold text-zinc-400">Titles</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                        <div className="text-sm font-black text-sky-400">{sbStats.audiosCount}</div>
                        <div className="text-[10px] font-bold text-zinc-400">Audios</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                        <div className="text-sm font-black text-emerald-400">{sbStats.uploadsCount}</div>
                        <div className="text-[10px] font-bold text-zinc-400">Uploads</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                        <div className="text-sm font-black text-amber-400">{sbStats.notificationsCount}</div>
                        <div className="text-[10px] font-bold text-zinc-400">Alerts</div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-2 text-center text-xs text-zinc-500">Connecting to database...</div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href="https://supabase.com/dashboard"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-black shadow transition-all"
                    >
                      <span>Table Editor</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <a
                      href="https://supabase.com/dashboard"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold border border-white/10 transition-all"
                    >
                      <span>SQL Console</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* 1-Click Catalog Cloud Sync Card */}
                <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 via-red-500/5 to-transparent border border-amber-500/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                      <span>⚡ 1-Click Catalog Cloud Sync</span>
                    </h4>
                    <span className="text-[10px] text-amber-400 font-bold bg-amber-500/20 px-2 py-0.5 rounded">
                      18+ Titles
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Instantly sync all 18+ high-definition Asian dramas, audio tracks (Hindi Dubbed, Fan Dubbed, Original), and Telegram links into your cloud database.
                  </p>

                  {isSeeding && seedProgress && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-[11px] font-bold text-amber-300">
                        <span>Syncing: {seedProgress.name}</span>
                        <span>{seedProgress.current} / {seedProgress.total}</span>
                      </div>
                      <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden border border-white/10">
                        <div 
                          className="h-full bg-gradient-to-r from-amber-500 to-[#e50914] transition-all duration-300"
                          style={{ width: `${(seedProgress.current / seedProgress.total) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    onClick={handleSeedSupabase}
                    disabled={isSeeding}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#e50914] text-white text-xs font-black shadow-lg hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <span>{isSeeding ? 'Syncing Database...' : '🚀 Push Catalog to Cloud Database'}</span>
                  </button>
                </div>

                {/* Force Sync Card */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-2.5">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                    <span>Sync Live Catalog & Updates</span>
                  </h4>
                  <p className="text-xs text-zinc-400">
                    Pull newest published drama titles, audio tracks, and uploads directly into the portal.
                  </p>

                  <button
                    onClick={handleSyncClick}
                    disabled={isSyncing}
                    className="w-full py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-black transition-all flex items-center justify-center gap-2 border border-white/10"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Connecting...' : syncSuccess ? 'Sync Done!' : 'Force Sync Catalog'}</span>
                  </button>
                </div>

                {/* Supabase Permissions SQL Card */}
                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                      <span>🔑 Supabase SQL Permissions Setup</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const sql = `GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;\nGRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;\nGRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;\nGRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;`;
                        navigator.clipboard.writeText(sql);
                        setSuccessMessage('Permissions SQL copied! Supabase SQL Editor mein paste karke Run karein.');
                        setTimeout(() => setSuccessMessage(null), 3500);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-500/25 hover:bg-blue-500/40 text-blue-200 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Copy SQL
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Agar Supabase mein sync na ho, toh yeh 4 lines Supabase SQL Editor mein paste karke <strong>Run</strong> karein taaki public website ko read/write permissions mil jayein:
                  </p>
                  <pre className="p-2.5 rounded-lg bg-black/60 border border-white/5 text-[10px] text-blue-200 font-mono overflow-x-auto select-all">
{`GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;`}
                  </pre>
                </div>
              </div>
            )}

            {/* TAB: MONETIZATION & ADS MANAGER */}
            {activeTab === 'ads' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/15 via-[#181924] to-emerald-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                      <span>💰 Adsterra Monetization &amp; Ads Manager</span>
                    </h4>
                    <p className="text-[11px] text-zinc-300 mt-0.5">
                      Pre-configured with your live Adsterra <strong className="text-amber-300">728x90 Leaderboard</strong> &amp; <strong className="text-emerald-300">NativeBanner</strong> slots. Customize codes or toggle slots and publish live across all devices.
                    </p>
                  </div>

                  {/* Master 1-Click ON/OFF Switch */}
                  <button
                    type="button"
                    onClick={() => setAdDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                    className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
                      adDraft.enabled
                        ? 'bg-emerald-500 text-white shadow-[0_0_18px_rgba(16,185,129,0.5)]'
                        : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${adDraft.enabled ? 'bg-white animate-pulse' : 'bg-zinc-400'}`} />
                    <span>{adDraft.enabled ? 'Ads Status: ON (Live)' : 'Ads Status: OFF'}</span>
                  </button>
                </div>

                {/* Slot Placement Toggles */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="block text-[11px] font-black text-zinc-300 uppercase tracking-wider">
                        Ad Placement Slot Controls
                      </label>
                      <button
                        type="button"
                        onClick={() => setAdDraft({ ...DEFAULT_AD_CONFIG })}
                        className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                      >
                        Reset to Default Adsterra Codes
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-bold">
                      <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer hover:border-white/25">
                        <div>
                          <div className="text-white">Home 728x90 Banner</div>
                          <div className="text-[10px] text-zinc-400 font-normal">Below Weekend Lineup</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={adDraft.showHomeBanner}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, showHomeBanner: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#e50914] cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer hover:border-white/25">
                        <div>
                          <div className="text-white">Episode Modal 728x90 Banner</div>
                          <div className="text-[10px] text-zinc-400 font-normal">Above Audio / Episodes</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={adDraft.showModalBanner}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, showModalBanner: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#e50914] cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer hover:border-white/25">
                        <div>
                          <div className="text-white">Footer 4-Card Native Banner</div>
                          <div className="text-[10px] text-zinc-400 font-normal">Above Policy &amp; Safety</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={adDraft.showFooterNative}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, showFooterNative: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#e50914] cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-gradient-to-br from-[#e50914]/15 to-[#a855f7]/15 border border-purple-500/35 cursor-pointer hover:border-purple-400/60">
                        <div>
                          <div className="text-white">🚀 Floating &amp; Center Pop-Up Ads</div>
                          <div className="text-[10px] text-purple-300 font-normal">Spotlight &amp; Corner Widget</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={adDraft.showPopupAd !== false}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, showPopupAd: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#a855f7] cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-black/35 border border-white/10">
                      <div>
                        <div className="text-xs font-bold text-white">Pop-Up Ad Cooldown Interval (Seconds)</div>
                        <div className="text-[10px] text-zinc-400">
                          First popup triggers 8s after arrival, then repeats every {adDraft.popupIntervalSeconds || 90}s (min 15s).
                        </div>
                      </div>
                      <input
                        type="number"
                        min={15}
                        max={3600}
                        value={adDraft.popupIntervalSeconds || 90}
                        onChange={(e) =>
                          setAdDraft((prev) => ({
                            ...prev,
                            popupIntervalSeconds: Math.max(15, parseInt(e.target.value, 10) || 90),
                          }))
                        }
                        className="w-28 px-3 py-1.5 rounded-xl bg-black/60 border border-white/15 text-white font-mono text-xs text-center outline-none focus:border-purple-400"
                      />
                    </div>
                  </div>

                  {/* Pre-configured Key / Domain / Native Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Adsterra 728x90 Banner Key
                      </label>
                      <input
                        type="text"
                        value={adDraft.banner728Key}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, banner728Key: e.target.value }))}
                        placeholder="feba36fe11182be18bd172b85f043722"
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Adsterra Script Domain
                      </label>
                      <input
                        type="text"
                        value={adDraft.adDomain}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, adDomain: e.target.value }))}
                        placeholder="bancadeltempoidea.org"
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        NativeBanner Async Script URL
                      </label>
                      <input
                        type="url"
                        value={adDraft.nativeScriptSrc}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, nativeScriptSrc: e.target.value }))}
                        placeholder="https://bancadeltempoidea.org/21/bb8e0cf142cc695370f42b82967f601b"
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-xs outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        NativeBanner Container ID
                      </label>
                      <input
                        type="text"
                        value={adDraft.nativeContainerId}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, nativeContainerId: e.target.value }))}
                        placeholder="container-bb8e0cf142cc695370f42b82967f601b"
                        className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-xs outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>

                  {/* Real Video Mid-Roll Ads (VAST Tag / Direct MP4 / HLS) */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-[#e50914]/10 via-black/40 to-amber-500/10 border border-amber-500/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                          <Film className="w-4 h-4 text-amber-300" />
                          <span>🎬 Real Video Mid-Roll Ads (MP4 / VAST Tag)</span>
                        </h5>
                        <p className="text-[10.5px] text-zinc-400 mt-0.5">
                          Plays real skippable 16:9 video ads during mid-roll breaks. If blank/unconfigured, the player auto-skips silently with zero black screens.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adDraft.showVideoAds !== false}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, showVideoAds: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#e50914] cursor-pointer"
                        />
                        <span>Mid-Roll Video Ads ON</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Third-Party VAST Video Ad Tag URLs (VAST 2.0 / 3.0 XML)
                        </label>
                        <textarea
                          rows={2}
                          value={adDraft.vastTagUrl || ''}
                          onChange={(e) => setAdDraft((prev) => ({ ...prev, vastTagUrl: e.target.value }))}
                          placeholder={'https://example1.com/vast.xml\nhttps://example2.com/vast.xml'}
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400 resize-y"
                        />
                        <p className="text-[10px] text-zinc-400 mt-1">
                          Add 1 or more VAST URLs (one per line) for automatic waterfall fallback — e.g. Clickadu + HilltopAds
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Sponsor Click-Through URL (Optional Fallback)
                        </label>
                        <input
                          type="url"
                          value={adDraft.videoAdClickUrl || ''}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, videoAdClickUrl: e.target.value }))
                          }
                          placeholder="https://sponsor-landing-page.com"
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-white/10">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Default Direct Ad / Promo Page URL (Fallback if Step 1/2/3 left blank)
                        </label>
                        <input
                          type="url"
                          value={adDraft.directAdLinkUrl || ''}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, directAdLinkUrl: e.target.value }))
                          }
                          placeholder="https://your-ad-smartlink.com/..."
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-bold text-amber-200 mb-1">
                            Step 1 Real Direct Ad Link
                          </label>
                          <input
                            type="url"
                            value={adDraft.verifyDirectAdUrl1 || ''}
                            onChange={(e) =>
                              setAdDraft((prev) => ({ ...prev, verifyDirectAdUrl1: e.target.value }))
                            }
                            placeholder="https://direct-ad-step1.com/..."
                            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-[#ff1e56]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-amber-200 mb-1">
                            Step 2 Real Direct Ad Link
                          </label>
                          <input
                            type="url"
                            value={adDraft.verifyDirectAdUrl2 || ''}
                            onChange={(e) =>
                              setAdDraft((prev) => ({ ...prev, verifyDirectAdUrl2: e.target.value }))
                            }
                            placeholder="https://direct-ad-step2.com/..."
                            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-[#ff1e56]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-bold text-amber-200 mb-1">
                            Step 3 Real Direct Ad Link
                          </label>
                          <input
                            type="url"
                            value={adDraft.verifyDirectAdUrl3 || ''}
                            onChange={(e) =>
                              setAdDraft((prev) => ({ ...prev, verifyDirectAdUrl3: e.target.value }))
                            }
                            placeholder="https://direct-ad-step3.com/..."
                            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-[#ff1e56]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Popunder / Social Bar Script Code (Optional Real Gateway Monetag/Adsterra Tag)
                        </label>
                        <textarea
                          rows={2}
                          value={adDraft.popunderScriptCode || ''}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, popunderScriptCode: e.target.value }))
                          }
                          placeholder="<script type='text/javascript' src='//...'></script>"
                          className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-emerald-200 font-mono text-[11px] outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div className="rounded-xl bg-[#0a0d17]/90 border border-amber-500/25 p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-black text-amber-200">
                              Smart Click-Ad &amp; Global Popunder
                            </h4>
                            <p className="text-[10px] text-zinc-400">
                              Rotates your saved direct ad links on meaningful clicks with strict cooldown &amp; session cap. Never fires inside the video player or Admin Studio.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/50 border border-white/10 cursor-pointer">
                            <span className="text-[11px] font-bold text-zinc-200">Smart Click-Ad Engine</span>
                            <input
                              type="checkbox"
                              checked={Boolean(adDraft.smartClickAdEnabled)}
                              onChange={(e) =>
                                setAdDraft((prev) => ({ ...prev, smartClickAdEnabled: e.target.checked }))
                              }
                              className="w-4 h-4 accent-[#ff1e56] cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/50 border border-white/10 cursor-pointer">
                            <span className="text-[11px] font-bold text-zinc-200">Global Popunder Mode</span>
                            <input
                              type="checkbox"
                              checked={Boolean(adDraft.popunderGlobalMode)}
                              onChange={(e) =>
                                setAdDraft((prev) => ({ ...prev, popunderGlobalMode: e.target.checked }))
                              }
                              className="w-4 h-4 accent-[#ff1e56] cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10.5px] font-bold text-zinc-300 mb-1">
                              Click-Ad Cooldown (Seconds, 30–600)
                            </label>
                            <input
                              type="number"
                              min={30}
                              max={600}
                              value={adDraft.smartClickAdCooldownSec ?? 120}
                              onChange={(e) =>
                                setAdDraft((prev) => ({
                                  ...prev,
                                  smartClickAdCooldownSec: Math.max(30, Math.min(600, Number(e.target.value) || 120)),
                                }))
                              }
                              className="w-full px-3 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-bold text-zinc-300 mb-1">
                              Max Click-Ads Per Session (1–30)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={adDraft.smartClickAdMaxPerSession ?? 8}
                              onChange={(e) =>
                                setAdDraft((prev) => ({
                                  ...prev,
                                  smartClickAdMaxPerSession: Math.max(1, Math.min(30, Number(e.target.value) || 8)),
                                }))
                              }
                              className="w-full px-3 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white font-mono text-xs outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-3 items-start">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Direct MP4 / HLS Video Ad URLs (One URL per line)
                        </label>
                        <textarea
                          rows={2}
                          value={videoAdUrlsDraftText}
                          onChange={(e) => setVideoAdUrlsDraftText(e.target.value)}
                          placeholder="https://cdn.example.com/sponsor-ad-1.mp4"
                          className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-amber-200 font-mono text-[11px] outline-none focus:border-amber-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                          Skip Delay (Seconds)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={adDraft.videoAdSkipAfterSec ?? 5}
                          onChange={(e) =>
                            setAdDraft((prev) => ({
                              ...prev,
                              videoAdSkipAfterSec: Math.max(
                                1,
                                Math.min(30, parseInt(e.target.value, 10) || 5)
                              ),
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-white font-mono text-xs text-center outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Optional Raw HTML Paste Overrides */}
                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1.5">
                          <Code className="w-3.5 h-3.5 text-amber-400" />
                          <span>Display / Banner Ad Script (728x90 HTML / Adsterra / Custom Ad Code)</span>
                        </label>
                        {adDraft.customBannerHtml && (
                          <button
                            type="button"
                            onClick={() => setAdDraft((prev) => ({ ...prev, customBannerHtml: '' }))}
                            className="text-[10px] text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            Use Default 728x90 Key
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={adDraft.customBannerHtml}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, customBannerHtml: e.target.value }))}
                        placeholder="Leave blank to use default pre-configured 728x90 script above, OR paste raw Display/Banner HTML code here..."
                        className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-amber-200 font-mono text-[11px] outline-none focus:border-[#e50914]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1.5">
                          <Code className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Native Ad Script / Social Bar / Custom Ad Code</span>
                        </label>
                        {adDraft.customNativeHtml && (
                          <button
                            type="button"
                            onClick={() => setAdDraft((prev) => ({ ...prev, customNativeHtml: '' }))}
                            className="text-[10px] text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            Use Default NativeBanner
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        value={adDraft.customNativeHtml}
                        onChange={(e) => setAdDraft((prev) => ({ ...prev, customNativeHtml: e.target.value }))}
                        placeholder="Leave blank to use default NativeBanner async widget above, OR paste Native Ad / Social Bar / Custom Ad HTML code here..."
                        className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-emerald-300 font-mono text-[11px] outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>

                  {/* External Iframe Player Scale Controller (Global & Per-Series) */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-sky-500/10 via-black/40 to-purple-500/10 border border-sky-400/30 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="text-xs sm:text-sm font-black text-white">
                          🎛️ External Iframe Player Scale Controller
                        </h5>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Adjust desktop-to-viewport scaling for external iframe embeds (/e/, /embed/, external embed URLs). Default is 1000%.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSavingAds}
                        onClick={() => void handlePublishAdConfigDraft()}
                        className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#090b10] text-xs font-black cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {isSavingAds ? 'Saving...' : 'Save & Publish Live'}
                      </button>
                    </div>

                    {/* Global Default Scales: Separate Phone & Desktop */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* 📱 Phone / Mobile Scale */}
                      <div className="p-3 rounded-xl bg-black/60 border border-sky-400/25 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-white">
                            📱 Phone / Mobile Scale (%)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={100}
                              max={1500}
                              value={
                                adDraft.defaultPartnerIframeScaleMobilePct ??
                                adDraft.defaultPartnerIframeScalePct ??
                                1000
                              }
                              onChange={(e) => {
                                const nextVal = Math.max(
                                  100,
                                  Math.min(1500, parseInt(e.target.value, 10) || 100)
                                );
                                setAdDraft((prev) => ({
                                  ...prev,
                                  defaultPartnerIframeScaleMobilePct: nextVal,
                                }));
                              }}
                              className="w-20 px-2 py-1 rounded-lg bg-black border border-white/15 text-sky-300 font-mono text-xs text-center outline-none focus:border-sky-400"
                            />
                            <span className="text-xs font-bold text-zinc-400">%</span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={100}
                          max={1500}
                          step={10}
                          value={
                            adDraft.defaultPartnerIframeScaleMobilePct ??
                            adDraft.defaultPartnerIframeScalePct ??
                            1000
                          }
                          onChange={(e) =>
                            setAdDraft((prev) => ({
                              ...prev,
                              defaultPartnerIframeScaleMobilePct: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-sky-400 cursor-pointer"
                        />

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[100, 200, 500, 1000].map((preset) => {
                            const cur =
                              adDraft.defaultPartnerIframeScaleMobilePct ??
                              adDraft.defaultPartnerIframeScalePct ??
                              1000;
                            return (
                              <button
                                key={`mob-${preset}`}
                                type="button"
                                onClick={() =>
                                  setAdDraft((prev) => ({
                                    ...prev,
                                    defaultPartnerIframeScaleMobilePct: preset,
                                  }))
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                                  cur === preset
                                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                    : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                                }`}
                              >
                                {preset}%
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 💻 Desktop / PC Scale */}
                      <div className="p-3 rounded-xl bg-black/60 border border-amber-400/25 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-white">
                            💻 Desktop / PC Scale (%)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={100}
                              max={1500}
                              value={
                                adDraft.defaultPartnerIframeScaleDesktopPct ??
                                adDraft.defaultPartnerIframeScalePct ??
                                1000
                              }
                              onChange={(e) => {
                                const nextVal = Math.max(
                                  100,
                                  Math.min(1500, parseInt(e.target.value, 10) || 100)
                                );
                                setAdDraft((prev) => ({
                                  ...prev,
                                  defaultPartnerIframeScaleDesktopPct: nextVal,
                                }));
                              }}
                              className="w-20 px-2 py-1 rounded-lg bg-black border border-white/15 text-amber-300 font-mono text-xs text-center outline-none focus:border-amber-400"
                            />
                            <span className="text-xs font-bold text-zinc-400">%</span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={100}
                          max={1500}
                          step={10}
                          value={
                            adDraft.defaultPartnerIframeScaleDesktopPct ??
                            adDraft.defaultPartnerIframeScalePct ??
                            1000
                          }
                          onChange={(e) =>
                            setAdDraft((prev) => ({
                              ...prev,
                              defaultPartnerIframeScaleDesktopPct: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-amber-400 cursor-pointer"
                        />

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[100, 200, 500, 1000].map((preset) => {
                            const cur =
                              adDraft.defaultPartnerIframeScaleDesktopPct ??
                              adDraft.defaultPartnerIframeScalePct ??
                              1000;
                            return (
                              <button
                                key={`desk-${preset}`}
                                type="button"
                                onClick={() =>
                                  setAdDraft((prev) => ({
                                    ...prev,
                                    defaultPartnerIframeScaleDesktopPct: preset,
                                  }))
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                                  cur === preset
                                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                    : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                                }`}
                              >
                                {preset}%
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Per-Series Override Selector (Phone % + Desktop %) */}
                    <div className="p-3 rounded-xl bg-black/55 border border-white/10 space-y-3">
                      <div className="text-xs font-bold text-white">
                        Per-Series / Movie Scale Override (Phone &amp; Desktop)
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_92px_92px_auto] gap-2 items-center">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={scaleSeriesSearch}
                            onChange={(e) => setScaleSeriesSearch(e.target.value)}
                            placeholder="Filter series/movies..."
                            className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-black border border-white/10 text-xs text-white outline-none focus:border-sky-400"
                          />
                        </div>

                        <select
                          value={scaleSelectedDramaId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setScaleSelectedDramaId(id);
                            const existingLegacy = adDraft.perSeriesIframeScaleMap?.[id];
                            const existingMob = adDraft.perSeriesIframeScaleMobileMap?.[id];
                            const existingDesk = adDraft.perSeriesIframeScaleDesktopMap?.[id];
                            const mobVal =
                              existingMob ??
                              existingLegacy ??
                              adDraft.defaultPartnerIframeScaleMobilePct ??
                              adDraft.defaultPartnerIframeScalePct ??
                              1000;
                            const deskVal =
                              existingDesk ??
                              existingLegacy ??
                              adDraft.defaultPartnerIframeScaleDesktopPct ??
                              adDraft.defaultPartnerIframeScalePct ??
                              1000;
                            setScaleOverrideInputPct(existingLegacy ?? mobVal);
                            setScaleOverrideMobilePct(mobVal);
                            setScaleOverrideDesktopPct(deskVal);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-black border border-white/10 text-xs text-white outline-none focus:border-sky-400"
                        >
                          <option value="">-- Select Series / Movie --</option>
                          {dramas
                            .filter((d) =>
                              !scaleSeriesSearch.trim()
                                ? true
                                : d.title.toLowerCase().includes(scaleSeriesSearch.trim().toLowerCase())
                            )
                            .slice(0, 120)
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.title}
                              </option>
                            ))}
                        </select>

                        <input
                          type="number"
                          min={100}
                          max={1500}
                          value={scaleOverrideMobilePct}
                          onChange={(e) =>
                            setScaleOverrideMobilePct(
                              Math.max(100, Math.min(1500, parseInt(e.target.value, 10) || 100))
                            )
                          }
                          title="Phone / Mobile Scale %"
                          placeholder="Phone %"
                          className="w-full px-2 py-2 rounded-lg bg-black border border-sky-400/30 text-xs text-sky-300 font-mono text-center outline-none focus:border-sky-400"
                        />

                        <input
                          type="number"
                          min={100}
                          max={1500}
                          value={scaleOverrideDesktopPct}
                          onChange={(e) =>
                            setScaleOverrideDesktopPct(
                              Math.max(100, Math.min(1500, parseInt(e.target.value, 10) || 100))
                            )
                          }
                          title="Desktop / PC Scale %"
                          placeholder="PC %"
                          className="w-full px-2 py-2 rounded-lg bg-black border border-amber-400/30 text-xs text-amber-300 font-mono text-center outline-none focus:border-amber-400"
                        />

                        <button
                          type="button"
                          disabled={!scaleSelectedDramaId}
                          onClick={() => {
                            if (!scaleSelectedDramaId) return;
                            const clampedMob = Math.max(100, Math.min(1500, Math.round(scaleOverrideMobilePct || scaleOverrideInputPct)));
                            const clampedDesk = Math.max(100, Math.min(1500, Math.round(scaleOverrideDesktopPct || scaleOverrideInputPct)));
                            setAdDraft((prev) => ({
                              ...prev,
                              perSeriesIframeScaleMobileMap: {
                                ...(prev.perSeriesIframeScaleMobileMap || {}),
                                [scaleSelectedDramaId]: clampedMob,
                              },
                              perSeriesIframeScaleDesktopMap: {
                                ...(prev.perSeriesIframeScaleDesktopMap || {}),
                                [scaleSelectedDramaId]: clampedDesk,
                              },
                            }));
                          }}
                          className="px-3 py-2 rounded-lg bg-[#e50914] hover:bg-[#ff1e56] disabled:opacity-40 text-white text-xs font-black cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>

                      {(() => {
                        const overrideIds = Array.from(
                          new Set([
                            ...Object.keys(adDraft.perSeriesIframeScaleMap || {}),
                            ...Object.keys(adDraft.perSeriesIframeScaleMobileMap || {}),
                            ...Object.keys(adDraft.perSeriesIframeScaleDesktopMap || {}),
                          ])
                        );
                        if (overrideIds.length === 0) return null;
                        return (
                          <div className="space-y-1.5 pt-2 border-t border-white/10">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              Active Per-Series Overrides ({overrideIds.length})
                            </div>
                            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                              {overrideIds.map((dramaId) => {
                                const matchDrama = dramas.find((d) => d.id === dramaId);
                                const legacy = adDraft.perSeriesIframeScaleMap?.[dramaId];
                                const mob = adDraft.perSeriesIframeScaleMobileMap?.[dramaId] ?? legacy;
                                const desk = adDraft.perSeriesIframeScaleDesktopMap?.[dramaId] ?? legacy;
                                return (
                                  <div
                                    key={dramaId}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#12141c] border border-white/10 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="text-white font-semibold truncate">
                                      {matchDrama?.title || dramaId}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {mob !== undefined && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 font-mono text-[10px] text-sky-300 font-bold">
                                          📱 {mob}%
                                        </span>
                                      )}
                                      {desk !== undefined && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 font-mono text-[10px] text-amber-300 font-bold">
                                          💻 {desk}%
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAdDraft((prev) => {
                                            const nextLegacy = { ...(prev.perSeriesIframeScaleMap || {}) };
                                            const nextMob = { ...(prev.perSeriesIframeScaleMobileMap || {}) };
                                            const nextDesk = { ...(prev.perSeriesIframeScaleDesktopMap || {}) };
                                            delete nextLegacy[dramaId];
                                            delete nextMob[dramaId];
                                            delete nextDesk[dramaId];
                                            return {
                                              ...prev,
                                              perSeriesIframeScaleMap: nextLegacy,
                                              perSeriesIframeScaleMobileMap: nextMob,
                                              perSeriesIframeScaleDesktopMap: nextDesk,
                                            };
                                          });
                                        }}
                                        className="p-1 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                                        title="Reset to Global Default"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Dubbing Credit & Audio Watermark Manager */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 via-black/40 to-amber-500/10 border border-emerald-400/30 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="text-xs sm:text-sm font-black text-white">
                          🎙️ Dubbing Credit &amp; Audio Watermark Manager
                        </h5>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Control subtle mid-scene spoken brand watermark and per-series &ldquo;Dubbed by&rdquo; attribution synced via Supabase.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSavingAds}
                        onClick={() => void handlePublishAdConfigDraft()}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#090b10] text-xs font-black cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {isSavingAds ? 'Saving...' : 'Save & Publish Live'}
                      </button>
                    </div>

                    {/* Spoken Audio Watermark Toggle + Volume */}
                    <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-white">
                            Spoken &ldquo;This content belongs to AsiaFlix Prime&rdquo; Audio Watermark
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            Plays softly mid-scene during dubbed &amp; original video playback without pausing video.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAdDraft((prev) => ({
                              ...prev,
                              audioWatermarkEnabled: prev.audioWatermarkEnabled === false,
                            }))
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                            adDraft.audioWatermarkEnabled !== false
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                              : 'bg-zinc-800 border-white/15 text-zinc-300'
                          }`}
                        >
                          {adDraft.audioWatermarkEnabled !== false ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-300 font-semibold">Watermark Subtle Volume</span>
                          <span className="font-mono font-bold text-emerald-300">
                            {Math.round(
                              Math.max(10, Math.min(45, (adDraft.audioWatermarkVolume ?? 0.22) * 100))
                            )}
                            %
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={45}
                          step={1}
                          value={Math.round(
                            Math.max(10, Math.min(45, (adDraft.audioWatermarkVolume ?? 0.22) * 100))
                          )}
                          onChange={(e) =>
                            setAdDraft((prev) => ({
                              ...prev,
                              audioWatermarkVolume: Math.round(Number(e.target.value)) / 100,
                            }))
                          }
                          className="w-full accent-emerald-400 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Default Dubbed Credit Name */}
                    <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-2">
                      <label className="block text-xs font-bold text-white">
                        Default Dubbed Credit Name
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={adDraft.defaultDubbedByName ?? 'AsiaFlix Prime'}
                        onChange={(e) =>
                          setAdDraft((prev) => ({
                            ...prev,
                            defaultDubbedByName: e.target.value,
                          }))
                        }
                        placeholder="AsiaFlix Prime"
                        className="w-full px-3 py-2 rounded-lg bg-black/70 border border-white/15 text-xs text-white outline-none focus:border-emerald-400"
                      />
                    </div>

                    {/* Per-Series Dubbed By Override */}
                    <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-3">
                      <div className="text-xs font-bold text-white">
                        Per-Series Dubbed By Override
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={dubberSeriesSearch}
                            onChange={(e) => setDubberSeriesSearch(e.target.value)}
                            placeholder="Search series/movies..."
                            className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-black/70 border border-white/10 text-xs text-white outline-none focus:border-emerald-400"
                          />
                        </div>

                        <select
                          value={dubberSelectedDramaId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setDubberSelectedDramaId(id);
                            const existing = adDraft.perSeriesDubbedByMap?.[id];
                            setDubberOverrideInputName(
                              existing || adDraft.defaultDubbedByName || 'AsiaFlix Prime'
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/10 text-xs text-white outline-none focus:border-emerald-400"
                        >
                          <option value="">-- Select Series / Movie --</option>
                          {dramas
                            .filter((d) =>
                              !dubberSeriesSearch.trim()
                                ? true
                                : d.title.toLowerCase().includes(dubberSeriesSearch.trim().toLowerCase())
                            )
                            .slice(0, 120)
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.title}
                              </option>
                            ))}
                        </select>

                        <input
                          type="text"
                          maxLength={80}
                          value={dubberOverrideInputName}
                          onChange={(e) => setDubberOverrideInputName(e.target.value)}
                          placeholder="Custom studio/creator name..."
                          className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/10 text-xs text-emerald-200 outline-none focus:border-emerald-400"
                        />

                        <button
                          type="button"
                          disabled={!dubberSelectedDramaId || !dubberOverrideInputName.trim()}
                          onClick={() => {
                            const cleanName = dubberOverrideInputName.trim().slice(0, 80);
                            if (!dubberSelectedDramaId || !cleanName) return;
                            setAdDraft((prev) => ({
                              ...prev,
                              perSeriesDubbedByMap: {
                                ...(prev.perSeriesDubbedByMap || {}),
                                [dubberSelectedDramaId]: cleanName,
                              },
                            }));
                          }}
                          className="px-3 py-2 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 disabled:opacity-40 border border-emerald-400/40 text-emerald-100 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Add / Update Credit
                        </button>
                      </div>

                      {adDraft.perSeriesDubbedByMap &&
                        Object.keys(adDraft.perSeriesDubbedByMap).length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-white/10">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              Custom Dubbing Credits
                            </div>
                            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                              {Object.entries(adDraft.perSeriesDubbedByMap).map(([dramaId, dubberName]) => {
                                const matchDrama = dramas.find((d) => d.id === dramaId);
                                return (
                                  <div
                                    key={dramaId}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="text-white font-semibold truncate">
                                      {matchDrama?.title || dramaId}
                                    </span>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-emerald-300 font-bold truncate max-w-[180px]">
                                        🎙️ {dubberName}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAdDraft((prev) => {
                                            const nextMap = { ...(prev.perSeriesDubbedByMap || {}) };
                                            delete nextMap[dramaId];
                                            return { ...prev, perSeriesDubbedByMap: nextMap };
                                          });
                                        }}
                                        className="p-1 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                                        title="Delete / Reset to Default"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>

                  {adsSaveFeedback && (
                    <div
                      className={`p-3 rounded-xl border text-xs font-bold ${
                        adsSaveFeedback.type === 'success'
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-500/20 border-red-500/40 text-red-300'
                      }`}
                    >
                      {adsSaveFeedback.message}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSavingAds}
                    onClick={() => void handlePublishAdConfigDraft()}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs font-black shadow-[0_0_20px_rgba(229,9,20,0.4)] hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingAds ? 'Publishing to Cloud...' : '💾 Save & Publish Ads Live'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB: SECURITY & MASTER PASSWORD (OWNER ONLY) */}
            {activeTab === 'security' && isOwnerRole && (
              <div className="space-y-4">
                {/* Admin Team & Profiles Manager (Cloud-Synced __CO_ADMINS_CONFIG__) */}
                <div className="p-4 rounded-2xl bg-[#0e1018]/95 border border-red-400/25 space-y-3.5 shadow-lg">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#ff1e56]" />
                        <span>Admin Team &amp; Profiles</span>
                      </h4>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Create the matching email + password once inside <strong>Supabase → Authentication → Users</strong> so they can sign in securely.
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#e50914]/20 border border-red-400/35 text-red-200 text-[10px] font-black">
                      Owner Only
                    </span>
                  </div>

                  {/* Permanent Owner Card */}
                  <div className="p-3 rounded-xl bg-gradient-to-r from-[#e50914]/20 via-[#dc2626]/10 to-transparent border border-red-400/40 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-white">AsiaFlix Prime Official (Owner)</div>
                      <div className="text-[11px] text-zinc-300">@asiaflixprimeofficial • {OWNER_ADMIN_EMAIL}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-300/45 text-amber-200 text-[10px] font-black">
                      Full Access • Permanent
                    </span>
                  </div>

                  {/* Existing Co-Admins List */}
                  {coAdminsList.length > 0 && (
                    <div className="space-y-2">
                      {coAdminsList.map((ca) => (
                        <div
                          key={ca.id}
                          className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-black text-white">{ca.name}</span>
                              <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 text-[9.5px] font-black">
                                {ca.roleLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9.5px] font-black border ${
                                  ca.active
                                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                                    : 'bg-zinc-700/40 border-zinc-500/40 text-zinc-300'
                                }`}
                              >
                                {ca.active ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              @{ca.username} • {ca.email}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1 text-[9.5px] font-bold text-zinc-300">
                              {ca.permissions.canManageCatalog && <span className="px-1.5 py-0.5 rounded bg-white/10">Catalog</span>}
                              {ca.permissions.canManageDownloads && <span className="px-1.5 py-0.5 rounded bg-white/10">Downloads</span>}
                              {ca.permissions.canManageBanners && <span className="px-1.5 py-0.5 rounded bg-white/10">Banners</span>}
                              {ca.permissions.canManageAds && <span className="px-1.5 py-0.5 rounded bg-white/10">Ads</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCoAdminId(ca.id);
                                setCoNameInput(ca.name);
                                setCoUsernameInput(ca.username);
                                setCoEmailInput(ca.email);
                                setCoRoleInput(ca.roleLabel);
                                setCoSheetUrlInput(ca.sheetUrl || '');
                                setCoPermCatalog(ca.permissions.canManageCatalog);
                                setCoPermDownloads(ca.permissions.canManageDownloads);
                                setCoPermBanners(ca.permissions.canManageBanners);
                                setCoPermAds(ca.permissions.canManageAds);
                                setCoActiveInput(ca.active);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleCoAdminActive(ca.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-[10.5px] font-bold cursor-pointer"
                            >
                              {ca.active ? 'Pause' : 'Resume'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCoAdmin(ca.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-400/40 text-red-200 text-[10.5px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add / Edit Co-Admin Form */}
                  <form onSubmit={handleSaveCoAdminForm} className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="text-xs font-black text-zinc-200">
                      {editingCoAdminId ? 'Edit Co-Admin Profile' : '+ Add New Co-Admin'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Display Name"
                        value={coNameInput}
                        onChange={(e) => setCoNameInput(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500"
                      />
                      <input
                        type="text"
                        placeholder="@username"
                        value={coUsernameInput}
                        onChange={(e) => setCoUsernameInput(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500"
                      />
                      <input
                        type="email"
                        placeholder="Gmail Email (must match Supabase Auth)"
                        value={coEmailInput}
                        onChange={(e) => setCoEmailInput(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500"
                      />
                      <select
                        value={coRoleInput}
                        onChange={(e) => setCoRoleInput(e.target.value as CoAdminRoleLabel)}
                        className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                      >
                        <option value="Co-Admin">Co-Admin</option>
                        <option value="Moderator">Moderator</option>
                        <option value="Content Manager">Content Manager</option>
                      </select>
                    </div>
                    <input
                      type="url"
                      placeholder="Optional Co-Admin Google Sheet or Apps Script /exec URL"
                      value={coSheetUrlInput}
                      onChange={(e) => setCoSheetUrlInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-zinc-500"
                    />
                    <div className="flex flex-wrap gap-3 text-[11px] font-bold text-zinc-200 pt-1">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={coPermCatalog} onChange={(e) => setCoPermCatalog(e.target.checked)} />
                        <span>Manage Catalog</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={coPermDownloads} onChange={(e) => setCoPermDownloads(e.target.checked)} />
                        <span>Manage Downloads</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={coPermBanners} onChange={(e) => setCoPermBanners(e.target.checked)} />
                        <span>Manage Banners</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={coPermAds} onChange={(e) => setCoPermAds(e.target.checked)} />
                        <span>Manage Ads</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={coActiveInput} onChange={(e) => setCoActiveInput(e.target.checked)} />
                        <span>Active</span>
                      </label>
                    </div>
                    {coAdminFeedback && (
                      <p className={`text-[11px] font-bold ${coAdminFeedback.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                        {coAdminFeedback.msg}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={coAdminSaving}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:from-[#ff1e56] hover:to-[#e50914] text-white text-xs font-black border border-red-400/35 shadow-[0_6px_18px_rgba(229,9,20,0.45)] cursor-pointer disabled:opacity-60"
                      >
                        {coAdminSaving ? 'Saving...' : editingCoAdminId ? 'Update Co-Admin' : 'Save Co-Admin'}
                      </button>
                      {editingCoAdminId && (
                        <button
                          type="button"
                          onClick={resetCoAdminForm}
                          className="px-3 py-2 rounded-xl bg-white/10 text-zinc-200 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>
                {/* Security Overview Banner */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-amber-500/10 to-transparent border border-emerald-500/20 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    <h4 className="text-sm font-black text-white">
                      Admin Security & Access Protection
                    </h4>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Protect your AsiaFlix Prime portal from unauthorized edits. Your Master Password is encrypted using native <strong>SHA-256 cryptographic hashing</strong>. Brute-force rate limiting is actively enabled (maximum 5 attempts before 60-second lockdown).
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-[11px] font-bold">
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-center gap-2 text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>SHA-256 Encryption Active</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-center gap-2 text-amber-300">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span>Brute-force: 5 Tries / 60s Lock</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-center gap-2 text-sky-300">
                      <span className="w-2 h-2 rounded-full bg-sky-400" />
                      <span>Admin: asiaflixprime@gmail.com</span>
                    </div>
                  </div>
                </div>

                {/* Customize 4–6 Digit Quick Admin PIN (asiaflix_admin_master_pin) */}
                <div className="p-4 sm:p-5 rounded-xl bg-white/[0.05] backdrop-blur-xl border border-white/10 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#ff1e56]" />
                      <h5 className="text-xs font-black text-white">
                        Admin Studio Quick PIN (Default: 2580)
                      </h5>
                    </div>
                    <span className="text-[10px] text-zinc-400">Prompts every open</span>
                  </div>
                  <p className="text-[11px] text-zinc-300">
                    Admin Studio requires this numeric PIN every single time the console opens (no auto-unlock bypass).
                  </p>
                  {adminPinFeedback && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-bold border ${
                        adminPinFeedback.type === 'success'
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-red-500/20 border-red-400/40 text-red-200'
                      }`}
                    >
                      {adminPinFeedback.message}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={currentAdminPinInput}
                      onChange={(e) => setCurrentAdminPinInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="Current PIN (e.g. 2580)"
                      className="py-2 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white outline-none focus:border-[#ff1e56]"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={newAdminPinInput}
                      onChange={(e) => setNewAdminPinInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="New 4-8 Digit PIN"
                      className="py-2 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white outline-none focus:border-[#ff1e56]"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={confirmAdminPinInput}
                      onChange={(e) => setConfirmAdminPinInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="Confirm New PIN"
                      className="py-2 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white outline-none focus:border-[#ff1e56]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      let expected: string | null = null;
                      try {
                        expected = localStorage.getItem('asiaflix_admin_master_pin');
                      } catch {}
                      if (expected && currentAdminPinInput !== expected) {
                        setAdminPinFeedback({ type: 'error', message: 'Current Admin PIN does not match.' });
                        return;
                      }
                      if (!/^\d{4,8}$/.test(newAdminPinInput)) {
                        setAdminPinFeedback({ type: 'error', message: 'New PIN must be 4 to 8 numeric digits.' });
                        return;
                      }
                      if (newAdminPinInput !== confirmAdminPinInput) {
                        setAdminPinFeedback({ type: 'error', message: 'PIN confirmation does not match.' });
                        return;
                      }
                      try {
                        localStorage.setItem('asiaflix_admin_master_pin', newAdminPinInput);
                      } catch {}
                      setCurrentAdminPinInput('');
                      setNewAdminPinInput('');
                      setConfirmAdminPinInput('');
                      setAdminPinFeedback({
                        type: 'success',
                        message: '✅ Admin Studio Quick PIN updated securely!',
                      });
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black cursor-pointer"
                  >
                    Save New Admin Studio PIN
                  </button>
                </div>

                {/* Change Master Password Form */}
                <form onSubmit={handleChangeMasterPassword} className="p-4 sm:p-5 rounded-xl bg-white/[0.05] backdrop-blur-xl border border-white/10 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-400" />
                      <h5 className="text-xs font-black text-white">
                        Change Master Security Password / PIN
                      </h5>
                    </div>
                    <span className="text-[10px] text-zinc-400">Min 6 characters</span>
                  </div>

                  {passChangeSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
                      <Check className="w-4 h-4" />
                      <span>{passChangeSuccess}</span>
                    </div>
                  )}

                  {passChangeError && (
                    <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
                      <ShieldAlert className="w-4 h-4" />
                      <span>{passChangeError}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-zinc-300 mb-1">
                      Current Master Password / PIN *
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassInput}
                      onChange={(e) => setCurrentPassInput(e.target.value)}
                      placeholder="Enter your current password or initial PIN"
                      className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-300 mb-1">
                        New Strong Password *
                      </label>
                      <input
                        type="password"
                        required
                        value={newPassInput}
                        onChange={(e) => setNewPassInput(e.target.value)}
                        placeholder="New strong password (e.g. MySec#2026)"
                        className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                      {/* Password strength indicator */}
                      {newPassInput && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-black/60 rounded-full overflow-hidden flex gap-1">
                            <div className={`h-full flex-1 ${newPassInput.length >= 6 ? 'bg-amber-400' : 'bg-zinc-700'}`} />
                            <div className={`h-full flex-1 ${newPassInput.length >= 8 && /[A-Z]/.test(newPassInput) ? 'bg-amber-400' : 'bg-zinc-700'}`} />
                            <div className={`h-full flex-1 ${newPassInput.length >= 8 && /[0-9]/.test(newPassInput) && /[^A-Za-z0-9]/.test(newPassInput) ? 'bg-emerald-400' : 'bg-zinc-700'}`} />
                          </div>
                          <span className="text-[10px] font-bold text-zinc-400">
                            {newPassInput.length < 6 ? 'Too Short' : newPassInput.length < 9 ? 'Good' : 'Ultra Strong 🛡️'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-zinc-300 mb-1">
                        Confirm New Password *
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPassInput}
                        onChange={(e) => setConfirmPassInput(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white outline-none focus:border-[#e50914]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-lg hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Update & Encrypt Master Password</span>
                  </button>
                </form>

                {/* Session Security Card */}
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-white">Immediate Admin Lock</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      Lock this console immediately. Anyone attempting to reopen will require your Master Password.
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setIsAuthenticated(false);
                      clearPersistedAdminSession();
                      onAuthLogout?.();
                      onClose();
                    }}
                    className="px-4 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-white font-black text-xs transition-all shrink-0"
                  >
                    🔒 Lock & Exit Studio
                  </button>
                </div>
              </div>
            )}

            {/* TAB: BULK LINK & HOST MIGRATOR */}
            {activeTab === 'migrator' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-transparent border border-emerald-500/20 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-5 h-5 text-emerald-400" />
                    <h4 className="text-sm font-black text-white">
                      1-Click Bulk Host Migrator & Batch Episode Link Paster
                    </h4>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Move videos, external MP3 audio, and .SRT subtitles off HuggingFace to Cloudflare R2, Archive.org, BunnyCDN, Streamwish, Vidhide, or any custom domain in seconds. GitHub, Archive.org, and HuggingFace links auto-normalize automatically.
                  </p>
                </div>

                {/* Tool 1: Host / Prefix Find & Replace */}
                <form
                  onSubmit={handleApplyHostMigration}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div>
                      <h5 className="text-xs font-black text-white">
                        Tool 1: Host / URL Prefix Find & Replace
                      </h5>
                      <p className="text-[11px] text-zinc-400">
                        Swap broken host domains across all episodes, audio tracks, and subtitles at once.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 shrink-0">
                      {migratorMatchSummary.matchedLinks} link(s) • {migratorMatchSummary.matchedTitles} title(s)
                    </span>
                  </div>

                  {migratorFeedback && (
                    <div
                      className={`p-3 rounded-xl text-xs font-bold border ${
                        migratorFeedback.type === 'success'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-500/15 border-red-500/40 text-red-300'
                      }`}
                    >
                      {migratorFeedback.message}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Old Host / URL Prefix
                      </label>
                      <input
                        type="text"
                        value={migratorOldHost}
                        onChange={(e) => setMigratorOldHost(e.target.value)}
                        placeholder="https://huggingface.co/datasets/asiaflixprime/dramas/resolve/main/"
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/50 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        New Host / URL Prefix
                      </label>
                      <input
                        type="text"
                        value={migratorNewHost}
                        onChange={(e) => setMigratorNewHost(e.target.value)}
                        placeholder="https://cdn.yourbucket.r2.dev/dramas/"
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/50 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Target Scope
                      </label>
                      <select
                        value={migratorScope}
                        onChange={(e) => setMigratorScope(e.target.value)}
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/60 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-emerald-500"
                      >
                        <option value="all">
                          All Catalog Titles ({localDramas.length})
                        </option>
                        {localDramas.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="flex items-center gap-2.5 min-h-[44px] text-sm sm:text-xs text-zinc-300 font-semibold cursor-pointer sm:pt-4">
                      <input
                        type="checkbox"
                        checked={migratorIncludeAudio}
                        onChange={(e) => setMigratorIncludeAudio(e.target.checked)}
                        className="accent-emerald-500 w-5 h-5 sm:w-4 sm:h-4"
                      />
                      <span>Include External MP3 Links</span>
                    </label>

                    <label className="flex items-center gap-2.5 min-h-[44px] text-sm sm:text-xs text-zinc-300 font-semibold cursor-pointer sm:pt-4">
                      <input
                        type="checkbox"
                        checked={migratorIncludeSubtitles}
                        onChange={(e) => setMigratorIncludeSubtitles(e.target.checked)}
                        className="accent-emerald-500 w-5 h-5 sm:w-4 sm:h-4"
                      />
                      <span>Include .SRT / .VTT Links</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm sm:text-xs font-black shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>⚡ Replace Matching Links & Save ({migratorMatchSummary.matchedLinks})</span>
                  </button>
                </form>

                {/* Tool 2: Batch Episode URL Paster */}
                <form
                  onSubmit={handleApplyBatchEpisodes}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3"
                >
                  <div className="border-b border-white/10 pb-2.5">
                    <h5 className="text-xs font-black text-white">
                      Tool 2: Batch Episode URL Paster (1 Line = 1 Episode)
                    </h5>
                    <p className="text-[11px] text-zinc-400">
                      Paste multi-line Streamwish, Vidhide, Streamtape, Archive.org, R2 MP4, MP3 audio, or .SRT links. Supports plain lines (Ep 1, Ep 2...) or explicit "5|https://..." lines.
                    </p>
                  </div>

                  {batchFeedback && (
                    <div
                      className={`p-3 rounded-xl text-xs font-bold border ${
                        batchFeedback.type === 'success'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-500/15 border-red-500/40 text-red-300'
                      }`}
                    >
                      {batchFeedback.message}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Select Series
                      </label>
                      <select
                        value={batchTargetDramaId}
                        onChange={(e) => setBatchTargetDramaId(e.target.value)}
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/60 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-[#e50914]"
                      >
                        {localDramas.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title} ({d.episodes.length} Ep)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Audio Track
                      </label>
                      <select
                        value={batchTrack}
                        onChange={(e) =>
                          setBatchTrack(
                            e.target.value as 'Hindi Dubbed' | 'Hindi Fan Dubbed' | 'Original / Eng Sub'
                          )
                        }
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/60 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-[#e50914]"
                      >
                        <option value="Hindi Dubbed">🇮🇳 Hindi Dubbed</option>
                        <option value="Hindi Fan Dubbed">🎙️ Hindi Fan Dubbed</option>
                        <option value="Original / Eng Sub">🌐 Original / Eng Sub</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Target Field
                      </label>
                      <select
                        value={batchField}
                        onChange={(e) =>
                          setBatchField(e.target.value as 'video' | 'audio' | 'subtitle')
                        }
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-black/60 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-[#e50914]"
                      >
                        <option value="video">🎬 Video Stream / Embed URL</option>
                        <option value="audio">🎧 External MP3 Audio URL</option>
                        <option value="subtitle">💬 Subtitle (.SRT / .VTT) URL</option>
                      </select>
                    </div>
                  </div>

                  {batchField === 'subtitle' && (
                    <div>
                      <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                        Subtitle Language Slot
                      </label>
                      <select
                        value={batchSubLangCode}
                        onChange={(e) => setBatchSubLangCode(e.target.value)}
                        className="w-full sm:w-64 min-h-[44px] py-2.5 px-3 rounded-xl bg-black/60 border border-white/10 text-sm sm:text-xs text-white outline-none focus:border-sky-500"
                      >
                        {Object.entries(ADMIN_SUB_LANG_META).map(([code, meta]) => (
                          <option key={code} value={code}>
                            {meta.label} ({code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                      Episode Links (1 line per episode: "HD1 = URL", "FD1 = URL", "OD1 = URL", "S01E01 = URL", or "EpNum|URL")
                    </label>
                    <textarea
                      rows={6}
                      value={batchUrlsText}
                      onChange={(e) => setBatchUrlsText(e.target.value)}
                      placeholder={`HD1 = https://archive.org/download/series/ep1.mp4\nFD1 = https://1024terabox.com/s/fandub1\nOD1 = https://filenext.in/orig1\n3|https://streamwish.to/e/ep3id`}
                      className="w-full p-3 rounded-xl bg-black/50 border border-white/10 text-sm sm:text-xs font-mono text-white outline-none focus:border-[#e50914]"
                    />
                  </div>

                  {batchField === 'video' && (
                    <label className="flex items-center gap-2.5 min-h-[44px] text-sm sm:text-xs text-zinc-300 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={batchAutoPostTelegram}
                        onChange={(e) => setBatchAutoPostTelegram(e.target.checked)}
                        className="accent-[#e50914] w-5 h-5 sm:w-4 sm:h-4"
                      />
                      <span>📣 Auto-post latest updated episode banner to Telegram Channel</span>
                    </label>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] py-3 rounded-xl bg-[#e50914] hover:bg-[#c80812] text-white text-sm sm:text-xs font-black shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>⚡ Apply Batch Episode Links & Save</span>
                  </button>
                </form>
              </div>
            )}

            {/* TAB: ASIAFLIX EDITS PRO VIDEO STUDIO */}
            {activeTab === 'edits' && (
              <AsiaFlixEditsStudio
                dramas={localDramas}
                customLogoUrl={customLogoUrl}
                initialMode={editsInitialMode}
                onClose={() => {
                  setEditsInitialMode('editor');
                  setActiveTab('menu');
                }}
                onSaved={() => {
                  setSuccessMessage('✅ AsiaFlix Video Edit Profile saved & applied across all players!');
                  window.setTimeout(() => setSuccessMessage(null), 3500);
                }}
              />
            )}
            {/* TAB: VOICE STUDIO (STRICTLY OWNER-ONLY, LAZY-LOADED) */}
            {activeTab === 'voice_studio' && isOwnerRole && (
              <Suspense
                fallback={
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-300 text-xs font-bold">
                    <Loader2 className="w-6 h-6 animate-spin text-[#ff1e56]" />
                    <span>Loading Voice Studio DSP Engine...</span>
                  </div>
                }
              >
                <VoiceStudioModal onClose={() => setActiveTab('menu')} />
              </Suspense>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
