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
  /** Short note describing automatic overlap seam cut if applied */
  seamNote?: string;
}

export interface MissingDialogueGap {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  reason: 'bgm_only' | 'silent';
  origVocalDb: number;
  dubVocalDb: number;
  vocalDropDb: number;
  origPeakDb?: number;
  dubAvgDb?: number;
  enabled: boolean;
  padMs: number;
}

export interface FullTrackTimingReport {
  offsetSec: number;
  confidence: number;
  origDurationSec: number;
  dubDurationSec: number;
  driftMsPerMin: number;
  statusText: string;
}

export interface PitchGlitchZone {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  kind: 'clip' | 'screech' | 'pitch_spike';
  severity: 'low' | 'medium' | 'high';
  peakDb: number;
  screechDeltaDb?: number;
  suggestedPitchSemitones: number;
  pitchSemitones: number;
  enabled: boolean;
  note: string;
}

export interface AudioWatermarkConfig {
  enabled: boolean;
  fileName: string;
  buffer: AudioBuffer | null;
  /** Volume multiplier (0..2.0, default 0.55) */
  volume: number;
  placementMode: 'smart_gaps' | 'interval' | 'manual';
  startOffsetSec: number;
  intervalSec: number;
  manualTimestampsSec: number[];
  /** Main audio ducking percentage while watermark plays (0..50, default 18) */
  duckMainAudioPct: number;
  /** Edge fade in milliseconds (default 20) */
  fadeMs: number;
}

export interface VoiceStudioMixExtras {
  watermarkConfig?: AudioWatermarkConfig | null;
  watermarkTimestamps?: number[];
  pitchIssueZones?: PitchGlitchZone[];
  globalPitchSemitones?: number;
  bypassPitchFix?: boolean;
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
  /** 3-Band EQ: Bass shelf (120 Hz), -12 to +12 dB */
  eqBassDb?: number;
  /** 3-Band EQ: Voice Presence peaking (2.8 kHz), -12 to +12 dB */
  eqPresenceDb?: number;
  /** 3-Band EQ: Treble shelf (8 kHz), -12 to +12 dB */
  eqTrebleDb?: number;
  /** Optional soft noise gate to reduce hiss between spoken lines */
  enableNoiseGate?: boolean;
  /** Auto-loudness normalization matching RMS around -14 LUFS */
  enableLoudnessNorm?: boolean;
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
  eqBassDb: 0,
  eqPresenceDb: 0,
  eqTrebleDb: 0,
  enableNoiseGate: false,
  enableLoudnessNorm: true,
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
 * Computes a normalized 25 Hz (40 ms frame) audio BGM/onset energy envelope for dual-engine sync.
 */
function compute25HzAudioEnvelope(mono: Float32Array, sampleRate: number): Float32Array {
  const frameLen = Math.max(1, Math.round(sampleRate / 25));
  const numFrames = Math.max(1, Math.floor(mono.length / frameLen));
  const env = new Float32Array(numFrames);
  let mean = 0;
  for (let f = 0; f < numFrames; f++) {
    const start = f * frameLen;
    let sumSq = 0;
    for (let i = start; i < start + frameLen; i++) {
      const s = mono[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameLen);
    env[f] = rms;
    mean += rms;
  }
  mean /= numFrames;
  // Build onset-emphasized zero-mean unit-ish vector
  let normSq = 0;
  const out = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const prev = f > 0 ? env[f - 1] : env[f];
    const onset = Math.max(0, env[f] - prev);
    const val = (env[f] - mean) * 0.65 + onset * 0.35;
    out[f] = val;
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (norm > EPS) {
    for (let f = 0; f < numFrames; f++) out[f] /= norm;
  }
  return out;
}

/**
 * Computes 25 Hz audio envelope distance in [0, 1] (0 = exact match, 1 = no match).
 */
function audioEnvelopeDistance(
  origEnv: Float32Array,
  dubEnv: Float32Array,
  candStartSec: number,
  fps = 25
): number {
  const offset = Math.round(candStartSec * fps);
  const len = Math.min(dubEnv.length, origEnv.length - offset);
  if (len < 15 || offset < 0) return 0.7;
  let dot = 0;
  let oSq = 0;
  let dSq = 0;
  // Subsample stride for ultra-fast candidate scoring
  const stride = len > 4500 ? 4 : len > 1500 ? 2 : 1;
  for (let i = 0; i < len; i += stride) {
    const o = origEnv[offset + i];
    const d = dubEnv[i];
    dot += o * d;
    oSq += o * o;
    dSq += d * d;
  }
  const denom = Math.sqrt(oSq * dSq);
  const corr = denom > EPS ? Math.max(-1, Math.min(1, dot / denom)) : 0;
  return 0.5 * (1 - corr);
}

/**
 * Automatically cuts small overlapping seams (0.1s to 12s) at adjacent part boundaries
 * by finding the quietest 20ms RMS pause (preferring the middle 60%), without shifting Clip 2
 * out of sync with the original video! Applies an 80ms equal-power crossfade seam.
 */
export function autoCutOverlappingSeams(clips: DubPartClip[]): DubPartClip[] {
  if (clips.length < 2) return clips;
  const sorted = [...clips]
    .sort((a, b) => a.alignedStartSec - b.alignedStartSec)
    .map((c) => ({ ...c }));

  for (let i = 0; i < sorted.length - 1; i++) {
    const c1 = sorted[i];
    const c2 = sorted[i + 1];
    const spd1 = Math.max(0.5, Math.min(2.0, c1.speed ?? 1.0));
    const spd2 = Math.max(0.5, Math.min(2.0, c2.speed ?? 1.0));
    const ts1 = Math.max(0, c1.trimStartSec || 0);
    const te1 = Math.min(c1.durationSec, c1.trimEndSec > ts1 ? c1.trimEndSec : c1.durationSec);
    const dur1 = Math.max(0.1, (te1 - ts1) / spd1);
    const c1End = c1.alignedStartSec + dur1;

    const ts2 = Math.max(0, c2.trimStartSec || 0);
    const te2 = Math.min(c2.durationSec, c2.trimEndSec > ts2 ? c2.trimEndSec : c2.durationSec);
    const dur2 = Math.max(0.1, (te2 - ts2) / spd2);
    const c2Start = c2.alignedStartSec;
    const overlapSec = c1End - c2Start;

    if (overlapSec < 0.1 || overlapSec > 12.0) continue;
    // Ensure overlap leaves meaningful audio on both sides
    if (overlapSec >= dur1 - 0.15 || overlapSec >= dur2 - 0.15) continue;

    // Scan RMS energy every 20 ms inside [c2Start, c1End], preferring middle 60%
    const stepSec = 0.02;
    const winStart = c2Start + overlapSec * 0.2;
    const winEnd = c1End - overlapSec * 0.2;
    const scanLo = winEnd > winStart + stepSec ? winStart : c2Start;
    const scanHi = winEnd > winStart + stepSec ? winEnd : c1End;

    const getRmsAtTimeline = (clip: DubPartClip, ts: number, spd: number, timelineT: number): number => {
      const localSrcT = ts + (timelineT - clip.alignedStartSec) * spd;
      const sr = clip.analysisRate || 12000;
      const s0 = Math.max(0, Math.floor(localSrcT * sr));
      const s1 = Math.min(clip.analysisMono.length, s0 + Math.max(1, Math.floor(stepSec * sr)));
      if (s1 <= s0) return 0;
      let sum = 0;
      for (let k = s0; k < s1; k++) {
        const v = clip.analysisMono[k];
        sum += v * v;
      }
      return Math.sqrt(sum / (s1 - s0));
    };

    let bestCutT = (scanLo + scanHi) / 2;
    let lowestRms = Infinity;
    for (let t = scanLo; t <= scanHi; t += stepSec) {
      const e1 = getRmsAtTimeline(c1, ts1, spd1, t);
      const e2 = getRmsAtTimeline(c2, ts2, spd2, t);
      const combined = e1 + e2;
      if (combined < lowestRms) {
        lowestRms = combined;
        bestCutT = t;
      }
    }

    const halfFade = 0.04; // 80ms equal-power crossfade overlap
    const newC1EndTimeline = Math.min(c1End, Math.max(c2Start + halfFade, bestCutT + halfFade));
    const newC2StartTimeline = Math.max(c2Start, Math.min(c1End - halfFade, bestCutT - halfFade));
    const newC1TrimEnd = Math.min(c1.durationSec, ts1 + (newC1EndTimeline - c1.alignedStartSec) * spd1);
    const advanceC2Sec = Math.max(0, newC2StartTimeline - c2Start);
    const newC2TrimStart = Math.min(te2 - 0.1, ts2 + advanceC2Sec * spd2);

    c1.trimEndSec = Number(Math.max(ts1 + 0.1, newC1TrimEnd).toFixed(3));
    c1.fadeOutSec = Math.max(c1.fadeOutSec ?? 0, 0.08);
    c2.trimStartSec = Number(newC2TrimStart.toFixed(3));
    c2.alignedStartSec = Number(newC2StartTimeline.toFixed(3));
    c2.fadeInSec = Math.max(c2.fadeInSec ?? 0, 0.08);
    c2.seamNote = `Auto-cut ${overlapSec.toFixed(1)}s overlap @ ${formatTimestamp(bestCutT, false)} (80ms fade)`;
  }

  return sorted.map((c, idx) => ({ ...c, order: idx }));
}

/**
 * Dual-Engine (8-Probe Visual Frame + 25 Hz Audio BGM/Onset Envelope) Auto-Sync.
 * Scans Original every 2.0s, evaluates candidates every 1.0s with ±1 frame neighbor tolerance,
 * refines top 6 distinct peaks (>=15s apart), runs anchor-chain verification for low-confidence
 * or overlapping clips, and finishes with automatic quiet-pause seam cutting!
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
    onProgress?.('Preparing dual visual + audio sync engine...', 4);
    origVid = await createHiddenVideo(orig.objectUrl);
    const origDur = orig.durationSec || origVid.duration || 0;
    if (origDur < 5) {
      return autoAlignDubClipsToOriginal(orig.analysisMono, orig.analysisRate, dubClips, DEFAULT_VOICE_STUDIO_OPTIONS.introCutSec, onProgress);
    }

    // Precompute 25 Hz audio BGM/onset envelope for Original (20% weight blend with visual frames)
    const origAudioEnv = compute25HzAudioEnvelope(orig.analysisMono, orig.analysisRate);
    await yieldToUi();

    // Extract 8 evenly spaced non-black probe frames (8%, 20%, 32%, 45%, 58%, 70%, 82%, 90%) per clip
    const PROBE_FRACTIONS = [0.08, 0.2, 0.32, 0.45, 0.58, 0.7, 0.82, 0.9];
    const clipProbes: Array<{
      clip: DubPartClip;
      probes: Array<{ timeSec: number; vec: Float32Array }>;
      audioEnv: Float32Array;
    }> = [];

    for (let ci = 0; ci < dubClips.length; ci++) {
      const clip = dubClips[ci];
      const clipDur = Math.max(1, clip.durationSec);
      const basePct = 6 + Math.round((ci / Math.max(1, dubClips.length)) * 20);
      onProgress?.(`Sampling 8 probes from ${clip.name} (${ci + 1}/${dubClips.length})...`, basePct);

      const audioEnv = compute25HzAudioEnvelope(clip.analysisMono, clip.analysisRate);
      let cv: HTMLVideoElement | null = null;
      const probes: Array<{ timeSec: number; vec: Float32Array }> = [];
      try {
        cv = await createHiddenVideo(clip.objectUrl!);
        for (let pi = 0; pi < PROBE_FRACTIONS.length; pi++) {
          let chosenT = Math.max(0.4, Math.min(clipDur - 0.5, clipDur * PROBE_FRACTIONS[pi]));
          let captured = await seekAndCapture(cv, chosenT, canvas, ctx);
          let nudges = 0;
          while (captured.variance < 18 && nudges < 4) {
            nudges++;
            chosenT = Math.min(Math.max(0.4, clipDur - 0.5), chosenT + 3.0);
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
      clipProbes.push({ clip, probes, audioEnv });
    }

    // Stage 1: Coarse scan across Original video every 2.0s
    const coarseStep = 2.0;
    const coarseVectors: Float32Array[] = [];
    const totalCoarse = Math.max(1, Math.floor(origDur / coarseStep) + 1);
    for (let idx = 0; idx < totalCoarse; idx++) {
      const t = Math.min(Math.max(0, origDur - 0.2), idx * coarseStep);
      const vf = await seekAndCapture(origVid, t, canvas, ctx);
      coarseVectors.push(vf.vec);
      if (idx % 6 === 0 || idx === totalCoarse - 1) {
        const pct = 26 + Math.round(((idx + 1) / totalCoarse) * 38);
        onProgress?.(`Stage 1 dense 2s scan (${formatTimestamp(t, false)} / ${formatTimestamp(origDur, false)})...`, pct);
        await yieldToUi();
      }
    }

    // Helper: exact multi-probe visual distance at candidate start time on Original video
    const scoreExactOffset = async (
      probes: Array<{ timeSec: number; vec: Float32Array }>,
      candT: number,
      audioEnv: Float32Array,
      maxProbes = probes.length
    ): Promise<number> => {
      let sum = 0;
      let used = 0;
      const limit = Math.min(probes.length, maxProbes);
      for (let pi = 0; pi < limit; pi++) {
        const p = probes[pi];
        const targetT = candT + p.timeSec;
        if (targetT < 0 || targetT > origDur - 0.1) continue;
        const vf = await seekAndCapture(origVid!, targetT, canvas, ctx);
        sum += visualDistance(p.vec, vf.vec);
        used++;
      }
      if (used === 0) return Infinity;
      const vDist = sum / used;
      const aDist = audioEnvelopeDistance(origAudioEnv, audioEnv, candT, 25);
      return vDist * 0.8 + aDist * 0.2;
    };

    // Helper: evaluate candidate range every 1.0s with neighbor tolerance min(dist[cIdx-1..+1])
    const findTopPeaksInRange = (
      probes: Array<{ timeSec: number; vec: Float32Array }>,
      audioEnv: Float32Array,
      loSec: number,
      hiSec: number,
      maxPeaks = 6
    ): Array<{ candT: number; score: number }> => {
      const scored: Array<{ candT: number; score: number }> = [];
      const start = Math.max(0, Math.floor(loSec));
      const end = Math.max(start, Math.ceil(hiSec));
      for (let candT = start; candT <= end; candT += 1.0) {
        let errSum = 0;
        let used = 0;
        for (const p of probes) {
          const targetT = candT + p.timeSec;
          if (targetT < 0 || targetT >= origDur) continue;
          const cIdx = Math.max(0, Math.min(coarseVectors.length - 1, Math.round(targetT / coarseStep)));
          let bestD = visualDistance(p.vec, coarseVectors[cIdx]);
          if (cIdx > 0) bestD = Math.min(bestD, visualDistance(p.vec, coarseVectors[cIdx - 1]));
          if (cIdx + 1 < coarseVectors.length) bestD = Math.min(bestD, visualDistance(p.vec, coarseVectors[cIdx + 1]));
          errSum += bestD;
          used++;
        }
        if (used >= 2) {
          const vAvg = errSum / used;
          const aDist = audioEnvelopeDistance(origAudioEnv, audioEnv, candT, 25);
          scored.push({ candT, score: vAvg * 0.8 + aDist * 0.2 });
        }
      }
      scored.sort((a, b) => a.score - b.score);
      const picked: Array<{ candT: number; score: number }> = [];
      for (const item of scored) {
        if (picked.every((pk) => Math.abs(pk.candT - item.candT) >= 15)) {
          picked.push(item);
          if (picked.length >= maxPeaks) break;
        }
      }
      return picked.length > 0 ? picked : [{ candT: start, score: 1 }];
    };

    // Helper: refine candidate peak ±2.5s @ 0.5s steps and fine-lock ±0.5s @ 0.05s steps
    const refineCandidate = async (
      probes: Array<{ timeSec: number; vec: Float32Array }>,
      audioEnv: Float32Array,
      centerT: number,
      maxValidStart: number
    ): Promise<{ bestT: number; bestDist: number }> => {
      let bestT = Math.max(0, Math.min(maxValidStart, centerT));
      let bestDist = Infinity;
      const loA = Math.max(0, centerT - 2.5);
      const hiA = Math.min(maxValidStart, centerT + 2.5);
      for (let t = loA; t <= hiA + 0.001; t += 0.5) {
        const d = await scoreExactOffset(probes, t, audioEnv, 6);
        if (d < bestDist) {
          bestDist = d;
          bestT = t;
        }
      }
      return { bestT, bestDist };
    };

    // Stage 2: Refine top 6 distinct peaks (>=15s apart) per clip, pick global minimum, fine-lock 0.05s
    const matchedEntries: Array<{
      clip: DubPartClip;
      probes: Array<{ timeSec: number; vec: Float32Array }>;
      audioEnv: Float32Array;
      bestT: number;
      bestDist: number;
      confidence: number;
    }> = [];

    for (let ci = 0; ci < clipProbes.length; ci++) {
      const { clip, probes, audioEnv } = clipProbes[ci];
      const maxValidStart = Math.max(0, origDur - clip.durationSec + 2);
      const stageBasePct = 64 + Math.round((ci / Math.max(1, clipProbes.length)) * 28);
      onProgress?.(`Stage 2 refining top 6 peaks for ${clip.name}...`, stageBasePct);

      const topPeaks = findTopPeaksInRange(probes, audioEnv, 0, maxValidStart, 6);
      let globalBestT = topPeaks[0].candT;
      let globalBestDist = Infinity;

      for (const pk of topPeaks) {
        const ref = await refineCandidate(probes, audioEnv, pk.candT, maxValidStart);
        if (ref.bestDist < globalBestDist) {
          globalBestDist = ref.bestDist;
          globalBestT = ref.bestT;
        }
        await yieldToUi();
      }

      // Fine-lock to 0.05s precision
      const loB = Math.max(0, globalBestT - 0.5);
      const hiB = Math.min(maxValidStart, globalBestT + 0.5);
      let frameBestT = globalBestT;
      let frameBestDist = globalBestDist;
      const fastProbes = probes.slice(0, 4);
      for (let t = loB; t <= hiB + 0.001; t += 0.05) {
        const d = await scoreExactOffset(fastProbes, t, audioEnv, 4);
        if (d < frameBestDist) {
          frameBestDist = d;
          frameBestT = t;
        }
      }

      const finalConf = Math.max(0, Math.min(1, 1 - (Number.isFinite(frameBestDist) ? frameBestDist : 0.85) * 0.9));
      matchedEntries.push({
        clip,
        probes,
        audioEnv,
        bestT: Math.max(0, Math.min(maxValidStart, frameBestT)),
        bestDist: frameBestDist,
        confidence: finalConf,
      });
    }

    // Stage 3: Anchor-chain check for low-confidence clips or >15s overlap against a verified anchor
    const verifiedAnchors = matchedEntries
      .filter((m) => m.confidence >= 0.55)
      .sort((a, b) => b.confidence - a.confidence);

    if (verifiedAnchors.length > 0 && matchedEntries.length > 1) {
      onProgress?.('Running anchor-chain overlap verification...', 93);
      for (const entry of matchedEntries) {
        const clipDur = Math.max(0.5, entry.clip.durationSec);
        const overlapsAnchor = verifiedAnchors.some((anc) => {
          if (anc === entry) return false;
          const aStart = anc.bestT;
          const aEnd = anc.bestT + Math.max(0.5, anc.clip.durationSec);
          const overlap = Math.min(entry.bestT + clipDur, aEnd) - Math.max(entry.bestT, aStart);
          return overlap > 15;
        });

        if (entry.confidence < 0.5 || overlapsAnchor) {
          // Find nearest anchor by order/position and test expected chronological placement ±45s
          const maxValidStart = Math.max(0, origDur - clipDur + 2);
          let bestReSearchT = entry.bestT;
          let bestReSearchDist = entry.bestDist;
          for (const anc of verifiedAnchors) {
            if (anc === entry) continue;
            const aStart = anc.bestT;
            const aEnd = anc.bestT + Math.max(0.5, anc.clip.durationSec);
            const expectedCandidates = [aStart - clipDur, aEnd];
            for (const expStart of expectedCandidates) {
              if (expStart < -45 || expStart > maxValidStart + 45) continue;
              const winLo = Math.max(0, expStart - 45);
              const winHi = Math.min(maxValidStart, expStart + 45);
              if (winHi <= winLo) continue;
              const peaks = findTopPeaksInRange(entry.probes, entry.audioEnv, winLo, winHi, 3);
              for (const pk of peaks) {
                // Skip if candidate still massively overlaps verified anchor (>15s)
                const stillOverlaps = verifiedAnchors.some((other) => {
                  if (other === entry) return false;
                  const oStart = other.bestT;
                  const oEnd = other.bestT + Math.max(0.5, other.clip.durationSec);
                  return Math.min(pk.candT + clipDur, oEnd) - Math.max(pk.candT, oStart) > 15;
                });
                if (stillOverlaps) continue;
                const ref = await refineCandidate(entry.probes, entry.audioEnv, pk.candT, maxValidStart);
                if (overlapsAnchor || ref.bestDist < bestReSearchDist) {
                  bestReSearchDist = ref.bestDist;
                  bestReSearchT = ref.bestT;
                }
              }
            }
          }
          entry.bestT = Math.max(0, Math.min(maxValidStart, bestReSearchT));
          entry.bestDist = bestReSearchDist;
          entry.confidence = Math.max(0, Math.min(1, 1 - bestReSearchDist * 0.9));
        }
      }
    }

    const alignedResults: DubPartClip[] = matchedEntries
      .map((m) => ({
        ...m.clip,
        alignedStartSec: Number(m.bestT.toFixed(2)),
        offsetMs: Math.round(m.bestT * 1000),
        matchConfidence: Number(m.confidence.toFixed(3)),
        isSequentialFallback: false,
        manualLocked: false,
        seamNote: undefined,
        syncLabel:
          m.confidence >= 0.55
            ? 'Dual Sync ✓ (Exact)'
            : m.confidence >= 0.4
            ? 'Dual Sync (Verified)'
            : 'Dual Sync (Approx)',
      }))
      .sort((a, b) => a.alignedStartSec - b.alignedStartSec)
      .map((c, idx) => ({ ...c, order: idx }));

    // Automatically cut small overlaps (0.1s – 12s) at quiet RMS pauses without breaking sync!
    onProgress?.('Auto-cutting overlapping seams at quiet pauses...', 97);
    const cleaned = autoCutOverlappingSeams(alignedResults);

    onProgress?.('Dual Visual + Audio Auto-Sync complete!', 100);
    return cleaned;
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

function extractBand(samples: Float32Array, sampleRate: number, lowHz: number, highHz: number): Float32Array {
  const copy = new Float32Array(samples);
  if (lowHz > 0) applyBiquadHighPassInPlace(copy, sampleRate, Math.min(lowHz, sampleRate * 0.44), 0.707);
  if (highHz > 0) applyBiquadLowPassInPlace(copy, sampleRate, Math.min(highHz, sampleRate * 0.46), 0.707);
  return copy;
}

/**
 * Full-Track Timing Comparison.
 * Cross-correlates low/mid BGM envelope (80–1200 Hz) across 5 spaced windows
 * between Original Video and full Fan-Dubbed Audio to detect sync offset and drift.
 */
export async function compareFullTrackTiming(
  origMono: Float32Array,
  dubMono: Float32Array,
  sampleRate: number
): Promise<FullTrackTimingReport> {
  const origDurationSec = origMono.length / Math.max(1, sampleRate);
  const dubDurationSec = dubMono.length / Math.max(1, sampleRate);
  const minDur = Math.min(origDurationSec, dubDurationSec);
  if (minDur < 5) {
    return {
      offsetSec: 0,
      confidence: 0,
      origDurationSec,
      dubDurationSec,
      driftMsPerMin: 0,
      statusText: 'Audio too short for full-track timing comparison.',
    };
  }

  const origBgm = extractBand(origMono, sampleRate, 80, 1200);
  await yieldToUi();
  const dubBgm = extractBand(dubMono, sampleRate, 80, 1200);
  await yieldToUi();

  const frameMs = 50;
  const fps = 1000 / frameMs;
  const origEnv = computeRmsEnvelope(origBgm, sampleRate, frameMs);
  const dubEnv = computeRmsEnvelope(dubBgm, sampleRate, frameMs);
  const minFrames = Math.min(origEnv.length, dubEnv.length);

  const winSec = Math.min(28, Math.max(8, minDur * 0.14));
  const winFrames = Math.max(40, Math.round(winSec * fps));
  const maxLagSec = Math.min(18, Math.max(4, minDur * 0.12));
  const maxLagFrames = Math.round(maxLagSec * fps);

  const anchors = [0.1, 0.3, 0.5, 0.7, 0.9];
  const validOffsets: Array<{ timeSec: number; lagSec: number; score: number }> = [];

  for (let a = 0; a < anchors.length; a++) {
    const centerFrame = Math.floor(anchors[a] * minFrames);
    const dStart = Math.max(0, Math.min(dubEnv.length - winFrames, centerFrame - Math.floor(winFrames / 2)));
    const probe = dubEnv.subarray(dStart, dStart + winFrames);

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
    if (pNorm < EPS) continue;

    let bestLag = 0;
    let bestScore = -1;
    const oMin = Math.max(0, dStart - maxLagFrames);
    const oMax = Math.min(origEnv.length - winFrames, dStart + maxLagFrames);
    for (let oPos = oMin; oPos <= oMax; oPos++) {
      let oMean = 0;
      for (let i = 0; i < winFrames; i++) oMean += origEnv[oPos + i];
      oMean /= winFrames;
      let dot = 0;
      let oNormSq = 0;
      for (let i = 0; i < winFrames; i++) {
        const vo = origEnv[oPos + i] - oMean;
        dot += vo * pCentered[i];
        oNormSq += vo * vo;
      }
      const denom = Math.sqrt(oNormSq) * pNorm;
      const score = denom > EPS ? dot / denom : -1;
      if (score > bestScore) {
        bestScore = score;
        bestLag = oPos - dStart;
      }
    }
    if (bestScore > 0.1) {
      validOffsets.push({
        timeSec: (dStart + winFrames * 0.5) / fps,
        lagSec: bestLag / fps,
        score: bestScore,
      });
    }
    await yieldToUi();
  }

  if (validOffsets.length === 0) {
    return {
      offsetSec: 0,
      confidence: 0,
      origDurationSec,
      dubDurationSec,
      driftMsPerMin: 0,
      statusText: 'Low BGM similarity — use manual ±0.05s / ±0.5s nudge if needed.',
    };
  }

  const sortedLags = validOffsets.map((v) => v.lagSec).sort((a, b) => a - b);
  const medianOffset = sortedLags[Math.floor(sortedLags.length / 2)];
  const avgConf = validOffsets.reduce((s, v) => s + v.score, 0) / validOffsets.length;

  let driftMsPerMin = 0;
  if (validOffsets.length >= 2) {
    const first = validOffsets[0];
    const last = validOffsets[validOffsets.length - 1];
    const dtMin = Math.max(0.1, (last.timeSec - first.timeSec) / 60);
    driftMsPerMin = Math.round(((last.lagSec - first.lagSec) * 1000) / dtMin);
  }

  const sign = medianOffset >= 0 ? '+' : '';
  const durDiff = Math.abs(origDurationSec - dubDurationSec);
  const absOff = Math.abs(medianOffset);
  let statusText =
    absOff < 0.08
      ? `Synced tightly (${sign}${medianOffset.toFixed(2)}s)`
      : `Detected ${sign}${medianOffset.toFixed(2)}s offset (${medianOffset > 0 ? 'dub starts early' : 'dub starts late'})`;
  if (Math.abs(driftMsPerMin) >= 60) {
    statusText += ` · Drift ${driftMsPerMin > 0 ? '+' : ''}${driftMsPerMin} ms/min`;
  }
  if (durDiff > 3) {
    statusText += ` · Length Δ ${durDiff.toFixed(1)}s`;
  }

  return {
    offsetSec: Number(medianOffset.toFixed(3)),
    confidence: Number(Math.max(0, Math.min(1, avgConf)).toFixed(3)),
    origDurationSec: Number(origDurationSec.toFixed(2)),
    dubDurationSec: Number(dubDurationSec.toFixed(2)),
    driftMsPerMin,
    statusText,
  };
}

/**
 * Compute local 3–8 Hz syllabic speech modulation energy on a 25 ms RMS envelope.
 * Human speech syllables strongly pulse between 3–8 Hz, while steady BGM stays flat.
 */
function computeSyllabicModulation(env25: Float32Array, frameMs = 25): Float32Array {
  const n = env25.length;
  const out = new Float32Array(n);
  if (n < 6) return out;
  const halfWin = Math.max(4, Math.round(200 / frameMs)); // ±200ms = ~0.4s window
  for (let i = 0; i < n; i++) {
    const s = Math.max(0, i - halfWin);
    const e = Math.min(n - 1, i + halfWin);
    let mean = 0;
    let cnt = 0;
    for (let k = s; k <= e; k++) {
      mean += env25[k];
      cnt++;
    }
    mean /= Math.max(1, cnt);
    if (mean < EPS) {
      out[i] = 0;
      continue;
    }
    let varSum = 0;
    for (let k = s; k <= e; k++) {
      const d = env25[k] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / Math.max(1, cnt));
    // Coefficient of variation captures syllabic rhythm independently of overall loudness
    out[i] = Math.min(2, std / (mean + 1e-5));
  }
  return out;
}

/**
 * High-Precision Vocal-vs-BGM Missing Voice Detector (Zero False Positives).
 * Uses a ±1.4s alignment tolerance window, strict syllabic modulation verification,
 * and rejects weak vocal drops (< 8.5 dB) unless dub is truly dead silent (<= -38 dB).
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
  const dubVocal = extractVocalBand(stitchedDubMono, sampleRate);
  await yieldToUi();

  const origVocalEnv = computeRmsEnvelope(origVocal, sampleRate, frameMs);
  const dubVocalEnv = computeRmsEnvelope(dubVocal, sampleRate, frameMs);
  const dubFullEnv = computeRmsEnvelope(stitchedDubMono, sampleRate, frameMs);
  const numFrames = Math.min(origVocalEnv.length, dubVocalEnv.length, dubFullEnv.length);
  if (numFrames === 0) return [];

  const origMod = computeSyllabicModulation(origVocalEnv, frameMs);
  const dubMod = computeSyllabicModulation(dubVocalEnv, frameMs);
  await yieldToUi();

  // Compute reference vocal loudness (mean of active speech frames) for local normalization
  let origActiveSum = 0, origActiveCnt = 0;
  let dubActiveSum = 0, dubActiveCnt = 0;
  const refThresh = dbToAmp(-30);
  for (let f = 0; f < numFrames; f++) {
    if (origVocalEnv[f] >= refThresh && origMod[f] >= 0.22) {
      origActiveSum += origVocalEnv[f];
      origActiveCnt++;
    }
    if (dubVocalEnv[f] >= refThresh && dubMod[f] >= 0.22) {
      dubActiveSum += dubVocalEnv[f];
      dubActiveCnt++;
    }
  }
  const origRefDb = origActiveCnt > 0 ? ampToDb(origActiveSum / origActiveCnt) : -18;
  const dubRefDb = dubActiveCnt > 0 ? ampToDb(dubActiveSum / dubActiveCnt) : -18;
  const globalNormOffsetDb = Math.max(-12, Math.min(12, origRefDb - dubRefDb));

  const clipRanges: Array<[number, number]> = [];
  if (options.alignedClips && options.alignedClips.length > 0) {
    for (const c of options.alignedClips) {
      const ts = Math.max(0, c.trimStartSec || 0);
      const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
      clipRanges.push([c.alignedStartSec, c.alignedStartSec + (te - ts)]);
    }
  }

  const dubSpeechAmpThresh = dbToAmp(-28);
  const dubHasActiveSpeechAt = (k: number): boolean =>
    dubVocalEnv[k] >= dubSpeechAmpThresh && dubMod[k] >= 0.20;

  // Prefix sum of active dub speech frames for O(1) ±1.4s tolerance window check
  const dubSpeechPrefix = new Int32Array(numFrames + 1);
  for (let k = 0; k < numFrames; k++) {
    dubSpeechPrefix[k + 1] = dubSpeechPrefix[k] + (dubHasActiveSpeechAt(k) ? 1 : 0);
  }

  const tolMs = Math.max(1400, Number(options.offsetToleranceMs) || 1400);
  const tolFrames = Math.round(tolMs / frameMs); // ±56 frames at 25ms = ±1.4s
  const minDubSpeechFramesInWindow = Math.max(1, Math.round(150 / frameMs)); // 150ms = 6 frames

  // Flag each 25 ms frame
  const flags = new Uint8Array(numFrames); // 0 = ok, 1 = silent, 2 = bgm_only
  const silenceDbFloor = Math.min(-40, options.silenceFloorDb || -42);
  const bgmActiveAmp = dbToAmp(-34);
  const origVocalMinDb = -24;

  for (let f = 0; f < numFrames; f++) {
    const tSec = f * frameSec;
    const insideClip = clipRanges.length === 0 || clipRanges.some(([s, e]) => tSec >= s + 0.5 && tSec <= e - 0.5);
    if (!insideClip) continue;

    const origVocalDb = ampToDb(origVocalEnv[f]);
    const hasOrigSpeech = origVocalDb >= origVocalMinDb && origMod[f] >= 0.20;
    if (!hasOrigSpeech) continue;

    // Skip if dub has >= 150 ms of active speech anywhere inside ±1.4s window
    const wStart = Math.max(0, f - tolFrames);
    const wEnd = Math.min(numFrames, f + tolFrames + 1);
    if (dubSpeechPrefix[wEnd] - dubSpeechPrefix[wStart] >= minDubSpeechFramesInWindow) {
      continue;
    }

    const dubEnvDb = ampToDb(dubFullEnv[f]);
    const dubVocalDb = ampToDb(dubVocalEnv[f]);
    const dubVocalNormDb = dubVocalDb + globalNormOffsetDb;
    const vocalDropDb = origVocalDb - dubVocalNormDb;

    if (dubEnvDb <= silenceDbFloor) {
      flags[f] = 1; // dead silent
    } else if (
      dubFullEnv[f] >= bgmActiveAmp &&
      vocalDropDb >= 9.0 &&
      dubMod[f] < Math.min(0.22, origMod[f] * 0.55)
    ) {
      flags[f] = 2; // BGM playing without human voice
    }
    if (f % 6000 === 0) await yieldToUi();
  }

  // Merge nearby flagged frames within 0.25s ONLY when there is zero active dub speech in the gap
  const mergeGapFrames = Math.round(0.25 / frameSec);
  const effectiveMinGapSec = Math.max(1.5, options.minGapSec || 1.5);
  const minSpanFrames = Math.max(12, Math.round(effectiveMinGapSec / frameSec));

  const rawSpans: Array<{ startF: number; endF: number }> = [];
  let inSpan = false;
  let sF = 0;
  let lastFlagF = 0;

  for (let f = 0; f < numFrames; f++) {
    if (flags[f] > 0) {
      if (!inSpan) {
        inSpan = true;
        sF = f;
      } else {
        const gapHasDubSpeech = dubSpeechPrefix[f] - dubSpeechPrefix[lastFlagF + 1] > 0;
        if (gapHasDubSpeech) {
          if (lastFlagF - sF + 1 >= minSpanFrames) {
            rawSpans.push({ startF: sF, endF: lastFlagF + 1 });
          }
          sF = f;
        }
      }
      lastFlagF = f;
    } else if (inSpan && f - lastFlagF > mergeGapFrames) {
      if (lastFlagF - sF + 1 >= minSpanFrames) {
        rawSpans.push({ startF: sF, endF: lastFlagF + 1 });
      }
      inSpan = false;
    }
  }
  if (inSpan && lastFlagF - sF + 1 >= minSpanFrames) {
    rawSpans.push({ startF: sF, endF: lastFlagF + 1 });
  }

  const results: MissingDialogueGap[] = [];
  for (let i = 0; i < rawSpans.length; i++) {
    const sp = rawSpans[i];
    const startSec = Number((sp.startF * frameSec).toFixed(2));
    const endSec = Number((sp.endF * frameSec).toFixed(2));
    let origPeak = 0;
    let origVocalSum = 0;
    let dubVocalSum = 0;
    let dubFullSum = 0;
    let bgmOnlyCnt = 0;
    let silentCnt = 0;
    const cnt = Math.max(1, sp.endF - sp.startF);

    for (let k = sp.startF; k < sp.endF; k++) {
      if (origVocalEnv[k] > origPeak) origPeak = origVocalEnv[k];
      origVocalSum += origVocalEnv[k];
      dubVocalSum += dubVocalEnv[k];
      dubFullSum += dubFullEnv[k];
      if (flags[k] === 2) bgmOnlyCnt++;
      else if (flags[k] === 1) silentCnt++;
    }

    const origVocalDb = Number(ampToDb(origVocalSum / cnt).toFixed(1));
    const dubVocalDb = Number(ampToDb(dubVocalSum / cnt).toFixed(1));
    const dubAvgDb = Number(ampToDb(dubFullSum / cnt).toFixed(1));
    const vocalDropDb = Number((origVocalDb - (dubVocalDb + globalNormOffsetDb)).toFixed(1));
    const reason: 'bgm_only' | 'silent' = bgmOnlyCnt >= silentCnt ? 'bgm_only' : 'silent';

    // Reject weak drops unless the dub section is genuinely silent
    if (vocalDropDb < 8.5 && !(reason === 'silent' && dubAvgDb <= -38)) {
      continue;
    }

    results.push({
      id: `gap-${results.length + 1}-${Math.round(startSec * 10)}`,
      startSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(2)),
      reason,
      origVocalDb,
      dubVocalDb,
      vocalDropDb,
      origPeakDb: Number(ampToDb(origPeak).toFixed(1)),
      dubAvgDb,
      enabled: false,
      padMs: 80,
    });
  }

  return results;
}

/**
 * Pitch Spike, Crackle & Distortion Detector.
 * Scans 40 ms windows for:
 *  - clipped/distorted peaks (>= 0.96 runs or sudden pops)
 *  - harsh high-pitch/sibilance screech spikes (4.5–9 kHz surge > 9 dB above local vocal avg)
 *  - sudden pitch instability (sharp ZCR jump)
 */
export async function detectAudioPitchAndGlitchZones(
  dubMono: Float32Array,
  dubChannels: Float32Array[] | null,
  sampleRate: number
): Promise<PitchGlitchZone[]> {
  const len = dubMono.length;
  if (len === 0 || sampleRate <= 0) return [];
  const winMs = 40;
  const winSize = Math.max(64, Math.round((sampleRate * winMs) / 1000));
  const numWins = Math.floor(len / winSize);
  if (numWins < 4) return [];

  // Extract vocal (300–3400 Hz) and harsh sibilance/screech (4500–9000 Hz) bands
  const vocalBand = extractBand(dubMono, sampleRate, 300, Math.min(3400, sampleRate * 0.44));
  await yieldToUi();
  const canCheckScreech = sampleRate >= 11000;
  const screechBand = canCheckScreech
    ? extractBand(dubMono, sampleRate, Math.min(4500, sampleRate * 0.40), Math.min(9000, sampleRate * 0.47))
    : new Float32Array(0);
  await yieldToUi();

  const ch0 = dubChannels && dubChannels[0] ? dubChannels[0] : dubMono;
  const chRateRatio = ch0.length / Math.max(1, len);

  const vocalRms = new Float32Array(numWins);
  const screechRms = new Float32Array(numWins);
  const peakArr = new Float32Array(numWins);
  const zcrArr = new Float32Array(numWins);
  const clipFlag = new Uint8Array(numWins);
  const screechFlag = new Uint8Array(numWins);
  const pitchFlag = new Uint8Array(numWins);

  for (let w = 0; w < numWins; w++) {
    const start = w * winSize;
    const end = Math.min(len, start + winSize);
    let vSq = 0, sSq = 0, peak = 0, zcr = 0, clipRun = 0, maxClipRun = 0, popHits = 0;
    let prev = dubMono[start];

    for (let i = start; i < end; i++) {
      const x = dubMono[i];
      const ax = Math.abs(x);
      if (ax > peak) peak = ax;
      const v = vocalBand[i];
      vSq += v * v;
      if (canCheckScreech) {
        const s = screechBand[i];
        sSq += s * s;
      }
      if ((x >= 0 && prev < 0) || (x < 0 && prev >= 0)) zcr++;
      if (Math.abs(x - prev) > 0.92 && ax > 0.45) popHits++;
      if (ax >= 0.96) {
        clipRun++;
        if (clipRun > maxClipRun) maxClipRun = clipRun;
      } else {
        clipRun = 0;
      }
      prev = x;
    }

    // Also inspect full-resolution channel for hard clipping when available
    if (ch0 !== dubMono && chRateRatio > 0.9) {
      const cStart = Math.floor(start * chRateRatio);
      const cEnd = Math.min(ch0.length, Math.floor(end * chRateRatio));
      let cRun = 0;
      for (let ci = cStart; ci < cEnd; ci++) {
        const ca = Math.abs(ch0[ci]);
        if (ca > peak) peak = ca;
        if (ca >= 0.96) {
          cRun++;
          if (cRun >= 2) maxClipRun = Math.max(maxClipRun, cRun);
        } else cRun = 0;
      }
    }

    const cnt = Math.max(1, end - start);
    vocalRms[w] = Math.sqrt(vSq / cnt);
    screechRms[w] = canCheckScreech ? Math.sqrt(sSq / cnt) : 0;
    peakArr[w] = peak;
    zcrArr[w] = zcr / cnt;

    if (maxClipRun >= 2 || popHits >= 2) {
      clipFlag[w] = 1;
    }
    if (w % 4000 === 0) await yieldToUi();
  }

  // Local baselines over ±2s window (~50 windows)
  const halfLoc = 25;
  for (let w = 0; w < numWins; w++) {
    const s = Math.max(0, w - halfLoc);
    const e = Math.min(numWins - 1, w + halfLoc);
    let vSum = 0, zSum = 0, cnt = 0;
    for (let k = s; k <= e; k++) {
      if (vocalRms[k] > 0.015) {
        vSum += vocalRms[k];
        zSum += zcrArr[k];
        cnt++;
      }
    }
    if (cnt < 4) continue;
    const localVocalAvgDb = ampToDb(vSum / cnt);
    const localZcrAvg = zSum / cnt;
    const vDb = ampToDb(vocalRms[w]);

    if (canCheckScreech && vocalRms[w] > 0.025) {
      const sDb = ampToDb(screechRms[w]);
      if (sDb - localVocalAvgDb > 9.0 && sDb > -26) {
        screechFlag[w] = 1;
      }
    }
    if (vDb > -28 && zcrArr[w] > Math.max(0.28, localZcrAvg * 2.25)) {
      pitchFlag[w] = 1;
    }
  }

  // Merge adjacent flagged windows of same kind within 0.35s
  const mergeWins = Math.round(350 / winMs);
  const zones: PitchGlitchZone[] = [];

  const collectKind = (arr: Uint8Array, kind: PitchGlitchZone['kind']) => {
    let active = false;
    let sW = 0;
    let lastW = 0;
    const pushZone = (a: number, b: number) => {
      const startSec = Number(((a * winMs) / 1000).toFixed(2));
      const endSec = Number((((b + 1) * winMs) / 1000).toFixed(2));
      const dur = Number((endSec - startSec).toFixed(2));
      if (dur < 0.08) return;
      let maxPeak = 0;
      let maxScreechDelta = 0;
      for (let k = a; k <= b; k++) {
        if (peakArr[k] > maxPeak) maxPeak = peakArr[k];
        const d = ampToDb(screechRms[k]) - ampToDb(Math.max(1e-4, vocalRms[k]));
        if (d > maxScreechDelta) maxScreechDelta = d;
      }
      const peakDb = Number(ampToDb(maxPeak).toFixed(1));
      const severity: PitchGlitchZone['severity'] =
        kind === 'clip'
          ? maxPeak >= 0.99
            ? 'high'
            : 'medium'
          : maxScreechDelta >= 12
          ? 'high'
          : 'medium';
      const suggestedPitch = kind === 'pitch_spike' ? -2 : kind === 'screech' ? -1 : 0;
      const note =
        kind === 'clip'
          ? `Clipped / distortion peak (${peakDb} dB)`
          : kind === 'screech'
          ? `Harsh 4.5–9 kHz spike (+${Math.round(Math.max(9, maxScreechDelta))} dB)`
          : 'Sudden high-pitch instability';
      zones.push({
        id: `pg-${kind}-${zones.length + 1}-${Math.round(startSec * 10)}`,
        startSec,
        endSec,
        durationSec: dur,
        kind,
        severity,
        peakDb,
        screechDeltaDb: kind === 'screech' ? Number(Math.max(9, maxScreechDelta).toFixed(1)) : undefined,
        suggestedPitchSemitones: suggestedPitch,
        pitchSemitones: 0,
        enabled: true,
        note,
      });
    };

    for (let w = 0; w < numWins; w++) {
      if (arr[w]) {
        if (!active) {
          active = true;
          sW = w;
        }
        lastW = w;
      } else if (active && w - lastW > mergeWins) {
        pushZone(sW, lastW);
        active = false;
      }
    }
    if (active) pushZone(sW, lastW);
  };

  collectKind(clipFlag, 'clip');
  collectKind(screechFlag, 'screech');
  collectKind(pitchFlag, 'pitch_spike');

  zones.sort((a, b) => a.startSec - b.startSec);
  return zones.slice(0, 80);
}

/**
 * Smoothly repairs clipped peaks (soft -1 dB limiter), tames harsh 4.5–9 kHz screech spikes,
 * and applies per-region or global pitch adjustment (-6..+6 semitones) with 40 ms crossfades.
 */
export function applyRegionPitchAndGlitchRepair(
  channels: Float32Array[],
  sampleRate: number,
  issueZones: PitchGlitchZone[],
  globalPitchSemitones = 0,
  clipStartSec = 0
): Float32Array[] {
  const activeZones = issueZones.filter((z) => z.enabled);
  const hasGlobalPitch = Math.abs(globalPitchSemitones) >= 0.1;
  if (activeZones.length === 0 && !hasGlobalPitch) return channels;

  const outChannels = channels.map((ch) => new Float32Array(ch));
  const len = outChannels[0]?.length || 0;
  if (len === 0) return outChannels;
  const clipEndSec = clipStartSec + len / sampleRate;
  const softCeil = dbToAmp(-1.0);
  const knee = softCeil * 0.9;
  const head = Math.max(EPS, softCeil - knee);
  const fadeSamples = Math.max(1, Math.round(sampleRate * 0.04)); // 40 ms crossfade

  for (const z of activeZones) {
    if (z.endSec <= clipStartSec || z.startSec >= clipEndSec) continue;
    const sIdx = Math.max(0, Math.floor((z.startSec - clipStartSec) * sampleRate));
    const eIdx = Math.min(len, Math.ceil((z.endSec - clipStartSec) * sampleRate));
    const segLen = eIdx - sIdx;
    if (segLen <= 16) continue;

    for (let chIdx = 0; chIdx < outChannels.length; chIdx++) {
      const data = outChannels[chIdx];
      const origSeg = new Float32Array(data.subarray(sIdx, eIdx));
      const procSeg = new Float32Array(origSeg);

      if (z.kind === 'clip') {
        for (let i = 0; i < segLen; i++) {
          const x = procSeg[i];
          const a = Math.abs(x);
          if (a > knee) {
            procSeg[i] = Math.sign(x) * Math.min(softCeil, knee + head * Math.tanh((a - knee) / head));
          }
          // Smooth sharp single-sample pop impulses
          if (i > 0 && i < segLen - 1) {
            const neighborAvg = (procSeg[i - 1] + procSeg[i + 1]) * 0.5;
            if (Math.abs(procSeg[i] - neighborAvg) > 0.72) {
              procSeg[i] = neighborAvg;
            }
          }
        }
      }

      if (z.kind === 'screech' || z.kind === 'pitch_spike') {
        // Gentle high-shelf attenuation (-7.5 dB above 4.5 kHz) to tame screech/sibilance
        const deHarsh = makeShelfOrPeakBiquad('highshelf', sampleRate, Math.min(4500, sampleRate * 0.42), -7.5);
        for (let i = 0; i < segLen; i++) {
          const [y] = stepStereoBiquad(deHarsh, procSeg[i], 0);
          procSeg[i] = y;
        }
      }

      const effPitchSt = Math.max(-6, Math.min(6, (z.pitchSemitones || 0)));
      if (Math.abs(effPitchSt) >= 0.1) {
        const ratio = Math.pow(2, effPitchSt / 12);
        const pitched = new Float32Array(segLen);
        for (let i = 0; i < segLen; i++) {
          const srcPos = Math.min(segLen - 1.001, Math.max(0, i * ratio));
          const i0 = Math.floor(srcPos);
          const frac = srcPos - i0;
          pitched[i] = procSeg[i0] * (1 - frac) + procSeg[Math.min(segLen - 1, i0 + 1)] * frac;
        }
        procSeg.set(pitched);
      }

      const effFade = Math.min(fadeSamples, Math.floor(segLen / 3));
      for (let i = 0; i < segLen; i++) {
        let w = 1;
        if (i < effFade) w = Math.sin((i / effFade) * Math.PI * 0.5);
        else if (i >= segLen - effFade) w = Math.sin(((segLen - 1 - i) / effFade) * Math.PI * 0.5);
        data[sIdx + i] = origSeg[i] * (1 - w) + procSeg[i] * w;
      }
    }
  }

  if (hasGlobalPitch) {
    const ratio = Math.pow(2, Math.max(-6, Math.min(6, globalPitchSemitones)) / 12);
    for (let chIdx = 0; chIdx < outChannels.length; chIdx++) {
      const src = outChannels[chIdx];
      const dst = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        const pos = Math.min(len - 1.001, Math.max(0, i * ratio));
        const i0 = Math.floor(pos);
        const frac = pos - i0;
        dst[i] = src[i0] * (1 - frac) + src[Math.min(len - 1, i0 + 1)] * frac;
      }
      outChannels[chIdx] = dst;
    }
  }

  return outChannels;
}

/**
 * Computes custom Audio Watermark placement timestamps across the timeline.
 *  - 'interval': startOffsetSec, startOffsetSec + intervalSec, ...
 *  - 'smart_gaps': searches ±25s around each nominal interval on Fan-Dub vocal envelope for quietest pause
 *  - 'manual': returns sorted, clamped manualTimestampsSec
 */
export function computeWatermarkTimestamps(
  config: AudioWatermarkConfig,
  dubMono: Float32Array | null,
  sampleRate: number,
  totalDur: number
): number[] {
  if (!config || totalDur <= 0) return [];
  const wmDur = config.buffer ? config.buffer.duration : 2.5;
  const maxStart = Math.max(0, totalDur - Math.min(wmDur, 1.0));

  if (config.placementMode === 'manual') {
    return Array.from(
      new Set(
        (config.manualTimestampsSec || [])
          .filter((t) => Number.isFinite(t) && t >= 0 && t <= maxStart)
          .map((t) => Number(t.toFixed(2)))
      )
    ).sort((a, b) => a - b);
  }

  const startOffset = Math.max(0, Math.min(maxStart, config.startOffsetSec ?? 60));
  const interval = Math.max(15, config.intervalSec ?? 480);
  const targets: number[] = [];
  for (let t = startOffset; t <= maxStart; t += interval) {
    targets.push(t);
    if (targets.length >= 60) break;
  }

  if (config.placementMode === 'interval' || !dubMono || dubMono.length === 0 || sampleRate <= 0) {
    return targets.map((t) => Number(t.toFixed(2)));
  }

  // 'smart_gaps': search ±25s around each target for quietest 1.2s dialogue pause
  const frameMs = 50;
  const fps = 1000 / frameMs;
  const dubVocal = extractVocalBand(dubMono, sampleRate);
  const env = computeRmsEnvelope(dubVocal, sampleRate, frameMs);
  const pauseFrames = Math.max(4, Math.round(Math.min(Math.max(0.8, wmDur), 2.5) * fps));

  const chosen: number[] = [];
  for (const target of targets) {
    const sF = Math.max(0, Math.floor((target - 25) * fps));
    const eF = Math.min(env.length - pauseFrames, Math.ceil((target + 25) * fps));
    if (eF <= sF) {
      chosen.push(Number(target.toFixed(2)));
      continue;
    }
    let bestF = Math.round(target * fps);
    let bestEnergy = Infinity;
    for (let f = sF; f <= eF; f += 2) {
      let sum = 0;
      for (let k = 0; k < pauseFrames; k++) sum += env[f + k];
      if (sum < bestEnergy) {
        bestEnergy = sum;
        bestF = f;
      }
    }
    const sec = Math.max(0, Math.min(maxStart, bestF / fps));
    chosen.push(Number(sec.toFixed(2)));
  }
  return Array.from(new Set(chosen)).sort((a, b) => a - b);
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

function equalPowerFadeWeight(t: number, startSec: number, endSec: number, fadeSec: number): number {
  if (t <= startSec - fadeSec || t >= endSec + fadeSec) return 0;
  if (t >= startSec && t <= endSec) return 1;
  if (t < startSec) {
    const u = Math.max(0, Math.min(1, (t - (startSec - fadeSec)) / Math.max(EPS, fadeSec)));
    return Math.sin(u * Math.PI * 0.5);
  }
  const u = Math.max(0, Math.min(1, (t - endSec) / Math.max(EPS, fadeSec)));
  return Math.cos(u * Math.PI * 0.5);
}

interface BiquadState {
  b0: number; b1: number; b2: number; a1: number; a2: number;
  x1L: number; x2L: number; y1L: number; y2L: number;
  x1R: number; x2R: number; y1R: number; y2R: number;
}

function makeShelfOrPeakBiquad(
  type: 'lowshelf' | 'peaking' | 'highshelf',
  sampleRate: number,
  freqHz: number,
  gainDb: number,
  q = 1.0
): BiquadState {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * Math.min(freqHz, sampleRate * 0.45)) / sampleRate;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * q);
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

  if (type === 'peaking') {
    b0 = 1 + alpha * A;
    b1 = -2 * cosw0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw0;
    a2 = 1 - alpha / A;
  } else if (type === 'lowshelf') {
    const sqA = Math.sqrt(A);
    const al = (sinw0 / 2) * Math.sqrt((A + 1 / A) * (1 / 0.707 - 1) + 2);
    b0 = A * ((A + 1) - (A - 1) * cosw0 + 2 * sqA * al);
    b1 = 2 * A * ((A - 1) - (A + 1) * cosw0);
    b2 = A * ((A + 1) - (A - 1) * cosw0 - 2 * sqA * al);
    a0 = (A + 1) + (A - 1) * cosw0 + 2 * sqA * al;
    a1 = -2 * ((A - 1) + (A + 1) * cosw0);
    a2 = (A + 1) + (A - 1) * cosw0 - 2 * sqA * al;
  } else {
    const sqA = Math.sqrt(A);
    const al = (sinw0 / 2) * Math.sqrt((A + 1 / A) * (1 / 0.707 - 1) + 2);
    b0 = A * ((A + 1) + (A - 1) * cosw0 + 2 * sqA * al);
    b1 = -2 * A * ((A - 1) + (A + 1) * cosw0);
    b2 = A * ((A + 1) + (A - 1) * cosw0 - 2 * sqA * al);
    a0 = (A + 1) - (A - 1) * cosw0 + 2 * sqA * al;
    a1 = 2 * ((A - 1) - (A + 1) * cosw0);
    a2 = (A + 1) - (A - 1) * cosw0 - 2 * sqA * al;
  }
  return {
    b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0,
    x1L: 0, x2L: 0, y1L: 0, y2L: 0,
    x1R: 0, x2R: 0, y1R: 0, y2R: 0,
  };
}

function stepStereoBiquad(st: BiquadState, inL: number, inR: number): [number, number] {
  const yL = st.b0 * inL + st.b1 * st.x1L + st.b2 * st.x2L - st.a1 * st.y1L - st.a2 * st.y2L;
  st.x2L = st.x1L; st.x1L = inL; st.y2L = st.y1L; st.y1L = yL;
  const yR = st.b0 * inR + st.b1 * st.x1R + st.b2 * st.x2R - st.a1 * st.y1R - st.a2 * st.y2R;
  st.x2R = st.x1R; st.x1R = inR; st.y2R = st.y1R; st.y1R = yR;
  return [yL, yR];
}

function computeAutoLoudnessGain(monoSamples: Float32Array, targetLufsDb = -14): number {
  const rmsDb = computeRmsDb(monoSamples);
  if (!Number.isFinite(rmsDb) || rmsDb < -55) return 1.0;
  // Gentle bounded RMS match around -14 LUFS equivalent
  const deltaDb = Math.max(-9, Math.min(9, (targetLufsDb - 3.5) - rmsDb));
  return dbToAmp(deltaDb * 0.72);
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
  dubGain = 1.0,
  extras?: VoiceStudioMixExtras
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
  const dlgFade = Math.max(0.04, options.crossfadeMs / 1000);
  const gapFade = 0.08; // 80 ms loudness-matched crossfade for missing voice Original cuts
  const songFade = Math.max(0.05, options.songCrossfadeMs / 1000);
  const duckAmp = dbToAmp(-8);
  const duckThresh = dbToAmp(-34);
  let duckEnv = 1.0;

  // Auto-loudness normalization around -14 LUFS across dubbed parts and original patches
  const normOn = options.enableLoudnessNorm !== false;
  const origNormGain = normOn ? computeAutoLoudnessGain(orig.analysisMono, -14) : 1.0;
  const effOrigGain = origGain * origNormGain;

  // Optional 3-Band EQ (Bass 120 Hz, Voice Presence 2.8 kHz, Treble 8 kHz) & soft noise gate
  const bassDb = options.eqBassDb ?? 0;
  const presDb = options.eqPresenceDb ?? 0;
  const trebDb = options.eqTrebleDb ?? 0;
  const eqBass = Math.abs(bassDb) > 0.1 ? makeShelfOrPeakBiquad('lowshelf', sampleRate, 120, bassDb) : null;
  const eqPres = Math.abs(presDb) > 0.1 ? makeShelfOrPeakBiquad('peaking', sampleRate, 2800, presDb, 1.1) : null;
  const eqTreb = Math.abs(trebDb) > 0.1 ? makeShelfOrPeakBiquad('highshelf', sampleRate, 8000, trebDb) : null;
  const gateThresh = dbToAmp(-48);
  let gateEnv = 1.0;

  const pitchZones = !extras?.bypassPitchFix && extras?.pitchIssueZones ? extras.pitchIssueZones : [];
  const globalPitchSt = !extras?.bypassPitchFix ? extras?.globalPitchSemitones ?? 0 : 0;

  const wmCfg = extras?.watermarkConfig;
  const wmActive = Boolean(wmCfg && wmCfg.enabled && wmCfg.buffer);
  const wmBuf = wmActive ? wmCfg!.buffer! : null;
  const wmCh0 = wmBuf ? wmBuf.getChannelData(0) : null;
  const wmCh1 = wmBuf ? (wmBuf.numberOfChannels >= 2 ? wmBuf.getChannelData(1) : wmCh0) : null;
  const wmSr = wmBuf ? wmBuf.sampleRate : sampleRate;
  const wmDur = wmBuf ? wmBuf.duration : 0;
  const wmVol = wmCfg ? Math.max(0, Math.min(2.0, wmCfg.volume)) : 0;
  const wmDuckMult = wmCfg ? 1 - Math.max(0, Math.min(50, wmCfg.duckMainAudioPct)) / 100 : 1;
  const wmFadeSec = wmCfg ? Math.max(0.005, (wmCfg.fadeMs ?? 20) / 1000) : 0.02;
  const wmDuckRamp = 0.06; // 60 ms ramp
  const wmTimes = wmActive ? (extras?.watermarkTimestamps || []) : [];

  const clipMeta = dubClips.map((c) => {
    const ts = Math.max(0, c.trimStartSec || 0);
    const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
    const spd = Math.max(0.5, Math.min(2.0, c.speed ?? 1.0));
    const pitchRatio = Math.pow(2, (c.pitchSemitones ?? 0) / 12);
    const effDur = (te - ts) / spd;
    const clipNorm = normOn ? computeAutoLoudnessGain(c.analysisMono, -14) : 1.0;
    const base0 = options.enableCrackleRepair && c.repairedChannels ? c.repairedChannels[0] : c.buffer.getChannelData(0);
    const base1 =
      options.enableCrackleRepair && c.repairedChannels
        ? c.repairedChannels[1] || base0
        : c.channels >= 2
        ? c.buffer.getChannelData(1)
        : base0;
    const hasOverlappingRepair =
      Math.abs(globalPitchSt) >= 0.1 ||
      pitchZones.some((z) => z.enabled && z.endSec >= c.alignedStartSec && z.startSec <= c.alignedStartSec + effDur);
    let src0 = base0;
    let src1 = base1;
    if (hasOverlappingRepair) {
      const repaired = applyRegionPitchAndGlitchRepair(
        base0 === base1 ? [base0] : [base0, base1],
        c.sampleRate,
        pitchZones,
        globalPitchSt,
        c.alignedStartSec - ts
      );
      src0 = repaired[0];
      src1 = repaired[1] || repaired[0];
    }
    return {
      startSec: c.alignedStartSec,
      endSec: c.alignedStartSec + effDur,
      trimStart: ts,
      sr: c.sampleRate,
      rateMult: spd * pitchRatio,
      gain: clipNorm * (c.gain ?? 1.0) * dubGain,
      fadeIn: Math.max(0, c.fadeInSec ?? 0),
      fadeOut: Math.max(0, c.fadeOutSec ?? 0),
      src0,
      src1,
    };
  });

  const limiterCeil = dbToAmp(-1.0);
  const softLimit = (s: number) => {
    const a = Math.abs(s);
    if (a <= limiterCeil * 0.94) return s;
    return Math.sign(s) * Math.min(limiterCeil, limiterCeil * 0.94 + limiterCeil * 0.06 * Math.tanh((a - limiterCeil * 0.94) / (limiterCeil * 0.06)));
  };

  for (let i = 0; i < numFrames; i++) {
    const t = safeStart + i / sampleRate;
    const oL = sampleClipAtTime(origCh0, origRate, 0, t) * effOrigGain;
    const oR = sampleClipAtTime(origCh1, origRate, 0, t) * effOrigGain;

    if (monitorMode === 'original') {
      outL[i] = oL;
      outR[i] = oR;
      continue;
    }

    let dL = 0, dR = 0, dW = 0;
    for (let k = 0; k < clipMeta.length; k++) {
      const cm = clipMeta[k];
      if (t < cm.startSec - dlgFade || t > cm.endSec + dlgFade) continue;
      let w = equalPowerFadeWeight(t, cm.startSec, cm.endSec, dlgFade);
      if (w <= 0) continue;
      const localT = Math.max(0, t - cm.startSec);
      const remT = Math.max(0, cm.endSec - t);
      if (cm.fadeIn > 0.005 && localT < cm.fadeIn) w *= Math.sin((localT / cm.fadeIn) * Math.PI * 0.5);
      if (cm.fadeOut > 0.005 && remT < cm.fadeOut) w *= Math.sin((remT / cm.fadeOut) * Math.PI * 0.5);
      const sampleOffset = localT * cm.rateMult;
      dL += sampleClipAtTime(cm.src0, cm.sr, cm.trimStart, sampleOffset) * cm.gain * w;
      dR += sampleClipAtTime(cm.src1, cm.sr, cm.trimStart, sampleOffset) * cm.gain * w;
      if (w > dW) dW = w;
    }

    if (options.enableNoiseGate) {
      const peak = Math.max(Math.abs(dL), Math.abs(dR));
      const gTarget = peak > gateThresh ? 1.0 : 0.22;
      gateEnv += (gTarget - gateEnv) * (gTarget > gateEnv ? 0.015 : 0.0012);
      dL *= gateEnv;
      dR *= gateEnv;
    }

    if (monitorMode === 'raw_dub') {
      outL[i] = softLimit(dL);
      outR[i] = softLimit(dR);
      continue;
    }

    // Equal-power blend between original bed and dubbed clips
    const oPow = Math.sqrt(Math.max(0, 1 - dW * dW));
    let mL = oL * oPow + dL;
    let mR = oR * oPow + dR;

    // Loudness-matched missing-voice Original cut (80 ms equal-power crossfade)
    let gapW = 0;
    for (let k = 0; k < activeGaps.length; k++) {
      const g = activeGaps[k];
      const pad = (g.padMs || 0) / 1000;
      const w = equalPowerFadeWeight(t, g.startSec - pad, g.endSec + pad, gapFade);
      if (w > gapW) gapW = w;
    }
    if (gapW > 0) {
      mL = mL * (1 - gapW) + oL * gapW;
      mR = mR * (1 - gapW) + oR * gapW;
    }

    let pureW = 0, duckW = 0;
    for (let k = 0; k < activeSongs.length; k++) {
      const sz = activeSongs[k];
      const w = equalPowerFadeWeight(t, sz.startSec, sz.endSec, songFade);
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

    if (eqBass) [mL, mR] = stepStereoBiquad(eqBass, mL, mR);
    if (eqPres) [mL, mR] = stepStereoBiquad(eqPres, mL, mR);
    if (eqTreb) [mL, mR] = stepStereoBiquad(eqTreb, mL, mR);

    // Custom Audio Watermark mixer with 60 ms main ducking & 20 ms watermark edge fades
    if (wmCh0 && wmCh1 && wmTimes.length > 0 && wmVol > 0) {
      let mainDuck = 1.0;
      let wMixL = 0;
      let wMixR = 0;
      for (let wi = 0; wi < wmTimes.length; wi++) {
        const ws = wmTimes[wi];
        const we = ws + wmDur;
        if (t < ws - wmDuckRamp || t > we + wmDuckRamp) continue;
        const dWeight = getIntervalBlendWeight(t, ws, we, wmDuckRamp);
        const curDuck = 1 - (1 - wmDuckMult) * dWeight;
        if (curDuck < mainDuck) mainDuck = curDuck;
        if (t >= ws && t <= we) {
          const lt = t - ws;
          const rt = we - t;
          let ef = 1.0;
          if (lt < wmFadeSec) ef = lt / wmFadeSec;
          else if (rt < wmFadeSec) ef = rt / wmFadeSec;
          wMixL += sampleClipAtTime(wmCh0, wmSr, 0, lt) * wmVol * ef;
          wMixR += sampleClipAtTime(wmCh1, wmSr, 0, lt) * wmVol * ef;
        }
      }
      mL = mL * mainDuck + wMixL;
      mR = mR * mainDuck + wMixR;
    }

    outL[i] = softLimit(mL);
    outR[i] = softLimit(mR);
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
  onProgress?: VoiceStudioProgressCallback,
  extras?: VoiceStudioMixExtras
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

  const normOn = options.enableLoudnessNorm !== false;
  const origNormGain = normOn ? computeAutoLoudnessGain(orig.analysisMono, -14) : 1.0;
  const origRmsDb = computeRmsDb(orig.analysisMono);
  const baseOrigGain = (exportCfg.origGain ?? 1.0) * origNormGain;
  const baseDubGain = exportCfg.dubGain ?? 1.0;

  const bassDb = options.eqBassDb ?? 0;
  const presDb = options.eqPresenceDb ?? 0;
  const trebDb = options.eqTrebleDb ?? 0;
  const eqBass = Math.abs(bassDb) > 0.1 ? makeShelfOrPeakBiquad('lowshelf', sampleRate, 120, bassDb) : null;
  const eqPres = Math.abs(presDb) > 0.1 ? makeShelfOrPeakBiquad('peaking', sampleRate, 2800, presDb, 1.1) : null;
  const eqTreb = Math.abs(trebDb) > 0.1 ? makeShelfOrPeakBiquad('highshelf', sampleRate, 8000, trebDb) : null;
  const gateThresh = dbToAmp(-48);
  let gateEnv = 1.0;

  const pitchZones = !extras?.bypassPitchFix && extras?.pitchIssueZones ? extras.pitchIssueZones : [];
  const globalPitchSt = !extras?.bypassPitchFix ? extras?.globalPitchSemitones ?? 0 : 0;

  const wmCfg = extras?.watermarkConfig;
  const wmActive = Boolean(wmCfg && wmCfg.enabled && wmCfg.buffer);
  const wmBuf = wmActive ? wmCfg!.buffer! : null;
  const wmCh0 = wmBuf ? wmBuf.getChannelData(0) : null;
  const wmCh1 = wmBuf ? (wmBuf.numberOfChannels >= 2 ? wmBuf.getChannelData(1) : wmCh0) : null;
  const wmSr = wmBuf ? wmBuf.sampleRate : sampleRate;
  const wmDur = wmBuf ? wmBuf.duration : 0;
  const wmVol = wmCfg ? Math.max(0, Math.min(2.0, wmCfg.volume)) : 0;
  const wmDuckMult = wmCfg ? 1 - Math.max(0, Math.min(50, wmCfg.duckMainAudioPct)) / 100 : 1;
  const wmFadeSec = wmCfg ? Math.max(0.005, (wmCfg.fadeMs ?? 20) / 1000) : 0.02;
  const wmDuckRamp = 0.06;
  const wmTimes = wmActive ? (extras?.watermarkTimestamps || []) : [];

  const clipMeta = sortedClips.map((c) => {
    const ts = Math.max(0, c.trimStartSec || 0);
    const te = Math.min(c.durationSec, c.trimEndSec > ts ? c.trimEndSec : c.durationSec);
    const spd = Math.max(0.5, Math.min(2.0, c.speed ?? 1.0));
    const pitchRatio = Math.pow(2, (c.pitchSemitones ?? 0) / 12);
    const effDur = (te - ts) / spd;
    const dubRmsDb = computeRmsDb(c.analysisMono);
    const matchGain = normOn
      ? computeAutoLoudnessGain(c.analysisMono, -14)
      : options.autoGainMatch
      ? dbToAmp(Math.max(-6, Math.min(6, origRmsDb - dubRmsDb)) * 0.55)
      : 1.0;
    const base0 = options.enableCrackleRepair && c.repairedChannels ? c.repairedChannels[0] : c.buffer.getChannelData(0);
    const base1 =
      options.enableCrackleRepair && c.repairedChannels
        ? c.repairedChannels[1] || base0
        : c.channels >= 2
        ? c.buffer.getChannelData(1)
        : base0;
    const hasOverlappingRepair =
      Math.abs(globalPitchSt) >= 0.1 ||
      pitchZones.some((z) => z.enabled && z.endSec >= c.alignedStartSec && z.startSec <= c.alignedStartSec + effDur);
    let src0 = base0;
    let src1 = base1;
    if (hasOverlappingRepair) {
      const repaired = applyRegionPitchAndGlitchRepair(
        base0 === base1 ? [base0] : [base0, base1],
        c.sampleRate,
        pitchZones,
        globalPitchSt,
        c.alignedStartSec - ts
      );
      src0 = repaired[0];
      src1 = repaired[1] || repaired[0];
    }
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

  const dlgFade = Math.max(0.04, options.crossfadeMs / 1000);
  const gapFade = 0.08;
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
          let w = equalPowerFadeWeight(t, cm.startSec, cm.endSec, dlgFade);
          if (w <= 0) continue;
          const localT = Math.max(0, t - cm.startSec);
          const remT = Math.max(0, cm.endSec - t);
          if (cm.fadeIn > 0.005 && localT < cm.fadeIn) w *= Math.sin((localT / cm.fadeIn) * Math.PI * 0.5);
          if (cm.fadeOut > 0.005 && remT < cm.fadeOut) w *= Math.sin((remT / cm.fadeOut) * Math.PI * 0.5);
          const sampleOffset = localT * cm.rateMult;
          const dl = sampleClipAtTime(cm.src0, cm.sr, cm.trimStart, sampleOffset) * cm.gain;
          const dr = numChannels === 2 ? sampleClipAtTime(cm.src1, cm.sr, cm.trimStart, sampleOffset) * cm.gain : dl;
          dL += dl * w;
          dR += dr * w;
          if (w > dW) dW = w;
        }

        if (options.enableNoiseGate) {
          const peak = Math.max(Math.abs(dL), Math.abs(dR));
          const gTarget = peak > gateThresh ? 1.0 : 0.22;
          gateEnv += (gTarget - gateEnv) * (gTarget > gateEnv ? 0.015 : 0.0012);
          dL *= gateEnv;
          dR *= gateEnv;
        }

        const oPow = Math.sqrt(Math.max(0, 1 - dW * dW));
        let mL = oL * oPow + dL;
        let mR = oR * oPow + dR;

        // Loudness-matched missing-voice Original cut (80 ms crossfade)
        let gapW = 0;
        for (let k = 0; k < activeGaps.length; k++) {
          const g = activeGaps[k];
          const pad = (g.padMs || 0) / 1000;
          const w = equalPowerFadeWeight(t, g.startSec - pad, g.endSec + pad, gapFade);
          if (w > gapW) gapW = w;
        }
        if (gapW > 0) {
          mL = mL * (1 - gapW) + oL * gapW;
          mR = mR * (1 - gapW) + oR * gapW;
        }

        let pureW = 0, duckW = 0;
        for (let k = 0; k < activeSongs.length; k++) {
          const sz = activeSongs[k];
          const w = equalPowerFadeWeight(t, sz.startSec, sz.endSec, songFade);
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

        if (eqBass) [mL, mR] = stepStereoBiquad(eqBass, mL, mR);
        if (eqPres) [mL, mR] = stepStereoBiquad(eqPres, mL, mR);
        if (eqTreb) [mL, mR] = stepStereoBiquad(eqTreb, mL, mR);

        // Custom Audio Watermark mixer with 60 ms main ducking & 20 ms watermark edge fades
        if (wmCh0 && wmCh1 && wmTimes.length > 0 && wmVol > 0) {
          let mainDuck = 1.0;
          let wMixL = 0;
          let wMixR = 0;
          for (let wi = 0; wi < wmTimes.length; wi++) {
            const ws = wmTimes[wi];
            const we = ws + wmDur;
            if (t < ws - wmDuckRamp || t > we + wmDuckRamp) continue;
            const dWeight = getIntervalBlendWeight(t, ws, we, wmDuckRamp);
            const curDuck = 1 - (1 - wmDuckMult) * dWeight;
            if (curDuck < mainDuck) mainDuck = curDuck;
            if (t >= ws && t <= we) {
              const lt = t - ws;
              const rt = we - t;
              let ef = 1.0;
              if (lt < wmFadeSec) ef = lt / wmFadeSec;
              else if (rt < wmFadeSec) ef = rt / wmFadeSec;
              wMixL += sampleClipAtTime(wmCh0, wmSr, 0, lt) * wmVol * ef;
              wMixR += sampleClipAtTime(wmCh1, wmSr, 0, lt) * wmVol * ef;
            }
          }
          mL = mL * mainDuck + wMixL;
          mR = mR * mainDuck + wMixR;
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
