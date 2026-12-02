import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Film,
  FlipHorizontal2,
  Layers,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  Wand2,
} from 'lucide-react';
import { DramaItem } from '../types/drama';
import {
  AspectRatioPreset,
  DEFAULT_VIDEO_EDIT_PROFILE,
  LutPreset,
  VIDEO_EDITS_UPDATED_EVENT,
  VideoEditProfile,
  VideoTextOverlayLayer,
  WatermarkMaskBox,
  buildVideoEditCssFilter,
  buildVideoTransformStyle,
  deleteVideoEditForItem,
  loadAllVideoEdits,
  paintDelogoOverlay,
  saveVideoEditForItem,
} from '../services/videoEditsService';

interface AsiaFlixEditsStudioProps {
  dramas: DramaItem[];
  preselectedDramaId?: string;
  onSaved?: () => void;
}

interface EditableTargetOption {
  itemId: string;
  label: string;
  group: 'Series & Episodes' | 'Movies' | 'AsiaFlix Music' | 'Clips & Reels';
  title: string;
  previewImageUrl: string;
  previewVideoUrl: string;
}

const SPEED_CURVE_PRESETS = [0.25, 0.5, 1.0, 1.5, 2.0, 4.0] as const;

function playEditsStudioChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.36);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.4);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {}
}

function isPlayableUrl(url?: string): boolean {
  if (!url) return false;
  const u = url.trim();
  return /^(https?:\/\/|\/|blob:)/i.test(u);
}

export const AsiaFlixEditsStudio: React.FC<AsiaFlixEditsStudioProps> = ({
  dramas,
  preselectedDramaId,
  onSaved,
}) => {
  const [showSplash, setShowSplash] = useState<boolean>(true);
  useEffect(() => {
    playEditsStudioChime();
    const timer = window.setTimeout(() => setShowSplash(false), 1800);
    return () => window.clearTimeout(timer);
  }, []);

  const [savedEditsMap, setSavedEditsMap] = useState<Record<string, VideoEditProfile>>(() =>
    loadAllVideoEdits()
  );

  useEffect(() => {
    const sync = () => setSavedEditsMap(loadAllVideoEdits());
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
  }, []);

  // Strictly playable targets ONLY (exclude Coming Soon and items with empty stream URLs)
  const targetOptions = useMemo<EditableTargetOption[]>(() => {
    const list: EditableTargetOption[] = [];
    for (const d of dramas) {
      if (d.status === 'Coming Soon') continue;
      const posterImg = d.heroBanner2 || d.heroBanner || d.backdrop || d.thumbnailUrl || d.poster;

      const movieUrl = d.movieStreamLink || d.movieFanDubStreamLink || d.movieEngSubStreamLink || '';
      const playableEpisodes = (d.episodes || []).filter((ep) =>
        isPlayableUrl(ep.streamLink || ep.hindiFanDubStreamLink || ep.engSubStreamLink)
      );
      const firstPlayableStream =
        movieUrl ||
        playableEpisodes[0]?.streamLink ||
        playableEpisodes[0]?.hindiFanDubStreamLink ||
        playableEpisodes[0]?.engSubStreamLink ||
        '';

      if (isPlayableUrl(firstPlayableStream)) {
        list.push({
          itemId: `${d.id}::all`,
          label: `${d.title} — Master Profile (${playableEpisodes.length || 1} Ready)`,
          group: 'Series & Episodes',
          title: `${d.title} (All)`,
          previewImageUrl: posterImg,
          previewVideoUrl: firstPlayableStream,
        });
      }

      if ((d.isMovie || movieUrl) && isPlayableUrl(movieUrl)) {
        list.push({
          itemId: `${d.id}::movie`,
          label: `${d.title} — Full Movie`,
          group: 'Movies',
          title: `${d.title} • Full Movie`,
          previewImageUrl: posterImg,
          previewVideoUrl: movieUrl,
        });
      }

      for (const ep of playableEpisodes) {
        const epMatch = String(ep.episodeNumber).match(/(\d+)/);
        const epNum = epMatch ? parseInt(epMatch[1], 10) : 1;
        const epUrl = (ep.streamLink || ep.hindiFanDubStreamLink || ep.engSubStreamLink || '').trim();
        if (!isPlayableUrl(epUrl)) continue;
        list.push({
          itemId: `${d.id}::ep${epNum}`,
          label: `${d.title} — Episode ${epNum}`,
          group: 'Series & Episodes',
          title: `${d.title} • Ep ${epNum}`,
          previewImageUrl: ep.thumbnailUrl || d.episodeThumbnails?.[epNum] || posterImg,
          previewVideoUrl: epUrl,
        });
      }

      if (Array.isArray(d.musicVideos)) {
        for (const mv of d.musicVideos) {
          if (!isPlayableUrl(mv.streamUrl)) continue;
          list.push({
            itemId: `afm::${mv.id}`,
            label: `${mv.songTitle} (${d.title}) — Music OST`,
            group: 'AsiaFlix Music',
            title: `${mv.songTitle} • ${d.title}`,
            previewImageUrl: mv.thumbnailUrl || posterImg,
            previewVideoUrl: mv.streamUrl,
          });
        }
      }

      if (Array.isArray(d.clips)) {
        for (const clip of d.clips) {
          if (!isPlayableUrl(clip.streamUrl)) continue;
          list.push({
            itemId: `clip::${clip.id}`,
            label: `${clip.title || d.title} — Clip / Reel`,
            group: 'Clips & Reels',
            title: `${clip.title || d.title} • Clip`,
            previewImageUrl: clip.thumbnailUrl || clip.backdrop || posterImg,
            previewVideoUrl: clip.streamUrl,
          });
        }
      }
    }
    return list;
  }, [dramas]);

  const initialOptionId = useMemo(() => {
    if (preselectedDramaId) {
      const match = targetOptions.find((o) => o.itemId.startsWith(`${preselectedDramaId}::`));
      if (match) return match.itemId;
    }
    return targetOptions[0]?.itemId || '';
  }, [preselectedDramaId, targetOptions]);

  const [selectedItemId, setSelectedItemId] = useState<string>(initialOptionId);
  const [searchTerm, setSearchTerm] = useState('');
  const [useVideoPreview, setUseVideoPreview] = useState(true);
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [timelineTime, setTimelineTime] = useState(0);
  const [timelineDuration, setTimelineDuration] = useState(120);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const selectedOption = useMemo(
    () => targetOptions.find((o) => o.itemId === selectedItemId) || targetOptions[0] || null,
    [selectedItemId, targetOptions]
  );

  const [draft, setDraft] = useState<VideoEditProfile>(() => {
    const existing = selectedItemId ? savedEditsMap[selectedItemId] : undefined;
    return (
      existing
        ? { ...DEFAULT_VIDEO_EDIT_PROFILE, ...existing }
        : {
            ...DEFAULT_VIDEO_EDIT_PROFILE,
            itemId: selectedItemId || 'default::all',
            itemTitle: selectedOption?.title || '',
            updatedAt: Date.now(),
          }
    );
  });

  useEffect(() => {
    if ((!selectedItemId || !targetOptions.some((o) => o.itemId === selectedItemId)) && targetOptions.length > 0) {
      setSelectedItemId(targetOptions[0].itemId);
    }
  }, [selectedItemId, targetOptions]);

  useEffect(() => {
    if (!selectedItemId) return;
    const existing = savedEditsMap[selectedItemId];
    setDraft(
      existing
        ? { ...DEFAULT_VIDEO_EDIT_PROFILE, ...existing }
        : {
            ...DEFAULT_VIDEO_EDIT_PROFILE,
            itemId: selectedItemId,
            itemTitle: selectedOption?.title || '',
            updatedAt: Date.now(),
          }
    );
    setSelectedMaskId(existing?.watermarkRemovalMasks?.[0]?.id || null);
    setSelectedTextId(existing?.textLayers?.[0]?.id || null);
    setTimelineTime(0);
  }, [selectedItemId, selectedOption?.title]);

  const stageRef = useRef<HTMLDivElement>(null);
  const previewImgRef = useRef<HTMLImageElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement>(null);

  // Immediately reload active video stream and apply speed curve whenever target or speed changes
  useEffect(() => {
    const vid = previewVideoRef.current;
    if (!vid || !selectedOption?.previewVideoUrl) return;
    try {
      vid.pause();
      vid.src = selectedOption.previewVideoUrl;
      vid.load();
      vid.playbackRate = draft.speedRate || 1;
      if (useVideoPreview && isPlayingPreview) {
        vid.play().catch(() => {});
      }
    } catch {}
  }, [selectedOption?.previewVideoUrl, useVideoPreview]);

  useEffect(() => {
    if (previewVideoRef.current) {
      previewVideoRef.current.playbackRate = Math.max(0.25, Math.min(4.0, draft.speedRate || 1));
    }
  }, [draft.speedRate]);

  // Continuous delogo canvas preview
  useEffect(() => {
    let rafId = 0;
    const renderFrame = () => {
      const canvas = delogoCanvasRef.current;
      const stage = stageRef.current;
      const mediaEl =
        useVideoPreview && previewVideoRef.current
          ? previewVideoRef.current
          : previewImgRef.current;
      if (canvas && stage) {
        const w = stage.clientWidth || 640;
        const h = stage.clientHeight || 360;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        paintDelogoOverlay(canvas, mediaEl, draft.watermarkRemovalMasks);
      }
      if (useVideoPreview) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    const timer = window.setInterval(renderFrame, 350);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearInterval(timer);
    };
  }, [
    draft.watermarkRemovalMasks,
    draft.zoom,
    draft.panX,
    draft.panY,
    draft.rotateDeg,
    draft.flipH,
    draft.lutPreset,
    draft.brightness,
    draft.contrast,
    draft.saturation,
    draft.warmth,
    useVideoPreview,
    selectedOption?.previewImageUrl,
    selectedOption?.previewVideoUrl,
  ]);

  // Interactive Pointer Dragging for Mask Boxes inside Stage
  const dragStateRef = useRef<{
    maskId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;

    setDraft((prev) => ({
      ...prev,
      watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m) => {
        if (m.id !== drag.maskId) return m;
        if (drag.mode === 'move') {
          return {
            ...m,
            xPct: Math.max(0, Math.min(100 - m.wPct, Number((drag.origX + dxPct).toFixed(1)))),
            yPct: Math.max(0, Math.min(100 - m.hPct, Number((drag.origY + dyPct).toFixed(1)))),
          };
        }
        return {
          ...m,
          wPct: Math.max(4, Math.min(60 - m.xPct, Number((drag.origW + dxPct).toFixed(1)))),
          hPct: Math.max(4, Math.min(50 - m.yPct, Number((drag.origH + dyPct).toFixed(1)))),
        };
      }),
    }));
  };

  const handleStagePointerUp = () => {
    dragStateRef.current = null;
  };

  const addWatermarkMaskPreset = (
    label: string,
    xPct: number,
    yPct: number,
    wPct = 18,
    hPct = 9
  ) => {
    const newBox: WatermarkMaskBox = {
      id: `mask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      xPct,
      yPct,
      wPct,
      hPct,
      feather: 10,
      mode: 'inpaint',
    };
    setDraft((prev) => ({
      ...prev,
      watermarkRemovalMasks: [...prev.watermarkRemovalMasks, newBox],
    }));
    setSelectedMaskId(newBox.id);
  };

  const addTextOverlayLayer = () => {
    const newLayer: VideoTextOverlayLayer = {
      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text: 'AsiaFlix Prime Exclusive',
      xPct: 50,
      yPct: 16,
      color: '#ffffff',
      fontStyle: 'cinema',
      motion: 'fade',
    };
    setDraft((p) => ({ ...p, textLayers: [...(p.textLayers || []), newLayer] }));
    setSelectedTextId(newLayer.id);
  };

  const seekTimelineTo = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(timelineDuration || 120, nextSec));
    setTimelineTime(clamped);
    if (previewVideoRef.current) {
      try {
        previewVideoRef.current.currentTime = clamped;
      } catch {}
    }
  };

  const togglePlayPreview = () => {
    const vid = previewVideoRef.current;
    if (!vid) {
      setUseVideoPreview(true);
      setIsPlayingPreview(true);
      return;
    }
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPlayingPreview(true);
    } else {
      vid.pause();
      setIsPlayingPreview(false);
    }
  };

  const filteredOptions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return targetOptions;
    return targetOptions.filter(
      (o) => o.label.toLowerCase().includes(q) || o.itemId.toLowerCase().includes(q)
    );
  }, [searchTerm, targetOptions]);

  const savedProfilesList = useMemo(() => Object.values(savedEditsMap), [savedEditsMap]);

  const cssFilter = buildVideoEditCssFilter(draft);
  const transformStyle = buildVideoTransformStyle(draft);

  const stageAspectClass =
    draft.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[340px] mx-auto'
      : draft.aspectRatio === '21:9'
      ? 'aspect-[21/9]'
      : draft.aspectRatio === '4:3'
      ? 'aspect-[4/3] max-h-[320px] mx-auto'
      : draft.aspectRatio === '1:1'
      ? 'aspect-square max-h-[320px] mx-auto'
      : 'aspect-video';

  const brandPositionClass =
    draft.brandWatermarkCorner === 'top-left'
      ? 'top-3 left-3'
      : draft.brandWatermarkCorner === 'bottom-right'
      ? 'bottom-3 right-3'
      : draft.brandWatermarkCorner === 'bottom-left'
      ? 'bottom-3 left-3'
      : 'top-3 right-3';

  const brandSizeClass =
    draft.brandWatermarkSize === 'lg'
      ? 'h-8'
      : draft.brandWatermarkSize === 'sm'
      ? 'h-4'
      : 'h-6';

  const handleSaveProfile = () => {
    if (!selectedOption) return;
    const nextMap = saveVideoEditForItem({
      ...draft,
      itemId: selectedOption.itemId,
      itemTitle: selectedOption.title,
      updatedAt: Date.now(),
    });
    setSavedEditsMap(nextMap);
    setStatusToast(`✅ Saved & Applied Live Edits for "${selectedOption.title}"!`);
    window.setTimeout(() => setStatusToast(null), 3200);
    onSaved?.();
  };

  const handleDeleteProfile = () => {
    if (!selectedOption) return;
    const nextMap = deleteVideoEditForItem(selectedOption.itemId);
    setSavedEditsMap(nextMap);
    setDraft({
      ...DEFAULT_VIDEO_EDIT_PROFILE,
      itemId: selectedOption.itemId,
      itemTitle: selectedOption.title,
      updatedAt: Date.now(),
    });
    setSelectedMaskId(null);
    setSelectedTextId(null);
    setStatusToast(`🗑️ Reset edit profile for "${selectedOption.title}".`);
    window.setTimeout(() => setStatusToast(null), 2600);
    onSaved?.();
  };

  const selectedMask =
    draft.watermarkRemovalMasks.find((m) => m.id === selectedMaskId) ||
    draft.watermarkRemovalMasks[0] ||
    null;

  const selectedTextLayer =
    (draft.textLayers || []).find((t) => t.id === selectedTextId) ||
    draft.textLayers?.[0] ||
    null;

  return (
    <div className="relative space-y-4">
      <style>{`
        @keyframes afEditsBladeSpin {
          0% { transform: rotateX(55deg) rotateZ(0deg); }
          100% { transform: rotateX(55deg) rotateZ(360deg); }
        }
        @keyframes afWaveformPulse {
          0%, 100% { transform: scaleY(0.35); opacity: 0.6; }
          50% { transform: scaleY(1); opacity: 1; }
        }
      `}</style>

      {/* Dedicated 1.8s CapCut / Canva Pro Launch Splash */}
      {showSplash && (
        <div className="fixed inset-0 z-[260] bg-[#07070c] flex flex-col items-center justify-center p-6 text-center select-none animate-fade-in">
          <div className="relative w-28 h-28 flex items-center justify-center mb-5" style={{ perspective: '600px' }}>
            <div
              style={{ animation: 'afEditsBladeSpin 1.6s linear infinite' }}
              className="absolute inset-0 rounded-full border-2 border-[#ff1e56] shadow-[0_0_30px_rgba(229,9,20,0.65)]"
            />
            <div
              style={{ animation: 'afEditsBladeSpin 1.2s linear infinite reverse' }}
              className="absolute inset-2 rounded-full border-2 border-dashed border-[#00f2fe]/80"
            />
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center shadow-[0_0_28px_rgba(255,30,86,0.7)]">
              <Scissors className="w-7 h-7 text-white" />
            </div>
          </div>
          <div className="flex items-end gap-1 h-6 mb-3">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((bar) => (
              <span
                key={bar}
                style={{
                  animation: `afWaveformPulse 0.7s ease-in-out ${bar * 0.08}s infinite`,
                }}
                className="w-1.5 h-full rounded-full bg-gradient-to-t from-[#e50914] via-[#ff1e56] to-[#00f2fe]"
              />
            ))}
          </div>
          <p className="text-xs sm:text-sm font-black uppercase tracking-[0.26em] text-white">
            ASIAFLIX EDITS PRO
          </p>
          <p className="text-[10px] font-bold tracking-[0.22em] text-amber-300 mt-1">
            NON-LINEAR VIDEO ENGINE • INITIALIZING TIMELINE
          </p>
        </div>
      )}

      {/* Studio Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#e50914]/20 via-[#ff1e56]/10 to-[#ff7a00]/15 border border-[#ff1e56]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-[#ff1e56]" />
            <span>🎬 AsiaFlix Edits Pro — CapCut / Canva Studio</span>
          </h4>
          <p className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">
            Multi-Track Timeline Scrubber, Split/Trim, Speed Curve (0.25x–4x), Rotate/Flip, Edge Crop, AI Delogo Inpaint, Custom Text Overlays &amp; LUT Color Grading.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDeleteProfile}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-red-600/30 border border-white/15 text-[11px] font-bold text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Edit</span>
          </button>
          <button
            type="button"
            onClick={handleSaveProfile}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-xs font-black shadow-[0_0_20px_rgba(229,9,20,0.45)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>💾 Save &amp; Apply to Live App</span>
          </button>
        </div>
      </div>

      {statusToast && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusToast}</span>
        </div>
      )}

      {/* Playable-Only Target Selector */}
      <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Filter Playable Item
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search playable Ep, Movie, OST, Reel..."
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-[#ff1e56]"
            />
          </div>

          <div className="sm:col-span-7">
            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Select Playable Stream ({filteredOptions.length} live targets)
            </label>
            <select
              value={selectedOption?.itemId || ''}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#07070c] border border-white/15 text-xs font-bold text-white outline-none focus:border-[#ff1e56]"
            >
              {(['Series & Episodes', 'Movies', 'AsiaFlix Music', 'Clips & Reels'] as const).map(
                (grp) => {
                  const items = filteredOptions.filter((o) => o.group === grp);
                  if (items.length === 0) return null;
                  return (
                    <optgroup key={grp} label={grp}>
                      {items.map((o) => (
                        <option key={o.itemId} value={o.itemId}>
                          {savedEditsMap[o.itemId] ? `★ ${o.label}` : o.label}
                        </option>
                      ))}
                    </optgroup>
                  );
                }
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Interactive Live Preview Canvas + Timeline Scrubber */}
      {selectedOption ? (
        <div className="p-3.5 rounded-2xl bg-[#07070c] border border-white/10 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-white">
              <Sparkles className="w-4 h-4 text-[#ff7a00]" />
              <span>Studio Monitor — {selectedOption.title}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePlayPreview}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
              >
                {isPlayingPreview && useVideoPreview ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isPlayingPreview && useVideoPreview ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => setUseVideoPreview((v) => !v)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer ${
                  useVideoPreview
                    ? 'bg-[#ff1e56]/25 border-[#ff1e56]/60 text-white'
                    : 'bg-white/5 border-white/15 text-zinc-300'
                }`}
              >
                <span>{useVideoPreview ? 'Video Stream ON' : 'Poster Frame'}</span>
              </button>
            </div>
          </div>

          <div
            ref={stageRef}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerLeave={handleStagePointerUp}
            className={`relative w-full ${stageAspectClass} rounded-xl overflow-hidden bg-black border border-white/15 select-none touch-none`}
          >
            {useVideoPreview && selectedOption.previewVideoUrl ? (
              <video
                key={selectedOption.previewVideoUrl}
                ref={previewVideoRef}
                src={selectedOption.previewVideoUrl}
                muted
                loop
                autoPlay
                playsInline
                crossOrigin="anonymous"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setTimelineDuration(d);
                }}
                onTimeUpdate={(e) => {
                  setTimelineTime(e.currentTarget.currentTime || 0);
                }}
                style={{
                  filter: cssFilter || undefined,
                  transform: transformStyle.transform,
                  clipPath: transformStyle.clipPath,
                }}
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                ref={previewImgRef}
                src={selectedOption.previewImageUrl}
                alt={selectedOption.title}
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
                style={{
                  filter: cssFilter || undefined,
                  transform: transformStyle.transform,
                  clipPath: transformStyle.clipPath,
                }}
                className="w-full h-full object-cover"
              />
            )}

            {/* Vignette Grade */}
            {(draft.vignette || 0) > 0.02 && (
              <div
                className="pointer-events-none absolute inset-0 z-10"
                style={{
                  background: `radial-gradient(circle at center, transparent 48%, rgba(0,0,0,${Math.min(
                    0.85,
                    (draft.vignette || 0) * 0.85
                  )}) 100%)`,
                }}
              />
            )}

            {/* Canvas Delogo Inpaint Overlay */}
            <canvas
              ref={delogoCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            />

            {/* Custom Text / Lyric Overlay Layers */}
            {(draft.textLayers || []).map((layer) => (
              <div
                key={layer.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedTextId(layer.id);
                }}
                style={{
                  left: `${layer.xPct}%`,
                  top: `${layer.yPct}%`,
                  color: layer.color,
                  fontFamily:
                    layer.fontStyle === 'serif'
                      ? 'Georgia, serif'
                      : layer.fontStyle === 'cinema'
                      ? '"Cinzel", Georgia, serif'
                      : '"Plus Jakarta Sans", sans-serif',
                  textShadow:
                    layer.fontStyle === 'neon'
                      ? `0 0 12px ${layer.color}, 0 2px 6px rgba(0,0,0,0.9)`
                      : '0 2px 8px rgba(0,0,0,0.9)',
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 px-2 py-0.5 text-xs sm:text-sm font-black tracking-wide cursor-pointer whitespace-nowrap ${
                  layer.motion === 'pulse' ? 'animate-pulse' : ''
                } ${selectedTextId === layer.id ? 'ring-1 ring-[#ff7a00] rounded bg-black/30' : ''}`}
              >
                {layer.text}
              </div>
            ))}

            {/* Interactive Draggable Watermark Removal Boxes */}
            {draft.watermarkRemovalMasks.map((mask) => {
              const isSelected = selectedMask?.id === mask.id;
              return (
                <div
                  key={mask.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedMaskId(mask.id);
                    dragStateRef.current = {
                      maskId: mask.id,
                      mode: 'move',
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: mask.xPct,
                      origY: mask.yPct,
                      origW: mask.wPct,
                      origH: mask.hPct,
                    };
                  }}
                  style={{
                    left: `${mask.xPct}%`,
                    top: `${mask.yPct}%`,
                    width: `${mask.wPct}%`,
                    height: `${mask.hPct}%`,
                  }}
                  className={`absolute z-20 cursor-move rounded-md border-2 transition-colors ${
                    isSelected
                      ? 'border-[#ff1e56] bg-[#ff1e56]/15 shadow-[0_0_12px_rgba(255,30,86,0.6)]'
                      : 'border-[#ff7a00]/70 bg-black/20'
                  }`}
                >
                  <div className="px-1.5 py-0.5 text-[9px] font-black text-white bg-black/70 rounded-br inline-flex items-center gap-1">
                    <Move className="w-2.5 h-2.5 text-[#ff7a00]" />
                    <span>{mask.label || 'Mask'}</span>
                  </div>
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedMaskId(mask.id);
                      dragStateRef.current = {
                        maskId: mask.id,
                        mode: 'resize',
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: mask.xPct,
                        origY: mask.yPct,
                        origW: mask.wPct,
                        origH: mask.hPct,
                      };
                    }}
                    className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#ff7a00] border-2 border-white cursor-nwse-resize shadow"
                    title="Drag to resize mask"
                  />
                </div>
              );
            })}

            {/* Brand Watermark Corner Preview */}
            {draft.brandWatermarkCorner !== 'hidden' && (
              <div
                style={{ opacity: draft.brandWatermarkOpacity }}
                className={`pointer-events-none absolute z-30 ${brandPositionClass}`}
              >
                <img
                  src="/logo-watermark.png"
                  alt="AsiaFlix Brand Mark"
                  className={`${brandSizeClass} w-auto object-contain drop-shadow`}
                />
              </div>
            )}
          </div>

          {/* Multi-Track Interactive Timeline Scrubber Bar */}
          <div className="p-2.5 rounded-xl bg-[#10111a] border border-white/10 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <div className="flex items-center gap-1.5 font-mono text-zinc-200">
                <span className="px-1.5 py-0.5 rounded bg-[#ff1e56]/25 text-white font-black">
                  {timelineTime.toFixed(1)}s / {timelineDuration.toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={() => seekTimelineTo(timelineTime - 0.1)}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  -0.1s
                </button>
                <button
                  type="button"
                  onClick={() => seekTimelineTo(timelineTime + 0.1)}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  +0.1s
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, trimStartSec: Number(timelineTime.toFixed(1)) }))
                  }
                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold cursor-pointer"
                >
                  ✂️ Set Start ({draft.trimStartSec.toFixed(1)}s)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({ ...p, trimEndSec: Number(timelineTime.toFixed(1)) }))
                  }
                  className="px-2 py-0.5 rounded bg-red-500/20 border border-red-400/40 text-red-200 font-bold cursor-pointer"
                >
                  ✂️ Set End ({draft.trimEndSec > 0 ? `${draft.trimEndSec.toFixed(1)}s` : 'Full'})
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(1, timelineDuration)}
              step={0.1}
              value={Math.min(timelineTime, timelineDuration || 1)}
              onChange={(e) => seekTimelineTo(parseFloat(e.target.value))}
              className="w-full h-2 accent-[#ff1e56] cursor-pointer"
              aria-label="Timeline playhead scrubber"
            />
            <div className="flex items-center justify-between gap-1 text-[9.5px] text-zinc-400">
              <span>Speed Curve:</span>
              <div className="flex flex-wrap gap-1">
                {SPEED_CURVE_PRESETS.map((spd) => (
                  <button
                    key={`spd-${spd}`}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, speedRate: spd }))}
                    className={`px-2 py-0.5 rounded font-black border cursor-pointer ${
                      (draft.speedRate || 1) === spd
                        ? 'bg-[#e50914] border-[#ff1e56] text-white'
                        : 'bg-black/40 border-white/10 text-zinc-300'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-[#10111a] border border-white/10 text-center text-xs text-zinc-400">
          No playable series, movie, music track, or clip with a live stream URL was found in the catalog yet.
        </div>
      )}

      {/* Studio Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* 1. AI Watermark Removal (Delogo Mask Studio) */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-black text-white flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#ff1e56]" />
              <span>AI Delogo Inpaint Masks ({draft.watermarkRemovalMasks.length})</span>
            </h5>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Custom Logo Mask', 40, 40, 18, 10)}
              className="px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Box</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Top-Right Logo', 78, 3, 19, 9)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Top-Right
            </button>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Top-Left Logo', 3, 3, 19, 9)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Top-Left
            </button>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Bottom-Right Logo', 76, 86, 21, 10)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Bottom-Right
            </button>
          </div>

          {selectedMask ? (
            <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-300">{selectedMask.label || 'Active Mask'}</span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedMask.mode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m) =>
                          m.id === selectedMask.id
                            ? { ...m, mode: e.target.value as 'inpaint' | 'blur-blend' }
                            : m
                        ),
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-[#10111a] border border-white/15 text-[10px] text-white"
                  >
                    <option value="inpaint">Smart Color Inpaint</option>
                    <option value="blur-blend">Frosted Blur-Blend</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        watermarkRemovalMasks: prev.watermarkRemovalMasks.filter(
                          (m) => m.id !== selectedMask.id
                        ),
                      }));
                      setSelectedMaskId(null);
                    }}
                    className="p-1 rounded bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="text-[10px] text-zinc-400">
                  X: {selectedMask.xPct}%
                  <input
                    type="range"
                    min={0}
                    max={95}
                    value={selectedMask.xPct}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m) =>
                          m.id === selectedMask.id ? { ...m, xPct: Number(e.target.value) } : m
                        ),
                      }))
                    }
                    className="w-full accent-[#ff1e56]"
                  />
                </label>
                <label className="text-[10px] text-zinc-400">
                  Y: {selectedMask.yPct}%
                  <input
                    type="range"
                    min={0}
                    max={95}
                    value={selectedMask.yPct}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m) =>
                          m.id === selectedMask.id ? { ...m, yPct: Number(e.target.value) } : m
                        ),
                      }))
                    }
                    className="w-full accent-[#ff1e56]"
                  />
                </label>
                <label className="text-[10px] text-zinc-400">
                  Feather: {selectedMask.feather}px
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={selectedMask.feather}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m) =>
                          m.id === selectedMask.id ? { ...m, feather: Number(e.target.value) } : m
                        ),
                      }))
                    }
                    className="w-full accent-[#ff7a00]"
                  />
                </label>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">
              Drag any added box over a watermark on the live canvas above to patch it cleanly.
            </p>
          )}
        </div>

        {/* 2. Frame Aspect, Crop, Zoom, Pan, Rotate & Flip */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-xs font-black text-white flex items-center gap-1.5">
              <Crop className="w-3.5 h-3.5 text-[#ff7a00]" />
              <span>Aspect, Zoom, Rotate &amp; Edge Crop</span>
            </h5>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({ ...p, rotateDeg: (((p.rotateDeg || 0) + 90 + 180) % 360) - 180 }))
                }
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>+90°</span>
              </button>
              <button
                type="button"
                onClick={() => setDraft((p) => ({ ...p, flipH: !p.flipH }))}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                  draft.flipH
                    ? 'bg-[#ff1e56] border-white/30 text-white'
                    : 'bg-white/10 border-white/10 text-zinc-200'
                }`}
              >
                <FlipHorizontal2 className="w-3 h-3" />
                <span>Flip H</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['original', '16:9', '21:9', '9:16', '4:3', '1:1'] as AspectRatioPreset[]).map(
              (ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, aspectRatio: ratio }))}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                    draft.aspectRatio === ratio
                      ? 'bg-[#e50914] border-[#ff1e56] text-white'
                      : 'bg-black/40 border-white/10 text-zinc-300'
                  }`}
                >
                  {ratio}
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-zinc-400">
            <label>
              Zoom {draft.zoom.toFixed(2)}x
              <input
                type="range"
                min={1}
                max={3.0}
                step={0.05}
                value={draft.zoom}
                onChange={(e) => setDraft((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                className="w-full accent-[#ff1e56]"
              />
            </label>
            <label>
              Pan X {draft.panX}%
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={draft.panX}
                onChange={(e) => setDraft((p) => ({ ...p, panX: parseInt(e.target.value, 10) }))}
                className="w-full accent-[#ff7a00]"
              />
            </label>
            <label>
              Pan Y {draft.panY}%
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={draft.panY}
                onChange={(e) => setDraft((p) => ({ ...p, panY: parseInt(e.target.value, 10) }))}
                className="w-full accent-[#ff7a00]"
              />
            </label>
            <label>
              Rotate {draft.rotateDeg || 0}°
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={draft.rotateDeg || 0}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, rotateDeg: parseInt(e.target.value, 10) }))
                }
                className="w-full accent-[#ff1e56]"
              />
            </label>
          </div>

          <div className="grid grid-cols-4 gap-2 text-[10px] text-zinc-400">
            <label>
              Top {draft.cropTopPct}%
              <input
                type="range"
                min={0}
                max={25}
                value={draft.cropTopPct}
                onChange={(e) => setDraft((p) => ({ ...p, cropTopPct: Number(e.target.value) }))}
                className="w-full accent-[#e50914]"
              />
            </label>
            <label>
              Right {draft.cropRightPct}%
              <input
                type="range"
                min={0}
                max={25}
                value={draft.cropRightPct}
                onChange={(e) => setDraft((p) => ({ ...p, cropRightPct: Number(e.target.value) }))}
                className="w-full accent-[#e50914]"
              />
            </label>
            <label>
              Bottom {draft.cropBottomPct}%
              <input
                type="range"
                min={0}
                max={25}
                value={draft.cropBottomPct}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, cropBottomPct: Number(e.target.value) }))
                }
                className="w-full accent-[#e50914]"
              />
            </label>
            <label>
              Left {draft.cropLeftPct}%
              <input
                type="range"
                min={0}
                max={25}
                value={draft.cropLeftPct}
                onChange={(e) => setDraft((p) => ({ ...p, cropLeftPct: Number(e.target.value) }))}
                className="w-full accent-[#e50914]"
              />
            </label>
          </div>
        </div>

        {/* 3. Cinema LUTs, Warmth, Vignette & Text Overlay Layers */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <h5 className="text-xs font-black text-white flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#ff1e56]" />
            <span>Cinema LUT Color Grading &amp; Vignette</span>
          </h5>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['original', 'Original'],
                ['netflix_warm', 'Cinema Warm'],
                ['cyber_neon', 'Cyber Neon'],
                ['kdrama_soft', 'K-Drama Soft'],
              ] as Array<[LutPreset, string]>
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, lutPreset: preset }))}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                  draft.lutPreset === preset
                    ? 'bg-[#ff1e56] border-white/30 text-white'
                    : 'bg-black/40 border-white/10 text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px] text-zinc-400">
            <label>
              Bright {draft.brightness.toFixed(2)}
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.02}
                value={draft.brightness}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, brightness: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff1e56]"
              />
            </label>
            <label>
              Contrast {draft.contrast.toFixed(2)}
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.02}
                value={draft.contrast}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, contrast: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff1e56]"
              />
            </label>
            <label>
              Sat {draft.saturation.toFixed(2)}
              <input
                type="range"
                min={0.4}
                max={1.8}
                step={0.02}
                value={draft.saturation}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, saturation: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff7a00]"
              />
            </label>
            <label>
              Warmth {((draft.warmth || 0) * 100).toFixed(0)}
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.05}
                value={draft.warmth || 0}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, warmth: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff7a00]"
              />
            </label>
            <label>
              Vignette {Math.round((draft.vignette || 0) * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.vignette || 0}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, vignette: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#e50914]"
              />
            </label>
            <label>
              Sharp {Math.round(draft.sharpness * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.sharpness}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, sharpness: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff7a00]"
              />
            </label>
          </div>
        </div>

        {/* 4. Text Layers, Audio Boost, BGM Ducking & Watermark */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-xs font-black text-white flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#ff7a00]" />
              <span>Text Overlays, Audio &amp; Brand Mark</span>
            </h5>
            <button
              type="button"
              onClick={addTextOverlayLayer}
              className="px-2.5 py-1 rounded-lg bg-[#ff1e56] text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Text Layer</span>
            </button>
          </div>

          {selectedTextLayer && (
            <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 space-y-2 text-[10px]">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={selectedTextLayer.text}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      textLayers: (p.textLayers || []).map((t) =>
                        t.id === selectedTextLayer.id ? { ...t, text: e.target.value } : t
                      ),
                    }))
                  }
                  className="flex-1 px-2.5 py-1 rounded bg-[#10111a] border border-white/15 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({
                      ...p,
                      textLayers: (p.textLayers || []).filter((t) => t.id !== selectedTextLayer.id),
                    }));
                    setSelectedTextId(null);
                  }}
                  className="p-1.5 rounded bg-red-600/20 text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-zinc-400">
                <label>
                  X {selectedTextLayer.xPct}%
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={selectedTextLayer.xPct}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        textLayers: (p.textLayers || []).map((t) =>
                          t.id === selectedTextLayer.id ? { ...t, xPct: Number(e.target.value) } : t
                        ),
                      }))
                    }
                    className="w-full accent-[#ff1e56]"
                  />
                </label>
                <label>
                  Y {selectedTextLayer.yPct}%
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={selectedTextLayer.yPct}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        textLayers: (p.textLayers || []).map((t) =>
                          t.id === selectedTextLayer.id ? { ...t, yPct: Number(e.target.value) } : t
                        ),
                      }))
                    }
                    className="w-full accent-[#ff7a00]"
                  />
                </label>
                <select
                  value={selectedTextLayer.fontStyle}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      textLayers: (p.textLayers || []).map((t) =>
                        t.id === selectedTextLayer.id
                          ? { ...t, fontStyle: e.target.value as VideoTextOverlayLayer['fontStyle'] }
                          : t
                      ),
                    }))
                  }
                  className="px-1.5 py-1 rounded bg-[#10111a] border border-white/15 text-white self-end"
                >
                  <option value="cinema">Cinema Serif</option>
                  <option value="modern">Modern Bold</option>
                  <option value="serif">Editorial</option>
                  <option value="neon">Neon Glow</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-[10px] text-zinc-400">
            <label>
              Audio Boost {draft.audioGainBoost}%
              <input
                type="range"
                min={100}
                max={220}
                step={5}
                value={draft.audioGainBoost}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, audioGainBoost: Number(e.target.value) }))
                }
                className="w-full accent-[#e50914]"
              />
            </label>
            <label>
              BGM Duck {draft.bgmDucking ?? 24}%
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={draft.bgmDucking ?? 24}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, bgmDucking: Number(e.target.value) }))
                }
                className="w-full accent-[#ff1e56]"
              />
            </label>
            <label>
              Lip-Sync {draft.lipSyncOffsetSec > 0 ? '+' : ''}
              {draft.lipSyncOffsetSec.toFixed(1)}s
              <input
                type="range"
                min={-3}
                max={3}
                step={0.1}
                value={draft.lipSyncOffsetSec}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, lipSyncOffsetSec: parseFloat(e.target.value) }))
                }
                className="w-full accent-[#ff7a00]"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[10px] text-zinc-400 pt-1 border-t border-white/10">
            <label>
              Logo Corner
              <select
                value={draft.brandWatermarkCorner}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    brandWatermarkCorner: e.target.value as VideoEditProfile['brandWatermarkCorner'],
                  }))
                }
                className="w-full mt-1 px-2 py-1 rounded bg-black/50 border border-white/10 text-white text-[11px]"
              >
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="hidden">Hidden</option>
              </select>
            </label>
            <label>
              Logo Size
              <select
                value={draft.brandWatermarkSize}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    brandWatermarkSize: e.target.value as 'sm' | 'md' | 'lg',
                  }))
                }
                className="w-full mt-1 px-2 py-1 rounded bg-black/50 border border-white/10 text-white text-[11px]"
              >
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
              </select>
            </label>
            <label>
              Opacity {Math.round(draft.brandWatermarkOpacity * 100)}%
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={draft.brandWatermarkOpacity}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, brandWatermarkOpacity: parseFloat(e.target.value) }))
                }
                className="w-full mt-2 accent-[#ff1e56]"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Saved Edit Profiles Directory */}
      {savedProfilesList.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-white">
            <Layers className="w-3.5 h-3.5 text-[#ff7a00]" />
            <span>Saved Edit Profiles ({savedProfilesList.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {savedProfilesList.map((prof) => (
              <div
                key={prof.itemId}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setSelectedItemId(prof.itemId)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="font-bold text-white truncate">
                    {prof.itemTitle || prof.itemId}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {prof.aspectRatio} • {prof.speedRate || 1}x • {prof.watermarkRemovalMasks.length} masks
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextMap = deleteVideoEditForItem(prof.itemId);
                    setSavedEditsMap(nextMap);
                  }}
                  className="p-1.5 rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
