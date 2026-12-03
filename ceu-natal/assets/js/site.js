/* Comum às páginas públicas: ano do rodapé, contato e itens que dependem das flags. */
(function () {
  'use strict';
  var CFG = window.CONFIG || {};

  document.querySelectorAll('[data-ano]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* E-mail de contato: aparece só quando CONFIG.emailContato estiver preenchido. */
  var email = CFG.emailContato || '';
  var valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  document.querySelectorAll('[data-contato]').forEach(function (el) {
    if (!valido) return;
    var a = document.createElement('a');
    a.href = 'mailto:' + email;
    a.textContent = email;
    el.textContent = '';
    el.append(a);
  });
  document.querySelectorAll('[data-contato-texto]').forEach(function (el) {
    if (valido) el.hidden = false;
  });

  /* Blocos que só aparecem com a flag ligada (data-se="mapaAtivo" / "compatAtiva")
   * e blocos que só aparecem com ela desligada (data-se-nao="..."). */
  document.querySelectorAll('[data-se]').forEach(function (el) { el.hidden = !CFG[el.getAttribute('data-se')]; });
  document.querySelectorAll('[data-se-nao]').forEach(function (el) { el.hidden = !!CFG[el.getAttribute('data-se-nao')]; });

  /* Ponto de inserção de medição (desativado no lançamento).
   * Se um dia houver analytics, carregue-o aqui somente após consentimento
   * e atualize a Política de Privacidade antes. */
})();
