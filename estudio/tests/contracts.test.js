"use strict";
/*
 * Contratos do projeto: versão única, casco offline completo, nada de
 * recurso externo e biblioteca de sons consistente.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..");
const ler = f => fs.readFileSync(path.join(dir, f), "utf8");

test("versão igual em core.js, sw.js e index.html", () => {
  const v = ler("core.js").match(/APP_VERSION = "([^"]+)"/)[1];
  assert.equal(ler("sw.js").match(/const VERSION = "([^"]+)"/)[1], v);
  const html = ler("index.html");
  assert.equal(html.match(/data-version="([^"]+)"/)[1], v);
  for (const m of html.matchAll(/\?v=([\d.]+)/g)) assert.equal(m[1], v, "todos os ?v= iguais");
});

test("todo script da página está no casco do service worker e existe", () => {
  const html = ler("index.html"), sw = ler("sw.js");
  const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  assert.ok(scripts.length > 10);
  for (const s of scripts) {
    assert.ok(sw.includes(`"./${s}"`), `${s} no SHELL do sw.js`);
    assert.ok(fs.existsSync(path.join(dir, s)), `${s} existe`);
  }
  for (const m of sw.matchAll(/"\.\/([^"]+)"/g)) if (m[1]) assert.ok(fs.existsSync(path.join(dir, m[1])), `${m[1]} do SHELL existe`);
});

test("nenhum recurso de outra origem na página nem script de terceiro", () => {
  const html = ler("index.html"), css = ler("styles.css");
  assert.ok(!/(src|href)="https?:/.test(html), "sem src/href externo");
  assert.ok(!/@import|url\(https?:/.test(css), "CSS sem fonte ou imagem externa");
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".js"))) {
    const s = ler(f);
    assert.ok(!/fetch\(\s*["'`]https?:/.test(s), `${f}: sem fetch externo`);
    assert.ok(!/import\s.*from\s/.test(s), `${f}: sem módulos de terceiros`);
  }
});

test("catálogo de sons aponta para arquivos existentes e ids únicos", () => {
  const cat = JSON.parse(ler("sons/sons.json"));
  const ids = new Set();
  for (const p of cat.pacotes) for (const s of p.sons) {
    assert.ok(!ids.has(s.id), "id único " + s.id); ids.add(s.id);
    assert.ok(fs.existsSync(path.join(dir, "sons", s.arquivo)), s.arquivo);
    if (s.tipo === "nota") assert.ok(Number.isInteger(s.raiz), s.id + " tem raiz");
  }
  assert.ok(ids.size >= 60);
});

test("sons usados pelos estilos do gerador e pela importação de MIDI existem", () => {
  globalThis.THEORY = require("../theory.js"); globalThis.MODEL = require("../model.js");
  const G = require("../generate.js");
  const cat = JSON.parse(ler("sons/sons.json"));
  const ids = new Set(cat.pacotes.flatMap(p => p.sons.map(s => s.id)));
  for (const [nome, e] of Object.entries(G.ESTILOS)) {
    for (const som of Object.values(e.kit)) assert.ok(ids.has(som), `${nome}: ${som}`);
    for (const parte of [e.baixo, e.acordes, e.melodia]) if (parte && (parte.som || parte.sampler)) assert.ok(ids.has(parte.som || parte.sampler), `${nome}: ${parte.som || parte.sampler}`);
  }
  const mime = id => /^(audio|application|image|text)\//.test(id);
  for (const m of ler("ui-projeto.js").matchAll(/"([a-z]+\/[a-z0-9-]+)"/g)) if (!mime(m[1])) assert.ok(ids.has(m[1]), "ui-projeto: " + m[1]);
  for (const m of ler("ui-base.js").matchAll(/"([a-z]+\/[a-z0-9-]+)"/g)) if (!mime(m[1])) assert.ok(ids.has(m[1]), "ui-base: " + m[1]);
});

test("presets usados pelos estilos existem no synth", () => {
  const src = ler("instruments.js");
  const G = require("../generate.js");
  for (const e of Object.values(G.ESTILOS)) for (const parte of [e.baixo, e.acordes, e.melodia]) if (parte && parte.preset) assert.ok(src.includes(`"${parte.preset}": P(`), parte.preset);
});


test("amostras acústicas têm arquivos e raízes válidas", () => {
  const cat = JSON.parse(ler("sons/sons.json"));
  for (const som of cat.pacotes.find(p => p.id === "reais").sons) {
    assert.ok(som.amostras.length > 1);
    for (const a of som.amostras) {
      assert.ok(Number.isInteger(a.raiz));
      const wav = fs.readFileSync(path.join(dir, "sons", a.arquivo));
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.readUInt16LE(22), 1);
      assert.equal(wav.readUInt32LE(24), 44100);
    }
  }
});
