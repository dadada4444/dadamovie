// Service worker : l'appli s'ouvre même sans réseau.
// Les appels à Airtable ne sont JAMAIS mis en cache ici (ils portent le token) :
// la liste hors-ligne est gérée par l'appli elle-même.
const VERSION = "dadamovie-v6";
const ASSETS = [
  "./",
  "index.html",
  "liste.html",
  "css/style.css",
  "js/config.js",
  "js/airtable.js",
  "js/senscritique.js",
  "js/ai.js",
  "js/add.js",
  "js/import.js",
  "js/app.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const sameOrigin = url.origin === location.origin;
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!sameOrigin && !fonts) return; // Airtable, affiches, YouTube : réseau normal

  // Réseau d'abord (mises à jour immédiates), copie en cache si hors ligne
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
