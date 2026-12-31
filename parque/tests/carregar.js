'use strict';
/* Carrega os scripts do app (feitos para o navegador) num contexto isolado do Node. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const raiz = path.join(__dirname, '..');

function carregar(arquivos, extras = {}) {
  const contexto = vm.createContext({ console, Math, Date, ...extras });
  for (const arquivo of arquivos) {
    vm.runInContext(fs.readFileSync(path.join(raiz, arquivo), 'utf8'), contexto, { filename: arquivo });
  }
  /* const no topo do script não vira propriedade do contexto; vm.runInContext lê pelo nome */
  return (nome) => vm.runInContext(nome, contexto);
}

module.exports = { carregar, raiz };
