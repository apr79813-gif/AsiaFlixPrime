import { OFFICIAL_WATERMARK_LOGO_URL } from '../components/AnimatedChannelLogo';

export type TrailerGenrePack = 'thriller' | 'romance' | 'fantasy' | 'emotional';
export type TrailerLengthPreset = '45' | '60' | '90';
export type TrailerResolution = '720p' | '1080p';
export type TrailerColorGrade = 'obsidian' | 'crimson' | 'warm_kdrama' | 'anime_neon';
export type SceneTitleStyle = 'lower_third' | 'center_slam' | 'minimal_tag';
export type TrailerAct = 'act1' | 'act2' | 'act3' | 'stinger';

export interface TrailerEpisodeSource {
  id: string;
  file: File;
  name: string;
  episodeNumber: number;
  label: string;
  isFinale: boolean;
  durationSec?: number;
}

export interface TrailerClip {
  id: string;
  sourceId: string;
  episodeNumber: number;
  episodeLabel: string;
  startSec: number;
  durationSec: number;
  maxDurationSec: number;
  act: TrailerAct;
  sceneName: string;
  sceneNameStyle: SceneTitleStyle;
  showSceneName: boolean;
  transition: 'flash' | 'glitch' | 'black_dip';
  thumbnailUrl: string;
  motionScore: number;
}

export interface TrailerBlueprintConfig {
  seriesTitle: string;
  releaseYear: string;
  audioBadge: string;
  lengthPreset: TrailerLengthPreset;
  resolution: TrailerResolution;
  genrePack: TrailerGenrePack;
  sceneNameStyle: SceneTitleStyle;
  colorGrade: TrailerColorGrade;
  cinemaBars: boolean;
  showEpisodeTags: boolean;
  includeStinger: boolean;
  includeIntroOutro: boolean;
  showCornerWatermark: boolean;
  enableSfx: boolean;
  actTagline1: string;
  actTagline2: string;
  dialogueVolumePct: number;
  bgmVolumePct: number;
  sfxVolumePct: number;
  customBgmFile: File | null;
  logoUrl?: string;
}

export interface TrailerScanProgress {
  stageLabel: string;
  pct: number;
  episodeIdx: number;
  totalEpisodes: number;
}

export interface TrailerRenderProgress {
  stageLabel: string;
  pct: number;
  currentClipIdx: number;
  totalClips: number;
}

export interface TrailerRenderResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationSec: number;
  width: number;
  height: number;
}

export const GENRE_SCENE_PACKS: Record<
  TrailerGenrePack,
  {
    label: string;
    emoji: string;
    actTagline1: string;
    actTagline2: string;
    accentHex: string;
    scenes: string[];
  }
> = {
  thriller: {
    label: 'Thriller / Action',
    emoji: '🔥',
    actTagline1: 'EVERY SECRET HAS A PRICE',
    actTagline2: 'NO ONE IS SAFE',
    accentHex: '#e50914',
    scenes: [
      'THE BEGINNING',
      'ONE MISTAKE',
      'HIDDEN TRUTH',
      'THE TRAP',
      'NO ESCAPE',
      'THE BETRAYAL',
      'EVERYTHING CHANGES',
      'FINAL SHOWDOWN',
      'WHO SURVIVES?',
    ],
  },
  romance: {
    label: 'Romance / K-Drama',
    emoji: '💖',
    actTagline1: 'TWO HEARTS, ONE DESTINY',
    actTagline2: 'LOVE AGAINST TIME',
    accentHex: '#ff2b6d',
    scenes: [
      'FIRST MEETING',
      'UNSPOKEN WORDS',
      'FATE INTERVENES',
      'A SECRET PROMISE',
      'BROKEN HEARTS',
      'ONE LAST CHANCE',
      'FOREVER BEGINS',
    ],
  },
  fantasy: {
    label: 'Fantasy / Anime',
    emoji: '⚡',
    actTagline1: 'A POWER AWAKENS',
    actTagline2: 'DEFY YOUR DESTINY',
    accentHex: '#a855f7',
    scenes: [
      'THE AWAKENING',
      'FORBIDDEN POWER',
      'SHADOWS RISE',
      'THE CHOSEN ONE',
      'CLASH OF WORLDS',
      'BEYOND LIMITS',
      'A NEW LEGEND',
    ],
  },
  emotional: {
    label: 'Emotional Drama',
    emoji: '🎭',
    actTagline1: 'TRUTH RUNS DEEP',
    actTagline2: 'STAND AGAINST ALL ODDS',
    accentHex: '#f59e0b',
    scenes: [
      'BEHIND THE SMILE',
      'SILENT STRUGGLE',
      'TRUTH UNCOVERED',
      'AGAINST ALL ODDS',
      'THE TURNING POINT',
      'NEVER GIVE UP',
    ],
  },
};

export const COLOR_GRADE_META: Record<
  TrailerColorGrade,
  { label: string; desc: string; cssFilter: string; tintRgba: string; previewBg: string }
> = {
  obsidian: {
    label: 'Cinema Obsidian',
    desc: 'Deep blacks & crisp theatrical contrast',
    cssFilter: 'contrast(1.16) saturate(0.92) brightness(0.94)',
    tintRgba: 'rgba(10, 12, 22, 0.14)',
    previewBg: 'linear-gradient(135deg, #050608 0%, #1d2230 100%)',
  },
  crimson: {
    label: 'Crimson Thriller',
    desc: 'High-drama red shadows & sharp highlights',
    cssFilter: 'contrast(1.22) saturate(1.08) brightness(0.92)',
    tintRgba: 'rgba(185, 16, 36, 0.14)',
    previewBg: 'linear-gradient(135deg, #1b0408 0%, #991b1b 100%)',
  },
  warm_kdrama: {
    label: 'Warm K-Drama',
    desc: 'Golden skin tones & soft romantic glow',
    cssFilter: 'contrast(1.08) saturate(1.14) sepia(0.14) brightness(1.02)',
    tintRgba: 'rgba(245, 158, 11, 0.10)',
    previewBg: 'linear-gradient(135deg, #2b180b 0%, #d97706 100%)',
  },
  anime_neon: {
    label: 'Anime Neon',
    desc: 'Vibrant violet/cyan cyber energy',
    cssFilter: 'contrast(1.2) saturate(1.38) brightness(1.02)',
    tintRgba: 'rgba(139, 92, 246, 0.14)',
    previewBg: 'linear-gradient(135deg, #1b0836 0%, #06b6d4 100%)',
  },
};

export const DEFAULT_TRAILER_CONFIG: TrailerBlueprintConfig = {
  seriesTitle: 'ASIAFLIX ORIGINAL',
  releaseYear: '2026',
  audioBadge: 'HINDI DUBBED',
  lengthPreset: '60',
  resolution: '720p',
  genrePack: 'thriller',
  sceneNameStyle: 'lower_third',
  colorGrade: 'obsidian',
  cinemaBars: true,
  showEpisodeTags: true,
  includeStinger: true,
  includeIntroOutro: true,
  showCornerWatermark: true,
  enableSfx: true,
  actTagline1: GENRE_SCENE_PACKS.thriller.actTagline1,
  actTagline2: GENRE_SCENE_PACKS.thriller.actTagline2,
  dialogueVolumePct: 85,
  bgmVolumePct: 55,
  sfxVolumePct: 75,
  customBgmFile: null,
  logoUrl: OFFICIAL_WATERMARK_LOGO_URL,
};

function makeId(prefix = 'clip'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

export function parseEpisodeNumberFromFilename(fileName: string, fallbackIndex: number): {
  epNum: number;
  isFinale: boolean;
} {
  const clean = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_.-]+/g, ' ');
  const isFinale = /\b(finale|final|end|last\s*ep)\b/i.test(clean);

  const sxeMatch = clean.match(/\bS\d{1,2}\s*E(\d{1,3})\b/i);
  if (sxeMatch) return { epNum: Math.max(1, parseInt(sxeMatch[1], 10)), isFinale };

  const epWordMatch = clean.match(/\b(?:episode|ep|e)\s*0*(\d{1,3})\b/i);
  if (epWordMatch) return { epNum: Math.max(1, parseInt(epWordMatch[1], 10)), isFinale };

  // Strip resolution tokens like 1080p, 720p, 480p, 2026 so we don't confuse them for episode numbers
  const stripped = clean
    .replace(/\b(2160|1440|1080|720|480|360|240)p?\b/gi, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b(x264|x265|h264|h265|10bit|8bit)\b/gi, ' ');
  const numMatches = [...stripped.matchAll(/\b0*(\d{1,3})\b/g)];
  if (numMatches.length > 0) {
    const picked = parseInt(numMatches[numMatches.length - 1][1], 10);
    if (Number.isFinite(picked) && picked > 0 && picked <= 500) {
      return { epNum: picked, isFinale };
    }
  }

  return { epNum: fallbackIndex + 1, isFinale };
}

export function sortEpisodeFilesChronologically(files: File[]): TrailerEpisodeSource[] {
  const mapped = files.map((file, idx) => {
    const { epNum, isFinale } = parseEpisodeNumberFromFilename(file.name, idx);
    return {
      id: makeId('ep'),
      file,
      name: file.name,
      episodeNumber: epNum,
      label: isFinale ? 'FINALE' : `EP ${String(epNum).padStart(2, '0')}`,
      isFinale,
    };
  });
  mapped.sort((a, b) => a.episodeNumber - b.episodeNumber || a.name.localeCompare(b.name));
  // Mark last episode as FINALE only if >= 2 files and explicitly tagged finale
  return mapped.map((item, idx) => {
    const isLast = mapped.length >= 2 && idx === mapped.length - 1 && item.isFinale;
    return {
      ...item,
      isFinale: isLast,
      label: isLast ? 'FINALE' : `EP ${String(item.episodeNumber).padStart(2, '0')}`,
    };
  });
}

function getTargetClipCounts(lengthPreset: TrailerLengthPreset): {
  act1: number;
  act2: number;
  act3: number;
} {
  if (lengthPreset === '45') return { act1: 3, act2: 3, act3: 2 }; // 8 + stinger = 9
  if (lengthPreset === '90') return { act1: 4, act2: 5, act3: 4 }; // 13 + stinger = 14
  return { act1: 3, act2: 4, act3: 3 }; // 60s default: 10 + stinger = 11
}

function getClipDurationRange(act: TrailerAct, lengthPreset: TrailerLengthPreset): number {
  if (act === 'stinger') return 2.5;
  if (lengthPreset === '45') {
    return act === 'act1' ? 3.2 : act === 'act2' ? 2.4 : 1.4;
  }
  if (lengthPreset === '90') {
    return act === 'act1' ? 4.0 : act === 'act2' ? 3.0 : 1.8;
  }
  return act === 'act1' ? 3.5 : act === 'act2' ? 2.6 : 1.5;
}

export function reapplyGenreSceneNames(
  clips: TrailerClip[],
  genrePack: TrailerGenrePack,
  style?: SceneTitleStyle
): TrailerClip[] {
  const pool = GENRE_SCENE_PACKS[genrePack].scenes;
  return clips.map((clip, idx) => ({
    ...clip,
    sceneName:
      clip.act === 'stinger'
        ? pool[pool.length - 1]
        : pool[idx % Math.max(1, pool.length - (clips.some((c) => c.act === 'stinger') ? 1 : 0))],
    sceneNameStyle: style || clip.sceneNameStyle,
  }));
}

function waitForVideoEvent(video: HTMLVideoElement, eventName: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener(eventName, onOk);
      video.removeEventListener('error', onErr);
      fn();
    };
    const onOk = () => done(resolve);
    const onErr = () => done(() => reject(new Error(`Video failed while waiting for ${eventName}`)));
    const timer = window.setTimeout(() => done(() => resolve()), timeoutMs);
    video.addEventListener(eventName, onOk, { once: true });
    video.addEventListener('error', onErr, { once: true });
  });
}

function computeFrameMetrics(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  prevLuma: Float32Array | null
): { contrast: number; motion: number; luma: Float32Array } {
  const data = ctx.getImageData(0, 0, w, h).data;
  const totalPx = w * h;
  const luma = new Float32Array(totalPx);
  let sum = 0;
  let sumSq = 0;
  let diffSum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    luma[p] = y;
    sum += y;
    sumSq += y * y;
    if (prevLuma) diffSum += Math.abs(y - prevLuma[p]);
  }
  const mean = sum / totalPx;
  const variance = Math.max(0, sumSq / totalPx - mean * mean);
  const stdDev = Math.sqrt(variance);
  // Penalize near-black or completely blown-out white frames
  const brightnessBonus = mean > 22 && mean < 215 ? 1 : 0.35;
  const contrast = stdDev * brightnessBonus;
  const motion = prevLuma ? diffSum / totalPx : 0;
  return { contrast, motion, luma };
}

interface ScannedMoment {
  sourceId: string;
  episodeNumber: number;
  episodeLabel: string;
  startSec: number;
  maxDurationSec: number;
  score: number;
  thumbnailUrl: string;
  positionRatio: number; // 0 = early episode, 1 = late episode
}

/**
 * Sequentially scans 1 or more local episode files one-by-one (revoking each blob URL after scanning)
 * so full seasons (e.g., 16 episodes) never crash browser RAM.
 */
export async function analyzeSeriesForTrailerClips(
  sources: TrailerEpisodeSource[],
  config: TrailerBlueprintConfig,
  onProgress?: (p: TrailerScanProgress) => void,
  signal?: AbortSignal,
  seedOffset = 0
): Promise<{ clips: TrailerClip[]; updatedSources: TrailerEpisodeSource[] }> {
  if (sources.length === 0) {
    throw new Error('Add at least 1 local video episode first.');
  }

  const probeW = 160;
  const probeH = 90;
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeW;
  probeCanvas.height = probeH;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 320;
  thumbCanvas.height = 180;
  const thumbCtx = thumbCanvas.getContext('2d');

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const allMoments: ScannedMoment[] = [];
  const updatedSources: TrailerEpisodeSource[] = [];

  const samplesPerEp: number =
    sources.length === 1 ? 18 : sources.length <= 4 ? 10 : sources.length <= 8 ? 6 : 4;

  for (let epIdx = 0; epIdx < sources.length; epIdx++) {
    if (signal?.aborted) throw new Error('Trailer scan cancelled.');
    const src = sources[epIdx];
    const objUrl = URL.createObjectURL(src.file);
    let durationSec = src.durationSec || 0;

    onProgress?.({
      stageLabel: `Scanning ${src.label} (${epIdx + 1}/${sources.length})…`,
      pct: Math.round((epIdx / sources.length) * 85),
      episodeIdx: epIdx,
      totalEpisodes: sources.length,
    });

    try {
      video.src = objUrl;
      video.load();
      await waitForVideoEvent(video, 'loadedmetadata', 9000);
      durationSec = Number.isFinite(video.duration) && video.duration > 1 ? video.duration : 120;
      updatedSources.push({ ...src, durationSec });

      const usableStart = durationSec * 0.04;
      const usableEnd = Math.max(usableStart + 4, durationSec * 0.94 - 4);
      const span = Math.max(1, usableEnd - usableStart);

      let prevLuma: Float32Array | null = null;
      const epMoments: ScannedMoment[] = [];

      for (let s = 0; s < samplesPerEp; s++) {
        if (signal?.aborted) throw new Error('Trailer scan cancelled.');
        const frac = samplesPerEp === 1 ? 0.5 : s / (samplesPerEp - 1);
        const jitter = seedOffset > 0 ? ((Math.sin(s * 7.3 + epIdx * 11.1 + seedOffset * 3.7) * 0.5) * (span / samplesPerEp) * 0.55) : 0;
        const ts = Math.max(usableStart, Math.min(usableEnd, usableStart + frac * span + jitter));

        try {
          video.currentTime = ts;
          await waitForVideoEvent(video, 'seeked', 4500);
        } catch {
          continue;
        }

        let contrast = 20;
        let motion = 10;
        if (probeCtx && video.readyState >= 2) {
          probeCtx.drawImage(video, 0, 0, probeW, probeH);
          const metrics = computeFrameMetrics(probeCtx, probeW, probeH, prevLuma);
          contrast = metrics.contrast;
          motion = metrics.motion;
          prevLuma = metrics.luma;
        }

        let thumbnailUrl = '';
        if (thumbCtx && video.readyState >= 2) {
          thumbCtx.drawImage(video, 0, 0, 320, 180);
          try {
            thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
          } catch {
            thumbnailUrl = '';
          }
        }

        const positionRatio = sources.length === 1 ? frac : epIdx / Math.max(1, sources.length - 1);
        epMoments.push({
          sourceId: src.id,
          episodeNumber: src.episodeNumber,
          episodeLabel: src.label,
          startSec: Math.round(ts * 10) / 10,
          maxDurationSec: Math.max(4, Math.floor(durationSec)),
          score: contrast * 0.65 + motion * 1.15,
          thumbnailUrl,
          positionRatio,
        });
      }

      // Keep top-scoring well-spaced moments from this episode
      const sorted = [...epMoments].sort((a, b) => b.score - a.score);
      const picked: ScannedMoment[] = [];
      const minGap = Math.max(3, durationSec / Math.max(6, samplesPerEp * 1.2));
      for (const m of sorted) {
        if (picked.every((p) => Math.abs(p.startSec - m.startSec) >= minGap)) {
          picked.push(m);
        }
        if (picked.length >= Math.max(3, Math.ceil(14 / sources.length) + 1)) break;
      }
      allMoments.push(...(picked.length > 0 ? picked : epMoments.slice(0, 2)));
    } catch (err) {
      if (signal?.aborted) throw err;
      updatedSources.push({ ...src, durationSec: durationSec || 60 });
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objUrl);
    }
  }

  onProgress?.({
    stageLabel: 'Building 3-Act Full-Series Timeline…',
    pct: 94,
    episodeIdx: sources.length,
    totalEpisodes: sources.length,
  });

  if (allMoments.length === 0) {
    throw new Error('Could not read video frames from the selected files. Try standard MP4/WebM files.');
  }

  const counts = getTargetClipCounts(config.lengthPreset);
  const totalMain = counts.act1 + counts.act2 + counts.act3;
  const needTotal = totalMain + (config.includeStinger ? 1 : 0);

  // Split pool chronologically into early (Act 1), mid (Act 2), late (Act 3)
  const sortedByPos = [...allMoments].sort((a, b) => a.positionRatio - b.positionRatio || a.startSec - b.startSec);
  const third = Math.max(1, Math.ceil(sortedByPos.length / 3));
  const earlyPool = sortedByPos.slice(0, third).sort((a, b) => b.score - a.score);
  const midPool = sortedByPos.slice(third, third * 2).sort((a, b) => b.score - a.score);
  const latePool = sortedByPos.slice(third * 2).sort((a, b) => b.score - a.score);

  const usedKeys = new Set<string>();
  const keyOf = (m: ScannedMoment) => `${m.sourceId}@${Math.round(m.startSec)}`;

  const takeFromPool = (pool: ScannedMoment[], desired: number): ScannedMoment[] => {
    const out: ScannedMoment[] = [];
    for (const m of pool) {
      if (out.length >= desired) break;
      const k = keyOf(m);
      if (!usedKeys.has(k)) {
        usedKeys.add(k);
        out.push(m);
      }
    }
    if (out.length < desired) {
      const backup = [...sortedByPos].sort((a, b) => b.score - a.score);
      for (const m of backup) {
        if (out.length >= desired) break;
        const k = keyOf(m);
        if (!usedKeys.has(k)) {
          usedKeys.add(k);
          out.push(m);
        }
      }
    }
    // If still fewer moments than requested (tiny single file), duplicate distinct offsets
    while (out.length < desired && allMoments.length > 0) {
      const ref = allMoments[(out.length + seedOffset) % allMoments.length];
      out.push({
        ...ref,
        startSec: Math.min(Math.max(1, ref.maxDurationSec - 5), ref.startSec + (out.length + 1) * 4),
      });
    }
    return out;
  };

  const act1Moments = takeFromPool(earlyPool, counts.act1).sort((a, b) => a.positionRatio - b.positionRatio);
  const act2Moments = takeFromPool(midPool, counts.act2).sort((a, b) => a.positionRatio - b.positionRatio);
  const act3Moments = takeFromPool(latePool, counts.act3).sort((a, b) => b.score - a.score);
  const stingerMoments = config.includeStinger
    ? takeFromPool([...latePool].sort((a, b) => b.positionRatio - a.positionRatio || b.score - a.score), 1)
    : [];

  const packScenes = GENRE_SCENE_PACKS[config.genrePack].scenes;
  const clips: TrailerClip[] = [];

  const pushClip = (m: ScannedMoment, act: TrailerAct, idx: number, transition: TrailerClip['transition']) => {
    const dur = getClipDurationRange(act, config.lengthPreset);
    const safeStart = Math.max(0, Math.min(Math.max(0, m.maxDurationSec - dur - 0.5), m.startSec));
    const sceneName =
      act === 'stinger'
        ? packScenes[packScenes.length - 1]
        : packScenes[idx % Math.max(1, packScenes.length - (config.includeStinger ? 1 : 0))];
    clips.push({
      id: makeId('clip'),
      sourceId: m.sourceId,
      episodeNumber: m.episodeNumber,
      episodeLabel: m.episodeLabel,
      startSec: Math.round(safeStart * 10) / 10,
      durationSec: dur,
      maxDurationSec: m.maxDurationSec,
      act,
      sceneName,
      sceneNameStyle: config.sceneNameStyle,
      showSceneName: true,
      transition,
      thumbnailUrl: m.thumbnailUrl,
      motionScore: Math.round(m.score),
    });
  };

  act1Moments.forEach((m, i) => pushClip(m, 'act1', i, i === 0 ? 'black_dip' : 'black_dip'));
  act2Moments.forEach((m, i) => pushClip(m, 'act2', counts.act1 + i, i % 2 === 0 ? 'flash' : 'black_dip'));
  act3Moments.forEach((m, i) => pushClip(m, 'act3', counts.act1 + counts.act2 + i, i % 2 === 0 ? 'glitch' : 'flash'));
  if (stingerMoments[0]) {
    pushClip(stingerMoments[0], 'stinger', needTotal - 1, 'flash');
  }

  onProgress?.({
    stageLabel: `Ready! Picked ${clips.length} cinematic scenes across ${sources.length} episode${sources.length === 1 ? '' : 's'}.`,
    pct: 100,
    episodeIdx: sources.length,
    totalEpisodes: sources.length,
  });

  return { clips, updatedSources };
}

export function pickBestSupportedRecorderMime(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // keep checking
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

function loadLogoImage(url?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const src = url || OFFICIAL_WATERMARK_LOGO_URL;
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function triggerSubBassBoom(ctx: AudioContext, dest: GainNode, durationSec = 1.6, peak = 0.72) {
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + durationSec * 0.85);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  } catch {
    // ignore audio synth error
  }
}

function triggerRiserHit(ctx: AudioContext, dest: GainNode, isClimax = false) {
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isClimax ? 'sawtooth' : 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(isClimax ? 1800 : 900, now + 0.25);

    osc.frequency.setValueAtTime(isClimax ? 90 : 68, now);
    osc.frequency.exponentialRampToValueAtTime(isClimax ? 28 : 38, now + 0.45);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(isClimax ? 0.38 : 0.24, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.55);
  } catch {
    // ignore
  }
}

function triggerHeartbeat(ctx: AudioContext, dest: GainNode) {
  try {
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 72 : 58, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.16);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.36 : 0.24, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  } catch {
    // ignore
  }
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.52) {
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.22, w * 0.5, h * 0.5, w * 0.68);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawLetterbox(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // 2.39:1 Anamorphic bars inside 16:9 frame
  const targetH = w / 2.39;
  const barH = Math.max(0, Math.round((h - targetH) / 2));
  if (barH <= 0) return;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);
}

function drawCornerWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  logoImg: HTMLImageElement | null,
  cinemaBars: boolean
) {
  const topOffset = cinemaBars ? Math.round((h - w / 2.39) / 2) + Math.round(h * 0.025) : Math.round(h * 0.035);
  const padRight = Math.round(w * 0.03);
  ctx.save();
  ctx.globalAlpha = 0.62;
  if (logoImg && logoImg.naturalWidth > 0) {
    const lh = Math.round(h * 0.042);
    const lw = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * lh);
    ctx.drawImage(logoImg, w - padRight - lw, topOffset, lw, lh);
  } else {
    ctx.font = `900 ${Math.round(h * 0.026)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ASIAFLIX PRIME', w - padRight, topOffset);
  }
  ctx.restore();
}

function drawSceneTitleOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: TrailerClip,
  elapsed: number,
  accentHex: string,
  cinemaBars: boolean,
  showEpisodeTags: boolean
) {
  const barH = cinemaBars ? Math.max(0, Math.round((h - w / 2.39) / 2)) : 0;
  const fadeIn = Math.min(1, elapsed / 0.32);
  const fadeOut = Math.min(1, Math.max(0, (clip.durationSec - elapsed) / 0.28));
  const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
  if (alpha <= 0.01) return;

  const ease = 1 - Math.pow(1 - Math.min(1, elapsed / 0.38), 3);

  // Episode tag badge (top-left)
  if (showEpisodeTags && clip.episodeLabel) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    const x = Math.round(w * 0.04);
    const y = barH + Math.round(h * 0.035);
    const fontSize = Math.round(h * 0.024);
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const metrics = ctx.measureText(clip.episodeLabel);
    const padX = Math.round(w * 0.012);
    const boxW = metrics.width + padX * 2;
    const boxH = Math.round(fontSize * 1.7);
    ctx.fillStyle = 'rgba(10, 11, 16, 0.85)';
    ctx.fillRect(x, y, boxW, boxH);
    ctx.fillStyle = accentHex;
    ctx.fillRect(x, y, 4, boxH);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clip.episodeLabel, x + padX, y + boxH / 2 + 1);
    ctx.restore();
  }

  if (!clip.showSceneName || !clip.sceneName.trim()) return;
  const title = clip.sceneName.trim().toUpperCase();

  ctx.save();
  ctx.globalAlpha = alpha;

  if (clip.sceneNameStyle === 'center_slam') {
    const scale = 1.08 - 0.08 * ease;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, barH, w, h - barH * 2);
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    const fontSize = Math.round(h * (title.length > 18 ? 0.062 : 0.08));
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = Math.round(h * 0.032);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, 0, 0);
    ctx.shadowBlur = 0;
    const lineW = Math.min(w * 0.48, ctx.measureText(title).width * 0.9) * ease;
    ctx.fillStyle = accentHex;
    ctx.fillRect(-lineW / 2, fontSize * 0.62, lineW, Math.max(3, Math.round(h * 0.005)));
  } else if (clip.sceneNameStyle === 'minimal_tag') {
    const x = Math.round(w * 0.04) + Math.round((1 - ease) * -20);
    const y = barH + Math.round(h * (showEpisodeTags ? 0.1 : 0.04));
    const fontSize = Math.round(h * 0.028);
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const padX = Math.round(w * 0.015);
    const bw = ctx.measureText(title).width + padX * 2;
    const bh = Math.round(fontSize * 1.85);
    ctx.fillStyle = 'rgba(12, 13, 18, 0.86)';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = accentHex;
    ctx.fillRect(x, y + bh - 3, bw, 3);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + padX, y + bh / 2);
  } else {
    // lower_third (default Netflix-style bottom-left glowing bar)
    const slideX = Math.round((1 - ease) * -36);
    const baseX = Math.round(w * 0.045) + slideX;
    const baseY = h - barH - Math.round(h * 0.085);
    const fontSize = Math.round(h * (title.length > 20 ? 0.038 : 0.048));
    ctx.fillStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 16;
    ctx.fillRect(baseX, baseY - fontSize * 0.85, Math.max(4, Math.round(w * 0.0045)), fontSize * 1.15);
    ctx.shadowBlur = 0;

    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, baseX + Math.round(w * 0.014), baseY);
    ctx.shadowBlur = 0;

    // Subtle accent underline
    const lineW = Math.min(w * 0.34, ctx.measureText(title).width * 0.65) * ease;
    ctx.fillStyle = accentHex;
    ctx.fillRect(baseX + Math.round(w * 0.014), baseY + Math.round(h * 0.012), lineW, 3);
  }

  ctx.restore();
}

function drawTitleCardFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  accentHex: string,
  opts: {
    mode: 'intro' | 'intertitle' | 'title_slam' | 'outro';
    headline: string;
    subline?: string;
    badge?: string;
    logoImg?: HTMLImageElement | null;
    cinemaBars: boolean;
  }
) {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Sweeping crimson/gold flare
  const flareX = w * (-0.15 + progress * 1.3);
  const flare = ctx.createRadialGradient(flareX, h * 0.5, 0, flareX, h * 0.5, w * 0.48);
  flare.addColorStop(0, opts.mode === 'intro' ? 'rgba(245, 158, 11, 0.28)' : 'rgba(229, 9, 20, 0.26)');
  flare.addColorStop(0.5, 'rgba(229, 9, 20, 0.10)');
  flare.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, w, h);

  const fadeIn = Math.min(1, progress / 0.22);
  const fadeOut = Math.min(1, Math.max(0, (1 - progress) / 0.18));
  ctx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));

  const ease = 1 - Math.pow(1 - Math.min(1, progress / 0.35), 3);

  if (opts.mode === 'intro') {
    const logoY = h * 0.41;
    if (opts.logoImg && opts.logoImg.naturalWidth > 0) {
      const lh = Math.round(h * 0.22 * (0.94 + 0.06 * ease));
      const lw = Math.round((opts.logoImg.naturalWidth / opts.logoImg.naturalHeight) * lh);
      ctx.drawImage(opts.logoImg, (w - lw) / 2, logoY - lh / 2, lw, lh);
    } else {
      ctx.fillStyle = '#e50914';
      ctx.font = `900 ${Math.round(h * 0.085)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ASIAFLIX PRIME', w / 2, logoY);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${Math.round(h * 0.036)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.headline, w / 2, h * 0.61);
    const barW = w * 0.28 * ease;
    ctx.fillStyle = accentHex;
    ctx.fillRect((w - barW) / 2, h * 0.655, barW, 3);
  } else if (opts.mode === 'intertitle') {
    const fontSize = Math.round(h * (opts.headline.length > 26 ? 0.05 : 0.066));
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 22;
    ctx.fillText(opts.headline.toUpperCase(), w / 2, h * 0.5);
    ctx.shadowBlur = 0;
  } else if (opts.mode === 'title_slam') {
    const scale = 1.18 - 0.18 * ease;
    ctx.save();
    ctx.translate(w / 2, h * 0.46);
    ctx.scale(scale, scale);
    const fontSize = Math.round(h * (opts.headline.length > 20 ? 0.078 : 0.105));
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(opts.headline.toUpperCase(), 0, 0);
    ctx.restore();

    if (opts.subline) {
      ctx.font = `800 ${Math.round(h * 0.036)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(opts.subline, w / 2, h * 0.60);
    }

    if (opts.badge) {
      const bf = Math.round(h * 0.026);
      ctx.font = `900 ${bf}px system-ui, -apple-system, sans-serif`;
      const bw = ctx.measureText(opts.badge).width + Math.round(w * 0.03);
      const bh = Math.round(bf * 1.9);
      const bx = (w - bw) / 2;
      const by = h * 0.66;
      ctx.fillStyle = accentHex;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.badge, w / 2, by + bh / 2 + 1);
    }
  } else {
    // Outro
    ctx.fillStyle = '#e50914';
    ctx.font = `900 ${Math.round(h * 0.03)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('NOW STREAMING', w / 2, h * 0.36);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * (opts.headline.length > 22 ? 0.062 : 0.08))}px system-ui, -apple-system, sans-serif`;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 24;
    ctx.fillText(opts.headline.toUpperCase(), w / 2, h * 0.48);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `800 ${Math.round(h * 0.032)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(opts.subline || 'ALL EPISODES NOW STREAMING • ASIAFLIX PRIME APP', w / 2, h * 0.61);

    if (opts.badge) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 ${Math.round(h * 0.025)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(opts.badge, w / 2, h * 0.69);
    }
  }

  ctx.restore();
  if (opts.cinemaBars) drawLetterbox(ctx, w, h);
}

/**
 * Renders the full-series auto trailer sequentially onto a canvas + WebAudio mix and exports via MediaRecorder.
 * Only 1 episode file is kept loaded in memory at a time.
 */
export async function renderFullSeriesTrailer(
  sources: TrailerEpisodeSource[],
  clips: TrailerClip[],
  config: TrailerBlueprintConfig,
  onProgress?: (p: TrailerRenderProgress) => void,
  signal?: AbortSignal,
  previewCanvas?: HTMLCanvasElement | null
): Promise<TrailerRenderResult> {
  if (clips.length === 0) {
    throw new Error('Add at least 1 scene clip to render.');
  }

  const width = config.resolution === '1080p' ? 1920 : 1280;
  const height = config.resolution === '1080p' ? 1080 : 720;
  const fps = 30;
  const frameMs = 1000 / fps;
  const accentHex = GENRE_SCENE_PACKS[config.genrePack].accentHex;
  const grade = COLOR_GRADE_META[config.colorGrade];

  const canvas = previewCanvas || document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const logoImg = await loadLogoImage(config.logoUrl);

  // Build ordered timeline segments
  type Segment =
    | { kind: 'intro'; durationSec: number; label: string }
    | { kind: 'clip'; clip: TrailerClip; clipIdx: number; durationSec: number; label: string }
    | { kind: 'intertitle'; durationSec: number; text: string; label: string }
    | { kind: 'title_slam'; durationSec: number; label: string }
    | { kind: 'outro'; durationSec: number; label: string };

  const segments: Segment[] = [];
  if (config.includeIntroOutro) {
    segments.push({ kind: 'intro', durationSec: 2.5, label: 'AsiaFlix Prime Intro' });
  }

  const act1Clips = clips.filter((c) => c.act === 'act1');
  const act2Clips = clips.filter((c) => c.act === 'act2');
  const act3Clips = clips.filter((c) => c.act === 'act3');
  const stingerClips = clips.filter((c) => c.act === 'stinger');

  let runningIdx = 0;
  act1Clips.forEach((c) => segments.push({ kind: 'clip', clip: c, clipIdx: runningIdx++, durationSec: c.durationSec, label: c.sceneName || c.episodeLabel }));
  if (act1Clips.length > 0 && act2Clips.length > 0 && config.actTagline1.trim()) {
    segments.push({ kind: 'intertitle', durationSec: 1.3, text: config.actTagline1.trim(), label: config.actTagline1.trim() });
  }
  act2Clips.forEach((c) => segments.push({ kind: 'clip', clip: c, clipIdx: runningIdx++, durationSec: c.durationSec, label: c.sceneName || c.episodeLabel }));
  if (act2Clips.length > 0 && act3Clips.length > 0 && config.actTagline2.trim()) {
    segments.push({ kind: 'intertitle', durationSec: 1.3, text: config.actTagline2.trim(), label: config.actTagline2.trim() });
  }
  act3Clips.forEach((c) => segments.push({ kind: 'clip', clip: c, clipIdx: runningIdx++, durationSec: c.durationSec, label: c.sceneName || c.episodeLabel }));
  segments.push({ kind: 'title_slam', durationSec: 2.4, label: `${config.seriesTitle} Title Slam` });
  if (config.includeStinger) {
    stingerClips.forEach((c) => segments.push({ kind: 'clip', clip: c, clipIdx: runningIdx++, durationSec: c.durationSec, label: `Stinger: ${c.sceneName}` }));
  }
  if (config.includeIntroOutro) {
    segments.push({ kind: 'outro', durationSec: 3.0, label: 'AsiaFlix Prime Outro' });
  }

  const totalDurationSec = segments.reduce((sum, s) => sum + s.durationSec, 0);

  // Reusable hidden video element (only 1 episode blob loaded at a time)
  const video = document.createElement('video');
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.muted = false;
  video.volume = 1;

  // WebAudio Mixer
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  await audioCtx.resume().catch(() => {});
  const audioDest = audioCtx.createMediaStreamDestination();

  const dialogueGain = audioCtx.createGain();
  dialogueGain.gain.value = 0;
  dialogueGain.connect(audioDest);

  const sfxGain = audioCtx.createGain();
  sfxGain.gain.value = config.enableSfx ? Math.max(0, Math.min(1, config.sfxVolumePct / 100)) : 0;
  sfxGain.connect(audioDest);

  const bgmGain = audioCtx.createGain();
  bgmGain.gain.value = Math.max(0, Math.min(1, config.bgmVolumePct / 100));
  bgmGain.connect(audioDest);

  let videoMediaSource: MediaElementAudioSourceNode | null = null;
  try {
    videoMediaSource = audioCtx.createMediaElementSource(video);
    videoMediaSource.connect(dialogueGain);
  } catch {
    videoMediaSource = null;
  }

  let bgmSourceNode: AudioBufferSourceNode | null = null;
  if (config.customBgmFile && config.bgmVolumePct > 0) {
    try {
      const ab = await config.customBgmFile.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(ab);
      bgmSourceNode = audioCtx.createBufferSource();
      bgmSourceNode.buffer = decoded;
      bgmSourceNode.loop = true;
      bgmSourceNode.connect(bgmGain);
      bgmSourceNode.start(0);
    } catch {
      bgmSourceNode = null;
    }
  }

  const stream = canvas.captureStream(fps);
  audioDest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

  const { mimeType, extension } = pickBestSupportedRecorderMime();
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: config.resolution === '1080p' ? 9_000_000 : 6_000_000,
    audioBitsPerSecond: 128_000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  const stoppedPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const sourceMap = new Map<string, TrailerEpisodeSource>();
  sources.forEach((s) => sourceMap.set(s.id, s));

  let loadedSourceId = '';
  let loadedObjectUrl = '';

  const ensureEpisodeLoaded = async (sourceId: string) => {
    if (loadedSourceId === sourceId && loadedObjectUrl) return;
    const src = sourceMap.get(sourceId);
    if (!src) throw new Error('Source episode missing from session.');
    video.pause();
    if (loadedObjectUrl) {
      URL.revokeObjectURL(loadedObjectUrl);
      loadedObjectUrl = '';
    }
    loadedObjectUrl = URL.createObjectURL(src.file);
    loadedSourceId = sourceId;
    video.src = loadedObjectUrl;
    video.load();
    await waitForVideoEvent(video, 'loadedmetadata', 10000);
  };

  const cleanup = () => {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {}
    if (loadedObjectUrl) {
      URL.revokeObjectURL(loadedObjectUrl);
      loadedObjectUrl = '';
    }
    try {
      bgmSourceNode?.stop();
    } catch {}
    try {
      void audioCtx.close();
    } catch {}
  };

  const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  let elapsedGlobal = 0;
  const maxDialogueVol = Math.max(0, Math.min(1, config.dialogueVolumePct / 100));

  try {
    recorder.start(250);

    for (const seg of segments) {
      if (signal?.aborted) {
        recorder.stop();
        await stoppedPromise;
        cleanup();
        throw new Error('Trailer export cancelled.');
      }

      const segFrames = Math.max(1, Math.round(seg.durationSec * fps));

      if (seg.kind === 'intro') {
        if (config.enableSfx) triggerSubBassBoom(audioCtx, sfxGain, 2.0, 0.78);
        for (let f = 0; f < segFrames; f++) {
          if (signal?.aborted) throw new Error('Trailer export cancelled.');
          const t0 = performance.now();
          drawTitleCardFrame(ctx, width, height, f / segFrames, accentHex, {
            mode: 'intro',
            headline: 'ASIAFLIX PRIME PRESENTS',
            logoImg,
            cinemaBars: config.cinemaBars,
          });
          onProgress?.({
            stageLabel: `Rendering Intro…`,
            pct: Math.min(99, Math.round(((elapsedGlobal + f / fps) / totalDurationSec) * 100)),
            currentClipIdx: 0,
            totalClips: clips.length,
          });
          const spent = performance.now() - t0;
          await sleep(Math.max(4, frameMs - spent));
        }
        elapsedGlobal += seg.durationSec;
        continue;
      }

      if (seg.kind === 'intertitle') {
        if (config.enableSfx) triggerSubBassBoom(audioCtx, sfxGain, 1.1, 0.65);
        for (let f = 0; f < segFrames; f++) {
          if (signal?.aborted) throw new Error('Trailer export cancelled.');
          const t0 = performance.now();
          drawTitleCardFrame(ctx, width, height, f / segFrames, accentHex, {
            mode: 'intertitle',
            headline: seg.text,
            cinemaBars: config.cinemaBars,
          });
          onProgress?.({
            stageLabel: `Rendering Card: "${seg.text}"`,
            pct: Math.min(99, Math.round(((elapsedGlobal + f / fps) / totalDurationSec) * 100)),
            currentClipIdx: runningIdx,
            totalClips: clips.length,
          });
          const spent = performance.now() - t0;
          await sleep(Math.max(4, frameMs - spent));
        }
        elapsedGlobal += seg.durationSec;
        continue;
      }

      if (seg.kind === 'title_slam') {
        // 0.4s dramatic silence before bass drop!
        const silenceFrames = Math.round(0.4 * fps);
        for (let f = 0; f < segFrames; f++) {
          if (signal?.aborted) throw new Error('Trailer export cancelled.');
          const t0 = performance.now();
          if (f === silenceFrames && config.enableSfx) {
            triggerSubBassBoom(audioCtx, sfxGain, 2.1, 0.92);
          }
          if (f < silenceFrames) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, width, height);
            if (config.cinemaBars) drawLetterbox(ctx, width, height);
          } else {
            drawTitleCardFrame(ctx, width, height, (f - silenceFrames) / Math.max(1, segFrames - silenceFrames), accentHex, {
              mode: 'title_slam',
              headline: config.seriesTitle || 'ASIAFLIX ORIGINAL',
              subline: config.releaseYear ? `${config.releaseYear}` : undefined,
              badge: config.audioBadge || 'HINDI DUBBED',
              cinemaBars: config.cinemaBars,
            });
          }
          onProgress?.({
            stageLabel: `Rendering Title Slam: ${config.seriesTitle}`,
            pct: Math.min(99, Math.round(((elapsedGlobal + f / fps) / totalDurationSec) * 100)),
            currentClipIdx: clips.length,
            totalClips: clips.length,
          });
          const spent = performance.now() - t0;
          await sleep(Math.max(4, frameMs - spent));
        }
        elapsedGlobal += seg.durationSec;
        continue;
      }

      if (seg.kind === 'outro') {
        if (config.enableSfx) triggerSubBassBoom(audioCtx, sfxGain, 1.8, 0.55);
        for (let f = 0; f < segFrames; f++) {
          if (signal?.aborted) throw new Error('Trailer export cancelled.');
          const t0 = performance.now();
          drawTitleCardFrame(ctx, width, height, f / segFrames, accentHex, {
            mode: 'outro',
            headline: config.seriesTitle || 'ASIAFLIX ORIGINAL',
            subline: 'ALL EPISODES NOW STREAMING • ASIAFLIX PRIME APP',
            badge: config.audioBadge || undefined,
            logoImg,
            cinemaBars: config.cinemaBars,
          });
          onProgress?.({
            stageLabel: `Rendering Final Outro Card…`,
            pct: Math.min(99, Math.round(((elapsedGlobal + f / fps) / totalDurationSec) * 100)),
            currentClipIdx: clips.length,
            totalClips: clips.length,
          });
          const spent = performance.now() - t0;
          await sleep(Math.max(4, frameMs - spent));
        }
        elapsedGlobal += seg.durationSec;
        continue;
      }

      // Video Clip segment
      const clip = seg.clip;
      await ensureEpisodeLoaded(clip.sourceId);
      const maxStart = Math.max(0, (video.duration || clip.maxDurationSec) - clip.durationSec - 0.1);
      const seekTarget = Math.max(0, Math.min(maxStart, clip.startSec));
      video.currentTime = seekTarget;
      await waitForVideoEvent(video, 'seeked', 5000);

      // Smooth 120ms audio fade-in
      if (videoMediaSource) {
        const now = audioCtx.currentTime;
        dialogueGain.gain.cancelScheduledValues(now);
        dialogueGain.gain.setValueAtTime(0.0001, now);
        dialogueGain.gain.linearRampToValueAtTime(maxDialogueVol, now + 0.12);
      }

      if (config.enableSfx) {
        if (clip.act === 'act2') triggerHeartbeat(audioCtx, sfxGain);
        else if (clip.act === 'act3' || clip.act === 'stinger') triggerRiserHit(audioCtx, sfxGain, true);
      }

      await video.play().catch(() => {});

      const clipStartWall = performance.now();
      let f = 0;
      while (f < segFrames) {
        if (signal?.aborted) throw new Error('Trailer export cancelled.');
        const t0 = performance.now();
        const localElapsed = f / fps;
        const p = f / segFrames;

        // Smooth 120ms audio fade-out right at clip end
        if (videoMediaSource && clip.durationSec - localElapsed <= 0.14 && f === Math.max(0, segFrames - 4)) {
          const now = audioCtx.currentTime;
          dialogueGain.gain.cancelScheduledValues(now);
          dialogueGain.gain.setValueAtTime(Math.max(0.0001, dialogueGain.gain.value), now);
          dialogueGain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
        }

        // Dynamic Ken Burns zoom + micro camera shake on Act 3 climax cuts
        const zoom = 1.0 + p * 0.07;
        const shakeAmp = clip.act === 'act3' ? Math.max(0, 1 - p * 3) * (width * 0.006) : 0;
        const sx = shakeAmp ? (Math.sin(f * 3.1) * shakeAmp) : 0;
        const sy = shakeAmp ? (Math.cos(f * 4.7) * shakeAmp) : 0;

        ctx.save();
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        ctx.filter = grade.cssFilter;
        const drawW = width * zoom;
        const drawH = height * zoom;
        const drawX = (width - drawW) / 2 + sx;
        const drawY = (height - drawH) / 2 + sy;

        if (video.readyState >= 2) {
          ctx.drawImage(video, drawX, drawY, drawW, drawH);
        }
        ctx.filter = 'none';

        // Subtle color-grade tint overlay
        ctx.fillStyle = grade.tintRgba;
        ctx.fillRect(0, 0, width, height);

        // Transition punch on opening frames
        if (f < 4) {
          const trA = (4 - f) / 4;
          if (clip.transition === 'flash') {
            ctx.fillStyle = `rgba(255,255,255,${trA * 0.65})`;
            ctx.fillRect(0, 0, width, height);
          } else if (clip.transition === 'glitch') {
            ctx.fillStyle = `rgba(229,9,20,${trA * 0.25})`;
            ctx.fillRect(sx * 2, 0, width, height * 0.18);
            ctx.fillStyle = `rgba(34,211,238,${trA * 0.22})`;
            ctx.fillRect(-sx * 2, height * 0.65, width, height * 0.14);
          } else {
            ctx.fillStyle = `rgba(0,0,0,${trA * 0.85})`;
            ctx.fillRect(0, 0, width, height);
          }
        }
        ctx.restore();

        drawVignette(ctx, width, height, 0.52);
        if (config.cinemaBars) drawLetterbox(ctx, width, height);
        if (config.showCornerWatermark) drawCornerWatermark(ctx, width, height, logoImg, config.cinemaBars);
        drawSceneTitleOverlay(
          ctx,
          width,
          height,
          clip,
          localElapsed,
          accentHex,
          config.cinemaBars,
          config.showEpisodeTags
        );

        const globalPct = Math.min(99, Math.round(((elapsedGlobal + localElapsed) / totalDurationSec) * 100));
        onProgress?.({
          stageLabel: `Rendering Scene ${seg.clipIdx + 1}/${clips.length}: "${clip.sceneName || clip.episodeLabel}" — ${globalPct}%`,
          pct: globalPct,
          currentClipIdx: seg.clipIdx + 1,
          totalClips: clips.length,
        });

        f++;
        const targetWall = clipStartWall + f * frameMs;
        await sleep(Math.max(4, targetWall - performance.now()));
        void t0;
      }

      video.pause();
      elapsedGlobal += seg.durationSec;
    }

    onProgress?.({
      stageLabel: 'Finalizing trailer video file…',
      pct: 99,
      currentClipIdx: clips.length,
      totalClips: clips.length,
    });

    recorder.stop();
    await stoppedPromise;
    cleanup();

    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const url = URL.createObjectURL(blob);
    onProgress?.({
      stageLabel: `Trailer ready! (${(blob.size / (1024 * 1024)).toFixed(1)} MB ${extension.toUpperCase()})`,
      pct: 100,
      currentClipIdx: clips.length,
      totalClips: clips.length,
    });

    return {
      blob,
      url,
      mimeType,
      extension,
      durationSec: Math.round(totalDurationSec),
      width,
      height,
    };
  } catch (err) {
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {}
    cleanup();
    throw err;
  }
}
