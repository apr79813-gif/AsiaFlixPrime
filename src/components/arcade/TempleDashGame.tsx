import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, RotateCcw } from 'lucide-react';

interface TempleDashGameProps {
  onFinish: (result: { won: boolean; score: number }) => void;
}

interface Obstacle {
  lane: number; // -1, 0, 1
  z: number; // 0 (player) .. 1600 (far)
  kind: 'barrier' | 'arch' | 'coin';
  collected?: boolean;
}

export const TempleDashGame: React.FC<TempleDashGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'over'>('title');
  const [hud, setHud] = useState({ score: 0, coins: 0, best: 0 });

  const stateRef = useRef({
    running: false,
    lane: 0,
    visualLane: 0,
    jumpY: 0,
    jumpVy: 0,
    slideTimer: 0,
    speed: 440,
    dist: 0,
    coins: 0,
    best: (() => {
      try {
        return Number(localStorage.getItem('afp_temple_dash_best') || 0);
      } catch {
        return 0;
      }
    })(),
    spawnTimer: 0,
    obstacles: [] as Obstacle[],
    touchStart: null as null | { x: number; y: number },
  });

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.running = true;
    s.lane = 0;
    s.visualLane = 0;
    s.jumpY = 0;
    s.jumpVy = 0;
    s.slideTimer = 0;
    s.speed = 460;
    s.dist = 0;
    s.coins = 0;
    s.spawnTimer = 0.6;
    s.obstacles = [];
    setHud({ score: 0, coins: 0, best: s.best });
    setPhase('playing');
  }, []);

  const moveLane = useCallback((dir: -1 | 1) => {
    const s = stateRef.current;
    s.lane = Math.max(-1, Math.min(1, s.lane + dir));
  }, []);

  const doJump = useCallback(() => {
    const s = stateRef.current;
    if (s.jumpY <= 1) {
      s.jumpVy = 540;
      s.slideTimer = 0;
    }
  }, []);

  const doSlide = useCallback(() => {
    const s = stateRef.current;
    s.slideTimer = 0.58;
    if (s.jumpY > 0) s.jumpVy = -580;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startGame();
        return;
      }
      if (!stateRef.current.running) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveLane(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        doJump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        doSlide();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, startGame, moveLane, doJump, doSlide]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let hudTick = 0;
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
      const horizonY = H * 0.34;

      if (s.running) {
        s.speed = Math.min(820, s.speed + 11 * dt);
        s.dist += s.speed * dt * 0.08;
        s.visualLane += (s.lane - s.visualLane) * Math.min(1, dt * 14);
        if (s.jumpY > 0 || s.jumpVy > 0) {
          s.jumpY += s.jumpVy * dt;
          s.jumpVy -= 1580 * dt;
          if (s.jumpY < 0) { s.jumpY = 0; s.jumpVy = 0; }
        }
        if (s.slideTimer > 0) s.slideTimer = Math.max(0, s.slideTimer - dt);

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = Math.max(0.58, 1.15 - s.speed / 1600);
          const lane = [-1, 0, 1][Math.floor(Math.random() * 3)];
          const roll = Math.random();
          if (roll < 0.45) {
            s.obstacles.push({ lane, z: 1600, kind: 'barrier' });
          } else if (roll < 0.72) {
            s.obstacles.push({ lane, z: 1600, kind: 'arch' });
          } else {
            for (let k = 0; k < 4; k++) {
              s.obstacles.push({ lane, z: 1600 + k * 90, kind: 'coin' });
            }
          }
        }

        for (let i = s.obstacles.length - 1; i >= 0; i--) {
          const ob = s.obstacles[i];
          ob.z -= s.speed * dt;
          if (ob.z < -80) {
            s.obstacles.splice(i, 1);
            continue;
          }
          if (Math.abs(ob.z - 80) < 42 && Math.abs(ob.lane - s.visualLane) < 0.42) {
            if (ob.kind === 'coin' && !ob.collected) {
              ob.collected = true;
              s.coins++;
              s.obstacles.splice(i, 1);
            } else if (ob.kind === 'barrier' && s.jumpY < 48) {
              s.running = false;
              const score = Math.round(s.dist + s.coins * 15);
              if (score > s.best) {
                s.best = score;
                try { localStorage.setItem('afp_temple_dash_best', String(score)); } catch {}
              }
              setHud({ score, coins: s.coins, best: s.best });
              setPhase('over');
              onFinish({ won: score >= 400, score });
            } else if (ob.kind === 'arch' && s.slideTimer <= 0) {
              s.running = false;
              const score = Math.round(s.dist + s.coins * 15);
              if (score > s.best) {
                s.best = score;
                try { localStorage.setItem('afp_temple_dash_best', String(score)); } catch {}
              }
              setHud({ score, coins: s.coins, best: s.best });
              setPhase('over');
              onFinish({ won: score >= 400, score });
            }
          }
        }

        hudTick += dt;
        if (hudTick > 0.1) {
          hudTick = 0;
          setHud({ score: Math.round(s.dist + s.coins * 15), coins: s.coins, best: s.best });
        }
      } else {
        s.dist += 16 * dt;
      }

      // Jungle sunset sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#0c2419');
      sky.addColorStop(0.65, '#1e4d37');
      sky.addColorStop(1, '#d97706');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizonY);

      // Deep jungle chasm
      ctx.fillStyle = '#07140e';
      ctx.fillRect(0, horizonY, W, H - horizonY);

      // Stone temple bridge perspective
      const topW = 110;
      const botW = 620;
      const strips = 18;
      for (let i = 0; i < strips; i++) {
        const p0 = i / strips;
        const p1 = (i + 1) / strips;
        const y0 = horizonY + p0 * p0 * (H - horizonY);
        const y1 = horizonY + p1 * p1 * (H - horizonY);
        const w0 = topW + (botW - topW) * p0;
        const w1 = topW + (botW - topW) * p1;
        const alt = Math.floor(i + s.dist * 0.4) % 2 === 0;
        ctx.fillStyle = alt ? '#78716c' : '#57534e';
        ctx.beginPath();
        ctx.moveTo(W / 2 - w0 / 2, y0);
        ctx.lineTo(W / 2 + w0 / 2, y0);
        ctx.lineTo(W / 2 + w1 / 2, y1 + 1);
        ctx.lineTo(W / 2 - w1 / 2, y1 + 1);
        ctx.closePath();
        ctx.fill();
      }
      // Lane dividers
      ctx.strokeStyle = 'rgba(253,224,71,0.35)';
      ctx.lineWidth = 2;
      for (const lOff of [-1 / 6, 1 / 6]) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + topW * lOff, horizonY);
        ctx.lineTo(W / 2 + botW * lOff, H);
        ctx.stroke();
      }

      // Obstacles sorted far -> near
      const sorted = [...s.obstacles].sort((a, b) => b.z - a.z);
      for (const ob of sorted) {
        if (ob.z < 0 || ob.z > 1600) continue;
        const t = 1 - ob.z / 1600;
        const p = t * t;
        const bw = topW + (botW - topW) * p;
        const ox = W / 2 + ob.lane * (bw * 0.31);
        const oy = horizonY + p * (H - horizonY);
        const sz = 14 + p * 76;

        if (ob.kind === 'coin') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(ox, oy - sz * 0.45, sz * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (ob.kind === 'barrier') {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(ox - sz * 0.72, oy - sz * 0.56, sz * 1.44, sz * 0.56);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(ox - sz * 0.65, oy - sz * 0.4, sz * 1.3, sz * 0.14);
        } else if (ob.kind === 'arch') {
          ctx.fillStyle = '#292524';
          ctx.fillRect(ox - sz * 0.85, oy - sz * 1.35, sz * 0.22, sz * 1.35);
          ctx.fillRect(ox + sz * 0.63, oy - sz * 1.35, sz * 0.22, sz * 1.35);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(ox - sz * 0.85, oy - sz * 1.15, sz * 1.7, sz * 0.48);
        }
      }

      // Runner silhouette
      const px = W / 2 + s.visualLane * (botW * 0.28);
      const py = H - 56 - s.jumpY * 0.75;
      const bodyH = s.slideTimer > 0 ? 34 : 68;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(px, H - 46, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.roundRect(px - 18, py - bodyH, 36, bodyH, 10);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(px, py - bodyH - 12, 13, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onFinish]);

  return (
    <div
      className="relative w-full h-[500px] sm:h-[540px] rounded-2xl overflow-hidden bg-[#07140e] border border-amber-500/30 select-none touch-none"
      onPointerDown={(e) => {
        stateRef.current.touchStart = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const st = stateRef.current.touchStart;
        stateRef.current.touchStart = null;
        if (!st || !stateRef.current.running) return;
        const dx = e.clientX - st.x;
        const dy = e.clientY - st.y;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 24) moveLane(dx > 0 ? 1 : -1);
        else if (Math.abs(dy) > 24) {
          if (dy < 0) doJump();
          else doSlide();
        }
      }}
    >
      <canvas ref={canvasRef} width={900} height={540} className="w-full h-full object-cover" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute top-3 inset-x-3 flex justify-between text-xs font-black tabular-nums">
          <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 text-white">
            SCORE <span className="text-cyan-300">{hud.score}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 text-amber-300">
            COINS {hud.coins} · BEST {hud.best}
          </div>
        </div>
      )}

      {phase === 'title' && (
        <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-3xl sm:text-4xl font-black text-amber-300">TEMPLE DASH 3D</h3>
          <p className="text-xs sm:text-sm text-zinc-200 max-w-sm">
            Swipe or use Arrow Keys to dodge red barriers (Jump), slide under gold arches (Down), and grab coins!
          </p>
          <button
            type="button"
            data-start="true"
            onClick={startGame}
            className="px-7 py-3 rounded-xl bg-amber-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-black" /> Start Running
          </button>
        </div>
      )}

      {phase === 'over' && (
        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-2xl font-black text-rose-400">Run Over!</div>
          <div className="text-sm font-bold text-white tabular-nums">
            Score: {hud.score} · Coins: {hud.coins} · Best: {hud.best}
          </div>
          <button
            type="button"
            onClick={startGame}
            className="px-6 py-2.5 rounded-xl bg-amber-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Run Again
          </button>
        </div>
      )}
    </div>
  );
};

export default TempleDashGame;
