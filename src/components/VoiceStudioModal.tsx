import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Upload,
  Play,
  Square,
  Sparkles,
  Music,
  Scissors,
  Volume2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  Download,
  Sliders,
  AlertCircle,
  Loader2,
  Plus,
  Wrench,
  Lock,
  Unlock,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  VoiceStudioMediaTrack,
  DubPartClip,
  MissingDialogueGap,
  OriginalSongZone,
  CrackleRepairEvent,
  VoiceStudioAnalysisOptions,
  DEFAULT_VOICE_STUDIO_OPTIONS,
  VoiceRepairStrength,
  SongPreserveMode,
  AuditionMode,
  decodeMediaToAudioBuffer,
  autoAlignDubClipsToOriginal,
  buildStitchedDubAnalysisMono,
  detectMissingDialogues,
  detectOriginalSongZones,
  repairCrackleAndBalanceVoice,
  buildZonePreviewBuffer,
  renderMasterEpisodeWav,
  formatTimestamp,
  parseTimestampToSeconds,
} from '../services/voiceStudioEngine';

interface VoiceStudioModalProps {
  onClose?: () => void;
}

type InspectorTab = 'missing' | 'songs' | 'crackle' | 'clips';

const VoiceStudioModal: React.FC<VoiceStudioModalProps> = () => {
  const [originalTrack, setOriginalTrack] = useState<VoiceStudioMediaTrack | null>(null);
  const [dubClips, setDubClips] = useState<DubPartClip[]>([]);
  const [missingGaps, setMissingGaps] = useState<MissingDialogueGap[]>([]);
  const [songZones, setSongZones] = useState<OriginalSongZone[]>([]);
  const [crackleEvents, setCrackleEvents] = useState<CrackleRepairEvent[]>([]);

  const [options, setOptions] = useState<VoiceStudioAnalysisOptions>(DEFAULT_VOICE_STUDIO_OPTIONS);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [isBusy, setIsBusy] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('missing');
  const [auditionMode, setAuditionMode] = useState<AuditionMode>('fixed');
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [activePreviewLabel, setActivePreviewLabel] = useState<string | null>(null);
  const [copiedTimestamps, setCopiedTimestamps] = useState(false);

  // Manual Song Range Input
  const [manualSongStart, setManualSongStart] = useState('00:00');
  const [manualSongEnd, setManualSongEnd] = useState('01:30');
  const [manualSongLabel, setManualSongLabel] = useState('');
  const [manualSongMode, setManualSongMode] = useState<SongPreserveMode>('pure_original');

  // Rendered Master WAV Output
  const [masterOutput, setMasterOutput] = useState<{
    url: string;
    durationSec: number;
    sizeMB: number;
    filename: string;
  } | null>(null);

  const origInputRef = useRef<HTMLInputElement | null>(null);
  const dubInputRef = useRef<HTMLInputElement | null>(null);
  const timelineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const totalCrackleFixes = useMemo(
    () => dubClips.reduce((acc, c) => acc + (c.repairedCount || 0), 0),
    [dubClips]
  );
  const totalClipFixes = useMemo(
    () => dubClips.reduce((acc, c) => acc + (c.clipCount || 0), 0),
    [dubClips]
  );
  const enabledMissingCount = useMemo(
    () => missingGaps.filter((g) => g.enabled).length,
    [missingGaps]
  );
  const enabledSongsCount = useMemo(
    () => songZones.filter((z) => z.enabled).length,
    [songZones]
  );

  // Revoke object URL on unmount / replace
  useEffect(() => {
    return () => {
      if (masterOutput?.url) URL.revokeObjectURL(masterOutput.url);
      try {
        previewSourceRef.current?.stop();
        previewAudioCtxRef.current?.close().catch(() => {});
      } catch {}
    };
  }, [masterOutput?.url]);

  const stopPreviewAudio = useCallback(() => {
    try {
      previewSourceRef.current?.stop();
    } catch {}
    previewSourceRef.current = null;
    setIsPlayingPreview(false);
    setActivePreviewLabel(null);
  }, []);

  const handleClearStudio = useCallback(() => {
    stopPreviewAudio();
    if (masterOutput?.url) URL.revokeObjectURL(masterOutput.url);
    setOriginalTrack(null);
    setDubClips([]);
    setMissingGaps([]);
    setSongZones([]);
    setCrackleEvents([]);
    setMasterOutput(null);
    setPlayheadSec(0);
    setErrorMsg(null);
    setStatusBanner('Studio cleared and ready for a new episode.');
    setTimeout(() => setStatusBanner(null), 2500);
  }, [masterOutput?.url, stopPreviewAudio]);

  const handleUploadOriginal = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsBusy(true);
    setProgressStage(`Decoding original: ${file.name}`);
    setProgressPct(10);
    try {
      const decoded = await decodeMediaToAudioBuffer(file, (stage, pct) => {
        setProgressStage(stage);
        setProgressPct(pct);
      });
      setOriginalTrack({
        id: `orig-${Date.now()}`,
        name: file.name,
        durationSec: decoded.durationSec,
        sampleRate: decoded.sampleRate,
        channels: decoded.channels,
        buffer: decoded.buffer,
        analysisMono: decoded.analysisMono,
        analysisRate: decoded.analysisRate,
        peaks: decoded.peaks,
      });
      setMissingGaps([]);
      setSongZones([]);
      setCrackleEvents([]);
      if (masterOutput?.url) URL.revokeObjectURL(masterOutput.url);
      setMasterOutput(null);
      setPlayheadSec(0);
      setStatusBanner(`Original Episode loaded (${formatTimestamp(decoded.durationSec, false)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to decode original episode.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  const handleAddDubClips = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setIsBusy(true);
    const added: DubPartClip[] = [];
    const baseOrder = dubClips.length;

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const decoded = await decodeMediaToAudioBuffer(file, (stage, pct) => {
          setProgressStage(`[${i + 1}/${fileList.length}] ${stage}`);
          setProgressPct(pct);
        });
        const prevEnd =
          [...dubClips, ...added].reduce((max, c) => Math.max(max, c.alignedStartSec + (c.trimEndSec - c.trimStartSec)), 0);
        added.push({
          id: `dub-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          order: baseOrder + i,
          durationSec: decoded.durationSec,
          sampleRate: decoded.sampleRate,
          channels: decoded.channels,
          buffer: decoded.buffer,
          analysisMono: decoded.analysisMono,
          analysisRate: decoded.analysisRate,
          peaks: decoded.peaks,
          alignedStartSec: Number(prevEnd.toFixed(2)),
          offsetMs: 0,
          trimStartSec: 0,
          trimEndSec: Number(decoded.durationSec.toFixed(2)),
          matchConfidence: 0,
          manualLocked: false,
        });
      }
      setDubClips((prev) => [...prev, ...added]);
      setStatusBanner(`Added ${added.length} fan-dub clip${added.length > 1 ? 's' : ''}. Run Smart Analysis to auto-align & repair.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to decode dub clip.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  const handleReorderClip = (idx: number, dir: -1 | 1) => {
    setDubClips((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next.map((c, i) => ({ ...c, order: i }));
    });
  };

  const handleRemoveClip = (id: string) => {
    setDubClips((prev) => prev.filter((c) => c.id !== id).map((c, i) => ({ ...c, order: i })));
  };

  const handleNudgeClip = (id: string, deltaSec: number) => {
    setDubClips((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const maxStart = Math.max(0, (originalTrack?.durationSec || 7200) - 0.5);
        const nextStart = Math.max(0, Math.min(maxStart, Number((c.alignedStartSec + deltaSec).toFixed(3))));
        return {
          ...c,
          alignedStartSec: nextStart,
          offsetMs: c.offsetMs + Math.round(deltaSec * 1000),
          manualLocked: true,
        };
      })
    );
  };

  const handleUpdateClipTrim = (id: string, field: 'trimStartSec' | 'trimEndSec', rawVal: number) => {
    setDubClips((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const safe = Math.max(0, Math.min(c.durationSec, Number.isFinite(rawVal) ? rawVal : 0));
        if (field === 'trimStartSec') {
          return { ...c, trimStartSec: Math.min(safe, Math.max(0, c.trimEndSec - 0.2)) };
        }
        return { ...c, trimEndSec: Math.max(safe, Math.min(c.durationSec, c.trimStartSec + 0.2)) };
      })
    );
  };

  const handleRunSmartAnalysis = async () => {
    if (!originalTrack) {
      setErrorMsg('Upload the Full Original Episode first.');
      return;
    }
    if (dubClips.length === 0) {
      setErrorMsg('Add at least 1 Fan-Dubbed Part Clip first.');
      return;
    }
    stopPreviewAudio();
    setErrorMsg(null);
    setStatusBanner(null);
    setIsBusy(true);

    try {
      // 1. Auto-Align all Part Clips sequentially onto Original timeline
      const aligned = await autoAlignDubClipsToOriginal(
        originalTrack.analysisMono,
        originalTrack.analysisRate,
        dubClips,
        (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(Math.round(pct * 0.4));
        }
      );

      // 2. Crackle / Clipping Repair & Vocal Leveler per clip
      const allCrackleEvents: CrackleRepairEvent[] = [];
      const processedClips: DubPartClip[] = [];
      for (let i = 0; i < aligned.length; i++) {
        const clip = aligned[i];
        if (options.enableCrackleRepair) {
          setProgressStage(`Repairing crackle & balancing Part ${i + 1}/${aligned.length}...`);
          setProgressPct(40 + Math.round((i / aligned.length) * 28));
          const ch0 = clip.buffer.getChannelData(0);
          const repaired = await repairCrackleAndBalanceVoice(ch0, clip.sampleRate, {
            strength: options.repairStrength,
            clipId: clip.id,
            clipName: clip.name,
            timeOffsetSec: clip.alignedStartSec,
            maxEvents: 120,
          });
          allCrackleEvents.push(...repaired.events);
          processedClips.push({
            ...clip,
            repairedCount: repaired.crackleCount,
            clipCount: repaired.clipCount,
            rmsBeforeDb: Number(repaired.rmsBeforeDb.toFixed(1)),
            rmsAfterDb: Number(repaired.rmsAfterDb.toFixed(1)),
            repairedBuffer: repaired.repaired,
          });
        } else {
          processedClips.push({
            ...clip,
            repairedCount: 0,
            clipCount: 0,
            repairedBuffer: null,
          });
        }
      }
      setDubClips(processedClips);
      setCrackleEvents(allCrackleEvents.sort((a, b) => a.timeSec - b.timeSec));

      // 3. Build stitched analysis mono & scan Missing Dialogues
      setProgressStage('Scanning Missing Dialogues (vocal-band vs dead silence)...');
      setProgressPct(72);
      const stitchedMono = buildStitchedDubAnalysisMono(
        originalTrack.analysisMono.length,
        originalTrack.analysisRate,
        processedClips,
        options.crossfadeMs
      );

      const gaps = await detectMissingDialogues(
        originalTrack.analysisMono,
        stitchedMono,
        originalTrack.analysisRate,
        {
          silenceFloorDb: options.silenceFloorDb,
          offsetToleranceMs: options.offsetToleranceMs,
          minGapSec: options.minGapSec,
          alignedClips: processedClips,
        }
      );
      setMissingGaps(gaps);

      // 4. Detect Original Song / OST Zones (keep manual zones intact)
      setProgressStage('Detecting Original Songs / OST passages...');
      setProgressPct(88);
      const detectedSongs = await detectOriginalSongZones(
        originalTrack.analysisMono,
        originalTrack.analysisRate,
        {
          defaultSongMode: options.defaultSongMode,
          alignedClips: processedClips,
          minSongSec: 4.0,
        }
      );
      setSongZones((prev) => {
        const manualOnes = prev.filter((z) => z.isManual);
        return [...manualOnes, ...detectedSongs].sort((a, b) => a.startSec - b.startSec);
      });

      const totalFixed = processedClips.reduce((s, c) => s + (c.repairedCount || 0) + (c.clipCount || 0), 0);
      setStatusBanner(
        `Analysis Complete: ${processedClips.length} clip(s) aligned • ${gaps.length} missing dialogue(s) • ${detectedSongs.length} song/OST zone(s) • ${totalFixed} crackle/clip fixes`
      );
      setProgressPct(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Smart analysis failed.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  const playAuditionRange = async (
    startSec: number,
    endSec: number,
    mode: AuditionMode,
    label: string,
    songModeOverride?: SongPreserveMode
  ) => {
    if (!originalTrack) return;
    stopPreviewAudio();
    try {
      setPlayheadSec(startSec);
      setActivePreviewLabel(`Loading ${label}...`);
      const buf = await buildZonePreviewBuffer(
        originalTrack,
        dubClips,
        startSec,
        endSec,
        mode,
        options,
        songModeOverride
      );
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!previewAudioCtxRef.current || previewAudioCtxRef.current.state === 'closed') {
        previewAudioCtxRef.current = new AudioCtx();
      }
      const ctx = previewAudioCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => {
        setIsPlayingPreview(false);
        setActivePreviewLabel(null);
      };
      previewSourceRef.current = src;
      src.start();
      setIsPlayingPreview(true);
      setActivePreviewLabel(label);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio preview failed.');
      stopPreviewAudio();
    }
  };

  const handleRenderMaster = async () => {
    if (!originalTrack) {
      setErrorMsg('Upload the Full Original Episode first.');
      return;
    }
    if (dubClips.length === 0) {
      setErrorMsg('Add at least 1 Fan-Dubbed Part Clip first.');
      return;
    }
    stopPreviewAudio();
    setErrorMsg(null);
    setIsBusy(true);
    setProgressStage('Initializing master WAV render...');
    setProgressPct(2);

    try {
      const rendered = await renderMasterEpisodeWav(
        originalTrack,
        dubClips,
        missingGaps,
        songZones,
        options,
        (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(pct);
        }
      );
      if (masterOutput?.url) URL.revokeObjectURL(masterOutput.url);
      const baseName = originalTrack.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const filename = `${baseName}_VOICE_STUDIO_MASTER.wav`;
      setMasterOutput({
        url: rendered.url,
        durationSec: rendered.durationSec,
        sizeMB: rendered.sizeMB,
        filename,
      });
      setStatusBanner(`Master WAV rendered! ${formatTimestamp(rendered.durationSec, false)} • ${rendered.sizeMB} MB`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Master render failed.');
    } finally {
      setIsBusy(false);
      setProgressStage('');
      setProgressPct(0);
    }
  };

  const handleCopyTimestamps = () => {
    const lines = missingGaps.map(
      (g, i) =>
        `${i + 1}. ${formatTimestamp(g.startSec)} -> ${formatTimestamp(g.endSec)} (${g.durationSec.toFixed(1)}s) ${g.enabled ? '[FILL]' : '[SKIP]'}`
    );
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedTimestamps(true);
    setTimeout(() => setCopiedTimestamps(false), 1800);
  };

  const handleAddManualSongZone = () => {
    const s = parseTimestampToSeconds(manualSongStart);
    const e = parseTimestampToSeconds(manualSongEnd);
    if (s === null || e === null || e <= s) {
      setErrorMsg('Enter valid MM:SS start and end times (end must be greater than start).');
      return;
    }
    const maxDur = originalTrack?.durationSec ?? e;
    const clampedEnd = Math.min(maxDur, e);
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

  // Interactive 60fps Multi-Track Creator Timeline Renderer
  useEffect(() => {
    const canvas = timelineCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 720;
    const height = 164;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#07080f';
    ctx.fillRect(0, 0, width, height);

    const dur = Math.max(1, originalTrack?.durationSec || dubClips.reduce((m, c) => Math.max(m, c.alignedStartSec + c.durationSec), 60));
    const padX = 8;
    const plotW = width - padX * 2;
    const toX = (sec: number) => padX + (Math.max(0, Math.min(dur, sec)) / dur) * plotW;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const ticks = 8;
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.font = '600 9px ui-monospace, SFMono-Regular, monospace';
    for (let i = 0; i <= ticks; i++) {
      const t = (dur * i) / ticks;
      const x = toX(t);
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, height - 4);
      ctx.stroke();
      const label = formatTimestamp(t, false);
      ctx.fillText(label, i === ticks ? x - 34 : x + 2, 10);
    }

    // Track 1: Full Original Episode (Cyan)
    const t1Y = 20;
    const t1H = 54;
    ctx.fillStyle = 'rgba(6,182,212,0.08)';
    ctx.fillRect(padX, t1Y, plotW, t1H);
    ctx.strokeStyle = 'rgba(34,211,238,0.22)';
    ctx.strokeRect(padX, t1Y, plotW, t1H);

    if (originalTrack) {
      const peaks = originalTrack.peaks;
      const midY = t1Y + t1H / 2;
      ctx.fillStyle = '#22d3ee';
      const barW = Math.max(1, plotW / peaks.length);
      for (let i = 0; i < peaks.length; i++) {
        const amp = Math.max(1.5, peaks[i] * (t1H * 0.44));
        ctx.fillRect(padX + (i / peaks.length) * plotW, midY - amp, barW, amp * 2);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.fillText('ORIGINAL EPISODE', padX + 6, t1Y + 11);

    // Track 2: Aligned Fan-Dubbed Multi-Part Clips (Rose)
    const t2Y = 88;
    const t2H = 62;
    ctx.fillStyle = 'rgba(255,30,86,0.06)';
    ctx.fillRect(padX, t2Y, plotW, t2H);
    ctx.strokeStyle = 'rgba(255,30,86,0.22)';
    ctx.strokeRect(padX, t2Y, plotW, t2H);

    const sortedClips = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    // Label uncovered intro/outro regions
    if (originalTrack && sortedClips.length > 0 && sortedClips[0].alignedStartSec >= 3) {
      const x1 = toX(sortedClips[0].alignedStartSec);
      ctx.fillStyle = 'rgba(168,85,247,0.22)';
      ctx.fillRect(padX, t2Y, x1 - padX, t2H);
      if (x1 - padX > 46) {
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '700 8px system-ui, sans-serif';
        ctx.fillText('ORIG INTRO', padX + 4, t2Y + t2H / 2 + 3);
      }
    }

    sortedClips.forEach((clip, idx) => {
      const cTrimS = Math.max(0, clip.trimStartSec || 0);
      const cTrimE = Math.min(clip.durationSec, clip.trimEndSec > cTrimS ? clip.trimEndSec : clip.durationSec);
      const cx0 = toX(clip.alignedStartSec);
      const cx1 = toX(clip.alignedStartSec + (cTrimE - cTrimS));
      const cw = Math.max(4, cx1 - cx0);
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(244,63,94,0.24)' : 'rgba(236,72,153,0.24)';
      ctx.fillRect(cx0, t2Y + 2, cw, t2H - 4);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx0, t2Y + 2, cw, t2H - 4);

      const midY = t2Y + t2H / 2 + 4;
      ctx.fillStyle = '#fb7185';
      const barCount = Math.max(12, Math.floor(cw / 1.8));
      for (let i = 0; i < barCount; i++) {
        const u = i / barCount;
        const pIdx = Math.min(clip.peaks.length - 1, Math.floor(u * clip.peaks.length));
        const amp = Math.max(1.2, clip.peaks[pIdx] * (t2H * 0.34));
        ctx.fillRect(cx0 + u * cw, midY - amp, 1.3, amp * 2);
      }

      if (cw > 38) {
        ctx.fillStyle = '#fff';
        ctx.font = '800 9px system-ui, sans-serif';
        ctx.fillText(`Part ${idx + 1}`, cx0 + 5, t2Y + 13);
      }
    });

    if (originalTrack && sortedClips.length > 0) {
      const last = sortedClips[sortedClips.length - 1];
      const lastEnd = last.alignedStartSec + ((last.trimEndSec || last.durationSec) - (last.trimStartSec || 0));
      if (dur - lastEnd >= 3) {
        const xo = toX(lastEnd);
        const ow = padX + plotW - xo;
        ctx.fillStyle = 'rgba(168,85,247,0.22)';
        ctx.fillRect(xo, t2Y, ow, t2H);
        if (ow > 46) {
          ctx.fillStyle = '#e9d5ff';
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.fillText('ORIG OUTRO', xo + 4, t2Y + t2H / 2 + 3);
        }
      }
    }

    // Overlay: Purple Original Song / OST Zones
    for (const z of songZones) {
      if (!z.enabled) continue;
      const zx0 = toX(z.startSec);
      const zw = Math.max(3, toX(z.endSec) - zx0);
      ctx.fillStyle = 'rgba(168,85,247,0.28)';
      ctx.fillRect(zx0, t1Y, zw, t2Y + t2H - t1Y);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(zx0, t1Y, zw, 3);
    }

    // Overlay: Amber Missing Dialogue Gaps
    for (const g of missingGaps) {
      if (!g.enabled) continue;
      const gx0 = toX(g.startSec);
      const gw = Math.max(3, toX(g.endSec) - gx0);
      ctx.fillStyle = 'rgba(245,158,11,0.34)';
      ctx.fillRect(gx0, t2Y, gw, t2H);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(gx0, t2Y + t2H - 3, gw, 3);
    }

    // Overlay: Sky Crackle Repair Ticks
    ctx.fillStyle = '#38bdf8';
    for (let i = 0; i < Math.min(200, crackleEvents.length); i++) {
      const ex = toX(crackleEvents[i].timeSec);
      ctx.fillRect(ex, t2Y + 2, 1.5, 8);
    }

    // Playhead
    const px = toX(playheadSec);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 14);
    ctx.lineTo(px, height);
    ctx.stroke();
  }, [originalTrack, dubClips, missingGaps, songZones, crackleEvents, playheadSec]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const dur = Math.max(1, originalTrack?.durationSec || 60);
    const t = frac * dur;
    setPlayheadSec(t);
    if (originalTrack) {
      void playAuditionRange(t, Math.min(dur, t + 10), auditionMode, `${auditionMode.toUpperCase()} @ ${formatTimestamp(t, false)}`);
    }
  };

  return (
    <div className="space-y-4 text-white">
      {/* 1. Studio Header */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#1a0814] via-[#0f1020] to-[#081822] border border-[#ff1e56]/35 shadow-[0_12px_40px_rgba(0,0,0,0.5)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white text-xs font-black tracking-wide shadow-[0_0_16px_rgba(255,30,86,0.45)]">
              🎙️ Voice Studio
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[10px] font-black uppercase tracking-wider">
              OWNER CREATOR EDITION
            </span>
          </div>
          <p className="text-[11px] text-zinc-300 mt-1">
            Multi-Part Clip Auto-Stitch • Exact Timing Sync • Missing Dialogue Auto-Fill • Crackle Repair • Original Song Preserver
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {originalTrack && (
            <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[11px] font-bold tabular-nums">
              {formatTimestamp(originalTrack.durationSec, false)}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-[11px] font-bold">
            {dubClips.length} Clip{dubClips.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={handleClearStudio}
            disabled={isBusy}
            className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-[11px] font-black text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            🧹 Clear Studio
          </button>
        </div>
      </div>

      {/* Feedback / Error / Progress */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}
      {statusBanner && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="flex-1">{statusBanner}</span>
        </div>
      )}
      {isBusy && (
        <div className="p-3 rounded-xl bg-[#0e101c] border border-cyan-400/35 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-black">
            <span className="text-cyan-200 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progressStage || 'Processing...'}
            </span>
            <span className="text-white tabular-nums">{progressPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-[#ff1e56] to-amber-400 transition-all duration-200"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {/* 2. Step 1 — Media Import Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Full Original Episode Dropzone (Cyan) */}
        <div className="p-3.5 rounded-2xl bg-[#09151d]/90 border border-cyan-400/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              <span>1A. Full Original Episode</span>
            </span>
            {originalTrack && (
              <span className="text-[10px] font-bold text-cyan-200/80">
                {originalTrack.channels}ch · {(originalTrack.sampleRate / 1000).toFixed(1)} kHz
              </span>
            )}
          </div>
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
            className="w-full p-4 rounded-xl border border-dashed border-cyan-400/45 bg-cyan-500/[0.06] hover:bg-cyan-500/[0.12] transition-colors text-center cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-5 h-5 text-cyan-300 mx-auto mb-1" />
            <p className="text-xs font-black text-white truncate">
              {originalTrack ? originalTrack.name : 'Upload Full Original Episode (MP4, MKV, MP3, WAV, M4A)'}
            </p>
            <p className="text-[10.5px] text-zinc-400 mt-0.5">
              {originalTrack
                ? `Loaded · ${formatTimestamp(originalTrack.durationSec)} (Click to replace)`
                : 'Master reference timeline — 100% browser-local processing'}
            </p>
          </button>
        </div>

        {/* Multi-Part Fan-Dubbed Clips Queue (Crimson-Pink) */}
        <div className="p-3.5 rounded-2xl bg-[#190a14]/90 border border-[#ff1e56]/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-rose-300 flex items-center gap-1.5">
              <Scissors className="w-4 h-4" />
              <span>1B. Fan-Dubbed Clips (Multi-Part)</span>
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => dubInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg bg-[#ff1e56] hover:bg-[#e50914] text-white text-[10.5px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Part Clip</span>
            </button>
          </div>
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

          {dubClips.length === 0 ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => dubInputRef.current?.click()}
              className="w-full p-4 rounded-xl border border-dashed border-rose-400/45 bg-rose-500/[0.06] hover:bg-rose-500/[0.12] transition-colors text-center cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-5 h-5 text-rose-300 mx-auto mb-1" />
              <p className="text-xs font-black text-white">Upload 1 or Multiple Fan-Dubbed Parts</p>
              <p className="text-[10.5px] text-zinc-400 mt-0.5">
                Example: Part 1 (30m) + Part 2 (30m) + Part 3 (7m) — even with trimmed intro/outro
              </p>
            </button>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {dubClips.map((clip, idx) => (
                <div
                  key={clip.id}
                  className="p-2 rounded-xl bg-black/45 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[9.5px] font-black shrink-0">
                        Part {idx + 1}
                      </span>
                      <span className="font-bold text-white truncate">{clip.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                      <span>Dur: {formatTimestamp(clip.durationSec, false)}</span>
                      <span className="text-emerald-300 font-bold">
                        Aligned @ {formatTimestamp(clip.alignedStartSec)}
                      </span>
                      {clip.matchConfidence > 0 && (
                        <span>({Math.round(clip.matchConfidence * 100)}% match)</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReorderClip(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderClip(idx, 1)}
                      disabled={idx === dubClips.length - 1}
                      className="p-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveClip(clip.id)}
                      className="p-1 rounded bg-red-500/20 hover:bg-red-500/40 text-red-200 cursor-pointer"
                      title="Remove Clip"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Step 2 — One-Tap Smart Analysis Bar */}
      <div className="p-3.5 rounded-2xl bg-[#0e101c] border border-white/12 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy || !originalTrack || dubClips.length === 0}
            onClick={handleRunSmartAnalysis}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-amber-500 hover:brightness-110 text-white text-xs font-black shadow-[0_0_24px_rgba(255,30,86,0.4)] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>⚡ Auto-Align Parts + Scan Missing Dialogues + Detect Songs &amp; Crackle</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] font-bold text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Sensitivity</span>
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Toggle Pills */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setOptions((o) => ({ ...o, autoFillMissing: !o.autoFillMissing }))}
            className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
              options.autoFillMissing
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-white/[0.05] border-white/10 text-zinc-400'
            }`}
          >
            {options.autoFillMissing ? '✓' : '○'} Auto-Fill Missing Dialogues
          </button>

          <button
            type="button"
            onClick={() => setOptions((o) => ({ ...o, enableCrackleRepair: !o.enableCrackleRepair }))}
            className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
              options.enableCrackleRepair
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-white/[0.05] border-white/10 text-zinc-400'
            }`}
          >
            {options.enableCrackleRepair ? '✓' : '○'} Crackle &amp; Voice Repair
          </button>

          {options.enableCrackleRepair && (
            <div className="inline-flex rounded-lg bg-black/50 border border-white/10 p-0.5">
              {(['light', 'balanced', 'strong'] as VoiceRepairStrength[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOptions((o) => ({ ...o, repairStrength: st }))}
                  className={`px-2 py-0.5 rounded text-[10px] font-black capitalize cursor-pointer ${
                    options.repairStrength === st ? 'bg-sky-500 text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setOptions((o) => ({ ...o, keepOriginalSongs: !o.keepOriginalSongs }))}
            className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
              options.keepOriginalSongs
                ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                : 'bg-white/[0.05] border-white/10 text-zinc-400'
            }`}
          >
            {options.keepOriginalSongs ? '✓' : '○'} Keep Original Songs / OST
          </button>

          <button
            type="button"
            onClick={() => setOptions((o) => ({ ...o, autoGainMatch: !o.autoGainMatch }))}
            className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
              options.autoGainMatch
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.05] border-white/10 text-zinc-400'
            }`}
          >
            {options.autoGainMatch ? '✓' : '○'} Auto-Gain Volume Match
          </button>
        </div>

        {/* Collapsible Sensitivity Sliders */}
        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/10 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between font-bold text-zinc-300">
                <span>Silence Floor</span>
                <span className="text-amber-300 tabular-nums">{options.silenceFloorDb} dB</span>
              </div>
              <input
                type="range"
                min={-60}
                max={-28}
                step={1}
                value={options.silenceFloorDb}
                onChange={(e) => setOptions((o) => ({ ...o, silenceFloorDb: Number(e.target.value) }))}
                className="w-full accent-amber-400"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-bold text-zinc-300">
                <span>Offset Tolerance</span>
                <span className="text-cyan-300 tabular-nums">±{options.offsetToleranceMs} ms</span>
              </div>
              <input
                type="range"
                min={150}
                max={1200}
                step={50}
                value={options.offsetToleranceMs}
                onChange={(e) => setOptions((o) => ({ ...o, offsetToleranceMs: Number(e.target.value) }))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-bold text-zinc-300">
                <span>Min Gap Duration</span>
                <span className="text-rose-300 tabular-nums">{options.minGapSec.toFixed(1)} s</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={3.0}
                step={0.1}
                value={options.minGapSec}
                onChange={(e) => setOptions((o) => ({ ...o, minGapSec: Number(e.target.value) }))}
                className="w-full accent-rose-400"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-bold text-zinc-300">
                <span>Crossfade</span>
                <span className="text-emerald-300 tabular-nums">{options.crossfadeMs} ms</span>
              </div>
              <input
                type="range"
                min={20}
                max={250}
                step={10}
                value={options.crossfadeMs}
                onChange={(e) => setOptions((o) => ({ ...o, crossfadeMs: Number(e.target.value) }))}
                className="w-full accent-emerald-400"
              />
            </label>
          </div>
        )}
      </div>

      {/* 4. Step 3 — Interactive Multi-Track Creator Timeline */}
      <div className="p-3.5 rounded-2xl bg-[#07080f] border border-white/12 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
            <span className="text-white font-black">Multi-Track Timeline</span>
            <span className="inline-flex items-center gap-1 text-cyan-300">
              <span className="w-2 h-2 rounded-sm bg-cyan-400" /> Original
            </span>
            <span className="inline-flex items-center gap-1 text-rose-300">
              <span className="w-2 h-2 rounded-sm bg-rose-400" /> Dub Clips
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <span className="w-2 h-2 rounded-sm bg-amber-400" /> Missing ({enabledMissingCount})
            </span>
            <span className="inline-flex items-center gap-1 text-purple-300">
              <span className="w-2 h-2 rounded-sm bg-purple-400" /> Songs ({enabledSongsCount})
            </span>
            <span className="inline-flex items-center gap-1 text-sky-300">
              <span className="w-2 h-2 rounded-sm bg-sky-400" /> Crackle ({totalCrackleFixes + totalClipFixes})
            </span>
          </div>

          {/* A/B Audition Switcher */}
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-white/[0.06] border border-white/10 p-0.5 text-[10px] font-black">
              {([
                { id: 'original', label: 'Original' },
                { id: 'raw_dub', label: 'Raw Dub' },
                { id: 'fixed', label: 'Master Fixed' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAuditionMode(m.id)}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    auditionMode === m.id ? 'bg-[#e50914] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {isPlayingPreview && (
              <button
                type="button"
                onClick={stopPreviewAudio}
                className="px-2 py-1 rounded-lg bg-red-500/25 border border-red-400/45 text-red-200 text-[10px] font-black flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </div>

        <canvas
          ref={timelineCanvasRef}
          onClick={handleTimelineClick}
          className="w-full h-[164px] rounded-xl cursor-crosshair border border-white/10 block"
          title="Click anywhere on the timeline to seek & audition"
        />

        <div className="flex items-center justify-between text-[10px] text-zinc-400 tabular-nums">
          <span>Playhead: {formatTimestamp(playheadSec)}</span>
          <span className="text-emerald-300 font-bold truncate max-w-[60%]">
            {activePreviewLabel || 'Click timeline to audition 10s preview'}
          </span>
        </div>
      </div>

      {/* 5. Step 4 — Detailed Inspector Tabs */}
      <div className="rounded-2xl bg-[#0e101c] border border-white/12 overflow-hidden">
        <div className="flex items-center gap-1 p-1.5 bg-black/40 border-b border-white/10 overflow-x-auto no-scrollbar">
          {([
            { id: 'missing', label: `Missing Dialogues (${missingGaps.length})` },
            { id: 'songs', label: `Original Songs / OST (${songZones.length})` },
            { id: 'crackle', label: `Crackle Repairs (${totalCrackleFixes + totalClipFixes})` },
            { id: 'clips', label: `Part Clips Timing (${dubClips.length})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                inspectorTab === tab.id
                  ? 'bg-gradient-to-r from-[#ff1e56] to-[#e50914] text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-3.5 max-h-72 overflow-y-auto space-y-2.5">
          {/* Missing Dialogues Tab */}
          {inspectorTab === 'missing' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-300 font-semibold">
                  Gaps detected where Original speaks loudly while Fan-Dub is silent (auto-filled from Original).
                </span>
                {missingGaps.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyTimestamps}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-black flex items-center gap-1 cursor-pointer"
                  >
                    {copiedTimestamps ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedTimestamps ? 'Copied!' : '📋 Copy Timestamps'}</span>
                  </button>
                )}
              </div>
              {missingGaps.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No missing dialogue gaps scanned yet. Click Auto-Align + Scan above.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {missingGaps.map((g) => (
                    <div
                      key={g.id}
                      className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={g.enabled}
                          onChange={() =>
                            setMissingGaps((prev) =>
                              prev.map((x) => (x.id === g.id ? { ...x, enabled: !x.enabled } : x))
                            )
                          }
                          className="accent-amber-400 cursor-pointer"
                        />
                        <div className="tabular-nums">
                          <span className="font-black text-amber-300">
                            {formatTimestamp(g.startSec)} → {formatTimestamp(g.endSec)}
                          </span>
                          <span className="text-zinc-400 ml-2">
                            ({g.durationSec.toFixed(1)}s · Orig {g.origPeakDb} dB / Dub {g.dubAvgDb} dB)
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setMissingGaps((prev) =>
                              prev.map((x) =>
                                x.id === g.id
                                  ? {
                                      ...x,
                                      startSec: Math.max(0, Number((x.startSec - 0.2).toFixed(2))),
                                      durationSec: Number((x.endSec - Math.max(0, x.startSec - 0.2)).toFixed(2)),
                                    }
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
                                  ? {
                                      ...x,
                                      endSec: Number((x.endSec + 0.2).toFixed(2)),
                                      durationSec: Number((x.endSec + 0.2 - x.startSec).toFixed(2)),
                                    }
                                  : x
                              )
                            )
                          }
                          className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold cursor-pointer"
                        >
                          +0.2s
                        </button>
                        <button
                          type="button"
                          onClick={() => void playAuditionRange(Math.max(0, g.startSec - 0.5), g.endSec + 0.5, 'original', `Original ${formatTimestamp(g.startSec, false)}`)}
                          className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-black cursor-pointer"
                        >
                          ▶ Orig
                        </button>
                        <button
                          type="button"
                          onClick={() => void playAuditionRange(Math.max(0, g.startSec - 0.5), g.endSec + 0.5, 'raw_dub', `Dubbed ${formatTimestamp(g.startSec, false)}`)}
                          className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-black cursor-pointer"
                        >
                          ▶ Dub
                        </button>
                        <button
                          type="button"
                          onClick={() => void playAuditionRange(Math.max(0, g.startSec - 0.5), g.endSec + 0.5, 'fixed', `Fixed ${formatTimestamp(g.startSec, false)}`)}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-black cursor-pointer"
                        >
                          ✨ Fixed
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Original Songs / OST Tab */}
          {inspectorTab === 'songs' && (
            <>
              <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-400/25 flex flex-wrap items-center gap-2 text-[11px]">
                <Music className="w-4 h-4 text-purple-300 shrink-0" />
                <input
                  type="text"
                  value={manualSongStart}
                  onChange={(e) => setManualSongStart(e.target.value)}
                  placeholder="MM:SS"
                  className="w-16 px-2 py-1 rounded bg-black/50 border border-white/15 text-white tabular-nums outline-none"
                />
                <span className="text-zinc-400">→</span>
                <input
                  type="text"
                  value={manualSongEnd}
                  onChange={(e) => setManualSongEnd(e.target.value)}
                  placeholder="MM:SS"
                  className="w-16 px-2 py-1 rounded bg-black/50 border border-white/15 text-white tabular-nums outline-none"
                />
                <input
                  type="text"
                  value={manualSongLabel}
                  onChange={(e) => setManualSongLabel(e.target.value)}
                  placeholder="Song label (optional)"
                  className="flex-1 min-w-[110px] px-2 py-1 rounded bg-black/50 border border-white/15 text-white outline-none"
                />
                <select
                  value={manualSongMode}
                  onChange={(e) => setManualSongMode(e.target.value as SongPreserveMode)}
                  className="px-2 py-1 rounded bg-black/60 border border-white/15 text-white outline-none"
                >
                  <option value="pure_original">Pure Original Song</option>
                  <option value="duck_and_blend">Song + Dub Dialogue</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddManualSongZone}
                  className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black cursor-pointer"
                >
                  + Add Song
                </button>
              </div>

              {songZones.length === 0 ? (
                <p className="text-xs text-zinc-500 py-5 text-center">
                  No song/OST zones detected yet. Run analysis or add a custom MM:SS range above.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {songZones.map((z) => (
                    <div
                      key={z.id}
                      className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={z.enabled}
                          onChange={() =>
                            setSongZones((prev) =>
                              prev.map((x) => (x.id === z.id ? { ...x, enabled: !x.enabled } : x))
                            )
                          }
                          className="accent-purple-400 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="font-black text-purple-200 block truncate">{z.label}</span>
                          <span className="text-[10px] text-zinc-400 tabular-nums">
                            {formatTimestamp(z.startSec)} → {formatTimestamp(z.endSec)} ({z.durationSec.toFixed(1)}s)
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={z.mode}
                          onChange={(e) =>
                            setSongZones((prev) =>
                              prev.map((x) =>
                                x.id === z.id ? { ...x, mode: e.target.value as SongPreserveMode } : x
                              )
                            )
                          }
                          className="px-2 py-1 rounded bg-purple-950/60 border border-purple-400/35 text-[10px] font-bold text-purple-100 outline-none"
                        >
                          <option value="pure_original">🎵 Pure Original Song</option>
                          <option value="duck_and_blend">🎤 Song + Dub Dialogue (-8dB Duck)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            void playAuditionRange(z.startSec, Math.min(z.endSec, z.startSec + 18), 'fixed', z.label, z.mode)
                          }
                          className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-black cursor-pointer flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSongZones((prev) => prev.filter((x) => x.id !== z.id))}
                          className="p-1 rounded bg-red-500/20 text-red-200 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Crackle Repairs Tab */}
          {inspectorTab === 'crackle' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/25">
                  <span className="text-zinc-400 block text-[10px]">De-Click Spikes Fixed</span>
                  <span className="text-lg font-black text-sky-300 tabular-nums">{totalCrackleFixes}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25">
                  <span className="text-zinc-400 block text-[10px]">Flat Clips Reconstructed</span>
                  <span className="text-lg font-black text-amber-300 tabular-nums">{totalClipFixes}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
                  <span className="text-zinc-400 block text-[10px]">Vocal Polish Chain</span>
                  <span className="text-xs font-black text-emerald-300 mt-1 block">85Hz HPF · 6.5kHz · -16dB</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/10">
                  <span className="text-zinc-400 block text-[10px]">Strength</span>
                  <span className="text-xs font-black text-white uppercase mt-1 block">{options.repairStrength}</span>
                </div>
              </div>

              {crackleEvents.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  No crackle/clip events logged yet. Run Smart Analysis with Crackle Repair ON.
                </p>
              ) : (
                <div className="space-y-1">
                  {crackleEvents.slice(0, 60).map((ev) => (
                    <div
                      key={ev.id}
                      className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10.5px]"
                    >
                      <div className="flex items-center gap-2 tabular-nums">
                        <Wrench className="w-3 h-3 text-sky-400 shrink-0" />
                        <span className="font-black text-white">{formatTimestamp(ev.timeSec)}</span>
                        <span className="text-sky-300 uppercase text-[9.5px] font-bold">{ev.kind}</span>
                        <span className="text-zinc-400 truncate max-w-[140px]">{ev.clipName}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void playAuditionRange(Math.max(0, ev.timeSec - 1.5), ev.timeSec + 2.5, 'raw_dub', `Before @ ${formatTimestamp(ev.timeSec)}`)}
                          className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 font-bold cursor-pointer"
                        >
                          Before
                        </button>
                        <button
                          type="button"
                          onClick={() => void playAuditionRange(Math.max(0, ev.timeSec - 1.5), ev.timeSec + 2.5, 'fixed', `After @ ${formatTimestamp(ev.timeSec)}`)}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-bold cursor-pointer"
                        >
                          After
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Part Clips Timing Tab */}
          {inspectorTab === 'clips' && (
            <div className="space-y-2">
              {dubClips.length === 0 ? (
                <p className="text-xs text-zinc-500 py-5 text-center">Add fan-dub clips above to nudge timing or trim edges.</p>
              ) : (
                dubClips.map((clip, idx) => (
                  <div
                    key={clip.id}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-black text-rose-300">Part {idx + 1}:</span>{' '}
                        <span className="font-bold text-white">{clip.name}</span>
                        <span className="text-emerald-300 font-bold ml-2 tabular-nums">
                          @ {formatTimestamp(clip.alignedStartSec)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDubClips((prev) =>
                            prev.map((c) => (c.id === clip.id ? { ...c, manualLocked: !c.manualLocked } : c))
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                          clip.manualLocked ? 'bg-amber-500/20 text-amber-200' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {clip.manualLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        <span>{clip.manualLocked ? 'Locked' : 'Auto'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span className="text-[10px] text-zinc-400">Nudge:</span>
                      {[-1, -0.25, -0.05, 0.05, 0.25, 1].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleNudgeClip(clip.id, d)}
                          className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-black cursor-pointer"
                        >
                          {d > 0 ? `+${d >= 1 ? '1s' : `${d * 1000}ms`}` : `${d <= -1 ? '-1s' : `${d * 1000}ms`}`}
                        </button>
                      ))}
                      <span className="text-[10px] text-zinc-400 ml-2">Trim Start(s):</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={clip.durationSec}
                        value={clip.trimStartSec}
                        onChange={(e) => handleUpdateClipTrim(clip.id, 'trimStartSec', Number(e.target.value))}
                        className="w-16 px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-[10px] text-white"
                      />
                      <span className="text-[10px] text-zinc-400">End(s):</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={clip.durationSec}
                        value={clip.trimEndSec}
                        onChange={(e) => handleUpdateClipTrim(clip.id, 'trimEndSec', Number(e.target.value))}
                        className="w-16 px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-[10px] text-white"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6. Step 5 — Master Export Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#0e1420] via-[#1a0b15] to-[#0e1420] border border-[#ff1e56]/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-[#ff1e56]" />
              <span>Master Export (.WAV 16-bit PCM)</span>
            </h4>
            <p className="text-[10.5px] text-zinc-400">
              Exact Original duration • Auto-Gain volume match • Equal-power crossfades • Soft true-peak limiter (-1.0 dB)
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy || !originalTrack || dubClips.length === 0}
            onClick={handleRenderMaster}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-amber-500 hover:brightness-110 text-white text-xs font-black shadow-[0_0_24px_rgba(255,30,86,0.45)] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>🎬 Render &amp; Download Complete Master Audio (.WAV)</span>
          </button>
        </div>

        {masterOutput && (
          <div className="p-3 rounded-xl bg-black/55 border border-emerald-400/35 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-emerald-300 truncate">{masterOutput.filename}</span>
              <span className="text-zinc-300 font-bold tabular-nums">
                {formatTimestamp(masterOutput.durationSec, false)} · {masterOutput.sizeMB} MB
              </span>
            </div>
            <audio controls src={masterOutput.url} className="w-full h-9" />
            <a
              href={masterOutput.url}
              download={masterOutput.filename}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {masterOutput.filename}</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceStudioModal;
