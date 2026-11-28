"use strict";
/*
 * instruments.js — vozes de instrumento em Web Audio.
 *
 * As funções recebem o AudioContext como parâmetro (nunca usam um global),
 * porque o mesmo código toca ao vivo e renderiza no OfflineAudioContext da
 * exportação. "estado" guarda o que precisa sobreviver entre notas de UMA
 * faixa (grupo de corte, última nota do glide) e é separado por contexto.
 */
const INSTR = (() => {
  // Presets do synth: nome → parâmetros. São configurações de som, não conteúdo.
  const base = () => ({
    osc1: { forma: "sawtooth", oitava: 0, desafina: 0, nivel: 0.7 },
    osc2: { forma: "square", oitava: 0, desafina: 7, nivel: 0 },
    sub: 0, ruido: 0, fm: 0,
    filtro: { tipo: "lowpass", freq: 3000, q: 1, env: 0.3 },
    amp: { a: 0.004, d: 0.25, s: 0.7, r: 0.18 },
    fenv: { a: 0.004, d: 0.3, s: 0.2, r: 0.2 },
    mono: false, glide: 0, lfo: { alvo: "nenhum", vel: 5, prof: 0 }, ganho: 0.5,
  });
  const P = (mud) => { const b = base(); for (const [k, v] of Object.entries(mud)) b[k] = typeof v === "object" && !Array.isArray(v) ? Object.assign(b[k] || {}, v) : v; return b; };
  const PRESETS = {
    "Pluck": P({ osc2: { forma: "sawtooth", desafina: 9, nivel: 0.4 }, filtro: { freq: 900, q: 2, env: 0.8 }, amp: { a: 0.002, d: 0.35, s: 0, r: 0.25 }, fenv: { d: 0.2, s: 0 } }),
    "Sino Escuro": P({ osc1: { forma: "sine", nivel: 0.8 }, osc2: { forma: "sine", oitava: 2, desafina: 3, nivel: 0.2 }, fm: 0.6, filtro: { freq: 5000, q: 0.7, env: 0 }, amp: { a: 0.002, d: 1.2, s: 0, r: 0.8 } }),
    "Pad Quente": P({ osc2: { forma: "sawtooth", desafina: 12, nivel: 0.6 }, filtro: { freq: 1400, q: 0.8, env: 0.2 }, amp: { a: 0.45, d: 0.6, s: 0.8, r: 0.9 }, fenv: { a: 0.6, d: 1, s: 0.5 }, lfo: { alvo: "filtro", vel: 0.3, prof: 0.3 }, ganho: 0.35 }),
    "Pad Escuro": P({ osc1: { forma: "triangle" }, osc2: { forma: "sawtooth", oitava: -1, desafina: 8, nivel: 0.5 }, filtro: { freq: 700, q: 2, env: 0.1 }, amp: { a: 0.8, d: 1, s: 0.8, r: 1.2 }, lfo: { alvo: "filtro", vel: 0.15, prof: 0.4 }, ganho: 0.4 }),
    "Lead Serra": P({ osc2: { forma: "sawtooth", desafina: -10, nivel: 0.6 }, filtro: { freq: 2600, q: 3, env: 0.4 }, amp: { a: 0.005, d: 0.3, s: 0.75, r: 0.15 }, mono: true, glide: 0.06, lfo: { alvo: "tom", vel: 5.5, prof: 0.08 } }),
    "Baixo Sub": P({ osc1: { forma: "sine", oitava: 0, nivel: 0.9 }, osc2: { forma: "triangle", nivel: 0.2 }, filtro: { freq: 600, q: 0.7, env: 0 }, amp: { a: 0.004, d: 0.4, s: 0.85, r: 0.1 }, mono: true, glide: 0.04, ganho: 0.7 }),
    "Grave Funk": P({ osc1: { forma: "sine", nivel: 0.9 }, osc2: { forma: "square", oitava: -1, nivel: 0.25 }, filtro: { freq: 450, q: 4, env: 0.5 }, amp: { a: 0.002, d: 0.25, s: 0.5, r: 0.08 }, fenv: { d: 0.12, s: 0 }, mono: true, ganho: 0.75 }),
    "Baixo House": P({ osc1: { forma: "sawtooth" }, osc2: { forma: "square", oitava: -1, nivel: 0.4 }, filtro: { freq: 380, q: 6, env: 0.7 }, amp: { a: 0.002, d: 0.2, s: 0.3, r: 0.08 }, fenv: { d: 0.15, s: 0 }, ganho: 0.6 }),
    "Baixo Reese": P({ osc2: { forma: "sawtooth", desafina: 18, nivel: 0.7 }, sub: 0.5, filtro: { freq: 500, q: 1.5, env: 0.2 }, amp: { a: 0.01, d: 0.3, s: 0.9, r: 0.2 }, lfo: { alvo: "filtro", vel: 0.5, prof: 0.35 }, mono: true, glide: 0.05, ganho: 0.5 }),
    "808 Synth": P({ osc1: { forma: "sine", nivel: 1 }, osc2: { nivel: 0 }, filtro: { freq: 8000, env: 0 }, amp: { a: 0.002, d: 1.2, s: 0.35, r: 0.5 }, mono: true, glide: 0.12, ganho: 0.85 }),
    "Acid": P({ osc1: { forma: "sawtooth" }, filtro: { freq: 380, q: 14, env: 0.9 }, amp: { a: 0.002, d: 0.2, s: 0.6, r: 0.06 }, fenv: { d: 0.18, s: 0 }, mono: true, glide: 0.05, ganho: 0.4 }),
    "Metais": P({ osc2: { forma: "sawtooth", desafina: 6, nivel: 0.6 }, filtro: { freq: 900, q: 1.5, env: 0.7 }, amp: { a: 0.03, d: 0.25, s: 0.7, r: 0.15 }, fenv: { a: 0.05, d: 0.3, s: 0.3 }, ganho: 0.4 }),
    "Stab": P({ osc2: { forma: "sawtooth", desafina: 12, nivel: 0.5 }, filtro: { freq: 1800, q: 2, env: 0.5 }, amp: { a: 0.002, d: 0.22, s: 0, r: 0.15 }, fenv: { d: 0.15, s: 0 }, ganho: 0.35 }),
    "Piano Elétrico Synth": P({ osc1: { forma: "sine", nivel: 0.9 }, osc2: { forma: "sine", oitava: 1, nivel: 0.15 }, fm: 0.35, filtro: { freq: 4000, env: 0 }, amp: { a: 0.002, d: 1.4, s: 0.15, r: 0.4 }, lfo: { alvo: "volume", vel: 4.5, prof: 0.15 }, ganho: 0.5 }),
    "Órgão": P({ osc1: { forma: "sine" }, osc2: { forma: "sine", oitava: 1, nivel: 0.5 }, sub: 0.4, filtro: { freq: 6000, env: 0 }, amp: { a: 0.01, d: 0.1, s: 1, r: 0.08 }, lfo: { alvo: "tom", vel: 6, prof: 0.05 }, ganho: 0.35 }),
    "Flauta Synth": P({ osc1: { forma: "triangle", nivel: 0.8 }, ruido: 0.06, filtro: { freq: 2500, q: 1, env: 0.2 }, amp: { a: 0.06, d: 0.2, s: 0.8, r: 0.2 }, lfo: { alvo: "tom", vel: 5, prof: 0.1 }, mono: true, glide: 0.03, ganho: 0.45 }),
    "Cordas": P({ osc2: { forma: "sawtooth", desafina: 14, nivel: 0.7 }, filtro: { freq: 2200, q: 0.7, env: 0.1 }, amp: { a: 0.3, d: 0.5, s: 0.85, r: 0.6 }, lfo: { alvo: "tom", vel: 5, prof: 0.04 }, ganho: 0.3 }),
    "Arpejo Brilhante": P({ osc1: { forma: "square" }, osc2: { forma: "sawtooth", oitava: 1, desafina: 5, nivel: 0.3 }, filtro: { freq: 3500, q: 3, env: 0.5 }, amp: { a: 0.002, d: 0.18, s: 0.1, r: 0.1 }, ganho: 0.3 }),
  };
  const presetDe = nome => (PRESETS[nome] ? JSON.parse(JSON.stringify(PRESETS[nome])) : null);
  const freq = m => 440 * Math.pow(2, (m - 69) / 12);

  // Buffer invertido é calculado uma vez por som.
  const invertidos = new WeakMap();
  function invertido(ctx, buf) {
    if (invertidos.has(buf)) return invertidos.get(buf);
    const r = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c).slice(); d.reverse(); r.copyToChannel(d, c); }
    invertidos.set(buf, r);
    return r;
  }
  let ruidoBuf = null;
  function ruido(ctx) {
    if (ruidoBuf && ruidoBuf.sampleRate === ctx.sampleRate) return ruidoBuf;
    ruidoBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = ruidoBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ruidoBuf;
  }

  // Corta suavemente uma voz (grupo de corte, nota mono nova).
  function cortar(voz, quando) {
    if (!voz || voz.fim <= quando) return;
    try {
      voz.amp.gain.cancelScheduledValues(quando);
      voz.amp.gain.setTargetAtTime(0, quando, 0.006);
      for (const s of voz.fontes) s.stop(quando + 0.05);
      voz.fim = quando + 0.05;
    } catch (e) { /* fonte já parada */ }
  }

  /*
   * Amostra (bateria ou sampler). dur = null → toca o som inteiro (one-shot).
   * Retorna a voz {amp, fontes, fim, taxa} para glide e corte.
   */
  function tocarAmostra(ctx, destino, buf, f, nota, quando, dur, vel, estado) {
    if (!buf) return null;
    const aj = f.ajustes;
    const fonteBuf = aj.reverso ? invertido(ctx, buf) : buf;
    const semitons = (f.tipo === "sampler" ? nota - f.raiz : 0) + aj.afinacao;
    const taxa = Math.pow(2, semitons / 12);
    const ini = aj.inicio * buf.duration, fimSom = Math.max(ini + 0.005, aj.fim * buf.duration);
    const tocavel = (fimSom - ini) / taxa;
    // 808 deslizando: a nota anterior ainda soa → muda o tom dela em vez de bater de novo.
    if (f.tipo === "sampler" && aj.glide > 0 && estado.ultima && estado.ultima.fimNota > quando + 0.002 && estado.ultima.fim > quando) {
      const v = estado.ultima, t = 0.02 + aj.glide * 0.25;
      const taxaGlide = Math.pow(2, (nota - v.raiz + aj.afinacao) / 12);
      for (const s of v.fontes) { s.playbackRate.setValueAtTime(v.taxa, quando); s.playbackRate.linearRampToValueAtTime(taxaGlide, quando + t); }
      v.taxa = taxaGlide;
      const fimNota = quando + (dur ?? tocavel);
      v.amp.gain.cancelScheduledValues(Math.max(quando, v.fimNota - 0.001));
      v.amp.gain.setValueAtTime(v.pico, fimNota);
      v.amp.gain.setTargetAtTime(0, fimNota, aj.liberacao / 4);
      v.fimNota = fimNota;
      try { for (const s of v.fontes) s.stop(fimNota + aj.liberacao + 0.1); } catch (e) { /* já agendado */ }
      v.fim = fimNota + aj.liberacao + 0.1;
      return v;
    }
    if (aj.corte && estado.grupos) { cortar(estado.grupos[aj.corte], quando); }
    if (f.tipo === "sampler" && aj.glide > 0 && estado.ultima) cortar(estado.ultima, quando);
    const src = ctx.createBufferSource();
    src.buffer = fonteBuf;
    src.playbackRate.value = taxa;
    const amp = ctx.createGain();
    const pico = vel * vel * 0.9 + vel * 0.1;
    amp.gain.setValueAtTime(0, quando);
    amp.gain.linearRampToValueAtTime(pico, quando + Math.max(0.001, aj.ataque));
    let fimNota;
    if (dur == null || f.tipo === "bateria") fimNota = quando + tocavel;
    else fimNota = quando + Math.min(dur, tocavel);
    const fim = Math.min(quando + tocavel, fimNota + aj.liberacao * 3);
    if (fimNota < quando + tocavel) { amp.gain.setValueAtTime(pico, fimNota); amp.gain.setTargetAtTime(0, fimNota, aj.liberacao / 4); }
    src.connect(amp); amp.connect(destino);
    src.start(quando, aj.reverso ? buf.duration - fimSom : ini, Math.max(0.001, (fimSom - ini)));
    src.stop(fim + 0.02);
    const voz = { amp, fontes: [src], fim, fimNota, taxa, pico, raiz: f.raiz };
    if (aj.corte && estado.grupos) estado.grupos[aj.corte] = voz;
    estado.ultima = voz;
    return voz;
  }

  /*
   * Synth subtrativo: 2 osciladores + sub + ruído, FM opcional, filtro com
   * envelope, ADSR de volume, LFO e glide em modo mono.
   * dur = null → nota segura (teclado/MIDI); termina com soltar(voz, quando).
   */
  function tocarSynth(ctx, destino, s, nota, quando, dur, vel, estado) {
    s = s || PRESETS["Pluck"];
    const f0 = freq(nota);
    if (s.mono && estado.ultima) {
      const v = estado.ultima;
      const legato = s.glide > 0 && v.fimNota > quando - 0.01 && v.fim > quando;
      cortar(v, quando);
      if (legato) estado.deFreq = v.freqAtual;
      else estado.deFreq = null;
    } else estado.deFreq = null;
    const amp = ctx.createGain(), filtro = ctx.createBiquadFilter();
    filtro.type = s.filtro.tipo; filtro.Q.value = s.filtro.q;
    const fontes = [];
    const freqs = []; // AudioParams de frequência para glide e LFO de tom
    const oscilador = (forma, mult, cents, nivel) => {
      if (nivel <= 0) return null;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = forma; o.detune.value = cents; g.gain.value = nivel;
      const alvo = f0 * mult;
      if (estado.deFreq && s.glide > 0) { o.frequency.setValueAtTime(estado.deFreq * mult, quando); o.frequency.exponentialRampToValueAtTime(alvo, quando + s.glide); }
      else o.frequency.setValueAtTime(alvo, quando);
      o.connect(g); g.connect(filtro); fontes.push(o); freqs.push(o.detune);
      return o;
    };
    const o1 = oscilador(s.osc1.forma, Math.pow(2, s.osc1.oitava), s.osc1.desafina, s.osc1.nivel);
    const o2m = Math.pow(2, s.osc2.oitava);
    if (s.fm > 0 && o1) { // osc2 modula a frequência do osc1
      const mod = ctx.createOscillator(), mg = ctx.createGain();
      mod.type = s.osc2.forma === "square" ? "sine" : s.osc2.forma; mod.frequency.setValueAtTime(f0 * o2m, quando);
      mg.gain.setValueAtTime(f0 * s.fm * 4, quando);
      mg.gain.setTargetAtTime(f0 * s.fm * 0.6, quando, 0.25);
      mod.connect(mg); mg.connect(o1.frequency); fontes.push(mod);
    } else oscilador(s.osc2.forma, o2m, s.osc2.desafina, s.osc2.nivel);
    oscilador("sine", 0.5, 0, s.sub);
    if (s.ruido > 0) {
      const n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = ruido(ctx); n.loop = true; g.gain.value = s.ruido; n.connect(g); g.connect(filtro); fontes.push(n);
    }
    // Envelope do filtro: até 4 oitavas acima da frequência base.
    const fb = Math.min(18000, s.filtro.freq), topo = Math.min(18000, fb * Math.pow(2, 4 * s.filtro.env));
    const fe = s.fenv;
    filtro.frequency.setValueAtTime(fb, quando);
    filtro.frequency.linearRampToValueAtTime(topo, quando + Math.max(0.002, fe.a));
    filtro.frequency.setTargetAtTime(fb + (topo - fb) * fe.s, quando + fe.a, Math.max(0.01, fe.d / 3));
    const a = s.amp, pico = (0.25 + 0.75 * vel) * s.ganho;
    amp.gain.setValueAtTime(0, quando);
    amp.gain.linearRampToValueAtTime(pico, quando + Math.max(0.002, a.a));
    amp.gain.setTargetAtTime(pico * a.s, quando + a.a, Math.max(0.01, a.d / 3));
    // LFO
    if (s.lfo && s.lfo.alvo !== "nenhum" && s.lfo.prof > 0) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = s.lfo.vel;
      if (s.lfo.alvo === "filtro") { lg.gain.value = fb * s.lfo.prof; lg.connect(filtro.frequency); }
      else if (s.lfo.alvo === "tom") { lg.gain.value = 100 * s.lfo.prof; for (const p of freqs) lg.connect(p); }
      else { const trem = ctx.createGain(); trem.gain.value = 1 - s.lfo.prof / 2; lg.gain.value = s.lfo.prof / 2; lg.connect(trem.gain); filtro.connect(trem); trem.connect(amp); }
      lfo.connect(lg); fontes.push(lfo);
    }
    if (!(s.lfo && s.lfo.alvo === "volume" && s.lfo.prof > 0)) filtro.connect(amp);
    amp.connect(destino);
    for (const o of fontes) o.start(quando);
    const voz = { amp, filtro, fontes, fim: Infinity, fimNota: Infinity, freqAtual: f0, s, pico, inicio: quando };
    if (dur != null) soltar(voz, quando + dur);
    estado.ultima = voz;
    return voz;
  }
  // Valor do envelope de volume num instante (para soltar a nota sem estalo, mesmo agendada no futuro).
  function valorEnvelope(voz, quando) {
    if (!voz.s) return voz.pico;
    const a = voz.s.amp, t = quando - voz.inicio;
    if (t <= a.a) return voz.pico * Math.max(0, t) / Math.max(0.002, a.a);
    const sus = voz.pico * a.s;
    return sus + (voz.pico - sus) * Math.exp(-(t - a.a) / Math.max(0.01, a.d / 3));
  }
  function soltar(voz, quando) {
    if (!voz || voz.solta) return;
    voz.solta = true;
    const r = voz.s ? voz.s.amp.r : 0.1;
    try {
      voz.amp.gain.cancelScheduledValues(quando);
      voz.amp.gain.setValueAtTime(valorEnvelope(voz, quando), quando);
      voz.amp.gain.setTargetAtTime(0, quando, Math.max(0.005, r / 4));
      if (voz.s) voz.filtro.frequency.setTargetAtTime(voz.s.filtro.freq, quando, Math.max(0.01, voz.s.fenv.r / 3));
      for (const o of voz.fontes) o.stop(quando + r * 1.6 + 0.05);
    } catch (e) { /* já parada */ }
    voz.fimNota = quando; voz.fim = quando + r * 1.6 + 0.05;
  }

  return { PRESETS, presetDe, tocarAmostra, tocarSynth, soltar, cortar, freq, invertido };
})();
