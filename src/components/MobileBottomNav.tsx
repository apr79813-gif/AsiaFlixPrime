import React from 'react';
import { createPortal } from 'react-dom';
import { Home, Search, Clapperboard, Bookmark, User, BookOpen, Radio } from 'lucide-react';
import { useAppTranslation } from '../services/i18nEngine';

interface MobileBottomNavProps {
  onGoHome: () => void;
  onFocusSearch: () => void;
  onOpenWatchlist?: () => void;
  onOpenArcade?: () => void;
  onOpenSupport?: () => void;
  onOpenAsiaFlixUse?: () => void;
  watchlistCount?: number;
  isInstalledApp?: boolean;
  activeAppTab?: 'home' | 'stream' | 'clips' | 'search' | 'watchlist' | 'profile';
  onOpenStreamTab?: () => void;
  onOpenClips?: () => void;
  onOpenProfile?: () => void;
  vipAvatar?: string;
  isUserBirthdayToday?: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  onGoHome,
  onFocusSearch,
  onOpenWatchlist,
  onOpenAsiaFlixUse,
  watchlistCount = 0,
  isInstalledApp = false,
  activeAppTab = 'home',
  onOpenStreamTab,
  onOpenClips,
  onOpenProfile,
  vipAvatar,
  isUserBirthdayToday = false,
}) => {
  const { t } = useAppTranslation();

  if (isInstalledApp) {
    const navBar = (
      <nav
        aria-label="App Navigation Bar"
        className="fixed bottom-0 left-0 right-0 z-[70] min-h-[64px] h-[calc(64px+env(safe-area-inset-bottom))] bg-[var(--glass-surface-strong)] max-md:bg-[#07080f] backdrop-blur-2xl border-t border-[var(--glass-border)] max-md:border-white/12 px-1.5 pt-1 pb-[env(safe-area-inset-bottom)] grid grid-cols-6 items-center shadow-[0_-10px_35px_rgba(0,0,0,0.45)]"
      >
        <button
          type="button"
          onClick={onGoHome}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'home' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <div className="relative">
            <Home className={`w-5 h-5 ${activeAppTab === 'home' ? 'text-[#e50914]' : ''}`} />
            {isUserBirthdayToday && (
              <span className="pointer-events-none absolute -top-2.5 -right-2.5 text-[11px] animate-bounce">🎈</span>
            )}
          </div>
          <span className="text-[10px] font-bold tracking-tight">{t('home')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenStreamTab || onGoHome}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'stream' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Radio className={`w-5 h-5 ${activeAppTab === 'stream' ? 'text-[#ff1e56]' : ''}`} />
          <span className="text-[10px] font-bold tracking-tight">Stream</span>
        </button>

        <button
          type="button"
          onClick={onOpenClips || onGoHome}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'clips' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Clapperboard className={`w-5 h-5 ${activeAppTab === 'clips' ? 'text-[#ff1e56]' : ''}`} />
          <span className="text-[10px] font-bold tracking-tight">{t('clips')}</span>
        </button>

        <button
          type="button"
          onClick={onFocusSearch}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'search' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Search className={`w-5 h-5 ${activeAppTab === 'search' ? 'text-[#e50914]' : ''}`} />
          <span className="text-[10px] font-bold tracking-tight">{t('search')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenWatchlist || onGoHome}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'watchlist' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <div className="relative">
            <Bookmark className={`w-5 h-5 ${activeAppTab === 'watchlist' ? 'text-amber-400' : ''}`} />
            {watchlistCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-[#e50914] text-white text-[9px] font-black flex items-center justify-center">
                {watchlistCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-bold tracking-tight">{t('watchlist')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenProfile || onGoHome}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            activeAppTab === 'profile' ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <div className="relative">
            {vipAvatar && (vipAvatar.startsWith('data:image') || vipAvatar.startsWith('http')) ? (
              <img
                src={vipAvatar}
                alt={t('profile')}
                referrerPolicy="no-referrer"
                className={`w-5 h-5 rounded-full object-cover border ${
                  activeAppTab === 'profile' ? 'border-[#e50914]' : 'border-white/30'
                }`}
              />
            ) : (
              <User className={`w-5 h-5 ${activeAppTab === 'profile' ? 'text-[#e50914]' : ''}`} />
            )}
            {isUserBirthdayToday && (
              <span className="pointer-events-none absolute -top-2.5 -right-2.5 text-[11px] animate-bounce">🎈</span>
            )}
          </div>
          <span className="text-[10px] font-bold tracking-tight">{t('profile')}</span>
        </button>
      </nav>
    );
    return typeof document !== 'undefined' ? createPortal(navBar, document.body) : navBar;
  }

  return (
    <aside
      aria-label="Quick Navigation Dock"
      className="fixed bottom-6 right-5 z-40 p-1.5 rounded-2xl bg-[var(--glass-surface-strong)] max-md:bg-[#07080f] backdrop-blur-2xl border border-[var(--glass-border)] max-md:border-white/12 shadow-[0_12px_40px_rgba(229,9,20,0.28)] flex items-center gap-2"
    >
      <button
        onClick={onGoHome}
        className="px-3.5 py-2.5 rounded-2xl bg-white/[0.08] hover:bg-[#e50914] text-white text-[13px] font-black flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 shadow-md cursor-pointer group"
        title="Return to Home & Reset All Filters"
      >
        <Home className="w-4 h-4 text-zinc-200 group-hover:text-white" />
        <span>{t('home')}</span>
      </button>

      {onOpenStreamTab && (
        <button
          onClick={onOpenStreamTab}
          className="px-3 py-2.5 rounded-2xl bg-rose-500/15 hover:bg-[#e50914] border border-[#ff1e56]/40 text-rose-200 hover:text-white text-[13px] font-black flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 cursor-pointer"
          title="Open Direct Stream Directory"
        >
          <Radio className="w-4 h-4" />
          <span className="hidden sm:inline">Stream</span>
        </button>
      )}

      {onOpenAsiaFlixUse && (
        <button
          onClick={onOpenAsiaFlixUse}
          className="px-3 py-2.5 rounded-2xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 hover:text-white text-[13px] font-black flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 cursor-pointer"
          title="How to Use AsiaFlix"
        >
          <BookOpen className="w-4 h-4" />
          <span className="hidden sm:inline">{t('guide')}</span>
        </button>
      )}

      <button
        onClick={onFocusSearch}
        className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#e50914] to-[#ff2b54] hover:from-red-600 hover:to-pink-600 text-white text-[13px] font-black flex items-center gap-1.5 shadow-[0_0_20px_rgba(229,9,20,0.45)] transition-all hover:scale-105 active:scale-95 cursor-pointer"
        title="Instant Search Dramas, Movies, and Cast"
      >
        <Search className="w-4 h-4" />
        <span>{t('search')}</span>
      </button>
    </aside>
  );
};

