"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../serpente/nucleo.js");

/* sorteio previsível para os testes */
function semente(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test("começa viva, com quatro partes e uma fruta livre", () => {
  const e = S.criar({ aleatorio: semente(1) });
  assert.equal(e.cobra.length, 4);
  assert.ok(e.viva);
  assert.ok(!e.cobra.some(p => p.x === e.comida.x && p.y === e.comida.y));
});

test("não aceita meia-volta nem mais de duas viradas na fila", () => {
  const e = S.criar();
  assert.equal(S.virar(e, "esquerda"), false);
  assert.equal(S.virar(e, "cima"), true);
  assert.equal(S.virar(e, "esquerda"), true);
  assert.equal(S.virar(e, "baixo"), false);
});

test("comer a fruta soma pontos e faz crescer", () => {
  const e = S.criar();
  const cabeca = e.cobra[0];
  e.comida = { x: cabeca.x + 1, y: cabeca.y };
  const r = S.avancar(e);
  assert.ok(r.comeu);
  assert.equal(r.pontos, 10);
  S.avancar(e); S.avancar(e);
  assert.equal(e.cobra.length, 6);
});

test("bater na borda acaba no modo clássico", () => {
  const e = S.criar();
  e.comida = { x: 0, y: 0 };
  let r;
  for (let i = 0; i < 30 && e.viva; i++) r = S.avancar(e);
  assert.ok(r.morreu);
});

test("sem bordas a serpente atravessa para o outro lado", () => {
  const e = S.criar({ modo: "livre" });
  e.comida = { x: 0, y: 0 };
  for (let i = 0; i < 14; i++) S.avancar(e);
  assert.ok(e.viva);
  assert.equal(e.cobra[0].x, 0);
});

test("pode andar para onde a cauda acabou de sair", () => {
  const e = S.criar();
  e.cobra = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }];
  e.direcao = "cima"; e.comida = { x: 0, y: 0 };
  S.virar(e, "esquerda");
  const r = S.avancar(e);
  assert.equal(r.morreu, false);
});

test("labirinto deixa a posição inicial livre de paredes", () => {
  const e = S.criar({ modo: "labirinto" });
  assert.ok(e.cobra.every(p => !e.obstaculos.has(S.chave(p.x, p.y))));
  assert.ok(e.obstaculos.size > 20);
});

test("a velocidade aumenta com o nível e tem um limite", () => {
  const e = S.criar();
  const antes = S.intervalo(e);
  e.comidas = 200;
  assert.ok(S.intervalo(e) < antes);
  assert.equal(S.intervalo(e), 55);
});
