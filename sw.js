/* UASKU PWA — service worker v47.
   v17–v19 memakai cache-first untuk navigasi dan CACHE_VERSION tidak pernah
   naik sejak v17, sehingga pengunjung lama terus disajikan index.html lama
   dari cache (screenshot HP 2026-12-09 17:46: tanpa bottom nav v19, hero SVG
   lama, hamburger tanpa label "Menu") padahal v19 sudah live.
   v20 memperbaikinya (dipertahankan di v28):
   - CACHE_VERSION naik ke 'v20' -> browser mengunduh SW baru ini, lalu
     skipWaiting + clients.claim mengaktifkannya segera dan activate
     menghapus SEMUA cache lama (ujianku-app-v17 dst).
   - Navigasi (mode navigate / index.html): NETWORK-FIRST + fallback cache
     bila offline. Pengunjung online SELALU dapat index.html terbaru;
     pengunjung offline tetap dapat halaman dari cache. Respons network yang
     OK ikut disimpan ke cache agar kunjungan offline berikutnya tetap jalan.
   - Aset shell lain (manifest, ikon, og-image, CDN Tailwind/Three.js/
     Supabase-JS, font): tetap cache-first + perbarui cache di latar belakang.
   - Data dinamis Supabase: network-only, TIDAK di-cache (auth/API).
   v36: data soal per prodi (data/<prodiKey>.json) di-cache RUNTIME setelah
   pertama kali dimuat (cache-first + perbarui di latar belakang), supaya
   prodi yang pernah dibuka tetap bisa dipakai offline. Data TIDAK masuk
   APP_SHELL (36 file, ~100 MB total — tidak di-precache).
   v37: CACHE_VERSION naik ke 'v37' (Dashboard + Leaderboard di index-v37.html).
   v38: CACHE_VERSION naik ke 'v38' (perbaikan identity loop akun Google di index-v38.html).
   v39: CACHE_VERSION naik ke 'v39' (perbaikan boot applyI18n di index-v39.html).
   Versi sebelumnya: CACHE_VERSION naik (isolasi data per-akun).
   Versi sebelumnya: CACHE_VERSION naik (halaman terkunci Naskah UAS Asli).
   Versi sebelumnya: CACHE_VERSION naik (jumlah soal di halaman terkunci Naskah UAS Asli).
   Versi sebelumnya: CACHE_VERSION naik (bersihkan keterangan redundan: footer tanpa statistik verifikasi, katalog Bank Soal cukup jumlah mata kuliah, kartu sumber dihapus).
   Versi sebelumnya: CACHE_VERSION naik (jumlah naskah UAS asli hasil refresh SI).
   Versi sebelumnya: CACHE_VERSION naik (jumlah naskah UAS asli hasil refresh semua fakultas).
   Versi sebelumnya: CACHE_VERSION naik (rapikan layout desktop latihan + teaser rilis Naskah UAS Asli).
   v47: CACHE_VERSION naik ke 'v47' (polish layout desktop/laptop semua halaman: kontainer 88rem, Tentang/Dashboard/Panduan dua kolom, katalog 4 kolom xl; index-v47.html). */
const CACHE_VERSION = 'v47';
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
  + '<title>UASKU — Offline</title><style>body{margin:0;background:#0B0F19;color:#F8FAFC;'
  + 'font-family:sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;'
  + 'text-align:center;padding:24px;box-sizing:border-box}h1{font-size:22px;margin:0 0 12px}'
  + 'p{color:#94A3B8;font-size:15px;line-height:1.6;margin:0 0 20px}'
  + 'button{background:linear-gradient(135deg,#2563EB,#38BDF8);color:#fff;border:0;border-radius:12px;'
  + 'padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer}</style></head><body><main>'
  + '<h1>UASKU sedang offline</h1>'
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
function isDataFile(url) {
  return url.origin === self.location.origin && url.pathname.indexOf('/data/') === 0 && url.pathname.endsWith('.json');
}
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
  /* 2b. DATA SOAL per prodi (v36, lazy-load): cache-first + perbarui cache
     di latar belakang. File statis per versi (cache ikut terhapus saat
     CACHE_VERSION naik); kunjungan pertama butuh online, kunjungan
     berikutnya bisa offline bila prodi itu pernah dibuka. Bila offline dan
     belum pernah dibuka -> 504 JSON (bukan halaman offline) supaya aplikasi
     menampilkan modal error + tombol Coba Lagi, bukan crash. */
  if (isDataFile(url)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => null);
        if (cached) return cached;
        return network.then((res) => res || new Response('{"error":"offline"}', { status: 504, headers: { 'Content-Type': 'application/json' } }));
      })
    );
    return;
  }
  /* 2. NAVIGASI (v28, dulu cache-first): NETWORK-FIRST + fallback cache.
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
