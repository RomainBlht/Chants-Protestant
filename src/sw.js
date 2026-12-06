/* Service worker : le site entier est mis en cache pour fonctionner hors ligne.
   Les valeurs __...__ sont remplies par scripts/build.mjs. */
const VERSION = "__VERSION__";
const BASE = "__BASE__";
const CACHE = "chants-" + VERSION;
const PRECACHE = __PRECACHE__;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // par paquets, pour ne pas saturer le téléphone
      for (let i = 0; i < PRECACHE.length; i += 40) {
        await cache.addAll(PRECACHE.slice(i, i + 40));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const cle of await caches.keys()) if (cle.startsWith("chants-") && cle !== CACHE) await caches.delete(cle);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // les pages sont stockées sans paramètres (ex. /recherche/?q=… → /recherche/)
      let chemin = url.pathname;
      if (!chemin.endsWith("/") && !/\.[a-z0-9]+$/i.test(chemin)) chemin += "/";
      const enCache = await cache.match(url.origin + chemin);
      if (enCache) return enCache;
      try {
        const rep = await fetch(req);
        if (rep.ok && url.search === "") cache.put(req, rep.clone());
        return rep;
      } catch (e) {
        if (req.mode === "navigate") return (await cache.match(BASE + "404.html")) || Response.error();
        return Response.error();
      }
    })()
  );
});
