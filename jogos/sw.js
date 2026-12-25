/*
 * Service worker da Mesa de Jogos: guarda o casco do app para abrir sem internet.
 * Outra origem (a sala no Supabase) vai sempre direto à rede.
 *
 * Alterou qualquer arquivo? Suba APP_VERSION (core.js), VERSION e os ?v= do index.html.
 */
"use strict";
const VERSION = "1.0.0";
const CACHE = `jogos-${VERSION}`;
const SHELL = [
  "./", "./index.html", "./styles.css", "./core.js", "./mapa-conquista.js", "./regras-base.js", "./regras-ludo.js",
  "./regras-conquista.js", "./dados-magnata.js", "./regras-magnata.js", "./matematica.js", "./formas.js", "./motor.js",
  "./texturas.js", "./cenarios.js", "./som.js", "./palco.js", "./cena-ludo.js", "./cena-conquista.js", "./cena-magnata.js",
  "./qr.js", "./sala.js", "./mesa.js", "./sala-host.js", "./sala-cliente.js", "./paineis.js", "./ui.js", "./offline.js",
  "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png"
];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(a => /\.(js|css)$/.test(a) ? `${a}?v=${VERSION}` : a)))));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("jogos-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === "navigate") {   // página: rede primeiro; sem rede, a cópia guardada
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try { const r = await fetch(req); if (r.ok) await c.put("./index.html", r.clone()); return r; }
      catch { return (await c.match("./index.html")) || Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => (await (await caches.open(CACHE)).match(req)) || fetch(req))());
});
