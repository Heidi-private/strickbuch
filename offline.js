// Hält das Programm für den Betrieb ohne Internet bereit. Mit Internet wird immer die neueste Fassung geholt.
const SPEICHER = "strickbuch-1";
const DATEIEN = ["./", "index.html", "stil.css", "strickplan.js", "app.js", "austausch.js", "manifest.webmanifest", "symbol-180.png", "symbol-192.png", "symbol-512.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(SPEICHER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" }))))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("strickbuch-") && n !== SPEICHER).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(SPEICHER), da = await c.match(e.request, { ignoreSearch: true });
    const netz = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!da) return netz;
    e.waitUntil(netz.catch(() => {}));
    // Bei schlechtem Netz nach 3 Sekunden die gespeicherte Fassung nehmen
    return Promise.race([netz.then(r => r.ok ? r : da), new Promise(f => setTimeout(() => f(da), 3000))]).catch(() => da);
  })());
});
