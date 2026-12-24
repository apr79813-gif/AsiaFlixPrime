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
  Globe,
  Paperclip,
  FileText,
  Mic,
  MicOff,
  Volume2,
  Square,
  Search,
  Pencil,
  RotateCcw,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Play,
  ExternalLink,
} from 'lucide-react';
import { DramaItem, VipProfile } from '../types/drama';
import { getTransparentOfficialLogoDataUrl, OFFICIAL_WATERMARK_LOGO_URL } from './AnimatedChannelLogo';
import novaBoyAvatarImg from '../assets/images/nova_boy_avatar_1796789040999.jpg';
import novaBoyWelcomeImg from '../assets/images/nova_boy_welcome_1796789040453.jpg';

export type NovaMode = 'auto' | 'everyday' | 'study' | 'code' | 'creative';
export type NovaThinkingLevel = 'low' | 'medium' | 'high';

export interface NovaCitation {
  title: string;
  url: string;
}

export interface NovaDocMeta {
  name: string;
  kind: 'pdf' | 'text';
  sizeLabel?: string;
}

export interface NovaChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  attachedImageDataUrl?: string;
  attachedDocMeta?: NovaDocMeta;
  generatedImageDataUrl?: string;
  citations?: NovaCitation[];
  modeUsed?: NovaMode;
  thinkingUsed?: NovaThinkingLevel;
  webSearchUsed?: boolean;
  isError?: boolean;
  errorType?: 'chat' | 'image';
  feedback?: 'up' | 'down';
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

interface NovaMemoryStore {
  enabled: boolean;
  items: string[];
}

type PendingAttachment =
  | {
      kind: 'image';
      name: string;
      mimeType: string;
      dataUrl: string;
      base64: string;
      sizeLabel: string;
    }
  | {
      kind: 'pdf';
      name: string;
      mimeType: 'application/pdf';
      base64: string;
      sizeLabel: string;
    }
  | {
      kind: 'text';
      name: string;
      mimeType: string;
      textContent: string;
      sizeLabel: string;
    };

const HIGH_THINKING_DAILY_LIMIT = 6;
const MEDIUM_THINKING_DAILY_LIMIT = 10;
const MAX_PDF_BYTES = Math.round(4.5 * 1024 * 1024);
const MAX_TEXT_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_CHARS = 80_000;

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
    placeholder: 'Ask Nova 2.0 anything...',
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
    subtitle: 'Programming, SQL & HTML preview',
    placeholder: 'Paste code, upload files, or ask any tech question...',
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

function getMemoryStorageKey(profileId?: string | null): string {
  const safeId = (profileId || 'guest').trim() || 'guest';
  return `asiaflix_nova_memory_v1_${safeId}`;
}

function loadNovaMemory(profileId?: string | null): NovaMemoryStore {
  if (typeof window === 'undefined') return { enabled: true, items: [] };
  try {
    const raw = localStorage.getItem(getMemoryStorageKey(profileId));
    if (!raw) return { enabled: true, items: [] };
    const parsed = JSON.parse(raw) as Partial<NovaMemoryStore>;
    return {
      enabled: parsed.enabled !== false,
      items: Array.isArray(parsed.items)
        ? parsed.items
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim().slice(0, 180))
            .slice(0, 25)
        : [],
    };
  } catch {
    return { enabled: true, items: [] };
  }
}

function saveNovaMemory(profileId: string | null | undefined, mem: NovaMemoryStore): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getMemoryStorageKey(profileId), JSON.stringify(mem));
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
    const lightweight = threads.slice(0, 40).map((t) => ({
      ...t,
      messages: t.messages.slice(-40).map((m) => ({
        ...m,
        attachedImageDataUrl:
          m.attachedImageDataUrl && m.attachedImageDataUrl.length < 180_000
            ? m.attachedImageDataUrl
            : undefined,
        generatedImageDataUrl:
          m.generatedImageDataUrl && m.generatedImageDataUrl.length < 350_000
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
          attachedDocMeta: m.attachedDocMeta,
          citations: m.citations,
          modeUsed: m.modeUsed,
          thinkingUsed: m.thinkingUsed,
          feedback: m.feedback,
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

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/[*_~>#|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

async function readPdfFileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read PDF file.'));
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      if (!res || commaIdx < 0) {
        reject(new Error('Empty PDF data.'));
        return;
      }
      resolve(res.slice(commaIdx + 1));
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
      // Skip logo if unreachable
    }

    return canvas.toDataURL('image/png');
  } catch {
    return baseImageDataUrl;
  }
}

async function rasterizeSvgToWatermarkedPng(svgMarkup: string): Promise<string> {
  const safeSvgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  if (typeof window === 'undefined' || typeof document === 'undefined') return safeSvgDataUrl;
  let blobUrl = '';
  try {
    const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    blobUrl = URL.createObjectURL(svgBlob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG raster load error'));
      el.src = blobUrl;
    });
    const w = Math.max(800, img.naturalWidth || 800);
    const h = Math.max(600, img.naturalHeight || 600);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return safeSvgDataUrl;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const pngUrl = canvas.toDataURL('image/png');
    return await stampAsiaFlixCornerWatermark(pngUrl);
  } catch {
    return safeSvgDataUrl;
  } finally {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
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

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, '')));
}

const NovaMarkdownRenderer: React.FC<{
  text: string;
  msgId: string;
  onRunHtmlPreview?: (htmlCode: string) => void;
}> = ({ text, msgId, onRunHtmlPreview }) => {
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
          const lang = (fenceMatch[1] || 'code').trim();
          const codeBody = fenceMatch[2].replace(/\n$/, '');
          const isHtmlBlock = /^(html|htm)$/i.test(lang);
          return (
            <div
              key={`${msgId}-code-${sIdx}`}
              className="rounded-xl overflow-hidden bg-[#0B0D14] border border-white/10 my-1.5"
            >
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#161B2B] border-b border-white/10 gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {lang}
                </span>
                <div className="flex items-center gap-1.5">
                  {isHtmlBlock && onRunHtmlPreview && (
                    <button
                      type="button"
                      onClick={() => onRunHtmlPreview(codeBody)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-[10px] font-bold text-emerald-200 cursor-pointer"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>Run Preview</span>
                    </button>
                  )}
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
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <pre className="p-3 text-[11px] sm:text-xs font-mono text-zinc-100 overflow-x-auto leading-relaxed">
                <code>{codeBody}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.split(/\n/);
        const blocks: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i].trimEnd();

          // Check for GFM Markdown Table
          if (
            i + 1 < lines.length &&
            line.includes('|') &&
            isTableSeparatorLine(lines[i + 1])
          ) {
            const headers = parseTableRow(line);
            const rows: string[][] = [];
            i += 2;
            while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
              rows.push(parseTableRow(lines[i]));
              i += 1;
            }
            blocks.push(
              <div
                key={`${msgId}-tbl-${sIdx}-${i}`}
                className="my-2 overflow-x-auto rounded-xl border border-white/10 bg-[#0B0D14]"
              >
                <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                  <thead className="bg-[#161B2B] border-b border-white/10">
                    <tr>
                      {headers.map((h, hIdx) => (
                        <th key={hIdx} className="px-3 py-2 font-bold text-white whitespace-nowrap">
                          {renderInlineMarkdown(h, `${msgId}-th-${sIdx}-${i}-${hIdx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {rows.map((r, rIdx) => (
                      <tr key={rIdx} className="hover:bg-white/[0.03]">
                        {headers.map((_, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-zinc-200 align-top">
                            {renderInlineMarkdown(r[cIdx] || '', `${msgId}-td-${sIdx}-${i}-${rIdx}-${cIdx}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          if (!line.trim()) {
            i += 1;
            continue;
          }

          const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
          if (headingMatch) {
            blocks.push(
              <h4 key={`${msgId}-${sIdx}-${i}`} className="text-xs sm:text-sm font-bold text-white pt-1">
                {renderInlineMarkdown(headingMatch[2], `${msgId}-${sIdx}-${i}`)}
              </h4>
            );
            i += 1;
            continue;
          }

          const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
          if (bulletMatch) {
            blocks.push(
              <div key={`${msgId}-${sIdx}-${i}`} className="flex items-start gap-2 pl-1">
                <span className="text-sky-400 mt-1 text-[10px] shrink-0">•</span>
                <span className="flex-1">
                  {renderInlineMarkdown(bulletMatch[1], `${msgId}-${sIdx}-${i}`)}
                </span>
              </div>
            );
            i += 1;
            continue;
          }

          const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
          if (numMatch) {
            blocks.push(
              <div key={`${msgId}-${sIdx}-${i}`} className="flex items-start gap-2 pl-1">
                <span className="text-zinc-400 font-semibold shrink-0">{numMatch[1]}</span>
                <span className="flex-1">
                  {renderInlineMarkdown(numMatch[2], `${msgId}-${sIdx}-${i}`)}
                </span>
              </div>
            );
            i += 1;
            continue;
          }

          blocks.push(
            <p key={`${msgId}-${sIdx}-${i}`}>
              {renderInlineMarkdown(line, `${msgId}-${sIdx}-${i}`)}
            </p>
          );
          i += 1;
        }

        return (
          <div key={`${msgId}-txt-${sIdx}`} className="space-y-1.5">
            {blocks}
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

interface NovaErrorBoundaryState {
  hasError: boolean;
  errorMsg: string;
}

class NovaErrorBoundary extends React.Component<
  { isOpen: boolean; onClose: () => void; children: React.ReactNode },
  NovaErrorBoundaryState
> {
  constructor(props: { isOpen: boolean; onClose: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error): NovaErrorBoundaryState {
    return {
      hasError: true,
      errorMsg: error?.message || 'Unexpected error rendering Nova AI.',
    };
  }

  componentDidUpdate(prevProps: { isOpen: boolean; onClose: () => void }) {
    if (!prevProps.isOpen && this.props.isOpen && this.state.hasError) {
      this.setState({ hasError: false, errorMsg: '' });
    }
  }

  render() {
    if (this.state.hasError && this.props.isOpen && typeof document !== 'undefined') {
      return createPortal(
        <div
          className="afp-app-modal-frame fixed inset-0 z-[99985] bg-[#0B0D14] text-white flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="AsiaFlix Nova AI Recovery"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#131724] border border-white/15 p-6 text-center space-y-4 shadow-2xl">
            <NovaBoyAvatar size="lg" showOnlineDot={false} className="mx-auto" />
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">Nova AI Hit a Temporary Error</h3>
              <p className="text-xs text-zinc-400 break-words">
                {this.state.errorMsg || 'Something went wrong loading the chat view.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMsg: '' })}
                className="px-4 py-2 rounded-xl bg-white text-[#0B0D14] hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Nova AI</span>
              </button>
              <button
                type="button"
                onClick={this.props.onClose}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      );
    }
    return this.props.children;
  }
}

const AsiaFlixAiChatModalInner: React.FC<AsiaFlixAiChatModalProps> = ({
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
  const [isWebSearchActive, setIsWebSearchActive] = useState<boolean>(false);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const [dailyQuota, setDailyQuota] = useState<NovaDailyQuota>(() => loadDailyQuota(userIdKey));

  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);

  // Voice Input & Speech Output
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Personal Memory State
  const [memoryStore, setMemoryStore] = useState<NovaMemoryStore>(() => loadNovaMemory(userIdKey));
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState<boolean>(false);
  const [newMemoryFact, setNewMemoryFact] = useState<string>('');
  const [editingMemIdx, setEditingMemIdx] = useState<number | null>(null);
  const [editingMemText, setEditingMemText] = useState<string>('');

  // History Search & Inline Rename
  const [historySearch, setHistorySearch] = useState<string>('');
  const [renamingThreadId, setRenamingThreadId] = useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = useState<string>('');

  // Inline Message Editing (User Edit & Resend)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState<string>('');

  // HTML Sandbox Preview Modal
  const [htmlPreviewCode, setHtmlPreviewCode] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const loadedUserKeyRef = useRef<string>(userIdKey);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  const speechSynthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (loadedUserKeyRef.current === userIdKey) return;
    loadedUserKeyRef.current = userIdKey;
    const loaded = loadChatThreads(userIdKey);
    const initial = loaded.length > 0 ? loaded : [createEmptyThread()];
    setThreads(initial);
    setActiveThreadId(initial[0].id);
    setDailyQuota(loadDailyQuota(userIdKey));
    setMemoryStore(loadNovaMemory(userIdKey));
    setIsHistoryOpen(false);
    setInputText('');
    setPendingAttachment(null);
    setQuotaNotice(null);
    setThinkingLevel('low');
    setIsWebSearchActive(false);
  }, [userIdKey]);

  useEffect(() => {
    if (isOpen) {
      setDailyQuota(loadDailyQuota(userIdKey));
    } else {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      if (speechSynthSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      setSpeakingMsgId(null);
    }
  }, [isOpen, userIdKey, speechSynthSupported]);

  useEffect(() => {
    return () => {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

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
    saveNovaMemory(userIdKey, memoryStore);
  }, [memoryStore, userIdKey]);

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

  const filteredThreads = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [threads, historySearch]);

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
    setThinkingLevel('low');
    setIsWebSearchActive(false);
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
    setThinkingLevel('low');
    setIsWebSearchActive(false);
  };

  const handleExportActiveChat = () => {
    if (!activeThread || activeThread.messages.length === 0) return;
    const lines = [
      `# ${activeThread.title || 'AsiaFlix Nova AI 2.0 Chat'}`,
      `Exported: ${new Date().toLocaleString()}`,
      '',
      ...activeThread.messages.map((m) => {
        const who = m.role === 'user' ? firstName : 'AsiaFlix Nova AI 2.0';
        const citationsBlock =
          m.citations && m.citations.length > 0
            ? `\n\nSources:\n${m.citations.map((c) => `- ${c.title}: ${c.url}`).join('\n')}`
            : '';
        return `### ${who}\n${m.text}${citationsBlock}\n`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nova-chat-${activeThread.id.slice(-8)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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

  const handleToggleSpeakMessage = (msg: NovaChatMessage) => {
    if (!speechSynthSupported) {
      setQuotaNotice('Voice playback is not supported on this browser.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    if (speakingMsgId === msg.id) {
      setSpeakingMsgId(null);
      return;
    }
    const cleanText = stripMarkdownForSpeech(msg.text);
    if (!cleanText) return;
    const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = hasDevanagari ? 'hi-IN' : 'en-IN';
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoiceMic = () => {
    if (isListening) {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }
    if (!speechRecSupported) {
      setQuotaNotice('Voice microphone input is not supported on this browser.');
      return;
    }
    type SpeechRecInstance = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const WinRec = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRecCtor = WinRec.SpeechRecognition || WinRec.webkitSpeechRecognition;
    if (!SpeechRecCtor) return;

    try {
      const rec = new SpeechRecCtor();
      rec.lang = voiceLang;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      const baseText = inputText.trim();

      rec.onresult = (event) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i += 1) {
          spoken += event.results[i]?.[0]?.transcript || '';
        }
        const cleaned = spoken.trim();
        if (cleaned) {
          setInputText(baseText ? `${baseText} ${cleaned}` : cleaned);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      speechRecRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setQuotaNotice('Unable to start microphone input right now.');
    }
  };

  const handleSelectAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lowerName);
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isTextCode =
      file.type.startsWith('text/') ||
      /\.(txt|csv|md|json|js|ts|tsx|py|html|css|sql|xml)$/i.test(lowerName);

    if (!isImage && !isPdf && !isTextCode) {
      setQuotaNotice('Supported files: PNG, JPG, WebP, GIF, PDF, TXT, CSV, MD, JSON, JS, TS, PY, HTML, CSS, SQL, XML.');
      return;
    }

    try {
      if (isImage) {
        const processed = await compressImageFileToPayload(file);
        setPendingAttachment({
          kind: 'image',
          name: file.name || 'image.jpg',
          mimeType: processed.mimeType,
          dataUrl: processed.dataUrl,
          base64: processed.base64,
          sizeLabel: formatFileSize(file.size),
        });
      } else if (isPdf) {
        if (file.size > MAX_PDF_BYTES) {
          setQuotaNotice('PDF file must be 4.5 MB or smaller.');
          return;
        }
        const pdfB64 = await readPdfFileToBase64(file);
        setPendingAttachment({
          kind: 'pdf',
          name: file.name || 'document.pdf',
          mimeType: 'application/pdf',
          base64: pdfB64,
          sizeLabel: formatFileSize(file.size),
        });
      } else {
        if (file.size > MAX_TEXT_FILE_BYTES) {
          setQuotaNotice('Text/code file must be 2 MB or smaller.');
          return;
        }
        const rawText = await file.text();
        setPendingAttachment({
          kind: 'text',
          name: file.name || 'notes.txt',
          mimeType: file.type || 'text/plain',
          textContent: rawText.slice(0, MAX_TEXT_CHARS),
          sizeLabel: formatFileSize(file.size),
        });
      }

      if (!isImage) {
        setIsImageModeActive(false);
      }
      setQuotaNotice(null);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    } catch (err) {
      setQuotaNotice(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  };

  const handleDownloadGeneratedImage = (dataUrl: string, msgId: string) => {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = dataUrl.startsWith('data:image/svg')
        ? `asiaflix-nova-${msgId.slice(-6)}.svg`
        : `asiaflix-nova-${msgId.slice(-6)}.png`;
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

  const executeAssistantPipeline = async (
    targetThreadId: string,
    conversationHistory: NovaChatMessage[],
    latestPromptText: string,
    attachmentForLatest: PendingAttachment | null,
    forceImageGen: boolean
  ) => {
    setIsTyping(true);
    setIsGeneratingImage(forceImageGen);

    if (forceImageGen) {
      if (STRICT_EXPLICIT_CLIENT_REGEX.test(latestPromptText)) {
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
        const imageRequestBody: Record<string, unknown> = {
          prompt: latestPromptText,
          aspectRatio: '1:1',
        };
        if (attachmentForLatest?.kind === 'image' && attachmentForLatest.base64) {
          imageRequestBody.referenceImage = {
            data: attachmentForLatest.base64,
            mimeType: attachmentForLatest.mimeType,
          };
        }
        const resp = await fetch('/api/ai-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(imageRequestBody),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          format?: 'raster' | 'svg';
          imageDataUrl?: string;
          svgMarkup?: string;
          caption?: string;
          error?: string;
          edited?: boolean;
        };

        if (resp.ok && data.ok && data.format === 'svg' && data.svgMarkup) {
          const rasterPng = await rasterizeSvgToWatermarkedPng(data.svgMarkup);
          const diagramMsg: NovaChatMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: data.caption || `Educational diagram for: **${latestPromptText}**`,
            createdAt: Date.now(),
            generatedImageDataUrl: rasterPng,
          };
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? { ...t, updatedAt: Date.now(), messages: [...t.messages, diagramMsg] }
                : t
            )
          );
        } else if (resp.ok && data.ok && data.imageDataUrl) {
          const watermarked = await stampAsiaFlixCornerWatermark(data.imageDataUrl);
          const isEdited = Boolean(data.edited || attachmentForLatest?.kind === 'image');
          const imgAssistantMsg: NovaChatMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: data.caption || `${isEdited ? 'Edited' : 'Generated'} image for: **${latestPromptText}**`,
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
              'Unable to generate that image right now. Try refining your prompt clearly.',
            createdAt: Date.now(),
            isError: true,
            errorType: 'image',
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
          text: 'Network error while generating image. Tap Retry to try again.',
          createdAt: Date.now(),
          isError: true,
          errorType: 'image',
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

    // Standard / Multimodal / Web Search Chat Request
    try {
      const cleanHistory = conversationHistory.filter((m) => !m.isError);
      const payloadMessages = cleanHistory.slice(-24).map((m, idx, arr) => {
        const isCurrentLatest = idx === arr.length - 1;
        if (isCurrentLatest && attachmentForLatest) {
          if (attachmentForLatest.kind === 'image') {
            return {
              role: m.role,
              text: m.text,
              image: {
                data: attachmentForLatest.base64,
                mimeType: attachmentForLatest.mimeType,
              },
            };
          }
          if (attachmentForLatest.kind === 'pdf') {
            return {
              role: m.role,
              text: m.text,
              document: {
                name: attachmentForLatest.name,
                mimeType: 'application/pdf',
                data: attachmentForLatest.base64,
              },
            };
          }
          return {
            role: m.role,
            text: m.text,
            document: {
              name: attachmentForLatest.name,
              mimeType: attachmentForLatest.mimeType,
              textContent: attachmentForLatest.textContent,
            },
          };
        }
        if (m.attachedImageDataUrl && m.role === 'user') {
          const commaIdx = m.attachedImageDataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? m.attachedImageDataUrl.slice(commaIdx + 1) : '';
          if (b64) {
            return {
              role: m.role,
              text: m.text,
              image: { data: b64, mimeType: 'image/jpeg' },
            };
          }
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
          webSearch: isWebSearchActive,
          userMemory: memoryStore.enabled ? memoryStore.items : [],
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        citations?: NovaCitation[];
        error?: string;
      };

      const replyText = (data?.reply || '').trim();
      if (!resp.ok || data.ok !== true || !replyText) {
        const errMsg: NovaChatMessage = {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text:
            data?.error ||
            'Nova AI is temporarily unreachable right now. No quota was used — tap Retry to try again.',
          createdAt: Date.now(),
          isError: true,
          errorType: 'chat',
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, updatedAt: Date.now(), messages: [...t.messages, errMsg] }
              : t
          )
        );
        return;
      }

      // Increment High / Medium daily quota ONLY after verified live AI completion
      if (thinkingLevel === 'high' || thinkingLevel === 'medium') {
        const currentQuota = loadDailyQuota(userIdKey);
        const updatedQuota: NovaDailyQuota = {
          highUsed:
            thinkingLevel === 'high'
              ? Math.min(HIGH_THINKING_DAILY_LIMIT, currentQuota.highUsed + 1)
              : currentQuota.highUsed,
          mediumUsed:
            thinkingLevel === 'medium'
              ? Math.min(MEDIUM_THINKING_DAILY_LIMIT, currentQuota.mediumUsed + 1)
              : currentQuota.mediumUsed,
        };
        setDailyQuota(updatedQuota);
        saveDailyQuota(userIdKey, updatedQuota);
      }

      const assistantMsg: NovaChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: replyText,
        createdAt: Date.now(),
        citations: Array.isArray(data.citations) ? data.citations : undefined,
        modeUsed: activeMode,
        thinkingUsed: thinkingLevel,
        webSearchUsed: isWebSearchActive,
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
    } catch {
      const errMsg: NovaChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: 'Network error communicating with Nova AI. No quota was used — tap Retry to resend.',
        createdAt: Date.now(),
        isError: true,
        errorType: 'chat',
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
  };

  const handleSendMessage = async (overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    const attached = pendingAttachment;
    if ((!raw && !attached) || isTyping || !activeThread) return;

    if (isListening) {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

    const effectiveText =
      raw ||
      (attached?.kind === 'image'
        ? 'Analyze this image carefully and explain clearly.'
        : attached
          ? `Read and analyze ${attached.name} carefully.`
          : '');

    const shouldGenerateImage =
      (isImageModeActive && (!attached || attached.kind === 'image')) ||
      (!attached && EXPLICIT_IMAGE_GEN_INTENT_REGEX.test(effectiveText));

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
      attachedImageDataUrl: attached?.kind === 'image' ? attached.dataUrl : undefined,
      attachedDocMeta:
        attached && attached.kind !== 'image'
          ? { name: attached.name, kind: attached.kind, sizeLabel: attached.sizeLabel }
          : undefined,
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
    setPendingAttachment(null);
    setIsModeMenuOpen(false);

    await executeAssistantPipeline(
      targetThreadId,
      nextMessages,
      effectiveText,
      attached,
      shouldGenerateImage
    );
  };

  const handleRetryOrRegenerateAssistantMsg = async (assistantMsgIndex: number) => {
    if (!activeThread || isTyping) return;
    const targetThreadId = activeThread.id;
    const historyUpToPrompt = activeThread.messages.slice(0, assistantMsgIndex);
    const lastUser = [...historyUpToPrompt].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    const failedOrOldMsg = activeThread.messages[assistantMsgIndex];
    const shouldGenImage =
      failedOrOldMsg?.errorType === 'image' ||
      Boolean(failedOrOldMsg?.generatedImageDataUrl) ||
      EXPLICIT_IMAGE_GEN_INTENT_REGEX.test(lastUser.text);

    if (!shouldGenImage) {
      const currentQuota = loadDailyQuota(userIdKey);
      if (thinkingLevel === 'high' && currentQuota.highUsed >= HIGH_THINKING_DAILY_LIMIT) {
        setQuotaNotice(
          `Daily High limit (${HIGH_THINKING_DAILY_LIMIT}/${HIGH_THINKING_DAILY_LIMIT}) reached. Switch to Low or Medium to continue!`
        );
        return;
      }
      if (thinkingLevel === 'medium' && currentQuota.mediumUsed >= MEDIUM_THINKING_DAILY_LIMIT) {
        setQuotaNotice(
          `Daily Medium limit (${MEDIUM_THINKING_DAILY_LIMIT}/${MEDIUM_THINKING_DAILY_LIMIT}) reached. Switch to Low to continue!`
        );
        return;
      }
    }

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? { ...t, updatedAt: Date.now(), messages: historyUpToPrompt }
          : t
      )
    );

    let retryAttachment: PendingAttachment | null = null;
    if (shouldGenImage && lastUser.attachedImageDataUrl) {
      const dataMatch = lastUser.attachedImageDataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
      if (dataMatch) {
        retryAttachment = {
          kind: 'image',
          name: 'reference.jpg',
          mimeType: dataMatch[1],
          dataUrl: lastUser.attachedImageDataUrl,
          base64: dataMatch[2],
          sizeLabel: '',
        };
      }
    }

    await executeAssistantPipeline(
      targetThreadId,
      historyUpToPrompt,
      lastUser.text,
      retryAttachment,
      shouldGenImage
    );
  };

  const handleSaveEditedUserMessage = async (msgIndex: number) => {
    if (!activeThread || isTyping) return;
    const edited = editingMsgText.trim();
    if (!edited) return;
    const targetThreadId = activeThread.id;
    const originalMsg = activeThread.messages[msgIndex];
    if (!originalMsg || originalMsg.role !== 'user') return;

    const updatedUserMsg: NovaChatMessage = {
      ...originalMsg,
      text: edited,
      createdAt: Date.now(),
    };
    const truncatedHistory = [...activeThread.messages.slice(0, msgIndex), updatedUserMsg];

    setEditingMsgId(null);
    setEditingMsgText('');
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? { ...t, updatedAt: Date.now(), messages: truncatedHistory }
          : t
      )
    );

    const shouldGenImage =
      (isImageModeActive && !updatedUserMsg.attachedDocMeta) ||
      (!updatedUserMsg.attachedImageDataUrl &&
        !updatedUserMsg.attachedDocMeta &&
        EXPLICIT_IMAGE_GEN_INTENT_REGEX.test(edited));

    let editedImgAttachment: PendingAttachment | null = null;
    if (shouldGenImage && updatedUserMsg.attachedImageDataUrl) {
      const dataMatch = updatedUserMsg.attachedImageDataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
      if (dataMatch) {
        editedImgAttachment = {
          kind: 'image',
          name: 'reference.jpg',
          mimeType: dataMatch[1],
          dataUrl: updatedUserMsg.attachedImageDataUrl,
          base64: dataMatch[2],
          sizeLabel: '',
        };
      }
    }

    await executeAssistantPipeline(
      targetThreadId,
      truncatedHistory,
      edited,
      editedImgAttachment,
      shouldGenImage
    );
  };

  const handleToggleFeedback = (msgId: string, vote: 'up' | 'down') => {
    if (!activeThread) return;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: t.messages.map((m) =>
                m.id === msgId
                  ? { ...m, feedback: m.feedback === vote ? undefined : vote }
                  : m
              ),
            }
          : t
      )
    );
  };

  const handleAddMemoryFact = () => {
    const clean = newMemoryFact.trim().slice(0, 180);
    if (!clean) return;
    setMemoryStore((prev) => ({
      ...prev,
      items: [clean, ...prev.items.filter((x) => x !== clean)].slice(0, 25),
    }));
    setNewMemoryFact('');
  };

  const handleSaveMemoryEdit = (idx: number) => {
    const clean = editingMemText.trim().slice(0, 180);
    if (!clean) return;
    setMemoryStore((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? clean : item)),
    }));
    setEditingMemIdx(null);
    setEditingMemText('');
  };

  const savedHistoryThreads = threads.filter((t) => t.messages.length > 0);
  const isWelcomeState = !activeThread || activeThread.messages.length === 0;

  return createPortal(
    <div
      className="afp-app-modal-frame fixed inset-0 z-[99985] bg-[#0B0D14] text-white flex flex-col overflow-hidden select-text"
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Nova AI Assistant"
    >
      {/* Top Dark-Slate Header */}
      <header className="relative z-20 shrink-0 bg-[#0B0D14]/95 backdrop-blur-xl border-b border-white/10 px-3 sm:px-5 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex flex-1 items-center gap-2 sm:gap-2.5 min-w-0 overflow-hidden">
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

            <div className="flex-1 min-w-0 overflow-hidden">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-sm sm:text-[15px] font-bold tracking-tight text-white truncate">
                  AsiaFlix Nova AI
                </h2>
                <span className="px-1.5 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/25 text-[9px] font-bold text-sky-300 uppercase shrink-0">
                  2.0
                </span>
                {savedHistoryThreads.length > 0 && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#131724] border border-white/10 text-[10px] font-semibold text-zinc-300 shrink-0">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsMemoryModalOpen(true)}
              className={`h-9 px-2 sm:px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                memoryStore.enabled && memoryStore.items.length > 0
                  ? 'bg-purple-500/15 border-purple-400/35 text-purple-200'
                  : 'bg-[#131724] hover:bg-[#1A1F30] border-white/10 text-zinc-200'
              }`}
              title="Personal Memory"
            >
              <Brain className="w-3.5 h-3.5 text-purple-400" />
              <span className="hidden sm:inline">Memory</span>
              {memoryStore.items.length > 0 && (
                <span className="text-[10px] px-1 rounded bg-white/10 text-white">
                  {memoryStore.items.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xs:inline">New</span>
              <span className="hidden sm:inline">Chat</span>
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
            <div className="p-3 border-b border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-sky-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Saved Chats
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeThread && activeThread.messages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportActiveChat}
                      className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-[10px] font-semibold text-sky-200 cursor-pointer flex items-center gap-1"
                      title="Export active chat (.md)"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export</span>
                    </button>
                  )}
                  {savedHistoryThreads.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllHistory}
                      className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/25 text-[10px] font-semibold text-red-200 cursor-pointer"
                    >
                      Clear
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

              <div className="flex items-center gap-2 bg-[#0B0D14] border border-white/10 rounded-xl px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search chats..."
                  className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none min-w-0"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-1.5">
              {filteredThreads.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6">No matching chats found.</p>
              ) : (
                filteredThreads.map((thread) => {
                  const isActive = thread.id === activeThread?.id;
                  const count = thread.messages.length;
                  const isRenaming = renamingThreadId === thread.id;
                  return (
                    <div
                      key={thread.id}
                      onClick={() => {
                        if (isRenaming) return;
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
                        {isRenaming ? (
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              value={renamingTitle}
                              onChange={(e) => setRenamingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const clean = renamingTitle.trim();
                                  if (clean) {
                                    setThreads((prev) =>
                                      prev.map((t) =>
                                        t.id === thread.id ? { ...t, title: clean } : t
                                      )
                                    );
                                  }
                                  setRenamingThreadId(null);
                                }
                              }}
                              autoFocus
                              className="w-full bg-[#0B0D14] border border-sky-400/50 rounded-md px-2 py-1 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const clean = renamingTitle.trim();
                                if (clean) {
                                  setThreads((prev) =>
                                    prev.map((t) =>
                                      t.id === thread.id ? { ...t, title: clean } : t
                                    )
                                  );
                                }
                                setRenamingThreadId(null);
                              }}
                              className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs font-semibold truncate">{thread.title}</p>
                            <p className="text-[10px] text-zinc-400 mt-0.5">
                              {count === 0 ? 'Fresh conversation' : `${count} messages`}
                            </p>
                          </>
                        )}
                      </div>
                      {!isRenaming && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingThreadId(thread.id);
                              setRenamingTitle(thread.title);
                            }}
                            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                            title="Rename Chat"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteThread(thread.id, e)}
                            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/25 text-zinc-400 hover:text-red-200 flex items-center justify-center cursor-pointer transition-colors"
                            title="Delete Chat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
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
                      I&apos;m AsiaFlix Nova AI 2.0
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                      Live search, PDFs, voice &amp; NCERT diagrams ready!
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
                    <Globe className="w-3.5 h-3.5 text-sky-400" />
                    Live Search + Files
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Voice &amp; Diagrams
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
                        Python, JS, React, SQL &amp; HTML Runner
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
                        Rewrite text, essays &amp; NCERT diagrams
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
                        K-Dramas, C-Dramas, Anime &amp; movie guides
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
                  <span>Powered by AsiaFlix Nova AI 2.0 • Smarter • Accurate • Always With You</span>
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
                {activeThread.messages.map((msg, mIdx) => {
                  const isUser = msg.role === 'user';
                  const isEditingThis = isUser && editingMsgId === msg.id;
                  const isSpeakingThis = !isUser && speakingMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && <NovaBoyAvatar size="sm" showOnlineDot={false} className="mb-1" />}

                      <div
                        className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed relative ${
                          isUser
                            ? 'bg-[#1D2436] border border-white/10 text-white rounded-br-md'
                            : msg.isError
                              ? 'bg-red-950/40 border border-red-500/35 text-red-100 rounded-bl-md'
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

                        {msg.attachedDocMeta && (
                          <div className="mb-2 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0D14] border border-white/10 text-[11px] text-zinc-200">
                            <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span className="font-semibold truncate max-w-[180px]">
                              {msg.attachedDocMeta.name}
                            </span>
                            {msg.attachedDocMeta.sizeLabel && (
                              <span className="text-[10px] text-zinc-400">
                                {msg.attachedDocMeta.sizeLabel}
                              </span>
                            )}
                          </div>
                        )}

                        {isEditingThis ? (
                          <div className="space-y-2 min-w-[210px] sm:min-w-[300px]">
                            <textarea
                              value={editingMsgText}
                              onChange={(e) => setEditingMsgText(e.target.value)}
                              rows={3}
                              className="w-full bg-[#0B0D14] border border-sky-400/50 rounded-xl p-2 text-xs sm:text-sm text-white focus:outline-none resize-none"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(null);
                                  setEditingMsgText('');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-zinc-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEditedUserMessage(mIdx)}
                                className="px-2.5 py-1 rounded-lg bg-white text-[#0B0D14] text-[11px] font-bold cursor-pointer"
                              >
                                Save &amp; Resend
                              </button>
                            </div>
                          </div>
                        ) : isUser ? (
                          <div>
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            {!isTyping && (
                              <div className="mt-1.5 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(msg.id);
                                    setEditingMsgText(msg.text);
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[10px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                                  title="Edit & Resend"
                                >
                                  <Pencil className="w-2.5 h-2.5" />
                                  <span>Edit</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ) : msg.isError ? (
                          <div className="space-y-2.5">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                              <p className="text-xs sm:text-sm text-red-100">{msg.text}</p>
                            </div>
                            <button
                              type="button"
                              disabled={isTyping}
                              onClick={() => void handleRetryOrRegenerateAssistantMsg(mIdx)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#0B0D14] hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold cursor-pointer transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Retry</span>
                            </button>
                          </div>
                        ) : (
                          <NovaMarkdownRenderer
                            text={msg.text}
                            msgId={msg.id}
                            onRunHtmlPreview={(code) => setHtmlPreviewCode(code)}
                          />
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

                        {!isUser && msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {msg.citations.map((cit, cIdx) => (
                              <a
                                key={`${msg.id}-cit-${cIdx}`}
                                href={cit.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0B0D14] hover:bg-[#1A1F30] border border-sky-400/25 text-[10px] font-medium text-sky-300 hover:text-sky-200 max-w-full"
                              >
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate max-w-[180px]">{cit.title}</span>
                              </a>
                            ))}
                          </div>
                        )}

                        {!isUser && !msg.isError && (
                          <div className="mt-2.5 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-medium text-zinc-400">
                              Nova AI 2.0
                              {msg.modeUsed && msg.modeUsed !== 'auto'
                                ? ` • ${NOVA_MODE_OPTIONS.find((m) => m.id === msg.modeUsed)?.label || ''}`
                                : ''}
                              {msg.webSearchUsed ? ' • 🌐 Web' : ''}
                            </span>

                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleToggleSpeakMessage(msg)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                                  isSpeakingThis
                                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                                    : 'bg-white/5 hover:bg-white/15 text-zinc-300 hover:text-white'
                                }`}
                                title={isSpeakingThis ? 'Stop voice' : 'Listen aloud'}
                              >
                                {isSpeakingThis ? (
                                  <>
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3 h-3" />
                                    <span>Listen</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isTyping}
                                onClick={() => void handleRetryOrRegenerateAssistantMsg(mIdx)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 disabled:opacity-40 text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer transition-colors"
                                title="Regenerate response"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span className="hidden sm:inline">Regenerate</span>
                              </button>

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

                              <button
                                type="button"
                                onClick={() => handleToggleFeedback(msg.id, 'up')}
                                className={`p-1 rounded-md cursor-pointer transition-colors ${
                                  msg.feedback === 'up'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white'
                                }`}
                                title="Helpful"
                                aria-label="Thumbs Up"
                              >
                                <ThumbsUp className="w-2.5 h-2.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleFeedback(msg.id, 'down')}
                                className={`p-1 rounded-md cursor-pointer transition-colors ${
                                  msg.feedback === 'down'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white'
                                }`}
                                title="Needs improvement"
                                aria-label="Thumbs Down"
                              >
                                <ThumbsDown className="w-2.5 h-2.5" />
                              </button>
                            </div>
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
                          ? 'Creating illustration / NCERT diagram...'
                          : isWebSearchActive
                            ? 'Searching live web & verifying...'
                            : thinkingLevel === 'high'
                              ? 'Nova 2.0 is thinking deeply...'
                              : 'Nova 2.0 is thinking...'}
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
                  {thinkingLevel !== 'low' && (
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
                  )}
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

            {/* Attached Image or Document Preview Chip */}
            {pendingAttachment && (
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#131724] border border-white/10 w-fit max-w-full">
                {pendingAttachment.kind === 'image' ? (
                  <img
                    src={pendingAttachment.dataUrl}
                    alt="Upload preview"
                    className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-sky-300" />
                  </div>
                )}
                <div className="min-w-0 pr-1">
                  <p className="text-xs font-semibold text-white truncate max-w-[180px]">
                    {pendingAttachment.name}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {pendingAttachment.kind === 'image'
                      ? `Image • ${pendingAttachment.sizeLabel}`
                      : pendingAttachment.kind === 'pdf'
                        ? `PDF Document • ${pendingAttachment.sizeLabel}`
                        : `Code / Text • ${pendingAttachment.sizeLabel}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Mode + Thinking Level + Web Search + Image Gen Controls Row */}
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="relative" ref={modeMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsModeMenuOpen((prev) => !prev)}
                  className="h-8 px-2.5 sm:px-3 rounded-lg bg-[#131724] hover:bg-[#1A1F30] border border-white/10 text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer transition-colors"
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

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsWebSearchActive((prev) => !prev)}
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isWebSearchActive
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#131724] hover:bg-[#1A1F30] border-white/10 text-zinc-300'
                  }`}
                  title="Toggle Live Google Web Search Citations"
                >
                  <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Web Search</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsImageModeActive((prev) => {
                      const next = !prev;
                      if (next && pendingAttachment && pendingAttachment.kind !== 'image') {
                        setPendingAttachment(null);
                      }
                      return next;
                    });
                    window.setTimeout(() => inputRef.current?.focus(), 40);
                  }}
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isImageModeActive
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                      : 'bg-[#131724] hover:bg-[#1A1F30] border-white/10 text-zinc-300'
                  }`}
                  title="Toggle Safe AI Image & Diagram Generation"
                >
                  <Wand2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>{isImageModeActive ? 'Image On' : 'Create Image'}</span>
                </button>
              </div>
            </div>

            {/* Composer Input Bar */}
            <div className="flex items-center gap-1.5 sm:gap-2 bg-[#131724] border border-white/10 focus-within:border-white/25 rounded-2xl px-2 py-1.5 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.csv,.md,.json,.js,.ts,.tsx,.py,.html,.css,.sql,.xml"
                onChange={handleSelectAttachment}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isTyping}
                className="w-9 h-9 rounded-xl bg-[#1A1F30] hover:bg-[#232940] disabled:opacity-40 border border-white/10 text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                title="Attach Image, PDF (4.5MB), Code, or Notes"
                aria-label="Attach File"
              >
                <Paperclip className="w-4 h-4 text-sky-400" />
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
                  isListening
                    ? `Listening (${voiceLang === 'hi-IN' ? 'Hindi' : 'English'})...`
                    : isImageModeActive
                      ? pendingAttachment?.kind === 'image'
                        ? 'Describe how to edit this photo...'
                        : 'Describe a clean image or NCERT diagram to generate...'
                      : activeModeMeta.placeholder
                }
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none min-w-0 px-1"
                disabled={isTyping}
              />

              {speechRecSupported && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setVoiceLang((prev) => (prev === 'en-IN' ? 'hi-IN' : 'en-IN'))}
                    disabled={isListening}
                    className="h-9 px-1.5 rounded-lg bg-[#1A1F30] border border-white/10 text-[10px] font-bold text-zinc-300 hover:text-white cursor-pointer disabled:opacity-40"
                    title="Switch Voice Recognition Language"
                  >
                    {voiceLang === 'hi-IN' ? 'HI' : 'EN'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVoiceMic}
                    disabled={isTyping}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isListening
                        ? 'bg-red-500/25 border-red-400/60 text-red-200 animate-pulse'
                        : 'bg-[#1A1F30] hover:bg-[#232940] border-white/10 text-zinc-200'
                    }`}
                    title={isListening ? 'Stop voice input' : 'Speak question with Mic'}
                    aria-label="Voice Input"
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-sky-400" />}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={(!inputText.trim() && !pendingAttachment) || isTyping}
                className="h-9 px-3 sm:px-3.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 text-[#0B0D14] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                aria-label="Send Message"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Personal Memory Modal */}
      {isMemoryModalOpen && (
        <div
          className="fixed inset-0 z-[99990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsMemoryModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#131724] border border-white/15 shadow-2xl p-4 space-y-3.5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold">Personal Memory</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMemoryStore((prev) => ({ ...prev, enabled: !prev.enabled }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                    memoryStore.enabled
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/5 border-white/10 text-zinc-400'
                  }`}
                >
                  {memoryStore.enabled ? 'Memory ON' : 'Memory OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMemoryModalOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-[11px] text-zinc-400">
              Facts saved here (e.g., &quot;I am in Class 12 BSEB&quot;, &quot;Prefer Hinglish explanations&quot;) are remembered across every chat when Memory is ON.
            </p>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMemoryFact}
                onChange={(e) => setNewMemoryFact(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMemoryFact();
                  }
                }}
                placeholder="Add a personal fact or preference..."
                className="flex-1 bg-[#0B0D14] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400/50"
              />
              <button
                type="button"
                onClick={handleAddMemoryFact}
                className="h-9 px-3 rounded-xl bg-white text-[#0B0D14] text-xs font-bold cursor-pointer shrink-0"
              >
                + Add
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {memoryStore.items.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4">
                  No saved memories yet. Add one above!
                </p>
              ) : (
                memoryStore.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0B0D14] border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    {editingMemIdx === idx ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingMemText}
                          onChange={(e) => setEditingMemText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveMemoryEdit(idx);
                          }}
                          autoFocus
                          className="flex-1 bg-[#131724] border border-purple-400/40 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveMemoryEdit(idx)}
                          className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[11px] font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-xs text-zinc-200 flex-1 break-words">{item}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemIdx(idx);
                              setEditingMemText(item);
                            }}
                            className="w-6 h-6 rounded-md bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                            title="Edit memory"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMemoryStore((prev) => ({
                                ...prev,
                                items: prev.items.filter((_, i) => i !== idx),
                              }))
                            }
                            className="w-6 h-6 rounded-md bg-white/5 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 flex items-center justify-center cursor-pointer"
                            title="Delete memory"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            {memoryStore.items.length > 0 && (
              <div className="flex justify-end pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setMemoryStore((prev) => ({ ...prev, items: [] }))}
                  className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/25 text-[11px] font-semibold text-red-200 cursor-pointer"
                >
                  Clear All Memory
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sandboxed Live HTML Code Preview Modal */}
      {htmlPreviewCode !== null && (
        <div
          className="fixed inset-0 z-[99992] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setHtmlPreviewCode(null)}
        >
          <div
            className="w-full max-w-3xl h-[75vh] rounded-2xl bg-[#131724] border border-white/15 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-[#161B2B] border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-emerald-400 fill-current" />
                <span className="text-xs font-bold text-white">Live HTML Preview (Sandboxed)</span>
              </div>
              <button
                type="button"
                onClick={() => setHtmlPreviewCode(null)}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
            <iframe
              sandbox="allow-scripts"
              title="Nova HTML Preview"
              srcDoc={htmlPreviewCode}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};

export const AsiaFlixAiChatModal: React.FC<AsiaFlixAiChatModalProps> = (props) => (
  <NovaErrorBoundary isOpen={props.isOpen} onClose={props.onClose}>
    <AsiaFlixAiChatModalInner {...props} />
  </NovaErrorBoundary>
);
