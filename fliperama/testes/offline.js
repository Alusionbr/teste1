"use strict";
/*
 * Confere se a lista de arquivos do service worker (sw.js) está completa:
 * todo arquivo que um jogo carrega precisa estar na lista, senão o jogo
 * quebra sem internet. Também confere se nada da lista sumiu.
 * Rodar: node fliperama/testes/offline.js
 */
const fs = require("fs");
const path = require("path");
const PASTA = path.resolve(__dirname, "..");
const sw = fs.readFileSync(path.join(PASTA, "sw.js"), "utf8");
const lista = JSON.parse(sw.match(/const ARQUIVOS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
const erros = [];

lista.forEach(a => {
  const p = path.join(PASTA, a.endsWith("/") ? a + "index.html" : a);
  if (!fs.existsSync(p)) erros.push("está no sw.js mas não existe: " + a);
});

const paginas = ["./index.html"].concat(fs.readdirSync(PASTA).filter(d => fs.existsSync(path.join(PASTA, d, "index.html"))).map(d => "./" + d + "/index.html"));
paginas.forEach(pg => {
  const html = fs.readFileSync(path.join(PASTA, pg), "utf8");
  const base = path.posix.dirname(pg) + "/";
  if (!lista.includes(pg)) erros.push("página fora do sw.js: " + pg);
  for (const m of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|mailto:|data:)/.test(ref)) continue;
    const alvo = "./" + path.posix.normalize(path.posix.join(base, ref)).replace(/^\.\//, "");
    if (alvo.startsWith("./../") || alvo === "./..") continue; /* fora do fliperama, como o link para as ferramentas */
    const comBarra = ref.endsWith("/") && !alvo.endsWith("/") ? alvo + "/" : alvo;
    if (!lista.includes(comBarra)) erros.push(pg + " usa " + ref + ", que não está no sw.js");
  }
});

if (erros.length) { console.log(erros.join("\n")); process.exit(1); }
console.log("ok: " + lista.length + " arquivos no modo sem internet");
