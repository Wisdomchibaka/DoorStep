const SHELL_CACHE = 'doorstep-shell-v2'
const PRODUCT_CACHE = 'doorstep-recent-products-v1'
const OFFLINE_URL = '/offline'
const APP_ASSETS = [
  '/',
  OFFLINE_URL,
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
]

const NEVER_CACHE_PREFIXES = ['/cart', '/checkout', '/orders', '/admin', '/sell', '/courier', '/api', '/auth']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_ASSETS))
      .catch(() => {})
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== PRODUCT_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (NEVER_CACHE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return
  }

  // Recently viewed product/shop pages: network-first, fallback to cache, then offline page
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && (url.pathname.startsWith('/p/') || url.pathname.startsWith('/s/'))) {
            const copy = response.clone()
            void caches.open(PRODUCT_CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(async () => {
          const cachedProduct = await caches.match(request)
          if (cachedProduct) return cachedProduct
          const shell = await caches.open(SHELL_CACHE)
          return (await shell.match(OFFLINE_URL)) || Response.error()
        })
    )
    return
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              void caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy))
            }
            return response
          })
      )
    )
  }
})
