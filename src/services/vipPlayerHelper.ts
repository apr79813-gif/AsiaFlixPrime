import { useEffect, useState } from 'react';
import { AudioType, DramaItem, MusicVideoItem, VideoStreamProvider } from '../types/drama';
import { parseVoeEmbedUrl, unwrapGoogleRedirectUrl } from './urlHelper';
import { buildStreamAuthHeaders } from '../utils/deviceIdentity';

export const VIP_STATS_STORAGE_KEY = 'asiaflix_vip_stats';
export const WATCH_TIMESTAMPS_STORAGE_KEY = 'asiaflix_watch_timestamps';
export const SCENE_BOOKMARKS_STORAGE_KEY = 'asiaflix_scene_bookmarks';
export const HYPE_VOTES_STORAGE_KEY = 'asiaflix_hype_votes';
export const DANMAKU_STORAGE_KEY = 'asiaflix_danmaku_reactions';

export const VIP_STATS_UPDATED_EVENT = 'asiaflix-vip-stats-updated';
export const TIMESTAMPS_UPDATED_EVENT = 'asiaflix-timestamps-updated';

export interface VipStats {
  totalMinutes: number;
  totalSecondsCarry: number;
  episodesCompleted: number;
  streakDays: number;
  lastWatchDate: string;
}

export interface WatchTimestampEntry {
  ep: number;
  track: AudioType;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface SceneBookmark {
  id: string;
  ep: number;
  time: number;
  label: string;
  createdAt: number;
}

export interface DanmakuCue {
  id: string;
  time: number;
  text: string;
}

export interface SubtitleCue {
  id: number;
  start: number;
  end: number;
  text: string;
}

export type HypeKey = 'must_watch' | 'chemistry' | 'mind_blowing' | 'emotional';

export const HYPE_REACTIONS: Array<{
  key: HypeKey;
  emoji: string;
  label: string;
  glowClass: string;
}> = [
  {
    key: 'must_watch',
    emoji: '🔥',
    label: 'Must Watch',
    glowClass: 'border-red-500/60 bg-red-500/20 text-red-200 shadow-[0_0_20px_rgba(229,9,20,0.4)]',
  },
  {
    key: 'chemistry',
    emoji: '😍',
    label: 'Best Chemistry',
    glowClass: 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_20px_rgba(236,72,153,0.4)]',
  },
  {
    key: 'mind_blowing',
    emoji: '🤯',
    label: 'Mind-Blowing',
    glowClass: 'border-amber-500/60 bg-amber-500/20 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.4)]',
  },
  {
    key: 'emotional',
    emoji: '😭',
    label: 'Emotional',
    glowClass: 'border-sky-500/60 bg-sky-500/20 text-sky-200 shadow-[0_0_20px_rgba(14,165,233,0.4)]',
  },
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getVipStats(): VipStats {
  const fallback: VipStats = {
    totalMinutes: 0,
    totalSecondsCarry: 0,
    episodesCompleted: 0,
    streakDays: 0,
    lastWatchDate: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(VIP_STATS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      totalMinutes: Math.max(0, Number(parsed.totalMinutes) || 0),
      totalSecondsCarry: Math.max(0, Number(parsed.totalSecondsCarry) || 0),
      episodesCompleted: Math.max(0, Number(parsed.episodesCompleted) || 0),
      streakDays: Math.max(0, Number(parsed.streakDays) || 0),
      lastWatchDate: typeof parsed.lastWatchDate === 'string' ? parsed.lastWatchDate : '',
    };
  } catch {
    return fallback;
  }
}

function saveVipStats(stats: VipStats): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VIP_STATS_STORAGE_KEY, JSON.stringify(stats));
    window.dispatchEvent(new CustomEvent(VIP_STATS_UPDATED_EVENT, { detail: stats }));
  } catch {
    // ignore quota errors
  }
}

function updateDailyStreak(stats: VipStats): VipStats {
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();
  if (stats.lastWatchDate === today) {
    return stats.streakDays === 0 ? { ...stats, streakDays: 1 } : stats;
  }
  if (stats.lastWatchDate === yesterday) {
    return {
      ...stats,
      streakDays: Math.max(1, stats.streakDays + 1),
      lastWatchDate: today,
    };
  }
  return {
    ...stats,
    streakDays: 1,
    lastWatchDate: today,
  };
}

export function recordWatchSeconds(secondsDelta: number): VipStats {
  const base = updateDailyStreak(getVipStats());
  const nextCarry = base.totalSecondsCarry + Math.max(0, secondsDelta);
  const addedMinutes = Math.floor(nextCarry / 60);
  const updated: VipStats = {
    ...base,
    totalMinutes: base.totalMinutes + addedMinutes,
    totalSecondsCarry: nextCarry % 60,
  };
  saveVipStats(updated);
  return updated;
}

export function recordEpisodeCompleted(): VipStats {
  const base = updateDailyStreak(getVipStats());
  const updated: VipStats = {
    ...base,
    episodesCompleted: base.episodesCompleted + 1,
  };
  saveVipStats(updated);
  return updated;
}

export interface VipRankMeta {
  title: string;
  badgeEmoji: string;
  nextRankTitle: string | null;
  nextRankMinutes: number | null;
  progressPct: number;
  gradientClass: string;
}

export function getVipRankMeta(totalMinutes: number): VipRankMeta {
  if (totalMinutes > 400) {
    return {
      title: '👑 AsiaFlix Legend',
      badgeEmoji: '👑',
      nextRankTitle: null,
      nextRankMinutes: null,
      progressPct: 100,
      gradientClass: 'from-amber-400 via-yellow-500 to-red-500 text-black border-amber-300/70',
    };
  }
  if (totalMinutes >= 151) {
    const pct = Math.min(100, Math.max(5, Math.round(((totalMinutes - 151) / (401 - 151)) * 100)));
    return {
      title: '🥇 Drama Master',
      badgeEmoji: '🥇',
      nextRankTitle: '👑 AsiaFlix Legend',
      nextRankMinutes: 401,
      progressPct: pct,
      gradientClass: 'from-amber-500/25 to-red-500/25 text-amber-200 border-amber-400/50',
    };
  }
  if (totalMinutes >= 31) {
    const pct = Math.min(100, Math.max(5, Math.round(((totalMinutes - 31) / (151 - 31)) * 100)));
    return {
      title: '🥈 Binge Hunter',
      badgeEmoji: '🥈',
      nextRankTitle: '🥇 Drama Master',
      nextRankMinutes: 151,
      progressPct: pct,
      gradientClass: 'from-slate-300/20 to-sky-500/20 text-sky-200 border-sky-400/45',
    };
  }
  const pct = Math.min(100, Math.max(4, Math.round((totalMinutes / 31) * 100)));
  return {
    title: '🥉 Rookie',
    badgeEmoji: '🥉',
    nextRankTitle: '🥈 Binge Hunter',
    nextRankMinutes: 31,
    progressPct: pct,
    gradientClass: 'from-orange-500/20 to-rose-500/20 text-orange-200 border-orange-400/45',
  };
}

export function formatTimeSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const sec = Math.floor(totalSeconds);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getWatchTimestamps(): Record<string, WatchTimestampEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(WATCH_TIMESTAMPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getWatchTimestampForDrama(dramaId: string): WatchTimestampEntry | null {
  const all = getWatchTimestamps();
  return all[dramaId] || null;
}

export function saveWatchTimestamp(dramaId: string, entry: WatchTimestampEntry): void {
  if (typeof window === 'undefined' || !dramaId) return;
  try {
    const all = getWatchTimestamps();
    all[dramaId] = entry;
    localStorage.setItem(WATCH_TIMESTAMPS_STORAGE_KEY, JSON.stringify(all));
    window.dispatchEvent(new CustomEvent(TIMESTAMPS_UPDATED_EVENT, { detail: { dramaId, entry } }));
  } catch {
    // ignore quota errors
  }
}

export function removeWatchTimestampItem(dramaId: string): Record<string, WatchTimestampEntry> {
  if (typeof window === 'undefined' || !dramaId) return {};
  try {
    const all = getWatchTimestamps();
    if (dramaId in all) {
      delete all[dramaId];
      localStorage.setItem(WATCH_TIMESTAMPS_STORAGE_KEY, JSON.stringify(all));
      window.dispatchEvent(new CustomEvent(TIMESTAMPS_UPDATED_EVENT, { detail: { dramaId, removed: true } }));
    }
    return all;
  } catch {
    return getWatchTimestamps();
  }
}

export function mergeWatchTimestamps(
  remoteMap: Record<string, { ep: number; track: string; currentTime: number; duration: number; updatedAt: number }>
): Record<string, WatchTimestampEntry> {
  if (typeof window === 'undefined' || !remoteMap || typeof remoteMap !== 'object') {
    return getWatchTimestamps();
  }
  try {
    const localMap = getWatchTimestamps();
    let changed = false;
    Object.entries(remoteMap).forEach(([dramaId, rEntry]) => {
      if (!dramaId || !rEntry || !Number.isFinite(Number(rEntry.currentTime))) return;
      const localEntry = localMap[dramaId];
      const remoteUpdated = Number(rEntry.updatedAt) || 0;
      const localUpdated = Number(localEntry?.updatedAt) || 0;
      if (!localEntry || remoteUpdated > localUpdated) {
        localMap[dramaId] = {
          ep: Math.max(1, Number(rEntry.ep) || 1),
          track: (rEntry.track as AudioType) || 'Hindi Dubbed',
          currentTime: Math.max(0, Number(rEntry.currentTime) || 0),
          duration: Math.max(0, Number(rEntry.duration) || 0),
          updatedAt: remoteUpdated || Date.now(),
        };
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(WATCH_TIMESTAMPS_STORAGE_KEY, JSON.stringify(localMap));
      window.dispatchEvent(new CustomEvent(TIMESTAMPS_UPDATED_EVENT, { detail: { synced: true } }));
    }
    return localMap;
  } catch {
    return getWatchTimestamps();
  }
}

export const FOLLOWED_SERIES_STORAGE_KEY = 'asiaflix_followed_series_v1';
export const FOLLOWED_SERIES_UPDATED_EVENT = 'asiaflix:followed-series-updated';

export interface FollowedSeriesLocalEntry {
  dramaId: string;
  title: string;
  lastSeenEpCount: number;
  followedAt: number;
}

export function getFollowedSeriesMap(): Record<string, FollowedSeriesLocalEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(FOLLOWED_SERIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function isSeriesFollowed(dramaId: string): boolean {
  if (!dramaId) return false;
  const map = getFollowedSeriesMap();
  return Boolean(map[dramaId]);
}

export function toggleFollowSeries(
  dramaId: string,
  title: string,
  currentEpCount: number
): { followed: boolean; map: Record<string, FollowedSeriesLocalEntry> } {
  if (typeof window === 'undefined' || !dramaId) {
    return { followed: false, map: {} };
  }
  const map = getFollowedSeriesMap();
  let followed = false;
  if (map[dramaId]) {
    delete map[dramaId];
    followed = false;
  } else {
    map[dramaId] = {
      dramaId,
      title,
      lastSeenEpCount: Math.max(0, Number(currentEpCount) || 0),
      followedAt: Date.now(),
    };
    followed = true;
  }
  try {
    localStorage.setItem(FOLLOWED_SERIES_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(FOLLOWED_SERIES_UPDATED_EVENT, { detail: { dramaId, followed, map } }));
  } catch {}
  return { followed, map };
}

export function markFollowedSeriesSeen(
  dramaId: string,
  currentEpCount: number
): Record<string, FollowedSeriesLocalEntry> | null {
  if (typeof window === 'undefined' || !dramaId) return null;
  const map = getFollowedSeriesMap();
  const existing = map[dramaId];
  if (!existing) return null;
  const safeCount = Math.max(existing.lastSeenEpCount || 0, Number(currentEpCount) || 0);
  if (safeCount === existing.lastSeenEpCount) return null;
  map[dramaId] = { ...existing, lastSeenEpCount: safeCount };
  try {
    localStorage.setItem(FOLLOWED_SERIES_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(FOLLOWED_SERIES_UPDATED_EVENT, { detail: { dramaId, map } }));
  } catch {}
  return map;
}

export function mergeFollowedSeriesMaps(
  remoteMap: Record<string, FollowedSeriesLocalEntry>
): Record<string, FollowedSeriesLocalEntry> {
  if (typeof window === 'undefined' || !remoteMap || typeof remoteMap !== 'object') {
    return getFollowedSeriesMap();
  }
  const localMap = getFollowedSeriesMap();
  let changed = false;
  Object.entries(remoteMap).forEach(([dramaId, entry]) => {
    if (!dramaId || !entry) return;
    const prev = localMap[dramaId];
    if (!prev || (entry.followedAt || 0) >= (prev.followedAt || 0)) {
      localMap[dramaId] = {
        dramaId,
        title: entry.title || prev?.title || '',
        lastSeenEpCount: Math.max(prev?.lastSeenEpCount || 0, entry.lastSeenEpCount || 0),
        followedAt: entry.followedAt || prev?.followedAt || Date.now(),
      };
      changed = true;
    }
  });
  if (changed) {
    try {
      localStorage.setItem(FOLLOWED_SERIES_STORAGE_KEY, JSON.stringify(localMap));
      window.dispatchEvent(new CustomEvent(FOLLOWED_SERIES_UPDATED_EVENT, { detail: { synced: true, map: localMap } }));
    } catch {}
  }
  return localMap;
}

export function getSceneBookmarks(dramaId: string): SceneBookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCENE_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw);
    return Array.isArray(map?.[dramaId]) ? map[dramaId] : [];
  } catch {
    return [];
  }
}

export function saveSceneBookmark(dramaId: string, bookmark: SceneBookmark): SceneBookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCENE_BOOKMARKS_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const list: SceneBookmark[] = Array.isArray(map?.[dramaId]) ? map[dramaId] : [];
    const next = [bookmark, ...list].slice(0, 24);
    map[dramaId] = next;
    localStorage.setItem(SCENE_BOOKMARKS_STORAGE_KEY, JSON.stringify(map));
    return next;
  } catch {
    return [];
  }
}

export function deleteSceneBookmark(dramaId: string, bookmarkId: string): SceneBookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCENE_BOOKMARKS_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const list: SceneBookmark[] = Array.isArray(map?.[dramaId]) ? map[dramaId] : [];
    const next = list.filter((b) => b.id !== bookmarkId);
    map[dramaId] = next;
    localStorage.setItem(SCENE_BOOKMARKS_STORAGE_KEY, JSON.stringify(map));
    return next;
  } catch {
    return [];
  }
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface HypeVoteState {
  counts: Record<HypeKey, number>;
  userVoted: Record<HypeKey, boolean>;
}

export function getHypeVotes(dramaId: string, rating = 9.0): HypeVoteState {
  const seed = hashSeed(dramaId);
  const boost = rating >= 9.4 ? 1.5 : rating >= 9.0 ? 1.2 : 1.0;
  const baseCounts: Record<HypeKey, number> = {
    must_watch: Math.round((85 + (seed % 190)) * boost),
    chemistry: Math.round((60 + ((seed >> 3) % 160)) * boost),
    mind_blowing: Math.round((45 + ((seed >> 6) % 130)) * boost),
    emotional: Math.round((40 + ((seed >> 9) % 120)) * boost),
  };
  const userVoted: Record<HypeKey, boolean> = {
    must_watch: false,
    chemistry: false,
    mind_blowing: false,
    emotional: false,
  };
  if (typeof window === 'undefined') return { counts: baseCounts, userVoted };
  try {
    const raw = localStorage.getItem(HYPE_VOTES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const saved = parsed?.[dramaId];
    if (saved && typeof saved === 'object') {
      (Object.keys(userVoted) as HypeKey[]).forEach((k) => {
        if (saved[k]) {
          userVoted[k] = true;
          baseCounts[k] += 1;
        }
      });
    }
  } catch {
    // ignore
  }
  return { counts: baseCounts, userVoted };
}

export function toggleHypeVote(dramaId: string, key: HypeKey, rating = 9.0): HypeVoteState {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(HYPE_VOTES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const curr = parsed?.[dramaId] || {};
      curr[key] = !curr[key];
      parsed[dramaId] = curr;
      localStorage.setItem(HYPE_VOTES_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // ignore
    }
  }
  return getHypeVotes(dramaId, rating);
}

export function getDanmakuCues(dramaId: string, epNum: number): DanmakuCue[] {
  const key = `${dramaId}-ep-${epNum}`;
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DANMAKU_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (Array.isArray(parsed?.[key])) {
      return parsed[key];
    }
  } catch {
    // ignore
  }
  return [];
}

export function addDanmakuCue(dramaId: string, epNum: number, time: number, text: string): DanmakuCue[] {
  const key = `${dramaId}-ep-${epNum}`;
  const existing = getDanmakuCues(dramaId, epNum);
  const nextCue: DanmakuCue = {
    id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: Math.max(0, Math.round(time)),
    text,
  };
  const next = [...existing, nextCue].slice(-80);
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(DANMAKU_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      parsed[key] = next;
      localStorage.setItem(DANMAKU_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // ignore
    }
  }
  return next;
}

export interface UniversalMirrorOption {
  label: string;
  url: string;
}

export interface AsyncStreamProviderMeta {
  provider: 'archive' | 'okru' | 'vk' | 'telegram';
  id: string;
  rawUrl: string;
}

export interface UniversalResolvedVideo {
  type: 'video' | 'iframe';
  src: string;
  mirrors: UniversalMirrorOption[];
  provider?: VideoStreamProvider;
  errorMessage?: string;
  asyncProvider?: AsyncStreamProviderMeta;
  isDirectVideo?: boolean;
  isExternalEmbed?: boolean;
}

export interface ExtractedQualityStream {
  quality: string;
  label: string;
  height: number;
  mbPerMin?: number;
  sizeBytes?: number;
  url: string;
  proxiedUrl: string;
}

export interface ExtractedNativeStreamResult {
  ok: boolean;
  provider?: 'okru' | 'vk' | 'archive' | 'telegram';
  id?: string;
  title?: string;
  hlsUrl?: string;
  proxiedHlsUrl?: string;
  streams: ExtractedQualityStream[];
  error?: string;
}

const archiveOrgResolvedCache = new Map<string, string>();
const archiveOrgMultiCache = new Map<string, ExtractedQualityStream[]>();
const okVkExtractedCache = new Map<string, ExtractedNativeStreamResult>();
const archiveOrgInflight = new Map<string, Promise<ExtractedQualityStream[]>>();
const okVkInflight = new Map<string, Promise<ExtractedNativeStreamResult>>();

const ARCHIVE_SESSION_KEY = 'asiaflix_archive_stream_cache_v1';
const ARCHIVE_MULTI_SESSION_KEY = 'asiaflix_archive_multi_cache_v1';
const OKVK_SESSION_KEY = 'asiaflix_okvk_stream_cache_v1';
const ARCHIVE_TTL_MS = 60 * 60 * 1000; // 60 minutes
const OKVK_TTL_MS = 15 * 60 * 1000; // 15 minutes

function readSessionCacheEntry<T>(storageKey: string, entryKey: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { value: T; expiresAt: number }>;
    const entry = map?.[entryKey];
    if (!entry || typeof entry.expiresAt !== 'number' || entry.expiresAt <= Date.now()) {
      return null;
    }
    return entry.value;
  } catch {
    return null;
  }
}

function writeSessionCacheEntry<T>(storageKey: string, entryKey: string, value: T, ttlMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(storageKey);
    const map = raw ? (JSON.parse(raw) as Record<string, { value: T; expiresAt: number }>) : {};
    const now = Date.now();
    // Prune expired entries & cap size at 40 entries
    const cleaned: Record<string, { value: T; expiresAt: number }> = {};
    for (const [k, v] of Object.entries(map)) {
      if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
        cleaned[k] = v;
      }
    }
    const keys = Object.keys(cleaned);
    if (keys.length >= 40) {
      delete cleaned[keys[0]];
    }
    cleaned[entryKey] = { value, expiresAt: now + ttlMs };
    sessionStorage.setItem(storageKey, JSON.stringify(cleaned));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedArchiveOrgMultiQualityStreams(identifier: string): ExtractedQualityStream[] | null {
  const cleanId = decodeURIComponent((identifier || '').trim());
  if (!cleanId) return null;
  const mem = archiveOrgMultiCache.get(cleanId);
  if (mem && mem.length > 0) return mem;
  const sess = readSessionCacheEntry<ExtractedQualityStream[]>(ARCHIVE_MULTI_SESSION_KEY, cleanId);
  if (sess && Array.isArray(sess) && sess.length > 0) {
    archiveOrgMultiCache.set(cleanId, sess);
    return sess;
  }
  return null;
}

export function getCachedArchiveOrgDirectStream(identifier: string): string | null {
  const cleanId = decodeURIComponent((identifier || '').trim());
  if (!cleanId) return null;
  const multi = getCachedArchiveOrgMultiQualityStreams(cleanId);
  if (multi && multi.length > 0) return multi[0].url;
  const mem = archiveOrgResolvedCache.get(cleanId);
  if (mem) return mem;
  const sess = readSessionCacheEntry<string>(ARCHIVE_SESSION_KEY, cleanId);
  if (sess) {
    archiveOrgResolvedCache.set(cleanId, sess);
    return sess;
  }
  return null;
}

export function getCachedOkRuOrVkNativeStream(rawUrl: string): ExtractedNativeStreamResult | null {
  const key = (rawUrl || '').trim();
  if (!key) return null;
  const mem = okVkExtractedCache.get(key);
  if (mem && mem.ok) return mem;
  const sess = readSessionCacheEntry<ExtractedNativeStreamResult>(OKVK_SESSION_KEY, key);
  if (sess && sess.ok) {
    okVkExtractedCache.set(key, sess);
    return sess;
  }
  return null;
}

export async function resolveArchiveOrgMultiQualityStreams(
  identifier: string
): Promise<ExtractedQualityStream[]> {
  const cleanId = decodeURIComponent((identifier || '').trim());
  if (!cleanId) return [];

  const cached = getCachedArchiveOrgMultiQualityStreams(cleanId);
  if (cached) return cached;

  const existingInflight = archiveOrgInflight.get(cleanId);
  if (existingInflight) return existingInflight;

  const reqPromise = (async (): Promise<ExtractedQualityStream[]> => {
    try {
      const resp = await fetch(`https://archive.org/metadata/${encodeURIComponent(cleanId)}`);
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        files?: Array<{
          name?: string;
          format?: string;
          height?: string | number;
          width?: string | number;
          size?: string | number;
          source?: string;
        }>;
      };

      const files = Array.isArray(data?.files) ? data.files : [];
      const videoFiles = files.filter((f) => {
        const name = (f.name || '').toLowerCase();
        return /\.(mp4|m4v|webm|mkv|mov|ogv)$/i.test(name) && !name.includes('__ia_thumb');
      });

      if (videoFiles.length === 0) return [];

      const buildDirectUrl = (fileName: string) => {
        const encodedFilePath = fileName
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        return `https://archive.org/download/${encodeURIComponent(cleanId)}/${encodedFilePath}`;
      };

      const scoreFile = (f: (typeof videoFiles)[number]): number => {
        const name = (f.name || '').toLowerCase();
        const format = (f.format || '').toLowerCase();
        let score = 0;
        if (name.endsWith('.mp4')) score += 100000;
        else if (name.endsWith('.m4v') || name.endsWith('.webm')) score += 60000;
        else if (name.endsWith('.mkv') || name.endsWith('.mov')) score += 30000;

        if (format.includes('mpeg4') || format.includes('h.264') || format.includes('mp4')) score += 25000;
        if (f.source === 'original') score += 12000;
        else if (f.source === 'derivative' && !name.endsWith('.ia.mp4')) score += 4000;
        if (name.endsWith('.ia.mp4')) score -= 6000;
        const height = Number(f.height) || 0;
        score += height * 25;
        const sizeMb = Math.min(4000, (Number(f.size) || 0) / (1024 * 1024));
        score += sizeMb;
        return score;
      };

      const sorted = [...videoFiles].sort((a, b) => scoreFile(b) - scoreFile(a));
      const streams: ExtractedQualityStream[] = [];
      const seenUrls = new Set<string>();

      const addTier = (
        f: (typeof videoFiles)[number] | undefined,
        tier: { quality: string; label: string; defaultHeight: number; mbPerMin: number }
      ) => {
        if (!f?.name) return;
        const url = buildDirectUrl(f.name);
        if (seenUrls.has(url)) return;
        seenUrls.add(url);
        const rawH = Number(f.height) || tier.defaultHeight;
        streams.push({
          quality: tier.quality,
          label: tier.label,
          height: tier.quality === 'full' ? Math.max(1080, rawH) : tier.defaultHeight,
          mbPerMin: tier.mbPerMin,
          sizeBytes: Number(f.size) || undefined,
          url,
          proxiedUrl: url,
        });
      };

      const bestFile = sorted[0];
      const saverFile =
        sorted.find((f) => (f.name || '').toLowerCase().endsWith('.ia.mp4')) ||
        sorted.find((f) => {
          const h = Number(f.height) || 0;
          return h > 0 && h <= 540;
        }) ||
        (sorted.length > 1 ? sorted[sorted.length - 1] : undefined);

      const midFile =
        sorted.find(
          (f) =>
            f !== bestFile &&
            f !== saverFile &&
            ((Number(f.height) || 0) >= 640 && (Number(f.height) || 0) <= 900)
        ) || (sorted.length >= 3 ? sorted[1] : undefined);

      addTier(bestFile, { quality: 'full', label: '1080p FHD', defaultHeight: 1080, mbPerMin: 15 });
      addTier(midFile, { quality: 'hd', label: '720p HD', defaultHeight: 720, mbPerMin: 8 });
      if (saverFile && saverFile !== bestFile) {
        addTier(saverFile, { quality: 'sd', label: '480p Saver', defaultHeight: 480, mbPerMin: 3.5 });
      }

      if (streams.length > 0) {
        archiveOrgMultiCache.set(cleanId, streams);
        archiveOrgResolvedCache.set(cleanId, streams[0].url);
        writeSessionCacheEntry(ARCHIVE_MULTI_SESSION_KEY, cleanId, streams, ARCHIVE_TTL_MS);
        writeSessionCacheEntry(ARCHIVE_SESSION_KEY, cleanId, streams[0].url, ARCHIVE_TTL_MS);
      }

      return streams;
    } catch {
      return [];
    } finally {
      archiveOrgInflight.delete(cleanId);
    }
  })();

  archiveOrgInflight.set(cleanId, reqPromise);
  return reqPromise;
}

export async function resolveArchiveOrgDirectStream(identifier: string): Promise<string | null> {
  const streams = await resolveArchiveOrgMultiQualityStreams(identifier);
  return streams[0]?.url || null;
}

export async function resolveOkRuOrVkNativeStream(
  rawUrl: string,
  bypassCache = false
): Promise<ExtractedNativeStreamResult> {
  const key = rawUrl.trim();
  if (!bypassCache) {
    const cached = getCachedOkRuOrVkNativeStream(key);
    if (cached) return cached;
  }

  const existingInflight = !bypassCache ? okVkInflight.get(key) : undefined;
  if (existingInflight) return existingInflight;

  const reqPromise = (async (): Promise<ExtractedNativeStreamResult> => {
    const attemptExtract = async (): Promise<ExtractedNativeStreamResult> => {
      try {
        const authHeaders = buildStreamAuthHeaders();
        const resp = await fetch(`/api/okru-stream?url=${encodeURIComponent(key)}`, {
          credentials: 'same-origin',
          headers: Object.keys(authHeaders).length ? authHeaders : undefined,
        });
        const data = (await resp.json()) as ExtractedNativeStreamResult & { code?: string };
        if (resp.status === 403 && data?.code === 'DEMO_EXPIRED' && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('asiaflix-demo-expired', { detail: { message: data.error } }));
        }
        if (data && data.ok) {
          return data;
        }
        return {
          ok: false,
          streams: [],
          error: data?.error || 'Could not extract direct stream URL',
        };
      } catch (err) {
        return {
          ok: false,
          streams: [],
          error: err instanceof Error ? err.message : 'Extractor network error',
        };
      }
    };

    try {
      let data = await attemptExtract();
      if (!data.ok) {
        await new Promise((r) => setTimeout(r, 550));
        data = await attemptExtract();
      }
      if (data.ok) {
        okVkExtractedCache.set(key, data);
        writeSessionCacheEntry(OKVK_SESSION_KEY, key, data, OKVK_TTL_MS);
      }
      return data;
    } finally {
      okVkInflight.delete(key);
    }
  })();

  if (!bypassCache) {
    okVkInflight.set(key, reqPromise);
  }
  return reqPromise;
}

const archiveOrgAudioCache = new Map<string, string>();
const archiveOrgAudioInflight = new Map<string, Promise<string | null>>();

export function parseArchiveOrgAudioCandidate(rawUrl: string): { id: string; hasDirectMediaFile: boolean } | null {
  const m = (rawUrl || '').trim().match(
    /^https?:\/\/(?:[\w-]+\.)?archive\.org\/(?:details|embed|download|stream)\/([^/?#]+)(\/[^?#]+)?/i
  );
  if (!m) return null;
  const id = m[1];
  const filePart = m[2] || '';
  const hasDirectMediaFile =
    Boolean(filePart && filePart !== '/') &&
    /\.(mp3|m4a|aac|ogg|opus|wav|mp4|m4v|m3u8|webm|mkv|mov)$/i.test(filePart.split(/[?#]/)[0]);
  return { id, hasDirectMediaFile };
}

export async function resolveArchiveOrgAudioStream(identifier: string): Promise<string | null> {
  const cleanId = decodeURIComponent((identifier || '').trim());
  if (!cleanId) return null;

  const mem = archiveOrgAudioCache.get(cleanId);
  if (mem) return mem;

  const inflight = archiveOrgAudioInflight.get(cleanId);
  if (inflight) return inflight;

  const task = (async (): Promise<string | null> => {
    try {
      const resp = await fetch(`https://archive.org/metadata/${encodeURIComponent(cleanId)}`);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        files?: Array<{
          name?: string;
          format?: string;
          height?: string | number;
          size?: string | number;
          source?: string;
        }>;
      };
      const files = Array.isArray(data?.files) ? data.files : [];
      if (files.length === 0) return null;

      const buildDirectUrl = (fileName: string) => {
        const encodedFilePath = fileName
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        return `https://archive.org/download/${encodeURIComponent(cleanId)}/${encodedFilePath}`;
      };

      // Priority 1: Dedicated audio files (.mp3, .m4a, .aac, .ogg, .opus, .wav)
      const audioFiles = files.filter((f) => {
        const name = (f.name || '').toLowerCase();
        return /\.(mp3|m4a|aac|ogg|opus|wav)$/i.test(name) && !name.includes('__ia_thumb');
      });

      if (audioFiles.length > 0) {
        const scoredAudio = [...audioFiles].sort((a, b) => {
          const score = (f: (typeof audioFiles)[number]) => {
            const name = (f.name || '').toLowerCase();
            let s = 0;
            if (name.endsWith('.mp3')) s += 50000;
            else if (name.endsWith('.m4a') || name.endsWith('.aac')) s += 40000;
            else if (name.endsWith('.ogg') || name.endsWith('.opus')) s += 25000;
            if (f.source === 'original') s += 10000;
            if (name.includes('sample') || name.includes('preview')) s -= 20000;
            return s;
          };
          return score(b) - score(a);
        });
        const bestAudio = scoredAudio[0];
        if (bestAudio?.name) {
          const url = buildDirectUrl(bestAudio.name);
          archiveOrgAudioCache.set(cleanId, url);
          return url;
        }
      }

      // Priority 2: Video container (.mp4, .m4v, .mkv, .webm) when dubbed audio is hosted as video
      const videoFiles = files.filter((f) => {
        const name = (f.name || '').toLowerCase();
        return /\.(mp4|m4v|mkv|webm|mov)$/i.test(name) && !name.includes('__ia_thumb');
      });

      if (videoFiles.length > 0) {
        const scoredVideo = [...videoFiles].sort((a, b) => {
          const score = (f: (typeof videoFiles)[number]) => {
            const name = (f.name || '').toLowerCase();
            const h = Number(f.height) || 0;
            let s = 0;
            if (name.endsWith('.mp4')) s += 40000;
            else if (name.endsWith('.m4v') || name.endsWith('.webm')) s += 25000;
            // Prefer lighter bandwidth tier when using video only for its audio track
            if (h > 0 && h <= 480) s += 12000;
            else if (h > 0 && h <= 720) s += 8000;
            if (name.endsWith('.ia.mp4')) s += 5000;
            return s;
          };
          return score(b) - score(a);
        });
        const bestVid = scoredVideo[0];
        if (bestVid?.name) {
          const url = buildDirectUrl(bestVid.name);
          archiveOrgAudioCache.set(cleanId, url);
          return url;
        }
      }

      return null;
    } catch {
      return null;
    } finally {
      archiveOrgAudioInflight.delete(cleanId);
    }
  })();

  archiveOrgAudioInflight.set(cleanId, task);
  return task;
}

export async function preResolveStreamUrl(rawUrl?: string): Promise<void> {
  if (!rawUrl) return;
  const meta = resolveUniversalVideoSource(rawUrl, 0);
  if (meta.asyncProvider?.provider === 'archive') {
    await resolveArchiveOrgDirectStream(meta.asyncProvider.id);
  } else if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
    await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
  } else if (meta.asyncProvider?.provider === 'telegram') {
    await resolveTelegramVaultStream(meta.asyncProvider.rawUrl);
  }
}

export function isExternalAudioFileUrl(rawUrl?: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  return /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac)(\?.*|#.*|$)/i.test(trimmed);
}

export function buildRawAudioFallbackUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/(?:huggingface\.co|hf\.co)/i.test(trimmed)) {
    let next = trimmed.replace(/\/blob\//i, '/resolve/');
    if (!/[?&]download=true\b/i.test(next)) {
      next += (next.includes('?') ? '&' : '?') + 'download=true';
    }
    return next;
  }
  return trimmed;
}

export function normalizeUniversalAssetUrl(rawUrl: string): string {
  let trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('afp_vault://')) return trimmed;

  // 1. Hugging Face /blob/ -> /resolve/; keep ?download=true intact on /buckets/ URLs for reliable streaming
  if (/(?:huggingface\.co|hf\.co)/i.test(trimmed)) {
    if (/\/blob\//i.test(trimmed)) {
      trimmed = trimmed.replace(/\/blob\//i, '/resolve/');
    }
    const isHfBucketUrl = /\/buckets\//i.test(trimmed);
    if (
      !isHfBucketUrl &&
      (isExternalAudioFileUrl(trimmed) || /\.(mp4|m4v|webm|mkv|mov|m3u8)(\?.*|#.*|$)/i.test(trimmed))
    ) {
      trimmed = trimmed
        .replace(/\?download=true$/i, '')
        .replace(/([?&])download=true(&)/gi, '$1')
        .replace(/&download=true$/i, '');
    }
  }

  // 2. GitHub /blob/ -> raw.githubusercontent.com
  const ghBlobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlobMatch) {
    trimmed = `https://raw.githubusercontent.com/${ghBlobMatch[1]}/${ghBlobMatch[2]}/${ghBlobMatch[3]}`;
  }

  // 3. Archive.org /details/ or /embed/ <id>/<file> -> /download/<id>/<file> ONLY when an actual filename exists
  const archiveMatch = trimmed.match(/^https?:\/\/(?:www\.)?archive\.org\/(?:details|embed|download)\/([^/?#]+)(\/[^?#]+)?/i);
  if (archiveMatch) {
    const id = archiveMatch[1];
    const filePart = archiveMatch[2] || '';
    if (filePart && filePart.length > 1) {
      trimmed = `https://archive.org/download/${id}${filePart}`;
    }
  }

  // 4. Google Drive share URL -> direct download when used for audio/srt assets
  const gdriveDirectMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (gdriveDirectMatch) {
    return `https://drive.google.com/uc?export=download&id=${gdriveDirectMatch[1]}`;
  }

  return trimmed;
}

export interface TelegramVaultPayload {
  f?: string;
  c?: string;
  m?: number;
  s?: number;
}

const telegramVaultResolvedCache = new Map<string, string>();

function toBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64UrlUtf8(token: string): string {
  if (!token) return '';
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

export function extractEpisodeNumberFromMediaText(text: string): number {
  const s = (text || '').trim();
  if (!s) return 1;
  const seMatch = s.match(/S\d{1,2}\s*E(\d{1,3})/i);
  if (seMatch) {
    const n = parseInt(seMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  const epMatch = s.match(/\bEp(?:isode)?[-_.\s#]*(\d{1,3})\b/i);
  if (epMatch) {
    const n = parseInt(epMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  const eMatch = s.match(/(?:^|[^a-zA-Z])E(\d{1,3})(?:[^0-9]|$)/i);
  if (eMatch) {
    const n = parseInt(eMatch[1], 10);
    if (!Number.isNaN(n) && n > 0 && n <= 999) return n;
  }
  return 1;
}

export function maskFilenameToVaultCode(
  fileName: string,
  fileId: string,
  kind: 'video' | 'audio' = 'video',
  epNum?: number
): string {
  const resolvedEp = epNum && epNum > 0 ? epNum : extractEpisodeNumberFromMediaText(fileName);
  const seed = `${fileId}|${fileName}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const prefix = kind === 'audio' ? 'A' : 'V';
  const numTag = String((hash % 900) + 100);
  const letterTag = String.fromCharCode(65 + ((hash >>> 10) % 26));
  const epStr = String(Math.max(1, resolvedEp)).padStart(2, '0');
  return `AFP-${prefix}${numTag}${letterTag}-E${epStr}`;
}

export function encodeTelegramVaultCode(payload: TelegramVaultPayload): string {
  const clean: TelegramVaultPayload = {};
  if (typeof payload.f === 'string' && payload.f.trim()) {
    clean.f = payload.f.trim();
  }
  if (typeof payload.c === 'string' && /^[A-Za-z0-9_]{3,64}$/.test(payload.c.replace(/^@/, '').trim())) {
    clean.c = payload.c.replace(/^@/, '').trim();
  }
  if (typeof payload.m === 'number' && Number.isFinite(payload.m) && payload.m > 0) {
    clean.m = Math.floor(payload.m);
  }
  if (typeof payload.s === 'number' && Number.isFinite(payload.s) && payload.s > 0) {
    clean.s = Math.floor(payload.s);
  }
  return `AFP_${toBase64UrlUtf8(JSON.stringify(clean))}`;
}

export function extractVcodeToken(rawInput: string): string | null {
  const s = (rawInput || '').trim();
  if (!s) return null;
  if (/^AFP_[A-Za-z0-9_-]{4,1020}$/.test(s)) return s;
  const m = s.match(/[?&]vcode=(AFP_[A-Za-z0-9_-]{4,1020})/i);
  return m ? m[1] : null;
}

export function decodeTelegramVaultCode(rawInput: string): TelegramVaultPayload | null {
  const token = extractVcodeToken(rawInput);
  if (!token || !token.startsWith('AFP_')) return null;
  try {
    const jsonStr = fromBase64UrlUtf8(token.slice(4));
    if (!jsonStr) return null;
    const parsed = JSON.parse(jsonStr) as { f?: unknown; c?: unknown; m?: unknown; s?: unknown };
    if (!parsed || typeof parsed !== 'object') return null;
    const f = typeof parsed.f === 'string' && parsed.f.trim() ? parsed.f.trim() : undefined;
    const c =
      typeof parsed.c === 'string' && /^[A-Za-z0-9_]{3,64}$/.test(parsed.c.replace(/^@/, '').trim())
        ? parsed.c.replace(/^@/, '').trim()
        : undefined;
    const mRaw = typeof parsed.m === 'number' ? parsed.m : Number(parsed.m || 0);
    const m = Number.isFinite(mRaw) && mRaw > 0 ? Math.floor(mRaw) : undefined;
    const sRaw = typeof parsed.s === 'number' ? parsed.s : Number(parsed.s || 0);
    const s = Number.isFinite(sRaw) && sRaw > 0 ? Math.floor(sRaw) : undefined;
    if (!f && !(c && m)) return null;
    return { ...(f ? { f } : {}), ...(c ? { c } : {}), ...(m ? { m } : {}), ...(s ? { s } : {}) };
  } catch {
    return null;
  }
}

export function extractSinglePostTelegramLink(rawUrl: string): { channel: string; msgId: number } | null {
  const trimmed = (rawUrl || '').trim();
  const m = trimmed.match(
    /^https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/([A-Za-z0-9_]{3,64})\/(\d{1,12})(?:[?#].*)?$/i
  );
  if (!m) return null;
  const channel = m[1];
  if (channel.toLowerCase() === 's' || channel.toLowerCase() === 'c') return null;
  const msgId = parseInt(m[2], 10);
  if (!Number.isFinite(msgId) || msgId <= 0) return null;
  return { channel, msgId };
}

export function isTelegramVaultStreamUrl(rawUrl?: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  if (extractVcodeToken(trimmed)) return Boolean(decodeTelegramVaultCode(trimmed));
  if (/[?&]tg_file_id=[A-Za-z0-9_-]{10,220}/i.test(trimmed)) return true;
  if (extractSinglePostTelegramLink(trimmed)) return true;
  return false;
}

export function resolveTelegramVaultStreamSync(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/okru-proxy')) return trimmed;

  const vcode = extractVcodeToken(trimmed);
  if (vcode && decodeTelegramVaultCode(vcode)) {
    const proxied = `/api/okru-proxy?vcode=${encodeURIComponent(vcode)}`;
    telegramVaultResolvedCache.set(trimmed, proxied);
    return proxied;
  }

  const tgMatch = trimmed.match(/[?&]tg_file_id=([A-Za-z0-9_-]{10,220})/i);
  if (tgMatch) {
    const proxied = `/api/okru-proxy?tg_file_id=${encodeURIComponent(tgMatch[1])}`;
    telegramVaultResolvedCache.set(trimmed, proxied);
    return proxied;
  }

  const singlePost = extractSinglePostTelegramLink(trimmed);
  if (singlePost) {
    const syntheticVcode = encodeTelegramVaultCode({ c: singlePost.channel, m: singlePost.msgId });
    const proxied = `/api/okru-proxy?vcode=${encodeURIComponent(syntheticVcode)}`;
    telegramVaultResolvedCache.set(trimmed, proxied);
    return proxied;
  }

  return null;
}

export function getTelegramVaultMeta(rawUrl: string): {
  payload: TelegramVaultPayload | null;
  embedFallbackUrl: string | null;
  isOver20Mb: boolean;
  hasChannelFallback: boolean;
} {
  const trimmed = (rawUrl || '').trim();
  const payload = decodeTelegramVaultCode(trimmed);
  if (payload) {
    const hasChannelFallback = Boolean(payload.c && payload.m && payload.m > 0);
    const embedFallbackUrl = hasChannelFallback
      ? `https://t.me/${encodeURIComponent(payload.c!)}/${encodeURIComponent(String(payload.m!))}?embed=1&autoplay=1&dark=1`
      : null;
    const isOver20Mb = Boolean(payload.s && payload.s > 20 * 1024 * 1024);
    return { payload, embedFallbackUrl, isOver20Mb, hasChannelFallback };
  }
  const singlePost = extractSinglePostTelegramLink(trimmed);
  if (singlePost) {
    const embedFallbackUrl = `https://t.me/${encodeURIComponent(singlePost.channel)}/${encodeURIComponent(String(singlePost.msgId))}?embed=1&autoplay=1&dark=1`;
    return {
      payload: { c: singlePost.channel, m: singlePost.msgId },
      embedFallbackUrl,
      isOver20Mb: false,
      hasChannelFallback: true,
    };
  }
  return { payload: null, embedFallbackUrl: null, isOver20Mb: false, hasChannelFallback: false };
}

async function resolveTelescopeCdnUrlClientFallback(channel: string, msgId: number): Promise<string | null> {
  const targetEmbed = `https://t.me/${encodeURIComponent(channel)}/${encodeURIComponent(String(msgId))}?embed=1`;
  const proxyCandidates = [
    `https://corsproxy.io/?${encodeURIComponent(targetEmbed)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetEmbed)}`,
  ];
  for (const proxyUrl of proxyCandidates) {
    try {
      const resp = await fetch(proxyUrl);
      if (!resp.ok) continue;
      const html = await resp.text();
      const videoMatch =
        html.match(/<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/i) ||
        html.match(/https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*telesco\.pe(?:\\\/|\/)file(?:\\\/|\/)[^"'\s<>\\]+/i) ||
        html.match(/https?:(?:\\\/\\\/|\/\/)[a-zA-Z0-9.-]*(?:cdn-telegram\.org|telegram-cdn\.org)(?:\\\/|\/)[^"'\s<>\\]+\.(?:mp4|m4v)[^"'\s<>\\]*/i);
      const rawCandidate = (videoMatch?.[1] || videoMatch?.[0] || '')
        .replace(/\\\//g, '/')
        .replace(/&amp;/g, '&')
        .trim();
      if (rawCandidate && /^https:\/\//i.test(rawCandidate)) {
        return `/api/okru-proxy?url=${encodeURIComponent(rawCandidate)}&ref=${encodeURIComponent('https://t.me/')}`;
      }
    } catch {
      // try next proxy
    }
  }
  return null;
}

export function getCachedTelegramVaultStream(rawUrl: string): string | null {
  const key = (rawUrl || '').trim();
  if (!key) return null;
  return telegramVaultResolvedCache.get(key) || resolveTelegramVaultStreamSync(key);
}

export async function resolveTelegramVaultStream(rawUrl: string): Promise<string | null> {
  const key = (rawUrl || '').trim();
  if (!key) return null;
  const cached = getCachedTelegramVaultStream(key);
  if (cached) {
    const meta = getTelegramVaultMeta(key);
    if (meta.hasChannelFallback && meta.payload?.c && meta.payload?.m) {
      try {
        const probe = await fetch(cached, { method: 'HEAD' });
        if (probe.ok || probe.status === 206) {
          telegramVaultResolvedCache.set(key, cached);
          return cached;
        }
        const clientCdn = await resolveTelescopeCdnUrlClientFallback(meta.payload.c, meta.payload.m);
        if (clientCdn) {
          telegramVaultResolvedCache.set(key, clientCdn);
          return clientCdn;
        }
      } catch {
        // continue using cached URL
      }
    }
    telegramVaultResolvedCache.set(key, cached);
    return cached;
  }
  return null;
}

export function isVaultSealedUrl(rawUrl?: string): boolean {
  return Boolean(rawUrl && rawUrl.trim().startsWith('afp_vault://'));
}

export function isDeadExternalAudioUrl(rawUrl?: string): boolean {
  if (!rawUrl) return true;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/api/okru-proxy') || trimmed.startsWith('afp_vault://')) return false;
  return !/^https?:\/\//i.test(trimmed);
}

export function buildProxiedMediaUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/okru-proxy')) return trimmed;
  if (trimmed.startsWith('afp_vault://')) {
    return `/api/okru-proxy?vault=${encodeURIComponent(trimmed)}`;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const proxyHosts = [
      'catbox.moe',
      'huggingface.co',
      'hf.co',
      'cdn-lfs.huggingface.co',
      'cdn-lfs-us-1.huggingface.co',
      'raw.githubusercontent.com',
      'github.com',
      'objects.githubusercontent.com',
      'drive.google.com',
      'googleusercontent.com',
      'archive.org',
    ];
    if (proxyHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return `/api/okru-proxy?url=${encodeURIComponent(trimmed)}&ref=${encodeURIComponent(`${parsed.origin}/`)}`;
    }
  } catch {
    // ignore malformed URL
  }
  return trimmed;
}

export function isExtractorAudioUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (isTelegramVaultStreamUrl(trimmed)) {
    return true;
  }
  if (/(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru)\/(?:video|videoembed|live)/i.test(trimmed)) {
    return true;
  }
  const arch = parseArchiveOrgAudioCandidate(trimmed);
  if (arch && !arch.hasDirectMediaFile) {
    return true;
  }
  return false;
}

export function getCachedExternalAudioResolution(
  rawAudioUrl?: string
): { src: string; isHls: boolean } | null {
  const trimmed = (rawAudioUrl || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('afp_vault://')) {
    return { src: `/api/okru-proxy?vault=${encodeURIComponent(trimmed)}`, isHls: false };
  }

  if (trimmed.startsWith('/api/okru-proxy') || /\/api\/okru-proxy\?(?:.*&)?(?:vcode|tg_file_id|url|vault|st)=/i.test(trimmed)) {
    return { src: trimmed, isHls: false };
  }

  if (isTelegramVaultStreamUrl(trimmed)) {
    const tgResolved = getCachedTelegramVaultStream(trimmed);
    if (tgResolved) return { src: tgResolved, isHls: false };
    return null;
  }

  if (/(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru)\/(?:video|videoembed|live)/i.test(trimmed)) {
    const cached = getCachedOkRuOrVkNativeStream(trimmed);
    if (cached && cached.ok && (cached.streams.length > 0 || cached.proxiedHlsUrl)) {
      const sortedLow = [...cached.streams].sort((a, b) => (a.height || 9999) - (b.height || 9999));
      const src = sortedLow[0]?.proxiedUrl || cached.proxiedHlsUrl || '';
      if (src) {
        return { src, isHls: !sortedLow[0]?.proxiedUrl && Boolean(cached.proxiedHlsUrl) };
      }
    }
    return null;
  }

  const arch = parseArchiveOrgAudioCandidate(trimmed);
  if (arch && !arch.hasDirectMediaFile) {
    const mem = archiveOrgAudioCache.get(decodeURIComponent(arch.id));
    if (mem) return { src: mem, isHls: false };
    return null;
  }

  return null;
}

export async function resolveExternalAudioStream(
  rawAudioUrl: string
): Promise<{ ok: boolean; src: string; isHls: boolean; error?: string }> {
  const trimmed = (rawAudioUrl || '').trim();
  if (!trimmed || isDeadExternalAudioUrl(trimmed)) {
    return { ok: false, src: '', isHls: false, error: 'Invalid or unavailable audio URL.' };
  }

  // 0. Telegram Vault (?vcode=AFP_..., ?tg_file_id=..., single-post t.me/<chan>/<id>, or /api/okru-proxy)
  if (trimmed.startsWith('/api/okru-proxy') || /\/api\/okru-proxy\?(?:.*&)?(?:vcode|tg_file_id|url)=/i.test(trimmed)) {
    return { ok: true, src: trimmed, isHls: false };
  }
  if (isTelegramVaultStreamUrl(trimmed)) {
    const resolvedTg = await resolveTelegramVaultStream(trimmed);
    if (resolvedTg) {
      return { ok: true, src: resolvedTg, isHls: false };
    }
    return {
      ok: false,
      src: '',
      isHls: false,
      error: 'Could not decode Telegram Vault audio link.',
    };
  }

  // 1. OK.ru / VK Video Extractor (pick lowest-bandwidth progressive MP4 or proxied HLS)
  if (/(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru)\/(?:video|videoembed|live)/i.test(trimmed)) {
    const res = await resolveOkRuOrVkNativeStream(trimmed, false);
    if (res.ok && (res.streams.length > 0 || res.proxiedHlsUrl)) {
      const sortedLow = [...res.streams].sort((a, b) => (a.height || 9999) - (b.height || 9999));
      const src = sortedLow[0]?.proxiedUrl || res.proxiedHlsUrl || '';
      if (src) {
        return {
          ok: true,
          src,
          isHls: !sortedLow[0]?.proxiedUrl && Boolean(res.proxiedHlsUrl),
        };
      }
    }
    return {
      ok: false,
      src: '',
      isHls: false,
      error: res.error || 'Could not extract OK.ru/VK audio stream.',
    };
  }

  // 2. Archive.org Item Page / Embed Extractor (prefer .mp3/.m4a/.aac/.ogg/.opus/.wav, fallback .mp4/.m4v/.mkv/.webm)
  const arch = parseArchiveOrgAudioCandidate(trimmed);
  if (arch) {
    if (arch.hasDirectMediaFile) {
      const direct = normalizeUniversalAssetUrl(trimmed);
      return {
        ok: Boolean(direct),
        src: direct,
        isHls: /\.m3u8(\?|$)/i.test(direct),
      };
    }
    const resolvedArchive = await resolveArchiveOrgAudioStream(arch.id);
    if (resolvedArchive) {
      return { ok: true, src: resolvedArchive, isHls: false };
    }
    return {
      ok: false,
      src: '',
      isHls: false,
      error: 'No playable audio or MP4 file found in Archive.org item metadata.',
    };
  }

  // 3. Direct .mp3 / .m4a / .wav / .mp4 / .m3u8 URL (Google Drive always routed through /api/okru-proxy for redirect/CORP safety)
  const normalized = normalizeUniversalAssetUrl(trimmed);
  const finalSrc = /drive\.google\.com|googleusercontent\.com/i.test(normalized)
    ? buildProxiedMediaUrl(normalized)
    : normalized;
  return {
    ok: Boolean(finalSrc),
    src: finalSrc,
    isHls: /\.m3u8(\?|$)/i.test(normalized),
  };
}

export function sanitizeExternalAudioUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed || isDeadExternalAudioUrl(trimmed)) {
    return undefined;
  }
  if (isExtractorAudioUrl(trimmed)) {
    return trimmed;
  }
  const normalized = normalizeUniversalAssetUrl(trimmed);
  if (!normalized || isDeadExternalAudioUrl(normalized)) {
    return undefined;
  }
  return normalized;
}

export function resolveUniversalVideoSource(rawUrl: string, mirrorIndex = 0): UniversalResolvedVideo {
  let rawInput = String(rawUrl || '').trim();
  if (/<\s*iframe\b/i.test(rawInput)) {
    const srcMatch = rawInput.match(/<\s*iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>]+))/i);
    const extracted = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '')
      .replace(/&amp;/gi, '&')
      .trim();
    if (/^\/\//.test(extracted)) {
      rawInput = `https:${extracted}`;
    } else if (/^https?:\/\//i.test(extracted)) {
      rawInput = extracted;
    }
  }
  let trimmed = unwrapGoogleRedirectUrl(rawInput);
  if (/(?:huggingface\.co|hf\.co)/i.test(trimmed) && /\/blob\//i.test(trimmed)) {
    trimmed = trimmed.replace(/\/blob\//i, '/resolve/');
  }

  // Convert GitHub /blob/ to raw.githubusercontent.com
  const ghBlobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlobMatch) {
    trimmed = `https://raw.githubusercontent.com/${ghBlobMatch[1]}/${ghBlobMatch[2]}/${ghBlobMatch[3]}`;
  }

  // hdplay4u.net partner embeds -> external iframe embed inside AsiaFlix Prime cinema frame
  if (/^https?:\/\/(?:[\w-]+\.)?hdplay4u\.net\b/i.test(trimmed)) {
    return {
      type: 'iframe',
      src: trimmed,
      mirrors: [{ label: '🇮🇳 HD Stream Server', url: trimmed }],
      isDirectVideo: false,
      isExternalEmbed: true,
    };
  }

  // Sealed afp_vault:// references -> unwrap strictly server-side via /api/okru-stream
  if (trimmed.startsWith('afp_vault://')) {
    return {
      type: 'video',
      src: '',
      mirrors: [],
      isDirectVideo: true,
      isExternalEmbed: false,
      asyncProvider: { provider: 'okru', id: trimmed, rawUrl: trimmed },
    };
  }

  // Already-proxied /api/okru-proxy streams -> native HTML5 <video> immediately
  if (trimmed.startsWith('/api/okru-proxy') || /\/api\/okru-proxy\?(?:.*&)?(?:vcode|tg_file_id|url|vault|st)=/i.test(trimmed)) {
    return { type: 'video', src: trimmed, mirrors: [], isDirectVideo: true, isExternalEmbed: false };
  }

  // Telegram Code-Word Vault (?vcode=AFP_...), ?tg_file_id=..., or single-post t.me/<chan>/<id> -> native <video> via proxy
  if (isTelegramVaultStreamUrl(trimmed)) {
    const vcode = extractVcodeToken(trimmed);
    const tgIdMatch = trimmed.match(/[?&]tg_file_id=([A-Za-z0-9_-]{10,220})/i);
    const singlePost = extractSinglePostTelegramLink(trimmed);
    const id = vcode || tgIdMatch?.[1] || (singlePost ? `${singlePost.channel}/${singlePost.msgId}` : trimmed);
    return {
      type: 'video',
      src: '',
      mirrors: [],
      isDirectVideo: true,
      isExternalEmbed: false,
      asyncProvider: { provider: 'telegram', id, rawUrl: trimmed },
    };
  }

  // Archive.org -> ALWAYS resolve to native HTML5 <video> stream (NEVER archive.org/embed/ iframe)
  const archiveMatch = trimmed.match(
    /^https?:\/\/(?:[\w-]+\.)?archive\.org\/(?:details|embed|download|stream)\/([^/?#]+)(\/[^?#]+)?/i
  );
  if (archiveMatch) {
    const id = archiveMatch[1];
    const filePart = archiveMatch[2] || '';
    const hasDirectVideoFile =
      Boolean(filePart && filePart !== '/') &&
      /\.(mp4|m4v|m3u8|webm|ogg|mkv|mov)$/i.test(filePart.split(/[?#]/)[0]);
    if (hasDirectVideoFile) {
      const directDownloadUrl = `https://archive.org/download/${id}${filePart}`;
      return {
        type: 'video',
        src: directDownloadUrl,
        mirrors: [],
        isDirectVideo: true,
        isExternalEmbed: false,
      };
    }
    return {
      type: 'video',
      src: '',
      mirrors: [],
      isDirectVideo: true,
      isExternalEmbed: false,
      asyncProvider: { provider: 'archive', id, rawUrl: trimmed },
    };
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return { type: 'iframe', src: 'about:blank', mirrors: [], isDirectVideo: false, isExternalEmbed: true };
  }

  // 1. CLOUD HOST EMBED RULES ALWAYS RUN FIRST (before extension checks, e.g. streamtape slugs ending in .mp4)

  // Streamwish (streamwish.*, wishfast.*, awish.*, flaswish.*, embedwish.*)
  const streamwishMatch = trimmed.match(
    /(?:streamwish\.\w+|wishfast\.\w+|awish\.\w+|flaswish\.\w+|embedwish\.\w+)\/(?:f|e|d)?\/?([a-zA-Z0-9_-]+)/i
  );
  if (streamwishMatch) {
    const id = streamwishMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 Server 1 (Streamwish)', url: `https://streamwish.to/e/${id}` },
      { label: '⚡ Server 2 (Wishfast)', url: `https://wishfast.top/e/${id}` },
      { label: '🛡️ Server 3 (Awish)', url: `https://awish.pro/e/${id}` },
    ];
    return { type: 'iframe', src: mirrors[mirrorIndex]?.url || mirrors[0].url, mirrors };
  }

  // Vidhide (vidhide.*, dhtpre.*, peytonepre.*, callistanise.*)
  const vidhideMatch = trimmed.match(
    /(?:vidhide\w*\.\w+|dhtpre\.com|peytonepre\.com|callistanise\.com)\/(?:v|e|f|d)?\/?([a-zA-Z0-9_-]+)/i
  );
  if (vidhideMatch) {
    const id = vidhideMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 Server 1 (Vidhide)', url: `https://vidhidevip.com/v/${id}` },
      { label: '⚡ Server 2 (Fast Cloud)', url: `https://dhtpre.com/v/${id}` },
      { label: '🛡️ Server 3 (Mirror)', url: `https://peytonepre.com/v/${id}` },
    ];
    return { type: 'iframe', src: mirrors[mirrorIndex]?.url || mirrors[0].url, mirrors };
  }

  // Streamtape (streamtape.*, strtape.cloud, strcloud.in, shavetape.cash)
  const streamtapeMatch = trimmed.match(
    /(?:streamtape\.\w+|strtape\.cloud|strcloud\.in|shavetape\.cash)\/(?:v|e)\/([a-zA-Z0-9_-]+)/i
  );
  if (streamtapeMatch) {
    const id = streamtapeMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 Server 1 (India No-VPN)', url: `https://strcloud.in/e/${id}/` },
      { label: '⚡ Server 2 (Fast Cloud)', url: `https://strtape.cloud/e/${id}/` },
      { label: '🛡️ Server 3 (Mirror)', url: `https://shavetape.cash/e/${id}/` },
      { label: '🌐 Server 4 (Global)', url: `https://streamtape.com/e/${id}/` },
    ];
    return { type: 'iframe', src: mirrors[mirrorIndex]?.url || mirrors[0].url, mirrors };
  }

  // Doodstream (dood.*, ds2play.com, d000d.com)
  const doodMatch = trimmed.match(/(?:dood\w*\.\w+|ds2play\.com|d000d\.com)\/(?:d|e)\/([a-zA-Z0-9_-]+)/i);
  if (doodMatch) {
    const id = doodMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 Server 1 (India No-VPN)', url: `https://d000d.com/e/${id}` },
      { label: '⚡ Server 2 (Fast Cloud)', url: `https://ds2play.com/e/${id}` },
      { label: '🛡️ Server 3 (Mirror)', url: `https://dood.wf/e/${id}` },
    ];
    return { type: 'iframe', src: mirrors[mirrorIndex]?.url || mirrors[0].url, mirrors };
  }

  // Filemoon (filemoon.sx, filemoon.in, filemoon.to, etc.)
  const filemoonMatch = trimmed.match(/(?:filemoon\.\w+)\/(?:d|e)\/([a-zA-Z0-9_-]+)/i);
  if (filemoonMatch) {
    const id = filemoonMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 Server 1 (India No-VPN)', url: `https://filemoon.in/e/${id}` },
      { label: '⚡ Server 2 (Fast Cloud)', url: `https://filemoon.sx/e/${id}` },
      { label: '🛡️ Server 3 (Mirror)', url: `https://filemoon.to/e/${id}` },
    ];
    return { type: 'iframe', src: mirrors[mirrorIndex]?.url || mirrors[0].url, mirrors };
  }

  // Prime Embed Server -> Strict HTTPS + /e/<video_id> embed validator (no third-party branding in UI)
  const voeParsed = parseVoeEmbedUrl(trimmed);
  if (voeParsed) {
    if (!voeParsed.valid || !voeParsed.embedUrl) {
      return {
        type: 'iframe',
        src: '',
        provider: 'voe',
        mirrors: [],
        errorMessage: voeParsed.errorMessage || 'Invalid Prime Server embed link.',
        isDirectVideo: false,
        isExternalEmbed: true,
      };
    }
    return {
      type: 'iframe',
      src: voeParsed.embedUrl,
      provider: 'voe',
      mirrors: [{ label: '🇮🇳 Prime HD Server', url: voeParsed.embedUrl }],
      isDirectVideo: false,
      isExternalEmbed: true,
    };
  }

  // Mixdrop (mixdrop.co, mixdrop.to, mixdrop.ag)
  const mixdropMatch = trimmed.match(/mixdrop\.\w+\/(?:f|e)\/([a-zA-Z0-9_-]+)/i);
  if (mixdropMatch) {
    const src = `https://mixdrop.ag/e/${mixdropMatch[1]}`;
    return { type: 'iframe', src, mirrors: [{ label: '🇮🇳 Main HD Server', url: src }] };
  }

  // Direct partner embed player
  if (/playdrive\.vip\//i.test(trimmed)) {
    return {
      type: 'iframe',
      src: trimmed,
      mirrors: [],
    };
  }

  // LinkPlay direct stream (/download/ or ?mode=stream) vs LinkPlay embed page
  if (/linkplay\.in\//i.test(trimmed)) {
    if (/\/download\//i.test(trimmed) || /[?&]mode=stream/i.test(trimmed)) {
      return {
        type: 'video',
        src: trimmed,
        mirrors: [{ label: '⚡ Direct HD Stream', url: trimmed }],
        provider: 'direct',
        isDirectVideo: true,
        isExternalEmbed: false,
      };
    }
    return {
      type: 'iframe',
      src: trimmed,
      mirrors: [{ label: '🇮🇳 Main HD Server', url: trimmed }],
      provider: 'iframe',
      isDirectVideo: false,
      isExternalEmbed: true,
    };
  }

  // TeraboxDL web player -> clean iframe
  if (/player\.teraboxdl\.site\//i.test(trimmed)) {
    return {
      type: 'iframe',
      src: trimmed,
      mirrors: [{ label: '🇮🇳 Main HD Server', url: trimmed }],
      provider: 'iframe',
      isDirectVideo: false,
      isExternalEmbed: true,
    };
  }

  // PixelDrain (pixeldrain.com / .net / .dev / .eu / cdn.pixeldrain.eu.cc) -> India-safe pixeldrain.net mirror + pd-stream backup
  const pixelDrainMatch = trimmed.match(
    /^https?:\/\/(?:[a-z0-9-]+\.)?pixeldrain\.(?:com|net|dev|eu(?:\.cc)?)\/(u|d|l|api\/file)\/([a-zA-Z0-9_-]{4,})(?:[/?#]|$)/i
  );
  if (pixelDrainMatch) {
    const kind = pixelDrainMatch[1].toLowerCase();
    const fileId = pixelDrainMatch[2];
    const isList = kind === 'l';
    const netUrl = isList ? `https://pixeldrain.net/l/${fileId}` : `https://pixeldrain.net/u/${fileId}`;
    const mirrors: UniversalMirrorOption[] = [
      { label: '🇮🇳 India Mirror (PixelDrain Net)', url: netUrl },
    ];
    if (!isList) {
      mirrors.push({
        label: '⚡ India Proxy Stream',
        url: `/api/pd-stream?url=${encodeURIComponent(`https://pixeldrain.net/api/file/${fileId}`)}`,
      });
    }
    return {
      type: 'iframe',
      src: netUrl,
      mirrors,
      provider: 'iframe',
      isDirectVideo: false,
      isExternalEmbed: true,
    };
  }

  // Abyss / Hydrax (abyss.to, abysscdn.com)
  if (/(?:abyss\.to|abysscdn\.com)\//i.test(trimmed)) {
    return { type: 'iframe', src: trimmed, mirrors: [{ label: '🇮🇳 Main HD Server', url: trimmed }] };
  }

  // Google Drive share link -> /preview
  const gdriveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (gdriveMatch) {
    const id = gdriveMatch[1];
    const mirrors: UniversalMirrorOption[] = [
      { label: '☁️ Google Drive HD', url: `https://drive.google.com/file/d/${id}/preview` },
    ];
    return { type: 'iframe', src: mirrors[0].url, mirrors };
  }

  // OneDrive / 1drv.ms
  if (/onedrive\.live\.com/i.test(trimmed)) {
    const embedUrl = trimmed.includes('/embed')
      ? trimmed
      : trimmed.replace(/\/view\.aspx/i, '/embed').replace(/\bdownload=1\b/i, 'embed=1');
    return {
      type: 'iframe',
      src: embedUrl,
      mirrors: [{ label: '☁️ OneDrive HD', url: embedUrl }],
    };
  }
  if (/1drv\.ms\//i.test(trimmed)) {
    return {
      type: 'iframe',
      src: trimmed,
      mirrors: [{ label: '☁️ OneDrive Link', url: trimmed }],
    };
  }

  // OK.ru link -> Native HTML5 Video Extractor via /api/okru-stream + /api/okru-proxy
  const okMatch = trimmed.match(/(?:ok\.ru|odnoklassniki\.ru)\/(?:video|videoembed|live)\/(\d+)/i);
  if (okMatch) {
    return {
      type: 'video',
      src: '',
      mirrors: [],
      asyncProvider: { provider: 'okru', id: okMatch[1], rawUrl: trimmed },
    };
  }

  // VK Video link -> Native HTML5 Video Extractor via /api/okru-stream + /api/okru-proxy
  const vkMatch = trimmed.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+_\d+)/i);
  if (vkMatch) {
    return {
      type: 'video',
      src: '',
      mirrors: [],
      asyncProvider: { provider: 'vk', id: vkMatch[1], rawUrl: trimmed },
    };
  }

  // Mega.nz link -> /embed/
  const megaMatch = trimmed.match(/mega\.nz\/file\/([^#]+)#(.+)/i);
  if (megaMatch) {
    const src = `https://mega.nz/embed/${megaMatch[1]}#${megaMatch[2]}`;
    return { type: 'iframe', src, mirrors: [{ label: '🇮🇳 Main HD Server', url: src }] };
  }

  // YouTube link -> privacy-enhanced youtube-nocookie.com/embed/
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]+)/i
  );
  if (ytMatch) {
    const src = `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0`;
    return { type: 'iframe', src, mirrors: [{ label: '🇮🇳 Main HD Server', url: src }] };
  }

  // Dailymotion link -> /embed/video/
  const dmMatch = trimmed.match(/dailymotion\.com\/video\/([a-zA-Z0-9]+)/i);
  if (dmMatch) {
    const src = `https://www.dailymotion.com/embed/video/${dmMatch[1]}?autoplay=1`;
    return { type: 'iframe', src, mirrors: [{ label: '🇮🇳 Main HD Server', url: src }], isDirectVideo: false, isExternalEmbed: false };
  }

  // Vimeo -> clean DNT player iframe
  const vimeoMatch = trimmed.match(
    /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:(?:channels\/[^/]+|groups\/[^/]+\/videos|video)\/)?(\d+)(?:\/([a-zA-Z0-9]+))?/i
  );
  if (vimeoMatch) {
    const vimeoId = vimeoMatch[1];
    let hHash = vimeoMatch[2] || '';
    if (!hHash) {
      try {
        hHash = new URL(trimmed).searchParams.get('h') || '';
      } catch {
        hHash = '';
      }
    }
    const hParam = hHash ? `h=${encodeURIComponent(hHash)}&` : '';
    const src = `https://player.vimeo.com/video/${vimeoId}?${hParam}dnt=1&title=0&byline=0&portrait=0&autoplay=1`;
    return {
      type: 'iframe',
      src,
      mirrors: [{ label: '🎬 Main HD Server (Vimeo)', url: src }],
      isDirectVideo: false,
      isExternalEmbed: false,
    };
  }

  // 2. Direct media streams (Archive.org, Telegram File-to-Stream Workers, GitHub Raw, jsDelivr, Cloudflare R2, Hugging Face, Backblaze B2, MP4/M3U8/MKV/WEBM/MP3)
  const lowerUrl = trimmed.toLowerCase();
  const pathWithoutQuery = trimmed.split(/[?#]/)[0].toLowerCase();
  if (
    /\.(mp4|m3u8|webm|ogg|mkv|mov|mp3|m4a|wav|aac)$/i.test(pathWithoutQuery) ||
    ((lowerUrl.includes('huggingface.co') || lowerUrl.includes('hf.co')) && lowerUrl.includes('/resolve/')) ||
    (lowerUrl.includes('archive.org') && lowerUrl.includes('/download/')) ||
    lowerUrl.includes('raw.githubusercontent.com') ||
    lowerUrl.includes('cdn.jsdelivr.net') ||
    lowerUrl.includes('r2.dev') ||
    lowerUrl.includes('r2.cloudflarestorage.com') ||
    lowerUrl.includes('workers.dev') ||
    lowerUrl.includes('backblazeb2.com') ||
    lowerUrl.includes('b2cdn.com')
  ) {
    return { type: 'video', src: trimmed, mirrors: [], isDirectVideo: true, isExternalEmbed: false };
  }

  // Odysee -> clean responsive $/embed/ iframe
  const odyseeMatch = trimmed.match(
    /^https?:\/\/(?:www\.)?odysee\.com\/(?!\$\/(?:download|api)\b)(?:\$\/embed\/)?([^?#]+)/i
  );
  if (odyseeMatch) {
    const cleanPath = odyseeMatch[1].replace(/^\/+/, '');
    const src = `https://odysee.com/$/embed/${cleanPath}`;
    return {
      type: 'iframe',
      src,
      mirrors: [{ label: '🎬 Main HD Server (Odysee)', url: src }],
      isDirectVideo: false,
      isExternalEmbed: false,
    };
  }

  // PeerTube instances (checked after direct media extensions/CDNs, before generic /watch/ catch-all) -> /videos/embed/<id>
  const peertubeMatch = trimmed.match(
    /^(https?:\/\/[^/?#]+)\/(?:w|videos\/watch|videos\/embed)\/([a-zA-Z0-9_-]{6,64})(?:[/?#]|$)/i
  );
  if (peertubeMatch) {
    const origin = peertubeMatch[1];
    const videoId = peertubeMatch[2];
    const src = `${origin}/videos/embed/${videoId}?autoplay=1&title=0&warningTitle=0`;
    return {
      type: 'iframe',
      src,
      mirrors: [{ label: '🎬 Main HD Server (PeerTube)', url: src }],
      isDirectVideo: false,
      isExternalEmbed: false,
    };
  }

  // Generic direct-stream path conventions (/direct/, /stream/, /dl/, /watch/)
  if (/\/(?:direct|stream|dl|watch)\//i.test(lowerUrl)) {
    return { type: 'video', src: trimmed, mirrors: [], isDirectVideo: true, isExternalEmbed: false };
  }

  // 3. Fallback custom embed iframe
  return {
    type: 'iframe',
    src: trimmed,
    mirrors: [{ label: '🇮🇳 Main HD Server', url: trimmed }],
    isDirectVideo: false,
    isExternalEmbed: true,
  };
}

export const ADMIN_SUBTITLES_STORAGE_KEY = 'asiaflix_admin_subtitles';

export interface AdminSubtitleEntry {
  code: string;
  label: string;
  langTag: string;
  url: string;
  epNum: number | 'all';
}

export function normalizeSubtitleUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return normalizeUniversalAssetUrl(trimmed);
}

export function getAdminSubtitleOverrides(): Record<string, AdminSubtitleEntry[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ADMIN_SUBTITLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAdminSubtitleOverrides(map: Record<string, AdminSubtitleEntry[]>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ADMIN_SUBTITLES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function parseTimestampToken(token: string): number | null {
  const clean = token.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const h = parseFloat(parts[0]);
    const m = parseFloat(parts[1]);
    const s = parseFloat(parts[2]);
    if (!Number.isNaN(h) && !Number.isNaN(m) && !Number.isNaN(s)) {
      return h * 3600 + m * 60 + s;
    }
  } else if (parts.length === 2) {
    const m = parseFloat(parts[0]);
    const s = parseFloat(parts[1]);
    if (!Number.isNaN(m) && !Number.isNaN(s)) {
      return m * 60 + s;
    }
  }
  return null;
}

export function parseSrtOrVttContent(rawText: string): SubtitleCue[] {
  if (!rawText) return [];
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Strip markdown code-fence wrappers common in .md.srt files
    .replace(/^[ \t]*```[a-zA-Z0-9_-]*[ \t]*$/gm, '')
    .replace(/^[ \t]*~~~[a-zA-Z0-9_-]*[ \t]*$/gm, '')
    // Strip leading markdown blockquotes if any
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .trim();

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    if (/^WEBVTT/i.test(lines[0]) || /^NOTE\b/i.test(lines[0]) || /^STYLE\b/i.test(lines[0])) {
      continue;
    }

    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx < 0) continue;

    const timeMatch = lines[timeLineIdx].match(
      /(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/
    );
    if (!timeMatch) continue;

    const start = parseTimestampToken(timeMatch[1]);
    const end = parseTimestampToken(timeMatch[2]);
    if (start === null || end === null) continue;

    const textLines = lines
      .slice(timeLineIdx + 1)
      .join('\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/<\/?[^>]+(>|$)/g, '')
      .replace(/`+/g, '')
      .trim();

    if (textLines) {
      cues.push({ id: cues.length + 1, start, end, text: textLines });
    }
  }

  return cues
    .sort((a, b) => a.start - b.start)
    .map((cue, idx) => ({ ...cue, id: idx + 1 }));
}

export interface SubtitleLanguageDefinition {
  code: string;
  shortPrefix: string;
  englishName: string;
  nativeName?: string;
  label: string;
  langTag: string;
  gtxCode: string;
  aliases: string[];
  isIndian?: boolean;
  useGeminiDialect?: boolean;
}

const RAW_SUBTITLE_LANGUAGE_CATALOG: SubtitleLanguageDefinition[] = [
  // --- 52 Indian & South Asian Languages & Dialects ---
  { code: 'anp', shortPrefix: 'Anp', englishName: 'Angika', nativeName: 'अंगिका', label: '🇮🇳 Angika (अंगिका)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['anp', 'angika'], isIndian: true, useGeminiDialect: true },
  { code: 'as', shortPrefix: 'Asm', englishName: 'Assamese', nativeName: 'অসমীয়া', label: '🇮🇳 Assamese (অসমীয়া)', langTag: 'as-IN', gtxCode: 'as', aliases: ['as', 'asm', 'assamese', 'axomiya'], isIndian: true },
  { code: 'awa', shortPrefix: 'Awa', englishName: 'Awadhi', nativeName: 'अवधी', label: '🇮🇳 Awadhi (अवधी)', langTag: 'hi-IN', gtxCode: 'awa', aliases: ['awa', 'awadhi', 'avadhi'], isIndian: true, useGeminiDialect: true },
  { code: 'bfy', shortPrefix: 'Bfy', englishName: 'Bagheli', nativeName: 'बघेली', label: '🇮🇳 Bagheli (बघेली)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['bfy', 'bagheli', 'baghelkhandi'], isIndian: true, useGeminiDialect: true },
  { code: 'bjk', shortPrefix: 'Bjk', englishName: 'Bajjika', nativeName: 'बज्जिका', label: '🇮🇳 Bajjika (बज्जिका)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['bjk', 'bajjika'], isIndian: true, useGeminiDialect: true },
  { code: 'bn', shortPrefix: 'Ben', englishName: 'Bengali', nativeName: 'বাংলা', label: '🇮🇳 Bengali (বাংলা)', langTag: 'bn-IN', gtxCode: 'bn', aliases: ['ben', 'bn', 'bengali', 'bangla'], isIndian: true },
  { code: 'bho', shortPrefix: 'Bho', englishName: 'Bhojpuri', nativeName: 'भोजपुरी', label: '🇮🇳 Bhojpuri (भोजपुरी)', langTag: 'bho-IN', gtxCode: 'bho', aliases: ['bho', 'bhojpuri'], isIndian: true, useGeminiDialect: true },
  { code: 'brx', shortPrefix: 'Brx', englishName: 'Bodo', nativeName: 'बड़ो', label: '🇮🇳 Bodo (बड़ो)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['brx', 'bodo', 'boro'], isIndian: true, useGeminiDialect: true },
  { code: 'bns', shortPrefix: 'Bns', englishName: 'Bundeli', nativeName: 'बुंदेली', label: '🇮🇳 Bundeli (बुंदेली)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['bns', 'bundeli', 'bundelkhandi'], isIndian: true, useGeminiDialect: true },
  { code: 'hne', shortPrefix: 'Hne', englishName: 'Chhattisgarhi', nativeName: 'छत्तीसगढ़ी', label: '🇮🇳 Chhattisgarhi (छत्तीसगढ़ी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['hne', 'chhattisgarhi', 'cg'], isIndian: true, useGeminiDialect: true },
  { code: 'doi', shortPrefix: 'Doi', englishName: 'Dogri', nativeName: 'डोगरी', label: '🇮🇳 Dogri (डोगरी)', langTag: 'hi-IN', gtxCode: 'doi', aliases: ['doi', 'dogri'], isIndian: true, useGeminiDialect: true },
  { code: 'en-IN', shortPrefix: 'EnI', englishName: 'English (India)', nativeName: 'Indian English', label: '🇮🇳 English (India)', langTag: 'en-IN', gtxCode: 'en', aliases: ['en-in', 'enin', 'indianenglish', 'eng-in'], isIndian: true },
  { code: 'gbm', shortPrefix: 'Gbm', englishName: 'Garhwali', nativeName: 'गढ़वाली', label: '🇮🇳 Garhwali (गढ़वाली)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['gbm', 'garhwali'], isIndian: true, useGeminiDialect: true },
  { code: 'gon', shortPrefix: 'Gon', englishName: 'Gondi', nativeName: 'गोंडी', label: '🇮🇳 Gondi (गोंडी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['gon', 'gondi'], isIndian: true, useGeminiDialect: true },
  { code: 'gu', shortPrefix: 'Guj', englishName: 'Gujarati', nativeName: 'ગુજરાતી', label: '🇮🇳 Gujarati (ગુજરાતી)', langTag: 'gu-IN', gtxCode: 'gu', aliases: ['guj', 'gu', 'gujarati'], isIndian: true },
  { code: 'bgc', shortPrefix: 'Bgc', englishName: 'Haryanvi', nativeName: 'हरियाणवी', label: '🇮🇳 Haryanvi (हरियाणवी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['bgc', 'haryanvi', 'hariyanvi'], isIndian: true, useGeminiDialect: true },
  { code: 'hi', shortPrefix: 'Hin', englishName: 'Hindi', nativeName: 'हिन्दी', label: '🇮🇳 Hindi (हिन्दी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['hin', 'hi', 'hindi', 'sub', 'srt', 'cc'], isIndian: true },
  { code: 'hinglish', shortPrefix: 'Hng', englishName: 'Hinglish', nativeName: 'Hindi + English Mix', label: '🇮🇳 Hinglish (Natural Hindi + English)', langTag: 'hi-IN', gtxCode: 'hinglish', aliases: ['hinglish', 'hng'], isIndian: true },
  { code: 'hoc', shortPrefix: 'Hoc', englishName: 'Ho', nativeName: 'हो', label: '🇮🇳 Ho (हो)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['hoc', 'ho'], isIndian: true, useGeminiDialect: true },
  { code: 'xnr', shortPrefix: 'Xnr', englishName: 'Kangri', nativeName: 'कांगड़ी', label: '🇮🇳 Kangri (कांगड़ी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['xnr', 'kangri'], isIndian: true, useGeminiDialect: true },
  { code: 'kn', shortPrefix: 'Kan', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', label: '🇮🇳 Kannada (ಕನ್ನಡ)', langTag: 'kn-IN', gtxCode: 'kn', aliases: ['kn', 'kan', 'kannada'], isIndian: true },
  { code: 'ks', shortPrefix: 'Kas', englishName: 'Kashmiri', nativeName: 'کٲشُر / कश्मीरी', label: '🇮🇳 Kashmiri (کٲشُر)', langTag: 'ur-IN', gtxCode: 'hi', aliases: ['ks', 'kas', 'kashmiri'], isIndian: true, useGeminiDialect: true },
  { code: 'kha', shortPrefix: 'Kha', englishName: 'Khasi', nativeName: 'Ka Ktien Khasi', label: '🇮🇳 Khasi (Ka Ktien Khasi)', langTag: 'en-IN', gtxCode: 'en', aliases: ['kha', 'khasi'], isIndian: true, useGeminiDialect: true },
  { code: 'trp', shortPrefix: 'Trp', englishName: 'Kokborok', nativeName: 'কোকবোরোক', label: '🇮🇳 Kokborok (Tripuri)', langTag: 'bn-IN', gtxCode: 'bn', aliases: ['trp', 'kokborok', 'tripuri'], isIndian: true, useGeminiDialect: true },
  { code: 'gom', shortPrefix: 'Gom', englishName: 'Konkani', nativeName: 'कोंकणी', label: '🇮🇳 Konkani (कोंकणी)', langTag: 'mr-IN', gtxCode: 'gom', aliases: ['gom', 'kok', 'konkani'], isIndian: true, useGeminiDialect: true },
  { code: 'kfy', shortPrefix: 'Kfy', englishName: 'Kumaoni', nativeName: 'कुमाऊँनी', label: '🇮🇳 Kumaoni (कुमाऊँनी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['kfy', 'kumaoni', 'kumauni'], isIndian: true, useGeminiDialect: true },
  { code: 'kru', shortPrefix: 'Kru', englishName: 'Kurukh', nativeName: 'कुड़ुख़', label: '🇮🇳 Kurukh (Oraon)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['kru', 'kurukh', 'oraon'], isIndian: true, useGeminiDialect: true },
  { code: 'mag', shortPrefix: 'Mag', englishName: 'Magahi', nativeName: 'मगही', label: '🇮🇳 Magahi (मगही)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['mag', 'magahi', 'magadhi'], isIndian: true, useGeminiDialect: true },
  { code: 'mai', shortPrefix: 'Mai', englishName: 'Maithili', nativeName: 'मैथिली', label: '🇮🇳 Maithili (मैथिली)', langTag: 'mai-IN', gtxCode: 'mai', aliases: ['mai', 'maithili'], isIndian: true, useGeminiDialect: true },
  { code: 'ml', shortPrefix: 'Mal', englishName: 'Malayalam', nativeName: 'മലയാളം', label: '🇮🇳 Malayalam (മലയാളം)', langTag: 'ml-IN', gtxCode: 'ml', aliases: ['ml', 'mal', 'malayalam'], isIndian: true },
  { code: 'mr', shortPrefix: 'Mar', englishName: 'Marathi', nativeName: 'मराठी', label: '🇮🇳 Marathi (मराठी)', langTag: 'mr-IN', gtxCode: 'mr', aliases: ['mar', 'mr', 'marathi'], isIndian: true },
  { code: 'mwr', shortPrefix: 'Mwr', englishName: 'Marwadi', nativeName: 'मारवाड़ी', label: '🇮🇳 Marwadi (मारवाड़ी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['mwr', 'marwadi', 'marwari'], isIndian: true, useGeminiDialect: true },
  { code: 'mni-Mtei', shortPrefix: 'Mni', englishName: 'Meiteilon (Manipuri)', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ', label: '🇮🇳 Meiteilon / Manipuri', langTag: 'bn-IN', gtxCode: 'mni-Mtei', aliases: ['mni', 'mni-mtei', 'meitei', 'meiteilon', 'manipuri'], isIndian: true, useGeminiDialect: true },
  { code: 'lus', shortPrefix: 'Lus', englishName: 'Mizo', nativeName: 'Mizo ṭawng', label: '🇮🇳 Mizo (Mizo ṭawng)', langTag: 'en-IN', gtxCode: 'lus', aliases: ['lus', 'mizo', 'lushai'], isIndian: true, useGeminiDialect: true },
  { code: 'unr', shortPrefix: 'Unr', englishName: 'Mundari', nativeName: 'मुंडारी', label: '🇮🇳 Mundari (मुंडारी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['unr', 'mundari'], isIndian: true, useGeminiDialect: true },
  { code: 'sck', shortPrefix: 'Sck', englishName: 'Nagpuri (Sadri)', nativeName: 'नागपुरी', label: '🇮🇳 Nagpuri / Sadri (नागपुरी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['sck', 'nagpuri', 'sadri'], isIndian: true, useGeminiDialect: true },
  { code: 'ne', shortPrefix: 'Nep', englishName: 'Nepali', nativeName: 'नेपाली', label: '🇳🇵 Nepali (नेपाली)', langTag: 'ne-NP', gtxCode: 'ne', aliases: ['nep', 'ne', 'nepali'], isIndian: true },
  { code: 'new', shortPrefix: 'New', englishName: 'Newari (Nepal Bhasa)', nativeName: 'नेपाल भाषा', label: '🇳🇵 Newari / Nepal Bhasa', langTag: 'ne-NP', gtxCode: 'ne', aliases: ['new', 'newari', 'nepalbhasa'], isIndian: true, useGeminiDialect: true },
  { code: 'or', shortPrefix: 'Ori', englishName: 'Odia (Oriya)', nativeName: 'ଓଡ଼ିଆ', label: '🇮🇳 Odia (ଓଡ଼ିଆ)', langTag: 'or-IN', gtxCode: 'or', aliases: ['or', 'ori', 'odia', 'oriya'], isIndian: true },
  { code: 'pah', shortPrefix: 'Pah', englishName: 'Pahari', nativeName: 'पहाड़ी', label: '🇮🇳 Pahari (पहाड़ी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['pah', 'pahari', 'pahadi'], isIndian: true, useGeminiDialect: true },
  { code: 'pa', shortPrefix: 'Pun', englishName: 'Punjabi (Gurmukhi)', nativeName: 'ਪੰਜਾਬੀ', label: '🇮🇳 Punjabi (ਪੰਜਾਬੀ)', langTag: 'pa-IN', gtxCode: 'pa', aliases: ['pun', 'pa', 'pan', 'punjabi', 'gurmukhi'], isIndian: true },
  { code: 'pa-Arab', shortPrefix: 'PaA', englishName: 'Punjabi (Shahmukhi)', nativeName: 'پنجابی', label: '🇵🇰 Punjabi (Shahmukhi)', langTag: 'ur-PK', gtxCode: 'ur', aliases: ['pa-arab', 'shahmukhi', 'punjabi-urdu'], isIndian: true, useGeminiDialect: true },
  { code: 'raj', shortPrefix: 'Raj', englishName: 'Rajasthani', nativeName: 'राजस्थानी', label: '🇮🇳 Rajasthani (राजस्थानी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['raj', 'rajasthani'], isIndian: true, useGeminiDialect: true },
  { code: 'sa', shortPrefix: 'San', englishName: 'Sanskrit', nativeName: 'संस्कृतम्', label: '🇮🇳 Sanskrit (संस्कृतम्)', langTag: 'hi-IN', gtxCode: 'sa', aliases: ['sa', 'san', 'sanskrit'], isIndian: true },
  { code: 'sat', shortPrefix: 'Sat', englishName: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', label: '🇮🇳 Santali (ᱥᱟᱱᱛᱟᱲᱤ)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['sat', 'santali', 'santhali'], isIndian: true, useGeminiDialect: true },
  { code: 'sd', shortPrefix: 'Snd', englishName: 'Sindhi', nativeName: 'سنڌي / सिन्धी', label: '🇮🇳 Sindhi (سنڌي)', langTag: 'ur-PK', gtxCode: 'sd', aliases: ['sd', 'snd', 'sindhi'], isIndian: true },
  { code: 'si', shortPrefix: 'Sin', englishName: 'Sinhala', nativeName: 'සිංහල', label: '🇱🇰 Sinhala (සිංහල)', langTag: 'si-LK', gtxCode: 'si', aliases: ['si', 'sin', 'sinhala', 'sinhalese'], isIndian: true },
  { code: 'ta', shortPrefix: 'Tam', englishName: 'Tamil', nativeName: 'தமிழ்', label: '🇮🇳 Tamil (தமிழ்)', langTag: 'ta-IN', gtxCode: 'ta', aliases: ['tam', 'ta', 'tamil'], isIndian: true },
  { code: 'te', shortPrefix: 'Tel', englishName: 'Telugu', nativeName: 'తెలుగు', label: '🇮🇳 Telugu (తెలుగు)', langTag: 'te-IN', gtxCode: 'te', aliases: ['tel', 'te', 'telugu'], isIndian: true },
  { code: 'tcy', shortPrefix: 'Tcy', englishName: 'Tulu', nativeName: 'ತುಳು', label: '🇮🇳 Tulu (ತುಳು)', langTag: 'kn-IN', gtxCode: 'kn', aliases: ['tcy', 'tulu'], isIndian: true, useGeminiDialect: true },
  { code: 'ur', shortPrefix: 'Urd', englishName: 'Urdu', nativeName: 'اردو', label: '🇵🇰 Urdu (اردو)', langTag: 'ur-PK', gtxCode: 'ur', aliases: ['urd', 'ur', 'urdu'], isIndian: true },
  { code: 'wbr', shortPrefix: 'Wbr', englishName: 'Wagdi', nativeName: 'वागड़ी', label: '🇮🇳 Wagdi (वागड़ी)', langTag: 'hi-IN', gtxCode: 'hi', aliases: ['wbr', 'wagdi'], isIndian: true, useGeminiDialect: true },

  // --- 79 Global Languages ---
  { code: 'af', shortPrefix: 'Afr', englishName: 'Afrikaans', nativeName: 'Afrikaans', label: '🇿🇦 Afrikaans', langTag: 'af-ZA', gtxCode: 'af', aliases: ['af', 'afr', 'afrikaans'] },
  { code: 'sq', shortPrefix: 'Sqi', englishName: 'Albanian', nativeName: 'Shqip', label: '🇦🇱 Albanian (Shqip)', langTag: 'sq-AL', gtxCode: 'sq', aliases: ['sq', 'sqi', 'alb', 'albanian'] },
  { code: 'am', shortPrefix: 'Amh', englishName: 'Amharic', nativeName: 'አማርኛ', label: '🇪🇹 Amharic (አማርኛ)', langTag: 'am-ET', gtxCode: 'am', aliases: ['am', 'amh', 'amharic'] },
  { code: 'ar', shortPrefix: 'Ara', englishName: 'Arabic', nativeName: 'العربية', label: '🇸🇦 Arabic (العربية)', langTag: 'ar-SA', gtxCode: 'ar', aliases: ['ar', 'ara', 'arabic'] },
  { code: 'hy', shortPrefix: 'Hye', englishName: 'Armenian', nativeName: 'Հայերեն', label: '🇦🇲 Armenian (Հայերեն)', langTag: 'hy-AM', gtxCode: 'hy', aliases: ['hy', 'hye', 'arm', 'armenian'] },
  { code: 'az', shortPrefix: 'Aze', englishName: 'Azerbaijani', nativeName: 'Azərbaycan', label: '🇦🇿 Azerbaijani', langTag: 'az-AZ', gtxCode: 'az', aliases: ['az', 'aze', 'azerbaijani', 'azeri'] },
  { code: 'eu', shortPrefix: 'Eus', englishName: 'Basque', nativeName: 'Euskara', label: '🇪🇸 Basque (Euskara)', langTag: 'eu-ES', gtxCode: 'eu', aliases: ['eu', 'eus', 'baq', 'basque'] },
  { code: 'be', shortPrefix: 'Bel', englishName: 'Belarusian', nativeName: 'Беларуская', label: '🇧🇾 Belarusian', langTag: 'be-BY', gtxCode: 'be', aliases: ['be', 'bel', 'belarusian'] },
  { code: 'bs', shortPrefix: 'Bos', englishName: 'Bosnian', nativeName: 'Bosanski', label: '🇧🇦 Bosnian', langTag: 'bs-BA', gtxCode: 'bs', aliases: ['bs', 'bos', 'bosnian'] },
  { code: 'bg', shortPrefix: 'Bul', englishName: 'Bulgarian', nativeName: 'Български', label: '🇧🇬 Bulgarian', langTag: 'bg-BG', gtxCode: 'bg', aliases: ['bg', 'bul', 'bulgarian'] },
  { code: 'my', shortPrefix: 'Mya', englishName: 'Burmese (Myanmar)', nativeName: 'မြန်မာ', label: '🇲🇲 Burmese (မြန်မာ)', langTag: 'my-MM', gtxCode: 'my', aliases: ['my', 'mya', 'bur', 'burmese', 'myanmar'] },
  { code: 'yue', shortPrefix: 'Yue', englishName: 'Cantonese', nativeName: '廣東話', label: '🇭🇰 Cantonese (廣東話)', langTag: 'zh-HK', gtxCode: 'yue', aliases: ['yue', 'cantonese', 'zh-hk'] },
  { code: 'ca', shortPrefix: 'Cat', englishName: 'Catalan', nativeName: 'Català', label: '🇪🇸 Catalan (Català)', langTag: 'ca-ES', gtxCode: 'ca', aliases: ['ca', 'cat', 'catalan'] },
  { code: 'ceb', shortPrefix: 'Ceb', englishName: 'Cebuano', nativeName: 'Binisaya', label: '🇵🇭 Cebuano', langTag: 'fil-PH', gtxCode: 'ceb', aliases: ['ceb', 'cebuano', 'bisaya'] },
  { code: 'zh-CN', shortPrefix: 'Chi', englishName: 'Chinese (Simplified)', nativeName: '简体中文', label: '🇨🇳 Chinese Simplified (简体中文)', langTag: 'zh-CN', gtxCode: 'zh-CN', aliases: ['zh', 'zh-cn', 'chi', 'chinese', 'mandarin', 'simplified'] },
  { code: 'zh-TW', shortPrefix: 'ZhT', englishName: 'Chinese (Traditional)', nativeName: '繁體中文', label: '🇹🇼 Chinese Traditional (繁體中文)', langTag: 'zh-TW', gtxCode: 'zh-TW', aliases: ['zh-tw', 'zht', 'traditional', 'taiwanese'] },
  { code: 'hr', shortPrefix: 'Hrv', englishName: 'Croatian', nativeName: 'Hrvatski', label: '🇭🇷 Croatian', langTag: 'hr-HR', gtxCode: 'hr', aliases: ['hr', 'hrv', 'croatian'] },
  { code: 'cs', shortPrefix: 'Ces', englishName: 'Czech', nativeName: 'Čeština', label: '🇨🇿 Czech (Čeština)', langTag: 'cs-CZ', gtxCode: 'cs', aliases: ['cs', 'ces', 'cze', 'czech'] },
  { code: 'da', shortPrefix: 'Dan', englishName: 'Danish', nativeName: 'Dansk', label: '🇩🇰 Danish (Dansk)', langTag: 'da-DK', gtxCode: 'da', aliases: ['da', 'dan', 'danish'] },
  { code: 'nl', shortPrefix: 'Nld', englishName: 'Dutch', nativeName: 'Nederlands', label: '🇳🇱 Dutch (Nederlands)', langTag: 'nl-NL', gtxCode: 'nl', aliases: ['nl', 'nld', 'dut', 'dutch'] },
  { code: 'en', shortPrefix: 'Eng', englishName: 'English', nativeName: 'English', label: '🇬🇧 English', langTag: 'en-US', gtxCode: 'en', aliases: ['eng', 'en', 'english', 'en-us', 'en-gb'] },
  { code: 'et', shortPrefix: 'Est', englishName: 'Estonian', nativeName: 'Eesti', label: '🇪🇪 Estonian (Eesti)', langTag: 'et-EE', gtxCode: 'et', aliases: ['et', 'est', 'estonian'] },
  { code: 'tl', shortPrefix: 'Fil', englishName: 'Filipino (Tagalog)', nativeName: 'Tagalog', label: '🇵🇭 Filipino (Tagalog)', langTag: 'fil-PH', gtxCode: 'tl', aliases: ['tl', 'fil', 'tgl', 'filipino', 'tagalog'] },
  { code: 'fi', shortPrefix: 'Fin', englishName: 'Finnish', nativeName: 'Suomi', label: '🇫🇮 Finnish (Suomi)', langTag: 'fi-FI', gtxCode: 'fi', aliases: ['fi', 'fin', 'finnish'] },
  { code: 'fr', shortPrefix: 'Fre', englishName: 'French', nativeName: 'Français', label: '🇫🇷 French (Français)', langTag: 'fr-FR', gtxCode: 'fr', aliases: ['fr', 'fre', 'fra', 'french'] },
  { code: 'gl', shortPrefix: 'Glg', englishName: 'Galician', nativeName: 'Galego', label: '🇪🇸 Galician (Galego)', langTag: 'gl-ES', gtxCode: 'gl', aliases: ['gl', 'glg', 'galician'] },
  { code: 'ka', shortPrefix: 'Kat', englishName: 'Georgian', nativeName: 'ქართული', label: '🇬🇪 Georgian (ქართული)', langTag: 'ka-GE', gtxCode: 'ka', aliases: ['ka', 'kat', 'geo', 'georgian'] },
  { code: 'de', shortPrefix: 'Ger', englishName: 'German', nativeName: 'Deutsch', label: '🇩🇪 German (Deutsch)', langTag: 'de-DE', gtxCode: 'de', aliases: ['de', 'deu', 'ger', 'german'] },
  { code: 'el', shortPrefix: 'Ell', englishName: 'Greek', nativeName: 'Ελληνικά', label: '🇬🇷 Greek (Ελληνικά)', langTag: 'el-GR', gtxCode: 'el', aliases: ['el', 'ell', 'gre', 'greek'] },
  { code: 'ha', shortPrefix: 'Hau', englishName: 'Hausa', nativeName: 'Hausa', label: '🇳🇬 Hausa', langTag: 'en-NG', gtxCode: 'ha', aliases: ['ha', 'hau', 'hausa'] },
  { code: 'he', shortPrefix: 'Heb', englishName: 'Hebrew', nativeName: 'עברית', label: '🇮🇱 Hebrew (עברית)', langTag: 'he-IL', gtxCode: 'iw', aliases: ['he', 'iw', 'heb', 'hebrew'] },
  { code: 'hmn', shortPrefix: 'Hmn', englishName: 'Hmong', nativeName: 'Hmoob', label: '🌐 Hmong (Hmoob)', langTag: 'en-US', gtxCode: 'hmn', aliases: ['hmn', 'hmong'] },
  { code: 'hu', shortPrefix: 'Hun', englishName: 'Hungarian', nativeName: 'Magyar', label: '🇭🇺 Hungarian (Magyar)', langTag: 'hu-HU', gtxCode: 'hu', aliases: ['hu', 'hun', 'hungarian'] },
  { code: 'is', shortPrefix: 'Isl', englishName: 'Icelandic', nativeName: 'Íslenska', label: '🇮🇸 Icelandic', langTag: 'is-IS', gtxCode: 'is', aliases: ['is', 'isl', 'ice', 'icelandic'] },
  { code: 'ig', shortPrefix: 'Ibo', englishName: 'Igbo', nativeName: 'Igbo', label: '🇳🇬 Igbo', langTag: 'en-NG', gtxCode: 'ig', aliases: ['ig', 'ibo', 'igbo'] },
  { code: 'id', shortPrefix: 'Ind', englishName: 'Indonesian', nativeName: 'Bahasa Indonesia', label: '🇮🇩 Indonesian', langTag: 'id-ID', gtxCode: 'id', aliases: ['id', 'ind', 'indonesian', 'bahasa'] },
  { code: 'ga', shortPrefix: 'Gle', englishName: 'Irish', nativeName: 'Gaeilge', label: '🇮🇪 Irish (Gaeilge)', langTag: 'ga-IE', gtxCode: 'ga', aliases: ['ga', 'gle', 'irish', 'gaelic'] },
  { code: 'it', shortPrefix: 'Ita', englishName: 'Italian', nativeName: 'Italiano', label: '🇮🇹 Italian (Italiano)', langTag: 'it-IT', gtxCode: 'it', aliases: ['it', 'ita', 'italian'] },
  { code: 'ja', shortPrefix: 'Jap', englishName: 'Japanese', nativeName: '日本語', label: '🇯🇵 Japanese (日本語)', langTag: 'ja-JP', gtxCode: 'ja', aliases: ['jap', 'ja', 'jpn', 'japanese'] },
  { code: 'jw', shortPrefix: 'Jav', englishName: 'Javanese', nativeName: 'Basa Jawa', label: '🇮🇩 Javanese', langTag: 'jv-ID', gtxCode: 'jw', aliases: ['jw', 'jv', 'jav', 'javanese'] },
  { code: 'kk', shortPrefix: 'Kaz', englishName: 'Kazakh', nativeName: 'Қазақша', label: '🇰🇿 Kazakh (Қазақша)', langTag: 'kk-KZ', gtxCode: 'kk', aliases: ['kk', 'kaz', 'kazakh'] },
  { code: 'km', shortPrefix: 'Khm', englishName: 'Khmer', nativeName: 'ខ្មែរ', label: '🇰🇭 Khmer (ខ្មែរ)', langTag: 'km-KH', gtxCode: 'km', aliases: ['km', 'khm', 'khmer', 'cambodian'] },
  { code: 'ko', shortPrefix: 'Kor', englishName: 'Korean', nativeName: '한국어', label: '🇰🇷 Korean (한국어)', langTag: 'ko-KR', gtxCode: 'ko', aliases: ['kor', 'ko', 'korean'] },
  { code: 'ku', shortPrefix: 'Kur', englishName: 'Kurdish', nativeName: 'Kurdî', label: '🌐 Kurdish (Kurdî)', langTag: 'tr-TR', gtxCode: 'ku', aliases: ['ku', 'kur', 'kurdish', 'kurmanji'] },
  { code: 'ky', shortPrefix: 'Kir', englishName: 'Kyrgyz', nativeName: 'Кыргызча', label: '🇰🇬 Kyrgyz', langTag: 'ru-RU', gtxCode: 'ky', aliases: ['ky', 'kir', 'kyrgyz'] },
  { code: 'lo', shortPrefix: 'Lao', englishName: 'Lao', nativeName: 'ລາວ', label: '🇱🇦 Lao (ລາວ)', langTag: 'lo-LA', gtxCode: 'lo', aliases: ['lo', 'lao'] },
  { code: 'lv', shortPrefix: 'Lav', englishName: 'Latvian', nativeName: 'Latviešu', label: '🇱🇻 Latvian', langTag: 'lv-LV', gtxCode: 'lv', aliases: ['lv', 'lav', 'latvian'] },
  { code: 'lt', shortPrefix: 'Lit', englishName: 'Lithuanian', nativeName: 'Lietuvių', label: '🇱🇹 Lithuanian', langTag: 'lt-LT', gtxCode: 'lt', aliases: ['lt', 'lit', 'lithuanian'] },
  { code: 'lb', shortPrefix: 'Ltz', englishName: 'Luxembourgish', nativeName: 'Lëtzebuergesch', label: '🇱🇺 Luxembourgish', langTag: 'de-DE', gtxCode: 'lb', aliases: ['lb', 'ltz', 'luxembourgish'] },
  { code: 'mk', shortPrefix: 'Mkd', englishName: 'Macedonian', nativeName: 'Македонски', label: '🇲🇰 Macedonian', langTag: 'mk-MK', gtxCode: 'mk', aliases: ['mk', 'mkd', 'mac', 'macedonian'] },
  { code: 'ms', shortPrefix: 'Msa', englishName: 'Malay', nativeName: 'Bahasa Melayu', label: '🇲🇾 Malay (Bahasa Melayu)', langTag: 'ms-MY', gtxCode: 'ms', aliases: ['ms', 'msa', 'may', 'malay'] },
  { code: 'mt', shortPrefix: 'Mlt', englishName: 'Maltese', nativeName: 'Malti', label: '🇲🇹 Maltese (Malti)', langTag: 'mt-MT', gtxCode: 'mt', aliases: ['mt', 'mlt', 'maltese'] },
  { code: 'mi', shortPrefix: 'Mri', englishName: 'Maori', nativeName: 'Te Reo Māori', label: '🇳🇿 Maori (Māori)', langTag: 'en-NZ', gtxCode: 'mi', aliases: ['mi', 'mri', 'mao', 'maori'] },
  { code: 'mn', shortPrefix: 'Mon', englishName: 'Mongolian', nativeName: 'Монгол', label: '🇲🇳 Mongolian (Монгол)', langTag: 'mn-MN', gtxCode: 'mn', aliases: ['mn', 'mon', 'mongolian'] },
  { code: 'no', shortPrefix: 'Nor', englishName: 'Norwegian', nativeName: 'Norsk', label: '🇳🇴 Norwegian (Norsk)', langTag: 'nb-NO', gtxCode: 'no', aliases: ['no', 'nb', 'nor', 'norwegian', 'bokmal'] },
  { code: 'ps', shortPrefix: 'Pus', englishName: 'Pashto', nativeName: 'پښتو', label: '🇦🇫 Pashto (پښتو)', langTag: 'ps-AF', gtxCode: 'ps', aliases: ['ps', 'pus', 'pashto'] },
  { code: 'fa', shortPrefix: 'Fas', englishName: 'Persian (Farsi)', nativeName: 'فارسی', label: '🇮🇷 Persian / Farsi (فارسی)', langTag: 'fa-IR', gtxCode: 'fa', aliases: ['fa', 'fas', 'per', 'persian', 'farsi'] },
  { code: 'pl', shortPrefix: 'Pol', englishName: 'Polish', nativeName: 'Polski', label: '🇵🇱 Polish (Polski)', langTag: 'pl-PL', gtxCode: 'pl', aliases: ['pl', 'pol', 'polish'] },
  { code: 'pt', shortPrefix: 'Por', englishName: 'Portuguese', nativeName: 'Português', label: '🇧🇷 Portuguese (Português)', langTag: 'pt-BR', gtxCode: 'pt', aliases: ['pt', 'por', 'pt-br', 'pt-pt', 'portuguese'] },
  { code: 'ro', shortPrefix: 'Ron', englishName: 'Romanian', nativeName: 'Română', label: '🇷🇴 Romanian (Română)', langTag: 'ro-RO', gtxCode: 'ro', aliases: ['ro', 'ron', 'rum', 'romanian'] },
  { code: 'ru', shortPrefix: 'Rus', englishName: 'Russian', nativeName: 'Русский', label: '🇷🇺 Russian (Русский)', langTag: 'ru-RU', gtxCode: 'ru', aliases: ['ru', 'rus', 'russian'] },
  { code: 'sr', shortPrefix: 'Srp', englishName: 'Serbian', nativeName: 'Српски', label: '🇷🇸 Serbian (Српски)', langTag: 'sr-RS', gtxCode: 'sr', aliases: ['sr', 'srp', 'serbian'] },
  { code: 'sk', shortPrefix: 'Slk', englishName: 'Slovak', nativeName: 'Slovenčina', label: '🇸🇰 Slovak (Slovenčina)', langTag: 'sk-SK', gtxCode: 'sk', aliases: ['sk', 'slk', 'slo', 'slovak'] },
  { code: 'sl', shortPrefix: 'Slv', englishName: 'Slovenian', nativeName: 'Slovenščina', label: '🇸🇮 Slovenian', langTag: 'sl-SI', gtxCode: 'sl', aliases: ['sl', 'slv', 'slovenian'] },
  { code: 'so', shortPrefix: 'Som', englishName: 'Somali', nativeName: 'Soomaali', label: '🇸🇴 Somali', langTag: 'so-SO', gtxCode: 'so', aliases: ['so', 'som', 'somali'] },
  { code: 'es', shortPrefix: 'Spa', englishName: 'Spanish', nativeName: 'Español', label: '🇪🇸 Spanish (Español)', langTag: 'es-ES', gtxCode: 'es', aliases: ['es', 'esp', 'spa', 'spanish'] },
  { code: 'su', shortPrefix: 'Sun', englishName: 'Sundanese', nativeName: 'Basa Sunda', label: '🇮🇩 Sundanese', langTag: 'su-ID', gtxCode: 'su', aliases: ['su', 'sun', 'sundanese'] },
  { code: 'sw', shortPrefix: 'Swa', englishName: 'Swahili', nativeName: 'Kiswahili', label: '🇰🇪 Swahili (Kiswahili)', langTag: 'sw-KE', gtxCode: 'sw', aliases: ['sw', 'swa', 'swahili', 'kiswahili'] },
  { code: 'sv', shortPrefix: 'Swe', englishName: 'Swedish', nativeName: 'Svenska', label: '🇸🇪 Swedish (Svenska)', langTag: 'sv-SE', gtxCode: 'sv', aliases: ['sv', 'swe', 'swedish'] },
  { code: 'tg', shortPrefix: 'Tgk', englishName: 'Tajik', nativeName: 'Тоҷикӣ', label: '🇹🇯 Tajik (Тоҷикӣ)', langTag: 'ru-RU', gtxCode: 'tg', aliases: ['tg', 'tgk', 'tajik'] },
  { code: 'th', shortPrefix: 'Tha', englishName: 'Thai', nativeName: 'ไทย', label: '🇹🇭 Thai (ไทย)', langTag: 'th-TH', gtxCode: 'th', aliases: ['th', 'tha', 'thai'] },
  { code: 'tr', shortPrefix: 'Tur', englishName: 'Turkish', nativeName: 'Türkçe', label: '🇹🇷 Turkish (Türkçe)', langTag: 'tr-TR', gtxCode: 'tr', aliases: ['tr', 'tur', 'turkish'] },
  { code: 'tk', shortPrefix: 'Tuk', englishName: 'Turkmen', nativeName: 'Türkmençe', label: '🇹🇲 Turkmen', langTag: 'tr-TR', gtxCode: 'tk', aliases: ['tk', 'tuk', 'turkmen'] },
  { code: 'uk', shortPrefix: 'Ukr', englishName: 'Ukrainian', nativeName: 'Українська', label: '🇺🇦 Ukrainian (Українська)', langTag: 'uk-UA', gtxCode: 'uk', aliases: ['uk', 'ukr', 'ukrainian'] },
  { code: 'uz', shortPrefix: 'Uzb', englishName: 'Uzbek', nativeName: 'Oʻzbekcha', label: '🇺🇿 Uzbek', langTag: 'uz-UZ', gtxCode: 'uz', aliases: ['uz', 'uzb', 'uzbek'] },
  { code: 'vi', shortPrefix: 'Vie', englishName: 'Vietnamese', nativeName: 'Tiếng Việt', label: '🇻🇳 Vietnamese (Tiếng Việt)', langTag: 'vi-VN', gtxCode: 'vi', aliases: ['vi', 'vie', 'vietnamese'] },
  { code: 'cy', shortPrefix: 'Cym', englishName: 'Welsh', nativeName: 'Cymraeg', label: '🏴 Welsh (Cymraeg)', langTag: 'cy-GB', gtxCode: 'cy', aliases: ['cy', 'cym', 'wel', 'welsh'] },
  { code: 'yo', shortPrefix: 'Yor', englishName: 'Yoruba', nativeName: 'Yorùbá', label: '🇳🇬 Yoruba', langTag: 'en-NG', gtxCode: 'yo', aliases: ['yo', 'yor', 'yoruba'] },
  { code: 'zu', shortPrefix: 'Zul', englishName: 'Zulu', nativeName: 'isiZulu', label: '🇿🇦 Zulu (isiZulu)', langTag: 'zu-ZA', gtxCode: 'zu', aliases: ['zu', 'zul', 'zulu'] },
];

// Strictly A-Z alphabetical order by English name
export const SUBTITLE_LANGUAGE_CATALOG: SubtitleLanguageDefinition[] = [...RAW_SUBTITLE_LANGUAGE_CATALOG].sort(
  (a, b) => a.englishName.localeCompare(b.englishName, 'en', { sensitivity: 'base' })
);

export function resolveSubtitleLangMeta(rawToken: string): {
  code: string;
  shortPrefix: string;
  englishName: string;
  nativeName?: string;
  label: string;
  langTag: string;
  gtxCode: string;
  aliases: string[];
  useGeminiDialect?: boolean;
} {
  const clean = (rawToken || '').trim().toLowerCase();
  for (const entry of SUBTITLE_LANGUAGE_CATALOG) {
    if (
      entry.code.toLowerCase() === clean ||
      entry.englishName.toLowerCase() === clean ||
      entry.aliases.includes(clean)
    ) {
      return {
        code: entry.code,
        shortPrefix: entry.shortPrefix,
        englishName: entry.englishName,
        nativeName: entry.nativeName,
        label: entry.label,
        langTag: entry.langTag,
        gtxCode: entry.gtxCode,
        aliases: entry.aliases,
        useGeminiDialect: entry.useGeminiDialect,
      };
    }
  }
  const safeCode = clean.replace(/[^a-z0-9-]/g, '') || 'hi';
  const titleLabel = safeCode.charAt(0).toUpperCase() + safeCode.slice(1);
  return {
    code: safeCode,
    shortPrefix: titleLabel.slice(0, 3),
    englishName: titleLabel,
    label: `🌐 ${titleLabel}`,
    langTag: safeCode.length === 2 ? `${safeCode}-${safeCode.toUpperCase()}` : `${safeCode}-IN`,
    gtxCode: safeCode,
    aliases: [safeCode],
  };
}

export interface ParsedSheetSubtitleEntry {
  code: string;
  label: string;
  langTag: string;
  epNum: number;
  url: string;
}

export function parseSheetSubtitleCell(
  sourceText: string,
  options: { isDedicatedSubtitleCol?: boolean } = {}
): ParsedSheetSubtitleEntry[] {
  if (!sourceText || !sourceText.trim()) return [];

  // Exclude AFM{N} Music Video lyric/subtitle directives from episode subtitle maps
  const cleanedSource = sourceText
    .replace(/\bafm\s*[-_#]?\s*\d+\s*(?:\([^)]*\))?\s*[:=\-|]+\s*https?:\/\/[^\s,\n|"'<>]+/gi, ' ')
    .replace(/^\s*afm\s*[-_#]?\s*\d+\b[^\n]*$/gim, ' ');
  if (!cleanedSource.trim()) return [];

  const isDedicated = Boolean(options.isDedicatedSubtitleCol);
  const results: ParsedSheetSubtitleEntry[] = [];
  const seenKeys = new Set<string>();

  const pushEntry = (rawLang: string, epNum: number, rawUrl: string) => {
    const cleanUrl = normalizeUniversalAssetUrl(rawUrl);
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || Number.isNaN(epNum)) return;
    const meta = resolveSubtitleLangMeta(rawLang);
    const dedupeKey = `${meta.code}:${epNum}:${cleanUrl}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    results.push({
      code: meta.code,
      label: meta.label,
      langTag: meta.langTag,
      epNum,
      url: cleanUrl,
    });
  };

  // Reserved non-subtitle tokens so Audio/Telegram prefixes aren't misread when scanning fallback columns
  const nonSubTokens = new Set([
    'ep',
    'episode',
    'es',
    'stream',
    'hd',
    'fd',
    'os',
    'od',
    'afm',
    'http',
    'https',
    't1',
    't2',
    't3',
    ...(isDedicated ? [] : ['hindi', 'fan', 'orig', 'original']),
  ]);

  // 1. Verbose Sub Ep prefixes ("Sub Ep 1 = ...", "Subtitle 2 = ...", "SRT Ep 3: ...")
  const subEpRegex =
    /\b(?:sub|subtitle|subtitles|srt)\s*[-_#\s]*(?:ep(?:isode)?)?\s*[-_#]?\s*(\d+)\s*(?:[:=\-|]+\s*|\s+)(https?:\/\/[^\s,\n|"'<>]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = subEpRegex.exec(cleanedSource)) !== null) {
    pushEntry('hi', parseInt(m[1], 10), m[2]);
  }

  // 2. Language + optional "Ep" + Episode Number ("Hin1 = ...", "English 2 = ...", "Maithili Ep 1: ...")
  const langNumRegex =
    /\b([a-zA-Z]{2,20})\s*(?:ep(?:isode)?\s*)?[-_#]?\s*(\d+)\s*(?:[:=\-|]+\s*|\s+)(https?:\/\/[^\s,\n|"'<>]+)/gi;
  while ((m = langNumRegex.exec(cleanedSource)) !== null) {
    const token = m[1].toLowerCase();
    if (token === 'sub' || token === 'subtitle' || token === 'subtitles' || token === 'srt') {
      pushEntry('hi', parseInt(m[2], 10), m[3]);
      continue;
    }
    if ((token === 'ep' || token === 'episode' || token === 'e') && isDedicated) {
      pushEntry('hi', parseInt(m[2], 10), m[3]);
      continue;
    }
    if (nonSubTokens.has(token)) continue;
    pushEntry(token, parseInt(m[2], 10), m[3]);
  }

  // 2b. Bare numbered lines in dedicated Subtitle column ("1 = https://...", "2 = https://...")
  if (isDedicated) {
    const bareNumSubRegex = /^\s*(\d+)\s*[:=\-|]+\s*(https?:\/\/[^\s,\n|"'<>]+)/gm;
    while ((m = bareNumSubRegex.exec(cleanedSource)) !== null) {
      const epNum = parseInt(m[1], 10);
      if (epNum > 0) pushEntry('hi', epNum, m[2]);
    }
  }

  // 3. Unnumbered language tags ("Hin = https://...", "Maithili = https://...", "English: https://...")
  // Unnumbered entries strictly belong to Episode 1 ONLY — never Ep 2+
  const strippedNumbered = cleanedSource
    .replace(
      /\b(?:sub|subtitle|subtitles|srt)\s*[-_#\s]*(?:ep(?:isode)?)?\s*[-_#]?\s*\d+\s*(?:[:=\-|]+\s*|\s+)https?:\/\/[^\s,\n|"'<>]+/gi,
      ' '
    )
    .replace(
      /\b([a-zA-Z]{2,20})\s*(?:ep(?:isode)?\s*)?[-_#]?\s*\d+\s*(?:[:=\-|]+\s*|\s+)https?:\/\/[^\s,\n|"'<>]+/gi,
      ' '
    )
    .replace(/^\s*\d+\s*[:=\-|]+\s*https?:\/\/[^\s,\n|"'<>]+/gm, ' ');

  const unnumberedLangRegex = /\b([a-zA-Z]{2,20})\b\s*[:=\-|]+\s*(https?:\/\/[^\s,\n|"'<>]+)/gi;
  while ((m = unnumberedLangRegex.exec(strippedNumbered)) !== null) {
    const token = m[1].toLowerCase();
    if (nonSubTokens.has(token)) continue;
    pushEntry(token, 1, m[2]);
  }

  // 4. Bare URLs: in dedicated Subtitle column accept any bare http(s) URL (defaulting strictly to Ep 1);
  // in fallback columns only match explicit .srt/.vtt/.md.srt URLs. Never attach unnumbered URLs to epNum > 1.
  const barePattern = isDedicated
    ? /https?:\/\/[^\s,\n|"'<>]+/gi
    : /https?:\/\/[^\s,\n|"'<>]+\.(?:md\.srt|srt|vtt)(?:[?#][^\s,\n|"'<>]*)?/gi;
  const bareMatches = cleanedSource.match(barePattern) || [];
  bareMatches.forEach((rawUrl) => {
    const norm = normalizeUniversalAssetUrl(rawUrl);
    if (!norm) return;
    if (results.some((r) => r.url === norm)) return;
    const epFromFile =
      rawUrl.match(/S\d{1,2}E(\d{1,3})/i) ||
      rawUrl.match(/(?:^|[/_.-])ep(?:isode)?[-_ ]?(\d{1,3})\b/i);
    const epNum = epFromFile ? Math.max(1, parseInt(epFromFile[1], 10)) : 1;
    pushEntry('hi', epNum, norm);
  });

  return results;
}

export function parseSheetAudioCell(rawAudioCell: string): {
  hindiAudioMap: Map<number, string>;
  fanDubAudioMap: Map<number, string>;
  fanDubAudioModeMap: Map<number, 'full' | 'voice_only'>;
  origAudioMap: Map<number, string>;
  defaultAudioMap: Map<number, string>;
} {
  const hindiAudioMap = new Map<number, string>();
  const fanDubAudioMap = new Map<number, string>();
  const fanDubAudioModeMap = new Map<number, 'full' | 'voice_only'>();
  const origAudioMap = new Map<number, string>();
  const defaultAudioMap = new Map<number, string>();
  if (!rawAudioCell || !rawAudioCell.trim()) {
    return { hindiAudioMap, fanDubAudioMap, fanDubAudioModeMap, origAudioMap, defaultAudioMap };
  }

  // Normalize wrapped lines where URL appears on the line after = or :
  const normalizedAudio = rawAudioCell
    .replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2')
    // Exclude AFM{N} Music Video audio URLs so they stay dedicated to AsiaFlix Music
    .replace(/\bafm\s*[-_#]?\s*\d+\s*(?:\([^)]*\))?\s*[:=\-|]+\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ');

  // Strip subtitle tags & .srt/.vtt links before audio extraction (preserve Hin/FD/AD/ED/HD/H/D/F/O/OD/OS/Ep/Es/A/Audio audio links)
  const cellWithoutSubtitles = normalizedAudio
    .replace(/\b(?:sub|subtitle|subtitles|srt)\s*[-_#\s]*ep(?:isode)?\s*[-_#]?\s*\d*\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ')
    .replace(/\b(?:[a-zA-Z0-9\s_-]{1,24})\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+\.(?:md\.srt|srt|vtt)(?:[?#][^\s,\n|"'<>]*)?/gi, ' ')
    .replace(/\b(?:eng|en|english|kor|ko|korean|urd|urdu|ben|bengali|mai|maithili|bho|bhojpuri|tam|tamil|tel|telugu|mar|marathi|guj|gujarati|pan|punjabi|chi|chinese|jpn|japanese|tha|thai|ind|ara|spa|fre|ger|ita|por|rus|vie|tur)\s*[-_#]?\s*\d*\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ')
    .replace(/(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+\.(?:md\.srt|srt|vtt)(?:[?#][^\s,\n|"'<>]*)?/gi, ' ');

  const normalizeAudioTarget = (u: string): string => {
    const trimmed = u.trim().replace(/[,;]+$/, '');
    if (!trimmed) return '';
    if (trimmed.startsWith('afp_vault://')) return trimmed;
    if (isExtractorAudioUrl(trimmed)) return trimmed;
    return normalizeUniversalAssetUrl(trimmed);
  };

  const hdPattern = /\b(?:hd|hindi\s*(?:ep(?:isode)?)?|hin(?:\s*ep(?:isode)?)?|h|d)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?:\/\/|afp_vault:\/\/)[^\s,\n|"'<>]+)/gi;
  const adPattern = /\b(?:ad|asiaflix\s*dub(?:bed)?(?:\s*ep(?:isode)?)?)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?:\/\/|afp_vault:\/\/)[^\s,\n|"'<>]+)/gi;
  const fdPattern = /\b(?:hfd|hindi\s*fan(?:\s*dub(?:bed)?)?(?:\s*ep(?:isode)?)?|fd|ed|fan\s*(?:dub(?:bed)?)?(?:\s*ep(?:isode)?)?|f)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?:\/\/|afp_vault:\/\/)[^\s,\n|"'<>]+)/gi;
  const osPattern = /\b(?:os|od|orig(?:inal)?(?:\s*ep(?:isode)?)?|o)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?:\/\/|afp_vault:\/\/)[^\s,\n|"'<>]+)/gi;

  let am: RegExpExecArray | null;
  while ((am = hdPattern.exec(cellWithoutSubtitles)) !== null) {
    const epNum = parseInt(am[1], 10);
    const aUrl = normalizeAudioTarget(am[2]);
    if (!Number.isNaN(epNum) && aUrl && !hindiAudioMap.has(epNum)) {
      hindiAudioMap.set(epNum, aUrl);
    }
  }

  while ((am = fdPattern.exec(cellWithoutSubtitles)) !== null) {
    const epNum = parseInt(am[1], 10);
    const aUrl = normalizeAudioTarget(am[2]);
    if (!Number.isNaN(epNum) && aUrl && !fanDubAudioMap.has(epNum)) {
      fanDubAudioMap.set(epNum, aUrl);
      fanDubAudioModeMap.set(epNum, 'full');
    }
  }

  // AD{ep} = AsiaFlix Voice-Only Dub (plays voice at 100% + keeps video BGM unmuted with vocal-remover filter)
  while ((am = adPattern.exec(cellWithoutSubtitles)) !== null) {
    const epNum = parseInt(am[1], 10);
    const aUrl = normalizeAudioTarget(am[2]);
    if (!Number.isNaN(epNum) && aUrl && !fanDubAudioMap.has(epNum)) {
      fanDubAudioMap.set(epNum, aUrl);
      fanDubAudioModeMap.set(epNum, 'voice_only');
    }
  }

  while ((am = osPattern.exec(cellWithoutSubtitles)) !== null) {
    const epNum = parseInt(am[1], 10);
    const aUrl = normalizeAudioTarget(am[2]);
    if (!Number.isNaN(epNum) && aUrl && !origAudioMap.has(epNum)) {
      origAudioMap.set(epNum, aUrl);
    }
  }

  // Default / All Tracks fallback: Ep{N}, Es{N}, A{N}, Audio{N}
  const withoutTrackAudio = cellWithoutSubtitles
    .replace(hdPattern, ' ')
    .replace(adPattern, ' ')
    .replace(fdPattern, ' ')
    .replace(osPattern, ' ');
  const epAudioRegex = /\b(?:ep(?:isode)?|es|audio|a)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
  while ((am = epAudioRegex.exec(withoutTrackAudio)) !== null) {
    const epNum = parseInt(am[1], 10);
    const aUrl = normalizeAudioTarget(am[2]);
    if (!Number.isNaN(epNum) && aUrl && !defaultAudioMap.has(epNum)) {
      defaultAudioMap.set(epNum, aUrl);
    }
  }

  // Bare numbered episode audio fallback: `1 = https://.../ep1.mp3?download=true`
  const bareLineAudioRegex = /^\s*(\d+)\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gm;
  while ((am = bareLineAudioRegex.exec(withoutTrackAudio)) !== null) {
    const epNum = parseInt(am[1], 10);
    const rawCandidate = am[2].trim().replace(/[,;]+$/, '');
    if (!Number.isNaN(epNum) && (rawCandidate.startsWith('afp_vault://') || isExternalAudioFileUrl(rawCandidate)) && !defaultAudioMap.has(epNum)) {
      const aUrl = normalizeAudioTarget(rawCandidate);
      if (aUrl) defaultAudioMap.set(epNum, aUrl);
    }
  }

  // S01E01 filename fallback
  const allRawAudioUrls = withoutTrackAudio.match(/(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/g) || [];
  allRawAudioUrls.forEach((rawUrl) => {
    const seMatch = rawUrl.match(/S\d{1,2}E(\d{1,3})/i);
    if (seMatch) {
      const epNum = parseInt(seMatch[1], 10);
      const aUrl = normalizeAudioTarget(rawUrl);
      if (!Number.isNaN(epNum) && aUrl && !defaultAudioMap.has(epNum)) {
        defaultAudioMap.set(epNum, aUrl);
      }
    }
  });

  const hdUnnumbered = cellWithoutSubtitles.match(/\b(?:hd|hindi(?:\s*dub(?:bed)?)?|hin)\b\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
  if (hdUnnumbered && !hindiAudioMap.has(1)) {
    hindiAudioMap.set(1, normalizeAudioTarget(hdUnnumbered[1]));
  }
  const fdUnnumbered = cellWithoutSubtitles.match(/\b(?:hfd|fd|ed|fan(?:\s*dub(?:bed)?)?)\b\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
  if (fdUnnumbered && !fanDubAudioMap.has(1)) {
    fanDubAudioMap.set(1, normalizeAudioTarget(fdUnnumbered[1]));
    fanDubAudioModeMap.set(1, 'full');
  }
  const adUnnumbered = cellWithoutSubtitles.match(/\b(?:ad|asiaflix\s*dub(?:bed)?)\b\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
  if (adUnnumbered && !fanDubAudioMap.has(1)) {
    fanDubAudioMap.set(1, normalizeAudioTarget(adUnnumbered[1]));
    fanDubAudioModeMap.set(1, 'voice_only');
  }
  const osUnnumbered = cellWithoutSubtitles.match(/\b(?:os|od|orig(?:inal)?)\b\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/i);
  if (osUnnumbered && !origAudioMap.has(1)) {
    origAudioMap.set(1, normalizeAudioTarget(osUnnumbered[1]));
  }

  if (hindiAudioMap.size === 0 && fanDubAudioMap.size === 0 && origAudioMap.size === 0 && defaultAudioMap.size === 0) {
    const singleRawAudio = cellWithoutSubtitles.match(/(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/);
    if (singleRawAudio) {
      defaultAudioMap.set(1, normalizeAudioTarget(singleRawAudio[0]));
    }
  }

  return { hindiAudioMap, fanDubAudioMap, fanDubAudioModeMap, origAudioMap, defaultAudioMap };
}

const translatedCueMemCache = new Map<string, SubtitleCue[]>();
const TRANSLATED_SUBS_SESSION_KEY = 'asiaflix_translated_subs_v3';
const TRANSLATED_SUBS_IDB_NAME = 'asiaflix_translated_subs_idb_v1';
const TRANSLATED_SUBS_IDB_STORE = 'tracks';

function openTranslatedSubsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(TRANSLATED_SUBS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TRANSLATED_SUBS_IDB_STORE)) {
          db.createObjectStore(TRANSLATED_SUBS_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readTranslatedSubsIdb(key: string): Promise<SubtitleCue[] | null> {
  try {
    const db = await openTranslatedSubsDb();
    if (!db) return null;
    return await new Promise<SubtitleCue[] | null>((resolve) => {
      try {
        const tx = db.transaction(TRANSLATED_SUBS_IDB_STORE, 'readonly');
        const store = tx.objectStore(TRANSLATED_SUBS_IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => {
          const val = req.result as { cues?: SubtitleCue[]; ts?: number } | undefined;
          if (val && Array.isArray(val.cues) && val.cues.length > 0) {
            resolve(val.cues);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

async function writeTranslatedSubsIdb(key: string, cues: SubtitleCue[]): Promise<void> {
  try {
    const db = await openTranslatedSubsDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(TRANSLATED_SUBS_IDB_STORE, 'readwrite');
        tx.objectStore(TRANSLATED_SUBS_IDB_STORE).put({ cues, ts: Date.now() }, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {}
}

function cleanCueForTranslation(raw: string): string {
  return (raw || '')
    .replace(/\{\\[^}]+\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[[^\]]{1,28}\]/g, ' ')
    .replace(/\([^)]{1,24}\)/g, ' ')
    .replace(/\n+/g, ' ')
    .replace(/\s*@@\s*AFP\s*@@\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSubtitleTextWithFallback(rawUrl: string): Promise<string> {
  const cleanUrl = normalizeSubtitleUrl(rawUrl);
  if (!cleanUrl) throw new Error('Empty subtitle URL');
  try {
    const directResp = await fetchWithTimeout(cleanUrl, {}, 8000);
    if (directResp.ok) {
      const txt = await directResp.text();
      if (txt && txt.trim().length > 0) return txt;
    }
  } catch {
    // Direct CORS fetch failed or timed out, fall back to proxy
  }
  if (/^https?:\/\//i.test(cleanUrl)) {
    const proxyUrl = `/api/okru-proxy?url=${encodeURIComponent(cleanUrl)}`;
    const proxyResp = await fetchWithTimeout(proxyUrl, {}, 8000);
    if (proxyResp.ok) {
      return await proxyResp.text();
    }
  }
  throw new Error('Subtitle fetch failed');
}

async function translateTextChunkGtx(
  text: string,
  targetLang: string,
  dialectName?: string
): Promise<{ text: string; usedGemini: boolean }> {
  // 1. Try server-side proxy first (zero CORS issues + optional Gemini dialect translation on Express & Cloudflare Pages)
  if (
    typeof window !== 'undefined' &&
    (Boolean(dialectName) || !window.location.hostname.includes('pages.dev'))
  ) {
    try {
      const payload: { text: string; targetLang: string; dialectName?: string } = {
        text,
        targetLang,
      };
      if (dialectName) payload.dialectName = dialectName;
      const proxyResp = await fetchWithTimeout(
        '/api/translate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        8000
      );
      if (proxyResp.ok) {
        const json = (await proxyResp.json()) as {
          ok?: boolean;
          translatedText?: string;
          provider?: string;
        };
        if (json?.ok && typeof json.translatedText === 'string' && json.translatedText.length > 0) {
          return { text: json.translatedText, usedGemini: json.provider === 'gemini' };
        }
      }
    } catch {
      // Fall through to direct Google GTX endpoint
    }
  }

  // 2. Direct browser Google GTX endpoint
  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(text)}`;
  const resp = await fetchWithTimeout(endpoint, {}, 8000);
  if (!resp.ok) throw new Error(`GTX translate error ${resp.status}`);
  const data = (await resp.json()) as unknown[];
  const sentences = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
  return {
    text: sentences.map((s) => (typeof s?.[0] === 'string' ? s[0] : '')).join(''),
    usedGemini: false,
  };
}

export function convertToNaturalHinglish(text: string): string {
  if (!text) return '';
  const replacements: Array<[RegExp, string]> = [
    [/धन्यवाद|शुक्रिया/gi, 'Thank you'],
    [/माफ़\s*करना|माफ\s*करना|क्षमा\s*करें|क्षमा\s*कीजिए|माफ़\s*कीजिए|माफ\s*कीजिए/gi, "I'm sorry"],
    [/कृपया/gi, 'Please'],
    [/स्वागत\s*है/gi, 'Welcome'],
    [/बधाई\s*हो|मुबारक\s*हो/gi, 'Congratulations'],
    [/चिंता\s*मत\s*करो|चिंता\s*न\s*करें|फिक्र\s*मत\s*करो|फ़िक्र\s*मत\s*करो/gi, "Don't worry"],
    [/सच\s*में|वाकई/gi, 'Seriously'],
    [/विश्वास|भरोसा/gi, 'Trust'],
    [/वादा/gi, 'Promise'],
    [/प्यार|मोहब्बत/gi, 'Love'],
    [/दोस्त/gi, 'Friend'],
    [/परिवार/gi, 'Family'],
    [/समस्या|मुसीबत|परेशानी/gi, 'Problem'],
    [/फैसला|फ़ैसला|निर्णय/gi, 'Decision'],
    [/मौका|अवसर/gi, 'Chance'],
    [/पागल/gi, 'Crazy'],
  ];
  let out = text;
  for (const [pattern, replacement] of replacements) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export async function translateSubtitleCues(
  sourceCues: SubtitleCue[],
  targetGtxCode: string,
  cacheKey?: string,
  options?: {
    dialectName?: string;
    useGeminiDialect?: boolean;
    priorityIndex?: number;
    onPartialCues?: (cues: SubtitleCue[]) => void;
  }
): Promise<SubtitleCue[]> {
  if (!sourceCues || sourceCues.length === 0) return [];
  const rawTarget = (targetGtxCode || '').trim();
  if (!rawTarget) return sourceCues;
  const isHinglishMode = rawTarget.toLowerCase() === 'hinglish';
  const cleanTarget = isHinglishMode ? 'hi' : rawTarget;
  const targetIsEnglish = cleanTarget.toLowerCase().startsWith('en');
  const dialectName =
    options?.useGeminiDialect && options.dialectName && options.dialectName.trim()
      ? options.dialectName.trim()
      : '';

  const fullCacheKey = cacheKey
    ? `${cacheKey}::${dialectName || rawTarget}`
    : `${dialectName || rawTarget}:${sourceCues.length}:${sourceCues[0]?.text.slice(0, 32)}`;

  const memHit = translatedCueMemCache.get(fullCacheKey);
  if (memHit && memHit.length === sourceCues.length) return memHit;

  const idbHit = await readTranslatedSubsIdb(fullCacheKey);
  if (idbHit && idbHit.length === sourceCues.length) {
    translatedCueMemCache.set(fullCacheKey, idbHit);
    return idbHit;
  }

  const sessHit = readSessionCacheEntry<SubtitleCue[]>(TRANSLATED_SUBS_SESSION_KEY, fullCacheKey);
  if (sessHit && Array.isArray(sessHit) && sessHit.length === sourceCues.length) {
    translatedCueMemCache.set(fullCacheKey, sessHit);
    return sessHit;
  }

  const SEP_TOKEN = '\n@@AFP@@\n';
  const resultCues: SubtitleCue[] = sourceCues.map((c) => ({ ...c }));
  const batches: Array<{ startIdx: number; items: SubtitleCue[]; cleaned: string[] }> = [];

  // Context-aware batches of 25-28 lines for accurate conversational phrasing & strict alignment
  let i = 0;
  while (i < sourceCues.length) {
    const batch: SubtitleCue[] = [];
    const cleaned: string[] = [];
    let charLen = 0;
    const startIdx = i;
    while (i < sourceCues.length && batch.length < 25) {
      const piece = cleanCueForTranslation(sourceCues[i].text);
      if (batch.length > 0 && charLen + piece.length > 2100) break;
      batch.push(sourceCues[i]);
      cleaned.push(piece || sourceCues[i].text.replace(/\n+/g, ' ').trim());
      charLen += (piece.length || 12) + 12;
      i++;
    }
    batches.push({ startIdx, items: batch, cleaned });
  }

  // Reorder batches so the batch near current playback time translates first (~1-2s instant captions)
  const rawPriorityIdx =
    typeof options?.priorityIndex === 'number' && Number.isFinite(options.priorityIndex)
      ? Math.max(0, Math.min(sourceCues.length - 1, Math.floor(options.priorityIndex)))
      : 0;
  const priorityBatchPos = batches.findIndex(
    (b) => rawPriorityIdx >= b.startIdx && rawPriorityIdx < b.startIdx + b.items.length
  );
  const orderedBatches =
    priorityBatchPos > 0
      ? [batches[priorityBatchPos], ...batches.slice(0, priorityBatchPos), ...batches.slice(priorityBatchPos + 1)]
      : batches;

  const looksUntranslated = (orig: string, out: string): boolean => {
    const a = orig.trim().toLowerCase();
    const b = out.trim().toLowerCase();
    if (!b) return true;
    if (a.length >= 6 && a === b && !targetIsEnglish) return true;
    return false;
  };

  const CONCURRENCY = 3;
  let anyBatchSucceeded = false;
  let dialectAvailable = Boolean(dialectName);

  const translateOneBatch = async (batchObj: { startIdx: number; items: SubtitleCue[]; cleaned: string[] }) => {
    const { startIdx, items, cleaned } = batchObj;
    const joined = cleaned.join(SEP_TOKEN);
    try {
      const activeDialect = dialectAvailable ? dialectName : undefined;
      const batchRes = await translateTextChunkGtx(joined, cleanTarget, activeDialect);
      if (activeDialect && !batchRes.usedGemini) {
        dialectAvailable = false;
      }
      const translatedJoined = batchRes.text;
      const splitParts = translatedJoined.split(/\s*@@\s*AFP\s*@@\s*/i);
      if (splitParts.length === items.length) {
        anyBatchSucceeded = true;
        await Promise.all(
          items.map(async (c, idx) => {
            let candidate = (splitParts[idx] || '').trim();
            if (looksUntranslated(cleaned[idx], candidate)) {
              try {
                const retryOut = await translateTextChunkGtx(cleaned[idx], cleanTarget);
                if (retryOut.text && retryOut.text.trim()) candidate = retryOut.text.trim();
              } catch {}
            }
            const finalText = isHinglishMode
              ? convertToNaturalHinglish(candidate || c.text)
              : candidate || c.text;
            resultCues[startIdx + idx] = {
              ...c,
              text: finalText,
            };
          })
        );
        return;
      }
      // Fallback: line-by-line within mismatched batch
      const lineTranslated = await Promise.all(
        items.map(async (c, idx) => {
          try {
            const t = await translateTextChunkGtx(cleaned[idx], cleanTarget);
            if (t.text && t.text.trim()) anyBatchSucceeded = true;
            const out = t.text.trim() || c.text;
            return isHinglishMode ? convertToNaturalHinglish(out) : out;
          } catch {
            return c.text;
          }
        })
      );
      items.forEach((c, idx) => {
        resultCues[startIdx + idx] = { ...c, text: lineTranslated[idx] };
      });
    } catch {
      items.forEach((c, idx) => {
        resultCues[startIdx + idx] = c;
      });
    }
  };

  // Fast first pass: translate priority batch immediately and push partial cues to player
  if (orderedBatches.length > 0) {
    await translateOneBatch(orderedBatches[0]);
    if (options?.onPartialCues && anyBatchSucceeded) {
      options.onPartialCues([...resultCues]);
    }
  }

  // Remaining batches in background waves of 3
  for (let b = 1; b < orderedBatches.length; b += CONCURRENCY) {
    const group = orderedBatches.slice(b, b + CONCURRENCY);
    await Promise.all(group.map(translateOneBatch));
    if (options?.onPartialCues && anyBatchSucceeded) {
      options.onPartialCues([...resultCues]);
    }
  }

  const finalCues = isHinglishMode
    ? resultCues.map((c) => ({ ...c, text: convertToNaturalHinglish(c.text) }))
    : resultCues;

  if (anyBatchSucceeded || isHinglishMode) {
    translatedCueMemCache.set(fullCacheKey, finalCues);
    writeSessionCacheEntry(TRANSLATED_SUBS_SESSION_KEY, fullCacheKey, finalCues, 60 * 60 * 1000);
    void writeTranslatedSubsIdb(fullCacheKey, finalCues);
  }
  return finalCues;
}

export interface ParsedSheetClipEntry {
  index: number;
  label: string;
  url: string;
}

export function parseSheetClipsCell(rawClipsCell: string): ParsedSheetClipEntry[] {
  if (!rawClipsCell || !rawClipsCell.trim()) return [];
  // Strictly strip AFM{N} Music Video lines/entries so they NEVER appear in regular Clips/Reels
  const withoutAfm = rawClipsCell
    .replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2')
    .replace(/\bafm\s*[-_#]?\s*\d+\s*(?:\([^)]*\))?\s*[:=\-|]*\s*(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi, ' ')
    .replace(/^\s*afm\s*[-_#]?\s*\d+\b[^\n]*$/gim, ' ');
  if (!withoutAfm.trim()) return [];

  const normalized = withoutAfm;
  const results: ParsedSheetClipEntry[] = [];
  const seenUrls = new Set<string>();

  const pushClip = (index: number, label: string, rawUrl: string) => {
    const cleanUrl = normalizeUniversalAssetUrl(rawUrl);
    if (!cleanUrl || !/^(?:https?|afp_vault):\/\//i.test(cleanUrl) || seenUrls.has(cleanUrl)) return;
    seenUrls.add(cleanUrl);
    results.push({ index, label, url: cleanUrl });
  };

  // Match Cs1 = ..., Clip 1 = ..., C1 = ...
  const taggedRegex = /\b(?:cs|clip\s*s?|c)\s*[-_#]?\s*(\d+)\s*[:=\-|]*\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = taggedRegex.exec(normalized)) !== null) {
    const num = parseInt(m[1], 10);
    pushClip(num, `VIP Clip #${num}`, m[2]);
  }

  // Also capture any bare direct video/extractor URLs in the Clips column
  const bareUrls = normalized.match(/(?:https?|afp_vault):\/\/[^\s,\n|"'<>]+/gi) || [];
  let autoIdx = results.length + 1;
  bareUrls.forEach((raw) => {
    const norm = normalizeUniversalAssetUrl(raw);
    if (!norm || seenUrls.has(norm)) return;
    if (
      norm.startsWith('afp_vault://') ||
      /\.(mp4|m4v|webm|mov|m3u8)(\?|$)/i.test(norm) ||
      /(?:ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|catbox\.moe|huggingface\.co|hf\.co)/i.test(norm)
    ) {
      pushClip(autoIdx, `VIP Clip #${autoIdx}`, raw);
      autoIdx++;
    }
  });

  return results.sort((a, b) => a.index - b.index);
}

export function parseSheetMusicVideosCell(
  rawClipsCell: string,
  rawAudioCell: string,
  rawThumbnailCell: string,
  rawSubtitleCell: string,
  dramaMeta: {
    dramaId: string;
    dramaTitle: string;
    cast?: string[];
    director?: string;
    category?: string;
    subCategory?: string;
    releaseYear?: number;
    fallbackThumbnail?: string;
  }
): MusicVideoItem[] {
  if (!rawClipsCell || !rawClipsCell.trim()) return [];
  const normClips = rawClipsCell.replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2');

  const afmVideoRegex =
    /\bafm\s*[-_#]?\s*(\d+)\s*(?:\(([^)]+)\))?\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
  const videoMatches: Array<{ index: number; songTitle: string; streamUrl: string }> = [];
  let vm: RegExpExecArray | null;
  while ((vm = afmVideoRegex.exec(normClips)) !== null) {
    const index = parseInt(vm[1], 10);
    if (Number.isNaN(index)) continue;
    const rawTitle = (vm[2] || '').trim();
    const cleanUrl = normalizeUniversalAssetUrl(vm[3]);
    if (!cleanUrl || !/^(?:https?|afp_vault):\/\//i.test(cleanUrl)) continue;
    videoMatches.push({
      index,
      songTitle: rawTitle || `${dramaMeta.dramaTitle} — OST #${index}`,
      streamUrl: cleanUrl,
    });
  }

  if (videoMatches.length === 0) return [];

  const afmAudioMap = new Map<number, string>();
  if (rawAudioCell && rawAudioCell.trim()) {
    const normAud = rawAudioCell.replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2');
    const afmAudioRe = /\bafm\s*[-_#]?\s*(\d+)\s*(?:\([^)]*\))?\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
    let am: RegExpExecArray | null;
    while ((am = afmAudioRe.exec(normAud)) !== null) {
      const idx = parseInt(am[1], 10);
      const u = am[2].trim().startsWith('afp_vault://')
        ? am[2].trim()
        : isExtractorAudioUrl(am[2])
        ? am[2].trim()
        : normalizeUniversalAssetUrl(am[2]);
      if (!Number.isNaN(idx) && u && !afmAudioMap.has(idx)) afmAudioMap.set(idx, u);
    }
  }

  const afmThumbMap = new Map<number, string>();
  if (rawThumbnailCell && rawThumbnailCell.trim()) {
    const normTh = rawThumbnailCell.replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2');
    const afmThumbRe = /\bafm\s*[-_#]?\s*(\d+)\s*(?:\([^)]*\))?\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
    let tm: RegExpExecArray | null;
    while ((tm = afmThumbRe.exec(normTh)) !== null) {
      const idx = parseInt(tm[1], 10);
      const u = normalizeUniversalAssetUrl(tm[2]);
      if (!Number.isNaN(idx) && u && !afmThumbMap.has(idx)) afmThumbMap.set(idx, u);
    }
  }

  const afmSubUrlMap = new Map<number, string>();
  const afmSubTextMap = new Map<number, string>();
  if (rawSubtitleCell && rawSubtitleCell.trim()) {
    const normSub = rawSubtitleCell.replace(/([=:])\s*[\r\n]+\s*((?:https?|afp_vault):\/\/)/gi, '$1 $2');
    const afmSubUrlRe = /\bafm\s*[-_#]?\s*(\d+)\s*(?:\([^)]*\))?\s*[:=\-|]+\s*((?:https?|afp_vault):\/\/[^\s,\n|"'<>]+)/gi;
    let sm: RegExpExecArray | null;
    while ((sm = afmSubUrlRe.exec(normSub)) !== null) {
      const idx = parseInt(sm[1], 10);
      const u = normalizeUniversalAssetUrl(sm[2]);
      if (!Number.isNaN(idx) && u && !afmSubUrlMap.has(idx)) afmSubUrlMap.set(idx, u);
    }
    // Also capture inline multi-line lyrics tagged with `AFM1 = ...` (without URL)
    const afmInlineRe = /(?:^|\n)\s*afm\s*[-_#]?\s*(\d+)\s*(?:\([^)]*\))?\s*[:=\-|]+\s*([\s\S]+?)(?=(?:\n\s*(?:afm\s*[-_#]?\s*\d+|hin|eng|sub|ep)\b|$))/gi;
    let im: RegExpExecArray | null;
    while ((im = afmInlineRe.exec(rawSubtitleCell)) !== null) {
      const idx = parseInt(im[1], 10);
      const body = (im[2] || '').trim();
      if (!Number.isNaN(idx) && body && !/^(?:https?|afp_vault):\/\//i.test(body) && !afmSubTextMap.has(idx)) {
        afmSubTextMap.set(idx, body);
      }
    }
  }

  const deduped = new Map<number, MusicVideoItem>();
  videoMatches.forEach((entry) => {
    if (deduped.has(entry.index)) return;
    deduped.set(entry.index, {
      id: `afm-${dramaMeta.dramaId}-${entry.index}`,
      index: entry.index,
      dramaId: dramaMeta.dramaId,
      dramaTitle: dramaMeta.dramaTitle,
      songTitle: entry.songTitle,
      streamUrl: entry.streamUrl,
      audioUrl: afmAudioMap.get(entry.index),
      thumbnailUrl: afmThumbMap.get(entry.index) || dramaMeta.fallbackThumbnail,
      subtitleUrl: afmSubUrlMap.get(entry.index),
      subtitleText: afmSubTextMap.get(entry.index),
      cast: dramaMeta.cast,
      director: dramaMeta.director,
      category: dramaMeta.category,
      subCategory: dramaMeta.subCategory,
      releaseYear: dramaMeta.releaseYear,
    });
  });

  return Array.from(deduped.values()).sort((a, b) => a.index - b.index);
}

// ============================================================
// 1. SMART OFFLINE DOWNLOAD VAULT (AsiaFlixOfflineVideoVault IDB + CacheStorage)
// ============================================================
export const ASIAFLIX_OFFLINE_CACHE = 'asiaflix_offline_vault';
export const OFFLINE_VAULT_DB_NAME = 'AsiaFlixOfflineVideoVault';
export const OFFLINE_VAULT_META_KEY = 'asiaflix_offline_vault_meta_v1';
export const OFFLINE_VAULT_UPDATED_EVENT = 'asiaflix-offline-vault-updated';
export const OFFLINE_ACTIVE_PROGRESS_EVENT = 'asiaflix-offline-progress-updated';

export interface OfflineDownloadProgressState {
  key: string;
  dramaId: string;
  dramaTitle: string;
  poster: string;
  epNum: number;
  track: string;
  quality: string;
  pct: number;
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
  status: 'queued' | 'downloading' | 'paused' | 'completed' | 'cancelled' | 'error';
  queuePosition?: number;
  statusLabel?: string;
}

export interface OfflineVaultItem {
  key: string; // `${dramaId}::ep${epNum}::${track}`
  dramaId: string;
  dramaTitle: string;
  poster: string;
  epNum: number;
  track: string;
  quality: string;
  cachedVideoUrl: string;
  cachedAudioUrl?: string;
  cachedSubUrl?: string;
  cachedSubTracks?: Array<{ code: string; label: string; url: string }>;
  sizeBytes: number;
  downloadedAt: number;
  expiresAt?: number;
}

const activeOfflineTransfers = new Map<
  string,
  { state: OfflineDownloadProgressState; controller: AbortController }
>();

type QueuedOfflineJob = {
  key: string;
  params: DownloadEpisodeOfflineParams;
  resolve: (res: { ok: boolean; item?: OfflineVaultItem; error?: string }) => void;
};

const offlineDownloadQueue: QueuedOfflineJob[] = [];
let isOfflineQueueRunning = false;

function refreshQueuedPositions(): void {
  offlineDownloadQueue.forEach((job, idx) => {
    const entry = activeOfflineTransfers.get(job.key);
    if (entry && entry.state.status === 'queued') {
      const pos = idx + (isOfflineQueueRunning ? 2 : 1);
      entry.state = {
        ...entry.state,
        queuePosition: pos,
        statusLabel: `Queued (#${pos})`,
      };
    }
  });
}

let lastOfflineBroadcastAt = 0;
let offlineBroadcastTimer: number | null = null;

function flushOfflineTransfersBroadcast(): void {
  if (typeof window === 'undefined') return;
  lastOfflineBroadcastAt = Date.now();
  const list = Array.from(activeOfflineTransfers.values()).map((v) => v.state);
  window.dispatchEvent(new CustomEvent(OFFLINE_ACTIVE_PROGRESS_EVENT, { detail: list }));
}

function broadcastActiveOfflineTransfers(immediate = false): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const elapsed = now - lastOfflineBroadcastAt;
  if (immediate || elapsed >= 250) {
    if (offlineBroadcastTimer !== null) {
      window.clearTimeout(offlineBroadcastTimer);
      offlineBroadcastTimer = null;
    }
    flushOfflineTransfersBroadcast();
    return;
  }
  if (offlineBroadcastTimer === null) {
    offlineBroadcastTimer = window.setTimeout(() => {
      offlineBroadcastTimer = null;
      flushOfflineTransfersBroadcast();
    }, Math.max(20, 250 - elapsed));
  }
}

export function getActiveOfflineTransfers(): OfflineDownloadProgressState[] {
  return Array.from(activeOfflineTransfers.values()).map((v) => v.state);
}

export function cancelOfflineTransfer(key: string): void {
  const qIdx = offlineDownloadQueue.findIndex((j) => j.key === key);
  if (qIdx >= 0) {
    const [removed] = offlineDownloadQueue.splice(qIdx, 1);
    removed.resolve({ ok: false, error: 'Download cancelled' });
    activeOfflineTransfers.delete(key);
    refreshQueuedPositions();
    broadcastActiveOfflineTransfers(true);
    return;
  }
  const entry = activeOfflineTransfers.get(key);
  if (entry) {
    entry.state = { ...entry.state, status: 'cancelled' };
    try {
      entry.controller.abort();
    } catch {}
    activeOfflineTransfers.delete(key);
    refreshQueuedPositions();
    broadcastActiveOfflineTransfers(true);
  }
}

function readOfflineMetaSync(): OfflineVaultItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFLINE_VAULT_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.key === 'string') : [];
  } catch {
    return [];
  }
}

function writeOfflineMetaSync(items: OfflineVaultItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_VAULT_META_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(OFFLINE_VAULT_UPDATED_EVENT, { detail: items }));
  } catch {
    // ignore storage errors
  }
}

function openOfflineIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OFFLINE_VAULT_DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('downloads')) {
          db.createObjectStore('downloads', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('video_blobs')) {
          db.createObjectStore('video_blobs');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveBlobToOfflineIdb(blobKey: string, blob: Blob): Promise<void> {
  const db = await openOfflineIdb();
  if (!db || !blob || blob.size === 0) return;
  return new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction('video_blobs', 'readwrite');
      const store = tx.objectStore('video_blobs');
      const req = store.put(blob, blobKey);

      const handleErr = (err: unknown) => {
        const name = (err as { name?: string } | null)?.name || '';
        const msg = String((err as { message?: string } | null)?.message || err || '');
        if (/QuotaExceededError/i.test(name) || /quota|storage.*full|disk/i.test(msg)) {
          reject(new Error('Phone storage full — clear space & retry'));
        } else {
          resolve();
        }
      };

      req.onerror = () => handleErr(req.error);
      tx.onabort = () => handleErr(tx.error);
      tx.onerror = () => handleErr(tx.error);
      tx.oncomplete = () => resolve();
    } catch (err) {
      const name = (err as { name?: string } | null)?.name || '';
      if (/QuotaExceededError/i.test(name)) {
        reject(new Error('Phone storage full — clear space & retry'));
      } else {
        resolve();
      }
    }
  });
}

async function readBlobFromOfflineIdb(blobKey: string): Promise<Blob | null> {
  const db = await openOfflineIdb();
  if (!db || !blobKey) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('video_blobs', 'readonly');
      const req = tx.objectStore('video_blobs').get(blobKey);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteBlobFromOfflineIdb(blobKey: string): Promise<void> {
  const db = await openOfflineIdb();
  if (!db || !blobKey) return;
  try {
    const tx = db.transaction('video_blobs', 'readwrite');
    tx.objectStore('video_blobs').delete(blobKey);
  } catch {}
}

const OFFLINE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

function isOfflineItemExpired(item: OfflineVaultItem, now = Date.now()): boolean {
  const expiresAt = Number(item.expiresAt);
  if (Number.isFinite(expiresAt) && expiresAt > 0) return now > expiresAt;
  const dlAt = Number(item.downloadedAt) || 0;
  return dlAt > 0 && now - dlAt > OFFLINE_EXPIRY_MS;
}

function pruneExpiredOfflineMetaSync(): { active: OfflineVaultItem[]; expired: OfflineVaultItem[] } {
  const all = readOfflineMetaSync();
  const now = Date.now();
  const active: OfflineVaultItem[] = [];
  const expired: OfflineVaultItem[] = [];
  for (const item of all) {
    if (isOfflineItemExpired(item, now)) expired.push(item);
    else active.push(item);
  }
  if (expired.length > 0) {
    writeOfflineMetaSync(active);
  }
  return { active, expired };
}

export function getOfflineDownloadsSync(): OfflineVaultItem[] {
  return pruneExpiredOfflineMetaSync().active.sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export async function getOfflineDownloads(): Promise<OfflineVaultItem[]> {
  const { active: local, expired: localExpired } = pruneExpiredOfflineMetaSync();
  if (localExpired.length > 0) {
    void Promise.all(localExpired.map((item) => deleteOfflineDownload(item.key)));
  }
  const db = await openOfflineIdb();
  if (!db) return local.sort((a, b) => b.downloadedAt - a.downloadedAt);

  return new Promise((resolve) => {
    try {
      const tx = db.transaction('downloads', 'readonly');
      const store = tx.objectStore('downloads');
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as OfflineVaultItem[]) : [];
        if (rows.length > 0) {
          const now = Date.now();
          const activeRows: OfflineVaultItem[] = [];
          const expiredRows: OfflineVaultItem[] = [];
          for (const row of rows) {
            if (isOfflineItemExpired(row, now)) expiredRows.push(row);
            else activeRows.push(row);
          }
          if (expiredRows.length > 0) {
            void Promise.all(expiredRows.map((item) => deleteOfflineDownload(item.key)));
          }
          writeOfflineMetaSync(activeRows);
          resolve(activeRows.sort((a, b) => b.downloadedAt - a.downloadedAt));
        } else {
          resolve(local.sort((a, b) => b.downloadedAt - a.downloadedAt));
        }
      };
      req.onerror = () => resolve(local.sort((a, b) => b.downloadedAt - a.downloadedAt));
    } catch {
      resolve(local.sort((a, b) => b.downloadedAt - a.downloadedAt));
    }
  });
}

async function saveOfflineItemMeta(item: OfflineVaultItem): Promise<void> {
  const existing = readOfflineMetaSync().filter((x) => x.key !== item.key);
  const next = [item, ...existing];
  writeOfflineMetaSync(next);

  const db = await openOfflineIdb();
  if (!db) return;
  try {
    const tx = db.transaction('downloads', 'readwrite');
    tx.objectStore('downloads').put(item);
  } catch {
    // ignore idb errors
  }
}

export async function deleteOfflineDownload(key: string): Promise<OfflineVaultItem[]> {
  const current = readOfflineMetaSync();
  const target = current.find((x) => x.key === key);
  const next = current.filter((x) => x.key !== key);
  writeOfflineMetaSync(next);

  if (target) {
    void deleteBlobFromOfflineIdb(target.cachedVideoUrl);
    if (target.cachedAudioUrl) void deleteBlobFromOfflineIdb(target.cachedAudioUrl);
    if (target.cachedSubUrl) void deleteBlobFromOfflineIdb(target.cachedSubUrl);
  }

  if (target && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(ASIAFLIX_OFFLINE_CACHE);
      await cache.delete(target.cachedVideoUrl);
      if (target.cachedAudioUrl) await cache.delete(target.cachedAudioUrl);
      if (target.cachedSubUrl) await cache.delete(target.cachedSubUrl);
    } catch {
      // ignore cache errors
    }
  }

  const db = await openOfflineIdb();
  if (db) {
    try {
      const tx = db.transaction('downloads', 'readwrite');
      tx.objectStore('downloads').delete(key);
    } catch {
      // ignore idb errors
    }
  }

  return next;
}

export async function clearAllOfflineDownloads(): Promise<OfflineVaultItem[]> {
  const current = readOfflineMetaSync();
  for (const target of current) {
    void deleteBlobFromOfflineIdb(target.cachedVideoUrl);
    if (target.cachedAudioUrl) void deleteBlobFromOfflineIdb(target.cachedAudioUrl);
    if (target.cachedSubUrl) void deleteBlobFromOfflineIdb(target.cachedSubUrl);
  }
  writeOfflineMetaSync([]);

  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(ASIAFLIX_OFFLINE_CACHE);
    } catch {}
  }

  const db = await openOfflineIdb();
  if (db) {
    try {
      const tx = db.transaction(['downloads', 'blobs'], 'readwrite');
      tx.objectStore('downloads').clear();
      tx.objectStore('blobs').clear();
    } catch {
      // ignore idb errors
    }
  }
  return [];
}

// =========================================================================
// 1B. REALISTIC 1 TB (1024 GB) APP STORAGE & NETWORK DATA TRACKER
// =========================================================================

export const APP_STORAGE_KEY = 'asiaflix_user_storage_v1';
export const APP_STORAGE_UPDATED_EVENT = 'asiaflix-app-storage-updated';
export const APP_STORAGE_MAX_MB = 1048576; // 1.00 TB limit (1024 * 1024 MB)

let persistentStorageRequested = false;
export function requestPersistentAppStorageSilently(): void {
  if (persistentStorageRequested || typeof navigator === 'undefined') return;
  persistentStorageRequested = true;
  try {
    const persistFn = (navigator.storage as StorageManager | undefined)?.persist;
    if (typeof persistFn === 'function') {
      void persistFn.call(navigator.storage).catch(() => {});
    }
  } catch {
    // ignore unsupported browsers
  }
}

if (typeof window !== 'undefined') {
  requestPersistentAppStorageSilently();
}

export interface AppStorageUsageRecord {
  streamCacheMB: number;
  audioVaultMB: number;
  updatedAt: number;
}

export interface AppStorageBreakdown {
  downloadsMB: number;
  streamCacheMB: number;
  audioVaultMB: number;
  usedMB: number;
  usedGB: number;
  freeGB: number;
  maxGB: number;
  usedPercent: number;
  isNearLimit: boolean; // >= 921.6 GB (>= 90% of 1 TB)
}

function readAppStorageUsageRecord(): AppStorageUsageRecord {
  if (typeof window === 'undefined') {
    return { streamCacheMB: 0, audioVaultMB: 0, updatedAt: Date.now() };
  }
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEY);
    if (!raw) return { streamCacheMB: 0, audioVaultMB: 0, updatedAt: Date.now() };
    const parsed = JSON.parse(raw) as Partial<AppStorageUsageRecord>;
    return {
      streamCacheMB: Math.max(0, Number(parsed?.streamCacheMB) || 0),
      audioVaultMB: Math.max(0, Number(parsed?.audioVaultMB) || 0),
      updatedAt: Number(parsed?.updatedAt) || Date.now(),
    };
  } catch {
    return { streamCacheMB: 0, audioVaultMB: 0, updatedAt: Date.now() };
  }
}

function writeAppStorageUsageRecord(rec: AppStorageUsageRecord): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(rec));
    window.dispatchEvent(new CustomEvent(APP_STORAGE_UPDATED_EVENT, { detail: rec }));
  } catch {
    // ignore storage errors
  }
}

export function trackStreamNetworkUsageMB(deltaMB: number): void {
  if (!Number.isFinite(deltaMB) || deltaMB <= 0) return;
  const cur = readAppStorageUsageRecord();
  // Cap rolling stream buffer at realistic 6.5 GB headroom within the 30 GB sandbox
  const nextStream = Math.min(6656, Number((cur.streamCacheMB + deltaMB).toFixed(3)));
  writeAppStorageUsageRecord({
    ...cur,
    streamCacheMB: nextStream,
    updatedAt: Date.now(),
  });
}

export function trackAudioVaultUsageMB(deltaMB: number): void {
  if (!Number.isFinite(deltaMB) || deltaMB <= 0) return;
  const cur = readAppStorageUsageRecord();
  const nextAudio = Math.min(4096, Number((cur.audioVaultMB + deltaMB).toFixed(3)));
  writeAppStorageUsageRecord({
    ...cur,
    audioVaultMB: nextAudio,
    updatedAt: Date.now(),
  });
}

export function getAppStorageBreakdown(offlineItems?: OfflineVaultItem[]): AppStorageBreakdown {
  const items = offlineItems ?? readOfflineMetaSync();
  const downloadsBytes = items.reduce((sum, item) => sum + Math.max(0, Number(item.sizeBytes) || 0), 0);
  const downloadsMB = downloadsBytes / (1024 * 1024);
  const rec = readAppStorageUsageRecord();
  const rawUsedMB = downloadsMB + rec.streamCacheMB + rec.audioVaultMB;
  const usedMB = Math.min(APP_STORAGE_MAX_MB, Math.max(0, rawUsedMB));
  const maxGB = 1024.0;
  const usedGB = usedMB / 1024;
  const freeGB = Math.max(0, maxGB - usedGB);
  const usedPercent = Math.min(100, Math.round((usedMB / APP_STORAGE_MAX_MB) * 100));
  return {
    downloadsMB,
    streamCacheMB: rec.streamCacheMB,
    audioVaultMB: rec.audioVaultMB,
    usedMB,
    usedGB,
    freeGB,
    maxGB,
    usedPercent,
    isNearLimit: usedGB >= 921.6,
  };
}

function deleteIdbDatabasePromise(dbName: string): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function cleanAppStorage(mode: 'cache' | 'full'): Promise<AppStorageBreakdown> {
  const cur = readAppStorageUsageRecord();

  if (mode === 'cache') {
    writeAppStorageUsageRecord({
      streamCacheMB: 0,
      audioVaultMB: cur.audioVaultMB,
      updatedAt: Date.now(),
    });
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => !k.toLowerCase().includes('offline_vault') && !k.toLowerCase().includes('offline-vault'))
            .map((k) => caches.delete(k))
        );
      } catch {}
    }
    return getAppStorageBreakdown();
  }

  // Full Clean: wipe stream cache, Fan-Dub IndexedDB vaults, SW runtime caches, AND all Offline Downloads
  await clearAllOfflineDownloads();
  await Promise.all([
    deleteIdbDatabasePromise('AsiaFlixFanDubVault_v3'),
    deleteIdbDatabasePromise('AsiaFlixEpisodeAudioStore_v4'),
    deleteIdbDatabasePromise('AsiaFlixEpisodeAudioStore_v5'),
    deleteIdbDatabasePromise('AsiaFlixAutoSubtitleVault'),
  ]);
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('asiaflix_auto_subtitle_vault_v1');
      const keysToClear: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.includes('archive_direct') || k.includes('okru_cache') || k.includes('wiki_v'))) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach((k) => localStorage.removeItem(k));
    } catch {}
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch {}
    }
  }
  writeAppStorageUsageRecord({
    streamCacheMB: 0,
    audioVaultMB: 0,
    updatedAt: Date.now(),
  });
  return getAppStorageBreakdown([]);
}

export function makeOfflineVaultKey(dramaId: string, epNum: number, track: string): string {
  return `${dramaId}::ep${epNum}::${track}`;
}

export async function resolveOfflineCachedStream(cacheUrl: string): Promise<string | null> {
  if (!cacheUrl) return null;
  try {
    const idbBlob = await readBlobFromOfflineIdb(cacheUrl);
    if (idbBlob && idbBlob.size > 0) {
      return URL.createObjectURL(idbBlob);
    }
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(ASIAFLIX_OFFLINE_CACHE);
      const match = await cache.match(cacheUrl);
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) return URL.createObjectURL(blob);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function formatBytesReadable(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

interface DownloadEpisodeOfflineParams {
  dramaId: string;
  dramaTitle: string;
  poster: string;
  epNum: number;
  track: string;
  quality: string;
  rawVideoUrl: string;
  rawAudioUrl?: string;
  rawSubUrl?: string;
  extraSubTracks?: Array<{ code: string; label: string; url: string }>;
  onProgress?: (pct: number) => void;
  onByteProgress?: (info: OfflineDownloadProgressState) => void;
  signal?: AbortSignal;
}

async function pumpOfflineDownloadQueue(): Promise<void> {
  if (isOfflineQueueRunning) return;
  const nextJob = offlineDownloadQueue.shift();
  if (!nextJob) return;
  isOfflineQueueRunning = true;
  refreshQueuedPositions();
  broadcastActiveOfflineTransfers();
  try {
    const result = await executeOfflineEpisodeDownload(nextJob.params);
    nextJob.resolve(result);
  } catch (err) {
    nextJob.resolve({ ok: false, error: err instanceof Error ? err.message : 'Download failed' });
  } finally {
    isOfflineQueueRunning = false;
    refreshQueuedPositions();
    broadcastActiveOfflineTransfers();
    void pumpOfflineDownloadQueue();
  }
}

export async function downloadEpisodeToOfflineVault(
  params: DownloadEpisodeOfflineParams
): Promise<{ ok: boolean; item?: OfflineVaultItem; error?: string }> {
  const normalizedParams: DownloadEpisodeOfflineParams = {
    ...params,
    quality: params.quality || '480p Saver',
  };
  const key = makeOfflineVaultKey(normalizedParams.dramaId, normalizedParams.epNum, normalizedParams.track);

  // If already queued, return its notice cleanly
  if (offlineDownloadQueue.some((j) => j.key === key)) {
    const pos = offlineDownloadQueue.findIndex((j) => j.key === key) + (isOfflineQueueRunning ? 2 : 1);
    return { ok: false, error: `Already queued (#${pos}).` };
  }

  // If another download is actively running, enqueue FIFO (max 1 active download)
  if (isOfflineQueueRunning) {
    return new Promise((resolve) => {
      const queuePosition = offlineDownloadQueue.length + 2;
      const controller = new AbortController();
      if (normalizedParams.signal) {
        normalizedParams.signal.addEventListener(
          'abort',
          () => cancelOfflineTransfer(key),
          { once: true }
        );
      }
      const queuedState: OfflineDownloadProgressState = {
        key,
        dramaId: normalizedParams.dramaId,
        dramaTitle: normalizedParams.dramaTitle,
        poster: normalizedParams.poster,
        epNum: normalizedParams.epNum,
        track: normalizedParams.track,
        quality: normalizedParams.quality,
        pct: 0,
        loadedBytes: 0,
        totalBytes: 0,
        speedBps: 0,
        status: 'queued',
        queuePosition,
        statusLabel: `Queued (#${queuePosition})`,
      };
      activeOfflineTransfers.set(key, { state: queuedState, controller });
      normalizedParams.onByteProgress?.(queuedState);
      offlineDownloadQueue.push({ key, params: normalizedParams, resolve });
      refreshQueuedPositions();
      broadcastActiveOfflineTransfers();
    });
  }

  return new Promise((resolve) => {
    offlineDownloadQueue.push({ key, params: normalizedParams, resolve });
    void pumpOfflineDownloadQueue();
  });
}

async function executeOfflineEpisodeDownload(
  params: DownloadEpisodeOfflineParams
): Promise<{ ok: boolean; item?: OfflineVaultItem; error?: string }> {
  const { dramaId, dramaTitle, poster, epNum, track, quality, rawVideoUrl, rawAudioUrl, rawSubUrl, extraSubTracks, onProgress, onByteProgress, signal } = params;
  const key = makeOfflineVaultKey(dramaId, epNum, track);
  const controller = new AbortController();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const pushState = (patch: Partial<OfflineDownloadProgressState>) => {
    const prev = activeOfflineTransfers.get(key)?.state || {
      key,
      dramaId,
      dramaTitle,
      poster,
      epNum,
      track,
      quality,
      pct: 1,
      loadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      status: 'downloading' as const,
    };
    const next = { ...prev, ...patch };
    activeOfflineTransfers.set(key, { state: next, controller });
    onProgress?.(next.pct);
    onByteProgress?.(next);
    broadcastActiveOfflineTransfers();
  };

  try {
    requestPersistentAppStorageSilently();
    try {
      void navigator.storage?.persist?.().catch(() => false);
    } catch {
      // ignore storage persist rejection
    }
    pushState({ pct: 1, status: 'downloading' });
    // Upfront quota check to avoid hanging at 90%+ when phone storage is full
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        const quota = typeof est.quota === 'number' ? est.quota : 0;
        const usage = typeof est.usage === 'number' ? est.usage : 0;
        if (quota > 0 && quota - usage < 50 * 1024 * 1024) {
          activeOfflineTransfers.delete(key);
          broadcastActiveOfflineTransfers(true);
          return {
            ok: false,
            error: 'Low device storage space (less than 50 MB available). Clear old downloads or cache and try again.',
          };
        }
      } catch {
        // Ignore browsers that block storage estimate
      }
    }

    pushState({ pct: 3, status: 'downloading' });
    let targetVideoUrl = rawVideoUrl;
    const meta = resolveUniversalVideoSource(rawVideoUrl, 0);
    const qLower = (quality || '').toLowerCase();
    const wantHeight =
      qLower.includes('144') || qLower.includes('240') || qLower.includes('lowest') || qLower.includes('mobile')
        ? 240
        : qLower.includes('360') || qLower.includes('low')
        ? 360
        : qLower.includes('480') || qLower.includes('sd') || qLower.includes('saver')
        ? 480
        : qLower.includes('720') || qLower.includes('hd')
        ? 720
        : 1080;

    const inferHeightFromText = (label?: string, urlStr?: string): number => {
      const hay = `${label || ''} ${urlStr || ''}`.toLowerCase();
      if (/(?:^|\D)(144)(?:p|\D|$)/.test(hay)) return 144;
      if (/(?:^|\D)(240)(?:p|\D|$)|lowest|mobile/.test(hay)) return 240;
      if (/(?:^|\D)(360)(?:p|\D|$)|\blow\b/.test(hay)) return 360;
      if (/(?:^|\D)(480)(?:p|\D|$)|\bsd\b|saver/.test(hay)) return 480;
      if (/(?:^|\D)(720)(?:p|\D|$)|\bhd\b/.test(hay)) return 720;
      if (/(?:^|\D)(1080)(?:p|\D|$)|\bfull\b|\bfhd\b/.test(hay)) return 1080;
      return 0;
    };

    const pickStrictQuality = <T extends { height: number; bandwidth?: number }>(list: T[]): T => {
      const withHeight = list.filter((s) => s.height > 0);
      const underOrEqual = withHeight
        .filter((s) => s.height <= wantHeight)
        .sort((a, b) => b.height - a.height || (a.bandwidth || 0) - (b.bandwidth || 0));
      if (underOrEqual.length > 0) return underOrEqual[0];
      if (withHeight.length > 0) {
        return [...withHeight].sort((a, b) => a.height - b.height || (a.bandwidth || 0) - (b.bandwidth || 0))[0];
      }
      return [...list].sort((a, b) => (a.bandwidth || 0) - (b.bandwidth || 0))[0];
    };

    const unwrapProxyUrl = (candidate: string): string => {
      if (!candidate.includes('/api/okru-proxy')) return candidate;
      try {
        const parsed = new URL(
          candidate,
          typeof window !== 'undefined' ? window.location.origin : 'https://localhost'
        );
        const inner = parsed.searchParams.get('url');
        if (inner && /^https?:\/\//i.test(inner)) return inner;
      } catch {}
      return candidate;
    };

    const isHlsUrl = (u?: string): boolean => {
      if (!u) return false;
      const unwrapped = unwrapProxyUrl(u);
      return /\.m3u8(\?|$)/i.test(unwrapped) || /mpegurl/i.test(u);
    };

    if (meta.asyncProvider?.provider === 'archive') {
      const multi = await resolveArchiveOrgMultiQualityStreams(meta.asyncProvider.id);
      if (multi.length > 0) {
        const progressiveOnly = multi.filter((s) => !isHlsUrl(s.url));
        const pool = progressiveOnly.length > 0 ? progressiveOnly : multi;
        const normalizedMulti = pool.map((s) => ({
          ...s,
          height: s.height || inferHeightFromText(`${s.quality || ''} ${s.label || ''}`, s.url),
          bandwidth: s.sizeBytes || 0,
        }));
        const picked = pickStrictQuality(normalizedMulti);
        if (picked?.url) targetVideoUrl = picked.url;
      } else {
        const direct = await resolveArchiveOrgDirectStream(meta.asyncProvider.id);
        if (direct) targetVideoUrl = direct;
      }
    } else if (meta.asyncProvider?.provider === 'okru' || meta.asyncProvider?.provider === 'vk') {
      const extracted = await resolveOkRuOrVkNativeStream(meta.asyncProvider.rawUrl);
      if (extracted.ok && extracted.streams.length > 0) {
        const progressiveOnly = extracted.streams.filter(
          (s) => !isHlsUrl(s.proxiedUrl) && !isHlsUrl(s.url)
        );
        if (progressiveOnly.length === 0) {
          activeOfflineTransfers.delete(key);
          broadcastActiveOfflineTransfers();
          return {
            ok: false,
            error: 'No direct MP4 stream available for offline save (HLS playlist cannot be saved as a single file).',
          };
        }
        const picked = pickStrictQuality(
          progressiveOnly.map((s) => ({
            ...s,
            height: s.height || inferHeightFromText(`${s.quality || ''} ${s.label || ''}`, s.url),
          }))
        );
        if (picked?.proxiedUrl) targetVideoUrl = picked.proxiedUrl;
        else if (picked?.url) targetVideoUrl = picked.url;
      }
    } else if (meta.type === 'video' && meta.src) {
      targetVideoUrl = meta.src;
    }

    let hlsMode = false;
    if (/\.m3u8(\?|$)/i.test(unwrapProxyUrl(targetVideoUrl))) {
      try {
        const m3u8FetchUrl = buildProxiedMediaUrl(targetVideoUrl);
        const realBaseUrl = unwrapProxyUrl(targetVideoUrl);
        const manifestRes = await fetch(m3u8FetchUrl, { signal: controller.signal });
        if (manifestRes.ok) {
          const manifestText = await manifestRes.text();
          if (manifestText.includes('#EXT-X-STREAM-INF')) {
            const lines = manifestText.split(/\r?\n/);
            const variants: Array<{ height: number; bandwidth: number; url: string }> = [];
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i].trim();
              if (line.startsWith('#EXT-X-STREAM-INF')) {
                const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
                const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
                const height = resMatch ? Number(resMatch[1]) : 0;
                const bandwidth = bwMatch ? Number(bwMatch[1]) : 0;
                const nextLine = (lines[i + 1] || '').trim();
                if (nextLine && !nextLine.startsWith('#')) {
                  try {
                    const resolvedVariant = new URL(nextLine, realBaseUrl).toString();
                    variants.push({ height, bandwidth, url: resolvedVariant });
                  } catch {}
                }
              }
            }
            if (variants.length > 0) {
              targetVideoUrl = pickStrictQuality(variants).url;
            }
          }
        }
      } catch {
        // fallback to original m3u8
      }
      hlsMode = isHlsUrl(targetVideoUrl);
    }

    if (!/^https?:\/\/|^\//i.test(targetVideoUrl)) {
      activeOfflineTransfers.delete(key);
      broadcastActiveOfflineTransfers();
      return { ok: false, error: 'No direct stream URL available to download offline.' };
    }

    // Helper: download full paired Fan-Dub audio with progress reporting
    const fetchFullFanDubAudio = async (audioEndpoint: string): Promise<Blob | null> => {
      const audioAc = new AbortController();
      const onMainAbort = () => {
        try {
          audioAc.abort();
        } catch {}
      };
      controller.signal.addEventListener('abort', onMainAbort, { once: true });
      const tenMinTimer = window.setTimeout(() => {
        try {
          audioAc.abort();
        } catch {}
      }, 10 * 60 * 1000);
      try {
        const resp = await fetch(audioEndpoint, { signal: audioAc.signal });
        if (!resp.ok && resp.status !== 206) return null;
        const aType = (resp.headers.get('content-type') || '').toLowerCase();
        if (aType.includes('text/html') || aType.includes('mpegurl') || aType.includes('application/json')) return null;
        const aTotal = Number(resp.headers.get('content-length') || 0);
        if (resp.body && typeof resp.body.getReader === 'function') {
          const reader = resp.body.getReader();
          const aChunks: Uint8Array[] = [];
          let aGot = 0;
          let lastAudPush = Date.now();
          while (true) {
            if (controller.signal.aborted) throw new Error('Download paused/cancelled');
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              aChunks.push(value);
              aGot += value.byteLength;
              const now = Date.now();
              if (now - lastAudPush >= 180) {
                lastAudPush = now;
                const audPct =
                  aTotal > 0
                    ? Math.min(18, 4 + Math.round((aGot / aTotal) * 14))
                    : Math.min(17, 4 + Math.round(aGot / (1024 * 1024)));
                pushState({
                  pct: audPct,
                  loadedBytes: aGot,
                  totalBytes: Math.max(aTotal, aGot),
                  status: 'downloading',
                  statusLabel: 'Saving Hindi Fan-Dub Audio...',
                });
              }
            }
          }
          const b = new Blob(aChunks as BlobPart[], { type: aType || 'audio/mp4' });
          return b.size > 10_000 ? b : null;
        }
        const b = await resp.blob();
        const bType = (b?.type || '').toLowerCase();
        if (!b || b.size <= 10_000 || bType.includes('text/html')) return null;
        return b;
      } catch {
        if (controller.signal.aborted) throw new Error('Download paused/cancelled');
        return null;
      } finally {
        window.clearTimeout(tenMinTimer);
        controller.signal.removeEventListener('abort', onMainAbort);
      }
    };

    // STEP 1: GUARANTEED FAN-DUB AUDIO FIRST (3 fallback paths × 3 retries each — NEVER silently fall back to original audio!)
    let cachedAudioUrl: string | undefined;
    let savedAudioBytes = 0;
    const isFanDubTrackWanted = Boolean(rawAudioUrl && /^https?:\/\//i.test(rawAudioUrl));
    if (isFanDubTrackWanted && rawAudioUrl) {
      pushState({
        pct: 4,
        loadedBytes: 0,
        totalBytes: 0,
        status: 'downloading',
        statusLabel: 'Saving Hindi Fan-Dub Audio...',
      });
      const audioCandidates: string[] = [];
      try {
        const audioRes = await resolveExternalAudioStream(rawAudioUrl);
        if (audioRes.ok && audioRes.src) {
          audioCandidates.push(audioRes.src);
          const proxiedResolved = audioRes.src.includes('/api/okru-proxy')
            ? audioRes.src
            : `/api/okru-proxy?mode=download&url=${encodeURIComponent(audioRes.src)}`;
          if (!audioCandidates.includes(proxiedResolved)) audioCandidates.push(proxiedResolved);
        }
      } catch {
        // continue with raw proxied fallbacks
      }
      const rawProxied = `/api/okru-proxy?mode=download&url=${encodeURIComponent(buildProxiedMediaUrl(rawAudioUrl).replace(/^\/api\/okru-proxy\?.*url=([^&]+).*$/, (_, u) => decodeURIComponent(u)))}`;
      if (!audioCandidates.includes(rawProxied)) audioCandidates.push(rawProxied);
      const rawDirectProxy = `/api/okru-proxy?mode=download&url=${encodeURIComponent(rawAudioUrl)}`;
      if (!audioCandidates.includes(rawDirectProxy)) audioCandidates.push(rawDirectProxy);

      let verifiedAudioBlob: Blob | null = null;
      for (const candidate of audioCandidates.slice(0, 3)) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          if (controller.signal.aborted) throw new Error('Download paused/cancelled');
          try {
            const candidateBlob = await fetchFullFanDubAudio(candidate);
            if (candidateBlob && candidateBlob.size > 10_000) {
              const head = await candidateBlob.slice(0, 64).text().catch(() => '');
              if (!/<!doctype html|<html/i.test(head)) {
                verifiedAudioBlob = candidateBlob;
                break;
              }
            }
          } catch (err) {
            if (controller.signal.aborted) throw err;
          }
          await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
        }
        if (verifiedAudioBlob) break;
      }

      if (!verifiedAudioBlob) {
        activeOfflineTransfers.delete(key);
        broadcastActiveOfflineTransfers(true);
        return {
          ok: false,
          error: 'Fan-Dub audio could not be downloaded. Please check connection and tap Retry.',
        };
      }

      const offlineAudioIdbKey = `offline_audio::${key}`;
      savedAudioBytes = verifiedAudioBlob.size;
      cachedAudioUrl = offlineAudioIdbKey;
      await saveBlobToOfflineIdb(offlineAudioIdbKey, verifiedAudioBlob);
    }

    pushState({ pct: isFanDubTrackWanted ? 20 : 8, loadedBytes: savedAudioBytes, statusLabel: 'Downloading video...' });
    const cacheSafeVideoUrl = buildProxiedMediaUrl(targetVideoUrl);
    const downloadProxyUrl = targetVideoUrl.includes('/api/okru-proxy')
      ? targetVideoUrl
      : `/api/okru-proxy?mode=download&url=${encodeURIComponent(targetVideoUrl)}`;

    // HLS .m3u8 -> IndexedDB offline video blob downloader (batches of 3 segments, 2x retry per segment)
    const downloadHlsToOfflineBlob = async (playlistUrl: string): Promise<{ blob: Blob; sizeBytes: number }> => {
      const realBase = unwrapProxyUrl(playlistUrl);
      const manifestFetchUrl = buildProxiedMediaUrl(playlistUrl);
      const res = await fetch(manifestFetchUrl, { signal: controller.signal });
      if (!res.ok) throw new Error(`HLS playlist HTTP ${res.status}`);
      const text = await res.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const segUrls: string[] = [];
      for (const line of lines) {
        if (line.startsWith('#')) continue;
        try {
          segUrls.push(new URL(line, realBase).toString());
        } catch {
          // ignore malformed segment line
        }
      }
      if (segUrls.length === 0) {
        throw new Error('HLS playlist contains no downloadable video segments.');
      }
      const segBlobs = new Array<Blob>(segUrls.length);
      let completedSegs = 0;
      let totalSegBytes = 0;
      const startPct = isFanDubTrackWanted ? 20 : 8;
      const spanPct = 95 - startPct;
      let nextIdx = 0;
      const fetchSeg = async (idx: number) => {
        const segUrl = segUrls[idx];
        const candidates = [
          segUrl,
          `/api/okru-proxy?mode=download&url=${encodeURIComponent(segUrl)}`,
        ];
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          for (const c of candidates) {
            if (controller.signal.aborted) throw new Error('Download paused/cancelled');
            try {
              const r = await fetch(c, { signal: controller.signal });
              if (!r.ok && r.status !== 206) throw new Error(`Seg ${idx} HTTP ${r.status}`);
              const b = await r.blob();
              if (!b || b.size === 0) throw new Error(`Seg ${idx} empty`);
              segBlobs[idx] = b;
              completedSegs += 1;
              totalSegBytes += b.size;
              const pct = Math.min(95, startPct + Math.round((completedSegs / segUrls.length) * spanPct));
              pushState({
                pct,
                loadedBytes: savedAudioBytes + totalSegBytes,
                totalBytes: savedAudioBytes + Math.round((totalSegBytes / Math.max(1, completedSegs)) * segUrls.length),
                status: 'downloading',
                statusLabel: `Downloading video (${completedSegs}/${segUrls.length})...`,
              });
              return;
            } catch (e) {
              if (controller.signal.aborted) throw e;
              lastErr = e;
            }
          }
          await new Promise((r) => window.setTimeout(r, 350 * (attempt + 1)));
        }
        throw lastErr instanceof Error ? lastErr : new Error(`Segment ${idx} failed`);
      };
      const workerCount = Math.min(3, segUrls.length);
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (true) {
            if (controller.signal.aborted) throw new Error('Download paused/cancelled');
            const myIdx = nextIdx;
            nextIdx += 1;
            if (myIdx >= segUrls.length) break;
            await fetchSeg(myIdx);
          }
        })
      );
      const merged = new Blob(segBlobs, { type: 'video/mp2t' });
      return { blob: merged, sizeBytes: merged.size };
    };

    const fetchWithFallback = async (urlToFetch: string, init?: RequestInit): Promise<Response> => {
      const candidateUrls = [
        urlToFetch,
        urlToFetch.includes('/api/okru-proxy')
          ? urlToFetch
          : `/api/okru-proxy?mode=download&url=${encodeURIComponent(urlToFetch)}`,
      ];
      let lastErr: unknown = new Error('Download failed');
      for (const candidate of candidateUrls) {
        try {
          const res = await fetch(candidate, { ...(init || {}), signal: controller.signal });
          if (res.ok || res.status === 206) return res;
          lastErr = new Error(`HTTP ${res.status}`);
        } catch (err) {
          if (controller.signal.aborted) throw err;
          lastErr = err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch stream');
    };

    // Race direct vs download proxy probe cleanly (fast 3s timeout) + check Byte-Range support for parallel chunking
    let bestVideoEndpoint = cacheSafeVideoUrl;
    let totalBytesKnown = 0;
    let supportsParallelRanges = false;
    let detectedContentType = 'video/mp4';

    const probeCandidates = Array.from(new Set([cacheSafeVideoUrl, downloadProxyUrl])).filter(Boolean);
    const probeControllers: AbortController[] = [];
    const runProbe = async (candidate: string) => {
      const pCtrl = new AbortController();
      probeControllers.push(pCtrl);
      const onOuterAbort = () => pCtrl.abort();
      controller.signal.addEventListener('abort', onOuterAbort, { once: true });
      const timeoutId = window.setTimeout(() => pCtrl.abort(), 3000);
      try {
        const probeRes = await fetch(candidate, {
          headers: { Range: 'bytes=0-0' },
          signal: pCtrl.signal,
        });
        if (!(probeRes.status === 206 || probeRes.ok)) {
          throw new Error(`Probe HTTP ${probeRes.status}`);
        }
        const ct = probeRes.headers.get('content-type') || 'video/mp4';
        const cr = probeRes.headers.get('content-range') || '';
        const totalMatch = cr.match(/\/(\d+)$/);
        const known = totalMatch?.[1]
          ? Number(totalMatch[1]) || 0
          : Number(probeRes.headers.get('content-length') || 0);
        const parallelOk = probeRes.status === 206 && known > 4 * 1024 * 1024;
        try {
          await probeRes.body?.cancel();
        } catch {}
        return { candidate, ct, known, parallelOk };
      } finally {
        window.clearTimeout(timeoutId);
        controller.signal.removeEventListener('abort', onOuterAbort);
      }
    };

    try {
      const winner = await Promise.any(probeCandidates.map((c) => runProbe(c)));
      bestVideoEndpoint = winner.candidate;
      detectedContentType = winner.ct;
      totalBytesKnown = winner.known;
      supportsParallelRanges = winner.parallelOk;
      probeControllers.forEach((p) => {
        try {
          p.abort();
        } catch {}
      });
    } catch {
      if (controller.signal.aborted) throw new Error('Download paused/cancelled');
    }

    let finalSizeBytes = 0;
    let mergedBlob: Blob;

    // 1s rolling window speed tracker so speed NEVER hangs at 0.0 MB/s
    let windowBytes = 0;
    let windowStartMs = Date.now();
    let totalReceived = 0;
    let lastSpeedBps = 256 * 1024;
    let lastPushAt = Date.now();

    const recordProgressSample = (chunkLen: number, knownTotal: number, force = false) => {
      totalReceived += chunkLen;
      windowBytes += chunkLen;
      const now = Date.now();
      const windowElapsedSec = (now - windowStartMs) / 1000;
      if (windowElapsedSec >= 0.6) {
        lastSpeedBps = Math.max(1024, Math.round(windowBytes / windowElapsedSec));
        windowBytes = 0;
        windowStartMs = now;
      } else if (now - lastPushAt >= 200 && totalReceived > 0 && lastSpeedBps <= 0) {
        lastSpeedBps = Math.round(totalReceived / Math.max(0.25, (now - windowStartMs) / 1000));
      }
      if (force || now - lastPushAt >= 250) {
        lastPushAt = now;
        const pct =
          knownTotal > 0
            ? Math.min(rawAudioUrl ? 84 : 92, Math.max(9, 8 + Math.round((totalReceived / knownTotal) * (rawAudioUrl ? 76 : 84))))
            : Math.min(rawAudioUrl ? 82 : 90, 12 + Math.round(totalReceived / (1024 * 1024)));
        pushState({
          pct,
          loadedBytes: totalReceived,
          totalBytes: knownTotal,
          speedBps: lastSpeedBps,
          status: 'downloading',
          statusLabel: 'Saving video...',
        });
      }
    };

    let parallelSucceeded = false;
    let parallelBlobs: Blob[] = [];

    const isMobileClientCheck =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));

    if (supportsParallelRanges && totalBytesKnown > 4 * 1024 * 1024) {
      try {
        const netConn = (typeof navigator !== 'undefined' ? (navigator as any).connection : undefined) as
          | { downlink?: number; effectiveType?: string; saveData?: boolean }
          | undefined;
        const isSaveData = Boolean(netConn?.saveData);
        const effType = String(netConn?.effectiveType || '').toLowerCase();
        const downlink = Number(netConn?.downlink || 0);
        const workerCount =
          isSaveData || effType === '3g' || effType === '2g' || effType === 'slow-2g'
            ? 2
            : downlink >= 8 || !isMobileClientCheck
            ? 6
            : 4;

        // Sliding 4 MB chunk queue: converts each completed slice to a Blob and drops raw Uint8Arrays immediately
        const CHUNK_SIZE = 4 * 1024 * 1024;
        const ranges: Array<{ idx: number; start: number; end: number }> = [];
        for (let start = 0, idx = 0; start < totalBytesKnown; start += CHUNK_SIZE, idx += 1) {
          ranges.push({
            idx,
            start,
            end: Math.min(totalBytesKnown - 1, start + CHUNK_SIZE - 1),
          });
        }

        const partResults = new Array<Blob>(ranges.length);
        let nextRangeIndex = 0;

        const fetchChunkWithRetry = async (r: { idx: number; start: number; end: number }): Promise<Blob> => {
          let lastChunkErr: unknown;
          for (let attempt = 0; attempt < 2; attempt += 1) {
            if (controller.signal.aborted) throw new Error('Download paused/cancelled');
            try {
              const resp = await fetch(bestVideoEndpoint, {
                headers: { Range: `bytes=${r.start}-${r.end}` },
                signal: controller.signal,
              });
              if (!resp.ok && resp.status !== 206) {
                throw new Error(`Chunk ${r.idx} HTTP ${resp.status}`);
              }
              if (resp.body && typeof resp.body.getReader === 'function') {
                const reader = resp.body.getReader();
                const subChunks: Uint8Array[] = [];
                let chunkReceived = 0;
                try {
                  while (true) {
                    if (controller.signal.aborted) throw new Error('Download paused/cancelled');
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (value && value.byteLength > 0) {
                      subChunks.push(value);
                      chunkReceived += value.byteLength;
                      recordProgressSample(value.byteLength, totalBytesKnown);
                    }
                  }
                  const sliceBlob = new Blob(subChunks as BlobPart[], { type: detectedContentType });
                  subChunks.length = 0;
                  return sliceBlob;
                } catch (readErr) {
                  if (chunkReceived > 0) {
                    totalReceived = Math.max(0, totalReceived - chunkReceived);
                  }
                  throw readErr;
                }
              } else {
                const b = await resp.blob();
                recordProgressSample(b.size, totalBytesKnown, false);
                return b;
              }
            } catch (err) {
              if (controller.signal.aborted) throw err;
              lastChunkErr = err;
            }
          }
          throw lastChunkErr instanceof Error ? lastChunkErr : new Error(`Chunk ${r.idx} failed`);
        };

        const activeWorkers = Math.min(workerCount, ranges.length);
        await Promise.all(
          Array.from({ length: activeWorkers }, async () => {
            while (true) {
              if (controller.signal.aborted) throw new Error('Download paused/cancelled');
              const myIdx = nextRangeIndex;
              nextRangeIndex += 1;
              if (myIdx >= ranges.length) break;
              const rangeItem = ranges[myIdx];
              partResults[rangeItem.idx] = await fetchChunkWithRetry(rangeItem);
            }
          })
        );

        parallelBlobs = partResults;
        parallelSucceeded =
          parallelBlobs.length === ranges.length &&
          parallelBlobs.every((b) => b instanceof Blob) &&
          totalReceived > 0;
        if (parallelSucceeded) {
          recordProgressSample(0, totalBytesKnown, true);
        }
      } catch (err) {
        if (controller.signal.aborted) throw err;
        parallelSucceeded = false;
        totalReceived = 0;
        windowBytes = 0;
        windowStartMs = Date.now();
      }
    }

    if (hlsMode) {
      const hlsRes = await downloadHlsToOfflineBlob(targetVideoUrl);
      mergedBlob = hlsRes.blob;
      finalSizeBytes = hlsRes.sizeBytes;
    } else if (parallelSucceeded) {
      finalSizeBytes = totalReceived;
      mergedBlob = new Blob(parallelBlobs, { type: detectedContentType });
    } else {
      // Progressive download with automatic Range-header resume + 3x exponential-backoff retries
      const resumeChunks: Blob[] = [];
      let receivedSoFar = 0;
      let knownTotal = totalBytesKnown;
      let contentType = detectedContentType || 'video/mp4';
      let lastErr: unknown = new Error('Download failed');
      let completed = false;

      for (let retry = 0; retry < 3 && !completed; retry += 1) {
        if (controller.signal.aborted) throw new Error('Download paused/cancelled');
        try {
          const headers: Record<string, string> = {};
          if (receivedSoFar > 0) headers.Range = `bytes=${receivedSoFar}-`;
          const videoResp = await fetchWithFallback(bestVideoEndpoint, { headers });
          contentType = videoResp.headers.get('content-type') || contentType;
          const cr = videoResp.headers.get('content-range') || '';
          const crMatch = cr.match(/\/(\d+)$/);
          if (crMatch?.[1]) {
            knownTotal = Number(crMatch[1]) || knownTotal;
          } else if (receivedSoFar === 0) {
            knownTotal = Number(videoResp.headers.get('content-length') || knownTotal || 0);
          }

          if (receivedSoFar > 0 && videoResp.status === 200) {
            // Server ignored Range header; restart buffer cleanly
            resumeChunks.length = 0;
            receivedSoFar = 0;
            totalReceived = 0;
          }

          if (videoResp.body && typeof videoResp.body.getReader === 'function') {
            const reader = videoResp.body.getReader();
            const partArrays: Uint8Array[] = [];
            try {
              while (true) {
                if (controller.signal.aborted) throw new Error('Download paused/cancelled');
                const { done, value } = await reader.read();
                if (done) break;
                if (value && value.byteLength > 0) {
                  partArrays.push(value);
                  receivedSoFar += value.byteLength;
                  recordProgressSample(value.byteLength, knownTotal);
                }
              }
              if (partArrays.length > 0) {
                resumeChunks.push(new Blob(partArrays as BlobPart[], { type: contentType }));
                partArrays.length = 0;
              }
              completed = true;
            } catch (readErr) {
              if (partArrays.length > 0) {
                resumeChunks.push(new Blob(partArrays as BlobPart[], { type: contentType }));
                partArrays.length = 0;
              }
              throw readErr;
            }
          } else {
            const b = await videoResp.blob();
            resumeChunks.push(b);
            receivedSoFar += b.size;
            recordProgressSample(b.size, Math.max(knownTotal, receivedSoFar), true);
            completed = true;
          }
        } catch (err) {
          if (controller.signal.aborted) throw err;
          lastErr = err;
          if (retry < 2) {
            pushState({
              statusLabel: `Reconnecting video (${retry + 2}/3)...`,
              loadedBytes: savedAudioBytes + receivedSoFar,
              totalBytes: savedAudioBytes + knownTotal,
            });
            await new Promise((r) => window.setTimeout(r, 700 * Math.pow(2, retry)));
          }
        }
      }

      if (!completed && resumeChunks.length === 0) {
        throw lastErr instanceof Error ? lastErr : new Error('Failed to download video stream');
      }
      mergedBlob = new Blob(resumeChunks, { type: contentType });
      finalSizeBytes = mergedBlob.size;
    }

    const contentLength = Math.max(totalBytesKnown, finalSizeBytes);

    // Reject broken .m3u8 text, HTML error pages, or tiny (< 1 MB) payloads
    const blobMime = (mergedBlob.type || detectedContentType || '').toLowerCase();
    const isBadMime =
      !hlsMode &&
      (blobMime.includes('text/plain') ||
        blobMime.includes('text/html') ||
        blobMime.includes('mpegurl') ||
        blobMime.includes('application/json'));
    let startsLikeM3u8 = false;
    if (!hlsMode) {
      try {
        const headText = await mergedBlob.slice(0, 16).text();
        startsLikeM3u8 = headText.trimStart().startsWith('#EXTM3U');
      } catch {}
    }

    if (isBadMime || startsLikeM3u8 || mergedBlob.size < 1024 * 1024) {
      activeOfflineTransfers.delete(key);
      broadcastActiveOfflineTransfers();
      return {
        ok: false,
        error:
          isBadMime || startsLikeM3u8
            ? 'Invalid playlist/text response received instead of MP4 video. Offline save cancelled.'
            : 'Downloaded file is too small (< 1 MB) to be a valid offline episode.',
      };
    }

    pushState({
      pct: 96,
      loadedBytes: savedAudioBytes + finalSizeBytes,
      totalBytes: savedAudioBytes + Math.max(contentLength, finalSizeBytes),
      statusLabel: 'Finalizing video...',
    });
    // Store single copy in IndexedDB ONLY
    await saveBlobToOfflineIdb(cacheSafeVideoUrl, mergedBlob);
    finalSizeBytes += savedAudioBytes;

    const fetchOptionalWithTimeout = async (url: string, timeoutMs = 30000): Promise<Blob | null> => {
      const ac = new AbortController();
      const timer = window.setTimeout(() => {
        try {
          ac.abort();
        } catch {}
      }, timeoutMs);
      try {
        const resp = await fetch(url, { signal: ac.signal });
        if (!resp.ok) return null;
        const b = await resp.blob();
        return b && b.size > 0 ? b : null;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    };

    // Fan-Dub audio was already downloaded & verified before the video step (guaranteed sync!)

    pushState({
      pct: 98,
      loadedBytes: finalSizeBytes,
      totalBytes: Math.max(contentLength, finalSizeBytes),
      statusLabel: 'Saving subtitles...',
    });

    let cachedSubUrl: string | undefined;
    const cachedSubTracks: Array<{ code: string; label: string; url: string }> = [];
    const seenSubUrls = new Set<string>();
    const candidateSubTracks: Array<{ code: string; label: string; url: string }> = [];
    if (rawSubUrl && /^https?:\/\//i.test(rawSubUrl)) {
      candidateSubTracks.push({ code: 'default', label: 'Default', url: rawSubUrl });
    }
    if (Array.isArray(extraSubTracks)) {
      for (const st of extraSubTracks) {
        if (st && st.url && /^https?:\/\//i.test(st.url) && !candidateSubTracks.some((c) => c.url === st.url)) {
          candidateSubTracks.push(st);
        }
      }
    }

    for (const subTrack of candidateSubTracks.slice(0, 8)) {
      if (seenSubUrls.has(subTrack.url)) continue;
      seenSubUrls.add(subTrack.url);
      try {
        const subFetchUrl = normalizeSubtitleUrl(subTrack.url);
        const subBlob = await fetchOptionalWithTimeout(subFetchUrl, 8000);
        if (subBlob && subBlob.size > 0) {
          finalSizeBytes += subBlob.size;
          await saveBlobToOfflineIdb(subTrack.url, subBlob);
          if (!cachedSubUrl) cachedSubUrl = subTrack.url;
          cachedSubTracks.push({
            code: subTrack.code || 'sub',
            label: subTrack.label || subTrack.code || 'Subtitles',
            url: subTrack.url,
          });
        }
      } catch {
        // optional subtitle cache failure is non-fatal
      }
    }

    pushState({ pct: 100, loadedBytes: finalSizeBytes, totalBytes: finalSizeBytes, status: 'completed' });
    const item: OfflineVaultItem = {
      key,
      dramaId,
      dramaTitle,
      poster,
      epNum,
      track,
      quality,
      cachedVideoUrl: cacheSafeVideoUrl,
      cachedAudioUrl,
      cachedSubUrl,
      ...(cachedSubTracks.length > 0 ? { cachedSubTracks } : {}),
      sizeBytes: Math.max(finalSizeBytes, 1024),
      downloadedAt: Date.now(),
      expiresAt: Date.now() + OFFLINE_EXPIRY_MS,
    };
    await saveOfflineItemMeta(item);
    window.setTimeout(() => {
      activeOfflineTransfers.delete(key);
      broadcastActiveOfflineTransfers();
    }, 800);
    return { ok: true, item };
  } catch (err: unknown) {
    activeOfflineTransfers.delete(key);
    broadcastActiveOfflineTransfers();
    const msg = err instanceof Error ? err.message : 'Download failed';
    return { ok: false, error: msg };
  }
}

// ============================================================
// 2. WIKIPEDIA ACTOR, DIRECTOR & CAST PROFILE HUB HELPER
// ============================================================
export interface ActorWikiProfile {
  name: string;
  bio: string;
  photoUrl?: string;
  wikiUrl?: string;
  dob?: string;
  debutYear?: string;
  country?: string;
  agency?: string;
  notableWorks?: string[];
  awardsSummary?: string;
}

export type CharacterRoleTier = 'Main / Lead' | 'Supporting' | 'Special Appearance';

export interface CastMemberProfile {
  name: string;
  characterName: string;
  roleType: 'Lead Actor' | 'Main Cast' | 'Supporting' | 'Special Guest';
  roleTier: CharacterRoleTier;
  characterDescription?: string;
  photoUrl?: string;
}

export interface DirectorProfile {
  name: string;
  role: string;
  knownFor: string;
  bio: string;
  photoUrl?: string;
  filmography: Array<{ title: string; year?: string; rating?: string }>;
}

const SYNOPSIS_REJECT_RE =
  /\b(is|was|are|were|who|which|that|after|before|when|where|whose|while|because|although|rational|discovers|suddenly|meanwhile|story|series|drama|episode|movie|watch|stream|asiaflix|exclusive|featured|unknown|various|dubbed)\b/i;

export function isValidPersonName(raw: string): boolean {
  const s = (raw || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/["'“”]/g, '')
    .trim();
  if (!s || s.length < 3 || s.length > 40) return false;
  if (/[.!?;:\n\r\/\\]/.test(s)) return false;
  if (/\d{2,}/.test(s)) return false;
  if (SYNOPSIS_REJECT_RE.test(s)) return false;
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 5) return false;
  if (/^(asiaflix|cast|actor|actress|director|n\/a|none|tba|unknown|main|supporting|special|cameo)$/i.test(s)) {
    return false;
  }
  return /^[A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]+$/.test(s);
}

export function generateCastPortraitFallbackUrl(
  name: string,
  roleLabel = 'Asian Drama Artist',
  accentHueSeed = 0
): string {
  const cleanName = (name || 'Artist').trim();
  const initials =
    cleanName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'AF';
  let hash = accentHueSeed;
  for (let i = 0; i < cleanName.length; i++) {
    hash = (hash * 31 + cleanName.charCodeAt(i)) % 360;
  }
  const palette = [
    ['#1e1b4b', '#e11d48'],
    ['#172554', '#0ea5e9'],
    ['#3b0764', '#ec4899'],
    ['#064e3b', '#10b981'],
    ['#450a0a', '#f59e0b'],
  ];
  const pair = palette[Math.abs(hash) % palette.length];
  const safeInitials = initials.replace(/[<>&"']/g, '');
  const safeRole = roleLabel.slice(0, 24).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${pair[0]}"/>
        <stop offset="100%" stop-color="#07080f"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="32%" r="55%">
        <stop offset="0%" stop-color="${pair[1]}" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="${pair[1]}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="320" height="400" fill="url(#bg)"/>
    <rect width="320" height="400" fill="url(#glow)"/>
    <circle cx="160" cy="128" r="56" fill="rgba(255,255,255,0.12)" stroke="${pair[1]}" stroke-width="2.5"/>
    <path d="M68 338 C68 258 252 258 252 338 L252 400 L68 400 Z" fill="rgba(255,255,255,0.10)"/>
    <text x="160" y="146" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="800" fill="#ffffff" letter-spacing="2">${safeInitials}</text>
    <text x="160" y="366" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="rgba(255,255,255,0.75)" letter-spacing="1.2">${safeRole}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const actorWikiMemCache = new Map<string, ActorWikiProfile>();
const ACTOR_WIKI_SESSION_KEY = 'asiaflix_actor_wiki_v2';
const ACTOR_PORTRAIT_LOCAL_KEY = 'asiaflix_actor_portraits_v1';
const PORTRAIT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readPortraitLocalCache(): Record<string, { url: string; ts: number }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ACTOR_PORTRAIT_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, { url: string; ts: number }>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePortraitLocalCache(updates: Record<string, string>): void {
  if (typeof window === 'undefined' || Object.keys(updates).length === 0) return;
  try {
    const existing = readPortraitLocalCache();
    const now = Date.now();
    const next: Record<string, { url: string; ts: number }> = {};
    for (const [k, v] of Object.entries(existing)) {
      if (v && typeof v.ts === 'number' && now - v.ts < PORTRAIT_TTL_MS && v.url) {
        next[k] = v;
      }
    }
    for (const [name, url] of Object.entries(updates)) {
      if (url) {
        next[name.trim().toLowerCase()] = { url, ts: now };
      }
    }
    const keys = Object.keys(next);
    if (keys.length > 260) {
      keys.slice(0, keys.length - 260).forEach((oldKey) => {
        delete next[oldKey];
      });
    }
    localStorage.setItem(ACTOR_PORTRAIT_LOCAL_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export async function batchFetchActorPortraits(actorNames: string[]): Promise<Record<string, string>> {
  const uniqueClean = Array.from(
    new Set(actorNames.map((n) => (n || '').trim()).filter((n) => n.length >= 2))
  ).slice(0, 20);

  const resultMap: Record<string, string> = {};
  if (uniqueClean.length === 0) return resultMap;

  const cachedMap = readPortraitLocalCache();
  const now = Date.now();
  const missingNames: string[] = [];

  uniqueClean.forEach((name) => {
    const key = name.toLowerCase();
    const mem = actorWikiMemCache.get(key);
    if (mem?.photoUrl) {
      resultMap[name] = mem.photoUrl;
      return;
    }
    const localHit = cachedMap[key];
    if (localHit && localHit.url && now - localHit.ts < PORTRAIT_TTL_MS) {
      resultMap[name] = localHit.url;
      return;
    }
    missingNames.push(name);
  });

  if (missingNames.length === 0) {
    return resultMap;
  }

  const newlyResolved: Record<string, string> = {};
  const chunk = missingNames.slice(0, 20);

  try {
    const titlesParam = chunk.join('|');
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      titlesParam
    )}&prop=pageimages&piprop=thumbnail&pithumbsize=500&redirects=1&format=json&origin=*`;
    const resp = await fetch(url);
    if (resp.ok) {
      const data = (await resp.json()) as {
        query?: {
          normalized?: Array<{ from: string; to: string }>;
          redirects?: Array<{ from: string; to: string }>;
          pages?: Record<string, { title?: string; thumbnail?: { source?: string } }>;
        };
      };

      const normMap = new Map<string, string>();
      (data.query?.normalized || []).forEach((n) => normMap.set(n.from.toLowerCase(), n.to));
      const redirMap = new Map<string, string>();
      (data.query?.redirects || []).forEach((r) => redirMap.set(r.from.toLowerCase(), r.to));

      const pagePhotoByTitle = new Map<string, string>();
      Object.values(data.query?.pages || {}).forEach((p) => {
        if (p?.title && p?.thumbnail?.source) {
          pagePhotoByTitle.set(p.title.toLowerCase(), p.thumbnail.source);
        }
      });

      chunk.forEach((origName) => {
        const step1 = normMap.get(origName.toLowerCase()) || origName;
        const step2 = redirMap.get(step1.toLowerCase()) || step1;
        const photo =
          pagePhotoByTitle.get(step2.toLowerCase()) ||
          pagePhotoByTitle.get(origName.toLowerCase());
        if (photo) {
          resultMap[origName] = photo;
          newlyResolved[origName] = photo;
        }
      });
    }
  } catch {
    // fallback silently to individual fetch/placeholder below
  }

  // Fallback for actors whose Wikipedia article uses an alternate title (e.g. "Actor Name (actor)")
  const stillMissing = chunk.filter((n) => !resultMap[n]).slice(0, 6);
  if (stillMissing.length > 0) {
    await Promise.all(
      stillMissing.map(async (actor) => {
        try {
          const searchResp = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
              actor
            )}&gsrlimit=2&prop=pageimages&piprop=thumbnail&pithumbsize=500&format=json&origin=*`
          );
          if (searchResp.ok) {
            const sJson = (await searchResp.json()) as {
              query?: { pages?: Record<string, { title?: string; thumbnail?: { source?: string } }> };
            };
            const pages = Object.values(sJson.query?.pages || {});
            const firstWithImg = pages.find((p) => Boolean(p?.thumbnail?.source));
            if (firstWithImg?.thumbnail?.source) {
              resultMap[actor] = firstWithImg.thumbnail.source;
              newlyResolved[actor] = firstWithImg.thumbnail.source;
            }
          }
        } catch {
          // ignore
        }
      })
    );
  }

  writePortraitLocalCache(newlyResolved);
  return resultMap;
}

export async function fetchActorWikiProfile(actorName: string): Promise<ActorWikiProfile> {
  const cleanName = actorName.trim();
  const key = cleanName.toLowerCase();
  if (!cleanName) {
    return { name: actorName, bio: 'Featured cast member on AsiaFlix Prime.' };
  }
  const mem = actorWikiMemCache.get(key);
  if (mem) return mem;

  const sess = readSessionCacheEntry<ActorWikiProfile>(ACTOR_WIKI_SESSION_KEY, key);
  if (sess) {
    actorWikiMemCache.set(key, sess);
    return sess;
  }

  try {
    const slug = encodeURIComponent(cleanName.replace(/\s+/g, '_'));
    const [resp, extResp] = await Promise.all([
      fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`),
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages&exintro=false&explaintext=true&piprop=original|thumbnail&pithumbsize=500&redirects=1&titles=${encodeURIComponent(
          cleanName
        )}&format=json&origin=*`
      ).catch(() => null),
    ]);
    if (resp.ok) {
      const data = (await resp.json()) as {
        title?: string;
        extract?: string;
        thumbnail?: { source?: string };
        originalimage?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };
      let fullText = data.extract || '';
      let queryPhoto: string | undefined;
      if (extResp && extResp.ok) {
        try {
          const extJson = (await extResp.json()) as {
            query?: {
              pages?: Record<
                string,
                { extract?: string; thumbnail?: { source?: string }; original?: { source?: string } }
              >;
            };
          };
          const page = Object.values(extJson?.query?.pages || {})[0];
          if (page?.extract && page.extract.length > fullText.length) {
            fullText = page.extract;
          }
          queryPhoto = page?.thumbnail?.source || page?.original?.source;
        } catch {
          // ignore extended extract error
        }
      }

      if (data && (data.extract || data.thumbnail?.source || queryPhoto)) {
        const dobMatch = fullText.match(
          /\(\s*(?:born\s+)?([A-Z][a-z]+\s+\d{1,2},\s+\d{4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/i
        );
        const debutMatch = fullText.match(
          /\b(?:made (?:his|her|their) acting debut in|debuted in|acting career in|active since)\s+(\d{4})/i
        );
        const countryMatch = fullText.match(
          /\b(South Korean|Chinese|Japanese|Thai|Indian|Taiwanese|American|British)\s+(?:actor|actress|singer|model|director|filmmaker)/i
        );
        const agencyMatch = fullText.match(
          /\b(?:signed with|represented by|under agency|managed by)\s+([A-Z][A-Za-z0-9&\s]{2,34}?)(?:[.,;\n]|$)/i
        );
        const worksMatches = Array.from(
          fullText.matchAll(/\b(?:starred in|known for|dramas?\s+such as|films?\s+including)\s+([^.\n]{8,140})/gi)
        );
        const notableWorks: string[] = [];
        worksMatches.forEach((m) => {
          m[1]
            .replace(/\band\b/gi, ',')
            .split(',')
            .map((w) => w.replace(/\([^)]*\)/g, '').replace(/["'“”]/g, '').trim())
            .filter((w) => w.length >= 3 && w.length <= 42)
            .forEach((w) => {
              if (!notableWorks.includes(w) && notableWorks.length < 6) notableWorks.push(w);
            });
        });

        const photoUrl = data.thumbnail?.source || data.originalimage?.source || queryPhoto;
        if (photoUrl) {
          writePortraitLocalCache({ [cleanName]: photoUrl });
        }

        const profile: ActorWikiProfile = {
          name: data.title || cleanName,
          bio: data.extract || `${cleanName} is a featured Asian drama artist.`,
          photoUrl,
          wikiUrl: data.content_urls?.desktop?.page,
          dob: dobMatch?.[1],
          debutYear: debutMatch?.[1],
          country: countryMatch?.[1],
          agency: agencyMatch?.[1]?.trim(),
          notableWorks: notableWorks.length > 0 ? notableWorks : undefined,
        };
        actorWikiMemCache.set(key, profile);
        writeSessionCacheEntry(ACTOR_WIKI_SESSION_KEY, key, profile, 6 * 60 * 60 * 1000);
        return profile;
      }
    }
  } catch {
    // fallback below
  }

  const fallback: ActorWikiProfile = {
    name: cleanName,
    bio: `${cleanName} stars in popular Asian dramas available to stream on AsiaFlix Prime.`,
  };
  actorWikiMemCache.set(key, fallback);
  return fallback;
}

export async function fetchExtendedActorProfile(actorName: string): Promise<ActorWikiProfile> {
  return fetchActorWikiProfile(actorName);
}

export interface DramaWikiCastEntry {
  actorName: string;
  characterName: string;
  roleTier: CharacterRoleTier;
  characterDescription?: string;
}

export interface DramaWikiDetails {
  title: string;
  summary: string;
  storyParagraphs: string[];
  fullStory: string;
  productionNote?: string;
  networkOrRelease?: string;
  extractedCast: string[];
  extractedCastEntries: DramaWikiCastEntry[];
  extractedDirector?: string;
  extractedCreator?: string;
  wikiUrl?: string;
  photoUrl?: string;
}

const dramaWikiMemCache = new Map<string, DramaWikiDetails>();
const DRAMA_WIKI_SESSION_KEY = 'asiaflix_drama_wiki_v3';

function cleanDramaSearchTitle(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/\((?:20\d\d|19\d\d|k-?drama|c-?drama|j-?drama|hindi|dubbed|movie|series)[^)]*\)/gi, '')
    .replace(/\b(?:season\s*\d+|s\d+|part\s*\d+|hindi\s*dubbed|eng\s*sub)\b/gi, '')
    .replace(/[:\-–|]+$/g, '')
    .trim();
}

export function extractDirectorAndCastFromWiki(text: string): {
  cast: string[];
  director?: string;
  creator?: string;
} {
  if (!text) return { cast: [] };
  const candidates = new Set<string>();
  const starringRegex =
    /(?:starring|stars|cast\s+includes|featuring|led\s+by)\s+([^.;\n]{6,260})/gi;
  let sm: RegExpExecArray | null;
  while ((sm = starringRegex.exec(text)) !== null) {
    const rawParts = sm[1]
      .replace(/\band\b/gi, ',')
      .split(',')
      .map((s) => s.replace(/\([^)]*\)/g, '').replace(/\bas\b.*/i, '').trim())
      .filter((s) => isValidPersonName(s));
    rawParts.forEach((p) => candidates.add(p));
  }

  let director: string | undefined;
  const dirMatch = text.match(
    /(?:directed\s+by|director\s*[:\-])\s+([A-Z][A-Za-z'’.\-\s]{2,55}?)(?:,|and|\.|;|\n|$)/i
  );
  if (dirMatch?.[1] && isValidPersonName(dirMatch[1])) {
    director = dirMatch[1].trim();
  }

  let creator: string | undefined;
  const creatorMatch = text.match(
    /(?:written\s+by|created\s+by|screenplay\s+by)\s+([A-Z][A-Za-z'’.\-\s]{2,55}?)(?:,|and|\.|;|\n|$)/i
  );
  if (creatorMatch?.[1] && isValidPersonName(creatorMatch[1])) {
    creator = creatorMatch[1].trim();
  }

  return {
    cast: Array.from(candidates).slice(0, 14),
    director,
    creator,
  };
}

function splitExtractSections(fullExtract: string): Array<{ heading: string; level: number; body: string }> {
  const lines = (fullExtract || '').split(/\r?\n/);
  const sections: Array<{ heading: string; level: number; body: string }> = [];
  let currentHeading = 'Intro';
  let currentLevel = 1;
  let buf: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const eqMatch = trimmed.match(/^(={2,4})\s*(.+?)\s*\1$/);
    if (eqMatch) {
      sections.push({
        heading: currentHeading,
        level: currentLevel,
        body: buf.join('\n').trim(),
      });
      currentHeading = eqMatch[2].trim();
      currentLevel = eqMatch[1].length;
      buf = [];
    } else {
      buf.push(line);
    }
  }
  sections.push({
    heading: currentHeading,
    level: currentLevel,
    body: buf.join('\n').trim(),
  });
  return sections;
}

function parseWikiCastSection(fullExtract: string): DramaWikiCastEntry[] {
  const sections = splitExtractSections(fullExtract);
  const castStartIdx = sections.findIndex((s) =>
    /^(?:cast|cast\s+and\s+characters|starring|characters|cast\s*&\s*characters)$/i.test(s.heading)
  );
  if (castStartIdx < 0) return [];

  const baseLevel = sections[castStartIdx].level;
  const collectedSubsections: Array<{ heading: string; body: string }> = [
    { heading: sections[castStartIdx].heading, body: sections[castStartIdx].body },
  ];

  for (let i = castStartIdx + 1; i < sections.length; i++) {
    if (sections[i].level <= baseLevel) break;
    collectedSubsections.push({ heading: sections[i].heading, body: sections[i].body });
  }

  const entries: DramaWikiCastEntry[] = [];
  const seenActors = new Set<string>();

  for (const sub of collectedSubsections) {
    const subLow = sub.heading.toLowerCase();
    let tier: CharacterRoleTier = 'Main / Lead';
    if (/(special|cameo|guest|appearance)/i.test(subLow)) {
      tier = 'Special Appearance';
    } else if (/(support|recurring|other|extended|people around)/i.test(subLow)) {
      tier = 'Supporting';
    } else if (/(main|lead|starring)/i.test(subLow)) {
      tier = 'Main / Lead';
    }

    const lines = sub.body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const rawLine of lines) {
      if (entries.length >= 24) break;
      const line = rawLine.replace(/^[*•\-–—]+\s*/, '').trim();
      if (!line || line.length < 5) continue;

      // Pattern 1: "Actor Name as Character Name – Description" or "Actor Name as Character Name: Description"
      let actorRaw = '';
      let charRaw = '';
      let descRaw = '';

      const asMatch = line.match(
        /^([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]{1,36}?)\s+as\s+([^:–—.;\n]{2,55})(?:[:–—\-.]\s*|\.\s+)(.+)$/i
      );
      if (asMatch) {
        actorRaw = asMatch[1];
        charRaw = asMatch[2];
        descRaw = asMatch[3];
      } else {
        const asSimple = line.match(/^([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]{1,36}?)\s+as\s+([^.\n]{2,60})\.?$/i);
        if (asSimple) {
          actorRaw = asSimple[1];
          charRaw = asSimple[2];
        } else {
          const dashSplit = line.match(
            /^([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]{1,36}?)\s*(?:–|—|:|-)\s*([^:–—\n]{2,65})(?:[:–—.]\s*(.+))?$/
          );
          if (dashSplit) {
            actorRaw = dashSplit[1];
            charRaw = dashSplit[2];
            descRaw = dashSplit[3] || '';
          }
        }
      }

      const cleanActor = actorRaw.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim();
      if (!isValidPersonName(cleanActor)) continue;
      const actorKey = cleanActor.toLowerCase();
      if (seenActors.has(actorKey)) continue;
      seenActors.add(actorKey);

      const cleanChar = (charRaw || '')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 56);
      const cleanDesc = (descRaw || '')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 190);

      // Infer tier if subheading was generic "Cast"
      let resolvedTier: CharacterRoleTier = tier;
      if (subLow === 'cast' || subLow === 'cast and characters' || subLow === 'characters') {
        resolvedTier =
          entries.length < 4 ? 'Main / Lead' : entries.length < 16 ? 'Supporting' : 'Special Appearance';
      }

      entries.push({
        actorName: cleanActor,
        characterName: cleanChar || (resolvedTier === 'Main / Lead' ? 'Lead Role' : 'Supporting Role'),
        roleTier: resolvedTier,
        characterDescription: cleanDesc || undefined,
      });
    }
  }

  return entries;
}

export async function fetchDramaWikiDetails(rawTitle: string): Promise<DramaWikiDetails | null> {
  const cleaned = cleanDramaSearchTitle(rawTitle);
  const key = cleaned.toLowerCase();
  if (!cleaned || key.length < 2) return null;

  const mem = dramaWikiMemCache.get(key);
  if (mem) return mem;

  const sess = readSessionCacheEntry<DramaWikiDetails>(DRAMA_WIKI_SESSION_KEY, key);
  if (sess) {
    dramaWikiMemCache.set(key, sess);
    return sess;
  }

  const fetchFullArticleByTitle = async (pageTitle: string): Promise<DramaWikiDetails | null> => {
    try {
      const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages|revisions&explaintext=true&piprop=original|thumbnail&pithumbsize=600&redirects=1&titles=${encodeURIComponent(
        pageTitle
      )}&format=json&origin=*`;
      const resp = await fetch(apiUrl);
      if (!resp.ok) return null;

      const qData = (await resp.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              pageid?: number;
              title?: string;
              extract?: string;
              thumbnail?: { source?: string };
              original?: { source?: string };
            }
          >;
        };
      };

      const pages = qData?.query?.pages ? Object.values(qData.query.pages) : [];
      const firstPage = pages.find((p) => Boolean(p?.extract && p.extract.length > 60));
      if (!firstPage || !firstPage.extract) return null;

      const resolvedTitle = firstPage.title || pageTitle;
      const fullExtract = firstPage.extract;
      const photoUrl = firstPage.original?.source || firstPage.thumbnail?.source;

      if (/may refer to:/i.test(fullExtract.slice(0, 260))) {
        return null;
      }

      const sections = splitExtractSections(fullExtract);
      const introSection = sections[0]?.body || '';
      const introParagraphs = introSection
        .split(/\n{2,}|\n/)
        .map((p) => p.trim())
        .filter((p) => p.length > 50);

      const plotSections = sections.filter((s) =>
        /^(?:plot|synopsis|premise|storyline|story|overview|summary|plot summary)$/i.test(s.heading)
      );
      const productionSections = sections.filter((s) =>
        /^(?:production|development|broadcast|release|background)$/i.test(s.heading)
      );

      const collectedParagraphs: string[] = [];
      const pushParagraphsFrom = (text: string, maxTake: number) => {
        const paras = text
          .split(/\n{2,}|\n/)
          .map((p) => p.replace(/\[[^\]]*\]/g, '').trim())
          .filter(
            (p) =>
              p.length > 55 &&
              !/^(?:references|external links|notes|awards|ratings|see also)$/i.test(p)
          );
        for (const p of paras) {
          if (collectedParagraphs.length >= 6 || maxTake <= 0) break;
          if (!collectedParagraphs.some((existing) => existing.slice(0, 60) === p.slice(0, 60))) {
            collectedParagraphs.push(p);
            maxTake--;
          }
        }
      };

      // Priority: Intro overview + Full Plot/Synopsis paragraphs + optional Production context (3 to 6 detailed paragraphs)
      pushParagraphsFrom(introSection, 2);
      plotSections.forEach((sec) => pushParagraphsFrom(sec.body, 4));
      if (collectedParagraphs.length < 3) {
        productionSections.forEach((sec) => pushParagraphsFrom(sec.body, 2));
      }
      if (collectedParagraphs.length < 2) {
        sections.slice(1).forEach((sec) => {
          if (!/references|external links|awards|acc|ratings|cast/i.test(sec.heading)) {
            pushParagraphsFrom(sec.body, 2);
          }
        });
      }

      const storyParagraphs = collectedParagraphs.slice(0, 6);
      const summary = introParagraphs[0] || storyParagraphs[0] || '';
      const fullStory = storyParagraphs.join('\n\n') || summary;

      const productionNote = productionSections[0]?.body
        ?.split(/\n+/)
        .find((l) => l.trim().length > 40)
        ?.trim();

      const netMatch = summary.match(
        /\b(?:aired on|broadcast on|released on|streaming on|originally aired on|network)\s+([^.,;\n]{3,60})/i
      );
      const networkOrRelease = netMatch?.[1]?.trim();

      const wikiCastEntries = parseWikiCastSection(fullExtract);
      const parsedWikiPeople = extractDirectorAndCastFromWiki(
        `${summary}\n${fullExtract.slice(0, 4200)}`
      );

      const mergedCastNames: string[] = [];
      wikiCastEntries.forEach((entry) => {
        if (!mergedCastNames.some((n) => n.toLowerCase() === entry.actorName.toLowerCase())) {
          mergedCastNames.push(entry.actorName);
        }
      });
      parsedWikiPeople.cast.forEach((name) => {
        if (!mergedCastNames.some((n) => n.toLowerCase() === name.toLowerCase())) {
          mergedCastNames.push(name);
        }
      });

      return {
        title: resolvedTitle,
        summary,
        storyParagraphs,
        fullStory,
        productionNote,
        networkOrRelease,
        extractedCast: mergedCastNames.slice(0, 24),
        extractedCastEntries: wikiCastEntries.slice(0, 24),
        extractedDirector: parsedWikiPeople.director,
        extractedCreator: parsedWikiPeople.creator,
        wikiUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(resolvedTitle.replace(/\s+/g, '_'))}`,
        photoUrl,
      };
    } catch {
      return null;
    }
  };

  // Step 1: Search Wikipedia using CORS MediaWiki Search API for exact or closest TV series / movie article
  let resolvedCandidates: string[] = [];
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      `${cleaned} (TV series) OR ${cleaned}`
    )}&srlimit=6&format=json&origin=*`;
    const searchResp = await fetch(searchUrl);
    if (searchResp.ok) {
      const sData = (await searchResp.json()) as {
        query?: { search?: Array<{ title: string; snippet?: string }> };
      };
      const hits = sData?.query?.search || [];
      const scoreHit = (item: { title: string; snippet?: string }): number => {
        const t = item.title.toLowerCase();
        const sn = (item.snippet || '').toLowerCase();
        const cLow = cleaned.toLowerCase();
        let score = 0;
        if (t === `${cLow} (tv series)` || t === `${cLow} (south korean tv series)`) score += 120;
        else if (t === cLow) score += 90;
        else if (t.includes(cLow)) score += 50;
        if (/\((?:tv series|television series|web series|film|miniseries)/i.test(t)) score += 35;
        if (/\b(?:south korean|chinese|japanese|asian|drama|television series|starring|directed by|film)\b/i.test(sn)) {
          score += 25;
        }
        if (/disambiguation|list of/i.test(t)) score -= 80;
        return score;
      };
      resolvedCandidates = [...hits]
        .sort((a, b) => scoreHit(b) - scoreHit(a))
        .map((h) => h.title);
    }
  } catch {
    // fallback to direct title
  }

  if (!resolvedCandidates.includes(cleaned)) {
    resolvedCandidates.push(cleaned);
  }

  let result: DramaWikiDetails | null = null;
  for (const candidate of resolvedCandidates.slice(0, 3)) {
    const hit = await fetchFullArticleByTitle(candidate);
    if (hit) {
      result = hit;
      break;
    }
  }

  if (result) {
    dramaWikiMemCache.set(key, result);
    writeSessionCacheEntry(DRAMA_WIKI_SESSION_KEY, key, result, 6 * 60 * 60 * 1000);
  }
  return result;
}

const GENRE_FALLBACK_ENSEMBLES: Record<
  'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Other',
  {
    directors: Array<{ name: string; knownFor: string; bio: string }>;
    actors: Array<{ name: string; character: string }>;
  }
> = {
  'K-Drama': {
    directors: [
      {
        name: 'Shin Won-ho',
        knownFor: 'Reply Series & Hospital Playlist',
        bio: 'Acclaimed South Korean director renowned for emotional storytelling, ensemble chemistry, and atmospheric cinematography.',
      },
      {
        name: 'Kim Won-seok',
        knownFor: 'Signal & My Mister',
        bio: 'Award-winning Korean television director celebrated for gripping human dramas and intricate mystery pacing.',
      },
      {
        name: 'Lee Eung-bok',
        knownFor: 'Goblin & Sweet Home',
        bio: 'Visionary South Korean filmmaker specializing in high-production romance, fantasy, and thriller epics.',
      },
    ],
    actors: [
      { name: 'Park Bo-gum', character: 'Lead Protagonist' },
      { name: 'Kim Ji-won', character: 'Female Lead' },
      { name: 'Lee Do-hyun', character: 'Co-Lead' },
      { name: 'Go Youn-jung', character: 'Supporting Lead' },
      { name: 'Wi Ha-joon', character: 'Rival / Investigator' },
    ],
  },
  'C-Drama': {
    directors: [
      {
        name: 'Lin Yufen',
        knownFor: 'Eternal Love & Love O2O',
        bio: 'Renowned Chinese television director famous for sweeping wuxia aesthetics and timeless romantic series.',
      },
      {
        name: 'Chu Yui-bun',
        knownFor: 'Ashes of Love & The Long Ballad',
        bio: 'Acclaimed Mainland director celebrated for epic xianxia visuals and emotionally resonant performances.',
      },
    ],
    actors: [
      { name: 'Zhao Lusi', character: 'Female Lead' },
      { name: 'Wu Lei', character: 'Male Lead' },
      { name: 'Bai Lu', character: 'Co-Lead' },
      { name: 'Dylan Wang', character: 'Main Cast' },
      { name: 'Esther Yu', character: 'Supporting Lead' },
    ],
  },
  'Asian Movies': {
    directors: [
      {
        name: 'Bong Joon-ho',
        knownFor: 'Parasite & Memories of Murder',
        bio: 'Academy Award-winning director blending razor-sharp social commentary with genre-bending suspense.',
      },
      {
        name: 'Park Chan-wook',
        knownFor: 'Decision to Leave & Oldboy',
        bio: 'Master visual stylist celebrated globally for kinetic cinematography and unforgettable thrillers.',
      },
    ],
    actors: [
      { name: 'Ma Dong-seok', character: 'Lead Protagonist' },
      { name: 'Song Kang-ho', character: 'Main Cast' },
      { name: 'Kim Tae-ri', character: 'Co-Lead' },
      { name: 'Gong Yoo', character: 'Special Lead' },
    ],
  },
  Anime: {
    directors: [
      {
        name: 'Makoto Shinkai',
        knownFor: 'Your Name & Suzume',
        bio: 'Acclaimed Japanese animation director celebrated for luminous skies, emotional storytelling, and unforgettable soundtracks.',
      },
      {
        name: 'Hayao Miyazaki',
        knownFor: 'Spirited Away & Princess Mononoke',
        bio: 'Academy Award-winning Studio Ghibli co-founder renowned worldwide for hand-drawn fantasy masterpieces.',
      },
      {
        name: 'Haruo Sotozaki',
        knownFor: 'Demon Slayer: Kimetsu no Yaiba',
        bio: 'Visionary anime director acclaimed for kinetic sword choreography and breathtaking ufotable visual artistry.',
      },
    ],
    actors: [
      { name: 'Natsuki Hanae', character: 'Lead Protagonist (VA)' },
      { name: 'Kana Hanazawa', character: 'Female Lead (VA)' },
      { name: 'Yuki Kaji', character: 'Co-Lead (VA)' },
      { name: 'Saori Hayami', character: 'Main Cast (VA)' },
      { name: 'Kenjiro Tsuda', character: 'Mentor / Rival (VA)' },
    ],
  },
  Other: {
    directors: [
      {
        name: 'Hirokazu Kore-eda',
        knownFor: 'Shoplifters & Broker',
        bio: 'Internationally acclaimed Asian auteur crafting intimate, deeply human dramatic cinema.',
      },
    ],
    actors: [
      { name: 'Kento Yamazaki', character: 'Male Lead' },
      { name: 'Tao Tsuchiya', character: 'Female Lead' },
      { name: 'Bright Vachirawit', character: 'Main Cast' },
      { name: 'Win Metawin', character: 'Supporting Lead' },
    ],
  },
};

export function resolveSeriesCastAndDirector(
  drama: DramaItem,
  wikiDetails: DramaWikiDetails | null
): {
  cast: CastMemberProfile[];
  director: DirectorProfile;
  directors: DirectorProfile[];
} {
  const catBucket: 'K-Drama' | 'C-Drama' | 'Anime' | 'Asian Movies' | 'Other' =
    drama.category === 'Anime'
      ? 'Anime'
      : drama.category === 'C-Drama'
      ? 'C-Drama'
      : drama.isMovie || drama.category === 'Asian Movies'
      ? 'Asian Movies'
      : drama.category === 'K-Drama'
      ? 'K-Drama'
      : 'Other';
  const preset = GENRE_FALLBACK_ENSEMBLES[catBucket];

  const rawSheetNames = [
    ...(Array.isArray(drama.leadCast) ? drama.leadCast : []),
    ...(Array.isArray(drama.cast) ? drama.cast : []),
  ];

  const wikiEntryByName = new Map<string, DramaWikiCastEntry>();
  (wikiDetails?.extractedCastEntries || []).forEach((entry) => {
    wikiEntryByName.set(entry.actorName.toLowerCase(), entry);
  });

  const cleanedNames: string[] = [];
  const pushValid = (name: string) => {
    const trimmed = name
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!isValidPersonName(trimmed)) return;
    if (!cleanedNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      cleanedNames.push(trimmed);
    }
  };

  rawSheetNames.forEach(pushValid);
  (wikiDetails?.extractedCastEntries || []).forEach((entry) => pushValid(entry.actorName));
  (wikiDetails?.extractedCast || []).forEach(pushValid);

  let hash = 0;
  for (let i = 0; i < drama.title.length; i++) {
    hash = (hash * 33 + drama.title.charCodeAt(i)) % 1000;
  }

  const defaultRoles = [
    'Lead Protagonist',
    'Female Lead',
    'Co-Lead',
    'Supporting Lead',
    'Special Appearance',
  ];

  const cast: CastMemberProfile[] =
    cleanedNames.length > 0
      ? cleanedNames.slice(0, 24).map((name, idx) => {
          const wikiEntry = wikiEntryByName.get(name.toLowerCase());
          const roleTier: CharacterRoleTier =
            wikiEntry?.roleTier ||
            (idx < 4 ? 'Main / Lead' : idx < 16 ? 'Supporting' : 'Special Appearance');
          const roleType: CastMemberProfile['roleType'] =
            roleTier === 'Main / Lead'
              ? idx === 0
                ? 'Lead Actor'
                : 'Main Cast'
              : roleTier === 'Special Appearance'
              ? 'Special Guest'
              : 'Supporting';

          return {
            name,
            characterName: wikiEntry?.characterName || defaultRoles[idx] || 'Main Cast',
            roleType,
            roleTier,
            characterDescription: wikiEntry?.characterDescription,
          };
        })
      : preset.actors.map((a, idx) => ({
          name: a.name,
          characterName: a.character,
          roleType: idx === 0 ? 'Lead Actor' : idx <= 2 ? 'Main Cast' : 'Supporting',
          roleTier: idx <= 2 ? 'Main / Lead' : 'Supporting',
        }));

  const rawDirector =
    (drama.director && isValidPersonName(drama.director) ? drama.director.trim() : undefined) ||
    (wikiDetails?.extractedDirector && isValidPersonName(wikiDetails.extractedDirector)
      ? wikiDetails.extractedDirector
      : undefined) ||
    (wikiDetails?.extractedCreator && isValidPersonName(wikiDetails.extractedCreator)
      ? wikiDetails.extractedCreator
      : undefined);

  const chosenFallbackDir = preset.directors[hash % preset.directors.length];
  const directorName = rawDirector || chosenFallbackDir.name;
  const director: DirectorProfile = {
    name: directorName,
    role: 'Series Director',
    knownFor: rawDirector ? `${drama.title} & Featured Works` : chosenFallbackDir.knownFor,
    bio: rawDirector
      ? `${rawDirector} directs ${drama.title} (${drama.releaseYear}), shaping its visual pacing, emotional beats, and signature cinematography.`
      : chosenFallbackDir.bio,
    filmography: [
      { title: drama.title, year: String(drama.releaseYear), rating: String(drama.rating || 9.2) },
      {
        title: rawDirector ? 'Director Spotlight Showcase' : chosenFallbackDir.knownFor.split('&')[0].trim(),
        year: String(Math.max(2018, (drama.releaseYear || 2025) - 2)),
        rating: '9.1',
      },
    ],
  };

  const directors: DirectorProfile[] = [director];
  if (
    wikiDetails?.extractedCreator &&
    isValidPersonName(wikiDetails.extractedCreator) &&
    wikiDetails.extractedCreator.toLowerCase() !== director.name.toLowerCase()
  ) {
    directors.push({
      name: wikiDetails.extractedCreator,
      role: 'Screenwriter & Creator',
      knownFor: `${drama.title}`,
      bio: `${wikiDetails.extractedCreator} penned and developed the narrative arc for ${drama.title}.`,
      filmography: [{ title: drama.title, year: String(drama.releaseYear), rating: String(drama.rating || 9.2) }],
    });
  }

  return { cast, director, directors };
}

// ============================================================
// 3. AUTO-SKIP INTRO PREFERENCE HELPER
// ============================================================
export const AUTO_SKIP_INTRO_STORAGE_KEY = 'asiaflix_auto_skip_intro_v1';

export function getAutoSkipIntroPref(profileDefault?: boolean): boolean {
  if (typeof window === 'undefined') return Boolean(profileDefault);
  try {
    const raw = localStorage.getItem(AUTO_SKIP_INTRO_STORAGE_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // ignore
  }
  return Boolean(profileDefault);
}

export function setAutoSkipIntroPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUTO_SKIP_INTRO_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

// ============================================================
// 4. OFFICIAL SERIES POSTER LOGO TYPOGRAPHY ENGINE
// ============================================================
export function getPosterTitleStyleClass(drama?: Partial<DramaItem> | { category?: string; subCategory?: string; title?: string; tags?: string[] } | null): string {
  const haystack = `${drama?.category || ''} ${drama?.subCategory || ''} ${(drama?.tags || []).join(' ')} ${drama?.title || ''}`.toLowerCase();

  // 1) Royal / Historical / Fantasy / Wuxia / Xianxia / Costume -> Cinzel Decorative / Cinzel
  if (/(historical|palace|royal|sageuk|wuxia|xianxia|fantasy|dynasty|king|queen|emperor|crown|sword|magic|demon|immortal|period|legend|throne)/i.test(haystack)) {
    return "font-['Cinzel_Decorative','Cinzel','Playfair_Display',serif] uppercase tracking-[0.07em] font-black text-transparent bg-clip-text bg-gradient-to-b from-[#fff8dc] via-[#fbd36b] to-[#c98a1c] drop-shadow-[0_4px_18px_rgba(245,158,11,0.58)]";
  }

  // 2) Sci-Fi / Cyberpunk / Tech / Space / Supernatural Neon -> Orbitron
  if (/(sci-fi|scifi|cyber|space|future|ai\b|robot|quantum|alien|neon|matrix|game|time\s*travel|multiverse)/i.test(haystack)) {
    return "font-['Orbitron','Outfit',sans-serif] uppercase font-black tracking-[0.07em] text-transparent bg-clip-text bg-gradient-to-r from-[#e0f2fe] via-[#ffffff] to-[#7dd3fc] drop-shadow-[0_4px_20px_rgba(56,189,248,0.65)]";
  }

  // 3) Action / Thriller / Crime / Revenge / War / Noir -> Bebas Neue
  if (/(action|thriller|crime|mystery|revenge|killer|detective|cop|mafia|gang|war|dark|horror|zombie|spy|noir|blood|shadow|heist|fight)/i.test(haystack)) {
    return "font-['Bebas_Neue','Outfit',sans-serif] uppercase font-normal tracking-[0.08em] text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-100 to-[#fda4af] drop-shadow-[0_4px_20px_rgba(229,9,20,0.75)]";
  }

  // 4) Romance / Melodrama / Musical / Emotional Love Story -> Cormorant Garamond
  if (/(romance|melodrama|love|heart|wedding|kiss|first\s+love|bride|affair|sweet|flower|ost|music|destiny|crush)/i.test(haystack)) {
    return "font-['Cormorant_Garamond','Playfair_Display',Georgia,serif] italic font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-[#ffe4ec] to-[#ffb3c6] drop-shadow-[0_4px_18px_rgba(255,30,86,0.58)]";
  }

  // 5) Indian / Bollywood / Hindi / Festive / Epic -> Yatra One
  if (/(bollywood|hindi|desi|indian|sultan|raja|maharaja|ishq|pyaar|dil|mumbai|family\s+saga)/i.test(haystack)) {
    return "font-['Yatra_One','Playfair_Display',serif] font-normal tracking-wide text-transparent bg-clip-text bg-gradient-to-b from-[#fff7ed] via-[#fed7aa] to-[#f59e0b] drop-shadow-[0_4px_18px_rgba(245,158,11,0.58)]";
  }

  // 6) Youth / Comedy / Campus / Idol / Pop -> Righteous
  if (/(comedy|youth|school|campus|idol|pop|slice\s*of\s*life|office|rom-com|romcom|friends|summer)/i.test(haystack)) {
    return "font-['Righteous','Outfit',sans-serif] font-normal tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-[#fff1f2] to-[#fecdd3] drop-shadow-[0_4px_18px_rgba(255,30,86,0.55)]";
  }

  // 7) Classic Editorial Drama / Default Official Key-Art -> Abril Fatface
  return "font-['Abril_Fatface','Playfair_Display',serif] font-normal tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white via-[#f8fafc] to-[#e2e8f0] drop-shadow-[0_4px_18px_rgba(229,9,20,0.5)]";
}

// ============================================================
// 5. YOUTUBE-STYLE VIRAL ENGAGEMENT ENGINE (TIME + RATING CAPPED)
// ============================================================
export function formatCompactMetric(count: number): string {
  const n = Math.max(0, Math.round(count));
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${val >= 10 ? val.toFixed(1) : val.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${val >= 100 ? Math.round(val) : val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(n);
}

function hashMetricSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface VideoEngagementMetrics {
  likes: number;
  commentsCount: number;
  sharesCount: number;
  savesCount: number;
  downloadsCount: number;
  viewsCount: number;
}

const ENGAGEMENT_EPOCH_KEY = 'asiaflix_ep_stream_epoch_v3';
export const EXISTING_CATALOG_DEFAULT_AGE_MS = 0;

function resolveEpochStorageKey(itemId: string, streamUrlKey?: string): string {
  const cleanUrl = (streamUrlKey || '').trim();
  return cleanUrl ? `${itemId}::${hashMetricSeed(cleanUrl)}` : itemId;
}

export function getOrInitLinkAddedTimestamp(
  itemId: string,
  explicitAddedAtMs?: number,
  hasStreamLink = true,
  streamUrlKey?: string
): number | null {
  if (!hasStreamLink || !itemId) return null;
  const now = Date.now();
  if (explicitAddedAtMs && Number.isFinite(explicitAddedAtMs) && explicitAddedAtMs > 0) {
    return Math.min(now, explicitAddedAtMs);
  }
  const storageKey = resolveEpochStorageKey(itemId, streamUrlKey);
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ENGAGEMENT_EPOCH_KEY);
      const map: Record<string, number> = raw ? JSON.parse(raw) : {};
      const existing = Number(map[storageKey]);
      if (Number.isFinite(existing) && existing > 0 && existing <= now) {
        return existing;
      }
      map[storageKey] = now;
      localStorage.setItem(ENGAGEMENT_EPOCH_KEY, JSON.stringify(map));
      return now;
    } catch {
      // ignore storage quota errors
    }
  }
  return now;
}

function resolveReleaseAgeHours(
  itemId: string,
  releasedAtMs?: number,
  hasStreamLink = true,
  streamUrlKey?: string
): number {
  const anchorMs = getOrInitLinkAddedTimestamp(itemId, releasedAtMs, hasStreamLink, streamUrlKey);
  if (!anchorMs) return 0;
  return Math.max(0, (Date.now() - anchorMs) / 3_600_000);
}

export function getDynamicVideoEngagement(params: {
  itemId: string;
  rating?: number;
  releasedAtMs?: number;
  titleSeed?: string;
  isShortClip?: boolean;
  hasStreamLink?: boolean;
  streamUrlKey?: string;
}): VideoEngagementMetrics {
  const hasStream = params.hasStreamLink !== false;
  if (!hasStream) {
    return {
      likes: 0,
      commentsCount: 0,
      sharesCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 0,
    };
  }

  const seed = hashMetricSeed(`${params.itemId}|${params.titleSeed || ''}`);
  const jitter = (offset: number) => ((seed >> offset) % 1000) / 1000;
  const ageHours = resolveReleaseAgeHours(params.itemId, params.releasedAtMs, hasStream, params.streamUrlKey);
  const ageMinutes = ageHours * 60;
  const rating = typeof params.rating === 'number' && Number.isFinite(params.rating) ? params.rating : 8.8;

  // Brand-new link (< 1 minute old): starts strictly at 0
  if (ageMinutes < 1) {
    return {
      likes: 0,
      commentsCount: 0,
      sharesCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 0,
    };
  }

  let viewsCount = 0;
  let rawLikes = 0;
  let commentsCount = 0;
  let sharesCount = 0;
  let savesCount = 0;
  let downloadsCount = 0;

  if (ageMinutes < 5) {
    const p = (ageMinutes - 1) / 4;
    viewsCount = Math.max(1, Math.round(2 + p * (8 + jitter(1) * 6)));
    rawLikes = Math.round(p * (2 + jitter(2) * 2));
    commentsCount = ageMinutes >= 2 ? Math.round(p * (1 + jitter(3))) : 0;
    sharesCount = ageMinutes >= 3 ? Math.round(p * 1) : 0;
    savesCount = ageMinutes >= 2 ? Math.round(p * (1 + jitter(4))) : 0;
    downloadsCount = ageMinutes >= 3 ? Math.round(p * 1) : 0;
  } else if (ageMinutes < 30) {
    const p = (ageMinutes - 5) / 25;
    viewsCount = Math.round(14 + p * (55 + jitter(1) * 20));
    rawLikes = Math.round(3 + p * (14 + jitter(2) * 6));
    commentsCount = Math.round(1 + p * (4 + jitter(3) * 2));
    sharesCount = Math.round(1 + p * 3);
    savesCount = Math.round(2 + p * 5);
    downloadsCount = Math.round(1 + p * 3);
  } else if (ageHours < 1) {
    const p = (ageMinutes - 30) / 30;
    viewsCount = Math.round(80 + p * (95 + jitter(1) * 35));
    rawLikes = Math.round(20 + p * (26 + jitter(2) * 10));
    commentsCount = Math.round(6 + p * (7 + jitter(3) * 3));
    sharesCount = Math.round(4 + p * 6);
    savesCount = Math.round(7 + p * 8);
    downloadsCount = Math.round(4 + p * 6);
  } else {
    if (ageHours <= 6) {
      const p = (ageHours - 1) / 5;
      rawLikes = 48 + p * (260 + jitter(2) * 90);
    } else if (ageHours <= 24) {
      const p = (ageHours - 6) / 18;
      rawLikes = 320 + p * (1450 + jitter(4) * 450);
    } else if (ageHours <= 168) {
      const p = (ageHours - 24) / 144;
      const superHitBoost = rating >= 9.6 ? 1.65 : rating >= 8.5 ? 1.15 : 0.85;
      rawLikes = (1800 + p * 26000 * superHitBoost) * (0.85 + jitter(6) * 0.25);
    } else {
      const weeks = (ageHours - 168) / 168;
      const curve = Math.min(1, weeks / 3.5);
      const maxMegaCap = rating >= 9.6 ? 2_200_000 + jitter(14) * 800_000 : 850_000 + jitter(14) * 450_000;
      const baseAtOneWeek = rating >= 9.6 ? 45_000 : 28_000;
      rawLikes = baseAtOneWeek + Math.pow(curve, 1.2) * (maxMegaCap - baseAtOneWeek);
    }

    if (!params.isShortClip) {
      if (rating < 6.0) {
        const lowCap = 12_000 + jitter(5) * 18_000;
        rawLikes = Math.min(rawLikes, lowCap, 32_000);
      } else if (rating < 8.0) {
        const midCap = 320_000 + jitter(7) * 280_000;
        rawLikes = Math.min(rawLikes, midCap, 600_000);
      }
    }

    const likes = Math.max(0, Math.round(rawLikes));
    const cRatio = 0.16 + jitter(3) * 0.06;
    const sRatio = 0.14 + jitter(9) * 0.05;
    const svRatio = 0.18 + jitter(11) * 0.06;
    const dlRatio = 0.15 + jitter(15) * 0.05;

    return {
      likes,
      commentsCount: Math.max(0, Math.round(likes * cRatio)),
      sharesCount: Math.max(0, Math.round(likes * sRatio)),
      savesCount: Math.max(0, Math.round(likes * svRatio)),
      downloadsCount: Math.max(0, Math.round(likes * dlRatio)),
      viewsCount: Math.max(likes, Math.round(likes * (3.6 + jitter(1) * 1.4))),
    };
  }

  return {
    likes: Math.max(0, Math.round(rawLikes)),
    commentsCount: Math.max(0, commentsCount),
    sharesCount: Math.max(0, sharesCount),
    savesCount: Math.max(0, savesCount),
    downloadsCount: Math.max(0, downloadsCount),
    viewsCount: Math.max(0, viewsCount),
  };
}

export interface VideoCommentEntry {
  id: string;
  author: string;
  username?: string;
  avatarUrl?: string;
  avatarColor: string;
  text: string;
  timeAgo: string;
  likes: number;
  pinned?: boolean;
  likedByMe?: boolean;
  replies?: Array<{
    id: string;
    author: string;
    text: string;
    timeAgo: string;
    isOfficialReply?: boolean;
    avatarUrl?: string;
  }>;
}

export interface VideoCommentDramaMeta {
  releaseYear?: number | string;
  cast?: string[];
  director?: string;
  genre?: string;
  synopsis?: string;
}

const USER_VIDEO_LIKES_KEY = 'asiaflix_user_video_likes_v1';
const USER_VIDEO_COMMENTS_KEY = 'asiaflix_user_video_comments_v1';
const USER_COMMENT_LIKES_KEY = 'asiaflix_user_comment_likes_v1';
const USER_VIDEO_DOWNLOADS_KEY = 'asiaflix_user_video_downloads_v1';

export function isVideoLikedByMe(itemId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const map: Record<string, boolean> = JSON.parse(localStorage.getItem(USER_VIDEO_LIKES_KEY) || '{}');
    return Boolean(map[itemId]);
  } catch {
    return false;
  }
}

export function toggleVideoLikeByMe(itemId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const map: Record<string, boolean> = JSON.parse(localStorage.getItem(USER_VIDEO_LIKES_KEY) || '{}');
    const next = !map[itemId];
    map[itemId] = next;
    localStorage.setItem(USER_VIDEO_LIKES_KEY, JSON.stringify(map));
    return next;
  } catch {
    return true;
  }
}

export function isVideoDownloadedStatByMe(itemId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const map: Record<string, boolean> = JSON.parse(localStorage.getItem(USER_VIDEO_DOWNLOADS_KEY) || '{}');
    return Boolean(map[itemId]);
  } catch {
    return false;
  }
}

export function markVideoDownloadedStatByMe(itemId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map: Record<string, boolean> = JSON.parse(localStorage.getItem(USER_VIDEO_DOWNLOADS_KEY) || '{}');
    map[itemId] = true;
    localStorage.setItem(USER_VIDEO_DOWNLOADS_KEY, JSON.stringify(map));
  } catch {}
}

const COMMENT_INDIAN_USERS = [
  { name: 'Ananya Sharma', handle: '@ananya_sharma' },
  { name: 'Rohan Kapoor', handle: '@rohan_kapoor' },
  { name: 'Meera Nair', handle: '@meera_nair' },
  { name: 'Kabir Verma', handle: '@kabir_verma' },
  { name: 'Zoya Khan', handle: '@zoya_khan' },
  { name: 'Arjun Patel', handle: '@arjun_patel' },
  { name: 'Priya Mehta', handle: '@priya_mehta' },
  { name: 'Vihaan Iyer', handle: '@vihaan_iyer' },
  { name: 'Ishita Rao', handle: '@ishita_rao' },
  { name: 'Aditya Singh', handle: '@aditya_singh' },
  { name: 'Tara Joshi', handle: '@tara_joshi' },
  { name: 'Dev Malhotra', handle: '@dev_malhotra' },
  { name: 'Naina Desai', handle: '@naina_desai' },
  { name: 'Siddharth Roy', handle: '@siddharth_roy' },
  { name: 'Kavya Menon', handle: '@kavya_menon' },
  { name: 'Aryan Gupta', handle: '@aryan_gupta' },
  { name: 'Diya Chatterjee', handle: '@diya_chatterjee' },
  { name: 'Saanvi Kulkarni', handle: '@saanvi_kulkarni' },
  { name: 'Reyansh Chauhan', handle: '@reyansh_chauhan' },
  { name: 'Aisha Siddiqui', handle: '@aisha_siddiqui' },
  { name: 'Pranav Tiwari', handle: '@pranav_tiwari' },
  { name: 'Shreya Bansal', handle: '@shreya_bansal' },
  { name: 'Riya Agarwal', handle: '@riya_agarwal' },
  { name: 'Kartik Sinha', handle: '@kartik_sinha' },
];

const COMMENT_INTL_USERS = [
  {
    name: '김지훈',
    handle: '@jihoon_seoul',
    drama: ['이 장면 진짜 레전드 🔥', '영상미 미쳤다 진짜 최고 👍', '1080p 화질 너무 깔끔해요!'],
    music: ['이 노래 매일 밤 반복 재생 중 🎧', '가사 싱크 완벽하고 음질 최고 ✨'],
  },
  {
    name: 'Camila Mendoza',
    handle: '@camila_latam',
    drama: ['¡Qué escena tan brutal, no puedo parar de verla! ❤️', 'La calidad 1080p se ve increíble 🔥'],
    music: ['¡Esta canción no sale de mi cabeza! 🎶', 'Audio súper limpio, puro arte ✨'],
  },
  {
    name: 'Putri Ayu',
    handle: '@putri_jakarta',
    drama: ['Bagus banget episodenya, bikin baper 😭', 'Nonton 1080p di sini lancar banget 🔥'],
    music: ['Lagunya enak banget buat nemenin malam 🎧', 'Liriknya pas banget, merinding ✨'],
  },
  {
    name: 'Angelica Santos',
    handle: '@angelica_mnl',
    drama: ['Grabe ang ganda ng episode na ito! 👏', 'Sobrang linaw ng 1080p stream ❤️'],
    music: ['LSS na ako sa kantang ito! 🎵', 'Ang linis ng tunog at lyrics sync 🔥'],
  },
  {
    name: 'ليلى المنصور',
    handle: '@layla_dubai',
    drama: ['مشهد رائع وجودة ١٠٨٠ خرافية 🔥', 'أجمل مسلسل تابعته هذه السنة ❤️'],
    music: ['أغنية تأسر القلب وصوت نقي جداً 🎧', 'إبداع حقيقي في اختيار الموسيقى ✨'],
  },
];

const COMMENT_SHORT_TAGS = [
  'kdrama', 'cinema', 'prime', 'ost', 'vibes', 'binge', 'hd', 'reels',
];

const COMMENT_AVATAR_COLORS = [
  'from-[#e50914] to-[#ff1e56]',
  'from-[#ff1e56] to-[#ff7a00]',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-red-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
];

function formatElapsedRelativeTime(elapsedSec: number): string {
  const safeSec = Math.max(0, Math.floor(elapsedSec));
  if (safeSec < 60) return 'Just now';
  const elapsedMin = Math.floor(safeSec / 60);
  if (elapsedMin < 60) return `${elapsedMin}m ago`;
  const elapsedHours = Math.floor(elapsedMin / 60);
  if (elapsedHours < 24) return `${elapsedHours} ${elapsedHours === 1 ? 'hour' : 'hours'} ago`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return `${elapsedDays} ${elapsedDays === 1 ? 'day' : 'days'} ago`;
  const elapsedWeeks = Math.floor(elapsedDays / 7);
  return `${Math.min(52, Math.max(1, elapsedWeeks))} ${elapsedWeeks === 1 ? 'week' : 'weeks'} ago`;
}

export function getSeededCommentsTotalPool(itemId: string): number {
  const seed = hashMetricSeed(itemId || 'af');
  return 10000 + (seed % 2001);
}

function getAvailableSeededCommentCount(ageMinutes: number, hasStreamLink = true): number {
  if (!hasStreamLink || ageMinutes < 5) return 0;
  if (ageMinutes < 15) return 2;
  if (ageMinutes < 30) return 4;
  if (ageMinutes < 60) return 8;
  if (ageMinutes < 360) return 18;
  if (ageMinutes < 1440) return 60;
  if (ageMinutes < 10080) return 450;
  return 12000;
}

function buildAllSeededVideoComments(params: {
  itemId: string;
  title: string;
  baseLikes: number;
  isMusic?: boolean;
  releasedAtMs?: number;
  hasStreamLink?: boolean;
  dramaMeta?: VideoCommentDramaMeta;
  maxRegularCount?: number;
  streamUrlKey?: string;
}): { pinnedComment: VideoCommentEntry | null; regularComments: VideoCommentEntry[] } {
  const hasStream = params.hasStreamLink !== false;
  const anchorMs = getOrInitLinkAddedTimestamp(params.itemId, params.releasedAtMs, hasStream, params.streamUrlKey);
  if (!anchorMs) {
    return { pinnedComment: null, regularComments: [] };
  }

  const ageSec = Math.max(0, (Date.now() - anchorMs) / 1000);
  const ageMinutes = ageSec / 60;
  const availableCap = getAvailableSeededCommentCount(ageMinutes, hasStream);
  if (availableCap <= 0) {
    return { pinnedComment: null, regularComments: [] };
  }

  const seed = hashMetricSeed(params.itemId);
  const totalPoolSize = Math.min(getSeededCommentsTotalPool(params.itemId), availableCap);
  const countToBuild = Math.min(totalPoolSize, Math.max(1, params.maxRegularCount ?? 25));
  const ratioCap = Math.max(0, Math.round(params.baseLikes * 0.25));
  const scaleLike = (preferred: number, fallbackRatio: number) => {
    if (params.baseLikes <= 1) return 0;
    return params.baseLikes >= preferred * 2 ? preferred : Math.max(1, Math.round(ratioCap * fallbackRatio));
  };

  const parsedYear = Number(params.dramaMeta?.releaseYear) || 2026;
  const primaryCast = params.dramaMeta?.cast?.[0]?.trim() || 'the lead';

  const topUser = COMMENT_INDIAN_USERS[seed % COMMENT_INDIAN_USERS.length];
  const topViewerHandle = topUser.handle;

  // Show pinned highlight only once episode link has existed >= 15 minutes
  const pinnedAgeSec = Math.max(60, Math.min(ageSec * 0.85, Math.max(120, ageSec - 60)));
  const pinnedReplyAgeSec = Math.max(30, pinnedAgeSec * 0.65);

  const pinnedComment: VideoCommentEntry | null =
    ageMinutes >= 15
      ? {
          id: `seed-pinned-${params.itemId}`,
          author: topUser.name,
          username: topViewerHandle,
          avatarUrl: `https://i.pravatar.cc/100?img=${(seed % 62) + 4}`,
          avatarColor: 'from-[#e50914] to-[#ff7a00]',
          pinned: true,
          text: params.isMusic
            ? `${params.title} in crystal clear 1080p hits different at midnight ❤️🎧`
            : `Finally watching ${params.title} (${parsedYear}) in 1080p HD! ${primaryCast} nailed this scene 🔥`,
          timeAgo: formatElapsedRelativeTime(pinnedAgeSec),
          likes: scaleLike(185_000, 0.34),
          replies: [
            {
              id: `seed-pinned-reply-${params.itemId}`,
              author: 'AsiaFlix Prime',
              avatarUrl: '/logo-watermark.png',
              isOfficialReply: true,
              text: params.isMusic
                ? `Thanks for vibing with AsiaFlix Music! ❤️✨`
                : `Glad you're loving ${params.title} on AsiaFlix Prime! 🎬🔥`,
              timeAgo: formatElapsedRelativeTime(pinnedReplyAgeSec),
            },
          ],
        }
      : null;

  const indianShortMusic = [
    `Listening on repeat tonight, pure sukoon 🎧✨`,
    `Audio clarity aur lyrics sync ekdum top notch hai ❤️`,
    `Midnight drive vibe check — 10/10 track 🔥`,
    `Dil jeet liya is gaane ne 😭🎶`,
    `Yaar yeh chorus seedha dil pe lagta hai ❤️`,
    `Zero compression, studio feel on headphones 🎧`,
  ];

  const indianShortDrama = [
    `${primaryCast}'s entry scene gave pure goosebumps 🔥`,
    `1080p clarity + Hinglish fan dub ekdum mast hai ❤️`,
    `Plot twist ne toh hila diya 🤯🎬`,
    `Best episode of ${params.title} so far! 👏`,
    `BGM aur acting dono fire hai bhai 🔥🔥`,
    `Cannot wait for the next episode 😭✨`,
    `Watched in one sitting — zero buffering! 🍿`,
    `Hinglish dialogue timing feels so natural ❤️`,
  ];

  const regularComments: VideoCommentEntry[] = [];

  for (let i = 0; i < countToBuild; i++) {
    const likesFloor =
      i === 0
        ? scaleLike(88_000, 0.22)
        : i === 1
        ? scaleLike(34_000, 0.15)
        : i < 5
        ? scaleLike(9_500, 0.09)
        : Math.min(
            Math.max(0, params.baseLikes),
            Math.max(0, Math.round((Math.min(420, Math.max(1, params.baseLikes * 0.12)) / ((i % 90) + 1)) * (1 + ((seed + i) % 5) * 0.25)))
          );

    // Strictly bounded after linkAddedAtMs (never exceeds ageSec)
    const frac = ((seed + i * 37) % 920) / 1000;
    const commentElapsedSec = Math.max(15, Math.min(ageSec, Math.round(ageSec * (0.08 + frac * 0.88))));
    const timeAgo = formatElapsedRelativeTime(commentElapsedSec);

    const isInternational = i % 5 === 4;
    let displayName: string;
    let handle: string;
    let text: string;

    if (isInternational) {
      const intl = COMMENT_INTL_USERS[(seed + Math.floor(i / 5)) % COMMENT_INTL_USERS.length];
      const suffix = i > 10 ? `_${((seed + i * 13) % 89) + 10}` : '';
      displayName = intl.name;
      handle = `${intl.handle}${suffix}`;
      const intlPool = params.isMusic ? intl.music : intl.drama;
      text = intlPool[(seed + i) % intlPool.length];
    } else {
      const u = COMMENT_INDIAN_USERS[(seed + i * 7) % COMMENT_INDIAN_USERS.length];
      const tag = COMMENT_SHORT_TAGS[(seed + i * 3) % COMMENT_SHORT_TAGS.length];
      const suffix = ((seed + i * 19) % 899) + 10;
      displayName = u.name;
      handle = i < 24 ? `${u.handle}_${tag}` : `${u.handle}_${suffix}`;
      const indPool = params.isMusic ? indianShortMusic : indianShortDrama;
      text = indPool[(seed + i) % indPool.length];
    }

    regularComments.push({
      id: `seed-${params.itemId}-${i}`,
      author: displayName,
      username: handle,
      avatarUrl: `https://i.pravatar.cc/100?img=${((seed + i * 7) % 66) + 2}`,
      avatarColor: COMMENT_AVATAR_COLORS[(seed + i) % COMMENT_AVATAR_COLORS.length],
      pinned: false,
      text,
      timeAgo,
      likes: likesFloor,
      replies: [],
    });
  }

  return { pinnedComment, regularComments };
}

export function getSeededVideoComments(params: {
  itemId: string;
  title: string;
  baseLikes: number;
  isMusic?: boolean;
  releasedAtMs?: number;
  hasStreamLink?: boolean;
  dramaMeta?: VideoCommentDramaMeta;
  limit?: number;
  streamUrlKey?: string;
}): VideoCommentEntry[] {
  const maxRegular = Math.max(25, params.limit || 25);
  const { pinnedComment, regularComments } = buildAllSeededVideoComments({
    ...params,
    maxRegularCount: maxRegular,
  });

  let userComments: VideoCommentEntry[] = [];
  let likedMap: Record<string, boolean> = {};
  if (typeof window !== 'undefined') {
    try {
      const allComments = JSON.parse(localStorage.getItem(USER_VIDEO_COMMENTS_KEY) || '{}');
      if (Array.isArray(allComments[params.itemId])) {
        userComments = allComments[params.itemId];
      }
      likedMap = JSON.parse(localStorage.getItem(USER_COMMENT_LIKES_KEY) || '{}');
    } catch {}
  }

  const combined: VideoCommentEntry[] = [
    ...(pinnedComment ? [pinnedComment] : []),
    ...userComments,
    ...regularComments,
  ];

  return combined.map((c) => ({
    ...c,
    likedByMe: Boolean(likedMap[c.id]),
  }));
}

export function getVideoCommentsHasMore(params: {
  itemId: string;
  loadedRegularCount: number;
  releasedAtMs?: number;
  hasStreamLink?: boolean;
  streamUrlKey?: string;
}): boolean {
  const hasStream = params.hasStreamLink !== false;
  const anchorMs = getOrInitLinkAddedTimestamp(params.itemId, params.releasedAtMs, hasStream, params.streamUrlKey);
  if (!anchorMs) return false;
  const ageMinutes = Math.max(0, (Date.now() - anchorMs) / 60_000);
  const maxAvailable = Math.min(
    getSeededCommentsTotalPool(params.itemId),
    getAvailableSeededCommentCount(ageMinutes, hasStream)
  );
  return params.loadedRegularCount < maxAvailable;
}

export function addUserVideoComment(
  itemId: string,
  author: string,
  text: string,
  options?: { username?: string; avatarUrl?: string }
): VideoCommentEntry[] {
  const cleanText = text.trim();
  if (!cleanText || typeof window === 'undefined') return [];
  const fallbackAvatarSeed = (hashMetricSeed(author || itemId) % 64) + 3;
  const entry: VideoCommentEntry = {
    id: `uc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: author.trim() || 'VIP Member',
    username: options?.username?.trim() || `@${(author.trim() || 'vipmember').toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
    avatarUrl: options?.avatarUrl || `https://i.pravatar.cc/100?img=${fallbackAvatarSeed}`,
    avatarColor: 'from-[#e50914] to-[#ff7a00]',
    pinned: false,
    text: cleanText,
    timeAgo: 'Just now',
    likes: 1,
    likedByMe: true,
    replies: [],
  };
  try {
    const all = JSON.parse(localStorage.getItem(USER_VIDEO_COMMENTS_KEY) || '{}');
    const prev: VideoCommentEntry[] = Array.isArray(all[itemId]) ? all[itemId] : [];
    all[itemId] = [entry, ...prev];
    localStorage.setItem(USER_VIDEO_COMMENTS_KEY, JSON.stringify(all));
    return all[itemId];
  } catch {
    return [entry];
  }
}

export function addUserCommentReply(
  itemId: string,
  commentId: string,
  author: string,
  replyText: string
): void {
  const clean = replyText.trim();
  if (!clean || typeof window === 'undefined') return;
  try {
    const all = JSON.parse(localStorage.getItem(USER_VIDEO_COMMENTS_KEY) || '{}');
    const list: VideoCommentEntry[] = Array.isArray(all[itemId]) ? all[itemId] : [];
    const idx = list.findIndex((c) => c.id === commentId);
    if (idx >= 0) {
      const prevReplies = list[idx].replies || [];
      list[idx].replies = [
        ...prevReplies,
        { id: `rep-${Date.now()}`, author: author.trim() || 'VIP Member', text: clean, timeAgo: 'Just now' },
      ];
      all[itemId] = list;
      localStorage.setItem(USER_VIDEO_COMMENTS_KEY, JSON.stringify(all));
    }
  } catch {}
}

export function toggleCommentLikeByMe(commentId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const map: Record<string, boolean> = JSON.parse(localStorage.getItem(USER_COMMENT_LIKES_KEY) || '{}');
    const next = !map[commentId];
    map[commentId] = next;
    localStorage.setItem(USER_COMMENT_LIKES_KEY, JSON.stringify(map));
    return next;
  } catch {
    return true;
  }
}

export type AppThemeMode = 'dark';
export const APP_THEME_STORAGE_KEY = 'asiaflix_app_theme_v1';
export const APP_THEME_UPDATED_EVENT = 'asiaflix-theme-updated';

export function getAppTheme(): AppThemeMode {
  return 'dark';
}

export function applyAppThemeToDom(_theme?: AppThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('theme-default', 'theme-eye-protect');
  root.classList.add('dark');
}

export function setAppTheme(_theme: AppThemeMode): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(APP_THEME_STORAGE_KEY);
    } catch {}
    applyAppThemeToDom('dark');
    window.dispatchEvent(new CustomEvent(APP_THEME_UPDATED_EVENT, { detail: 'dark' }));
  }
}

export interface DetectedAudioTrackInfo {
  index: number;
  trackNumber: number;
  language: string;
  shortCode?: string;
  channels?: number;
  channelLabel?: string;
  codec?: string;
  label: string;
  isHindi: boolean;
  enabled: boolean;
}

const AUDIO_SHORT_CODE_MAP: Record<string, string> = {
  hi: 'HIN',
  hin: 'HIN',
  ind: 'HIN',
  hindi: 'HIN',
  en: 'ENG',
  eng: 'ENG',
  ko: 'KOR',
  kor: 'KOR',
  ja: 'JPN',
  jpn: 'JPN',
  zh: 'CHI',
  chi: 'CHI',
  zho: 'CHI',
  cmn: 'CHI',
  ta: 'TAM',
  tam: 'TAM',
  te: 'TEL',
  tel: 'TEL',
  th: 'THA',
  tha: 'THA',
  ml: 'MAL',
  mal: 'MAL',
  kn: 'KAN',
  kan: 'KAN',
  mr: 'MAR',
  mar: 'MAR',
  bn: 'BEN',
  ben: 'BEN',
  es: 'SPA',
  spa: 'SPA',
};

export function getAudioShortCode(language?: string, label?: string): string {
  const clean = (language || '').trim().toLowerCase();
  if (AUDIO_SHORT_CODE_MAP[clean]) return AUDIO_SHORT_CODE_MAP[clean];
  const low = (label || '').toLowerCase();
  if (/hindi|hinglish|हिंदी|हिन्दी/.test(low)) return 'HIN';
  if (/english/.test(low)) return 'ENG';
  if (/korean/.test(low)) return 'KOR';
  if (/japanese/.test(low)) return 'JPN';
  if (/chinese|mandarin/.test(low)) return 'CHI';
  if (/tamil/.test(low)) return 'TAM';
  if (/telugu/.test(low)) return 'TEL';
  if (/thai/.test(low)) return 'THA';
  if (/malayalam/.test(low)) return 'MAL';
  if (/kannada/.test(low)) return 'KAN';
  if (/marathi/.test(low)) return 'MAR';
  if (/bengali/.test(low)) return 'BEN';
  if (/spanish/.test(low)) return 'SPA';
  if (clean && clean !== 'und') return clean.slice(0, 3).toUpperCase();
  return 'AUD';
}

export function getAudioChannelLabel(channels?: number): string {
  if (typeof channels === 'number') {
    if (channels >= 8) return '7.1';
    if (channels >= 6) return '5.1';
    if (channels === 1) return 'Mono';
  }
  return 'Stereo';
}

const FRIENDLY_AUDIO_LANG_MAP: Record<string, string> = {
  hi: 'Hindi',
  hin: 'Hindi',
  ind: 'Hindi',
  hindi: 'Hindi',
  ko: 'Korean',
  kor: 'Korean',
  ja: 'Japanese',
  jpn: 'Japanese',
  zh: 'Chinese',
  chi: 'Chinese',
  zho: 'Chinese',
  cmn: 'Chinese',
  en: 'English',
  eng: 'English',
  ta: 'Tamil',
  tam: 'Tamil',
  te: 'Telugu',
  tel: 'Telugu',
  th: 'Thai',
  tha: 'Thai',
  ml: 'Malayalam',
  mal: 'Malayalam',
  kn: 'Kannada',
  kan: 'Kannada',
  mr: 'Marathi',
  mar: 'Marathi',
  bn: 'Bengali',
  ben: 'Bengali',
  es: 'Spanish',
  spa: 'Spanish',
};

const PACKED_MP4_LANG_OVERRIDES: Record<number, string> = {
  0x1109: 'hin',
  0x212e: 'hin',
  0x25c4: 'ind',
  0x158e: 'jpn',
  0x2a0e: 'jpn',
  0x0c09: 'chi',
  0x0d09: 'chi',
  0x6d0f: 'zho',
  0x15c7: 'eng',
  0x050e: 'eng',
  0x2df2: 'kor',
  0x1404: 'und',
  0x55c4: 'und',
};

export function isHindiAudioTrack(language?: string, label?: string): boolean {
  const l = (language || '').trim();
  const n = (label || '').trim();
  return (
    /^(hi|hin|hindi|ind)$/i.test(l) ||
    /(hindi|hin|हिंदी|हिन्दी|hinglish)/i.test(n)
  );
}

export function formatAudioTrackDisplayLabel(
  language?: string,
  rawLabel?: string,
  index = 0
): string {
  const cleanLang = (language || '').trim().toLowerCase();
  const friendlyLang = FRIENDLY_AUDIO_LANG_MAP[cleanLang] || '';
  const cleanedRaw = (rawLabel || '')
    .replace(/\0/g, '')
    .replace(/^(SoundHandler|AudioHandler|VideoHandler|ISO Media.*|GPAC.*|Bento4.*)$/i, '')
    .trim();

  if (cleanedRaw && !/^track\s*\d+$/i.test(cleanedRaw) && !/^audio track\s*\d+$/i.test(cleanedRaw)) {
    if (friendlyLang && !cleanedRaw.toLowerCase().includes(friendlyLang.toLowerCase())) {
      return `${friendlyLang} (${cleanedRaw})`;
    }
    return cleanedRaw;
  }
  if (friendlyLang) return friendlyLang;
  if (cleanLang && cleanLang !== 'und') return cleanLang.toUpperCase();
  return `Audio Track ${index + 1}`;
}

function readU32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>>
    0
  );
}

function readClientMp4BoxHeader(
  buf: Uint8Array,
  offset: number,
  end: number
): { type: string; size: number; headerSize: number } | null {
  if (offset + 8 > end) return null;
  let size = readU32BE(buf, offset);
  const type = String.fromCharCode(buf[offset + 4], buf[offset + 5], buf[offset + 6], buf[offset + 7]);
  let headerSize = 8;
  if (size === 1) {
    if (offset + 16 > end) return null;
    size = readU32BE(buf, offset + 8) * 4294967296 + readU32BE(buf, offset + 12);
    headerSize = 16;
  } else if (size === 0) {
    size = end - offset;
  }
  if (size < headerSize || offset + size > end) return null;
  return { type, size, headerSize };
}

function parseClientMp4MoovAudioTracks(moovBuf: Uint8Array): DetectedAudioTrackInfo[] {
  const moovHdr = readClientMp4BoxHeader(moovBuf, 0, moovBuf.length);
  if (!moovHdr || moovHdr.type !== 'moov') return [];
  const results: DetectedAudioTrackInfo[] = [];
  let pos = moovHdr.headerSize;
  const moovEnd = Math.min(moovBuf.length, moovHdr.size);

  while (pos + 8 <= moovEnd) {
    const child = readClientMp4BoxHeader(moovBuf, pos, moovEnd);
    if (!child) break;
    if (child.type === 'trak') {
      let trackId = 0;
      let handlerType = '';
      let handlerName = '';
      let lang = '';
      let tPos = pos + child.headerSize;
      const trakEnd = pos + child.size;

      while (tPos + 8 <= trakEnd) {
        const tChild = readClientMp4BoxHeader(moovBuf, tPos, trakEnd);
        if (!tChild) break;
        if (tChild.type === 'tkhd' && tChild.size >= 24) {
          const ver = moovBuf[tPos + tChild.headerSize];
          const idOff = tPos + tChild.headerSize + (ver === 1 ? 20 : 12);
          if (idOff + 4 <= tPos + tChild.size) trackId = readU32BE(moovBuf, idOff);
        } else if (tChild.type === 'mdia') {
          let mPos = tPos + tChild.headerSize;
          const mdiaEnd = tPos + tChild.size;
          while (mPos + 8 <= mdiaEnd) {
            const mChild = readClientMp4BoxHeader(moovBuf, mPos, mdiaEnd);
            if (!mChild) break;
            if (mChild.type === 'hdlr' && mChild.size >= 24) {
              handlerType = String.fromCharCode(
                moovBuf[mPos + 16],
                moovBuf[mPos + 17],
                moovBuf[mPos + 18],
                moovBuf[mPos + 19]
              );
              if (mChild.size > 32) {
                handlerName = new TextDecoder()
                  .decode(moovBuf.subarray(mPos + 32, mPos + mChild.size))
                  .replace(/\0+$/g, '')
                  .trim();
              }
            } else if (mChild.type === 'mdhd' && mChild.size >= 30) {
              const ver = moovBuf[mPos + 8];
              const lPos = ver === 1 ? mPos + 40 : mPos + 28;
              if (lPos + 2 <= mPos + mChild.size) {
                const rawCode = (moovBuf[lPos] << 8) | moovBuf[lPos + 1];
                if (PACKED_MP4_LANG_OVERRIDES[rawCode]) {
                  lang = PACKED_MP4_LANG_OVERRIDES[rawCode];
                } else {
                  const c1 = ((rawCode >> 10) & 0x1f) + 0x60;
                  const c2 = ((rawCode >> 5) & 0x1f) + 0x60;
                  const c3 = (rawCode & 0x1f) + 0x60;
                  if (c1 >= 0x61 && c1 <= 0x7a && c2 >= 0x61 && c2 <= 0x7a && c3 >= 0x61 && c3 <= 0x7a) {
                    lang = String.fromCharCode(c1, c2, c3).toLowerCase();
                  }
                }
              }
            }
            mPos += mChild.size;
          }
        }
        tPos += tChild.size;
      }

      if (handlerType === 'soun') {
        const idx = results.length;
        const label = formatAudioTrackDisplayLabel(lang, handlerName, idx);
        results.push({
          index: idx,
          trackNumber: trackId > 0 ? trackId : idx + 1,
          language: lang || 'und',
          label,
          isHindi: isHindiAudioTrack(lang, `${handlerName} ${label}`),
          enabled: idx === 0,
        });
      }
    }
    pos += child.size;
  }
  return results;
}

function readClientEbmlVint(
  buf: Uint8Array,
  offset: number,
  maskWidthBit: boolean
): { value: number; length: number } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if (first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > buf.length) return null;
  let value = maskWidthBit ? first & (mask - 1) : first;
  for (let i = 1; i < length; i++) {
    value = value * 256 + buf[offset + i];
  }
  if (maskWidthBit && value === Math.pow(2, 7 * length) - 1) value = -1;
  return { value, length };
}

function parseClientMkvAudioTracks(buf: Uint8Array): DetectedAudioTrackInfo[] {
  let tracksStart = -1;
  let tracksEnd = buf.length;
  for (let i = 0; i + 8 <= buf.length; i++) {
    if (buf[i] === 0x16 && buf[i + 1] === 0x54 && buf[i + 2] === 0xae && buf[i + 3] === 0x6b) {
      const sv = readClientEbmlVint(buf, i + 4, true);
      if (sv && (sv.value > 2 || sv.value === -1)) {
        tracksStart = i + 4 + sv.length;
        tracksEnd = sv.value > 0 ? Math.min(buf.length, tracksStart + sv.value) : buf.length;
        break;
      }
    }
  }
  if (tracksStart < 0) return [];
  const results: DetectedAudioTrackInfo[] = [];
  let pos = tracksStart;
  while (pos + 2 < tracksEnd) {
    const idV = readClientEbmlVint(buf, pos, false);
    if (!idV) break;
    const szV = readClientEbmlVint(buf, pos + idV.length, true);
    if (!szV) break;
    const cStart = pos + idV.length + szV.length;
    const cEnd = szV.value >= 0 ? Math.min(tracksEnd, cStart + szV.value) : tracksEnd;
    if (idV.value === 0xae) {
      let trackType = 0;
      let trackNum = 0;
      let lang = '';
      let name = '';
      let ep = cStart;
      while (ep + 2 < cEnd) {
        const sId = readClientEbmlVint(buf, ep, false);
        if (!sId) break;
        const sSz = readClientEbmlVint(buf, ep + sId.length, true);
        if (!sSz || sSz.value < 0) break;
        const st = ep + sId.length + sSz.length;
        const en = Math.min(cEnd, st + sSz.value);
        if (sId.value === 0x83) {
          let v = 0;
          for (let k = st; k < en; k++) v = (v << 8) | buf[k];
          trackType = v;
        } else if (sId.value === 0xd7) {
          let v = 0;
          for (let k = st; k < en; k++) v = v * 256 + buf[k];
          trackNum = v;
        } else if (sId.value === 0x22b59c || sId.value === 0x22b59d) {
          const ls = new TextDecoder().decode(buf.subarray(st, en)).replace(/\0+$/g, '').trim();
          if (ls) lang = ls;
        } else if (sId.value === 0x536e) {
          name = new TextDecoder().decode(buf.subarray(st, en)).replace(/\0+$/g, '').trim();
        }
        ep = en;
      }
      if (trackType === 2) {
        const idx = results.length;
        const label = formatAudioTrackDisplayLabel(lang, name, idx);
        results.push({
          index: idx,
          trackNumber: trackNum > 0 ? trackNum : idx + 1,
          language: lang || 'und',
          label,
          isHindi: isHindiAudioTrack(lang, `${name} ${label}`),
          enabled: idx === 0,
        });
      }
    }
    if (cEnd <= pos) break;
    pos = cEnd;
  }
  return results;
}

export function normalizeMediaUrlForProbe(rawUrl: string): string {
  return (rawUrl || '').trim().replace(/[&?]audio_track=[^&]*/gi, '').replace(/\?&/, '?').replace(/[?&]$/, '');
}

export async function probeLocalMediaFileAudioTracks(file: File): Promise<DetectedAudioTrackInfo[]> {
  try {
    const headSlice = file.slice(0, Math.min(file.size, 2 * 1024 * 1024));
    const headBuf = new Uint8Array(await headSlice.arrayBuffer());
    if (headBuf.length < 16) return [];
    if (headBuf[0] === 0x1a && headBuf[1] === 0x45 && headBuf[2] === 0xdf && headBuf[3] === 0xa3) {
      const mkv = parseClientMkvAudioTracks(headBuf);
      if (mkv.length > 0) {
        return mkv.map((t) => ({
          ...t,
          shortCode: t.shortCode || getAudioShortCode(t.language, t.label),
          channelLabel: t.channelLabel || 'Stereo',
        }));
      }
    }
    let pos = 0;
    while (pos + 8 <= headBuf.length) {
      const box = readClientMp4BoxHeader(headBuf, pos, headBuf.length);
      if (!box) break;
      if (box.type === 'moov') {
        return parseClientMp4MoovAudioTracks(headBuf.subarray(pos, pos + box.size)).map((t) => ({
          ...t,
          shortCode: getAudioShortCode(t.language, t.label),
          channelLabel: 'Stereo',
        }));
      }
      if (box.type === 'mdat') break;
      pos += box.size;
    }
    if (file.size > 2 * 1024 * 1024) {
      const tailLen = Math.min(file.size, 1024 * 1024);
      const tailBuf = new Uint8Array(await file.slice(file.size - tailLen, file.size).arrayBuffer());
      for (let i = 4; i + 8 <= tailBuf.length; i++) {
        if (tailBuf[i] === 0x6d && tailBuf[i + 1] === 0x6f && tailBuf[i + 2] === 0x6f && tailBuf[i + 3] === 0x76) {
          const boxStart = i - 4;
          const moovSize = readU32BE(tailBuf, boxStart);
          if (moovSize >= 32 && boxStart + moovSize <= tailBuf.length) {
            const parsed = parseClientMp4MoovAudioTracks(tailBuf.subarray(boxStart, boxStart + moovSize));
            if (parsed.length > 0) {
              return parsed.map((t) => ({
                ...t,
                shortCode: getAudioShortCode(t.language, t.label),
                channelLabel: 'Stereo',
              }));
            }
          }
        }
      }
    }
  } catch {
    // ignore local header scan errors
  }
  return [];
}

export function mergeDetectedAudioTracks(
  probedTracks: DetectedAudioTrackInfo[],
  mediaEl: HTMLMediaElement | null,
  hlsTracks?: Array<{ lang?: string; name?: string }>,
  activeTrackIdx: number | null = null
): DetectedAudioTrackInfo[] {
  const nativeTracks: DetectedAudioTrackInfo[] = [];
  if (mediaEl) {
    const rawTracks = (
      mediaEl as unknown as {
        audioTracks?: {
          length: number;
          [idx: number]: { enabled: boolean; language?: string; label?: string };
        };
      }
    ).audioTracks;
    if (rawTracks && rawTracks.length > 0) {
      for (let i = 0; i < rawTracks.length; i++) {
        const t = rawTracks[i];
        if (!t) continue;
        const lang = (t.language || '').trim() || 'und';
        const label = formatAudioTrackDisplayLabel(lang, t.label, i);
        nativeTracks.push({
          index: i,
          trackNumber: i + 1,
          language: lang,
          shortCode: getAudioShortCode(lang, label),
          channelLabel: 'Stereo',
          label,
          isHindi: isHindiAudioTrack(lang, `${t.label || ''} ${label}`),
          enabled: Boolean(t.enabled),
        });
      }
    }
  }

  const hlsNormalized: DetectedAudioTrackInfo[] =
    hlsTracks && hlsTracks.length > 0
      ? hlsTracks.map((t, idx) => {
          const lang = (t.lang || '').trim() || 'und';
          const label = formatAudioTrackDisplayLabel(lang, t.name, idx);
          return {
            index: idx,
            trackNumber: idx + 1,
            language: lang,
            shortCode: getAudioShortCode(lang, label),
            channelLabel: 'Stereo',
            label,
            isHindi: isHindiAudioTrack(lang, `${t.name || ''} ${label}`),
            enabled: idx === 0,
          };
        })
      : [];

  // Choose base list with highest discovered track count (container probe > HLS > native)
  let base: DetectedAudioTrackInfo[] = [];
  if (probedTracks.length >= nativeTracks.length && probedTracks.length >= hlsNormalized.length) {
    base = probedTracks;
  } else if (hlsNormalized.length >= nativeTracks.length) {
    base = hlsNormalized;
  } else {
    base = nativeTracks;
  }

  if (base.length === 0) return [];

  return base.map((item, idx) => {
    const nativeMatch = nativeTracks[idx];
    const hlsMatch = hlsNormalized[idx];
    const lang =
      item.language && item.language !== 'und'
        ? item.language
        : hlsMatch?.language && hlsMatch.language !== 'und'
        ? hlsMatch.language
        : nativeMatch?.language && nativeMatch.language !== 'und'
        ? nativeMatch.language
        : 'und';
    const rawBestLabel =
      item.label && !/^Audio Track \d+$/i.test(item.label)
        ? item.label
        : hlsMatch?.label && !/^Audio Track \d+$/i.test(hlsMatch.label)
        ? hlsMatch.label
        : nativeMatch?.label && !/^Audio Track \d+$/i.test(nativeMatch.label)
        ? nativeMatch.label
        : item.label;
    const label = formatAudioTrackDisplayLabel(lang, rawBestLabel, idx);
    const isHindi = item.isHindi || Boolean(hlsMatch?.isHindi) || Boolean(nativeMatch?.isHindi) || isHindiAudioTrack(lang, label);
    const enabled =
      activeTrackIdx !== null
        ? idx === activeTrackIdx
        : nativeMatch
        ? nativeMatch.enabled
        : item.enabled;

    return {
      index: idx,
      trackNumber: item.trackNumber || idx + 1,
      language: lang,
      shortCode: item.shortCode || hlsMatch?.shortCode || nativeMatch?.shortCode || getAudioShortCode(lang, label),
      channels: item.channels,
      channelLabel: item.channelLabel || getAudioChannelLabel(item.channels),
      codec: item.codec,
      label,
      isHindi,
      enabled,
    };
  });
}

export function lockHindiAudioTrackOnly(
  mediaEl: HTMLMediaElement | null,
  preferredTrackIdx: number | null = null,
  preferHindi = true
): DetectedAudioTrackInfo[] {
  if (!mediaEl) return [];
  const tracks = (
    mediaEl as unknown as {
      audioTracks?: {
        length: number;
        [idx: number]: { enabled: boolean; language?: string; label?: string };
      };
    }
  ).audioTracks;

  if (!tracks || tracks.length === 0) return [];

  const list: DetectedAudioTrackInfo[] = [];
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    if (!t) continue;
    const lang = (t.language || '').trim() || 'und';
    const label = formatAudioTrackDisplayLabel(lang, t.label, i);
    list.push({
      index: i,
      trackNumber: i + 1,
      language: lang,
      label,
      isHindi: isHindiAudioTrack(lang, `${t.label || ''} ${label}`),
      enabled: Boolean(t.enabled),
    });
  }

  if (list.length >= 2) {
    let chosenIdx =
      preferredTrackIdx !== null && preferredTrackIdx >= 0 && preferredTrackIdx < list.length
        ? preferredTrackIdx
        : -1;

    if (chosenIdx < 0) {
      if (preferHindi) {
        // Step 1: Check for an explicit Hindi track label/language
        const hiMatch = list.find((t) => t.isHindi);
        if (hiMatch) {
          chosenIdx = hiMatch.index;
        } else {
          // Step 2: Only switch to Track 2 if Track 1 is EXPLICITLY labeled foreign
          const firstIsExplicitForeign =
            /^(ko|kor|zh|chi|cmn|zho|ja|jpn|en|eng|th|tha)$/i.test(list[0].language) ||
            /(korean|chinese|mandarin|japanese|thai|english|original)/i.test(list[0].label);
          // Step 3: Otherwise preserve Track 0 (default Hindi mux on unlabeled streams)
          chosenIdx = firstIsExplicitForeign ? 1 : 0;
        }
      } else {
        const origMatch = list.find(
          (t) =>
            /^(ko|kor|zh|chi|cmn|zho|ja|jpn|th|tha|en|eng)$/i.test(t.language) ||
            /(original|korean|chinese|english|sub)/i.test(t.label)
        );
        chosenIdx = origMatch ? origMatch.index : 0;
      }
    }

    if (chosenIdx >= 0 && chosenIdx < list.length) {
      let changedState = false;
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (t) {
          const shouldEnable = i === chosenIdx;
          if (Boolean(t.enabled) !== shouldEnable) {
            changedState = true;
          }
          t.enabled = shouldEnable;
          list[i].enabled = shouldEnable;
        }
      }
      if ((preferredTrackIdx !== null || (changedState && chosenIdx > 0)) && Number.isFinite(mediaEl.currentTime)) {
        try {
          const dur = Number.isFinite(mediaEl.duration) && mediaEl.duration > 0 ? mediaEl.duration : 0;
          const nudged = mediaEl.currentTime + 0.01;
          mediaEl.currentTime = dur > 0 ? Math.min(dur, nudged) : Math.max(0, nudged);
        } catch {}
      }
    }
  }

  return list;
}

export const selectHindiAudioTrack = lockHindiAudioTrackOnly;

// ============================================================================
// PART 2: LIVE AUTO-UPDATING SERIES METADATA & RATINGS CACHE + HOOK
// ============================================================================

export const LIVE_SERIES_META_CACHE_KEY = 'asiaflix_live_meta_cache_v1';
export const LIVE_SERIES_META_UPDATED_EVENT = 'asiaflix-live-meta-updated';
const LIVE_META_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const LIVE_META_MISS_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours for empty lookup

export interface LiveCastProfile {
  name: string;
  photoUrl?: string;
  character?: string;
}

export interface LiveSeriesMeta {
  title?: string;
  officialTitle?: string;
  rating?: number | null;
  voteCount?: number | null;
  popularity?: number | null;
  releaseYear?: number | null;
  overview?: string;
  status?: string;
  genres?: string[];
  director?: string;
  runtimeMin?: number | null;
  cast?: string[];
  castProfiles?: LiveCastProfile[];
  posterUrl?: string;
  backdropUrl?: string;
  source?: string;
  totalEpisodes?: number | null;
  fetchedAt: number;
  miss?: boolean;
}

const liveMetaMemoryCache = new Map<string, LiveSeriesMeta>();
const liveMetaInflightMap = new Map<string, Promise<LiveSeriesMeta | null>>();
let liveMetaStorageHydrated = false;
let liveMetaActiveFetches = 0;
const liveMetaFetchQueue: Array<() => void> = [];

function normalizeMetaYear(releaseYear?: number | string | null): number | undefined {
  if (releaseYear === null || releaseYear === undefined || releaseYear === '') return undefined;
  const parsed = Number(releaseYear);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : undefined;
}

function buildLiveMetaKey(title?: string, releaseYear?: number | string | null): string {
  const cleanTitle = (title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const y = normalizeMetaYear(releaseYear);
  return y ? `${cleanTitle}::${y}` : cleanTitle;
}

function hydrateLiveMetaFromStorage(): void {
  if (liveMetaStorageHydrated || typeof window === 'undefined') return;
  liveMetaStorageHydrated = true;
  try {
    const raw = localStorage.getItem(LIVE_SERIES_META_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, LiveSeriesMeta>;
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      const ttl = v.miss ? LIVE_META_MISS_TTL_MS : LIVE_META_TTL_MS;
      if (now - (Number(v.fetchedAt) || 0) < ttl) {
        liveMetaMemoryCache.set(k, v);
      }
    }
  } catch {
    // ignore corrupted cache
  }
}

function persistLiveMetaToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const out: Record<string, LiveSeriesMeta> = {};
    let count = 0;
    for (const [k, v] of liveMetaMemoryCache.entries()) {
      const ttl = v.miss ? LIVE_META_MISS_TTL_MS : LIVE_META_TTL_MS;
      if (now - (Number(v.fetchedAt) || 0) < ttl) {
        out[k] = v;
        count += 1;
        if (count >= 250) break;
      }
    }
    localStorage.setItem(LIVE_SERIES_META_CACHE_KEY, JSON.stringify(out));
  } catch {
    // ignore quota errors
  }
}

export function getCachedLiveSeriesMeta(
  title?: string,
  releaseYear?: number | string | null
): LiveSeriesMeta | null {
  if (!title || !title.trim()) return null;
  hydrateLiveMetaFromStorage();
  const key = buildLiveMetaKey(title, releaseYear);
  const entry = liveMetaMemoryCache.get(key);
  if (!entry) return null;
  const ttl = entry.miss ? LIVE_META_MISS_TTL_MS : LIVE_META_TTL_MS;
  if (Date.now() - (Number(entry.fetchedAt) || 0) > ttl) {
    liveMetaMemoryCache.delete(key);
    return null;
  }
  return entry.miss ? null : entry;
}

function isLiveMetaFreshOrNegativeCached(title: string, releaseYear?: number | string | null): boolean {
  hydrateLiveMetaFromStorage();
  const key = buildLiveMetaKey(title, releaseYear);
  const entry = liveMetaMemoryCache.get(key);
  if (!entry) return false;
  const ttl = entry.miss ? LIVE_META_MISS_TTL_MS : LIVE_META_TTL_MS;
  return Date.now() - (Number(entry.fetchedAt) || 0) <= ttl;
}

function saveLiveSeriesMeta(
  title: string,
  releaseYear: number | string | null | undefined,
  meta: LiveSeriesMeta
): void {
  hydrateLiveMetaFromStorage();
  const key = buildLiveMetaKey(title, releaseYear);
  liveMetaMemoryCache.set(key, meta);
  persistLiveMetaToStorage();
  if (typeof window !== 'undefined' && !meta.miss) {
    window.dispatchEvent(new CustomEvent(LIVE_SERIES_META_UPDATED_EVENT, { detail: { key, meta } }));
  }
}

function runWithLiveMetaConcurrency<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      liveMetaActiveFetches += 1;
      task()
        .then(resolve)
        .catch(reject)
        .finally(() => {
          liveMetaActiveFetches = Math.max(0, liveMetaActiveFetches - 1);
          const next = liveMetaFetchQueue.shift();
          if (next) next();
        });
    };
    if (liveMetaActiveFetches < 2) {
      start();
    } else {
      liveMetaFetchQueue.push(start);
    }
  });
}

export async function fetchLiveSeriesMeta(
  drama?: { title?: string | null; releaseYear?: number | string | null; isMovie?: boolean } | null
): Promise<LiveSeriesMeta | null> {
  const title = (drama?.title || '').trim();
  if (!title) return null;
  const releaseYear = normalizeMetaYear(drama?.releaseYear);
  const key = buildLiveMetaKey(title, releaseYear);

  if (isLiveMetaFreshOrNegativeCached(title, releaseYear)) {
    return getCachedLiveSeriesMeta(title, releaseYear);
  }

  const existingInflight = liveMetaInflightMap.get(key);
  if (existingInflight) return existingInflight;

  const promise = runWithLiveMetaConcurrency(async () => {
    try {
      const params = new URLSearchParams();
      params.set('title', title);
      if (releaseYear && Number.isFinite(releaseYear)) {
        params.set('year', String(releaseYear));
      }
      params.set('type', drama?.isMovie ? 'movie' : 'tv');

      const res = await fetch(`/api/episode-meta?${params.toString()}`);
      if (!res.ok) {
        saveLiveSeriesMeta(title, releaseYear, { fetchedAt: Date.now(), miss: true });
        return null;
      }
      const data = await res.json();
      const seriesMeta = data?.seriesMeta;
      if (!data?.ok || !seriesMeta) {
        saveLiveSeriesMeta(title, releaseYear, { fetchedAt: Date.now(), miss: true });
        return null;
      }

      const normalized: LiveSeriesMeta = {
        title:
          typeof seriesMeta.title === 'string'
            ? seriesMeta.title
            : typeof seriesMeta.officialTitle === 'string'
            ? seriesMeta.officialTitle
            : title,
        officialTitle: typeof seriesMeta.officialTitle === 'string' ? seriesMeta.officialTitle : undefined,
        rating: typeof seriesMeta.rating === 'number' && Number.isFinite(seriesMeta.rating) ? seriesMeta.rating : null,
        voteCount: typeof seriesMeta.voteCount === 'number' ? seriesMeta.voteCount : null,
        popularity: typeof seriesMeta.popularity === 'number' ? seriesMeta.popularity : null,
        releaseYear: typeof seriesMeta.releaseYear === 'number' ? seriesMeta.releaseYear : releaseYear ?? null,
        overview:
          typeof seriesMeta.overview === 'string'
            ? seriesMeta.overview
            : typeof seriesMeta.synopsis === 'string'
            ? seriesMeta.synopsis
            : undefined,
        status: typeof seriesMeta.status === 'string' ? seriesMeta.status : undefined,
        genres: Array.isArray(seriesMeta.genres) ? seriesMeta.genres : undefined,
        director: typeof seriesMeta.director === 'string' ? seriesMeta.director : undefined,
        runtimeMin: typeof seriesMeta.runtimeMin === 'number' ? seriesMeta.runtimeMin : null,
        cast: Array.isArray(seriesMeta.cast) ? seriesMeta.cast : undefined,
        castProfiles: Array.isArray(seriesMeta.castProfiles) ? seriesMeta.castProfiles : undefined,
        posterUrl: typeof seriesMeta.posterUrl === 'string' ? seriesMeta.posterUrl : undefined,
        backdropUrl: typeof seriesMeta.backdropUrl === 'string' ? seriesMeta.backdropUrl : undefined,
        source: typeof seriesMeta.source === 'string' ? seriesMeta.source : undefined,
        totalEpisodes: typeof seriesMeta.totalEpisodes === 'number' ? seriesMeta.totalEpisodes : null,
        fetchedAt: Date.now(),
        miss: false,
      };
      saveLiveSeriesMeta(title, releaseYear, normalized);
      return normalized;
    } catch {
      saveLiveSeriesMeta(title, releaseYear, { fetchedAt: Date.now(), miss: true });
      return null;
    } finally {
      liveMetaInflightMap.delete(key);
    }
  });

  liveMetaInflightMap.set(key, promise);
  return promise;
}

export function formatLiveRatingNumber(
  liveRating?: number | string | null,
  fallbackRating?: number | string | null
): string {
  const live = Number(liveRating);
  if (Number.isFinite(live) && live > 0) {
    return live.toFixed(1);
  }
  const fb = Number(fallbackRating);
  return Number.isFinite(fb) && fb > 0 ? fb.toFixed(1) : '8.8';
}

export function formatLiveRating(
  liveRating?: number | string | null,
  fallbackRating?: number | string | null
): string {
  return `★ ${formatLiveRatingNumber(liveRating, fallbackRating)}`;
}

export function useLiveSeriesMeta(
  drama?: { title?: string | null; releaseYear?: number | string | null; rating?: number | string | null; isMovie?: boolean } | null
): LiveSeriesMeta | null {
  const title = (drama?.title || '').trim();
  const releaseYear = normalizeMetaYear(drama?.releaseYear);
  const isMovie = drama?.isMovie;

  const [meta, setMeta] = useState<LiveSeriesMeta | null>(() =>
    getCachedLiveSeriesMeta(title, releaseYear)
  );

  useEffect(() => {
    if (!title) {
      setMeta(null);
      return;
    }

    const cached = getCachedLiveSeriesMeta(title, releaseYear);
    if (cached) {
      setMeta(cached);
    } else {
      setMeta(null);
    }

    let cancelled = false;
    if (!isLiveMetaFreshOrNegativeCached(title, releaseYear)) {
      fetchLiveSeriesMeta({ title, releaseYear, isMovie }).then((res) => {
        if (!cancelled && res) {
          setMeta(res);
        }
      });
    }

    const targetKey = buildLiveMetaKey(title, releaseYear);
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; meta: LiveSeriesMeta }>).detail;
      if (detail?.key === targetKey && !detail.meta.miss) {
        setMeta(detail.meta);
      }
    };
    window.addEventListener(LIVE_SERIES_META_UPDATED_EVENT, onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(LIVE_SERIES_META_UPDATED_EVENT, onUpdated);
    };
  }, [title, releaseYear, isMovie]);

  return meta;
}

// ============================================================================
// PART 5: DAILY WATCH STREAKS + DRAMA TRIVIA + UNLOCKABLE VISUAL THEMES
// ============================================================================

export const GAMIFICATION_STORAGE_KEY = 'asiaflix_gamification_v1';
export const GAMIFICATION_UPDATED_EVENT = 'asiaflix-gamification-updated';

export type UnlockableThemeId =
  | 'snow'
  | 'sakura'
  | 'embers'
  | 'off'
  | 'seoul_neon'
  | 'rainy_cafe'
  | 'retro_90s';

export interface UnlockableThemeMeta {
  id: UnlockableThemeId;
  label: string;
  emoji: string;
  description: string;
  unlockHint: string;
  isRewardTheme: boolean;
}

export const UNLOCKABLE_THEME_CATALOG: UnlockableThemeMeta[] = [
  {
    id: 'seoul_neon',
    label: 'Seoul Neon Vibes',
    emoji: '🌆',
    description: 'Glowing cyberpunk magenta & cyan skyline mist.',
    unlockHint: 'Unlock at 3-day Watch Streak or 1 Arcade Win',
    isRewardTheme: true,
  },
  {
    id: 'rainy_cafe',
    label: 'Rainy Cafe Mood',
    emoji: '☕',
    description: 'Warm amber cafe glow with gentle diagonal rain.',
    unlockHint: 'Unlock at 5-day Watch Streak or 2 Arcade Wins',
    isRewardTheme: true,
  },
  {
    id: 'retro_90s',
    label: 'Retro 90s VHS',
    emoji: '📼',
    description: 'Classic synthwave scanlines & nostalgic film grain.',
    unlockHint: 'Unlock at 7-day Watch Streak or 3 Arcade Wins',
    isRewardTheme: true,
  },
];

export const GAMIFICATION_BADGE_CATALOG: Record<
  string,
  { id: string; label: string; emoji: string; description: string }
> = {
  first_step: {
    id: 'first_step',
    label: 'Day 1 Starter',
    emoji: '🔥',
    description: 'Started your daily AsiaFlix watch streak.',
  },
  streak_3: {
    id: 'streak_3',
    label: '3-Day Binger',
    emoji: '⚡',
    description: 'Maintained a 3-day streaming streak.',
  },
  streak_5: {
    id: 'streak_5',
    label: '5-Day Devotee',
    emoji: '☕',
    description: 'Maintained a 5-day streaming streak.',
  },
  streak_7: {
    id: 'streak_7',
    label: '7-Day Legend',
    emoji: '👑',
    description: 'Hit a full 7-day K-Drama marathon streak.',
  },
  trivia_rookie: {
    id: 'trivia_rookie',
    label: 'Arcade Winner',
    emoji: '🧠',
    description: 'Won your first Arcade Trivia or Memory game.',
  },
  trivia_master: {
    id: 'trivia_master',
    label: 'Drama Scholar',
    emoji: '🏆',
    description: 'Earned 3+ wins in the Drama Arcade.',
  },
};

export interface GamificationState {
  streakDays: number;
  bestStreak: number;
  lastWatchDate: string;
  quizWins: number;
  totalQuizzesPlayed: number;
  unlockedThemes: UnlockableThemeId[];
  activeTheme: UnlockableThemeId;
  badges: string[];
  lastUnlockNotice?: {
    themeId?: UnlockableThemeId;
    label: string;
    at: number;
  } | null;
}

const BASE_FREE_THEMES: UnlockableThemeId[] = [
  'snow',
  'sakura',
  'embers',
  'off',
];

function computeUnlockedThemesAndBadges(
  streakDays: number,
  quizWins: number,
  existingThemes: UnlockableThemeId[],
  existingBadges: string[]
): {
  unlockedThemes: UnlockableThemeId[];
  badges: string[];
  newlyUnlockedThemes: UnlockableThemeId[];
  newlyUnlockedBadges: string[];
} {
  const themeSet = new Set<UnlockableThemeId>([...BASE_FREE_THEMES, ...existingThemes]);
  const badgeSet = new Set<string>(existingBadges);
  const newlyUnlockedThemes: UnlockableThemeId[] = [];
  const newlyUnlockedBadges: string[] = [];

  const grantTheme = (t: UnlockableThemeId) => {
    if (!themeSet.has(t)) {
      themeSet.add(t);
      newlyUnlockedThemes.push(t);
    }
  };

  const grantBadge = (b: string) => {
    if (!badgeSet.has(b)) {
      badgeSet.add(b);
      newlyUnlockedBadges.push(b);
    }
  };

  if (streakDays >= 1) grantBadge('first_step');
  if (streakDays >= 3) grantBadge('streak_3');
  if (streakDays >= 5) grantBadge('streak_5');
  if (streakDays >= 7) grantBadge('streak_7');
  if (quizWins >= 1) grantBadge('trivia_rookie');
  if (quizWins >= 3) grantBadge('trivia_master');

  if (streakDays >= 3 || quizWins >= 1) grantTheme('seoul_neon');
  if (streakDays >= 5 || quizWins >= 2) grantTheme('rainy_cafe');
  if (streakDays >= 7 || quizWins >= 3) grantTheme('retro_90s');

  return {
    unlockedThemes: Array.from(themeSet),
    badges: Array.from(badgeSet),
    newlyUnlockedThemes,
    newlyUnlockedBadges,
  };
}

export function getGamificationState(): GamificationState {
  const vipStats = getVipStats();
  const base: GamificationState = {
    streakDays: Math.max(0, vipStats.streakDays),
    bestStreak: Math.max(0, vipStats.streakDays),
    lastWatchDate: vipStats.lastWatchDate || '',
    quizWins: 0,
    totalQuizzesPlayed: 0,
    unlockedThemes: [...BASE_FREE_THEMES],
    activeTheme: 'snow',
    badges: [],
    lastUnlockNotice: null,
  };

  if (typeof window === 'undefined') return base;

  try {
    const raw = localStorage.getItem(GAMIFICATION_STORAGE_KEY);
    const savedMode = (localStorage.getItem('asiaflix_particle_mode') || 'snow') as UnlockableThemeId;
    if (!raw) {
      const synced = computeUnlockedThemesAndBadges(base.streakDays, 0, [], []);
      return {
        ...base,
        unlockedThemes: synced.unlockedThemes,
        badges: synced.badges,
        activeTheme: synced.unlockedThemes.includes(savedMode) ? savedMode : 'snow',
      };
    }
    const parsed = JSON.parse(raw) as Partial<GamificationState>;
    const mergedStreak = Math.max(Number(parsed.streakDays) || 0, vipStats.streakDays);
    const quizWins = Math.max(0, Number(parsed.quizWins) || 0);
    const existingThemes = Array.isArray(parsed.unlockedThemes)
      ? (parsed.unlockedThemes as UnlockableThemeId[])
      : [];
    const existingBadges = Array.isArray(parsed.badges)
      ? parsed.badges.filter((b): b is string => typeof b === 'string')
      : [];
    const synced = computeUnlockedThemesAndBadges(
      mergedStreak,
      quizWins,
      existingThemes,
      existingBadges
    );
    const candidateActive = (parsed.activeTheme || savedMode || 'snow') as UnlockableThemeId;
    const activeTheme = synced.unlockedThemes.includes(candidateActive) ? candidateActive : 'snow';

    return {
      streakDays: mergedStreak,
      bestStreak: Math.max(Number(parsed.bestStreak) || 0, mergedStreak),
      lastWatchDate:
        typeof parsed.lastWatchDate === 'string' && parsed.lastWatchDate
          ? parsed.lastWatchDate
          : vipStats.lastWatchDate || '',
      quizWins,
      totalQuizzesPlayed: Math.max(quizWins, Number(parsed.totalQuizzesPlayed) || 0),
      unlockedThemes: synced.unlockedThemes,
      activeTheme,
      badges: synced.badges,
      lastUnlockNotice: parsed.lastUnlockNotice || null,
    };
  } catch {
    return base;
  }
}

export function saveGamificationState(state: GamificationState): GamificationState {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new CustomEvent(GAMIFICATION_UPDATED_EVENT, { detail: state }));
    } catch {
      // ignore storage quota errors
    }
  }
  return state;
}

export function applyVisualThemeToDocument(themeId: UnlockableThemeId): void {
  if (typeof document === 'undefined') return;
  if (
    themeId === 'seoul_neon' ||
    themeId === 'rainy_cafe' ||
    themeId === 'retro_90s'
  ) {
    document.documentElement.setAttribute('data-theme', themeId);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

export function setActiveVisualTheme(themeId: UnlockableThemeId): GamificationState {
  const current = getGamificationState();
  const safeTheme = current.unlockedThemes.includes(themeId) ? themeId : 'snow';
  const next: GamificationState = {
    ...current,
    activeTheme: safeTheme,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('asiaflix_particle_mode', safeTheme);
    } catch {
      // ignore
    }
  }
  applyVisualThemeToDocument(safeTheme);
  return saveGamificationState(next);
}

export function recordWatchActivityGamification(): {
  state: GamificationState;
  newlyUnlockedThemes: UnlockableThemeId[];
  newlyUnlockedBadges: string[];
} {
  const current = getGamificationState();
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();

  let nextStreak = current.streakDays;
  if (current.lastWatchDate === today) {
    nextStreak = Math.max(1, current.streakDays);
  } else if (current.lastWatchDate === yesterday) {
    nextStreak = Math.max(1, current.streakDays + 1);
  } else {
    nextStreak = 1;
  }

  // Also sync VipStats daily streak if needed
  const vipStats = getVipStats();
  if (vipStats.lastWatchDate !== today || vipStats.streakDays < nextStreak) {
    saveVipStats({
      ...vipStats,
      streakDays: Math.max(vipStats.streakDays, nextStreak),
      lastWatchDate: today,
    });
  }

  const synced = computeUnlockedThemesAndBadges(
    nextStreak,
    current.quizWins,
    current.unlockedThemes,
    current.badges
  );

  const firstNewThemeId = synced.newlyUnlockedThemes[0];
  const themeMeta = firstNewThemeId
    ? UNLOCKABLE_THEME_CATALOG.find((t) => t.id === firstNewThemeId)
    : undefined;

  const nextState: GamificationState = {
    ...current,
    streakDays: nextStreak,
    bestStreak: Math.max(current.bestStreak, nextStreak),
    lastWatchDate: today,
    unlockedThemes: synced.unlockedThemes,
    badges: synced.badges,
    lastUnlockNotice: themeMeta
      ? {
          themeId: themeMeta.id,
          label: `Unlocked ${themeMeta.emoji} ${themeMeta.label}!`,
          at: Date.now(),
        }
      : current.lastUnlockNotice || null,
  };

  saveGamificationState(nextState);
  return {
    state: nextState,
    newlyUnlockedThemes: synced.newlyUnlockedThemes,
    newlyUnlockedBadges: synced.newlyUnlockedBadges,
  };
}

export function recordQuizWinGamification(): {
  state: GamificationState;
  newlyUnlockedThemes: UnlockableThemeId[];
  newlyUnlockedBadges: string[];
} {
  const current = getGamificationState();
  const nextWins = current.quizWins + 1;
  const synced = computeUnlockedThemesAndBadges(
    current.streakDays,
    nextWins,
    current.unlockedThemes,
    current.badges
  );

  const firstNewThemeId = synced.newlyUnlockedThemes[0];
  const themeMeta = firstNewThemeId
    ? UNLOCKABLE_THEME_CATALOG.find((t) => t.id === firstNewThemeId)
    : undefined;

  const nextState: GamificationState = {
    ...current,
    quizWins: nextWins,
    totalQuizzesPlayed: current.totalQuizzesPlayed + 1,
    unlockedThemes: synced.unlockedThemes,
    badges: synced.badges,
    lastUnlockNotice: themeMeta
      ? {
          themeId: themeMeta.id,
          label: `Unlocked ${themeMeta.emoji} ${themeMeta.label}!`,
          at: Date.now(),
        }
      : current.lastUnlockNotice || null,
  };

  saveGamificationState(nextState);
  return {
    state: nextState,
    newlyUnlockedThemes: synced.newlyUnlockedThemes,
    newlyUnlockedBadges: synced.newlyUnlockedBadges,
  };
}
