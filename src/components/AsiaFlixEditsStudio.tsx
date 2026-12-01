import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Film,
  Layers,
  Move,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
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
  previewVideoUrl?: string;
}

export const AsiaFlixEditsStudio: React.FC<AsiaFlixEditsStudioProps> = ({
  dramas,
  preselectedDramaId,
  onSaved,
}) => {
  const [savedEditsMap, setSavedEditsMap] = useState<Record<string, VideoEditProfile>>(() =>
    loadAllVideoEdits()
  );

  useEffect(() => {
    const sync = () => setSavedEditsMap(loadAllVideoEdits());
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
  }, []);

  const targetOptions = useMemo<EditableTargetOption[]>(() => {
    const list: EditableTargetOption[] = [];
    for (const d of dramas) {
      const posterImg = d.heroBanner2 || d.heroBanner || d.backdrop || d.thumbnailUrl || d.poster;
      const firstStream =
        d.movieStreamLink ||
        d.movieFanDubStreamLink ||
        d.movieEngSubStreamLink ||
        d.episodes?.[0]?.streamLink ||
        d.episodes?.[0]?.hindiFanDubStreamLink ||
        d.episodes?.[0]?.engSubStreamLink ||
        '';

      list.push({
        itemId: `${d.id}::all`,
        label: `${d.title} — All Episodes / Master Profile`,
        group: 'Series & Episodes',
        title: `${d.title} (All)`,
        previewImageUrl: posterImg,
        previewVideoUrl: firstStream || undefined,
      });

      if (d.isMovie || d.movieStreamLink || d.movieFanDubStreamLink || d.movieEngSubStreamLink) {
        list.push({
          itemId: `${d.id}::movie`,
          label: `${d.title} — Full Movie`,
          group: 'Movies',
          title: `${d.title} • Full Movie`,
          previewImageUrl: posterImg,
          previewVideoUrl:
            d.movieStreamLink || d.movieFanDubStreamLink || d.movieEngSubStreamLink || undefined,
        });
      }

      if (Array.isArray(d.episodes)) {
        for (const ep of d.episodes) {
          const epMatch = String(ep.episodeNumber).match(/(\d+)/);
          const epNum = epMatch ? parseInt(epMatch[1], 10) : 1;
          const epUrl = ep.streamLink || ep.hindiFanDubStreamLink || ep.engSubStreamLink || '';
          list.push({
            itemId: `${d.id}::ep${epNum}`,
            label: `${d.title} — Episode ${epNum}`,
            group: 'Series & Episodes',
            title: `${d.title} • Ep ${epNum}`,
            previewImageUrl: ep.thumbnailUrl || d.episodeThumbnails?.[epNum] || posterImg,
            previewVideoUrl: epUrl || undefined,
          });
        }
      }

      if (Array.isArray(d.musicVideos)) {
        for (const mv of d.musicVideos) {
          list.push({
            itemId: `afm::${mv.id}`,
            label: `${mv.songTitle} (${d.title}) — Music OST`,
            group: 'AsiaFlix Music',
            title: `${mv.songTitle} • ${d.title}`,
            previewImageUrl: mv.thumbnailUrl || posterImg,
            previewVideoUrl: mv.streamUrl || undefined,
          });
        }
      }

      if (Array.isArray(d.clips)) {
        for (const clip of d.clips) {
          list.push({
            itemId: `clip::${clip.id}`,
            label: `${clip.title || d.title} — Clip / Reel`,
            group: 'Clips & Reels',
            title: `${clip.title || d.title} • Clip`,
            previewImageUrl: clip.thumbnailUrl || clip.backdrop || posterImg,
            previewVideoUrl: clip.streamUrl || undefined,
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
  const [useVideoPreview, setUseVideoPreview] = useState(false);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const selectedOption = useMemo(
    () => targetOptions.find((o) => o.itemId === selectedItemId) || targetOptions[0] || null,
    [selectedItemId, targetOptions]
  );

  const [draft, setDraft] = useState<VideoEditProfile>(() => {
    const existing = selectedItemId ? savedEditsMap[selectedItemId] : undefined;
    return (
      existing || {
        ...DEFAULT_VIDEO_EDIT_PROFILE,
        itemId: selectedItemId || 'default::all',
        itemTitle: selectedOption?.title || '',
        updatedAt: Date.now(),
      }
    );
  });

  useEffect(() => {
    if (!selectedItemId && targetOptions.length > 0) {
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
  }, [selectedItemId, selectedOption?.title]);

  const stageRef = useRef<HTMLDivElement>(null);
  const previewImgRef = useRef<HTMLImageElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement>(null);

  // Sync canvas delogo preview continuously when video plays or sliders move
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
    draft.lutPreset,
    draft.brightness,
    draft.contrast,
    draft.saturation,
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
    setStatusToast(`✅ Saved AsiaFlix Edit Profile for "${selectedOption.title}"!`);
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
    setStatusToast(`🗑️ Reset edit profile for "${selectedOption.title}".`);
    window.setTimeout(() => setStatusToast(null), 2600);
    onSaved?.();
  };

  const selectedMask =
    draft.watermarkRemovalMasks.find((m) => m.id === selectedMaskId) ||
    draft.watermarkRemovalMasks[0] ||
    null;

  return (
    <div className="space-y-4">
      {/* Studio Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#e50914]/20 via-[#ff1e56]/10 to-[#ff7a00]/15 border border-[#ff1e56]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-[#ff1e56]" />
            <span>🎬 AsiaFlix Edits — Pro Master Studio</span>
          </h4>
          <p className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">
            Crop, Zoom/Pan, Remove Third-Party Corner Watermarks (Live Canvas Inpainting), LUT Color Grading, Audio Gain Boost &amp; Custom Brand Watermark Placement across Drama Player, Music &amp; Reels.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDeleteProfile}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-red-600/30 border border-white/15 text-[11px] font-bold text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Edit</span>
          </button>
          <button
            type="button"
            onClick={handleSaveProfile}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-xs font-black shadow-[0_0_20px_rgba(229,9,20,0.45)] flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Edit Profile</span>
          </button>
        </div>
      </div>

      {statusToast && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusToast}</span>
        </div>
      )}

      {/* Target Title / Episode / Song / Clip Selector */}
      <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Filter Catalog Item
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, Ep, song, or reel..."
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-[#ff1e56]"
            />
          </div>

          <div className="sm:col-span-7">
            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
              Select Stream Target ({filteredOptions.length} items)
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

      {/* Interactive Live Preview Canvas + Draggable Delogo Mask Stage */}
      {selectedOption && (
        <div className="p-3.5 rounded-2xl bg-[#07070c] border border-white/10 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-white">
              <Sparkles className="w-4 h-4 text-[#ff7a00]" />
              <span>Live Studio Monitor — {selectedOption.title}</span>
            </div>
            {selectedOption.previewVideoUrl && (
              <button
                type="button"
                onClick={() => setUseVideoPreview((v) => !v)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer ${
                  useVideoPreview
                    ? 'bg-[#ff1e56]/25 border-[#ff1e56]/60 text-white'
                    : 'bg-white/5 border-white/15 text-zinc-300'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>{useVideoPreview ? 'Live Video Preview ON' : 'Switch to Video Stream Preview'}</span>
              </button>
            )}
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
                ref={previewVideoRef}
                src={selectedOption.previewVideoUrl}
                muted
                loop
                autoPlay
                playsInline
                crossOrigin="anonymous"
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

            {/* Canvas Delogo Inpaint Overlay */}
            <canvas
              ref={delogoCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            />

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
                  {/* Corner Resize Handle */}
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
          <p className="text-[10px] text-zinc-400">
            Tip: Drag any mask box directly over a third-party corner logo and pull the bottom-right orange handle to resize.
          </p>
        </div>
      )}

      {/* Studio Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* 1. Watermark Removal (Delogo Mask Studio) */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-black text-white flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#ff1e56]" />
              <span>Watermark Removal Masks ({draft.watermarkRemovalMasks.length})</span>
            </h5>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Custom Logo Mask', 40, 40, 18, 10)}
              className="px-2.5 py-1 rounded-lg bg-[#e50914] text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Custom Box</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Top-Right Logo', 78, 3, 19, 9)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Remove Top-Right
            </button>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Top-Left Logo', 3, 3, 19, 9)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Remove Top-Left
            </button>
            <button
              type="button"
              onClick={() => addWatermarkMaskPreset('Bottom-Right Logo', 76, 86, 21, 10)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#ff1e56]/20 border border-white/10 text-[10px] font-bold text-zinc-200 cursor-pointer"
            >
              ✨ Remove Bottom-Right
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
              No watermark masks added yet. Click a preset button above to cleanly patch corner watermarks.
            </p>
          )}
        </div>

        {/* 2. Frame Aspect, Crop, Zoom & Pan */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <h5 className="text-xs font-black text-white flex items-center gap-1.5">
            <Crop className="w-3.5 h-3.5 text-[#ff7a00]" />
            <span>Aspect Ratio, Framing &amp; Edge Crop</span>
          </h5>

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

          <div className="grid grid-cols-3 gap-2 text-[10px] text-zinc-400">
            <label>
              Zoom: {draft.zoom.toFixed(2)}x
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={draft.zoom}
                onChange={(e) => setDraft((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                className="w-full accent-[#ff1e56]"
              />
            </label>
            <label>
              Pan X: {draft.panX}%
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
              Pan Y: {draft.panY}%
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

        {/* 3. Color Grading & LUTs */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <h5 className="text-xs font-black text-white flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#ff1e56]" />
            <span>Cinema LUT Color Grading</span>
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-zinc-400">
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
                onChange={(e) => setDraft((p) => ({ ...p, contrast: parseFloat(e.target.value) }))}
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

        {/* 4. Audio Gain, Lip-Sync, Trim & Brand Watermark */}
        <div className="p-3.5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
          <h5 className="text-xs font-black text-white flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#ff7a00]" />
            <span>Audio Boost, Trim &amp; AsiaFlix Brand Watermark</span>
          </h5>

          <div className="grid grid-cols-2 gap-2 text-[10px] text-zinc-400">
            <label>
              Audio Boost: {draft.audioGainBoost}%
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
              Lip-Sync Offset: {draft.lipSyncOffsetSec > 0 ? '+' : ''}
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

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="text-[10px] text-zinc-400 flex items-center gap-2">
              <Scissors className="w-3 h-3 text-[#ff1e56]" />
              <span>Trim Start (s):</span>
              <input
                type="number"
                min={0}
                value={draft.trimStartSec}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, trimStartSec: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-20 px-2 py-1 rounded bg-black/50 border border-white/10 text-white text-xs"
              />
            </label>
            <label className="text-[10px] text-zinc-400 flex items-center gap-2">
              <span>Trim End (0=full):</span>
              <input
                type="number"
                min={0}
                value={draft.trimEndSec}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, trimEndSec: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-20 px-2 py-1 rounded bg-black/50 border border-white/10 text-white text-xs"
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
                    {prof.aspectRatio} • {prof.watermarkRemovalMasks.length} masks •{' '}
                    {prof.lutPreset}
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
