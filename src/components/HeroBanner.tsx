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
import { useAppTranslation } from '../services/i18nEngine';
import { getPosterTitleStyleClass } from '../services/vipPlayerHelper';
import {
  resolvePermanentImageUrl,
  resolveDisplayImageUrl,
  isBlockedImageHost,
  isPermanentVaultUrl,
  mirrorExternalImageInBackground,
  POSTER_MIRROR_UPDATED_EVENT,
} from '../services/imageVaultService';
import { AD_CONFIG_UPDATED_EVENT, getLocalAdConfig } from '../services/supabaseService';

interface HeroBannerProps {
  featuredDramas: DramaItem[];
  banners?: HeroBannerSlide[];
  onSelectDrama: (drama: DramaItem) => void;
  onToggleWatchlist: (drama: DramaItem, status?: WatchlistStatus) => void;
  isWatchlisted: (dramaId: string) => boolean;
  onOpenAdminBanners?: () => void;
  isAdminAuthenticated?: boolean;
  isWebPortal?: boolean;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  featuredDramas,
  banners = [],
  onSelectDrama,
  onToggleWatchlist,
  isWatchlisted,
  onOpenAdminBanners,
  isAdminAuthenticated = false,
  isWebPortal = false,
}) => {
  const { t } = useAppTranslation();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [mirrorTick, setMirrorTick] = useState(0);
  const [hideTelegramSeriesLinks, setHideTelegramSeriesLinks] = useState<boolean>(
    () => getLocalAdConfig().hideTelegramSeriesLinks !== false
  );
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [bannerErrorStage, setBannerErrorStage] = useState<0 | 1 | 2>(0);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setBannerErrorStage(0);
  }, [currentIndex, isPhoneViewport]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMirrorUpdated = () => setMirrorTick((n) => n + 1);
    const onAdConfigUpdated = () => {
      setHideTelegramSeriesLinks(getLocalAdConfig().hideTelegramSeriesLinks !== false);
    };
    onAdConfigUpdated();
    window.addEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
    window.addEventListener(AD_CONFIG_UPDATED_EVENT, onAdConfigUpdated);
    window.addEventListener('storage', onAdConfigUpdated);
    return () => {
      window.removeEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirrorUpdated);
      window.removeEventListener(AD_CONFIG_UPDATED_EVENT, onAdConfigUpdated);
      window.removeEventListener('storage', onAdConfigUpdated);
    };
  }, []);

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
      backdropUrl: d.heroBanner || d.backdrop || d.poster,
      backdropUrl2: d.heroBanner2,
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

  const rawPhoneBannerUrl =
    currentSlide.backdropUrl2?.trim() ||
    associatedDrama?.heroBanner2?.trim() ||
    currentSlide.backdropUrl?.trim() ||
    associatedDrama?.heroBanner?.trim() ||
    associatedDrama?.thumbnailUrl?.trim() ||
    associatedDrama?.poster?.trim() ||
    currentSlide.posterUrl?.trim() ||
    '';

  const rawLaptopBannerUrl =
    currentSlide.backdropUrl?.trim() ||
    associatedDrama?.heroBanner?.trim() ||
    currentSlide.backdropUrl2?.trim() ||
    associatedDrama?.heroBanner2?.trim() ||
    associatedDrama?.thumbnailUrl?.trim() ||
    associatedDrama?.poster?.trim() ||
    currentSlide.posterUrl?.trim() ||
    '';

  useEffect(() => {
    if (rawPhoneBannerUrl) mirrorExternalImageInBackground(rawPhoneBannerUrl);
    if (rawLaptopBannerUrl) mirrorExternalImageInBackground(rawLaptopBannerUrl);
  }, [rawPhoneBannerUrl, rawLaptopBannerUrl]);

  void mirrorTick;
  const rawBannerTarget = isPhoneViewport ? rawPhoneBannerUrl : rawLaptopBannerUrl;
  const vaultedBannerTarget = resolvePermanentImageUrl(rawBannerTarget);
  const proxyBannerImmediately =
    Boolean(vaultedBannerTarget) &&
    !isPermanentVaultUrl(vaultedBannerTarget) &&
    isBlockedImageHost(vaultedBannerTarget);
  const resolvedBannerImg = (() => {
    if (!vaultedBannerTarget) return '';
    if (bannerErrorStage === 0) {
      return proxyBannerImmediately
        ? resolveDisplayImageUrl(vaultedBannerTarget)
        : vaultedBannerTarget;
    }
    if (bannerErrorStage === 1) {
      if (proxyBannerImmediately) {
        return /^https?:\/\//i.test(vaultedBannerTarget) && !vaultedBannerTarget.includes('wsrv.nl')
          ? `https://wsrv.nl/?url=${encodeURIComponent(vaultedBannerTarget)}&w=1400&output=webp`
          : vaultedBannerTarget;
      }
      if (/^https?:\/\//i.test(vaultedBannerTarget) && !vaultedBannerTarget.includes('/api/image-proxy')) {
        return `/api/image-proxy?url=${encodeURIComponent(vaultedBannerTarget)}`;
      }
      return vaultedBannerTarget;
    }
    if (proxyBannerImmediately) {
      return vaultedBannerTarget;
    }
    if (/^https?:\/\//i.test(vaultedBannerTarget) && !vaultedBannerTarget.includes('wsrv.nl')) {
      return `https://wsrv.nl/?url=${encodeURIComponent(vaultedBannerTarget)}&w=1400&output=webp`;
    }
    return vaultedBannerTarget;
  })();

  return (
    <div className={isWebPortal ? 'w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-2 sm:pt-3' : 'w-full'}>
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
        className={`afp-hero-stage relative overflow-hidden w-full flex items-end bg-[#07070c] backdrop-blur-xl ${
          isWebPortal
            ? 'aspect-video md:aspect-[21/9] md:max-h-[540px] rounded-xl sm:rounded-2xl border border-white/15 shadow-2xl'
            : 'aspect-video md:aspect-auto md:h-[68vh] lg:h-[72vh] max-h-[620px] rounded-none border-0 sm:rounded-2xl sm:border sm:border-white/15 shadow-2xl'
        }`}
      >
      {/* Responsive 16:9 Phone (Hero Banner 2 / Home Banner 2) vs Desktop Hero Banner */}
      <div className="absolute inset-0 z-0">
        <img
          key={currentSlide.id + (isPhoneViewport ? '-phone-' : '-desktop-') + resolvedBannerImg}
          src={resolvedBannerImg}
          alt={currentSlide.title}
          referrerPolicy="no-referrer"
          fetchPriority="high"
          decoding="async"
          onError={() => setBannerErrorStage((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : s))}
          className="w-full h-full object-cover object-center transition-all duration-1000"
        />
        <div
          className={`absolute inset-0 bg-gradient-to-r ${
            isWebPortal
              ? 'from-[#07070c]/95 via-[#07070c]/55 to-transparent'
              : 'from-[#07070c]/95 via-[#07070c]/55 to-transparent'
          }`}
        />
        <div
          className={`absolute inset-0 bg-gradient-to-t ${
            isWebPortal
              ? 'from-[#07070c]/95 via-[#07070c]/45 to-transparent'
              : 'from-[#07070c] via-[#07070c]/35 to-transparent'
          }`}
        />
      </div>

      <div
        className={`relative z-20 max-w-[1600px] mx-auto w-full ${
          isWebPortal ? 'p-3 sm:p-6 md:px-8 md:pb-6' : 'px-4 pt-3.5 pb-3 sm:px-8 sm:pt-10 sm:pb-4 md:pb-6'
        }`}
      >
        {/* Header Badges Row */}
        <div className={`flex flex-wrap items-center gap-1.5 sm:gap-2.5 ${isWebPortal ? 'mb-1 sm:mb-3' : 'mb-1.5 sm:mb-4'}`}>
          {/* Top 1 / VIP Pick Badge */}
          {isTopOne ? (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-3.5 sm:py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-black text-[10px] sm:text-xs font-black shadow-[0_0_20px_rgba(245,158,11,0.6)] uppercase tracking-wider">
              <span>👑 TOP 1</span>
              <span className="hidden sm:inline">IN ASIAFLIX</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-3.5 sm:py-1.5 rounded-full bg-[#e50914] text-white text-[10px] sm:text-xs font-black tracking-wider uppercase shadow-md">
              <span>{currentSlide.badge && !currentSlide.badge.includes(',') && currentSlide.badge.length < 25 ? currentSlide.badge : '🔥 VIP PICK'}</span>
            </div>
          )}

          {/* Network Notice (desktop/tablet) */}
          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 backdrop-blur-md text-xs text-zinc-300 font-semibold shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Weekend Mega Lineup is Active!</span>
            <span className="text-zinc-500">·</span>
            <span className="text-amber-400 font-bold flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> VIP High Speed
            </span>
          </div>

          {/* Admin Edit Banners Quick Trigger (ONLY shown to authenticated admin) */}
          {isAdminAuthenticated && onOpenAdminBanners && (
            <button
              onClick={onOpenAdminBanners}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 rounded-full bg-red-600/30 hover:bg-red-600 border border-red-500/50 text-white text-[10px] sm:text-xs font-bold transition-all shadow-md ml-auto"
              title="Add or edit homepage background posters and banners"
            >
              <ImageIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-300" />
              <span className="hidden sm:inline">Edit Background Posters</span>
              <span className="sm:hidden">Edit</span>
            </button>
          )}
        </div>

        <div className="max-w-2xl">
          {/* Audio & Category tags */}
          <div className={`flex flex-wrap items-center gap-1.5 sm:gap-2 ${isWebPortal ? 'mb-1 sm:mb-2.5' : 'mb-1.5 sm:mb-3'}`}>
            {currentSlide.audio && (
              <span className="bg-[#e50914] text-white text-[10px] sm:text-xs font-black uppercase tracking-wider px-2 py-0.5 sm:px-2.5 rounded shadow-sm">
                {currentSlide.audio}
              </span>
            )}
            {currentSlide.category && (
              <span className="bg-white/15 text-white text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded backdrop-blur-sm">
                {currentSlide.category}
              </span>
            )}
            {associatedDrama?.ageRating && (() => {
              const ageInfo = getAgeRatingMeta(associatedDrama.ageRating);
              return (
                <span className={`hidden sm:inline-block text-xs font-black px-2 py-0.5 rounded ${ageInfo.pillClass}`}>
                  {ageInfo.label}
                </span>
              );
            })()}
            {associatedDrama?.subCategory && (
              <span className="hidden sm:inline-block bg-white/10 text-zinc-200 text-xs font-semibold px-2 py-0.5 rounded backdrop-blur-sm">
                {associatedDrama.subCategory}
              </span>
            )}
            {currentSlide.releaseYear && (
              <span className="text-zinc-200 sm:text-zinc-300 text-[10px] sm:text-xs font-semibold">
                {currentSlide.releaseYear}
              </span>
            )}
            {currentSlide.rating && (
              <>
                <span className="text-zinc-400 text-[10px] sm:text-xs">·</span>
                <div className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/70 text-amber-300 text-[10px] sm:text-xs font-extrabold gap-0.5 sm:gap-1 shadow-[0_0_12px_rgba(251,191,36,0.35)]">
                  <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-300 text-amber-300" />
                  <span>{currentSlide.rating}</span>
                </div>
              </>
            )}
            {(associatedDrama?.details || currentSlide.scheduleInfo) && (
              <>
                <span className="hidden sm:inline text-zinc-500">·</span>
                <span className="hidden sm:inline text-sky-400 text-xs font-bold">
                  {associatedDrama?.details || currentSlide.scheduleInfo}
                </span>
              </>
            )}
            {associatedDrama?.statusText && (
              <span className="hidden sm:inline-block bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold px-2 py-0.5 rounded">
                {associatedDrama.statusText}
              </span>
            )}
          </div>

          {/* Official Series Poster Logo Typography */}
          <h1
            className={`${
              isWebPortal
                ? 'text-lg md:text-4xl lg:text-5xl font-extrabold leading-tight line-clamp-1 md:line-clamp-2 text-balance mb-1 md:mb-2.5 max-w-[92%] md:max-w-[68%]'
                : 'text-xl sm:text-3xl md:text-5xl leading-[1.08] line-clamp-2 text-balance mb-1.5 sm:mb-2.5 max-w-[88%] sm:max-w-[62%]'
            } no-underline ${getPosterTitleStyleClass(associatedDrama || currentSlide)}`}
          >
            {currentSlide.title}
          </h1>

          {/* Synopsis */}
          <p
            className={
              isWebPortal
                ? 'text-[11px] md:text-xs text-white/80 leading-snug line-clamp-1 md:line-clamp-2 mb-2 md:mb-4 max-w-[90%] md:max-w-[52%] drop-shadow'
                : 'text-[11px] sm:text-xs text-white/75 leading-snug line-clamp-2 mb-3 sm:mb-5 max-w-[75%] sm:max-w-[48%] drop-shadow'
            }
          >
            {currentSlide.synopsis}
          </p>

          {/* CTA Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {associatedDrama ? (
              <button
                type="button"
                onClick={() => onSelectDrama(associatedDrama)}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-lg md:rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${
                  isWebPortal ? 'px-3 py-1.5 md:px-6 md:py-3 text-xs md:text-sm' : 'px-4 py-2 sm:px-6 sm:py-3 text-xs sm:text-sm'
                }`}
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                <span>{t('play')}</span>
              </button>
            ) : hideTelegramSeriesLinks && featuredDramas[0] ? (
              <button
                type="button"
                onClick={() => onSelectDrama(featuredDramas[0])}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-lg md:rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer ${
                  isWebPortal ? 'px-3 py-1.5 md:px-6 md:py-3 text-xs md:text-sm' : 'px-4 py-2 sm:px-6 sm:py-3 text-xs sm:text-sm'
                }`}
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                <span>{t('play')}</span>
              </button>
            ) : (
              <a
                href={currentSlide.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-1.5 sm:gap-2 rounded-lg md:rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:from-red-700 hover:to-pink-600 text-white font-extrabold shadow-[0_0_20px_rgba(229,9,20,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all ${
                  isWebPortal ? 'px-3 py-1.5 md:px-6 md:py-3 text-xs md:text-sm' : 'px-4 py-2 sm:px-6 sm:py-3 text-xs sm:text-sm'
                }`}
              >
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                <span>{t('play')}</span>
              </a>
            )}

            {!hideTelegramSeriesLinks && currentSlide.telegramUrl && (
              <a
                href={currentSlide.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-1.5 sm:gap-2 rounded-lg md:rounded-xl bg-white/[0.12] sm:bg-white/[0.08] hover:bg-white/[0.16] text-white font-bold border border-white/15 backdrop-blur-md transition-all hover:scale-[1.02] ${
                  isWebPortal ? 'px-3 py-1.5 md:px-5 md:py-3 text-xs md:text-sm' : 'px-3 py-2 sm:px-5 sm:py-3 text-xs sm:text-sm'
                }`}
              >
                <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-200" />
                <span className="md:hidden">Telegram</span>
                <span className="hidden md:inline">Open in Telegram</span>
              </a>
            )}

            {associatedDrama && (
              <button
                onClick={() => onToggleWatchlist(associatedDrama)}
                className={`flex items-center gap-1.5 px-2.5 py-2 sm:px-4 sm:py-3 rounded-lg sm:rounded-xl border text-xs sm:text-sm font-bold backdrop-blur-md transition-all cursor-pointer ${
                  inWatchlist
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-white/[0.08] hover:bg-white/[0.12] border-white/15 text-zinc-200 hover:text-white'
                }`}
                title={inWatchlist ? 'In your Watchlist' : 'Add to Watchlist'}
              >
                {inWatchlist ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                    <span className="hidden sm:inline">{t('saved')}</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">{t('watchlist')}</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={handleCopyLink}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 text-xs font-semibold border border-white/[0.08] transition-all cursor-pointer"
              title="Copy Portal Invite Link"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Invite'}</span>
            </button>
          </div>
        </div>
      </div>

      </section>

      {/* Pagination Dots Centered Below Hero Buttons / Banner */}
      {activeSlides.length > 1 && (
        <div className="flex items-center justify-center gap-2 pt-3 pb-1">
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)}
            className="hidden sm:inline-flex p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-white transition-all cursor-pointer"
            aria-label="Previous Featured Poster"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5 px-2">
            {activeSlides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setCurrentIndex(i)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  currentIndex === i ? 'w-5 bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.65)]' : 'w-1.5 bg-white/30 hover:bg-white/55'
                }`}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => (prev + 1) % activeSlides.length)}
            className="hidden sm:inline-flex p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-white transition-all cursor-pointer"
            aria-label="Next Featured Poster"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
