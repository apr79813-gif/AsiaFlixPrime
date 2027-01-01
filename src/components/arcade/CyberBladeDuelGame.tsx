import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, RotateCcw, Volume2, VolumeX, Flame, Maximize2, Minimize2, ArrowLeft } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';
import { LandscapeGameStage } from './LandscapeGameStage';

export type StrikeAction = 'left' | 'right' | 'jump' | 'light' | 'heavy' | 'block' | 'dash' | 'surge';
export type AiDifficulty = 'rookie' | 'ronin' | 'ace';

interface ScarfNode {
  x: number;
  y: number;
}

interface Fighter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  ghostHp: number;
  energy: number;
  blocking: boolean;
  acting: 'idle' | 'light' | 'heavy' | 'jumpkick' | 'dash' | 'surge' | 'hurt' | 'ko';
  actTimer: number;
  actTotal: number;
  hitFlash: number;
  facing: 1 | -1;
  comboCount: number;
  comboTimer: number;
  walkPhase: number;
  scarf: ScarfNode[];
}

interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  life: number;
  maxLife: number;
  acting: Fighter['acting'];
}

interface SlashArc {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  radius: number;
  startAngle: number;
  endAngle: number;
  life: number;
  maxLife: number;
  thickness: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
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

const ARENA_W = 800;
const ARENA_H = 450;
const FLOOR_Y = 368;
const MIN_X = 68;
const MAX_X = ARENA_W - 68;

function makeScarf(x: number, y: number): ScarfNode[] {
  return Array.from({ length: 6 }, (_, i) => ({ x: x - i * 9, y }));
}

function makeFighter(x: number, facing: 1 | -1): Fighter {
  return {
    x,
    y: 0,
    vx: 0,
    vy: 0,
    hp: 100,
    ghostHp: 100,
    energy: 45,
    blocking: false,
    acting: 'idle',
    actTimer: 0,
    actTotal: 0,
    hitFlash: 0,
    facing,
    comboCount: 0,
    comboTimer: 0,
    walkPhase: 0,
    scarf: makeScarf(x, FLOOR_Y - 102),
  };
}

function createStrikeAudio() {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    if (typeof window === 'undefined') return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) => {
    const c = ensure();
    if (!c) return;
    try {
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  };

  return {
    slash: (heavy = false) => {
      tone(heavy ? 420 : 680, heavy ? 0.16 : 0.1, 'sawtooth', 0.06, heavy ? 120 : 210);
    },
    hit: (crit = false) => {
      tone(crit ? 190 : 140, crit ? 0.2 : 0.13, 'square', crit ? 0.11 : 0.08, 48);
      tone(crit ? 920 : 540, 0.09, 'triangle', 0.08, 180, 0.02);
    },
    block: () => tone(980, 0.11, 'triangle', 0.08, 1480),
    dash: () => tone(310, 0.12, 'sine', 0.07, 740),
    surge: () => {
      tone(120, 0.38, 'sawtooth', 0.12, 620);
      tone(880, 0.32, 'triangle', 0.1, 220, 0.08);
    },
    ko: () => {
      tone(160, 0.65, 'sawtooth', 0.13, 44);
      tone(320, 0.5, 'triangle', 0.09, 110, 0.05);
    },
  };
}

export const CyberBladeDuelGame: React.FC<CyberBladeDuelGameProps> = ({
  twoPlayerLocal,
  skinPrimary,
  onFinish,
  onlineSync,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rounds, setRounds] = useState<[number, number]>([0, 0]);
  const [banner, setBanner] = useState('Best of 3 • Cyber Dojo Rooftop');
  const [difficulty, setDifficulty] = useState<AiDifficulty>('ronin');
  const [muted, setMuted] = useState(false);

  const enterImmersiveFullscreen = useCallback(() => {
    try {
      const mobile = window.innerWidth < 1024 ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
      const el = mobile ? document.documentElement : stageRef.current || document.documentElement;
      if (el && !document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      }
      const orient = (window.screen as unknown as { orientation?: { lock?: (m: string) => Promise<void> } })?.orientation;
      if (orient?.lock && window.innerWidth < 1024) {
        orient.lock('landscape').catch(() => {});
      }
    } catch {}
  }, []);

  const exitImmersiveFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      const orient = (window.screen as unknown as { orientation?: { unlock?: () => void } })?.orientation;
      if (orient?.unlock) orient.unlock();
    } catch {}
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      exitImmersiveFullscreen();
    } else {
      enterImmersiveFullscreen();
    }
  }, [enterImmersiveFullscreen, exitImmersiveFullscreen]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      exitImmersiveFullscreen();
    };
  }, [exitImmersiveFullscreen]);

  const audioRef = useRef<ReturnType<typeof createStrikeAudio> | null>(null);
  const propsRef = useRef({ twoPlayerLocal, skinPrimary, onFinish, onlineSync, difficulty, muted });
  propsRef.current = { twoPlayerLocal, skinPrimary, onFinish, onlineSync, difficulty, muted };

  const simRef = useRef({
    p1: makeFighter(220, 1),
    p2: makeFighter(580, -1),
    rounds: [0, 0] as [number, number],
    running: false,
    roundEnding: false,
    koSlowMo: 0,
    koText: '',
    hitstop: 0,
    shake: 0,
    time: 0,
    aiCd: 0.4,
    afterimages: [] as Afterimage[],
    slashes: [] as SlashArc[],
    shockwaves: [] as Shockwave[],
    sparks: [] as Spark[],
    texts: [] as FloatingText[],
    keys: new Set<string>(),
    rain: Array.from({ length: 48 }, () => ({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      len: 14 + Math.random() * 18,
      spd: 460 + Math.random() * 240,
    })),
    embers: Array.from({ length: 18 }, () => ({
      x: Math.random() * ARENA_W,
      y: 120 + Math.random() * 260,
      vx: 16 + Math.random() * 26,
      vy: -14 - Math.random() * 24,
      r: 1.4 + Math.random() * 2.2,
    })),
  });

  const getAudio = () => {
    if (!audioRef.current) audioRef.current = createStrikeAudio();
    return propsRef.current.muted ? null : audioRef.current;
  };

  const spawnSparks = (x: number, y: number, color: string, count = 16, speed = 320) => {
    const s = simRef.current;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      s.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        color,
        size: 2 + Math.random() * 3.5,
      });
    }
  };

  const spawnText = (x: number, y: number, text: string, color: string, scale = 1) => {
    simRef.current.texts.push({ x, y, vy: -68, text, color, scale, life: 0.9, maxLife: 0.9 });
  };

  const resetRound = useCallback((fullReset = false) => {
    const s = simRef.current;
    s.p1 = makeFighter(220, 1);
    s.p2 = makeFighter(580, -1);
    s.afterimages = [];
    s.slashes = [];
    s.shockwaves = [];
    s.sparks = [];
    s.texts = [];
    s.hitstop = 0;
    s.shake = 0;
    s.koSlowMo = 0;
    s.koText = '';
    s.roundEnding = false;
    s.aiCd = 0.45;
    if (fullReset) {
      s.rounds = [0, 0];
      setRounds([0, 0]);
      setBanner('Round 1 — FIGHT!');
      if (typeof window !== 'undefined' && (window.innerWidth < 900 || navigator.maxTouchPoints > 0)) {
        window.setTimeout(() => enterImmersiveFullscreen(), 30);
      }
    }
    s.running = true;
    setStatus('playing');
  }, [enterImmersiveFullscreen]);

  const performAction = useCallback((who: 0 | 1, action: StrikeAction) => {
    const s = simRef.current;
    if (!s.running || s.roundEnding) return;
    const me = who === 0 ? s.p1 : s.p2;
    const foe = who === 0 ? s.p2 : s.p1;
    const myColor = who === 0 ? propsRef.current.skinPrimary || '#ff2a6d' : '#06b6d4';

    if (me.acting === 'hurt' || me.acting === 'ko') return;
    me.facing = foe.x >= me.x ? 1 : -1;

    if (action === 'left') {
      me.vx = -320;
      return;
    }
    if (action === 'right') {
      me.vx = 320;
      return;
    }
    if (action === 'jump') {
      if (me.y <= 1) {
        me.vy = 540;
        spawnSparks(me.x, FLOOR_Y - 4, myColor, 6, 150);
      }
      return;
    }
    if (action === 'block') {
      me.blocking = true;
      me.actTimer = 0.46;
      me.actTotal = 0.46;
      me.acting = 'idle';
      return;
    }
    if (action === 'dash') {
      if (me.actTimer > 0.12) return;
      me.acting = 'dash';
      me.actTimer = 0.24;
      me.actTotal = 0.24;
      const dir = me.facing;
      for (let g = 0; g < 4; g++) {
        s.afterimages.push({
          x: me.x + dir * g * 26,
          y: me.y,
          facing: dir,
          color: myColor,
          life: 0.28 - g * 0.04,
          maxLife: 0.28,
          acting: 'dash',
        });
      }
      me.x = Math.max(MIN_X, Math.min(MAX_X, me.x + dir * 112));
      me.vx = dir * 180;
      spawnSparks(me.x, FLOOR_Y - me.y - 60, '#38bdf8', 10, 220);
      getAudio()?.dash();
      return;
    }

    if (me.actTimer > 0.08) return;

    const airborne = me.y > 22;
    let dmg = 0;
    let range = 128;
    let cost = 0;
    let hitColor = myColor;
    let isCrit = false;

    if (action === 'light') {
      if (airborne) {
        dmg = 14;
        range = 136;
        me.acting = 'jumpkick';
        me.actTimer = 0.28;
        me.actTotal = 0.28;
        me.vx = me.facing * 240;
      } else {
        dmg = 11;
        range = 132;
        me.acting = 'light';
        me.actTimer = 0.22;
        me.actTotal = 0.22;
        me.vx = me.facing * 90;
      }
      me.energy = Math.min(100, me.energy + 14);
      getAudio()?.slash(false);
      s.slashes.push({
        x: me.x + me.facing * 28,
        y: FLOOR_Y - me.y - 68,
        facing: me.facing,
        color: myColor,
        radius: 82,
        startAngle: -1.1,
        endAngle: 0.8,
        life: 0.2,
        maxLife: 0.2,
        thickness: 14,
      });
    } else if (action === 'heavy') {
      if (me.energy < 20) {
        spawnText(me.x, FLOOR_Y - me.y - 140, 'LOW ENERGY', '#94a3b8', 0.72);
        return;
      }
      dmg = 22;
      range = 152;
      cost = 20;
      isCrit = true;
      me.acting = 'heavy';
      me.actTimer = 0.36;
      me.actTotal = 0.36;
      me.vx = me.facing * 180;
      getAudio()?.slash(true);
      s.slashes.push({
        x: me.x + me.facing * 32,
        y: FLOOR_Y - me.y - 72,
        facing: me.facing,
        color: '#fbbf24',
        radius: 108,
        startAngle: -1.5,
        endAngle: 1.0,
        life: 0.28,
        maxLife: 0.28,
        thickness: 22,
      });
    } else if (action === 'surge') {
      if (me.energy < 60) {
        spawnText(me.x, FLOOR_Y - me.y - 140, 'NEED 60% SURGE', '#facc15', 0.72);
        return;
      }
      dmg = me.energy >= 95 ? 42 : 34;
      range = 240;
      cost = me.energy >= 95 ? 100 : 60;
      hitColor = '#fde047';
      isCrit = true;
      me.acting = 'surge';
      me.actTimer = 0.48;
      me.actTotal = 0.48;
      for (let g = 0; g < 5; g++) {
        s.afterimages.push({
          x: me.x + me.facing * g * 20,
          y: me.y,
          facing: me.facing,
          color: '#fde047',
          life: 0.38 - g * 0.05,
          maxLife: 0.38,
          acting: 'surge',
        });
      }
      me.x = Math.max(MIN_X, Math.min(MAX_X, me.x + me.facing * 88));
      s.shockwaves.push({
        x: me.x + me.facing * 34,
        y: FLOOR_Y - me.y - 70,
        r: 18,
        maxR: 165,
        color: '#fde047',
        life: 0.42,
        maxLife: 0.42,
      });
      s.slashes.push({
        x: me.x + me.facing * 45,
        y: FLOOR_Y - me.y - 70,
        facing: me.facing,
        color: '#fde047',
        radius: 145,
        startAngle: -1.8,
        endAngle: 1.4,
        life: 0.34,
        maxLife: 0.34,
        thickness: 30,
      });
      getAudio()?.surge();
      s.shake = Math.max(s.shake, 11);
    }

    me.energy = Math.max(0, me.energy - cost);
    me.blocking = false;

    const dx = Math.abs(me.x - foe.x);
    const dy = Math.abs(me.y - foe.y);
    if (dx <= range && dy <= 110) {
      if (foe.blocking) {
        const chip = Math.max(2, Math.round(dmg * 0.22));
        foe.hp = Math.max(0, foe.hp - chip);
        foe.vx = me.facing * 140;
        foe.energy = Math.min(100, foe.energy + 8);
        spawnSparks(foe.x - me.facing * 18, FLOOR_Y - foe.y - 74, '#38bdf8', 10, 220);
        spawnText(foe.x, FLOOR_Y - foe.y - 135, `BLOCKED -${chip}`, '#7dd3fc', 0.85);
        getAudio()?.block();
        s.hitstop = 0.035;
      } else {
        me.comboCount += 1;
        me.comboTimer = 2.4;
        const comboBonus = Math.min(12, (me.comboCount - 1) * 3);
        const dealt = dmg + comboBonus;
        foe.hp = Math.max(0, foe.hp - dealt);
        foe.hitFlash = 0.12;
        foe.acting = 'hurt';
        foe.actTimer = action === 'surge' ? 0.38 : action === 'heavy' ? 0.26 : 0.18;
        foe.actTotal = foe.actTimer;
        foe.vx = me.facing * (action === 'surge' ? 380 : action === 'heavy' ? 280 : 165);
        if (action === 'surge' || action === 'heavy') foe.vy = Math.max(foe.vy, 190);
        foe.energy = Math.min(100, foe.energy + 6);

        s.hitstop = action === 'surge' ? 0.08 : action === 'heavy' ? 0.062 : 0.042;
        s.shake = Math.max(s.shake, action === 'surge' ? 14 : action === 'heavy' ? 9 : 4.5);
        const impactX = (me.x + foe.x) * 0.5;
        const impactY = FLOOR_Y - foe.y - 72;
        spawnSparks(impactX, impactY, hitColor, action === 'surge' ? 30 : action === 'heavy' ? 20 : 12, 380);
        s.shockwaves.push({
          x: impactX,
          y: impactY,
          r: 10,
          maxR: action === 'surge' ? 120 : 68,
          color: hitColor,
          life: 0.26,
          maxLife: 0.26,
        });
        const label =
          action === 'surge'
            ? `-${dealt} SURGE!`
            : isCrit
            ? `-${dealt} CRIT!`
            : `-${dealt}`;
        spawnText(foe.x, FLOOR_Y - foe.y - 142, label, isCrit ? '#fde047' : '#ffffff', isCrit ? 1.25 : 1);
        getAudio()?.hit(isCrit);
        triggerArcadeHaptic(action === 'surge' ? 40 : isCrit ? 24 : 12);
      }

      if (foe.hp <= 0 && !s.roundEnding) {
        s.roundEnding = true;
        foe.acting = 'ko';
        foe.vy = 260;
        foe.vx = me.facing * 260;
        s.koSlowMo = 0.95;
        s.koText = 'K.O.!';
        s.shake = 16;
        getAudio()?.ko();
        triggerArcadeHaptic(55);

        const nextRounds: [number, number] = [s.rounds[0], s.rounds[1]];
        nextRounds[who] += 1;
        s.rounds = nextRounds;
        setRounds(nextRounds);

        window.setTimeout(() => {
          if (nextRounds[who] >= 2) {
            s.running = false;
            setStatus('over');
            const won = propsRef.current.onlineSync ? who === propsRef.current.onlineSync.localSlot : who === 0;
            const winText =
              who === 0
                ? 'PLAYER 1 VICTORIOUS!'
                : propsRef.current.twoPlayerLocal || propsRef.current.onlineSync
                ? 'PLAYER 2 VICTORIOUS!'
                : 'DEFEATED — REMATCH?';
            setBanner(winText);
            propsRef.current.onFinish({ won, score: won ? 420 + nextRounds[who] * 80 : 130 });
          } else {
            setBanner(`Round ${nextRounds[0] + nextRounds[1] + 1} — FIGHT!`);
            resetRound(false);
          }
        }, 1250);
      }
    }
  }, [resetRound]);

  useEffect(() => {
    if (!onlineSync?.incomingAction) return;
    const act = onlineSync.incomingAction.action;
    const foeSlot: 0 | 1 = onlineSync.localSlot === 0 ? 1 : 0;
    if (act === 'reset') {
      resetRound(true);
      return;
    }
    if (['left', 'right', 'light', 'heavy', 'block', 'dash', 'surge'].includes(act)) {
      performAction(foeSlot, act as StrikeAction);
    }
  }, [onlineSync?.incomingAction, onlineSync, performAction, resetRound]);

  const triggerLocal = (who: 0 | 1, action: StrikeAction) => {
    performAction(who, action);
    if (onlineSync && who === onlineSync.localSlot && action !== 'jump') {
      onlineSync.sendAction(action);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
        e.preventDefault();
      }
      if (!simRef.current.running) {
        if (k === 'enter') resetRound(true);
        return;
      }
      if (simRef.current.keys.has(k)) return;
      simRef.current.keys.add(k);

      const twoP = propsRef.current.twoPlayerLocal && !propsRef.current.onlineSync;
      const slot: 0 | 1 = propsRef.current.onlineSync ? propsRef.current.onlineSync.localSlot : 0;

      if (k === 'a' || (!twoP && k === 'arrowleft')) triggerLocal(slot, 'left');
      else if (k === 'd' || (!twoP && k === 'arrowright')) triggerLocal(slot, 'right');
      else if (k === 'w' || (!twoP && k === 'arrowup')) triggerLocal(slot, 'jump');
      else if (k === 's' || (!twoP && k === 'arrowdown')) triggerLocal(slot, 'block');
      else if (k === 'shift') triggerLocal(slot, 'dash');
      else if (k === 'f' || (!twoP && k === 'j')) triggerLocal(slot, 'light');
      else if (k === 'g' || (!twoP && k === 'k')) triggerLocal(slot, 'heavy');
      else if (k === 'h' || (!twoP && (k === 'l' || k === ' '))) triggerLocal(slot, 'surge');

      if (twoP) {
        if (k === 'arrowleft') triggerLocal(1, 'left');
        else if (k === 'arrowright') triggerLocal(1, 'right');
        else if (k === 'arrowup') triggerLocal(1, 'jump');
        else if (k === 'arrowdown') triggerLocal(1, 'block');
        else if (k === 'j') triggerLocal(1, 'light');
        else if (k === 'k') triggerLocal(1, 'heavy');
        else if (k === 'l') triggerLocal(1, 'surge');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys.delete(e.key.toLowerCase());
    };
    const clear = () => simRef.current.keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [performAction, resetRound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastTs = performance.now();

    const drawCityBackdrop = (time: number) => {
      const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
      sky.addColorStop(0, '#070417');
      sky.addColorStop(0.5, '#170c38');
      sky.addColorStop(1, '#361248');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, ARENA_W, FLOOR_Y);

      const moonX = 400;
      const moonY = 128;
      const mGlow = ctx.createRadialGradient(moonX, moonY, 34, moonX, moonY, 170);
      mGlow.addColorStop(0, 'rgba(254,240,138,0.45)');
      mGlow.addColorStop(0.5, 'rgba(244,63,94,0.16)');
      mGlow.addColorStop(1, 'rgba(7,4,23,0)');
      ctx.fillStyle = mGlow;
      ctx.beginPath(); ctx.arc(moonX, moonY, 170, 0, Math.PI * 2); ctx.fill();

      const moonDisc = ctx.createRadialGradient(moonX - 16, moonY - 16, 12, moonX, moonY, 68);
      moonDisc.addColorStop(0, '#fffdf0');
      moonDisc.addColorStop(0.8, '#fde68a');
      moonDisc.addColorStop(1, '#f59e0b');
      ctx.fillStyle = moonDisc;
      ctx.beginPath(); ctx.arc(moonX, moonY, 68, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = 'rgba(23,12,56,0.52)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 260 + time * (10 + i * 3)) % (ARENA_W + 220)) - 110;
        const cy = 92 + i * 24;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 85 + i * 12, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const buildings = [
        [0, 120, 74, '#ff1e56'], [68, 175, 58, '#22d3ee'], [120, 95, 86, null],
        [198, 145, 62, '#a855f7'], [540, 155, 68, '#22d3ee'], [602, 110, 82, '#ff1e56'],
        [676, 168, 56, '#fde047'], [724, 128, 84, '#a855f7'],
      ] as const;
      for (const [bx, bh, bw, sign] of buildings) {
        ctx.fillStyle = '#09061a';
        ctx.fillRect(bx, FLOOR_Y - bh - 26, bw, bh + 28);
        ctx.fillStyle = 'rgba(186,230,253,0.22)';
        for (let wy = FLOOR_Y - bh - 12; wy < FLOOR_Y - 40; wy += 16) {
          for (let wx = bx + 10; wx < bx + bw - 12; wx += 14) {
            if (((wx + wy) % 5) !== 0) ctx.fillRect(wx, wy, 6, 8);
          }
        }
        if (sign) {
          ctx.fillStyle = sign;
          ctx.globalAlpha = 0.72 + Math.sin(time * 3.5 + bx) * 0.2;
          ctx.fillRect(bx + bw - 12, FLOOR_Y - bh - 6, 5, Math.min(62, bh - 36));
          ctx.globalAlpha = 1;
        }
      }

      ctx.fillStyle = '#120b24';
      ctx.fillRect(0, FLOOR_Y - 26, ARENA_W, 26);
      ctx.strokeStyle = '#ff1e56';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, FLOOR_Y - 26); ctx.lineTo(ARENA_W, FLOOR_Y - 26); ctx.stroke();

      for (const lx of [105, 695]) {
        const flicker = 0.8 + Math.sin(time * 9 + lx) * 0.16;
        ctx.fillStyle = '#1f1636';
        ctx.fillRect(lx - 6, FLOOR_Y - 92, 12, 66);
        ctx.beginPath();
        ctx.moveTo(lx - 20, FLOOR_Y - 92);
        ctx.lineTo(lx, FLOOR_Y - 108);
        ctx.lineTo(lx + 20, FLOOR_Y - 92);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(251,146,60,${flicker})`;
        ctx.fillRect(lx - 6, FLOOR_Y - 88, 12, 14);
        const lg = ctx.createRadialGradient(lx, FLOOR_Y - 81, 4, lx, FLOOR_Y - 81, 48);
        lg.addColorStop(0, `rgba(251,146,60,${0.32 * flicker})`);
        lg.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, FLOOR_Y - 81, 48, 0, Math.PI * 2); ctx.fill();
      }

      const flGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, ARENA_H);
      flGrad.addColorStop(0, '#1e1635');
      flGrad.addColorStop(0.35, '#110d24');
      flGrad.addColorStop(1, '#070512');
      ctx.fillStyle = flGrad;
      ctx.fillRect(0, FLOOR_Y, ARENA_W, ARENA_H - FLOOR_Y);

      ctx.strokeStyle = 'rgba(139,92,246,0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = -5; i <= 5; i++) {
        ctx.moveTo(400 + i * 70, FLOOR_Y);
        ctx.lineTo(400 + i * 155, ARENA_H);
      }
      ctx.moveTo(0, FLOOR_Y); ctx.lineTo(ARENA_W, FLOOR_Y);
      ctx.moveTo(0, FLOOR_Y + 28); ctx.lineTo(ARENA_W, FLOOR_Y + 28);
      ctx.stroke();
    };

    const drawIllustratedFighter = (
      f: Fighter,
      accent: string,
      weaponType: 'katana' | 'gauntlet',
      alpha = 1,
      reflection = false
    ) => {
      const groundY = FLOOR_Y;
      const drawY = reflection ? FLOOR_Y + (FLOOR_Y - (FLOOR_Y - f.y)) * 0.25 : FLOOR_Y - f.y;
      const dir = f.facing;
      const breathe = Math.sin(simRef.current.time * 4.5 + (weaponType === 'katana' ? 0 : 1.5)) * 2.2;
      const isFlash = f.hitFlash > 0 && !reflection;
      const armorDark = isFlash ? '#ffffff' : '#0f172a';
      const armorMid = isFlash ? '#fef9c3' : '#1e293b';
      const glowTrim = isFlash ? '#ffffff' : f.acting === 'surge' ? '#fde047' : accent;

      ctx.save();
      if (reflection) {
        ctx.globalAlpha = 0.22;
        ctx.translate(f.x, FLOOR_Y + 4);
        ctx.scale(dir, -0.45);
      } else {
        ctx.globalAlpha = alpha;
        const shScale = Math.max(0.45, 1 - f.y / 220);
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.beginPath();
        ctx.ellipse(f.x, groundY + 4, 38 * shScale, 9 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();

        if (f.scarf.length > 1) {
          ctx.beginPath();
          ctx.moveTo(f.scarf[0].x, f.scarf[0].y - 5);
          for (let i = 1; i < f.scarf.length; i++) {
            ctx.lineTo(f.scarf[i].x, f.scarf[i].y - (5 - i * 0.6));
          }
          for (let i = f.scarf.length - 1; i >= 0; i--) {
            ctx.lineTo(f.scarf[i].x, f.scarf[i].y + (6 - i * 0.7));
          }
          ctx.closePath();
          ctx.fillStyle = glowTrim;
          ctx.globalAlpha = alpha * 0.88;
          ctx.fill();
          ctx.globalAlpha = alpha;
        }

        ctx.translate(f.x, drawY);
        ctx.scale(dir, 1);
      }

      let lean = 0.08;
      let crouch = 0;
      if (f.acting === 'dash') { lean = 0.34; crouch = 8; }
      else if (f.acting === 'light') { lean = 0.2; crouch = 5; }
      else if (f.acting === 'heavy') { lean = 0.32; crouch = 10; }
      else if (f.acting === 'surge') { lean = 0.26; crouch = 14; }
      else if (f.acting === 'jumpkick') { lean = -0.35; crouch = 16; }
      else if (f.acting === 'hurt') { lean = -0.26; crouch = 4; }
      else if (f.acting === 'ko') { lean = -1.35; crouch = 22; }
      else if (f.blocking) { lean = -0.06; crouch = 10; }

      ctx.translate(0, crouch);
      ctx.rotate(lean);

      const walk = Math.sin(f.walkPhase) * 9;

      ctx.fillStyle = armorDark;
      ctx.beginPath();
      ctx.moveTo(-10, -48);
      ctx.lineTo(-26 - walk * 0.5, -22);
      ctx.lineTo(-14 - walk * 0.5, -20);
      ctx.lineTo(2, -46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = armorMid;
      ctx.beginPath();
      ctx.moveTo(-26 - walk * 0.5, -22);
      ctx.lineTo(-32 - walk * 0.5, -4);
      ctx.lineTo(-12 - walk * 0.5, -2);
      ctx.lineTo(-14 - walk * 0.5, -20);
      ctx.closePath();
      ctx.fill();

      if (f.acting === 'jumpkick') {
        ctx.fillStyle = armorMid;
        ctx.beginPath();
        ctx.moveTo(4, -50);
        ctx.lineTo(54, -44);
        ctx.lineTo(56, -32);
        ctx.lineTo(6, -34);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = glowTrim;
        ctx.fillRect(42, -45, 16, 13);
      } else {
        ctx.fillStyle = armorMid;
        ctx.beginPath();
        ctx.moveTo(0, -48);
        ctx.lineTo(18 + walk * 0.5, -22);
        ctx.lineTo(6 + walk * 0.5, -20);
        ctx.lineTo(-8, -46);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = glowTrim;
        ctx.beginPath();
        ctx.moveTo(12 + walk * 0.5, -28);
        ctx.lineTo(21 + walk * 0.5, -22);
        ctx.lineTo(15 + walk * 0.5, -16);
        ctx.lineTo(8 + walk * 0.5, -22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = armorDark;
        ctx.beginPath();
        ctx.moveTo(6 + walk * 0.5, -20);
        ctx.lineTo(14 + walk * 0.5, -3);
        ctx.lineTo(32 + walk * 0.5, -2);
        ctx.lineTo(26 + walk * 0.5, -12);
        ctx.lineTo(18 + walk * 0.5, -22);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = glowTrim;
      ctx.beginPath();
      ctx.moveTo(-16, -54 + breathe);
      ctx.lineTo(16, -54 + breathe);
      ctx.lineTo(14, -45 + breathe);
      ctx.lineTo(-14, -45 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = armorDark;
      ctx.beginPath();
      ctx.moveTo(-14, -46 + breathe);
      ctx.lineTo(-28, -16 + breathe);
      ctx.lineTo(-10, -24 + breathe);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = armorMid;
      ctx.beginPath();
      ctx.moveTo(-20, -92 + breathe);
      ctx.lineTo(22, -92 + breathe);
      ctx.lineTo(15, -52 + breathe);
      ctx.lineTo(-15, -52 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = glowTrim;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = glowTrim;
      ctx.beginPath();
      ctx.moveTo(2, -82 + breathe);
      ctx.lineTo(12, -74 + breathe);
      ctx.lineTo(2, -66 + breathe);
      ctx.lineTo(-4, -74 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(3, -74 + breathe, 3, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = armorDark;
      ctx.beginPath();
      ctx.moveTo(-26, -86 + breathe);
      ctx.lineTo(-4, -98 + breathe);
      ctx.lineTo(18, -88 + breathe);
      ctx.lineTo(12, -76 + breathe);
      ctx.lineTo(-22, -78 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = glowTrim;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = armorDark;
      ctx.beginPath();
      ctx.moveTo(-4, -124 + breathe);
      ctx.lineTo(-32, -132 + breathe);
      ctx.lineTo(-18, -114 + breathe);
      ctx.lineTo(-36, -108 + breathe);
      ctx.lineTo(-14, -100 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = armorMid;
      ctx.beginPath();
      ctx.moveTo(-13, -96 + breathe);
      ctx.lineTo(-16, -116 + breathe);
      ctx.lineTo(0, -126 + breathe);
      ctx.lineTo(17, -116 + breathe);
      ctx.lineTo(14, -97 + breathe);
      ctx.lineTo(4, -92 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = glowTrim;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = glowTrim;
      ctx.beginPath();
      ctx.moveTo(0, -110 + breathe);
      ctx.lineTo(17, -113 + breathe);
      ctx.lineTo(15, -106 + breathe);
      ctx.lineTo(1, -105 + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(6, -110 + breathe, 8, 2.2);

      let armAngle = -0.35;
      if (f.acting === 'light') armAngle = 0.25;
      else if (f.acting === 'heavy') armAngle = 0.6;
      else if (f.acting === 'surge') armAngle = 0.15;
      else if (f.blocking) armAngle = -0.95;

      ctx.save();
      ctx.translate(6, -82 + breathe);
      ctx.rotate(armAngle);
      ctx.fillStyle = armorDark;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(36, -6);
      ctx.lineTo(38, 6);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = glowTrim;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (weaponType === 'katana') {
        const bladeLen = f.acting === 'surge' ? 118 : f.acting === 'heavy' ? 92 : 76;
        ctx.fillStyle = '#09090b';
        ctx.fillRect(28, -3, 18, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(44, -10, 4, 20);
        ctx.fillStyle = glowTrim;
        ctx.beginPath();
        ctx.moveTo(48, -4);
        ctx.quadraticCurveTo(48 + bladeLen * 0.6, -7, 48 + bladeLen, -14);
        ctx.lineTo(48 + bladeLen - 8, 2);
        ctx.quadraticCurveTo(48 + bladeLen * 0.55, 2, 48, 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(49, -3);
        ctx.quadraticCurveTo(48 + bladeLen * 0.6, -6, 48 + bladeLen, -13);
        ctx.stroke();
      } else {
        const clawSize = f.acting === 'surge' ? 32 : f.acting === 'heavy' ? 24 : 16;
        ctx.fillStyle = glowTrim;
        ctx.beginPath();
        ctx.moveTo(32, -13);
        ctx.lineTo(32 + clawSize + 18, -11);
        ctx.lineTo(32 + clawSize + 24, 0);
        ctx.lineTo(32 + clawSize + 18, 11);
        ctx.lineTo(32, 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(36, -6, clawSize + 8, 3);
        ctx.fillRect(36, 3, clawSize + 8, 3);
      }
      ctx.restore();

      if (f.blocking && !reflection) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56,189,248,0.22)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(16, -74, 58, -1.1, 1.1);
        ctx.stroke();
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(16, -74, 53, -0.95, 0.95);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    const drawHudBars = (s: typeof simRef.current) => {
      const p1Col = propsRef.current.skinPrimary || '#ff2a6d';
      const p2Col = '#06b6d4';

      const drawBar = (
        x: number,
        w: number,
        f: Fighter,
        color: string,
        name: string,
        wins: number,
        alignRight: boolean
      ) => {
        ctx.save();
        ctx.font = '900 12px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = alignRight ? 'right' : 'left';
        ctx.fillText(name, alignRight ? x + w : x, 20);
        for (let r = 0; r < 2; r++) {
          const rx = alignRight ? x + w - 12 - r * 18 : x + 12 + r * 18;
          ctx.fillStyle = r < wins ? '#fde047' : 'rgba(255,255,255,0.2)';
          ctx.beginPath();
          ctx.moveTo(rx, 27); ctx.lineTo(rx + 6, 33); ctx.lineTo(rx, 39); ctx.lineTo(rx - 6, 33);
          ctx.closePath(); ctx.fill();
        }

        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(x, 42, w, 18);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, 42, w, 18);

        const gw = (w - 4) * Math.max(0, Math.min(1, f.ghostHp / 100));
        ctx.fillStyle = '#fde047';
        ctx.fillRect(alignRight ? x + w - 2 - gw : x + 2, 44, gw, 14);

        const hw = (w - 4) * Math.max(0, Math.min(1, f.hp / 100));
        const hpGrad = ctx.createLinearGradient(x, 44, x + w, 58);
        hpGrad.addColorStop(0, color);
        hpGrad.addColorStop(1, f.hp < 28 ? '#ef4444' : '#ffffff');
        ctx.fillStyle = hpGrad;
        ctx.fillRect(alignRight ? x + w - 2 - hw : x + 2, 44, hw, 14);

        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(x, 65, w * 0.78, 8);
        const ex = alignRight ? x + w - w * 0.78 : x;
        const ew = w * 0.78 * Math.max(0, Math.min(1, f.energy / 100));
        ctx.fillStyle = f.energy >= 60 ? '#fde047' : '#38bdf8';
        ctx.fillRect(alignRight ? ex + (w * 0.78 - ew) : ex, 65, ew, 8);
        ctx.fillStyle = f.energy >= 60 ? '#fde047' : '#94a3b8';
        ctx.font = '800 9px system-ui, sans-serif';
        ctx.textAlign = alignRight ? 'left' : 'right';
        ctx.fillText(f.energy >= 95 ? '100% SURGE!' : `SURGE ${Math.round(f.energy)}%`, alignRight ? x + 2 : x + w - 2, 72);

        if (f.comboCount >= 2 && f.comboTimer > 0) {
          ctx.textAlign = alignRight ? 'right' : 'left';
          ctx.font = '900 20px system-ui, sans-serif';
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 5;
          const cy = 104;
          const cx = alignRight ? x + w : x;
          const txt = `${f.comboCount} HIT COMBO!`;
          ctx.strokeText(txt, cx, cy);
          ctx.fillText(txt, cx, cy);
        }

        ctx.restore();
      };

      drawBar(24, 326, s.p1, p1Col, 'KAGE-01 (YOU)', s.rounds[0], false);
      drawBar(450, 326, s.p2, p2Col, propsRef.current.twoPlayerLocal || propsRef.current.onlineSync ? 'SHINOBOT P2' : `RONIN AI (${propsRef.current.difficulty.toUpperCase()})`, s.rounds[1], true);

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.beginPath(); ctx.arc(400, 48, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VS', 400, 53);
      ctx.restore();
    };

    const updateScarf = (f: Fighter, dt: number, time: number) => {
      const anchorX = f.x - f.facing * 8;
      const anchorY = FLOOR_Y - f.y - 98;
      f.scarf[0].x = anchorX;
      f.scarf[0].y = anchorY;
      for (let i = 1; i < f.scarf.length; i++) {
        const prev = f.scarf[i - 1];
        const cur = f.scarf[i];
        const targetX = prev.x - f.facing * 11 - f.vx * 0.015;
        const targetY = prev.y + Math.sin(time * 9 + i * 0.9) * 3.5 + 1.5;
        cur.x += (targetX - cur.x) * Math.min(1, dt * 16);
        cur.y += (targetY - cur.y) * Math.min(1, dt * 14);
      }
    };

    const isMobilePerf =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));
    const minFrameMs = isMobilePerf ? 28 : 0;

    const loop = (ts: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = ts;
        raf = requestAnimationFrame(loop);
        return;
      }
      if (minFrameMs > 0 && ts - lastTs < minFrameMs) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const s = simRef.current;
      s.time += rawDt;

      const inHitstop = s.hitstop > 0;
      if (inHitstop) {
        s.hitstop = Math.max(0, s.hitstop - rawDt);
      }
      const timeScale = s.koSlowMo > 0 ? 0.28 : 1;
      if (s.koSlowMo > 0) s.koSlowMo = Math.max(0, s.koSlowMo - rawDt);
      const dt = inHitstop ? 0 : rawDt * timeScale;
      s.shake = Math.max(0, s.shake - rawDt * 28);

      if (dt > 0) {
        [s.p1, s.p2].forEach((f) => {
          if (f.actTimer > 0) {
            f.actTimer = Math.max(0, f.actTimer - dt);
            if (f.actTimer === 0 && f.acting !== 'ko') {
              f.acting = 'idle';
              f.blocking = false;
            }
          }
          if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - rawDt);
          if (f.comboTimer > 0) {
            f.comboTimer = Math.max(0, f.comboTimer - rawDt);
            if (f.comboTimer === 0) f.comboCount = 0;
          }
          if (f.ghostHp > f.hp) {
            f.ghostHp = Math.max(f.hp, f.ghostHp - rawDt * 38);
          } else {
            f.ghostHp = f.hp;
          }
          f.energy = Math.min(100, f.energy + dt * 5.2);

          f.x += f.vx * dt;
          f.vx *= Math.pow(0.015, dt);
          f.x = Math.max(MIN_X, Math.min(MAX_X, f.x));
          f.walkPhase += Math.abs(f.vx) * dt * 0.045;

          if (f.y > 0 || f.vy > 0) {
            f.y += f.vy * dt;
            f.vy -= 1420 * dt;
            if (f.y <= 0) {
              f.y = 0;
              f.vy = 0;
              if (f.acting === 'jumpkick') f.acting = 'idle';
            }
          }

          updateScarf(f, rawDt, s.time);
        });

        const sep = Math.abs(s.p1.x - s.p2.x);
        if (sep < 52 && Math.abs(s.p1.y - s.p2.y) < 40) {
          const push = (52 - sep) * 0.5;
          if (s.p1.x <= s.p2.x) {
            s.p1.x = Math.max(MIN_X, s.p1.x - push);
            s.p2.x = Math.min(MAX_X, s.p2.x + push);
          } else {
            s.p1.x = Math.min(MAX_X, s.p1.x + push);
            s.p2.x = Math.max(MIN_X, s.p2.x - push);
          }
        }

        if (s.p1.acting === 'idle') s.p1.facing = s.p2.x >= s.p1.x ? 1 : -1;
        if (s.p2.acting === 'idle') s.p2.facing = s.p1.x >= s.p2.x ? 1 : -1;

        if (s.running && !s.roundEnding && !propsRef.current.twoPlayerLocal && !propsRef.current.onlineSync) {
          s.aiCd -= dt;
          if (s.aiCd <= 0) {
            const diff = propsRef.current.difficulty;
            s.aiCd = diff === 'ace' ? 0.24 : diff === 'ronin' ? 0.4 : 0.62;
            const dist = Math.abs(s.p2.x - s.p1.x);
            const r = Math.random();
            if (dist > 148) {
              if (r < (diff === 'ace' ? 0.35 : 0.16)) performAction(1, 'dash');
              else if (r < 0.28 && diff !== 'rookie') performAction(1, 'jump');
              else performAction(1, s.p2.x > s.p1.x ? 'left' : 'right');
            } else {
              if (s.p2.energy >= 60 && r < (diff === 'ace' ? 0.35 : 0.22)) performAction(1, 'surge');
              else if (s.p2.energy >= 20 && r < (diff === 'ace' ? 0.58 : 0.42)) performAction(1, 'heavy');
              else if (r < 0.78) performAction(1, 'light');
              else if (diff !== 'rookie') performAction(1, 'block');
              else performAction(1, s.p2.x > s.p1.x ? 'right' : 'left');
            }
          }
        }
      }

      ctx.save();
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake * 2, (Math.random() - 0.5) * s.shake * 1.4);
      }

      drawCityBackdrop(s.time);

      const p1Col = propsRef.current.skinPrimary || '#ff2a6d';
      const p2Col = '#06b6d4';

      drawIllustratedFighter(s.p1, p1Col, 'katana', 0.25, true);
      drawIllustratedFighter(s.p2, p2Col, 'gauntlet', 0.25, true);

      s.afterimages = s.afterimages.filter((ai) => {
        ai.life -= rawDt;
        const a = Math.max(0, (ai.life / ai.maxLife) * 0.42);
        const dummy = { ...s.p1, x: ai.x, y: ai.y, facing: ai.facing, acting: ai.acting, scarf: [], blocking: false, hitFlash: 0 };
        drawIllustratedFighter(dummy, ai.color, 'katana', a, false);
        return ai.life > 0;
      });

      drawIllustratedFighter(s.p1, p1Col, 'katana', 1, false);
      drawIllustratedFighter(s.p2, p2Col, 'gauntlet', 1, false);

      s.slashes = s.slashes.filter((sl) => {
        sl.life -= rawDt;
        const a = Math.max(0, sl.life / sl.maxLife);
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.scale(sl.facing, 1);
        ctx.globalAlpha = a;
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = sl.thickness * a;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, sl.radius, sl.startAngle, sl.endAngle);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, sl.thickness * 0.35 * a);
        ctx.beginPath();
        ctx.arc(0, 0, sl.radius, sl.startAngle + 0.15, sl.endAngle - 0.15);
        ctx.stroke();
        ctx.restore();
        return sl.life > 0;
      });

      s.shockwaves = s.shockwaves.filter((sw) => {
        sw.life -= rawDt;
        const t = 1 - sw.life / sw.maxLife;
        const r = sw.r + (sw.maxR - sw.r) * t;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.5, 7 * (1 - t));
        ctx.beginPath(); ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        return sw.life > 0;
      });

      s.sparks = s.sparks.filter((sp) => {
        sp.life -= rawDt;
        sp.x += sp.vx * rawDt;
        sp.y += sp.vy * rawDt;
        sp.vy += 520 * rawDt;
        ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
        ctx.globalAlpha = 1;
        return sp.life > 0;
      });

      ctx.strokeStyle = 'rgba(186,230,253,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of s.rain) {
        r.y += r.spd * rawDt;
        r.x -= r.spd * 0.18 * rawDt;
        if (r.y > ARENA_H) { r.y = -20; r.x = Math.random() * (ARENA_W + 120); }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 4, r.y + r.len);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(251,146,60,0.55)';
      for (const em of s.embers) {
        em.x += em.vx * rawDt;
        em.y += em.vy * rawDt;
        if (em.x > ARENA_W + 10 || em.y < 0) { em.x = -10; em.y = 220 + Math.random() * 180; }
        ctx.beginPath(); ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2); ctx.fill();
      }

      s.texts = s.texts.filter((ft) => {
        ft.life -= rawDt;
        ft.y += ft.vy * rawDt;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.font = `900 ${Math.round(22 * ft.scale)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
        return ft.life > 0;
      });

      if (s.koText && s.roundEnding) {
        ctx.save();
        ctx.font = '900 92px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#7f1d1d';
        ctx.strokeText(s.koText, 400, 224);
        ctx.fillStyle = '#fde047';
        ctx.fillText(s.koText, 400, 224);
        ctx.restore();
      }

      drawHudBars(s);
      ctx.restore();

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [performAction]);

  const localSlot: 0 | 1 = onlineSync ? onlineSync.localSlot : 0;

  const renderControls = (who: 0 | 1, label: string, accent: string) => (
    <div className="w-full max-w-[820px] p-2.5 rounded-xl bg-slate-950/85 border border-white/10 space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider px-0.5">
        <span style={{ color: accent }}>{label}</span>
        <span className="text-zinc-500 hidden sm:inline">
          {who === 0 ? 'A/D Move · W Jump · S Block · Shift Dash · F/J Light · G/K Heavy · H/Space Surge' : '←/→ Move · ↑ Jump · ↓ Block · J Light · K Heavy · L Surge'}
        </span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
        {([
          { act: 'left', label: '← Move', cls: 'bg-white/10 hover:bg-white/20 text-white' },
          { act: 'right', label: 'Move →', cls: 'bg-white/10 hover:bg-white/20 text-white' },
          { act: 'jump', label: '↑ Jump', cls: 'bg-indigo-500/30 hover:bg-indigo-500/50 text-indigo-100 border border-indigo-400/30' },
          { act: 'dash', label: 'Dash', cls: 'bg-sky-500/30 hover:bg-sky-500/50 text-sky-100 border border-sky-400/30' },
          { act: 'block', label: 'Guard', cls: 'bg-cyan-500/30 hover:bg-cyan-500/50 text-cyan-100 border border-cyan-400/30' },
          { act: 'light', label: 'Slash', cls: 'bg-rose-500/35 hover:bg-rose-500/55 text-white border border-rose-400/40' },
          { act: 'heavy', label: 'Heavy', cls: 'bg-amber-500/35 hover:bg-amber-500/55 text-amber-100 border border-amber-400/40' },
          { act: 'surge', label: 'SURGE', cls: 'bg-gradient-to-r from-amber-400 to-rose-500 text-black' },
        ] as const).map((b) => (
          <button
            key={`${who}-${b.act}`}
            type="button"
            disabled={status !== 'playing'}
            onClick={() => triggerLocal(who, b.act)}
            className={`py-2 px-1 rounded-lg disabled:opacity-35 text-[10px] font-black uppercase cursor-pointer active:scale-95 transition-transform ${b.cls}`}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );

  const activeFull = status === 'playing' || isFullscreen;
  const useLandscapeStage =
    activeFull &&
    typeof window !== 'undefined' &&
    (window.innerWidth < 1024 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));

  const duelNode = (
    <div
      ref={stageRef}
      className={
        activeFull
          ? useLandscapeStage
            ? 'relative w-full h-full bg-black overflow-hidden flex flex-col items-center justify-center'
            : 'fixed inset-0 z-[100200] w-screen h-[100dvh] bg-black overflow-hidden flex flex-col items-center justify-center'
          : 'flex flex-col items-center gap-2.5 w-full'
      }
    >
      <div
        className={
          activeFull
            ? 'absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-auto'
            : 'flex flex-wrap items-center justify-between gap-2 w-full max-w-[820px] px-1'
        }
        style={
          activeFull
            ? {
                paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
                paddingLeft: useLandscapeStage ? '9.25rem' : 'max(0.75rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
              }
            : undefined
        }
      >
        <div className="flex items-center gap-2 text-[11px] font-black px-2.5 py-1 rounded-lg bg-black/70 border border-white/10">
          {activeFull && (
            <button
              type="button"
              onClick={() => {
                simRef.current.running = false;
                exitImmersiveFullscreen();
                setStatus('ready');
              }}
              className="inline-flex items-center gap-1 pr-2 mr-1 border-r border-white/15 text-white hover:text-rose-300 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Exit
            </button>
          )}
          <span style={{ color: skinPrimary || '#ff2a6d' }}>P1: {rounds[0]}/2</span>
          <span className="text-zinc-500">|</span>
          <span className="text-cyan-300">P2: {rounds[1]}/2</span>
          {!activeFull && <span className="text-zinc-300 truncate max-w-[200px] hidden sm:inline">• {banner}</span>}
        </div>

        <div className="flex items-center gap-1.5">
          {!twoPlayerLocal && !onlineSync && !activeFull && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-black/50 border border-white/15 p-0.5">
              {([
                { id: 'rookie', label: 'Rookie' },
                { id: 'ronin', label: 'Ronin' },
                { id: 'ace', label: 'Cyber Ace' },
              ] as const).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase cursor-pointer ${
                    difficulty === d.id ? 'bg-rose-500 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="p-1.5 rounded-lg bg-black/75 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute Strike audio' : 'Mute Strike audio'}
            className="p-1.5 rounded-lg bg-black/75 hover:bg-white/20 border border-white/15 text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div
        className={
          activeFull
            ? 'relative w-full h-full flex items-center justify-center bg-[#070417]'
            : 'relative w-full max-w-[820px] aspect-video rounded-2xl overflow-hidden border border-rose-500/40 shadow-[0_0_40px_rgba(255,30,86,0.28)] bg-[#070417]'
        }
      >
        <canvas
          ref={canvasRef}
          width={ARENA_W}
          height={ARENA_H}
          data-testid="prime-strike-canvas"
          className={activeFull ? 'w-full h-full object-contain block' : 'w-full h-full block'}
        />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/48 to-black/32 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.26em] text-amber-300">
              <Flame className="w-3.5 h-3.5" /> Cyber Dojo Rooftop • Bo3
            </div>
            <h4 className="text-2xl sm:text-4xl font-black text-white tracking-wider drop-shadow-[0_4px_18px_rgba(255,30,86,0.6)]">
              ASIAFLIX PRIME STRIKE
            </h4>
            <p className="text-xs font-bold text-cyan-200">{banner}</p>
            <button
              type="button"
              data-start="true"
              onClick={() => {
                resetRound(true);
                onlineSync?.sendAction('reset');
              }}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-[#ff1e56] via-amber-400 to-cyan-400 text-black text-xs sm:text-sm font-black uppercase tracking-wider shadow-xl hover:brightness-110 cursor-pointer"
            >
              {status === 'ready' ? <Play className="w-4 h-4 fill-black" /> : <RotateCcw className="w-4 h-4" />}
              {status === 'ready' ? 'Enter Arena' : 'Rematch'}
            </button>
          </div>
        )}
      </div>

      <div
        className={
          activeFull
            ? 'absolute bottom-0 left-0 right-0 z-20 flex flex-col items-center gap-1.5 pointer-events-auto'
            : 'w-full flex flex-col items-center gap-2'
        }
        style={
          activeFull
            ? {
                paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
                paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
              }
            : undefined
        }
      >
        {renderControls(localSlot, twoPlayerLocal ? 'Player 1 — Cyber Katana' : 'Your Fighter — Cyber Katana', skinPrimary || '#ff2a6d')}
        {twoPlayerLocal && !onlineSync && renderControls(1, 'Player 2 — Energy Gauntlets', '#06b6d4')}
      </div>
    </div>
  );

  return (
    <LandscapeGameStage
      title="Prime Strike"
      active={useLandscapeStage}
      onExit={() => {
        simRef.current.running = false;
        exitImmersiveFullscreen();
        setStatus('ready');
      }}
    >
      {duelNode}
    </LandscapeGameStage>
  );
};
