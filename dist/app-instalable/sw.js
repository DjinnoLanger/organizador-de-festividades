// Service worker del Organizador de festividades: muestra los avisos con sonido.
const API = new URL(self.location.href).searchParams.get('api') || '';
const CACHE = 'festividades-v1';
const ARCHIVOS = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Primero la red; si no hay internet, la copia guardada.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)).catch(() => {}); return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let mensajes = [];
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (API && sub) {
        const r = await fetch(API, {method: 'POST', body: JSON.stringify({fn: 'avisosPendientes', args: [sub.endpoint]}), headers: {'Content-Type': 'text/plain;charset=utf-8'}});
        const d = await r.json();
        if (d && d.ok && Array.isArray(d.r)) mensajes = d.r;
      }
    } catch (err) {}
    if (!mensajes.length) mensajes = [{titulo: 'Organizador de festividades', texto: 'Tienes un aviso. Abre la app para verlo.'}];
    await Promise.all(mensajes.slice(0, 5).map((m, i) => self.registration.showNotification(String(m.titulo || 'Aviso').slice(0, 80), {
      body: String(m.texto || '').slice(0, 240), icon: 'icono-192.png', badge: 'icono-192.png',
      vibrate: [300, 120, 300, 120, 300], tag: 'aviso-' + Date.now() + '-' + i, renotify: true, requireInteraction: true, data: {url: './'}
    })));
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    for (const w of ws) if ('focus' in w) return w.focus();
    return self.clients.openWindow('./');
  }));
});
