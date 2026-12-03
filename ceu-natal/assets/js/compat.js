/*
 * Página de compatibilidade: formulário de duas pessoas, cálculo da sinastria,
 * nota do casal, notas por área e aspectos em destaque.
 */
(function () {
  'use strict';

  var CFG = window.CONFIG;
  var M = window.MapaAstral;
  var S = window.Sinastria;
  var $ = Comum.$, esc = Comum.esc;
  var campos = {};

  function mapaDe(pessoa) {
    Validacao.pessoa(pessoa);
    var d = pessoa.data.split('-').map(Number);
    var hm = (pessoa.hora || '12:00').split(':').map(Number);
    return M.calcularMapa({ ano: d[0], mes: d[1], dia: d[2], hora: hm[0], minuto: hm[1],
      latitude: pessoa.cidade.lat, longitude: pessoa.cidade.lon, fuso: pessoa.cidade.fuso, horaDesconhecida: !pessoa.hora });
  }

  function anel(nota) {
    var r = 72, c = 2 * Math.PI * r, dash = c * nota / 100;
    return '<svg viewBox="0 0 180 180" class="anel" role="img" aria-label="Índice simbólico ' + nota + ' de 100">' +
      '<circle cx="90" cy="90" r="' + r + '" class="anel-fundo"/>' +
      '<circle cx="90" cy="90" r="' + r + '" class="anel-valor" stroke-dasharray="' + dash.toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 90 90)"/>' +
      '<text x="90" y="88" class="anel-num" dominant-baseline="central">' + nota + '</text>' +
      '<text x="90" y="124" class="anel-de">de 100</text></svg>';
  }

  function render(a, b) {
    var ma = mapaDe(a), mb = mapaDe(b);
    var r = S.calcular(ma, mb);
    var nA = a.nome || 'Pessoa 1', nB = b.nome || 'Pessoa 2';
    var h = [];
    h.push('<header class="compat-cabecalho">' + anel(r.nota) + '<div><p class="sobretitulo">Compatibilidade pelo mapa</p><h2>' + esc(nA) + ' &amp; ' + esc(nB) + '</h2>' +
      '<p class="trio"><span>☉︎ ' + esc(nA) + ': <b>' + ma.planetas[0].signo + '</b></span><span>☉︎ ' + esc(nB) + ': <b>' + mb.planetas[0].signo + '</b></span></p>' +
      '<p class="compat-resumo">' + S.resumo(r.nota) + '</p></div></header>');
    h.push('<section class="res-bloco" aria-labelledby="areas-h"><p class="sobretitulo">Por área</p><h3 id="areas-h">Onde a convivência flui</h3><div class="areas-lista">');
    Object.keys(r.areas).forEach(function (k) {
      var ar = r.areas[k];
      h.push('<div class="area"><span>' + ar.nome + '</span><div role="img" aria-label="' + ar.nome + ': ' + ar.nota + ' de 100"><i style="width:' + ar.nota + '%"></i></div><b>' + ar.nota + ' <small>/100</small></b></div>');
    });
    h.push('</div></section>');
    h.push('<div class="anuncio" id="anuncio-compat" data-bloco="compatibilidade"></div>');
    if (r.destaques.length) {
      h.push('<section class="res-bloco" aria-labelledby="dest-h"><p class="sobretitulo">Destaques</p><h3 id="dest-h">O que mais marca a relação</h3><ul class="lista-destaques">');
      r.destaques.forEach(function (d) { h.push('<li>' + esc(S.descreverAspecto(d, nA, nB)) + '</li>'); });
      h.push('</ul></section>');
    }
    h.push('<p class="nota">Índice simbólico de 0 a 100. Não representa uma probabilidade, não revela sentimentos e não determina o futuro da relação.</p>');
    if(ma.avisoHora||mb.avisoHora)h.push('<p class="aviso-mapa">Sem hora, usamos posições aproximadas ao meio-dia; a Lua e o índice podem mudar.</p>');
    h.push('<div class="acoes"><button type="button" class="btn" id="btn-compartilhar">Compartilhar resultado</button>' + (CFG.mapaAtivo ? '<a class="btn secundario" href="mapa.html">Fazer meu mapa astral</a>' : '') + '</div>');

    var box = $('#resultado-compat');
    box.innerHTML = h.join('');
    box.hidden = false;
    var reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth' });
    Comum.carregarAnuncio($('#anuncio-compat'));
    $('#btn-compartilhar').addEventListener('click', function () {
      Comum.compartilhar('Nosso índice simbólico no mapa astral foi ' + r.nota + '/100 (índice simbólico). Explore o seu: ' + new URL('compatibilidade-mapa.html', location.href).href);
    });
    Comum.evento('compatibilidade_gerada', { nota: r.nota, origem: Comum.origem() });
  }

  function lerPessoa(p) {
    return { nome: $('#' + p + '-nome').value.trim(), data: $('#' + p + '-data').value, hora: $('#' + p + '-hora').value };
  }

  function preencher(p, pessoa) {
    $('#' + p + '-nome').value = pessoa.nome;
    $('#' + p + '-data').value = pessoa.data;
    $('#' + p + '-hora').value = pessoa.hora;
    campos[p].definir(pessoa.cidade);
  }

  /* Pode ser carregado depois do DOMContentLoaded (carregar-mapa.js injeta os scripts). */
  (document.readyState === 'loading' ? function (f) { document.addEventListener('DOMContentLoaded', f); } : function (f) { f(); })(function () {
    campos.a = Cidades.autocompletar($('#a-cidade'), $('#a-cidade-lista'));
    campos.b = Cidades.autocompletar($('#b-cidade'), $('#b-cidade-lista'));
    Comum.iniciar();

    $('#form-compat').addEventListener('submit', function (e) {
      e.preventDefault();
      var erro = $('#compat-erro');
      erro.textContent = '';
      var a = lerPessoa('a'), b = lerPessoa('b');
      if (!a.data || !b.data) { erro.textContent = 'Informe a data de nascimento das duas pessoas.'; return; }
      Promise.all([campos.a.resolver(), campos.b.resolver()]).then(function (cs) {
        if (!cs[0] || !cs[1]) { erro.textContent = 'Escolha a cidade de nascimento das duas pessoas.'; return; }
        a.cidade = cs[0]; b.cidade = cs[1];
        try { render(a, b); } catch (err) { erro.textContent = 'Não foi possível calcular. Confira os dados.'; }
      });
    });

    if (window.Acesso) Acesso.receber('compat',function(d){Validacao.pessoa(d.a);Validacao.pessoa(d.b);preencher('a',d.a);preencher('b',d.b);render(d.a,d.b);});

  });
})();
