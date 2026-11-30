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
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.25;

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.88, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    const t0 = ctx.currentTime;

    // Warm saturation wave-shaper for cinema sub-bass punch
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(220, t0);
    shaper.connect(subFilter);
    subFilter.connect(masterGain);

    const triggerSubImpact = (startOffset: number, peakGain: number, decaySec: number) => {
      if (!ctx) return;
      const start = t0 + startOffset;

      const oscMain = ctx.createOscillator();
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(65, start);
      oscMain.frequency.exponentialRampToValueAtTime(32, start + Math.min(0.45, decaySec));

      const oscSubBody = ctx.createOscillator();
      oscSubBody.type = 'triangle';
      oscSubBody.frequency.setValueAtTime(98, start);
      oscSubBody.frequency.exponentialRampToValueAtTime(48, start + 0.24);

      const impactGain = ctx.createGain();
      impactGain.gain.setValueAtTime(0.0001, start);
      impactGain.gain.linearRampToValueAtTime(peakGain, start + 0.012);
      impactGain.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, start);
      bodyGain.gain.linearRampToValueAtTime(peakGain * 0.28, start + 0.008);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);

      oscMain.connect(impactGain);
      oscSubBody.connect(bodyGain);
      impactGain.connect(shaper);
      bodyGain.connect(shaper);

      oscMain.start(start);
      oscSubBody.start(start);
      oscMain.stop(start + decaySec + 0.05);
      oscSubBody.stop(start + 0.3);
    };

    // Two punchy theater sub-bass drum impacts at 0.1s and 0.42s
    triggerSubImpact(0.1, 0.88, 0.48);
    triggerSubImpact(0.42, 1.1, 1.55);

    // Lush shimmering cinematic harmonic chord (D3, A3, F#4, A4, D5) spanning 0.75s to 9.6s (11s Intro Score)
    const chordStart = t0 + 0.75;
    const chordEnd = t0 + 9.6;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, chordStart);
    padBus.gain.linearRampToValueAtTime(0.08, chordStart + 0.85);
    padBus.gain.linearRampToValueAtTime(0.25, t0 + 4.4);
    padBus.gain.linearRampToValueAtTime(0.18, t0 + 7.8);
    padBus.gain.exponentialRampToValueAtTime(0.0001, chordEnd);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.value = 1.6;
    padFilter.frequency.setValueAtTime(260, chordStart);
    padFilter.frequency.exponentialRampToValueAtTime(3400, t0 + 4.6);
    padFilter.frequency.exponentialRampToValueAtTime(1150, t0 + 9.1);

    // Stereo reverb delay network
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.23;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.37;
    const fbL = ctx.createGain();
    fbL.gain.value = 0.38;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.36;
    const verbDamp = ctx.createBiquadFilter();
    verbDamp.type = 'lowpass';
    verbDamp.frequency.value = 2200;

    padBus.connect(padFilter);
    padFilter.connect(masterGain);
    padFilter.connect(delayL);
    padFilter.connect(delayR);
    delayL.connect(verbDamp);
    delayR.connect(verbDamp);
    verbDamp.connect(masterGain);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    const chordFreqs = [146.83, 220.0, 369.99, 440.0, 587.33]; // D3, A3, F#4, A4, D5
    chordFreqs.forEach((freq, idx) => {
      if (!ctx) return;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.28 : 0.16;

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (idx - 2) * 0.28;
        voiceGain.connect(pan);
        pan.connect(padBus);
      } else {
        voiceGain.connect(padBus);
      }

      const sine = ctx.createOscillator();
      sine.type = 'sine';
      sine.frequency.setValueAtTime(freq, chordStart);

      const sawA = ctx.createOscillator();
      sawA.type = 'sawtooth';
      sawA.frequency.setValueAtTime(freq, chordStart);
      sawA.detune.setValueAtTime(-7, chordStart);

      const sawB = ctx.createOscillator();
      sawB.type = 'sawtooth';
      sawB.frequency.setValueAtTime(freq, chordStart);
      sawB.detune.setValueAtTime(7, chordStart);

      const sawMix = ctx.createGain();
      sawMix.gain.value = 0.35;

      sine.connect(voiceGain);
      sawA.connect(sawMix);
      sawB.connect(sawMix);
      sawMix.connect(voiceGain);

      sine.start(chordStart);
      sawA.start(chordStart);
      sawB.start(chordStart);
      sine.stop(chordEnd + 0.05);
      sawA.stop(chordEnd + 0.05);
      sawB.stop(chordEnd + 0.05);
    });

    // Crisp crystalline whoosh & harmonic chime finale at 9.7s
    const whooshStart = t0 + 9.55;
    const whooshEnd = t0 + 10.95;
    const noiseLen = Math.floor(ctx.sampleRate * 1.45);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      noiseData[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.Q.value = 2.4;
    whooshFilter.frequency.setValueAtTime(420, whooshStart);
    whooshFilter.frequency.exponentialRampToValueAtTime(5600, t0 + 10.1);
    whooshFilter.frequency.exponentialRampToValueAtTime(1600, whooshEnd);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, whooshStart);
    whooshGain.gain.linearRampToValueAtTime(0.32, t0 + 10.0);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, whooshEnd);

    noiseSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(masterGain);
    noiseSrc.start(whooshStart);
    noiseSrc.stop(whooshEnd);

    // High crystalline chime at 9.95s
    [880.0, 1174.66].forEach((freq) => {
      if (!ctx || !masterGain) return;
      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, t0 + 9.95);
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.0001, t0 + 9.95);
      bellGain.gain.linearRampToValueAtTime(0.085, t0 + 10.05);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 10.95);
      bell.connect(bellGain);
      bellGain.connect(masterGain);
      bell.start(t0 + 9.95);
      bell.stop(t0 + 11.0);
    });

    const autoCloseId = window.setTimeout(() => {
      if (!stopped && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 11400);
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

    const hardTimeoutId = window.setTimeout(finish, 11000);

    const renderFrame = (now: number) => {
      const t = Math.min(11.0, (now - startMs) / 1000);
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

          // PHASE 1 (0.0s - 2.6s): Horizontal Crimson-Cyan Anamorphic Lens Flare & Ignition
          if (t < 3.0) {
            const p1 = Math.min(1, t / 2.4);
            const fade1 = t > 2.1 ? Math.max(0, 1 - (t - 2.1) / 0.9) : 1;
            const flareSweepX = cx + (p1 - 0.45) * w * 0.7;

            const coreR = Math.max(2, minDim * (0.08 + Math.sin(p1 * Math.PI * 0.65) * 0.36));
            const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
            coreGrad.addColorStop(
              0,
              `rgba(255, 255, 255, ${0.78 * fade1 * Math.sin(Math.min(1, p1 * 1.15) * Math.PI)})`
            );
            coreGrad.addColorStop(0.24, `rgba(255, 184, 0, ${0.42 * fade1})`);
            coreGrad.addColorStop(0.55, `rgba(229, 9, 20, ${0.46 * fade1})`);
            coreGrad.addColorStop(1, 'rgba(2, 2, 5, 0)');
            ctx.fillStyle = coreGrad;
            ctx.fillRect(0, 0, w, h);

            const cyanW = w * (0.48 + p1 * 0.52);
            const cyanH = Math.max(3 * dpr, minDim * 0.036 * (1 - p1 * 0.25));
            const cyanGrad = ctx.createLinearGradient(
              flareSweepX - cyanW * 0.5,
              cy,
              flareSweepX + cyanW * 0.5,
              cy
            );
            cyanGrad.addColorStop(0, 'rgba(255, 184, 0, 0)');
            cyanGrad.addColorStop(0.35, `rgba(255, 122, 0, ${0.45 * fade1})`);
            cyanGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.9 * fade1})`);
            cyanGrad.addColorStop(0.65, `rgba(255, 30, 86, ${0.48 * fade1})`);
            cyanGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');

            ctx.save();
            ctx.fillStyle = cyanGrad;
            ctx.beginPath();
            ctx.ellipse(flareSweepX, cy, cyanW * 0.5, cyanH, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255, 240, 235, ${0.88 * fade1})`;
            ctx.fillRect(cx - w * 0.48, cy - 1.2 * dpr, w * 0.96, 2.4 * dpr);

            const crimGrad = ctx.createLinearGradient(cx - w * 0.46, cy, cx + w * 0.46, cy);
            crimGrad.addColorStop(0, 'rgba(229, 9, 20, 0)');
            crimGrad.addColorStop(0.5, `rgba(255, 42, 133, ${0.58 * fade1})`);
            crimGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');
            ctx.fillStyle = crimGrad;
            ctx.beginPath();
            ctx.ellipse(cx, cy, w * 0.48, cyanH * 2.1, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // PHASE 2 (2.0s - 9.4s): Rotating Volumetric Crimson/Magenta/Gold Aurora God-Rays + Golden Particle Burst
          if (t >= 2.0 && t < 9.8) {
            const enter2 = Math.min(1, (t - 2.0) / 0.8);
            const exit2 = t > 8.6 ? Math.max(0, 1 - (t - 8.6) / 1.2) : 1;
            const alpha2 = enter2 * exit2;
            const pulse = 0.84 + 0.16 * Math.sin(t * 2.2);

            const innerAuraR = Math.max(0, minDim * 0.02);
            const outerAuraR = Math.max(innerAuraR + 2, minDim * 0.62);
            const auraGrad = ctx.createRadialGradient(cx, cy, innerAuraR, cx, cy, outerAuraR);
            auraGrad.addColorStop(0, `rgba(255, 42, 133, ${0.38 * alpha2 * pulse})`);
            auraGrad.addColorStop(0.4, `rgba(229, 9, 20, ${0.3 * alpha2 * pulse})`);
            auraGrad.addColorStop(0.72, `rgba(255, 122, 0, ${0.15 * alpha2})`);
            auraGrad.addColorStop(1, 'rgba(2, 2, 5, 0)');
            ctx.fillStyle = auraGrad;
            ctx.fillRect(0, 0, w, h);

            ctx.save();
            ctx.translate(cx, cy);
            for (let b = 0; b < 14; b++) {
              const angle = (b / 14) * Math.PI * 2 + t * 0.11;
              const rayLen = minDim * (0.58 + (b % 3) * 0.12);
              const raySpread = minDim * (0.048 + (b % 2) * 0.024);
              ctx.save();
              ctx.rotate(angle);
              const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
              rayGrad.addColorStop(
                0,
                b % 2 === 0
                  ? `rgba(255, 42, 133, ${0.24 * alpha2 * pulse})`
                  : `rgba(229, 9, 20, ${0.2 * alpha2 * pulse})`
              );
              rayGrad.addColorStop(
                0.5,
                b % 3 === 0 ? `rgba(255, 122, 0, ${0.11 * alpha2})` : `rgba(255, 184, 0, ${0.08 * alpha2})`
              );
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

            // Golden-crimson orbital ember sparks
            for (let s = 0; s < 24; s++) {
              const orbitT = t * 0.55 + s * 0.72;
              const radius = minDim * (0.18 + ((s * 37) % 100) * 0.0042);
              const sx = Math.cos(orbitT + s) * radius * 1.35;
              const sy = Math.sin(orbitT * 0.85 + s * 1.4) * radius * 0.72;
              const sparkR = Math.max(1.2, (1.5 + (s % 3) * 0.9) * dpr);
              ctx.fillStyle =
                s % 3 === 0
                  ? `rgba(251, 191, 36, ${0.72 * alpha2})`
                  : `rgba(255, 30, 86, ${0.65 * alpha2})`;
              ctx.beginPath();
              ctx.arc(sx, sy, sparkR, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          ctx.globalCompositeOperation = 'source-over';
        }
      }

      if (t < 11.0) {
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

  // Smooth 3-Phase 11.0s Flagship Cinema Timeline (Zoom forward & seamless cross-fade at 8.8s -> 11.0s)
  let logoOpacity = 0;
  let logoScale = 0.84;
  let logoTiltY = 0;
  let overlayOpacity = 1;

  if (elapsedSec < 2.6) {
    // Phase 1 (0.0s - 2.6s): Lens flare ignition -> emblem emergence
    const emerge = Math.max(0, Math.min(1, (elapsedSec - 0.15) / 1.4));
    const eased = 1 - Math.pow(1 - emerge, 3);
    logoOpacity = 0.16 + eased * 0.84;
    logoScale = 0.82 + eased * 0.1;
    logoTiltY = (1 - eased) * -9;
  } else if (elapsedSec < 8.8) {
    // Phase 2 (2.6s - 8.8s): 3D Official Emblem floating showcase + Original Presentation caption
    const p2 = (elapsedSec - 2.6) / 6.2;
    const smooth2 = 1 - Math.pow(1 - p2, 2);
    logoOpacity = 1;
    logoScale = 0.92 + smooth2 * 0.14;
    logoTiltY = Math.sin(p2 * Math.PI * 1.5) * 4.5;
  } else {
    // Phase 3 (8.8s - 11.0s): Emblem zooms forward toward camera & cross-fades cleanly into video
    const p3 = Math.min(1, (elapsedSec - 8.8) / 2.2);
    const easedZoom = 1 - Math.pow(1 - p3, 2);
    logoScale = 1.06 + easedZoom * 2.2;
    logoOpacity = Math.max(0, 1 - p3 * 1.06);
    const fadeP = Math.max(0, Math.min(1, (elapsedSec - 9.2) / 1.8));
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

      {/* Canvas 60fps Volumetric Light Engine */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full block"
      />

      {/* Single Official Transparent Logo (ZERO duplicate HTML PRIME text, ZERO vertical color stripes, 0ms GPU mixBlendMode screen fallback) */}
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
                'url(#asiaflix-remove-black) drop-shadow(0 0 14px rgba(255,42,133,0.7))',
            }}
            className="object-contain block"
          />
          {elapsedSec >= 2.4 && elapsedSec < 8.8 && (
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
                  animation: 'afpIntroBeamSweep 2.3s ease-in-out infinite',
                }}
                className="absolute inset-y-0 -left-1/3 w-[65%]"
              />
            </div>
          )}
        </div>
        {elapsedSec >= 3.2 && elapsedSec < 8.9 && (
          <p
            style={{
              opacity: Math.min(1, (elapsedSec - 3.2) / 0.8),
            }}
            className="mt-4 text-[9.5px] sm:text-[11px] font-black uppercase tracking-[0.38em] text-amber-200/85 drop-shadow-[0_2px_10px_rgba(229,9,20,0.65)] text-center"
          >
            ASIAFLIX PRIME ORIGINAL PRESENTATION
          </p>
        )}
      </div>
        );
      })()}

      {/* Sleek Glass Skip Intro Pill after 1.5s */}
      {elapsedSec >= 1.5 && (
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
            background: 'rgba(255, 255, 255, 0.08)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            fontSize: '11px',
          }}
          className="px-3.5 py-1.5 rounded-full text-white/90 hover:text-white hover:bg-white/15 font-bold tracking-wide transition-all cursor-pointer"
        >
          Skip Intro ⏭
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

