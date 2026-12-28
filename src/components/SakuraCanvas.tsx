import React, { useEffect, useRef, useState } from 'react';

export type ParticleMode =
  | 'snow'
  | 'sakura'
  | 'embers'
  | 'off'
  | 'seoul_neon'
  | 'rainy_cafe'
  | 'retro_90s'
  | 'festive_snow'
  | 'confetti_gold'
  | 'tricolor_petals'
  | 'holi_gulal'
  | 'diya_sparks'
  | 'emerald_stars';

interface SakuraCanvasProps {
  enabled?: boolean;
  mode?: ParticleMode;
  paused?: boolean;
}

interface FallingParticle {
  x: number;
  y: number;
  size: number;
  vy: number;
  vxDrift: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  rotation: number;
  rotSpeed: number;
  alpha: number;
  variant: 'primary' | 'secondary';
}

export const SakuraCanvas: React.FC<SakuraCanvasProps> = ({
  enabled = true,
  mode = 'snow',
  paused = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [offlinePaused, setOfflinePaused] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOfflinePlayback = (evt: Event) => {
      try {
        const active = Boolean((evt as CustomEvent<{ active?: boolean }>)?.detail?.active);
        setOfflinePaused(active);
      } catch {}
    };
    window.addEventListener('asiaflix:offline-playback', onOfflinePlayback);
    return () => window.removeEventListener('asiaflix:offline-playback', onOfflinePlayback);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || mode === 'off' || paused || offlinePaused) {
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let animationId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = 1;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const isMobileViewport = width < 768;
    const desktopCount = mode === 'rainy_cafe' ? 28 : 20;
    const count = isMobileViewport ? Math.max(4, Math.round(desktopCount * 0.4)) : desktopCount;
    const particles: FallingParticle[] = Array.from({ length: count }).map((_, i) => {
      let size = 4;
      let vy = 0.65 + Math.random() * 0.85;
      let vxDrift = (Math.random() - 0.5) * 0.25;
      if (mode === 'snow') {
        size = i % 4 === 0 ? 2 : 3 + Math.random() * 3;
      } else if (mode === 'sakura') {
        size = 4 + Math.random() * 4;
      } else if (mode === 'embers') {
        size = 2 + Math.random() * 2;
      } else if (mode === 'seoul_neon') {
        size = 3 + Math.random() * 4;
        vy = -(0.45 + Math.random() * 0.75);
      } else if (mode === 'rainy_cafe') {
        size = 10 + Math.random() * 14;
        vy = 3.8 + Math.random() * 2.4;
        vxDrift = -0.9;
      } else if (mode === 'retro_90s') {
        size = 2 + Math.random() * 3;
        vy = 0.4 + Math.random() * 0.5;
      } else if (mode === 'festive_snow') {
        size = 2.5 + Math.random() * 3.5;
        vy = 0.55 + Math.random() * 0.7;
      } else if (mode === 'confetti_gold' || mode === 'tricolor_petals' || mode === 'holi_gulal') {
        size = 3.5 + Math.random() * 3.5;
        vy = 0.7 + Math.random() * 0.85;
      } else if (mode === 'diya_sparks') {
        size = 2 + Math.random() * 2.5;
        vy = -(0.45 + Math.random() * 0.75);
      } else if (mode === 'emerald_stars') {
        size = 2.5 + Math.random() * 3;
        vy = 0.3 + Math.random() * 0.45;
      }

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        vy,
        vxDrift,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.015 + Math.random() * 0.02,
        swayAmp: mode === 'rainy_cafe' ? 0.08 : 0.35 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.025,
        alpha: 0.45 + Math.random() * 0.35,
        variant: i % 4 === 0 ? 'secondary' : 'primary',
      };
    });

    const drawSnowCrystal = (p: FallingParticle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.variant === 'secondary') {
        ctx.shadowColor = '#e50914';
        ctx.shadowBlur = isMobileViewport ? 0 : 5;
        ctx.fillStyle = `rgba(229, 9, 20, ${p.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.shadowColor = '#bae6fd';
        ctx.shadowBlur = isMobileViewport ? 0 : 4;
        ctx.strokeStyle = `rgba(224, 242, 254, ${p.alpha.toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.lineCap = 'round';

        const r = p.size;
        for (let k = 0; k < 3; k++) {
          const angle = (k * Math.PI) / 3;
          const dx = Math.cos(angle) * r;
          const dy = Math.sin(angle) * r;
          ctx.beginPath();
          ctx.moveTo(-dx, -dy);
          ctx.lineTo(dx, dy);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha.toFixed(2)})`;
        ctx.fillRect(-0.7, -0.7, 1.4, 1.4);
      }

      ctx.restore();
    };

    const drawSakuraPetal = (p: FallingParticle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.scale(1, 0.75 + 0.25 * Math.cos(p.swayPhase));

      const color = p.variant === 'secondary' ? '#ffb7c5' : '#ff4d79';
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = color;

      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.85, -s * 0.45, s * 0.7, s * 0.65, 0, s);
      ctx.bezierCurveTo(-s * 0.7, s * 0.65, -s * 0.85, -s * 0.45, 0, -s);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawEmberSpark = (p: FallingParticle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      const isGold = p.variant === 'secondary';
      ctx.shadowColor = isGold ? '#f59e0b' : '#e50914';
      ctx.shadowBlur = isMobileViewport ? 0 : 5;
      ctx.fillStyle = isGold
        ? `rgba(245, 158, 11, ${p.alpha.toFixed(2)})`
        : `rgba(229, 9, 20, ${p.alpha.toFixed(2)})`;

      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25);
      ctx.lineTo(s * 0.85, 0);
      ctx.lineTo(0, s * 1.25);
      ctx.lineTo(-s * 0.85, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawSeoulNeon = (p: FallingParticle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      const isCyan = p.variant === 'secondary';
      ctx.shadowColor = isCyan ? '#22d3ee' : '#ec4899';
      ctx.shadowBlur = isMobileViewport ? 0 : 8;
      ctx.fillStyle = isCyan
        ? `rgba(34, 211, 238, ${(p.alpha * 0.65).toFixed(2)})`
        : `rgba(236, 72, 153, ${(p.alpha * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawRainyCafe = (p: FallingParticle) => {
      ctx.save();
      ctx.strokeStyle =
        p.variant === 'secondary'
          ? `rgba(251, 191, 36, ${(p.alpha * 0.45).toFixed(2)})`
          : `rgba(148, 163, 184, ${(p.alpha * 0.48).toFixed(2)})`;
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.size * 0.25, p.y + p.size);
      ctx.stroke();
      ctx.restore();
    };

    const drawRetro90s = (p: FallingParticle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      const isPurple = p.variant === 'secondary';
      ctx.fillStyle = isPurple
        ? `rgba(192, 132, 252, ${(p.alpha * 0.7).toFixed(2)})`
        : `rgba(244, 63, 94, ${(p.alpha * 0.7).toFixed(2)})`;
      ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
      ctx.restore();
    };

    const drawFestiveSnow = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const mod = idx % 3;
      if (mod === 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (mod === 1) {
        ctx.fillStyle = `rgba(245, 158, 11, ${(p.alpha * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.65, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.65, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(239, 68, 68, ${(p.alpha * 0.75).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawConfettiGold = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const colors = ['#facc15', '#f59e0b', '#ffffff', '#fb7185'];
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = colors[idx % colors.length];
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      ctx.restore();
    };

    const drawTricolorPetal = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const colors = ['#ff9933', '#ffffff', '#138808'];
      ctx.globalAlpha = p.alpha * 0.9;
      ctx.fillStyle = colors[idx % colors.length];
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.8, -s * 0.4, s * 0.65, s * 0.6, 0, s);
      ctx.bezierCurveTo(-s * 0.65, s * 0.6, -s * 0.8, -s * 0.4, 0, -s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawHoliGulal = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      const colors = ['#ec4899', '#facc15', '#22d3ee', '#a855f7', '#4ade80'];
      ctx.globalAlpha = p.alpha * 0.72;
      ctx.fillStyle = colors[idx % colors.length];
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawDiyaSpark = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      const colors = ['#fbbf24', '#f97316', '#fde047'];
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = isMobileViewport ? 0 : 6;
      ctx.fillStyle = colors[idx % colors.length];
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawEmeraldStar = (p: FallingParticle, idx: number) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const isGold = idx % 2 === 0;
      ctx.fillStyle = isGold ? '#facc15' : '#10b981';
      ctx.globalAlpha = p.alpha * 0.85;
      const r = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(r * 0.35, -r * 0.35);
      ctx.lineTo(r * 1.2, 0);
      ctx.lineTo(r * 0.35, r * 0.35);
      ctx.lineTo(0, r * 1.2);
      ctx.lineTo(-r * 0.35, r * 0.35);
      ctx.lineTo(-r * 1.2, 0);
      ctx.lineTo(-r * 0.35, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      particles.forEach((p, idx) => {
        if (animate) {
          p.swayPhase += p.swaySpeed;
          p.y += p.vy;
          p.x += p.vxDrift + Math.sin(p.swayPhase) * p.swayAmp;
          p.rotation += p.rotSpeed;

          if (p.vy > 0 && p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * width;
          } else if (p.vy < 0 && p.y < -20) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
        }

        if (mode === 'snow') {
          drawSnowCrystal(p);
        } else if (mode === 'sakura') {
          drawSakuraPetal(p);
        } else if (mode === 'embers') {
          drawEmberSpark(p);
        } else if (mode === 'seoul_neon') {
          drawSeoulNeon(p);
        } else if (mode === 'rainy_cafe') {
          drawRainyCafe(p);
        } else if (mode === 'retro_90s') {
          drawRetro90s(p);
        } else if (mode === 'festive_snow') {
          drawFestiveSnow(p, idx);
        } else if (mode === 'confetti_gold') {
          drawConfettiGold(p, idx);
        } else if (mode === 'tricolor_petals') {
          drawTricolorPetal(p, idx);
        } else if (mode === 'holi_gulal') {
          drawHoliGulal(p, idx);
        } else if (mode === 'diya_sparks') {
          drawDiyaSpark(p, idx);
        } else if (mode === 'emerald_stars') {
          drawEmeraldStar(p, idx);
        }
      });
    };

    if (prefersReducedMotion) {
      renderFrame(false);
    } else {
      let lastFrameTime = 0;
      let isTouchScrolling = false;
      let touchResumeTimer: number | null = null;
      const minIntervalMs = isMobileViewport ? 33 : 0; // ~30fps cap on mobile
      const hasOpenModal = () =>
        typeof document !== 'undefined' && Boolean(document.querySelector('[role="dialog"]'));
      const loop = (now: number) => {
        if (document.hidden || isTouchScrolling || hasOpenModal()) {
          animationId = 0;
          return;
        }
        if (!minIntervalMs || now - lastFrameTime >= minIntervalMs) {
          lastFrameTime = now;
          renderFrame(true);
        }
        animationId = requestAnimationFrame(loop);
      };
      const resumeLoop = () => {
        if (!document.hidden && !isTouchScrolling && !hasOpenModal() && !animationId) {
          lastFrameTime = 0;
          animationId = requestAnimationFrame(loop);
        }
      };
      const pauseForTouch = () => {
        isTouchScrolling = true;
        if (animationId) {
          cancelAnimationFrame(animationId);
          animationId = 0;
        }
        if (touchResumeTimer !== null) window.clearTimeout(touchResumeTimer);
        touchResumeTimer = window.setTimeout(() => {
          touchResumeTimer = null;
          isTouchScrolling = false;
          resumeLoop();
        }, 250);
      };
      const handleVisibilityChange = () => {
        if (document.hidden) {
          if (animationId) {
            cancelAnimationFrame(animationId);
            animationId = 0;
          }
        } else {
          resumeLoop();
        }
      };
      let modalCheckTimer: number | null = null;
      const modalObserver = new MutationObserver(() => {
        if (animationId || modalCheckTimer !== null) return;
        modalCheckTimer = window.setTimeout(() => {
          modalCheckTimer = null;
          resumeLoop();
        }, 200);
      });
      modalObserver.observe(document.body, { childList: true, subtree: true });
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('touchmove', pauseForTouch, { passive: true });
      window.addEventListener('touchend', pauseForTouch, { passive: true });
      resumeLoop();

      return () => {
        window.removeEventListener('resize', resize);
        modalObserver.disconnect();
        if (modalCheckTimer !== null) window.clearTimeout(modalCheckTimer);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('touchmove', pauseForTouch);
        window.removeEventListener('touchend', pauseForTouch);
        if (touchResumeTimer !== null) window.clearTimeout(touchResumeTimer);
        if (animationId) cancelAnimationFrame(animationId);
      };
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (animationId) cancelAnimationFrame(animationId);
    };
  }, [enabled, mode, paused, offlinePaused]);

  if (!enabled || mode === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-10"
      aria-hidden="true"
    />
  );
};
