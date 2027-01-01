import {
  getPersistentDeviceId,
  isAnyProtectedNativeApp,
  setNativeScreenProtection,
} from '../utils/deviceIdentity';

export interface CaptureQuotaStatus {
  ok: boolean;
  dateKey: string;
  screenshotsMax: number;
  screenshotsUsed: number;
  screenshotsRemaining: number;
  recordingSecondsMax: number;
  recordingSecondsUsed: number;
  recordingSecondsRemaining: number;
  resetsAt: string;
  error?: string;
}

export interface CaptureAllowanceResult extends CaptureQuotaStatus {
  locked?: boolean;
  unlockMs?: number;
  remainingSec?: number;
  code?: string;
}

export const DEFAULT_CAPTURE_QUOTA_STATUS: CaptureQuotaStatus = {
  ok: true,
  dateKey: '',
  screenshotsMax: 4,
  screenshotsUsed: 0,
  screenshotsRemaining: 4,
  recordingSecondsMax: 180,
  recordingSecondsUsed: 0,
  recordingSecondsRemaining: 180,
  resetsAt: '12:00 AM IST',
};

export const CAPTURE_QUOTA_UPDATED_EVENT = 'asiaflix:capture-quota-state';

async function callCaptureQuotaApi(
  action: 'status' | 'start_screenshot' | 'start_recording' | 'tick_recording' | 'stop_recording',
  extra?: Record<string, unknown>
): Promise<CaptureAllowanceResult> {
  const deviceId = getPersistentDeviceId();
  try {
    const resp = await fetch('/api/capture-quota', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, deviceId, ...(extra || {}) }),
    });
    const data = (await resp.json().catch(() => null)) as CaptureAllowanceResult | null;
    if (data && typeof data === 'object') {
      return {
        ...DEFAULT_CAPTURE_QUOTA_STATUS,
        ...data,
      };
    }
    return {
      ...DEFAULT_CAPTURE_QUOTA_STATUS,
      ok: false,
      error: 'Unable to check device capture quota right now.',
    };
  } catch {
    return {
      ...DEFAULT_CAPTURE_QUOTA_STATUS,
      ok: false,
      error: 'Network error while checking device capture quota.',
    };
  }
}

export function fetchCaptureQuotaStatus(): Promise<CaptureAllowanceResult> {
  return callCaptureQuotaApi('status');
}

export function requestScreenshotAllowance(): Promise<CaptureAllowanceResult> {
  return callCaptureQuotaApi('start_screenshot');
}

export function requestRecordingAllowance(): Promise<CaptureAllowanceResult> {
  return callCaptureQuotaApi('start_recording');
}

export function tickRecordingQuota(elapsedSeconds: number): Promise<CaptureAllowanceResult> {
  return callCaptureQuotaApi('tick_recording', { elapsedSeconds });
}

export function stopRecordingQuota(elapsedSeconds: number): Promise<CaptureAllowanceResult> {
  return callCaptureQuotaApi('stop_recording', { elapsedSeconds });
}

export function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds || 0));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function unlockScreenCaptureBriefly(): void {
  if (isAnyProtectedNativeApp()) {
    setNativeScreenProtection(false);
  }
  try {
    (window as unknown as { AsiaFlixNative?: { startBugReportMode?: () => void } }).AsiaFlixNative?.startBugReportMode?.();
  } catch {
    // ignore
  }
}

export function relockScreenCapture(): void {
  try {
    (window as unknown as { AsiaFlixNative?: { stopBugReportMode?: () => void } }).AsiaFlixNative?.stopBugReportMode?.();
  } catch {
    // ignore
  }
  if (isAnyProtectedNativeApp()) {
    setNativeScreenProtection(true);
  }
}
