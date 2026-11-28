"use strict";
/*
 * ui-batida.js — tela "Batida": padrões, grade de passos (bateria), resumo
 * das faixas de notas, pads para tocar com o dedo e o gerador de ideias.
 */
(() => {
  const tela = $("#v-batida");
  let vista = "grade"; // grade | pads
  let gravarPads = false;
  let marcados = [];

  const padrao = () => MODEL.padraoAtual(APP.proj);
  /*
   * Medidas da grade para caber na tela: largura do cabeçalho, tamanho do
   * passo e quantos passos por página (no celular estreito, 8 por vez —
   * passo menor que o dedo erra o toque).
   */
  function medidas(p) {
    const cel = UI.celular();
    const cab = cel ? 104 : 200;
    const largura = (tela.clientWidth || innerWidth) - (cel ? 20 : 28) - cab - 8;
    const caber = n => (largura - (n / 4 - 1) * 10 - (n - n / 4) * 4) / n;
    let porPagina = p.passos;
    if (cel) porPagina = caber(16) >= 24 ? 16 : 8;
    porPagina = Math.min(porPagina, p.passos);
    const tam = clamp(Math.floor(caber(porPagina)), 22, cel ? 52 : 40);
    return { cab, porPagina, tam };
  }
  const passosVisiveis = p => {
    const { porPagina } = medidas(p);
    if (porPagina >= p.passos) return [0, p.passos];
    const pag = Math.min(APP.pagina, p.passos / porPagina - 1);
    return [pag * porPagina, pag * porPagina + porPagina];
  };

  // ---------- barra de padrões ----------
  function barraPadroes() {
    const p = APP.proj, pd = padrao();
    const sel = seletor(p.padroes.map(x => [x.id, x.nome]), pd.id, v => editar("Trocar padrão", q => { q.padraoAtual = v; }), "Padrão");
    return h("div", { class: "barra" },
      sel,
      h("button", { class: "btn mini so-celular", title: "Mais ações do padrão", onclick: () => menuPadrao() }, "⋯"),
      h("button", { class: "btn mini so-desktop", title: "Padrão novo vazio", onclick: () => editar("Novo padrão", q => { const n = MODEL.criarPadrao(`Padrão ${q.padroes.length + 1}`, pd.passos); q.padroes.push(n); q.padraoAtual = n.id; }) }, "+ Novo"),
      h("button", { class: "btn mini so-desktop", title: "Copiar este padrão para variar", onclick: () => editar("Duplicar padrão", q => { const c = MODEL.duplicarPadrao(q, MODEL.padraoAtual(q)); q.padraoAtual = c.id; }) }, "Duplicar"),
      h("button", { class: "btn mini so-desktop", onclick: async () => { const n = await perguntarTexto("Nome do padrão", pd.nome); if (n) editar("Renomear padrão", q => { MODEL.padraoAtual(q).nome = n; }); } }, "Renomear"),
      h("button", { class: "btn mini perigo so-desktop", disabled: p.padroes.length <= 1, onclick: async () => { if (await confirmar(`Apagar “${pd.nome}”? Ele sai também do arranjo.`, "Apagar", true)) editar("Apagar padrão", q => MODEL.removerPadrao(q, pd.id)); } }, "Apagar"),
      chips([[16, UI.celular() ? "1 comp." : "1 compasso"], [32, "2"], [64, "4"]], pd.passos, v => editar("Tamanho do padrão", q => { MODEL.mudarTamanho(MODEL.padraoAtual(q), v); APP.pagina = 0; })),
      h("span", { class: "espaco" }),
      h("button", { class: "btn", onclick: () => abrirGerador() }, "✦ Gerar ideia"),
      h("button", { class: "btn primario", onclick: novaFaixaDialogo }, "+ Faixa"));
  }
  async function menuPadrao() {
    const p = APP.proj, pd = padrao();
    const r = await abrirDialogo({ titulo: pd.nome, corpo: "Ações do padrão aberto.", botoes: [
      { rotulo: "+ Novo", valor: "novo" }, { rotulo: "Duplicar", valor: "dup" }, { rotulo: "Renomear", valor: "ren" },
      ...(p.padroes.length > 1 ? [{ rotulo: "Apagar", valor: "apagar", classe: "perigo" }] : []), { rotulo: "Fechar", valor: null }] });
    if (r === "novo") editar("Novo padrão", q => { const n = MODEL.criarPadrao(`Padrão ${q.padroes.length + 1}`, pd.passos); q.padroes.push(n); q.padraoAtual = n.id; });
    if (r === "dup") editar("Duplicar padrão", q => { const c = MODEL.duplicarPadrao(q, MODEL.padraoAtual(q)); q.padraoAtual = c.id; });
    if (r === "ren") { const n = await perguntarTexto("Nome do padrão", pd.nome); if (n) editar("Renomear padrão", q => { MODEL.padraoAtual(q).nome = n; }); }
    if (r === "apagar" && await confirmar(`Apagar “${pd.nome}”? Ele sai também do arranjo.`, "Apagar", true)) editar("Apagar padrão", q => MODEL.removerPadrao(q, pd.id));
  }
  function barraEdicao() {
    const pd = padrao();
    const b = h("div", { class: "barra" },
      chips([["grade", "Grade"], ["pads", "Pads"]], vista, v => { vista = v; render(); }),
      vista === "grade" ? chips([["ligar", "Ligar", "Toque liga e desliga; arraste para pintar"], ["forca", "Força", "Toque repetido muda a força da batida"], ["repique", "Repique", "Rufo: 2, 3 ou 4 batidas dentro do passo (chimbal de trap)"], ["chance", "Chance", "A batida toca só às vezes: deixa o loop vivo"]], APP.modoPasso, v => { APP.modoPasso = v; render(); }) : null,
      vista === "pads" ? interruptor("Gravar o que eu tocar (com a batida tocando)", gravarPads, v => { gravarPads = v; }) : null);
    const { porPagina } = medidas(pd);
    if (vista === "grade" && porPagina < pd.passos) {
      const pags = [];
      for (let k = 0; k < pd.passos / porPagina; k++) pags.push([k, `${k * porPagina + 1}–${k * porPagina + porPagina}`]);
      b.append(chips(pags, Math.min(APP.pagina, pd.passos / porPagina - 1), v => { APP.pagina = v; render(); }));
    }
    return b;
  }

  // ---------- grade ----------
  function desenharPasso(btn, c) {
    btn.classList.toggle("on", !!c);
    btn.classList.toggle("chance", !!c && c.p < 1);
    btn.style.setProperty("--v", c ? c.v : 1);
    btn.innerHTML = "";
    if (c && c.r > 1) btn.append(h("span", { class: "rep" }, ...Array.from({ length: c.r }, () => h("i"))));
    btn.setAttribute("aria-pressed", String(!!c));
    btn.title = c ? `Força ${Math.round(c.v * 100)}%${c.r > 1 ? ` · repique ${c.r}x` : ""}${c.p < 1 ? ` · chance ${Math.round(c.p * 100)}%` : ""}` : "";
  }
  let pintura = null;
  function aplicarNoPasso(btn, inicio) {
    const fid = btn.dataset.f, i = +btn.dataset.i;
    const pd = padrao();
    const c = MODEL.celula(pd, fid, i);
    const modo = APP.modoPasso;
    if (inicio) pintura = { estado: !c, id: MODEL.uid("pint"), modo };
    if (!pintura) return;
    if (pintura.modo !== "ligar" && !inicio) return;
    editar("Editar passos", p => {
      const pp = MODEL.padraoAtual(p), atual = MODEL.celula(pp, fid, i);
      if (pintura.modo === "ligar") { if (!!atual !== pintura.estado) MODEL.alternarCelula(pp, fid, i, 1); }
      else if (!atual) MODEL.alternarCelula(pp, fid, i, 1); // nos outros modos, passo vazio só liga
      else if (pintura.modo === "forca") atual.v = MODEL.proximoDoCiclo(MODEL.CICLO_FORCA, atual.v);
      else if (pintura.modo === "repique") atual.r = MODEL.proximoDoCiclo(MODEL.CICLO_REPIQUE, atual.r);
      else if (pintura.modo === "chance") atual.p = MODEL.proximoDoCiclo(MODEL.CICLO_CHANCE, atual.p);
    }, { chave: pintura.id, leve: true });
    const novo = MODEL.celula(padrao(), fid, i);
    desenharPasso(btn, novo);
    if (novo && !ENGINE.tocando) ENGINE.previa(fid, 60, novo.v);
  }
  function eventosGrade(grade) {
    grade.addEventListener("pointerdown", e => {
      const b = e.target.closest(".passo"); if (!b) return;
      e.preventDefault();
      aplicarNoPasso(b, true);
    });
    grade.addEventListener("pointermove", e => {
      if (!pintura || pintura.modo !== "ligar" || !(e.buttons & 1) && e.pointerType === "mouse") return;
      const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest(".passo");
      if (b && b.dataset.ultimo !== pintura.id) { b.dataset.ultimo = pintura.id; aplicarNoPasso(b, false); }
    });
    const fim = () => { pintura = null; };
    addEventListener("pointerup", fim); addEventListener("pointercancel", fim);
  }
  function cabecalho(f) {
    const m = f.mix;
    return h("div", { class: "faixa-cab" + (f.id === APP.faixaSel ? " sel" : ""), style: { "--cor": f.cor } },
      h("button", { class: "nome", title: "Ajustar som e efeitos", onclick: () => { selecionarFaixa(f.id, true); if (f.tipo === "bateria") ENGINE.previa(f.id); } }, f.nome, h("small", {}, descricaoFaixa(f))),
      h("button", { class: "ms m", "aria-pressed": String(m.mudo), title: "Mudo", onclick: () => editar("Mudo", p => { const a = MODEL.acharFaixa(p, f.id); a.mix.mudo = !a.mix.mudo; }) }, "M"),
      h("button", { class: "ms s", "aria-pressed": String(m.solo), title: "Solo", onclick: () => editar("Solo", p => { const a = MODEL.acharFaixa(p, f.id); a.mix.solo = !a.mix.solo; }) }, "S"));
  }
  function miniRoll(f, pd, larguraPx) {
    const notas = pd.notas[f.id] || [];
    const box = h("div", { class: "mini-roll", style: { width: larguraPx + "px" }, title: "Abrir no Teclado", onclick: () => { APP.faixaSel = f.id; mostrarVisao(f.tipo === "audio" ? "arranjo" : "teclado"); } });
    if (f.tipo === "audio") { box.append(h("span", {}, "Clipes de áudio ficam no Arranjo ›")); return box; }
    if (!notas.length) { box.append(h("span", {}, "Sem notas — toque para escrever no Teclado ›")); return box; }
    const cv = h("canvas"); box.append(cv);
    requestAnimationFrame(() => {
      const dpr = devicePixelRatio || 1, W = larguraPx, H = 40;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
      const g = cv.getContext("2d"); g.scale(dpr, dpr);
      const [de, ate] = passosVisiveis(pd);
      const ns = notas.filter(n => n.i + n.d > de && n.i < ate);
      const lo = Math.min(...notas.map(n => n.n)) - 1, hi = Math.max(...notas.map(n => n.n)) + 1;
      const px = W / (ate - de), ny = (H - 8) / Math.max(1, hi - lo);
      g.fillStyle = f.cor;
      for (const n of ns) g.fillRect((n.i - de) * px + 1, H - 4 - (n.n - lo) * ny - Math.max(3, ny), Math.max(2, n.d * px - 2), Math.max(3, ny));
    });
    return box;
  }
  function grade() {
    const p = APP.proj, pd = padrao();
    const [de, ate] = passosVisiveis(pd);
    const wrap = h("div", { class: "grade-rolagem" });
    const m = medidas(pd);
    const g = h("div", { class: "grade", style: { "--tam": m.tam + "px", "--cab": m.cab + "px" } });
    // marcas de tempo
    const marcas = h("div", { class: "marcas" });
    for (let t = de; t < ate; t += 4) {
      const grupo = h("div", { class: "tempo" });
      for (let i = t; i < t + 4; i++) grupo.append(h("span", {}, i % 4 === 0 ? String(Math.floor(i / 16) + 1) + "." + (Math.floor((i % 16) / 4) + 1) : "·"));
      marcas.append(grupo);
    }
    g.append(marcas);
    for (const f of p.faixas) {
      const linha = h("div", { class: "faixa-linha" }, cabecalho(f));
      if (f.tipo === "bateria") {
        const passos = h("div", { class: "passos", style: { "--cor": f.cor } });
        for (let t = de; t < ate; t += 4) {
          const grupo = h("div", { class: "tempo" });
          for (let i = t; i < t + 4; i++) {
            const b = h("button", { class: "passo", "data-f": f.id, "data-i": i, "aria-label": `${f.nome}, passo ${i + 1}` });
            desenharPasso(b, MODEL.celula(pd, f.id, i));
            grupo.append(b);
          }
          passos.append(grupo);
        }
        linha.append(passos);
      } else {
        const n = ate - de;
        linha.append(miniRoll(f, pd, n * m.tam + (n - n / 4) * 4 + (n / 4 - 1) * 10));
      }
      g.append(linha);
    }
    eventosGrade(g);
    wrap.append(g);
    return wrap;
  }

  // ---------- pads ----------
  const TECLAS_PADS = ["1", "2", "3", "4", "q", "w", "e", "r", "a", "s", "d", "f", "z", "x", "c", "v"];
  function baterPad(f, el) {
    ENGINE.previa(f.id, 60, 0.95);
    if (el) { el.classList.add("batendo"); setTimeout(() => el.classList.remove("batendo"), 110); }
    const pos = ENGINE.posicao();
    if (gravarPads && pos && pos.modo === "padrao") {
      const pd = padrao(), i = Math.round(pos.passo) % pd.passos;
      if (!MODEL.celula(pd, f.id, i)) editar("Gravar pads", q => MODEL.alternarCelula(MODEL.padraoAtual(q), f.id, i, 1), { chave: "pads", leve: true });
    }
  }
  function pads() {
    const lista = APP.proj.faixas.filter(f => f.tipo === "bateria").slice(0, 16);
    if (!lista.length) return h("div", { class: "vazio" }, h("strong", {}, "Sem faixas de bateria"), "Crie faixas de bateria para tocar nos pads.");
    const g = h("div", { class: "pads" });
    lista.forEach((f, k) => {
      const el = h("button", { class: "pad", style: { "--cor": f.cor }, "aria-label": f.nome }, f.nome, h("span", { class: "tecla" }, TECLAS_PADS[k].toUpperCase()));
      el.addEventListener("pointerdown", e => { e.preventDefault(); baterPad(f, el); });
      g.append(el);
    });
    return h("div", {}, g, h("p", { class: "dica", style: { textAlign: "center" } }, "No computador, as teclas 1-4, Q-R, A-F e Z-V tocam os pads. Com “Gravar” ligado e a batida tocando, o que você toca entra no padrão (alinhado à grade)."));
  }
  function teclaPad(e) {
    if (APP.visao !== "batida" || vista !== "pads") return false;
    const k = TECLAS_PADS.indexOf(e.key.toLowerCase());
    const lista = APP.proj.faixas.filter(f => f.tipo === "bateria");
    if (k < 0 || !lista[k]) return false;
    baterPad(lista[k], $$(".pad", tela)[k]);
    return true;
  }

  // ---------- vazio / kits ----------
  function montarKit(estiloId) {
    const e = GENERATE.ESTILOS[estiloId];
    editar("Montar kit", p => {
      for (const [papel, som] of Object.entries(e.kit)) {
        if (p.faixas.some(f => f.papel === papel)) continue;
        const f = MODEL.criarFaixa("bateria", { nome: GENERATE.PAPEIS[papel].nome, cor: GENERATE.PAPEIS[papel].cor, som, papel });
        if (papel === "chimbal" || papel === "aberto") f.ajustes.corte = e.kit.aberto ? 1 : 0;
        p.faixas.push(f);
      }
    }, { tudo: true });
    SONS.prepararProjeto(APP.proj);
  }
  function vazio() {
    const kits = ["trap", "funk", "boombap", "house", "lofi"].map(id => h("button", { class: "btn", onclick: () => montarKit(id) }, "Kit " + GENERATE.ESTILOS[id].nome.replace(/ \(.*\)/, "")));
    return h("div", { class: "vazio" },
      h("strong", {}, "Comece sua batida"),
      "Gere uma ideia num estilo, monte um kit vazio para programar do zero ou crie faixas uma a uma.",
      h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: () => abrirGerador() }, "✦ Gerar uma batida"), h("button", { class: "btn", onclick: novaFaixaDialogo }, "+ Faixa")),
      h("div", { class: "barra" }, ...kits));
  }

  // ---------- gerador ----------
  async function abrirGerador() {
    let estilo = abrirGerador.ultimo || "trap";
    const pd = padrao();
    const temConteudo = Object.values(pd.celulas).some(l => l.length) || Object.values(pd.notas).some(l => l.length);
    const partes = { bateria: true, baixo: true, acordes: true, melodia: false, andamento: !temConteudo };
    let novoPadrao = temConteudo, virada = false;
    const grade = h("div", { class: "opcoes-estilo" });
    const desenhar = () => {
      grade.innerHTML = "";
      for (const [id, e] of Object.entries(GENERATE.ESTILOS)) grade.append(h("button", { type: "button", "aria-pressed": String(id === estilo), onclick: () => { estilo = id; desenhar(); } }, e.nome, h("small", {}, `${e.bpm[0]}–${e.bpm[1]} BPM`)));
    };
    desenhar();
    const corpo = h("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } },
      h("p", {}, "Escolha um estilo. O gerador escreve uma ideia no padrão — depois é com você: mude sons, notas e efeitos."),
      grade,
      h("div", { class: "linha" },
        interruptor("Bateria", partes.bateria, v => (partes.bateria = v)), interruptor("Baixo / 808", partes.baixo, v => (partes.baixo = v)),
        interruptor("Acordes", partes.acordes, v => (partes.acordes = v)), interruptor("Melodia", partes.melodia, v => (partes.melodia = v))),
      h("div", { class: "linha" },
        interruptor("Ajustar BPM, swing e escala ao estilo", partes.andamento, v => (partes.andamento = v)),
        interruptor("Virada no fim", virada, v => (virada = v)),
        interruptor("Em um padrão novo", novoPadrao, v => (novoPadrao = v))),
      h("p", { class: "dica" }, "Reaproveita as faixas que já fazem o mesmo papel e substitui o que elas tocam neste padrão. Dá para desfazer."));
    const ok = await abrirDialogo({ titulo: "Gerar ideia", corpo, largo: true, botoes: [{ rotulo: "Cancelar", valor: false }, { rotulo: "✦ Gerar", classe: "primario", valor: true }] });
    if (!ok) return;
    abrirGerador.ultimo = estilo;
    gerar(estilo, partes, novoPadrao, virada);
  }
  function gerar(estilo, partes, novoPadrao, virada, semente) {
    let usada;
    editar("Gerar ideia", p => {
      if (novoPadrao) { const n = MODEL.criarPadrao(`${GENERATE.ESTILOS[estilo].nome.replace(/ \(.*\)/, "")} ${p.padroes.length + 1}`, GENERATE.ESTILOS[estilo].passos); p.padroes.push(n); p.padraoAtual = n.id; }
      usada = GENERATE.aplicarEstilo(p, estilo, { partes, virada, semente, presetDe: INSTR.presetDe });
    }, { tudo: true });
    APP.pagina = 0;
    SONS.prepararProjeto(APP.proj);
    toast(`Ideia de ${GENERATE.ESTILOS[estilo].nome} pronta (semente ${usada}).`, "ok", { label: "Outra", run: () => { desfazer(); gerar(estilo, partes, novoPadrao, virada); } });
  }

  function render() {
    tela.innerHTML = "";
    tela.append(barraPadroes());
    if (!APP.proj.faixas.length) { tela.append(vazio()); return; }
    tela.append(barraEdicao());
    tela.append(vista === "pads" ? pads() : grade());
    marcados = [];
  }
  function aoTocar(pos) {
    for (const b of marcados) b.classList.remove("agora");
    marcados = [];
    if (!pos || pos.modo !== "padrao" || vista !== "grade") return;
    const i = Math.floor(pos.passo) % padrao().passos;
    marcados = $$(`.passo[data-i="${i}"]`, tela);
    for (const b of marcados) b.classList.add("agora");
  }
  UI.telas.batida = { render, aoTocar, teclaPad };
  UI.abrirGerador = abrirGerador;
})();
