import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Zap } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

interface TurboHighwayGameProps {
  skinPrimary: string;
  skinSecondary: string;
  onFinish: (result: { won: boolean; score: number }) => void;
}

export const TurboHighwayGame: React.FC<TurboHighwayGameProps> = ({
  skinPrimary,
  skinSecondary,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [hud, setHud] = useState({ score: 0, coins: 0, nitro: 100, level: 1 });
  const stateRef = useRef({
    laneX: 170,
    targetX: 170,
    speed: 4.5,
    nitro: 100,
    boosting: false,
    score: 0,
    coins: 0,
    level: 1,
    enemies: [] as Array<{ x: number; y: number; w: number; h: number; color: string }>,
    pickups: [] as Array<{ x: number; y: number; r: number }>,
    roadOffset: 0,
    keys: { left: false, right: false, nitro: false },
    running: false,
    spawnTimer: 0,
    coinTimer: 0,
  });

  const startRace = () => {
    const s = stateRef.current;
    s.laneX = 170;
    s.targetX = 170;
    s.speed = 4.6;
    s.nitro = 100;
    s.boosting = false;
    s.score = 0;
    s.coins = 0;
    s.level = 1;
    s.enemies = [];
    s.pickups = [];
    s.running = true;
    s.spawnTimer = 0;
    s.coinTimer = 0;
    setHud({ score: 0, coins: 0, nitro: 100, level: 1 });
    setStatus('playing');
    triggerArcadeHaptic(20);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = true;
      if (e.key === ' ' || e.key === 'Shift') stateRef.current.keys.nitro = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = false;
      if (e.key === ' ' || e.key === 'Shift') stateRef.current.keys.nitro = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = 340;
    const H = 440;
    let raf = 0;
    let hudTick = 0;

    const loop = () => {
      const s = stateRef.current;
      ctx.fillStyle = '#070914';
      ctx.fillRect(0, 0, W, H);

      // Neon highway shoulders
      ctx.fillStyle = '#111528';
      ctx.fillRect(30, 0, W - 60, H);
      ctx.fillStyle = skinPrimary;
      ctx.fillRect(26, 0, 4, H);
      ctx.fillRect(W - 30, 0, 4, H);

      // Lane dashes
      const activeSpeed = s.running ? s.speed * (s.boosting ? 1.65 : 1) : 2;
      s.roadOffset = (s.roadOffset + activeSpeed * 1.4) % 44;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = -44; y < H + 44; y += 44) {
        ctx.fillRect(30 + (W - 60) / 3 - 2, y + s.roadOffset, 4, 24);
        ctx.fillRect(30 + ((W - 60) * 2) / 3 - 2, y + s.roadOffset, 4, 24);
      }

      if (s.running) {
        if (s.keys.left) s.targetX -= 6.5;
        if (s.keys.right) s.targetX += 6.5;
        s.targetX = Math.max(52, Math.min(W - 52, s.targetX));
        s.laneX += (s.targetX - s.laneX) * 0.22;

        s.boosting = s.keys.nitro && s.nitro > 4;
        if (s.boosting) {
          s.nitro = Math.max(0, s.nitro - 0.9);
        } else {
          s.nitro = Math.min(100, s.nitro + 0.16);
        }

        s.score += activeSpeed * 0.35;
        s.level = 1 + Math.floor(s.score / 400);
        s.speed = Math.min(10.5, 4.6 + (s.level - 1) * 0.65);

        s.spawnTimer += 1;
        const spawnEvery = Math.max(26, 56 - s.level * 4);
        if (s.spawnTimer >= spawnEvery) {
          s.spawnTimer = 0;
          const laneIdx = Math.floor(Math.random() * 3);
          const laneCenter = 30 + (W - 60) * ((laneIdx + 0.5) / 3);
          const enemyColors = ['#ef4444', '#a855f7', '#06b6d4', '#f97316'];
          s.enemies.push({
            x: laneCenter,
            y: -50,
            w: 38,
            h: 64,
            color: enemyColors[Math.floor(Math.random() * enemyColors.length)],
          });
        }

        s.coinTimer += 1;
        if (s.coinTimer >= 70) {
          s.coinTimer = 0;
          const laneIdx = Math.floor(Math.random() * 3);
          const laneCenter = 30 + (W - 60) * ((laneIdx + 0.5) / 3);
          s.pickups.push({ x: laneCenter, y: -20, r: 10 });
        }

        // Update enemies
        const px = s.laneX;
        const py = H - 72;
        let crashed = false;
        s.enemies = s.enemies.filter((en) => {
          en.y += activeSpeed * 0.92;
          if (Math.abs(en.x - px) < 30 && Math.abs(en.y - py) < 52) {
            crashed = true;
          }
          return en.y < H + 80;
        });

        // Update coins
        s.pickups = s.pickups.filter((cn) => {
          cn.y += activeSpeed * 0.85;
          if (Math.hypot(cn.x - px, cn.y - py) < 30) {
            s.coins += 1;
            s.score += 35;
            s.nitro = Math.min(100, s.nitro + 12);
            triggerArcadeHaptic(12);
            return false;
          }
          return cn.y < H + 30;
        });

        if (crashed) {
          s.running = false;
          setStatus('over');
          const finalScore = Math.round(s.score);
          setHud({ score: finalScore, coins: s.coins, nitro: Math.round(s.nitro), level: s.level });
          triggerArcadeHaptic(45);
          onFinish({ won: finalScore >= 400, score: finalScore });
        }
      }

      // Draw coins
      for (const cn of s.pickups) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(cn.x, cn.y, cn.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Draw enemies
      for (const en of s.enemies) {
        ctx.fillStyle = en.color;
        ctx.beginPath();
        ctx.roundRect(en.x - en.w / 2, en.y - en.h / 2, en.w, en.h, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(en.x - 11, en.y - 16, 22, 12);
      }

      // Draw player car
      const py = H - 72;
      if (s.boosting && s.running) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(s.laneX - 10, py + 30);
        ctx.lineTo(s.laneX, py + 58 + Math.random() * 14);
        ctx.lineTo(s.laneX + 10, py + 30);
        ctx.closePath();
        ctx.fill();
      }
      const grad = ctx.createLinearGradient(s.laneX - 20, py - 32, s.laneX + 20, py + 32);
      grad.addColorStop(0, skinPrimary);
      grad.addColorStop(1, skinSecondary);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(s.laneX - 20, py - 32, 40, 64, 10);
      ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(s.laneX - 12, py - 18, 24, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(s.laneX - 15, py - 32, 7, 4);
      ctx.fillRect(s.laneX + 8, py - 32, 7, 4);

      hudTick += 1;
      if (s.running && hudTick % 6 === 0) {
        setHud({ score: Math.round(s.score), coins: s.coins, nitro: Math.round(s.nitro), level: s.level });
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [skinPrimary, skinSecondary, onFinish]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (status !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * 340;
    stateRef.current.targetX = relX;
  };

  return (
    <div className="flex flex-col items-center gap-2.5 w-full">
      <div className="w-full max-w-[340px] flex items-center justify-between text-[11px] font-black px-2">
        <span className="text-white">Score: <span className="text-cyan-300">{hud.score}</span></span>
        <span className="text-amber-300">🪙 {hud.coins}</span>
        <span className="text-violet-300">Lv.{hud.level}</span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-[0_0_28px_rgba(6,182,212,0.22)]">
        <canvas
          ref={canvasRef}
          width={340}
          height={440}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          className="w-[300px] sm:w-[340px] h-auto touch-none block"
        />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
            <h4 className="text-xl font-black text-white">
              {status === 'ready' ? '🏎 Turbo Highway' : 'Race Over!'}
            </h4>
            {status === 'over' && (
              <p className="text-xs font-bold text-cyan-300">
                Final Score: {hud.score} • Coins: {hud.coins}
              </p>
            )}
            <p className="text-[11px] text-zinc-300">
              Drag/tap lanes or use ← / → arrows. Hold Nitro to boost!
            </p>
            <button
              type="button"
              onClick={startRace}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] to-[#06b6d4] text-white text-xs font-black shadow-lg cursor-pointer"
            >
              {status === 'ready' ? <Play className="w-4 h-4 fill-white" /> : <RotateCcw className="w-4 h-4" />}
              {status === 'ready' ? 'Start Race' : 'Race Again'}
            </button>
          </div>
        )}
      </div>
      {/* Touch Nitro + Left/Right */}
      <div className="w-full max-w-[340px] flex items-center gap-2">
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.left = true; }}
          onPointerUp={() => { stateRef.current.keys.left = false; }}
          onPointerLeave={() => { stateRef.current.keys.left = false; }}
          className="flex-1 py-2.5 rounded-xl bg-white/10 active:bg-white/25 text-white text-xs font-black cursor-pointer"
        >
          ← Left
        </button>
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.nitro = true; }}
          onPointerUp={() => { stateRef.current.keys.nitro = false; }}
          onPointerLeave={() => { stateRef.current.keys.nitro = false; }}
          className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5" />
          Nitro {hud.nitro}%
        </button>
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.right = true; }}
          onPointerUp={() => { stateRef.current.keys.right = false; }}
          onPointerLeave={() => { stateRef.current.keys.right = false; }}
          className="flex-1 py-2.5 rounded-xl bg-white/10 active:bg-white/25 text-white text-xs font-black cursor-pointer"
        >
          Right →
        </button>
      </div>
    </div>
  );
};
