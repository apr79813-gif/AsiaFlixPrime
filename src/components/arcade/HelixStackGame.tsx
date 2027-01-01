import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, RotateCcw } from 'lucide-react';

interface HelixStackGameProps {
  onFinish: (result: { won: boolean; score: number }) => void;
}

interface Ring {
  y: number;
  broken: boolean;
  dangerStart: number; // angle radians
  dangerSpan: number;
}

export const HelixStackGame: React.FC<HelixStackGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'over'>('title');
  const [hud, setHud] = useState({ score: 0, fever: 0, smashed: 0 });

  const stateRef = useRef({
    running: false,
    smashing: false,
    angle: 0,
    ballY: 120,
    ballVy: 0,
    camY: 0,
    score: 0,
    smashed: 0,
    fever: 0,
    feverActive: false,
    rings: [] as Ring[],
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
  });

  const startGame = useCallback(() => {
    const rings: Ring[] = [];
    for (let i = 0; i < 42; i++) {
      rings.push({
        y: 220 + i * 38,
        broken: false,
        dangerStart: i < 2 ? -99 : Math.random() * Math.PI * 2,
        dangerSpan: i < 2 ? 0 : 0.85 + Math.min(0.95, i * 0.015),
      });
    }
    stateRef.current = {
      running: true,
      smashing: false,
      angle: 0,
      ballY: 145,
      ballVy: 0,
      camY: 0,
      score: 0,
      smashed: 0,
      fever: 0,
      feverActive: false,
      rings,
      particles: [],
    };
    setHud({ score: 0, fever: 0, smashed: 0 });
    setPhase('playing');
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (phase === 'title') startGame();
        else stateRef.current.smashing = true;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowDown') stateRef.current.smashing = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase, startGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    const isMobilePerf =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));
    const minFrameMs = isMobilePerf ? 28 : 0;

    const loop = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        last = now;
        raf = requestAnimationFrame(loop);
        return;
      }
      if (minFrameMs > 0 && now - last < minFrameMs) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const W = canvas.width;
      const H = canvas.height;
      const cx = W / 2;

      s.angle += dt * (s.feverActive ? 2.6 : 1.75);

      if (s.running) {
        const nextRing = s.rings.find((r) => !r.broken);
        if (!nextRing) {
          s.running = false;
          setPhase('over');
          onFinish({ won: true, score: s.score + 300 });
          return;
        }

        if (s.smashing) {
          s.ballVy = 580;
          s.fever = Math.min(100, s.fever + dt * 52);
          if (s.fever >= 100) s.feverActive = true;
        } else {
          s.ballVy += 1180 * dt;
          s.fever = Math.max(0, s.fever - dt * 28);
          if (s.fever < 20) s.feverActive = false;
        }

        s.ballY += s.ballVy * dt;
        if (s.ballY >= nextRing.y - 16) {
          const hitAngle = ((Math.PI * 0.5 - s.angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const dStart = ((nextRing.dangerStart % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const inDanger =
            nextRing.dangerSpan > 0 &&
            ((hitAngle >= dStart && hitAngle <= dStart + nextRing.dangerSpan) ||
              (dStart + nextRing.dangerSpan > Math.PI * 2 && hitAngle <= dStart + nextRing.dangerSpan - Math.PI * 2));

          if (s.smashing) {
            if (inDanger && !s.feverActive) {
              s.running = false;
              setHud({ score: s.score, fever: Math.round(s.fever), smashed: s.smashed });
              setPhase('over');
              onFinish({ won: false, score: s.score });
            } else {
              nextRing.broken = true;
              s.smashed++;
              s.score += s.feverActive ? 35 : 20;
              for (let k = 0; k < 10; k++) {
                const a = Math.random() * Math.PI * 2;
                s.particles.push({
                  x: cx + (Math.random() - 0.5) * 90,
                  y: nextRing.y - s.camY,
                  vx: Math.cos(a) * 180,
                  vy: Math.sin(a) * 140 - 60,
                  color: inDanger ? '#ef4444' : '#facc15',
                  life: 0.45,
                });
              }
              setHud({ score: s.score, fever: Math.round(s.fever), smashed: s.smashed });
            }
          } else {
            s.ballY = nextRing.y - 16;
            s.ballVy = -340;
          }
        }
        s.camY += (s.ballY - 150 - s.camY) * Math.min(1, dt * 10);
      }

      // Draw Sky
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Central tower pole
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 26, 0, 52, H);

      // Draw rings
      const visible = s.rings.filter((r) => !r.broken && r.y - s.camY > -40 && r.y - s.camY < H + 40).reverse();
      for (const r of visible) {
        const sy = r.y - s.camY;
        // Yellow breakable disc
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.ellipse(cx, sy + 10, 122, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.ellipse(cx, sy, 122, 34, 0, 0, Math.PI * 2);
        ctx.fill();

        // Black danger slice
        if (r.dangerSpan > 0) {
          const sa = r.dangerStart + s.angle;
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.moveTo(cx, sy);
          ctx.ellipse(cx, sy, 123, 35, 0, sa, sa + r.dangerSpan);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Ball
      const by = s.ballY - s.camY;
      ctx.fillStyle = s.feverActive ? '#ff4500' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, by, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 420 * dt;
        pt.life -= dt;
        if (pt.life <= 0) { s.particles.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, pt.life * 2);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, 7, 7);
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onFinish]);

  return (
    <div className="w-full max-w-[460px] mx-auto space-y-2.5 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0e1429] border border-white/15 text-xs font-bold tabular-nums">
        <span>Score <span className="text-amber-300">{hud.score}</span></span>
        <span>Stacks <span className="text-cyan-300">{hud.smashed}</span></span>
        <div className="flex items-center gap-1.5">
          <span>{hud.fever >= 100 ? 'FIREBALL!' : 'Fever'}</span>
          <div className="w-16 h-2 rounded-full bg-white/15 overflow-hidden">
            <div className={`h-full ${hud.fever >= 100 ? 'bg-orange-500' : 'bg-amber-400'}`} style={{ width: `${hud.fever}%` }} />
          </div>
        </div>
      </div>

      <div className="relative aspect-[440/520] w-full rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={440}
          height={520}
          onPointerDown={() => { if (phase === 'playing') stateRef.current.smashing = true; }}
          onPointerUp={() => { stateRef.current.smashing = false; }}
          onPointerLeave={() => { stateRef.current.smashing = false; }}
          className="w-full h-full touch-none cursor-pointer"
        />

        {phase === 'title' && (
          <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-6 text-center gap-3">
            <h3 className="text-3xl font-black text-amber-300">HELIX STACK SMASH</h3>
            <p className="text-xs text-zinc-200 max-w-xs">
              Tap & HOLD to smash through bright yellow stacks! Avoid black slices — or fill Fever Fireball to shatter them too!
            </p>
            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="px-7 py-2.5 rounded-xl bg-amber-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-black" /> Start Smashing
            </button>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="text-2xl font-black text-amber-300">
              {hud.smashed >= 42 ? 'Tower Cleared!' : 'Smashed Out!'}
            </div>
            <div className="text-sm font-bold text-white tabular-nums">Score: {hud.score} · Stacks: {hud.smashed}</div>
            <button
              type="button"
              onClick={startGame}
              className="px-6 py-2.5 rounded-xl bg-amber-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Smash Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default HelixStackGame;
