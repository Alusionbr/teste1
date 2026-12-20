"use strict";
/*
 * Ricochete — regras e física puras (sem tela), testadas em fliperama/testes.
 * Campo lógico de 360 × 540. A bola nunca anda mais que meio raio por subpasso,
 * então não atravessa tijolos nem a raquete mesmo em velocidade alta.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.RicocheteNucleo = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const L = 360, A = 540, COLUNAS = 10, MARGEM = 12, TOPO = 64;
  const TIJOLO_L = (L - MARGEM * 2) / COLUNAS, TIJOLO_A = 17;
  const RAIO = 6, RAQUETE_Y = 498, RAQUETE_A = 12, RAQUETE_L = 72;

  /* . vazio · 1-3 resistência · # indestrutível · * tijolo que sempre solta um poder */
  const FASES = [
    { nome: "Aurora", mapa: ["1111111111", "1111111111", "2222222222", "1111111111"] },
    { nome: "Diamante", mapa: ["....22....", "...2112...", "..211*12..", ".21111112.", "..211112..", "...2112...", "....22...."] },
    { nome: "Ondas", mapa: ["3.3.3.3.3.", ".2.2.2.2.2", "1111111111", "#..1**1..#", "1111111111"] },
    { nome: "Castelo", mapa: ["2.2.22.2.2", "2222222222", "2##3333##2", "2.1*11*1.2", "2111111112"] },
    { nome: "Visitantes", mapa: ["..1....1..", "...1..1...", "..222222..", ".22.33.22.", "2222222222", "2.2*22*2.2", "2.2....2.2", "...3..3..."] }
  ];
  const PODERES = {
    larga: { letra: "L", cor: "#45f59a", nome: "RAQUETE LARGA" },
    multi: { letra: "M", cor: "#3fe0ff", nome: "BOLA TRIPLA" },
    lenta: { letra: "D", cor: "#b06bff", nome: "CÂMERA LENTA" },
    vida: { letra: "+", cor: "#ff5c8a", nome: "VIDA EXTRA" }
  };
  const MODOS = {
    campanha: { nome: "Campanha", descricao: "Cinco fases, três vidas. Depois da última, tudo recomeça mais rápido.", vidas: 3, ritmo: 1 },
    umavida: { nome: "Uma vida", descricao: "Uma bola só e um pouco mais rápido. Errou, acabou.", vidas: 1, ritmo: 1.15 }
  };

  function montarFase(e) {
    const fase = FASES[e.fase % FASES.length];
    e.tijolos = [];
    fase.mapa.forEach((linha, j) => {
      for (let i = 0; i < COLUNAS; i++) {
        const c = linha[i];
        if (!c || c === ".") continue;
        const vida = c === "#" ? Infinity : c === "*" ? 1 : Number(c);
        e.tijolos.push({ x: MARGEM + i * TIJOLO_L, y: TOPO + j * TIJOLO_A, w: TIJOLO_L, h: TIJOLO_A, vida, max: vida, premio: c === "*" });
      }
    });
    e.poderes = [];
    e.efeitos = { larga: 0, lenta: 0 };
    novaBola(e);
  }

  function velocidadeBase(e) {
    const volta = Math.floor(e.fase / FASES.length);
    return 290 * e.ritmo * (1 + volta * 0.12) + Math.min(110, e.quebrados * 1.2);
  }

  function novaBola(e) {
    e.bolas = [{ x: e.raquete.x, y: RAQUETE_Y - RAIO - 1, vx: 0, vy: 0, presa: true }];
    e.combo = 0;
  }

  function criar(opcoes) {
    opcoes = opcoes || {};
    const modo = MODOS[opcoes.modo] ? opcoes.modo : "campanha";
    const e = {
      largura: L, altura: A, modo, ritmo: MODOS[modo].ritmo,
      rand: opcoes.aleatorio || Math.random,
      fase: opcoes.fase || 0, vidas: MODOS[modo].vidas, pontos: 0, quebrados: 0, combo: 0,
      raquete: { x: L / 2, w: RAQUETE_L, y: RAQUETE_Y, h: RAQUETE_A },
      bolas: [], tijolos: [], poderes: [], efeitos: { larga: 0, lenta: 0 }, acabou: false
    };
    montarFase(e);
    return e;
  }

  function lancar(e) {
    let lancou = false;
    e.bolas.forEach(b => {
      if (!b.presa) return;
      const ang = (e.rand() * 40 - 20) * Math.PI / 180;
      const v = velocidadeBase(e);
      b.vx = Math.sin(ang) * v; b.vy = -Math.cos(ang) * v; b.presa = false; lancou = true;
    });
    return lancou;
  }

  function colideRetangulo(b, r) {
    const cx = Math.max(r.x, Math.min(b.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(b.y, r.y + r.h));
    const dx = b.x - cx, dy = b.y - cy;
    if (dx * dx + dy * dy > RAIO * RAIO) return null;
    /* qual lado foi tocado: decide pelo eixo de menor penetração */
    const penX = Math.min(Math.abs(b.x + RAIO - r.x), Math.abs(r.x + r.w - (b.x - RAIO)));
    const penY = Math.min(Math.abs(b.y + RAIO - r.y), Math.abs(r.y + r.h - (b.y - RAIO)));
    return penX < penY ? "x" : "y";
  }

  function soltarPoder(e, t) {
    const sorte = e.rand();
    if (!t.premio && sorte > 0.12) return;
    const tipos = Object.keys(PODERES).filter(k => k !== "vida" || e.rand() < 0.35);
    const tipo = tipos[Math.floor(e.rand() * tipos.length) % tipos.length];
    e.poderes.push({ x: t.x + t.w / 2, y: t.y + t.h / 2, tipo });
  }

  function aplicarPoder(e, tipo, eventos) {
    eventos.push({ tipo: "poder", poder: tipo });
    if (tipo === "larga") e.efeitos.larga = 15;
    else if (tipo === "lenta") e.efeitos.lenta = 10;
    else if (tipo === "vida") e.vidas = Math.min(5, e.vidas + 1);
    else if (tipo === "multi") {
      const novas = [];
      e.bolas.forEach(b => {
        if (b.presa) return;
        const v = Math.hypot(b.vx, b.vy), ang = Math.atan2(b.vx, -b.vy);
        [-0.35, 0.35].forEach(d => novas.push({ x: b.x, y: b.y, vx: Math.sin(ang + d) * v, vy: -Math.abs(Math.cos(ang + d) * v), presa: false }));
      });
      e.bolas = e.bolas.concat(novas).slice(0, 12);
    }
  }

  /*
   * Avança dt segundos. entrada = { esquerda, direita, alvoX (ou null) }.
   * Devolve uma lista de eventos ({tipo:"tijolo"|"quebrou"|"parede"|"raquete"|"perdeu"|"fase"|"fim"|"poder"}).
   */
  function passo(e, dt, entrada) {
    const eventos = [];
    if (e.acabou) return eventos;
    entrada = entrada || {};
    e.efeitos.larga = Math.max(0, e.efeitos.larga - dt);
    e.efeitos.lenta = Math.max(0, e.efeitos.lenta - dt);
    const r = e.raquete;
    r.w = e.efeitos.larga > 0 ? RAQUETE_L * 1.6 : RAQUETE_L;
    if (typeof entrada.alvoX === "number") r.x = entrada.alvoX;
    else r.x += ((entrada.direita ? 1 : 0) - (entrada.esquerda ? 1 : 0)) * 430 * dt;
    r.x = Math.max(r.w / 2 + 4, Math.min(L - r.w / 2 - 4, r.x));

    const fator = e.efeitos.lenta > 0 ? 0.65 : 1;
    for (const b of e.bolas) {
      if (b.presa) { b.x = r.x; b.y = RAQUETE_Y - RAIO - 1; continue; }
      const dist = Math.hypot(b.vx, b.vy) * fator * dt;
      const sub = Math.max(1, Math.ceil(dist / (RAIO / 2)));
      for (let s = 0; s < sub && !b.fora; s++) moverBola(e, b, (dt * fator) / sub, eventos);
    }
    const antes = e.bolas.length;
    e.bolas = e.bolas.filter(b => !b.fora);
    if (antes && !e.bolas.length) {
      e.vidas--; eventos.push({ tipo: "perdeu" });
      e.efeitos.larga = 0; e.efeitos.lenta = 0; e.poderes = [];
      if (e.vidas <= 0) { e.acabou = true; eventos.push({ tipo: "fim" }); return eventos; }
      novaBola(e);
    }

    /* poderes caindo */
    for (const p of e.poderes) {
      p.y += 140 * dt;
      if (p.y + 8 >= RAQUETE_Y && p.y - 8 <= RAQUETE_Y + RAQUETE_A && Math.abs(p.x - r.x) <= r.w / 2 + 10) { p.pego = true; aplicarPoder(e, p.tipo, eventos); }
    }
    e.poderes = e.poderes.filter(p => !p.pego && p.y < A + 20);

    if (!e.tijolos.some(t => t.vida !== Infinity)) {
      const bonus = 500 * (e.fase + 1);
      e.pontos += bonus;
      eventos.push({ tipo: "fase", bonus, nome: FASES[(e.fase + 1) % FASES.length].nome });
      e.fase++;
      montarFase(e);
    }
    return eventos;
  }

  function moverBola(e, b, dt, eventos) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < RAIO) { b.x = RAIO; b.vx = Math.abs(b.vx); eventos.push({ tipo: "parede" }); }
    if (b.x > L - RAIO) { b.x = L - RAIO; b.vx = -Math.abs(b.vx); eventos.push({ tipo: "parede" }); }
    if (b.y < RAIO) { b.y = RAIO; b.vy = Math.abs(b.vy); eventos.push({ tipo: "parede" }); }
    if (b.y > A + RAIO * 2) { b.fora = true; return; }

    /* raquete: o ponto de contato escolhe o ângulo de saída */
    const r = e.raquete;
    if (b.vy > 0 && b.y + RAIO >= RAQUETE_Y && b.y - RAIO <= RAQUETE_Y + RAQUETE_A && b.x >= r.x - r.w / 2 - RAIO && b.x <= r.x + r.w / 2 + RAIO) {
      const rel = Math.max(-1, Math.min(1, (b.x - r.x) / (r.w / 2)));
      const ang = rel * 62 * Math.PI / 180;
      const v = Math.max(velocidadeBase(e), Math.hypot(b.vx, b.vy));
      b.vx = Math.sin(ang) * v; b.vy = -Math.cos(ang) * v;
      b.y = RAQUETE_Y - RAIO - 0.5;
      e.combo = 0;
      eventos.push({ tipo: "raquete" });
      return;
    }

    for (const t of e.tijolos) {
      if (t.vida <= 0) continue;
      const lado = colideRetangulo(b, t);
      if (!lado) continue;
      if (lado === "x") { b.vx = b.x < t.x + t.w / 2 ? -Math.abs(b.vx) : Math.abs(b.vx); }
      else { b.vy = b.y < t.y + t.h / 2 ? -Math.abs(b.vy) : Math.abs(b.vy); }
      /* evita bola presa em ângulo quase horizontal */
      if (Math.abs(b.vy) < 60) b.vy = (b.vy < 0 ? -1 : 1) * 60;
      if (t.vida === Infinity) { eventos.push({ tipo: "metal" }); break; }
      t.vida--;
      e.pontos += 10;
      if (t.vida <= 0) {
        e.combo++; e.quebrados++;
        const ganho = 30 * t.max + 5 * e.combo;
        e.pontos += ganho;
        eventos.push({ tipo: "quebrou", x: t.x + t.w / 2, y: t.y + t.h / 2, combo: e.combo, max: t.max });
        soltarPoder(e, t);
        e.tijolos = e.tijolos.filter(x => x.vida > 0);
      } else eventos.push({ tipo: "tijolo" });
      break;
    }
  }

  return { L, A, RAIO, RAQUETE_Y, RAQUETE_A, FASES, PODERES, MODOS, criar, passo, lancar, velocidadeBase };
});
