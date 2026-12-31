import type { ParticleMode } from '../components/SakuraCanvas';

export type FestivalThemeId =
  | 'christmas'
  | 'new_year'
  | 'lohri_makar_sankranti'
  | 'republic_day'
  | 'vasant_panchami'
  | 'valentine'
  | 'holi'
  | 'eid_ul_fitr'
  | 'navratri_ram_navami'
  | 'eid_ul_adha'
  | 'independence_day'
  | 'raksha_bandhan'
  | 'janmashtami'
  | 'ganesh_chaturthi'
  | 'durga_puja_dussehra'
  | 'diwali'
  | 'none';

export interface FestivalThemeConfig {
  id: FestivalThemeId;
  name: string;
  greeting: string;
  emoji: string;
  particleMode: ParticleMode;
  accentHex: string;
  pillGradient: string;
  /** Inclusive IST date ranges in 'YYYY-MM-DD' */
  ranges: Array<{ start: string; end: string }>;
}

export const NEW_YEAR_2027_START = Date.parse('2027-01-01T00:00:00+05:30');
export const NEW_YEAR_2027_END = Date.parse('2027-01-02T00:00:00+05:30');

const STORAGE_AUTO_ENABLED_KEY = 'afp_festival_auto_enabled_v1';
const STORAGE_ADMIN_OVERRIDE_KEY = 'afp_festival_admin_override_v1';
const STORAGE_DISMISSED_KEY = 'afp_festival_dismissed_v1';
const STORAGE_NY2027_OWNER_PREVIEW_KEY = 'afp_ny2027_owner_preview_v1';
const STORAGE_NY2027_SPLASH_SHOWN_KEY = 'afp_ny2027_splash_shown_v1';

export const FESTIVAL_THEMES: FestivalThemeConfig[] = [
  {
    id: 'christmas',
    name: 'Christmas',
    greeting: 'Merry Christmas! Warm wishes from AsiaFlix Prime',
    emoji: '🎄',
    particleMode: 'festive_snow',
    accentHex: '#ef4444',
    pillGradient: 'from-red-700/80 via-emerald-800/80 to-amber-700/70',
    ranges: [
      { start: '2026-12-24', end: '2026-12-25' },
      { start: '2027-12-24', end: '2027-12-25' },
    ],
  },
  {
    id: 'new_year',
    name: 'New Year',
    greeting: 'Welcome to 2027! Celebrate with fresh 1080p premieres',
    emoji: '🎆',
    particleMode: 'confetti_gold',
    accentHex: '#a855f7',
    pillGradient: 'from-purple-700/85 via-indigo-800/85 to-amber-600/80',
    ranges: [
      { start: '2027-01-01', end: '2027-01-01' },
      { start: '2028-01-01', end: '2028-01-01' },
    ],
  },
  {
    id: 'lohri_makar_sankranti',
    name: 'Makar Sankranti / Lohri',
    greeting: 'Happy Lohri & Makar Sankranti! Warmth & joy to all',
    emoji: '🪁',
    particleMode: 'diya_sparks',
    accentHex: '#f97316',
    pillGradient: 'from-orange-600/80 via-amber-600/80 to-yellow-600/70',
    ranges: [
      { start: '2026-01-13', end: '2026-01-14' },
      { start: '2027-01-13', end: '2027-01-14' },
    ],
  },
  {
    id: 'republic_day',
    name: 'Republic Day',
    greeting: 'Happy Republic Day! Proudly celebrating India',
    emoji: '🇮🇳',
    particleMode: 'tricolor_petals',
    accentHex: '#ff9933',
    pillGradient: 'from-orange-600/85 via-slate-700/80 to-emerald-700/85',
    ranges: [
      { start: '2026-01-26', end: '2026-01-26' },
      { start: '2027-01-26', end: '2027-01-26' },
    ],
  },
  {
    id: 'vasant_panchami',
    name: 'Vasant Panchami',
    greeting: 'Happy Vasant Panchami! Wishing you wisdom & spring vibes',
    emoji: '🌼',
    particleMode: 'confetti_gold',
    accentHex: '#eab308',
    pillGradient: 'from-yellow-600/80 via-amber-500/75 to-orange-600/75',
    ranges: [
      { start: '2026-01-23', end: '2026-01-23' },
      { start: '2027-02-11', end: '2027-02-11' },
    ],
  },
  {
    id: 'valentine',
    name: "Valentine's Day",
    greeting: "Happy Valentine's Day! Binge the best romance dramas",
    emoji: '💖',
    particleMode: 'sakura',
    accentHex: '#ec4899',
    pillGradient: 'from-pink-600/80 via-rose-600/80 to-red-700/80',
    ranges: [
      { start: '2026-02-14', end: '2026-02-14' },
      { start: '2027-02-14', end: '2027-02-14' },
    ],
  },
  {
    id: 'holi',
    name: 'Holi',
    greeting: 'Happy Holi! Wishing you a festival of bright colors',
    emoji: '🎨',
    particleMode: 'holi_gulal',
    accentHex: '#a855f7',
    pillGradient: 'from-fuchsia-600/80 via-amber-500/80 to-cyan-600/80',
    ranges: [
      { start: '2026-03-04', end: '2026-03-04' },
      { start: '2027-03-21', end: '2027-03-22' },
    ],
  },
  {
    id: 'eid_ul_fitr',
    name: 'Eid-ul-Fitr',
    greeting: 'Eid Mubarak! Peace, happiness & blessings to everyone',
    emoji: '🌙',
    particleMode: 'emerald_stars',
    accentHex: '#10b981',
    pillGradient: 'from-emerald-700/85 via-teal-700/80 to-amber-600/75',
    ranges: [
      { start: '2026-03-20', end: '2026-03-21' },
      { start: '2027-03-10', end: '2027-03-11' },
    ],
  },
  {
    id: 'navratri_ram_navami',
    name: 'Navratri & Ram Navami',
    greeting: 'Shubh Navratri & Ram Navami! Divine joy & strength',
    emoji: '🪔',
    particleMode: 'diya_sparks',
    accentHex: '#f97316',
    pillGradient: 'from-orange-700/85 via-red-700/80 to-amber-600/80',
    ranges: [
      { start: '2026-03-26', end: '2026-03-26' },
      { start: '2027-04-15', end: '2027-04-15' },
    ],
  },
  {
    id: 'eid_ul_adha',
    name: 'Eid-ul-Adha',
    greeting: 'Eid-ul-Adha Mubarak! Warm wishes & harmony',
    emoji: '✨',
    particleMode: 'emerald_stars',
    accentHex: '#059669',
    pillGradient: 'from-emerald-800/85 via-cyan-800/80 to-amber-600/70',
    ranges: [
      { start: '2026-05-27', end: '2026-05-27' },
      { start: '2027-05-17', end: '2027-05-17' },
    ],
  },
  {
    id: 'independence_day',
    name: 'Independence Day',
    greeting: 'Happy Independence Day! Celebrating freedom & unity',
    emoji: '🇮🇳',
    particleMode: 'tricolor_petals',
    accentHex: '#ff9933',
    pillGradient: 'from-orange-600/85 via-slate-700/80 to-emerald-700/85',
    ranges: [
      { start: '2026-08-15', end: '2026-08-15' },
      { start: '2027-08-15', end: '2027-08-15' },
    ],
  },
  {
    id: 'raksha_bandhan',
    name: 'Raksha Bandhan',
    greeting: 'Happy Raksha Bandhan! Celebrating timeless sibling bonds',
    emoji: '🎁',
    particleMode: 'confetti_gold',
    accentHex: '#f43f5e',
    pillGradient: 'from-rose-600/80 via-amber-600/75 to-pink-600/80',
    ranges: [
      { start: '2026-08-28', end: '2026-08-28' },
      { start: '2027-08-17', end: '2027-08-17' },
    ],
  },
  {
    id: 'janmashtami',
    name: 'Janmashtami',
    greeting: 'Happy Janmashtami! Joy, music & devotion to all',
    emoji: '🦚',
    particleMode: 'emerald_stars',
    accentHex: '#06b6d4',
    pillGradient: 'from-indigo-700/85 via-cyan-700/80 to-emerald-700/75',
    ranges: [
      { start: '2026-09-04', end: '2026-09-04' },
      { start: '2027-08-25', end: '2027-08-25' },
    ],
  },
  {
    id: 'ganesh_chaturthi',
    name: 'Ganesh Chaturthi',
    greeting: 'Ganpati Bappa Morya! Shubh Ganesh Chaturthi',
    emoji: '🌺',
    particleMode: 'diya_sparks',
    accentHex: '#ea580c',
    pillGradient: 'from-orange-700/85 via-rose-700/80 to-amber-500/80',
    ranges: [
      { start: '2026-09-14', end: '2026-09-14' },
      { start: '2027-09-04', end: '2027-09-04' },
    ],
  },
  {
    id: 'durga_puja_dussehra',
    name: 'Durga Puja / Dussehra',
    greeting: 'Shubh Durga Puja & Happy Dussehra! Victory of light',
    emoji: '🏹',
    particleMode: 'diya_sparks',
    accentHex: '#dc2626',
    pillGradient: 'from-red-700/85 via-orange-600/80 to-amber-500/80',
    ranges: [
      { start: '2026-10-20', end: '2026-10-20' },
      { start: '2027-10-09', end: '2027-10-09' },
    ],
  },
  {
    id: 'diwali',
    name: 'Diwali',
    greeting: 'Happy Diwali! May your days shine bright with joy',
    emoji: '🪔',
    particleMode: 'diya_sparks',
    accentHex: '#f59e0b',
    pillGradient: 'from-amber-600/85 via-orange-600/85 to-rose-700/80',
    ranges: [
      { start: '2026-11-08', end: '2026-11-08' },
      { start: '2027-10-28', end: '2027-10-29' },
    ],
  },
];

export function getTodayIstDateString(date: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '12';
    const d = parts.find((p) => p.type === 'day')?.value || '24';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function isAutoFestivalThemeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(STORAGE_AUTO_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoFestivalThemeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_AUTO_ENABLED_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('asiaflix:festival-changed'));
  } catch {}
}

export function getAdminFestivalOverride(): FestivalThemeId | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_ADMIN_OVERRIDE_KEY);
    if (!raw) return null;
    if (raw === 'none') return 'none';
    return FESTIVAL_THEMES.some((f) => f.id === raw) ? (raw as FestivalThemeId) : null;
  } catch {
    return null;
  }
}

export function setAdminFestivalOverride(id: FestivalThemeId | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!id) localStorage.removeItem(STORAGE_ADMIN_OVERRIDE_KEY);
    else localStorage.setItem(STORAGE_ADMIN_OVERRIDE_KEY, id);
    window.dispatchEvent(new CustomEvent('asiaflix:festival-changed'));
  } catch {}
}

export function isFestivalGreetingDismissed(id: FestivalThemeId): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const today = getTodayIstDateString();
    return sessionStorage.getItem(STORAGE_DISMISSED_KEY) === `${id}:${today}`;
  } catch {
    return false;
  }
}

export function dismissFestivalGreeting(id: FestivalThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    const today = getTodayIstDateString();
    sessionStorage.setItem(STORAGE_DISMISSED_KEY, `${id}:${today}`);
  } catch {}
}

function toTimestampMs(now: Date | number = Date.now()): number {
  return typeof now === 'number' ? now : now.getTime();
}

export function isNewYear2027WindowActive(now: Date | number = Date.now()): boolean {
  const ms = toTimestampMs(now);
  return ms >= NEW_YEAR_2027_START && ms < NEW_YEAR_2027_END;
}

export function isNewYear2027CountdownActive(now: Date | number = Date.now()): boolean {
  const ms = toTimestampMs(now);
  // Show compact countdown only before Jan 1, 2027 00:00:00 IST (within 48h window)
  const WINDOW_BEFORE_MS = 48 * 60 * 60 * 1000;
  return ms >= NEW_YEAR_2027_START - WINDOW_BEFORE_MS && ms < NEW_YEAR_2027_START;
}

export function getNewYear2027CountdownMs(now: Date | number = Date.now()): number {
  const ms = toTimestampMs(now);
  return Math.max(0, NEW_YEAR_2027_START - ms);
}

export function formatCountdownHms(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

export function isNewYear2027OwnerPreviewEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(STORAGE_NY2027_OWNER_PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

export function setNewYear2027OwnerPreviewEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      sessionStorage.setItem(STORAGE_NY2027_OWNER_PREVIEW_KEY, '1');
      // Reset dismissed state & preview splash flag so owner immediately sees the full experience
      sessionStorage.removeItem(STORAGE_DISMISSED_KEY);
      sessionStorage.removeItem(`${STORAGE_NY2027_SPLASH_SHOWN_KEY}_preview`);
    } else {
      sessionStorage.removeItem(STORAGE_NY2027_OWNER_PREVIEW_KEY);
    }
    window.dispatchEvent(new CustomEvent('asiaflix:festival-changed'));
  } catch {}
}

export function isNewYear2027Active(
  now: Date | number = Date.now(),
  allowOwnerPreview = true
): boolean {
  if (allowOwnerPreview && isNewYear2027OwnerPreviewEnabled()) return true;
  if (!isAutoFestivalThemeEnabled()) return false;
  return isNewYear2027WindowActive(now);
}

export function hasNewYear2027SplashBeenShown(previewMode = false): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const key = previewMode
      ? `${STORAGE_NY2027_SPLASH_SHOWN_KEY}_preview`
      : STORAGE_NY2027_SPLASH_SHOWN_KEY;
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markNewYear2027SplashShown(previewMode = false): void {
  if (typeof window === 'undefined') return;
  try {
    const key = previewMode
      ? `${STORAGE_NY2027_SPLASH_SHOWN_KEY}_preview`
      : STORAGE_NY2027_SPLASH_SHOWN_KEY;
    sessionStorage.setItem(key, '1');
  } catch {}
}

export function detectActiveFestival(
  now: Date = new Date(),
  options?: { allowOwnerPreview?: boolean }
): FestivalThemeConfig | null {
  try {
    const allowOwnerPreview = options?.allowOwnerPreview !== false;
    if (allowOwnerPreview && isNewYear2027OwnerPreviewEnabled()) {
      return FESTIVAL_THEMES.find((f) => f.id === 'new_year') || null;
    }

    const adminOverride = getAdminFestivalOverride();
    if (adminOverride === 'none') return null;
    if (adminOverride) {
      return FESTIVAL_THEMES.find((f) => f.id === adminOverride) || null;
    }
    if (!isAutoFestivalThemeEnabled()) return null;

    // Strict 24-hour IST timestamp window for New Year 2027 (Jan 1 00:00:00 to Jan 2 00:00:00 IST)
    const ms = now.getTime();
    if (isNewYear2027WindowActive(ms)) {
      return FESTIVAL_THEMES.find((f) => f.id === 'new_year') || null;
    }

    const istDate = getTodayIstDateString(now);
    for (const fest of FESTIVAL_THEMES) {
      if (fest.id === 'new_year') {
        // Guard strictly: never show New Year prematurely on Dec 31 or after Jan 1
        if (istDate.startsWith('2026-') || istDate.startsWith('2027-01-01')) continue;
      }
      for (const r of fest.ranges) {
        if (istDate >= r.start && istDate <= r.end) {
          return fest;
        }
      }
    }
    // Fallback check for recurring Christmas Dec 24-25 / New Year Jan 1 ONLY (never Dec 31)
    const md = istDate.slice(5);
    if (md >= '12-24' && md <= '12-25') {
      return FESTIVAL_THEMES.find((f) => f.id === 'christmas') || null;
    }
    if (md === '01-01' && ms >= NEW_YEAR_2027_END) {
      return FESTIVAL_THEMES.find((f) => f.id === 'new_year') || null;
    }
    return null;
  } catch {
    return null;
  }
}

export function applyFestivalThemeToDocument(festival: FestivalThemeConfig | null): void {
  if (typeof document === 'undefined') return;
  try {
    if (!festival || festival.id === 'none') {
      document.documentElement.removeAttribute('data-festival');
    } else {
      document.documentElement.setAttribute('data-festival', festival.id);
    }
  } catch {}
}
