import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  X,
  Gamepad2,
  Trophy,
  Wifi,
  WifiOff,
  Copy,
  Check,
  Coins,
  Gem,
  Flame,
  Sparkles,
  RotateCcw,
  Gift,
  Zap,
  Globe,
  Swords,
  Target,
  Shield,
} from 'lucide-react';
import { DramaItem } from '../types/drama';
import { recordQuizWinGamification } from '../services/vipPlayerHelper';
import { getTodayIstDateString } from '../services/festivalThemeService';
import {
  ArcadeBroadcastEvent,
  ArcadeLeaderboardEntry,
  ArcadePresencePlayer,
  ArcadeProfile,
  claimArcadeMission,
  claimDailyHubReward,
  createArcadeRoomCode,
  exitArcadeLandscape,
  fetchCloudArcadeLeaderboard,
  getLevelFromXp,
  getRankTier,
  getSkinById,
  joinArcadeRealtimeRoom,
  loadArcadeProfile,
  recordArcadeMatch,
  triggerArcadeHaptic,
  updateArcadePlayerName,
} from '../services/arcadeService';
import { AsiaFlixPrimeLudo, AsiaFlixPrimeNitro, AsiaFlixPrimeStrike } from '../games/PrimeGamesSuite';
import type { LudoMode } from './arcade/NeonLudoGame';
import type { PrimeXModeId } from '../games/primex/primeXCatalog';

// Lazy-load Three.js / PrimeX 3D engine so main streaming startup stays ultra-fast
const LazyPrimeXEntry = React.lazy(() => import('../games/primex/PrimeXEntry'));

interface ArcadeHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  dramas: DramaItem[];
  onSelectDrama?: (drama: DramaItem) => void;
}

type HubSection = 'offline' | 'online' | 'missions' | 'leaderboard';
type OfflineGameId = 'hub' | 'ludo' | 'nitro' | 'strike' | 'trivia';
type OnlineGameId = 'primex' | 'ludo' | 'strike' | 'nitro';

interface QuizQuestion {
  q: string;
  options: string[];
  answer: string;
  tag: string;
}

const BASE_QUIZ: QuizQuestion[] = [
  {
    q: 'Which K-Drama features a hotel heir who cannot stand fake smiles?',
    options: ['King the Land', 'Vincenzo', 'All of Us Are Dead', 'Moving'],
    answer: 'King the Land',
    tag: 'K-Drama',
  },
  {
    q: 'In which iconic anime does a boy inherit the power of Nine-Tails?',
    options: ['Naruto', 'Death Note', 'Haikyuu!!', 'Spy x Family'],
    answer: 'Naruto',
    tag: 'Anime',
  },
  {
    q: 'Which C-Drama follows a ruthless lawyer reincarnated in a noble family?',
    options: ['Story of Kunning Palace', 'Hidden Love', 'Meteor Garden', 'Go Ahead'],
    answer: 'Story of Kunning Palace',
    tag: 'C-Drama',
  },
  {
    q: 'Which anime hero is known as the "Shadow Monarch"?',
    options: ['Sung Jinwoo', 'Luffy', 'Tanjiro', 'Eren Yeager'],
    answer: 'Sung Jinwoo',
    tag: 'Anime',
  },
  {
    q: 'Which K-Drama made the "Red Light, Green Light" game famous worldwide?',
    options: ['Squid Game', 'Signal', 'Kingdom', 'My Name'],
    answer: 'Squid Game',
    tag: 'K-Drama',
  },
];

export const ArcadeHubModal: React.FC<ArcadeHubModalProps> = ({
  isOpen,
  onClose,
  dramas,
}) => {
  const [profile, setProfile] = useState<ArcadeProfile>(() => loadArcadeProfile());
  const [section, setSection] = useState<HubSection>('offline');
  const [offlineGame, setOfflineGame] = useState<OfflineGameId>('hub');
  const [primeXLaunch, setPrimeXLaunch] = useState<{
    active: boolean;
    online: boolean;
    mode: PrimeXModeId;
  }>({ active: false, online: false, mode: 'br' });
  const [ludoMode, setLudoMode] = useState<LudoMode>('solo');
  const [strikeTwoPlayer, setStrikeTwoPlayer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.playerName);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<ArcadeLeaderboardEntry[]>([]);
  const [isOnlineNet, setIsOnlineNet] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );

  // Trivia state
  const quizQuestions = useMemo<QuizQuestion[]>(() => {
    const dyn: QuizQuestion[] = [];
    const usable = dramas.filter((d) => d.title && d.category && d.releaseYear).slice(0, 6);
    if (usable.length >= 4) {
      for (let i = 0; i < Math.min(3, usable.length); i++) {
        const target = usable[i];
        const wrongTitles = usable
          .filter((x) => x.id !== target.id)
          .slice(0, 3)
          .map((x) => x.title);
        if (wrongTitles.length === 3) {
          dyn.push({
            q: `Which ${target.category} title released in ${target.releaseYear} is streaming on AsiaFlix Prime?`,
            options: [...wrongTitles, target.title].sort(() => Math.random() - 0.5),
            answer: target.title,
            tag: target.category,
          });
        }
      }
    }
    return [...BASE_QUIZ, ...dyn].slice(0, 6);
  }, [dramas]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizTimeLeft, setQuizTimeLeft] = useState(15);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizDone, setQuizDone] = useState(false);

  // Online Realtime Multiplayer State
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineGame, setOnlineGame] = useState<OnlineGameId>('primex');
  const [roomStatus, setRoomStatus] = useState<string>('IDLE');
  const [presencePlayers, setPresencePlayers] = useState<ArcadePresencePlayer[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [incomingLudoState, setIncomingLudoState] = useState<any>(null);
  const [incomingStrikeAction, setIncomingStrikeAction] = useState<{ action: string; ts: number } | null>(null);
  const [sprintClicks, setSprintClicks] = useState(0);
  const [sprintTimeLeft, setSprintTimeLeft] = useState(0);
  const [sprintScores, setSprintScores] = useState<Record<string, { name: string; score: number }>>({});
  const channelRef = useRef<RealtimeChannel | null>(null);
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    const onNet = () => setIsOnlineNet(navigator.onLine !== false);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      leaveRoom();
      setPrimeXLaunch({ active: false, online: false, mode: 'br' });
      exitArcadeLandscape();
      return;
    }
    setProfile(loadArcadeProfile());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && section === 'leaderboard') {
      fetchCloudArcadeLeaderboard().then(setCloudLeaderboard).catch(() => {});
    }
  }, [isOpen, section]);

  // Quiz timer
  useEffect(() => {
    if (!isOpen || section !== 'offline' || offlineGame !== 'trivia' || quizDone || quizPicked !== null) {
      return;
    }
    const id = window.setInterval(() => {
      setQuizTimeLeft((t) => {
        if (t <= 1) {
          handleQuizPick('__TIMEOUT__');
          return 15;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, section, offlineGame, quizDone, quizPicked, quizIdx]);

  // Nitro Online Ranked Sprint timer
  useEffect(() => {
    if (sprintTimeLeft <= 0) return;
    const id = window.setInterval(() => {
      setSprintTimeLeft((t) => {
        if (t <= 1) {
          broadcastEvent('sprint', 'score', { score: sprintClicks });
          recordArcadeMatch({ game: 'AsiaFlix Prime Nitro Online', score: sprintClicks * 12, won: sprintClicks >= 25 }).then(
            ({ profile: updated }) => setProfile(updated)
          );
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintTimeLeft, sprintClicks]);

  const activeSkin = getSkinById(profile.activeSkin);
  const lvlInfo = getLevelFromXp(profile.xp);
  const rankTier = getRankTier(profile.level, profile.totalWins);
  const dailyClaimedToday = profile.dailyRewardClaimedDate === getTodayIstDateString();

  const handleFinishMatch = useCallback(
    async (gameName: string, res: { won: boolean; score: number; quizGoodRun?: boolean }) => {
      const { profile: updated, leveledUp } = await recordArcadeMatch({
        game: gameName,
        score: res.score,
        won: res.won,
        quizGoodRun: res.quizGoodRun,
      });
      setProfile(updated);
      if (res.won) {
        recordQuizWinGamification();
        showToast(leveledUp ? `Level Up! Lv.${updated.level} • Victory!` : `Victory! +Coins, +Gems & XP`);
      } else {
        showToast(`Match recorded! +XP & Coins earned`);
      }
    },
    [showToast]
  );

  const resetQuiz = () => {
    setQuizIdx(0);
    setQuizScore(0);
    setQuizStreak(0);
    setQuizTimeLeft(15);
    setQuizPicked(null);
    setQuizDone(false);
  };

  const handleQuizPick = (opt: string) => {
    if (quizPicked !== null || quizDone) return;
    setQuizPicked(opt);
    const cur = quizQuestions[quizIdx];
    const correct = opt === cur.answer;
    const bonus = correct ? 100 + quizTimeLeft * 8 + quizStreak * 25 : 0;
    const nextScore = quizScore + bonus;
    if (correct) {
      setQuizScore(nextScore);
      setQuizStreak((s) => s + 1);
      triggerArcadeHaptic(18);
    } else {
      setQuizStreak(0);
    }
    window.setTimeout(() => {
      if (quizIdx + 1 < quizQuestions.length) {
        setQuizIdx((i) => i + 1);
        setQuizPicked(null);
        setQuizTimeLeft(15);
      } else {
        setQuizDone(true);
        const goodRun = nextScore >= 320;
        handleFinishMatch('AsiaFlix Prime Trivia', { won: goodRun, score: nextScore, quizGoodRun: goodRun });
      }
    }, 850);
  };

  const leaveRoom = useCallback(() => {
    if (channelRef.current) {
      try {
        channelRef.current.unsubscribe();
      } catch {}
      channelRef.current = null;
    }
    setActiveRoomCode(null);
    setPresencePlayers([]);
    setRoomStatus('IDLE');
    setIncomingLudoState(null);
    setIncomingStrikeAction(null);
    setSprintScores({});
    seenEventIdsRef.current.clear();
  }, []);

  const broadcastEvent = useCallback(
    (game: 'ludo' | 'duel' | 'sprint' | 'primex', type: string, payload: Record<string, unknown>) => {
      if (!channelRef.current) return;
      const evt: ArcadeBroadcastEvent = {
        eventId: `${profile.playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: profile.playerId,
        senderName: profile.playerName,
        game,
        type,
        payload,
        ts: Date.now(),
      };
      try {
        channelRef.current.send({ type: 'broadcast', event: 'arcade_evt', payload: evt });
      } catch {}
    },
    [profile.playerId, profile.playerName]
  );

  const connectRoom = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length < 4) {
      showToast('Enter a valid 6-character room code');
      return;
    }
    if (!isOnlineNet) {
      showToast('No Internet — switch to Offline Games');
      return;
    }
    leaveRoom();
    setActiveRoomCode(code);
    setRoomStatus('CONNECTING');
    const me: ArcadePresencePlayer = {
      id: profile.playerId,
      name: profile.playerName,
      level: profile.level,
      skin: profile.activeSkin,
      rank: rankTier,
      heroId: profile.primeX.equippedHeroId,
      joinedAt: Date.now(),
    };
    const ch = joinArcadeRealtimeRoom(code, me, {
      onPresence: (list) => setPresencePlayers(list),
      onStatus: (st) => setRoomStatus(st),
      onEvent: (evt) => {
        if (seenEventIdsRef.current.has(evt.eventId)) return;
        seenEventIdsRef.current.add(evt.eventId);
        if (evt.game === 'ludo' && evt.type === 'state') {
          setIncomingLudoState(evt.payload);
        } else if (evt.game === 'duel' && evt.type === 'action') {
          setIncomingStrikeAction({ action: String(evt.payload.action || ''), ts: evt.ts });
        } else if (evt.game === 'sprint' && evt.type === 'score') {
          setSprintScores((prev) => ({
            ...prev,
            [evt.senderId]: { name: evt.senderName, score: Number(evt.payload.score || 0) },
          }));
        } else if (evt.game === 'sprint' && evt.type === 'start') {
          setSprintClicks(0);
          setSprintTimeLeft(10);
        }
      },
    });
    channelRef.current = ch;
    showToast(`Joined Room ${code}`);
  };

  const localSlotIndex = Math.max(
    0,
    presencePlayers.findIndex((p) => p.id === profile.playerId)
  );

  if (!isOpen) return null;

  // Fullscreen Landscape 3D Flagship Launcher
  if (primeXLaunch.active) {
    return (
      <div className="fixed inset-0 z-[1050] bg-[#060913] overflow-hidden">
        <Suspense
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#060913] text-white">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center">
                <Swords className="w-6 h-6 text-black" />
              </div>
              <div className="text-lg font-black tracking-widest text-amber-300">ASIAFLIX PRIMEX</div>
              <div className="text-xs font-bold text-cyan-300">Loading 3D Tactical Arena...</div>
            </div>
          }
        >
          <LazyPrimeXEntry
            profile={profile}
            onProfileChange={setProfile}
            initialOnline={primeXLaunch.online}
            initialMode={primeXLaunch.mode}
            roomCode={activeRoomCode}
            realtimeChannel={channelRef.current}
            onExit={() => {
              setPrimeXLaunch({ active: false, online: false, mode: 'br' });
              exitArcadeLandscape();
            }}
          />
        </Suspense>
      </div>
    );
  }

  const combinedLeaderboard = [...cloudLeaderboard, ...profile.localLeaderboard]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  return (
    <div className="fixed inset-0 z-[1000] bg-[#05070f]/98 flex flex-col overflow-hidden">
      {/* Unified Esports Top Bar */}
      <header className="shrink-0 px-3 sm:px-6 py-3 border-b border-white/10 bg-gradient-to-r from-[#140a24] via-[#090d1a] to-[#061828] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg shrink-0 border border-white/20"
            style={{ background: `linear-gradient(135deg, ${activeSkin.primary}, ${activeSkin.secondary})` }}
          >
            <Gamepad2 className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                AsiaFlix Prime Game Zone
              </h2>
              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[9px] font-black uppercase">
                {rankTier}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-300 flex-wrap">
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setProfile(updateArcadePlayerName(nameDraft));
                    setEditingName(false);
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={18}
                    className="px-1.5 py-0.5 rounded bg-black/60 border border-white/25 text-white text-[10px] w-28"
                    autoFocus
                  />
                  <button type="submit" className="text-emerald-300 cursor-pointer">Save</button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => { setNameDraft(profile.playerName); setEditingName(true); }}
                  className="hover:text-white underline decoration-dotted cursor-pointer truncate max-w-[115px]"
                >
                  {profile.playerName}
                </button>
              )}
              <span className="text-cyan-300">Lv.{lvlInfo.level}</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300">
                <Coins className="w-3 h-3" /> {profile.coins}
              </span>
              <span className="inline-flex items-center gap-0.5 text-fuchsia-300">
                <Gem className="w-3 h-3" /> {profile.gems}
              </span>
              <span className="inline-flex items-center gap-0.5 text-orange-400">
                <Flame className="w-3 h-3" /> {profile.winStreak}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const res = claimDailyHubReward();
              setProfile(res.profile);
              showToast(res.message);
            }}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black inline-flex items-center gap-1.5 border cursor-pointer ${
              dailyClaimedToday
                ? 'bg-white/5 text-zinc-400 border-white/10'
                : 'bg-gradient-to-r from-amber-400 to-orange-500 text-black border-amber-200'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            {dailyClaimedToday ? 'Claimed' : 'Daily Rewards'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Game Zone"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Primary Launcher Tabs */}
      <nav className="shrink-0 px-3 sm:px-6 py-2 border-b border-white/10 bg-[#070a14] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {([
          { id: 'offline', label: 'Offline Games', icon: Zap },
          { id: 'online', label: 'Online Games', icon: Globe },
          { id: 'missions', label: 'Missions', icon: Target },
          { id: 'leaderboard', label: 'Rankings', icon: Trophy },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#ff1e56] via-violet-600 to-cyan-500 text-white border-white/30 shadow'
                  : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/[0.12]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Body */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 max-w-[1080px] w-full mx-auto space-y-4">
        {toast && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* OFFLINE GAMES TAB */}
        {section === 'offline' && offlineGame === 'hub' && (
          <div className="space-y-4">
            {/* Flagship Featured Banner: AsiaFlix PrimeX */}
            <div className="relative overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-r from-[#1a0d24] via-[#0c1a33] to-[#26110d] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xl">
              <div className="space-y-1.5 max-w-xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                  <Shield className="w-3 h-3" /> Flagship 3D Tactical Shooter
                </div>
                <h3 className="text-2xl sm:text-3xl font-black tracking-wider bg-gradient-to-r from-white via-cyan-200 to-amber-300 bg-clip-text text-transparent">
                  AsiaFlix PrimeX
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Offline Battle Royale (24–30 combatants) & 4v4 Clash Arena vs Smart AI Bots. 10+ Heroes, 3D Vehicles, Holo Shield Walls, Evo Weapons, Pets & Prime Royale Spin — 100% free Coins & Gems.
                </p>
              </div>
              <div className="flex sm:flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerArcadeHaptic(28);
                    setPrimeXLaunch({ active: true, online: false, mode: 'br' });
                  }}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-black text-xs sm:text-sm font-black uppercase tracking-widest cursor-pointer shadow-lg hover:brightness-110"
                >
                  Launch 3D Lobby
                </button>
                <button
                  type="button"
                  onClick={() => setPrimeXLaunch({ active: true, online: false, mode: 'clash' })}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-black cursor-pointer"
                >
                  4v4 Clash Arena
                </button>
              </div>
            </div>

            {/* 4 Classic Offline Games */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {([
                { id: 'ludo', title: 'AsiaFlix Prime Ludo', desc: '15×15 board, safe stars, captures, Solo/Duo/Squad & board themes.', tag: 'Board', grad: 'from-rose-600/25 to-violet-700/25' },
                { id: 'nitro', title: 'AsiaFlix Prime Nitro', desc: '60fps highway racer with Nitro flames & unlockable supercars.', tag: 'Racer', grad: 'from-cyan-600/25 to-blue-700/25' },
                { id: 'strike', title: 'AsiaFlix Prime Strike', desc: '2D/2.5D martial-arts arena fighter. Solo vs AI & 2P local Bo3.', tag: 'Fighter', grad: 'from-fuchsia-600/25 to-rose-700/25' },
                { id: 'trivia', title: 'AsiaFlix Prime Trivia', desc: 'K-Drama, C-Drama & Anime rapid-fire quiz with streak XP & Coins.', tag: 'Quiz', grad: 'from-amber-600/25 to-red-700/25' },
              ] as const).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    if (g.id === 'trivia') resetQuiz();
                    setOfflineGame(g.id);
                    triggerArcadeHaptic(15);
                  }}
                  className={`text-left p-4 rounded-2xl bg-gradient-to-br ${g.grad} border border-white/15 hover:border-white/40 transition-all cursor-pointer flex flex-col justify-between gap-3 group`}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-black/40 border border-white/15 text-[9px] font-black uppercase text-cyan-200">
                      {g.tag}
                    </span>
                    <span className="text-[11px] font-black text-white group-hover:translate-x-1 transition-transform">
                      Play →
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-white">{g.title}</h4>
                    <p className="text-[11px] text-zinc-300 mt-0.5 leading-snug">{g.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {section === 'offline' && offlineGame !== 'hub' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOfflineGame('hub')}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              >
                ← Back to Offline Games
              </button>
              {offlineGame === 'ludo' && (
                <div className="flex items-center gap-1">
                  {(['solo', 'duo', 'squad'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLudoMode(m)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                        ludoMode === m ? 'bg-[#ff1e56] text-white' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {m === 'solo' ? 'Solo AI' : m === 'duo' ? 'Duo 2P' : 'Squad 4P'}
                    </button>
                  ))}
                </div>
              )}
              {offlineGame === 'strike' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStrikeTwoPlayer(false)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      !strikeTwoPlayer ? 'bg-[#ff1e56] text-white' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrikeTwoPlayer(true)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      strikeTwoPlayer ? 'bg-cyan-500 text-black' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    2P Local
                  </button>
                </div>
              )}
            </div>

            {offlineGame === 'ludo' && (
              <AsiaFlixPrimeLudo
                profile={profile}
                onProfileChange={setProfile}
                mode={ludoMode}
                onFinish={(r) => handleFinishMatch(`AsiaFlix Prime Ludo (${ludoMode})`, r)}
                onToast={showToast}
              />
            )}
            {offlineGame === 'nitro' && (
              <AsiaFlixPrimeNitro
                profile={profile}
                onProfileChange={setProfile}
                onFinish={(r) => handleFinishMatch('AsiaFlix Prime Nitro', r)}
                onToast={showToast}
              />
            )}
            {offlineGame === 'strike' && (
              <AsiaFlixPrimeStrike
                twoPlayerLocal={strikeTwoPlayer}
                skinPrimary={activeSkin.primary}
                onFinish={(r) => handleFinishMatch('AsiaFlix Prime Strike', r)}
              />
            )}
            {offlineGame === 'trivia' && (
              <div className="max-w-lg mx-auto p-5 rounded-2xl bg-white/[0.05] border border-white/15 space-y-4">
                {!quizDone ? (
                  <>
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="text-cyan-300">Q{quizIdx + 1}/{quizQuestions.length} • {quizQuestions[quizIdx].tag}</span>
                      <span className="text-amber-300">{quizTimeLeft}s</span>
                      <span className="text-emerald-300">{quizScore} pts</span>
                    </div>
                    <h4 className="text-base sm:text-lg font-black text-white leading-snug">{quizQuestions[quizIdx].q}</h4>
                    <div className="grid grid-cols-1 gap-2">
                      {quizQuestions[quizIdx].options.map((opt) => {
                        const isPicked = quizPicked === opt;
                        const isRight = opt === quizQuestions[quizIdx].answer;
                        const cls =
                          quizPicked !== null
                            ? isRight
                              ? 'bg-emerald-500/30 border-emerald-400 text-white'
                              : isPicked
                              ? 'bg-red-500/30 border-red-400 text-white'
                              : 'bg-white/[0.04] border-white/10 text-zinc-400'
                            : 'bg-white/[0.07] hover:bg-white/[0.15] border-white/15 text-white';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleQuizPick(opt)}
                            className={`text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="text-center space-y-3 py-4">
                    <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
                    <h4 className="text-xl font-black text-white">AsiaFlix Prime Trivia Complete!</h4>
                    <p className="text-sm font-bold text-cyan-300">Final Score: {quizScore} pts</p>
                    <button
                      type="button"
                      onClick={resetQuiz}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] to-violet-600 text-white text-xs font-black cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" /> Play Again
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONLINE GAMES TAB */}
        {section === 'online' && (
          <div className="space-y-4">
            {!isOnlineNet && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  No Internet? Switch to Offline Games
                </span>
                <button
                  type="button"
                  onClick={() => setSection('offline')}
                  className="px-3 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-black cursor-pointer"
                >
                  Open Offline
                </button>
              </div>
            )}

            {!activeRoomCode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 space-y-3">
                  <h3 className="text-base font-black text-white">Choose Online Arena</h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'primex', label: 'AsiaFlix PrimeX' },
                      { id: 'ludo', label: 'Prime Ludo Online' },
                      { id: 'strike', label: 'Prime Strike Online' },
                      { id: 'nitro', label: 'Prime Nitro Online' },
                    ] as const).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setOnlineGame(g.id)}
                        className={`px-3 py-2 rounded-xl text-[11px] font-black border cursor-pointer ${
                          onlineGame === g.id
                            ? 'bg-gradient-to-r from-[#ff1e56] to-cyan-500 text-white border-white/30'
                            : 'bg-white/[0.05] text-zinc-300 border-white/10'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!isOnlineNet}
                    onClick={() => connectRoom(createArcadeRoomCode())}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 disabled:opacity-45 text-white text-xs font-black cursor-pointer"
                  >
                    + Create Live Room Code
                  </button>
                  {onlineGame === 'primex' && (
                    <button
                      type="button"
                      onClick={() => setPrimeXLaunch({ active: true, online: true, mode: 'br' })}
                      className="w-full py-2 rounded-xl bg-amber-400 text-black text-xs font-black cursor-pointer"
                    >
                      Quick Match PrimeX Online (AI Backfill)
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 space-y-3">
                  <h3 className="text-base font-black text-white">Join Friend&apos;s Live Room</h3>
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().slice(0, 6))}
                    placeholder="ENTER CODE (e.g. AB4X9K)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/20 text-white text-sm font-mono font-black tracking-widest uppercase placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    disabled={!isOnlineNet || roomCodeInput.trim().length < 4}
                    onClick={() => connectRoom(roomCodeInput)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 disabled:opacity-45 text-black text-xs font-black cursor-pointer"
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white/[0.06] border border-white/15">
                  <div className="flex items-center gap-2">
                    <Wifi className={`w-4 h-4 ${roomStatus === 'SUBSCRIBED' ? 'text-emerald-400' : 'text-amber-400'}`} />
                    <span className="text-xs font-black text-white">Room:</span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-white/20 font-mono text-sm font-black text-cyan-300 tracking-widest">
                      {activeRoomCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeRoomCode).catch(() => {});
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1800);
                      }}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-zinc-300">
                      {presencePlayers.length} Live Player{presencePlayers.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={leaveRoom}
                      className="px-3 py-1 rounded-lg bg-red-500/25 border border-red-400/40 text-red-200 text-[10px] font-black cursor-pointer"
                    >
                      Leave
                    </button>
                  </div>
                </div>

                {onlineGame === 'primex' && (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/15 to-cyan-500/15 border border-amber-400/40 text-center space-y-3">
                    <h4 className="text-lg font-black text-white">AsiaFlix PrimeX Online Squad Lobby</h4>
                    <p className="text-xs text-zinc-300">
                      Room <span className="font-mono text-cyan-300">{activeRoomCode}</span> ready — AI bots backfill up to 24–30 combatants automatically!
                    </p>
                    <button
                      type="button"
                      onClick={() => setPrimeXLaunch({ active: true, online: true, mode: 'br' })}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-black text-sm font-black uppercase cursor-pointer"
                    >
                      Enter 3D Battle Royale
                    </button>
                  </div>
                )}

                {onlineGame === 'ludo' && (
                  <AsiaFlixPrimeLudo
                    profile={profile}
                    onProfileChange={setProfile}
                    mode={presencePlayers.length >= 3 ? 'squad' : 'duo'}
                    onFinish={(r) => handleFinishMatch('AsiaFlix Prime Ludo Online', r)}
                    onToast={showToast}
                    onlineSync={{
                      isHost: localSlotIndex === 0,
                      localSlot: localSlotIndex,
                      incomingState: incomingLudoState,
                      sendState: (state) => broadcastEvent('ludo', 'state', state),
                    }}
                  />
                )}
                {onlineGame === 'strike' && (
                  <AsiaFlixPrimeStrike
                    twoPlayerLocal={false}
                    skinPrimary={activeSkin.primary}
                    onFinish={(r) => handleFinishMatch('AsiaFlix Prime Strike Online', r)}
                    onlineSync={{
                      localSlot: (localSlotIndex % 2) as 0 | 1,
                      incomingAction: incomingStrikeAction,
                      sendAction: (action) => broadcastEvent('duel', 'action', { action }),
                    }}
                  />
                )}
                {onlineGame === 'nitro' && (
                  <div className="max-w-md mx-auto p-5 rounded-2xl bg-white/[0.05] border border-white/15 text-center space-y-3">
                    <h4 className="text-lg font-black text-white">AsiaFlix Prime Nitro Online</h4>
                    <p className="text-xs text-zinc-300">Tap Nitro turbo as fast as possible in 10 seconds!</p>
                    <div className="text-4xl font-black text-cyan-300 tabular-nums">{sprintClicks}</div>
                    {sprintTimeLeft > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSprintClicks((c) => c + 1);
                          triggerArcadeHaptic(8);
                        }}
                        className="w-full py-6 rounded-2xl bg-gradient-to-r from-[#ff1e56] to-amber-500 active:scale-95 text-white text-lg font-black cursor-pointer"
                      >
                        NITRO TAP! ({sprintTimeLeft}s)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSprintClicks(0);
                          setSprintTimeLeft(10);
                          broadcastEvent('sprint', 'start', {});
                        }}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-black cursor-pointer"
                      >
                        Start Live Speed Sprint
                      </button>
                    )}
                    {Object.keys(sprintScores).length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1 text-xs">
                        {Object.entries(sprintScores).map(([id, s]) => (
                          <div key={id} className="flex justify-between text-zinc-200 font-bold">
                            <span>{s.name}</span>
                            <span className="text-amber-300">{s.score} taps</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MISSIONS TAB */}
        {section === 'missions' && (
          <div className="space-y-2.5 max-w-xl mx-auto">
            {profile.dailyMissions.map((m) => {
              const ready = m.progress >= m.target && !m.claimed;
              return (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <h4 className="text-sm font-black text-white truncate">{m.label}</h4>
                    <p className="text-[11px] font-bold text-zinc-400">
                      {m.progress}/{m.target} • +{m.rewardXp} XP, +{m.rewardCoins} Coins, +{m.rewardGems || 5} Gems
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => {
                      setProfile(claimArcadeMission(m.id));
                      showToast(`Claimed +${m.rewardCoins} Coins & +${m.rewardGems || 5} Gems!`);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 cursor-pointer ${
                      m.claimed
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : ready
                        ? 'bg-amber-400 text-black'
                        : 'bg-white/10 text-zinc-400 disabled:opacity-50'
                    }`}
                  >
                    {m.claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* LEADERBOARD TAB */}
        {section === 'leaderboard' && (
          <div className="max-w-2xl mx-auto space-y-2">
            {combinedLeaderboard.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 text-center text-sm text-zinc-400 font-bold">
                Play any AsiaFlix Prime game to claim #1 on the Rankings!
              </div>
            ) : (
              combinedLeaderboard.map((e, idx) => (
                <div
                  key={e.id}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-between gap-2 text-xs font-bold"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-black text-amber-300">#{idx + 1}</span>
                    <span className="text-white truncate">{e.name}</span>
                    <span className="text-[10px] text-zinc-400 hidden sm:inline">• {e.game}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[9.5px]">
                      {e.rank} Lv.{e.level}
                    </span>
                    <span className="text-cyan-300 font-black tabular-nums">{e.score}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
};
