import {
  AuthEnv,
  NO_STORE_HEADERS,
  isSameOriginRequest,
  readSupabaseInternalJson,
  writeSupabaseInternalJson,
} from './_deviceAuth';

const CAPTURE_QUOTA_HEADING = '__DEVICE_CAPTURE_QUOTAS__';
const SCREENSHOTS_MAX_PER_DAY = 4;
const RECORDING_SECONDS_MAX_PER_DAY = 180; // 3 minutes per device per IST day
const SCREENSHOT_UNLOCK_MS = 8000;
const RETENTION_DAYS = 7;

interface DeviceDailyQuotaEntry {
  screenshotsUsed: number;
  recordingSecondsUsed: number;
  updatedAt: number;
}

type CaptureQuotaStore = Record<string, Record<string, DeviceDailyQuotaEntry>>;

function getIstDateKey(nowMs = Date.now()): string {
  const ist = new Date(nowMs + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function sanitizeDeviceId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 128);
}

function pruneOldDates(store: CaptureQuotaStore, todayKey: string): CaptureQuotaStore {
  const cutoffMs = Date.parse(`${todayKey}T00:00:00Z`) - RETENTION_DAYS * 86_400_000;
  const next: CaptureQuotaStore = {};
  for (const [dateKey, entries] of Object.entries(store || {})) {
    const parsed = Date.parse(`${dateKey}T00:00:00Z`);
    if (Number.isFinite(parsed) && parsed >= cutoffMs && entries && typeof entries === 'object') {
      next[dateKey] = entries;
    }
  }
  return next;
}

function formatStatus(dateKey: string, entry: DeviceDailyQuotaEntry) {
  const screenshotsUsed = Math.max(0, Math.min(SCREENSHOTS_MAX_PER_DAY, Math.floor(entry.screenshotsUsed || 0)));
  const recordingSecondsUsed = Math.max(
    0,
    Math.min(RECORDING_SECONDS_MAX_PER_DAY, Math.floor(entry.recordingSecondsUsed || 0))
  );
  const screenshotsRemaining = Math.max(0, SCREENSHOTS_MAX_PER_DAY - screenshotsUsed);
  const recordingSecondsRemaining = Math.max(0, RECORDING_SECONDS_MAX_PER_DAY - recordingSecondsUsed);
  return {
    ok: true,
    dateKey,
    screenshotsMax: SCREENSHOTS_MAX_PER_DAY,
    screenshotsUsed,
    screenshotsRemaining,
    recordingSecondsMax: RECORDING_SECONDS_MAX_PER_DAY,
    recordingSecondsUsed,
    recordingSecondsRemaining,
    resetsAt: '12:00 AM IST',
  };
}

function jsonResp(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...NO_STORE_HEADERS,
    },
  });
}

export async function onRequest(context: {
  request: Request;
  env?: AuthEnv;
}): Promise<Response> {
  const { request, env } = context;
  const reqUrl = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
  }

  if (!isSameOriginRequest(request, reqUrl)) {
    return jsonResp({ ok: false, error: 'Cross-origin request denied.' }, 403);
  }

  if (request.method !== 'POST' && request.method !== 'GET') {
    return jsonResp({ ok: false, error: 'Method not allowed.' }, 405);
  }

  let body: Record<string, unknown> = {};
  if (request.method === 'POST') {
    try {
      const parsed = await request.json();
      if (parsed && typeof parsed === 'object') {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return jsonResp({ ok: false, error: 'Invalid JSON payload.' }, 400);
    }
  } else {
    body = {
      action: reqUrl.searchParams.get('action') || 'status',
      deviceId: reqUrl.searchParams.get('deviceId') || '',
    };
  }

  const deviceId = sanitizeDeviceId(body.deviceId);
  if (deviceId.length < 6) {
    return jsonResp({ ok: false, error: 'Valid deviceId is required.' }, 400);
  }

  const action = String(body.action || 'status').trim().toLowerCase();
  const todayKey = getIstDateKey();

  const { rowId, value } = await readSupabaseInternalJson<CaptureQuotaStore>(env, CAPTURE_QUOTA_HEADING);
  const store = pruneOldDates(value && typeof value === 'object' ? value : {}, todayKey);
  if (!store[todayKey]) store[todayKey] = {};

  const current: DeviceDailyQuotaEntry = store[todayKey][deviceId]
    ? {
        screenshotsUsed: Math.max(0, Number(store[todayKey][deviceId].screenshotsUsed || 0)),
        recordingSecondsUsed: Math.max(0, Number(store[todayKey][deviceId].recordingSecondsUsed || 0)),
        updatedAt: Date.now(),
      }
    : { screenshotsUsed: 0, recordingSecondsUsed: 0, updatedAt: Date.now() };

  if (action === 'status') {
    return jsonResp(formatStatus(todayKey, current));
  }

  if (action === 'start_screenshot') {
    if (current.screenshotsUsed >= SCREENSHOTS_MAX_PER_DAY) {
      return jsonResp(
        {
          ...formatStatus(todayKey, current),
          ok: false,
          locked: true,
          code: 'DAILY_SCREENSHOT_LIMIT_REACHED',
          error: 'Daily device limit reached — resets at 12:00 AM IST.',
        },
        429
      );
    }
    current.screenshotsUsed = Math.min(SCREENSHOTS_MAX_PER_DAY, current.screenshotsUsed + 1);
    current.updatedAt = Date.now();
    store[todayKey][deviceId] = current;
    const saved = await writeSupabaseInternalJson(env, CAPTURE_QUOTA_HEADING, rowId, store);
    if (!saved) {
      return jsonResp({ ok: false, error: 'Unable to update capture quota right now.' }, 502);
    }
    const status = formatStatus(todayKey, current);
    return jsonResp({
      ...status,
      unlockMs: SCREENSHOT_UNLOCK_MS,
      remaining: status.screenshotsRemaining,
    });
  }

  if (action === 'start_recording') {
    const remainingSec = Math.max(0, RECORDING_SECONDS_MAX_PER_DAY - current.recordingSecondsUsed);
    if (remainingSec <= 0) {
      return jsonResp(
        {
          ...formatStatus(todayKey, current),
          ok: false,
          locked: true,
          code: 'DAILY_RECORDING_LIMIT_REACHED',
          error: 'Daily device limit reached — resets at 12:00 AM IST.',
        },
        429
      );
    }
    return jsonResp({
      ...formatStatus(todayKey, current),
      remainingSec,
    });
  }

  if (action === 'tick_recording' || action === 'stop_recording') {
    const rawSec = Number(body.elapsedSeconds ?? body.seconds ?? 0);
    const addSec = Number.isFinite(rawSec) ? Math.max(0, Math.min(RECORDING_SECONDS_MAX_PER_DAY, Math.round(rawSec))) : 0;
    if (addSec > 0) {
      current.recordingSecondsUsed = Math.min(RECORDING_SECONDS_MAX_PER_DAY, current.recordingSecondsUsed + addSec);
      current.updatedAt = Date.now();
      store[todayKey][deviceId] = current;
      const saved = await writeSupabaseInternalJson(env, CAPTURE_QUOTA_HEADING, rowId, store);
      if (!saved) {
        return jsonResp({ ok: false, error: 'Unable to persist recording quota right now.' }, 502);
      }
    }
    const status = formatStatus(todayKey, current);
    return jsonResp({
      ...status,
      remainingSec: status.recordingSecondsRemaining,
      locked: status.recordingSecondsRemaining <= 0,
    });
  }

  return jsonResp({ ok: false, error: 'Unknown action.' }, 400);
}
