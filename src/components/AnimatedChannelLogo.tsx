import React, { useEffect, useRef, useState } from 'react';

export const OFFICIAL_WATERMARK_LOGO_URL = '/logo-watermark.png';
export const FALLBACK_RAW_LOGO_URL =
  'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';

export const CLEAN_LOGO_STORAGE_KEY = 'asiaflix_clean_logo_v7';

const transparentLogoCache = new Map<string, string>();
const transparentLogoInflight = new Map<string, Promise<string>>();
let hasSyncedDynamicIcons = false;

function syncHeadIconsAndManifest(pngDataUrl: string) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !pngDataUrl.startsWith('data:image/png')) {
    return;
  }
  if (hasSyncedDynamicIcons && (window as unknown as { __ASIAFLIX_SYNCED_ICON_URL__?: string }).__ASIAFLIX_SYNCED_ICON_URL__ === pngDataUrl) {
    return;
  }
  hasSyncedDynamicIcons = true;
  (window as unknown as { __ASIAFLIX_SYNCED_ICON_URL__?: string }).__ASIAFLIX_SYNCED_ICON_URL__ = pngDataUrl;

  try {
    document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach((el) => {
      (el as HTMLLinkElement).href = pngDataUrl;
    });
    const appleIcon = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
    if (appleIcon) {
      appleIcon.href = pngDataUrl;
    }
  } catch {
    // Ignore head update errors in restricted environments
  }
}

export async function getTransparentOfficialLogoDataUrl(rawUrl?: string): Promise<string> {
  const candidate = (rawUrl || '').trim() || OFFICIAL_WATERMARK_LOGO_URL;
  const isDefaultLogo = candidate === OFFICIAL_WATERMARK_LOGO_URL || !rawUrl;

  const cached = transparentLogoCache.get(candidate);
  if (cached) {
    if (isDefaultLogo) syncHeadIconsAndManifest(cached);
    return cached;
  }

  if (isDefaultLogo && typeof window !== 'undefined') {
    try {
      const lsCached = localStorage.getItem(CLEAN_LOGO_STORAGE_KEY);
      if (lsCached && lsCached.startsWith('data:image/png')) {
        transparentLogoCache.set(candidate, lsCached);
        (window as unknown as { __ASIAFLIX_TRANSPARENT_LOGO__?: string }).__ASIAFLIX_TRANSPARENT_LOGO__ = lsCached;
        syncHeadIconsAndManifest(lsCached);
        return lsCached;
      }
    } catch {
      // ignore localStorage read issues
    }
  }

  const inflight = transparentLogoInflight.get(candidate);
  if (inflight) return inflight;

  const task = new Promise<string>((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(candidate);
      return;
    }

    const attemptLoad = (src: string, allowProxy: boolean, allowFallbackUrl: boolean) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 256;
          const h = img.naturalHeight || img.height || 256;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            resolve(candidate);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const data = imageData.data;
          const totalPx = w * h;
          const visited = new Uint8Array(totalPx);
          const queue = new Int32Array(totalPx);
          let qHead = 0;
          let qTail = 0;

          const isEdgeDarkBoxPixel = (idx4: number): boolean => {
            const a = data[idx4 + 3];
            if (a === 0) return false;
            const r = data[idx4];
            const g = data[idx4 + 1];
            const b = data[idx4 + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            return maxC <= 98 && maxC - minC <= 34;
          };

          const enqueueIfDark = (x: number, y: number) => {
            if (x < 0 || y < 0 || x >= w || y >= h) return;
            const pIdx = y * w + x;
            if (visited[pIdx]) return;
            if (isEdgeDarkBoxPixel(pIdx * 4)) {
              visited[pIdx] = 1;
              queue[qTail++] = pIdx;
            }
          };

          for (let x = 0; x < w; x++) {
            enqueueIfDark(x, 0);
            enqueueIfDark(x, h - 1);
          }
          for (let y = 1; y < h - 1; y++) {
            enqueueIfDark(0, y);
            enqueueIfDark(w - 1, y);
          }

          while (qHead < qTail) {
            const pIdx = queue[qHead++];
            data[pIdx * 4 + 3] = 0;
            const px = pIdx % w;
            const py = (pIdx - px) / w;
            enqueueIfDark(px - 1, py);
            enqueueIfDark(px + 1, py);
            enqueueIfDark(px, py - 1);
            enqueueIfDark(px, py + 1);
          }

          for (let i = 0; i < data.length; i += 4) {
            const a = data[i + 3];
            if (a === 0) continue;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC - minC;
            if (maxC < 95 && sat < 35) {
              data[i + 3] = 0;
            }
          }
          ctx.putImageData(imageData, 0, 0);
          const pngUrl = canvas.toDataURL('image/png');
          transparentLogoCache.set(candidate, pngUrl);
          if (isDefaultLogo) {
            (window as unknown as { __ASIAFLIX_TRANSPARENT_LOGO__?: string }).__ASIAFLIX_TRANSPARENT_LOGO__ = pngUrl;
            try {
              localStorage.setItem(CLEAN_LOGO_STORAGE_KEY, pngUrl);
            } catch {
              // ignore storage quota
            }
            syncHeadIconsAndManifest(pngUrl);
          }
          resolve(pngUrl);
        } catch {
          if (allowProxy) {
            attemptLoad(`/api/image-proxy?url=${encodeURIComponent(candidate)}`, false, allowFallbackUrl);
          } else if (allowFallbackUrl && candidate !== FALLBACK_RAW_LOGO_URL) {
            attemptLoad(FALLBACK_RAW_LOGO_URL, true, false);
          } else {
            resolve(candidate);
          }
        }
      };
      img.onerror = () => {
        if (allowProxy) {
          attemptLoad(`/api/image-proxy?url=${encodeURIComponent(candidate)}`, false, allowFallbackUrl);
        } else if (allowFallbackUrl && candidate !== FALLBACK_RAW_LOGO_URL) {
          attemptLoad(FALLBACK_RAW_LOGO_URL, true, false);
        } else {
          resolve(candidate);
        }
      };
      img.src = src;
    };

    attemptLoad(candidate, true, true);
  }).finally(() => {
    transparentLogoInflight.delete(candidate);
  });

  transparentLogoInflight.set(candidate, task);
  return task;
}

export const getTransparentLogoDataUrl = getTransparentOfficialLogoDataUrl;
export const getTransparentLogoUrl = getTransparentOfficialLogoDataUrl;

export function useTransparentLogo(rawUrl?: string): string {
  const target = (rawUrl || '').trim() || OFFICIAL_WATERMARK_LOGO_URL;
  const getInitial = () => {
    const cached = transparentLogoCache.get(target);
    if (cached) return cached;
    if (
      (target === OFFICIAL_WATERMARK_LOGO_URL || !rawUrl) &&
      typeof window !== 'undefined'
    ) {
      const globalCached = (window as unknown as { __ASIAFLIX_TRANSPARENT_LOGO__?: string }).__ASIAFLIX_TRANSPARENT_LOGO__;
      if (globalCached) return globalCached;
      try {
        const lsCached = localStorage.getItem(CLEAN_LOGO_STORAGE_KEY);
        if (lsCached && lsCached.startsWith('data:image/png')) return lsCached;
      } catch {}
    }
    return target;
  };
  const [resolved, setResolved] = useState<string>(getInitial);

  useEffect(() => {
    let cancelled = false;
    const cached = transparentLogoCache.get(target);
    if (cached) {
      setResolved(cached);
      return;
    }
    setResolved(getInitial());
    void getTransparentLogoDataUrl(target).then((png) => {
      if (!cancelled) setResolved(png);
    });
    return () => {
      cancelled = true;
    };
  }, [target]);

  return resolved;
}

interface AnimatedChannelLogoProps {
  src?: string;
  alt?: string;
}

export const AnimatedChannelLogo: React.FC<AnimatedChannelLogoProps> = ({
  src,
  alt = 'AsiaFlix Prime',
}) => {
  const transparentLogo = useTransparentLogo(src || OFFICIAL_WATERMARK_LOGO_URL);
  const isCleanPng = transparentLogo.startsWith('data:image/png');

  return (
    <div
      className="pointer-events-none select-none absolute top-2 right-2 z-20 bg-black/85 backdrop-blur-md px-2.5 py-1 rounded-lg shadow-[0_4px_14px_rgba(0,0,0,0.8)] border border-white/10"
      aria-hidden="true"
    >
      <div className="relative z-30 flex items-center gap-1.5">
        <div
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden flex items-center justify-center shrink-0"
          style={{ clipPath: 'circle(46% at 50% 38%)' }}
        >
          <img
            src={transparentLogo}
            alt={alt}
            referrerPolicy="no-referrer"
            style={{ background: 'transparent', mixBlendMode: isCleanPng ? 'normal' : 'screen' }}
            className="w-full h-full object-contain opacity-95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] select-none"
          />
        </div>
        <span className="text-[9px] sm:text-[10px] font-black tracking-wider text-white/95 uppercase whitespace-nowrap">
          AsiaFlix <span className="text-[#ff1e56]">Prime</span>
        </span>
      </div>
    </div>
  );
};

export interface IntroAudioHandle {
  stop: () => void;
}

/**
 * Synthesizes a 9-second Dolby-style cinema sub-bass thump & warm evolving crystal harmonic chord
 * using WebAudio API. Synced tightly to the 9-second AsiaFlix Prime intro sequence.
 */
export function startAsiaFlixIntroAudio(): IntroAudioHandle {
  if (typeof window === 'undefined') {
    return { stop: () => {} };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { stop: () => {} };
  }

  let stopped = false;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  const activeTimers: number[] = [];

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -15;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.3;

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.86, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    const t0 = ctx.currentTime;

    // 0.06s: Dolby-style sub-bass thump (56 Hz -> 34 Hz)
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(175, t0);
    subFilter.connect(masterGain);

    const triggerSubThump = (startOffset: number, peakGain: number, decaySec: number) => {
      if (!ctx) return;
      const start = t0 + startOffset;

      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(56, start);
      oscSub.frequency.exponentialRampToValueAtTime(34, start + Math.min(0.48, decaySec));

      const oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(84, start);
      oscWarm.frequency.exponentialRampToValueAtTime(42, start + 0.3);

      const gMain = ctx.createGain();
      gMain.gain.setValueAtTime(0.0001, start);
      gMain.gain.linearRampToValueAtTime(peakGain, start + 0.02);
      gMain.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

      const gWarm = ctx.createGain();
      gWarm.gain.setValueAtTime(0.0001, start);
      gWarm.gain.linearRampToValueAtTime(peakGain * 0.25, start + 0.018);
      gWarm.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);

      oscSub.connect(gMain);
      oscWarm.connect(gWarm);
      gMain.connect(subFilter);
      gWarm.connect(subFilter);

      oscSub.start(start);
      oscWarm.start(start);
      oscSub.stop(start + decaySec + 0.05);
      oscWarm.stop(start + 0.34);
    };

    triggerSubThump(0.04, 0.85, 0.7);

    // 0.12s - 1.95s: Compact 2-Second Crystal Swell
    const chordStart = t0 + 0.12;
    const chordEnd = t0 + 1.95;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, chordStart);
    padBus.gain.linearRampToValueAtTime(0.22, chordStart + 0.35);
    padBus.gain.linearRampToValueAtTime(0.24, t0 + 1.1);
    padBus.gain.exponentialRampToValueAtTime(0.0001, chordEnd);

    const padLowPass = ctx.createBiquadFilter();
    padLowPass.type = 'lowpass';
    padLowPass.Q.value = 1.05;
    padLowPass.frequency.setValueAtTime(620, chordStart);
    padLowPass.frequency.exponentialRampToValueAtTime(1550, t0 + 1.05);
    padLowPass.frequency.linearRampToValueAtTime(920, chordEnd);

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.2;
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.18;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.28;
    const verbDamp = ctx.createBiquadFilter();
    verbDamp.type = 'lowpass';
    verbDamp.frequency.value = 1500;

    padBus.connect(padLowPass);
    padLowPass.connect(masterGain);
    padLowPass.connect(delayL);
    padLowPass.connect(delayR);
    delayL.connect(verbDamp);
    delayR.connect(verbDamp);
    verbDamp.connect(wetGain);
    wetGain.connect(masterGain);

    // C4–E4–G4–B4–D5 warm cinema chord
    const maj9Freqs = [261.63, 329.63, 392.0, 493.88, 587.33];
    maj9Freqs.forEach((freq, idx) => {
      if (!ctx) return;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.24 : idx === 4 ? 0.08 : 0.14;

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (idx - 2) * 0.2;
        voiceGain.connect(pan);
        pan.connect(padBus);
      } else {
        voiceGain.connect(padBus);
      }

      const strSine = ctx.createOscillator();
      strSine.type = 'sine';
      strSine.frequency.setValueAtTime(freq, chordStart);

      const strTri = ctx.createOscillator();
      strTri.type = 'triangle';
      strTri.frequency.setValueAtTime(freq, chordStart);
      strTri.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, chordStart);

      const triMix = ctx.createGain();
      triMix.gain.value = 0.26;

      strSine.connect(voiceGain);
      strTri.connect(triMix);
      triMix.connect(voiceGain);

      strSine.start(chordStart);
      strTri.start(chordStart);
      strSine.stop(chordEnd + 0.05);
      strTri.stop(chordEnd + 0.05);
    });

    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!ctx) return;
      const start = t0 + 0.35 + i * 0.1;
      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, start);
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.0001, start);
      bellGain.gain.linearRampToValueAtTime(0.05 - i * 0.011, start + 0.04);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      bell.connect(bellGain);
      bellGain.connect(padLowPass);
      bell.start(start);
      bell.stop(start + 0.95);
    });

    const autoCloseId = window.setTimeout(() => {
      if (!stopped && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 2350);
    activeTimers.push(autoCloseId);
  } catch {
    // WebAudio blocked or unsupported — fail silently
  }

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      activeTimers.forEach((id) => window.clearTimeout(id));
      if (ctx && masterGain && ctx.state !== 'closed') {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
          window.setTimeout(() => {
            ctx?.close().catch(() => {});
          }, 130);
        } catch {
          ctx.close().catch(() => {});
        }
      }
    },
  };
}

interface AsiaFlixCinematicIntroProps {
  logoSrc?: string;
  previewStreamUrl?: string;
  posterUrl?: string;
  seriesThumbnails?: string[];
  title?: string;
  episodeTitle?: string;
  durationLabel?: string;
  onComplete: () => void;
  onSkip: () => void;
}

const INTRO_PARTICLES = [
  { x: '18%', y: '34%', size: 3, delay: '0s', dur: '2.2s', color: 'rgba(255,30,86,0.75)' },
  { x: '29%', y: '64%', size: 2.5, delay: '0.25s', dur: '2.4s', color: 'rgba(255,190,110,0.7)' },
  { x: '72%', y: '30%', size: 3, delay: '0.15s', dur: '2.1s', color: 'rgba(255,30,86,0.68)' },
  { x: '81%', y: '62%', size: 2, delay: '0.35s', dur: '2.5s', color: 'rgba(255,255,255,0.6)' },
];

export const AsiaFlixCinematicIntro: React.FC<AsiaFlixCinematicIntroProps> = ({
  logoSrc,
  title = 'AsiaFlix Prime',
  episodeTitle = 'HD Stream',
  durationLabel = '55 min',
  onComplete,
  onSkip,
}) => {
  const transparentLogo = useTransparentLogo(logoSrc || OFFICIAL_WATERMARK_LOGO_URL);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [elapsedMs, setElapsedMs] = useState<number>(0);

  useEffect(() => {
    const TOTAL_INTRO_MS = 2000;
    const startMs = performance.now();
    let rafId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const hardTimeoutId = window.setTimeout(finish, TOTAL_INTRO_MS + 40);

    const tick = (now: number) => {
      const elapsed = Math.min(TOTAL_INTRO_MS, now - startMs);
      setElapsedMs(elapsed);
      if (elapsed < TOTAL_INTRO_MS) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(hardTimeoutId);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const progressPct = Math.min(100, Math.max(0, (elapsedMs / 2000) * 100));
  const isFadingOut = elapsedMs >= 1720;
  const isCleanPng = transparentLogo.startsWith('data:image/png');

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute inset-0 z-40 bg-[#05050a]/95 backdrop-blur-md flex items-center justify-center px-4 select-none transition-opacity duration-300 ${
        isFadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Sleek Compact Horizontal 2-Second Cinema Bumper */}
      <div className="relative w-full max-w-lg rounded-2xl bg-gradient-to-r from-[#0e101c] via-[#13111c] to-[#0b0d17] border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.85)] px-3.5 py-3 sm:px-4 sm:py-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Compact 36px circular emblem + horizontal cinema info */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-full overflow-hidden bg-black/80 border border-[#ff1e56]/50 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(229,9,20,0.45)]"
              style={{ clipPath: 'circle(46% at 50% 38%)' }}
            >
              <img
                src={transparentLogo}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                style={{
                  background: 'transparent',
                  mixBlendMode: isCleanPng ? 'normal' : 'screen',
                }}
                className="w-full h-full object-contain select-none"
              />
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[9.5px] font-black uppercase tracking-[0.2em] text-[#ff1e56] truncate">
                  ASIAFLIX PRIME • STUDIO STREAM
                </span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-xs sm:text-sm font-black text-white truncate">
                  {title} • {episodeTitle}
                </p>
                {durationLabel && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[9.5px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                    ⏱ {durationLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Instant Skip button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSkip();
            }}
            className="px-3 py-1 rounded-full bg-white/10 hover:bg-[#e50914] border border-white/20 text-[11px] font-black text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            Skip
          </button>
        </div>

        {/* Crisp 2-second bottom progress line */}
        <div className="mt-2.5 w-full h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            style={{ width: `${progressPct.toFixed(1)}%` }}
            className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] transition-[width] duration-75 ease-linear"
          />
        </div>
      </div>
    </div>
  );
};

interface AppLaunchSplashProps {
  logoUrl?: string;
  onComplete: () => void;
}

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  logoUrl,
  onComplete,
}) => {
  const transparentLogo = useTransparentLogo(logoUrl);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishSplash = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const TOTAL_SPLASH_MS = 2500;
    const EXIT_START_MS = 2050;
    const startMs = performance.now();
    let rafId = 0;

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, EXIT_START_MS);
    const doneTimer = window.setTimeout(() => {
      finishSplash();
    }, TOTAL_SPLASH_MS);

    const tick = (now: number) => {
      const elapsed = Math.min(TOTAL_SPLASH_MS, now - startMs);
      setElapsedMs(elapsed);
      if (elapsed < TOTAL_SPLASH_MS && !completedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const splashProgressPct = Math.min(100, Math.max(0, (elapsedMs / 2500) * 100));
  const ringPhase = elapsedMs < 900 ? 1 : elapsedMs < 1800 ? 2 : 3;
  const isCleanPng = transparentLogo.startsWith('data:image/png');

  return (
    <div
      onClick={finishSplash}
      role="presentation"
      className={`fixed inset-0 z-[100001] bg-[#040409] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-[450ms] ease-out ${
        phase === 'exit'
          ? 'opacity-0 scale-[1.1] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      <style>{`
        @keyframes afpAppSplashRingSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes afpAppSplashRingCounter {
          0% { transform: rotate(360deg) scale(0.96); }
          50% { transform: rotate(180deg) scale(1.03); }
          100% { transform: rotate(0deg) scale(0.96); }
        }
        @keyframes afpAppSplashRingPulse {
          0%, 100% { transform: scale(0.94); opacity: 0.45; }
          50% { transform: scale(1.08); opacity: 0.9; }
        }
        @keyframes afpAppSplashLogoPop {
          0% { opacity: 0; transform: perspective(900px) scale(0.72) rotateY(-12deg); }
          60% { opacity: 1; transform: perspective(900px) scale(1.04) rotateY(3deg); }
          100% { opacity: 1; transform: perspective(900px) scale(1) rotateY(0deg); }
        }
        @keyframes afpAppSplashLightSweep {
          0% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
          30% { opacity: 0.95; }
          75% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
          100% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
        }
        @keyframes afpAppSplashBadgeReveal {
          0% { opacity: 0; transform: translateY(8px) scale(0.92); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes afpAppSplashParticleFloat {
          0% { transform: translateY(8px) scale(0.65); opacity: 0; }
          50% { opacity: 0.9; }
          100% { transform: translateY(-20px) scale(1.15); opacity: 0; }
        }
      `}</style>

      {/* Ambient Multi-Phase Crimson-Magenta-Gold Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[360px] sm:w-[480px] sm:h-[480px] rounded-full blur-3xl opacity-80 transition-all duration-700"
        style={{
          background:
            ringPhase === 2
              ? 'radial-gradient(circle, rgba(255,122,0,0.3) 0%, rgba(255,30,86,0.2) 42%, rgba(0,242,254,0.1) 66%, rgba(0,0,0,0) 76%)'
              : 'radial-gradient(circle, rgba(229,9,20,0.34) 0%, rgba(255,30,86,0.18) 42%, rgba(255,122,0,0.09) 64%, rgba(0,0,0,0) 76%)',
        }}
      />

      {/* Pulsing Aura Particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {INTRO_PARTICLES.map((pt, i) => (
          <span
            key={i}
            style={{
              left: pt.x,
              top: pt.y,
              width: `${pt.size + 1}px`,
              height: `${pt.size + 1}px`,
              background: pt.color,
              boxShadow: `0 0 ${pt.size * 5}px ${pt.color}`,
              animation: `afpAppSplashParticleFloat ${pt.dur} ease-in-out ${pt.delay} infinite`,
            }}
            className="absolute rounded-full"
          />
        ))}
      </div>

      {/* Circularly Clipped Play-Sphere Logo (Zero Black Square) + Orbital Rings */}
      <div
        style={{ animation: 'afpAppSplashLogoPop 0.75s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
        className="relative flex flex-col items-center justify-center gap-4"
      >
        <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center bg-transparent border-0 shadow-none">
          <div
            aria-hidden="true"
            style={{ animation: 'afpAppSplashRingPulse 2.0s ease-in-out infinite' }}
            className="absolute -inset-2 rounded-full border border-[#ff1e56]/30 shadow-[0_0_28px_rgba(255,30,86,0.35)]"
          />
          <div
            aria-hidden="true"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, #e50914 95deg, #ff1e56 185deg, #f59e0b 255deg, transparent 360deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              animation: 'afpAppSplashRingSpin 1.4s linear infinite',
            }}
            className="absolute inset-0 rounded-full opacity-95 drop-shadow-[0_0_20px_rgba(229,9,20,0.75)]"
          />
          <div
            aria-hidden="true"
            style={{
              background:
                'conic-gradient(from 180deg, transparent 0deg, rgba(255,122,0,0.85) 80deg, rgba(255,255,255,0.65) 140deg, transparent 240deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              animation: 'afpAppSplashRingCounter 2.0s linear infinite',
            }}
            className="absolute inset-2.5 rounded-full opacity-80"
          />

          <div
            className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden flex items-center justify-center relative z-10 bg-transparent"
            style={{ clipPath: 'circle(46% at 50% 38%)' }}
          >
            <img
              src={transparentLogo}
              alt="AsiaFlix Prime"
              referrerPolicy="no-referrer"
              style={{
                background: 'transparent',
                backgroundColor: 'transparent',
                mixBlendMode: isCleanPng ? 'normal' : 'screen',
                clipPath: 'circle(46% at 50% 38%)',
              }}
              className="w-full h-full object-contain border-0 shadow-none select-none"
            />
          </div>
        </div>

        {/* Clean HTML/CSS ASIAFLIX PRIME Brand Title & 2.5s Progress Bar */}
        <div
          style={{ animation: 'afpAppSplashBadgeReveal 0.55s ease-out 0.25s both' }}
          className="flex flex-col items-center gap-2 w-56 sm:w-64"
        >
          <div className="flex items-center gap-2">
            <span className="text-lg sm:text-xl font-black tracking-[0.22em] text-white">ASIAFLIX</span>
            <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-[10px] font-black uppercase tracking-widest text-white shadow-[0_0_16px_rgba(255,30,86,0.6)]">
              PRIME
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-zinc-400">
            VIP ASIAN CINEMA
          </span>

          <div className="w-full pt-1.5 space-y-1">
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                style={{ width: `${splashProgressPct.toFixed(1)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_14px_rgba(255,30,86,0.8)] transition-[width] duration-75 ease-linear"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
