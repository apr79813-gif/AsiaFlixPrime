import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

interface ZoneSurvivalGameProps {
  skinPrimary: string;
  onFinish: (result: { won: boolean; score: number }) => void;
}

export const ZoneSurvivalGame: React.FC<ZoneSurvivalGameProps> = ({
  skinPrimary,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [hud, setHud] = useState({ hp: 100, kills: 0, wave: 1, zonePct: 100 });
  const ref = useRef({
    px: 170,
    py: 170,
    hp: 100,
    kills: 0,
    zoneRadius: 195,
    bullets: [] as Array<{ x: number; y: number; vx: number; vy: number }>,
    drones: [] as Array<{ x: number; y: number; hp: number }>,
    crates: [] as Array<{ x: number; y: number }>,
    move: { x: 0, y: 0 },
    aim: { x: 1, y: 0 },
    running: false,
    tick: 0,
    fireCd: 0,
    dashCd: 0,
  });

  const startGame = () => {
    const s = ref.current;
    s.px = 170;
    s.py = 170;
    s.hp = 100;
    s.kills = 0;
    s.zoneRadius = 195;
    s.bullets = [];
    s.drones = [];
    s.crates = [
      { x: 90, y: 90 },
      { x: 250, y: 245 },
    ];
    s.running = true;
    s.tick = 0;
    s.fireCd = 0;
    s.dashCd = 0;
    setHud({ hp: 100, kills: 0, wave: 1, zonePct: 100 });
    setStatus('playing');
    triggerArcadeHaptic(20);
  };

  const firePulse = () => {
    const s = ref.current;
    if (!s.running || s.fireCd > 0) return;
    s.fireCd = 10;
    // Aim toward nearest drone if any
    let ax = s.aim.x;
    let ay = s.aim.y;
    if (s.drones.length > 0) {
      let best = s.drones[0];
      let bestD = Infinity;
      for (const d of s.drones) {
        const dist = Math.hypot(d.x - s.px, d.y - s.py);
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      }
      const dx = best.x - s.px;
      const dy = best.y - s.py;
      const len = Math.hypot(dx, dy) || 1;
      ax = dx / len;
      ay = dy / len;
    }
    s.bullets.push({ x: s.px, y: s.py, vx: ax * 7.5, vy: ay * 7.5 });
    triggerArcadeHaptic(8);
  };

  const doDash = () => {
    const s = ref.current;
    if (!s.running || s.dashCd > 0) return;
    s.dashCd = 45;
    const dx = s.move.x || s.aim.x;
    const dy = s.move.y || s.aim.y;
    s.px = Math.max(18, Math.min(322, s.px + dx * 44));
    s.py = Math.max(18, Math.min(322, s.py + dy * 44));
    triggerArcadeHaptic(18);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') ref.current.move.y = -1;
      if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') ref.current.move.y = 1;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') ref.current.move.x = -1;
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') ref.current.move.x = 1;
      if (e.key === ' ') firePulse();
    };
    const up = (e: KeyboardEvent) => {
      if (['w', 'W', 's', 'S', 'ArrowUp', 'ArrowDown'].includes(e.key)) ref.current.move.y = 0;
      if (['a', 'A', 'd', 'D', 'ArrowLeft', 'ArrowRight'].includes(e.key)) ref.current.move.x = 0;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const isMobilePerf =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));
    const minFrameMs = isMobilePerf ? 30 : 0;
    let lastTs = 0;

    const loop = () => {
      const now = performance.now();
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = now;
        raf = requestAnimationFrame(loop);
        return;
      }
      if (minFrameMs > 0 && now - lastTs < minFrameMs) {
        raf = requestAnimationFrame(loop);
        return;
      }
      lastTs = now;
      const s = ref.current;
      ctx.fillStyle = '#070812';
      ctx.fillRect(0, 0, 340, 340);

      // Storm zone ring
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(170, 170, Math.max(40, s.zoneRadius), 0, Math.PI * 2);
      ctx.stroke();

      if (s.running) {
        s.tick += 1;
        if (s.fireCd > 0) s.fireCd -= 1;
        if (s.dashCd > 0) s.dashCd -= 1;

        s.px = Math.max(16, Math.min(324, s.px + s.move.x * 3.1));
        s.py = Math.max(16, Math.min(324, s.py + s.move.y * 3.1));
        if (s.move.x !== 0 || s.move.y !== 0) {
          const l = Math.hypot(s.move.x, s.move.y) || 1;
          s.aim = { x: s.move.x / l, y: s.move.y / l };
        }

        s.zoneRadius = Math.max(55, s.zoneRadius - 0.055);
        if (Math.hypot(s.px - 170, s.py - 170) > s.zoneRadius) {
          s.hp = Math.max(0, s.hp - 0.14);
        }

        if (s.tick % 62 === 0 && s.drones.length < 10) {
          const ang = Math.random() * Math.PI * 2;
          s.drones.push({ x: 170 + Math.cos(ang) * 165, y: 170 + Math.sin(ang) * 165, hp: 1 });
        }
        if (s.tick % 260 === 0 && s.crates.length < 3) {
          s.crates.push({ x: 70 + Math.random() * 200, y: 70 + Math.random() * 200 });
        }

        s.bullets = s.bullets.filter((b) => {
          b.x += b.vx;
          b.y += b.vy;
          return b.x > 0 && b.x < 340 && b.y > 0 && b.y < 340;
        });

        s.drones = s.drones.filter((d) => {
          const dx = s.px - d.x;
          const dy = s.py - d.y;
          const dist = Math.hypot(dx, dy) || 1;
          d.x += (dx / dist) * 1.18;
          d.y += (dy / dist) * 1.18;
          if (dist < 18) {
            s.hp = Math.max(0, s.hp - 12);
            triggerArcadeHaptic(22);
            return false;
          }
          for (let i = 0; i < s.bullets.length; i++) {
            if (Math.hypot(s.bullets[i].x - d.x, s.bullets[i].y - d.y) < 16) {
              s.bullets.splice(i, 1);
              s.kills += 1;
              return false;
            }
          }
          return true;
        });

        s.crates = s.crates.filter((c) => {
          if (Math.hypot(c.x - s.px, c.y - s.py) < 20) {
            s.hp = Math.min(100, s.hp + 25);
            triggerArcadeHaptic(14);
            return false;
          }
          return true;
        });

        if (s.hp <= 0) {
          s.running = false;
          setStatus('over');
          const sc = s.kills * 45 + Math.floor(s.tick / 10);
          onFinish({ won: s.kills >= 8, score: sc });
        } else if (s.tick % 8 === 0) {
          setHud({
            hp: Math.round(s.hp),
            kills: s.kills,
            wave: 1 + Math.floor(s.kills / 5),
            zonePct: Math.round((s.zoneRadius / 195) * 100),
          });
        }
      }

      // Draw crates
      for (const c of s.crates) {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(c.x - 7, c.y - 7, 14, 14);
      }
      // Draw bullets
      ctx.fillStyle = '#facc15';
      for (const b of s.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Draw drones
      for (const d of s.drones) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Draw player
      ctx.fillStyle = skinPrimary;
      ctx.beginPath();
      ctx.arc(s.px, s.py, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [skinPrimary, onFinish]);

  const setDir = (dx: number, dy: number) => {
    ref.current.move.x = dx;
    ref.current.move.y = dy;
  };

  return (
    <div className="flex flex-col items-center gap-2.5 w-full">
      <div className="w-full max-w-[340px] flex items-center justify-between text-[11px] font-black px-1">
        <span className="text-emerald-300">HP: {hud.hp}%</span>
        <span className="text-amber-300">KO: {hud.kills}</span>
        <span className="text-violet-300">Zone: {hud.zonePct}%</span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-[0_0_28px_rgba(168,85,247,0.22)]">
        <canvas ref={canvasRef} width={340} height={340} className="w-[300px] sm:w-[340px] h-auto block" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <h4 className="text-lg font-black text-white">🛡 Zone Survival Arena</h4>
            <p className="text-[11px] text-zinc-300">
              {status === 'ready'
                ? 'Stay inside the shrinking ring, grab green crates & blast rogue drones!'
                : `Defeated! ${hud.kills} Drones Cleared`}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-black cursor-pointer"
            >
              {status === 'ready' ? <Play className="w-4 h-4 fill-white" /> : <RotateCcw className="w-4 h-4" />}
              {status === 'ready' ? 'Drop In' : 'Play Again'}
            </button>
          </div>
        )}
      </div>
      {/* Dual touch controls */}
      <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1 w-32">
          <div />
          <button type="button" onPointerDown={() => setDir(0, -1)} onPointerUp={() => setDir(0, 0)} onPointerLeave={() => setDir(0, 0)} className="h-9 rounded-lg bg-white/10 text-white text-xs font-black cursor-pointer">▲</button>
          <div />
          <button type="button" onPointerDown={() => setDir(-1, 0)} onPointerUp={() => setDir(0, 0)} onPointerLeave={() => setDir(0, 0)} className="h-9 rounded-lg bg-white/10 text-white text-xs font-black cursor-pointer">◀</button>
          <button type="button" onPointerDown={() => setDir(0, 1)} onPointerUp={() => setDir(0, 0)} onPointerLeave={() => setDir(0, 0)} className="h-9 rounded-lg bg-white/10 text-white text-xs font-black cursor-pointer">▼</button>
          <button type="button" onPointerDown={() => setDir(1, 0)} onPointerUp={() => setDir(0, 0)} onPointerLeave={() => setDir(0, 0)} className="h-9 rounded-lg bg-white/10 text-white text-xs font-black cursor-pointer">▶</button>
        </div>
        <div className="flex flex-col gap-1.5 flex-1">
          <button type="button" onClick={firePulse} className="py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] to-amber-500 text-white text-xs font-black cursor-pointer">
            🔥 Pulse Fire
          </button>
          <button type="button" onClick={doDash} className="py-2 rounded-xl bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-black cursor-pointer">
            ⚡ Dash
          </button>
        </div>
      </div>
    </div>
  );
};
