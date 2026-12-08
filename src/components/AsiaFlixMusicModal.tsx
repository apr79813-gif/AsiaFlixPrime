import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import {
  Music,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Search,
  X,
  Maximize2,
  Minimize2,
  SkipBack,
  SkipForward,
  Sparkles,
  Film,
  Users,
  Calendar,
  ArrowLeft,
  ArrowUpRight,
  Disc3,
  ShieldAlert,
  Smartphone,
  Camera,
  ThumbsUp,
  Eye,
} from 'lucide-react';
import { DramaItem, MusicVideoItem } from '../types/drama';
import {
  SubtitleCue,
  DramaWikiDetails,
  ExtractedQualityStream,
  fetchSubtitleTextWithFallback,
  parseSrtOrVttContent,
  resolveUniversalVideoSource,
  resolveExternalAudioStream,
  normalizeSubtitleUrl,
  formatTimeSeconds,
  resolveArchiveOrgMultiQualityStreams,
  resolveOkRuOrVkNativeStream,
  getDynamicVideoEngagement,
  formatCompactMetric,
  trackStreamNetworkUsageMB,
  fetchDramaWikiDetails,
  resolveSeriesCastAndDirector,
  TURBO_HLS_CONFIG,
  prewarmMediaRange256KB,
} from '../services/vipPlayerHelper';
import {
  VIDEO_EDITS_UPDATED_EVENT,
  VideoEditProfile,
  buildAppDeepLink,
  buildVideoEditCssFilter,
  buildVideoTransformStyle,
  getVideoEditForItem,
  isRunningInInstalledApp,
  paintDelogoOverlay,
  useAppInstallEnabled,
  useDrmCaptureShield,
} from '../services/videoEditsService';
import { AnimatedChannelLogo, OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';
import { VideoEngagementBar } from './VideoEngagementBar';

interface AsiaFlixMusicModalProps {
  isOpen: boolean;
  onClose: () => void;
  dramas: DramaItem[];
  initialMusicVideo?: MusicVideoItem | null;
  onOpenDrama?: (drama: DramaItem) => void;
  customLogoUrl?: string;
  isInstalledApp?: boolean;
  canBypassCaptureProtection?: boolean;
  isAdminAuthenticated?: boolean;
  onRequestInstallApp?: () => void;
}

interface KineticCue extends SubtitleCue {
  mode: 'verse' | 'chorus';
  focusWord: string;
  animClass: 'afp-lyric-typing' | 'afp-lyric-swipe' | 'afp-lyric-smoke' | 'afp-lyric-glow' | 'afp-lyric-wave';
  lyricColor: string;
  cueFont: string;
}

type MusicFilterTab = 'All' | 'Hindi OST' | 'K-Drama OST' | 'Fan Favorite';

const CHORUS_HOOK_KEYWORDS =
  /\b(pyar|pyaar|ishq|mohabbat|dil|jaan|tera|tum|hum|forever|always|love|heart|night|dream|baby|oh|yeah|la|na|aah|ho|haunted|tum\s+ho)\b/i;

function classifyKineticCues(rawCues: SubtitleCue[], totalDurationSec: number, inlineLyrics?: string): KineticCue[] {
  let baseCues = rawCues;
  if (baseCues.length === 0 && inlineLyrics && inlineLyrics.trim()) {
    const lines = inlineLyrics
      .split(/\r?\n|•|\|/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const dur = Math.max(24, totalDurationSec || lines.length * 4.2);
    const usableStart = 8.2;
    const slice = Math.max(2.4, (dur - usableStart - 2) / Math.max(1, lines.length));
    baseCues = lines.map((txt, idx) => ({
      id: idx + 1,
      start: usableStart + idx * slice,
      end: usableStart + (idx + 1) * slice - 0.12,
      text: txt,
    }));
  }
  const placeholderMusicCueRe =
    /^(?:\[?\s*(?:music|instrumental|singing|applause|cheering|intro|outro|audio)\s*\]?|\(?\s*(?:music|instrumental|singing|applause|cheering)\s*\)?|[♪♫\s._-]+)$/i;

  baseCues = baseCues
    .map((c) => ({
      ...c,
      text: c.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    }))
    .filter((c) => c.text.length > 0 && !placeholderMusicCueRe.test(c.text));

  const freqMap = new Map<string, number>();
  baseCues.forEach((c) => {
    const key = c.text.trim().toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, '');
    if (key) freqMap.set(key, (freqMap.get(key) || 0) + 1);
  });

  const tSeriesAnims = [
    'afp-lyric-typing',
    'afp-lyric-swipe',
    'afp-lyric-smoke',
    'afp-lyric-glow',
    'afp-lyric-wave',
  ] as const;
  const chorusColors = ['#ff2a6d', '#fbbf24', '#ff6b35', '#38bdf8'];
  const verseColors = ['#ffffff', '#e2e8f0', '#fbcfe8'];
  const chorusFonts = [
    '"Cormorant Garamond", "Playfair Display", Georgia, serif',
    '"Playfair Display", "Cormorant Garamond", Georgia, serif',
    '"Cinzel", "Cormorant Garamond", Georgia, serif',
  ];
  const verseFonts = [
    '"Montserrat", "Plus Jakarta Sans", sans-serif',
    '"Plus Jakarta Sans", "Inter", sans-serif',
    '"Outfit", "Montserrat", sans-serif',
  ];

  return baseCues.map((c, idx) => {
    const clean = c.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const key = clean.toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, '');
    const repeated = (freqMap.get(key) || 0) >= 2;
    const isShortPunchy = clean.length <= 30 && clean.split(/\s+/).length <= 5;
    const hasHookKeyword = CHORUS_HOOK_KEYWORDS.test(clean);
    const mode: 'verse' | 'chorus' =
      repeated || (isShortPunchy && hasHookKeyword) || idx % 4 === 2 ? 'chorus' : 'verse';

    const words = clean.split(/\s+/).filter(Boolean);
    const longestWord =
      words.reduce((best, cur) => (cur.length >= best.length ? cur : best), words[0] || '') || clean;
    const animClass = tSeriesAnims[idx % tSeriesAnims.length];
    const lyricColor =
      mode === 'chorus'
        ? chorusColors[idx % chorusColors.length]
        : verseColors[idx % verseColors.length];
    const cueFont =
      mode === 'chorus'
        ? chorusFonts[idx % chorusFonts.length]
        : verseFonts[idx % verseFonts.length];
    return {
      ...c,
      text: clean,
      mode,
      focusWord: longestWord.toUpperCase(),
      animClass,
      lyricColor,
      cueFont,
    };
  });
}

function estimateOstDurationLabel(track: MusicVideoItem): string {
  const seed = (track.songTitle?.length || 12) + (track.index || 1) * 19;
  const mins = 3 + (seed % 2);
  const secs = 12 + ((seed * 7) % 45);
  return `0${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDramaTitleWithYear(dramaTitle: string, releaseYear?: number | string): string {
  const cleanTitle = (dramaTitle || '').trim();
  const yr = releaseYear ? String(releaseYear).trim() : '';
  if (!yr) return cleanTitle;
  const escapedYr = yr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`\\(\\s*${escapedYr}\\s*\\)`).test(cleanTitle) || /\(\s*(?:19|20)\d{2}\s*\)$/.test(cleanTitle)) {
    return cleanTitle;
  }
  return `${cleanTitle} (${yr})`;
}

const MUSIC_WIKI_STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'tv', 'series', 'drama', 'film', 'movie', 'miniseries', 'season']);

function isStrictMusicWikiMatch(requestedTitle: string, wikiTitle?: string): boolean {
  if (!requestedTitle || !wikiTitle) return false;
  const norm = (s: string) => {
    const base = s
      .toLowerCase()
      .replace(/\((?:19|20)\d{2}\)/g, ' ')
      .replace(/\([^)]*(?:tv\s*series|television\s*series|web\s*series|miniseries|film|movie|season)[^)]*\)/gi, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = base.split(' ').filter(Boolean);
    const meaningful = words.filter((w) => !MUSIC_WIKI_STOP_WORDS.has(w));
    return { base, tokens: meaningful.length > 0 ? meaningful : words };
  };
  const req = norm(requestedTitle);
  const wik = norm(wikiTitle);
  if (!req.base || !wik.base) return false;
  if (req.base === wik.base) return true;
  const wikSet = new Set(wik.tokens);
  const allReqMatched = req.tokens.every((t) => wikSet.has(t));
  return allReqMatched && wik.tokens.length <= req.tokens.length + 1;
}

export const AsiaFlixMusicModal: React.FC<AsiaFlixMusicModalProps> = ({
  isOpen,
  onClose,
  dramas,
  initialMusicVideo,
  onOpenDrama,
  customLogoUrl,
  isInstalledApp,
  canBypassCaptureProtection = false,
  isAdminAuthenticated = false,
  onRequestInstallApp,
}) => {
  const effectiveInstalledApp = isInstalledApp ?? isRunningInInstalledApp();
  const transparentLogo = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);

  const allMusicVideos = useMemo(() => {
    const list: Array<{ track: MusicVideoItem; drama: DramaItem }> = [];
    const seen = new Set<string>();
    dramas.forEach((drama) => {
      (drama.musicVideos || []).forEach((mv) => {
        if (!mv || !mv.streamUrl || seen.has(mv.id)) return;
        seen.add(mv.id);
        list.push({ track: mv, drama });
      });
    });
    return list;
  }, [dramas]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<MusicFilterTab>('All');
  const [viewMode, setViewMode] = useState<'catalog' | 'watch'>('catalog');
  const [selectedEntry, setSelectedEntry] = useState<{ track: MusicVideoItem; drama: DramaItem } | null>(null);

  const filteredMusic = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMusicVideos.filter(({ track, drama }) => {
      if (filterTab === 'Hindi OST') {
        const isHindi =
          drama.defaultAudio === 'Hindi Dubbed' ||
          drama.availableAudios?.some((a) => a.toLowerCase().includes('hindi')) ||
          /hindi|pyar|dil|ishq|tum|tera|mera/i.test(`${track.songTitle} ${track.dramaTitle} ${track.subtitleText || ''}`);
        if (!isHindi) return false;
      } else if (filterTab === 'K-Drama OST') {
        const isKdrama =
          drama.category === 'K-Drama' ||
          /k-drama|korean/i.test(`${drama.category} ${drama.subCategory || ''} ${(drama.tags || []).join(' ')}`);
        if (!isKdrama) return false;
      } else if (filterTab === 'Fan Favorite') {
        if ((drama.rating || 0) < 9.0 && !(drama.isTrending || drama.isSpotlight)) return false;
      }

      if (!q) return true;
      return (
        track.songTitle.toLowerCase().includes(q) ||
        track.dramaTitle.toLowerCase().includes(q) ||
        (track.cast || drama.cast || []).some((c) => c.toLowerCase().includes(q)) ||
        (track.director || drama.director || '').toLowerCase().includes(q)
      );
    });
  }, [allMusicVideos, searchQuery, filterTab]);

  // Open to browsable Catalog Grid first; ONLY jump straight to Watch View if an explicit initialMusicVideo was passed
  useEffect(() => {
    if (!isOpen) {
      setSelectedEntry(null);
      setViewMode('catalog');
      return;
    }
    if (initialMusicVideo) {
      const matched =
        allMusicVideos.find((e) => e.track.id === initialMusicVideo.id) ||
        allMusicVideos.find((e) => e.track.dramaId === initialMusicVideo.dramaId) || {
          track: initialMusicVideo,
          drama:
            dramas.find((d) => d.id === initialMusicVideo.dramaId) || {
              id: initialMusicVideo.dramaId,
              title: initialMusicVideo.dramaTitle,
              category: 'Asian Movies',
              releaseYear: initialMusicVideo.releaseYear || 2026,
              status: 'Completed (Full Series)',
              rating: 9.4,
              poster: initialMusicVideo.thumbnailUrl || OFFICIAL_WATERMARK_LOGO_URL,
              backdrop: initialMusicVideo.thumbnailUrl || OFFICIAL_WATERMARK_LOGO_URL,
              synopsis: `${initialMusicVideo.songTitle} — Official OST Music Video`,
              cast: initialMusicVideo.cast || ['AsiaFlix Prime'],
              tags: ['Music Video', 'OST'],
              scheduleInfo: 'AsiaFlix Music',
              availableAudios: ['Original / Eng Sub'],
              defaultAudio: 'Original / Eng Sub',
              episodes: [],
              qualityBadge: '1080p FHD',
              telegramUrl: '',
            },
        };
      setSelectedEntry(matched);
      setViewMode('watch');
    } else {
      setSelectedEntry(null);
      setViewMode('catalog');
    }
  }, [isOpen, initialMusicVideo?.id]);

  const playerShellRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string>('');
  const [resolvedAudioSrc, setResolvedAudioSrc] = useState<string>('');
  const [isIframeMode, setIsIframeMode] = useState<boolean>(false);
  const [isLoadingStream, setIsLoadingStream] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [loadPercent, setLoadPercent] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasPlaybackStarted, setHasPlaybackStarted] = useState<boolean>(false);
  const hasPlaybackStartedRef = useRef<boolean>(false);
  const bufferingPausedRef = useRef<boolean>(false);
  const midBufferTimerRef = useRef<number | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [rawSrtCues, setRawSrtCues] = useState<SubtitleCue[]>([]);
  type MusicQualityOption = '1080p HD' | '720p' | '480p' | 'Auto';
  const [selectedQuality, setSelectedQuality] = useState<MusicQualityOption>('1080p HD');
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState<boolean>(false);
  const availableQualitiesRef = useRef<ExtractedQualityStream[]>([]);
  const pendingQualitySeekTimeRef = useRef<number | null>(null);
  const [playerControlsVisible, setPlayerControlsVisible] = useState<boolean>(true);
  const [wikiDetails, setWikiDetails] = useState<DramaWikiDetails | null>(null);
  const [wikiLoading, setWikiLoading] = useState<boolean>(false);
  const [sessionDataMb, setSessionDataMb] = useState<number>(0);
  const [networkDownlinkMbps, setNetworkDownlinkMbps] = useState<number>(() => {
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { downlink?: number } }).connection
        : undefined;
    return Number(conn?.downlink) || 12.4;
  });
  const controlsAutoHideTimerRef = useRef<number | null>(null);
  const lastTimeCommitMsRef = useRef<number>(0);
  const appInstallEnabled = useAppInstallEnabled();

  const clearMidBufferTimer = () => {
    if (midBufferTimerRef.current !== null) {
      window.clearTimeout(midBufferTimerRef.current);
      midBufferTimerRef.current = null;
    }
  };

  const activeTrack = viewMode === 'watch' ? selectedEntry?.track || null : null;
  const activeDrama = viewMode === 'watch' ? selectedEntry?.drama || null : null;

  const [activeEditProfile, setActiveEditProfile] = useState<VideoEditProfile | null>(() =>
    activeTrack ? getVideoEditForItem(`afm::${activeTrack.id}`) : null
  );

  useEffect(() => {
    const syncEdit = () => {
      setActiveEditProfile(activeTrack ? getVideoEditForItem(`afm::${activeTrack.id}`) : null);
    };
    syncEdit();
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, syncEdit);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, syncEdit);
  }, [activeTrack?.id]);

  useEffect(() => {
    if (!isOpen || viewMode !== 'watch' || !activeTrack) {
      setWikiDetails(null);
      setWikiLoading(false);
      return;
    }
    let cancelled = false;
    setWikiLoading(true);
    setWikiDetails(null);
    const lookupTitle = activeTrack.dramaTitle || activeDrama?.title || activeTrack.songTitle;
    void fetchDramaWikiDetails(lookupTitle).then((details) => {
      if (cancelled) return;
      const verified = details && isStrictMusicWikiMatch(lookupTitle, details.title) ? details : null;
      setWikiDetails(verified);
      setWikiLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, viewMode, activeTrack?.id, activeTrack?.dramaTitle, activeDrama?.title]);

  const scheduleControlsHide = (delayMs = 2000) => {
    if (controlsAutoHideTimerRef.current) {
      window.clearTimeout(controlsAutoHideTimerRef.current);
      controlsAutoHideTimerRef.current = null;
    }
    if (isPlaying) {
      controlsAutoHideTimerRef.current = window.setTimeout(() => {
        setPlayerControlsVisible(false);
      }, delayMs);
    }
  };

  const revealPlayerControlsTemporarily = () => {
    setPlayerControlsVisible(true);
    scheduleControlsHide(2000);
  };

  useEffect(() => {
    if (!isPlaying) {
      setPlayerControlsVisible(true);
      if (controlsAutoHideTimerRef.current) {
        window.clearTimeout(controlsAutoHideTimerRef.current);
        controlsAutoHideTimerRef.current = null;
      }
      return;
    }
    scheduleControlsHide(2000);
    return () => {
      if (controlsAutoHideTimerRef.current) {
        window.clearTimeout(controlsAutoHideTimerRef.current);
      }
    };
  }, [isPlaying, activeTrack?.id]);

  useEffect(() => {
    if (!isOpen || viewMode !== 'watch' || !isPlaying) return;
    const t = window.setInterval(() => {
      const conn =
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { connection?: { downlink?: number } }).connection
          : undefined;
      const mbps = Number(conn?.downlink) || 12.4;
      setNetworkDownlinkMbps(mbps);
      setSessionDataMb((prev) => prev + 0.14);
      trackStreamNetworkUsageMB(0.14);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isOpen, viewMode, isPlaying]);

  const drmShield = useDrmCaptureShield({
    active: isOpen && viewMode === 'watch' && !isIframeMode && isPlaying,
    isAdminBypass: canBypassCaptureProtection,
    videoRef,
    audioRef,
  });

  // Live Canvas Delogo Inpainting Loop when watermarkRemovalMasks exist
  useEffect(() => {
    const masks = activeEditProfile?.watermarkRemovalMasks;
    if (!isOpen || viewMode !== 'watch' || !masks || masks.length === 0) {
      if (delogoCanvasRef.current) {
        const ctx = delogoCanvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, delogoCanvasRef.current.width, delogoCanvasRef.current.height);
      }
      return;
    }
    let rafId = 0;
    const renderMask = () => {
      const vid = videoRef.current;
      const canvas = delogoCanvasRef.current;
      const shell = playerShellRef.current;
      if (vid && canvas && shell && vid.readyState >= 2) {
        const w = shell.clientWidth || 640;
        const h = shell.clientHeight || 360;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        paintDelogoOverlay(canvas, vid, masks);
      }
      rafId = window.requestAnimationFrame(renderMask);
    };
    rafId = window.requestAnimationFrame(renderMask);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, viewMode, activeEditProfile?.watermarkRemovalMasks, activeTrack?.id]);

  // Resolve video FIRST cleanly without blocking on external audio or subtitles!
  useEffect(() => {
    if (!isOpen || viewMode !== 'watch' || !activeTrack) return;
    let cancelled = false;
    setIsLoadingStream(true);
    setIsBuffering(false);
    clearMidBufferTimer();
    hasPlaybackStartedRef.current = false;
    setHasPlaybackStarted(false);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setRawSrtCues([]);
    setResolvedAudioSrc('');
    setIsQualityMenuOpen(false);
    availableQualitiesRef.current = [];
    pendingQualitySeekTimeRef.current = null;

    const pickStreamForQuality = (
      streams: ExtractedQualityStream[],
      pref: MusicQualityOption
    ): string => {
      if (!streams || streams.length === 0) return '';
      const sorted = [...streams].sort((a, b) => (b.height || 0) - (a.height || 0));
      if (pref === 'Auto' || pref === '1080p HD') {
        return sorted[0]?.proxiedUrl || sorted[0]?.url || '';
      }
      if (pref === '720p') {
        const hit =
          sorted.find((s) => (s.height || 0) <= 720 && (s.height || 0) >= 540) ||
          sorted.find((s) => (s.height || 0) <= 720) ||
          sorted[0];
        return hit?.proxiedUrl || hit?.url || '';
      }
      const low =
        sorted.find((s) => (s.height || 0) <= 480 && (s.height || 0) >= 360) ||
        sorted[sorted.length - 1];
      return low?.proxiedUrl || low?.url || '';
    };

    const loadVideoFirst = async () => {
      const meta = resolveUniversalVideoSource(activeTrack.streamUrl, 0);
      let finalVid = meta.src;
      let useIframe = meta.type === 'iframe';

      if (meta.asyncProvider?.provider === 'archive') {
        const streams = await resolveArchiveOrgMultiQualityStreams(meta.asyncProvider.id);
        availableQualitiesRef.current = streams;
        const picked = pickStreamForQuality(streams, selectedQuality);
        if (picked) {
          finalVid = picked;
          useIframe = false;
        }
      } else if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
        const res = await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
        availableQualitiesRef.current = res.streams || [];
        const picked = pickStreamForQuality(res.streams || [], selectedQuality);
        const best = picked || res.proxiedHlsUrl || '';
        if (best) {
          finalVid = best;
          useIframe = false;
        }
      }

      if (cancelled) return;
      setResolvedVideoSrc(finalVid);
      setIsIframeMode(useIframe);
      setIsLoadingStream(false);
    };

    const loadExternalAudioAsync = async () => {
      if (!activeTrack.audioUrl) return;
      try {
        const resAud = await resolveExternalAudioStream(activeTrack.audioUrl);
        if (!cancelled && resAud.ok && resAud.src) {
          setResolvedAudioSrc(resAud.src);
        }
      } catch {}
    };

    const loadLyricsAsync = async () => {
      if (!activeTrack.subtitleUrl) return;
      try {
        const normSub = normalizeSubtitleUrl(activeTrack.subtitleUrl);
        const txt = await fetchSubtitleTextWithFallback(normSub);
        if (!cancelled && txt) {
          const parsed = parseSrtOrVttContent(txt);
          if (parsed.length > 0) setRawSrtCues(parsed);
        }
      } catch {}
    };

    void loadVideoFirst();
    void loadExternalAudioAsync();
    void loadLyricsAsync();

    return () => {
      cancelled = true;
    };
  }, [isOpen, viewMode, activeTrack?.id]);

  // Prewarm next & previous playlist tracks with 256KB Range fetches
  useEffect(() => {
    if (!isOpen || viewMode !== 'watch' || !activeTrack || allMusicVideos.length === 0) return;
    const idx = allMusicVideos.findIndex((e) => e.track.id === activeTrack.id);
    if (idx < 0) return;
    const nextEntry = allMusicVideos[(idx + 1) % allMusicVideos.length];
    const prevEntry = allMusicVideos[(idx - 1 + allMusicVideos.length) % allMusicVideos.length];
    if (nextEntry?.track.streamUrl) prewarmMediaRange256KB(nextEntry.track.streamUrl);
    if (prevEntry?.track.streamUrl && prevEntry.track.id !== nextEntry?.track.id) {
      prewarmMediaRange256KB(prevEntry.track.streamUrl);
    }
  }, [isOpen, viewMode, activeTrack?.id, allMusicVideos]);

  // Attach HLS / MP4 src to <video> and start immediately
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !resolvedVideoSrc || isIframeMode || viewMode !== 'watch') return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (/\.m3u8(\?|$)/i.test(resolvedVideoSrc) && Hls.isSupported()) {
      const hls = new Hls(TURBO_HLS_CONFIG);
      hls.loadSource(resolvedVideoSrc);
      hls.attachMedia(vid);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setIsLoadingStream(false);
        vid.play().catch(() => {});
      });
      hlsRef.current = hls;
    } else {
      vid.src = resolvedVideoSrc;
    }

    vid.muted = Boolean(resolvedAudioSrc) || isMuted;
    vid.play().catch(() => {});

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [resolvedVideoSrc, isIframeMode, viewMode]);

  useEffect(() => {
    if (!isLoadingStream && !isBuffering) {
      setLoadPercent(100);
      return;
    }
    setLoadPercent((p) => (p >= 98 ? 1 : Math.max(1, p)));
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { downlink?: number } }).connection
        : undefined;
    const downlink = Number(conn?.downlink) || 5;
    const stepMs = downlink >= 10 ? 90 : downlink >= 4 ? 140 : 220;
    const stepSize = downlink >= 10 ? 6 : downlink >= 4 ? 4 : 2;
    const timer = window.setInterval(() => {
      setLoadPercent((prev) => {
        if (prev >= 94) return 94;
        return Math.min(94, prev + stepSize);
      });
    }, stepMs);
    const watchdog = window.setInterval(() => {
      const vid = videoRef.current;
      if (vid && vid.currentTime > 0 && !vid.paused && !vid.ended && vid.readyState >= 2) {
        clearMidBufferTimer();
        setLoadPercent(100);
        setIsLoadingStream(false);
        setIsBuffering(false);
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(watchdog);
    };
  }, [isLoadingStream, isBuffering, activeTrack?.id, clearMidBufferTimer]);

  useEffect(() => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (vid) {
      vid.muted = Boolean(resolvedAudioSrc) || isMuted;
    }
    if (aud) {
      aud.muted = isMuted;
    }
  }, [resolvedAudioSrc, isMuted]);

  const kineticCues = useMemo(
    () => classifyKineticCues(rawSrtCues, duration, activeTrack?.subtitleText),
    [rawSrtCues, duration, activeTrack?.subtitleText]
  );

  const activeCueIndex = useMemo(() => {
    if (currentTime <= 0.05) return -1;
    return kineticCues.findIndex((c) => currentTime >= c.start && currentTime <= c.end);
  }, [kineticCues, currentTime]);

  const activeKineticCue = useMemo(() => {
    if (activeCueIndex < 0) return null;
    return kineticCues[activeCueIndex] || null;
  }, [kineticCues, activeCueIndex]);

  const seriesLyricFont = useMemo(() => {
    const SERIES_FONTS = [
      '"Playfair Display", Georgia, serif',
      '"Cormorant Garamond", Georgia, serif',
      '"Cinzel", Georgia, serif',
      '"Poppins", sans-serif',
      '"Outfit", sans-serif',
      '"Montserrat", sans-serif',
      '"Dancing Script", cursive',
    ];
    const songIndexFromList = activeTrack
      ? allMusicVideos.findIndex((e) => e.track.id === activeTrack.id)
      : -1;
    const songIndex =
      songIndexFromList >= 0
        ? songIndexFromList
        : Math.max(0, Number(activeTrack?.index || 0));
    return SERIES_FONTS[Math.abs(songIndex) % SERIES_FONTS.length];
  }, [activeTrack?.id, activeTrack?.index, allMusicVideos]);

  const activeKineticStyleMeta = useMemo(() => {
    if (activeCueIndex < 0 || !activeKineticCue) return null;
    const FACE_SAFE_POSITIONS = [
      'bottom-6 right-5 text-right max-w-[70%]',
      'top-[58%] left-5 text-left max-w-[42%]',
      'bottom-5 inset-x-10 text-center',
      'top-[58%] right-5 text-right max-w-[42%]',
      'bottom-6 left-5 text-left max-w-[70%]',
      'top-4 left-5 text-left max-w-[48%]',
      'bottom-12 right-6 text-right max-w-[60%]',
      'top-4 right-5 text-right max-w-[48%]',
    ] as const;
    const LINE_COLORS = [
      '#FACC15',
      '#FB7185',
      '#38BDF8',
      '#34D399',
      '#FDBA74',
      '#C084FC',
      '#FFFFFF',
    ] as const;

    const posClass = FACE_SAFE_POSITIONS[activeCueIndex % 8];
    const colorHex = LINE_COLORS[activeCueIndex % 7];
    const animMode = activeCueIndex % 4; // 0: Typewriter, 1: Curtain Wipe, 2: Soft-to-Bright Bloom, 3: Floating Wave
    const span = Math.max(0.45, activeKineticCue.end - activeKineticCue.start);
    const writeDuration = Math.min(1.65, span * 0.78);
    const writeRatio = Math.min(1, Math.max(0.06, (currentTime - activeKineticCue.start) / writeDuration));
    const typedCount = Math.max(1, Math.ceil(activeKineticCue.text.length * writeRatio));

    return {
      posClass,
      colorHex,
      animMode,
      typedText: activeKineticCue.text.slice(0, typedCount),
      isStillTyping: typedCount < activeKineticCue.text.length,
    };
  }, [activeCueIndex, activeKineticCue, currentTime]);

  const showOpeningTitleCard = Boolean(activeTrack && !isPlaying && !hasPlaybackStarted && currentTime <= 0.05);

  const handleMusicQualityChange = (nextQ: MusicQualityOption) => {
    setSelectedQuality(nextQ);
    setIsQualityMenuOpen(false);
    revealPlayerControlsTemporarily();

    const hls = hlsRef.current;
    if (hls && hls.levels && hls.levels.length > 0) {
      if (nextQ === 'Auto') {
        hls.currentLevel = -1;
      } else {
        const targetHeight = nextQ === '1080p HD' ? 1080 : nextQ === '720p' ? 720 : 480;
        let bestIdx = 0;
        let bestScore = Infinity;
        hls.levels.forEach((lvl, idx) => {
          const h = lvl.height || 0;
          const diff = nextQ === '1080p HD' ? Math.abs(h - 1080) : h <= targetHeight ? targetHeight - h : 10000 + (h - targetHeight);
          if (diff < bestScore) {
            bestScore = diff;
            bestIdx = idx;
          }
        });
        hls.currentLevel = bestIdx;
      }
      return;
    }

    const streams = availableQualitiesRef.current;
    if (streams && streams.length > 0 && !isIframeMode) {
      const sorted = [...streams].sort((a, b) => (b.height || 0) - (a.height || 0));
      let chosen = sorted[0];
      if (nextQ === '720p') {
        chosen = sorted.find((s) => (s.height || 0) <= 720 && (s.height || 0) >= 540) || sorted.find((s) => (s.height || 0) <= 720) || sorted[0];
      } else if (nextQ === '480p') {
        chosen = sorted.find((s) => (s.height || 0) <= 480 && (s.height || 0) >= 360) || sorted[sorted.length - 1];
      }
      const nextUrl = chosen?.proxiedUrl || chosen?.url || '';
      if (nextUrl && nextUrl !== resolvedVideoSrc) {
        if (videoRef.current) {
          pendingQualitySeekTimeRef.current = videoRef.current.currentTime || 0;
        }
        setResolvedVideoSrc(nextUrl);
      }
    }
  };

  const syncAudioWithVideo = () => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (!vid || !aud || !resolvedAudioSrc) return;
    const lipOffset = activeEditProfile?.lipSyncOffsetSec || 0;
    const targetAudTime = Math.max(0, vid.currentTime + lipOffset);
    if (Math.abs(aud.currentTime - targetAudTime) > 0.45) {
      try {
        aud.currentTime = targetAudTime;
      } catch {}
    }
    const boostVol = Math.min(1, Math.max(0.1, (activeEditProfile?.audioGainBoost || 100) / 100));
    aud.volume = isMuted ? 0 : boostVol;
    if (vid.readyState >= 2 && !vid.paused) {
      if (aud.paused) {
        aud.play().catch(() => {});
      }
    } else if (!aud.paused) {
      aud.pause();
    }
  };

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
      audioRef.current?.pause();
    }
  };

  const handleSeekTo = (nextSec: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const clamped = Math.max(0, Math.min(duration || 9999, nextSec));
    vid.currentTime = clamped;
    setCurrentTime(clamped);
    if (audioRef.current && resolvedAudioSrc) {
      try {
        audioRef.current.currentTime = Math.max(0, clamped + (activeEditProfile?.lipSyncOffsetSec || 0));
      } catch {}
    }
  };

  const handleNextPrevTrack = (dir: -1 | 1) => {
    if (allMusicVideos.length === 0 || !selectedEntry) return;
    const idx = allMusicVideos.findIndex((e) => e.track.id === selectedEntry.track.id);
    if (idx < 0) return;
    const nextIdx = (idx + dir + allMusicVideos.length) % allMusicVideos.length;
    setSelectedEntry(allMusicVideos[nextIdx]);
    setViewMode('watch');
  };

  const handleSelectSongFromCatalog = (entry: { track: MusicVideoItem; drama: DramaItem }) => {
    setSelectedEntry(entry);
    setViewMode('watch');
    setSessionDataMb(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToCatalog = () => {
    videoRef.current?.pause();
    audioRef.current?.pause();
    setIsPlaying(false);
    setSelectedEntry(null);
    setViewMode('catalog');
  };

  const handleFullscreen = async () => {
    const el = playerShellRef.current;
    if (!el) return;
    const orient = (screen as unknown as {
      orientation?: { lock?: (m: string) => Promise<void>; unlock?: () => void };
    }).orientation;
    if (!document.fullscreenElement) {
      try {
        await el.requestFullscreen?.();
      } catch {}
      try {
        await orient?.lock?.('landscape');
      } catch {}
      setIsFullscreen(true);
    } else {
      try {
        orient?.unlock?.();
      } catch {}
      try {
        await document.exitFullscreen?.();
      } catch {}
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFs = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive) {
        try {
          (screen as unknown as { orientation?: { unlock?: () => void } }).orientation?.unlock?.();
        } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  if (!isOpen) return null;

  const activeCast = (activeTrack?.cast?.length ? activeTrack.cast : activeDrama?.cast || []).slice(0, 4);

  const musicModalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Music Studio"
      onWheel={(e) => e.stopPropagation()}
      className={`fixed inset-0 z-[99999] text-white flex flex-col overflow-y-auto overscroll-contain touch-pan-y ${
        viewMode === 'watch' && activeTrack && allMusicVideos.length > 0
          ? 'bg-[#070811]'
          : 'bg-[#070811]/90 backdrop-blur-2xl'
      }`}
    >
      {/* Clean 3-Part Glass Top Studio Header */}
      <header className="sticky top-0 z-40 h-13 px-3 sm:px-6 bg-white/[0.06] backdrop-blur-2xl border-b border-white/10 grid grid-cols-3 items-center gap-2 shrink-0">
        <div className="flex items-center justify-start min-w-0">
          {viewMode === 'watch' ? (
            <button
              type="button"
              onClick={handleBackToCatalog}
              className="px-2.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Songs</span>
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 w-52">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs, series, cast..."
                className="bg-transparent outline-none text-xs text-white placeholder:text-zinc-500 w-full"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-center min-w-0">
          <h1 className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-1.5 truncate">
            <span>🎵</span>
            <span className="truncate">AsiaFlix Music</span>
          </h1>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          {viewMode === 'watch' && (
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 w-44">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs..."
                className="bg-transparent outline-none text-xs text-white placeholder:text-zinc-500 w-full"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              videoRef.current?.pause();
              audioRef.current?.pause();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-[#e50914] border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Close Music Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {allMusicVideos.length === 0 ? (
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 flex-1">
          <div className="p-10 rounded-3xl bg-white/[0.06] backdrop-blur-xl border border-white/10 text-center space-y-3 my-8">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#e50914]/15 border border-[#ff1e56]/40 flex items-center justify-center">
              <Disc3 className="w-8 h-8 text-[#ff1e56] animate-spin" style={{ animationDuration: '5s' }} />
            </div>
            <h2 className="text-lg font-black text-white">No Music Videos Added Yet</h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
              {isAdminAuthenticated
                ? 'Add AFM1(Song Title) = https://... inside your Google Sheet Clips column with matching Audio, Thumbnail & Subtitle columns to unlock Kinetic Lyric Videos.'
                : 'New official drama soundtracks & lyric videos will appear here shortly.'}
            </p>
          </div>
        </div>
      ) : viewMode === 'catalog' || !activeTrack ? (
        <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 space-y-5 flex-1">
          {/* Mobile Search Bar */}
          <div className="sm:hidden flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] border border-white/10">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, series, cast..."
              className="bg-transparent outline-none text-xs text-white placeholder:text-zinc-500 w-full"
            />
          </div>
          {/* ================= VIEW 1: 16:9 MUSIC CATALOG GRID (NO AUTO-PLAY ON OPEN) ================= */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {(['All', 'Hindi OST', 'K-Drama OST', 'Fan Favorite'] as MusicFilterTab[]).map((tab) => {
                  const active = filterTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilterTab(tab)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-black border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white border-[#ff4d6d] shadow-[0_0_16px_rgba(229,9,20,0.4)]'
                          : 'bg-white/[0.06] backdrop-blur-xl hover:bg-white/[0.12] text-zinc-300 border-white/10'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-bold text-zinc-400 tabular-nums">
                {filteredMusic.length} Official Soundtracks
              </span>
            </div>

            {filteredMusic.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/10 text-center text-sm text-zinc-400">
                No music videos match &quot;{searchQuery || filterTab}&quot;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredMusic.map(({ track, drama }) => {
                  const metrics = getDynamicVideoEngagement({
                    itemId: `music:${track.id}`,
                    rating: drama.rating ?? 9.2,
                    releasedAtMs: Date.UTC(Number(track.releaseYear || drama.releaseYear || 2025), 0, 1),
                    titleSeed: `${track.songTitle} • ${track.dramaTitle}`,
                    isShortClip: false,
                  });
                  const cardCast = (track.cast?.length ? track.cast : drama.cast || []).slice(0, 2).join(', ');
                  const thumb = track.thumbnailUrl || drama.thumbnailUrl || drama.backdrop || drama.poster;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => handleSelectSongFromCatalog({ track, drama })}
                      className="group text-left rounded-2xl bg-white/[0.06] backdrop-blur-xl hover:bg-white/[0.12] border border-white/10 hover:border-[#ff1e56]/60 p-3 transition-all cursor-pointer space-y-3 shadow-lg hover:shadow-[0_14px_34px_rgba(229,9,20,0.2)]"
                    >
                      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-zinc-900 border border-white/10">
                        <img
                          src={thumb}
                          alt={track.songTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-[center_18%] group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-[9.5px] font-black uppercase tracking-wider shadow">
                          🎵 OFFICIAL OST
                        </span>
                        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-white text-[10px] font-mono font-bold tabular-nums">
                          {estimateOstDurationLabel(track)}
                        </span>
                        <div className="absolute inset-0 flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] flex items-center justify-center shadow-[0_0_24px_rgba(229,9,20,0.75)] group-hover:scale-110 transition-transform">
                            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1 px-0.5">
                        <h3 className="text-sm sm:text-base font-black text-white line-clamp-1 group-hover:text-[#ff4d6d] transition-colors">
                          {track.songTitle}
                        </h3>
                        <p className="text-xs font-bold text-[#ff7a00] truncate">
                          {formatDramaTitleWithYear(track.dramaTitle, track.releaseYear || drama.releaseYear)}
                        </p>
                        {cardCast && (
                          <p className="text-[11px] text-zinc-400 truncate">
                            {cardCast}
                          </p>
                        )}
                        <div className="flex items-center gap-3 text-[11px] font-semibold text-zinc-400 pt-1 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Eye className="w-3 h-3 text-zinc-400" />
                            <span>{formatCompactMetric(metrics.viewsCount)} views</span>
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-rose-300">
                            <ThumbsUp className="w-3 h-3" />
                            <span>{formatCompactMetric(metrics.likes)}</span>
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ================= VIEW 2: PINNED EDGE-TO-EDGE FULL-WIDTH RECTANGLE PLAYER + SCROLLABLE PLAYLIST BELOW ================= */
        <>
          <div className="shrink-0 max-md:sticky max-md:top-0 max-md:z-30 md:relative w-full bg-black border-b border-white/10 shadow-[0_14px_40px_rgba(0,0,0,0.92)]">
            <div
              ref={playerShellRef}
              onMouseMove={revealPlayerControlsTemporarily}
              onPointerMove={revealPlayerControlsTemporarily}
              onTouchStart={revealPlayerControlsTemporarily}
              onClick={revealPlayerControlsTemporarily}
              className={`afp-keep-dark relative overflow-hidden bg-black group select-none flex items-center justify-center rounded-none ${
                isFullscreen
                  ? 'w-screen h-screen'
                  : 'w-full aspect-video md:max-w-5xl md:mx-auto'
              }`}
            >
              <div className="relative w-full h-full mx-auto my-auto overflow-hidden flex items-center justify-center bg-black rounded-none">
                    {isIframeMode ? (
                      <iframe
                        src={resolvedVideoSrc}
                        title={activeTrack.songTitle}
                        allow="autoplay; fullscreen; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <video
                        ref={videoRef}
                        poster={hasPlaybackStarted ? undefined : activeTrack.thumbnailUrl}
                        playsInline
                        preload="auto"
                        autoPlay
                        style={{
                          filter: [
                            buildVideoEditCssFilter(activeEditProfile),
                            selectedQuality === '1080p HD' ? 'contrast(1.05) saturate(1.08)' : '',
                          ]
                            .filter(Boolean)
                            .join(' ') || undefined,
                          transform: buildVideoTransformStyle(activeEditProfile).transform,
                          clipPath: buildVideoTransformStyle(activeEditProfile).clipPath,
                          opacity: buildVideoTransformStyle(activeEditProfile).opacity,
                        }}
                        onClick={handleTogglePlay}
                        onLoadStart={() => {
                          if (!hasPlaybackStartedRef.current) {
                            setIsLoadingStream(true);
                            setLoadPercent(1);
                          }
                        }}
                        onLoadedMetadata={(e) => {
                          const vid = e.currentTarget;
                          setDuration(vid.duration || 0);
                          if (pendingQualitySeekTimeRef.current !== null && pendingQualitySeekTimeRef.current > 0) {
                            try {
                              vid.currentTime = pendingQualitySeekTimeRef.current;
                            } catch {}
                            pendingQualitySeekTimeRef.current = null;
                          } else if (activeEditProfile?.trimStartSec && vid.currentTime < activeEditProfile.trimStartSec) {
                            try {
                              vid.currentTime = activeEditProfile.trimStartSec;
                            } catch {}
                          }
                          setLoadPercent((p) => Math.max(p, 48));
                        }}
                        onProgress={(e) => {
                          const vid = e.currentTarget;
                          if (vid.duration > 0 && vid.buffered.length > 0) {
                            const end = vid.buffered.end(vid.buffered.length - 1);
                            const pct = Math.min(95, Math.round((end / vid.duration) * 100));
                            setLoadPercent((p) => Math.max(p, pct));
                          }
                        }}
                        onCanPlay={(e) => {
                          const vid = e.currentTarget;
                          setLoadPercent(100);
                          setIsLoadingStream(false);
                          clearMidBufferTimer();
                          setIsBuffering(false);
                          if (vid.paused && (!hasPlaybackStartedRef.current || bufferingPausedRef.current)) {
                            bufferingPausedRef.current = false;
                            vid.play().catch(() => {});
                          }
                          syncAudioWithVideo();
                        }}
                        onWaiting={() => {
                          const v = videoRef.current;
                          if (v && v.readyState < 3 && !v.paused) {
                            clearMidBufferTimer();
                            audioRef.current?.pause();
                            midBufferTimerRef.current = window.setTimeout(() => {
                              const vidNow = videoRef.current;
                              if (vidNow && vidNow.readyState < 3 && !vidNow.paused && !vidNow.ended) {
                                setLoadPercent((p) => (p >= 98 || p <= 1 ? 18 : p));
                                setIsBuffering(true);
                              }
                            }, 450);
                          }
                        }}
                        onStalled={() => {
                          const v = videoRef.current;
                          if (v && v.readyState < 3 && !v.paused) {
                            clearMidBufferTimer();
                            audioRef.current?.pause();
                            midBufferTimerRef.current = window.setTimeout(() => {
                              const vidNow = videoRef.current;
                              if (vidNow && vidNow.readyState < 3 && !vidNow.paused && !vidNow.ended) {
                                setLoadPercent((p) => (p >= 98 || p <= 1 ? 18 : p));
                                setIsBuffering(true);
                              }
                            }, 550);
                          }
                        }}
                        onSeeking={() => {
                          audioRef.current?.pause();
                        }}
                        onSeeked={() => {
                          clearMidBufferTimer();
                          setIsBuffering(false);
                          syncAudioWithVideo();
                        }}
                        onPlaying={() => {
                          hasPlaybackStartedRef.current = true;
                          bufferingPausedRef.current = false;
                          setHasPlaybackStarted(true);
                          setIsPlaying(true);
                          setLoadPercent(100);
                          setIsLoadingStream(false);
                          clearMidBufferTimer();
                          setIsBuffering(false);
                          syncAudioWithVideo();
                        }}
                        onPlay={() => {
                          bufferingPausedRef.current = false;
                          setIsPlaying(true);
                          syncAudioWithVideo();
                        }}
                        onPause={() => {
                          setIsPlaying(false);
                          clearMidBufferTimer();
                          if (!bufferingPausedRef.current) {
                            setIsBuffering(false);
                          }
                          audioRef.current?.pause();
                        }}
                        onTimeUpdate={(e) => {
                          const vid = e.currentTarget;
                          const ct = vid.currentTime || 0;
                          if (
                            activeEditProfile?.trimEndSec &&
                            activeEditProfile.trimEndSec > (activeEditProfile.trimStartSec || 0) &&
                            ct >= activeEditProfile.trimEndSec
                          ) {
                            handleNextPrevTrack(1);
                            return;
                          }
                          if (vid.currentTime > 0 && !vid.paused && !vid.ended && vid.readyState >= 2) {
                            clearMidBufferTimer();
                            setLoadPercent(100);
                            setIsBuffering(false);
                            setIsLoadingStream(false);
                          } else if (vid.readyState >= 2) {
                            clearMidBufferTimer();
                            setIsBuffering(false);
                            setIsLoadingStream(false);
                          }
                          const nowMs = Date.now();
                          if (nowMs - lastTimeCommitMsRef.current >= 60 || vid.paused) {
                            lastTimeCommitMsRef.current = nowMs;
                            syncAudioWithVideo();
                            setCurrentTime(ct);
                          }
                        }}
                        onEnded={() => handleNextPrevTrack(1)}
                        className={`w-full h-full cursor-pointer transform-gpu ${
                          isFullscreen ? 'object-contain bg-black' : 'object-cover'
                        }`}
                      />
                    )}

                    <canvas ref={delogoCanvasRef} className="pointer-events-none absolute inset-0 w-full h-full z-15" />

                    {resolvedAudioSrc && (
                      <audio
                        ref={audioRef}
                        src={resolvedAudioSrc}
                        preload="auto"
                        onCanPlay={() => syncAudioWithVideo()}
                        onError={() => setResolvedAudioSrc('')}
                        className="hidden"
                      />
                    )}

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45" />

                    {/* Auto-Hiding Tiny Frosted-Glass Live Network Speed Pill (Admin Only) */}
                    {isAdminAuthenticated && (
                      <div
                        className={`pointer-events-none absolute top-2.5 left-3 z-30 text-[9px] px-2 py-0.5 bg-black/20 backdrop-blur-sm border border-white/10 rounded-full text-white/65 flex items-center gap-1 font-medium tabular-nums transition-opacity duration-300 ${
                          playerControlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        <span className="w-1 h-1 rounded-full bg-emerald-400" />
                        <span>{(networkDownlinkMbps / 8).toFixed(1)} MB/s</span>
                        <span className="opacity-50">•</span>
                        <span>{sessionDataMb.toFixed(1)} MB</span>
                      </div>
                    )}

                    {drmShield.isTimerRunning && !canBypassCaptureProtection && (
                      <div className="pointer-events-none absolute top-12 right-3 z-40 px-2.5 py-1 rounded-full bg-red-950/90 border border-[#ff1e56]/70 text-white text-[10px] font-black flex items-center gap-1.5 tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-[#ff1e56]" />
                        <span>🔴 REC Support Quota: {drmShield.formattedRemaining}</span>
                      </div>
                    )}

                    {activeEditProfile?.brandWatermarkCorner !== 'hidden' && (
                      <AnimatedChannelLogo src={transparentLogo} alt="AsiaFlix Music" />
                    )}

                    {(isLoadingStream || isBuffering) && !isIframeMode && (
                      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-black/45 backdrop-blur-sm">
                        <div className="w-12 h-12 rounded-full border-2 border-white/15 border-t-[#ff1e56] border-r-[#ff7a00] animate-spin" />
                        <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] font-black tracking-wide text-white tabular-nums">
                          Loading {Math.min(100, Math.max(1, loadPercent))}%
                        </span>
                      </div>
                    )}

                    {!isPlaying && !isLoadingStream && !isBuffering && !isIframeMode && (
                      <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          aria-label="Play"
                          className="pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/45 backdrop-blur-md border border-white/30 flex items-center justify-center text-white shadow-xl cursor-pointer hover:scale-105 transition-transform"
                        >
                          <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white ml-0.5" />
                        </button>
                      </div>
                    )}

                    {showOpeningTitleCard && !isIframeMode && (
                      <div className="pointer-events-none absolute inset-0 z-20 p-4 sm:p-8 flex flex-col justify-between bg-gradient-to-tr from-black/70 via-transparent to-transparent">
                        <div className="self-start border-y border-white/55 px-2.5 py-1 backdrop-blur-[2px]">
                          <span className="text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.28em] text-amber-100">
                            {activeTrack.dramaTitle} • ORIGINAL SOUNDTRACK
                          </span>
                        </div>
                        <div className="pb-10 self-start">
                          {activeCast.length > 0 && (
                            <p className="text-[10px] sm:text-xs font-medium text-white/80 tracking-wide">
                              {activeCast.slice(0, 3).join(' • ')}
                              {activeTrack.releaseYear ? ` • ${activeTrack.releaseYear}` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {activeKineticCue && activeKineticStyleMeta && !isIframeMode ? (
                      <div
                        className={`pointer-events-none absolute z-25 bg-transparent ${activeKineticStyleMeta.posClass}`}
                      >
                        <p
                          key={`lyric-${activeKineticCue.id}-${activeKineticStyleMeta.animMode}`}
                          style={{
                            fontFamily: seriesLyricFont,
                            fontWeight: 600,
                            color: activeKineticStyleMeta.colorHex,
                            textShadow: '0 2px 12px rgba(0,0,0,0.92), 0 0 18px rgba(0,0,0,0.65)',
                          }}
                          className={`bg-transparent font-semibold text-sm sm:text-lg leading-snug tracking-wide select-none ${
                            activeKineticStyleMeta.animMode === 1
                              ? 'afp-lyric-curtain'
                              : activeKineticStyleMeta.animMode === 2
                              ? 'afp-lyric-bloom'
                              : ''
                          }`}
                        >
                          {activeKineticStyleMeta.animMode === 0 ? (
                            <>
                              <span>{activeKineticStyleMeta.typedText}</span>
                              {activeKineticStyleMeta.isStillTyping && (
                                <span
                                  style={{ color: activeKineticStyleMeta.colorHex }}
                                  className="inline-block ml-0.5 opacity-90 animate-pulse"
                                >
                                  |
                                </span>
                              )}
                            </>
                          ) : activeKineticStyleMeta.animMode === 3 ? (
                            activeKineticCue.text.split(/\s+/).filter(Boolean).map((word, wIdx) => (
                              <span
                                key={`lw-${activeKineticCue.id}-${wIdx}`}
                                style={{ animationDelay: `${wIdx * 65}ms` }}
                                className="afp-lyric-word-float mr-1.5 last:mr-0"
                              >
                                {word}
                              </span>
                            ))
                          ) : (
                            activeKineticCue.text
                          )}
                        </p>
                      </div>
                    ) : (
                      !isIframeMode &&
                      !isLoadingStream &&
                      !isBuffering &&
                      hasPlaybackStarted &&
                      kineticCues.length > 0 &&
                      currentTime > 0.25 && (
                        <div className="pointer-events-none absolute bottom-7 left-5 z-25 bg-transparent">
                          <p
                            style={{
                              fontFamily: seriesLyricFont,
                              fontWeight: 600,
                              color: '#FB7185',
                              textShadow: '0 2px 12px rgba(0,0,0,0.92)',
                            }}
                            className="bg-transparent italic font-semibold text-xs sm:text-sm tracking-wider opacity-85 animate-pulse select-none"
                          >
                            Music...
                          </p>
                        </div>
                      )
                    )}

                    {/* Screen Recording Prompt Modal (6-Min Support Quota) */}
                    {drmShield.isRecordingPromptOpen && !drmShield.isQuotaExhausted && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute inset-0 z-[88] bg-black/75 backdrop-blur-xl flex flex-col items-center justify-center p-5 text-center select-none"
                      >
                        <div className="max-w-md w-full rounded-2xl bg-[#0b0d17]/80 backdrop-blur-2xl border border-[#ff1e56]/55 p-5 space-y-3">
                          <Camera className="w-7 h-7 text-[#ff1e56] mx-auto" />
                          <h4 className="text-sm font-black text-white">
                            🎥 Screen Recording Detected — Daily Support Quota
                          </h4>
                          <p className="text-xs text-zinc-300 leading-relaxed">
                            You have <strong className="text-amber-300 tabular-nums">{drmShield.formattedRemaining}</strong> (out of 6:00 minutes/day) of screen recording allowed today so you can record and report any app issue to support.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                drmShield.confirmStartRecordingTimer();
                                videoRef.current?.play().catch(() => {});
                              }}
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black cursor-pointer"
                            >
                              ▶ Continue &amp; Start 6-Min Recording Timer
                            </button>
                            <button
                              type="button"
                              onClick={() => drmShield.dismissPrompt()}
                              className="px-3.5 py-2 rounded-xl bg-white/10 text-xs font-bold text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {(drmShield.isQuotaExhausted || drmShield.isBlackoutActive) && (
                      <div
                        onClick={() => drmShield.dismissBlackout()}
                        className="absolute inset-0 z-[90] bg-[#000000] flex flex-col items-center justify-center p-6 text-center select-none"
                      >
                        <ShieldAlert className="w-10 h-10 text-[#ff1e56] mb-3" />
                        <p className="text-sm font-black text-white">
                          🛡️ Daily Screen Recording Limit Reached (6 Min / Day)
                        </p>
                        <p className="text-xs text-zinc-400 max-w-sm mt-1">
                          Your 5–7 minute daily screen-recording allowance for reporting issues has been used for today. Please stop your screen recorder to resume watching.
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            drmShield.dismissBlackout();
                          }}
                          className="mt-4 px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-bold text-white cursor-pointer"
                        >
                          Check Status / Resume
                        </button>
                      </div>
                    )}

                    {/* Slim Frosted Control Bar (Auto-Hides cleanly after 2000ms when playing) */}
                    {!isIframeMode && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          revealPlayerControlsTemporarily();
                        }}
                        className={`absolute inset-x-0 bottom-0 z-30 transition-all duration-300 ${
                          playerControlsVisible || !isPlaying
                            ? 'opacity-100 translate-y-0'
                            : 'opacity-0 translate-y-4 pointer-events-none'
                        }`}
                      >
                        <input
                          type="range"
                          min={0}
                          max={Math.max(1, duration)}
                          step={0.1}
                          value={Math.min(currentTime, duration || 1)}
                          onChange={(e) => handleSeekTo(parseFloat(e.target.value))}
                          className="block w-full h-1 accent-[#ff1e56] cursor-pointer bg-white/10"
                          aria-label="Music track timeline"
                        />
                        <div className="h-9 px-2.5 sm:px-3 bg-white/[0.06] backdrop-blur-md border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleNextPrevTrack(-1)}
                              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                              aria-label="Previous Song"
                            >
                              <SkipBack className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleTogglePlay}
                              className="w-7 h-7 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white flex items-center justify-center shadow-[0_0_12px_rgba(229,9,20,0.55)] cursor-pointer"
                              aria-label={isPlaying ? 'Pause' : 'Play'}
                            >
                              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white ml-0.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNextPrevTrack(1)}
                              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                              aria-label="Next Song"
                            >
                              <SkipForward className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsMuted((m) => !m)}
                              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                              aria-label={isMuted ? 'Unmute' : 'Mute'}
                            >
                              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                            </button>
                            <span className="text-[10px] font-mono text-zinc-200 tabular-nums whitespace-nowrap">
                              {formatTimeSeconds(currentTime)} / {formatTimeSeconds(duration)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 relative">
                            {isAdminAuthenticated && !canBypassCaptureProtection && (
                              <button
                                type="button"
                                onClick={() => drmShield.triggerSupportRecordMode()}
                                className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white cursor-pointer whitespace-nowrap"
                                title="Screen Record Support Mode (6 Min/Day)"
                              >
                                {drmShield.isTimerRunning ? `REC ${drmShield.formattedRemaining}` : '🎥 Record'}
                              </button>
                            )}
                            {/* Video Quality Selector (1080p HD / 720p / 480p / Auto) */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsQualityMenuOpen((v) => !v);
                                  revealPlayerControlsTemporarily();
                                }}
                                className="px-2 py-0.5 rounded-lg bg-white/12 hover:bg-white/22 border border-white/20 text-[10px] font-black text-white cursor-pointer whitespace-nowrap flex items-center gap-1 transition-colors"
                                aria-label="Select Video Quality"
                              >
                                <span>💎</span>
                                <span>{selectedQuality === '1080p HD' ? '1080p' : selectedQuality}</span>
                              </button>
                              {isQualityMenuOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 bottom-9 z-40 w-32 rounded-xl bg-[#0b0d18]/95 backdrop-blur-2xl border border-white/20 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)] space-y-0.5"
                                >
                                  <div className="px-2 py-1 text-[9px] font-black uppercase tracking-wider text-zinc-400">
                                    Video Quality
                                  </div>
                                  {(['1080p HD', '720p', '480p', 'Auto'] as MusicQualityOption[]).map((qOpt) => {
                                    const isActiveQ = selectedQuality === qOpt;
                                    return (
                                      <button
                                        key={`music-q-${qOpt}`}
                                        type="button"
                                        onClick={() => handleMusicQualityChange(qOpt)}
                                        className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors ${
                                          isActiveQ
                                            ? 'bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white'
                                            : 'text-zinc-200 hover:bg-white/10'
                                        }`}
                                      >
                                        <span>{qOpt}</span>
                                        {isActiveQ && <span className="text-[10px]">✓</span>}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={handleFullscreen}
                              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                              aria-label="Fullscreen"
                            >
                              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
          </div>

          <div className="flex-1 w-full pb-24">
            <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT / MAIN COLUMN: Title + Engagement Bar + Comments */}
                <div className="lg:col-span-8 space-y-4">
                  {/* DIRECTLY BELOW VIDEO PLAYER (YOUTUBE LAYOUT): Song Title, Series Badge & Credits */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/10 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    {isAdminAuthenticated && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#e50914]/25 to-[#ff7a00]/25 border border-[#ff1e56]/40 text-[10px] font-black uppercase text-amber-300">
                        <Sparkles className="w-3 h-3" />
                        <span>Official Series Soundtrack • AFM{activeTrack.index}</span>
                      </div>
                    )}
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                      {activeTrack.songTitle}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#ff4d6d]">
                      <span>
                        From: {formatDramaTitleWithYear(activeTrack.dramaTitle, activeTrack.releaseYear || activeDrama?.releaseYear)}
                      </span>
                      {activeDrama && onOpenDrama && (
                        <button
                          type="button"
                          onClick={() => {
                            videoRef.current?.pause();
                            audioRef.current?.pause();
                            onClose();
                            onOpenDrama(activeDrama);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#ff1e56] via-[#e50914] to-[#ff6b35] text-white text-[11px] font-black inline-flex items-center gap-1 shadow cursor-pointer"
                        >
                          <Film className="w-3 h-3" />
                          <span>Open Series ↗</span>
                        </button>
                      )}
                      {appInstallEnabled && !effectiveInstalledApp && (
                        <a
                          href={buildAppDeepLink({ musicId: activeTrack.id })}
                          onClick={() => onRequestInstallApp?.()}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-zinc-200 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>📲 Open in AsiaFlix Prime App</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300 pt-2 border-t border-white/[0.07]">
                  {activeCast.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#ff7a00]" />
                      <span className="font-semibold">{activeCast.join(', ')}</span>
                    </span>
                  )}
                  {(activeTrack.director || activeDrama?.director) && (
                    <span className="text-zinc-400">
                      Director: <strong className="text-zinc-200">{activeTrack.director || activeDrama?.director}</strong>
                    </span>
                  )}
                  {(activeTrack.releaseYear || activeDrama?.releaseYear) && (
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Calendar className="w-3.5 h-3.5 text-[#ff1e56]" />
                      <span>{activeTrack.releaseYear || activeDrama?.releaseYear}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* YouTube-Style Engagement Action Bar & Live Comments Directly Below Title */}
              <VideoEngagementBar
                itemId={`music:${activeTrack.id}`}
                title={`${activeTrack.songTitle} • ${activeTrack.dramaTitle}`}
                rating={activeDrama?.rating ?? 9.2}
                releasedAtMs={
                  activeTrack.releaseYear || activeDrama?.releaseYear
                    ? Date.UTC(Number(activeTrack.releaseYear || activeDrama?.releaseYear) || 2025, 0, 1)
                    : undefined
                }
                dramaMeta={{
                  releaseYear: activeTrack.releaseYear || activeDrama?.releaseYear,
                  cast: activeTrack.cast?.length ? activeTrack.cast : activeDrama?.cast,
                  director: activeTrack.director || activeDrama?.director,
                  genre: activeDrama?.tags?.join(', ') || activeDrama?.subCategory || activeDrama?.category,
                  synopsis: activeDrama?.synopsis,
                }}
                isMusic={true}
                onShare={() => {
                  navigator.clipboard?.writeText(window.location.href).catch(() => {});
                }}
              />

              {/* Rich Wikipedia-Style Song + Parent Drama Overview Card */}
              {(() => {
                const resolvedCastDir = activeDrama
                  ? resolveSeriesCastAndDirector(activeDrama, wikiDetails)
                  : null;
                const displayCastList =
                  resolvedCastDir?.cast && resolvedCastDir.cast.length > 0
                    ? resolvedCastDir.cast
                        .slice(0, 6)
                        .map((c) => (c.characterName ? `${c.name} (${c.characterName})` : c.name))
                    : activeCast;
                const displayDirector =
                  activeTrack.director ||
                  resolvedCastDir?.director?.name ||
                  wikiDetails?.extractedDirector ||
                  activeDrama?.director;
                const displayYear = activeTrack.releaseYear || activeDrama?.releaseYear;
                const displayGenres =
                  activeDrama?.tags?.length
                    ? activeDrama.tags.join(' • ')
                    : activeDrama?.subCategory || activeDrama?.category || 'Official Soundtrack';
                const wikiParas = (wikiDetails?.storyParagraphs || []).filter((p) => p && p.trim().length > 24);
                const songOverviewParagraph = `"${activeTrack.songTitle}" serves as an evocative musical centerpiece from ${formatDramaTitleWithYear(activeTrack.dramaTitle, displayYear)}, blending orchestral atmosphere with emotionally resonant vocal phrasing tailored for the series' pivotal moments.${displayDirector ? ` Visual direction is helmed by ${displayDirector}.` : ''}${displayCastList.length > 0 ? ` Featured performers and leads include ${displayCastList.slice(0, 4).join(', ')}.` : ''}`;
                const parentSummaryParagraph =
                  wikiParas[0] ||
                  wikiDetails?.summary ||
                  activeDrama?.synopsis ||
                  `${formatDramaTitleWithYear(activeTrack.dramaTitle, displayYear)} explores themes of fate, devotion, and dramatic tension across its acclaimed soundtrack and narrative arc.`;
                const extraWikiParagraph = wikiParas[1] || wikiDetails?.productionNote || '';

                return (
                  <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                        <Disc3 className="w-4 h-4 text-[#ff7a00]" />
                        <span>About This Soundtrack &amp; Series</span>
                      </h3>
                      {wikiLoading ? (
                        <span className="text-[10px] text-zinc-400">Syncing series info...</span>
                      ) : wikiDetails?.wikiUrl ? (
                        <a
                          href={wikiDetails.wikiUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] font-bold text-[#ff7a00] hover:text-amber-300 inline-flex items-center gap-1"
                        >
                          <span>Wikipedia Reference</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      ) : null}
                    </div>

                    <div className="space-y-2.5 text-xs sm:text-[13px] text-zinc-300 leading-relaxed">
                      <p>{songOverviewParagraph}</p>
                      <p>{parentSummaryParagraph}</p>
                      {extraWikiParagraph && <p className="text-zinc-400">{extraWikiParagraph}</p>}
                    </div>

                    <div className="pt-2.5 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-300">
                      <div>
                        <span className="text-zinc-500 font-semibold">Genre / Category: </span>
                        <span className="font-bold text-white">{displayGenres}</span>
                      </div>
                      {displayYear && (
                        <div>
                          <span className="text-zinc-500 font-semibold">Release Year: </span>
                          <span className="font-bold text-white">{displayYear}</span>
                        </div>
                      )}
                      {displayDirector && (
                        <div>
                          <span className="text-zinc-500 font-semibold">Director / Music Supervision: </span>
                          <span className="font-bold text-white">{displayDirector}</span>
                        </div>
                      )}
                      {displayCastList.length > 0 && (
                        <div className="sm:col-span-2">
                          <span className="text-zinc-500 font-semibold">Cast &amp; Credits: </span>
                          <span className="font-semibold text-zinc-200">{displayCastList.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* RIGHT / BOTTOM COLUMN: Up Next / More Music Videos */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <Music className="w-4 h-4 text-[#ff1e56]" />
                  <span>Up Next / More Music Videos ({filteredMusic.length})</span>
                </h3>
              </div>

              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                {filteredMusic.map(({ track, drama }) => {
                  const isActive = selectedEntry?.track.id === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => handleSelectSongFromCatalog({ track, drama })}
                      className={`w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-[#e50914]/25 to-[#ff1e56]/15 border-[#ff1e56]/70 shadow-[0_0_20px_rgba(229,9,20,0.3)]'
                          : 'bg-white/[0.06] backdrop-blur-xl hover:bg-white/[0.12] border-white/10'
                      }`}
                    >
                      <div className="relative w-28 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                        <img
                          src={track.thumbnailUrl || drama.thumbnailUrl || drama.poster}
                          alt={track.songTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-[center_18%]"
                        />
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                          <div className="w-7 h-7 rounded-full bg-[#e50914]/90 flex items-center justify-center shadow">
                            <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                          </div>
                        </div>
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tabular-nums">
                          {estimateOstDurationLabel(track)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-xs font-black text-white line-clamp-1">{track.songTitle}</p>
                        <p className="text-[11px] font-semibold text-[#ff4d6d] truncate">{track.dramaTitle}</p>
                        <p className="text-[10px] text-zinc-400 truncate">
                          {track.audioUrl ? '🎧 Studio Audio Synced' : '🎬 Video Audio'} •{' '}
                          {track.subtitleUrl || track.subtitleText ? '✨ Kinetic Lyrics' : 'OST'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(musicModalContent, document.body) : null;
};
