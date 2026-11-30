import React, { useEffect, useRef, useState } from 'react';

export const OFFICIAL_WATERMARK_LOGO_URL = '/logo-watermark.png';
export const FALLBACK_RAW_LOGO_URL =
  'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';

export const CLEAN_LOGO_STORAGE_KEY = 'asiaflix_clean_logo_v2';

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
    // Keep <link rel="manifest" href="/manifest.json" /> real on disk (never overwrite with blob: URL)
    // so Android Chrome WebAPK launches in strict standalone mode without a Custom Tab URL bar.
  } catch {
    // Ignore head update errors in restricted environments
  }
}

export async function getTransparentLogoDataUrl(rawUrl?: string): Promise<string> {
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
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(candidate);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const maxChannel = Math.max(r, g, b);
            if (maxChannel < 55) {
              data[i + 3] = 0;
            } else if (maxChannel < 85) {
              data[i + 3] = Math.round(((maxChannel - 55) / 30) * 255);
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

export const getTransparentLogoUrl = getTransparentLogoDataUrl;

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
  src: string;
  alt?: string;
}

export const AnimatedChannelLogo: React.FC<AnimatedChannelLogoProps> = ({
  src,
  alt = 'AsiaFlix Prime',
}) => {
  return (
    <div
      style={{
        position: 'absolute',
        top: '14px',
        right: '18px',
        zIndex: 28,
        pointerEvents: 'none',
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        backdropFilter: 'none',
      }}
      className="select-none"
    >
      <style>{`
        @keyframes afpWatermarkFloat3D {
          0%, 100% {
            transform: perspective(700px) translateY(-2px) rotateY(-4deg) scale(1);
          }
          50% {
            transform: perspective(700px) translateY(2px) rotateY(4deg) scale(1.03);
          }
        }
        @keyframes afpWatermarkShimmer {
          0% {
            transform: translateX(-160%) skewX(-24deg);
            opacity: 0;
          }
          18% {
            opacity: 0.9;
          }
          52% {
            transform: translateX(220%) skewX(-24deg);
            opacity: 0;
          }
          100% {
            transform: translateX(220%) skewX(-24deg);
            opacity: 0;
          }
        }
      `}</style>
      <div
        style={{
          background: 'transparent',
          border: 'none',
          boxShadow: 'none',
          backdropFilter: 'none',
          animation: 'afpWatermarkFloat3D 4.4s ease-in-out infinite',
        }}
        className="relative"
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          style={{
            background: 'transparent',
            mixBlendMode: 'screen',
            border: 'none',
            boxShadow: 'none',
            backdropFilter: 'none',
            opacity: 0.95,
            filter:
              'url(#asiaflix-remove-black) drop-shadow(0 0 14px rgba(255,42,133,0.7))',
          }}
          className="h-[46px] md:h-[68px] lg:h-[74px] w-auto object-contain block"
        />
        {/* Alpha-masked diagonal light-shimmer gleaming strictly over opaque logo contours */}
        <div
          aria-hidden="true"
          style={{
            WebkitMaskImage: `url("${src}")`,
            maskImage: `url("${src}")`,
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            background: 'transparent',
            border: 'none',
            boxShadow: 'none',
            backdropFilter: 'none',
          }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            style={{
              background:
                'linear-gradient(105deg, transparent 15%, rgba(255,255,255,0.75) 48%, rgba(255,184,0,0.45) 56%, transparent 85%)',
              animation: 'afpWatermarkShimmer 4.5s ease-in-out infinite',
            }}
            className="absolute inset-y-0 -left-1/3 w-[65%]"
          />
        </div>
      </div>
    </div>
  );
};

export interface IntroAudioHandle {
  stop: () => void;
}

/**
 * Synthesizes an 8-second Netflix-style theatrical "TUDUM" & Prism Harmonic audio score
 * using WebAudio API. Must be called synchronously inside a user click gesture for instant playback.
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
    compressor.threshold.value = -16;
    compressor.knee.value = 20;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.28;

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.84, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    const t0 = ctx.currentTime;

    // Velvety Heartbeat Sub-Bass (52 Hz -> 36 Hz) double-pulse
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(180, t0);
    subFilter.connect(masterGain);

    const triggerHeartbeatPulse = (startOffset: number, peakGain: number, decaySec: number) => {
      if (!ctx) return;
      const start = t0 + startOffset;

      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(52, start);
      oscSub.frequency.exponentialRampToValueAtTime(36, start + Math.min(0.42, decaySec));

      const oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(78, start);
      oscWarm.frequency.exponentialRampToValueAtTime(42, start + 0.26);

      const gMain = ctx.createGain();
      gMain.gain.setValueAtTime(0.0001, start);
      gMain.gain.linearRampToValueAtTime(peakGain, start + 0.022);
      gMain.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

      const gWarm = ctx.createGain();
      gWarm.gain.setValueAtTime(0.0001, start);
      gWarm.gain.linearRampToValueAtTime(peakGain * 0.24, start + 0.018);
      gWarm.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      oscSub.connect(gMain);
      oscWarm.connect(gWarm);
      gMain.connect(subFilter);
      gWarm.connect(subFilter);

      oscSub.start(start);
      oscWarm.start(start);
      oscSub.stop(start + decaySec + 0.05);
      oscWarm.stop(start + 0.32);
    };

    // Velvety theater heartbeat double-pulse at 0.12s & 0.44s
    triggerHeartbeatPulse(0.12, 0.85, 0.52);
    triggerHeartbeatPulse(0.44, 1.0, 1.45);

    // Crystal Harp & Orchestra Strings Maj9 Swell (C4, E4, G4, B4, D5) -> 1200 Hz LP + -12 dB Stereo Hall Reverb
    const chordStart = t0 + 0.65;
    const chordEnd = t0 + 8.85;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, chordStart);
    padBus.gain.linearRampToValueAtTime(0.12, chordStart + 0.9);
    padBus.gain.linearRampToValueAtTime(0.28, t0 + 4.1);
    padBus.gain.linearRampToValueAtTime(0.20, t0 + 7.2);
    padBus.gain.exponentialRampToValueAtTime(0.0001, chordEnd);

    const padLowPass = ctx.createBiquadFilter();
    padLowPass.type = 'lowpass';
    padLowPass.Q.value = 1.1;
    padLowPass.frequency.setValueAtTime(420, chordStart);
    padLowPass.frequency.exponentialRampToValueAtTime(1200, t0 + 3.8);
    padLowPass.frequency.linearRampToValueAtTime(1150, t0 + 8.4);

    // Smooth Stereo Hall Reverb (-12 dB wet bus = 0.251 gain)
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.251;
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.24;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.39;
    const fbL = ctx.createGain();
    fbL.gain.value = 0.34;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.32;
    const verbDamp = ctx.createBiquadFilter();
    verbDamp.type = 'lowpass';
    verbDamp.frequency.value = 1400;

    padBus.connect(padLowPass);
    padLowPass.connect(masterGain);
    padLowPass.connect(delayL);
    padLowPass.connect(delayR);
    delayL.connect(verbDamp);
    delayR.connect(verbDamp);
    verbDamp.connect(wetGain);
    wetGain.connect(masterGain);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    // C4–E4–G4–B4–D5 (Maj9 chord)
    const maj9Freqs = [261.63, 329.63, 392.0, 493.88, 587.33];
    maj9Freqs.forEach((freq, idx) => {
      if (!ctx) return;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.24 : 0.15;

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (idx - 2) * 0.26;
        voiceGain.connect(pan);
        pan.connect(padBus);
      } else {
        voiceGain.connect(padBus);
      }

      // Warm Orchestra String pair (soft triangle + detuned sine shimmer)
      const strSine = ctx.createOscillator();
      strSine.type = 'sine';
      strSine.frequency.setValueAtTime(freq, chordStart);

      const strTriA = ctx.createOscillator();
      strTriA.type = 'triangle';
      strTriA.frequency.setValueAtTime(freq, chordStart);
      strTriA.detune.setValueAtTime(-5, chordStart);

      const strTriB = ctx.createOscillator();
      strTriB.type = 'triangle';
      strTriB.frequency.setValueAtTime(freq, chordStart);
      strTriB.detune.setValueAtTime(5, chordStart);

      const triMix = ctx.createGain();
      triMix.gain.value = 0.32;

      strSine.connect(voiceGain);
      strTriA.connect(triMix);
      strTriB.connect(triMix);
      triMix.connect(voiceGain);

      strSine.start(chordStart);
      strTriA.start(chordStart);
      strTriB.start(chordStart);
      strSine.stop(chordEnd + 0.05);
      strTriA.stop(chordEnd + 0.05);
      strTriB.stop(chordEnd + 0.05);

      // Crystal Harp arpeggio plucks ascending across C4 -> E4 -> G4 -> B4 -> D5
      const pluckStart = t0 + 1.05 + idx * 0.38;
      const harpOsc = ctx.createOscillator();
      harpOsc.type = 'sine';
      harpOsc.frequency.setValueAtTime(freq * 2, pluckStart);
      const harpGain = ctx.createGain();
      harpGain.gain.setValueAtTime(0.0001, pluckStart);
      harpGain.gain.linearRampToValueAtTime(0.09, pluckStart + 0.018);
      harpGain.gain.exponentialRampToValueAtTime(0.0001, pluckStart + 2.4);
      harpOsc.connect(harpGain);
      harpGain.connect(padLowPass);
      harpOsc.start(pluckStart);
      harpOsc.stop(pluckStart + 2.45);
    });

    // Velvety crystal shimmer resolve at 7.9s -> 9.1s
    [523.25, 783.99, 1174.66].forEach((freq, i) => {
      if (!ctx || !masterGain) return;
      const start = t0 + 7.85 + i * 0.1;
      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, start);
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.0001, start);
      bellGain.gain.linearRampToValueAtTime(0.065, start + 0.08);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
      bell.connect(bellGain);
      bellGain.connect(padLowPass);
      bell.start(start);
      bell.stop(start + 1.3);
    });

    const autoCloseId = window.setTimeout(() => {
      if (!stopped && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 9600);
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
  logoSrc: string;
  onComplete: () => void;
  onSkip: () => void;
}

export const AsiaFlixCinematicIntro: React.FC<AsiaFlixCinematicIntroProps> = ({
  logoSrc,
  onComplete,
  onSkip,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 720 });
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useEffect(() => {
    const syncCanvasDimensions = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const parentRect = container?.parentElement?.getBoundingClientRect();
      const fallbackW = Math.max(320, parentRect?.width || window.innerWidth || 1280);
      const cssW = rect.width >= 32 ? rect.width : fallbackW;
      const cssH = rect.height >= 18 ? rect.height : Math.round((cssW * 9) / 16);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(cssW * dpr));
      const h = Math.max(180, Math.round(cssH * dpr));
      canvasSizeRef.current = { w, h };
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    syncCanvasDimensions();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => syncCanvasDimensions());
      ro.observe(containerRef.current);
    }
    window.addEventListener('resize', syncCanvasDimensions);

    const startMs = performance.now();
    let rafId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const TOTAL_INTRO_SEC = 9.2;
    const hardTimeoutId = window.setTimeout(finish, 9200);

    const renderFrame = (now: number) => {
      const t = Math.min(TOTAL_INTRO_SEC, (now - startMs) / 1000);
      setElapsedSec(t);

      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w =
          rect.width >= 32
            ? Math.max(320, Math.round(rect.width * dpr))
            : canvasSizeRef.current.w;
        const h =
          rect.height >= 18
            ? Math.max(180, Math.round(rect.height * dpr))
            : canvasSizeRef.current.h;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.clearRect(0, 0, w, h);
          const cx = w * 0.5;
          const cy = h * 0.5;
          const minDim = Math.min(w, h);

          // Additive cinema light blending
          ctx.globalCompositeOperation = 'lighter';

          // PHASE 1 (0.0s - 2.3s): 3D Crimson-Gold Anamorphic Flare & Warp-Speed Ribbon Convergence
          if (t < 2.5) {
            const p1 = Math.min(1, t / 2.2);
            const fade1 = t > 1.85 ? Math.max(0, 1 - (t - 1.85) / 0.65) : 1;
            const flareSweepX = cx + (p1 - 0.45) * w * 0.72;

            const coreR = Math.max(2, minDim * (0.08 + Math.sin(p1 * Math.PI * 0.75) * 0.36));
            const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
            coreGrad.addColorStop(
              0,
              `rgba(255, 250, 240, ${0.82 * fade1 * Math.sin(Math.min(1, p1 * 1.15) * Math.PI)})`
            );
            coreGrad.addColorStop(0.24, `rgba(255, 184, 0, ${0.46 * fade1})`);
            coreGrad.addColorStop(0.55, `rgba(229, 9, 20, ${0.46 * fade1})`);
            coreGrad.addColorStop(1, 'rgba(2, 2, 5, 0)');
            ctx.fillStyle = coreGrad;
            ctx.fillRect(0, 0, w, h);

            const barW = w * (0.48 + p1 * 0.52);
            const barH = Math.max(3 * dpr, minDim * 0.032 * (1 - p1 * 0.25));
            const flareGrad = ctx.createLinearGradient(
              flareSweepX - barW * 0.5,
              cy,
              flareSweepX + barW * 0.5,
              cy
            );
            flareGrad.addColorStop(0, 'rgba(255, 184, 0, 0)');
            flareGrad.addColorStop(0.35, `rgba(255, 122, 0, ${0.45 * fade1})`);
            flareGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * fade1})`);
            flareGrad.addColorStop(0.65, `rgba(255, 30, 86, ${0.52 * fade1})`);
            flareGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');

            ctx.save();
            ctx.fillStyle = flareGrad;
            ctx.beginPath();
            ctx.ellipse(flareSweepX, cy, barW * 0.5, barH, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // PHASE 2 (0.8s - 8.4s): 3D Crimson-Gold "A" Cinema Prism + Volumetric Golden-Rose Rays + Warp Ribbons
          if (t >= 0.8 && t < 8.6) {
            const enter2 = Math.min(1, (t - 0.8) / 0.9);
            const exit2 = t > 7.4 ? Math.max(0, 1 - (t - 7.4) / 1.2) : 1;
            const alpha2 = enter2 * exit2;
            const pulse = 0.86 + 0.14 * Math.sin(t * 2.4);

            // Ambient golden-rose backdrop glow
            const innerAuraR = Math.max(0, minDim * 0.02);
            const outerAuraR = Math.max(innerAuraR + 2, minDim * 0.64);
            const auraGrad = ctx.createRadialGradient(cx, cy, innerAuraR, cx, cy, outerAuraR);
            auraGrad.addColorStop(0, `rgba(255, 30, 86, ${0.36 * alpha2 * pulse})`);
            auraGrad.addColorStop(0.38, `rgba(229, 9, 20, ${0.28 * alpha2 * pulse})`);
            auraGrad.addColorStop(0.7, `rgba(255, 184, 0, ${0.14 * alpha2})`);
            auraGrad.addColorStop(1, 'rgba(2, 2, 5, 0)');
            ctx.fillStyle = auraGrad;
            ctx.fillRect(0, 0, w, h);

            ctx.save();
            ctx.translate(cx, cy);

            // Volumetric golden-rose rays rotating behind prism
            for (let b = 0; b < 14; b++) {
              const angle = (b / 14) * Math.PI * 2 + t * 0.14;
              const rayLen = minDim * (0.58 + (b % 3) * 0.14);
              const raySpread = minDim * (0.044 + (b % 2) * 0.022);
              ctx.save();
              ctx.rotate(angle);
              const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
              rayGrad.addColorStop(
                0,
                b % 2 === 0
                  ? `rgba(255, 184, 0, ${0.22 * alpha2 * pulse})`
                  : `rgba(255, 30, 86, ${0.22 * alpha2 * pulse})`
              );
              rayGrad.addColorStop(0.55, `rgba(229, 9, 20, ${0.09 * alpha2})`);
              rayGrad.addColorStop(1, 'rgba(2, 2, 5, 0)');
              ctx.fillStyle = rayGrad;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(rayLen, -raySpread);
              ctx.lineTo(rayLen, raySpread);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            // Warp-speed light ribbons spiraling toward center
            for (let r = 0; r < 10; r++) {
              const ribAngle = (r / 10) * Math.PI * 2 + t * 0.42;
              const ribProg = ((t * 0.65 + r * 0.17) % 1);
              const rOuter = minDim * (0.78 - ribProg * 0.56);
              const rInner = Math.max(minDim * 0.08, rOuter - minDim * 0.22);
              ctx.strokeStyle =
                r % 2 === 0
                  ? `rgba(255, 184, 0, ${0.38 * alpha2 * (1 - ribProg * 0.4)})`
                  : `rgba(255, 30, 86, ${0.42 * alpha2 * (1 - ribProg * 0.4)})`;
              ctx.lineWidth = Math.max(1.2, 2.2 * dpr * (1 - ribProg * 0.5));
              ctx.beginPath();
              ctx.moveTo(Math.cos(ribAngle) * rOuter, Math.sin(ribAngle) * rOuter * 0.62);
              ctx.lineTo(
                Math.cos(ribAngle + 0.18) * rInner,
                Math.sin(ribAngle + 0.18) * rInner * 0.62
              );
              ctx.stroke();
            }

            // 3D Crimson-Gold "A" Cinema Prism faceted outline subtly rotating behind official emblem
            const prismScale = minDim * 0.24 * (0.94 + 0.06 * Math.sin(t * 1.6));
            const rotTilt = Math.sin(t * 0.9) * 0.22;
            const prismFade = t < 3.6 ? Math.min(1, (t - 0.8) / 1.0) * 0.55 : Math.max(0.18, 0.55 - (t - 3.6) * 0.08);
            ctx.save();
            ctx.scale(Math.cos(rotTilt), 1);
            ctx.strokeStyle = `rgba(255, 196, 70, ${prismFade * alpha2})`;
            ctx.lineWidth = Math.max(1.5, 2.4 * dpr);
            ctx.beginPath();
            ctx.moveTo(0, -prismScale);
            ctx.lineTo(prismScale * 0.86, prismScale * 0.82);
            ctx.lineTo(prismScale * 0.44, prismScale * 0.82);
            ctx.lineTo(0, -prismScale * 0.18);
            ctx.lineTo(-prismScale * 0.44, prismScale * 0.82);
            ctx.lineTo(-prismScale * 0.86, prismScale * 0.82);
            ctx.closePath();
            ctx.stroke();
            // Crossbar facet
            ctx.strokeStyle = `rgba(255, 30, 86, ${prismFade * 0.9 * alpha2})`;
            ctx.beginPath();
            ctx.moveTo(-prismScale * 0.42, prismScale * 0.34);
            ctx.lineTo(prismScale * 0.42, prismScale * 0.34);
            ctx.stroke();
            ctx.restore();

            ctx.restore();
          }

          ctx.globalCompositeOperation = 'source-over';
        }
      }

      if (t < TOTAL_INTRO_SEC) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        finish();
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncCanvasDimensions);
      window.clearTimeout(hardTimeoutId);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Smooth ~9.2s Cinema Timeline (Prism emergence -> Emblem showcase -> Seamless zoom-fade reveal)
  let logoOpacity = 0;
  let logoScale = 0.84;
  let logoTiltY = 0;
  let overlayOpacity = 1;

  if (elapsedSec < 2.2) {
    const emerge = Math.max(0, Math.min(1, (elapsedSec - 0.15) / 1.3));
    const eased = 1 - Math.pow(1 - emerge, 3);
    logoOpacity = 0.2 + eased * 0.8;
    logoScale = 0.82 + eased * 0.12;
    logoTiltY = (1 - eased) * -8;
  } else if (elapsedSec < 7.3) {
    const p2 = (elapsedSec - 2.2) / 5.1;
    const smooth2 = 1 - Math.pow(1 - p2, 2);
    logoOpacity = 1;
    logoScale = 0.94 + smooth2 * 0.12;
    logoTiltY = Math.sin(p2 * Math.PI * 1.4) * 4;
  } else {
    const p3 = Math.min(1, (elapsedSec - 7.3) / 1.9);
    const easedZoom = 1 - Math.pow(1 - p3, 2);
    logoScale = 1.06 + easedZoom * 2.1;
    logoOpacity = Math.max(0, 1 - p3 * 1.08);
    const fadeP = Math.max(0, Math.min(1, (elapsedSec - 7.7) / 1.5));
    overlayOpacity = 1 - fadeP;
  }

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 40,
        background: '#020205',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: overlayOpacity,
        transition: 'opacity 180ms ease-out',
      }}
      className="select-none"
    >
      <style>{`
        @keyframes afpIntroBeamSweep {
          0% {
            transform: translateX(-160%) skewX(-24deg);
            opacity: 0;
          }
          20% {
            opacity: 0.95;
          }
          58% {
            transform: translateX(220%) skewX(-24deg);
            opacity: 0;
          }
          100% {
            transform: translateX(220%) skewX(-24deg);
            opacity: 0;
          }
        }
      `}</style>

      {/* Canvas 60fps Volumetric Cinema Prism & Ribbon Engine */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full block"
      />

      {(() => {
        const safeLogoSrc =
          (logoSrc || '').trim() ||
          (typeof window !== 'undefined'
            ? (window as unknown as { __ASIAFLIX_TRANSPARENT_LOGO__?: string }).__ASIAFLIX_TRANSPARENT_LOGO__
            : '') ||
          OFFICIAL_WATERMARK_LOGO_URL;
        return (
          <div
            style={{
              position: 'relative',
              zIndex: 42,
              opacity: logoOpacity,
              transform: `perspective(1000px) rotateY(${logoTiltY.toFixed(2)}deg) scale(${logoScale.toFixed(3)})`,
              background: 'transparent',
              border: 'none',
              boxShadow: 'none',
            }}
            className="flex flex-col items-center justify-center pointer-events-none"
          >
            <div className="relative flex items-center justify-center">
              <img
                src={safeLogoSrc}
                alt="AsiaFlix Prime"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const imgEl = e.currentTarget;
                  if (imgEl.src !== FALLBACK_RAW_LOGO_URL && !imgEl.src.endsWith(OFFICIAL_WATERMARK_LOGO_URL)) {
                    imgEl.src = OFFICIAL_WATERMARK_LOGO_URL;
                  } else if (imgEl.src !== FALLBACK_RAW_LOGO_URL) {
                    imgEl.src = FALLBACK_RAW_LOGO_URL;
                  }
                }}
                style={{
                  height: 'clamp(115px, 19vw, 190px)',
                  width: 'auto',
                  background: 'transparent',
                  mixBlendMode: 'screen',
                  border: 'none',
                  boxShadow: 'none',
                  filter:
                    'url(#asiaflix-remove-black) drop-shadow(0 0 18px rgba(255,42,133,0.75))',
                }}
                className="object-contain block"
              />
              {elapsedSec >= 2.0 && elapsedSec < 7.3 && (
                <div
                  aria-hidden="true"
                  style={{
                    WebkitMaskImage: `url("${safeLogoSrc}")`,
                    maskImage: `url("${safeLogoSrc}")`,
                    WebkitMaskSize: 'contain',
                    maskSize: 'contain',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                  }}
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <div
                    style={{
                      background:
                        'linear-gradient(105deg, transparent 10%, rgba(255,255,255,0.95) 48%, rgba(255,184,0,0.6) 56%, transparent 88%)',
                      animation: 'afpIntroBeamSweep 2.1s ease-in-out infinite',
                    }}
                    className="absolute inset-y-0 -left-1/3 w-[65%]"
                  />
                </div>
              )}
            </div>
            {elapsedSec >= 2.5 && elapsedSec < 7.4 && (
              <div
                style={{ opacity: Math.min(1, (elapsedSec - 2.5) / 0.7) }}
                className="mt-4 flex flex-col items-center gap-1 text-center"
              >
                <span className="font-['Cinzel_Decorative',serif] text-xs sm:text-sm font-bold uppercase tracking-[0.42em] text-transparent bg-clip-text bg-gradient-to-r from-[#ffd66b] via-white to-[#ff6b8b] drop-shadow-[0_2px_12px_rgba(229,9,20,0.75)]">
                  ASIAFLIX PRIME
                </span>
                <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.34em] text-amber-200/75">
                  ORIGINAL CINEMA PRESENTATION
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Sleek Glass Skip Intro Pill after 1.2s */}
      {elapsedSec >= 1.2 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          style={{
            position: 'absolute',
            bottom: '18px',
            right: '18px',
            zIndex: 45,
            background: 'rgba(10, 11, 18, 0.72)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid rgba(255, 255, 255, 0.24)',
            fontSize: '11px',
          }}
          className="px-4 py-1.5 rounded-full text-white/95 hover:text-white hover:bg-[#e50914]/85 font-extrabold tracking-wide transition-all cursor-pointer shadow-lg"
        >
          ⚡ Skip Intro
        </button>
      )}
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
  const completedRef = useRef(false);

  const finishSplash = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, 1350);
    const doneTimer = window.setTimeout(() => {
      finishSplash();
    }, 1820);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      onClick={finishSplash}
      role="presentation"
      className={`fixed inset-0 z-[120] bg-[#000000] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-[460ms] ease-out ${
        phase === 'exit'
          ? 'opacity-0 scale-[1.14] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      <style>{`
        @keyframes afpAppSplashRingSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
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
      `}</style>

      {/* Deep ambient crimson-gold radial aura + 3D light ribbon sweep (seamless on #000000) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[360px] sm:w-[460px] sm:h-[460px] rounded-full blur-3xl opacity-85"
        style={{
          background:
            'radial-gradient(circle, rgba(229,9,20,0.46) 0%, rgba(255,30,86,0.24) 45%, rgba(255,122,0,0.12) 65%, rgba(0,0,0,0) 76%)',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(112deg, transparent 32%, rgba(229,9,20,0.22) 48%, rgba(251,191,36,0.28) 52%, transparent 68%)',
          animation: 'afpAppSplashLightSweep 1.6s ease-in-out infinite',
        }}
        className="pointer-events-none fixed inset-y-0 -left-1/2 w-[90%] blur-xl"
      />

      {/* Single Centered 100% Transparent Animated Emblem + Neon-Crimson Aura Ring + Light Sweep */}
      <div
        style={{ animation: 'afpAppSplashLogoPop 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
        className="relative flex items-center justify-center"
      >
        <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
          {/* Outer rotating neon-crimson & magenta conic aura ring */}
          <div
            aria-hidden="true"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, #e50914 95deg, #ff0080 185deg, #f59e0b 255deg, transparent 360deg)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
              animation: 'afpAppSplashRingSpin 1.35s linear infinite',
            }}
            className="absolute inset-0 rounded-full opacity-95 drop-shadow-[0_0_20px_rgba(229,9,20,0.78)]"
          />

          {/* 100% Transparent Chroma-Keyed + GPU Alpha-Keyed Official Emblem */}
          <img
            src={transparentLogo}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              background: 'transparent',
              mixBlendMode: 'screen',
              filter:
                'url(#asiaflix-remove-black) drop-shadow(0 0 14px rgba(255,42,133,0.7))',
            }}
            className="w-36 h-36 sm:w-44 sm:h-44 object-contain relative z-10"
          />

          {/* Light Sweep across Logo Contours */}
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
                  'linear-gradient(105deg, transparent 15%, rgba(255,255,255,0.85) 48%, rgba(255,184,0,0.45) 56%, transparent 85%)',
                animation: 'afpAppSplashLightSweep 1.5s ease-in-out infinite',
              }}
              className="absolute inset-y-0 -left-1/3 w-[65%]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

