import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';

// Browser Push & Telegram Bot Notification Service for AsiaFlix Prime
const DEFAULT_LOGO_URL = '/pwa-192x192.png';
const SOUND_MUTE_STORAGE_KEY = 'asiaflix_notif_sound_muted_v1';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let sharedAudioCtx: AudioContext | null = null;
let lastSoundPlayedAt = 0;

export interface TelegramBroadcastResult {
  success: boolean;
  messageId?: number;
  messageIds?: Array<{ chatId: string; messageId?: number }>;
  results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
  error?: string;
}

/**
 * Check or persist user notification sound mute preference
 */
export function isNotificationSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
}

export function setNotificationSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
}

/**
 * Play a crystalline 3-note OTT notification chime (C5 523.25 Hz -> G5 783.99 Hz -> E6 1318.51 Hz)
 * using the Web Audio API with smooth exponential decay (works 100% offline/no MP3 failures).
 */
export function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  if (isNotificationSoundMuted()) return;

  const nowMs = Date.now();
  if (nowMs - lastSoundPlayedAt < 450) return; // Prevent double chime when toast + OS popup fire together
  lastSoundPlayedAt = nowMs;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const startTime = ctx.currentTime;
    const notes: Array<{ freq: number; offset: number; dur: number; peak: number }> = [
      { freq: 523.25, offset: 0, dur: 0.24, peak: 0.14 },     // C5
      { freq: 783.99, offset: 0.09, dur: 0.28, peak: 0.16 },  // G5
      { freq: 1318.51, offset: 0.18, dur: 0.42, peak: 0.18 }, // E6
    ];

    notes.forEach(({ freq, offset, dur, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime + offset);
      gain.gain.setValueAtTime(0.001, startTime + offset);
      gain.gain.exponentialRampToValueAtTime(peak, startTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime + offset);
      osc.stop(startTime + offset + dur + 0.02);
    });
  } catch {
    // Ignore autoplay restriction or Web Audio unavailability gracefully
  }
}

export const LATEST_APP_VERSION = 'v2.6.0';
export const APP_VERSION_STORAGE_KEY = 'asiaflix_app_version';
export const APP_BUILD_HASH_STORAGE_KEY = 'asiaflix_build_hash_v1';

export function computeClientBundleHash(catalogSalt = ''): string {
  if (typeof document === 'undefined') return `${LATEST_APP_VERSION}-ssr`;
  const parts: string[] = [LATEST_APP_VERSION];
  try {
    const scripts = Array.from(document.querySelectorAll('script[src], link[rel="stylesheet"][href]'));
    for (const el of scripts) {
      const ref = el.getAttribute('src') || el.getAttribute('href') || '';
      if (ref) parts.push(ref);
    }
  } catch {
    // ignore DOM read errors
  }
  if (catalogSalt) parts.push(catalogSalt);
  const raw = parts.join('|');
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${LATEST_APP_VERSION}-${(h >>> 0).toString(36)}`;
}

export async function fetchLiveDeploymentMeta(): Promise<{
  version: string;
  buildHash: string;
  apkUrl?: string;
}> {
  const clientFallbackHash = computeClientBundleHash();
  try {
    const res = await fetch('/api/version', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.buildHash === 'string' && data.buildHash.trim()) {
        return {
          version: typeof data.version === 'string' ? data.version : LATEST_APP_VERSION,
          buildHash: `${data.version || LATEST_APP_VERSION}-${data.buildHash.trim()}`,
          apkUrl: typeof data.apkUrl === 'string' ? data.apkUrl : undefined,
        };
      }
    }
  } catch {
    // Fallback cleanly when deployed on static CDN without /api/version
  }
  return {
    version: LATEST_APP_VERSION,
    buildHash: clientFallbackHash,
  };
}

const swUpdateListeners = new Set<(hasUpdate: boolean) => void>();
let swHasWaitingUpdate = false;

function notifySwUpdateAvailable(hasUpdate: boolean): void {
  swHasWaitingUpdate = hasUpdate;
  swUpdateListeners.forEach((cb) => {
    try {
      cb(hasUpdate);
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeServiceWorkerUpdate(cb: (hasUpdate: boolean) => void): () => void {
  swUpdateListeners.add(cb);
  cb(swHasWaitingUpdate);
  return () => {
    swUpdateListeners.delete(cb);
  };
}

/**
 * Register /sw.js for background & closed-tab OS push notifications + periodicSync
 */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (swRegistrationPromise) return swRegistrationPromise;

  swRegistrationPromise = navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then(async (registration) => {
      if (registration.waiting) {
        notifySwUpdateAvailable(true);
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            notifySwUpdateAvailable(true);
          }
        });
      });

      try {
        const target = registration.active || registration.waiting || registration.installing;
        target?.postMessage({
          type: 'CONFIG',
          supabaseUrl: SUPABASE_URL,
          supabaseKey: SUPABASE_ANON_KEY,
        });
      } catch {}

      try {
        const periodicSync = (registration as any).periodicSync;
        if (periodicSync && typeof periodicSync.register === 'function') {
          await periodicSync.register('asiaflix-bg-notifs', {
            minInterval: 15 * 60 * 1000,
          });
        }
      } catch {
        // periodicSync may not be permitted in all browsers
      }

      return registration;
    })
    .catch(() => null);

  return swRegistrationPromise;
}

export async function activateWaitingServiceWorkerAndClearUiCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
          } catch {
            // ignore offline update check error
          }
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          if (reg.installing) {
            reg.installing.postMessage({ type: 'SKIP_WAITING' });
          }
        })
      );
    }
  } catch {
    // ignore SW errors
  }

  try {
    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys.map((key) => {
          const lower = key.toLowerCase();
          // Strictly preserve downloaded offline episodes vault!
          if (lower.includes('offline_vault') || lower.includes('offline-vault')) {
            return Promise.resolve(false);
          }
          return caches.delete(key);
        })
      );
    }
  } catch {
    // ignore Cache Storage errors
  }
}

/**
 * Inform the background Service Worker of notification IDs already shown or read in foreground
 */
export function syncShownIdsToServiceWorker(ids: string[]): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!ids || ids.length === 0) return;

  navigator.serviceWorker.ready
    .then((reg) => {
      reg.active?.postMessage({
        type: 'MARK_SHOWN',
        ids: ids.slice(-300),
      });
    })
    .catch(() => {});
}

// Auto-register Service Worker on app load in browser environments
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerServiceWorker();
}

export const DEFAULT_STREAM_RELEASE_ID = '-1005623977250';
export const DEFAULT_CHAT_SUPPORT_ID = '-1004303101631';
export const CHAT_SUPPORT_BOT_NAME = 'AsiaFlix Prime';
export const OFFICIAL_TELEGRAM_CHANNEL_HANDLE = '@aisaflixprime';
export const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/+yJH68LvfrT9hZDVl';
export const OFFICIAL_TELEGRAM_VIP_GROUP_URL = 'https://t.me/+kdsMdfdfnSA1Zjll';
export const OFFICIAL_STREAM_GROUP_ID = '-1005623977250';
export const OFFICIAL_MAIN_CHANNEL_ID = '-1003730319875';
export const GOOGLE_SHEET_CSV_EXPORT_URL =
  'https://docs.google.com/spreadsheets/d/1uz-4QI_K5VGhWeqgx32jZnZffaB0oTGCpbS9hmxEN8U/export?format=csv';
export const OFFICIAL_RELEASE_CHAT_IDS = [
  OFFICIAL_STREAM_GROUP_ID,
  OFFICIAL_MAIN_CHANNEL_ID,
];

const CLIENT_RELEASE_DEDUP_CACHE = new Map<string, number>();

function isDuplicateClientReleasePost(key: string, windowMs = 30_000): boolean {
  const now = Date.now();
  for (const [k, ts] of CLIENT_RELEASE_DEDUP_CACHE.entries()) {
    if (now - ts > windowMs) CLIENT_RELEASE_DEDUP_CACHE.delete(k);
  }
  const prev = CLIENT_RELEASE_DEDUP_CACHE.get(key);
  if (prev && now - prev < windowMs) return true;
  CLIENT_RELEASE_DEDUP_CACHE.set(key, now);
  return false;
}

export function toTelegram16x9ProxyUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return '';
  if (clean.includes('wsrv.nl')) return clean;
  return `https://wsrv.nl/?url=${encodeURIComponent(clean)}&w=1280&h=720&fit=cover&output=jpg`;
}

export async function setupTelegramWebhook(botToken?: string): Promise<{
  ok: boolean;
  webhookUrl?: string;
  boundCount?: number;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/telegram/setup-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(botToken?.trim() ? { botToken: botToken.trim() } : {}),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      webhookUrl?: string;
      boundCount?: number;
      error?: string;
    };
    return {
      ok: Boolean(data.ok),
      webhookUrl: data.webhookUrl,
      boundCount: data.boundCount,
      error: data.error,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach webhook setup route.',
    };
  }
}

function isEmptyOrSpamTelegramText(raw: string): boolean {
  const clean = (raw || '').trim();
  if (!clean) return true;
  if (/^request\s*:\s*["'""']*\s*$/i.test(clean)) return true;
  if (/^request\s*sent!?$/i.test(clean)) return true;
  if (clean.replace(/[\s"'`:_-]/g, '').length < 3) return true;
  return false;
}

export function resolveReleaseTargetChatIds(primaryChatId?: string): string[] {
  const raw = (primaryChatId || '').trim();
  if (
    !raw ||
    raw.toUpperCase() === 'ALL_OFFICIAL' ||
    raw.toLowerCase() === OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase() ||
    raw === OFFICIAL_STREAM_GROUP_ID
  ) {
    return [...OFFICIAL_RELEASE_CHAT_IDS];
  }
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(
      (p) =>
        p &&
        p !== '9127939787' &&
        p !== DEFAULT_CHAT_SUPPORT_ID &&
        p.toLowerCase() !== OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase()
    );
  if (parts.length === 0) return [...OFFICIAL_RELEASE_CHAT_IDS];
  return Array.from(new Set(parts));
}

export function getResolvedStreamReleaseDestination(settings?: {
  botToken?: string;
  streamBotToken?: string;
  streamReleaseChatId?: string;
  channelId?: string;
}): { token: string; chatId: string; chatIds: string[] } {
  const token = (settings?.streamBotToken || settings?.botToken || '').trim();
  const rawChat = (settings?.streamReleaseChatId || settings?.channelId || '').trim();
  const sanitized = rawChat
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== '9127939787' && s.toLowerCase() !== OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase())
    .join(',');
  const chatId = sanitized || OFFICIAL_STREAM_GROUP_ID;
  return { token, chatId, chatIds: resolveReleaseTargetChatIds(chatId) };
}

export function getResolvedChatSupportDestination(settings?: {
  botToken?: string;
  supportBotToken?: string;
  adminSupportChatId?: string;
}): { token: string; chatId: string; botLabel: string } {
  const token = (settings?.supportBotToken || settings?.botToken || '').trim();
  const rawChat = (settings?.adminSupportChatId || '').trim();
  const lowChat = rawChat.toLowerCase();
  // Never route support/request messages into public stream channels or main channel
  const isBlockedPublicTarget =
    lowChat === OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase() ||
    lowChat === OFFICIAL_TELEGRAM_CHANNEL_URL.toLowerCase() ||
    rawChat === '9127939787' ||
    rawChat === OFFICIAL_STREAM_GROUP_ID ||
    rawChat === OFFICIAL_MAIN_CHANNEL_ID;
  const chatId =
    !rawChat || rawChat === '7817480736' || isBlockedPublicTarget ? DEFAULT_CHAT_SUPPORT_ID : rawChat;
  return { token, chatId, botLabel: CHAT_SUPPORT_BOT_NAME };
}

export async function sendSupportOrRequestTelegramMessage(
  settings: {
    botToken?: string;
    supportBotToken?: string;
    adminSupportChatId?: string;
  } | undefined,
  text: string
): Promise<TelegramBroadcastResult> {
  const cleanText = (text || '').trim();
  if (isEmptyOrSpamTelegramText(cleanText)) {
    return { success: false, error: 'Empty or invalid support request text blocked.' };
  }
  const { token, chatId } = getResolvedChatSupportDestination(settings);
  try {
    const resp = await fetch('/api/telegram/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId,
        text: cleanText,
        ...(token ? { botToken: token } : {}),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      messageId?: number;
      error?: string;
    };
    if (data.ok) {
      return { success: true, messageId: data.messageId };
    }
    if (!token) {
      return {
        success: false,
        error: data.error || `Unable to deliver message to ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
      };
    }
  } catch {
    if (!token) {
      return {
        success: false,
        error: `Unable to reach built-in Telegram endpoint for ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
      };
    }
  }

  if (token) {
    return sendTelegramBroadcast(token, chatId, cleanText);
  }
  return {
    success: false,
    error: `Unable to deliver message to ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
  };
}

/**
 * Send official broadcast message via server multi-token proxy (or direct Telegram Bot API fallback)
 */
export async function sendTelegramBroadcast(
  botToken: string,
  channelId: string,
  text: string,
  buttonText?: string,
  buttonUrl?: string
): Promise<TelegramBroadcastResult> {
  if (isEmptyOrSpamTelegramText(text)) {
    return { success: false, error: 'Broadcast text cannot be empty or spam.' };
  }

  const cleanToken = (botToken || '').trim();
  const cleanChannel =
    (channelId || '').trim().toLowerCase() === OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase()
      ? OFFICIAL_STREAM_GROUP_ID
      : (channelId || '').trim() || OFFICIAL_STREAM_GROUP_ID;
  const replyMarkup =
    buttonText && buttonUrl
      ? {
          inline_keyboard: [
            [
              {
                text: buttonText,
                url: buttonUrl,
              },
            ],
          ],
        }
      : undefined;

  const isSupportDestination = cleanChannel === DEFAULT_CHAT_SUPPORT_ID;

  try {
    const proxyEndpoint = isSupportDestination ? '/api/telegram/support' : '/api/telegram/release';
    const proxyBody = isSupportDestination
      ? {
          chatId: cleanChannel,
          text,
          ...(cleanToken ? { botToken: cleanToken } : {}),
        }
      : {
          chatId: cleanChannel,
          chatIds: resolveReleaseTargetChatIds(cleanChannel),
          caption: text,
          text,
          ...(replyMarkup ? { replyMarkup } : {}),
          ...(cleanToken ? { botToken: cleanToken } : {}),
        };

    const proxyRes = await fetch(proxyEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(proxyBody),
    });
    const proxyData = (await proxyRes.json().catch(() => ({}))) as {
      ok?: boolean;
      messageId?: number;
      messageIds?: Array<{ chatId: string; messageId?: number }>;
      results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
      error?: string;
    };
    if (proxyData.ok) {
      return {
        success: true,
        messageId: proxyData.messageId,
        messageIds: proxyData.messageIds,
        results: proxyData.results,
      };
    }
    if (!cleanToken) {
      return { success: false, error: proxyData.error || 'Built-in Telegram broadcast failed.' };
    }
  } catch {
    if (!cleanToken) {
      return { success: false, error: 'Network error reaching built-in Telegram broadcast route.' };
    }
  }

  try {
    const targetId = isSupportDestination ? cleanChannel : resolveReleaseTargetChatIds(cleanChannel)[0];
    const payload: Record<string, unknown> = {
      chat_id: targetId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: isSupportDestination,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    };

    const response = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (data.ok) {
      return { success: true, messageId: data.result?.message_id };
    } else {
      return { success: false, error: data.description || 'Failed to send message via Telegram Bot API.' };
    }
  } catch (err: any) {
    console.error('Telegram broadcast error:', err);
    return { success: false, error: err.message || 'Network error reaching Telegram API.' };
  }
}

export interface BrandedEpisodePostPayload {
  title: string;
  episodeNumber?: number | string;
  episodeRangeLabel?: string;
  totalEpisodesCount?: number;
  seasonNumber?: number;
  isMovie?: boolean;
  isFinalEpisode?: boolean;
  isCompleteSeries?: boolean;
  audioLabel?: string;
  totalEpisodesText?: string;
  genres?: string;
  hashtags?: string[];
  cast?: string[];
  slug?: string;
  ageRating?: string;
  statusText?: string;
  storyline?: string;
  synopsis?: string;
  rating?: number | string;
  releaseYear?: number | string;
  imageUrl?: string;
  watchUrl: string;
  installUrl?: string;
  channelLink?: string;
  logoUrl?: string;
}

export function stripRawMediaUrls(str?: string): string {
  if (!str) return '';
  return String(str)
    .replace(/https?:\/\/[^\s"'<>]+/gi, ' ')
    .replace(
      /\b(?:huggingface\.co|hf\.co|ok\.ru|odnoklassniki\.ru|vk\.com|vkvideo\.ru|archive\.org|catbox\.moe|streamtape\.|dood\.|filemoon\.)[^\s"'<>]*/gi,
      ' '
    )
    .replace(/\b(?:HD|FD|OS|OD|ES|CS|AFM)\s*\d*\s*[:=\-]\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeTelegramHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function loadImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl || (!/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith('/') && !cleanUrl.startsWith('data:'))) {
    return null;
  }

  const tryLoad = (targetSrc: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      const timer = window.setTimeout(() => resolve(null), 5500);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = targetSrc;
    });

  const isLocalOrigin =
    typeof window !== 'undefined' &&
    Boolean(window.location?.origin) &&
    cleanUrl.startsWith(`${window.location.origin}/`);
  if (cleanUrl.startsWith('/') || cleanUrl.startsWith('data:') || isLocalOrigin) {
    return await tryLoad(cleanUrl);
  }

  const candidates = [
    `https://wsrv.nl/?url=${encodeURIComponent(cleanUrl)}&w=1280&h=720&fit=cover&output=jpg`,
    `/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`,
    `/api/okru-proxy?url=${encodeURIComponent(cleanUrl)}`,
    cleanUrl,
  ];

  for (const candidate of candidates) {
    try {
      const loaded = await tryLoad(candidate);
      if (loaded) return loaded;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function drawLeafBoxRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number
) {
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

async function loadTransparentOfficialLogoCanvas(logoUrl?: string): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null;
  const candidates = Array.from(
    new Set([logoUrl?.trim() || '', '/logo-watermark.png', '/pwa-512x512.png'].filter(Boolean))
  );
  for (const cand of candidates) {
    const img = await loadImageForCanvas(cand);
    if (!img || img.width <= 0 || img.height <= 0) continue;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const cctx = c.getContext('2d', { willReadFrequently: true });
      if (!cctx) continue;
      cctx.drawImage(img, 0, 0, c.width, c.height);
      const id = cctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const maxC = Math.max(d[i], d[i + 1], d[i + 2]);
        if (maxC < 85) {
          d[i + 3] = 0;
        }
      }
      cctx.putImageData(id, 0, 0);
      return c;
    } catch {
      // Fallback cleanly if image is tainted
    }
  }
  return null;
}

function drawVertical3DAsiaFlixLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  sphereRadius: number
) {
  ctx.save();
  const cx = centerX;
  const cy = topY + sphereRadius;
  const r = sphereRadius;

  // Draw 3D swirling sphere with TRUE transparent rounded-triangle center cutout on temp canvas
  const pad = 12;
  const size = Math.ceil((r + pad) * 2);
  const sCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (sCanvas) {
    sCanvas.width = size;
    sCanvas.height = size;
    const sc = sCanvas.getContext('2d');
    if (sc) {
      const scx = size / 2;
      const scy = size / 2;

      sc.save();
      sc.beginPath();
      sc.arc(scx, scy, r, 0, Math.PI * 2);
      sc.clip();

      // Ribbon 1: Crimson core swirl
      const coreG = sc.createLinearGradient(scx - r, scy - r, scx + r, scy + r);
      coreG.addColorStop(0, '#FF5500');
      coreG.addColorStop(0.5, '#F43F5E');
      coreG.addColorStop(1, '#9D0B3C');
      sc.fillStyle = coreG;
      sc.fillRect(scx - r, scy - r, r * 2, r * 2);

      // Ribbon 2: Orange top sweeping arc
      const orbOrange = sc.createLinearGradient(scx - r * 0.5, scy - r, scx + r, scy);
      orbOrange.addColorStop(0, '#FF7A00');
      orbOrange.addColorStop(0.55, '#FF5500');
      orbOrange.addColorStop(1, '#F43F5E');
      sc.fillStyle = orbOrange;
      sc.beginPath();
      sc.moveTo(scx - r * 0.1, scy - r * 1.02);
      sc.bezierCurveTo(scx + r * 0.68, scy - r * 1.02, scx + r * 1.05, scy - r * 0.45, scx + r * 1.02, scy + r * 0.08);
      sc.bezierCurveTo(scx + r * 0.55, scy - r * 0.28, scx + r * 0.15, scy - r * 0.45, scx - r * 0.1, scy - r * 1.02);
      sc.closePath();
      sc.fill();

      // Ribbon 3: Magenta lower swirling fold
      const orbMagenta = sc.createLinearGradient(scx + r, scy - r * 0.2, scx - r, scy + r);
      orbMagenta.addColorStop(0, '#F43F5E');
      orbMagenta.addColorStop(0.55, '#D946EF');
      orbMagenta.addColorStop(1, '#A21CAF');
      sc.fillStyle = orbMagenta;
      sc.beginPath();
      sc.moveTo(scx + r * 0.98, scy - r * 0.12);
      sc.bezierCurveTo(scx + r * 1.05, scy + r * 0.68, scx + r * 0.45, scy + r * 1.08, scx - r * 0.82, scy + r * 0.55);
      sc.bezierCurveTo(scx - r * 0.35, scy + r * 0.65, scx + r * 0.35, scy + r * 0.45, scx + r * 0.98, scy - r * 0.12);
      sc.closePath();
      sc.fill();
      sc.restore();

      // Cut out transparent rounded-triangle center (zero white triangle)
      sc.save();
      sc.globalCompositeOperation = 'destination-out';
      sc.fillStyle = '#000';
      const triL = scx - r * 0.24;
      const triR = scx + r * 0.38;
      const triH = r * 0.36;
      sc.beginPath();
      sc.moveTo(triL, scy - triH + 3);
      sc.quadraticCurveTo(triL, scy - triH, triL + 4, scy - triH + 2);
      sc.lineTo(triR - 2, scy - 3);
      sc.quadraticCurveTo(triR + 2, scy, triR - 2, scy + 3);
      sc.lineTo(triL + 4, scy + triH - 2);
      sc.quadraticCurveTo(triL, scy + triH, triL, scy + triH - 3);
      sc.closePath();
      sc.fill();
      sc.restore();

      ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(sCanvas, cx - scx, cy - scy);
    }
  }

  // Wordmark: bold white "AsiaFlix" below sphere
  const wordY = cy + r + 20;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AsiaFlix', cx, wordY);

  // Crimson "— P R I M E —" flanked by horizontal lines
  const primeY = wordY + 19;
  ctx.font = '900 10.5px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  ctx.fillStyle = '#ff2a5f';
  ctx.fillText('P  R  I  M  E', cx, primeY);

  const lineW = 16;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ff2a5f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 46 - lineW, primeY);
  ctx.lineTo(cx - 46, primeY);
  ctx.moveTo(cx + 46, primeY);
  ctx.lineTo(cx + 46 + lineW, primeY);
  ctx.stroke();

  ctx.restore();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function formatTitleWithUniqueYear(rawTitle: string, releaseYear?: number | string): string {
  const cleanTitle = (stripRawMediaUrls(rawTitle) || rawTitle || '').trim();
  const yrStr = releaseYear ? String(releaseYear).trim() : '';
  if (!yrStr) return cleanTitle;
  const escapedYr = yrStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`\\(${escapedYr}\\)|\\b${escapedYr}$`).test(cleanTitle)) {
    return cleanTitle;
  }
  return `${cleanTitle} (${yrStr})`;
}

function buildBannerEpisodePillText(payload: BrandedEpisodePostPayload): string {
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();

  if (payload.isMovie || combined.includes('movie')) {
    return 'FULL MOVIE';
  }
  if (payload.isCompleteSeries || combined.includes('complete')) {
    return 'COMPLETE';
  }
  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPadded = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPadded = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return `EPISODE ${startPadded} - ${endPadded}`;
  }
  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    return `EPISODE ${parseInt(singleMatch[1], 10)}`;
  }
  if (payload.isFinalEpisode) {
    return 'COMPLETE';
  }
  return 'NOW STREAMING';
}

const NON_GENRE_NOISE_SET = new Set([
  'hindi dubbed',
  'hindi fan dubbed',
  'fan dubbed',
  'original / eng sub',
  'original',
  'eng sub',
  'dual audio',
  '1080p',
  '1080p fhd',
  'fhd',
  'hd',
  'now streaming',
  'completed',
  'ongoing',
  'asiaflix exclusive',
  'asiaflix prime',
  'vip',
  'vip pick',
  'other series',
]);

function buildTopGenresLine(payload: BrandedEpisodePostPayload): string {
  const rawList: string[] = [];
  if (payload.genres) {
    rawList.push(...stripRawMediaUrls(payload.genres).split(/[,;|/•\n]+/));
  }
  if (Array.isArray(payload.hashtags)) {
    rawList.push(...payload.hashtags);
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawList) {
    const token = stripRawMediaUrls(item)
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!token || token.length < 2 || token.length > 26) continue;
    if (/https?:\/\/|\.com|\.dev|\.org/i.test(token)) continue;
    const key = token.toLowerCase();
    if (
      NON_GENRE_NOISE_SET.has(key) ||
      key.includes('dubbed') ||
      key.includes('eng sub') ||
      /^\d{4}$/.test(key)
    ) {
      continue;
    }
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(token);
      if (cleaned.length >= 2) break;
    }
  }
  return cleaned.length > 0 ? cleaned.join(', ') : 'Asian Drama';
}

function buildSpacedTelegramTitle(rawTitle: string, releaseYear?: number | string): string {
  const titled = formatTitleWithUniqueYear(rawTitle, releaseYear).toUpperCase();
  const words = titled.split(/\s+/).filter(Boolean);
  return words.map((w) => w.split('').join(' ')).join('   ');
}

function buildSpacedSeasonEpisodeLine(payload: BrandedEpisodePostPayload): string {
  const seasonPrefix = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();

  if (payload.isMovie || combined.includes('movie')) {
    return 'F u l l   M o v i e  ·  1 0 8 0 p';
  }
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    combined.includes('complete') ||
    (!payload.episodeRangeLabel &&
      Boolean(payload.totalEpisodesCount) &&
      Number(payload.episodeNumber) >= Number(payload.totalEpisodesCount) &&
      Number(payload.totalEpisodesCount) > 1);
  if (isComplete) {
    return `${seasonPrefix} · C o m p l e t e   S e r i e s`;
  }

  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPad = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPad = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return `${seasonPrefix} · E p i s o d e  ${startPad} - ${endPad}`;
  }

  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    const pad = String(parseInt(singleMatch[1], 10)).padStart(2, '0');
    return `${seasonPrefix} · E p i s o d e  ${pad}`;
  }

  return `${seasonPrefix} · N o w   S t r e a m i n g`;
}

const INVALID_CAST_PLACEHOLDERS = new Set([
  'asiaflix exclusive',
  'asiaflix prime',
  'top asian cast',
  'unknown',
  'n/a',
  'na',
  'none',
  'cast',
  'tbd',
]);

function formatTopTwoCastNames(cast?: string[]): string {
  if (!Array.isArray(cast) || cast.length === 0) return 'Top Asian Cast';
  const expanded = cast.flatMap((entry) =>
    String(entry || '')
      .replace(/^(?:starring|lead cast|cast)\s*[:\-]\s*/i, '')
      .split(/[,;|•\n/]+/)
  );
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const rawItem of expanded) {
    const clean = rawItem
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2 || INVALID_CAST_PLACEHOLDERS.has(clean.toLowerCase())) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(clean);
      if (cleaned.length >= 2) break;
    }
  }
  return cleaned.length > 0 ? cleaned.join(', ') : 'Top Asian Cast';
}

function buildCanonicalWatchInAppUrl(payload: BrandedEpisodePostPayload): string {
  const fallbackSlug =
    (payload.slug || '')
      .trim() ||
    (stripRawMediaUrls(payload.title) || payload.title || 'series')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') ||
    'series';

  const rawEp = String(payload.episodeRangeLabel || payload.episodeNumber || '1');
  const epMatch = rawEp.match(/(\d+)/);
  const fallbackEp = epMatch ? epMatch[1] : '1';

  try {
    const parsed = new URL(payload.watchUrl || 'https://asiaflixprime.pages.dev/');
    const seriesParam = parsed.searchParams.get('series') || fallbackSlug;
    const epParam = parsed.searchParams.get('ep') || fallbackEp;
    return `https://asiaflixprime.pages.dev/?app_mode=1&series=${encodeURIComponent(seriesParam)}&ep=${encodeURIComponent(epParam)}`;
  } catch {
    return `https://asiaflixprime.pages.dev/?app_mode=1&series=${encodeURIComponent(fallbackSlug)}&ep=${encodeURIComponent(fallbackEp)}`;
  }
}

function buildBrandedTelegramCaptionAndMarkup(payload: BrandedEpisodePostPayload): {
  caption: string;
  replyMarkupObj: { inline_keyboard: Array<Array<{ text: string; url: string }>> };
  watchInAppUrl: string;
  isMoviePost: boolean;
} {
  const spacedTitleWithYear = buildSpacedTelegramTitle(payload.title, payload.releaseYear);
  const spacedSeasonEpisodeLine = buildSpacedSeasonEpisodeLine(payload);
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');

  const audioLabel = stripRawMediaUrls(payload.audioLabel) || 'Hindi Dubbed';
  const rawRatingStr = String(payload.rating ?? '8.5').replace(/\/10/g, '').trim() || '8.5';
  const ageRating = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const top2CastNames = formatTopTwoCastNames(payload.cast);
  const watchInAppUrl = buildCanonicalWatchInAppUrl(payload);
  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl = OFFICIAL_TELEGRAM_CHANNEL_URL;
  const vipGroupUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;

  const caption = [
    `🎬 ${escapeTelegramHtml(spacedTitleWithYear)}`,
    escapeTelegramHtml(spacedSeasonEpisodeLine),
    '',
    '-_--_--_--_--_--_--_--_--_--_--_--_--_-',
    '',
    `🔊 ${escapeTelegramHtml(audioLabel)} • 1080p FHD`,
    `⭐️ ${escapeTelegramHtml(rawRatingStr)}/10 • 🔞 ${escapeTelegramHtml(ageRating)}`,
    `👥 ${escapeTelegramHtml(top2CastNames)}`,
    '',
    '-_--_--_--_--_--_--_--_--_--_--_--_--_-',
    '',
    `▶️ <a href="${escapeTelegramHtml(watchInAppUrl)}">${isMoviePost ? 'WATCH FULL MOVIE IN APP' : 'WATCH EPISODE IN APP'}</a>`,
    '',
    `📲 <a href="${escapeTelegramHtml(installUrl)}">Install Official App</a>`,
    '',
    `📢 <a href="${escapeTelegramHtml(channelUrl)}">AsiaFlix Prime</a> • 👑 <a href="${escapeTelegramHtml(vipGroupUrl)}">VIP Group</a>`,
    '',
    'AsiaFlix Prime ✦',
  ].join('\n');

  const replyMarkupObj = {
    inline_keyboard: [
      [
        { text: '📲 Install App', url: installUrl },
        { text: '📢 Join Official Channel', url: channelUrl },
      ],
    ],
  };

  return { caption, replyMarkupObj, watchInAppUrl, isMoviePost };
}

export async function renderBrandedEpisodeBannerBlob(
  payload: BrandedEpisodePostPayload
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Base obsidian-crimson gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 1280, 720);
  bgGrad.addColorStop(0, '#07070c');
  bgGrad.addColorStop(0.55, '#190811');
  bgGrad.addColorStop(1, '#08080c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1280, 720);

  // 2. Always draw crisp full-bleed 16:9 widescreen frame (fit=cover)
  const bgImg = payload.imageUrl ? await loadImageForCanvas(payload.imageUrl) : null;
  if (bgImg && bgImg.width > 0 && bgImg.height > 0) {
    const coverScale = Math.max(1280 / bgImg.width, 720 / bgImg.height);
    const cw = bgImg.width * coverScale;
    const ch = bgImg.height * coverScale;
    ctx.drawImage(bgImg, (1280 - cw) / 2, (720 - ch) / 2, cw, ch);
  }

  // 3. Smooth bottom dark gradient scrim + subtle top edge scrim for crisp white typography
  const bottomScrim = ctx.createLinearGradient(0, 310, 0, 720);
  bottomScrim.addColorStop(0, 'rgba(5,5,9,0)');
  bottomScrim.addColorStop(0.42, 'rgba(5,5,9,0.52)');
  bottomScrim.addColorStop(0.76, 'rgba(5,5,9,0.86)');
  bottomScrim.addColorStop(1, 'rgba(4,4,8,0.97)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, 310, 1280, 410);

  const topScrim = ctx.createLinearGradient(0, 0, 0, 160);
  topScrim.addColorStop(0, 'rgba(5,5,9,0.68)');
  topScrim.addColorStop(1, 'rgba(5,5,9,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, 1280, 160);

  // 4. Top-Left: Exact 3D Swirling Ribbon Sphere Logo (Transparent Center Cutout, Zero Black Box)
  const cleanOfficialLogo = await loadTransparentOfficialLogoCanvas(payload.logoUrl);
  if (cleanOfficialLogo && cleanOfficialLogo.width > 0 && cleanOfficialLogo.height > 0) {
    ctx.save();
    const logoDrawW = 128;
    const logoDrawH = Math.round((cleanOfficialLogo.height / cleanOfficialLogo.width) * logoDrawW);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(cleanOfficialLogo, 34, 20, logoDrawW, logoDrawH);
    ctx.restore();
  } else {
    drawVertical3DAsiaFlixLogoOnCanvas(ctx, 88, 22, 34);
  }

  // Helper to paint Whitish-Reddish Mixed Flame Frosted Glass pills ("NEW RELEASE", "IN HINDI DUBBED", "WATCH NOW")
  const paintFrostedGlassPill = (
    gx: number,
    gy: number,
    gw: number,
    gh: number,
    radius: number,
    _accentHex = 'rgba(244, 63, 94, 0.52)'
  ) => {
    ctx.save();
    // Warm crimson-flame outer glow
    ctx.shadowColor = 'rgba(244, 63, 94, 0.65)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;

    // Multi-stop Whitish-Reddish Mixed Flame Frosted Glass gradient
    const flameGlassGrad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    flameGlassGrad.addColorStop(0.0, 'rgba(255, 240, 245, 0.34)');
    flameGlassGrad.addColorStop(0.45, 'rgba(244, 63, 94, 0.52)');
    flameGlassGrad.addColorStop(1.0, 'rgba(255, 100, 50, 0.48)');
    ctx.fillStyle = flameGlassGrad;
    drawRoundedRectPath(ctx, gx, gy, gw, gh, radius);
    ctx.fill();

    // Top-half specular white glass reflection overlay
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const topGloss = ctx.createLinearGradient(gx, gy, gx, gy + gh * 0.52);
    topGloss.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    topGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = topGloss;
    drawRoundedRectPath(ctx, gx + 1.5, gy + 1.5, gw - 3, gh * 0.5, Math.max(4, radius - 2));
    ctx.fill();

    // Bright 1.5px whitish-rose glass border
    ctx.strokeStyle = 'rgba(255, 225, 232, 0.78)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, gx, gy, gw, gh, radius);
    ctx.stroke();
    ctx.restore();
  };

  // 5. Top-Right: Whitish-Reddish Flame Glass Audio Badge + Exact Red/White 18+ Leaf-Box Logo
  const rawAudioLow = (payload.audioLabel || 'Hindi Dubbed').toLowerCase();
  const audioPillText = rawAudioLow.includes('fan')
    ? 'HINDI FAN DUBBED'
    : rawAudioLow.includes('orig') || rawAudioLow.includes('sub')
    ? 'ORIGINAL • ENG SUB'
    : 'IN HINDI DUBBED';

  ctx.save();
  ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
  const metrics = ctx.measureText(audioPillText);
  const pillW = Math.min(360, metrics.width + 44);
  const pillH = 42;
  const pillX = 1280 - 38 - pillW;
  const pillY = 30;

  paintFrostedGlassPill(pillX, pillY, pillW, pillH, 21);

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 8;
  ctx.fillText(audioPillText, pillX + 22, pillY + pillH / 2 + 1);
  ctx.restore();

  // Exact Red & White "18+" Leaf-Box Logo with external matching red "+"
  const rawAgeStr = String(payload.ageRating || '').trim();
  const is18PlusContent =
    rawAgeStr.includes('18') ||
    /adult/i.test(rawAgeStr) ||
    /\bA\s*\(/i.test(rawAgeStr) ||
    rawAgeStr.toUpperCase() === 'A';
  if (is18PlusContent) {
    ctx.save();
    const boxSize = 48;
    const bx = pillX - boxSize - 24;
    const by = 27;

    ctx.shadowColor = 'rgba(229, 9, 20, 0.72)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#E50914';
    // Leaf-squircle: rounded Top-Left/Bottom-Right/Bottom-Left, sharp Top-Right
    drawLeafBoxRectPath(ctx, bx, by, boxSize, boxSize, 14, 3, 14, 14);
    ctx.fill();

    // Subtle crisp glass sheen inside red box
    ctx.shadowBlur = 0;
    const boxSheen = ctx.createLinearGradient(bx, by, bx, by + boxSize);
    boxSheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    boxSheen.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    ctx.fillStyle = boxSheen;
    drawLeafBoxRectPath(ctx, bx, by, boxSize, boxSize, 14, 3, 14, 14);
    ctx.fill();

    // Bold pure white "18" centered inside the box
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('18', bx + boxSize / 2, by + boxSize / 2 + 2);

    // Matching crimson-red "+" positioned right outside the top-right corner
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#E50914';
    ctx.font = '900 24px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('+', bx + boxSize + 2, by + 6);
    ctx.restore();
  }

  // 6. Bottom-Left Exact Typography Layout (No Orange Box):
  //    (a) Small frosted-glass eyebrow tag
  //    (b) Bold pure white headline: "FULL MOVIE" / "EPISODE 01" / "COMPLETE SERIES"
  //    (c) Clean metadata line directly underneath headline
  const leftMargin = 44;
  const rawRangeLow = (payload.episodeRangeLabel || '').toLowerCase();
  const isMoviePostBadge = Boolean(payload.isMovie || rawRangeLow.includes('movie'));
  const isCompleteBadge = Boolean(
    payload.isCompleteSeries ||
      rawRangeLow.includes('complete') ||
      (!isMoviePostBadge &&
        !payload.episodeRangeLabel &&
        payload.totalEpisodesCount &&
        Number(payload.episodeNumber) >= Number(payload.totalEpisodesCount) &&
        Number(payload.totalEpisodesCount) > 1)
  );
  const headlineText = isMoviePostBadge
    ? 'FULL MOVIE'
    : isCompleteBadge
    ? 'COMPLETE SERIES'
    : payload.isFinalEpisode
    ? 'FINAL EPISODE'
    : (() => {
        const rangeM = (payload.episodeRangeLabel || '').match(/(\d+)\s*[-–to]+\s*(\d+)/i);
        if (rangeM) {
          return `EPISODE ${String(parseInt(rangeM[1], 10)).padStart(2, '0')} - ${String(parseInt(rangeM[2], 10)).padStart(2, '0')}`;
        }
        const singleNum = parseInt(String(payload.episodeNumber || '1').replace(/\D/g, ''), 10) || 1;
        return `EPISODE ${String(singleNum).padStart(2, '0')}`;
      })();

  // Small frosted eyebrow tag ("🎬 NEW RELEASE")
  const tagText = '🎬 NEW RELEASE';
  ctx.save();
  ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
  const tagW = ctx.measureText(tagText).width + 26;
  const tagY = 552;
  paintFrostedGlassPill(leftMargin, tagY, tagW, 28, 14, 'rgba(244, 63, 94, 0.24)');
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, leftMargin + 13, tagY + 15);
  ctx.restore();

  // Bold white headline directly on gradient scrim (zero orange box)
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillText(headlineText, leftMargin, 636);
  ctx.restore();

  // Clean subtitle metadata line directly underneath headline
  const titleHashBase =
    (stripRawMediaUrls(payload.title) || payload.title || 'AsiaFlix')
      .replace(/[^a-zA-Z0-9]+/g, '')
      .slice(0, 22) || 'AsiaFlix';
  const seriesHashtag =
    Array.isArray(payload.hashtags) && payload.hashtags[0]?.trim()
      ? `#${payload.hashtags[0].replace(/^#+/, '').replace(/\s+/g, '')}`
      : `#${titleHashBase}`;
  const castLine = formatTopTwoCastNames(payload.cast);
  const ageMeta = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const yearMeta = String(payload.releaseYear || '2026').trim();
  const fullMetaLine = `${seriesHashtag}, ${castLine} • ${ageMeta} • ${yearMeta} • asiaflixprime.pages.dev`;

  ctx.save();
  ctx.fillStyle = 'rgba(235, 238, 248, 0.92)';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 10;
  ctx.fillText(fullMetaLine, leftMargin, 672, 870);
  ctx.restore();

  // 7. Bottom-Right: Sleek Frosted Glassmorphic "▶ WATCH NOW" Button
  ctx.save();
  const watchBtnW = 266;
  const watchBtnH = 60;
  const watchBtnX = 1280 - 42 - watchBtnW;
  const watchBtnY = 620;
  const watchBtnR = 30;

  paintFrostedGlassPill(watchBtnX, watchBtnY, watchBtnW, watchBtnH, watchBtnR, 'rgba(244, 63, 94, 0.28)');

  const labelText = 'WATCH NOW';
  ctx.font = '900 20px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  const labelW = ctx.measureText(labelText).width;
  const iconSize = 16;
  const iconTextGap = 11;
  const totalInnerW = iconSize + iconTextGap + labelW;
  const innerStartX = watchBtnX + (watchBtnW - totalInnerW) / 2;
  const centerY = watchBtnY + watchBtnH / 2;

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(innerStartX, centerY - 9);
  ctx.lineTo(innerStartX + iconSize, centerY);
  ctx.lineTo(innerStartX, centerY + 9);
  ctx.closePath();
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, innerStartX + iconSize + iconTextGap, centerY + 1);
  ctx.restore();

  return await new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export async function sendBrandedTelegramEpisodePost(
  botToken: string,
  channelId: string,
  payload: BrandedEpisodePostPayload
): Promise<TelegramBroadcastResult> {
  const cleanToken = (botToken || '').trim();
  const cleanChannel = (channelId || '').trim() || OFFICIAL_STREAM_GROUP_ID;
  const { caption, replyMarkupObj, watchInAppUrl, isMoviePost } = buildBrandedTelegramCaptionAndMarkup(payload);
  const replyMarkup = JSON.stringify(replyMarkupObj);
  const targetChatIds = resolveReleaseTargetChatIds(cleanChannel);
  const primaryTarget = targetChatIds[0] || cleanChannel;

  const dedupKey = `branded|${targetChatIds.slice().sort().join(',')}|${payload.title.trim().toLowerCase()}|${String(payload.episodeRangeLabel || payload.episodeNumber || 'movie')}|${payload.audioLabel || ''}`;
  if (isDuplicateClientReleasePost(dedupKey)) {
    return { success: true };
  }

  try {
    const bannerBlob = await renderBrandedEpisodeBannerBlob(payload);

    let imageBase64 = '';
    if (bannerBlob) {
      imageBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(bannerBlob);
      });
    }

    try {
      const proxyRes = await fetch('/api/telegram/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: toTelegram16x9ProxyUrl(payload.imageUrl) || payload.imageUrl,
          replyMarkup: replyMarkupObj,
          ...(cleanToken ? { botToken: cleanToken } : {}),
        }),
      });
      const proxyData = (await proxyRes.json().catch(() => ({}))) as {
        ok?: boolean;
        messageId?: number;
        messageIds?: Array<{ chatId: string; messageId?: number }>;
        results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
        error?: string;
      };
      if (proxyData.ok) {
        return {
          success: true,
          messageId: proxyData.messageId,
          messageIds: proxyData.messageIds,
          results: proxyData.results,
        };
      }
      if (!cleanToken) {
        return { success: false, error: proxyData.error || 'Built-in Telegram release endpoint failed.' };
      }
    } catch {
      if (!cleanToken) {
        return { success: false, error: 'Network error reaching built-in Telegram release endpoint.' };
      }
    }

    void watchInAppUrl;
    void isMoviePost;

    if (bannerBlob && cleanToken) {
      const formData = new FormData();
      formData.append('chat_id', primaryTarget);
      formData.append('photo', bannerBlob, 'asiaflix-stream-poster.png');
      formData.append('caption', caption);
      formData.append('parse_mode', 'HTML');
      formData.append('reply_markup', replyMarkup);

      try {
        const res = await fetch(`https://api.telegram.org/bot${cleanToken}/sendPhoto`, {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (data.ok) {
          return { success: true, messageId: data.result?.message_id };
        }
      } catch {
        // fall through to URL / HTML message fallbacks
      }
    }

    // Fallback 1: sendPhoto by direct image URL
    if (cleanToken && payload.imageUrl && /^https?:\/\//i.test(payload.imageUrl)) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${cleanToken}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: primaryTarget,
            photo: payload.imageUrl,
            caption,
            parse_mode: 'HTML',
            reply_markup: replyMarkupObj,
          }),
        });
        const data = await res.json();
        if (data.ok) {
          return { success: true, messageId: data.result?.message_id };
        }
      } catch {
        // fall through to HTML text fallback
      }
    }

    // Fallback 2: guaranteed formatted HTML sendMessage
    return await sendTelegramBroadcast(cleanToken, primaryTarget, caption, '▶️ Watch Now in HD', payload.watchUrl);
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error posting branded Telegram update.' };
  }
}

export const ANNOUNCED_STREAMS_STORAGE_KEY = 'asiaflix_announced_streams_v3';

export interface UnannouncedStreamEntry {
  streamKey: string;
  dramaId: string;
  title: string;
  releaseYear: number;
  isMovie: boolean;
  epNum: number;
  audioLabel: string;
  genres: string;
  ageRating: string;
  rating: number;
  statusText: string;
  storyline: string;
  imageUrl: string;
  watchUrl: string;
  cast?: string[];
  hashtags?: string[];
  slug?: string;
}

export function getAnnouncedStreamMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ANNOUNCED_STREAMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markStreamAnnounced(streamKey: string): void {
  if (typeof window === 'undefined' || !streamKey) return;
  try {
    const map = getAnnouncedStreamMap();
    map[streamKey] = Date.now();
    localStorage.setItem(ANNOUNCED_STREAMS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function detectUnannouncedSheetStreams(
  dramas: Array<{
    id: string;
    title: string;
    releaseYear?: number;
    category?: string;
    tags?: string[];
    cast?: string[];
    ageRating?: string;
    rating?: number;
    statusText?: string;
    synopsis?: string;
    groupPostUrl?: string;
    groupPostImage?: string;
    heroBanner2?: string;
    thumbnailUrl?: string;
    episodeThumbnails?: Record<number, string>;
    heroBanner?: string;
    backdrop?: string;
    poster?: string;
    isMovie?: boolean;
    movieStreamLink?: string;
    movieFanDubStreamLink?: string;
    movieEngSubStreamLink?: string;
    episodes?: Array<{
      episodeNumber: number | string;
      audio: string;
      thumbnailUrl?: string;
      streamLink?: string;
      hindiFanDubStreamLink?: string;
      engSubStreamLink?: string;
    }>;
  }>
): UnannouncedStreamEntry[] {
  const announced = getAnnouncedStreamMap();
  const origin = 'https://asiaflixprime.pages.dev';
  const unannounced: UnannouncedStreamEntry[] = [];

  for (const d of dramas) {
    if (!d?.id || !d?.title) continue;
    const slug = (d.title || '')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || d.id;
    const poster16x9 =
      d.thumbnailUrl || d.heroBanner2 || d.heroBanner || d.backdrop || d.poster || DEFAULT_LOGO_URL;
    const cleanTagsForGenres = (d.tags || []).filter(
      (t) =>
        t &&
        !NON_GENRE_NOISE_SET.has(t.trim().toLowerCase()) &&
        !/dubbed|eng sub/i.test(t)
    );
    const genres =
      (cleanTagsForGenres.length > 0 ? cleanTagsForGenres.slice(0, 2).join(', ') : d.category) || 'Asian Drama';

    const eps = Array.isArray(d.episodes) ? d.episodes : [];
    for (const ep of eps) {
      const epMatch = String(ep.episodeNumber).match(/(\d+)/);
      const epNum = epMatch ? parseInt(epMatch[1], 10) : 1;
      const epImageUrl =
        ep.thumbnailUrl || d.episodeThumbnails?.[epNum] || poster16x9;
      const tracks: Array<{ url?: string; label: string }> = [
        { url: ep.streamLink, label: 'Hindi Dubbed' },
        { url: ep.hindiFanDubStreamLink, label: 'Hindi Fan Dubbed' },
        { url: ep.engSubStreamLink, label: 'Original / Eng Sub' },
      ];
      for (const t of tracks) {
        if (!t.url || !/^https?:\/\//i.test(t.url)) continue;
        const streamKey = `${d.id}::ep${epNum}::${t.label}`;
        if (!announced[streamKey]) {
          unannounced.push({
            streamKey,
            dramaId: d.id,
            title: d.title,
            releaseYear: d.releaseYear || 2026,
            isMovie: false,
            epNum,
            audioLabel: t.label,
            genres,
            ageRating: d.ageRating || 'UA 13+',
            rating: d.rating || 9.0,
            statusText: d.statusText || 'Now Streaming',
            storyline: d.synopsis || '',
            imageUrl: epImageUrl,
            watchUrl: `${origin}/?app_mode=1&series=${encodeURIComponent(slug)}&ep=${epNum}`,
            cast: d.cast,
            hashtags: d.tags,
            slug,
          });
        }
      }
    }

    const movieTracks: Array<{ url?: string; label: string }> = [
      { url: d.movieStreamLink, label: 'Hindi Dubbed' },
      { url: d.movieFanDubStreamLink, label: 'Hindi Fan Dubbed' },
      { url: d.movieEngSubStreamLink, label: 'Original / Eng Sub' },
    ];
    for (const mt of movieTracks) {
      if (!mt.url || !/^https?:\/\//i.test(mt.url)) continue;
      const streamKey = `${d.id}::movie::${mt.label}`;
      if (!announced[streamKey]) {
        unannounced.push({
          streamKey,
          dramaId: d.id,
          title: d.title,
          releaseYear: d.releaseYear || 2026,
          isMovie: true,
          epNum: 1,
          audioLabel: mt.label,
          genres,
          ageRating: d.ageRating || 'UA 13+',
          rating: d.rating || 9.0,
          statusText: d.statusText || 'Full Movie 1080p HD',
          storyline: d.synopsis || '',
          imageUrl: poster16x9,
          watchUrl: `${origin}/?app_mode=1&series=${encodeURIComponent(slug)}&ep=1`,
          cast: d.cast,
          hashtags: d.tags,
          slug,
        });
      }
    }
  }

  return unannounced;
}

export async function sendVegaStyleTelegramReleasePost(
  botToken: string,
  channelId: string,
  payload: BrandedEpisodePostPayload
): Promise<TelegramBroadcastResult> {
  const cleanToken = (botToken || '').trim();
  const cleanChannel = (channelId || '').trim() || OFFICIAL_STREAM_GROUP_ID;
  const { caption, replyMarkupObj, watchInAppUrl, isMoviePost } = buildBrandedTelegramCaptionAndMarkup(payload);
  const epLabel = isMoviePost ? 'Full Movie' : payload.episodeNumber ? `Episode ${payload.episodeNumber}` : 'Episode';
  const targetChatIds = resolveReleaseTargetChatIds(cleanChannel);
  const primaryTarget = targetChatIds[0] || cleanChannel;

  const dedupKey = `vega|${targetChatIds.slice().sort().join(',')}|${payload.title.trim().toLowerCase()}|${String(payload.episodeRangeLabel || payload.episodeNumber || 'movie')}|${payload.audioLabel || ''}`;
  if (isDuplicateClientReleasePost(dedupKey)) {
    return { success: true };
  }

  try {
    const bannerBlob = await renderBrandedEpisodeBannerBlob(payload);

    let imageBase64 = '';
    if (bannerBlob) {
      imageBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(bannerBlob);
      });
    }

    try {
      const proxyRes = await fetch('/api/telegram/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: toTelegram16x9ProxyUrl(payload.imageUrl) || payload.imageUrl,
          replyMarkup: replyMarkupObj,
          ...(cleanToken ? { botToken: cleanToken } : {}),
        }),
      });
      const proxyData = (await proxyRes.json().catch(() => ({}))) as {
        ok?: boolean;
        messageId?: number;
        messageIds?: Array<{ chatId: string; messageId?: number }>;
        results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
        error?: string;
      };
      if (proxyData.ok) {
        return {
          success: true,
          messageId: proxyData.messageId,
          messageIds: proxyData.messageIds,
          results: proxyData.results,
        };
      }
      if (!cleanToken) {
        return { success: false, error: proxyData.error || 'Built-in Telegram release endpoint failed.' };
      }
    } catch {
      if (!cleanToken) {
        return { success: false, error: 'Network error reaching built-in Telegram release endpoint.' };
      }
    }

    if (bannerBlob && cleanToken) {
      const formData = new FormData();
      formData.append('chat_id', primaryTarget);
      formData.append('photo', bannerBlob, 'asiaflix-vega-release.png');
      formData.append('caption', caption);
      formData.append('parse_mode', 'HTML');
      formData.append('reply_markup', JSON.stringify(replyMarkupObj));
      try {
        const res = await fetch(`https://api.telegram.org/bot${cleanToken}/sendPhoto`, {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (data.ok) return { success: true, messageId: data.result?.message_id };
      } catch {
        // fall through to URL / HTML fallbacks
      }
    }

    if (cleanToken && payload.imageUrl && /^https?:\/\//i.test(payload.imageUrl)) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${cleanToken}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: primaryTarget,
            photo: payload.imageUrl,
            caption,
            parse_mode: 'HTML',
            reply_markup: replyMarkupObj,
          }),
        });
        const data = await res.json();
        if (data.ok) return { success: true, messageId: data.result?.message_id };
      } catch {
        // fall through to HTML fallback
      }
    }

    return await sendTelegramBroadcast(cleanToken, primaryTarget, caption, `▶️ Open ${epLabel} in App`, watchInAppUrl);
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed sending Vega-style Telegram release post.' };
  }
}

/**
 * Check browser native push notification permission
 */
export function getWebPushPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Request permission from audience to send native OS push alerts
 */
export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    registerServiceWorker();
    return true;
  }
  if (Notification.permission === 'denied') {
    return false;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      registerServiceWorker();
      return true;
    }
    return false;
  } catch (err) {
    console.error('Error requesting notification permission:', err);
    return false;
  }
}

export const requestWebPushPermission = requestBrowserNotificationPermission;

/**
 * Trigger native OS push notification outside browser (prefers ServiceWorkerRegistration.showNotification
 * for Windows Opera/Chrome/Edge & Android native popups with poster image and system sound).
 */
export function sendNativeBrowserNotification(
  title: string,
  body?: string,
  iconUrl?: string,
  tagId?: string
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  playNotificationSound();

  const tag = tagId || `asiaflix-alert-${Date.now()}`;
  const messageBody = body || 'New 1080p episode ready to stream on AsiaFlix Prime!';
  const appIcon = '/pwa-192x192.png';
  const bannerImage = iconUrl && iconUrl !== DEFAULT_LOGO_URL ? iconUrl : undefined;

  const showFallbackNotification = () => {
    try {
      const notif = new Notification(title, {
        body: messageBody,
        icon: appIcon,
        tag,
        silent: false,
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch (err) {
      console.warn('Native notification trigger failed:', err);
    }
  };

  if ('serviceWorker' in navigator) {
    registerServiceWorker()
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        if (!reg || typeof reg.showNotification !== 'function') {
          showFallbackNotification();
          return;
        }
        const options: NotificationOptions & { image?: string; renotify?: boolean; vibrate?: number[] } = {
          body: messageBody,
          icon: appIcon,
          image: bannerImage,
          badge: appIcon,
          tag,
          renotify: true,
          silent: false,
          vibrate: [200, 100, 200],
          data: {
            url: 'https://asiaflixprime.pages.dev/',
            notifId: tag,
          },
        };
        return reg.showNotification(title, options);
      })
      .catch(() => {
        showFallbackNotification();
      });
  } else {
    showFallbackNotification();
  }
}

/**
 * Trigger native browser push notification on user's device (phone/PC)
 */
export function sendNativePushNotification(title: string, options?: { body?: string; icon?: string; tag?: string }) {
  sendNativeBrowserNotification(title, options?.body, options?.icon, options?.tag);
}

// --- IN-APP TELEGRAM GROUP MESSAGE CONTROLLER (@aisaflixprime) ---
export const TELEGRAM_SENT_HISTORY_KEY = 'asiaflix_telegram_sent_history_v1';
export const AUTO_BROADCAST_TELEGRAM_KEY = 'asiaflix_auto_broadcast_telegram';

export interface TelegramSentMessageEntry {
  id: string;
  messageId: number;
  chatId: string;
  title: string;
  text: string;
  photoUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  buttonLabel2?: string;
  buttonUrl2?: string;
  pinned?: boolean;
  sentAt: number;
  updatedAt?: number;
}

export function isAutoBroadcastTelegramEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(AUTO_BROADCAST_TELEGRAM_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAutoBroadcastTelegramEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUTO_BROADCAST_TELEGRAM_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export function getTelegramSentHistory(): TelegramSentMessageEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TELEGRAM_SENT_HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as TelegramSentMessageEntry[]) : [];
    return Array.isArray(list) ? list.sort((a, b) => b.sentAt - a.sentAt) : [];
  } catch {
    return [];
  }
}

export function saveTelegramSentEntry(entry: Omit<TelegramSentMessageEntry, 'id'>): TelegramSentMessageEntry[] {
  const prev = getTelegramSentHistory();
  const nextItem: TelegramSentMessageEntry = {
    ...entry,
    id: `tg-${entry.messageId}-${Date.now()}`,
  };
  const next = [nextItem, ...prev.filter((p) => p.messageId !== entry.messageId)].slice(0, 60);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(TELEGRAM_SENT_HISTORY_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function updateTelegramSentEntry(
  messageId: number,
  patch: Partial<TelegramSentMessageEntry>
): TelegramSentMessageEntry[] {
  const next = getTelegramSentHistory().map((item) =>
    item.messageId === messageId ? { ...item, ...patch, updatedAt: Date.now() } : item
  );
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(TELEGRAM_SENT_HISTORY_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function removeTelegramSentEntry(messageId: number): TelegramSentMessageEntry[] {
  const next = getTelegramSentHistory().filter((item) => item.messageId !== messageId);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(TELEGRAM_SENT_HISTORY_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export async function sendCustomTelegramGroupPost(params: {
  title: string;
  bodyText: string;
  photoUrl?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  buttonLabel2?: string;
  buttonUrl2?: string;
  chatId?: string;
  chatIds?: string[];
  botToken?: string;
  pinAfterSend?: boolean;
}): Promise<{
  ok: boolean;
  messageId?: number;
  messageIds?: Array<{ chatId: string; messageId?: number }>;
  error?: string;
}> {
  const targetChatIds =
    Array.isArray(params.chatIds) && params.chatIds.length > 0
      ? params.chatIds.filter((c) => c.trim().toLowerCase() !== OFFICIAL_TELEGRAM_CHANNEL_HANDLE.toLowerCase())
      : resolveReleaseTargetChatIds(params.chatId || OFFICIAL_STREAM_GROUP_ID);
  const effectiveTargets = targetChatIds.length > 0 ? targetChatIds : [...OFFICIAL_RELEASE_CHAT_IDS];
  const primaryChat = effectiveTargets[0] || OFFICIAL_STREAM_GROUP_ID;
  const cleanTitle = params.title.trim();
  const cleanBody = params.bodyText.trim();
  const combinedHtml = cleanTitle ? `<b>${cleanTitle}</b>\n\n${cleanBody}` : cleanBody;

  const customDedupKey = `custom|${effectiveTargets.slice().sort().join(',')}|${cleanTitle.toLowerCase()}|${cleanBody.slice(0, 80).toLowerCase()}`;
  if (isDuplicateClientReleasePost(customDedupKey)) {
    return { ok: true };
  }

  const rowButtons: Array<{ text: string; url: string }> = [];
  if (params.buttonLabel?.trim() && /^https?:\/\//i.test(params.buttonUrl?.trim() || '')) {
    rowButtons.push({ text: params.buttonLabel.trim(), url: params.buttonUrl!.trim() });
  }
  if (params.buttonLabel2?.trim() && /^https?:\/\//i.test(params.buttonUrl2?.trim() || '')) {
    rowButtons.push({ text: params.buttonLabel2.trim(), url: params.buttonUrl2!.trim() });
  }
  const replyMarkup = rowButtons.length > 0 ? { inline_keyboard: [rowButtons] } : undefined;
  const cleanPhoto = params.photoUrl?.trim() || undefined;

  try {
    const proxyResp = await fetch('/api/telegram/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        caption: combinedHtml,
        text: combinedHtml,
        imageUrl: cleanPhoto,
        photoUrl: cleanPhoto,
        replyMarkup,
        chatId: primaryChat,
        chatIds: effectiveTargets,
        botToken: params.botToken?.trim() || undefined,
      }),
    });
    const data = (await proxyResp.json().catch(() => ({}))) as {
      ok?: boolean;
      messageId?: number;
      messageIds?: Array<{ chatId: string; messageId?: number }>;
      error?: string;
    };

    if (data.ok && data.messageId) {
      const deliveredPairs =
        Array.isArray(data.messageIds) && data.messageIds.length > 0
          ? data.messageIds
          : [{ chatId: primaryChat, messageId: data.messageId }];

      let isPinned = false;
      if (params.pinAfterSend) {
        for (const pair of deliveredPairs) {
          if (!pair.messageId) continue;
          const pinRes = await manageTelegramMessage({
            action: 'pin',
            chatId: pair.chatId,
            messageId: pair.messageId,
            botToken: params.botToken,
          });
          if (pinRes.ok) isPinned = true;
        }
      }

      for (const pair of deliveredPairs) {
        if (!pair.messageId) continue;
        saveTelegramSentEntry({
          messageId: pair.messageId,
          chatId: pair.chatId,
          title: cleanTitle || 'Telegram Post',
          text: combinedHtml,
          photoUrl: cleanPhoto,
          buttonLabel: params.buttonLabel?.trim() || undefined,
          buttonUrl: params.buttonUrl?.trim() || undefined,
          buttonLabel2: params.buttonLabel2?.trim() || undefined,
          buttonUrl2: params.buttonUrl2?.trim() || undefined,
          pinned: isPinned,
          sentAt: Date.now(),
        });
      }
      return { ok: true, messageId: data.messageId, messageIds: data.messageIds };
    }

    // Direct fallback if admin supplied their own runtime bot token locally
    if (params.botToken?.trim()) {
      const tk = params.botToken.trim();
      const usePhoto = Boolean(cleanPhoto && /^https?:\/\//i.test(cleanPhoto));
      const endpoint = usePhoto
        ? `https://api.telegram.org/bot${tk}/sendPhoto`
        : `https://api.telegram.org/bot${tk}/sendMessage`;
      const tgBody = usePhoto
        ? {
            chat_id: primaryChat,
            photo: cleanPhoto!,
            caption: combinedHtml,
            parse_mode: 'HTML',
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          }
        : {
            chat_id: primaryChat,
            text: combinedHtml,
            parse_mode: 'HTML',
            disable_web_page_preview: false,
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          };
      const directRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tgBody),
      });
      const directJson = (await directRes.json()) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
      };
      if (directJson.ok && directJson.result?.message_id) {
        const mid = directJson.result.message_id;
        saveTelegramSentEntry({
          messageId: mid,
          chatId: primaryChat,
          title: cleanTitle || 'Telegram Post',
          text: combinedHtml,
          photoUrl: cleanPhoto,
          buttonLabel: params.buttonLabel?.trim() || undefined,
          buttonUrl: params.buttonUrl?.trim() || undefined,
          pinned: false,
          sentAt: Date.now(),
        });
        return { ok: true, messageId: mid };
      }
      return { ok: false, error: directJson.description || 'Failed sending Telegram post.' };
    }

    return { ok: false, error: data.error || 'Telegram release post failed.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Telegram post error.',
    };
  }
}

export async function manageTelegramMessage(params: {
  action: 'edit' | 'editCaption' | 'pin' | 'delete';
  messageId: number;
  chatId?: string;
  chatIds?: string[];
  text?: string;
  replyMarkup?: unknown;
  botToken?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const targetChatIds =
    Array.isArray(params.chatIds) && params.chatIds.length > 0
      ? params.chatIds
      : params.chatId?.trim()
      ? [params.chatId.trim()]
      : [...OFFICIAL_RELEASE_CHAT_IDS];
  const chatId = targetChatIds[0] || OFFICIAL_STREAM_GROUP_ID;
  try {
    const resp = await fetch('/api/telegram/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: params.action,
        chatId,
        chatIds: targetChatIds,
        messageId: params.messageId,
        text: params.text,
        replyMarkup: params.replyMarkup,
        botToken: params.botToken?.trim() || undefined,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (data.ok) {
      if (params.action === 'delete') {
        removeTelegramSentEntry(params.messageId);
      } else if (params.action === 'pin') {
        updateTelegramSentEntry(params.messageId, { pinned: true });
      } else if (params.text !== undefined) {
        updateTelegramSentEntry(params.messageId, { text: params.text });
      }
      return { ok: true };
    }
    return { ok: false, error: data.error || 'Telegram manage action failed.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Telegram manage request failed.',
    };
  }
}
