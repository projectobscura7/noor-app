/**
 * Noor — Service Worker
 * Offline-first caching for the Noor Islamic companion app.
 */

const SW_VERSION = "noor-v1.2.0";
const APP_SHELL_CACHE = `${SW_VERSION}-app-shell`;
const QURAN_TEXT_CACHE = `${SW_VERSION}-quran-text`;
const QURAN_AUDIO_CACHE = `${SW_VERSION}-quran-audio`;
const API_CACHE = `${SW_VERSION}-api`;
const STATIC_ASSET_CACHE = `${SW_VERSION}-static`;
const AUDIO_CACHE_MAX = 500;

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
      const keys = await caches.keys();
      // Preserve user-downloaded data (audio + Quran text) across version bumps.
      // Only purge app-shell/static/API caches from older versions.
      await Promise.all(
        keys
          .filter(
            (key) =>
              !key.startsWith(SW_VERSION) &&
              !key.includes("-quran-audio") &&
              !key.includes("-quran-text")
          )
          .map((key) => caches.delete(key))
      );
      await pruneAudioCache();
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const isQuranApi = QURAN_API_ORIGINS.some((o) => url.origin === new URL(o).origin);
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin && !isQuranApi) return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;
  if (request.headers.get("RSC") === "1") return;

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
  if (isSameOrigin && url.pathname.startsWith("/api/")) {
    event.respondWith(handleApi(request));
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
    if (networkResponse && networkResponse.ok) cache.put(request, networkResponse.clone());
    return networkResponse;
  } catch (err) {
    // While the browser believes it is ONLINE, a failed navigation means a
    // server hiccup (restart, dev recompile, transient error) — masking it as
    // "You're offline" is misleading. Rethrow so the browser shows its
    // standard unreachable page; only serve the offline shell when actually
    // offline.
    if (navigator.onLine) throw err;
    const cached = await cache.match(request);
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
    fetch(request).then((res) => { if (res && res.ok) cache.put(request, res.clone()); }).catch(() => {});
    return cached;
  }
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) cache.put(request, networkResponse.clone());
    return networkResponse;
  } catch (err) {
    return cached || new Response("", { status: 504 });
  }
}

async function handleQuranApi(request) {
  const cache = await caches.open(QURAN_TEXT_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) cache.put(request, networkResponse.clone());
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
// route forgets no-store (docs/BACKEND-AUDIT-2026-11.md, critic finding).
const CACHEABLE_API_PATHS = [
  /^\/api\/prayer-times$/,
  /^\/api\/quran\//,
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
    if (cacheable) cache.put(request, networkResponse.clone());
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

async function staleWhileRevalidate(request) {
  const cache = await caches.open(APP_SHELL_CACHE);
  const cached = await cache.match(request);
  const networkResponsePromise = fetch(request).then((res) => { if (res && res.ok) cache.put(request, res.clone()); return res; }).catch(() => cached);
  return cached || networkResponsePromise;
}

async function pruneAudioCache() {
  const cache = await caches.open(QURAN_AUDIO_CACHE);
  const keys = await cache.keys();
  if (keys.length <= AUDIO_CACHE_MAX) return;
  const toRemove = keys.slice(0, Math.ceil(keys.length * 0.2));
  await Promise.all(toRemove.map((key) => cache.delete(key)));
}
