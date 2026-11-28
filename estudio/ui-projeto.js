"use strict";
/*
 * ui-projeto.js — projetos (abrir, criar, duplicar, apagar), exportação
 * (WAV, stems, MIDI, projeto completo .zip), importação e preferências.
 *
 * Importar nunca substitui sem perguntar. O .zip do projeto leva os sons
 * do usuário junto, então abre igual em outro aparelho.
 */
(() => {
  const tela = $("#v-projeto");
  let instalar = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); instalar = e; if (APP.visao === "projeto") render(); });

  // Papel → nota de bateria do General MIDI (para abrir em outro programa).
  const GM = { kick: 36, caixa: 38, palma: 39, chimbal: 42, aberto: 46, perc: 47, perc2: 45, efeito: 49 };
  const GM_VOLTA = { 35: "kick", 36: "kick", 38: "caixa", 40: "caixa", 37: "perc", 39: "palma", 42: "chimbal", 44: "chimbal", 46: "aberto", 41: "perc2", 43: "perc2", 45: "perc2", 47: "perc", 48: "perc", 50: "perc", 49: "efeito", 51: "efeito", 57: "efeito" };
  const SOM_GM = { kick: "trap/kick", caixa: "trap/snare", palma: "trap/clap", chimbal: "trap/hat-fechado", aberto: "trap/hat-aberto", perc: "percussao/conga-alta", perc2: "percussao/conga-baixa", efeito: "house/crash" };

  // ---------- projetos ----------
  async function abrirProjeto(proj, aviso) {
    await salvarAgora();
    APP.proj = MODEL.normalizarProjeto(proj);
    APP.desfazer = []; APP.refazer = [];
    APP.faixaSel = null; APP.pagina = 0;
    ENGINE.parar();
    ENGINE.sincronizar();
    projetoMudou({ tudo: true });
    await salvarAgora();
    SONS.prepararProjeto(APP.proj);
    if (aviso) toast(aviso);
  }
  async function novoProjeto() {
    const nome = await perguntarTexto("Novo projeto", "Projeto " + new Date().toLocaleDateString("pt-BR"));
    if (!nome) return;
    await abrirProjeto(MODEL.criarProjeto(nome), `“${nome}” criado.`);
    mostrarVisao("batida");
  }
  async function listaProjetos() {
    const box = h("div", { class: "lista-sons" });
    let lista = [];
    try { lista = (await DB.all("projetos")).sort((a, b) => (b.alteradoEm || "").localeCompare(a.alteradoEm || "")); } catch (e) { /* sem banco */ }
    for (const r of lista) {
      const atual = r.id === APP.proj.id;
      box.append(h("div", { class: "som", style: { "--cor": atual ? "var(--acento2)" : "var(--acento)" } },
        h("div", { class: "info" }, h("b", {}, r.nome + (atual ? " (aberto)" : "")), h("small", {}, new Date(r.alteradoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))),
        atual ? null : h("button", { class: "btn mini primario", onclick: () => abrirProjeto(JSON.parse(r.dados), `“${r.nome}” aberto.`) }, "Abrir"),
        h("button", { class: "btn mini", onclick: async () => { const c = JSON.parse(r.dados); c.id = MODEL.uid("proj"); c.nome = r.nome + " (cópia)"; await DB.put("projetos", { id: c.id, nome: c.nome, alteradoEm: new Date().toISOString(), dados: JSON.stringify(c) }); render(); } }, "Duplicar"),
        atual ? null : h("button", { class: "btn mini perigo", onclick: async () => { if (await confirmar(`Apagar o projeto “${r.nome}” deste aparelho? Os sons que você gravou continuam em Meus sons.`, "Apagar", true)) { await DB.del("projetos", r.id); render(); } } }, "Apagar")));
    }
    if (!lista.length) box.append(h("p", { class: "dica" }, "Nenhum projeto salvo ainda."));
    return box;
  }

  // ---------- exportação ----------
  async function comAviso(texto, fn) {
    const aviso = h("div", { class: "toast info" }, texto);
    $("#toasts").append(aviso);
    try { return await fn(); }
    catch (e) { toast("Falhou: " + (e.message || e), "erro"); return null; }
    finally { aviso.remove(); }
  }
  async function exportarWav(modo, bits = 16) {
    const p = APP.proj;
    if (!p.faixas.length) return toast("Não há nada para exportar ainda.", "info");
    if (modo === "musica" && !p.arranjo.length && !p.clipes.length) return toast("O arranjo está vazio. Exporte o padrão ou monte o arranjo.", "info");
    const buf = await comAviso("Renderizando a música…", () => ENGINE.renderizar({ modo, repeticoes: modo === "padrao" ? 4 : 1 }));
    if (!buf) return;
    const wav = FORMATS.wavEncode([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate, bits);
    const nome = `${nomeArquivo(p.nome)}${modo === "padrao" ? "-loop" : ""}.wav`;
    await compartilharArquivo(wav, nome, "audio/wav");
    toast(`${nome} pronto (${formatarTempo(buf.duration)}).`);
  }
  async function exportarStems() {
    const p = APP.proj;
    const modo = p.arranjo.length || p.clipes.length ? "musica" : "padrao";
    const faixas = p.faixas.filter(f => !f.mix.mudo);
    if (!faixas.length) return toast("Não há faixas para exportar.", "info");
    const arquivos = await comAviso(`Renderizando ${faixas.length} faixas separadas…`, async () => {
      const out = [];
      for (const f of faixas) {
        const b = await ENGINE.renderizar({ modo, repeticoes: 4, faixas: new Set([f.id]), cauda: 3 });
        out.push({ nome: `${String(out.length + 1).padStart(2, "0")}-${nomeArquivo(f.nome)}.wav`, dados: FORMATS.wavEncode([b.getChannelData(0), b.getChannelData(1)], b.sampleRate, 16) });
      }
      return out;
    });
    if (!arquivos) return;
    arquivos.push({ nome: "LEIA-ME.txt", dados: FORMATS.utf8(`${p.nome}\nAndamento: ${p.bpm} BPM · Tom: ${THEORY.NOMES[p.tonica]} ${THEORY.ESCALAS[p.escala] ? THEORY.ESCALAS[p.escala].nome : p.escala}\nTodas as faixas começam no mesmo ponto: alinhe no início para remontar a mixagem.\n`) });
    await compartilharArquivo(FORMATS.zipEncode(arquivos), `${nomeArquivo(p.nome)}-stems.zip`, "application/zip");
  }
  function exportarMidi() {
    const p = APP.proj;
    const musica = p.arranjo.length > 0;
    const total = musica ? MODEL.duracaoMusica(p) : MODEL.padraoAtual(p).passos;
    const evs = musica ? MODEL.eventosDaMusica(p, 0, total) : MODEL.eventosDoPadrao(p, MODEL.padraoAtual(p), 0, total);
    let canal = 0;
    const pistas = [];
    for (const f of p.faixas) {
      if (f.tipo === "audio") continue;
      const meus = evs.filter(e => e.faixaId === f.id);
      if (!meus.length) continue;
      if (f.tipo === "bateria") pistas.push({ nome: f.nome, canal: 9, notas: meus.map(e => ({ passo: e.passo, dur: Math.min(1, e.dur), nota: GM[f.papel] || 37 + (pistas.length % 12), vel: e.vel })) });
      else { pistas.push({ nome: f.nome, canal, notas: meus.map(e => ({ passo: e.passo, dur: e.dur, nota: e.nota + f.ajustes.afinacao, vel: e.vel })) }); canal = canal + 1 === 9 ? 10 : (canal + 1) % 16; }
    }
    if (!pistas.length) return toast("Não há notas nem batidas para exportar.", "info");
    const mid = FORMATS.midiEncode({ bpm: p.bpm, pistas, nome: p.nome });
    compartilharArquivo(mid, `${nomeArquivo(p.nome)}.mid`, "audio/midi");
  }
  async function exportarProjeto() {
    await salvarAgora();
    const p = APP.proj;
    const usados = [...new Set([...p.faixas.map(f => f.som), ...p.clipes.map(c => c.som)].filter(id => id && id.startsWith("u-")))];
    const arquivos = [{ nome: "projeto.json", dados: FORMATS.utf8(JSON.stringify(p, null, 1)) }];
    const meta = [];
    for (const id of usados) {
      const bytes = await SONS.bytesDoSom(id);
      if (!bytes) continue;
      const i = SONS.info(id) || {};
      arquivos.push({ nome: `sons/${id}.wav`, dados: bytes });
      meta.push({ id, nome: i.nome || id, tipo: i.tipo || "bateria", raiz: i.raiz ?? 60 });
    }
    arquivos.push({ nome: "sons.json", dados: FORMATS.utf8(JSON.stringify(meta)) });
    arquivos.push({ nome: "LEIA-ME.txt", dados: FORMATS.utf8(`Projeto do Pulso Estúdio: ${p.nome}\nPara abrir: Pulso Estúdio → Projeto → Importar e escolha este arquivo .zip.\n`) });
    await compartilharArquivo(FORMATS.zipEncode(arquivos), `${nomeArquivo(p.nome)}.pulso.zip`, "application/zip");
  }

  // ---------- importação ----------
  async function importarArquivo(arquivo) {
    const nome = arquivo.name.toLowerCase();
    try {
      if (nome.endsWith(".zip")) return await importarZip(new Uint8Array(await arquivo.arrayBuffer()));
      if (nome.endsWith(".json")) return await importarProjetoObj(JSON.parse(await arquivo.text()), []);
      if (nome.endsWith(".mid") || nome.endsWith(".midi")) return await importarMidi(new Uint8Array(await arquivo.arrayBuffer()), arquivo.name);
      if (arquivo.type.startsWith("audio") || /\.(wav|mp3|ogg|m4a|flac|aac|webm)$/.test(nome)) return UI.importarAudios([arquivo]);
      toast("Formato não reconhecido. Use .zip ou .json do projeto, .mid ou áudio.", "erro");
    } catch (e) { toast("Não consegui importar: " + (e.message || e), "erro"); }
  }
  async function importarZip(bytes) {
    const arquivos = FORMATS.zipDecode(bytes);
    const pj = arquivos.find(a => a.nome === "projeto.json");
    if (!pj) throw new Error("o .zip não tem projeto.json (é um projeto do Pulso?)");
    const meta = JSON.parse(FORMATS.deUtf8((arquivos.find(a => a.nome === "sons.json") || { dados: FORMATS.utf8("[]") }).dados));
    return importarProjetoObj(JSON.parse(FORMATS.deUtf8(pj.dados)), arquivos.filter(a => a.nome.startsWith("sons/")), meta);
  }
  async function importarProjetoObj(obj, sons, meta = []) {
    if (obj.formato && obj.formato !== MODEL.FORMATO) throw new Error("não é um projeto do Pulso Estúdio");
    const proj = MODEL.normalizarProjeto(obj);
    const existe = await DB.get("projetos", proj.id).catch(() => null);
    const resumo = `“${proj.nome}”: ${proj.faixas.length} faixas, ${proj.padroes.length} padrões, ${proj.arranjo.length} blocos no arranjo, ${sons.length} sons próprios.`;
    const escolha = await abrirDialogo({ titulo: "Importar projeto", corpo: existe ? `${resumo} Já existe um projeto com este nome de arquivo neste aparelho (“${existe.nome}”). O que fazer?` : resumo,
      botoes: [{ rotulo: "Cancelar", valor: null }, ...(existe ? [{ rotulo: "Substituir o daqui", valor: "substituir", classe: "perigo" }] : []), { rotulo: existe ? "Abrir como cópia" : "Abrir", valor: "copia", classe: "primario" }] });
    if (!escolha) return;
    for (const s of sons) {
      const id = s.nome.replace(/^sons\//, "").replace(/\.wav$/, "");
      const m = meta.find(x => x.id === id) || {};
      await DB.put("sons", { id, nome: m.nome || id, tipo: m.tipo || "bateria", raiz: m.raiz ?? 60, duracao: 0, criadoEm: new Date().toISOString(), blob: new Blob([s.dados], { type: "audio/wav" }) });
    }
    await SONS.recarregarUsuario();
    if (escolha === "copia" && existe) { proj.id = MODEL.uid("proj"); proj.nome += " (importado)"; }
    await abrirProjeto(proj, `“${proj.nome}” importado.`);
  }
  // MIDI → faixas novas, em padrões de até 4 compassos enfileirados no arranjo.
  async function importarMidi(bytes, nomeArq) {
    const m = FORMATS.midiDecode(bytes);
    if (!m.pistas.length) throw new Error("o arquivo não tem notas");
    const fim = Math.max(...m.pistas.flatMap(p => p.notas.map(n => n.passo + n.dur)));
    const blocos = Math.ceil(fim / 64);
    const ok = await confirmar(`${nomeArq}: ${m.pistas.length} pista(s), ${Math.ceil(fim / 16)} compassos, ${m.bpm} BPM. Acrescentar ao projeto aberto (faixas novas e ${blocos} padrão(ões) no arranjo)?`, "Importar");
    if (!ok) return;
    editar("Importar MIDI", p => {
      const faixasDe = m.pistas.map(pi => {
        if (pi.bateria) {
          const papeis = [...new Set(pi.notas.map(n => GM_VOLTA[n.nota] || "perc"))];
          const mapa = {};
          for (const papel of papeis) {
            const f = MODEL.criarFaixa("bateria", { nome: (GENERATE.PAPEIS[papel] || { nome: papel }).nome, som: SOM_GM[papel], cor: (GENERATE.PAPEIS[papel] || {}).cor, papel: "" });
            p.faixas.push(f); mapa[papel] = f.id;
          }
          return { bateria: true, mapa, pi };
        }
        const f = MODEL.criarFaixa("synth", { nome: pi.nome.slice(0, 40), preset: "Pluck", synth: INSTR.presetDe("Pluck") });
        p.faixas.push(f);
        return { bateria: false, id: f.id, pi };
      });
      const inicioComp = p.arranjo.length ? Math.max(...p.arranjo.map(b => b.inicio + MODEL.compassosDoPadrao(MODEL.acharPadrao(p, b.padraoId)))) : 0;
      for (let k = 0; k < blocos; k++) {
        const pd = MODEL.criarPadrao(`${nomeArq.replace(/\.midi?$/i, "")} ${k + 1}`, 64);
        const de = k * 64, ate = de + 64;
        for (const fx of faixasDe) for (const n of fx.pi.notas) {
          if (n.passo < de || n.passo >= ate) continue;
          if (fx.bateria) {
            const id = fx.mapa[GM_VOLTA[n.nota] || "perc"], i = Math.round(n.passo - de);
            if (i < 64 && !MODEL.celula(pd, id, i)) (pd.celulas[id] = pd.celulas[id] || []).push({ i, v: n.vel, r: 1, p: 1 });
          } else (pd.notas[fx.id] = pd.notas[fx.id] || []).push({ i: Math.round((n.passo - de) * 4) / 4, d: Math.max(0.25, Math.min(64 - (n.passo - de), Math.round(n.dur * 4) / 4)), n: n.nota, v: n.vel });
        }
        for (const l of Object.values(pd.celulas)) l.sort((a, b) => a.i - b.i);
        p.padroes.push(pd);
        p.arranjo.push({ id: MODEL.uid("b"), padraoId: pd.id, inicio: inicioComp + k * 4, pista: 0 });
        if (k === 0) p.padraoAtual = pd.id;
      }
      if (!p.faixas.length || p.arranjo.length === blocos) p.bpm = clamp(m.bpm, 40, 240);
      p.modo = "musica";
    }, { tudo: true });
    SONS.prepararProjeto(APP.proj);
    toast("MIDI importado: as notas usam o timbre Pluck — troque o som de cada faixa.");
  }

  // ---------- tela ----------
  async function render() {
    const p = APP.proj;
    const entrada = h("input", { type: "file", accept: ".zip,.json,.mid,.midi,audio/*", class: "oculto", multiple: true });
    entrada.addEventListener("change", async () => { for (const a of entrada.files) await importarArquivo(a); entrada.value = ""; });
    const lista = await listaProjetos();
    tela.innerHTML = "";
    tela.append(
      h("div", { class: "barra" }, h("div", { class: "titulo-visao" }, h("h1", {}, "Projeto")), h("span", { class: "espaco" }),
        instalar ? h("button", { class: "btn verde", onclick: async () => { instalar.prompt(); instalar = null; render(); } }, "Instalar o app") : null),
      h("div", { class: "grade-cartoes" },
        h("div", { class: "cartao" }, h("h2", {}, "Este projeto"),
          h("div", { class: "grupo-controles" },
            h("label", { class: "controle", style: { gridColumn: "1 / -1" } }, "Nome", (() => { const i = h("input", { type: "text", value: p.nome, maxlength: 80 }); i.addEventListener("change", () => editar("Renomear projeto", q => { q.nome = i.value.trim() || q.nome; })); return i; })()),
            deslizante({ rotulo: "Swing (balanço)", valor: p.swing, min: 0, max: 0.75, formato: fmt.pct, aoMudar: v => editar("Swing", q => { q.swing = v; }, { chave: "swing", leve: true }) }),
            h("label", { class: "controle" }, "Tom", seletor(THEORY.NOMES.map((n, k) => [k, n]), p.tonica, v => editar("Tom", q => { q.tonica = +v; }))),
            h("label", { class: "controle" }, "Escala", seletor(Object.entries(THEORY.ESCALAS).map(([k, e]) => [k, e.nome]), p.escala, v => editar("Escala", q => { q.escala = v; })))),
          h("p", { class: "dica", style: { marginTop: "10px" } }, `${p.faixas.length} faixas · ${p.padroes.length} padrões · ${formatarTempo(MODEL.duracaoMusica(p) * MODEL.segPorPasso(p.bpm))} de música. Salva sozinho neste aparelho.`)),
        h("div", { class: "cartao" }, h("h2", {}, "Exportar"),
          h("p", {}, "WAV abre em qualquer lugar (WhatsApp, YouTube, outros programas). Para MP3, converta o WAV no File360, aqui do lado."),
          h("div", { class: "barra" },
            h("button", { class: "btn primario", onclick: () => exportarWav("musica") }, "Música (WAV)"),
            h("button", { class: "btn", onclick: () => exportarWav("padrao") }, "Loop do padrão (WAV)"),
            h("button", { class: "btn", onclick: () => exportarWav("musica", 24) }, "Música WAV 24 bits"),
            h("button", { class: "btn", title: "Cada faixa num WAV separado, para mixar em outro programa", onclick: exportarStems }, "Faixas separadas (stems)"),
            h("button", { class: "btn", title: "Notas e batidas para FL Studio, Ableton, GarageBand, Reaper…", onclick: exportarMidi }, "MIDI"),
            h("button", { class: "btn", title: "Projeto + seus sons, para backup ou outro aparelho", onclick: exportarProjeto }, "Projeto completo (.zip)"),
            h("a", { class: "btn", href: "../file360/", target: "_blank", rel: "noopener" }, "Abrir File360 ↗"))),
        h("div", { class: "cartao" }, h("h2", {}, "Importar"),
          h("p", {}, "Projeto do Pulso (.zip ou .json), arquivo MIDI (.mid) de outro programa ou áudio (vai para Meus sons)."),
          h("div", { class: "barra" }, h("button", { class: "btn", onclick: () => entrada.click() }, "Escolher arquivo"), entrada)),
        h("div", { class: "cartao" }, h("h2", {}, "Preferências do aparelho"),
          h("div", { class: "grupo-controles" },
            deslizante({ rotulo: "Atraso da gravação", valor: PREFS.latenciaGravacao, min: -100, max: 400, passo: 1, formato: v => Math.round(v) + " ms", aoMudar: v => { PREFS.latenciaGravacao = v; salvarPrefs(); } })),
          h("p", { class: "dica" }, "Se a voz gravada fica atrasada em relação à batida (comum com fone Bluetooth), aumente o atraso."),
          h("div", { class: "linha", style: { marginTop: "8px" } },
            interruptor("Contagem de 1 compasso antes de gravar", PREFS.contagem, v => { PREFS.contagem = v; salvarPrefs(); }),
            interruptor("Metrônomo", PREFS.metronomo, v => { PREFS.metronomo = v; salvarPrefs(); pedirRender(); }))),
        h("div", { class: "cartao" }, h("h2", {}, "Teclado e controladores MIDI"),
          h("p", {}, MIDI.status()),
          h("div", { class: "barra" }, h("button", { class: "btn", onclick: async () => { await MIDI.conectar(); render(); } }, "Conectar teclado MIDI"))),
        h("div", { class: "cartao" }, h("h2", {}, "Atalhos"),
          h("p", { class: "dica", html: "<b>Espaço</b> tocar/parar · <b>Ctrl+Z</b> desfazer · <b>Ctrl+Shift+Z</b> refazer · <b>R</b> gravar · <b>M</b> metrônomo · <b>1–6</b> trocar de aba (com Alt) · Teclado: <b>Z S X D C…</b> e <b>Q 2 W 3 E…</b> tocam notas · Pads: <b>1-4, Q-R, A-F, Z-V</b>" }))),
      h("div", { class: "cartao" }, h("div", { class: "barra", style: { marginBottom: "10px" } }, h("h2", { style: { margin: 0 } }, "Meus projetos"), h("span", { class: "espaco" }), h("button", { class: "btn primario", onclick: novoProjeto }, "+ Novo projeto")), lista));
  }
  UI.telas.projeto = { render };
  UI.exportarWav = exportarWav;
  UI.importarArquivo = importarArquivo;
  UI.abrirProjeto = abrirProjeto;
})();
