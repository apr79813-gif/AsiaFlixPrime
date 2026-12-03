import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';

// Browser Push & Telegram Bot Notification Service for AsiaFlix Prime
const DEFAULT_LOGO_URL = 'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';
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
 * Play a pleasant, crisp two-tone OTT notification chime (D5 587.33 Hz -> A5 880 Hz)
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

    // Tone 1: D5 (587.33 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, startTime);
    gain1.gain.setValueAtTime(0.001, startTime);
    gain1.gain.exponentialRampToValueAtTime(0.16, startTime + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(startTime);
    osc1.stop(startTime + 0.23);

    // Tone 2: A5 (880 Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, startTime + 0.12);
    gain2.gain.setValueAtTime(0.001, startTime + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.2, startTime + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(startTime + 0.12);
    osc2.stop(startTime + 0.46);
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

export const OFFICIAL_RENDER_BOT_URL = 'https://asiaflix-bot.onrender.com';
export const DEFAULT_STREAM_RELEASE_ID = '@aisaflixprime';
export const DEFAULT_CHAT_SUPPORT_ID = '-1004303101631';
export const CHAT_SUPPORT_BOT_NAME = 'AsiaFlix Prime';
export const OFFICIAL_TELEGRAM_CHANNEL_HANDLE = '@aisaflixprime';
export const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/aisaflixprime';
export const OFFICIAL_TELEGRAM_VIP_GROUP_URL = 'https://t.me/+kdsMdfdfnSA1Zjll';
export const OFFICIAL_STREAM_GROUP_ID = '-1005623977250';
export const OFFICIAL_MAIN_CHANNEL_ID = '-1003730319875';
export const OFFICIAL_RELEASE_CHAT_IDS = [
  OFFICIAL_STREAM_GROUP_ID,
  OFFICIAL_TELEGRAM_CHANNEL_HANDLE,
  OFFICIAL_MAIN_CHANNEL_ID,
];

async function relayToRenderTelegram(
  routeSuffixes: string[],
  payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  messageId?: number;
  messageIds?: Array<{ chatId: string; messageId?: number }>;
  results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
  error?: string;
}> {
  const base = OFFICIAL_RENDER_BOT_URL.replace(/\/+$/, '');
  let lastError = 'Live Render Telegram bot relay unavailable.';
  for (const suffix of routeSuffixes) {
    try {
      const resp = await fetch(`${base}${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        success?: boolean;
        messageId?: number;
        message_id?: number;
        messageIds?: Array<{ chatId: string; messageId?: number }>;
        results?: Array<{ chatId: string; ok: boolean; messageId?: number; error?: string }>;
        error?: string;
      };
      if (resp.ok && (json.ok || json.success)) {
        return {
          ok: true,
          messageId: json.messageId ?? json.message_id,
          messageIds: json.messageIds,
          results: json.results,
        };
      }
      if (json.error) lastError = json.error;
    } catch {
      // try next Render relay route
    }
  }
  return { ok: false, error: lastError };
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
    .filter((p) => p && p !== '9127939787' && p !== DEFAULT_CHAT_SUPPORT_ID);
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
  const chatId = rawChat && rawChat !== '9127939787' ? rawChat : OFFICIAL_TELEGRAM_CHANNEL_HANDLE;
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
      const relay = await relayToRenderTelegram(['/announce-support', '/api/telegram/support'], {
        chatId,
        text: cleanText,
      });
      if (relay.ok) {
        return { success: true, messageId: relay.messageId };
      }
      return {
        success: false,
        error: relay.error || data.error || `Unable to deliver message to ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
      };
    }
  } catch {
    if (!token) {
      const relay = await relayToRenderTelegram(['/announce-support', '/api/telegram/support'], {
        chatId,
        text: cleanText,
      });
      if (relay.ok) {
        return { success: true, messageId: relay.messageId };
      }
      return {
        success: false,
        error: relay.error || `Unable to reach Telegram relay for ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
      };
    }
  }

  if (token) {
    return sendTelegramBroadcast(token, chatId, cleanText);
  }
  const finalRelay = await relayToRenderTelegram(['/announce-support', '/api/telegram/support'], {
    chatId,
    text: cleanText,
  });
  if (finalRelay.ok) {
    return { success: true, messageId: finalRelay.messageId };
  }
  return {
    success: false,
    error: finalRelay.error || `Unable to deliver message to ${CHAT_SUPPORT_BOT_NAME} (${chatId}).`,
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
  const cleanChannel = (channelId || '').trim() || OFFICIAL_TELEGRAM_CHANNEL_HANDLE;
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
      const relay = await relayToRenderTelegram(
        isSupportDestination
          ? ['/announce-support', '/api/telegram/support']
          : ['/announce-stream', '/api/telegram/release'],
        proxyBody
      );
      if (relay.ok) {
        return {
          success: true,
          messageId: relay.messageId,
          messageIds: relay.messageIds,
          results: relay.results,
        };
      }
      return { success: false, error: relay.error || proxyData.error || 'Telegram broadcast relay failed.' };
    }
  } catch {
    if (!cleanToken) {
      const relay = await relayToRenderTelegram(
        isSupportDestination
          ? ['/announce-support', '/api/telegram/support']
          : ['/announce-stream', '/api/telegram/release'],
        isSupportDestination
          ? { chatId: cleanChannel, text }
          : {
              chatId: cleanChannel,
              chatIds: resolveReleaseTargetChatIds(cleanChannel),
              caption: text,
              text,
              ...(replyMarkup ? { replyMarkup } : {}),
            }
      );
      if (relay.ok) {
        return {
          success: true,
          messageId: relay.messageId,
          messageIds: relay.messageIds,
          results: relay.results,
        };
      }
      return { success: false, error: relay.error || 'Network error reaching Telegram broadcast relay.' };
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
  totalEpisodesCount?: number;
  isMovie?: boolean;
  isFinalEpisode?: boolean;
  audioLabel?: string;
  totalEpisodesText?: string;
  genres?: string;
  ageRating?: string;
  statusText?: string;
  storyline?: string;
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

  if (cleanUrl.startsWith('/') || cleanUrl.startsWith('data:')) {
    return await tryLoad(cleanUrl);
  }

  const candidates = [
    `https://wsrv.nl/?url=${encodeURIComponent(cleanUrl)}&w=1280&h=720&fit=cover&output=jpg`,
    `/api/okru-proxy?url=${encodeURIComponent(cleanUrl)}`,
    `/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`,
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

function createBlackKeyTransparentLogoCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width || 256;
  c.height = img.naturalHeight || img.height || 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  try {
    const imageData = ctx.getImageData(0, 0, c.width, c.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = Math.max(r, g, b);
      if (lum < 28) {
        data[i + 3] = 0;
      } else if (lum < 56) {
        data[i + 3] = Math.round(((lum - 28) / 28) * data[i + 3]);
      }
    }
    ctx.putImageData(imageData, 0, 0);
  } catch {
    // Tainted canvas fallback: keep drawn image as-is
  }
  return c;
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

export async function renderBrandedEpisodeBannerBlob(
  payload: BrandedEpisodePostPayload
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Base crimson-obsidian gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 1280, 720);
  bgGrad.addColorStop(0, '#07070c');
  bgGrad.addColorStop(0.55, '#190811');
  bgGrad.addColorStop(1, '#08080c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1280, 720);

  // 2. Draw 16:9 landscape artwork covering canvas cleanly (face-safe upper-center alignment)
  const bgImg = payload.imageUrl ? await loadImageForCanvas(payload.imageUrl) : null;
  if (bgImg) {
    const scale = Math.max(1280 / bgImg.width, 720 / bgImg.height);
    const drawW = bgImg.width * scale;
    const drawH = bgImg.height * scale;
    const dx = (1280 - drawW) / 2;
    const dy = (720 - drawH) * 0.18;
    ctx.drawImage(bgImg, dx, dy, drawW, drawH);
  }

  // 3. Cinema gradient scrims for crisp readability
  const bottomScrim = ctx.createLinearGradient(0, 320, 0, 720);
  bottomScrim.addColorStop(0, 'rgba(7,7,12,0)');
  bottomScrim.addColorStop(0.5, 'rgba(7,7,12,0.72)');
  bottomScrim.addColorStop(1, 'rgba(5,5,9,0.97)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, 320, 1280, 400);

  const topScrim = ctx.createLinearGradient(0, 0, 0, 190);
  topScrim.addColorStop(0, 'rgba(5,5,9,0.82)');
  topScrim.addColorStop(1, 'rgba(5,5,9,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, 1280, 190);

  // 4. Black-key transparent Official Channel Logo at Top-Left (~18% width)
  const logoImg =
    (await loadImageForCanvas(payload.logoUrl || '/logo-watermark.png')) ||
    (await loadImageForCanvas(DEFAULT_LOGO_URL));
  if (logoImg) {
    const transparentLogo = createBlackKeyTransparentLogoCanvas(logoImg);
    const targetH = 82;
    const aspect = (transparentLogo.width || 1) / (transparentLogo.height || 1);
    const targetW = Math.min(230, Math.round(targetH * aspect));
    ctx.save();
    ctx.shadowColor = 'rgba(229, 9, 20, 0.7)';
    ctx.shadowBlur = 18;
    ctx.drawImage(transparentLogo, 34, 28, targetW, targetH);
    ctx.restore();
  }

  // 5. Glowing Audio Badge at Top-Right
  const rawAudioLow = (payload.audioLabel || 'Hindi Dubbed').toLowerCase();
  const audioPillText = rawAudioLow.includes('fan')
    ? '🎙️ HINDI FAN DUB'
    : rawAudioLow.includes('orig') || rawAudioLow.includes('sub')
    ? '🌐 ORIGINAL • SUB'
    : '🇮🇳 HINDI DUBBED';

  ctx.save();
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const metrics = ctx.measureText(audioPillText);
  const pillW = Math.min(460, metrics.width + 52);
  const pillX = 1280 - 34 - pillW;
  const pillY = 34;

  ctx.shadowColor = 'rgba(229, 9, 20, 0.85)';
  ctx.shadowBlur = 22;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + 50);
  if (rawAudioLow.includes('orig') || rawAudioLow.includes('sub')) {
    pillGrad.addColorStop(0, '#0061ff');
    pillGrad.addColorStop(1, '#00b4d8');
  } else if (rawAudioLow.includes('fan')) {
    pillGrad.addColorStop(0, '#ff1e56');
    pillGrad.addColorStop(1, '#ff7a00');
  } else {
    pillGrad.addColorStop(0, '#e50914');
    pillGrad.addColorStop(1, '#ff1e56');
  }
  ctx.fillStyle = pillGrad;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, 50, 25);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(audioPillText, pillX + 26, pillY + 26);
  ctx.restore();

  // 6. Bottom-Left Status Pill + Bold Title + Meta Line
  const epNumParsed =
    typeof payload.episodeNumber === 'number'
      ? payload.episodeNumber
      : parseInt(String(payload.episodeNumber || '').match(/(\d+)/)?.[1] || '0', 10);
  const isFinal =
    Boolean(payload.isFinalEpisode) ||
    (epNumParsed > 1 &&
      typeof payload.totalEpisodesCount === 'number' &&
      payload.totalEpisodesCount > 1 &&
      epNumParsed >= payload.totalEpisodesCount);
  const isFilmPost =
    Boolean(payload.isMovie) ||
    String(payload.episodeNumber || '').toLowerCase().includes('movie');

  const bottomBadge = isFilmPost
    ? '🎬 FULL MOVIE • 1080P HD'
    : isFinal
    ? `🔥 FINAL EPISODE • EP ${epNumParsed}`
    : epNumParsed > 0
    ? `📺 EPISODE ${epNumParsed}`
    : '📺 NOW STREAMING • 1080P HD';

  ctx.save();
  ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const epPillW = ctx.measureText(bottomBadge).width + 38;
  ctx.fillStyle = isFinal ? 'rgba(245, 158, 11, 0.24)' : 'rgba(229, 9, 20, 0.28)';
  drawRoundedRectPath(ctx, 42, 512, epPillW, 40, 20);
  ctx.fill();
  ctx.strokeStyle = isFinal ? 'rgba(251, 191, 36, 0.8)' : 'rgba(255, 30, 86, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.textBaseline = 'middle';
  ctx.fillText(bottomBadge, 61, 533);

  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.92)';
  ctx.shadowBlur = 14;
  const rawCleanTitle = stripRawMediaUrls(payload.title) || payload.title;
  const cleanTitle = rawCleanTitle.length > 36 ? `${rawCleanTitle.slice(0, 35)}…` : rawCleanTitle;
  ctx.fillText(cleanTitle, 42, 616);

  ctx.shadowBlur = 0;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(228, 228, 231, 0.92)';
  const metaLine = [
    stripRawMediaUrls(payload.genres) || 'Asian Cinema',
    stripRawMediaUrls(payload.ageRating) || 'UA 13+',
    payload.releaseYear ? String(payload.releaseYear) : '',
    'asiaflixprime.pages.dev',
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillText(metaLine, 42, 666);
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
  const cleanChannel = (channelId || '').trim() || OFFICIAL_TELEGRAM_CHANNEL_HANDLE;

  const safeTitle = stripRawMediaUrls(payload.title) || payload.title;
  const safeGenres = stripRawMediaUrls(payload.genres) || 'Asian Drama • 1080p FHD';
  const safeRating = stripRawMediaUrls(payload.ageRating) || 'UA 13+';
  const safeStatus = stripRawMediaUrls(payload.statusText) || 'Now Streaming in 1080p HD';
  const safeEpisodesText =
    stripRawMediaUrls(payload.totalEpisodesText) ||
    (payload.episodeNumber ? `Ep ${payload.episodeNumber}` : 'Full Series');
  const safeStory = stripRawMediaUrls(payload.storyline);
  const shortStory = safeStory
    ? safeStory.length > 175
      ? `${safeStory.slice(0, 172).trim()}...`
      : safeStory
    : '';

  const isMoviePost =
    Boolean(payload.isMovie) ||
    String(payload.episodeNumber || '').toLowerCase().includes('movie');
  const epMarker = isMoviePost
    ? '—— 🎬 Full Movie Streaming Now 🎬 ——'
    : payload.episodeNumber
    ? `—— ✨ Ep ${escapeTelegramHtml(String(payload.episodeNumber))} Added ✨ ——`
    : '—— ✨ New Release Added ✨ ——';

  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl =
    payload.channelLink ||
    (cleanChannel.startsWith('@')
      ? `https://t.me/${cleanChannel.slice(1)}`
      : OFFICIAL_TELEGRAM_CHANNEL_URL);
  const vipGroupUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;

  const metaTag = payload.releaseYear ? ` (${escapeTelegramHtml(String(payload.releaseYear))})` : '';
  const captionLines = [
    `<b>🎬 ${escapeTelegramHtml(safeTitle)}${metaTag}</b>`,
    '',
    `<blockquote><b>📡 Status:</b> ${escapeTelegramHtml(safeStatus)}`,
    `<b>🎧 Audio:</b> ${escapeTelegramHtml(payload.audioLabel || 'Hindi Dubbed')}`,
    `<b>🎞 Format:</b> ${escapeTelegramHtml(safeEpisodesText)}`,
    `<b>🏷 Genres:</b> ${escapeTelegramHtml(safeGenres)}`,
    `<b>🛡 Rating:</b> ${escapeTelegramHtml(safeRating)}${payload.rating ? ` • ⭐ ${escapeTelegramHtml(String(payload.rating))}` : ''}</blockquote>`,
  ];

  if (shortStory) {
    captionLines.push('', `<i>${escapeTelegramHtml(shortStory)}</i>`);
  }

  captionLines.push(
    '',
    `<b>${epMarker}</b>`,
    '',
    `<a href="${escapeTelegramHtml(payload.watchUrl)}">▶️ Watch Online in 1080p HD</a>`,
    `✈️ Join VIP Group: <a href="${vipGroupUrl}">${vipGroupUrl}</a>`,
    `📢 Official Channel: <a href="${channelUrl}">${channelUrl}</a>`
  );

  const caption = captionLines.join('\n');

  const replyMarkupObj = {
    inline_keyboard: [
      [{ text: '▶️ Watch Now in HD', url: payload.watchUrl }],
      [
        { text: '📲 Install App', url: installUrl },
        { text: '✈️ Join VIP Group', url: vipGroupUrl },
      ],
      [{ text: '📢 Official Channel', url: channelUrl }],
    ],
  };
  const replyMarkup = JSON.stringify(replyMarkupObj);

  try {
    const bannerBlob = await renderBrandedEpisodeBannerBlob(payload);
    const targetChatIds = resolveReleaseTargetChatIds(cleanChannel);
    const primaryTarget = targetChatIds[0] || cleanChannel;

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
          imageUrl: payload.imageUrl,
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
        const relay = await relayToRenderTelegram(['/announce-stream', '/api/telegram/release'], {
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: payload.imageUrl,
          replyMarkup: replyMarkupObj,
        });
        if (relay.ok) {
          return {
            success: true,
            messageId: relay.messageId,
            messageIds: relay.messageIds,
            results: relay.results,
          };
        }
        return { success: false, error: relay.error || proxyData.error || 'Telegram release relay failed.' };
      }
    } catch {
      if (!cleanToken) {
        const relay = await relayToRenderTelegram(['/announce-stream', '/api/telegram/release'], {
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: payload.imageUrl,
          replyMarkup: replyMarkupObj,
        });
        if (relay.ok) {
          return {
            success: true,
            messageId: relay.messageId,
            messageIds: relay.messageIds,
            results: relay.results,
          };
        }
        return { success: false, error: relay.error || 'Network error reaching Telegram release relay.' };
      }
    }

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
    ageRating?: string;
    rating?: number;
    statusText?: string;
    synopsis?: string;
    heroBanner2?: string;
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
      streamLink?: string;
      hindiFanDubStreamLink?: string;
      engSubStreamLink?: string;
    }>;
  }>
): UnannouncedStreamEntry[] {
  const announced = getAnnouncedStreamMap();
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://asiaflixprime.pages.dev';
  const unannounced: UnannouncedStreamEntry[] = [];

  for (const d of dramas) {
    if (!d?.id || !d?.title) continue;
    const slug = (d.title || '')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || d.id;
    const poster16x9 = d.heroBanner2 || d.heroBanner || d.backdrop || d.poster || DEFAULT_LOGO_URL;
    const genres = (d.tags && d.tags.length > 0 ? d.tags.slice(0, 3).join(', ') : d.category) || 'Asian Drama';

    const eps = Array.isArray(d.episodes) ? d.episodes : [];
    for (const ep of eps) {
      const epMatch = String(ep.episodeNumber).match(/(\d+)/);
      const epNum = epMatch ? parseInt(epMatch[1], 10) : 1;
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
            imageUrl: poster16x9,
            watchUrl: `${origin}/?app_mode=1&series=${encodeURIComponent(slug)}&ep=${epNum}&track=${encodeURIComponent(t.label)}`,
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
          watchUrl: `${origin}/?app_mode=1&series=${encodeURIComponent(slug)}&ep=1&track=${encodeURIComponent(mt.label)}`,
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
  const cleanChannel = (channelId || '').trim() || OFFICIAL_TELEGRAM_CHANNEL_HANDLE;
  const safeTitle = stripRawMediaUrls(payload.title) || payload.title;
  const safeGenres = stripRawMediaUrls(payload.genres) || 'Drama, Thriller, Romance';
  const safeRating = stripRawMediaUrls(payload.ageRating) || 'UA 13+';
  const yearTag = payload.releaseYear ? ` (${escapeTelegramHtml(String(payload.releaseYear))})` : '';
  const epNumRaw = payload.episodeNumber ? String(payload.episodeNumber) : '';
  const isFinal =
    !payload.isMovie &&
    Boolean(payload.totalEpisodesCount) &&
    Number(payload.episodeNumber) >= Number(payload.totalEpisodesCount);
  const epLabel = payload.isMovie
    ? 'Full Movie'
    : epNumRaw
    ? isFinal
      ? `Episode ${escapeTelegramHtml(epNumRaw)} (FINAL EPISODE)`
      : `Episode ${escapeTelegramHtml(epNumRaw)}`
    : 'Latest Episodes';
  const audioLine = escapeTelegramHtml(payload.audioLabel || 'Hindi Dubbed');
  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl = OFFICIAL_TELEGRAM_CHANNEL_URL;
  const vipGroupUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;

  const captionLines = [
    `🏡 <b>Series Details</b>`,
    `🎥 <b>Title:</b> ${escapeTelegramHtml(safeTitle)}${yearTag}`,
    payload.isMovie ? `⚪ <b>Format:</b> Full Movie 1080p` : `⚪ <b>Season:</b> 01`,
    `⏹️ <b>Episode:</b> ${epLabel}`,
    `🔊 <b>Languages:</b> ${audioLine}`,
    `💿 <b>Quality:</b> 1080p FHD WEB-DL x264 • ⭐ ${escapeTelegramHtml(String(payload.rating || '9.2'))} • ${escapeTelegramHtml(safeRating)}`,
    `🏷 <b>Genres:</b> ${escapeTelegramHtml(safeGenres)}`,
    '',
    `⏹️ <b>CLICK TO WATCH IN APP &amp; DOWNLOAD 📁</b>`,
    `🔗 <b>Direct Watch:</b> <a href="${escapeTelegramHtml(payload.watchUrl)}">${escapeTelegramHtml(payload.watchUrl)}</a>`,
    `📲 <b>Install Official App:</b> <a href="${escapeTelegramHtml(installUrl)}">${escapeTelegramHtml(installUrl)}</a>`,
    '',
    `📢 <b>Official Channel:</b> <a href="${channelUrl}">${channelUrl}</a>`,
    `👑 <b>VIP Group:</b> <a href="${vipGroupUrl}">${vipGroupUrl}</a>`,
  ];

  const caption = captionLines.join('\n');
  const replyMarkupObj = {
    inline_keyboard: [
      [{ text: `▶️ Open ${payload.isMovie ? 'Full Movie' : `Ep ${epNumRaw || 'Now'}`} in App`, url: payload.watchUrl }],
      [
        { text: '📲 Install App', url: installUrl },
        { text: '📢 AsiaFlix Channel', url: channelUrl },
      ],
      [{ text: '✈️ Join VIP Group', url: vipGroupUrl }],
    ],
  };

  try {
    const bannerBlob = await renderBrandedEpisodeBannerBlob(payload);
    const targetChatIds = resolveReleaseTargetChatIds(cleanChannel);
    const primaryTarget = targetChatIds[0] || cleanChannel;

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
          imageUrl: payload.imageUrl,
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
        const relay = await relayToRenderTelegram(['/announce-stream', '/api/telegram/release'], {
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: payload.imageUrl,
          replyMarkup: replyMarkupObj,
        });
        if (relay.ok) {
          return {
            success: true,
            messageId: relay.messageId,
            messageIds: relay.messageIds,
            results: relay.results,
          };
        }
        return { success: false, error: relay.error || proxyData.error || 'Telegram release relay failed.' };
      }
    } catch {
      if (!cleanToken) {
        const relay = await relayToRenderTelegram(['/announce-stream', '/api/telegram/release'], {
          chatId: primaryTarget,
          chatIds: targetChatIds,
          caption,
          imageBase64,
          imageUrl: payload.imageUrl,
          replyMarkup: replyMarkupObj,
        });
        if (relay.ok) {
          return {
            success: true,
            messageId: relay.messageId,
            messageIds: relay.messageIds,
            results: relay.results,
          };
        }
        return { success: false, error: relay.error || 'Network error reaching Telegram release relay.' };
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

    return await sendTelegramBroadcast(cleanToken, primaryTarget, caption, `▶️ Open ${epLabel} in App`, payload.watchUrl);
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
  const icon = iconUrl || DEFAULT_LOGO_URL;

  const showFallbackNotification = () => {
    try {
      const notif = new Notification(title, {
        body: messageBody,
        icon,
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
          icon,
          image: iconUrl || undefined,
          badge: DEFAULT_LOGO_URL,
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
      ? params.chatIds
      : resolveReleaseTargetChatIds(params.chatId || OFFICIAL_TELEGRAM_CHANNEL_HANDLE);
  const primaryChat = targetChatIds[0] || OFFICIAL_TELEGRAM_CHANNEL_HANDLE;
  const cleanTitle = params.title.trim();
  const cleanBody = params.bodyText.trim();
  const combinedHtml = cleanTitle ? `<b>${cleanTitle}</b>\n\n${cleanBody}` : cleanBody;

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
        chatIds: targetChatIds,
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

    // Failover to live Render bot relay if server proxy tokens are unset or failed
    const relayPayload = {
      caption: combinedHtml,
      text: combinedHtml,
      imageUrl: cleanPhoto,
      photoUrl: cleanPhoto,
      replyMarkup,
      chatId: primaryChat,
      chatIds: targetChatIds,
    };
    const relay = await relayToRenderTelegram(['/announce-stream', '/api/telegram/release'], relayPayload);
    if (relay.ok && relay.messageId) {
      const deliveredPairs =
        Array.isArray(relay.messageIds) && relay.messageIds.length > 0
          ? relay.messageIds
          : [{ chatId: primaryChat, messageId: relay.messageId }];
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
      return { ok: true, messageId: relay.messageId, messageIds: relay.messageIds };
    }

    return { ok: false, error: relay.error || data.error || 'Telegram release post failed.' };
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
  const chatId = targetChatIds[0] || OFFICIAL_TELEGRAM_CHANNEL_HANDLE;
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
    const relay = await relayToRenderTelegram(['/manage-message', '/api/telegram/manage'], {
      action: params.action,
      chatId,
      chatIds: targetChatIds,
      messageId: params.messageId,
      text: params.text,
      replyMarkup: params.replyMarkup,
    });
    if (relay.ok) {
      if (params.action === 'delete') {
        removeTelegramSentEntry(params.messageId);
      } else if (params.action === 'pin') {
        updateTelegramSentEntry(params.messageId, { pinned: true });
      } else if (params.text !== undefined) {
        updateTelegramSentEntry(params.messageId, { text: params.text });
      }
      return { ok: true };
    }
    return { ok: false, error: relay.error || data.error || 'Telegram manage action failed.' };
  } catch (err) {
    const relay = await relayToRenderTelegram(['/manage-message', '/api/telegram/manage'], {
      action: params.action,
      chatId,
      chatIds: targetChatIds,
      messageId: params.messageId,
      text: params.text,
      replyMarkup: params.replyMarkup,
    });
    if (relay.ok) {
      if (params.action === 'delete') {
        removeTelegramSentEntry(params.messageId);
      } else if (params.action === 'pin') {
        updateTelegramSentEntry(params.messageId, { pinned: true });
      } else if (params.text !== undefined) {
        updateTelegramSentEntry(params.messageId, { text: params.text });
      }
      return { ok: true };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : relay.error || 'Telegram manage request failed.',
    };
  }
}
