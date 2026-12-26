import React, { useEffect, useState } from 'react';
import { X, Play, ExternalLink, Star, Film, Loader2 } from 'lucide-react';
import { DramaItem } from '../types/drama';
import { ResolvedTrailer, resolveSeriesTrailer } from '../services/trailerService';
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
  const [fallbackSearchUrl, setFallbackSearchUrl] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !drama) return;
    let cancelled = false;
    setLoading(true);
    setErrorText(null);
    setTrailer(null);

    const isMov = isMovieContent(drama);
    resolveSeriesTrailer({
      title: drama.title,
      year: drama.releaseYear,
      isMovie: isMov,
      category: drama.category,
      sheetTrailerUrl: drama.trailerUrl,
    })
      .then((res) => {
        if (cancelled) return;
        setFallbackSearchUrl(res.fallbackSearchUrl);
        if (res.trailer) {
          setTrailer(res.trailer);
        } else {
          setErrorText('No official embedded trailer found right now.');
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

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !drama) return null;

  const isMov = isMovieContent(drama);
  const watchUrl =
    trailer?.watchUrl ||
    fallbackSearchUrl ||
    `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${drama.title} ${drama.releaseYear || ''} official trailer`.trim()
    )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${drama.title} Official Trailer`}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[320] bg-black/92 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 animate-fade-in"
    >
      {/* Crimson-Gold Theater Glow Wrapper */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-2xl overflow-hidden border border-amber-400/30 bg-[#090910] shadow-[0_0_80px_rgba(229,9,20,0.28),0_0_40px_rgba(245,158,11,0.14)]"
      >
        {/* Top Cinema Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-gradient-to-r from-[#16070c] via-[#0c0d16] to-[#171107] border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#e50914] to-amber-500 text-white text-[10px] font-black uppercase tracking-[0.14em] shadow-[0_0_16px_rgba(229,9,20,0.45)]">
              <Film className="w-3 h-3" />
              Official Trailer
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white truncate leading-tight">
                {drama.title}
              </h3>
              <div className="flex items-center gap-2 text-[10.5px] font-bold text-zinc-400">
                {drama.rating ? (
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {Number(drama.rating).toFixed(1)}
                  </span>
                ) : null}
                {drama.releaseYear ? <span>{drama.releaseYear}</span> : null}
                {drama.category ? <span className="truncate">{drama.category}</span> : null}
                {trailer?.source === 'tmdb' ? (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[9px] uppercase">
                    Verified
                  </span>
                ) : trailer?.source === 'sheet' ? (
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[9px] uppercase">
                    Direct
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trailer"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#e50914] border border-white/15 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 16:9 Cinema Stage */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center">
          {loading ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#14070c] via-[#07070c] to-[#110e06]">
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent animate-pulse" />
              <div className="relative w-14 h-14 rounded-full bg-[#e50914]/20 border border-amber-400/40 flex items-center justify-center shadow-[0_0_30px_rgba(229,9,20,0.45)]">
                <Loader2 className="w-7 h-7 text-amber-300 animate-spin" />
              </div>
              <p className="relative text-sm sm:text-base font-black text-white tracking-wide">
                Finding Official Trailer...
              </p>
              <p className="relative text-xs text-zinc-400">
                Checking verified sources for {drama.title}
              </p>
            </div>
          ) : trailer?.kind === 'mp4' && trailer.embedUrl ? (
            <video
              src={trailer.embedUrl}
              poster={drama.backdrop || drama.heroBanner || drama.poster || undefined}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : trailer?.embedUrl ? (
            <iframe
              src={trailer.embedUrl}
              title={trailer.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-center text-center p-6 bg-gradient-to-br from-[#14070d] via-[#090910] to-[#141008]">
              {(drama.backdrop || drama.heroBanner || drama.poster) && (
                <img
                  src={drama.backdrop || drama.heroBanner || drama.poster}
                  alt={drama.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm"
                />
              )}
              <div className="relative z-10 max-w-md space-y-3">
                <Film className="w-10 h-10 text-amber-400 mx-auto" />
                <p className="text-base font-black text-white">
                  {errorText || 'Trailer preview unavailable'}
                </p>
                <p className="text-xs text-zinc-300">
                  You can search and play the official trailer directly on YouTube or jump right into Episode 1.
                </p>
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-amber-500 text-white text-xs font-black shadow-lg hover:brightness-110 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open on YouTube</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Theater Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-[#090a12] border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {onStartWatching && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartWatching(drama);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#e50914] via-[#ff1e56] to-amber-500 text-white text-xs font-black shadow-[0_0_20px_rgba(229,9,20,0.45)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{isMov ? 'Watch Full Movie' : 'Start Watching Episode 1'}</span>
              </button>
            )}
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-zinc-100 text-xs font-bold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
              <span>Open on YouTube</span>
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/15 text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>
  );
};
