"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const carregar=require("./carregar.js");
const G=carregar(["JOGOS","CORES","novaPartida","jogar","TERR","VIZ","territoriosDe","trocaValida","reforcoDe","casaDaPista","LUDO_FIM","CASAS_MAGNATA","aluguel","podeConstruir","patrimonio","casasDoGrupo","cobrar","GRUPOS_MAGNATA","cumpriu","CARTAS_MAGNATA","chegar"]);
const mesa=n=>Array.from({length:n},(_,i)=>({nome:"J"+(i+1),cor:G.CORES[i].id}));
const simples=x=>JSON.parse(JSON.stringify(x));

function conferir(e){
  if(e.jogo==="conquista"){
    assert.ok(e.tropas.every(t=>Number.isInteger(t)&&t>=(e.fase==="ocupar"?0:1)),"tropas válidas");
    const cartas=e.monte.length+e.descarte.length+e.cartas.reduce((s,c)=>s+c.length,0);
    assert.equal(cartas,50,"nenhuma carta some");
    e.jogadores.forEach((p,j)=>assert.equal(p.fora,G.territoriosDe(e,j).length===0,"fora = sem território"));
  }
  if(e.jogo==="magnata"){
    assert.ok(e.din.every(d=>d>=0&&Number.isInteger(d)),"dinheiro nunca negativo nem quebrado: "+e.din);
    for(const g of Object.keys(G.GRUPOS_MAGNATA)){const n=G.casasDoGrupo(g).map(i=>e.nivel[i]);assert.ok(Math.max(...n)-Math.min(...n)<=1,"obras por igual")}
    assert.ok(e.dono.every(d=>d<0||!e.jogadores[d].fora),"quem faliu não tem terreno");
  }
}
function simular(id,n,semente,opcoes={},max=30000){
  const e=G.novaPartida(id,mesa(n),opcoes,semente),J=G.JOGOS[id];let k=0;
  while(e.vencedor===null&&k++<max){
    const j=J.vez(e),a=J.robo(e,j);
    const erro=G.jogar(e,j,simples(a),e.n);
    assert.equal(erro,null,`${id} #${semente} fase ${e.fase}: ${JSON.stringify(a)}`);
    conferir(e);
  }
  return{e,k};
}

for(const id of ["ludo","conquista","magnata"])test(`robôs jogam ${id} do começo ao fim sem jogada inválida`,()=>{
  const J=G.JOGOS[id],passos=[],rodadas=[];let semFim=0;
  for(let n=J.min;n<=J.max;n++)for(let s=1;s<=12;s++){
    const{e,k}=simular(id,n,s*977+n,{});
    if(e.vencedor===null)semFim++;else{passos.push(k);rodadas.push(e.rodada)}
  }
  rodadas.sort((a,b)=>a-b);
  console.log(id,"partidas:",passos.length+semFim,"sem fim:",semFim,"rodadas (mediana/máx):",rodadas[rodadas.length>>1],rodadas.at(-1));
  assert.equal(semFim,0);
});
