"use strict";
/*
 * ui-teclado.js — piano roll da faixa de notas (synth ou sampler) e o
 * teclado para tocar ao vivo (dedo, teclado do computador ou MIDI).
 *
 * Desenhar: toque no vazio cria nota (arraste para alongar); arraste a nota
 * para mover; puxe a borda direita para mudar a duração; toque rápido numa
 * nota apaga. "Mover" libera a rolagem com o dedo no celular.
 */
(() => {
  const tela = $("#v-teclado");
  const NOTA_MIN = 24, NOTA_MAX = 96; // Dó1 a Dó7
  const st = { ferramenta: "desenhar", grade: 1, dur: 1, escala: true, acorde: 0, zoom: 1, gravar: false, rolou: false };
  let area = null, cv = null, teclas = null, cvTeclas = null, cabeca = null;
  // Seleção é temporária e não guarda objetos do projeto entre eventos.
  let selecao = new Map(), escopoSelecao = "", copia = [];
  function conferirSelecao(f) {
    const escopo = `${APP.proj.id}:${pd().id}:${f.id}`, lista = notasDe(f);
    if (escopo !== escopoSelecao || [...selecao].some(([i, valor]) => !lista[i] || JSON.stringify(lista[i]) !== valor)) selecao.clear();
    escopoSelecao = escopo;
  }
  const vivas = new Map(); // ponteiro → nota (teclado ao vivo)
  const gravando = new Map(); // nota → início (passo)

  const alturaLinha = () => (UI.celular() ? 20 : 16);
  // Coluna de um passo: no mínimo confortável para o dedo; com padrão curto, ocupa a largura toda.
  const largura = () => {
    const base = (UI.celular() ? 26 : 30) * st.zoom;
    const cabe = area && area.clientWidth ? (area.clientWidth - 2) / pd().passos : 0;
    return Math.max(4, Math.floor(Math.max(base, st.zoom === 1 ? cabe : 0)));
  };
  const melodicas = () => APP.proj.faixas.filter(f => f.tipo === "synth" || f.tipo === "sampler");
  function faixa() {
    const f = faixaSel();
    if (f && (f.tipo === "synth" || f.tipo === "sampler")) return f;
    return melodicas()[0] || null;
  }
  const pd = () => MODEL.padraoAtual(APP.proj);
  const notasDe = f => pd().notas[f.id] || [];

  // ---------- desenho ----------
  function desenhar() {
    const f = faixa(); if (!f || !cv) return;
    const p = pd(), L = largura(), A = alturaLinha(), linhas = NOTA_MAX - NOTA_MIN + 1;
    const W = p.passos * L, H = linhas * A, dpr = devicePixelRatio || 1;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px"; }
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const proj = APP.proj;
    for (let n = NOTA_MAX; n >= NOTA_MIN; n--) {
      const y = (NOTA_MAX - n) * A;
      const dentro = THEORY.naEscala(n, proj.tonica, proj.escala);
      g.fillStyle = THEORY.ehPreta(n) ? (dentro ? "#171b26" : "#12151d") : (dentro ? "#1e2331" : "#161a24");
      if (n % 12 === proj.tonica % 12) g.fillStyle = "#262b3d";
      g.fillRect(0, y, W, A);
      g.fillStyle = n % 12 === 0 ? "#333a50" : "#0e1118"; g.fillRect(0, y + A - 1, W, 1);
    }
    for (let i = 0; i <= p.passos; i++) {
      g.fillStyle = i % 16 === 0 ? "#4a5270" : i % 4 === 0 ? "#2f3650" : "#1d2230";
      g.fillRect(i * L, 0, 1, H);
    }
    // Outras faixas de notas, apagadinhas, para referência (acordes atrás da melodia).
    for (const o of melodicas()) {
      if (o.id === f.id) continue;
      g.fillStyle = o.cor + "33";
      for (const n of notasDe(o)) if (n.n >= NOTA_MIN && n.n <= NOTA_MAX) g.fillRect(n.i * L + 1, (NOTA_MAX - n.n) * A + 2, n.d * L - 2, A - 4);
    }
    conferirSelecao(f);
    for (const [indice, n] of notasDe(f).entries()) {
      if (n.n < NOTA_MIN || n.n > NOTA_MAX) continue;
      const x = n.i * L + 1, y = (NOTA_MAX - n.n) * A + 1, w = Math.max(4, n.d * L - 2);
      g.globalAlpha = 0.45 + 0.55 * n.v;
      g.fillStyle = f.cor; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, A - 2, 3) : g.rect(x, y, w, A - 2); g.fill();
      g.globalAlpha = 1;
      if (selecao.has(indice)) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, Math.max(1, w - 2), A - 4); }
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x + w - 4, y + 3, 2, A - 8);
      if (w > 34 && A >= 16) { g.fillStyle = "#0b0d12"; g.font = "600 10px system-ui"; g.fillText(THEORY.nomeNota(n.n, true), x + 4, y + A - 6); }
    }
    desenharTeclas();
  }
  function desenharTeclas() {
    if (!cvTeclas) return;
    const A = alturaLinha(), linhas = NOTA_MAX - NOTA_MIN + 1, W = 54, H = linhas * A, dpr = devicePixelRatio || 1;
    if (cvTeclas.height !== H * dpr) { cvTeclas.width = W * dpr; cvTeclas.height = H * dpr; cvTeclas.style.width = W + "px"; cvTeclas.style.height = H + "px"; }
    const g = cvTeclas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let n = NOTA_MAX; n >= NOTA_MIN; n--) {
      const y = (NOTA_MAX - n) * A, preta = THEORY.ehPreta(n);
      g.fillStyle = preta ? "#1a1d26" : "#dfe2ea"; g.fillRect(0, y, W, A);
      g.fillStyle = "#7a8094"; g.fillRect(0, y + A - 1, W, 1);
      if (n % 12 === 0 || !preta && A >= 18) { g.fillStyle = preta ? "#ccc" : "#3b4152"; g.font = `${n % 12 === 0 ? 700 : 500} 10px system-ui`; g.fillText(THEORY.nomeNota(n, true), 6, y + A - 5); }
    }
  }

  // ---------- edição ----------
  function pontoNoRoll(e) {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    return { x, y, passo: x / largura(), nota: NOTA_MAX - Math.floor(y / alturaLinha()) };
  }
  function notaEm(f, pt) {
    const L = largura();
    const lista = notasDe(f);
    for (let k = lista.length - 1; k >= 0; k--) {
      const n = lista[k];
      if (n.n === pt.nota && pt.passo >= n.i && pt.passo < n.i + n.d) return { k, n, borda: pt.x > (n.i + n.d) * L - 9 };
    }
    return null;
  }
  const ajustarNota = n => (st.escala ? THEORY.prenderNaEscala(n, APP.proj.tonica, APP.proj.escala) : n);
  let gesto = null;
  function inicioGesto(e) {
    const f = faixa(); if (!f || st.ferramenta === "mover") return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const pt = pontoNoRoll(e), achou = notaEm(f, pt);
    if (st.ferramenta === "selecionar") {
      conferirSelecao(f);
      if (achou) { if (selecao.has(achou.k)) selecao.delete(achou.k); else selecao.set(achou.k, JSON.stringify(achou.n)); }
      desenhar(); return;
    }
    selecao.clear();
    const id = MODEL.uid("g");
    if (st.ferramenta === "apagar") { gesto = { tipo: "apagar", id }; apagarEm(f, pt); return; }
    if (achou) {
      gesto = { tipo: achou.borda ? "duracao" : "mover", id, n0: { ...achou.n }, k: achou.k, x0: pt.passo, y0: pt.nota, moveu: false, px0: e.clientX, py0: e.clientY };
      return;
    }
    const passos = pd().passos;
    const i = Math.min(passos - st.grade, Math.floor(pt.passo / st.grade) * st.grade);
    const base = ajustarNota(pt.nota);
    const notas = st.acorde ? THEORY.acordeDoGrau(grauDe(base), APP.proj.tonica, APP.proj.escala === "cromatica" ? "maior" : APP.proj.escala, 0, st.acorde + 2).map(n => n + 12 * Math.floor((base - (APP.proj.tonica % 12)) / 12)) : [base];
    editar("Nova nota", p => {
      const pp = MODEL.padraoAtual(p), l = pp.notas[f.id] || (pp.notas[f.id] = []);
      for (const n of notas) l.push({ i, d: Math.min(st.dur, passos - i), n, v: 0.85 });
    }, { chave: id, leve: true });
    gesto = { tipo: "nova", id, i, notas, x0: pt.passo };
    ENGINE.previa(f.id, base, 0.85);
    desenhar();
  }
  // Grau da escala de uma nota (para montar o acorde a partir dela).
  function grauDe(nota) {
    const passos = THEORY.escala(APP.proj.escala), rel = (((nota - APP.proj.tonica) % 12) + 12) % 12;
    const k = passos.indexOf(rel);
    return k < 0 ? 0 : k;
  }
  function apagarEm(f, pt) {
    const a = notaEm(f, pt); if (!a) return;
    editar("Apagar nota", p => { MODEL.padraoAtual(p).notas[f.id].splice(a.k, 1); }, { chave: gesto.id, leve: true });
    desenhar();
  }
  function moverGesto(e) {
    if (!gesto) return;
    const f = faixa(), pt = pontoNoRoll(e), passos = pd().passos;
    if (gesto.tipo === "apagar") return apagarEm(f, pt);
    if (gesto.tipo === "nova") {
      const fim = Math.max(gesto.i + st.grade, Math.ceil(pt.passo / st.grade) * st.grade);
      const d = Math.min(passos - gesto.i, fim - gesto.i);
      editar("Nova nota", p => { for (const n of MODEL.padraoAtual(p).notas[f.id]) if (n.i === gesto.i && gesto.notas.includes(n.n)) n.d = d; }, { chave: gesto.id, leve: true });
      st.dur = d;
      return desenhar();
    }
    if (!gesto.moveu && Math.hypot(e.clientX - gesto.px0, e.clientY - gesto.py0) < 5) return;
    gesto.moveu = true;
    if (gesto.tipo === "duracao") {
      const fim = Math.max(gesto.n0.i + st.grade, Math.round((pt.passo) / st.grade) * st.grade);
      const d = Math.min(passos - gesto.n0.i, fim - gesto.n0.i);
      editar("Duração da nota", p => { const n = MODEL.padraoAtual(p).notas[f.id][gesto.k]; if (n) n.d = d; }, { chave: gesto.id, leve: true });
      st.dur = d;
    } else {
      const di = Math.round((pt.passo - gesto.x0) / st.grade) * st.grade;
      const novaI = clamp(gesto.n0.i + di, 0, passos - gesto.n0.d);
      const novaN = clamp(ajustarNota(gesto.n0.n + (pt.nota - gesto.y0)), NOTA_MIN, NOTA_MAX);
      const n = notasDe(f)[gesto.k];
      if (n && n.n !== novaN) ENGINE.previa(f.id, novaN, 0.7);
      editar("Mover nota", p => { const x = MODEL.padraoAtual(p).notas[f.id][gesto.k]; if (x) { x.i = novaI; x.n = novaN; } }, { chave: gesto.id, leve: true });
    }
    desenhar();
  }
  function fimGesto() {
    if (!gesto) return;
    const f = faixa();
    if ((gesto.tipo === "mover" || gesto.tipo === "duracao") && !gesto.moveu) {
      editar("Apagar nota", p => { MODEL.padraoAtual(p).notas[f.id].splice(gesto.k, 1); });
    } else if (f) {
      editar("Ordenar", p => { const l = MODEL.padraoAtual(p).notas[f.id]; if (l) l.sort((a, b) => a.i - b.i || a.n - b.n); }, { chave: gesto.id, leve: true });
    }
    gesto = null;
    desenhar();
  }

  // ---------- ações ----------
  function acao(rotulo, fn) { const f = faixa(); if (f) editar(rotulo, p => fn(MODEL.padraoAtual(p), f.id)); }
  function copiarSelecionadas() {
    const f = faixa(); if (!f) return;
    conferirSelecao(f);
    const lista = notasDe(f), escolhidas = [...selecao.keys()].map(i => lista[i]);
    if (!escolhidas.length) return toast("Selecione notas primeiro.", "info");
    const inicio = Math.min(...escolhidas.map(n => n.i));
    copia = escolhidas.map(n => ({ ...n, i: n.i - inicio }));
    toast(`${copia.length} nota(s) copiada(s).`, "ok");
  }
  function colarNotas() {
    const f = faixa(); if (!f || !copia.length) return toast("Copie notas primeiro.", "info");
    conferirSelecao(f);
    const lista = notasDe(f), fim = Math.max(0, ...[...selecao.keys()].map(i => lista[i].i + lista[i].d));
    const tamanho = Math.max(...copia.map(n => n.i + n.d));
    if (tamanho > pd().passos) return toast("As notas copiadas não cabem neste padrão.", "erro");
    const inicio = fim + tamanho <= pd().passos ? fim : 0;
    const id = f.id;
    editar("Colar notas", p => {
      const pp = MODEL.padraoAtual(p), l = pp.notas[id] || (pp.notas[id] = []);
      for (const n of copia) l.push({ ...n, i: n.i + inicio });
      l.sort((a, b) => a.i - b.i || a.n - b.n);
    });
    selecao.clear();
    toast(inicio ? "Notas coladas após a seleção." : "Notas coladas no início do padrão.", "ok");
  }
  function apagarSelecionadas() {
    const f = faixa(); if (!f) return;
    conferirSelecao(f);
    if (!selecao.size) return toast("Selecione notas primeiro.", "info");
    const indices = new Set(selecao.keys()), id = f.id;
    editar("Apagar notas selecionadas", p => { const pp = MODEL.padraoAtual(p); pp.notas[id] = (pp.notas[id] || []).filter((n, i) => !indices.has(i)); });
    selecao.clear();
  }
  function gerarParte(tipo) {
    const f = faixa(); if (!f) return;
    const r = GENERATE.rng(Math.floor(Math.random() * 1e9));
    const p = APP.proj, padrao = pd();
    const graus = THEORY.PROGRESSOES[["maior", "mixolidio", "pentaMaior"].includes(p.escala) ? "maior" : "menor"][Math.floor(r() * 6)];
    const kick = p.faixas.find(x => x.papel === "kick");
    editar(`Gerar ${tipo}`, q => {
      const pp = MODEL.padraoAtual(q);
      if (tipo === "baixo") pp.notas[f.id] = GENERATE.notasDeBaixo(q, graus, padrao.passos, kick ? padrao.celulas[kick.id] : null, { segueKick: !!kick, oitava: 36 });
      else if (tipo === "acordes") pp.notas[f.id] = GENERATE.notasDeAcordes(q, graus, padrao.passos, padrao.passos >= 32 ? "longo" : "picado");
      else pp.notas[f.id] = GENERATE.notasDeMelodia(q, graus, padrao.passos, 0.35, r);
    });
  }

  // ---------- teclado ao vivo ----------
  function pianoVivo() {
    const f = faixa();
    const base = 12 * (PREFS.tecladoOitava + 1), oitavas = UI.celular() ? 1.5 : 2;
    const brancas = [], pretas = [];
    for (let n = base; n < base + 12 * oitavas + 1; n++) (THEORY.ehPreta(n) ? pretas : brancas).push(n);
    const box = h("div", { class: "piano-vivo", "aria-label": "Teclado para tocar" });
    const lb = 100 / brancas.length;
    brancas.forEach(n => box.append(h("div", { class: "branca", "data-n": n }, n % 12 === 0 ? h("small", {}, THEORY.nomeNota(n, true)) : null)));
    pretas.forEach(n => { const k = brancas.filter(b => b < n).length; box.append(h("div", { class: "preta", "data-n": n, style: { left: `calc(${k * lb}% - ${lb * 0.3}%)`, width: lb * 0.6 + "%" } })); });
    const notaDoPonto = e => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.dataset.n ? +el.dataset.n : null; };
    const ligar = (id, n) => { if (n == null || !f) return; vivas.set(id, n); iniciar(n); const el = box.querySelector(`[data-n="${n}"]`); if (el) el.classList.add("ativa"); };
    const desligar = id => { const n = vivas.get(id); if (n == null) return; vivas.delete(id); soltar(n); const el = box.querySelector(`[data-n="${n}"]`); if (el && ![...vivas.values()].includes(n)) el.classList.remove("ativa"); };
    box.addEventListener("pointerdown", e => { e.preventDefault(); box.setPointerCapture(e.pointerId); ligar(e.pointerId, notaDoPonto(e)); });
    box.addEventListener("pointermove", e => { if (!vivas.has(e.pointerId)) return; const n = notaDoPonto(e); if (n != null && n !== vivas.get(e.pointerId)) { desligar(e.pointerId); ligar(e.pointerId, n); } });
    box.addEventListener("pointerup", e => desligar(e.pointerId));
    box.addEventListener("pointercancel", e => desligar(e.pointerId));
    return box;
  }
  // Usado também pelo teclado do computador e pelo MIDI.
  function iniciar(n, vel = 0.85) {
    const f = faixa(); if (!f) return;
    ENGINE.iniciarNota(f.id, n, vel);
    const pos = ENGINE.posicao();
    if (st.gravar && pos && pos.modo === "padrao") gravando.set(n, { passo: pos.passo % pd().passos, vel });
  }
  function soltar(n) {
    const f = faixa(); if (!f) return;
    ENGINE.soltarNota(f.id, n);
    const g = gravando.get(n); gravando.delete(n);
    const pos = ENGINE.posicao();
    if (!g || !pos) return;
    const passos = pd().passos, q = st.grade;
    const i = (Math.round(g.passo / q) * q) % passos;
    let fim = pos.passo % passos; if (fim < g.passo) fim += passos;
    const d = Math.max(q, Math.round((fim - g.passo) / q) * q);
    editar("Gravar notas", p => { const pp = MODEL.padraoAtual(p), l = pp.notas[f.id] || (pp.notas[f.id] = []); l.push({ i, d: Math.min(d, passos - i), n, v: g.vel }); l.sort((a, b) => a.i - b.i); }, { chave: "gravar-notas", leve: true });
    desenhar();
  }

  function render() {
    tela.innerHTML = "";
    const f = faixa();
    if (!f) {
      tela.append(h("div", { class: "vazio" }, h("strong", {}, "Nenhuma faixa de notas"), "Crie um synth (baixo, acordes, melodia) ou um sampler (808, piano) para escrever notas.",
        h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: () => novaFaixa("synth") }, "+ Synth"), h("button", { class: "btn", onclick: () => novaFaixa("sampler", { nome: "808", som: "trap/808-longo", raiz: 29 }) }, "+ 808"), h("button", { class: "btn", onclick: () => novaFaixa("sampler") }, "+ Piano (sampler)"))));
      return;
    }
    const p = APP.proj;
    const barra1 = h("div", { class: "barra" },
      seletor(melodicas().map(x => [x.id, x.nome]), f.id, v => selecionarFaixa(v), "Faixa"),
      h("button", { class: "btn mini", onclick: () => selecionarFaixa(f.id, true) }, "Som ›"),
      chips([["desenhar", "✏️ Desenhar"], ["selecionar", "Selecionar"], ["apagar", "Apagar"], ["mover", "✋ Rolar"]], st.ferramenta, v => { st.ferramenta = v; render(); }),
      chips([[0.5, "1/32"], [1, "1/16"], [2, "1/8"], [4, "1/4"]], st.grade, v => { st.grade = v; st.dur = Math.max(v, st.dur); render(); }),
      chips([[0, "Nota"], [1, "Tríade"], [2, "Tétrade"]], st.acorde, v => { st.acorde = v; render(); }),
      interruptor("Só notas da escala", st.escala, v => { st.escala = v; }));
    const barra2 = h("div", { class: "barra" },
      h("label", { class: "linha" }, "Tom", seletor(THEORY.NOMES.map((n, k) => [k, n]), p.tonica, v => editar("Tom", q => { q.tonica = +v; }))),
      seletor(Object.entries(THEORY.ESCALAS).map(([k, e]) => [k, e.nome]), p.escala, v => editar("Escala", q => { q.escala = v; }), "Escala"),
      h("button", { class: "btn mini", onclick: () => { const atual = faixa(); if (!atual) return; conferirSelecao(atual); notasDe(atual).forEach((n, i) => selecao.set(i, JSON.stringify(n))); desenhar(); } }, "Selecionar todas"),
      h("button", { class: "btn mini", onclick: copiarSelecionadas }, "Copiar notas"),
      h("button", { class: "btn mini", onclick: colarNotas }, "Colar notas"),
      h("button", { class: "btn mini", onclick: apagarSelecionadas }, "Apagar seleção"),
      h("button", { class: "btn mini", title: "Alinhar as notas à grade", onclick: () => acao("Quantizar", (pp, id) => { if (pp.notas[id]) pp.notas[id] = MODEL.quantizar(pp.notas[id], st.grade); }) }, "Quantizar"),
      h("button", { class: "btn mini", onclick: () => acao("Transpor", (pp, id) => MODEL.transpor(pp, id, 1)) }, "+1 st"),
      h("button", { class: "btn mini", onclick: () => acao("Transpor", (pp, id) => MODEL.transpor(pp, id, -1)) }, "−1 st"),
      h("button", { class: "btn mini", onclick: () => acao("Oitava acima", (pp, id) => MODEL.transpor(pp, id, 12)) }, "+8ª"),
      h("button", { class: "btn mini", onclick: () => acao("Oitava abaixo", (pp, id) => MODEL.transpor(pp, id, -12)) }, "−8ª"),
      h("button", { class: "btn mini perigo", onclick: () => acao("Limpar notas", (pp, id) => { delete pp.notas[id]; }) }, "Limpar"),
      h("span", { class: "espaco" }),
      h("button", { class: "btn mini", onclick: () => { st.zoom = clamp(st.zoom / 1.25, 0.5, 3); desenhar(); } }, "−"),
      h("button", { class: "btn mini", onclick: () => { st.zoom = clamp(st.zoom * 1.25, 0.5, 3); desenhar(); } }, "+"),
      h("span", { class: "dica" }, "Gerar:"),
      h("button", { class: "btn mini", onclick: () => gerarParte("baixo") }, "Baixo"),
      h("button", { class: "btn mini", onclick: () => gerarParte("acordes") }, "Acordes"),
      h("button", { class: "btn mini", onclick: () => gerarParte("melodia") }, "Melodia"));
    teclas = h("div", { class: "roll-teclas" }); cvTeclas = h("canvas"); teclas.append(cvTeclas);
    area = h("div", { class: "roll-area" }); cv = h("canvas"); cabeca = h("div", { class: "cabeca oculto" });
    area.append(cv, cabeca);
    area.style.touchAction = st.ferramenta === "mover" ? "pan-x pan-y" : "none";
    const roll = h("div", { class: "roll" }, teclas, area);
    area.addEventListener("scroll", () => { teclas.scrollTop = area.scrollTop; });
    cv.addEventListener("pointerdown", inicioGesto);
    cv.addEventListener("pointermove", moverGesto);
    cv.addEventListener("pointerup", fimGesto);
    cv.addEventListener("pointercancel", fimGesto);
    // Arrastar nas teclas rola na vertical (útil no celular) e toque toca a nota.
    let arrasto = null;
    teclas.addEventListener("pointerdown", e => { arrasto = { y: e.clientY, top: area.scrollTop, moveu: false }; teclas.setPointerCapture(e.pointerId); });
    teclas.addEventListener("pointermove", e => { if (!arrasto) return; if (Math.abs(e.clientY - arrasto.y) > 4) arrasto.moveu = true; area.scrollTop = arrasto.top - (e.clientY - arrasto.y); });
    teclas.addEventListener("pointerup", e => {
      if (arrasto && !arrasto.moveu) { const r = cvTeclas.getBoundingClientRect(); ENGINE.previa(f.id, NOTA_MAX - Math.floor((e.clientY - r.top) / alturaLinha()), 0.85); }
      arrasto = null;
    });
    area.addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); st.zoom = clamp(st.zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.5, 3); desenhar(); } }, { passive: false });
    const vivo = h("div", { class: "barra" },
      interruptor("Gravar notas tocadas (com a batida tocando)", st.gravar, v => { st.gravar = v; }),
      h("button", { class: "btn mini", onclick: () => { PREFS.tecladoOitava = clamp(PREFS.tecladoOitava - 1, 1, 6); salvarPrefs(); render(); } }, "◀ oitava"),
      h("span", { class: "dica" }, `Dó${PREFS.tecladoOitava}`),
      h("button", { class: "btn mini", onclick: () => { PREFS.tecladoOitava = clamp(PREFS.tecladoOitava + 1, 1, 6); salvarPrefs(); render(); } }, "oitava ▶"),
      h("span", { class: "dica" }, "No computador: Z S X D C V… e Q 2 W 3 E R… tocam notas."));
    tela.append(barra1, barra2, roll, vivo, pianoVivo());
    requestAnimationFrame(desenhar); // depois do layout, para saber a largura disponível
    // Primeira abertura: centraliza nas notas existentes (ou perto do Dó central).
    requestAnimationFrame(() => {
      const ns = notasDe(f);
      const alvo = ns.length ? ns.reduce((s, n) => s + n.n, 0) / ns.length : 60;
      area.scrollTop = (NOTA_MAX - alvo) * alturaLinha() - area.clientHeight / 2;
    });
  }
  function aoTocar(pos) {
    if (!cabeca) return;
    if (!pos || pos.modo !== "padrao") { cabeca.classList.add("oculto"); return; }
    cabeca.classList.remove("oculto");
    cabeca.style.left = (pos.passo % pd().passos) * largura() + "px";
  }
  // Teclado do computador → notas (duas fileiras, estilo de DAW).
  const MAPA = { z: 0, s: 1, x: 2, d: 3, c: 4, v: 5, g: 6, b: 7, h: 8, n: 9, j: 10, m: 11, ",": 12, q: 12, 2: 13, w: 14, 3: 15, e: 16, r: 17, 5: 18, t: 19, 6: 20, y: 21, 7: 22, u: 23, i: 24 };
  const apertadas = new Set();
  function tecla(e, desce) {
    if (APP.visao !== "teclado" || e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = MAPA[e.key.toLowerCase()];
    if (k === undefined) return false;
    const n = 12 * (PREFS.tecladoOitava + 1) + k;
    if (desce) { if (apertadas.has(n)) return true; apertadas.add(n); iniciar(n); }
    else { apertadas.delete(n); soltar(n); }
    return true;
  }
  UI.telas.teclado = { render, aoTocar, tecla, iniciar, soltar, desenhar };
})();
