import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { AdConfig, DEFAULT_AD_CONFIG } from '../services/supabaseService';

interface FloatingPopupAdProps {
  adConfig: AdConfig;
  isDramaModalOpen?: boolean;
  isPlayerOpen?: boolean;
  isAdminOpen?: boolean;
  isPhoneDevice?: boolean;
}

export const FloatingPopupAd: React.FC<FloatingPopupAdProps> = ({
  adConfig,
  isDramaModalOpen = false,
  isPlayerOpen = false,
  isAdminOpen = false,
  isPhoneDevice = false,
}) => {
  const [isProbingAd, setIsProbingAd] = useState(false);
  const [isAdVerifiedLoaded, setIsAdVerifiedLoaded] = useState(false);
  const [dismissedForThisVisit, setDismissedForThisVisit] = useState(false);
  const [renderCycle, setRenderCycle] = useState(0);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hasShownThisVisitRef = useRef(false);

  const [isNarrowPhone, setIsNarrowPhone] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsNarrowPhone(e.matches);
    setIsNarrowPhone(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const isPhoneBlocked = Boolean(isPhoneDevice || isNarrowPhone);
  const isEnabled = Boolean(!isPhoneBlocked && adConfig?.enabled && adConfig?.showPopupAd !== false);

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

  const isBlocked = Boolean(isPhoneBlocked || isPlayerOpen || isDramaModalOpen || isAdminOpen);

  // Hide immediately if disabled, dismissed, or while Phone / Drama Page / Player / Admin Studio is active
  useEffect(() => {
    if (!isEnabled || dismissedForThisVisit || isBlocked) {
      setIsProbingAd(false);
      setIsAdVerifiedLoaded(false);
    }
  }, [isEnabled, dismissedForThisVisit, isBlocked]);

  // Trigger ONCE per page load after initial 8-second delay (probe invisibly first!)
  useEffect(() => {
    if (!isEnabled || dismissedForThisVisit || hasShownThisVisitRef.current || isBlocked) return;

    const initialTimer = window.setTimeout(() => {
      if (hasShownThisVisitRef.current || dismissedForThisVisit || isBlocked) {
        return;
      }
      hasShownThisVisitRef.current = true;
      setIsAdVerifiedLoaded(false);
      setRenderCycle((c) => c + 1);
      setIsProbingAd(true);
    }, 8000);

    return () => {
      window.clearTimeout(initialTimer);
    };
  }, [isEnabled, dismissedForThisVisit, isBlocked]);

  // Inject Adsterra HTML via contentWindow.document.write & verify non-empty creative before displaying modal
  useEffect(() => {
    if ((!isProbingAd && !isAdVerifiedLoaded) || !isEnabled || dismissedForThisVisit || isBlocked) return;

    const iframe = iframeRef.current;
    const doc = iframe?.contentWindow?.document;
    if (!doc) return;

    try {
      doc.open();
      doc.write(adHtmlString);
      doc.close();
    } catch {
      setIsProbingAd(false);
      setIsAdVerifiedLoaded(false);
      setDismissedForThisVisit(true);
      return;
    }

    const inspectRenderedCreative = (): boolean => {
      try {
        const body = iframeRef.current?.contentWindow?.document?.body;
        if (!body) return false;

        const imgs = Array.from(body.querySelectorAll('img'));
        if (imgs.some((img) => img.complete && (img.naturalHeight > 10 || img.naturalWidth > 10))) {
          return true;
        }

        const mediaOrFrame = Array.from(body.querySelectorAll('iframe, video, canvas, ins, a, object, embed'));
        for (const el of mediaOrFrame) {
          const rect = el.getBoundingClientRect();
          if (rect.height > 15 && rect.width > 15) {
            return true;
          }
        }

        const blockChildren = Array.from(body.children).filter(
          (child) => child.tagName !== 'SCRIPT' && child.tagName !== 'STYLE'
        );
        for (const child of blockChildren) {
          const rect = child.getBoundingClientRect();
          if (rect.height > 15 && rect.width > 15 && ((child as HTMLElement).innerText?.trim().length > 0 || child.querySelector('img,iframe,video,canvas,svg'))) {
            return true;
          }
        }
      } catch {
        return false;
      }
      return false;
    };

    const startedAt = Date.now();
    const checkTimer = window.setInterval(() => {
      if (inspectRenderedCreative()) {
        window.clearInterval(checkTimer);
        setIsAdVerifiedLoaded(true);
        setIsProbingAd(false);
        return;
      }
      if (Date.now() - startedAt >= 2400) {
        window.clearInterval(checkTimer);
        setIsProbingAd(false);
        setIsAdVerifiedLoaded(false);
        setDismissedForThisVisit(true);
      }
    }, 250);

    return () => {
      window.clearInterval(checkTimer);
    };
  }, [isProbingAd, isEnabled, dismissedForThisVisit, isBlocked, renderCycle, adHtmlString]);

  const handleClose = () => {
    setIsProbingAd(false);
    setIsAdVerifiedLoaded(false);
    setDismissedForThisVisit(true);
  };

  if (!isEnabled || dismissedForThisVisit || isBlocked || (!isProbingAd && !isAdVerifiedLoaded)) {
    return null;
  }

  return (
    <div
      onClick={isAdVerifiedLoaded ? handleClose : undefined}
      className={
        isAdVerifiedLoaded
          ? 'fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in'
          : 'fixed -left-[9999px] -top-[9999px] w-[760px] h-[140px] opacity-0 pointer-events-none overflow-hidden'
      }
      role={isAdVerifiedLoaded ? 'dialog' : undefined}
      aria-modal={isAdVerifiedLoaded ? 'true' : undefined}
      aria-hidden={!isAdVerifiedLoaded}
      aria-label={isAdVerifiedLoaded ? 'Sponsored VIP Spotlight Offer' : undefined}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[820px] p-[1.5px] rounded-2xl bg-gradient-to-r from-[#e50914] via-[#a855f7] to-[#f59e0b] shadow-[0_0_55px_rgba(229,9,20,0.45)] animate-slide-up"
      >
        <div className="bg-[#0b0c14]/95 backdrop-blur-xl rounded-[15px] p-4 sm:p-5 relative overflow-hidden">
          {isAdVerifiedLoaded && (
            <>
              {/* Neon Corner Orbs */}
              <div className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-[#e50914]/25 blur-3xl animate-pulse" />
              <div className="pointer-events-none absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-[#a855f7]/25 blur-3xl animate-pulse" />

              {/* Header Row */}
              <div className="relative z-10 flex items-center justify-between gap-3 pb-3 mb-3.5 border-b border-white/10">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-[#e50914] via-[#d946ef] to-[#f59e0b] text-white font-black uppercase tracking-wider shadow-[0_0_18px_rgba(229,9,20,0.6)] animate-pulse ${
                      isPhoneDevice ? 'text-xs' : 'text-[11px]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>⚡ SPONSORED VIP FLASH DEAL</span>
                  </span>
                  <span className="text-[11px] font-bold text-zinc-400">
                    100% Free AsiaFlix Prime Support
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-[#e50914] text-white text-xs font-black border border-white/15 flex items-center gap-1 transition-all cursor-pointer shrink-0"
                  aria-label="Close Sponsored Ad"
                >
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </button>
              </div>
            </>
          )}

          {/* Sleek Cinema Ad Stage (same single iframe kept mounted across probe -> verified!) */}
          <div className="relative z-10 w-full flex flex-col items-center justify-center rounded-xl bg-black/50 border border-white/10 h-[54px] sm:h-auto p-1 sm:p-4 overflow-hidden">
            <iframe
              key={`popup-center-${renderCycle}-${safeBannerKey}`}
              ref={iframeRef}
              title="ad-popup-center"
              scrolling="no"
              frameBorder={0}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              width={728}
              height={90}
              className="mx-auto w-[728px] h-[90px] shrink-0 overflow-hidden relative z-10 border-0 bg-transparent block transform origin-center scale-[0.42] min-[400px]:scale-[0.50] sm:scale-[0.80] md:scale-100"
            />
          </div>

          {isAdVerifiedLoaded && (
            <div className="relative z-10 mt-3 flex items-center justify-between text-[11px] text-zinc-400">
              <span>Sponsored VIP Partner Offer</span>
              <button
                type="button"
                onClick={handleClose}
                className="text-amber-300 hover:text-amber-200 font-bold underline cursor-pointer"
              >
                Continue to AsiaFlix Prime →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
