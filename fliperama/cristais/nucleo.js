"use strict";
/*
 * Chuva de Cristais — regras puras (sem tela), testadas em fliperama/testes.
 * Cai uma coluna de três cristais; três ou mais iguais em linha (deitada,
 * em pé ou na diagonal) somem, e o que está em cima desce, podendo encadear.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.CristaisNucleo = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const COLUNAS = 6, LINHAS = 13, TIPOS = 6, CORINGA = 9;
  const MODOS = {
    classico: { nome: "Clássico", descricao: "Começa devagar. A cada 30 cristais quebrados a chuva acelera.", nivel: 1 },
    turbo: { nome: "Turbo", descricao: "Começa no nível 6, já em alta velocidade.", nivel: 6 }
  };

  function vazio() { return Array.from({ length: LINHAS }, () => Array(COLUNAS).fill(null)); }

  function sortearTrio(e) {
    const trio = [0, 1, 2].map(() => Math.floor(e.rand() * TIPOS) % TIPOS);
    /* de vez em quando, a partir do nível 2, um cristal coringa */
    if (nivel(e) >= 2 && e.rand() < 0.04) trio[Math.floor(e.rand() * 3) % 3] = CORINGA;
    return trio;
  }

  function criar(opcoes) {
    opcoes = opcoes || {};
    const modo = MODOS[opcoes.modo] ? opcoes.modo : "classico";
    const e = {
      modo, rand: opcoes.aleatorio || Math.random, grade: vazio(),
      nivelBase: MODOS[modo].nivel, quebrados: 0, pontos: 0, cadeia: 0,
      peca: null, proxima: null, acabou: false, pendentes: []
    };
    e.proxima = sortearTrio(e);
    nascer(e);
    return e;
  }

  function nivel(e) { return e.nivelBase + Math.floor(e.quebrados / 30); }
  /* Milissegundos para a peça descer uma casa. */
  function intervalo(e) { return Math.max(85, 760 * Math.pow(0.86, nivel(e) - 1)); }

  function nascer(e) {
    e.peca = { x: 2, y: -3, gemas: e.proxima };
    e.proxima = sortearTrio(e);
    e.cadeia = 0;
  }

  function livre(e, x, y) {
    if (x < 0 || x >= COLUNAS || y >= LINHAS) return false;
    if (y < 0) return true;
    return e.grade[y][x] === null;
  }
  function podeIr(e, x, y) { return [0, 1, 2].every(i => livre(e, x, y + i)); }

  function mover(e, dx) {
    if (!e.peca || e.acabou) return false;
    if (podeIr(e, e.peca.x + dx, e.peca.y)) { e.peca.x += dx; return true; }
    return false;
  }
  function girar(e) {
    if (!e.peca || e.acabou) return false;
    const g = e.peca.gemas;
    e.peca.gemas = [g[2], g[0], g[1]];
    return true;
  }
  /* Desce uma casa. Devolve "desceu" ou "travou". */
  function descer(e) {
    if (!e.peca || e.acabou) return null;
    if (podeIr(e, e.peca.x, e.peca.y + 1)) { e.peca.y++; return "desceu"; }
    travar(e);
    return "travou";
  }
  function soltar(e) {
    if (!e.peca || e.acabou) return 0;
    let n = 0;
    while (podeIr(e, e.peca.x, e.peca.y + 1)) { e.peca.y++; n++; }
    e.pontos += n * 2;
    travar(e);
    return n;
  }
  function sombra(e) {
    if (!e.peca) return null;
    let y = e.peca.y;
    while (podeIr(e, e.peca.x, y + 1)) y++;
    return y;
  }

  function travar(e) {
    const p = e.peca;
    let estourou = false;
    p.gemas.forEach((g, i) => {
      const y = p.y + i;
      if (y < 0) estourou = true; else e.grade[y][p.x] = g;
    });
    e.peca = null;
    if (estourou) e.acabou = true;
  }

  function cair(e) {
    for (let x = 0; x < COLUNAS; x++) {
      const coluna = [];
      for (let y = LINHAS - 1; y >= 0; y--) if (e.grade[y][x] !== null) coluna.push(e.grade[y][x]);
      for (let y = LINHAS - 1, i = 0; y >= 0; y--, i++) e.grade[y][x] = i < coluna.length ? coluna[i] : null;
    }
  }

  function encontrar(e) {
    const marcadas = new Set();
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLUNAS; x++) {
      const g = e.grade[y][x];
      if (g === null || g === CORINGA) continue;
      for (const [dx, dy] of dirs) {
        /* só começa a contar no início da sequência */
        const px = x - dx, py = y - dy;
        if (px >= 0 && px < COLUNAS && py >= 0 && py < LINHAS && e.grade[py][px] === g) continue;
        const seq = [];
        let cx = x, cy = y;
        while (cx >= 0 && cx < COLUNAS && cy >= 0 && cy < LINHAS && e.grade[cy][cx] === g) { seq.push(cx + "," + cy); cx += dx; cy += dy; }
        if (seq.length >= 3) seq.forEach(k => marcadas.add(k));
      }
    }
    return marcadas;
  }

  /*
   * Uma rodada de limpeza depois que a peça trava. A tela chama de novo enquanto
   * devolver algo, com uma pausa entre as rodadas para o jogador ver a cadeia.
   * Devolve null quando não há mais nada; então a próxima peça já nasceu.
   */
  function resolverPasso(e) {
    if (e.acabou || e.peca) return null;
    let marcadas = new Set();
    let coringa = false;
    /* coringa: apaga todos os cristais da cor em que pousou */
    for (let y = 0; y < LINHAS; y++) for (let x = 0; x < COLUNAS; x++) {
      if (e.grade[y][x] !== CORINGA) continue;
      coringa = true;
      marcadas.add(x + "," + y);
      const embaixo = y + 1 < LINHAS ? e.grade[y + 1][x] : null;
      if (embaixo !== null && embaixo !== CORINGA) {
        for (let yy = 0; yy < LINHAS; yy++) for (let xx = 0; xx < COLUNAS; xx++) if (e.grade[yy][xx] === embaixo) marcadas.add(xx + "," + yy);
      }
    }
    if (!coringa) marcadas = encontrar(e);
    if (!marcadas.size) { nascer(e); return null; }
    e.cadeia++;
    const removidas = [];
    marcadas.forEach(k => { const [x, y] = k.split(",").map(Number); removidas.push({ x, y, tipo: e.grade[y][x] }); e.grade[y][x] = null; });
    const ganho = removidas.length * 10 * e.cadeia * nivel(e) + (removidas.length > 3 ? (removidas.length - 3) * 15 : 0);
    const nivelAntes = nivel(e);
    e.quebrados += removidas.filter(r => r.tipo !== CORINGA).length;
    e.pontos += ganho;
    cair(e);
    return { removidas, ganho, cadeia: e.cadeia, coringa, subiuNivel: nivel(e) > nivelAntes };
  }

  return { COLUNAS, LINHAS, TIPOS, CORINGA, MODOS, criar, nivel, intervalo, mover, girar, descer, soltar, sombra, resolverPasso, encontrar, cair };
});
