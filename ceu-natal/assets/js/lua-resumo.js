/*
 * Resumo leve da Lua para a home, sem a biblioteca astronômica:
 * fase aproximada pelo mês sinódico médio (erro de algumas horas).
 * O cálculo preciso fica em ceu-do-dia.html.
 */
(function () {
  'use strict';
  var alvo = document.querySelector('[data-lua-resumo]');
  if (!alvo) return;

  var SINODICO = 29.530588853;
  var LUA_NOVA_REF = Date.UTC(2000, 0, 6, 18, 14); // Lua Nova de referência
  var FASES = ['Lua Nova', 'Lua Crescente', 'Quarto Crescente', 'Lua Gibosa Crescente',
    'Lua Cheia', 'Lua Gibosa Minguante', 'Quarto Minguante', 'Lua Minguante'];

  var idade = (((Date.now() - LUA_NOVA_REF) / 86400000) % SINODICO + SINODICO) % SINODICO;
  var elong = idade / SINODICO * 360;
  var setor = (elong + 22.5) / 45;
  var fase = FASES[Math.floor(setor) % 8];
  var resto = setor - Math.floor(setor);
  // Perto da fronteira entre duas fases (±10°), a estimativa média pode errar o nome: mostra as duas.
  var texto = fase;
  if (resto < 0.22) texto = 'entre ' + FASES[(Math.floor(setor) + 7) % 8] + ' e ' + fase;
  else if (resto > 0.78) texto = 'entre ' + fase + ' e ' + FASES[(Math.floor(setor) + 1) % 8];
  else texto = 'em ' + fase;
  alvo.textContent = 'Hoje a Lua está ' + texto + ' (estimativa rápida). No céu do dia você vê a fase exata, o signo da Lua, os retrógrados e uma orientação para cada signo.';
})();
