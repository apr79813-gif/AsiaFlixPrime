import React, { useMemo, useState, useEffect, useRef } from 'react';
import { DramaItem, HeroBannerSlide, VipProfile, WatchlistEntry } from '../types/drama';
import {
  Play,
  Bookmark,
  BookmarkCheck,
  Info,
  Star,
  ChevronRight,
  Search,
  Bell,
  Menu,
  Flame,
  RefreshCw,
  Dices,
  Globe,
  X,
  Film,
} from 'lucide-react';
import { TrailerLightboxModal } from './TrailerLightboxModal';
import { hasManualTrailer } from '../services/trailerService';
import { WeekendMegaLineupSection } from './WeekendMegaLineupSection';
import { getAgeRatingMeta } from '../services/ageRatingHelper';
import {
  getWatchTimestampForDrama,
  getPosterTitleStyleClass,
  FollowedSeriesLocalEntry,
  useLiveSeriesMeta,
  getCachedLiveSeriesMeta,
  formatLiveRatingNumber,
} from '../services/vipPlayerHelper';
import { isMovieContent } from '../services/urlHelper';
import { AdultsOnlyBadge } from './AdultsOnlyBadge';
import { OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';
import { useAppTranslation } from '../services/i18nEngine';
import { SmartImage } from './SmartImage';
import { AdBannerSlot } from './AdBannerSlot';
import { AdConfig } from '../services/supabaseService';
import { NewYear2027FairyGarland, NewYear2027LogoBadge } from './NewYear2027Celebration';

export const AsiaFlixAnimeLogo: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ size = 'md', className = '' }) => {
  const iconSize = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8 sm:w-9 sm:h-9';
  const titleSize =
    size === 'sm'
      ? 'text-sm sm:text-base'
      : size === 'lg'
      ? 'text-xl sm:text-3xl'
      : 'text-base sm:text-xl';
  const subSize = size === 'sm' ? 'text-[7.5px]' : 'text-[8.5px] sm:text-[9px]';
  const gradId = `afp-anime-logo-grad-${size}`;
  const cutId = `afp-anime-cut-grad-${size}`;

  return (
    <div className={`inline-flex items-center gap-2 sm:gap-2.5 min-w-0 select-none ${className}`}>
      <svg
        viewBox="0 0 40 40"
        className={`${iconSize} shrink-0 drop-shadow-[0_0_14px_rgba(255,42,133,0.45)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#F0ABFC" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <linearGradient id={cutId} x1="6" y1="30" x2="34" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF2A85" />
            <stop offset="52%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          fill="#0F071E"
          stroke={`url(#${cutId})`}
          strokeWidth="1.6"
        />
        {/* Sleek origami/katana-wing geometric A */}
        <path
          d="M20 7.2L30.8 31.4h-5.3L20 18.2l-5.5 13.2H9.2L20 7.2Z"
          fill={`url(#${gradId})`}
        />
        {/* Kinetic katana energy slash */}
        <path
          d="M7.5 26.8L33 15.6l-1.3 2.9L9.4 28.4l-1.9-1.6Z"
          fill={`url(#${cutId})`}
        />
        <polygon points="20,21.5 23.2,28.5 16.8,28.5" fill="#0F071E" opacity="0.92" />
      </svg>
      <div className="flex flex-col leading-none min-w-0">
        <div className={`flex items-baseline gap-1.5 ${titleSize} truncate`}>
          <span className="font-black tracking-tight text-white">AsiaFlix</span>
          <span className="font-extrabold tracking-tight bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#22d3ee] bg-clip-text text-transparent">
            Anime
          </span>
        </div>
        <span className={`${subSize} font-extrabold tracking-[0.2em] uppercase text-cyan-300/85 mt-0.5 truncate`}>
          アニメ · ANIME EDITION
        </span>
      </div>
    </div>
  );
};

const ANIME_PETAL_CONFIG = [
  { left: '8%', top: '-4%', w: 9, h: 6, dur: '9.5s', delay: '0s' },
  { left: '24%', top: '-6%', w: 7, h: 5, dur: '11.2s', delay: '2.1s' },
  { left: '46%', top: '-5%', w: 10, h: 6, dur: '8.8s', delay: '1.2s' },
  { left: '68%', top: '-6%', w: 8, h: 5, dur: '10.6s', delay: '3.4s' },
  { left: '86%', top: '-4%', w: 9, h: 6, dur: '9.9s', delay: '0.7s' },
] as const;

const ANIME_SPARK_CONFIG = [
  { left: '15%', bottom: '12%', s: 4, dur: '6.2s', delay: '0.4s' },
  { left: '38%', bottom: '8%', s: 3, dur: '7.4s', delay: '2.3s' },
  { left: '61%', bottom: '14%', s: 4, dur: '5.8s', delay: '1.1s' },
  { left: '79%', bottom: '10%', s: 3, dur: '6.9s', delay: '3.2s' },
] as const;

export const AnimeCyberSakuraBackdrop: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
    {/* Moving neon energy top border sweep */}
    <span className="afp-anime-beam" />
    {/* Ambient non-blurred radial glows */}
    <div
      className="absolute inset-0 opacity-70"
      style={{
        backgroundImage:
          'radial-gradient(circle at 8% 10%, rgba(255, 42, 133, 0.16), transparent 42%), radial-gradient(circle at 92% 8%, rgba(34, 211, 238, 0.16), transparent 40%), radial-gradient(circle at 52% 96%, rgba(168, 85, 247, 0.16), transparent 46%)',
      }}
    />
    {/* Diagonal manga speedlines & halftone */}
    <div className="afp-anime-speedlines absolute inset-0 opacity-20" />
    {/* Faint katakana watermark */}
    <span className="absolute right-3 sm:right-6 -top-2 text-[68px] sm:text-[106px] font-black tracking-widest text-white/[0.045] select-none leading-none">
      アニメ
    </span>
    {/* Floating glowing sakura petals */}
    {ANIME_PETAL_CONFIG.map((p, idx) => (
      <span
        key={`petal-${idx}`}
        className="afp-anime-petal"
        style={{
          left: p.left,
          top: p.top,
          width: `${p.w}px`,
          height: `${p.h}px`,
          animationDuration: p.dur,
          animationDelay: p.delay,
        }}
      />
    ))}
    {/* Rising cyan energy sparks */}
    {ANIME_SPARK_CONFIG.map((s, idx) => (
      <span
        key={`spark-${idx}`}
        className="afp-anime-spark"
        style={{
          left: s.left,
          bottom: s.bottom,
          width: `${s.s}px`,
          height: `${s.s}px`,
          animationDuration: s.dur,
          animationDelay: s.delay,
        }}
      />
    ))}
  </div>
);

interface AppPosterCardProps {
  drama: DramaItem;
  onSelectDrama: (drama: DramaItem) => void;
  onToggleWatchlist: (drama: DramaItem) => void;
  isWatchlisted: boolean;
  rankNumber?: number;
  inGrid?: boolean;
  showProgressBar?: boolean;
  rowAudio?: 'hindi' | 'fandub' | 'orig';
}

const AppPosterCard: React.FC<AppPosterCardProps> = React.memo(({
  drama,
  onSelectDrama,
  onToggleWatchlist,
  isWatchlisted,
  rankNumber,
  inGrid = false,
  showProgressBar = false,
  rowAudio,
}) => {
  const ageInfo = getAgeRatingMeta(drama.ageRating);
  const [posterExhausted, setPosterExhausted] = useState(false);
  const liveMeta = useLiveSeriesMeta(drama);

  const displayTitle = drama.title?.trim() || liveMeta?.title || liveMeta?.officialTitle || 'Untitled';
  const displayYear =
    drama.releaseYear && drama.releaseYear > 0
      ? drama.releaseYear
      : liveMeta?.releaseYear || '';

  const posterCandidateUrls = useMemo(
    () => [
      drama.poster,
      drama.thumbnailUrl,
      drama.heroBanner2,
      drama.heroBanner,
      drama.backdrop,
      liveMeta?.posterUrl,
      liveMeta?.backdropUrl,
    ],
    [
      drama.poster,
      drama.thumbnailUrl,
      drama.heroBanner2,
      drama.heroBanner,
      drama.backdrop,
      liveMeta?.posterUrl,
      liveMeta?.backdropUrl,
    ]
  );

  useEffect(() => {
    setPosterExhausted(false);
  }, [drama.id, drama.poster, drama.thumbnailUrl, drama.heroBanner2, drama.backdrop]);

  const watchTs = showProgressBar ? getWatchTimestampForDrama(drama.id) : null;
  const progressPct = showProgressBar
    ? watchTs && watchTs.duration > 0
      ? Math.min(100, Math.max(8, Math.round((watchTs.currentTime / watchTs.duration) * 100)))
      : watchTs && watchTs.currentTime > 0
      ? 35
      : 22
    : 0;

  const audioBadge =
    rowAudio === 'orig'
      ? {
          label: '🌐 ORIGINAL',
          className:
            'bg-gradient-to-r from-[#0061ff] to-[#00c6ff] text-white border border-cyan-300/50 shadow-[0_2px_10px_rgba(0,198,255,0.45)] font-extrabold',
        }
      : rowAudio === 'fandub'
      ? {
          label: '🎙️ FAN DUB',
          className:
            'bg-gradient-to-r from-[#ff1e56] to-[#ff7a00] text-white border border-orange-400/50 shadow-[0_2px_10px_rgba(255,30,86,0.5)] font-extrabold',
        }
      : rowAudio === 'hindi'
      ? {
          label: '🔊 IN HINDI',
          className:
            'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border border-[#ff1e56]/60 shadow-[0_2px_10px_rgba(229,9,20,0.55)] font-extrabold',
        }
      : drama.defaultAudio === 'Hindi Dubbed'
      ? {
          label: '🔊 IN HINDI',
          className:
            'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border border-[#ff1e56]/60 shadow-[0_2px_10px_rgba(229,9,20,0.55)] font-extrabold',
        }
      : drama.defaultAudio === 'Hindi Fan Dubbed' || drama.defaultAudio === 'Fan Dubbed'
      ? {
          label: '🎙️ FAN DUB',
          className:
            'bg-gradient-to-r from-[#ff1e56] to-[#ff7a00] text-white border border-orange-400/50 shadow-[0_2px_10px_rgba(255,30,86,0.5)] font-extrabold',
        }
      : {
          label: '🌐 ORIGINAL',
          className:
            'bg-gradient-to-r from-[#0061ff] to-[#00c6ff] text-white border border-cyan-300/50 shadow-[0_2px_10px_rgba(0,198,255,0.45)] font-extrabold',
        };

  return (
    <article
      onClick={() => onSelectDrama(drama)}
      className={`gpu-card afp-cinema-card group cursor-pointer flex flex-col bg-[#0a0c14] rounded-2xl border border-white/[0.09] hover:border-[#ff1e56]/55 overflow-hidden active:scale-[0.98] ${
        inGrid
          ? 'w-full'
          : 'w-[31%] min-w-[116px] max-w-[175px] sm:w-[168px] md:w-[182px] lg:w-[192px] shrink-0 snap-start'
      }`}
    >
      <div className="relative aspect-[2/3] w-full bg-zinc-900 overflow-hidden">
        {!posterExhausted ? (
          <SmartImage
            urls={posterCandidateUrls}
            alt={displayTitle}
            wsrvSuffix="&w=500&h=750&fit=cover&output=webp&n=-1"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onAllFailed={() => setPosterExhausted(true)}
            renderFallback={() => (
              <div className="w-full h-full bg-gradient-to-br from-[#2a0814] via-[#13070e] to-[#2b1a06] flex flex-col items-center justify-center p-3 text-center">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/90 mb-1.5">
                  {displayYear || '2026'}
                </span>
                <span className="text-xs font-extrabold text-white line-clamp-3 leading-snug drop-shadow">
                  {displayTitle}
                </span>
              </div>
            )}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2a0814] via-[#13070e] to-[#2b1a06] flex flex-col items-center justify-center p-3 text-center">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/90 mb-1.5">
              {displayYear || '2026'}
            </span>
            <span className="text-xs font-extrabold text-white line-clamp-3 leading-snug drop-shadow">
              {displayTitle}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0c14] via-[#0a0c14]/15 to-black/20" />

        {/* Top-left rank / audio micro badge */}
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1 pointer-events-none">
          {typeof rankNumber === 'number' && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black shadow ${
                rankNumber === 1
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-black'
                  : 'bg-[#e50914] text-white'
              }`}
            >
              #{rankNumber}
            </span>
          )}
          <span className={`px-1.5 py-0.5 rounded text-[9px] tracking-tight leading-none ${audioBadge.className}`}>
            {audioBadge.label}
          </span>
        </div>

        {/* Top-right watchlist toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWatchlist(drama);
          }}
          className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
            isWatchlisted
              ? 'bg-amber-400 text-black border-amber-200'
              : 'bg-black/75 text-white border-white/20 hover:bg-[#e50914]'
          }`}
          aria-label={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
        >
          {isWatchlisted ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
        </button>

        {/* Bottom overlay rating & 18+ indicator */}
        <div
          className={`absolute left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none ${
            showProgressBar ? 'bottom-3' : 'bottom-1.5'
          }`}
        >
          {showProgressBar && watchTs ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e50914] text-white text-[9px] font-black shadow shrink-0">
              <Play className="w-2.5 h-2.5 fill-white" />
              <span>{isMovieContent(drama) ? 'Full Movie' : `Ep ${watchTs.ep}`}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/80 border border-white/15 text-amber-300 text-[9.5px] sm:text-[10px] font-bold shrink-0">
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              <span>{formatLiveRatingNumber(liveMeta?.rating, drama.rating)}</span>
            </span>
          )}
          {ageInfo.is18Plus && (
            <span className="shrink-0 inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-[#e50914] border border-red-300/60 text-white text-[9px] font-black leading-none shadow-sm tracking-tight">
              18+
            </span>
          )}
        </div>

        {/* Continue Watching Bottom Progress Bar */}
        {showProgressBar && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20 overflow-hidden pointer-events-none">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_8px_rgba(229,9,20,0.85)] transition-all"
            />
          </div>
        )}
      </div>

      <div className="p-2.5 flex flex-col gap-0.5 min-w-0 bg-gradient-to-b from-[#0d101b] to-[#080910]">
        <h3 className="text-xs sm:text-[13px] font-bold text-white line-clamp-2 leading-tight group-hover:text-[#ff3b6b] transition-colors">
          {displayTitle}
        </h3>
        <p className="text-[10px] text-zinc-400 truncate font-medium">
          {drama.category}
          {displayYear ? ` · ${displayYear}` : ''}
        </p>
      </div>
    </article>
  );
});

interface AppCatalogRowProps {
  id: string;
  title: string;
  subtitle?: string;
  dramas: DramaItem[];
  onSelectDrama: (drama: DramaItem) => void;
  onToggleWatchlist: (drama: DramaItem) => void;
  isWatchlisted: (id: string) => boolean;
  showProgressBar?: boolean;
  seeAllAction?: () => void;
  onViewAll?: (payload: { title: string; dramas: DramaItem[]; rowAudio?: 'hindi' | 'fandub' | 'orig' }) => void;
  rowAudio?: 'hindi' | 'fandub' | 'orig';
}

const AppCatalogRow: React.FC<AppCatalogRowProps> = ({
  id,
  title,
  subtitle,
  dramas,
  onSelectDrama,
  onToggleWatchlist,
  isWatchlisted,
  showProgressBar = false,
  seeAllAction,
  onViewAll,
  rowAudio,
}) => {
  const uniqueList = useMemo(() => {
    const seen = new Set<string>();
    return dramas.filter((d) => {
      if (!d || !d.id || seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
  }, [dramas]);

  if (uniqueList.length === 0) return null;

  return (
    <section id={id} className="afp-cv-row space-y-3 px-3 sm:px-6 max-w-[1440px] mx-auto w-full">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1 h-5 rounded-full bg-gradient-to-b from-[#ff1e56] to-[#e50914] shrink-0 shadow-[0_0_10px_rgba(255,30,86,0.5)]" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-zinc-400 font-semibold truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (seeAllAction) {
              seeAllAction();
            } else {
              onViewAll?.({ title, dramas: uniqueList, rowAudio });
            }
          }}
          className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-full bg-[#0b0d16]/85 max-md:bg-[#0c0e18] hover:bg-[#e50914]/20 backdrop-blur-xl border border-white/[0.11] hover:border-[#ff1e56]/55 text-[11px] font-bold text-zinc-200 hover:text-white shrink-0 cursor-pointer transition-all"
        >
          <span>View All ({uniqueList.length})</span>
          <ChevronRight className="w-3.5 h-3.5 text-[#ff3b6b]" />
        </button>
      </div>

      <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2 snap-x">
        {uniqueList.map((drama) => (
          <AppPosterCard
            key={`${id}-${drama.id}`}
            drama={drama}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted(drama.id)}
            showProgressBar={showProgressBar}
            rowAudio={rowAudio}
          />
        ))}
      </div>
    </section>
  );
};

interface AppHomeFeedProps {
  dramas: DramaItem[];
  featuredDramas: DramaItem[];
  heroBanners: HeroBannerSlide[];
  spotlightDramas: DramaItem[];
  weekendDramas: DramaItem[];
  filteredDramas: DramaItem[];
  followedNewDropDramas?: DramaItem[];
  followedSeriesMap?: Record<string, FollowedSeriesLocalEntry>;
  continueWatchingDramas: DramaItem[];
  recommendedDramas: DramaItem[];
  comingSoonDramas: DramaItem[];
  trendingDramas: DramaItem[];
  hindiDubbedList: DramaItem[];
  fanDubbedList: DramaItem[];
  origEngSubList: DramaItem[];
  ongoingDramas: DramaItem[];
  kdramaList: DramaItem[];
  cdramaList: DramaItem[];
  animeList?: DramaItem[];
  otherSeriesList: DramaItem[];
  asianMoviesList: DramaItem[];
  hollyBollyList: DramaItem[];
  completedList: DramaItem[];
  searchQuery: string;
  selectedAudio: string;
  selectedCategory: string;
  selectedStatus: string;
  onResetFilters: () => void;
  onOpenRequest: () => void;
  onSelectDrama: (drama: DramaItem, epNum?: number) => void;
  onToggleWatchlist: (drama: DramaItem) => void;
  isWatchlisted: (id: string) => boolean;
  onOpenAdminWeekend: () => void;
  weekendAnnouncement?: string;
  weekendTiming?: string;
  weekendActive?: boolean;
  isAdminAuthenticated?: boolean;
  // Transparent App Header + Hub Wiring
  logoUrl?: string;
  vipProfile?: VipProfile | null;
  unreadNotifsCount?: number;
  watchlistEntries?: WatchlistEntry[];
  onGoHome?: () => void;
  onOpenSearch?: () => void;
  onOpenNotifications?: () => void;
  onOpenProfile?: () => void;
  onOpenWatchlist?: () => void;
  onOpenMusic?: () => void;
  onOpenAppMenu?: () => void;
  onOpenAdmin?: () => void;
  onOpenAppUpdate?: () => void;
  hasAppUpdate?: boolean;
  onSurpriseMe?: () => void;
  activeAppQuickChip?: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule';
  onSelectAppQuickChip?: (
    chip: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed' | 'schedule'
  ) => void;
  isUserBirthdayToday?: boolean;
  isMusicOpen?: boolean;
  isRouletteOpen?: boolean;
  onOpenLanguage?: () => void;
  onOpenStreamTab?: () => void;
  adConfig?: AdConfig;
  isNewYear2027Active?: boolean;
  topBannerSlot?: React.ReactNode;
}

export const AppHomeFeed: React.FC<AppHomeFeedProps> = ({
  dramas,
  featuredDramas,
  heroBanners,
  spotlightDramas,
  weekendDramas,
  filteredDramas,
  followedNewDropDramas = [],
  followedSeriesMap = {},
  continueWatchingDramas,
  recommendedDramas,
  comingSoonDramas,
  trendingDramas,
  hindiDubbedList,
  fanDubbedList,
  origEngSubList,
  ongoingDramas,
  kdramaList,
  cdramaList,
  animeList = [],
  otherSeriesList,
  asianMoviesList,
  hollyBollyList,
  completedList,
  searchQuery,
  selectedAudio,
  selectedCategory,
  selectedStatus,
  onResetFilters,
  onOpenRequest,
  onSelectDrama,
  onToggleWatchlist,
  isWatchlisted,
  onOpenAdminWeekend,
  weekendAnnouncement,
  weekendTiming,
  weekendActive,
  isAdminAuthenticated = false,
  logoUrl,
  vipProfile,
  unreadNotifsCount = 0,
  watchlistEntries = [],
  onGoHome,
  onOpenSearch,
  onOpenNotifications,
  onOpenProfile,
  onOpenWatchlist,
  onOpenMusic,
  onOpenAppMenu,
  onOpenAdmin,
  onOpenAppUpdate,
  hasAppUpdate = false,
  onSurpriseMe,
  activeAppQuickChip = 'all',
  onSelectAppQuickChip,
  isUserBirthdayToday = false,
  isMusicOpen = false,
  isRouletteOpen = false,
  onOpenLanguage,
  onOpenStreamTab,
  adConfig,
  isNewYear2027Active = false,
  topBannerSlot,
}) => {
  const { t } = useAppTranslation();
  const [heroIdx, setHeroIdx] = useState(0);
  const [expandedRow, setExpandedRow] = useState<{
    title: string;
    dramas: DramaItem[];
    rowAudio?: 'hindi' | 'fandub' | 'orig';
  } | null>(null);
  const [expandedSearch, setExpandedSearch] = useState('');
  const [expandedSort, setExpandedSort] = useState<'all' | 'top_rated' | 'latest'>('all');
  const [expandedYear, setExpandedYear] = useState<string>('all');
  const [animeSubFilter, setAnimeSubFilter] = useState<
    'all' | 'hindi' | 'fandub' | 'sub' | 'action' | 'isekai' | 'romance' | 'movies'
  >('all');
  const [featuredAnimeIdx, setFeaturedAnimeIdx] = useState(0);
  const [animeSpotlightPaused, setAnimeSpotlightPaused] = useState(false);
  const [trailerDrama, setTrailerDrama] = useState<DramaItem | null>(null);
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const spotlightCount = Math.min(6, animeList.length);
    if (spotlightCount <= 1 || animeSpotlightPaused) return;
    const timer = window.setInterval(() => {
      setFeaturedAnimeIdx((i) => (i + 1) % spotlightCount);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [animeList.length, animeSpotlightPaused]);

  const openCategoryExplorer = (payload: {
    title: string;
    dramas: DramaItem[];
    rowAudio?: 'hindi' | 'fandub' | 'orig';
  }) => {
    setExpandedSearch('');
    setExpandedSort('all');
    setExpandedYear('all');
    setExpandedRow(payload);
  };

  const expandedAvailableYears = useMemo(() => {
    if (!expandedRow) return [];
    const yrSet = new Set<number>();
    expandedRow.dramas.forEach((d) => {
      const y = Number(getCachedLiveSeriesMeta(d.title, d.releaseYear)?.releaseYear || d.releaseYear || 0);
      if (y >= 1950 && y <= 2030) yrSet.add(y);
      const matches = `${d.title} ${d.details || ''}`.match(/\b(19[5-9]\d|20[0-3]\d)\b/g);
      if (matches) matches.forEach((m) => yrSet.add(parseInt(m, 10)));
    });
    return Array.from(yrSet).sort((a, b) => b - a);
  }, [expandedRow]);

  const expandedExplorerDramas = useMemo(() => {
    if (!expandedRow) return [];
    const q = expandedSearch.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    let list = expandedRow.dramas.filter((d) => {
      if (expandedYear !== 'all') {
        const metaY = String(getCachedLiveSeriesMeta(d.title, d.releaseYear)?.releaseYear || '');
        const textYears: string[] = `${d.releaseYear || ''} ${d.title} ${d.details || ''}`.match(/\b(19[5-9]\d|20[0-3]\d)\b/g) || [];
        if (metaY !== expandedYear && !textYears.includes(expandedYear)) return false;
      }
      if (!q) return true;
      const hay = `${d.title} ${d.originalTitle || ''} ${d.category} ${d.subCategory || ''} ${d.releaseYear || ''} ${d.details || ''} ${(d.cast || []).join(' ')} ${(d.leadCast || []).join(' ')} ${(d.tags || []).join(' ')} ${(d.hashtags || []).join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ');
      const tokens = q.split(' ').filter(Boolean);
      return tokens.every((tok) => hay.includes(tok));
    });
    if (expandedSort === 'top_rated') {
      list = [...list].sort((a, b) => {
        const ra = Number(getCachedLiveSeriesMeta(a.title, a.releaseYear)?.rating || a.rating || 0);
        const rb = Number(getCachedLiveSeriesMeta(b.title, b.releaseYear)?.rating || b.rating || 0);
        return rb - ra;
      });
    } else if (expandedSort === 'latest') {
      list = [...list].sort((a, b) => {
        const ya = Number(getCachedLiveSeriesMeta(a.title, a.releaseYear)?.releaseYear || a.releaseYear || 0);
        const yb = Number(getCachedLiveSeriesMeta(b.title, b.releaseYear)?.releaseYear || b.releaseYear || 0);
        return yb - ya;
      });
    }
    return list;
  }, [expandedRow, expandedSearch, expandedSort, expandedYear]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsPhoneViewport(e.matches);
    setIsPhoneViewport(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const handleLogoTap = () => {
    onGoHome?.();
  };

  const heroSlides = useMemo(() => {
    const customSlides = (heroBanners || []).filter((b) => b && b.isActive !== false);
    if (customSlides.length > 0) return customSlides;
    return (featuredDramas || []).slice(0, 5).map((d, idx) => ({
      id: d.id,
      title: d.title,
      backdropUrl: d.heroBanner || d.backdrop || d.poster,
      backdropUrl2: d.heroBanner2,
      posterUrl: d.poster,
      audio: d.defaultAudio,
      category: d.category,
      releaseYear: d.releaseYear,
      rating: d.rating,
      scheduleInfo: d.details || d.scheduleInfo,
      synopsis: d.synopsis,
      telegramUrl: d.telegramUrl,
      badge: idx === 0 ? '🔥 Trending Now' : undefined,
      dramaId: d.id,
      isActive: true,
    }));
  }, [heroBanners, featuredDramas]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const activeSlide = heroSlides[heroIdx % Math.max(1, heroSlides.length)] || heroSlides[0];
  const heroDrama = activeSlide
    ? dramas.find(
        (d) =>
          (activeSlide.dramaId && d.id === activeSlide.dramaId) ||
          d.title.toLowerCase() === activeSlide.title.toLowerCase()
      ) || featuredDramas[0]
    : featuredDramas[0];

  const liveHeroMeta = useLiveSeriesMeta(heroDrama);

  const isFiltered =
    searchQuery.trim() !== '' ||
    selectedAudio !== 'all' ||
    selectedCategory !== 'all' ||
    selectedStatus !== 'all';

  const top10Spotlight = useMemo(() => {
    const combined = [...spotlightDramas, ...trendingDramas, ...dramas];
    const seen = new Set<string>();
    const out: DramaItem[] = [];
    for (const d of combined) {
      if (!d || !d.id || seen.has(d.id)) continue;
      seen.add(d.id);
      out.push(d);
      if (out.length >= 10) break;
    }
    return out;
  }, [spotlightDramas, trendingDramas, dramas]);

  const myListDramas = useMemo(() => {
    if (watchlistEntries.length > 0) {
      const byId = new Map(dramas.map((d) => [d.id, d]));
      const mapped = watchlistEntries
        .map((e) => byId.get(e.dramaId))
        .filter((d): d is DramaItem => Boolean(d));
      if (mapped.length > 0) return mapped;
    }
    return dramas.filter((d) => isWatchlisted(d.id));
  }, [watchlistEntries, dramas, isWatchlisted]);

  const primaryContinueDrama = continueWatchingDramas[0] || null;
  const primaryContinueTs = primaryContinueDrama
    ? getWatchTimestampForDrama(primaryContinueDrama.id)
    : null;
  const continueRemainingMins =
    primaryContinueTs && primaryContinueTs.duration > 0
      ? Math.max(1, Math.round((primaryContinueTs.duration - primaryContinueTs.currentTime) / 60))
      : 42;
  const continueProgressPct =
    primaryContinueTs && primaryContinueTs.duration > 0
      ? Math.min(
          100,
          Math.max(8, Math.round((primaryContinueTs.currentTime / primaryContinueTs.duration) * 100))
        )
      : primaryContinueTs && primaryContinueTs.currentTime > 0
      ? 36
      : 24;

  const isValidPhoto = (val?: string) =>
    Boolean(val && (val.startsWith('data:image/') || /^https?:\/\//i.test(val)));

  // Reusable Transparent Header Right Controls
  const renderHeaderActions = () => (
    <div className="flex items-center gap-1 sm:gap-2 shrink-0">
      {onOpenSearch && (
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 max-md:bg-[#0c0e18]/95 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Search Dramas"
        >
          <Search className="w-4 h-4" />
        </button>
      )}
      {onOpenAppUpdate && (
        <button
          type="button"
          onClick={onOpenAppUpdate}
          className={`hidden sm:flex relative h-9 px-3 rounded-full backdrop-blur-md border text-[11px] font-extrabold items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            hasAppUpdate
              ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/70 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
              : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
          }`}
          aria-label={t('appUpdate')}
          title={hasAppUpdate ? 'New OTA Update Ready' : 'App Updated'}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              hasAppUpdate ? 'text-amber-300 animate-spin' : 'text-emerald-400'
            }`}
          />
          <span>{t('appUpdate')}</span>
          <span className="relative flex w-2 h-2">
            {hasAppUpdate && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-85" />
            )}
            <span
              className={`relative inline-flex w-2 h-2 rounded-full ${
                hasAppUpdate ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          </span>
        </button>
      )}
      {onOpenLanguage && (
        <button
          type="button"
          onClick={onOpenLanguage}
          className="hidden sm:flex w-9 h-9 rounded-full bg-black/45 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white items-center justify-center transition-colors cursor-pointer shrink-0"
          aria-label="App Language"
          title="App Language"
        >
          <Globe className="w-4 h-4 text-sky-300" />
        </button>
      )}
      {onOpenNotifications && (
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 max-md:bg-[#0c0e18]/95 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadNotifsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[9px] font-black flex items-center justify-center shadow-[0_0_10px_rgba(229,9,20,0.8)]">
              {unreadNotifsCount}
            </span>
          )}
        </button>
      )}
      {onOpenProfile && (
        <button
          type="button"
          onClick={onOpenProfile}
          className="relative w-8 h-8 rounded-full border-2 border-[#ff1e56] bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center text-xs font-black text-white shadow-[0_0_14px_rgba(255,30,86,0.55)] cursor-pointer shrink-0"
          aria-label="Open Profile"
          title={vipProfile ? `${vipProfile.name} • Profile` : 'Sign In / Profile'}
        >
          <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
            {isValidPhoto(vipProfile?.avatar) ? (
              <img
                src={vipProfile?.avatar}
                alt={vipProfile?.name || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              (vipProfile?.name?.trim()?.[0] || 'A').toUpperCase()
            )}
          </span>
          {isUserBirthdayToday && (
            <span className="pointer-events-none absolute -top-2 -right-1.5 text-xs drop-shadow">
              🎈
            </span>
          )}
        </button>
      )}
      {onOpenAppMenu && (
        <button
          type="button"
          onClick={onOpenAppMenu}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 max-md:bg-[#0c0e18]/95 hover:bg-[#e50914] backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          aria-label="Open Categories & Tools Menu"
          title="Categories & Guide Menu"
        >
          <Menu className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  const topCategoryPills: Array<{
    id: 'all' | 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Hindi Dubbed';
    label: string;
  }> = [
    { id: 'all', label: `🏠 ${t('home')}` },
    { id: 'K-Drama', label: `🎬 ${t('kdramas')}` },
    { id: 'C-Drama', label: `📺 ${t('cdramas')}` },
    { id: 'Anime', label: '⚡ AsiaFlix Anime' },
    { id: 'Asian Movies', label: t('asianMovies') },
    { id: 'Hindi Dubbed', label: `🎧 ${t('hindiDubbed')}` },
  ];

  const renderTopCategoryBar = () => (
    <div className="px-3 sm:px-6 max-w-[1440px] mx-auto w-full pt-1.5 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
      {topCategoryPills.map((pill) => {
        const isActive =
          pill.id === 'all' ? !isFiltered && activeAppQuickChip === 'all' : activeAppQuickChip === pill.id;
        return (
          <button
            key={pill.id}
            type="button"
            onClick={() => {
              if (pill.id === 'all') {
                onResetFilters();
              } else {
                onSelectAppQuickChip?.(pill.id);
              }
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
              isActive
                ? 'bg-[#e50914] text-white font-bold border-[#e50914] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
                : 'bg-white/[0.06] max-md:bg-[#0c0e18]/95 backdrop-blur-md text-zinc-200 font-semibold border-white/15 hover:border-[#ff1e56]/40'
            }`}
          >
            {pill.label}
          </button>
        );
      })}
      {onOpenStreamTab && (
        <button
          type="button"
          onClick={onOpenStreamTab}
          className="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer bg-white/[0.06] max-md:bg-[#0c0e18]/95 backdrop-blur-md text-rose-200 border-[#ff1e56]/35 hover:bg-[#e50914] hover:text-white hover:border-[#e50914]"
        >
          📡 Stream
        </button>
      )}
      {onOpenMusic && (
        <button
          type="button"
          onClick={onOpenMusic}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
            isMusicOpen
              ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
              : 'bg-white/[0.06] max-md:bg-[#0c0e18]/95 backdrop-blur-md border-white/10 text-gray-300 hover:bg-white/[0.12] hover:text-white'
          }`}
          title="Open AsiaFlix Music OST Studio"
        >
          🎵 {t('asiaflixMusic')}
        </button>
      )}
      {onOpenWatchlist && (
        <button
          type="button"
          onClick={onOpenWatchlist}
          className="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border bg-white/[0.06] max-md:bg-[#0c0e18]/95 backdrop-blur-md text-gray-300 border-white/10 hover:bg-white/[0.12] hover:text-white transition-all cursor-pointer"
        >
          ⭐ {t('myList')}
        </button>
      )}
      {onSurpriseMe && (
        <button
          type="button"
          onClick={onSurpriseMe}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-1 transition-all cursor-pointer ${
            isRouletteOpen
              ? 'bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.45)]'
              : 'bg-white/[0.06] max-md:bg-[#0c0e18]/95 backdrop-blur-md border-white/10 text-gray-300 hover:bg-white/[0.12] hover:text-white'
          }`}
          title="Play a surprise top-rated series or movie"
        >
          <Dices className="w-3.5 h-3.5" />
          <span>🎲 {t('surpriseMe')}</span>
        </button>
      )}
    </div>
  );

  const heroMetaParts = useMemo(() => {
    if (!heroDrama) return '';
    const parts: string[] = [];
    if (heroDrama.category) parts.push(heroDrama.category);
    if (heroDrama.subCategory) parts.push(heroDrama.subCategory);
    else if (heroDrama.tags && heroDrama.tags.length > 0) parts.push(heroDrama.tags[0]);
    return parts.join(' • ');
  }, [heroDrama]);
  const transparentLogoSrc = useTransparentLogo(logoUrl || OFFICIAL_WATERMARK_LOGO_URL);

  return (
    <div className="flex-1 w-full pt-[108px] sm:pt-[116px] pb-28 lg:pb-14 space-y-5 bg-transparent">
      {/* Unified Fixed Top App Bar + Horizontal Category Pill Bar */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-white/[0.05] max-md:bg-[#07080f] backdrop-blur-2xl border-b border-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.35)] transition-all">
        {isNewYear2027Active && <NewYear2027FairyGarland />}
        <header className="max-w-[1440px] mx-auto w-full px-2.5 sm:px-6 pt-2.5 pb-1.5 flex items-center justify-between gap-1.5 sm:gap-3 overflow-hidden">
          <button
            type="button"
            onClick={handleLogoTap}
            className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink cursor-pointer"
          >
            <div className="relative shrink-0 bg-transparent border-none shadow-none">
              <img
                src={transparentLogoSrc.startsWith('data:image/png') ? transparentLogoSrc : OFFICIAL_WATERMARK_LOGO_URL}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{ background: 'transparent', mixBlendMode: 'screen' }}
                className="h-7 sm:h-9 w-auto object-contain select-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] shrink-0 opacity-100"
              />
              {isUserBirthdayToday && (
                <span className="pointer-events-none absolute -top-2 -right-1.5 text-xs drop-shadow">
                  🎈
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
              <span className="text-[13.5px] sm:text-lg font-black text-white tracking-tight whitespace-nowrap">AsiaFlix</span>
              <span className="text-[8.5px] sm:text-[9px] font-black px-1.5 py-0.5 rounded bg-[#e50914] text-white tracking-wider uppercase shadow-[0_0_10px_rgba(229,9,20,0.5)]">
                PRIME
              </span>
              {isNewYear2027Active && <NewYear2027LogoBadge />}
            </div>
          </button>
          {renderHeaderActions()}
        </header>

        {renderTopCategoryBar()}
      </div>

      {topBannerSlot}

      {/* If Category/Audio/Search Filter Active: Responsive Poster Grid */}
      {isFiltered ? (
        <>
          <section className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-4">
            {selectedCategory === 'Anime' ? (() => {
              const spotPool = filteredDramas.slice(0, 6);
              const safeIdx = spotPool.length > 0 ? featuredAnimeIdx % spotPool.length : 0;
              const spotAnime = spotPool[safeIdx];
              const spotAge = spotAnime ? getAgeRatingMeta(spotAnime.ageRating) : null;
              const hasDub = spotAnime
                ? Boolean(
                    spotAnime.telegramHindi ||
                      spotAnime.telegramFanDub ||
                      (spotAnime.availableAudios || []).some((a) => a.toLowerCase().includes('hindi') || a.toLowerCase().includes('fan'))
                  )
                : false;
              const hasSub = spotAnime
                ? Boolean(
                    spotAnime.telegramOrig ||
                      (spotAnime.availableAudios || []).some((a) => a.toLowerCase().includes('orig') || a.toLowerCase().includes('eng'))
                  )
                : false;
              const epCountLabel = spotAnime
                ? isMovieContent(spotAnime)
                  ? 'Full Movie'
                  : spotAnime.totalEpisodes && spotAnime.totalEpisodes > 0
                  ? `${spotAnime.totalEpisodes} Eps`
                  : spotAnime.episodes?.length > 0
                  ? `${spotAnime.episodes.length} Eps`
                  : ''
                : '';
              return (
                <div
                  onMouseEnter={() => setAnimeSpotlightPaused(true)}
                  onMouseLeave={() => setAnimeSpotlightPaused(false)}
                  className="relative overflow-hidden rounded-3xl border border-fuchsia-500/30 bg-gradient-to-br from-[#0e071a] via-[#130a24] to-[#081221] p-4 sm:p-5 shadow-[0_0_50px_rgba(168,85,247,0.22)] space-y-4"
                >
                  <AnimeCyberSakuraBackdrop />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <AsiaFlixAnimeLogo size="lg" />
                        <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-100 text-[10px] font-black">
                          {filteredDramas.length === 1 ? '1 Title' : `${filteredDramas.length} Titles`}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-200/90">
                        Stream Anime in Hindi Dub, Fan Dub &amp; Original Japanese Sub
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAnimeSubFilter('all');
                        onResetFilters();
                      }}
                      className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-bold text-cyan-300 border border-white/15 cursor-pointer shrink-0 transition-colors"
                    >
                      Reset
                    </button>
                  </div>

                  {/* Top Split Hero Spotlight on Anime Category Page */}
                  {spotAnime && (
                    <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-3 rounded-2xl overflow-hidden border border-fuchsia-400/25 bg-[#070812]/90">
                      <div className="lg:col-span-8 relative min-h-[220px] sm:min-h-[280px] overflow-hidden group">
                        <img
                          key={`cat-anime-spot-${spotAnime.id}`}
                          src={
                            spotAnime.backdrop ||
                            spotAnime.heroBanner ||
                            spotAnime.heroBanner2 ||
                            spotAnime.thumbnailUrl ||
                            spotAnime.poster
                          }
                          alt={spotAnime.title}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-cover object-center afp-anime-kenburns"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#070812] via-[#070812]/55 to-black/20" />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#070812]/95 via-[#070812]/45 to-transparent" />
                        <div className="relative z-10 h-full flex flex-col justify-end p-4 sm:p-5 space-y-2 max-w-xl">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#22d3ee] text-[9px] font-black uppercase tracking-wider text-white">
                              AsiaFlix Anime
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/40 text-cyan-200 text-[9px] font-black uppercase">
                              {hasDub && hasSub ? 'SUB | HINDI DUB | FAN DUB' : hasDub ? 'HINDI DUB' : 'SUB'}
                            </span>
                            {spotAge?.is18Plus && (
                              <span className="px-1.5 py-0.5 rounded bg-[#e50914] border border-red-300/60 text-white text-[9px] font-black leading-none">
                                18+
                              </span>
                            )}
                          </div>
                          <h3 className="text-xl sm:text-2xl font-black text-white leading-tight drop-shadow">
                            {spotAnime.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-zinc-200">
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {formatLiveRatingNumber(undefined, spotAnime.rating)}
                            </span>
                            {epCountLabel && (
                              <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] text-zinc-100">
                                {epCountLabel}
                              </span>
                            )}
                            {spotAnime.releaseYear ? <span className="text-zinc-300">{spotAnime.releaseYear}</span> : null}
                          </div>
                          <p className="text-xs text-zinc-200/90 line-clamp-2 leading-relaxed">
                            {spotAnime.synopsis ||
                              'Stream crisp 1080p episodes with Hindi Dub, Fan Dub & Original Japanese Sub.'}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onSelectDrama(spotAnime)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#8b5cf6] to-[#06b6d4] text-white text-xs font-black shadow-[0_6px_22px_rgba(139,92,246,0.45)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                              Watch Now
                            </button>
                            {hasManualTrailer(spotAnime?.trailerUrl) && (
                              <button
                                type="button"
                                onClick={() => setTrailerDrama(spotAnime)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-amber-300/45 text-amber-100 text-xs font-black shadow-[0_0_18px_rgba(245,158,11,0.22)] active:scale-95 transition-all cursor-pointer"
                              >
                                <Film className="w-3.5 h-3.5 text-amber-300" />
                                Trailer
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleWatchlist(spotAnime)}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                isWatchlisted(spotAnime.id)
                                  ? 'bg-amber-400 text-black border-amber-200'
                                  : 'bg-black/50 text-white border-white/20 hover:bg-white/15'
                              }`}
                            >
                              {isWatchlisted(spotAnime.id) ? (
                                <BookmarkCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Bookmark className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="lg:col-span-4 p-2.5 flex flex-row lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto no-scrollbar bg-[#070812]/95 border-t lg:border-t-0 lg:border-l border-white/10">
                        {spotPool.map((item, idx) => {
                          const active = idx === safeIdx;
                          return (
                            <button
                              key={`cat-spot-pill-${item.id}`}
                              type="button"
                              onClick={() => {
                                setAnimeSpotlightPaused(true);
                                setFeaturedAnimeIdx(idx);
                              }}
                              className={`flex items-center gap-2.5 p-1.5 rounded-xl border text-left transition-all cursor-pointer shrink-0 w-[180px] lg:w-full ${
                                active
                                  ? 'bg-gradient-to-r from-violet-600/35 to-cyan-600/25 border-cyan-300/60 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
                                  : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]'
                              }`}
                            >
                              <img
                                src={item.poster || item.thumbnailUrl || item.backdrop}
                                alt={item.title}
                                className="w-10 h-14 rounded-lg object-cover shrink-0 bg-zinc-900"
                                loading="lazy"
                                decoding="async"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-black text-white line-clamp-2 leading-tight">
                                  {item.title}
                                </p>
                                <span className="text-[9.5px] font-bold text-amber-300 inline-flex items-center gap-0.5 mt-0.5">
                                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                  {formatLiveRatingNumber(undefined, item.rating)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Quick Mood/Audio Filter Chips */}
                  <div className="relative flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'hindi', label: 'Hindi Dub' },
                      { id: 'fandub', label: 'Fan Dub' },
                      { id: 'sub', label: 'Eng Sub' },
                      { id: 'action', label: 'Action' },
                      { id: 'romance', label: 'Romance' },
                      { id: 'movies', label: 'Movies' },
                    ] as const).map((sub) => {
                      const activeSub = animeSubFilter === sub.id;
                      return (
                        <button
                          key={`anime-sub-${sub.id}`}
                          type="button"
                          onClick={() => setAnimeSubFilter(sub.id)}
                          className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                            activeSub
                              ? 'bg-gradient-to-r from-[#e50914] via-[#8b5cf6] to-[#06b6d4] text-white border-white/30 shadow-[0_0_16px_rgba(139,92,246,0.45)]'
                              : 'bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200 border-white/10'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })() : (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-xl font-extrabold text-white truncate">
                    {selectedCategory !== 'all'
                      ? selectedCategory
                      : selectedAudio !== 'all'
                      ? selectedAudio
                      : selectedStatus !== 'all'
                      ? selectedStatus
                      : 'Filtered Results'}
                  </h2>
                  <p className="text-xs text-zinc-400">{filteredDramas.length} titles available</p>
                </div>
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.07] backdrop-blur-md hover:bg-white/[0.14] text-xs font-bold text-[#ff1e56] border border-white/15 cursor-pointer shrink-0"
                >
                  Reset
                </button>
              </div>
            )}

            {(() => {
              const displayedFiltered =
                selectedCategory === 'Anime' && animeSubFilter !== 'all'
                  ? filteredDramas.filter((d) => {
                      const hay = `${d.title} ${d.subCategory || ''} ${d.synopsis || ''} ${(d.tags || []).join(' ')} ${(d.hashtags || []).join(' ')}`.toLowerCase();
                      if (animeSubFilter === 'hindi') {
                        return (
                          Boolean(d.telegramHindi) ||
                          d.defaultAudio === 'Hindi Dubbed' ||
                          (d.availableAudios || []).some((a) => a === 'Hindi Dubbed')
                        );
                      }
                      if (animeSubFilter === 'fandub') {
                        return (
                          Boolean(d.telegramFanDub) ||
                          d.defaultAudio === 'Hindi Fan Dubbed' ||
                          (d.availableAudios || []).some((a) => a.toLowerCase().includes('fan'))
                        );
                      }
                      if (animeSubFilter === 'sub') {
                        return (
                          Boolean(d.telegramOrig) ||
                          d.defaultAudio === 'Original / Eng Sub' ||
                          (d.availableAudios || []).some((a) => a.toLowerCase().includes('original') || a.toLowerCase().includes('eng'))
                        );
                      }
                      if (animeSubFilter === 'action') return /action|shonen|shounen|fight|battle|demon|ninja|sword|hunter/i.test(hay);
                      if (animeSubFilter === 'isekai') return /isekai|fantasy|magic|reincarnat|dungeon|demon lord|world|cultivat|donghua/i.test(hay);
                      if (animeSubFilter === 'romance') return /romance|love|school|slice of life|comedy|rom-com/i.test(hay);
                      if (animeSubFilter === 'movies') return Boolean(d.isMovie || /movie|film/i.test(d.subCategory || ''));
                      return true;
                    })
                  : filteredDramas;

              if (displayedFiltered.length === 0) {
                return (
                  <div className="py-16 px-4 text-center rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 space-y-3">
                    <p className="text-sm font-bold text-zinc-200">No titles match this filter.</p>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAnimeSubFilter('all');
                          onResetFilters();
                        }}
                        className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer"
                      >
                        Show All Titles
                      </button>
                      <button
                        type="button"
                        onClick={onOpenRequest}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-bold cursor-pointer"
                      >
                        Request Drama
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-4">
                  {displayedFiltered.map((d) => {
                    const gridAudio: 'hindi' | 'fandub' | 'orig' | undefined =
                      selectedAudio === 'Original / Eng Sub' || (selectedCategory === 'Anime' && animeSubFilter === 'sub')
                        ? 'orig'
                        : selectedAudio === 'Hindi Fan Dubbed' || selectedAudio === 'Fan Dubbed' || (selectedCategory === 'Anime' && animeSubFilter === 'fandub')
                        ? 'fandub'
                        : selectedAudio === 'Hindi Dubbed' || (selectedCategory === 'Anime' && animeSubFilter === 'hindi')
                        ? 'hindi'
                        : undefined;
                    return (
                      <AppPosterCard
                      key={`app-grid-${d.id}`}
                      drama={d}
                      onSelectDrama={onSelectDrama}
                      onToggleWatchlist={onToggleWatchlist}
                      isWatchlisted={isWatchlisted(d.id)}
                      inGrid={true}
                      rowAudio={gridAudio}
                    />
                  );
                })}
              </div>
              );
            })()}
          </section>
        </>
      ) : (
        <>
          {/* 1. Edge-to-Edge Full-Width 16:9 Mobile Hero Banner + Bottom Pagination Dots Below */}
          {activeSlide && heroDrama && (
            <div className="max-w-[1440px] mx-auto w-full">
              <div className="relative mx-0 sm:mx-3">
                {/* Cinema Ambilight Glow Behind Hero Card (Desktop only for 60fps mobile) */}
                <div
                  aria-hidden="true"
                  className="hidden sm:block pointer-events-none absolute -inset-1.5 rounded-3xl bg-gradient-to-r from-[#e50914]/25 via-[#ff1e56]/20 to-[#ff7a00]/20 blur-lg opacity-65"
                />
                <section
                  onTouchStart={(e) => {
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartXRef.current === null || heroSlides.length <= 1) return;
                    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                    const delta = endX - touchStartXRef.current;
                    touchStartXRef.current = null;
                    if (Math.abs(delta) > 40) {
                      if (delta < 0) {
                        setHeroIdx((i) => (i + 1) % heroSlides.length);
                      } else {
                        setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length);
                      }
                    }
                  }}
                  className="afp-hero-stage w-full aspect-video md:aspect-auto md:h-[68vh] lg:h-[72vh] max-h-[620px] relative rounded-none border-0 sm:rounded-2xl sm:border sm:border-white/15 overflow-hidden shadow-2xl bg-[#07070c] backdrop-blur-xl select-none"
                >
                  {/* Strict Phone (16:9 Hero Banner 2 / Home Banner 2) vs Laptop/Desktop (21:9 Hero Banner) */}
                  <SmartImage
                    key={activeSlide.id + (isPhoneViewport ? '-phone' : '-desktop')}
                    urls={
                      isPhoneViewport
                        ? [
                            activeSlide.backdropUrl2,
                            heroDrama.heroBanner2,
                            heroDrama.thumbnailUrl,
                            activeSlide.backdropUrl,
                            heroDrama.heroBanner,
                            heroDrama.backdrop,
                            heroDrama.poster,
                            activeSlide.posterUrl,
                            liveHeroMeta?.backdropUrl,
                            liveHeroMeta?.posterUrl,
                          ]
                        : [
                            activeSlide.backdropUrl,
                            heroDrama.heroBanner,
                            activeSlide.backdropUrl2,
                            heroDrama.heroBanner2,
                            heroDrama.backdrop,
                            heroDrama.thumbnailUrl,
                            heroDrama.poster,
                            activeSlide.posterUrl,
                            liveHeroMeta?.backdropUrl,
                            liveHeroMeta?.posterUrl,
                          ]
                    }
                    alt={activeSlide.title}
                    loading="eager"
                    fetchPriority="high"
                    wsrvSuffix="&w=1400&output=webp&n=-1"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-700"
                    renderFallback={() => (
                      <div className="absolute inset-0 bg-gradient-to-br from-[#2a0814] via-[#130a18] to-[#07070c]" />
                    )}
                  />

                  {/* Smooth Dark Gradient ONLY on Left 50% and Bottom 35% (Right Faces Stay Bright) */}
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-[62%] bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

                  {/* Compact Bottom-Left Overlay Content (Keeps 65%+ of 16:9 Artwork Unobstructed) */}
                  <div className="relative z-20 p-4 sm:p-7 flex flex-col justify-end h-full max-w-[90%] sm:max-w-[54%] pb-3 sm:pb-4 md:pb-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] sm:text-xs font-black tracking-[0.18em] text-[#ff1e56] uppercase">
                        {activeSlide.badge && !activeSlide.badge.includes(',') && activeSlide.badge.length < 22
                          ? `🔥 ${activeSlide.badge.replace(/^🔥\s*/i, '')}`
                          : isMovieContent(heroDrama)
                          ? '🎥 FULL MOVIE'
                          : heroDrama.category
                          ? `🎬 ${heroDrama.category.toUpperCase()}`
                          : '🎬 SERIES'}
                      </span>
                      {(heroDrama.rating || liveHeroMeta?.rating) && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/70 text-amber-300 text-[10px] font-extrabold shadow-[0_0_12px_rgba(251,191,36,0.35)]">
                          <span>★</span>
                          <span>{formatLiveRatingNumber(liveHeroMeta?.rating, heroDrama.rating)}</span>
                        </span>
                      )}
                    </div>

                    <h1
                      className={`text-xl sm:text-3xl md:text-4xl leading-[1.08] line-clamp-2 no-underline mt-1 ${getPosterTitleStyleClass(
                        heroDrama
                      )}`}
                    >
                      {heroDrama.title || liveHeroMeta?.title || liveHeroMeta?.officialTitle}
                    </h1>

                    {heroMetaParts && (
                      <p className="text-[10px] sm:text-xs text-gray-200 font-semibold mt-1 truncate">
                        {heroMetaParts}
                      </p>
                    )}

                    <p className="text-[11px] sm:text-xs text-white/75 line-clamp-2 mt-1 leading-snug drop-shadow">
                      {heroDrama.synopsis || liveHeroMeta?.overview || activeSlide.synopsis}
                    </p>

                    {/* Clean 2-Button Action Row */}
                    <div className="flex items-center gap-2 mt-2.5 sm:mt-3">
                      <button
                        type="button"
                        onClick={() => onSelectDrama(heroDrama, 1)}
                        className="bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white text-xs sm:text-sm font-extrabold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-[0_0_20px_rgba(229,9,20,0.5)] active:scale-95 transition-all cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>{t('play')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectDrama(heroDrama)}
                        className="bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs sm:text-sm font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>{t('moreInfo')}</span>
                      </button>
                    </div>
                  </div>
                </section>
              </div>

              {/* Pagination Dots Centered Below Hero Buttons / Banner */}
              {heroSlides.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 pt-2.5 pb-0.5">
                  {heroSlides.map((sl, sIdx) => (
                    <button
                      key={`dot-${sl.id}-${sIdx}`}
                      type="button"
                      onClick={() => setHeroIdx(sIdx)}
                      aria-label={`Hero slide ${sIdx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        sIdx === heroIdx % heroSlides.length
                          ? 'w-5 bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.65)]'
                          : 'w-1.5 bg-white/30 hover:bg-white/65'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 1B. Followed Series New Episode Drops */}
          {followedNewDropDramas.length > 0 && (
            <section id="app-sec-followed-drops" className="afp-home-section px-3 sm:px-6 max-w-[1440px] mx-auto w-full space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
                  <span>🔔 New Episodes Dropped for You</span>
                  <span className="text-[11px] font-black bg-[#e50914] text-white px-2 py-0.5 rounded-full">
                    {followedNewDropDramas.length}
                  </span>
                </h2>
              </div>
              <div className="flex items-stretch gap-3 overflow-x-auto pb-1 no-scrollbar">
                {followedNewDropDramas.map((d) => {
                  const fEntry = followedSeriesMap[d.id];
                  const newDelta = Math.max(1, (d.episodes?.length || 0) - (fEntry?.lastSeenEpCount || 0));
                  return (
                    <button
                      key={`app-followed-drop-${d.id}`}
                      type="button"
                      onClick={() => onSelectDrama(d)}
                      className="w-[132px] sm:w-[152px] shrink-0 text-left rounded-2xl bg-white/[0.05] border border-white/15 hover:border-[#ff1e56]/60 overflow-hidden shadow-lg cursor-pointer group flex flex-col"
                    >
                      <div className="relative w-full aspect-[2/3] bg-zinc-900 overflow-hidden">
                        <SmartImage
                          urls={[d.poster, d.thumbnailUrl, d.heroBanner, d.backdrop]}
                          alt={d.title}
                          wsrvSuffix="&w=360&h=540&fit=cover&output=webp&n=-1"
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[10px] font-black shadow-md">
                          +{newDelta} NEW EP
                        </span>
                      </div>
                      <div className="p-2 flex-1 flex flex-col justify-between gap-0.5">
                        <p className="text-xs font-black text-white line-clamp-2 leading-snug">
                          {d.title}
                        </p>
                        <p className="text-[10px] text-emerald-300 font-bold">
                          Ep {d.episodes?.length || 0} Live
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. Continue Watching Featured Card + See All */}
          {primaryContinueDrama && (
            <section id="app-sec-continue" className="afp-home-section px-3 sm:px-6 max-w-[1440px] mx-auto w-full space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                  {t('continueWatching')}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenProfile?.()}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-[#ff1e56] hover:text-[#ff7a00] cursor-pointer"
                >
                  <span>{t('seeAll')}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div
                onClick={() =>
                  onSelectDrama(primaryContinueDrama, primaryContinueTs?.ep || 1)
                }
                className="flex items-center gap-3 p-2.5 sm:p-3 rounded-2xl bg-white/[0.05] max-md:bg-[#0c0e18] backdrop-blur-xl border border-white/15 hover:border-[#ff1e56]/50 shadow-xl cursor-pointer group transition-all"
              >
                <div className="relative w-32 sm:w-44 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                  <SmartImage
                    urls={[
                      primaryContinueDrama.thumbnailUrl,
                      primaryContinueTs?.ep
                        ? primaryContinueDrama.episodeThumbnails?.[primaryContinueTs.ep]
                        : undefined,
                      primaryContinueDrama.heroBanner2,
                      primaryContinueDrama.heroBanner,
                      primaryContinueDrama.backdrop,
                      primaryContinueDrama.poster,
                    ]}
                    alt={primaryContinueDrama.title}
                    wsrvSuffix="&w=640&output=webp&n=-1"
                    className="w-full h-full object-cover object-[center_18%] group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-white truncate">
                        {primaryContinueDrama.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-zinc-400 font-semibold mt-0.5">
                        {isMovieContent(primaryContinueDrama)
                          ? `Full Movie • ${continueRemainingMins} ${t('minRemaining')}`
                          : `S1 E${primaryContinueTs?.ep || 1} • ${continueRemainingMins} ${t('minRemaining')}`}
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                    <div
                      style={{ width: `${continueProgressPct}%` }}
                      className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] rounded-full"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] font-bold text-zinc-400">
                      {primaryContinueTs?.track || primaryContinueDrama.defaultAudio}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDrama(primaryContinueDrama, primaryContinueTs?.ep || 1);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[11px] font-black shadow-[0_0_16px_rgba(229,9,20,0.45)] cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>{t('resume')}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3. My List Horizontal Poster Row */}
          {myListDramas.length > 0 && (
            <AppCatalogRow
              id="app-sec-mylist"
              title={t('myList')}
              dramas={myListDramas}
              onSelectDrama={onSelectDrama}
              onToggleWatchlist={onToggleWatchlist}
              isWatchlisted={isWatchlisted}
              seeAllAction={onOpenWatchlist}
              onViewAll={openCategoryExplorer}
            />
          )}

          {/* 4. Top 10 Trending Spotlight Strip */}
          {top10Spotlight.length > 0 && (
            <section id="app-sec-trending" className="afp-home-section max-w-[1440px] mx-auto px-3 sm:px-6 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-1 h-5 rounded-full bg-gradient-to-b from-[#ff1e56] to-[#e50914] shrink-0 shadow-[0_0_10px_rgba(255,30,86,0.5)]" />
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                      {t('top10Trending')}
                    </h2>
                    <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-zinc-400 font-semibold truncate">
                      Most-watched series right now on AsiaFlix Prime
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openCategoryExplorer({ title: t('top10Trending'), dramas: top10Spotlight })}
                  className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-full bg-[#0b0d16]/85 max-md:bg-[#0c0e18] hover:bg-[#e50914]/20 backdrop-blur-xl border border-white/[0.11] hover:border-[#ff1e56]/55 text-[11px] font-bold text-zinc-200 hover:text-white shrink-0 cursor-pointer transition-all"
                >
                  <span>View All ({top10Spotlight.length})</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#ff3b6b]" />
                </button>
              </div>

              <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-2 snap-x">
                {top10Spotlight.map((drama, idx) => (
                  <AppPosterCard
                    key={`top10-${drama.id}`}
                    drama={drama}
                    onSelectDrama={onSelectDrama}
                    onToggleWatchlist={onToggleWatchlist}
                    isWatchlisted={isWatchlisted(drama.id)}
                    rankNumber={idx + 1}
                  />
                ))}
              </div>
            </section>
          )}

          {/* 6. Weekly Airing Schedule */}
          <div id="app-sec-schedule">
            <WeekendMegaLineupSection
              weekendDramas={weekendDramas}
              onSelectDrama={onSelectDrama}
              onToggleWatchlist={onToggleWatchlist}
              isWatchlisted={isWatchlisted}
              onOpenAdminWeekend={onOpenAdminWeekend}
              announcementText={weekendAnnouncement}
              timingText={weekendTiming}
              isActive={weekendActive}
              isAdminAuthenticated={isAdminAuthenticated}
              isAppMode={true}
            />
          </div>

          {/* 7. Organized Catalog Poster Rows */}
          <AppCatalogRow
            id="app-sec-recommended"
            title={t('recommendedForYou')}
            subtitle="Handpicked VIP series and top-rated releases"
            dramas={recommendedDramas}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-hindi"
            title={t('hindiDubbedCollection')}
            subtitle="Crystal clear official Hindi audio in 1080p"
            dramas={hindiDubbedList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
            rowAudio="hindi"
          />

          {adConfig?.enabled && adConfig.showMidCatalogBanners !== false && (
            <div className="px-3 sm:px-6 max-w-[1440px] mx-auto w-full">
              <AdBannerSlot
                slot="home"
                adConfig={adConfig}
                isPhoneDevice={isPhoneViewport}
              />
            </div>
          )}

          <AppCatalogRow
            id="app-sec-kdrama"
            title={`🇰🇷 ${t('kdramas')}`}
            dramas={kdramaList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-cdrama"
            title={`🇨🇳 ${t('cdramas')}`}
            dramas={cdramaList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          {animeList.length > 0 && (() => {
            const filteredHomeAnime =
              animeSubFilter === 'all'
                ? animeList
                : animeList.filter((d) => {
                    const hay = `${d.title} ${d.subCategory || ''} ${d.synopsis || ''} ${(d.tags || []).join(' ')} ${(d.hashtags || []).join(' ')}`.toLowerCase();
                    if (animeSubFilter === 'hindi') {
                      return (
                        Boolean(d.telegramHindi) ||
                        d.defaultAudio === 'Hindi Dubbed' ||
                        (d.availableAudios || []).some((a) => a === 'Hindi Dubbed')
                      );
                    }
                    if (animeSubFilter === 'fandub') {
                      return (
                        Boolean(d.telegramFanDub) ||
                        d.defaultAudio === 'Hindi Fan Dubbed' ||
                        d.defaultAudio === 'Fan Dubbed' ||
                        (d.availableAudios || []).some((a) => a.toLowerCase().includes('fan'))
                      );
                    }
                    if (animeSubFilter === 'sub') {
                      return (
                        Boolean(d.telegramOrig) ||
                        d.defaultAudio === 'Original / Eng Sub' ||
                        (d.availableAudios || []).some((a) => a.toLowerCase().includes('original') || a.toLowerCase().includes('eng'))
                      );
                    }
                    if (animeSubFilter === 'action') return /action|shonen|shounen|fight|battle|demon|ninja|sword|hunter/i.test(hay);
                    if (animeSubFilter === 'romance') return /romance|love|school|slice of life|comedy|rom-com/i.test(hay);
                    if (animeSubFilter === 'movies') return Boolean(d.isMovie || /movie|film/i.test(d.subCategory || ''));
                    return true;
                  });
            const spotPool = animeList.slice(0, 6);
            const safeIdx = spotPool.length > 0 ? featuredAnimeIdx % spotPool.length : 0;
            const spotAnime = spotPool[safeIdx] || animeList[0];
            const spotAge = getAgeRatingMeta(spotAnime.ageRating);
            const spotHasDub = Boolean(
              spotAnime.telegramHindi ||
                spotAnime.telegramFanDub ||
                (spotAnime.availableAudios || []).some((a) => a.toLowerCase().includes('hindi') || a.toLowerCase().includes('fan'))
            );
            const spotHasSub = Boolean(
              spotAnime.telegramOrig ||
                (spotAnime.availableAudios || []).some((a) => a.toLowerCase().includes('orig') || a.toLowerCase().includes('eng'))
            );
            const spotEpLabel = isMovieContent(spotAnime)
              ? 'Full Movie'
              : spotAnime.totalEpisodes && spotAnime.totalEpisodes > 0
              ? `${spotAnime.totalEpisodes} Eps`
              : spotAnime.episodes?.length > 0
              ? `${spotAnime.episodes.length} Eps`
              : '';
            return (
              <section
                id="app-sec-anime"
                onMouseEnter={() => setAnimeSpotlightPaused(true)}
                onMouseLeave={() => setAnimeSpotlightPaused(false)}
                className="relative overflow-hidden mx-3 sm:mx-6 max-w-[1440px] lg:mx-auto rounded-3xl border border-fuchsia-500/30 bg-gradient-to-br from-[#0e071a] via-[#130a24] to-[#081221] p-3.5 sm:p-5 shadow-[0_0_50px_rgba(168,85,247,0.22)] space-y-4"
              >
                <AnimeCyberSakuraBackdrop />

                {/* Header Row */}
                <div className="relative flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AsiaFlixAnimeLogo size="md" />
                    <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-black bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-100 shrink-0">
                      {animeList.length === 1 ? '1 Title' : `${animeList.length} Titles`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAnimeSubFilter('all');
                      onSelectAppQuickChip?.('Anime');
                    }}
                    className="text-[11px] sm:text-xs font-extrabold text-cyan-300 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Explore All Anime →
                  </button>
                </div>

                {/* ALWAYS-VISIBLE Top Split Hero Spotlight (Works for 1, 8, or 100+ titles!) */}
                <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                  <div className="lg:col-span-8 relative min-h-[250px] sm:min-h-[320px] rounded-2xl overflow-hidden border border-fuchsia-400/30 bg-[#070812] group">
                    <img
                      key={`home-anime-spot-${spotAnime.id}`}
                      src={
                        spotAnime.backdrop ||
                        spotAnime.heroBanner ||
                        spotAnime.heroBanner2 ||
                        spotAnime.thumbnailUrl ||
                        spotAnime.poster
                      }
                      alt={spotAnime.title}
                      className="absolute inset-0 w-full h-full object-cover object-center afp-anime-kenburns"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#070812] via-[#070812]/55 to-black/20" />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#070812]/95 via-[#070812]/40 to-transparent" />

                    <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#22d3ee] text-[9px] font-black uppercase tracking-wider text-white shadow">
                          AsiaFlix Anime
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/40 text-cyan-200 text-[9px] font-black uppercase">
                          {spotHasDub && spotHasSub ? 'SUB | HINDI DUB | FAN DUB' : spotHasDub ? 'HINDI DUB' : 'SUB'}
                        </span>
                        {spotAge.is18Plus && (
                          <span className="px-1.5 py-0.5 rounded bg-[#e50914] border border-red-300/60 text-white text-[9px] font-black leading-none">
                            18+
                          </span>
                        )}
                      </div>

                      <div className="space-y-2 max-w-xl">
                        <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight drop-shadow">
                          {spotAnime.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-zinc-200">
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {formatLiveRatingNumber(undefined, spotAnime.rating)}
                          </span>
                          {spotEpLabel && (
                            <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-extrabold text-zinc-100">
                              {spotEpLabel}
                            </span>
                          )}
                          {spotAnime.releaseYear ? (
                            <span className="text-zinc-300">{spotAnime.releaseYear}</span>
                          ) : null}
                        </div>
                        <p className="text-xs text-zinc-200/90 line-clamp-2 sm:line-clamp-3 leading-relaxed">
                          {spotAnime.synopsis ||
                            'Stream crisp 1080p episodes with Hindi Dub, Fan Dub & Original Japanese Sub on AsiaFlix Prime.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onSelectDrama(spotAnime)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#8b5cf6] to-[#06b6d4] text-white text-xs font-black shadow-[0_6px_22px_rgba(139,92,246,0.45)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                            Watch Now
                          </button>
                          {hasManualTrailer(spotAnime?.trailerUrl) && (
                            <button
                              type="button"
                              onClick={() => setTrailerDrama(spotAnime)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-amber-300/45 text-amber-100 text-xs font-black shadow-[0_0_18px_rgba(245,158,11,0.22)] active:scale-95 transition-all cursor-pointer"
                            >
                              <Film className="w-3.5 h-3.5 text-amber-300" />
                              Trailer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleWatchlist(spotAnime)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black border transition-colors cursor-pointer ${
                              isWatchlisted(spotAnime.id)
                                ? 'bg-amber-400 text-black border-amber-200'
                                : 'bg-black/55 text-white border-white/20 hover:bg-white/15'
                            }`}
                          >
                            {isWatchlisted(spotAnime.id) ? (
                              <BookmarkCheck className="w-3.5 h-3.5" />
                            ) : (
                              <Bookmark className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {isWatchlisted(spotAnime.id) ? 'In My List' : '+ My List'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Selectable Mini-Thumb Switcher */}
                  <div className="lg:col-span-4 flex flex-col gap-2 bg-[#070812]/85 border border-white/10 rounded-xl p-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-violet-200">
                        Featured Spotlight
                      </span>
                      <span className="text-[9.5px] font-bold text-cyan-300/90">
                        {animeSpotlightPaused ? 'Paused' : 'Auto 8s'}
                      </span>
                    </div>
                    <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto no-scrollbar pb-0.5 flex-1">
                      {spotPool.map((d, idx) => {
                        const isActive = idx === safeIdx;
                        const dAge = getAgeRatingMeta(d.ageRating);
                        const dHasDub = Boolean(
                          d.telegramHindi ||
                            d.telegramFanDub ||
                            (d.availableAudios || []).some((a) => a.toLowerCase().includes('hindi') || a.toLowerCase().includes('fan'))
                        );
                        return (
                          <button
                            key={`anime-spot-btn-${d.id}`}
                            type="button"
                            onClick={() => {
                              setAnimeSpotlightPaused(true);
                              if (isActive) onSelectDrama(d);
                              else setFeaturedAnimeIdx(idx);
                            }}
                            className={`relative overflow-hidden flex items-center gap-2.5 p-1.5 rounded-xl border text-left transition-all cursor-pointer shrink-0 w-[188px] lg:w-full ${
                              isActive
                                ? 'bg-gradient-to-r from-fuchsia-600/30 via-violet-600/25 to-cyan-600/20 border-cyan-300/65 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
                                : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09] hover:border-white/20'
                            }`}
                          >
                            {isActive && !animeSpotlightPaused && (
                              <span
                                key={`spot-prog-${spotAnime.id}`}
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#22d3ee] afp-anime-progress"
                              />
                            )}
                            <div className="relative w-11 h-16 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
                              <img
                                src={d.poster || d.thumbnailUrl || d.backdrop}
                                alt={d.title}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                decoding="async"
                              />
                              {dAge.is18Plus && (
                                <span className="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-[#e50914] text-white text-[7.5px] font-black leading-none">
                                  18+
                                </span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0 space-y-0.5">
                              <h4 className="text-[11px] font-black text-white line-clamp-2 leading-tight">
                                {d.title}
                              </h4>
                              <div className="flex items-center gap-1.5 text-[9.5px] font-bold">
                                <span className="inline-flex items-center gap-0.5 text-amber-300">
                                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                  {formatLiveRatingNumber(undefined, d.rating)}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-violet-500/25 text-violet-100 text-[8.5px] font-extrabold uppercase">
                                  {dHasDub ? 'DUB' : 'SUB'}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Quick Mood/Audio Filter Chips */}
                <div className="relative flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'hindi', label: 'Hindi Dub' },
                    { id: 'fandub', label: 'Fan Dub' },
                    { id: 'sub', label: 'Eng Sub' },
                    { id: 'action', label: 'Action' },
                    { id: 'romance', label: 'Romance' },
                    { id: 'movies', label: 'Movies' },
                  ] as const).map((chip) => {
                    const active = animeSubFilter === chip.id;
                    return (
                      <button
                        key={`home-anime-chip-${chip.id}`}
                        type="button"
                        onClick={() => setAnimeSubFilter(chip.id)}
                        className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#e50914] via-[#8b5cf6] to-[#06b6d4] text-white border-white/30 shadow-[0_0_16px_rgba(139,92,246,0.45)]'
                            : 'bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200 border-white/10'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {/* Refined 2:3 Anime Poster Cards */}
                {filteredHomeAnime.length === 0 ? (
                  <div className="relative py-8 text-center rounded-xl bg-black/35 border border-white/10">
                    <p className="text-xs font-bold text-zinc-300">No anime match this filter yet.</p>
                  </div>
                ) : (
                  <div className="relative flex items-stretch gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar pb-1">
                    {filteredHomeAnime.slice(0, 24).map((d) => {
                      const dAge = getAgeRatingMeta(d.ageRating);
                      const dHasDub = Boolean(
                        d.telegramHindi ||
                          d.telegramFanDub ||
                          (d.availableAudios || []).some((a) => a.toLowerCase().includes('hindi') || a.toLowerCase().includes('fan'))
                      );
                      const dHasSub = Boolean(
                        d.telegramOrig ||
                          (d.availableAudios || []).some((a) => a.toLowerCase().includes('orig') || a.toLowerCase().includes('eng'))
                      );
                      const cardAudioPill = dHasDub && dHasSub ? 'DUB · SUB' : dHasDub ? 'DUB' : 'SUB';
                      return (
                        <article
                          key={`anime-card-${d.id}`}
                          onClick={() => onSelectDrama(d)}
                          className="group relative w-[124px] sm:w-[152px] shrink-0 flex flex-col rounded-xl overflow-hidden bg-[#0a0b16] border border-white/10 hover:border-fuchsia-400/60 hover:-translate-y-1.5 hover:shadow-[0_12px_28px_rgba(168,85,247,0.34),0_0_12px_rgba(34,211,238,0.25)] transition-transform transition-colors duration-300 cursor-pointer will-change-transform"
                        >
                          <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-950">
                            <img
                              src={d.poster || d.thumbnailUrl || d.backdrop}
                              alt={d.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              loading="lazy"
                              decoding="async"
                            />
                            {/* Diagonal holographic sheen sweep on hover (GPU transform only) */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/20 to-transparent afp-anime-card-sheen"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0b16] via-transparent to-black/25" />
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/85 border border-cyan-300/35 text-cyan-200 text-[8.5px] font-black tracking-wide uppercase">
                              {cardAudioPill}
                            </span>
                            <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/80 border border-white/15 text-amber-300 text-[9px] font-bold shrink-0">
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                {formatLiveRatingNumber(undefined, d.rating)}
                              </span>
                              {dAge.is18Plus && (
                                <span className="shrink-0 inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-[#e50914] border border-red-300/60 text-white text-[8.5px] font-black leading-none">
                                  18+
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="p-2 flex flex-col gap-0.5 min-w-0">
                            <h3 className="text-[11.5px] sm:text-xs font-bold text-white line-clamp-2 leading-tight group-hover:text-cyan-200 transition-colors">
                              {d.title}
                            </h3>
                            <p className="text-[9.5px] text-zinc-400 font-medium truncate">
                              {d.releaseYear || 'Anime'}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          <AppCatalogRow
            id="app-sec-ongoing"
            title={t('ongoingDrops')}
            dramas={ongoingDramas}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-fandub"
            title={t('hindiFanDubbed')}
            dramas={fanDubbedList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
            rowAudio="fandub"
          />

          <AppCatalogRow
            id="app-sec-orig"
            title={t('originalAudio')}
            dramas={origEngSubList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
            rowAudio="orig"
          />

          <AppCatalogRow
            id="app-sec-movies"
            title={t('asianMovies')}
            dramas={asianMoviesList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-hollybolly"
            title={t('hollyBolly')}
            dramas={hollyBollyList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-other"
            title="🌏 Other Series (J-Drama, T-Drama & More...)"
            dramas={otherSeriesList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-coming"
            title="⏳ Coming Soon & Premieres"
            dramas={comingSoonDramas}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          <AppCatalogRow
            id="app-sec-completed"
            title="🟢 Completed Full Series"
            dramas={completedList}
            onSelectDrama={onSelectDrama}
            onToggleWatchlist={onToggleWatchlist}
            isWatchlisted={isWatchlisted}
            onViewAll={openCategoryExplorer}
          />

          {adConfig?.enabled && adConfig.showMidCatalogBanners !== false && (
            <div className="px-3 sm:px-6 max-w-[1440px] mx-auto w-full pt-2">
              <AdBannerSlot
                slot="footer"
                adConfig={adConfig}
                isPhoneDevice={isPhoneViewport}
              />
            </div>
          )}
        </>
      )}

      {/* Full-Screen Frosted Category Explorer Grid Modal */}
      {expandedRow && (
        <div
          className="fixed inset-0 z-[100060] bg-black/88 max-md:bg-[#06070d] backdrop-blur-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="shrink-0 bg-[#080a12]/92 max-md:bg-[#07080f] backdrop-blur-2xl border-b border-white/[0.1] px-3 sm:px-6 py-3 space-y-2.5">
            <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1 h-6 rounded-full bg-gradient-to-b from-[#ff1e56] to-[#e50914] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-base sm:text-xl font-black text-white truncate">
                    {expandedRow.title}
                  </h2>
                  <p className="text-[11px] text-zinc-400 font-semibold">
                    Showing {expandedExplorerDramas.length} of {expandedRow.dramas.length} titles
                    {expandedYear !== 'all' ? ` · ${expandedYear}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExpandedRow(null)}
                className="w-9 h-9 rounded-full bg-white/[0.07] hover:bg-[#e50914] text-white border border-white/[0.12] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label="Close Explorer Grid"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={expandedSearch}
                  onChange={(e) => setExpandedSearch(e.target.value)}
                  placeholder={`Search inside ${expandedRow.title}...`}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0e111c] border border-white/[0.11] text-xs sm:text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-[#ff1e56]/75"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {(
                  [
                    { id: 'all', label: 'All Titles' },
                    { id: 'top_rated', label: '⭐ Top Rated' },
                    { id: 'latest', label: '🆕 Latest' },
                  ] as const
                ).map((sortOpt) => (
                  <button
                    key={sortOpt.id}
                    type="button"
                    onClick={() => setExpandedSort(sortOpt.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
                      expandedSort === sortOpt.id
                        ? 'bg-[#e50914] text-white border-red-400/50 shadow-[0_0_12px_rgba(229,9,20,0.4)]'
                        : 'bg-[#0e111c] text-zinc-300 border-white/[0.11] hover:border-white/25'
                    }`}
                  >
                    {sortOpt.label}
                  </button>
                ))}
                {expandedAvailableYears.length > 0 && (
                  <select
                    value={expandedYear}
                    onChange={(e) => setExpandedYear(e.target.value)}
                    aria-label="Filter by release year"
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer outline-none transition-all ${
                      expandedYear !== 'all'
                        ? 'bg-[#e50914] text-white border-red-400/50 shadow-[0_0_12px_rgba(229,9,20,0.35)]'
                        : 'bg-[#0e111c] text-zinc-200 border-white/[0.11] hover:border-white/25'
                    }`}
                  >
                    <option value="all" className="bg-[#0b0d16] text-white">All Years ▾</option>
                    {expandedAvailableYears.map((yr) => (
                      <option key={`exp-yr-${yr}`} value={String(yr)} className="bg-[#0b0d16] text-white">
                        {yr}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 pb-24 sm:pb-8">
            <div className="max-w-[1440px] mx-auto">
              {expandedExplorerDramas.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-[#0a0c14] border border-white/[0.09] space-y-2">
                  <p className="text-sm font-bold text-zinc-300">
                    No titles match{expandedSearch ? ` "${expandedSearch}"` : ''}{expandedYear !== 'all' ? ` in ${expandedYear}` : ''}
                  </p>
                  {(expandedSearch || expandedYear !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedSearch('');
                        setExpandedYear('all');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-[#e50914] text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
                  {expandedExplorerDramas.map((d) => (
                    <AppPosterCard
                      key={`explorer-${expandedRow.title}-${d.id}`}
                      drama={d}
                      onSelectDrama={(picked) => {
                        setExpandedRow(null);
                        onSelectDrama(picked);
                      }}
                      onToggleWatchlist={onToggleWatchlist}
                      isWatchlisted={isWatchlisted(d.id)}
                      inGrid={true}
                      rowAudio={expandedRow.rowAudio}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <TrailerLightboxModal
        drama={trailerDrama}
        isOpen={Boolean(trailerDrama)}
        onClose={() => setTrailerDrama(null)}
        onStartWatching={(picked) => onSelectDrama(picked)}
      />
    </div>
  );
};
