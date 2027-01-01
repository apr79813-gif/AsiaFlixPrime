import React, { useEffect, useRef, useState, useCallback } from 'react';
import { RotateCcw, Play } from 'lucide-react';

interface BubblePopGameProps {
  onFinish: (result: { won: boolean; score: number }) => void;
}

const W = 440;
const H = 560;
const COLS = 10;
const R = 21;
const ROW_H = 37;
const COLORS = ['#ef4444', '#38bdf8', '#22c55e', '#facc15', '#a855f7'];
type SpecialType = 'normal' | 'rainbow' | 'bomb';

interface Cell {
  color: string;
}

export const BubblePopGame: React.FC<BubblePopGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'over'>('title');
  const [hud, setHud] = useState({ score: 0, level: 1, nextColor: COLORS[0], special: 'normal' as SpecialType });

  const stateRef = useRef({
    grid: [] as Array<Array<Cell | null>>,
    angle: -Math.PI / 2,
    curColor: COLORS[0],
    curSpecial: 'normal' as SpecialType,
    nextColor: COLORS[1],
    nextSpecial: 'normal' as SpecialType,
    shot: null as null | { x: number; y: number; vx: number; vy: number; color: string; special: SpecialType },
    score: 0,
    level: 1,
    shotsFired: 0,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
  });

  const makeLevel = useCallback((lvl: number) => {
    const rows = Math.min(8, 4 + lvl);
    const grid: Array<Array<Cell | null>> = [];
    for (let r = 0; r < rows; r++) {
      const row: Array<Cell | null> = [];
      const count = r % 2 === 1 ? COLS - 1 : COLS;
      for (let c = 0; c < count; c++) {
        row.push({ color: COLORS[Math.floor(Math.random() * Math.min(COLORS.length, 3 + Math.min(2, lvl)))] });
      }
      grid.push(row);
    }
    return grid;
  }, []);

  const cellPos = (r: number, c: number) => ({
    x: R + 10 + c * (R * 2) + (r % 2 === 1 ? R : 0),
    y: R + 14 + r * ROW_H,
  });

  const rollNext = (): { color: string; special: SpecialType } => {
    const rnd = Math.random();
    if (rnd < 0.08) return { color: '#ffffff', special: 'rainbow' };
    if (rnd < 0.14) return { color: '#fb923c', special: 'bomb' };
    return { color: COLORS[Math.floor(Math.random() * COLORS.length)], special: 'normal' };
  };

  const startGame = useCallback((lvl = 1) => {
    const s = stateRef.current;
    s.level = lvl;
    if (lvl === 1) s.score = 0;
    s.grid = makeLevel(lvl);
    s.shot = null;
    s.shotsFired = 0;
    s.particles = [];
    s.curColor = COLORS[0];
    s.curSpecial = 'normal';
    const nxt = rollNext();
    s.nextColor = nxt.color;
    s.nextSpecial = nxt.special;
    setHud({ score: s.score, level: lvl, nextColor: s.nextColor, special: s.curSpecial });
    setPhase('playing');
  }, [makeLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const getNeighbors = (r: number, c: number): Array<[number, number]> => {
      const odd = r % 2 === 1;
      const offs = odd
        ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]]
        : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
      const out: Array<[number, number]> = [];
      for (const [dr, dc] of offs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < stateRef.current.grid.length && nc >= 0 && nc < stateRef.current.grid[nr].length) {
          out.push([nr, nc]);
        }
      }
      return out;
    };

    const spawnBurst = (x: number, y: number, color: string) => {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 140;
        stateRef.current.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life: 0.45 });
      }
    };

    const snapBubble = (sx: number, sy: number, color: string, special: SpecialType) => {
      const s = stateRef.current;
      let bestR = Math.max(0, Math.round((sy - (R + 14)) / ROW_H));
      while (s.grid.length <= bestR) {
        s.grid.push(Array(s.grid.length % 2 === 1 ? COLS - 1 : COLS).fill(null));
      }
      const maxC = s.grid[bestR].length - 1;
      let bestC = Math.max(0, Math.min(maxC, Math.round((sx - (R + 10) - (bestR % 2 === 1 ? R : 0)) / (R * 2))));
      if (s.grid[bestR][bestC]) {
        bestR++;
        while (s.grid.length <= bestR) s.grid.push(Array(s.grid.length % 2 === 1 ? COLS - 1 : COLS).fill(null));
        bestC = Math.min(s.grid[bestR].length - 1, bestC);
      }

      if (special === 'bomb') {
        const pos = cellPos(bestR, bestC);
        spawnBurst(pos.x, pos.y, '#fb923c');
        for (const [nr, nc] of getNeighbors(bestR, bestC)) {
          if (s.grid[nr][nc]) {
            const np = cellPos(nr, nc);
            spawnBurst(np.x, np.y, s.grid[nr][nc]!.color);
            s.grid[nr][nc] = null;
            s.score += 35;
          }
        }
      } else {
        s.grid[bestR][bestC] = { color };
        const targetColor = special === 'rainbow' ? (getNeighbors(bestR, bestC).map(([nr, nc]) => s.grid[nr][nc]?.color).find(Boolean) || color) : color;
        // BFS match-3+
        const queue: Array<[number, number]> = [[bestR, bestC]];
        const visited = new Set<string>([`${bestR},${bestC}`]);
        const matched: Array<[number, number]> = [];
        while (queue.length > 0) {
          const [r, c] = queue.shift()!;
          matched.push([r, c]);
          for (const [nr, nc] of getNeighbors(r, c)) {
            const key = `${nr},${nc}`;
            if (visited.has(key)) continue;
            const cell = s.grid[nr][nc];
            if (cell && (cell.color === targetColor || (r === bestR && c === bestC && special === 'rainbow'))) {
              visited.add(key);
              queue.push([nr, nc]);
            }
          }
        }
        if (matched.length >= 3 || special === 'rainbow') {
          for (const [mr, mc] of matched) {
            const np = cellPos(mr, mc);
            spawnBurst(np.x, np.y, s.grid[mr][mc]?.color || targetColor);
            s.grid[mr][mc] = null;
            s.score += 30;
          }
        }
      }

      // Drop floating clusters disconnected from row 0
      const connected = new Set<string>();
      const q: Array<[number, number]> = [];
      for (let c = 0; c < (s.grid[0]?.length || 0); c++) {
        if (s.grid[0][c]) {
          q.push([0, c]);
          connected.add(`0,${c}`);
        }
      }
      while (q.length > 0) {
        const [r, c] = q.shift()!;
        for (const [nr, nc] of getNeighbors(r, c)) {
          const k = `${nr},${nc}`;
          if (!connected.has(k) && s.grid[nr][nc]) {
            connected.add(k);
            q.push([nr, nc]);
          }
        }
      }
      let remaining = 0;
      for (let r = 0; r < s.grid.length; r++) {
        for (let c = 0; c < s.grid[r].length; c++) {
          if (s.grid[r][c] && !connected.has(`${r},${c}`)) {
            const np = cellPos(r, c);
            spawnBurst(np.x, np.y, s.grid[r][c]!.color);
            s.grid[r][c] = null;
            s.score += 45;
          } else if (s.grid[r][c]) {
            remaining++;
            if (cellPos(r, c).y > H - 108) {
              setPhase('over');
              onFinish({ won: false, score: s.score });
              return;
            }
          }
        }
      }
      if (remaining === 0) {
        s.score += 300;
        startGame(s.level + 1);
        return;
      }

      s.curColor = s.nextColor;
      s.curSpecial = s.nextSpecial;
      const nxt = rollNext();
      s.nextColor = nxt.color;
      s.nextSpecial = nxt.special;
      setHud({ score: s.score, level: s.level, nextColor: s.nextColor, special: s.curSpecial });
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

      ctx.fillStyle = '#0c1022';
      ctx.fillRect(0, 0, W, H);

      // Move active bubble
      if (s.shot) {
        const sh = s.shot;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        if (sh.x - R < 6) { sh.x = R + 6; sh.vx = Math.abs(sh.vx); }
        if (sh.x + R > W - 6) { sh.x = W - R - 6; sh.vx = -Math.abs(sh.vx); }
        let hit = sh.y <= R + 14;
        if (!hit) {
          for (let r = 0; r < s.grid.length && !hit; r++) {
            for (let c = 0; c < s.grid[r].length; c++) {
              if (!s.grid[r][c]) continue;
              const p = cellPos(r, c);
              if (Math.hypot(sh.x - p.x, sh.y - p.y) < R * 1.85) {
                hit = true;
                break;
              }
            }
          }
        }
        if (hit) {
          s.shot = null;
          snapBubble(sh.x, sh.y, sh.color, sh.special);
        }
      }

      // Draw Grid Bubbles
      for (let r = 0; r < s.grid.length; r++) {
        for (let c = 0; c < s.grid[r].length; c++) {
          const cell = s.grid[r][c];
          if (!cell) continue;
          const p = cellPos(r, c);
          ctx.fillStyle = cell.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, R - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(p.x - 6, p.y - 6, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Danger line
      ctx.strokeStyle = 'rgba(239,68,68,0.4)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, H - 96);
      ctx.lineTo(W, H - 96);
      ctx.stroke();
      ctx.setLineDash([]);

      // Live dotted bounce trajectory line
      const cannonX = W / 2;
      const cannonY = H - 38;
      if (phase === 'playing' && !s.shot) {
        let tx = cannonX;
        let ty = cannonY;
        let vx = Math.cos(s.angle) * 14;
        const vy = Math.sin(s.angle) * 14;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let step = 0; step < 34; step++) {
          tx += vx;
          ty += vy;
          if (tx < R + 6 || tx > W - R - 6) vx = -vx;
          if (ty < 20) break;
          ctx.beginPath();
          ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Active shot
      if (s.shot) {
        ctx.fillStyle = s.shot.color;
        ctx.beginPath();
        ctx.arc(s.shot.x, s.shot.y, R - 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Current cannon bubble
      ctx.fillStyle = s.curColor;
      ctx.beginPath();
      ctx.arc(cannonX, cannonY, R - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.curSpecial === 'rainbow' ? '#f472b6' : s.curSpecial === 'bomb' ? '#fde047' : '#fff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      if (s.curSpecial !== 'normal') {
        ctx.fillStyle = '#000';
        ctx.font = 'bold 12px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(s.curSpecial === 'bomb' ? 'B' : 'R', cannonX, cannonY + 4);
      }

      // Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, pt.life * 2);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, onFinish, startGame]);

  const aimAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    const ang = Math.atan2(Math.min(H - 64, y) - (H - 38), x - W / 2);
    stateRef.current.angle = Math.max(-Math.PI + 0.18, Math.min(-0.18, ang));
  };

  const fire = () => {
    const s = stateRef.current;
    if (phase !== 'playing' || s.shot) return;
    s.shot = {
      x: W / 2,
      y: H - 38,
      vx: Math.cos(s.angle) * 760,
      vy: Math.sin(s.angle) * 760,
      color: s.curColor,
      special: s.curSpecial,
    };
  };

  return (
    <div className="w-full max-w-[460px] mx-auto space-y-2.5 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0e1429] border border-white/15 text-xs font-bold tabular-nums">
        <span>Level <span className="text-cyan-300">{hud.level}</span></span>
        <span>Score <span className="text-amber-300">{hud.score}</span></span>
        <span className="inline-flex items-center gap-1.5">
          Next <span className="w-4 h-4 rounded-full border border-white" style={{ backgroundColor: hud.nextColor }} />
        </span>
      </div>

      <div className="relative w-full aspect-[440/560] rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={aimAt}
          onPointerDown={(e) => { aimAt(e); fire(); }}
          className="w-full h-full touch-none cursor-crosshair"
        />

        {phase === 'title' && (
          <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-6 text-center gap-3">
            <h3 className="text-3xl font-black text-cyan-300">BUBBLE POP ARCADE</h3>
            <p className="text-xs text-zinc-200 max-w-xs">
              Match 3+ bubbles to pop & drop clusters. Watch for Rainbow (R) & Bomb (B) power-up balls!
            </p>
            <button
              type="button"
              data-start="true"
              onClick={() => startGame(1)}
              className="px-7 py-2.5 rounded-xl bg-cyan-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-black" /> Start Popping
            </button>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="text-2xl font-black text-rose-400">Game Over</div>
            <div className="text-sm font-bold text-white tabular-nums">Score: {hud.score} · Level {hud.level}</div>
            <button
              type="button"
              onClick={() => startGame(1)}
              className="px-6 py-2.5 rounded-xl bg-cyan-400 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Play Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default BubblePopGame;
