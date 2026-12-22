import { createClient } from '@supabase/supabase-js';

// Supabase project credentials as provided in your AsiaFlix Prime project
export const SUPABASE_URL = 
  import.meta.env.VITE_SUPABASE_URL || 'https://wzkipjjgbszldkvwkydv.supabase.co';

export const SUPABASE_ANON_KEY = 
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_JndNcOb-db3xo84Me6FEXA_QqUn2ocY';

const memoryAuthStore = new Map<string, string>();

const safeStorageAdapter = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Fall back to in-memory store when storage access is denied
    }
    return memoryAuthStore.has(key) ? memoryAuthStore.get(key) ?? null : null;
  },
  setItem: (key: string, value: string): void => {
    memoryAuthStore.set(key, value);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Silently keep session in memory when storage access is denied
    }
  },
  removeItem: (key: string): void => {
    memoryAuthStore.delete(key);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors
    }
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: safeStorageAdapter,
    persistSession: true,
    autoRefreshToken: true,
  },
});

export const ADMIN_EMAILS = ['asiaflixprime@gmail.com'];
export const ADMIN_EMAIL = 'asiaflixprime@gmail.com';
export const OWNER_ADMIN_EMAIL = 'asiaflixprime@gmail.com';

export function isOwnerAdminEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  return clean === OWNER_ADMIN_EMAIL.toLowerCase() || ADMIN_EMAILS.some((e) => e.toLowerCase() === clean);
}
