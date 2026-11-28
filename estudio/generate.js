"use strict";
/*
 * generate.js — geradores de ideias, PUROS (dependem só de THEORY e MODEL).
 *
 * Cada estilo descreve: andamento, swing, kit (papel → som da biblioteca) e
 * regras de batida com variação aleatória controlada por semente. O gerador
 * nunca apaga faixa do usuário: reaproveita a faixa que já tem o mesmo papel
 * e só cria as que faltam. O resultado é ponto de partida, não música pronta.
 */
(function (root) {
  const T = root.THEORY || (typeof require !== "undefined" ? require("./theory.js") : null);
  const M = root.MODEL || (typeof require !== "undefined" ? require("./model.js") : null);

  // Semente → números previsíveis (mesma semente, mesma batida: dá para voltar a uma ideia).
  function rng(semente) {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const escolher = (r, lista) => lista[Math.floor(r() * lista.length)];

  // Papel → nome da faixa e cor. "som" vem do kit de cada estilo.
  const PAPEIS = {
    kick: { nome: "Kick", cor: "#ff4d6d" }, caixa: { nome: "Caixa", cor: "#ffd166" }, palma: { nome: "Palma", cor: "#f8961e" },
    chimbal: { nome: "Chimbal", cor: "#4cc9f0" }, aberto: { nome: "Chimbal aberto", cor: "#4895ef" },
    perc: { nome: "Percussão", cor: "#06d6a0" }, perc2: { nome: "Percussão 2", cor: "#43aa8b" }, efeito: { nome: "Efeito", cor: "#b388eb" },
    baixo: { nome: "Baixo", cor: "#f72585" }, acordes: { nome: "Acordes", cor: "#90be6d" }, melodia: { nome: "Melodia", cor: "#a0c4ff" },
  };

  // Padrões em texto: um caractere por passo. x = forte, o = médio, . = vazio,
  // 2/3/4 = repique, ? = 50% de chance. Variações são sorteadas por compasso.
  const ESTILOS = {
    trap: {
      nome: "Trap", bpm: [136, 150], swing: 0, escala: "menor", passos: 32,
      kit: { kick: "trap/kick", caixa: "trap/clap", chimbal: "trap/hat-fechado", aberto: "trap/hat-aberto", perc: "trap/snap" },
      baixo: { tipo: "sampler", som: "trap/808-longo", raiz: 29, segueKick: true, oitava: 36, glide: 0.35 },
      acordes: { preset: "Sino Escuro", ritmo: "longo" }, melodia: { preset: "Pluck", densidade: 0.35 },
      batida: {
        kick: ["x.........x.....x......x..x.....", "x......x..x.....x.........x..x..", "x.........x..x..x.....x.........", "x.....x...x.....x..x......x....."],
        caixa: ["........x...............x.......", "........x...............x......?"],
        chimbal: ["x.x.x.x.x.x.3.x.x.x.x.x.x.2.4.x.", "x.x.x.x.x3x.x.x.x.x.x.x.x.x.3.3.", "x.xox.xox.x.2.x.x.xox.x.x.x.4.x."],
        aberto: ["..............x...............x.", "................................", "......x.................?......."],
        perc: ["...........?..........?.........", "................................"],
      },
    },
    drill: {
      nome: "Drill", bpm: [140, 146], swing: 0, escala: "frigio", passos: 32,
      kit: { kick: "trap/kick", caixa: "trap/snare", chimbal: "trap/hat-fechado", aberto: "trap/hat-aberto", perc: "trap/rim" },
      baixo: { tipo: "sampler", som: "trap/808-distorcido", raiz: 29, segueKick: true, oitava: 36, glide: 0.6 },
      acordes: { preset: "Pad Escuro", ritmo: "longo" }, melodia: { preset: "Sino Escuro", densidade: 0.3 },
      batida: {
        kick: ["x.........x.......x.....x....x..", "x.....x.........x...x.......x..."],
        caixa: ["........x..............x..x.....", "........x.................x....."],
        chimbal: ["x..x..x.x..x..x.x..x..x.x.3x..x.", "x..x..x...x..x..x..x..x...x.3.x."],
        perc: ["...?..........?...........?.....", "................................"],
      },
    },
    boombap: {
      nome: "Boom Bap", bpm: [86, 94], swing: 0.28, escala: "dorico", passos: 32,
      kit: { kick: "boombap/kick", caixa: "boombap/snare", chimbal: "boombap/hat", aberto: "boombap/hat-aberto", perc: "boombap/shaker" },
      baixo: { tipo: "sampler", som: "instrumentos/baixo-c2", raiz: 36, segueKick: true, oitava: 36 },
      acordes: { sampler: "instrumentos/piano-c4", raiz: 60, ritmo: "picado" }, melodia: { preset: "Pluck", densidade: 0.25 },
      batida: {
        kick: ["x......x..x.....x.....x...x.....", "x.......x.x.....x......x..x...x.", "x..x......x.....x.x.......x....."],
        caixa: ["....x.......x.......x.......x...", "....x.......x.......x.......x..o"],
        chimbal: ["x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.", "x.x.x.x.x.x.x.xox.x.x.x.x.x.x.x."],
        aberto: ["..............x...............?."],
        perc: ["..o...o...o...o...o...o...o...o."],
      },
    },
    funk: {
      nome: "Funk BR (tamborzão)", bpm: [128, 135], swing: 0, escala: "menor", passos: 16,
      kit: { kick: "funk/kick", caixa: "funk/clap", chimbal: "funk/chimbal", perc: "funk/tamborzao", perc2: "funk/atabaque-agudo", efeito: "funk/apito" },
      baixo: { tipo: "synth", preset: "Grave Funk", segueKick: true, oitava: 36 },
      acordes: { preset: "Metais", ritmo: "picado" }, melodia: { preset: "Lead Serra", densidade: 0.3 },
      batida: {
        kick: ["x..x..x...x..x..", "x..x..x...x..x.x", "x..x..x...x.x.x."],
        caixa: ["....x.......x...", "....x.......x..o"],
        chimbal: ["x.x.x.x.x.x.x.x.", "x.oxx.oxx.oxx.ox"],
        perc: ["x..x..x...x..x..", "x..x..x.x.x..x.."],
        perc2: ["..x.....?.x.....", "..x...x...x...x."],
        efeito: ["................", "x...............", "................"],
      },
    },
    reggaeton: {
      nome: "Reggaeton (dembow)", bpm: [90, 98], swing: 0, escala: "menor", passos: 16,
      kit: { kick: "house/kick", caixa: "trap/snare", chimbal: "house/hat-fechado", perc: "percussao/conga-alta", perc2: "funk/tamborim" },
      baixo: { tipo: "synth", preset: "Baixo Sub", segueKick: true, oitava: 36 },
      acordes: { preset: "Pluck", ritmo: "dembow" }, melodia: { preset: "Flauta Synth", densidade: 0.35 },
      batida: {
        kick: ["x...x...x...x..."],
        caixa: ["...x..x....x..x.", "...x..x....x..xo"],
        chimbal: ["x.x.x.x.x.x.x.x.", "xoxoxoxoxoxoxoxo"],
        perc: ["......x.......x.", "..?...x...?...x."],
        perc2: ["?...............", "................"],
      },
    },
    house: {
      nome: "House", bpm: [120, 126], swing: 0.08, escala: "menor", passos: 16,
      kit: { kick: "house/kick", caixa: "house/clap", chimbal: "house/hat-fechado", aberto: "house/hat-aberto", perc: "percussao/shaker", efeito: "house/ride" },
      baixo: { tipo: "synth", preset: "Baixo House", offbeat: true, oitava: 36 },
      acordes: { preset: "Stab", ritmo: "contratempo" }, melodia: { preset: "Lead Serra", densidade: 0.25 },
      batida: {
        kick: ["x...x...x...x..."],
        caixa: ["....x.......x...", "....x.......x..?"],
        chimbal: ["..x...x...x...x.", "x.x.x.x.x.x.x.x."],
        aberto: ["..x...x...x...x."],
        perc: ["oxoxoxoxoxoxoxox", "o.o.o.o.o.o.o.o."],
        efeito: ["................", "x.x.x.x.x.x.x.x."],
      },
    },
    lofi: {
      nome: "Lo-fi", bpm: [72, 85], swing: 0.35, escala: "dorico", passos: 32,
      kit: { kick: "lofi/kick", caixa: "lofi/snare", chimbal: "lofi/hat", perc: "lofi/vassourinha" },
      baixo: { tipo: "sampler", som: "instrumentos/baixo-c2", raiz: 36, segueKick: true, oitava: 36 },
      acordes: { sampler: "instrumentos/eletrico-c4", raiz: 60, ritmo: "longo", setima: true }, melodia: { sampler: "instrumentos/sino-c5", raiz: 72, densidade: 0.2 },
      batida: {
        kick: ["x.......x.x.....x......x..x.....", "x......x..x.....x.........x....."],
        caixa: ["....x.......x.......x.......x...", "....x.......x.......x.....o.x..."],
        chimbal: ["o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.", "o.ooo.o.o.o.o.ooo.o.o.o.o.o.o.o."],
        perc: ["....?.......x.......?.......x..."],
      },
    },
    afro: {
      nome: "Afrobeat", bpm: [104, 112], swing: 0.12, escala: "maior", passos: 16,
      kit: { kick: "house/kick", caixa: "trap/rim", chimbal: "percussao/shaker", perc: "percussao/conga-alta", perc2: "percussao/conga-baixa", efeito: "percussao/cowbell" },
      baixo: { tipo: "synth", preset: "Baixo Sub", segueKick: true, oitava: 36 },
      acordes: { preset: "Piano Elétrico Synth", ritmo: "picado" }, melodia: { preset: "Pluck", densidade: 0.35 },
      batida: {
        kick: ["x.....x...x.....", "x.....x...x...x."],
        caixa: ["...x..x....x..x.", "...x....x..x..x."],
        chimbal: ["xoxoxoxoxoxoxoxo"],
        perc: ["..x...x...x.x...", "..x..x....x..x.."],
        perc2: ["x.......x...?...", "x.......x.....x."],
        efeito: ["x...x...x...x...", "................"],
      },
    },
    pagode: {
      nome: "Samba / Pagode", bpm: [96, 104], swing: 0.15, escala: "maior", passos: 16,
      kit: { kick: "funk/atabaque-grave", caixa: "percussao/pandeiro", chimbal: "funk/tamborim", perc: "funk/agogo-alto", perc2: "funk/agogo-baixo", efeito: "funk/cuica" },
      baixo: { tipo: "sampler", som: "instrumentos/baixo-c2", raiz: 36, segueKick: true, oitava: 36 },
      acordes: { sampler: "instrumentos/corda-c4", raiz: 60, ritmo: "picado" }, melodia: { preset: "Flauta Synth", densidade: 0.3 },
      batida: {
        kick: ["........x.......", "......x.x......."],
        caixa: ["xoxoxooxxoxoxoox", "xooxxoxoxooxxoxo"],
        chimbal: ["x.xx.x.x.xx.x.x.", "x.x.x.xx.x.x.xx."],
        perc: ["x.....x.........", "x.......x......."],
        perc2: ["...x.....x......", "....x.....x....."],
        efeito: ["..........x.x...", "................"],
      },
    },
    pop: {
      nome: "Pop", bpm: [100, 118], swing: 0, escala: "maior", passos: 16,
      kit: { kick: "house/kick", caixa: "house/snare", palma: "trap/clap", chimbal: "house/hat-fechado", aberto: "house/hat-aberto" },
      baixo: { tipo: "synth", preset: "Baixo Sub", segueKick: true, oitava: 36 },
      acordes: { preset: "Pad Quente", ritmo: "longo" }, melodia: { preset: "Pluck", densidade: 0.35 },
      batida: {
        kick: ["x.......x.x.....", "x.....x.x.......", "x.......x...x..."],
        caixa: ["....x.......x..."],
        palma: ["....x.......x...", "............x..."],
        chimbal: ["x.x.x.x.x.x.x.x.", "xoxoxoxoxoxoxoxo"],
        aberto: ["..............x.", "................"],
      },
    },
  };

  // "x..o3?" → células do modelo.
  function lerTexto(t, passos) {
    const out = [];
    for (let i = 0; i < Math.min(passos, t.length); i++) {
      const ch = t[i];
      if (ch === ".") continue;
      const c = { i, v: 1, r: 1, p: 1 };
      if (ch === "o") c.v = 0.6;
      else if ("234".includes(ch)) c.r = +ch;
      else if (ch === "?") c.p = 0.5;
      out.push(c);
    }
    return out;
  }
  function repetirAte(celulas, tam, passos) {
    const out = [];
    for (let o = 0; o < passos; o += tam) for (const c of celulas) if (c.i + o < passos) out.push({ ...c, i: c.i + o });
    return out;
  }
  // Pequenas variações humanas: força levemente diferente; às vezes um fantasma.
  function humanizar(celulas, r, papel) {
    return celulas.map(c => ({ ...c, v: Math.max(0.25, Math.min(1, c.v * (papel === "chimbal" ? 0.75 + r() * 0.3 : 0.92 + r() * 0.08))) }));
  }

  // Batida de um estilo: { papel: [células] } no tamanho pedido.
  function batida(estiloId, passos, semente) {
    const e = ESTILOS[estiloId]; if (!e) return {};
    const r = rng(semente);
    const out = {};
    for (const [papel, opcoes] of Object.entries(e.batida)) {
      const t = escolher(r, opcoes);
      const cel = repetirAte(lerTexto(t, t.length), t.length, passos);
      if (cel.length) out[papel] = humanizar(cel, r, papel);
    }
    return out;
  }

  // Virada: caixa acelerando nos últimos 4 passos (ou 8, em padrão longo).
  function virada(passos, r) {
    const n = passos >= 32 ? 8 : 4, out = [];
    for (let i = passos - n; i < passos; i++) if (r() < 0.75 || i >= passos - 2) out.push({ i, v: 0.5 + 0.5 * (i - (passos - n)) / n, r: i >= passos - 2 ? 2 : 1, p: 1 });
    return out;
  }

  // Harmonia: uma progressão de 4 acordes, um por compasso (ou meio, em 16 passos).
  function progressao(proj, r) {
    const modo = ["maior", "mixolidio", "pentaMaior"].includes(proj.escala) ? "maior" : "menor";
    return escolher(r, T.PROGRESSOES[modo]);
  }
  function notasDeAcordes(proj, graus, passos, ritmo, setima) {
    const porAcorde = passos / graus.length, out = [];
    graus.forEach((g, k) => {
      const ac = T.acordeDoGrau(g, proj.tonica, proj.escala === "cromatica" ? "menor" : proj.escala, 48 + 12, setima ? 4 : 3)
        .map(n => (n > 67 ? n - 12 : n)); // voicing compacto perto do Dó central
      const ini = k * porAcorde;
      let golpes;
      if (ritmo === "picado") golpes = [[0, 2], [3, 1.5], [porAcorde / 2 + 2, 1.5]];
      else if (ritmo === "contratempo") golpes = Array.from({ length: porAcorde / 4 }, (_, j) => [j * 4 + 2, 1]);
      else if (ritmo === "dembow") golpes = [[0, 2], [3, 1], [6, 2]].concat(porAcorde > 8 ? [[8, 2], [11, 1], [14, 2]] : []);
      else golpes = [[0, porAcorde]];
      for (const [o, d] of golpes) if (o < porAcorde) for (const n of ac) out.push({ i: ini + o, d: Math.min(d, porAcorde - o), n, v: 0.62 });
    });
    return out;
  }
  function notasDeBaixo(proj, graus, passos, kickCel, cfg) {
    const porAcorde = passos / graus.length, out = [];
    const raizDe = i => T.grau(graus[Math.min(graus.length - 1, Math.floor(i / porAcorde))], proj.tonica, proj.escala === "cromatica" ? "menor" : proj.escala, cfg.oitava || 36);
    if (cfg.offbeat) {
      for (let i = 2; i < passos; i += 4) out.push({ i, d: 1.5, n: raizDe(i), v: 0.85 });
    } else if (cfg.segueKick && kickCel && kickCel.length) {
      kickCel.forEach((c, k) => {
        const prox = kickCel[k + 1] ? kickCel[k + 1].i : passos;
        out.push({ i: c.i, d: Math.max(1, Math.min(prox - c.i, 8)), n: raizDe(c.i), v: 0.9 });
      });
    } else {
      for (let i = 0; i < passos; i += porAcorde) out.push({ i, d: porAcorde, n: raizDe(i), v: 0.9 });
    }
    return out;
  }
  // Melodia: motivo de 1 compasso na pentatônica do tom, repetido com variação.
  function notasDeMelodia(proj, graus, passos, densidade, r) {
    const menor = !["maior", "mixolidio", "pentaMaior"].includes(proj.escala);
    const esc = menor ? "pentaMenor" : "pentaMaior";
    const motivo = [];
    let g = Math.floor(r() * 5);
    for (let i = 0; i < 16; i++) {
      if (r() > densidade && i !== 0) continue;
      g = Math.max(0, Math.min(9, g + escolher(r, [-2, -1, -1, 0, 1, 1, 2])));
      motivo.push({ i, g, d: escolher(r, [1, 2, 2, 3, 4]) });
    }
    const out = [];
    for (let o = 0; o < passos; o += 16) {
      const varia = o > 0 && r() < 0.5;
      for (const m of motivo) {
        if (m.i + o >= passos) continue;
        const gg = varia && m === motivo[motivo.length - 1] ? m.g + escolher(r, [-1, 1, 2]) : m.g;
        out.push({ i: m.i + o, d: Math.min(m.d, passos - m.i - o), n: T.grau(gg, proj.tonica, esc, 72), v: 0.78 });
      }
    }
    // Nenhuma nota fica sobreposta à seguinte (fica monofônica e limpa).
    out.sort((a, b) => a.i - b.i);
    for (let k = 0; k + 1 < out.length; k++) out[k].d = Math.min(out[k].d, out[k + 1].i - out[k].i) || out[k].d;
    return out;
  }

  function acharOuCriarFaixa(proj, papel, criar) {
    let f = proj.faixas.find(x => x.papel === papel);
    if (!f) { f = criar(); f.papel = papel; proj.faixas.push(f); }
    return f;
  }

  /*
   * Aplica um estilo no padrão atual. opcoes.partes: quais partes gerar
   * ({bateria, baixo, acordes, melodia}). Retorna a semente usada.
   * presetDe(nome) é injetado por quem chama (instruments.js), para este
   * arquivo continuar puro.
   */
  function aplicarEstilo(proj, estiloId, opcoes = {}) {
    const e = ESTILOS[estiloId]; if (!e) return null;
    const semente = opcoes.semente ?? Math.floor(Math.random() * 1e9);
    const r = rng(semente);
    const partes = Object.assign({ bateria: true, baixo: true, acordes: true, melodia: false, andamento: true }, opcoes.partes || {});
    const presetDe = opcoes.presetDe || (() => null);
    const padrao = M.padraoAtual(proj);
    if (opcoes.ajustarTamanho !== false && padrao.passos !== e.passos && Object.keys(padrao.celulas).length + Object.keys(padrao.notas).length === 0) padrao.passos = e.passos;
    if (partes.andamento) {
      proj.bpm = Math.round(e.bpm[0] + r() * (e.bpm[1] - e.bpm[0]));
      proj.swing = e.swing;
      if (opcoes.ajustarEscala !== false) proj.escala = e.escala;
    }
    const passos = padrao.passos;
    let kickCel = null;
    if (partes.bateria) {
      const b = batida(estiloId, passos, Math.floor(r() * 1e9));
      for (const [papel, som] of Object.entries(e.kit)) {
        if (!b[papel]) continue;
        const f = acharOuCriarFaixa(proj, papel, () => M.criarFaixa("bateria", { nome: PAPEIS[papel].nome, cor: PAPEIS[papel].cor, som }));
        if (f.tipo !== "bateria") continue;
        if (opcoes.trocarSons !== false) f.som = som;
        if (papel === "aberto") f.ajustes.corte = 1;
        if (papel === "chimbal" && e.kit.aberto) f.ajustes.corte = 1;
        if (papel === "kick") f.mix.fonteDuck = estiloId === "house";
        padrao.celulas[f.id] = b[papel];
      }
      if (opcoes.virada) {
        const caixa = proj.faixas.find(x => x.papel === "caixa");
        if (caixa) {
          const fim = virada(passos, r), corte = passos - (passos >= 32 ? 8 : 4);
          padrao.celulas[caixa.id] = (padrao.celulas[caixa.id] || []).filter(c => c.i < corte).concat(fim);
        }
      }
      kickCel = b.kick || null;
    } else {
      const kf = proj.faixas.find(x => x.papel === "kick");
      kickCel = kf ? padrao.celulas[kf.id] : null;
    }
    const graus = progressao(proj, r);
    if (partes.baixo && e.baixo) {
      const cfg = e.baixo;
      const f = acharOuCriarFaixa(proj, "baixo", () => cfg.tipo === "sampler"
        ? M.criarFaixa("sampler", { nome: "808 / Baixo", cor: PAPEIS.baixo.cor, som: cfg.som, raiz: cfg.raiz })
        : M.criarFaixa("synth", { nome: "Baixo", cor: PAPEIS.baixo.cor, preset: cfg.preset, synth: presetDe(cfg.preset) }));
      if (f.tipo === "sampler" && cfg.som) { f.som = cfg.som; f.raiz = cfg.raiz; f.ajustes.glide = cfg.glide || 0; f.ajustes.liberacao = 0.12; }
      if (f.tipo === "synth" && cfg.preset) { f.preset = cfg.preset; f.synth = presetDe(cfg.preset) || f.synth; }
      if (proj.faixas.some(x => x.mix.fonteDuck)) f.mix.duck = 0.6;
      padrao.notas[f.id] = notasDeBaixo(proj, graus, passos, kickCel, cfg);
    }
    if (partes.acordes && e.acordes) {
      const cfg = e.acordes;
      const f = acharOuCriarFaixa(proj, "acordes", () => cfg.sampler
        ? M.criarFaixa("sampler", { nome: "Acordes", cor: PAPEIS.acordes.cor, som: cfg.sampler, raiz: cfg.raiz, mix: { volume: 0.55, reverb: 0.25 } })
        : M.criarFaixa("synth", { nome: "Acordes", cor: PAPEIS.acordes.cor, preset: cfg.preset, synth: presetDe(cfg.preset), mix: { volume: 0.5, reverb: 0.3 } }));
      padrao.notas[f.id] = notasDeAcordes(proj, graus, passos, cfg.ritmo, cfg.setima);
    }
    if (partes.melodia && e.melodia) {
      const cfg = e.melodia;
      const f = acharOuCriarFaixa(proj, "melodia", () => cfg.sampler
        ? M.criarFaixa("sampler", { nome: "Melodia", cor: PAPEIS.melodia.cor, som: cfg.sampler, raiz: cfg.raiz, mix: { volume: 0.5, eco: 0.25, reverb: 0.2 } })
        : M.criarFaixa("synth", { nome: "Melodia", cor: PAPEIS.melodia.cor, preset: cfg.preset, synth: presetDe(cfg.preset), mix: { volume: 0.45, eco: 0.25, reverb: 0.2 } }));
      padrao.notas[f.id] = notasDeMelodia(proj, graus, passos, cfg.densidade, r);
    }
    return semente;
  }

  const GENERATE = { ESTILOS, PAPEIS, rng, batida, lerTexto, virada, aplicarEstilo, notasDeAcordes, notasDeBaixo, notasDeMelodia };
  if (typeof module !== "undefined" && module.exports) module.exports = GENERATE; else root.GENERATE = GENERATE;
})(typeof window !== "undefined" ? window : globalThis);
