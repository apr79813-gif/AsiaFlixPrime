import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { AudioType } from '../types/drama';
import { createDramaSlug } from './urlHelper';
import { SubtitleVoiceEngine } from './subtitleVoiceEngine';
import { saveSheetSnapshotToSupabase, fetchSheetSnapshotFromSupabase } from './supabaseService';

export const VIDEO_EDITS_STORAGE_KEY = 'asiaflix_video_edits_v1';
export const VIDEO_EDITS_SUPABASE_KEY = '__SYSTEM_VIDEO_EDITS_V1__';
export const VIDEO_EDITS_UPDATED_EVENT = 'asiaflix-video-edits-updated';

export type AspectRatioPreset = 'original' | '16:9' | '21:9' | '9:16' | '4:3' | '1:1';
export type LutPreset = 'original' | 'netflix_warm' | 'cyber_neon' | 'kdrama_soft';

export interface WatermarkMaskBox {
  id: string;
  label?: string;
  xPct: number; // 0..100 from left
  yPct: number; // 0..100 from top
  wPct: number; // 2..50
  hPct: number; // 2..40
  feather: number; // 0..24 px
  mode: 'inpaint' | 'blur-blend';
}

export interface VideoTextOverlayLayer {
  id: string;
  text: string;
  xPct: number;
  yPct: number;
  color: string;
  fontStyle: 'cinema' | 'modern' | 'serif' | 'neon';
  motion: 'none' | 'fade' | 'pulse' | 'slide';
}

export interface VideoEditProfile {
  itemId: string; // e.g. `${dramaId}::ep${epNum}` or `${dramaId}::movie` or `afm::${trackId}` or `clip::${clipId}`
  itemTitle?: string;
  aspectRatio: AspectRatioPreset;
  zoom: number; // 1.0 - 3.0
  panX: number; // -50 .. +50 (%)
  panY: number; // -50 .. +50 (%)
  rotateDeg?: number; // -180 .. +180
  flipH?: boolean;
  speedRate?: number; // 0.25 .. 4.0
  opacity?: number; // 0 .. 100
  aiEnhance?: boolean;
  delogoEnabled?: boolean;
  cropTopPct: number; // 0 .. 25
  cropRightPct: number; // 0 .. 25
  cropBottomPct: number; // 0 .. 25
  cropLeftPct: number; // 0 .. 25
  watermarkRemovalMasks: WatermarkMaskBox[];
  textLayers?: VideoTextOverlayLayer[];
  lutPreset: LutPreset;
  brightness: number; // 0.6 .. 1.5 (1 default)
  contrast: number; // 0.6 .. 1.6 (1 default)
  saturation: number; // 0.4 .. 1.8 (1 default)
  warmth?: number; // -0.5 .. +0.5 (0 default)
  vignette?: number; // 0 .. 1 (0 default)
  sharpness: number; // 0 .. 1 (0 default)
  audioGainBoost: number; // 100 .. 220 (%)
  bgmDucking?: number; // 0 .. 100 (%)
  lipSyncOffsetSec: number; // -3 .. +3
  trimStartSec: number; // 0+
  trimEndSec: number; // 0 means full duration
  brandWatermarkCorner: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'hidden';
  brandWatermarkSize: 'sm' | 'md' | 'lg';
  brandWatermarkOpacity: number; // 0.2 .. 1.0
  updatedAt: number;
}

export const DEFAULT_VIDEO_EDIT_PROFILE: Omit<VideoEditProfile, 'itemId' | 'updatedAt'> = {
  aspectRatio: 'original',
  zoom: 1,
  panX: 0,
  panY: 0,
  rotateDeg: 0,
  flipH: false,
  speedRate: 1,
  opacity: 100,
  aiEnhance: false,
  delogoEnabled: false,
  cropTopPct: 0,
  cropRightPct: 0,
  cropBottomPct: 0,
  cropLeftPct: 0,
  watermarkRemovalMasks: [],
  textLayers: [],
  lutPreset: 'original',
  brightness: 1,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  vignette: 0,
  sharpness: 0,
  audioGainBoost: 100,
  bgmDucking: 24,
  lipSyncOffsetSec: 0,
  trimStartSec: 0,
  trimEndSec: 0,
  brandWatermarkCorner: 'top-right',
  brandWatermarkSize: 'md',
  brandWatermarkOpacity: 0.92,
};

export function loadAllVideoEdits(): Record<string, VideoEditProfile> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VIDEO_EDITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, VideoEditProfile>) : {};
  } catch {
    return {};
  }
}

export function getVideoEditForItem(itemId: string): VideoEditProfile | null {
  if (!itemId) return null;
  const all = loadAllVideoEdits();
  if (all[itemId]) return all[itemId];
  // Fallback wildcard match for drama-wide default if ep profile isn't overridden
  const dramaPrefix = itemId.split('::')[0];
  if (dramaPrefix && all[`${dramaPrefix}::all`]) {
    return all[`${dramaPrefix}::all`];
  }
  return null;
}

export function saveVideoEditForItem(profile: VideoEditProfile): Record<string, VideoEditProfile> {
  const all = loadAllVideoEdits();
  const next: Record<string, VideoEditProfile> = {
    ...all,
    [profile.itemId]: {
      ...DEFAULT_VIDEO_EDIT_PROFILE,
      ...profile,
      updatedAt: Date.now(),
    },
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(VIDEO_EDITS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(VIDEO_EDITS_UPDATED_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
    // Optional background cloud sync
    void saveSheetSnapshotToSupabase({ edits: next }, VIDEO_EDITS_SUPABASE_KEY);
  }
  return next;
}

export function deleteVideoEditForItem(itemId: string): Record<string, VideoEditProfile> {
  const all = loadAllVideoEdits();
  const next = { ...all };
  delete next[itemId];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(VIDEO_EDITS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(VIDEO_EDITS_UPDATED_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
    void saveSheetSnapshotToSupabase({ edits: next }, VIDEO_EDITS_SUPABASE_KEY);
  }
  return next;
}

export async function hydrateVideoEditsFromCloud(): Promise<Record<string, VideoEditProfile>> {
  const local = loadAllVideoEdits();
  try {
    const remote = await fetchSheetSnapshotFromSupabase(VIDEO_EDITS_SUPABASE_KEY);
    if (remote && remote.edits && typeof remote.edits === 'object') {
      const merged = { ...(remote.edits as Record<string, VideoEditProfile>), ...local };
      if (typeof window !== 'undefined') {
        localStorage.setItem(VIDEO_EDITS_STORAGE_KEY, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent(VIDEO_EDITS_UPDATED_EVENT, { detail: merged }));
      }
      return merged;
    }
  } catch {
    // keep local edits
  }
  return local;
}

export function buildVideoEditCssFilter(edit: VideoEditProfile | null | undefined, baseFilter = ''): string {
  const parts: string[] = [];
  if (baseFilter && baseFilter.trim()) parts.push(baseFilter.trim());
  if (!edit) return parts.join(' ');

  let b = edit.brightness ?? 1;
  let c = edit.contrast ?? 1;
  let s = edit.saturation ?? 1;
  let extra = '';

  if (edit.lutPreset === 'netflix_warm') {
    b *= 1.03;
    c *= 1.08;
    s *= 1.12;
    extra = 'sepia(0.09)';
  } else if (edit.lutPreset === 'cyber_neon') {
    b *= 1.02;
    c *= 1.14;
    s *= 1.24;
    extra = 'hue-rotate(-4deg)';
  } else if (edit.lutPreset === 'kdrama_soft') {
    b *= 1.06;
    c *= 0.96;
    s *= 1.08;
    extra = 'sepia(0.05)';
  }

  if (Math.abs(b - 1) > 0.005) parts.push(`brightness(${b.toFixed(2)})`);
  if (Math.abs(c - 1) > 0.005) parts.push(`contrast(${c.toFixed(2)})`);
  if (Math.abs(s - 1) > 0.005) parts.push(`saturate(${s.toFixed(2)})`);
  const warmthVal = edit.warmth ?? 0;
  if (warmthVal > 0.02) {
    parts.push(`sepia(${Math.min(0.45, warmthVal * 0.45).toFixed(2)})`);
  } else if (warmthVal < -0.02) {
    parts.push(`hue-rotate(${Math.max(-24, Math.round(warmthVal * 32))}deg)`);
  }
  if (extra) parts.push(extra);
  if ((edit.sharpness || 0) > 0.15) {
    parts.push('url(#asiaflix-ultra-sharp)');
  }
  return parts.join(' ');
}

export function buildVideoTransformStyle(edit: VideoEditProfile | null | undefined): {
  transform: string;
  clipPath?: string;
  opacity?: number;
} {
  if (!edit) return { transform: 'translateZ(0)' };
  const zoom = Math.max(0.1, Math.min(3.0, edit.zoom || 1));
  const panX = Math.max(-50, Math.min(50, edit.panX || 0));
  const panY = Math.max(-50, Math.min(50, edit.panY || 0));
  const rotateDeg = Number.isFinite(edit.rotateDeg) ? Number(edit.rotateDeg) : 0;
  const flipPart = edit.flipH ? 'scaleX(-1)' : '';
  const rotatePart = Math.abs(rotateDeg) > 0.1 ? `rotate(${rotateDeg}deg)` : '';
  const aspectStretch =
    edit.aspectRatio === '21:9'
      ? 'scale(1.18)'
      : edit.aspectRatio === '4:3'
      ? 'scaleX(0.88)'
      : edit.aspectRatio === '1:1'
      ? 'scaleX(0.75)'
      : '';

  const top = Math.max(0, Math.min(35, edit.cropTopPct || 0));
  const right = Math.max(0, Math.min(35, edit.cropRightPct || 0));
  const bottom = Math.max(0, Math.min(35, edit.cropBottomPct || 0));
  const left = Math.max(0, Math.min(35, edit.cropLeftPct || 0));
  const hasCrop = top > 0 || right > 0 || bottom > 0 || left > 0;
  const opacityVal =
    typeof edit.opacity === 'number' && edit.opacity < 100
      ? Math.max(0, Math.min(1, edit.opacity / 100))
      : undefined;

  return {
    transform: `translate(${panX}%, ${panY}%) scale(${zoom}) ${rotatePart} ${flipPart} ${aspectStretch} translateZ(0)`.replace(/\s+/g, ' ').trim(),
    clipPath: hasCrop ? `inset(${top}% ${right}% ${bottom}% ${left}%)` : undefined,
    opacity: opacityVal,
  };
}

/**
 * Live HTML5 Canvas neighbor-border color-interpolation / feathered blur inpainting
 * to seamlessly patch third-party corner watermarks out of live video frames.
 */
export function paintDelogoOverlay(
  canvas: HTMLCanvasElement | null,
  mediaEl: HTMLVideoElement | HTMLImageElement | null,
  masks: WatermarkMaskBox[] | undefined
): void {
  if (!canvas || !mediaEl || !masks || masks.length === 0) {
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    return;
  }

  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  // Offscreen scratch buffer for clean neighbor sampling without self-contamination
  const scratchW = Math.min(320, w);
  const scratchH = Math.min(180, h);
  try {
    // Draw media frame at low-res offscreen first or directly per mask
    const temp = document.createElement('canvas');
    temp.width = scratchW;
    temp.height = scratchH;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;

    tCtx.drawImage(mediaEl, 0, 0, scratchW, scratchH);

    for (const mask of masks) {
      const mx = Math.max(0, Math.min(w - 4, (mask.xPct / 100) * w));
      const my = Math.max(0, Math.min(h - 4, (mask.yPct / 100) * h));
      const mw = Math.max(8, Math.min(w - mx, (mask.wPct / 100) * w));
      const mh = Math.max(8, Math.min(h - my, (mask.hPct / 100) * h));

      const sx = Math.max(0, Math.floor((mask.xPct / 100) * scratchW));
      const sy = Math.max(0, Math.floor((mask.yPct / 100) * scratchH));
      const sw = Math.max(4, Math.min(scratchW - sx, Math.ceil((mask.wPct / 100) * scratchW)));
      const sh = Math.max(4, Math.min(scratchH - sy, Math.ceil((mask.hPct / 100) * scratchH)));

      // Sample thin perimeter pixels around the mask box and interpolate smoothly
      const sampleRing = (rx: number, ry: number, rw: number, rh: number): [number, number, number] => {
        try {
          const data = tCtx.getImageData(
            Math.max(0, Math.min(scratchW - 1, rx)),
            Math.max(0, Math.min(scratchH - 1, ry)),
            Math.max(1, rw),
            Math.max(1, rh)
          ).data;
          let r = 0;
          let g = 0;
          let b = 0;
          const count = Math.max(1, data.length / 4);
          for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
          }
          return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
        } catch {
          return [16, 16, 22];
        }
      };

      const topC = sampleRing(sx, Math.max(0, sy - 4), sw, 3);
      const botC = sampleRing(sx, Math.min(scratchH - 4, sy + sh + 1), sw, 3);
      const leftC = sampleRing(Math.max(0, sx - 4), sy, 3, sh);
      const rightC = sampleRing(Math.min(scratchW - 4, sx + sw + 1), sy, 3, sh);

      ctx.save();
      const feather = Math.max(2, Math.min(20, mask.feather || 8));
      const radius = Math.min(12, mw * 0.2, mh * 0.2);

      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, radius);
      ctx.clip();

      if (mask.mode === 'blur-blend') {
        ctx.filter = `blur(${Math.max(10, feather + 4)}px) brightness(0.95)`;
        ctx.drawImage(
          temp,
          Math.max(0, sx - 4),
          Math.max(0, sy - 4),
          Math.min(scratchW, sw + 8),
          Math.min(scratchH, sh + 8),
          mx - 6,
          my - 6,
          mw + 12,
          mh + 12
        );
        ctx.filter = 'none';
      }

      // Bilinear gradient from top-left-right-bottom border colors
      const vGrad = ctx.createLinearGradient(mx, my, mx, my + mh);
      vGrad.addColorStop(0, `rgba(${topC[0]}, ${topC[1]}, ${topC[2]}, ${mask.mode === 'inpaint' ? 0.96 : 0.45})`);
      vGrad.addColorStop(1, `rgba(${botC[0]}, ${botC[1]}, ${botC[2]}, ${mask.mode === 'inpaint' ? 0.96 : 0.45})`);
      ctx.fillStyle = vGrad;
      ctx.fillRect(mx, my, mw, mh);

      const hGrad = ctx.createLinearGradient(mx, my, mx + mw, my);
      hGrad.addColorStop(0, `rgba(${leftC[0]}, ${leftC[1]}, ${leftC[2]}, 0.55)`);
      hGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
      hGrad.addColorStop(1, `rgba(${rightC[0]}, ${rightC[1]}, ${rightC[2]}, 0.55)`);
      ctx.fillStyle = hGrad;
      ctx.fillRect(mx, my, mw, mh);
      ctx.restore();
    }
  } catch {
    // Cross-origin video frames without CORS fall back cleanly to frosted backdrop mask boxes in JSX
  }
}

// =========================================================================
// App-Only Video Streaming Detection & Deep-Link Launcher Helpers
// =========================================================================

export function isRunningInInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    if (
      searchParams.get('app_mode') === '1' ||
      searchParams.get('mode') === 'standalone' ||
      searchParams.get('app') === '1'
    ) {
      localStorage.setItem('asiaflix_native_app_shell', 'true');
      return true;
    }

    const mediaStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
      window.matchMedia?.('(display-mode: minimal-ui)').matches;

    const iosStandalone = Boolean((navigator as unknown as { standalone?: boolean }).standalone);
    const referrerApp =
      typeof document !== 'undefined' && document.referrer.startsWith('android-app://');
    const cachedNativeShell = localStorage.getItem('asiaflix_native_app_shell') === 'true';
    const isApkWebView =
      /AsiaFlixPrimeApp|AsiaFlixWebView|wv\)/i.test(navigator.userAgent || '') ||
      Boolean((window as unknown as { AsiaFlixAndroid?: unknown }).AsiaFlixAndroid);

    return Boolean(mediaStandalone || iosStandalone || referrerApp || cachedNativeShell || isApkWebView);
  } catch {
    return false;
  }
}

export function buildAppDeepLink(params: {
  seriesTitle?: string;
  dramaId?: string;
  epNum?: number | string | null;
  track?: AudioType | string | null;
  musicId?: string | null;
  clipId?: string | null;
  timestampSec?: number | null;
}): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://asiaflixprime.pages.dev';
  const qs = new URLSearchParams();
  qs.set('app_mode', '1');
  if (params.seriesTitle) {
    qs.set('series', createDramaSlug({ title: params.seriesTitle }));
  } else if (params.dramaId) {
    qs.set('series', params.dramaId);
  }
  if (params.epNum !== undefined && params.epNum !== null && String(params.epNum).trim() !== '') {
    qs.set('ep', String(params.epNum));
  }
  if (params.track) qs.set('track', String(params.track));
  if (params.musicId) qs.set('music', params.musicId);
  if (params.clipId) qs.set('clip', params.clipId);
  if (params.timestampSec && params.timestampSec > 0) {
    qs.set('t', String(Math.floor(params.timestampSec)));
  }
  return `${origin}/?${qs.toString()}`;
}

export function openTelegramDeepLink(rawUrl: string): void {
  if (typeof window === 'undefined' || !rawUrl) return;
  const cleanUrl = rawUrl.trim();
  const handleMatch = cleanUrl.match(/https?:\/\/t\.me\/([a-zA-Z0-9_]+)(?:\/(\d+))?/i);
  if (handleMatch && !cleanUrl.includes('/+') && !handleMatch[1].startsWith('joinchat')) {
    const domain = handleMatch[1];
    const post = handleMatch[2];
    const tgUri = post
      ? `tg://resolve?domain=${encodeURIComponent(domain)}&post=${encodeURIComponent(post)}`
      : `tg://resolve?domain=${encodeURIComponent(domain)}`;
    try {
      const link = document.createElement('a');
      link.href = tgUri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {}
    window.setTimeout(() => {
      window.open(cleanUrl, '_blank', 'noopener,noreferrer');
    }, 450);
    return;
  }
  window.open(cleanUrl, '_blank', 'noopener,noreferrer');
}

// =========================================================================
// Active Screen-Recording Detection Popup & 6-Min/Day User Quota Guard Hook
// =========================================================================

export const DAILY_SCREEN_RECORD_QUOTA_SECONDS = 360; // 6 minutes / day for regular users

function getTodayRecordQuotaKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `asiaflix_screen_record_used_${y}-${m}-${d}`;
}

export function readDailyScreenRecordUsedSeconds(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(getTodayRecordQuotaKey());
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n >= 0 ? Math.min(DAILY_SCREEN_RECORD_QUOTA_SECONDS, n) : 0;
  } catch {
    return 0;
  }
}

export function writeDailyScreenRecordUsedSeconds(sec: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      getTodayRecordQuotaKey(),
      String(Math.max(0, Math.min(DAILY_SCREEN_RECORD_QUOTA_SECONDS, Math.floor(sec))))
    );
  } catch {}
}

export function formatRecordCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useDrmCaptureShield(options: {
  active: boolean;
  isAdminBypass?: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  audioRef?: RefObject<HTMLAudioElement | HTMLVideoElement | null>;
  voiceEngineRef?: RefObject<SubtitleVoiceEngine | null>;
  onBlocked?: (reason: string) => void;
}): {
  isBlackoutActive: boolean;
  isRecordingPromptOpen: boolean;
  isQuotaExhausted: boolean;
  isTimerRunning: boolean;
  usedSeconds: number;
  remainingSeconds: number;
  formattedRemaining: string;
  blockReason: string | null;
  triggerSupportRecordMode: () => void;
  confirmStartRecordingTimer: () => void;
  dismissPrompt: () => void;
  dismissBlackout: () => void;
} {
  const { active, isAdminBypass = false, videoRef, audioRef, voiceEngineRef, onBlocked } = options;
  const [usedSeconds, setUsedSeconds] = useState<number>(() => readDailyScreenRecordUsedSeconds());
  const [isRecordingPromptOpen, setIsRecordingPromptOpen] = useState(false);
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [blockReason, setBlockReason] = useState<string | null>(null);

  const pauseMediaOnly = () => {
    try {
      if (videoRef?.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      if (audioRef?.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      voiceEngineRef?.current?.onPausedOrEnded();
    } catch {}
  };

  const hardCutMedia = (reason: string) => {
    if (isAdminBypass) return;
    setIsTimerRunning(false);
    setIsRecordingPromptOpen(false);
    setIsQuotaExhausted(true);
    setBlockReason(reason);
    try {
      if (videoRef?.current) {
        videoRef.current.muted = true;
        videoRef.current.volume = 0;
        videoRef.current.pause();
      }
      if (audioRef?.current) {
        audioRef.current.muted = true;
        audioRef.current.volume = 0;
        audioRef.current.pause();
      }
      voiceEngineRef?.current?.onPausedOrEnded();
    } catch {}
    onBlocked?.(reason);
  };

  const handleCaptureDetected = (reason: string) => {
    if (isAdminBypass) return;
    const currentUsed = readDailyScreenRecordUsedSeconds();
    setUsedSeconds(currentUsed);
    if (currentUsed >= DAILY_SCREEN_RECORD_QUOTA_SECONDS) {
      hardCutMedia(reason || 'Daily Screen Recording Limit Reached (6 Min / Day).');
      return;
    }
    if (isTimerRunning) {
      // User already confirmed & active 6-minute timer is counting down
      return;
    }
    pauseMediaOnly();
    setBlockReason(reason);
    setIsRecordingPromptOpen(true);
  };

  useEffect(() => {
    if (!isTimerRunning || !active || isAdminBypass) return;
    const id = window.setInterval(() => {
      setUsedSeconds((prev) => {
        const next = prev + 1;
        writeDailyScreenRecordUsedSeconds(next);
        if (next >= DAILY_SCREEN_RECORD_QUOTA_SECONDS) {
          window.clearInterval(id);
          hardCutMedia('Daily Screen Recording Limit Reached (6 Min / Day).');
          return DAILY_SCREEN_RECORD_QUOTA_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerRunning, active, isAdminBypass]);

  useEffect(() => {
    if (!active || isAdminBypass || typeof window === 'undefined') {
      setIsRecordingPromptOpen(false);
      setIsQuotaExhausted(false);
      setIsTimerRunning(false);
      setBlockReason(null);
      return;
    }

    // 1. Intercept navigator.mediaDevices.getDisplayMedia active screen recording
    const md = navigator.mediaDevices as unknown as {
      getDisplayMedia?: (constraints?: MediaStreamConstraints) => Promise<MediaStream>;
      __asiaflixOrigGetDisplayMedia?: (constraints?: MediaStreamConstraints) => Promise<MediaStream>;
    } | undefined;

    if (md && typeof md.getDisplayMedia === 'function') {
      if (!md.__asiaflixOrigGetDisplayMedia) {
        md.__asiaflixOrigGetDisplayMedia = md.getDisplayMedia.bind(md);
      }
      const orig = md.__asiaflixOrigGetDisplayMedia;
      md.getDisplayMedia = async (constraints?: MediaStreamConstraints) => {
        handleCaptureDetected('Screen recording detected via browser capture.');
        const stream = await orig(constraints);
        stream.getTracks().forEach((t) => {
          t.addEventListener('ended', () => {
            setIsTimerRunning(false);
          });
        });
        return stream;
      };
    }

    // 2. Intercept RTCPeerConnection display-capture tracks
    const OrigRTCPeer = (window as unknown as { RTCPeerConnection?: typeof RTCPeerConnection }).RTCPeerConnection;
    const origAddTrack = OrigRTCPeer?.prototype?.addTrack;
    if (OrigRTCPeer && origAddTrack && !(origAddTrack as unknown as { __afPatched?: boolean }).__afPatched) {
      const patched = function (this: RTCPeerConnection, track: MediaStreamTrack, ...streams: MediaStream[]) {
        if (
          track?.kind === 'video' &&
          /screen|window|monitor|display/i.test(`${track.label} ${(track.getSettings?.() as { displaySurface?: string })?.displaySurface || ''}`)
        ) {
          handleCaptureDetected('Screen capture WebRTC session detected.');
        }
        return origAddTrack.apply(this, [track, ...streams]);
      };
      (patched as unknown as { __afPatched?: boolean }).__afPatched = true;
      OrigRTCPeer.prototype.addTrack = patched;
    }

    // 3. Screenshot / Snipping Tool keyboard shortcuts
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44;
      const isWinSnip = (e.metaKey || e.ctrlKey) && e.shiftKey && (k === 's' || k === 'r' || k === '3' || k === '4' || k === '5');
      if (isPrintScreen || isWinSnip) {
        e.preventDefault();
        e.stopPropagation();
        handleCaptureDetected('Screen capture shortcut detected.');
      }
    };

    // 4. Monitor Remote Playback / AirPlay / Cast screen sharing
    const vid = videoRef?.current as (HTMLVideoElement & {
      remote?: { state?: string; addEventListener?: (t: string, cb: () => void) => void; removeEventListener?: (t: string, cb: () => void) => void };
    }) | null;
    const onRemoteState = () => {
      const st = vid?.remote?.state;
      if (st === 'connecting' || st === 'connected') {
        handleCaptureDetected('External screen mirroring detected.');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    vid?.remote?.addEventListener?.('connecting', onRemoteState);
    vid?.remote?.addEventListener?.('connect', onRemoteState);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      vid?.remote?.removeEventListener?.('connecting', onRemoteState);
      vid?.remote?.removeEventListener?.('connect', onRemoteState);
    };
  }, [active, isAdminBypass, isTimerRunning]);

  const remainingSeconds = Math.max(0, DAILY_SCREEN_RECORD_QUOTA_SECONDS - usedSeconds);

  return {
    isBlackoutActive: isQuotaExhausted && !isAdminBypass,
    isRecordingPromptOpen: isRecordingPromptOpen && !isAdminBypass,
    isQuotaExhausted: isQuotaExhausted && !isAdminBypass,
    isTimerRunning: isTimerRunning && !isAdminBypass,
    usedSeconds,
    remainingSeconds,
    formattedRemaining: formatRecordCountdown(remainingSeconds),
    blockReason,
    triggerSupportRecordMode: () => {
      handleCaptureDetected('Screen Recording Support Mode activated.');
    },
    confirmStartRecordingTimer: () => {
      const currentUsed = readDailyScreenRecordUsedSeconds();
      setUsedSeconds(currentUsed);
      if (currentUsed >= DAILY_SCREEN_RECORD_QUOTA_SECONDS && !isAdminBypass) {
        hardCutMedia('Daily Screen Recording Limit Reached (6 Min / Day).');
        return;
      }
      setIsRecordingPromptOpen(false);
      setIsQuotaExhausted(false);
      setIsTimerRunning(true);
      setBlockReason(null);
      try {
        if (videoRef?.current) {
          videoRef.current.muted = false;
          if (videoRef.current.volume === 0) videoRef.current.volume = 1;
          videoRef.current.play().catch(() => {});
        }
        if (audioRef?.current) {
          audioRef.current.muted = false;
          if (audioRef.current.volume === 0) audioRef.current.volume = 1;
        }
      } catch {}
    },
    dismissPrompt: () => {
      setIsRecordingPromptOpen(false);
      setBlockReason(null);
    },
    dismissBlackout: () => {
      setIsQuotaExhausted(false);
      setIsRecordingPromptOpen(false);
      setIsTimerRunning(false);
      setBlockReason(null);
      try {
        if (videoRef?.current) {
          videoRef.current.muted = false;
          if (videoRef.current.volume === 0) videoRef.current.volume = 1;
        }
        if (audioRef?.current) {
          audioRef.current.muted = false;
          if (audioRef.current.volume === 0) audioRef.current.volume = 1;
        }
      } catch {}
    },
  };
}

// =========================================================================
// App Install Controller (ON / OFF) & Master PIN Lock Shield (SHA-256)
// =========================================================================

export const APP_INSTALL_ENABLED_KEY = 'asiaflix_install_enabled';
export const APP_INSTALL_EVENT = 'asiaflix-install-controller-updated';

export function isAppInstallEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(APP_INSTALL_ENABLED_KEY);
    if (raw === null) return true;
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setAppInstallEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_INSTALL_ENABLED_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(APP_INSTALL_EVENT, { detail: enabled }));
  } catch {}
}

export function useAppInstallEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() => isAppInstallEnabled());
  useEffect(() => {
    const sync = () => setEnabled(isAppInstallEnabled());
    window.addEventListener(APP_INSTALL_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(APP_INSTALL_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return enabled;
}

export const APP_LOCK_CONFIG_KEY = 'asiaflix_app_lock_config_v1';
export const APP_LOCK_EVENT = 'asiaflix-app-lock-updated';
export const APP_LOCK_UNLOCKED_SESSION_KEY = 'asiaflix_app_lock_unlocked_session_v1';

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string; // `${saltHex}:${sha256Hex}`
  updatedAt: number;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getAppLockConfig(): AppLockConfig {
  if (typeof window === 'undefined') return { enabled: false, pinHash: '', updatedAt: 0 };
  try {
    const raw = localStorage.getItem(APP_LOCK_CONFIG_KEY);
    if (!raw) return { enabled: false, pinHash: '', updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed?.enabled && parsed?.pinHash),
      pinHash: typeof parsed?.pinHash === 'string' ? parsed.pinHash : '',
      updatedAt: Number(parsed?.updatedAt) || 0,
    };
  } catch {
    return { enabled: false, pinHash: '', updatedAt: 0 };
  }
}

export async function saveAppLockConfig(params: {
  enabled: boolean;
  pin?: string;
}): Promise<AppLockConfig> {
  const prev = getAppLockConfig();
  let nextPinHash = prev.pinHash;
  if (params.pin && /^\d{4,6}$/.test(params.pin.trim())) {
    const salt = generateSaltHex();
    const hash = await sha256Hex(`${salt}:${params.pin.trim()}`);
    nextPinHash = `${salt}:${hash}`;
  }
  const next: AppLockConfig = {
    enabled: Boolean(params.enabled && nextPinHash),
    pinHash: nextPinHash,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(APP_LOCK_CONFIG_KEY, JSON.stringify(next));
      if (!next.enabled) {
        sessionStorage.removeItem(APP_LOCK_UNLOCKED_SESSION_KEY);
      } else if (params.pin) {
        // Keep admin session unlocked after configuring new PIN so admin isn't locked out mid-edit
        sessionStorage.setItem(APP_LOCK_UNLOCKED_SESSION_KEY, '1');
      }
      window.dispatchEvent(new CustomEvent(APP_LOCK_EVENT, { detail: next }));
    } catch {}
  }
  return next;
}

export async function verifyAppLockPin(candidatePin: string): Promise<boolean> {
  const clean = candidatePin.trim();
  if (!/^\d{4,6}$/.test(clean)) return false;
  const cfg = getAppLockConfig();
  if (!cfg.pinHash || !cfg.pinHash.includes(':')) return false;
  const [salt, expected] = cfg.pinHash.split(':');
  const computed = await sha256Hex(`${salt}:${clean}`);
  return computed === expected;
}

export function isAppLockUnlockedInSession(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return sessionStorage.getItem(APP_LOCK_UNLOCKED_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAppLockUnlockedInSession(unlocked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (unlocked) {
      sessionStorage.setItem(APP_LOCK_UNLOCKED_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(APP_LOCK_UNLOCKED_SESSION_KEY);
    }
    window.dispatchEvent(new CustomEvent(APP_LOCK_EVENT));
  } catch {}
}

export function useAppLockState(): {
  config: AppLockConfig;
  isLocked: boolean;
  unlockSession: () => void;
  lockSession: () => void;
} {
  const [config, setConfig] = useState<AppLockConfig>(() => getAppLockConfig());
  const [sessionUnlocked, setSessionUnlocked] = useState<boolean>(() => isAppLockUnlockedInSession());

  useEffect(() => {
    const sync = () => {
      setConfig(getAppLockConfig());
      setSessionUnlocked(isAppLockUnlockedInSession());
    };
    window.addEventListener(APP_LOCK_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(APP_LOCK_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    config,
    isLocked: config.enabled && Boolean(config.pinHash) && !sessionUnlocked,
    unlockSession: () => {
      setAppLockUnlockedInSession(true);
      setSessionUnlocked(true);
    },
    lockSession: () => {
      setAppLockUnlockedInSession(false);
      setSessionUnlocked(false);
    },
  };
}
