// Persistent Device Identity, OS/Native Detection & Demo Session Helpers

export type DeviceCategory = 'mobile' | 'desktop';
export type DetectedPlatformOs = 'android' | 'windows' | 'macos' | 'ios' | 'other';

export interface AsiaFlixNativeBridge {
  getDeviceId?: () => string;
  setScreenProtectionEnabled?: (enabled: boolean) => void;
  openExternalApp?: (url: string) => void;
  openPackageOrStore?: (pkg: string, storeUrl: string) => void;
}

export interface DemoSessionState {
  email: string;
  token: string;
  expiresAt: number;
  note?: string;
  deviceId: string;
  deviceType: DeviceCategory;
}

export const DEVICE_ID_STORAGE_KEY = 'asiaflix_device_install_id';
export const DEVICE_ID_LEGACY_KEY = 'asiaflix_device_install_id_v1';
export const DEVICE_ID_COOKIE_NAME = 'afp_did';
export const DEMO_SESSION_STORAGE_KEY = 'asiaflix_demo_session_v1';
export const TG_VERIFY_TOKEN_KEY = 'asiaflix_tg_verify_token_v1';

const TEN_YEARS_SECONDS = 60 * 60 * 24 * 365 * 10;

function readCookie(name: string): string {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length)).trim();
      } catch {
        return trimmed.slice(prefix.length).trim();
      }
    }
  }
  return '';
}

function writeCookie(name: string, value: string, maxAgeSec = TEN_YEARS_SECONDS): void {
  if (typeof document === 'undefined') return;
  try {
    const secure = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors in restricted environments
  }
}

export function getNativeBridge(): AsiaFlixNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { AsiaFlixNative?: AsiaFlixNativeBridge }).AsiaFlixNative;
}

export function isNativeAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeDesktopApp() || isNativeIosApp()) return false;
  const win = window as unknown as { AsiaFlixNative?: unknown; __ASIAFLIX_NATIVE_APK__?: unknown };
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return Boolean(win.AsiaFlixNative || win.__ASIAFLIX_NATIVE_APK__ || /AsiaFlixNativeAPK/i.test(ua));
}

export function isNativeDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as { __ASIAFLIX_NATIVE_DESKTOP__?: unknown };
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return Boolean(win.__ASIAFLIX_NATIVE_DESKTOP__ || /AsiaFlixNativeDesktop/i.test(ua));
}

export function isNativeIosApp(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /AsiaFlixNativeIOS/i.test(navigator.userAgent || '');
}

export function isAnyProtectedNativeApp(): boolean {
  return isNativeAndroidApk() || isNativeDesktopApp() || isNativeIosApp();
}

export function detectIsIosDevice(userAgent?: string, maxTouchPoints?: number): boolean {
  const ua = userAgent !== undefined ? userAgent : typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const touch =
    maxTouchPoints !== undefined
      ? maxTouchPoints
      : typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
        ? navigator.maxTouchPoints
        : 0;
  return /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);
}

export function detectDeviceOs(userAgent?: string, maxTouchPoints?: number): DetectedPlatformOs {
  const ua = userAgent !== undefined ? userAgent : typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (detectIsIosDevice(ua, maxTouchPoints)) return 'ios';
  if (/Android|AsiaFlixNativeAPK/i.test(ua)) return 'android';
  if (/Windows|Win32|Win64|WOW64/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  return 'other';
}

export function detectClientDeviceType(userAgent?: string, maxTouchPoints?: number): DeviceCategory {
  if (typeof window !== 'undefined' && userAgent === undefined) {
    if (isNativeDesktopApp()) return 'desktop';
    if (isNativeAndroidApk() || isNativeIosApp()) return 'mobile';
  }
  const ua = userAgent !== undefined ? userAgent : typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/AsiaFlixNativeDesktop/i.test(ua)) return 'desktop';
  if (/AsiaFlixNativeAPK|AsiaFlixNativeIOS/i.test(ua)) return 'mobile';
  if (detectIsIosDevice(ua, maxTouchPoints)) return 'mobile';
  if (/Android|webOS|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function isValidDeviceId(candidate: string): boolean {
  const clean = (candidate || '').trim();
  return clean.length >= 6 && clean.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(clean);
}

function generateFreshDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `afp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Stable persistent device ID recovered across Native Bridge -> localStorage -> legacy key -> long-lived cookie.
 * Mirrors the resolved ID back to both localStorage and cookie so WebView cache flushes don't reset device identity.
 */
export function getPersistentDeviceId(): string {
  if (typeof window === 'undefined') return 'device-ssr';

  let resolved = '';

  // 1. Native device identifier exposed by Android APK / Desktop wrapper (if available)
  try {
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.getDeviceId === 'function') {
      const nativeId = String(bridge.getDeviceId() || '').trim();
      if (isValidDeviceId(nativeId)) {
        resolved = nativeId;
      }
    }
  } catch {
    // ignore bridge read error
  }

  // 2. Primary localStorage key
  if (!resolved) {
    try {
      const stored = (localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '').trim();
      if (isValidDeviceId(stored)) resolved = stored;
    } catch {
      // ignore storage error
    }
  }

  // 3. Long-lived cookie recovery (survives Android WebView/Electron localStorage flushes)
  if (!resolved) {
    const cookieId = readCookie(DEVICE_ID_COOKIE_NAME);
    if (isValidDeviceId(cookieId)) resolved = cookieId;
  }

  // 4. Legacy localStorage key fallback
  if (!resolved) {
    try {
      const legacy = (localStorage.getItem(DEVICE_ID_LEGACY_KEY) || '').trim();
      if (isValidDeviceId(legacy)) resolved = legacy;
    } catch {
      // ignore storage error
    }
  }

  // 5. Generate new persistent ID
  if (!resolved) {
    resolved = generateFreshDeviceId();
  }

  // Mirror back to localStorage (both keys) + long-lived cookie
  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, resolved);
    localStorage.setItem(DEVICE_ID_LEGACY_KEY, resolved);
  } catch {
    // ignore storage write error
  }
  writeCookie(DEVICE_ID_COOKIE_NAME, resolved);

  return resolved;
}

/**
 * Toggle native APK / Desktop screenshot & screen-recording protection safely.
 */
export function setNativeScreenProtection(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.setScreenProtectionEnabled === 'function') {
      bridge.setScreenProtectionEnabled(Boolean(enabled));
    }
  } catch {
    // ignore bridge error
  }
}

export function loadDemoSession(): DemoSessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY) || localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSessionState>;
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      clearDemoSession();
      return null;
    }
    return {
      email: parsed.email,
      token: parsed.token,
      expiresAt: parsed.expiresAt,
      note: typeof parsed.note === 'string' ? parsed.note : undefined,
      deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : '',
      deviceType: parsed.deviceType === 'mobile' ? 'mobile' : 'desktop',
    };
  } catch {
    return null;
  }
}

export function saveDemoSession(session: DemoSessionState): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
    localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearDemoSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function saveTgVerifyToken(token: string): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    sessionStorage.setItem(TG_VERIFY_TOKEN_KEY, token);
    localStorage.setItem(TG_VERIFY_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function loadTgVerifyToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sessionStorage.getItem(TG_VERIFY_TOKEN_KEY) || localStorage.getItem(TG_VERIFY_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearTgVerifyToken(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(TG_VERIFY_TOKEN_KEY);
    localStorage.removeItem(TG_VERIFY_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function buildStreamAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const headers: Record<string, string> = {};
  const did = getPersistentDeviceId();
  if (did && did !== 'device-ssr') headers['X-AFP-Device-Id'] = did;
  headers['X-AFP-Device-Type'] = detectClientDeviceType();
  const demo = loadDemoSession();
  if (demo?.token) headers['X-AFP-Demo-Token'] = demo.token;
  const verifyToken = loadTgVerifyToken();
  if (verifyToken) headers['X-AFP-Verify-Token'] = verifyToken;
  return headers;
}

