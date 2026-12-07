import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Flame,
  Heart,
  Pause,
  Play,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioType, ClipItem, DramaItem } from '../types/drama';
import {
  buildProxiedMediaUrl,
  getCachedArchiveOrgDirectStream,
  getCachedOkRuOrVkNativeStream,
  resolveArchiveOrgDirectStream,
  resolveExternalAudioStream,
  resolveOkRuOrVkNativeStream,
  resolveUniversalVideoSource,
  trackStreamNetworkUsageMB,
  TURBO_HLS_CONFIG,
  prewarmMediaRange256KB,
} from '../services/vipPlayerHelper';
import { getAgeRatingMeta, isUserUnder18, USER_AGE_UPDATED_EVENT } from '../services/ageRatingHelper';
import {
  VIDEO_EDITS_UPDATED_EVENT,
  VideoEditProfile,
  buildVideoEditCssFilter,
  buildVideoTransformStyle,
  getVideoEditForItem,
  paintDelogoOverlay,
} from '../services/videoEditsService';
import { getDramaWatchPath, isMovieContent } from '../services/urlHelper';
import { OFFICIAL_WATERMARK_LOGO_URL, useTransparentLogo } from './AnimatedChannelLogo';

export const LIKED_CLIPS_STORAGE_KEY = 'asiaflix_liked_clips';
export const LIKED_CLIPS_UPDATED_EVENT = 'asiaflix-liked-clips-updated';

export interface StoredLikedClip {
  id: string;
  dramaId: string;
  title: string;
  label?: string;
  episodeNumber?: number;
  poster: string;
  audio?: AudioType;
  startTime?: number;
  likedAt: number;
}

export function getLikedClipsList(): StoredLikedClip[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LIKED_CLIPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const seen = new Set<string>();
      return parsed.filter((item) => {
        if (!item || typeof item.id !== 'string' || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    }
    return [];
  } catch {
    return [];
  }
}

export function toggleClipLikeStorage(
  clip: ClipItem,
  forceLike = false
): { liked: boolean; list: StoredLikedClip[] } {
  const current = getLikedClipsList();
  const exists = current.some((c) => c.id === clip.id);
  let next: StoredLikedClip[];
  let liked: boolean;
  if (exists && !forceLike) {
    next = current.filter((c) => c.id !== clip.id);
    liked = false;
  } else if (exists && forceLike) {
    next = current;
    liked = true;
  } else {
    const entry: StoredLikedClip = {
      id: clip.id,
      dramaId: clip.dramaId,
      title: clip.title,
      label: clip.label,
      episodeNumber: clip.episodeNumber,
      poster: clip.poster,
      audio: clip.audio,
      startTime: clip.startTime,
      likedAt: Date.now(),
    };
    next = [entry, ...current].slice(0, 120);
    liked = true;
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LIKED_CLIPS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(LIKED_CLIPS_UPDATED_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
  }
  return { liked, list: next };
}

function hashCountSeed(seedStr: string, min: number, span: number): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return min + (Math.abs(h) % Math.max(1, span));
}

function formatSocialCount(
  seedStr: string,
  kind: 'like' | 'fire',
  dramaRating: number,
  delta = 0
): string {
  const r = Number.isFinite(dramaRating) && dramaRating > 0 ? dramaRating : 8.5;
  let val = 0;
  if (r >= 9.2) {
    const min = kind === 'like' ? 1_200_000 : 1_000_000;
    const max = kind === 'like' ? 30_000_000 : 18_000_000;
    val = hashCountSeed(seedStr, min, max - min) + delta;
  } else if (r >= 8.6) {
    const min = kind === 'like' ? 28_000 : 10_000;
    const max = kind === 'like' ? 850_000 : 420_000;
    val = hashCountSeed(seedStr, min, max - min) + delta;
  } else if (r >= 8.0) {
    const min = kind === 'like' ? 1_400 : 1_000;
    const max = kind === 'like' ? 9_200 : 6_800;
    val = hashCountSeed(seedStr, min, max - min) + delta;
  } else {
    const min = kind === 'like' ? 180 : 100;
    const max = kind === 'like' ? 900 : 720;
    val = hashCountSeed(seedStr, min, max - min) + delta;
  }

  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${m >= 10 ? m.toFixed(0) : m.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (val >= 10_000) {
    const k = val / 1_000;
    return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}K`;
  }
  if (val >= 1_000) {
    if (r >= 8.0 && r < 8.6 && val >= 2_500) {
      return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    }
    return val.toLocaleString();
  }
  return String(val);
}

const REEL_SESSION_SEED = Math.floor(Math.random() * 0x7fffffff) || 133742;

function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const CLIP_WINDOW_SEGMENTS = [
  { start: 135, label: 'Opening Scene' },
  { start: 465, label: 'Plot Twist' },
  { start: 890, label: 'Highlight Cut' },
  { start: 1340, label: 'Climax Scene' },
];

const isUsableClipUrl = (u?: string | null): boolean => {
  if (!u) return false;
  const trimmed = u.trim();
  if (trimmed.length <= 4) return false;
  if (/^(#|none|n\/a|na|null|undefined)$/i.test(trimmed)) return false;
  if (/playdrive\.vip|\/(?:e|embed)\//i.test(trimmed)) return false;
  return true;
};

export function buildAllDramaClips(
  dramas: DramaItem[],
  preferredAudio?: AudioType
): ClipItem[] {
  const sheetClips: ClipItem[] = [];
  const dramaBuckets: ClipItem[][] = [];
  const seenClipIds = new Set<string>();
  const seenDramaIds = new Set<string>();
  const under18Locked = isUserUnder18();

  dramas.forEach((drama) => {
    if (!drama?.id || seenDramaIds.has(drama.id)) return;
    if (under18Locked && getAgeRatingMeta(drama.ageRating).is18Plus) return;
    seenDramaIds.add(drama.id);

    const bucket: ClipItem[] = [];

    if (Array.isArray(drama.clips) && drama.clips.length > 0) {
      drama.clips.forEach((c) => {
        if (!c?.id || seenClipIds.has(c.id) || !isUsableClipUrl(c.streamUrl)) return;
        seenClipIds.add(c.id);
        sheetClips.push({
          ...c,
          thumbnailUrl: c.poster || drama.poster,
        });
      });
    }

    const eps = Array.isArray(drama.episodes) ? drama.episodes : [];
    const groupedEps = new Map<
      string,
      {
        epNum: number;
        epSeason: number;
        candidates: Array<{ audio: AudioType; url?: string; extAudio?: string }>;
        telegramUrl?: string;
      }
    >();

    eps.forEach((ep, epIdx) => {
      const epNum =
        typeof ep.episodeNumber === 'number'
          ? ep.episodeNumber
          : parseInt(String(ep.episodeNumber || epIdx + 1).match(/(\d+)/)?.[1] || String(epIdx + 1), 10) ||
            epIdx + 1;
      const epSeason = typeof ep.seasonNumber === 'number' && ep.seasonNumber > 1 ? ep.seasonNumber : 1;
      const groupKey = `${epSeason}:${epNum}`;
      const existingGroup = groupedEps.get(groupKey);
      const nextCandidates: Array<{ audio: AudioType; url?: string; extAudio?: string }> = [
        { audio: 'Hindi Dubbed', url: ep.streamLink, extAudio: ep.hindiCustomAudioLink },
        { audio: 'Hindi Fan Dubbed', url: ep.hindiFanDubStreamLink, extAudio: ep.fanDubCustomAudioLink },
        { audio: 'Original / Eng Sub', url: ep.engSubStreamLink, extAudio: ep.origCustomAudioLink },
      ];
      if (!existingGroup) {
        if (groupedEps.size >= 6) return;
        groupedEps.set(groupKey, {
          epNum,
          epSeason,
          candidates: nextCandidates,
          telegramUrl: ep.telegramUrl,
        });
      } else {
        existingGroup.candidates.push(...nextCandidates);
        if (!existingGroup.telegramUrl && ep.telegramUrl) {
          existingGroup.telegramUrl = ep.telegramUrl;
        }
      }
    });

    groupedEps.forEach(({ epNum, epSeason, candidates, telegramUrl }) => {
      const sortedCandidates = [...candidates].sort((a, b) => {
        if (preferredAudio) {
          if (a.audio === preferredAudio && b.audio !== preferredAudio) return -1;
          if (b.audio === preferredAudio && a.audio !== preferredAudio) return 1;
        }
        return 0;
      });

      const chosen = sortedCandidates.find((c) => isUsableClipUrl(c.url));
      if (!chosen || !chosen.url) return;

      const seasonTag = epSeason > 1 ? `-sz${epSeason}` : '';
      CLIP_WINDOW_SEGMENTS.forEach((seg, segIdx) => {
        const clipId = `auto-${drama.id}${seasonTag}-ep${epNum}-s${segIdx}`;
        if (seenClipIds.has(clipId)) return;
        seenClipIds.add(clipId);
        const segDur = hashCountSeed(`${drama.id}${seasonTag}-ep${epNum}-s${segIdx}-len`, 19, 30); // 19s..48s varied lengths
        bucket.push({
          id: clipId,
          dramaId: drama.id,
          title: drama.title,
          label: seg.label,
          episodeNumber: epNum,
          streamUrl: chosen.url!.trim(),
          externalAudioUrl: chosen.extAudio,
          poster: drama.poster,
          backdrop: drama.backdrop || drama.poster,
          thumbnailUrl: drama.poster,
          startTime: seg.start,
          endTime: seg.start + segDur,
          audio: chosen.audio,
          sourceType: 'auto',
          category: drama.category,
          tags: drama.tags || [],
          synopsis: drama.synopsis,
          telegramUrl: telegramUrl || drama.telegramUrl,
        });
      });
    });

    if (bucket.length === 0 && Array.isArray(drama.seasons) && drama.seasons.length > 0) {
      drama.seasons.forEach((sz) => {
        (sz.episodes || []).slice(0, 6).forEach((ep, idx) => {
          const rawLink = ep.streamLink || ep.hindiFanDubStreamLink || ep.engSubStreamLink;
          if (!isUsableClipUrl(rawLink)) return;
          const epNum =
            typeof ep.episodeNumber === 'number'
              ? ep.episodeNumber
              : parseInt(String(ep.episodeNumber || idx + 1).match(/(\d+)/)?.[1] || String(idx + 1), 10) ||
                idx + 1;
          CLIP_WINDOW_SEGMENTS.forEach((seg, segIdx) => {
            const clipId = `auto-${drama.id}-sz${sz.seasonNumber}-ep${epNum}-s${segIdx}`;
            if (seenClipIds.has(clipId)) return;
            seenClipIds.add(clipId);
            const segDur = hashCountSeed(`${drama.id}-sz${sz.seasonNumber}-ep${epNum}-s${segIdx}-len`, 19, 30);
            bucket.push({
              id: clipId,
              dramaId: drama.id,
              title: drama.title,
              label: seg.label,
              episodeNumber: epNum,
              streamUrl: rawLink!.trim(),
              poster: drama.poster,
              backdrop: drama.backdrop || drama.poster,
              thumbnailUrl: drama.poster,
              startTime: seg.start,
              endTime: seg.start + segDur,
              audio: drama.defaultAudio || 'Hindi Dubbed',
              sourceType: 'auto',
              category: drama.category,
              tags: drama.tags || [],
              synopsis: drama.synopsis,
              telegramUrl: ep.telegramUrl || drama.telegramUrl,
            });
          });
        });
      });
    }

    if (
      bucket.length === 0 &&
      (drama.movieStreamLink || drama.movieFanDubStreamLink || drama.movieEngSubStreamLink)
    ) {
      const mUrl =
        drama.movieStreamLink || drama.movieFanDubStreamLink || drama.movieEngSubStreamLink || '';
      const mAudio: AudioType = drama.movieStreamLink
        ? 'Hindi Dubbed'
        : drama.movieFanDubStreamLink
        ? 'Hindi Fan Dubbed'
        : 'Original / Eng Sub';
      if (isUsableClipUrl(mUrl)) {
        CLIP_WINDOW_SEGMENTS.forEach((seg, segIdx) => {
          const clipId = `auto-${drama.id}-movie-s${segIdx}`;
          if (seenClipIds.has(clipId)) return;
          seenClipIds.add(clipId);
          const segDur = hashCountSeed(`${drama.id}-movie-s${segIdx}-len`, 20, 30);
          bucket.push({
            id: clipId,
            dramaId: drama.id,
            title: drama.title,
            label: seg.label,
            episodeNumber: 1,
            streamUrl: mUrl.trim(),
            poster: drama.poster,
            backdrop: drama.backdrop || drama.poster,
            thumbnailUrl: drama.poster,
            startTime: seg.start,
            endTime: seg.start + segDur,
            audio: mAudio,
            sourceType: 'auto',
            category: drama.category,
            tags: drama.tags || [],
            synopsis: drama.synopsis,
            telegramUrl: drama.telegramUrl,
          });
        });
      }
    }

    if (bucket.length > 0) {
      dramaBuckets.push(bucket);
    }
  });

  const rng = createSeededRng(REEL_SESSION_SEED + dramas.length * 31);
  const pool: ClipItem[] = [...sheetClips, ...dramaBuckets.flatMap((bucket) => bucket)];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const remaining = pool.slice(0, 420);
  const ordered: ClipItem[] = [];
  const emittedIds = new Set<string>();
  let lastDramaId = '';

  while (remaining.length > 0 && ordered.length < 360) {
    let pickIdx = remaining.findIndex((c) => c.dramaId !== lastDramaId);
    if (pickIdx === -1) pickIdx = 0;
    const [picked] = remaining.splice(pickIdx, 1);
    if (!emittedIds.has(picked.id)) {
      emittedIds.add(picked.id);
      ordered.push(picked);
      lastDramaId = picked.dramaId;
    }
  }

  return ordered;
}

interface ClipSlideProps {
  clip: ClipItem;
  drama?: DramaItem;
  isActive: boolean;
  isNearActive: boolean;
  isFirstClip: boolean;
  showFirstClipLogoReveal: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onUnmuteFromAutoplayNotice: () => void;
  isLiked: boolean;
  onToggleLike: (clip: ClipItem, forceLike?: boolean) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (drama?: DramaItem) => void;
  onWatchFullEpisode: (clip: ClipItem) => void;
  transparentLogoSrc: string;
  isPausedExternally?: boolean;
}

const ClipSlide: React.FC<ClipSlideProps> = ({
  clip,
  drama,
  isActive,
  isNearActive,
  isFirstClip,
  showFirstClipLogoReveal,
  isMuted,
  onToggleMute,
  onUnmuteFromAutoplayNotice,
  isLiked,
  onToggleLike,
  isWatchlisted,
  onToggleWatchlist,
  onWatchFullEpisode,
  transparentLogoSrc,
  isPausedExternally = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLVideoElement | null>(null);
  const delogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const audioHlsRef = useRef<Hls | null>(null);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const hasSeekedStartRef = useRef(false);

  const [resolvedSrc, setResolvedSrc] = useState<string>('');
  const [resolvedType, setResolvedType] = useState<'video' | 'iframe'>('video');
  const [isHlsStream, setIsHlsStream] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [loadPercent, setLoadPercent] = useState(1);
  const [hasVideoFrame, setHasVideoFrame] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);
  const [currentTime, setCurrentTime] = useState(clip.startTime ?? 0);
  const [duration, setDuration] = useState(0);
  const [editProfile, setEditProfile] = useState<VideoEditProfile | null>(() =>
    getVideoEditForItem(`clip::${clip.id}`)
  );

  useEffect(() => {
    const syncEdit = () => setEditProfile(getVideoEditForItem(`clip::${clip.id}`));
    window.addEventListener(VIDEO_EDITS_UPDATED_EVENT, syncEdit);
    return () => window.removeEventListener(VIDEO_EDITS_UPDATED_EVENT, syncEdit);
  }, [clip.id]);

  // Smooth network-adaptive Loading 1%..100% progress sweep while clip buffers
  useEffect(() => {
    if (!isNearActive || !isBuffering || hasVideoFrame) {
      if (hasVideoFrame) setLoadPercent(100);
      return;
    }
    setLoadPercent((p) => (p >= 96 ? 1 : Math.max(1, p)));
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { connection?: { downlink?: number } }).connection
        : undefined;
    const downlink = Number(conn?.downlink) || 5;
    const stepMs = downlink >= 10 ? 90 : downlink >= 4 ? 140 : 210;
    const stepSize = downlink >= 10 ? 6 : downlink >= 4 ? 4 : 2;
    const timer = window.setInterval(() => {
      setLoadPercent((prev) => (prev >= 94 ? 94 : Math.min(94, prev + stepSize)));
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isNearActive, isBuffering, hasVideoFrame, clip.id]);

  // Background byte-range warm prefetch for near-active / upcoming next 2 Reels
  useEffect(() => {
    if (!isNearActive || resolvedType !== 'video' || !resolvedSrc || isHlsStream) return;
    if (!/^https?:\/\//i.test(resolvedSrc) && !resolvedSrc.startsWith('/')) return;
    const ctrl = new AbortController();
    fetch(resolvedSrc, {
      method: 'GET',
      headers: { Range: 'bytes=0-393216' },
      signal: ctrl.signal,
    }).catch(() => {});
    return () => ctrl.abort();
  }, [isNearActive, resolvedType, resolvedSrc, isHlsStream]);

  // Live Canvas Delogo Inpaint Loop for Clip Edit Profile
  useEffect(() => {
    const masks = editProfile?.watermarkRemovalMasks;
    if (!isActive || !masks || masks.length === 0) return;
    let rafId = 0;
    const renderMask = () => {
      const vid = videoRef.current;
      const canvas = delogoCanvasRef.current;
      const box = stageBoxRef.current;
      if (vid && canvas && box && vid.readyState >= 2) {
        const w = box.clientWidth || 380;
        const h = box.clientHeight || 680;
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
  }, [isActive, editProfile?.watermarkRemovalMasks, clip.id]);

  const [extAudioSrc, setExtAudioSrc] = useState<string>('');
  const [extAudioReady, setExtAudioReady] = useState(false);
  const [extAudioFailed, setExtAudioFailed] = useState(false);
  const audioProxyRetriedRef = useRef(false);

  const [heartBursts, setHeartBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [fireBursts, setFireBursts] = useState<number[]>([]);
  const [fireDelta, setFireDelta] = useState(0);
  const [liveLikeDelta, setLiveLikeDelta] = useState(0);
  const [liveFireDelta, setLiveFireDelta] = useState(0);

  // Live organic auto-increasing likes & fire counter while clip is active
  useEffect(() => {
    if (!isActive) return;
    let cancelled = false;
    let timerId: number | null = null;
    const scheduleTick = () => {
      const delayMs = 3500 + Math.floor(Math.random() * 2500); // 3.5s - 6.0s
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const likeBump = Math.random() < 0.78 ? 1 + Math.floor(Math.random() * 3) : 0;
        const fireBump = Math.random() < 0.65 ? 1 + Math.floor(Math.random() * 2) : 0;
        if (likeBump > 0) setLiveLikeDelta((d) => d + likeBump);
        if (fireBump > 0) setLiveFireDelta((d) => d + fireBump);
        scheduleTick();
      }, delayMs);
    };
    scheduleTick();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isActive, clip.id]);

  const dramaRating = drama?.rating ?? 8.7;
  const formattedLikes = useMemo(
    () => formatSocialCount(`${clip.id}-like`, 'like', dramaRating, liveLikeDelta + (isLiked ? 1 : 0)),
    [clip.id, dramaRating, liveLikeDelta, isLiked]
  );
  const formattedFires = useMemo(
    () => formatSocialCount(`${clip.id}-fire`, 'fire', dramaRating, liveFireDelta + fireDelta),
    [clip.id, dramaRating, liveFireDelta, fireDelta]
  );
  const [showSynopsis, setShowSynopsis] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [tapFeedbackIcon, setTapFeedbackIcon] = useState<'play' | 'pause' | null>(null);

  const startOffset = clip.startTime || 0;
  const endOffset = clip.endTime && clip.endTime > startOffset ? clip.endTime : 0;

  // Resolve video URL when near active
  useEffect(() => {
    if (!isNearActive) return;
    let cancelled = false;
    hasSeekedStartRef.current = false;
    setHasVideoFrame(false);
    setIsBuffering(true);

    const resolveStream = async () => {
      const meta = resolveUniversalVideoSource(clip.streamUrl, 0);
      if (meta.asyncProvider?.provider === 'archive') {
        const cached = getCachedArchiveOrgDirectStream(meta.asyncProvider.id);
        if (cached) {
          if (!cancelled) {
            setResolvedType('video');
            setResolvedSrc(cached);
            setIsHlsStream(/\.m3u8(\?|$)/i.test(cached));
          }
          return;
        }
        const direct = await resolveArchiveOrgDirectStream(meta.asyncProvider.id);
        if (!cancelled) {
          if (direct) {
            setResolvedType('video');
            setResolvedSrc(direct);
            setIsHlsStream(/\.m3u8(\?|$)/i.test(direct));
          } else {
            setResolvedType('iframe');
            setResolvedSrc(`https://archive.org/embed/${meta.asyncProvider.id}`);
            setIsBuffering(false);
          }
        }
        return;
      }

      if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
        const pickHighestBitrate = (streams: Array<{ height: number; proxiedUrl: string }>) => {
          const sorted = [...streams].sort((a, b) => (b.height || 0) - (a.height || 0));
          return (
            sorted.find((s) => s.height >= 1080) ||
            sorted.find((s) => s.height >= 720) ||
            sorted[0]
          );
        };
        const cached = getCachedOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
        if (cached && cached.ok && (cached.streams.length > 0 || cached.proxiedHlsUrl)) {
          const picked = pickHighestBitrate(cached.streams);
          const src = picked?.proxiedUrl || cached.proxiedHlsUrl || '';
          if (src && !cancelled) {
            setResolvedType('video');
            setResolvedSrc(src);
            setIsHlsStream(!picked?.proxiedUrl && Boolean(cached.proxiedHlsUrl));
            return;
          }
        }
        const extracted = await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
        if (!cancelled) {
          if (extracted.ok && (extracted.streams.length > 0 || extracted.proxiedHlsUrl)) {
            const picked = pickHighestBitrate(extracted.streams);
            const src = picked?.proxiedUrl || extracted.proxiedHlsUrl || '';
            setResolvedType('video');
            setResolvedSrc(src);
            setIsHlsStream(!picked?.proxiedUrl && Boolean(extracted.proxiedHlsUrl));
          } else {
            setResolvedType('iframe');
            setResolvedSrc(
              meta.asyncProvider.provider === 'okru'
                ? `https://ok.ru/videoembed/${meta.asyncProvider.id}?autoplay=1`
                : meta.asyncProvider.rawUrl
            );
            setIsBuffering(false);
          }
        }
        return;
      }

      if (!cancelled) {
        setResolvedType(meta.type);
        setResolvedSrc(meta.src);
        setIsHlsStream(/\.m3u8(\?|$)/i.test(meta.src));
        if (meta.type === 'iframe') setIsBuffering(false);
      }
    };

    void resolveStream();
    return () => {
      cancelled = true;
    };
  }, [isNearActive, clip.streamUrl]);

  // Resolve paired external dubbed audio if present
  useEffect(() => {
    if (!isNearActive || !clip.externalAudioUrl) {
      setExtAudioSrc('');
      setExtAudioReady(false);
      setExtAudioFailed(false);
      return;
    }
    let cancelled = false;
    audioProxyRetriedRef.current = false;
    setExtAudioFailed(false);
    setExtAudioReady(false);

    void resolveExternalAudioStream(clip.externalAudioUrl).then((res) => {
      if (cancelled) return;
      if (res.ok && res.src) {
        setExtAudioSrc(res.src);
      } else {
        setExtAudioFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isNearActive, clip.externalAudioUrl]);

  // Attach HLS or direct source to video element
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || resolvedType !== 'video' || !resolvedSrc) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (isHlsStream && Hls.isSupported()) {
      const hls = new Hls({ ...TURBO_HLS_CONFIG, maxBufferLength: 20 });
      hlsRef.current = hls;
      hls.loadSource(resolvedSrc);
      hls.attachMedia(vid);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (isActive && !isPaused) {
          vid.play().catch(() => {});
        }
      });
    } else {
      vid.src = resolvedSrc;
      vid.load();
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [resolvedSrc, resolvedType, isHlsStream]);

  // Attach external audio source when present
  useEffect(() => {
    const aud = audioRef.current;
    if (!aud || !extAudioSrc || extAudioFailed) return;

    if (audioHlsRef.current) {
      audioHlsRef.current.destroy();
      audioHlsRef.current = null;
    }

    if (/\.m3u8(\?|$)/i.test(extAudioSrc) && Hls.isSupported()) {
      const hls = new Hls(TURBO_HLS_CONFIG);
      audioHlsRef.current = hls;
      hls.loadSource(extAudioSrc);
      hls.attachMedia(aud);
    } else {
      aud.src = extAudioSrc;
    }

    return () => {
      if (audioHlsRef.current) {
        audioHlsRef.current.destroy();
        audioHlsRef.current = null;
      }
    };
  }, [extAudioSrc, extAudioFailed]);

  const attemptVideoPlay = useCallback(
    (vid: HTMLVideoElement, aud: HTMLVideoElement | null, useExternalAudio: boolean) => {
      vid
        .play()
        .then(() => {
          setAutoplayMutedFallback(false);
          if (aud && useExternalAudio) {
            if (Math.abs(aud.currentTime - vid.currentTime) > 0.45) {
              try {
                aud.currentTime = vid.currentTime;
              } catch {
                // ignore
              }
            }
            aud.play().catch(() => {});
          }
        })
        .catch(() => {
          // If browser blocked unmuted autoplay, fallback immediately to muted autoplay so the video frame plays!
          if (!vid.muted) {
            vid.muted = true;
            setAutoplayMutedFallback(true);
            vid.play().catch(() => {});
          }
        });
    },
    []
  );

  // Sync play/pause & mute state cleanly
  useEffect(() => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (!vid) return;

    const useExternalAudio = Boolean(extAudioSrc && !extAudioFailed && extAudioReady);
    vid.muted = isMuted || useExternalAudio || autoplayMutedFallback;
    vid.volume = useExternalAudio || isMuted || autoplayMutedFallback ? 0 : 1.0;

    if (aud) {
      aud.muted = isMuted || !useExternalAudio || autoplayMutedFallback;
      aud.volume = useExternalAudio && !isMuted && !autoplayMutedFallback ? 1.0 : 0;
    }

    if (!isActive || isPaused || isPausedExternally) {
      vid.pause();
      aud?.pause();
      return;
    }

    if (startOffset > 0 && !hasSeekedStartRef.current && vid.readyState >= 1) {
      try {
        const clampedStart =
          vid.duration && vid.duration > 10 && startOffset >= vid.duration - 4
            ? Math.max(0, startOffset % Math.max(10, vid.duration - 8))
            : startOffset;
        if (Math.abs(vid.currentTime - clampedStart) > 1.5) {
          vid.currentTime = clampedStart;
        }
        hasSeekedStartRef.current = true;
      } catch {
        // ignore seek before ready
      }
    }

    if (resolvedSrc) {
      attemptVideoPlay(vid, aud, useExternalAudio);
    }
  }, [
    isActive,
    isPaused,
    isPausedExternally,
    isMuted,
    autoplayMutedFallback,
    extAudioSrc,
    extAudioFailed,
    extAudioReady,
    startOffset,
    resolvedSrc,
    attemptVideoPlay,
  ]);

  useEffect(() => {
    if (!isMuted) {
      setAutoplayMutedFallback(false);
    }
  }, [isMuted]);

  useEffect(() => {
    if (!isActive || resolvedType !== 'video') return;
    if (!isBuffering && hasVideoFrame) return;
    const watchdog = window.setInterval(() => {
      const vid = videoRef.current;
      if (vid && vid.currentTime > 0 && !vid.paused && !vid.ended && vid.readyState >= 2) {
        setLoadPercent(100);
        setHasVideoFrame(true);
        setIsBuffering(false);
      }
    }, 250);
    return () => window.clearInterval(watchdog);
  }, [isActive, resolvedType, isBuffering, hasVideoFrame]);

  const handleVideoLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setDuration(vid.duration || 0);
    if (startOffset > 0 && !hasSeekedStartRef.current) {
      try {
        const clampedStart =
          vid.duration > 10 && startOffset >= vid.duration - 4
            ? Math.max(0, startOffset % Math.max(10, vid.duration - 8))
            : startOffset;
        vid.currentTime = clampedStart;
        hasSeekedStartRef.current = true;
      } catch {
        // ignore
      }
    }
    if (isActive && !isPaused && !isPausedExternally) {
      const useExternalAudio = Boolean(extAudioSrc && !extAudioFailed && extAudioReady);
      attemptVideoPlay(vid, audioRef.current, useExternalAudio);
    }
  };

  const lastReelTimeUpdateRef = useRef<number>(0);

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    if (vid.currentTime > 0 && !vid.paused && !vid.ended && vid.readyState >= 2) {
      setLoadPercent(100);
      setHasVideoFrame(true);
      setIsBuffering(false);
    }
    const nowWall = Date.now();
    const shouldTick = nowWall - lastReelTimeUpdateRef.current >= 250 || vid.paused;
    if (shouldTick) {
      lastReelTimeUpdateRef.current = nowWall;
      setCurrentTime(t);
    }

    if (endOffset > startOffset) {
      const durLimit = vid.duration && vid.duration > 10 ? vid.duration - 4 : endOffset;
      const effStart = startOffset >= durLimit ? Math.max(0, startOffset % Math.max(10, durLimit)) : startOffset;
      const effEnd = Math.min(durLimit, effStart + (endOffset - startOffset));
      if (t >= effEnd) {
        try {
          vid.currentTime = effStart;
          if (audioRef.current && extAudioSrc && !extAudioFailed) {
            audioRef.current.currentTime = effStart;
          }
        } catch {
          // ignore
        }
      }
    }

    const aud = audioRef.current;
    if (shouldTick && aud && extAudioSrc && !extAudioFailed && extAudioReady && isActive && !isPaused && !isPausedExternally) {
      if (Math.abs(aud.currentTime - t) > 0.45) {
        try {
          aud.currentTime = t;
        } catch {
          // ignore
        }
      }
      if (aud.paused && !vid.paused) {
        aud.play().catch(() => {});
      }
    }
  };

  const handleSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (autoplayMutedFallback) {
      setAutoplayMutedFallback(false);
      onUnmuteFromAutoplayNotice();
    }

    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const tapX = e.clientX - rect.left;
    const tapY = e.clientY - rect.top;

    if (now - lastTapRef.current < 280) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      const burstId = Date.now() + Math.random();
      setHeartBursts((prev) => [...prev, { id: burstId, x: tapX, y: tapY }]);
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 950);
      onToggleLike(clip, true);
      return;
    }

    lastTapRef.current = now;
    if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = window.setTimeout(() => {
      setIsPaused((prev) => {
        const nextPaused = !prev;
        setTapFeedbackIcon(nextPaused ? 'pause' : 'play');
        window.setTimeout(() => setTapFeedbackIcon(null), 550);
        return nextPaused;
      });
    }, 260);
  };

  const handleFireBoost = () => {
    setFireDelta((c) => c + 1);
    const id = Date.now() + Math.random();
    setFireBursts((prev) => [...prev, id]);
    window.setTimeout(() => {
      setFireBursts((prev) => prev.filter((b) => b !== id));
    }, 900);
  };

  const handleShareClip = () => {
    const dramaTarget = drama || { id: clip.dramaId, title: clip.title };
    const sharePath = getDramaWatchPath(dramaTarget, clip.episodeNumber || 1);
    const shareUrl = `${window.location.origin}${sharePath}?clip=${encodeURIComponent(clip.id)}`;
    if (navigator.share) {
      navigator
        .share({
          title: `${clip.title} — ${clip.label || (isMovieContent(drama) ? 'Full Movie Clip' : 'VIP Clip')}`,
          text: `Watch this scene from ${clip.title} on AsiaFlix Prime!`,
          url: shareUrl,
        })
        .catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2000);
  };

  const segDuration =
    endOffset > startOffset ? endOffset - startOffset : Math.max(duration || 40, 1);
  const segElapsed =
    endOffset > startOffset
      ? Math.max(0, Math.min(segDuration, currentTime - startOffset))
      : Math.max(0, Math.min(segDuration, currentTime));
  const segPct = Math.max(0, Math.min(100, (segElapsed / Math.max(1, segDuration)) * 100));

  const handleScrub = (val: number) => {
    const targetTime = (endOffset > startOffset ? startOffset : 0) + (val / 100) * segDuration;
    if (videoRef.current) {
      try {
        videoRef.current.currentTime = targetTime;
        setCurrentTime(targetTime);
      } catch {
        // ignore
      }
    }
    if (audioRef.current && extAudioSrc && !extAudioFailed) {
      try {
        audioRef.current.currentTime = targetTime;
      } catch {
        // ignore
      }
    }
  };

  const isSameOriginStream =
    resolvedSrc.startsWith('/') ||
    resolvedSrc.startsWith('blob:') ||
    (typeof window !== 'undefined' && resolvedSrc.startsWith(window.location.origin));

  return (
    <section className="relative w-full h-[100dvh] snap-start snap-always shrink-0 flex items-center justify-center bg-black overflow-hidden select-none">
      {/* Ambient Blurred Glow Backdrop */}
      <img
        src={clip.backdrop || clip.poster}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-40 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/20 to-black/90 pointer-events-none" />

      {/* Full-Frame Mobile Video Stage */}
      <div
        ref={stageBoxRef}
        className="w-full h-full sm:max-w-[430px] sm:h-[92vh] sm:my-auto sm:rounded-3xl mx-auto relative overflow-hidden bg-black sm:border sm:border-white/15 sm:shadow-[0_0_80px_rgba(229,9,20,0.28)] flex items-center justify-center touch-pan-y"
      >
        {isNearActive && resolvedType === 'video' ? (
          <>
            <video
              ref={videoRef}
              playsInline
              loop={!(endOffset > startOffset)}
              preload="auto"
              controlsList="nodownload noplaybackrate"
              crossOrigin={isSameOriginStream ? 'anonymous' : undefined}
              onLoadedMetadata={handleVideoLoadedMetadata}
              onProgress={(e) => {
                const vid = e.currentTarget;
                if (vid.duration > 0 && vid.buffered.length > 0) {
                  const end = vid.buffered.end(vid.buffered.length - 1);
                  const pct = Math.min(96, Math.round((end / vid.duration) * 100));
                  setLoadPercent((p) => Math.max(p, pct));
                }
              }}
              onLoadedData={() => {
                setLoadPercent(100);
                setHasVideoFrame(true);
                setIsBuffering(false);
              }}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => {
                setLoadPercent(100);
                setHasVideoFrame(true);
                setIsBuffering(false);
              }}
              onPlaying={() => {
                setLoadPercent(100);
                setHasVideoFrame(true);
                setIsBuffering(false);
              }}
              onTimeUpdate={handleVideoTimeUpdate}
              onError={() => {
                const cur = videoRef.current?.src || '';
                if (cur && !cur.includes('/api/okru-proxy') && /^https?:\/\//i.test(resolvedSrc)) {
                  const proxied = buildProxiedMediaUrl(resolvedSrc);
                  if (proxied !== resolvedSrc) {
                    setResolvedSrc(proxied);
                    return;
                  }
                }
                setIsBuffering(false);
              }}
              style={{
                filter: buildVideoEditCssFilter(
                  editProfile,
                  'contrast(1.06) saturate(1.08) brightness(1.02)'
                ),
                transform: buildVideoTransformStyle(editProfile).transform,
                clipPath: buildVideoTransformStyle(editProfile).clipPath,
              }}
              className="w-full h-full object-cover"
            />
            <canvas
              ref={delogoCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full z-[6]"
            />
            {!hasVideoFrame && (
              <img
                src={clip.poster}
                alt={clip.title}
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover z-[5]"
              />
            )}
          </>
        ) : isNearActive && resolvedType === 'iframe' && resolvedSrc ? (
          <div className="w-full h-full overflow-hidden flex items-center justify-center bg-black touch-pan-y">
            <iframe
              src={resolvedSrc}
              title={clip.title}
              allow="autoplay; fullscreen; encrypted-media"
              style={{ transform: 'scale(1.24)', transformOrigin: 'center center' }}
              className="w-full h-full border-0 pointer-events-none"
            />
          </div>
        ) : (
          <img
            src={clip.poster}
            alt={clip.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-85"
          />
        )}

        {/* Hidden Paired External Dubbed Audio Track */}
        {clip.externalAudioUrl && isNearActive && (
          <video
            ref={audioRef}
            className="hidden"
            playsInline
            preload="auto"
            onCanPlay={() => setExtAudioReady(true)}
            onError={() => {
              if (!audioProxyRetriedRef.current && extAudioSrc && !extAudioSrc.includes('/api/okru-proxy')) {
                audioProxyRetriedRef.current = true;
                setExtAudioSrc(`/api/okru-proxy?url=${encodeURIComponent(extAudioSrc)}`);
                return;
              }
              setExtAudioFailed(true);
            }}
          />
        )}

        {/* Tap / Double-Tap Surface */}
        {resolvedType === 'video' && (
          <div onClick={handleSurfaceTap} className="absolute inset-0 z-10 cursor-pointer" />
        )}

        {/* Browser Autoplay Unmute Prompt Chip (only appears if OS forced muted autoplay) */}
        {isActive && autoplayMutedFallback && !isMuted && resolvedType === 'video' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAutoplayMutedFallback(false);
              onUnmuteFromAutoplayNotice();
            }}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-[#ff1e56]/60 text-white text-[11px] font-black shadow-lg cursor-pointer"
          >
            <VolumeX className="w-3.5 h-3.5 text-[#ff1e56]" />
            <span>Tap for Sound</span>
          </button>
        )}

        {/* Buffering Spinner + Live 1%..100% Preload Progress */}
        {isActive && isBuffering && resolvedType === 'video' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/25">
            <div className="w-11 h-11 rounded-full border-3 border-white/20 border-t-[#ff1e56] animate-spin" />
            <span className="px-2.5 py-0.5 rounded-full bg-black/75 border border-white/15 text-[11px] font-black text-white tabular-nums tracking-wide">
              Loading {Math.min(100, Math.max(1, loadPercent))}%
            </span>
          </div>
        )}

        {/* Single-Tap Play/Pause Brief Indicator */}
        {tapFeedbackIcon && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center animate-ping">
            <div className="w-16 h-16 rounded-full bg-black/65 backdrop-blur-md border border-white/25 flex items-center justify-center text-white">
              {tapFeedbackIcon === 'pause' ? (
                <Pause className="w-7 h-7" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-0.5" />
              )}
            </div>
          </div>
        )}

        {/* Double-Tap Neon Heart Burst Particles */}
        {heartBursts.map((b) => (
          <div
            key={b.id}
            style={{ left: b.x - 42, top: b.y - 42 }}
            className="pointer-events-none absolute z-30 w-[84px] h-[84px] flex items-center justify-center animate-[afpHeartPop_0.9s_ease-out_forwards]"
          >
            <Heart className="w-20 h-20 text-[#ff1e56] fill-[#ff1e56] drop-shadow-[0_0_26px_rgba(255,30,86,0.95)]" />
          </div>
        ))}

        {/* First-Clip 2.8s Transparent Floating Logo Reveal */}
        {isFirstClip && showFirstClipLogoReveal && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30"
            style={{ background: 'transparent' }}
          >
            <img
              src={transparentLogoSrc}
              alt="AsiaFlix Prime"
              referrerPolicy="no-referrer"
              style={{
                filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 18px rgba(255,42,133,0.85))',
                mixBlendMode: 'screen',
                background: 'transparent',
                animation: 'afpClipLogoGlide 2.8s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
              className="absolute w-32 h-32 object-contain"
            />
          </div>
        )}

        {/* Persistent Top-Right Transparent Mini Watermark */}
        {(!isFirstClip || !showFirstClipLogoReveal) && (
          <img
            src={transparentLogoSrc}
            alt="AsiaFlix Prime"
            referrerPolicy="no-referrer"
            style={{
              filter: 'url(#asiaflix-remove-black) drop-shadow(0 0 10px rgba(255,42,133,0.65))',
              mixBlendMode: 'screen',
              background: 'transparent',
            }}
            className="pointer-events-none absolute top-14 right-3.5 z-20 h-9 w-auto object-contain opacity-90"
          />
        )}

        {/* Bottom Scrim Gradient */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-black via-black/75 to-transparent z-10" />

        {/* Right-Side Minimalist Reels Floating Icons */}
        <div className="absolute right-3 bottom-16 z-30 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(clip);
            }}
            aria-label="Like reel"
            className="flex flex-col items-center gap-0.5 group cursor-pointer active:scale-90 transition-transform"
          >
            <Heart
              className={`w-6 h-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] transition-all ${
                isLiked ? 'text-[#ff1e56] fill-[#ff1e56] scale-110' : 'text-white'
              }`}
            />
            <span className="text-[10px] font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] tabular-nums">
              {formattedLikes}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleFireBoost();
            }}
            aria-label="Send fire hype"
            className="relative flex flex-col items-center gap-0.5 group cursor-pointer active:scale-90 transition-transform"
          >
            {fireBursts.map((b) => (
              <span
                key={b}
                className="pointer-events-none absolute -top-6 text-xl animate-[afpFireFloat_0.85s_ease-out_forwards]"
              >
                🔥
              </span>
            ))}
            <Flame className="w-6 h-6 text-amber-300 fill-amber-400/50 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            <span className="text-[10px] font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] tabular-nums">
              {formattedFires}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(drama);
            }}
            aria-label="Save drama to watchlist"
            className="flex flex-col items-center gap-0.5 group cursor-pointer active:scale-90 transition-transform"
          >
            <Bookmark
              className={`w-6 h-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                isWatchlisted ? 'text-amber-300 fill-amber-300' : 'text-white'
              }`}
            />
            <span className="text-[10px] font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
              {isWatchlisted ? 'Saved' : 'Save'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAutoplayMutedFallback(false);
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute reel' : 'Mute reel'}
            className="flex flex-col items-center gap-0.5 group cursor-pointer active:scale-90 transition-transform"
          >
            {isMuted || autoplayMutedFallback ? (
              <VolumeX className="w-6 h-6 text-red-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            ) : (
              <Volume2 className="w-6 h-6 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            )}
            <span className="text-[10px] font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
              {isMuted || autoplayMutedFallback ? 'Muted' : 'Sound'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleShareClip();
            }}
            aria-label="Share reel"
            className="flex flex-col items-center gap-0.5 group cursor-pointer active:scale-90 transition-transform"
          >
            {shareCopied ? (
              <Check className="w-6 h-6 text-emerald-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            ) : (
              <Share2 className="w-6 h-6 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            )}
            <span className="text-[10px] font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
              {shareCopied ? 'Copied' : 'Share'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onWatchFullEpisode(clip);
            }}
            title={`Open ${clip.title}`}
            className="w-8 h-8 rounded-full p-0.5 bg-gradient-to-tr from-[#e50914] via-[#ff1e56] to-[#ff7a00] animate-[spin_7s_linear_infinite] cursor-pointer shadow-lg"
          >
            <img
              src={clip.poster}
              alt={clip.title}
              referrerPolicy="no-referrer"
              className="w-full h-full rounded-full object-cover border border-black"
            />
          </button>
        </div>

        {/* Bottom-Left Compact Reels Metadata & Inline Watch Ep Pill */}
        <div className="absolute left-3 right-16 bottom-4 z-30 max-w-[78%] space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              @asiaflix.prime
            </span>
            {clip.audio && (
              <span className="px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-md border border-white/15 text-emerald-200 text-[9px] font-extrabold">
                {clip.audio === 'Hindi Dubbed'
                  ? '🇮🇳 Hindi'
                  : clip.audio === 'Hindi Fan Dubbed'
                  ? '🎙️ Fan Dub'
                  : '🌏 Eng Sub'}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onWatchFullEpisode(clip);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] text-white text-[10px] font-black shadow-[0_2px_12px_rgba(229,9,20,0.65)] active:scale-95 transition-transform cursor-pointer"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              <span>{isMovieContent(drama) ? 'Watch Full Movie' : `Watch Ep ${clip.episodeNumber || 1}`}</span>
            </button>
          </div>

          <h3 className="text-sm sm:text-base font-black text-white leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] line-clamp-1">
            {clip.title}
          </h3>

          {clip.synopsis && (
            <p
              onClick={(e) => {
                e.stopPropagation();
                setShowSynopsis((s) => !s);
              }}
              className={`text-[11px] text-zinc-200/90 leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] cursor-pointer ${
                showSynopsis ? 'line-clamp-4 bg-black/60 p-1.5 rounded-lg backdrop-blur-md' : 'line-clamp-2'
              }`}
            >
              {clip.synopsis}
            </p>
          )}
        </div>

        {/* Ultra-Thin Flush Bottom Crimson-Pink Progress Bar */}
        {resolvedType === 'video' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-30 h-3 flex items-end cursor-pointer group/rprog"
          >
            <div className="relative w-full h-[2.5px] group-hover/rprog:h-1 bg-white/25 transition-all">
              <div
                style={{ width: `${segPct}%` }}
                className="h-full bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-[#ff7a00] shadow-[0_0_8px_rgba(255,30,86,0.85)]"
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={segPct}
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="Scrub reel progress"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
        )}
      </div>
    </section>
  );
};

interface ClipsFeedModalProps {
  isOpen: boolean;
  onClose: () => void;
  dramas: DramaItem[];
  onOpenDramaEpisode: (drama: DramaItem, epNum: number, track: AudioType, startTime?: number) => void;
  onToggleWatchlist: (drama: DramaItem) => void;
  isWatchlisted: (dramaId: string) => boolean;
  preferredAudio?: AudioType;
  initialClipId?: string | null;
  customLogoUrl?: string;
  isAdminAuthenticated?: boolean;
  canBypassCaptureProtection?: boolean;
  showAdminClipCount?: boolean;
  isInstalledApp?: boolean;
  onRequestInstallApp?: () => void;
}

export const ClipsFeedModal: React.FC<ClipsFeedModalProps> = ({
  isOpen,
  onClose,
  dramas,
  onOpenDramaEpisode,
  onToggleWatchlist,
  isWatchlisted,
  preferredAudio,
  initialClipId,
  customLogoUrl,
  isAdminAuthenticated = false,
  canBypassCaptureProtection = isAdminAuthenticated,
  showAdminClipCount: _showAdminClipCount = isAdminAuthenticated,
  isInstalledApp: _isInstalledApp,
  onRequestInstallApp: _onRequestInstallApp,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const transparentLogoSrc = useTransparentLogo(customLogoUrl || OFFICIAL_WATERMARK_LOGO_URL);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isUnder18, setIsUnder18] = useState<boolean>(() => isUserUnder18());
  const [likedIds, setLikedIds] = useState<Set<string>>(() => {
    return new Set(getLikedClipsList().map((c) => c.id));
  });
  const [showFirstClipLogoReveal, setShowFirstClipLogoReveal] = useState(true);
  const [reelSessionMb, setReelSessionMb] = useState(0.4);
  const [reelSpeedMbps, setReelSpeedMbps] = useState(14.2);

  useEffect(() => {
    const syncAge = () => setIsUnder18(isUserUnder18());
    window.addEventListener(USER_AGE_UPDATED_EVENT, syncAge);
    window.addEventListener('storage', syncAge);
    return () => {
      window.removeEventListener(USER_AGE_UPDATED_EVENT, syncAge);
      window.removeEventListener('storage', syncAge);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => {
      const conn =
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { connection?: { downlink?: number } }).connection
          : undefined;
      setReelSpeedMbps(Number(conn?.downlink) || 14.2);
      setReelSessionMb((prev) => prev + 0.16);
      trackStreamNetworkUsageMB(0.16);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  const dramaById = useMemo(() => {
    const map = new Map<string, DramaItem>();
    dramas.forEach((d) => map.set(d.id, d));
    return map;
  }, [dramas]);

  const visibleClips = useMemo(() => {
    const built = buildAllDramaClips(dramas, preferredAudio).filter((c) => {
      if (!isUnder18) return true;
      const d = dramaById.get(c.dramaId);
      return !(d && getAgeRatingMeta(d.ageRating).is18Plus);
    });
    if (initialClipId) {
      const idx = built.findIndex((c) => c.id === initialClipId);
      if (idx > 0) {
        const picked = built[idx];
        return [picked, ...built.slice(0, idx), ...built.slice(idx + 1)];
      }
    }
    return built;
  }, [dramas, preferredAudio, initialClipId, isUnder18, dramaById]);

  useEffect(() => {
    if (!isOpen) return;
    const nextClip = visibleClips[activeIndex + 1];
    if (nextClip?.streamUrl) prewarmMediaRange256KB(nextClip.streamUrl);
    const next2 = visibleClips[activeIndex + 2];
    if (next2?.streamUrl) prewarmMediaRange256KB(next2.streamUrl);
  }, [isOpen, activeIndex, visibleClips]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(0);
    setShowFirstClipLogoReveal(true);
    setLikedIds(new Set(getLikedClipsList().map((c) => c.id)));
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0 });
    }
    const timer = window.setTimeout(() => {
      setShowFirstClipLogoReveal(false);
    }, 2900);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialClipId]);

  const scrollToClipIndex = useCallback(
    (idx: number) => {
      const container = scrollContainerRef.current;
      if (!container || visibleClips.length === 0) return;
      const clamped = Math.max(0, Math.min(visibleClips.length - 1, idx));
      const slideHeight = container.clientHeight || window.innerHeight || 1;
      container.scrollTo({
        top: clamped * slideHeight,
        behavior: 'smooth',
      });
      setActiveIndex(clamped);
    },
    [visibleClips.length]
  );

  // Escape & ArrowUp/ArrowDown keyboard support
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown') {
        scrollToClipIndex(Math.min(visibleClips.length - 1, activeIndex + 1));
      }
      if (e.key === 'ArrowUp') {
        scrollToClipIndex(Math.max(0, activeIndex - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeIndex, visibleClips.length, onClose, scrollToClipIndex]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || container.clientHeight <= 0) return;
    const idx = Math.round(container.scrollTop / container.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < visibleClips.length) {
      setActiveIndex(idx);
    }
  };

  const handleToggleLike = (clip: ClipItem, forceLike = false) => {
    const { list } = toggleClipLikeStorage(clip, forceLike);
    setLikedIds(new Set(list.map((c) => c.id)));
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AsiaFlix Prime Clips Feed"
      style={
        canBypassCaptureProtection
          ? undefined
          : {
              userSelect: 'none',
              WebkitUserSelect: 'none',
              WebkitTouchCallout: 'none',
            }
      }
      onContextMenu={(e) => {
        if (!canBypassCaptureProtection) {
          e.preventDefault();
        }
      }}
      className="afp-keep-dark fixed inset-0 z-[95] h-[100dvh] w-full bg-black overflow-hidden"
    >
      <style>{`
        @keyframes afpClipLogoGlide {
          0% {
            top: 24%;
            left: 50%;
            transform: translate(-50%, -50%) scale(0.75);
            opacity: 0;
          }
          18% {
            top: 24%;
            left: 50%;
            transform: translate(-50%, -50%) scale(1.15);
            opacity: 1;
          }
          58% {
            top: 24%;
            left: 50%;
            transform: translate(-50%, -50%) scale(1.06);
            opacity: 1;
          }
          100% {
            top: 56px;
            left: calc(100% - 14px);
            transform: translate(-100%, 0%) scale(0.3);
            opacity: 0.9;
          }
        }
        @keyframes afpHeartPop {
          0% { transform: scale(0.4) rotate(-10deg); opacity: 0; }
          25% { transform: scale(1.25) rotate(6deg); opacity: 1; }
          60% { transform: scale(1.0) rotate(-3deg); opacity: 0.95; }
          100% { transform: scale(1.45) translateY(-48px); opacity: 0; }
        }
        @keyframes afpFireFloat {
          0% { transform: translateY(0) scale(0.8); opacity: 1; }
          100% { transform: translateY(-44px) scale(1.35); opacity: 0; }
        }
      `}</style>

      {/* Clean Minimal Top Header Bar (with Sleek Glassmorphic Network Usage Pill) */}
      <div className="absolute top-0 inset-x-0 z-40 px-4 sm:px-6 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-xl border border-[#ff1e56]/40 text-white">
            <Clapperboard className="w-3.5 h-3.5 text-[#ff1e56]" />
            <span className="text-xs sm:text-sm font-black tracking-tight">🎬 Clips</span>
          </div>
          {isAdminAuthenticated && (
            <div className="bg-white/[0.06] backdrop-blur-md border border-white/10 rounded-full px-2.5 py-0.5 flex items-center gap-1.5 text-[10px] text-white/80 font-medium tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{(reelSpeedMbps / 8).toFixed(1)} MB/s</span>
              <span className="opacity-50">•</span>
              <span>{reelSessionMb.toFixed(1)} MB</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto w-10 h-10 rounded-full bg-black/65 hover:bg-[#e50914] border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close Clips Feed"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Vertical Snap-Scroll Feed */}
      {visibleClips.length === 0 ? (
        <div className="h-[100dvh] w-full flex flex-col items-center justify-center text-center p-6 space-y-3">
          <Sparkles className="w-10 h-10 text-[#ff1e56]" />
          <h3 className="text-lg font-black text-white">No Playable Clips Ready Yet</h3>
          <p className="text-xs text-zinc-400 max-w-sm">
            Clips are automatically generated from every drama episode stream and Google Sheet Clips column.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff1e56] text-white text-xs font-black cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      ) : (
        <>
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            onWheel={(e) => e.stopPropagation()}
            className="h-[100dvh] w-full overflow-y-scroll snap-y snap-mandatory scroll-smooth touch-pan-y overscroll-contain no-scrollbar"
          >
            {visibleClips.map((clip, idx) => {
              const drama = dramaById.get(clip.dramaId);
              const isNear = idx >= activeIndex - 1 && idx <= activeIndex + 2;
              return (
                <ClipSlide
                  key={clip.id}
                  clip={clip}
                  drama={drama}
                  isActive={idx === activeIndex}
                  isNearActive={isNear}
                  isFirstClip={idx === 0}
                  showFirstClipLogoReveal={showFirstClipLogoReveal}
                  isMuted={isMuted}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onUnmuteFromAutoplayNotice={() => setIsMuted(false)}
                  isLiked={likedIds.has(clip.id)}
                  onToggleLike={handleToggleLike}
                  isWatchlisted={isWatchlisted(clip.dramaId)}
                  onToggleWatchlist={(d) => {
                    if (d) onToggleWatchlist(d);
                  }}
                  onWatchFullEpisode={(targetClip) => {
                    const d = dramaById.get(targetClip.dramaId);
                    if (d) {
                      onClose();
                      onOpenDramaEpisode(
                        d,
                        targetClip.episodeNumber || 1,
                        targetClip.audio || 'Hindi Dubbed',
                        targetClip.startTime
                      );
                    }
                  }}
                  transparentLogoSrc={transparentLogoSrc}
                  isPausedExternally={false}
                />
              );
            })}
          </div>

          {/* Floating Up / Down Clip Switcher Controls */}
          {visibleClips.length > 1 && (
            <div className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => scrollToClipIndex(activeIndex - 1)}
                disabled={activeIndex <= 0}
                aria-label="Previous Clip"
                className="flex flex-col items-center justify-center w-11 py-2 rounded-2xl bg-black/65 hover:bg-black/85 border border-white/20 text-white backdrop-blur-md shadow-lg transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronUp className="w-4 h-4" />
                <span className="text-[9px] font-black uppercase tracking-wider mt-0.5">Prev</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToClipIndex(activeIndex + 1)}
                disabled={activeIndex >= visibleClips.length - 1}
                aria-label="Next Clip"
                className="flex flex-col items-center justify-center w-11 py-2 rounded-2xl bg-black/65 hover:bg-black/85 border border-white/20 text-white backdrop-blur-md shadow-lg transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <span className="text-[9px] font-black uppercase tracking-wider mb-0.5">Next</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
