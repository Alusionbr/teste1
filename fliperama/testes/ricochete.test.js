"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../ricochete/nucleo.js");

test("todas as fases têm tijolos quebráveis e linhas de 10 casas", () => {
  R.FASES.forEach(f => {
    f.mapa.forEach(l => assert.equal(l.length, 10, f.nome));
    assert.ok(f.mapa.join("").replace(/[.#]/g, "").length > 0, f.nome);
  });
});

test("a bola começa presa e sai para cima ao lançar", () => {
  const e = R.criar({ aleatorio: () => 0.5 });
  assert.ok(e.bolas[0].presa);
  assert.ok(R.lancar(e));
  assert.ok(e.bolas[0].vy < 0);
});

test("a raquete segue o dedo sem sair da tela", () => {
  const e = R.criar();
  R.passo(e, 0.016, { alvoX: -100 });
  assert.ok(e.raquete.x >= e.raquete.w / 2);
  R.passo(e, 0.016, { alvoX: 9999 });
  assert.ok(e.raquete.x <= R.L - e.raquete.w / 2);
});

test("perder a bola tira uma vida e a última vida encerra", () => {
  const e = R.criar({ modo: "umavida" });
  R.lancar(e);
  e.bolas[0].x = 10; e.bolas[0].y = R.A + 50; e.bolas[0].vy = 300;
  const ev = R.passo(e, 0.016, {});
  assert.ok(ev.some(x => x.tipo === "perdeu"));
  assert.ok(ev.some(x => x.tipo === "fim"));
  assert.ok(e.acabou);
});

test("uma partida simulada quebra tijolos e nunca deixa a bola atravessar", () => {
  let s = 7; const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const e = R.criar({ aleatorio: rand });
  R.lancar(e);
  let quebrou = 0;
  for (let i = 0; i < 60 * 120 && !e.acabou; i++) {
    /* raquete boa: segue a bola mais baixa, rebatendo um pouco fora do centro como um jogador */
    const alvo = e.bolas.reduce((a, b) => (b.y > a.y ? b : a), e.bolas[0]);
    const ev = R.passo(e, 1 / 60, { alvoX: alvo ? alvo.x + Math.sin(i / 37) * 22 : null });
    quebrou += ev.filter(x => x.tipo === "quebrou").length;
    if (e.bolas.some(b => b.presa)) R.lancar(e);
    e.bolas.forEach(b => { assert.ok(b.x >= 0 && b.x <= R.L, "bola fora pelos lados"); assert.ok(b.y >= 0, "bola fora por cima"); });
  }
  assert.ok(quebrou > 10, "quebrou " + quebrou);
});

test("limpar a fase dá bônus e monta a próxima", () => {
  const e = R.criar();
  e.tijolos = e.tijolos.filter(t => t.vida === Infinity);
  const ev = R.passo(e, 0.016, {});
  const fase = ev.find(x => x.tipo === "fase");
  assert.ok(fase);
  assert.equal(e.fase, 1);
  assert.ok(e.tijolos.length > 0);
});
