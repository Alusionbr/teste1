"use strict";
/*
 * ui-arranjo.js — a música inteira: pistas de padrões (blocos por compasso)
 * e pistas de áudio (clipes gravados ou importados).
 *
 * Toque no vazio de uma pista põe o padrão escolhido na paleta; arraste um
 * bloco para mover; toque num bloco para selecioná-lo. Na régua, toque para
 * escolher de onde a música começa a tocar.
 */
(() => {
  const tela = $("#v-arranjo");
  const st = { zoom: 1, padrao: null, sel: null, inicio: 0, pistas: 4 };
  let conteudo = null, cabeca = null, marca = null;
  const larguraCompasso = () => Math.round((UI.celular() ? 64 : 92) * st.zoom);
  const NOME_W = 120;
  const sp = () => MODEL.segPorPasso(APP.proj.bpm);

  function paleta() {
    const p = APP.proj;
    if (!st.padrao || !MODEL.acharPadrao(p, st.padrao)) st.padrao = p.padraoAtual;
    const box = h("div", { class: "paleta" }, h("span", { class: "dica" }, "Pôr:"));
    p.padroes.forEach((pd, k) => box.append(h("button", { class: "btn mini", "aria-pressed": String(pd.id === st.padrao), style: { "--cor": corPadrao(k) }, onclick: () => { st.padrao = pd.id; render(); } }, pd.nome)));
    return box;
  }
  const corPadrao = k => MODEL.CORES[k % MODEL.CORES.length];

  function acoesSel() {
    const p = APP.proj;
    const b = st.sel && p.arranjo.find(x => x.id === st.sel.id);
    const c = st.sel && p.clipes.find(x => x.id === st.sel.id);
    const box = h("div", { class: "barra" });
    if (b) {
      const pd = MODEL.acharPadrao(p, b.padraoId);
      box.append(h("b", {}, pd.nome),
        h("button", { class: "btn mini", onclick: () => { editar("Abrir padrão", q => { q.padraoAtual = b.padraoId; }); mostrarVisao("batida"); } }, "Editar padrão"),
        h("button", { class: "btn mini", onclick: () => editar("Duplicar bloco", q => { const n = { id: MODEL.uid("b"), padraoId: b.padraoId, pista: b.pista, inicio: MODEL.primeiroLivre(q, b.pista, MODEL.compassosDoPadrao(pd)) }; q.arranjo.push(n); st.sel = { tipo: "bloco", id: n.id }; }) }, "Repetir"),
        h("button", { class: "btn mini", onclick: () => editar("Tornar único", q => { const c2 = MODEL.duplicarPadrao(q, MODEL.acharPadrao(q, b.padraoId)); q.arranjo.find(x => x.id === b.id).padraoId = c2.id; }) }, "Tornar único"),
        h("button", { class: "btn mini perigo", onclick: () => { editar("Tirar bloco", q => { q.arranjo = q.arranjo.filter(x => x.id !== b.id); }); st.sel = null; } }, "Tirar"));
    } else if (c) {
      const f = MODEL.acharFaixa(p, c.faixaId);
      box.append(h("b", {}, SONS.nome(c.som)),
        h("span", { class: "dica" }, `${f ? f.nome : ""} · ${c.duracao.toFixed(1)} s`),
        h("label", { class: "linha", style: { minWidth: "160px" } }, deslizante({ rotulo: "Volume do clipe", valor: c.ganho, min: 0, max: 2, formato: fmt.pct, aoMudar: v => editar("Volume do clipe", q => { q.clipes.find(x => x.id === c.id).ganho = v; }, { chave: "clipe" + c.id, leve: true }) })),
        h("button", { class: "btn mini", title: "Corta o clipe na posição de início (marca amarela)", onclick: () => dividirClipe(c) }, "Dividir na marca"),
        h("button", { class: "btn mini", onclick: () => editar("Duplicar clipe", q => { const n = { ...c, id: MODEL.uid("c"), inicio: c.inicio + c.duracao / sp() }; q.clipes.push(n); st.sel = { tipo: "clipe", id: n.id }; }) }, "Duplicar"),
        h("button", { class: "btn mini", onclick: () => EDITOR.abrir(c.som) }, "Editar áudio"),
        h("button", { class: "btn mini perigo", onclick: () => { editar("Apagar clipe", q => { q.clipes = q.clipes.filter(x => x.id !== c.id); }); st.sel = null; } }, "Apagar"));
    } else box.append(h("span", { class: "dica" }, "Toque numa pista para pôr o padrão escolhido. Arraste blocos para mover. Toque na régua para escolher de onde tocar."));
    return box;
  }
  function dividirClipe(c) {
    const corte = (st.inicio - c.inicio) * sp();
    if (corte <= 0.05 || corte >= c.duracao - 0.05) return toast("Ponha a marca amarela (toque na régua) dentro do clipe.", "info");
    editar("Dividir clipe", q => {
      const x = q.clipes.find(k => k.id === c.id);
      const n = { ...x, id: MODEL.uid("c"), inicio: st.inicio, corte: x.corte + corte, duracao: x.duracao - corte };
      x.duracao = corte; q.clipes.push(n);
    });
  }

  function render() {
    const p = APP.proj;
    tela.innerHTML = "";
    const totalComp = Math.max(16, Math.ceil(MODEL.duracaoMusica(p) / 16) + 8);
    st.pistas = Math.max(st.pistas, ...p.arranjo.map(b => b.pista + 2), 2);
    const L = larguraCompasso(), W = NOME_W + totalComp * L;
    const topo = h("div", { class: "barra" },
      h("div", { class: "titulo-visao" }, h("h1", {}, "Arranjo")),
      h("span", { class: "dica" }, `${formatarTempo(MODEL.duracaoMusica(p) * sp())} · ${Math.ceil(MODEL.duracaoMusica(p) / 16)} compassos`),
      h("span", { class: "espaco" }),
      h("button", { class: "btn mini", onclick: () => { st.pistas++; render(); } }, "+ Pista"),
      h("button", { class: "btn mini", onclick: () => { st.zoom = clamp(st.zoom / 1.25, 0.4, 3); render(); } }, "−"),
      h("button", { class: "btn mini", onclick: () => { st.zoom = clamp(st.zoom * 1.25, 0.4, 3); render(); } }, "+"),
      h("button", { class: "btn mini", title: "Põe o padrão aberto repetido 4 vezes no fim da pista 1", onclick: () => editar("Encher", q => { const pd = MODEL.acharPadrao(q, st.padrao) || MODEL.padraoAtual(q); for (let k = 0; k < 4; k++) q.arranjo.push({ id: MODEL.uid("b"), padraoId: pd.id, pista: 0, inicio: MODEL.primeiroLivre(q, 0, MODEL.compassosDoPadrao(pd)) }); q.modo = "musica"; }) }, "+4× padrão"));
    const arr = h("div", { class: "arr" });
    conteudo = h("div", { class: "arr-conteudo", style: { width: W + "px" } });
    // régua
    const regua = h("div", { class: "arr-regua", style: { width: W + "px" } });
    for (let c = 0; c < totalComp; c++) regua.append(h("span", { style: { left: NOME_W + c * L + "px" } }, String(c + 1)));
    regua.addEventListener("pointerdown", e => {
      const r = conteudo.getBoundingClientRect();
      const passo = Math.max(0, Math.round(((e.clientX - r.left - NOME_W) / L) * 4) * 4);
      st.inicio = passo; posicionarMarca();
      if (ENGINE.tocando && ENGINE.modo === "musica") ENGINE.tocar({ modo: "musica", desde: passo });
    });
    conteudo.append(regua);
    // pistas de padrões
    for (let k = 0; k < st.pistas; k++) {
      const pista = h("div", { class: "arr-pista", "data-pista": k, style: { width: W + "px" } }, h("div", { class: "arr-pista-nome" }, `Pista ${k + 1}`));
      pista.addEventListener("pointerdown", e => { if (e.target !== pista) return; porBloco(e, k); });
      for (const b of p.arranjo.filter(x => x.pista === k)) {
        const pd = MODEL.acharPadrao(p, b.padraoId); if (!pd) continue;
        const idx = p.padroes.indexOf(pd);
        const el = h("div", { class: "bloco" + (st.sel && st.sel.id === b.id ? " sel" : ""), style: { left: NOME_W + b.inicio * L + "px", width: MODEL.compassosDoPadrao(pd) * L - 2 + "px", "--cor": corPadrao(idx) }, title: pd.nome }, pd.nome);
        arrastavel(el, "bloco", b);
        pista.append(el);
      }
      conteudo.append(pista);
    }
    // pistas de áudio
    for (const f of p.faixas.filter(x => x.tipo === "audio")) {
      const pista = h("div", { class: "arr-pista audio", style: { width: W + "px" } }, h("div", { class: "arr-pista-nome", style: { color: f.cor } }, f.nome));
      for (const c of p.clipes.filter(x => x.faixaId === f.id)) {
        const el = h("div", { class: "bloco clipe" + (st.sel && st.sel.id === c.id ? " sel" : ""), style: { left: NOME_W + (c.inicio / 16) * L + "px", width: Math.max(8, (c.duracao / sp() / 16) * L - 2) + "px", "--cor": f.cor } }, SONS.nome(c.som));
        desenharOnda(el, c, (c.duracao / sp() / 16) * L);
        arrastavel(el, "clipe", c);
        pista.append(el);
      }
      conteudo.append(pista);
    }
    cabeca = h("div", { class: "cabeca oculto" });
    marca = h("div", { class: "marca-inicio" });
    conteudo.append(cabeca, marca);
    arr.append(conteudo);
    const pistaAudio = p.faixas.some(x => x.tipo === "audio") ? null : h("p", { class: "dica" }, "Para gravar voz: toque ● no topo. Uma pista de áudio é criada e o que você cantar entra aqui, alinhado à batida.");
    tela.append(...[topo, paleta(), acoesSel(), arr, pistaAudio].filter(Boolean));
    posicionarMarca();
    if (!p.arranjo.length && !p.clipes.length) tela.insertBefore(h("div", { class: "vazio" }, h("strong", {}, "Arranjo vazio"), "Monte a música enfileirando padrões: intro, refrão, ponte… Toque numa pista para pôr o padrão escolhido acima, ou use “+4× padrão”."), arr);
  }
  function posicionarMarca() { if (marca) marca.style.left = NOME_W + (st.inicio / 16) * larguraCompasso() + "px"; }
  function porBloco(e, pista) {
    const p = APP.proj, pd = MODEL.acharPadrao(p, st.padrao) || MODEL.padraoAtual(p);
    const r = conteudo.getBoundingClientRect();
    const comp = Math.max(0, Math.floor((e.clientX - r.left - NOME_W) / larguraCompasso()));
    const n = MODEL.compassosDoPadrao(pd);
    const choque = p.arranjo.some(b => b.pista === pista && (() => { const o = MODEL.acharPadrao(p, b.padraoId); return b.inicio < comp + n && b.inicio + MODEL.compassosDoPadrao(o) > comp; })());
    if (choque) return;
    const id = MODEL.uid("b");
    editar("Pôr padrão", q => { q.arranjo.push({ id, padraoId: pd.id, inicio: comp, pista }); if (q.arranjo.length === 1) q.modo = "musica"; });
    st.sel = { tipo: "bloco", id };
  }
  function arrastavel(el, tipo, item) {
    el.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      const L = larguraCompasso(), x0 = e.clientX, y0 = e.clientY, ini0 = item.inicio, pista0 = item.pista;
      const id = MODEL.uid("arr");
      let moveu = false;
      const mover = ev => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!moveu && Math.hypot(dx, dy) < 6) return;
        moveu = true;
        if (tipo === "bloco") {
          const novo = Math.max(0, ini0 + Math.round(dx / L));
          const novaPista = clamp(pista0 + Math.round(dy / 58), 0, st.pistas - 1);
          el.style.left = NOME_W + novo * L + "px";
          el.style.transform = `translateY(${(novaPista - pista0) * 58}px)`;
          el.dataset.novo = novo; el.dataset.pista = novaPista;
        } else {
          const novo = Math.max(0, ini0 + Math.round((dx / L) * 16 * 4) / 4); // passo de 1/4 de semicolcheia
          el.style.left = NOME_W + (novo / 16) * L + "px";
          el.dataset.novo = novo;
        }
      };
      const soltar = () => {
        el.removeEventListener("pointermove", mover);
        st.sel = { tipo, id: item.id };
        if (moveu) {
          editar(tipo === "bloco" ? "Mover bloco" : "Mover clipe", q => {
            const alvo = (tipo === "bloco" ? q.arranjo : q.clipes).find(x => x.id === item.id);
            if (!alvo) return;
            alvo.inicio = +el.dataset.novo;
            if (tipo === "bloco") alvo.pista = +el.dataset.pista;
          }, { chave: id });
        } else render();
      };
      el.addEventListener("pointermove", mover);
      el.addEventListener("pointerup", soltar, { once: true });
      el.addEventListener("pointercancel", soltar, { once: true });
    });
  }
  function desenharOnda(el, c, w) {
    const buf = SONS.bufferPronto(c.som);
    if (!buf || w < 4) { if (!buf) SONS.buffer(c.som).then(() => pedirRender()).catch(() => {}); return; }
    const cv = h("canvas"); const H = 48, W = Math.min(4000, Math.ceil(w));
    cv.width = W; cv.height = H; cv.style.width = W + "px"; cv.style.height = H + "px";
    const g = cv.getContext("2d"), d = buf.getChannelData(0), ini = Math.floor(c.corte * buf.sampleRate), n = Math.floor(c.duracao * buf.sampleRate);
    g.fillStyle = "#fff";
    for (let x = 0; x < W; x++) {
      let m = 0; const a = ini + Math.floor((x / W) * n), b = ini + Math.floor(((x + 1) / W) * n);
      for (let i = a; i < b && i < d.length; i += 4) m = Math.max(m, Math.abs(d[i]));
      const y = m * H * 0.9; g.fillRect(x, (H - y) / 2, 1, Math.max(1, y));
    }
    el.append(cv);
  }
  function aoTocar(pos) {
    if (!cabeca) return;
    if (!pos || pos.modo !== "musica") { cabeca.classList.add("oculto"); return; }
    cabeca.classList.remove("oculto");
    cabeca.style.left = NOME_W + (pos.passo / 16) * larguraCompasso() + "px";
  }
  UI.telas.arranjo = { render, aoTocar, get inicio() { return st.inicio; }, set inicio(v) { st.inicio = v; } };
})();
