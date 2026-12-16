"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../encaixe/nucleo.js");

function semente(n) { let s = n; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const ponto = { nome: "1", casas: [[0, 0]], largura: 1, altura: 1, cor: 0 };
const barra = { nome: "8", casas: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]], largura: 8, altura: 1, cor: 1 };

test("todas as peças cabem na grade e têm casas sem repetição", () => {
  E.DESENHOS.forEach(d => {
    const k = d.casas.map(c => c.join(","));
    assert.equal(new Set(k).size, k.length, d.nome);
    d.casas.forEach(([x, y]) => assert.ok(x >= 0 && y >= 0 && x < 5 && y < 5, d.nome));
  });
});

test("começa com três peças na bandeja", () => {
  const e = E.criar({ aleatorio: semente(3) });
  assert.equal(e.oferta.filter(Boolean).length, 3);
});

test("completar uma linha limpa a linha e soma pontos", () => {
  const e = E.criar();
  for (let x = 0; x < 7; x++) e.grade[0][x] = 2;
  e.oferta = [ponto, null, null];
  const r = E.colocar(e, 0, 7, 0);
  assert.ok(r.ok);
  assert.deepEqual(r.linhas, [0]);
  assert.ok(e.grade[0].every(c => c === null));
  assert.equal(r.pontos, 1 + 10 + 300);
});

test("linha e coluna juntas contam duas", () => {
  const e = E.criar();
  for (let x = 0; x < 7; x++) e.grade[3][x] = 2;
  for (let y = 0; y < 8; y++) if (y !== 3) e.grade[y][7] = 2;
  e.oferta = [ponto, null, null];
  const r = E.colocar(e, 0, 7, 3);
  assert.equal(r.linhas.length + r.colunas.length, 2);
});

test("não deixa colocar por cima de outra peça nem fora da grade", () => {
  const e = E.criar();
  e.grade[2][2] = 0;
  e.oferta = [ponto, barra, null];
  assert.equal(E.colocar(e, 0, 2, 2).ok, false);
  assert.equal(E.colocar(e, 1, 1, 0).ok, false);
});

test("acaba quando nenhuma peça da bandeja cabe", () => {
  const e = E.criar();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) e.grade[y][x] = (x + y) % 2 ? 1 : null;
  e.grade[0][0] = null;
  e.oferta = [ponto, barra, null];
  const r = E.colocar(e, 0, 0, 0);
  assert.ok(r.ok);
  assert.ok(r.acabou);
});

test("modo relógio ganha tempo ao limpar e acaba no zero", () => {
  const e = E.criar({ modo: "relogio" });
  for (let x = 0; x < 7; x++) e.grade[0][x] = 2;
  e.oferta = [ponto, null, null];
  E.colocar(e, 0, 7, 0);
  assert.equal(e.tempo, 124);
  assert.equal(E.correrTempo(e, 200), true);
  assert.ok(e.acabou);
});

test("partidas aleatórias sempre terminam e nunca deixam casas inválidas", () => {
  for (let n = 1; n <= 20; n++) {
    const e = E.criar({ aleatorio: semente(n) });
    let jogadas = 0;
    while (!e.acabou && jogadas < 500) {
      let feito = false;
      for (let v = 0; v < 3 && !feito; v++) {
        const p = e.oferta[v];
        if (!p) continue;
        for (let y = 0; y < 8 && !feito; y++) for (let x = 0; x < 8 && !feito; x++) if (E.cabe(e, p, x, y)) { feito = E.colocar(e, v, x, y).ok; }
      }
      assert.ok(feito || e.acabou);
      jogadas++;
    }
    assert.ok(e.acabou || jogadas === 500);
    e.grade.forEach(l => l.forEach(c => assert.ok(c === null || (c >= 0 && c < E.CORES))));
  }
});
