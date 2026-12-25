"use strict";
/*
 * Ludo. PURO.
 * Cada peça tem um avanço: -1 na base, 0 a 50 na pista comum, 51 a 55 na reta
 * final da cor e 56 no centro (chegou). A casa da pista comum é relativa à saída
 * de cada cor: casaDaPista() converte para as 52 casas do tabuleiro.
 */
const LUDO_FIM=56,LUDO_PISTA=52;
const LUDO_SEGURAS=new Set([0,8,13,21,26,34,39,47]);   // saídas e estrelas: ninguém é capturado
const ludoSaida=q=>q*13;
const casaDaPista=(q,p)=>p>=0&&p<=50?(ludoSaida(q)+p)%LUDO_PISTA:-1;

function ludoPodeMover(e,j,i,d){
  const p=e.pecas[j][i];
  if(p===LUDO_FIM)return false;
  if(p<0)return d===6||(e.opcoes.sair==="1e6"&&d===1);
  return p+d<=LUDO_FIM;
}
const ludoOpcoes=(e,j,d)=>e.pecas[j].map((_,i)=>i).filter(i=>ludoPodeMover(e,j,i,d));
function ludoPassar(e){e.seis=0;e.dado=0;e.fase="rolar";proximoVivo(e);evento(e,"vez",{j:e.vez})}
function ludoMover(e,j,i){
  const d=e.dado,q=e.quadrante[j],de=e.pecas[j][i],para=de<0?0:de+d;
  e.pecas[j][i]=para;
  evento(e,"anda",{j,p:i,de,para});
  let extra=d===6;
  const casa=casaDaPista(q,para);
  if(casa>=0&&!LUDO_SEGURAS.has(casa)){
    e.pecas.forEach((lista,k)=>{if(k!==j)lista.forEach((p,x)=>{
      if(casaDaPista(e.quadrante[k],p)===casa){lista[x]=-1;evento(e,"captura",{j,de:k,p:x,casa,era:p});extra=true}
    })});
  }
  if(para===LUDO_FIM){
    evento(e,"chegou",{j,p:i});extra=true;
    if(e.pecas[j].every(p=>p===LUDO_FIM))return encerrar(e,[j]);
  }
  if(extra){e.fase="rolar";e.dado=0;evento(e,"denovo",{j})}else ludoPassar(e);
}
JOGOS.ludo={
  id:"ludo",nome:"Ludo",icone:"🎲",min:2,max:4,
  resumo:"O clássico da família: tire 6 para sair, capture quem cruzar o caminho e leve suas peças ao centro.",
  opcoes:[
    {id:"pecas",nome:"Peças por jogador",valores:[[4,"4 (partida completa)"],[2,"2 (partida rápida)"]],padrao:4},
    {id:"sair",nome:"Sai da base com",valores:[["6","Só com 6"],["1e6","Com 1 ou 6"]],padrao:"6"}
  ],
  novo(e){
    const n=e.jogadores.length;
    e.quadrante=n===2?[0,2]:e.jogadores.map((_,j)=>j);
    e.pecas=e.jogadores.map(()=>Array(e.opcoes.pecas).fill(-1));
    e.seis=0;e.dado=0;e.fase="rolar";e.vez=sortear(e,n);
    evento(e,"vez",{j:e.vez});
  },
  vez:e=>e.vez,
  agir(e,j,a){
    if(a.t==="rolar"){
      if(e.fase!=="rolar")return "Agora é hora de mover uma peça.";
      const d=dado(e);e.dado=d;e.seis=d===6?e.seis+1:0;
      evento(e,"dado",{j,d});
      if(e.seis===3){evento(e,"tresSeis",{j});ludoPassar(e);return null}
      const op=ludoOpcoes(e,j,d);
      if(!op.length){
        evento(e,"parado",{j});
        if(d===6){e.dado=0;evento(e,"denovo",{j})}else ludoPassar(e);
        return null;
      }
      // Uma escolha só (ou peças empilhadas no mesmo lugar): anda sem perguntar.
      if(new Set(op.map(i=>e.pecas[j][i])).size===1){ludoMover(e,j,op[0]);return null}
      e.fase="mover";return null;
    }
    if(a.t==="mover"){
      if(e.fase!=="mover")return "Jogue o dado primeiro.";
      if(!inteiro(a.p)||a.p<0||a.p>=e.pecas[j].length||!ludoPodeMover(e,j,a.p,e.dado))return "Essa peça não pode andar agora.";
      ludoMover(e,j,a.p);return null;
    }
    return "Jogada inválida.";
  },
  robo(e,j){
    if(e.fase==="rolar")return{t:"rolar"};
    const q=e.quadrante[j],d=e.dado;
    const nota=i=>{
      const de=e.pecas[j][i],para=de<0?0:de+d,casa=casaDaPista(q,para),antes=casaDaPista(q,de);
      let v=para*.4;
      if(de<0)v+=34;
      if(para===LUDO_FIM)v+=45;else if(para>50)v+=22;
      const alvo=c=>e.pecas.reduce((s,l,k)=>k===j?s:s+l.filter(p=>p>=0&&casaDaPista(e.quadrante[k],p)===c).length,0);
      const perigo=c=>c<0||LUDO_SEGURAS.has(c)?0:e.pecas.reduce((s,l,k)=>k===j?s:s+l.filter(p=>{const o=casaDaPista(e.quadrante[k],p);return o>=0&&(c-o+52)%52>=1&&(c-o+52)%52<=6}).length,0);
      if(casa>=0&&!LUDO_SEGURAS.has(casa))v+=alvo(casa)*60;
      return v+(LUDO_SEGURAS.has(casa)?9:0)+perigo(antes)*14-perigo(casa)*14;
    };
    return{t:"mover",p:ludoOpcoes(e,j,d).sort((a,b)=>nota(b)-nota(a))[0]};
  },
  publico(e){const{rng,...p}=e;return p},
  segredo:()=>null,
  placar(e){
    return e.jogadores.map((_,j)=>{
      const ok=e.pecas[j].filter(p=>p===LUDO_FIM).length,soma=e.pecas[j].reduce((s,p)=>s+p+1,0);
      return{j,pontos:soma+ok*100,valor:`${ok}/${e.pecas[j].length}`,detalhe:"peças no centro"};
    }).sort((a,b)=>b.pontos-a.pontos);
  },
  texto(ev,e){
    const n=j=>e.jogadores[j].nome;
    switch(ev.t){
      case "dado":return `${n(ev.j)} tirou ${ev.d}.`;
      case "captura":return `💥 ${n(ev.j)} mandou uma peça de ${n(ev.de)} de volta para a base!`;
      case "chegou":return `🏁 ${n(ev.j)} levou uma peça ao centro.`;
      case "tresSeis":return `${n(ev.j)} tirou três 6 seguidos e perdeu a vez.`;
      case "parado":return `${n(ev.j)} não tinha peça para mover.`;
      case "fim":return `🏆 ${ev.ganhadores.map(n).join(" e ")} venceu!`;
    }
    return "";
  }
};
