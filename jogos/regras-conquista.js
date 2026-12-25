"use strict";
/*
 * Conquista: domínio de territórios com tropas, dados e objetivo secreto. PURO.
 * Usa MAPA_CONQUISTA (mapa-conquista.js). Territórios são índices de 0 a 47.
 *
 * Rodada de cada jogador: reforço → ataque (→ ocupar, a cada conquista) → mover.
 * Na primeira rodada ninguém ataca: cada um só posiciona o reforço.
 */
const CONTINENTES={
  an:{nome:"América do Norte",bonus:5,cor:"#d9a441"},
  as:{nome:"América do Sul",bonus:3,cor:"#4fa06a"},
  eu:{nome:"Europa",bonus:6,cor:"#5f86cc"},
  af:{nome:"África",bonus:4,cor:"#b9764a"},
  ai:{nome:"Ásia",bonus:8,cor:"#b45f7d"},
  oc:{nome:"Oceania",bonus:3,cor:"#8a6cc0"}
};
const TERR=MAPA_CONQUISTA.territorios;
const TERR_IDX=Object.fromEntries(TERR.map((t,i)=>[t.id,i]));
const VIZ=TERR.map(t=>t.viz.map(id=>TERR_IDX[id]));
const DO_CONT=Object.fromEntries(Object.keys(CONTINENTES).map(c=>[c,TERR.map((t,i)=>t.cont===c?i:-1).filter(i=>i>=0)]));
const SIMBOLOS=["🪖","🐎","💣","⭐"];   // infantaria, cavalaria, artilharia, coringa
const VALOR_TROCA=[4,6,8,10,12,15];

const territoriosDe=(e,j)=>TERR.map((_,i)=>i).filter(i=>e.donos[i]===j);
const temContinente=(e,j,c)=>DO_CONT[c].every(i=>e.donos[i]===j);
const valorDaTroca=n=>n<VALOR_TROCA.length?VALOR_TROCA[n]:15+(n-5)*5;
function reforcoDe(e,j){
  return Math.max(3,Math.floor(territoriosDe(e,j).length/2))+Object.keys(CONTINENTES).reduce((s,c)=>s+(temContinente(e,j,c)?CONTINENTES[c].bonus:0),0);
}
// Três cartas valem troca: todas iguais ou todas diferentes; coringa serve para qualquer uma.
function trocaValida(cartas){
  if(cartas.length!==3)return false;
  const s=cartas.map(c=>c.s).filter(x=>x!==3);
  return new Set(s).size===s.length||new Set(s).size===1;
}
function acharTroca(cartas){
  for(let a=0;a<cartas.length;a++)for(let b=a+1;b<cartas.length;b++)for(let c=b+1;c<cartas.length;c++)
    if(trocaValida([cartas[a],cartas[b],cartas[c]]))return[a,b,c];
  return null;
}

/* ------------------------------------------------------------- objetivos */
const alvoTerritorios=n=>n===2?32:26;
const alvoReforcados=n=>n===2?28:20;
function objetivosPossiveis(e){
  const n=e.jogadores.length;
  const l=[
    {x:"cont",c:["an","af"]},{x:"cont",c:["an","oc"]},{x:"cont",c:["ai","as"]},{x:"cont",c:["ai","oc"]},
    {x:"cont",c:["eu","as"],mais:1},{x:"cont",c:["eu","oc"],mais:1},
    {x:"terr",n:alvoTerritorios(n)},{x:"dois",n:alvoReforcados(n)}
  ];
  if(n>2)e.jogadores.forEach((_,j)=>l.push({x:"destruir",j}));
  return l;
}
function textoObjetivo(o,e){
  if(!o)return "";
  const nomes=c=>c.map(k=>CONTINENTES[k].nome);
  switch(o.x){
    case "total":return "Conquistar o mundo inteiro.";
    case "terr":return `Conquistar ${o.n} territórios.`;
    case "dois":return `Dominar ${o.n} territórios com pelo menos 2 tropas em cada um.`;
    case "destruir":return `Eliminar ${e.jogadores[o.j].nome} (${CORES.find(c=>c.id===e.jogadores[o.j].cor)?.nome||""}). Se outra pessoa eliminar antes, conquiste ${alvoTerritorios(3)} territórios.`;
    case "cont":return `Conquistar ${nomes(o.c).join(" e ")}${o.mais?" e mais um continente à sua escolha":""}.`;
  }
  return "";
}
function cumpriu(e,j){
  const o=e.objetivos[j],meus=territoriosDe(e,j);
  if(meus.length===TERR.length)return true;
  switch(o.x){
    case "terr":return meus.length>=o.n;
    case "dois":return meus.filter(i=>e.tropas[i]>=2).length>=o.n;
    case "destruir":{
      const v=e.jogadores[o.j];
      if(v.fora&&v.por===j)return true;
      return v.fora&&meus.length>=alvoTerritorios(3);
    }
    case "cont":{
      if(!o.c.every(c=>temContinente(e,j,c)))return false;
      return !o.mais||Object.keys(CONTINENTES).some(c=>!o.c.includes(c)&&temContinente(e,j,c));
    }
  }
  return false;
}
function conferirVitoria(e,j){if(e.vencedor===null&&cumpriu(e,j)){evento(e,"objetivo",{j,texto:textoObjetivo(e.objetivos[j],e)});encerrar(e,[j]);return true}return false}

/* ----------------------------------------------------------------- vez */
function conquistaComecarVez(e){
  e.reforcos=reforcoDe(e,e.vez);e.conquistou=false;e.recebidas={};e.ocupar=null;e.fase="reforco";
  evento(e,"vez",{j:e.vez,q:e.reforcos});
}
function conquistaPassar(e){
  const j=e.vez;
  if(e.conquistou){
    if(!e.monte.length)e.monte=embaralhar(e,e.descarte.splice(0));
    if(e.monte.length){e.cartas[j].push(e.monte.pop());evento(e,"carta",{j})}
  }
  const antes=e.rodada;proximoVivo(e);
  const limite=e.opcoes.rodadas;
  if(limite&&e.rodada>limite&&e.rodada!==antes){
    const p=JOGOS.conquista.placar(e);
    return encerrar(e,p.filter(x=>x.pontos===p[0].pontos).map(x=>x.j));
  }
  conquistaComecarVez(e);
}
function rolarBatalha(e,de,para){
  const na=Math.min(3,e.tropas[de]-1),nd=Math.min(e.opcoes.defesa,e.tropas[para]);
  const a=Array.from({length:na},()=>dado(e)).sort((x,y)=>y-x),d=Array.from({length:nd},()=>dado(e)).sort((x,y)=>y-x);
  let pa=0,pd=0;
  for(let i=0;i<Math.min(na,nd);i++)a[i]>d[i]?pd++:pa++;   // empate é da defesa
  e.tropas[de]-=pa;e.tropas[para]-=pd;
  return{a,d,pa,pd};
}
function conquistaAtacar(e,j,a){
  const{de,para}=a;
  if(!inteiro(de)||!inteiro(para)||e.donos[de]!==j)return "Escolha um território seu para atacar.";
  if(e.donos[para]===undefined||e.donos[para]===j)return "Escolha um território inimigo.";
  if(!VIZ[de].includes(para))return "Esses territórios não são vizinhos.";
  if(e.tropas[de]<2)return "É preciso ter pelo menos 2 tropas para atacar.";
  let r,ta=0,td=0,vezes=0;
  do{r=rolarBatalha(e,de,para);ta+=r.pa;td+=r.pd;vezes++}while(a.ate&&e.tropas[para]>0&&e.tropas[de]>3);
  const def=e.donos[para];
  evento(e,"batalha",{j,def,de,para,a:r.a,d:r.d,pa:ta,pd:td,vezes});
  if(e.tropas[para]>0)return null;
  e.donos[para]=j;e.conquistou=true;
  evento(e,"conquista",{j,def,de,para});
  if(!territoriosDe(e,def).length){
    e.jogadores[def].fora=true;e.jogadores[def].por=j;
    const qtd=e.cartas[def].length;e.cartas[j].push(...e.cartas[def].splice(0));
    evento(e,"elimina",{j,def,qtd});
  }
  const min=Math.min(r.a.length,e.tropas[de]-1),max=e.tropas[de]-1;
  if(min===max){ocuparTerritorio(e,de,para,max);conferirVitoria(e,j)}
  else{e.ocupar={de,para,min,max};e.fase="ocupar"}
  return null;
}
function ocuparTerritorio(e,de,para,q){e.tropas[de]-=q;e.tropas[para]+=q;evento(e,"move",{j:e.donos[para],de,para,q})}
// Tropa que chegou nesta fase não anda de novo.
const podeSair=(e,i)=>Math.max(0,Math.min(e.tropas[i]-1,e.tropas[i]-(e.recebidas[i]||0)));

JOGOS.conquista={
  id:"conquista",nome:"Conquista",icone:"🌍",min:2,max:6,
  resumo:"Espalhe tropas pelo mundo, vença batalhas nos dados e cumpra o seu objetivo secreto antes dos outros.",
  opcoes:[
    {id:"objetivo",nome:"Como se vence",valores:[["secreto","Objetivo secreto"],["total","Dominar o mundo inteiro"]],padrao:"secreto"},
    {id:"rodadas",nome:"Duração",valores:[[0,"Sem limite"],[8,"8 rodadas (rápida)"],[15,"15 rodadas"]],padrao:0},
    {id:"defesa",nome:"Dados da defesa",valores:[[3,"Até 3 (mais tática)"],[2,"Até 2 (mais ataque)"]],padrao:3}
  ],
  novo(e){
    const n=e.jogadores.length;
    e.vez=sortear(e,n);
    const ordem=embaralhar(e,TERR.map((_,i)=>i));
    e.donos=Array(TERR.length).fill(0);e.tropas=Array(TERR.length).fill(1);
    ordem.forEach((t,k)=>{e.donos[t]=(e.vez+k)%n});
    e.monte=embaralhar(e,[...TERR.map((_,i)=>({c:i,s:i%3})),{c:-1,s:3},{c:-1,s:3}]);
    e.descarte=[];e.cartas=e.jogadores.map(()=>[]);e.trocas=0;
    if(e.opcoes.objetivo==="total")e.objetivos=e.jogadores.map(()=>({x:"total"}));
    else{
      const l=embaralhar(e,objetivosPossiveis(e));
      e.objetivos=e.jogadores.map((_,j)=>l.splice(l.findIndex(o=>!(o.x==="destruir"&&o.j===j)),1)[0]);
    }
    e.primeiro=e.vez;e.jaJogou=e.jogadores.map(()=>false);
    conquistaComecarVez(e);
  },
  vez:e=>e.vez,
  agir(e,j,a){
    const cartas=e.cartas[j];
    if(a.t==="trocar"){
      if(e.fase!=="reforco")return "Cartas só são trocadas no começo da vez.";
      if(!Array.isArray(a.c)||a.c.length!==3||new Set(a.c).size!==3||!a.c.every(i=>inteiro(i)&&cartas[i]))return "Escolha três cartas.";
      const tres=a.c.map(i=>cartas[i]);
      if(!trocaValida(tres))return "Precisam ser três símbolos iguais ou três diferentes.";
      const v=valorDaTroca(e.trocas++);
      e.reforcos+=v;
      e.cartas[j]=cartas.filter((_,i)=>!a.c.includes(i));e.descarte.push(...tres);
      evento(e,"troca",{j,v});
      for(const c of tres)if(c.c>=0&&e.donos[c.c]===j){e.tropas[c.c]+=2;evento(e,"por",{j,em:c.c,q:2,bonus:true})}
      return null;
    }
    if(a.t==="por"){
      if(e.fase!=="reforco")return "O reforço desta vez já foi colocado.";
      if(cartas.length>=5)return "Com 5 cartas ou mais, troque três antes de posicionar.";
      if(!inteiro(a.em)||e.donos[a.em]!==j)return "Escolha um território seu.";
      if(!inteiro(a.q)||a.q<1||a.q>e.reforcos)return "Quantidade inválida.";
      e.tropas[a.em]+=a.q;e.reforcos-=a.q;
      evento(e,"por",{j,em:a.em,q:a.q});
      if(conferirVitoria(e,j))return null;
      if(!e.reforcos){
        if(!e.jaJogou[j]){e.jaJogou[j]=true;conquistaPassar(e)}   // primeira rodada: só posiciona
        else e.fase="ataque";
      }
      return null;
    }
    if(a.t==="atacar")return e.fase==="ataque"?conquistaAtacar(e,j,a):"Agora não é hora de atacar.";
    if(a.t==="ocupar"){
      if(e.fase!=="ocupar")return "Nada para ocupar.";
      const o=e.ocupar;
      if(!inteiro(a.q)||a.q<o.min||a.q>o.max)return `Leve de ${o.min} a ${o.max} tropas.`;
      ocuparTerritorio(e,o.de,o.para,a.q);e.ocupar=null;e.fase="ataque";conferirVitoria(e,j);return null;
    }
    if(a.t==="fimAtaque"){if(e.fase!=="ataque")return "Agora não.";e.fase="mover";return null}
    if(a.t==="mover"){
      if(e.fase!=="mover")return "Agora não é hora de mover tropas.";
      if(!inteiro(a.de)||!inteiro(a.para)||a.de===a.para||e.donos[a.de]!==j||e.donos[a.para]!==j||!VIZ[a.de].includes(a.para))return "Mova entre dois territórios seus que sejam vizinhos.";
      if(!inteiro(a.q)||a.q<1||a.q>podeSair(e,a.de))return "Essas tropas não podem sair (uma fica, e quem chegou agora não anda de novo).";
      ocuparTerritorio(e,a.de,a.para,a.q);e.recebidas[a.para]=(e.recebidas[a.para]||0)+a.q;
      conferirVitoria(e,j);return null;
    }
    if(a.t==="passar"){if(e.fase!=="mover"&&e.fase!=="ataque")return "Termine esta etapa antes de passar.";conquistaPassar(e);return null}
    return "Jogada inválida.";
  },
  robo(e,j){
    const meus=territoriosDe(e,j),inimigos=i=>VIZ[i].filter(k=>e.donos[k]!==j);
    const falta=c=>DO_CONT[c].filter(i=>e.donos[i]!==j).length;
    const obj=e.objetivos[j];
    // Vale mais atacar o que fecha continente, cumpre o objetivo ou elimina alguém fraco.
    const valor=k=>{
      const c=TERR[k].cont;let v=10/(1+falta(c));
      if(obj.x==="cont"&&obj.c.includes(c))v+=4;
      if(obj.x==="destruir"&&e.donos[k]===obj.j)v+=5;
      if(temContinente(e,e.donos[k],c))v+=4;
      const resta=territoriosDe(e,e.donos[k]).length;if(resta<=3)v+=6-resta;
      return v;
    };
    if(e.fase==="reforco"){
      const t=acharTroca(e.cartas[j]);if(t)return{t:"trocar",c:t};
      let melhor=null,nota=-1e9;
      for(const i of meus)for(const k of inimigos(i)){const v=valor(k)*1.6-e.tropas[k]+Math.min(e.tropas[i],8)*.7;if(v>nota){nota=v;melhor=i}}
      return{t:"por",em:melhor??meus[0],q:e.reforcos>6?Math.ceil(e.reforcos*.7):e.reforcos};
    }
    if(e.fase==="ocupar"){
      const o=e.ocupar,frenteDe=inimigos(o.de).length,frentePara=inimigos(o.para).length;
      return{t:"ocupar",q:!frentePara?o.min:!frenteDe?o.max:Math.max(o.min,Math.ceil(o.max*.65))};
    }
    if(e.fase==="ataque"){
      let melhor=null,nota=0;
      for(const i of meus)for(const k of inimigos(i)){
        const vant=e.tropas[i]-1-e.tropas[k]*(e.opcoes.defesa===3?1.25:1);
        if(e.tropas[i]<4&&!(e.tropas[i]===3&&e.tropas[k]===1&&!e.conquistou))continue;
        if(vant<1&&e.tropas[i]<14)continue;
        const v=valor(k)+vant*.8;if(v>nota){nota=v;melhor={t:"atacar",de:i,para:k,ate:true}}
      }
      return melhor||{t:"fimAtaque"};
    }
    // Mover: tropa presa no interior anda em direção à fronteira mais perto.
    const dist=Array(TERR.length).fill(99);let fila=meus.filter(i=>inimigos(i).length);fila.forEach(i=>{dist[i]=0});
    while(fila.length){const i=fila.shift();for(const k of VIZ[i])if(e.donos[k]===j&&dist[k]>dist[i]+1){dist[k]=dist[i]+1;fila.push(k)}}
    for(const i of meus.filter(i=>dist[i]>0&&dist[i]<99&&podeSair(e,i)>0).sort((a,b)=>e.tropas[b]-e.tropas[a])){
      const k=VIZ[i].filter(x=>e.donos[x]===j).sort((a,b)=>dist[a]-dist[b])[0];
      if(k!==undefined&&dist[k]<dist[i])return{t:"mover",de:i,para:k,q:podeSair(e,i)};
    }
    return{t:"passar"};
  },
  publico(e){
    const{rng,monte,descarte,cartas,objetivos,...p}=e;
    return{...p,qtdCartas:cartas.map(c=>c.length),proximaTroca:valorDaTroca(e.trocas),
      ...(e.vencedor!==null?{objetivos}:{})};   // no fim, todo mundo mostra o seu
  },
  segredo:(e,j)=>({cartas:e.cartas[j],objetivo:e.objetivos[j]}),
  placar(e){
    return e.jogadores.map((p,j)=>{
      const t=territoriosDe(e,j),tr=t.reduce((s,i)=>s+e.tropas[i],0);
      const bonus=Object.keys(CONTINENTES).reduce((s,c)=>s+(temContinente(e,j,c)?CONTINENTES[c].bonus:0),0);
      return{j,pontos:p.fora?-1:(t.length+bonus)*1000+tr,valor:`${t.length} 🚩`,detalhe:contarPalavra(tr,"tropa","tropas")};
    }).sort((a,b)=>b.pontos-a.pontos);
  },
  texto(ev,e){
    const n=j=>e.jogadores[j].nome,t=i=>TERR[i].nome;
    switch(ev.t){
      case "vez":return `Vez de ${n(ev.j)}: ${contarPalavra(ev.q,"tropa","tropas")} de reforço.`;
      case "troca":return `🃏 ${n(ev.j)} trocou cartas por ${ev.v} tropas.`;
      case "batalha":return `⚔️ ${t(ev.de)} × ${t(ev.para)}: ${n(ev.j)} perdeu ${ev.pa}, ${n(ev.def)} perdeu ${ev.pd}.`;
      case "conquista":return `🚩 ${n(ev.j)} conquistou ${t(ev.para)}!`;
      case "elimina":return `☠️ ${n(ev.def)} foi eliminado por ${n(ev.j)}.`;
      case "objetivo":return `🎯 ${n(ev.j)} cumpriu o objetivo: ${ev.texto}`;
      case "fim":return `🏆 ${ev.ganhadores.map(n).join(" e ")} venceu!`;
    }
    return "";
  }
};
