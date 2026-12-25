import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

interface Fighter {
  x: number;
  hp: number;
  energy: number;
  blocking: boolean;
  acting: 'idle' | 'light' | 'heavy' | 'dash' | 'surge';
  actTimer: number;
  facing: 1 | -1;
}

interface CyberBladeDuelGameProps {
  twoPlayerLocal: boolean;
  skinPrimary: string;
  onFinish: (result: { won: boolean; score: number }) => void;
  onlineSync?: {
    localSlot: 0 | 1;
    sendAction: (action: 'left' | 'right' | 'light' | 'heavy' | 'block' | 'dash' | 'surge' | 'reset') => void;
    incomingAction: { action: string; ts: number } | null;
  };
}

export const CyberBladeDuelGame: React.FC<CyberBladeDuelGameProps> = ({
  twoPlayerLocal,
  skinPrimary,
  onFinish,
  onlineSync,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [rounds, setRounds] = useState<[number, number]>([0, 0]);
  const [banner, setBanner] = useState('Best of 3 • Neon Sparks Arena');
  const ref = useRef({
    p1: { x: 95, hp: 100, energy: 50, blocking: false, acting: 'idle', actTimer: 0, facing: 1 } as Fighter,
    p2: { x: 305, hp: 100, energy: 50, blocking: false, acting: 'idle', actTimer: 0, facing: -1 } as Fighter,
    sparks: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>,
    rounds: [0, 0] as [number, number],
    running: false,
    aiCd: 0,
  });

  const resetRound = (fullReset = false) => {
    const s = ref.current;
    s.p1 = { x: 95, hp: 100, energy: 50, blocking: false, acting: 'idle', actTimer: 0, facing: 1 };
    s.p2 = { x: 305, hp: 100, energy: 50, blocking: false, acting: 'idle', actTimer: 0, facing: -1 };
    s.sparks = [];
    if (fullReset) {
      s.rounds = [0, 0];
      setRounds([0, 0]);
      setBanner('Round 1 — Fight!');
    }
    s.running = true;
    setStatus('playing');
  };

  const spawnSparks = (x: number, y: number, color: string, count = 12) => {
    for (let i = 0; i < count; i++) {
      ref.current.sparks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.7) * 7,
        life: 20 + Math.random() * 14,
        color,
      });
    }
  };

  const performAction = (who: 0 | 1, action: 'left' | 'right' | 'light' | 'heavy' | 'block' | 'dash' | 'surge') => {
    const s = ref.current;
    if (!s.running) return;
    const me = who === 0 ? s.p1 : s.p2;
    const foe = who === 0 ? s.p2 : s.p1;
    me.facing = foe.x >= me.x ? 1 : -1;

    if (action === 'left') {
      me.x = Math.max(30, me.x - 24);
      return;
    }
    if (action === 'right') {
      me.x = Math.min(370, me.x + 24);
      return;
    }
    if (action === 'block') {
      me.blocking = true;
      me.actTimer = 22;
      return;
    }
    if (action === 'dash') {
      me.acting = 'dash';
      me.actTimer = 12;
      me.x = Math.max(30, Math.min(370, me.x + me.facing * 56));
      spawnSparks(me.x, 165, '#38bdf8', 8);
      return;
    }
    if (me.actTimer > 0) return;

    let dmg = 0;
    let range = 70;
    let cost = 0;
    let color = who === 0 ? skinPrimary : '#06b6d4';
    if (action === 'light') {
      dmg = 10;
      range = 78;
      me.acting = 'light';
      me.actTimer = 14;
      me.energy = Math.min(100, me.energy + 12);
    } else if (action === 'heavy') {
      if (me.energy < 20) return;
      dmg = 20;
      range = 92;
      cost = 20;
      me.acting = 'heavy';
      me.actTimer = 22;
    } else if (action === 'surge') {
      if (me.energy < 60) return;
      dmg = 34;
      range = 130;
      cost = 60;
      color = '#facc15';
      me.acting = 'surge';
      me.actTimer = 26;
    }
    me.energy = Math.max(0, me.energy - cost);

    if (Math.abs(me.x - foe.x) <= range) {
      const dealt = foe.blocking ? Math.round(dmg * 0.25) : dmg;
      foe.hp = Math.max(0, foe.hp - dealt);
      foe.x = Math.max(30, Math.min(370, foe.x + me.facing * (foe.blocking ? 8 : 20)));
      spawnSparks(foe.x, 145, color, action === 'surge' ? 24 : 12);
      triggerArcadeHaptic(action === 'surge' ? 35 : 14);
      if (foe.hp <= 0) {
        const nextRounds: [number, number] = [s.rounds[0], s.rounds[1]];
        nextRounds[who] += 1;
        s.rounds = nextRounds;
        setRounds(nextRounds);
        if (nextRounds[who] >= 2) {
          s.running = false;
          setStatus('over');
          const won = onlineSync ? who === onlineSync.localSlot : who === 0;
          setBanner(who === 0 ? '🏆 Player 1 Wins the Match!' : twoPlayerLocal || onlineSync ? '🏆 Player 2 Wins!' : 'Defeat! Try Again');
          onFinish({ won, score: won ? 380 + nextRounds[who] * 50 : 110 });
        } else {
          setBanner(`Round ${nextRounds[0] + nextRounds[1] + 1}!`);
          window.setTimeout(() => resetRound(false), 750);
        }
      }
    }
  };

  useEffect(() => {
    if (!onlineSync?.incomingAction) return;
    const act = onlineSync.incomingAction.action;
    const foeSlot: 0 | 1 = onlineSync.localSlot === 0 ? 1 : 0;
    if (act === 'reset') {
      resetRound(true);
      return;
    }
    if (['left', 'right', 'light', 'heavy', 'block', 'dash', 'surge'].includes(act)) {
      performAction(foeSlot, act as 'left' | 'right' | 'light' | 'heavy' | 'block' | 'dash' | 'surge');
    }
  }, [onlineSync?.incomingAction]);

  const localSlot: 0 | 1 = onlineSync ? onlineSync.localSlot : 0;
  const triggerLocal = (who: 0 | 1, action: 'left' | 'right' | 'light' | 'heavy' | 'block' | 'dash' | 'surge') => {
    performAction(who, action);
    if (onlineSync && who === onlineSync.localSlot) {
      onlineSync.sendAction(action);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const drawFighter = (f: Fighter, color: string) => {
      ctx.save();
      ctx.translate(f.x, 195);
      // Neon aura
      ctx.strokeStyle = f.blocking ? '#facc15' : color;
      ctx.lineWidth = f.blocking ? 5 : 3.5;
      ctx.shadowColor = f.blocking ? '#facc15' : color;
      ctx.shadowBlur = 10;
      // Head
      ctx.beginPath();
      ctx.arc(0, -68, 12, 0, Math.PI * 2);
      ctx.stroke();
      // Torso
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(0, -24);
      ctx.stroke();
      // Legs
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(-14, 0);
      ctx.moveTo(0, -24);
      ctx.lineTo(14, 0);
      ctx.stroke();
      // Cyber blade arm
      const bladeLen = f.acting === 'surge' ? 68 : f.acting === 'heavy' ? 52 : f.acting === 'light' ? 44 : 26;
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(f.facing * bladeLen, f.acting === 'light' || f.acting === 'heavy' ? -42 : -32);
      ctx.stroke();
      ctx.restore();
    };

    const loop = () => {
      const s = ref.current;
      ctx.fillStyle = '#070812';
      ctx.fillRect(0, 0, 400, 230);

      // Floor grid
      ctx.strokeStyle = 'rgba(139,92,246,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 196);
      ctx.lineTo(400, 196);
      ctx.stroke();

      // Update timers
      [s.p1, s.p2].forEach((f) => {
        if (f.actTimer > 0) {
          f.actTimer -= 1;
          if (f.actTimer === 0) {
            f.acting = 'idle';
            f.blocking = false;
          }
        }
        f.energy = Math.min(100, f.energy + 0.08);
      });

      // AI controller
      if (s.running && !twoPlayerLocal && !onlineSync) {
        s.aiCd += 1;
        if (s.aiCd >= 24) {
          s.aiCd = 0;
          const dist = Math.abs(s.p2.x - s.p1.x);
          if (dist > 82) {
            performAction(1, s.p2.x > s.p1.x ? 'left' : 'right');
          } else {
            const r = Math.random();
            if (s.p2.energy >= 60 && r < 0.25) performAction(1, 'surge');
            else if (s.p2.energy >= 20 && r < 0.5) performAction(1, 'heavy');
            else if (r < 0.72) performAction(1, 'light');
            else performAction(1, 'block');
          }
        }
      }

      // Draw HP/Energy bars
      const drawBar = (x: number, w: number, hp: number, en: number, color: string, alignRight = false) => {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x, 14, w, 10);
        const hw = (w * hp) / 100;
        ctx.fillStyle = color;
        ctx.fillRect(alignRight ? x + (w - hw) : x, 14, hw, 10);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(x, 28, w, 5);
        const ew = (w * en) / 100;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(alignRight ? x + (w - ew) : x, 28, ew, 5);
      };
      drawBar(14, 155, s.p1.hp, s.p1.energy, skinPrimary);
      drawBar(231, 155, s.p2.hp, s.p2.energy, '#06b6d4', true);

      drawFighter(s.p1, skinPrimary);
      drawFighter(s.p2, '#06b6d4');

      // Neon sparks
      s.sparks = s.sparks.filter((sp) => {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.25;
        sp.life -= 1;
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.max(0, sp.life / 30);
        ctx.fillRect(sp.x, sp.y, 4, 4);
        ctx.globalAlpha = 1;
        return sp.life > 0;
      });

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [skinPrimary, twoPlayerLocal, onlineSync]);

  const renderControls = (who: 0 | 1, label: string, accent: string) => (
    <div className="w-full max-w-[400px] p-2 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
      <div className="text-[10px] font-black uppercase tracking-wider" style={{ color: accent }}>{label}</div>
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
        {([
          { act: 'left', label: '←' },
          { act: 'right', label: '→' },
          { act: 'dash', label: 'Dash' },
          { act: 'block', label: 'Block' },
          { act: 'light', label: 'Light' },
          { act: 'heavy', label: 'Heavy' },
          { act: 'surge', label: 'Surge' },
        ] as const).map((b) => (
          <button
            key={`${who}-${b.act}`}
            type="button"
            disabled={status !== 'playing'}
            onClick={() => triggerLocal(who, b.act)}
            className="py-2 px-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-[10px] font-black cursor-pointer"
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-2.5 w-full">
      <div className="flex items-center justify-between w-full max-w-[400px] px-1 text-[11px] font-black">
        <span style={{ color: skinPrimary }}>P1: {rounds[0]}/2</span>
        <span className="text-zinc-300 truncate">{banner}</span>
        <span className="text-cyan-300">P2: {rounds[1]}/2</span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-[0_0_28px_rgba(255,30,86,0.2)]">
        <canvas ref={canvasRef} width={400} height={230} className="w-[320px] sm:w-[400px] h-auto block" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <h4 className="text-lg font-black text-white">⚔ Cyber Blade Duel</h4>
            <p className="text-[11px] text-zinc-300">{banner}</p>
            <button
              type="button"
              onClick={() => {
                resetRound(true);
                onlineSync?.sendAction('reset');
              }}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#ff1e56] to-[#06b6d4] text-white text-xs font-black cursor-pointer"
            >
              {status === 'ready' ? <Play className="w-4 h-4 fill-white" /> : <RotateCcw className="w-4 h-4" />}
              {status === 'ready' ? 'Start Duel' : 'Rematch'}
            </button>
          </div>
        )}
      </div>
      {renderControls(localSlot, twoPlayerLocal ? 'Player 1 Controls' : 'Your Fighter Controls', localSlot === 0 ? skinPrimary : '#06b6d4')}
      {twoPlayerLocal && !onlineSync && renderControls(1, 'Player 2 Controls', '#06b6d4')}
    </div>
  );
};
