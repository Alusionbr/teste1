/*
 * Imagem para Stories (1080 × 1920) com Sol, Lua e Ascendente.
 * Desenhada no navegador com <canvas>; nada é enviado a servidor.
 *
 * Uso: ImagemStories.baixar({ nome, itens:[{rotulo, simbolo, signo, glifo, elemento, modalidade}|null ×3], site })
 *      → Promise<'baixado'|'compartilhado'>
 *      ImagemStories.gerar(dados) → Promise<HTMLCanvasElement>
 */
(function (root) {
  'use strict';

  var L = 1080, A = 1920;
  var FUNDO = '#0d1030', OURO = '#e8c26a', TEXTO = '#f4f1e8', SUAVE = '#c9cbe0';
  var COR_ELEMENTO = { Fogo: '#ff9b7d', Terra: '#97dba3', Ar: '#9fe1ea', 'Água': '#a5b8ff' };
  var SERIF = 'Fraunces, Georgia, serif';
  var SANS = 'Manrope, system-ui, sans-serif';
  var SIMBOLOS = "'Segoe UI Symbol', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Apple Symbols', 'DejaVu Sans', sans-serif";
  var VS = '︎';

  function carregarFontes() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('600 96px Fraunces'),
      document.fonts.load('italic 400 64px Fraunces'),
      document.fonts.load('700 36px Manrope')
    ]).catch(function () {});
  }

  function espacar(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }

  function retangulo(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Encolhe a fonte até o texto caber na largura. */
  function caber(ctx, texto, fonte, tamanho, largura) {
    var t = tamanho;
    do { ctx.font = fonte.replace('{t}', t); t -= 4; } while (ctx.measureText(texto).width > largura && t > 28);
  }

  function fundo(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, A);
    g.addColorStop(0, '#151a4a');
    g.addColorStop(0.45, FUNDO);
    g.addColorStop(1, '#090b24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L, A);
    var brilho = ctx.createRadialGradient(L / 2, 260, 20, L / 2, 260, 700);
    brilho.addColorStop(0, 'rgba(232,194,106,.20)');
    brilho.addColorStop(1, 'rgba(232,194,106,0)');
    ctx.fillStyle = brilho;
    ctx.fillRect(0, 0, L, A);
    // Estrelas em posições fixas (semente constante: a mesma imagem para os mesmos dados)
    var s = 20261203;
    function aleatorio() { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }
    for (var i = 0; i < 170; i++) {
      var x = aleatorio() * L, y = aleatorio() * A, r = aleatorio() * 1.8 + 0.4;
      ctx.globalAlpha = 0.25 + aleatorio() * 0.6;
      ctx.fillStyle = aleatorio() > 0.8 ? '#ffe9b0' : '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function cartao(ctx, item, y, h) {
    var x = 80, w = L - 160;
    retangulo(ctx, x, y, w, h, 36);
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(232,194,106,.45)';
    ctx.stroke();

    var cor = item ? COR_ELEMENTO[item.elemento] || OURO : SUAVE;
    var cx = x + 150, cy = y + h / 2;
    ctx.beginPath(); ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(13,16,48,.85)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = cor; ctx.stroke();
    ctx.fillStyle = cor;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '112px ' + SIMBOLOS;
    ctx.fillText(item ? item.glifo + VS : '?', cx, cy + 4);

    var tx = x + 290, larguraTexto = w - 290 - 40;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var rotulo = (item ? item.rotulo : 'Ascendente').toUpperCase();
    ctx.fillStyle = OURO;
    ctx.font = '700 34px ' + SANS; espacar(ctx, 6);
    ctx.fillText(rotulo, tx, y + 100);
    espacar(ctx, 0);

    ctx.fillStyle = TEXTO;
    var signo = item ? item.signo : 'Precisa da hora';
    caber(ctx, signo, '600 {t}px ' + SERIF, item ? 92 : 64, larguraTexto);
    ctx.fillText(signo, tx, y + 196);

    ctx.font = '600 34px ' + SANS;
    ctx.fillStyle = item ? cor : SUAVE;
    ctx.fillText(item ? item.elemento + ' · ' + item.modalidade : 'informe a hora de nascimento', tx, y + 252);
  }

  function gerar(dados) {
    return carregarFontes().then(function () {
      var cv = document.createElement('canvas');
      cv.width = L; cv.height = A;
      var ctx = cv.getContext('2d');
      fundo(ctx);

      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = OURO;
      ctx.font = '600 64px ' + SERIF;
      ctx.fillText('✦ Céu Natal', L / 2, 250);

      ctx.fillStyle = SUAVE;
      ctx.font = '700 30px ' + SANS; espacar(ctx, 8);
      ctx.fillText('MEU BIG 3 NO MAPA ASTRAL', L / 2, 322);
      espacar(ctx, 0);

      var topo = 400;
      if (dados.nome) {
        ctx.fillStyle = TEXTO;
        caber(ctx, dados.nome, 'italic 400 {t}px ' + SERIF, 88, L - 200);
        ctx.fillText(dados.nome, L / 2, 450);
        topo = 520;
      }

      var h = 300, espaco = 36;
      var inicio = topo + Math.max(0, (1500 - topo - (3 * h + 2 * espaco)) / 2);
      (dados.itens || []).slice(0, 3).forEach(function (item, i) { cartao(ctx, item, inicio + i * (h + espaco), h); });

      ctx.textAlign = 'center';
      ctx.fillStyle = SUAVE;
      ctx.font = '500 32px ' + SANS;
      ctx.fillText('Descubra o seu em', L / 2, 1560);
      ctx.fillStyle = OURO;
      ctx.font = '700 50px ' + SANS;
      ctx.fillText(dados.site || 'ceunatal.com.br', L / 2, 1626);
      return cv;
    });
  }

  function paraBlob(cv) {
    return new Promise(function (ok, falha) {
      if (!cv.toBlob) { falha(new Error('sem toBlob')); return; }
      cv.toBlob(function (b) { if (b) ok(b); else falha(new Error('imagem vazia')); }, 'image/png');
    });
  }

  function baixar(dados) {
    return gerar(dados).then(paraBlob).then(function (blob) {
      var nomeArquivo = 'ceu-natal-big3.png';
      // No celular, a folha de compartilhar leva direto ao Instagram/Galeria.
      var toque = root.matchMedia && root.matchMedia('(pointer: coarse)').matches;
      if (toque && root.File && navigator.canShare) {
        var arquivo = new File([blob], nomeArquivo, { type: 'image/png' });
        if (navigator.canShare({ files: [arquivo] })) {
          return navigator.share({ files: [arquivo] }).then(function () { return 'compartilhado'; }, function (e) {
            if (e && e.name === 'AbortError') return 'compartilhado';
            return salvar(blob, nomeArquivo);
          });
        }
      }
      return salvar(blob, nomeArquivo);
    });
  }

  function salvar(blob, nomeArquivo) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = nomeArquivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return 'baixado';
  }

  root.ImagemStories = { gerar: gerar, baixar: baixar, LARGURA: L, ALTURA: A };
})(window);
