export interface VideoCompressionMeta {
  fileName: string;
  origSizeBytes: number;
  origSizeMB: number;
  durationSec: number;
  width: number;
  height: number;
  resolutionLabel: string;
  currentBitrateMbps: number;
  isMp4: boolean;
}

export interface VideoCompressionPlan {
  outWidth: number;
  outHeight: number;
  targetMaxMB: number;
  estimatedOutMB: number;
  videoBps: number;
  videoKbps: number;
  audioKbps: number;
  savingsPct: number;
  sharpnessBadge: 'Reference Ultra' | 'Cinema Sharp' | 'Balanced HD' | 'Compact Mobile';
  ffmpegCommand: string;
  recommendedExtension: 'mp4' | 'webm';
}

export interface VideoCompressionProgress {
  pct: number;
  currentSec: number;
  totalSec: number;
  writtenMB: number;
  etaSec: number;
  stageLabel: string;
  usingDiskStream: boolean;
}

export interface VideoCompressionResult {
  savedToDisk: boolean;
  fileName: string;
  outputSizeBytes: number;
  outputSizeMB: number;
  mimeType: string;
  blob?: Blob;
  downloadUrl?: string;
}

function roundEven(value: number): number {
  const n = Math.max(2, Math.round(value));
  return n % 2 === 0 ? n : n - 1;
}

function getResolutionLabel(width: number, height: number): string {
  const maxSide = Math.max(width, height);
  const minSide = Math.min(width, height);
  if (maxSide >= 3600 || minSide >= 2000) return '4K UHD';
  if (maxSide >= 2400 || minSide >= 1350) return '2K QHD';
  if (maxSide >= 1800 || minSide >= 1000) return '1080p FHD';
  if (maxSide >= 1200 || minSide >= 680) return '720p HD';
  return `${width}×${height}`;
}

export async function inspectVideoFileForCompression(file: File): Promise<VideoCompressionMeta> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{ durationSec: number; width: number; height: number }>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      let settled = false;

      const cleanup = () => {
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      };

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Timed out reading video metadata.'));
        }
      }, 15000);

      video.onloadedmetadata = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        const width = roundEven(video.videoWidth || 1920);
        const height = roundEven(video.videoHeight || 1080);
        cleanup();
        resolve({ durationSec, width, height });
      };

      video.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(new Error('Could not decode this video container in the browser.'));
      };

      video.src = objectUrl;
    });

    const origSizeMB = file.size / (1024 * 1024);
    const currentBitrateMbps =
      meta.durationSec > 0 ? (file.size * 8) / (meta.durationSec * 1_000_000) : 0;
    const isMp4 = /\.mp4$/i.test(file.name) || file.type === 'video/mp4';

    return {
      fileName: file.name,
      origSizeBytes: file.size,
      origSizeMB,
      durationSec: meta.durationSec,
      width: meta.width,
      height: meta.height,
      resolutionLabel: getResolutionLabel(meta.width, meta.height),
      currentBitrateMbps,
      isMp4,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function pickBestSupportedMime(width: number, height: number): { mimeType: string; ext: 'mp4' | 'webm' } {
  const isHighRes = Math.max(width, height) >= 2400;
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = isHighRes
    ? [
        { mimeType: 'video/mp4;codecs=avc1.640033,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=av01.0.12M.08,opus', ext: 'webm' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=av01.0.08M.08,opus', ext: 'webm' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ];

  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
      } catch {
        // ignore unsupported codec probe error
      }
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export function calculateCompressionPlan(
  meta: VideoCompressionMeta,
  targetMaxMB = 920,
  audioKbps = 160,
  lockOriginalResolution = true
): VideoCompressionPlan {
  const safeTargetMB = Math.max(50, Math.min(4096, Math.round(targetMaxMB || 920)));
  const safeAudioKbps = Math.max(64, Math.min(320, Math.round(audioKbps || 160)));
  const duration = Math.max(1, meta.durationSec || 60);

  let outWidth = roundEven(meta.width || 1920);
  let outHeight = roundEven(meta.height || 1080);

  if (!lockOriginalResolution) {
    const maxLong = Math.max(outWidth, outHeight);
    if (maxLong > 1920) {
      const scale = 1920 / maxLong;
      outWidth = roundEven(outWidth * scale);
      outHeight = roundEven(outHeight * scale);
    }
  }

  // Reserve ~4% container/muxing overhead so final file stays safely below targetMaxMB
  const usableBytes = safeTargetMB * 1024 * 1024 * 0.96;
  const totalBps = (usableBytes * 8) / duration;
  const audioBps = safeAudioKbps * 1000;
  const videoBps = Math.max(450_000, Math.min(28_000_000, Math.round(totalBps - audioBps)));
  const videoKbps = Math.round(videoBps / 1000);

  const estimatedBytes = ((videoBps + audioBps) * duration) / 8 / 0.96;
  const estimatedOutMB = Math.max(1, estimatedBytes / (1024 * 1024));
  const savingsPct = meta.origSizeMB > 0 ? Math.max(0, Math.round((1 - estimatedOutMB / meta.origSizeMB) * 100)) : 0;

  const pixelsPerSec = outWidth * outHeight * 30;
  const bpp = videoBps / Math.max(1, pixelsPerSec);
  const sharpnessBadge: VideoCompressionPlan['sharpnessBadge'] =
    bpp >= 0.085
      ? 'Reference Ultra'
      : bpp >= 0.055
      ? 'Cinema Sharp'
      : bpp >= 0.032
      ? 'Balanced HD'
      : 'Compact Mobile';

  const picked = pickBestSupportedMime(outWidth, outHeight);
  const safeBase = meta.fileName.replace(/\.[^.]+$/, '') || 'video';
  const outName = `${safeBase}_under${safeTargetMB}MB_${outWidth}x${outHeight}.mp4`;
  const hevcMaxRate = Math.round(videoKbps * 1.35);
  const hevcBuf = Math.round(videoKbps * 2);
  const scaleClause = lockOriginalResolution ? '' : `-vf "scale=${outWidth}:${outHeight}:flags=lanczos" `;
  const ffmpegCommand = `ffmpeg -i "${meta.fileName}" ${scaleClause}-c:v libx265 -preset medium -tag:v hvc1 -b:v ${videoKbps}k -maxrate ${hevcMaxRate}k -bufsize ${hevcBuf}k -pix_fmt yuv420p -c:a aac -b:a ${safeAudioKbps}k -movflags +faststart "${outName}"`;

  return {
    outWidth,
    outHeight,
    targetMaxMB: safeTargetMB,
    estimatedOutMB,
    videoBps,
    videoKbps,
    audioKbps: safeAudioKbps,
    savingsPct,
    sharpnessBadge,
    ffmpegCommand,
    recommendedExtension: picked.ext,
  };
}

export async function compressVideoPreserveResolution(
  file: File,
  plan: VideoCompressionPlan,
  options: {
    fps?: number;
    outputFileName?: string;
    preferDiskStream?: boolean;
  },
  onProgress?: (p: VideoCompressionProgress) => void,
  abortSignal?: AbortSignal
): Promise<VideoCompressionResult> {
  const picked = pickBestSupportedMime(plan.outWidth, plan.outHeight);
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'compressed_video';
  const suggestedName =
    options.outputFileName || `${baseName}_${plan.outWidth}x${plan.outHeight}_${plan.targetMaxMB}MB.${picked.ext}`;

  let writableStream: FileSystemWritableFileStream | null = null;
  let usingDiskStream = false;

  const winWithPicker = window as unknown as {
    showSaveFilePicker?: (opts: {
      suggestedName?: string;
      types?: Array<{ description: string; accept: Record<string, string[]> }>;
    }) => Promise<FileSystemFileHandle>;
  };

  if (options.preferDiskStream !== false && typeof winWithPicker.showSaveFilePicker === 'function') {
    try {
      const handle = await winWithPicker.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: `${picked.ext.toUpperCase()} Video`,
            accept: {
              [picked.ext === 'mp4' ? 'video/mp4' : 'video/webm']: [`.${picked.ext}`],
            },
          },
        ],
      });
      writableStream = await handle.createWritable();
      usingDiskStream = true;
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        throw new Error('Compression cancelled.');
      }
      writableStream = null;
      usingDiskStream = false;
    }
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = false;
  video.volume = 1;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.style.position = 'fixed';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0.001';
  video.style.pointerEvents = 'none';
  video.style.left = '-9999px';
  document.body.appendChild(video);

  const canvas = document.createElement('canvas');
  canvas.width = plan.outWidth;
  canvas.height = plan.outHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    video.remove();
    URL.revokeObjectURL(objectUrl);
    if (writableStream) await writableStream.abort().catch(() => {});
    throw new Error('Canvas 2D context unavailable for video encoding.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let audioCtx: AudioContext | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let writeChain: Promise<void> = Promise.resolve();
  let writtenBytes = 0;
  const memoryChunks: Blob[] = [];
  let rvfcHandle = 0;
  let rafHandle = 0;
  let cancelled = false;
  const startedAt = performance.now();

  const cleanup = () => {
    try {
      const rvfcVideo = video as HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void };
      if (rvfcHandle && rvfcVideo.cancelVideoFrameCallback) rvfcVideo.cancelVideoFrameCallback(rvfcHandle);
    } catch {
      // ignore
    }
    if (rafHandle) cancelAnimationFrame(rafHandle);
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    } catch {
      // ignore
    }
    try {
      stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    try {
      if (audioCtx && audioCtx.state !== 'closed') void audioCtx.close().catch(() => {});
    } catch {
      // ignore
    }
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const onReady = () => {
        video.oncanplay = null;
        video.onerror = null;
        resolve();
      };
      const onErr = () => {
        video.oncanplay = null;
        video.onerror = null;
        reject(new Error('Browser could not load video frames for compression.'));
      };
      video.oncanplay = onReady;
      video.onerror = onErr;
      if (video.readyState >= 3) onReady();
    });

    const totalSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const fps = Math.max(24, Math.min(60, Math.round(options.fps || 30)));
    const canvasStream = canvas.captureStream(fps);

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      // Route ONLY to encoder destination so speakers remain completely silent while keeping synced stereo audio
      source.connect(dest);
      dest.stream.getAudioTracks().forEach((t: MediaStreamTrack) => canvasStream.addTrack(t));
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
    }
    stream = canvasStream;

    const recorderOpts: MediaRecorderOptions = {
      mimeType: picked.mimeType,
      videoBitsPerSecond: plan.videoBps,
      audioBitsPerSecond: plan.audioKbps * 1000,
    };

    try {
      mediaRecorder = new MediaRecorder(stream, recorderOpts);
    } catch {
      mediaRecorder = new MediaRecorder(stream, {
        videoBitsPerSecond: plan.videoBps,
        audioBitsPerSecond: plan.audioKbps * 1000,
      });
    }

    const donePromise = new Promise<void>((resolve, reject) => {
      if (!mediaRecorder) return reject(new Error('MediaRecorder initialization failed.'));

      mediaRecorder.ondataavailable = (ev) => {
        if (!ev.data || ev.data.size === 0 || cancelled) return;
        writtenBytes += ev.data.size;
        if (writableStream) {
          const chunk = ev.data;
          writeChain = writeChain.then(async () => {
            if (!cancelled && writableStream) {
              await writableStream.write(chunk);
            }
          });
        } else {
          memoryChunks.push(ev.data);
        }
      };

      mediaRecorder.onerror = () => {
        reject(new Error('Video encoder encountered an error during compression.'));
      };

      mediaRecorder.onstop = () => resolve();
    });

    const onAbort = () => {
      cancelled = true;
      try {
        video.pause();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      } catch {
        // ignore
      }
    };
    abortSignal?.addEventListener('abort', onAbort, { once: true });

    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, plan.outWidth, plan.outHeight);
      const cur = Math.min(totalSec, video.currentTime || 0);
      const pct = Math.max(0, Math.min(99, (cur / totalSec) * 100));
      const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
      const etaSec = cur > 0.5 ? Math.max(0, ((totalSec - cur) / cur) * elapsedSec) : Math.max(0, totalSec - cur);
      onProgress?.({
        pct,
        currentSec: cur,
        totalSec,
        writtenMB: writtenBytes / (1024 * 1024),
        etaSec,
        stageLabel: usingDiskStream ? 'Streaming directly to disk...' : 'Compressing in browser...',
        usingDiskStream,
      });
    };

    const rvfcVideo = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    const pump = () => {
      if (cancelled || video.ended) return;
      drawFrame();
      if (typeof rvfcVideo.requestVideoFrameCallback === 'function') {
        rvfcHandle = rvfcVideo.requestVideoFrameCallback(pump);
      } else {
        rafHandle = requestAnimationFrame(pump);
      }
    };

    drawFrame();
    mediaRecorder.start(2000);
    await video.play();
    pump();

    await new Promise<void>((resolve) => {
      const checkEnd = () => {
        if (cancelled || video.ended) {
          resolve();
          return;
        }
        window.setTimeout(checkEnd, 150);
      };
      video.onended = () => resolve();
      checkEnd();
    });

    if (cancelled) {
      abortSignal?.removeEventListener('abort', onAbort);
      if (writableStream) await writableStream.abort().catch(() => {});
      throw new Error('Compression cancelled.');
    }

    drawFrame();
    if (mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    await donePromise;
    await writeChain;
    abortSignal?.removeEventListener('abort', onAbort);

    if (writableStream) {
      await writableStream.close();
      onProgress?.({
        pct: 100,
        currentSec: totalSec,
        totalSec,
        writtenMB: writtenBytes / (1024 * 1024),
        etaSec: 0,
        stageLabel: 'Saved directly to disk!',
        usingDiskStream: true,
      });
      return {
        savedToDisk: true,
        fileName: suggestedName,
        outputSizeBytes: writtenBytes,
        outputSizeMB: writtenBytes / (1024 * 1024),
        mimeType: mediaRecorder.mimeType || picked.mimeType,
      };
    }

    const blob = new Blob(memoryChunks, { type: mediaRecorder.mimeType || picked.mimeType });
    const downloadUrl = URL.createObjectURL(blob);
    onProgress?.({
      pct: 100,
      currentSec: totalSec,
      totalSec,
      writtenMB: blob.size / (1024 * 1024),
      etaSec: 0,
      stageLabel: 'Compression complete!',
      usingDiskStream: false,
    });
    return {
      savedToDisk: false,
      fileName: suggestedName,
      outputSizeBytes: blob.size,
      outputSizeMB: blob.size / (1024 * 1024),
      mimeType: blob.type || picked.mimeType,
      blob,
      downloadUrl,
    };
  } catch (err) {
    if (writableStream) {
      await writableStream.abort().catch(() => {});
    }
    throw err;
  } finally {
    cleanup();
  }
}
