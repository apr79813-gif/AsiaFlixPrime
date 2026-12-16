import React, { useEffect, useRef } from 'react';

export type ParticleMode = 'snow' | 'sakura' | 'embers' | 'seoul_neon' | 'rainy_cafe' | 'retro_90s' | 'off';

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || mode === 'off' || paused) {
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
      const dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const isMobileViewport = width < 768;
    const count = isMobileViewport ? 10 : 22;
    const particles: FallingParticle[] = Array.from({ length: count }).map((_, i) => {
      let size = 4;
      if (mode === 'snow') {
        size = i % 4 === 0 ? 2 : 3 + Math.random() * 3;
      } else if (mode === 'sakura') {
        size = 4 + Math.random() * 4;
      } else if (mode === 'embers') {
        size = 2 + Math.random() * 2;
      } else if (mode === 'seoul_neon') {
        size = 3 + Math.random() * 5;
      } else if (mode === 'rainy_cafe') {
        size = 1.5 + Math.random() * 2.5;
      } else if (mode === 'retro_90s') {
        size = 2 + Math.random() * 3;
      }

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        vy: mode === 'rainy_cafe' ? 4.5 + Math.random() * 3.5 : 0.65 + Math.random() * 0.85,
        vxDrift: mode === 'rainy_cafe' ? 0.35 : (Math.random() - 0.5) * 0.25,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.015 + Math.random() * 0.02,
        swayAmp: 0.35 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.025,
        alpha: 0.55 + Math.random() * 0.35,
        variant: i % 3 === 0 ? 'secondary' : 'primary',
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
      ctx.shadowColor = isCyan ? '#06b6d4' : '#ec4899';
      ctx.shadowBlur = 12;
      ctx.fillStyle = isCyan
        ? `rgba(6, 182, 212, ${p.alpha.toFixed(2)})`
        : `rgba(236, 72, 153, ${p.alpha.toFixed(2)})`;

      ctx.beginPath();
      ctx.arc(0, 0, p.size * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawRainyCafe = (p: FallingParticle) => {
      ctx.save();
      ctx.strokeStyle = `rgba(245, 158, 11, ${(p.alpha * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 2, p.y + p.size * 5);
      ctx.stroke();
      ctx.restore();
    };

    const drawRetro90s = (p: FallingParticle) => {
      ctx.save();
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8;
      ctx.fillStyle = `rgba(245, 158, 11, ${p.alpha.toFixed(2)})`;
      ctx.fillRect(p.x, p.y, p.size * 1.2, p.size * 1.2);
      ctx.restore();
    };

    const renderFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        if (animate) {
          p.swayPhase += p.swaySpeed;
          p.y += p.vy;
          p.x += p.vxDrift + Math.sin(p.swayPhase) * p.swayAmp;
          p.rotation += p.rotSpeed;

          if (p.y > height + 14) {
            p.y = -14;
            p.x = Math.random() * width;
          }
          if (p.x < -14) p.x = width + 14;
          if (p.x > width + 14) p.x = -14;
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
        }
      }
    };

    if (prefersReducedMotion) {
      renderFrame(false);
    } else {
      let lastFrameTime = 0;
      const minIntervalMs = isMobileViewport ? 33 : 0;
      const loop = (now: number) => {
        if (!minIntervalMs || now - lastFrameTime >= minIntervalMs) {
          lastFrameTime = now;
          renderFrame(true);
        }
        animationId = requestAnimationFrame(loop);
      };
      animationId = requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (animationId) cancelAnimationFrame(animationId);
    };
  }, [enabled, mode, paused]);

  if (!enabled || mode === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-10"
      aria-hidden="true"
    />
  );
};
