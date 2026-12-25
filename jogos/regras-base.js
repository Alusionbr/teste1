"use strict";
/*
 * Base comum das regras. PURO: sem DOM, sem rede, sem relógio.
 *
 * Cada jogo se registra em JOGOS[id] com a mesma interface, e o resto do app
 * (mesa, sala, painel, 3D) não sabe qual jogo está rodando:
 *
 *   id, nome, icone, resumo, min, max, opcoes:[{id,nome,valores:[[valor,texto]],padrao}]
 *   novo(e)          preenche o estado recém-criado por novaPartida()
 *   vez(e)           índice de quem precisa agir agora (pode não ser o dono da rodada)
 *   agir(e,j,a)      valida e aplica; devolve uma frase de erro ou null
 *   robo(e,j)        devolve UMA ação válida para o robô
 *   publico(e)       cópia sem nada que alguém não possa ver
 *   segredo(e,j)     o que só o jogador j pode ver (null quando o jogo não tem segredo)
 *   placar(e)        [{j,valor,detalhe,pontos}] do primeiro ao último
 *   texto(ev,e)      frase do evento para o histórico ("" = não mostrar)
 *
 * O estado é JSON puro. Tudo que acontece vira evento em e.ev, com número de ordem
 * (s): é por ele que cada tela sabe o que ainda falta animar.
 */
const JOGOS={};
const CORES=[
  {id:"vermelho",nome:"Vermelho",hex:"#e5383b"},
  {id:"azul",nome:"Azul",hex:"#2f7bff"},
  {id:"verde",nome:"Verde",hex:"#23b26d"},
  {id:"amarelo",nome:"Amarelo",hex:"#ffc21a"},
  {id:"roxo",nome:"Roxo",hex:"#9b51e0"},
  {id:"laranja",nome:"Laranja",hex:"#ff7a1a"}
];
const EVENTOS_GUARDADOS=60;

// Sorteio com semente guardada no estado (mulberry32): a partida é reproduzível nos testes.
function sorteio(e){
  e.rng=(e.rng+0x6D2B79F5)>>>0;
  let t=e.rng;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
  return((t^t>>>14)>>>0)/4294967296;
}
const sortear=(e,n)=>Math.floor(sorteio(e)*n);
const dado=e=>1+sortear(e,6);
function embaralhar(e,lista){for(let i=lista.length-1;i>0;i--){const k=sortear(e,i+1);[lista[i],lista[k]]=[lista[k],lista[i]]}return lista}
function evento(e,t,dados={}){e.es++;e.ev.push({s:e.es,t,...dados});if(e.ev.length>EVENTOS_GUARDADOS)e.ev.splice(0,e.ev.length-EVENTOS_GUARDADOS)}
const inteiro=v=>Number.isInteger(v);
const vivos=e=>e.jogadores.map((p,j)=>p.fora?-1:j).filter(j=>j>=0);
const contarPalavra=(n,um,varios)=>`${n} ${n===1?um:varios}`;

function opcoesDoJogo(jogo,escolhidas={}){
  const o={};
  for(const op of jogo.opcoes){const v=escolhidas&&escolhidas[op.id];o[op.id]=op.valores.some(x=>x[0]===v)?v:op.padrao}
  return o;
}
function novaPartida(id,jogadores,opcoes,semente){
  const jogo=JOGOS[id];
  if(!jogo)throw Error("Jogo desconhecido.");
  if(jogadores.length<jogo.min||jogadores.length>jogo.max)throw Error(`${jogo.nome} é para ${jogo.min} a ${jogo.max} jogadores.`);
  const e={v:1,jogo:id,opcoes:opcoesDoJogo(jogo,opcoes),jogadores:jogadores.map(p=>({nome:String(p.nome).slice(0,18),cor:p.cor,fora:false})),
    vez:0,fase:"",rodada:1,n:1,es:0,ev:[],rng:semente>>>0,vencedor:null};
  jogo.novo(e);
  return e;
}
// Porta única para mexer numa partida. `n` é o número da jogada que a pessoa estava vendo:
// toque duplo ou celular atrasado chega com n velho e é recusado sem estragar nada.
function jogar(e,j,a,n){
  const jogo=JOGOS[e.jogo];
  if(e.vencedor!==null)return "A partida já terminou.";
  if(n!==undefined&&n!==e.n)return "A mesa já mudou. Olhe de novo.";
  if(j!==jogo.vez(e))return "Não é a sua vez.";
  if(!a||typeof a!=="object"||typeof a.t!=="string")return "Jogada inválida.";
  const erro=jogo.agir(e,j,a);
  if(erro)return erro;
  e.n++;
  return null;
}
function encerrar(e,ganhadores){e.vencedor=ganhadores;e.fase="fim";evento(e,"fim",{ganhadores})}
// Próximo jogador que continua na partida. A rodada sobe quando a volta passa pelo primeiro lugar.
function proximoVivo(e){
  const n=e.jogadores.length;let j=e.vez;
  for(let k=0;k<n;k++){j=(j+1)%n;if(j===0)e.rodada++;if(!e.jogadores[j].fora)break}
  e.vez=j;
}
