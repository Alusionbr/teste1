"use strict";
/*
 * Serpente Neon — regras puras (sem tela), testadas em fliperama/testes.
 * Funciona no navegador (window.SerpenteNucleo) e no Node (module.exports).
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.SerpenteNucleo = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const DIRECOES = {
    cima: { x: 0, y: -1 }, baixo: { x: 0, y: 1 },
    esquerda: { x: -1, y: 0 }, direita: { x: 1, y: 0 }
  };
  const OPOSTA = { cima: "baixo", baixo: "cima", esquerda: "direita", direita: "esquerda" };

  const MODOS = {
    classico: { nome: "Clássico", descricao: "Bordas fechadas. A cada 5 frutas a serpente acelera.", bordas: true, labirinto: false },
    livre: { nome: "Sem bordas", descricao: "Saia por um lado e volte pelo outro. Só não morda a própria cauda.", bordas: false, labirinto: false },
    labirinto: { nome: "Labirinto", descricao: "Paredes no meio do caminho e bordas fechadas. Para quem já domina.", bordas: true, labirinto: true }
  };

  function chave(x, y) { return x + "," + y; }

  function paredesDoLabirinto(l, a) {
    const p = new Set();
    const meioX = Math.floor(l / 2), meioY = Math.floor(a / 2);
    for (let x = 3; x < l - 3; x++) {
      if (Math.abs(x - meioX) > 1) { p.add(chave(x, 4)); p.add(chave(x, a - 5)); }
    }
    for (let y = 7; y < a - 7; y++) {
      if (Math.abs(y - meioY) > 0) { p.add(chave(4, y)); p.add(chave(l - 5, y)); }
    }
    return p;
  }

  function criar(opcoes) {
    opcoes = opcoes || {};
    const l = opcoes.largura || 20, a = opcoes.altura || 20;
    const modo = MODOS[opcoes.modo] ? opcoes.modo : "classico";
    const e = {
      largura: l, altura: a, modo,
      bordas: MODOS[modo].bordas,
      obstaculos: MODOS[modo].labirinto ? paredesDoLabirinto(l, a) : new Set(),
      rand: opcoes.aleatorio || Math.random,
      cobra: [], direcao: "direita", fila: [], crescer: 0,
      comida: null, bonus: null, comidas: 0, pontos: 0, viva: true, venceu: false
    };
    const y = Math.floor(a / 2) + (MODOS[modo].labirinto ? 0 : 0);
    for (let i = 0; i < 4; i++) e.cobra.push({ x: 6 - i, y });
    e.comida = sortearLivre(e);
    return e;
  }

  function ocupado(e, x, y) {
    if (e.obstaculos.has(chave(x, y))) return true;
    return e.cobra.some(p => p.x === x && p.y === y);
  }

  function sortearLivre(e, evitar) {
    const livres = [];
    for (let y = 0; y < e.altura; y++) for (let x = 0; x < e.largura; x++) {
      if (ocupado(e, x, y)) continue;
      if (evitar && evitar.x === x && evitar.y === y) continue;
      livres.push({ x, y });
    }
    if (!livres.length) return null;
    return livres[Math.floor(e.rand() * livres.length) % livres.length];
  }

  /* Guarda até duas viradas, para que toques rápidos não se percam nem virem meia-volta. */
  function virar(e, dir) {
    if (!DIRECOES[dir]) return false;
    const ultima = e.fila.length ? e.fila[e.fila.length - 1] : e.direcao;
    if (dir === ultima || dir === OPOSTA[ultima] || e.fila.length >= 2) return false;
    e.fila.push(dir);
    return true;
  }

  function nivel(e) { return 1 + Math.floor(e.comidas / 5); }
  /* Milissegundos entre um passo e outro. */
  function intervalo(e) { return Math.max(55, 150 - (nivel(e) - 1) * 9); }

  /* Avança um passo. Devolve o que aconteceu para a tela tocar sons e efeitos. */
  function avancar(e) {
    const r = { comeu: false, bonus: false, morreu: false, venceu: false, pontos: 0 };
    if (!e.viva || e.venceu) return r;
    if (e.fila.length) e.direcao = e.fila.shift();
    const d = DIRECOES[e.direcao];
    const cabeca = e.cobra[0];
    let nx = cabeca.x + d.x, ny = cabeca.y + d.y;
    if (e.bordas) {
      if (nx < 0 || ny < 0 || nx >= e.largura || ny >= e.altura) { e.viva = false; r.morreu = true; return r; }
    } else {
      nx = (nx + e.largura) % e.largura; ny = (ny + e.altura) % e.altura;
    }
    const cauda = e.cobra[e.cobra.length - 1];
    const caudaSai = e.crescer === 0;
    const bateNoCorpo = e.cobra.some((p, i) => p.x === nx && p.y === ny && !(caudaSai && i === e.cobra.length - 1 && p === cauda));
    if (bateNoCorpo || e.obstaculos.has(chave(nx, ny))) { e.viva = false; r.morreu = true; return r; }

    e.cobra.unshift({ x: nx, y: ny });
    if (e.crescer > 0) e.crescer--; else e.cobra.pop();

    if (e.comida && nx === e.comida.x && ny === e.comida.y) {
      e.comidas++; e.crescer += 2; r.comeu = true;
      r.pontos += 10 * nivel(e);
      if (e.comidas % 6 === 0 && !e.bonus) {
        const lugar = sortearLivre(e);
        if (lugar) e.bonus = { x: lugar.x, y: lugar.y, passos: 45 };
      }
      e.comida = sortearLivre(e, e.bonus);
      if (!e.comida && !e.bonus) { e.venceu = true; r.venceu = true; }
    }
    if (e.bonus) {
      if (nx === e.bonus.x && ny === e.bonus.y) {
        r.bonus = true; r.pontos += 50 * nivel(e) + e.bonus.passos * 2; e.crescer += 1; e.bonus = null;
      } else if (--e.bonus.passos <= 0) e.bonus = null;
    }
    e.pontos += r.pontos;
    return r;
  }

  return { MODOS, DIRECOES, OPOSTA, criar, virar, avancar, nivel, intervalo, chave };
});
