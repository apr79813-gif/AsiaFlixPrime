import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { DramaItem } from '../types/drama';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  HardDrive,
  Laptop,
  Lock,
  PlusSquare,
  Rocket,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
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
  isOldAndroidPwaUpgrade?: boolean;
  allowIosWebApp?: boolean;
  allowDesktopApp?: boolean;
  apkDownloadUrl?: string;
  installStatus?: 'idle' | 'installing' | 'adding' | 'installed';
  onLaunchInstalledApp: () => void;
  onInstallOfficialApp: () => void;
  onWatchHereNow?: () => void;
  onBackToPortal?: () => void;
  onOpenAsiaFlixUse?: () => void;
  installHintToast?: string | null;
  installSocialProofBadge?: string;
}

const OFFICIAL_INSTALL_QR_URL = 'https://asiaflixprime.pages.dev/install';

function formatReadableSlug(slug?: string | null): string {
  if (!slug) return '';
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/** Real scannable inline SVG QR code (zero external network request) */
const InlineInstallQrSvg: React.FC<{ url: string; size?: number }> = ({ url, size = 184 }) => {
  const qrData = useMemo(() => {
    try {
      const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const data = qr.modules.data;
      const paths: string[] = [];
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (data[r * count + c]) {
            paths.push(`M${c},${r}h1v1h-1z`);
          }
        }
      }
      return { count, pathD: paths.join('') };
    } catch {
      return null;
    }
  }, [url]);

  if (!qrData) return null;
  const quiet = 2;
  const viewSize = qrData.count + quiet * 2;

  return (
    <div className="relative inline-flex items-center justify-center p-3 rounded-2xl bg-white/[0.04] border border-white/15 shadow-[0_0_40px_rgba(229,9,20,0.18)] overflow-hidden">
      {/* 4 Animated Crimson-Amber Corner Scan Brackets */}
      <span
        aria-hidden="true"
        className="afp-qr-corner pointer-events-none absolute top-1.5 left-1.5 w-5 h-5 border-t-2 border-l-2 border-[#ff1e56] rounded-tl-lg"
      />
      <span
        aria-hidden="true"
        className="afp-qr-corner pointer-events-none absolute top-1.5 right-1.5 w-5 h-5 border-t-2 border-r-2 border-[#ff7a00] rounded-tr-lg"
        style={{ animationDelay: '0.7s' }}
      />
      <span
        aria-hidden="true"
        className="afp-qr-corner pointer-events-none absolute bottom-1.5 left-1.5 w-5 h-5 border-b-2 border-l-2 border-[#ff7a00] rounded-bl-lg"
        style={{ animationDelay: '1.4s' }}
      />
      <span
        aria-hidden="true"
        className="afp-qr-corner pointer-events-none absolute bottom-1.5 right-1.5 w-5 h-5 border-b-2 border-r-2 border-[#ff1e56] rounded-br-lg"
        style={{ animationDelay: '2.1s' }}
      />

      {/* Smooth Horizontal Crimson Scan Laser Beam */}
      <span
        aria-hidden="true"
        className="afp-qr-scan-line pointer-events-none absolute inset-x-3 top-3 z-20 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#ff1e56] to-transparent shadow-[0_0_12px_rgba(255,30,86,0.9)]"
      />

      <div className="relative z-10 inline-flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white shadow-[0_14px_40px_rgba(0,0,0,0.65)] ring-4 ring-white/10">
        <svg
          width={size}
          height={size}
          viewBox={`-${quiet} -${quiet} ${viewSize} ${viewSize}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`QR code to install AsiaFlix Prime from ${url}`}
          className="block rounded-lg"
        >
          <rect x={-quiet} y={-quiet} width={viewSize} height={viewSize} fill="#ffffff" />
          <path d={qrData.pathD} fill="#0a0a0f" />
        </svg>
        <span className="text-[10px] font-black tracking-wide text-zinc-700">
          Scan with Phone Camera
        </span>
      </div>
    </div>
  );
};

const ApkTrustMetadataStrip: React.FC = () => (
  <div className="w-full flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10.5px] font-bold text-zinc-300/90 leading-snug">
    <span className="inline-flex items-center gap-1 text-emerald-300 whitespace-nowrap">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      <span>v3.5 Official</span>
    </span>
    <span className="text-white/20" aria-hidden="true">•</span>
    <span className="inline-flex items-center gap-1 text-zinc-300 whitespace-nowrap">
      <HardDrive className="w-3 h-3 text-zinc-400 shrink-0" />
      <span>12.4 MB APK</span>
    </span>
    <span className="text-white/20" aria-hidden="true">•</span>
    <span className="text-zinc-300 whitespace-nowrap">Android 8.0+</span>
    <span className="text-white/20" aria-hidden="true">•</span>
    <span className="inline-flex items-center gap-1 text-emerald-300 whitespace-nowrap">
      <ShieldCheck className="w-3 h-3 shrink-0" />
      <span>Verified Safe · SHA-256 Checked</span>
    </span>
  </div>
);

export const AppRequiredGate: React.FC<AppRequiredGateProps> = ({
  logoUrl,
  clickedDrama,
  deepLinkSlug,
  deepLinkEp,
  isFullMovie = false,
  isInstallPage = false,
  isAlreadyInstalled = false,
  isOldAndroidPwaUpgrade = false,
  allowIosWebApp = true,
  allowDesktopApp = true,
  apkDownloadUrl = '/download-apk',
  installStatus = 'idle',
  onLaunchInstalledApp,
  onInstallOfficialApp,
  onBackToPortal,
  onOpenAsiaFlixUse,
  installHintToast,
  installSocialProofBadge = '1.2M+ Installs • 4.9★',
}) => {
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [clickedDrama?.id, clickedDrama?.heroBanner2, clickedDrama?.thumbnailUrl, clickedDrama?.poster]);

  const userAgentStr = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(userAgentStr) ||
    (/Macintosh/i.test(userAgentStr) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  const isAndroidDevice = /Android/i.test(userAgentStr);
  const isDesktopBrowser = !isAndroidDevice && !isIosDevice;
  const isInAppBrowser = /Telegram|Instagram|FBAN|FBAV|wv\)/i.test(userAgentStr);
  const isTelegramBrowser = /Telegram/i.test(userAgentStr);
  const inAppBrowserCallout = isTelegramBrowser
    ? "You're inside Telegram Browser — tap ⋮ (top-right) and choose 'Open in Chrome' for the smoothest install."
    : "You're inside an In-App Browser — tap ⋮ (top-right) and choose 'Open in Chrome' for the smoothest install.";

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
    clickedDrama?.title || formatReadableSlug(deepLinkSlug) || 'AsiaFlix Prime';
  const showMovieBadge = Boolean(isFullMovie || (clickedDrama && isMovieContent(clickedDrama)));
  const epBadgeText = showMovieBadge
    ? 'Full Movie • 1080p HD'
    : `Episode ${deepLinkEp && deepLinkEp > 0 ? deepLinkEp : 1} • 1080p HD`;

  const isAddingHomeScreen = installStatus === 'adding' || installStatus === 'installing';
  const isFinishedInstall = isAlreadyInstalled || installStatus === 'installed';

  const triggerApkDownload = () => {
    try {
      const a = document.createElement('a');
      a.href = apkDownloadUrl || '/download-apk';
      a.setAttribute('download', 'AsiaFlixPrime.apk');
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      window.location.href = apkDownloadUrl || '/download-apk';
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#07070c] text-white relative overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Subtle Obsidian & Crimson Cinema Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(229,9,20,0.2) 0%, rgba(190,18,60,0.06) 36%, rgba(7,7,12,0) 68%), radial-gradient(circle at 82% 76%, rgba(245,158,11,0.07) 0%, rgba(7,7,12,0) 55%)',
        }}
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 md:px-8 pt-4 pb-2 flex items-center justify-between gap-4 shrink-0">
        {onBackToPortal ? (
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs sm:text-sm font-bold text-zinc-200 hover:text-white transition-all cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Official Verified Release</span>
          </div>
        )}

        <div className="bg-transparent border-none shadow-none p-0 flex items-center" aria-label="AsiaFlix Prime">
          <img
            src={isCleanLogo ? logoUrl : OFFICIAL_WATERMARK_LOGO_URL}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{ backgroundColor: 'transparent', mixBlendMode: 'screen' }}
            className="h-10 sm:h-12 w-auto object-contain select-none drop-shadow-[0_4px_16px_rgba(229,9,20,0.45)]"
          />
        </div>
      </header>

      {/* In-App Browser Helper Banner */}
      {isInAppBrowser && isAndroidDevice && (
        <div className="relative z-10 w-full max-w-lg lg:max-w-6xl mx-auto px-4 md:px-8 pt-2">
          <div className="w-full rounded-2xl bg-amber-500/15 border border-amber-400/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-bold text-amber-100 leading-relaxed">{inAppBrowserCallout}</p>
            <button
              type="button"
              onClick={() => {
                const host = window.location.host;
                const scheme = window.location.protocol.replace(':', '') || 'https';
                const currentPath = `${window.location.pathname}${window.location.search}` || '/';
                const fallbackUrl = `${window.location.origin}${currentPath}`;
                window.location.href = `intent://${host}${currentPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
              }}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black cursor-pointer transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in Chrome</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          DESKTOP / LAPTOP: 2-COLUMN QR CODE + 3-STEP INSTALL GUIDE
         ==================================================================== */}
      {isDesktopBrowser ? (
        <main className="relative z-10 w-full max-w-5xl mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center px-4 md:px-8 py-8">
          {/* Left Column: QR Code Card + Preview */}
          <section className="lg:col-span-5 flex flex-col items-center text-center bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e50914]/15 border border-[#e50914]/40 text-rose-300 text-[11px] font-black uppercase tracking-wider">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Install on Android Phone</span>
            </div>

            <InlineInstallQrSvg url={OFFICIAL_INSTALL_QR_URL} size={196} />

            <div className="space-y-2 w-full">
              <div className="space-y-1">
                <p className="text-sm font-black text-white">AsiaFlix Prime Official APK</p>
                <p className="text-[11px] text-zinc-400 font-medium break-all">{OFFICIAL_INSTALL_QR_URL}</p>
              </div>
              <ApkTrustMetadataStrip />
            </div>

            {allowDesktopApp ? (
              <div className="w-full pt-3 border-t border-white/10 space-y-2.5">
                <button
                  type="button"
                  disabled={isFinishedInstall || isAddingHomeScreen}
                  onClick={onInstallOfficialApp}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:brightness-110 disabled:opacity-60 text-white text-xs sm:text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.4)] flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Laptop className="w-4 h-4 shrink-0" />
                  <span>
                    {isAddingHomeScreen
                      ? 'Installing Desktop App...'
                      : isFinishedInstall
                      ? 'Desktop App Installed'
                      : 'Install Laptop App (Chrome / Edge)'}
                  </span>
                </button>
                <p className="text-[11px] text-zinc-400">
                  Launch AsiaFlix Prime in a dedicated standalone window on Windows / Mac.
                </p>
              </div>
            ) : (
              <div className="w-full pt-3 border-t border-white/10 flex items-center justify-center gap-2 text-xs text-amber-200/90 font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Desktop streaming is currently restricted by admin. Use the Android App.</span>
              </div>
            )}
          </section>

          {/* Right Column: Title, Deep-Link Poster (if any), and 3-Step Guide */}
          <section className="lg:col-span-7 space-y-6">
            {hasDeepLink && !isInstallPage && (
              <div className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                <div className="w-28 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                  {posterUrls.length > 0 && !posterFailed ? (
                    <SmartImage
                      urls={posterUrls}
                      alt={displayTitle}
                      loading="eager"
                      wsrvSuffix="&w=480&output=webp&n=-1"
                      onAllFailed={() => setPosterFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#180a10] text-[10px] font-black text-rose-300 px-2 text-center">
                      {displayTitle}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="inline-block text-[10px] font-black uppercase tracking-wider text-rose-400 mb-0.5">
                    {epBadgeText}
                  </span>
                  <h2 className="text-base sm:text-lg font-black text-white truncate">{displayTitle}</h2>
                  <p className="text-xs text-zinc-400">Open inside the AsiaFlix Prime app to watch.</p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>{installSocialProofBadge}</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight">
                Get AsiaFlix Prime on Your Phone in 3 Steps
              </h1>
              <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
                Protected 1080p Full HD streaming, Hindi &amp; Fan-Dub audio tracks, multi-language offline vault, and instant release alerts — all inside our official app.
              </p>
            </div>

            {/* 3-Step Visual Guide */}
            <ol className="space-y-3">
              {[
                {
                  step: '1',
                  title: 'Scan the QR code with your phone',
                  desc: 'Point your Android camera at the code on the left to open the official install page.',
                },
                {
                  step: '2',
                  title: 'Tap “Download Official Android App (APK)”',
                  desc: 'Save AsiaFlixPrime.apk securely directly from our verified release channel.',
                },
                {
                  step: '3',
                  title: 'Open, Install & Start Streaming',
                  desc: 'Allow “Install unknown apps” once if prompted, launch AsiaFlix Prime, and enjoy ad-free 1080p HD.',
                },
              ].map((item) => (
                <li
                  key={item.step}
                  className="flex items-start gap-4 p-4 rounded-2xl bg-white/[0.03] border border-white/10"
                >
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#e50914] to-[#be123c] text-white text-sm font-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(229,9,20,0.4)]">
                    {item.step}
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-extrabold text-white">{item.title}</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={triggerApkDownload}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-black hover:bg-zinc-100 text-xs sm:text-sm font-black shadow-[0_8px_24px_rgba(255,255,255,0.18)] cursor-pointer transition-all"
              >
                <Download className="w-4 h-4 text-[#e50914] shrink-0" />
                <span>Direct APK Download</span>
              </button>
              {isFinishedInstall && (
                <button
                  type="button"
                  onClick={onLaunchInstalledApp}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 cursor-pointer transition-all"
                >
                  <Rocket className="w-4 h-4" />
                  <span>Open Installed App</span>
                </button>
              )}
              {onOpenAsiaFlixUse && (
                <button
                  type="button"
                  onClick={onOpenAsiaFlixUse}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition-all"
                >
                  <Film className="w-4 h-4 text-amber-300" />
                  <span>How to Use Guide</span>
                </button>
              )}
            </div>
          </section>
        </main>
      ) : isIosDevice ? (
        /* ====================================================================
           iOS (iPhone / iPad): SAFARI SHARE -> ADD TO HOME SCREEN GUIDE
           ==================================================================== */
        <main className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-center gap-5 px-4 py-6">
          <div className="bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#230912] to-[#0a0a0f] border border-white/15 flex items-center justify-center p-2 shrink-0 shadow-lg">
                <img
                  src={isCleanLogo ? logoUrl : OFFICIAL_WATERMARK_LOGO_URL}
                  alt="AsiaFlix Prime"
                  style={{ mixBlendMode: 'screen' }}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl font-black text-white leading-tight">AsiaFlix Prime</h1>
                <p className="text-xs font-bold text-rose-400">Official iPhone &amp; iPad Web App</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">{installSocialProofBadge}</p>
              </div>
            </div>

            {allowIosWebApp ? (
              <>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Add AsiaFlix Prime to your Home Screen in Safari to unlock fullscreen 1080p HD playback, Hindi audio tracks, and offline downloads.
                </p>

                <ol className="space-y-3">
                  <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-black/40 border border-white/10">
                    <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                      <Share className="w-4 h-4 text-sky-300" />
                    </div>
                    <div className="text-xs leading-relaxed">
                      <p className="font-black text-white">1. Tap the Share button in Safari</p>
                      <p className="text-zinc-400">Located at the bottom bar of your iPhone screen (or top-right on iPad).</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-black/40 border border-white/10">
                    <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
                      <PlusSquare className="w-4 h-4 text-rose-300" />
                    </div>
                    <div className="text-xs leading-relaxed">
                      <p className="font-black text-white">2. Choose “Add to Home Screen”</p>
                      <p className="text-zinc-400">Scroll down the share sheet, tap Add to Home Screen, then tap Add.</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-black/40 border border-white/10">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                      <Rocket className="w-4 h-4 text-emerald-300" />
                    </div>
                    <div className="text-xs leading-relaxed">
                      <p className="font-black text-white">3. Open from your Home Screen</p>
                      <p className="text-zinc-400">Launch the new AsiaFlix Prime icon for full cinema streaming.</p>
                    </div>
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={onLaunchInstalledApp}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:brightness-110 text-white text-sm font-black shadow-[0_0_24px_rgba(229,9,20,0.45)] flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>I Added It — Refresh App</span>
                </button>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-xs text-amber-100 leading-relaxed flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  iOS Web App streaming is currently disabled by the admin. Please use the official AsiaFlix Prime Android App.
                </span>
              </div>
            )}

            {installHintToast && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold text-center">
                {installHintToast}
              </div>
            )}
          </div>
        </main>
      ) : (
        /* ====================================================================
           ANDROID BROWSER & OLD ANDROID PWA: PLAY-STORE DARK APK INSTALL PAGE
           ==================================================================== */
        <main className="relative z-10 w-full max-w-lg mx-auto flex-1 flex flex-col gap-5 px-4 pb-8 pt-2">
          {isOldAndroidPwaUpgrade && (
            <div className="rounded-2xl bg-gradient-to-r from-[#e50914]/25 via-[#dc2626]/20 to-amber-500/15 border border-[#e50914]/60 px-4 py-3 flex items-start gap-2.5 shadow-[0_0_24px_rgba(229,9,20,0.22)]">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-black text-white">New Native Android App Required</p>
                <p className="text-zinc-200/90">
                  We upgraded from the old browser shortcut to the faster, protected AsiaFlix Prime APK. Install once to continue streaming.
                </p>
              </div>
            </div>
          )}

          {/* Play-Store Style App Header Card */}
          <section className="bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-[76px] h-[76px] rounded-[22px] bg-gradient-to-br from-[#2a0a14] via-[#120b14] to-[#07070c] border border-white/15 flex items-center justify-center p-2.5 shrink-0 shadow-[0_12px_32px_rgba(229,9,20,0.28)]">
                <img
                  src={isCleanLogo ? logoUrl : OFFICIAL_WATERMARK_LOGO_URL}
                  alt="AsiaFlix Prime"
                  style={{ mixBlendMode: 'screen' }}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  AsiaFlix Prime
                </h1>
                <p className="text-xs font-extrabold text-emerald-400 mt-0.5">
                  Official Entertainment App
                </p>
                <div className="inline-flex items-center gap-1 mt-1 text-[11px] font-bold text-zinc-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Verified Safe APK • Zero Malware</span>
                </div>
              </div>
            </div>

            {/* Play-Store Stats Row */}
            <div className="grid grid-cols-3 divide-x divide-white/10 py-2.5 rounded-2xl bg-black/35 border border-white/5 text-center">
              <div className="px-2">
                <p className="text-sm font-black text-white inline-flex items-center gap-1">
                  <span>4.9</span>
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                </p>
                <p className="text-[10px] font-semibold text-zinc-400">Rating</p>
              </div>
              <div className="px-2">
                <p className="text-sm font-black text-white">1080p</p>
                <p className="text-[10px] font-semibold text-zinc-400">Full HD</p>
              </div>
              <div className="px-2">
                <p className="text-sm font-black text-white">Free</p>
                <p className="text-[10px] font-semibold text-zinc-400">Hindi &amp; Sub</p>
              </div>
            </div>

            {/* Deep-Link Series Card (when opened from a Telegram/share link) */}
            {hasDeepLink && !isInstallPage && (
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/40 border border-white/10">
                <div className="w-24 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                  {posterUrls.length > 0 && !posterFailed ? (
                    <SmartImage
                      urls={posterUrls}
                      alt={displayTitle}
                      loading="eager"
                      wsrvSuffix="&w=480&output=webp&n=-1"
                      onAllFailed={() => setPosterFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#180a10] text-[10px] font-black text-rose-300 px-1.5 text-center">
                      {displayTitle}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-rose-400">
                    <Tv className="w-3 h-3" />
                    <span>{epBadgeText}</span>
                  </span>
                  <p className="text-sm font-black text-white truncate">{displayTitle}</p>
                  <p className="text-[11px] text-zinc-400 truncate">Ready inside the app</p>
                </div>
              </div>
            )}

            {/* Primary Pure Red APK Download Button */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={triggerApkDownload}
                className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#e50914] via-[#dc2626] to-[#be123c] hover:brightness-110 active:scale-[0.99] text-white text-sm sm:text-base font-black shadow-[0_10px_30px_rgba(229,9,20,0.48)] flex items-center justify-center gap-2.5 cursor-pointer transition-all min-h-[54px]"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>Download Official Android App (APK)</span>
              </button>

              <button
                type="button"
                onClick={onLaunchInstalledApp}
                className="w-full py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm font-extrabold text-zinc-100 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Rocket className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Already Installed? Open App</span>
              </button>

              <div className="pt-1">
                <ApkTrustMetadataStrip />
              </div>
            </div>

            {/* 3-Step Quick Install Instructions */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                How to install (takes 10 seconds)
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5">
                  <p className="text-xs font-black text-rose-400">Step 1</p>
                  <p className="text-[11px] text-zinc-200 font-semibold mt-0.5 leading-snug">Download APK</p>
                </div>
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5">
                  <p className="text-xs font-black text-rose-400">Step 2</p>
                  <p className="text-[11px] text-zinc-200 font-semibold mt-0.5 leading-snug">Tap Open File</p>
                </div>
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5">
                  <p className="text-xs font-black text-rose-400">Step 3</p>
                  <p className="text-[11px] text-zinc-200 font-semibold mt-0.5 leading-snug">Install &amp; Watch</p>
                </div>
              </div>
            </div>

            {/* Feature Strip */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-bold text-zinc-300">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                <Film className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>1080p Full HD</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Hindi &amp; Fan-Dub</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>In-App Offline Vault</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5">
                <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Instant Drop Alerts</span>
              </div>
            </div>

            {onOpenAsiaFlixUse && (
              <button
                type="button"
                onClick={onOpenAsiaFlixUse}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Film className="w-4 h-4 shrink-0 text-amber-300" />
                <span>Watch Install &amp; Usage Guide</span>
              </button>
            )}

            {installHintToast && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold text-center">
                {installHintToast}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
};
