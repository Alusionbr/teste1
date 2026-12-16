'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar');

const pegar = carregar(['park-data.js', 'geo.js', 'route.js'], { Float32Array, Int32Array, Uint8Array, Set });
const GEO = pegar('GEO');
const ROUTE = pegar('ROUTE');
const pois = pegar('PARK_DATA').pois;

function pares() {
  const lista = [];
  for (let i = 0; i < pois.length; i += 3) for (let j = i + 1; j < pois.length; j += 4) lista.push([pois[i], pois[j]]);
  return lista;
}

test('perto demais vira linha reta', () => {
  const r = ROUTE.plan({ x: 0, y: 0 }, { x: 10, y: 5 });
  assert.equal(r.kind, 'reta');
  assert.equal(r.points.length, 2);
});

test('rotas entre atrações: começam e terminam no lugar certo e não dão volta absurda', () => {
  for (const [a, b] of pares()) {
    const r = ROUTE.plan(a, b);
    const reta = GEO.dist(a, b);
    assert.ok(['caminho', 'estimada', 'reta'].includes(r.kind), `tipo de rota ${r.kind}`);
    assert.ok(r.points[0].x === a.x && r.points[0].y === a.y, `${a.name}: rota sai do ponto de partida`);
    assert.ok(r.points[r.points.length - 1].x === b.x && r.points[r.points.length - 1].y === b.y, `${b.name}: rota chega no destino`);
    assert.ok(r.length >= reta - 1e-6, 'rota não é menor que a reta');
    assert.ok(r.length <= reta * 3 + 1e-6, `${a.name} → ${b.name}: rota mais de 3× a reta`);
  }
});

test('rota não atravessa prédio nem lago fora da área liberada na saída e na chegada', () => {
  for (const [a, b] of pares()) {
    const r = ROUTE.plan(a, b);
    if (r.straight) continue;
    for (let k = 1; k < r.points.length - 1; k++) {
      const p = r.points[k];
      /* a saída e a chegada podem abrir um corredor de até ~90 m quando o ponto fica dentro de um prédio grande */
      if (GEO.dist(p, a) <= 90 || GEO.dist(p, b) <= 90) continue;
      assert.notEqual(ROUTE.custoEm(p.x, p.y), 0, `${a.name} → ${b.name}: ponto dentro de área bloqueada`);
    }
  }
});

test('nenhuma rota trava o celular (a de Estação até Ferrovia levava minutos)', () => {
  const inicio = Date.now();
  let pior = 0;
  for (const [a, b] of pares()) {
    const t = Date.now();
    ROUTE.plan(a, b);
    pior = Math.max(pior, Date.now() - t);
  }
  const estacao = pois.find((p) => p.name === 'Estação João Alves de Queiroz');
  const ferrovia = pois.find((p) => p.name === 'Ferrovia DinoMagic');
  if (estacao && ferrovia) {
    const t = Date.now();
    ROUTE.plan(estacao, ferrovia);
    pior = Math.max(pior, Date.now() - t);
  }
  assert.ok(pior < 1500, `rota mais lenta levou ${pior} ms`);
  assert.ok(Date.now() - inicio < 20000, 'conjunto de rotas levou tempo demais');
});

test('progresso, próximo alvo e próxima curva seguem a rota', () => {
  const [a, b] = pares().find(([x, y]) => !ROUTE.plan(x, y).straight && ROUTE.plan(x, y).points.length > 3);
  const r = ROUTE.plan(a, b);
  const inicio = ROUTE.progresso(r, a);
  assert.equal(inicio.seg, 1, 'começa no primeiro trecho');
  assert.ok(inicio.foraDaRota < 1e-6, 'no começo está sobre a rota');
  assert.ok(Math.abs(inicio.resta - r.length) < 1, 'falta a rota inteira');
  const fim = ROUTE.progresso(r, b);
  assert.ok(fim.resta < 1, 'no destino não falta nada');
  const alvo = ROUTE.nextTarget(r, a);
  assert.ok(GEO.dist(a, alvo) > 12, 'a seta aponta para um ponto à frente');
  const curva = ROUTE.nextTurn(r, a);
  if (curva) {
    assert.ok(['direita', 'esquerda'].includes(curva.dir));
    assert.ok(curva.angulo >= 30);
  }
});

test('caminho aprendido por visitantes baixa o custo da grade', () => {
  const a = pois[0];
  const linha = [[{ x: a.x + 40, y: a.y + 40 }, { x: a.x + 100, y: a.y + 40 }]];
  const antes = ROUTE.custoEm(a.x + 70, a.y + 40);
  ROUTE.setTrilhas(linha);
  const depois = ROUTE.custoEm(a.x + 70, a.y + 40);
  ROUTE.setTrilhas([]);
  assert.ok(depois <= 0.5 + 1e-6, `custo na trilha virou ${depois}`);
  assert.ok(antes === 0 || antes >= depois);
});
