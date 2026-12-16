"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../cristais/nucleo.js");

function vazio() { return Array.from({ length: C.LINHAS }, () => Array(C.COLUNAS).fill(null)); }
function semente(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test("a peça nasce acima do poço e desce até travar", () => {
  const e = C.criar({ aleatorio: semente(2) });
  assert.ok(e.peca.y < 0);
  let r; let n = 0;
  while ((r = C.descer(e)) === "desceu") n++;
  assert.equal(r, "travou");
  assert.equal(n, C.LINHAS);
});

test("girar troca a ordem dos três cristais", () => {
  const e = C.criar();
  e.peca.gemas = [0, 1, 2];
  C.girar(e);
  assert.deepEqual(e.peca.gemas, [2, 0, 1]);
});

test("não sai pelas paredes", () => {
  const e = C.criar();
  for (let i = 0; i < 10; i++) C.mover(e, -1);
  assert.equal(e.peca.x, 0);
  for (let i = 0; i < 10; i++) C.mover(e, 1);
  assert.equal(e.peca.x, C.COLUNAS - 1);
});

test("três iguais na horizontal, vertical e diagonal são encontrados", () => {
  const e = C.criar();
  e.grade = vazio();
  e.grade[12][0] = e.grade[12][1] = e.grade[12][2] = 3;
  assert.equal(C.encontrar(e).size, 3);
  e.grade = vazio();
  e.grade[12][5] = e.grade[11][5] = e.grade[10][5] = 1;
  assert.equal(C.encontrar(e).size, 3);
  e.grade = vazio();
  e.grade[12][0] = e.grade[11][1] = e.grade[10][2] = 4;
  assert.equal(C.encontrar(e).size, 3);
  e.grade = vazio();
  e.grade[12][0] = e.grade[12][1] = 4;
  assert.equal(C.encontrar(e).size, 0);
});

test("cadeia: o que cai depois de uma limpeza pode limpar de novo e vale mais", () => {
  const e = C.criar();
  e.grade = vazio();
  /* coluna 0: 2 em cima de 1,1,1 ; colunas 1 e 2 já têm um 2 na altura em que ele vai cair */
  e.grade[9][0] = 2; e.grade[10][0] = 1; e.grade[11][0] = 1; e.grade[12][0] = 1;
  e.grade[12][1] = 2; e.grade[12][2] = 2;
  e.peca = null;
  const r1 = C.resolverPasso(e);
  assert.equal(r1.cadeia, 1);
  const r2 = C.resolverPasso(e);
  assert.equal(r2.cadeia, 2);
  assert.ok(r2.ganho > r1.ganho / 3 * 2);
  assert.equal(C.resolverPasso(e), null);
  assert.ok(e.peca, "a próxima peça nasceu");
});

test("o coringa apaga todos os cristais da cor em que pousou", () => {
  const e = C.criar();
  e.grade = vazio();
  e.grade[12][0] = 5; e.grade[12][3] = 5; e.grade[11][4] = 5; e.grade[12][4] = 2;
  e.grade[11][0] = C.CORINGA;
  e.peca = null;
  const r = C.resolverPasso(e);
  assert.ok(r.coringa);
  assert.equal(r.removidas.length, 4);
  assert.equal(e.grade[12][4], 2);
});

test("travar acima do topo encerra a partida", () => {
  const e = C.criar();
  for (let y = 0; y < C.LINHAS; y++) e.grade[y][2] = (y % 2) ? 0 : 1;
  e.peca = { x: 2, y: -3, gemas: [3, 4, 5] };
  C.descer(e);
  assert.ok(e.acabou);
});

test("o modo turbo começa mais rápido", () => {
  assert.ok(C.intervalo(C.criar({ modo: "turbo" })) < C.intervalo(C.criar()));
});
