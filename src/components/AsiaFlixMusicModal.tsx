import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ArrowUpRight,
  Disc3,
  Loader2,
} from 'lucide-react';
import { DramaItem, MusicVideoItem } from '../types/drama';
import {
  SubtitleCue,
  fetchSubtitleTextWithFallback,
  parseSrtOrVttContent,
  resolveUniversalVideoSource,
  resolveExternalAudioStream,
  normalizeSubtitleUrl,
  formatTimeSeconds,
  resolveArchiveOrgDirectStream,
  resolveOkRuOrVkNativeStream,
} from '../services/vipPlayerHelper';
import { AnimatedChannelLogo, OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';

interface AsiaFlixMusicModalProps {
  isOpen: boolean;
  onClose: () => void;
  dramas: DramaItem[];
  initialMusicVideo?: MusicVideoItem | null;
  onOpenDrama?: (drama: DramaItem) => void;
  customLogoUrl?: string;
}

interface KineticCue extends SubtitleCue {
  mode: 'verse' | 'chorus';
  focusWord: string;
}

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
    const usableStart = 8.2; // Leave room for 00:00-00:08 animated title card
    const slice = Math.max(2.4, (dur - usableStart - 2) / Math.max(1, lines.length));
    baseCues = lines.map((txt, idx) => ({
      id: idx + 1,
      start: usableStart + idx * slice,
      end: usableStart + (idx + 1) * slice - 0.12,
      text: txt,
    }));
  }

  // Frequency count to spot repeated hook/chorus lines
  const freqMap = new Map<string, number>();
  baseCues.forEach((c) => {
    const key = c.text.trim().toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, '');
    if (key) freqMap.set(key, (freqMap.get(key) || 0) + 1);
  });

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
    return {
      ...c,
      text: clean,
      mode,
      focusWord: longestWord.toUpperCase(),
    };
  });
}

export const AsiaFlixMusicModal: React.FC<AsiaFlixMusicModalProps> = ({
  isOpen,
  onClose,
  dramas,
  initialMusicVideo,
  onOpenDrama,
  customLogoUrl,
}) => {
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
  const [selectedEntry, setSelectedEntry] = useState<{ track: MusicVideoItem; drama: DramaItem } | null>(null);

  const filteredMusic = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMusicVideos;
    return allMusicVideos.filter(({ track, drama }) => {
      return (
        track.songTitle.toLowerCase().includes(q) ||
        track.dramaTitle.toLowerCase().includes(q) ||
        (track.cast || drama.cast || []).some((c) => c.toLowerCase().includes(q)) ||
        (track.director || drama.director || '').toLowerCase().includes(q)
      );
    });
  }, [allMusicVideos, searchQuery]);

  // Pick initial or first available AFM track when modal opens
  useEffect(() => {
    if (!isOpen) return;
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
    } else if (!selectedEntry && allMusicVideos.length > 0) {
      setSelectedEntry(allMusicVideos[0]);
    }
  }, [isOpen, initialMusicVideo, allMusicVideos, dramas]);

  const playerShellRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string>('');
  const [resolvedAudioSrc, setResolvedAudioSrc] = useState<string>('');
  const [isIframeMode, setIsIframeMode] = useState<boolean>(false);
  const [isLoadingStream, setIsLoadingStream] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [rawSrtCues, setRawSrtCues] = useState<SubtitleCue[]>([]);
  const [lyricsEnabled, setLyricsEnabled] = useState<boolean>(true);

  const activeTrack = selectedEntry?.track || null;
  const activeDrama = selectedEntry?.drama || null;

  // Resolve video + custom audio + lyrics when activeTrack changes
  useEffect(() => {
    if (!isOpen || !activeTrack) return;
    let cancelled = false;
    setIsLoadingStream(true);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setRawSrtCues([]);
    setResolvedAudioSrc('');

    const loadAssets = async () => {
      // 1. Video source
      const meta = resolveUniversalVideoSource(activeTrack.streamUrl, 0);
      let finalVid = meta.src;
      let useIframe = meta.type === 'iframe';

      if (meta.asyncProvider?.provider === 'archive') {
        const direct = await resolveArchiveOrgDirectStream(meta.asyncProvider.id);
        if (direct) {
          finalVid = direct;
          useIframe = false;
        }
      } else if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
        const res = await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
        const best = res.streams[0]?.proxiedUrl || res.proxiedHlsUrl || '';
        if (best) {
          finalVid = best;
          useIframe = false;
        }
      }

      if (cancelled) return;
      setResolvedVideoSrc(finalVid);
      setIsIframeMode(useIframe);

      // 2. Synced custom AFM{N} audio track if provided
      if (activeTrack.audioUrl) {
        const resAud = await resolveExternalAudioStream(activeTrack.audioUrl);
        if (!cancelled && resAud.ok && resAud.src) {
          setResolvedAudioSrc(resAud.src);
        }
      }

      // 3. AFM{N} Lyrics (.srt / .vtt)
      if (activeTrack.subtitleUrl) {
        try {
          const normSub = normalizeSubtitleUrl(activeTrack.subtitleUrl);
          const txt = await fetchSubtitleTextWithFallback(normSub);
          if (!cancelled && txt) {
            const parsed = parseSrtOrVttContent(txt);
            if (parsed.length > 0) setRawSrtCues(parsed);
          }
        } catch {
          // inline lyrics fallback handles gracefully
        }
      }

      if (!cancelled) setIsLoadingStream(false);
    };

    void loadAssets();
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTrack?.id]);

  // Attach HLS / MP4 src to <video>
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !resolvedVideoSrc || isIframeMode) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (/\.m3u8(\?|$)/i.test(resolvedVideoSrc) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hls.loadSource(resolvedVideoSrc);
      hls.attachMedia(vid);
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
  }, [resolvedVideoSrc, isIframeMode]);

  // Keep native video muted whenever external AFM audio track is active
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

  const activeKineticCue = useMemo(() => {
    if (!lyricsEnabled || currentTime < 7.8) return null;
    return kineticCues.find((c) => currentTime >= c.start && currentTime <= c.end) || null;
  }, [kineticCues, currentTime, lyricsEnabled]);

  const showOpeningTitleCard = Boolean(activeTrack && currentTime >= 0 && currentTime <= 8.0);

  const syncAudioWithVideo = (forcePlay?: boolean) => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (!vid || !aud || !resolvedAudioSrc) return;
    if (Math.abs(aud.currentTime - vid.currentTime) > 0.25) {
      try {
        aud.currentTime = vid.currentTime;
      } catch {}
    }
    if (forcePlay || !vid.paused) {
      aud.play().catch(() => {});
    } else {
      aud.pause();
    }
  };

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      syncAudioWithVideo(true);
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
        audioRef.current.currentTime = clamped;
      } catch {}
    }
  };

  const handleNextPrevTrack = (dir: -1 | 1) => {
    if (allMusicVideos.length === 0 || !selectedEntry) return;
    const idx = allMusicVideos.findIndex((e) => e.track.id === selectedEntry.track.id);
    if (idx < 0) return;
    const nextIdx = (idx + dir + allMusicVideos.length) % allMusicVideos.length;
    setSelectedEntry(allMusicVideos[nextIdx]);
  };

  const handleFullscreen = () => {
    const el = playerShellRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  if (!isOpen) return null;

  const activeCast = (activeTrack?.cast?.length ? activeTrack.cast : activeDrama?.cast || []).slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Music Studio"
      className="fixed inset-0 z-[104] bg-[#07070c] text-white overflow-y-auto flex flex-col"
    >
      {/* Top Studio Header */}
      <header className="sticky top-0 z-40 h-14 px-3 sm:px-6 bg-[#07070c]/95 backdrop-blur-2xl border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e50914] via-[#ff1e56] to-[#ff7a00] flex items-center justify-center shadow-[0_0_18px_rgba(255,30,86,0.5)] shrink-0">
            <Music className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black tracking-tight truncate flex items-center gap-1.5">
              <span>AsiaFlix Music</span>
              <span className="px-1.5 py-0.5 rounded bg-[#ff1e56]/20 border border-[#ff1e56]/50 text-[#ff4d6d] text-[9px] font-black uppercase">
                OST Studio
              </span>
            </h1>
            <p className="text-[10px] text-zinc-400 truncate">
              Kinetic Lyric Videos • Official Series Soundtracks &amp; Cinema OSTs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, series, cast..."
              className="bg-transparent outline-none text-xs text-white placeholder:text-zinc-500 w-full"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              videoRef.current?.pause();
              audioRef.current?.pause();
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Close Music Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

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

        {allMusicVideos.length === 0 ? (
          <div className="p-10 rounded-3xl bg-[#10111a] border border-white/10 text-center space-y-3 my-8">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#e50914]/15 border border-[#ff1e56]/40 flex items-center justify-center">
              <Disc3 className="w-8 h-8 text-[#ff1e56] animate-spin" style={{ animationDuration: '5s' }} />
            </div>
            <h2 className="text-lg font-black text-white">No Music Videos Added Yet</h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
              Add <code className="text-amber-300 font-mono">AFM1(Song Title) = https://...</code> inside your Google Sheet&apos;s Clips column, with matching <code className="text-amber-300 font-mono">AFM1 = ...</code> in Audio, Thumbnail &amp; Subtitle columns to unlock Kinetic Lyric Videos here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT / TOP: 16:9 Kinetic Lyric Video Cinema Stage */}
            <div className="lg:col-span-8 space-y-3.5">
              {activeTrack && (
                <div
                  ref={playerShellRef}
                  className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-[0_20px_70px_rgba(0,0,0,0.9)] group select-none"
                >
                  {/* Video Surface */}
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
                      poster={activeTrack.thumbnailUrl}
                      playsInline
                      preload="metadata"
                      onClick={handleTogglePlay}
                      onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                      onTimeUpdate={(e) => {
                        const ct = e.currentTarget.currentTime || 0;
                        setCurrentTime(ct);
                        syncAudioWithVideo();
                      }}
                      onPlay={() => {
                        setIsPlaying(true);
                        syncAudioWithVideo(true);
                      }}
                      onPause={() => {
                        setIsPlaying(false);
                        audioRef.current?.pause();
                      }}
                      onEnded={() => handleNextPrevTrack(1)}
                      className="w-full h-full object-cover cursor-pointer"
                    />
                  )}

                  {/* Synced Custom AFM{N} MP3 Audio */}
                  {resolvedAudioSrc && (
                    <audio
                      ref={audioRef}
                      src={resolvedAudioSrc}
                      preload="auto"
                      onError={() => setResolvedAudioSrc('')}
                      className="hidden"
                    />
                  )}

                  {/* Warm Atmospheric Cinema Vignette */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45" />

                  {/* Official Watermark Logo Top-Right */}
                  <AnimatedChannelLogo src={transparentLogo} alt="AsiaFlix Music" />

                  {isLoadingStream && (
                    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                      <Loader2 className="w-8 h-8 animate-spin text-[#ff1e56]" />
                    </div>
                  )}

                  {/* 00:00 - 00:08 INTRO ANIMATED TITLE CARD (Inspired by Haunted Reference MP4) */}
                  {showOpeningTitleCard && !isIframeMode && (
                    <div className="pointer-events-none absolute inset-0 z-20 p-4 sm:p-8 flex flex-col justify-between bg-gradient-to-tr from-black/85 via-[#2a060f]/25 to-transparent animate-fade-in">
                      {/* Top-Left Bordered Series Header */}
                      <div className="self-start border-y border-white/65 px-2.5 py-1 backdrop-blur-[2px]">
                        <span className="text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.28em] text-amber-100">
                          {activeTrack.dramaTitle} • ORIGINAL SOUNDTRACK
                        </span>
                      </div>

                      {/* Bottom-Left Giant Split Typography Song Card */}
                      <div className="space-y-1.5 max-w-xl pb-8">
                        <h2
                          style={{
                            fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif',
                            textShadow: '0 4px 24px rgba(0,0,0,0.95)',
                          }}
                          className="text-2xl sm:text-4xl md:text-5xl font-black uppercase tracking-tight leading-[0.98] text-white"
                        >
                          {activeTrack.songTitle}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-xs font-semibold text-amber-200/90 tracking-wide">
                          {activeCast.length > 0 && <span>{activeCast.slice(0, 3).join(' • ')}</span>}
                          {activeTrack.releaseYear && <span>• {activeTrack.releaseYear}</span>}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* KINETIC TYPOGRAPHY LYRIC OVERLAY ENGINE (Verse vs Chorus) */}
                  {activeKineticCue && !isIframeMode && (
                    <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
                      {activeKineticCue.mode === 'verse' ? (
                        /* VERSE STYLE: Expressive Italic Serif Anchored Upper-Left */
                        <div
                          key={`verse-${activeKineticCue.id}`}
                          className="absolute top-[16%] left-[6%] max-w-[78%] animate-fade-in"
                        >
                          <p
                            style={{
                              fontFamily: 'Georgia, "Times New Roman", serif',
                              fontStyle: 'italic',
                              textShadow: '0 4px 18px rgba(0,0,0,0.95), 0 0 24px rgba(229,9,20,0.45)',
                            }}
                            className="text-xl sm:text-3xl md:text-4xl font-semibold text-white/95 leading-snug tracking-tight"
                          >
                            {activeKineticCue.text}
                          </p>
                        </div>
                      ) : (
                        /* CHORUS / HOOK STYLE: Centered Giant Sans + Blurred Ghost Shadow Echo Word */
                        <div
                          key={`chorus-${activeKineticCue.id}`}
                          className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center animate-fade-in"
                        >
                          <span
                            aria-hidden="true"
                            className="absolute text-5xl sm:text-7xl md:text-8xl font-black uppercase tracking-[0.14em] text-amber-400/15 blur-[3px] scale-125 select-none"
                          >
                            {activeKineticCue.focusWord}
                          </span>
                          <p
                            style={{
                              fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif',
                              textShadow: '0 6px 26px rgba(0,0,0,0.98), 0 0 28px rgba(255,30,86,0.55)',
                            }}
                            className="relative text-2xl sm:text-4xl md:text-5xl font-black uppercase tracking-[0.06em] text-white leading-tight"
                          >
                            {activeKineticCue.text}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Clean Music-Only Controls Bar (NO Translation / Caption Config Menu) */}
                  {!isIframeMode && (
                    <div className="absolute inset-x-0 bottom-0 z-30 p-3 sm:p-4 bg-gradient-to-t from-black/95 via-black/65 to-transparent space-y-2">
                      {/* Seek Scrubber */}
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, duration)}
                        step={0.1}
                        value={Math.min(currentTime, duration || 1)}
                        onChange={(e) => handleSeekTo(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-[#ff1e56] cursor-pointer"
                        aria-label="Music track timeline"
                      />
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleNextPrevTrack(-1)}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                            aria-label="Previous Song"
                          >
                            <SkipBack className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleTogglePlay}
                            className="w-9 h-9 rounded-full bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white flex items-center justify-center shadow-[0_0_16px_rgba(229,9,20,0.6)] cursor-pointer"
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                          >
                            {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNextPrevTrack(1)}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                            aria-label="Next Song"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsMuted((m) => !m)}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                            aria-label={isMuted ? 'Unmute' : 'Mute'}
                          >
                            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                          </button>
                          <span className="text-[11px] font-mono text-zinc-300 tabular-nums">
                            {formatTimeSeconds(currentTime)} / {formatTimeSeconds(duration)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLyricsEnabled((v) => !v)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition-colors ${
                              lyricsEnabled
                                ? 'bg-[#ff1e56]/25 border-[#ff1e56]/60 text-white'
                                : 'bg-white/10 border-white/15 text-zinc-400'
                            }`}
                          >
                            {lyricsEnabled ? '✨ Kinetic Lyrics ON' : 'Lyrics OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={handleFullscreen}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                            aria-label="Fullscreen"
                          >
                            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Inherited Parent Series Metadata Card */}
              {activeTrack && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#10111a] border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#e50914]/25 to-[#ff7a00]/25 border border-[#ff1e56]/40 text-[10px] font-black uppercase text-amber-300">
                        <Sparkles className="w-3 h-3" />
                        <span>Official Series Soundtrack • AFM{activeTrack.index}</span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                        {activeTrack.songTitle}
                      </h2>
                      <p className="text-xs font-bold text-[#ff4d6d]">
                        From: {activeTrack.dramaTitle}
                      </p>
                    </div>

                    {activeDrama && onOpenDrama && (
                      <button
                        type="button"
                        onClick={() => {
                          videoRef.current?.pause();
                          audioRef.current?.pause();
                          onClose();
                          onOpenDrama(activeDrama);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black flex items-center gap-1.5 shadow-[0_0_16px_rgba(229,9,20,0.45)] cursor-pointer shrink-0"
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>Open Series</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300 pt-1 border-t border-white/[0.07]">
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
              )}
            </div>

            {/* RIGHT / BOTTOM: Soundtrack Playlist */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <Music className="w-4 h-4 text-[#ff1e56]" />
                  <span>All Soundtracks ({filteredMusic.length})</span>
                </h3>
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredMusic.map(({ track, drama }) => {
                  const isActive = selectedEntry?.track.id === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => setSelectedEntry({ track, drama })}
                      className={`w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-[#e50914]/25 to-[#ff1e56]/15 border-[#ff1e56]/70 shadow-[0_0_20px_rgba(229,9,20,0.3)]'
                          : 'bg-[#10111a] hover:bg-[#171926] border-white/10'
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
        )}
      </div>
    </div>
  );
};
