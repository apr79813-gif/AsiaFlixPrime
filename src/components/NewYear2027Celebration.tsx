import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, RotateCcw } from 'lucide-react';

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  exploded: boolean;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  gravity: number;
  prevX: number;
  prevY: number;
}

const FIREWORK_PALETTES = [
  ['#fde68a', '#fbbf24', '#f59e0b'], // Golden Amber
  ['#e9d5ff', '#c084fc', '#a855f7'], // Neon Purple
  ['#bfdbfe', '#60a5fa', '#38bdf8'], // Sapphire Blue
  ['#fecdd3', '#fb7185', '#f43f5e'], // Crimson Rose
  ['#fef9c3', '#facc15', '#c084fc'], // Gold & Violet Royal
];

const SPLASH_BALLOONS = [
  { left: '4%', size: 50, dur: '7.2s', delay: '-2.2s', grad: 'radial-gradient(circle at 32% 28%, #fff7d6 0%, #fbbf24 38%, #92400e 100%)' },
  { left: '11%', size: 42, dur: '7.8s', delay: '-4.0s', grad: 'radial-gradient(circle at 32% 28%, #f3e8ff 0%, #a855f7 42%, #4c1d95 100%)' },
  { left: '19%', size: 44, dur: '7.4s', delay: '-1.5s', grad: 'radial-gradient(circle at 32% 28%, #dbeafe 0%, #3b82f6 44%, #1e3a8a 100%)' },
  { left: '29%', size: 38, dur: '8.0s', delay: '-3.1s', grad: 'radial-gradient(circle at 32% 28%, #fef3c7 0%, #d97706 46%, #78350f 100%)' },
  { left: '68%', size: 40, dur: '7.6s', delay: '-3.4s', grad: 'radial-gradient(circle at 32% 28%, #fce7f3 0%, #ec4899 44%, #831843 100%)' },
  { left: '76%', size: 46, dur: '7.0s', delay: '-1.8s', grad: 'radial-gradient(circle at 32% 28%, #fff7d6 0%, #f59e0b 40%, #92400e 100%)' },
  { left: '84%', size: 42, dur: '7.5s', delay: '-4.3s', grad: 'radial-gradient(circle at 32% 28%, #ede9fe 0%, #8b5cf6 44%, #3b0764 100%)' },
  { left: '91%', size: 52, dur: '7.1s', delay: '-2.6s', grad: 'radial-gradient(circle at 32% 28%, #fef9c3 0%, #eab308 38%, #713f12 100%)' },
  { left: '42%', size: 34, dur: '8.2s', delay: '-0.4s', grad: 'radial-gradient(circle at 32% 28%, #e0f2fe 0%, #38bdf8 44%, #0c4a6e 100%)' },
  { left: '57%', size: 36, dur: '7.7s', delay: '-0.9s', grad: 'radial-gradient(circle at 32% 28%, #f5d0fe 0%, #c084fc 44%, #581c87 100%)' },
] as const;

const GLITTER_STRANDS = [
  { left: '4%', dur: '3.6s', delay: '0s', h: 140, color: 'rgba(253,230,138,0.85)' },
  { left: '11%', dur: '4.1s', delay: '0.9s', h: 180, color: 'rgba(226,232,240,0.75)' },
  { left: '19%', dur: '3.8s', delay: '1.7s', h: 120, color: 'rgba(251,191,36,0.8)' },
  { left: '29%', dur: '4.4s', delay: '0.4s', h: 160, color: 'rgba(216,180,254,0.75)' },
  { left: '41%', dur: '3.9s', delay: '1.2s', h: 130, color: 'rgba(253,230,138,0.72)' },
  { left: '58%', dur: '4.2s', delay: '0.7s', h: 150, color: 'rgba(226,232,240,0.78)' },
  { left: '70%', dur: '3.7s', delay: '1.5s', h: 170, color: 'rgba(251,191,36,0.82)' },
  { left: '81%', dur: '4.0s', delay: '0.3s', h: 135, color: 'rgba(216,180,254,0.78)' },
  { left: '89%', dur: '3.5s', delay: '1.1s', h: 165, color: 'rgba(253,230,138,0.85)' },
  { left: '96%', dur: '4.3s', delay: '0.6s', h: 125, color: 'rgba(226,232,240,0.75)' },
] as const;

const TWINKLE_STARS = [
  { left: '8%', top: '14%', s: 3, dur: '2.4s', delay: '0s', c: '#fde68a' },
  { left: '16%', top: '28%', s: 2, dur: '3.1s', delay: '0.7s', c: '#ffffff' },
  { left: '27%', top: '11%', s: 3, dur: '2.7s', delay: '1.3s', c: '#e9d5ff' },
  { left: '38%', top: '22%', s: 2, dur: '2.2s', delay: '0.4s', c: '#fde68a' },
  { left: '51%', top: '9%', s: 3, dur: '3.0s', delay: '1.1s', c: '#ffffff' },
  { left: '63%', top: '18%', s: 2, dur: '2.5s', delay: '0.6s', c: '#c084fc' },
  { left: '76%', top: '12%', s: 3, dur: '2.9s', delay: '1.5s', c: '#fde68a' },
  { left: '86%', top: '24%', s: 2, dur: '2.3s', delay: '0.2s', c: '#ffffff' },
  { left: '93%', top: '15%', s: 3, dur: '3.2s', delay: '0.9s', c: '#e9d5ff' },
  { left: '12%', top: '68%', s: 2, dur: '2.6s', delay: '1.2s', c: '#fde68a' },
  { left: '88%', top: '64%', s: 2, dur: '2.8s', delay: '0.5s', c: '#fbbf24' },
  { left: '44%', top: '76%', s: 2, dur: '3.1s', delay: '0.8s', c: '#ffffff' },
] as const;

const HOME_CONFETTI = [
  { left: '6%', w: 6, h: 10, dur: '7.8s', delay: '0s', bg: '#fbbf24' },
  { left: '16%', w: 5, h: 9, dur: '9.1s', delay: '1.4s', bg: '#c084fc' },
  { left: '28%', w: 6, h: 8, dur: '8.4s', delay: '0.6s', bg: '#fde68a' },
  { left: '41%', w: 5, h: 10, dur: '9.6s', delay: '2.2s', bg: '#e9d5ff' },
  { left: '54%', w: 6, h: 9, dur: '8.2s', delay: '1.1s', bg: '#f59e0b' },
  { left: '67%', w: 5, h: 10, dur: '9.4s', delay: '0.4s', bg: '#fde68a' },
  { left: '79%', w: 6, h: 8, dur: '8.7s', delay: '1.9s', bg: '#a855f7' },
  { left: '91%', w: 5, h: 10, dur: '7.9s', delay: '0.9s', bg: '#fbbf24' },
] as const;

const MetallicBalloon: React.FC<{
  size: number;
  gradient: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ size, gradient, className = '', style }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none select-none flex flex-col items-center ${className}`}
    style={style}
  >
    <div
      className="relative rounded-[50%_50%_46%_46%/56%_56%_44%_44%] shadow-[inset_-6px_-10px_18px_rgba(0,0,0,0.38),0_12px_28px_rgba(0,0,0,0.35)]"
      style={{
        width: `${size}px`,
        height: `${Math.round(size * 1.24)}px`,
        backgroundImage: gradient,
      }}
    >
      {/* Glossy specular oval highlight */}
      <span
        className="absolute rounded-full bg-white/55 blur-[1px]"
        style={{
          top: '14%',
          left: '20%',
          width: `${Math.max(6, Math.round(size * 0.22))}px`,
          height: `${Math.max(10, Math.round(size * 0.34))}px`,
          transform: 'rotate(-24deg)',
        }}
      />
      <span
        className="absolute rounded-full bg-white/75"
        style={{
          top: '16%',
          left: '26%',
          width: `${Math.max(3, Math.round(size * 0.08))}px`,
          height: `${Math.max(3, Math.round(size * 0.08))}px`,
        }}
      />
    </div>
    {/* Tied balloon knot */}
    <span
      className="w-2 h-1.5 -mt-0.5 rounded-b-sm opacity-90"
      style={{ backgroundImage: gradient }}
    />
    {/* Delicate curling metallic string */}
    <svg
      width="16"
      height="42"
      viewBox="0 0 16 42"
      fill="none"
      className="opacity-55 -mt-px"
    >
      <path
        d="M8 0 C13 10, 3 20, 9 30 C13 36, 6 40, 8 42"
        stroke="rgba(253,230,138,0.85)"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  </div>
);

interface NewYear2027SplashProps {
  onComplete: () => void;
  paused?: boolean;
  isOwnerPreview?: boolean;
}

export const NewYear2027Splash: React.FC<NewYear2027SplashProps> = ({
  onComplete,
  paused = false,
  isOwnerPreview = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const doneRef = useRef(false);

  const handleDismiss = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 520);
  };

  // Auto-fade smoothly after ~5 seconds
  useEffect(() => {
    if (paused) return;
    const fadeTimer = window.setTimeout(() => {
      handleDismiss();
    }, 4500);
    return () => window.clearTimeout(fadeTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  // Lightweight 60fps HTML5 Canvas Fireworks Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let lastLaunchMs = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const rockets: FireworkRocket[] = [];
    const sparks: FireworkSpark[] = [];
    const maxSparks = width < 768 ? 240 : 460;

    const spawnBurst = (cx: number, cy: number, palette: string[], initialSpread = 0) => {
      const count = width < 768 ? 36 : 56;
      for (let i = 0; i < count; i++) {
        if (sparks.length >= maxSparks) sparks.shift();
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 2.6 + Math.random() * 5.8;
        const sx = cx + Math.cos(angle) * initialSpread * (0.4 + Math.random() * 0.8);
        const sy = cy + Math.sin(angle) * initialSpread * (0.4 + Math.random() * 0.8);
        sparks.push({
          x: sx,
          y: sy,
          prevX: sx - Math.cos(angle) * 10,
          prevY: sy - Math.sin(angle) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.8 + Math.random() * 2.2,
          color: palette[i % palette.length],
          gravity: 0.04 + Math.random() * 0.025,
        });
      }
    };

    const launchRocket = (xOverride?: number, targetYOverride?: number) => {
      const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
      const startX = xOverride ?? width * (0.12 + Math.random() * 0.76);
      const targetY = targetYOverride ?? height * (0.14 + Math.random() * 0.34);
      rockets.push({
        x: startX,
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(9.5 + Math.random() * 4.5),
        targetY,
        color: palette[1],
        exploded: false,
      });
    };

    // Immediate opening grand salvo (pre-expanded so frame 1 glows with full blooms!)
    spawnBurst(width * 0.22, height * 0.25, FIREWORK_PALETTES[0], 34);
    spawnBurst(width * 0.78, height * 0.23, FIREWORK_PALETTES[1], 32);
    spawnBurst(width * 0.36, height * 0.19, FIREWORK_PALETTES[2], 22);
    spawnBurst(width * 0.65, height * 0.31, FIREWORK_PALETTES[3], 24);
    launchRocket(width * 0.5, height * 0.18);

    const frame = (ts: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      // Fade trails transparently so the cosmic midnight blue & purple gradient shines through
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.fillRect(0, 0, width, height);

      if (ts - lastLaunchMs > (width < 768 ? 480 : 340)) {
        launchRocket();
        if (Math.random() > 0.45) launchRocket();
        lastLaunchMs = ts;
      }

      ctx.globalCompositeOperation = 'lighter';

      // Rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        const prevY = r.y;
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.08;

        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.x - r.vx, prevY);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();

        if (r.y <= r.targetY || r.vy >= -0.8) {
          const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
          spawnBurst(r.x, r.y, palette);
          rockets.splice(i, 1);
        }
      }

      // Sparks with fading trails
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.prevX = s.x;
        s.prevY = s.y;
        s.vx *= 0.975;
        s.vy = s.vy * 0.975 + s.gravity;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = s.alpha;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.prevX, s.prevY);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [paused]);

  if (paused) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to 2027 Celebration"
      data-testid="ny2027-splash"
      className={`fixed inset-0 z-[100050] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 38%, rgba(124, 58, 237, 0.36) 0%, rgba(23, 37, 84, 0.72) 42%, #050614 82%)',
        backgroundColor: '#050614',
      }}
    >
      {/* Royal cosmic purple & gold corner auras */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-45"
        style={{ background: 'radial-gradient(circle, #7e22ce 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-40"
        style={{ background: 'radial-gradient(circle, #d97706 0%, transparent 70%)' }}
      />

      {/* Live 60fps Fireworks Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="ny2027-fireworks-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* Vertical Cascading Silver/Gold Glitter Curtains */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {GLITTER_STRANDS.map((strand, i) => (
          <span
            key={`glitter-${i}`}
            className="ny27-glitter-fall absolute top-0 w-[2px] rounded-full"
            style={{
              left: strand.left,
              height: `${strand.h}px`,
              animationDuration: strand.dur,
              animationDelay: strand.delay,
              backgroundImage: `linear-gradient(180deg, transparent 0%, ${strand.color} 55%, #ffffff 100%)`,
              boxShadow: `0 0 8px ${strand.color}`,
            }}
          />
        ))}
      </div>

      {/* Twinkling Cosmic Stars */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {TWINKLE_STARS.map((st, i) => (
          <span
            key={`star-${i}`}
            className="ny27-star-twinkle absolute rounded-full"
            style={{
              left: st.left,
              top: st.top,
              width: `${st.s}px`,
              height: `${st.s}px`,
              backgroundColor: st.c,
              boxShadow: `0 0 8px ${st.c}`,
              animationDuration: st.dur,
              animationDelay: st.delay,
            }}
          />
        ))}
      </div>

      {/* Floating Glossy 3D Metallic Balloons */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {SPLASH_BALLOONS.map((b, i) => (
          <MetallicBalloon
            key={`ny27-bal-${i}`}
            size={b.size}
            gradient={b.grad}
            className="ny27-balloon-rise absolute -bottom-28"
            style={{
              left: b.left,
              animationDuration: b.dur,
              animationDelay: b.delay,
            }}
          />
        ))}
      </div>

      {/* Centerpiece Celebration Typography */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-2xl">
        {isOwnerPreview && (
          <span className="mb-3 px-3 py-1 rounded-full bg-purple-500/25 border border-amber-300/45 text-[10px] font-black uppercase tracking-[0.2em] text-amber-200">
            Owner Preview Mode
          </span>
        )}
        <p
          className="font-ny27-cursive text-5xl sm:text-7xl md:text-[5.25rem] leading-none text-amber-100 select-none"
          style={{
            textShadow:
              '0 0 18px rgba(251, 191, 36, 0.8), 0 0 42px rgba(168, 85, 247, 0.78), 0 4px 18px rgba(0, 0, 0, 0.85)',
          }}
        >
          Happy New Year
        </p>

        <h1
          className="ny27-gold-shimmer font-cinema-display font-black tracking-[0.06em] leading-[0.95] mt-1 sm:mt-2 select-none tabular-nums"
          style={{ fontSize: 'clamp(4.75rem, 17vw, 10rem)' }}
        >
          2027
        </h1>

        <p className="mt-3 sm:mt-4 text-xs sm:text-sm md:text-base font-extrabold tracking-[0.22em] uppercase text-purple-100/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          AsiaFlix Prime &bull; Welcome to 2027
        </p>
      </div>

      {/* Instant Enter CTA */}
      <div className="relative z-10 mt-10 sm:mt-12">
        <button
          type="button"
          onClick={handleDismiss}
          className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-[#120b24] font-black text-sm sm:text-base tracking-wide shadow-[0_0_32px_rgba(251,191,36,0.55),0_10px_28px_rgba(124,58,237,0.45)] hover:scale-105 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
        >
          <span>Enter AsiaFlix 2027</span>
          <Sparkles className="w-4 h-4 transition-transform group-hover:rotate-12" />
        </button>
      </div>
    </div>
  );
};

/** Delicate glowing gold & purple fairy-light garland mounted inside header top edge */
export const NewYear2027FairyGarland: React.FC = () => {
  const bulbs = Array.from({ length: 18 }).map((_, i) => ({
    x: `${(i / 17) * 100}%`,
    isGold: i % 2 === 0,
    drop: i % 3 === 0 ? 5 : i % 3 === 1 ? 8 : 6,
  }));

  return (
    <div
      aria-hidden="true"
      data-testid="ny2027-fairy-garland"
      className="pointer-events-none absolute top-0 left-0 right-0 h-4 overflow-hidden z-20"
    >
      {/* Thin glowing gold wire */}
      <div className="absolute top-[2px] left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />
      <div className="relative w-full h-full">
        {bulbs.map((b, i) => (
          <span
            key={`bulb-${i}`}
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
            style={{ left: b.x }}
          >
            <span className="w-[1px] bg-amber-200/35" style={{ height: `${b.drop}px` }} />
            <span
              className={`w-[5px] h-[5px] rounded-full ${
                b.isGold ? 'ny27-fairy-gold bg-amber-300' : 'ny27-fairy-purple bg-purple-400'
              }`}
              style={{
                boxShadow: b.isGold
                  ? '0 0 8px 2px rgba(251,191,36,0.9)'
                  : '0 0 8px 2px rgba(192,132,252,0.9)',
              }}
            />
          </span>
        ))}
      </div>
    </div>
  );
};

/** Sleek glowing gold 2027 pill badge placed next to AsiaFlix PRIME logo */
export const NewYear2027LogoBadge: React.FC = () => (
  <span
    data-testid="ny2027-logo-badge"
    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500/25 via-purple-600/30 to-amber-400/25 border border-amber-300/65 text-[8px] sm:text-[9px] font-black tracking-wider text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.4)] whitespace-nowrap shrink-0 tabular-nums"
  >
    2027 <span aria-hidden="true">✨</span>
  </span>
);

/** Subtle floating edge balloons + falling gold confetti behind all modals on Home */
export const NewYear2027HomeAtmosphere: React.FC<{ paused?: boolean }> = ({ paused = false }) => {
  if (paused) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="ny2027-home-atmosphere"
      className="pointer-events-none fixed inset-0 z-[25] overflow-hidden"
    >
      {/* Top-left edge glossy balloons */}
      <div className="hidden sm:flex items-start gap-2 absolute top-28 left-2 opacity-80">
        <MetallicBalloon
          size={36}
          gradient="radial-gradient(circle at 32% 28%, #fff7d6 0%, #fbbf24 40%, #92400e 100%)"
          className="ny27-balloon-sway"
        />
        <MetallicBalloon
          size={28}
          gradient="radial-gradient(circle at 32% 28%, #f3e8ff 0%, #a855f7 44%, #4c1d95 100%)"
          className="ny27-balloon-sway mt-6"
          style={{ animationDelay: '1.1s' }}
        />
      </div>

      {/* Top-right edge glossy balloons */}
      <div className="hidden sm:flex items-start gap-2 absolute top-28 right-2 opacity-80">
        <MetallicBalloon
          size={28}
          gradient="radial-gradient(circle at 32% 28%, #dbeafe 0%, #3b82f6 44%, #1e3a8a 100%)"
          className="ny27-balloon-sway mt-5"
          style={{ animationDelay: '0.6s' }}
        />
        <MetallicBalloon
          size={36}
          gradient="radial-gradient(circle at 32% 28%, #fef9c3 0%, #f59e0b 40%, #78350f 100%)"
          className="ny27-balloon-sway"
          style={{ animationDelay: '1.8s' }}
        />
      </div>

      {/* Gentle falling gold/purple confetti */}
      {HOME_CONFETTI.map((c, idx) => (
        <span
          key={`confetti-${idx}`}
          className="ny27-confetti-fall absolute -top-6 rounded-[2px] opacity-80"
          style={{
            left: c.left,
            width: `${c.w}px`,
            height: `${c.h}px`,
            backgroundColor: c.bg,
            boxShadow: `0 0 6px ${c.bg}88`,
            animationDuration: c.dur,
            animationDelay: c.delay,
          }}
        />
      ))}

      {/* Subtle twinkling cosmic stars */}
      {TWINKLE_STARS.slice(0, 6).map((st, idx) => (
        <span
          key={`home-star-${idx}`}
          className="ny27-star-twinkle absolute rounded-full"
          style={{
            left: st.left,
            top: st.top,
            width: `${st.s}px`,
            height: `${st.s}px`,
            backgroundColor: st.c,
            boxShadow: `0 0 8px ${st.c}`,
            animationDuration: st.dur,
            animationDelay: st.delay,
          }}
        />
      ))}
    </div>
  );
};

interface NewYear2027CelebrationCardProps {
  onReplayFireworks: () => void;
  onDismiss: () => void;
  isOwnerPreview?: boolean;
  className?: string;
}

/** Rich glassmorphic Midnight Purple & Gold 2027 Celebration Card replacing the old brown banner */
export const NewYear2027CelebrationCard: React.FC<NewYear2027CelebrationCardProps> = ({
  onReplayFireworks,
  onDismiss,
  isOwnerPreview = false,
  className = '',
}) => (
  <div
    data-testid="ny2027-celebration-card"
    className={`w-full px-3 sm:px-6 max-w-[1440px] mx-auto ${className}`}
  >
    <div className="ny27-border-sweep relative p-[1.5px] rounded-2xl shadow-[0_14px_40px_rgba(88,28,135,0.45),0_0_24px_rgba(251,191,36,0.2)]">
      <div
        className="relative overflow-hidden flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 sm:px-5 py-3 sm:py-3.5 rounded-[14.5px] backdrop-blur-xl"
        style={{
          background:
            'linear-gradient(125deg, rgba(16, 12, 42, 0.95) 0%, rgba(46, 16, 101, 0.92) 52%, rgba(15, 23, 58, 0.95) 100%)',
        }}
      >
        {/* Subtle cosmic radial highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full blur-2xl opacity-40"
          style={{ background: 'radial-gradient(circle, #fbbf24 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -right-10 w-48 h-48 rounded-full blur-2xl opacity-40"
          style={{ background: 'radial-gradient(circle, #a855f7 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/18 to-transparent animate-festival-sheen" />
        </div>

        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center bg-gradient-to-br from-amber-400/25 via-purple-600/35 to-indigo-700/35 border border-amber-300/45 shadow-[0_0_20px_rgba(251,191,36,0.35)]">
            <span className="text-lg leading-none select-none" aria-hidden="true">
              🎉
            </span>
          </div>
          <div className="min-w-0 flex flex-col leading-tight">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] sm:text-xs font-black tracking-[0.16em] text-amber-300 truncate">
                HAPPY NEW YEAR 2027 &bull; ASIAFLIX PRIME
              </span>
              {isOwnerPreview && (
                <span className="text-[9px] font-black text-purple-200 border border-purple-400/50 bg-purple-500/25 px-1.5 py-0.5 rounded shrink-0">
                  PREVIEW
                </span>
              )}
            </div>
            <span className="text-xs sm:text-sm font-bold text-white/95 truncate mt-0.5">
              Welcome to 2027 — celebrate with fresh 1080p premieres &amp; exclusive drops
            </span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={onReplayFireworks}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500/25 to-purple-500/30 hover:from-amber-400/40 hover:to-purple-500/45 border border-amber-300/55 text-amber-100 hover:text-white text-[11px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer transition-all shadow-[0_0_14px_rgba(251,191,36,0.22)]"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Replay Fireworks 🎆</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close 2027 celebration banner"
            className="w-7 h-7 rounded-full flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.18] text-zinc-200 hover:text-white border border-white/15 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  </div>
);

interface NewYear2027CountdownPillProps {
  countdownText: string;
  className?: string;
}

/** Sleek compact pre-midnight IST countdown pill (never says "Happy New Year" early!) */
export const NewYear2027CountdownPill: React.FC<NewYear2027CountdownPillProps> = ({
  countdownText,
  className = '',
}) => (
  <div
    data-testid="ny2027-countdown-pill"
    className={`w-full px-3 sm:px-6 max-w-[1440px] mx-auto flex justify-center sm:justify-start ${className}`}
  >
    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#130e2a]/90 via-[#1f1344]/90 to-[#111834]/90 border border-amber-300/35 shadow-[0_6px_22px_rgba(15,10,40,0.55),0_0_14px_rgba(168,85,247,0.22)]">
      <span className="text-xs font-extrabold text-amber-200 whitespace-nowrap">
        ✨ 2027 Countdown
      </span>
      <span aria-hidden="true" className="text-amber-300/60">
        &bull;
      </span>
      <span className="font-mono tabular-nums text-xs font-black text-white tracking-wider">
        {countdownText}
      </span>
    </div>
  </div>
);
