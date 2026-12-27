import { createClient } from '@supabase/supabase-js';

// Supabase project credentials as provided in your AsiaFlix Prime project
export const SUPABASE_URL = 
  import.meta.env.VITE_SUPABASE_URL || 'https://wzkipjjgbszldkvwkydv.supabase.co';

export const SUPABASE_ANON_KEY = 
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_JndNcOb-db3xo84Me6FEXA_QqUn2ocY';

const AUTH_VAULT_DB_NAME = 'asiaflix_auth_vault_db';
const AUTH_VAULT_STORE_NAME = 'kv';
const memoryAuthStore = new Map<string, string>();

function openAuthVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(AUTH_VAULT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(AUTH_VAULT_STORE_NAME)) {
            db.createObjectStore(AUTH_VAULT_STORE_NAME);
          }
        } catch {
          // ignore upgrade errors
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetValue(key: string, value: string): Promise<void> {
  const db = await openAuthVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AUTH_VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(AUTH_VAULT_STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteValue(key: string): Promise<void> {
  const db = await openAuthVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AUTH_VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(AUTH_VAULT_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function mirrorAuthVaultKey(key: string, value: string): Promise<void> {
  if (!key) return;
  await idbSetValue(key, value);
}

export async function removeAuthVaultKey(key: string): Promise<void> {
  if (!key) return;
  await idbDeleteValue(key);
}

export async function hydrateAuthStorageFromIdb(): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await openAuthVaultDb();
  if (!db) return;
  try {
    const entries = await new Promise<Array<[string, string]>>((resolve) => {
      const results: Array<[string, string]> = [];
      try {
        const tx = db.transaction(AUTH_VAULT_STORE_NAME, 'readonly');
        const store = tx.objectStore(AUTH_VAULT_STORE_NAME);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve(results);
            return;
          }
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            results.push([cursor.key, cursor.value]);
          }
          cursor.continue();
        };
        cursorReq.onerror = () => resolve(results);
      } catch {
        resolve(results);
      }
    });

    for (const [key, value] of entries) {
      if (!value) continue;
      if (!memoryAuthStore.has(key)) {
        memoryAuthStore.set(key, value);
      }
      try {
        if (window.localStorage && !window.localStorage.getItem(key)) {
          window.localStorage.setItem(key, value);
        }
      } catch {
        // ignore storage quota/access errors
      }
    }
  } catch {
    // ignore hydration errors
  }
}

const safeStorageAdapter = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const localVal = window.localStorage.getItem(key);
        if (localVal !== null) return localVal;
      }
    } catch {
      // Fall back to native / in-memory store when storage access is denied
    }
    try {
      const nativeBridge = (window as unknown as { AsiaFlixNative?: { getPersistentAuth?: (k: string) => string | null } }).AsiaFlixNative;
      const nativeVal = nativeBridge?.getPersistentAuth?.(key);
      if (typeof nativeVal === 'string' && nativeVal.length > 0) {
        memoryAuthStore.set(key, nativeVal);
        try {
          window.localStorage?.setItem(key, nativeVal);
        } catch {}
        return nativeVal;
      }
    } catch {
      // ignore native bridge errors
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
    try {
      const nativeBridge = (window as unknown as { AsiaFlixNative?: { savePersistentAuth?: (k: string, v: string) => void } }).AsiaFlixNative;
      if (typeof nativeBridge?.savePersistentAuth === 'function') {
        nativeBridge.savePersistentAuth(key, value);
      }
    } catch {
      // ignore native bridge errors
    }
    void idbSetValue(key, value);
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
    try {
      const nativeBridge = (window as unknown as { AsiaFlixNative?: { removePersistentAuth?: (k: string) => void } }).AsiaFlixNative;
      if (typeof nativeBridge?.removePersistentAuth === 'function') {
        nativeBridge.removePersistentAuth(key);
      }
    } catch {
      // ignore native bridge errors
    }
    void idbDeleteValue(key);
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: safeStorageAdapter,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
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
