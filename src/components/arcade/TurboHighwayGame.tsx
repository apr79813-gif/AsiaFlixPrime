import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Zap, Volume2, VolumeX, Shield } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

interface TurboHighwayGameProps {
  skinPrimary: string;
  skinSecondary: string;
  onFinish: (result: { won: boolean; score: number }) => void;
}

interface TrafficCar {
  id: number;
  lane: number;
  z: number;
  speed: number;
  color: string;
  accent: string;
  kind: 'sedan' | 'suv' | 'cyber';
  nearMissAwarded: boolean;
}

interface RoadCoin {
  id: number;
  lane: number;
  z: number;
}

interface PopupBanner {
  text: string;
  sub?: string;
  color: string;
  life: number;
  maxLife: number;
}

interface StageTheme {
  id: number;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunTop: string;
  sunBottom: string;
  hillFar: string;
  hillNear: string;
  groundA: string;
  groundB: string;
  roadA: string;
  roadB: string;
  rumbleA: string;
  rumbleB: string;
  rail: string;
  laneStripe: string;
  lampGlow: string;
  tunnel: boolean;
}

const STAGES: StageTheme[] = [
  {
    id: 1,
    name: 'NEON CITY',
    skyTop: '#07051a',
    skyMid: '#240b44',
    skyBottom: '#ff3d7f',
    sunTop: '#fde047',
    sunBottom: '#ff2a6d',
    hillFar: '#160931',
    hillNear: '#0d0620',
    groundA: '#0b0e1e',
    groundB: '#080a16',
    roadA: '#1d2133',
    roadB: '#161929',
    rumbleA: '#06b6d4',
    rumbleB: '#ff1e56',
    rail: '#22d3ee',
    laneStripe: 'rgba(255,255,255,0.72)',
    lampGlow: '#38bdf8',
    tunnel: false,
  },
  {
    id: 2,
    name: 'COASTAL HWY',
    skyTop: '#162447',
    skyMid: '#b83b5e',
    skyBottom: '#f9a826',
    sunTop: '#fff7ad',
    sunBottom: '#ff6f3c',
    hillFar: '#3d1e47',
    hillNear: '#1e3f5a',
    groundA: '#0d4c66',
    groundB: '#0b3d54',
    roadA: '#2a2e39',
    roadB: '#222630',
    rumbleA: '#f8fafc',
    rumbleB: '#f97316',
    rail: '#fbbf24',
    laneStripe: 'rgba(254,243,199,0.78)',
    lampGlow: '#fde047',
    tunnel: false,
  },
  {
    id: 3,
    name: 'MIDNIGHT TUNNEL',
    skyTop: '#04050c',
    skyMid: '#0d1024',
    skyBottom: '#311157',
    sunTop: '#a855f7',
    sunBottom: '#06b6d4',
    hillFar: '#0a0b16',
    hillNear: '#05060d',
    groundA: '#090a12',
    groundB: '#06070d',
    roadA: '#151822',
    roadB: '#10121b',
    rumbleA: '#a855f7',
    rumbleB: '#22d3ee',
    rail: '#c084fc',
    laneStripe: 'rgba(103,232,249,0.85)',
    lampGlow: '#c084fc',
    tunnel: true,
  },
];

const TRAFFIC_PALETTES = [
  { color: '#ef4444', accent: '#fca5a5', kind: 'sedan' as const },
  { color: '#3b82f6', accent: '#93c5fd', kind: 'suv' as const },
  { color: '#a855f7', accent: '#e9d5ff', kind: 'cyber' as const },
  { color: '#f97316', accent: '#fed7aa', kind: 'sedan' as const },
  { color: '#10b981', accent: '#a7f3d0', kind: 'suv' as const },
  { color: '#f8fafc', accent: '#38bdf8', kind: 'cyber' as const },
];

const LANES = [-0.66, 0, 0.66];
const SEG_LEN = 200;
const DRAW_DIST = 150;
const ROAD_HALF_WIDTH = 1200;

function createNitroAudio() {
  let ctx: AudioContext | null = null;
  let engineOsc: OscillatorNode | null = null;
  let engineGain: GainNode | null = null;
  let nitroOsc: OscillatorNode | null = null;
  let nitroGain: GainNode | null = null;
  let running = false;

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

  const startEngine = (muted: boolean) => {
    const c = ensure();
    if (!c || running) return;
    try {
      engineOsc = c.createOscillator();
      engineGain = c.createGain();
      engineOsc.type = 'sawtooth';
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      engineOsc.frequency.value = 65;
      engineGain.gain.value = muted ? 0 : 0.032;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(c.destination);
      engineOsc.start();

      nitroOsc = c.createOscillator();
      nitroGain = c.createGain();
      nitroOsc.type = 'triangle';
      nitroOsc.frequency.value = 180;
      nitroGain.gain.value = 0;
      nitroOsc.connect(nitroGain);
      nitroGain.connect(c.destination);
      nitroOsc.start();
      running = true;
    } catch {}
  };

  const updateEngine = (speedRatio: number, boosting: boolean, muted: boolean) => {
    if (!ctx || !running || !engineOsc || !engineGain || !nitroOsc || !nitroGain) return;
    try {
      const now = ctx.currentTime;
      const freq = 58 + speedRatio * 145 + (boosting ? 45 : 0);
      engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.025 + speedRatio * 0.022, now, 0.06);
      nitroOsc.frequency.setTargetAtTime(boosting ? 260 + speedRatio * 180 : 120, now, 0.05);
      nitroGain.gain.setTargetAtTime(muted || !boosting ? 0 : 0.032, now, 0.05);
    } catch {}
  };

  const stopEngine = () => {
    try {
      engineOsc?.stop();
      nitroOsc?.stop();
    } catch {}
    engineOsc = null;
    engineGain = null;
    nitroOsc = null;
    nitroGain = null;
    running = false;
  };

  const sfx = (freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, muted = false) => {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  };

  return { startEngine, updateEngine, stopEngine, sfx };
}

function getRoadCurve(posSeg: number, stageId: number): number {
  const amp = stageId === 1 ? 1.45 : stageId === 2 ? 2.1 : 1.75;
  return Math.sin(posSeg * 0.026) * amp + Math.cos(posSeg * 0.011) * (amp * 0.45);
}

function getRoadHill(posSeg: number, stageId: number): number {
  const amp = stageId === 2 ? 32 : stageId === 3 ? 12 : 20;
  return Math.sin(posSeg * 0.031) * amp + Math.sin(posSeg * 0.014) * (amp * 0.5);
}

export const TurboHighwayGame: React.FC<TurboHighwayGameProps> = ({
  skinPrimary,
  skinSecondary,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({
    score: 0,
    coins: 0,
    nitro: 100,
    speedKmh: 0,
    gear: 1,
    shields: 3,
    stageIdx: 0,
    combo: 0,
  });

  const propsRef = useRef({ skinPrimary, skinSecondary, onFinish, muted });
  propsRef.current = { skinPrimary, skinSecondary, onFinish, muted };
  const audioRef = useRef<ReturnType<typeof createNitroAudio> | null>(null);

  const stateRef = useRef({
    running: false,
    position: 0,
    playerX: 0,
    steerVel: 0,
    speed: 0,
    baseMaxSpeed: 10600,
    nitro: 100,
    boosting: false,
    score: 0,
    coins: 0,
    shields: 3,
    invulnTimer: 0,
    stageIdx: 0,
    combo: 0,
    comboTimer: 0,
    shake: 0,
    skyOffset: 0,
    traffic: [] as TrafficCar[],
    pickups: [] as RoadCoin[],
    spawnTimer: 0,
    coinTimer: 0,
    nextId: 1,
    popups: [] as PopupBanner[],
    keys: { left: false, right: false, nitro: false, brake: false },
    pointerSteer: null as number | null,
    time: 0,
  });

  const pushPopup = (text: string, color: string, sub?: string, maxLife = 1.15) => {
    stateRef.current.popups.push({ text, sub, color, life: maxLife, maxLife });
    if (stateRef.current.popups.length > 3) stateRef.current.popups.shift();
  };

  const startRace = () => {
    if (!audioRef.current) audioRef.current = createNitroAudio();
    const s = stateRef.current;
    s.running = true;
    s.position = 0;
    s.playerX = 0;
    s.steerVel = 0;
    s.speed = 3600;
    s.nitro = 100;
    s.boosting = false;
    s.score = 0;
    s.coins = 0;
    s.shields = 3;
    s.invulnTimer = 0;
    s.stageIdx = 0;
    s.combo = 0;
    s.comboTimer = 0;
    s.shake = 0;
    s.traffic = [];
    s.pickups = [];
    s.spawnTimer = 0.6;
    s.coinTimer = 0.8;
    s.popups = [];
    s.pointerSteer = null;
    pushPopup('STAGE 1: NEON CITY', '#38bdf8', 'HOLD NITRO FOR HYPER BOOST!', 1.5);
    setHud({ score: 0, coins: 0, nitro: 100, speedKmh: 120, gear: 2, shields: 3, stageIdx: 0, combo: 0 });
    setStatus('playing');
    audioRef.current.startEngine(propsRef.current.muted);
    triggerArcadeHaptic(22);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = stateRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { k.left = true; e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { k.right = true; e.preventDefault(); }
      if (e.key === ' ' || e.key === 'Shift') { k.nitro = true; e.preventDefault(); }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { k.brake = true; }
      if (e.key === 'Enter' && !stateRef.current.running) startRace();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = stateRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === ' ' || e.key === 'Shift') k.nitro = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.brake = false;
    };
    const clearKeys = () => {
      const k = stateRef.current.keys;
      k.left = false; k.right = false; k.nitro = false; k.brake = false;
      stateRef.current.pointerSteer = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
      audioRef.current?.stopEngine();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 800;
    const H = 450;
    const HALF_W = W / 2;
    const HORIZON_Y = 205;
    const CAM_HEIGHT = 1050;
    const CAM_DEPTH = 0.84;

    let raf = 0;
    let lastTs = performance.now();
    let hudTimer = 0;

    const skylineFar = Array.from({ length: 32 }, (_, i) => ({
      x: i * 48,
      w: 32 + (i * 19) % 24,
      h: 46 + (i * 37) % 88,
      lit: (i * 13) % 3,
    }));
    const skylineNear = Array.from({ length: 24 }, (_, i) => ({
      x: i * 62,
      w: 44 + (i * 23) % 30,
      h: 34 + (i * 41) % 68,
      sign: i % 4 === 0 ? '#ff1e56' : i % 4 === 2 ? '#22d3ee' : null,
    }));

    const project = (worldX: number, worldY: number, worldZ: number, camX: number, camY: number, camZ: number) => {
      const dz = Math.max(10, worldZ - camZ);
      const scale = CAM_DEPTH / dz;
      const sx = HALF_W + scale * (worldX - camX) * HALF_W;
      const sy = HORIZON_Y - scale * (worldY - camY) * (H * 0.54);
      const rw = scale * ROAD_HALF_WIDTH * HALF_W;
      return { sx, sy, rw, scale };
    };

    const drawQuad = (
      x1: number, y1: number, w1: number,
      x2: number, y2: number, w2: number,
      color: string
    ) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1 - w1, y1);
      ctx.lineTo(x2 - w2, y2);
      ctx.lineTo(x2 + w2, y2);
      ctx.lineTo(x1 + w1, y1);
      ctx.closePath();
      ctx.fill();
    };

    const drawTrafficVehicle = (car: TrafficCar, sx: number, sy: number, scale: number) => {
      const vw = Math.max(10, scale * 660 * HALF_W);
      const vh = vw * (car.kind === 'suv' ? 0.84 : car.kind === 'cyber' ? 0.64 : 0.72);
      const left = sx - vw / 2;
      const top = sy - vh;

      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + vh * 0.04, vw * 0.56, Math.max(2, vh * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#09090b';
      ctx.fillRect(left + vw * 0.04, sy - vh * 0.24, vw * 0.18, vh * 0.26);
      ctx.fillRect(left + vw * 0.78, sy - vh * 0.24, vw * 0.18, vh * 0.26);

      const bodyGrad = ctx.createLinearGradient(left, top + vh * 0.35, left, sy);
      bodyGrad.addColorStop(0, car.accent);
      bodyGrad.addColorStop(0.28, car.color);
      bodyGrad.addColorStop(1, '#111827');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(left, top + vh * 0.34, vw, vh * 0.56, vw * 0.08);
      ctx.fill();

      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(left + vw * 0.12, top + vh * 0.38);
      ctx.lineTo(left + vw * (car.kind === 'suv' ? 0.16 : 0.22), top + vh * 0.04);
      ctx.lineTo(left + vw * (car.kind === 'suv' ? 0.84 : 0.78), top + vh * 0.04);
      ctx.lineTo(left + vw * 0.88, top + vh * 0.38);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(left + vw * 0.18, top + vh * 0.34);
      ctx.lineTo(left + vw * 0.25, top + vh * 0.11);
      ctx.lineTo(left + vw * 0.75, top + vh * 0.11);
      ctx.lineTo(left + vw * 0.82, top + vh * 0.34);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = Math.max(1, vw * 0.03);
      ctx.beginPath();
      ctx.moveTo(left + vw * 0.26, top + vh * 0.31);
      ctx.lineTo(left + vw * 0.42, top + vh * 0.13);
      ctx.stroke();

      ctx.fillStyle = '#ff1f4b';
      ctx.fillRect(left + vw * 0.07, top + vh * 0.54, vw * 0.23, Math.max(2, vh * 0.11));
      ctx.fillRect(left + vw * 0.7, top + vh * 0.54, vw * 0.23, Math.max(2, vh * 0.11));
      if (car.kind === 'cyber') {
        ctx.fillRect(left + vw * 0.28, top + vh * 0.56, vw * 0.44, Math.max(1.5, vh * 0.06));
      }
      ctx.fillStyle = '#fff5f7';
      ctx.fillRect(left + vw * 0.1, top + vh * 0.57, vw * 0.14, Math.max(1, vh * 0.04));
      ctx.fillRect(left + vw * 0.76, top + vh * 0.57, vw * 0.14, Math.max(1, vh * 0.04));
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(sx - vw * 0.11, top + vh * 0.67, vw * 0.22, Math.max(1.5, vh * 0.09));
    };

    const drawPlayerSupercar = (s: typeof stateRef.current, p1: string, p2: string) => {
      const cx = HALF_W;
      const bounce = s.running ? Math.sin(s.time * (s.boosting ? 32 : 16)) * (s.boosting ? 2.8 : 1.3) : Math.sin(s.time * 2.5) * 1.4;
      const cy = H - 36 + bounce;
      const lean = Math.max(-0.18, Math.min(0.18, s.steerVel * 0.085));
      const invulnFlash = s.invulnTimer > 0 && Math.floor(s.invulnTimer * 18) % 2 === 0;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(lean);
      if (invulnFlash) ctx.globalAlpha = 0.55;

      const glowColor = s.boosting ? '#38bdf8' : p1;
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 118, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = glowColor;
      ctx.globalAlpha = (invulnFlash ? 0.3 : 0.38) + (s.boosting ? 0.2 : 0);
      ctx.beginPath();
      ctx.ellipse(0, 8, 96, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = invulnFlash ? 0.55 : 1;

      ctx.fillStyle = '#09090d';
      ctx.beginPath(); ctx.roundRect(-92, -32, 34, 44, 6); ctx.fill();
      ctx.beginPath(); ctx.roundRect(58, -32, 34, 44, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-86, -12, 22, 4);
      ctx.fillRect(64, -12, 22, 4);

      const bodyGrad = ctx.createLinearGradient(-95, -56, 95, 10);
      bodyGrad.addColorStop(0, p2);
      bodyGrad.addColorStop(0.5, p1);
      bodyGrad.addColorStop(1, p2);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-88, 2);
      ctx.lineTo(-96, -24);
      ctx.lineTo(-78, -50);
      ctx.lineTo(78, -50);
      ctx.lineTo(96, -24);
      ctx.lineTo(88, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const cabGrad = ctx.createLinearGradient(0, -86, 0, -48);
      cabGrad.addColorStop(0, '#0b1120');
      cabGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = cabGrad;
      ctx.beginPath();
      ctx.moveTo(-56, -48);
      ctx.lineTo(-36, -84);
      ctx.lineTo(36, -84);
      ctx.lineTo(56, -48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(224,242,254,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-30, -80);
      ctx.lineTo(30, -80);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56,189,248,0.18)';
      ctx.beginPath();
      ctx.moveTo(-32, -79);
      ctx.lineTo(-8, -79);
      ctx.lineTo(-24, -50);
      ctx.lineTo(-46, -50);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-10, -50, 20, 48);

      ctx.fillStyle = '#0a0b10';
      ctx.beginPath();
      ctx.moveTo(-66, 6);
      ctx.lineTo(-58, -14);
      ctx.lineTo(58, -14);
      ctx.lineTo(66, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.2;
      for (const fx of [-36, -18, 0, 18, 36]) {
        ctx.beginPath(); ctx.moveTo(fx, -13); ctx.lineTo(fx, 5); ctx.stroke();
      }

      for (const ex of [-44, 44]) {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath(); ctx.arc(ex, -4, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.beginPath(); ctx.arc(ex, -4, 6.8, 0, Math.PI * 2); ctx.fill();

        if (s.boosting && s.running) {
          const fl = 44 + Math.random() * 44;
          const fw = 12 + Math.random() * 5;
          ctx.fillStyle = 'rgba(56,189,248,0.88)';
          ctx.beginPath();
          ctx.moveTo(ex - fw, -2);
          ctx.lineTo(ex, fl);
          ctx.lineTo(ex + fw, -2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(249,115,22,0.92)';
          ctx.beginPath();
          ctx.moveTo(ex - fw * 0.62, -2);
          ctx.lineTo(ex, fl * 0.72);
          ctx.lineTo(ex + fw * 0.62, -2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.moveTo(ex - fw * 0.3, -2);
          ctx.lineTo(ex, fl * 0.42);
          ctx.lineTo(ex + fw * 0.3, -2);
          ctx.closePath();
          ctx.fill();
        }
      }

      const brakeBright = s.keys.brake;
      ctx.fillStyle = brakeBright ? '#ff003c' : '#e11d48';
      ctx.shadowColor = '#ff1e56';
      ctx.shadowBlur = brakeBright ? 24 : 14;
      ctx.beginPath(); ctx.roundRect(-84, -36, 48, 9, 3); ctx.fill();
      ctx.beginPath(); ctx.roundRect(36, -36, 48, 9, 3); ctx.fill();
      ctx.fillRect(-36, -34, 72, 4);
      ctx.fillStyle = '#ffe4e6';
      ctx.fillRect(-76, -34, 32, 3.5);
      ctx.fillRect(44, -34, 32, 3.5);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(-24, -24, 48, 13, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '900 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PRIMEX', 0, -14.5);

      ctx.fillStyle = '#111827';
      ctx.fillRect(-48, -62, 6, 15);
      ctx.fillRect(42, -62, 6, 15);
      const wingGrad = ctx.createLinearGradient(-88, -68, 88, -58);
      wingGrad.addColorStop(0, p2);
      wingGrad.addColorStop(0.5, '#0f172a');
      wingGrad.addColorStop(1, p2);
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(-92, -66);
      ctx.lineTo(92, -66);
      ctx.lineTo(84, -56);
      ctx.lineTo(-84, -56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p1;
      ctx.fillRect(-94, -71, 6, 19);
      ctx.fillRect(88, -71, 6, 19);

      ctx.restore();
    };

    const drawStageBackdrop = (stage: StageTheme, skyOffset: number, time: number) => {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 8);
      skyGrad.addColorStop(0, stage.skyTop);
      skyGrad.addColorStop(0.55, stage.skyMid);
      skyGrad.addColorStop(1, stage.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, HORIZON_Y + 12);

      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 97 + skyOffset * 8) % W + W) % W;
        const sy = (i * 43) % 105;
        ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.2, i % 3 === 0 ? 2 : 1.2);
      }

      if (!stage.tunnel) {
        const sunX = HALF_W + ((skyOffset * -24) % 160);
        const sunY = stage.id === 2 ? 156 : 138;
        const sunR = stage.id === 2 ? 56 : 62;
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, sunR * 2.2);
        sunGlow.addColorStop(0, 'rgba(253,224,71,0.45)');
        sunGlow.addColorStop(1, 'rgba(255,42,109,0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2); ctx.fill();

        const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
        sunGrad.addColorStop(0, stage.sunTop);
        sunGrad.addColorStop(1, stage.sunBottom);
        ctx.fillStyle = sunGrad;
        ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = stage.skyMid;
        for (let b = 0; b < 5; b++) {
          const by = sunY + 10 + b * 10;
          ctx.fillRect(sunX - sunR, by, sunR * 2, 1.5 + b * 0.9);
        }
      }

      ctx.fillStyle = stage.hillFar;
      ctx.beginPath();
      ctx.moveTo(0, HORIZON_Y + 6);
      for (let x = 0; x <= W; x += 28) {
        const h = 28 + Math.abs(Math.sin((x + skyOffset * 40) * 0.008)) * 42 + Math.cos((x + skyOffset * 40) * 0.02) * 14;
        ctx.lineTo(x, HORIZON_Y - h);
      }
      ctx.lineTo(W, HORIZON_Y + 6);
      ctx.closePath();
      ctx.fill();

      if (stage.id !== 2) {
        const wrap = 32 * 48;
        ctx.fillStyle = stage.hillNear;
        for (const b of skylineFar) {
          const bx = ((b.x - skyOffset * 65) % wrap + wrap) % wrap - 100;
          if (bx > W + 40) continue;
          ctx.fillRect(bx, HORIZON_Y - b.h, b.w, b.h + 4);
          ctx.fillStyle = b.lit === 0 ? 'rgba(56,189,248,0.45)' : 'rgba(253,224,71,0.38)';
          for (let wy = HORIZON_Y - b.h + 8; wy < HORIZON_Y - 10; wy += 12) {
            for (let wx = bx + 5; wx < bx + b.w - 6; wx += 9) {
              if ((Math.floor(wx + wy) % 3) !== 0) ctx.fillRect(wx, wy, 3.5, 4.5);
            }
          }
          ctx.fillStyle = stage.hillNear;
        }
        const wrapN = 24 * 62;
        for (const b of skylineNear) {
          const bx = ((b.x - skyOffset * 125) % wrapN + wrapN) % wrapN - 100;
          if (bx > W + 60) continue;
          ctx.fillStyle = '#070412';
          ctx.fillRect(bx, HORIZON_Y - b.h, b.w, b.h + 6);
          if (b.sign) {
            ctx.fillStyle = b.sign;
            ctx.globalAlpha = 0.65 + Math.sin(time * 4 + b.x) * 0.2;
            ctx.fillRect(bx + 8, HORIZON_Y - b.h + 10, 4, Math.min(26, b.h - 14));
            ctx.globalAlpha = 1;
          }
        }
      } else {
        const seaGrad = ctx.createLinearGradient(0, HORIZON_Y - 6, 0, HORIZON_Y + 20);
        seaGrad.addColorStop(0, '#f97316');
        seaGrad.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = seaGrad;
        ctx.fillRect(0, HORIZON_Y - 2, W, 22);
      }

      ctx.fillStyle = stage.groundA;
      ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);
    };

    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const s = stateRef.current;
      s.time += dt;

      const stage = STAGES[s.stageIdx] || STAGES[0];
      const curSegIdx = Math.floor(s.position / SEG_LEN);
      const curCurve = getRoadCurve(curSegIdx, stage.id);

      if (s.running) {
        const nextStageIdx = s.score >= 2800 ? 2 : s.score >= 1200 ? 1 : 0;
        if (nextStageIdx !== s.stageIdx) {
          s.stageIdx = nextStageIdx;
          const st = STAGES[nextStageIdx];
          pushPopup(`STAGE ${st.id}: ${st.name}`, st.rail, 'SPEED & TRAFFIC INCREASED!', 1.8);
          audioRef.current?.sfx(660, 0.35, 'triangle', 0.1, 1046, propsRef.current.muted);
        }

        let steerInput = 0;
        if (s.keys.left) steerInput -= 1;
        if (s.keys.right) steerInput += 1;
        if (s.pointerSteer !== null) {
          steerInput = Math.max(-1, Math.min(1, (s.pointerSteer - s.playerX) * 2.8));
        }

        const speedRatio = Math.min(1.4, s.speed / s.baseMaxSpeed);
        s.steerVel += (steerInput * 2.35 - s.steerVel) * Math.min(1, dt * 11);
        s.playerX += s.steerVel * dt * (0.65 + speedRatio * 0.55);
        s.playerX -= curCurve * speedRatio * 0.11 * dt;
        if (Math.abs(s.playerX) > 1.05) {
          s.speed *= 1 - dt * 1.4;
          s.shake = Math.max(s.shake, 2.2);
          s.playerX = Math.max(-1.26, Math.min(1.26, s.playerX));
        }

        s.boosting = s.keys.nitro && s.nitro > 2.5;
        const targetMax = s.baseMaxSpeed * (1 + s.stageIdx * 0.14) * (s.boosting ? 1.48 : s.keys.brake ? 0.55 : 1);
        const accel = s.boosting ? 9500 : s.keys.brake ? -11000 : 4200;
        if (s.speed < targetMax) s.speed = Math.min(targetMax, s.speed + accel * dt);
        else s.speed = Math.max(targetMax, s.speed - 5200 * dt);

        if (s.boosting) {
          s.nitro = Math.max(0, s.nitro - 27 * dt);
          s.shake = Math.max(s.shake, 2.8);
        } else {
          s.nitro = Math.min(100, s.nitro + 6.5 * dt);
        }

        s.position += s.speed * dt;
        s.skyOffset += curCurve * (s.speed / 10000) * dt * 0.7;
        s.score += (s.speed / 480) * dt * (s.boosting ? 1.5 : 1);
        if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
        if (s.comboTimer > 0) {
          s.comboTimer -= dt;
          if (s.comboTimer <= 0) s.combo = 0;
        }
        s.shake = Math.max(0, s.shake - dt * 18);

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const interval = Math.max(0.45, 1.05 - s.stageIdx * 0.18 - (s.boosting ? 0.1 : 0));
          s.spawnTimer = interval + Math.random() * 0.35;
          const lane = LANES[Math.floor(Math.random() * LANES.length)];
          const pal = TRAFFIC_PALETTES[Math.floor(Math.random() * TRAFFIC_PALETTES.length)];
          const aheadZ = s.position + DRAW_DIST * SEG_LEN * 0.85;
          const blocked = s.traffic.some((c) => Math.abs(c.lane - lane) < 0.3 && Math.abs(c.z - aheadZ) < 2800);
          if (!blocked) {
            s.traffic.push({
              id: s.nextId++,
              lane,
              z: aheadZ,
              speed: 3100 + Math.random() * 1900 + s.stageIdx * 450,
              color: pal.color,
              accent: pal.accent,
              kind: pal.kind,
              nearMissAwarded: false,
            });
          }
        }

        s.coinTimer -= dt;
        if (s.coinTimer <= 0) {
          s.coinTimer = 1.15;
          const lane = LANES[Math.floor(Math.random() * LANES.length)];
          for (let k = 0; k < 3; k++) {
            s.pickups.push({
              id: s.nextId++,
              lane,
              z: s.position + (DRAW_DIST * 0.72 + k * 5.5) * SEG_LEN,
            });
          }
        }

        let crashed = false;
        s.traffic = s.traffic.filter((car) => {
          car.z += car.speed * dt;
          const relZ = car.z - s.position;
          const dx = Math.abs(car.lane - s.playerX);

          if (relZ > 110 && relZ < 440 && dx < 0.42 && s.invulnTimer <= 0) {
            crashed = true;
            return false;
          }

          if (!car.nearMissAwarded && relZ > 40 && relZ < 520 && dx >= 0.42 && dx < 0.78 && s.speed > 5500) {
            car.nearMissAwarded = true;
            s.combo += 1;
            s.comboTimer = 3.2;
            const bonus = 150 + Math.min(300, (s.combo - 1) * 50);
            s.score += bonus;
            s.nitro = Math.min(100, s.nitro + 14);
            s.shake = Math.max(s.shake, 3.2);
            pushPopup(
              s.combo > 1 ? `🔥 NEAR MISS ×${s.combo}!` : '🔥 NEAR MISS!',
              '#fde047',
              `+${bonus} PTS  •  +NITRO`
            );
            audioRef.current?.sfx(680 + s.combo * 70, 0.16, 'sine', 0.09, 1080 + s.combo * 80, propsRef.current.muted);
            triggerArcadeHaptic(14);
          }

          return relZ > -200;
        });

        s.pickups = s.pickups.filter((cn) => {
          const relZ = cn.z - s.position;
          if (relZ > 80 && relZ < 480 && Math.abs(cn.lane - s.playerX) < 0.45) {
            s.coins += 1;
            s.score += 50;
            s.nitro = Math.min(100, s.nitro + 8);
            audioRef.current?.sfx(880, 0.1, 'triangle', 0.075, 1320, propsRef.current.muted);
            triggerArcadeHaptic(8);
            return false;
          }
          return relZ > -100;
        });

        if (crashed) {
          s.shields -= 1;
          s.combo = 0;
          s.shake = 12;
          s.speed *= 0.48;
          s.invulnTimer = 1.6;
          audioRef.current?.sfx(160, 0.35, 'sawtooth', 0.13, 45, propsRef.current.muted);
          triggerArcadeHaptic(45);
          if (s.shields <= 0) {
            s.running = false;
            audioRef.current?.stopEngine();
            const finalScore = Math.round(s.score);
            setStatus('over');
            setHud({
              score: finalScore,
              coins: s.coins,
              nitro: Math.round(s.nitro),
              speedKmh: 0,
              gear: 1,
              shields: 0,
              stageIdx: s.stageIdx,
              combo: 0,
            });
            propsRef.current.onFinish({ won: finalScore >= 1200, score: finalScore });
          } else {
            pushPopup(`SHIELD IMPACT! (${s.shields} LEFT)`, '#fb7185', 'SPEED RECOVERING...');
          }
        }

        audioRef.current?.updateEngine(
          Math.min(1.4, s.speed / s.baseMaxSpeed),
          s.boosting,
          propsRef.current.muted
        );
      } else {
        s.position += 2900 * dt;
        s.skyOffset += curCurve * dt * 0.25;
      }

      ctx.save();
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake * 2, (Math.random() - 0.5) * s.shake * 1.4);
      }

      drawStageBackdrop(stage, s.skyOffset, s.time);

      const baseSeg = Math.floor(s.position / SEG_LEN);
      const basePercent = (s.position % SEG_LEN) / SEG_LEN;
      const camX = s.playerX * ROAD_HALF_WIDTH;
      const camY = CAM_HEIGHT + getRoadHill(baseSeg, stage.id) * 10;

      const projected: Array<{
        segIdx: number;
        sx: number;
        sy: number;
        rw: number;
        scale: number;
        z: number;
        curveX: number;
      }> = [];

      let accX = 0;
      let accDx = -(getRoadCurve(baseSeg, stage.id) * basePercent * 36);
      for (let i = 0; i < DRAW_DIST; i++) {
        const segIdx = baseSeg + i;
        const z = s.position + i * SEG_LEN - basePercent * SEG_LEN;
        const y = getRoadHill(segIdx, stage.id) * 10;
        const p = project(accX, y, z, camX, camY, s.position - 180);
        projected.push({ segIdx, ...p, z, curveX: accX });
        accX += accDx;
        accDx += getRoadCurve(segIdx, stage.id) * 32;
      }

      const drawProps: Array<{
        segIdx: number;
        sx: number;
        sy: number;
        rw: number;
        scale: number;
      }> = [];

      for (let i = DRAW_DIST - 1; i >= 1; i--) {
        const p1 = projected[i - 1];
        const p2 = projected[i];
        if (p1.sy <= p2.sy || p2.sy >= H) continue;
        if (p1.sy < HORIZON_Y - 10) continue;

        const stripeAlt = Math.floor(p1.segIdx / 3) % 2 === 0;
        const groundColor = stripeAlt ? stage.groundA : stage.groundB;
        ctx.fillStyle = groundColor;
        ctx.fillRect(0, p2.sy, W, Math.ceil(p1.sy - p2.sy) + 1);

        drawQuad(p1.sx, p1.sy, p1.rw * 1.18, p2.sx, p2.sy, p2.rw * 1.18, stripeAlt ? stage.rail : '#0f172a');
        drawQuad(p1.sx, p1.sy, p1.rw * 1.09, p2.sx, p2.sy, p2.rw * 1.09, stripeAlt ? stage.rumbleA : stage.rumbleB);
        drawQuad(p1.sx, p1.sy, p1.rw, p2.sx, p2.sy, p2.rw, stripeAlt ? stage.roadA : stage.roadB);

        drawQuad(p1.sx - p1.rw * 0.96, p1.sy, p1.rw * 0.02, p2.sx - p2.rw * 0.96, p2.sy, p2.rw * 0.02, stage.rail);
        drawQuad(p1.sx + p1.rw * 0.96, p1.sy, p1.rw * 0.02, p2.sx + p2.rw * 0.96, p2.sy, p2.rw * 0.02, stage.rail);

        if (stripeAlt) {
          for (const div of [-0.33, 0.33]) {
            drawQuad(
              p1.sx + p1.rw * div, p1.sy, p1.rw * 0.022,
              p2.sx + p2.rw * div, p2.sy, p2.rw * 0.022,
              stage.laneStripe
            );
          }
        }

        if (p1.segIdx % 7 === 0) {
          drawProps.push(p1);
        }
      }

      for (const pr of drawProps) {
        if (pr.scale < 0.00018) continue;
        const postH = pr.rw * 1.15;
        if (stage.tunnel) {
          ctx.strokeStyle = pr.segIdx % 14 === 0 ? '#c084fc' : '#22d3ee';
          ctx.lineWidth = Math.max(1.5, pr.rw * 0.04);
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, pr.rw * 1.24, Math.PI, 0, false);
          ctx.stroke();
        } else if (stage.id === 2) {
          for (const side of [-1, 1]) {
            const tx = pr.sx + side * pr.rw * 1.48;
            ctx.strokeStyle = '#3b2517';
            ctx.lineWidth = Math.max(1.5, pr.rw * 0.045);
            ctx.beginPath();
            ctx.moveTo(tx, pr.sy);
            ctx.quadraticCurveTo(tx + side * pr.rw * 0.12, pr.sy - postH * 0.6, tx - side * pr.rw * 0.04, pr.sy - postH);
            ctx.stroke();
            ctx.fillStyle = '#14532d';
            ctx.beginPath();
            ctx.ellipse(tx - side * pr.rw * 0.04, pr.sy - postH, pr.rw * 0.34, pr.rw * 0.09, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          for (const side of [-1, 1]) {
            const lx = pr.sx + side * pr.rw * 1.25;
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = Math.max(1, pr.rw * 0.025);
            ctx.beginPath();
            ctx.moveTo(lx, pr.sy);
            ctx.lineTo(lx, pr.sy - postH * 0.9);
            ctx.lineTo(lx - side * pr.rw * 0.18, pr.sy - postH * 0.94);
            ctx.stroke();
            ctx.fillStyle = stage.lampGlow;
            ctx.beginPath();
            ctx.arc(lx - side * pr.rw * 0.18, pr.sy - postH * 0.92, Math.max(2, pr.rw * 0.045), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      const sortedCoins = [...s.pickups].sort((a, b) => b.z - a.z);
      for (const cn of sortedCoins) {
        const idx = Math.floor((cn.z - s.position) / SEG_LEN);
        if (idx < 1 || idx >= DRAW_DIST - 1) continue;
        const seg = projected[idx];
        const sx = seg.sx + cn.lane * seg.rw;
        const r = Math.max(4, seg.rw * 0.09);
        const bob = Math.sin(s.time * 8 + cn.id) * r * 0.35;
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(sx, seg.sy - r * 1.4 + bob, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, r * 0.18);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      const sortedCars = [...s.traffic].sort((a, b) => b.z - a.z);
      for (const car of sortedCars) {
        const idx = Math.floor((car.z - s.position) / SEG_LEN);
        if (idx < 1 || idx >= DRAW_DIST - 1) continue;
        const seg = projected[idx];
        if (seg.sy > H + 30) continue;
        const sx = seg.sx + car.lane * seg.rw;
        drawTrafficVehicle(car, sx, seg.sy, seg.scale);
      }

      drawPlayerSupercar(s, propsRef.current.skinPrimary, propsRef.current.skinSecondary);

      if (s.running && (s.boosting || s.speed > s.baseMaxSpeed * 0.92)) {
        const intensity = s.boosting ? 1 : 0.35;
        ctx.strokeStyle = s.boosting ? 'rgba(125,211,252,0.55)' : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = s.boosting ? 2.4 : 1.4;
        const lineCount = s.boosting ? 22 : 10;
        for (let i = 0; i < lineCount; i++) {
          const ang = (i / lineCount) * Math.PI * 2 + s.time * 0.7;
          const rIn = 185 + ((i * 53 + s.time * 380) % 90);
          const rOut = rIn + 85 * intensity + Math.random() * 45;
          ctx.beginPath();
          ctx.moveTo(HALF_W + Math.cos(ang) * rIn, H * 0.48 + Math.sin(ang) * rIn * 0.65);
          ctx.lineTo(HALF_W + Math.cos(ang) * rOut, H * 0.48 + Math.sin(ang) * rOut * 0.65);
          ctx.stroke();
        }
      }

      s.popups = s.popups.filter((p) => {
        p.life -= dt;
        const alpha = Math.min(1, p.life / (p.maxLife * 0.4));
        const rise = (1 - p.life / p.maxLife) * 28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.textAlign = 'center';
        ctx.font = '900 28px system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.strokeText(p.text, HALF_W, 118 - rise);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, HALF_W, 118 - rise);
        if (p.sub) {
          ctx.font = '800 13px system-ui, sans-serif';
          ctx.strokeText(p.sub, HALF_W, 140 - rise);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(p.sub, HALF_W, 140 - rise);
        }
        ctx.restore();
        return p.life > 0;
      });

      ctx.restore();

      hudTimer += dt;
      if (s.running && hudTimer >= 0.08) {
        hudTimer = 0;
        const kmh = Math.round((s.speed / 10600) * 285);
        const gear = Math.max(1, Math.min(6, Math.ceil(kmh / 58)));
        setHud({
          score: Math.round(s.score),
          coins: s.coins,
          nitro: Math.round(s.nitro),
          speedKmh: kmh,
          gear,
          shields: s.shields,
          stageIdx: s.stageIdx,
          combo: s.combo,
        });
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      audioRef.current?.stopEngine();
    };
  }, []);

  const handlePointerSteer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (status !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    stateRef.current.pointerSteer = Math.max(-1, Math.min(1, norm * 1.18));
  };

  const stageInfo = STAGES[hud.stageIdx] || STAGES[0];

  return (
    <div className="flex flex-col items-center gap-2.5 w-full">
      <div className="relative w-full max-w-[820px] aspect-video rounded-2xl overflow-hidden border border-cyan-400/35 shadow-[0_0_40px_rgba(6,182,212,0.28)] bg-[#07051a]">
        <canvas
          ref={canvasRef}
          width={800}
          height={450}
          data-testid="prime-nitro-canvas"
          onPointerMove={handlePointerSteer}
          onPointerDown={handlePointerSteer}
          onPointerUp={() => { stateRef.current.pointerSteer = null; }}
          onPointerLeave={() => { stateRef.current.pointerSteer = null; }}
          className="w-full h-full block touch-none cursor-crosshair"
        />

        {status === 'playing' && (
          <>
            <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1">
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-black/65 border border-white/15">
                <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: stageInfo.rail }}>
                  {stageInfo.name}
                </span>
                <span className="text-[10px] font-black text-amber-300">🪙 {hud.coins}</span>
                {hud.combo > 1 && (
                  <span className="text-[10px] font-black text-orange-400">×{hud.combo}</span>
                )}
              </div>
              <div className="flex items-center gap-3 px-3 py-1 rounded-lg bg-black/60 border border-white/10">
                <div>
                  <div className="text-[8px] font-black uppercase text-zinc-400 leading-none">Score</div>
                  <div className="text-lg font-black text-white tabular-nums leading-tight">{hud.score}</div>
                </div>
                <div className="flex items-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <Shield
                      key={i}
                      className={`w-4 h-4 ${i < hud.shields ? 'text-cyan-300 fill-cyan-400/50' : 'text-zinc-600'}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute Nitro audio' : 'Mute Nitro audio'}
              className="absolute top-3 right-3 p-2 rounded-lg bg-black/65 hover:bg-black/85 border border-white/20 text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <div className="pointer-events-none absolute bottom-3 right-3 px-3.5 py-2 rounded-xl bg-black/70 border border-cyan-400/40 min-w-[148px]">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-white tabular-nums leading-none tracking-tight">
                    {hud.speedKmh}
                  </div>
                  <div className="text-[9px] font-black uppercase tracking-widest text-cyan-300">KM/H</div>
                </div>
                <div className="px-2 py-0.5 rounded bg-amber-400 text-black text-xs font-black">
                  G{hud.gear}
                </div>
              </div>
              <div className="mt-1.5">
                <div className="flex items-center justify-between text-[8.5px] font-black uppercase text-sky-300 mb-0.5">
                  <span>NITRO</span>
                  <span>{hud.nitro}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-75"
                    style={{
                      width: `${hud.nitro}%`,
                      background: hud.nitro > 25 ? 'linear-gradient(90deg, #38bdf8, #a855f7, #f97316)' : '#ef4444',
                    }}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-300">
              Pseudo-3D Perspective Highway
            </div>
            <h4 className="text-2xl sm:text-4xl font-black text-white tracking-wider drop-shadow-[0_4px_18px_rgba(255,30,86,0.6)]">
              {status === 'ready' ? 'ASIAFLIX PRIME NITRO' : 'RACE COMPLETE'}
            </h4>
            {status === 'over' && (
              <div className="flex items-center gap-4 px-4 py-2 rounded-xl bg-black/65 border border-white/15 text-xs font-black">
                <span className="text-cyan-300">SCORE {hud.score}</span>
                <span className="text-amber-300">🪙 {hud.coins}</span>
                <span className="text-fuchsia-300">{stageInfo.name}</span>
              </div>
            )}
            <p className="text-[11px] sm:text-xs font-semibold text-zinc-200 max-w-md">
              A/D or ←/→ Steer · Hold Space / Shift for Twin Nitro · Pass close to traffic for Near-Miss combos!
            </p>
            <button
              type="button"
              data-start="true"
              onClick={startRace}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-[#ff1e56] via-orange-500 to-cyan-400 text-black text-xs sm:text-sm font-black uppercase tracking-wider shadow-xl hover:brightness-110 cursor-pointer"
            >
              {status === 'ready' ? <Play className="w-4 h-4 fill-black" /> : <RotateCcw className="w-4 h-4" />}
              {status === 'ready' ? 'Ignite Engine' : 'Race Again'}
            </button>
          </div>
        )}
      </div>

      <div className="w-full max-w-[820px] flex items-center gap-2">
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.left = true; }}
          onPointerUp={() => { stateRef.current.keys.left = false; }}
          onPointerLeave={() => { stateRef.current.keys.left = false; }}
          className="flex-1 py-2.5 rounded-xl bg-white/10 active:bg-white/25 border border-white/15 text-white text-xs font-black cursor-pointer"
        >
          ← STEER LEFT
        </button>
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.nitro = true; }}
          onPointerUp={() => { stateRef.current.keys.nitro = false; }}
          onPointerLeave={() => { stateRef.current.keys.nitro = false; }}
          className="flex-[1.3] py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-violet-600 to-orange-500 active:brightness-125 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
        >
          <Zap className="w-4 h-4 fill-white" />
          NITRO BOOST ({hud.nitro}%)
        </button>
        <button
          type="button"
          onPointerDown={() => { stateRef.current.keys.right = true; }}
          onPointerUp={() => { stateRef.current.keys.right = false; }}
          onPointerLeave={() => { stateRef.current.keys.right = false; }}
          className="flex-1 py-2.5 rounded-xl bg-white/10 active:bg-white/25 border border-white/15 text-white text-xs font-black cursor-pointer"
        >
          STEER RIGHT →
        </button>
      </div>
    </div>
  );
};
