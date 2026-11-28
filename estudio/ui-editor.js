"use strict";
/*
 * ui-editor.js — editor de áudio (onda): selecionar trecho, cortar, apagar,
 * silenciar, normalizar, fades, inverter, ganho e fatiar em pedaços (por
 * batidas detectadas ou em partes iguais). O original nunca é alterado sem
 * pedir: o resultado é salvo como som novo ou substitui um som seu.
 */
const EDITOR = (() => {
  let ed = null; // { id, nome, taxa, canais:[Float32Array], hist:[], sel:[a,b] (amostras), cv }

  const copia = canais => canais.map(c => c.slice());
  const amostras = () => ed.canais[0].length;
  function selecao() { const [a, b] = ed.sel; return a === b ? [0, amostras()] : [Math.min(a, b), Math.max(a, b)]; }
  function mudar(fn, rotulo) {
    ed.hist.push(copia(ed.canais)); if (ed.hist.length > 30) ed.hist.shift();
    fn();
    ed.rotulo.textContent = rotulo;
    desenhar();
  }

  // ---------- operações (sobre arrays de amostras) ----------
  const OPS = {
    cortar() { const [a, b] = selecao(); ed.canais = ed.canais.map(c => c.slice(a, b)); ed.sel = [0, 0]; },
    apagar() { const [a, b] = selecao(); if (b - a >= amostras()) return; ed.canais = ed.canais.map(c => { const r = new Float32Array(c.length - (b - a)); r.set(c.subarray(0, a)); r.set(c.subarray(b), a); return r; }); ed.sel = [a, a]; },
    silenciar() { const [a, b] = selecao(); for (const c of ed.canais) c.fill(0, a, b); },
    normalizar() { const [a, b] = selecao(); let m = 0; for (const c of ed.canais) for (let i = a; i < b; i++) m = Math.max(m, Math.abs(c[i])); if (m < 1e-6) return; const k = 0.98 / m; for (const c of ed.canais) for (let i = a; i < b; i++) c[i] *= k; },
    fadeIn() { const [a, b] = selecao(); for (const c of ed.canais) for (let i = a; i < b; i++) c[i] *= Math.pow((i - a) / (b - a), 2); },
    fadeOut() { const [a, b] = selecao(); for (const c of ed.canais) for (let i = a; i < b; i++) c[i] *= Math.pow(1 - (i - a) / (b - a), 2); },
    inverter() { const [a, b] = selecao(); for (const c of ed.canais) c.subarray(a, b).reverse(); },
    mais() { const [a, b] = selecao(); for (const c of ed.canais) for (let i = a; i < b; i++) c[i] = clamp(c[i] * 1.4125, -1, 1); },
    menos() { const [a, b] = selecao(); for (const c of ed.canais) for (let i = a; i < b; i++) c[i] *= 0.7079; },
    // Corta silêncio do começo e do fim (abaixo de -50 dB).
    aparar() {
      const lim = 0.00316, n = amostras();
      const alto = i => ed.canais.some(c => Math.abs(c[i]) > lim);
      let a = 0; while (a < n && !alto(a)) a++;
      let b = n; while (b > a && !alto(b - 1)) b--;
      a = Math.max(0, a - Math.floor(ed.taxa * 0.003)); b = Math.min(n, b + Math.floor(ed.taxa * 0.01));
      ed.canais = ed.canais.map(c => c.slice(a, b)); ed.sel = [0, 0];
    },
  };
  // Pontos de ataque (transientes): energia que salta acima da média recente.
  function transientes(c, taxa, sensib = 1.8) {
    const jan = Math.floor(taxa * 0.01), n = Math.floor(c.length / jan), e = new Float32Array(n);
    for (let k = 0; k < n; k++) { let s = 0; for (let i = k * jan; i < (k + 1) * jan; i++) s += c[i] * c[i]; e[k] = s / jan; }
    const pico = Math.max(...e);
    const pontos = [0];
    let ultimo = 0;
    for (let k = 1; k < n; k++) {
      let media = 0, cnt = 0; for (let j = Math.max(0, k - 10); j < k; j++) { media += e[j]; cnt++; }
      media /= cnt || 1;
      if (e[k] > media * sensib && e[k] > pico * 0.02 && k - ultimo >= 8) { pontos.push(k * jan); ultimo = k; }
    }
    return pontos;
  }

  // ---------- desenho e seleção ----------
  function desenhar() {
    const cv = ed.cv, dpr = devicePixelRatio || 1, W = cv.clientWidth || 600, H = cv.clientHeight || 180;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#0c0e13"; g.fillRect(0, 0, W, H);
    const n = amostras(), [a, b] = ed.sel;
    if (a !== b) { g.fillStyle = "rgba(124,92,255,.28)"; const x1 = (Math.min(a, b) / n) * W, x2 = (Math.max(a, b) / n) * W; g.fillRect(x1, 0, x2 - x1, H); }
    g.fillStyle = "#2a3042"; g.fillRect(0, H / 2, W, 1);
    const d = ed.canais[0], d2 = ed.canais[1] || d;
    g.fillStyle = "#22e3a5";
    for (let x = 0; x < W; x++) {
      const i0 = Math.floor((x / W) * n), i1 = Math.max(i0 + 1, Math.floor(((x + 1) / W) * n));
      let mn = 0, mx = 0; const passo = Math.max(1, Math.floor((i1 - i0) / 200));
      for (let i = i0; i < i1; i += passo) { const v = (d[i] + d2[i]) / 2; if (v < mn) mn = v; if (v > mx) mx = v; }
      g.fillRect(x, H / 2 - mx * H * 0.47, 1, Math.max(1, (mx - mn) * H * 0.47));
    }
    for (const p of ed.fatias || []) { g.fillStyle = "#ffc145"; g.fillRect((p / n) * W, 0, 1.5, H); }
    const dur = n / ed.taxa, [s0, s1] = selecao();
    ed.info.textContent = `${formatarTempo(dur)} · ${ed.canais.length === 2 ? "estéreo" : "mono"} · ${Math.round(ed.taxa / 100) / 10} kHz` + (a !== b ? ` · seleção ${((s1 - s0) / ed.taxa).toFixed(2)} s` : " · arraste para selecionar");
  }
  function eventos(cv) {
    let ini = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * amostras()); };
    cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); ini = pos(e); ed.sel = [ini, ini]; desenhar(); });
    cv.addEventListener("pointermove", e => { if (ini == null) return; ed.sel = [ini, pos(e)]; desenhar(); });
    cv.addEventListener("pointerup", () => { ini = null; });
  }
  let tocando = null;
  async function ouvir() {
    if (tocando) { try { tocando.stop(); } catch (e) { /* já parou */ } tocando = null; return; }
    const ctx = await ENGINE.acordar();
    const [a, b] = selecao();
    const buf = paraBuffer(ctx, ed.canais.map(c => c.subarray(a, b)));
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start();
    tocando = s; s.onended = () => { if (tocando === s) tocando = null; };
  }
  function paraBuffer(ctx, canais) {
    const b = ctx.createBuffer(canais.length, Math.max(1, canais[0].length), ed.taxa);
    canais.forEach((c, k) => b.copyToChannel(c instanceof Float32Array ? c : new Float32Array(c), k));
    return b;
  }

  async function salvar(substituir) {
    const ctx = ENGINE.ctx();
    const buf = paraBuffer(ctx, ed.canais);
    const tipo = buf.duration > 6 ? "audio" : (SONS.info(ed.id) || {}).tipo || "bateria";
    const nome = substituir ? ed.nome : (ed.nome.endsWith("(editado)") ? ed.nome : ed.nome + " (editado)");
    const id = await SONS.salvarBuffer(buf, { id: substituir ? ed.id : undefined, nome, tipo, raiz: (SONS.info(ed.id) || {}).raiz ?? 60 });
    toast(substituir ? "Som substituído." : `Salvo em Meus sons como “${nome}”.`);
    pedirRender(); if (UI.telas.sons && APP.visao === "sons") UI.telas.sons.render();
    if (substituir) { ENGINE.sincronizar(); UI.telas.inspetor.forcar(); }
    return id;
  }
  async function fatiar(modo) {
    const n = amostras();
    let pontos;
    if (modo === "batidas") pontos = transientes(ed.canais[0], ed.taxa);
    else pontos = Array.from({ length: modo }, (_, k) => Math.floor((k * n) / modo));
    pontos = pontos.slice(0, 16);
    ed.fatias = pontos; desenhar();
    if (pontos.length < 2) return toast("Não achei batidas separadas neste som. Tente partes iguais.", "info");
    const ok = await confirmar(`Criar ${pontos.length} sons a partir das fatias (marcas amarelas) e uma faixa de bateria para cada um?`, "Criar fatias");
    ed.fatias = null;
    if (!ok) { desenhar(); return; }
    const ctx = ENGINE.ctx(), ids = [];
    for (let k = 0; k < pontos.length; k++) {
      const a = pontos[k], b = k + 1 < pontos.length ? pontos[k + 1] : n;
      const canais = ed.canais.map(c => { const r = c.slice(a, b); const f = Math.min(r.length, Math.floor(ed.taxa * 0.004)); for (let i = 0; i < f; i++) r[r.length - 1 - i] *= i / f; return r; });
      ids.push(await SONS.salvarBuffer(paraBuffer(ctx, canais), { nome: `${ed.nome} · fatia ${k + 1}`, tipo: "bateria" }));
    }
    fecharDialogo();
    editar("Fatiar som", p => {
      ids.forEach((id, k) => p.faixas.push(MODEL.criarFaixa("bateria", { nome: `Fatia ${k + 1}`, som: id, cor: MODEL.CORES[k % MODEL.CORES.length] })));
    }, { tudo: true });
    toast(`${ids.length} fatias viraram faixas na Batida. Use os Pads para tocar.`);
  }

  async function abrir(id) {
    let buf;
    try { buf = await SONS.buffer(id); } catch (e) { return toast(e.message, "erro"); }
    const info = SONS.info(id) || { nome: "Som" };
    const cv = h("canvas", { class: "onda", "aria-label": "Forma de onda" });
    ed = { id, nome: info.nome, taxa: buf.sampleRate, canais: Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, k) => buf.getChannelData(k).slice()), hist: [], sel: [0, 0], cv, info: h("span", { class: "dica" }), rotulo: h("span", { class: "dica" }) };
    const b = (rot, op, dica) => h("button", { type: "button", class: "btn mini", title: dica || "", onclick: () => mudar(OPS[op], rot) }, rot);
    const corpo = h("div", { style: { display: "flex", flexDirection: "column", gap: "10px" } },
      cv, h("div", { class: "barra" }, ed.info, h("span", { class: "espaco" }), ed.rotulo),
      h("div", { class: "barra" },
        h("button", { type: "button", class: "btn mini primario", onclick: ouvir }, "▶ Ouvir / parar"),
        h("button", { type: "button", class: "btn mini", onclick: () => { ed.sel = [0, 0]; desenhar(); } }, "Selecionar tudo"),
        h("button", { type: "button", class: "btn mini", onclick: () => { const v = ed.hist.pop(); if (v) { ed.canais = v; ed.rotulo.textContent = "Desfeito"; desenhar(); } } }, "↶ Desfazer")),
      h("div", { class: "barra" },
        b("Manter seleção", "cortar", "Fica só o trecho selecionado"), b("Apagar seleção", "apagar"), b("Silenciar", "silenciar"), b("Tirar silêncio das pontas", "aparar")),
      h("div", { class: "barra" },
        b("Normalizar", "normalizar", "Sobe o volume até o máximo sem distorcer"), b("+3 dB", "mais"), b("−3 dB", "menos"), b("Fade in", "fadeIn"), b("Fade out", "fadeOut"), b("Inverter", "inverter", "Toca de trás para frente")),
      h("div", { class: "barra" }, h("span", { class: "dica" }, "Fatiar em pads:"),
        h("button", { type: "button", class: "btn mini", onclick: () => fatiar("batidas") }, "Pelas batidas"),
        h("button", { type: "button", class: "btn mini", onclick: () => fatiar(4) }, "4 partes"),
        h("button", { type: "button", class: "btn mini", onclick: () => fatiar(8) }, "8 partes"),
        h("button", { type: "button", class: "btn mini", onclick: () => fatiar(16) }, "16 partes")),
      h("p", { class: "dica" }, "As operações valem para a seleção (ou para o som inteiro, sem seleção). Nada muda no som original até você salvar."));
    eventos(cv);
    const botoes = [{ rotulo: "Fechar", valor: null }, { rotulo: "Salvar como novo", classe: "primario", valor: "novo" }];
    if (id.startsWith("u-")) botoes.splice(1, 0, { rotulo: "Substituir este som", valor: "substituir" });
    const pronto = abrirDialogo({ titulo: `Editar “${info.nome}”`, corpo, botoes, largo: true });
    requestAnimationFrame(desenhar);
    const r = await pronto;
    if (tocando) { try { tocando.stop(); } catch (e) { /* já parou */ } tocando = null; }
    if (r === "novo") await salvar(false);
    if (r === "substituir") await salvar(true);
  }
  return { abrir, transientes };
})();
