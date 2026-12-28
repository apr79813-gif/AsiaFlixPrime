import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Upload,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Sparkles,
  Download,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  Copy,
  Check,
  Music,
  Volume2,
  Sliders,
  Loader2,
  AlertCircle,
  Package,
  ZoomIn,
  ZoomOut,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  VoiceStudioMediaTrack,
  DubPartClip,
  MissingDialogueGap,
  OriginalSongZone,
  VoiceStudioAnalysisOptions,
  DEFAULT_VOICE_STUDIO_OPTIONS,
  SongPreserveMode,
  MonitorMode,
  ExportBitrateKbps,
  ExportFormat,
  decodeMediaToAudioBuffer,
  applyGentleDeClipper,
  autoAlignDubClipsToOriginal,
  buildStitchedDubAnalysisMono,
  detectMissingDialogues,
  detectOriginalSongZones,
  buildLiveMixBuffer,
  renderMasterEpisodeCompressed,
  compressAnyAudioFileToM4a,
  estimateCompressedSizeMB,
  formatTimestamp,
  parseTimestampToSeconds,
} from '../services/voiceStudioEngine';

interface VoiceStudioModalProps {
  onClose?: () => void;
}

type StudioMode = 'editor' | 'compressor';
type InspectorTab = 'missing' | 'songs' | 'settings';

const BITRATE_OPTIONS: Array<{ kbps: ExportBitrateKbps; label: string }> = [
  { kbps: 128, label: 'Recommended' },
  { kbps: 160, label: 'High Quality' },
  { kbps: 192, label: 'Studio HQ' },
  { kbps: 256, label: 'Ultra HQ' },
];

const VoiceStudioModal: React.FC<VoiceStudioModalProps> = ({ onClose }) => {
  const [studioMode, setStudioMode] = useState<StudioMode>('editor');

  // Editor state
  const [originalTrack, setOriginalTrack] = useState<VoiceStudioMediaTrack | null>(null);
  const [dubClips, setDubClips] = useState<DubPartClip[]>([]);
  const [missingGaps, setMissingGaps] = useState<MissingDialogueGap[]>([]);
  const [songZones, setSongZones] = useState<OriginalSongZone[]>([]);
  const [options, setOptions] = useState<VoiceStudioAnalysisOptions>(DEFAULT_VOICE_STUDIO_OPTIONS);
  const [introCutInput, setIntroCutInput] = useState('');

  // Track controls (Mixer)
  const [origMuted, setOrigMuted] = useState(false);
  const [origSolo, setOrigSolo] = useState(false);
  const [origVol, setOrigVol] = useState(1.0);
  const [dubMuted, setDubMuted] = useState(false);
  const [dubSolo, setDubSolo] = useState(false);
  const [dubVol, setDubVol] = useState(1.0);

  // Timeline & Transport
  const [zoom, setZoom] = useState<1 | 2 | 4 | 8>(1);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [monitorMode, setMonitorMode] = useState<MonitorMode>('master');
  const [peakMeterPct, setPeakMeterPct] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('missing');
  const [copiedTs, setCopiedTs] = useState(false);

  // Manual clip start draft map so typing MM:SS feels effortless
  const [clipStartDrafts, setClipStartDrafts] = useState<Record<string, string>>({});

  // Manual Song Range
  const [manualSongStart, setManualSongStart] = useState('00:00');
  const [manualSongEnd, setManualSongEnd] = useState('01:30');
  const [manualSongLabel, setManualSongLabel] = useState('');
  const [manualSongMode, setManualSongMode] = useState<SongPreserveMode>('pure_original');

  // Export state
  const [exportBitrate, setExportBitrate] = useState<ExportBitrateKbps>(160);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('m4a');
  const [masterOut, setMasterOut] = useState<{
    url: string;
    filename: string;
    durationSec: number;
    sizeMB: number;
    usedFallback: boolean;
  } | null>(null);

  // Standalone Compressor state
  const [compFile, setCompFile] = useState<File | null>(null);
  const [compBitrate, setCompBitrate] = useState<ExportBitrateKbps>(160);
  const [compOut, setCompOut] = useState<{
    url: string;
    filename: string;
    origSizeMB: number;
    sizeMB: number;
    durationSec: number;
    usedFallback: boolean;
  } | null>(null);

  // Busy / Progress / Status
  const [isBusy, setIsBusy] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Refs
  const origInputRef = useRef<HTMLInputElement | null>(null);
  const dubInputRef = useRef<HTMLInputElement | null>(null);
  const compInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playStartWallRef = useRef(0);
  const playStartTimelineRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const masterOutUrlRef = useRef<string | null>(null);
  const compOutUrlRef = useRef<string | null>(null);

  // Pointer drag state for direct clip dragging on timeline
  const dragRef = useRef<{
    clipId: string;
    startClientX: number;
    origStartSec: number;
    maxStartSec: number;
    plotWidthPx: number;
    timelineDur: number;
  } | null>(null);

  const totalDur = useMemo(() => {
    if (originalTrack) return Math.max(1, originalTrack.durationSec);
    const maxClip = dubClips.reduce(
      (m, c) => Math.max(m, c.alignedStartSec + (c.trimEndSec - c.trimStartSec)),
      0
    );
    return Math.max(60, maxClip);
  }, [originalTrack, dubClips]);

  const effectiveOrigGain = useMemo(() => {
    if (dubSolo && !origSolo) return 0;
    return origMuted ? 0 : origVol;
  }, [origMuted, origSolo, dubSolo, origVol]);

  const effectiveDubGain = useMemo(() => {
    if (origSolo && !dubSolo) return 0;
    return dubMuted ? 0 : dubVol;
  }, [dubMuted, dubSolo, origSolo, dubVol]);

  const estimatedMB = useMemo(
    () => estimateCompressedSizeMB(originalTrack?.durationSec || 0, exportBitrate),
    [originalTrack?.durationSec, exportBitrate]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Sync draft timestamps when clips change
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const c of dubClips) next[c.id] = formatTimestamp(c.alignedStartSec, false);
    setClipStartDrafts(next);
  }, [dubClips]);

  const stopTransport = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      sourceRef.current?.stop();
    } catch {}
    sourceRef.current = null;
    setIsPlaying(false);
    setPeakMeterPct(0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      try {
        sourceRef.current?.stop();
      } catch {}
      sourceRef.current = null;
      if (masterOutUrlRef.current) {
        URL.revokeObjectURL(masterOutUrlRef.current);
        masterOutUrlRef.current = null;
      }
      if (compOutUrlRef.current) {
        URL.revokeObjectURL(compOutUrlRef.current);
        compOutUrlRef.current = null;
      }
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, []);

  const startPlaybackFrom = useCallback(
    async (
      startSec: number,
      durSec = 90,
      overrideMonitor?: MonitorMode
    ) => {
      if (!originalTrack) return;
      stopTransport();
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') await ctx.resume();

        const mode = overrideMonitor ?? monitorMode;
        const safeStart = Math.max(0, Math.min(originalTrack.durationSec - 0.2, startSec));
        const buf = buildLiveMixBuffer(
          ctx,
          originalTrack,
          dubClips,
          missingGaps,
          songZones,
          safeStart,
          durSec,
          mode,
          options,
          effectiveOrigGain,
          effectiveDubGain
        );

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyserRef.current = analyser;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(analyser);
        analyser.connect(ctx.destination);

        playStartWallRef.current = ctx.currentTime;
        playStartTimelineRef.current = safeStart;
        src.onended = () => {
          if (sourceRef.current === src) {
            setIsPlaying(false);
            setPeakMeterPct(0);
            if (rafRef.current) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
          }
        };
        sourceRef.current = src;
        src.start();
        setPlayheadSec(safeStart);
        setIsPlaying(true);

        const timeData = new Uint8Array(analyser.fftSize);
        const tick = () => {
          if (!sourceRef.current || !audioCtxRef.current) return;
          const elapsed = audioCtxRef.current.currentTime - playStartWallRef.current;
          setPlayheadSec(Math.min(originalTrack.durationSec, playStartTimelineRef.current + elapsed));
          if (analyserRef.current) {
            analyserRef.current.getByteTimeDomainData(timeData);
            let peak = 0;
            for (let i = 0; i < timeData.length; i++) {
              const v = Math.abs((timeData[i] - 128) / 128);
              if (v > peak) peak = v;
            }
            setPeakMeterPct(Math.min(100, Math.round(peak * 115)));
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Playback failed.');
        stopTransport();
      }
    },
    [originalTrack, dubClips, missingGaps, songZones, monitorMode, options, effectiveOrigGain, effectiveDubGain, stopTransport]
  );

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopTransport();
    } else {
      void startPlaybackFrom(playheadSec, 90);
    }
  };

  // Upload Original
  const handleUploadOriginal = async (file?: File) => {
    if (!file) return;
    stopTransport();
    setErrorMsg(null);
    setIsBusy(true);
    setProgressStage(`Decoding original: ${file.name}`);
    setProgressPct(10);
    try {
      const dec = await decodeMediaToAudioBuffer(file, (st, pct) => {
        setProgressStage(st);
        setProgressPct(pct);
      });
      setOriginalTrack({
        id: `orig-${Date.now()}`,
        name: file.name,
        durationSec: dec.durationSec,
        sampleRate: dec.sampleRate,
        channels: dec.channels,
        buffer: dec.buffer,
        analysisMono: dec.analysisMono,
        analysisRate: dec.analysisRate,
        peaks: dec.peaks,
      });
      setMissingGaps([]);
      setSongZones([]);
      if (masterOutUrlRef.current) {
        URL.revokeObjectURL(masterOutUrlRef.current);
        masterOutUrlRef.current = null;
      }
      setMasterOut(null);
      setPlayheadSec(0);
      showToast(`Original Episode loaded (${formatTimestamp(dec.durationSec, false)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not decode original episode.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  // Upload Dub Part Clips
  const handleAddDubClips = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    stopTransport();
    setErrorMsg(null);
    setIsBusy(true);
    const added: DubPartClip[] = [];
    const baseOrder = dubClips.length;
    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const dec = await decodeMediaToAudioBuffer(file, (st, pct) => {
          setProgressStage(`[${i + 1}/${fileList.length}] ${st}`);
          setProgressPct(pct);
        });
        const prevEnd = [...dubClips, ...added].reduce(
          (m, c) => Math.max(m, c.alignedStartSec + (c.trimEndSec - c.trimStartSec)),
          0
        );
        added.push({
          id: `dub-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          name: file.name,
          order: baseOrder + i,
          durationSec: dec.durationSec,
          sampleRate: dec.sampleRate,
          channels: dec.channels,
          buffer: dec.buffer,
          analysisMono: dec.analysisMono,
          analysisRate: dec.analysisRate,
          peaks: dec.peaks,
          alignedStartSec: Number(Math.min(Math.max(0, (originalTrack?.durationSec ?? 7200) - dec.durationSec), prevEnd).toFixed(2)),
          offsetMs: 0,
          trimStartSec: 0,
          trimEndSec: Number(dec.durationSec.toFixed(2)),
          matchConfidence: 0,
          manualLocked: false,
        });
      }
      setDubClips((prev) => [...prev, ...added]);
      showToast(`Added ${added.length} part clip${added.length > 1 ? 's' : ''}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not decode fan-dub clip.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  // Auto-Sync & Scan
  const handleAutoSyncAndScan = async () => {
    if (!originalTrack) {
      setErrorMsg('Upload the Full Original Episode first.');
      return;
    }
    if (dubClips.length === 0) {
      setErrorMsg('Add at least 1 Fan-Dubbed Part Clip first.');
      return;
    }
    stopTransport();
    setErrorMsg(null);
    setIsBusy(true);

    try {
      const parsedIntro = introCutInput.trim() ? parseTimestampToSeconds(introCutInput) : null;
      const aligned = await autoAlignDubClipsToOriginal(
        originalTrack.analysisMono,
        originalTrack.analysisRate,
        dubClips,
        parsedIntro,
        (st, pct) => {
          setProgressStage(st);
          setProgressPct(Math.round(pct * 0.45));
        }
      );

      // Optional gentle peak de-clipper (OFF by default — protects clean Fan-Dub!)
      const processed: DubPartClip[] = [];
      for (let i = 0; i < aligned.length; i++) {
        const clip = aligned[i];
        if (options.enableCrackleRepair) {
          setProgressStage(`Gentle de-clipper on Part ${i + 1}/${aligned.length}...`);
          const chs: Float32Array[] = [];
          let totalClips = 0;
          for (let c = 0; c < Math.min(2, clip.channels); c++) {
            const res = await applyGentleDeClipper(clip.buffer.getChannelData(c), clip.sampleRate);
            chs.push(res.cleaned);
            totalClips += res.clipCount;
          }
          processed.push({ ...clip, repairedChannels: chs, clipCount: totalClips });
        } else {
          processed.push({ ...clip, repairedChannels: null, clipCount: 0 });
        }
      }
      setDubClips(processed);

      // Surgical Missing Dialogue Scan
      setProgressStage('Scanning true dead-silence missing dialogues...');
      setProgressPct(65);
      const stitched = buildStitchedDubAnalysisMono(
        originalTrack.analysisMono.length,
        originalTrack.analysisRate,
        processed,
        options.crossfadeMs
      );
      const gaps = await detectMissingDialogues(
        originalTrack.analysisMono,
        stitched,
        originalTrack.analysisRate,
        {
          silenceFloorDb: options.silenceFloorDb,
          offsetToleranceMs: options.offsetToleranceMs,
          minGapSec: options.minGapSec,
          alignedClips: processed,
        }
      );
      setMissingGaps(gaps);

      // Strict >= 18s Original Song Detection (UNCHECKED by default!)
      setProgressStage('Checking for sustained >= 18s OST / Song zones...');
      setProgressPct(88);
      const songs = await detectOriginalSongZones(originalTrack.analysisMono, originalTrack.analysisRate, {
        defaultSongMode: options.defaultSongMode,
        minSongSec: options.minSongSec,
      });
      setSongZones((prev) => {
        const manual = prev.filter((z) => z.isManual);
        return [...manual, ...songs].sort((a, b) => a.startSec - b.startSec);
      });

      const seqCount = processed.filter((c) => c.isSequentialFallback).length;
      showToast(
        `Synced ${processed.length} clips${seqCount > 0 ? ` (${seqCount} sequential)` : ''} • ${gaps.length} true silent gap(s) • ${songs.length} OST review zone(s)`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto-sync failed.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  // Manual clip start update
  const applyManualClipStart = (clipId: string, sec: number) => {
    setDubClips((prev) => {
      const target = prev.find((c) => c.id === clipId);
      if (!target) return prev;
      const clipDur = Math.max(0.1, (target.trimEndSec || target.durationSec) - (target.trimStartSec || 0));
      const maxStart = Math.max(0, totalDur - clipDur);
      const safe = Math.max(0, Math.min(maxStart, Number(sec.toFixed(2))));
      return prev.map((c) =>
        c.id === clipId
          ? {
              ...c,
              alignedStartSec: safe,
              manualLocked: true,
              isSequentialFallback: false,
              syncLabel: `Manual @ ${formatTimestamp(safe, false)}`,
            }
          : c
      );
    });
  };

  const nudgeClip = (clipId: string, delta: number) => {
    const target = dubClips.find((c) => c.id === clipId);
    if (!target) return;
    applyManualClipStart(clipId, target.alignedStartSec + delta);
  };

  const reorderClip = (idx: number, dir: -1 | 1) => {
    setDubClips((prev) => {
      const next = [...prev];
      const t = idx + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[idx], next[t]] = [next[t], next[idx]];
      return next.map((c, i) => ({ ...c, order: i }));
    });
  };

  // Export Master (.M4A AAC or optional .WAV)
  const handleExportMaster = async () => {
    if (!originalTrack) {
      setErrorMsg('Upload the Full Original Episode first.');
      return;
    }
    if (dubClips.length === 0) {
      setErrorMsg('Add at least 1 Fan-Dubbed Part Clip first.');
      return;
    }
    stopTransport();
    setErrorMsg(null);
    setIsBusy(true);
    setProgressStage(`Preparing ${exportFormat.toUpperCase()} export...`);
    setProgressPct(2);
    try {
      const res = await renderMasterEpisodeCompressed(
        originalTrack,
        dubClips,
        missingGaps,
        songZones,
        options,
        {
          bitrateKbps: exportBitrate,
          format: exportFormat,
          origGain: effectiveOrigGain || 1.0,
          dubGain: effectiveDubGain || 1.0,
        },
        (st, pct) => {
          setProgressStage(st);
          setProgressPct(pct);
        }
      );
      if (masterOutUrlRef.current && masterOutUrlRef.current !== res.url) {
        URL.revokeObjectURL(masterOutUrlRef.current);
      }
      masterOutUrlRef.current = res.url;
      const base = originalTrack.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const filename = `${base}_VOICE_STUDIO_MASTER.${res.ext}`;
      setMasterOut({
        url: res.url,
        filename,
        durationSec: res.durationSec,
        sizeMB: res.sizeMB,
        usedFallback: res.usedFallback,
      });
      showToast(`Exported ${filename} (${res.sizeMB} MB)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Master export failed.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  // Standalone Audio Compressor
  const handleRunCompressor = async () => {
    if (!compFile) return;
    setErrorMsg(null);
    setIsBusy(true);
    setProgressStage(`Starting compression for ${compFile.name}...`);
    setProgressPct(4);
    try {
      const res = await compressAnyAudioFileToM4a(compFile, compBitrate, (st, pct) => {
        setProgressStage(st);
        setProgressPct(pct);
      });
      if (compOutUrlRef.current && compOutUrlRef.current !== res.url) {
        URL.revokeObjectURL(compOutUrlRef.current);
      }
      compOutUrlRef.current = res.url;
      const base = compFile.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const filename = `${base}_${compBitrate}kbps.${res.ext}`;
      setCompOut({
        url: res.url,
        filename,
        origSizeMB: res.origSizeMB,
        sizeMB: res.sizeMB,
        durationSec: res.durationSec,
        usedFallback: res.usedFallback,
      });
      showToast(`Compressed ${res.origSizeMB} MB → ${res.sizeMB} MB!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  // Compute Original Patch Regions (Intro + Missing Dialogues + Outro) for Track 3
  const originalPatchBlocks = useMemo(() => {
    const blocks: Array<{ start: number; end: number; label: string }> = [];
    const sorted = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    if (originalTrack && sorted.length > 0 && sorted[0].alignedStartSec >= 1.0) {
      blocks.push({ start: 0, end: sorted[0].alignedStartSec, label: 'Intro' });
    }
    if (options.autoFillMissing) {
      for (const g of missingGaps) {
        if (g.enabled) blocks.push({ start: g.startSec, end: g.endSec, label: 'Missing' });
      }
    }
    if (originalTrack && sorted.length > 0) {
      const last = sorted[sorted.length - 1];
      const lastEnd = last.alignedStartSec + ((last.trimEndSec || last.durationSec) - (last.trimStartSec || 0));
      if (originalTrack.durationSec - lastEnd >= 1.0) {
        blocks.push({ start: lastEnd, end: originalTrack.durationSec, label: 'Outro' });
      }
    }
    return blocks;
  }, [originalTrack, dubClips, missingGaps, options.autoFillMissing]);

  // Draw Zoomable Multi-Track DAW Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || studioMode !== 'editor') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseW = scrollWrapRef.current?.clientWidth || 760;
    const width = Math.max(baseW, baseW * zoom);
    const height = 224;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#08090f';
    ctx.fillRect(0, 0, width, height);

    const toX = (sec: number) => (Math.max(0, Math.min(totalDur, sec)) / totalDur) * width;

    // Time Ruler (0..24px)
    ctx.fillStyle = '#11131d';
    ctx.fillRect(0, 0, width, 24);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.lineTo(width, 24);
    ctx.stroke();

    const majorTicks = Math.max(8, 8 * zoom);
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
    for (let i = 0; i <= majorTicks; i++) {
      const t = (totalDur * i) / majorTicks;
      const x = toX(t);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x, height);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(formatTimestamp(t, false), i === majorTicks ? Math.max(0, x - 44) : x + 4, 15);
    }

    // Track 1: Original Episode (y: 28..96)
    const t1Y = 28, t1H = 66;
    ctx.fillStyle = 'rgba(6,182,212,0.07)';
    ctx.fillRect(0, t1Y, width, t1H);
    if (originalTrack) {
      const peaks = originalTrack.peaks;
      const mid = t1Y + t1H / 2;
      ctx.fillStyle = origMuted || (dubSolo && !origSolo) ? 'rgba(34,211,238,0.22)' : '#22d3ee';
      const stepW = Math.max(1, width / peaks.length);
      for (let i = 0; i < peaks.length; i++) {
        const amp = Math.max(1.2, peaks[i] * (t1H * 0.43));
        ctx.fillRect((i / peaks.length) * width, mid - amp, stepW, amp * 2);
      }
    }

    // Track 2: Fan-Dub Clips (y: 100..168) — Draggable!
    const t2Y = 100, t2H = 68;
    ctx.fillStyle = 'rgba(255,30,86,0.05)';
    ctx.fillRect(0, t2Y, width, t2H);
    const sorted = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    sorted.forEach((clip, idx) => {
      const dur = Math.max(0.2, (clip.trimEndSec || clip.durationSec) - (clip.trimStartSec || 0));
      const x0 = toX(clip.alignedStartSec);
      const cw = Math.max(14, toX(clip.alignedStartSec + dur) - x0);
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(244,63,94,0.22)' : 'rgba(236,72,153,0.22)';
      ctx.fillRect(x0, t2Y + 2, cw, t2H - 4);
      ctx.strokeStyle = clip.isSequentialFallback ? '#fbbf24' : '#fb7185';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, t2Y + 2, cw, t2H - 4);

      const mid = t2Y + t2H / 2 + 4;
      ctx.fillStyle = dubMuted || (origSolo && !dubSolo) ? 'rgba(251,113,133,0.25)' : '#fb7185';
      const bars = Math.max(10, Math.floor(cw / 2));
      for (let i = 0; i < bars; i++) {
        const u = i / bars;
        const pIdx = Math.min(clip.peaks.length - 1, Math.floor(u * clip.peaks.length));
        const amp = Math.max(1.2, clip.peaks[pIdx] * (t2H * 0.32));
        ctx.fillRect(x0 + u * cw, mid - amp, 1.3, amp * 2);
      }

      if (cw > 44) {
        ctx.fillStyle = '#fff';
        ctx.font = '800 9.5px system-ui, sans-serif';
        ctx.fillText(`Part ${idx + 1} · ${formatTimestamp(clip.alignedStartSec, false)}`, x0 + 6, t2Y + 14);
      }
    });

    // Checked Songs Overlay (Purple thin bar across Track 1 & 2)
    if (options.keepOriginalSongs) {
      for (const z of songZones) {
        if (!z.enabled) continue;
        const zx = toX(z.startSec);
        const zw = Math.max(4, toX(z.endSec) - zx);
        ctx.fillStyle = 'rgba(168,85,247,0.28)';
        ctx.fillRect(zx, t1Y, zw, t2Y + t2H - t1Y);
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(zx, t1Y, zw, 3);
      }
    }

    // Track 3: Added Original Patches (y: 174..218)
    const t3Y = 174, t3H = 44;
    ctx.fillStyle = 'rgba(245,158,11,0.06)';
    ctx.fillRect(0, t3Y, width, t3H);
    for (const blk of originalPatchBlocks) {
      const bx = toX(blk.start);
      const bw = Math.max(4, toX(blk.end) - bx);
      ctx.fillStyle = 'rgba(245,158,11,0.45)';
      ctx.fillRect(bx, t3Y + 4, bw, t3H - 8);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, t3Y + 4, bw, t3H - 8);
      if (bw > 34) {
        ctx.fillStyle = '#fef3c7';
        ctx.font = '800 9px system-ui, sans-serif';
        ctx.fillText(blk.label, bx + 4, t3Y + 25);
      }
    }

    // Red Vertical Playhead
    const px = toX(playheadSec);
    ctx.strokeStyle = '#ff1e56';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.stroke();
    ctx.fillStyle = '#ff1e56';
    ctx.beginPath();
    ctx.moveTo(px - 6, 0);
    ctx.lineTo(px + 6, 0);
    ctx.lineTo(px, 10);
    ctx.closePath();
    ctx.fill();
  }, [studioMode, originalTrack, dubClips, missingGaps, songZones, originalPatchBlocks, zoom, playheadSec, totalDur, origMuted, origSolo, dubMuted, dubSolo, options.keepOriginalSongs]);

  // Direct Canvas Pointer Down (drag clip OR scrub playhead)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const clickedSec = Math.max(0, Math.min(totalDur, (x / Math.max(1, rect.width)) * totalDur));

    // Track 2 hit test (y: 100..168) -> Drag clip!
    if (y >= 100 && y <= 168 && dubClips.length > 0) {
      const hit = dubClips.find((c) => {
        const dur = Math.max(0.2, (c.trimEndSec || c.durationSec) - (c.trimStartSec || 0));
        return clickedSec >= c.alignedStartSec && clickedSec <= c.alignedStartSec + dur;
      });
      if (hit) {
        const dur = Math.max(0.2, (hit.trimEndSec || hit.durationSec) - (hit.trimStartSec || 0));
        dragRef.current = {
          clipId: hit.id,
          startClientX: e.clientX,
          origStartSec: hit.alignedStartSec,
          maxStartSec: Math.max(0, totalDur - dur),
          plotWidthPx: rect.width,
          timelineDur: totalDur,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Otherwise scrub playhead
    setPlayheadSec(clickedSec);
    if (isPlaying && originalTrack) {
      void startPlaybackFrom(clickedSec, 90);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const deltaPx = e.clientX - drag.startClientX;
    const deltaSec = (deltaPx / Math.max(1, drag.plotWidthPx)) * drag.timelineDur;
    const nextStart = Math.max(0, Math.min(drag.maxStartSec, Number((drag.origStartSec + deltaSec).toFixed(2))));
    setDubClips((prev) =>
      prev.map((c) =>
        c.id === drag.clipId
          ? { ...c, alignedStartSec: nextStart, manualLocked: true, isSequentialFallback: false, syncLabel: `Dragged @ ${formatTimestamp(nextStart, false)}` }
          : c
      )
    );
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      try {
        canvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {}
      dragRef.current = null;
    }
  };

  const handleAddManualSong = () => {
    const s = parseTimestampToSeconds(manualSongStart);
    const e = parseTimestampToSeconds(manualSongEnd);
    if (s === null || e === null || e <= s) {
      setErrorMsg('Enter valid MM:SS start and end times.');
      return;
    }
    const clampedEnd = Math.min(originalTrack?.durationSec ?? e, e);
    setSongZones((prev) =>
      [
        ...prev,
        {
          id: `song-man-${Date.now()}`,
          startSec: Number(s.toFixed(2)),
          endSec: Number(clampedEnd.toFixed(2)),
          durationSec: Number((clampedEnd - s).toFixed(2)),
          label: manualSongLabel.trim() || `Custom Song (${formatTimestamp(s, false)}–${formatTimestamp(clampedEnd, false)})`,
          mode: manualSongMode,
          enabled: true,
          isManual: true,
          confidence: 1,
        },
      ].sort((a, b) => a.startSec - b.startSec)
    );
    setManualSongLabel('');
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTransport();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopTransport]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 w-screen h-[100dvh] z-[100050] bg-[#090a10] text-white flex flex-col overflow-hidden">
      {/* 1. TOP STUDIO TOOLBAR */}
      <header className="shrink-0 h-14 px-3 sm:px-5 bg-[#0e1019] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-xs font-black shrink-0 shadow-[0_0_16px_rgba(255,30,86,0.45)]">
            <span>🎙️ Voice Studio</span>
            <span className="px-1 py-0.2 rounded bg-black/30 text-[9px] uppercase">PRO</span>
          </div>

          <nav className="flex items-center gap-1 bg-black/45 border border-white/10 rounded-lg p-0.5 text-[11px] font-black overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setStudioMode('editor')}
              className={`px-2.5 py-1 rounded-md whitespace-nowrap cursor-pointer transition-all ${
                studioMode === 'editor' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              🎚️ Episode Dub Editor
            </button>
            <button
              type="button"
              onClick={() => {
                stopTransport();
                setStudioMode('compressor');
              }}
              className={`px-2.5 py-1 rounded-md whitespace-nowrap cursor-pointer transition-all ${
                studioMode === 'compressor' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              📦 Audio Compressor
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {studioMode === 'editor' && (
            <button
              type="button"
              disabled={isBusy || !originalTrack || dubClips.length === 0}
              onClick={() => void handleExportMaster()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff1e56] to-amber-500 hover:brightness-110 text-white text-xs font-black cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Master (.{exportFormat.toUpperCase()})</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopTransport();
                onClose();
              }}
              className="p-2 rounded-lg bg-white/10 hover:bg-[#e50914] text-white cursor-pointer transition-colors"
              aria-label="Close Voice Studio"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Progress / Toast / Error Ribbon */}
      {(isBusy || errorMsg || toastMsg) && (
        <div className="shrink-0 px-3 sm:px-5 py-1.5 bg-[#121420] border-b border-white/10 space-y-1">
          {errorMsg && (
            <div className="flex items-center gap-2 text-[11px] font-bold text-red-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1">{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>
          )}
          {toastMsg && !errorMsg && (
            <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{toastMsg}</span>
            </div>
          )}
          {isBusy && (
            <div className="flex items-center gap-3">
              <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
              <span className="text-[11px] font-bold text-cyan-200 truncate">{progressStage}</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden max-w-xs">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-[#ff1e56] to-amber-400 transition-all duration-150"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
              <span className="text-[11px] font-black tabular-nums">{progressPct}%</span>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          MODE 1: FULL-SCREEN PRO EPISODE DUB EDITOR
         ==================================================================== */}
      {studioMode === 'editor' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
          {/* 2. COMPACT MEDIA IMPORT + INTRO CUT CONTROL BAR */}
          <div className="shrink-0 p-3 bg-[#0c0e16] border-b border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            {/* Left: Original Episode */}
            <div className="lg:col-span-3 space-y-1.5">
              <input
                ref={origInputRef}
                type="file"
                accept="video/*,audio/*,.mkv,.mp4,.mp3,.wav,.m4a,.aac,.ogg"
                className="hidden"
                onChange={(e) => {
                  void handleUploadOriginal(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => origInputRef.current?.click()}
                className="w-full p-2.5 rounded-xl bg-cyan-500/[0.08] hover:bg-cyan-500/[0.14] border border-dashed border-cyan-400/45 text-left flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4 text-cyan-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-cyan-200 truncate">
                    {originalTrack ? originalTrack.name : '1. Upload Original Episode'}
                  </p>
                  <p className="text-[10px] text-zinc-400 tabular-nums">
                    {originalTrack
                      ? `${formatTimestamp(originalTrack.durationSec, false)} · ${(originalTrack.sampleRate / 1000).toFixed(1)} kHz`
                      : 'MP4, MKV, MP3, WAV, M4A'}
                  </p>
                </div>
              </button>

              {/* Intro Cut + Auto-Sync */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={introCutInput}
                  onChange={(e) => setIntroCutInput(e.target.value)}
                  placeholder="Intro Cut (MM:SS)"
                  className="w-28 px-2 py-1.5 rounded-lg bg-black/60 border border-white/15 text-[11px] font-bold text-white tabular-nums outline-none focus:border-cyan-400"
                  title="Optional: type e.g. 01:30 if you trimmed the opening intro before dubbing"
                />
                <button
                  type="button"
                  disabled={isBusy || !originalTrack || dubClips.length === 0}
                  onClick={() => void handleAutoSyncAndScan()}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff1e56] to-amber-500 hover:brightness-110 text-white text-[11px] font-black cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  ⚡ Auto-Sync &amp; Scan
                </button>
              </div>
            </div>

            {/* Right: Multi-Part Fan-Dub Clips */}
            <div className="lg:col-span-9 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-rose-300">
                  2. Fan-Dubbed Part Clips ({dubClips.length}) — Drag on timeline OR edit Start (MM:SS)
                </span>
                <input
                  ref={dubInputRef}
                  type="file"
                  multiple
                  accept="video/*,audio/*,.mkv,.mp4,.mp3,.wav,.m4a,.aac,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    void handleAddDubClips(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => dubInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#ff1e56] hover:bg-[#e50914] text-white text-[10.5px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Part Clip</span>
                </button>
              </div>

              {dubClips.length === 0 ? (
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-dashed border-rose-400/30 text-[11px] text-zinc-400 text-center">
                  Drop Part 1 (30m), Part 2 (30m), Part 3 (7m)... — Math-locked sync never overflows the episode.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                  {dubClips.map((c, idx) => (
                    <div
                      key={c.id}
                      className={`px-2 py-1.5 rounded-lg bg-black/50 border flex items-center gap-1.5 text-[10.5px] ${
                        c.isSequentialFallback ? 'border-amber-400/50' : 'border-rose-400/35'
                      }`}
                    >
                      <span className="font-black text-rose-300 shrink-0">P{idx + 1}</span>
                      <span className="truncate max-w-[100px] text-zinc-200 font-semibold" title={c.name}>
                        {c.name}
                      </span>
                      <input
                        type="text"
                        value={clipStartDrafts[c.id] ?? formatTimestamp(c.alignedStartSec, false)}
                        onChange={(e) => setClipStartDrafts((m) => ({ ...m, [c.id]: e.target.value }))}
                        onBlur={() => {
                          const p = parseTimestampToSeconds(clipStartDrafts[c.id] || '');
                          if (p !== null) applyManualClipStart(c.id, p);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const p = parseTimestampToSeconds(clipStartDrafts[c.id] || '');
                            if (p !== null) applyManualClipStart(c.id, p);
                          }
                        }}
                        className="w-14 px-1 py-0.5 rounded bg-white/10 border border-white/15 text-center font-mono text-[10px] text-emerald-300 outline-none"
                        title="Exact Start Timestamp (MM:SS)"
                      />
                      <div className="flex items-center gap-0.5">
                        {[-1, -0.1, 0.1, 1].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => nudgeClip(c.id, d)}
                            className="px-1 py-0.5 rounded bg-white/[0.08] hover:bg-white/20 text-[9px] font-bold cursor-pointer"
                          >
                            {d > 0 ? `+${d}` : d}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDubClips((prev) =>
                            prev.map((x) => (x.id === c.id ? { ...x, manualLocked: !x.manualLocked } : x))
                          )
                        }
                        className="p-0.5 text-zinc-400 hover:text-amber-300 cursor-pointer"
                        title={c.manualLocked ? 'Locked' : 'Unlocked'}
                      >
                        {c.manualLocked ? <Lock className="w-3 h-3 text-amber-300" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button type="button" onClick={() => reorderClip(idx, -1)} disabled={idx === 0} className="p-0.5 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer">
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => reorderClip(idx, 1)} disabled={idx === dubClips.length - 1} className="p-0.5 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer">
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => setDubClips((prev) => prev.filter((x) => x.id !== c.id))} className="p-0.5 text-red-400 hover:text-red-300 cursor-pointer">
                        <Trash2 className="w-3 h-3" />
                      </button>
                      {c.isSequentialFallback && (
                        <span className="text-[9px] font-bold text-amber-300 whitespace-nowrap" title={c.syncLabel}>
                          Seq
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. REAL DAW MULTI-TRACK TIMELINE */}
          <div className="shrink-0 bg-[#08090f] border-b border-white/10">
            <div className="flex items-stretch">
              {/* Fixed Left Track Headers */}
              <div className="w-32 sm:w-44 shrink-0 bg-[#0d0f18] border-r border-white/10 flex flex-col">
                {/* Zoom controls in ruler corner */}
                <div className="h-[24px] px-2 flex items-center justify-between border-b border-white/10 bg-[#11131d]">
                  <span className="text-[9px] font-black uppercase text-zinc-400">Zoom</span>
                  <div className="flex items-center gap-0.5">
                    {([1, 2, 4, 8] as const).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setZoom(z)}
                        className={`px-1 rounded text-[9px] font-black cursor-pointer ${
                          zoom === z ? 'bg-[#e50914] text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {z}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Track 1 Header */}
                <div className="h-[68px] px-2 py-1.5 border-b border-white/10 flex flex-col justify-between bg-cyan-500/[0.04]">
                  <span className="text-[10px] font-black text-cyan-300 truncate">T1 · Original</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setOrigSolo((v) => !v)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${origSolo ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300'}`}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrigMuted((v) => !v)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${origMuted ? 'bg-red-500 text-white' : 'bg-white/10 text-zinc-300'}`}
                    >
                      M
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1.4}
                      step={0.05}
                      value={origVol}
                      onChange={(e) => setOrigVol(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                {/* Track 2 Header */}
                <div className="h-[72px] px-2 py-1.5 border-b border-white/10 flex flex-col justify-between bg-rose-500/[0.04]">
                  <span className="text-[10px] font-black text-rose-300 truncate">T2 · Fan-Dub Clips</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDubSolo((v) => !v)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${dubSolo ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-300'}`}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => setDubMuted((v) => !v)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer ${dubMuted ? 'bg-red-500 text-white' : 'bg-white/10 text-zinc-300'}`}
                    >
                      M
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1.4}
                      step={0.05}
                      value={dubVol}
                      onChange={(e) => setDubVol(Number(e.target.value))}
                      className="w-full accent-rose-400"
                    />
                  </div>
                </div>

                {/* Track 3 Header */}
                <div className="h-[52px] px-2 py-1.5 flex flex-col justify-center bg-amber-500/[0.04]">
                  <span className="text-[10px] font-black text-amber-300 truncate">T3 · Added Patches</span>
                  <span className="text-[9px] text-zinc-400">{originalPatchBlocks.length} region(s)</span>
                </div>
              </div>

              {/* Scrollable Interactive Canvas */}
              <div ref={scrollWrapRef} className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  className="block cursor-crosshair select-none touch-none"
                  title="Click ruler to scrub playhead • Drag Part blocks directly to align"
                />
              </div>
            </div>

            {/* 4. REAL PRO TRANSPORT BAR */}
            <div className="px-3 sm:px-4 py-2 bg-[#0d0f18] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const t = Math.max(0, playheadSec - 5);
                    setPlayheadSec(t);
                    if (isPlaying) void startPlaybackFrom(t);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  title="-5s"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!originalTrack}
                  onClick={handleTogglePlay}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#ff1e56] to-[#e50914] hover:brightness-110 text-white text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = Math.min(totalDur, playheadSec + 5);
                    setPlayheadSec(t);
                    if (isPlaying) void startPlaybackFrom(t);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  title="+5s"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={stopTransport}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  title="Stop"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>

                <span className="ml-2 px-2.5 py-1 rounded bg-black/70 border border-white/15 font-mono text-[11px] font-black text-emerald-300 tabular-nums">
                  {formatTimestamp(playheadSec)} / {formatTimestamp(totalDur)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Monitor A/B Switch */}
                <div className="inline-flex rounded-lg bg-black/60 border border-white/10 p-0.5 text-[10px] font-black">
                  {([
                    { id: 'master', label: 'Master Mix' },
                    { id: 'original', label: 'Original Only' },
                    { id: 'raw_dub', label: 'Raw Dub Only' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMonitorMode(m.id);
                        if (isPlaying) void startPlaybackFrom(playheadSec, 90, m.id);
                      }}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        monitorMode === m.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Live Peak dB Level Bar */}
                <div className="hidden sm:flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                  <div className="w-24 h-2 rounded-full bg-black/80 border border-white/10 overflow-hidden">
                    <div
                      className="h-full transition-all duration-75"
                      style={{
                        width: `${peakMeterPct}%`,
                        background:
                          peakMeterPct > 86 ? '#ef4444' : peakMeterPct > 65 ? '#f59e0b' : '#10b981',
                      }}
                    />
                  </div>
                </div>

                <div className="hidden md:flex items-center gap-1">
                  <button type="button" onClick={() => setZoom((z) => (z > 1 ? ((z / 2) as 1 | 2 | 4 | 8) : 1))} className="p-1 rounded bg-white/10 cursor-pointer" title="Zoom Out">
                    <ZoomOut className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => setZoom((z) => (z < 8 ? ((z * 2) as 1 | 2 | 4 | 8) : 8))} className="p-1 rounded bg-white/10 cursor-pointer" title="Zoom In">
                    <ZoomIn className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 5. BOTTOM INSPECTOR DOCK */}
          <div className="flex-1 min-h-[240px] flex flex-col bg-[#0b0d14]">
            <div className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-[#0e1019] border-b border-white/10 overflow-x-auto no-scrollbar">
              {([
                { id: 'missing', label: `Missing Dialogues (${missingGaps.length})` },
                { id: 'songs', label: `Original Songs / OST (${songZones.length})` },
                { id: 'settings', label: 'Audio Settings' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer ${
                    inspectorTab === t.id ? 'bg-[#e50914] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {/* Missing Dialogues Tab */}
              {inspectorTab === 'missing' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-zinc-400">
                      Only true dead-silence gaps (&lt; {options.silenceFloorDb} dB for ≥ {options.minGapSec.toFixed(1)}s) are flagged. Non-silent Hindi dialogue stays 100% untouched.
                    </span>
                    {missingGaps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const txt = missingGaps
                            .map((g, i) => `${i + 1}. ${formatTimestamp(g.startSec)} → ${formatTimestamp(g.endSec)} (${g.durationSec}s)`)
                            .join('\n');
                          navigator.clipboard?.writeText(txt).catch(() => {});
                          setCopiedTs(true);
                          setTimeout(() => setCopiedTs(false), 1800);
                        }}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        {copiedTs ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedTs ? 'Copied' : 'Copy Timestamps'}</span>
                      </button>
                    )}
                  </div>

                  {missingGaps.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-6">
                      No verified dead-silence missing dialogue gaps yet. Click ⚡ Auto-Sync &amp; Scan above.
                    </p>
                  ) : (
                    missingGaps.map((g) => (
                      <div key={g.id} className="p-2 rounded-xl bg-black/45 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 tabular-nums">
                          <input
                            type="checkbox"
                            checked={g.enabled}
                            onChange={() =>
                              setMissingGaps((prev) => prev.map((x) => (x.id === g.id ? { ...x, enabled: !x.enabled } : x)))
                            }
                            className="accent-amber-400 cursor-pointer"
                          />
                          <span className="font-black text-amber-300">
                            {formatTimestamp(g.startSec)} → {formatTimestamp(g.endSec)}
                          </span>
                          <span className="text-zinc-400">
                            ({g.durationSec.toFixed(1)}s · Orig {g.origPeakDb}dB / Dub {g.dubAvgDb}dB)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setMissingGaps((prev) =>
                                prev.map((x) =>
                                  x.id === g.id
                                    ? { ...x, startSec: Math.max(0, Number((x.startSec - 0.2).toFixed(2))), durationSec: Number((x.endSec - Math.max(0, x.startSec - 0.2)).toFixed(2)) }
                                    : x
                                )
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold cursor-pointer"
                          >
                            -0.2s
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMissingGaps((prev) =>
                                prev.map((x) =>
                                  x.id === g.id
                                    ? { ...x, endSec: Number((x.endSec + 0.2).toFixed(2)), durationSec: Number((x.endSec + 0.2 - x.startSec).toFixed(2)) }
                                    : x
                                )
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold cursor-pointer"
                          >
                            +0.2s
                          </button>
                          <button type="button" onClick={() => void startPlaybackFrom(Math.max(0, g.startSec - 0.5), g.durationSec + 1.5, 'raw_dub')} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-black cursor-pointer">
                            ▶ Hear Dub
                          </button>
                          <button type="button" onClick={() => void startPlaybackFrom(Math.max(0, g.startSec - 0.5), g.durationSec + 1.5, 'original')} className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-black cursor-pointer">
                            ▶ Hear Orig
                          </button>
                          <button type="button" onClick={() => void startPlaybackFrom(Math.max(0, g.startSec - 0.5), g.durationSec + 1.5, 'master')} className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-black cursor-pointer">
                            ✨ Fixed Patch
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* Original Songs / OST Tab */}
              {inspectorTab === 'songs' && (
                <>
                  <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-400/25 flex flex-wrap items-center gap-2 text-[11px]">
                    <Music className="w-4 h-4 text-purple-300 shrink-0" />
                    <input type="text" value={manualSongStart} onChange={(e) => setManualSongStart(e.target.value)} placeholder="MM:SS" className="w-16 px-2 py-1 rounded bg-black/50 border border-white/15 tabular-nums outline-none" />
                    <span className="text-zinc-400">→</span>
                    <input type="text" value={manualSongEnd} onChange={(e) => setManualSongEnd(e.target.value)} placeholder="MM:SS" className="w-16 px-2 py-1 rounded bg-black/50 border border-white/15 tabular-nums outline-none" />
                    <input type="text" value={manualSongLabel} onChange={(e) => setManualSongLabel(e.target.value)} placeholder="Song label..." className="flex-1 min-w-[120px] px-2 py-1 rounded bg-black/50 border border-white/15 outline-none" />
                    <select value={manualSongMode} onChange={(e) => setManualSongMode(e.target.value as SongPreserveMode)} className="px-2 py-1 rounded bg-black/60 border border-white/15 outline-none">
                      <option value="pure_original">Pure Original Song</option>
                      <option value="duck_and_blend">Song + Dub Dialogue</option>
                    </select>
                    <button type="button" onClick={handleAddManualSong} className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 font-black cursor-pointer">
                      + Add Song
                    </button>
                  </div>
                  <p className="text-[10.5px] text-zinc-400">
                    Auto-detected songs require ≥ 18s continuous music and stay <strong>UNCHECKED</strong> by default so dialogue is never accidentally cut. Review &amp; tick to enable.
                  </p>
                  {songZones.map((z) => (
                    <div key={z.id} className="p-2 rounded-xl bg-black/45 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={z.enabled}
                          onChange={() => setSongZones((prev) => prev.map((x) => (x.id === z.id ? { ...x, enabled: !x.enabled } : x)))}
                          className="accent-purple-400 cursor-pointer"
                        />
                        <span className="font-black text-purple-200">{z.label}</span>
                        <span className="text-zinc-400 tabular-nums">
                          {formatTimestamp(z.startSec)} → {formatTimestamp(z.endSec)} ({z.durationSec.toFixed(0)}s)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={z.mode}
                          onChange={(e) => setSongZones((prev) => prev.map((x) => (x.id === z.id ? { ...x, mode: e.target.value as SongPreserveMode } : x)))}
                          className="px-2 py-0.5 rounded bg-purple-950/70 border border-purple-400/35 text-[10px] font-bold outline-none"
                        >
                          <option value="pure_original">Pure Original Song</option>
                          <option value="duck_and_blend">Song + Dub Dialogue</option>
                        </select>
                        <button type="button" onClick={() => void startPlaybackFrom(z.startSec, Math.min(18, z.durationSec), 'original')} className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-black cursor-pointer">
                          Preview
                        </button>
                        <button type="button" onClick={() => setSongZones((prev) => prev.filter((x) => x.id !== z.id))} className="p-1 text-red-400 cursor-pointer">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* Audio Settings Tab */}
              {inspectorTab === 'settings' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[11px]">
                  <label className="p-2.5 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 cursor-pointer">
                    <div>
                      <span className="font-black text-white block">Crackle De-Clipper (Gentle)</span>
                      <span className="text-[10px] text-zinc-400">OFF by default — protects crisp Hindi speech</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={options.enableCrackleRepair}
                      onChange={(e) => setOptions((o) => ({ ...o, enableCrackleRepair: e.target.checked }))}
                      className="accent-sky-400"
                    />
                  </label>
                  <label className="p-2.5 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 cursor-pointer">
                    <div>
                      <span className="font-black text-white block">Auto-Gain Match</span>
                      <span className="text-[10px] text-zinc-400">Smooth volume balance between parts</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={options.autoGainMatch}
                      onChange={(e) => setOptions((o) => ({ ...o, autoGainMatch: e.target.checked }))}
                      className="accent-emerald-400"
                    />
                  </label>
                  <label className="p-2.5 rounded-xl bg-black/45 border border-white/10 space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>Silence Floor</span>
                      <span className="text-amber-300 tabular-nums">{options.silenceFloorDb} dB</span>
                    </div>
                    <input type="range" min={-60} max={-32} step={1} value={options.silenceFloorDb} onChange={(e) => setOptions((o) => ({ ...o, silenceFloorDb: Number(e.target.value) }))} className="w-full accent-amber-400" />
                  </label>
                  <label className="p-2.5 rounded-xl bg-black/45 border border-white/10 space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>Offset Tolerance</span>
                      <span className="text-cyan-300 tabular-nums">±{options.offsetToleranceMs} ms</span>
                    </div>
                    <input type="range" min={150} max={1000} step={50} value={options.offsetToleranceMs} onChange={(e) => setOptions((o) => ({ ...o, offsetToleranceMs: Number(e.target.value) }))} className="w-full accent-cyan-400" />
                  </label>
                  <label className="p-2.5 rounded-xl bg-black/45 border border-white/10 space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>Min Silent Gap</span>
                      <span className="text-rose-300 tabular-nums">{options.minGapSec.toFixed(1)} s</span>
                    </div>
                    <input type="range" min={0.6} max={3.0} step={0.1} value={options.minGapSec} onChange={(e) => setOptions((o) => ({ ...o, minGapSec: Number(e.target.value) }))} className="w-full accent-rose-400" />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* 6. FAST COMPRESSED EXPORT BAR */}
          <footer className="shrink-0 px-3 sm:px-5 py-2.5 bg-[#0e1019] border-t border-white/15 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {BITRATE_OPTIONS.map((b) => (
                <button
                  key={b.kbps}
                  type="button"
                  onClick={() => {
                    setExportFormat('m4a');
                    setExportBitrate(b.kbps);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border cursor-pointer tabular-nums ${
                    exportFormat === 'm4a' && exportBitrate === b.kbps
                      ? 'bg-emerald-500 text-black border-emerald-300'
                      : 'bg-white/[0.06] text-zinc-300 border-white/10 hover:bg-white/12'
                  }`}
                >
                  {b.kbps} kbps {originalTrack ? `(~${estimateCompressedSizeMB(originalTrack.durationSec, b.kbps)} MB)` : ''}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setExportFormat((f) => (f === 'wav' ? 'm4a' : 'wav'))}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  exportFormat === 'wav' ? 'bg-amber-500 text-black border-amber-300' : 'bg-white/[0.04] text-zinc-400 border-white/10'
                }`}
              >
                {exportFormat === 'wav' ? 'WAV (Lossless)' : 'Optional WAV'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {masterOut && (
                <div className="flex items-center gap-2 bg-black/50 border border-emerald-400/35 rounded-lg px-2 py-1">
                  <audio controls src={masterOut.url} className="h-7 w-40 sm:w-52" />
                  <a href={masterOut.url} download={masterOut.filename} className="px-2.5 py-1 rounded bg-emerald-500 text-black text-[10.5px] font-black whitespace-nowrap">
                    Download {masterOut.sizeMB} MB
                  </a>
                </div>
              )}
              <button
                type="button"
                disabled={isBusy || !originalTrack || dubClips.length === 0}
                onClick={() => void handleExportMaster()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-amber-500 hover:brightness-110 text-white text-xs font-black cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  ⚡ Export Master (.{exportFormat.toUpperCase()}
                  {exportFormat === 'm4a' && originalTrack ? ` ~${estimatedMB} MB` : ''})
                </span>
              </button>
            </div>
          </footer>
        </div>
      ) : (
        /* ====================================================================
           MODE 2: STANDALONE AUDIO COMPRESSOR (700–800 MB -> 70–120 MB .M4A)
           ==================================================================== */
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-center justify-center">
          <div className="w-full max-w-2xl rounded-3xl bg-[#0e1019] border border-white/15 p-5 sm:p-8 space-y-6 shadow-2xl">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-black uppercase">
                <Package className="w-3.5 h-3.5" />
                <span>Browser-Local AAC Audio Compressor</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Shrink Huge Audio (800 MB → 70–120 MB .M4A)
              </h2>
              <p className="text-xs text-zinc-400">
                Drop any giant .WAV, .MP4, .MKV, or .M4A audio file and re-encode it cleanly into a compact studio-quality .M4A compatible with CapCut, VN, Premiere, MKVToolNix, VLC &amp; Android.
              </p>
            </div>

            <input
              ref={compInputRef}
              type="file"
              accept="audio/*,video/*,.wav,.mp4,.mkv,.m4a,.mp3,.aac,.ogg,.flac"
              className="hidden"
              onChange={(e) => {
                setCompFile(e.target.files?.[0] || null);
                if (compOutUrlRef.current) {
                  URL.revokeObjectURL(compOutUrlRef.current);
                  compOutUrlRef.current = null;
                }
                setCompOut(null);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => compInputRef.current?.click()}
              className="w-full p-8 rounded-2xl border-2 border-dashed border-emerald-400/40 bg-emerald-500/[0.05] hover:bg-emerald-500/[0.1] transition-colors text-center cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-7 h-7 text-emerald-300 mx-auto mb-2" />
              <p className="text-sm font-black text-white">
                {compFile ? compFile.name : 'Click to Drop Any Large Audio / Video File'}
              </p>
              <p className="text-xs text-zinc-400 mt-1">
                {compFile
                  ? `${(compFile.size / (1024 * 1024)).toFixed(1)} MB ready to compress`
                  : '100% private local encoding — zero upload required'}
              </p>
            </button>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                <Sliders className="w-3.5 h-3.5" />
                <span>Target AAC Bitrate (60 min estimate)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {BITRATE_OPTIONS.map((b) => (
                  <button
                    key={b.kbps}
                    type="button"
                    onClick={() => setCompBitrate(b.kbps)}
                    className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      compBitrate === b.kbps
                        ? 'bg-emerald-500 text-black border-emerald-300 shadow-lg'
                        : 'bg-black/40 text-zinc-200 border-white/10 hover:bg-white/[0.07]'
                    }`}
                  >
                    <p className="text-xs font-black">{b.kbps} kbps</p>
                    <p className="text-[10px] opacity-80">~{estimateCompressedSizeMB(3600, b.kbps)} MB/hr</p>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isBusy || !compFile}
              onClick={() => void handleRunCompressor()}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-amber-500 hover:brightness-110 text-white text-sm font-black cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
            >
              <Package className="w-4 h-4" />
              <span>⚡ Compress to Compact .M4A ({compBitrate} kbps)</span>
            </button>

            {compOut && (
              <div className="p-4 rounded-2xl bg-black/55 border border-emerald-400/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-emerald-300 truncate">{compOut.filename}</span>
                  <span className="font-bold text-white tabular-nums">
                    {compOut.origSizeMB} MB → <span className="text-emerald-300">{compOut.sizeMB} MB</span>
                  </span>
                </div>
                <audio controls src={compOut.url} className="w-full h-9" />
                <a
                  href={compOut.url}
                  download={compOut.filename}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {compOut.filename}</span>
                </a>
              </div>
            )}
          </div>
        </main>
      )}
    </div>,
    document.body
  );
};

export default VoiceStudioModal;
