"use strict";
/* Service worker do Fliperama: guarda os arquivos dos jogos para funcionar sem internet.
   Ao mudar qualquer arquivo listado abaixo, aumente o número da VERSAO. */
const VERSAO = "fliperama-v1";
const ARQUIVOS = [
  "./", "./index.html", "./entrada.css", "./entrada.js", "./manifest.webmanifest",
  "./icone.svg", "./icone-192.png", "./icone-512.png",
  "./comum/fliperama.css", "./comum/fliperama.js",
  "./neo-blocks/", "./neo-blocks/index.html", "./neo-blocks/style.css", "./neo-blocks/game.js",
  "./encaixe/", "./encaixe/index.html", "./encaixe/nucleo.js", "./encaixe/jogo.js",
  "./cristais/", "./cristais/index.html", "./cristais/nucleo.js", "./cristais/jogo.js",
  "./serpente/", "./serpente/index.html", "./serpente/nucleo.js", "./serpente/jogo.js",
  "./ricochete/", "./ricochete/index.html", "./ricochete/nucleo.js", "./ricochete/jogo.js"
];

self.addEventListener("install", evento => {
  evento.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", evento => {
  evento.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n.indexOf("fliperama-") === 0 && n !== VERSAO).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

/* Responde do cache na hora e atualiza em segundo plano; sem cache, vai à rede. */
self.addEventListener("fetch", evento => {
  const pedido = evento.request;
  if (pedido.method !== "GET" || new URL(pedido.url).origin !== self.location.origin) return;
  evento.respondWith(
    caches.open(VERSAO).then(cache =>
      cache.match(pedido, { ignoreSearch: true }).then(guardado => {
        const daRede = fetch(pedido).then(resposta => {
          if (resposta && resposta.ok) cache.put(pedido, resposta.clone());
          return resposta;
        }).catch(() => guardado);
        return guardado || daRede;
      })
    )
  );
});
