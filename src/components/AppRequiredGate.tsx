import React, { useRef, useState } from 'react';
import { DramaItem } from '../types/drama';
import {
  Download,
  ExternalLink,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
} from 'lucide-react';
import { isMovieContent } from '../services/urlHelper';

interface AppRequiredGateProps {
  logoUrl: string;
  clickedDrama: DramaItem | null;
  deepLinkSlug?: string | null;
  deepLinkEp?: number | null;
  isFullMovie?: boolean;
  onLaunchInstalledApp: () => void;
  onInstallOfficialApp: () => void;
  onSecretAdminTap?: () => void;
  installHintToast?: string | null;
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
  onLaunchInstalledApp,
  onInstallOfficialApp,
  onSecretAdminTap,
  installHintToast,
}) => {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const tapRef = useRef<{ count: number; lastMs: number }>({ count: 0, lastMs: 0 });

  const isIosDevice =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/i.test(navigator.userAgent || '');

  const handleLogoTap = () => {
    if (!onSecretAdminTap) return;
    const now = Date.now();
    if (now - tapRef.current.lastMs > 1200) {
      tapRef.current.count = 0;
    }
    tapRef.current.count += 1;
    tapRef.current.lastMs = now;
    if (tapRef.current.count >= 3) {
      tapRef.current.count = 0;
      onSecretAdminTap();
    }
  };

  const hasDeepLink = Boolean(clickedDrama || deepLinkSlug);
  const poster16x9 = clickedDrama
    ? clickedDrama.heroBanner2 ||
      clickedDrama.thumbnailUrl ||
      clickedDrama.heroBanner ||
      clickedDrama.backdrop ||
      clickedDrama.poster
    : '';
  const displayTitle = clickedDrama?.title || formatReadableSlug(deepLinkSlug) || 'AsiaFlix Prime Exclusive';
  const showMovieBadge = Boolean(isFullMovie || (clickedDrama && isMovieContent(clickedDrama)));
  const epBadgeText = showMovieBadge
    ? 'Full Movie • 1080p HD'
    : `Episode ${deepLinkEp && deepLinkEp > 0 ? deepLinkEp : 1} • 1080p HD`;

  return (
    <div className="min-h-screen w-full bg-[#07070c] text-white relative overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      {/* Subtle Pure Obsidian Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(229,9,20,0.22) 0%, rgba(255,30,86,0.08) 32%, rgba(7,7,12,0) 68%)',
        }}
      />

      <main className="relative z-10 w-full max-w-md mx-auto flex flex-col items-center space-y-5">
        {/* 100% Pixel-Transparent Official Logo (Zero Dark Box) */}
        <button
          type="button"
          onClick={handleLogoTap}
          className="bg-transparent border-none shadow-none p-0 focus:outline-none cursor-pointer"
          aria-label="AsiaFlix Prime"
        >
          <img
            src={logoUrl}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              background: 'transparent',
              mixBlendMode: logoUrl.startsWith('data:image/png') ? 'normal' : 'screen',
            }}
            className="h-14 sm:h-16 w-auto object-contain select-none drop-shadow-[0_4px_16px_rgba(255,30,86,0.45)]"
          />
        </button>

        {/* Official App Required Lock Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914]/15 border border-[#ff1e56]/40 text-[#ff4d6d] text-[11px] font-black uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Official App Exclusive</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-snug">
            📲 AsiaFlix Prime Official App Required
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-sm mx-auto">
            Browser playback is disabled. Open or install the official standalone app for ad-free 1080p HD streaming, Hinglish audio &amp; instant Telegram alerts.
          </p>
        </div>

        {/* Clicked Telegram Series / Episode Preview Card */}
        {hasDeepLink && (
          <div className="w-full rounded-2xl bg-white/[0.05] backdrop-blur-2xl border border-white/15 overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.8)]">
            {poster16x9 && (
              <div className="relative aspect-video w-full bg-black overflow-hidden">
                <img
                  src={poster16x9}
                  alt={displayTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b0c14] to-transparent" />
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[11px] font-black shadow-lg flex items-center gap-1">
                  <Tv className="w-3 h-3" />
                  <span>{epBadgeText}</span>
                </div>
              </div>
            )}

            <div className="p-4 space-y-2 bg-[#0b0c14]/90">
              {!poster16x9 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[11px] font-black">
                  <Tv className="w-3 h-3" />
                  <span>{epBadgeText}</span>
                </span>
              )}
              <h2 className="text-base sm:text-lg font-black text-white leading-tight line-clamp-2">
                {displayTitle}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-zinc-300">
                {clickedDrama?.category && (
                  <span className="px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                    {clickedDrama.category}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-emerald-300">
                  {clickedDrama?.defaultAudio || 'Hindi Dubbed'}
                </span>
                {clickedDrama?.rating && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                    ★ {clickedDrama.rating}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Primary Launch & Install Action Buttons */}
        <div className="w-full rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/12 p-4 space-y-3 shadow-2xl">
          <button
            type="button"
            onClick={onLaunchInstalledApp}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] hover:brightness-110 text-white text-sm font-black shadow-[0_0_26px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
          >
            <Rocket className="w-4 h-4 shrink-0" />
            <span>
              {hasDeepLink ? '🚀 Open Episode in Installed App' : '🚀 Open Installed App'}
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isIosDevice) setShowIosGuide(true);
              onInstallOfficialApp();
            }}
            className="w-full py-3.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/20 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99]"
          >
            <Download className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>📥 Download &amp; Install Official App (APK / iOS)</span>
          </button>

          {installHintToast && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold text-center">
              {installHintToast}
            </div>
          )}

          {/* Quick Platform Setup Helper */}
          <div className="pt-1 border-t border-white/10 space-y-2">
            <button
              type="button"
              onClick={() => setShowIosGuide((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-bold text-zinc-400 hover:text-zinc-200 cursor-pointer"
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
                  <strong className="text-white">Android:</strong> Tap <em>Download &amp; Install</em> above (or Chrome Menu ⋮ → <strong>Install app</strong>), then open from your Home Screen. Your clicked episode opens automatically!
                </p>
                <p>
                  <strong className="text-white">iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon (⬆️) → <strong>Add to Home Screen</strong> → launch the <strong>AsiaFlix Prime</strong> app icon.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Highlights Bar */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#ff1e56]" /> Ad-Free 1080p
          </span>
          <span>•</span>
          <span>Hindi &amp; Hinglish Dub</span>
          <span>•</span>
          <span>Offline Ready</span>
        </div>
      </main>
    </div>
  );
};
