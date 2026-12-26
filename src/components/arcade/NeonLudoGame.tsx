import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { RotateCcw, Dices, Volume2, VolumeX, Crown, Zap, Users, Bot, Maximize2, Minimize2 } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

export type LudoMode = 'solo' | 'duo' | 'squad';
export type LudoVariant = 'classic' | 'rush';

interface LudoPiece {
  id: number;
  steps: number; // -1 = home base, 0..50 = main track, 51..55 = home stretch, 56 = finished
}

interface LudoPlayer {
  id: number;
  name: string;
  color: string;
  darkColor: string;
  lightColor: string;
  bgClass: string;
  isAI: boolean;
  startIndex: number; // offset on 52-cell ring
  pieces: LudoPiece[];
}

interface LudoSyncState {
  [key: string]: unknown;
  players: LudoPlayer[];
  turn: number;
  dice: number | null;
  winner: number | null;
  msg: string;
}

interface NeonLudoGameProps {
  mode: LudoMode;
  playerName?: string;
  onFinish: (result: { won: boolean; score: number }) => void;
  onlineSync?: {
    isHost: boolean;
    localSlot: number;
    sendState: (state: LudoSyncState) => void;
    incomingState: LudoSyncState | null;
  };
}

interface FxBurst {
  id: number;
  x: number;
  y: number;
  color: string;
  type: 'capture' | 'home' | 'win';
  createdAt: number;
}

interface HopAnim {
  pIdx: number;
  pieceId: number;
  x: number;
  y: number;
  lift: number;
}

const SAFE_TILES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const START_TILES = new Set([0, 13, 26, 39]);

// 52-tile classic Ludo perimeter mapped onto a 15x15 grid (r, c)
const MAIN_PATH: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const HOME_PATHS: Record<number, Array<[number, number]>> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Ruby Red (left)
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Sapphire Blue (top)
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Royal Gold (right)
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Emerald Green (bottom)
};

// Pedestal center coords in 150x150 SVG space (each quadrant is 60x60)
const BASE_CENTERS: Record<number, Array<[number, number]>> = {
  0: [[19, 19], [41, 19], [19, 41], [41, 41]],
  1: [[109, 19], [131, 19], [109, 41], [131, 41]],
  2: [[109, 109], [131, 109], [109, 131], [131, 131]],
  3: [[19, 109], [41, 109], [19, 131], [41, 131]],
};

const HOME_FINISH_CENTERS: Record<number, [number, number]> = {
  0: [67, 75],
  1: [75, 67],
  2: [83, 75],
  3: [75, 83],
};

const ROYAL_PALETTES = [
  { name: 'Ruby', color: '#e11d48', darkColor: '#881337', lightColor: '#fda4af', bgClass: 'bg-rose-600' },
  { name: 'Sapphire', color: '#2563eb', darkColor: '#1e3a8a', lightColor: '#93c5fd', bgClass: 'bg-blue-600' },
  { name: 'Gold', color: '#d97706', darkColor: '#78350f', lightColor: '#fde68a', bgClass: 'bg-amber-500' },
  { name: 'Emerald', color: '#059669', darkColor: '#064e3b', lightColor: '#6ee7b7', bgClass: 'bg-emerald-600' },
];

function seatStyle(idx: number) {
  const p = ROYAL_PALETTES[idx];
  return { color: p.color, darkColor: p.darkColor, lightColor: p.lightColor, bgClass: p.bgClass };
}

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const CONFETTI_COLORS = ['#fde047', '#fb7185', '#38bdf8', '#34d399', '#c084fc', '#fb923c', '#ffffff'];

function cellCenter(r: number, c: number): [number, number] {
  return [c * 10 + 5, r * 10 + 5];
}

function getPieceSvgPos(pl: LudoPlayer, pIdx: number, pc: LudoPiece): [number, number] {
  if (pc.steps === -1) {
    return BASE_CENTERS[pIdx]?.[pc.id] || [20, 20];
  }
  if (pc.steps <= 50) {
    const [r, c] = MAIN_PATH[(pl.startIndex + pc.steps) % 52];
    return cellCenter(r, c);
  }
  if (pc.steps <= 55) {
    const [r, c] = HOME_PATHS[pIdx]?.[pc.steps - 51] || [7, 7];
    return cellCenter(r, c);
  }
  return HOME_FINISH_CENTERS[pIdx] || [75, 75];
}

function createPlayers(
  mode: LudoMode,
  variant: LudoVariant,
  playerName?: string,
  isOnline = false
): LudoPlayer[] {
  const initialSteps = (id: number) => (variant === 'rush' && id === 0 ? 0 : -1);
  const makePieces = () => [0, 1, 2, 3].map((id) => ({ id, steps: initialSteps(id) }));

  const base: LudoPlayer[] = [
    {
      id: 0,
      name: playerName || 'You',
      ...seatStyle(0),
      isAI: false,
      startIndex: 0,
      pieces: makePieces(),
    },
    {
      id: 1,
      name: mode === 'solo' && !isOnline ? 'Nova AI' : 'Player 2',
      ...seatStyle(1),
      isAI: mode === 'solo' && !isOnline,
      startIndex: 13,
      pieces: makePieces(),
    },
  ];
  if (mode === 'squad') {
    base.push(
      {
        id: 2,
        name: 'Player 3',
        ...seatStyle(2),
        isAI: false,
        startIndex: 26,
        pieces: makePieces(),
      },
      {
        id: 3,
        name: 'Player 4',
        ...seatStyle(3),
        isAI: false,
        startIndex: 39,
        pieces: makePieces(),
      }
    );
  }
  return base;
}

function createAudioEngine() {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    if (typeof window === 'undefined') return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  };
  const tone = (freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, delay = 0, slideTo?: number) => {
    const c = ensure();
    if (!c) return;
    try {
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  };
  return {
    diceRattle: () => {
      for (let i = 0; i < 6; i++) {
        tone(280 + Math.random() * 240, 0.045, 'triangle', 0.06, i * 0.055, 180 + Math.random() * 90);
      }
    },
    hop: (stepIdx = 0) => tone(420 + stepIdx * 35, 0.08, 'sine', 0.07, 0, 560 + stepIdx * 40),
    rollSix: () => {
      tone(523, 0.14, 'triangle', 0.09, 0);
      tone(659, 0.14, 'triangle', 0.09, 0.09);
      tone(784, 0.24, 'triangle', 0.1, 0.18);
    },
    capture: () => {
      tone(240, 0.18, 'sawtooth', 0.09, 0, 95);
      tone(620, 0.16, 'triangle', 0.08, 0.05, 980);
    },
    home: () => {
      [523, 659, 784, 1046].forEach((f, idx) => tone(f, 0.2, 'triangle', 0.09, idx * 0.075));
    },
    win: () => {
      [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, idx) =>
        tone(f, idx === 6 ? 0.5 : 0.16, 'triangle', 0.1, idx * 0.1)
      );
    },
  };
}

function starPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

function arrowGlyph(r: number, c: number): { x: number; y: number; rot: number } | null {
  if (r === 6 && c === 1) return { x: 15, y: 65, rot: 0 };
  if (r === 1 && c === 8) return { x: 85, y: 15, rot: 90 };
  if (r === 8 && c === 13) return { x: 135, y: 85, rot: 180 };
  if (r === 13 && c === 6) return { x: 65, y: 135, rot: 270 };
  return null;
}

const TURN_LIMIT_SEC = 18;

export const NeonLudoGame: React.FC<NeonLudoGameProps> = ({
  mode,
  playerName,
  onFinish,
  onlineSync,
}) => {
  const [variant, setVariant] = useState<LudoVariant>('classic');
  const [matchFormat, setMatchFormat] = useState<'single' | 'bo3'>('single');
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [roundWins, setRoundWins] = useState<number[]>([0, 0, 0, 0]);
  const [roundOverWinner, setRoundOverWinner] = useState<number | null>(null);
  const [players, setPlayers] = useState<LudoPlayer[]>(() =>
    createPlayers(mode, 'classic', playerName, Boolean(onlineSync))
  );
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [displayFace, setDisplayFace] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [hopAnim, setHopAnim] = useState<HopAnim | null>(null);
  const [winner, setWinner] = useState<number | null>(null);
  const [msg, setMsg] = useState('Tap the glowing die to roll!');
  const [turnTimeLeft, setTurnTimeLeft] = useState(TURN_LIMIT_SEC);
  const [muted, setMuted] = useState(false);
  const [fxBursts, setFxBursts] = useState<FxBurst[]>([]);
  const [lastSixGlow, setLastSixGlow] = useState(false);
  const [captureFlash, setCaptureFlash] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const finishedReportedRef = useRef(false);
  const audioRef = useRef<ReturnType<typeof createAudioEngine> | null>(null);
  const hopTimersRef = useRef<number[]>([]);
  const fxIdRef = useRef(1);
  const diceRef = useRef<number | null>(null);
  diceRef.current = dice;

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
        setIsFullscreen(false);
      } else {
        setIsFullscreen(true);
        const el = stageRef.current;
        if (el?.requestFullscreen) {
          el.requestFullscreen().catch(() => {});
        }
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      try {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      } catch {}
    };
  }, []);

  const getAudio = useCallback(() => {
    if (!audioRef.current) audioRef.current = createAudioEngine();
    return muted ? null : audioRef.current;
  }, [muted]);

  const clearHopTimers = useCallback(() => {
    hopTimersRef.current.forEach((id) => window.clearTimeout(id));
    hopTimersRef.current = [];
  }, []);

  useEffect(() => () => clearHopTimers(), [clearHopTimers]);

  const spawnFx = useCallback((x: number, y: number, color: string, type: FxBurst['type']) => {
    const id = fxIdRef.current++;
    setFxBursts((prev) => [...prev.slice(-4), { id, x, y, color, type, createdAt: Date.now() }]);
    const t = window.setTimeout(() => {
      setFxBursts((prev) => prev.filter((f) => f.id !== id));
    }, type === 'win' ? 1800 : 1100);
    hopTimersRef.current.push(t);
  }, []);

  const resetGame = useCallback(
    (
      nextVariant: LudoVariant = variant,
      opts?: { keepTournament?: boolean; nextRound?: number }
    ) => {
      clearHopTimers();
      const fresh = createPlayers(mode, nextVariant, playerName, Boolean(onlineSync));
      setPlayers(fresh);
      setTurn(0);
      setDice(null);
      setDisplayFace(6);
      setRolling(false);
      setAnimating(false);
      setHopAnim(null);
      setWinner(null);
      setRoundOverWinner(null);
      if (!opts?.keepTournament) {
        setRoundNumber(1);
        setRoundWins([0, 0, 0, 0]);
        finishedReportedRef.current = false;
      } else if (opts.nextRound) {
        setRoundNumber(opts.nextRound);
      }
      setLastSixGlow(false);
      setTurnTimeLeft(TURN_LIMIT_SEC);
      setMsg(
        nextVariant === 'rush'
          ? 'Quick Rush! 1 goti deployed — Roll!'
          : opts?.keepTournament
          ? `Round ${opts.nextRound || roundNumber} — Tap the die to roll!`
          : 'Tap the glowing die to begin!'
      );
      onlineSync?.sendState({ players: fresh, turn: 0, dice: null, winner: null, msg: 'New royal match started!' });
    },
    [mode, variant, playerName, onlineSync, clearHopTimers, roundNumber]
  );

  useEffect(() => {
    resetGame(variant);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (!onlineSync?.incomingState) return;
    const s = onlineSync.incomingState;
    if (s.players) setPlayers(s.players);
    if (typeof s.turn === 'number') setTurn(s.turn);
    setDice(s.dice ?? null);
    if (typeof s.dice === 'number') setDisplayFace(s.dice);
    setWinner(s.winner ?? null);
    if (s.msg) setMsg(s.msg);
    setTurnTimeLeft(TURN_LIMIT_SEC);
    if (s.winner !== null && s.winner !== undefined && !finishedReportedRef.current) {
      finishedReportedRef.current = true;
      const won = s.winner === onlineSync.localSlot;
      onFinish({ won, score: won ? 480 : 140 });
    }
  }, [onlineSync?.incomingState, onFinish, onlineSync]);

  const currentPlayer = players[turn] || players[0];
  const canLocalAct = !onlineSync || turn === onlineSync.localSlot;

  const canMovePiece = (p: LudoPiece, roll: number): boolean => {
    if (p.steps === 56) return false;
    if (p.steps === -1) return roll === 6;
    return p.steps + roll <= 56;
  };

  const getMovableIds = (pl: LudoPlayer, roll: number): number[] =>
    pl.pieces.filter((p) => canMovePiece(p, roll)).map((p) => p.id);

  const pushUpdate = useCallback(
    (
      nextPlayers: LudoPlayer[],
      nextTurn: number,
      nextDice: number | null,
      nextWinner: number | null,
      nextMsg: string
    ) => {
      setPlayers(nextPlayers);
      setTurn(nextTurn);
      setDice(nextDice);
      setWinner(nextWinner);
      setMsg(nextMsg);
      if (nextTurn !== turn || nextDice === null) {
        setTurnTimeLeft(TURN_LIMIT_SEC);
      }
      onlineSync?.sendState({
        players: nextPlayers,
        turn: nextTurn,
        dice: nextDice,
        winner: nextWinner,
        msg: nextMsg,
      });
    },
    [onlineSync, turn]
  );

  const applyMove = useCallback(
    (playerIdx: number, pieceId: number, roll: number, sourcePlayers: LudoPlayer[] = players) => {
      const moverOrig = sourcePlayers[playerIdx];
      const pieceOrig = moverOrig?.pieces.find((pc) => pc.id === pieceId);
      if (!moverOrig || !pieceOrig || !canMovePiece(pieceOrig, roll)) return;

      const startSteps = pieceOrig.steps;
      const endSteps = startSteps === -1 && roll === 6 ? 0 : startSteps + roll;
      const hopSteps: number[] = [];
      if (startSteps === -1) {
        hopSteps.push(0);
      } else {
        for (let st = startSteps + 1; st <= endSteps; st++) {
          hopSteps.push(st);
        }
      }

      setAnimating(true);
      setDice(null);

      const finalizeMove = () => {
        const nextPlayers = sourcePlayers.map((pl) => ({
          ...pl,
          pieces: pl.pieces.map((pc) => ({ ...pc })),
        }));
        const mover = nextPlayers[playerIdx];
        const piece = mover.pieces.find((pc) => pc.id === pieceId)!;
        piece.steps = endSteps;

        let captured = false;
        let capturedPos: [number, number] | null = null;
        let capturedColor = '#fde047';

        if (piece.steps >= 0 && piece.steps <= 50) {
          const globalTile = (mover.startIndex + piece.steps) % 52;
          if (!SAFE_TILES.has(globalTile)) {
            nextPlayers.forEach((other, oi) => {
              if (oi === playerIdx) return;
              other.pieces.forEach((op) => {
                if (op.steps >= 0 && op.steps <= 50) {
                  const otherTile = (other.startIndex + op.steps) % 52;
                  if (otherTile === globalTile) {
                    capturedPos = getPieceSvgPos(other, oi, op);
                    capturedColor = other.color;
                    op.steps = -1;
                    captured = true;
                  }
                }
              });
            });
          }
        }

        setHopAnim(null);
        setAnimating(false);

        if (captured && capturedPos) {
          getAudio()?.capture();
          spawnFx(capturedPos[0], capturedPos[1], capturedColor, 'capture');
          setCaptureFlash(mover.color);
          window.setTimeout(() => setCaptureFlash(null), 320);
          triggerArcadeHaptic(35);
        }

        const allHome = mover.pieces.every((pc) => pc.steps === 56);
        if (allHome) {
          getAudio()?.win();
          spawnFx(75, 75, mover.color, 'win');
          triggerArcadeHaptic(55);

          if (!onlineSync && matchFormat === 'bo3') {
            const nextWins = [...roundWins];
            nextWins[playerIdx] = (nextWins[playerIdx] || 0) + 1;
            setRoundWins(nextWins);

            if (nextWins[playerIdx] >= 2) {
              const winMsg = `${mover.name} wins the Best of 3 Tournament!`;
              pushUpdate(nextPlayers, playerIdx, null, playerIdx, winMsg);
              if (!finishedReportedRef.current) {
                finishedReportedRef.current = true;
                const won = playerIdx === 0;
                onFinish({ won, score: won ? (variant === 'rush' ? 760 : 940) : 240 });
              }
            } else {
              setRoundOverWinner(playerIdx);
              pushUpdate(
                nextPlayers,
                playerIdx,
                null,
                null,
                `${mover.name} takes Round ${roundNumber}!`
              );
            }
            return;
          }

          const winMsg = `${mover.name} wins Classic Round Ludo!`;
          pushUpdate(nextPlayers, playerIdx, null, playerIdx, winMsg);
          if (!finishedReportedRef.current) {
            finishedReportedRef.current = true;
            const won = onlineSync ? playerIdx === onlineSync.localSlot : playerIdx === 0;
            onFinish({ won, score: won ? (variant === 'rush' ? 420 : 520) : 160 });
          }
          return;
        }

        if (piece.steps === 56) {
          const [hx, hy] = HOME_FINISH_CENTERS[playerIdx] || [75, 75];
          getAudio()?.home();
          spawnFx(hx, hy, '#fde047', 'home');
          triggerArcadeHaptic(30);
        }

        const extraTurn = roll === 6 || captured || piece.steps === 56;
        const nextTurn = extraTurn ? playerIdx : (playerIdx + 1) % nextPlayers.length;
        const nextMsg = captured
          ? `💥 ${mover.name} captured! Roll again!`
          : piece.steps === 56
          ? `👑 ${mover.name} reached Home! Bonus roll!`
          : roll === 6
          ? `🎲 Six! ${mover.name} gets an extra turn!`
          : `${nextPlayers[nextTurn].name}'s turn`;
        pushUpdate(nextPlayers, nextTurn, null, null, nextMsg);
      };

      const msPerHop = hopSteps.length > 4 ? 95 : 118;
      hopSteps.forEach((stepVal, idx) => {
        const tId = window.setTimeout(() => {
          const [tx, ty] = getPieceSvgPos(moverOrig, playerIdx, { id: pieceId, steps: stepVal });
          setHopAnim({ pIdx: playerIdx, pieceId, x: tx, y: ty, lift: idx % 2 === 0 ? 5.2 : 4.2 });
          getAudio()?.hop(idx);
          if (idx === hopSteps.length - 1) {
            const finishId = window.setTimeout(finalizeMove, 110);
            hopTimersRef.current.push(finishId);
          }
        }, idx * msPerHop);
        hopTimersRef.current.push(tId);
      });
    },
    [players, getAudio, spawnFx, pushUpdate, onFinish, onlineSync, variant]
  );

  const pickBestAIMove = (pl: LudoPlayer, roll: number, allPlayers: LudoPlayer[]): number => {
    const movable = getMovableIds(pl, roll);
    let bestId = movable[0];
    let bestScore = -999;
    for (const id of movable) {
      const pc = pl.pieces.find((x) => x.id === id)!;
      const targetSteps = pc.steps === -1 ? 0 : pc.steps + roll;
      let sc = targetSteps * 1.4;
      if (targetSteps === 56) sc += 500;
      if (pc.steps === -1) sc += 65;
      if (targetSteps <= 50) {
        const destGlobal = (pl.startIndex + targetSteps) % 52;
        if (SAFE_TILES.has(destGlobal)) sc += 32;
        if (!SAFE_TILES.has(destGlobal)) {
          for (const other of allPlayers) {
            if (other.id === pl.id) continue;
            for (const op of other.pieces) {
              if (op.steps >= 0 && op.steps <= 50) {
                if ((other.startIndex + op.steps) % 52 === destGlobal) {
                  sc += 240 + op.steps * 2;
                }
              }
            }
          }
        }
      }
      if (pc.steps >= 51) sc += 40;
      if (sc > bestScore) {
        bestScore = sc;
        bestId = id;
      }
    }
    return bestId;
  };

  const rollDice = useCallback(() => {
    if (rolling || animating || dice !== null || winner !== null || !canLocalAct || currentPlayer.isAI) return;
    setRolling(true);
    setLastSixGlow(false);
    triggerArcadeHaptic(18);
    getAudio()?.diceRattle();

    let ticks = 0;
    const spinId = window.setInterval(() => {
      ticks += 1;
      setDisplayFace(Math.floor(Math.random() * 6) + 1);
      if (ticks >= 7) {
        window.clearInterval(spinId);
        const rolled = Math.floor(Math.random() * 6) + 1;
        setDisplayFace(rolled);
        setRolling(false);
        if (rolled === 6) {
          setLastSixGlow(true);
          getAudio()?.rollSix();
          triggerArcadeHaptic(28);
        }
        const movable = getMovableIds(players[turn], rolled);
        if (movable.length === 0) {
          const nextTurn = (turn + 1) % players.length;
          const m = `${players[turn].name} rolled ${rolled} — no move.`;
          pushUpdate(players, nextTurn, null, null, m);
        } else if (movable.length === 1 && !onlineSync) {
          setMsg(`${players[turn].name} rolled ${rolled}!`);
          const tAuto = window.setTimeout(() => applyMove(turn, movable[0], rolled, players), 320);
          hopTimersRef.current.push(tAuto);
        } else {
          const m = `${players[turn].name} rolled ${rolled}! Tap a pulsing pawn`;
          pushUpdate(players, turn, rolled, null, m);
        }
      }
    }, 58);
    hopTimersRef.current.push(spinId);
  }, [rolling, animating, dice, winner, canLocalAct, currentPlayer.isAI, getAudio, players, turn, onlineSync, pushUpdate, applyMove]);

  useEffect(() => {
    if (winner !== null || animating || rolling) return;
    const id = window.setInterval(() => {
      setTurnTimeLeft((prev) => {
        if (prev <= 1) {
          if (!onlineSync && !currentPlayer.isAI && !animating && !rolling) {
            if (diceRef.current === null) {
              rollDice();
            } else {
              const mv = getMovableIds(currentPlayer, diceRef.current);
              if (mv.length > 0) applyMove(turn, mv[0], diceRef.current, players);
            }
          }
          return TURN_LIMIT_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [winner, animating, rolling, onlineSync, currentPlayer, turn, players, rollDice, applyMove]);

  useEffect(() => {
    if (winner !== null || roundOverWinner !== null || onlineSync || animating || rolling) return;
    const pl = players[turn];
    if (!pl || !pl.isAI) return;
    const t = window.setTimeout(() => {
      if (dice === null) {
        setRolling(true);
        getAudio()?.diceRattle();
        let ticks = 0;
        const spinId = window.setInterval(() => {
          ticks += 1;
          setDisplayFace(Math.floor(Math.random() * 6) + 1);
          if (ticks >= 6) {
            window.clearInterval(spinId);
            const rolled = Math.floor(Math.random() * 6) + 1;
            setDisplayFace(rolled);
            setRolling(false);
            setLastSixGlow(rolled === 6);
            if (rolled === 6) getAudio()?.rollSix();
            const movable = getMovableIds(pl, rolled);
            if (movable.length === 0) {
              const nextTurn = (turn + 1) % players.length;
              pushUpdate(players, nextTurn, null, null, `${pl.name} rolled ${rolled} — no move`);
            } else {
              const bestId = pickBestAIMove(pl, rolled, players);
              const tMove = window.setTimeout(() => applyMove(turn, bestId, rolled, players), 260);
              hopTimersRef.current.push(tMove);
            }
          }
        }, 55);
        hopTimersRef.current.push(spinId);
      }
    }, 520);
    return () => window.clearTimeout(t);
  }, [turn, dice, rolling, animating, winner, players, onlineSync, applyMove, pushUpdate, getAudio]);

  const toggleSeatAI = (seatIdx: number) => {
    if (onlineSync || seatIdx === 0 || winner !== null) return;
    setPlayers((prev) =>
      prev.map((pl, idx) =>
        idx === seatIdx
          ? {
              ...pl,
              isAI: !pl.isAI,
              name: !pl.isAI ? `${ROYAL_PALETTES[idx].name} AI` : `Player ${idx + 1}`,
            }
          : pl
      )
    );
  };

  const mainPathMap = useMemo(() => {
    const m = new Map<string, number>();
    MAIN_PATH.forEach(([r, c], idx) => m.set(`${r},${c}`, idx));
    return m;
  }, []);

  const movableSet = useMemo(
    () => new Set(dice !== null && !animating && canLocalAct && !currentPlayer.isAI ? getMovableIds(currentPlayer, dice) : []),
    [dice, animating, canLocalAct, currentPlayer]
  );

  const groupedTokens = useMemo(() => {
    const map = new Map<
      string,
      Array<{ pIdx: number; pieceId: number; x: number; y: number; color: string; dark: string; light: string; movable: boolean }>
    >();
    players.forEach((pl, pIdx) => {
      pl.pieces.forEach((pc) => {
        if (hopAnim && hopAnim.pIdx === pIdx && hopAnim.pieceId === pc.id) return;
        const [x, y] = getPieceSvgPos(pl, pIdx, pc);
        const key = `${x.toFixed(1)},${y.toFixed(1)}`;
        const arr = map.get(key) || [];
        arr.push({
          pIdx,
          pieceId: pc.id,
          x,
          y,
          color: pl.color,
          dark: pl.darkColor,
          light: pl.lightColor,
          movable: pIdx === turn && movableSet.has(pc.id),
        });
        map.set(key, arr);
      });
    });
    return map;
  }, [players, hopAnim, turn, movableSet]);

  // Glossy circular metallic-rimmed round Goti (zero teardrop cartoon pawns)
  const drawTeardropPawn = (
    x: number,
    y: number,
    color: string,
    dark: string,
    light: string,
    scale: number,
    movable: boolean,
    key: string,
    onClick?: () => void
  ) => (
    <g
      key={key}
      transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale})`}
      onClick={onClick}
      className={movable ? 'cursor-pointer' : ''}
      style={{ transition: 'transform 120ms ease-out' }}
    >
      {movable && (
        <>
          <circle cx="0" cy="0" r="5.6" fill="none" stroke="#fde047" strokeWidth="1.15">
            <animate attributeName="r" values="4.4;7.2;4.4" dur="0.95s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.18;1" dur="0.95s" repeatCount="indefinite" />
          </circle>
          <circle cx="0" cy="0" r="4.5" fill="#fde047" opacity="0.22" />
        </>
      )}
      {/* Soft tabletop contact shadow */}
      <ellipse cx="0.35" cy="1.75" rx="3.7" ry="2.2" fill="rgba(10,8,6,0.52)" />
      {/* Brushed metallic gold outer rim */}
      <circle cx="0" cy="0" r="3.6" fill="#d4a442" stroke="#fef3c7" strokeWidth="0.45" />
      {/* Lower bevel shadow ring */}
      <circle cx="0" cy="0.18" r="3.1" fill={dark} />
      {/* Main glossy round goti enamel body */}
      <circle cx="0" cy="-0.15" r="2.95" fill={color} stroke="rgba(255,255,255,0.72)" strokeWidth="0.45" />
      {/* Concentric recessed lathe ring */}
      <circle cx="0" cy="-0.15" r="1.85" fill="none" stroke={light} strokeWidth="0.4" opacity="0.82" />
      {/* Center metallic stud */}
      <circle cx="0" cy="-0.15" r="0.8" fill={dark} stroke={light} strokeWidth="0.3" />
      {/* Crisp top specular bevel reflection */}
      <ellipse cx="-1.05" cy="-1.25" rx="1.1" ry="0.58" fill="#ffffff" opacity="0.72" transform="rotate(-28 -1.05 -1.25)" />
    </g>
  );

  const renderCornerPlayer = (seatIdx: number) => {
    const pl = players[seatIdx];
    const palette = ROYAL_PALETTES[seatIdx];
    if (!pl) {
      return (
        <div
          key={`empty-${seatIdx}`}
          className="hidden sm:flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[10px] font-bold text-zinc-500"
        >
          {palette.name} Seat
        </div>
      );
    }
    const homeCount = pl.pieces.filter((p) => p.steps === 56).length;
    const isActive = turn === seatIdx && winner === null;
    const timerPct = Math.max(0, Math.min(100, (turnTimeLeft / TURN_LIMIT_SEC) * 100));
    return (
      <div
        key={pl.id}
        className={`relative overflow-hidden rounded-xl border px-2.5 py-2 transition-all ${
          isActive
            ? 'bg-slate-900/95 border-amber-300 shadow-[0_0_20px_rgba(253,224,71,0.35)] scale-[1.02]'
            : 'bg-slate-950/70 border-white/10 opacity-85'
        }`}
      >
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-white font-black text-xs shrink-0 border-2 border-white/80 shadow-md"
            style={{ background: `radial-gradient(circle at 30% 25%, ${pl.lightColor}, ${pl.color} 55%, ${pl.darkColor})` }}
          >
            {pl.isAI ? <Bot className="w-4 h-4" /> : pl.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-white truncate">{pl.name}</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-300 shrink-0">
                <Crown className="w-3 h-3" /> {homeCount}/4
                {matchFormat === 'bo3' && !onlineSync && (
                  <span className="ml-0.5 px-1 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[8.5px]">
                    W:{roundWins[seatIdx] || 0}
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: pl.lightColor }}>
                {isActive ? 'ACTIVE TURN' : palette.name}
              </span>
              {!onlineSync && seatIdx > 0 && winner === null && (
                <button
                  type="button"
                  onClick={() => toggleSeatAI(seatIdx)}
                  className="px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[8.5px] font-black text-zinc-200 cursor-pointer"
                >
                  {pl.isAI ? 'AI' : 'P' + (seatIdx + 1)}
                </button>
              )}
            </div>
          </div>
        </div>
        {isActive && (
          <div className="mt-1.5 h-1 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${timerPct}%`,
                background: timerPct < 30 ? '#ef4444' : `linear-gradient(90deg, ${pl.lightColor}, #fde047)`,
              }}
            />
          </div>
        )}
      </div>
    );
  };

  const canRollNow =
    !rolling && !animating && dice === null && winner === null && roundOverWinner === null && canLocalAct && !currentPlayer.isAI;

  return (
    <div
      ref={stageRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100200] w-screen h-[100dvh] bg-[#0d0806] overflow-y-auto flex flex-col items-center justify-center gap-2.5 px-2'
          : 'flex flex-col items-center gap-3 w-full'
      }
      style={
        isFullscreen
          ? {
              paddingTop: 'max(0.6rem, env(safe-area-inset-top))',
              paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom))',
              paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
            }
          : undefined
      }
    >
      <div className="w-full max-w-[min(92vw,600px)] flex flex-wrap items-center justify-between gap-2 px-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-xl bg-black/45 border border-white/15 p-1">
            <button
              type="button"
              onClick={() => {
                setVariant('classic');
                resetGame('classic');
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                variant === 'classic' ? 'bg-amber-400 text-black' : 'text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Crown className="w-3 h-3" /> Classic
            </button>
            <button
              type="button"
              onClick={() => {
                setVariant('rush');
                resetGame('rush');
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                variant === 'rush' ? 'bg-rose-500 text-white' : 'text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Zap className="w-3 h-3" /> Quick Rush
            </button>
          </div>

          {!onlineSync && (
            <div className="inline-flex items-center gap-1 rounded-xl bg-black/45 border border-amber-400/25 p-1">
              <button
                type="button"
                onClick={() => {
                  setMatchFormat('single');
                  setRoundNumber(1);
                  setRoundWins([0, 0, 0, 0]);
                  resetGame(variant);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-colors ${
                  matchFormat === 'single' ? 'bg-white text-black' : 'text-zinc-300 hover:bg-white/10'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatchFormat('bo3');
                  setRoundNumber(1);
                  setRoundWins([0, 0, 0, 0]);
                  resetGame(variant);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-colors ${
                  matchFormat === 'bo3' ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-black' : 'text-zinc-300 hover:bg-white/10'
                }`}
              >
                Best of 3
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {matchFormat === 'bo3' && !onlineSync && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wide">
              Round {roundNumber} / 3
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-200 uppercase">
            <Users className="w-3 h-3" />
            {onlineSync ? 'Online Room' : mode === 'solo' ? 'Solo vs AI' : mode === 'duo' ? 'Duo 2P' : 'Squad 4P'}
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-100 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute Ludo audio' : 'Mute Ludo audio'}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="w-full max-w-[min(92vw,580px)] grid grid-cols-2 gap-2.5">
        {renderCornerPlayer(0)}
        {renderCornerPlayer(1)}
      </div>

      {/* Mahogany & Obsidian Outer Tabletop Frame with Brushed Gold Trim */}
      <div
        className={`relative w-full ${
          isFullscreen ? 'max-w-[min(92vw,68dvh)]' : 'max-w-[min(88vw,560px)]'
        } aspect-square rounded-[26px] p-2.5 sm:p-3 transition-transform ${
          captureFlash ? 'scale-[1.012]' : ''
        }`}
        style={{
          background: 'linear-gradient(145deg, #2a1810 0%, #160c07 48%, #341e12 100%)',
          border: '2.5px solid #c99a3c',
          boxShadow: captureFlash
            ? `0 0 42px ${captureFlash}, 0 24px 60px rgba(0,0,0,0.82)`
            : 'inset 0 1px 0 rgba(254,243,199,0.35), 0 0 28px rgba(217,164,66,0.2), 0 24px 60px rgba(0,0,0,0.82)',
        }}
      >
        <div className="w-full h-full rounded-[16px] overflow-hidden bg-[#1e120a] border border-amber-300/65 shadow-inner">
          <svg
            viewBox="0 0 150 150"
            className="w-full h-full block select-none"
            data-testid="royal-ludo-board"
          >
            <defs>
              <linearGradient id="rubyQuad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fb7185" />
                <stop offset="45%" stopColor="#e11d48" />
                <stop offset="100%" stopColor="#9f1239" />
              </linearGradient>
              <linearGradient id="sapphireQuad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#60a5fa" />
                <stop offset="45%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#1e3a8a" />
              </linearGradient>
              <linearGradient id="goldQuad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="45%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
              <linearGradient id="emeraldQuad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="45%" stopColor="#059669" />
                <stop offset="100%" stopColor="#065f46" />
              </linearGradient>
              <linearGradient id="ivoryCell" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fffdf7" />
                <stop offset="100%" stopColor="#ebe1cb" />
              </linearGradient>
              <radialGradient id="yardGlow" cx="50%" cy="40%" r="70%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#f5efe0" />
              </radialGradient>
              <radialGradient id="crownMedal" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#fef9c3" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#92400e" />
              </radialGradient>
            </defs>

            {Array.from({ length: 15 }).map((_, r) =>
              Array.from({ length: 15 }).map((__, c) => {
                if ((r <= 5 && c <= 5) || (r <= 5 && c >= 9) || (r >= 9 && c >= 9) || (r >= 9 && c <= 5)) {
                  return null;
                }
                if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return null;

                const pathIdx = mainPathMap.get(`${r},${c}`);
                const isSafe = pathIdx !== undefined && SAFE_TILES.has(pathIdx);
                const isStart = pathIdx !== undefined && START_TILES.has(pathIdx);

                let fill = 'url(#ivoryCell)';
                if ((r === 7 && c >= 1 && c <= 5) || pathIdx === 0) fill = '#e11d48';
                else if ((c === 7 && r >= 1 && r <= 5) || pathIdx === 13) fill = '#2563eb';
                else if ((r === 7 && c >= 9 && c <= 13) || pathIdx === 26) fill = '#f59e0b';
                else if ((c === 7 && r >= 9 && r <= 13) || pathIdx === 39) fill = '#059669';

                const isColored = fill !== 'url(#ivoryCell)';
                const arrow = arrowGlyph(r, c);

                return (
                  <g key={`${r}-${c}`}>
                    <rect
                      x={c * 10}
                      y={r * 10}
                      width={10}
                      height={10}
                      fill={fill}
                      stroke={isColored ? '#fef3c7' : '#c8b896'}
                      strokeWidth="0.45"
                    />
                    <rect
                      x={c * 10 + 0.5}
                      y={r * 10 + 0.5}
                      width={9}
                      height={1.4}
                      fill="rgba(255,255,255,0.42)"
                    />
                    {isSafe && !isStart && (
                      <polygon
                        points={starPoints(c * 10 + 5, r * 10 + 5, 3.6, 1.6)}
                        fill="#f59e0b"
                        stroke="#78350f"
                        strokeWidth="0.35"
                      />
                    )}
                    {isStart && arrow && (
                      <g transform={`translate(${arrow.x}, ${arrow.y}) rotate(${arrow.rot})`}>
                        <polygon points="-2.5,-2.5 3.1,0 -2.5,2.5 -1.1,0" fill="#ffffff" />
                      </g>
                    )}
                  </g>
                );
              })
            )}

            {([
              { x: 0, y: 0, grad: 'url(#rubyQuad)', accent: '#e11d48', idx: 0, label: 'RUBY' },
              { x: 90, y: 0, grad: 'url(#sapphireQuad)', accent: '#2563eb', idx: 1, label: 'SAPPHIRE' },
              { x: 90, y: 90, grad: 'url(#goldQuad)', accent: '#d97706', idx: 2, label: 'GOLD' },
              { x: 0, y: 90, grad: 'url(#emeraldQuad)', accent: '#059669', idx: 3, label: 'EMERALD' },
            ]).map((q) => {
              const active = Boolean(players[q.idx]);
              const isTurn = turn === q.idx && winner === null;
              return (
                <g key={q.idx} opacity={active ? 1 : 0.42}>
                  <rect x={q.x} y={q.y} width={60} height={60} fill={q.grad} />
                  <polygon points={`${q.x},${q.y} ${q.x + 60},${q.y} ${q.x},${q.y + 34}`} fill="rgba(255,255,255,0.14)" />
                  {isTurn && (
                    <rect
                      x={q.x + 1.2}
                      y={q.y + 1.2}
                      width={57.6}
                      height={57.6}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth="1.8"
                    >
                      <animate attributeName="opacity" values="1;0.35;1" dur="1.1s" repeatCount="indefinite" />
                    </rect>
                  )}
                  {/* Classic large circular corner yard base with brushed gold rim */}
                  <circle
                    cx={q.x + 30}
                    cy={q.y + 30}
                    r={23.5}
                    fill="url(#yardGlow)"
                    stroke="#c99a3c"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={q.x + 30}
                    cy={q.y + 30}
                    r={21.2}
                    fill="none"
                    stroke={q.accent}
                    strokeWidth="0.65"
                    opacity="0.35"
                  />
                  {BASE_CENTERS[q.idx].map(([px, py], pi) => (
                    <g key={pi}>
                      <circle cx={px} cy={py} r={6.9} fill={q.accent} opacity="0.16" />
                      <circle cx={px} cy={py} r={5.6} fill="#fffdf8" stroke={q.accent} strokeWidth="1.15" />
                      <circle cx={px} cy={py} r={3.8} fill="none" stroke="#c99a3c" strokeWidth="0.55" opacity="0.7" />
                    </g>
                  ))}
                  <text
                    x={q.x + 30}
                    y={q.y + 56.2}
                    textAnchor="middle"
                    fontSize="3.2"
                    fontWeight="900"
                    fill="rgba(255,255,255,0.85)"
                    letterSpacing="0.8"
                  >
                    {q.label}
                  </text>
                </g>
              );
            })}

            <g>
              <polygon points="60,60 75,75 60,90" fill="url(#rubyQuad)" stroke="#fef3c7" strokeWidth="0.6" />
              <polygon points="60,60 90,60 75,75" fill="url(#sapphireQuad)" stroke="#fef3c7" strokeWidth="0.6" />
              <polygon points="90,60 90,90 75,75" fill="url(#goldQuad)" stroke="#fef3c7" strokeWidth="0.6" />
              <polygon points="60,90 90,90 75,75" fill="url(#emeraldQuad)" stroke="#fef3c7" strokeWidth="0.6" />
              <circle cx="75" cy="75" r="7.2" fill="url(#crownMedal)" stroke="#ffffff" strokeWidth="1" />
              <path
                d="M 70.6 77.6 L 70 72.5 L 72.8 74.8 L 75 71.2 L 77.2 74.8 L 80 72.5 L 79.4 77.6 Z"
                fill="#78350f"
                stroke="#fef08a"
                strokeWidth="0.45"
                strokeLinejoin="round"
              />
              <rect x="70.8" y="77.8" width="8.4" height="1.2" rx="0.5" fill="#78350f" />
            </g>

            {Array.from(groupedTokens.entries()).map(([key, list]) => {
              const count = list.length;
              return list.map((tk, idx) => {
                const spread = count === 1 ? 0 : count === 2 ? 2.1 : 2.3;
                const angle = (idx / Math.max(1, count)) * Math.PI * 2;
                const ox = count === 1 ? 0 : Math.cos(angle) * spread;
                const oy = count === 1 ? 0 : Math.sin(angle) * spread;
                const sc = count === 1 ? 1.18 : count === 2 ? 0.92 : 0.78;
                return drawTeardropPawn(
                  tk.x + ox,
                  tk.y + oy,
                  tk.color,
                  tk.dark,
                  tk.light,
                  sc,
                  tk.movable,
                  `${key}-${tk.pIdx}-${tk.pieceId}`,
                  () => {
                    if (tk.movable && dice !== null && !animating) {
                      applyMove(tk.pIdx, tk.pieceId, dice, players);
                    }
                  }
                );
              });
            })}

            {hopAnim && players[hopAnim.pIdx] && (
              drawTeardropPawn(
                hopAnim.x,
                hopAnim.y - hopAnim.lift,
                players[hopAnim.pIdx].color,
                players[hopAnim.pIdx].darkColor,
                players[hopAnim.pIdx].lightColor,
                1.36,
                false,
                'hopping-pawn'
              )
            )}

            {fxBursts.map((fx) => (
              <g key={fx.id} pointerEvents="none">
                <circle cx={fx.x} cy={fx.y} r="3" fill="none" stroke={fx.color} strokeWidth="1.6">
                  <animate attributeName="r" from="2" to={fx.type === 'win' ? '55' : '22'} dur="0.7s" fill="freeze" />
                  <animate attributeName="opacity" from="1" to="0" dur="0.7s" fill="freeze" />
                </circle>
                <circle cx={fx.x} cy={fx.y} r="2" fill="none" stroke="#fde047" strokeWidth="1.1">
                  <animate attributeName="r" from="1" to={fx.type === 'win' ? '40' : '15'} dur="0.55s" fill="freeze" />
                  <animate attributeName="opacity" from="0.95" to="0" dur="0.55s" fill="freeze" />
                </circle>
                {Array.from({ length: fx.type === 'win' ? 28 : 14 }).map((_, pi) => {
                  const ang = (pi / (fx.type === 'win' ? 28 : 14)) * Math.PI * 2;
                  const dist = fx.type === 'win' ? 35 + (pi % 4) * 14 : 12 + (pi % 3) * 5;
                  const tx = fx.x + Math.cos(ang) * dist;
                  const ty = fx.y + Math.sin(ang) * dist;
                  const col = CONFETTI_COLORS[pi % CONFETTI_COLORS.length];
                  return (
                    <rect key={pi} x={fx.x - 1} y={fx.y - 1} width="2.4" height="2.4" rx="0.5" fill={col}>
                      <animate attributeName="x" from={fx.x} to={tx} dur="0.85s" fill="freeze" />
                      <animate attributeName="y" from={fx.y} to={ty} dur="0.85s" fill="freeze" />
                      <animate attributeName="opacity" from="1" to="0" dur="0.85s" fill="freeze" />
                    </rect>
                  );
                })}
              </g>
            ))}
          </svg>
        </div>

        {roundOverWinner !== null && winner === null && (
          <div className="absolute inset-0 rounded-[24px] bg-black/72 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
            <Crown className="w-11 h-11 text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.9)]" />
            <div className="px-3 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
              Round {roundNumber} / 3 Podium
            </div>
            <h3 className="text-2xl font-black text-white tracking-wide">
              {players[roundOverWinner]?.name} takes Round {roundNumber}!
            </h3>
            <p className="text-xs font-bold text-zinc-200">
              {players.map((pl, idx) => `${pl.name}: ${roundWins[idx] || 0}`).join(' · ')}
            </p>
            <button
              type="button"
              onClick={() => resetGame(variant, { keepTournament: true, nextRound: roundNumber + 1 })}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 text-black text-xs font-black uppercase shadow-lg cursor-pointer hover:brightness-110"
            >
              Start Round {roundNumber + 1} →
            </button>
          </div>
        )}

        {winner !== null && (
          <div className="absolute inset-0 rounded-[24px] bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
            <Crown className="w-12 h-12 text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.9)]" />
            <div className="px-3 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase tracking-wider">
              {matchFormat === 'bo3' && !onlineSync ? 'Best of 3 Tournament Champion' : 'Classic Round Ludo Winner'}
            </div>
            <h3 className="text-2xl font-black text-white tracking-wide">
              {players[winner]?.name} Wins!
            </h3>
            {matchFormat === 'bo3' && !onlineSync && (
              <p className="text-xs font-bold text-amber-200">
                Final Series: {players.map((pl, idx) => `${pl.name} (${roundWins[idx] || 0})`).join(' · ')}
              </p>
            )}
            <button
              type="button"
              onClick={() => resetGame(variant)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-black text-xs font-black uppercase shadow-lg cursor-pointer hover:brightness-110"
            >
              <RotateCcw className="w-4 h-4" /> Rematch
            </button>
          </div>
        )}
      </div>

      <div className="w-full max-w-[min(92vw,580px)] grid grid-cols-2 gap-2.5">
        {renderCornerPlayer(3)}
        {renderCornerPlayer(2)}
      </div>

      <div className="w-full max-w-[min(92vw,580px)] flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-950/90 border border-amber-400/35 shadow-xl">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: currentPlayer.color, boxShadow: `0 0 10px ${currentPlayer.color}` }}
            />
            <p className="text-xs sm:text-sm font-black text-white truncate">{msg}</p>
          </div>
          <p className="text-[10px] font-bold text-zinc-400 mt-0.5">
            {onlineSync && !canLocalAct && winner === null
              ? 'Waiting for opponent roll...'
              : currentPlayer.isAI && winner === null
              ? `${currentPlayer.name} is thinking...`
              : dice !== null
              ? `Rolled ${dice} — pick a pulsing pawn!`
              : 'Tap the 3D die or press Roll'}
          </p>
        </div>

        <button
          type="button"
          onClick={rollDice}
          disabled={!canRollNow}
          aria-label="Roll 3D Dice"
          className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
            canRollNow
              ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.55)] hover:scale-105 active:scale-95'
              : 'opacity-70 cursor-default'
          } ${lastSixGlow ? 'shadow-[0_0_32px_rgba(253,224,71,0.95)]' : ''}`}
          style={{
            background: 'linear-gradient(145deg, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
            border: lastSixGlow ? '2.5px solid #facc15' : '2.5px solid #eab308',
            transform: rolling ? 'rotate(36deg) scale(1.12)' : 'rotate(0deg)',
          }}
        >
          <svg viewBox="0 0 100 100" className="w-11 h-11 sm:w-12 sm:h-12">
            {(PIP_LAYOUTS[displayFace] || PIP_LAYOUTS[6]).map(([px, py], i) => (
              <circle
                key={i}
                cx={px}
                cy={py}
                r="10.5"
                fill={displayFace === 6 ? '#be123c' : displayFace === 1 ? '#dc2626' : '#0f172a'}
                stroke="rgba(255,255,255,0.6)"
                strokeWidth="1.5"
              />
            ))}
          </svg>
          {canRollNow && (
            <span className="absolute -bottom-2 px-1.5 py-0.5 rounded bg-amber-400 text-black text-[8px] font-black uppercase tracking-wider shadow">
              ROLL
            </span>
          )}
        </button>

        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canRollNow}
            onClick={rollDice}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 disabled:opacity-40 text-black text-[10.5px] font-black uppercase cursor-pointer"
          >
            <Dices className={`w-3.5 h-3.5 ${rolling ? 'animate-spin' : ''}`} />
            {rolling ? '...' : dice ?? 'Roll'}
          </button>
          <button
            type="button"
            onClick={() => resetGame(variant)}
            aria-label="Restart Ludo Match"
            className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 text-[9.5px] font-bold cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>
      </div>
    </div>
  );
};
