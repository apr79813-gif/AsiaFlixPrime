import React, { useRef, useState, useEffect } from 'react';
import { 
  Bell, 
  Bookmark, 
  Gamepad2, 
  Headphones, 
  Film, 
  Send, 
  Search,
  Home,
  Share2,
  Check,
  Flame,
  Trophy,
  Download,
  Menu,
  MoreVertical,
  Clapperboard,
  Dices,
  BookOpen,
  RefreshCw,
  Globe,
} from 'lucide-react';
import { ParticleMode } from './SakuraCanvas';
import { VipProfile } from '../types/drama';
import { VipStats, getVipRankMeta } from '../services/vipPlayerHelper';
import { OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';
import { useAppTranslation } from '../services/i18nEngine';
import { useAppInstallEnabled } from '../services/videoEditsService';
import { NewYear2027FairyGarland, NewYear2027LogoBadge } from './NewYear2027Celebration';

interface NavbarProps {
  unreadNotifsCount: number;
  watchlistCount: number;
  sakuraEnabled: boolean;
  particleMode?: ParticleMode;
  onToggleSakura: () => void;
  onOpenNotifications: () => void;
  onOpenWatchlist: () => void;
  onOpenArcade: () => void;
  onOpenSupport: () => void;
  onOpenRequest: () => void;
  onOpenAdmin: () => void;
  isAdminAuthenticated?: boolean;
  logoUrl?: string;
  sheetSyncCount?: number;
  isSheetSyncing?: boolean;
  onRefreshSheet?: () => void;
  onOpenSearch?: () => void;
  onGoHome?: () => void;
  onOpenSearchModal?: () => void;
  vipStats?: VipStats;
  vipProfile?: VipProfile | null;
  onOpenProfile?: () => void;
  onOpenClips?: () => void;
  onOpenMusic?: () => void;
  onSurpriseMe?: () => void;
  onInstallApp?: () => void;
  onOpenAppDownloadModal?: () => void;
  isAppInstalled?: boolean;
  isInstalledApp?: boolean;
  onOpenAppMenu?: () => void;
  onOpenAsiaFlixUse?: () => void;
  onOpenAppUpdate?: () => void;
  hasAppUpdate?: boolean;
  activeAppQuickChip?: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule';
  onSelectAppQuickChip?: (chip: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule') => void;
  isUserBirthdayToday?: boolean;
  isMusicOpen?: boolean;
  isRouletteOpen?: boolean;
  onOpenLanguage?: () => void;
  activeAppTab?: 'home' | 'stream' | 'clips' | 'search' | 'watchlist' | 'profile';
  onOpenStreamTab?: () => void;
  isNewYear2027Active?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  unreadNotifsCount,
  watchlistCount,
  sakuraEnabled,
  particleMode = sakuraEnabled ? 'snow' : 'off',
  onToggleSakura,
  onOpenNotifications,
  onOpenWatchlist,
  onOpenArcade,
  onOpenSupport,
  onOpenRequest,
  onOpenAdmin,
  isAdminAuthenticated = false,
  logoUrl,
  sheetSyncCount = 202,
  isSheetSyncing = false,
  onRefreshSheet,
  onOpenSearch,
  onGoHome,
  onOpenSearchModal,
  vipStats,
  vipProfile,
  onOpenProfile,
  onOpenClips,
  onOpenMusic,
  onSurpriseMe,
  onInstallApp,
  onOpenAppDownloadModal,
  isAppInstalled = false,
  isInstalledApp = false,
  onOpenAppMenu,
  onOpenAsiaFlixUse,
  isMusicOpen = false,
  isRouletteOpen = false,
  onOpenAppUpdate,
  hasAppUpdate = false,
  activeAppQuickChip = 'all',
  onSelectAppQuickChip,
  isUserBirthdayToday = false,
  onOpenLanguage,
  activeAppTab = 'home',
  onOpenStreamTab,
  isNewYear2027Active = false,
}) => {
  const { t } = useAppTranslation();
  const appInstallEnabled = useAppInstallEnabled();
  const transparentLogoSrc = useTransparentLogo(logoUrl || OFFICIAL_WATERMARK_LOGO_URL);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showVipPopover, setShowVipPopover] = useState(false);
  const vipPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showVipPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (vipPopoverRef.current && !vipPopoverRef.current.contains(e.target as Node)) {
        setShowVipPopover(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [showVipPopover]);

  const effectiveStats: VipStats = vipStats || {
    totalMinutes: 0,
    totalSecondsCarry: 0,
    episodesCompleted: 0,
    streakDays: 0,
    lastWatchDate: '',
  };
  const vipRank = getVipRankMeta(effectiveStats.totalMinutes);

  const handleCopyPortalLink = () => {
    navigator.clipboard.writeText('https://asiaflixprime.pages.dev/');
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  const handleOpenSearchAction = onOpenSearchModal || onOpenSearch;

  const handleLogoClick = () => {
    if (onGoHome) {
      onGoHome();
    }
  };

  if (isInstalledApp) {
    const appQuickChips: Array<{
      id: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule';
      label: string;
    }> = [
      { id: 'all', label: 'All' },
      { id: 'K-Drama', label: 'K-Drama' },
      { id: 'C-Drama', label: 'C-Drama' },
      { id: 'Anime', label: '⚡ Anime' },
      { id: 'Asian Movies', label: 'Asian Movies' },
      { id: 'Hindi Dubbed', label: 'Hindi Dubbed' },
      { id: 'schedule', label: 'Schedule' },
    ];

    return (
      <header className="sticky top-0 z-50 w-full bg-[var(--glass-surface-strong)] max-md:bg-[#07080f] backdrop-blur-2xl border-b border-[var(--glass-border)] shadow-[0_8px_30px_rgba(0,0,0,0.28)]">
        {isNewYear2027Active && <NewYear2027FairyGarland />}
        {/* Main Native App Top Bar */}
        <div className="max-w-[1440px] mx-auto h-14 px-3 md:px-4 flex items-center justify-between gap-2 w-full">
          {/* Left: Official Brand Emblem + Title */}
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 min-w-0 cursor-pointer select-none group"
          >
            <div className="relative shrink-0 bg-transparent border-none shadow-none">
              <img
                src={transparentLogoSrc.startsWith('data:image/png') ? transparentLogoSrc : OFFICIAL_WATERMARK_LOGO_URL}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{
                  backgroundColor: 'transparent',
                  mixBlendMode: 'screen',
                }}
                className="h-8 sm:h-10 w-auto object-contain select-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] shrink-0 opacity-100 transition-opacity duration-150"
              />
              {isUserBirthdayToday && (
                <span className="pointer-events-none absolute -top-2 -right-1.5 text-xs animate-bounce drop-shadow">
                  🎈
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-sm sm:text-lg font-black tracking-tight text-white whitespace-nowrap group-hover:text-red-400 transition-colors">
                AsiaFlix
              </span>
              <span className="bg-[#e50914] text-white text-[8px] sm:text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded shrink-0">
                PRIME
              </span>
              {isNewYear2027Active && <NewYear2027LogoBadge />}
            </div>
          </button>

          {/* Right: Mini Avatar Chip (VIP Profile), Notifications Bell, and 3-Lines Category Drawer */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="w-8 h-8 md:w-auto md:h-9 md:pl-1.5 md:pr-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white flex items-center justify-center md:gap-1.5 transition-all cursor-pointer shrink-0"
                aria-label="Open VIP Profile"
                title={vipProfile ? `${vipProfile.name} • VIP Profile` : 'Create VIP Profile'}
              >
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#e50914] to-rose-700 flex items-center justify-center text-[11px] font-black text-white overflow-hidden shadow shrink-0">
                  {vipProfile?.avatar && (vipProfile.avatar.startsWith('data:image') || vipProfile.avatar.startsWith('http')) ? (
                    <img src={vipProfile.avatar} alt={vipProfile.name} className="w-full h-full object-cover" />
                  ) : (
                    (vipProfile?.name?.trim()?.[0] || 'A').toUpperCase()
                  )}
                </span>
                <span className="hidden md:inline text-[11px] font-extrabold max-w-[110px] truncate">
                  {vipProfile?.name || 'Account'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-8 h-8 md:w-10 md:h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Release Notifications"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#e50914] text-white text-[10px] font-black flex items-center justify-center shadow">
                  {unreadNotifsCount}
                </span>
              )}
            </button>

            {onOpenLanguage && (
              <button
                type="button"
                onClick={onOpenLanguage}
                className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-sky-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="App Language"
                title="App Language"
              >
                <Globe className="w-4 h-4" />
              </button>
            )}

            {onOpenAppMenu && (
              <button
                type="button"
                onClick={onOpenAppMenu}
                className="h-8 px-2.5 md:h-10 md:px-3 rounded-xl bg-white/[0.08] hover:bg-[#e50914] border border-white/15 hover:border-[#e50914] text-white flex items-center gap-1 transition-all cursor-pointer shadow-sm shrink-0"
                aria-label="Open App Menu"
                title="Categories & Options Menu"
              >
                <Menu className="w-4 h-4" />
                <MoreVertical className="w-3.5 h-3.5 opacity-80" />
              </button>
            )}
          </div>
        </div>

        {/* Single-Line Horizontally Scrollable Quick App Category Pills + Surprise Me */}
        {onSelectAppQuickChip && (
          <div className="max-w-[1440px] mx-auto px-4 pb-2.5 pt-0.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {appQuickChips.map((chip) => {
              const isActive = activeAppTab === 'home' && activeAppQuickChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onSelectAppQuickChip(chip.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#e50914] text-white border-[#e50914] shadow-[0_0_12px_rgba(229,9,20,0.45)]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border-white/10'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            {onOpenStreamTab && (
              <button
                type="button"
                onClick={onOpenStreamTab}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                  activeAppTab === 'stream'
                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff1e56] shadow-[0_0_14px_rgba(229,9,20,0.5)]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-rose-200 border-[#ff1e56]/30'
                }`}
              >
                📡 Stream
              </button>
            )}
            {onSurpriseMe && (
              <button
                type="button"
                onClick={onSurpriseMe}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border flex items-center gap-1.5 transition-all cursor-pointer ${
                  isRouletteOpen
                    ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                    : 'bg-white/[0.06] border-white/10 text-gray-300 hover:bg-white/[0.12] hover:text-white'
                }`}
                title="Spin VIP Drama Roulette"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Surprise Me</span>
              </button>
            )}
          </div>
        )}
      </header>
    );
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[var(--glass-surface-strong)] max-md:bg-[#07080f] backdrop-blur-2xl border-b border-[var(--glass-border)] shadow-[0_10px_30px_rgba(0,0,0,0.28)] transition-all max-w-full overflow-x-clip">
      {isNewYear2027Active && <NewYear2027FairyGarland />}
      <div className="max-w-[1600px] mx-auto px-3 md:px-4 py-2 md:py-2.5 flex items-center justify-between gap-2.5 w-full">
        {/* Brand */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <div onClick={handleLogoClick} className="flex items-center gap-1.5 sm:gap-2 group cursor-pointer select-none shrink-0">
            <div className="relative shrink-0 flex items-center justify-center bg-transparent border-none shadow-none">
              <img
                src={transparentLogoSrc.startsWith('data:image/png') ? transparentLogoSrc : OFFICIAL_WATERMARK_LOGO_URL}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
                className="h-8 sm:h-11 w-auto object-contain select-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-all shrink-0 opacity-100"
              />
              {isUserBirthdayToday && (
                <span className="pointer-events-none absolute -top-2 -right-1 text-xs animate-bounce drop-shadow">
                  🎈
                </span>
              )}
              {isAdminAuthenticated && (
                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 md:w-3 md:h-3 bg-emerald-500 rounded-full border-2 border-[#08080c]" title="Network Active" />
              )}
            </div>
            <div className="shrink-0 whitespace-nowrap flex flex-col justify-center">
              <div className="flex items-center gap-1 sm:gap-1.5 leading-none whitespace-nowrap">
                <span className="text-sm md:text-xl font-black tracking-tight text-white whitespace-nowrap group-hover:text-red-500 transition-colors">
                  AsiaFlix
                </span>
                <span className="bg-[#e50914] text-white text-[8px] md:text-[10px] font-black tracking-wider px-1.5 py-0.5 rounded shadow-sm shrink-0">
                  PRIME
                </span>
                {isNewYear2027Active && <NewYear2027LogoBadge />}
              </div>
              <p className="hidden sm:flex text-[9px] font-bold text-zinc-400 tracking-wider items-center gap-1 mt-0.5 leading-none">
                PRIVATE VIP NETWORK 🐰
              </p>
              {isAdminAuthenticated && (
                <div className="flex items-center gap-1 mt-0.5 leading-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="text-[9px] text-emerald-400 font-bold tracking-tight">VIP Network Live</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls (horizontally scrollable on narrow mobile screens, never squashed) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 py-0.5">
          {/* 1-Click Install App / Download APK Modal Trigger (Website Mode Only — ALWAYS Visible) */}
          {appInstallEnabled && (onInstallApp || onOpenAppDownloadModal) && (
            <button
              onClick={onInstallApp || onOpenAppDownloadModal}
              className="px-2.5 py-1.5 md:px-3 md:py-2 text-xs md:text-[13px] font-extrabold rounded-xl bg-emerald-500/20 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/45 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.25)]"
              title="Install AsiaFlix Prime App to Home Screen"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>📲 Install App</span>
            </button>
          )}

          {/* VIP Binge Level & Daily Streak Badge */}
          <div className="shrink-0" ref={vipPopoverRef}>
            <button
              onClick={() => setShowVipPopover((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 md:py-2 rounded-xl bg-gradient-to-r ${vipRank.gradientClass} border text-xs md:text-[12px] font-black transition-all shadow-[0_0_14px_rgba(245,158,11,0.2)] hover:scale-105 active:scale-95 cursor-pointer whitespace-nowrap shrink-0`}
              title="View your VIP Binge Level & Watch Streak"
            >
              <span>{vipRank.title}</span>
              <span className="opacity-60">•</span>
              <span className="flex items-center gap-0.5 text-amber-300">
                🔥 {effectiveStats.streakDays}d
              </span>
            </button>

            {showVipPopover && (
              <div className="fixed right-3 top-14 w-72 rounded-2xl bg-[#0e101c]/80 max-md:bg-[#0d101c] backdrop-blur-2xl border border-amber-400/35 shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-4 z-[60] space-y-3 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-black text-white uppercase tracking-wider">VIP Binge Profile</span>
                  </div>
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    {vipRank.title}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="text-sm font-black text-white">{effectiveStats.totalMinutes}m</div>
                    <div className="text-[10px] text-zinc-400 font-bold">Binged</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="text-sm font-black text-emerald-300">{effectiveStats.episodesCompleted}</div>
                    <div className="text-[10px] text-zinc-400 font-bold">Eps Done</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="text-sm font-black text-amber-300 flex items-center justify-center gap-0.5">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      {effectiveStats.streakDays}d
                    </div>
                    <div className="text-[10px] text-zinc-400 font-bold">Streak</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-zinc-400">
                      {vipRank.nextRankTitle ? `Next: ${vipRank.nextRankTitle}` : 'Max VIP Rank Reached!'}
                    </span>
                    <span className="text-amber-300 font-black">{vipRank.progressPct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#f59e0b] to-emerald-400 transition-all duration-500"
                      style={{ width: `${vipRank.progressPct}%` }}
                    />
                  </div>
                  {vipRank.nextRankMinutes !== null && (
                    <p className="text-[10px] text-zinc-400">
                      Watch <strong className="text-white">{Math.max(1, vipRank.nextRankMinutes - effectiveStats.totalMinutes)} more mins</strong> to level up!
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ALWAYS-VISIBLE PROMINENT HOME BUTTON (PHONE, TABLET, LAPTOP) */}
          {onGoHome && (
            <button
              onClick={onGoHome}
              className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.06] hover:bg-[#e50914] border border-white/10 text-xs md:text-[13px] font-extrabold text-white transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0 group hover:scale-105 active:scale-95"
              title="Return to Home Screen & Reset Filters"
            >
              <Home className="w-3.5 h-3.5 text-zinc-200 group-hover:text-white" />
              <span>{t('home')}</span>
            </button>
          )}

          {/* OFFICIAL HOW-TO-USE GUIDE BUTTON */}
          {onOpenAsiaFlixUse && (
            <button
              type="button"
              onClick={onOpenAsiaFlixUse}
              className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/35 text-xs md:text-[13px] font-extrabold text-sky-200 hover:text-white transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="How to Use AsiaFlix Prime App & Website"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-300" />
              <span>AsiaFlix Use</span>
            </button>
          )}

          {/* ALWAYS-VISIBLE PROMINENT SEARCH BUTTON (Desktop Web) */}
          {handleOpenSearchAction && (
            <button
              onClick={handleOpenSearchAction}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] hover:from-red-600 hover:to-pink-600 border border-red-500/40 text-xs md:text-[13px] font-extrabold text-white transition-all shadow-[0_0_15px_rgba(229,9,20,0.35)] cursor-pointer whitespace-nowrap shrink-0 hover:scale-105 active:scale-95"
              title="Quick Search Dramas, Movies, and Cast"
            >
              <Search className="w-3.5 h-3.5 text-white" />
              <span>{t('search')}</span>
            </button>
          )}

          {/* Google Sheet Live Sync Pill (Admin Only) */}
          {isAdminAuthenticated && onRefreshSheet && (
            <button
              onClick={onRefreshSheet}
              disabled={isSheetSyncing}
              className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs md:text-[13px] font-extrabold transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="Click to live-sync dramas, links, and posters from catalog"
            >
              <span className={`w-2 h-2 rounded-full ${isSheetSyncing ? 'bg-amber-400 animate-spin' : 'bg-emerald-400'}`} />
              <span>{isSheetSyncing ? 'Syncing...' : `Sheet: ${sheetSyncCount} Live`}</span>
              <span className={`text-xs ${isSheetSyncing ? 'animate-spin' : ''}`}>🔄</span>
            </button>
          )}

          {/* App Update intentionally hidden in Website Mode — Install App only */}

          {onOpenLanguage && (
            <button
              type="button"
              onClick={onOpenLanguage}
              className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs md:text-[13px] font-extrabold text-sky-300 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
              title="App Language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t('language')}</span>
            </button>
          )}

          {/* Falling Ambience Mode Cycler (Snow -> Sakura -> Embers -> Unlockable Themes -> Off) */}
          {(() => {
            const modeConfig: Record<ParticleMode, { icon: string; label: string; style: string }> = {
              snow: {
                icon: '❄️',
                label: 'First Snow & Red Sparks (Click to switch)',
                style: 'bg-sky-500/15 border-sky-400/35 text-sky-200 hover:bg-sky-500/25 shadow-[0_0_12px_rgba(56,189,248,0.2)]',
              },
              sakura: {
                icon: '🌸',
                label: 'Ruby-Pink Petals (Click to switch)',
                style: 'bg-pink-500/15 border-pink-400/35 text-pink-200 hover:bg-pink-500/25 shadow-[0_0_12px_rgba(244,63,94,0.2)]',
              },
              embers: {
                icon: '🔥',
                label: 'Crimson & Gold Embers (Click to switch)',
                style: 'bg-red-500/15 border-red-400/35 text-amber-200 hover:bg-red-500/25 shadow-[0_0_12px_rgba(229,9,20,0.25)]',
              },
              seoul_neon: {
                icon: '🌆',
                label: 'Unlocked Theme: Seoul Neon Vibes (Click to switch)',
                style: 'bg-fuchsia-500/20 border-cyan-400/50 text-cyan-200 hover:bg-fuchsia-500/30 shadow-[0_0_14px_rgba(34,211,238,0.3)]',
              },
              rainy_cafe: {
                icon: '☕',
                label: 'Unlocked Theme: Rainy Cafe Mood (Click to switch)',
                style: 'bg-amber-500/20 border-amber-400/45 text-amber-200 hover:bg-amber-500/30 shadow-[0_0_14px_rgba(245,158,11,0.25)]',
              },
              retro_90s: {
                icon: '📼',
                label: 'Unlocked Theme: Retro 90s VHS (Click to switch)',
                style: 'bg-purple-500/20 border-purple-400/50 text-purple-200 hover:bg-purple-500/30 shadow-[0_0_14px_rgba(192,132,252,0.3)]',
              },
              festive_snow: {
                icon: '🎄',
                label: 'Festive Snow (Click to switch)',
                style: 'bg-red-500/20 border-emerald-400/45 text-emerald-100 hover:bg-red-500/30',
              },
              confetti_gold: {
                icon: '🎆',
                label: 'Golden Confetti (Click to switch)',
                style: 'bg-amber-500/20 border-amber-400/45 text-amber-200 hover:bg-amber-500/30',
              },
              tricolor_petals: {
                icon: '🇮🇳',
                label: 'Tricolor Petals (Click to switch)',
                style: 'bg-orange-500/20 border-emerald-400/45 text-orange-100 hover:bg-orange-500/30',
              },
              holi_gulal: {
                icon: '🎨',
                label: 'Holi Gulal (Click to switch)',
                style: 'bg-fuchsia-500/20 border-cyan-400/45 text-pink-200 hover:bg-fuchsia-500/30',
              },
              diya_sparks: {
                icon: '🪔',
                label: 'Diya Sparks (Click to switch)',
                style: 'bg-amber-500/20 border-orange-400/45 text-amber-200 hover:bg-amber-500/30',
              },
              emerald_stars: {
                icon: '🌙',
                label: 'Emerald Stars (Click to switch)',
                style: 'bg-emerald-500/20 border-amber-400/45 text-emerald-200 hover:bg-emerald-500/30',
              },
              off: {
                icon: '🚫',
                label: 'Ambience: Off (Click to enable First Snow)',
                style: 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.08]',
              },
            };
            const activeCfg = modeConfig[particleMode] || modeConfig.snow;

            return (
              <button
                onClick={onToggleSakura}
                className={`px-2.5 py-1.5 md:py-2 rounded-xl text-xs md:text-[13px] font-extrabold transition-all border whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center ${activeCfg.style}`}
                title={activeCfg.label}
              >
                <span className="text-sm leading-none">{activeCfg.icon}</span>
              </button>
            );
          })()}

          {/* Notifications Bell */}
          <button
            onClick={onOpenNotifications}
            className="relative px-2.5 py-1.5 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-200 hover:text-white transition-all whitespace-nowrap shrink-0 flex items-center justify-center cursor-pointer"
            title="Release Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#e50914] text-white text-[10px] font-black flex items-center justify-center animate-bounce shadow-md">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          {/* Watchlist Quick Button */}
          <button
            onClick={onOpenWatchlist}
            className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs md:text-[13px] font-extrabold text-zinc-200 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            title="My Watchlist"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('watchlist')}</span>
            {watchlistCount > 0 && (
              <span className="bg-amber-400/20 text-amber-300 px-1.5 py-0.5 text-[11px] rounded font-black">
                {watchlistCount}
              </span>
            )}
          </button>

          {/* Arcade Modal Button */}
          <button
            onClick={onOpenArcade}
            className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs md:text-[13px] font-extrabold text-zinc-200 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            title="AsiaFlix Prime Games — PrimeX, Ludo, Nitro & Strike"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-[#ff2b54]" />
            <span>Prime Games</span>
          </button>

          {/* Support Desk */}
          <button
            onClick={onOpenSupport}
            className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs md:text-[13px] font-extrabold text-zinc-200 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            title="Support Desk"
          >
            <Headphones className="w-3.5 h-3.5 text-sky-400" />
            <span>Support</span>
          </button>

          {/* Request Drama */}
          <button
            onClick={onOpenRequest}
            className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs md:text-[13px] font-extrabold text-zinc-200 hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            title="Request Drama"
          >
            <Film className="w-3.5 h-3.5 text-emerald-400" />
            <span>Request</span>
          </button>

          {/* Copy Official Invite Link */}
          <button
            onClick={handleCopyPortalLink}
            className={`px-2.5 py-1.5 md:py-2 rounded-xl text-xs md:text-[13px] font-extrabold transition-all border whitespace-nowrap shrink-0 flex items-center justify-center cursor-pointer ${
              linkCopied
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.03] border-white/10 text-zinc-200 hover:text-white hover:bg-white/[0.08]'
            }`}
            title={linkCopied ? 'Copied https://asiaflixprime.pages.dev/' : 'Copy Invite Link (https://asiaflixprime.pages.dev/)'}
          >
            {linkCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
          </button>

          {/* Official Telegram Channel Primary CTA */}
          <a
            href="https://t.me/asiaflixprimeofficial"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] text-white text-xs md:text-[13px] font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.45)] hover:shadow-[0_0_28px_rgba(229,9,20,0.7)] hover:scale-[1.02] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Join VIP</span>
          </a>
        </div>
      </div>

      {/* Sticky Quick Category Bar on Desktop & Mobile Website */}
      {onSelectAppQuickChip && (
        <div className="max-w-[1600px] mx-auto px-3 md:px-4 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap border-t border-white/[0.05]">
          {(
            [
              { id: 'all', label: `🏠 ${t('home')}` },
              { id: 'K-Drama', label: `🎬 ${t('kdramas')}` },
              { id: 'C-Drama', label: `📺 ${t('cdramas')}` },
              { id: 'Anime', label: `⚡ ${t('anime')}` },
              { id: 'Asian Movies', label: t('asianMovies') },
              { id: 'Hindi Dubbed', label: `🎧 ${t('hindiDubbed')}` },
            ] as const
          ).map((chip) => {
            const isActive = activeAppQuickChip === chip.id;
            return (
              <button
                key={`web-chip-${chip.id}`}
                type="button"
                onClick={() => onSelectAppQuickChip(chip.id)}
                className={`px-3 py-1 rounded-full text-[11px] sm:text-xs whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#e50914] text-white font-bold border-[#e50914] shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                    : 'bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200 font-semibold border-white/10'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {onOpenStreamTab && (
            <button
              type="button"
              onClick={onOpenStreamTab}
              className={`px-3 py-1 rounded-full text-[11px] sm:text-xs whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                activeAppTab === 'stream'
                  ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white font-bold border-[#ff1e56] shadow-[0_0_14px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.04] hover:bg-white/[0.12] text-rose-200 font-semibold border-[#ff1e56]/30'
              }`}
            >
              📡 Stream
            </button>
          )}
          {onOpenMusic && (
            <button
              type="button"
              onClick={onOpenMusic}
              className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                isMusicOpen
                  ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.04] border-white/10 text-gray-300 hover:bg-white/[0.12] hover:text-white'
              }`}
              title="Open AsiaFlix Music OST Studio"
            >
              🎵 {t('asiaflixMusic')}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenWatchlist}
            className="px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 border bg-white/[0.04] hover:bg-white/[0.12] text-gray-300 hover:text-white border-white/10 transition-all cursor-pointer"
          >
            ⭐ {t('myList')}
          </button>
          {onSurpriseMe && (
            <button
              type="button"
              onClick={onSurpriseMe}
              className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-1 transition-all cursor-pointer ${
                isRouletteOpen
                  ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                  : 'bg-white/[0.04] border-white/10 text-gray-300 hover:bg-white/[0.12] hover:text-white'
              }`}
              title="Play a surprise top-rated series or movie"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>🎲 {t('surpriseMe')}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
