// Offline support for the Greek vocabulary player. Version changes whenever the content does.
const VERSION = '25b6b9a0f1';
const CACHE = 'gv-' + VERSION;
const ASSETS = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "10_Verbs.mp3", "11_Jobs.mp3", "12_Places.mp3", "13_Positions.mp3", "14_Future.mp3", "1_Colors.mp3", "2_Clothes.mp3", "3_Transport_and_Directions.mp3", "4_House_Rooms_and_Outside.mp3", "5_Weather.mp3", "6_Time_and_Hours.mp3", "7_Fruits_and_Vegetables.mp3", "8_Supermarket.mp3", "9_Home_Appliances.mp3"];

self.addEventListener('install', e => {
  // Always download fresh, complete copies (the browser may hold partial audio from earlier playback).
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gv-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if (e.data === 'status') caches.open(CACHE).then(async c => {
    let n = 0; for (const a of ASSETS) if (await c.match(a)) n++;
    e.source.postMessage({ type: 'status', have: n, total: ASSETS.length, version: VERSION });
  });
});
// Audio players ask for byte ranges; answer them from the saved copy.
async function ranged(req, res) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return res;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  let start = m[1] === '' ? Math.max(0, size - +m[2]) : +m[1];
  let end = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], size - 1) : size - 1;
  if (start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
    'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isPage) {
    // Page: try the network first so updates arrive, fall back to the saved copy offline.
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put('index.html', c)); return r; })
      .catch(() => caches.match('index.html', { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(url.pathname.split('/').pop() || 'index.html', { ignoreSearch: true }).then(hit => {
    if (hit) return url.pathname.endsWith('.mp3') ? ranged(req, hit) : hit;
    return fetch(req);
  }));
});
