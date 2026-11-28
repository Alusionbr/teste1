"use strict";
/*
 * ui-base.js — peças de interface reaproveitadas: diálogos, controles
 * deslizantes, redesenho agrupado por quadro e o registro das telas.
 */
const UI = {
  telas: {},          // nome → { render(), aoMostrar?(), aoTocar?(pos) }
  pendente: false,
  celular: () => matchMedia("(max-width: 860px)").matches,
};

// Redesenha a tela visível e o inspetor no próximo quadro (várias mudanças = um desenho só).
function pedirRender() {
  if (UI.pendente) return;
  UI.pendente = true;
  requestAnimationFrame(() => {
    UI.pendente = false;
    const t = UI.telas[APP.visao];
    if (t) t.render();
    if (UI.telas.inspetor) UI.telas.inspetor.render();
    if (UI.telas.topo) UI.telas.topo.render();
  });
}

// ---------- diálogos ----------
// Cada diálogo é um <dialog> próprio: dá para abrir uma confirmação por cima do editor.
const pilhaDialogos = [];
function abrirDialogo({ titulo, corpo, botoes = [{ rotulo: "Fechar", valor: null }], largo = false }) {
  const dlg = h("dialog", { class: largo ? "largo" : "" }), form = h("form", { method: "dialog" });
  dlg.append(form);
  if (largo) dlg.style.width = "min(820px, calc(100vw - 24px))";
  const corpoEl = h("div", { class: "dlg-corpo" });
  if (typeof corpo === "string") corpoEl.append(h("p", {}, corpo)); else if (corpo) corpoEl.append(corpo);
  const pe = h("div", { class: "dlg-pe" });
  return new Promise(ok => {
    let resposta = null;
    for (const b of botoes) {
      pe.append(h("button", {
        class: "btn " + (b.classe || ""), type: "button",
        onclick: () => { resposta = typeof b.valor === "function" ? b.valor() : b.valor; dlg.close(); },
      }, b.rotulo));
    }
    form.addEventListener("submit", e => e.preventDefault());
    form.append(h("div", { class: "dlg-cab" }, titulo), corpoEl, pe);
    dlg.addEventListener("close", () => {
      const k = pilhaDialogos.indexOf(dlg); if (k >= 0) pilhaDialogos.splice(k, 1);
      dlg.remove(); ok(resposta);
    });
    document.body.append(dlg);
    pilhaDialogos.push(dlg);
    dlg.showModal();
    const foco = corpoEl.querySelector("input:not([type=range]), select, textarea");
    if (foco) setTimeout(() => foco.focus(), 30);
  });
}
const fecharDialogo = () => { const d = pilhaDialogos[pilhaDialogos.length - 1]; if (d) d.close(); };
function confirmar(msg, rotuloSim = "Confirmar", perigo = false) {
  return abrirDialogo({ titulo: "Confirmar", corpo: msg, botoes: [{ rotulo: "Cancelar", valor: false }, { rotulo: rotuloSim, valor: true, classe: perigo ? "perigo" : "primario" }] }).then(v => v === true);
}
function perguntarTexto(titulo, valor = "", rotulo = "Nome") {
  const inp = h("input", { type: "text", value: valor, maxlength: 60, "aria-label": rotulo });
  let pronto = null;
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); pronto = inp.value.trim() || null; fecharDialogo(); } });
  return abrirDialogo({ titulo, corpo: h("label", { class: "controle" }, rotulo, inp), botoes: [{ rotulo: "Cancelar", valor: null }, { rotulo: "OK", classe: "primario", valor: () => inp.value.trim() || null }] })
    .then(v => v ?? pronto);
}

// ---------- controles ----------
/*
 * Deslizante com rótulo e valor. aoMudar(v) recebe o número; formato(v) o texto.
 * escala "log" serve para frequência (20 Hz–20 kHz fica confortável no dedo).
 */
function deslizante({ rotulo, valor, min, max, passo = 0.01, aoMudar, formato = v => v.toFixed(2), escala = "lin", cor }) {
  const paraPos = v => (escala === "log" ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
  const dePos = p => (escala === "log" ? min * Math.pow(max / min, p) : min + p * (max - min));
  const inp = h("input", { type: "range", min: 0, max: 1000, step: 1, value: Math.round(paraPos(valor) * 1000), "aria-label": rotulo });
  if (cor) inp.style.setProperty("--cor", cor);
  const out = h("output", {}, formato(valor));
  const pintar = () => inp.style.setProperty("--p", (inp.value / 10) + "%");
  pintar();
  inp.addEventListener("input", () => {
    let v = dePos(inp.value / 1000);
    if (escala !== "log" && passo) v = Math.round(v / passo) * passo;
    out.textContent = formato(v); pintar(); aoMudar(v);
  });
  return h("label", { class: "controle" }, h("span", {}, rotulo), out, inp);
}
function seletor(opcoes, valor, aoMudar, rotulo) {
  const s = h("select", { "aria-label": rotulo || "" });
  for (const o of opcoes) {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    s.append(h("option", { value: v, selected: String(v) === String(valor) }, t));
  }
  s.addEventListener("change", () => aoMudar(s.value));
  return s;
}
function interruptor(rotulo, ligado, aoMudar) {
  const inp = h("input", { type: "checkbox", checked: ligado });
  inp.addEventListener("change", () => aoMudar(inp.checked));
  return h("label", { class: "interruptor" }, inp, rotulo);
}
function chips(opcoes, valor, aoMudar) {
  const box = h("div", { class: "chips", role: "radiogroup" });
  for (const [v, t, dica] of opcoes) box.append(h("button", { class: "chip", "aria-pressed": String(v === valor), title: dica || "", onclick: () => aoMudar(v) }, t));
  return box;
}
const fmt = {
  pct: v => Math.round(v * 100) + "%",
  db: v => (v > 0 ? "+" : "") + v.toFixed(1) + " dB",
  hz: v => (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + " kHz" : Math.round(v) + " Hz"),
  seg: v => (v < 1 ? Math.round(v * 1000) + " ms" : v.toFixed(2) + " s"),
  st: v => (v > 0 ? "+" : "") + Math.round(v) + " st",
  pan: v => (Math.abs(v) < 0.02 ? "C" : (v < 0 ? "E " : "D ") + Math.round(Math.abs(v) * 100)),
};

// ---------- faixas ----------
const faixaSel = () => (APP.proj ? MODEL.acharFaixa(APP.proj, APP.faixaSel) : null);
function selecionarFaixa(id, abrirInspetor = false) {
  APP.faixaSel = id;
  if (abrirInspetor && UI.celular()) $("#inspetor").classList.add("aberto");
  pedirRender();
}
const ROTULO_TIPO = { bateria: "Bateria (passos)", synth: "Synth (notas)", sampler: "Sampler (notas)", audio: "Áudio gravado" };
function descricaoFaixa(f) {
  if (f.tipo === "synth") return f.preset || "Synth";
  if (f.tipo === "audio") return `${APP.proj.clipes.filter(c => c.faixaId === f.id).length} clipe(s)`;
  return SONS.nome(f.som);
}
async function novaFaixaDialogo() {
  const escolha = await abrirDialogo({
    titulo: "Nova faixa",
    corpo: h("div", { class: "opcoes-estilo" },
      ...[["bateria", "Bateria", "Um som por linha, em passos"], ["synth", "Synth", "Baixo, acordes, melodia"], ["sampler", "Sampler", "Um som tocado em notas (808, piano…)"], ["audio", "Áudio", "Voz ou instrumento gravado"]]
        .map(([v, t, d]) => h("button", { type: "button", onclick: () => { fecharDialogo(); novaFaixa(v); } }, t, h("small", {}, d)))),
    botoes: [{ rotulo: "Cancelar", valor: null }],
  });
  return escolha;
}
function novaFaixa(tipo, extra = {}) {
  const f = MODEL.criarFaixa(tipo, extra);
  f.cor = extra.cor || MODEL.CORES[APP.proj.faixas.length % MODEL.CORES.length];
  if (tipo === "bateria" && !f.som) f.som = "trap/kick";
  if (tipo === "sampler" && !f.som) { f.som = "instrumentos/piano-c4"; f.raiz = 60; }
  if (tipo === "synth" && !f.synth) { f.preset = f.preset || "Pluck"; f.synth = INSTR.presetDe(f.preset); }
  const n = APP.proj.faixas.filter(x => x.tipo === tipo).length;
  if (!extra.nome && n) f.nome += " " + (n + 1);
  editar("Nova faixa", p => p.faixas.push(f), { tudo: true });
  selecionarFaixa(f.id, tipo !== "bateria");
  if (f.som) SONS.buffer(f.som).catch(() => {});
  return f;
}
