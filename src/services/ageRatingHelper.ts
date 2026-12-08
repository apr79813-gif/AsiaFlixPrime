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

export function computeUserAge(dob?: string | null): number | null {
  const cleanDob = (dob || '').trim();
  if (!cleanDob) return null;
  const birthDate = new Date(cleanDob.includes('T') ? cleanDob : `${cleanDob}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function isUnder18User(profile?: { dob?: string | null } | null): boolean {
  const age = computeUserAge(profile?.dob);
  return age !== null && age < 18;
}

