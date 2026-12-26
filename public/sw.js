// Nirmaan offline shell worker (registered in production only).
// Only same-origin GET requests are handled; Supabase, map tiles, and APIs bypass the worker.
const SHELL_STORE = 'nirmaan-shell-v1'
const APP_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png']

async function saveToStore(key, response) {
  if (!response || !response.ok) return
  try {
    const store = await caches.open(SHELL_STORE)
    await store.put(key, response.clone())
  } catch {
    // Ignore quota or private-browsing storage failures.
  }
}

async function handlePage(request) {
  try {
    const fresh = await fetch(request)
    if (new URL(request.url).pathname === '/') await saveToStore('/', fresh)
    return fresh
  } catch {
    return (await caches.match('/')) || Response.error()
  }
}

async function handleAsset(request) {
  const existing = await caches.match(request)
  if (existing) return existing
  const fetched = await fetch(request)
  if (fetched.type === 'basic') await saveToStore(request, fetched)
  return fetched
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_STORE)
      .then((store) => store.addAll(APP_ASSETS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('nirmaan-shell-') && n !== SHELL_STORE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (new URL(request.url).origin !== self.location.origin) return
  event.respondWith(request.mode === 'navigate' ? handlePage(request) : handleAsset(request))
})
