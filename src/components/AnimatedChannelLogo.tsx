import React, { useEffect, useRef, useState } from 'react';

export const OFFICIAL_WATERMARK_LOGO_URL = '/logo-watermark.png';
export const FALLBACK_RAW_LOGO_URL =
  'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';

export const CLEAN_LOGO_STORAGE_KEY = 'asiaflix_clean_logo_v6';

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
            if (maxC < 90 && sat < 32) {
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
      className="pointer-events-none select-none absolute top-3 right-3.5 z-[28] bg-transparent border-none shadow-none p-0"
      aria-hidden="true"
    >
      <img
        src={transparentLogo}
        alt={alt}
        referrerPolicy="no-referrer"
        style={{ background: 'transparent', mixBlendMode: isCleanPng ? 'normal' : 'screen' }}
        className="h-10 sm:h-12 w-auto object-contain opacity-85 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] select-none"
      />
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

    triggerSubThump(0.06, 0.94, 0.95);
    triggerSubThump(4.65, 0.42, 0.8);

    // 0.22s - 8.65s: Warm Crystal Maj9 Multi-Phase Swell + Prismatic Shimmer
    const chordStart = t0 + 0.22;
    const chordEnd = t0 + 8.65;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, chordStart);
    padBus.gain.linearRampToValueAtTime(0.2, chordStart + 0.65);
    padBus.gain.linearRampToValueAtTime(0.25, t0 + 2.6);
    padBus.gain.linearRampToValueAtTime(0.19, t0 + 4.5);
    padBus.gain.linearRampToValueAtTime(0.26, t0 + 6.4);
    padBus.gain.exponentialRampToValueAtTime(0.0001, chordEnd);

    const padLowPass = ctx.createBiquadFilter();
    padLowPass.type = 'lowpass';
    padLowPass.Q.value = 1.05;
    padLowPass.frequency.setValueAtTime(540, chordStart);
    padLowPass.frequency.exponentialRampToValueAtTime(1480, t0 + 2.6);
    padLowPass.frequency.linearRampToValueAtTime(980, t0 + 4.5);
    padLowPass.frequency.exponentialRampToValueAtTime(1680, t0 + 6.4);
    padLowPass.frequency.linearRampToValueAtTime(920, chordEnd);

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.22;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.34;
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

    // Multi-phase prismatic crystal bell overtones synced to 9-second neon sweep
    [1.3, 4.75, 7.15].forEach((phaseOffset) => {
      [523.25, 783.99, 1046.5].forEach((freq, i) => {
        if (!ctx) return;
        const start = t0 + phaseOffset + i * 0.12;
        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(freq, start);
        const bellGain = ctx.createGain();
        bellGain.gain.setValueAtTime(0.0001, start);
        bellGain.gain.linearRampToValueAtTime(0.05 - i * 0.011, start + 0.05);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
        bell.connect(bellGain);
        bellGain.connect(padLowPass);
        bell.start(start);
        bell.stop(start + 1.3);
      });
    });

    const autoCloseId = window.setTimeout(() => {
      if (!stopped && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 9350);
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
  onComplete: () => void;
  onSkip: () => void;
}

const INTRO_PARTICLES = [
  { x: '18%', y: '34%', size: 3, delay: '0s', dur: '2.6s', color: 'rgba(255,30,86,0.75)' },
  { x: '29%', y: '64%', size: 2.5, delay: '0.35s', dur: '2.9s', color: 'rgba(255,190,110,0.7)' },
  { x: '72%', y: '30%', size: 3, delay: '0.2s', dur: '2.4s', color: 'rgba(255,30,86,0.68)' },
  { x: '81%', y: '62%', size: 2, delay: '0.5s', dur: '3.1s', color: 'rgba(255,255,255,0.6)' },
  { x: '42%', y: '24%', size: 2, delay: '0.15s', dur: '2.8s', color: 'rgba(255,190,110,0.65)' },
  { x: '61%', y: '74%', size: 2.5, delay: '0.45s', dur: '2.5s', color: 'rgba(255,30,86,0.7)' },
  { x: '24%', y: '48%', size: 2, delay: '0.6s', dur: '3.0s', color: 'rgba(255,255,255,0.55)' },
  { x: '76%', y: '46%', size: 2.5, delay: '0.3s', dur: '2.7s', color: 'rgba(255,190,110,0.65)' },
];

export const AsiaFlixCinematicIntro: React.FC<AsiaFlixCinematicIntroProps> = ({
  logoSrc,
  onComplete,
  onSkip,
}) => {
  const transparentLogo = useTransparentLogo(logoSrc || OFFICIAL_WATERMARK_LOGO_URL);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useEffect(() => {
    const startMs = performance.now();
    let rafId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const TOTAL_INTRO_SEC = 9.0;
    const hardTimeoutId = window.setTimeout(finish, 9050);

    const tick = (now: number) => {
      const t = Math.min(TOTAL_INTRO_SEC, (now - startMs) / 1000);
      setElapsedSec(t);
      if (t < TOTAL_INTRO_SEC) {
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

  // 0.0s - 1.4s: Dramatic Logo Emergence (scale 0.74 -> 1.0 + volumetric crimson-magenta radial aura)
  // 1.4s - 8.1s: Multi-Phase Neon Orbital Rings + Prismatic Golden-Crimson Sheen + Anamorphic Flare + Subtitle while stream pre-buffers underneath
  // 8.1s - 9.0s: Cinema Zoom-Through Dissolve (scale 1.0 -> 1.16, opacity -> 0) into pre-buffered stream
  const TOTAL_INTRO_SEC = 9.0;
  const progressPct = Math.min(100, Math.max(0, (elapsedSec / TOTAL_INTRO_SEC) * 100));

  const emergeP = Math.min(1, elapsedSec / 1.4);
  const emergeEase = 1 - Math.pow(1 - emergeP, 3);
  const emergeOpacity = Math.min(1, elapsedSec / 0.45);

  const flareP = Math.max(0, Math.min(1, (elapsedSec - 1.2) / 1.4));
  const flareEase = 1 - Math.pow(1 - flareP, 2);

  const subtitleP = Math.max(0, Math.min(1, (elapsedSec - 1.35) / 0.75));
  const subtitleEase = 1 - Math.pow(1 - subtitleP, 3);

  const exitP = Math.max(0, Math.min(1, (elapsedSec - 8.15) / 0.85));
  const exitEase = exitP * exitP;

  const phasePulse = elapsedSec >= 1.4 && elapsedSec < 8.15 ? Math.sin((elapsedSec - 1.4) * 1.65) * 0.025 : 0;
  const logoScale =
    elapsedSec < 8.15
      ? 0.74 + emergeEase * 0.26 + phasePulse
      : 1.0 + exitEase * 0.16;

  const overlayOpacity = elapsedSec >= 8.15 ? Math.max(0, 1 - exitEase) : 1;
  const rotateYDeg = elapsedSec < 1.4 ? (1 - emergeEase) * -10 : 0;
  const ringPhase = elapsedSec < 3.0 ? 1 : elapsedSec < 6.0 ? 2 : 3;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 40,
        background: '#040407',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: overlayOpacity,
        transition: 'opacity 80ms linear',
      }}
      className="select-none"
    >
      <style>{`
        @keyframes afpLogoMaskSheen {
          0% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
          25% { opacity: 0.95; }
          80% { opacity: 0.9; }
          100% { transform: translateX(250%) skewX(-24deg); opacity: 0; }
        }
        @keyframes afpMicroParticleFloat {
          0% { transform: translateY(8px) scale(0.7); opacity: 0; }
          45% { opacity: 0.85; }
          100% { transform: translateY(-22px) scale(1.15); opacity: 0; }
        }
        @keyframes afpAuraPulse {
          0%, 100% { transform: scale(0.95); opacity: 0.78; }
          50% { transform: scale(1.06); opacity: 1; }
        }
        @keyframes afpIntroRingSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes afpIntroRingCounter {
          0% { transform: rotate(360deg) scale(0.97); }
          50% { transform: rotate(180deg) scale(1.03); }
          100% { transform: rotate(0deg) scale(0.97); }
        }
      `}</style>

      {/* Pure Obsidian Center Radial Volumetric Crimson-Magenta Aura */}
      <div
        aria-hidden="true"
        style={{
          opacity: emergeOpacity * 0.95,
          background:
            ringPhase === 2
              ? 'radial-gradient(circle at center, rgba(255,122,0,0.24) 0%, rgba(255,30,86,0.18) 32%, rgba(0,242,254,0.08) 54%, rgba(4,4,7,0) 74%)'
              : 'radial-gradient(circle at center, rgba(255,30,86,0.28) 0%, rgba(229,9,20,0.16) 28%, rgba(255,122,0,0.06) 48%, rgba(4,4,7,0) 72%)',
          animation: 'afpAuraPulse 2.8s ease-in-out infinite',
        }}
        className="pointer-events-none absolute inset-0 transition-all duration-700"
      />

      {/* Subtle Floating Cinema Micro-Light Particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {INTRO_PARTICLES.map((pt, i) => (
          <span
            key={i}
            style={{
              left: pt.x,
              top: pt.y,
              width: `${pt.size}px`,
              height: `${pt.size}px`,
              background: pt.color,
              boxShadow: `0 0 ${pt.size * 4}px ${pt.color}`,
              animation: `afpMicroParticleFloat ${pt.dur} ease-in-out ${pt.delay} infinite`,
            }}
            className="absolute rounded-full"
          />
        ))}
      </div>

      {/* Centered Original Transparent Logo Stage + Multi-Phase Neon Orbital Rings + Prismatic Sweep */}
      <div
        style={{
          transform: `perspective(900px) scale(${logoScale.toFixed(4)}) rotateY(${rotateYDeg.toFixed(2)}deg)`,
          opacity: emergeOpacity,
        }}
        className="relative z-10 flex flex-col items-center justify-center px-6 pointer-events-none"
      >
        <div className="relative flex items-center justify-center w-40 h-40 sm:w-52 sm:h-52">
          {/* Outer Multi-Phase Spinning Neon Ring */}
          <div
            aria-hidden="true"
            style={{
              background:
                ringPhase === 2
                  ? 'conic-gradient(from 0deg, transparent 0deg, #ff7a00 95deg, #ff1e56 185deg, #00f2fe 265deg, transparent 360deg)'
                  : 'conic-gradient(from 0deg, transparent 0deg, #e50914 95deg, #ff1e56 185deg, #f59e0b 255deg, transparent 360deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              animation: 'afpIntroRingSpin 2.2s linear infinite',
            }}
            className="absolute inset-0 rounded-full opacity-90 drop-shadow-[0_0_22px_rgba(255,30,86,0.65)]"
          />

          {/* Inner Counter-Rotating Halo Ring */}
          <div
            aria-hidden="true"
            style={{
              background:
                'conic-gradient(from 180deg, transparent 0deg, rgba(255,190,110,0.85) 85deg, rgba(255,255,255,0.65) 145deg, transparent 245deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              animation: 'afpIntroRingCounter 3.2s linear infinite',
            }}
            className="absolute inset-3 rounded-full opacity-75"
          />

          <img
            src={transparentLogo}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              background: 'transparent',
              backgroundColor: 'transparent',
              mixBlendMode: 'screen',
            }}
            className="h-24 sm:h-32 md:h-36 w-auto object-contain relative z-10 select-none drop-shadow-[0_0_28px_rgba(255,30,86,0.52)]"
          />

          {/* Masked Diagonal Metallic Golden-Crimson Light Sheen across logo */}
          {elapsedSec >= 1.15 && (
            <div
              aria-hidden="true"
              style={{
                WebkitMaskImage: `url("${transparentLogo}")`,
                maskImage: `url("${transparentLogo}")`,
                WebkitMaskSize: 'contain',
                maskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                maskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
                maskPosition: 'center',
              }}
              className="pointer-events-none absolute inset-4 z-20 overflow-hidden"
            >
              <div
                style={{
                  background:
                    'linear-gradient(105deg, transparent 10%, rgba(255,215,128,0.88) 44%, rgba(255,255,255,0.95) 50%, rgba(255,30,86,0.85) 58%, transparent 90%)',
                  animation: 'afpLogoMaskSheen 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite',
                }}
                className="absolute inset-y-0 -left-1/3 w-[68%]"
              />
            </div>
          )}
        </div>

        {/* Crisp Horizontal Anamorphic Lens Flare Beneath Logo */}
        <div
          aria-hidden="true"
          style={{
            width: `${Math.round(120 + flareEase * 170)}px`,
            opacity: elapsedSec >= 1.15 ? Math.min(0.95, flareEase * 1.1) : 0,
            background:
              'linear-gradient(90deg, rgba(255,30,86,0) 0%, rgba(255,30,86,0.75) 28%, rgba(255,255,255,0.98) 50%, rgba(255,30,86,0.75) 72%, rgba(255,30,86,0) 100%)',
            boxShadow: '0 0 18px rgba(255,30,86,0.75), 0 0 8px rgba(255,255,255,0.65)',
          }}
          className="h-[2px] rounded-full mt-2 sm:mt-3"
        />

        {/* Clean Crisp Subtitle */}
        <p
          style={{
            opacity: subtitleEase,
            transform: `translateY(${((1 - subtitleEase) * 6).toFixed(1)}px)`,
          }}
          className="mt-2.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.26em] text-zinc-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] whitespace-nowrap"
        >
          ORIGINAL SERIES &amp; MOVIES • HD
        </p>
      </div>

      {/* Smooth 9-Second Pre-Buffering Progress Bar */}
      <div
        style={{
          position: 'absolute',
          left: '16px',
          right: '132px',
          bottom: '18px',
          zIndex: 45,
        }}
        className="pointer-events-none flex flex-col gap-1"
      >
        <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase text-zinc-300/90">
          <span>Preparing HD Stream...</span>
          <span className="tabular-nums text-amber-300">{Math.round(progressPct)}%</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            style={{ width: `${progressPct.toFixed(1)}%` }}
            className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_12px_rgba(255,30,86,0.85)] transition-[width] duration-75 ease-linear"
          />
        </div>
      </div>

      {/* Instant Frosted-Glass Skip Intro Pill (Visible from 0.0s) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSkip();
        }}
        style={{
          position: 'absolute',
          bottom: '16px',
          right: '16px',
          zIndex: 45,
        }}
        className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-[#e50914] backdrop-blur-md border border-white/25 text-[11px] font-extrabold text-white tracking-wide transition-colors cursor-pointer shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
      >
        ⚡ Skip Intro
      </button>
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
    const TOTAL_SPLASH_MS = 9000;
    const EXIT_START_MS = 8450;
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

  const splashProgressPct = Math.min(100, Math.max(0, (elapsedMs / 9000) * 100));
  const ringPhase = elapsedMs < 3000 ? 1 : elapsedMs < 6000 ? 2 : 3;

  return (
    <div
      onClick={finishSplash}
      role="presentation"
      className={`fixed inset-0 z-[100001] bg-[#040409] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-[550ms] ease-out ${
        phase === 'exit'
          ? 'opacity-0 scale-[1.12] pointer-events-none'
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
          0% { opacity: 0; transform: perspective(900px) scale(0.68) rotateY(-14deg); }
          55% { opacity: 1; transform: perspective(900px) scale(1.06) rotateY(4deg); }
          100% { opacity: 1; transform: perspective(900px) scale(1) rotateY(0deg); }
        }
        @keyframes afpAppSplashLightSweep {
          0% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
          30% { opacity: 0.95; }
          75% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
          100% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
        }
        @keyframes afpAppSplashBadgeReveal {
          0% { opacity: 0; transform: translateY(10px) scale(0.9); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes afpAppSplashParticleFloat {
          0% { transform: translateY(10px) scale(0.65); opacity: 0; }
          50% { opacity: 0.9; }
          100% { transform: translateY(-26px) scale(1.2); opacity: 0; }
        }
      `}</style>

      {/* Ambient Multi-Phase Crimson-Magenta-Gold Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[400px] h-[400px] sm:w-[540px] sm:h-[540px] rounded-full blur-3xl opacity-80 transition-all duration-1000"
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

      {/* Diagonal Volumetric Light Sweep */}
      <div
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(112deg, transparent 32%, rgba(229,9,20,0.18) 48%, rgba(251,191,36,0.22) 52%, transparent 68%)',
          animation: 'afpAppSplashLightSweep 2.4s ease-in-out infinite',
        }}
        className="pointer-events-none fixed inset-y-0 -left-1/2 w-[90%] blur-xl"
      />

      {/* Multi-Stage Transparent Logo & Concentric Spinning Orbital Rings */}
      <div
        style={{ animation: 'afpAppSplashLogoPop 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
        className="relative flex flex-col items-center justify-center gap-4"
      >
        <div className="relative w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center bg-transparent border-0 shadow-none">
          {/* Outer Pulsing Orbital Aura Ring */}
          <div
            aria-hidden="true"
            style={{
              animation: 'afpAppSplashRingPulse 2.6s ease-in-out infinite',
            }}
            className="absolute -inset-3 rounded-full border border-[#ff1e56]/30 shadow-[0_0_30px_rgba(255,30,86,0.35)]"
          />

          {/* Outer Crimson/Neon Pink/Gold Spinning Orbital Ring */}
          <div
            aria-hidden="true"
            style={{
              background:
                ringPhase === 2
                  ? 'conic-gradient(from 0deg, transparent 0deg, #ff7a00 95deg, #ff1e56 185deg, #00f2fe 265deg, transparent 360deg)'
                  : 'conic-gradient(from 0deg, transparent 0deg, #e50914 95deg, #ff1e56 185deg, #f59e0b 255deg, transparent 360deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              animation: 'afpAppSplashRingSpin 1.6s linear infinite',
            }}
            className="absolute inset-0 rounded-full opacity-95 drop-shadow-[0_0_22px_rgba(229,9,20,0.8)]"
          />

          {/* Inner Counter-Rotating Halo Orbital Ring */}
          <div
            aria-hidden="true"
            style={{
              background:
                'conic-gradient(from 180deg, transparent 0deg, rgba(255,122,0,0.85) 80deg, rgba(255,255,255,0.65) 140deg, transparent 240deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
              animation: 'afpAppSplashRingCounter 2.4s linear infinite',
            }}
            className="absolute inset-3 rounded-full opacity-80"
          />

          <img
            src={transparentLogo}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              background: 'transparent',
              backgroundColor: 'transparent',
              mixBlendMode: 'screen',
            }}
            className="w-36 h-36 sm:w-44 sm:h-44 object-contain relative z-10 border-0 shadow-none select-none"
          />

          {transparentLogo.startsWith('data:image/png') && (
            <div
              aria-hidden="true"
              style={{
                WebkitMaskImage: `url("${transparentLogo}")`,
                maskImage: `url("${transparentLogo}")`,
                WebkitMaskSize: 'contain',
                maskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                maskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
                maskPosition: 'center',
              }}
              className="pointer-events-none absolute inset-4 z-20 overflow-hidden"
            >
              <div
                style={{
                  background:
                    'linear-gradient(105deg, transparent 15%, rgba(255,255,255,0.88) 48%, rgba(255,184,0,0.48) 56%, transparent 85%)',
                  animation: 'afpAppSplashLightSweep 2.2s ease-in-out infinite',
                }}
                className="absolute inset-y-0 -left-1/3 w-[65%]"
              />
            </div>
          )}
        </div>

        {/* PRIME Badge, Tagline Reveal & Smooth 9-Second Progress Bar */}
        <div
          style={{ animation: 'afpAppSplashBadgeReveal 0.8s ease-out 0.45s both' }}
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

          <div className="w-full pt-2 space-y-1.5">
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                style={{ width: `${splashProgressPct.toFixed(1)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_14px_rgba(255,30,86,0.8)] transition-[width] duration-75 ease-linear"
              />
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-widest text-zinc-500">
              <span>{ringPhase === 1 ? 'Initializing Studio' : ringPhase === 2 ? 'Syncing Streams' : 'Ready to Watch'}</span>
              <span className="tabular-nums text-zinc-300">{Math.round(splashProgressPct)}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
