/*
 * Service worker do Pulso Estúdio.
 *
 * Casco do app (HTML, CSS, scripts, ícones, catálogo de sons) fica em cache
 * para abrir sem internet. Os WAV da biblioteca (sons/…) entram num cache à
 * parte na primeira vez que tocam — ou todos de uma vez pelo botão "Guardar
 * todos para usar offline". Projetos e sons do usuário moram no IndexedDB.
 *
 * IMPORTANTE: alterou qualquer arquivo, suba APP_VERSION (core.js), VERSION
 * (abaixo) e os ?v= / data-version do index.html. Mudou os sons (rodou
 * tools/make-estudio-sounds.js)? Suba também SONS_VERSAO.
 */
"use strict";
const VERSION = "1.1.0";
const SONS_VERSAO = "2";
const CACHE = `pulso-${VERSION}`;
const CACHE_SONS = `pulso-sons-${SONS_VERSAO}`;
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./theory.js",
  "./model.js",
  "./generate.js",
  "./fileformats.js",
  "./core.js",
  "./instruments.js",
  "./sounds.js",
  "./engine.js",
  "./ui-base.js",
  "./ui-inspetor.js",
  "./ui-batida.js",
  "./ui-teclado.js",
  "./ui-arranjo.js",
  "./ui-mixer.js",
  "./ui-sons.js",
  "./ui-editor.js",
  "./ui-projeto.js",
  "./midi.js",
  "./ui.js",
  "./offline.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./sons/sons.json",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("pulso-") && k !== CACHE && k !== CACHE_SONS) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // outra origem: direto à rede
  if (url.pathname.includes("/sons/") && url.pathname.endsWith(".wav")) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE_SONS);
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { return (await c.match("./index.html")) || Response.error(); }
  })());
});
