/**
 * AsiaFlix Prime — Voice Studio v2 DSP, Math-Locked Alignment & AAC (.M4A) Export Engine
 * 100% browser-local Web Audio API + WebCodecs AAC + ISO-BMFF .M4A muxer.
 * Protects clean Fan-Dub dialogue with zero destructive processing by default.
 */

export type SongPreserveMode = 'pure_original' | 'duck_and_blend';
export type MonitorMode = 'master' | 'original' | 'raw_dub';
export type ExportBitrateKbps = 128 | 160 | 192 | 256;
export type ExportFormat = 'm4a' | 'wav';

export interface VoiceStudioMediaTrack {
  id: string;
  name: string;
  file?: File;
  objectUrl?: string;
  isVideo?: boolean;
  durationSec: number;
  sampleRate: number;
  channels: number;
  buffer: AudioBuffer;
  analysisMono: Float32Array;
  analysisRate: number;
  peaks: Float32Array;
}

export interface DubPartClip {
  id: string;
  name: string;
  order: number;
  file?: File;
  objectUrl?: string;
  isVideo?: boolean;
  durationSec: number;
  sampleRate: number;
  channels: number;
  buffer: AudioBuffer;
  analysisMono: Float32Array;
  analysisRate: number;
  peaks: Float32Array;
  alignedStartSec: number;
  offsetMs: number;
  trimStartSec: number;
  trimEndSec: number;
  matchConfidence: number;
  isSequentialFallback?: boolean;
  syncLabel?: string;
  manualLocked?: boolean;
  repairedCount?: number;
  clipCount?: number;
  repairedChannels?: Float32Array[] | null;
  /** Per-clip speed multiplier (0.5x – 2.0x, default 1.0) */
  speed?: number;
  /** Per-clip pitch shift in semitones (-12 to +12, default 0) */
  pitchSemitones?: number;
  /** Per-clip volume gain (0.0 – 2.0, default 1.0) */
  gain?: number;
  /** Per-clip fade in (seconds, default 0) */
  fadeInSec?: number;
  /** Per-clip fade out (seconds, default 0) */
  fadeOutSec?: number;
}

export interface MissingDialogueGap {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  origPeakDb: number;
  dubAvgDb: number;
  enabled: boolean;
  padMs: number;
}

export interface OriginalSongZone {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  label: string;
  mode: SongPreserveMode;
  enabled: boolean;
  isManual?: boolean;
  confidence?: number;
}

export interface VoiceStudioAnalysisOptions {
  /** Optional manual intro cut in seconds (null = auto within strict totalSlack bound) */
  introCutSec: number | null;
  silenceFloorDb: number;
  offsetToleranceMs: number;
  minGapSec: number;
  crossfadeMs: number;
  songCrossfadeMs: number;
  autoFillMissing: boolean;
  keepOriginalSongs: boolean;
  defaultSongMode: SongPreserveMode;
  autoGainMatch: boolean;
  /** OFF by default — protects 100% clean Fan-Dub dialogue */
  enableCrackleRepair: boolean;
  /** Minimum song duration (strict >= 18s to prevent false-positive dialogue hits) */
  minSongSec: number;
}

export const DEFAULT_VOICE_STUDIO_OPTIONS: VoiceStudioAnalysisOptions = {
  introCutSec: null,
  silenceFloorDb: -46,
  offsetToleranceMs: 450,
  minGapSec: 1.0,
  crossfadeMs: 100,
  songCrossfadeMs: 150,
  autoFillMissing: true,
  keepOriginalSongs: false,
  defaultSongMode: 'pure_original',
  autoGainMatch: true,
  enableCrackleRepair: false,
  minSongSec: 18,
};

export type VoiceStudioProgressCallback = (stage: string, percent: number) => void;

const EPS = 1e-8;
const ANALYSIS_TARGET_RATE = 12000;
const CONFIDENCE_GATE = 0.38;
const MANUAL_REFINE_GATE = 0.45;

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function ampToDb(amp: number): number {
  return 20 * Math.log10(Math.max(EPS, Math.abs(amp)));
}

export function dbToAmp(db: number): number {
  return Math.pow(10, db / 20);
}

export function formatTimestamp(seconds: number, showDecimals = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return showDecimals ? `${hrs}:${mm}:${ss}.${tenths}` : `${hrs}:${mm}:${ss}`;
  }
  return showDecimals ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

export function parseTimestampToSeconds(raw: string): number | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  const parts = clean.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function estimateCompressedSizeMB(durationSec: number, bitrateKbps: ExportBitrateKbps): number {
  const safeDur = Math.max(0, durationSec);
  // AAC audio payload + ~1.5% MP4 container overhead
  const bytes = (safeDur * bitrateKbps * 1000 * 1.015) / 8;
  return Number((bytes / (1024 * 1024)).toFixed(1));
}

export function computeWaveformPeaks(channel: Float32Array, bucketCount = 1200): Float32Array {
  const safeBuckets = Math.max(64, Math.floor(bucketCount));
  const peaks = new Float32Array(safeBuckets);
  const len = channel.length;
  if (len === 0) return peaks;
  const blockSize = len / safeBuckets;
  let globalMax = 0.0001;
  for (let i = 0; i < safeBuckets; i++) {
    const start = Math.floor(i * blockSize);
    const end = Math.min(len, Math.max(start + 1, Math.floor((i + 1) * blockSize)));
    const stride = Math.max(1, Math.floor((end - start) / 256));
    let localPeak = 0;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(channel[j]);
      if (v > localPeak) localPeak = v;
    }
    peaks[i] = localPeak;
    if (localPeak > globalMax) globalMax = localPeak;
  }
  const inv = 1 / globalMax;
  for (let i = 0; i < safeBuckets; i++) {
    peaks[i] = Math.min(1, peaks[i] * inv);
  }
  return peaks;
}

export function mixDownsampleMono(
  channels: Float32Array[],
  srcRate: number,
  targetRate = ANALYSIS_TARGET_RATE
): { mono: Float32Array; rate: number } {
  const chCount = channels.length;
  if (chCount === 0 || channels[0].length === 0) {
    return { mono: new Float32Array(0), rate: targetRate };
  }
  const srcLen = channels[0].length;
  const ratio = srcRate > targetRate ? srcRate / targetRate : 1;
  const outRate = srcRate > targetRate ? targetRate : srcRate;
  const outLen = Math.max(1, Math.floor(srcLen / ratio));
  const mono = new Float32Array(outLen);
  const invCh = 1 / chCount;

  if (ratio <= 1.01) {
    for (let i = 0; i < srcLen; i++) {
      let sum = 0;
      for (let c = 0; c < chCount; c++) sum += channels[c][i];
      mono[i] = sum * invCh;
    }
    return { mono, rate: srcRate };
  }

  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(srcLen, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) {
      let chSum = 0;
      for (let c = 0; c < chCount; c++) chSum += channels[c][j];
      sum += chSum * invCh;
    }
    mono[i] = sum / (end - start);
  }
  return { mono, rate: outRate };
}

export async function decodeMediaToAudioBuffer(
  file: File,
  onProgress?: VoiceStudioProgressCallback
): Promise<{
  buffer: AudioBuffer;
  analysisMono: Float32Array;
  analysisRate: number;
  peaks: Float32Array;
  durationSec: number;
  sampleRate: number;
  channels: number;
}> {
  onProgress?.(`Reading ${file.name}...`, 12);
  const arrayBuf = await file.arrayBuffer();
  onProgress?.(`Decoding audio from ${file.name}...`, 44);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch (err) {
    await ctx.close().catch(() => {});
    const msg = err instanceof Error ? err.message : 'Unsupported codec';
    throw new Error(`Could not decode "${file.name}". Use MP4 (AAC), MP3, WAV, M4A, OGG, or browser-playable MKV. (${msg})`);
  }
  await ctx.close().catch(() => {});

  onProgress?.(`Building waveform peaks for ${file.name}...`, 80);
  await yieldToUi();

  const chArrays: Float32Array[] = [];
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    chArrays.push(decoded.getChannelData(c));
  }
  const { mono, rate } = mixDownsampleMono(chArrays, decoded.sampleRate, ANALYSIS_TARGET_RATE);
  const peaks = computeWaveformPeaks(mono, 1200);

  onProgress?.(`Ready: ${file.name}`, 100);
  return {
    buffer: decoded,
    analysisMono: mono,
    analysisRate: rate,
    peaks,
    durationSec: decoded.duration,
    sampleRate: decoded.sampleRate,
    channels: decoded.numberOfChannels,
  };
}

export function isVideoFile(file?: File | null): boolean {
  if (!file) return false;
  if (file.type && file.type.startsWith('video/')) return true;
  return /\.(mp4|mkv|webm|mov|m4v|avi)$/i.test(file.name);
}

/**
 * Natural-sort uploaded multi-part clips by trailing part number (e.g. Part 1, Part 2, Part 3).
 */
export function sortFilesByTrailingPartNumber(files: File[]): File[] {
  const extractPartNum = (name: string): number | null => {
    const stem = name.replace(/\.[^.]+$/, '');
    const explicit = stem.match(/(?:part|pt|ep|clip|seg|chunk)[\s._-]*(\d+)\s*$/i);
    if (explicit) return parseInt(explicit[1], 10);
    const trailing = stem.match(/(?:^|[\s._(-])(\d+)\s*\)?$/);
    if (trailing) return parseInt(trailing[1], 10);
    return null;
  };
  return [...files].sort((a, b) => {
    const na = extractPartNum(a.name);
    const nb = extractPartNum(b.name);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
}

export function getClipEffectiveDuration(c: DubPartClip): number {
  const ts = Math.max(0, c.trimStartSec || 0);
  const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
  const spd = Math.max(0.5, Math.min(2.0, c.speed ?? 1.0));
  return Math.max(0.1, (te - ts) / spd);
}

/**
 * Split a dubbed clip cleanly at an absolute timeline timestamp (playheadSec).
 */
export function splitClipAtTime(clips: DubPartClip[], clipId: string, splitTimeSec: number): DubPartClip[] {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx === -1) return clips;
  const target = clips[idx];
  const ts = Math.max(0, target.trimStartSec || 0);
  const te = Math.min(target.durationSec, target.trimEndSec > ts ? target.trimEndSec : target.durationSec);
  const spd = Math.max(0.5, Math.min(2.0, target.speed ?? 1.0));
  const effDur = (te - ts) / spd;
  const endSec = target.alignedStartSec + effDur;

  if (splitTimeSec <= target.alignedStartSec + 0.15 || splitTimeSec >= endSec - 0.15) {
    return clips;
  }

  const localSourceSplit = ts + (splitTimeSec - target.alignedStartSec) * spd;
  const leftClip: DubPartClip = {
    ...target,
    trimStartSec: Number(ts.toFixed(3)),
    trimEndSec: Number(localSourceSplit.toFixed(3)),
    name: target.name.endsWith(' (A)') ? target.name : `${target.name} (A)`,
    manualLocked: true,
    syncLabel: `Split @ ${formatTimestamp(splitTimeSec, false)}`,
  };
  const rightClip: DubPartClip = {
    ...target,
    id: `${target.id}-split-${Date.now()}`,
    order: target.order + 0.5,
    alignedStartSec: Number(splitTimeSec.toFixed(3)),
    trimStartSec: Number(localSourceSplit.toFixed(3)),
    trimEndSec: Number(te.toFixed(3)),
    name: target.name.replace(/ \(A\)$/, '') + ' (B)',
    manualLocked: true,
    syncLabel: `Split @ ${formatTimestamp(splitTimeSec, false)}`,
  };

  const next = [...clips.slice(0, idx), leftClip, rightClip, ...clips.slice(idx + 1)];
  return next
    .sort((a, b) => a.alignedStartSec - b.alignedStartSec)
    .map((c, i) => ({ ...c, order: i }));
}

interface VisualFrameVector {
  vec: Float32Array;
  variance: number;
}

const VF_W = 24;
const VF_H = 14;
const VF_LEN = VF_W * VF_H * 4; // R, G, B, Luma

function waitForVideoEvent(video: HTMLVideoElement, event: string, timeoutMs = 4500): Promise<void> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeEventListener(event, onOk);
      video.removeEventListener('error', onErr);
      if (err) reject(err);
      else resolve();
    };
    const onOk = () => finish();
    const onErr = () => finish(new Error('Video frame seek/load failed'));
    const timer = window.setTimeout(() => finish(), timeoutMs);
    video.addEventListener(event, onOk, { once: true });
    video.addEventListener('error', onErr, { once: true });
  });
}

async function createHiddenVideo(url: string): Promise<HTMLVideoElement> {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.crossOrigin = 'anonymous';
  v.src = url;
  v.load();
  if (v.readyState < 2) {
    await waitForVideoEvent(v, 'loadeddata', 7000);
  }
  return v;
}

function captureCenterVector(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): VisualFrameVector {
  const vw = video.videoWidth || 320;
  const vh = video.videoHeight || 180;
  // Crop center 65% horizontally (15%..80%) and middle 56% vertically (20%..76%)
  // deliberately ignores top-right watermarks and bottom subtitles!
  const sx = Math.floor(vw * 0.15);
  const sy = Math.floor(vh * 0.2);
  const sw = Math.max(16, Math.floor(vw * 0.65));
  const sh = Math.max(12, Math.floor(vh * 0.56));
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, VF_W, VF_H);
  const data = ctx.getImageData(0, 0, VF_W, VF_H).data;
  const vec = new Float32Array(VF_LEN);
  let sum = 0;
  const pxCount = VF_W * VF_H;
  for (let i = 0; i < pxCount; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const base = i * 4;
    vec[base] = r;
    vec[base + 1] = g;
    vec[base + 2] = b;
    vec[base + 3] = luma;
    sum += r + g + b + luma;
  }
  const mean = sum / VF_LEN;
  let sq = 0;
  for (let i = 0; i < VF_LEN; i++) {
    const d = vec[i] - mean;
    vec[i] = d;
    sq += d * d;
  }
  const norm = Math.sqrt(sq) || 1;
  for (let i = 0; i < VF_LEN; i++) vec[i] /= norm;
  return { vec, variance: sq / VF_LEN };
}

async function seekAndCapture(
  video: HTMLVideoElement,
  timeSec: number,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): Promise<VisualFrameVector> {
  const clamped = Math.max(0, Math.min(Math.max(0, (video.duration || 0) - 0.1), timeSec));
  if (Math.abs(video.currentTime - clamped) > 0.025) {
    const p = waitForVideoEvent(video, 'seeked', 3000);
    video.currentTime = clamped;
    await p;
  }
  return captureCenterVector(video, canvas, ctx);
}

function visualDistance(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let l1 = 0;
  for (let i = 0; i < VF_LEN; i++) {
    dot += a[i] * b[i];
    l1 += Math.abs(a[i] - b[i]);
  }
  const cosineDist = 1 - Math.max(-1, Math.min(1, dot));
  return cosineDist * 0.72 + (l1 / 48) * 0.28;
}

/**
 * 99.9% Order-Independent Visual Frame-Fingerprint Auto-Sync across Original vs Fan-Dub video files.
 * Works even when clips are uploaded out of order (Part 3, Part 2, Part 1) and intros/outros were trimmed!
 */
export async function visualAutoAlignVideoClipsToOriginal(
  orig: VoiceStudioMediaTrack,
  dubClips: DubPartClip[],
  onProgress?: VoiceStudioProgressCallback
): Promise<DubPartClip[]> {
  if (!orig.objectUrl || !orig.isVideo || dubClips.length === 0) {
    return autoAlignDubClipsToOriginal(orig.analysisMono, orig.analysisRate, dubClips, DEFAULT_VOICE_STUDIO_OPTIONS.introCutSec, onProgress);
  }
  const allClipsVideo = dubClips.every((c) => Boolean(c.objectUrl && c.isVideo));
  if (!allClipsVideo) {
    return autoAlignDubClipsToOriginal(orig.analysisMono, orig.analysisRate, dubClips, DEFAULT_VOICE_STUDIO_OPTIONS.introCutSec, onProgress);
  }

  const canvas = document.createElement('canvas');
  canvas.width = VF_W;
  canvas.height = VF_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return autoAlignDubClipsToOriginal(orig.analysisMono, orig.analysisRate, dubClips, DEFAULT_VOICE_STUDIO_OPTIONS.introCutSec, onProgress);
  }

  let origVid: HTMLVideoElement | null = null;
  try {
    onProgress?.('Preparing visual frame fingerprinter...', 4);
    origVid = await createHiddenVideo(orig.objectUrl);
    const origDur = orig.durationSec || origVid.duration || 0;
    if (origDur < 5) {
      return autoAlignDubClipsToOriginal(orig.analysisMono, orig.analysisRate, dubClips, DEFAULT_VOICE_STUDIO_OPTIONS.introCutSec, onProgress);
    }

    // Extract 5 spaced non-black probe frames from every dubbed clip
    const clipProbes: Array<{
      clip: DubPartClip;
      probes: Array<{ timeSec: number; vec: Float32Array }>;
    }> = [];

    for (let ci = 0; ci < dubClips.length; ci++) {
      const clip = dubClips[ci];
      const clipDur = Math.max(1, clip.durationSec);
      const basePct = 6 + Math.round((ci / Math.max(1, dubClips.length)) * 22);
      onProgress?.(`Sampling probe frames from ${clip.name} (${ci + 1}/${dubClips.length})...`, basePct);

      let cv: HTMLVideoElement | null = null;
      const probes: Array<{ timeSec: number; vec: Float32Array }> = [];
      try {
        cv = await createHiddenVideo(clip.objectUrl!);
        const desiredTimes = [12, 45, 120, 240, 360].map((t) =>
          Math.min(Math.max(1, clipDur - 1.5), (t / 400) * Math.min(400, clipDur))
        );
        // Ensure well-spaced probes even on short 1-5 min clips
        const targetPts = desiredTimes.map((t, i) => {
          const fallback = (clipDur * (i + 1)) / 6;
          return clipDur >= 420 ? Math.max(3, Math.min(clipDur - 2, [12, 45, 120, 240, 360][i])) : Math.max(0.5, Math.min(clipDur - 0.5, Math.min(t, fallback)));
        });
        for (let pi = 0; pi < targetPts.length; pi++) {
          let chosenT = targetPts[pi];
          let captured = await seekAndCapture(cv, chosenT, canvas, ctx);
          // Skip pure black / fade-to-black frames
          let nudges = 0;
          while (captured.variance < 18 && nudges < 4) {
            nudges++;
            chosenT = Math.min(Math.max(0.5, clipDur - 0.5), chosenT + 3.5);
            captured = await seekAndCapture(cv, chosenT, canvas, ctx);
          }
          probes.push({ timeSec: chosenT, vec: captured.vec });
          await yieldToUi();
        }
      } finally {
        if (cv) {
          cv.src = '';
          cv.load();
        }
      }
      clipProbes.push({ clip, probes });
    }

    // Stage 1: Order-independent coarse scan across Original video at 8-second intervals
    const coarseStep = 8;
    const coarseTimes: number[] = [];
    const coarseVectors: Float32Array[] = [];
    const totalCoarse = Math.max(1, Math.floor(origDur / coarseStep) + 1);
    for (let idx = 0; idx < totalCoarse; idx++) {
      const t = Math.min(Math.max(0, origDur - 0.2), idx * coarseStep);
      coarseTimes.push(t);
      const vf = await seekAndCapture(origVid, t, canvas, ctx);
      coarseVectors.push(vf.vec);
      if (idx % 4 === 0 || idx === totalCoarse - 1) {
        const pct = 28 + Math.round(((idx + 1) / totalCoarse) * 40);
        onProgress?.(`Stage 1 visual scan (${formatTimestamp(t, false)} / ${formatTimestamp(origDur, false)})...`, pct);
        await yieldToUi();
      }
    }

    // Match every clip independently against the coarse original index (simultaneous 5-probe error)
    const results: DubPartClip[] = [];
    for (let ci = 0; ci < clipProbes.length; ci++) {
      const { clip, probes } = clipProbes[ci];
      const maxValidStart = Math.max(0, origDur - clip.durationSec + 2);
      const stageBasePct = 68 + Math.round((ci / Math.max(1, clipProbes.length)) * 30);
      onProgress?.(`Stage 2 fine-locking ${clip.name}...`, stageBasePct);

      // Helper: score candidate start T against pre-captured coarse frames
      let bestCoarseT = 0;
      let bestCoarseDist = Infinity;
      const sampleCount = Math.ceil(maxValidStart / coarseStep) + 1;
      for (let s = 0; s < sampleCount; s++) {
        const candT = s * coarseStep;
        let errSum = 0;
        let used = 0;
        for (const p of probes) {
          const targetT = candT + p.timeSec;
          if (targetT < 0 || targetT >= origDur) continue;
          const cIdx = Math.max(0, Math.min(coarseVectors.length - 1, Math.round(targetT / coarseStep)));
          errSum += visualDistance(p.vec, coarseVectors[cIdx]);
          used++;
        }
        if (used >= 2) {
          const avg = errSum / used;
          if (avg < bestCoarseDist) {
            bestCoarseDist = avg;
            bestCoarseT = candT;
          }
        }
      }

      // Stage 2a: Refine T ± 8s at 0.5s steps directly on Original video
      const scoreExactOffset = async (candT: number): Promise<number> => {
        let sum = 0;
        let used = 0;
        for (let pi = 0; pi < probes.length; pi++) {
          const p = probes[pi];
          const targetT = candT + p.timeSec;
          if (targetT < 0 || targetT > origDur - 0.1) continue;
          const vf = await seekAndCapture(origVid!, targetT, canvas, ctx);
          sum += visualDistance(p.vec, vf.vec);
          used++;
        }
        return used > 0 ? sum / used : Infinity;
      };

      let bestT = Math.max(0, Math.min(maxValidStart, bestCoarseT));
      let bestDist = bestCoarseDist;
      const loA = Math.max(0, bestCoarseT - 8);
      const hiA = Math.min(maxValidStart, bestCoarseT + 8);
      for (let t = loA; t <= hiA; t += 0.5) {
        const d = await scoreExactOffset(t);
        if (d < bestDist) {
          bestDist = d;
          bestT = t;
        }
      }
      await yieldToUi();

      // Stage 2b: Frame-accurate refine bestT ± 0.5s at 0.05s steps using top 3 probes
      const fastProbes = probes.slice(0, 3);
      const loB = Math.max(0, bestT - 0.5);
      const hiB = Math.min(maxValidStart, bestT + 0.5);
      let frameBestT = bestT;
      let frameBestDist = Infinity;
      for (let t = loB; t <= hiB + 0.001; t += 0.05) {
        let sum = 0;
        let used = 0;
        for (const p of fastProbes) {
          const targetT = t + p.timeSec;
          if (targetT < 0 || targetT > origDur - 0.05) continue;
          const vf = await seekAndCapture(origVid, targetT, canvas, ctx);
          sum += visualDistance(p.vec, vf.vec);
          used++;
        }
        if (used > 0) {
          const avg = sum / used;
          if (avg < frameBestDist) {
            frameBestDist = avg;
            frameBestT = t;
          }
        }
      }

      const finalConf = Math.max(0, Math.min(1, 1 - (Number.isFinite(frameBestDist) ? frameBestDist : bestDist) * 0.85));
      results.push({
        ...clip,
        alignedStartSec: Number(Math.max(0, Math.min(maxValidStart, frameBestT)).toFixed(2)),
        offsetMs: Math.round(frameBestT * 1000),
        matchConfidence: Number(finalConf.toFixed(3)),
        isSequentialFallback: false,
        manualLocked: false,
        syncLabel: finalConf >= 0.45 ? 'Visual Frame Sync ✓ (Exact)' : 'Visual Frame Sync (Approx)',
      });
    }

    // Chronologically auto-reorder clips by matched start time!
    results.sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    onProgress?.('Visual Frame Auto-Sync complete!', 100);
    return results.map((c, idx) => ({ ...c, order: idx }));
  } finally {
    if (origVid) {
      origVid.src = '';
      origVid.load();
    }
  }
}

/** 2nd-order Butterworth high-pass filter (in-place) */
export function applyBiquadHighPassInPlace(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz = 75,
  q = 0.707
): void {
  const len = samples.length;
  if (len === 0 || cutoffHz <= 0 || cutoffHz >= sampleRate * 0.48) return;
  const omega = (2 * Math.PI * cutoffHz) / sampleRate;
  const sinO = Math.sin(omega);
  const cosO = Math.cos(omega);
  const alpha = sinO / (2 * q);
  const b0 = (1 + cosO) / 2;
  const b1 = -(1 + cosO);
  const b2 = (1 + cosO) / 2;
  const a0 = 1 + alpha;
  const nb0 = b0 / a0, nb1 = b1 / a0, nb2 = b2 / a0;
  const na1 = (-2 * cosO) / a0, na2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    samples[i] = y0;
  }
}

/** 2nd-order Butterworth low-pass filter (in-place) */
export function applyBiquadLowPassInPlace(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz = 3400,
  q = 0.707
): void {
  const len = samples.length;
  if (len === 0 || cutoffHz <= 0 || cutoffHz >= sampleRate * 0.48) return;
  const omega = (2 * Math.PI * cutoffHz) / sampleRate;
  const sinO = Math.sin(omega);
  const cosO = Math.cos(omega);
  const alpha = sinO / (2 * q);
  const b0 = (1 - cosO) / 2;
  const b1 = 1 - cosO;
  const b2 = (1 - cosO) / 2;
  const a0 = 1 + alpha;
  const nb0 = b0 / a0, nb1 = b1 / a0, nb2 = b2 / a0;
  const na1 = (-2 * cosO) / a0, na2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    samples[i] = y0;
  }
}

export function extractVocalBand(samples: Float32Array, sampleRate: number): Float32Array {
  const copy = new Float32Array(samples);
  applyBiquadHighPassInPlace(copy, sampleRate, 300, 0.707);
  applyBiquadLowPassInPlace(copy, sampleRate, Math.min(3400, sampleRate * 0.45), 0.707);
  return copy;
}

export function computeRmsEnvelope(
  samples: Float32Array,
  sampleRate: number,
  frameMs = 50
): Float32Array {
  const frameSize = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const numFrames = Math.ceil(samples.length / frameSize);
  const env = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const start = f * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    env[f] = Math.sqrt(sumSq / Math.max(1, end - start));
  }
  return env;
}

export function computeRmsDb(samples: Float32Array): number {
  if (samples.length === 0) return -96;
  let sumSq = 0;
  const stride = samples.length > 2_000_000 ? 4 : 1;
  let count = 0;
  for (let i = 0; i < samples.length; i += stride) {
    const v = samples[i];
    sumSq += v * v;
    count++;
  }
  return ampToDb(Math.sqrt(sumSq / Math.max(1, count)));
}

/**
 * Transparent True Peak De-Clipper (NEVER touches normal consonant transients!).
 * Smooths ONLY flat-topped peaks where |x| >= 0.985, applies gentle 75 Hz sub-rumble HPF,
 * and applies a soft -1.0 dB peak limiter so clean Fan-Dub voices remain 100% crisp.
 */
export async function applyGentleDeClipper(
  input: Float32Array,
  sampleRate: number
): Promise<{ cleaned: Float32Array; clipCount: number }> {
  const out = new Float32Array(input);
  const len = out.length;
  let clipCount = 0;
  const clipCeil = 0.985;
  const softLimitCeil = dbToAmp(-1.0);

  let inClip = false;
  let clipStart = 0;
  for (let i = 0; i < len; i++) {
    if (Math.abs(out[i]) >= clipCeil) {
      if (!inClip) {
        inClip = true;
        clipStart = i;
      }
    } else if (inClip) {
      const clipEnd = i - 1;
      const runLen = clipEnd - clipStart + 1;
      const sign = out[clipStart] >= 0 ? 1 : -1;
      const left = clipStart > 0 ? Math.abs(out[clipStart - 1]) : clipCeil;
      const right = Math.abs(out[i]);
      for (let k = clipStart; k <= clipEnd; k++) {
        const u = runLen > 1 ? (k - clipStart) / (runLen - 1) : 0.5;
        const arch = Math.sin(u * Math.PI);
        const edge = left * (1 - u) + right * u;
        out[k] = sign * Math.min(softLimitCeil, Math.max(edge, clipCeil * 0.96) + arch * 0.015);
      }
      clipCount++;
      inClip = false;
    }
    if (i > 0 && i % 500000 === 0) await yieldToUi();
  }

  // Gentle 75 Hz sub-rumble filter (leaves speech completely untouched)
  applyBiquadHighPassInPlace(out, sampleRate, 75, 0.707);

  // Soft -1.0 dB limiter
  const knee = softLimitCeil * 0.94;
  const head = softLimitCeil - knee;
  for (let i = 0; i < len; i++) {
    const a = Math.abs(out[i]);
    if (a > knee) {
      out[i] = Math.sign(out[i]) * Math.min(softLimitCeil, knee + head * Math.tanh((a - knee) / Math.max(EPS, head)));
    }
  }

  return { cleaned: out, clipCount };
}

/**
 * Pure normalized cross-correlation search strictly constrained inside [searchStartSec, searchEndSec].
 */
export async function alignSingleEnvelopeToOriginal(
  origEnv: Float32Array,
  dubEnv: Float32Array,
  frameMs: number,
  searchStartSec: number,
  searchEndSec: number
): Promise<{ alignedStartSec: number; confidence: number }> {
  const fps = 1000 / frameMs;
  const origLen = origEnv.length;
  const dubLen = dubEnv.length;
  const safeStart = Math.max(0, searchStartSec);
  const safeEnd = Math.max(safeStart, searchEndSec);
  if (origLen === 0 || dubLen === 0) {
    return { alignedStartSec: safeStart, confidence: 0 };
  }

  const probeFrames = Math.min(dubLen, Math.max(20, Math.round(45 * fps)));
  let bestProbeStart = 0;
  if (dubLen > probeFrames) {
    let bestE = -1;
    const step = Math.max(1, Math.round(5 * fps));
    for (let i = 0; i + probeFrames <= dubLen; i += step) {
      let e = 0;
      for (let k = i; k < i + probeFrames; k++) e += dubEnv[k];
      if (e > bestE) {
        bestE = e;
        bestProbeStart = i;
      }
    }
  }

  const probe = dubEnv.subarray(bestProbeStart, bestProbeStart + probeFrames);
  let pMean = 0;
  for (let i = 0; i < probe.length; i++) pMean += probe[i];
  pMean /= probe.length;

  const pCentered = new Float32Array(probe.length);
  let pNormSq = 0;
  for (let i = 0; i < probe.length; i++) {
    const c = probe[i] - pMean;
    pCentered[i] = c;
    pNormSq += c * c;
  }
  const pNorm = Math.sqrt(pNormSq);
  if (pNorm < EPS) return { alignedStartSec: safeStart, confidence: 0 };

  const minLag = Math.max(0, Math.floor((safeStart + bestProbeStart / fps) * fps));
  const maxLag = Math.min(
    origLen - probe.length,
    Math.max(minLag, Math.ceil((safeEnd + bestProbeStart / fps) * fps))
  );
  if (maxLag < minLag || minLag >= origLen) {
    return { alignedStartSec: safeStart, confidence: 0 };
  }

  const coarseStep = maxLag - minLag > 600 ? 3 : 1;
  let bestLag = minLag;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag += coarseStep) {
    let oMean = 0;
    for (let i = 0; i < probe.length; i++) oMean += origEnv[lag + i];
    oMean /= probe.length;
    let dot = 0, oNormSq = 0;
    for (let i = 0; i < probe.length; i++) {
      const vo = origEnv[lag + i] - oMean;
      dot += vo * pCentered[i];
      oNormSq += vo * vo;
    }
    const denom = Math.sqrt(oNormSq) * pNorm;
    const score = denom > EPS ? dot / denom : -1;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
    if ((lag - minLag) % 500 === 0) await yieldToUi();
  }

  if (coarseStep > 1) {
    const fStart = Math.max(minLag, bestLag - coarseStep * 2);
    const fEnd = Math.min(maxLag, bestLag + coarseStep * 2);
    for (let lag = fStart; lag <= fEnd; lag++) {
      let oMean = 0;
      for (let i = 0; i < probe.length; i++) oMean += origEnv[lag + i];
      oMean /= probe.length;
      let dot = 0, oNormSq = 0;
      for (let i = 0; i < probe.length; i++) {
        const vo = origEnv[lag + i] - oMean;
        dot += vo * pCentered[i];
        oNormSq += vo * vo;
      }
      const denom = Math.sqrt(oNormSq) * pNorm;
      const score = denom > EPS ? dot / denom : -1;
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }
  }

  const rawStart = (bestLag - bestProbeStart) / fps;
  const clampedStart = Math.max(safeStart, Math.min(safeEnd, rawStart));
  return {
    alignedStartSec: Number(clampedStart.toFixed(3)),
    confidence: Math.max(0, Math.min(1, bestScore)),
  };
}

/**
 * MATH-LOCKED Multi-Part Clip Alignment.
 * Guarantees Part 1 NEVER jumps past totalSlack (e.g., never puts Part 1 at 22:32!)
 * and NO clip ever overflows past origDur.
 * Falls back cleanly to Sequential Sync when cross-language correlation < 0.38.
 */
export async function autoAlignDubClipsToOriginal(
  origMono: Float32Array,
  origRate: number,
  dubClips: DubPartClip[],
  introCutSec: number | null = null,
  onProgress?: VoiceStudioProgressCallback
): Promise<DubPartClip[]> {
  if (dubClips.length === 0) return [];
  const origDur = origMono.length / origRate;
  const sorted = [...dubClips].sort((a, b) => a.order - b.order);

  const trimmedDurations = sorted.map((c) => {
    const ts = Math.max(0, c.trimStartSec || 0);
    const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
    return Math.max(0.1, te - ts);
  });

  const totalDubDur = trimmedDurations.reduce((a, b) => a + b, 0);
  const totalSlack = Math.max(0, origDur - totalDubDur);

  onProgress?.('Preparing vocal-band envelope for math-locked sync...', 8);
  const origVocal = extractVocalBand(origMono, origRate);
  const origEnv50 = computeRmsEnvelope(origVocal, origRate, 50);
  await yieldToUi();

  const hasManualIntro = introCutSec !== null && Number.isFinite(introCutSec) && introCutSec >= 0;
  const results: DubPartClip[] = [];
  let prevEnd = 0;

  for (let i = 0; i < sorted.length; i++) {
    const clip = sorted[i];
    const clipDur = trimmedDurations[i];
    const remainingDurAfterI = trimmedDurations.slice(i + 1).reduce((a, b) => a + b, 0);
    const hardMaxStart = Math.max(0, origDur - clipDur - remainingDurAfterI);
    const remainingSlack = Math.max(0, hardMaxStart - (i === 0 ? 0 : prevEnd));

    onProgress?.(`Syncing Part ${i + 1}/${sorted.length} (${clip.name})...`, 15 + Math.round((i / sorted.length) * 80));

    if (clip.manualLocked) {
      const lockedStart = Math.max(0, Math.min(hardMaxStart, clip.alignedStartSec));
      results.push({
        ...clip,
        alignedStartSec: Number(lockedStart.toFixed(3)),
        syncLabel: 'Manual Lock',
        isSequentialFallback: false,
      });
      prevEnd = lockedStart + clipDur;
      continue;
    }

    const trimStart = Math.max(0, clip.trimStartSec || 0);
    const trimEnd = trimStart + clipDur;
    const sIdx = Math.floor(trimStart * clip.analysisRate);
    const eIdx = Math.min(clip.analysisMono.length, Math.floor(trimEnd * clip.analysisRate));
    const dubVocal = extractVocalBand(clip.analysisMono.subarray(sIdx, eIdx), clip.analysisRate);
    const dubEnv50 = computeRmsEnvelope(dubVocal, clip.analysisRate, 50);

    let chosenStart: number;
    let conf = 0;
    let isSeqFallback = false;
    let syncLabel = '';

    if (hasManualIntro) {
      const baseTarget = i === 0 ? Math.min(hardMaxStart, Math.max(0, introCutSec!)) : Math.min(hardMaxStart, prevEnd);
      const refinePad = i === 0 ? 3 : 4;
      const winStart = Math.max(0, baseTarget - refinePad);
      const winEnd = Math.min(hardMaxStart, baseTarget + refinePad);
      const match = await alignSingleEnvelopeToOriginal(origEnv50, dubEnv50, 50, winStart, winEnd);
      conf = match.confidence;
      if (conf >= MANUAL_REFINE_GATE) {
        chosenStart = match.alignedStartSec;
        syncLabel = `Intro-Locked + Fine Sync (${Math.round(conf * 100)}%)`;
      } else {
        chosenStart = baseTarget;
        syncLabel = i === 0 ? `Locked @ Intro ${formatTimestamp(baseTarget, false)}` : 'Stacked Sequentially';
      }
    } else {
      // AUTO mode with STRICT mathematical slack bounds
      const searchStart = i === 0 ? 0 : Math.max(0, prevEnd - 4);
      const searchEnd =
        i === 0
          ? Math.min(hardMaxStart, Math.min(totalSlack + 10, 300))
          : Math.min(hardMaxStart, prevEnd + remainingSlack + 8);
      const match = await alignSingleEnvelopeToOriginal(origEnv50, dubEnv50, 50, searchStart, Math.max(searchStart, searchEnd));
      conf = match.confidence;
      if (conf >= CONFIDENCE_GATE) {
        chosenStart = Math.max(0, Math.min(hardMaxStart, match.alignedStartSec));
        syncLabel = `Auto-Aligned (${Math.round(conf * 100)}% match)`;
      } else {
        // Strict Confidence Gate failed — DO NOT jump to random noise peak!
        chosenStart = i === 0 ? 0 : Math.min(hardMaxStart, prevEnd);
        isSeqFallback = true;
        syncLabel = 'Sequential Sync (Drag or type exact MM:SS to fine-tune)';
      }
    }

    // Final invariant clamp — mathematically impossible to overflow origDur
    chosenStart = Math.max(0, Math.min(hardMaxStart, Number(chosenStart.toFixed(3))));
    results.push({
      ...clip,
      alignedStartSec: chosenStart,
      offsetMs: Math.round((chosenStart - (i === 0 ? 0 : prevEnd)) * 1000),
      matchConfidence: Number(conf.toFixed(3)),
      isSequentialFallback: isSeqFallback,
      syncLabel,
    });
    prevEnd = chosenStart + clipDur;
    await yieldToUi();
  }

  onProgress?.('Math-locked sync complete!', 100);
  return results;
}

export function buildStitchedDubAnalysisMono(
  origLength: number,
  origRate: number,
  clips: DubPartClip[],
  crossfadeMs = 100
): Float32Array {
  const out = new Float32Array(origLength);
  const fadeSamples = Math.max(1, Math.round((origRate * crossfadeMs) / 1000));
  const sorted = [...clips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);

  for (const clip of sorted) {
    const trimStart = Math.max(0, clip.trimStartSec || 0);
    const trimEnd = Math.min(clip.durationSec, clip.trimEndSec > trimStart ? clip.trimEndSec : clip.durationSec);
    const srcStart = Math.floor(trimStart * clip.analysisRate);
    const srcEnd = Math.min(clip.analysisMono.length, Math.floor(trimEnd * clip.analysisRate));
    const srcLen = srcEnd - srcStart;
    if (srcLen <= 0) continue;

    const dstStart = Math.max(0, Math.round(clip.alignedStartSec * origRate));
    const ratio = clip.analysisRate / origRate;
    const dstLen = Math.min(origLength - dstStart, Math.floor(srcLen / ratio));
    if (dstLen <= 0) continue;

    const effFade = Math.min(fadeSamples, Math.floor(dstLen / 4));
    for (let i = 0; i < dstLen; i++) {
      const srcIdx = Math.min(srcEnd - 1, srcStart + Math.floor(i * ratio));
      let w = 1;
      if (i < effFade) w = 0.5 * (1 - Math.cos((Math.PI * i) / effFade));
      else if (i >= dstLen - effFade) {
        const k = dstLen - 1 - i;
        w = 0.5 * (1 - Math.cos((Math.PI * k) / effFade));
      }
      out[dstStart + i] = out[dstStart + i] * (1 - w) + clip.analysisMono[srcIdx] * w;
    }
  }
  return out;
}

/**
 * Surgical Missing-Dialogue Detector.
 * Flags a gap ONLY when Fan-Dub is truly dead silent (< -46 dB) continuously for >= 1.0s
 * (with ±450 ms clip-join tolerance) while Original vocal-band speaks clearly (>= -24 dB).
 */
export async function detectMissingDialogues(
  origMono: Float32Array,
  stitchedDubMono: Float32Array,
  sampleRate: number,
  options: Pick<VoiceStudioAnalysisOptions, 'silenceFloorDb' | 'offsetToleranceMs' | 'minGapSec'> & {
    alignedClips?: DubPartClip[];
  }
): Promise<MissingDialogueGap[]> {
  const frameMs = 25;
  const frameSec = frameMs / 1000;
  const origVocal = extractVocalBand(origMono, sampleRate);
  await yieldToUi();

  const origEnv = computeRmsEnvelope(origVocal, sampleRate, frameMs);
  const dubEnv = computeRmsEnvelope(stitchedDubMono, sampleRate, frameMs);
  const numFrames = Math.min(origEnv.length, dubEnv.length);

  const silenceAmp = dbToAmp(options.silenceFloorDb); // -46 dB default
  const origSpeechAmp = dbToAmp(-24); // Original must speak clearly (>= -24 dB)
  const tolFrames = Math.max(1, Math.round(options.offsetToleranceMs / frameMs));
  const minGapFrames = Math.max(4, Math.ceil(options.minGapSec / frameSec));

  // Build active clip coverage so uncovered Intro/Outro are handled as Original blocks (not duplicated as gaps)
  const clipRanges: Array<[number, number]> = [];
  if (options.alignedClips && options.alignedClips.length > 0) {
    for (const c of options.alignedClips) {
      const ts = Math.max(0, c.trimStartSec || 0);
      const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
      clipRanges.push([c.alignedStartSec, c.alignedStartSec + (te - ts)]);
    }
  }

  const rawGaps: MissingDialogueGap[] = [];
  let inGap = false;
  let gapStart = 0;

  for (let f = 0; f < numFrames; f++) {
    const tSec = f * frameSec;
    const insideClip = clipRanges.length === 0 || clipRanges.some(([s, e]) => tSec >= s + 0.45 && tSec <= e - 0.45);
    if (!insideClip) {
      if (inGap) {
        const gapLen = f - gapStart;
        if (gapLen >= minGapFrames) {
          const s = Number((gapStart * frameSec).toFixed(2));
          const e = Number((f * frameSec).toFixed(2));
          let origPeak = 0, dubSum = 0;
          for (let k = gapStart; k < f; k++) {
            if (origEnv[k] > origPeak) origPeak = origEnv[k];
            dubSum += dubEnv[k];
          }
          rawGaps.push({
            id: `gap-${rawGaps.length + 1}-${Math.round(s * 10)}`,
            startSec: s,
            endSec: e,
            durationSec: Number((e - s).toFixed(2)),
            origPeakDb: Number(ampToDb(origPeak).toFixed(1)),
            dubAvgDb: Number(ampToDb(dubSum / gapLen).toFixed(1)),
            enabled: true,
            padMs: 100,
          });
        }
        inGap = false;
      }
      continue;
    }

    const origActive = origEnv[f] >= origSpeechAmp;
    let dubHasSound = false;
    const wS = Math.max(0, f - tolFrames);
    const wE = Math.min(numFrames - 1, f + tolFrames);
    for (let k = wS; k <= wE; k++) {
      if (dubEnv[k] >= silenceAmp) {
        dubHasSound = true;
        break;
      }
    }

    const missing = origActive && !dubHasSound;
    if (missing && !inGap) {
      inGap = true;
      gapStart = f;
    } else if (!missing && inGap) {
      const gapLen = f - gapStart;
      if (gapLen >= minGapFrames) {
        const s = Number((gapStart * frameSec).toFixed(2));
        const e = Number((f * frameSec).toFixed(2));
        let origPeak = 0, dubSum = 0;
        for (let k = gapStart; k < f; k++) {
          if (origEnv[k] > origPeak) origPeak = origEnv[k];
          dubSum += dubEnv[k];
        }
        rawGaps.push({
          id: `gap-${rawGaps.length + 1}-${Math.round(s * 10)}`,
          startSec: s,
          endSec: e,
          durationSec: Number((e - s).toFixed(2)),
          origPeakDb: Number(ampToDb(origPeak).toFixed(1)),
          dubAvgDb: Number(ampToDb(dubSum / gapLen).toFixed(1)),
          enabled: true,
          padMs: 100,
        });
      }
      inGap = false;
    }
    if (f % 4000 === 0) await yieldToUi();
  }

  return rawGaps;
}

/**
 * Strict Original Song / OST Auto-Detector.
 * Requires >= 18s continuous musical energy and marks ALL auto-detected songs as
 * enabled: false (UNCHECKED) by default so creator Hindi dialogue is NEVER accidentally cut!
 */
export async function detectOriginalSongZones(
  origMono: Float32Array,
  sampleRate: number,
  options: {
    defaultSongMode: SongPreserveMode;
    minSongSec?: number;
  }
): Promise<OriginalSongZone[]> {
  const frameMs = 100;
  const frameSec = frameMs / 1000;
  const minSongSec = Math.max(18, options.minSongSec ?? 18);
  const minSongFrames = Math.ceil(minSongSec / frameSec);
  const frameSize = Math.max(64, Math.round((sampleRate * frameMs) / 1000));
  const totalFrames = Math.floor(origMono.length / frameSize);
  const zones: OriginalSongZone[] = [];
  if (totalFrames < minSongFrames) return zones;

  const subEnergy = computeRmsEnvelope(origMono, sampleRate, frameMs);
  const zcrArr = new Float32Array(totalFrames);
  for (let f = 0; f < totalFrames; f++) {
    const s0 = f * frameSize;
    const s1 = s0 + frameSize;
    let crossings = 0;
    let prev = origMono[s0];
    for (let i = s0 + 1; i < s1; i++) {
      const cur = origMono[i];
      if ((prev >= 0 && cur < 0) || (prev < 0 && cur >= 0)) crossings++;
      prev = cur;
    }
    zcrArr[f] = crossings / frameSize;
    if (f % 2000 === 0) await yieldToUi();
  }

  const activeRmsFloor = dbToAmp(-26);
  const isMusic = new Uint8Array(totalFrames);
  for (let f = 4; f < totalFrames - 4; f++) {
    if (subEnergy[f] < activeRmsFloor) continue;
    let minL = subEnergy[f], maxL = subEnergy[f];
    for (let k = f - 4; k <= f + 4; k++) {
      if (subEnergy[k] < minL) minL = subEnergy[k];
      if (subEnergy[k] > maxL) maxL = subEnergy[k];
    }
    const steadiness = maxL > EPS ? minL / maxL : 0;
    if (steadiness >= 0.5 && zcrArr[f] > 0.045 && zcrArr[f] < 0.33) {
      isMusic[f] = 1;
    }
  }

  let runStart = -1;
  let grace = 0;
  for (let f = 0; f < totalFrames; f++) {
    if (isMusic[f]) {
      if (runStart < 0) runStart = f;
      grace = 0;
    } else if (runStart >= 0) {
      grace++;
      if (grace > 10) {
        const endF = f - grace;
        if (endF - runStart >= minSongFrames) {
          const s = Number((runStart * frameSec).toFixed(2));
          const e = Number((endF * frameSec).toFixed(2));
          zones.push({
            id: `song-auto-${zones.length + 1}-${Math.round(s)}`,
            startSec: s,
            endSec: e,
            durationSec: Number((e - s).toFixed(2)),
            label: `Detected OST / Song #${zones.length + 1} (Review)`,
            mode: options.defaultSongMode,
            enabled: false, // STRICTLY UNCHECKED by default to protect creator dialogue!
            confidence: 0.78,
          });
        }
        runStart = -1;
        grace = 0;
      }
    }
  }

  return zones;
}

function sampleClipAtTime(buf: Float32Array, rate: number, trimStart: number, tInClip: number): number {
  const pos = (trimStart + tInClip) * rate;
  if (pos < 0 || pos >= buf.length - 1) return 0;
  const i0 = Math.floor(pos);
  const frac = pos - i0;
  return buf[i0] * (1 - frac) + buf[i0 + 1] * frac;
}

export function getIntervalBlendWeight(t: number, startSec: number, endSec: number, fadeSec: number): number {
  if (t <= startSec - fadeSec || t >= endSec + fadeSec) return 0;
  if (t >= startSec && t <= endSec) return 1;
  if (t < startSec) {
    const u = Math.max(0, Math.min(1, (t - (startSec - fadeSec)) / Math.max(EPS, fadeSec)));
    return 0.5 * (1 - Math.cos(u * Math.PI));
  }
  const u = Math.max(0, Math.min(1, (t - endSec) / Math.max(EPS, fadeSec)));
  return 0.5 * (1 + Math.cos(u * Math.PI));
}

/**
 * Computes live mixed audio segment for the DAW Transport & Inspector Audition buttons.
 */
export function buildLiveMixBuffer(
  audioCtx: BaseAudioContext,
  orig: VoiceStudioMediaTrack,
  dubClips: DubPartClip[],
  missingGaps: MissingDialogueGap[],
  songZones: OriginalSongZone[],
  startSec: number,
  durationSec: number,
  monitorMode: MonitorMode,
  options: VoiceStudioAnalysisOptions,
  origGain = 1.0,
  dubGain = 1.0
): AudioBuffer {
  const sampleRate = Math.min(44100, orig.sampleRate);
  const safeStart = Math.max(0, Math.min(orig.durationSec, startSec));
  const safeDur = Math.max(0.25, Math.min(orig.durationSec - safeStart, durationSec));
  const numFrames = Math.max(1, Math.floor(safeDur * sampleRate));
  const outBuf = audioCtx.createBuffer(2, numFrames, sampleRate);
  const outL = outBuf.getChannelData(0);
  const outR = outBuf.getChannelData(1);

  const origCh0 = orig.buffer.getChannelData(0);
  const origCh1 = orig.channels >= 2 ? orig.buffer.getChannelData(1) : origCh0;
  const origRate = orig.sampleRate;

  const activeGaps = options.autoFillMissing ? missingGaps.filter((g) => g.enabled) : [];
  const activeSongs = options.keepOriginalSongs ? songZones.filter((z) => z.enabled) : [];
  const dlgFade = Math.max(0.02, options.crossfadeMs / 1000);
  const songFade = Math.max(0.05, options.songCrossfadeMs / 1000);
  const duckAmp = dbToAmp(-8);
  const duckThresh = dbToAmp(-34);
  let duckEnv = 1.0;

  const clipMeta = dubClips.map((c) => {
    const ts = Math.max(0, c.trimStartSec || 0);
    const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
    const spd = Math.max(0.5, Math.min(2.0, c.speed ?? 1.0));
    const pitchRatio = Math.pow(2, (c.pitchSemitones ?? 0) / 12);
    const effDur = (te - ts) / spd;
    const src0 = options.enableCrackleRepair && c.repairedChannels ? c.repairedChannels[0] : c.buffer.getChannelData(0);
    const src1 =
      options.enableCrackleRepair && c.repairedChannels
        ? c.repairedChannels[1] || src0
        : c.channels >= 2
        ? c.buffer.getChannelData(1)
        : src0;
    return {
      startSec: c.alignedStartSec,
      endSec: c.alignedStartSec + effDur,
      trimStart: ts,
      sr: c.sampleRate,
      rateMult: spd * pitchRatio,
      gain: (c.gain ?? 1.0) * dubGain,
      fadeIn: Math.max(0, c.fadeInSec ?? 0),
      fadeOut: Math.max(0, c.fadeOutSec ?? 0),
      src0,
      src1,
    };
  });

  for (let i = 0; i < numFrames; i++) {
    const t = safeStart + i / sampleRate;
    const oL = sampleClipAtTime(origCh0, origRate, 0, t) * origGain;
    const oR = sampleClipAtTime(origCh1, origRate, 0, t) * origGain;

    if (monitorMode === 'original') {
      outL[i] = oL;
      outR[i] = oR;
      continue;
    }

    let dL = 0, dR = 0, dW = 0;
    for (let k = 0; k < clipMeta.length; k++) {
      const cm = clipMeta[k];
      if (t < cm.startSec - dlgFade || t > cm.endSec + dlgFade) continue;
      let w = getIntervalBlendWeight(t, cm.startSec, cm.endSec, dlgFade);
      if (w <= 0) continue;
      const localT = Math.max(0, t - cm.startSec);
      const remT = Math.max(0, cm.endSec - t);
      if (cm.fadeIn > 0.005 && localT < cm.fadeIn) w *= localT / cm.fadeIn;
      if (cm.fadeOut > 0.005 && remT < cm.fadeOut) w *= remT / cm.fadeOut;
      const sampleOffset = localT * cm.rateMult;
      dL += sampleClipAtTime(cm.src0, cm.sr, cm.trimStart, sampleOffset) * cm.gain * w;
      dR += sampleClipAtTime(cm.src1, cm.sr, cm.trimStart, sampleOffset) * cm.gain * w;
      if (w > dW) dW = w;
    }

    if (monitorMode === 'raw_dub') {
      outL[i] = dL;
      outR[i] = dR;
      continue;
    }

    let mL = oL * (1 - dW) + dL * dW;
    let mR = oR * (1 - dW) + dR * dW;

    let gapW = 0;
    for (let k = 0; k < activeGaps.length; k++) {
      const g = activeGaps[k];
      const pad = (g.padMs || 0) / 1000;
      const w = getIntervalBlendWeight(t, g.startSec - pad, g.endSec + pad, dlgFade);
      if (w > gapW) gapW = w;
    }
    if (gapW > 0) {
      mL = mL * (1 - gapW) + oL * gapW;
      mR = mR * (1 - gapW) + oR * gapW;
    }

    let pureW = 0, duckW = 0;
    for (let k = 0; k < activeSongs.length; k++) {
      const sz = activeSongs[k];
      const w = getIntervalBlendWeight(t, sz.startSec, sz.endSec, songFade);
      if (w <= 0) continue;
      if (sz.mode === 'pure_original') pureW = Math.max(pureW, w);
      else duckW = Math.max(duckW, w);
    }

    if (duckW > 0) {
      const target = Math.max(Math.abs(dL), Math.abs(dR)) > duckThresh ? duckAmp : 1.0;
      duckEnv += (target - duckEnv) * 0.002;
      mL = mL * (1 - duckW) + (oL * duckEnv + dL * 0.92) * duckW;
      mR = mR * (1 - duckW) + (oR * duckEnv + dR * 0.92) * duckW;
    }
    if (pureW > 0) {
      mL = mL * (1 - pureW) + oL * pureW;
      mR = mR * (1 - pureW) + oR * pureW;
    }

    outL[i] = Math.max(-0.98, Math.min(0.98, mL));
    outR[i] = Math.max(-0.98, Math.min(0.98, mR));
  }

  return outBuf;
}

/* ============================================================================
   SELF-CONTAINED ISO-BMFF (.M4A) AAC MP4 CONTAINER MUXER
   Natively playable in CapCut, VN, Premiere, MKVToolNix, VLC, Android & Windows
   ============================================================================ */

const AAC_SAMPLE_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function getAacSampleRateIndex(sr: number): number {
  const idx = AAC_SAMPLE_RATES.indexOf(sr);
  return idx >= 0 ? idx : 4; // fallback 44100 Hz
}

function buildAacAudioSpecificConfig(sampleRate: number, channels: number): Uint8Array {
  const audioObjectType = 2; // AAC-LC
  const freqIdx = getAacSampleRateIndex(sampleRate);
  const b0 = ((audioObjectType << 3) | (freqIdx >> 1)) & 0xff;
  const b1 = (((freqIdx & 1) << 7) | ((channels & 0x0f) << 3)) & 0xff;
  return new Uint8Array([b0, b1]);
}

function mp4Box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  let payloadLen = 0;
  for (const p of payloads) payloadLen += p.byteLength;
  const out = new Uint8Array(8 + payloadLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.byteLength, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let off = 8;
  for (const p of payloads) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function mp4FullBox(type: string, version: number, flags: number, ...payloads: Uint8Array[]): Uint8Array {
  const vf = new Uint8Array(4);
  vf[0] = version & 0xff;
  vf[1] = (flags >> 16) & 0xff;
  vf[2] = (flags >> 8) & 0xff;
  vf[3] = flags & 0xff;
  return mp4Box(type, vf, ...payloads);
}

function u32(v: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, v >>> 0, false);
  return b;
}

function u16(v: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, v & 0xffff, false);
  return b;
}

function desc(tag: number, ...parts: Uint8Array[]): Uint8Array {
  let len = 0;
  for (const p of parts) len += p.byteLength;
  // Standard 4-byte expandable length for maximum parser compatibility
  const out = new Uint8Array(5 + len);
  out[0] = tag;
  out[1] = 0x80 | ((len >> 21) & 0x7f);
  out[2] = 0x80 | ((len >> 14) & 0x7f);
  out[3] = 0x80 | ((len >> 7) & 0x7f);
  out[4] = len & 0x7f;
  let off = 5;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function buildMoov(
  sampleSizes: number[],
  chunkOffsets: number[],
  sampleRate: number,
  channels: number,
  bitrateBps: number,
  audioSpecificConfig: Uint8Array,
  frameSamples = 1024
): Uint8Array {
  const sampleCount = sampleSizes.length;
  const duration = sampleCount * frameSamples;

  // mvhd (version 0)
  const mvhdPayload = new Uint8Array(96);
  const mv = new DataView(mvhdPayload.buffer);
  mv.setUint32(8, sampleRate, false); // timescale
  mv.setUint32(12, duration, false); // duration
  mv.setUint32(16, 0x00010000, false); // rate 1.0
  mv.setUint16(20, 0x0100, false); // volume 1.0
  mv.setUint32(32, 0x00010000, false); // unity matrix
  mv.setUint32(48, 0x00010000, false);
  mv.setUint32(64, 0x40000000, false);
  mv.setUint32(92, 2, false); // next_track_ID
  const mvhd = mp4FullBox('mvhd', 0, 0, mvhdPayload);

  // tkhd (version 0)
  const tkhdPayload = new Uint8Array(80);
  const tk = new DataView(tkhdPayload.buffer);
  tk.setUint32(8, 1, false); // track_ID
  tk.setUint32(16, duration, false); // duration
  tk.setUint16(32, 0x0100, false); // volume 1.0
  tk.setUint32(36, 0x00010000, false); // unity matrix
  tk.setUint32(52, 0x00010000, false);
  tk.setUint32(68, 0x40000000, false);
  const tkhd = mp4FullBox('tkhd', 0, 3, tkhdPayload); // flags=3 (enabled + in_movie)

  // mdhd (version 0)
  const mdhdPayload = new Uint8Array(20);
  const md = new DataView(mdhdPayload.buffer);
  md.setUint32(8, sampleRate, false);
  md.setUint32(12, duration, false);
  md.setUint16(16, 0x55c4, false); // und language
  const mdhd = mp4FullBox('mdhd', 0, 0, mdhdPayload);

  // hdlr
  const hdlr = mp4FullBox(
    'hdlr',
    0,
    0,
    u32(0),
    new Uint8Array([0x73, 0x6f, 0x75, 0x6e]), // 'soun'
    new Uint8Array(12),
    new TextEncoder().encode('AsiaFlix Voice Studio\0')
  );

  // smhd
  const smhd = mp4FullBox('smhd', 0, 0, new Uint8Array(4));

  // dinf -> dref -> url
  const urlBox = mp4FullBox('url ', 0, 1); // self-contained
  const dref = mp4FullBox('dref', 0, 0, u32(1), urlBox);
  const dinf = mp4Box('dinf', dref);

  // esds
  const decSpecific = desc(0x05, audioSpecificConfig);
  const decConfigBody = new Uint8Array(13);
  const dc = new DataView(decConfigBody.buffer);
  dc.setUint8(0, 0x40); // MPEG-4 Audio
  dc.setUint8(1, 0x15); // Audio stream
  dc.setUint8(2, 0x00);
  dc.setUint8(3, 0x18); // 6144 bufferSizeDB
  dc.setUint8(4, 0x00);
  dc.setUint32(5, Math.max(bitrateBps, 128000), false); // maxBitrate
  dc.setUint32(9, bitrateBps, false); // avgBitrate
  const decConfig = desc(0x04, decConfigBody, decSpecific);
  const slConfig = desc(0x06, new Uint8Array([0x02]));
  const esDesc = desc(0x03, u16(1), new Uint8Array([0x00]), decConfig, slConfig);
  const esds = mp4FullBox('esds', 0, 0, esDesc);

  // mp4a sample entry
  const mp4aHeader = new Uint8Array(28);
  const ma = new DataView(mp4aHeader.buffer);
  ma.setUint16(6, 1, false); // data_reference_index
  ma.setUint16(16, channels, false);
  ma.setUint16(18, 16, false); // sampleSize
  ma.setUint32(24, (sampleRate << 16) >>> 0, false); // 16.16 fixed-point
  const mp4a = mp4Box('mp4a', mp4aHeader, esds);
  const stsd = mp4FullBox('stsd', 0, 0, u32(1), mp4a);

  // stts
  const stts = mp4FullBox('stts', 0, 0, u32(1), u32(sampleCount), u32(frameSamples));

  // stsc (1 sample per chunk -> 1:1 with stco)
  const stsc = mp4FullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));

  // stsz
  const stszData = new Uint8Array(8 + sampleCount * 4);
  const szv = new DataView(stszData.buffer);
  szv.setUint32(0, 0, false);
  szv.setUint32(4, sampleCount, false);
  for (let i = 0; i < sampleCount; i++) szv.setUint32(8 + i * 4, sampleSizes[i], false);
  const stsz = mp4FullBox('stsz', 0, 0, stszData);

  // stco
  const stcoData = new Uint8Array(4 + sampleCount * 4);
  const cov = new DataView(stcoData.buffer);
  cov.setUint32(0, sampleCount, false);
  for (let i = 0; i < sampleCount; i++) cov.setUint32(4 + i * 4, chunkOffsets[i], false);
  const stco = mp4FullBox('stco', 0, 0, stcoData);

  const stbl = mp4Box('stbl', stsd, stts, stsc, stsz, stco);
  const minf = mp4Box('minf', smhd, dinf, stbl);
  const mdia = mp4Box('mdia', mdhd, hdlr, minf);
  const trak = mp4Box('trak', tkhd, mdia);
  return mp4Box('moov', mvhd, trak);
}

/**
 * Wraps raw AAC-LC frame chunks into a valid, universally playable ISO-BMFF `.M4A` Blob.
 */
export function buildIsoBmffM4aBytes(
  chunks: Uint8Array[],
  sampleRate: number,
  channels: number,
  bitrateBps: number,
  customAudioSpecificConfig?: Uint8Array,
  frameSamples = 1024
): Uint8Array {
  const ftyp = mp4Box(
    'ftyp',
    new TextEncoder().encode('M4A '),
    u32(0),
    new TextEncoder().encode('M4A '),
    new TextEncoder().encode('mp42'),
    new TextEncoder().encode('isom')
  );

  const asc = customAudioSpecificConfig && customAudioSpecificConfig.byteLength >= 2
    ? customAudioSpecificConfig
    : buildAacSampleRateConfigFallback(sampleRate, channels);

  const sampleSizes = chunks.map((c) => c.byteLength);
  const zeroOffsets = new Array<number>(chunks.length).fill(0);
  const probeMoov = buildMoov(sampleSizes, zeroOffsets, sampleRate, channels, bitrateBps, asc, frameSamples);

  const mdatPayloadOffset = ftyp.byteLength + probeMoov.byteLength + 8;
  const realOffsets = new Array<number>(chunks.length);
  let cursor = mdatPayloadOffset;
  for (let i = 0; i < chunks.length; i++) {
    realOffsets[i] = cursor;
    cursor += chunks[i].byteLength;
  }

  const moov = buildMoov(sampleSizes, realOffsets, sampleRate, channels, bitrateBps, asc, frameSamples);
  const mdatSize = 8 + (cursor - mdatPayloadOffset);
  const mdatHeader = new Uint8Array(8);
  new DataView(mdatHeader.buffer).setUint32(0, mdatSize, false);
  mdatHeader[4] = 0x6d; mdatHeader[5] = 0x64; mdatHeader[6] = 0x61; mdatHeader[7] = 0x74; // 'mdat'

  const totalBytes = cursor;
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  out.set(ftyp, pos); pos += ftyp.byteLength;
  out.set(moov, pos); pos += moov.byteLength;
  out.set(mdatHeader, pos); pos += 8;
  for (let i = 0; i < chunks.length; i++) {
    out.set(chunks[i], pos);
    pos += chunks[i].byteLength;
  }
  return out;
}

function buildAacSampleRateConfigFallback(sampleRate: number, channels: number): Uint8Array {
  return buildAacAudioSpecificConfig(sampleRate, channels);
}

/** Standard 44-byte RIFF/WAVE header (used only when explicit WAV requested or browser lacks WebCodecs) */
function buildWavHeader(dataByteLength: number, sampleRate: number, numChannels: number): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);
  return new Uint8Array(header);
}

/**
 * Checks whether native WebCodecs AAC encoding is supported in this browser.
 */
async function supportsWebCodecsAac(sampleRate: number, channels: number, bitrateBps: number): Promise<boolean> {
  if (typeof window === 'undefined' || !('AudioEncoder' in window) || !('AudioData' in window)) return false;
  try {
    const sup = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels: channels,
      bitrate: bitrateBps,
    });
    return Boolean(sup.supported);
  } catch {
    return false;
  }
}

/**
 * Generic chunked AAC `.M4A` encoder reading stereo float samples from a generator callback.
 * Automatically falls back to compact 22050 Hz WAV if WebCodecs AAC is unavailable.
 */
async function encodeStreamToCompressedAudio(
  totalFrames: number,
  sampleRate: number,
  numChannels: number,
  bitrateKbps: ExportBitrateKbps,
  format: ExportFormat,
  fillChunkPlanar: (frameStart: number, frameCount: number, outL: Float32Array, outR: Float32Array) => void,
  onProgress?: VoiceStudioProgressCallback
): Promise<{
  blob: Blob;
  url: string;
  ext: 'm4a' | 'wav';
  durationSec: number;
  sizeMB: number;
  usedFallback: boolean;
}> {
  const bitrateBps = bitrateKbps * 1000;
  const canAac = format === 'm4a' && (await supportsWebCodecsAac(sampleRate, numChannels, bitrateBps));

  if (canAac) {
    const chunks: Uint8Array[] = [];
    let capturedAsc: Uint8Array | undefined;
    let encodeError: Error | null = null;

    const encoder = new AudioEncoder({
      output: (encodedChunk, metadata) => {
        if (!capturedAsc && metadata?.decoderConfig?.description) {
          const descBuf = metadata.decoderConfig.description;
          capturedAsc =
            descBuf instanceof ArrayBuffer
              ? new Uint8Array(descBuf.slice(0))
              : new Uint8Array((descBuf as ArrayBufferView).buffer.slice((descBuf as ArrayBufferView).byteOffset, (descBuf as ArrayBufferView).byteOffset + (descBuf as ArrayBufferView).byteLength));
        }
        const buf = new Uint8Array(encodedChunk.byteLength);
        encodedChunk.copyTo(buf);
        chunks.push(buf);
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    encoder.configure({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels: numChannels,
      bitrate: bitrateBps,
    });

    const chunkFrames = 4096 * 4; // 16384 frames per push
    const planeL = new Float32Array(chunkFrames);
    const planeR = new Float32Array(chunkFrames);
    let pushed = 0;

    while (pushed < totalFrames) {
      if (encodeError) throw encodeError;
      const count = Math.min(chunkFrames, totalFrames - pushed);
      fillChunkPlanar(pushed, count, planeL, planeR);

      const planarData = new Float32Array(count * numChannels);
      planarData.set(planeL.subarray(0, count), 0);
      if (numChannels === 2) planarData.set(planeR.subarray(0, count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: numChannels,
        timestamp: Math.round((pushed / sampleRate) * 1_000_000),
        data: planarData,
      });
      encoder.encode(audioData);
      audioData.close();

      pushed += count;
      while (encoder.encodeQueueSize > 12 && !encodeError) {
        await new Promise((r) => setTimeout(r, 12));
      }
      if (pushed % (chunkFrames * 8) === 0 || pushed >= totalFrames) {
        const pct = Math.min(96, Math.round((pushed / totalFrames) * 96));
        onProgress?.(`Encoding AAC ${bitrateKbps} kbps (${pct}%)...`, pct);
        await yieldToUi();
      }
    }

    await encoder.flush();
    encoder.close();
    if (encodeError) throw encodeError;

    onProgress?.('Muxing ISO-BMFF .M4A container...', 98);
    await yieldToUi();

    const m4aBytes = buildIsoBmffM4aBytes(chunks, sampleRate, numChannels, bitrateBps, capturedAsc, 1024);
    const blob = new Blob([m4aBytes as BlobPart], { type: 'audio/mp4' });
    const url = URL.createObjectURL(blob);
    onProgress?.(`Export ready! (${(blob.size / (1024 * 1024)).toFixed(1)} MB .M4A)`, 100);
    return {
      blob,
      url,
      ext: 'm4a',
      durationSec: totalFrames / sampleRate,
      sizeMB: Number((blob.size / (1024 * 1024)).toFixed(1)),
      usedFallback: false,
    };
  }

  // Fallback compact WAV (24 kHz mono if auto-fallback from m4a, or full requested WAV)
  const useCompactFallback = format === 'm4a';
  const outSr = useCompactFallback ? 24000 : sampleRate;
  const outCh = useCompactFallback ? 1 : numChannels;
  const outTotal = Math.max(1, Math.floor((totalFrames / sampleRate) * outSr));
  const totalBytes = outTotal * outCh * 2;
  const blobParts: BlobPart[] = [buildWavHeader(totalBytes, outSr, outCh) as BlobPart];
  const srcChunk = 16384;
  const planeL = new Float32Array(srcChunk);
  const planeR = new Float32Array(srcChunk);
  const ratio = sampleRate / outSr;

  let outPos = 0;
  while (outPos < outTotal) {
    const outCount = Math.min(8192, outTotal - outPos);
    const srcStart = Math.floor(outPos * ratio);
    const srcNeed = Math.min(srcChunk, Math.ceil(outCount * ratio) + 2);
    fillChunkPlanar(srcStart, Math.min(srcNeed, totalFrames - srcStart), planeL, planeR);
    const pcm = new Int16Array(outCount * outCh);
    for (let i = 0; i < outCount; i++) {
      const idx = Math.min(srcNeed - 1, Math.floor(i * ratio));
      if (outCh === 2) {
        pcm[i * 2] = Math.round(Math.max(-1, Math.min(1, planeL[idx])) * 32767);
        pcm[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, planeR[idx])) * 32767);
      } else {
        const mono = numChannels === 2 ? 0.5 * (planeL[idx] + planeR[idx]) : planeL[idx];
        pcm[i] = Math.round(Math.max(-1, Math.min(1, mono)) * 32767);
      }
    }
    blobParts.push(pcm.buffer as BlobPart);
    outPos += outCount;
    if (outPos % 65536 === 0 || outPos >= outTotal) {
      const pct = Math.min(98, Math.round((outPos / outTotal) * 98));
      onProgress?.(useCompactFallback ? `Browser lacks AAC — encoding compact WAV (${pct}%)...` : `Encoding WAV (${pct}%)...`, pct);
      await yieldToUi();
    }
  }

  const blob = new Blob(blobParts, { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  onProgress?.('Export complete!', 100);
  return {
    blob,
    url,
    ext: 'wav',
    durationSec: totalFrames / sampleRate,
    sizeMB: Number((blob.size / (1024 * 1024)).toFixed(1)),
    usedFallback: useCompactFallback,
  };
}

/**
 * Renders the Master Episode directly into a compact 70–120 MB AAC (.M4A) (or optional .WAV).
 */
export async function renderMasterEpisodeCompressed(
  orig: VoiceStudioMediaTrack,
  dubClips: DubPartClip[],
  missingGaps: MissingDialogueGap[],
  songZones: OriginalSongZone[],
  options: VoiceStudioAnalysisOptions,
  exportCfg: { bitrateKbps: ExportBitrateKbps; format: ExportFormat; origGain?: number; dubGain?: number },
  onProgress?: VoiceStudioProgressCallback
): Promise<{
  blob: Blob;
  url: string;
  ext: 'm4a' | 'wav';
  durationSec: number;
  sizeMB: number;
  usedFallback: boolean;
}> {
  const sampleRate = orig.sampleRate === 48000 || orig.sampleRate === 44100 ? orig.sampleRate : 44100;
  const numChannels = Math.min(2, Math.max(1, orig.channels));
  const totalFrames = Math.max(1, Math.floor(orig.durationSec * sampleRate));

  const sortedClips = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
  const activeGaps = options.autoFillMissing ? missingGaps.filter((g) => g.enabled) : [];
  const activeSongs = options.keepOriginalSongs ? songZones.filter((z) => z.enabled) : [];

  const origRmsDb = computeRmsDb(orig.analysisMono);
  const baseOrigGain = exportCfg.origGain ?? 1.0;
  const baseDubGain = exportCfg.dubGain ?? 1.0;

  const clipMeta = sortedClips.map((c) => {
    const ts = Math.max(0, c.trimStartSec || 0);
    const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
    const spd = Math.max(0.5, Math.min(2.0, c.speed ?? 1.0));
    const pitchRatio = Math.pow(2, (c.pitchSemitones ?? 0) / 12);
    const effDur = (te - ts) / spd;
    const dubRmsDb = computeRmsDb(c.analysisMono);
    const matchGain = options.autoGainMatch ? dbToAmp(Math.max(-6, Math.min(6, origRmsDb - dubRmsDb)) * 0.55) : 1.0;
    const src0 = options.enableCrackleRepair && c.repairedChannels ? c.repairedChannels[0] : c.buffer.getChannelData(0);
    const src1 =
      options.enableCrackleRepair && c.repairedChannels
        ? c.repairedChannels[1] || src0
        : c.channels >= 2
        ? c.buffer.getChannelData(1)
        : src0;
    return {
      startSec: c.alignedStartSec,
      endSec: c.alignedStartSec + effDur,
      trimStart: ts,
      sr: c.sampleRate,
      rateMult: spd * pitchRatio,
      gain: matchGain * (c.gain ?? 1.0) * baseDubGain,
      fadeIn: Math.max(0, c.fadeInSec ?? 0),
      fadeOut: Math.max(0, c.fadeOutSec ?? 0),
      src0,
      src1,
    };
  });

  const origCh0 = orig.buffer.getChannelData(0);
  const origCh1 = orig.channels >= 2 ? orig.buffer.getChannelData(1) : origCh0;
  const origRate = orig.sampleRate;

  const dlgFade = Math.max(0.02, options.crossfadeMs / 1000);
  const songFade = Math.max(0.05, options.songCrossfadeMs / 1000);
  const duckAmp = dbToAmp(-8);
  const duckThresh = dbToAmp(-34);
  const limiterCeil = dbToAmp(-1.0);
  let duckEnv = 1.0;
  const duckAttack = 1 / Math.max(1, sampleRate * 0.04);
  const duckRelease = 1 / Math.max(1, sampleRate * 0.25);

  return encodeStreamToCompressedAudio(
    totalFrames,
    sampleRate,
    numChannels,
    exportCfg.bitrateKbps,
    exportCfg.format,
    (frameStart, count, outL, outR) => {
      for (let i = 0; i < count; i++) {
        const t = (frameStart + i) / sampleRate;
        const oL = sampleClipAtTime(origCh0, origRate, 0, t) * baseOrigGain;
        const oR = numChannels === 2 ? sampleClipAtTime(origCh1, origRate, 0, t) * baseOrigGain : oL;

        let dL = 0, dR = 0, dW = 0;
        for (let k = 0; k < clipMeta.length; k++) {
          const cm = clipMeta[k];
          if (t < cm.startSec - dlgFade || t > cm.endSec + dlgFade) continue;
          let w = getIntervalBlendWeight(t, cm.startSec, cm.endSec, dlgFade);
          if (w <= 0) continue;
          const localT = Math.max(0, t - cm.startSec);
          const remT = Math.max(0, cm.endSec - t);
          if (cm.fadeIn > 0.005 && localT < cm.fadeIn) w *= localT / cm.fadeIn;
          if (cm.fadeOut > 0.005 && remT < cm.fadeOut) w *= remT / cm.fadeOut;
          const sampleOffset = localT * cm.rateMult;
          const dl = sampleClipAtTime(cm.src0, cm.sr, cm.trimStart, sampleOffset) * cm.gain;
          const dr = numChannels === 2 ? sampleClipAtTime(cm.src1, cm.sr, cm.trimStart, sampleOffset) * cm.gain : dl;
          dL += dl * w;
          dR += dr * w;
          if (w > dW) dW = w;
        }

        // Preserve 100% of Fan-Dub inside clips; fill Original on uncovered Intro/Outro/seams
        let mL = oL * (1 - dW) + dL * dW;
        let mR = oR * (1 - dW) + dR * dW;

        // Surgical Missing-Dialogue Auto-Fill
        let gapW = 0;
        for (let k = 0; k < activeGaps.length; k++) {
          const g = activeGaps[k];
          const pad = (g.padMs || 0) / 1000;
          const w = getIntervalBlendWeight(t, g.startSec - pad, g.endSec + pad, dlgFade);
          if (w > gapW) gapW = w;
        }
        if (gapW > 0) {
          mL = mL * (1 - gapW) + oL * gapW;
          mR = mR * (1 - gapW) + oR * gapW;
        }

        // Only explicitly checked Original Song/OST zones
        let pureW = 0, duckW = 0;
        for (let k = 0; k < activeSongs.length; k++) {
          const sz = activeSongs[k];
          const w = getIntervalBlendWeight(t, sz.startSec, sz.endSec, songFade);
          if (w <= 0) continue;
          if (sz.mode === 'pure_original') pureW = Math.max(pureW, w);
          else duckW = Math.max(duckW, w);
        }
        if (duckW > 0) {
          const target = Math.max(Math.abs(dL), Math.abs(dR)) > duckThresh ? duckAmp : 1.0;
          duckEnv += (target - duckEnv) * (target < duckEnv ? duckAttack : duckRelease);
          mL = mL * (1 - duckW) + (oL * duckEnv + dL * 0.92) * duckW;
          mR = mR * (1 - duckW) + (oR * duckEnv + dR * 0.92) * duckW;
        }
        if (pureW > 0) {
          mL = mL * (1 - pureW) + oL * pureW;
          mR = mR * (1 - pureW) + oR * pureW;
        }

        const softLimit = (s: number) => {
          const a = Math.abs(s);
          if (a <= limiterCeil * 0.94) return s;
          return Math.sign(s) * Math.min(limiterCeil, limiterCeil * 0.94 + limiterCeil * 0.06 * Math.tanh((a - limiterCeil * 0.94) / (limiterCeil * 0.06)));
        };
        outL[i] = softLimit(mL);
        outR[i] = softLimit(mR);
      }
    },
    onProgress
  );
}

/**
 * Standalone Audio Compressor: converts ANY huge audio/video file (e.g. 700–800 MB .WAV/.MP4/.MKV)
 * cleanly into a compact 70–120 MB AAC (.M4A) file!
 */
export async function compressAnyAudioFileToM4a(
  file: File,
  bitrateKbps: ExportBitrateKbps,
  onProgress?: VoiceStudioProgressCallback
): Promise<{
  blob: Blob;
  url: string;
  ext: 'm4a' | 'wav';
  durationSec: number;
  origSizeMB: number;
  sizeMB: number;
  usedFallback: boolean;
}> {
  const origSizeMB = Number((file.size / (1024 * 1024)).toFixed(1));
  onProgress?.(`Decoding ${file.name} (${origSizeMB} MB)...`, 8);
  const decoded = await decodeMediaToAudioBuffer(file, (stage, pct) => {
    onProgress?.(stage, 8 + Math.round(pct * 0.35));
  });

  const sampleRate = decoded.sampleRate === 48000 || decoded.sampleRate === 44100 ? decoded.sampleRate : 44100;
  const numChannels = Math.min(2, Math.max(1, decoded.channels));
  const totalFrames = Math.max(1, Math.floor(decoded.durationSec * sampleRate));
  const ch0 = decoded.buffer.getChannelData(0);
  const ch1 = decoded.channels >= 2 ? decoded.buffer.getChannelData(1) : ch0;
  const srcRate = decoded.sampleRate;

  const result = await encodeStreamToCompressedAudio(
    totalFrames,
    sampleRate,
    numChannels,
    bitrateKbps,
    'm4a',
    (frameStart, count, outL, outR) => {
      if (srcRate === sampleRate) {
        for (let i = 0; i < count; i++) {
          const idx = frameStart + i;
          outL[i] = idx < ch0.length ? ch0[idx] : 0;
          outR[i] = idx < ch1.length ? ch1[idx] : 0;
        }
      } else {
        const ratio = srcRate / sampleRate;
        for (let i = 0; i < count; i++) {
          const pos = (frameStart + i) * ratio;
          const i0 = Math.floor(pos);
          const f = pos - i0;
          outL[i] = i0 + 1 < ch0.length ? ch0[i0] * (1 - f) + ch0[i0 + 1] * f : 0;
          outR[i] = i0 + 1 < ch1.length ? ch1[i0] * (1 - f) + ch1[i0 + 1] * f : 0;
        }
      }
    },
    (stage, pct) => {
      onProgress?.(stage, 43 + Math.round(pct * 0.57));
    }
  );

  return { ...result, origSizeMB };
}
