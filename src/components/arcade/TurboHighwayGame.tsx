import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  RotateCcw,
  Zap,
  Volume2,
  VolumeX,
  Camera,
  Shield,
  Trophy,
  Timer,
  Flame,
  Siren,
  Flag,
  Maximize2,
  Minimize2,
  ArrowLeft,
} from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';
import { LandscapeGameStage } from './LandscapeGameStage';

interface TurboHighwayGameProps {
  skinPrimary: string;
  skinSecondary: string;
  onFinish: (result: { won: boolean; score: number }) => void;
}

type TrackId = 'city' | 'canyon' | 'desert' | 'stadium';
type GameModeId = 'circuit' | 'timetrial' | 'elimination' | 'drift' | 'police';
type CamMode = 'chase' | 'cockpit';

interface TrackDef {
  id: TrackId;
  name: string;
  shortName: string;
  tag: string;
  badgeColor: string;
  lapLength: number; // world meters per lap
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
  curveFactor: number;
  hillFactor: number;
  accent: string;
}

const TRACKS: TrackDef[] = [
  {
    id: 'city',
    name: 'City Streets',
    shortName: 'CITY',
    tag: 'Neon · Shortcuts',
    badgeColor: 'from-cyan-500 to-fuchsia-600',
    lapLength: 2400,
    skyTop: '#060417',
    skyMid: '#1f0b3d',
    skyBottom: '#f43f5e',
    sunTop: '#fde047',
    sunBottom: '#ff2a6d',
    hillFar: '#120829',
    hillNear: '#090517',
    groundA: '#0b0f1f',
    groundB: '#080b18',
    roadA: '#1c2135',
    roadB: '#161a2b',
    rumbleA: '#06b6d4',
    rumbleB: '#ff1e56',
    rail: '#22d3ee',
    laneStripe: 'rgba(255,255,255,0.72)',
    lampGlow: '#38bdf8',
    curveFactor: 1.0,
    hillFactor: 0.45,
    accent: '#22d3ee',
  },
  {
    id: 'canyon',
    name: 'Mountain Canyon',
    shortName: 'CANYON',
    tag: 'Hairpins · Hills',
    badgeColor: 'from-amber-500 to-orange-700',
    lapLength: 2550,
    skyTop: '#1c2648',
    skyMid: '#a8424d',
    skyBottom: '#f59e0b',
    sunTop: '#fef9c3',
    sunBottom: '#f97316',
    hillFar: '#592935',
    hillNear: '#3b1e28',
    groundA: '#4a2b20',
    groundB: '#3d2219',
    roadA: '#2b2d34',
    roadB: '#23252b',
    rumbleA: '#f8fafc',
    rumbleB: '#ea580c',
    rail: '#fbbf24',
    laneStripe: 'rgba(254,240,138,0.82)',
    lampGlow: '#fb923c',
    curveFactor: 1.38,
    hillFactor: 1.35,
    accent: '#f59e0b',
  },
  {
    id: 'desert',
    name: 'Desert Off-Road',
    shortName: 'DESERT',
    tag: 'Ramps · Crates',
    badgeColor: 'from-yellow-500 to-red-600',
    lapLength: 2450,
    skyTop: '#1e3a5f',
    skyMid: '#d97706',
    skyBottom: '#fde68a',
    sunTop: '#ffffff',
    sunBottom: '#fb923c',
    hillFar: '#a14b2d',
    hillNear: '#7c341f',
    groundA: '#c27d48',
    groundB: '#b06d3c',
    roadA: '#6b4a33',
    roadB: '#5a3d29',
    rumbleA: '#fbbf24',
    rumbleB: '#7c2d12',
    rail: '#fde047',
    laneStripe: 'rgba(254,243,199,0.5)',
    lampGlow: '#fde047',
    curveFactor: 0.92,
    hillFactor: 1.05,
    accent: '#fbbf24',
  },
  {
    id: 'stadium',
    name: 'Formula Stadium',
    shortName: 'STADIUM',
    tag: 'High Speed · GP',
    badgeColor: 'from-red-600 to-emerald-500',
    lapLength: 2700,
    skyTop: '#050814',
    skyMid: '#0f172a',
    skyBottom: '#1e3a5f',
    sunTop: '#e0f2fe',
    sunBottom: '#38bdf8',
    hillFar: '#0f1b2e',
    hillNear: '#15243b',
    groundA: '#134e3a',
    groundB: '#0f3f2f',
    roadA: '#20242c',
    roadB: '#181c22',
    rumbleA: '#ef4444',
    rumbleB: '#f8fafc',
    rail: '#cbd5e1',
    laneStripe: 'rgba(255,255,255,0.86)',
    lampGlow: '#f8fafc',
    curveFactor: 0.85,
    hillFactor: 0.25,
    accent: '#ef4444',
  },
];

const MODES: Array<{
  id: GameModeId;
  label: string;
  sub: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'circuit', label: 'Circuit Race', sub: '8 Cars · Laps', icon: Flag },
  { id: 'timetrial', label: 'Time Trial', sub: 'Vs Ghost Car', icon: Timer },
  { id: 'elimination', label: 'Elimination', sub: 'KO Every 30s', icon: Trophy },
  { id: 'drift', label: 'Drift Challenge', sub: '90s Max Pts', icon: Flame },
  { id: 'police', label: 'Police Chase', sub: 'Escape Sirens', icon: Siren },
];

interface RoadSegment {
  curve: number;
  hill: number;
  kind: 'normal' | 'shortcut_left' | 'shortcut_right' | 'ramp' | 'dirt' | 'hairpin';
}

interface RivalCar {
  id: number;
  name: string;
  lane: number; // -1..1
  targetLane: number;
  dist: number; // total meters along track
  speed: number;
  baseSpeed: number;
  color: string;
  accent: string;
  eliminated: boolean;
  isPolice?: boolean;
  sirenPhase?: number;
}

interface WorldProp {
  dist: number;
  lane: number;
  kind: 'crate' | 'ramp' | 'shortcut_gate' | 'nitro_pad' | 'traffic';
  broken: boolean;
  side?: 'left' | 'right';
  color?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface SkidMark {
  x: number;
  y: number;
  alpha: number;
}

interface PopupMsg {
  text: string;
  sub?: string;
  color: string;
  life: number;
  maxLife: number;
}

interface GhostSample {
  t: number;
  dist: number;
  lane: number;
}

interface MinimapPoint {
  x: number;
  y: number;
}

function getGhostKey(trackId: TrackId) {
  return `afp_nitro_ghost_v2_${trackId}`;
}

function getBestTimeKey(trackId: TrackId) {
  return `afp_nitro_besttime_v2_${trackId}`;
}

function loadGhost(trackId: TrackId): GhostSample[] {
  try {
    const raw = localStorage.getItem(getGhostKey(trackId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveGhost(trackId: TrackId, timeSec: number, samples: GhostSample[]) {
  try {
    const prev = Number(localStorage.getItem(getBestTimeKey(trackId)) || '0');
    if (prev <= 0 || timeSec < prev) {
      localStorage.setItem(getBestTimeKey(trackId), timeSec.toFixed(2));
      localStorage.setItem(getGhostKey(trackId), JSON.stringify(samples));
      return true;
    }
  } catch {}
  return false;
}

// Procedural track builder — 120 segments per lap with signature features
function buildTrackSegments(track: TrackDef): RoadSegment[] {
  const count = 120;
  const segs: RoadSegment[] = [];
  for (let i = 0; i < count; i++) {
    const f = i / count;
    let curve = 0;
    let hill = 0;
    let kind: RoadSegment['kind'] = 'normal';

    if (track.id === 'city') {
      if (f > 0.12 && f < 0.24) {
        curve = 0.85;
        kind = 'hairpin';
      } else if (f > 0.34 && f < 0.44) {
        curve = -0.6;
        kind = 'shortcut_left';
      } else if (f > 0.56 && f < 0.68) {
        curve = -0.9;
        kind = 'hairpin';
      } else if (f > 0.76 && f < 0.86) {
        curve = 0.5;
        kind = 'shortcut_right';
      } else {
        curve = Math.sin(f * Math.PI * 6) * 0.22;
      }
      hill = Math.sin(f * Math.PI * 4) * 0.22;
    } else if (track.id === 'canyon') {
      if ((f > 0.1 && f < 0.24) || (f > 0.48 && f < 0.64) || (f > 0.78 && f < 0.91)) {
        curve = (f > 0.48 && f < 0.64 ? -1 : 1) * 1.15;
        kind = 'hairpin';
      } else {
        curve = Math.sin(f * Math.PI * 8) * 0.42;
      }
      hill = Math.sin(f * Math.PI * 6) * 0.95 + Math.cos(f * Math.PI * 2) * 0.45;
      if (f > 0.34 && f < 0.41) kind = 'shortcut_right';
    } else if (track.id === 'desert') {
      curve = Math.sin(f * Math.PI * 6) * 0.52;
      hill = Math.sin(f * Math.PI * 8) * 0.6;
      if ((f > 0.18 && f < 0.24) || (f > 0.52 && f < 0.58) || (f > 0.8 && f < 0.86)) {
        kind = 'ramp';
      } else if ((f > 0.32 && f < 0.44) || (f > 0.65 && f < 0.74)) {
        kind = 'dirt';
      }
    } else {
      // Formula Stadium
      if (f > 0.18 && f < 0.28) {
        curve = 0.72;
        kind = 'hairpin';
      } else if (f > 0.46 && f < 0.56) {
        curve = -0.68;
      } else if (f > 0.74 && f < 0.84) {
        curve = 0.78;
        kind = 'hairpin';
      } else {
        curve = Math.sin(f * Math.PI * 4) * 0.16;
      }
      hill = Math.sin(f * Math.PI * 2) * 0.12;
      if (f > 0.62 && f < 0.68) kind = 'shortcut_left';
    }

    segs.push({
      curve: curve * track.curveFactor,
      hill: hill * track.hillFactor,
      kind,
    });
  }
  return segs;
}

function buildMinimapPath(segs: RoadSegment[]): MinimapPoint[] {
  const pts: MinimapPoint[] = [];
  let x = 0;
  let y = 0;
  let heading = 0;
  for (let i = 0; i < segs.length; i++) {
    pts.push({ x, y });
    heading += segs[i].curve * 0.055;
    x += Math.cos(heading);
    y += Math.sin(heading);
  }
  // Close & normalize nicely into 0..100 box
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const span = Math.max(maxX - minX, maxY - minY, 1);
  return pts.map((p) => ({
    x: 12 + ((p.x - minX) / span) * 76,
    y: 12 + ((p.y - minY) / span) * 76,
  }));
}

function buildProps(track: TrackDef, laps: number, mode: GameModeId): WorldProp[] {
  const props: WorldProp[] = [];
  const totalDist = track.lapLength * laps;
  let id = 1;
  for (let d = 140; d < totalDist; d += 120) {
    const segPhase = ((d % track.lapLength) / track.lapLength);
    if (track.id === 'desert' && id % 2 === 0) {
      props.push({
        dist: d,
        lane: ((id % 3) - 1) * 0.55,
        kind: 'crate',
        broken: false,
      });
      if (id % 4 === 0) {
        props.push({
          dist: d + 40,
          lane: ((id % 2) === 0 ? -0.45 : 0.45),
          kind: 'crate',
          broken: false,
        });
      }
    }
    if ((track.id === 'desert' || track.id === 'canyon') && ((segPhase > 0.19 && segPhase < 0.23) || (segPhase > 0.53 && segPhase < 0.57))) {
      props.push({ dist: d, lane: 0, kind: 'ramp', broken: false });
    }
    if (id % 5 === 0) {
      props.push({
        dist: d + 30,
        lane: id % 10 === 0 ? -0.58 : 0.58,
        kind: 'nitro_pad',
        broken: false,
      });
    }
    if (track.id === 'city' && mode !== 'timetrial' && id % 3 === 0) {
      props.push({
        dist: d + 55,
        lane: ((id % 3) - 1) * 0.62,
        kind: 'traffic',
        broken: false,
        color: id % 2 === 0 ? '#64748b' : '#475569',
      });
    }
    id++;
  }
  return props;
}

const RIVAL_PALETTE: Array<{ name: string; color: string; accent: string }> = [
  { name: 'VEX-7', color: '#ef4444', accent: '#fecaca' },
  { name: 'KAIRO', color: '#f59e0b', accent: '#fef08a' },
  { name: 'NYX', color: '#a855f7', accent: '#e9d5ff' },
  { name: 'SORA', color: '#10b981', accent: '#a7f3d0' },
  { name: 'DRIFT-X', color: '#f97316', accent: '#fed7aa' },
  { name: 'AERO', color: '#3b82f6', accent: '#bfdbfe' },
  { name: 'VOLT', color: '#ec4899', accent: '#fbcfe8' },
];

// Lightweight Web Audio SFX engine
function createNitroAudio() {
  let ctx: AudioContext | null = null;
  let muted = false;
  let lastSirenAt = 0;
  let lastScreechAt = 0;

  const ensure = () => {
    if (muted || typeof window === 'undefined') return null;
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

  const tone = (freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number) => {
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), c.currentTime + dur);
      g.gain.setValueAtTime(vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur);
    } catch {}
  };

  return {
    setMuted(m: boolean) {
      muted = m;
    },
    playNitro() {
      tone(140, 560, 0.36, 'sawtooth', 0.11);
      tone(220, 880, 0.28, 'triangle', 0.08);
    },
    playDriftScreech() {
      const now = performance.now();
      if (now - lastScreechAt < 180) return;
      lastScreechAt = now;
      tone(680, 540, 0.12, 'sawtooth', 0.032);
    },
    playRampJump() {
      tone(240, 740, 0.26, 'sine', 0.09);
    },
    playCrateSmash() {
      tone(190, 58, 0.18, 'square', 0.12);
    },
    playBump() {
      tone(110, 45, 0.16, 'sawtooth', 0.13);
    },
    playLap() {
      tone(523, 784, 0.18, 'triangle', 0.1);
      setTimeout(() => tone(784, 1046, 0.22, 'triangle', 0.09), 110);
    },
    playEliminate() {
      tone(420, 120, 0.42, 'sawtooth', 0.14);
    },
    playSiren() {
      const now = performance.now();
      if (now - lastSirenAt < 460) return;
      lastSirenAt = now;
      const hi = Math.floor(now / 460) % 2 === 0;
      tone(hi ? 820 : 620, hi ? 740 : 580, 0.38, 'sine', 0.045);
    },
    playFinish(won: boolean) {
      if (won) {
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, f * 1.05, 0.22, 'triangle', 0.1), i * 95));
      } else {
        tone(300, 130, 0.45, 'sawtooth', 0.11);
      }
    },
  };
}

export const TurboHighwayGame: React.FC<TurboHighwayGameProps> = ({
  skinPrimary,
  skinSecondary,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<ReturnType<typeof createNitroAudio> | null>(null);
  if (!audioRef.current) audioRef.current = createNitroAudio();

  const [isFullscreen, setIsFullscreen] = useState(false);

  const [trackId, setTrackId] = useState<TrackId>('city');
  const [gameMode, setGameMode] = useState<GameModeId>('circuit');
  const [totalLaps, setTotalLaps] = useState<2 | 3>(2);
  const [camMode, setCamMode] = useState<CamMode>('chase');
  const [muted, setMuted] = useState(false);
  const [phase, setPhase] = useState<'menu' | 'racing' | 'finished'>('menu');
  const [finishSummary, setFinishSummary] = useState<{
    won: boolean;
    title: string;
    subtitle: string;
    score: number;
    timeSec: number;
    position: number;
    totalCars: number;
    driftPts: number;
    newRecord?: boolean;
  } | null>(null);

  const [hud, setHud] = useState({
    speedKmh: 0,
    nitro: 100,
    nitroActive: false,
    lap: 1,
    totalLaps: 2,
    position: 1,
    aliveCount: 8,
    timeSec: 0,
    driftPts: 0,
    activeDrift: 0,
    driftMult: 1,
    elimTimer: 30,
    driftTimer: 90,
    policeDist: 100,
    bustedPct: 0,
    turnWarn: 0, // -1 left, 1 right, 0 none
    onShortcut: false,
    airborne: false,
    bestTime: 0,
    playerDot: { x: 12, y: 12 },
    rivalDots: [] as Array<{ x: number; y: number; color: string; isPolice?: boolean }>,
  });

  const inputsRef = useRef({
    left: false,
    right: false,
    drift: false,
    nitro: false,
  });
  const camModeRef = useRef<CamMode>('chase');
  useEffect(() => {
    camModeRef.current = camMode;
  }, [camMode]);
  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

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

  const activeTrack = TRACKS.find((t) => t.id === trackId) || TRACKS[0];
  const minimapPath = useRef<MinimapPoint[]>([]);

  // Live simulation ref so React re-renders never stall 60fps canvas
  const simRef = useRef<{
    running: boolean;
    track: TrackDef;
    mode: GameModeId;
    laps: number;
    segs: RoadSegment[];
    props: WorldProp[];
    rivals: RivalCar[];
    ghostSamples: GhostSample[];
    recordedGhost: GhostSample[];
    lastGhostSampleT: number;
    dist: number;
    lane: number;
    velX: number;
    speed: number; // m/s (max ~88 ~ 315 km/h)
    nitro: number;
    nitroActive: boolean;
    drifting: boolean;
    driftDir: number;
    driftTimer: number;
    driftRunDist: number;
    driftPts: number;
    driftMult: number;
    airY: number;
    airVy: number;
    timeSec: number;
    elimClock: number;
    elimNextAt: number;
    bustedPct: number;
    shake: number;
    overtakes: number;
    cratesBroken: number;
    score: number;
    particles: Particle[];
    skids: SkidMark[];
    popups: PopupMsg[];
    finished: boolean;
    roadOffset: number;
    currentCurve: number;
    currentHill: number;
    lastLap: number;
  } | null>(null);

  const spawnPopup = (text: string, color: string, sub?: string) => {
    const s = simRef.current;
    if (!s) return;
    s.popups.push({ text, sub, color, life: 1.35, maxLife: 1.35 });
    if (s.popups.length > 4) s.popups.shift();
  };

  const spawnParticles = (x: number, y: number, color: string, count: number, spread = 140, gravity = 120) => {
    const s = simRef.current;
    if (!s) return;
    for (let i = 0; i < count; i++) {
      s.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * spread * 2,
        vy: -Math.random() * spread * 0.9 - 25,
        size: 2.2 + Math.random() * 4,
        color,
        life: 0.4 + Math.random() * 0.45,
        maxLife: 0.85,
        gravity,
      });
    }
    if (s.particles.length > 140) s.particles.splice(0, s.particles.length - 140);
  };

  const getMinimapCoord = (dist: number, lapLength: number): MinimapPoint => {
    const path = minimapPath.current;
    if (!path.length) return { x: 50, y: 50 };
    const frac = ((dist % lapLength) + lapLength) % lapLength / lapLength;
    const idx = Math.floor(frac * path.length) % path.length;
    return path[idx];
  };

  const finishRace = useCallback(
    (won: boolean, title: string, subtitle: string, pos: number, totalCars: number, newRecord = false) => {
      const s = simRef.current;
      if (!s || s.finished) return;
      s.finished = true;
      s.running = false;
      const finalScore = Math.max(
        100,
        Math.round(
          s.score +
            (won ? 800 : 180) +
            Math.max(0, 8 - pos) * 120 +
            Math.round(s.driftPts * 0.35) +
            s.cratesBroken * 50 +
            s.overtakes * 30
        )
      );
      audioRef.current?.playFinish(won);
      triggerArcadeHaptic(won ? 50 : 28);
      setFinishSummary({
        won,
        title,
        subtitle,
        score: finalScore,
        timeSec: s.timeSec,
        position: pos,
        totalCars,
        driftPts: Math.round(s.driftPts),
        newRecord,
      });
      setPhase('finished');
      onFinish({ won, score: finalScore });
    },
    [onFinish]
  );

  const startRace = useCallback(() => {
    const track = TRACKS.find((t) => t.id === trackId) || TRACKS[0];
    const segs = buildTrackSegments(track);
    minimapPath.current = buildMinimapPath(segs);
    const laps = gameMode === 'timetrial' || gameMode === 'drift' || gameMode === 'police' ? 2 : totalLaps;

    const rivals: RivalCar[] = [];
    if (gameMode === 'circuit' || gameMode === 'elimination') {
      RIVAL_PALETTE.forEach((p, idx) => {
        rivals.push({
          id: idx + 1,
          name: p.name,
          lane: ((idx % 2 === 0 ? -1 : 1) * (0.25 + (idx % 3) * 0.22)),
          targetLane: ((idx % 2 === 0 ? -1 : 1) * 0.35),
          dist: 26 + idx * 24,
          speed: 44 + idx * 1.4,
          baseSpeed: 54 + idx * 1.55,
          color: p.color,
          accent: p.accent,
          eliminated: false,
        });
      });
    } else if (gameMode === 'police') {
      // 3 Interceptor Police Cars pursuing player!
      for (let i = 0; i < 3; i++) {
        rivals.push({
          id: 90 + i,
          name: `INTERCEPTOR ${i + 1}`,
          lane: i === 0 ? 0 : i === 1 ? -0.52 : 0.52,
          targetLane: 0,
          dist: i === 0 ? -16 : -36 - i * 18,
          speed: 62,
          baseSpeed: 64 + i * 1.6,
          color: '#0f172a',
          accent: '#ef4444',
          eliminated: false,
          isPolice: true,
          sirenPhase: i * 1.5,
        });
      }
      // Civilian traffic racers ahead
      for (let i = 0; i < 3; i++) {
        rivals.push({
          id: 20 + i,
          name: RIVAL_PALETTE[i].name,
          lane: (i - 1) * 0.55,
          targetLane: (i - 1) * 0.5,
          dist: 120 + i * 160,
          speed: 48,
          baseSpeed: 50,
          color: RIVAL_PALETTE[i].color,
          accent: RIVAL_PALETTE[i].accent,
          eliminated: false,
        });
      }
    }

    const bestTime = Number(localStorage.getItem(getBestTimeKey(track.id)) || '0');
    const ghostSamples = gameMode === 'timetrial' ? loadGhost(track.id) : [];

    simRef.current = {
      running: true,
      track,
      mode: gameMode,
      laps,
      segs,
      props: buildProps(track, laps + 2, gameMode),
      rivals,
      ghostSamples,
      recordedGhost: [],
      lastGhostSampleT: 0,
      dist: 0,
      lane: 0,
      velX: 0,
      speed: 22,
      nitro: 75,
      nitroActive: false,
      drifting: false,
      driftDir: 0,
      driftTimer: 0,
      driftRunDist: 0,
      driftPts: 0,
      driftMult: 1,
      airY: 0,
      airVy: 0,
      timeSec: 0,
      elimClock: 0,
      elimNextAt: 30,
      bustedPct: 0,
      shake: 0,
      overtakes: 0,
      cratesBroken: 0,
      score: 0,
      particles: [],
      skids: [],
      popups: [],
      finished: false,
      roadOffset: 0,
      currentCurve: 0,
      currentHill: 0,
      lastLap: 1,
    };

    setFinishSummary(null);
    setHud((prev) => ({ ...prev, bestTime, totalLaps: laps, lap: 1, position: 1, timeSec: 0 }));
    setPhase('racing');
    if (typeof window !== 'undefined' && (window.innerWidth < 900 || navigator.maxTouchPoints > 0)) {
      window.setTimeout(() => enterImmersiveFullscreen(), 30);
    }
    spawnPopup(
      gameMode === 'police' ? 'ESCAPE THE SIRENS!' : gameMode === 'drift' ? 'DRIFT FOR 90S!' : 'GO! GO! GO!',
      track.accent,
      track.name.toUpperCase()
    );
    triggerArcadeHaptic(25);
  }, [trackId, gameMode, totalLaps, enterImmersiveFullscreen]);

  // Keyboard bindings
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') inputsRef.current.left = true;
      if (k === 'arrowright' || k === 'd') inputsRef.current.right = true;
      if (k === ' ' || k === 'shift') inputsRef.current.drift = true;
      if (k === 'n' || k === 'e' || k === 'arrowup' || k === 'w') {
        if (k === 'n' || k === 'e') inputsRef.current.nitro = true;
      }
      if (k === 'c' && phase === 'racing') {
        setCamMode((prev) => (prev === 'chase' ? 'cockpit' : 'chase'));
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') inputsRef.current.left = false;
      if (k === 'arrowright' || k === 'd') inputsRef.current.right = false;
      if (k === ' ' || k === 'shift') inputsRef.current.drift = false;
      if (k === 'n' || k === 'e') inputsRef.current.nitro = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase]);

  // Main 60fps pseudo-3D rendering & physics loop
  useEffect(() => {
    if (phase !== 'racing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 800;
    const H = 450;
    const isMobile = window.innerWidth < 900 || navigator.maxTouchPoints > 0;
    let bufW = W;
    let bufH = H;
    let cachedSkyGrad: CanvasGradient | null = null;
    let cachedSkyHorizon = -999;
    let cachedTrackId: TrackId | null = null;
    let cachedSunGrad: CanvasGradient | null = null;
    let cachedSunKey = '';

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      const cw = parent ? parent.clientWidth : window.innerWidth;
      const ch = parent ? parent.clientHeight : window.innerHeight;
      const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
      const maxW = isMobile ? 800 : 1280;
      const targetW = Math.max(320, Math.round(cw * dpr));
      const targetH = Math.max(200, Math.round(ch * dpr));
      const capScale = targetW > maxW ? maxW / targetW : 1;
      bufW = Math.max(320, Math.round(targetW * capScale));
      bufH = Math.max(200, Math.round(targetH * capScale));
      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
        cachedSkyGrad = null;
        cachedSunGrad = null;
      }
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    const ro = typeof ResizeObserver !== 'undefined' && canvas.parentElement
      ? new ResizeObserver(() => resizeCanvas())
      : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;

    const minFrameMs = isMobile ? 28 : 0;

    const loop = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = now;
        rafId = requestAnimationFrame(loop);
        return;
      }
      if (minFrameMs > 0 && now - lastTs < minFrameMs) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const s = simRef.current;
      if (!s || !s.running) return;

      const { track, segs } = s;
      const totalRaceDist = track.lapLength * s.laps;

      // Current and lookahead road segments
      const segLen = track.lapLength / segs.length;
      const curIdx = Math.floor(((s.dist % track.lapLength) + track.lapLength) % track.lapLength / segLen) % segs.length;
      const aheadIdx = (curIdx + 6) % segs.length;
      const curSeg = segs[curIdx];
      const aheadSeg = segs[aheadIdx];

      s.currentCurve += (curSeg.curve - s.currentCurve) * Math.min(1, dt * 4.5);
      s.currentHill += (curSeg.hill - s.currentHill) * Math.min(1, dt * 3.5);

      const inp = inputsRef.current;

      // Nitro activation
      if (inp.nitro && s.nitro > 4) {
        if (!s.nitroActive) {
          audioRef.current?.playNitro();
          triggerArcadeHaptic(14);
          spawnPopup('NITRO BOOST!', '#38bdf8');
        }
        s.nitroActive = true;
        s.nitro = Math.max(0, s.nitro - dt * 28);
        s.shake = Math.min(7, s.shake + dt * 22);
      } else {
        s.nitroActive = false;
        s.nitro = Math.min(100, s.nitro + dt * 3.2);
      }

      // Surface detection (dirt patch slows slightly; shortcut grants speed+nitro)
      const onDirt = curSeg.kind === 'dirt' && s.airY <= 0.1;
      const onShortcut =
        (curSeg.kind === 'shortcut_left' && s.lane < -0.58) ||
        (curSeg.kind === 'shortcut_right' && s.lane > 0.58);

      if (onShortcut) {
        s.nitro = Math.min(100, s.nitro + dt * 20);
        s.score += dt * 120;
      }

      // Target top speed
      let topSpeed = s.nitroActive ? 88 : 66;
      if (onShortcut) topSpeed += 12;
      if (onDirt && !s.nitroActive) topSpeed *= 0.84;
      if (s.airY > 0.1) topSpeed *= 1.06;

      // Acceleration / deceleration
      const accel = s.nitroActive ? 48 : 22;
      if (s.speed < topSpeed) {
        s.speed = Math.min(topSpeed, s.speed + accel * dt);
      } else {
        s.speed = Math.max(topSpeed, s.speed - 28 * dt);
      }

      // Steering & drift physics
      const steerInput = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const wantDrift = inp.drift && s.speed > 26 && s.airY <= 0.1;
      if (wantDrift) {
        if (!s.drifting) {
          s.drifting = true;
          s.driftDir = steerInput !== 0 ? steerInput : (s.currentCurve >= 0 ? 1 : -1);
          s.driftRunDist = 0;
        } else if (steerInput !== 0) {
          s.driftDir += (steerInput - s.driftDir) * dt * 3.8;
        }
        s.driftTimer += dt;
        const stepDist = s.speed * dt;
        s.driftRunDist += stepDist;
        const gain = stepDist * (1.2 + s.driftMult * 0.3);
        s.driftPts += gain;
        s.driftMult = Math.min(5, 1 + Math.floor(s.driftTimer / 1.4));
        s.nitro = Math.min(100, s.nitro + dt * 22);
        s.score += gain * 0.6;
        audioRef.current?.playDriftScreech();

        // Sparks & skid marks
        s.skids.push({ x: W / 2 + s.lane * 155 - 26, y: H - 56, alpha: 0.72 });
        s.skids.push({ x: W / 2 + s.lane * 155 + 26, y: H - 56, alpha: 0.72 });
        if (s.skids.length > 70) s.skids.splice(0, 2);
        if (Math.random() < 0.75) {
          spawnParticles(W / 2 + s.lane * 155 + (s.driftDir > 0 ? -24 : 24), H - 54, '#fde047', 1, 95, 140);
        }
      } else if (s.drifting) {
        if (s.driftRunDist > 65) {
          spawnPopup(`DRIFT +${Math.round(s.driftRunDist)}m`, '#fbbf24', `x${s.driftMult} NITRO CHARGED`);
          s.score += Math.round(s.driftRunDist * 1.4);
          if (s.driftRunDist > 180) {
            s.speed = Math.min(90, s.speed + 9); // drift exit mini-turbo!
          }
        }
        s.drifting = false;
        s.driftTimer = 0;
        s.driftRunDist = 0;
        s.driftMult = 1;
      }

      // Apply centrifugal force + steering
      const centrifugal = -s.currentCurve * (s.speed / 80) * 1.15;
      const steerPower = s.drifting ? 2.55 : 1.95;
      s.velX += ((steerInput * steerPower) + centrifugal) * dt * 2.8;
      s.velX *= Math.pow(0.08, dt);
      s.lane += s.velX * dt;
      s.lane = Math.max(-1.12, Math.min(1.12, s.lane));

      // Guardrail bump slow-down
      if (Math.abs(s.lane) >= 1.09 && s.airY <= 0.1) {
        s.speed = Math.max(24, s.speed - 22 * dt);
        s.shake = Math.min(5, s.shake + dt * 15);
      }

      // Jump physics (Desert/Canyon ramps)
      if (s.airY > 0 || s.airVy > 0) {
        s.airY += s.airVy * dt;
        s.airVy -= 28 * dt;
        if (s.airY <= 0) {
          s.airY = 0;
          s.airVy = 0;
          s.shake = 5;
          spawnParticles(W / 2, H - 55, '#fde68a', 10, 140, 180);
          spawnPopup('AIRTIME BOOST!', '#fde047');
          s.nitro = Math.min(100, s.nitro + 18);
          s.speed = Math.min(90, s.speed + 10);
        }
      }

      // Move forward
      const prevDist = s.dist;
      s.dist += s.speed * dt;
      s.roadOffset += s.speed * dt * 0.6;
      s.timeSec += dt;
      s.shake = Math.max(0, s.shake - dt * 16);

      // Record Time Trial ghost sample every 0.18s
      if (s.mode === 'timetrial' && s.timeSec - s.lastGhostSampleT >= 0.18) {
        s.lastGhostSampleT = s.timeSec;
        s.recordedGhost.push({ t: Number(s.timeSec.toFixed(2)), dist: Math.round(s.dist), lane: Number(s.lane.toFixed(2)) });
      }

      // Lap chime
      const curLap = Math.min(s.laps, Math.floor(s.dist / track.lapLength) + 1);
      if (curLap > s.lastLap && s.mode !== 'drift') {
        s.lastLap = curLap;
        audioRef.current?.playLap();
        spawnPopup(curLap === s.laps ? 'FINAL LAP!' : `LAP ${curLap} / ${s.laps}`, '#38bdf8');
      }

      // Props collision (crates, ramps, nitro pads, traffic)
      for (const p of s.props) {
        if (p.broken) continue;
        const rel = p.dist - s.dist;
        if (rel > -6 && rel < 10) {
          const laneDiff = Math.abs(p.lane - s.lane);
          if (p.kind === 'ramp' && laneDiff < 0.55 && s.airY <= 0.1) {
            p.broken = true;
            s.airVy = 14.5;
            audioRef.current?.playRampJump();
            triggerArcadeHaptic(25);
          } else if (p.kind === 'crate' && laneDiff < 0.34 && s.airY <= 0.6) {
            p.broken = true;
            s.cratesBroken++;
            s.nitro = Math.min(100, s.nitro + 12);
            s.score += 65;
            s.shake = 3.5;
            audioRef.current?.playCrateSmash();
            spawnParticles(W / 2 + p.lane * 150, H - 70, '#d97706', 14, 210, 260);
            spawnParticles(W / 2 + p.lane * 150, H - 70, '#fef08a', 6, 170, 200);
            spawnPopup('CRATE SMASH +12% NITRO', '#fb923c');
          } else if (p.kind === 'nitro_pad' && laneDiff < 0.38) {
            p.broken = true;
            s.nitro = Math.min(100, s.nitro + 24);
            s.speed = Math.min(90, s.speed + 12);
            spawnPopup('BOOST PAD!', '#22d3ee');
          } else if (p.kind === 'traffic' && laneDiff < 0.32 && s.airY <= 0.6) {
            p.broken = true;
            s.speed = Math.max(22, s.speed * 0.64);
            s.shake = 7;
            audioRef.current?.playBump();
            triggerArcadeHaptic(45);
            spawnParticles(W / 2 + p.lane * 150, H - 72, '#ef4444', 12, 170, 140);
            spawnPopup('TRAFFIC HIT!', '#ef4444');
          }
        }
      }

      // Rival & Police AI with smart rubber-banding
      for (const r of s.rivals) {
        if (r.eliminated) continue;
        const delta = s.dist - r.dist; // positive = player ahead

        if (r.isPolice) {
          r.sirenPhase = (r.sirenPhase || 0) + dt * 11;
          const chaseSpeed = delta > 8 ? 78 : delta < -12 ? 48 : 66 + (s.nitroActive ? 6 : 0);
          r.speed += (chaseSpeed - r.speed) * dt * 2.2;
          r.targetLane += (s.lane - r.targetLane) * dt * 3.2;
          r.lane += (r.targetLane - r.lane) * dt * 4.5;
          r.dist += r.speed * dt;
          if (Math.abs(delta) < 95) {
            audioRef.current?.playSiren();
          }
          // Close siren pressure
          if (Math.abs(delta) < 22 && Math.abs(r.lane - s.lane) < 0.45 && s.airY <= 0.4) {
            s.bustedPct = Math.min(100, s.bustedPct + dt * 32);
            s.shake = Math.max(s.shake, 3);
            if (Math.random() < 0.14) audioRef.current?.playBump();
          }
        } else {
          // Smart rubber-band racing AI
          let desired = r.baseSpeed;
          if (delta > 160) desired += 14;
          else if (delta > 50) desired += 6;
          else if (delta < -140) desired -= 12;
          else if (delta < -50) desired -= 5;
          r.speed += (desired - r.speed) * dt * 1.4;
          if (Math.random() < dt * 0.6) {
            r.targetLane = ((Math.floor(Math.random() * 3) - 1) * 0.56);
          }
          r.lane += (r.targetLane - r.lane) * dt * 1.8;
          const oldR = r.dist;
          r.dist += r.speed * dt;

          // Detect overtake
          if (oldR >= prevDist && r.dist < s.dist) {
            s.overtakes++;
            s.score += 75;
            s.nitro = Math.min(100, s.nitro + 8);
            spawnPopup('OVERTAKE!', '#22c55e', `+75 PTS`);
          }

          // Light side bump
          if (Math.abs(r.dist - s.dist) < 8 && Math.abs(r.lane - s.lane) < 0.28 && s.airY <= 0.5) {
            s.speed = Math.max(24, s.speed - 14 * dt);
            const push = s.lane >= r.lane ? 0.5 : -0.5;
            s.lane = Math.max(-1.05, Math.min(1.05, s.lane + push * dt * 3.5));
            s.shake = 4;
          }
        }
      }

      if (s.mode === 'police') {
        const nearestPolice = Math.min(
          ...s.rivals.filter((r) => r.isPolice).map((r) => Math.abs(s.dist - r.dist)),
          999
        );
        if (nearestPolice > 32) {
          s.bustedPct = Math.max(0, s.bustedPct - dt * 18);
        }
        if (s.bustedPct >= 100) {
          finishRace(false, 'BUSTED!', 'Police interceptors boxed you in.', 2, 2);
          return;
        }
      }

      // Compute race standing
      const activeRacers = s.rivals.filter((r) => !r.eliminated && !r.isPolice);
      const aheadCount = activeRacers.filter((r) => r.dist > s.dist).length;
      const position = aheadCount + 1;
      const aliveCount = activeRacers.length + 1;

      // Mode win/loss checks
      if (s.mode === 'elimination') {
        s.elimClock += dt;
        if (s.elimClock >= s.elimNextAt) {
          s.elimNextAt += 30;
          if (activeRacers.length > 0) {
            const sorted = [...activeRacers].sort((a, b) => a.dist - b.dist);
            if (s.dist < sorted[0].dist) {
              finishRace(false, 'ELIMINATED!', `Finished P${position} / ${aliveCount}`, position, aliveCount);
              return;
            }
            sorted[0].eliminated = true;
            audioRef.current?.playEliminate();
            spawnPopup(`${sorted[0].name} ELIMINATED!`, '#ef4444', `${aliveCount - 1} LEFT`);
            if (activeRacers.length === 1) {
              finishRace(true, 'LAST CAR STANDING!', 'Knockout Champion!', 1, 8);
              return;
            }
          }
        }
      } else if (s.mode === 'drift') {
        if (s.timeSec >= 90) {
          const won = s.driftPts >= 2800;
          finishRace(
            won,
            won ? 'DRIFT KING!' : 'DRIFT COMPLETE',
            `${Math.round(s.driftPts).toLocaleString()} Drift Points`,
            won ? 1 : 2,
            1
          );
          return;
        }
      } else if (s.dist >= totalRaceDist) {
        if (s.mode === 'timetrial') {
          const newRec = saveGhost(track.id, s.timeSec, s.recordedGhost);
          finishRace(
            true,
            newRec ? 'NEW GHOST RECORD!' : 'TIME TRIAL COMPLETE',
            `Finish Time: ${s.timeSec.toFixed(2)}s`,
            1,
            1,
            newRec
          );
          return;
        } else if (s.mode === 'police') {
          finishRace(true, 'ESCAPED!', `Outran all interceptors in ${s.timeSec.toFixed(1)}s`, 1, 1);
          return;
        } else {
          const won = position <= 3;
          finishRace(
            won,
            position === 1 ? 'VICTORY! P1' : won ? `PODIUM P${position}!` : `FINISHED P${position}`,
            `${track.name} · ${s.timeSec.toFixed(2)}s`,
            position,
            aliveCount
          );
          return;
        }
      }

      // ---- DRAW SCENE (aspect-correct viewport fill) ----
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = track.skyTop;
      ctx.fillRect(0, 0, bufW, bufH * 0.55);
      ctx.fillStyle = track.groundB;
      ctx.fillRect(0, bufH * 0.45, bufW, bufH * 0.6);

      const fitScale = Math.min(bufW / W, bufH / H);
      const offsetX = (bufW - W * fitScale) * 0.5;
      const offsetY = (bufH - H * fitScale) * 0.5;

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(fitScale, fitScale);
      const sx = s.shake > 0 ? (Math.random() - 0.5) * s.shake * 2 : 0;
      const sy = s.shake > 0 ? (Math.random() - 0.5) * s.shake * 1.4 : 0;
      ctx.translate(sx, sy);

      // Dynamic FOV zoom on nitro
      const fovScale = s.nitroActive ? 1.045 : 1.0;
      if (fovScale !== 1.0) {
        ctx.translate(W / 2, H / 2);
        ctx.scale(fovScale, fovScale);
        ctx.translate(-W / 2, -H / 2);
      }

      const horizonY = Math.round(H * 0.43 - s.currentHill * 22 + s.airY * 18);

      // 1) Cached Sky Gradient (rebuilt only on resize, track change, or >4px horizon shift)
      if (!cachedSkyGrad || cachedTrackId !== track.id || Math.abs(horizonY - cachedSkyHorizon) >= 4) {
        cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        cachedSkyGrad.addColorStop(0, track.skyTop);
        cachedSkyGrad.addColorStop(0.58, track.skyMid);
        cachedSkyGrad.addColorStop(1, track.skyBottom);
        cachedSkyHorizon = horizonY;
        cachedTrackId = track.id;
      }
      ctx.fillStyle = cachedSkyGrad;
      ctx.fillRect(-120, -40, W + 240, horizonY + 52);

      // Sun / Stadium Halo (cached gradient bucketed to reduce per-frame allocations)
      const sunX = W / 2 - s.currentCurve * 65;
      const sunY = horizonY - (track.id === 'stadium' ? 92 : 34);
      const sunKey = `${track.id}:${Math.round(sunX / 8)}:${Math.round(sunY / 6)}`;
      if (!cachedSunGrad || cachedSunKey !== sunKey) {
        cachedSunGrad = ctx.createLinearGradient(sunX, sunY - 52, sunX, sunY + 52);
        cachedSunGrad.addColorStop(0, track.sunTop);
        cachedSunGrad.addColorStop(1, track.sunBottom);
        cachedSunKey = sunKey;
      }
      ctx.fillStyle = cachedSunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, track.id === 'stadium' ? 28 : 48, 0, Math.PI * 2);
      ctx.fill();

      // Theme Backdrop Silhouette (City Skyline / Canyon Peaks / Desert Mesas / Stadium Grandstands)
      const scrollShift = s.currentCurve * 95;
      ctx.fillStyle = track.hillFar;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 4);
      if (track.id === 'city') {
        for (let bx = -120; bx <= W + 120; bx += 44) {
          const h = 28 + Math.abs(Math.sin((bx + scrollShift) * 0.04)) * 74;
          ctx.lineTo(bx, horizonY - h);
          ctx.lineTo(bx + 36, horizonY - h);
          ctx.lineTo(bx + 36, horizonY + 4);
        }
        ctx.fill();
        // Glowing neon windows
        ctx.fillStyle = 'rgba(56,189,248,0.45)';
        for (let bx = -80; bx <= W + 80; bx += 44) {
          const h = 28 + Math.abs(Math.sin((bx + scrollShift) * 0.04)) * 74;
          if (h > 45) {
            ctx.fillRect(bx + 8, horizonY - h + 10, 5, 5);
            ctx.fillRect(bx + 20, horizonY - h + 18, 5, 5);
            ctx.fillRect(bx + 12, horizonY - h + 30, 5, 5);
          }
        }
      } else if (track.id === 'stadium') {
        ctx.fillRect(0, horizonY - 52, W, 56);
        // Floodlight towers
        ctx.fillStyle = '#e0f2fe';
        for (let lx = 60; lx < W; lx += 170) {
          ctx.fillRect(lx, horizonY - 96, 4, 48);
          ctx.beginPath();
          ctx.arc(lx + 2, horizonY - 98, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        // Twinkling crowd LEDs
        for (let i = 0; i < 65; i++) {
          ctx.fillStyle = i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#fde047' : '#38bdf8';
          ctx.fillRect((i * 19 + now * 0.02) % W, horizonY - 12 - (i % 5) * 6, 3, 2);
        }
      } else {
        for (let px = -80; px <= W + 80; px += 60) {
          const peak = 26 + Math.abs(Math.sin((px + scrollShift) * 0.022)) * (track.id === 'canyon' ? 76 : 44);
          ctx.lineTo(px, horizonY - peak);
        }
        ctx.lineTo(W, horizonY + 4);
        ctx.closePath();
        ctx.fill();
      }

      // 2) Pseudo-3D Road Strips
      const roadHalfBottom = W * 0.44;
      const roadHalfTop = 26;
      const stripCount = 46;
      const maxZ = H - horizonY;
      const segBaseOffset = s.roadOffset;

      const project = (zNorm: number, laneX: number) => {
        // zNorm 0 = horizon, 1 = bottom
        const depth = Math.pow(zNorm, 1.9);
        const y = horizonY + depth * maxZ;
        const curveShift = s.currentCurve * Math.pow(1 - zNorm, 2.0) * 185;
        const center = W / 2 + curveShift - s.lane * (depth * 140);
        const halfW = roadHalfTop + (roadHalfBottom - roadHalfTop) * depth;
        return { x: center + laneX * halfW, y, halfW, scale: 0.14 + depth * 0.86, center };
      };

      for (let i = 0; i < stripCount; i++) {
        const z0 = i / stripCount;
        const z1 = (i + 1) / stripCount;
        const p0 = project(z0, 0);
        const p1 = project(z1, 0);
        const stripe = Math.floor((segBaseOffset * 0.55) + (1 / (z0 + 0.08)) * 2.2) % 2 === 0;

        // Ground
        ctx.fillStyle = stripe ? track.groundA : track.groundB;
        ctx.fillRect(0, p0.y, W, p1.y - p0.y + 1.5);

        // Shortcut neon lane indicator on city/canyon/stadium
        if (aheadSeg.kind === 'shortcut_left' || curSeg.kind === 'shortcut_left') {
          ctx.fillStyle = 'rgba(34,211,238,0.28)';
          ctx.beginPath();
          ctx.moveTo(p0.center - p0.halfW * 1.18, p0.y);
          ctx.lineTo(p0.center - p0.halfW * 0.94, p0.y);
          ctx.lineTo(p1.center - p1.halfW * 0.94, p1.y + 1);
          ctx.lineTo(p1.center - p1.halfW * 1.18, p1.y + 1);
          ctx.fill();
        }
        if (aheadSeg.kind === 'shortcut_right' || curSeg.kind === 'shortcut_right') {
          ctx.fillStyle = 'rgba(34,211,238,0.28)';
          ctx.beginPath();
          ctx.moveTo(p0.center + p0.halfW * 0.94, p0.y);
          ctx.lineTo(p0.center + p0.halfW * 1.18, p0.y);
          ctx.lineTo(p1.center + p1.halfW * 1.18, p1.y + 1);
          ctx.lineTo(p1.center + p1.halfW * 0.94, p1.y + 1);
          ctx.fill();
        }

        // Rumble / Kerbs
        ctx.fillStyle = stripe ? track.rumbleA : track.rumbleB;
        ctx.beginPath();
        ctx.moveTo(p0.center - p0.halfW * 1.12, p0.y);
        ctx.lineTo(p0.center + p0.halfW * 1.12, p0.y);
        ctx.lineTo(p1.center + p1.halfW * 1.12, p1.y + 1.5);
        ctx.lineTo(p1.center - p1.halfW * 1.12, p1.y + 1.5);
        ctx.fill();

        // Asphalt surface
        ctx.fillStyle = curSeg.kind === 'dirt' && track.id === 'desert'
          ? (stripe ? '#784c2e' : '#694025')
          : (stripe ? track.roadA : track.roadB);
        ctx.beginPath();
        ctx.moveTo(p0.center - p0.halfW, p0.y);
        ctx.lineTo(p0.center + p0.halfW, p0.y);
        ctx.lineTo(p1.center + p1.halfW, p1.y + 1.5);
        ctx.lineTo(p1.center - p1.halfW, p1.y + 1.5);
        ctx.fill();

        // Dashed lane dividers
        if (stripe) {
          ctx.fillStyle = track.laneStripe;
          [-0.33, 0.33].forEach((ld) => {
            const w0 = Math.max(1, 3.2 * p0.scale);
            const w1 = Math.max(1, 3.2 * p1.scale);
            ctx.beginPath();
            ctx.moveTo(p0.center + ld * p0.halfW - w0, p0.y);
            ctx.lineTo(p0.center + ld * p0.halfW + w0, p0.y);
            ctx.lineTo(p1.center + ld * p1.halfW + w1, p1.y + 1);
            ctx.lineTo(p1.center + ld * p1.halfW - w1, p1.y + 1);
            ctx.fill();
          });
        }

        // Sharp turn chevron arrows on outside barrier (Golden Rule #1)
        if (Math.abs(aheadSeg.curve) > 0.72 && i % 6 === 0 && i > 8) {
          const dir = aheadSeg.curve > 0 ? 1 : -1;
          const bx = p0.center - dir * p0.halfW * 1.24;
          const bw = 10 * p0.scale;
          const bh = 18 * p0.scale;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(bx - bw * 0.6, p0.y - bh, bw * 1.2, bh);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = Math.max(1.5, 2.5 * p0.scale);
          ctx.beginPath();
          ctx.moveTo(bx - dir * bw * 0.3, p0.y - bh * 0.8);
          ctx.lineTo(bx + dir * bw * 0.3, p0.y - bh * 0.5);
          ctx.lineTo(bx - dir * bw * 0.3, p0.y - bh * 0.2);
          ctx.stroke();
        }
      }

      // 3) Draw Skid Marks
      for (let i = s.skids.length - 1; i >= 0; i--) {
        const sk = s.skids[i];
        sk.alpha -= dt * 1.3;
        if (sk.alpha <= 0) {
          s.skids.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(10,10,14,${sk.alpha})`;
        ctx.fillRect(sk.x - 4, sk.y, 8, 5);
      }

      // 4) Draw Props (crates, ramps, nitro pads, traffic) sorted back-to-front
      const visibleProps = s.props
        .filter((p) => !p.broken && p.dist > s.dist - 2 && p.dist < s.dist + 210)
        .sort((a, b) => b.dist - a.dist);

      for (const p of visibleProps) {
        const zNorm = 1 - (p.dist - s.dist) / 210;
        if (zNorm <= 0.04 || zNorm > 1.05) continue;
        const proj = project(zNorm, p.lane);
        const sz = proj.scale;

        if (p.kind === 'ramp') {
          const rw = 88 * sz;
          const rh = 24 * sz;
          const rg = ctx.createLinearGradient(proj.x, proj.y - rh, proj.x, proj.y);
          rg.addColorStop(0, '#fde047');
          rg.addColorStop(1, '#ea580c');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(proj.x - rw / 2, proj.y);
          ctx.lineTo(proj.x + rw / 2, proj.y);
          ctx.lineTo(proj.x + rw * 0.36, proj.y - rh);
          ctx.lineTo(proj.x - rw * 0.36, proj.y - rh);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = Math.max(1, 2 * sz);
          ctx.stroke();
        } else if (p.kind === 'crate') {
          const cw = 34 * sz;
          const ch = 26 * sz;
          ctx.fillStyle = '#92400e';
          ctx.fillRect(proj.x - cw / 2, proj.y - ch, cw, ch);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = Math.max(1, 2 * sz);
          ctx.strokeRect(proj.x - cw / 2, proj.y - ch, cw, ch);
          ctx.beginPath();
          ctx.moveTo(proj.x - cw / 2, proj.y - ch);
          ctx.lineTo(proj.x + cw / 2, proj.y);
          ctx.moveTo(proj.x + cw / 2, proj.y - ch);
          ctx.lineTo(proj.x - cw / 2, proj.y);
          ctx.stroke();
        } else if (p.kind === 'nitro_pad') {
          const nw = 50 * sz;
          const nh = 11 * sz;
          ctx.fillStyle = '#06b6d4';
          ctx.fillRect(proj.x - nw / 2, proj.y - nh, nw, nh);
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(proj.x, proj.y - nh * 1.15);
          ctx.lineTo(proj.x - nw * 0.3, proj.y - nh * 0.15);
          ctx.lineTo(proj.x + nw * 0.3, proj.y - nh * 0.15);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'traffic') {
          drawCarBody(ctx, proj.x, proj.y, sz, p.color || '#64748b', '#94a3b8', false, false);
        }
      }

      // 5) Draw Time Trial Ghost Car
      if (s.mode === 'timetrial' && s.ghostSamples.length > 0) {
        const gs = s.ghostSamples.find((g) => g.t >= s.timeSec) || s.ghostSamples[s.ghostSamples.length - 1];
        const rel = gs.dist - s.dist;
        if (rel > -5 && rel < 210) {
          const zNorm = 1 - rel / 210;
          const proj = project(Math.max(0.05, Math.min(1, zNorm)), gs.lane);
          ctx.save();
          ctx.globalAlpha = 0.44;
          drawCarBody(ctx, proj.x, proj.y, proj.scale, '#38bdf8', '#e0f2fe', false, false);
          ctx.restore();
        }
      }

      // 6) Draw Rivals & Police Interceptors
      const visibleRivals = s.rivals
        .filter((r) => !r.eliminated && r.dist > s.dist - 8 && r.dist < s.dist + 210)
        .sort((a, b) => b.dist - a.dist);

      for (const r of visibleRivals) {
        const zNorm = Math.max(0.04, Math.min(1.03, 1 - (r.dist - s.dist) / 210));
        const proj = project(zNorm, r.lane);
        drawCarBody(
          ctx,
          proj.x,
          proj.y,
          proj.scale,
          r.color,
          r.accent,
          Boolean(r.isPolice),
          Boolean(r.isPolice) && Math.sin(r.sirenPhase || 0) > 0
        );
      }

      // 7) Draw Player Supercar (Chase Cam) OR Bonnet/Cockpit Cam
      const playerX = W / 2 + s.lane * 155;
      const playerY = H - 36 - s.airY * 18;
      const tilt = (steerInput * 0.14) + (s.drifting ? s.driftDir * 0.18 : 0);

      if (camModeRef.current === 'chase') {
        ctx.save();
        ctx.translate(playerX, playerY);
        ctx.rotate(tilt);

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 12 + s.airY * 16, 48, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Twin Nitro exhaust flames
        if (s.nitroActive) {
          const fl = 28 + Math.random() * 24;
          [-16, 16].forEach((ox) => {
            const fg = ctx.createLinearGradient(ox, 2, ox, fl);
            fg.addColorStop(0, '#ffffff');
            fg.addColorStop(0.35, '#38bdf8');
            fg.addColorStop(1, 'rgba(56,189,248,0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.moveTo(ox - 7, 4);
            ctx.lineTo(ox + 7, 4);
            ctx.lineTo(ox, fl);
            ctx.closePath();
            ctx.fill();
          });
        }

        drawCarBody(ctx, 0, 4, 1.48, skinPrimary || '#06b6d4', skinSecondary || '#ff1e56', false, false);
        ctx.restore();
      } else {
        // Bonnet / Cockpit Cam
        ctx.save();
        ctx.translate(W / 2, H);
        ctx.rotate(tilt * 0.45);
        // Sleek painted hood / bonnet
        const hoodGrad = ctx.createLinearGradient(0, -110, 0, 0);
        hoodGrad.addColorStop(0, skinPrimary || '#06b6d4');
        hoodGrad.addColorStop(1, '#090b12');
        ctx.fillStyle = hoodGrad;
        ctx.beginPath();
        ctx.moveTo(-250, 0);
        ctx.lineTo(-140, -108);
        ctx.lineTo(140, -108);
        ctx.lineTo(250, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = skinSecondary || '#ff1e56';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Windshield frame pillars
        ctx.fillStyle = 'rgba(8,10,18,0.88)';
        ctx.fillRect(-W, -H, 32, H);
        ctx.fillRect(W - 32, -H, 32, H);
        // Dashboard steering wheel arc
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.arc(0, 12, 74, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.strokeStyle = s.nitroActive ? '#38bdf8' : (skinSecondary || '#ef4444');
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 12, 74, Math.PI * 1.44, Math.PI * 1.56);
        ctx.stroke();
        ctx.restore();
      }

      // 8) Nitro edge motion-blur speed lines
      if (s.nitroActive || s.speed > 70) {
        ctx.strokeStyle = s.nitroActive ? 'rgba(56,189,248,0.45)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = s.nitroActive ? 2.4 : 1.4;
        for (let i = 0; i < (s.nitroActive ? 16 : 8); i++) {
          const ang = (i / (s.nitroActive ? 16 : 8)) * Math.PI * 2 + now * 0.002;
          const r1 = 230 + (i % 3) * 28;
          const r2 = r1 + (s.nitroActive ? 95 : 45);
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(ang) * r1, H / 2 + Math.sin(ang) * r1 * 0.56);
          ctx.lineTo(W / 2 + Math.cos(ang) * r2, H / 2 + Math.sin(ang) * r2 * 0.56);
          ctx.stroke();
        }
      }

      // 9) Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += pt.gravity * dt;
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // 10) Floating action popups
      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          s.popups.splice(i, 1);
          continue;
        }
        const a = Math.min(1, pop.life / 0.45);
        const yOff = (1 - pop.life / pop.maxLife) * 34;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.font = '900 22px system-ui, sans-serif';
        ctx.fillStyle = '#000';
        ctx.fillText(pop.text, W / 2 + 2, 120 - yOff + 2);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, W / 2, 120 - yOff);
        if (pop.sub) {
          ctx.font = '700 12px system-ui, sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(pop.sub, W / 2, 138 - yOff);
        }
        ctx.restore();
      }

      // Police Chase vignette pulse
      if (s.mode === 'police' && s.bustedPct > 10) {
        const red = Math.sin(now * 0.015) > 0;
        ctx.strokeStyle = red ? 'rgba(239,68,68,0.55)' : 'rgba(59,130,246,0.55)';
        ctx.lineWidth = 14;
        ctx.strokeRect(0, 0, W, H);
      }

      ctx.restore();

      // Throttle React HUD state updates (~10 fps) for ultra-smooth 60fps Canvas
      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        const playerDot = getMinimapCoord(s.dist, track.lapLength);
        const rivalDots = s.rivals
          .filter((r) => !r.eliminated)
          .map((r) => ({
            ...getMinimapCoord(r.dist, track.lapLength),
            color: r.isPolice ? '#38bdf8' : r.color,
            isPolice: r.isPolice,
          }));
        const turnWarn = aheadSeg.curve > 0.72 ? 1 : aheadSeg.curve < -0.72 ? -1 : 0;
        setHud((prev) => ({
          ...prev,
          speedKmh: Math.round(s.speed * 3.55),
          nitro: Math.round(s.nitro),
          nitroActive: s.nitroActive,
          lap: Math.min(s.laps, Math.floor(s.dist / track.lapLength) + 1),
          totalLaps: s.laps,
          position,
          aliveCount,
          timeSec: s.timeSec,
          driftPts: Math.round(s.driftPts),
          activeDrift: s.drifting ? Math.round(s.driftRunDist) : 0,
          driftMult: s.driftMult,
          elimTimer: Math.max(0, Math.ceil(s.elimNextAt - s.elimClock)),
          driftTimer: Math.max(0, Math.ceil(90 - s.timeSec)),
          policeDist: Math.round(
            Math.min(...s.rivals.filter((r) => r.isPolice).map((r) => Math.abs(s.dist - r.dist)), 999)
          ),
          bustedPct: Math.round(s.bustedPct),
          turnWarn,
          onShortcut,
          airborne: s.airY > 0.1,
          playerDot,
          rivalDots,
        }));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
      ro?.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [phase, skinPrimary, skinSecondary, finishRace]);

  const holdBtn = (key: 'left' | 'right' | 'drift' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      inputsRef.current[key] = true;
    },
    onPointerUp: () => {
      inputsRef.current[key] = false;
    },
    onPointerLeave: () => {
      inputsRef.current[key] = false;
    },
    onPointerCancel: () => {
      inputsRef.current[key] = false;
    },
  });

  const minimapPolyline = minimapPath.current.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="relative w-full flex flex-col items-center gap-3 select-none">
      {phase === 'menu' && (
        <div className="w-full max-w-4xl rounded-2xl bg-[#0b0e18]/95 border border-white/10 p-4 sm:p-5 shadow-2xl space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  Asphalt Blueprint
                </span>
                <span className="text-[11px] font-bold text-zinc-400">4 Tracks · 5 Modes · Dual Cam</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-0.5">
                AsiaFlix Prime Nitro
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 cursor-pointer"
              aria-label="Toggle Sound"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* 4 Selectable Track Themes */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-2">1. Select Track</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TRACKS.map((t) => {
                const selected = t.id === trackId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTrackId(t.id)}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? `bg-gradient-to-br ${t.badgeColor} border-white/40 text-white shadow-lg scale-[1.02]`
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                    }`}
                  >
                    <div className="text-xs font-black truncate">{t.name}</div>
                    <div className={`text-[10px] font-semibold mt-0.5 ${selected ? 'text-white/90' : 'text-zinc-400'}`}>
                      {t.tag}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Selectable Game Modes */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-2">2. Select Mode</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {MODES.map((m) => {
                const Icon = m.icon;
                const selected = m.id === gameMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setGameMode(m.id)}
                    className={`p-2.5 rounded-xl border flex flex-col items-start gap-1 transition-all cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_20px_rgba(6,182,212,0.25)]'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${selected ? 'text-cyan-300' : 'text-zinc-400'}`} />
                    <span className="text-[11px] font-black leading-tight">{m.label}</span>
                    <span className="text-[9.5px] font-semibold text-zinc-400">{m.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Laps & Start Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {(gameMode === 'circuit' || gameMode === 'elimination') ? (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Laps:</span>
                {([2, 3] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalLaps(n)}
                    className={`px-3 py-1 rounded-lg text-xs font-black border cursor-pointer ${
                      totalLaps === n
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/[0.05] text-zinc-300 border-white/10'
                    }`}
                  >
                    {n} Laps
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] font-bold text-zinc-400">
                Keys: A/D or Arrows · Space = Drift · N/E = Nitro · C = Cam
              </span>
            )}

            <button
              type="button"
              onClick={startRace}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-black font-black text-sm flex items-center gap-2 shadow-[0_0_24px_rgba(6,182,212,0.45)] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-black" />
              <span>START RACE</span>
            </button>
          </div>
        </div>
      )}

      {phase !== 'menu' && (() => {
        const useLandscapeStage =
          typeof window !== 'undefined' &&
          (window.innerWidth < 1024 ||
            (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));
        const raceStageNode = (
          <div
            ref={stageRef}
            className={
              useLandscapeStage
                ? 'relative w-full h-full bg-black overflow-hidden flex items-center justify-center'
                : 'fixed inset-0 z-[100200] w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center'
            }
          >
            <canvas ref={canvasRef} className="w-full h-full block touch-none" />

            {/* Top Racing HUD */}
            {phase === 'racing' && (
              <div
                className="pointer-events-none absolute top-0 left-0 right-0 flex items-start justify-between gap-2"
                style={{
                  paddingTop: useLandscapeStage ? '2.75rem' : 'max(0.65rem, env(safe-area-inset-top))',
                  paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                  paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
                }}
              >
              {/* Left Cluster: Position / Lap / Mode Info */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/75 border border-white/15">
                  <span className="text-lg sm:text-xl font-black text-amber-300 leading-none">
                    P{hud.position}
                    <span className="text-[11px] text-zinc-400 font-bold"> / {hud.aliveCount}</span>
                  </span>
                  <div className="h-5 w-[1px] bg-white/15" />
                  <span className="text-[11px] font-black text-white">
                    {gameMode === 'drift'
                      ? `${hud.driftTimer}s LEFT`
                      : `LAP ${hud.lap}/${hud.totalLaps}`}
                  </span>
                </div>

                {gameMode === 'elimination' && (
                  <div className="px-2.5 py-1 rounded-lg bg-red-600/85 text-white text-[10px] font-black tracking-wide inline-flex items-center gap-1 w-fit">
                    KO IN {hud.elimTimer}s
                  </div>
                )}
                {gameMode === 'police' && (
                  <div className="px-2.5 py-1 rounded-lg bg-black/75 border border-red-500/40 text-[10px] font-black text-red-300 inline-flex items-center gap-1.5 w-fit">
                    <Shield className="w-3 h-3" />
                    <span>SIREN {hud.bustedPct}%</span>
                  </div>
                )}
                {hud.activeDrift > 0 && (
                  <div className="px-2.5 py-1 rounded-lg bg-amber-500/90 text-black text-[11px] font-black shadow-lg inline-flex items-center gap-1 w-fit">
                    <Flame className="w-3.5 h-3.5" />
                    <span>DRIFT +{hud.activeDrift}m (x{hud.driftMult})</span>
                  </div>
                )}
              </div>

              {/* Center Turn Warning Arrow */}
              {hud.turnWarn !== 0 && (
                <div className="px-3 py-1 rounded-xl bg-amber-400/90 text-black text-xs font-black tracking-wider shadow-lg animate-pulse">
                  {hud.turnWarn > 0 ? 'RIGHT TURN >>>' : '<<< LEFT TURN'}
                </div>
              )}

              {/* Right Cluster: Minimap + Speed + Cam & Audio toggles */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCamMode((p) => (p === 'chase' ? 'cockpit' : 'chase'))}
                    className="px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/85 border border-white/15 text-[10px] font-black text-cyan-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3 h-3" />
                    <span>{camMode === 'chase' ? 'CHASE' : 'HOOD'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    className="p-1.5 rounded-lg bg-black/75 hover:bg-black/90 border border-white/15 text-zinc-100 cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute Nitro audio' : 'Mute Nitro audio'}
                    className="p-1.5 rounded-lg bg-black/75 hover:bg-black/90 border border-white/15 text-zinc-200 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (simRef.current) simRef.current.running = false;
                      exitImmersiveFullscreen();
                      setPhase('menu');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/75 hover:bg-red-600/85 border border-white/15 text-[10px] font-black text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" /> Exit
                  </button>
                </div>

                {/* Speedometer & Nitro Bar */}
                <div className="px-3 py-1.5 rounded-xl bg-black/80 border border-white/15 text-right min-w-[106px]">
                  <div className="text-lg sm:text-xl font-black text-white leading-none tabular-nums">
                    {hud.speedKmh} <span className="text-[10px] text-cyan-300 font-bold">KM/H</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 mt-1 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${hud.nitroActive ? 'bg-cyan-300 shadow-[0_0_8px_#22d3ee]' : 'bg-gradient-to-r from-cyan-400 to-amber-400'}`}
                      style={{ width: `${hud.nitro}%` }}
                    />
                  </div>
                </div>

                {/* Track Loop Minimap */}
                {minimapPolyline && (
                  <svg viewBox="0 0 100 100" className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-black/55 border border-white/15 backdrop-blur-sm">
                    <polyline
                      points={minimapPolyline}
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="5"
                      strokeLinejoin="round"
                    />
                    {hud.rivalDots.map((d, idx) => (
                      <circle key={idx} cx={d.x} cy={d.y} r={d.isPolice ? 4 : 3} fill={d.color} />
                    ))}
                    <circle cx={hud.playerDot.x} cy={hud.playerDot.y} r="4.8" fill="#fde047" stroke="#000" strokeWidth="1.5" />
                  </svg>
                )}
              </div>
            </div>
          )}

          {/* On-Screen Ergonomic Corner Touch / Click Controls */}
          {phase === 'racing' && (
            <div
              className="absolute bottom-0 left-0 right-0 flex items-end justify-between pointer-events-none"
              style={{
                paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))',
                paddingLeft: 'max(0.85rem, env(safe-area-inset-left))',
                paddingRight: 'max(0.85rem, env(safe-area-inset-right))',
              }}
            >
              <div className="flex items-center gap-2.5 pointer-events-auto">
                <button
                  type="button"
                  {...holdBtn('left')}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-black/65 active:bg-cyan-500/80 border border-white/25 text-white font-black text-xl cursor-pointer touch-none"
                >
                  ◀
                </button>
                <button
                  type="button"
                  {...holdBtn('right')}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-black/65 active:bg-cyan-500/80 border border-white/25 text-white font-black text-xl cursor-pointer touch-none"
                >
                  ▶
                </button>
              </div>
              <div className="flex items-center gap-2.5 pointer-events-auto">
                <button
                  type="button"
                  {...holdBtn('drift')}
                  className="px-4 h-14 sm:h-16 rounded-2xl bg-amber-500/85 active:bg-amber-400 border border-amber-200/50 text-black font-black text-xs sm:text-sm cursor-pointer touch-none"
                >
                  DRIFT
                </button>
                <button
                  type="button"
                  {...holdBtn('nitro')}
                  className="px-4 h-14 sm:h-16 rounded-2xl bg-cyan-500/90 active:bg-cyan-300 border border-cyan-100/50 text-black font-black text-xs sm:text-sm flex items-center gap-1 cursor-pointer touch-none"
                >
                  <Zap className="w-4 h-4 fill-black" />
                  <span>NITRO</span>
                </button>
              </div>
            </div>
          )}

          {/* Finish Overlay */}
          {phase === 'finished' && finishSummary && (
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-5 text-center">
              <div className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${finishSummary.won ? 'bg-amber-400 text-black' : 'bg-red-600 text-white'}`}>
                {finishSummary.newRecord ? 'NEW RECORD' : activeTrack.name}
              </div>
              <h3 className="text-2xl sm:text-3xl font-black text-white">{finishSummary.title}</h3>
              <p className="text-xs sm:text-sm font-semibold text-zinc-300">{finishSummary.subtitle}</p>
              <div className="flex items-center gap-4 text-xs font-black text-white mt-1">
                <span>Score: <span className="text-amber-300">{finishSummary.score.toLocaleString()}</span></span>
                <span>Drift: <span className="text-cyan-300">{finishSummary.driftPts.toLocaleString()}</span></span>
                <span>Time: <span className="text-emerald-300">{finishSummary.timeSec.toFixed(2)}s</span></span>
              </div>
              <div className="flex items-center gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={startRace}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-black text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>RACE AGAIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exitImmersiveFullscreen();
                    setPhase('menu');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-sm border border-white/15 cursor-pointer"
                >
                  TRACKS / MODES
                </button>
              </div>
            </div>
          )}
        </div>
        );
        return (
          <LandscapeGameStage
            title="Prime Nitro"
            active={useLandscapeStage}
            onExit={() => {
              if (simRef.current) simRef.current.running = false;
              exitImmersiveFullscreen();
              setPhase('menu');
            }}
          >
            {raceStageNode}
          </LandscapeGameStage>
        );
      })()}
    </div>
  );
};

function drawCarBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  primary: string,
  accent: string,
  isPolice: boolean,
  sirenRed: boolean
) {
  const w = 52 * scale;
  const h = 24 * scale;
  ctx.save();
  ctx.translate(x, y);

  // Tires
  ctx.fillStyle = '#09090b';
  ctx.fillRect(-w * 0.48, -h * 0.36, w * 0.16, h * 0.42);
  ctx.fillRect(w * 0.32, -h * 0.36, w * 0.16, h * 0.42);

  // Main chassis
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, 0);
  ctx.lineTo(-w * 0.52, -h * 0.48);
  ctx.lineTo(-w * 0.34, -h * 0.96);
  ctx.lineTo(w * 0.34, -h * 0.96);
  ctx.lineTo(w * 0.52, -h * 0.48);
  ctx.lineTo(w * 0.46, 0);
  ctx.closePath();
  ctx.fill();

  // Glass cabin
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(-w * 0.28, -h * 0.96);
  ctx.lineTo(-w * 0.2, -h * 1.48);
  ctx.lineTo(w * 0.2, -h * 1.48);
  ctx.lineTo(w * 0.28, -h * 0.96);
  ctx.closePath();
  ctx.fill();

  // Rear Spoiler
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.44, -h * 1.08, w * 0.88, Math.max(2, h * 0.14));

  // Taillights
  ctx.fillStyle = '#ff1e56';
  ctx.fillRect(-w * 0.44, -h * 0.58, w * 0.2, Math.max(2, h * 0.18));
  ctx.fillRect(w * 0.24, -h * 0.58, w * 0.2, Math.max(2, h * 0.18));

  // Police flashing siren lightbar
  if (isPolice) {
    ctx.fillStyle = sirenRed ? '#ef4444' : '#3b82f6';
    ctx.fillRect(-w * 0.22, -h * 1.68, w * 0.22, Math.max(3, h * 0.22));
    ctx.fillStyle = sirenRed ? '#3b82f6' : '#ef4444';
    ctx.fillRect(0, -h * 1.68, w * 0.22, Math.max(3, h * 0.22));
  }

  ctx.restore();
}
