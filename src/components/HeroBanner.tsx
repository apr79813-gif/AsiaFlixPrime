import React, { useState, useEffect, useRef } from 'react';
import { DramaItem, HeroBannerSlide, WatchlistStatus } from '../types/drama';
import { 
  Play, 
  Bookmark, 
  BookmarkCheck, 
  Info, 
  ChevronLeft, 
  ChevronRight, 
  Sparkles, 
  Star,
  Copy,
  Check,
  ImageIcon
} from 'lucide-react';
import { getAgeRatingMeta } from '../services/ageRatingHelper';

interface HeroBannerProps {
  featuredDramas: DramaItem[];
  banners?: HeroBannerSlide[];
  onSelectDrama: (drama: DramaItem) => void;
  onToggleWatchlist: (drama: DramaItem, status?: WatchlistStatus) => void;
  isWatchlisted: (dramaId: string) => boolean;
  onOpenAdminBanners?: () => void;
  isAdminAuthenticated?: boolean;
  isPhoneDevice?: boolean;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  featuredDramas,
  banners = [],
  onSelectDrama,
  onToggleWatchlist,
  isWatchlisted,
  onOpenAdminBanners,
  isAdminAuthenticated = false,
  isPhoneDevice = false,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Active items list: use custom banners if available and active, otherwise fallback to featured dramas
  const activeSlides = React.useMemo(() => {
    const validBanners = (banners || []).filter((b) => b && b.isActive !== false);
    if (validBanners.length > 0) {
      return validBanners;
    }
    // Convert featured dramas to slides
    return (featuredDramas || []).map((d, index) => ({
      id: d.id,
      title: d.title,
      backdropUrl: d.backdrop || d.poster,
      heroBanner2: d.heroBanner2,
      mobileBackdropUrl: d.heroBanner2 || d.backdrop || d.poster,
      posterUrl: d.poster,
      audio: d.defaultAudio,
      category: d.category,
      releaseYear: d.releaseYear,
      rating: d.rating,
      scheduleInfo: d.scheduleInfo,
      synopsis: d.synopsis,
      telegramUrl: d.telegramUrl,
      badge: index === 0 ? '👑 TOP 1' : undefined,
      dramaId: d.id,
      isActive: true,
    }));
  }, [banners, featuredDramas]);

  const currentSlide = activeSlides[currentIndex] || activeSlides[0];

  useEffect(() => {
    if (activeSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [activeSlides.length]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText("https://asiaflixprime.pages.dev/");
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!currentSlide) return null;

  // Find associated drama if available (by id or normalized title match)
  const associatedDrama = currentSlide.dramaId 
    ? featuredDramas.find((d) => d.id === currentSlide.dramaId || d.title.toLowerCase() === currentSlide.title.toLowerCase()) 
    : (featuredDramas.find((d) => d.title.toLowerCase() === currentSlide.title.toLowerCase()) || featuredDramas[0]);

  const inWatchlist = associatedDrama ? isWatchlisted(associatedDrama.id) : false;
  const isTopOne = currentIndex === 0 || currentSlide.badge?.includes('TOP 1');

  const phoneBannerSrc =
    currentSlide.heroBanner2 ||
    currentSlide.mobileBackdropUrl ||
    associatedDrama?.heroBanner2 ||
    currentSlide.backdropUrl ||
    associatedDrama?.backdrop ||
    associatedDrama?.thumbnailUrl ||
    associatedDrama?.poster ||
    currentSlide.posterUrl;

  const desktopBannerSrc =
    currentSlide.backdropUrl ||
    associatedDrama?.heroBanner ||
    associatedDrama?.backdrop ||
    currentSlide.heroBanner2 ||
    currentSlide.mobileBackdropUrl ||
    associatedDrama?.heroBanner2 ||
    associatedDrama?.thumbnailUrl ||
    associatedDrama?.poster ||
    currentSlide.posterUrl;

  const activeBannerSrc = isPhoneDevice ? phoneBannerSrc : desktopBannerSrc;

  return (
    <section
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null || activeSlides.length <= 1) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const delta = endX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(delta) > 40) {
          if (delta < 0) {
            setCurrentIndex((prev) => (prev + 1) % activeSlides.length);
          } else {
            setCurrentIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
          }
        }
      }}
      className={
        isPhoneDevice
          ? 'relative overflow-hidden border-b border-white/[0.08] aspect-[16/9] min-h-[225px] w-full rounded-2xl flex items-end bg-[#050509]'
          : 'relative overflow-hidden border-b border-white/[0.08] aspect-[16/9] md:aspect-[21/9] min-h-[225px] md:min-h-[420px] lg:min-h-[500px] w-full rounded-2xl md:rounded-none flex items-end md:items-center bg-[#050509]'
      }
    >
      {/* Cinematic 16:9 Phone / 21:9 Desktop Backdrop Image with Face-Safe Framing */}
      <div className="absolute inset-0 z-0">
        <img
          key={currentSlide.id + activeBannerSrc}
          src={activeBannerSrc}
          alt={currentSlide.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-[center_15%] transition-all duration-1000"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050509]/95 via-[#050509]/55 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050509] via-[#050509]/35 to-transparent" />
      </div>

      <div
        className={
          isPhoneDevice
            ? 'relative z-20 mx-auto px-4 py-4 w-full'
            : 'relative z-20 max-w-[1600px] mx-auto px-4 py-4 md:px-8 md:py-14 lg:py-16 w-full'
        }
      >
        {/* Header Badges Row */}
        <div className={`flex flex-wrap items-center ${isPhoneDevice ? 'gap-1.5 mb-2' : 'gap-1.5 md:gap-2.5 mb-2 md:mb-5'}`}>
          {/* Top 1 / VIP Pick Badge */}
          {isTopOne ? (
            <div className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black shadow-[0_0_20px_rgba(245,158,11,0.6)] uppercase tracking-wider animate-pulse ${isPhoneDevice ? 'px-2.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 md:px-3.5 md:py-1.5 text-[10px] md:text-xs'}`}>
              <span>👑 TOP 1</span>
              <span className={isPhoneDevice ? 'hidden' : 'hidden md:inline'}>IN ASIAFLIX</span>
            </div>
          ) : (
            <div className={`inline-flex items-center gap-1 rounded-full bg-[#e50914] text-white font-black tracking-wider uppercase shadow-md ${isPhoneDevice ? 'px-2.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 md:px-3.5 md:py-1.5 text-[10px] md:text-xs'}`}>
              <span>{currentSlide.badge && !currentSlide.badge.includes(',') && currentSlide.badge.length < 25 ? currentSlide.badge : '🔥 VIP PICK'}</span>
            </div>
          )}

          {/* Network Notice (desktop/tablet) */}
          {!isPhoneDevice && (
            <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 backdrop-blur-md text-xs text-zinc-300 font-semibold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Weekend Mega Lineup is Active!</span>
              <span className="text-zinc-500">·</span>
              <span className="text-amber-400 font-bold flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> VIP High Speed
              </span>
            </div>
          )}

          {/* Admin Edit Banners Quick Trigger (ONLY shown to authenticated admin) */}
          {isAdminAuthenticated && onOpenAdminBanners && (
            <button
              onClick={onOpenAdminBanners}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 md:px-3 rounded-full bg-red-600/30 hover:bg-red-600 border border-red-500/50 text-white text-[10px] md:text-xs font-bold transition-all shadow-md ml-auto cursor-pointer"
              title="Add or edit homepage background posters and banners"
            >
              <ImageIcon className="w-3 h-3 md:w-3.5 md:h-3.5 text-red-300" />
              <span className={isPhoneDevice ? 'hidden' : 'hidden md:inline'}>Edit Background Posters</span>
              <span className={isPhoneDevice ? 'inline' : 'md:hidden'}>Edit</span>
            </button>
          )}
        </div>

        <div className="max-w-2xl">
          {/* Audio & Category tags */}
          <div className={`flex flex-wrap items-center ${isPhoneDevice ? 'gap-1.5 mb-1.5' : 'gap-1.5 md:gap-2 mb-1.5 md:mb-3'}`}>
            {currentSlide.audio && (
              <span className={`bg-[#e50914] text-white font-black uppercase tracking-wider rounded shadow-sm ${isPhoneDevice ? 'text-[10px] px-2 py-0.5' : 'text-[10px] md:text-xs px-2 py-0.5 md:px-2.5'}`}>
                {currentSlide.audio}
              </span>
            )}
            {currentSlide.category && (
              <span className={`bg-white/15 text-white font-bold rounded backdrop-blur-sm ${isPhoneDevice ? 'text-[10px] px-2 py-0.5' : 'text-[10px] md:text-xs px-2 py-0.5'}`}>
                {currentSlide.category}
              </span>
            )}
            {associatedDrama?.ageRating && !isPhoneDevice && (() => {
              const ageInfo = getAgeRatingMeta(associatedDrama.ageRating);
              return (
                <span className={`hidden md:inline-block text-xs font-black px-2 py-0.5 rounded ${ageInfo.pillClass}`}>
                  {ageInfo.label}
                </span>
              );
            })()}
            {associatedDrama?.subCategory && !isPhoneDevice && (
              <span className="hidden md:inline-block bg-white/10 text-zinc-200 text-xs font-semibold px-2 py-0.5 rounded backdrop-blur-sm">
                {associatedDrama.subCategory}
              </span>
            )}
            {currentSlide.releaseYear && (
              <span className={`text-zinc-200 font-semibold ${isPhoneDevice ? 'text-[10px]' : 'text-[10px] md:text-xs md:text-zinc-300'}`}>
                {currentSlide.releaseYear}
              </span>
            )}
            {currentSlide.rating && (
              <>
                <span className="text-zinc-400 text-[10px] md:text-xs">·</span>
                <div className={`flex items-center text-amber-400 font-bold gap-1 ${isPhoneDevice ? 'text-[10px]' : 'text-[10px] md:text-xs'}`}>
                  <Star className="w-3 h-3 md:w-3.5 md:h-3.5 fill-amber-400 text-amber-400" />
                  <span>{currentSlide.rating}</span>
                </div>
              </>
            )}
            {(associatedDrama?.details || currentSlide.scheduleInfo) && !isPhoneDevice && (
              <>
                <span className="hidden md:inline text-zinc-500">·</span>
                <span className="hidden md:inline text-sky-400 text-xs font-bold">
                  {associatedDrama?.details || currentSlide.scheduleInfo}
                </span>
              </>
            )}
            {associatedDrama?.statusText && !isPhoneDevice && (
              <span className="hidden md:inline-block bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold px-2 py-0.5 rounded">
                {associatedDrama.statusText}
              </span>
            )}
          </div>

          {/* Main Title */}
          <h1
            className={
              isPhoneDevice
                ? 'text-xl font-extrabold text-white tracking-tight leading-tight mb-1.5 drop-shadow-lg line-clamp-2 text-balance'
                : 'text-xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight md:leading-[1.1] mb-1.5 md:mb-4 drop-shadow-lg line-clamp-2 md:line-clamp-none text-balance'
            }
          >
            {currentSlide.title}
          </h1>

          {/* Synopsis */}
          <p
            className={
              isPhoneDevice
                ? 'text-xs text-gray-200 leading-snug line-clamp-2 max-w-[85%] mb-3 drop-shadow text-balance'
                : 'text-xs sm:text-sm text-gray-200 leading-snug md:leading-relaxed line-clamp-2 md:line-clamp-3 mb-3 md:mb-7 max-w-[85%] sm:max-w-xl drop-shadow text-balance'
            }
          >
            {currentSlide.synopsis}
          </p>

          {/* CTA Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            {associatedDrama ? (
              <button
                type="button"
                onClick={() => onSelectDrama(associatedDrama)}
                className={`flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${
                  isPhoneDevice ? 'px-4 py-2 text-xs' : 'px-4 py-2 md:px-6 md:py-3 text-xs md:text-sm'
                }`}
              >
                <Play className="w-3.5 h-3.5 md:w-4 md:h-4 fill-white" />
                <span>Play</span>
              </button>
            ) : (
              <a
                href={currentSlide.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all ${
                  isPhoneDevice ? 'px-4 py-2 text-xs' : 'px-4 py-2 md:px-6 md:py-3 text-xs md:text-sm'
                }`}
              >
                <Play className="w-3.5 h-3.5 md:w-4 md:h-4 fill-white" />
                <span>Play</span>
              </a>
            )}

            {associatedDrama && currentSlide.telegramUrl && (
              <a
                href={currentSlide.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-1.5 rounded-xl bg-white/[0.12] hover:bg-white/[0.2] text-white font-bold border border-white/15 backdrop-blur-md transition-all hover:scale-[1.02] ${
                  isPhoneDevice ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 md:px-5 md:py-3 text-xs md:text-sm'
                }`}
              >
                <Info className="w-3.5 h-3.5 md:w-4 md:h-4 text-zinc-200" />
                <span className={isPhoneDevice ? 'inline' : 'md:hidden'}>Telegram</span>
                <span className={isPhoneDevice ? 'hidden' : 'hidden md:inline'}>Open in Telegram</span>
              </a>
            )}

            {associatedDrama && (
              <button
                onClick={() => onToggleWatchlist(associatedDrama)}
                className={`flex items-center gap-1.5 px-3 py-2 md:px-4 md:py-3 rounded-xl border text-xs md:text-sm font-bold backdrop-blur-md transition-all cursor-pointer ${
                  inWatchlist
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/15 text-zinc-200 hover:text-white'
                }`}
                title={inWatchlist ? 'In your Watchlist' : 'Add to Watchlist'}
              >
                {inWatchlist ? (
                  <>
                    <BookmarkCheck className="w-3 h-3 sm:w-4 sm:h-4 text-amber-400" />
                    <span className="hidden sm:inline">Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3 h-3 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">Watchlist</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={handleCopyLink}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 text-xs font-semibold border border-white/[0.08] transition-all"
              title="Copy Portal Invite Link"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Invite'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Slide Navigation Controls */}
      {activeSlides.length > 1 && (
        <div className="absolute bottom-6 right-6 z-30 flex items-center gap-2">
          <button
            onClick={() => setCurrentIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)}
            className="p-2 rounded-lg bg-black/60 hover:bg-black/90 border border-white/10 text-white backdrop-blur-sm transition-all"
            aria-label="Previous Featured Poster"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 px-2">
            {activeSlides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  currentIndex === i ? 'w-6 bg-[#e50914]' : 'w-2 bg-white/30 hover:bg-white/50'
                }`}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
          <button
            onClick={() => setCurrentIndex((prev) => (prev + 1) % activeSlides.length)}
            className="p-2 rounded-lg bg-black/60 hover:bg-black/90 border border-white/10 text-white backdrop-blur-sm transition-all"
            aria-label="Next Featured Poster"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </section>
  );
};
