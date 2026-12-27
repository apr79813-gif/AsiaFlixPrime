import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AdConfig, DEFAULT_AD_CONFIG } from '../services/supabaseService';

interface AdBannerSlotProps {
  slot: 'home' | 'modal' | 'footer' | 'mid_1' | 'mid_2';
  adConfig: AdConfig;
  isPhoneDevice?: boolean;
  paused?: boolean;
  compact?: boolean;
}

function sanitizeHttpUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({
  slot,
  adConfig,
  isPhoneDevice = false,
  paused = false,
  compact = false,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const nativeIframeRef = useRef<HTMLIFrameElement>(null);
  const nativeContainerRef = useRef<HTMLDivElement>(null);
  const [adUnavailable, setAdUnavailable] = useState(false);
  const [hasPopulatedAd, setHasPopulatedAd] = useState(false);
  const [isBannerClosed, setIsBannerClosed] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isInViewport, setIsInViewport] = useState(false);
  const lastLoadAtRef = useRef<number>(Date.now());
  const refreshCountRef = useRef<number>(0);

  const isSlotVisible = useMemo(() => {
    if (isBannerClosed) return false;
    if (!adConfig || !adConfig.enabled) return false;
    if (slot === 'home' && !adConfig.showHomeBanner) return false;
    if (slot === 'modal' && !adConfig.showModalBanner) return false;
    if (slot === 'footer' && !adConfig.showFooterNative) return false;
    if ((slot === 'mid_1' || slot === 'mid_2') && adConfig.showMidCatalogBanners === false) {
      return false;
    }
    return true;
  }, [isBannerClosed, adConfig, slot]);

  const isLeaderboardBannerSlot =
    slot === 'home' || slot === 'modal' || slot === 'mid_1' || slot === 'mid_2';

  const safeBannerKey = useMemo(() => {
    const raw = (adConfig?.banner728Key || DEFAULT_AD_CONFIG.banner728Key).trim();
    return raw.replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_AD_CONFIG.banner728Key;
  }, [adConfig?.banner728Key]);

  const safeAdDomain = useMemo(() => {
    const raw = (adConfig?.adDomain || DEFAULT_AD_CONFIG.adDomain).trim();
    const cleaned = raw
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-zA-Z0-9.-]/g, '');
    return cleaned || DEFAULT_AD_CONFIG.adDomain;
  }, [adConfig?.adDomain]);

  const safeNativeScriptSrc = useMemo(() => {
    return (
      sanitizeHttpUrl(adConfig?.nativeScriptSrc) ||
      DEFAULT_AD_CONFIG.nativeScriptSrc
    );
  }, [adConfig?.nativeScriptSrc]);

  const safeNativeContainerId = useMemo(() => {
    const raw = (adConfig?.nativeContainerId || DEFAULT_AD_CONFIG.nativeContainerId).trim();
    return raw.replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_AD_CONFIG.nativeContainerId;
  }, [adConfig?.nativeContainerId]);

  const adHtmlString = useMemo(() => {
    const customHtml = adConfig?.customBannerHtml?.trim();
    if (customHtml) {
      return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>html,body{margin:0;padding:0;background:transparent;display:flex;justify-content:center;align-items:center;overflow:hidden;}</style>
  </head>
  <body>
    ${customHtml}
  </body>
</html>`;
    }

    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>html,body{margin:0;padding:0;background:transparent;display:flex;justify-content:center;align-items:center;overflow:hidden;}</style>
  </head>
  <body>
    <script type="text/javascript">
      atOptions = {
        'key' : '${safeBannerKey}',
        'format' : 'iframe',
        'height' : 90,
        'width' : 728,
        'params' : {}
      };
    </script>
    <script type="text/javascript" src="https://${safeAdDomain}/${safeBannerKey}/invoke.js"></script>
  </body>
</html>`;
  }, [adConfig?.customBannerHtml, safeBannerKey, safeAdDomain]);

  const customNativeUsesDocWrite = useMemo(() => {
    if (slot !== 'footer' || !adConfig?.customNativeHtml) return false;
    return /document\.write/i.test(adConfig.customNativeHtml);
  }, [slot, adConfig?.customNativeHtml]);

  const customNativeHtmlString = useMemo(() => {
    if (!customNativeUsesDocWrite || !adConfig?.customNativeHtml) return '';
    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>html,body{margin:0;padding:0;background:transparent;color:#ffffff;overflow:hidden;font-family:system-ui,-apple-system,sans-serif;}</style>
  </head>
  <body>
    ${adConfig.customNativeHtml}
  </body>
</html>`;
  }, [customNativeUsesDocWrite, adConfig?.customNativeHtml]);

  const nativeGridCustomCss = useMemo(() => {
    const id = safeNativeContainerId;
    return `
      #${id} {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        overflow: hidden !important;
        margin: 0 auto !important;
        box-sizing: border-box !important;
      }
      @media (max-width: 639px) {
        #${id} {
          max-width: 300px !important;
          margin: 0 auto !important;
        }
        #${id} :is(div, ul):has(> a),
        #${id} :is(div, ul):has(> div > a) {
          display: flex !important;
          flex-direction: column !important;
          gap: 8px !important;
          width: 100% !important;
          max-width: 300px !important;
          margin: 0 auto !important;
          padding: 0 !important;
          box-sizing: border-box !important;
        }
        #${id} :is(div, ul):has(> a) > *,
        #${id} :is(div, ul):has(> div > a) > * {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          margin: 0 !important;
          float: none !important;
          box-sizing: border-box !important;
        }
        #${id} a {
          display: flex !important;
          flex-direction: row !important;
          align-items: center !important;
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          margin: 0 !important;
          float: none !important;
          padding: 8px !important;
          gap: 10px !important;
          border-radius: 12px !important;
          box-sizing: border-box !important;
        }
        #${id} img {
          width: 72px !important;
          min-width: 72px !important;
          max-width: 72px !important;
          height: 54px !important;
          object-fit: cover !important;
          border-radius: 8px !important;
          flex-shrink: 0 !important;
        }
        #${id} [class*="title"],
        #${id} p,
        #${id} span,
        #${id} h3,
        #${id} h4 {
          font-size: 11.5px !important;
          line-height: 1.3 !important;
          display: -webkit-box !important;
          -webkit-line-clamp: 2 !important;
          -webkit-box-orient: vertical !important;
          overflow: hidden !important;
          text-align: left !important;
          min-width: 0 !important;
          flex: 1 1 auto !important;
        }
      }
      #${id} a {
        display: flex;
        flex-direction: column;
        gap: 8px;
        text-decoration: none;
        border-radius: 16px;
        padding: 10px;
        background: linear-gradient(160deg, rgba(255,255,255,0.045), rgba(14,15,24,0.92));
        border: 1px solid rgba(255,255,255,0.12);
        box-shadow: 0 8px 24px rgba(0,0,0,0.55), 0 0 18px rgba(229,9,20,0.14);
        transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
        overflow: hidden;
        box-sizing: border-box;
      }
      #${id} a:hover {
        transform: translateY(-4px);
        border-color: rgba(245,158,11,0.65);
        box-shadow: 0 14px 32px rgba(229,9,20,0.28), 0 0 22px rgba(168,85,247,0.28);
      }
      #${id} img {
        border-radius: 14px !important;
        border: 1px solid rgba(255,255,255,0.14) !important;
        box-shadow: 0 6px 20px rgba(0,0,0,0.6) !important;
        object-fit: cover !important;
        transition: transform 0.35s ease !important;
        width: 100%;
        height: auto;
      }
      #${id} a:hover img {
        transform: scale(1.03);
      }
      #${id} [class*="title"],
      #${id} p,
      #${id} span,
      #${id} h3,
      #${id} h4 {
        color: #ffffff !important;
        font-weight: 800 !important;
        letter-spacing: 0.01em;
        transition: color 0.2s ease;
      }
      #${id} a:hover [class*="title"],
      #${id} a:hover p,
      #${id} a:hover h3,
      #${id} a:hover h4 {
        color: #fcd34d !important;
      }
    `;
  }, [safeNativeContainerId]);

  // Reset states whenever config changes
  useEffect(() => {
    setAdUnavailable(false);
    setHasPopulatedAd(false);
    lastLoadAtRef.current = Date.now();
    refreshCountRef.current = 0;
    setRefreshNonce(0);
  }, [
    slot,
    adConfig?.enabled,
    adConfig?.banner728Key,
    adConfig?.adDomain,
    adConfig?.customBannerHtml,
    adConfig?.nativeScriptSrc,
    adConfig?.nativeContainerId,
    adConfig?.customNativeHtml,
  ]);

  // Track whether this banner slot is actively visible in the viewport for policy-safe refresh
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInViewport(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsInViewport(Boolean(entry && entry.isIntersecting && entry.intersectionRatio >= 0.25));
      },
      { threshold: [0, 0.25, 0.5] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [isSlotVisible, hasPopulatedAd]);

  // Safe Active Viewable Auto-Refresh:
  // Only refreshes when tab is visible, banner is in viewport, >= 80s elapsed, max 6 refreshes/session,
  // and paused completely whenever video player or fullscreen game is active.
  useEffect(() => {
    if (!isSlotVisible || adUnavailable || isBannerClosed || paused) return;

    const ACTIVE_REFRESH_MS = 80_000;
    const MAX_SESSION_REFRESHES = 6;

    const checkAndRefresh = () => {
      if (refreshCountRef.current >= MAX_SESSION_REFRESHES) return;
      if (document.visibilityState !== 'visible') return;
      if (!isInViewport) return;
      if (
        document.documentElement.dataset.afpPlayerActive === 'true' ||
        document.documentElement.dataset.afpGameFullscreen === 'true'
      ) {
        return;
      }
      if (Date.now() - lastLoadAtRef.current >= ACTIVE_REFRESH_MS) {
        refreshCountRef.current += 1;
        lastLoadAtRef.current = Date.now();
        setRefreshNonce((n) => n + 1);
      }
    };

    const intervalId = window.setInterval(checkAndRefresh, 10_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkAndRefresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isSlotVisible, adUnavailable, isBannerClosed, paused, isInViewport]);

  // Execute 728x90 Leaderboard inside iframe via contentWindow.document.write (preserves real site origin)
  useEffect(() => {
    if (!isSlotVisible || adUnavailable || !isLeaderboardBannerSlot) return;

    const iframe = iframeRef.current;
    const doc = iframe?.contentWindow?.document;
    if (!doc) return;

    lastLoadAtRef.current = Date.now();
    doc.open();
    doc.write(adHtmlString);
    doc.close();
  }, [isSlotVisible, adUnavailable, isLeaderboardBannerSlot, adHtmlString, refreshNonce]);

  // Execute Footer NativeBanner (with document.write iframe fallback if custom HTML uses document.write)
  useEffect(() => {
    if (!isSlotVisible || adUnavailable || slot !== 'footer') return;

    if (customNativeUsesDocWrite) {
      const iframe = nativeIframeRef.current;
      const doc = iframe?.contentWindow?.document;
      if (!doc) return;

      doc.open();
      doc.write(customNativeHtmlString);
      doc.close();
      return;
    }

    const host = nativeContainerRef.current;
    if (!host) return;

    host.replaceChildren();

    const customNative = adConfig?.customNativeHtml?.trim();
    if (customNative) {
      try {
        const range = document.createRange();
        range.selectNode(host);
        const fragment = range.createContextualFragment(customNative);
        host.appendChild(fragment);
      } catch {
        setAdUnavailable(true);
      }
    } else {
      const containerDiv = document.createElement('div');
      containerDiv.id = safeNativeContainerId;

      const adScript = document.createElement('script');
      adScript.async = true;
      adScript.setAttribute('data-cfasync', 'false');
      adScript.src = safeNativeScriptSrc;
      adScript.onerror = () => {
        setAdUnavailable(true);
      };

      host.appendChild(adScript);
      host.appendChild(containerDiv);
    }

    return () => {
      if (nativeContainerRef.current) {
        nativeContainerRef.current.replaceChildren();
      }
    };
  }, [
    isSlotVisible,
    adUnavailable,
    slot,
    adConfig?.customNativeHtml,
    customNativeUsesDocWrite,
    customNativeHtmlString,
    safeNativeScriptSrc,
    safeNativeContainerId,
    refreshNonce,
  ]);

  // Auto-hide empty/adblocked boxes: stay collapsed until real ad DOM populates, collapse permanently after 4.2s if empty
  useEffect(() => {
    if (!isSlotVisible || adUnavailable || hasPopulatedAd) return;

    const inspectPopulated = (): boolean => {
      if (isLeaderboardBannerSlot) {
        try {
          const doc = iframeRef.current?.contentWindow?.document;
          const body = doc?.body;
          if (body) {
            const hasEl = Boolean(body.querySelector('iframe, img, a, ins, embed, object'));
            if (hasEl || body.scrollHeight > 20) {
              return true;
            }
          }
        } catch {
          // ignore cross-origin inspection error
        }
        return false;
      }

      if (customNativeUsesDocWrite) {
        try {
          const doc = nativeIframeRef.current?.contentWindow?.document;
          const body = doc?.body;
          if (body && (body.querySelector('iframe, img, a, ins') || body.scrollHeight > 20)) {
            return true;
          }
        } catch {}
        return false;
      }

      const host = nativeContainerRef.current;
      if (host) {
        const hasVisibleChild = Boolean(host.querySelector('iframe, img, a, ins'));
        if (hasVisibleChild || host.scrollHeight > 20) {
          return true;
        }
      }
      return false;
    };

    const intervalId = window.setInterval(() => {
      if (inspectPopulated()) {
        setHasPopulatedAd(true);
        window.clearInterval(intervalId);
      }
    }, 350);

    const expireId = window.setTimeout(() => {
      window.clearInterval(intervalId);
      if (inspectPopulated()) {
        setHasPopulatedAd(true);
      } else {
        setAdUnavailable(true);
      }
    }, 4200);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(expireId);
    };
  }, [isSlotVisible, adUnavailable, hasPopulatedAd, isLeaderboardBannerSlot, customNativeUsesDocWrite]);

  if (isBannerClosed || !isSlotVisible || adUnavailable) return null;

  const wrapperClass = !hasPopulatedAd
    ? 'h-0 overflow-hidden m-0 p-0 border-0 opacity-0 pointer-events-none'
    : compact
    ? 'w-full my-1.5'
    : slot === 'modal'
    ? 'w-full my-3'
    : 'max-w-[1600px] mx-auto my-3 sm:my-5 px-2.5 sm:px-6 lg:px-8 w-full';

  return (
    <section ref={sectionRef} className={wrapperClass} aria-label={`Sponsored ${slot} slot`}>
      {slot === 'footer' && <style>{nativeGridCustomCss}</style>}

      {/* Multi-layered Glowing Gradient Border */}
      <div className="p-[1.5px] rounded-2xl bg-gradient-to-r from-[#e50914] via-[#a855f7] to-[#f59e0b] shadow-[0_0_35px_rgba(229,9,20,0.22)]">
        {/* Inner Dark Velvet Glass Container */}
        <div className={`bg-[#0b0c14]/95 backdrop-blur-xl rounded-[15px] relative overflow-hidden ${compact ? 'p-1.5 sm:p-2' : 'p-2 sm:p-4'}`}>
          {/* Subtle Animated Radial Neon Glow Orbs in Corners */}
          <div className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-radial from-[#e50914]/25 via-[#a855f7]/10 to-transparent blur-2xl animate-pulse" />
          <div className="pointer-events-none absolute -bottom-16 -right-16 w-52 h-52 rounded-full bg-radial from-[#f59e0b]/25 via-[#a855f7]/15 to-transparent blur-2xl animate-pulse" />
          <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60%] h-24 rounded-full bg-[#a855f7]/[0.06] blur-3xl" />

          {/* VIP Neon Spotlight Header Bar */}
          <div className="relative z-10 flex flex-nowrap items-center justify-between gap-2 pb-2 sm:pb-3 mb-2 sm:mb-3 border-b border-white/[0.08]">
            <span
              className={`inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 sm:px-3 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-[#e50914] via-[#d946ef] to-[#f59e0b] text-white font-black uppercase tracking-wider shadow-[0_0_16px_rgba(229,9,20,0.45)] ${
                isPhoneDevice ? 'text-[9px] sm:text-[10px]' : 'text-[9.5px] sm:text-[10px]'
              }`}
            >
              <span className="min-w-0 truncate">🔥 VIP PARTNER SPOTLIGHT • SPECIAL OFFER</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`hidden min-[400px]:inline-flex font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/[0.06] text-amber-300 border border-amber-400/25 ${
                  isPhoneDevice ? 'text-[9px]' : 'text-[9px]'
                }`}
              >
                SPONSORED SHOWCASE
              </span>
              <button
                type="button"
                onClick={() => setIsBannerClosed(true)}
                className="p-1 rounded-lg bg-white/[0.06] hover:bg-[#e50914] text-zinc-400 hover:text-white border border-white/10 transition-colors cursor-pointer"
                aria-label="Close Sponsored Banner"
                title="Close Banner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Ad Content Body */}
          {isLeaderboardBannerSlot ? (
            <div className="relative z-10 w-full flex items-center justify-center gap-4 py-0.5 sm:py-1 overflow-hidden">
              {/* Left VIP Flanking Card (Wide Screens on Home & Mid-Catalog Slots) */}
              {(slot === 'home' || slot === 'mid_1' || slot === 'mid_2') && (
                <div className="hidden xl:flex flex-col justify-center gap-1 flex-1 min-w-[200px] max-w-[280px] h-[96px] px-4 rounded-xl bg-gradient-to-br from-[#e50914]/15 via-[#14111d]/90 to-[#0e0f17] border border-red-500/30 shadow-[0_0_20px_rgba(229,9,20,0.14)]">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>⚡ High-Speed 1080p VIP Partner</span>
                  </div>
                  <p className="text-[11px] font-semibold text-zinc-300 leading-snug">
                    Supporting free 1080p Hindi Dubbed &amp; Fan Dubbed releases on AsiaFlix Prime.
                  </p>
                </div>
              )}

              {/* Centered Mobile-Optimized Strip (320px / min-h 50px) & Desktop 728x90 Leaderboard Banner */}
              <div
                className={`${
                  isPhoneDevice
                    ? 'w-full max-w-[320px] mx-auto min-h-[50px] h-[50px]'
                    : 'w-full max-w-[320px] sm:max-w-none mx-auto xl:w-auto min-h-[50px] h-[50px] sm:h-[82px] md:h-[96px]'
                } min-w-0 overflow-hidden rounded-xl bg-black/40 border border-white/[0.07] shadow-inner flex items-center justify-center px-0 sm:px-2`}
              >
                <iframe
                  key={`${slot}-${safeBannerKey}-${safeAdDomain}-${adConfig.customBannerHtml ? 'custom' : 'default'}-${refreshNonce}`}
                  ref={iframeRef}
                  title={`ad-${slot}`}
                  scrolling="no"
                  frameBorder={0}
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  width={728}
                  height={90}
                  className={`mx-auto w-[728px] h-[90px] shrink-0 relative z-10 border-0 bg-transparent block transform origin-center ${
                    isPhoneDevice
                      ? 'scale-[0.44]'
                      : `scale-[0.44] sm:scale-[0.82] md:scale-100 ${slot === 'modal' ? 'lg:scale-100' : 'lg:scale-105'}`
                  }`}
                />
              </div>

              {/* Right Pulsing Explore Offer Flanking Card (Wide Screens on Home & Mid-Catalog Slots) */}
              {(slot === 'home' || slot === 'mid_1' || slot === 'mid_2') && (
                <div className="hidden xl:flex flex-col items-center justify-center gap-1.5 flex-1 min-w-[200px] max-w-[280px] h-[96px] px-4 rounded-xl bg-gradient-to-br from-[#a855f7]/15 via-[#14111d]/90 to-[#f59e0b]/15 border border-amber-400/30 shadow-[0_0_20px_rgba(168,85,247,0.16)] text-center">
                  <span className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#e50914] via-[#ec4899] to-[#f59e0b] text-white text-xs font-black tracking-wide shadow-[0_0_18px_rgba(245,158,11,0.4)] animate-pulse">
                    Explore Offer ↗
                  </span>
                  <span className="text-[11px] font-bold text-zinc-300">
                    Verified Partner Deals • Zero Token
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className={`relative z-10 w-full flex items-center justify-center overflow-visible ${isPhoneDevice ? 'max-w-[300px] mx-auto' : 'max-w-[300px] sm:max-w-none mx-auto'}`}>
              {customNativeUsesDocWrite ? (
                <iframe
                  key={`footer-native-iframe-${safeNativeContainerId}-${refreshNonce}`}
                  ref={nativeIframeRef}
                  title={`ad-${slot}`}
                  scrolling="no"
                  frameBorder={0}
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  className="w-full min-h-[120px] border-0 bg-transparent overflow-visible relative z-10 block"
                />
              ) : (
                <div
                  ref={nativeContainerRef}
                  className="w-full flex items-center justify-center overflow-visible"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
