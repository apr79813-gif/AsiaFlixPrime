/**
 * AsiaFlix Prime — Voice Studio DSP & Multi-Clip Alignment Engine
 * Pure browser-side Web Audio API + TypedArray DSP engine for Owner Creator Studio.
 * Zero server uploads. Designed to handle 60+ minute episodes smoothly without freezing.
 */

export type VoiceRepairStrength = 'light' | 'balanced' | 'strong';
export type SongPreserveMode = 'pure_original' | 'duck_and_blend';
export type AuditionMode = 'original' | 'raw_dub' | 'fixed';

export interface VoiceStudioMediaTrack {
  id: string;
  name: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  buffer: AudioBuffer;
  /** Lightweight downsampled (16 kHz or lower) mono copy for fast vocal-band analysis */
  analysisMono: Float32Array;
  analysisRate: number;
  /** 800-point normalized peak envelope for 60fps DAW canvas rendering */
  peaks: Float32Array;
}

export interface DubPartClip {
  id: string;
  name: string;
  order: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  buffer: AudioBuffer;
  analysisMono: Float32Array;
  analysisRate: number;
  peaks: Float32Array;
  /** Exact detected start timestamp on the Original Episode timeline (seconds) */
  alignedStartSec: number;
  /** Millisecond offset relative to sequential start or fine-sync drift */
  offsetMs: number;
  /** Optional clip trim boundaries (relative to clip start) */
  trimStartSec: number;
  trimEndSec: number;
  /** Normalized correlation match confidence (0–1) */
  matchConfidence: number;
  /** If true, auto-align leaves this clip's manual placement untouched */
  manualLocked?: boolean;
  /** Cached crackle/balance repair metadata */
  repairedCount?: number;
  clipCount?: number;
  rmsBeforeDb?: number;
  rmsAfterDb?: number;
  repairedBuffer?: Float32Array | null;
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

export interface CrackleRepairEvent {
  id: string;
  timeSec: number;
  clipId: string;
  clipName: string;
  kind: 'crackle' | 'clip';
  peakBefore: number;
  peakAfter: number;
}

export interface VoiceStudioAnalysisOptions {
  silenceFloorDb: number;
  offsetToleranceMs: number;
  minGapSec: number;
  crossfadeMs: number;
  songCrossfadeMs: number;
  autoFillMissing: boolean;
  keepOriginalSongs: boolean;
  defaultSongMode: SongPreserveMode;
  repairStrength: VoiceRepairStrength;
  autoGainMatch: boolean;
  enableCrackleRepair: boolean;
}

export const DEFAULT_VOICE_STUDIO_OPTIONS: VoiceStudioAnalysisOptions = {
  silenceFloorDb: -45,
  offsetToleranceMs: 450,
  minGapSec: 0.8,
  crossfadeMs: 80,
  songCrossfadeMs: 150,
  autoFillMissing: true,
  keepOriginalSongs: true,
  defaultSongMode: 'duck_and_blend',
  repairStrength: 'balanced',
  autoGainMatch: true,
  enableCrackleRepair: true,
};

export type VoiceStudioProgressCallback = (stage: string, percent: number) => void;

const EPS = 1e-8;
const ANALYSIS_TARGET_RATE = 12000; // Clean coverage above 3400 Hz vocal band with ultra-low RAM for 60–90m episodes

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

export function computeWaveformPeaks(channel: Float32Array, bucketCount = 800): Float32Array {
  const safeBuckets = Math.max(32, Math.floor(bucketCount));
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

/**
 * Decodes video/audio file via Web Audio API into AudioBuffer + lightweight analysis mono + 800-pt peaks.
 */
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
  onProgress?.(`Reading ${file.name}...`, 10);
  const arrayBuf = await file.arrayBuffer();
  onProgress?.(`Decoding audio stream from ${file.name}...`, 40);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not available in this browser.');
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

  onProgress?.(`Generating waveform peaks for ${file.name}...`, 78);
  await yieldToUi();

  const chArrays: Float32Array[] = [];
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    chArrays.push(decoded.getChannelData(c));
  }
  const { mono, rate } = mixDownsampleMono(chArrays, decoded.sampleRate, ANALYSIS_TARGET_RATE);
  const peaks = computeWaveformPeaks(mono, 800);

  onProgress?.(`Loaded ${file.name}`, 100);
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

/**
 * 2nd-order Butterworth biquad high-pass filter (in-place).
 */
export function applyBiquadHighPassInPlace(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz = 85,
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
  const a1 = -2 * cosO;
  const a2 = 1 - alpha;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

/**
 * 2nd-order Butterworth biquad low-pass filter (in-place).
 */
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
  const a1 = -2 * cosO;
  const a2 = 1 - alpha;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

/**
 * Subtle high-shelf de-harshness filter around 6.5 kHz.
 */
export function applyHighShelfDeHarshInPlace(
  samples: Float32Array,
  sampleRate: number,
  freqHz = 6500,
  gainDb = -2.5
): void {
  const len = samples.length;
  if (len === 0 || freqHz >= sampleRate * 0.47 || Math.abs(gainDb) < 0.05) return;
  const A = Math.pow(10, gainDb / 40);
  const omega = (2 * Math.PI * freqHz) / sampleRate;
  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const alpha = (sinO / 2) * Math.sqrt(2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;

  const b0 = A * ((A + 1) + (A - 1) * cosO + twoSqrtAAlpha);
  const b1 = -2 * A * ((A - 1) + (A + 1) * cosO);
  const b2 = A * ((A + 1) + (A - 1) * cosO - twoSqrtAAlpha);
  const a0 = (A + 1) - (A - 1) * cosO + twoSqrtAAlpha;
  const a1 = 2 * ((A - 1) - (A + 1) * cosO);
  const a2 = (A + 1) - (A - 1) * cosO - twoSqrtAAlpha;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

/**
 * Returns a vocal-band (300–3400 Hz) copy of samples for dialogue alignment & gap scanning.
 */
export function extractVocalBand(samples: Float32Array, sampleRate: number): Float32Array {
  const copy = new Float32Array(samples);
  applyBiquadHighPassInPlace(copy, sampleRate, 300, 0.707);
  applyBiquadLowPassInPlace(copy, sampleRate, Math.min(3400, sampleRate * 0.45), 0.707);
  return copy;
}

/**
 * Computes RMS amplitude envelope in fixed-ms frames.
 */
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
 * Crackle / Click / Clipping Auto-Repair + Clean Vocal Polish & RMS Balancer.
 * Uses cubic-Hermite interpolation for transient spikes, soft peak de-clipping,
 * 85 Hz HPF, 6.5 kHz de-harsh shelf, and smooth RMS leveler toward -16 dBFS.
 */
export async function repairCrackleAndBalanceVoice(
  input: Float32Array,
  sampleRate: number,
  options: {
    strength: VoiceRepairStrength;
    clipId?: string;
    clipName?: string;
    maxEvents?: number;
    timeOffsetSec?: number;
  }
): Promise<{
  repaired: Float32Array;
  crackleCount: number;
  clipCount: number;
  events: CrackleRepairEvent[];
  rmsBeforeDb: number;
  rmsAfterDb: number;
}> {
  const out = new Float32Array(input);
  const len = out.length;
  const events: CrackleRepairEvent[] = [];
  const maxEvents = options.maxEvents ?? 200;
  const baseTime = options.timeOffsetSec ?? 0;

  if (len < 16) {
    return {
      repaired: out,
      crackleCount: 0,
      clipCount: 0,
      events,
      rmsBeforeDb: -96,
      rmsAfterDb: -96,
    };
  }

  const rmsBeforeDb = computeRmsDb(out);

  const strengthParams =
    options.strength === 'light'
      ? { madMult: 7.5, minJump: 0.42, clipThresh: 0.98, deHarshDb: -1.5, levelMix: 0.35 }
      : options.strength === 'strong'
      ? { madMult: 5.0, minJump: 0.28, clipThresh: 0.94, deHarshDb: -4.0, levelMix: 0.72 }
      : { madMult: 6.0, minJump: 0.35, clipThresh: 0.96, deHarshDb: -2.6, levelMix: 0.55 };

  let crackleCount = 0;
  let clipCount = 0;

  // 1. De-Click & Crackle Transient Smoother (cubic-Hermite interpolation)
  const blockSize = Math.max(256, Math.round(sampleRate * 0.04));
  const yieldStride = Math.max(40, Math.floor(len / blockSize / 12));

  for (let start = 2; start < len - 3; start += blockSize) {
    const end = Math.min(len - 3, start + blockSize);
    // Estimate local median absolute diff using sampled differences
    let sumAbsDiff = 0;
    let diffCount = 0;
    for (let i = start; i < end; i++) {
      const d = Math.abs(out[i] - out[i - 1]);
      sumAbsDiff += d;
      diffCount++;
    }
    const localAvgDiff = Math.max(0.004, sumAbsDiff / Math.max(1, diffCount));
    // Approximate robust local MAD scale (1.25 * mean abs dev ≈ normal sigma, scaled)
    const spikeThresh = Math.max(strengthParams.minJump, localAvgDiff * strengthParams.madMult);

    for (let i = start; i < end; i++) {
      const prev = out[i - 1];
      const curr = out[i];
      const next = out[i + 1];
      const jumpLeft = Math.abs(curr - prev);
      const jumpRight = Math.abs(next - curr);
      const neighborDiff = Math.abs(next - prev);

      // Single or tight spike whose departure far exceeds both local MAD and neighbor slope
      if (jumpLeft > spikeThresh && jumpRight > spikeThresh * 0.7 && neighborDiff < spikeThresh * 0.9) {
        const p0 = out[i - 2];
        const p1 = prev;
        const p2 = next;
        const p3 = out[i + 2];
        // Cubic-Hermite midpoint (t = 0.5)
        const m1 = 0.5 * (p2 - p0);
        const m2 = 0.5 * (p3 - p1);
        const interpolated =
          0.5 * p1 + 0.125 * m1 + 0.5 * p2 - 0.125 * m2;
        const clamped = Math.max(-1, Math.min(1, interpolated));
        if (events.length < maxEvents && (events.length === 0 || baseTime + i / sampleRate - events[events.length - 1].timeSec > 0.25)) {
          events.push({
            id: `crk-${options.clipId || 'clip'}-${i}`,
            timeSec: baseTime + i / sampleRate,
            clipId: options.clipId || 'dub',
            clipName: options.clipName || 'Dub Clip',
            kind: 'crackle',
            peakBefore: Math.abs(curr),
            peakAfter: Math.abs(clamped),
          });
        }
        out[i] = clamped;
        crackleCount++;
      }
    }

    if (Math.floor(start / blockSize) % yieldStride === 0) {
      await yieldToUi();
    }
  }

  // 2. Soft De-Clipper (detect flat-topped peaks >= clipThresh and round them smoothly)
  let inClip = false;
  let clipStart = 0;
  const clipCeiling = strengthParams.clipThresh;
  const targetPeak = dbToAmp(-1.5); // -1.5 dBFS headroom

  for (let i = 0; i < len; i++) {
    const absV = Math.abs(out[i]);
    if (absV >= clipCeiling) {
      if (!inClip) {
        inClip = true;
        clipStart = i;
      }
    } else if (inClip) {
      const clipEnd = i - 1;
      const runLen = clipEnd - clipStart + 1;
      const sign = out[clipStart] >= 0 ? 1 : -1;
      const before = clipStart > 0 ? out[clipStart - 1] : sign * clipCeiling;
      const after = out[i];
      const baseEdge = 0.5 * (before + after);
      const lift = Math.min(0.08, 0.015 * Math.min(runLen, 6));
      for (let k = clipStart; k <= clipEnd; k++) {
        const u = runLen > 1 ? (k - clipStart) / (runLen - 1) : 0.5;
        const arch = Math.sin(u * Math.PI);
        const rawPeak = Math.abs(out[k]);
        out[k] = sign * Math.min(0.985, Math.abs(baseEdge) * 0.15 + rawPeak * 0.85 + arch * lift * 0.4);
      }
      clipCount++;
      if (events.length < maxEvents && (events.length === 0 || baseTime + clipStart / sampleRate - events[events.length - 1].timeSec > 0.35)) {
        events.push({
          id: `clp-${options.clipId || 'clip'}-${clipStart}`,
          timeSec: baseTime + clipStart / sampleRate,
          clipId: options.clipId || 'dub',
          clipName: options.clipName || 'Dub Clip',
          kind: 'clip',
          peakBefore: 1.0,
          peakAfter: Math.abs(out[Math.floor((clipStart + clipEnd) / 2)]),
        });
      }
      inClip = false;
    }
  }

  // Pull peak down gently if exceeding -1.5 dBFS
  let peakMax = 0;
  for (let i = 0; i < len; i++) {
    const v = Math.abs(out[i]);
    if (v > peakMax) peakMax = v;
  }
  if (peakMax > targetPeak) {
    const scale = targetPeak / peakMax;
    for (let i = 0; i < len; i++) out[i] *= scale;
  }

  await yieldToUi();

  // 3. Clean Vocal Polish: 85 Hz HPF + 6.5 kHz De-Harshness Shelf
  applyBiquadHighPassInPlace(out, sampleRate, 85, 0.707);
  applyHighShelfDeHarshInPlace(out, sampleRate, 6500, strengthParams.deHarshDb);

  // 4. Smooth RMS Vocal Leveler toward -16 dBFS (consistent volume across Parts 1, 2, 3)
  const targetRms = dbToAmp(-16);
  const winSize = Math.max(1, Math.round(sampleRate * 0.2)); // 200 ms RMS window
  let smoothGain = 1.0;
  const maxGain = dbToAmp(10);
  const minGain = dbToAmp(-10);

  for (let start = 0; start < len; start += winSize) {
    const end = Math.min(len, start + winSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) sumSq += out[i] * out[i];
    const winRms = Math.sqrt(sumSq / Math.max(1, end - start));
    // Only level active speech (ignore silent room tone below -44 dBFS)
    let desiredGain = 1.0;
    if (winRms > dbToAmp(-44)) {
      const rawRatio = targetRms / winRms;
      const blended = Math.pow(rawRatio, strengthParams.levelMix);
      desiredGain = Math.max(minGain, Math.min(maxGain, blended));
    }
    const step = (desiredGain - smoothGain) / Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      smoothGain += step;
      const s = out[i] * smoothGain;
      // Soft knee guard against overs
      out[i] = Math.abs(s) > 0.92 ? Math.sign(s) * (0.92 + 0.08 * Math.tanh((Math.abs(s) - 0.92) / 0.08)) : s;
    }
  }

  const rmsAfterDb = computeRmsDb(out);
  return {
    repaired: out,
    crackleCount,
    clipCount,
    events,
    rmsBeforeDb,
    rmsAfterDb,
  };
}

/**
 * Pure normalized cross-correlation alignment on vocal-band RMS envelopes.
 * Finds exact start position (seconds) of each dubbed clip inside the Original Episode.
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
  if (origLen === 0 || dubLen === 0) {
    return { alignedStartSec: Math.max(0, searchStartSec), confidence: 0 };
  }

  // Pick a high-activity 60s probe window (or full clip if shorter) for blazing fast accurate lock
  const probeFrames = Math.min(dubLen, Math.max(40, Math.round(60 * fps)));
  let bestProbeStart = 0;
  let bestProbeEnergy = -1;
  if (dubLen > probeFrames) {
    let running = 0;
    for (let i = 0; i < probeFrames; i++) running += dubEnv[i];
    bestProbeEnergy = running;
    const step = Math.max(1, Math.round(5 * fps));
    for (let i = step; i + probeFrames <= dubLen; i += step) {
      let e = 0;
      for (let k = i; k < i + probeFrames; k++) e += dubEnv[k];
      if (e > bestProbeEnergy) {
        bestProbeEnergy = e;
        bestProbeStart = i;
      }
    }
  }

  const probe = dubEnv.subarray(bestProbeStart, bestProbeStart + probeFrames);
  let probeMean = 0;
  for (let i = 0; i < probe.length; i++) probeMean += probe[i];
  probeMean /= probe.length;

  let probeNormSq = 0;
  const probeCentered = new Float32Array(probe.length);
  for (let i = 0; i < probe.length; i++) {
    const c = probe[i] - probeMean;
    probeCentered[i] = c;
    probeNormSq += c * c;
  }
  const probeNorm = Math.sqrt(probeNormSq);
  if (probeNorm < EPS) {
    return { alignedStartSec: Math.max(0, searchStartSec), confidence: 0 };
  }

  const minLag = Math.max(0, Math.floor((searchStartSec + bestProbeStart / fps) * fps));
  const maxLagRaw = Math.min(
    origLen - probe.length,
    Math.ceil((searchEndSec + bestProbeStart / fps) * fps)
  );
  const maxLag = Math.max(minLag, maxLagRaw);

  // Coarse pass (step 4 frames = 200 ms)
  const coarseStep = origLen > 8000 ? 4 : 2;
  let bestLag = minLag;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag += coarseStep) {
    let meanO = 0;
    for (let i = 0; i < probe.length; i++) meanO += origEnv[lag + i];
    meanO /= probe.length;
    let dot = 0;
    let normO = 0;
    for (let i = 0; i < probe.length; i++) {
      const vo = origEnv[lag + i] - meanO;
      dot += vo * probeCentered[i];
      normO += vo * vo;
    }
    const denom = Math.sqrt(normO) * probeNorm;
    const score = denom > EPS ? dot / denom : -1;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
    if ((lag - minLag) % 800 === 0) {
      await yieldToUi();
    }
  }

  // Fine pass (±coarseStep frames, step 1 frame)
  const fineStart = Math.max(minLag, bestLag - coarseStep * 2);
  const fineEnd = Math.min(maxLag, bestLag + coarseStep * 2);
  for (let lag = fineStart; lag <= fineEnd; lag++) {
    let meanO = 0;
    for (let i = 0; i < probe.length; i++) meanO += origEnv[lag + i];
    meanO /= probe.length;
    let dot = 0;
    let normO = 0;
    for (let i = 0; i < probe.length; i++) {
      const vo = origEnv[lag + i] - meanO;
      dot += vo * probeCentered[i];
      normO += vo * vo;
    }
    const denom = Math.sqrt(normO) * probeNorm;
    const score = denom > EPS ? dot / denom : -1;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  const alignedStartSec = Math.max(0, (bestLag - bestProbeStart) / fps);
  return {
    alignedStartSec,
    confidence: Math.max(0, Math.min(1, bestScore)),
  };
}

/**
 * Aligns 1 or multiple Fan-Dubbed Part Clips sequentially onto the Full Original Episode timeline.
 * Uses coarse-to-fine 50 ms RMS cross-correlation followed by a fine 10 ms refinement pass.
 */
export async function autoAlignDubClipsToOriginal(
  origMono: Float32Array,
  origRate: number,
  dubClips: DubPartClip[],
  onProgress?: VoiceStudioProgressCallback
): Promise<DubPartClip[]> {
  if (dubClips.length === 0) return [];
  const origDur = origMono.length / origRate;
  onProgress?.('Extracting vocal-band envelope from Original Episode...', 5);
  const origVocal = extractVocalBand(origMono, origRate);
  const origEnv50 = computeRmsEnvelope(origVocal, origRate, 50);
  await yieldToUi();

  const sorted = [...dubClips].sort((a, b) => a.order - b.order);
  const results: DubPartClip[] = [];
  let cursorSec = 0;

  for (let idx = 0; idx < sorted.length; idx++) {
    const clip = sorted[idx];
    const pctBase = 10 + Math.round((idx / sorted.length) * 85);
    onProgress?.(`Aligning Part ${idx + 1}/${sorted.length} (${clip.name})...`, pctBase);

    if (clip.manualLocked) {
      results.push(clip);
      cursorSec = Math.max(cursorSec, clip.alignedStartSec + (clip.trimEndSec - clip.trimStartSec) * 0.92);
      continue;
    }

    const trimStart = Math.max(0, clip.trimStartSec || 0);
    const trimEnd = Math.min(clip.durationSec, clip.trimEndSec > trimStart ? clip.trimEndSec : clip.durationSec);
    const startIdx = Math.floor(trimStart * clip.analysisRate);
    const endIdx = Math.min(clip.analysisMono.length, Math.floor(trimEnd * clip.analysisRate));
    const clipSlice = clip.analysisMono.subarray(startIdx, endIdx);
    const clipVocal = extractVocalBand(clipSlice, clip.analysisRate);
    const dubEnv50 = computeRmsEnvelope(clipVocal, clip.analysisRate, 50);

    // Search window sequentially across original timeline (allow slight overlap or trimmed intro)
    const searchStart = Math.max(0, cursorSec - 4);
    const maxPossibleStart = Math.max(searchStart, origDur - Math.min(clip.durationSec * 0.5, origDur));
    const searchEnd = Math.min(origDur, idx === 0 ? Math.min(origDur, Math.max(600, origDur - clip.durationSec + 60)) : maxPossibleStart);

    const coarse = await alignSingleEnvelopeToOriginal(origEnv50, dubEnv50, 50, searchStart, searchEnd);

    // Fine 10 ms refinement pass around the detected start
    let fineStartSec = coarse.alignedStartSec;
    let fineConf = coarse.confidence;
    const fineWinStart = Math.max(0, coarse.alignedStartSec - 0.6);
    const fineWinEnd = Math.min(origDur, coarse.alignedStartSec + 0.6);
    const origSliceStart = Math.floor(fineWinStart * origRate);
    const fineDur = Math.min(origDur - fineWinStart, Math.min(20, trimEnd - trimStart) + 1.2);
    const origSliceEnd = Math.min(origVocal.length, origSliceStart + Math.floor(fineDur * origRate));
    const dubFineSamples = Math.min(clipVocal.length, Math.floor(Math.min(20, trimEnd - trimStart) * clip.analysisRate));

    if (origSliceEnd - origSliceStart > dubFineSamples && dubFineSamples > clip.analysisRate * 2) {
      const origEnv10 = computeRmsEnvelope(origVocal.subarray(origSliceStart, origSliceEnd), origRate, 10);
      const dubEnv10 = computeRmsEnvelope(clipVocal.subarray(0, dubFineSamples), clip.analysisRate, 10);
      const fine = await alignSingleEnvelopeToOriginal(origEnv10, dubEnv10, 10, 0, Math.max(0.2, fineWinEnd - fineWinStart));
      if (fine.confidence >= coarse.confidence * 0.85) {
        fineStartSec = fineWinStart + fine.alignedStartSec;
        fineConf = Math.max(coarse.confidence, fine.confidence);
      }
    }

    const offsetMs = Math.round((fineStartSec - cursorSec) * 1000);
    results.push({
      ...clip,
      alignedStartSec: Math.max(0, Number(fineStartSec.toFixed(3))),
      offsetMs: idx === 0 ? Math.round(fineStartSec * 1000) : offsetMs,
      matchConfidence: Number(fineConf.toFixed(3)),
    });
    cursorSec = fineStartSec + (trimEnd - trimStart);
    await yieldToUi();
  }

  onProgress?.('All clips aligned to Original Episode timeline!', 100);
  return results;
}

/**
 * Builds a stitched mono Float32Array at analysis sample rate for fast Missing Dialogue & Song detection.
 */
export function buildStitchedDubAnalysisMono(
  origLength: number,
  origRate: number,
  clips: DubPartClip[],
  crossfadeMs = 80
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
 * Missing Dialogue Auto-Detector.
 * 25 ms frames, Original 300–3400 Hz vocal bandpass vs Fan-Dubbed dead-silence floor (-45 dB default),
 * with ±450 ms clip-join tolerance and 0.8s minimum gap duration.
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

  const silenceAmp = dbToAmp(options.silenceFloorDb);
  // Original must have genuine speech above floor (+14 dB over silence floor, clamped safely)
  const origSpeechAmp = dbToAmp(Math.max(-34, options.silenceFloorDb + 14));
  const tolFrames = Math.max(1, Math.round(options.offsetToleranceMs / frameMs));
  const minGapFrames = Math.max(4, Math.ceil(options.minGapSec / frameSec));

  // Track clip-join seams so small handoff gaps aren't falsely flagged
  const seamIntervals: Array<[number, number]> = [];
  if (options.alignedClips && options.alignedClips.length > 0) {
    const sorted = [...options.alignedClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    for (const c of sorted) {
      const s = c.alignedStartSec;
      const e = c.alignedStartSec + Math.max(0, (c.trimEndSec || c.durationSec) - (c.trimStartSec || 0));
      seamIntervals.push([Math.max(0, s - options.offsetToleranceMs / 1000), s + options.offsetToleranceMs / 1000]);
      seamIntervals.push([Math.max(0, e - options.offsetToleranceMs / 1000), e + options.offsetToleranceMs / 1000]);
    }
  }

  const rawGaps: MissingDialogueGap[] = [];
  let inGap = false;
  let gapStart = 0;

  for (let f = 0; f < numFrames; f++) {
    const origActive = origEnv[f] >= origSpeechAmp;
    // Check tolerance window around frame f on dub track
    let dubHasSoundNearby = false;
    const wStart = Math.max(0, f - tolFrames);
    const wEnd = Math.min(numFrames - 1, f + tolFrames);
    for (let k = wStart; k <= wEnd; k++) {
      if (dubEnv[k] > silenceAmp) {
        dubHasSoundNearby = true;
        break;
      }
    }

    const isMissingFrame = origActive && !dubHasSoundNearby;
    if (isMissingFrame && !inGap) {
      inGap = true;
      gapStart = f;
    } else if (!isMissingFrame && inGap) {
      const gapLen = f - gapStart;
      if (gapLen >= minGapFrames) {
        const startSec = Number((gapStart * frameSec).toFixed(2));
        const endSec = Number((f * frameSec).toFixed(2));
        const centerSec = 0.5 * (startSec + endSec);
        const isTinySeam =
          endSec - startSec < 1.3 &&
          seamIntervals.some(([ss, se]) => centerSec >= ss && centerSec <= se);
        if (!isTinySeam) {
          let origPeak = 0;
          let dubSum = 0;
          for (let k = gapStart; k < f; k++) {
            if (origEnv[k] > origPeak) origPeak = origEnv[k];
            dubSum += dubEnv[k];
          }
          rawGaps.push({
            id: `gap-${rawGaps.length + 1}-${Math.round(startSec * 10)}`,
            startSec,
            endSec,
            durationSec: Number((endSec - startSec).toFixed(2)),
            origPeakDb: Number(ampToDb(origPeak).toFixed(1)),
            dubAvgDb: Number(ampToDb(dubSum / gapLen).toFixed(1)),
            enabled: true,
            padMs: 80,
          });
        }
      }
      inGap = false;
    }
    if (f % 4000 === 0) await yieldToUi();
  }

  // Merge adjacent gaps separated by < 0.6s
  const merged: MissingDialogueGap[] = [];
  for (const g of rawGaps) {
    const prev = merged[merged.length - 1];
    if (prev && g.startSec - prev.endSec < 0.6) {
      prev.endSec = g.endSec;
      prev.durationSec = Number((prev.endSec - prev.startSec).toFixed(2));
      prev.origPeakDb = Math.max(prev.origPeakDb, g.origPeakDb);
    } else {
      merged.push(g);
    }
  }
  return merged;
}

/**
 * Original Song / OST Auto-Detector.
 * Detects sustained broadband + steady harmonic-tonal musical passages (>= 4s without speech silences),
 * plus automatic Opening/Ending theme zones uncovered by dub clips.
 */
export async function detectOriginalSongZones(
  origMono: Float32Array,
  sampleRate: number,
  options: {
    defaultSongMode: SongPreserveMode;
    alignedClips?: DubPartClip[];
    minSongSec?: number;
  }
): Promise<OriginalSongZone[]> {
  const frameMs = 100;
  const frameSec = frameMs / 1000;
  const minSongFrames = Math.ceil((options.minSongSec ?? 4.0) / frameSec);
  const frameSize = Math.max(64, Math.round((sampleRate * frameMs) / 1000));
  const totalFrames = Math.floor(origMono.length / frameSize);
  const durSec = origMono.length / sampleRate;
  const zones: OriginalSongZone[] = [];

  // Automatic uncovered Opening / Ending zones (when creator trimmed intro/outro)
  if (options.alignedClips && options.alignedClips.length > 0) {
    const sorted = [...options.alignedClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
    const firstStart = sorted[0].alignedStartSec;
    if (firstStart >= 3.0) {
      zones.push({
        id: `song-intro`,
        startSec: 0,
        endSec: Number(firstStart.toFixed(2)),
        durationSec: Number(firstStart.toFixed(2)),
        label: 'Opening / Intro OST (Uncovered)',
        mode: 'pure_original',
        enabled: true,
        confidence: 0.96,
      });
    }
    const lastClip = sorted[sorted.length - 1];
    const lastEnd = lastClip.alignedStartSec + Math.max(0, (lastClip.trimEndSec || lastClip.durationSec) - (lastClip.trimStartSec || 0));
    if (durSec - lastEnd >= 3.0) {
      zones.push({
        id: `song-outro`,
        startSec: Number(lastEnd.toFixed(2)),
        endSec: Number(durSec.toFixed(2)),
        durationSec: Number((durSec - lastEnd).toFixed(2)),
        label: 'Ending / Outro OST (Uncovered)',
        mode: 'pure_original',
        enabled: true,
        confidence: 0.96,
      });
    }
  }

  // Sustained steady music detection: broadband energy with low crest & continuous zero-crossing regularity
  const isMusicFrame = new Uint8Array(totalFrames);
  const activeRmsFloor = dbToAmp(-30);
  const subEnergy = computeRmsEnvelope(origMono, sampleRate, frameMs);

  // Rolling ZCR & energy steadiness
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
    if (f % 1500 === 0) await yieldToUi();
  }

  for (let f = 2; f < totalFrames - 2; f++) {
    const rms = subEnergy[f];
    if (rms < activeRmsFloor) continue;
    // Steady energy over 0.5s window (speech pauses drop sharply; songs stay sustained)
    let minLocal = rms;
    let maxLocal = rms;
    for (let k = f - 2; k <= f + 2; k++) {
      if (subEnergy[k] < minLocal) minLocal = subEnergy[k];
      if (subEnergy[k] > maxLocal) maxLocal = subEnergy[k];
    }
    const steadiness = maxLocal > EPS ? minLocal / maxLocal : 0;
    // Harmonic-broadband ZCR band typical of mixed instruments + singing
    const zcrOk = zcrArr[f] > 0.04 && zcrArr[f] < 0.36;
    if (steadiness >= 0.42 && zcrOk) {
      isMusicFrame[f] = 1;
    }
  }

  let runStart = -1;
  let silenceGrace = 0;
  for (let f = 0; f < totalFrames; f++) {
    if (isMusicFrame[f]) {
      if (runStart < 0) runStart = f;
      silenceGrace = 0;
    } else if (runStart >= 0) {
      silenceGrace++;
      if (silenceGrace > 6) {
        const endF = f - silenceGrace;
        const lenF = endF - runStart;
        if (lenF >= minSongFrames) {
          const startSec = Number((runStart * frameSec).toFixed(2));
          const endSec = Number((endF * frameSec).toFixed(2));
          const overlapsExisting = zones.some(
            (z) => startSec < z.endSec + 1.5 && endSec > z.startSec - 1.5
          );
          if (!overlapsExisting) {
            zones.push({
              id: `song-auto-${zones.length + 1}-${Math.round(startSec)}`,
              startSec,
              endSec,
              durationSec: Number((endSec - startSec).toFixed(2)),
              label: `Detected OST / Song #${zones.filter((z) => !z.id.includes('intro') && !z.id.includes('outro')).length + 1}`,
              mode: options.defaultSongMode,
              enabled: true,
              confidence: Number(Math.min(0.95, 0.55 + (lenF / (minSongFrames * 4)) * 0.35).toFixed(2)),
            });
          }
        }
        runStart = -1;
        silenceGrace = 0;
      }
    }
  }

  return zones.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Helper to fetch a sample from a DubPartClip (mono or channel) with safe linear resampling.
 */
function sampleClipAtTime(
  clipBuffer: Float32Array,
  clipRate: number,
  clipTrimStartSec: number,
  timeInClipSec: number
): number {
  const pos = (clipTrimStartSec + timeInClipSec) * clipRate;
  if (pos < 0 || pos >= clipBuffer.length - 1) return 0;
  const i0 = Math.floor(pos);
  const frac = pos - i0;
  return clipBuffer[i0] * (1 - frac) + clipBuffer[i0 + 1] * frac;
}

/**
 * Computes a cosine equal-power blend weight for an interval [startSec, endSec] with fadeSec edges.
 */
export function getIntervalBlendWeight(
  t: number,
  startSec: number,
  endSec: number,
  fadeSec: number
): number {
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
 * Builds a single-zone instant preview AudioBuffer (Original / Raw Dub / Master Fixed).
 */
export async function buildZonePreviewBuffer(
  orig: VoiceStudioMediaTrack,
  dubClips: DubPartClip[],
  rangeStartSec: number,
  rangeEndSec: number,
  mode: AuditionMode,
  options: VoiceStudioAnalysisOptions,
  songModeOverride?: SongPreserveMode
): Promise<AudioBuffer> {
  const sampleRate = Math.min(44100, orig.sampleRate);
  const safeStart = Math.max(0, rangeStartSec);
  const safeEnd = Math.min(orig.durationSec, Math.max(safeStart + 0.5, rangeEndSec));
  const duration = Math.min(45, safeEnd - safeStart); // cap audition at 45s for instant playback
  const frameCount = Math.max(1, Math.floor(duration * sampleRate));

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate });
  const outBuf = ctx.createBuffer(1, frameCount, sampleRate);
  const out = outBuf.getChannelData(0);
  await ctx.close().catch(() => {});

  const origCh0 = orig.buffer.getChannelData(0);
  const origRate = orig.sampleRate;
  const sortedClips = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);

  const dubRaw = new Float32Array(frameCount);
  let hasDubInRange = false;
  for (let i = 0; i < frameCount; i++) {
    const t = safeStart + i / sampleRate;
    const origSample = sampleClipAtTime(origCh0, origRate, 0, t);
    if (mode === 'original') {
      out[i] = origSample;
      continue;
    }

    let dubVal = 0;
    for (const clip of sortedClips) {
      const cStart = clip.alignedStartSec;
      const cTrimS = Math.max(0, clip.trimStartSec || 0);
      const cTrimE = Math.min(clip.durationSec, clip.trimEndSec > cTrimS ? clip.trimEndSec : clip.durationSec);
      const cEnd = cStart + (cTrimE - cTrimS);
      if (t >= cStart && t <= cEnd) {
        const src =
          mode === 'fixed' && clip.repairedBuffer
            ? clip.repairedBuffer
            : clip.buffer.getChannelData(0);
        dubVal = sampleClipAtTime(src, clip.sampleRate, cTrimS, t - cStart);
        hasDubInRange = true;
        break;
      }
    }
    dubRaw[i] = dubVal;
    if (mode === 'raw_dub') {
      out[i] = dubVal;
    } else {
      const effMode = songModeOverride;
      if (effMode === 'pure_original') {
        out[i] = origSample;
      } else if (effMode === 'duck_and_blend') {
        // Keep original song/BGM underneath, ducked by -8 dB when dub voice speaks
        const dubActive = Math.abs(dubVal) > dbToAmp(-34);
        const duckGain = dubActive ? dbToAmp(-8) : 1.0;
        const mixed = origSample * duckGain + dubVal * 0.92;
        out[i] = Math.max(-0.98, Math.min(0.98, mixed));
      } else {
        out[i] = hasDubInRange ? origSample : dubVal;
        if (!hasDubInRange) out[i] = origSample;
        else out[i] = origSample;
      }
    }
  }

  // Smooth soft limiter on preview
  if (mode === 'fixed' && songModeOverride === 'duck_and_blend') {
    for (let i = 0; i < frameCount; i++) {
      const v = out[i];
      if (Math.abs(v) > 0.9) out[i] = Math.sign(v) * (0.9 + 0.08 * Math.tanh((Math.abs(v) - 0.9) / 0.08));
    }
  }

  if (options.enableCrackleRepair && mode === 'fixed' && !songModeOverride) {
    // Missing dialogue fixed preview is pure original with smooth fades
    const fade = Math.min(Math.floor(frameCount / 6), Math.round((options.crossfadeMs / 1000) * sampleRate));
    for (let i = 0; i < fade; i++) {
      const w = 0.5 * (1 - Math.cos((Math.PI * i) / fade));
      out[i] = dubRaw[i] * (1 - w) + out[i] * w;
      const ri = frameCount - 1 - i;
      out[ri] = dubRaw[ri] * (1 - w) + out[ri] * w;
    }
  }

  return outBuf;
}

/**
 * Writes standard 44-byte RIFF/WAVE header for 16-bit PCM.
 */
function buildWavHeader(dataByteLength: number, sampleRate: number, numChannels: number): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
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
 * Non-blocking chunked Master Episode Renderer (.WAV 16-bit PCM).
 * Matches exact Original Episode duration & timing, preserves Original Songs (pure or -8 dB ducked blend),
 * fills Missing Dialogues, applies Crackle Repair + Auto-Gain volume match + Cosine Equal-Power Crossfades
 * + final soft true-peak limiter (-1.0 dB).
 */
export async function renderMasterEpisodeWav(
  orig: VoiceStudioMediaTrack,
  dubClips: DubPartClip[],
  missingGaps: MissingDialogueGap[],
  songZones: OriginalSongZone[],
  options: VoiceStudioAnalysisOptions,
  onProgress?: VoiceStudioProgressCallback
): Promise<{
  blob: Blob;
  url: string;
  durationSec: number;
  sizeMB: number;
  sampleRate: number;
  channels: number;
}> {
  const sampleRate = orig.sampleRate > 48000 ? 48000 : orig.sampleRate;
  const numChannels = Math.min(2, Math.max(1, orig.channels));
  const totalFrames = Math.max(1, Math.floor(orig.durationSec * sampleRate));

  const sortedClips = [...dubClips].sort((a, b) => a.alignedStartSec - b.alignedStartSec);
  const activeGaps = options.autoFillMissing ? missingGaps.filter((g) => g.enabled) : [];
  const activeSongs = options.keepOriginalSongs ? songZones.filter((z) => z.enabled) : [];

  // Optional auto-gain matching against original speech RMS
  const origRmsDb = computeRmsDb(orig.analysisMono);
  const clipGains: Record<string, number> = {};
  for (const clip of sortedClips) {
    if (options.autoGainMatch) {
      const dubRmsDb = computeRmsDb(clip.repairedBuffer || clip.analysisMono);
      const diffDb = Math.max(-8, Math.min(8, origRmsDb - dubRmsDb));
      clipGains[clip.id] = dbToAmp(diffDb * 0.65);
    } else {
      clipGains[clip.id] = 1.0;
    }
  }

  // Ensure WAV data written in chunks so 60+ minute episodes never double-allocate memory
  const chunkFrames = Math.min(sampleRate * 4, 192000);
  const totalDataBytes = totalFrames * numChannels * 2;
  const blobParts: BlobPart[] = [buildWavHeader(totalDataBytes, sampleRate, numChannels) as BlobPart];

  const origCh0 = orig.buffer.getChannelData(0);
  const origCh1 = orig.channels >= 2 ? orig.buffer.getChannelData(1) : origCh0;
  const origRate = orig.sampleRate;

  const dlgFadeSec = Math.max(0.02, options.crossfadeMs / 1000);
  const songFadeSec = Math.max(0.05, options.songCrossfadeMs / 1000);
  const duckAmp = dbToAmp(-8);
  const duckThresh = dbToAmp(-34);
  const limiterCeil = dbToAmp(-1.0); // -1.0 dB true-peak ceiling
  let duckEnvelope = 1.0;

  // Clip metadata precomputed for inner-loop speed
  const clipMeta = sortedClips.map((c) => {
    const trimStart = Math.max(0, c.trimStartSec || 0);
    const trimEnd = Math.min(c.durationSec, c.trimEndSec > trimStart ? c.trimEndSec : c.durationSec);
    const startSec = c.alignedStartSec;
    const endSec = startSec + Math.max(0, trimEnd - trimStart);
    const ch0 = options.enableCrackleRepair && c.repairedBuffer ? c.repairedBuffer : c.buffer.getChannelData(0);
    const ch1 =
      options.enableCrackleRepair && c.repairedBuffer
        ? c.repairedBuffer
        : c.channels >= 2
        ? c.buffer.getChannelData(1)
        : ch0;
    return {
      id: c.id,
      startSec,
      endSec,
      trimStart,
      sampleRate: c.sampleRate,
      gain: clipGains[c.id] ?? 1.0,
      ch0,
      ch1,
    };
  });

  const duckAttack = 1 / Math.max(1, sampleRate * 0.04);
  const duckRelease = 1 / Math.max(1, sampleRate * 0.25);

  for (let frameStart = 0; frameStart < totalFrames; frameStart += chunkFrames) {
    const frameEnd = Math.min(totalFrames, frameStart + chunkFrames);
    const len = frameEnd - frameStart;
    const pcmChunk = new Int16Array(len * numChannels);

    for (let i = 0; i < len; i++) {
      const globalFrame = frameStart + i;
      const t = globalFrame / sampleRate;

      const oL = sampleClipAtTime(origCh0, origRate, 0, t);
      const oR = numChannels === 2 ? sampleClipAtTime(origCh1, origRate, 0, t) : oL;

      // Locate active dub clip (with equal-power crossfade edges)
      let dubL = 0;
      let dubR = 0;
      let dubCoverWeight = 0;

      for (let cIdx = 0; cIdx < clipMeta.length; cIdx++) {
        const cm = clipMeta[cIdx];
        if (t < cm.startSec - dlgFadeSec || t > cm.endSec + dlgFadeSec) continue;
        const w = getIntervalBlendWeight(t, cm.startSec, cm.endSec, dlgFadeSec);
        if (w <= 0) continue;
        const timeInClip = Math.max(0, t - cm.startSec);
        const dl = sampleClipAtTime(cm.ch0, cm.sampleRate, cm.trimStart, timeInClip) * cm.gain;
        const dr =
          numChannels === 2
            ? sampleClipAtTime(cm.ch1, cm.sampleRate, cm.trimStart, timeInClip) * cm.gain
            : dl;
        dubL += dl * w;
        dubR += dr * w;
        if (w > dubCoverWeight) dubCoverWeight = w;
      }

      // Base mix: Original fills uncovered Intro/Outro/seams; Dub covers aligned parts
      let outL = oL * (1 - dubCoverWeight) + dubL * dubCoverWeight;
      let outR = oR * (1 - dubCoverWeight) + dubR * dubCoverWeight;

      // Apply Missing Dialogue auto-fill patches from Original Episode
      let gapWeight = 0;
      for (let gIdx = 0; gIdx < activeGaps.length; gIdx++) {
        const g = activeGaps[gIdx];
        const padSec = (g.padMs || 0) / 1000;
        const w = getIntervalBlendWeight(t, g.startSec - padSec, g.endSec + padSec, dlgFadeSec);
        if (w > gapWeight) gapWeight = w;
      }
      if (gapWeight > 0) {
        outL = outL * (1 - gapWeight) + oL * gapWeight;
        outR = outR * (1 - gapWeight) + oR * gapWeight;
      }

      // Apply Original Song / OST Zones
      let songPureWeight = 0;
      let songDuckWeight = 0;
      for (let sIdx = 0; sIdx < activeSongs.length; sIdx++) {
        const sz = activeSongs[sIdx];
        const w = getIntervalBlendWeight(t, sz.startSec, sz.endSec, songFadeSec);
        if (w <= 0) continue;
        if (sz.mode === 'pure_original') {
          if (w > songPureWeight) songPureWeight = w;
        } else {
          if (w > songDuckWeight) songDuckWeight = w;
        }
      }

      if (songDuckWeight > 0) {
        const dubMag = Math.max(Math.abs(dubL), Math.abs(dubR));
        const targetDuck = dubMag > duckThresh ? duckAmp : 1.0;
        duckEnvelope += (targetDuck - duckEnvelope) * (targetDuck < duckEnvelope ? duckAttack : duckRelease);
        const blendL = oL * duckEnvelope + dubL * 0.92;
        const blendR = oR * duckEnvelope + dubR * 0.92;
        outL = outL * (1 - songDuckWeight) + blendL * songDuckWeight;
        outR = outR * (1 - songDuckWeight) + blendR * songDuckWeight;
      } else {
        duckEnvelope += (1.0 - duckEnvelope) * duckRelease;
      }

      if (songPureWeight > 0) {
        outL = outL * (1 - songPureWeight) + oL * songPureWeight;
        outR = outR * (1 - songPureWeight) + oR * songPureWeight;
      }

      // Final soft true-peak limiter (-1.0 dB ceiling)
      const softLimit = (s: number) => {
        const a = Math.abs(s);
        if (a <= limiterCeil * 0.92) return s;
        return Math.sign(s) * Math.min(limiterCeil, limiterCeil * 0.92 + (limiterCeil * 0.08) * Math.tanh((a - limiterCeil * 0.92) / (limiterCeil * 0.08)));
      };

      const sL = softLimit(outL);
      const sR = softLimit(outR);

      if (numChannels === 2) {
        pcmChunk[i * 2] = Math.round(Math.max(-1, Math.min(1, sL)) * 32767);
        pcmChunk[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, sR)) * 32767);
      } else {
        pcmChunk[i] = Math.round(Math.max(-1, Math.min(1, sL)) * 32767);
      }
    }

    blobParts.push(pcmChunk.buffer as BlobPart);
    const pct = Math.min(99, Math.round((frameEnd / totalFrames) * 100));
    onProgress?.(`Rendering master WAV (${pct}%)...`, pct);
    await yieldToUi();
  }

  const blob = new Blob(blobParts, { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  onProgress?.('Master WAV ready!', 100);

  return {
    blob,
    url,
    durationSec: totalFrames / sampleRate,
    sizeMB: Number((blob.size / (1024 * 1024)).toFixed(2)),
    sampleRate,
    channels: numChannels,
  };
}
