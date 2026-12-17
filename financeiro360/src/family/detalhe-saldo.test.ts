import test from "node:test";
import assert from "node:assert/strict";
import { caminhoLinha, parteEntradas, serieSaldo } from "./detalhe-saldo.ts";

const linha = (date: string, after: number | null) => ({ entry: { date }, after });

test("a série vem em ordem de data e fica com o último saldo do dia", () => {
  // o extrato entrega do mais novo para o mais antigo
  const s = serieSaldo([linha("2026-12-10", 700), linha("2026-12-05", 900), linha("2026-12-05", 1000), linha("2026-12-02", 1200), linha("2026-12-01", null)]);
  assert.deepEqual(s, [{ date: "2026-12-02", cents: 1200 }, { date: "2026-12-05", cents: 900 }, { date: "2026-12-10", cents: 700 }]);
});

test("sem pontos suficientes não há linha", () => {
  assert.equal(caminhoLinha([], 300, 100), null);
  assert.equal(caminhoLinha([{ date: "2026-12-01", cents: 5 }], 300, 100), null);
});

test("a linha respeita a margem e inverte o eixo vertical", () => {
  const l = caminhoLinha([{ date: "a", cents: 100 }, { date: "b", cents: 300 }, { date: "c", cents: 200 }], 300, 100, 10)!;
  assert.equal(l.x[0], 10); assert.equal(l.x.at(-1), 290);
  assert.equal(l.y[1], 10); // maior valor fica no topo
  assert.equal(l.y[0], 90); // menor valor fica embaixo
  assert.match(l.d, /^M10\.0,90\.0 C/);
  assert.match(l.area, /Z$/);
});

test("valores iguais não dividem por zero", () => {
  const l = caminhoLinha([{ date: "a", cents: 50 }, { date: "b", cents: 50 }], 200, 80)!;
  assert.equal(Number.isFinite(l.y[0]), true);
});

test("parte de entradas", () => {
  assert.equal(parteEntradas(0, 0), 0);
  assert.equal(parteEntradas(300, 100), 75);
  assert.equal(parteEntradas(0, 500), 0);
});
