"use strict";
/*
 * Encaixe 8×8 — regras puras (sem tela), testadas em fliperama/testes.
 * Três peças por rodada; linhas e colunas completas somem.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.EncaixeNucleo = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const LADO = 8;

  /* Cada desenho é uma lista de casas [x, y]; o peso decide a frequência. */
  const DESENHOS = [
    { nome: "ponto", casas: [[0, 0]], peso: 3 },
    { nome: "dupla-h", casas: [[0, 0], [1, 0]], peso: 4 },
    { nome: "dupla-v", casas: [[0, 0], [0, 1]], peso: 4 },
    { nome: "tripla-h", casas: [[0, 0], [1, 0], [2, 0]], peso: 4 },
    { nome: "tripla-v", casas: [[0, 0], [0, 1], [0, 2]], peso: 4 },
    { nome: "barra4-h", casas: [[0, 0], [1, 0], [2, 0], [3, 0]], peso: 3 },
    { nome: "barra4-v", casas: [[0, 0], [0, 1], [0, 2], [0, 3]], peso: 3 },
    { nome: "barra5-h", casas: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], peso: 2 },
    { nome: "barra5-v", casas: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], peso: 2 },
    { nome: "quadrado2", casas: [[0, 0], [1, 0], [0, 1], [1, 1]], peso: 4 },
    { nome: "quadrado3", casas: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], peso: 1 },
    { nome: "canto-a", casas: [[0, 0], [1, 0], [0, 1]], peso: 3 },
    { nome: "canto-b", casas: [[0, 0], [1, 0], [1, 1]], peso: 3 },
    { nome: "canto-c", casas: [[0, 0], [0, 1], [1, 1]], peso: 3 },
    { nome: "canto-d", casas: [[1, 0], [0, 1], [1, 1]], peso: 3 },
    { nome: "esquadro-a", casas: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], peso: 1 },
    { nome: "esquadro-b", casas: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], peso: 1 },
    { nome: "esquadro-c", casas: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], peso: 1 },
    { nome: "esquadro-d", casas: [[2, 0], [2, 1], [0, 2], [1, 2], [2, 2]], peso: 1 },
    { nome: "te-a", casas: [[0, 0], [1, 0], [2, 0], [1, 1]], peso: 2 },
    { nome: "te-b", casas: [[1, 0], [0, 1], [1, 1], [2, 1]], peso: 2 },
    { nome: "te-c", casas: [[0, 0], [0, 1], [0, 2], [1, 1]], peso: 2 },
    { nome: "te-d", casas: [[1, 0], [1, 1], [1, 2], [0, 1]], peso: 2 },
    { nome: "gancho-a", casas: [[0, 0], [0, 1], [0, 2], [1, 2]], peso: 2 },
    { nome: "gancho-b", casas: [[0, 0], [1, 0], [2, 0], [0, 1]], peso: 2 },
    { nome: "degrau-a", casas: [[1, 0], [2, 0], [0, 1], [1, 1]], peso: 2 },
    { nome: "degrau-b", casas: [[0, 0], [0, 1], [1, 1], [1, 2]], peso: 2 }
  ];
  const TOTAL_PESO = DESENHOS.reduce((s, d) => s + d.peso, 0);
  const CORES = 7;

  const MODOS = {
    classico: { nome: "Clássico", descricao: "Sem relógio. A partida acaba quando nenhuma das peças cabe no tabuleiro." },
    relogio: { nome: "Relógio", descricao: "Dois minutos. Cada linha ou coluna limpa devolve 4 segundos ao relógio." }
  };

  function sortearDesenho(rand) {
    let alvo = rand() * TOTAL_PESO;
    for (const d of DESENHOS) { alvo -= d.peso; if (alvo < 0) return d; }
    return DESENHOS[0];
  }
  function novaPeca(rand) {
    const d = sortearDesenho(rand);
    const l = Math.max(...d.casas.map(c => c[0])) + 1, a = Math.max(...d.casas.map(c => c[1])) + 1;
    return { nome: d.nome, casas: d.casas, largura: l, altura: a, cor: Math.floor(rand() * CORES) % CORES };
  }

  function criar(opcoes) {
    opcoes = opcoes || {};
    const e = {
      modo: MODOS[opcoes.modo] ? opcoes.modo : "classico",
      rand: opcoes.aleatorio || Math.random,
      grade: Array.from({ length: LADO }, () => Array(LADO).fill(null)),
      oferta: [null, null, null], pontos: 0, sequencia: 0, linhas: 0, tempo: 120, acabou: false
    };
    renovarOferta(e);
    return e;
  }

  function cabe(e, peca, x, y) {
    if (!peca) return false;
    for (const [cx, cy] of peca.casas) {
      const gx = x + cx, gy = y + cy;
      if (gx < 0 || gy < 0 || gx >= LADO || gy >= LADO || e.grade[gy][gx] !== null) return false;
    }
    return true;
  }
  function cabeEmAlgumLugar(e, peca) {
    if (!peca) return false;
    for (let y = 0; y <= LADO - peca.altura; y++) for (let x = 0; x <= LADO - peca.largura; x++) if (cabe(e, peca, x, y)) return true;
    return false;
  }

  /* Uma rodada nova sempre traz pelo menos uma peça que cabe, quando isso é possível. */
  function renovarOferta(e) {
    let oferta = null;
    for (let tentativa = 0; tentativa < 30; tentativa++) {
      oferta = [novaPeca(e.rand), novaPeca(e.rand), novaPeca(e.rand)];
      if (oferta.some(p => cabeEmAlgumLugar(e, p))) break;
    }
    e.oferta = oferta;
  }

  /* Linhas e colunas que ficariam completas se a peça entrasse em (x, y). */
  function previsao(e, peca, x, y) {
    const linhas = [], colunas = [];
    if (!cabe(e, peca, x, y)) return { linhas, colunas };
    const ocupa = (gx, gy) => e.grade[gy][gx] !== null || peca.casas.some(([cx, cy]) => x + cx === gx && y + cy === gy);
    for (let gy = 0; gy < LADO; gy++) { let cheia = true; for (let gx = 0; gx < LADO; gx++) if (!ocupa(gx, gy)) { cheia = false; break; } if (cheia) linhas.push(gy); }
    for (let gx = 0; gx < LADO; gx++) { let cheia = true; for (let gy = 0; gy < LADO; gy++) if (!ocupa(gx, gy)) { cheia = false; break; } if (cheia) colunas.push(gx); }
    return { linhas, colunas };
  }

  /* Coloca a peça da posição `vaga` (0 a 2) em (x, y). */
  function colocar(e, vaga, x, y) {
    const peca = e.oferta[vaga];
    const r = { ok: false, pontos: 0, linhas: [], colunas: [], limpas: [], acabou: false };
    if (e.acabou || !cabe(e, peca, x, y)) return r;
    const prev = previsao(e, peca, x, y);
    for (const [cx, cy] of peca.casas) e.grade[y + cy][x + cx] = peca.cor;
    e.oferta[vaga] = null;
    r.ok = true; r.linhas = prev.linhas; r.colunas = prev.colunas;
    r.pontos += peca.casas.length;

    const apagar = new Set();
    prev.linhas.forEach(gy => { for (let gx = 0; gx < LADO; gx++) apagar.add(gx + "," + gy); });
    prev.colunas.forEach(gx => { for (let gy = 0; gy < LADO; gy++) apagar.add(gx + "," + gy); });
    apagar.forEach(k => {
      const [gx, gy] = k.split(",").map(Number);
      r.limpas.push({ x: gx, y: gy, cor: e.grade[gy][gx] });
      e.grade[gy][gx] = null;
    });
    const n = prev.linhas.length + prev.colunas.length;
    if (n > 0) {
      e.sequencia++;
      e.linhas += n;
      r.pontos += 10 * n * n + 10 * (e.sequencia - 1) * n;
      if (grade_vazia(e)) { r.pontos += 300; r.limpou_tudo = true; }
      if (e.modo === "relogio") e.tempo = Math.min(180, e.tempo + 4 * n);
    } else e.sequencia = 0;
    r.sequencia = e.sequencia;
    e.pontos += r.pontos;

    if (e.oferta.every(p => p === null)) renovarOferta(e);
    if (!e.oferta.some(p => cabeEmAlgumLugar(e, p))) { e.acabou = true; r.acabou = true; }
    return r;
  }

  function grade_vazia(e) { return e.grade.every(l => l.every(c => c === null)); }

  /* Relógio do modo Relógio. Devolve true quando o tempo acaba. */
  function correrTempo(e, dt) {
    if (e.modo !== "relogio" || e.acabou) return false;
    e.tempo = Math.max(0, e.tempo - dt);
    if (e.tempo === 0) { e.acabou = true; return true; }
    return false;
  }

  return { LADO, DESENHOS, MODOS, CORES, criar, cabe, cabeEmAlgumLugar, previsao, colocar, renovarOferta, correrTempo, novaPeca };
});
