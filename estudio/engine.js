"use strict";
/*
 * engine.js — motor de áudio: grafo do mixer, agendador, metrônomo,
 * renderização offline (exportação) e gravação do microfone.
 *
 * Grafo de cada faixa (mesmo código ao vivo e na exportação):
 *   entrada → EQ grave → EQ médio → EQ agudo → filtro → drive → duck → volume → pan ─┬→ master
 *                                                                               ├→ envio eco
 *                                                                               └→ envio reverb
 * Master: soma → compressor "cola" → volume → limitador → analisador → saída.
 *
 * Agendador: a cada 25 ms agenda o que cai nos próximos 120 ms (lookahead).
 * O relógio é o do AudioContext, nunca o setTimeout: o setTimeout só acorda
 * o agendador; o instante exato de cada som vem de ctx.currentTime.
 */
const ENGINE = (() => {
  let ctx = null, grafo = null;
  const LOOKAHEAD = 0.12, INTERVALO = 25;
  const T = { tocando: false, gravando: false, modo: "padrao", passo: 0, proxTempo: 0, t0: 0, passo0: 0, timer: null, ancora: [] };
  const vivas = new Map(); // notas seguradas (teclado/MIDI): chave → voz
  let estadoVozes = new Map();
  let aoTocarPasso = null;

  function ctxAudio() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      ctx = new C({ latencyHint: "interactive" });
      grafo = montarGrafo(ctx, APP.proj);
    }
    return ctx;
  }
  async function acordar() {
    ctxAudio();
    if (ctx.state !== "running") { try { await ctx.resume(); } catch (e) { /* precisa de gesto */ } }
    return ctx;
  }

  // ---------- efeitos ----------
  function curvaDrive(k) {
    const n = 1024, c = new Float32Array(n), d = 1 + k * 30;
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * d) / Math.tanh(d); }
    return c;
  }
  // Linear até 0,9 e satura suavemente até 1 (nunca passa de 1).
  function curvaTeto() {
    const n = 2048, c = new Float32Array(n), j = 0.9;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
      c[i] = Math.sign(x) * (a <= j ? a : j + (1 - j) * Math.tanh((a - j) / (1 - j)));
    }
    return c;
  }
  /*
   * Limitador com antecipação para a exportação: olha 5 ms à frente e baixa o
   * ganho antes do pico chegar, então o WAV nunca passa do teto (-0,3 dBFS).
   */
  function limitarArquivo(buf, teto = 0.966) {
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
    const ante = Math.floor(buf.sampleRate * 0.005), solta = Math.exp(-1 / (buf.sampleRate * 0.08));
    const precisa = new Float32Array(n);
    for (let i = 0; i < n; i++) { const pk = Math.max(Math.abs(L[i]), Math.abs(R[i])); precisa[i] = pk > teto ? teto / pk : 1; }
    // Mínimo móvel da janela de antecipação (fila monotônica).
    const alvo = new Float32Array(n), fila = new Int32Array(n);
    let ini = 0, fim = 0;
    for (let i = 0; i < n + ante; i++) {
      if (i < n) { while (fim > ini && precisa[fila[fim - 1]] >= precisa[i]) fim--; fila[fim++] = i; }
      const k = i - ante;
      if (k >= 0) { while (fila[ini] < k) ini++; alvo[k] = precisa[fila[ini]]; }
    }
    let g = 1;
    for (let i = 0; i < n; i++) {
      g = alvo[i] < g ? alvo[i] : alvo[i] + (g - alvo[i]) * solta;
      L[i] *= g; R[i] *= g;
    }
    return buf;
  }
  const curvas = new Map();
  const curva = k => { const q = Math.round(k * 20) / 20; if (!curvas.has(q)) curvas.set(q, curvaDrive(q)); return curvas.get(q); };
  // Rede de filtros do Freeverb de Jezar (domínio público), calculada como
  // resposta ao impulso para compartilhar o mesmo som ao vivo e no render.
  function impulso(c, seg = 2.4) {
    const n = Math.floor(c.sampleRate * seg), b = c.createBuffer(2, n, c.sampleRate);
    const escala = c.sampleRate / 44100;
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const difusores = [556, 441, 341, 225];
    for (let ch = 0; ch < 2; ch++) {
      const criarLinha = tamanho => ({ dados: new Float32Array(Math.max(1, Math.round((tamanho + ch * 23) * escala))), pos: 0, filtro: 0 });
      const paralelo = combs.map(criarLinha), serie = difusores.map(criarLinha);
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) {
        const entrada = i === 0 ? 1 : 0;
        let soma = 0;
        for (const linha of paralelo) {
          const saida = linha.dados[linha.pos];
          linha.filtro = saida * 0.8 + linha.filtro * 0.2;
          linha.dados[linha.pos] = entrada + linha.filtro * 0.84;
          linha.pos = (linha.pos + 1) % linha.dados.length;
          soma += saida;
        }
        for (const linha of serie) {
          const atrasado = linha.dados[linha.pos];
          linha.dados[linha.pos] = soma + atrasado * 0.5;
          linha.pos = (linha.pos + 1) % linha.dados.length;
          soma = atrasado - soma;
        }
        // A última fração de segundo desaparece suavemente ao fim do impulso.
        d[i] = soma * Math.min(1, (n - i - 1) / (c.sampleRate * 0.08));
      }
    }
    return b;
  }

  // Quantização de amplitude em 4 bits; o controle mistura sinal seco e processado.
  const curvaBits = new Float32Array(65537);
  for (let i = 0; i < curvaBits.length; i++) curvaBits[i] = Math.round((i / 32768 - 1) * 8) / 8;

  function montarCanal(c, g, f, bpm) {
    const ch = {};
    ch.entrada = c.createGain();
    ch.grave = c.createBiquadFilter(); ch.grave.type = "lowshelf"; ch.grave.frequency.value = 120;
    ch.medio = c.createBiquadFilter(); ch.medio.type = "peaking"; ch.medio.frequency.value = 1000; ch.medio.Q.value = 0.9;
    ch.agudo = c.createBiquadFilter(); ch.agudo.type = "highshelf"; ch.agudo.frequency.value = 7000;
    ch.filtro = c.createBiquadFilter();
    ch.drive = c.createWaveShaper(); ch.drive.oversample = "2x";
    ch.bits = c.createWaveShaper(); ch.bits.curve = curvaBits;
    ch.bitsSeco = c.createGain(); ch.bitsMolhado = c.createGain(); ch.bitsSaida = c.createGain();
    ch.bitsSeco.gain.value = 1 - (f.mix.bitcrusher || 0); ch.bitsMolhado.gain.value = f.mix.bitcrusher || 0;
    ch.chorusDelay = c.createDelay(0.05); ch.chorusDelay.delayTime.value = 0.018;
    ch.chorusLfo = c.createOscillator(); ch.chorusLfo.frequency.value = 0.8;
    ch.chorusProf = c.createGain(); ch.chorusProf.gain.value = 0.004;
    ch.chorusNivel = c.createGain(); ch.chorusNivel.gain.value = (f.mix.chorus || 0) * 0.65;
    ch.chorusLfo.connect(ch.chorusProf); ch.chorusProf.connect(ch.chorusDelay.delayTime); ch.chorusLfo.start();
    ch.pingEntrada = c.createGain(); ch.pingEntrada.gain.value = (f.mix.pingpong || 0) * 0.65;
    ch.pingL = c.createDelay(2); ch.pingR = c.createDelay(2);
    ch.pingL.delayTime.value = ch.pingR.delayTime.value = 60 / bpm * 0.5;
    ch.pingL.channelCount = ch.pingR.channelCount = 1;
    ch.pingL.channelCountMode = ch.pingR.channelCountMode = "explicit";
    ch.pingRetL = c.createGain(); ch.pingRetR = c.createGain();
    ch.pingRetL.gain.value = ch.pingRetR.gain.value = 0.35;
    ch.pingStereo = c.createChannelMerger(2);
    ch.pingEntrada.connect(ch.pingL); ch.pingL.connect(ch.pingRetL); ch.pingRetL.connect(ch.pingR);
    ch.pingR.connect(ch.pingRetR); ch.pingRetR.connect(ch.pingL);
    ch.pingL.connect(ch.pingStereo, 0, 0); ch.pingR.connect(ch.pingStereo, 0, 1);
    ch.pingStereo.connect(g.soma);
    ch.duck = c.createGain();
    ch.volume = c.createGain();
    ch.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    ch.eco = c.createGain(); ch.reverb = c.createGain();
    ch.medidor = c.createAnalyser(); ch.medidor.fftSize = 256;
    ch.entrada.connect(ch.grave); ch.grave.connect(ch.medio); ch.medio.connect(ch.agudo); ch.agudo.connect(ch.filtro);
    ch.filtro.connect(ch.drive);
    ch.drive.connect(ch.bitsSeco); ch.bitsSeco.connect(ch.bitsSaida);
    ch.drive.connect(ch.bits); ch.bits.connect(ch.bitsMolhado); ch.bitsMolhado.connect(ch.bitsSaida);
    ch.bitsSaida.connect(ch.duck); ch.bitsSaida.connect(ch.chorusDelay); ch.chorusDelay.connect(ch.chorusNivel); ch.chorusNivel.connect(ch.duck);
    ch.duck.connect(ch.volume); ch.volume.connect(ch.pan);
    ch.pan.connect(g.soma); ch.pan.connect(ch.pingEntrada); ch.pan.connect(ch.eco); ch.pan.connect(ch.reverb); ch.pan.connect(ch.medidor);
    ch.eco.connect(g.ecoEntrada); ch.reverb.connect(g.reverbEntrada);
    ajustarCanal(c, ch, f);
    return ch;
  }
  function ajustarCanal(c, ch, f) {
    const m = f.mix, agora = c.currentTime;
    const alvo = (p, v) => p.setTargetAtTime(v, agora, 0.015);
    alvo(ch.grave.gain, m.eq.grave); alvo(ch.medio.gain, m.eq.medio); alvo(ch.agudo.gain, m.eq.agudo);
    ch.filtro.type = m.filtro.tipo;
    alvo(ch.filtro.frequency, m.filtro.freq); alvo(ch.filtro.Q, m.filtro.q);
    ch.drive.curve = m.drive > 0.001 ? curva(m.drive) : null;
    alvo(ch.volume.gain, m.volume * (m.drive > 0 ? 1 - m.drive * 0.35 : 1));
    if (ch.pan.pan) alvo(ch.pan.pan, m.pan);
    alvo(ch.eco.gain, m.eco * 0.8); alvo(ch.reverb.gain, m.reverb);
    alvo(ch.bitsSeco.gain, 1 - (m.bitcrusher || 0)); alvo(ch.bitsMolhado.gain, m.bitcrusher || 0);
    alvo(ch.chorusNivel.gain, (m.chorus || 0) * 0.65); alvo(ch.pingEntrada.gain, (m.pingpong || 0) * 0.65);
  }
  function montarGrafo(c, proj) {
    const g = { c, canais: new Map() };
    g.soma = c.createGain();
    g.cola = c.createDynamicsCompressor();
    g.volume = c.createGain();
    g.limitador = c.createDynamicsCompressor();
    g.limitador.threshold.value = -1.5; g.limitador.knee.value = 0; g.limitador.ratio.value = 20; g.limitador.attack.value = 0.002; g.limitador.release.value = 0.12;
    g.analisador = c.createAnalyser(); g.analisador.fftSize = 2048; g.analisador.smoothingTimeConstant = 0.75;
    // Depois do limitador, um corte suave pega o resto dos picos (o compressor do navegador deixa passar o ataque).
    g.teto = c.createWaveShaper(); g.teto.curve = curvaTeto(); g.teto.oversample = "4x";
    g.soma.connect(g.cola); g.cola.connect(g.volume); g.volume.connect(g.limitador); g.limitador.connect(g.teto); g.teto.connect(g.analisador); g.analisador.connect(c.destination);
    // Eco sincronizado ao andamento (colcheia pontuada), com agudos caindo a cada repetição.
    g.ecoEntrada = c.createGain(); g.eco = c.createDelay(4); g.ecoRetorno = c.createGain(); g.ecoTom = c.createBiquadFilter();
    g.ecoTom.type = "lowpass"; g.ecoTom.frequency.value = 4500; g.ecoRetorno.gain.value = 0.38;
    g.ecoEntrada.connect(g.eco); g.eco.connect(g.ecoTom); g.ecoTom.connect(g.ecoRetorno); g.ecoRetorno.connect(g.eco); g.ecoTom.connect(g.soma);
    g.reverbEntrada = c.createGain(); g.reverb = c.createConvolver(); g.reverb.buffer = impulso(c);
    g.reverbEntrada.connect(g.reverb); g.reverb.connect(g.soma);
    g.metronomo = c.createGain(); g.metronomo.gain.value = 0.5; g.metronomo.connect(c.destination);
    sincronizar(g, proj);
    return g;
  }
  function sincronizar(g, proj) {
    if (!g || !proj) return;
    const c = g.c;
    const ids = new Set(proj.faixas.map(f => f.id));
    for (const [id, ch] of g.canais) if (!ids.has(id)) { try { ch.chorusLfo.stop(); ch.chorusLfo.disconnect(); ch.pan.disconnect(); ch.pingStereo.disconnect(); ch.entrada.disconnect(); } catch (e) { /* já desligado */ } g.canais.delete(id); }
    for (const f of proj.faixas) {
      if (g.canais.has(f.id)) ajustarCanal(c, g.canais.get(f.id), f);
      else {
        const ch = montarCanal(c, g, f, proj.bpm);
        if (c === ctx && T.tocando) { ch.sessao = c.createGain(); ch.sessao.connect(ch.entrada); }
        g.canais.set(f.id, ch);
      }
    }
    for (const ch of g.canais.values()) {
      const tempo = 60 / proj.bpm * 0.5;
      ch.pingL.delayTime.setTargetAtTime(tempo, c.currentTime, 0.05);
      ch.pingR.delayTime.setTargetAtTime(tempo, c.currentTime, 0.05);
    }
    const m = proj.master;
    g.cola.threshold.value = -6 - m.cola * 18; g.cola.ratio.value = 1.5 + m.cola * 3; g.cola.attack.value = 0.02; g.cola.release.value = 0.2; g.cola.knee.value = 8;
    g.volume.gain.setTargetAtTime(m.volume, c.currentTime, 0.02);
    g.limitador.ratio.value = m.limitador ? 20 : 1;
    g.eco.delayTime.setTargetAtTime(60 / proj.bpm * 0.75, c.currentTime, 0.05);
  }

  // ---------- tocar um evento ----------
  function estadoDe(mapa, faixaId) { if (!mapa.has(faixaId)) mapa.set(faixaId, { grupos: {}, ultima: null }); return mapa.get(faixaId); }
  function tocarEvento(g, mapaEstado, proj, ev, quando, sp, sorte = Math.random) {
    if (ev.p < 1 && sorte() > ev.p) return;
    const f = MODEL.acharFaixa(proj, ev.faixaId);
    const ch = f && g.canais.get(f.id);
    if (!ch) return;
    const est = estadoDe(mapaEstado, f.id);
    const dur = ev.dur * sp;
    const destino = ch.sessao || ch.entrada;
    if (f.tipo === "synth") INSTR.tocarSynth(g.c, destino, f.synth || INSTR.presetDe(f.preset), ev.nota + f.ajustes.afinacao, quando, dur, ev.vel, est);
    else {
      const a = SONS.amostraPara(f, ev.nota);
      INSTR.tocarAmostra(g.c, destino, SONS.bufferPronto(a.id), { ...f, raiz: a.raiz }, ev.nota, quando, f.tipo === "bateria" ? null : dur, ev.vel, est);
    }
    if (f.mix.fonteDuck) abaixar(g, proj, quando, ev.vel);
  }
  // Sidechain: as faixas com "duck" abaixam no instante em que a fonte toca.
  function abaixar(g, proj, quando, vel) {
    for (const f of proj.faixas) {
      if (!(f.mix.duck > 0)) continue;
      const ch = g.canais.get(f.id); if (!ch) continue;
      const p = ch.duck.gain, prof = 1 - f.mix.duck * Math.min(1, vel + 0.2);
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(quando); else p.cancelScheduledValues(quando);
      p.setTargetAtTime(prof, quando, 0.004);
      p.setTargetAtTime(1, quando + 0.03, 0.09);
    }
  }
  function tocarClipe(g, proj, clipe, quando, desdeSeg = 0) {
    const f = MODEL.acharFaixa(proj, clipe.faixaId), ch = f && g.canais.get(f.id), buf = SONS.bufferPronto(clipe.som);
    if (!ch || !buf) return null;
    const vis = MODEL.faixasAudiveis(proj);
    if (!vis.has(f.id)) return null;
    const dur = clipe.duracao - desdeSeg;
    if (dur <= 0.005) return null;
    const s = g.c.createBufferSource(), a = g.c.createGain();
    s.buffer = buf; a.gain.value = clipe.ganho;
    s.connect(a); a.connect(ch.sessao || ch.entrada);
    s.start(quando, clipe.corte + desdeSeg, dur);
    return s;
  }
  function clique(g, quando, forte) {
    const o = g.c.createOscillator(), a = g.c.createGain();
    o.frequency.value = forte ? 1760 : 1175;
    a.gain.setValueAtTime(0.0001, quando); a.gain.exponentialRampToValueAtTime(forte ? 0.9 : 0.5, quando + 0.001); a.gain.exponentialRampToValueAtTime(0.0001, quando + 0.05);
    o.connect(a); a.connect(g.metronomo); o.start(quando); o.stop(quando + 0.06);
  }

  // ---------- agendador ----------
  let fontesClipes = [];
  function comprimento(proj) {
    return T.modo === "musica" ? MODEL.duracaoMusica(proj) : MODEL.padraoAtual(proj).passos;
  }
  function agendar() {
    const proj = APP.proj, sp = MODEL.segPorPasso(proj.bpm);
    while (T.proxTempo < ctx.currentTime + LOOKAHEAD) {
      const total = comprimento(proj);
      if (T.passo >= total) {
        if (T.modo === "musica" && !T.repetir) { pararEm(T.proxTempo); return; }
        T.passo = 0;
      }
      const s = T.passo, t = T.proxTempo;
      const evs = T.modo === "musica" ? MODEL.eventosDaMusica(proj, s, s + 1) : MODEL.eventosDoPadrao(proj, MODEL.padraoAtual(proj), s, s + 1);
      for (const ev of evs) tocarEvento(grafo, estadoVozes, proj, ev, t + (ev.passo - s) * sp, sp);
      if (T.modo === "musica") {
        for (const c of proj.clipes) {
          if (c.inicio >= s && c.inicio < s + 1) { const f = tocarClipe(grafo, proj, c, t + (c.inicio - s) * sp); if (f) fontesClipes.push(f); }
        }
      }
      if ((PREFS.metronomo || T.contando) && s % 4 === 0) clique(grafo, t, s % 16 === 0);
      T.ancora.push({ tempo: t, passo: s });
      if (T.ancora.length > 64) T.ancora.shift();
      T.proxTempo += sp;
      T.passo++;
    }
  }
  function iniciarClipesNoMeio(proj, passoInicial, quando) {
    const sp = MODEL.segPorPasso(proj.bpm);
    for (const c of proj.clipes) {
      const desde = (passoInicial - c.inicio) * sp;
      if (passoInicial > c.inicio && desde < c.duracao) { const f = tocarClipe(grafo, proj, c, quando, desde); if (f) fontesClipes.push(f); }
    }
  }
  async function tocar(opcoes = {}) {
    await acordar();
    const proj = APP.proj;
    await SONS.prepararProjeto(proj);
    if (T.tocando) parar();
    sincronizar(grafo, proj);
    T.modo = opcoes.modo || proj.modo;
    T.repetir = opcoes.repetir ?? true;
    T.passo = Math.max(0, Math.floor(opcoes.desde ?? 0));
    if (T.passo >= comprimento(proj)) T.passo = 0;
    T.proxTempo = ctx.currentTime + 0.06;
    T.ancora = [];
    estadoVozes = new Map();
    fontesClipes = [];
    // Cada vez que toca, as vozes entram por um ganho novo por faixa: parar fecha esse ganho
    // e tudo o que já estava agendado (notas longas, clipes) some junto, sem estalo.
    for (const ch of grafo.canais.values()) { ch.sessao = ctx.createGain(); ch.sessao.connect(ch.entrada); }
    if (T.modo === "musica") iniciarClipesNoMeio(proj, T.passo, T.proxTempo);
    T.tocando = true;
    agendar();
    T.timer = setInterval(agendar, INTERVALO);
    document.body.classList.add("tocando");
    return T.proxTempo;
  }
  function pararEm(quando) {
    clearInterval(T.timer); T.timer = null;
    T.tocando = false;
    setTimeout(() => { if (!T.tocando) { document.body.classList.remove("tocando"); if (aoTocarPasso) aoTocarPasso(null); } }, Math.max(0, (quando - ctx.currentTime) * 1000));
  }
  function parar() {
    if (!ctx) return;
    clearInterval(T.timer); T.timer = null;
    const eraTocando = T.tocando;
    T.tocando = false;
    const agora = ctx.currentTime;
    for (const ch of grafo.canais.values()) {
      const s = ch.sessao; if (!s) continue;
      ch.sessao = null;
      s.gain.setTargetAtTime(0, agora, 0.008);
      setTimeout(() => { try { s.disconnect(); } catch (e) { /* já desligado */ } }, 250);
    }
    for (const f of fontesClipes) { try { f.stop(agora + 0.03); } catch (e) { /* já parou */ } }
    fontesClipes = [];
    document.body.classList.remove("tocando");
    if (eraTocando && aoTocarPasso) aoTocarPasso(null);
  }
  // Posição tocando agora (passo fracionário), descontando a latência de saída.
  function posicao() {
    if (!T.tocando || !ctx) return null;
    const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const agora = ctx.currentTime - lat;
    let a = null;
    for (const x of T.ancora) if (x.tempo <= agora) a = x;
    if (!a) return null;
    const sp = MODEL.segPorPasso(APP.proj.bpm);
    return { passo: a.passo + Math.min(1, (agora - a.tempo) / sp), modo: T.modo };
  }

  // ---------- prévia e notas ao vivo ----------
  const mapaPrevia = new Map();
  async function previa(faixaId, nota = 60, vel = 0.9) {
    await acordar();
    const f = MODEL.acharFaixa(APP.proj, faixaId); if (!f) return;
    if (f.som) await SONS.prepararSom(f.som).catch(() => null);
    sincronizar(grafo, APP.proj);
    const sp = MODEL.segPorPasso(APP.proj.bpm);
    tocarEvento(grafo, mapaPrevia, APP.proj, { faixaId, nota, vel, dur: f.tipo === "bateria" ? 1 : 2, p: 1 }, ctx.currentTime + 0.005, sp);
  }
  async function previaSom(somId) {
    await acordar();
    const b = await SONS.buffer(somId);
    const s = ctx.createBufferSource(), a = ctx.createGain();
    s.buffer = b; a.gain.value = 0.8; s.connect(a); a.connect(grafo.soma); s.start();
    previaSom.ultima && previaSom.ultima.stop();
    previaSom.ultima = s;
    return s;
  }
  async function iniciarNota(faixaId, nota, vel = 0.85) {
    await acordar();
    const f = MODEL.acharFaixa(APP.proj, faixaId); if (!f) return;
    if (f.som) await SONS.prepararSom(f.som).catch(() => null);
    const ch = grafo.canais.get(f.id); if (!ch) { sincronizar(grafo, APP.proj); }
    const canal = grafo.canais.get(f.id); if (!canal) return;
    const est = estadoDe(mapaPrevia, f.id), quando = ctx.currentTime + 0.003;
    let voz;
    if (f.tipo === "synth") voz = INSTR.tocarSynth(ctx, canal.entrada, f.synth || INSTR.presetDe(f.preset), nota + f.ajustes.afinacao, quando, null, vel, est);
    else { const a = SONS.amostraPara(f, nota); voz = INSTR.tocarAmostra(ctx, canal.entrada, SONS.bufferPronto(a.id), { ...f, raiz: a.raiz }, nota, quando, f.tipo === "bateria" ? null : 30, vel, est); }
    vivas.set(`${faixaId}:${nota}`, { voz, f });
  }
  function soltarNota(faixaId, nota) {
    const k = `${faixaId}:${nota}`, v = vivas.get(k);
    if (!v || !ctx) return;
    vivas.delete(k);
    if (v.f.tipo === "synth") INSTR.soltar(v.voz, ctx.currentTime);
    else if (v.f.tipo === "sampler" && v.voz) { v.voz.amp.gain.cancelScheduledValues(ctx.currentTime); v.voz.amp.gain.setTargetAtTime(0, ctx.currentTime, v.f.ajustes.liberacao / 4); }
  }

  // ---------- exportação (renderização offline) ----------
  /*
   * opcoes: { modo: "musica"|"padrao", repeticoes, faixas: Set|null (stem), taxa, cauda }
   * Retorna um AudioBuffer estéreo.
   */
  async function renderizar(opcoes = {}) {
    const proj = APP.proj;
    await SONS.prepararProjeto(proj);
    const modo = opcoes.modo || proj.modo;
    const taxa = opcoes.taxa || 44100;
    const sp = MODEL.segPorPasso(proj.bpm);
    const padrao = MODEL.padraoAtual(proj);
    const repeticoes = opcoes.repeticoes || 1;
    const passos = modo === "musica" ? MODEL.duracaoMusica(proj) : padrao.passos * repeticoes;
    const cauda = opcoes.cauda ?? 2.5;
    const seg = passos * sp + cauda;
    // Para stems: a projeção com só as faixas pedidas audíveis (o resto mudo, mas efeitos intactos).
    const p = opcoes.faixas ? JSON.parse(JSON.stringify(proj)) : proj;
    if (opcoes.faixas) for (const f of p.faixas) { f.mix.solo = false; f.mix.mudo = !opcoes.faixas.has(f.id); }
    const off = new OfflineAudioContext(2, Math.ceil(seg * taxa), taxa);
    const g = montarGrafo(off, p);
    g.metronomo.disconnect();
    const est = new Map();
    let semente = 1;
    const sorte = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const inicio = 0.02;
    if (modo === "musica") {
      for (const ev of MODEL.eventosDaMusica(p, 0, passos)) tocarEvento(g, est, p, ev, inicio + ev.passo * sp, sp, sorte);
      for (const c of p.clipes) tocarClipe(g, p, c, inicio + c.inicio * sp);
    } else {
      for (let r = 0; r < repeticoes; r++) for (const ev of MODEL.eventosDoPadrao(p, MODEL.padraoAtual(p), 0, padrao.passos, r * padrao.passos)) tocarEvento(g, est, p, ev, inicio + ev.passo * sp, sp, sorte);
    }
    const buf = limitarArquivo(await off.startRendering());
    return aparaCauda(buf, Math.ceil((inicio + passos * sp) * taxa));
  }
  // Corta o silêncio do fim da cauda (mantém a música inteira).
  function aparaCauda(buf, minimo) {
    let fim = buf.length;
    const l = buf.getChannelData(0), r = buf.getChannelData(1);
    while (fim > minimo && Math.abs(l[fim - 1]) < 1e-4 && Math.abs(r[fim - 1]) < 1e-4) fim--;
    if (fim >= buf.length - 1) return buf;
    const out = new AudioBuffer({ length: fim, numberOfChannels: 2, sampleRate: buf.sampleRate });
    out.copyToChannel(l.subarray(0, fim), 0); out.copyToChannel(r.subarray(0, fim), 1);
    return out;
  }

  // ---------- gravação do microfone ----------
  const G = { stream: null, rec: null, partes: [], inicioCtx: 0, passoInicial: 0, faixaId: null };
  async function gravar(faixaId, desde) {
    await acordar();
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error("Este navegador não grava áudio.");
    G.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    G.partes = []; G.faixaId = faixaId;
    G.rec = new MediaRecorder(G.stream);
    G.rec.ondataavailable = e => { if (e.data && e.data.size) G.partes.push(e.data); };
    const comecou = new Promise(ok => { G.rec.onstart = () => ok(ctx.currentTime); });
    const contagem = PREFS.contagem ? 16 : 0;
    T.contando = contagem > 0;
    const inicioTransporte = await tocar({ modo: "musica", desde: Math.max(0, desde - contagem), repetir: false });
    G.passoInicial = Math.max(0, desde - contagem);
    G.transporte = inicioTransporte;
    G.rec.start();
    G.inicioCtx = await comecou;
    T.gravando = true;
    document.body.classList.add("gravando");
    setTimeout(() => { T.contando = false; }, contagem * MODEL.segPorPasso(APP.proj.bpm) * 1000);
  }
  async function pararGravacao() {
    if (!G.rec) return null;
    const fim = new Promise(ok => { G.rec.onstop = ok; });
    G.rec.stop(); await fim;
    G.stream.getTracks().forEach(t => t.stop());
    parar();
    T.gravando = false; T.contando = false;
    document.body.classList.remove("gravando");
    const blob = new Blob(G.partes, { type: G.rec.mimeType || "audio/webm" });
    G.rec = null;
    if (!blob.size) return null;
    const buf = await SONS.decodificar(await blob.arrayBuffer());
    const sp = MODEL.segPorPasso(APP.proj.bpm);
    // Onde a gravação caiu na música: atraso entre o transporte e o gravador, menos a latência do aparelho.
    const atraso = (G.inicioCtx - G.transporte) - (PREFS.latenciaGravacao || 0) / 1000;
    let inicio = G.passoInicial + atraso / sp, corte = 0;
    if (inicio < 0) { corte = -inicio * sp; inicio = 0; }
    return { buf, inicio, corte, faixaId: G.faixaId };
  }

  return {
    ctx: ctxAudio, acordar, tocar, parar, posicao, previa, previaSom, iniciarNota, soltarNota, renderizar, gravar, pararGravacao,
    sincronizar: () => grafo && sincronizar(grafo, APP.proj),
    get tocando() { return T.tocando; }, get gravando() { return T.gravando; }, get modo() { return T.modo; },
    get analisador() { return grafo && grafo.analisador; },
    medidor: id => grafo && grafo.canais.get(id) && grafo.canais.get(id).medidor,
    set aoTocarPasso(fn) { aoTocarPasso = fn; },
  };
})();
