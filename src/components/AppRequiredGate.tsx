import React, { useEffect, useRef, useState } from 'react';
import { DramaItem } from '../types/drama';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
  Volume2,
} from 'lucide-react';
import { isMovieContent } from '../services/urlHelper';
import { OFFICIAL_WATERMARK_LOGO_URL } from './AnimatedChannelLogo';
import { SmartImage } from './SmartImage';

interface AppRequiredGateProps {
  logoUrl: string;
  clickedDrama: DramaItem | null;
  deepLinkSlug?: string | null;
  deepLinkEp?: number | null;
  isFullMovie?: boolean;
  isInstallPage?: boolean;
  isAlreadyInstalled?: boolean;
  installStatus?: 'idle' | 'installing' | 'adding' | 'installed';
  onLaunchInstalledApp: () => void;
  onInstallOfficialApp: () => void;
  onWatchHereNow?: () => void;
  onBackToPortal?: () => void;
  onOpenAsiaFlixUse?: () => void;
  installHintToast?: string | null;
  installSocialProofBadge?: string;
}

function formatReadableSlug(slug?: string | null): string {
  if (!slug) return '';
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export const AppRequiredGate: React.FC<AppRequiredGateProps> = ({
  logoUrl,
  clickedDrama,
  deepLinkSlug,
  deepLinkEp,
  isFullMovie = false,
  isInstallPage = false,
  isAlreadyInstalled = false,
  installStatus = 'idle',
  onLaunchInstalledApp,
  onInstallOfficialApp,
  onBackToPortal,
  onOpenAsiaFlixUse,
  installHintToast,
  installSocialProofBadge = '1.2M+ Installs • 4.9★',
}) => {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [clickedDrama?.id, clickedDrama?.heroBanner2, clickedDrama?.thumbnailUrl, clickedDrama?.poster]);

  const userAgentStr = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIosDevice = /iPad|iPhone|iPod/i.test(userAgentStr);
  const isInAppBrowser = /Telegram|Instagram|FBAN|FBAV|wv\)/i.test(userAgentStr);
  const isTelegramBrowser = /Telegram/i.test(userAgentStr);
  const inAppBrowserCallout = isTelegramBrowser
    ? "⚠️ You are inside Telegram Browser — Tap ⋮ (top-right) and select 'Open in Chrome' to install the app in 1 click!"
    : "⚠️ You are inside an In-App Browser — Tap ⋮ (top-right) and select 'Open in Chrome' to install the app in 1 click!";

  const isCleanLogo = Boolean(logoUrl && logoUrl.startsWith('data:image/png'));
  const hasDeepLink = Boolean(clickedDrama || deepLinkSlug);
  const posterUrls = clickedDrama
    ? [
        clickedDrama.heroBanner2,
        clickedDrama.thumbnailUrl,
        clickedDrama.heroBanner,
        clickedDrama.backdrop,
        clickedDrama.poster,
      ]
    : [];
  const displayTitle =
    clickedDrama?.title || formatReadableSlug(deepLinkSlug) || 'AsiaFlix Prime Official App';
  const showMovieBadge = Boolean(isFullMovie || (clickedDrama && isMovieContent(clickedDrama)));
  const epBadgeText = showMovieBadge
    ? 'Full Movie • 1080p HD'
    : `Episode ${deepLinkEp && deepLinkEp > 0 ? deepLinkEp : 1} • 1080p HD`;

  const displaySynopsis =
    clickedDrama?.synopsis?.trim() ||
    (hasDeepLink
      ? 'Stream ad-free in crystal-clear 1080p Full HD with locked Hindi & Hinglish audio tracks, resume sync, and instant episode drop alerts inside the official standalone app.'
      : 'Install the lightweight fullscreen AsiaFlix Prime app once to unlock instant episode streaming, zero browser address bars, clean Hindi dubbed tracks, and background release notifications.');

  const isAddingHomeScreen = installStatus === 'adding' || installStatus === 'installing';
  const isFinishedInstall = isAlreadyInstalled || installStatus === 'installed';

  return (
    <div className="min-h-screen w-full bg-[#07070c] text-white relative overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Subtle Pure Obsidian & Crimson Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 24% 28%, rgba(229,9,20,0.18) 0%, rgba(255,30,86,0.06) 36%, rgba(7,7,12,0) 68%), radial-gradient(circle at 82% 72%, rgba(245,158,11,0.08) 0%, rgba(7,7,12,0) 55%)',
        }}
      />

      {/* Top Widescreen Header Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-4 md:px-8 pt-4 pb-2 flex items-center justify-between gap-4 shrink-0">
        {onBackToPortal ? (
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs sm:text-sm font-bold text-zinc-200 hover:text-white transition-all cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Web Portal</span>
          </button>
        ) : (
          <div />
        )}

        {/* 100% Pixel-Transparent Official Logo (Zero Black Box) */}
        <div
          className="bg-transparent border-none shadow-none p-0 flex items-center"
          aria-label="AsiaFlix Prime"
        >
          <img
            src={isCleanLogo ? logoUrl : OFFICIAL_WATERMARK_LOGO_URL}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              backgroundColor: 'transparent',
              mixBlendMode: 'screen',
            }}
            className="h-11 sm:h-14 w-auto object-contain select-none drop-shadow-[0_4px_16px_rgba(255,30,86,0.45)] opacity-100 transition-opacity duration-150"
          />
        </div>
      </header>

      {isInAppBrowser && (
        <div className="relative z-10 w-full max-w-lg lg:max-w-6xl mx-auto px-4 md:px-8 pt-2">
          <div className="w-full rounded-2xl bg-gradient-to-r from-amber-500/20 via-[#e50914]/20 to-amber-500/20 border-2 border-amber-400/70 px-4 py-3 text-xs sm:text-sm font-extrabold text-amber-100 shadow-[0_0_24px_rgba(245,158,11,0.28)] leading-relaxed">
            {inAppBrowserCallout}
          </div>
        </div>
      )}

      {/* Main Responsive Widescreen 2-Column Stage (Laptop/Desktop lg:+) & Clean Vertical Stack (< lg) */}
      <main className="relative z-10 w-full max-w-lg lg:max-w-6xl mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start lg:items-center px-4 md:px-8 pb-8 pt-2 lg:py-6">
        {/* LEFT COLUMN (lg:col-span-7): Full-Width 16:9 Series Showcase or Official App Feature Banner */}
        <section className="lg:col-span-7 w-full space-y-4">
          {hasDeepLink && !isInstallPage ? (
            <>
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-[#0d0e17]">
                {posterUrls.length > 0 && !posterFailed ? (
                  <SmartImage
                    urls={posterUrls}
                    alt={displayTitle}
                    loading="eager"
                    wsrvSuffix="&w=1200&output=webp&n=-1"
                    onAllFailed={() => setPosterFailed(true)}
                    className="w-full h-full object-cover object-center"
                    renderFallback={() => (
                      <div className="w-full h-full bg-gradient-to-br from-[#2b0915] via-[#140c18] to-[#08090f] flex flex-col items-center justify-center p-6 text-center">
                        <span className="text-xs font-black uppercase tracking-[0.22em] text-amber-300/90 mb-2">
                          AsiaFlix Prime Exclusive
                        </span>
                        <span className="text-xl sm:text-2xl font-black text-white leading-snug max-w-md line-clamp-2">
                          {displayTitle}
                        </span>
                      </div>
                    )}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#2b0915] via-[#140c18] to-[#08090f] flex flex-col items-center justify-center p-6 text-center">
                    <span className="text-xs font-black uppercase tracking-[0.22em] text-amber-300/90 mb-2">
                      AsiaFlix Prime Exclusive
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-white leading-snug max-w-md line-clamp-2">
                      {displayTitle}
                    </span>
                  </div>
                )}

                {/* Subtle Bottom Vignette & Episode/HD Pill */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07070c]/85 via-transparent to-black/20" />
                <div className="absolute top-3 left-3 sm:top-4 sm:left-4 px-3 py-1.5 rounded-xl bg-[#e50914] text-white text-xs sm:text-sm font-black shadow-[0_0_18px_rgba(229,9,20,0.6)] flex items-center gap-1.5">
                  <Tv className="w-3.5 h-3.5 shrink-0" />
                  <span>{epBadgeText}</span>
                </div>
                {clickedDrama?.releaseYear && (
                  <div className="absolute top-3 right-3 sm:top-4 sm:right-4 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/15 text-xs font-bold text-zinc-200">
                    {clickedDrama.releaseYear}
                  </div>
                )}
              </div>

              {/* Bold Title, Audio/Rating Pills, Clean 2-3 Line Synopsis */}
              <div className="space-y-2.5 px-0.5">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight leading-tight">
                  {displayTitle}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  {clickedDrama?.category && (
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-zinc-200">
                      {clickedDrama.category}
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300">
                    🔊 {clickedDrama?.defaultAudio || 'Hindi Dubbed'}
                  </span>
                  {clickedDrama?.rating && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300">
                      ★ {clickedDrama.rating}
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed line-clamp-3 max-w-2xl">
                  {displaySynopsis}
                </p>
              </div>
            </>
          ) : (
            <>
              {/* Widescreen 16:9 AsiaFlix Prime App Feature Showcase Banner (for /install route) */}
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-gradient-to-br from-[#230912] via-[#11121c] to-[#08090e] p-5 sm:p-8 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-[#e50914]/25 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl"
                />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914] text-white text-[11px] sm:text-xs font-black uppercase tracking-wider shadow-lg">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Standalone Cinema App</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {installSocialProofBadge && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-[11px] font-black text-amber-200 shadow-sm">
                        🔥 {installSocialProofBadge}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] font-extrabold text-emerald-300">
                      ⚡ 100% Free • Zero Ads
                    </span>
                  </div>
                </div>

                <div className="relative z-10 space-y-2 my-auto py-3">
                  <p className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em] text-rose-300">
                    AsiaFlix Prime Fullscreen Experience
                  </p>
                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-tight">
                    1080p Hindi Dubbed K-Dramas, C-Dramas &amp; Movies
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-300 max-w-xl leading-relaxed">
                    Launch directly from your Home Screen with zero browser address bars, multi-track Hindi audio isolation, and instant weekend release alerts.
                  </p>
                </div>

                <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 sm:p-3 flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#ff2b54] shrink-0" />
                    <span className="text-[11px] sm:text-xs font-extrabold text-zinc-100 leading-tight">
                      1080p FHD Player
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 sm:p-3 flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-[11px] sm:text-xs font-extrabold text-zinc-100 leading-tight">
                      Hindi Track Lock
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 sm:p-3 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="text-[11px] sm:text-xs font-extrabold text-zinc-100 leading-tight">
                      Instant Drops
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 px-0.5">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight leading-tight">
                  AsiaFlix Prime Official Standalone App
                </h1>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
                  {displaySynopsis}
                </p>
              </div>
            </>
          )}
        </section>

        {/* RIGHT COLUMN (lg:col-span-5): Full-Height Glassmorphic Action Panel */}
        <aside className="lg:col-span-5 w-full bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 lg:p-7 space-y-5 shadow-2xl">
          {/* Official App Badge & Heading */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914]/15 border border-[#ff1e56]/40 text-[#ff4d6d] text-[11px] font-black uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isInstallPage ? '1-Click Official App Installer' : 'Official App Exclusive'}</span>
              </div>
              {installSocialProofBadge && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-black">
                  ⭐ {installSocialProofBadge}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl lg:text-2xl font-black tracking-tight text-white leading-snug">
              {isInstallPage
                ? '📲 Install AsiaFlix Prime Official App'
                : '📲 Watch Full Episode in Official App'}
            </h2>

            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {isInstallPage
                ? 'One click installs the standalone fullscreen app to your device — zero URL bar, ad-free 1080p HD, and instant alerts.'
                : 'Browser video playback is disabled. Open or install the official standalone app for ad-free 1080p HD streaming, Hinglish audio & instant alerts.'}
            </p>
          </div>

          {isInAppBrowser && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/60 text-amber-100 text-xs font-extrabold leading-relaxed">
              {inAppBrowserCallout}
            </div>
          )}

          {/* Primary Launch & 1-Click Install CTA Buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={onLaunchInstalledApp}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] hover:brightness-110 text-white text-sm font-black shadow-[0_0_26px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99] min-h-[48px]"
            >
              <Rocket className="w-4 h-4 shrink-0" />
              <span>
                {isFinishedInstall
                  ? '✅ App Already Installed — Tap to Open App'
                  : hasDeepLink
                  ? 'Open Episode in Installed App'
                  : 'Open Installed App'}
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
            </button>

            <button
              type="button"
              disabled={isFinishedInstall || isAddingHomeScreen}
              onClick={() => {
                if (isIosDevice) setShowIosGuide(true);
                onInstallOfficialApp();
              }}
              className={`w-full py-3.5 px-4 rounded-xl border text-sm font-extrabold flex items-center justify-center gap-2 transition-all min-h-[48px] ${
                isFinishedInstall
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 cursor-default'
                  : isAddingHomeScreen
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-200 cursor-wait'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/20 text-white cursor-pointer active:scale-[0.99]'
              }`}
            >
              {isFinishedInstall ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>
                {isAddingHomeScreen
                  ? '⏳ Adding to Home Screen (Keep Tab Open 10s)...'
                  : isFinishedInstall
                  ? '✅ Added to Home Screen! Open AsiaFlix'
                  : '📲 1-Click Install Official App'}
              </span>
            </button>

            {isInAppBrowser && /Android/i.test(userAgentStr) && (
              <button
                type="button"
                onClick={() => {
                  const host = window.location.host;
                  const scheme = window.location.protocol.replace(':', '') || 'https';
                  const currentPath = `${window.location.pathname}${window.location.search}` || '/';
                  const fallbackUrl = `${window.location.origin}${currentPath}`;
                  window.location.href = `intent://${host}${currentPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
                }}
                className="w-full py-3 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Open in Chrome to Launch App</span>
              </button>
            )}

            {(isAddingHomeScreen || installStatus === 'installed') && (
              <div
                className={`p-3 rounded-xl border text-xs font-bold text-center ${
                  installStatus === 'installed'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                }`}
              >
                {installStatus === 'installed'
                  ? '✅ Added to Home Screen! Open AsiaFlix from your Home Screen.'
                  : '⏳ Adding AsiaFlix Prime to your Home Screen... Please keep this tab open for 10 seconds'}
              </div>
            )}

            {installHintToast && !isAddingHomeScreen && installStatus !== 'installed' && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold text-center">
                {installHintToast}
              </div>
            )}
          </div>

          {/* Feature Checklist */}
          <ul className="space-y-2 pt-1 border-t border-white/10 text-xs font-semibold text-zinc-300">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Ad-Free 1080p Full HD Direct Streaming</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Hindi Dubbed &amp; Hinglish Smart Subtitles</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Single Fullscreen App Icon • Instant Drop Alerts</span>
            </li>
          </ul>

          {/* Collapsible Safari / iPhone / Android Setup Helper */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            <button
              type="button"
              onClick={() => setShowIosGuide((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-bold text-zinc-400 hover:text-zinc-200 cursor-pointer py-1"
            >
              <span className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>Already installed or on iPhone / Safari?</span>
              </span>
              <span className="text-[#ff4d6d]">{showIosGuide ? 'Hide Guide' : 'View Steps'}</span>
            </button>

            {(showIosGuide || isIosDevice) && (
              <div className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] text-zinc-300 space-y-1.5 leading-relaxed">
                <p>
                  <strong className="text-white">Android / Chrome Desktop:</strong> Click{' '}
                  <em>1-Click Install Official App</em> above (or browser menu ⋮ →{' '}
                  <strong>Install AsiaFlix Prime</strong>), wait ~10 seconds, then launch the app!
                </p>
                <p>
                  <strong className="text-white">iPhone / iPad (Safari):</strong> Tap the{' '}
                  <strong>Share</strong> icon (⬆️) → <strong>Add to Home Screen</strong> → open the{' '}
                  <strong>AsiaFlix Prime</strong> icon.
                </p>
              </div>
            )}

            {onOpenAsiaFlixUse && (
              <button
                type="button"
                onClick={onOpenAsiaFlixUse}
                className="w-full py-3 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Film className="w-4 h-4 shrink-0 text-amber-300" />
                <span>🎬 Watch How to Install &amp; Use Guide</span>
              </button>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
