// AsiaFlix Prime Background Service Worker for Native OS Push Notifications
// Runs even when tabs are minimized or closed.

const CACHE_NAME = 'asiaflix-prime-v5.1.0';
const IMAGE_CACHE_NAME = 'asiaflix-img-cache-v1';
const IMAGE_CACHE_MAX_ENTRIES = 220;
const OFFLINE_VAULT_CACHE = 'asiaflix_offline_vault';
const CORE_PRECACHE_URLS = ['/', '/index.html', '/manifest.json', '/pwa-192x192.png'];
const LOGO_URL = '/pwa-192x192.png';
const BADGE_URL = '/pwa-badge-72x72.png';
const SW_NOTIFS_DISABLED_KEY = '__SW_NOTIFS_DISABLED__';
const TARGET_SITE_URL = 'https://asiaflixprime.pages.dev/';
const SW_FETCH_TIMEOUT_MS = 15000;
const SW_NAV_FETCH_TIMEOUT_MS = 20000;

async function fetchWithTimeout(input, init = {}, timeoutMs = SW_FETCH_TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId = null;
  if (controller) {
    timerId = setTimeout(() => {
      try {
        controller.abort();
      } catch {}
    }, timeoutMs);
  }
  try {
    const options = controller ? { ...init, signal: controller.signal } : init;
    return await fetch(input, options);
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}

let SUPABASE_URL = 'https://wzkipjjgbszldkvwkydv.supabase.co';
let SUPABASE_ANON_KEY = 'sb_publishable_JndNcOb-db3xo84Me6FEXA_QqUn2ocY';

const DB_NAME = 'asiaflix_sw_notif_db';
const STORE_NAME = 'shown_ids';
const CHECK_INTERVAL_MS = 45000;
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

const shownSwNotifIds = new Set();
let dbLoaded = false;
let bgTimerId = null;
let swNotifsDisabled = false;

function openNotifDB() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function loadShownIdsFromDB() {
  if (dbLoaded) return;
  try {
    const db = await openNotifDB();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = req.result || [];
        keys.forEach((k) => {
          const ks = String(k);
          if (ks === SW_NOTIFS_DISABLED_KEY) {
            swNotifsDisabled = true;
          } else {
            shownSwNotifIds.add(ks);
          }
        });
        dbLoaded = true;
        resolve();
      };
      req.onerror = () => {
        dbLoaded = true;
        resolve();
      };
    });
  } catch {
    dbLoaded = true;
  }
}

async function persistSwNotifsDisabled() {
  swNotifsDisabled = true;
  try {
    const db = await openNotifDB();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ id: SW_NOTIFS_DISABLED_KEY, disabled: true, ts: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

async function persistShownIdsToDB(ids) {
  if (!ids || ids.length === 0) return;
  ids.forEach((id) => shownSwNotifIds.add(String(id)));
  try {
    const db = await openNotifDB();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();
      ids.forEach((id) => {
        store.put({ id: String(id), ts: now });
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Fallback to in-memory set only
  }
}

function isInternalRecord(heading) {
  if (!heading) return true;
  const h = String(heading).trim();
  if (h.startsWith('__')) return true;
  const internalTokens = [
    '__CATALOG_SYNC__',
    '__ANALYTICS_EVENT__',
    '__USER_WATCHLIST__',
    '__USER_ACCOUNT__',
    '__ADMIN_NOTICE__',
    '__SYSTEM_SHEET_SNAPSHOT',
    '__OWNER_EXCLUDED_DEVICES__',
    '__REAL_METRICS_GLOBAL__',
    '__REAL_ITEM_STAT__:',
    '__REAL_INSTALL_DIR__',
    '__USER_ACTIVITY_STREAM__:',
    '__VIOLATION_ALERTS_LOG__',
    '__SUSPENDED_USERS_LIST__',
    '__DL_GATE_NONCES__',
    '__TG_GATE_CONFIG__',
    '__TG_VERIFY_SESSIONS__',
    '__TG_VERIFIED_MEMBERS__',
  ];
  return internalTokens.some((token) => h.includes(token));
}

async function hasVisibleClientTab() {
  try {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    return clientList.some((client) => client.visibilityState === 'visible');
  } catch {
    return false;
  }
}

async function fetchLatestNotifications() {
  const endpoints = [
    `${SUPABASE_URL}/rest/v1/release_notifications?select=*&is_published=eq.true&order=created_at.desc&limit=5`,
    `${SUPABASE_URL}/rest/v1/notifications?select=*&order=created_at.desc&limit=5`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, {
        method: 'GET',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data;
        }
      }
    } catch {
      // Try fallback endpoint silently
    }
  }
  return [];
}

async function checkSupabaseNotificationsInBackground() {
  if (swNotifsDisabled) return;
  await loadShownIdsFromDB();

  // Avoid duplicate alerts when an active foreground tab is already handling live sync & display
  const foregroundActive = await hasVisibleClientTab();
  if (foregroundActive) return;

  if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
    return;
  }

  const rows = await fetchLatestNotifications();
  if (!rows || rows.length === 0) return;

  const now = Date.now();
  const newlyShownIds = [];

  for (const row of rows) {
    const id = row.id ? String(row.id) : '';
    const title = row.heading || row.title || '';
    const message = row.message || row.body || 'New update available on AsiaFlix Prime!';
    const posterUrl = row.poster_url || row.posterUrl || undefined;

    if (!id || isInternalRecord(title)) continue;
    if (shownSwNotifIds.has(id)) continue;

    if (row.created_at) {
      const createdMs = new Date(row.created_at).getTime();
      if (!isNaN(createdMs) && now - createdMs > MAX_AGE_MS) {
        newlyShownIds.push(id);
        continue;
      }
    }

    try {
      await self.registration.showNotification(title, {
        body: message,
        icon: LOGO_URL,
        image: posterUrl || undefined,
        badge: BADGE_URL,
        tag: id,
        renotify: false,
        silent: false,
        vibrate: [200, 100, 200],
        data: {
          url: TARGET_SITE_URL,
          notifId: id,
        },
      });
      newlyShownIds.push(id);
    } catch {
      // Ignore individual notification error
    }
  }

  if (newlyShownIds.length > 0) {
    await persistShownIdsToDB(newlyShownIds);
  }
}

function startBackgroundPolling() {
  if (swNotifsDisabled || bgTimerId !== null) return;
  bgTimerId = setInterval(() => {
    checkSupabaseNotificationsInBackground();
  }, CHECK_INTERVAL_MS);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_PRECACHE_URLS.map((url) =>
            fetchWithTimeout(url, { cache: 'reload' }, SW_NAV_FETCH_TIMEOUT_MS).then((res) => {
              if (res && res.ok && res.status === 200 && res.type !== 'opaque') return cache.put(url, res);
              return undefined;
            })
          )
        )
      )
      .catch(() => undefined)
      .then(() => {
        // Only activate immediately on first install; on updates stay in 'waiting' so the Update popup shows cleanly
        if (!self.registration || !self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME && name !== OFFLINE_VAULT_CACHE && name !== IMAGE_CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .catch(() => undefined)
      .then(() => self.clients.claim())
      .then(() => loadShownIdsFromDB())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  const hostname = (url.hostname || '').toLowerCase();
  const matchesBypassDomain = (domain) =>
    hostname === domain || hostname.endsWith('.' + domain);
  const isCacheablePoster =
    hostname === 'wsrv.nl' ||
    hostname.endsWith('.wsrv.nl') ||
    url.pathname.includes('/storage/v1/object/public/media-posters/');
  if (isCacheablePoster && !req.headers.has('range')) {
    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const networkRes = await fetchWithTimeout(req, {}, SW_FETCH_TIMEOUT_MS);
          if (networkRes && networkRes.ok && networkRes.status === 200) {
            const clone = networkRes.clone();
            cache
              .put(req, clone)
              .then(async () => {
                const keys = await cache.keys();
                if (keys.length > IMAGE_CACHE_MAX_ENTRIES) {
                  const excess = keys.slice(0, keys.length - IMAGE_CACHE_MAX_ENTRIES);
                  await Promise.all(excess.map((k) => cache.delete(k)));
                }
              })
              .catch(() => undefined);
          }
          return networkRes;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  if (
    url.pathname.startsWith('/api/') ||
    matchesBypassDomain('nautical-hand.com') ||
    matchesBypassDomain('bancadeltempoidea.org') ||
    matchesBypassDomain('hilltopads.com') ||
    matchesBypassDomain('hilltopads.net') ||
    matchesBypassDomain('adsterra.com') ||
    matchesBypassDomain('highperformanceformat.com') ||
    matchesBypassDomain('effectivegatecpm.com') ||
    matchesBypassDomain('profitablegatecpm.com') ||
    matchesBypassDomain('ok.ru') ||
    matchesBypassDomain('odnoklassniki.ru') ||
    matchesBypassDomain('vk.com') ||
    matchesBypassDomain('vkvideo.ru') ||
    matchesBypassDomain('voe.sx') ||
    matchesBypassDomain('archive.org') ||
    req.destination === 'image' ||
    req.destination === 'video' ||
    req.headers.has('range')
  ) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) return;

  if (url.pathname === '/version.json' || url.pathname.endsWith('/version.json')) {
    event.respondWith(
      fetchWithTimeout(new Request(req, { cache: 'no-store' })).catch(() => Response.error())
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetchWithTimeout(req, { cache: 'no-cache' }, SW_NAV_FETCH_TIMEOUT_MS)
        .then((networkRes) => {
          if (
            networkRes &&
            networkRes.ok &&
            networkRes.status === 200 &&
            networkRes.type !== 'opaque' &&
            !networkRes.redirected
          ) {
            const clone = networkRes.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(req, clone))
              .catch(() => undefined);
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await caches.match(req, { ignoreSearch: true });
          if (cached) return cached;
          const rootFallback = (await caches.match('/')) || (await caches.match('/index.html'));
          if (rootFallback) return rootFallback;
          try {
            return await fetch(req);
          } catch {
            return Response.error();
          }
        })
    );
    return;
  }

  const isNavigation = url.pathname === '/' || url.pathname.endsWith('/index.html');
  const isManifest = url.pathname === '/manifest.json';

  if (!isNavigation && !isManifest) return;

  event.respondWith(
    fetchWithTimeout(new Request(req, { cache: 'no-cache' }))
      .then((networkRes) => {
        if (networkRes && networkRes.ok && networkRes.status === 200 && networkRes.type !== 'opaque') {
          const clone = networkRes.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(req, clone))
            .catch(() => undefined);
        }
        return networkRes;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (isNavigation) {
          const fallback = await caches.match('/index.html');
          if (fallback) return fallback;
        }
        return Response.error();
      })
  );
});

self.addEventListener('push', (event) => {
  if (swNotifsDisabled) return;
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }

  const title = payload.title || payload.heading || 'AsiaFlix Prime';
  const body = payload.body || payload.message || 'New 1080p FHD episode ready to watch!';
  const posterUrl = payload.icon || payload.posterUrl || payload.poster_url || undefined;
  const tag = payload.tag || payload.id || `asiaflix-push-${Date.now()}`;

  event.waitUntil(
    loadShownIdsFromDB().then(async () => {
      if (swNotifsDisabled) return;
      if (shownSwNotifIds.has(String(tag))) return;
      await self.registration.showNotification(title, {
        body,
        icon: LOGO_URL,
        image: posterUrl || undefined,
        badge: BADGE_URL,
        tag: String(tag),
        renotify: false,
        silent: false,
        vibrate: [200, 100, 200],
        data: {
          url: payload.url || TARGET_SITE_URL,
          notifId: String(tag),
        },
      });
      await persistShownIdsToDB([String(tag)]);
    })
  );
});

self.addEventListener('periodicsync', (event) => {
  if (swNotifsDisabled) return;
  if (!event.tag || event.tag === 'asiaflix-bg-notifs') {
    event.waitUntil(
      loadShownIdsFromDB().then(() => {
        if (!swNotifsDisabled) return checkSupabaseNotificationsInBackground();
      })
    );
  }
});

self.addEventListener('sync', (event) => {
  if (swNotifsDisabled) return;
  if (!event.tag || event.tag === 'asiaflix-bg-notifs') {
    event.waitUntil(
      loadShownIdsFromDB().then(() => {
        if (!swNotifsDisabled) return checkSupabaseNotificationsInBackground();
      })
    );
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'FORCE_REFRESH') {
    event.waitUntil(
      caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((n) => n !== OFFLINE_VAULT_CACHE)
              .map((n) => caches.delete(n))
          )
        )
        .then(() => self.skipWaiting())
        .then(() => self.clients.claim())
        .catch(() => undefined)
    );
    return;
  }
  if (data.type === 'DISABLE_SW_NOTIFS') {
    swNotifsDisabled = true;
    if (bgTimerId !== null) {
      clearInterval(bgTimerId);
      bgTimerId = null;
    }
    event.waitUntil(persistSwNotifsDisabled());
    return;
  }
  if (data.type === 'CONFIG') {
    if (data.supabaseUrl) SUPABASE_URL = data.supabaseUrl;
    if (data.supabaseKey) SUPABASE_ANON_KEY = data.supabaseKey;
    event.waitUntil(loadShownIdsFromDB());
  } else if (data.type === 'MARK_SHOWN' && Array.isArray(data.ids)) {
    event.waitUntil(
      loadShownIdsFromDB().then(() => persistShownIdsToDB(data.ids))
    );
  } else if (data.type === 'CHECK_NOTIFICATIONS') {
    if (!swNotifsDisabled) event.waitUntil(checkSupabaseNotificationsInBackground());
  } else if (data.type === 'SHOW_NOTIFICATION' && data.payload) {
    if (swNotifsDisabled) return;
    const p = data.payload;
    const tag = String(p.tag || `asiaflix-sw-${Date.now()}`);
    event.waitUntil(
      loadShownIdsFromDB().then(async () => {
        if (swNotifsDisabled) return;
        await self.registration.showNotification(p.title || 'AsiaFlix Prime', {
          body: p.body || 'New 1080p episode ready to stream!',
          icon: LOGO_URL,
          image: p.image || p.icon || undefined,
          badge: BADGE_URL,
          tag,
          renotify: false,
          silent: false,
          vibrate: [200, 100, 200],
          data: {
            url: p.url || TARGET_SITE_URL,
            notifId: tag,
          },
        });
        await persistShownIdsToDB([tag]);
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || TARGET_SITE_URL;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (
          client.url &&
          (client.url.includes('asiaflixprime.pages.dev') || client.url.startsWith(self.location.origin)) &&
          'focus' in client
        ) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
