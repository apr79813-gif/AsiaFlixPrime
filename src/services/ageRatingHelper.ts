export const USER_AGE_STORAGE_KEY = 'asiaflix_user_age';
export const USER_AGE_UPDATED_EVENT = 'asiaflix:user-age-updated';

export function computeAgeFromDob(dob?: string | null): number | null {
  const raw = (dob || '').trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const monthDiff = now.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (!Number.isFinite(age) || age < 1 || age > 120) return null;
  return age;
}

export function getStoredUserAge(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_AGE_STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1 || n > 120) return null;
    return Math.floor(n);
  } catch {
    return null;
  }
}

export function setStoredUserAge(age: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (age === null || !Number.isFinite(age) || age < 1) {
      localStorage.removeItem(USER_AGE_STORAGE_KEY);
    } else {
      localStorage.setItem(USER_AGE_STORAGE_KEY, String(Math.floor(Math.min(120, age))));
    }
    window.dispatchEvent(new CustomEvent(USER_AGE_UPDATED_EVENT, { detail: { age } }));
  } catch {
    // Ignore storage errors
  }
}

export function isUserUnder18(explicitAge?: number | null): boolean {
  const age = typeof explicitAge === 'number' && Number.isFinite(explicitAge) ? explicitAge : getStoredUserAge();
  return age !== null && age < 18;
}

export interface AgeRatingMeta {
  label: string;
  is18Plus: boolean;
  pillClass: string;
}

export function getAgeRatingMeta(ageRating?: string, fallback: string = 'UA 16+'): AgeRatingMeta {
  const raw = (ageRating || fallback).trim();
  const upper = raw.toUpperCase();

  // 1. A (18+) / Adult
  if (raw.includes('18') || upper.includes('ADULT') || /\bA\s*\(/.test(upper) || upper === 'A') {
    return {
      label: '18+ ADULTS ONLY',
      is18Plus: true,
      pillClass:
        'bg-gradient-to-r from-[#7a0409] to-[#4a0205] text-white border border-[#e50914] shadow-[0_2px_8px_rgba(229,9,20,0.45)] font-black',
    };
  }

  // 2. PG-13
  if (upper.includes('PG')) {
    return {
      label: raw,
      is18Plus: false,
      pillClass:
        'bg-amber-500/15 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.2)]',
    };
  }

  // 3. UA 13+ (includes 13+ and not PG)
  if (raw.includes('13+')) {
    return {
      label: raw,
      is18Plus: false,
      pillClass:
        'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.2)]',
    };
  }

  // 4. UA 16+ (or default)
  return {
    label: raw || 'UA 16+',
    is18Plus: false,
    pillClass:
      'bg-sky-500/15 text-sky-300 border border-sky-500/40 shadow-[0_0_8px_rgba(56,189,248,0.2)]',
  };
}
