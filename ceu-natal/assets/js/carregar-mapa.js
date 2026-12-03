/*
 * Carrega os scripts pesados do cálculo SOMENTE se a flag do CONFIG estiver ligada.
 * Uso:
 *   <script src="assets/js/carregar-mapa.js" data-flag="mapaAtivo"
 *           data-scripts="vendor/astronomy.browser.min.js validacao.js astro.js ..." defer></script>
 * Os scripts são injetados em ordem (async=false). app.js e compat.js aceitam ser
 * executados depois do DOMContentLoaded.
 */
(function () {
  'use strict';
  var eu = document.currentScript;
  if (!eu) return;
  var flag = eu.getAttribute('data-flag');
  if (!(window.CONFIG && window.CONFIG[flag])) return;
  var base = eu.getAttribute('src').replace(/carregar-mapa\.js.*$/, '');
  (eu.getAttribute('data-scripts') || '').split(/\s+/).filter(Boolean).forEach(function (nome) {
    var s = document.createElement('script');
    s.src = base + nome;
    s.async = false;
    document.body.appendChild(s);
  });
})();
