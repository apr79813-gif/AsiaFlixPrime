import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Shield, Square, Video } from 'lucide-react';
import {
  CaptureQuotaStatus,
  DEFAULT_CAPTURE_QUOTA_STATUS,
  fetchCaptureQuotaStatus,
  formatMmSs,
  relockScreenCapture,
  requestRecordingAllowance,
  requestScreenshotAllowance,
  stopRecordingQuota,
  tickRecordingQuota,
  unlockScreenCaptureBriefly,
} from '../services/captureQuotaService';

interface CaptureQuotaPanelProps {
  isOwnerAdmin?: boolean;
  compact?: boolean;
  onStatusMessage?: (msg: string) => void;
}

export const CaptureQuotaPanel: React.FC<CaptureQuotaPanelProps> = ({
  isOwnerAdmin = false,
  compact = false,
  onStatusMessage,
}) => {
  const [status, setStatus] = useState<CaptureQuotaStatus>(DEFAULT_CAPTURE_QUOTA_STATUS);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [screenshotUnlockSec, setScreenshotUnlockSec] = useState(0);
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingRemainingSec, setRecordingRemainingSec] = useState(0);

  const recordingActiveRef = useRef(false);
  const unpersistedSecRef = useRef(0);
  const screenshotTimerRef = useRef<number | null>(null);
  const recordingTickRef = useRef<number | null>(null);

  const clearScreenshotTimer = () => {
    if (screenshotTimerRef.current !== null) {
      window.clearInterval(screenshotTimerRef.current);
      screenshotTimerRef.current = null;
    }
  };

  const clearRecordingTimer = () => {
    if (recordingTickRef.current !== null) {
      window.clearInterval(recordingTickRef.current);
      recordingTickRef.current = null;
    }
  };

  const stopRecordingSession = useCallback(async (reason?: string) => {
    clearRecordingTimer();
    const wasActive = recordingActiveRef.current;
    recordingActiveRef.current = false;
    setRecordingActive(false);
    relockScreenCapture();

    const pendingSec = unpersistedSecRef.current;
    unpersistedSecRef.current = 0;

    if (wasActive && pendingSec > 0) {
      const res = await stopRecordingQuota(pendingSec);
      if (res.dateKey) setStatus(res);
      setRecordingRemainingSec(res.recordingSecondsRemaining);
    }
    if (reason) {
      onStatusMessage?.(reason);
    }
  }, [onStatusMessage]);

  useEffect(() => {
    if (isOwnerAdmin) return;
    let alive = true;
    setLoading(true);
    fetchCaptureQuotaStatus()
      .then((res) => {
        if (!alive) return;
        if (res.ok) {
          setStatus(res);
          setRecordingRemainingSec(res.recordingSecondsRemaining);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isOwnerAdmin]);

  useEffect(() => {
    const onBlurOrHide = () => {
      if (recordingActiveRef.current) {
        void stopRecordingSession('Screen recording stopped and protection re-locked.');
      }
      if (screenshotTimerRef.current !== null) {
        clearScreenshotTimer();
        setScreenshotUnlockSec(0);
        relockScreenCapture();
      }
    };
    const onVisibility = () => {
      if (document.hidden) onBlurOrHide();
    };
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onVisibility);
      clearScreenshotTimer();
      clearRecordingTimer();
      if (recordingActiveRef.current) {
        recordingActiveRef.current = false;
        const pendingSec = unpersistedSecRef.current;
        unpersistedSecRef.current = 0;
        if (pendingSec > 0) {
          void stopRecordingQuota(pendingSec);
        }
      }
      relockScreenCapture();
    };
  }, [stopRecordingSession]);

  const handleAllowScreenshot = async () => {
    if (busy || recordingActive || screenshotUnlockSec > 0) return;
    setErrorMsg('');
    if (isOwnerAdmin) {
      unlockScreenCaptureBriefly();
      setScreenshotUnlockSec(8);
      clearScreenshotTimer();
      screenshotTimerRef.current = window.setInterval(() => {
        setScreenshotUnlockSec((prev) => {
          if (prev <= 1) {
            clearScreenshotTimer();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return;
    }

    setBusy(true);
    const res = await requestScreenshotAllowance();
    setBusy(false);
    if (!res.ok) {
      setStatus(res);
      setErrorMsg(res.error || 'Daily device limit reached — resets at 12:00 AM IST.');
      return;
    }

    setStatus(res);
    const unlockSec = Math.max(1, Math.round((res.unlockMs || 8000) / 1000));
    setScreenshotUnlockSec(unlockSec);
    unlockScreenCaptureBriefly();
    onStatusMessage?.(`Screenshot unlocked for ${unlockSec}s (${res.screenshotsRemaining}/${res.screenshotsMax} left today).`);

    clearScreenshotTimer();
    screenshotTimerRef.current = window.setInterval(() => {
      setScreenshotUnlockSec((prev) => {
        if (prev <= 1) {
          clearScreenshotTimer();
          relockScreenCapture();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleToggleRecording = async () => {
    if (busy) return;
    setErrorMsg('');

    if (recordingActive) {
      await stopRecordingSession('Screen recording stopped and protection re-locked.');
      return;
    }

    if (isOwnerAdmin) {
      unlockScreenCaptureBriefly();
      setRecordingActive(true);
      recordingActiveRef.current = true;
      setRecordingRemainingSec(180);
      return;
    }

    setBusy(true);
    const res = await requestRecordingAllowance();
    setBusy(false);
    if (!res.ok) {
      setStatus(res);
      setRecordingRemainingSec(res.recordingSecondsRemaining);
      setErrorMsg(res.error || 'Daily device limit reached — resets at 12:00 AM IST.');
      return;
    }

    const startRemaining = Math.max(0, res.remainingSec ?? res.recordingSecondsRemaining);
    if (startRemaining <= 0) {
      setErrorMsg('Daily device limit reached — resets at 12:00 AM IST.');
      return;
    }

    setStatus(res);
    setRecordingRemainingSec(startRemaining);
    setRecordingActive(true);
    recordingActiveRef.current = true;
    unpersistedSecRef.current = 0;
    unlockScreenCaptureBriefly();
    onStatusMessage?.('Bug-report recording unlocked. Protection auto re-locks when stopped or timer hits 0:00.');

    clearRecordingTimer();
    let localRemaining = startRemaining;
    recordingTickRef.current = window.setInterval(() => {
      localRemaining -= 1;
      unpersistedSecRef.current += 1;
      setRecordingRemainingSec(Math.max(0, localRemaining));

      if (localRemaining <= 0) {
        void stopRecordingSession('Daily device limit reached — resets at 12:00 AM IST.');
        return;
      }

      if (unpersistedSecRef.current >= 5) {
        const chunk = unpersistedSecRef.current;
        unpersistedSecRef.current = 0;
        void tickRecordingQuota(chunk).then((tickRes) => {
          if (tickRes.dateKey) setStatus(tickRes);
          if (tickRes.locked || tickRes.recordingSecondsRemaining <= 0) {
            void stopRecordingSession('Daily device limit reached — resets at 12:00 AM IST.');
          }
        });
      }
    }, 1000);
  };

  if (isOwnerAdmin) {
    return (
      <div className="rounded-xl bg-[#0d1914] border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-emerald-300">
          <Shield className="w-3.5 h-3.5 shrink-0" />
          <span>Owner Admin: Capture permanently unlocked</span>
        </div>
      </div>
    );
  }

  const ssExhausted = status.screenshotsRemaining <= 0;
  const recExhausted = status.recordingSecondsRemaining <= 0 && !recordingActive;

  return (
    <div className={`rounded-xl bg-[#12141c] border border-white/15 ${compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-black text-white">
          <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Bug-Report Capture Allowance</span>
        </div>
        <span className="text-[10px] font-bold text-zinc-400">
          {loading ? 'Checking…' : `Resets ${status.resetsAt}`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleAllowScreenshot()}
          disabled={busy || ssExhausted || recordingActive || screenshotUnlockSec > 0}
          className={`w-full py-2 px-3 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            screenshotUnlockSec > 0
              ? 'bg-emerald-600 border-emerald-400 text-white'
              : 'bg-[#1a1d28] hover:bg-[#232838] border-white/15 text-white'
          }`}
        >
          <Camera className="w-3.5 h-3.5 shrink-0" />
          <span>
            {screenshotUnlockSec > 0
              ? `Screenshot Open (${screenshotUnlockSec}s)`
              : `Allow 1 Screenshot (${status.screenshotsRemaining}/${status.screenshotsMax} left today)`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleToggleRecording()}
          disabled={busy || recExhausted || screenshotUnlockSec > 0}
          className={`w-full py-2 px-3 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            recordingActive
              ? 'bg-[#e50914] hover:bg-[#ff1e56] border-red-400 text-white'
              : 'bg-[#1a1d28] hover:bg-[#232838] border-white/15 text-white'
          }`}
        >
          {recordingActive ? (
            <>
              <Square className="w-3 h-3 fill-white shrink-0" />
              <span>Stop Recording ({formatMmSs(recordingRemainingSec)} left)</span>
            </>
          ) : (
            <>
              <Video className="w-3.5 h-3.5 shrink-0 text-sky-300" />
              <span>
                Allow Screen Recording ({formatMmSs(status.recordingSecondsRemaining)} left today)
              </span>
            </>
          )}
        </button>
      </div>

      {(errorMsg || (ssExhausted && status.recordingSecondsRemaining <= 0)) && (
        <p className="text-[10.5px] font-bold text-amber-300">
          {errorMsg || 'Daily device limit reached — resets at 12:00 AM IST.'}
        </p>
      )}
    </div>
  );
};
