import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Scissors,
  Trash2,
  Link2,
  Download,
  Film,
  Music2,
  SlidersHorizontal,
  Type,
  Crop,
  Palette,
  FolderOpen,
  X,
  Loader2,
  Sparkles,
  AlertCircle,
  Volume2,
  VolumeX,
  Zap,
  Plus,
  Copy,
  Check,
  ShieldCheck,
  Undo2,
  Redo2,
} from 'lucide-react';
import {
  AudioWatermarkConfig,
  DEFAULT_VOICE_STUDIO_OPTIONS,
  DubPartClip,
  ExportBitrateKbps,
  ExportFormat,
  FullTrackTimingReport,
  MissingDialogueGap,
  MonitorMode,
  OriginalSongZone,
  PitchGlitchZone,
  VoiceStudioAnalysisOptions,
  VoiceStudioMediaTrack,
  applyGentleDeClipper,
  autoAlignDubClipsToOriginal,
  autoCutOverlappingSeams,
  buildLiveMixBuffer,
  buildStitchedDubAnalysisMono,
  compareFullTrackTiming,
  compressAnyAudioFileToM4a,
  computeWatermarkTimestamps,
  decodeMediaToAudioBuffer,
  detectAudioPitchAndGlitchZones,
  detectMissingDialogues,
  detectOriginalSongZones,
  estimateCompressedSizeMB,
  formatTimestamp,
  getClipEffectiveDuration,
  isVideoFile,
  parseTimestampToSeconds,
  renderMasterEpisodeCompressed,
  sortFilesByTrailingPartNumber,
  splitClipAtTime,
  visualAutoAlignVideoClipsToOriginal,
} from '../services/voiceStudioEngine';
import {
  VideoCompressionMeta,
  VideoCompressionProgress,
  VideoCompressionResult,
  calculateCompressionPlan,
  compressVideoPreserveResolution,
  inspectVideoFileForCompression,
} from '../services/videoCompressorEngine';

type StudioMode = 'editor' | 'compressor' | 'video_compressor';
type InspectorTab = 'media' | 'crop' | 'filters' | 'text' | 'audio';
type BottomInspectorTab = 'missing_voice' | 'pitch_fix' | 'audio_watermark';
type AspectPreset = 'original' | '16:9' | '9:16' | '4:3' | '1:1';
type FilterPresetId = 'none' | 'cinema' | 'vivid' | 'warm_kdrama' | 'cool_noir' | 'vintage';

interface WatermarkCover {
  enabled: boolean;
  style: 'blur' | 'solid';
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  blurPx: number;
}

interface VideoFilterState {
  preset: FilterPresetId;
  brightness: number; // 50..150
  contrast: number; // 50..150
  saturation: number; // 0..200
  exposure: number; // -40..40
  blur: number; // 0..10
}

interface TextOverlayItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  xPct: number;
  yPct: number;
  fontSize: number;
  color: string;
  bgPill: boolean;
  bold: boolean;
  animStyle?: 'none' | 'fade' | 'pop' | 'slide_up' | 'typewriter';
}

interface VoiceStudioModalProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const FILTER_PRESETS: Record<FilterPresetId, { label: string; brightness: number; contrast: number; saturation: number; exposure: number; hue?: number; sepia?: number }> = {
  none: { label: 'None', brightness: 100, contrast: 100, saturation: 100, exposure: 0 },
  cinema: { label: 'Cinema', brightness: 96, contrast: 118, saturation: 92, exposure: -4 },
  vivid: { label: 'Vivid', brightness: 104, contrast: 112, saturation: 138, exposure: 4 },
  warm_kdrama: { label: 'Warm K-Drama', brightness: 105, contrast: 104, saturation: 112, exposure: 6, sepia: 18 },
  cool_noir: { label: 'Cool Noir', brightness: 94, contrast: 126, saturation: 55, exposure: -6 },
  vintage: { label: 'Vintage', brightness: 98, contrast: 96, saturation: 78, exposure: 2, sepia: 42 },
};

function buildCanvasFilterString(f: VideoFilterState): string {
  const presetMeta = FILTER_PRESETS[f.preset];
  const bright = Math.max(20, Math.min(220, f.brightness + f.exposure));
  const sepia = presetMeta.sepia ? ` sepia(${presetMeta.sepia}%)` : '';
  const blur = f.blur > 0 ? ` blur(${f.blur.toFixed(1)}px)` : '';
  return `brightness(${bright}%) contrast(${f.contrast}%) saturate(${f.saturation}%)${sepia}${blur}`;
}

export const VoiceStudioModal: React.FC<VoiceStudioModalProps> = ({ isOpen = true, onClose }) => {
  const [studioMode, setStudioMode] = useState<StudioMode>('editor');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('media');

  // Media tracks
  const [originalTrack, setOriginalTrack] = useState<VoiceStudioMediaTrack | null>(null);
  const [dubClips, setDubClips] = useState<DubPartClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [missingGaps, setMissingGaps] = useState<MissingDialogueGap[]>([]);
  const [songZones, setSongZones] = useState<OriginalSongZone[]>([]);
  const [options, setOptions] = useState<VoiceStudioAnalysisOptions>({ ...DEFAULT_VOICE_STUDIO_OPTIONS });
  const [introCutInput, setIntroCutInput] = useState('');

  // Full-Track Timing, Pitch/Glitch Detector & Custom Audio Watermark
  const [timingReport, setTimingReport] = useState<FullTrackTimingReport | null>(null);
  const [pitchIssues, setPitchIssues] = useState<PitchGlitchZone[]>([]);
  const [globalPitchSt, setGlobalPitchSt] = useState(0);
  const [bottomTab, setBottomTab] = useState<BottomInspectorTab>('missing_voice');
  const [wmStartInput, setWmStartInput] = useState('01:00');
  const [wmIntervalMin, setWmIntervalMin] = useState(8);
  const [watermarkConfig, setWatermarkConfig] = useState<AudioWatermarkConfig>({
    enabled: false,
    fileName: '',
    buffer: null,
    volume: 0.55,
    placementMode: 'smart_gaps',
    startOffsetSec: 60,
    intervalSec: 480,
    manualTimestampsSec: [],
    duckMainAudioPct: 18,
    fadeMs: 20,
  });

  // Track controls
  const [origMuted, setOrigMuted] = useState(false);
  const [dubMuted, setDubMuted] = useState(false);
  const [origVol, setOrigVol] = useState(1.0);
  const [dubVol, setDubVol] = useState(1.0);
  const [monitorMode, setMonitorMode] = useState<MonitorMode>('master');

  // Crop & Watermark
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>('original');
  const [zoomPct, setZoomPct] = useState(100);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [watermark, setWatermark] = useState<WatermarkCover>({
    enabled: false,
    style: 'blur',
    xPct: 68,
    yPct: 3,
    wPct: 29,
    hPct: 10,
    blurPx: 14,
  });
  const [extraWatermarks, setExtraWatermarks] = useState<Array<WatermarkCover & { id: string; label: string }>>([]);
  const [undoDepth, setUndoDepth] = useState(0);
  const [redoDepth, setRedoDepth] = useState(0);

  // Video Filters
  const [videoFilter, setVideoFilter] = useState<VideoFilterState>({
    preset: 'none',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    exposure: 0,
    blur: 0,
  });

  // Text Overlays
  const [textOverlays, setTextOverlays] = useState<TextOverlayItem[]>([]);
  const [newTextDraft, setNewTextDraft] = useState('AsiaFlix Prime');

  // Manual song add
  const [manualSongStart, setManualSongStart] = useState('00:00');
  const [manualSongEnd, setManualSongEnd] = useState('01:00');
  const [manualSongLabel, setManualSongLabel] = useState('');

  // Transport & Timeline
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [cutInSec, setCutInSec] = useState<number | null>(null);
  const [cutOutSec, setCutOutSec] = useState<number | null>(null);

  // Busy / Progress / Messages
  const [isBusy, setIsBusy] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Exports
  const [exportBitrate, setExportBitrate] = useState<ExportBitrateKbps>(160);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('m4a');
  const [masterOut, setMasterOut] = useState<{ url: string; ext: 'm4a' | 'wav'; sizeMB: number; name: string } | null>(null);
  const [videoOut, setVideoOut] = useState<{ url: string; ext: string; sizeMB: number; name: string } | null>(null);

  // Standalone Compressor
  const [compFile, setCompFile] = useState<File | null>(null);
  const [compBitrate, setCompBitrate] = useState<ExportBitrateKbps>(160);
  const [compOut, setCompOut] = useState<{ url: string; ext: 'm4a' | 'wav'; origSizeMB: number; sizeMB: number; name: string } | null>(null);

  // 4K-Safe Video Compressor (<1 GB)
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [vidMeta, setVidMeta] = useState<VideoCompressionMeta | null>(null);
  const [vidInspecting, setVidInspecting] = useState(false);
  const [vidTargetMB, setVidTargetMB] = useState<number>(850);
  const [vidLockRes, setVidLockRes] = useState<boolean>(true);
  const [vidAudioKbps, setVidAudioKbps] = useState<number>(160);
  const [vidBusy, setVidBusy] = useState(false);
  const [vidProgress, setVidProgress] = useState<VideoCompressionProgress | null>(null);
  const [vidResult, setVidResult] = useState<VideoCompressionResult | null>(null);
  const [vidError, setVidError] = useState<string | null>(null);
  const [showFfmpegBox, setShowFfmpegBox] = useState(false);
  const [copiedFfmpeg, setCopiedFfmpeg] = useState(false);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const vidAbortRef = useRef<AbortController | null>(null);
  const vidResultUrlRef = useRef<string | null>(null);

  // Refs
  const origInputRef = useRef<HTMLInputElement>(null);
  const fullDubInputRef = useRef<HTMLInputElement>(null);
  const clipsInputRef = useRef<HTMLInputElement>(null);
  const wmAudioInputRef = useRef<HTMLInputElement>(null);
  const compInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const dubPreviewVideoRef = useRef<HTMLVideoElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelineCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const playStartWallRef = useRef(0);
  const playStartOffsetRef = useRef(0);
  const rafRef = useRef(0);
  const exportAbortRef = useRef(false);
  const masterOutUrlRef = useRef<string | null>(null);
  const videoOutUrlRef = useRef<string | null>(null);
  const compOutUrlRef = useRef<string | null>(null);
  const mediaObjectUrlsRef = useRef<Set<string>>(new Set());
  const historyPastRef = useRef<Array<{
    dubClips: DubPartClip[];
    watermark: WatermarkCover;
    extraWatermarks: Array<WatermarkCover & { id: string; label: string }>;
    textOverlays: TextOverlayItem[];
  }>>([]);
  const historyFutureRef = useRef<Array<{
    dubClips: DubPartClip[];
    watermark: WatermarkCover;
    extraWatermarks: Array<WatermarkCover & { id: string; label: string }>;
    textOverlays: TextOverlayItem[];
  }>>([]);
  const dragRef = useRef<{
    clipId: string;
    mode: 'move' | 'trim_left' | 'trim_right';
    startClientX: number;
    origStartSec: number;
    origTrimStartSec: number;
    origTrimEndSec: number;
    speed: number;
    durationSec: number;
    maxStartSec: number;
    plotWidthPx: number;
    timelineDur: number;
  } | null>(null);
  const gapDragRef = useRef<{
    gapId: string;
    edge: 'left' | 'right';
    plotWidthPx: number;
    timelineDur: number;
  } | null>(null);

  const totalDur = useMemo(() => {
    const clipEnd = dubClips.reduce((mx, c) => Math.max(mx, c.alignedStartSec + getClipEffectiveDuration(c)), 0);
    return Math.max(60, originalTrack?.durationSec || 0, clipEnd);
  }, [originalTrack, dubClips]);

  const selectedClip = useMemo(
    () => dubClips.find((c) => c.id === selectedClipId) || null,
    [dubClips, selectedClipId]
  );

  // Active dubbed .mp4 video clip at playhead (fallback when original .mkv cannot decode frames)
  const activeDubVideoClip = useMemo(() => {
    const exact = dubClips.find(
      (c) =>
        Boolean(c.isVideo && c.objectUrl) &&
        playheadSec >= c.alignedStartSec - 0.1 &&
        playheadSec <= c.alignedStartSec + getClipEffectiveDuration(c) + 0.1
    );
    return exact || dubClips.find((c) => Boolean(c.isVideo && c.objectUrl)) || null;
  }, [dubClips, playheadSec]);

  const stitchedDubMonoForWm = useMemo(() => {
    if (dubClips.length === 0) return null;
    if (originalTrack) {
      return buildStitchedDubAnalysisMono(originalTrack.analysisMono.length, originalTrack.analysisRate, dubClips, 80);
    }
    return dubClips[0]?.analysisMono || null;
  }, [originalTrack, dubClips]);

  // Computed watermark timestamps across the timeline (smart quiet pauses / fixed interval / manual)
  const wmComputedTimestamps = useMemo(() => {
    const refDur = originalTrack?.durationSec || dubClips.reduce((mx, c) => Math.max(mx, c.alignedStartSec + getClipEffectiveDuration(c)), 0);
    if (refDur <= 0) return [];
    const sr = originalTrack?.analysisRate || dubClips[0]?.analysisRate || 12000;
    return computeWatermarkTimestamps(
      {
        enabled: true,
        fileName: watermarkConfig.fileName,
        buffer: watermarkConfig.buffer,
        volume: 1,
        placementMode: watermarkConfig.placementMode,
        startOffsetSec: watermarkConfig.startOffsetSec,
        intervalSec: watermarkConfig.intervalSec,
        manualTimestampsSec: watermarkConfig.manualTimestampsSec,
        duckMainAudioPct: 0,
        fadeMs: 20,
      },
      stitchedDubMonoForWm,
      sr,
      refDur
    );
  }, [
    originalTrack,
    dubClips,
    stitchedDubMonoForWm,
    watermarkConfig.fileName,
    watermarkConfig.buffer,
    watermarkConfig.placementMode,
    watermarkConfig.startOffsetSec,
    watermarkConfig.intervalSec,
    watermarkConfig.manualTimestampsSec,
  ]);

  // Patch blocks derived from uncovered intro/outro + enabled missing dialogue gaps
  const patchBlocks = useMemo(() => {
    if (!originalTrack || dubClips.length === 0) return [];
    const blocks: Array<{ startSec: number; endSec: number; label: string }> = [];
    const sorted = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    if (sorted[0].alignedStartSec > 0.5) {
      blocks.push({ startSec: 0, endSec: sorted[0].alignedStartSec, label: 'Intro Fill' });
    }
    let cursor = sorted[0].alignedStartSec + getClipEffectiveDuration(sorted[0]);
    for (let i = 1; i < sorted.length; i++) {
      const s = sorted[i].alignedStartSec;
      if (s > cursor + 0.5) blocks.push({ startSec: cursor, endSec: s, label: 'Gap Fill' });
      cursor = Math.max(cursor, s + getClipEffectiveDuration(sorted[i]));
    }
    if (cursor < originalTrack.durationSec - 0.5) {
      blocks.push({ startSec: cursor, endSec: originalTrack.durationSec, label: 'Outro Fill' });
    }
    missingGaps.filter((g) => g.enabled).forEach((g) => {
      blocks.push({ startSec: g.startSec, endSec: g.endSec, label: g.reason === 'bgm_only' ? 'BGM Only Fix' : 'Silent Fix' });
    });
    return blocks;
  }, [originalTrack, dubClips, missingGaps]);

  const stopTransport = useCallback(() => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {}
      sourceNodeRef.current = null;
    }
    if (previewVideoRef.current) {
      try {
        previewVideoRef.current.pause();
      } catch {}
    }
    if (dubPreviewVideoRef.current) {
      try {
        dubPreviewVideoRef.current.pause();
      } catch {}
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setIsPlaying(false);
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    historyPastRef.current.push({
      dubClips: dubClips.map((c) => ({ ...c })),
      watermark: { ...watermark },
      extraWatermarks: extraWatermarks.map((w) => ({ ...w })),
      textOverlays: textOverlays.map((t) => ({ ...t })),
    });
    if (historyPastRef.current.length > 30) {
      historyPastRef.current.shift();
    }
    historyFutureRef.current = [];
    setUndoDepth(historyPastRef.current.length);
    setRedoDepth(0);
  }, [dubClips, watermark, extraWatermarks, textOverlays]);

  const handleUndo = useCallback(() => {
    const prev = historyPastRef.current.pop();
    if (!prev) return;
    historyFutureRef.current.push({
      dubClips: dubClips.map((c) => ({ ...c })),
      watermark: { ...watermark },
      extraWatermarks: extraWatermarks.map((w) => ({ ...w })),
      textOverlays: textOverlays.map((t) => ({ ...t })),
    });
    setDubClips(prev.dubClips);
    setWatermark(prev.watermark);
    setExtraWatermarks(prev.extraWatermarks);
    setTextOverlays(prev.textOverlays);
    setUndoDepth(historyPastRef.current.length);
    setRedoDepth(historyFutureRef.current.length);
  }, [dubClips, watermark, extraWatermarks, textOverlays]);

  const handleRedo = useCallback(() => {
    const next = historyFutureRef.current.pop();
    if (!next) return;
    historyPastRef.current.push({
      dubClips: dubClips.map((c) => ({ ...c })),
      watermark: { ...watermark },
      extraWatermarks: extraWatermarks.map((w) => ({ ...w })),
      textOverlays: textOverlays.map((t) => ({ ...t })),
    });
    setDubClips(next.dubClips);
    setWatermark(next.watermark);
    setExtraWatermarks(next.extraWatermarks);
    setTextOverlays(next.textOverlays);
    setUndoDepth(historyPastRef.current.length);
    setRedoDepth(historyFutureRef.current.length);
  }, [dubClips, watermark, extraWatermarks, textOverlays]);

  // True unmount-only resource cleanup
  useEffect(() => {
    return () => {
      stopTransport();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (masterOutUrlRef.current) URL.revokeObjectURL(masterOutUrlRef.current);
      if (videoOutUrlRef.current) URL.revokeObjectURL(videoOutUrlRef.current);
      if (compOutUrlRef.current) URL.revokeObjectURL(compOutUrlRef.current);
      mediaObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      mediaObjectUrlsRef.current.clear();
    };
  }, [stopTransport]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTransport();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stopTransport]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setErrorMsg(null);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const ensureAudioCtx = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AC();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Draw live composited video frame onto monitor canvas
  const drawMonitorFrame = useCallback(
    (timeSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const origVid = previewVideoRef.current;
      const dubVid = dubPreviewVideoRef.current;
      const origHasFrame = Boolean(originalTrack?.isVideo && origVid && origVid.readyState >= 2 && origVid.videoWidth > 0);
      const dubHasFrame = Boolean(activeDubVideoClip?.isVideo && dubVid && dubVid.readyState >= 2 && dubVid.videoWidth > 0);
      const vid = origHasFrame ? origVid : dubHasFrame ? dubVid : null;
      const hasLiveVid = Boolean(vid);
      const srcW = hasLiveVid ? vid!.videoWidth : 1280;
      const srcH = hasLiveVid ? vid!.videoHeight : 720;

      let outW = 1280;
      let outH = 720;
      if (aspectPreset === 'original' && hasLiveVid) {
        const scale = Math.min(1, 1280 / srcW);
        outW = Math.round(srcW * scale);
        outH = Math.round(srcH * scale);
      } else if (aspectPreset === '9:16') {
        outW = 720;
        outH = 1280;
      } else if (aspectPreset === '4:3') {
        outW = 960;
        outH = 720;
      } else if (aspectPreset === '1:1') {
        outW = 720;
        outH = 720;
      }
      if (canvas.width !== outW || canvas.height !== outH) {
        canvas.width = outW;
        canvas.height = outH;
      }

      ctx.save();
      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, outW, outH);

      if (hasLiveVid && vid) {
        const zoom = Math.max(1, zoomPct / 100);
        const srcRatio = srcW / srcH;
        const dstRatio = outW / outH;
        let dw = outW;
        let dh = outH;
        if (srcRatio > dstRatio) {
          dh = outH;
          dw = outH * srcRatio;
        } else {
          dw = outW;
          dh = outW / srcRatio;
        }
        dw *= zoom;
        dh *= zoom;
        const dx = (outW - dw) / 2 + (panX / 100) * outW * 0.4;
        const dy = (outH - dh) / 2 + (panY / 100) * outH * 0.4;

        ctx.filter = buildCanvasFilterString(videoFilter);
        ctx.drawImage(vid, dx, dy, dw, dh);
        ctx.filter = 'none';

        // Multi-box Watermark Blur / Solid Covers (primary + extra boxes)
        const allBoxes: WatermarkCover[] = [watermark, ...extraWatermarks];
        for (const box of allBoxes) {
          if (!box.enabled) continue;
          const bx = (box.xPct / 100) * outW;
          const by = (box.yPct / 100) * outH;
          const bw = (box.wPct / 100) * outW;
          const bh = (box.hPct / 100) * outH;
          if (box.style === 'blur') {
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx, by, bw, bh);
            ctx.clip();
            ctx.filter = `blur(${box.blurPx}px)`;
            ctx.drawImage(vid, dx, dy, dw, dh);
            ctx.filter = 'none';
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fillRect(bx, by, bw, bh);
            ctx.restore();
          } else {
            ctx.fillStyle = 'rgba(10,12,18,0.92)';
            ctx.fillRect(bx, by, bw, bh);
          }
        }
      } else {
        const grad = ctx.createLinearGradient(0, 0, outW, outH);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e1b2e');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, outW, outH);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(originalTrack ? originalTrack.name : 'Upload Original Episode Video / Audio', outW / 2, outH / 2 - 14);
        ctx.fillStyle = 'rgba(148,163,184,0.9)';
        ctx.font = '600 22px ui-monospace, monospace';
        ctx.fillText(formatTimestamp(timeSec, true), outW / 2, outH / 2 + 28);
      }

      // Live Animated Text Overlays
      for (const ov of textOverlays) {
        if (timeSec < ov.startSec || timeSec > ov.endSec) continue;
        const elapsed = timeSec - ov.startSec;
        const rem = ov.endSec - timeSec;
        const anim = ov.animStyle || 'none';
        let alpha = 1;
        let scale = 1;
        let yOffset = 0;
        let displayText = ov.text;

        if (anim === 'fade') {
          alpha = Math.min(1, Math.min(elapsed / 0.45, rem / 0.45));
        } else if (anim === 'pop') {
          const p = Math.min(1, elapsed / 0.28);
          scale = 0.65 + 0.35 * (1 - Math.pow(1 - p, 3));
          alpha = Math.min(1, rem / 0.25);
        } else if (anim === 'slide_up') {
          const p = Math.min(1, elapsed / 0.4);
          yOffset = (1 - (1 - Math.pow(1 - p, 3))) * 46;
          alpha = Math.min(1, Math.min(elapsed / 0.3, rem / 0.3));
        } else if (anim === 'typewriter') {
          const reveal = Math.min(ov.text.length, Math.max(1, Math.floor((elapsed / 1.2) * ov.text.length)));
          displayText = ov.text.slice(0, reveal);
        }

        const tx = (ov.xPct / 100) * outW;
        const ty = (ov.yPct / 100) * outH + yOffset;
        const fpx = Math.max(16, Math.round((ov.fontSize / 720) * outH));
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(tx, ty);
        ctx.scale(scale, scale);
        ctx.font = `${ov.bold ? '800' : '600'} ${fpx}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const metrics = ctx.measureText(displayText);
        if (ov.bgPill) {
          const padX = Math.round(fpx * 0.55);
          const padY = Math.round(fpx * 0.3);
          ctx.fillStyle = 'rgba(0,0,0,0.72)';
          const rx = -metrics.width / 2 - padX;
          const ry = -fpx / 2 - padY;
          ctx.beginPath();
          ctx.roundRect(rx, ry, metrics.width + padX * 2, fpx + padY * 2, 10);
          ctx.fill();
        } else {
          ctx.lineWidth = Math.max(3, Math.round(fpx * 0.14));
          ctx.strokeStyle = 'rgba(0,0,0,0.9)';
          ctx.strokeText(displayText, 0, 0);
        }
        ctx.fillStyle = ov.color;
        ctx.fillText(displayText, 0, 0);
        ctx.restore();
      }

      ctx.restore();
    },
    [originalTrack, activeDubVideoClip, aspectPreset, zoomPct, panX, panY, watermark, extraWatermarks, videoFilter, textOverlays]
  );

  // Sync original + backing dubbed video elements when scrubbing while paused
  useEffect(() => {
    const vid = previewVideoRef.current;
    if (originalTrack?.isVideo && vid && !isPlaying && Math.abs(vid.currentTime - playheadSec) > 0.08) {
      try {
        vid.currentTime = Math.max(0, Math.min(originalTrack.durationSec, playheadSec));
      } catch {}
    }
    const dubVid = dubPreviewVideoRef.current;
    if (activeDubVideoClip?.isVideo && dubVid && !isPlaying) {
      const targetLocal = Math.max(
        0,
        Math.min(
          activeDubVideoClip.durationSec,
          (activeDubVideoClip.trimStartSec || 0) +
            Math.max(0, playheadSec - activeDubVideoClip.alignedStartSec) * (activeDubVideoClip.speed ?? 1)
        )
      );
      if (Math.abs(dubVid.currentTime - targetLocal) > 0.1) {
        try {
          dubVid.currentTime = targetLocal;
        } catch {}
      }
    }
    drawMonitorFrame(playheadSec);
  }, [playheadSec, originalTrack, activeDubVideoClip, isPlaying, drawMonitorFrame]);

  // Redraw monitor whenever visual FX change
  useEffect(() => {
    drawMonitorFrame(playheadSec);
  }, [aspectPreset, zoomPct, panX, panY, watermark, extraWatermarks, videoFilter, textOverlays, playheadSec, drawMonitorFrame]);

  const startPlaybackFrom = useCallback(
    (offsetSec: number, durLimitSec = 120, overrideMonitor?: MonitorMode, bypassPitchFix = false) => {
      if (!originalTrack) return;
      stopTransport();
      const ctx = ensureAudioCtx();
      const clampedStart = Math.max(0, Math.min(totalDur - 0.1, offsetSec));
      const mode = overrideMonitor ?? monitorMode;
      const mixBuf = buildLiveMixBuffer(
        ctx,
        originalTrack,
        dubClips,
        missingGaps,
        songZones,
        clampedStart,
        durLimitSec,
        mode,
        options,
        origMuted ? 0 : origVol,
        dubMuted ? 0 : dubVol,
        {
          watermarkConfig,
          watermarkTimestamps: wmComputedTimestamps,
          pitchIssueZones: pitchIssues,
          globalPitchSemitones: globalPitchSt,
          bypassPitchFix,
        }
      );
      const src = ctx.createBufferSource();
      src.buffer = mixBuf;
      src.connect(ctx.destination);
      sourceNodeRef.current = src;

      const vid = previewVideoRef.current;
      if (vid && originalTrack.isVideo) {
        try {
          vid.muted = true;
          vid.currentTime = clampedStart;
          void vid.play().catch(() => {});
        } catch {}
      }
      const dubVid = dubPreviewVideoRef.current;
      if (dubVid && activeDubVideoClip?.isVideo) {
        try {
          dubVid.muted = true;
          const localStart =
            (activeDubVideoClip.trimStartSec || 0) +
            Math.max(0, clampedStart - activeDubVideoClip.alignedStartSec) * (activeDubVideoClip.speed ?? 1);
          dubVid.currentTime = Math.max(0, Math.min(activeDubVideoClip.durationSec, localStart));
          void dubVid.play().catch(() => {});
        } catch {}
      }

      playStartWallRef.current = performance.now();
      playStartOffsetRef.current = clampedStart;
      src.onended = () => {
        if (sourceNodeRef.current === src) {
          stopTransport();
        }
      };
      src.start();
      setIsPlaying(true);

      const tick = () => {
        const elapsed = (performance.now() - playStartWallRef.current) / 1000;
        const nextT = Math.min(totalDur, playStartOffsetRef.current + elapsed);
        setPlayheadSec(nextT);
        drawMonitorFrame(nextT);
        if (nextT >= totalDur || !sourceNodeRef.current) {
          stopTransport();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [originalTrack, activeDubVideoClip, dubClips, missingGaps, songZones, monitorMode, options, origMuted, origVol, dubMuted, dubVol, watermarkConfig, wmComputedTimestamps, pitchIssues, globalPitchSt, totalDur, stopTransport, ensureAudioCtx, drawMonitorFrame]
  );

  // Upload Original Episode
  const handleUploadOriginal = async (file?: File) => {
    if (!file) return;
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const objUrl = URL.createObjectURL(file);
      mediaObjectUrlsRef.current.add(objUrl);
      const decoded = await decodeMediaToAudioBuffer(file, (st, pct) => {
        setProgressStage(st);
        setProgressPct(pct);
      });
      setOriginalTrack({
        id: `orig-${Date.now()}`,
        name: file.name,
        file,
        objectUrl: objUrl,
        isVideo: isVideoFile(file),
        ...decoded,
      });
      setPlayheadSec(0);
      setMissingGaps([]);
      setSongZones([]);
      setTimingReport(null);
      setPitchIssues([]);
      showToast(`Loaded Original: ${file.name} (${formatTimestamp(decoded.durationSec, false)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load original media.');
    } finally {
      setIsBusy(false);
    }
  };

  // Upload Full Fan-Dubbed Audio (primary single-track workflow)
  const handleUploadFullDub = async (file?: File) => {
    if (!file) return;
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const objUrl = URL.createObjectURL(file);
      mediaObjectUrlsRef.current.add(objUrl);
      const decoded = await decodeMediaToAudioBuffer(file, (st, pct) => {
        setProgressStage(`Decoding Full Fan-Dub: ${st}`);
        setProgressPct(pct);
      });
      const fullClip: DubPartClip = {
        id: `fulldub-${Date.now()}`,
        name: file.name,
        order: 0,
        file,
        objectUrl: objUrl,
        isVideo: isVideoFile(file),
        ...decoded,
        alignedStartSec: 0,
        offsetMs: 0,
        trimStartSec: 0,
        trimEndSec: decoded.durationSec,
        matchConfidence: 0,
        isSequentialFallback: false,
        syncLabel: 'Full Track Loaded',
        speed: 1.0,
        pitchSemitones: 0,
        gain: 1.0,
        fadeInSec: 0,
        fadeOutSec: 0,
      };
      setDubClips([fullClip]);
      setSelectedClipId(fullClip.id);
      setMissingGaps([]);
      setTimingReport(null);
      setPitchIssues([]);
      showToast(`Loaded Full Fan-Dub: ${file.name} (${formatTimestamp(decoded.durationSec, false)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load full fan-dub audio.');
    } finally {
      setIsBusy(false);
    }
  };

  // Upload Custom Audio Watermark (.mp3, .wav, .m4a, .ogg)
  const handleUploadWatermarkAudio = async (file?: File) => {
    if (!file) return;
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const decoded = await decodeMediaToAudioBuffer(file, (st, pct) => {
        setProgressStage(`Loading Watermark: ${st}`);
        setProgressPct(pct);
      });
      setWatermarkConfig((prev) => ({
        ...prev,
        enabled: true,
        fileName: file.name,
        buffer: decoded.buffer,
      }));
      showToast(`Audio Watermark loaded: ${file.name} (${decoded.durationSec.toFixed(1)}s)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load watermark audio.');
    } finally {
      setIsBusy(false);
    }
  };

  // Apply timing offset / nudge to all dub clips cleanly
  const applyOffsetToDubClips = useCallback((deltaSec: number, label?: string) => {
    if (dubClips.length === 0 || !Number.isFinite(deltaSec) || Math.abs(deltaSec) < 0.001) return;
    pushUndoSnapshot();
    setDubClips((prev) =>
      prev.map((c) => {
        const nextStart = Math.max(0, Number((c.alignedStartSec + deltaSec).toFixed(3)));
        return {
          ...c,
          alignedStartSec: nextStart,
          offsetMs: Math.round(nextStart * 1000),
          manualLocked: true,
          syncLabel: label || `Shifted ${nextStart.toFixed(2)}s`,
        };
      })
    );
    showToast(`Applied sync shift (${deltaSec >= 0 ? '+' : ''}${deltaSec.toFixed(2)}s)`);
  }, [dubClips.length, pushUndoSnapshot]);

  // Upload Multi-Part Dubbed Clips (natural-sorted by trailing part number!)
  const handleAddDubClips = async (fileList?: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const sortedFiles = sortFilesByTrailingPartNumber(Array.from(fileList));
      const newClips: DubPartClip[] = [];
      let cursor = dubClips.reduce((mx, c) => Math.max(mx, c.alignedStartSec + getClipEffectiveDuration(c)), 0);

      for (let i = 0; i < sortedFiles.length; i++) {
        const f = sortedFiles[i];
        const objUrl = URL.createObjectURL(f);
        mediaObjectUrlsRef.current.add(objUrl);
        const decoded = await decodeMediaToAudioBuffer(f, (st, pct) => {
          const base = Math.round((i / sortedFiles.length) * 100);
          setProgressStage(`[${i + 1}/${sortedFiles.length}] ${st}`);
          setProgressPct(Math.min(99, base + Math.round(pct / sortedFiles.length)));
        });
        newClips.push({
          id: `clip-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          name: f.name,
          order: dubClips.length + i,
          file: f,
          objectUrl: objUrl,
          isVideo: isVideoFile(f),
          ...decoded,
          alignedStartSec: Number(cursor.toFixed(2)),
          offsetMs: Math.round(cursor * 1000),
          trimStartSec: 0,
          trimEndSec: decoded.durationSec,
          matchConfidence: 0,
          isSequentialFallback: true,
          syncLabel: 'Pending Auto-Sync',
          speed: 1.0,
          pitchSemitones: 0,
          gain: 1.0,
          fadeInSec: 0,
          fadeOutSec: 0,
        });
        cursor += decoded.durationSec;
      }

      setDubClips((prev) => [...prev, ...newClips]);
      if (!selectedClipId && newClips[0]) setSelectedClipId(newClips[0].id);
      showToast(`Added ${newClips.length} clip(s) (natural-sorted). Tap Visual Frame Auto-Sync!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to decode dubbed clips.');
    } finally {
      setIsBusy(false);
    }
  };

  // Full Audio Comparison + Vocal-vs-BGM Missing Voice + Pitch/Glitch Scan
  const handleAutoSyncAndAnalyze = async (skipVisualAlign = false) => {
    if (!originalTrack || dubClips.length === 0) {
      setErrorMsg('Upload both the Original Episode and a Fan-Dub track/clip first.');
      return;
    }
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const introSec = parseTimestampToSeconds(introCutInput);
      const runOpts: VoiceStudioAnalysisOptions = { ...options, introCutSec: introSec };
      setOptions(runOpts);

      let aligned = dubClips;
      const isSingleFullTrack = dubClips.length === 1 && dubClips[0].durationSec >= originalTrack.durationSec * 0.72;
      if (!skipVisualAlign && !isSingleFullTrack) {
        const useVisual = Boolean(originalTrack.isVideo && originalTrack.objectUrl && dubClips.every((c) => c.isVideo && c.objectUrl));
        if (useVisual) {
          aligned = await visualAutoAlignVideoClipsToOriginal(originalTrack, dubClips, (st, pct) => {
            setProgressStage(st);
            setProgressPct(Math.round(pct * 0.45));
          });
        } else {
          aligned = await autoAlignDubClipsToOriginal(
            originalTrack.analysisMono,
            originalTrack.analysisRate,
            dubClips,
            runOpts.introCutSec,
            (st, pct) => {
              setProgressStage(st);
              setProgressPct(Math.round(pct * 0.45));
            }
          );
        }
      }

      // Optional crackle repair ONLY if user explicitly checked it (OFF by default)
      if (runOpts.enableCrackleRepair) {
        for (let i = 0; i < aligned.length; i++) {
          const c = aligned[i];
          const repairedChs: Float32Array[] = [];
          let totalClipCount = 0;
          for (let ch = 0; ch < c.channels; ch++) {
            const rep = await applyGentleDeClipper(c.buffer.getChannelData(ch), c.sampleRate);
            repairedChs.push(rep.cleaned);
            totalClipCount += rep.clipCount;
          }
          aligned[i] = { ...c, repairedChannels: repairedChs, repairedCount: totalClipCount, clipCount: totalClipCount };
        }
      }

      setDubClips(aligned);
      if (aligned[0]) setSelectedClipId(aligned[0].id);

      const stitchedMono = buildStitchedDubAnalysisMono(
        originalTrack.analysisMono.length,
        originalTrack.analysisRate,
        aligned,
        runOpts.crossfadeMs
      );

      setProgressStage('Comparing full-track BGM timing (5 windows)...');
      setProgressPct(52);
      const tReport = await compareFullTrackTiming(
        originalTrack.analysisMono,
        stitchedMono,
        originalTrack.analysisRate
      );
      setTimingReport(tReport);

      setProgressStage('Detecting vocal-vs-BGM missing voice...');
      setProgressPct(68);
      const gaps = await detectMissingDialogues(
        originalTrack.analysisMono,
        stitchedMono,
        originalTrack.analysisRate,
        {
          silenceFloorDb: runOpts.silenceFloorDb,
          offsetToleranceMs: runOpts.offsetToleranceMs,
          minGapSec: runOpts.minGapSec,
          alignedClips: aligned,
        }
      );
      setMissingGaps(gaps);

      setProgressStage('Scanning pitch spikes, crackle & distortion...');
      setProgressPct(84);
      const primaryFullCh = aligned.length === 1 ? [aligned[0].buffer.getChannelData(0)] : null;
      const pZones = await detectAudioPitchAndGlitchZones(
        stitchedMono,
        primaryFullCh,
        originalTrack.analysisRate
      );
      setPitchIssues(pZones);

      setProgressStage('Checking OST / song zones...');
      setProgressPct(94);
      const songs = await detectOriginalSongZones(
        originalTrack.analysisMono,
        originalTrack.analysisRate,
        {
          defaultSongMode: runOpts.defaultSongMode,
          minSongSec: runOpts.minSongSec,
        }
      );
      setSongZones(songs.map((s) => ({ ...s, enabled: runOpts.keepOriginalSongs })));

      if (gaps.length > 0) setBottomTab('missing_voice');
      else if (pZones.length > 0) setBottomTab('pitch_fix');

      const bgmOnlyCount = gaps.filter((g) => g.reason === 'bgm_only').length;
      showToast(
        `Analysis ✓ · ${tReport.offsetSec >= 0 ? '+' : ''}${tReport.offsetSec.toFixed(2)}s offset · ${gaps.length} missing (${bgmOnlyCount} BGM-only) · ${pZones.length} pitch/glitch issue(s)`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio comparison failed.');
    } finally {
      setIsBusy(false);
    }
  };

  // Helper to jump playhead and scroll zoomed timeline smoothly into view
  const focusTimelineAt = (targetSec: number, zoomLevel?: number) => {
    const safeSec = Math.max(0, Math.min(totalDur || 0, targetSec));
    const nextZoom = zoomLevel !== undefined ? Math.max(1, Math.min(20, zoomLevel)) : timelineZoom;
    setPlayheadSec(safeSec);
    if (zoomLevel !== undefined && zoomLevel !== timelineZoom) {
      setTimelineZoom(nextZoom);
    }
    window.requestAnimationFrame(() => {
      const scroller = timelineScrollRef.current;
      if (!scroller || totalDur <= 0) return;
      const widthPx = Math.max(820, Math.round(980 * nextZoom));
      const x = (safeSec / totalDur) * widthPx;
      scroller.scrollTo({
        left: Math.max(0, x - scroller.clientWidth * 0.35),
        behavior: 'smooth',
      });
    });
  };

  // Dual-Waveform Timeline drawing with Missing Voice (Red/Amber), Pitch (Purple) & Watermark (Cyan) markers
  useEffect(() => {
    const canvas = timelineCanvasRef.current;
    if (!canvas || studioMode !== 'editor') return;
    const widthPx = Math.max(820, Math.round(980 * timelineZoom));
    const heightPx = 224;
    if (canvas.width !== widthPx || canvas.height !== heightPx) {
      canvas.width = widthPx;
      canvas.height = heightPx;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, widthPx, heightPx);

    // Ruler (0..26)
    ctx.fillStyle = '#111521';
    ctx.fillRect(0, 0, widthPx, 26);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(widthPx, 26);
    ctx.stroke();

    const stepSec = Math.max(10, Math.round(totalDur / (12 * timelineZoom) / 10) * 10);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px ui-monospace, monospace';
    for (let t = 0; t <= totalDur; t += stepSec) {
      const x = (t / totalDur) * widthPx;
      ctx.fillRect(x, 18, 1, 8);
      ctx.fillText(formatTimestamp(t, false), x + 3, 14);
    }

    // Lane backgrounds
    const lanes = [
      { y: 28, h: 46, bg: 'rgba(56,189,248,0.06)' }, // T1 Original
      { y: 78, h: 52, bg: 'rgba(244,63,94,0.06)' }, // T2 Fan-Dub
      { y: 134, h: 40, bg: 'rgba(245,158,11,0.06)' }, // T3 Applied Cuts / Missing Voice
      { y: 178, h: 38, bg: 'rgba(168,85,247,0.06)' }, // T4 Text / Markers
    ];
    lanes.forEach((l) => {
      ctx.fillStyle = l.bg;
      ctx.fillRect(0, l.y, widthPx, l.h);
    });

    // T1 Original Waveform
    if (originalTrack) {
      const endX = (originalTrack.durationSec / totalDur) * widthPx;
      ctx.fillStyle = 'rgba(14,165,233,0.18)';
      ctx.fillRect(0, 30, endX, 42);
      ctx.fillStyle = '#38bdf8';
      const peaks = originalTrack.peaks;
      const barW = Math.max(1, endX / peaks.length);
      const step = Math.max(1, Math.floor(peaks.length / Math.max(1, endX / 2)));
      for (let i = 0; i < peaks.length; i += step) {
        const h = Math.max(2, peaks[i] * 34);
        ctx.fillRect(i * barW, 51 - h / 2, 1.5, h);
      }
    }

    // T2 Fan-Dub Clips + inner waveform + draggable left/right trim handles
    dubClips.forEach((c) => {
      const effDur = getClipEffectiveDuration(c);
      const x = (c.alignedStartSec / totalDur) * widthPx;
      const w = Math.max(18, (effDur / totalDur) * widthPx);
      const isSel = c.id === selectedClipId;
      ctx.fillStyle = isSel ? 'rgba(244,63,94,0.38)' : 'rgba(225,29,72,0.24)';
      ctx.strokeStyle = isSel ? '#fde047' : '#fb7185';
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, 82, w, 44, 6);
      ctx.fill();
      ctx.stroke();

      // Inner waveform for Fan-Dub clip
      if (c.peaks && c.peaks.length > 0 && w > 24) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 7, 84, Math.max(0, w - 14), 40);
        ctx.clip();
        ctx.fillStyle = 'rgba(253,164,175,0.65)';
        const pStep = Math.max(1, Math.floor(c.peaks.length / Math.max(1, (w - 14) / 2)));
        for (let i = 0; i < c.peaks.length; i += pStep) {
          const px = x + 7 + (i / c.peaks.length) * (w - 14);
          const ph = Math.max(2, c.peaks[i] * 32);
          ctx.fillRect(px, 104 - ph / 2, 1.5, ph);
        }
        ctx.restore();
      }

      // Left & Right Trim Handles
      ctx.fillStyle = isSel ? '#fde047' : 'rgba(255,255,255,0.65)';
      ctx.fillRect(x + 1, 86, 5, 36);
      ctx.fillRect(x + w - 6, 86, 5, 36);

      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, 84, Math.max(0, w - 16), 40);
      ctx.clip();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10.5px system-ui, sans-serif';
      ctx.fillText(c.name, x + 10, 96);
      ctx.fillStyle = '#fecdd3';
      ctx.font = '500 9px ui-monospace, monospace';
      ctx.fillText(`${formatTimestamp(c.alignedStartSec, false)} · ${c.seamNote || c.syncLabel || ''}`, x + 10, 120);
      ctx.restore();
    });

    // T3 Base Applied Patches
    patchBlocks.forEach((b) => {
      const x = (b.startSec / totalDur) * widthPx;
      const w = Math.max(4, ((b.endSec - b.startSec) / totalDur) * widthPx);
      ctx.fillStyle = 'rgba(245,158,11,0.32)';
      ctx.strokeStyle = 'rgba(251,191,36,0.75)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, 140, w, 28);
      ctx.strokeRect(x, 140, w, 28);
    });

    // Missing Voice vertical red/amber marker bands + draggable edges
    missingGaps.forEach((g) => {
      const lx = (g.startSec / totalDur) * widthPx;
      const rx = (g.endSec / totalDur) * widthPx;
      const w = Math.max(6, rx - lx);
      const isBgmOnly = g.reason === 'bgm_only';
      ctx.fillStyle = g.enabled
        ? isBgmOnly
          ? 'rgba(245,158,11,0.48)'
          : 'rgba(239,68,68,0.52)'
        : isBgmOnly
        ? 'rgba(245,158,11,0.22)'
        : 'rgba(239,68,68,0.24)';
      ctx.fillRect(lx, 137, w, 34);
      // Vertical guide lines spanning dual waveforms
      ctx.strokeStyle = isBgmOnly ? '#fbbf24' : '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, 26);
      ctx.lineTo(lx, 174);
      ctx.stroke();
      // Edge handles in T3
      ctx.fillStyle = isBgmOnly ? '#fde047' : '#fca5a5';
      ctx.fillRect(lx, 137, 3, 34);
      ctx.fillRect(lx + w - 3, 137, 3, 34);
    });

    // Pitch / Glitch purple vertical marker lines
    pitchIssues.forEach((z) => {
      const x = (z.startSec / totalDur) * widthPx;
      ctx.strokeStyle = z.enabled ? '#c084fc' : 'rgba(192,132,252,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 78);
      ctx.lineTo(x, 174);
      ctx.stroke();
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(x, 178, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Audio Watermark cyan marker pins
    if (watermarkConfig.enabled && wmComputedTimestamps.length > 0) {
      wmComputedTimestamps.forEach((wt) => {
        const x = (wt / totalDur) * widthPx;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 26);
        ctx.lineTo(x, heightPx);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.moveTo(x - 5, 26);
        ctx.lineTo(x + 5, 26);
        ctx.lineTo(x, 34);
        ctx.closePath();
        ctx.fill();
      });
    }

    // T4 Text Overlays
    textOverlays.forEach((ov) => {
      const x = (ov.startSec / totalDur) * widthPx;
      const w = Math.max(12, ((ov.endSec - ov.startSec) / totalDur) * widthPx);
      ctx.fillStyle = 'rgba(168,85,247,0.5)';
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, 184, w, 26, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText(ov.text.slice(0, 18), x + 5, 200);
    });

    // Playhead
    const px = (playheadSec / totalDur) * widthPx;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, heightPx);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(px - 6, 0);
    ctx.lineTo(px + 6, 0);
    ctx.lineTo(px, 10);
    ctx.closePath();
    ctx.fill();
  }, [studioMode, originalTrack, dubClips, selectedClipId, patchBlocks, missingGaps, pitchIssues, watermarkConfig.enabled, wmComputedTimestamps, textOverlays, totalDur, timelineZoom, playheadSec]);

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = timelineCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const clickedSec = Math.max(0, Math.min(totalDur, (x / Math.max(1, rect.width)) * totalDur));

    // Draggable left/right edges of missing-voice regions inside T3 lane
    if (y >= 134 && y <= 176 && missingGaps.length > 0) {
      for (const g of missingGaps) {
        const lx = (g.startSec / totalDur) * rect.width;
        const rx = (g.endSec / totalDur) * rect.width;
        if (Math.abs(x - lx) <= 8) {
          gapDragRef.current = { gapId: g.id, edge: 'left', plotWidthPx: rect.width, timelineDur: totalDur };
          setBottomTab('missing_voice');
          canvas.setPointerCapture(e.pointerId);
          return;
        }
        if (Math.abs(x - rx) <= 8) {
          gapDragRef.current = { gapId: g.id, edge: 'right', plotWidthPx: rect.width, timelineDur: totalDur };
          setBottomTab('missing_voice');
          canvas.setPointerCapture(e.pointerId);
          return;
        }
        if (x >= lx && x <= rx) {
          setPlayheadSec(g.startSec);
          setBottomTab('missing_voice');
          return;
        }
      }
    }

    // Click near watermark pin to jump playhead
    if (watermarkConfig.enabled && wmComputedTimestamps.length > 0 && y <= 40) {
      const hitWm = wmComputedTimestamps.find((wt) => Math.abs((wt / totalDur) * rect.width - x) <= 8);
      if (hitWm !== undefined) {
        setPlayheadSec(hitWm);
        setBottomTab('audio_watermark');
        return;
      }
    }

    // Click near pitch marker dot to jump playhead
    if (pitchIssues.length > 0 && y >= 170 && y <= 186) {
      const hitP = pitchIssues.find((z) => Math.abs((z.startSec / totalDur) * rect.width - x) <= 8);
      if (hitP) {
        setPlayheadSec(hitP.startSec);
        setBottomTab('pitch_fix');
        return;
      }
    }

    if (y >= 78 && y <= 130 && dubClips.length > 0) {
      const hit = dubClips.find((c) => {
        const eff = getClipEffectiveDuration(c);
        const lx = (c.alignedStartSec / totalDur) * rect.width;
        const rx = ((c.alignedStartSec + eff) / totalDur) * rect.width;
        return x >= lx - 10 && x <= rx + 10;
      });
      if (hit) {
        pushUndoSnapshot();
        const eff = getClipEffectiveDuration(hit);
        const lx = (hit.alignedStartSec / totalDur) * rect.width;
        const rx = ((hit.alignedStartSec + eff) / totalDur) * rect.width;
        const mode: 'move' | 'trim_left' | 'trim_right' =
          Math.abs(x - lx) <= 10 ? 'trim_left' : Math.abs(x - rx) <= 10 ? 'trim_right' : 'move';
        setSelectedClipId(hit.id);
        dragRef.current = {
          clipId: hit.id,
          mode,
          startClientX: e.clientX,
          origStartSec: hit.alignedStartSec,
          origTrimStartSec: hit.trimStartSec || 0,
          origTrimEndSec: hit.trimEndSec > (hit.trimStartSec || 0) ? hit.trimEndSec : hit.durationSec,
          speed: Math.max(0.5, Math.min(2.0, hit.speed ?? 1.0)),
          durationSec: hit.durationSec,
          maxStartSec: Math.max(0, totalDur - eff),
          plotWidthPx: rect.width,
          timelineDur: totalDur,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    setPlayheadSec(clickedSec);
    if (isPlaying) startPlaybackFrom(clickedSec);
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const gapDrag = gapDragRef.current;
    if (gapDrag) {
      const canvas = timelineCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const tSec = Math.max(0, Math.min(gapDrag.timelineDur, ((e.clientX - rect.left) / Math.max(1, rect.width)) * gapDrag.timelineDur));
      setMissingGaps((prev) =>
        prev.map((g) => {
          if (g.id !== gapDrag.gapId) return g;
          const nextStart = gapDrag.edge === 'left' ? Math.max(0, Math.min(g.endSec - 0.3, Number(tSec.toFixed(2)))) : g.startSec;
          const nextEnd = gapDrag.edge === 'right' ? Math.min(gapDrag.timelineDur, Math.max(g.startSec + 0.3, Number(tSec.toFixed(2)))) : g.endSec;
          return { ...g, startSec: nextStart, endSec: nextEnd, durationSec: Number((nextEnd - nextStart).toFixed(2)) };
        })
      );
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    const deltaPx = e.clientX - drag.startClientX;
    const deltaSec = (deltaPx / Math.max(1, drag.plotWidthPx)) * drag.timelineDur;

    if (drag.mode === 'trim_left') {
      const srcDelta = deltaSec * drag.speed;
      const nextTrimStart = Math.max(0, Math.min(drag.origTrimEndSec - 0.5, drag.origTrimStartSec + srcDelta));
      const actualTimelineDelta = (nextTrimStart - drag.origTrimStartSec) / drag.speed;
      const nextStart = Math.max(0, drag.origStartSec + actualTimelineDelta);
      setDubClips((prev) =>
        prev.map((c) =>
          c.id === drag.clipId
            ? {
                ...c,
                trimStartSec: Number(nextTrimStart.toFixed(2)),
                alignedStartSec: Number(nextStart.toFixed(2)),
                manualLocked: true,
                syncLabel: `Trimmed In @ ${formatTimestamp(nextStart, false)}`,
              }
            : c
        )
      );
      return;
    }

    if (drag.mode === 'trim_right') {
      const srcDelta = deltaSec * drag.speed;
      const nextTrimEnd = Math.max(drag.origTrimStartSec + 0.5, Math.min(drag.durationSec, drag.origTrimEndSec + srcDelta));
      setDubClips((prev) =>
        prev.map((c) =>
          c.id === drag.clipId
            ? {
                ...c,
                trimEndSec: Number(nextTrimEnd.toFixed(2)),
                manualLocked: true,
                syncLabel: `Trimmed Out (${formatTimestamp(nextTrimEnd - (c.trimStartSec || 0), false)})`,
              }
            : c
        )
      );
      return;
    }

    const nextStart = Math.max(0, Math.min(drag.maxStartSec, Number((drag.origStartSec + deltaSec).toFixed(2))));
    setDubClips((prev) =>
      prev.map((c) => (c.id === drag.clipId ? { ...c, alignedStartSec: nextStart, manualLocked: true, syncLabel: `Dragged @ ${formatTimestamp(nextStart, false)}` } : c))
    );
  };

  const handleTimelinePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gapDragRef.current) {
      try {
        timelineCanvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {}
      gapDragRef.current = null;
    }
    if (dragRef.current) {
      try {
        timelineCanvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {}
      dragRef.current = null;
    }
  };

  const handleSplitSelected = () => {
    const target = selectedClip || dubClips.find((c) => playheadSec >= c.alignedStartSec && playheadSec <= c.alignedStartSec + getClipEffectiveDuration(c));
    if (!target) {
      setErrorMsg('Place the playhead inside a dubbed clip to split it.');
      return;
    }
    const next = splitClipAtTime(dubClips, target.id, playheadSec);
    if (next.length === dubClips.length) {
      setErrorMsg('Move the playhead inside the clip (away from the edges) to split.');
      return;
    }
    pushUndoSnapshot();
    setDubClips(next);
    showToast(`Split clip at ${formatTimestamp(playheadSec, true)}`);
  };

  const handleAutoJoinClips = () => {
    if (dubClips.length < 2) return;
    pushUndoSnapshot();
    const sorted = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    let cursor = sorted[0].alignedStartSec;
    const joined = sorted.map((c, idx) => {
      const next = { ...c, order: idx, alignedStartSec: Number(cursor.toFixed(2)), manualLocked: true, syncLabel: 'Auto-Joined' };
      cursor += getClipEffectiveDuration(c);
      return next;
    });
    setDubClips(joined);
    showToast('Joined all dubbed clips seamlessly end-to-end.');
  };

  const handleAutoCutSeams = () => {
    if (dubClips.length < 2) return;
    pushUndoSnapshot();
    const cut = autoCutOverlappingSeams(dubClips);
    const notes = cut.filter((c) => Boolean(c.seamNote)).length;
    setDubClips(cut);
    showToast(notes > 0 ? `Auto-cut ${notes} overlapping seam(s) at quiet RMS pauses.` : 'No small overlaps (0.1s–12s) found.');
  };

  // NLE Keyboard Shortcuts (Space: Play/Pause, S: Split, Delete: Remove Clip, Ctrl+Z/Y: Undo/Redo)
  useEffect(() => {
    if (!isOpen || studioMode !== 'editor') return;
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (isPlaying) stopTransport();
        else if (originalTrack) startPlaybackFrom(playheadSec);
      } else if (key === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplitSelected();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId) {
        e.preventDefault();
        pushUndoSnapshot();
        setDubClips((prev) => prev.filter((c) => c.id !== selectedClipId));
        setSelectedClipId(null);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [isOpen, studioMode, isPlaying, originalTrack, playheadSec, selectedClipId, handleUndo, handleRedo, stopTransport, startPlaybackFrom, pushUndoSnapshot]);

  // Export Master Audio (.M4A / .WAV) baking in Original cuts, pitch/glitch repairs & custom audio watermark
  const handleExportAudio = async () => {
    if (!originalTrack || dubClips.length === 0) return;
    stopTransport();
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await renderMasterEpisodeCompressed(
        originalTrack,
        dubClips,
        missingGaps,
        songZones,
        options,
        { bitrateKbps: exportBitrate, format: exportFormat, origGain: origMuted ? 0 : origVol, dubGain: dubMuted ? 0 : dubVol },
        (st, pct) => {
          setProgressStage(st);
          setProgressPct(pct);
        },
        {
          watermarkConfig,
          watermarkTimestamps: wmComputedTimestamps,
          pitchIssueZones: pitchIssues,
          globalPitchSemitones: globalPitchSt,
        }
      );
      if (masterOutUrlRef.current) URL.revokeObjectURL(masterOutUrlRef.current);
      masterOutUrlRef.current = res.url;
      const baseName = originalTrack.name.replace(/\.[^.]+$/, '');
      setMasterOut({ url: res.url, ext: res.ext, sizeMB: res.sizeMB, name: `${baseName}_MASTER_DUB.${res.ext}` });
      showToast(`Master Audio ready! (${res.sizeMB} MB .${res.ext.toUpperCase()})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio export failed.');
    } finally {
      setIsBusy(false);
    }
  };

  // Export Composited Video (.WebM/.MP4) baking in Crop, Watermark Blur, Filters, Text & Master Audio
  const handleExportVideo = async () => {
    if (!originalTrack || !originalTrack.isVideo || !originalTrack.objectUrl) {
      setErrorMsg('Upload a video Original Episode to export video.');
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Video export is not supported in this browser.');
      return;
    }
    stopTransport();
    exportAbortRef.current = false;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const vid = previewVideoRef.current!;
      vid.muted = true;
      vid.currentTime = 0;
      await new Promise<void>((r) => {
        const onSeek = () => {
          vid.removeEventListener('seeked', onSeek);
          r();
        };
        vid.addEventListener('seeked', onSeek);
        window.setTimeout(onSeek, 1200);
      });

      const ctx = ensureAudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const exportDur = Math.min(originalTrack.durationSec, 3600);
      const mixBuf = buildLiveMixBuffer(
        ctx,
        originalTrack,
        dubClips,
        missingGaps,
        songZones,
        0,
        exportDur,
        'master',
        options,
        origMuted ? 0 : origVol,
        dubMuted ? 0 : dubVol,
        {
          watermarkConfig,
          watermarkTimestamps: wmComputedTimestamps,
          pitchIssueZones: pitchIssues,
          globalPitchSemitones: globalPitchSt,
        }
      );
      const audioSrc = ctx.createBufferSource();
      audioSrc.buffer = mixBuf;
      audioSrc.connect(dest);

      const canvasStream = canvas.captureStream(30);
      dest.stream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));

      const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = new MediaRecorder(canvasStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 2_800_000,
        audioBitsPerSecond: exportBitrate * 1000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      });

      recorder.start(250);
      audioSrc.start();
      void vid.play().catch(() => {});

      const drawLoop = () => {
        if (exportAbortRef.current || vid.ended || vid.currentTime >= exportDur - 0.05) {
          try {
            vid.pause();
            audioSrc.stop();
            recorder.stop();
          } catch {}
          return;
        }
        drawMonitorFrame(vid.currentTime);
        const pct = Math.min(99, Math.round((vid.currentTime / Math.max(1, exportDur)) * 100));
        setProgressStage(`Exporting Video (${formatTimestamp(vid.currentTime, false)} / ${formatTimestamp(exportDur, false)})`);
        setProgressPct(pct);
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);

      const outBlob = await donePromise;
      const outUrl = URL.createObjectURL(outBlob);
      if (videoOutUrlRef.current) URL.revokeObjectURL(videoOutUrlRef.current);
      videoOutUrlRef.current = outUrl;
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const sizeMB = Number((outBlob.size / (1024 * 1024)).toFixed(1));
      setVideoOut({
        url: outUrl,
        ext,
        sizeMB,
        name: `${originalTrack.name.replace(/\.[^.]+$/, '')}_MASTER_EDIT.${ext}`,
      });
      setProgressPct(100);
      showToast(`Video Export ready! (${sizeMB} MB .${ext.toUpperCase()})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setIsBusy(false);
    }
  };

  // Standalone Compressor
  const handleRunCompressor = async () => {
    if (!compFile) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await compressAnyAudioFileToM4a(compFile, compBitrate, (st, pct) => {
        setProgressStage(st);
        setProgressPct(pct);
      });
      if (compOutUrlRef.current) URL.revokeObjectURL(compOutUrlRef.current);
      compOutUrlRef.current = res.url;
      setCompOut({
        url: res.url,
        ext: res.ext,
        origSizeMB: res.origSizeMB,
        sizeMB: res.sizeMB,
        name: `${compFile.name.replace(/\.[^.]+$/, '')}_${compBitrate}k.${res.ext}`,
      });
      showToast(`Compressed ${res.origSizeMB} MB → ${res.sizeMB} MB (.${res.ext.toUpperCase()})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setIsBusy(false);
    }
  };

  // 4K-Safe Video Compressor (<1 GB)
  const vidPlan = useMemo(() => {
    if (!vidMeta) return null;
    return calculateCompressionPlan(vidMeta, vidTargetMB, vidAudioKbps, vidLockRes);
  }, [vidMeta, vidTargetMB, vidAudioKbps, vidLockRes]);

  const handleSelectVideoForCompression = async (file: File | null) => {
    if (!file) return;
    if (vidResultUrlRef.current) {
      URL.revokeObjectURL(vidResultUrlRef.current);
      vidResultUrlRef.current = null;
    }
    setVidFile(file);
    setVidMeta(null);
    setVidResult(null);
    setVidError(null);
    setVidProgress(null);
    setVidInspecting(true);
    try {
      const meta = await inspectVideoFileForCompression(file);
      setVidMeta(meta);
    } catch (err) {
      setVidError(err instanceof Error ? err.message : 'Could not inspect this video file.');
    } finally {
      setVidInspecting(false);
    }
  };

  const handleStartVideoCompression = async () => {
    if (!vidFile || !vidPlan || vidBusy) return;
    setVidBusy(true);
    setVidError(null);
    setVidResult(null);
    setVidProgress(null);
    if (vidResultUrlRef.current) {
      URL.revokeObjectURL(vidResultUrlRef.current);
      vidResultUrlRef.current = null;
    }
    const controller = new AbortController();
    vidAbortRef.current = controller;
    try {
      const res = await compressVideoPreserveResolution(
        vidFile,
        vidPlan,
        { preferDiskStream: true },
        (prog) => setVidProgress(prog),
        controller.signal
      );
      if (res.downloadUrl) {
        vidResultUrlRef.current = res.downloadUrl;
      }
      setVidResult(res);
      showToast(
        res.savedToDisk
          ? `Saved directly to disk: ${res.fileName} (${res.outputSizeMB.toFixed(1)} MB)`
          : `Compressed video ready (${res.outputSizeMB.toFixed(1)} MB)`
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setVidError('Compression canceled.');
      } else {
        setVidError(err instanceof Error ? err.message : 'Video compression failed.');
      }
    } finally {
      vidAbortRef.current = null;
      setVidBusy(false);
    }
  };

  useEffect(() => {
    return () => {
      if (vidResultUrlRef.current) {
        URL.revokeObjectURL(vidResultUrlRef.current);
        vidResultUrlRef.current = null;
      }
      vidAbortRef.current?.abort();
    };
  }, []);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 w-screen h-[100dvh] z-[100050] bg-[#07080d] text-zinc-100 flex flex-col overflow-hidden"
      role="dialog"
      aria-label="Voice Studio PRO Video and Audio Editor"
    >
      {/* Offscreen live video elements (never display:none so browser decodes video frames reliably!) */}
      {originalTrack?.isVideo && originalTrack.objectUrl && (
        <video
          ref={previewVideoRef}
          src={originalTrack.objectUrl}
          playsInline
          muted
          preload="auto"
          className="fixed -left-[9999px] top-0 w-80 h-44 opacity-0 pointer-events-none"
          onLoadedData={() => drawMonitorFrame(playheadSec)}
          onCanPlay={() => drawMonitorFrame(playheadSec)}
          onSeeked={() => drawMonitorFrame(playheadSec)}
        />
      )}
      {activeDubVideoClip?.isVideo && activeDubVideoClip.objectUrl && (
        <video
          ref={dubPreviewVideoRef}
          src={activeDubVideoClip.objectUrl}
          playsInline
          muted
          preload="auto"
          className="fixed -left-[9999px] top-0 w-80 h-44 opacity-0 pointer-events-none"
          onLoadedData={() => drawMonitorFrame(playheadSec)}
          onCanPlay={() => drawMonitorFrame(playheadSec)}
          onSeeked={() => drawMonitorFrame(playheadSec)}
        />
      )}

      {/* 1. TOP STUDIO HEADER */}
      <header className="shrink-0 h-13 px-3 sm:px-4 bg-[#0d1018] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-xs font-bold tracking-tight whitespace-nowrap shrink-0">
            Voice Studio PRO
          </div>
          <nav className="flex items-center gap-1 bg-black/50 p-0.5 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setStudioMode('editor')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                studioMode === 'editor' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Video & Dub Editor
            </button>
            <button
              type="button"
              onClick={() => {
                stopTransport();
                setStudioMode('compressor');
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                studioMode === 'compressor' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Audio Compressor
            </button>
            <button
              type="button"
              onClick={() => {
                stopTransport();
                setStudioMode('video_compressor');
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                studioMode === 'video_compressor' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              🎬 Video Compressor (&lt;1 GB)
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {studioMode === 'editor' && (
            <>
              <button
                type="button"
                onClick={() => setInspectorTab((cur) => (cur === 'crop' ? 'media' : 'crop'))}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  inspectorTab === 'crop' || inspectorTab === 'filters' || inspectorTab === 'text'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-white/15 text-zinc-200'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>🎬 Video Tools (Crop / Blur / Text)</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !originalTrack || dubClips.length === 0}
                onClick={() => void handleExportAudio()}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Audio (.{exportFormat.toUpperCase()})</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !originalTrack?.isVideo}
                onClick={() => void handleExportVideo()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Export Video</span>
              </button>
            </>
          )}
          {onClose && (
            <button
              type="button"
              onClick={() => {
                exportAbortRef.current = true;
                stopTransport();
                onClose();
              }}
              aria-label="Close Voice Studio PRO"
              className="p-1.5 rounded-md bg-white/10 hover:bg-rose-600 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Progress / Error / Status Bar */}
      {(isBusy || errorMsg || toastMsg || masterOut || videoOut) && (
        <div className="shrink-0 px-3 sm:px-4 py-1.5 bg-[#111521] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {isBusy && (
              <>
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                <span className="text-cyan-200 font-medium truncate">{progressStage}</span>
                <div className="w-36 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0">
                  <div className="h-full bg-cyan-400 transition-all" style={{ width: `${Math.max(4, progressPct)}%` }} />
                </div>
                <span className="tabular-nums font-bold">{progressPct}%</span>
              </>
            )}
            {!isBusy && errorMsg && (
              <span className="text-red-300 font-medium flex items-center gap-1.5 truncate">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errorMsg}
              </span>
            )}
            {!isBusy && !errorMsg && toastMsg && (
              <span className="text-emerald-300 font-medium flex items-center gap-1.5 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {toastMsg}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {masterOut && (
              <a
                href={masterOut.url}
                download={masterOut.name}
                className="px-2.5 py-1 rounded bg-emerald-600/30 border border-emerald-400/40 text-emerald-200 font-semibold hover:bg-emerald-600/50"
              >
                Download {masterOut.ext.toUpperCase()} ({masterOut.sizeMB} MB)
              </a>
            )}
            {videoOut && (
              <a
                href={videoOut.url}
                download={videoOut.name}
                className="px-2.5 py-1 rounded bg-rose-600/30 border border-rose-400/40 text-rose-200 font-semibold hover:bg-rose-600/50"
              >
                Download {videoOut.ext.toUpperCase()} ({videoOut.sizeMB} MB)
              </a>
            )}
          </div>
        </div>
      )}

      {studioMode === 'editor' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
          {/* 2. UPPER SPLIT WORKSPACE */}
          <div className="min-h-[300px] lg:min-h-[340px] flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* LEFT PANEL: Media Bin & Inspector */}
            <aside className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0b0e16]">
              {/* Inspector Tabs */}
              <div className="shrink-0 flex items-center gap-0.5 p-1.5 bg-[#090c13] border-b border-white/10 overflow-x-auto no-scrollbar">
                {([
                  { id: 'media', label: 'Media', icon: FolderOpen },
                  { id: 'crop', label: 'Crop', icon: Crop },
                  { id: 'filters', label: 'Filters', icon: Palette },
                  { id: 'text', label: 'Text', icon: Type },
                  { id: 'audio', label: 'Audio FX', icon: SlidersHorizontal },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = inspectorTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inspector Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs">
                {inspectorTab === 'media' && (
                  <>
                    <input
                      ref={origInputRef}
                      type="file"
                      accept="video/*,audio/*,.mkv,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadOriginal(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={clipsInputRef}
                      type="file"
                      multiple
                      accept="video/*,audio/*,.mkv,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                      className="hidden"
                      onChange={(e) => {
                        void handleAddDubClips(e.target.files);
                        e.target.value = '';
                      }}
                    />

                    <input
                      ref={fullDubInputRef}
                      type="file"
                      accept="video/*,audio/*,.mkv,.mp4,.mov,.webm,.mp3,.wav,.m4a,.ogg"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadFullDub(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={wmAudioInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadWatermarkAudio(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => origInputRef.current?.click()}
                      className="w-full p-2.5 rounded-lg border border-dashed border-sky-400/45 bg-sky-500/[0.08] hover:bg-sky-500/[0.14] flex items-center gap-2.5 text-left cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-sky-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sky-200 truncate">
                          {originalTrack ? originalTrack.name : '1. Upload Original Video / Audio'}
                        </div>
                        <div className="text-[10px] text-zinc-400 tabular-nums">
                          {originalTrack
                            ? `${formatTimestamp(originalTrack.durationSec, false)} · ${originalTrack.isVideo ? 'Video + Audio' : 'Audio Only'}`
                            : 'MP4, MKV, MOV, WebM, MP3, WAV, M4A'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => fullDubInputRef.current?.click()}
                      className="w-full p-2.5 rounded-lg border border-dashed border-emerald-400/45 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] flex items-center gap-2.5 text-left cursor-pointer disabled:opacity-50"
                    >
                      <Music2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-emerald-200 truncate">
                          {dubClips.length === 1 ? dubClips[0].name : '2. Upload Full Fan-Dubbed Audio'}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Ready single full episode track (MP3, WAV, M4A, MP4)
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => clipsInputRef.current?.click()}
                      className="w-full p-2 rounded-lg border border-dashed border-rose-400/35 bg-rose-500/[0.05] hover:bg-rose-500/[0.11] flex items-center gap-2 text-left cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-rose-200 text-[11px]">Or Add Multi-Part Clips ({dubClips.length})</div>
                        <div className="text-[9.5px] text-zinc-400">Multi-select allowed · auto natural-sorted by Part #</div>
                      </div>
                    </button>

                    {/* Timing Comparison Bar */}
                    <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-semibold text-zinc-200">Timing Comparison</span>
                        {timingReport && (
                          <span className="text-amber-300 font-mono tabular-nums text-[10px]">
                            {timingReport.offsetSec >= 0 ? '+' : ''}{timingReport.offsetSec.toFixed(2)}s ({Math.round(timingReport.confidence * 100)}%)
                          </span>
                        )}
                      </div>
                      {timingReport ? (
                        <div className="text-[10px] text-zinc-300 space-y-1">
                          <div>{timingReport.statusText}</div>
                          <div className="text-zinc-400 tabular-nums">
                            Orig {formatTimestamp(timingReport.origDurationSec, false)} vs Dub {formatTimestamp(timingReport.dubDurationSec, false)}
                            {Math.abs(timingReport.driftMsPerMin) > 0 ? ` · Drift ${timingReport.driftMsPerMin > 0 ? '+' : ''}${timingReport.driftMsPerMin} ms/min` : ''}
                          </div>
                          {Math.abs(timingReport.offsetSec) >= 0.05 && (
                            <button
                              type="button"
                              onClick={() => applyOffsetToDubClips(timingReport.offsetSec, `Offset Applied (${timingReport.offsetSec >= 0 ? '+' : ''}${timingReport.offsetSec.toFixed(2)}s)`)}
                              className="w-full py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[10.5px] cursor-pointer"
                            >
                              Apply Sync Offset ({timingReport.offsetSec >= 0 ? '+' : ''}{timingReport.offsetSec.toFixed(2)}s)
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="text-[10px] text-zinc-500">Compare tracks below to measure BGM sync offset & drift.</div>
                      )}
                      <div className="flex items-center gap-1 pt-0.5">
                        {([-0.5, -0.05, 0.05, 0.5] as const).map((step) => (
                          <button
                            key={step}
                            type="button"
                            disabled={dubClips.length === 0}
                            onClick={() => applyOffsetToDubClips(step)}
                            className="flex-1 py-1 rounded bg-white/10 hover:bg-white/20 text-[9.5px] font-bold tabular-nums text-zinc-200 cursor-pointer disabled:opacity-40"
                          >
                            {step > 0 ? `+${step}s` : `${step}s`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={introCutInput}
                        onChange={(e) => setIntroCutInput(e.target.value)}
                        placeholder="Intro (MM:SS)"
                        className="w-24 px-2 py-2 rounded-md bg-black/50 border border-white/15 text-[10.5px] tabular-nums outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !originalTrack || dubClips.length === 0}
                        onClick={() => void handleAutoSyncAndAnalyze(false)}
                        className="flex-1 py-2 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-black font-bold text-[10.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 leading-tight text-center"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>Compare Audio &amp; Detect Missing Voice + Pitch Issues</span>
                      </button>
                    </div>

                    {/* Clip List */}
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-semibold text-zinc-400">Synced Fan-Dub Clips</div>
                      {dubClips.length === 0 ? (
                        <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-zinc-500 text-[11px]">
                          No dubbed clips added yet.
                        </div>
                      ) : (
                        dubClips.map((c, idx) => {
                          const isSel = c.id === selectedClipId;
                          return (
                            <div
                              key={c.id}
                              onClick={() => setSelectedClipId(c.id)}
                              className={`p-2 rounded-lg border flex flex-col gap-1.5 cursor-pointer ${
                                isSel ? 'bg-rose-500/15 border-rose-400/60' : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-zinc-100 truncate text-[11px]">{c.name}</div>
                                  <div className="text-[10px] text-zinc-400 tabular-nums">
                                    @{formatTimestamp(c.alignedStartSec, false)} · {formatTimestamp(getClipEffectiveDuration(c), false)} · {c.syncLabel || 'Ready'}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {idx >= 1 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const startCheck = Math.max(0, c.alignedStartSec - 2.5);
                                        setPlayheadSec(startCheck);
                                        startPlaybackFrom(startCheck, 5.0, 'master');
                                      }}
                                      className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[9.5px] font-bold cursor-pointer whitespace-nowrap"
                                    >
                                      Check Cut
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      pushUndoSnapshot();
                                      setDubClips((prev) => prev.filter((x) => x.id !== c.id));
                                      if (selectedClipId === c.id) setSelectedClipId(null);
                                    }}
                                    aria-label={`Remove ${c.name}`}
                                    className="p-1 rounded hover:bg-red-600/40 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              {c.seamNote && (
                                <div className="text-[9.5px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded px-1.5 py-0.5">
                                  {c.seamNote}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Export settings inline */}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-400">Export Quality</div>
                      <div className="flex items-center gap-1.5">
                        {([128, 160, 192, 256] as const).map((br) => (
                          <button
                            key={br}
                            type="button"
                            onClick={() => setExportBitrate(br)}
                            className={`flex-1 py-1 rounded text-[10px] font-bold cursor-pointer ${
                              exportBitrate === br ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'
                            }`}
                          >
                            {br}k
                          </button>
                        ))}
                        <select
                          value={exportFormat}
                          onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                          className="px-2 py-1 rounded bg-black/60 border border-white/15 text-[10px] font-bold"
                        >
                          <option value="m4a">.M4A</option>
                          <option value="wav">.WAV</option>
                        </select>
                      </div>
                      <div className="text-[10px] text-zinc-400 tabular-nums">
                        Estimated audio size: ~{estimateCompressedSizeMB(originalTrack?.durationSec || 3600, exportBitrate)} MB
                      </div>
                      {masterOut && (
                        <audio controls src={masterOut.url} className="w-full h-8" />
                      )}
                    </div>
                  </>
                )}

                {inspectorTab === 'crop' && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-[11px] font-semibold text-zinc-300 mb-1.5">Aspect Ratio</div>
                      <div className="grid grid-cols-5 gap-1">
                        {(['original', '16:9', '9:16', '4:3', '1:1'] as const).map((ar) => (
                          <button
                            key={ar}
                            type="button"
                            onClick={() => setAspectPreset(ar)}
                            className={`py-1.5 rounded text-[10px] font-bold uppercase cursor-pointer ${
                              aspectPreset === ar ? 'bg-rose-600 text-white' : 'bg-white/10 text-zinc-300'
                            }`}
                          >
                            {ar}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span>Zoom</span>
                        <span className="tabular-nums text-zinc-400">{zoomPct}%</span>
                      </div>
                      <input type="range" min={100} max={200} value={zoomPct} onChange={(e) => setZoomPct(Number(e.target.value))} className="w-full accent-rose-500" />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span>Pan Horizontal</span>
                        <span className="tabular-nums text-zinc-400">{panX}%</span>
                      </div>
                      <input type="range" min={-100} max={100} value={panX} onChange={(e) => setPanX(Number(e.target.value))} className="w-full accent-rose-500" />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span>Pan Vertical</span>
                        <span className="tabular-nums text-zinc-400">{panY}%</span>
                      </div>
                      <input type="range" min={-100} max={100} value={panY} onChange={(e) => setPanY(Number(e.target.value))} className="w-full accent-rose-500" />
                    </label>

                    <div className="pt-2 border-t border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200">Top-Right Watermark Blur Box</span>
                        <button
                          type="button"
                          onClick={() => setWatermark((w) => ({ ...w, enabled: !w.enabled }))}
                          className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            watermark.enabled ? 'bg-emerald-500 text-black' : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          {watermark.enabled ? 'Active' : 'Enable'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setWatermark((w) => ({ ...w, enabled: true, style: 'blur' }))}
                          className={`py-1 rounded text-[10px] font-bold cursor-pointer ${
                            watermark.style === 'blur' ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          Soft Blur
                        </button>
                        <button
                          type="button"
                          onClick={() => setWatermark((w) => ({ ...w, enabled: true, style: 'solid' }))}
                          className={`py-1 rounded text-[10px] font-bold cursor-pointer ${
                            watermark.style === 'solid' ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          Dark Cover
                        </button>
                      </div>
                      {([
                        ['xPct', 'X Position', 0, 90],
                        ['yPct', 'Y Position', 0, 90],
                        ['wPct', 'Width', 5, 50],
                        ['hPct', 'Height', 4, 30],
                        ['blurPx', 'Blur Strength', 4, 28],
                      ] as const).map(([key, label, min, max]) => (
                        <label key={key} className="block space-y-0.5">
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>{label}</span>
                            <span className="tabular-nums">{watermark[key]}</span>
                          </div>
                          <input
                            type="range"
                            min={min}
                            max={max}
                            value={watermark[key]}
                            onChange={(e) => setWatermark((w) => ({ ...w, [key]: Number(e.target.value) }))}
                            className="w-full accent-amber-400"
                          />
                        </label>
                      ))}
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-zinc-300">Extra Blur Boxes ({extraWatermarks.length})</span>
                          <button
                            type="button"
                            onClick={() => {
                              pushUndoSnapshot();
                              setExtraWatermarks((prev) => [
                                ...prev,
                                {
                                  id: `wm-${Date.now()}`,
                                  label: `Box ${prev.length + 2}`,
                                  enabled: true,
                                  style: 'blur',
                                  xPct: 4,
                                  yPct: 4,
                                  wPct: 22,
                                  hPct: 9,
                                  blurPx: 14,
                                },
                              ]);
                            }}
                            className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
                          >
                            + Add Box
                          </button>
                        </div>
                        {extraWatermarks.map((box) => (
                          <div key={box.id} className="p-2 rounded-lg bg-white/[0.03] border border-white/10 space-y-1.5 text-[10px]">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-zinc-200">{box.label}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setExtraWatermarks((prev) => prev.map((b) => (b.id === box.id ? { ...b, style: b.style === 'blur' ? 'solid' : 'blur' } : b)))}
                                  className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-200 cursor-pointer"
                                >
                                  {box.style === 'blur' ? 'Blur' : 'Solid'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    pushUndoSnapshot();
                                    setExtraWatermarks((prev) => prev.filter((b) => b.id !== box.id));
                                  }}
                                  className="p-0.5 rounded hover:bg-red-600/40 text-zinc-400 hover:text-white cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {([
                                ['xPct', 'X', 0, 90],
                                ['yPct', 'Y', 0, 90],
                                ['wPct', 'W', 4, 50],
                                ['hPct', 'H', 4, 30],
                              ] as const).map(([k, lbl, mn, mx]) => (
                                <label key={k} className="block">
                                  <span className="text-zinc-400">{lbl} {box[k]}%</span>
                                  <input
                                    type="range"
                                    min={mn}
                                    max={mx}
                                    value={box[k]}
                                    onChange={(e) => setExtraWatermarks((prev) => prev.map((b) => (b.id === box.id ? { ...b, [k]: Number(e.target.value) } : b)))}
                                    className="w-full accent-amber-400"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {inspectorTab === 'filters' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((pid) => (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => {
                            const p = FILTER_PRESETS[pid];
                            setVideoFilter({
                              preset: pid,
                              brightness: p.brightness,
                              contrast: p.contrast,
                              saturation: p.saturation,
                              exposure: p.exposure,
                              blur: 0,
                            });
                          }}
                          className={`py-1.5 px-2 rounded text-[11px] font-semibold cursor-pointer ${
                            videoFilter.preset === pid ? 'bg-rose-600 text-white' : 'bg-white/10 text-zinc-300 hover:bg-white/15'
                          }`}
                        >
                          {FILTER_PRESETS[pid].label}
                        </button>
                      ))}
                    </div>

                    {([
                      ['brightness', 'Brightness', 50, 150, '%'],
                      ['contrast', 'Contrast', 50, 150, '%'],
                      ['saturation', 'Saturation', 0, 200, '%'],
                      ['exposure', 'Exposure', -40, 40, ''],
                      ['blur', 'Soft Blur', 0, 10, 'px'],
                    ] as const).map(([key, label, min, max, unit]) => (
                      <label key={key} className="block space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span>{label}</span>
                          <span className="tabular-nums text-zinc-400">{videoFilter[key]}{unit}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={key === 'blur' ? 0.5 : 1}
                          value={videoFilter[key]}
                          onChange={(e) => setVideoFilter((f) => ({ ...f, [key]: Number(e.target.value) }))}
                          className="w-full accent-sky-400"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {inspectorTab === 'text' && (
                  <div className="space-y-3">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newTextDraft}
                        onChange={(e) => setNewTextDraft(e.target.value)}
                        placeholder="Overlay caption..."
                        className="flex-1 px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTextDraft.trim()) return;
                          setTextOverlays((prev) => [
                            ...prev,
                            {
                              id: `txt-${Date.now()}`,
                              text: newTextDraft.trim(),
                              startSec: Number(playheadSec.toFixed(1)),
                              endSec: Number(Math.min(totalDur, playheadSec + 6).toFixed(1)),
                              xPct: 50,
                              yPct: 84,
                              fontSize: 38,
                              color: '#ffffff',
                              bgPill: true,
                              bold: true,
                            },
                          ]);
                        }}
                        className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        + Add Text
                      </button>
                    </div>

                    {textOverlays.length === 0 ? (
                      <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-zinc-500 text-[11px]">
                        Add timed titles, watermarks, or captions previewed live on the video monitor.
                      </div>
                    ) : (
                      textOverlays.map((ov) => (
                        <div key={ov.id} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/10 space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={ov.text}
                              onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, text: e.target.value } : x)))}
                              className="flex-1 px-2 py-1 rounded bg-black/50 border border-white/10 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => setTextOverlays((prev) => prev.filter((x) => x.id !== ov.id))}
                              className="p-1 rounded hover:bg-red-600/40 text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                            <label className="space-y-0.5">
                              <span className="text-zinc-400">Start (s)</span>
                              <input
                                type="number"
                                step={0.5}
                                value={ov.startSec}
                                onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, startSec: Math.max(0, Number(e.target.value)) } : x)))}
                                className="w-full px-1.5 py-0.5 rounded bg-black/50 border border-white/10 tabular-nums"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-zinc-400">End (s)</span>
                              <input
                                type="number"
                                step={0.5}
                                value={ov.endSec}
                                onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, endSec: Math.max(0, Number(e.target.value)) } : x)))}
                                className="w-full px-1.5 py-0.5 rounded bg-black/50 border border-white/10 tabular-nums"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-zinc-400">X ({ov.xPct}%)</span>
                              <input type="range" min={10} max={90} value={ov.xPct} onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, xPct: Number(e.target.value) } : x)))} className="w-full accent-purple-400" />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-zinc-400">Y ({ov.yPct}%)</span>
                              <input type="range" min={8} max={92} value={ov.yPct} onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, yPct: Number(e.target.value) } : x)))} className="w-full accent-purple-400" />
                            </label>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <input type="color" value={ov.color} onChange={(e) => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, color: e.target.value } : x)))} className="w-7 h-5 bg-transparent border-0 cursor-pointer" />
                            <select
                              value={ov.animStyle || 'none'}
                              onChange={(e) =>
                                setTextOverlays((prev) =>
                                  prev.map((x) =>
                                    x.id === ov.id
                                      ? { ...x, animStyle: e.target.value as TextOverlayItem['animStyle'] }
                                      : x
                                  )
                                )
                              }
                              className="px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-[10px] text-zinc-200"
                            >
                              <option value="none">Static</option>
                              <option value="fade">Fade</option>
                              <option value="pop">Pop In</option>
                              <option value="slide_up">Slide Up</option>
                              <option value="typewriter">Typewriter</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, bgPill: !x.bgPill } : x)))}
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${ov.bgPill ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}`}
                            >
                              BG
                            </button>
                            <button
                              type="button"
                              onClick={() => setTextOverlays((prev) => prev.map((x) => (x.id === ov.id ? { ...x, bold: !x.bold } : x)))}
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${ov.bold ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}`}
                            >
                              Bold
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {inspectorTab === 'audio' && (
                  <div className="space-y-3">
                    {selectedClip ? (
                      <div className="p-2.5 rounded-lg bg-rose-500/[0.08] border border-rose-400/35 space-y-2">
                        <div className="font-semibold text-rose-200 truncate text-[11px]">Clip FX: {selectedClip.name}</div>
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span>Speed</span>
                            <span className="tabular-nums">{(selectedClip.speed ?? 1).toFixed(2)}x</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.05}
                            value={selectedClip.speed ?? 1}
                            onChange={(e) => setDubClips((prev) => prev.map((c) => (c.id === selectedClip.id ? { ...c, speed: Number(e.target.value) } : c)))}
                            className="w-full accent-rose-400"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span>Pitch Shift</span>
                            <span className="tabular-nums">{selectedClip.pitchSemitones ?? 0} st</span>
                          </div>
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={1}
                            value={selectedClip.pitchSemitones ?? 0}
                            onChange={(e) => setDubClips((prev) => prev.map((c) => (c.id === selectedClip.id ? { ...c, pitchSemitones: Number(e.target.value) } : c)))}
                            className="w-full accent-rose-400"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span>Volume Gain</span>
                            <span className="tabular-nums">{Math.round((selectedClip.gain ?? 1) * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={0.05}
                            value={selectedClip.gain ?? 1}
                            onChange={(e) => setDubClips((prev) => prev.map((c) => (c.id === selectedClip.id ? { ...c, gain: Number(e.target.value) } : c)))}
                            className="w-full accent-rose-400"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2 text-[10px]">
                          <label className="space-y-0.5">
                            <span>Fade In ({(selectedClip.fadeInSec ?? 0).toFixed(1)}s)</span>
                            <input type="range" min={0} max={5} step={0.1} value={selectedClip.fadeInSec ?? 0} onChange={(e) => setDubClips((prev) => prev.map((c) => (c.id === selectedClip.id ? { ...c, fadeInSec: Number(e.target.value) } : c)))} className="w-full accent-amber-400" />
                          </label>
                          <label className="space-y-0.5">
                            <span>Fade Out ({(selectedClip.fadeOutSec ?? 0).toFixed(1)}s)</span>
                            <input type="range" min={0} max={5} step={0.1} value={selectedClip.fadeOutSec ?? 0} onChange={(e) => setDubClips((prev) => prev.map((c) => (c.id === selectedClip.id ? { ...c, fadeOutSec: Number(e.target.value) } : c)))} className="w-full accent-amber-400" />
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/10 text-[11px] text-zinc-400">
                        Select a Fan-Dub clip to adjust Speed, Pitch, Gain, and Fade In/Out.
                      </div>
                    )}

                    {/* Missing Dialogues */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200">Missing Dialogues ({missingGaps.length})</span>
                        <label className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                          <input type="checkbox" checked={options.autoFillMissing} onChange={(e) => setOptions((o) => ({ ...o, autoFillMissing: e.target.checked }))} />
                          Auto-Fill
                        </label>
                      </div>
                      {missingGaps.length === 0 ? (
                        <div className="text-[10px] text-zinc-500">Run Auto-Sync to detect silent missing lines.</div>
                      ) : (
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {missingGaps.map((g) => (
                            <div key={g.id} className="px-2 py-1.5 rounded bg-white/[0.04] border border-white/10 flex items-center justify-between gap-1 text-[10px]">
                              <label className="flex items-center gap-1.5 min-w-0">
                                <input type="checkbox" checked={g.enabled} onChange={() => setMissingGaps((prev) => prev.map((x) => (x.id === g.id ? { ...x, enabled: !x.enabled } : x)))} />
                                <span className="tabular-nums truncate">{formatTimestamp(g.startSec, false)}–{formatTimestamp(g.endSec, false)}</span>
                              </label>
                              <div className="flex items-center gap-1 shrink-0">
                                <button type="button" onClick={() => startPlaybackFrom(g.startSec, g.durationSec + 1, 'original')} className="px-1.5 py-0.5 rounded bg-sky-600/40 text-sky-100 cursor-pointer">Orig</button>
                                <button type="button" onClick={() => startPlaybackFrom(g.startSec, g.durationSec + 1, 'raw_dub')} className="px-1.5 py-0.5 rounded bg-rose-600/40 text-rose-100 cursor-pointer">Dub</button>
                                <button type="button" onClick={() => startPlaybackFrom(g.startSec, g.durationSec + 1, 'master')} className="px-1.5 py-0.5 rounded bg-amber-500/40 text-amber-100 cursor-pointer">Fixed</button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Audio DSP Mastering: Auto-Loudness, Soft Noise Gate & 3-Band EQ */}
                    <div className="pt-2 border-t border-white/10 space-y-2 text-[11px]">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Auto-Loudness (-14 LUFS Match)</span>
                        <input
                          type="checkbox"
                          checked={options.enableLoudnessNorm !== false}
                          onChange={(e) => setOptions((o) => ({ ...o, enableLoudnessNorm: e.target.checked }))}
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Soft Noise Gate (Between Lines)</span>
                        <input
                          type="checkbox"
                          checked={Boolean(options.enableNoiseGate)}
                          onChange={(e) => setOptions((o) => ({ ...o, enableNoiseGate: e.target.checked }))}
                        />
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Bass ({options.eqBassDb ?? 0}dB)</span>
                          <input type="range" min={-12} max={12} step={1} value={options.eqBassDb ?? 0} onChange={(e) => setOptions((o) => ({ ...o, eqBassDb: Number(e.target.value) }))} className="w-full accent-sky-400" />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Voice ({options.eqPresenceDb ?? 0}dB)</span>
                          <input type="range" min={-12} max={12} step={1} value={options.eqPresenceDb ?? 0} onChange={(e) => setOptions((o) => ({ ...o, eqPresenceDb: Number(e.target.value) }))} className="w-full accent-amber-400" />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Treble ({options.eqTrebleDb ?? 0}dB)</span>
                          <input type="range" min={-12} max={12} step={1} value={options.eqTrebleDb ?? 0} onChange={(e) => setOptions((o) => ({ ...o, eqTrebleDb: Number(e.target.value) }))} className="w-full accent-rose-400" />
                        </label>
                      </div>
                      <label className="flex items-center justify-between cursor-pointer pt-1">
                        <span>Keep Original Songs / OST</span>
                        <input type="checkbox" checked={options.keepOriginalSongs} onChange={(e) => setOptions((o) => ({ ...o, keepOriginalSongs: e.target.checked }))} />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Gentle Crackle / De-Clipper</span>
                        <input type="checkbox" checked={options.enableCrackleRepair} onChange={(e) => setOptions((o) => ({ ...o, enableCrackleRepair: e.target.checked }))} />
                      </label>
                      <div className="flex items-center gap-1 pt-1">
                        <input type="text" value={manualSongStart} onChange={(e) => setManualSongStart(e.target.value)} placeholder="00:00" className="w-16 px-1.5 py-1 rounded bg-black/50 border border-white/15 text-[10px] tabular-nums" />
                        <input type="text" value={manualSongEnd} onChange={(e) => setManualSongEnd(e.target.value)} placeholder="01:00" className="w-16 px-1.5 py-1 rounded bg-black/50 border border-white/15 text-[10px] tabular-nums" />
                        <input type="text" value={manualSongLabel} onChange={(e) => setManualSongLabel(e.target.value)} placeholder="OST label" className="flex-1 px-1.5 py-1 rounded bg-black/50 border border-white/15 text-[10px]" />
                        <button
                          type="button"
                          onClick={() => {
                            const s = parseTimestampToSeconds(manualSongStart);
                            const e = parseTimestampToSeconds(manualSongEnd);
                            if (s === null || e === null || e <= s) return;
                            setSongZones((prev) => [...prev, { id: `song-${Date.now()}`, startSec: s, endSec: e, durationSec: e - s, label: manualSongLabel || 'OST', mode: 'pure_original', enabled: true, isManual: true }]);
                            setOptions((o) => ({ ...o, keepOriginalSongs: true }));
                          }}
                          className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </aside>

            {/* RIGHT PANEL: Live Composited Monitor + Pro Transport */}
            <main className="lg:col-span-7 xl:col-span-8 min-h-0 flex flex-col bg-[#05060a]">
              <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
                <canvas
                  ref={previewCanvasRef}
                  className="max-w-full max-h-full rounded-lg border border-white/10 bg-black shadow-2xl"
                />
              </div>

              {/* Pro Transport Strip */}
              <div className="shrink-0 px-3 sm:px-4 py-2 bg-[#0d1018] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const t = Math.max(0, playheadSec - 5);
                      setPlayheadSec(t);
                      if (isPlaying) startPlaybackFrom(t);
                    }}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                    title="Back 5s"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => (isPlaying ? stopTransport() : startPlaybackFrom(playheadSec))}
                    disabled={!originalTrack}
                    className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const t = Math.min(totalDur, playheadSec + 5);
                      setPlayheadSec(t);
                      if (isPlaying) startPlaybackFrom(t);
                    }}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                    title="Forward 5s"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <span className="ml-2 text-xs font-mono tabular-nums text-amber-300">
                    {formatTimestamp(playheadSec, true)} / {formatTimestamp(totalDur, false)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={undoDepth === 0}
                    onClick={handleUndo}
                    title="Undo (Ctrl+Z)"
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer disabled:opacity-35"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={redoDepth === 0}
                    onClick={handleRedo}
                    title="Redo (Ctrl+Y)"
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer disabled:opacity-35"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={handleSplitSelected} title="Split at playhead (S)" className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Scissors className="w-3.5 h-3.5" /> Split
                  </button>
                  <button
                    type="button"
                    disabled={!selectedClipId}
                    onClick={() => {
                      if (!selectedClipId) return;
                      pushUndoSnapshot();
                      setDubClips((prev) => prev.filter((c) => c.id !== selectedClipId));
                      setSelectedClipId(null);
                    }}
                    title="Delete selected clip (Delete)"
                    className="px-2.5 py-1 rounded bg-white/10 hover:bg-red-600/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                  <button type="button" onClick={handleAutoJoinClips} className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Link2 className="w-3.5 h-3.5" /> Join
                  </button>
                  <button type="button" onClick={handleAutoCutSeams} title="Auto-cut small 0.1s–12s overlaps at quiet RMS pause" className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Scissors className="w-3 h-3" /> Cut Overlaps
                  </button>

                  <div className="hidden sm:flex items-center gap-0.5 ml-1 p-0.5 rounded bg-black/50 border border-white/10">
                    {([
                      ['master', 'Master'],
                      ['original', 'Orig'],
                      ['raw_dub', 'Dub'],
                    ] as const).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMonitorMode(m);
                          if (isPlaying) startPlaybackFrom(playheadSec, 120, m);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          monitorMode === m ? 'bg-amber-400 text-black' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </main>
          </div>

          {/* 3. BOTTOM FULL-WIDTH DUAL-WAVEFORM TIMELINE */}
          <section className="shrink-0 h-[256px] bg-[#0a0d14] border-t border-white/15 flex flex-col">
            <div className="shrink-0 min-h-8 px-3 py-1 bg-[#0e121c] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-zinc-300">Dual-Waveform Timeline · Drag cut edges in T3 · Click markers to jump</span>
                <button
                  type="button"
                  disabled={!originalTrack}
                  onClick={() => {
                    const s = Number(playheadSec.toFixed(2));
                    const e = Number(Math.min(totalDur, s + 2.5).toFixed(2));
                    setMissingGaps((prev) => [
                      ...prev,
                      {
                        id: `custom-${Date.now()}`,
                        startSec: s,
                        endSec: e,
                        durationSec: Number((e - s).toFixed(2)),
                        reason: 'bgm_only',
                        origVocalDb: -20,
                        dubVocalDb: -32,
                        vocalDropDb: 12,
                        enabled: true,
                        padMs: 80,
                      },
                    ]);
                    setBottomTab('missing_voice');
                    showToast(`Added custom Original cut at ${formatTimestamp(s, true)}`);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 font-bold text-[10px] cursor-pointer disabled:opacity-40"
                >
                  + Mark Custom Cut Here
                </button>
                <button
                  type="button"
                  disabled={!originalTrack}
                  onClick={() => {
                    const s = Number(playheadSec.toFixed(2));
                    setCutInSec(s);
                    showToast(`In point set at ${formatTimestamp(s, true)}`);
                  }}
                  className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-bold text-[10px] cursor-pointer disabled:opacity-40"
                >
                  [ Set In{cutInSec !== null ? ` (${formatTimestamp(cutInSec, true)})` : ''}
                </button>
                <button
                  type="button"
                  disabled={!originalTrack}
                  onClick={() => {
                    const e = Number(playheadSec.toFixed(2));
                    setCutOutSec(e);
                    showToast(`Out point set at ${formatTimestamp(e, true)}`);
                  }}
                  className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-bold text-[10px] cursor-pointer disabled:opacity-40"
                >
                  Set Out ]{cutOutSec !== null ? ` (${formatTimestamp(cutOutSec, true)})` : ''}
                </button>
                <button
                  type="button"
                  disabled={!originalTrack || cutInSec === null || cutOutSec === null || cutOutSec <= cutInSec}
                  onClick={() => {
                    if (cutInSec === null || cutOutSec === null || cutOutSec <= cutInSec) return;
                    const s = Number(Math.max(0, cutInSec).toFixed(2));
                    const e = Number(Math.min(totalDur, cutOutSec).toFixed(2));
                    if (e <= s + 0.05) return;
                    setMissingGaps((prev) => [
                      ...prev,
                      {
                        id: `inout-${Date.now()}`,
                        startSec: s,
                        endSec: e,
                        durationSec: Number((e - s).toFixed(2)),
                        reason: 'bgm_only',
                        origVocalDb: -20,
                        dubVocalDb: -34,
                        vocalDropDb: 14,
                        enabled: true,
                        padMs: 80,
                      },
                    ]);
                    setBottomTab('missing_voice');
                    setCutInSec(null);
                    setCutOutSec(null);
                    showToast(`✂️ Cut & filled ${formatTimestamp(s, true)} → ${formatTimestamp(e, true)} from Original (80ms crossfade)`);
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-200 font-bold text-[10px] cursor-pointer disabled:opacity-40"
                >
                  ✂️ Cut &amp; Fill from Original
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setOrigMuted((m) => !m)} className="inline-flex items-center gap-1 text-sky-300 cursor-pointer">
                  {origMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />} Orig
                </button>
                <input type="range" min={0} max={1.5} step={0.05} value={origVol} onChange={(e) => setOrigVol(Number(e.target.value))} className="w-14 accent-sky-400" />
                <button type="button" onClick={() => setDubMuted((m) => !m)} className="inline-flex items-center gap-1 text-rose-300 cursor-pointer ml-1">
                  {dubMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />} Dub
                </button>
                <input type="range" min={0} max={1.5} step={0.05} value={dubVol} onChange={(e) => setDubVol(Number(e.target.value))} className="w-14 accent-rose-400" />
                <span className="text-zinc-400 ml-2">Zoom {timelineZoom.toFixed(1)}x</span>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={timelineZoom}
                  onChange={(e) => {
                    const nextZ = Number(e.target.value);
                    setTimelineZoom(nextZ);
                    window.requestAnimationFrame(() => {
                      const scroller = timelineScrollRef.current;
                      if (!scroller || totalDur <= 0) return;
                      const widthPx = Math.max(820, Math.round(980 * nextZ));
                      const x = (playheadSec / totalDur) * widthPx;
                      scroller.scrollLeft = Math.max(0, x - scroller.clientWidth * 0.5);
                    });
                  }}
                  className="w-24 accent-amber-400"
                />
              </div>
            </div>
            <div className="flex-1 min-h-0 flex overflow-hidden">
              <div className="w-28 shrink-0 bg-[#0d1018] border-r border-white/10 text-[10px] font-semibold select-none">
                <div className="h-[28px] px-2 flex items-center text-zinc-500 border-b border-white/10">Time</div>
                <div className="h-[48px] px-2 flex items-center text-sky-300 border-b border-white/5">Original</div>
                <div className="h-[54px] px-2 flex items-center text-rose-300 border-b border-white/5">Fan-Dub</div>
                <div className="h-[42px] px-2 flex items-center text-amber-300 border-b border-white/5">Applied Cuts</div>
                <div className="h-[40px] px-2 flex items-center text-purple-300">Pitch / Text</div>
              </div>
              <div ref={timelineScrollRef} className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
                <canvas
                  ref={timelineCanvasRef}
                  onPointerDown={handleTimelinePointerDown}
                  onPointerMove={handleTimelinePointerMove}
                  onPointerUp={handleTimelinePointerUp}
                  className="block cursor-crosshair touch-none"
                />
              </div>
            </div>
          </section>

          {/* 4. THREE CLEAN INSPECTOR TABS BELOW THE TIMELINE */}
          <section className="shrink-0 bg-[#0b0e16] border-t border-white/15">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#090c13] border-b border-white/10 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1">
                {([
                  { id: 'missing_voice', label: `Missing Voice (BGM Only) (${missingGaps.length})`, color: 'amber' },
                  { id: 'pitch_fix', label: `Pitch & Audio Fix (${pitchIssues.length})`, color: 'purple' },
                  { id: 'audio_watermark', label: `Audio Watermark (${watermarkConfig.enabled ? wmComputedTimestamps.length : 'Off'})`, color: 'cyan' },
                ] as const).map((t) => {
                  const active = bottomTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBottomTab(t.id)}
                      className={`px-3 py-1.5 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
                        active
                          ? t.color === 'amber'
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                            : t.color === 'purple'
                            ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                            : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-zinc-400 shrink-0">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> BGM-Only</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> Silent</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400" /> Pitch/Glitch</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-cyan-400" /> Watermark</span>
              </div>
            </div>

            <div className="p-3 max-h-[260px] overflow-y-auto text-xs">
              {bottomTab === 'missing_voice' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-zinc-300">
                      Detected sections where Original has speech while Fan-Dub has BGM-only or silence. Approved cuts use loudness-matched 80 ms crossfades.
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={missingGaps.length === 0}
                        onClick={() => setMissingGaps((prev) => prev.map((g) => ({ ...g, enabled: true })))}
                        className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-[10.5px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Fix All
                      </button>
                      <button
                        type="button"
                        disabled={missingGaps.length === 0}
                        onClick={() => setMissingGaps((prev) => prev.map((g) => ({ ...g, enabled: false })))}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                  {missingGaps.length === 0 ? (
                    <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-zinc-500 text-[11px]">
                      Click <strong>Compare Audio &amp; Detect Missing Voice + Pitch Issues</strong> or use <strong>+ Mark Custom Cut Here</strong> on the timeline.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                      {missingGaps.map((g) => (
                        <div key={g.id} className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[10.5px] ${g.enabled ? 'bg-amber-500/10 border-amber-400/45' : 'bg-white/[0.03] border-white/10'}`}>
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className={`px-1.5 py-0.5 rounded font-bold text-[9.5px] uppercase ${g.reason === 'bgm_only' ? 'bg-amber-500/25 text-amber-200' : 'bg-red-500/25 text-red-200'}`}>
                              {g.reason === 'bgm_only' ? 'BGM Only' : 'Silent'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPlayheadSec(g.startSec)}
                              className="font-mono tabular-nums text-zinc-100 hover:text-amber-300 cursor-pointer"
                            >
                              {formatTimestamp(g.startSec, true)} → {formatTimestamp(g.endSec, true)}
                            </button>
                            <span className="text-[9.5px] text-zinc-400 tabular-nums">Drop {g.vocalDropDb.toFixed(1)} dB</span>
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            <input
                              type="number"
                              step={0.1}
                              value={g.startSec}
                              onChange={(e) => {
                                const ns = Math.max(0, Math.min(g.endSec - 0.2, Number(e.target.value)));
                                setMissingGaps((prev) => prev.map((x) => (x.id === g.id ? { ...x, startSec: Number(ns.toFixed(2)), durationSec: Number((x.endSec - ns).toFixed(2)) } : x)));
                              }}
                              className="w-14 px-1 py-0.5 rounded bg-black/50 border border-white/15 tabular-nums text-[10px]"
                              title="Start seconds"
                            />
                            <input
                              type="number"
                              step={0.1}
                              value={g.endSec}
                              onChange={(e) => {
                                const ne = Math.min(totalDur, Math.max(g.startSec + 0.2, Number(e.target.value)));
                                setMissingGaps((prev) => prev.map((x) => (x.id === g.id ? { ...x, endSec: Number(ne.toFixed(2)), durationSec: Number((ne - x.startSec).toFixed(2)) } : x)));
                              }}
                              className="w-14 px-1 py-0.5 rounded bg-black/50 border border-white/15 tabular-nums text-[10px]"
                              title="End seconds"
                            />
                            <button
                              type="button"
                              onClick={() => focusTimelineAt(Math.max(0, g.startSec - 1), 8)}
                              className="px-1.5 py-0.5 rounded bg-cyan-500/25 hover:bg-cyan-500/40 text-cyan-100 cursor-pointer font-semibold"
                            >
                              🔍 Focus
                            </button>
                            <button type="button" onClick={() => startPlaybackFrom(Math.max(0, g.startSec - 0.3), g.durationSec + 1.2, 'original')} className="px-1.5 py-0.5 rounded bg-sky-600/40 text-sky-100 cursor-pointer font-semibold">Orig</button>
                            <button type="button" onClick={() => startPlaybackFrom(Math.max(0, g.startSec - 0.3), g.durationSec + 1.2, 'raw_dub')} className="px-1.5 py-0.5 rounded bg-rose-600/40 text-rose-100 cursor-pointer font-semibold">Dub</button>
                            <button type="button" onClick={() => startPlaybackFrom(Math.max(0, g.startSec - 0.3), g.durationSec + 1.2, 'master')} className="px-1.5 py-0.5 rounded bg-amber-500/45 text-amber-100 cursor-pointer font-semibold">Fixed</button>
                            <button
                              type="button"
                              onClick={() => setMissingGaps((prev) => prev.map((x) => (x.id === g.id ? { ...x, enabled: !x.enabled } : x)))}
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${g.enabled ? 'bg-emerald-500 text-black' : 'bg-white/10 text-zinc-200 hover:bg-white/20'}`}
                            >
                              {g.enabled ? 'Cut & Fix ON' : 'Cut & Fix from Original'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {bottomTab === 'pitch_fix' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-[11px] font-semibold text-zinc-200">Global Pitch Shift</span>
                      <input
                        type="range"
                        min={-6}
                        max={6}
                        step={0.5}
                        value={globalPitchSt}
                        onChange={(e) => setGlobalPitchSt(Number(e.target.value))}
                        className="w-32 accent-purple-400"
                      />
                      <span className="text-[11px] font-mono tabular-nums text-purple-200">{globalPitchSt >= 0 ? `+${globalPitchSt}` : globalPitchSt} st</span>
                      {Math.abs(globalPitchSt) > 0 && (
                        <button type="button" onClick={() => setGlobalPitchSt(0)} className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] cursor-pointer">Reset</button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pitchIssues.length === 0}
                        onClick={() => setPitchIssues((prev) => prev.map((z) => ({ ...z, enabled: true, pitchSemitones: z.suggestedPitchSemitones })))}
                        className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Auto-Fix All
                      </button>
                      <button
                        type="button"
                        disabled={pitchIssues.length === 0}
                        onClick={() => setPitchIssues((prev) => prev.map((z) => ({ ...z, enabled: false, pitchSemitones: 0 })))}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-zinc-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Disable All
                      </button>
                    </div>
                  </div>

                  {pitchIssues.length === 0 ? (
                    <div className="p-3 rounded-lg bg-white/[0.03] border border-white/10 text-zinc-500 text-[11px]">
                      No clipped peaks, harsh 4.5–9 kHz screech spikes, or pitch glitches detected yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                      {pitchIssues.map((z) => (
                        <div key={z.id} className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[10.5px] ${z.enabled ? 'bg-purple-500/10 border-purple-400/45' : 'bg-white/[0.03] border-white/10'}`}>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 text-[9.5px] font-bold uppercase">{z.kind.replace('_', ' ')}</span>
                              <button type="button" onClick={() => setPlayheadSec(z.startSec)} className="font-mono tabular-nums text-zinc-100 hover:text-purple-300 cursor-pointer">
                                {formatTimestamp(z.startSec, true)} → {formatTimestamp(z.endSec, true)}
                              </button>
                            </div>
                            <div className="text-[9.5px] text-zinc-400 mt-0.5">{z.note}</div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <label className="inline-flex items-center gap-1 text-[9.5px] text-zinc-300">
                              <span>Pitch</span>
                              <input
                                type="range"
                                min={-6}
                                max={6}
                                step={0.5}
                                value={z.pitchSemitones}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  setPitchIssues((prev) => prev.map((x) => (x.id === z.id ? { ...x, pitchSemitones: v, enabled: true } : x)));
                                }}
                                className="w-16 accent-purple-400"
                              />
                              <span className="w-8 tabular-nums">{z.pitchSemitones >= 0 ? `+${z.pitchSemitones}` : z.pitchSemitones}</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => focusTimelineAt(Math.max(0, z.startSec - 1), 8)}
                              className="px-1.5 py-0.5 rounded bg-cyan-500/25 hover:bg-cyan-500/40 text-cyan-100 cursor-pointer font-semibold"
                            >
                              🔍 Focus
                            </button>
                            <button type="button" onClick={() => startPlaybackFrom(Math.max(0, z.startSec - 0.4), Math.max(2.0, z.durationSec + 1.2), 'master', true)} className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-200 cursor-pointer">Before</button>
                            <button type="button" onClick={() => startPlaybackFrom(Math.max(0, z.startSec - 0.4), Math.max(2.0, z.durationSec + 1.2), 'master', false)} className="px-1.5 py-0.5 rounded bg-purple-600/50 text-purple-100 cursor-pointer">After</button>
                            <button
                              type="button"
                              onClick={() => setPitchIssues((prev) => prev.map((x) => (x.id === z.id ? { ...x, enabled: !x.enabled } : x)))}
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${z.enabled ? 'bg-emerald-500 text-black' : 'bg-white/10 text-zinc-300'}`}
                            >
                              {z.enabled ? 'Fix ON' : 'Fix OFF'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {bottomTab === 'audio_watermark' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                    <div className="lg:col-span-5 space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => wmAudioInputRef.current?.click()}
                          className="flex-1 px-3 py-2 rounded-lg border border-dashed border-cyan-400/45 bg-cyan-500/[0.08] hover:bg-cyan-500/[0.15] text-cyan-200 font-semibold text-[11px] flex items-center gap-2 cursor-pointer truncate"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {watermarkConfig.fileName || 'Upload Watermark Audio (.mp3 / .wav / .m4a / .ogg)'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={!watermarkConfig.buffer}
                          onClick={() => setWatermarkConfig((w) => ({ ...w, enabled: !w.enabled }))}
                          className={`px-3 py-2 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-40 ${
                            watermarkConfig.enabled ? 'bg-cyan-400 text-black' : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          {watermarkConfig.enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-zinc-200 font-semibold">Watermark Volume</span>
                          <span className="font-mono tabular-nums text-cyan-300">{Math.round(watermarkConfig.volume * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          step={5}
                          value={Math.round(watermarkConfig.volume * 100)}
                          onChange={(e) => setWatermarkConfig((w) => ({ ...w, volume: Number(e.target.value) / 100 }))}
                          className="w-full accent-cyan-400"
                        />
                      </label>

                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-zinc-200 font-semibold">Main Audio Ducking</span>
                          <span className="font-mono tabular-nums text-amber-300">{watermarkConfig.duckMainAudioPct}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={50}
                          step={1}
                          value={watermarkConfig.duckMainAudioPct}
                          onChange={(e) => setWatermarkConfig((w) => ({ ...w, duckMainAudioPct: Number(e.target.value) }))}
                          className="w-full accent-amber-400"
                        />
                      </label>
                    </div>

                    <div className="lg:col-span-4 space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-300">Placement Mode</div>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          ['smart_gaps', 'Smart Quiet Gaps'],
                          ['interval', 'Fixed Interval'],
                          ['manual', 'Manual'],
                        ] as const).map(([mode, lbl]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setWatermarkConfig((w) => ({ ...w, placementMode: mode }))}
                            className={`py-1.5 px-1.5 rounded text-[10px] font-bold cursor-pointer ${
                              watermarkConfig.placementMode === mode ? 'bg-cyan-500 text-black' : 'bg-white/10 text-zinc-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Start After (MM:SS)</span>
                          <input
                            type="text"
                            value={wmStartInput}
                            onChange={(e) => {
                              setWmStartInput(e.target.value);
                              const sec = parseTimestampToSeconds(e.target.value);
                              if (sec !== null) setWatermarkConfig((w) => ({ ...w, startOffsetSec: Math.max(0, sec) }));
                            }}
                            className="w-full px-2 py-1 rounded bg-black/50 border border-white/15 tabular-nums"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Repeat Every (Min)</span>
                          <input
                            type="number"
                            min={0.5}
                            max={60}
                            step={0.5}
                            value={wmIntervalMin}
                            onChange={(e) => {
                              const mins = Math.max(0.5, Number(e.target.value) || 1);
                              setWmIntervalMin(mins);
                              setWatermarkConfig((w) => ({ ...w, intervalSec: Math.round(mins * 60) }));
                            }}
                            className="w-full px-2 py-1 rounded bg-black/50 border border-white/15 tabular-nums"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const t = Number(playheadSec.toFixed(2));
                          setWatermarkConfig((w) => ({
                            ...w,
                            enabled: w.buffer ? true : w.enabled,
                            placementMode: 'manual',
                            manualTimestampsSec: Array.from(new Set([...w.manualTimestampsSec, t])).sort((a, b) => a - b),
                          }));
                          showToast(`Added watermark pin at ${formatTimestamp(t, true)}`);
                        }}
                        className="w-full py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-200 font-bold text-[10.5px] cursor-pointer"
                      >
                        + Add Watermark at Playhead ({formatTimestamp(playheadSec, false)})
                      </button>
                    </div>

                    <div className="lg:col-span-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-zinc-300">Timestamps ({wmComputedTimestamps.length})</div>
                      <div className="max-h-28 overflow-y-auto space-y-1">
                        {wmComputedTimestamps.length === 0 ? (
                          <div className="text-[10px] text-zinc-500">Upload watermark audio to preview placement times.</div>
                        ) : (
                          wmComputedTimestamps.map((ts) => (
                            <div key={ts} className="px-2 py-1 rounded bg-white/[0.04] border border-white/10 flex items-center justify-between gap-1 text-[10px]">
                              <span className="font-mono tabular-nums text-cyan-200">{formatTimestamp(ts, false)}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={!originalTrack || !watermarkConfig.buffer}
                                  onClick={() => startPlaybackFrom(Math.max(0, ts - 1.2), 5.0, 'master')}
                                  className="px-1.5 py-0.5 rounded bg-cyan-600/40 text-cyan-100 font-bold cursor-pointer disabled:opacity-40"
                                >
                                  Test Play
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWatermarkConfig((w) => ({
                                      ...w,
                                      placementMode: 'manual',
                                      manualTimestampsSec: (w.placementMode === 'manual' ? w.manualTimestampsSec : wmComputedTimestamps).filter((x) => Math.abs(x - ts) > 0.05),
                                    }));
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-red-600/50 text-zinc-300 hover:text-white cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : studioMode === 'compressor' ? (
        /* STANDALONE AUDIO COMPRESSOR (800 MB -> 70-120 MB .M4A) */
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-[#0e111b] border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Music2 className="w-6 h-6 text-amber-400" />
              <div>
                <h2 className="text-lg font-bold text-white">Audio Compressor</h2>
                <p className="text-xs text-zinc-400">Shrink 700–800 MB WAV/MP4/MKV files into crisp 70–120 MB AAC (.M4A)</p>
              </div>
            </div>
            <input
              ref={compInputRef}
              type="file"
              accept="video/*,audio/*,.wav,.mp3,.m4a,.mp4,.mkv,.ogg"
              className="hidden"
              onChange={(e) => {
                setCompFile(e.target.files?.[0] || null);
                setCompOut(null);
              }}
            />
            <button
              type="button"
              onClick={() => compInputRef.current?.click()}
              className="w-full p-6 rounded-xl border border-dashed border-amber-400/45 bg-amber-500/[0.06] hover:bg-amber-500/[0.12] flex flex-col items-center gap-2 cursor-pointer"
            >
              <Upload className="w-6 h-6 text-amber-300" />
              <span className="text-sm font-semibold text-white">{compFile ? compFile.name : 'Choose Audio or Video File'}</span>
              {compFile && (
                <span className="text-xs text-zinc-400 tabular-nums">{(compFile.size / (1024 * 1024)).toFixed(1)} MB</span>
              )}
            </button>
            <div className="flex items-center gap-2">
              {([128, 160, 192, 256] as const).map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setCompBitrate(br)}
                  className={`flex-1 py-2 rounded-md text-xs font-bold cursor-pointer ${
                    compBitrate === br ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {br} kbps
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!compFile || isBusy}
              onClick={() => void handleRunCompressor()}
              className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer disabled:opacity-40"
            >
              {isBusy ? `Compressing... ${progressPct}%` : 'Compress to .M4A'}
            </button>
            {compOut && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-2">
                <div className="text-xs font-semibold text-emerald-200 tabular-nums">
                  {compOut.origSizeMB} MB → {compOut.sizeMB} MB (.{compOut.ext.toUpperCase()})
                </div>
                <audio controls src={compOut.url} className="w-full h-9" />
                <a
                  href={compOut.url}
                  download={compOut.name}
                  className="block w-full text-center py-2 rounded-lg bg-emerald-500 text-black font-bold text-xs"
                >
                  Download Compressed .{compOut.ext.toUpperCase()}
                </a>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 4K-SAFE VIDEO COMPRESSOR (<1 GB, DIRECT-TO-DISK STREAMING) */
        <div className="flex-1 flex items-start justify-center p-4 sm:p-8 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-[#0e111b] border border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-600/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <Film className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Video Compressor (&lt;1 GB)</h2>
                  <p className="text-xs text-zinc-400">
                    Shrink 1–4 GB+ 4K/1080p episodes under 1 GB while locking exact native sharpness. Streams directly to disk with zero RAM spikes.
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-300 shrink-0">
                <ShieldCheck className="w-3 h-3" />
                <span>4K-Safe</span>
              </span>
            </div>

            <input
              ref={vidInputRef}
              type="file"
              accept="video/*,.mp4,.mkv,.mov,.webm,.avi,.m4v"
              className="hidden"
              onChange={(e) => void handleSelectVideoForCompression(e.target.files?.[0] || null)}
            />

            <button
              type="button"
              onClick={() => vidInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0] || null;
                void handleSelectVideoForCompression(dropped);
              }}
              disabled={vidBusy}
              className="w-full p-6 rounded-xl border border-dashed border-rose-400/45 bg-rose-500/[0.06] hover:bg-rose-500/[0.11] disabled:opacity-50 flex flex-col items-center gap-2 cursor-pointer transition-colors"
            >
              {vidInspecting ? (
                <Loader2 className="w-6 h-6 text-rose-300 animate-spin" />
              ) : (
                <Upload className="w-6 h-6 text-rose-300" />
              )}
              <span className="text-sm font-semibold text-white text-center break-all">
                {vidInspecting
                  ? 'Reading video resolution & bitrate...'
                  : vidFile
                  ? vidFile.name
                  : 'Drop or Choose Large Video File (1–4 GB+ supported)'}
              </span>
              {vidMeta && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
                  <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15 text-[11px] font-bold text-amber-300 tabular-nums">
                    {vidMeta.resolutionLabel} · {vidMeta.width}×{vidMeta.height}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15 text-[11px] font-bold text-sky-300 tabular-nums">
                    {vidMeta.origSizeMB.toFixed(1)} MB
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15 text-[11px] font-bold text-zinc-200 tabular-nums">
                    {vidMeta.currentBitrateMbps.toFixed(2)} Mbps
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15 text-[11px] font-bold text-zinc-300 tabular-nums">
                    {formatTimestamp(vidMeta.durationSec)}
                  </span>
                </div>
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Target Max Size (MB)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[950, 850, 700, 500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={vidBusy}
                      onClick={() => setVidTargetMB(preset)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer tabular-nums ${
                        vidTargetMB === preset ? 'bg-rose-600 text-white' : 'bg-white/10 text-zinc-300 hover:bg-white/15'
                      }`}
                    >
                      {preset} MB
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={80}
                  max={4096}
                  step={10}
                  disabled={vidBusy}
                  value={vidTargetMB}
                  onChange={(e) => setVidTargetMB(Math.max(80, Math.min(4096, Number(e.target.value) || 850)))}
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs font-bold text-white outline-none focus:border-rose-400 tabular-nums"
                  placeholder="Custom MB (e.g. 850)"
                />
              </div>

              <div className="space-y-3">
                <div className="space-y-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Audio Bitrate (AAC / Opus)
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[128, 160, 192, 256].map((kbps) => (
                      <button
                        key={kbps}
                        type="button"
                        disabled={vidBusy}
                        onClick={() => setVidAudioKbps(kbps)}
                        className={`py-1.5 rounded-md text-xs font-bold cursor-pointer tabular-nums ${
                          vidAudioKbps === kbps ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300 hover:bg-white/15'
                        }`}
                      >
                        {kbps}k
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white/[0.04] border border-white/10 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-white">Keep Exact Original Resolution</div>
                    <div className="text-[10.5px] text-zinc-400">Locked ON to preserve crisp 4K / 1080p edges</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={vidLockRes}
                    disabled={vidBusy}
                    onChange={(e) => setVidLockRes(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
                  />
                </label>
              </div>
            </div>

            {vidMeta && vidPlan && (
              <div className="p-4 rounded-xl bg-black/45 border border-white/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white tabular-nums">
                    {vidMeta.origSizeMB.toFixed(1)} MB ({vidMeta.width}×{vidMeta.height}) →{' '}
                    <span className="text-emerald-300">
                      ~{vidPlan.estimatedOutMB.toFixed(0)} MB ({vidPlan.outWidth}×{vidPlan.outHeight})
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[10.5px] font-bold text-emerald-200">
                    {vidPlan.sharpnessBadge} · {vidPlan.savingsPct}% smaller
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                  <span>Video: <strong className="text-zinc-200">{vidPlan.videoKbps} kbps</strong></span>
                  <span>Audio: <strong className="text-zinc-200">{vidPlan.audioKbps} kbps</strong></span>
                  <span>Container: <strong className="text-zinc-200">.{vidPlan.recommendedExtension.toUpperCase()}</strong></span>
                </div>
              </div>
            )}

            {vidError && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{vidError}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!vidFile || !vidPlan || vidBusy || vidInspecting}
                onClick={() => void handleStartVideoCompression()}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {vidBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{vidProgress ? `Compressing ${vidProgress.pct}%...` : 'Starting stream...'}</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>Compress Video (Direct to Disk)</span>
                  </>
                )}
              </button>
              {vidBusy && (
                <button
                  type="button"
                  onClick={() => vidAbortRef.current?.abort()}
                  className="px-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-xs font-bold text-white cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            {vidProgress && vidBusy && (
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.max(2, Math.min(100, vidProgress.pct))}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300 tabular-nums">
                  <span>{vidProgress.stageLabel}</span>
                  <span>
                    {vidProgress.writtenMB.toFixed(1)} MB written · ETA {formatTimestamp(Math.max(0, vidProgress.etaSec))}
                  </span>
                </div>
              </div>
            )}

            {vidResult && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-2.5">
                <div className="text-xs font-bold text-emerald-200 tabular-nums">
                  ✅ Finished! {vidMeta?.origSizeMB.toFixed(1) || '?'} MB → {vidResult.outputSizeMB.toFixed(1)} MB
                  {vidResult.savedToDisk ? ' • Saved directly to your selected folder.' : ''}
                </div>
                {vidResult.downloadUrl && (
                  <a
                    href={vidResult.downloadUrl}
                    download={vidResult.fileName}
                    className="block w-full text-center py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs"
                  >
                    Download {vidResult.fileName} ({vidResult.outputSizeMB.toFixed(1)} MB)
                  </a>
                )}
              </div>
            )}

            {vidPlan && (
              <div className="rounded-xl bg-white/[0.03] border border-white/10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowFfmpegBox((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                >
                  <span>PC Ultra-Fast 4K H.265 / HEVC Command (FFmpeg)</span>
                  <span className="text-[11px] text-amber-300">{showFfmpegBox ? 'Hide' : 'Show'}</span>
                </button>
                {showFfmpegBox && (
                  <div className="px-4 pb-3.5 space-y-2 border-t border-white/10 pt-2.5">
                    <pre className="p-2.5 rounded-lg bg-black/70 border border-white/10 text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all font-mono">
                      {vidPlan.ffmpegCommand}
                    </pre>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(vidPlan.ffmpegCommand).catch(() => {});
                        setCopiedFfmpeg(true);
                        window.setTimeout(() => setCopiedFfmpeg(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white cursor-pointer"
                    >
                      {copiedFfmpeg ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedFfmpeg ? 'Copied Command!' : 'Copy FFmpeg Command'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};

export default VoiceStudioModal;
