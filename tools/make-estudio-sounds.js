/*
 * make-estudio-sounds.js — gera a biblioteca de sons do Pulso Estúdio.
 *
 * Os 65 sons originais são sintetizados aqui, do zero (osciladores, ruído, filtros e
 * envelopes). Nenhum trecho desses sons foi copiado de outro pacote, então a
 * biblioteca sintetizada é obra própria do projeto e pode ser usada em músicas
 * comerciais sem crédito nem pagamento (ver estudio/sons/LICENCA.md).
 *
 * Saída: estudio/sons/<pacote>/<arquivo>.wav (PCM 16 bits, mono, 44,1 kHz)
 *        estudio/sons/sons.json (catálogo lido pelo app)
 *
 * Uso: node tools/make-estudio-sounds.js
 * O resultado é determinístico (ruído com semente fixa): rodar de novo gera
 * os mesmos arquivos, e o git só mostra diferença quando um som muda.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SR = 44100;
const OUT = path.join(__dirname, '..', 'estudio', 'sons');

// ---------- utilidades de síntese ----------
let semente = 12345;
function ruido() { // gerador congruente: determinístico
  semente = (semente * 1664525 + 1013904223) >>> 0;
  return semente / 2147483648 - 1;
}
function buf(seg) { return new Float32Array(Math.round(seg * SR)); }
function expEnv(t, tau) { return Math.exp(-t / tau); }
function biquad(tipo, freq, q = 0.707, ganhoDb = 0) {
  const w = 2 * Math.PI * freq / SR, cos = Math.cos(w), sin = Math.sin(w), a = sin / (2 * q);
  const A = Math.pow(10, ganhoDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (tipo === 'lp') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; a0 = 1 + a; a1 = -2 * cos; a2 = 1 - a; }
  else if (tipo === 'hp') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; a0 = 1 + a; a1 = -2 * cos; a2 = 1 - a; }
  else if (tipo === 'bp') { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * cos; a2 = 1 - a; }
  else { b0 = 1 + a * A; b1 = -2 * cos; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * cos; a2 = 1 - a / A; } // pico
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  };
}
function filtrar(b, ...filtros) { for (const f of filtros) for (let i = 0; i < b.length; i++) b[i] = f(b[i]); return b; }
function saturar(b, drive) { const k = Math.tanh(drive); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * drive) / k; return b; }
function somar(destino, origem, ganho = 1, inicio = 0) {
  for (let i = 0; i < origem.length && i + inicio < destino.length; i++) destino[i + inicio] += origem[i] * ganho;
  return destino;
}
function normalizar(b, pico = 0.89) {
  let m = 0; for (const v of b) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= pico / m;
  return b;
}
function fades(b, entradaMs = 0.6, saidaMs = 8) {
  const fi = Math.round(entradaMs / 1000 * SR), fo = Math.round(saidaMs / 1000 * SR);
  for (let i = 0; i < fi && i < b.length; i++) b[i] *= i / fi;
  for (let i = 0; i < fo && i < b.length; i++) b[b.length - 1 - i] *= i / fo;
  return b;
}
function aparar(b, limiar = 0.0004) { // corta a cauda em silêncio
  let fim = b.length; while (fim > 1 && Math.abs(b[fim - 1]) < limiar) fim--;
  return b.slice(0, Math.min(b.length, fim + 64));
}
// Oscilador com frequência variável no tempo: f(t) em Hz.
function osc(seg, f, forma = 'sin', fase0 = 0) {
  const b = buf(seg); let fase = fase0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR; fase += f(t) / SR; const p = fase % 1;
    b[i] = forma === 'sin' ? Math.sin(2 * Math.PI * p)
      : forma === 'tri' ? 1 - 4 * Math.abs(p - 0.5)
      : forma === 'saw' ? 2 * p - 1
      : (p < 0.5 ? 1 : -1);
  }
  return b;
}
function env(b, fn) { for (let i = 0; i < b.length; i++) b[i] *= fn(i / SR); return b; }
function ruidoBuf(seg) { const b = buf(seg); for (let i = 0; i < b.length; i++) b[i] = ruido(); return b; }
const nota = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- instrumentos de bateria ----------
function kick({ seg = 0.5, f0 = 160, f1 = 48, queda = 0.045, decay = 0.28, click = 0.5, drive = 1.6, ruidoClick = 0.2 }) {
  const corpo = env(osc(seg, t => f1 + (f0 - f1) * Math.exp(-t / queda)), t => expEnv(t, decay));
  const clk = env(ruidoBuf(0.012), t => expEnv(t, 0.002));
  filtrar(clk, biquad('hp', 1500));
  const tick = env(osc(0.006, () => 3200), t => expEnv(t, 0.0015));
  somar(corpo, clk, ruidoClick); somar(corpo, tick, click * 0.6);
  return saturar(corpo, drive);
}
function k808({ seg = 2.2, f0 = 120, f1 = 43.65, decay = 0.9, drive = 1.4 }) {
  const b = env(osc(seg, t => f1 + (f0 - f1) * Math.exp(-t / 0.03)), t => expEnv(t, decay) * Math.min(1, t * 400));
  return saturar(b, drive);
}
function snare({ seg = 0.35, tom = 190, decayCorpo = 0.06, decayRuido = 0.16, mixRuido = 0.8, hp = 1200, lp = 9000, drive = 1.2 }) {
  const corpo = env(osc(seg, t => tom + 60 * Math.exp(-t / 0.01), 'tri'), t => expEnv(t, decayCorpo));
  const r = env(ruidoBuf(seg), t => expEnv(t, decayRuido));
  filtrar(r, biquad('hp', hp), biquad('lp', lp));
  somar(corpo, r, mixRuido);
  return saturar(corpo, drive);
}
function clap({ seg = 0.4, decay = 0.13, freq = 1300, q = 1.1, batidas = 4, espaco = 0.009 }) {
  const b = buf(seg);
  for (let k = 0; k < batidas; k++) {
    const final = k === batidas - 1;
    const r = env(ruidoBuf(final ? seg : 0.03), t => expEnv(t, final ? decay : 0.006));
    somar(b, r, final ? 1 : 0.8, Math.round(k * espaco * SR));
  }
  return filtrar(b, biquad('bp', freq, q), biquad('hp', 600));
}
function metalico(seg, decay, base = 400, hp = 7000) { // hats/pratos: 6 quadradas inarmônicas (estilo clássico)
  const razoes = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const b = buf(seg);
  for (const r of razoes) somar(b, osc(seg, () => base * r, 'sq', ruido() * 0.5 + 0.5), 1 / 6);
  somar(b, ruidoBuf(seg), 0.35);
  filtrar(b, biquad('bp', 10000, 0.8), biquad('hp', hp));
  return env(b, t => expEnv(t, decay));
}
function tom({ seg = 0.6, f0 = 180, f1 = 110, decay = 0.22, ruidoMix = 0.1 }) {
  const b = env(osc(seg, t => f1 + (f0 - f1) * Math.exp(-t / 0.06)), t => expEnv(t, decay));
  const r = env(ruidoBuf(0.05), t => expEnv(t, 0.01)); filtrar(r, biquad('bp', 3000));
  return somar(b, r, ruidoMix);
}
function membrana({ seg = 0.5, f = 220, decay = 0.15, harm = 1.5, slap = 0.3 }) { // conga, bongô, atabaque
  const b = env(osc(seg, t => f * (1 + 0.15 * Math.exp(-t / 0.008))), t => expEnv(t, decay));
  somar(b, env(osc(seg, () => f * harm), t => expEnv(t, decay * 0.4)), 0.3);
  const r = env(ruidoBuf(0.03), t => expEnv(t, 0.004)); filtrar(r, biquad('bp', 2500, 0.8));
  return somar(b, r, slap);
}
function sino({ seg = 0.5, freqs = [800, 540], decay = 0.18, forma = 'sq', bp = 2600 }) { // cowbell, agogô
  const b = buf(seg); for (const f of freqs) somar(b, osc(seg, () => f, forma), 0.5);
  filtrar(b, biquad('bp', bp, 1.2));
  return env(b, t => expEnv(t, decay) * (t < 0.005 ? 1.6 : 1));
}
function shaker({ seg = 0.18, ataque = 0.03, decay = 0.05, hp = 5000 }) {
  const b = env(ruidoBuf(seg), t => Math.min(1, t / ataque) * expEnv(Math.max(0, t - ataque), decay));
  return filtrar(b, biquad('hp', hp), biquad('lp', 14000));
}
function pandeiro() { // pele grave + platinelas
  const pele = membrana({ seg: 0.35, f: 190, decay: 0.09, slap: 0.15 });
  const plat = metalico(0.35, 0.09, 520, 6000);
  return somar(pele, plat, 0.9);
}
function apito() { // apito de funk: senoide aguda com trinado
  return env(osc(0.55, t => 2900 * (1 + 0.025 * Math.sin(2 * Math.PI * 28 * t)) * (t < 0.02 ? 0.92 + 4 * t : 1)), t => Math.min(1, t / 0.01) * (t > 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.1) : 1));
}
function cuica(subindo = true) {
  const b = env(osc(0.32, t => subindo ? 380 + 900 * t : 700 - 700 * t, 'saw'), t => Math.sin(Math.PI * Math.min(1, t / 0.32)));
  return filtrar(b, biquad('bp', 900, 3), biquad('pk', 1600, 2, 6));
}
function vinil(seg = 4) { // chiado e estalos de disco, para lo-fi
  const b = buf(seg);
  for (let i = 0; i < b.length; i++) b[i] = ruido() * 0.05;
  filtrar(b, biquad('bp', 3500, 0.5));
  for (let k = 0; k < seg * 9; k++) {
    const p = Math.floor((ruido() * 0.5 + 0.5) * (b.length - 200));
    const amp = 0.25 + 0.7 * Math.abs(ruido());
    for (let j = 0; j < 40; j++) b[p + j] += amp * ruido() * Math.exp(-j / 6);
  }
  return b;
}
function riser(seg = 4, sobe = true) {
  const b = ruidoBuf(seg); const out = buf(seg);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) { // passa-banda varrendo
    const t = i / SR / seg, f = sobe ? 300 * Math.pow(40, t) : 12000 * Math.pow(1 / 40, t);
    const w = 2 * Math.PI * f / SR, a = Math.sin(w) / 4, c = Math.cos(w);
    const y = (a * b[i] - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = b[i]; y2 = y1; y1 = y;
    out[i] = y * (sobe ? Math.pow(t, 1.5) : Math.pow(1 - t, 1.5));
  }
  const tom1 = env(osc(seg, t => sobe ? 200 * Math.pow(8, t / seg) : 1600 * Math.pow(1 / 8, t / seg), 'saw'), t => 0.08 * (sobe ? t / seg : 1 - t / seg));
  filtrar(tom1, biquad('lp', 3000));
  return somar(out, tom1, 1);
}
function impacto() {
  const sub = env(osc(2.5, t => 30 + 60 * Math.exp(-t / 0.15)), t => expEnv(t, 0.7));
  const r = env(ruidoBuf(2.5), t => expEnv(t, 0.35)); filtrar(r, biquad('lp', 2500));
  return saturar(somar(sub, r, 0.5), 2);
}
function pratoInvertido() { const b = metalico(2.2, 0.7, 360, 4000); return b.reverse(), env(b, t => Math.min(1, (2.2 - t) / 0.02)); }
function laser() { return env(osc(0.4, t => 3000 * Math.exp(-t / 0.07) + 120, 'sq'), t => expEnv(t, 0.12)); }
function subDrop() { return saturar(env(osc(2.4, t => 80 * Math.exp(-t / 1.1) + 25), t => Math.min(1, t * 200) * expEnv(t, 1.1)), 1.3); }
function snap() { const b = env(ruidoBuf(0.15), t => expEnv(t, 0.025)); return filtrar(b, biquad('bp', 2200, 2), biquad('hp', 900)); }
function rim() { const b = env(osc(0.1, () => 1700, 'tri'), t => expEnv(t, 0.012)); somar(b, env(osc(0.1, () => 520), t => expEnv(t, 0.02)), 0.6); return filtrar(b, biquad('hp', 300)); }
function claves() { return env(osc(0.18, () => 2500), t => expEnv(t, 0.03)); }
function woodblock() { const b = env(osc(0.15, () => 1250, 'tri'), t => expEnv(t, 0.035)); return filtrar(b, biquad('bp', 1300, 3)); }
function triangulo() { const b = buf(1.6); for (const f of [4800, 7300, 10300]) somar(b, osc(1.6, () => f), 0.33); return env(b, t => expEnv(t, 0.5)); }
function vassourinha() { return filtrar(env(ruidoBuf(0.35), t => Math.min(1, t / 0.04) * expEnv(t, 0.08)), biquad('bp', 3500, 0.7)); }

// ---------- notas para o sampler (raiz informada no catálogo) ----------
function pianoNota(m, seg = 2.6) {
  const f = nota(m), b = buf(seg);
  [1, 0.45, 0.25, 0.14, 0.08, 0.05, 0.03].forEach((a, k) => {
    const h = k + 1, inarm = f * h * Math.sqrt(1 + 0.0004 * h * h);
    somar(b, env(osc(seg, () => inarm), t => expEnv(t, 1.4 / (1 + k * 0.6))), a);
  });
  const martelo = env(ruidoBuf(0.02), t => expEnv(t, 0.003)); filtrar(martelo, biquad('bp', f * 6, 1));
  somar(b, martelo, 0.15);
  return env(b, t => Math.min(1, t / 0.002));
}
function eletrico(m, seg = 2.4) { // tipo piano elétrico: FM simples
  const f = nota(m), b = buf(seg); let fm = 0, fc = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR; fm += f / SR; fc += f / SR;
    const ind = 2.2 * Math.exp(-t / 0.25);
    b[i] = Math.sin(2 * Math.PI * fc + ind * Math.sin(2 * Math.PI * fm)) * expEnv(t, 1.1) * Math.min(1, t / 0.003);
  }
  return b;
}
function pluck(m, seg = 1.8) { // corda dedilhada (Karplus-Strong)
  const f = nota(m), n = Math.round(SR / f), linha = new Float32Array(n), b = buf(seg);
  for (let i = 0; i < n; i++) linha[i] = ruido();
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    const prox = (p + 1) % n; const v = 0.5 * (linha[p] + linha[prox]) * 0.996;
    b[i] = linha[p]; linha[p] = v; p = prox;
  }
  return filtrar(b, biquad('lp', 5000));
}
function baixoEletrico(m, seg = 2) {
  const f = nota(m), b = osc(seg, () => f, 'saw');
  somar(b, osc(seg, () => f), 1.2);
  filtrar(b, biquad('lp', 900, 1.2));
  return saturar(env(b, t => Math.min(1, t / 0.004) * expEnv(t, 0.8)), 1.5);
}
function pad(m, seg = 3.5) {
  const b = buf(seg);
  for (const d of [-0.12, -0.05, 0, 0.06, 0.13]) somar(b, osc(seg, () => nota(m + d), 'saw', Math.abs(ruido())), 0.2);
  filtrar(b, biquad('lp', 1800, 0.8));
  return env(b, t => Math.min(1, t / 0.4) * (t > seg - 0.8 ? Math.max(0, (seg - t) / 0.8) : 1));
}
function stab(notas, seg = 1) {
  const b = buf(seg);
  for (const m of notas) for (const d of [-0.08, 0.08]) somar(b, osc(seg, () => nota(m + d), 'saw'), 0.25);
  filtrar(b, biquad('lp', 2600, 1.4));
  return env(b, t => Math.min(1, t / 0.003) * expEnv(t, 0.25));
}
function sinoMelodico(m, seg = 2.5) {
  const f = nota(m), b = buf(seg);
  [[1, 1, 1.2], [2.76, 0.5, 0.5], [5.4, 0.3, 0.25], [8.93, 0.15, 0.12]].forEach(([r, a, d]) => somar(b, env(osc(seg, () => f * r), t => expEnv(t, d)), a));
  return b;
}
function flauta(m, seg = 2) {
  const f = nota(m), b = env(osc(seg, t => f * (1 + 0.006 * Math.sin(2 * Math.PI * 5 * Math.max(0, t - 0.3)))), t => Math.min(1, t / 0.08) * (t > seg - 0.25 ? (seg - t) / 0.25 : 1));
  const sopro = env(ruidoBuf(seg), t => 0.08 * Math.min(1, t / 0.08)); filtrar(sopro, biquad('bp', f * 2, 2));
  somar(b, osc(seg, () => f * 2), 0.12);
  return somar(b, sopro, 1);
}

// ---------- catálogo ----------
// tipo: bateria (one-shot) | nota (afinado, raiz em MIDI) | efeito | textura
const PACOTES = [
  { id: 'trap', nome: 'Trap', cor: '#ff4d6d', sons: [
    ['808-longo', '808 Longo', 'bateria', () => k808({}), 29],
    ['808-curto', '808 Curto', 'bateria', () => k808({ seg: 0.9, decay: 0.32 }), 29],
    ['808-distorcido', '808 Distorcido', 'bateria', () => k808({ decay: 0.8, drive: 4 }), 29],
    ['kick', 'Kick Trap', 'bateria', () => kick({ f0: 190, f1: 52, decay: 0.2, drive: 2.2, click: 0.8 })],
    ['snare', 'Snare Trap', 'bateria', () => snare({ tom: 210, decayRuido: 0.18, drive: 1.8 })],
    ['clap', 'Clap Trap', 'bateria', () => clap({ decay: 0.16 })],
    ['hat-fechado', 'Hat Fechado', 'bateria', () => metalico(0.12, 0.022)],
    ['hat-aberto', 'Hat Aberto', 'bateria', () => metalico(0.7, 0.2)],
    ['snap', 'Estalo de Dedo', 'bateria', snap],
    ['perc', 'Perc Trap', 'bateria', () => membrana({ f: 520, decay: 0.07, slap: 0.4 })],
    ['rim', 'Aro', 'bateria', rim],
  ] },
  { id: 'boombap', nome: 'Boom Bap', cor: '#f4a261', sons: [
    ['kick', 'Kick Empoeirado', 'bateria', () => filtrar(kick({ f0: 130, f1: 55, decay: 0.24, drive: 2.5, click: 0.3 }), biquad('lp', 4200))],
    ['snare', 'Caixa Seca', 'bateria', () => filtrar(snare({ tom: 175, decayRuido: 0.2, mixRuido: 1, drive: 2.2, lp: 7000 }), biquad('pk', 220, 1, 4))],
    ['hat', 'Chimbal Quente', 'bateria', () => filtrar(metalico(0.15, 0.03, 360, 5000), biquad('lp', 9000))],
    ['hat-aberto', 'Chimbal Aberto', 'bateria', () => filtrar(metalico(0.5, 0.14, 360, 5000), biquad('lp', 9000))],
    ['rim', 'Aro Seco', 'bateria', () => filtrar(rim(), biquad('lp', 5000))],
    ['shaker', 'Shaker', 'bateria', () => shaker({})],
  ] },
  { id: 'funk', nome: 'Funk BR', cor: '#06d6a0', sons: [
    ['tamborzao', 'Tamborzão', 'bateria', () => saturar(tom({ f0: 140, f1: 70, decay: 0.3, ruidoMix: 0.25 }), 2.2)],
    ['kick', 'Kick Funk', 'bateria', () => kick({ f0: 170, f1: 50, decay: 0.32, drive: 3, click: 0.6 })],
    ['caixa', 'Caixa Funk', 'bateria', () => snare({ tom: 230, decayRuido: 0.12, drive: 2.5, hp: 1800 })],
    ['clap', 'Palma Funk', 'bateria', () => clap({ decay: 0.1, freq: 1600, batidas: 3 })],
    ['atabaque-grave', 'Atabaque Grave', 'bateria', () => membrana({ f: 130, decay: 0.2, slap: 0.2 })],
    ['atabaque-agudo', 'Atabaque Agudo', 'bateria', () => membrana({ f: 260, decay: 0.12, slap: 0.35 })],
    ['chimbal', 'Chimbal', 'bateria', () => metalico(0.1, 0.018, 420, 8000)],
    ['tamborim', 'Tamborim', 'bateria', () => membrana({ f: 720, decay: 0.05, harm: 2.3, slap: 0.6 })],
    ['agogo-alto', 'Agogô Alto', 'bateria', () => sino({ freqs: [1180, 1770], decay: 0.15, forma: 'tri', bp: 1500 })],
    ['agogo-baixo', 'Agogô Baixo', 'bateria', () => sino({ freqs: [880, 1320], decay: 0.15, forma: 'tri', bp: 1100 })],
    ['apito', 'Apito', 'bateria', apito],
    ['cuica', 'Cuíca', 'bateria', () => cuica(true)],
  ] },
  { id: 'house', nome: 'House e Eletrônico', cor: '#4cc9f0', sons: [
    ['kick', 'Kick 4x4', 'bateria', () => kick({ f0: 220, f1: 50, queda: 0.03, decay: 0.3, drive: 1.8, click: 1 })],
    ['clap', 'Clap House', 'bateria', () => clap({ decay: 0.2, freq: 1100 })],
    ['hat-fechado', 'Hat Fechado', 'bateria', () => metalico(0.09, 0.016, 420, 9000)],
    ['hat-aberto', 'Hat Aberto', 'bateria', () => metalico(0.45, 0.11, 420, 8000)],
    ['ride', 'Ride', 'bateria', () => metalico(1.6, 0.6, 300, 5000)],
    ['crash', 'Prato de Ataque', 'bateria', () => metalico(2.4, 0.8, 340, 3000)],
    ['tom', 'Tom Eletrônico', 'bateria', () => tom({})],
    ['snare', 'Snare Eletrônica', 'bateria', () => snare({ tom: 240, decayRuido: 0.12, mixRuido: 0.7 })],
  ] },
  { id: 'lofi', nome: 'Lo-fi', cor: '#b388eb', sons: [
    ['kick', 'Kick Macio', 'bateria', () => filtrar(kick({ f0: 110, f1: 52, decay: 0.22, drive: 1.2, click: 0.1, ruidoClick: 0.05 }), biquad('lp', 2500))],
    ['snare', 'Caixa Abafada', 'bateria', () => filtrar(snare({ tom: 180, decayRuido: 0.14, lp: 4500 }), biquad('lp', 4000))],
    ['vassourinha', 'Vassourinha', 'bateria', vassourinha],
    ['hat', 'Chimbal Suave', 'bateria', () => filtrar(metalico(0.12, 0.03, 380, 6000), biquad('lp', 7000))],
    ['vinil', 'Chiado de Vinil', 'textura', () => vinil(4)],
  ] },
  { id: 'percussao', nome: 'Percussão', cor: '#ffd166', sons: [
    ['conga-alta', 'Conga Alta', 'bateria', () => membrana({ f: 330, decay: 0.14 })],
    ['conga-baixa', 'Conga Baixa', 'bateria', () => membrana({ f: 220, decay: 0.18 })],
    ['bongo', 'Bongô', 'bateria', () => membrana({ f: 480, decay: 0.08, slap: 0.4 })],
    ['cowbell', 'Cowbell', 'bateria', () => sino({})],
    ['pandeiro', 'Pandeiro', 'bateria', pandeiro],
    ['woodblock', 'Bloco de Madeira', 'bateria', woodblock],
    ['claves', 'Claves', 'bateria', claves],
    ['triangulo', 'Triângulo', 'bateria', triangulo],
    ['shaker', 'Ganzá', 'bateria', () => shaker({ seg: 0.14, ataque: 0.02, decay: 0.035 })],
  ] },
  { id: 'efeitos', nome: 'Efeitos', cor: '#ef476f', sons: [
    ['subida', 'Subida (Riser)', 'efeito', () => riser(4, true)],
    ['descida', 'Descida', 'efeito', () => riser(2.5, false)],
    ['impacto', 'Impacto', 'efeito', impacto],
    ['prato-invertido', 'Prato Invertido', 'efeito', pratoInvertido],
    ['sub-drop', 'Sub Drop', 'efeito', subDrop],
    ['laser', 'Laser', 'efeito', laser],
  ] },
  { id: 'instrumentos', nome: 'Instrumentos (afinados)', cor: '#90be6d', sons: [
    ['piano-c4', 'Piano', 'nota', () => pianoNota(60), 60],
    ['eletrico-c4', 'Piano Elétrico', 'nota', () => eletrico(60), 60],
    ['corda-c4', 'Violão Dedilhado', 'nota', () => pluck(60), 60],
    ['baixo-c2', 'Baixo Elétrico', 'nota', () => baixoEletrico(36), 36],
    ['pad-c4', 'Pad Analógico', 'nota', () => pad(60), 60],
    ['stab-cm', 'Stab Acorde (Dó menor)', 'nota', () => stab([60, 63, 67]), 60],
    ['sino-c5', 'Sino', 'nota', () => sinoMelodico(72), 72],
    ['flauta-c5', 'Flauta', 'nota', () => flauta(72), 72],
  ] },
];

function wav16(b) {
  const n = b.length, out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVE', 8);
  out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(b[i] * 32767))), 44 + i * 2);
  return out;
}

const catalogo = { versao: 1, taxa: SR, pacotes: [] };
let total = 0, arquivos = 0;
for (const p of PACOTES) {
  fs.mkdirSync(path.join(OUT, p.id), { recursive: true });
  const item = { id: p.id, nome: p.nome, cor: p.cor, sons: [] };
  for (const [id, nome, tipo, gerar, raiz] of p.sons) {
    semente = [...(p.id + id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    let b = gerar();
    b = tipo === 'textura' ? b : aparar(b);
    b = fades(normalizar(b, tipo === 'textura' ? 0.5 : 0.89));
    const dados = wav16(b);
    fs.writeFileSync(path.join(OUT, p.id, id + '.wav'), dados);
    total += dados.length; arquivos++;
    const som = { id: `${p.id}/${id}`, nome, tipo, arquivo: `${p.id}/${id}.wav`, duracao: +(b.length / SR).toFixed(3) };
    if (raiz != null) som.raiz = raiz;
    item.sons.push(som);
  }
  catalogo.pacotes.push(item);
}
// Amostras CC0 convertidas e mantidas no repositório; não são geradas por síntese.
const reais = [
  { id: 'piano', nome: 'Piano acústico', notas: [['c3',48],['e3',52],['g3',55],['b3',59],['d4',62],['f4',65],['a4',69],['c5',72],['g5',79]], base: 62 },
  { id: 'violino', nome: 'Violino', notas: [['g3',55],['c4',60],['e4',64],['g4',67],['a4',69],['c5',72],['e5',76],['g5',79],['c6',84]], base: 60 },
];
catalogo.pacotes.push({ id: 'reais', nome: 'Instrumentos acústicos', cor: '#8bb3db', sons: reais.map(r => {
  const amostras = r.notas.map(([nota, raiz]) => ({ id: `reais/${r.id}-${nota}`, arquivo: `reais/${r.id}-${nota}.wav`, raiz }));
  const principal = amostras.find(a => a.raiz === r.base);
  return { id: `reais/${r.id}`, nome: r.nome, tipo: 'nota', arquivo: principal.arquivo, duracao: 3, raiz: r.base, amostras };
}) });
fs.writeFileSync(path.join(OUT, 'sons.json'), JSON.stringify(catalogo, null, 1) + '\n');
console.log(`${arquivos} sons gerados em ${OUT} (${(total / 1048576).toFixed(2)} MB)`);
