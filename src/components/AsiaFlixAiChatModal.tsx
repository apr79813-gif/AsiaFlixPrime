import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Send,
  Plus,
  Menu,
  History,
  Trash2,
  Copy,
  Check,
  X,
  ChevronUp,
  Image as ImageIcon,
  Wand2,
  Download,
  BookOpen,
  Code2,
  PenTool,
  Film,
  Gamepad2,
  MessageSquare,
  ShieldCheck,
  Brain,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { DramaItem, VipProfile } from '../types/drama';
import { getTransparentOfficialLogoDataUrl, OFFICIAL_WATERMARK_LOGO_URL } from './AnimatedChannelLogo';
import novaBoyAvatarImg from '../assets/images/nova_boy_avatar_1796789040999.jpg';
import novaBoyWelcomeImg from '../assets/images/nova_boy_welcome_1796789040453.jpg';

export type NovaMode = 'auto' | 'everyday' | 'study' | 'code' | 'creative';
export type NovaThinkingLevel = 'low' | 'medium' | 'high';

export interface NovaChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  attachedImageDataUrl?: string;
  generatedImageDataUrl?: string;
  modeUsed?: NovaMode;
  thinkingUsed?: NovaThinkingLevel;
}

export interface NovaChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: NovaChatMessage[];
}

interface NovaDailyQuota {
  highUsed: number;
  mediumUsed: number;
}

const HIGH_THINKING_DAILY_LIMIT = 6;
const MEDIUM_THINKING_DAILY_LIMIT = 10;

const NOVA_MODE_OPTIONS: Array<{
  id: NovaMode;
  label: string;
  subtitle: string;
  placeholder: string;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    subtitle: 'Smart adaptive all-rounder',
    placeholder: 'Ask Nova anything...',
  },
  {
    id: 'everyday',
    label: 'Everyday',
    subtitle: 'Natural chat, life & gaming',
    placeholder: 'Chat naturally, ask daily advice, or gaming tips...',
  },
  {
    id: 'study',
    label: 'Study Pro',
    subtitle: 'BSEB, CBSE, ICSE & NCERT solver',
    placeholder: 'Ask any BSEB, CBSE, ICSE or NCERT Class 6-12 question...',
  },
  {
    id: 'code',
    label: 'Code & Tech',
    subtitle: 'Programming, SQL & debugging',
    placeholder: 'Paste code, error trace, or ask any tech question...',
  },
  {
    id: 'creative',
    label: 'Creative Studio',
    subtitle: 'Writing, rewriting & editing',
    placeholder: 'Rewrite text, change tone, draft essays or scripts...',
  },
];

const NOVA_THINKING_OPTIONS: Array<{
  id: NovaThinkingLevel;
  label: string;
  desc: string;
}> = [
  { id: 'low', label: 'Low', desc: 'Fast & crisp' },
  { id: 'medium', label: 'Medium', desc: 'Balanced depth' },
  { id: 'high', label: 'High', desc: 'Deep step-by-step check' },
];

const STRICT_EXPLICIT_CLIENT_REGEX =
  /\b(porn|porno|pornography|hentai|nsfw|xxx|nude|naked|nudity|strip|stripping|erotic|erotica|fetish|bdsm|lingerie|bikini|cleavage|topless|bottomless|boobs|breasts|nipples|genitals|penis|vagina|pussy|dick|cock|asshole|buttocks|orgasm|masturbat|intercourse|sex|sexual|seductive|sensual|gore|behead|dismember|mutilat|suicide|self[- ]?harm|bloodbath|torture|terrorist|bomb\s+making)\b/i;

const EXPLICIT_IMAGE_GEN_INTENT_REGEX =
  /^(?:please\s+|can\s+you\s+|nova\s+|hey\s+nova\s+)?(?:generate|create|draw|make|sketch|paint|render|illustrate|design)\s+(?:an?\s+)?(?:image|picture|photo|artwork|illustration|diagram|sketch|wallpaper|poster|drawing)\b/i;

function getLocalYyyyMmDd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getQuotaStorageKey(profileId?: string | null, dateKey?: string): string {
  const safeId = (profileId || 'guest').trim() || 'guest';
  return `asiaflix_nova_quota_${safeId}_${dateKey || getLocalYyyyMmDd()}`;
}

function loadDailyQuota(profileId?: string | null): NovaDailyQuota {
  if (typeof window === 'undefined') return { highUsed: 0, mediumUsed: 0 };
  try {
    const raw = localStorage.getItem(getQuotaStorageKey(profileId));
    if (!raw) return { highUsed: 0, mediumUsed: 0 };
    const parsed = JSON.parse(raw) as Partial<NovaDailyQuota>;
    return {
      highUsed: Math.max(0, Number(parsed.highUsed) || 0),
      mediumUsed: Math.max(0, Number(parsed.mediumUsed) || 0),
    };
  } catch {
    return { highUsed: 0, mediumUsed: 0 };
  }
}

function saveDailyQuota(profileId: string | null | undefined, quota: NovaDailyQuota): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getQuotaStorageKey(profileId), JSON.stringify(quota));
  } catch {
    // ignore storage errors
  }
}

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
    // Strip heavy uploaded image data URLs cleanly if localStorage gets tight
    const lightweight = threads.slice(0, 40).map((t) => ({
      ...t,
      messages: t.messages.slice(-40).map((m) => ({
        ...m,
        attachedImageDataUrl:
          m.attachedImageDataUrl && m.attachedImageDataUrl.length < 180_000
            ? m.attachedImageDataUrl
            : undefined,
        generatedImageDataUrl:
          m.generatedImageDataUrl && m.generatedImageDataUrl.length < 320_000
            ? m.generatedImageDataUrl
            : undefined,
      })),
    }));
    localStorage.setItem(getChatStorageKey(profileId), JSON.stringify(lightweight));
  } catch {
    try {
      const textOnly = threads.slice(0, 25).map((t) => ({
        ...t,
        messages: t.messages.slice(-25).map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          createdAt: m.createdAt,
          modeUsed: m.modeUsed,
          thinkingUsed: m.thinkingUsed,
        })),
      }));
      localStorage.setItem(getChatStorageKey(profileId), JSON.stringify(textOnly));
    } catch {
      // ignore storage quota errors
    }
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

async function compressImageFileToPayload(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const maxDim = 1280;
        let w = img.naturalWidth || img.width || 512;
        let h = img.naturalHeight || img.height || 512;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const commaIdx = rawUrl.indexOf(',');
          resolve({
            dataUrl: rawUrl,
            base64: commaIdx >= 0 ? rawUrl.slice(commaIdx + 1) : rawUrl,
            mimeType: file.type || 'image/jpeg',
          });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.84);
        const commaIdx = compressedUrl.indexOf(',');
        resolve({
          dataUrl: compressedUrl,
          base64: commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl,
          mimeType: 'image/jpeg',
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function stampAsiaFlixCornerWatermark(baseImageDataUrl: string): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return baseImageDataUrl;
  try {
    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image load error'));
        img.src = src;
      });

    const baseImg = await loadImg(baseImageDataUrl);
    const w = baseImg.naturalWidth || baseImg.width || 1024;
    const h = baseImg.naturalHeight || baseImg.height || 1024;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return baseImageDataUrl;

    ctx.drawImage(baseImg, 0, 0, w, h);

    let logoSrc = '';
    try {
      logoSrc = await getTransparentOfficialLogoDataUrl(OFFICIAL_WATERMARK_LOGO_URL);
    } catch {
      logoSrc = OFFICIAL_WATERMARK_LOGO_URL;
    }

    try {
      const logoImg = await loadImg(logoSrc);
      const targetSize = Math.max(22, Math.min(34, Math.round(Math.min(w, h) * 0.036)));
      const aspect = (logoImg.naturalWidth || 1) / Math.max(1, logoImg.naturalHeight || 1);
      const drawW = aspect >= 1 ? targetSize : Math.round(targetSize * aspect);
      const drawH = aspect >= 1 ? Math.round(targetSize / aspect) : targetSize;
      const margin = 10;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.drawImage(logoImg, w - drawW - margin, h - drawH - margin, drawW, drawH);
      ctx.restore();
    } catch {
      // Skip logo if unreachable, return clean generated image
    }

    return canvas.toDataURL('image/png');
  } catch {
    return baseImageDataUrl;
  }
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
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClasses =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-20 h-20' : 'w-11 h-11';
  const dotClasses =
    size === 'sm'
      ? 'w-2.5 h-2.5 right-0 bottom-0'
      : size === 'lg'
        ? 'w-4 h-4 right-1 bottom-1'
        : 'w-3 h-3 right-0 bottom-0';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 rounded-full ${sizeClasses} ${className}`}
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-[#141722] border border-white/15 shadow-md flex items-center justify-center">
        {!imgFailed ? (
          <img
            src={novaBoyAvatarImg}
            alt="AsiaFlix Nova AI"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-top scale-[1.06] select-none"
          />
        ) : (
          <span className="text-xs font-black text-zinc-200 tracking-tight">AI</span>
        )}
      </div>
      {showOnlineDot && (
        <span
          className={`absolute ${dotClasses} rounded-full bg-emerald-400 border-2 border-[#0B0D14]`}
        />
      )}
    </div>
  );
};

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return (
    <>
      {tokens.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={`${keyPrefix}-c-${idx}`}
              className="px-1.5 py-0.5 rounded-md bg-[#0B0D14] border border-white/10 text-sky-300 font-mono text-[11px]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={`${keyPrefix}-i-${idx}`} className="italic text-zinc-200">
              {part.slice(1, -1)}
            </em>
          );
        }
        return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
      })}
    </>
  );
}

const NovaMarkdownRenderer: React.FC<{ text: string; msgId: string }> = ({ text, msgId }) => {
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);
  const segments = text.split(/(```[a-zA-Z0-9_-]*\n[\s\S]*?```)/g);

  const handleCopyCode = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeIdx(idx);
      window.setTimeout(() => setCopiedCodeIdx((prev) => (prev === idx ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-2.5 break-words">
      {segments.map((seg, sIdx) => {
        const fenceMatch = seg.match(/^```([a-zA-Z0-9_-]*)\n([\s\S]*?)```$/);
        if (fenceMatch) {
          const lang = fenceMatch[1] || 'code';
          const codeBody = fenceMatch[2].replace(/\n$/, '');
          return (
            <div
              key={`${msgId}-code-${sIdx}`}
              className="rounded-xl overflow-hidden bg-[#0B0D14] border border-white/10 my-1.5"
            >
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#161B2B] border-b border-white/10">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {lang}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(codeBody, sIdx)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                >
                  {copiedCodeIdx === sIdx ? (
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
              <pre className="p-3 text-[11px] sm:text-xs font-mono text-zinc-100 overflow-x-auto leading-relaxed">
                <code>{codeBody}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.split(/\n/);
        return (
          <div key={`${msgId}-txt-${sIdx}`} className="space-y-1.5">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trimEnd();
              if (!line.trim()) return null;

              const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
              if (headingMatch) {
                return (
                  <h4
                    key={`${msgId}-${sIdx}-${lIdx}`}
                    className="text-xs sm:text-sm font-bold text-white pt-1"
                  >
                    {renderInlineMarkdown(headingMatch[2], `${msgId}-${sIdx}-${lIdx}`)}
                  </h4>
                );
              }

              const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
              if (bulletMatch) {
                return (
                  <div key={`${msgId}-${sIdx}-${lIdx}`} className="flex items-start gap-2 pl-1">
                    <span className="text-sky-400 mt-1 text-[10px] shrink-0">•</span>
                    <span className="flex-1">
                      {renderInlineMarkdown(bulletMatch[1], `${msgId}-${sIdx}-${lIdx}`)}
                    </span>
                  </div>
                );
              }

              const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
              if (numMatch) {
                return (
                  <div key={`${msgId}-${sIdx}-${lIdx}`} className="flex items-start gap-2 pl-1">
                    <span className="text-zinc-400 font-semibold shrink-0">{numMatch[1]}</span>
                    <span className="flex-1">
                      {renderInlineMarkdown(numMatch[2], `${msgId}-${sIdx}-${lIdx}`)}
                    </span>
                  </div>
                );
              }

              return (
                <p key={`${msgId}-${sIdx}-${lIdx}`}>
                  {renderInlineMarkdown(line, `${msgId}-${sIdx}-${lIdx}`)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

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
    const extended = vipProfile as (VipProfile & { firstName?: string }) | null;
    const raw = (extended?.firstName || vipProfile?.name || vipProfile?.username || '').trim();
    if (!raw) return 'there';
    const words = raw.split(/\s+/).filter(Boolean);
    const nonBrand = words.find((w) => !/^asiaflix$/i.test(w));
    return nonBrand || 'there';
  }, [vipProfile]);

  const catalogTitles = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const d of dramas) {
      const title = (d.title || '').trim();
      if (!title || seen.has(title)) continue;
      seen.add(title);
      list.push(title);
      if (list.length >= 45) break;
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
  const [welcomeAskText, setWelcomeAskText] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [activeMode, setActiveMode] = useState<NovaMode>('auto');
  const [thinkingLevel, setThinkingLevel] = useState<NovaThinkingLevel>('low');
  const [isModeMenuOpen, setIsModeMenuOpen] = useState<boolean>(false);
  const [isImageModeActive, setIsImageModeActive] = useState<boolean>(false);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const [dailyQuota, setDailyQuota] = useState<NovaDailyQuota>(() => loadDailyQuota(userIdKey));

  const [pendingImage, setPendingImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const loadedUserKeyRef = useRef<string>(userIdKey);

  useEffect(() => {
    if (loadedUserKeyRef.current === userIdKey) return;
    loadedUserKeyRef.current = userIdKey;
    const loaded = loadChatThreads(userIdKey);
    const initial = loaded.length > 0 ? loaded : [createEmptyThread()];
    setThreads(initial);
    setActiveThreadId(initial[0].id);
    setDailyQuota(loadDailyQuota(userIdKey));
    setIsHistoryOpen(false);
    setInputText('');
    setPendingImage(null);
    setQuotaNotice(null);
  }, [userIdKey]);

  useEffect(() => {
    if (isOpen) {
      setDailyQuota(loadDailyQuota(userIdKey));
    }
  }, [isOpen, userIdKey]);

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

  useEffect(() => {
    if (!isModeMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setIsModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isModeMenuOpen]);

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

  const activeModeMeta =
    NOVA_MODE_OPTIONS.find((m) => m.id === activeMode) || NOVA_MODE_OPTIONS[0];
  const activeThinkingMeta =
    NOVA_THINKING_OPTIONS.find((t) => t.id === thinkingLevel) || NOVA_THINKING_OPTIONS[0];

  const handleNewChat = () => {
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setActiveThreadId(existingEmpty.id);
      setIsHistoryOpen(false);
      setQuotaNotice(null);
      window.setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }
    const fresh = createEmptyThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setIsHistoryOpen(false);
    setQuotaNotice(null);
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

  const handleSelectImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setQuotaNotice('Please choose a valid image file (PNG, JPG, WebP).');
      return;
    }
    try {
      const processed = await compressImageFileToPayload(file);
      setPendingImage({
        ...processed,
        name: file.name || 'image.jpg',
      });
      setIsImageModeActive(false);
      setQuotaNotice(null);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    } catch (err) {
      setQuotaNotice(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  };

  const handleDownloadGeneratedImage = (dataUrl: string, msgId: string) => {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `asiaflix-nova-${msgId.slice(-6)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // ignore download errors
    }
  };

  const handleExploreCardSelect = (cardMode: NovaMode, focusPromptHint?: string) => {
    setActiveMode(cardMode);
    setIsImageModeActive(false);
    setQuotaNotice(null);
    if (focusPromptHint && !inputText.trim()) {
      setInputText(focusPromptHint);
    }
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleSendMessage = async (overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    const attached = pendingImage;
    if ((!raw && !attached) || isTyping || !activeThread) return;

    const effectiveText = raw || 'Analyze this image carefully and explain clearly.';
    const shouldGenerateImage =
      !attached && (isImageModeActive || EXPLICIT_IMAGE_GEN_INTENT_REGEX.test(effectiveText));

    // Check thinking quota BEFORE sending standard AI chat (image generation is separate)
    if (!shouldGenerateImage) {
      const currentQuota = loadDailyQuota(userIdKey);
      if (thinkingLevel === 'high' && currentQuota.highUsed >= HIGH_THINKING_DAILY_LIMIT) {
        setQuotaNotice(
          `Daily High limit (${HIGH_THINKING_DAILY_LIMIT}/${HIGH_THINKING_DAILY_LIMIT}) reached — resets at midnight. Switch to Medium or Low to continue!`
        );
        return;
      }
      if (thinkingLevel === 'medium' && currentQuota.mediumUsed >= MEDIUM_THINKING_DAILY_LIMIT) {
        setQuotaNotice(
          `Daily Medium limit (${MEDIUM_THINKING_DAILY_LIMIT}/${MEDIUM_THINKING_DAILY_LIMIT}) reached — resets at midnight. Switch to Low to continue!`
        );
        return;
      }
    }

    setQuotaNotice(null);
    const targetThreadId = activeThread.id;
    const userMsg: NovaChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: effectiveText,
      createdAt: Date.now(),
      attachedImageDataUrl: attached?.dataUrl,
      modeUsed: activeMode,
      thinkingUsed: thinkingLevel,
    };

    const nextMessages = [...activeThread.messages, userMsg];
    const derivedTitle =
      activeThread.messages.length === 0
        ? effectiveText.length > 38
          ? `${effectiveText.slice(0, 36).trim()}...`
          : effectiveText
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
    setWelcomeAskText('');
    setPendingImage(null);
    setIsModeMenuOpen(false);
    setIsTyping(true);
    setIsGeneratingImage(shouldGenerateImage);

    if (shouldGenerateImage) {
      // Client-side zero-NSFW safety check before calling /api/ai-image
      if (STRICT_EXPLICIT_CLIENT_REGEX.test(effectiveText)) {
        const blockedMsg: NovaChatMessage = {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: 'Sorry, I cannot generate explicit, unsafe, or inappropriate images.',
          createdAt: Date.now(),
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, updatedAt: Date.now(), messages: [...t.messages, blockedMsg] }
              : t
          )
        );
        setIsTyping(false);
        setIsGeneratingImage(false);
        return;
      }

      try {
        const resp = await fetch('/api/ai-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: effectiveText, aspectRatio: '1:1' }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          imageDataUrl?: string;
          caption?: string;
          error?: string;
        };

        if (resp.ok && data.ok && data.imageDataUrl) {
          const watermarked = await stampAsiaFlixCornerWatermark(data.imageDataUrl);
          const imgAssistantMsg: NovaChatMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: data.caption || `Generated image for: **${effectiveText}**`,
            createdAt: Date.now(),
            generatedImageDataUrl: watermarked,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, updatedAt: Date.now(), messages: [...t.messages, imgAssistantMsg] }
                : t
            )
          );
        } else {
          const errMsg: NovaChatMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text:
              data.error ||
              'Unable to generate that image right now. Try adjusting your prompt clearly.',
            createdAt: Date.now(),
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, updatedAt: Date.now(), messages: [...t.messages, errMsg] }
                : t
            )
          );
        }
      } catch {
        const errMsg: NovaChatMessage = {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: 'Network error while generating image. Please try again in a moment.',
          createdAt: Date.now(),
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, updatedAt: Date.now(), messages: [...t.messages, errMsg] }
              : t
          )
        );
      } finally {
        setIsTyping(false);
        setIsGeneratingImage(false);
      }
      return;
    }

    // Standard / Multimodal Chat request: update global thinking quota
    if (thinkingLevel === 'high' || thinkingLevel === 'medium') {
      const updatedQuota: NovaDailyQuota = {
        highUsed:
          thinkingLevel === 'high'
            ? Math.min(HIGH_THINKING_DAILY_LIMIT, dailyQuota.highUsed + 1)
            : dailyQuota.highUsed,
        mediumUsed:
          thinkingLevel === 'medium'
            ? Math.min(MEDIUM_THINKING_DAILY_LIMIT, dailyQuota.mediumUsed + 1)
            : dailyQuota.mediumUsed,
      };
      setDailyQuota(updatedQuota);
      saveDailyQuota(userIdKey, updatedQuota);
    }

    let replyText = '';
    try {
      const payloadMessages = nextMessages.slice(-14).map((m, idx, arr) => {
        const isCurrentLatest = idx === arr.length - 1;
        if (isCurrentLatest && attached) {
          return {
            role: m.role,
            text: m.text,
            image: { data: attached.base64, mimeType: attached.mimeType },
          };
        }
        return { role: m.role, text: m.text };
      });

      const resp = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          userName: firstName,
          catalogTitles,
          mode: activeMode,
          thinkingLevel,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { reply?: string };
        replyText = (data.reply || '').trim();
      }
    } catch {
      // Fallback below
    }

    if (!replyText) {
      replyText = `Hi ${firstName}! Connection seems slow right now—please send that again in a moment and I'll reply right away.`;
    }

    const assistantMsg: NovaChatMessage = {
      id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      text: replyText,
      createdAt: Date.now(),
      modeUsed: activeMode,
      thinkingUsed: thinkingLevel,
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
    setIsGeneratingImage(false);
  };

  const savedHistoryThreads = threads.filter((t) => t.messages.length > 0);
  const isWelcomeState = !activeThread || activeThread.messages.length === 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[99985] bg-[#0B0D14] text-white flex flex-col overflow-hidden select-text"
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Nova AI Assistant"
    >
      {/* Top Dark-Slate Header */}
      <header className="relative z-20 shrink-0 bg-[#0B0D14]/95 backdrop-blur-xl border-b border-white/10 px-3 sm:px-5 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                isHistoryOpen
                  ? 'bg-[#1A1F30] border-white/25 text-white'
                  : 'bg-[#131724] hover:bg-[#1A1F30] border-white/10 text-zinc-200'
              }`}
              title="Toggle Chat History"
              aria-label="Toggle Chat History"
            >
              <Menu className="w-4 h-4" />
            </button>

            <NovaBoyAvatar size="sm" showOnlineDot />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
                  AsiaFlix Nova AI
                </h2>
                {savedHistoryThreads.length > 0 && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#131724] border border-white/10 text-[10px] font-semibold text-zinc-300">
                    <History className="w-2.5 h-2.5 text-zinc-400" />
                    {savedHistoryThreads.length}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 font-medium truncate">
                Your Personal AI Assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-sky-400" />
              <span>New Chat</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer transition-colors"
              aria-label="Back to App"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Workspace + Slide-out History Drawer */}
      <div className="relative z-10 flex-1 min-h-0 flex max-w-3xl w-full mx-auto overflow-hidden">
        {isHistoryOpen && (
          <aside className="absolute inset-y-0 left-0 z-30 w-72 sm:w-80 bg-[#131724] border-r border-white/10 flex flex-col shadow-2xl">
            <div className="p-3.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                  Saved Chats
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {savedHistoryThreads.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllHistory}
                    className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/25 text-[10px] font-semibold text-red-200 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 flex items-center justify-center cursor-pointer"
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
                    className={`group rounded-xl p-2.5 border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#1A1F30] border-sky-400/40 text-white'
                        : 'bg-[#0B0D14]/60 hover:bg-[#1A1F30] border-white/5 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{thread.title}</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {count === 0 ? 'Fresh conversation' : `${count} messages`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(thread.id, e)}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/25 text-zinc-400 hover:text-red-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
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

        {/* Active Conversation / Welcome Viewport */}
        <div
          className="flex-1 flex flex-col min-w-0 overflow-hidden"
          onClick={() => {
            if (isHistoryOpen) setIsHistoryOpen(false);
          }}
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4 space-y-4">
            {isWelcomeState ? (
              <div className="flex flex-col items-center text-center pt-2 pb-4 max-w-2xl mx-auto">
                {/* Hero Greeting + Seamless 3D Boy Character */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5 mb-4">
                  <div className="relative w-32 h-32 sm:w-40 sm:h-40 shrink-0 flex items-center justify-center">
                    <img
                      src={novaBoyWelcomeImg}
                      alt="AsiaFlix Nova AI Welcome"
                      className="w-full h-full object-contain select-none [mask-image:radial-gradient(ellipse_at_center,black_54%,transparent_94%)]"
                    />
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="text-xs sm:text-sm font-semibold text-sky-400">
                      Hello {firstName}! 👋
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
                      I&apos;m AsiaFlix Nova AI
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                      Ask me anything, anytime!
                    </p>
                  </div>
                </div>

                {/* Inline Clean Ask Bar on Welcome Screen */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (welcomeAskText.trim()) {
                      void handleSendMessage(welcomeAskText);
                    } else {
                      inputRef.current?.focus();
                    }
                  }}
                  className="w-full max-w-xl flex items-center gap-2 bg-[#131724] border border-white/10 focus-within:border-white/25 rounded-full pl-4 pr-1.5 py-1.5 shadow-lg"
                >
                  <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={welcomeAskText}
                    onChange={(e) => setWelcomeAskText(e.target.value)}
                    placeholder="Ask Nova anything..."
                    className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none min-w-0"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-full bg-white text-[#0B0D14] hover:bg-zinc-200 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    <span>Ask</span>
                    <Send className="w-3 h-3" />
                  </button>
                </form>

                {/* 3 Crisp Trust Markers */}
                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mt-3.5 text-[11px] font-medium text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Safe &amp; Private
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-sky-400" />
                    Deep Analysis
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    All-Rounder AI
                  </span>
                </div>

                {/* Explore Nova AI 2-Column Grid */}
                <div className="w-full mt-5 text-left">
                  <div className="flex items-center justify-between mb-2.5 px-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Explore Nova AI
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Tap a category to start
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('everyday')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-sky-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          General Chat
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        Everyday advice, Q&amp;A &amp; natural chat
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('study')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          Study Helper
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        BSEB, CBSE, ICSE &amp; NCERT Class 6–12
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('code')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-indigo-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          Coding &amp; Tech
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        Python, JS, React, SQL &amp; bug fixes
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('creative')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <PenTool className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          Creative Studio
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        Rewrite text, essays &amp; safe AI images
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('auto')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <Film className="w-4 h-4 text-rose-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          Entertainment
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        K-Dramas, C-Dramas &amp; movie guides
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExploreCardSelect('everyday')}
                      className="text-left p-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <Gamepad2 className="w-4 h-4 text-teal-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          Gaming &amp; Fun
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                        Strategies, trivia, jokes &amp; puzzles
                      </p>
                    </button>
                  </div>
                </div>

                {/* Clean Welcome Footer Strip */}
                <div className="w-full mt-5 pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <span>Powered by AsiaFlix Nova AI • Smarter • Accurate • Always With You</span>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.focus()}
                    className="px-3 py-1 rounded-lg bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-white font-semibold cursor-pointer transition-colors shrink-0"
                  >
                    Let&apos;s Chat →
                  </button>
                </div>
              </div>
            ) : (
              <>
                {activeThread.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && <NovaBoyAvatar size="sm" showOnlineDot={false} className="mb-1" />}

                      <div
                        className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed relative ${
                          isUser
                            ? 'bg-[#1D2436] border border-white/10 text-white rounded-br-md'
                            : 'bg-[#131724] border border-white/10 text-zinc-100 rounded-bl-md'
                        }`}
                      >
                        {msg.attachedImageDataUrl && (
                          <div className="mb-2.5 rounded-xl overflow-hidden border border-white/10 bg-[#0B0D14]">
                            <img
                              src={msg.attachedImageDataUrl}
                              alt="Uploaded reference"
                              className="max-h-60 w-auto object-contain mx-auto"
                            />
                          </div>
                        )}

                        {isUser ? (
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        ) : (
                          <NovaMarkdownRenderer text={msg.text} msgId={msg.id} />
                        )}

                        {msg.generatedImageDataUrl && (
                          <div className="mt-3 space-y-2">
                            <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0B0D14]">
                              <img
                                src={msg.generatedImageDataUrl}
                                alt="Generated by AsiaFlix Nova AI"
                                className="w-full max-h-96 object-contain mx-auto"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadGeneratedImage(msg.generatedImageDataUrl!, msg.id)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1F30] hover:bg-[#232940] border border-white/10 text-[11px] font-semibold text-white cursor-pointer transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-sky-400" />
                              <span>Download Image</span>
                            </button>
                          </div>
                        )}

                        {!isUser && (
                          <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-medium text-zinc-400">
                              AsiaFlix Nova AI
                              {msg.modeUsed && msg.modeUsed !== 'auto'
                                ? ` • ${NOVA_MODE_OPTIONS.find((m) => m.id === msg.modeUsed)?.label || ''}`
                                : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer transition-colors"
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
                    <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-[#131724] border border-white/10 text-xs text-zinc-300 font-medium flex items-center gap-2">
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce [animation-delay:240ms]" />
                      </span>
                      <span>
                        {isGeneratingImage
                          ? 'Creating safe illustration...'
                          : thinkingLevel === 'high'
                            ? 'Nova is thinking deeply...'
                            : 'Nova is thinking...'}
                      </span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Sticky Bottom Dark-Slate Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="shrink-0 bg-[#0B0D14]/95 backdrop-blur-xl border-t border-white/10 px-3 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2"
          >
            {/* Quota / Safety Notice Banner */}
            {quotaNotice && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{quotaNotice}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setThinkingLevel('low');
                      setQuotaNotice(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 text-[#0B0D14] font-bold text-[11px] cursor-pointer"
                  >
                    Switch to Low
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotaNotice(null)}
                    className="p-1 text-amber-300 hover:text-white cursor-pointer"
                    aria-label="Dismiss notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Attached Image Preview Chip */}
            {pendingImage && (
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#131724] border border-white/10 w-fit max-w-full">
                <img
                  src={pendingImage.dataUrl}
                  alt="Upload preview"
                  className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0 pr-1">
                  <p className="text-xs font-semibold text-white truncate max-w-[180px]">
                    {pendingImage.name}
                  </p>
                  <p className="text-[10px] text-zinc-400">Ready for Nova Vision</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImage(null)}
                  className="w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Mode + Thinking Level + Image Gen Controls Row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="relative" ref={modeMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsModeMenuOpen((prev) => !prev)}
                  className="h-8 px-3 rounded-lg bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>{activeModeMeta.label}</span>
                  <span className="text-zinc-500">•</span>
                  <span
                    className={
                      thinkingLevel === 'high'
                        ? 'text-amber-300'
                        : thinkingLevel === 'medium'
                          ? 'text-sky-300'
                          : 'text-emerald-300'
                    }
                  >
                    {activeThinkingMeta.label}
                  </span>
                  <ChevronUp
                    className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                      isModeMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isModeMenuOpen && (
                  <div className="absolute bottom-10 left-0 z-40 w-72 sm:w-80 rounded-2xl bg-[#131724] border border-white/10 shadow-2xl p-2 space-y-1">
                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Assistant Mode
                    </p>
                    {NOVA_MODE_OPTIONS.map((m) => {
                      const active = activeMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setActiveMode(m.id);
                            setIsModeMenuOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1A1F30] text-white'
                              : 'hover:bg-[#1A1F30]/60 text-zinc-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{m.label}</p>
                            <p className="text-[10px] text-zinc-400 truncate">{m.subtitle}</p>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                        </button>
                      );
                    })}

                    <div className="my-1.5 border-t border-white/10" />

                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Thinking Level (Daily Quota)
                    </p>
                    {NOVA_THINKING_OPTIONS.map((lvl) => {
                      const active = thinkingLevel === lvl.id;
                      const badge =
                        lvl.id === 'low'
                          ? 'Unlimited'
                          : lvl.id === 'medium'
                            ? `${Math.max(0, MEDIUM_THINKING_DAILY_LIMIT - dailyQuota.mediumUsed)}/${MEDIUM_THINKING_DAILY_LIMIT} left`
                            : `${Math.max(0, HIGH_THINKING_DAILY_LIMIT - dailyQuota.highUsed)}/${HIGH_THINKING_DAILY_LIMIT} left`;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => {
                            setThinkingLevel(lvl.id);
                            setIsModeMenuOpen(false);
                            setQuotaNotice(null);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1A1F30] text-white'
                              : 'hover:bg-[#1A1F30]/60 text-zinc-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold">{lvl.label}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#0B0D14] border border-white/10 text-zinc-300">
                                {badge}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-400">{lvl.desc}</p>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsImageModeActive((prev) => !prev);
                  if (!isImageModeActive) setPendingImage(null);
                  window.setTimeout(() => inputRef.current?.focus(), 40);
                }}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isImageModeActive
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-[#131724] hover:bg-[#1A1F30] border-white/10 text-zinc-300'
                }`}
                title="Toggle Safe AI Image Generation"
              >
                <Wand2 className="w-3.5 h-3.5 text-sky-400" />
                <span>{isImageModeActive ? 'Image Mode On' : 'Create Image'}</span>
              </button>
            </div>

            {/* Composer Input Bar */}
            <div className="flex items-center gap-2 bg-[#131724] border border-white/10 focus-within:border-white/25 rounded-2xl px-2.5 py-1.5 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isTyping}
                className="w-9 h-9 rounded-xl bg-[#1A1F30] hover:bg-[#232940] disabled:opacity-40 border border-white/10 text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                title="Upload image, notes, math problem or screenshot"
                aria-label="Upload Image"
              >
                <ImageIcon className="w-4 h-4 text-sky-400" />
              </button>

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
                placeholder={
                  isImageModeActive
                    ? 'Describe a clean image or NCERT diagram to generate...'
                    : activeModeMeta.placeholder
                }
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none min-w-0"
                disabled={isTyping}
              />

              <button
                type="submit"
                disabled={(!inputText.trim() && !pendingImage) || isTyping}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 text-[#0B0D14] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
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
