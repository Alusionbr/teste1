"use strict";
/*
 * Teste de fumaça das telas do Fliperama (sem navegador de verdade).
 * Abre a entrada e cada jogo no jsdom, começa uma partida em cada modo,
 * aperta teclas, toca nos botões e arrasta no canvas por alguns segundos.
 * Falha se aparecer qualquer erro de JavaScript ou se a partida não começar.
 *
 * Como rodar (o jsdom não fica no repositório):
 *   npm install --prefix /tmp/fliperama-teste jsdom@26
 *   NODE_PATH=/tmp/fliperama-teste/node_modules node fliperama/testes/telas.js
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, ResourceLoader, VirtualConsole } = require("jsdom");

const RAIZ = path.resolve(__dirname, "..", "..");
const ORIGEM = "http://localhost/";

class Arquivos extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (u.origin + "/" !== ORIGEM) return Promise.resolve(Buffer.from(""));
    let p = path.join(RAIZ, decodeURIComponent(u.pathname));
    if (p.endsWith(path.sep)) p = path.join(p, "index.html");
    return fs.promises.readFile(p);
  }
}

/* Canvas falso: aceita qualquer desenho e não faz nada. */
function contextoFalso() {
  const alvo = function () {};
  const proxy = new Proxy(alvo, {
    get(_, nome) {
      if (nome === "measureText") return () => ({ width: 10 });
      if (nome === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
      if (nome === Symbol.toPrimitive) return () => 0;
      if (nome === "canvas") return undefined;
      return proxy;
    },
    set() { return true; },
    apply() { return proxy; }
  });
  return proxy;
}

function prepararJanela(window) {
  window.HTMLCanvasElement.prototype.getContext = function () { return contextoFalso(); };
  window.HTMLCanvasElement.prototype.setPointerCapture = function () {};
  window.HTMLElement.prototype.setPointerCapture = function () {};
  window.HTMLElement.prototype.releasePointerCapture = function () {};
  window.HTMLElement.prototype.hasPointerCapture = function () { return false; };
  if (window.HTMLDialogElement) {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  }
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  window.confirm = () => true;
  if (!window.PointerEvent) {
    window.PointerEvent = class extends window.MouseEvent {
      constructor(tipo, o) { super(tipo, o); this.pointerId = (o && o.pointerId) || 1; this.pointerType = (o && o.pointerType) || "touch"; }
    };
  }
}

const espera = ms => new Promise(r => setTimeout(r, ms));

async function abrir(caminho) {
  const erros = [];
  const consola = new VirtualConsole();
  consola.on("jsdomError", e => { if (!/Not implemented|Could not parse CSS/.test(e.message)) erros.push(e.message + (e.detail ? " " + (e.detail.stack || e.detail) : "")); });
  consola.on("error", (...a) => erros.push("console.error: " + a.join(" ")));
  const dom = new JSDOM(fs.readFileSync(path.join(RAIZ, caminho, "index.html"), "utf8"), {
    url: ORIGEM + caminho + "/",
    runScripts: "dangerously", resources: new Arquivos(), pretendToBeVisual: true,
    virtualConsole: consola, beforeParse: prepararJanela
  });
  await new Promise(r => dom.window.addEventListener("load", r));
  await espera(50);
  return { dom, w: dom.window, d: dom.window.document, erros };
}

function tecla(w, code, tipo) {
  w.document.dispatchEvent(new w.KeyboardEvent(tipo || "keydown", { code, key: code, bubbles: true }));
}
function ponteiro(w, el, tipo, x, y) {
  el.dispatchEvent(new w.PointerEvent(tipo, { clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: "touch" }));
}

const JOGOS = {
  serpente: ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"],
  ricochete: ["Space", "ArrowLeft", "ArrowRight"],
  encaixe: ["Digit1", "ArrowRight", "ArrowDown", "Enter", "Digit2", "Space"],
  cristais: ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Space"]
};

async function testarJogo(nome, teclas) {
  const { w, d, erros, dom } = await abrir("fliperama/" + nome);
  const modos = [...d.querySelectorAll("[data-modo]")].map(b => b.dataset.modo);
  if (!modos.length) erros.push("sem botões de modo");
  for (const modo of modos) {
    d.querySelector(`[data-modo="${modo}"]`).click();
    d.getElementById("painelBotao").click();
    if (!d.getElementById("painel").hidden) erros.push(modo + ": a partida não começou");
    const canvas = d.querySelector("canvas");
    for (let i = 0; i < 40; i++) {
      const t = teclas[i % teclas.length];
      tecla(w, t); await espera(15); tecla(w, t, "keyup");
      if (i % 8 === 0) { ponteiro(w, canvas, "pointerdown", 40 + i, 300); ponteiro(w, canvas, "pointermove", 120 + i, 200); ponteiro(w, canvas, "pointerup", 120 + i, 200); }
    }
    d.querySelectorAll(".fp-controles button").forEach(b => { ponteiro(w, b, "pointerdown", 1, 1); ponteiro(w, b, "pointerup", 1, 1); });
    await espera(200);
    tecla(w, "KeyP"); await espera(30); tecla(w, "KeyP"); await espera(30);
    const pontos = d.getElementById("pontos").textContent;
    if (pontos === "") erros.push(modo + ": placar vazio");
  }
  d.getElementById("btnSom").click();
  if (d.getElementById("btnAjuda")) d.getElementById("btnAjuda").click();
  await espera(30);
  dom.window.close();
  return erros;
}

async function testarEntrada() {
  const { d, erros, dom } = await abrir("fliperama");
  const cartoes = d.querySelectorAll(".maquina");
  if (cartoes.length !== 5) erros.push("entrada mostra " + cartoes.length + " jogos em vez de 5");
  cartoes.forEach(c => {
    const alvo = path.join(RAIZ, "fliperama", c.getAttribute("href"), "index.html");
    if (!fs.existsSync(alvo)) erros.push("cartão aponta para pasta inexistente: " + c.getAttribute("href"));
  });
  d.getElementById("btnZerar").click();
  dom.window.close();
  return erros;
}

async function testarNeoBlocks() {
  const { w, d, erros, dom } = await abrir("fliperama/neo-blocks");
  const jogar = [...d.querySelectorAll("button")].find(b => /JOGAR|INICIAR|COMEÇAR/i.test(b.textContent));
  if (jogar) jogar.click();
  for (const t of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Space", "KeyC"]) { tecla(w, t); await espera(20); tecla(w, t, "keyup"); }
  await espera(150);
  dom.window.close();
  return erros;
}

(async () => {
  let falhas = 0;
  const casos = [["entrada", testarEntrada], ["neo-blocks", testarNeoBlocks]]
    .concat(Object.keys(JOGOS).map(n => [n, () => testarJogo(n, JOGOS[n])]));
  for (const [nome, fn] of casos) {
    let erros;
    try { erros = await fn(); } catch (e) { erros = [e.stack || String(e)]; }
    if (erros.length) { falhas++; console.log("FALHOU " + nome + "\n  " + erros.slice(0, 8).join("\n  ")); }
    else console.log("ok " + nome);
  }
  process.exit(falhas ? 1 : 0);
})();
