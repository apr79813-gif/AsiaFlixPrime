import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from '../lib/supabase';

const MIRROR_STORAGE_KEY = 'asiaflix_poster_mirror_map_v1';
const MIRROR_HYDRATED_AT_KEY = 'asiaflix_mirror_hydrated_at_v1';
const FAILED_VAULT_STORAGE_KEY = 'asiaflix_failed_vault_urls_v2';
export const POSTER_MIRROR_UPDATED_EVENT = 'asiaflix:poster-mirror-updated';
const MIRROR_HYDRATE_TTL_MS = 24 * 60 * 60 * 1000;

const MEMORY_MAP = new Map<string, string>();
const FAILED_VAULT_URLS = new Set<string>();
const IN_FLIGHT = new Set<string>();
const FAILED_ONCE = new Set<string>();
const MIRROR_QUEUE: string[] = [];
let activeWorkers = 0;
let hydratedFromStorage = false;
let hydratedFromSupabase = false;
let notifyTimer: ReturnType<typeof setTimeout> | null = null;
let pendingNotifySourceUrl: string | undefined;
let pendingNotifyMultiple = false;

function ensureLocalStorageHydrated(): void {
  if (hydratedFromStorage || typeof window === 'undefined') return;
  hydratedFromStorage = true;
  try {
    window.localStorage.removeItem('asiaflix_failed_vault_urls_v1');
    const failedRaw = window.localStorage.getItem(FAILED_VAULT_STORAGE_KEY);
    if (failedRaw) {
      const parsedFailed = JSON.parse(failedRaw) as string[];
      if (Array.isArray(parsedFailed)) {
        parsedFailed.forEach((u) => {
          if (typeof u === 'string' && u.startsWith('http')) {
            FAILED_VAULT_URLS.add(u);
          }
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }
  try {
    const raw = window.localStorage.getItem(MIRROR_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      Object.entries(parsed).forEach(([src, perm]) => {
        if (src && perm && typeof perm === 'string' && perm.startsWith('http') && !FAILED_VAULT_URLS.has(perm)) {
          MEMORY_MAP.set(src, perm);
        }
      });
    }
  } catch {
    // Ignore storage read errors
  }
}

function persistLocalStorageMap(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(MEMORY_MAP.entries()).slice(-600);
    window.localStorage.setItem(MIRROR_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota errors
  }
}

function persistFailedVaultUrls(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(FAILED_VAULT_URLS).slice(-250);
    window.localStorage.setItem(FAILED_VAULT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

function scheduleUpdatedDispatch(sourceUrl?: string): void {
  if (typeof window === 'undefined') return;
  if (!sourceUrl) {
    pendingNotifyMultiple = true;
    pendingNotifySourceUrl = undefined;
  } else if (!pendingNotifyMultiple) {
    if (!pendingNotifySourceUrl) {
      pendingNotifySourceUrl = sourceUrl;
    } else if (pendingNotifySourceUrl !== sourceUrl) {
      pendingNotifyMultiple = true;
      pendingNotifySourceUrl = undefined;
    }
  }
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    const detail = pendingNotifySourceUrl ? { sourceUrl: pendingNotifySourceUrl } : undefined;
    pendingNotifySourceUrl = undefined;
    pendingNotifyMultiple = false;
    window.dispatchEvent(new CustomEvent(POSTER_MIRROR_UPDATED_EVENT, { detail }));
  }, 220);
}

export function isPermanentVaultUrl(url?: string): boolean {
  const clean = (url || '').trim();
  return clean.includes('.supabase.co/storage/v1/object/public/media-posters/');
}

export function shouldMirrorImageUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (!/^https?:\/\//i.test(clean)) return false;
  if (isPermanentVaultUrl(clean)) return false;
  if (clean.includes('raw.githubusercontent.com/apr79813-gif/asiaflix-bot/main/logo.png')) return false;
  return true;
}

/**
 * Synchronous lookup so React cards & HeroBanner never flicker during render.
 */
export function resolvePermanentImageUrl(url?: string): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  ensureLocalStorageHydrated();
  if (isPermanentVaultUrl(clean)) return clean;
  const cached = MEMORY_MAP.get(clean);
  if (cached && FAILED_VAULT_URLS.has(cached)) {
    MEMORY_MAP.delete(clean);
    return clean;
  }
  return cached || clean;
}

export function isFailedVaultUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  ensureLocalStorageHydrated();
  return FAILED_VAULT_URLS.has(clean);
}

/**
 * Mark a broken Supabase Vault URL as failed so cards/banners immediately evict it
 * and fall back to /api/image-proxy and wsrv.nl for the original source URL.
 */
export function markImageUrlFailed(failedUrl?: string, sourceHint?: string): void {
  const cleanFailed = (failedUrl || '').trim();
  if (!cleanFailed) return;
  ensureLocalStorageHydrated();

  if (isPermanentVaultUrl(cleanFailed)) {
    FAILED_VAULT_URLS.add(cleanFailed);
    let mutated = false;
    for (const [src, perm] of MEMORY_MAP.entries()) {
      if (perm === cleanFailed) {
        MEMORY_MAP.delete(src);
        FAILED_ONCE.add(src);
        mutated = true;
      }
    }
    if (sourceHint && sourceHint.trim()) {
      MEMORY_MAP.delete(sourceHint.trim());
      FAILED_ONCE.add(sourceHint.trim());
      mutated = true;
    }
    persistFailedVaultUrls();
    if (mutated) {
      persistLocalStorageMap();
    }
  }
}

export function isBlockedImageHost(url?: string): boolean {
  const clean = (url || '').trim();
  if (!/^https?:\/\//i.test(clean)) return false;
  try {
    const host = new URL(clean).hostname.toLowerCase();
    return (
      host === 'i.ibb.co' ||
      host === 'ibb.co' ||
      host.endsWith('.ibb.co') ||
      host === 'i.postimg.cc' ||
      host === 'postimg.cc' ||
      host.endsWith('.postimg.cc') ||
      host === 'files.catbox.moe' ||
      host === 'catbox.moe' ||
      host.endsWith('.catbox.moe') ||
      host === 'asianwiki.com' ||
      host.endsWith('.asianwiki.com')
    );
  } catch {
    return false;
  }
}

export function resolveDisplayImageUrl(url?: string): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  const resolved = resolvePermanentImageUrl(clean);
  if (
    resolved &&
    !isPermanentVaultUrl(resolved) &&
    isBlockedImageHost(resolved) &&
    !resolved.includes('/api/image-proxy') &&
    !resolved.includes('wsrv.nl')
  ) {
    return `https://wsrv.nl/?url=${encodeURIComponent(resolved)}&output=webp&n=-1&q=82`;
  }
  return resolved;
}

/**
 * Deterministic 4-stage image URL chain across every image field provided:
 * Stage 0: Healthy Supabase Vault URL (if any) OR https://wsrv.nl WebP CDN for blocked/throttled hosts (ImgBB/PostImg/Catbox/AsianWiki)
 * Stage 1: /api/image-proxy?url=<encodedOriginal>
 * Stage 2: Remaining direct URL / next series artwork field (poster, backdrop, etc.)
 */
export function buildImageFallbackCandidates(
  rawUrls: Array<string | undefined | null>,
  options?: { wsrvSuffix?: string }
): string[] {
  ensureLocalStorageHydrated();
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (val?: string) => {
    const clean = (val || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };

  const baseWsrvSuffix = options?.wsrvSuffix || '&output=webp&n=-1';
  const wsrvSuffix = baseWsrvSuffix.includes('&q=') ? baseWsrvSuffix : `${baseWsrvSuffix}&q=82`;

  for (const rawInput of rawUrls) {
    const raw = (rawInput || '').trim();
    if (!raw || !/^(https?:\/\/|\/|data:image\/)/i.test(raw)) continue;

    if (raw.startsWith('/') || raw.startsWith('data:image/')) {
      push(raw);
      continue;
    }

    const vaulted = resolvePermanentImageUrl(raw);
    const hasHealthyVault =
      Boolean(vaulted) &&
      vaulted !== raw &&
      isPermanentVaultUrl(vaulted) &&
      !FAILED_VAULT_URLS.has(vaulted);

    if (hasHealthyVault) {
      if (!vaulted.includes('wsrv.nl')) {
        push(`https://wsrv.nl/?url=${encodeURIComponent(vaulted)}&output=webp&q=76&w=640`);
      }
      push(vaulted);
    }

    const proxyImmediately = isBlockedImageHost(raw) && !raw.includes('/api/image-proxy');
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(raw)}`;
    const wsrvUrl = !raw.includes('wsrv.nl')
      ? `https://wsrv.nl/?url=${encodeURIComponent(raw)}${wsrvSuffix}`
      : '';

    if (isPermanentVaultUrl(raw)) {
      const compressedVaultWsrv = !raw.includes('wsrv.nl')
        ? `https://wsrv.nl/?url=${encodeURIComponent(raw)}&output=webp&q=76&w=640`
        : '';
      if (compressedVaultWsrv) push(compressedVaultWsrv);
      if (!FAILED_VAULT_URLS.has(raw)) {
        push(raw);
      }
      if (wsrvUrl) push(wsrvUrl);
      push(proxyUrl);
      continue;
    }

    if (proxyImmediately) {
      if (wsrvUrl) push(wsrvUrl);
      push(proxyUrl);
      push(raw);
    } else {
      push(raw);
      if (wsrvUrl) push(wsrvUrl);
      push(proxyUrl);
    }
  }

  return out;
}

/**
 * Load existing permanent mappings from Supabase table 'poster_mirror_cache'.
 */
export async function hydratePosterMirrorCache(force = false): Promise<number> {
  ensureLocalStorageHydrated();
  if (hydratedFromSupabase && !force) return MEMORY_MAP.size;

  if (!force && typeof window !== 'undefined') {
    try {
      const lastHydrated = Number(window.localStorage.getItem(MIRROR_HYDRATED_AT_KEY) || '0');
      if (lastHydrated > 0 && Date.now() - lastHydrated < MIRROR_HYDRATE_TTL_MS && MEMORY_MAP.size > 0) {
        hydratedFromSupabase = true;
        return MEMORY_MAP.size;
      }
    } catch {
      // Ignore storage read errors
    }
  }

  try {
    const { data, error } = await supabase
      .from('poster_mirror_cache')
      .select('source_url, permanent_url')
      .limit(2000);

    if (!error && Array.isArray(data)) {
      let added = 0;
      for (const row of data) {
        const src = typeof row.source_url === 'string' ? row.source_url.trim() : '';
        const perm = typeof row.permanent_url === 'string' ? row.permanent_url.trim() : '';
        if (src && perm && perm.startsWith('http') && !FAILED_VAULT_URLS.has(perm)) {
          if (MEMORY_MAP.get(src) !== perm) {
            MEMORY_MAP.set(src, perm);
            added++;
          }
        }
      }
      hydratedFromSupabase = true;
      try {
        window.localStorage.setItem(MIRROR_HYDRATED_AT_KEY, String(Date.now()));
      } catch {
        // Ignore storage write errors
      }
      if (added > 0) {
        persistLocalStorageMap();
        scheduleUpdatedDispatch();
      }
    }
  } catch {
    // Keep existing local cache gracefully
  }

  return MEMORY_MAP.size;
}

async function mirrorSingleUrlRequest(sourceUrl: string): Promise<string> {
  try {
    const resp = await fetch('/api/mirror-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceUrl }),
    });
    if (!resp.ok) return sourceUrl;
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      permanentUrl?: string;
      fallback?: boolean;
    };
    const perm = (data.permanentUrl || '').trim();
    if (data.ok && perm && !data.fallback && isPermanentVaultUrl(perm)) {
      MEMORY_MAP.set(sourceUrl, perm);
      persistLocalStorageMap();
      scheduleUpdatedDispatch(sourceUrl);
      return perm;
    }
    return sourceUrl;
  } catch {
    return sourceUrl;
  }
}

function drainMirrorQueue(): void {
  while (activeWorkers < 3 && MIRROR_QUEUE.length > 0) {
    const nextUrl = MIRROR_QUEUE.shift();
    if (!nextUrl) continue;
    if (!shouldMirrorImageUrl(nextUrl) || MEMORY_MAP.has(nextUrl) || IN_FLIGHT.has(nextUrl)) {
      continue;
    }

    activeWorkers++;
    IN_FLIGHT.add(nextUrl);

    void mirrorSingleUrlRequest(nextUrl)
      .then((resolved) => {
        if (!isPermanentVaultUrl(resolved)) {
          FAILED_ONCE.add(nextUrl);
        }
      })
      .finally(() => {
        IN_FLIGHT.delete(nextUrl);
        activeWorkers = Math.max(0, activeWorkers - 1);
        drainMirrorQueue();
      });
  }
}

/**
 * Queue external image (e.g., ImgBB poster/banner) for background mirroring.
 */
export function mirrorExternalImageInBackground(url?: string): void {
  const clean = (url || '').trim();
  ensureLocalStorageHydrated();
  if (!shouldMirrorImageUrl(clean)) return;
  if (MEMORY_MAP.has(clean) || IN_FLIGHT.has(clean) || FAILED_ONCE.has(clean)) return;
  if (!MIRROR_QUEUE.includes(clean)) {
    MIRROR_QUEUE.push(clean);
  }
  drainMirrorQueue();
}

export function mirrorCatalogImagesInBackground(urls: Array<string | undefined>): void {
  ensureLocalStorageHydrated();
  const unique = new Set<string>();
  for (const raw of urls) {
    const clean = (raw || '').trim();
    if (shouldMirrorImageUrl(clean) && !MEMORY_MAP.has(clean) && !FAILED_ONCE.has(clean)) {
      unique.add(clean);
    }
  }
  unique.forEach((u) => {
    if (!MIRROR_QUEUE.includes(u)) MIRROR_QUEUE.push(u);
  });
  drainMirrorQueue();
}

/**
 * Awaited mirror for Admin save & bulk vault backup button.
 */
export async function mirrorExternalImageNow(url?: string): Promise<string> {
  const clean = (url || '').trim();
  if (!clean) return '';
  ensureLocalStorageHydrated();
  if (isPermanentVaultUrl(clean)) return clean;
  const cached = MEMORY_MAP.get(clean);
  if (cached && isPermanentVaultUrl(cached)) return cached;
  if (!shouldMirrorImageUrl(clean)) return clean;
  return await mirrorSingleUrlRequest(clean);
}

export async function mirrorExternalUrlsBatch(
  urls: string[],
  onProgress?: (completed: number, total: number, mirroredCount: number) => void
): Promise<{ total: number; mirroredCount: number }> {
  ensureLocalStorageHydrated();
  const targets = Array.from(
    new Set(
      urls
        .map((u) => (u || '').trim())
        .filter((u) => shouldMirrorImageUrl(u))
    )
  );

  const total = targets.length;
  let completed = 0;
  let mirroredCount = 0;
  onProgress?.(0, total, 0);

  for (let i = 0; i < targets.length; i += 3) {
    const chunk = targets.slice(i, i + 3);
    await Promise.all(
      chunk.map(async (u) => {
        const result = await mirrorExternalImageNow(u);
        if (isPermanentVaultUrl(result)) mirroredCount++;
        completed++;
        onProgress?.(completed, total, mirroredCount);
      })
    );
  }

  return { total, mirroredCount };
}

/**
 * Admin direct file upload into Supabase Storage 'media-posters' bucket.
 */
export async function uploadDirectImageToVault(
  file: File
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!file) return { ok: false, error: 'No image file selected.' };
  const validMime = file.type && file.type.startsWith('image/') && !file.type.includes('svg');
  if (!validMime) {
    return { ok: false, error: 'Please select a PNG, JPG, WEBP, GIF, or AVIF image.' };
  }
  if (file.size > 8 * 1024 * 1024) {
    return { ok: false, error: 'Image must be 8 MB or smaller.' };
  }

  let uploadBody: Blob | File = file;
  let uploadMime = file.type || 'image/jpeg';
  let ext =
    file.type.includes('png')
      ? 'png'
      : file.type.includes('webp')
        ? 'webp'
        : file.type.includes('gif')
          ? 'gif'
          : file.type.includes('avif')
            ? 'avif'
            : 'jpg';

  // Resize non-GIF images > 250 KB client-side to WebP (maxWidth 1080, quality 0.82)
  if (!file.type.includes('gif') && file.size > 250 * 1024 && typeof document !== 'undefined') {
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('decode failed'));
          el.src = objectUrl;
        });
        const maxWidth = 1080;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const webpBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/webp', 0.82)
          );
          if (webpBlob && webpBlob.size > 0 && webpBlob.size < file.size) {
            uploadBody = webpBlob;
            uploadMime = 'image/webp';
            ext = 'webp';
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fallback to original file cleanly
    }
  }

  const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const objectPath = `direct/${Date.now()}-${randomHex}.${ext}`;

  try {
    const cleanBase = SUPABASE_URL.replace(/\/+$/, '');
    const uploadEndpoint = `${cleanBase}/storage/v1/object/media-posters/${objectPath}`;
    const resp = await fetch(uploadEndpoint, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': uploadMime,
        'x-upsert': 'true',
        'Cache-Control': '31536000',
      },
      body: uploadBody,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        error: errText.includes('Bucket') || resp.status === 404
          ? 'Storage bucket "media-posters" missing. Run updated supabase-schema.sql in Supabase SQL Editor.'
          : `Upload failed (${resp.status}).`,
      };
    }

    const publicUrl = `${cleanBase}/storage/v1/object/public/media-posters/${objectPath}`;
    MEMORY_MAP.set(publicUrl, publicUrl);
    persistLocalStorageMap();
    return { ok: true, url: publicUrl };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Direct upload failed.' };
  }
}
