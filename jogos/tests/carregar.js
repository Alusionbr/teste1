"use strict";
// Carrega os scripts do app (sem módulos) num contexto só, como o navegador faz.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const raiz=path.join(__dirname,"..");
const REGRAS=["mapa-conquista.js","regras-base.js","regras-ludo.js","regras-conquista.js","dados-magnata.js","regras-magnata.js"];
module.exports=function carregar(nomes,extras={}){
  const ctx=vm.createContext({console,...extras});
  for(const a of REGRAS)vm.runInContext(fs.readFileSync(path.join(raiz,a),"utf8"),ctx,{filename:a});
  return vm.runInContext(`({${nomes.join(",")}})`,ctx);
};
