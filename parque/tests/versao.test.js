'use strict';
/* O celular só pega a versão nova se as três versões andarem juntas (veja o README). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { raiz } = require('./carregar');

const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const sw = ler('sw.js');
const html = ler('index.html');
const versaoSw = sw.match(/const VERSION = "([^"]+)"/)[1];
const versaoApp = ler('store.js').match(/const APP_VERSION = "([^"]+)"/)[1];

test('APP_VERSION, VERSION do sw.js e ?v= do index.html são iguais', () => {
  assert.equal(versaoApp, versaoSw);
  const vs = [...html.matchAll(/\?v=([0-9.]+)/g)].map((m) => m[1]);
  assert.ok(vs.length > 10);
  assert.deepEqual([...new Set(vs)], [versaoSw]);
});

test('todo arquivo do cache offline existe e todo script da página está no cache', () => {
  const lista = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/["`]\.\/([^"`?]*)/g)].map((m) => m[1]);
  for (const f of lista) {
    if (f === '') continue;
    assert.ok(fs.existsSync(path.join(raiz, f)), `${f} está no cache mas não existe`);
  }
  const usados = [...html.matchAll(/(?:src|href)="([^":?#]+)\?v=/g)].map((m) => m[1]);
  for (const f of usados) assert.ok(lista.includes(f), `${f} é usado na página mas não está no cache offline`);
});
