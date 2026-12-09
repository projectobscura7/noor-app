/**
 * Noor — Service Worker
 * Offline-first caching for the Noor Islamic companion app.
 *
 * Cache inventory:
 *   noor-vX-app-shell  — navigations + precache (user-independent HTML only)
 *   noor-vX-quran-text — proxied Quran text/tafsir/tajweed JSON
 *   noor-vX-api        — allowlisted public API JSON
 *   noor-vX-static     — images/fonts/styles/scripts
 *   noor-vX-quran-audio— streamed avatars of per-ayah audio
 *   quran-audio-<reciter> — user-downloaded recitations (owned by the page,
 *                           never deleted by a version bump)
 *   dhikr-library-v1  — last successful public Dhikr library response
 *   dhikr-media-v1    — user-downloaded Dhikr audio/video (owned by the page,
 *                        survives version bumps)
 */

const SW_VERSION = "noor-v1.8.0";
const APP_SHELL_CACHE = `${SW_VERSION}-app-shell`;
const QURAN_TEXT_CACHE = `${SW_VERSION}-quran-text`;
const QURAN_AUDIO_CACHE = `${SW_VERSION}-quran-audio`;
const API_CACHE = `${SW_VERSION}-api`;
const STATIC_ASSET_CACHE = `${SW_VERSION}-static`;
// Unversioned so user-downloaded media and the public library snapshot survive
// a service-worker upgrade.
const DHIKR_LIBRARY_CACHE = "dhikr-library-v1";
const DHIKR_MEDIA_CACHE = "dhikr-media-v1";
const AUDIO_CACHE_MAX = 500;
const API_CACHE_MAX = 200;

const APP_SHELL_URLS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/offline.html",
];

const QURAN_API_ORIGINS = [
  "https://api.alquran.cloud",
  "https://cdn.islamic.network",
  "https://api.quran.com",
  "https://everyayah.com",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_SHELL_CACHE);
      await Promise.allSettled(
        APP_SHELL_URLS.map((url) =>
          fetch(url, { cache: "reload" })
            .then((res) => (res.ok ? cache.put(url, res.clone()) : null))
            .catch(() => null)
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Keep exactly the current-version caches plus user-downloaded audio
      // (`quran-audio-<reciter>` — note: NO leading version prefix). The old
      // substring rule deleted those downloads on every activation.
      const current = new Set([
        APP_SHELL_CACHE,
        QURAN_TEXT_CACHE,
        QURAN_AUDIO_CACHE,
        API_CACHE,
        STATIC_ASSET_CACHE,
        DHIKR_LIBRARY_CACHE,
        DHIKR_MEDIA_CACHE,
      ]);
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !current.has(key) && !key.startsWith("quran-audio-"))
          .map((key) => caches.delete(key))
      );
      await pruneAudioCache();
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "PURGE_USER_CACHES") {
    event.waitUntil(purgeUserCaches());
  }
});

// ── Web Push prayer reminders ──────────────────────────────────────
// The server sends JSON { title, body, url, tag }. A malformed payload still
// produces a generic notification instead of a push event error.
self.addEventListener("push", (event) => {
  let payload = {
    title: "Noor",
    body: "",
    url: "/en/prayer-times",
    tag: "noor-prayer",
  };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    /* keep the defaults */
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) || "/en/prayer-times";

  event.waitUntil(
    (async () => {
      const url = new URL(target, self.location.origin);
      if (url.origin !== self.location.origin) return;

      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const exact = windows.find((client) => client.url === url.href);
      if (exact && "focus" in exact) return exact.focus();

      const focused = windows.find((client) => client.focused);
      if (focused && "navigate" in focused) {
        await focused.navigate(url.href);
        return focused.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url.href);
    })()
  );
});

/** Remove cached API responses and user-specific pages (logout / account delete). */
async function purgeUserCaches() {
  await caches.delete(API_CACHE);
  const cache = await caches.open(APP_SHELL_CACHE);
  const requests = await cache.keys();
  await Promise.all(
    requests
      .filter((req) => {
        const path = new URL(req.url).pathname;
        return !APP_SHELL_URLS.includes(path) && !path.startsWith("/icons/");
      })
      .map((req) => cache.delete(req))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isQuranApi = QURAN_API_ORIGINS.some((o) => url.origin === new URL(o).origin);
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin && !isQuranApi) return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;
  if (request.headers.get("RSC") === "1") return;

  // API first: an API response must never be treated as a navigation (the old
  // order stored top-level /api/ navigations in the app-shell cache).
  // Dhikr library JSON is public and safe to snapshot; downloaded media is
  // served cache-first by the same service worker.
  if (isSameOrigin && url.pathname === "/api/dhikr/library") {
    event.respondWith(handleDhikrLibrary(request));
    return;
  }
  if (isSameOrigin && url.pathname.startsWith("/api/dhikr/media/")) {
    event.respondWith(handleDhikrMedia(request));
    return;
  }
  if (isSameOrigin && url.pathname.startsWith("/api/")) {
    event.respondWith(handleApi(request));
    return;
  }
  if (isSameOrigin && url.pathname === "/manifest.json") {
    event.respondWith(handleManifest(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (isQuranApi && (url.pathname.endsWith(".mp3") || url.pathname.includes("/audio/"))) {
    event.respondWith(handleAudio(request));
    return;
  }
  if (isQuranApi) {
    event.respondWith(handleQuranApi(request));
    return;
  }
  if (["image", "font", "style", "script"].includes(request.destination)) {
    event.respondWith(handleStaticAsset(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});

async function handleNavigation(request) {
  const cache = await caches.open(APP_SHELL_CACHE);
  try {
    const networkResponse = await fetch(request);
    // Only cache user-independent HTML. Account pages server-render the
    // session (email/name) and carry private/no-store — never store those.
    // The public Dhikr screen is the one deliberate no-store exception: it is
    // user-independent and must load offline so downloaded media is usable.
    const cacheControl = (networkResponse.headers.get("cache-control") || "").toLowerCase();
    const contentType = networkResponse.headers.get("content-type") || "";
    const pathname = new URL(request.url).pathname;
    const isOfflineDhikrPage = /^\/(?:en|ru|ar)\/dhikr\/?$/.test(pathname);
    const cacheable =
      networkResponse.ok &&
      contentType.includes("text/html") &&
      (isOfflineDhikrPage ||
        (!cacheControl.includes("no-store") && !cacheControl.includes("private")));
    if (cacheable) {
      try {
        await cache.put(request, networkResponse.clone());
      } catch {
        // Cache.put can fail (quota, Vary: *) — never fail the response.
      }
    }
    return networkResponse;
  } catch (err) {
    // While the browser believes it is ONLINE, a failed navigation means a
    // server hiccup (restart, dev recompile, transient error) — masking it as
    // "You're offline" is misleading. Rethrow so the browser shows its
    // standard unreachable page; only serve the offline shell when actually
    // offline.
    if (navigator.onLine) throw err;
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;
    const offline = await cache.match("/offline.html");
    if (offline) return offline;
    return new Response("<!doctype html><title>Offline</title><body style='font-family:system-ui;padding:2rem'><h1>You're offline</h1></body>", { status: 503, headers: { "Content-Type": "text/html" } });
  }
}

async function handleStaticAsset(request) {
  const cache = await caches.open(STATIC_ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    fetch(request)
      .then(async (res) => {
        if (res && res.ok) {
          try {
            await cache.put(request, res.clone());
          } catch {
            /* quota */
          }
        }
      })
      .catch(() => {});
    return cached;
  }
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      try {
        await cache.put(request, networkResponse.clone());
      } catch {
        /* quota */
      }
    }
    return networkResponse;
  } catch (err) {
    return cached || new Response("", { status: 504 });
  }
}

async function handleQuranApi(request) {
  const cache = await caches.open(QURAN_TEXT_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      try {
        await cache.put(request, networkResponse.clone());
      } catch {
        /* quota */
      }
    }
    return networkResponse;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
}

// Public, URL-keyed, safe-to-cache API paths (catalog/proxy reads).
// Everything else — auth/*, admin/*, bookmarks, collections, progress,
// prayer-log, dhikr, newsletter, contact, feedback, health — is user data or
// state-changing and must NEVER be cached by the service worker, even when the
// route forgets no-store.
// Audio proxies and /api/quran/search are deliberately excluded: audio is
// owned by the page's bounded downloads cache, and search is unbounded
// URL-keyed content (cache-poisoning surface).
const CACHEABLE_API_PATHS = [
  /^\/api\/quran\/surah$/,
  /^\/api\/quran\/surah\/\d{1,3}$/,
  /^\/api\/quran\/wordbyword\/\d{1,3}$/,
  /^\/api\/quran\/tafsir\/\d{1,3}$/,
  /^\/api\/quran\/tajweed\/\d{1,3}$/,
  /^\/api\/editions$/,
  /^\/api\/verse-of-the-day$/,
  /^\/api\/reciters$/,
  /^\/api\/islamic-events$/,
  /^\/api\/tajweed-rules$/,
  /^\/api\/prayer-methods$/,
  /^\/api\/ebooks$/, // catalog list only — stream/download are sub-paths
];

function isCacheableApi(url) {
  return CACHEABLE_API_PATHS.some((re) => re.test(url.pathname));
}

/**
 * The Dhikr library is public, user-independent JSON. Cache the last successful
 * response despite its `no-store` header so a downloaded library remains
 * browsable offline; online requests always refresh it first.
 */
async function handleDhikrLibrary(request) {
  const cache = await caches.open(DHIKR_LIBRARY_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      try {
        await cache.put(request, networkResponse.clone());
        const keys = await cache.keys();
        if (keys.length > 20) {
          await Promise.all(keys.slice(0, keys.length - 20).map((key) => cache.delete(key)));
        }
      } catch {
        /* quota */
      }
    }
    return networkResponse;
  } catch {
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

/**
 * Cache-first for media the user explicitly downloaded. Non-downloaded media
 * stays network-only; downloaded files survive SW version bumps.
 */
async function handleDhikrMedia(request) {
  const cache = await caches.open(DHIKR_MEDIA_CACHE);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch {
    return new Response("", { status: 503 });
  }
}

async function handleApi(request) {
  const url = new URL(request.url);
  // Network-only for user data / admin / auth — never store PII in the Cache API.
  if (!isCacheableApi(url)) {
    try {
      return await fetch(request);
    } catch {
      return new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
    }
  }

  const cache = await caches.open(API_CACHE);
  try {
    const networkResponse = await fetch(request);
    // Respect no-store/private and skip empty responses.
    const cacheControl = networkResponse.headers.get("cache-control") || "";
    const cacheable = networkResponse.ok &&
      networkResponse.status !== 204 &&
      !cacheControl.includes("no-store") &&
      !cacheControl.includes("private");
    if (cacheable) {
      try {
        await cache.put(request, networkResponse.clone());
        await pruneApiCache();
      } catch {
        /* quota */
      }
    }
    return networkResponse;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
}

async function handleAudio(request) {
  const cache = await caches.open(QURAN_AUDIO_CACHE);
  // Strip Range header for cache lookup so seeking still hits cache
  const lookupUrl = new URL(request.url);
  const cached = await cache.match(lookupUrl.href);
  if (cached) return cached;
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      // Cache the full body (no Range) so future seeks hit cache
      try {
        const cacheableRequest = new Request(request.url);
        await cache.put(cacheableRequest, networkResponse.clone());
        await pruneAudioCache();
      } catch {
        // Cache.put can fail on quota — never fail the response because of it
      }
    }
    return networkResponse;
  } catch (err) {
    return cached || new Response("", { status: 504 });
  }
}

/**
 * The manifest URL stays stable across releases, so a stale cached copy can pin
 * an old orientation/display mode. Revalidate it first; fall back to the
 * install-time precache when offline.
 */
async function handleManifest(request) {
  const cache = await caches.open(APP_SHELL_CACHE);
  try {
    const networkResponse = await fetch(request, { cache: "no-cache" });
    if (networkResponse && networkResponse.ok) {
      try {
        await cache.put("/manifest.json", networkResponse.clone());
      } catch {
        /* quota */
      }
    }
    return networkResponse;
  } catch {
    const cached = await cache.match("/manifest.json", { ignoreVary: true });
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function staleWhileRevalidate(request) {
  // Attachments and non-document payloads (e.g. the ~28 MB project ZIP) must
  // not be copied into the app-shell cache.
  if (request.destination === "" || request.destination === "document") {
    return fetch(request).catch(() => new Response("", { status: 504 }));
  }
  const cache = await caches.open(APP_SHELL_CACHE);
  const cached = await cache.match(request);
  const networkResponsePromise = fetch(request)
    .then(async (res) => {
      if (res && res.ok) {
        try {
          await cache.put(request, res.clone());
        } catch {
          /* quota */
        }
      }
      return res;
    })
    .catch(() => cached);
  return cached || networkResponsePromise;
}

async function pruneAudioCache() {
  const cache = await caches.open(QURAN_AUDIO_CACHE);
  const keys = await cache.keys();
  if (keys.length <= AUDIO_CACHE_MAX) return;
  const toRemove = keys.slice(0, Math.ceil(keys.length * 0.2));
  await Promise.all(toRemove.map((key) => cache.delete(key)));
}

async function pruneApiCache() {
  const cache = await caches.open(API_CACHE);
  const keys = await cache.keys();
  if (keys.length <= API_CACHE_MAX) return;
  const toRemove = keys.slice(0, keys.length - API_CACHE_MAX);
  await Promise.all(toRemove.map((key) => cache.delete(key)));
}
