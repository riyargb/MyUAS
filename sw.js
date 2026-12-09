/* UJIANKU PWA — service worker v20 (PERBAIKAN DARURAT CACHE).
   v17–v19 memakai cache-first untuk navigasi dan CACHE_VERSION tidak pernah
   naik sejak v17, sehingga pengunjung lama terus disajikan index.html lama
   dari cache (screenshot HP 2026-12-09 17:46: tanpa bottom nav v19, hero SVG
   lama, hamburger tanpa label "Menu") padahal v19 sudah live.
   v20 memperbaikinya:
   - CACHE_VERSION naik ke 'v20' -> browser mengunduh SW baru ini, lalu
     skipWaiting + clients.claim mengaktifkannya segera dan activate
     menghapus SEMUA cache lama (ujianku-app-v17 dst).
   - Navigasi (mode navigate / index.html): NETWORK-FIRST + fallback cache
     bila offline. Pengunjung online SELALU dapat index.html terbaru;
     pengunjung offline tetap dapat halaman dari cache. Respons network yang
     OK ikut disimpan ke cache agar kunjungan offline berikutnya tetap jalan.
   - Aset shell lain (manifest, ikon, og-image, CDN Tailwind/Three.js/
     Supabase-JS, font): tetap cache-first + perbarui cache di latar belakang.
   - Data dinamis Supabase: network-only, TIDAK di-cache (auth/API). */
const CACHE_VERSION = 'v20';
const CACHE_NAME = 'ujianku-app-' + CACHE_VERSION;
const APP_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'og-image.png',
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
      || url.pathname === '/og-image.png'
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
  /* 2. NAVIGASI (v20, dulu cache-first): NETWORK-FIRST + fallback cache.
     Online -> selalu versi terbaru dari server (dan simpan ke cache).
     Offline -> sajikan cache; bila belum ada cache -> halaman offline. */
  if (isNav) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || offlineResponse()))
    );
    return;
  }
  /* 3. Aset app shell (bukan navigasi): cache-first, perbarui cache di latar belakang. */
  if (isShellAsset(url)) {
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
  /* 4. Lainnya: network-first, fallback cache. */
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
