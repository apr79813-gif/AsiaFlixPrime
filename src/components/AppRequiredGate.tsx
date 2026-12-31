import React, { useMemo } from 'react';
import { DramaItem } from '../types/drama';
import {
  Apple,
  ArrowLeft,
  Download,
  Film,
  Info,
  Laptop,
  Lock,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
  Volume2,
} from 'lucide-react';
import { isMovieContent } from '../services/urlHelper';
import { OFFICIAL_WATERMARK_LOGO_URL } from './AnimatedChannelLogo';
import { SmartImage } from './SmartImage';
import { detectDeviceOs, DetectedPlatformOs } from '../utils/deviceIdentity';

interface AppRequiredGateProps {
  logoUrl: string;
  clickedDrama: DramaItem | null;
  deepLinkSlug?: string | null;
  deepLinkEp?: number | null;
  isFullMovie?: boolean;
  isInstallPage?: boolean;
  isAlreadyInstalled?: boolean;
  isOldAndroidPwaUpgrade?: boolean;
  allowIosWebApp?: boolean;
  allowDesktopApp?: boolean;
  allowIosSafariFallback?: boolean;
  apkDownloadUrl?: string;
  installStatus?: 'idle' | 'installing' | 'adding' | 'installed';
  onLaunchInstalledApp?: () => void;
  onInstallOfficialApp?: () => void;
  onBackToPortal?: () => void;
  onOpenAsiaFlixUse?: () => void;
  installHintToast?: string | null;
  installSocialProofBadge?: string;
}

interface PlatformOption {
  key: Exclude<DetectedPlatformOs, 'other'>;
  label: string;
  shortLabel: string;
  buttonLabel: string;
  href: string;
  badge: string;
  helperNote?: string;
  isComingSoon?: boolean;
  secondaryHref?: string;
  secondaryLabel?: string;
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
  apkDownloadUrl,
  onBackToPortal,
  onOpenAsiaFlixUse,
  installHintToast,
  installSocialProofBadge,
}) => {
  const detectedOs = useMemo<DetectedPlatformOs>(() => detectDeviceOs(), []);
  const primaryKey: Exclude<DetectedPlatformOs, 'other'> =
    detectedOs === 'android' || detectedOs === 'windows' || detectedOs === 'macos' || detectedOs === 'ios'
      ? detectedOs
      : 'android';

  const androidHref = (apkDownloadUrl || '').trim() || '/download-apk';

  const platforms: Record<Exclude<DetectedPlatformOs, 'other'>, PlatformOption> = useMemo(
    () => ({
      android: {
        key: 'android',
        label: 'Android',
        shortLabel: 'Android (.APK)',
        buttonLabel: 'Download Protected Android App (.APK)',
        href: androidHref,
        badge: 'Android 6.0+',
        helperNote: 'Installs the official AsiaFlix Prime protected APK with hardware screen-capture blocking enabled.',
      },
      windows: {
        key: 'windows',
        label: 'Windows',
        shortLabel: 'Windows (.EXE)',
        buttonLabel: 'Download Protected Windows App (.EXE)',
        href: '/download-apk?platform=win',
        badge: 'Windows 10 / 11',
        helperNote: 'If Windows Defender asks on first run, click "More info" -> "Run anyway".',
      },
      macos: {
        key: 'macos',
        label: 'macOS',
        shortLabel: 'Mac (.DMG)',
        buttonLabel: 'Download Protected Mac App (.DMG)',
        href: '/download-apk?platform=mac',
        badge: 'macOS 12+',
        helperNote: 'On first open, Right-click the app -> Open.',
      },
      ios: {
        key: 'ios',
        label: 'iPhone / iPad',
        shortLabel: 'iOS (.IPA)',
        buttonLabel: 'iOS Official App Coming Soon',
        href: '/download-apk?platform=ios',
        badge: 'Sideload Only',
        isComingSoon: true,
        secondaryHref: '/download-apk?platform=ios',
        secondaryLabel: 'Download Unsigned .IPA',
        helperNote: 'Requires AltStore / Sideloadly. Unsigned sideloaded apps expire every 7 days and must be refreshed.',
      },
    }),
    [androidHref]
  );

  const primary = platforms[primaryKey];
  const secondaryList = (['android', 'windows', 'macos', 'ios'] as const)
    .filter((k) => k !== primaryKey)
    .map((k) => platforms[k]);

  const title = clickedDrama?.title || formatReadableSlug(deepLinkSlug) || 'AsiaFlix Prime';
  const poster = clickedDrama?.poster || '';
  const hasSpecificDrama = Boolean(clickedDrama || deepLinkSlug);
  const isMovie = clickedDrama ? isMovieContent(clickedDrama) : isFullMovie;

  const renderPlatformIcon = (key: PlatformOption['key'], className = 'w-5 h-5') => {
    if (key === 'android') return <Smartphone className={className} />;
    if (key === 'windows') return <Monitor className={className} />;
    if (key === 'macos') return <Laptop className={className} />;
    return <Apple className={className} />;
  };

  return (
    <div
      data-testid="app-required-gate"
      className="min-h-screen w-full bg-black text-white relative overflow-x-hidden flex flex-col items-center justify-center px-4 py-10 sm:py-14"
    >
      {onBackToPortal && (hasSpecificDrama || !isInstallPage) && (
        <button
          type="button"
          onClick={onBackToPortal}
          data-testid="gate-back-to-website"
          className="fixed top-4 left-4 z-30 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#121216] hover:bg-[#1e1e24] border border-white/15 text-xs sm:text-sm font-bold text-white shadow-lg transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Website</span>
        </button>
      )}

      <main className="relative z-10 w-full max-w-2xl rounded-3xl bg-[#0b0b0f] border border-white/12 shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top Crimson Accent Line */}
        <div className="h-1 w-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00]" />

        <div className="p-6 sm:p-9 space-y-6">
          {/* Header / Brand */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={logoUrl || OFFICIAL_WATERMARK_LOGO_URL}
                alt="AsiaFlix Prime"
                className="w-12 h-12 rounded-2xl object-cover ring-2 ring-[#e50914]/50 shadow-lg shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate">
                  AsiaFlix Prime
                </h1>
                <p className="text-xs font-semibold text-zinc-400">
                  Protected Native App Required
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{installSocialProofBadge || 'Protected HD Streaming'}</span>
            </div>
          </div>

          {/* Optional Targeted Drama Banner */}
          {hasSpecificDrama && (
            <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              {poster && (
                <div className="w-12 h-16 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                  <SmartImage urls={[poster]} alt={title} className="w-full h-full object-cover" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[#ff4d6d]">
                  {isMovie ? 'Full Movie Ready in App' : deepLinkEp ? `Episode ${deepLinkEp} Ready in App` : 'Series Ready in App'}
                </p>
                <p className="text-sm font-black text-white truncate">{title}</p>
                <p className="text-[11px] text-zinc-400">
                  Open in the protected native app to stream in HD.
                </p>
              </div>
            </div>
          )}

          {/* Core Security Notice */}
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-400">
              <Lock className="w-3.5 h-3.5" />
              <span>Browser Playback Disabled</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
              Download the Official Protected App
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              For content protection, AsiaFlix Prime runs exclusively inside our native desktop and mobile apps with built-in anti-recording protection. Browser shortcuts and PWA installs are no longer supported on Android, Windows, or macOS.
            </p>
          </div>

          {/* Primary Detected OS Download Card */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sm font-extrabold text-white">
                <span className="w-9 h-9 rounded-xl bg-[#e50914]/20 border border-[#e50914]/40 flex items-center justify-center text-[#ff4d6d]">
                  {renderPlatformIcon(primary.key)}
                </span>
                <div>
                  <p className="text-xs text-zinc-400 font-semibold">Detected Device</p>
                  <p className="leading-none">{primary.label}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/12 text-[11px] font-bold text-zinc-200">
                {primary.badge}
              </span>
            </div>

            {primary.isComingSoon ? (
              <div className="space-y-2.5">
                <div className="w-full py-3.5 px-4 rounded-xl bg-zinc-800/90 border border-white/12 text-zinc-200 font-black text-sm flex items-center justify-center gap-2">
                  <Apple className="w-4 h-4" />
                  <span>{primary.buttonLabel}</span>
                </div>
                {primary.secondaryHref && primary.secondaryLabel && (
                  <a
                    href={primary.secondaryHref}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-rose-950/50"
                  >
                    <Download className="w-4 h-4" />
                    <span>{primary.secondaryLabel}</span>
                  </a>
                )}
              </div>
            ) : (
              <a
                href={primary.href}
                className="w-full py-4 px-5 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff5a1f] hover:brightness-110 active:scale-[0.99] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all shadow-[0_12px_32px_rgba(229,9,20,0.45)]"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>{primary.buttonLabel}</span>
              </a>
            )}

            {primary.helperNote && (
              <div className="flex items-start gap-2 rounded-xl bg-black/40 border border-white/10 p-3 text-xs text-zinc-300 leading-relaxed">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{primary.helperNote}</span>
              </div>
            )}

            {installHintToast && (
              <div className="rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-2 text-xs text-sky-200 font-semibold">
                {installHintToast}
              </div>
            )}
          </div>

          {/* Secondary Downloads for Other Platforms */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Other Platforms
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {secondaryList.map((plat) => (
                <a
                  key={plat.key}
                  href={plat.href}
                  className="flex flex-col gap-1 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 transition-all text-left"
                >
                  <div className="flex items-center justify-between gap-2 text-white">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold">
                      {renderPlatformIcon(plat.key, 'w-4 h-4 text-[#ff4d6d]')}
                      {plat.shortLabel}
                    </span>
                    <Download className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  </div>
                  <span className="text-[10.5px] text-zinc-400 font-medium">
                    {plat.isComingSoon ? 'Unsigned sideload' : plat.badge}
                  </span>
                </a>
              ))}
            </div>
          </div>

          {/* Feature Highlights */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-zinc-300 font-semibold">
              <Film className="w-4 h-4 text-[#ff4d6d] shrink-0" />
              <span>1080p HD Streams</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-300 font-semibold">
              <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Clean Hindi Audio</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-300 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Anti-Capture Lock</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-300 font-semibold">
              <Tv className="w-4 h-4 text-sky-400 shrink-0" />
              <span>1 Phone + 1 PC</span>
            </div>
          </div>

          {onOpenAsiaFlixUse && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onOpenAsiaFlixUse}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ff4d6d]" />
                <span>Need help installing? Watch quick guide</span>
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AppRequiredGate;
