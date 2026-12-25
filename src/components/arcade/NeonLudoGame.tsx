import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCcw, Trophy, Dices } from 'lucide-react';
import { triggerArcadeHaptic } from '../../services/arcadeService';

export type LudoMode = 'solo' | 'duo' | 'squad';

interface LudoPiece {
  id: number;
  steps: number; // -1 = home base, 0..50 = main track, 51..55 = home stretch, 56 = finished
}

interface LudoPlayer {
  id: number;
  name: string;
  color: string;
  bgClass: string;
  isAI: boolean;
  startIndex: number; // offset on 52-cell ring
  pieces: LudoPiece[];
}

interface NeonLudoGameProps {
  mode: LudoMode;
  playerName?: string;
  onFinish: (result: { won: boolean; score: number }) => void;
  onlineSync?: {
    isHost: boolean;
    localSlot: number;
    sendState: (state: { players: LudoPlayer[]; turn: number; dice: number | null; winner: number | null; msg: string }) => void;
    incomingState: { players: LudoPlayer[]; turn: number; dice: number | null; winner: number | null; msg: string } | null;
  };
}

const SAFE_TILES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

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
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Red (left)
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Cyan (top)
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Amber (right)
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Emerald (bottom)
};

const BASE_COORDS: Record<number, Array<[number, number]>> = {
  0: [[1, 1], [1, 4], [4, 1], [4, 4]],
  1: [[1, 10], [1, 13], [4, 10], [4, 13]],
  2: [[10, 10], [10, 13], [13, 10], [13, 13]],
  3: [[10, 1], [10, 4], [13, 1], [13, 4]],
};

function createPlayers(mode: LudoMode, playerName?: string, isOnline = false): LudoPlayer[] {
  const base: LudoPlayer[] = [
    {
      id: 0,
      name: playerName || 'You',
      color: '#ff1e56',
      bgClass: 'bg-[#ff1e56]',
      isAI: false,
      startIndex: 0,
      pieces: [0, 1, 2, 3].map((id) => ({ id, steps: -1 })),
    },
    {
      id: 1,
      name: mode === 'solo' && !isOnline ? 'Nova AI' : 'Player 2',
      color: '#06b6d4',
      bgClass: 'bg-cyan-400',
      isAI: mode === 'solo' && !isOnline,
      startIndex: 13,
      pieces: [0, 1, 2, 3].map((id) => ({ id, steps: -1 })),
    },
  ];
  if (mode === 'squad') {
    base.push(
      {
        id: 2,
        name: isOnline ? 'Player 3' : 'P3 (AI)',
        color: '#f59e0b',
        bgClass: 'bg-amber-400',
        isAI: !isOnline,
        startIndex: 26,
        pieces: [0, 1, 2, 3].map((id) => ({ id, steps: -1 })),
      },
      {
        id: 3,
        name: isOnline ? 'Player 4' : 'P4 (AI)',
        color: '#10b981',
        bgClass: 'bg-emerald-400',
        isAI: !isOnline,
        startIndex: 39,
        pieces: [0, 1, 2, 3].map((id) => ({ id, steps: -1 })),
      }
    );
  }
  return base;
}

export const NeonLudoGame: React.FC<NeonLudoGameProps> = ({
  mode,
  playerName,
  onFinish,
  onlineSync,
}) => {
  const [players, setPlayers] = useState<LudoPlayer[]>(() =>
    createPlayers(mode, playerName, Boolean(onlineSync))
  );
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const [msg, setMsg] = useState('Roll the dice to begin!');
  const finishedReportedRef = useRef(false);

  const resetGame = useCallback(() => {
    const fresh = createPlayers(mode, playerName, Boolean(onlineSync));
    setPlayers(fresh);
    setTurn(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setMsg('Roll the dice to begin!');
    finishedReportedRef.current = false;
    onlineSync?.sendState({ players: fresh, turn: 0, dice: null, winner: null, msg: 'New match started!' });
  }, [mode, playerName, onlineSync]);

  useEffect(() => {
    resetGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (!onlineSync?.incomingState) return;
    const s = onlineSync.incomingState;
    setPlayers(s.players);
    setTurn(s.turn);
    setDice(s.dice);
    setWinner(s.winner);
    setMsg(s.msg);
    if (s.winner !== null && !finishedReportedRef.current) {
      finishedReportedRef.current = true;
      onFinish({ won: s.winner === onlineSync.localSlot, score: s.winner === onlineSync.localSlot ? 420 : 120 });
    }
  }, [onlineSync?.incomingState]);

  const currentPlayer = players[turn] || players[0];
  const canLocalAct = !onlineSync || turn === onlineSync.localSlot;

  const canMovePiece = (p: LudoPiece, roll: number): boolean => {
    if (p.steps === 56) return false;
    if (p.steps === -1) return roll === 6;
    return p.steps + roll <= 56;
  };

  const getMovableIds = (pl: LudoPlayer, roll: number): number[] =>
    pl.pieces.filter((p) => canMovePiece(p, roll)).map((p) => p.id);

  const pushUpdate = (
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
    onlineSync?.sendState({ players: nextPlayers, turn: nextTurn, dice: nextDice, winner: nextWinner, msg: nextMsg });
  };

  const applyMove = useCallback(
    (playerIdx: number, pieceId: number, roll: number) => {
      const nextPlayers = players.map((pl) => ({
        ...pl,
        pieces: pl.pieces.map((pc) => ({ ...pc })),
      }));
      const mover = nextPlayers[playerIdx];
      const piece = mover.pieces.find((pc) => pc.id === pieceId);
      if (!piece || !canMovePiece(piece, roll)) return;

      let captured = false;
      if (piece.steps === -1 && roll === 6) {
        piece.steps = 0;
      } else {
        piece.steps += roll;
      }

      if (piece.steps >= 0 && piece.steps <= 50) {
        const globalTile = (mover.startIndex + piece.steps) % 52;
        if (!SAFE_TILES.has(globalTile)) {
          nextPlayers.forEach((other, oi) => {
            if (oi === playerIdx) return;
            other.pieces.forEach((op) => {
              if (op.steps >= 0 && op.steps <= 50) {
                const otherTile = (other.startIndex + op.steps) % 52;
                if (otherTile === globalTile) {
                  op.steps = -1;
                  captured = true;
                }
              }
            });
          });
        }
      }

      const allHome = mover.pieces.every((pc) => pc.steps === 56);
      if (allHome) {
        const winMsg = `🏆 ${mover.name} wins Royal Neon Ludo!`;
        triggerArcadeHaptic(45);
        pushUpdate(nextPlayers, playerIdx, null, playerIdx, winMsg);
        if (!finishedReportedRef.current) {
          finishedReportedRef.current = true;
          const won = onlineSync ? playerIdx === onlineSync.localSlot : playerIdx === 0;
          onFinish({ won, score: won ? 450 : 140 });
        }
        return;
      }

      const extraTurn = roll === 6 || captured || piece.steps === 56;
      const nextTurn = extraTurn ? playerIdx : (playerIdx + 1) % nextPlayers.length;
      const nextMsg = captured
        ? `⚡ ${mover.name} captured a token! Roll again!`
        : piece.steps === 56
        ? `🌟 ${mover.name} reached Home! Bonus turn!`
        : roll === 6
        ? `🎲 ${mover.name} rolled 6! Extra turn!`
        : `${nextPlayers[nextTurn].name}'s turn`;
      if (captured || piece.steps === 56) triggerArcadeHaptic(30);
      pushUpdate(nextPlayers, nextTurn, null, null, nextMsg);
    },
    [players, onFinish, onlineSync]
  );

  const rollDice = useCallback(() => {
    if (rolling || dice !== null || winner !== null || !canLocalAct) return;
    setRolling(true);
    triggerArcadeHaptic(18);
    window.setTimeout(() => {
      const rolled = Math.floor(Math.random() * 6) + 1;
      setRolling(false);
      const movable = getMovableIds(players[turn], rolled);
      if (movable.length === 0) {
        const nextTurn = (turn + 1) % players.length;
        const m = `${players[turn].name} rolled ${rolled} — no move. ${players[nextTurn].name}'s turn`;
        pushUpdate(players, nextTurn, null, null, m);
      } else {
        const m = `${players[turn].name} rolled ${rolled}! Tap a glowing token`;
        pushUpdate(players, turn, rolled, null, m);
      }
    }, 320);
  }, [rolling, dice, winner, canLocalAct, players, turn]);

  // AI auto-turn
  useEffect(() => {
    if (winner !== null || onlineSync) return;
    const pl = players[turn];
    if (!pl || !pl.isAI) return;
    const t = window.setTimeout(() => {
      if (dice === null && !rolling) {
        const rolled = Math.floor(Math.random() * 6) + 1;
        const movable = getMovableIds(pl, rolled);
        if (movable.length === 0) {
          const nextTurn = (turn + 1) % players.length;
          pushUpdate(players, nextTurn, null, null, `${pl.name} rolled ${rolled} — skipped`);
        } else {
          // Pick best piece: prioritize entering home, advancing furthest, or exiting base
          let bestId = movable[0];
          let bestScore = -1;
          for (const id of movable) {
            const pc = pl.pieces.find((x) => x.id === id)!;
            const sc = pc.steps === -1 ? 5 : pc.steps + rolled === 56 ? 999 : pc.steps + rolled;
            if (sc > bestScore) {
              bestScore = sc;
              bestId = id;
            }
          }
          applyMove(turn, bestId, rolled);
        }
      }
    }, 620);
    return () => window.clearTimeout(t);
  }, [turn, dice, rolling, winner, players, onlineSync, applyMove]);

  // Build token positions map by "r,c"
  const tileTokens = new Map<string, Array<{ pIdx: number; pieceId: number; color: string; movable: boolean }>>();
  const movableSet = new Set(dice !== null && canLocalAct && !currentPlayer.isAI ? getMovableIds(currentPlayer, dice) : []);

  players.forEach((pl, pIdx) => {
    pl.pieces.forEach((pc) => {
      let coord: [number, number] | null = null;
      if (pc.steps === -1) {
        coord = BASE_COORDS[pIdx]?.[pc.id] || [0, 0];
      } else if (pc.steps <= 50) {
        coord = MAIN_PATH[(pl.startIndex + pc.steps) % 52];
      } else if (pc.steps <= 55) {
        coord = HOME_PATHS[pIdx]?.[pc.steps - 51] || [7, 7];
      }
      if (!coord) return;
      const key = `${coord[0]},${coord[1]}`;
      const list = tileTokens.get(key) || [];
      list.push({ pIdx, pieceId: pc.id, color: pl.color, movable: pIdx === turn && movableSet.has(pc.id) });
      tileTokens.set(key, list);
    });
  });

  const mainPathMap = new Map<string, number>();
  MAIN_PATH.forEach(([r, c], idx) => mainPathMap.set(`${r},${c}`, idx));

  const getCellStyle = (r: number, c: number): string => {
    if (r <= 5 && c <= 5) return 'bg-[#ff1e56]/20 border-[#ff1e56]/30';
    if (r <= 5 && c >= 9) return 'bg-cyan-500/20 border-cyan-400/30';
    if (r >= 9 && c >= 9) return 'bg-amber-500/20 border-amber-400/30';
    if (r >= 9 && c <= 5) return 'bg-emerald-500/20 border-emerald-400/30';
    if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'bg-gradient-to-br from-[#ff1e56]/40 via-violet-600/40 to-cyan-500/40 border-white/30';
    if (r === 7 && c >= 1 && c <= 5) return 'bg-[#ff1e56]/35 border-[#ff1e56]/50';
    if (c === 7 && r >= 1 && r <= 5) return 'bg-cyan-500/35 border-cyan-400/50';
    if (r === 7 && c >= 9 && c <= 13) return 'bg-amber-500/35 border-amber-400/50';
    if (c === 7 && r >= 9 && r <= 13) return 'bg-emerald-500/35 border-emerald-400/50';
    const pathIdx = mainPathMap.get(`${r},${c}`);
    if (pathIdx !== undefined && SAFE_TILES.has(pathIdx)) return 'bg-white/15 border-amber-300/45';
    return 'bg-[#0e101c] border-white/[0.08]';
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Turn & Player Badges */}
      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
        {players.map((pl, idx) => {
          const homeCount = pl.pieces.filter((p) => p.steps === 56).length;
          return (
            <div
              key={pl.id}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all ${
                turn === idx && winner === null
                  ? 'bg-white/15 border-white text-white shadow-[0_0_16px_rgba(255,255,255,0.28)] scale-105'
                  : 'bg-white/[0.04] border-white/10 text-zinc-400'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pl.color }} />
              <span className="truncate max-w-[90px]">{pl.name}</span>
              <span className="text-[10px] text-amber-300 font-black">{homeCount}/4</span>
            </div>
          );
        })}
      </div>

      {/* 15x15 Royal Neon Board */}
      <div className="w-full max-w-[390px] aspect-square rounded-2xl p-1.5 bg-[#070812] border border-white/15 shadow-[0_0_32px_rgba(139,92,246,0.2)] grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[1.5px]">
        {Array.from({ length: 15 }).map((_, r) =>
          Array.from({ length: 15 }).map((__, c) => {
            const key = `${r},${c}`;
            const tokens = tileTokens.get(key) || [];
            const pathIdx = mainPathMap.get(key);
            const isSafe = pathIdx !== undefined && SAFE_TILES.has(pathIdx);
            return (
              <div
                key={key}
                className={`relative rounded-[3px] border flex items-center justify-center ${getCellStyle(r, c)}`}
              >
                {isSafe && tokens.length === 0 && (
                  <span className="text-[7px] text-amber-300/75 pointer-events-none">★</span>
                )}
                {r === 7 && c === 7 && (
                  <Trophy className="w-3 h-3 text-amber-300 pointer-events-none" />
                )}
                {tokens.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-[1px] z-10">
                    {tokens.map((tk) => (
                      <button
                        key={`${tk.pIdx}-${tk.pieceId}`}
                        type="button"
                        disabled={!tk.movable}
                        onClick={() => {
                          if (tk.movable && dice !== null) {
                            applyMove(tk.pIdx, tk.pieceId, dice);
                          }
                        }}
                        style={{ backgroundColor: tk.color }}
                        className={`w-[13px] h-[13px] sm:w-[16px] sm:h-[16px] rounded-full border-2 border-white shadow-md transition-transform ${
                          tk.movable
                            ? 'ring-2 ring-amber-300 animate-bounce cursor-pointer scale-110 z-20'
                            : 'cursor-default'
                        }`}
                        aria-label={`Token ${tk.pieceId + 1}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Controls */}
      <div className="w-full max-w-[390px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/10">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-white truncate">{msg}</p>
          {onlineSync && !canLocalAct && winner === null && (
            <p className="text-[10px] text-cyan-300 font-semibold">Waiting for opponent...</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {winner === null ? (
            <button
              type="button"
              disabled={rolling || dice !== null || !canLocalAct || currentPlayer.isAI}
              onClick={rollDice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#ff1e56] to-[#8b5cf6] hover:brightness-110 disabled:opacity-45 text-white text-xs font-black shadow-lg cursor-pointer"
            >
              <Dices className={`w-4 h-4 ${rolling ? 'animate-spin' : ''}`} />
              <span>{rolling ? '...' : dice !== null ? `Rolled ${dice}` : 'Roll'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Rematch
            </button>
          )}
          <button
            type="button"
            onClick={resetGame}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer"
            aria-label="Reset Ludo"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
