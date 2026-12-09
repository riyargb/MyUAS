/* UJIANKU PWA — service worker v17.
   App shell: cache-first (index, manifest, ikon, CDN Tailwind/Three.js/
   Supabase-JS + CSS font). Data dinamis Supabase: network-only, TIDAK
   di-cache (auth/API). Navigasi tanpa cache + tanpa internet: halaman
   offline. Naikkan CACHE_VERSION tiap rilis agar cache lama terhapus. */
const CACHE_VERSION = 'v17';
const CACHE_NAME = 'ujianku-app-' + CACHE_VERSION;
const APP_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap',
];
const OFFLINE_HTML = '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8" />'
  + '<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
  + '<title>UJIANKU — Offline</title><style>body{margin:0;background:#0B0F19;color:#F8FAFC;'
  + 'font-family:sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;'
  + 'text-align:center;padding:24px;box-sizing:border-box}h1{font-size:22px;margin:0 0 12px}'
  + 'p{color:#94A3B8;font-size:15px;line-height:1.6;margin:0 0 20px}'
  + 'button{background:linear-gradient(135deg,#2563EB,#38BDF8);color:#fff;border:0;border-radius:12px;'
  + 'padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer}</style></head><body><main>'
  + '<h1>UJIANKU sedang offline</h1>'
  + '<p>Latihan membutuhkan koneksi internet pada kunjungan pertama. '
  + 'Setelah halaman ini pernah dibuka, latihan tetap bisa dibuka walau sedang offline. '
  + 'Periksa koneksimu lalu coba lagi.</p>'
  + '<button type="button" onclick="location.reload()">Coba Lagi</button>'
  + '</main></body></html>';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(APP_SHELL.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isSupabaseRequest(url) { return url.hostname.indexOf('supabase.co') !== -1; }
function isShellAsset(url) {
  if (url.origin === self.location.origin) {
    return url.pathname === '/' || url.pathname === '/index.html'
      || url.pathname === '/manifest.webmanifest'
      || url.pathname.indexOf('/icons/') === 0;
  }
  return APP_SHELL.indexOf(url.href) !== -1 || url.hostname === 'fonts.gstatic.com';
}
function offlineResponse() {
  return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  /* 1. Supabase (auth/API/data dinamis): network-only, jangan di-cache. */
  if (isSupabaseRequest(url)) { event.respondWith(fetch(req)); return; }
  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') !== -1;
  /* 2. Navigasi + app shell: cache-first, perbarui cache di latar belakang. */
  if (isNav || isShellAsset(url)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => null);
        if (cached) return cached;
        return network.then((res) => res || offlineResponse());
      })
    );
    return;
  }
  /* 3. Lainnya: network-first, fallback cache. */
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
