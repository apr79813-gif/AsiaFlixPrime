import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildImageFallbackCandidates,
  markImageUrlFailed,
  mirrorExternalImageInBackground,
  POSTER_MIRROR_UPDATED_EVENT,
} from '../services/imageVaultService';

interface SmartImageProps {
  urls: Array<string | undefined | null>;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'sync' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
  wsrvSuffix?: string;
  mirrorPrimary?: boolean;
  watchdogMs?: number;
  renderFallback?: () => React.ReactNode;
  onImageLoad?: () => void;
  onAllFailed?: () => void;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  urls,
  alt,
  className,
  style,
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  wsrvSuffix,
  mirrorPrimary = true,
  watchdogMs = 6000,
  renderFallback,
  onImageLoad,
  onAllFailed,
}) => {
  const [mirrorTick, setMirrorTick] = useState(0);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const rawKey = urls.map((u) => (u || '').trim()).join('||');
  const primaryRaw = useMemo(
    () => urls.map((u) => (u || '').trim()).find((u) => /^https?:\/\//i.test(u)) || '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawKey]
  );

  useEffect(() => {
    setIdx(0);
    setLoaded(false);
    if (mirrorPrimary && primaryRaw) {
      mirrorExternalImageInBackground(primaryRaw);
    }
  }, [rawKey, mirrorPrimary, primaryRaw]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMirror = () => setMirrorTick((n) => n + 1);
    window.addEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirror);
    return () => window.removeEventListener(POSTER_MIRROR_UPDATED_EVENT, onMirror);
  }, []);

  const candidates = useMemo(() => {
    void mirrorTick;
    return buildImageFallbackCandidates(urls, { wsrvSuffix });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawKey, wsrvSuffix, mirrorTick]);

  const activeSrc = candidates[idx] || '';

  useEffect(() => {
    setLoaded(false);
  }, [activeSrc]);

  useEffect(() => {
    if (!activeSrc || loaded) return;
    const timer = window.setTimeout(() => {
      if (imgRef.current && (!imgRef.current.complete || imgRef.current.naturalWidth === 0)) {
        markImageUrlFailed(activeSrc, primaryRaw);
        setIdx((prev) => {
          const next = prev + 1;
          if (next >= candidates.length) {
            onAllFailed?.();
          }
          return next;
        });
      }
    }, watchdogMs);
    return () => window.clearTimeout(timer);
  }, [activeSrc, loaded, watchdogMs, primaryRaw, candidates.length, onAllFailed]);

  if (!activeSrc || idx >= candidates.length) {
    return renderFallback ? <>{renderFallback()}</> : null;
  }

  return (
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
      style={style}
      className={className}
      onLoad={() => {
        setLoaded(true);
        onImageLoad?.();
      }}
      onError={() => {
        markImageUrlFailed(activeSrc, primaryRaw);
        setIdx((prev) => {
          const next = prev + 1;
          if (next >= candidates.length) {
            onAllFailed?.();
          }
          return next;
        });
      }}
    />
  );
};
