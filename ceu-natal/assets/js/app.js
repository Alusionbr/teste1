/*
 * Lógica da página do mapa: formulário, busca de cidade, roda do mapa (SVG)
 * e entrega do resultado (cabeçalho, Big 3, roda, posições, equilíbrio,
 * capítulos de leitura, imagem para Stories, impressão e chamada final).
 * O cálculo fica em astro.js; aqui só se desenha o que ele devolve.
 */
(function () {
  'use strict';

  var CFG = window.CONFIG;
  var M = window.MapaAstral;
  var I = window.Interpretacoes;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var campoCidade;

  /* ---------- Vocabulário visual ---------- */
  var VS = '︎'; // pede o glifo em forma de texto (evita virar emoji no celular)
  var EL_NOME = ['Fogo', 'Terra', 'Ar', 'Água'];
  var EL_CLASSE = ['fogo', 'terra', 'ar', 'agua'];
  var MOD_NOME = ['Cardinal', 'Fixo', 'Mutável'];
  var MOD_CLASSE = ['cardinal', 'fixo', 'mutavel'];
  var SLUG_SIGNO = ['aries', 'touro', 'gemeos', 'cancer', 'leao', 'virgem', 'libra', 'escorpiao', 'sagitario', 'capricornio', 'aquario', 'peixes'];

  function rolarAte(elemento) {
    var reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    elemento.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth' });
  }

  function elementoDe(signoIndice) { return { nome: EL_NOME[signoIndice % 4], classe: EL_CLASSE[signoIndice % 4] }; }
  function modalidadeDe(signoIndice) { return MOD_NOME[signoIndice % 3]; }
  function grauDe(texto) { return String(texto).split(' ')[0]; } // "12°34′ Leão" → "12°34′"
  function glifo(s) { return s + VS; }

  /* ---------- Roda do mapa (SVG) ---------- */
  function desenharRoda(mapa) {
    var S = 600, C = S / 2, PAD = 40;
    var R1 = 292, R2 = 246, RP = 210, R3 = 180, R4 = 142;
    var ESPACO_MIN = 11; // graus entre glifos de planetas, para não se sobreporem
    var asc = mapa.ascendente ? mapa.ascendente.longitude : 0;
    // Convenção: Ascendente à esquerda e zodíaco no sentido anti-horário (casas 1 a 6 abaixo do horizonte, MC em cima).
    function ang(lon) { return (180 + (lon - asc)) * Math.PI / 180; }
    function pt(lon, r) { var a = ang(lon); return [+(C + r * Math.cos(a)).toFixed(2), +(C - r * Math.sin(a)).toFixed(2)]; }
    function linha(p1, p2, cls, extra) { return '<line x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '" class="' + cls + '"' + (extra || '') + '/>'; }

    var svg = ['<svg viewBox="' + (-PAD) + ' ' + (-PAD) + ' ' + (S + 2 * PAD) + ' ' + (S + 2 * PAD) + '" class="roda" role="group" aria-labelledby="roda-titulo roda-desc">',
      '<title id="roda-titulo">Roda do mapa astral</title><desc id="roda-desc">Signos no anel externo, planetas no anel do meio, casas numeradas e linhas de aspecto no centro. Use Tab para selecionar planetas e casas; os mesmos dados estão na tabela de posições.</desc>'];
    svg.push('<circle cx="' + C + '" cy="' + C + '" r="' + R1 + '" class="roda-fundo"/>');

    // Anel dos signos, colorido por elemento
    for (var i = 0; i < 12; i++) {
      var l0 = i * 30, l1 = l0 + 30, el = EL_CLASSE[i % 4];
      var a = pt(l0, R1), b = pt(l1, R1), c2 = pt(l1, R2), d = pt(l0, R2);
      svg.push('<path d="M' + a + ' A' + R1 + ' ' + R1 + ' 0 0 0 ' + b + ' L' + c2 + ' A' + R2 + ' ' + R2 + ' 0 0 1 ' + d + ' Z" class="setor el-' + el + '"/>');
      svg.push(linha(pt(l0, R1), pt(l0, R2), 'divisa'));
      var m = pt(l0 + 15, (R1 + R2) / 2);
      svg.push('<text x="' + m[0] + '" y="' + m[1] + '" class="glifo-signo el-' + el + '"><title>' + M.SIGNOS[i] + '</title>' + glifo(M.SIMBOLOS_SIGNOS[i]) + '</text>');
    }
    // Régua de graus (5° curta, 10° média)
    for (var g = 0; g < 360; g += 5) {
      if (g % 30 === 0) continue;
      svg.push(linha(pt(g, R2), pt(g, R2 - (g % 10 === 0 ? 7 : 4)), 'regua'));
    }
    svg.push('<circle cx="' + C + '" cy="' + C + '" r="' + R2 + '" class="aro"/>');
    svg.push('<circle cx="' + C + '" cy="' + C + '" r="' + R3 + '" class="aro fino"/>');
    svg.push('<circle cx="' + C + '" cy="' + C + '" r="' + R4 + '" class="aro"/>');

    // Casas: cúspides, números e eixos
    if (mapa.casas) {
      mapa.casas.forEach(function (cs, idx) {
        var eixo = idx % 3 === 0;
        svg.push(linha(pt(cs.longitude, eixo ? R1 + 10 : R2), pt(cs.longitude, R4), eixo ? 'eixo' : 'cuspide'));
        var prox = mapa.casas[(idx + 1) % 12].longitude;
        var meio = cs.longitude + (((prox - cs.longitude) % 360) + 360) % 360 / 2;
        var n = pt(meio, (R3 + R4) / 2);
        svg.push('<g class="roda-casa" data-casa="' + (idx + 1) + '" role="button" tabindex="0" aria-label="Casa ' + (idx + 1) + ', cúspide em ' + cs.texto + '"><circle cx="' + n[0] + '" cy="' + n[1] + '" r="14"/><text x="' + n[0] + '" y="' + n[1] + '" class="num-casa">' + (idx + 1) + '</text></g>');
      });
      [['ASC', asc], ['DSC', asc + 180], ['MC', mapa.meioDoCeu.longitude], ['FC', mapa.meioDoCeu.longitude + 180]].forEach(function (e) {
        var p = pt(e[1], R1 + 24);
        svg.push('<text x="' + p[0] + '" y="' + p[1] + '" class="rotulo-eixo">' + e[0] + '</text>');
      });
    }

    // Rótulos dos planetas: preservam a ordem circular e começam pela maior lacuna.
    var ps = mapa.planetas.map(function (p) { return { p: p, pos: p.longitude }; }).sort(function (x, y) { return x.pos - y.pos; });
    var maiorGap = -1, inicio = 0;
    ps.forEach(function (o, i) {
      var prox = ps[(i + 1) % ps.length].pos + (i === ps.length - 1 ? 360 : 0);
      if (prox - o.pos > maiorGap) { maiorGap = prox - o.pos; inicio = (i + 1) % ps.length; }
    });
    ps = ps.slice(inicio).concat(ps.slice(0, inicio));
    var volta = 0, anteriorReal = -1, anteriorRotulo = -100;
    ps.forEach(function (o) {
      if (o.pos < anteriorReal) volta = 360;
      o.real = o.pos + volta;
      o.rotulo = Math.max(o.real, anteriorRotulo + ESPACO_MIN);
      anteriorReal = o.pos;
      anteriorRotulo = o.rotulo;
    });
    // Cada grupo empurrado volta para trás pela metade do desvio médio, para ficar centrado
    // nos planetas reais, sem encostar no grupo anterior.
    var grupos = [], atual = [];
    ps.forEach(function (o, i) {
      if (i && o.rotulo - ps[i - 1].rotulo > ESPACO_MIN + 0.01) { grupos.push(atual); atual = []; }
      atual.push(o);
    });
    if (atual.length) grupos.push(atual);
    var fimAnterior = grupos.length ? grupos[grupos.length - 1][grupos[grupos.length - 1].length - 1].rotulo - 360 : -Infinity;
    grupos.forEach(function (gr) {
      if (gr.length > 1) {
        var desvio = gr.reduce(function (s, o) { return s + (o.rotulo - o.real); }, 0) / gr.length;
        var recuo = Math.max(0, Math.min(desvio, gr[0].rotulo - (fimAnterior + ESPACO_MIN)));
        gr.forEach(function (o) { o.rotulo -= recuo; });
      }
      fimAnterior = gr[gr.length - 1].rotulo;
    });

    var mapaPos = {};
    ps.forEach(function (o) { mapaPos[o.p.id] = pt(o.p.longitude, R4); });
    if (mapa.ascendente) mapaPos.asc = pt(mapa.ascendente.longitude, R4);
    if (mapa.meioDoCeu) mapaPos.mc = pt(mapa.meioDoCeu.longitude, R4);
    mapa.aspectos.forEach(function (as, idx) {
      var p1 = mapaPos[as.a], p2 = mapaPos[as.b];
      if (!p1 || !p2 || as.aspecto === 'Conjunção') return;
      var cls = 'aspecto ' + as.tipo + (as.aspecto === 'Sextil' ? ' sextil' : '');
      svg.push(linha(p1, p2, cls, ' data-aspecto-index="' + idx + '"'));
    });
    ps.forEach(function (o) {
      var gp = pt(o.rotulo, RP);
      var t1 = pt(o.p.longitude, R2), t2 = pt(o.p.longitude, R2 - 12);
      svg.push(linha(t1, t2, 'marca-planeta'));
      if (Math.abs(o.rotulo - o.real) > 1) svg.push(linha(t2, pt(o.rotulo, RP + 19), 'roda-guia'));
      svg.push('<g class="roda-ponto" data-ponto="' + o.p.id + '" role="button" tabindex="0" aria-label="' + o.p.nome + ' em ' + o.p.texto + (o.p.retrogrado ? ', retrógrado' : '') + '">' +
        '<circle cx="' + gp[0] + '" cy="' + gp[1] + '" r="19"/><text x="' + gp[0] + '" y="' + gp[1] + '" class="glifo-planeta">' + glifo(o.p.simbolo) + '</text>' +
        (o.p.retrogrado ? '<text x="' + (gp[0] + 17) + '" y="' + (gp[1] + 14) + '" class="marca-retro">R</text>' : '') + '</g>');
    });
    svg.push('</svg>');
    return svg.join('');
  }

  function legendaRoda(mapa) {
    var h = ['<div class="legenda-roda">'];
    h.push('<div><p class="legenda-titulo">Elementos</p><ul>' + EL_NOME.map(function (n, i) { return '<li><span class="amostra el-' + EL_CLASSE[i] + '" aria-hidden="true"></span>' + n + '</li>'; }).join('') + '</ul></div>');
    h.push('<div><p class="legenda-titulo">Aspectos</p><ul>' +
      '<li><span class="traco harmonico" aria-hidden="true"></span>Trígono: fluidez</li>' +
      '<li><span class="traco harmonico sextil" aria-hidden="true"></span>Sextil: oportunidade</li>' +
      '<li><span class="traco tenso" aria-hidden="true"></span>Quadratura e oposição: tensão</li>' +
      '<li><span class="amostra conj" aria-hidden="true"></span>Conjunção: glifos lado a lado</li></ul></div>');
    h.push('<div><p class="legenda-titulo">Casas e eixos</p><ul>' +
      (mapa.casas ? '<li><span class="num-amostra" aria-hidden="true">1</span>Número da casa</li><li><span class="traco eixo" aria-hidden="true"></span>Eixos ASC, DSC, MC e FC</li>' : '<li>Casas e eixos pedem a hora de nascimento.</li>') +
      '<li><span class="num-amostra r" aria-hidden="true">R</span>Retrógrado</li></ul></div>');
    h.push('</div>');
    return h.join('');
  }

  /* ---------- Textos ---------- */
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function maior(obj) {
    return Object.keys(obj).reduce(function (a, b) { return obj[a] >= obj[b] ? a : b; });
  }

  function textoDoPlaneta(p) {
    var texto = p.id === 'sol' ? I.SOL[p.signoIndice] : p.id === 'lua' ? I.LUA[p.signoIndice] : I.textoPlaneta(p);
    if ((p.id === 'sol' || p.id === 'lua') && p.casa) texto += ' Na casa ' + p.casa + ', essa vivência aparece em temas de ' + I.CASAS[p.casa - 1] + '.';
    return texto;
  }

  /* Resumo curto para os cartões do Big 3: tira o "Lua em X:" do começo e fica com até duas frases. */
  function resumo(texto) {
    var t = String(texto).replace(/^(Lua|Ascendente) em [^:]+:\s*/, '');
    var frases = t.match(/[^.!?]+[.!?]+/g) || [t];
    t = frases.slice(0, 2).join('').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function baixarDados(mapa) {
    var linhas = [['Tipo', 'Nome', 'Signo', 'Longitude (graus)', 'Casa', 'Orbe (graus)']];
    mapa.planetas.forEach(function (p) { linhas.push(['Planeta', p.nome, p.signo, p.longitude.toFixed(6), p.casa || '', '']); });
    if (mapa.ascendente) linhas.push(['Ângulo', 'Ascendente', mapa.ascendente.signo, mapa.ascendente.longitude.toFixed(6), 1, '']);
    if (mapa.meioDoCeu) linhas.push(['Ângulo', 'Meio do Céu', mapa.meioDoCeu.signo, mapa.meioDoCeu.longitude.toFixed(6), 10, '']);
    if (mapa.casas) mapa.casas.forEach(function (c, i) { linhas.push(['Cúspide', 'Casa ' + (i + 1), c.signo, c.longitude.toFixed(6), i + 1, '']); });
    mapa.aspectos.forEach(function (a) { linhas.push(['Aspecto', a.nomeA + ' ' + a.aspecto + ' ' + a.nomeB, '', '', '', a.orbe.toFixed(3)]); });
    linhas.push(['Instante UTC', mapa.dataUTC, '', '', '', '']);
    linhas.push(['Fuso IANA', mapa.entrada.fuso, '', '', '', '']);
    var csv = '﻿' + linhas.map(function (linha) { return linha.map(function (campo) { return '"' + String(campo).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    var link = document.createElement('a'); link.href = url; link.download = 'ceu-natal-dados.csv'; link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- Blocos do resultado ---------- */
  function cartaoBig3(rotulo, simbolo, pos, texto, extra) {
    var el = elementoDe(pos.signoIndice);
    return '<article class="big3-card el-' + el.classe + '">' +
      '<span class="big3-glifo" aria-hidden="true">' + glifo(M.SIMBOLOS_SIGNOS[pos.signoIndice]) + '</span>' +
      '<p class="big3-rotulo"><span aria-hidden="true">' + glifo(simbolo) + '</span> ' + rotulo + ' em</p>' +
      '<h4>' + pos.signo + '</h4>' +
      '<p class="big3-meta"><span class="chip el-' + el.classe + '">' + el.nome + '</span><span>' + modalidadeDe(pos.signoIndice) + '</span><span>' + grauDe(pos.texto) + (extra || '') + '</span></p>' +
      '<p class="big3-texto">' + esc(texto) + '</p></article>';
  }

  function big3(mapa) {
    var sol = mapa.planetas[0], lua = mapa.planetas[1];
    var h = ['<div class="big3">'];
    h.push(cartaoBig3('Sol', '☉', sol, resumo(I.SOL[sol.signoIndice]), sol.casa ? ' · casa ' + sol.casa : ''));
    h.push(cartaoBig3('Lua', '☽', lua, resumo(I.LUA[lua.signoIndice]), lua.casa ? ' · casa ' + lua.casa : ''));
    if (mapa.ascendente) h.push(cartaoBig3('Ascendente', '↑', mapa.ascendente, resumo(I.ASCENDENTE[mapa.ascendente.signoIndice])));
    else h.push('<article class="big3-card sem-hora"><span class="big3-glifo" aria-hidden="true">?</span><p class="big3-rotulo"><span aria-hidden="true">↑</span> Ascendente</p><h4>Precisa da hora</h4><p class="big3-texto">O Ascendente muda a cada duas horas, mais ou menos. Com a hora de nascimento, ele e as casas entram na leitura.</p><a class="link-acao" href="#calcular">Informar a hora</a></article>');
    h.push('</div>');
    return h.join('');
  }

  function tabelaPosicoes(mapa) {
    var linhas = mapa.planetas.map(function (p) { return { id: p.id, simbolo: p.simbolo, nome: p.nome, pos: p, casa: p.casa, retro: p.retrogrado }; });
    if (mapa.ascendente) linhas.push({ id: 'asc', simbolo: '↑', nome: 'Ascendente', pos: mapa.ascendente, casa: 1 });
    if (mapa.meioDoCeu) linhas.push({ id: 'mc', simbolo: 'MC', nome: 'Meio do Céu', pos: mapa.meioDoCeu, casa: 10, semBotao: true });
    var h = ['<div class="tabela-caixa"><table class="tabela posicoes"><caption>Posições no zodíaco tropical</caption><thead><tr><th scope="col">Ponto</th><th scope="col">Signo</th><th scope="col">Grau</th><th scope="col">Casa</th></tr></thead><tbody>'];
    linhas.forEach(function (l) {
      var el = elementoDe(l.pos.signoIndice);
      var nome = '<span class="tab-glifo" aria-hidden="true">' + (l.simbolo === 'MC' ? 'MC' : glifo(l.simbolo)) + '</span>' + l.nome;
      h.push('<tr><th scope="row">' + (l.semBotao ? nome : '<button type="button" class="tabela-link" data-ponto="' + l.id + '" data-ir-roda>' + nome + '</button>') + '</th>' +
        '<td><span class="tab-signo el-' + el.classe + '"><span aria-hidden="true">' + glifo(M.SIMBOLOS_SIGNOS[l.pos.signoIndice]) + '</span> ' + l.pos.signo + '</span></td>' +
        '<td class="num">' + grauDe(l.pos.texto) + (l.retro ? ' <abbr title="retrógrado">R</abbr>' : '') + '</td>' +
        '<td class="num">' + (l.casa || '–') + '</td></tr>');
    });
    h.push('</tbody></table></div>');
    return h.join('');
  }

  function pilha(titulo, obj, classes) {
    var chaves = Object.keys(obj);
    var total = chaves.reduce(function (s, k) { return s + obj[k]; }, 0) || 1;
    var pct = chaves.map(function (k) { return Math.round(obj[k] / total * 100); });
    var rotulo = chaves.map(function (k, i) { return k + ' ' + pct[i] + '%'; }).join(', ');
    return '<div class="pilha-grupo"><p class="pilha-titulo">' + titulo + '</p>' +
      '<div class="pilha" role="img" aria-label="' + titulo + ': ' + rotulo + '">' +
      chaves.map(function (k, i) { return pct[i] ? '<i class="' + classes[i] + '" style="width:' + pct[i] + '%"></i>' : ''; }).join('') + '</div>' +
      '<ul class="pilha-legenda">' + chaves.map(function (k, i) { return '<li><span class="amostra ' + classes[i] + '" aria-hidden="true"></span>' + k + ' <b>' + pct[i] + '%</b></li>'; }).join('') + '</ul></div>';
  }

  function equilibrio(mapa) {
    var el = maior(mapa.elementos), mo = maior(mapa.modalidades);
    return '<section class="res-bloco equilibrio" aria-labelledby="eq-titulo"><p class="sobretitulo">Equilíbrio do mapa</p><h3 id="eq-titulo">Elementos e modalidades</h3>' +
      '<div class="pilhas">' + pilha('Elementos', mapa.elementos, EL_CLASSE.map(function (c) { return 'el-' + c; })) +
      pilha('Modalidades', mapa.modalidades, MOD_CLASSE.map(function (c) { return 'mod-' + c; })) + '</div>' +
      '<p class="eq-texto">' + I.ELEMENTO[el] + ' ' + I.MODALIDADE[mo] + '</p>' +
      '<p class="nota">Contagem simbólica: Sol, Lua e Ascendente valem 2; os demais planetas valem 1. O Nodo Norte fica de fora.</p></section>';
  }

  function capitulo(num, id, titulo, sub, corpo, aberto) {
    return '<details class="cap" id="' + id + '"' + (aberto ? ' open' : '') + '><summary><span class="cap-num" aria-hidden="true">' + num + '</span><span class="cap-titulo">' + titulo + '<small>' + sub + '</small></span></summary><div class="cap-corpo">' + corpo + '</div></details>';
  }

  function capitulos(mapa, entrada) {
    var h = [];
    var pl = ['<div class="leituras">'];
    mapa.planetas.forEach(function (p) {
      var el = elementoDe(p.signoIndice);
      pl.push('<article class="leitura-item"><h4><span class="leitura-glifo el-' + el.classe + '" aria-hidden="true">' + glifo(p.simbolo) + '</span>' + p.nome + ' em ' + p.signo + '</h4><p class="leitura-meta">' + p.texto + (p.casa ? ' · casa ' + p.casa : '') + (p.retrogrado ? ' · retrógrado' : '') + '</p><p>' + textoDoPlaneta(p) + '</p><button type="button" class="link-acao" data-ponto="' + p.id + '" data-ir-roda>Ver na roda</button></article>');
    });
    if (mapa.ascendente) pl.push('<article class="leitura-item"><h4><span class="leitura-glifo el-' + elementoDe(mapa.ascendente.signoIndice).classe + '" aria-hidden="true">↑</span>Ascendente em ' + mapa.ascendente.signo + '</h4><p class="leitura-meta">' + mapa.ascendente.texto + ' · casa 1</p><p>' + I.ASCENDENTE[mapa.ascendente.signoIndice] + '</p><button type="button" class="link-acao" data-ponto="asc" data-ir-roda>Ver na roda</button></article>');
    pl.push('</div>');
    h.push(capitulo('01', 'mapa-planetas', 'Planetas', 'Signo descreve o estilo; casa mostra o tema da vida.', pl.join(''), true));

    var cs = [];
    if (mapa.casas) {
      cs.push('<div class="leituras">');
      mapa.casas.forEach(function (c, i) {
        var ocupantes = mapa.planetas.filter(function (p) { return p.casa === i + 1; }).map(function (p) { return p.nome; });
        cs.push('<article class="leitura-item"><h4><span class="casa-n" aria-hidden="true">' + (i + 1) + '</span>Casa ' + (i + 1) + ' em ' + c.signo + '</h4><p class="leitura-meta">Cúspide em ' + c.texto + '</p><p>Tema: ' + I.CASAS[i] + '. ' + (ocupantes.length ? 'Planetas aqui: ' + ocupantes.join(', ') + '.' : 'Sem planetas nesta casa, o que não a deixa sem sentido na leitura.') + '</p><button type="button" class="link-acao" data-casa="' + (i + 1) + '" data-ir-roda>Ver na roda</button></article>');
      });
      cs.push('</div>');
    } else cs.push('<p class="aviso-mapa">Sem hora de nascimento, não mostramos casas nem Ascendente. Informe a hora para completar esta parte.</p>');
    h.push(capitulo('02', 'mapa-casas', 'Casas', 'Doze áreas da vida; a cúspide marca onde cada uma começa.', cs.join('')));

    var as = ['<div class="leituras">'];
    mapa.aspectos.forEach(function (a, i) {
      as.push('<article class="leitura-item aspecto-item ' + a.tipo + '"><h4><span class="asp-marca" aria-hidden="true"></span>' + a.nomeA + ' ' + a.aspecto.toLowerCase() + ' ' + a.nomeB + ' <small>orbe ' + a.orbe.toFixed(1) + '°</small></h4><p>' + I.textoAspecto(a, mapa) + '</p><button type="button" class="link-acao" data-aspecto-index="' + i + '" data-ir-roda>Ver na roda</button></article>');
    });
    if (!mapa.aspectos.length) as.push('<p>Nenhum dos cinco aspectos principais ficou dentro dos orbes usados neste cálculo.</p>');
    as.push('</div>');
    h.push(capitulo('03', 'mapa-aspectos', 'Aspectos', 'Como os pontos conversam entre si, do mais exato ao mais largo.', as.join('')));

    var dd = [];
    dd.push('<p>Posições geocêntricas no zodíaco tropical. A hora local foi convertida pelo fuso IANA da cidade informada.</p>');
    if (mapa.casas) {
      dd.push('<div class="tabela-caixa"><table class="tabela"><caption>Início de cada casa</caption><thead><tr><th scope="col">Casa</th><th scope="col">Cúspide</th></tr></thead><tbody>');
      mapa.casas.forEach(function (c, i) { dd.push('<tr><td>Casa ' + (i + 1) + '</td><td>' + c.texto + '</td></tr>'); });
      dd.push('</tbody></table></div>');
    }
    dd.push('<p class="nota">Instante UTC: ' + mapa.dataUTC + '. Fuso: ' + esc(entrada.fuso) + '. Casas: ' + (mapa.sistemaCasas || 'não calculadas') + '.</p>');
    if (mapa.sistemaCasas === 'Porfírio') dd.push('<p class="aviso-mapa">Nesta latitude, Placidus não se resolveu; o sistema Porfírio foi usado e indicado no resultado.</p>');
    dd.push('<p class="nota">Motor planetário: Astronomy Engine, conferido com a Swiss Ephemeris (Moshier). A interpretação é simbólica e não constitui previsão verificável.</p>');
    dd.push('<button type="button" class="btn secundario" id="btn-csv">Baixar dados em CSV</button>');
    h.push(capitulo('04', 'mapa-dados', 'Dados do cálculo', 'Método, fuso, cúspides e arquivo para conferir.', dd.join('')));
    return h.join('');
  }

  /* ---------- Resultado ---------- */
  function renderResultado(mapa, nome, cidade, opcoes) {
    var sol = mapa.planetas[0], lua = mapa.planetas[1];
    var h = [];
    var entrada = mapa.entrada;
    var dataLocal = String(entrada.dia).padStart(2, '0') + '/' + String(entrada.mes).padStart(2, '0') + '/' + entrada.ano;
    var horaLocal = mapa.horaDesconhecida ? 'não informada' : String(entrada.hora).padStart(2, '0') + ':' + String(entrada.minuto).padStart(2, '0');
    var local = cidade ? cidade.nome + (cidade.detalhe ? ', ' + cidade.detalhe : '') : 'local informado';

    h.push('<header class="res-cabecalho"><p class="capa-marca"><span aria-hidden="true">✦</span> Céu Natal</p><p class="sobretitulo">Mapa astral</p><h2 id="res-titulo">' + (nome ? esc(nome) : 'Seu céu de nascimento') + '</h2>');
    h.push('<dl class="res-dados"><div><dt>Data</dt><dd>' + dataLocal + '</dd></div><div><dt>Hora</dt><dd>' + horaLocal + '</dd></div><div><dt>Cidade</dt><dd>' + esc(local) + '</dd></div></dl>');
    if (entrada.horarioRepetido) h.push('<p class="nota">Hora repetida no horário de verão: ' + (entrada.horarioRepetido === 'primeiro' ? 'primeira ocorrência' : 'segunda ocorrência') + ' selecionada.</p>');
    if (mapa.avisoHora) h.push('<p class="aviso-mapa">' + esc(mapa.avisoHora) + '</p>');
    h.push('</header>');

    h.push('<section class="res-big3" aria-labelledby="big3-titulo"><h3 id="big3-titulo" class="titulo-big3">Seu Big 3: Sol, Lua e Ascendente</h3>' + big3(mapa) + '<p class="capa-rodape">ceunatal.com.br</p></section>');

    h.push('<div class="res-acoes"><div class="res-botoes">' +
      '<button type="button" class="btn" id="btn-stories">Baixar imagem para Stories</button>' +
      '<button type="button" class="btn secundario" id="btn-imprimir">Salvar em PDF</button>' +
      '<button type="button" class="btn secundario" id="btn-compartilhar">Compartilhar</button></div>' +
      (nome ? '<label class="check stories-nome"><input type="checkbox" id="stories-nome" checked> Mostrar meu nome na imagem</label>' : '') +
      '<p class="nota" id="stories-status" role="status" aria-live="polite">A imagem é gerada no seu aparelho; nada é enviado.</p>' +
      '<a class="link-acao" href="#calcular">Corrigir dados de nascimento</a></div>');

    h.push('<section id="mapa-visao" class="res-bloco res-roda" aria-labelledby="roda-h"><p class="sobretitulo">Roda do mapa</p><h3 id="roda-h">Seu céu, ponto por ponto</h3><p class="nota">Toque num planeta ou numa casa para ler sobre ele.</p>');
    h.push('<div class="roda-grade"><div class="roda-caixa">' + desenharRoda(mapa) + '</div><div class="roda-lado"><div class="foco-caixa" id="foco-mapa" role="status" aria-live="polite"><p class="sobretitulo">Selecionado</p><h4 id="foco-titulo"></h4><p id="foco-texto"></p></div>' + legendaRoda(mapa) + '</div></div></section>');

    h.push('<section class="res-bloco res-posicoes" aria-labelledby="pos-h"><p class="sobretitulo">Tabela</p><h3 id="pos-h">Posições</h3>' + tabelaPosicoes(mapa) + '</section>');
    h.push(equilibrio(mapa));
    h.push('<section class="res-bloco res-capitulos" aria-labelledby="cap-h"><p class="sobretitulo">Leitura</p><h3 id="cap-h">Capítulos do seu mapa</h3><p class="nota">Abra um capítulo por vez e leia no seu ritmo. A leitura é simbólica e não determina acontecimentos.</p>' + capitulos(mapa, entrada) + '</section>');

    h.push('<section class="res-cta" id="mapa-completo" aria-labelledby="cta-h"><p class="sobretitulo">Próximo passo</p><h3 id="cta-h">Quer o mapa completo?</h3>' +
      '<p>Estamos preparando uma leitura mais profunda: cada planeta na sua casa, os aspectos que mais marcam o seu mapa em linguagem simples e os ciclos do seu ano. Entre na lista de espera e avisamos no lançamento.</p>' +
      '<button type="button" class="btn grande" id="btn-mapa-completo" aria-expanded="false" aria-controls="res-lista">Quero o mapa completo</button>' +
      '<div id="res-lista" class="res-lista" data-origem="mapa-resultado" data-signo="' + SLUG_SIGNO[sol.signoIndice] + '" hidden></div>' +
      (CFG.compatAtiva ? '<p class="cta-extra-link"><a href="compatibilidade-mapa.html">Ver a compatibilidade com outra pessoa</a></p>' : '') + '</section>');

    var box = $('#resultado');
    box.innerHTML = h.join('');
    box.hidden = false;
    $$('button[data-ponto],button[data-casa],button[data-aspecto-index],.roda [role="button"]', box).forEach(function (el) { el.setAttribute('aria-pressed', 'false'); });
    if (!opcoes || !opcoes.semRolagem) rolarAte(box);
    var tituloResultado = $('#res-titulo', box);
    tituloResultado.tabIndex = -1;
    tituloResultado.focus({ preventScroll: true });

    function destacar(tipo, chave) {
      $$('.ativo', box).forEach(function (el) { el.classList.remove('ativo'); if (el.matches('button,[role="button"]')) el.setAttribute('aria-pressed', 'false'); });
      var titulo = '', texto = '', pontos = [];
      if (tipo === 'ponto') {
        var p = mapa.planetas.find(function (item) { return item.id === chave; });
        if (p) { titulo = p.nome + ' em ' + p.signo; texto = textoDoPlaneta(p); pontos = [chave]; }
        else if (chave === 'asc' && mapa.ascendente) { titulo = 'Ascendente em ' + mapa.ascendente.signo; texto = I.ASCENDENTE[mapa.ascendente.signoIndice]; pontos = [chave]; }
      } else if (tipo === 'casa' && mapa.casas) {
        var n = Number(chave), c = mapa.casas[n - 1];
        if (c) { titulo = 'Casa ' + n + ' em ' + c.signo; texto = 'Cúspide em ' + c.texto + '. Tema simbólico: ' + I.CASAS[n - 1] + '.'; }
      } else if (tipo === 'aspecto') {
        var a = mapa.aspectos[Number(chave)];
        if (a) { titulo = a.nomeA + ' ' + a.aspecto.toLowerCase() + ' ' + a.nomeB; texto = I.textoAspecto(a, mapa); pontos = [a.a, a.b]; }
      }
      if (!titulo) return;
      $('#foco-titulo', box).textContent = titulo;
      $('#foco-texto', box).textContent = texto;
      function marcar(seletor) { $$(seletor, box).forEach(function (el) { el.classList.add('ativo'); if (el.matches('button,[role="button"]')) el.setAttribute('aria-pressed', 'true'); }); }
      pontos.forEach(function (id) { marcar('[data-ponto="' + id + '"]'); });
      if (tipo === 'casa') marcar('[data-casa="' + chave + '"]');
      if (tipo === 'aspecto') marcar('[data-aspecto-index="' + chave + '"]');
    }
    box.onclick = function (e) {
      var alvo = e.target.closest('[data-ponto], [data-casa], [data-aspecto-index]');
      if (!alvo || !box.contains(alvo)) return;
      if (alvo.dataset.ponto) destacar('ponto', alvo.dataset.ponto);
      else if (alvo.dataset.casa) destacar('casa', alvo.dataset.casa);
      else if (alvo.dataset.aspectoIndex) destacar('aspecto', alvo.dataset.aspectoIndex);
      if (alvo.hasAttribute('data-ir-roda')) rolarAte($('#mapa-visao', box));
    };
    box.onkeydown = function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.roda [role="button"]')) { e.preventDefault(); e.target.click(); } };
    destacar('ponto', 'sol');

    $('#btn-imprimir').addEventListener('click', function () { window.print(); });
    $('#btn-csv').addEventListener('click', function () { baixarDados(mapa); });
    $('#btn-compartilhar').addEventListener('click', function () {
      var texto = 'Meu mapa astral: Sol em ' + sol.signo + ', Lua em ' + lua.signo +
        (mapa.ascendente ? ', Ascendente em ' + mapa.ascendente.signo : '') + '. Faça o seu: ' + new URL('mapa.html', location.href).href;
      Comum.compartilhar(texto);
    });
    $('#btn-stories').addEventListener('click', function () {
      var botao = this, status = $('#stories-status', box);
      if (!window.ImagemStories) { status.textContent = 'Não foi possível gerar a imagem neste navegador.'; return; }
      var caixaNome = $('#stories-nome', box);
      function item(rotulo, simbolo, pos) {
        return pos ? { rotulo: rotulo, simbolo: simbolo, signo: pos.signo, glifo: M.SIMBOLOS_SIGNOS[pos.signoIndice], elemento: elementoDe(pos.signoIndice).nome, modalidade: modalidadeDe(pos.signoIndice) } : null;
      }
      botao.disabled = true;
      status.textContent = 'Gerando a imagem…';
      ImagemStories.baixar({
        nome: caixaNome && caixaNome.checked ? nome : '',
        itens: [item('Sol', '☉', sol), item('Lua', '☽', lua), item('Ascendente', '↑', mapa.ascendente)],
        site: 'ceunatal.com.br'
      }).then(function (modo) {
        status.textContent = modo === 'compartilhado' ? 'Imagem pronta. Escolha onde compartilhar.' : 'Imagem baixada (1080 × 1920). Gerada no seu aparelho; nada foi enviado.';
      }, function () {
        status.textContent = 'Não foi possível gerar a imagem neste navegador.';
      }).then(function () { botao.disabled = false; });
    });
    $('#btn-mapa-completo').addEventListener('click', function () {
      var alvo = $('#res-lista', box);
      alvo.hidden = false;
      this.setAttribute('aria-expanded', 'true');
      if (window.ListaEspera) ListaEspera.montar(alvo);
      else alvo.innerHTML = '<p><a href="index.html#lista">Entrar na lista de espera</a></p>';
      var campo = $('input[name="email"]', alvo) || $('a', alvo);
      if (campo) campo.focus();
    });
  }

  /* ---------- Formulário ---------- */
  function iniciarFormulario() {
    var form = $('#form-mapa');
    var semHora = $('#sem-hora');
    var repetido = $('#horario-repetido');
    function limparHoraRepetida() {
      repetido.hidden = true;
      $$('input[name="horario-repetido"]', repetido).forEach(function (el) { el.checked = false; });
    }
    semHora.addEventListener('change', function () { $('#hora').disabled = semHora.checked; limparHoraRepetida(); });
    form.addEventListener('input', function (e) { if (['data', 'hora', 'cidade'].indexOf(e.target.id) >= 0) limparHoraRepetida(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var erro = $('#form-erro');
      erro.textContent = '';
      var data = $('#data').value;
      var hora = $('#hora').value;
      if (!data) { erro.textContent = 'Informe a data de nascimento.'; return; }
      if (!semHora.checked && !hora) { erro.textContent = 'Informe a hora ou marque "não sei a hora".'; return; }

      var processar = function (cidade) {
        if (!cidade) { erro.textContent = 'Escolha a cidade de nascimento na lista.'; return; }
        var d = data.split('-').map(Number);
        var hm = (hora || '12:00').split(':').map(Number);
        try {
          Validacao.pessoa({data:data,hora:semHora.checked?'':hora,cidade:cidade});
          var mapa = M.calcularMapa({
            ano: d[0], mes: d[1], dia: d[2], hora: hm[0], minuto: hm[1],
            latitude: cidade.lat, longitude: cidade.lon, fuso: cidade.fuso,
            horaDesconhecida: semHora.checked,
            horarioRepetido: $('input[name="horario-repetido"]:checked', repetido)?.value
          });
          repetido.hidden = true;
          renderResultado(mapa, $('#nome').value.trim(), cidade);
          Comum.evento('mapa_gerado', { signo_sol: mapa.planetas[0].signo, origem: Comum.origem() });
        } catch (err) {
          if (/duas vezes/.test(err.message)) repetido.hidden = false;
          erro.textContent = /horário de verão/.test(err.message) ? err.message : 'Não foi possível calcular o mapa. Confira os dados e tente novamente.';
        }
      };

      campoCidade.resolver().then(processar);
    });
  }

  function abrirPelaUrl() {
    var pessoa = arguments[0];
    if (!pessoa) return;
    Validacao.pessoa(pessoa);
    $('#nome').value = pessoa.nome;
    $('#data').value = pessoa.data;
    if (pessoa.hora) $('#hora').value = pessoa.hora;
    else { $('#sem-hora').checked = true; $('#hora').disabled = true; }
    campoCidade.definir(pessoa.cidade);
    var d = pessoa.data.split('-').map(Number);
    var hm = (pessoa.hora || '12:00').split(':').map(Number);
    try {
      var mapa = M.calcularMapa({ ano: d[0], mes: d[1], dia: d[2], hora: hm[0], minuto: hm[1],
        latitude: pessoa.cidade.lat, longitude: pessoa.cidade.lon, fuso: pessoa.cidade.fuso, horaDesconhecida: !pessoa.hora });
      renderResultado(mapa, pessoa.nome, pessoa.cidade);
      Comum.evento('mapa_aberto_por_link', { origem: Comum.origem() });
    } catch (e) {
      if (/duas vezes/.test(e.message)) { $('#horario-repetido').hidden = false; $('#form-erro').textContent = e.message; }
    }
  }

  /* ---------- Início ---------- */
  /* Pode ser carregado depois do DOMContentLoaded (carregar-mapa.js injeta os scripts). */
  (document.readyState === 'loading' ? function (f) { document.addEventListener('DOMContentLoaded', f); } : function (f) { f(); })(function () {
    var detalhesAbertos = null;
    window.addEventListener('beforeprint', function () {
      var resultado = $('#resultado');
      if (!resultado || resultado.hidden || detalhesAbertos) return;
      detalhesAbertos = $$('details', resultado).map(function (el) { return el.open; });
      $$('details', resultado).forEach(function (el) { el.open = true; });
    });
    window.addEventListener('afterprint', function () {
      if (!detalhesAbertos) return;
      $$('details', $('#resultado')).forEach(function (el, i) { el.open = detalhesAbertos[i]; });
      detalhesAbertos = null;
    });
    campoCidade = Cidades.autocompletar($('#cidade'), $('#cidade-lista'));
    iniciarFormulario();

    Comum.iniciar();
    if (window.Acesso) Acesso.receber('mapa',function(d){abrirPelaUrl(d.pessoa);});
  });
})();
