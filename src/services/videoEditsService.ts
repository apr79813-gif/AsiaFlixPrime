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
  // Expanded CapCut / Canva Pro Tool Properties
  filterPreset?: 'none' | 'vivid' | 'teal_orange' | 'bw_noir' | 'vintage_film' | 'anime_pop';
  filterIntensity?: number; // 0 .. 100
  effectPreset?: 'none' | 'dream_glow' | 'vhs_retro' | 'film_grain' | 'cinema_bloom';
  chromaKeyColor?: 'none' | 'green' | 'blue';
  chromaKeyTolerance?: number; // 0 .. 100
  transitionPreset?: 'none' | 'crossfade' | 'slide_left' | 'zoom_in' | 'flash_cut';
  titlePreset?: string;
  animationIn?: 'none' | 'fade_in' | 'zoom_in' | 'slide_up';
  animationOut?: 'none' | 'fade_out' | 'zoom_out';
  freezeFrameAtSec?: number | null;
  audioExtracted?: boolean;
  stickers?: Array<{ id: string; emoji: string; xPct: number; yPct: number; scale?: number }>;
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
  filterPreset: 'none',
  filterIntensity: 100,
  effectPreset: 'none',
  chromaKeyColor: 'none',
  chromaKeyTolerance: 40,
  transitionPreset: 'none',
  titlePreset: '',
  animationIn: 'none',
  animationOut: 'none',
  freezeFrameAtSec: null,
  audioExtracted: false,
  stickers: [],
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
  if (edit.filterPreset && edit.filterPreset !== 'none') {
    const k = Math.max(0.2, Math.min(1, (edit.filterIntensity ?? 100) / 100));
    if (edit.filterPreset === 'vivid') parts.push(`saturate(${(1 + 0.45 * k).toFixed(2)}) contrast(${(1 + 0.14 * k).toFixed(2)})`);
    else if (edit.filterPreset === 'teal_orange') parts.push(`contrast(${(1 + 0.16 * k).toFixed(2)}) saturate(${(1 + 0.22 * k).toFixed(2)}) hue-rotate(${Math.round(-8 * k)}deg)`);
    else if (edit.filterPreset === 'bw_noir') parts.push(`grayscale(${k.toFixed(2)}) contrast(${(1 + 0.28 * k).toFixed(2)})`);
    else if (edit.filterPreset === 'vintage_film') parts.push(`sepia(${(0.45 * k).toFixed(2)}) contrast(${(1 + 0.08 * k).toFixed(2)})`);
    else if (edit.filterPreset === 'anime_pop') parts.push(`saturate(${(1 + 0.55 * k).toFixed(2)}) brightness(${(1 + 0.07 * k).toFixed(2)})`);
  }
  if (edit.effectPreset && edit.effectPreset !== 'none') {
    if (edit.effectPreset === 'dream_glow') parts.push('brightness(1.07) saturate(1.12) contrast(0.95)');
    else if (edit.effectPreset === 'vhs_retro') parts.push('contrast(1.18) saturate(1.25) sepia(0.18)');
    else if (edit.effectPreset === 'cinema_bloom') parts.push('brightness(1.05) contrast(1.12)');
  }
  if ((edit.sharpness || 0) > 0.15) {
    parts.push(`contrast(${(1 + Math.min(0.14, (edit.sharpness || 0) * 0.12)).toFixed(2)}) saturate(${(1 + Math.min(0.12, (edit.sharpness || 0) * 0.1)).toFixed(2)})`);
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

  const scratchW = Math.min(320, w);
  const scratchH = Math.min(180, h);
  try {
    const temp = document.createElement('canvas');
    temp.width = scratchW;
    temp.height = scratchH;
    const tCtx = temp.getContext('2d', { willReadFrequently: true });
    if (!tCtx) return;

    tCtx.drawImage(mediaEl, 0, 0, scratchW, scratchH);

    for (const mask of masks) {
      const mx = Math.max(0, Math.min(w - 4, (mask.xPct / 100) * w));
      const my = Math.max(0, Math.min(h - 4, (mask.yPct / 100) * h));
      const mw = Math.max(8, Math.min(w - mx, (mask.wPct / 100) * w));
      const mh = Math.max(8, Math.min(h - my, (mask.hPct / 100) * h));

      const sx = Math.max(1, Math.floor((mask.xPct / 100) * scratchW));
      const sy = Math.max(1, Math.floor((mask.yPct / 100) * scratchH));
      const sw = Math.max(4, Math.min(scratchW - sx - 1, Math.ceil((mask.wPct / 100) * scratchW)));
      const sh = Math.max(4, Math.min(scratchH - sy - 1, Math.ceil((mask.hPct / 100) * scratchH)));

      // Multi-ring pixel-by-pixel perimeter color interpolation across mask interior (no solid dark block!)
      const frameData = tCtx.getImageData(0, 0, scratchW, scratchH).data;
      const samplePx = (px: number, py: number): [number, number, number] => {
        const cx = Math.max(0, Math.min(scratchW - 1, Math.round(px)));
        const cy = Math.max(0, Math.min(scratchH - 1, Math.round(py)));
        const off = (cy * scratchW + cx) * 4;
        return [frameData[off], frameData[off + 1], frameData[off + 2]];
      };

      const patchCanvas = document.createElement('canvas');
      patchCanvas.width = sw;
      patchCanvas.height = sh;
      const pCtx = patchCanvas.getContext('2d');
      if (pCtx) {
        const patchImg = pCtx.createImageData(sw, sh);
        const out = patchImg.data;
        const rxTop = Math.max(0, sy - 2);
        const rxBot = Math.min(scratchH - 1, sy + sh + 1);
        const rxLeft = Math.max(0, sx - 2);
        const rxRight = Math.min(scratchW - 1, sx + sw + 1);

        for (let y = 0; y < sh; y++) {
          const v = sh > 1 ? y / (sh - 1) : 0.5;
          const leftC = samplePx(rxLeft, sy + y);
          const rightC = samplePx(rxRight, sy + y);
          for (let x = 0; x < sw; x++) {
            const u = sw > 1 ? x / (sw - 1) : 0.5;
            const topC = samplePx(sx + x, rxTop);
            const botC = samplePx(sx + x, rxBot);

            // Inverse-distance weighting to all 4 nearest perimeter edges
            const wL = 1 / Math.max(0.08, u);
            const wR = 1 / Math.max(0.08, 1 - u);
            const wT = 1 / Math.max(0.08, v);
            const wB = 1 / Math.max(0.08, 1 - v);
            const wSum = wL + wR + wT + wB;

            const r = Math.round((leftC[0] * wL + rightC[0] * wR + topC[0] * wT + botC[0] * wB) / wSum);
            const g = Math.round((leftC[1] * wL + rightC[1] * wR + topC[1] * wT + botC[1] * wB) / wSum);
            const b = Math.round((leftC[2] * wL + rightC[2] * wR + topC[2] * wT + botC[2] * wB) / wSum);

            // Feathered alpha at perimeter edges so border blends seamlessly into video
            const edgeDist = Math.min(u, 1 - u, v, 1 - v);
            const alpha = edgeDist < 0.14 ? Math.round((edgeDist / 0.14) * 255) : 255;
            const idx = (y * sw + x) * 4;
            out[idx] = r;
            out[idx + 1] = g;
            out[idx + 2] = b;
            out[idx + 3] = alpha;
          }
        }
        pCtx.putImageData(patchImg, 0, 0);
      }

      ctx.save();
      const feather = Math.max(2, Math.min(20, mask.feather || 10));
      const radius = Math.min(14, mw * 0.22, mh * 0.22);
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, radius);
      ctx.clip();
      ctx.filter = `blur(${Math.max(4, Math.round(feather * 0.65))}px)`;
      ctx.drawImage(patchCanvas, mx - 2, my - 2, mw + 4, mh + 4);
      ctx.filter = 'none';
      ctx.restore();
    }
  } catch {
    // Cross-origin video frames without CORS fall back cleanly to feathered backdrop-filter blur in JSX
  }
}

// =========================================================================
// App-Only Video Streaming Detection & Deep-Link Launcher Helpers
// =========================================================================

export function isRunningInInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const isStandaloneDisplay =
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
      Boolean(window.matchMedia?.('(display-mode: fullscreen)').matches) ||
      Boolean(window.matchMedia?.('(display-mode: window-controls-overlay)').matches) ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone === true) ||
      (typeof document !== 'undefined' && document.referrer.includes('android-app://')) ||
      /AsiaFlixPrimeApp|AsiaFlixWebView/i.test(navigator.userAgent || '') ||
      Boolean((window as unknown as { AsiaFlixAndroid?: unknown }).AsiaFlixAndroid);

    const isDevPreviewPass =
      window.self !== window.top ||
      window.location.hostname.includes('aistudio') ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    const detected = Boolean(isStandaloneDisplay || isDevPreviewPass);
    if (!detected) {
      try {
        localStorage.removeItem('asiaflix_native_app_shell');
      } catch {
        // ignore storage errors
      }
    }
    return detected;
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
  onCaptureViolation?: (reason: string, type?: 'recording' | 'screenshot' | 'capture') => void;
}): {
  isBlackoutActive: boolean;
  isIosCapturedBlackout: boolean;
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
  const { active, isAdminBypass = false, videoRef, audioRef, voiceEngineRef, onBlocked, onCaptureViolation } = options;
  const [usedSeconds, setUsedSeconds] = useState<number>(() => readDailyScreenRecordUsedSeconds());
  const [isRecordingPromptOpen, setIsRecordingPromptOpen] = useState(false);
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const [isIosCapturedBlackout, setIsIosCapturedBlackout] = useState(false);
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
      setIsIosCapturedBlackout(false);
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

    const handleIosCaptureSignal = (isCaptured: boolean, type?: 'recording' | 'screenshot') => {
      if (isAdminBypass) return;
      if (isCaptured) {
        const msg =
          type === 'screenshot'
            ? 'Screen capture detected on iOS device.'
            : 'Screen recording detected on iOS device.';
        setIsIosCapturedBlackout(true);
        setBlockReason(msg);
        try {
          if (videoRef?.current) {
            videoRef.current.muted = true;
            videoRef.current.pause();
          }
          if (audioRef?.current) {
            audioRef.current.muted = true;
            audioRef.current.pause();
          }
          voiceEngineRef?.current?.onPausedOrEnded();
        } catch {}
        onBlocked?.(msg);
        onCaptureViolation?.(msg, type || 'recording');
      } else {
        setIsIosCapturedBlackout(false);
        setBlockReason((prev) => (prev && /iOS device/i.test(prev) ? null : prev));
      }
    };

    const w = window as unknown as {
      __ASIAFLIX_ON_IOS_CAPTURE__?: (isCaptured: boolean, type?: 'recording' | 'screenshot') => void;
    };
    const prevIosHandler = w.__ASIAFLIX_ON_IOS_CAPTURE__;
    w.__ASIAFLIX_ON_IOS_CAPTURE__ = handleIosCaptureSignal;

    const onIosCaptureEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ isCaptured?: boolean; type?: 'recording' | 'screenshot' }>).detail;
      const isCap = detail?.isCaptured !== false;
      handleIosCaptureSignal(isCap, detail?.type);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('asiaflix-ios-screen-captured', onIosCaptureEvent);
    vid?.remote?.addEventListener?.('connecting', onRemoteState);
    vid?.remote?.addEventListener?.('connect', onRemoteState);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('asiaflix-ios-screen-captured', onIosCaptureEvent);
      if (w.__ASIAFLIX_ON_IOS_CAPTURE__ === handleIosCaptureSignal) {
        w.__ASIAFLIX_ON_IOS_CAPTURE__ = prevIosHandler;
      }
      vid?.remote?.removeEventListener?.('connecting', onRemoteState);
      vid?.remote?.removeEventListener?.('connect', onRemoteState);
    };
  }, [active, isAdminBypass, isTimerRunning]);

  const remainingSeconds = Math.max(0, DAILY_SCREEN_RECORD_QUOTA_SECONDS - usedSeconds);

  return {
    isBlackoutActive: (isQuotaExhausted || isIosCapturedBlackout) && !isAdminBypass,
    isIosCapturedBlackout: isIosCapturedBlackout && !isAdminBypass,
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
      setIsIosCapturedBlackout(false);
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

export interface VirtualEnvDetectionResult {
  isVirtual: boolean;
  confidence: 'none' | 'low' | 'high';
  reasons: string[];
  renderer: string;
  vendor: string;
}

const VM_MARKER_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /swiftshader/i, label: 'swiftshader' },
  { re: /llvmpipe/i, label: 'llvmpipe' },
  { re: /softpipe/i, label: 'softpipe' },
  { re: /vmware/i, label: 'vmware' },
  { re: /svga3d/i, label: 'svga3d' },
  { re: /virtualbox|\bvbox\b/i, label: 'virtualbox' },
  { re: /parallels/i, label: 'parallels' },
  { re: /\bqemu\b/i, label: 'qemu' },
  { re: /\bbochs\b/i, label: 'bochs' },
  { re: /\bgoldfish\b/i, label: 'goldfish' },
  { re: /\branchu\b/i, label: 'ranchu' },
  { re: /bluestacks/i, label: 'bluestacks' },
  { re: /ldplayer/i, label: 'ldplayer' },
  { re: /\bnox\b|noxplayer/i, label: 'nox' },
  { re: /\bmemu\b/i, label: 'memu' },
  { re: /genymotion/i, label: 'genymotion' },
  { re: /hyper-v/i, label: 'hyper-v' },
  { re: /microsoft basic render/i, label: 'microsoft basic render' },
  { re: /headlesschrome/i, label: 'headlesschrome' },
  { re: /sdk_gphone/i, label: 'sdk_gphone' },
  { re: /\bvmos\b/i, label: 'vmos' },
];

export function detectVirtualEnvironment(): VirtualEnvDetectionResult {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isVirtual: false, confidence: 'none', reasons: [], renderer: '', vendor: '' };
  }

  const reasons: string[] = [];
  let renderer = '';
  let vendor = '';

  const win = window as unknown as {
    __ASIAFLIX_VIRTUAL_ENV__?: boolean;
    AsiaFlixNative?: { isVirtualEnvironment?: () => boolean };
  };

  if (win.__ASIAFLIX_VIRTUAL_ENV__ === true) {
    reasons.push('native_virtual_env_flag');
  }
  try {
    if (typeof win.AsiaFlixNative?.isVirtualEnvironment === 'function' && win.AsiaFlixNative.isVirtualEnvironment()) {
      reasons.push('android_native_vm_bridge');
    }
  } catch {
    // ignore bridge errors
  }

  if ((navigator as { webdriver?: boolean }).webdriver === true) {
    reasons.push('navigator_webdriver');
  }

  const ua = (navigator.userAgent || '').trim();
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string; architecture?: string; brands?: Array<{ brand?: string }> } }).userAgentData;
  const brandStr = Array.isArray(uaData?.brands) ? uaData.brands.map((b) => b?.brand || '').join(' ') : '';
  const combinedUa = `${ua} ${brandStr}`.trim();

  for (const m of VM_MARKER_PATTERNS) {
    if (m.re.test(combinedUa)) {
      reasons.push(`ua:${m.label}`);
    }
  }

  // Android x86_64 mismatch check
  const isAndroidUa = /android/i.test(ua);
  const arch = `${uaData?.architecture || ''} ${navigator.platform || ''}`.toLowerCase();
  if (isAndroidUa && /(x86_64|x86|i686|win32)/i.test(arch) && !/chromebook|cros/i.test(ua)) {
    reasons.push('android_x86_mismatch');
  }

  // Temporary WebGL context probe — released immediately
  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGLRenderingContext | null = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    gl = (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '').trim();
        renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').trim();
      } else {
        vendor = String(gl.getParameter(gl.VENDOR) || '').trim();
        renderer = String(gl.getParameter(gl.RENDERER) || '').trim();
      }
      const gpuText = `${vendor} ${renderer}`;
      for (const m of VM_MARKER_PATTERNS) {
        if (m.re.test(gpuText)) {
          reasons.push(`gpu:${m.label}`);
        }
      }
    }
  } catch {
    // ignore WebGL unavailability
  } finally {
    try {
      const loseExt = gl?.getExtension('WEBGL_lose_context');
      loseExt?.loseContext();
    } catch {
      // ignore
    }
    canvas = null;
    gl = null;
  }

  const uniqueReasons = Array.from(new Set(reasons));
  const isVirtual = uniqueReasons.length > 0;
  return {
    isVirtual,
    confidence: isVirtual ? 'high' : 'none',
    reasons: uniqueReasons,
    renderer,
    vendor,
  };
}

