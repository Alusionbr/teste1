"use strict";
/*
 * ui-sons.js — biblioteca: sons do app (pacotes), meus sons (importados,
 * gravados ou editados), gravação rápida pelo microfone e download de tudo
 * para usar offline.
 */
(() => {
  const tela = $("#v-sons");
  const st = { pacote: "todos", busca: "", baixando: null };

  const icPlay = () => h("svg", { viewBox: "0 0 24 24", html: '<path d="M7 4.5v15l12-7.5z"/>' });

  async function usarSom(s, como) {
    if (como === "faixa") {
      const f = faixaSel();
      if (!f || (f.tipo !== "bateria" && f.tipo !== "sampler")) return toast("Selecione uma faixa de bateria ou sampler primeiro.", "info");
      editar("Trocar som", p => { const a = MODEL.acharFaixa(p, f.id); a.som = s.id; if (a.tipo === "sampler" && s.raiz != null) a.raiz = s.raiz; });
      SONS.buffer(s.id).then(() => ENGINE.previa(f.id, f.tipo === "sampler" ? (s.raiz ?? 60) : 60)).catch(() => {});
      return toast(`“${f.nome}” agora usa ${s.nome}.`);
    }
    if (como === "bateria") { novaFaixa("bateria", { nome: s.nome, som: s.id }); return toast(`Faixa “${s.nome}” criada na Batida.`); }
    if (como === "sampler") { novaFaixa("sampler", { nome: s.nome, som: s.id, raiz: s.raiz ?? 60 }); return toast(`Sampler “${s.nome}” criado: escreva as notas no Teclado.`); }
    if (como === "arranjo") return porNoArranjo(s.id);
  }
  async function porNoArranjo(somId, inicio) {
    const buf = await SONS.buffer(somId);
    let f = APP.proj.faixas.find(x => x.tipo === "audio");
    if (!f) { f = MODEL.criarFaixa("audio", { nome: "Áudio", cor: "#22e3a5" }); editar("Faixa de áudio", p => p.faixas.push(f)); }
    const pos = inicio ?? (UI.telas.arranjo ? UI.telas.arranjo.inicio : 0);
    editar("Pôr áudio no arranjo", p => { p.clipes.push({ id: MODEL.uid("c"), faixaId: f.id, som: somId, inicio: pos, corte: 0, duracao: buf.duration, ganho: 1 }); p.modo = "musica"; });
    toast("Áudio colocado no Arranjo (modo Música).", "ok", { label: "Ver", run: () => mostrarVisao("arranjo") });
  }

  function itemSom(s, cor, doApp) {
    const usar = h("button", { class: "btn mini primario", title: "Usar este som", onclick: async () => {
      const f = faixaSel();
      const v = await abrirDialogo({ titulo: `Usar “${s.nome}”`, corpo: "Onde colocar este som?", botoes: [
        { rotulo: "Cancelar", valor: null },
        ...(f && (f.tipo === "bateria" || f.tipo === "sampler") ? [{ rotulo: `Na faixa “${f.nome}”`, valor: "faixa" }] : []),
        { rotulo: "Pôr no arranjo (áudio)", valor: "arranjo" },
        { rotulo: "Novo sampler (notas)", valor: "sampler" },
        { rotulo: "Nova faixa de bateria", valor: "bateria", classe: "primario" }] });
      if (v) usarSom(s, v);
    } }, "Usar");
    const el = h("div", { class: "som", style: { "--cor": cor } },
      h("button", { class: "play", "aria-label": "Ouvir " + s.nome, onclick: () => ENGINE.previaSom(s.id).catch(e => toast(e.message, "erro")) }, icPlay()),
      h("div", { class: "info" }, h("b", {}, s.nome), h("small", {}, (s.tipo === "nota" ? "afinado · " : s.tipo === "audio" ? "áudio · " : "") + (s.duracao ? s.duracao.toFixed(2) + " s" : ""))),
      usar);
    if (!doApp) {
      el.append(h("button", { class: "btn mini", title: "Editar a onda", onclick: () => EDITOR.abrir(s.id) }, "Editar"));
      el.append(h("button", { class: "btn mini", title: "Mais", onclick: () => maisOpcoes(s) }, "⋯"));
    } else el.append(h("button", { class: "btn mini", title: "Abrir no editor para cortar, inverter ou fatiar (salva como som seu)", onclick: () => EDITOR.abrir(s.id) }, "Editar"));
    return el;
  }
  async function maisOpcoes(s) {
    const r = await abrirDialogo({ titulo: s.nome, corpo: "O que fazer com este som?", botoes: [{ rotulo: "Cancelar", valor: null }, { rotulo: "Baixar WAV", valor: "baixar" }, { rotulo: "Renomear", valor: "renomear" }, { rotulo: "Apagar", valor: "apagar", classe: "perigo" }] });
    if (r === "baixar") baixarArquivo(await SONS.bytesDoSom(s.id), nomeArquivo(s.nome) + ".wav", "audio/wav");
    if (r === "renomear") { const n = await perguntarTexto("Novo nome", s.nome); if (n) { await SONS.renomear(s.id, n); render(); } }
    if (r === "apagar") {
      const usado = APP.proj.faixas.some(f => f.som === s.id) || APP.proj.clipes.some(c => c.som === s.id);
      if (await confirmar(usado ? `“${s.nome}” é usado neste projeto e vai ficar mudo onde aparece. Apagar mesmo assim?` : `Apagar “${s.nome}” deste aparelho?`, "Apagar", true)) { await SONS.apagar(s.id); render(); pedirRender(); }
    }
  }

  async function importar(arquivos) {
    let ok = 0;
    for (const a of arquivos) {
      try { await SONS.importarArquivo(a); ok++; } catch (e) { toast(`Não abri “${a.name}”: ${e.message || "formato não suportado neste navegador"}.`, "erro"); }
    }
    if (ok) toast(`${ok} som(ns) importado(s) para Meus sons.`);
    render();
  }
  // Gravação rápida (sem a batida): vira um som seu e abre no editor.
  async function gravarRapido() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { return toast("Sem acesso ao microfone. Libere a permissão no navegador.", "erro"); }
    const rec = new MediaRecorder(stream), partes = [];
    rec.ondataavailable = e => e.data.size && partes.push(e.data);
    const relogio = h("div", { style: { font: "600 28px var(--mono)", textAlign: "center", color: "var(--perigo)" } }, "0:00.0");
    const t0 = performance.now();
    const timer = setInterval(() => { relogio.textContent = formatarTempo((performance.now() - t0) / 1000); if (performance.now() - t0 > 120000) fecharDialogo(); }, 100);
    rec.start();
    await abrirDialogo({ titulo: "Gravando…", corpo: h("div", {}, relogio, h("p", { class: "dica", style: { textAlign: "center" } }, "Fale, cante ou toque. Máximo de 2 minutos.")), botoes: [{ rotulo: "■ Parar", classe: "primario", valor: true }] });
    clearInterval(timer);
    const fim = new Promise(ok => { rec.onstop = ok; }); rec.stop(); await fim;
    stream.getTracks().forEach(t => t.stop());
    try {
      const buf = await SONS.decodificar(await new Blob(partes, { type: rec.mimeType }).arrayBuffer());
      const id = await SONS.salvarBuffer(buf, { nome: "Gravação " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), tipo: buf.duration > 6 ? "audio" : "bateria" });
      render();
      EDITOR.abrir(id);
    } catch (e) { toast("Não consegui ler a gravação neste navegador.", "erro"); }
  }

  function render() {
    tela.innerHTML = "";
    const busca = h("input", { type: "search", placeholder: "Procurar som…", value: st.busca, "aria-label": "Procurar som" });
    busca.addEventListener("input", () => { st.busca = busca.value; desenharListas(); });
    const entrada = h("input", { type: "file", accept: "audio/*,.wav,.mp3,.ogg,.m4a,.flac,.aac,.webm", multiple: true, class: "oculto" });
    entrada.addEventListener("change", () => { importar([...entrada.files]); entrada.value = ""; });
    const zona = h("div", { class: "soltar-aqui" }, "Arraste arquivos de áudio para cá (WAV, MP3, OGG, M4A…) ou ",
      h("button", { class: "btn mini", onclick: () => entrada.click() }, "escolha no aparelho"), entrada);
    zona.addEventListener("dragover", e => { e.preventDefault(); zona.classList.add("sobre"); });
    zona.addEventListener("dragleave", () => zona.classList.remove("sobre"));
    zona.addEventListener("drop", e => { e.preventDefault(); zona.classList.remove("sobre"); importar([...e.dataTransfer.files].filter(f => f.type.startsWith("audio") || /\.(wav|mp3|ogg|m4a|flac|aac|webm)$/i.test(f.name))); });
    const progresso = h("div", { class: "progresso oculto" }, h("i"));
    const baixar = h("button", { class: "btn mini", onclick: async () => {
      baixar.disabled = true; progresso.classList.remove("oculto");
      const r = await SONS.baixarTodos((ok, total) => { progresso.firstChild.style.width = (ok / total) * 100 + "%"; });
      toast(r.ok === r.total ? "Todos os sons estão guardados neste aparelho. Funciona sem internet." : `${r.ok} de ${r.total} sons guardados. Tente de novo com internet.`, r.ok === r.total ? "ok" : "erro");
      baixar.disabled = false;
    } }, "Guardar todos para usar offline");
    tela.append(
      h("div", { class: "barra" }, h("div", { class: "titulo-visao" }, h("h1", {}, "Sons")), busca, h("span", { class: "espaco" }), baixar),
      progresso,
      h("div", { class: "cartao" }, h("h2", {}, "Meus sons"),
        h("div", { class: "barra", style: { marginBottom: "10px" } }, h("button", { class: "btn primario", onclick: gravarRapido }, "● Gravar do microfone"), h("span", { class: "dica" }, "Gravações e importações ficam só neste aparelho. Exporte o projeto (.zip) para levar junto.")),
        zona, h("div", { id: "listaMeus", class: "lista-sons", style: { marginTop: "10px" } })),
      h("div", { class: "cartao" }, h("h2", {}, "Biblioteca do Pulso"),
        h("p", {}, "Todos os sons foram sintetizados pelo próprio app: são livres para usar em qualquer música, inclusive comercial, sem crédito nem pagamento."),
        h("div", { id: "chipsPacotes", style: { marginBottom: "10px" } }),
        h("div", { id: "listaPacotes", class: "lista-sons" })));
    desenharListas();
  }
  function desenharListas() {
    const q = st.busca.trim().toLowerCase(), casa = s => !q || s.nome.toLowerCase().includes(q);
    const meus = $("#listaMeus", tela), lp = $("#listaPacotes", tela), cp = $("#chipsPacotes", tela);
    if (!meus) return;
    meus.innerHTML = "";
    const us = SONS.usuario.filter(casa);
    if (!us.length) meus.append(h("p", { class: "dica" }, SONS.usuario.length ? "Nenhum som seu com esse nome." : "Ainda não há sons seus. Importe ou grave."));
    for (const s of us) meus.append(itemSom(s, "#22e3a5", false));
    const pacotes = SONS.catalogo.pacotes;
    cp.innerHTML = "";
    cp.append(chips([["todos", "Todos"], ...pacotes.map(p => [p.id, p.nome])], st.pacote, v => { st.pacote = v; desenharListas(); }));
    lp.innerHTML = "";
    for (const p of pacotes) {
      if (st.pacote !== "todos" && st.pacote !== p.id) continue;
      for (const s of p.sons) if (casa(s) || p.nome.toLowerCase().includes(q)) lp.append(itemSom(s, p.cor, true));
    }
  }
  UI.telas.sons = { render };
  UI.porNoArranjo = porNoArranjo;
  UI.importarAudios = importar;
})();
