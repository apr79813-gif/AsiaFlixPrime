import React, { useEffect, useRef, useState } from 'react';
import { DramaItem } from '../types/drama';
import {
  CheckCircle2,
  Download,
  Loader2,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import { isMovieContent } from '../services/urlHelper';
import { AsiaFlixVectorLogo } from './AnimatedChannelLogo';

interface BeforeInstallPromptLike {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

interface AppRequiredGateProps {
  logoUrl?: string;
  clickedDrama?: DramaItem | null;
  deepLinkSlug?: string | null;
  deepLinkEp?: number | null;
  isFullMovie?: boolean;
  deferredPrompt?: BeforeInstallPromptLike | null;
  onLaunchInstalledApp: () => void;
  onInstallOfficialApp: () => void | Promise<void>;
  onGoToWebsite?: () => void;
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
  clickedDrama,
  deepLinkSlug,
  deepLinkEp,
  isFullMovie = false,
  deferredPrompt,
  onLaunchInstalledApp,
  onInstallOfficialApp,
  onGoToWebsite,
  onSecretAdminTap,
  installHintToast,
}) => {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installPhase, setInstallPhase] = useState<'idle' | 'installing' | 'installed'>('idle');
  const [installProgress, setInstallProgress] = useState<number>(0);
  const [installStatusLabel, setInstallStatusLabel] = useState<string>('');
  const tapRef = useRef<{ count: number; lastMs: number }>({ count: 0, lastMs: 0 });
  const localPromptRef = useRef<BeforeInstallPromptLike | null>(deferredPrompt || null);

  useEffect(() => {
    if (deferredPrompt) {
      localPromptRef.current = deferredPrompt;
    }
  }, [deferredPrompt]);

  useEffect(() => {
    const win = window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptLike | null };
    if (win.__deferredInstallPrompt) {
      localPromptRef.current = win.__deferredInstallPrompt;
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      const typed = e as unknown as BeforeInstallPromptLike;
      localPromptRef.current = typed;
      win.__deferredInstallPrompt = typed;
    };
    const onInstalled = () => {
      setInstallPhase('installed');
      setInstallProgress(100);
      setInstallStatusLabel('✅ Installed! Opening AsiaFlix Prime App...');
      window.setTimeout(() => {
        window.location.replace('/?mode=standalone');
      }, 650);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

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

  const handleDirectPwaInstall = async () => {
    if (installPhase === 'installing' || installPhase === 'installed') return;
    setInstallPhase('installing');
    setInstallProgress(28);
    setInstallStatusLabel('Installing to Home Screen...');

    const win = window as unknown as { __deferredInstallPrompt?: BeforeInstallPromptLike | null };
    const promptObj = localPromptRef.current || deferredPrompt || win.__deferredInstallPrompt;

    if (promptObj) {
      try {
        setInstallProgress(62);
        await promptObj.prompt();
        const choice = await promptObj.userChoice;
        if (choice?.outcome === 'accepted') {
          localPromptRef.current = null;
          win.__deferredInstallPrompt = null;
          setInstallProgress(100);
          setInstallPhase('installed');
          setInstallStatusLabel('✅ Installed!');
          window.setTimeout(() => {
            window.location.replace('/?mode=standalone');
          }, 700);
          return;
        }
        setInstallPhase('idle');
        setInstallProgress(0);
        setInstallStatusLabel('');
        return;
      } catch {
        // fall through to helper below
      }
    }

    if (isIosDevice) {
      setShowIosGuide(true);
      setInstallPhase('idle');
      setInstallProgress(0);
      setInstallStatusLabel('');
      return;
    }

    setInstallProgress(78);
    await onInstallOfficialApp();
    setInstallPhase('idle');
    setInstallProgress(0);
    setInstallStatusLabel('');
  };

  const hasDeepLink = Boolean(clickedDrama || deepLinkSlug);
  const poster16x9 = clickedDrama
    ? clickedDrama.thumbnailUrl ||
      clickedDrama.heroBanner2 ||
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
    <div className="min-h-screen w-full bg-[#05050a] text-white relative overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      {/* Studio Crimson-Gold Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 14%, rgba(229,9,20,0.28) 0%, rgba(255,30,86,0.1) 34%, rgba(255,122,0,0.06) 52%, rgba(5,5,10,0) 74%)',
        }}
      />

      <main className="relative z-10 w-full max-w-md mx-auto flex flex-col items-center space-y-5">
        {/* Vector 3D Emblem (Zero Dark Box) */}
        <button
          type="button"
          onClick={handleLogoTap}
          className="flex items-center gap-3 bg-transparent border-none shadow-none p-0 focus:outline-none cursor-pointer group"
          aria-label="AsiaFlix Prime"
        >
          <AsiaFlixVectorLogo
            size={62}
            className="drop-shadow-[0_0_24px_rgba(255,30,86,0.65)] group-hover:scale-105 transition-transform"
          />
          <div className="flex flex-col items-start">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black tracking-tight text-white">AsiaFlix</span>
              <span className="px-2 py-0.5 rounded bg-gradient-to-r from-[#e50914] to-[#ff7a00] text-[10px] font-black tracking-widest text-white shadow-[0_0_16px_rgba(229,9,20,0.6)]">
                PRIME
              </span>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">
              Official Studio App
            </span>
          </div>
        </button>

        {/* Hero Installer Copy */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914]/15 border border-[#ff1e56]/40 text-[#ff4d6d] text-[11px] font-black uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Direct Home Screen Install</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
            Install AsiaFlix Prime App
          </h1>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-sm mx-auto">
            Fullscreen zero-address-bar cinema app with instant Hindi/Hinglish streams, WhatsApp-style episode alerts, and turbo buffering.
          </p>
        </div>

        {/* Feature Highlights Grid */}
        <div className="w-full grid grid-cols-2 gap-2.5 text-left">
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
            <Zap className="w-4 h-4 text-[#ff7a00]" />
            <p className="text-xs font-black text-white">Instant Turbo Play</p>
            <p className="text-[10.5px] text-zinc-400">Zero-lag fullscreen player</p>
          </div>
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
            <Sparkles className="w-4 h-4 text-[#ff1e56]" />
            <p className="text-xs font-black text-white">Live Episode Alerts</p>
            <p className="text-[10.5px] text-zinc-400">Native OS push popups</p>
          </div>
        </div>

        {/* Optional Deep-Link Preview Card */}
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
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0b0c14] to-transparent" />
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[11px] font-black shadow-lg flex items-center gap-1">
                  <Tv className="w-3 h-3" />
                  <span>{epBadgeText}</span>
                </div>
              </div>
            )}
            <div className="p-3.5 bg-[#0b0c14]/90">
              <h2 className="text-sm sm:text-base font-black text-white leading-tight line-clamp-1">
                {displayTitle}
              </h2>
            </div>
          </div>
        )}

        {/* Primary Native Direct Installer Card */}
        <div className="w-full rounded-3xl bg-white/[0.05] backdrop-blur-2xl border border-white/15 p-4 sm:p-5 space-y-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
          {installPhase !== 'idle' && (
            <div className="p-3 rounded-2xl bg-black/60 border border-[#ff1e56]/40 space-y-2">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="flex items-center gap-1.5 text-white">
                  {installPhase === 'installed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-[#ff1e56] animate-spin" />
                  )}
                  <span>{installStatusLabel}</span>
                </span>
                <span className="font-mono text-amber-300">{installProgress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${installProgress}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    installPhase === 'installed'
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                      : 'bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00]'
                  }`}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleDirectPwaInstall()}
            disabled={installPhase === 'installing' || installPhase === 'installed'}
            className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff7a00] hover:brightness-110 disabled:opacity-80 text-white text-sm sm:text-base font-black shadow-[0_0_32px_rgba(229,9,20,0.55)] flex items-center justify-center gap-2.5 cursor-pointer transition-all active:scale-[0.99]"
          >
            <Download className="w-5 h-5 shrink-0" />
            <span>
              {installPhase === 'installing'
                ? 'Installing to Home Screen...'
                : installPhase === 'installed'
                ? '✅ Installed! Launching...'
                : '📲 Install AsiaFlix Prime App'}
            </span>
          </button>

          <button
            type="button"
            onClick={onLaunchInstalledApp}
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-emerald-200 hover:text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)]"
          >
            <Rocket className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>🚀 Already Installed? Open AsiaFlix App</span>
          </button>

          {onGoToWebsite && (
            <button
              type="button"
              onClick={onGoToWebsite}
              className="w-full py-3 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/15 text-zinc-200 hover:text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <span>Back to Website Portal</span>
            </button>
          )}

          {installHintToast && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold text-center">
              {installHintToast}
            </div>
          )}

          <div className="pt-1 border-t border-white/10 space-y-2">
            <button
              type="button"
              onClick={() => setShowIosGuide((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-bold text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#ff1e56]" />
                <span>iPhone / Safari or Manual Install Steps</span>
              </span>
              <span className="text-[#ff4d6d]">{showIosGuide ? 'Hide Guide' : 'View Steps'}</span>
            </button>

            {(showIosGuide || isIosDevice) && (
              <div className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] text-zinc-300 space-y-1.5 leading-relaxed">
                <p>
                  <strong className="text-white">Android Chrome:</strong> Tap <strong>Install AsiaFlix Prime App</strong> above (or Chrome Menu ⋮ → <strong>Add to Home screen / Install app</strong>).
                </p>
                <p>
                  <strong className="text-white">iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> (⬆️) → <strong>Add to Home Screen</strong> → launch the <strong>AsiaFlix Prime</strong> app.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

