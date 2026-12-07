import React, { useEffect, useRef, useState } from 'react';

export const OFFICIAL_WATERMARK_LOGO_URL = '/logo-watermark.png';
export const FALLBACK_PWA_LOGO_URL = '/pwa-512x512.png';
export const FALLBACK_RAW_LOGO_URL =
  'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';

export const CLEAN_LOGO_STORAGE_KEY = 'asiaflix_clean_logo_v8';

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
            // Strip ALL black/dark pixels (max(r,g,b) < 85) both outside sphere & inside center triangle cutout
            if (maxC < 85) {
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
          } else if (allowFallbackUrl && candidate !== FALLBACK_PWA_LOGO_URL && candidate !== FALLBACK_RAW_LOGO_URL) {
            attemptLoad(FALLBACK_PWA_LOGO_URL, false, true);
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
        } else if (allowFallbackUrl && candidate !== FALLBACK_PWA_LOGO_URL && candidate !== FALLBACK_RAW_LOGO_URL) {
          attemptLoad(FALLBACK_PWA_LOGO_URL, false, true);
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

interface AsiaFlixVectorLogoProps {
  size?: number;
  compact?: boolean;
  variant?: 'icon' | 'vertical';
  animated?: boolean;
  className?: string;
}

export const AsiaFlixVectorLogo: React.FC<AsiaFlixVectorLogoProps> = ({
  size = 36,
  compact = false,
  variant = 'icon',
  animated = true,
  className = '',
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const dim = compact ? 28 : size;
  const transparentLogoUrl = useTransparentLogo(OFFICIAL_WATERMARK_LOGO_URL);
  const [imgFailed, setImgFailed] = useState(false);

  // Exact 3D Swirling Ribbon Sphere SVG (3 overlapping 3D ribbons around a TRUE transparent rounded-triangle center cutout)
  const sphereSvg = (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        background: 'transparent',
        filter: 'drop-shadow(0 5px 14px rgba(244, 63, 94, 0.45))',
      }}
      className={`select-none shrink-0 overflow-visible ${animated ? 'afp-sphere-spin-sheen' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <mask id={`afp-tri-cutout-${uid}`}>
          <rect width="120" height="120" fill="black" />
          <circle cx="60" cy="60" r="52" fill="white" />
          {/* Rounded-triangle center cutout — black in mask makes center 100% transparent */}
          <path
            d="M45.5 38.5C45.5 34.4 50.0 31.8 53.5 34.0L83.2 52.8C86.6 54.9 86.6 59.9 83.2 62.0L53.5 80.8C50.0 83.0 45.5 80.4 45.5 76.3V38.5Z"
            fill="black"
          />
        </mask>
        <linearGradient id={`afp-rib-orange-${uid}`} x1="22" y1="8" x2="104" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7A00" />
          <stop offset="48%" stopColor="#FF5500" />
          <stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
        <linearGradient id={`afp-rib-crimson-${uid}`} x1="8" y1="24" x2="86" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF5500" />
          <stop offset="52%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#9D0B3C" />
        </linearGradient>
        <linearGradient id={`afp-rib-magenta-${uid}`} x1="112" y1="36" x2="26" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="55%" stopColor="#D946EF" />
          <stop offset="100%" stopColor="#A21CAF" />
        </linearGradient>
        <linearGradient id={`afp-rib-shadow-${uid}`} x1="18" y1="86" x2="72" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B0419" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#3B0419" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g mask={`url(#afp-tri-cutout-${uid})`}>
        {/* Ribbon 1 (Crimson left/core base swirl) */}
        <circle cx="60" cy="60" r="53" fill={`url(#afp-rib-crimson-${uid})`} />

        {/* Ribbon 2 (Orange top-right 3D overlapping arc) */}
        <path
          d="M52 4C86 4 114 28 116 62C102 44 82 36 58 34C44 33 38 18 52 4Z"
          fill={`url(#afp-rib-orange-${uid})`}
        />
        <path
          d="M12 46C18 18 42 5 64 8C48 22 44 46 47 78C31 82 14 68 12 46Z"
          fill={`url(#afp-rib-orange-${uid})`}
          opacity="0.88"
        />

        {/* Ribbon 3 (Magenta bottom-right sweeping curl) */}
        <path
          d="M114 48C118 82 94 114 56 115C32 115 15 98 11 76C29 90 54 88 76 74C96 61 106 54 114 48Z"
          fill={`url(#afp-rib-magenta-${uid})`}
        />

        {/* 3D ribbon crease fold shadow */}
        <path
          d="M16 74C24 92 48 96 72 80C54 85 34 80 20 64Z"
          fill={`url(#afp-rib-shadow-${uid})`}
        />

        {/* Subtle glossy highlight along top curve */}
        <ellipse
          cx="46"
          cy="22"
          rx="20"
          ry="7"
          fill="white"
          fillOpacity="0.22"
          transform="rotate(-24 46 22)"
        />
      </g>
    </svg>
  );

  if (variant === 'vertical') {
    const titleSize = Math.max(10, Math.round(dim * 0.34));
    const primeSize = Math.max(6.5, Math.round(dim * 0.165));
    const verticalWidth = Math.max(46, Math.round(dim * 1.45));
    return (
      <div
        className={`inline-flex flex-col items-center justify-center bg-transparent select-none ${
          animated ? 'afp-logo-float-glow' : ''
        } ${className}`}
        style={{ background: 'transparent' }}
      >
        <style>{`
          @keyframes afpFloatGlow {
            0%, 100% {
              transform: translateY(-2.5px) scale(1);
              filter: drop-shadow(0 4px 14px rgba(244, 63, 94, 0.45));
            }
            50% {
              transform: translateY(2.5px) scale(1.03);
              filter: drop-shadow(0 6px 20px rgba(255, 85, 0, 0.62));
            }
          }
          .afp-logo-float-glow {
            animation: afpFloatGlow 3.6s ease-in-out infinite;
          }
        `}</style>
        {!imgFailed && transparentLogoUrl ? (
          <img
            src={transparentLogoUrl}
            alt="AsiaFlix Prime"
            onError={() => setImgFailed(true)}
            style={{ width: `${verticalWidth}px`, height: 'auto', background: 'transparent' }}
            className="object-contain select-none pointer-events-none"
          />
        ) : (
          <>
            {sphereSvg}
            <span
              style={{
                fontSize: `${titleSize}px`,
                lineHeight: 1.04,
                textShadow: '0 2px 8px rgba(0, 0, 0, 0.92), 0 0 12px rgba(0, 0, 0, 0.65)',
              }}
              className="mt-0.5 font-black tracking-tight text-white whitespace-nowrap"
            >
              AsiaFlix
            </span>
            <div className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap">
              <span
                style={{ width: `${Math.max(8, Math.round(dim * 0.24))}px` }}
                className="h-[1.5px] rounded-full bg-gradient-to-r from-transparent to-[#ff1e56]"
              />
              <span
                style={{
                  fontSize: `${primeSize}px`,
                  letterSpacing: '0.24em',
                  textShadow: '0 1px 6px rgba(0, 0, 0, 0.95)',
                }}
                className="font-black text-[#ff2a5f] uppercase leading-none"
              >
                PRIME
              </span>
              <span
                style={{ width: `${Math.max(8, Math.round(dim * 0.24))}px` }}
                className="h-[1.5px] rounded-full bg-gradient-to-l from-transparent to-[#ff1e56]"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center bg-transparent ${
        animated ? 'afp-logo-float-glow' : ''
      } ${className}`}
      style={{ background: 'transparent' }}
    >
      <style>{`
        @keyframes afpFloatGlow {
          0%, 100% {
            transform: translateY(-2px) scale(1);
            filter: drop-shadow(0 4px 12px rgba(244, 63, 94, 0.42));
          }
          50% {
            transform: translateY(2px) scale(1.03);
            filter: drop-shadow(0 6px 18px rgba(255, 85, 0, 0.58));
          }
        }
        .afp-logo-float-glow {
          animation: afpFloatGlow 3.6s ease-in-out infinite;
        }
      `}</style>
      {sphereSvg}
    </div>
  );
};

interface AnimatedChannelLogoProps {
  src?: string;
  alt?: string;
}

export const AnimatedChannelLogo: React.FC<AnimatedChannelLogoProps> = ({
  src,
  alt = 'AsiaFlix Prime',
}) => {
  const cleanLogo = useTransparentLogo(src || OFFICIAL_WATERMARK_LOGO_URL);
  const [imgErr, setImgErr] = useState(false);

  return (
    <div
      className="pointer-events-none select-none absolute top-2.5 right-3 sm:top-3 sm:right-4 z-20 bg-transparent border-0 shadow-none"
      style={{ background: 'transparent' }}
      aria-label={alt}
    >
      <style>{`
        @keyframes afpCornerFloatGlow {
          0%, 100% {
            transform: translateY(-2px) scale(1);
            filter: drop-shadow(0 3px 10px rgba(244, 63, 94, 0.45));
          }
          50% {
            transform: translateY(2px) scale(1.03);
            filter: drop-shadow(0 5px 16px rgba(255, 85, 0, 0.62));
          }
        }
        .afp-corner-float-glow {
          animation: afpCornerFloatGlow 3.6s ease-in-out infinite;
        }
      `}</style>
      {!imgErr && cleanLogo ? (
        <img
          src={cleanLogo}
          alt={alt}
          onError={() => setImgErr(true)}
          style={{ background: 'transparent' }}
          className="w-12 sm:w-14 h-auto object-contain select-none afp-corner-float-glow"
        />
      ) : (
        <AsiaFlixVectorLogo variant="vertical" size={34} animated />
      )}
    </div>
  );
};

export interface IntroAudioHandle {
  stop: () => void;
}

/**
 * Synthesizes an 11-second crimson-fire & Dolby cinema WebAudio SFX score
 * (deep sub-bass boom, filtered pink-noise fire crackle/whoosh, metallic riser,
 * and harmonic Maj9 resolution chord — zero speech/TTS).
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
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.35;

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.84, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    const t0 = ctx.currentTime;

    // 1. Sub-bass thump boom (55 Hz -> 28 Hz) at start & mid vortex impact
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(170, t0);
    subFilter.connect(masterGain);

    const triggerSubThump = (startOffset: number, peakGain: number, decaySec: number) => {
      if (!ctx) return;
      const start = t0 + startOffset;
      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(55, start);
      oscSub.frequency.exponentialRampToValueAtTime(28, start + Math.min(0.85, decaySec));

      const oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(82, start);
      oscWarm.frequency.exponentialRampToValueAtTime(36, start + 0.45);

      const gMain = ctx.createGain();
      gMain.gain.setValueAtTime(0.0001, start);
      gMain.gain.linearRampToValueAtTime(peakGain, start + 0.025);
      gMain.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);

      const gWarm = ctx.createGain();
      gWarm.gain.setValueAtTime(0.0001, start);
      gWarm.gain.linearRampToValueAtTime(peakGain * 0.25, start + 0.02);
      gWarm.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

      oscSub.connect(gMain);
      oscWarm.connect(gWarm);
      gMain.connect(subFilter);
      gWarm.connect(subFilter);

      oscSub.start(start);
      oscWarm.start(start);
      oscSub.stop(start + decaySec + 0.06);
      oscWarm.stop(start + 0.5);
    };

    triggerSubThump(0.05, 0.85, 1.1);
    triggerSubThump(5.55, 0.72, 1.0);

    // 2. Filtered pink-noise fire crackle & rising whoosh sweep (0.4s - 8.5s)
    const bufferSec = 8.4;
    const sampleRate = ctx.sampleRate || 44100;
    const frameCount = Math.floor(sampleRate * bufferSec);
    const noiseBuffer = ctx.createBuffer(1, frameCount, sampleRate);
    const channelData = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < frameCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const crackleBoost = Math.random() > 0.9965 ? (Math.random() - 0.5) * 1.4 : 0;
      channelData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045 + crackleBoost));
      b6 = white * 0.115926;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'bandpass';
    fireFilter.Q.value = 1.6;
    fireFilter.frequency.setValueAtTime(320, t0 + 0.4);
    fireFilter.frequency.exponentialRampToValueAtTime(1450, t0 + 5.5);
    fireFilter.frequency.exponentialRampToValueAtTime(2800, t0 + 7.8);
    fireFilter.frequency.exponentialRampToValueAtTime(650, t0 + 8.7);

    const fireGain = ctx.createGain();
    fireGain.gain.setValueAtTime(0.0001, t0 + 0.4);
    fireGain.gain.linearRampToValueAtTime(0.24, t0 + 1.8);
    fireGain.gain.linearRampToValueAtTime(0.3, t0 + 5.6);
    fireGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 8.75);

    noiseSrc.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(masterGain);
    noiseSrc.start(t0 + 0.4);
    noiseSrc.stop(t0 + 8.85);

    // 3. Metallic riser shimmer (4.8s -> 8.2s)
    const riserOsc = ctx.createOscillator();
    riserOsc.type = 'sawtooth';
    riserOsc.frequency.setValueAtTime(130.81, t0 + 4.8);
    riserOsc.frequency.exponentialRampToValueAtTime(523.25, t0 + 8.1);
    const riserFilter = ctx.createBiquadFilter();
    riserFilter.type = 'lowpass';
    riserFilter.frequency.setValueAtTime(420, t0 + 4.8);
    riserFilter.frequency.exponentialRampToValueAtTime(2200, t0 + 8.1);
    const riserGain = ctx.createGain();
    riserGain.gain.setValueAtTime(0.0001, t0 + 4.8);
    riserGain.gain.linearRampToValueAtTime(0.11, t0 + 7.7);
    riserGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 8.35);
    riserOsc.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(masterGain);
    riserOsc.start(t0 + 4.8);
    riserOsc.stop(t0 + 8.4);

    // 4. Warm Maj9 Crystal Chord Finale (5.6s -> 10.95s)
    const chordStart = t0 + 5.6;
    const chordEnd = t0 + 10.95;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, chordStart);
    padBus.gain.linearRampToValueAtTime(0.24, chordStart + 0.85);
    padBus.gain.linearRampToValueAtTime(0.26, t0 + 8.6);
    padBus.gain.exponentialRampToValueAtTime(0.0001, chordEnd);

    const padLowPass = ctx.createBiquadFilter();
    padLowPass.type = 'lowpass';
    padLowPass.Q.value = 1.1;
    padLowPass.frequency.setValueAtTime(680, chordStart);
    padLowPass.frequency.exponentialRampToValueAtTime(1950, t0 + 8.5);
    padLowPass.frequency.linearRampToValueAtTime(980, chordEnd);

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.22;
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.19;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.29;
    const verbDamp = ctx.createBiquadFilter();
    verbDamp.type = 'lowpass';
    verbDamp.frequency.value = 1600;

    padBus.connect(padLowPass);
    padLowPass.connect(masterGain);
    padLowPass.connect(delayL);
    padLowPass.connect(delayR);
    delayL.connect(verbDamp);
    delayR.connect(verbDamp);
    verbDamp.connect(wetGain);
    wetGain.connect(masterGain);

    const maj9Freqs = [261.63, 329.63, 392.0, 493.88, 587.33];
    maj9Freqs.forEach((freq, idx) => {
      if (!ctx) return;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.24 : idx === 4 ? 0.09 : 0.15;

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (idx - 2) * 0.22;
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

    // Sparkle crystal chimes on logo reveal burst (8.1s)
    [523.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
      if (!ctx) return;
      const start = t0 + 8.1 + i * 0.14;
      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, start);
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.0001, start);
      bellGain.gain.linearRampToValueAtTime(0.06 - i * 0.01, start + 0.04);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
      bell.connect(bellGain);
      bellGain.connect(padLowPass);
      bell.start(start);
      bell.stop(start + 1.55);
    });

    const autoCloseId = window.setTimeout(() => {
      if (!stopped && ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 11350);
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
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          window.setTimeout(() => {
            ctx?.close().catch(() => {});
          }, 110);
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

const FLAME_BRAND_CHARS = ['A', 'S', 'I', 'A', 'F', 'L', 'I', 'X', ' ', 'P', 'R', 'I', 'M', 'E'];

export const AsiaFlixCinematicIntro: React.FC<AsiaFlixCinematicIntroProps> = ({
  logoSrc,
  title = 'AsiaFlix Prime',
  episodeTitle = 'HD Stream',
  onComplete,
  onSkip,
}) => {
  const resolvedIntroLogo = useTransparentLogo(logoSrc || OFFICIAL_WATERMARK_LOGO_URL);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const flameCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [elapsedMs, setElapsedMs] = useState<number>(0);

  useEffect(() => {
    const TOTAL_INTRO_MS = 11000;
    const startMs = performance.now();
    let rafId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const hardTimeoutId = window.setTimeout(finish, TOTAL_INTRO_MS + 60);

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

  // Netflix-style crimson/orange/gold flame + vortex canvas simulation across 11s
  useEffect(() => {
    const canvas = flameCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startAt = performance.now();
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect?.width || 640));
      const h = Math.max(180, Math.floor(rect?.height || 360));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles = Array.from({ length: 72 }).map((_, i) => ({
      x: Math.random(),
      y: 0.72 + Math.random() * 0.32,
      vx: (Math.random() - 0.5) * 0.0022,
      vy: 0.0025 + Math.random() * 0.0045,
      size: 1.8 + Math.random() * 4.2,
      angle: (i / 72) * Math.PI * 2,
      radius: 0.28 + Math.random() * 0.25,
      hue: i % 3 === 0 ? '#ff1e56' : i % 3 === 1 ? '#ff7a00' : '#ffd166',
      alpha: 0.45 + Math.random() * 0.55,
    }));

    const draw = (now: number) => {
      const elapsed = now - startAt;
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 360;
      const cx = w / 2;
      const cy = h / 2;

      ctx.fillStyle = 'rgba(4, 4, 8, 0.24)';
      ctx.fillRect(0, 0, w, h);

      const isVortexPhase = elapsed >= 5500;
      const burstProgress = elapsed >= 7600 ? Math.min(1, (elapsed - 7600) / 1400) : 0;

      for (const p of particles) {
        if (!isVortexPhase) {
          // Phase 1 (0–5.5s): Rising crimson/orange flame embers
          p.y -= p.vy;
          p.x += p.vx + Math.sin(elapsed * 0.004 + p.angle) * 0.0012;
          if (p.y < -0.05) {
            p.y = 1.05;
            p.x = 0.12 + Math.random() * 0.76;
          }
          const px = p.x * w;
          const py = p.y * h;
          ctx.save();
          ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(elapsed * 0.006 + p.angle));
          ctx.shadowColor = p.hue;
          ctx.shadowBlur = 12;
          ctx.fillStyle = p.hue;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Phase 2 (5.5s–11s): Swirling vortex converging & bursting into AsiaFlix emblem
          p.angle += 0.065;
          const targetR = burstProgress > 0.35 ? 0.04 + burstProgress * 0.52 : Math.max(0.03, p.radius * (1 - (elapsed - 5500) / 2600));
          const rx = cx + Math.cos(p.angle) * targetR * Math.min(w, h);
          const ry = cy + Math.sin(p.angle) * targetR * Math.min(w, h) * 0.68;
          ctx.save();
          ctx.globalAlpha = p.alpha * (1 - burstProgress * 0.55);
          ctx.shadowColor = p.hue;
          ctx.shadowBlur = 16;
          ctx.fillStyle = p.hue;
          ctx.beginPath();
          ctx.arc(rx, ry, p.size * (1 + burstProgress * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (elapsed < 11000) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const progressPct = Math.min(100, Math.max(0, (elapsedMs / 11000) * 100));
  const isVortexReveal = elapsedMs >= 5500;
  const isEmblemBurst = elapsedMs >= 7400;
  const isFadingOut = elapsedMs >= 10500;
  const ignitedCharsCount = Math.min(
    FLAME_BRAND_CHARS.length,
    Math.floor((elapsedMs / 4600) * FLAME_BRAND_CHARS.length) + 1
  );

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute inset-0 z-40 bg-[#040409] flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-500 ${
        isFadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes afpVortexRingSpin {
          0% { transform: rotate(0deg) scale(0.95); }
          100% { transform: rotate(360deg) scale(1.04); }
        }
        @keyframes afpLogoBurstPop {
          0% { opacity: 0; transform: scale(0.45); filter: brightness(2); }
          65% { opacity: 1; transform: scale(1.1); filter: brightness(1.3); }
          100% { opacity: 1; transform: scale(1); filter: brightness(1); }
        }
        @keyframes afpIntroLightSweep {
          0% { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
          35% { opacity: 0.9; }
          100% { transform: translateX(240%) skewX(-24deg); opacity: 0; }
        }
      `}</style>

      {/* Canvas crimson/orange/gold flame particle & vortex engine */}
      <canvas ref={flameCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Radial crimson-gold studio backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isVortexReveal
            ? 'radial-gradient(circle at center, rgba(229,9,20,0.34) 0%, rgba(255,122,0,0.12) 38%, rgba(4,4,9,0.85) 75%)'
            : 'radial-gradient(circle at 50% 65%, rgba(229,9,20,0.28) 0%, rgba(255,30,86,0.12) 35%, rgba(4,4,9,0.88) 72%)',
        }}
      />

      {/* Skip button bottom-right */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSkip();
        }}
        className="absolute bottom-5 right-5 z-50 px-3.5 py-1.5 rounded-full bg-black/65 hover:bg-[#e50914] border border-white/25 text-[11px] font-black text-white transition-colors cursor-pointer backdrop-blur-md shadow-lg"
      >
        Skip Intro
      </button>

      {/* Center Stage: Phase 1 Flame Igniting Wordmark -> Phase 2 3D Swirling Ribbon Sphere Burst */}
      <div className="relative z-20 flex flex-col items-center justify-center px-4 text-center max-w-xl">
        {!isVortexReveal ? (
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-x-1 sm:gap-x-1.5">
              {FLAME_BRAND_CHARS.map((ch, idx) => {
                const isLit = idx < ignitedCharsCount;
                const isPrimeWord = idx >= 9;
                if (ch === ' ') {
                  return <span key={idx} className="w-2 sm:w-3" />;
                }
                return (
                  <span
                    key={idx}
                    className={`text-xl sm:text-3xl md:text-4xl font-black tracking-widest transition-all duration-300 ${
                      isLit
                        ? isPrimeWord
                          ? 'text-amber-300 opacity-100 scale-100 drop-shadow-[0_0_16px_rgba(255,122,0,0.9)]'
                          : 'text-white opacity-100 scale-100 drop-shadow-[0_0_18px_rgba(229,9,20,0.95)]'
                        : 'text-white/10 opacity-20 scale-75'
                    }`}
                  >
                    {ch}
                  </span>
                );
              })}
            </div>
            <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.26em] text-[#ff4d6d] animate-pulse">
              VIP ASIAN CINEMA
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="relative flex items-center justify-center px-6 py-4">
              <div
                aria-hidden="true"
                style={{
                  background: 'conic-gradient(from 0deg, transparent 0deg, #e50914 85deg, #ff1e56 175deg, #ff7a00 245deg, #ffd166 315deg, transparent 360deg)',
                  WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
                  animation: 'afpVortexRingSpin 1.35s linear infinite',
                }}
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-full drop-shadow-[0_0_26px_rgba(229,9,20,0.9)]"
              />
              {isEmblemBurst ? (
                <div
                  style={{ animation: 'afpLogoBurstPop 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                  className="absolute inset-0 flex items-center justify-center bg-transparent"
                >
                  <div className="relative overflow-visible bg-transparent">
                    {resolvedIntroLogo ? (
                      <img
                        src={resolvedIntroLogo}
                        alt="AsiaFlix Prime"
                        style={{ background: 'transparent' }}
                        className="w-28 sm:w-36 h-auto object-contain select-none drop-shadow-[0_0_24px_rgba(244,63,94,0.65)]"
                      />
                    ) : (
                      <AsiaFlixVectorLogo variant="vertical" size={84} animated />
                    )}
                    <div
                      aria-hidden="true"
                      style={{ animation: 'afpIntroLightSweep 1.35s ease-in-out 0.15s 1' }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                    />
                  </div>
                </div>
              ) : (
                <div className="absolute w-14 h-14 rounded-full bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] animate-ping opacity-80" />
              )}
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-zinc-300 truncate max-w-xs sm:max-w-md mt-1">
              {title} • {episodeTitle}
            </p>
          </div>
        )}
      </div>

      {/* Bottom 11-second progress bar */}
      <div className="absolute bottom-1.5 inset-x-6 sm:inset-x-12 z-20 space-y-1">
        <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            style={{ width: `${progressPct.toFixed(1)}%` }}
            className="h-full rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ffd166] transition-[width] duration-75 ease-linear"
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
  const splashLogo = useTransparentLogo(logoUrl || OFFICIAL_WATERMARK_LOGO_URL);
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

          <div className="relative z-10 flex items-center justify-center bg-transparent">
            {splashLogo ? (
              <img
                src={splashLogo}
                alt="AsiaFlix Prime"
                style={{ background: 'transparent' }}
                className="w-28 sm:w-32 h-auto object-contain select-none drop-shadow-[0_0_24px_rgba(244,63,94,0.6)]"
              />
            ) : (
              <AsiaFlixVectorLogo variant="vertical" size={98} animated />
            )}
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
