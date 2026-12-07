import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  Check,
  Copy,
  Crop,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FolderOpen,
  Layers,
  Lock,
  Maximize2,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Smile,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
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
  loadAllVideoEdits,
  paintDelogoOverlay,
  saveVideoEditForItem,
} from '../services/videoEditsService';
import {
  formatTimeSeconds,
  resolveArchiveOrgDirectStream,
  resolveOkRuOrVkNativeStream,
  resolveUniversalVideoSource,
} from '../services/vipPlayerHelper';
import {
  AnimatedChannelLogo,
  OFFICIAL_WATERMARK_LOGO_URL,
  useTransparentLogo,
} from './AnimatedChannelLogo';

interface AsiaFlixEditsStudioProps {
  dramas: DramaItem[];
  preselectedDramaId?: string;
  customLogoUrl?: string;
  onSaved?: () => void;
  onClose?: () => void;
}

interface ChannelMediaItem {
  itemId: string;
  dramaId: string;
  title: string;
  subtitle: string;
  filterType: 'videos' | 'music' | 'clips';
  durationLabel: string;
  thumbnailUrl: string;
  streamUrl: string;
}

type LeftRailTool =
  | 'media'
  | 'audio'
  | 'text'
  | 'stickers'
  | 'effects'
  | 'filters'
  | 'overlay'
  | 'elements'
  | 'transition'
  | 'adjust'
  | 'ai';

type InspectorTab = 'video' | 'audio' | 'effects' | 'adjust';

function isPlayableStream(url?: string): boolean {
  if (!url) return false;
  return /^(https?:\/\/|\/|blob:)/i.test(url.trim());
}

function estimateClipDuration(seedStr: string, fallback = '03:24'): string {
  if (!seedStr) return fallback;
  let sum = 0;
  for (let i = 0; i < seedStr.length; i++) sum += seedStr.charCodeAt(i);
  const mins = 1 + (sum % 4);
  const secs = 10 + ((sum * 13) % 49);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AsiaFlixEditsStudio: React.FC<AsiaFlixEditsStudioProps> = ({
  dramas,
  preselectedDramaId,
  customLogoUrl,
  onSaved,
  onClose,
}) => {
  const transparentLogoUrl = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);
  // 100% live channel catalog ONLY (zero hardcoded static strings like "Nine to Six")
  const mediaCatalog = useMemo<ChannelMediaItem[]>(() => {
    const items: ChannelMediaItem[] = [];
    const seen = new Set<string>();

    for (const d of dramas) {
      if (d.status === 'Coming Soon') continue;
      const thumb = d.thumbnailUrl || d.heroBanner2 || d.heroBanner || d.backdrop || d.poster;

      // Movie direct streams
      const movieUrl = d.movieStreamLink || d.movieEngSubStreamLink || d.movieFanDubStreamLink;
      if (isPlayableStream(movieUrl) && !seen.has(`${d.id}::movie`)) {
        seen.add(`${d.id}::movie`);
        items.push({
          itemId: `${d.id}::movie`,
          dramaId: d.id,
          title: d.title,
          subtitle: `Full Movie • ${d.defaultAudio}`,
          filterType: 'videos',
          durationLabel: '01:54:20',
          thumbnailUrl: thumb,
          streamUrl: movieUrl!,
        });
      }

      // Episode streams
      const sortedEps = [...(d.episodes || [])].sort(
        (a, b) => Number(a.episodeNumber || 0) - Number(b.episodeNumber || 0)
      );
      for (const ep of sortedEps) {
        const epNum = ep.episodeNumber;
        const itemId = `${d.id}::ep${epNum}`;
        const streamUrl = ep.streamLink || ep.engSubStreamLink || ep.hindiFanDubStreamLink;
        if (!isPlayableStream(streamUrl) || seen.has(itemId)) continue;
        seen.add(itemId);
        items.push({
          itemId,
          dramaId: d.id,
          title: `${d.title} — Ep ${epNum}`,
          subtitle: `${ep.audio} • 1080p HD`,
          filterType: 'videos',
          durationLabel: ep.duration || '44:15',
          thumbnailUrl: ep.thumbnailUrl || d.episodeThumbnails?.[Number(epNum)] || thumb,
          streamUrl: streamUrl!,
        });
      }

      // AFM Music videos
      for (const mv of d.musicVideos || []) {
        const itemId = `afm::${mv.id}`;
        if (!isPlayableStream(mv.streamUrl) || seen.has(itemId)) continue;
        seen.add(itemId);
        items.push({
          itemId,
          dramaId: d.id,
          title: mv.songTitle,
          subtitle: `${d.title} • Official OST`,
          filterType: 'music',
          durationLabel: estimateClipDuration(mv.songTitle),
          thumbnailUrl: mv.thumbnailUrl || thumb,
          streamUrl: mv.streamUrl,
        });
      }

      // Clips / Reels
      for (const clip of d.clips || []) {
        const itemId = `clip::${clip.id}`;
        if (!isPlayableStream(clip.streamUrl) || seen.has(itemId)) continue;
        seen.add(itemId);
        items.push({
          itemId,
          dramaId: d.id,
          title: clip.title || `${d.title} Clip`,
          subtitle: `${d.title} • Short Clip`,
          filterType: 'clips',
          durationLabel: '00:48',
          thumbnailUrl: clip.thumbnailUrl || thumb,
          streamUrl: clip.streamUrl,
        });
      }
    }

    return items;
  }, [dramas]);

  const [savedEditsMap, setSavedEditsMap] = useState<Record<string, VideoEditProfile>>(() =>
    loadAllVideoEdits()
  );

  useEffect(() => {
    const sync = () => setSavedEditsMap(loadAllVideoEdits());
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, sync);
  }, []);

  const [browserFilter, setBrowserFilter] = useState<'all' | 'videos' | 'music' | 'clips'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRailTool, setActiveRailTool] = useState<LeftRailTool>('media');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('video');
  const [exportResolution, setExportResolution] = useState<'4K' | '1080P' | '720P' | '480P'>('1080P');
  const [transformEnabled, setTransformEnabled] = useState(true);
  const [cropEnabled, setCropEnabled] = useState(true);
  const [isVideoTrackLocked, setIsVideoTrackLocked] = useState(false);
  const [isVideoTrackHidden, setIsVideoTrackHidden] = useState(false);
  const [isAudioTrackLocked, setIsAudioTrackLocked] = useState(false);
  const [isAudioTrackMuted, setIsAudioTrackMuted] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [customProjectTitle, setCustomProjectTitle] = useState('');
  const [newTextLayerText, setNewTextLayerText] = useState('AsiaFlix Exclusive ✨');
  const [newTextLayerColor, setNewTextLayerColor] = useState('#ffffff');
  const [newTextLayerMotion, setNewTextLayerMotion] = useState<'none' | 'fade' | 'pulse' | 'slide'>('fade');

  const [selectedItemId, setSelectedItemId] = useState<string>(() => {
    if (preselectedDramaId) {
      const hit = mediaCatalog.find((m) => m.dramaId === preselectedDramaId);
      if (hit) return hit.itemId;
    }
    return mediaCatalog[0]?.itemId || '';
  });

  useEffect(() => {
    if (!selectedItemId && mediaCatalog.length > 0) {
      setSelectedItemId(mediaCatalog[0].itemId);
    } else if (selectedItemId && !mediaCatalog.some((m) => m.itemId === selectedItemId) && mediaCatalog.length > 0) {
      setSelectedItemId(mediaCatalog[0].itemId);
    }
  }, [mediaCatalog, selectedItemId]);

  const activeMediaItem = useMemo(
    () => mediaCatalog.find((m) => m.itemId === selectedItemId) || mediaCatalog[0] || null,
    [mediaCatalog, selectedItemId]
  );

  const filteredMedia = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mediaCatalog.filter((item) => {
      if (browserFilter !== 'all' && item.filterType !== browserFilter) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
  }, [mediaCatalog, browserFilter, searchQuery]);

  // Undo / Redo Profile State
  const buildInitialProfile = (item: ChannelMediaItem | null): VideoEditProfile => {
    if (!item) {
      return {
        ...DEFAULT_VIDEO_EDIT_PROFILE,
        itemId: '',
        updatedAt: Date.now(),
      };
    }
    const existing = savedEditsMap[item.itemId];
    return {
      ...DEFAULT_VIDEO_EDIT_PROFILE,
      ...(existing || {}),
      itemId: item.itemId,
      itemTitle: existing?.itemTitle || item.title,
      textLayers:
        existing?.textLayers && existing.textLayers.length > 0
          ? existing.textLayers
          : [
              {
                id: 'txt-default-1',
                text: 'Dream Big ✨',
                xPct: 50,
                yPct: 16,
                color: '#ffffff',
                fontStyle: 'cinema',
                motion: 'fade',
              },
              {
                id: 'txt-default-2',
                text: 'AsiaFlix Prime ♡',
                xPct: 82,
                yPct: 86,
                color: '#ff9bb3',
                fontStyle: 'neon',
                motion: 'none',
              },
            ],
      watermarkRemovalMasks: existing?.watermarkRemovalMasks || [],
      updatedAt: existing?.updatedAt || Date.now(),
    };
  };

  const [draftProfile, setDraftProfile] = useState<VideoEditProfile>(() =>
    buildInitialProfile(activeMediaItem)
  );
  const [undoStack, setUndoStack] = useState<VideoEditProfile[]>([]);
  const [redoStack, setRedoStack] = useState<VideoEditProfile[]>([]);

  useEffect(() => {
    if (!activeMediaItem) return;
    const init = buildInitialProfile(activeMediaItem);
    setDraftProfile(init);
    setCustomProjectTitle(init.itemTitle || activeMediaItem.title);
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(false);
  }, [activeMediaItem?.itemId]);

  const updateDraft = (updater: (prev: VideoEditProfile) => VideoEditProfile, pushHistory = true) => {
    setDraftProfile((prev) => {
      if (pushHistory) {
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
      }
      setHasUnsavedChanges(true);
      return updater(prev);
    });
  };

  const handleUndo = () => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setRedoStack((r) => [...r, draftProfile]);
      setDraftProfile(previous);
      setHasUnsavedChanges(true);
      return u.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, draftProfile]);
      setDraftProfile(next);
      setHasUnsavedChanges(true);
      return r.slice(0, -1);
    });
  };

  // Monitor Player State & Async Stream Resolution
  const studioStageRef = useRef<HTMLDivElement | null>(null);
  const monitorVideoRef = useRef<HTMLVideoElement | null>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [resolvedPreviewUrl, setResolvedPreviewUrl] = useState<string>('');
  const [isIframePreview, setIsIframePreview] = useState(false);
  const [monitorScaleMode, setMonitorScaleMode] = useState<'520' | '300' | '100'>('520');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(204);
  const [isMuted, setIsMuted] = useState(false);
  const [isDraggingMask, setIsDraggingMask] = useState(false);
  const maskDragOriginRef = useRef<{ x: number; y: number; maskX: number; maskY: number } | null>(null);

  useEffect(() => {
    if (!activeMediaItem) {
      setResolvedPreviewUrl('');
      return;
    }
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTime(0);

    const resolve = async () => {
      const meta = resolveUniversalVideoSource(activeMediaItem.streamUrl, 0);
      let url = meta.src;
      let isIframe = meta.type === 'iframe';

      if (meta.asyncProvider?.provider === 'archive') {
        const direct = await resolveArchiveOrgDirectStream(meta.asyncProvider.id);
        if (direct) {
          url = direct;
          isIframe = false;
        }
      } else if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
        const res = await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
        const best = res.streams[0]?.proxiedUrl || res.proxiedHlsUrl || '';
        if (best) {
          url = best;
          isIframe = false;
        }
      }

      if (!cancelled) {
        setResolvedPreviewUrl(url);
        setIsIframePreview(isIframe);
      }
    };

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [activeMediaItem?.itemId, activeMediaItem?.streamUrl]);

  useEffect(() => {
    const vid = monitorVideoRef.current;
    if (!vid || !resolvedPreviewUrl || isIframePreview) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (/\.m3u8(\?|$)/i.test(resolvedPreviewUrl) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hls.loadSource(resolvedPreviewUrl);
      hls.attachMedia(vid);
      hlsRef.current = hls;
    } else {
      vid.src = resolvedPreviewUrl;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [resolvedPreviewUrl, isIframePreview]);

  useEffect(() => {
    const vid = monitorVideoRef.current;
    if (!vid) return;
    vid.muted = isMuted || isAudioTrackMuted;
    vid.playbackRate = draftProfile.speedRate || 1;
  }, [isMuted, isAudioTrackMuted, draftProfile.speedRate]);

  // Live Canvas Delogo Loop
  useEffect(() => {
    const masks = draftProfile.delogoEnabled ? draftProfile.watermarkRemovalMasks : [];
    if (!masks || masks.length === 0) {
      const ctx = delogoCanvasRef.current?.getContext('2d');
      if (ctx && delogoCanvasRef.current) {
        ctx.clearRect(0, 0, delogoCanvasRef.current.width, delogoCanvasRef.current.height);
      }
      return;
    }
    let raf = 0;
    const render = () => {
      const vid = monitorVideoRef.current;
      const canvas = delogoCanvasRef.current;
      if (vid && canvas && vid.readyState >= 2) {
        paintDelogoOverlay(canvas, vid, masks);
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [draftProfile.delogoEnabled, draftProfile.watermarkRemovalMasks, activeMediaItem?.itemId]);

  const handleTogglePlay = () => {
    const vid = monitorVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleScrub = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(duration || 200, nextSec));
    setCurrentTime(clamped);
    if (monitorVideoRef.current) {
      try {
        monitorVideoRef.current.currentTime = clamped;
      } catch {}
    }
  };

  const handleSaveProfile = () => {
    if (!activeMediaItem) return;
    const toSave: VideoEditProfile = {
      ...draftProfile,
      itemId: activeMediaItem.itemId,
      itemTitle: customProjectTitle || activeMediaItem.title,
      updatedAt: Date.now(),
    };
    const nextMap = saveVideoEditForItem(toSave);
    setSavedEditsMap(nextMap);
    setHasUnsavedChanges(false);
    setSaveToast(`✅ Saved ${exportResolution} Pro Edit to AsiaFlix App!`);
    window.setTimeout(() => setSaveToast(null), 3200);
    onSaved?.();
  };

  const handleToggleDelogo = (enabled: boolean) => {
    updateDraft((prev) => ({
      ...prev,
      delogoEnabled: enabled,
      watermarkRemovalMasks:
        enabled && prev.watermarkRemovalMasks.length === 0
          ? [
              {
                id: 'delogo-primary',
                label: 'Watermark Mask',
                xPct: 76,
                yPct: 5,
                wPct: 19,
                hPct: 11,
                feather: 10,
                mode: 'inpaint',
              },
            ]
          : prev.watermarkRemovalMasks,
    }));
  };

  const handleToggleAiEnhance = (enabled: boolean) => {
    updateDraft((prev) => ({
      ...prev,
      aiEnhance: enabled,
      sharpness: enabled ? 0.65 : 0,
      contrast: enabled ? 1.1 : 1,
      saturation: enabled ? 1.12 : 1,
    }));
  };

  const handleAddTextLayer = () => {
    const id = `txt-${Date.now()}`;
    updateDraft((prev) => ({
      ...prev,
      textLayers: [
        ...(prev.textLayers || []),
        {
          id,
          text: 'New Caption ✨',
          xPct: 50,
          yPct: 50,
          color: '#ffffff',
          fontStyle: 'cinema',
          motion: 'fade',
        },
      ],
    }));
  };

  const handleCycleSpeed = () => {
    const presets = [0.5, 1, 1.25, 1.5, 2];
    const cur = draftProfile.speedRate || 1;
    const next = presets[(presets.indexOf(cur) + 1) % presets.length];
    updateDraft((p) => ({ ...p, speedRate: next }));
    setSaveToast(`⚡ Speed set to ${next}x`);
    window.setTimeout(() => setSaveToast(null), 1600);
  };

  const activeTransform = useMemo(
    () =>
      transformEnabled
        ? buildVideoTransformStyle(draftProfile)
        : { transform: 'translateZ(0)', clipPath: undefined, opacity: undefined },
    [transformEnabled, draftProfile]
  );

  const activeFilter = useMemo(
    () => buildVideoEditCssFilter(draftProfile),
    [draftProfile]
  );

  const totalDurSec = Math.max(30, Math.round(duration || 204));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / totalDurSec) * 100));
  const waveformBars = useMemo(() => {
    const seed = activeMediaItem?.title?.length || 14;
    return Array.from({ length: 76 }, (_, i) => {
      const h = 22 + Math.abs(Math.sin((i + 1) * 0.42 + seed) * 68);
      return Math.round(h);
    });
  }, [activeMediaItem?.itemId]);

  const railItems: Array<{ id: LeftRailTool; label: string; icon: React.ReactNode }> = [
    { id: 'media', label: 'Media', icon: <Film className="w-4 h-4" /> },
    { id: 'audio', label: 'Audio', icon: <Music className="w-4 h-4" /> },
    { id: 'text', label: 'Text', icon: <Type className="w-4 h-4" /> },
    { id: 'stickers', label: 'Stickers', icon: <Smile className="w-4 h-4" /> },
    { id: 'effects', label: 'Effects', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'filters', label: 'Filters', icon: <Wand2 className="w-4 h-4" /> },
    { id: 'overlay', label: 'Overlay', icon: <Layers className="w-4 h-4" /> },
    { id: 'elements', label: 'Elements', icon: <Square className="w-4 h-4" /> },
    { id: 'transition', label: 'Transition', icon: <Scissors className="w-4 h-4" /> },
    { id: 'adjust', label: 'Adjust', icon: <Sliders className="w-4 h-4" /> },
    { id: 'ai', label: 'AI Tools', icon: <Crown className="w-4 h-4" /> },
  ];

  const primaryDelogoMask = draftProfile.watermarkRemovalMasks?.[0];

  return (
    <div
      ref={studioStageRef}
      className="fixed inset-0 z-[9999] bg-[#090814]/88 backdrop-blur-2xl text-white flex flex-col select-none overflow-hidden"
    >
      {/* 1. TOP HEADER BAR */}
      <header className="h-13 min-h-[52px] px-3 sm:px-4 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0b0d17]/70 backdrop-blur-xl shrink-0">
        {/* Left Brand & Back */}
        <div className="flex items-center gap-2.5 min-w-0">
          {onClose && (
            <button
              type="button"
              onClick={() => {
                monitorVideoRef.current?.pause();
                onClose();
              }}
              className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer shrink-0"
              aria-label="Exit Pro Editor"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-sm sm:text-base font-black text-white">AsiaFlix</span>
            <span className="text-sm sm:text-base font-black text-[#a855f7]">Prime</span>
            <span className="ml-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-600/35 to-pink-600/35 border border-purple-400/50 text-purple-200 text-[10px] font-black inline-flex items-center gap-1">
              <Crown className="w-3 h-3 text-amber-300" />
              <span>Pro Editor</span>
            </span>
          </div>
        </div>

        {/* Center Editable Project Title */}
        <div className="hidden md:flex items-center gap-2 min-w-0 max-w-md">
          {isEditingTitle ? (
            <input
              type="text"
              value={customProjectTitle}
              onChange={(e) => {
                setCustomProjectTitle(e.target.value);
                setHasUnsavedChanges(true);
              }}
              onBlur={() => setIsEditingTitle(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setIsEditingTitle(false);
              }}
              autoFocus
              className="px-2.5 py-1 rounded-lg bg-black/60 border border-purple-500/60 text-xs font-bold text-white outline-none w-56"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="flex items-center gap-1.5 text-xs font-bold text-zinc-200 hover:text-white truncate cursor-pointer"
            >
              <span className="truncate">{customProjectTitle || activeMediaItem?.title || 'Select Channel Media'}</span>
              <Edit3 className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
              hasUnsavedChanges
                ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                hasUnsavedChanges ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
            <span>{hasUnsavedChanges ? 'Unsaved' : 'Saved'}</span>
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) {
                studioStageRef.current?.requestFullscreen?.().catch(() => {});
              } else {
                document.exitFullscreen?.().catch(() => {});
              }
            }}
            className="hidden sm:flex w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/15 items-center justify-center cursor-pointer"
            title="Toggle Editor Fullscreen"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <select
            value={exportResolution}
            onChange={(e) => setExportResolution(e.target.value as '4K' | '1080P' | '720P' | '480P')}
            className="px-2 py-1.5 rounded-lg bg-[#17132b] border border-white/15 text-[11px] font-black text-white outline-none cursor-pointer"
          >
            <option value="4K">4K UHD</option>
            <option value="1080P">1080P</option>
            <option value="720P">720P</option>
            <option value="480P">480P</option>
          </select>
          <button
            type="button"
            onClick={handleSaveProfile}
            className="px-3 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#e50914] hover:brightness-110 text-white text-xs font-black shadow-[0_0_20px_rgba(168,85,247,0.45)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Export / Save to App</span>
          </button>
        </div>
      </header>

      {saveToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[10000] px-4 py-2 rounded-full bg-[#18132d]/95 border border-purple-400/60 text-xs font-black text-white shadow-2xl">
          {saveToast}
        </div>
      )}

      {/* MIDDLE WORKSPACE ROW */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 2. FAR-LEFT VERTICAL ICON RAIL */}
        <aside className="w-16 bg-[#0b0d17]/70 backdrop-blur-xl border-r border-white/10 flex flex-col items-center py-2.5 gap-1.5 shrink-0 overflow-y-auto no-scrollbar">
          {railItems.map((tool) => {
            const active = activeRailTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setActiveRailTool(tool.id);
                  if (tool.id === 'audio') setInspectorTab('audio');
                  else if (tool.id === 'effects' || tool.id === 'filters') setInspectorTab('effects');
                  else if (tool.id === 'adjust') setInspectorTab('adjust');
                  else if (tool.id === 'ai') {
                    setInspectorTab('video');
                    handleToggleAiEnhance(true);
                  } else setInspectorTab('video');
                }}
                className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[9.5px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-purple-600/35 to-pink-600/25 border border-purple-400/60 text-white shadow-[0_0_14px_rgba(168,85,247,0.35)]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                {tool.icon}
                <span>{tool.label}</span>
              </button>
            );
          })}
        </aside>

        {/* 3. LEFT-INNER CONTEXTUAL STUDIO DRAWER (MEDIA + CAPCUT PRO TOOLS) */}
        <aside className="hidden lg:flex w-72 bg-white/[0.04] backdrop-blur-2xl border-r border-white/10 flex-col p-3 gap-2.5 shrink-0 min-h-0">
          {activeRailTool === 'media' ? (
            <>
              {/* Filter Tabs */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/40 border border-white/10">
                {(['all', 'videos', 'music', 'clips'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setBrowserFilter(tab)}
                    className={`py-1 rounded-lg text-[10.5px] font-black capitalize cursor-pointer transition-colors ${
                      browserFilter === tab
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/10">
                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search channel series, ep, music..."
                  className="bg-transparent outline-none text-xs text-white placeholder:text-zinc-500 w-full"
                />
              </div>

              {/* Select Channel Media Action Header */}
              <div className="p-2.5 rounded-xl bg-gradient-to-r from-purple-600/20 to-pink-600/10 border border-purple-400/30 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-purple-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-white truncate">Select Channel Media</p>
                  <p className="text-[9.5px] text-zinc-400 truncate">
                    {filteredMedia.length} Series, Episodes, Music &amp; Clips
                  </p>
                </div>
              </div>

              {/* 2-Column 16:9 Thumbnail Grid */}
              <div className="grid grid-cols-2 gap-2.5 overflow-y-auto flex-1 pr-0.5 content-start">
                {filteredMedia.map((item) => {
                  const isSelected = activeMediaItem?.itemId === item.itemId;
                  const hasSavedEdit = Boolean(savedEditsMap[item.itemId]);
                  return (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => setSelectedItemId(item.itemId)}
                      className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer bg-black/40 ${
                        isSelected
                          ? 'border-purple-400 ring-2 ring-purple-500/40'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="relative aspect-video w-full bg-zinc-900 overflow-hidden">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-[8.5px] font-mono text-white tabular-nums">
                          {item.durationLabel}
                        </span>
                        {isSelected && (
                          <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-purple-500 text-white flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {hasSavedEdit && !isSelected && (
                          <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-emerald-500/90 text-[8px] font-black text-black">
                            EDITED
                          </span>
                        )}
                      </div>
                      <div className="p-1.5">
                        <p className="text-[10px] font-bold text-white line-clamp-1">{item.title}</p>
                        <p className="text-[8.5px] text-zinc-400 truncate">{item.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <span className="text-xs font-black text-white uppercase tracking-wider">
                  ✨ {railItems.find((r) => r.id === activeRailTool)?.label || activeRailTool}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveRailTool('media')}
                  className="px-2 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 text-[10px] font-bold text-zinc-200 cursor-pointer"
                >
                  ← Media
                </button>
              </div>

              {activeRailTool === 'audio' && (
                <div className="space-y-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({ ...p, audioExtracted: !p.audioExtracted }))
                    }
                    className={`w-full py-2.5 px-3 rounded-xl font-black border text-left cursor-pointer ${
                      draftProfile.audioExtracted
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-white/[0.05] border-white/10 text-white'
                    }`}
                  >
                    🎵 {draftProfile.audioExtracted ? 'Audio Extracted (Active)' : 'Extract Audio Track'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAudioTrackMuted((m) => !m)}
                    className="w-full py-2 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-left font-bold text-zinc-200 cursor-pointer"
                  >
                    {isAudioTrackMuted ? '🔇 Track Muted (Tap to Unmute)' : '🔊 Original Audio Active'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBrowserFilter('music');
                      setActiveRailTool('media');
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-purple-600/25 border border-purple-400/40 text-purple-200 font-black cursor-pointer"
                  >
                    🎶 Browse Channel OST Music
                  </button>
                </div>
              )}

              {activeRailTool === 'text' && (
                <div className="space-y-2.5 text-xs">
                  <input
                    type="text"
                    value={newTextLayerText}
                    onChange={(e) => setNewTextLayerText(e.target.value)}
                    placeholder="Enter caption or title..."
                    className="w-full px-2.5 py-2 rounded-xl bg-white/[0.06] border border-white/12 text-white outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    {['#ffffff', '#ff9bb3', '#fbbf24', '#38bdf8', '#ff1e56'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setNewTextLayerColor(col)}
                        style={{ backgroundColor: col }}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          newTextLayerColor === col ? 'border-white scale-110' : 'border-transparent opacity-70'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['none', 'fade', 'pulse', 'slide'] as const).map((mot) => (
                      <button
                        key={mot}
                        type="button"
                        onClick={() => setNewTextLayerMotion(mot)}
                        className={`py-1 rounded-lg text-[10px] font-black capitalize border cursor-pointer ${
                          newTextLayerMotion === mot
                            ? 'bg-purple-600/40 border-purple-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-400'
                        }`}
                      >
                        {mot}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        textLayers: [
                          ...(p.textLayers || []),
                          {
                            id: `txt-${Date.now()}`,
                            text: newTextLayerText.trim() || 'AsiaFlix ✨',
                            xPct: 50,
                            yPct: 24 + (((p.textLayers || []).length * 14) % 52),
                            color: newTextLayerColor,
                            fontStyle: 'cinema',
                            motion: newTextLayerMotion,
                          },
                        ],
                      }))
                    }
                    className="w-full py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-black cursor-pointer"
                  >
                    + Add Text Layer
                  </button>
                  <div className="space-y-1.5 pt-1">
                    {(draftProfile.textLayers || []).map((layer) => (
                      <div
                        key={layer.id}
                        className="p-2 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-bold" style={{ color: layer.color }}>
                          {layer.text}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              textLayers: (p.textLayers || []).filter((t) => t.id !== layer.id),
                            }))
                          }
                          className="text-red-400 hover:text-red-300 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeRailTool === 'stickers' && (
                <div className="space-y-2.5 text-xs">
                  <p className="text-[11px] text-zinc-300">Tap any sticker to stamp onto 16:9 Canvas:</p>
                  <div className="grid grid-cols-4 gap-2">
                    {['✨', '🔥', '❤️', '🎬', '👑', '🌸', '⚡', '💯'].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            stickers: [
                              ...(p.stickers || []),
                              {
                                id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                emoji: em,
                                xPct: 18 + (((p.stickers || []).length * 17) % 68),
                                yPct: 22 + (((p.stickers || []).length * 19) % 56),
                                scale: 1,
                              },
                            ],
                          }))
                        }
                        className="py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.15] border border-white/10 text-lg cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  {(draftProfile.stickers || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, stickers: [] }))}
                      className="w-full py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 text-red-200 text-[11px] font-bold cursor-pointer"
                    >
                      Clear All Stickers ({draftProfile.stickers?.length})
                    </button>
                  )}
                </div>
              )}

              {activeRailTool === 'filters' && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Natural' },
                        { id: 'vivid', label: 'Vivid Pop' },
                        { id: 'teal_orange', label: 'Teal & Orange' },
                        { id: 'bw_noir', label: 'Noir B&W' },
                        { id: 'vintage_film', label: 'Vintage Film' },
                        { id: 'anime_pop', label: 'Anime Pop' },
                      ] as const
                    ).map((fp) => (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, filterPreset: fp.id }))}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          (draftProfile.filterPreset || 'none') === fp.id
                            ? 'bg-purple-600/40 border-purple-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-300'
                        }`}
                      >
                        {fp.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-300">
                      <span>Filter Intensity</span>
                      <span className="font-mono">{draftProfile.filterIntensity ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={draftProfile.filterIntensity ?? 100}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, filterIntensity: Number(e.target.value) }))
                      }
                      className="w-full accent-purple-500"
                    />
                  </div>
                </div>
              )}

              {activeRailTool === 'effects' && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Clean' },
                        { id: 'dream_glow', label: 'Dream Glow' },
                        { id: 'vhs_retro', label: 'VHS Retro' },
                        { id: 'film_grain', label: 'Film Grain' },
                        { id: 'cinema_bloom', label: 'Cinema Bloom' },
                      ] as const
                    ).map((ef) => (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, effectPreset: ef.id }))}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          (draftProfile.effectPreset || 'none') === ef.id
                            ? 'bg-pink-600/35 border-pink-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-300'
                        }`}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleDelogo(!draftProfile.delogoEnabled)}
                    className={`w-full py-2 px-3 rounded-xl border font-black cursor-pointer ${
                      draftProfile.delogoEnabled
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-white/[0.05] border-white/10 text-zinc-200'
                    }`}
                  >
                    🧼 {draftProfile.delogoEnabled ? 'Delogo Mask ON' : 'Enable Delogo Erase Mask'}
                  </button>
                </div>
              )}

              {(activeRailTool === 'overlay' || activeRailTool === 'elements') && (
                <div className="space-y-2.5 text-xs">
                  <span className="text-[11px] font-black text-zinc-300 block">Chroma Key &amp; Corner Badge</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['none', 'green', 'blue'] as const).map((ck) => (
                      <button
                        key={ck}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, chromaKeyColor: ck }))}
                        className={`py-1.5 rounded-xl border capitalize font-bold cursor-pointer ${
                          (draftProfile.chromaKeyColor || 'none') === ck
                            ? 'bg-emerald-500/30 border-emerald-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-300'
                        }`}
                      >
                        {ck}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-black text-zinc-300 block pt-1">Watermark Corner</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['top-right', 'top-left', 'bottom-right', 'hidden'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, brandWatermarkCorner: c }))}
                        className={`py-1.5 rounded-xl border text-[10.5px] font-bold cursor-pointer ${
                          draftProfile.brandWatermarkCorner === c
                            ? 'bg-purple-600/40 border-purple-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeRailTool === 'transition' && (
                <div className="space-y-2 text-xs">
                  <span className="text-[11px] font-black text-zinc-300 block">Clip Transition Preset</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Cut' },
                        { id: 'crossfade', label: 'Crossfade' },
                        { id: 'slide_left', label: 'Slide Left' },
                        { id: 'zoom_in', label: 'Zoom In' },
                        { id: 'flash_cut', label: 'Flash Cut' },
                      ] as const
                    ).map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, transitionPreset: tr.id }))}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          (draftProfile.transitionPreset || 'none') === tr.id
                            ? 'bg-purple-600/40 border-purple-400 text-white'
                            : 'bg-white/[0.05] border-white/10 text-zinc-300'
                        }`}
                      >
                        {tr.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeRailTool === 'adjust' && (
                <div className="space-y-2 text-xs">
                  <p className="text-[11px] text-zinc-300">
                    Use the right-hand Color Adjust inspector sliders or reset all color grades cleanly:
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        brightness: 1,
                        contrast: 1,
                        saturation: 1,
                        warmth: 0,
                        vignette: 0,
                        sharpness: 0,
                      }))
                    }
                    className="w-full py-2 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 font-bold text-white cursor-pointer"
                  >
                    ↺ Reset All Color Adjustments
                  </button>
                </div>
              )}

              {activeRailTool === 'ai' && (
                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleToggleAiEnhance(!draftProfile.aiEnhance)}
                    className={`w-full py-2.5 px-3 rounded-xl border font-black cursor-pointer ${
                      draftProfile.aiEnhance
                        ? 'bg-purple-600/35 border-purple-400 text-white'
                        : 'bg-white/[0.05] border-white/10 text-zinc-200'
                    }`}
                  >
                    ✨ AI 4K Clarity: {draftProfile.aiEnhance ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({ ...p, freezeFrameAtSec: Math.round(currentTime) }))
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 font-bold text-cyan-200 cursor-pointer"
                  >
                    ❄️ Freeze Frame @ {formatTimeSeconds(Math.round(currentTime))}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pinned AI Magic Tools Card */}
          <button
            type="button"
            onClick={() => {
              handleToggleAiEnhance(true);
              handleToggleDelogo(true);
              setInspectorTab('video');
            }}
            className="p-2.5 rounded-xl bg-gradient-to-r from-[#7c3aed]/30 via-[#c026d3]/20 to-[#e50914]/20 border border-purple-400/40 hover:border-purple-300 text-left flex items-center justify-between gap-2 cursor-pointer shrink-0"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-black text-white flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>AI Magic Tools</span>
              </p>
              <p className="text-[9.5px] text-purple-200 truncate">
                Auto Edit • Watermark Remove • AI Effects
              </p>
            </div>
            <span className="text-zinc-300 text-xs font-black">&gt;</span>
          </button>
        </aside>

        {/* 4. CENTER 16:9 INTERACTIVE CANVAS MONITOR */}
        <main className="flex-1 bg-transparent flex flex-col items-center justify-center p-3 sm:p-5 relative min-w-0 overflow-hidden">
          {!activeMediaItem ? (
            <div className="text-center space-y-2 text-zinc-400">
              <Film className="w-10 h-10 mx-auto text-purple-400" />
              <p className="text-sm font-bold text-white">No Playable Channel Media Found</p>
              <p className="text-xs">Sync your Google Sheet or add stream URLs in Admin Studio.</p>
            </div>
          ) : (
            <div className="w-full max-w-4xl flex flex-col items-center gap-3">
              {/* Mobile/Tablet Quick Media Switcher */}
              <div className="lg:hidden w-full flex items-center gap-2">
                <select
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#141126] border border-white/15 text-xs font-bold text-white outline-none"
                >
                  {mediaCatalog.map((m) => (
                    <option key={m.itemId} value={m.itemId}>
                      {m.title} ({m.subtitle})
                    </option>
                  ))}
                </select>
              </div>

              {/* 16:9 Interactive Monitor Frame with White Crop/Transform Corner Handles */}
              <div
                className="relative w-full aspect-video bg-black border-2 border-purple-400/75 shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden flex items-center justify-center"
                onPointerMove={(e) => {
                  if (!isDraggingMask || !maskDragOriginRef.current || !primaryDelogoMask) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dxPct = ((e.clientX - maskDragOriginRef.current.x) / rect.width) * 100;
                  const dyPct = ((e.clientY - maskDragOriginRef.current.y) / rect.height) * 100;
                  updateDraft((prev) => ({
                    ...prev,
                    watermarkRemovalMasks: prev.watermarkRemovalMasks.map((m, idx) =>
                      idx === 0
                        ? {
                            ...m,
                            xPct: Math.max(0, Math.min(95 - m.wPct, Math.round(maskDragOriginRef.current!.maskX + dxPct))),
                            yPct: Math.max(0, Math.min(95 - m.hPct, Math.round(maskDragOriginRef.current!.maskY + dyPct))),
                          }
                        : m
                    ),
                  }), false);
                }}
                onPointerUp={() => {
                  setIsDraggingMask(false);
                  maskDragOriginRef.current = null;
                }}
              >
                {/* 8 White Transform / Crop Corner & Edge Handles */}
                <span className="pointer-events-none absolute top-1 left-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute top-1 right-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 left-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute bottom-1 left-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />
                <span className="pointer-events-none absolute bottom-1 right-1 w-2.5 h-2.5 bg-white border border-purple-600 z-30" />

                {isVideoTrackHidden ? (
                  <div className="text-xs text-zinc-500 font-bold flex items-center gap-1.5">
                    <EyeOff className="w-4 h-4" />
                    <span>Video Track Hidden</span>
                  </div>
                ) : isIframePreview ? (
                  <div className="relative w-full h-full overflow-hidden bg-black">
                    <iframe
                      src={resolvedPreviewUrl}
                      title={activeMediaItem.title}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width:
                          monitorScaleMode === '520'
                            ? '520%'
                            : monitorScaleMode === '300'
                            ? '300%'
                            : '100%',
                        height:
                          monitorScaleMode === '520'
                            ? '520%'
                            : monitorScaleMode === '300'
                            ? '300%'
                            : '100%',
                        transform:
                          monitorScaleMode === '520'
                            ? 'scale(0.1923077)'
                            : monitorScaleMode === '300'
                            ? 'scale(0.3333333)'
                            : activeTransform.transform,
                        transformOrigin: 'top left',
                        filter: activeFilter,
                        clipPath: activeTransform.clipPath,
                        opacity: activeTransform.opacity,
                        border: 'none',
                      }}
                      className="border-0 bg-black"
                      allow="autoplay; fullscreen; encrypted-media"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <video
                    ref={monitorVideoRef}
                    poster={activeMediaItem.thumbnailUrl}
                    playsInline
                    preload="metadata"
                    onClick={handleTogglePlay}
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDuration(d);
                    }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
                    style={{
                      filter: activeFilter,
                      transform: activeTransform.transform,
                      clipPath: activeTransform.clipPath,
                      opacity: activeTransform.opacity,
                    }}
                    className="w-full h-full object-contain bg-black cursor-pointer transform-gpu transition-[filter] duration-200"
                  />
                )}

                {draftProfile.delogoEnabled && (
                  <canvas
                    ref={delogoCanvasRef}
                    width={320}
                    height={180}
                    className="pointer-events-none absolute inset-0 w-full h-full z-15"
                  />
                )}

                {/* Draggable Delogo / Watermark Removal Mask Box */}
                {draftProfile.delogoEnabled && primaryDelogoMask && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setIsDraggingMask(true);
                      maskDragOriginRef.current = {
                        x: e.clientX,
                        y: e.clientY,
                        maskX: primaryDelogoMask.xPct,
                        maskY: primaryDelogoMask.yPct,
                      };
                    }}
                    style={{
                      left: `${primaryDelogoMask.xPct}%`,
                      top: `${primaryDelogoMask.yPct}%`,
                      width: `${primaryDelogoMask.wPct}%`,
                      height: `${primaryDelogoMask.hPct}%`,
                    }}
                    className="absolute z-25 border-2 border-dashed border-cyan-300 bg-cyan-400/10 backdrop-blur-md rounded flex items-center justify-center cursor-move"
                    title="Drag to position Watermark Erase Mask"
                  >
                    <span className="text-[9px] font-black text-cyan-200 whitespace-nowrap px-1">
                      🧼 Delogo Mask
                    </span>
                  </div>
                )}

                {/* Overlay Text Layers */}
                {(draftProfile.textLayers || []).map((layer) => (
                  <div
                    key={layer.id}
                    style={{
                      left: `${layer.xPct}%`,
                      top: `${layer.yPct}%`,
                      color: layer.color,
                      transform: 'translate(-50%, -50%)',
                      textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                    }}
                    className="pointer-events-none absolute z-20 px-2 py-0.5 text-sm sm:text-base font-black whitespace-nowrap"
                  >
                    {layer.text}
                  </div>
                ))}

                {/* Sticker Emoji Layers */}
                {(draftProfile.stickers || []).map((stk) => (
                  <div
                    key={stk.id}
                    style={{
                      left: `${stk.xPct}%`,
                      top: `${stk.yPct}%`,
                      transform: `translate(-50%, -50%) scale(${stk.scale || 1})`,
                      textShadow: '0 2px 12px rgba(0,0,0,0.85)',
                    }}
                    className="pointer-events-none absolute z-20 text-2xl sm:text-3xl select-none"
                  >
                    {stk.emoji}
                  </div>
                ))}

                {(draftProfile.vignette || 0) > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${Math.min(
                        0.9,
                        (draftProfile.vignette || 0) * 0.85
                      ).toFixed(2)}) 100%)`,
                    }}
                    className="pointer-events-none absolute inset-0 z-10"
                  />
                )}

                {draftProfile.brandWatermarkCorner !== 'hidden' && (
                  <AnimatedChannelLogo src={transparentLogoUrl} />
                )}
              </div>

              {/* Monitor Transport Bar */}
              <div className="w-full px-3 py-2 rounded-xl bg-white/[0.06] backdrop-blur-xl border border-white/10 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold text-zinc-300 tabular-nums">
                  {formatTimeSeconds(currentTime)} / {formatTimeSeconds(duration)}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleScrub(Math.max(0, currentTime - 5))}
                    className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    aria-label="Rewind 5 seconds"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="w-10 h-10 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#e50914] text-white flex items-center justify-center shadow-[0_0_18px_rgba(168,85,247,0.6)] cursor-pointer"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScrub(Math.min(duration, currentTime + 5))}
                    className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    aria-label="Forward 5 seconds"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setMonitorScaleMode((prev) =>
                        prev === '520' ? '300' : prev === '300' ? '100' : '520'
                      )
                    }
                    className="px-2 h-8 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400/40 text-purple-200 text-[10px] font-black cursor-pointer"
                    title="Cycle Monitor Embed Scale (520% Ultra-Micro -> 300% -> 100%)"
                  >
                    🔍 {monitorScaleMode}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    aria-label="Mute"
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => monitorVideoRef.current?.requestFullscreen?.().catch(() => {})}
                    className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/15 flex items-center justify-center cursor-pointer"
                    aria-label="Fullscreen Preview"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* 5. RIGHT INSPECTOR PROPERTIES PANEL */}
        <aside className="hidden md:flex w-80 bg-white/[0.04] backdrop-blur-2xl border-l border-white/10 flex-col p-4 gap-4 shrink-0 overflow-y-auto">
          {/* Inspector Sub-Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/45 border border-white/10">
            {(['video', 'audio', 'effects', 'adjust'] as InspectorTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setInspectorTab(tab)}
                className={`py-1.5 rounded-lg text-[11px] font-black capitalize cursor-pointer transition-colors ${
                  inspectorTab === tab
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {inspectorTab === 'video' && (
            <div className="space-y-4">
              {/* Transform Section */}
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white">Transform</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({ ...p, zoom: 1, panX: 0, panY: 0, rotateDeg: 0 }))
                      }
                      className="text-zinc-400 hover:text-white cursor-pointer"
                      title="Reset Transform"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="checkbox"
                      checked={transformEnabled}
                      onChange={(e) => setTransformEnabled(e.target.checked)}
                      className="accent-purple-500 w-4 h-4 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Scale 10% - 300% */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-300">
                    <span>Scale</span>
                    <span className="font-mono font-bold tabular-nums">
                      {Math.round((draftProfile.zoom || 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={300}
                    value={Math.round((draftProfile.zoom || 1) * 100)}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, zoom: Number(e.target.value) / 100 }))
                    }
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>

                {/* Position X / Y */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">Position X</label>
                    <input
                      type="number"
                      min={-50}
                      max={50}
                      value={draftProfile.panX || 0}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, panX: Number(e.target.value) || 0 }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">Position Y</label>
                    <input
                      type="number"
                      min={-50}
                      max={50}
                      value={draftProfile.panY || 0}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, panY: Number(e.target.value) || 0 }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white outline-none"
                    />
                  </div>
                </div>

                {/* Rotate -180 to +180 */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-300">
                    <span>Rotate</span>
                    <span className="font-mono font-bold tabular-nums">{draftProfile.rotateDeg || 0}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={draftProfile.rotateDeg || 0}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, rotateDeg: Number(e.target.value) }))
                    }
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Crop Section */}
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white flex items-center gap-1.5">
                    <Crop className="w-3.5 h-3.5 text-purple-300" />
                    <span>Crop</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={cropEnabled}
                    onChange={(e) => setCropEnabled(e.target.checked)}
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'original', label: 'Free' },
                      { id: '16:9', label: '16:9' },
                      { id: '9:16', label: '9:16' },
                      { id: '1:1', label: '1:1' },
                    ] as Array<{ id: AspectRatioPreset; label: string }>
                  ).map((ratio) => (
                    <button
                      key={ratio.id}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, aspectRatio: ratio.id }))}
                      className={`py-1.5 rounded-lg text-[10.5px] font-black border cursor-pointer ${
                        draftProfile.aspectRatio === ratio.id
                          ? 'bg-purple-600/40 border-purple-400 text-white'
                          : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {ratio.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opacity */}
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5">
                <div className="flex justify-between text-xs font-black text-white">
                  <span>Opacity</span>
                  <span className="font-mono tabular-nums text-purple-300">
                    {draftProfile.opacity ?? 100}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draftProfile.opacity ?? 100}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, opacity: Number(e.target.value) }))
                  }
                  className="w-full accent-purple-500 cursor-pointer"
                />
              </div>

              {/* Pro AI Switches */}
              <div className="space-y-2">
                <label className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>✨ AI Enhance</span>
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(draftProfile.aiEnhance)}
                    onChange={(e) => handleToggleAiEnhance(e.target.checked)}
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>🧼 Watermark / BG Remove</span>
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(draftProfile.delogoEnabled)}
                    onChange={(e) => handleToggleDelogo(e.target.checked)}
                    className="accent-purple-500 w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {inspectorTab === 'audio' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>Audio Gain Boost</span>
                  <span className="font-mono text-purple-300">{draftProfile.audioGainBoost}%</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={220}
                  value={draftProfile.audioGainBoost}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, audioGainBoost: Number(e.target.value) }))
                  }
                  className="w-full accent-purple-500"
                />
              </div>
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>Lip-Sync Offset</span>
                  <span className="font-mono text-purple-300">{draftProfile.lipSyncOffsetSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.1}
                  value={draftProfile.lipSyncOffsetSec}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, lipSyncOffsetSec: Number(e.target.value) }))
                  }
                  className="w-full accent-purple-500"
                />
              </div>
            </div>
          )}

          {inspectorTab === 'effects' && (
            <div className="space-y-3">
              <p className="text-xs font-black text-white">Cinema Color LUTs</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'original', label: 'Original' },
                    { id: 'netflix_warm', label: 'Netflix Warm' },
                    { id: 'cyber_neon', label: 'Cyber Neon' },
                    { id: 'kdrama_soft', label: 'K-Drama Soft' },
                  ] as Array<{ id: LutPreset; label: string }>
                ).map((lut) => (
                  <button
                    key={lut.id}
                    type="button"
                    onClick={() => updateDraft((p) => ({ ...p, lutPreset: lut.id }))}
                    className={`p-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      draftProfile.lutPreset === lut.id
                        ? 'bg-purple-600/35 border-purple-400 text-white'
                        : 'bg-black/35 border-white/10 text-zinc-400'
                    }`}
                  >
                    {lut.label}
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>Cinema Vignette</span>
                  <span className="font-mono text-purple-300">{Math.round((draftProfile.vignette || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((draftProfile.vignette || 0) * 100)}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, vignette: Number(e.target.value) / 100 }))
                  }
                  className="w-full accent-purple-500"
                />
              </div>
            </div>
          )}

          {inspectorTab === 'adjust' && (
            <div className="space-y-3">
              {[
                { key: 'brightness' as const, label: 'Brightness', min: 60, max: 150, val: draftProfile.brightness },
                { key: 'contrast' as const, label: 'Contrast', min: 60, max: 160, val: draftProfile.contrast },
                { key: 'saturation' as const, label: 'Saturation', min: 40, max: 180, val: draftProfile.saturation },
              ].map((ctrl) => (
                <div key={ctrl.key} className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span>{ctrl.label}</span>
                    <span className="font-mono text-purple-300">{Math.round(ctrl.val * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={Math.round(ctrl.val * 100)}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, [ctrl.key]: Number(e.target.value) / 100 }))
                    }
                    className="w-full accent-purple-500"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Pinned VIP Pro Unlocked Card */}
          <div className="mt-auto p-3 rounded-xl bg-gradient-to-r from-amber-500/15 via-purple-600/20 to-pink-600/15 border border-amber-400/40 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-400/20 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-amber-200 truncate">👑 VIP Pro Unlocked</p>
              <p className="text-[10px] text-zinc-300 truncate">All Studio Features Active</p>
            </div>
          </div>
        </aside>
      </div>

      {/* 6. BOTTOM MULTI-TRACK VISUAL TIMELINE */}
      <section className="h-60 bg-[#0b0d17]/75 backdrop-blur-2xl border-t border-white/10 flex flex-col shrink-0">
        {/* Timeline Action Toolbar */}
        <div className="h-10 px-3 sm:px-4 border-b border-white/10 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateDraft((p) => ({ ...p, trimStartSec: Math.round(currentTime) }))}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-purple-300" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={handleCycleSpeed}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Timer className="w-3.5 h-3.5 text-cyan-300" />
              <span>Speed ({draftProfile.speedRate || 1}x)</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('effects')}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-300" />
              <span>Animation</span>
            </button>
            <button
              type="button"
              onClick={() => updateDraft((p) => ({ ...p, flipH: !p.flipH }))}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                draftProfile.flipH ? 'bg-purple-600 text-white' : 'bg-white/[0.06] hover:bg-white/15'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>Flip</span>
            </button>
            <button
              type="button"
              onClick={() => updateDraft((p) => ({ ...p, rotateDeg: ((p.rotateDeg || 0) + 90) % 360 }))}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
              <span>Rotate 90°</span>
            </button>
            <button
              type="button"
              onClick={() => updateDraft((p) => ({ ...p, audioExtracted: !p.audioExtracted }))}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                draftProfile.audioExtracted ? 'bg-cyan-600/35 text-cyan-200 border border-cyan-400/40' : 'bg-white/[0.06] hover:bg-white/15'
              }`}
            >
              <Music className="w-3.5 h-3.5 text-cyan-300" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => updateDraft((p) => ({ ...p, freezeFrameAtSec: Math.round(currentTime) }))}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>❄️ Freeze</span>
            </button>
            <button
              type="button"
              onClick={handleAddTextLayer}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  textLayers: (p.textLayers || []).slice(0, -1),
                }))
              }
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-red-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-400" />
              <span>Delete</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTimelineZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Zoom out timeline"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0.6}
              max={2.4}
              step={0.1}
              value={timelineZoom}
              onChange={(e) => setTimelineZoom(Number(e.target.value))}
              className="w-20 accent-purple-500 cursor-pointer"
              aria-label="Timeline zoom"
            />
            <button
              type="button"
              onClick={() => setTimelineZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(1))))}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Zoom in timeline"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimelineZoom(1)}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              title="Fit Timeline"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Timecode Ruler + Tracks Container */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden relative flex flex-col">
          {/* Draggable Timecode Ruler */}
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - 72) / Math.max(1, rect.width - 72)));
              handleScrub(ratio * totalDurSec);
            }}
            className="h-6 pl-[72px] pr-4 border-b border-white/10 bg-black/40 flex items-center justify-between text-[9.5px] font-mono text-zinc-400 cursor-pointer shrink-0 relative"
          >
            {[0, 0.16, 0.33, 0.5, 0.66, 0.83, 1].map((mark) => (
              <span key={mark} className="tabular-nums">
                {formatTimeSeconds(Math.round(mark * totalDurSec))}
              </span>
            ))}
          </div>

          {/* Vertical White Playhead Pin & Line */}
          <div
            style={{ left: `calc(72px + (100% - 88px) * ${playheadPct / 100})` }}
            className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
          >
            <div className="-translate-x-[5px] w-3 h-3 bg-white clip-path-polygon rotate-45 -mt-1" />
          </div>

          {/* 3 Track Lanes */}
          <div className="flex-1 flex flex-col justify-around p-2 gap-1.5 min-w-[640px]">
            {/* Track 1: T Text / Overlay Track */}
            <div className="flex items-center gap-2 h-9">
              <div className="w-16 flex items-center justify-center gap-1 text-zinc-400 shrink-0">
                <Type className="w-3.5 h-3.5 text-purple-300" />
                <span className="text-[10px] font-bold">Text</span>
              </div>
              <div className="flex-1 h-full rounded-lg bg-black/35 border border-white/10 px-2 flex items-center gap-2 overflow-hidden">
                {(draftProfile.textLayers || []).map((layer) => (
                  <div
                    key={layer.id}
                    className="px-2.5 py-1 rounded-md bg-purple-600/35 border border-purple-400/50 text-[10px] font-bold text-white whitespace-nowrap truncate max-w-[180px]"
                  >
                    T {layer.text}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleAddTextLayer}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-zinc-300 cursor-pointer shrink-0"
                >
                  + Text
                </button>
              </div>
            </div>

            {/* Track 2: Video Filmstrip Track */}
            <div className="flex items-center gap-2 h-12">
              <div className="w-16 flex items-center justify-center gap-1.5 text-zinc-400 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsVideoTrackLocked((v) => !v)}
                  className="hover:text-white cursor-pointer"
                  title="Lock Video Track"
                >
                  {isVideoTrackLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsVideoTrackHidden((v) => !v)}
                  className="hover:text-white cursor-pointer"
                  title="Toggle Video Track"
                >
                  {isVideoTrackHidden ? <EyeOff className="w-3.5 h-3.5 text-red-400" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex-1 h-full rounded-lg bg-[#161229] border border-purple-500/45 overflow-hidden flex items-center relative">
                {activeMediaItem && (
                  <div
                    style={{ width: `${Math.round(100 * timelineZoom)}%` }}
                    className="h-full flex items-center shrink-0"
                  >
                    {Array.from({ length: 10 }, (_, idx) => (
                      <div key={idx} className="h-full aspect-video border-r border-white/10 overflow-hidden shrink-0">
                        <img
                          src={activeMediaItem.thumbnailUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-85"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBrowserFilter('videos')}
                className="w-8 h-full rounded-lg bg-white/[0.06] hover:bg-white/15 border border-white/10 flex items-center justify-center text-white shrink-0 cursor-pointer"
                title="Select Video Track"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Track 3: Audio Waveform Track */}
            <div className="flex items-center gap-2 h-11">
              <div className="w-16 flex items-center justify-center gap-1.5 text-zinc-400 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAudioTrackLocked((v) => !v)}
                  className="hover:text-white cursor-pointer"
                  title="Lock Audio Track"
                >
                  {isAudioTrackLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsAudioTrackMuted((v) => !v)}
                  className="hover:text-white cursor-pointer"
                  title="Mute Audio Track"
                >
                  {isAudioTrackMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
                </button>
              </div>
              <div className="flex-1 h-full rounded-lg bg-[#0d1d26] border border-cyan-500/35 px-2 flex items-center gap-[2px] overflow-hidden">
                {waveformBars.map((barH, idx) => (
                  <span
                    key={idx}
                    style={{ height: `${barH}%` }}
                    className="flex-1 min-w-[2px] rounded-full bg-gradient-to-t from-cyan-500/70 to-purple-400/90"
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setBrowserFilter('music');
                  setInspectorTab('audio');
                }}
                className="px-2.5 h-full rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-[10px] font-black text-purple-200 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add Music</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
