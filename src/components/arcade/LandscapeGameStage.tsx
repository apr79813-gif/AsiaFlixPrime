import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, RotateCw } from 'lucide-react';

export interface LandscapeGameStageProps {
  title: string;
  active: boolean;
  onExit: () => void;
  children: React.ReactNode;
}

function detectPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth < 1024 || coarse;
}

export const LandscapeGameStage: React.FC<LandscapeGameStageProps> = ({
  title,
  active,
  onExit,
  children,
}) => {
  const [isPortrait, setIsPortrait] = useState<boolean>(() => detectPortraitViewport());
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileViewport());
  const [rotationMode, setRotationMode] = useState<'auto' | 'force_rotate' | 'normal'>('auto');

  const exitNativeFullscreenAndOrientation = useCallback(() => {
    try {
      const orientation = (window.screen as unknown as { orientation?: { unlock?: () => void } })?.orientation;
      orientation?.unlock?.();
    } catch {
      // ignore unsupported orientation unlock
    }
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore exit fullscreen errors
    }
  }, []);

  useEffect(() => {
    const syncViewport = () => {
      setIsPortrait(detectPortraitViewport());
      setIsMobile(detectMobileViewport());
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setRotationMode('auto');
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (detectMobileViewport()) {
      try {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } catch {
        // ignore fullscreen rejection in sandboxed WebViews
      }
      try {
        const orientation = (window.screen as unknown as {
          orientation?: { lock?: (mode: string) => Promise<void> };
        })?.orientation;
        orientation?.lock?.('landscape').catch(() => {});
      } catch {
        // ignore unsupported orientation lock
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      exitNativeFullscreenAndOrientation();
    };
  }, [active, onExit, exitNativeFullscreenAndOrientation]);

  if (!active || typeof document === 'undefined') {
    return <>{children}</>;
  }

  const shouldCssRotate =
    rotationMode === 'force_rotate' || (rotationMode === 'auto' && isMobile && isPortrait);

  const handleToggleRotate = () => {
    setRotationMode((prev) => {
      if (prev === 'auto') return isPortrait ? 'normal' : 'force_rotate';
      return prev === 'force_rotate' ? 'normal' : 'force_rotate';
    });
  };

  const handleExit = () => {
    exitNativeFullscreenAndOrientation();
    onExit();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100100] bg-black overflow-hidden select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} Landscape Fullscreen`}
    >
      <div
        style={
          shouldCssRotate
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: '100dvh',
                height: '100dvw',
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                position: 'fixed',
                inset: 0,
                width: '100dvw',
                height: '100dvh',
              }
        }
        className="bg-black flex items-center justify-center overflow-hidden"
      >
        <div className="w-full h-full relative flex items-center justify-center overflow-hidden">
          {children}
        </div>

        {/* Non-intrusive top-left Exit & Rotate controls */}
        <div className="absolute top-2.5 left-2.5 z-[100120] flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={handleExit}
            aria-label={`Exit ${title}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#090b12]/90 hover:bg-[#e50914] border border-white/20 text-white text-[11px] font-black shadow-lg cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
          <button
            type="button"
            onClick={handleToggleRotate}
            aria-label="Toggle screen rotation"
            title="Toggle horizontal rotation"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#090b12]/90 hover:bg-white/20 border border-white/20 text-zinc-100 text-[11px] font-bold shadow-lg cursor-pointer transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Rotate</span>
          </button>
          <span className="hidden sm:inline-block px-2 py-1 rounded-full bg-black/70 border border-white/10 text-[10px] font-bold text-zinc-300">
            {title}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LandscapeGameStage;
