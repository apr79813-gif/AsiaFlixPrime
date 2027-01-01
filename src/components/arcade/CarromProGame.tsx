import React, { useEffect, useRef, useState, useCallback } from 'react';
import { RotateCcw, Play, Users, Bot } from 'lucide-react';

interface CarromProGameProps {
  onFinish: (result: { won: boolean; score: number }) => void;
}

interface Disc {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: 'white' | 'black' | 'queen' | 'striker';
  pocketed: boolean;
}

const BOARD = 500;
const RAIL = 34;
const POCKET_R = 20;
const COIN_R = 11;
const STRIKER_R = 15;
const POCKETS = [
  { x: RAIL + 12, y: RAIL + 12 },
  { x: BOARD - RAIL - 12, y: RAIL + 12 },
  { x: RAIL + 12, y: BOARD - RAIL - 12 },
  { x: BOARD - RAIL - 12, y: BOARD - RAIL - 12 },
];

function createInitialDiscs(): Disc[] {
  const c = BOARD / 2;
  const list: Disc[] = [{ id: 'queen', x: c, y: c, vx: 0, vy: 0, r: COIN_R, color: 'queen', pocketed: false }];
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    list.push({
      id: `in-${i}`,
      x: c + Math.cos(ang) * (COIN_R * 2.1),
      y: c + Math.sin(ang) * (COIN_R * 2.1),
      vx: 0,
      vy: 0,
      r: COIN_R,
      color: i % 2 === 0 ? 'white' : 'black',
      pocketed: false,
    });
  }
  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI) / 6;
    list.push({
      id: `out-${i}`,
      x: c + Math.cos(ang) * (COIN_R * 4.15),
      y: c + Math.sin(ang) * (COIN_R * 4.15),
      vx: 0,
      vy: 0,
      r: COIN_R,
      color: i % 2 === 0 ? 'black' : 'white',
      pocketed: false,
    });
  }
  list.push({ id: 'striker', x: c, y: BOARD - 88, vx: 0, vy: 0, r: STRIKER_R, color: 'striker', pocketed: false });
  return list;
}

export const CarromProGame: React.FC<CarromProGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'over'>('title');
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [hud, setHud] = useState({ turn: 0, p1: 0, p2: 0, msg: 'Drag striker to aim & pull back!', winner: -1 });

  const stateRef = useRef({
    discs: createInitialDiscs(),
    turn: 0, // 0 = P1 (white, bottom), 1 = P2/AI (black, top)
    p1Score: 0,
    p2Score: 0,
    moving: false,
    dragging: false,
    aimStart: { x: 250, y: 412 },
    aimCur: { x: 250, y: 412 },
    pocketedThisTurn: [] as Disc['color'][],
    aiTimer: 0,
    finished: false,
  });

  const resetStriker = useCallback((turn: number) => {
    const st = stateRef.current.discs.find((d) => d.id === 'striker');
    if (st) {
      st.pocketed = false;
      st.vx = 0;
      st.vy = 0;
      st.x = BOARD / 2;
      st.y = turn === 0 ? BOARD - 88 : 88;
    }
  }, []);

  const startGame = useCallback((is2P: boolean) => {
    setTwoPlayer(is2P);
    stateRef.current = {
      discs: createInitialDiscs(),
      turn: 0,
      p1Score: 0,
      p2Score: 0,
      moving: false,
      dragging: false,
      aimStart: { x: 250, y: 412 },
      aimCur: { x: 250, y: 412 },
      pocketedThisTurn: [],
      aiTimer: 0,
      finished: false,
    };
    setHud({ turn: 0, p1: 0, p2: 0, msg: 'P1 (White) — Pull back from striker to shoot!', winner: -1 });
    setPhase('playing');
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const shootStriker = (vx: number, vy: number) => {
      const st = stateRef.current.discs.find((d) => d.id === 'striker');
      if (!st) return;
      st.vx = vx;
      st.vy = vy;
      stateRef.current.moving = true;
      stateRef.current.pocketedThisTurn = [];
    };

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
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = stateRef.current;

      if (phase === 'playing' && !s.finished) {
        if (s.moving) {
          const friction = Math.pow(0.24, dt);
          let anyMoving = false;
          for (const d of s.discs) {
            if (d.pocketed) continue;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.vx *= friction;
            d.vy *= friction;
            if (Math.hypot(d.vx, d.vy) < 9) {
              d.vx = 0;
              d.vy = 0;
            } else {
              anyMoving = true;
            }
            // Wall bounces
            if (d.x - d.r < RAIL) { d.x = RAIL + d.r; d.vx = Math.abs(d.vx) * 0.82; }
            if (d.x + d.r > BOARD - RAIL) { d.x = BOARD - RAIL - d.r; d.vx = -Math.abs(d.vx) * 0.82; }
            if (d.y - d.r < RAIL) { d.y = RAIL + d.r; d.vy = Math.abs(d.vy) * 0.82; }
            if (d.y + d.r > BOARD - RAIL) { d.y = BOARD - RAIL - d.r; d.vy = -Math.abs(d.vy) * 0.82; }

            // Pocket detection
            for (const p of POCKETS) {
              if (Math.hypot(d.x - p.x, d.y - p.y) < POCKET_R) {
                d.pocketed = true;
                d.vx = 0;
                d.vy = 0;
                s.pocketedThisTurn.push(d.color);
                break;
              }
            }
          }

          // Elastic circle-circle collisions
          for (let i = 0; i < s.discs.length; i++) {
            const a = s.discs[i];
            if (a.pocketed) continue;
            for (let j = i + 1; j < s.discs.length; j++) {
              const b = s.discs[j];
              if (b.pocketed) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minDist = a.r + b.r;
              if (dist > 0 && dist < minDist) {
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = minDist - dist;
                a.x -= nx * overlap * 0.5;
                a.y -= ny * overlap * 0.5;
                b.x += nx * overlap * 0.5;
                b.y += ny * overlap * 0.5;

                const dvx = b.vx - a.vx;
                const dvy = b.vy - a.vy;
                const vn = dvx * nx + dvy * ny;
                if (vn < 0) {
                  const ma = a.color === 'striker' ? 1.9 : 1;
                  const mb = b.color === 'striker' ? 1.9 : 1;
                  const imp = (-(1 + 0.86) * vn) / (1 / ma + 1 / mb);
                  a.vx -= (imp / ma) * nx;
                  a.vy -= (imp / ma) * ny;
                  b.vx += (imp / mb) * nx;
                  b.vy += (imp / mb) * ny;
                }
              }
            }
          }

          if (!anyMoving) {
            s.moving = false;
            const gotOwn = s.pocketedThisTurn.includes(s.turn === 0 ? 'white' : 'black');
            const gotQueen = s.pocketedThisTurn.includes('queen');
            const foul = s.pocketedThisTurn.includes('striker');
            for (const col of s.pocketedThisTurn) {
              if (col === 'white') s.p1Score += 10;
              else if (col === 'black') s.p2Score += 10;
              else if (col === 'queen') {
                if (s.turn === 0) s.p1Score += 50;
                else s.p2Score += 50;
              }
            }
            const whitesLeft = s.discs.filter((d) => d.color === 'white' && !d.pocketed).length;
            const blacksLeft = s.discs.filter((d) => d.color === 'black' && !d.pocketed).length;
            if (whitesLeft === 0 || blacksLeft === 0) {
              s.finished = true;
              const winner = s.p1Score >= s.p2Score ? 0 : 1;
              setHud({ turn: s.turn, p1: s.p1Score, p2: s.p2Score, msg: winner === 0 ? 'Player 1 Wins!' : twoPlayer ? 'Player 2 Wins!' : 'AI Wins!', winner });
              setPhase('over');
              onFinish({ won: winner === 0, score: Math.max(100, s.p1Score * 12) });
            } else {
              if (!gotOwn && !gotQueen) s.turn = s.turn === 0 ? 1 : 0;
              if (foul) {
                if (s.turn === 0) s.p1Score = Math.max(0, s.p1Score - 10);
                else s.p2Score = Math.max(0, s.p2Score - 10);
              }
              resetStriker(s.turn);
              s.aiTimer = 0.65;
              setHud({
                turn: s.turn,
                p1: s.p1Score,
                p2: s.p2Score,
                msg: foul
                  ? 'Striker pocketed! Foul -10.'
                  : gotOwn || gotQueen
                  ? 'Nice shot! Shoot again!'
                  : s.turn === 0
                  ? 'P1 (White) Turn'
                  : twoPlayer
                  ? 'P2 (Black) Turn'
                  : 'AI Thinking...',
                winner: -1,
              });
            }
          }
        } else if (!twoPlayer && s.turn === 1) {
          s.aiTimer -= dt;
          if (s.aiTimer <= 0) {
            const st = s.discs.find((d) => d.id === 'striker');
            const target = s.discs.find((d) => d.color === 'black' && !d.pocketed) || s.discs.find((d) => !d.pocketed && d.color !== 'striker');
            if (st && target) {
              st.x = Math.max(120, Math.min(380, target.x + (Math.random() - 0.5) * 40));
              const dx = target.x - st.x;
              const dy = target.y - st.y;
              const len = Math.max(1, Math.hypot(dx, dy));
              const pwr = 620 + Math.random() * 190;
              shootStriker((dx / len) * pwr, (dy / len) * pwr);
            }
          }
        }
      }

      // Draw polished wooden board
      ctx.fillStyle = '#4a2511';
      ctx.fillRect(0, 0, BOARD, BOARD);
      const woodGrad = ctx.createRadialGradient(BOARD / 2, BOARD / 2, 40, BOARD / 2, BOARD / 2, 310);
      woodGrad.addColorStop(0, '#f3d8a7');
      woodGrad.addColorStop(1, '#d8aa6a');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(RAIL, RAIL, BOARD - RAIL * 2, BOARD - RAIL * 2);
      ctx.strokeStyle = '#6b3314';
      ctx.lineWidth = 4;
      ctx.strokeRect(RAIL, RAIL, BOARD - RAIL * 2, BOARD - RAIL * 2);

      // Center circle & markings
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(BOARD / 2, BOARD / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(BOARD / 2, BOARD / 2, 16, 0, Math.PI * 2);
      ctx.stroke();

      // Baselines
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.5;
      for (const y of [88, BOARD - 88]) {
        ctx.beginPath();
        ctx.moveTo(108, y - 12);
        ctx.lineTo(BOARD - 108, y - 12);
        ctx.moveTo(108, y + 12);
        ctx.lineTo(BOARD - 108, y + 12);
        ctx.stroke();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(108, y, 11, 0, Math.PI * 2);
        ctx.arc(BOARD - 108, y, 11, 0, Math.PI * 2);
        ctx.fill();
      }

      // Corner pockets
      for (const p of POCKETS) {
        ctx.fillStyle = '#140c06';
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
        ctx.fill();
      }

      // Aim line
      if (s.dragging && !s.moving) {
        const st = s.discs.find((d) => d.id === 'striker');
        if (st) {
          const dx = s.aimStart.x - s.aimCur.x;
          const dy = s.aimStart.y - s.aimCur.y;
          ctx.save();
          ctx.setLineDash([7, 7]);
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(st.x + dx * 2.1, st.y + dy * 2.1);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Discs
      for (const d of s.discs) {
        if (d.pocketed) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(d.x + 2, d.y + 3, d.r, 0, Math.PI * 2);
        ctx.fill();

        if (d.color === 'white') ctx.fillStyle = '#fef3c7';
        else if (d.color === 'black') ctx.fillStyle = '#1e293b';
        else if (d.color === 'queen') ctx.fillStyle = '#e11d48';
        else ctx.fillStyle = '#38bdf8';

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = d.color === 'black' ? '#94a3b8' : d.color === 'striker' ? '#ffffff' : '#78350f';
        ctx.lineWidth = d.color === 'striker' ? 2.5 : 1.5;
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, twoPlayer, resetStriker, onFinish]);

  const toBoard = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * BOARD, y: ((e.clientY - r.top) / r.height) * BOARD };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (phase !== 'playing' || s.moving || (!twoPlayer && s.turn === 1)) return;
    const pt = toBoard(e);
    const st = s.discs.find((d) => d.id === 'striker');
    if (!st) return;
    // Allow horizontal slide before aiming
    if (Math.abs(pt.y - st.y) < 34 && Math.hypot(pt.x - st.x, pt.y - st.y) > 22) {
      st.x = Math.max(108, Math.min(BOARD - 108, pt.x));
    }
    s.dragging = true;
    s.aimStart = { x: st.x, y: st.y };
    s.aimCur = pt;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stateRef.current.dragging) return;
    stateRef.current.aimCur = toBoard(e);
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.dragging) return;
    s.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const st = s.discs.find((d) => d.id === 'striker');
    if (!st) return;
    const dx = s.aimStart.x - s.aimCur.x;
    const dy = s.aimStart.y - s.aimCur.y;
    const mag = Math.hypot(dx, dy);
    if (mag < 12) return;
    const power = Math.min(920, mag * 6.8);
    st.vx = (dx / mag) * power;
    st.vy = (dy / mag) * power;
    s.moving = true;
    s.pocketedThisTurn = [];
  };

  return (
    <div className="w-full max-w-[540px] mx-auto space-y-2.5 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1a1109] border border-amber-500/30 text-xs font-bold tabular-nums">
        <span className={hud.turn === 0 ? 'text-amber-300' : 'text-zinc-400'}>P1 White: {hud.p1}</span>
        <span className="text-zinc-200 truncate px-2">{hud.msg}</span>
        <span className={hud.turn === 1 ? 'text-cyan-300' : 'text-zinc-400'}>{twoPlayer ? 'P2' : 'AI'} Black: {hud.p2}</span>
      </div>

      <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-2xl border-2 border-amber-800/70">
        <canvas
          ref={canvasRef}
          width={BOARD}
          height={BOARD}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          className="w-full h-full touch-none cursor-crosshair"
        />

        {phase === 'title' && (
          <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-6 text-center gap-3">
            <h3 className="text-3xl font-black text-amber-300">CARROM PRO</h3>
            <p className="text-xs text-zinc-200 max-w-xs">
              Classic wooden board with Queen (+50), White & Black coins. Pull back from striker to shoot!
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                data-start="true"
                onClick={() => startGame(false)}
                className="px-5 py-2.5 rounded-xl bg-amber-400 text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" /> Vs Smart AI
              </button>
              <button
                type="button"
                onClick={() => startGame(true)}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-4 h-4" /> 2P Pass & Play
              </button>
            </div>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="text-2xl font-black text-amber-300">{hud.msg}</div>
            <div className="text-sm font-bold text-white tabular-nums">P1: {hud.p1} · {twoPlayer ? 'P2' : 'AI'}: {hud.p2}</div>
            <button
              type="button"
              onClick={() => startGame(twoPlayer)}
              className="px-6 py-2.5 rounded-xl bg-amber-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Play Again
            </button>
          </div>
        )}
      </div>

      {phase === 'playing' && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => startGame(twoPlayer)}
            className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3 h-3" /> Restart Match
          </button>
        </div>
      )}
    </div>
  );
};

export default CarromProGame;
