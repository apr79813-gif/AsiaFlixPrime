import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import { X, Play, Star, Film, Loader2 } from 'lucide-react';
import { DramaItem } from '../types/drama';
import {
  ResolvedTrailer,
  resolveSeriesTrailer,
  resolveOkRuTrailerNativeUrl,
  NativeOkRuTrailerStream,
} from '../services/trailerService';
import { isMovieContent } from '../services/urlHelper';

interface TrailerLightboxModalProps {
  drama: DramaItem | null;
  isOpen: boolean;
  onClose: () => void;
  onStartWatching?: (drama: DramaItem) => void;
}

export const TrailerLightboxModal: React.FC<TrailerLightboxModalProps> = ({
  drama,
  isOpen,
  onClose,
  onStartWatching,
}) => {
  const [loading, setLoading] = useState(false);
  const [trailer, setTrailer] = useState<ResolvedTrailer | null>(null);
  const [okRuStream, setOkRuStream] = useState<NativeOkRuTrailerStream | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!isOpen || !drama) return;
    let cancelled = false;
    setLoading(true);
    setErrorText(null);
    setTrailer(null);
    setOkRuStream(null);

    const isMov = isMovieContent(drama);
    resolveSeriesTrailer({
      title: drama.title,
      year: drama.releaseYear,
      isMovie: isMov,
      category: drama.category,
      sheetTrailerUrl: drama.trailerUrl,
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.trailer) {
          setErrorText('No AsiaFlix trailer added for this title yet.');
          return;
        }
        if (res.trailer.kind === 'okru') {
          const native = await resolveOkRuTrailerNativeUrl(res.trailer.watchUrl);
          if (cancelled) return;
          if (native) {
            setOkRuStream(native);
            setTrailer(res.trailer);
          } else {
            setErrorText('Direct AsiaFlix trailer stream unavailable right now.');
          }
          return;
        }
        if (res.trailer.kind === 'mp4') {
          setTrailer(res.trailer);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErrorText('Could not load trailer right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, drama]);

  // Attach HLS.js if OK.ru or direct media URL is an HLS playlist
  useEffect(() => {
    if (!isOpen) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const hlsUrl =
      trailer?.kind === 'okru' && okRuStream?.isHls
        ? okRuStream.url
        : trailer?.kind === 'mp4' && trailer.embedUrl && /\.m3u8(\?|$|#)/i.test(trailer.embedUrl)
        ? trailer.embedUrl
        : null;
    if (!hlsUrl) return;

    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = hlsUrl;
      videoEl.play().catch(() => {});
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(hlsUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        videoEl.play().catch(() => {});
      });
      return () => {
        hls.destroy();
      };
    }
  }, [isOpen, okRuStream, trailer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !drama || typeof document === 'undefined') return null;

  const isMov = isMovieContent(drama);
  const isOkRuNative = trailer?.kind === 'okru' && Boolean(okRuStream?.url);
  const isDirectMp4 = trailer?.kind === 'mp4' && Boolean(trailer.embedUrl);
  const isDirectHls = isDirectMp4 && Boolean(trailer?.embedUrl && /\.m3u8(\?|$|#)/i.test(trailer.embedUrl));

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${drama.title} AsiaFlix Prime Trailer`}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[100500] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-6 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[1120px] rounded-2xl overflow-hidden border border-white/10 bg-black shadow-[0_25px_90px_rgba(0,0,0,0.9)]"
      >
        {/* Single Slim Floating Gradient Top Overlay Bar */}
        <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-5 pt-3.5 pb-10 bg-gradient-to-b from-black/90 via-black/45 to-transparent">
          <div className="min-w-0 flex flex-col gap-0.5">
            <h3 className="text-sm sm:text-lg font-black text-white truncate leading-tight drop-shadow">
              {drama.title}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-[10.5px] sm:text-xs font-semibold text-zinc-300/90">
              {drama.releaseYear ? <span>{drama.releaseYear}</span> : null}
              {drama.rating ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {Number(drama.rating).toFixed(1)}
                </span>
              ) : null}
              <span className="text-zinc-500">·</span>
              <span className="inline-flex items-center gap-1.5 text-zinc-200">
                <span className="w-1.5 h-1.5 rounded-full bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.9)]" />
                <span className="font-extrabold">AsiaFlix</span>
                <span className="px-1 py-[1px] rounded bg-[#e50914] text-white text-[8px] font-black uppercase tracking-wider leading-tight">
                  PRIME
                </span>
                <span className="text-white/85">Trailer</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trailer"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/55 hover:bg-white/20 backdrop-blur-xl border border-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pure 16:9 Native Video Cinema Stage */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center">
          {loading ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black">
              <Loader2 className="w-8 h-8 text-white/80 animate-spin" />
              <p className="text-xs sm:text-sm font-bold text-zinc-300 tracking-wide">
                Loading trailer...
              </p>
            </div>
          ) : isOkRuNative && okRuStream ? (
            <video
              ref={videoRef}
              src={okRuStream.isHls ? undefined : okRuStream.url}
              poster={drama.backdrop || drama.heroBanner || drama.poster || undefined}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : isDirectMp4 && trailer?.embedUrl ? (
            <video
              ref={videoRef}
              src={isDirectHls ? undefined : trailer.embedUrl}
              poster={drama.backdrop || drama.heroBanner || drama.poster || undefined}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-6 bg-black">
              {(drama.backdrop || drama.heroBanner || drama.poster) && (
                <img
                  src={drama.backdrop || drama.heroBanner || drama.poster}
                  alt={drama.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm"
                />
              )}
              <div className="relative z-10 max-w-md space-y-3">
                <Film className="w-9 h-9 text-zinc-300 mx-auto" />
                <p className="text-base font-bold text-white">
                  {errorText || 'Trailer preview unavailable'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Minimal Bottom Action Bar */}
        {onStartWatching && (
          <div className="flex items-center justify-start gap-3 px-4 sm:px-5 py-3 bg-[#050507] border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartWatching(drama);
              }}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs sm:text-sm font-black active:scale-[0.98] transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>{isMov ? 'Watch Full Movie' : 'Watch Episode 1'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
