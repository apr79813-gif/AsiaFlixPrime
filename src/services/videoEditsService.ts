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

export interface VideoEditProfile {
  itemId: string; // e.g. `${dramaId}::ep${epNum}` or `${dramaId}::movie` or `afm::${trackId}` or `clip::${clipId}`
  itemTitle?: string;
  aspectRatio: AspectRatioPreset;
  zoom: number; // 1.0 - 2.5
  panX: number; // -50 .. +50 (%)
  panY: number; // -50 .. +50 (%)
  cropTopPct: number; // 0 .. 25
  cropRightPct: number; // 0 .. 25
  cropBottomPct: number; // 0 .. 25
  cropLeftPct: number; // 0 .. 25
  watermarkRemovalMasks: WatermarkMaskBox[];
  lutPreset: LutPreset;
  brightness: number; // 0.6 .. 1.5 (1 default)
  contrast: number; // 0.6 .. 1.6 (1 default)
  saturation: number; // 0.4 .. 1.8 (1 default)
  sharpness: number; // 0 .. 1 (0 default)
  audioGainBoost: number; // 100 .. 220 (%)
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
  cropTopPct: 0,
  cropRightPct: 0,
  cropBottomPct: 0,
  cropLeftPct: 0,
  watermarkRemovalMasks: [],
  lutPreset: 'original',
  brightness: 1,
  contrast: 1,
  saturation: 1,
  sharpness: 0,
  audioGainBoost: 100,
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
  if (extra) parts.push(extra);
  if ((edit.sharpness || 0) > 0.15) {
    parts.push('url(#asiaflix-ultra-sharp)');
  }
  return parts.join(' ');
}

export function buildVideoTransformStyle(edit: VideoEditProfile | null | undefined): {
  transform: string;
  clipPath?: string;
} {
  if (!edit) return { transform: 'translateZ(0)' };
  const zoom = Math.max(1, Math.min(2.6, edit.zoom || 1));
  const panX = Math.max(-50, Math.min(50, edit.panX || 0));
  const panY = Math.max(-50, Math.min(50, edit.panY || 0));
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

  return {
    transform: `translate(${panX}%, ${panY}%) scale(${zoom}) ${aspectStretch} translateZ(0)`.trim(),
    clipPath: hasCrop ? `inset(${top}% ${right}% ${bottom}% ${left}%)` : undefined,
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
// Active Screen-Recording / Screenshot Blackout + Audio Cut Guard Hook
// =========================================================================

export function useDrmCaptureShield(options: {
  active: boolean;
  isAdminBypass?: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  audioRef?: RefObject<HTMLAudioElement | HTMLVideoElement | null>;
  voiceEngineRef?: RefObject<SubtitleVoiceEngine | null>;
  onBlocked?: (reason: string) => void;
}): {
  isBlackoutActive: boolean;
  blockReason: string | null;
  dismissBlackout: () => void;
} {
  const { active, isAdminBypass = false, videoRef, audioRef, voiceEngineRef, onBlocked } = options;
  const [isBlackoutActive, setIsBlackoutActive] = useState(false);
  const [blockReason, setBlockReason] = useState<string | null>(null);

  const hardCutMedia = (reason: string) => {
    if (isAdminBypass) return;
    setBlockReason(reason);
    setIsBlackoutActive(true);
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
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    onBlocked?.(reason);
  };

  useEffect(() => {
    if (!active || isAdminBypass || typeof window === 'undefined') {
      setIsBlackoutActive(false);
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
        hardCutMedia('Screen recording blocked by AsiaFlix DRM Shield.');
        const stream = await orig(constraints);
        stream.getTracks().forEach((t) => {
          t.addEventListener('ended', () => {
            setIsBlackoutActive(false);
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
          hardCutMedia('Active screen-capture WebRTC stream detected.');
        }
        return origAddTrack.apply(this, [track, ...streams]);
      };
      (patched as unknown as { __afPatched?: boolean }).__afPatched = true;
      OrigRTCPeer.prototype.addTrack = patched;
    }

    // 3. Screenshot / DevTools keyboard combinations + contextmenu/drag protection
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44;
      const isWinSnip = (e.metaKey || e.ctrlKey) && e.shiftKey && (k === 's' || k === 'r' || k === '4' || k === '5');
      const isDevTools =
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) ||
        e.key === 'F12';
      if (isPrintScreen || isWinSnip || isDevTools) {
        e.preventDefault();
        e.stopPropagation();
        hardCutMedia('Protected Stream: Screen Capture & Recording Disabled.');
      }
    };

    // 4. Visibility / focus drops (Android system screenshot/recorder notification shade, switching into recorder)
    const onVisibilityChange = () => {
      if (document.hidden) {
        hardCutMedia('Stream protected while window is hidden or backgrounded.');
      }
    };

    const onBlur = () => {
      // Short grace check: only trigger on actual window blur away from document
      window.setTimeout(() => {
        if (!document.hasFocus() && document.visibilityState === 'hidden') {
          hardCutMedia('Screen Capture Protection Active.');
        }
      }, 120);
    };

    // 5. Monitor Remote Playback / AirPlay / Cast screen sharing
    const vid = videoRef?.current as (HTMLVideoElement & {
      remote?: { state?: string; addEventListener?: (t: string, cb: () => void) => void; removeEventListener?: (t: string, cb: () => void) => void };
    }) | null;
    const onRemoteState = () => {
      const st = vid?.remote?.state;
      if (st === 'connecting' || st === 'connected') {
        hardCutMedia('External screen casting/mirroring is restricted for protected titles.');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    vid?.remote?.addEventListener?.('connecting', onRemoteState);
    vid?.remote?.addEventListener?.('connect', onRemoteState);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      vid?.remote?.removeEventListener?.('connecting', onRemoteState);
      vid?.remote?.removeEventListener?.('connect', onRemoteState);
    };
  }, [active, isAdminBypass]);

  return {
    isBlackoutActive: isBlackoutActive && !isAdminBypass,
    blockReason,
    dismissBlackout: () => {
      setIsBlackoutActive(false);
      setBlockReason(null);
      if (videoRef?.current) {
        videoRef.current.muted = false;
        videoRef.current.volume = 1;
      }
      if (audioRef?.current) {
        audioRef.current.muted = false;
        audioRef.current.volume = 1;
      }
    },
  };
}
