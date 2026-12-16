'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar');

const pegar = carregar(['park-data.js', 'geo.js']);
const GEO = pegar('GEO');
const PARK = pegar('PARK_DATA');
const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: esperado ${b}, veio ${a}`);

test('GPS → mapa → GPS volta ao mesmo ponto', () => {
  for (const [lat, lon] of [[-26.8017283, -48.6181597], [-26.80, -48.62], [-26.805, -48.61]]) {
    const p = GEO.toXY(lat, lon);
    const volta = GEO.toLatLon(p.x, p.y);
    perto(volta.lat, lat, 1e-9, 'latitude');
    perto(volta.lon, lon, 1e-9, 'longitude');
  }
});

test('a origem do mapa fica no ponto (0, 0) e o norte é y negativo', () => {
  const o = GEO.toXY(PARK.origin.lat, PARK.origin.lon);
  perto(o.x, 0, 1e-9, 'x da origem');
  perto(o.y, 0, 1e-9, 'y da origem');
  const norte = GEO.toXY(PARK.origin.lat + 0.001, PARK.origin.lon);
  assert.ok(norte.y < 0, 'andar para o norte diminui y');
  perto(norte.y, -111.32, 0.01, '0,001 grau de latitude ≈ 111 m');
});

test('direção em graus e nome na bússola', () => {
  const a = { x: 0, y: 0 };
  perto(GEO.bearing(a, { x: 0, y: -10 }), 0, 1e-9, 'norte');
  perto(GEO.bearing(a, { x: 10, y: 0 }), 90, 1e-9, 'leste');
  perto(GEO.bearing(a, { x: 0, y: 10 }), 180, 1e-9, 'sul');
  perto(GEO.bearing(a, { x: -10, y: 0 }), 270, 1e-9, 'oeste');
  assert.equal(GEO.compassName(0), 'N');
  assert.equal(GEO.compassName(90), 'L');
  assert.equal(GEO.compassName(225), 'SO');
  assert.equal(GEO.compassName(350), 'N');
});

test('distância e tempo a pé', () => {
  assert.equal(GEO.dist({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.equal(GEO.walkMinutes(0), 1, 'nunca mostra 0 minuto');
  assert.equal(GEO.walkMinutes(650), 10);
  assert.equal(GEO.fmtDist(123), '125 m');
  assert.equal(GEO.fmtDist(1530), '1,5 km');
});

test('todas as atrações do mapa ficam dentro do contorno do parque', () => {
  assert.ok(PARK.pois.length > 20);
  const fora = PARK.pois.filter((p) => !GEO.insidePark(p)).map((p) => p.name);
  assert.equal(JSON.stringify(fora), '[]', `fora do contorno: ${fora}`);
  assert.equal(GEO.insidePark({ x: PARK.box.maxX + 500, y: 0 }), false);
});
