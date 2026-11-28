"use strict";
/*
 * ui.js — liga tudo: abre o último projeto, topo (transporte, BPM, desfazer),
 * abas, gravação, atalhos de teclado e o laço que anda com a música.
 * Regras de negócio não moram aqui: só eventos e chamadas aos módulos.
 */
function mostrarVisao(nome) {
  APP.visao = nome;
  for (const s of $$(".visao")) s.classList.toggle("ativa", s.id === "v-" + nome);
  for (const b of $$("#abas button")) b.classList.toggle("ativa", b.dataset.visao === nome);
  $("#inspetor").classList.remove("aberto");
  const t = UI.telas[nome];
  if (t) t.render();
  if (nome === "mixer" && UI.laco) UI.laco(); // medidores andam mesmo parado
}

(() => {
  // ---------- topo ----------
  const bpm = $("#bpm");
  UI.telas.topo = {
    render() {
      const p = APP.proj;
      $("#nomeProjeto").textContent = p.nome;
      document.title = `${p.nome} — Pulso Estúdio`;
      if (document.activeElement !== bpm) bpm.value = p.bpm;
      for (const b of $$(".troca-modo button")) b.setAttribute("aria-checked", String(b.dataset.modo === p.modo));
      $("#btMetronomo").setAttribute("aria-pressed", String(!!PREFS.metronomo));
      $("#btDesfazer").disabled = !APP.desfazer.length;
      $("#btRefazer").disabled = !APP.refazer.length;
      if (!ENGINE.tocando) $("#relogio").textContent = p.modo === "musica" ? posTexto(UI.telas.arranjo.inicio) : "1.1";
    },
  };
  const posTexto = passo => `${Math.floor(passo / 16) + 1}.${Math.floor((passo % 16) / 4) + 1}`;

  $("#nomeProjeto").addEventListener("click", async () => {
    const n = await perguntarTexto("Nome do projeto", APP.proj.nome);
    if (n) editar("Renomear projeto", p => { p.nome = n; });
  });
  bpm.addEventListener("change", () => editar("Andamento", p => { p.bpm = clamp(Math.round(+bpm.value || p.bpm), 40, 240); }, { chave: "bpm" }));
  bpm.addEventListener("keydown", e => { if (e.key === "Enter") bpm.blur(); });
  for (const b of $$(".troca-modo button")) b.addEventListener("click", () => {
    editar("Modo", p => { p.modo = b.dataset.modo; }, { leve: true });
    pedirRender();
    if (ENGINE.tocando) tocar();
  });
  $("#btMetronomo").addEventListener("click", () => { PREFS.metronomo = !PREFS.metronomo; salvarPrefs(); pedirRender(); });
  $("#btDesfazer").addEventListener("click", desfazer);
  $("#btRefazer").addEventListener("click", refazer);
  $("#btExportar").addEventListener("click", async () => {
    const p = APP.proj;
    const r = await abrirDialogo({ titulo: "Exportar", corpo: "Mais opções (stems, MIDI, projeto completo) ficam na aba Projeto.",
      botoes: [{ rotulo: "Cancelar", valor: null }, { rotulo: "Mais opções", valor: "mais" }, { rotulo: "Loop (WAV)", valor: "padrao" }, ...(p.arranjo.length || p.clipes.length ? [{ rotulo: "Música (WAV)", valor: "musica", classe: "primario" }] : [])] });
    if (r === "mais") mostrarVisao("projeto");
    else if (r) UI.exportarWav(r);
  });
  let taps = [];
  $("#btTap").addEventListener("click", () => {
    const agora = performance.now();
    if (taps.length && agora - taps[taps.length - 1] > 2000) taps = [];
    taps.push(agora); taps = taps.slice(-6);
    if (taps.length >= 3) {
      const media = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      editar("Tap tempo", p => { p.bpm = clamp(Math.round(60000 / media), 40, 240); }, { chave: "bpm" });
    }
  });
  for (const b of $$("#abas button")) b.addEventListener("click", () => mostrarVisao(b.dataset.visao));

  // ---------- tocar e gravar ----------
  async function tocar() {
    const p = APP.proj;
    if (p.modo === "musica" && !p.arranjo.length && !p.clipes.length) {
      toast("O arranjo está vazio: tocando o padrão. Monte a música na aba Arranjo.", "info");
      editar("Modo", q => { q.modo = "padrao"; }, { leve: true }); pedirRender();
    }
    await ENGINE.tocar({ modo: APP.proj.modo, desde: APP.proj.modo === "musica" ? UI.telas.arranjo.inicio : 0 });
    laco();
  }
  $("#btTocar").addEventListener("click", () => (ENGINE.tocando ? (ENGINE.gravando ? pararGravacao() : ENGINE.parar()) : tocar()));

  async function gravar() {
    if (ENGINE.gravando) return pararGravacao();
    let f = faixaSel();
    if (!f || f.tipo !== "audio") f = APP.proj.faixas.find(x => x.tipo === "audio");
    if (!f) { f = MODEL.criarFaixa("audio", { nome: "Voz", cor: "#22e3a5" }); editar("Faixa de voz", p => p.faixas.push(f)); }
    const p = APP.proj;
    if (!p.arranjo.length) {
      const pd = MODEL.padraoAtual(p);
      const temBatida = Object.values(pd.celulas).some(l => l.length) || Object.values(pd.notas).some(l => l.length);
      if (temBatida) {
        editar("Arranjo para gravar", q => { for (let k = 0; k < 8; k++) q.arranjo.push({ id: MODEL.uid("b"), padraoId: pd.id, pista: 0, inicio: k * MODEL.compassosDoPadrao(pd) }); });
        toast("Pus o padrão 8 vezes no arranjo para você gravar por cima.", "info");
      }
    }
    editar("Modo", q => { q.modo = "musica"; }, { leve: true });
    try {
      await ENGINE.gravar(f.id, UI.telas.arranjo.inicio);
      toast(PREFS.contagem ? "Contando 1 compasso… e gravando." : "Gravando.", "info");
      laco();
    } catch (e) {
      toast(e.name === "NotAllowedError" ? "Sem acesso ao microfone. Libere a permissão no navegador." : "Não consegui gravar: " + e.message, "erro");
    }
    pedirRender();
  }
  async function pararGravacao() {
    const r = await ENGINE.pararGravacao();
    if (!r) return toast("A gravação veio vazia.", "erro");
    const n = APP.proj.clipes.length + 1;
    const id = await SONS.salvarBuffer(r.buf, { nome: `${APP.proj.nome} · gravação ${n}`, tipo: "audio" });
    editar("Gravação", p => { p.clipes.push({ id: MODEL.uid("c"), faixaId: r.faixaId, som: id, inicio: r.inicio, corte: r.corte, duracao: Math.max(0.05, r.buf.duration - r.corte), ganho: 1 }); }, { tudo: true });
    toast(`Gravação de ${formatarTempo(r.buf.duration)} no arranjo.`, "ok", { label: "Ver", run: () => mostrarVisao("arranjo") });
  }
  $("#btGravar").addEventListener("click", gravar);

  // Laço da tela: relógio, cabeça de leitura e medidores enquanto toca.
  let rodando = false;
  function laco() {
    if (rodando) return;
    rodando = true;
    const quadro = () => {
      const pos = ENGINE.posicao();
      if (pos) $("#relogio").textContent = posTexto(Math.floor(pos.passo));
      const t = UI.telas[APP.visao];
      if (t && t.aoTocar) t.aoTocar(pos);
      if (APP.visao === "mixer") UI.telas.mixer.animar();
      if (ENGINE.tocando || APP.visao === "mixer") requestAnimationFrame(quadro);
      else { rodando = false; if (t && t.aoTocar) t.aoTocar(null); UI.telas.topo.render(); }
    };
    requestAnimationFrame(quadro);
  }
  UI.laco = laco;
  ENGINE.aoTocarPasso = () => { pedirRender(); };

  // ---------- atalhos ----------
  const digitando = el => el && (el.tagName === "INPUT" && !["range", "checkbox", "radio", "button"].includes(el.type) || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
  addEventListener("keydown", e => {
    if (digitando(document.activeElement) || pilhaDialogos.length) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? refazer() : desfazer(); return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); refazer(); return; }
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); salvarAgora().then(() => toast("Salvo neste aparelho.")); return; }
    if (e.altKey && /^[1-6]$/.test(e.key)) { e.preventDefault(); mostrarVisao(["batida", "teclado", "arranjo", "mixer", "sons", "projeto"][+e.key - 1]); return; }
    if (e.code === "Space") { e.preventDefault(); if (!e.repeat) $("#btTocar").click(); return; }
    if (e.repeat) { if (APP.visao === "teclado" && UI.telas.teclado.tecla(e, true)) e.preventDefault(); return; }
    if (UI.telas.batida.teclaPad(e) || UI.telas.teclado.tecla(e, true)) { e.preventDefault(); return; }
    if (mod || e.altKey) return;
    if (e.key === "r" || e.key === "R") gravar();
    else if (e.key === "m" || e.key === "M") $("#btMetronomo").click();
    else if (e.key === "Escape") $("#inspetor").classList.remove("aberto");
  });
  addEventListener("keyup", e => { if (!digitando(document.activeElement)) UI.telas.teclado.tecla(e, false); });
  // Arquivo solto em qualquer lugar da janela: projeto, MIDI ou áudio.
  addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  addEventListener("drop", e => {
    if (e.defaultPrevented || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    for (const a of e.dataTransfer.files) UI.importarArquivo(a);
  });

  // ---------- início ----------
  async function iniciar() {
    let proj = null;
    try {
      if (PREFS.ultimoProjeto) { const r = await DB.get("projetos", PREFS.ultimoProjeto); if (r) proj = JSON.parse(r.dados); }
      if (!proj) { const todos = await DB.all("projetos"); if (todos.length) proj = JSON.parse(todos.sort((a, b) => (b.alteradoEm || "").localeCompare(a.alteradoEm || ""))[0].dados); }
    } catch (e) { /* sem IndexedDB (navegação privada antiga): usa a cópia local */ }
    if (!proj) { try { proj = JSON.parse(localStorage.getItem("pulso:v1:copia")); } catch (e) { proj = null; } }
    APP.proj = proj ? MODEL.normalizarProjeto(proj) : MODEL.criarProjeto("Minha primeira batida");
    APP.ouvintes.add(opcoes => {
      ENGINE.sincronizar();
      if (!opcoes.leve) pedirRender();
    });
    await SONS.iniciar();
    mostrarVisao("batida");
    UI.telas.topo.render();
    UI.telas.inspetor.render();
    if (!proj) salvarAgora();
    if (!PREFS.dicaVista) {
      PREFS.dicaVista = true; salvarPrefs();
      toast("Bem-vindo! Toque em “✦ Gerar uma batida” para começar, ou monte um kit e programe do zero.", "info");
    }
    // Áudio só liga depois de um toque (regra dos navegadores).
    const acordar = () => { ENGINE.acordar(); removeEventListener("pointerdown", acordar); };
    addEventListener("pointerdown", acordar);
  }
  iniciar();
})();
