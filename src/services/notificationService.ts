import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabase';
import { isPermanentVaultUrl, resolvePermanentImageUrl } from './imageVaultService';
import { canStartAudioContext } from './audioGestureGate';

// Browser Push & Telegram Bot Notification Service for AsiaFlix Prime
const DEFAULT_LOGO_URL = 'https://raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png';
const PWA_APP_ICON_URL = '/pwa-192x192.png';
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
  try {
    return localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setNotificationSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Play a crystalline 3-note OTT notification chime (C5 523.25 Hz -> G5 783.99 Hz -> E6 1318.51 Hz)
 * using the Web Audio API with smooth exponential decay (works 100% offline/no MP3 failures).
 */
export function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  try {
    const nativeBridge = (window as any).AsiaFlixNative;
    if (typeof nativeBridge?.playNativeNotificationChime === 'function') {
      nativeBridge.playNativeNotificationChime();
      return;
    }
  } catch {}

  if (isNotificationSoundMuted()) return;
  if (!canStartAudioContext()) return;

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
    // Warm C4 pad foundation + crystalline G5 -> B5 -> D6 -> G6 bell arpeggio
    const padOsc = ctx.createOscillator();
    const padGain = ctx.createGain();
    padOsc.type = 'triangle';
    padOsc.frequency.setValueAtTime(261.63, startTime); // C4 warm pad
    padGain.gain.setValueAtTime(0.0008, startTime);
    padGain.gain.exponentialRampToValueAtTime(0.055, startTime + 0.08);
    padGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.95);
    padOsc.connect(padGain);
    padGain.connect(ctx.destination);
    padOsc.start(startTime);
    padOsc.stop(startTime + 1.0);

    const bellNotes: Array<{ freq: number; offset: number; dur: number; peak: number }> = [
      { freq: 783.99, offset: 0.0, dur: 0.42, peak: 0.11 },   // G5
      { freq: 987.77, offset: 0.09, dur: 0.45, peak: 0.12 },  // B5
      { freq: 1174.66, offset: 0.18, dur: 0.48, peak: 0.12 }, // D6
      { freq: 1567.98, offset: 0.28, dur: 0.68, peak: 0.14 }, // G6
    ];

    bellNotes.forEach(({ freq, offset, dur, peak }) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const hGain = ctx.createGain();
      osc.type = 'sine';
      harmonic.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime + offset);
      harmonic.frequency.setValueAtTime(freq * 2, startTime + offset);
      gain.gain.setValueAtTime(0.0008, startTime + offset);
      gain.gain.exponentialRampToValueAtTime(peak, startTime + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + dur);
      hGain.gain.setValueAtTime(0.0004, startTime + offset);
      hGain.gain.exponentialRampToValueAtTime(peak * 0.22, startTime + offset + 0.012);
      hGain.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + dur * 0.55);
      osc.connect(gain);
      harmonic.connect(hGain);
      gain.connect(ctx.destination);
      hGain.connect(ctx.destination);
      osc.start(startTime + offset);
      harmonic.start(startTime + offset);
      osc.stop(startTime + offset + dur + 0.03);
      harmonic.stop(startTime + offset + dur + 0.03);
    });
  } catch {
    // Ignore autoplay restriction or Web Audio unavailability gracefully
  }
}

declare const __ASIAFLIX_APP_VERSION__: string | undefined;
declare const __ASIAFLIX_BUILD_HASH__: string | undefined;

export const LATEST_APP_VERSION =
  typeof __ASIAFLIX_APP_VERSION__ !== 'undefined' && __ASIAFLIX_APP_VERSION__
    ? __ASIAFLIX_APP_VERSION__
    : 'v2.7.0';
export const CURRENT_BUILD_HASH =
  typeof __ASIAFLIX_BUILD_HASH__ !== 'undefined' && __ASIAFLIX_BUILD_HASH__
    ? __ASIAFLIX_BUILD_HASH__
    : LATEST_APP_VERSION;
export const APP_VERSION_STORAGE_KEY = 'asiaflix_app_version';
export const APP_BUILD_HASH_STORAGE_KEY = 'asiaflix_build_hash_v1';

export function computeClientBundleHash(catalogSalt = ''): string {
  if (!catalogSalt && CURRENT_BUILD_HASH) return CURRENT_BUILD_HASH;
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
  try {
    const vRes = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (vRes.ok) {
      const vData = await vRes.json().catch(() => null);
      if (
        vData &&
        typeof vData.version === 'string' &&
        vData.version.trim() &&
        typeof vData.buildHash === 'string' &&
        vData.buildHash.trim()
      ) {
        return {
          version: vData.version.trim(),
          buildHash: vData.buildHash.trim(),
        };
      }
    }
  } catch {
    // Fallback cleanly to /api/version when /version.json is unavailable
  }

  const clientFallbackHash = CURRENT_BUILD_HASH || computeClientBundleHash();
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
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

      let isNativeApk = false;
      try {
        isNativeApk = Boolean(
          (window as any).AsiaFlixNative ||
            (window as any).__ASIAFLIX_NATIVE_APK__ ||
            /AsiaFlixNativeAPK/i.test(navigator.userAgent || '')
        );
      } catch {}

      try {
        const target = registration.active || registration.waiting || registration.installing;
        if (isNativeApk) {
          target?.postMessage({ type: 'DISABLE_SW_NOTIFS' });
          return registration;
        }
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

export const DEFAULT_STREAM_RELEASE_ID = '-1003730319875';
export const DEFAULT_CHAT_SUPPORT_ID = '-1004303101631';
export const CHAT_SUPPORT_BOT_NAME = 'AsiaFlix Prime';
export const OFFICIAL_TELEGRAM_CHANNEL_HANDLE = '@asiaflixprimeofficial';
export const LEGACY_TELEGRAM_CHANNEL_HANDLES = ['@asiaflixprimeofficial', '@aisaflixprime'];
export const OFFICIAL_TELEGRAM_CHANNEL_URL = 'https://t.me/asiaflixprimeofficial';
export const OFFICIAL_TELEGRAM_VIP_GROUP_URL = 'https://t.me/+grgdiwbNL6owZWE1';
export const OFFICIAL_MAIN_CHANNEL_ID = '-1003730319875';
export const OFFICIAL_STREAM_GROUP_ID = '-1005611533450';
export const GOOGLE_SHEET_CSV_EXPORT_URL = '/api/catalog-sheet';
export const OFFICIAL_RELEASE_CHAT_IDS = [
  OFFICIAL_MAIN_CHANNEL_ID,
  OFFICIAL_STREAM_GROUP_ID,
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

const isPublicChannelHandleOrUrl = (val: string): boolean => {
  const low = (val || '').trim().toLowerCase();
  return (
    low === '@asiaflixprimeofficial' ||
    low === '@aisaflixprime' ||
    low === 'https://t.me/asiaflixprimeofficial' ||
    low === 'https://t.me/aisaflixprime' ||
    low === 'https://t.me/+yjh68lvfrt9hzdvl'
  );
};

export function resolveReleaseTargetChatIds(primaryChatId?: string): string[] {
  const raw = (primaryChatId || '').trim();
  if (raw.toUpperCase() === 'ALL_OFFICIAL_AND_PARTNER') {
    return Array.from(
      new Set([...OFFICIAL_RELEASE_CHAT_IDS, '-1003910670695', '-1004478664202'])
    );
  }
  if (
    !raw ||
    raw.toUpperCase() === 'ALL_OFFICIAL' ||
    isPublicChannelHandleOrUrl(raw) ||
    raw === DEFAULT_STREAM_RELEASE_ID ||
    raw === '-1005623977250'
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
        p !== '-1005623977250' &&
        p !== DEFAULT_CHAT_SUPPORT_ID &&
        !isPublicChannelHandleOrUrl(p)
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
    .filter((s) => s && s !== '9127939787' && s !== '-1005623977250' && !isPublicChannelHandleOrUrl(s))
    .join(',');
  const chatId = sanitized || DEFAULT_STREAM_RELEASE_ID;
  return { token, chatId, chatIds: resolveReleaseTargetChatIds(chatId) };
}

export function getResolvedChatSupportDestination(settings?: {
  botToken?: string;
  supportBotToken?: string;
  adminSupportChatId?: string;
}): { token: string; chatId: string; botLabel: string } {
  const token = (settings?.supportBotToken || settings?.botToken || '').trim();
  const rawChat = (settings?.adminSupportChatId || '').trim();
  // Never route support/request messages into public stream channels or main channel
  const isBlockedPublicTarget =
    isPublicChannelHandleOrUrl(rawChat) ||
    rawChat === '9127939787' ||
    rawChat === '-1005623977250' ||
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
  fallbackImageUrls?: string[];
  watchUrl: string;
  installUrl?: string;
  channelLink?: string;
  logoUrl?: string;
  bottomCredit?: string;
  isPixelDrainPost?: boolean;
  hasStream?: boolean;
  hasPixelDrain?: boolean;
  hasTeraBox?: boolean;
  hasFileNext?: boolean;
  pixelDrainUrl?: string;
  teraBoxUrl?: string;
  fileNextUrl?: string;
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
  const rawInput = (url || '').trim();
  if (
    !rawInput ||
    (!/^https?:\/\//i.test(rawInput) && !rawInput.startsWith('/') && !rawInput.startsWith('data:'))
  ) {
    return null;
  }

  const loadElementFromSrc = (src: string, revokeObjectUrlOnFinish: boolean): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      if (!src.startsWith('blob:') && !src.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
      }
      const timer = window.setTimeout(() => {
        if (revokeObjectUrlOnFinish && src.startsWith('blob:')) {
          URL.revokeObjectURL(src);
        }
        resolve(null);
      }, 8000);
      img.onload = () => {
        window.clearTimeout(timer);
        if ((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0) {
          resolve(img);
        } else {
          if (revokeObjectUrlOnFinish && src.startsWith('blob:')) {
            URL.revokeObjectURL(src);
          }
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        if (revokeObjectUrlOnFinish && src.startsWith('blob:')) {
          URL.revokeObjectURL(src);
        }
        resolve(null);
      };
      img.src = src;
    });

  const tryLoad = async (targetSrc: string): Promise<HTMLImageElement | null> => {
    if (targetSrc.startsWith('data:')) {
      return await loadElementFromSrc(targetSrc, false);
    }

    const controller = new AbortController();
    const fetchTimer = window.setTimeout(() => controller.abort(), 8000);
    let objUrl = '';
    try {
      const isRelativeOrSameOrigin =
        targetSrc.startsWith('/') ||
        (typeof window !== 'undefined' &&
          Boolean(window.location?.origin) &&
          targetSrc.startsWith(`${window.location.origin}/`));
      const resp = await fetch(targetSrc, {
        method: 'GET',
        credentials: isRelativeOrSameOrigin ? 'same-origin' : 'omit',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob || blob.size === 0) return null;
      if (blob.type && blob.type.toLowerCase().includes('svg')) return null;

      objUrl = URL.createObjectURL(blob);
      const loaded = await loadElementFromSrc(objUrl, true);
      if (!loaded && objUrl) {
        URL.revokeObjectURL(objUrl);
      }
      return loaded;
    } catch {
      if (objUrl) {
        URL.revokeObjectURL(objUrl);
      }
      return null;
    } finally {
      window.clearTimeout(fetchTimer);
    }
  };

  // Resolve through Supabase Permanent Poster Vault while prioritizing CORS-proof /api/image-proxy first
  const vaultResolved = resolvePermanentImageUrl(rawInput) || rawInput;
  const cleanUrl = rawInput;

  const isLocalOrigin =
    typeof window !== 'undefined' &&
    Boolean(window.location?.origin) &&
    vaultResolved.startsWith(`${window.location.origin}/`);
  if (vaultResolved.startsWith('/') || vaultResolved.startsWith('data:') || isLocalOrigin) {
    return await tryLoad(vaultResolved);
  }

  const candidates: string[] = [];
  if (/^https?:\/\//i.test(cleanUrl)) {
    candidates.push(`/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`);
  }
  if (isPermanentVaultUrl(vaultResolved)) {
    candidates.push(vaultResolved);
  }
  if (/^https?:\/\//i.test(cleanUrl)) {
    candidates.push(
      `https://wsrv.nl/?url=${encodeURIComponent(cleanUrl)}&w=1280&h=720&fit=cover&output=jpg`
    );
    candidates.push(cleanUrl);
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      const loaded = await tryLoad(candidate);
      if (loaded) return loaded;
    } catch {
      // try next candidate
    }
  }
  return null;
}

let cachedCleanOfficialLogoCanvas: HTMLCanvasElement | null = null;

async function loadTransparentOfficialLogoCanvas(customUrl?: string): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null;
  if (!customUrl && cachedCleanOfficialLogoCanvas) {
    return cachedCleanOfficialLogoCanvas;
  }

  const localOriginLogoUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/logo-watermark.png`
      : '/logo-watermark.png';
  const targetUrl = (customUrl || '').trim() || localOriginLogoUrl;
  let img = await loadImageForCanvas(targetUrl);
  if (!img && targetUrl !== '/logo-watermark.png') {
    img = await loadImageForCanvas('/logo-watermark.png');
  }
  if (!img && targetUrl !== localOriginLogoUrl) {
    img = await loadImageForCanvas(localOriginLogoUrl);
  }
  if (!img) {
    img = await loadImageForCanvas(DEFAULT_LOGO_URL);
  }
  if (!img || img.width === 0 || img.height === 0) return null;

  const offscreen = document.createElement('canvas');
  offscreen.width = img.naturalWidth || img.width;
  offscreen.height = img.naturalHeight || img.height;
  const octx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!octx) {
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
    return null;
  }

  try {
    octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
  } finally {
    if (img.src.startsWith('blob:')) {
      URL.revokeObjectURL(img.src);
    }
  }

  try {
    const imageData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
    const data = imageData.data;
    const w = offscreen.width;
    const h = offscreen.height;
    const totalPx = w * h;
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let qHead = 0;
    let qTail = 0;

    const isEdgeDarkBox = (idx4: number): boolean => {
      const a = data[idx4 + 3];
      if (a === 0) return false;
      const r = data[idx4];
      const g = data[idx4 + 1];
      const b = data[idx4 + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      return maxC <= 88 && maxC - minC <= 26;
    };

    const enqueueDark = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const pIdx = y * w + x;
      if (visited[pIdx]) return;
      if (isEdgeDarkBox(pIdx * 4)) {
        visited[pIdx] = 1;
        queue[qTail++] = pIdx;
      }
    };

    for (let x = 0; x < w; x++) {
      enqueueDark(x, 0);
      enqueueDark(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      enqueueDark(0, y);
      enqueueDark(w - 1, y);
    }

    while (qHead < qTail) {
      const pIdx = queue[qHead++];
      data[pIdx * 4 + 3] = 0;
      const px = pIdx % w;
      const py = (pIdx - px) / w;
      enqueueDark(px - 1, py);
      enqueueDark(px + 1, py);
      enqueueDark(px, py - 1);
      enqueueDark(px, py + 1);
    }

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;

      if (r < 34 && g < 34 && b < 42 && sat <= 18) {
        data[i + 3] = 0;
      } else if (maxC < 70 && sat <= 18) {
        const factor = Math.max(0, Math.min(1, (maxC - 34) / 36));
        data[i + 3] = Math.round(a * factor);
      }
    }

    octx.putImageData(imageData, 0, 0);
  } catch {
    // Keep drawn image if pixel read is restricted
  }

  if (!customUrl) {
    cachedCleanOfficialLogoCanvas = offscreen;
  }
  return offscreen;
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

function drawSquircleSharpTopRightPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w, y); // Sharp top-right corner (radius 0)
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function buildBannerHeadlineText(payload: BrandedEpisodePostPayload): string {
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();

  if (payload.isMovie || combined.includes('movie')) {
    return 'FULL MOVIE';
  }
  if (payload.isCompleteSeries || combined.includes('complete')) {
    return 'COMPLETE SERIES';
  }
  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPadded = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPadded = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return `EPISODE ${startPadded} - ${endPadded}`;
  }
  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    const epNum = parseInt(singleMatch[1], 10);
    const isFinal =
      Boolean(payload.isFinalEpisode) ||
      (Boolean(payload.totalEpisodesCount) &&
        epNum >= Number(payload.totalEpisodesCount) &&
        Number(payload.totalEpisodesCount) > 1);
    if (isFinal) return 'FINAL EPISODE';
    return `EPISODE ${String(epNum).padStart(2, '0')}`;
  }
  if (payload.isFinalEpisode) {
    return 'FINAL EPISODE';
  }
  return 'NOW STREAMING';
}

function extractAgeDigits(ageRating?: string): string {
  const cleaned = stripRawMediaUrls(ageRating || '');
  const m = cleaned.match(/(\d{1,2})/);
  return m ? m[1] : '16';
}

function buildSeriesHashtagToken(title: string): string {
  const withoutYear = (stripRawMediaUrls(title) || title || 'AsiaFlixPrime')
    .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, '')
    .trim();
  const token = withoutYear
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('')
    .slice(0, 26);
  return `#${token || 'AsiaFlixPrime'}`;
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

export function formatSpacedTitle(rawTitle: string, releaseYear?: number | string): string {
  const titled = formatTitleWithUniqueYear(rawTitle, releaseYear).toUpperCase();
  const words = titled.split(/\s+/).filter(Boolean);
  return words.map((w) => w.split('').join('\u202F')).join('   ');
}

export function formatSpacedLabel(text: string): string {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean
    .split(' ')
    .map((word) => (/^\d+(?:[-–]\d+)?$/.test(word) ? word : word.split('').join('\u202F')))
    .join('  ');
}

function buildSpacedTelegramTitle(rawTitle: string, releaseYear?: number | string): string {
  return formatSpacedTitle(rawTitle, releaseYear);
}

function buildShortBannerSynopsis(rawSynopsis?: string, maxChars = 52): string {
  const clean = stripRawMediaUrls(rawSynopsis || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 3);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace >= Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.replace(/[,;:.\-–—]+$/, '').trim()}...`;
}

function buildBannerHeadlineParts(payload: BrandedEpisodePostPayload): {
  leadWhite: string;
  accentRed: string;
} {
  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combined = `${rawRange} ${rawEp}`.toLowerCase();
  const seasonCode = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;

  if (payload.isMovie || combined.includes('movie')) {
    return { leadWhite: 'FULL ', accentRed: 'MOVIE' };
  }
  if (payload.isCompleteSeries || combined.includes('complete')) {
    return { leadWhite: `${seasonCode} `, accentRed: 'COMPLETE' };
  }
  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  if (rangeMatch) {
    const startPadded = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
    const endPadded = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
    return { leadWhite: 'EPISODE ', accentRed: `${startPadded}-${endPadded}` };
  }
  const singleMatch = (rawRange || rawEp).match(/(\d+)/);
  if (singleMatch) {
    const epNum = parseInt(singleMatch[1], 10);
    const isFinal =
      Boolean(payload.isFinalEpisode) ||
      (Boolean(payload.totalEpisodesCount) &&
        epNum >= Number(payload.totalEpisodesCount) &&
        Number(payload.totalEpisodesCount) > 1);
    if (isFinal) {
      return { leadWhite: 'FINAL ', accentRed: `EP ${String(epNum).padStart(2, '0')}` };
    }
    return { leadWhite: 'EPISODE ', accentRed: String(epNum).padStart(2, '0') };
  }
  if (payload.isFinalEpisode) {
    return { leadWhite: 'FINAL ', accentRed: 'EPISODE' };
  }
  return { leadWhite: 'NOW ', accentRed: 'STREAMING' };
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

function formatTopCastNames(cast?: string[], maxCount = 2): string {
  if (!Array.isArray(cast) || cast.length === 0) return 'Top Asian Cast';
  const expanded = cast.flatMap((entry) =>
    String(entry || '')
      .replace(/^(?:starring|lead cast|cast)\s*[:\-]\s*/i, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\([^)]*$/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .split(/[,;|•\n/]+/)
  );
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const rawItem of expanded) {
    const clean = rawItem
      .replace(/[()[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2 || INVALID_CAST_PLACEHOLDERS.has(clean.toLowerCase())) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(clean);
      if (cleaned.length >= maxCount) break;
    }
  }
  return cleaned.length > 0 ? cleaned.join(', ') : 'Top Asian Cast';
}

function formatTopTwoCastNames(cast?: string[]): string {
  return formatTopCastNames(cast, 2);
}

function formatTopThreeCastNames(cast?: string[]): string {
  return formatTopCastNames(cast, 3);
}

function buildCanonicalWatchInAppUrl(payload: BrandedEpisodePostPayload): string {
  const origin = 'https://asiaflixprime.pages.dev';
  let parsedSlug = '';
  let parsedEp = '';
  let parsedFullMovie = false;

  if (payload.watchUrl) {
    try {
      const parsed = new URL(payload.watchUrl, origin);
      const watchPathMatch = parsed.pathname.match(/^\/watch\/([^/?#]+)(?:\/(full-movie|ep-\d+))?\/?$/i);
      if (watchPathMatch) {
        parsedSlug = decodeURIComponent(watchPathMatch[1]).trim();
        const seg = (watchPathMatch[2] || '').toLowerCase();
        if (seg === 'full-movie') {
          parsedFullMovie = true;
        } else if (seg.startsWith('ep-')) {
          parsedEp = seg.replace(/^ep-/i, '');
        }
      } else {
        parsedSlug = (parsed.searchParams.get('series') || parsed.searchParams.get('drama') || '').trim();
        const rawEpParam = (parsed.searchParams.get('ep') || '').trim().toLowerCase();
        if (rawEpParam === 'full-movie' || rawEpParam === 'movie') {
          parsedFullMovie = true;
        } else if (/^\d+$/.test(rawEpParam)) {
          parsedEp = rawEpParam;
        }
      }
    } catch {
      // ignore invalid watchUrl
    }
  }

  const cleanSlug =
    (payload.slug || '').trim() ||
    parsedSlug ||
    (stripRawMediaUrls(payload.title) || payload.title || 'series')
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') ||
    'series';

  const rawEpText = String(payload.episodeRangeLabel || payload.episodeNumber || '').trim();
  const isMoviePost =
    Boolean(payload.isMovie) ||
    parsedFullMovie ||
    rawEpText.toLowerCase().includes('movie');

  if (isMoviePost) {
    return `${origin}/watch/${encodeURIComponent(cleanSlug)}/full-movie`;
  }

  const epMatch = rawEpText.match(/(\d+)/);
  const resolvedEp = epMatch ? epMatch[1] : parsedEp;
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    rawEpText.toLowerCase().includes('complete');

  if (resolvedEp && !isComplete) {
    return `${origin}/watch/${encodeURIComponent(cleanSlug)}/ep-${encodeURIComponent(String(parseInt(resolvedEp, 10) || 1))}`;
  }

  return `${origin}/watch/${encodeURIComponent(cleanSlug)}`;
}

function buildSeriesEpisodeProgressLine(payload: BrandedEpisodePostPayload): string | null {
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');
  if (isMoviePost) return null;

  const totalFromField =
    typeof payload.totalEpisodesCount === 'number' && payload.totalEpisodesCount > 0
      ? Math.floor(payload.totalEpisodesCount)
      : 0;
  const totalFromText = (() => {
    const m = String(payload.totalEpisodesText || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  })();
  const totalEps = totalFromField || totalFromText;

  const rawRange = (payload.episodeRangeLabel || '').trim();
  const rawEp = String(payload.episodeNumber ?? '').trim();
  const combinedLower = `${rawRange} ${rawEp}`.toLowerCase();
  const rangeMatch = (rawRange || rawEp).match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  const singleMatch = (rawRange || rawEp).match(/(\d+)/);

  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    combinedLower.includes('complete') ||
    (!rawRange && totalEps > 1 && Number(payload.episodeNumber) >= totalEps);

  if (isComplete) {
    if (totalEps > 0) {
      const totalPad = String(totalEps).padStart(2, '0');
      return `📺 Episodes: 01–${totalPad} • Total ${totalEps}/${totalEps} (Complete)`;
    }
    if (rangeMatch) {
      const startPad = String(parseInt(rangeMatch[1], 10)).padStart(2, '0');
      const endPad = String(parseInt(rangeMatch[2], 10)).padStart(2, '0');
      return `📺 Episodes: ${startPad}–${endPad} (Complete)`;
    }
    return '📺 Episodes: Complete Series';
  }

  if (rangeMatch) {
    const startNum = parseInt(rangeMatch[1], 10);
    const endNum = parseInt(rangeMatch[2], 10);
    const startPad = String(startNum).padStart(2, '0');
    const endPad = String(endNum).padStart(2, '0');
    const progressNum = Math.max(startNum, endNum);
    return totalEps > 0
      ? `📺 Episodes: ${startPad}–${endPad} • Total ${progressNum}/${totalEps}`
      : `📺 Episodes: ${startPad}–${endPad}`;
  }

  if (singleMatch) {
    const epNum = parseInt(singleMatch[1], 10);
    const epPad = String(epNum).padStart(2, '0');
    return totalEps > 0
      ? `📺 Episode: ${epPad} • Total ${epNum}/${totalEps}`
      : `📺 Episode: ${epPad}`;
  }

  return totalEps > 0 ? `📺 Episodes: Total ${totalEps}` : null;
}

function buildBrandedTelegramCaptionAndMarkup(payload: BrandedEpisodePostPayload): {
  caption: string;
  replyMarkupObj: { inline_keyboard: Array<Array<{ text: string; url: string }>> };
  watchInAppUrl: string;
  isMoviePost: boolean;
} {

  const spacedTitleAndYear = formatSpacedTitle(payload.title, payload.releaseYear);
  const seasonCode = `S${String(payload.seasonNumber || 1).padStart(2, '0')}`;
  const rawEpText = (payload.episodeRangeLabel || (payload.episodeNumber ? String(payload.episodeNumber) : '')).trim();
  const isMoviePost = Boolean(payload.isMovie) || rawEpText.toLowerCase().includes('movie');
  const rangeMatch = rawEpText.match(/(\d+)\s*[-–to]+\s*(\d+)/i);
  const singleMatch = rawEpText.match(/(\d+)/);

  const totalFromField =
    typeof payload.totalEpisodesCount === 'number' && payload.totalEpisodesCount > 0
      ? Math.floor(payload.totalEpisodesCount)
      : 0;
  const totalFromText = (() => {
    const m = String(payload.totalEpisodesText || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  })();
  const totalEps = totalFromField || totalFromText;
  const uploadedEpNum = rangeMatch
    ? Math.max(parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10))
    : singleMatch
    ? parseInt(singleMatch[1], 10)
    : 0;
  const ep2Digit = singleMatch
    ? String(parseInt(singleMatch[1], 10)).padStart(2, '0')
    : '01';
  const isComplete =
    Boolean(payload.isCompleteSeries) ||
    rawEpText.toLowerCase().includes('complete') ||
    (!rangeMatch && totalEps > 1 && uploadedEpNum >= totalEps);

  const dividerLabel = isMoviePost
    ? formatSpacedLabel('Full Movie')
    : isComplete
    ? `${seasonCode} • ${formatSpacedLabel('Complete')}`
    : rangeMatch
    ? `${seasonCode} • ${formatSpacedLabel(
        `Episode ${String(parseInt(rangeMatch[1], 10)).padStart(2, '0')}-${String(
          parseInt(rangeMatch[2], 10)
        ).padStart(2, '0')}`
      )}`
    : `${seasonCode} • ${formatSpacedLabel(`Episode ${ep2Digit}`)}`;

  const totalEpisodesLine = isMoviePost
    ? `📺 Format: Full Movie`
    : isComplete
    ? totalEps > 0
      ? `📺 Total Episodes: ${totalEps}/${totalEps}`
      : `📺 Total Episodes: Complete`
    : totalEps > 0
    ? `📺 Total Episodes: ${uploadedEpNum || 1}/${totalEps}`
    : uploadedEpNum > 0
    ? `📺 Total Episodes: ${uploadedEpNum}`
    : null;

  const audioLabel = stripRawMediaUrls(payload.audioLabel) || 'Hindi Dubbed';
  const rawRatingStr = String(payload.rating ?? '8.5').replace(/\/10/g, '').trim() || '8.5';
  const ageRating = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const leadCastMax3 = formatTopThreeCastNames(payload.cast);
  const watchInAppUrl = buildCanonicalWatchInAppUrl(payload);
  const installUrl = payload.installUrl || 'https://asiaflixprime.pages.dev/install';
  const channelUrl = OFFICIAL_TELEGRAM_CHANNEL_URL;
  const backupChannelUrl = OFFICIAL_TELEGRAM_VIP_GROUP_URL;

  const hasPixelDrain = Boolean(payload.hasPixelDrain || payload.isPixelDrainPost);
  const hasTeraBox = Boolean(payload.hasTeraBox);
  const hasFileNext = Boolean(payload.hasFileNext);
  const hasAnyDownloadHost = hasPixelDrain || hasTeraBox || hasFileNext;
  const hasStream =
    payload.hasStream !== undefined ? Boolean(payload.hasStream) : !hasAnyDownloadHost;
  const isDownloadOnly = !hasStream && hasAnyDownloadHost;

  const availParts: string[] = [];
  if (hasStream) availParts.push('Stream');
  if (hasPixelDrain) availParts.push('PixelDrain');
  if (hasTeraBox) availParts.push('TeraBox');
  if (hasFileNext) availParts.push('FileNext');
  const availableOptionsLine =
    availParts.length > 0
      ? `✅ Available: ${availParts.join(' • ')}`
      : null;

  const isSafeHttpUrl = (u?: string): u is string =>
    Boolean(u && /^https?:\/\//i.test(u.trim()));

  const caption = [
    `🎬 ${escapeTelegramHtml(spacedTitleAndYear)}`,
    `   ———-✨ ${escapeTelegramHtml(dividerLabel)} ✨———-`,
    '',
    `🔊 ${escapeTelegramHtml(audioLabel)} • 1080p FHD`,
    ...(totalEpisodesLine ? [escapeTelegramHtml(totalEpisodesLine)] : []),
    `⭐️ ${escapeTelegramHtml(rawRatingStr)}/10 • 🔞 ${escapeTelegramHtml(ageRating)}`,
    `👥 ${escapeTelegramHtml(leadCastMax3)}`,
    ...(availableOptionsLine ? [escapeTelegramHtml(availableOptionsLine)] : []),
    '',
    isDownloadOnly ? ` 📥 D O W N L O A D  N O W !` : ` 📌W A T C H  N O W !`,
    `  👉 <a href="${escapeTelegramHtml(watchInAppUrl)}">Click here...</a>`,
    '         ',
    `📲 <a href="${escapeTelegramHtml(installUrl)}">Install Official App</a>`,
    '',
    `📢 <a href="${escapeTelegramHtml(channelUrl)}">Official Channel</a> • 🛡 <a href="${escapeTelegramHtml(backupChannelUrl)}">Backup Channel</a>`,
    '',
    `— Team AsiaFlix Prime ✦`,
  ].join('\n');

  const keyboardRows: Array<Array<{ text: string; url: string }>> = [];
  if (isDownloadOnly) {
    keyboardRows.push([
      {
        text: '📥 Open Downloads in App',
        url: watchInAppUrl,
      },
    ]);
  } else {
    keyboardRows.push([
      {
        text: isMoviePost
          ? '▶️ Watch Full Movie in App'
          : '▶️ Watch Episodes in App',
        url: watchInAppUrl,
      },
    ]);
  }
  const hostButtons: Array<{ text: string; url: string }> = [];
  if (hasFileNext) {
    hostButtons.push({
      text: '📂 FileNext Cloud',
      url: isSafeHttpUrl(payload.fileNextUrl) ? payload.fileNextUrl.trim() : watchInAppUrl,
    });
  }
  if (hasTeraBox) {
    hostButtons.push({
      text: '☁️ TeraBox Link',
      url: isSafeHttpUrl(payload.teraBoxUrl) ? payload.teraBoxUrl.trim() : watchInAppUrl,
    });
  }
  if (hasPixelDrain) {
    hostButtons.push({
      text: '🔥 PixelDrain HD',
      url: isSafeHttpUrl(payload.pixelDrainUrl) ? payload.pixelDrainUrl.trim() : watchInAppUrl,
    });
  }
  for (let i = 0; i < hostButtons.length; i += 2) {
    keyboardRows.push(hostButtons.slice(i, i + 2));
  }
  keyboardRows.push([
    { text: '📲 Install App', url: installUrl },
    { text: '📢 Official Channel', url: channelUrl },
  ]);

  const replyMarkupObj = {
    inline_keyboard: keyboardRows,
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

  // 2. Always draw crisp full-bleed 16:9 widescreen frame (fit=cover), trying fallbackImageUrls if primary fails
  const imageCandidates = Array.from(
    new Set(
      [payload.imageUrl, ...(payload.fallbackImageUrls || [])]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean)
    )
  );
  let bgImg: HTMLImageElement | null = null;
  for (const candidateImgUrl of imageCandidates) {
    bgImg = await loadImageForCanvas(candidateImgUrl);
    if (bgImg && bgImg.width > 0 && bgImg.height > 0) break;
  }
  if (bgImg && bgImg.width > 0 && bgImg.height > 0) {
    try {
      const coverScale = Math.max(1280 / bgImg.width, 720 / bgImg.height);
      const cw = bgImg.width * coverScale;
      const ch = bgImg.height * coverScale;
      ctx.drawImage(bgImg, (1280 - cw) / 2, (720 - ch) / 2, cw, ch);
    } finally {
      if (bgImg.src.startsWith('blob:')) {
        URL.revokeObjectURL(bgImg.src);
      }
    }
  }

  // 3. Smooth bottom dark gradient scrim + subtle top edge scrim
  const bottomScrim = ctx.createLinearGradient(0, 320, 0, 720);
  bottomScrim.addColorStop(0, 'rgba(5,5,9,0)');
  bottomScrim.addColorStop(0.45, 'rgba(5,5,9,0.58)');
  bottomScrim.addColorStop(0.8, 'rgba(5,5,9,0.88)');
  bottomScrim.addColorStop(1, 'rgba(4,4,8,0.97)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, 320, 1280, 400);

  const topScrim = ctx.createLinearGradient(0, 0, 0, 145);
  topScrim.addColorStop(0, 'rgba(5,5,9,0.68)');
  topScrim.addColorStop(1, 'rgba(5,5,9,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, 1280, 145);

  // 4. Top-Left: Real pixel-transparent official AsiaFlix Prime logo (/logo-watermark.png) at 170x120 (x = 32, y = 20)
  const logoCanvas = await loadTransparentOfficialLogoCanvas(payload.logoUrl);
  if (logoCanvas && logoCanvas.width > 0 && logoCanvas.height > 0) {
    ctx.save();
    let srcX = 0;
    let srcY = 0;
    let srcW = logoCanvas.width;
    let srcH = logoCanvas.height;
    try {
      const lctx = logoCanvas.getContext('2d', { willReadFrequently: true });
      if (lctx) {
        const px = lctx.getImageData(0, 0, logoCanvas.width, logoCanvas.height).data;
        let minX = logoCanvas.width;
        let minY = logoCanvas.height;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < logoCanvas.height; y++) {
          for (let x = 0; x < logoCanvas.width; x++) {
            const alpha = px[(y * logoCanvas.width + x) * 4 + 3];
            if (alpha > 14) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX > minX && maxY > minY) {
          srcX = minX;
          srcY = minY;
          srcW = maxX - minX + 1;
          srcH = maxY - minY + 1;
        }
      }
    } catch {}
    const boxW = 170;
    const boxH = 120;
    const fitScale = Math.min(boxW / srcW, boxH / srcH);
    const drawW = Math.round(srcW * fitScale);
    const drawH = Math.round(srcH * fitScale);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(logoCanvas, srcX, srcY, srcW, srcH, 32, 20, drawW, drawH);
    ctx.restore();
  }

  // 5. Top-Right: Glowing Crimson Audio Pill + Sharp-Top-Right Red Age Rating Squircle ("18" + tiny "+")
  const rawAudioLow = (payload.audioLabel || 'Hindi Dubbed').toLowerCase();
  const audioPillText = rawAudioLow.includes('fan')
    ? 'HINDI FAN DUBBED'
    : rawAudioLow.includes('orig') || rawAudioLow.includes('sub')
    ? 'ORIGINAL • ENG SUB'
    : 'IN HINDI DUBBED';

  const ageDigits = extractAgeDigits(payload.ageRating);
  const ageBoxSize = 42;
  const ageBoxX = 1280 - 38 - ageBoxSize;
  const ageBoxY = 30;

  ctx.save();
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  const metrics = ctx.measureText(audioPillText);
  const pillW = Math.min(350, metrics.width + 42);
  const pillX = ageBoxX - 14 - pillW;
  const pillY = 30;

  ctx.shadowColor = 'rgba(229, 9, 20, 0.85)';
  ctx.shadowBlur = 20;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + 42);
  if (rawAudioLow.includes('orig') || rawAudioLow.includes('sub')) {
    pillGrad.addColorStop(0, '#0061ff');
    pillGrad.addColorStop(1, '#00b4d8');
  } else if (rawAudioLow.includes('fan')) {
    pillGrad.addColorStop(0, '#ff1e56');
    pillGrad.addColorStop(1, '#ff7a00');
  } else {
    pillGrad.addColorStop(0, '#c80812');
    pillGrad.addColorStop(1, '#ff1e56');
  }
  ctx.fillStyle = pillGrad;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, 42, 21);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(audioPillText, pillX + 21, pillY + 22);
  ctx.restore();

  // Sharp-top-right Age Rating Squircle + tiny red "+" outside top-right corner
  ctx.save();
  ctx.shadowColor = 'rgba(229, 9, 20, 0.75)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#E50914';
  drawSquircleSharpTopRightPath(ctx, ageBoxX, ageBoxY, ageBoxSize, ageBoxSize, 10);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 20px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ageDigits, ageBoxX + ageBoxSize / 2, ageBoxY + ageBoxSize / 2 + 1);

  // Tiny red '+' right outside sharp top-right corner
  ctx.fillStyle = '#E50914';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 6;
  ctx.font = '900 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', ageBoxX + ageBoxSize + 3, ageBoxY + 4);
  ctx.restore();

  // 6. Bottom-Left Stack (strictly bounded to max 52% of canvas width = 665px so zero overlap with WATCH NOW)
  const leftMargin = 48;
  const maxLeftContentWidth = Math.round(1280 * 0.52); // 665px max width
  const headlineParts = buildBannerHeadlineParts(payload);
  const fullHeadlineText = `${headlineParts.leadWhite}${headlineParts.accentRed}`;
  const cleanAgeRating = stripRawMediaUrls(payload.ageRating) || 'UA 16+';
  const shortSynopsisRaw =
    buildShortBannerSynopsis(payload.synopsis, 52) ||
    buildShortBannerSynopsis(
      `${formatTopTwoCastNames(payload.cast)} • ${cleanAgeRating} • ${payload.releaseYear || '2026'}`,
      52
    );

  // 6c. Very Short 1-Line Clean Synopsis (max 52 chars & strictly <= 52% canvas width)
  ctx.save();
  const synFontSize = 21;
  ctx.font = `600 ${synFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  let synLine = shortSynopsisRaw;
  if (synLine && ctx.measureText(synLine).width > maxLeftContentWidth) {
    let trimmed = synLine.replace(/\.{3}$/, '').trim();
    while (trimmed.length > 10 && ctx.measureText(`${trimmed}...`).width > maxLeftContentWidth) {
      const lastSp = trimmed.lastIndexOf(' ');
      trimmed = lastSp > 6 ? trimmed.slice(0, lastSp) : trimmed.slice(0, -1);
    }
    synLine = `${trimmed.replace(/[,;:.\-–—]+$/, '').trim()}...`;
  }
  ctx.fillStyle = 'rgba(242, 242, 248, 0.92)';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 2;
  if (synLine) {
    ctx.fillText(synLine, leftMargin, 678, maxLeftContentWidth);
  }
  ctx.restore();

  // 6b. Bold Italic Uppercase Split Headline (White "EPISODE " / "S01 " + Glowing Crimson "09" / "COMPLETE")
  const headlineY = 636;
  ctx.save();
  let titleSize = 62;
  ctx.font = `italic 900 ${titleSize}px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif`;
  while (ctx.measureText(fullHeadlineText).width > maxLeftContentWidth && titleSize > 34) {
    titleSize -= 2;
    ctx.font = `italic 900 ${titleSize}px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif`;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // White lead word
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(headlineParts.leadWhite, leftMargin, headlineY);
  const leadW = ctx.measureText(headlineParts.leadWhite).width;

  // Bright glowing crimson accent word/number
  ctx.shadowColor = 'rgba(255, 23, 38, 0.88)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FF1726';
  ctx.fillText(headlineParts.accentRed, leftMargin + leadW, headlineY);
  ctx.restore();

  // 6a. Glossy Dark-Red/Crimson "NEW RELEASE" Pill with Overlapping Glowing Red Circular Play Button on Left Edge
  ctx.save();
  const playCircleR = 24;
  const playCircleCx = leftMargin + playCircleR;
  const pillH = 38;
  const badgeY = headlineY - titleSize - 42;
  const playCircleCy = badgeY + pillH / 2;

  ctx.font = 'italic 900 18px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  const badgeText = 'NEW RELEASE';
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgePillX = playCircleCx - 4;
  const badgePillW = badgeTextW + 52;

  // Pill outer crimson glow + glossy dark-red fill
  ctx.shadowColor = 'rgba(255, 23, 38, 0.65)';
  ctx.shadowBlur = 18;
  const newPillGrad = ctx.createLinearGradient(badgePillX, badgeY, badgePillX + badgePillW, badgeY + pillH);
  newPillGrad.addColorStop(0, '#4a0610');
  newPillGrad.addColorStop(0.5, '#8f0a1d');
  newPillGrad.addColorStop(1, '#3b050d');
  ctx.fillStyle = newPillGrad;
  drawRoundedRectPath(ctx, badgePillX, badgeY, badgePillW, pillH, pillH / 2);
  ctx.fill();

  // Glossy top sheen inside pill
  ctx.shadowBlur = 0;
  const newPillGloss = ctx.createLinearGradient(badgePillX, badgeY, badgePillX, badgeY + pillH * 0.55);
  newPillGloss.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  newPillGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = newPillGloss;
  drawRoundedRectPath(ctx, badgePillX + 1.5, badgeY + 1.5, badgePillW - 3, pillH * 0.5, pillH / 2);
  ctx.fill();

  // Bright crimson glowing rim
  ctx.strokeStyle = 'rgba(255, 45, 65, 0.9)';
  ctx.lineWidth = 1.8;
  drawRoundedRectPath(ctx, badgePillX, badgeY, badgePillW, pillH, pillH / 2);
  ctx.stroke();

  // Bold italic white "NEW RELEASE"
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 6;
  ctx.fillText(badgeText, playCircleCx + playCircleR + 8, playCircleCy + 1);

  // Overlapping bright glowing red circular Play button on left edge
  ctx.shadowColor = 'rgba(255, 23, 38, 0.95)';
  ctx.shadowBlur = 22;
  const playCircleGrad = ctx.createRadialGradient(
    playCircleCx - 5,
    playCircleCy - 5,
    2,
    playCircleCx,
    playCircleCy,
    playCircleR
  );
  playCircleGrad.addColorStop(0, '#ff4d5a');
  playCircleGrad.addColorStop(0.55, '#e50914');
  playCircleGrad.addColorStop(1, '#99060d');
  ctx.fillStyle = playCircleGrad;
  ctx.beginPath();
  ctx.arc(playCircleCx, playCircleCy, playCircleR, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 190, 196, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Crisp white play triangle inside circle
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(playCircleCx - 5, playCircleCy - 9);
  ctx.lineTo(playCircleCx + 10, playCircleCy);
  ctx.lineTo(playCircleCx - 5, playCircleCy + 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 7. Bottom-Right: Glossy Crimson-Gradient "WATCH NOW" Pill with Neon Glow + Overlapping Right Ringed Play Icon
  ctx.save();
  const watchBtnW = 264;
  const watchBtnH = 58;
  const watchBtnR = watchBtnH / 2;
  const rightPlayR = 32;
  const rightPlayCx = 1280 - 48 - rightPlayR;
  const watchBtnX = rightPlayCx - watchBtnW + 18;
  const watchBtnY = 612;
  const rightPlayCy = watchBtnY + watchBtnH / 2;

  // Outer crimson neon glow + glossy crimson-gradient pill
  ctx.shadowColor = 'rgba(255, 23, 38, 0.9)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 3;
  const watchFillGrad = ctx.createLinearGradient(watchBtnX, watchBtnY, watchBtnX, watchBtnY + watchBtnH);
  watchFillGrad.addColorStop(0, '#ff1e35');
  watchFillGrad.addColorStop(0.5, '#c80814');
  watchFillGrad.addColorStop(1, '#7a040c');
  ctx.fillStyle = watchFillGrad;
  drawRoundedRectPath(ctx, watchBtnX, watchBtnY, watchBtnW, watchBtnH, watchBtnR);
  ctx.fill();

  // Top glossy reflection sheen
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const watchGloss = ctx.createLinearGradient(watchBtnX, watchBtnY, watchBtnX, watchBtnY + watchBtnH * 0.52);
  watchGloss.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  watchGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = watchGloss;
  drawRoundedRectPath(ctx, watchBtnX + 2, watchBtnY + 2, watchBtnW - 4, watchBtnH * 0.48, watchBtnR - 2);
  ctx.fill();

  // Bright red outer neon border
  ctx.shadowColor = 'rgba(255, 45, 65, 0.95)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = '#ff5a69';
  ctx.lineWidth = 2.2;
  drawRoundedRectPath(ctx, watchBtnX, watchBtnY, watchBtnW, watchBtnH, watchBtnR);
  ctx.stroke();

  // Bold italic white "WATCH NOW" text centered left of overlapping icon
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 900 26px "Plus Jakarta Sans", "Montserrat", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('WATCH NOW', watchBtnX + (watchBtnW - rightPlayR + 4) / 2, rightPlayCy + 1);

  // Overlapping bright red ringed circular Play icon on right edge
  ctx.shadowColor = 'rgba(255, 23, 38, 0.95)';
  ctx.shadowBlur = 24;
  const rightRingGrad = ctx.createRadialGradient(
    rightPlayCx - 6,
    rightPlayCy - 6,
    2,
    rightPlayCx,
    rightPlayCy,
    rightPlayR
  );
  rightRingGrad.addColorStop(0, '#ff4d5a');
  rightRingGrad.addColorStop(0.55, '#e50914');
  rightRingGrad.addColorStop(1, '#8c050d');
  ctx.fillStyle = rightRingGrad;
  ctx.beginPath();
  ctx.arc(rightPlayCx, rightPlayCy, rightPlayR, 0, Math.PI * 2);
  ctx.fill();

  // Bright ring border
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#ff8a95';
  ctx.lineWidth = 3;
  ctx.stroke();

  // White play triangle inside right circle
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(rightPlayCx - 6, rightPlayCy - 11);
  ctx.lineTo(rightPlayCx + 12, rightPlayCy);
  ctx.lineTo(rightPlayCx - 6, rightPlayCy + 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  return await new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.86);
    } catch {
      resolve(null);
    }
  });
}

export const generateBranded16x9Banner = renderBrandedEpisodeBannerBlob;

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
          imageUrl:
            toTelegram16x9ProxyUrl(resolvePermanentImageUrl(payload.imageUrl || payload.fallbackImageUrls?.find(Boolean))) ||
            resolvePermanentImageUrl(payload.imageUrl || payload.fallbackImageUrls?.find(Boolean)),
          replyMarkup: replyMarkupObj,
          ...(payload.bottomCredit ? { bottomCredit: payload.bottomCredit } : {}),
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
      formData.append('photo', bannerBlob, 'asiaflix-stream-poster.jpg');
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
  totalEpisodesCount?: number;
  audioLabel: string;
  genres: string;
  ageRating: string;
  rating: number;
  statusText: string;
  storyline: string;
  imageUrl: string;
  fallbackImageUrls?: string[];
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
    heroBanner?: string;
    backdrop?: string;
    poster?: string;
    isMovie?: boolean;
    totalEpisodes?: number;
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
      d.thumbnailUrl || d.groupPostImage || d.groupPostUrl || d.heroBanner2 || d.heroBanner || d.backdrop || d.poster || DEFAULT_LOGO_URL;
    const fallbackImages = Array.from(
      new Set(
        [d.thumbnailUrl, d.backdrop, d.heroBanner, d.heroBanner2, d.groupPostImage, d.groupPostUrl, d.poster]
          .filter((u): u is string => Boolean(u && u.trim()))
      )
    );
    const cleanTagsForGenres = (d.tags || []).filter(
      (t) =>
        t &&
        !NON_GENRE_NOISE_SET.has(t.trim().toLowerCase()) &&
        !/dubbed|eng sub/i.test(t)
    );
    const genres =
      (cleanTagsForGenres.length > 0 ? cleanTagsForGenres.slice(0, 2).join(', ') : d.category) || 'Asian Drama';

    const eps = Array.isArray(d.episodes) ? d.episodes : [];
    const resolvedTotalEps = (typeof d.totalEpisodes === 'number' && d.totalEpisodes > 0 ? d.totalEpisodes : eps.length) || undefined;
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
            totalEpisodesCount: resolvedTotalEps,
            audioLabel: t.label,
            genres,
            ageRating: d.ageRating || 'UA 13+',
            rating: d.rating || 9.0,
            statusText: d.statusText || 'Now Streaming',
            storyline: d.synopsis || '',
            imageUrl: poster16x9,
            fallbackImageUrls: fallbackImages,
            watchUrl: `${origin}/watch/${encodeURIComponent(slug)}/ep-${epNum}`,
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
          fallbackImageUrls: fallbackImages,
          watchUrl: `${origin}/watch/${encodeURIComponent(slug)}/full-movie`,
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
          imageUrl:
            toTelegram16x9ProxyUrl(resolvePermanentImageUrl(payload.imageUrl || payload.fallbackImageUrls?.find(Boolean))) ||
            resolvePermanentImageUrl(payload.imageUrl || payload.fallbackImageUrls?.find(Boolean)),
          replyMarkup: replyMarkupObj,
          ...(payload.bottomCredit ? { bottomCredit: payload.bottomCredit } : {}),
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
      formData.append('photo', bannerBlob, 'asiaflix-vega-release.jpg');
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
  if (typeof window === 'undefined') return false;
  try {
    const nativeBridge = (window as any).AsiaFlixNative;
    if (typeof nativeBridge?.requestNotificationPermission === 'function') {
      const res = await nativeBridge.requestNotificationPermission();
      return Boolean(res !== false);
    }
  } catch {}

  if (!('Notification' in window)) {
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
 * Trigger native OS push notification outside browser (prefers Native Android APK bridge on Notification volume,
 * then ServiceWorkerRegistration.showNotification with original colorful AsiaFlix logo).
 */
export function sendNativeBrowserNotification(
  title: string,
  body?: string,
  iconUrl?: string,
  tagId?: string
): void {
  if (typeof window === 'undefined') return;

  const tag = tagId || `asiaflix-alert-${Date.now()}`;
  const messageBody = body || 'New 1080p episode ready to stream on AsiaFlix Prime!';
  const cleanPreviewImage =
    iconUrl && iconUrl !== DEFAULT_LOGO_URL && !iconUrl.endsWith('/pwa-192x192.png') ? iconUrl : undefined;

  try {
    const nativeBridge = (window as any).AsiaFlixNative;
    if (typeof nativeBridge?.showNativeNotification === 'function') {
      const sent = nativeBridge.showNativeNotification(
        title,
        messageBody,
        cleanPreviewImage || '',
        tag,
        'https://asiaflixprime.pages.dev/'
      );
      if (sent) return; // Native Android channel already plays custom chime on Notification volume!
    }
  } catch {}

  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  playNotificationSound();

  const showFallbackNotification = () => {
    try {
      const notif = new Notification(title, {
        body: messageBody,
        icon: PWA_APP_ICON_URL,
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
          icon: PWA_APP_ICON_URL,
          image: cleanPreviewImage,
          badge: PWA_APP_ICON_URL,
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
        ...(params.botToken?.trim() ? { botToken: params.botToken.trim() } : {}),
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
        ...(params.botToken?.trim() ? { botToken: params.botToken.trim() } : {}),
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
