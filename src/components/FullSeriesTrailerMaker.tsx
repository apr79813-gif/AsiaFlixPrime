import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Film,
  Music,
  Play,
  Plus,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DramaItem } from '../types/drama';
import {
  COLOR_GRADE_META,
  DEFAULT_TRAILER_CONFIG,
  GENRE_SCENE_PACKS,
  SceneTitleStyle,
  TrailerAct,
  TrailerBlueprintConfig,
  TrailerClip,
  TrailerColorGrade,
  TrailerEpisodeSource,
  TrailerGenrePack,
  TrailerLengthPreset,
  TrailerRenderProgress,
  TrailerRenderResult,
  TrailerResolution,
  TrailerScanProgress,
  analyzeSeriesForTrailerClips,
  reapplyGenreSceneNames,
  renderFullSeriesTrailer,
  sortEpisodeFilesChronologically,
} from '../services/trailerAutoEditorEngine';

interface FullSeriesTrailerMakerProps {
  dramas: DramaItem[];
  customLogoUrl?: string;
  onBackToEditor?: () => void;
  onClose?: () => void;
}

const ACT_META: Record<TrailerAct, { label: string; badgeClass: string }> = {
  act1: {
    label: 'ACT 1',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
  act2: {
    label: 'ACT 2',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  act3: {
    label: 'CLIMAX',
    badgeClass: 'bg-[#e50914]/25 text-red-200 border-[#e50914]/50',
  },
  stinger: {
    label: 'STINGER',
    badgeClass: 'bg-purple-500/25 text-purple-200 border-purple-400/50',
  },
};

const SCENE_STYLE_OPTIONS: Array<{ id: SceneTitleStyle; label: string; desc: string }> = [
  { id: 'lower_third', label: 'Lower-Third Cinema', desc: 'Netflix-style bottom-left bar' },
  { id: 'center_slam', label: 'Center Kinetic Slam', desc: 'Bold centered punch text' },
  { id: 'minimal_tag', label: 'Minimal Tag', desc: 'Clean compact upper badge' },
];

function inferGenrePackFromDrama(drama: DramaItem): TrailerGenrePack {
  const hay = `${drama.category || ''} ${drama.subCategory || ''} ${(drama.tags || []).join(' ')} ${(drama.hashtags || []).join(' ')}`.toLowerCase();
  if (/(anime|fantasy|sci-fi|scifi|magic|isekai|supernatural|action fantasy|myth)/.test(hay)) return 'fantasy';
  if (/(thriller|crime|mystery|horror|action|revenge|spy|zombie|survival)/.test(hay)) return 'thriller';
  if (/(romance|rom-com|romcom|love|school|youth|comedy|wedding)/.test(hay)) return 'romance';
  if (/(family|slice|healing|melodrama|medical|legal|emotional|drama)/.test(hay)) return 'emotional';
  if (drama.category === 'Anime' || drama.category === 'Sci-Fi Series') return 'fantasy';
  if (drama.category === 'K-Drama' || drama.category === 'C-Drama') return 'romance';
  return 'thriller';
}

function inferAudioBadgeFromDrama(drama: DramaItem): string {
  const def = (drama.defaultAudio || '').toLowerCase();
  if (def.includes('fan')) return 'HINDI FAN DUBBED';
  if (def.includes('hindi')) return 'HINDI DUBBED';
  if (def.includes('eng') || def.includes('orig')) return 'ORIGINAL • ENG SUB';
  const audios = (drama.availableAudios || []).map((a) => a.toLowerCase());
  if (audios.some((a) => a.includes('hindi') && !a.includes('fan'))) return 'HINDI DUBBED';
  if (audios.some((a) => a.includes('fan'))) return 'HINDI FAN DUBBED';
  return 'HINDI DUBBED';
}

function sanitizeFileSlug(input: string): string {
  return (input || 'asiaflix_trailer')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'asiaflix_trailer';
}

export const FullSeriesTrailerMaker: React.FC<FullSeriesTrailerMakerProps> = ({
  dramas,
  customLogoUrl,
  onBackToEditor,
  onClose,
}) => {
  const [config, setConfig] = useState<TrailerBlueprintConfig>(() => ({
    ...DEFAULT_TRAILER_CONFIG,
    logoUrl: customLogoUrl || DEFAULT_TRAILER_CONFIG.logoUrl,
  }));
  const [sources, setSources] = useState<TrailerEpisodeSource[]>([]);
  const [clips, setClips] = useState<TrailerClip[]>([]);
  const [seedOffset, setSeedOffset] = useState(0);

  // Series picker state
  const [seriesQuery, setSeriesQuery] = useState('');
  const [showSeriesDropdown, setShowSeriesDropdown] = useState(false);

  // Drag-over state
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  // Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<TrailerScanProgress | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);

  // Render state
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState<TrailerRenderProgress | null>(null);
  const [renderResult, setRenderResult] = useState<TrailerRenderResult | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const episodeFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgmFileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep customLogoUrl synced if prop updates
  useEffect(() => {
    if (customLogoUrl) {
      setConfig((prev) => ({ ...prev, logoUrl: customLogoUrl }));
    }
  }, [customLogoUrl]);

  // Revoke previous render blob URL on change/unmount
  useEffect(() => {
    const currentUrl = renderResult?.url;
    return () => {
      if (currentUrl) {
        try {
          URL.revokeObjectURL(currentUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [renderResult?.url]);

  // Abort ongoing work on unmount
  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      renderAbortRef.current?.abort();
    };
  }, []);

  const filteredDramas = useMemo(() => {
    const q = seriesQuery.trim().toLowerCase();
    if (!q) return dramas.slice(0, 12);
    return dramas
      .filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          (d.originalTitle && d.originalTitle.toLowerCase().includes(q)) ||
          (d.category && d.category.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [dramas, seriesQuery]);

  const estimatedDurationSec = useMemo(() => {
    let total = 0;
    if (config.includeIntroOutro) total += 2.5 + 3.0;
    const act1 = clips.filter((c) => c.act === 'act1');
    const act2 = clips.filter((c) => c.act === 'act2');
    const act3 = clips.filter((c) => c.act === 'act3');
    const stingers = config.includeStinger ? clips.filter((c) => c.act === 'stinger') : [];
    total += [...act1, ...act2, ...act3, ...stingers].reduce((s, c) => s + c.durationSec, 0);
    if (act1.length > 0 && act2.length > 0 && config.actTagline1.trim()) total += 1.3;
    if (act2.length > 0 && act3.length > 0 && config.actTagline2.trim()) total += 1.3;
    total += 2.4; // Title slam
    return Math.round(total);
  }, [clips, config.includeIntroOutro, config.includeStinger, config.actTagline1, config.actTagline2]);

  const handleSelectSeries = (drama: DramaItem) => {
    const inferredPack = inferGenrePackFromDrama(drama);
    const packMeta = GENRE_SCENE_PACKS[inferredPack];
    setConfig((prev) => ({
      ...prev,
      seriesTitle: drama.title.toUpperCase(),
      releaseYear: drama.releaseYear ? String(drama.releaseYear) : prev.releaseYear,
      genrePack: inferredPack,
      audioBadge: inferAudioBadgeFromDrama(drama),
      actTagline1: packMeta.actTagline1,
      actTagline2: packMeta.actTagline2,
    }));
    setClips((prev) =>
      prev.length > 0 ? reapplyGenreSceneNames(prev, inferredPack, config.sceneNameStyle) : prev
    );
    setSeriesQuery(drama.title);
    setShowSeriesDropdown(false);
    setErrorMsg(null);
  };

  const addEpisodeFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming).filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|mkv|webm|mov|m4v|avi)$/i.test(f.name)
    );
    if (arr.length === 0) {
      setErrorMsg('Please select valid video files (.mp4, .webm, .mov, .mkv).');
      return;
    }
    setErrorMsg(null);
    setSources((prev) => {
      const existingFiles = prev.map((p) => p.file);
      const deduped = arr.filter(
        (f) => !existingFiles.some((ef) => ef.name === f.name && ef.size === f.size && ef.lastModified === f.lastModified)
      );
      if (deduped.length === 0) return prev;
      return sortEpisodeFilesChronologically([...existingFiles, ...deduped]);
    });
  };

  const handleRemoveSource = (sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    setClips((prev) => prev.filter((c) => c.sourceId !== sourceId));
  };

  const handleClearSources = () => {
    setSources([]);
    setClips([]);
    setScanProgress(null);
    setRenderResult(null);
  };

  const handleGenrePackChange = (pack: TrailerGenrePack) => {
    const meta = GENRE_SCENE_PACKS[pack];
    setConfig((prev) => ({
      ...prev,
      genrePack: pack,
      actTagline1: meta.actTagline1,
      actTagline2: meta.actTagline2,
    }));
    setClips((prev) => (prev.length > 0 ? reapplyGenreSceneNames(prev, pack, config.sceneNameStyle) : prev));
  };

  const handleSceneStyleChange = (style: SceneTitleStyle) => {
    setConfig((prev) => ({ ...prev, sceneNameStyle: style }));
    setClips((prev) => prev.map((c) => ({ ...c, sceneNameStyle: style })));
  };

  const handleRunAutoScan = async (nextSeed = seedOffset) => {
    if (sources.length === 0) {
      setErrorMsg('Drop or select at least 1 local episode video file first.');
      return;
    }
    scanAbortRef.current?.abort();
    const ac = new AbortController();
    scanAbortRef.current = ac;
    setErrorMsg(null);
    setIsScanning(true);
    setScanProgress({
      stageLabel: `Preparing ${sources.length} episode${sources.length === 1 ? '' : 's'}…`,
      pct: 2,
      episodeIdx: 0,
      totalEpisodes: sources.length,
    });
    try {
      const result = await analyzeSeriesForTrailerClips(
        sources,
        config,
        (p) => setScanProgress(p),
        ac.signal,
        nextSeed
      );
      setSources(result.updatedSources);
      setClips(result.clips);
      setRenderResult(null);
    } catch (err) {
      if (!ac.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to scan episodes.');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleShuffleScenes = () => {
    const next = seedOffset + 1;
    setSeedOffset(next);
    void handleRunAutoScan(next);
  };

  const handleUpdateClip = (clipId: string, patch: Partial<TrailerClip>) => {
    setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...patch } : c)));
  };

  const handleMoveClip = (idx: number, dir: -1 | 1) => {
    setClips((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleDeleteClip = (clipId: string) => {
    setClips((prev) => prev.filter((c) => c.id !== clipId));
  };

  const handleAddScene = () => {
    if (sources.length === 0) return;
    const src = sources[clips.length % sources.length];
    const pack = GENRE_SCENE_PACKS[config.genrePack];
    const newClip: TrailerClip = {
      id: `clip-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`,
      sourceId: src.id,
      episodeNumber: src.episodeNumber,
      episodeLabel: src.label,
      startSec: Math.min(10, Math.max(0, (src.durationSec || 60) * 0.25)),
      durationSec: 2.5,
      maxDurationSec: Math.max(5, Math.floor(src.durationSec || 120)),
      act: 'act2',
      sceneName: pack.scenes[clips.length % pack.scenes.length],
      sceneNameStyle: config.sceneNameStyle,
      showSceneName: true,
      transition: 'flash',
      thumbnailUrl: '',
      motionScore: 50,
    };
    setClips((prev) => [...prev, newClip]);
  };

  const handleGenerateTrailer = async () => {
    if (sources.length === 0) {
      setErrorMsg('Add at least 1 local episode file first.');
      return;
    }
    if (clips.length === 0) {
      setErrorMsg('Click "Auto-Pick Scenes" or add at least 1 scene clip first.');
      return;
    }
    renderAbortRef.current?.abort();
    const ac = new AbortController();
    renderAbortRef.current = ac;
    setErrorMsg(null);
    setRenderResult(null);
    setIsRendering(true);
    setRenderProgress({
      stageLabel: 'Initializing Trailer Renderer…',
      pct: 1,
      currentClipIdx: 0,
      totalClips: clips.length,
    });

    try {
      const res = await renderFullSeriesTrailer(
        sources,
        clips,
        config,
        (p) => setRenderProgress(p),
        ac.signal,
        previewCanvasRef.current
      );
      setRenderResult(res);
    } catch (err) {
      if (!ac.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Trailer rendering failed.');
      }
    } finally {
      setIsRendering(false);
    }
  };

  const activeAccentHex = GENRE_SCENE_PACKS[config.genrePack].accentHex;
  const downloadFilename = `${sanitizeFileSlug(config.seriesTitle)}_official_trailer.${renderResult?.extension || 'mp4'}`;

  return (
    <div className="fixed inset-0 z-[9999] bg-[#08090d] text-white flex flex-col overflow-hidden select-none">
      {/* Hidden File Inputs */}
      <input
        ref={episodeFileInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addEpisodeFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={bgmFileInputRef}
        type="file"
        accept="audio/mpeg,audio/wav,audio/mp3,audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0] || null;
          setConfig((prev) => ({ ...prev, customBgmFile: file }));
          e.target.value = '';
        }}
      />

      {/* TOP HEADER BAR */}
      <header className="min-h-[56px] px-3 sm:px-5 py-2 border-b border-white/10 bg-[#0d0f16] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {(onClose || onBackToEditor) && (
            <button
              type="button"
              onClick={() => {
                scanAbortRef.current?.abort();
                renderAbortRef.current?.abort();
                if (onClose) onClose();
                else if (onBackToEditor) onBackToEditor();
              }}
              className="w-9 h-9 rounded-lg bg-[#1a1d28] hover:bg-[#252938] border border-white/10 flex items-center justify-center text-white cursor-pointer shrink-0"
              aria-label="Close Trailer Maker"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-black text-white whitespace-nowrap">
                🎬 Full-Series Auto Trailer Maker
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#e50914] text-white text-[10px] font-black tracking-wide">
                100% LOCAL
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 truncate hidden sm:block">
              Drop 1 or multiple episodes — auto-sorts, picks climax cuts & renders a cinema trailer right in your browser.
            </p>
          </div>
        </div>

        {/* Mode Switcher + Primary Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {onBackToEditor && (
            <div className="hidden md:flex items-center bg-[#12141c] border border-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => {
                  scanAbortRef.current?.abort();
                  renderAbortRef.current?.abort();
                  onBackToEditor();
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold text-zinc-300 hover:text-white cursor-pointer"
              >
                Pro Editor
              </button>
              <button
                type="button"
                className="px-2.5 py-1 rounded-md bg-[#e50914] text-white text-[11px] font-black cursor-default"
              >
                Auto Trailer Maker
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={sources.length === 0 || isScanning || isRendering}
            onClick={() => void handleRunAutoScan()}
            className="px-3 py-2 rounded-lg bg-[#1a1d28] hover:bg-[#252938] disabled:opacity-40 border border-white/15 text-xs font-black text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>{isScanning ? 'Scanning…' : 'Auto-Pick Scenes'}</span>
          </button>

          <button
            type="button"
            disabled={sources.length === 0 || clips.length === 0 || isScanning || isRendering}
            onClick={() => void handleGenerateTrailer()}
            className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#e50914] hover:bg-[#c80812] disabled:opacity-40 text-xs font-black text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Film className="w-3.5 h-3.5" />
            <span>{isRendering ? 'Rendering…' : 'Generate Trailer'}</span>
          </button>
        </div>
      </header>

      {/* ERROR BANNER */}
      {errorMsg && (
        <div className="mx-3 sm:mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-[#2b0c10] border border-[#e50914]/60 text-xs font-bold text-red-200 flex items-center justify-between gap-3 shrink-0">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MAIN SCROLLABLE WORKSPACE */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* LEFT COLUMN: Catalog Picker + Dropzone + Blueprint Controls */}
          <div className="xl:col-span-5 space-y-4">
            {/* 1. CATALOG SERIES AUTO-FILL */}
            <section className="rounded-xl bg-[#12141c] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[#e50914]" />
                  <span>1. Catalog Series Auto-Fill</span>
                </h2>
                <span className="text-[10px] font-bold text-zinc-500">{dramas.length} titles</span>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={seriesQuery}
                  onFocus={() => setShowSeriesDropdown(true)}
                  onChange={(e) => {
                    setSeriesQuery(e.target.value);
                    setShowSeriesDropdown(true);
                  }}
                  placeholder="Search AsiaFlix series to auto-fill title, year & genre…"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#1a1d28] border border-white/10 focus:border-[#e50914] text-xs font-bold text-white placeholder:text-zinc-500 outline-none"
                />
                {showSeriesDropdown && filteredDramas.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-60 overflow-y-auto rounded-lg bg-[#161923] border border-white/15 shadow-2xl divide-y divide-white/5">
                    {filteredDramas.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleSelectSeries(d)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[#222636] text-left cursor-pointer"
                      >
                        {d.poster ? (
                          <img
                            src={d.poster}
                            alt={d.title}
                            className="w-8 h-11 rounded object-cover shrink-0 bg-black"
                          />
                        ) : (
                          <div className="w-8 h-11 rounded bg-black shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-white truncate">{d.title}</p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {d.category} • {d.releaseYear} • {d.defaultAudio}
                          </p>
                        </div>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowSeriesDropdown(false)}
                      className="w-full py-1.5 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Close List
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Trailer Title Slam</label>
                  <input
                    type="text"
                    value={config.seriesTitle}
                    onChange={(e) => setConfig((prev) => ({ ...prev, seriesTitle: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#1a1d28] border border-white/10 text-xs font-black text-white outline-none focus:border-[#e50914]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Release Year</label>
                  <input
                    type="text"
                    value={config.releaseYear}
                    onChange={(e) => setConfig((prev) => ({ ...prev, releaseYear: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#1a1d28] border border-white/10 text-xs font-black text-white outline-none focus:border-[#e50914]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 mb-1">Audio Badge Text</label>
                <input
                  type="text"
                  value={config.audioBadge}
                  onChange={(e) => setConfig((prev) => ({ ...prev, audioBadge: e.target.value }))}
                  placeholder="HINDI DUBBED"
                  className="w-full px-2.5 py-2 rounded-lg bg-[#1a1d28] border border-white/10 text-xs font-black text-white outline-none focus:border-[#e50914]"
                />
              </div>
            </section>

            {/* 2. MULTI-EPISODE DROPZONE + CUSTOM BGM */}
            <section className="rounded-xl bg-[#12141c] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#e50914]" />
                  <span>2. Episodes & Background Music</span>
                </h2>
                {sources.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSources}
                    className="text-[10px] font-bold text-zinc-400 hover:text-red-300 cursor-pointer"
                  >
                    Clear All ({sources.length})
                  </button>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFiles(true);
                }}
                onDragLeave={() => setIsDraggingFiles(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFiles(false);
                  if (e.dataTransfer.files) addEpisodeFiles(e.dataTransfer.files);
                }}
                onClick={() => episodeFileInputRef.current?.click()}
                className={`rounded-lg border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                  isDraggingFiles
                    ? 'border-[#e50914] bg-[#2a0c10]'
                    : 'border-white/15 bg-[#0c0e14] hover:border-white/35'
                }`}
              >
                <Upload className="w-6 h-6 mx-auto text-[#e50914] mb-1.5" />
                <p className="text-xs font-black text-white">
                  {sources.length === 0
                    ? 'Drop 1 or Full Season Episodes Here (Ep 1 – Ep 16)'
                    : 'Click or Drop to Add More Episodes'}
                </p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Auto-detects episode numbers & scans sequentially (safe for browser RAM)
                </p>
              </div>

              {sources.length > 0 && (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#1a1d28] border border-white/10"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                            src.isFinale ? 'bg-[#e50914] text-white' : 'bg-[#0b0d13] text-amber-300 border border-white/10'
                          }`}
                        >
                          {src.label}
                        </span>
                        <span className="text-[11px] font-bold text-zinc-200 truncate">{src.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {src.durationSec ? (
                          <span className="text-[10px] text-zinc-400">
                            {Math.round(src.durationSec / 60)}m
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleRemoveSource(src.id)}
                          className="text-zinc-400 hover:text-red-400 cursor-pointer"
                          aria-label={`Remove ${src.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Custom BGM Picker */}
              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-black text-white truncate">
                      {config.customBgmFile ? config.customBgmFile.name : 'Optional Custom BGM (MP3 / WAV)'}
                    </p>
                    <p className="text-[10px] text-zinc-400">Loops seamlessly under dialogue & SFX</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {config.customBgmFile && (
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, customBgmFile: null }))}
                      className="p-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#2a2e3f] text-zinc-300 cursor-pointer"
                      title="Remove BGM"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => bgmFileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#252938] border border-white/10 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {config.customBgmFile ? 'Change' : 'Choose MP3'}
                  </button>
                </div>
              </div>
            </section>

            {/* 3. TRAILER BLUEPRINT CONTROLS */}
            <section className="rounded-xl bg-[#12141c] border border-white/10 p-4 space-y-4">
              <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#e50914]" />
                <span>3. Trailer Blueprint Controls</span>
              </h2>

              {/* Length + Resolution */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1.5">Trailer Length</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: '45', label: '45s' },
                        { id: '60', label: '60s' },
                        { id: '90', label: '90s' },
                      ] as Array<{ id: TrailerLengthPreset; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, lengthPreset: opt.id }))}
                        className={`py-1.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                          config.lengthPreset === opt.id
                            ? 'bg-[#e50914] border-[#e50914] text-white'
                            : 'bg-[#1a1d28] border-white/10 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1.5">Export Quality</label>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: '720p', label: '720p Fast' },
                        { id: '1080p', label: '1080p HD' },
                      ] as Array<{ id: TrailerResolution; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, resolution: opt.id }))}
                        className={`py-1.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                          config.resolution === opt.id
                            ? 'bg-[#e50914] border-[#e50914] text-white'
                            : 'bg-[#1a1d28] border-white/10 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Genre Scene-Name Pack */}
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 mb-1.5">
                  Genre Scene-Name Pack (auto-updates scene titles & taglines)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(GENRE_SCENE_PACKS) as TrailerGenrePack[]).map((packId) => {
                    const pack = GENRE_SCENE_PACKS[packId];
                    const active = config.genrePack === packId;
                    return (
                      <button
                        key={packId}
                        type="button"
                        onClick={() => handleGenrePackChange(packId)}
                        className={`px-2.5 py-2 rounded-lg text-left border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1e1620] border-[#e50914] text-white'
                            : 'bg-[#1a1d28] border-white/10 text-zinc-300 hover:text-white'
                        }`}
                      >
                        <span className="text-[11px] font-black block">
                          {pack.emoji} {pack.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scene Title Style */}
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 mb-1.5">Scene Name Display Style</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {SCENE_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSceneStyleChange(opt.id)}
                      className={`px-2 py-2 rounded-lg border text-center cursor-pointer ${
                        config.sceneNameStyle === opt.id
                          ? 'bg-[#e50914] border-[#e50914] text-white'
                          : 'bg-[#1a1d28] border-white/10 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-black block">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Grade Cards */}
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 mb-1.5">Cinema Color Grade</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(COLOR_GRADE_META) as TrailerColorGrade[]).map((gradeId) => {
                    const meta = COLOR_GRADE_META[gradeId];
                    const active = config.colorGrade === gradeId;
                    return (
                      <button
                        key={gradeId}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, colorGrade: gradeId }))}
                        className={`p-2 rounded-lg border text-left cursor-pointer ${
                          active ? 'border-[#e50914] bg-[#1a1d28]' : 'border-white/10 bg-[#0d0f16] hover:border-white/25'
                        }`}
                      >
                        <div
                          className="h-5 rounded mb-1.5 border border-white/10"
                          style={{ background: meta.previewBg }}
                        />
                        <p className="text-[11px] font-black text-white">{meta.label}</p>
                        <p className="text-[10px] text-zinc-400 truncate">{meta.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles Grid */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'cinemaBars', label: 'Cinema Bars (2.39:1)' },
                    { key: 'showEpisodeTags', label: 'Show Episode Tags (EP 01)' },
                    { key: 'includeStinger', label: 'Post-Title Stinger Scene' },
                    { key: 'includeIntroOutro', label: 'AsiaFlix Intro & Outro' },
                    { key: 'showCornerWatermark', label: 'Corner Watermark' },
                    { key: 'enableSfx', label: 'Cinematic SFX Hits' },
                  ] as const
                ).map((item) => {
                  const checked = config[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        checked
                          ? 'bg-[#1a1d28] border-[#e50914]/60 text-white'
                          : 'bg-[#0d0f16] border-white/10 text-zinc-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setConfig((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                        className="accent-[#e50914]"
                      />
                      <span className="truncate">{item.label}</span>
                    </label>
                  );
                })}
              </div>

              {/* Act Taglines */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Act Tagline 1</label>
                  <input
                    type="text"
                    value={config.actTagline1}
                    onChange={(e) => setConfig((prev) => ({ ...prev, actTagline1: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#1a1d28] border border-white/10 text-[11px] font-bold text-white outline-none focus:border-[#e50914]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">Act Tagline 2</label>
                  <input
                    type="text"
                    value={config.actTagline2}
                    onChange={(e) => setConfig((prev) => ({ ...prev, actTagline2: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#1a1d28] border border-white/10 text-[11px] font-bold text-white outline-none focus:border-[#e50914]"
                  />
                </div>
              </div>

              {/* Audio Mix Sliders */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Audio Mixer</p>
                {(
                  [
                    { key: 'dialogueVolumePct', label: 'Episode Dialogue' },
                    { key: 'bgmVolumePct', label: 'Custom BGM Music' },
                    { key: 'sfxVolumePct', label: 'Trailer Booms & SFX' },
                  ] as const
                ).map((s) => (
                  <div key={s.key} className="flex items-center gap-3">
                    <span className="text-[11px] font-bold text-zinc-300 w-32 shrink-0">{s.label}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={config[s.key]}
                      onChange={(e) => setConfig((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))}
                      className="flex-1 accent-[#e50914]"
                    />
                    <span className="text-[11px] font-black text-white w-9 text-right">{config[s.key]}%</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Live Preview + Export + Interactive Timeline */}
          <div className="xl:col-span-7 space-y-4">
            {/* LIVE CANVAS PREVIEW & 1-CLICK EXPORT */}
            <section className="rounded-xl bg-[#12141c] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-[#e50914]" />
                  <span>Live Trailer Monitor & Export</span>
                </h2>
                <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-400">
                  <span>{clips.length} scenes</span>
                  <span>•</span>
                  <span>Est. ~{estimatedDurationSec}s</span>
                  <span>•</span>
                  <span>{config.resolution}</span>
                </div>
              </div>

              {/* Monitor Stage */}
              <div className="relative aspect-video w-full rounded-lg bg-black border border-white/10 overflow-hidden flex items-center justify-center">
                {/* Ready Trailer Playback Video */}
                {renderResult && !isRendering && (
                  <video
                    src={renderResult.url}
                    controls
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                )}

                {/* Live Rendering Canvas */}
                <canvas
                  ref={previewCanvasRef}
                  className={`w-full h-full object-contain bg-black ${isRendering ? 'block' : 'hidden'}`}
                />

                {/* Idle Empty / Ready Preview State */}
                {!isRendering && !renderResult && (
                  <div className="text-center px-6 space-y-2">
                    <div
                      className="inline-flex items-center justify-center w-12 h-12 rounded-full border border-white/15 bg-[#12141c] mb-1"
                      style={{ color: activeAccentHex }}
                    >
                      <Film className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-black text-white">
                      {sources.length === 0
                        ? 'Add Episodes to Build Your Trailer'
                        : clips.length === 0
                        ? 'Ready to Auto-Scan Your Episodes'
                        : `${clips.length} Scenes Queued — Click "Generate Trailer"`}
                    </p>
                    <p className="text-xs text-zinc-400 max-w-md mx-auto">
                      {sources.length === 0
                        ? 'Everything processes 100% locally inside your browser — zero uploads required.'
                        : clips.length === 0
                        ? 'Click "Auto-Pick Scenes" to extract the most dramatic moments across every episode.'
                        : 'You can edit scene names, reorder cuts, adjust timestamps, and change color grades below before rendering.'}
                    </p>
                    {sources.length > 0 && clips.length === 0 && !isScanning && (
                      <button
                        type="button"
                        onClick={() => void handleRunAutoScan()}
                        className="mt-2 px-4 py-2 rounded-lg bg-[#e50914] hover:bg-[#c80812] text-xs font-black text-white cursor-pointer"
                      >
                        ✨ Auto-Pick Scenes Now
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Scan Progress Bar */}
              {isScanning && scanProgress && (
                <div className="space-y-1.5 rounded-lg bg-[#0d0f16] border border-white/10 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-amber-300 truncate">{scanProgress.stageLabel}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-white font-black">{scanProgress.pct}%</span>
                      <button
                        type="button"
                        onClick={() => scanAbortRef.current?.abort()}
                        className="px-2 py-0.5 rounded bg-[#1a1d28] hover:bg-[#2a2e3f] text-[10px] font-black text-zinc-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${Math.max(3, scanProgress.pct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Render Progress Bar */}
              {isRendering && renderProgress && (
                <div className="space-y-1.5 rounded-lg bg-[#0d0f16] border border-[#e50914]/40 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-white truncate">{renderProgress.stageLabel}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[#e50914] font-black">{renderProgress.pct}%</span>
                      <button
                        type="button"
                        onClick={() => renderAbortRef.current?.abort()}
                        className="px-2 py-0.5 rounded bg-[#2a0c10] hover:bg-[#3d1117] text-[10px] font-black text-red-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#e50914] transition-all duration-150"
                      style={{ width: `${Math.max(3, renderProgress.pct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Ready Download Banner */}
              {renderResult && !isRendering && (
                <div className="rounded-lg bg-[#0d1f14] border border-emerald-500/40 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-emerald-300">
                      ✅ Trailer Rendered Successfully!
                    </p>
                    <p className="text-[11px] text-zinc-300">
                      {renderResult.width}×{renderResult.height} • {renderResult.durationSec}s •{' '}
                      {(renderResult.blob.size / (1024 * 1024)).toFixed(1)} MB {renderResult.extension.toUpperCase()}
                    </p>
                  </div>
                  <a
                    href={renderResult.url}
                    download={downloadFilename}
                    className="px-4 py-2.5 rounded-lg bg-[#e50914] hover:bg-[#c80812] text-xs font-black text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>⬇️ Download Ready Trailer</span>
                  </a>
                </div>
              )}
            </section>

            {/* INTERACTIVE SCENE TIMELINE EDITOR */}
            <section className="rounded-xl bg-[#12141c] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200">
                  4. Scene Timeline Editor ({clips.length} Clips)
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={sources.length === 0 || isScanning || isRendering}
                    onClick={handleShuffleScenes}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#252938] disabled:opacity-40 border border-white/10 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>Re-Pick</span>
                  </button>
                  <button
                    type="button"
                    disabled={sources.length === 0 || isRendering}
                    onClick={handleAddScene}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1a1d28] hover:bg-[#252938] disabled:opacity-40 border border-white/10 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Scene</span>
                  </button>
                </div>
              </div>

              {clips.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/10 bg-[#0d0f16] py-10 text-center text-xs text-zinc-400 font-bold">
                  No scenes in timeline yet. Add episodes above and click <span className="text-white">Auto-Pick Scenes</span>.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
                  {clips.map((clip, idx) => {
                    const actMeta = ACT_META[clip.act];
                    return (
                      <div
                        key={clip.id}
                        className="rounded-lg bg-[#1a1d28] border border-white/10 p-2.5 flex flex-col sm:flex-row gap-3"
                      >
                        {/* Thumbnail */}
                        <div className="relative w-full sm:w-36 aspect-video rounded-md bg-black overflow-hidden shrink-0 border border-white/10">
                          {clip.thumbnailUrl ? (
                            <img
                              src={clip.thumbnailUrl}
                              alt={clip.sceneName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-zinc-500">
                              {clip.episodeLabel}
                            </div>
                          )}
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-black text-amber-300">
                            {clip.episodeLabel}
                          </span>
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-black text-white">
                            #{idx + 1}
                          </span>
                        </div>

                        {/* Controls */}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <select
                                value={clip.act}
                                onChange={(e) => handleUpdateClip(clip.id, { act: e.target.value as TrailerAct })}
                                className={`px-2 py-0.5 rounded text-[10px] font-black border outline-none cursor-pointer bg-[#0e1017] ${actMeta.badgeClass}`}
                              >
                                <option value="act1">ACT 1</option>
                                <option value="act2">ACT 2</option>
                                <option value="act3">CLIMAX</option>
                                <option value="stinger">STINGER</option>
                              </select>
                              <select
                                value={clip.sourceId}
                                onChange={(e) => {
                                  const nextSrc = sources.find((s) => s.id === e.target.value);
                                  if (!nextSrc) return;
                                  handleUpdateClip(clip.id, {
                                    sourceId: nextSrc.id,
                                    episodeNumber: nextSrc.episodeNumber,
                                    episodeLabel: nextSrc.label,
                                    maxDurationSec: Math.max(5, Math.floor(nextSrc.durationSec || clip.maxDurationSec)),
                                  });
                                }}
                                className="px-2 py-0.5 rounded bg-[#0e1017] border border-white/10 text-[10px] font-bold text-zinc-200 outline-none cursor-pointer"
                              >
                                {sources.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateClip(clip.id, { showSceneName: !clip.showSceneName })}
                                className={`p-1 rounded border cursor-pointer ${
                                  clip.showSceneName
                                    ? 'bg-[#0e1017] border-emerald-500/40 text-emerald-300'
                                    : 'bg-[#0e1017] border-white/10 text-zinc-500'
                                }`}
                                title={clip.showSceneName ? 'Scene title visible' : 'Scene title hidden'}
                              >
                                {clip.showSceneName ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveClip(idx, -1)}
                                className="p-1 rounded bg-[#0e1017] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === clips.length - 1}
                                onClick={() => handleMoveClip(idx, 1)}
                                className="p-1 rounded bg-[#0e1017] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClip(clip.id)}
                                className="p-1 rounded bg-[#0e1017] border border-white/10 text-zinc-400 hover:text-red-400 cursor-pointer"
                                title="Delete Scene"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={clip.sceneName}
                            onChange={(e) => handleUpdateClip(clip.id, { sceneName: e.target.value })}
                            placeholder="Scene Name (e.g. THE BETRAYAL)"
                            className="w-full px-2.5 py-1.5 rounded bg-[#0e1017] border border-white/10 focus:border-[#e50914] text-xs font-black text-white outline-none"
                          />

                          <div className="grid grid-cols-3 gap-2">
                            <label className="block">
                              <span className="text-[9px] font-bold text-zinc-400 uppercase block mb-0.5">
                                Start (sec)
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={Math.max(1, clip.maxDurationSec - 1)}
                                step={0.5}
                                value={clip.startSec}
                                onChange={(e) =>
                                  handleUpdateClip(clip.id, {
                                    startSec: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full px-2 py-1 rounded bg-[#0e1017] border border-white/10 text-[11px] font-bold text-white outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[9px] font-bold text-zinc-400 uppercase block mb-0.5">
                                Dur (sec)
                              </span>
                              <input
                                type="number"
                                min={0.8}
                                max={8}
                                step={0.1}
                                value={clip.durationSec}
                                onChange={(e) =>
                                  handleUpdateClip(clip.id, {
                                    durationSec: Math.max(0.8, Math.min(8, Number(e.target.value) || 2)),
                                  })
                                }
                                className="w-full px-2 py-1 rounded bg-[#0e1017] border border-white/10 text-[11px] font-bold text-white outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[9px] font-bold text-zinc-400 uppercase block mb-0.5">
                                Transition
                              </span>
                              <select
                                value={clip.transition}
                                onChange={(e) =>
                                  handleUpdateClip(clip.id, {
                                    transition: e.target.value as TrailerClip['transition'],
                                  })
                                }
                                className="w-full px-2 py-1 rounded bg-[#0e1017] border border-white/10 text-[11px] font-bold text-white outline-none cursor-pointer"
                              >
                                <option value="black_dip">Black Dip</option>
                                <option value="flash">Flash Cut</option>
                                <option value="glitch">Glitch Hit</option>
                              </select>
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FullSeriesTrailerMaker;
