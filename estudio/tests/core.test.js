"use strict";
/* Testes das partes puras: teoria, modelo, geradores e formatos de arquivo. */
const test = require("node:test");
const assert = require("node:assert/strict");
const THEORY = require("../theory.js");
globalThis.THEORY = THEORY;
const MODEL = require("../model.js");
globalThis.MODEL = MODEL;
const GENERATE = require("../generate.js");
const FORMATS = require("../fileformats.js");

test("teoria: escala, prender na escala e acordes diatônicos", () => {
  assert.equal(THEORY.nomeNota(60), "Dó4");
  assert.ok(THEORY.naEscala(64, 0, "maior"));
  assert.ok(!THEORY.naEscala(63, 0, "maior"));
  assert.equal(THEORY.prenderNaEscala(61, 0, "maior"), 60);
  assert.deepEqual(THEORY.acordeDoGrau(0, 0, "maior", 60), [60, 64, 67]);
  assert.deepEqual(THEORY.acordeDoGrau(0, 9, "menor", 48), [57, 60, 64]); // Lá menor
  assert.equal(THEORY.nomeAcorde([57, 60, 64]), "Am");
  assert.equal(THEORY.grau(7, 0, "maior", 60), 72);
});

test("modelo: projeto novo vem vazio (sem dados de exemplo)", () => {
  const p = MODEL.criarProjeto("x");
  assert.equal(p.faixas.length, 0);
  assert.equal(p.arranjo.length, 0);
  assert.equal(p.clipes.length, 0);
  assert.equal(p.padroes.length, 1);
});

test("modelo: normalização descarta lixo e mantém o que presta", () => {
  const f = MODEL.criarFaixa("bateria", { som: "trap/kick" });
  const pd = MODEL.criarPadrao("A", 16);
  pd.celulas[f.id] = [{ i: 0, v: 1 }, { i: 99 }, { i: "x" }, null];
  pd.celulas["faixa-que-nao-existe"] = [{ i: 1 }];
  const p = MODEL.normalizarProjeto({ bpm: 9999, faixas: [f, { tipo: "???" }, null], padroes: [pd], arranjo: [{ padraoId: "nada" }], clipes: [{ faixaId: "x" }] });
  assert.equal(p.bpm, 240);
  assert.equal(p.faixas.length, 2);
  assert.deepEqual(p.padroes[0].celulas[f.id].map(c => c.i), [0]);
  assert.equal(p.padroes[0].celulas["faixa-que-nao-existe"], undefined);
  assert.equal(p.arranjo.length, 0);
  assert.equal(p.clipes.length, 0);
  assert.deepEqual(MODEL.normalizarProjeto(null).faixas, []);
  assert.deepEqual(MODEL.normalizarProjeto("lixo").faixas, []);
});

test("modelo: eventos com swing, repique, mudo e solo", () => {
  const p = MODEL.criarProjeto();
  const a = MODEL.criarFaixa("bateria"), b = MODEL.criarFaixa("bateria");
  p.faixas.push(a, b);
  const pd = p.padroes[0];
  pd.celulas[a.id] = [{ i: 0, v: 1, r: 1, p: 1 }, { i: 1, v: 1, r: 2, p: 1 }];
  pd.celulas[b.id] = [{ i: 4, v: 1, r: 1, p: 1 }];
  let ev = MODEL.eventosDoPadrao(p, pd, 0, 16);
  assert.deepEqual(ev.map(e => e.passo), [0, 1, 1.5, 4]);
  p.swing = 0.5; // passo ímpar atrasa 1/4 de passo; repique se encaixa no que sobra
  ev = MODEL.eventosDoPadrao(p, pd, 0, 16).filter(e => e.faixaId === a.id);
  assert.deepEqual(ev.map(e => e.passo), [0, 1.25, 1.625]);
  p.swing = 0;
  b.mix.solo = true;
  assert.deepEqual(MODEL.eventosDoPadrao(p, pd, 0, 16).map(e => e.faixaId), [b.id]);
  b.mix.solo = false; a.mix.mudo = true;
  assert.deepEqual(MODEL.eventosDoPadrao(p, pd, 0, 16).map(e => e.faixaId), [b.id]);
});

test("modelo: arranjo em várias pistas e duração da música", () => {
  const p = MODEL.criarProjeto();
  const f = MODEL.criarFaixa("bateria"); p.faixas.push(f);
  const pd = p.padroes[0]; pd.celulas[f.id] = [{ i: 0, v: 1, r: 1, p: 1 }];
  p.arranjo.push({ id: "1", padraoId: pd.id, inicio: 0, pista: 0 }, { id: "2", padraoId: pd.id, inicio: 2, pista: 0 }, { id: "3", padraoId: pd.id, inicio: 2, pista: 1 });
  assert.equal(MODEL.duracaoMusica(p), 48);
  assert.deepEqual(MODEL.eventosDaMusica(p, 0, 48).map(e => e.passo), [0, 32, 32]);
  assert.equal(MODEL.primeiroLivre(p, 0, 1), 1);
  assert.equal(MODEL.primeiroLivre(p, 1, 1), 0);
});

test("modelo: dobrar o padrão repete o conteúdo; ciclos de edição", () => {
  const pd = MODEL.criarPadrao("A", 16);
  pd.celulas.f = [{ i: 0, v: 1, r: 1, p: 1 }];
  pd.notas.g = [{ i: 4, d: 2, n: 60, v: 1 }];
  MODEL.mudarTamanho(pd, 32);
  assert.deepEqual(pd.celulas.f.map(c => c.i), [0, 16]);
  assert.deepEqual(pd.notas.g.map(n => n.i), [4, 20]);
  MODEL.mudarTamanho(pd, 16);
  assert.deepEqual(pd.celulas.f.map(c => c.i), [0]);
  assert.equal(MODEL.proximoDoCiclo(MODEL.CICLO_FORCA, 1), 0.7);
  assert.equal(MODEL.proximoDoCiclo(MODEL.CICLO_REPIQUE, 4), 1);
  assert.ok(MODEL.alternarCelula(pd, "f", 3));
  assert.ok(!MODEL.alternarCelula(pd, "f", 3));
});

test("gerador: cada estilo gera bateria, baixo e acordes reproduzíveis pela semente", () => {
  for (const id of Object.keys(GENERATE.ESTILOS)) {
    const um = MODEL.criarProjeto(), dois = MODEL.criarProjeto();
    GENERATE.aplicarEstilo(um, id, { semente: 123 });
    GENERATE.aplicarEstilo(dois, id, { semente: 123 });
    const pd = MODEL.padraoAtual(um);
    assert.ok(um.faixas.length >= 4, id + ": faixas");
    assert.ok(Object.values(pd.celulas).some(l => l.length), id + ": batida");
    const baixo = um.faixas.find(f => f.papel === "baixo");
    assert.ok(pd.notas[baixo.id].length > 0, id + ": baixo");
    for (const n of pd.notas[baixo.id]) assert.ok(n.i + n.d <= pd.passos, id + ": nota cabe no padrão");
    const semIds = p => JSON.stringify(MODEL.padraoAtual(p).celulas[p.faixas[0].id]);
    assert.equal(semIds(um), semIds(dois), id + ": mesma semente, mesma batida");
    assert.equal(um.bpm, dois.bpm);
    assert.ok(um.bpm >= GENERATE.ESTILOS[id].bpm[0] && um.bpm <= GENERATE.ESTILOS[id].bpm[1]);
  }
});

test("gerador: reaproveita as faixas do mesmo papel em vez de duplicar", () => {
  const p = MODEL.criarProjeto();
  for (let s = 1; s <= 6; s++) GENERATE.aplicarEstilo(p, "trap", { semente: s });
  const papeis = p.faixas.map(f => f.papel);
  assert.equal(new Set(papeis).size, papeis.length, "um papel, uma faixa");
});

test("gerador: melodia fica na escala e não se sobrepõe", () => {
  const p = MODEL.criarProjeto(); p.tonica = 9; p.escala = "menor";
  const notas = GENERATE.notasDeMelodia(p, [0, 5, 2, 6], 32, 0.5, GENERATE.rng(5));
  for (const n of notas) assert.ok(THEORY.naEscala(n.n, 9, "pentaMenor"), "na pentatônica");
  for (let k = 0; k + 1 < notas.length; k++) assert.ok(notas[k].i + notas[k].d <= notas[k + 1].i + 1e-9, "sem sobreposição");
});

test("WAV: grava e lê de volta (16 e 24 bits)", () => {
  const n = 1000, l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = Math.sin(i / 10) * 0.8; r[i] = -l[i]; }
  for (const bits of [16, 24]) {
    const w = FORMATS.wavDecode(FORMATS.wavEncode([l, r], 44100, bits));
    assert.equal(w.taxa, 44100);
    assert.equal(w.canais.length, 2);
    assert.equal(w.canais[0].length, n);
    for (let i = 0; i < n; i += 97) assert.ok(Math.abs(w.canais[0][i] - l[i]) < (bits === 16 ? 2e-4 : 1e-5));
  }
});

test("MIDI: notas e andamento vão e voltam iguais", () => {
  const pistas = [
    { nome: "Baixo", canal: 0, notas: [{ passo: 0, dur: 2, nota: 36, vel: 1 }, { passo: 4.5, dur: 0.5, nota: 43, vel: 0.5 }] },
    { nome: "Bateria", canal: 9, notas: [{ passo: 0, dur: 1, nota: 36, vel: 1 }, { passo: 8, dur: 1, nota: 38, vel: 0.8 }] },
  ];
  const m = FORMATS.midiDecode(FORMATS.midiEncode({ bpm: 93, pistas }));
  assert.equal(m.bpm, 93);
  assert.equal(m.pistas.length, 2);
  assert.equal(m.pistas[0].nome, "Baixo");
  assert.deepEqual(m.pistas[0].notas.map(n => [n.passo, n.dur, n.nota]), [[0, 2, 36], [4.5, 0.5, 43]]);
  assert.ok(m.pistas[1].bateria);
  assert.ok(Math.abs(m.pistas[0].notas[1].vel - 0.5) < 0.01);
});

test("ZIP: grava e lê de volta, com nomes acentuados", () => {
  const arquivos = [{ nome: "projeto.json", dados: FORMATS.utf8('{"a":1}') }, { nome: "sons/ação.wav", dados: new Uint8Array([1, 2, 3, 250]) }];
  const z = FORMATS.zipEncode(arquivos);
  const volta = FORMATS.zipDecode(z);
  assert.deepEqual(volta.map(a => a.nome), ["projeto.json", "sons/ação.wav"]);
  assert.deepEqual([...volta[1].dados], [1, 2, 3, 250]);
  assert.equal(FORMATS.crc32(FORMATS.utf8("123456789")), 0xcbf43926);
});


test("modelo: efeitos novos são preservados e projetos antigos começam sem efeito", () => {
  const f = MODEL.criarFaixa("bateria");
  const p = MODEL.criarProjeto(); p.faixas.push(f);
  delete f.mix.chorus; delete f.mix.bitcrusher; delete f.mix.pingpong;
  let mix = MODEL.normalizarProjeto(p).faixas[0].mix;
  assert.equal(mix.chorus, 0); assert.equal(mix.bitcrusher, 0); assert.equal(mix.pingpong, 0);
  f.mix.chorus = 0.7; f.mix.bitcrusher = 2; f.mix.pingpong = 0.4;
  mix = MODEL.normalizarProjeto(p).faixas[0].mix;
  assert.equal(mix.chorus, 0.7); assert.equal(mix.bitcrusher, 1); assert.equal(mix.pingpong, 0.4);
});
