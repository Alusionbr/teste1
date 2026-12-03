/*
 * Página "Céu do dia": desenha o resultado de CeuDoDia.ceuDoDia() (ceu-do-dia.js).
 * Depende de: vendor/astronomy.browser.min.js, validacao.js, astro.js, ceu-do-dia.js.
 */
(function () {
  'use strict';

  var SLUGS = ['aries', 'touro', 'gemeos', 'cancer', 'leao', 'virgem', 'libra', 'escorpiao', 'sagitario', 'capricornio', 'aquario', 'peixes'];
  var alvo = document.getElementById('ceu-hoje');
  var campoData = document.getElementById('ceu-data');
  var botaoHoje = document.getElementById('ceu-voltar-hoje');
  if (!alvo) return;

  function esc(s) { var d = document.createElement('div'); d.textContent = String(s); return d.innerHTML; }

  function isoHoje() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }

  /* Meio-dia em Brasília (15h UTC) do dia escolhido. */
  function dataDe(iso) { return new Date(iso + 'T15:00:00Z'); }

  function dataLonga(iso) {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(iso + 'T12:00:00Z'));
  }

  function desenhar(iso) {
    var c;
    try {
      c = window.CeuDoDia.ceuDoDia(dataDe(iso));
    } catch (e) {
      alvo.innerHTML = '<p class="erro">Não foi possível calcular o céu desta data. Tente outra data ou recarregue a página.</p>';
      return;
    }
    var h = [];

    h.push('<p class="sobretitulo centro">' + esc(dataLonga(iso)) + '</p>');

    h.push('<div class="grade-3">');
    h.push('<div class="bloco"><span class="simbolo" aria-hidden="true">☾</span><h3>' + esc(c.fase.nome) + '</h3><p>Cerca de ' + c.iluminacao + '% iluminada. Na leitura simbólica, ' + esc(c.fase.texto) + '.</p></div>');
    var energia = c.energia.replace(/^Lua em [^:]+:\s*/, '');
    energia = energia.charAt(0).toUpperCase() + energia.slice(1);
    h.push('<div class="bloco"><span class="simbolo" aria-hidden="true">' + esc(c.lua.simboloSigno) + '</span><h3>Lua em ' + esc(c.lua.signo) + '</h3><p>' + esc(energia) + '</p></div>');
    h.push('<div class="bloco"><span class="simbolo" aria-hidden="true">☉</span><h3>Sol em ' + esc(c.sol.signo) + '</h3><p>É a temporada de ' + esc(c.sol.signo) + ': o tom de fundo das próximas semanas.</p></div>');
    h.push('</div>');

    if (c.eventos.length) {
      h.push('<p class="centro">' + c.eventos.map(function (e) { return '<b>' + esc(e.nome) + '</b> exata às ' + esc(e.hora) + ' (horário de Brasília).'; }).join(' ') + '</p>');
    }

    h.push('<h2>Planetas retrógrados</h2>');
    h.push(c.retrogrados.length
      ? '<p>' + c.retrogrados.map(esc).join(', ') + (c.retrogrados.length > 1 ? ' estão' : ' está') + ' em movimento retrógrado aparente. Na tradição astrológica, é um período mais propício a revisar do que a começar, nos temas de cada planeta.</p>'
      : '<p>Nenhum planeta está retrógrado nesta data.</p>');

    if (c.aspectos.length) {
      h.push('<h2>Aspectos próximos ao meio-dia</h2><p class="nota">Pares de planetas com orbe de até 1° na observação das 12h, horário de Brasília.</p><ul>');
      c.aspectos.forEach(function (a) { h.push('<li>' + esc(a.a) + ' em ' + esc(a.aspecto) + ' com ' + esc(a.b) + ' (orbe de ' + a.orbe.toFixed(1).replace('.', ',') + '°)</li>'); });
      h.push('</ul>');
    }

    h.push('<h2>Posições do dia</h2><div class="tabela-caixa"><table class="tabela"><caption class="nota">' + esc(c.referencia) + '</caption><thead><tr><th scope="col">Astro</th><th scope="col">Posição</th><th scope="col">Movimento</th></tr></thead><tbody>');
    c.planetas.forEach(function (p) {
      h.push('<tr><td><span aria-hidden="true">' + esc(p.simbolo) + '</span> ' + esc(p.nome) + '</td><td>' + esc(p.texto) + '</td><td>' + (p.retrogrado ? '<span class="retro">Retrógrado</span>' : (p.id === 'nodo' ? '—' : 'Direto')) + '</td></tr>');
    });
    h.push('</tbody></table></div>');

    h.push('<h2>Orientação para cada signo</h2><p class="nota">Leitura simbólica a partir da casa solar por onde a Lua passa hoje. Seu mapa completo tem mais camadas: Lua e Ascendente também contam.</p><ul class="lista-signos-dia">');
    c.porSigno.forEach(function (s) {
      h.push('<li><b><span aria-hidden="true">' + esc(s.simbolo) + '</span> <a href="signos/' + SLUGS[s.indice] + '.html">' + esc(s.signo) + '</a></b><span>' + esc(s.texto) + '</span></li>');
    });
    h.push('</ul>');

    alvo.innerHTML = h.join('');
  }

  var hoje = isoHoje();
  if (campoData) {
    campoData.value = hoje;
    campoData.addEventListener('change', function () {
      if (/^\d{4}-\d{2}-\d{2}$/.test(campoData.value) && campoData.value >= '1900-01-01' && campoData.value <= '2100-12-31') desenhar(campoData.value);
    });
  }
  if (botaoHoje) botaoHoje.addEventListener('click', function () { if (campoData) campoData.value = hoje; desenhar(hoje); });
  desenhar(hoje);
})();
