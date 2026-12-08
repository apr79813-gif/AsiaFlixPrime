import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Send,
  Plus,
  History,
  Trash2,
  Copy,
  Check,
  Sparkles,
  MessageCircle,
  X,
} from 'lucide-react';
import { DramaItem, VipProfile } from '../types/drama';

export interface NovaChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export interface NovaChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: NovaChatMessage[];
}

interface NovaBoyAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  showOnlineDot?: boolean;
  className?: string;
}

export const NovaBoyAvatar: React.FC<NovaBoyAvatarProps> = ({
  size = 'md',
  showOnlineDot = true,
  className = '',
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
      ? 'w-20 h-20'
      : 'w-11 h-11';
  const dotClasses =
    size === 'sm'
      ? 'w-2.5 h-2.5 right-0 bottom-0'
      : size === 'lg'
      ? 'w-4 h-4 right-1 bottom-1'
      : 'w-3 h-3 right-0.5 bottom-0.5';

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeClasses} ${className}`}>
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full rounded-full shadow-[0_0_24px_rgba(168,85,247,0.45)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="novaBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1b1438" />
            <stop offset="55%" stopColor="#2e1649" />
            <stop offset="100%" stopColor="#461332" />
          </linearGradient>
          <linearGradient id="novaHoodieGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#e50914" />
          </linearGradient>
          <linearGradient id="novaHairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1e1b2e" />
            <stop offset="100%" stopColor="#0f0d1a" />
          </linearGradient>
          <linearGradient id="novaHeadphoneGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ff3b7a" />
            <stop offset="100%" stopColor="#9333ea" />
          </linearGradient>
        </defs>

        {/* Ambient Backdrop */}
        <circle cx="60" cy="60" r="58" fill="url(#novaBgGrad)" />
        <circle cx="32" cy="28" r="2.2" fill="#f9a8d4" opacity="0.85" />
        <circle cx="92" cy="30" r="1.8" fill="#c4b5fd" opacity="0.85" />
        <circle cx="88" cy="78" r="1.6" fill="#fda4af" opacity="0.7" />

        {/* Cozy Hoodie Shoulders */}
        <path
          d="M22 114 C25 89, 41 82, 60 82 C79 82, 95 89, 98 114 Z"
          fill="url(#novaHoodieGrad)"
        />
        <path
          d="M44 84 Q60 95 76 84"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.28"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Neck */}
        <rect x="52" y="72" width="16" height="14" rx="7" fill="#f7c9ad" />
        <path d="M52 76 Q60 80 68 76" fill="#eab08f" opacity="0.55" />

        {/* Back Hair Volume */}
        <ellipse cx="60" cy="49" rx="30" ry="30" fill="url(#novaHairGrad)" />

        {/* Cute Headphones Arch */}
        <path
          d="M26 53 C26 26, 94 26, 94 53"
          fill="none"
          stroke="url(#novaHeadphoneGrad)"
          strokeWidth="5.5"
          strokeLinecap="round"
        />

        {/* Ears & Headphone Cups */}
        <circle cx="33" cy="57" r="6" fill="#f7c9ad" />
        <circle cx="87" cy="57" r="6" fill="#f7c9ad" />
        <rect x="23" y="47" width="10" height="20" rx="5" fill="url(#novaHeadphoneGrad)" />
        <rect x="87" y="47" width="10" height="20" rx="5" fill="url(#novaHeadphoneGrad)" />
        <rect x="25" y="51" width="3" height="12" rx="1.5" fill="#ffffff" opacity="0.4" />
        <rect x="92" y="51" width="3" height="12" rx="1.5" fill="#ffffff" opacity="0.4" />

        {/* Face */}
        <path
          d="M35 48 C35 32, 85 32, 85 48 C85 68, 74 79, 60 79 C46 79, 35 68, 35 48 Z"
          fill="#ffe0ca"
        />

        {/* Soft Cheek Blush */}
        <ellipse cx="43.5" cy="61" rx="5" ry="2.8" fill="#ff7b9c" opacity="0.38" />
        <ellipse cx="76.5" cy="61" rx="5" ry="2.8" fill="#ff7b9c" opacity="0.38" />

        {/* Expressive Sparkling Eyes */}
        <g>
          <ellipse cx="48" cy="54" rx="4.6" ry="5.4" fill="#181326" />
          <circle cx="46.4" cy="52" r="1.8" fill="#ffffff" />
          <circle cx="49.7" cy="56.2" r="0.9" fill="#f9a8d4" />

          <ellipse cx="72" cy="54" rx="4.6" ry="5.4" fill="#181326" />
          <circle cx="70.4" cy="52" r="1.8" fill="#ffffff" />
          <circle cx="73.7" cy="56.2" r="0.9" fill="#f9a8d4" />
        </g>

        {/* Friendly Eyebrows */}
        <path d="M43 45.5 Q48 43 53 45" fill="none" stroke="#2c2543" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M67 45 Q72 43 77 45.5" fill="none" stroke="#2c2543" strokeWidth="2.1" strokeLinecap="round" />

        {/* Cute Nose & Warm Smile */}
        <path d="M59 58.5 Q60 60.5 61 58.5" fill="none" stroke="#d99a7e" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M52.5 64.5 Q60 71.5 67.5 64.5"
          fill="none"
          stroke="#b84a5b"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Stylish Anime Fringe Bangs */}
        <path
          d="M31 48 C31 25, 89 25, 89 48 C86 38, 79 34, 73 43 C70 34, 63 32, 58 44 C54 33, 46 34, 42 44 C38 37, 34 40, 31 48 Z"
          fill="url(#novaHairGrad)"
        />
        {/* Subtle Hair Highlight */}
        <path
          d="M44 33 Q58 27 74 33"
          fill="none"
          stroke="#a855f7"
          strokeOpacity="0.45"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>

      {showOnlineDot && (
        <span
          className={`absolute ${dotClasses} rounded-full bg-emerald-400 border-2 border-[#0c0d16] shadow-[0_0_8px_rgba(52,211,153,0.9)]`}
        />
      )}
    </div>
  );
};

const NOVA_STARTER_PROMPTS = [
  '😂 Koi mast joke sunao',
  '🎬 Aaj kaunsa K-Drama dekhu?',
  '💬 Chalo normal baatein karte hain',
  '🔥 Best Hindi Dubbed thriller batao',
] as const;

function getChatStorageKey(profileId?: string | null): string {
  const safeId = (profileId || 'guest').trim() || 'guest';
  return `asiaflix_ai_chats_v1_${safeId}`;
}

function loadChatThreads(profileId?: string | null): NovaChatThread[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getChatStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

function saveChatThreads(profileId: string | null | undefined, threads: NovaChatThread[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getChatStorageKey(profileId), JSON.stringify(threads.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

function createEmptyThread(): NovaChatThread {
  const now = Date.now();
  return {
    id: `nova_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New Chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function renderFormattedParagraph(line: string, keyPrefix: string): React.ReactNode {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <React.Fragment key={keyPrefix}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={`${keyPrefix}-b-${idx}`} className="font-black text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
      })}
    </React.Fragment>
  );
}

interface AsiaFlixAiChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  vipProfile: VipProfile | null;
  dramas: DramaItem[];
}

export const AsiaFlixAiChatModal: React.FC<AsiaFlixAiChatModalProps> = ({
  isOpen,
  onClose,
  vipProfile,
  dramas,
}) => {
  const userIdKey = vipProfile?.id || 'guest';
  const firstName = useMemo(() => {
    const raw = (vipProfile?.name || vipProfile?.username || '').trim();
    if (!raw) return 'Dost';
    return raw.split(/\s+/)[0] || 'Dost';
  }, [vipProfile?.name, vipProfile?.username]);

  const catalogTitles = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const d of dramas) {
      const title = (d.title || '').trim();
      if (!title || seen.has(title)) continue;
      seen.add(title);
      list.push(title);
      if (list.length >= 40) break;
    }
    return list;
  }, [dramas]);

  const [threads, setThreads] = useState<NovaChatThread[]>(() => {
    const existing = loadChatThreads(userIdKey);
    return existing.length > 0 ? existing : [createEmptyThread()];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const existing = loadChatThreads(userIdKey);
    return existing[0]?.id || '';
  });
  const [inputText, setInputText] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const loadedUserKeyRef = useRef<string>(userIdKey);

  // Reload per-user history cleanly if VIP profile changes
  useEffect(() => {
    if (loadedUserKeyRef.current === userIdKey) return;
    loadedUserKeyRef.current = userIdKey;
    const loaded = loadChatThreads(userIdKey);
    const initial = loaded.length > 0 ? loaded : [createEmptyThread()];
    setThreads(initial);
    setActiveThreadId(initial[0].id);
    setIsHistoryOpen(false);
    setInputText('');
  }, [userIdKey]);

  // Persist non-empty threads + keep active thread valid
  useEffect(() => {
    if (threads.length === 0) {
      const fresh = createEmptyThread();
      setThreads([fresh]);
      setActiveThreadId(fresh.id);
      return;
    }
    if (!threads.some((t) => t.id === activeThreadId)) {
      setActiveThreadId(threads[0].id);
    }
    const nonEmpty = threads.filter((t) => t.messages.length > 0);
    saveChatThreads(userIdKey, nonEmpty);
  }, [threads, activeThreadId, userIdKey]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, activeThread?.messages.length, isTyping]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleNewChat = () => {
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setActiveThreadId(existingEmpty.id);
      setIsHistoryOpen(false);
      window.setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }
    const fresh = createEmptyThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setIsHistoryOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleDeleteThread = (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) => {
      const filtered = prev.filter((t) => t.id !== threadId);
      if (filtered.length === 0) {
        const fresh = createEmptyThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === threadId) {
        setActiveThreadId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleClearAllHistory = () => {
    const fresh = createEmptyThread();
    setThreads([fresh]);
    setActiveThreadId(fresh.id);
    saveChatThreads(userIdKey, []);
    setIsHistoryOpen(false);
  };

  const handleCopyMessage = async (msg: NovaChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    if (!raw || isTyping || !activeThread) return;

    const targetThreadId = activeThread.id;
    const userMsg: NovaChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: raw,
      createdAt: Date.now(),
    };

    const nextMessages = [...activeThread.messages, userMsg];
    const derivedTitle =
      activeThread.messages.length === 0
        ? raw.length > 36
          ? `${raw.slice(0, 34).trim()}...`
          : raw
        : activeThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              title: derivedTitle,
              updatedAt: Date.now(),
              messages: nextMessages,
            }
          : t
      )
    );
    if (!overrideText) setInputText('');
    setIsTyping(true);

    let replyText = '';
    try {
      const resp = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          userName: firstName,
          catalogTitles,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { reply?: string };
        replyText = (data.reply || '').trim();
      }
    } catch {
      // Fallback handled cleanly below
    }

    if (!replyText) {
      replyText = `Hey ${firstName}! 😊 Abhi thoda network slow lag raha hai, par main yahin hoon! Bolo, koi mast joke sunna hai ya kisi K-Drama ki baat karein?`;
    }

    const assistantMsg: NovaChatMessage = {
      id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      text: replyText,
      createdAt: Date.now(),
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              updatedAt: Date.now(),
              messages: [...t.messages, assistantMsg],
            }
          : t
      )
    );
    setIsTyping(false);
  };

  const savedHistoryThreads = threads.filter((t) => t.messages.length > 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[99985] bg-[#07070e] text-white flex flex-col overflow-hidden select-text"
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Nova AI Friend"
    >
      {/* Subtle Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-purple-600/15 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#e50914]/15 blur-3xl" />
      </div>

      {/* Top Glass Header */}
      <header className="relative z-20 shrink-0 bg-[#0d0e1a]/90 backdrop-blur-xl border-b border-white/10 px-3 sm:px-5 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-bold text-zinc-100 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              aria-label="Back to App"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <NovaBoyAvatar size="md" showOnlineDot />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-black tracking-tight bg-gradient-to-r from-white via-pink-200 to-purple-300 bg-clip-text text-transparent truncate">
                  AsiaFlix Nova
                </h2>
                <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/35 text-[9px] font-black uppercase tracking-wider text-purple-200 shrink-0">
                  AI
                </span>
              </div>
              <p className="text-[11px] text-emerald-300/90 font-semibold truncate flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                <span>Your Personal AI Friend • Online</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isHistoryOpen
                  ? 'bg-purple-600/30 border-purple-400/60 text-white'
                  : 'bg-white/[0.06] hover:bg-white/15 border-white/10 text-zinc-200'
              }`}
              title="Chats History"
            >
              <History className="w-3.5 h-3.5 text-purple-300" />
              <span className="hidden sm:inline">History</span>
              {savedHistoryThreads.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[10px] font-black text-zinc-200">
                  {savedHistoryThreads.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-gradient-to-r from-[#e50914] to-purple-600 hover:brightness-110 text-white text-xs font-black flex items-center gap-1.5 shadow-[0_0_18px_rgba(229,9,20,0.35)] cursor-pointer transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace with Optional History Drawer */}
      <div className="relative z-10 flex-1 min-h-0 flex max-w-4xl w-full mx-auto overflow-hidden">
        {/* Per-User Chats History Drawer / Overlay */}
        {isHistoryOpen && (
          <aside className="absolute inset-y-0 left-0 z-30 w-72 sm:w-80 bg-[#0d0e1a]/95 backdrop-blur-2xl border-r border-white/10 flex flex-col shadow-[12px_0_40px_rgba(0,0,0,0.8)] animate-fade-in">
            <div className="p-3.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-purple-300" />
                <span className="text-xs font-black uppercase tracking-wider text-zinc-200">
                  Your Saved Chats
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {savedHistoryThreads.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllHistory}
                    className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/30 border border-red-400/30 text-[10px] font-bold text-red-200 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300 flex items-center justify-center cursor-pointer"
                  aria-label="Close History"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-1.5">
              {threads.map((thread) => {
                const isActive = thread.id === activeThread?.id;
                const count = thread.messages.length;
                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      setActiveThreadId(thread.id);
                      setIsHistoryOpen(false);
                    }}
                    className={`group rounded-xl p-2.5 border flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-[#e50914]/20 to-purple-600/20 border-purple-400/50 text-white'
                        : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/5 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{thread.title}</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {count === 0 ? 'Fresh conversation' : `${count} messages`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(thread.id, e)}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/30 text-zinc-400 hover:text-red-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      title="Delete Chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Active Conversation Canvas */}
        <div
          className="flex-1 flex flex-col min-w-0 overflow-hidden"
          onClick={() => {
            if (isHistoryOpen) setIsHistoryOpen(false);
          }}
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4 space-y-4">
            {(!activeThread || activeThread.messages.length === 0) ? (
              <div className="min-h-full flex flex-col items-center justify-center text-center py-6 px-2">
                <div className="relative mb-4">
                  <div className="absolute -inset-2 rounded-full bg-gradient-to-tr from-[#e50914]/45 via-purple-500/45 to-pink-500/45 blur-xl" />
                  <NovaBoyAvatar size="lg" showOnlineDot />
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-[11px] font-bold text-purple-200 mb-3">
                  <Sparkles className="w-3.5 h-3.5 text-pink-300" />
                  <span>Private Personal AI Companion</span>
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Hey {firstName}! Main hoon AsiaFlix Nova 😊
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 max-w-md mt-2 leading-relaxed">
                  Mujhse normal baatein karo, koi mast joke suno, mood fresh karo, ya aaj ke liye best K-Drama / C-Drama puchho!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg mt-6">
                  {NOVA_STARTER_PROMPTS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void handleSendMessage(chip)}
                      className="text-left px-4 py-3 rounded-2xl bg-white/[0.05] hover:bg-gradient-to-r hover:from-[#e50914]/20 hover:to-purple-600/20 border border-white/10 hover:border-purple-400/50 text-xs sm:text-sm font-bold text-zinc-100 transition-all cursor-pointer shadow-sm"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeThread.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const paragraphs = msg.text.split(/\n+/);
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && <NovaBoyAvatar size="sm" showOnlineDot={false} className="mb-1" />}

                      <div
                        className={`max-w-[84%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed relative group ${
                          isUser
                            ? 'bg-gradient-to-br from-[#e50914] to-purple-600 text-white rounded-br-md shadow-[0_6px_22px_rgba(229,9,20,0.28)]'
                            : 'bg-white/[0.07] border border-white/10 text-zinc-100 rounded-bl-md backdrop-blur-md'
                        }`}
                      >
                        <div className="space-y-2 whitespace-pre-wrap break-words">
                          {paragraphs.map((line, pIdx) => (
                            <p key={`${msg.id}-p-${pIdx}`}>
                              {renderFormattedParagraph(line, `${msg.id}-${pIdx}`)}
                            </p>
                          ))}
                        </div>

                        {!isUser && (
                          <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-semibold text-zinc-400">
                              AsiaFlix Nova
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[10px] font-bold text-zinc-300 hover:text-white cursor-pointer transition-colors"
                              title="Copy reply"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-300">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {isTyping && (
                  <div className="flex items-end gap-2.5 justify-start">
                    <NovaBoyAvatar size="sm" showOnlineDot={false} />
                    <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-white/[0.07] border border-white/10 text-xs text-purple-200 font-semibold flex items-center gap-2">
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-bounce [animation-delay:240ms]" />
                      </span>
                      <span>Nova is typing...</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Sticky Bottom Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="shrink-0 bg-[#0d0e1a]/95 backdrop-blur-xl border-t border-white/10 px-3 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center gap-2 bg-white/[0.06] border border-white/15 focus-within:border-purple-400/70 rounded-2xl px-3.5 py-2 transition-colors">
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder={`Baat karo Nova se, ${firstName}...`}
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none min-w-0"
                disabled={isTyping}
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isTyping}
                className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#e50914] to-purple-600 hover:brightness-110 disabled:opacity-40 text-white text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer transition-all"
                aria-label="Send Message"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};
