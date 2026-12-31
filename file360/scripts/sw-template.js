// Service worker do File360. GERADO por scripts/generate-sw.mjs a partir de
// scripts/sw-template.js: a versão é o resumo dos arquivos publicados, então
// não há número para lembrar de subir.
//
// Só o próprio app passa por aqui. Os arquivos de quem usa nunca viram
// requisição de rede e, portanto, nunca entram neste cache.
const VERSION = "__VERSION__";
const BASE = "__BASE__";
const CORE = __CORE__;
const PREFIX = "file360-app-";
const CACHE = PREFIX + VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
});

// Sem skipWaiting: uma aba aberta na versão antiga ainda precisa dos pedaços
// antigos do código, que saem do servidor quando a versão nova é publicada.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(BASE + "/")) return;

  if (request.mode === "navigate") {
    // Página: rede primeiro, para a versão nova aparecer; sem rede, a guardada.
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(url.pathname)) ?? (await cache.match(BASE + "/")) ?? Response.error();
      }),
    );
    return;
  }

  // Código com resumo no nome e recursos do leitor de PDF não mudam: cache
  // primeiro. Os motores maiores entram aqui no primeiro uso.
  if (!/\/(_next\/static|pdfjs)\//.test(url.pathname) && !CORE.includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(url.pathname);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) event.waitUntil(cache.put(url.pathname, response.clone()));
    return response;
  })());
});
