import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, RotateCcw, Play, Zap, ChevronLeft, ChevronRight } from 'lucide-react';
import { LandscapeGameStage } from './LandscapeGameStage';

interface NitroDrift3DGameProps {
  onFinish: (result: { won: boolean; score: number }) => void;
}

interface RivalCar {
  z: number; // 0..TRACK_LEN
  lane: number; // -0.75..0.75
  speed: number;
  color: string;
}

const TRACK_LEN = 12000;
const TOTAL_LAPS = 3;
const MAX_SPEED = 310;

function playBeep(ctx: AudioContext | null, freq: number, dur = 0.08, type: OscillatorType = 'triangle', vol = 0.06) {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {}
}

export const NitroDrift3DGame: React.FC<NitroDrift3DGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'finished'>('title');
  const [muted, setMuted] = useState(false);
  const [isLandscapeFullscreen, setIsLandscapeFullscreen] = useState(false);
  const [hud, setHud] = useState({ speed: 0, lap: 1, pos: 4, nitro: 100, timeSec: 0, score: 0, won: false });

  const stateRef = useRef({
    running: false,
    posZ: 0,
    totalZ: 0,
    playerX: 0,
    speed: 0,
    lap: 1,
    nitro: 100,
    elapsed: 0,
    curve: 0,
    score: 0,
    hitShake: 0,
    keys: { left: false, right: false, nitro: false },
    rivals: [] as RivalCar[],
  });

  const getAudio = useCallback(() => {
    if (muted) return null;
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) audioRef.current = new AC();
    }
    if (audioRef.current?.state === 'suspended') void audioRef.current.resume().catch(() => {});
    return audioRef.current;
  }, [muted]);

  const startRace = useCallback(() => {
    const s = stateRef.current;
    s.running = true;
    s.posZ = 0;
    s.totalZ = 0;
    s.playerX = 0;
    s.speed = 90;
    s.lap = 1;
    s.nitro = 100;
    s.elapsed = 0;
    s.score = 0;
    s.hitShake = 0;
    s.keys = { left: false, right: false, nitro: false };
    s.rivals = [
      { z: 950, lane: -0.45, speed: 168, color: '#38bdf8' },
      { z: 1850, lane: 0.45, speed: 182, color: '#fbbf24' },
      { z: 2900, lane: 0.05, speed: 196, color: '#a855f7' },
      { z: 4200, lane: -0.5, speed: 174, color: '#10b981' },
      { z: 5400, lane: 0.55, speed: 190, color: '#f97316' },
    ];
    setHud({ speed: 90, lap: 1, pos: 4, nitro: 100, timeSec: 0, score: 0, won: false });
    setPhase('playing');
    if (typeof window !== 'undefined') {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      if (window.innerWidth < 1024 || coarse) {
        setIsLandscapeFullscreen(true);
      }
    }
    playBeep(getAudio(), 520, 0.14, 'sawtooth', 0.07);
  }, [getAudio]);

  const handleExitLandscape = useCallback(() => {
    stateRef.current.running = false;
    stateRef.current.keys = { left: false, right: false, nitro: false };
    setIsLandscapeFullscreen(false);
    setPhase('title');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startRace();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = true;
      if (e.key === ' ' || e.key === 'Shift' || e.key === 'ArrowUp' || e.key === 'w') stateRef.current.keys.nitro = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = false;
      if (e.key === ' ' || e.key === 'Shift' || e.key === 'ArrowUp' || e.key === 'w') stateRef.current.keys.nitro = false;
    };
    const onBlur = () => {
      stateRef.current.keys = { left: false, right: false, nitro: false };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [phase, startRace]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const isMobilePerf =
      typeof window !== 'undefined' &&
      (window.innerWidth < 900 || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));
    const minFrameMs = isMobilePerf ? 30 : 0;

    const syncCanvasSize = () => {
      const host = containerRef.current || canvas.parentElement;
      const cw = host?.clientWidth || 960;
      const ch = host?.clientHeight || 540;
      const dpr = isMobilePerf ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.max(480, Math.min(isMobilePerf ? 960 : 1440, Math.round(cw * dpr)));
      const targetH = Math.max(270, Math.min(isMobilePerf ? 540 : 860, Math.round(ch * dpr)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('orientationchange', syncCanvasSize);
    const ro = typeof ResizeObserver !== 'undefined' && containerRef.current
      ? new ResizeObserver(() => syncCanvasSize())
      : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);

    const getCurve = (z: number) => Math.sin(z * 0.00075) * 0.85 + Math.cos(z * 0.00032) * 0.55;

    const loop = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTime = now;
        raf = requestAnimationFrame(loop);
        return;
      }
      if (minFrameMs > 0 && now - lastTime < minFrameMs) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      const w = canvas.width;
      const h = canvas.height;
      const horizonY = h * 0.44;

      if (s.running) {
        s.elapsed += dt;
        const boosting = s.keys.nitro && s.nitro > 1;
        const targetMax = boosting ? MAX_SPEED : 235;
        const accel = boosting ? 145 : 72;
        s.speed = Math.min(targetMax, s.speed + accel * dt);
        if (boosting) {
          s.nitro = Math.max(0, s.nitro - 28 * dt);
          if (Math.random() < 0.08) playBeep(getAudio(), 260 + s.speed * 1.2, 0.04, 'sawtooth', 0.025);
        } else {
          s.nitro = Math.min(100, s.nitro + 12 * dt);
        }

        const curveNow = getCurve(s.posZ);
        s.curve = curveNow;
        const steer = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
        s.playerX += steer * 1.65 * dt * (s.speed / 190);
        s.playerX -= curveNow * 0.28 * dt * (s.speed / 210);

        // Off-road drag
        if (Math.abs(s.playerX) > 1.05) {
          s.speed = Math.max(85, s.speed - 95 * dt);
        }
        s.playerX = Math.max(-1.45, Math.min(1.45, s.playerX));

        const dz = s.speed * 5.2 * dt;
        s.posZ = (s.posZ + dz) % TRACK_LEN;
        s.totalZ += dz;
        s.score += Math.round(dz * (boosting ? 0.06 : 0.03));

        const newLap = Math.min(TOTAL_LAPS + 1, Math.floor(s.totalZ / TRACK_LEN) + 1);
        if (newLap > s.lap) {
          s.lap = newLap;
          playBeep(getAudio(), 740, 0.16, 'triangle', 0.08);
        }

        // Update rivals & check collisions
        let ahead = 0;
        for (const r of s.rivals) {
          r.z += r.speed * 4.4 * dt;
          if (r.z - s.totalZ < -400) {
            r.z = s.totalZ + 3200 + Math.random() * 1400;
            r.lane = (Math.random() - 0.5) * 1.3;
          }
          if (r.z > s.totalZ) ahead++;
          const relZ = r.z - s.totalZ;
          if (relZ > 10 && relZ < 145 && Math.abs(r.lane - s.playerX) < 0.34) {
            s.speed = Math.max(70, s.speed * 0.62);
            s.hitShake = 0.28;
            s.playerX += s.playerX > r.lane ? 0.28 : -0.28;
            r.z += 220;
            playBeep(getAudio(), 110, 0.18, 'square', 0.09);
          }
        }
        s.hitShake = Math.max(0, s.hitShake - dt);

        if (s.totalZ >= TRACK_LEN * TOTAL_LAPS) {
          s.running = false;
          const finishPos = Math.max(1, Math.min(4, ahead + 1));
          const won = finishPos <= 2;
          const finalScore = Math.max(200, s.score + (won ? 800 : 250) - Math.round(s.elapsed * 3));
          setHud({ speed: Math.round(s.speed), lap: TOTAL_LAPS, pos: finishPos, nitro: Math.round(s.nitro), timeSec: s.elapsed, score: finalScore, won });
          setPhase('finished');
          onFinish({ won, score: finalScore });
          playBeep(getAudio(), won ? 880 : 320, 0.3, 'triangle', 0.1);
        }

        hudTimer += dt;
        if (hudTimer >= 0.08) {
          hudTimer = 0;
          setHud({
            speed: Math.round(s.speed),
            lap: Math.min(TOTAL_LAPS, s.lap),
            pos: Math.max(1, Math.min(6, ahead + 1)),
            nitro: Math.round(s.nitro),
            timeSec: s.elapsed,
            score: s.score,
            won: false,
          });
        }
      } else {
        // Gentle idle camera pan on title
        s.posZ = (s.posZ + 220 * dt) % TRACK_LEN;
        s.curve = getCurve(s.posZ);
      }

      // Render Sunset Stadium Sky
      ctx.save();
      if (s.hitShake > 0) {
        ctx.translate((Math.random() - 0.5) * 14 * s.hitShake * 3, (Math.random() - 0.5) * 10 * s.hitShake * 3);
      }

      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, '#09061f');
      skyGrad.addColorStop(0.5, '#3b1558');
      skyGrad.addColorStop(0.82, '#be185d');
      skyGrad.addColorStop(1, '#fb923c');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY + 2);

      // Sun
      const sunX = w * 0.5 - s.curve * 48;
      const sunY = horizonY - 26;
      const sunGrad = ctx.createLinearGradient(sunX, sunY - 55, sunX, sunY + 45);
      sunGrad.addColorStop(0, '#fef08a');
      sunGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
      ctx.fill();

      // Stadium silhouette hills
      ctx.fillStyle = '#140b2d';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= w; x += 60) {
        const peak = Math.sin(x * 0.015 + s.curve * 2) * 18 + Math.cos(x * 0.04) * 9;
        ctx.lineTo(x, horizonY - 12 - Math.abs(peak));
      }
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // Ground
      const groundH = h - horizonY;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, horizonY, w, groundH);

      // Pseudo-3D road scanline segments
      const strips = 90;
      const zOffset = s.posZ % 160;
      for (let i = strips; i >= 1; i--) {
        const p0 = i / strips;
        const p1 = (i - 1) / strips;
        const y0 = horizonY + p0 * p0 * groundH;
        const y1 = horizonY + p1 * p1 * groundH;
        const zWorld = s.posZ + (1 - p0) * 1600;
        const segIdx = Math.floor((zWorld + zOffset) / 110);
        const alt = segIdx % 2 === 0;

        const center0 = w * 0.5 - s.playerX * p0 * w * 0.36 + s.curve * (1 - p0) * (1 - p0) * 140;
        const center1 = w * 0.5 - s.playerX * p1 * w * 0.36 + s.curve * (1 - p1) * (1 - p1) * 140;
        const rw0 = p0 * w * 0.58 + 26;
        const rw1 = p1 * w * 0.58 + 26;

        // Grass/runoff
        ctx.fillStyle = alt ? '#0d1b2a' : '#112236';
        ctx.fillRect(0, y1, w, y0 - y1 + 1);

        // Curbs (Red/White racing rumble strips)
        const cw0 = rw0 * 1.13;
        const cw1 = rw1 * 1.13;
        ctx.fillStyle = alt ? '#ef4444' : '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(center1 - cw1, y1);
        ctx.lineTo(center1 + cw1, y1);
        ctx.lineTo(center0 + cw0, y0 + 1);
        ctx.lineTo(center0 - cw0, y0 + 1);
        ctx.closePath();
        ctx.fill();

        // Asphalt
        ctx.fillStyle = alt ? '#1f2937' : '#263244';
        ctx.beginPath();
        ctx.moveTo(center1 - rw1, y1);
        ctx.lineTo(center1 + rw1, y1);
        ctx.lineTo(center0 + rw0, y0 + 1);
        ctx.lineTo(center0 - rw0, y0 + 1);
        ctx.closePath();
        ctx.fill();

        // Center dashed line
        if (alt) {
          const lw0 = Math.max(2, p0 * 8);
          const lw1 = Math.max(1, p1 * 8);
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(center1 - lw1, y1);
          ctx.lineTo(center1 + lw1, y1);
          ctx.lineTo(center0 + lw0, y0 + 1);
          ctx.lineTo(center0 - lw0, y0 + 1);
          ctx.closePath();
          ctx.fill();
        }

        // Neon roadside chevron posts
        if (segIdx % 6 === 0 && p0 > 0.12) {
          const postH = p0 * 44;
          const postW = Math.max(3, p0 * 10);
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(center0 - cw0 - postW * 1.8, y0 - postH, postW, postH);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(center0 + cw0 + postW * 0.8, y0 - postH, postW, postH);
        }
      }

      // Draw Rival Cars sorted far->near
      const visibleRivals = s.rivals
        .map((r) => ({ r, relZ: r.z - s.totalZ }))
        .filter((x) => x.relZ > 30 && x.relZ < 2400)
        .sort((a, b) => b.relZ - a.relZ);

      for (const { r, relZ } of visibleRivals) {
        const t = 1 - relZ / 2400;
        const p = Math.pow(t, 1.55);
        const cy = horizonY + p * groundH * 0.92;
        const center = w * 0.5 + (r.lane - s.playerX) * p * w * 0.36 + s.curve * (1 - p) * (1 - p) * 140;
        const carW = Math.max(14, p * 92);
        const carH = carW * 0.54;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(center - carW * 0.55, cy - 3, carW * 1.1, carH * 0.22);
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.roundRect(center - carW * 0.5, cy - carH, carW, carH * 0.72, 6);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(center - carW * 0.34, cy - carH * 0.92, carW * 0.68, carH * 0.28);
        ctx.fillStyle = '#ff1e56';
        ctx.fillRect(center - carW * 0.42, cy - carH * 0.45, carW * 0.2, carH * 0.14);
        ctx.fillRect(center + carW * 0.22, cy - carH * 0.45, carW * 0.2, carH * 0.14);
      }

      // Draw Player Car
      const steerTilt = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
      const px = w * 0.5;
      const py = h - 46;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(steerTilt * 0.08);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 62, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      // Nitro flames
      if (s.running && s.keys.nitro && s.nitro > 1) {
        const fl = 20 + Math.random() * 24;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-26, 12);
        ctx.lineTo(-18, 12 + fl);
        ctx.lineTo(-10, 12);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(10, 12);
        ctx.lineTo(18, 12 + fl);
        ctx.lineTo(26, 12);
        ctx.fill();
      }
      // Body
      ctx.fillStyle = '#ff1e56';
      ctx.beginPath();
      ctx.moveTo(-54, 10);
      ctx.lineTo(-46, -24);
      ctx.lineTo(-24, -44);
      ctx.lineTo(24, -44);
      ctx.lineTo(46, -24);
      ctx.lineTo(54, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Glass
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-30, -24);
      ctx.lineTo(-18, -38);
      ctx.lineTo(18, -38);
      ctx.lineTo(30, -24);
      ctx.closePath();
      ctx.fill();
      // Rear spoiler
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-52, -26, 104, 7);
      // Taillights
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-44, -8, 18, 7);
      ctx.fillRect(26, -8, 18, 7);
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('orientationchange', syncCanvasSize);
      ro?.disconnect();
    };
  }, [getAudio, onFinish]);

  return (
    <LandscapeGameStage title="Nitro Drift 3D" active={isLandscapeFullscreen} onExit={handleExitLandscape}>
      <div
        ref={containerRef}
        className={
          isLandscapeFullscreen
            ? 'relative w-full h-full bg-[#060913] overflow-hidden select-none'
            : 'relative w-full aspect-video rounded-2xl overflow-hidden bg-[#060913] border border-white/15 select-none'
        }
      >
        <canvas ref={canvasRef} width={960} height={540} className="w-full h-full block" />

      {/* Top HUD */}
      {phase === 'playing' && (
        <div
          className={`pointer-events-none absolute top-3 right-3 flex items-start justify-between gap-2 ${
            isLandscapeFullscreen ? 'left-36 sm:left-40' : 'left-3'
          }`}
        >
          <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 flex items-center gap-4 text-xs font-bold tabular-nums">
            <div>
              <div className="text-[9px] text-zinc-400">LAP</div>
              <div className="text-lg font-black text-white leading-none">{hud.lap}/{TOTAL_LAPS}</div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-400">POS</div>
              <div className="text-lg font-black text-amber-300 leading-none">#{hud.pos}</div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-400">TIME</div>
              <div className="text-sm font-black text-cyan-300 leading-none">{hud.timeSec.toFixed(1)}s</div>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 text-right tabular-nums">
              <div className="text-[9px] text-zinc-400">SPEED</div>
              <div className="text-xl font-black text-cyan-300 leading-none">
                {hud.speed} <span className="text-[10px] text-zinc-400">km/h</span>
              </div>
              <div className="mt-1 w-24 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-cyan-400" style={{ width: `${hud.nitro}%` }} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="p-2 rounded-xl bg-black/70 border border-white/15 text-white cursor-pointer"
              aria-label="Toggle Sound"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Touch Controls */}
      {phase === 'playing' && (
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => (stateRef.current.keys.left = true)}
              onPointerUp={() => (stateRef.current.keys.left = false)}
              onPointerLeave={() => (stateRef.current.keys.left = false)}
              className="w-14 h-14 rounded-2xl bg-black/65 border border-white/25 text-white flex items-center justify-center active:bg-white/25 touch-none cursor-pointer"
              aria-label="Steer Left"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>
            <button
              type="button"
              onPointerDown={() => (stateRef.current.keys.right = true)}
              onPointerUp={() => (stateRef.current.keys.right = false)}
              onPointerLeave={() => (stateRef.current.keys.right = false)}
              className="w-14 h-14 rounded-2xl bg-black/65 border border-white/25 text-white flex items-center justify-center active:bg-white/25 touch-none cursor-pointer"
              aria-label="Steer Right"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.nitro = true)}
            onPointerUp={() => (stateRef.current.keys.nitro = false)}
            onPointerLeave={() => (stateRef.current.keys.nitro = false)}
            className="px-5 h-14 rounded-2xl bg-cyan-500 active:bg-cyan-400 text-black font-black text-sm inline-flex items-center gap-1.5 shadow-lg touch-none cursor-pointer"
          >
            <Zap className="w-5 h-5 fill-black" />
            NITRO
          </button>
        </div>
      )}

      {/* Title Overlay */}
      {phase === 'title' && (
        <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center p-6 text-center gap-4">
          <h3 className="text-3xl sm:text-4xl font-black text-white tracking-wide">NITRO DRIFT 3D</h3>
          <p className="text-xs sm:text-sm text-zinc-200 max-w-md">
            3-Lap sunset highway circuit. Dodge rivals, hold Nitro to hit 310 km/h, and finish Top 2 to win!
          </p>
          <button
            type="button"
            data-start="true"
            onClick={startRace}
            className="px-8 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-xl"
          >
            <Play className="w-4 h-4 fill-black" /> Start Race
          </button>
          <div className="text-[11px] text-zinc-300">A/D or Arrows Steer · Space / Shift Nitro</div>
        </div>
      )}

      {/* Finish Overlay */}
      {phase === 'finished' && (
        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-2xl sm:text-3xl font-black text-amber-300">
            {hud.won ? `Finished #${hud.pos} — Victory!` : `Finished #${hud.pos}`}
          </div>
          <div className="flex gap-6 text-sm font-bold tabular-nums text-white">
            <div>Time: <span className="text-cyan-300">{hud.timeSec.toFixed(1)}s</span></div>
            <div>Score: <span className="text-amber-300">{hud.score}</span></div>
          </div>
          <button
            type="button"
            data-start="true"
            onClick={startRace}
            className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Race Again
          </button>
        </div>
      )}
      </div>
    </LandscapeGameStage>
  );
};

export default NitroDrift3DGame;
