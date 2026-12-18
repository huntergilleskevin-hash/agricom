/* AGRICOM — service worker leger : coquille applicative hors connexion.
   index.html est mis en cache ; les appels reseau (Firebase, meteo,
   devises, IA, videos) restent toujours directs, sans interception.

   Regle anti-melange de versions :
   · en ligne  -> le reseau gagne TOUJOURS (jamais de HTML perime servi)
   · hors ligne-> la derniere coquille telechargee est servie
   · VERSION   -> a incrementer a chaque livraison : purge les anciens caches
*/
const VERSION = 'v66';
const SHELL = 'agricom-shell-' + VERSION;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', './index.html']).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k.startsWith('agricom-shell') && k !== SHELL).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;      /* API tierces : jamais interceptees */

  /* index.html / navigation : reseau d'abord, cache uniquement en secours */
  if (r.mode === 'navigate' || u.pathname === '/' || u.pathname.endsWith('/index.html')) {
    e.respondWith((async () => {
      try {
        const net = await fetch(r, { cache: 'no-store' });
        if (net && net.ok) {
          const c = await caches.open(SHELL);
          c.put('./index.html', net.clone()).catch(() => {});
        }
        return net;
      } catch (err) {
        const c = await caches.open(SHELL);
        return (await c.match('./index.html')) || (await c.match('./')) ||
          new Response('<h1>AGRICOM</h1><p>Hors ligne : rouvrez l\'application une fois reconnecte.</p>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
  }
});

/* Message de la page : forcer la mise a jour de la coquille */
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});
