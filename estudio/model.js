"use strict";
/*
 * model.js — modelo de dados do projeto, PURO (sem DOM, sem áudio).
 *
 * Unidade de tempo: o PASSO = 1/16 de compasso 4/4 (uma semicolcheia).
 * Um compasso tem 16 passos. Segundos por passo = 60 / bpm / 4.
 *
 * Toda leitura de arquivo passa por normalizarProjeto(): o que não presta é
 * descartado sem lançar erro, e projeto de versão antiga continua abrindo.
 */
(function (root) {
  const FORMATO = "pulso-estudio";
  const VERSAO = 1;
  const PASSOS_POR_COMPASSO = 16;
  const CORES = ["#ff4d6d", "#f4a261", "#ffd166", "#06d6a0", "#4cc9f0", "#4895ef", "#b388eb", "#f72585", "#90be6d", "#43aa8b", "#f8961e", "#a0c4ff"];
  const TIPOS = ["bateria", "synth", "sampler", "audio"];

  let contador = 0;
  function uid(prefixo = "") {
    contador = (contador + 1) % 1e6;
    return prefixo + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) + contador.toString(36);
  }
  const num = (v, def, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };
  const texto = (v, def, max = 80) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : def);
  const segPorPasso = bpm => 60 / bpm / 4;

  function mixPadrao() {
    return {
      volume: 0.8, pan: 0, mudo: false, solo: false,
      eco: 0, reverb: 0, drive: 0, chorus: 0, bitcrusher: 0, pingpong: 0,
      filtro: { tipo: "lowpass", freq: 20000, q: 0.7 },
      eq: { grave: 0, medio: 0, agudo: 0 },
      duck: 0,          // quanto esta faixa abaixa quando a fonte do sidechain toca (0..1)
      fonteDuck: false, // esta faixa é a fonte do sidechain (normalmente o kick)
    };
  }
  function ajustesPadrao() {
    return { afinacao: 0, ataque: 0.002, liberacao: 0.08, inicio: 0, fim: 1, reverso: false, corte: 0, glide: 0 };
  }

  function criarFaixa(tipo = "bateria", extra = {}) {
    const f = {
      id: uid("f"), nome: extra.nome || ({ bateria: "Bateria", synth: "Synth", sampler: "Sampler", audio: "Áudio" })[tipo] || "Faixa",
      tipo: TIPOS.includes(tipo) ? tipo : "bateria",
      cor: extra.cor || CORES[Math.floor(Math.random() * CORES.length)],
      papel: extra.papel || "",     // função no estilo (kick, caixa, chimbal…) usada pelos geradores
      som: extra.som || null,       // id do som (bateria/sampler)
      raiz: extra.raiz ?? 60,       // nota MIDI em que o som foi gravado (sampler)
      preset: extra.preset || null, // nome do preset do synth
      synth: extra.synth || null,   // parâmetros do synth (ver instruments.js)
      ajustes: Object.assign(ajustesPadrao(), extra.ajustes || {}),
      mix: Object.assign(mixPadrao(), extra.mix || {}),
    };
    return f;
  }
  function criarPadrao(nome = "Padrão 1", passos = 16) {
    return { id: uid("p"), nome, passos, celulas: {}, notas: {} };
  }
  function criarProjeto(nome = "Projeto sem nome") {
    const p = criarPadrao("Padrão 1", 16);
    const agora = new Date().toISOString();
    return {
      formato: FORMATO, versao: VERSAO, id: uid("proj"), nome, criadoEm: agora, alteradoEm: agora,
      bpm: 120, swing: 0, tonica: 0, escala: "menor",
      faixas: [], padroes: [p], padraoAtual: p.id,
      arranjo: [], clipes: [],
      master: { volume: 0.85, limitador: true, cola: 0.3 },
      modo: "padrao",
    };
  }

  // ---------- normalização (leitura de arquivo e de armazenamento) ----------
  function normalizarCelula(c) {
    if (!c || !Number.isFinite(+c.i)) return null;
    return { i: Math.round(num(c.i, 0, 0, 255)), v: num(c.v, 1, 0.05, 1), r: Math.round(num(c.r, 1, 1, 4)), p: num(c.p, 1, 0.05, 1) };
  }
  function normalizarNota(n) {
    if (!n || !Number.isFinite(+n.i) || !Number.isFinite(+n.n)) return null;
    return { i: num(n.i, 0, 0, 255), d: num(n.d, 1, 0.25, 256), n: Math.round(num(n.n, 60, 0, 127)), v: num(n.v, 0.85, 0.05, 1) };
  }
  function normalizarFaixa(f) {
    if (!f || typeof f !== "object") return null;
    const base = criarFaixa(TIPOS.includes(f.tipo) ? f.tipo : "bateria");
    base.id = texto(f.id, base.id, 40);
    base.nome = texto(f.nome, base.nome, 40);
    base.cor = /^#[0-9a-f]{6}$/i.test(f.cor) ? f.cor : base.cor;
    base.papel = typeof f.papel === "string" ? f.papel.slice(0, 20) : "";
    base.som = typeof f.som === "string" ? f.som.slice(0, 120) : null;
    base.raiz = Math.round(num(f.raiz, 60, 0, 127));
    base.preset = typeof f.preset === "string" ? f.preset.slice(0, 40) : null;
    base.synth = f.synth && typeof f.synth === "object" ? JSON.parse(JSON.stringify(f.synth)) : null;
    const a = f.ajustes || {};
    base.ajustes = {
      afinacao: num(a.afinacao, 0, -24, 24), ataque: num(a.ataque, 0.002, 0, 2), liberacao: num(a.liberacao, 0.08, 0.005, 4),
      inicio: num(a.inicio, 0, 0, 0.99), fim: num(a.fim, 1, 0.01, 1), reverso: !!a.reverso, corte: Math.round(num(a.corte, 0, 0, 4)), glide: num(a.glide, 0, 0, 1),
    };
    const m = f.mix || {};
    const filtro = m.filtro || {};
    const eq = m.eq || {};
    base.mix = {
      volume: num(m.volume, 0.8, 0, 1.5), pan: num(m.pan, 0, -1, 1), mudo: !!m.mudo, solo: !!m.solo,
      eco: num(m.eco, 0, 0, 1), reverb: num(m.reverb, 0, 0, 1), drive: num(m.drive, 0, 0, 1),
      chorus: num(m.chorus, 0, 0, 1), bitcrusher: num(m.bitcrusher, 0, 0, 1), pingpong: num(m.pingpong, 0, 0, 1),
      filtro: { tipo: ["lowpass", "highpass", "bandpass"].includes(filtro.tipo) ? filtro.tipo : "lowpass", freq: num(filtro.freq, filtro.tipo === "highpass" ? 20 : 20000, 20, 20000), q: num(filtro.q, 0.7, 0.1, 20) },
      eq: { grave: num(eq.grave, 0, -18, 18), medio: num(eq.medio, 0, -18, 18), agudo: num(eq.agudo, 0, -18, 18) },
      duck: num(m.duck, 0, 0, 1), fonteDuck: !!m.fonteDuck,
    };
    return base;
  }
  function normalizarPadrao(p, idsFaixas) {
    if (!p || typeof p !== "object") return null;
    const r = criarPadrao(texto(p.nome, "Padrão", 40), [16, 32, 48, 64].includes(+p.passos) ? +p.passos : 16);
    r.id = texto(p.id, r.id, 40);
    for (const fid of Object.keys(p.celulas || {})) {
      if (!idsFaixas.has(fid) || !Array.isArray(p.celulas[fid])) continue;
      const lista = p.celulas[fid].map(normalizarCelula).filter(c => c && c.i < r.passos);
      const unicos = new Map(lista.map(c => [c.i, c]));
      if (unicos.size) r.celulas[fid] = [...unicos.values()].sort((a, b) => a.i - b.i);
    }
    for (const fid of Object.keys(p.notas || {})) {
      if (!idsFaixas.has(fid) || !Array.isArray(p.notas[fid])) continue;
      const lista = p.notas[fid].map(normalizarNota).filter(n => n && n.i < r.passos);
      if (lista.length) r.notas[fid] = lista.sort((a, b) => a.i - b.i || a.n - b.n);
    }
    return r;
  }
  function normalizarProjeto(o) {
    const base = criarProjeto();
    if (!o || typeof o !== "object") return base;
    const p = base;
    p.id = texto(o.id, p.id, 60);
    p.nome = texto(o.nome, "Projeto sem nome", 80);
    p.criadoEm = typeof o.criadoEm === "string" ? o.criadoEm : p.criadoEm;
    p.alteradoEm = typeof o.alteradoEm === "string" ? o.alteradoEm : p.alteradoEm;
    p.bpm = num(o.bpm, 120, 40, 240);
    p.swing = num(o.swing, 0, 0, 0.75);
    p.tonica = Math.round(num(o.tonica, 0, 0, 11));
    p.escala = root.THEORY && root.THEORY.ESCALAS[o.escala] ? o.escala : (typeof o.escala === "string" && o.escala.length < 20 ? o.escala : "menor");
    p.faixas = (Array.isArray(o.faixas) ? o.faixas : []).map(normalizarFaixa).filter(Boolean).slice(0, 48);
    const ids = new Set(p.faixas.map(f => f.id));
    const padroes = (Array.isArray(o.padroes) ? o.padroes : []).map(x => normalizarPadrao(x, ids)).filter(Boolean).slice(0, 64);
    p.padroes = padroes.length ? padroes : base.padroes;
    const idsPad = new Set(p.padroes.map(x => x.id));
    p.padraoAtual = idsPad.has(o.padraoAtual) ? o.padraoAtual : p.padroes[0].id;
    p.arranjo = (Array.isArray(o.arranjo) ? o.arranjo : [])
      .filter(b => b && idsPad.has(b.padraoId))
      .map(b => ({ id: texto(b.id, uid("b"), 40), padraoId: b.padraoId, inicio: Math.round(num(b.inicio, 0, 0, 999)), pista: Math.round(num(b.pista, 0, 0, 7)) }))
      .slice(0, 999);
    p.clipes = (Array.isArray(o.clipes) ? o.clipes : [])
      .filter(c => c && ids.has(c.faixaId) && typeof c.som === "string")
      .map(c => ({ id: texto(c.id, uid("c"), 40), faixaId: c.faixaId, som: c.som.slice(0, 120), inicio: num(c.inicio, 0, 0, 99999), corte: num(c.corte, 0, 0, 3600), duracao: num(c.duracao, 1, 0.01, 3600), ganho: num(c.ganho, 1, 0, 2) }))
      .slice(0, 500);
    const m = o.master || {};
    p.master = { volume: num(m.volume, 0.85, 0, 1.2), limitador: m.limitador !== false, cola: num(m.cola, 0.3, 0, 1) };
    p.modo = o.modo === "musica" ? "musica" : "padrao";
    return p;
  }

  // ---------- consultas ----------
  const acharFaixa = (proj, id) => proj.faixas.find(f => f.id === id) || null;
  const acharPadrao = (proj, id) => proj.padroes.find(p => p.id === id) || null;
  const padraoAtual = proj => acharPadrao(proj, proj.padraoAtual) || proj.padroes[0];
  const compassosDoPadrao = p => Math.ceil(p.passos / PASSOS_POR_COMPASSO);

  // Duração da música em passos (arranjo + clipes de áudio), mínimo 1 compasso.
  function duracaoMusica(proj) {
    let fim = 0;
    for (const b of proj.arranjo) {
      const p = acharPadrao(proj, b.padraoId);
      if (p) fim = Math.max(fim, b.inicio * PASSOS_POR_COMPASSO + p.passos);
    }
    const sp = segPorPasso(proj.bpm);
    for (const c of proj.clipes) fim = Math.max(fim, c.inicio + c.duracao / sp);
    return Math.max(PASSOS_POR_COMPASSO, Math.ceil(fim / PASSOS_POR_COMPASSO) * PASSOS_POR_COMPASSO);
  }

  // Atraso do swing: as semicolcheias pares (2ª, 4ª…) andam até meio passo.
  const atrasoSwing = (i, swing) => (Math.floor(i) % 2 === 1 ? swing * 0.5 : 0);

  /*
   * Eventos de UM padrão no intervalo [de, ate) em passos LOCAIS do padrão.
   * Retorna {faixaId, passo, dur, nota, vel, p} — passo pode ser fracionário
   * (swing e repique). A sorte da "chance" (p) é decidida por quem toca.
   */
  function eventosDoPadrao(proj, padrao, de, ate, deslocamento = 0) {
    const out = [];
    const ativas = faixasAudiveis(proj);
    for (const f of proj.faixas) {
      if (!ativas.has(f.id)) continue;
      if (f.tipo === "bateria") {
        for (const c of padrao.celulas[f.id] || []) {
          const r = c.r || 1;
          const atraso = atrasoSwing(c.i, proj.swing);
          for (let k = 0; k < r; k++) {
            const passo = c.i + atraso + k * (1 - atraso) / r;
            if (passo >= de && passo < ate) out.push({ faixaId: f.id, passo: passo + deslocamento, dur: 1 / r, nota: 60, vel: c.v * (k ? 0.82 : 1), p: c.p });
          }
        }
      } else if (f.tipo === "synth" || f.tipo === "sampler") {
        for (const n of padrao.notas[f.id] || []) {
          const passo = n.i + (Number.isInteger(n.i) ? atrasoSwing(n.i, proj.swing) : 0);
          if (passo >= de && passo < ate) out.push({ faixaId: f.id, passo: passo + deslocamento, dur: n.d, nota: n.n, vel: n.v, p: 1 });
        }
      }
    }
    return out.sort((a, b) => a.passo - b.passo);
  }

  // Eventos do modo música no intervalo [de, ate) em passos ABSOLUTOS.
  function eventosDaMusica(proj, de, ate) {
    let out = [];
    for (const b of proj.arranjo) {
      const p = acharPadrao(proj, b.padraoId);
      if (!p) continue;
      const ini = b.inicio * PASSOS_POR_COMPASSO, fim = ini + p.passos;
      if (fim <= de || ini >= ate) continue;
      out = out.concat(eventosDoPadrao(proj, p, Math.max(0, de - ini), Math.min(p.passos, ate - ini), ini));
    }
    return out.sort((a, b) => a.passo - b.passo);
  }

  // Faixas que soam: sem mudo e, havendo solo em alguma, só as em solo.
  function faixasAudiveis(proj) {
    const algumSolo = proj.faixas.some(f => f.mix.solo);
    return new Set(proj.faixas.filter(f => !f.mix.mudo && (!algumSolo || f.mix.solo)).map(f => f.id));
  }

  // ---------- edição de padrão ----------
  function celula(padrao, faixaId, i) { return (padrao.celulas[faixaId] || []).find(c => c.i === i) || null; }
  function alternarCelula(padrao, faixaId, i, vel = 1) {
    const lista = padrao.celulas[faixaId] || (padrao.celulas[faixaId] = []);
    const k = lista.findIndex(c => c.i === i);
    if (k >= 0) { lista.splice(k, 1); return false; }
    lista.push({ i, v: vel, r: 1, p: 1 });
    lista.sort((a, b) => a.i - b.i);
    return true;
  }
  // Ciclos de edição rápida (toque repetido num passo ligado).
  const CICLO_FORCA = [1, 0.7, 0.45, 0.25];
  const CICLO_REPIQUE = [1, 2, 3, 4];
  const CICLO_CHANCE = [1, 0.75, 0.5, 0.25];
  function proximoDoCiclo(ciclo, atual) {
    const k = ciclo.findIndex(v => Math.abs(v - atual) < 0.01);
    return ciclo[(k + 1) % ciclo.length];
  }
  function deslocarFaixa(padrao, faixaId, d) {
    const n = padrao.passos;
    if (padrao.celulas[faixaId]) padrao.celulas[faixaId] = padrao.celulas[faixaId].map(c => ({ ...c, i: (((c.i + d) % n) + n) % n })).sort((a, b) => a.i - b.i);
    if (padrao.notas[faixaId]) padrao.notas[faixaId] = padrao.notas[faixaId].map(x => ({ ...x, i: (((x.i + d) % n) + n) % n })).sort((a, b) => a.i - b.i);
  }
  function mudarTamanho(padrao, passos) {
    const antigo = padrao.passos;
    padrao.passos = passos;
    for (const fid of Object.keys(padrao.celulas)) {
      let l = padrao.celulas[fid];
      if (passos > antigo) { // repete o conteúdo para preencher (comportamento esperado ao dobrar)
        const extra = [];
        for (let o = antigo; o < passos; o += antigo) for (const c of l) if (c.i + o < passos) extra.push({ ...c, i: c.i + o });
        l = l.concat(extra);
      }
      padrao.celulas[fid] = l.filter(c => c.i < passos);
    }
    for (const fid of Object.keys(padrao.notas)) {
      let l = padrao.notas[fid];
      if (passos > antigo) {
        const extra = [];
        for (let o = antigo; o < passos; o += antigo) for (const x of l) if (x.i + o < passos) extra.push({ ...x, i: x.i + o });
        l = l.concat(extra);
      }
      padrao.notas[fid] = l.filter(x => x.i < passos).map(x => ({ ...x, d: Math.min(x.d, passos - x.i) }));
    }
  }
  function duplicarPadrao(proj, padrao) {
    const c = JSON.parse(JSON.stringify(padrao));
    c.id = uid("p");
    const base = padrao.nome.replace(/\s*\(\d+\)$/, "");
    let k = 2; while (proj.padroes.some(p => p.nome === `${base} (${k})`)) k++;
    c.nome = `${base} (${k})`;
    proj.padroes.splice(proj.padroes.indexOf(padrao) + 1, 0, c);
    return c;
  }
  function removerFaixa(proj, faixaId) {
    proj.faixas = proj.faixas.filter(f => f.id !== faixaId);
    for (const p of proj.padroes) { delete p.celulas[faixaId]; delete p.notas[faixaId]; }
    proj.clipes = proj.clipes.filter(c => c.faixaId !== faixaId);
  }
  function removerPadrao(proj, padraoId) {
    if (proj.padroes.length <= 1) return false;
    proj.padroes = proj.padroes.filter(p => p.id !== padraoId);
    proj.arranjo = proj.arranjo.filter(b => b.padraoId !== padraoId);
    if (proj.padraoAtual === padraoId) proj.padraoAtual = proj.padroes[0].id;
    return true;
  }
  // Quantiza notas para a grade (em passos): 1 = semicolcheia, 2 = colcheia…
  function quantizar(notas, grade = 1) {
    return notas.map(n => ({ ...n, i: Math.round(n.i / grade) * grade, d: Math.max(grade, Math.round(n.d / grade) * grade) }));
  }
  // Transpõe as notas de uma faixa (melódica) no padrão.
  function transpor(padrao, faixaId, semitons) {
    if (padrao.notas[faixaId]) padrao.notas[faixaId] = padrao.notas[faixaId].map(n => ({ ...n, n: Math.max(0, Math.min(127, n.n + semitons)) }));
  }

  // Arranjo: encaixa um bloco no primeiro compasso livre da pista.
  function primeiroLivre(proj, pista, compassos) {
    const ocupados = proj.arranjo.filter(b => b.pista === pista).map(b => {
      const p = acharPadrao(proj, b.padraoId); return [b.inicio, b.inicio + (p ? compassosDoPadrao(p) : 1)];
    });
    let ini = 0;
    for (;;) {
      const fim = ini + compassos;
      const choque = ocupados.find(([a, b]) => a < fim && b > ini);
      if (!choque) return ini;
      ini = choque[1];
    }
  }

  const MODEL = {
    FORMATO, VERSAO, PASSOS_POR_COMPASSO, CORES, TIPOS, uid, segPorPasso,
    criarProjeto, criarFaixa, criarPadrao, normalizarProjeto, normalizarFaixa,
    acharFaixa, acharPadrao, padraoAtual, compassosDoPadrao, duracaoMusica, faixasAudiveis,
    eventosDoPadrao, eventosDaMusica, atrasoSwing,
    celula, alternarCelula, CICLO_FORCA, CICLO_REPIQUE, CICLO_CHANCE, proximoDoCiclo,
    deslocarFaixa, mudarTamanho, duplicarPadrao, removerFaixa, removerPadrao, quantizar, transpor, primeiroLivre,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = MODEL; else root.MODEL = MODEL;
})(typeof window !== "undefined" ? window : globalThis);
