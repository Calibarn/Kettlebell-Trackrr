'use strict';
/* Offline-Fähigkeit: zuerst Netz (damit Updates sofort ankommen, höchstens 3 Sek. warten), sonst Cache.
   Bei Änderungen an den Dateien VERSION erhöhen. */
// Testversion (…/dev/) hat einen eigenen Cache; jede Version räumt nur ihre eigenen alten Caches auf
const NS = self.location.pathname.includes('/dev/') ? 'dev-' : '';
const VERSION = NS + 'kbt-v142';
const ASSETS = ['./', './index.html', './platform.js', './lang-en.js', './i18n.js', './styles.css', './data.js', './figures.js', './app.js', './manifest.webmanifest', './manifest-test.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
// ab 1.15: beim Vorab-Laden am HTTP-Cache vorbei – sonst können Dateien aus verschiedenen Versionen gemischt im Cache landen
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
// Nur eigene alte Caches löschen (kbt-… bzw. dev-kbt-…): andere Apps unter derselben Adresse (…github.io) behalten ihre
const OLD = k => k !== VERSION && k.startsWith(NS + 'kbt-');
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(OLD).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // ab 1.15: Netz zuerst, aber höchstens 3 Sek. warten (Funkloch im Studio) – dann der Cache, das Netz aktualisiert ihn im Hintergrund.
  // Dateien neben der Seite immer frisch beim Server nachfragen (no-cache), damit nach einem Update keine Versionen gemischt werden.
  const net = (req.mode === 'navigate' ? fetch(req) : fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })))
    .then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; });
  const cached = () => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'));
  e.respondWith(new Promise(resolve => {
    let done = false; const fin = r => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => cached().then(fin), 3000);
    net.then(r => { clearTimeout(t); fin(r); }).catch(() => { clearTimeout(t); cached().then(r => fin(r || Response.error())); });
  }));
});
