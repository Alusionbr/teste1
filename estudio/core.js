"use strict";
/*
 * core.js — versão, utilidades de tela, armazenamento (IndexedDB) e o ciclo
 * de edição com desfazer/refazer.
 *
 * IMPORTANTE: alterou qualquer arquivo do app, suba APP_VERSION (aqui),
 * VERSION (sw.js) e os ?v= de index.html. tests/contracts.test.js confere.
 */
const APP_VERSION = "1.3.0";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function h(tag, attrs = {}, ...filhos) {
  const el = tag === "svg" ? document.createElementNS("http://www.w3.org/2000/svg", "svg") : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.setAttribute("class", v);
    else if (k === "style" && typeof v === "object") { for (const [p, x] of Object.entries(v)) if (p.startsWith("--")) el.style.setProperty(p, x); else el.style[p] = x; }
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(f));
  return el;
}

// ---------- avisos ----------
function toast(msg, tipo = "ok", acao) {
  const box = $("#toasts");
  if (!box) return;
  const t = h("div", { class: `toast ${tipo}`, role: "status" }, h("span", {}, msg));
  if (acao) t.append(h("button", { class: "btn mini", onclick: () => { acao.run(); t.remove(); } }, acao.label));
  box.append(t);
  setTimeout(() => t.classList.add("sai"), acao ? 7000 : 3200);
  setTimeout(() => t.remove(), acao ? 7600 : 3800);
}

// ---------- IndexedDB ----------
const DB = (() => {
  let conexao = null;
  function abrir() {
    if (conexao) return conexao;
    conexao = new Promise((ok, erro) => {
      const req = indexedDB.open("pulso-estudio", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("projetos")) db.createObjectStore("projetos", { keyPath: "id" });
        if (!db.objectStoreNames.contains("sons")) db.createObjectStore("sons", { keyPath: "id" });
        if (!db.objectStoreNames.contains("prefs")) db.createObjectStore("prefs");
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => erro(req.error);
    });
    return conexao;
  }
  async function op(store, modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
      const tx = db.transaction(store, modo), s = tx.objectStore(store);
      const req = fn(s);
      tx.oncomplete = () => ok(req && req.result);
      tx.onerror = () => erro(tx.error);
      tx.onabort = () => erro(tx.error || new Error("Gravação cancelada (armazenamento cheio?)"));
    });
  }
  return {
    get: (store, key) => op(store, "readonly", s => s.get(key)),
    all: (store) => op(store, "readonly", s => s.getAll()),
    put: (store, valor, key) => op(store, "readwrite", s => (key === undefined ? s.put(valor) : s.put(valor, key))),
    del: (store, key) => op(store, "readwrite", s => s.delete(key)),
  };
})();

// ---------- preferências do aparelho ----------
const PREFS_KEY = "pulso:v1:prefs";
const PREFS = Object.assign({
  latenciaGravacao: 0,   // ms descontados da gravação (fones Bluetooth atrasam)
  metronomo: false, contagem: true, tecladoOitava: 4, tema: "escuro",
  ultimoProjeto: null, dicaVista: false,
}, (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { return {}; } })());
function salvarPrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(PREFS)); } catch (e) { /* sem espaço: preferências ficam só na sessão */ } }

// ---------- estado do app e ciclo de edição ----------
const APP = {
  proj: null,          // projeto aberto (MODEL)
  faixaSel: null,      // id da faixa selecionada
  visao: "batida",     // aba visível
  modoPasso: "ligar",  // ligar | forca | repique | chance
  pagina: 0,           // página de 16 passos no celular
  desfazer: [], refazer: [],
  ultimaChave: "", ultimoTempo: 0,
  ouvintes: new Set(), // funções chamadas após cada mudança (redesenho)
};
const LIMITE_HISTORICO = 80;

// Toda mudança do projeto passa por aqui. "chave" junta ajustes contínuos
// (arrastar um botão) num único passo do desfazer.
function editar(rotulo, fn, opcoes = {}) {
  const agora = Date.now();
  const junta = opcoes.chave && opcoes.chave === APP.ultimaChave && agora - APP.ultimoTempo < 1200;
  if (!junta) {
    APP.desfazer.push({ rotulo, dados: JSON.stringify(APP.proj) });
    if (APP.desfazer.length > LIMITE_HISTORICO) APP.desfazer.shift();
    APP.refazer.length = 0;
  }
  APP.ultimaChave = opcoes.chave || ""; APP.ultimoTempo = agora;
  fn(APP.proj);
  projetoMudou(opcoes);
}
function projetoMudou(opcoes = {}) {
  APP.proj.alteradoEm = new Date().toISOString();
  salvarEmBreve();
  for (const f of APP.ouvintes) f(opcoes);
}
function desfazer() {
  const item = APP.desfazer.pop();
  if (!item) return toast("Nada para desfazer.", "info");
  APP.refazer.push({ rotulo: item.rotulo, dados: JSON.stringify(APP.proj) });
  APP.proj = MODEL.normalizarProjeto(JSON.parse(item.dados));
  projetoMudou({ tudo: true });
  toast(`Desfeito: ${item.rotulo}`, "info");
}
function refazer() {
  const item = APP.refazer.pop();
  if (!item) return toast("Nada para refazer.", "info");
  APP.desfazer.push({ rotulo: item.rotulo, dados: JSON.stringify(APP.proj) });
  APP.proj = MODEL.normalizarProjeto(JSON.parse(item.dados));
  projetoMudou({ tudo: true });
  toast(`Refeito: ${item.rotulo}`, "info");
}

// Gravar é adiado: arrastar um botão não pode escrever no banco a cada pixel.
let timerSalvar = null;
function salvarEmBreve() { clearTimeout(timerSalvar); timerSalvar = setTimeout(salvarAgora, 700); }
async function salvarAgora() {
  clearTimeout(timerSalvar); timerSalvar = null;
  if (!APP.proj) return;
  const p = APP.proj;
  try {
    await DB.put("projetos", { id: p.id, nome: p.nome, alteradoEm: p.alteradoEm, dados: JSON.stringify(p) });
    PREFS.ultimoProjeto = p.id; salvarPrefs();
    // Cópia de segurança do projeto aberto (sem os áudios, que moram no IndexedDB).
    try { localStorage.setItem("pulso:v1:copia", JSON.stringify(p)); } catch (e) { /* cópia é extra */ }
  } catch (e) {
    toast("Não consegui salvar: o armazenamento do navegador pode estar cheio. Exporte o projeto.", "erro");
  }
}
addEventListener("pagehide", () => { if (timerSalvar) salvarAgora(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && timerSalvar) salvarAgora(); });

function baixarArquivo(dados, nome, tipo) {
  const blob = dados instanceof Blob ? dados : new Blob([dados], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function compartilharArquivo(dados, nome, tipo) {
  const arquivo = new File([dados], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: nome }); return true; } catch (e) { if (e.name === "AbortError") return true; }
  }
  baixarArquivo(arquivo, nome, tipo);
  return false;
}
const nomeArquivo = s => (s || "projeto").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "projeto";
function formatarTempo(seg) { const m = Math.floor(seg / 60), s = seg - m * 60; return `${m}:${s.toFixed(1).padStart(4, "0")}`; }
