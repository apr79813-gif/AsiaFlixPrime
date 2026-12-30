import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  X,
  Gamepad2,
  Trophy,
  Wifi,
  WifiOff,
  Copy,
  Check,
  Coins,
  Gem,
  Flame,
  Sparkles,
  RotateCcw,
  Gift,
  Zap,
  Globe,
  Swords,
  Target,
  Shield,
  Play,
  Users,
  Film,
  Volume2,
  VolumeX,
  ExternalLink,
} from 'lucide-react';
import Hls from 'hls.js';
import { DramaItem } from '../types/drama';
import { recordQuizWinGamification } from '../services/vipPlayerHelper';
import { getTodayIstDateString } from '../services/festivalThemeService';
import { AdConfig } from '../services/supabaseService';
import { AdBannerSlot } from './AdBannerSlot';
import {
  ArcadeBroadcastEvent,
  ArcadeLeaderboardEntry,
  ArcadePresencePlayer,
  ArcadeProfile,
  claimArcadeMission,
  claimDailyHubReward,
  createArcadeRoomCode,
  exitArcadeLandscape,
  fetchCloudArcadeLeaderboard,
  getLevelFromXp,
  getRankTier,
  getSkinById,
  joinArcadeRealtimeRoom,
  loadArcadeProfile,
  recordArcadeMatch,
  saveArcadeProfile,
  triggerArcadeHaptic,
  updateArcadePlayerName,
} from '../services/arcadeService';
import { AsiaFlixPrimeLudo, AsiaFlixPrimeNitro, AsiaFlixPrimeStrike } from '../games/PrimeGamesSuite';
import type { LudoMode } from './arcade/NeonLudoGame';
import type { PrimeXModeId } from '../games/primex/primeXCatalog';

// Lazy-load Three.js / PrimeX 3D engine & new arcade games so initial startup stays ultra-fast
const LazyPrimeXEntry = React.lazy(() => import('../games/primex/PrimeXEntry'));
const LazyNitroDrift3DGame = React.lazy(() => import('./arcade/NitroDrift3DGame'));
const LazyCarromProGame = React.lazy(() => import('./arcade/CarromProGame'));
const LazyBubblePopGame = React.lazy(() => import('./arcade/BubblePopGame'));
const LazyTempleDashGame = React.lazy(() => import('./arcade/TempleDashGame'));
const LazyHelixStackGame = React.lazy(() => import('./arcade/HelixStackGame'));

const REWARDED_AD_QUOTA_KEY = 'afp_rewarded_ad_quota_v1';
const REWARDED_AD_DAILY_MAX = 5;
const REWARDED_AD_COOLDOWN_MS = 120_000;
const REWARDED_FREE_COINS = 150;

interface RewardedAdQuota {
  date: string;
  count: number;
  lastAt: number;
}

function readRewardedAdQuota(): RewardedAdQuota {
  const today = getTodayIstDateString();
  try {
    const raw = localStorage.getItem(REWARDED_AD_QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RewardedAdQuota>;
      if (parsed.date === today) {
        return {
          date: today,
          count: Math.max(0, Number(parsed.count) || 0),
          lastAt: Math.max(0, Number(parsed.lastAt) || 0),
        };
      }
    }
  } catch {}
  return { date: today, count: 0, lastAt: 0 };
}

function writeRewardedAdQuota(q: RewardedAdQuota): void {
  try {
    localStorage.setItem(REWARDED_AD_QUOTA_KEY, JSON.stringify(q));
  } catch {}
}

function addArcadeCoinsLocal(amount: number): ArcadeProfile {
  const prof = loadArcadeProfile();
  prof.coins = Math.max(0, Math.round((prof.coins || 0) + Math.max(0, amount)));
  saveArcadeProfile(prof);
  return prof;
}

function hasConfiguredRewardedVideoAd(adConfig?: AdConfig): boolean {
  if (!adConfig || !adConfig.enabled || adConfig.showVideoAds === false) return false;
  if (splitVastTagUrls(adConfig.vastTagUrl).length > 0) return true;
  if (
    Array.isArray(adConfig.videoAdUrls) &&
    adConfig.videoAdUrls.some((u) => /^https?:\/\//i.test((u || '').trim()))
  ) {
    return true;
  }
  return false;
}

interface RewardedVastTracking {
  impression: string[];
  start: string[];
  firstQuartile: string[];
  midpoint: string[];
  thirdQuartile: string[];
  complete: string[];
  clickTracking: string[];
}

interface RewardedCreative {
  videoUrl: string;
  isHls: boolean;
  clickThroughUrl: string;
  durationSec: number;
  tracking: RewardedVastTracking;
}

function fireRewardedBeacons(urls?: string[]): void {
  if (!Array.isArray(urls) || urls.length === 0 || typeof window === 'undefined') return;
  for (const rawUrl of urls) {
    const clean = (rawUrl || '').trim();
    if (!/^https?:\/\//i.test(clean)) continue;
    try {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = clean;
    } catch {}
  }
}

function normalizeVastUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withProto = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  return /^https?:\/\//i.test(withProto) ? withProto : '';
}

function splitVastTagUrls(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,\s]+/)
        .map((u) => normalizeVastUrl(u))
        .filter(Boolean)
    )
  ).slice(0, 5);
}

interface RewardedVastMediaCandidate {
  url: string;
  type: string;
  width: number;
  height: number;
}

function pickBestRewardedMediaFile(candidates: RewardedVastMediaCandidate[]): RewardedVastMediaCandidate | undefined {
  if (candidates.length === 0) return undefined;
  const formatRank = (m: RewardedVastMediaCandidate): number => {
    if (/mp4|webm|video\/mp4|video\/webm/i.test(m.type) || /\.(mp4|webm)(\?|$)/i.test(m.url)) return 0;
    if (/mpegurl|m3u8/i.test(m.type) || /\.m3u8(\?|$)/i.test(m.url)) return 1;
    if (m.type.startsWith('video/') || /\.(mov|m4v|ogv)(\?|$)/i.test(m.url)) return 2;
    return 3;
  };
  const orientationRank = (m: RewardedVastMediaCandidate): number => {
    if (m.width > 0 && m.height > 0) {
      return m.width > m.height ? 0 : 2;
    }
    return 1;
  };
  const sorted = [...candidates].sort((a, b) => {
    const oA = orientationRank(a);
    const oB = orientationRank(b);
    if (oA !== oB) return oA - oB;
    if (oA === 0 && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0) {
      const diffA = Math.abs(a.width / a.height - 16 / 9);
      const diffB = Math.abs(b.width / b.height - 16 / 9);
      if (Math.abs(diffA - diffB) > 0.08) return diffA - diffB;
    }
    const fA = formatRank(a);
    const fB = formatRank(b);
    if (fA !== fB) return fA - fB;
    return b.width * b.height - a.width * a.height;
  });
  return sorted[0];
}

function isPlayableVastMedia(url: string, type: string): boolean {
  if (/javascript|ecmascript|flash|shockwave|vpaid/i.test(type)) return false;
  if (/\.(js|mjs|swf|flv)(\?|$)/i.test(url)) return false;
  return true;
}

async function fetchRewardedVastXml(tagUrl: string): Promise<string | null> {
  const normalized = normalizeVastUrl(tagUrl);
  if (!normalized) return null;
  const cbVal = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const directUrl = `${normalized}${normalized.includes('?') ? '&' : '?'}cb=${encodeURIComponent(cbVal)}`;
  const proxyUrl = `/api/vast-proxy?url=${encodeURIComponent(directUrl)}`;
  const attempts: Array<{ endpoint: string; init: RequestInit }> = [
    {
      endpoint: directUrl,
      init: {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      },
    },
    {
      endpoint: proxyUrl,
      init: {
        method: 'GET',
        cache: 'no-store',
      },
    },
  ];
  for (const attempt of attempts) {
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(attempt.endpoint, { ...attempt.init, signal: controller.signal });
      window.clearTimeout(tid);
      if (res.ok) {
        const text = await res.text();
        if (text && /<(?:MediaFile|VASTAdTagURI)\b/i.test(text)) return text;
      }
    } catch {
      window.clearTimeout(tid);
    }
  }
  return null;
}

function parseRewardedVastDuration(raw?: string | null): number {
  if (!raw) return 15;
  const trimmed = raw.trim();
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return Math.max(10, Math.min(15, Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])));
  }
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) return Math.max(10, Math.min(15, Math.round(num)));
  return 15;
}

async function resolveRewardedVideoCreative(adConfig?: AdConfig): Promise<RewardedCreative | null> {
  if (!adConfig || !adConfig.enabled || adConfig.showVideoAds === false) return null;
  const fallbackClick = normalizeVastUrl(adConfig.videoAdClickUrl);
  const vastUrls = splitVastTagUrls(adConfig.vastTagUrl);
  const emptyTracking = (): RewardedVastTracking => ({
    impression: [],
    start: [],
    firstQuartile: [],
    midpoint: [],
    thirdQuartile: [],
    complete: [],
    clickTracking: [],
  });

  if (vastUrls.length > 0 && typeof DOMParser !== 'undefined') {
    for (const startVastUrl of vastUrls) {
      try {
        const tracking = emptyTracking();
        let currentUrl = startVastUrl;
        const visited = new Set<string>();
        for (let hop = 0; hop < 5; hop++) {
          if (!currentUrl || visited.has(currentUrl)) break;
          visited.add(currentUrl);
          const xmlText = await fetchRewardedVastXml(currentUrl);
          if (!xmlText) break;
          const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
          for (const el of Array.from(doc.querySelectorAll('Impression'))) {
            const u = normalizeVastUrl(el.textContent);
            if (u && !tracking.impression.includes(u)) tracking.impression.push(u);
          }
          for (const el of Array.from(doc.querySelectorAll('Tracking'))) {
            const evt = (el.getAttribute('event') || '').trim();
            const u = normalizeVastUrl(el.textContent);
            if (!u) continue;
            if (evt === 'start' && !tracking.start.includes(u)) tracking.start.push(u);
            else if (evt === 'firstQuartile' && !tracking.firstQuartile.includes(u)) tracking.firstQuartile.push(u);
            else if (evt === 'midpoint' && !tracking.midpoint.includes(u)) tracking.midpoint.push(u);
            else if (evt === 'thirdQuartile' && !tracking.thirdQuartile.includes(u)) tracking.thirdQuartile.push(u);
            else if (evt === 'complete' && !tracking.complete.includes(u)) tracking.complete.push(u);
          }
          for (const el of Array.from(doc.querySelectorAll('VideoClicks > ClickTracking, ClickTracking'))) {
            const u = normalizeVastUrl(el.textContent);
            if (u && !tracking.clickTracking.includes(u)) tracking.clickTracking.push(u);
          }
          const mediaFiles: RewardedVastMediaCandidate[] = Array.from(doc.querySelectorAll('MediaFile'))
            .map((el) => ({
              url: normalizeVastUrl(el.textContent),
              type: (el.getAttribute('type') || '').toLowerCase(),
              width: Number(el.getAttribute('width') || 0),
              height: Number(el.getAttribute('height') || 0),
            }))
            .filter((m) => m.url && isPlayableVastMedia(m.url, m.type));
          const picked = pickBestRewardedMediaFile(mediaFiles);
          if (picked) {
            const clickThrough =
              normalizeVastUrl(doc.querySelector('VideoClicks > ClickThrough, ClickThrough')?.textContent) ||
              fallbackClick;
            const durText = doc.querySelector('Linear > Duration, Duration')?.textContent;
            return {
              videoUrl: picked.url,
              isHls: /\.m3u8(\?|$)/i.test(picked.url) || /mpegurl/i.test(picked.type),
              clickThroughUrl: clickThrough,
              durationSec: parseRewardedVastDuration(durText),
              tracking,
            };
          }
          const nextTag = normalizeVastUrl(doc.querySelector('Wrapper > VASTAdTagURI, VASTAdTagURI')?.textContent);
          if (nextTag) {
            currentUrl = nextTag;
            continue;
          }
          break;
        }
      } catch {
        // Continue waterfall to next VAST tag
      }
    }
  }

  const directUrls = Array.isArray(adConfig.videoAdUrls)
    ? adConfig.videoAdUrls.map((u) => normalizeVastUrl(u)).filter(Boolean)
    : [];
  if (directUrls.length > 0) {
    const chosen = directUrls[Math.floor(Math.random() * directUrls.length)];
    return {
      videoUrl: chosen,
      isHls: /\.m3u8(\?|$)/i.test(chosen),
      clickThroughUrl: fallbackClick,
      durationSec: 12,
      tracking: emptyTracking(),
    };
  }
  return null;
}

export const RewardedVideoAdModal: React.FC<{
  open: boolean;
  adConfig?: AdConfig;
  rewardCoins: number;
  titleLabel: string;
  onClose: () => void;
  onClaimReward: () => void;
}> = ({ open, adConfig, rewardCoins, titleLabel, onClose, onClaimReward }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const firedRef = useRef<Set<string>>(new Set());
  const [status, setStatus] = useState<'loading' | 'playing' | 'partner' | 'ready'>('loading');
  const [creative, setCreative] = useState<RewardedCreative | null>(null);
  const [targetSec, setTargetSec] = useState(12);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [isVerticalAd, setIsVerticalAd] = useState(false);
  const [isPartnerMode, setIsPartnerMode] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const sponsorFallbackUrl = normalizeVastUrl(adConfig?.videoAdClickUrl);

  useEffect(() => {
    if (!open || !isVerticalAd || (status !== 'playing' && status !== 'ready')) return;
    let corsTainted = false;
    const drawAmbientFrame = () => {
      if (corsTainted) return;
      const vid = videoRef.current;
      const canvas = ambientCanvasRef.current;
      if (!vid || !canvas || vid.readyState < 2) return;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        ctx.getImageData(0, 0, 1, 1);
      } catch {
        corsTainted = true;
      }
    };
    drawAmbientFrame();
    const timer = window.setInterval(drawAmbientFrame, 250);
    return () => window.clearInterval(timer);
  }, [open, isVerticalAd, status, creative?.videoUrl]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    firedRef.current = new Set();
    setStatus('loading');
    setCreative(null);
    setElapsedSec(0);
    setTargetSec(12);
    setMuted(false);
    setIsVerticalAd(false);
    setIsPartnerMode(false);

    void resolveRewardedVideoCreative(adConfig).then((res) => {
      if (cancelled) return;
      if (!res || !res.videoUrl) {
        setIsPartnerMode(true);
        setTargetSec(10);
        setElapsedSec(0);
        setStatus('partner');
        return;
      }
      setCreative(res);
      setTargetSec(Math.max(10, Math.min(15, res.durationSec || 12)));
      setStatus('playing');
    });

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {}
        hlsRef.current = null;
      }
    };
  }, [open, adConfig, retryCount]);

  // 10-second live countdown for graceful Sponsored Partner fallback
  useEffect(() => {
    if (!open || status !== 'partner') return;
    const startMs = Date.now();
    const timer = window.setInterval(() => {
      const elap = (Date.now() - startMs) / 1000;
      if (elap >= 10) {
        setElapsedSec(10);
        setStatus('ready');
        window.clearInterval(timer);
      } else {
        setElapsedSec(elap);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [open, status]);

  useEffect(() => {
    if (!open || status !== 'playing' || !creative?.videoUrl) return;
    const vid = videoRef.current;
    if (!vid) return;
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
    let cancelled = false;
    const switchToPartnerFallback = () => {
      if (cancelled) return;
      setIsPartnerMode(true);
      setTargetSec(10);
      setElapsedSec(0);
      setStatus('partner');
    };
    const startPlay = () => {
      if (cancelled) return;
      vid.play().catch(() => {
        if (cancelled) return;
        vid.muted = true;
        setMuted(true);
        vid.play().catch(switchToPartnerFallback);
      });
    };
    if (creative.isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(creative.videoUrl);
      hls.attachMedia(vid);
      hls.on(Hls.Events.MANIFEST_PARSED, startPlay);
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data?.fatal && !cancelled) switchToPartnerFallback();
      });
    } else {
      vid.src = creative.videoUrl;
      startPlay();
    }

    const failTimer = window.setTimeout(() => {
      if (!cancelled && vid.readyState < 2 && vid.currentTime <= 0.05) {
        switchToPartnerFallback();
      }
    }, 9000);

    return () => {
      cancelled = true;
      window.clearTimeout(failTimer);
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {}
        hlsRef.current = null;
      }
    };
  }, [open, status, creative]);

  if (!open) return null;

  const remainingSec = Math.max(0, Math.ceil(targetSec - elapsedSec));
  const progressPct = Math.min(100, Math.max(0, (elapsedSec / Math.max(1, targetSec)) * 100));

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/92 flex items-center justify-center p-3 sm:p-6 select-none"
      role="dialog"
      aria-label="Watch Sponsored Video for Bonus Coins"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-2xl rounded-2xl overflow-hidden bg-[#0a0d16] border border-amber-400/35 shadow-2xl">
        <div className="px-4 py-2.5 bg-[#121626] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs sm:text-sm font-black text-white truncate">{titleLabel}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(status === 'playing' || status === 'partner') && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-[10px] font-black text-amber-300 tabular-nums">
                Reward in {remainingSec}s
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ad"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-600 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
          {status === 'loading' && (
            <div className="flex flex-col items-center gap-2 text-zinc-300">
              <div className="w-9 h-9 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
              <span className="text-xs font-bold">Loading sponsored video...</span>
            </div>
          )}

          {(status === 'partner' || (status === 'ready' && isPartnerMode)) && (
            <div className="relative w-full h-full bg-gradient-to-br from-[#07080d] via-[#13111c] to-[#1c160c] flex flex-col items-center justify-between p-5 sm:p-7 text-center">
              <div className="w-full flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                  AsiaFlix Prime VIP Sponsor
                </span>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="text-[11px] font-semibold text-zinc-400 hover:text-white underline cursor-pointer"
                >
                  Retry Video Ad
                </button>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center gap-3 max-w-sm">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-rose-600 p-[2px] shadow-[0_0_32px_rgba(245,158,11,0.35)]">
                  <div className="w-full h-full rounded-[14px] bg-[#0b0d14] flex items-center justify-center">
                    <Sparkles className="w-8 h-8 text-amber-300" />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-base sm:text-lg font-black text-white tracking-tight">
                    AsiaFlix Prime VIP Reward
                  </p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {status === 'ready'
                      ? `Ready! Claim your +${rewardCoins} Free Coins bonus below.`
                      : `Enjoy clean, family-safe browsing. Your +${rewardCoins} Free Coins unlock in ${remainingSec}s.`}
                  </p>
                </div>

                {sponsorFallbackUrl && (
                  <a
                    href={sponsorFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-xs font-black transition-all shadow-lg"
                  >
                    <span>Explore Partner</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <div className="pointer-events-none w-full max-w-md space-y-1">
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {(status === 'playing' || status === 'ready') && creative && (
            <>
              {isVerticalAd && (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-br from-zinc-900 via-[#1f131b] to-zinc-950 scale-110 pointer-events-none"
                  />
                  <canvas
                    ref={ambientCanvasRef}
                    width={64}
                    height={36}
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl brightness-50 pointer-events-none"
                  />
                </>
              )}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={muted}
                controlsList="nodownload noplaybackrate noremoteplayback"
                disablePictureInPicture
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  const isVertical =
                    el.videoWidth > 0 && el.videoHeight > 0 && el.videoWidth / el.videoHeight < 1.15;
                  setIsVerticalAd(isVertical);
                  const dur = el.duration;
                  if (Number.isFinite(dur) && dur >= 3) {
                    setTargetSec(Math.min(15, Math.max(Math.min(10, Math.round(dur)), Math.round(dur))));
                  }
                }}
                onPlaying={() => {
                  if (!firedRef.current.has('impression')) {
                    firedRef.current.add('impression');
                    fireRewardedBeacons(creative.tracking.impression);
                  }
                  if (!firedRef.current.has('start')) {
                    firedRef.current.add('start');
                    fireRewardedBeacons(creative.tracking.start);
                  }
                }}
                onTimeUpdate={(e) => {
                  const el = e.currentTarget;
                  if (!Number.isFinite(el.duration) || el.duration < 1) return;
                  const ratio = el.currentTime / el.duration;
                  if (ratio >= 0.25 && !firedRef.current.has('firstQuartile')) {
                    firedRef.current.add('firstQuartile');
                    fireRewardedBeacons(creative.tracking.firstQuartile);
                  }
                  if (ratio >= 0.5 && !firedRef.current.has('midpoint')) {
                    firedRef.current.add('midpoint');
                    fireRewardedBeacons(creative.tracking.midpoint);
                  }
                  if (ratio >= 0.75 && !firedRef.current.has('thirdQuartile')) {
                    firedRef.current.add('thirdQuartile');
                    fireRewardedBeacons(creative.tracking.thirdQuartile);
                  }
                  const elap = el.currentTime;
                  setElapsedSec(elap);
                  if (elap >= targetSec) {
                    setStatus('ready');
                  }
                }}
                onEnded={() => {
                  if (!firedRef.current.has('complete')) {
                    firedRef.current.add('complete');
                    fireRewardedBeacons(creative.tracking.complete);
                  }
                  setElapsedSec(targetSec);
                  setStatus('ready');
                }}
                onError={() => {
                  if (status !== 'ready') {
                    setIsPartnerMode(true);
                    setTargetSec(10);
                    setElapsedSec(0);
                    setStatus('partner');
                  }
                }}
                onClick={() => {
                  if (creative.tracking.clickTracking.length) {
                    fireRewardedBeacons(creative.tracking.clickTracking);
                  }
                  if (creative.clickThroughUrl) {
                    window.open(creative.clickThroughUrl, '_blank', 'noopener,noreferrer');
                  }
                }}
                className={`${
                  isVerticalAd
                    ? 'relative z-10 h-full w-auto max-w-full mx-auto object-contain shadow-[0_0_40px_rgba(0,0,0,0.85)]'
                    : 'w-full h-full object-cover'
                } ${creative.clickThroughUrl ? 'cursor-pointer' : ''}`}
              />

              <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-2">
                {creative.clickThroughUrl && (
                  <a
                    href={creative.clickThroughUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (creative.tracking.clickTracking.length) {
                        fireRewardedBeacons(creative.tracking.clickTracking);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/90 hover:bg-amber-400 text-black text-[10px] font-black"
                  >
                    <span>Visit Sponsor</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    if (videoRef.current) videoRef.current.muted = next;
                  }}
                  aria-label={muted ? 'Unmute video ad' : 'Mute video ad'}
                  className="p-1.5 rounded-full bg-black/75 text-white border border-white/20 cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/15">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-3 bg-[#0f1320] flex items-center justify-between gap-3">
          <span className="text-[11px] font-bold text-zinc-400">
            {status === 'ready'
              ? `Complete! Tap below to claim +${rewardCoins} Free Coins.`
              : status === 'playing' || status === 'partner'
              ? `Wait ${remainingSec}s to unlock +${rewardCoins} Coins`
              : 'Sponsored Reward • Policy-safe optional bonus'}
          </span>
          <button
            type="button"
            disabled={status !== 'ready'}
            onClick={onClaimReward}
            className={`px-4 py-2 rounded-full text-xs font-black transition-all shrink-0 ${
              status === 'ready'
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black hover:brightness-110 shadow-[0_0_20px_rgba(251,191,36,0.4)] cursor-pointer'
                : 'bg-white/10 text-zinc-500 cursor-not-allowed'
            }`}
          >
            {status === 'ready' ? `🎁 Claim +${rewardCoins} Free Coins` : `Claim in ${remainingSec}s`}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ArcadeHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  dramas: DramaItem[];
  onSelectDrama?: (drama: DramaItem) => void;
  adConfig?: AdConfig;
  isPhoneDevice?: boolean;
}

type HubSection = 'offline' | 'online' | 'missions' | 'leaderboard';
type OfflineGameId = 'hub' | 'ludo' | 'nitro' | 'strike' | 'trivia' | 'nitro3d' | 'carrom' | 'bubble' | 'temple' | 'helix';
type OnlineGameId = 'primex' | 'ludo' | 'strike' | 'nitro';

interface QuizQuestion {
  q: string;
  options: string[];
  answer: string;
  tag: string;
}

const BASE_QUIZ: QuizQuestion[] = [
  {
    q: 'Which K-Drama features a hotel heir who cannot stand fake smiles?',
    options: ['King the Land', 'Vincenzo', 'All of Us Are Dead', 'Moving'],
    answer: 'King the Land',
    tag: 'K-Drama',
  },
  {
    q: 'In which iconic anime does a boy inherit the power of Nine-Tails?',
    options: ['Naruto', 'Death Note', 'Haikyuu!!', 'Spy x Family'],
    answer: 'Naruto',
    tag: 'Anime',
  },
  {
    q: 'Which C-Drama follows a ruthless lawyer reincarnated in a noble family?',
    options: ['Story of Kunning Palace', 'Hidden Love', 'Meteor Garden', 'Go Ahead'],
    answer: 'Story of Kunning Palace',
    tag: 'C-Drama',
  },
  {
    q: 'Which anime hero is known as the "Shadow Monarch"?',
    options: ['Sung Jinwoo', 'Luffy', 'Tanjiro', 'Eren Yeager'],
    answer: 'Sung Jinwoo',
    tag: 'Anime',
  },
  {
    q: 'Which K-Drama made the "Red Light, Green Light" game famous worldwide?',
    options: ['Squid Game', 'Signal', 'Kingdom', 'My Name'],
    answer: 'Squid Game',
    tag: 'K-Drama',
  },
];

export const ArcadeHubModal: React.FC<ArcadeHubModalProps> = ({
  isOpen,
  onClose,
  dramas,
  adConfig,
  isPhoneDevice = false,
}) => {
  const [profile, setProfile] = useState<ArcadeProfile>(() => loadArcadeProfile());
  const [rewardedQuota, setRewardedQuota] = useState<RewardedAdQuota>(() => readRewardedAdQuota());
  const [rewardedModalState, setRewardedModalState] = useState<{
    open: boolean;
    rewardCoins: number;
    titleLabel: string;
    isMatchDouble: boolean;
  }>({ open: false, rewardCoins: REWARDED_FREE_COINS, titleLabel: 'Watch Ad for +150 Free Coins', isMatchDouble: false });
  const [lastMatchOffer, setLastMatchOffer] = useState<{
    gameName: string;
    coinsEarned: number;
    won: boolean;
    doubled: boolean;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [section, setSection] = useState<HubSection>('offline');
  const [offlineGame, setOfflineGame] = useState<OfflineGameId>('hub');
  const [primeXLaunch, setPrimeXLaunch] = useState<{
    active: boolean;
    online: boolean;
    mode: PrimeXModeId;
  }>({ active: false, online: false, mode: 'br' });
  const [ludoMode, setLudoMode] = useState<LudoMode>('solo');
  const [strikeTwoPlayer, setStrikeTwoPlayer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.playerName);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<ArcadeLeaderboardEntry[]>([]);
  const [isOnlineNet, setIsOnlineNet] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );

  // Trivia state
  const quizQuestions = useMemo<QuizQuestion[]>(() => {
    const dyn: QuizQuestion[] = [];
    const usable = dramas.filter((d) => d.title && d.category && d.releaseYear).slice(0, 6);
    if (usable.length >= 4) {
      for (let i = 0; i < Math.min(3, usable.length); i++) {
        const target = usable[i];
        const wrongTitles = usable
          .filter((x) => x.id !== target.id)
          .slice(0, 3)
          .map((x) => x.title);
        if (wrongTitles.length === 3) {
          dyn.push({
            q: `Which ${target.category} title released in ${target.releaseYear} is streaming on AsiaFlix Prime?`,
            options: [...wrongTitles, target.title].sort(() => Math.random() - 0.5),
            answer: target.title,
            tag: target.category,
          });
        }
      }
    }
    return [...BASE_QUIZ, ...dyn].slice(0, 6);
  }, [dramas]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizTimeLeft, setQuizTimeLeft] = useState(15);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizDone, setQuizDone] = useState(false);

  // Online Realtime Multiplayer State
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineGame, setOnlineGame] = useState<OnlineGameId>('primex');
  const [roomStatus, setRoomStatus] = useState<string>('IDLE');
  const [presencePlayers, setPresencePlayers] = useState<ArcadePresencePlayer[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [incomingLudoState, setIncomingLudoState] = useState<any>(null);
  const [incomingStrikeAction, setIncomingStrikeAction] = useState<{ action: string; ts: number } | null>(null);
  const [sprintClicks, setSprintClicks] = useState(0);
  const [sprintTimeLeft, setSprintTimeLeft] = useState(0);
  const [sprintScores, setSprintScores] = useState<Record<string, { name: string; score: number }>>({});
  const channelRef = useRef<RealtimeChannel | null>(null);
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    const onNet = () => setIsOnlineNet(navigator.onLine !== false);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      leaveRoom();
      setPrimeXLaunch({ active: false, online: false, mode: 'br' });
      exitArcadeLandscape();
      return;
    }
    setProfile(loadArcadeProfile());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && section === 'leaderboard') {
      fetchCloudArcadeLeaderboard().then(setCloudLeaderboard).catch(() => {});
    }
  }, [isOpen, section]);

  // Quiz timer
  useEffect(() => {
    if (!isOpen || section !== 'offline' || offlineGame !== 'trivia' || quizDone || quizPicked !== null) {
      return;
    }
    const id = window.setInterval(() => {
      setQuizTimeLeft((t) => {
        if (t <= 1) {
          handleQuizPick('__TIMEOUT__');
          return 15;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, section, offlineGame, quizDone, quizPicked, quizIdx]);

  // Nitro Online Ranked Sprint timer
  useEffect(() => {
    if (sprintTimeLeft <= 0) return;
    const id = window.setInterval(() => {
      setSprintTimeLeft((t) => {
        if (t <= 1) {
          broadcastEvent('sprint', 'score', { score: sprintClicks });
          recordArcadeMatch({ game: 'AsiaFlix Prime Nitro Online', score: sprintClicks * 12, won: sprintClicks >= 25 }).then(
            ({ profile: updated }) => setProfile(updated)
          );
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintTimeLeft, sprintClicks]);

  const activeSkin = getSkinById(profile.activeSkin);
  const lvlInfo = getLevelFromXp(profile.xp);
  const rankTier = getRankTier(profile.level, profile.totalWins);
  const dailyClaimedToday = profile.dailyRewardClaimedDate === getTodayIstDateString();

  const canWatchRewarded = hasConfiguredRewardedVideoAd(adConfig);
  const cooldownRemainingSec = Math.max(
    0,
    Math.ceil((rewardedQuota.lastAt + REWARDED_AD_COOLDOWN_MS - nowTick) / 1000)
  );
  const dailyRewardsLeft = Math.max(0, REWARDED_AD_DAILY_MAX - rewardedQuota.count);
  const isPlayingActiveGame =
    primeXLaunch.active ||
    (section === 'offline' && offlineGame !== 'hub' && offlineGame !== 'trivia') ||
    (section === 'online' && Boolean(activeRoomCode) && onlineGame !== 'primex');

  // Keep cooldown clock fresh & mark fullscreen game active to pause background banner refreshes
  useEffect(() => {
    if (!isOpen) {
      if (typeof document !== 'undefined') delete document.documentElement.dataset.afpGameFullscreen;
      return;
    }
    if (typeof document !== 'undefined') {
      if (isPlayingActiveGame) {
        document.documentElement.dataset.afpGameFullscreen = 'true';
      } else {
        delete document.documentElement.dataset.afpGameFullscreen;
      }
    }
    return () => {
      if (typeof document !== 'undefined') delete document.documentElement.dataset.afpGameFullscreen;
    };
  }, [isOpen, isPlayingActiveGame]);

  useEffect(() => {
    if (!isOpen || cooldownRemainingSec <= 0) return;
    const tid = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(tid);
  }, [isOpen, cooldownRemainingSec]);

  const openFreeCoinsRewardedAd = useCallback(() => {
    if (!canWatchRewarded) {
      showToast('No rewarded video ad available right now');
      return;
    }
    const fresh = readRewardedAdQuota();
    setRewardedQuota(fresh);
    if (fresh.count >= REWARDED_AD_DAILY_MAX) {
      showToast(`Daily limit reached (${REWARDED_AD_DAILY_MAX}/${REWARDED_AD_DAILY_MAX}). Come back tomorrow!`);
      return;
    }
    const cd = Math.ceil((fresh.lastAt + REWARDED_AD_COOLDOWN_MS - Date.now()) / 1000);
    if (cd > 0) {
      showToast(`Please wait ${cd}s before watching the next free coin ad`);
      return;
    }
    setRewardedModalState({
      open: true,
      rewardCoins: REWARDED_FREE_COINS,
      titleLabel: `Watch Short Ad • +${REWARDED_FREE_COINS} Free Coins`,
      isMatchDouble: false,
    });
  }, [canWatchRewarded, showToast]);

  const openDoubleCoinsRewardedAd = useCallback(() => {
    if (!canWatchRewarded || !lastMatchOffer || lastMatchOffer.doubled || lastMatchOffer.coinsEarned <= 0) return;
    setRewardedModalState({
      open: true,
      rewardCoins: lastMatchOffer.coinsEarned,
      titleLabel: `2x Match Coins • +${lastMatchOffer.coinsEarned} Bonus Coins`,
      isMatchDouble: true,
    });
  }, [canWatchRewarded, lastMatchOffer]);

  // Share adConfig + rewarded trigger bridge with PrimeXLobby (without modifying PrimeXEntry.tsx)
  useEffect(() => {
    if (!isOpen) return;
    (window as any).__afpGameAdBridge = {
      adConfig,
      isPhoneDevice,
      canWatchRewarded,
      dailyRewardsLeft,
      cooldownRemainingSec,
    };
    const onOpenRewarded = () => openFreeCoinsRewardedAd();
    window.addEventListener('afp-open-rewarded-ad', onOpenRewarded);
    return () => {
      window.removeEventListener('afp-open-rewarded-ad', onOpenRewarded);
    };
  }, [isOpen, adConfig, isPhoneDevice, canWatchRewarded, dailyRewardsLeft, cooldownRemainingSec, openFreeCoinsRewardedAd]);

  const handleRewardedAdClaim = useCallback(() => {
    const coinsToAdd = rewardedModalState.rewardCoins;
    const isDouble = rewardedModalState.isMatchDouble;
    const nextProf = addArcadeCoinsLocal(coinsToAdd);
    setProfile(nextProf);
    if (isDouble) {
      setLastMatchOffer((prev) => (prev ? { ...prev, doubled: true } : prev));
    } else {
      const fresh = readRewardedAdQuota();
      const updatedQuota: RewardedAdQuota = {
        date: getTodayIstDateString(),
        count: fresh.count + 1,
        lastAt: Date.now(),
      };
      writeRewardedAdQuota(updatedQuota);
      setRewardedQuota(updatedQuota);
      setNowTick(Date.now());
    }
    setRewardedModalState((s) => ({ ...s, open: false }));
    triggerArcadeHaptic(30);
    showToast(`+${coinsToAdd} Free Coins added to your balance!`);
  }, [rewardedModalState, showToast]);

  const handleFinishMatch = useCallback(
    async (gameName: string, res: { won: boolean; score: number; quizGoodRun?: boolean }) => {
      const prevCoins = loadArcadeProfile().coins;
      const { profile: updated, leveledUp } = await recordArcadeMatch({
        game: gameName,
        score: res.score,
        won: res.won,
        quizGoodRun: res.quizGoodRun,
      });
      const coinsEarned = Math.max(20, updated.coins - prevCoins);
      setProfile(updated);
      setLastMatchOffer({ gameName, coinsEarned, won: res.won, doubled: false });
      if (res.won) {
        recordQuizWinGamification();
        showToast(leveledUp ? `Level Up! Lv.${updated.level} • Victory!` : `Victory! +${coinsEarned} Coins, +Gems & XP`);
      } else {
        showToast(`Match recorded! +${coinsEarned} Coins & XP earned`);
      }
    },
    [showToast]
  );

  const resetQuiz = () => {
    setQuizIdx(0);
    setQuizScore(0);
    setQuizStreak(0);
    setQuizTimeLeft(15);
    setQuizPicked(null);
    setQuizDone(false);
  };

  const handleQuizPick = (opt: string) => {
    if (quizPicked !== null || quizDone) return;
    setQuizPicked(opt);
    const cur = quizQuestions[quizIdx];
    const correct = opt === cur.answer;
    const bonus = correct ? 100 + quizTimeLeft * 8 + quizStreak * 25 : 0;
    const nextScore = quizScore + bonus;
    if (correct) {
      setQuizScore(nextScore);
      setQuizStreak((s) => s + 1);
      triggerArcadeHaptic(18);
    } else {
      setQuizStreak(0);
    }
    window.setTimeout(() => {
      if (quizIdx + 1 < quizQuestions.length) {
        setQuizIdx((i) => i + 1);
        setQuizPicked(null);
        setQuizTimeLeft(15);
      } else {
        setQuizDone(true);
        const goodRun = nextScore >= 320;
        handleFinishMatch('AsiaFlix Prime Trivia', { won: goodRun, score: nextScore, quizGoodRun: goodRun });
      }
    }, 850);
  };

  const leaveRoom = useCallback(() => {
    if (channelRef.current) {
      try {
        channelRef.current.unsubscribe();
      } catch {}
      channelRef.current = null;
    }
    setActiveRoomCode(null);
    setPresencePlayers([]);
    setRoomStatus('IDLE');
    setIncomingLudoState(null);
    setIncomingStrikeAction(null);
    setSprintScores({});
    seenEventIdsRef.current.clear();
  }, []);

  const broadcastEvent = useCallback(
    (game: 'ludo' | 'duel' | 'sprint' | 'primex', type: string, payload: Record<string, unknown>) => {
      if (!channelRef.current) return;
      const evt: ArcadeBroadcastEvent = {
        eventId: `${profile.playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: profile.playerId,
        senderName: profile.playerName,
        game,
        type,
        payload,
        ts: Date.now(),
      };
      try {
        channelRef.current.send({ type: 'broadcast', event: 'arcade_evt', payload: evt });
      } catch {}
    },
    [profile.playerId, profile.playerName]
  );

  const connectRoom = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length < 4) {
      showToast('Enter a valid 6-character room code');
      return;
    }
    if (!isOnlineNet) {
      showToast('No Internet — switch to Offline Games');
      return;
    }
    leaveRoom();
    setActiveRoomCode(code);
    setRoomStatus('CONNECTING');
    const me: ArcadePresencePlayer = {
      id: profile.playerId,
      name: profile.playerName,
      level: profile.level,
      skin: profile.activeSkin,
      rank: rankTier,
      heroId: profile.primeX.equippedHeroId,
      joinedAt: Date.now(),
    };
    const ch = joinArcadeRealtimeRoom(code, me, {
      onPresence: (list) => setPresencePlayers(list),
      onStatus: (st) => setRoomStatus(st),
      onEvent: (evt) => {
        if (seenEventIdsRef.current.has(evt.eventId)) return;
        seenEventIdsRef.current.add(evt.eventId);
        if (evt.game === 'ludo' && evt.type === 'state') {
          setIncomingLudoState(evt.payload);
        } else if (evt.game === 'duel' && evt.type === 'action') {
          setIncomingStrikeAction({ action: String(evt.payload.action || ''), ts: evt.ts });
        } else if (evt.game === 'sprint' && evt.type === 'score') {
          setSprintScores((prev) => ({
            ...prev,
            [evt.senderId]: { name: evt.senderName, score: Number(evt.payload.score || 0) },
          }));
        } else if (evt.game === 'sprint' && evt.type === 'start') {
          setSprintClicks(0);
          setSprintTimeLeft(10);
        }
      },
    });
    channelRef.current = ch;
    showToast(`Joined Room ${code}`);
  };

  const localSlotIndex = Math.max(
    0,
    presencePlayers.findIndex((p) => p.id === profile.playerId)
  );

  if (!isOpen) return null;

  // Fullscreen Landscape 3D Flagship Launcher
  if (primeXLaunch.active) {
    return (
      <div className="fixed inset-0 z-[1050] bg-[#060913] overflow-hidden">
        <Suspense
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#060913] text-white">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-600 flex items-center justify-center">
                <Swords className="w-6 h-6 text-black" />
              </div>
              <div className="text-lg font-black tracking-widest text-amber-300">ASIAFLIX PRIMEX</div>
              <div className="text-xs font-bold text-cyan-300">Loading 3D Tactical Arena...</div>
            </div>
          }
        >
          <LazyPrimeXEntry
            profile={profile}
            onProfileChange={setProfile}
            initialOnline={primeXLaunch.online}
            initialMode={primeXLaunch.mode}
            roomCode={activeRoomCode}
            realtimeChannel={channelRef.current}
            onExit={() => {
              setPrimeXLaunch({ active: false, online: false, mode: 'br' });
              exitArcadeLandscape();
            }}
          />
        </Suspense>
        <RewardedVideoAdModal
          open={rewardedModalState.open}
          adConfig={adConfig}
          rewardCoins={rewardedModalState.rewardCoins}
          titleLabel={rewardedModalState.titleLabel}
          onClose={() => setRewardedModalState((s) => ({ ...s, open: false }))}
          onClaimReward={handleRewardedAdClaim}
        />
      </div>
    );
  }

  const combinedLeaderboard = [...cloudLeaderboard, ...profile.localLeaderboard]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  return (
    <div className="fixed inset-0 z-[1000] bg-[#05070f]/98 flex flex-col overflow-hidden">
      {/* Unified Esports Top Bar */}
      <header className="shrink-0 px-3 sm:px-6 py-3 border-b border-white/10 bg-gradient-to-r from-[#140a24] via-[#090d1a] to-[#061828] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg shrink-0 border border-white/20"
            style={{ background: `linear-gradient(135deg, ${activeSkin.primary}, ${activeSkin.secondary})` }}
          >
            <Gamepad2 className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                AsiaFlix Prime Games
              </h2>
              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[9px] font-black uppercase">
                {rankTier}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-300 flex-wrap">
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setProfile(updateArcadePlayerName(nameDraft));
                    setEditingName(false);
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={18}
                    className="px-1.5 py-0.5 rounded bg-black/60 border border-white/25 text-white text-[10px] w-28"
                    autoFocus
                  />
                  <button type="submit" className="text-emerald-300 cursor-pointer">Save</button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => { setNameDraft(profile.playerName); setEditingName(true); }}
                  className="hover:text-white underline decoration-dotted cursor-pointer truncate max-w-[115px]"
                >
                  {profile.playerName}
                </button>
              )}
              <span className="text-cyan-300">Lv.{lvlInfo.level}</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300">
                <Coins className="w-3 h-3" /> {profile.coins}
              </span>
              <span className="inline-flex items-center gap-0.5 text-fuchsia-300">
                <Gem className="w-3 h-3" /> {profile.gems}
              </span>
              <span className="inline-flex items-center gap-0.5 text-orange-400">
                <Flame className="w-3 h-3" /> {profile.winStreak}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canWatchRewarded && (
            <button
              type="button"
              onClick={openFreeCoinsRewardedAd}
              disabled={dailyRewardsLeft <= 0 || cooldownRemainingSec > 0}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black inline-flex items-center gap-1.5 border transition-all ${
                dailyRewardsLeft <= 0 || cooldownRemainingSec > 0
                  ? 'bg-white/5 text-zinc-400 border-white/10 cursor-not-allowed'
                  : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-black border-emerald-200 hover:brightness-110 cursor-pointer shadow-[0_0_14px_rgba(52,211,153,0.3)]'
              }`}
              title={`Watch 1 short ad to earn +${REWARDED_FREE_COINS} Coins (${dailyRewardsLeft}/${REWARDED_AD_DAILY_MAX} left today)`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>
                {dailyRewardsLeft <= 0
                  ? '5/5 Today'
                  : cooldownRemainingSec > 0
                  ? `${cooldownRemainingSec}s`
                  : `+${REWARDED_FREE_COINS} Free Coins`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const res = claimDailyHubReward();
              setProfile(res.profile);
              showToast(res.message);
            }}
            className={`px-3 py-1.5 rounded-xl text-[10px] font-black inline-flex items-center gap-1.5 border cursor-pointer ${
              dailyClaimedToday
                ? 'bg-white/5 text-zinc-400 border-white/10'
                : 'bg-gradient-to-r from-amber-400 to-orange-500 text-black border-amber-200'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            {dailyClaimedToday ? 'Claimed' : 'Daily Rewards'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AsiaFlix Prime Games"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-[#e50914] text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Primary Launcher Tabs */}
      <nav className="shrink-0 px-3 sm:px-6 py-2 border-b border-white/10 bg-[#070a14] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {([
          { id: 'offline', label: 'Offline Games', icon: Zap },
          { id: 'online', label: 'Online Games', icon: Globe },
          { id: 'missions', label: 'Missions', icon: Target },
          { id: 'leaderboard', label: 'Rankings', icon: Trophy },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#ff1e56] via-violet-600 to-cyan-500 text-white border-white/30 shadow'
                  : 'bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/[0.12]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Body */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 max-w-[1080px] w-full mx-auto space-y-4">
        {toast && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Post-Match Result / Victory Banner: Watch Ad for 2x Coins */}
        {lastMatchOffer && !lastMatchOffer.doubled && canWatchRewarded && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500/18 via-orange-500/12 to-cyan-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2.5 shadow-lg">
            <div className="min-w-0">
              <div className="text-xs font-black text-amber-300">
                {lastMatchOffer.won ? '🏆 Victory Bonus Available!' : '⚡ Match Complete Bonus'}
              </div>
              <div className="text-[11px] font-bold text-zinc-200 truncate">
                {lastMatchOffer.gameName} • Earned +{lastMatchOffer.coinsEarned} Coins
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openDoubleCoinsRewardedAd}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-black text-[11px] font-black shadow cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Watch Ad for 2x Coins (+{lastMatchOffer.coinsEarned})</span>
              </button>
              <button
                type="button"
                onClick={() => setLastMatchOffer(null)}
                aria-label="Dismiss match bonus"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* OFFLINE GAMES TAB */}
        {section === 'offline' && offlineGame === 'hub' && (
          <div className="space-y-4">
            {/* Flagship Featured Banner: AsiaFlix PrimeX */}
            <div className="relative overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-r from-[#1a0d24] via-[#0c1a33] to-[#26110d] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xl">
              <svg viewBox="0 0 600 180" className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-20">
                <circle cx="490" cy="90" r="78" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="8 6" />
                <circle cx="490" cy="90" r="46" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
                <line x1="395" y1="90" x2="585" y2="90" stroke="#f59e0b" strokeWidth="1" />
                <line x1="490" y1="2" x2="490" y2="178" stroke="#f59e0b" strokeWidth="1" />
              </svg>
              <div className="relative space-y-1.5 max-w-xl">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                    <Shield className="w-3 h-3" /> Flagship 3D Tactical Shooter
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-300/35 text-cyan-200 text-[10px] font-black uppercase">
                    <Users className="w-3 h-3" /> 24–30P BR / 4v4
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black uppercase">
                    {rankTier}
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black tracking-wider bg-gradient-to-r from-white via-cyan-200 to-amber-300 bg-clip-text text-transparent">
                  AsiaFlix PrimeX
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Offline Battle Royale (24–30 combatants) & 4v4 Clash Arena vs Smart AI Bots. 10+ Heroes, 3D Vehicles, Holo Shield Walls, Evo Weapons, Pets & Prime Royale Spin — 100% free Coins & Gems.
                </p>
              </div>
              <div className="relative flex sm:flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerArcadeHaptic(28);
                    setPrimeXLaunch({ active: true, online: false, mode: 'br' });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-black text-xs sm:text-sm font-black uppercase tracking-widest cursor-pointer shadow-lg hover:brightness-110"
                >
                  <Play className="w-4 h-4 fill-black" /> Launch 3D Lobby
                </button>
                <button
                  type="button"
                  onClick={() => setPrimeXLaunch({ active: true, online: false, mode: 'clash' })}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-black cursor-pointer"
                >
                  4v4 Clash Arena
                </button>
              </div>
            </div>

            {/* 4 Classic Offline Games with Rich Custom Artwork Banners */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {([
                {
                  id: 'ludo',
                  title: 'AsiaFlix Prime Ludo',
                  desc: 'Play Online · With Friends · Vs Computer · Pass & Play. Mahogany & gold board.',
                  tag: 'Board',
                  players: '1–4P',
                  matchKey: 'Ludo',
                  btnGrad: 'from-amber-400 to-rose-500 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <defs>
                        <linearGradient id="hubLudoBg" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#881337" />
                          <stop offset="50%" stopColor="#451a03" />
                          <stop offset="100%" stopColor="#064e3b" />
                        </linearGradient>
                      </defs>
                      <rect width="240" height="110" fill="url(#hubLudoBg)" />
                      <g opacity="0.22" stroke="#fde68a" strokeWidth="1">
                        <rect x="18" y="14" width="38" height="38" rx="4" fill="#e11d48" />
                        <rect x="184" y="14" width="38" height="38" rx="4" fill="#2563eb" />
                        <rect x="18" y="58" width="38" height="38" rx="4" fill="#059669" />
                        <rect x="184" y="58" width="38" height="38" rx="4" fill="#f59e0b" />
                      </g>
                      <g transform="translate(88,28) rotate(-14)">
                        <rect width="46" height="46" rx="10" fill="#fffdf5" stroke="#eab308" strokeWidth="3" />
                        <circle cx="13" cy="13" r="4" fill="#be123c" />
                        <circle cx="33" cy="13" r="4" fill="#be123c" />
                        <circle cx="23" cy="23" r="4" fill="#be123c" />
                        <circle cx="13" cy="33" r="4" fill="#be123c" />
                        <circle cx="33" cy="33" r="4" fill="#be123c" />
                      </g>
                      <g transform="translate(154,54)">
                        <ellipse cx="0" cy="20" rx="13" ry="5" fill="rgba(0,0,0,0.45)" />
                        <path d="M-10,16 C-12,4 -9,-10 0,-22 C9,-10 12,4 10,16 Z" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
                        <circle cx="0" cy="-9" r="8" fill="#fde047" stroke="#fff" strokeWidth="1.5" />
                      </g>
                      <path d="M108,20 L114,8 L120,15 L126,8 L132,20 Z" fill="#fde047" stroke="#78350f" strokeWidth="1.2" />
                    </svg>
                  ),
                },
                {
                  id: 'nitro',
                  title: 'AsiaFlix Prime Nitro',
                  desc: '4 tracks, 5 modes (Circuit, Time Trial Ghost, KO, Drift, Police), Drift-Nitro & Dual Cam.',
                  tag: 'Racer',
                  players: '1P',
                  matchKey: 'Nitro',
                  btnGrad: 'from-cyan-400 to-sky-500 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <defs>
                        <linearGradient id="hubNitroSky" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#090420" />
                          <stop offset="65%" stopColor="#4c1d95" />
                          <stop offset="100%" stopColor="#f43f5e" />
                        </linearGradient>
                      </defs>
                      <rect width="240" height="58" fill="url(#hubNitroSky)" />
                      <circle cx="120" cy="48" r="24" fill="#fde047" opacity="0.92" />
                      <rect x="96" y="47" width="48" height="2" fill="#4c1d95" />
                      <rect x="96" y="52" width="48" height="3" fill="#4c1d95" />
                      <rect y="58" width="240" height="52" fill="#0b1024" />
                      <polygon points="104,58 136,58 214,110 26,110" fill="#1e2438" />
                      <polygon points="100,58 104,58 26,110 18,110" fill="#22d3ee" />
                      <polygon points="136,58 140,58 222,110 214,110" fill="#ff1e56" />
                      <line x1="120" y1="60" x2="120" y2="110" stroke="#fff" strokeWidth="2" strokeDasharray="8 6" />
                      <g transform="translate(120,86)">
                        <polygon points="-24,6 -28,-4 -18,-14 18,-14 28,-4 24,6" fill="#06b6d4" stroke="#e0f2fe" strokeWidth="1" />
                        <rect x="-20" y="-6" width="12" height="3" fill="#ff1e56" />
                        <rect x="8" y="-6" width="12" height="3" fill="#ff1e56" />
                        <polygon points="-14,6 -11,22 -8,6" fill="#fb923c" />
                        <polygon points="8,6 11,22 14,6" fill="#38bdf8" />
                      </g>
                    </svg>
                  ),
                },
                {
                  id: 'strike',
                  title: 'AsiaFlix Prime Strike',
                  desc: 'Anime/cyber rooftop fighter, katana slash arcs, hit-stop & slow-mo K.O.!',
                  tag: 'Fighter',
                  players: '1–2P',
                  matchKey: 'Strike',
                  btnGrad: 'from-rose-500 to-fuchsia-500 text-white',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <defs>
                        <linearGradient id="hubStrikeSky" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#070417" />
                          <stop offset="100%" stopColor="#3b0764" />
                        </linearGradient>
                      </defs>
                      <rect width="240" height="110" fill="url(#hubStrikeSky)" />
                      <circle cx="120" cy="48" r="30" fill="#fde68a" opacity="0.9" />
                      <rect x="12" y="34" width="24" height="76" fill="#09061a" />
                      <rect x="204" y="28" width="24" height="82" fill="#09061a" />
                      <path d="M56,92 L176,18" stroke="#ff1e56" strokeWidth="5" strokeLinecap="round" />
                      <path d="M56,92 L176,18" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
                      <path d="M184,92 L64,18" stroke="#22d3ee" strokeWidth="5" strokeLinecap="round" />
                      <path d="M184,92 L64,18" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
                      <path d="M76,78 Q120,26 164,78" fill="none" stroke="#fde047" strokeWidth="2.5" opacity="0.85" />
                      <rect y="88" width="240" height="22" fill="#120b24" />
                      <line x1="0" y1="88" x2="240" y2="88" stroke="#ff1e56" strokeWidth="2" />
                    </svg>
                  ),
                },
                {
                  id: 'trivia',
                  title: 'AsiaFlix Prime Trivia',
                  desc: 'K-Drama, C-Drama & Anime rapid-fire quiz with streak XP, Coins & Gems.',
                  tag: 'Quiz',
                  players: '1P',
                  matchKey: 'Trivia',
                  btnGrad: 'from-amber-400 to-orange-500 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <defs>
                        <linearGradient id="hubQuizBg" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#451a03" />
                          <stop offset="55%" stopColor="#9a3412" />
                          <stop offset="100%" stopColor="#881337" />
                        </linearGradient>
                      </defs>
                      <rect width="240" height="110" fill="url(#hubQuizBg)" />
                      <circle cx="120" cy="52" r="42" fill="#fde047" opacity="0.14" />
                      <circle cx="120" cy="52" r="28" fill="#fbbf24" opacity="0.22" />
                      <path d="M100,26 H140 V48 C140,62 130,68 120,68 C110,68 100,62 100,48 Z" fill="#fde047" stroke="#fff" strokeWidth="1.5" />
                      <rect x="116" y="68" width="8" height="14" fill="#f59e0b" />
                      <rect x="104" y="82" width="32" height="7" rx="2" fill="#fde047" />
                      <text x="120" y="54" textAnchor="middle" fontSize="22" fontWeight="900" fill="#78350f">?</text>
                      <circle cx="62" cy="28" r="3" fill="#fef08a" />
                      <circle cx="178" cy="30" r="3.5" fill="#fef08a" />
                      <circle cx="186" cy="70" r="2.5" fill="#fda4af" />
                      <circle cx="54" cy="74" r="2.5" fill="#67e8f9" />
                    </svg>
                  ),
                },
                {
                  id: 'nitro3d',
                  title: 'Nitro Drift 3D',
                  desc: '3-Lap sunset highway circuit, 310 km/h nitro boost, rivals & touch steering.',
                  tag: '3D Race',
                  players: '1P',
                  matchKey: 'Nitro Drift',
                  btnGrad: 'from-rose-500 to-amber-400 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <rect width="240" height="58" fill="#3b1558" />
                      <circle cx="120" cy="48" r="22" fill="#fde047" />
                      <rect y="58" width="240" height="52" fill="#0f172a" />
                      <polygon points="104,58 136,58 214,110 26,110" fill="#1f2937" />
                      <polygon points="96,58 104,58 26,110 14,110" fill="#ef4444" />
                      <polygon points="136,58 144,58 226,110 214,110" fill="#ef4444" />
                      <rect x="98" y="76" width="44" height="16" rx="5" fill="#ff1e56" />
                    </svg>
                  ),
                },
                {
                  id: 'carrom',
                  title: 'Carrom Pro Board',
                  desc: 'Polished wooden board, Queen + 18 coins, elastic physics, Vs AI & 2P Pass & Play.',
                  tag: 'Board',
                  players: '1–2P',
                  matchKey: 'Carrom',
                  btnGrad: 'from-amber-400 to-yellow-500 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <rect width="240" height="110" fill="#4a2511" />
                      <rect x="28" y="10" width="184" height="90" rx="6" fill="#e6c387" stroke="#78350f" strokeWidth="3" />
                      <circle cx="120" cy="55" r="22" fill="none" stroke="#991b1b" strokeWidth="2" />
                      <circle cx="120" cy="55" r="6" fill="#e11d48" />
                      <circle cx="106" cy="55" r="6" fill="#fef3c7" stroke="#78350f" strokeWidth="1" />
                      <circle cx="134" cy="55" r="6" fill="#1e293b" />
                      <circle cx="120" cy="86" r="8" fill="#38bdf8" stroke="#fff" strokeWidth="1.5" />
                    </svg>
                  ),
                },
                {
                  id: 'bubble',
                  title: 'Bubble Pop Arcade',
                  desc: 'Match 3+, dotted bounce aim, drop clusters, Rainbow & Bomb power-up balls!',
                  tag: 'Puzzle',
                  players: '1P',
                  matchKey: 'Bubble Pop',
                  btnGrad: 'from-cyan-400 to-violet-500 text-white',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <rect width="240" height="110" fill="#0c1022" />
                      {['#ef4444','#38bdf8','#22c55e','#facc15','#a855f7'].map((col, idx) => (
                        <circle key={col} cx={48 + idx * 36} cy={28} r="15" fill={col} />
                      ))}
                      {['#facc15','#ef4444','#a855f7','#38bdf8'].map((col, idx) => (
                        <circle key={`b${col}`} cx={66 + idx * 36} cy={54} r="15" fill={col} />
                      ))}
                      <line x1="120" y1="96" x2="152" y2="54" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" />
                      <circle cx="120" cy="96" r="12" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
                    </svg>
                  ),
                },
                {
                  id: 'temple',
                  title: 'Temple Dash 3D',
                  desc: 'Endless jungle bridge runner! Swipe lanes, jump barriers, slide arches & collect coins.',
                  tag: 'Runner',
                  players: '1P',
                  matchKey: 'Temple Dash',
                  btnGrad: 'from-emerald-400 to-amber-400 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <rect width="240" height="110" fill="#1e4d37" />
                      <polygon points="98,28 142,28 212,110 28,110" fill="#78716c" />
                      <rect x="108" y="42" width="24" height="14" rx="2" fill="#dc2626" />
                      <circle cx="88" cy="70" r="6" fill="#facc15" />
                      <circle cx="152" cy="70" r="6" fill="#facc15" />
                      <circle cx="120" cy="84" r="9" fill="#22d3ee" />
                    </svg>
                  ),
                },
                {
                  id: 'helix',
                  title: 'Helix Stack Smash',
                  desc: 'Tap & hold to smash through yellow stacks. Charge Fever Fireball to shatter danger zones!',
                  tag: 'Arcade',
                  players: '1P',
                  matchKey: 'Helix Stack',
                  btnGrad: 'from-yellow-400 to-orange-500 text-black',
                  art: (
                    <svg viewBox="0 0 240 110" className="w-full h-full">
                      <rect width="240" height="110" fill="#1e1b4b" />
                      <rect x="108" y="0" width="24" height="110" fill="#334155" />
                      <ellipse cx="120" cy="86" rx="56" ry="14" fill="#fde047" />
                      <ellipse cx="120" cy="64" rx="56" ry="14" fill="#eab308" />
                      <ellipse cx="120" cy="42" rx="56" ry="14" fill="#fde047" />
                      <circle cx="120" cy="22" r="11" fill="#ff4500" stroke="#fff" strokeWidth="2" />
                    </svg>
                  ),
                },
              ] as const).map((g) => {
                const best = profile.localLeaderboard
                  .filter((e) => e.game.toLowerCase().includes(g.matchKey.toLowerCase()))
                  .reduce((mx, e) => Math.max(mx, e.score), 0);
                return (
                  <div
                    key={g.id}
                    className="rounded-2xl overflow-hidden bg-[#0c1020] border border-white/15 hover:border-amber-300/60 shadow-xl transition-all flex flex-col justify-between group hover:-translate-y-0.5"
                  >
                    <div className="relative h-28 w-full overflow-hidden border-b border-white/10">
                      {g.art}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0c1020] via-transparent to-black/25 pointer-events-none" />
                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-black/70 border border-white/20 text-[9px] font-black uppercase text-white">
                          {g.tag}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 border border-cyan-300/35 text-[9px] font-black text-cyan-200">
                          <Users className="w-2.5 h-2.5" /> {g.players}
                        </span>
                      </div>
                      <div className="absolute top-2 right-2">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-black text-[9px] font-black tabular-nums">
                          {best > 0 ? `BEST ${best}` : rankTier}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 flex flex-col justify-between flex-1 gap-3">
                      <div>
                        <h4 className="text-sm font-black text-white leading-tight">{g.title}</h4>
                        <p className="text-[11px] text-zinc-400 mt-1 leading-snug">{g.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (g.id === 'trivia') resetQuiz();
                          setOfflineGame(g.id);
                          triggerArcadeHaptic(15);
                        }}
                        className={`w-full py-2 rounded-xl bg-gradient-to-r ${g.btnGrad} text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shadow-md hover:brightness-110 cursor-pointer`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> PLAY
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {adConfig && (
              <div className="pt-2">
                <AdBannerSlot
                  slot="home"
                  adConfig={adConfig}
                  isPhoneDevice={isPhoneDevice}
                  paused={isPlayingActiveGame}
                  compact
                />
              </div>
            )}
          </div>
        )}

        {section === 'offline' && offlineGame !== 'hub' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  exitArcadeLandscape();
                  setOfflineGame('hub');
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              >
                ← Back to Offline Games
              </button>
              {offlineGame === 'ludo' && (
                <div className="flex items-center gap-1">
                  {(['solo', 'duo', 'squad'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLudoMode(m)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                        ludoMode === m ? 'bg-[#ff1e56] text-white' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {m === 'solo' ? 'Solo AI' : m === 'duo' ? 'Duo 2P' : 'Squad 4P'}
                    </button>
                  ))}
                </div>
              )}
              {offlineGame === 'strike' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStrikeTwoPlayer(false)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      !strikeTwoPlayer ? 'bg-[#ff1e56] text-white' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrikeTwoPlayer(true)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      strikeTwoPlayer ? 'bg-cyan-500 text-black' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    2P Local
                  </button>
                </div>
              )}
            </div>

            {offlineGame === 'ludo' && (
              <AsiaFlixPrimeLudo
                profile={profile}
                onProfileChange={setProfile}
                mode={ludoMode}
                onFinish={(r) => handleFinishMatch(`AsiaFlix Prime Ludo (${ludoMode})`, r)}
                onToast={showToast}
                adConfig={adConfig}
                isPhoneDevice={isPhoneDevice}
              />
            )}
            {offlineGame === 'nitro' && (
              <AsiaFlixPrimeNitro
                profile={profile}
                onProfileChange={setProfile}
                onFinish={(r) => handleFinishMatch('AsiaFlix Prime Nitro', r)}
                onToast={showToast}
                adConfig={adConfig}
                isPhoneDevice={isPhoneDevice}
              />
            )}
            {offlineGame === 'strike' && (
              <AsiaFlixPrimeStrike
                twoPlayerLocal={strikeTwoPlayer}
                skinPrimary={activeSkin.primary}
                onFinish={(r) => handleFinishMatch('AsiaFlix Prime Strike', r)}
                adConfig={adConfig}
                isPhoneDevice={isPhoneDevice}
              />
            )}
            {offlineGame === 'trivia' && (
              <div className="max-w-lg mx-auto p-5 rounded-2xl bg-white/[0.05] border border-white/15 space-y-4">
                {!quizDone ? (
                  <>
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="text-cyan-300">Q{quizIdx + 1}/{quizQuestions.length} • {quizQuestions[quizIdx].tag}</span>
                      <span className="text-amber-300">{quizTimeLeft}s</span>
                      <span className="text-emerald-300">{quizScore} pts</span>
                    </div>
                    <h4 className="text-base sm:text-lg font-black text-white leading-snug">{quizQuestions[quizIdx].q}</h4>
                    <div className="grid grid-cols-1 gap-2">
                      {quizQuestions[quizIdx].options.map((opt) => {
                        const isPicked = quizPicked === opt;
                        const isRight = opt === quizQuestions[quizIdx].answer;
                        const cls =
                          quizPicked !== null
                            ? isRight
                              ? 'bg-emerald-500/30 border-emerald-400 text-white'
                              : isPicked
                              ? 'bg-red-500/30 border-red-400 text-white'
                              : 'bg-white/[0.04] border-white/10 text-zinc-400'
                            : 'bg-white/[0.07] hover:bg-white/[0.15] border-white/15 text-white';
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleQuizPick(opt)}
                            className={`text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="text-center space-y-3 py-4">
                    <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
                    <h4 className="text-xl font-black text-white">AsiaFlix Prime Trivia Complete!</h4>
                    <p className="text-sm font-bold text-cyan-300">Final Score: {quizScore} pts</p>
                    <button
                      type="button"
                      onClick={resetQuiz}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#ff1e56] to-violet-600 text-white text-xs font-black cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" /> Play Again
                    </button>
                    {lastMatchOffer && !lastMatchOffer.doubled && canWatchRewarded && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={openDoubleCoinsRewardedAd}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-black text-xs font-black cursor-pointer"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Watch Ad for 2x Coins</span>
                        </button>
                      </div>
                    )}
                    {adConfig && (
                      <div className="pt-2">
                        <AdBannerSlot slot="home" adConfig={adConfig} isPhoneDevice={isPhoneDevice} compact />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {offlineGame === 'nitro3d' && (
              <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-zinc-400">Loading Nitro Drift 3D...</div>}>
                <LazyNitroDrift3DGame onFinish={(r) => handleFinishMatch('Nitro Drift 3D', r)} />
              </Suspense>
            )}
            {offlineGame === 'carrom' && (
              <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-zinc-400">Loading Carrom Pro...</div>}>
                <LazyCarromProGame onFinish={(r) => handleFinishMatch('Carrom Pro Board', r)} />
              </Suspense>
            )}
            {offlineGame === 'bubble' && (
              <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-zinc-400">Loading Bubble Pop Arcade...</div>}>
                <LazyBubblePopGame onFinish={(r) => handleFinishMatch('Bubble Pop Arcade', r)} />
              </Suspense>
            )}
            {offlineGame === 'temple' && (
              <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-zinc-400">Loading Temple Dash 3D...</div>}>
                <LazyTempleDashGame onFinish={(r) => handleFinishMatch('Temple Dash 3D', r)} />
              </Suspense>
            )}
            {offlineGame === 'helix' && (
              <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-zinc-400">Loading Helix Stack Smash...</div>}>
                <LazyHelixStackGame onFinish={(r) => handleFinishMatch('Helix Stack Smash', r)} />
              </Suspense>
            )}
          </div>
        )}

        {/* ONLINE GAMES TAB */}
        {section === 'online' && (
          <div className="space-y-4">
            {!isOnlineNet && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  No Internet? Switch to Offline Games
                </span>
                <button
                  type="button"
                  onClick={() => setSection('offline')}
                  className="px-3 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-black cursor-pointer"
                >
                  Open Offline
                </button>
              </div>
            )}

            {!activeRoomCode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 space-y-3">
                  <h3 className="text-base font-black text-white">Choose Online Arena</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { id: 'primex', label: 'AsiaFlix PrimeX', badge: '24–30P BR', grad: 'from-amber-600/35 to-rose-700/35' },
                      { id: 'ludo', label: 'Prime Ludo Online', badge: '2–4P ROOM', grad: 'from-rose-600/35 to-emerald-700/35' },
                      { id: 'strike', label: 'Prime Strike Online', badge: '1v1 DUEL', grad: 'from-violet-600/35 to-cyan-700/35' },
                      { id: 'nitro', label: 'Prime Nitro Online', badge: 'LIVE SPRINT', grad: 'from-cyan-600/35 to-blue-700/35' },
                    ] as const).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setOnlineGame(g.id)}
                        className={`text-left px-3 py-2.5 rounded-xl bg-gradient-to-br ${g.grad} border cursor-pointer transition-all ${
                          onlineGame === g.id
                            ? 'border-amber-300 text-white shadow-[0_0_16px_rgba(251,191,36,0.25)] scale-[1.01]'
                            : 'border-white/10 text-zinc-200 hover:border-white/30'
                        }`}
                      >
                        <div className="text-[8.5px] font-black uppercase tracking-wider text-amber-300">{g.badge}</div>
                        <div className="text-[11px] font-black text-white mt-0.5">{g.label}</div>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!isOnlineNet}
                    onClick={() => connectRoom(createArcadeRoomCode())}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 disabled:opacity-45 text-white text-xs font-black cursor-pointer"
                  >
                    + Create Live Room Code
                  </button>
                  {onlineGame === 'primex' && (
                    <button
                      type="button"
                      onClick={() => setPrimeXLaunch({ active: true, online: true, mode: 'br' })}
                      className="w-full py-2 rounded-xl bg-amber-400 text-black text-xs font-black cursor-pointer"
                    >
                      Quick Match PrimeX Online (AI Backfill)
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 space-y-3">
                  <h3 className="text-base font-black text-white">Join Friend&apos;s Live Room</h3>
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().slice(0, 6))}
                    placeholder="ENTER CODE (e.g. AB4X9K)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/20 text-white text-sm font-mono font-black tracking-widest uppercase placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    disabled={!isOnlineNet || roomCodeInput.trim().length < 4}
                    onClick={() => connectRoom(roomCodeInput)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 disabled:opacity-45 text-black text-xs font-black cursor-pointer"
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white/[0.06] border border-white/15">
                  <div className="flex items-center gap-2">
                    <Wifi className={`w-4 h-4 ${roomStatus === 'SUBSCRIBED' ? 'text-emerald-400' : 'text-amber-400'}`} />
                    <span className="text-xs font-black text-white">Room:</span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-white/20 font-mono text-sm font-black text-cyan-300 tracking-widest">
                      {activeRoomCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeRoomCode).catch(() => {});
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1800);
                      }}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-zinc-300">
                      {presencePlayers.length} Live Player{presencePlayers.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={leaveRoom}
                      className="px-3 py-1 rounded-lg bg-red-500/25 border border-red-400/40 text-red-200 text-[10px] font-black cursor-pointer"
                    >
                      Leave
                    </button>
                  </div>
                </div>

                {onlineGame === 'primex' && (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/15 to-cyan-500/15 border border-amber-400/40 text-center space-y-3">
                    <h4 className="text-lg font-black text-white">AsiaFlix PrimeX Online Squad Lobby</h4>
                    <p className="text-xs text-zinc-300">
                      Room <span className="font-mono text-cyan-300">{activeRoomCode}</span> ready — AI bots backfill up to 24–30 combatants automatically!
                    </p>
                    <button
                      type="button"
                      onClick={() => setPrimeXLaunch({ active: true, online: true, mode: 'br' })}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-black text-sm font-black uppercase cursor-pointer"
                    >
                      Enter 3D Battle Royale
                    </button>
                  </div>
                )}

                {onlineGame === 'ludo' && (
                  <AsiaFlixPrimeLudo
                    profile={profile}
                    onProfileChange={setProfile}
                    mode={presencePlayers.length >= 3 ? 'squad' : 'duo'}
                    onFinish={(r) => handleFinishMatch('AsiaFlix Prime Ludo Online', r)}
                    onToast={showToast}
                    onlineSync={{
                      isHost: localSlotIndex === 0,
                      localSlot: localSlotIndex,
                      incomingState: incomingLudoState,
                      sendState: (state) => broadcastEvent('ludo', 'state', state),
                    }}
                  />
                )}
                {onlineGame === 'strike' && (
                  <AsiaFlixPrimeStrike
                    twoPlayerLocal={false}
                    skinPrimary={activeSkin.primary}
                    onFinish={(r) => handleFinishMatch('AsiaFlix Prime Strike Online', r)}
                    onlineSync={{
                      localSlot: (localSlotIndex % 2) as 0 | 1,
                      incomingAction: incomingStrikeAction,
                      sendAction: (action) => broadcastEvent('duel', 'action', { action }),
                    }}
                  />
                )}
                {onlineGame === 'nitro' && (
                  <div className="max-w-md mx-auto p-5 rounded-2xl bg-white/[0.05] border border-white/15 text-center space-y-3">
                    <h4 className="text-lg font-black text-white">AsiaFlix Prime Nitro Online</h4>
                    <p className="text-xs text-zinc-300">Tap Nitro turbo as fast as possible in 10 seconds!</p>
                    <div className="text-4xl font-black text-cyan-300 tabular-nums">{sprintClicks}</div>
                    {sprintTimeLeft > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSprintClicks((c) => c + 1);
                          triggerArcadeHaptic(8);
                        }}
                        className="w-full py-6 rounded-2xl bg-gradient-to-r from-[#ff1e56] to-amber-500 active:scale-95 text-white text-lg font-black cursor-pointer"
                      >
                        NITRO TAP! ({sprintTimeLeft}s)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSprintClicks(0);
                          setSprintTimeLeft(10);
                          broadcastEvent('sprint', 'start', {});
                        }}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-black cursor-pointer"
                      >
                        Start Live Speed Sprint
                      </button>
                    )}
                    {Object.keys(sprintScores).length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1 text-xs">
                        {Object.entries(sprintScores).map(([id, s]) => (
                          <div key={id} className="flex justify-between text-zinc-200 font-bold">
                            <span>{s.name}</span>
                            <span className="text-amber-300">{s.score} taps</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MISSIONS TAB */}
        {section === 'missions' && (
          <div className="space-y-2.5 max-w-xl mx-auto">
            {profile.dailyMissions.map((m) => {
              const ready = m.progress >= m.target && !m.claimed;
              return (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <h4 className="text-sm font-black text-white truncate">{m.label}</h4>
                    <p className="text-[11px] font-bold text-zinc-400">
                      {m.progress}/{m.target} • +{m.rewardXp} XP, +{m.rewardCoins} Coins, +{m.rewardGems || 5} Gems
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => {
                      setProfile(claimArcadeMission(m.id));
                      showToast(`Claimed +${m.rewardCoins} Coins & +${m.rewardGems || 5} Gems!`);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 cursor-pointer ${
                      m.claimed
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : ready
                        ? 'bg-amber-400 text-black'
                        : 'bg-white/10 text-zinc-400 disabled:opacity-50'
                    }`}
                  >
                    {m.claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* LEADERBOARD TAB */}
        {section === 'leaderboard' && (
          <div className="max-w-2xl mx-auto space-y-2">
            {combinedLeaderboard.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 text-center text-sm text-zinc-400 font-bold">
                Play any AsiaFlix Prime game to claim #1 on the Rankings!
              </div>
            ) : (
              combinedLeaderboard.map((e, idx) => (
                <div
                  key={e.id}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-between gap-2 text-xs font-bold"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-black text-amber-300">#{idx + 1}</span>
                    <span className="text-white truncate">{e.name}</span>
                    <span className="text-[10px] text-zinc-400 hidden sm:inline">• {e.game}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[9.5px]">
                      {e.rank} Lv.{e.level}
                    </span>
                    <span className="text-cyan-300 font-black tabular-nums">{e.score}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Non-Intrusive Bottom Banner for Online Lobby Directory (never shown during active gameplay) */}
        {section === 'online' && !activeRoomCode && adConfig && (
          <div className="pt-2">
            <AdBannerSlot
              slot="home"
              adConfig={adConfig}
              isPhoneDevice={isPhoneDevice}
              paused={isPlayingActiveGame}
              compact
            />
          </div>
        )}
      </main>

      <RewardedVideoAdModal
        open={rewardedModalState.open}
        adConfig={adConfig}
        rewardCoins={rewardedModalState.rewardCoins}
        titleLabel={rewardedModalState.titleLabel}
        onClose={() => setRewardedModalState((s) => ({ ...s, open: false }))}
        onClaimReward={handleRewardedAdClaim}
      />
    </div>
  );
};
