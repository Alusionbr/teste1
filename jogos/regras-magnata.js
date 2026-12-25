"use strict";
/*
 * Magnata: compre destinos, cobre aluguel, construa e negocie até sobrar um. PURO.
 *
 * Fases: rolar → (comprar | leilao | divida) → livre → próximo.
 * "troca" interrompe qualquer uma delas até a outra pessoa responder, e depois
 * volta para a fase em que estava (e.troca.volta).
 */
const PRISAO=10,SALARIO=200,FIANCA=50,LANCE_MIN=10;
const compravel=c=>c&&(c.x==="terra"||c.x==="transp"||c.x==="serv");
const donoDe=(e,i)=>e.dono[i]===undefined?-1:e.dono[i];
const temGrupo=(e,j,g)=>casasDoGrupo(g).every(i=>donoDe(e,i)===j);
const temObraNoGrupo=(e,g)=>!!g&&casasDoGrupo(g).some(i=>e.nivel[i]>0);
const qtdDoTipo=(e,j,x)=>CASAS_MAGNATA.filter((c,i)=>c.x===x&&donoDe(e,i)===j).length;
const valorHipoteca=c=>c.preco/2;
const custoResgate=c=>Math.round(c.preco*.55);

function aluguel(e,i,soma){
  const c=CASAS_MAGNATA[i],d=donoDe(e,i);
  if(d<0||e.hip[i])return 0;
  if(c.x==="transp")return 25*2**(qtdDoTipo(e,d,"transp")-1);
  if(c.x==="serv")return soma*(qtdDoTipo(e,d,"serv")===2?10:4);
  if(!e.nivel[i])return aluguelNoNivel(c,0)*(temGrupo(e,d,c.g)?2:1);
  return aluguelNoNivel(c,e.nivel[i]);
}
function patrimonio(e,j){
  let v=e.din[j];
  CASAS_MAGNATA.forEach((c,i)=>{if(donoDe(e,i)===j)v+=(e.hip[i]?c.preco/2:c.preco)+(c.g?e.nivel[i]*GRUPOS_MAGNATA[c.g].obra:0)});
  return v;
}
// Quanto dá para levantar vendendo obras e hipotecando tudo.
function levantavel(e,j){
  let v=0;
  CASAS_MAGNATA.forEach((c,i)=>{if(donoDe(e,i)===j&&!e.hip[i])v+=valorHipoteca(c)+(c.g?e.nivel[i]*GRUPOS_MAGNATA[c.g].obra/2:0)});
  return v;
}

/* ------------------------------------------------------ o que cada um pode */
function podeConstruir(e,j,i){
  const c=CASAS_MAGNATA[i];
  if(!c||c.x!=="terra"||donoDe(e,i)!==j)return "Esse terreno não é seu.";
  const g=casasDoGrupo(c.g);
  if(!temGrupo(e,j,c.g))return `Para construir, tenha todo o grupo ${GRUPOS_MAGNATA[c.g].nome}.`;
  if(g.some(k=>e.hip[k]))return "Há terreno hipotecado nesse grupo.";
  if(e.nivel[i]>=5)return "Já tem hotel.";
  if(g.some(k=>e.nivel[k]<e.nivel[i]))return "Construa por igual: complete antes os outros terrenos do grupo.";
  if(e.din[j]<GRUPOS_MAGNATA[c.g].obra)return "Dinheiro insuficiente.";
  return "";
}
function podeVender(e,j,i){
  const c=CASAS_MAGNATA[i];
  if(!c||c.x!=="terra"||donoDe(e,i)!==j||!e.nivel[i])return "Não há obra para vender aí.";
  if(casasDoGrupo(c.g).some(k=>e.nivel[k]>e.nivel[i]))return "Venda por igual: comece pelo terreno com mais obras.";
  return "";
}
function podeHipotecar(e,j,i){
  const c=CASAS_MAGNATA[i];
  if(!compravel(c)||donoDe(e,i)!==j)return "Não é seu.";
  if(e.hip[i])return "Já está hipotecado.";
  if(temObraNoGrupo(e,c.g))return "Venda antes as obras desse grupo.";
  return "";
}
function podeResgatar(e,j,i){
  const c=CASAS_MAGNATA[i];
  if(!compravel(c)||donoDe(e,i)!==j||!e.hip[i])return "Não está hipotecado.";
  return e.din[j]<custoResgate(c)?"Dinheiro insuficiente.":"";
}
const podeNegociar=(e,j,i)=>compravel(CASAS_MAGNATA[i])&&donoDe(e,i)===j&&!temObraNoGrupo(e,CASAS_MAGNATA[i].g);

/* ---------------------------------------------------------------- dinheiro */
// credor: índice do jogador, -1 (banco) ou "todos" (valor por pessoa em `cada`).
function cobrar(e,j,v,credor,motivo,cada=0){
  if(v<=0)return true;
  if(e.din[j]<v){e.divida={v,credor,motivo,cada};e.fase="divida";evento(e,"divida",{j,v,motivo});return false}
  e.din[j]-=v;entregar(e,j,v,credor,cada);
  evento(e,"paga",{j,v,para:credor,motivo});
  return true;
}
function entregar(e,j,v,credor,cada){
  if(credor==="todos")vivos(e).forEach(k=>{if(k!==j)e.din[k]+=cada});
  else if(credor>=0)e.din[credor]+=v;
  else if(e.opcoes.pote==="sim")e.pote+=v;
}
function receber(e,j,v,motivo){e.din[j]+=v;evento(e,"ganha",{j,v,motivo})}

/* --------------------------------------------------------------- movimento */
function prender(e,j){e.pos[j]=PRISAO;e.preso[j]=1;e.dobra=0;e.deNovo=false;evento(e,"preso",{j});e.fase="livre"}
function andar(e,j,passos){
  const de=e.pos[j],para=(de+passos+40)%40;
  e.pos[j]=para;evento(e,"anda",{j,de,para,passos});
  if(passos>0&&para<de)receber(e,j,SALARIO,"passou pela Partida");
}
function chegar(e,j,soma,fator=1){
  const i=e.pos[j],c=CASAS_MAGNATA[i];
  e.fase="livre";
  if(compravel(c)){
    const d=donoDe(e,i);
    if(d<0){e.fase="comprar";return}
    if(d===j||e.hip[i]||e.jogadores[d].fora)return;
    cobrar(e,j,aluguel(e,i,soma)*fator,d,`aluguel de ${c.nome}`);return;
  }
  if(c.x==="taxa")cobrar(e,j,c.valor,-1,c.nome);
  else if(c.x==="vaPreso")prender(e,j);
  else if(c.x==="folga"&&e.opcoes.pote==="sim"&&e.pote>0){const v=e.pote;e.pote=0;receber(e,j,v,"pote do Dia de Folga")}
  else if(c.x==="carta")tirarCarta(e,j,c.b,soma);
}
function tirarCarta(e,j,b,soma){
  if(!e.baralho[b].length)e.baralho[b]=embaralhar(e,CARTAS_MAGNATA[b].map((_,k)=>k).filter(k=>!(CARTAS_MAGNATA[b][k].f==="livre"&&e.livreFora[b])));
  const k=e.baralho[b].pop(),x=CARTAS_MAGNATA[b][k];
  evento(e,"carta",{j,b,txt:x.txt});
  switch(x.f){
    case "ganha":receber(e,j,x.v,"carta");break;
    case "paga":cobrar(e,j,x.v,-1,"carta");break;
    case "cadaPaga":vivos(e).forEach(o=>{if(o!==j){const v=Math.min(x.v,e.din[o]);e.din[o]-=v;e.din[j]+=v}});evento(e,"ganha",{j,v:x.v*(vivos(e).length-1),motivo:"carta"});break;
    case "pagaCada":cobrar(e,j,x.v*(vivos(e).length-1),"todos","carta",x.v);break;
    case "vai":{const p=(x.v-e.pos[j]+40)%40;if(p){andar(e,j,p);chegar(e,j,soma)}break}
    case "anda":andar(e,j,x.v);chegar(e,j,soma);break;
    case "preso":prender(e,j);break;
    case "livre":e.livre[j].push(b);e.livreFora[b]=true;break;
    case "obras":{
      let v=0;CASAS_MAGNATA.forEach((_,i)=>{if(donoDe(e,i)===j&&e.nivel[i])v+=e.nivel[i]===5?x.h:e.nivel[i]*x.v});
      cobrar(e,j,v,-1,"carta");break;
    }
    case "transporte":{let p=1;while(CASAS_MAGNATA[(e.pos[j]+p)%40].x!=="transp")p++;andar(e,j,p);chegar(e,j,soma,2)}
  }
}
function devolverLivre(e,j){const b=e.livre[j].pop();e.livreFora[b]=false}

/* -------------------------------------------------------------- fim da vez */
function magnataPassar(e){
  const antes=e.rodada;proximoVivo(e);e.dobra=0;e.deNovo=false;e.propostas=0;e.fase="rolar";e.dados=null;
  if(e.opcoes.rodadas&&e.rodada>e.opcoes.rodadas&&e.rodada!==antes){
    const p=JOGOS.magnata.placar(e);return encerrar(e,p.filter(x=>x.pontos===p[0].pontos).map(x=>x.j));
  }
  evento(e,"vez",{j:e.vez});
}
function falir(e,j){
  const credor=e.divida?e.divida.credor:-1,herdeiro=typeof credor==="number"&&credor>=0?credor:-1;
  let resto=e.din[j];
  CASAS_MAGNATA.forEach((c,i)=>{
    if(donoDe(e,i)!==j)return;
    if(e.nivel[i]){resto+=e.nivel[i]*GRUPOS_MAGNATA[c.g].obra/2;e.nivel[i]=0}
    if(herdeiro>=0)e.dono[i]=herdeiro;else{e.dono[i]=-1;e.hip[i]=0}
  });
  if(herdeiro>=0){e.din[herdeiro]+=resto;e.livre[herdeiro].push(...e.livre[j].splice(0))}
  else while(e.livre[j].length)devolverLivre(e,j);
  e.din[j]=0;e.divida=null;e.jogadores[j].fora=true;
  evento(e,"faliu",{j,para:herdeiro});
  const v=vivos(e);
  if(v.length===1)return encerrar(e,v);
  magnataPassar(e);
}

/* ------------------------------------------------------------------ leilão */
function abrirLeilao(e,i){
  const ativos=vivos(e);
  e.leilao={c:i,lance:0,lider:-1,ativos,vez:ativos[(ativos.indexOf(e.vez)+1)%ativos.length]};
  e.fase="leilao";evento(e,"leilao",{c:i});
}
function seguirLeilao(e,passou){
  const l=e.leilao,k=l.ativos.indexOf(l.vez),prox=l.ativos[(k+1)%l.ativos.length];
  if(passou)l.ativos=l.ativos.filter(x=>x!==l.vez);
  if(!l.ativos.length||(l.ativos.length===1&&l.lider===l.ativos[0])){
    e.leilao=null;e.fase="livre";
    if(l.lider>=0){e.din[l.lider]-=l.lance;e.dono[l.c]=l.lider;evento(e,"arremate",{j:l.lider,c:l.c,v:l.lance})}
    else evento(e,"semLance",{c:l.c});
    return;
  }
  l.vez=l.ativos.includes(prox)?prox:l.ativos[0];
}

/* ------------------------------------------------------------------- troca */
function lerOferta(e,j,o){
  o=o&&typeof o==="object"?o:{};
  const din=o.din===undefined?0:o.din,casas=Array.isArray(o.casas)?[...new Set(o.casas)]:[],livre=o.livre?1:0;
  if(!inteiro(din)||din<0||din>e.din[j])return null;
  if(!casas.every(i=>inteiro(i)&&podeNegociar(e,j,i)))return null;
  if(livre&&!e.livre[j].length)return null;
  return{din,casas,livre};
}
function passarOferta(e,de,para,o){
  e.din[de]-=o.din;e.din[para]+=o.din;
  o.casas.forEach(i=>{e.dono[i]=para});
  if(o.livre)e.livre[para].push(e.livre[de].pop());
}
// Quanto um conjunto vale para o robô j: fechar grupo vale muito mais que o preço.
function valorParaRobo(e,j,o,ganhando){
  let v=o.din+(o.livre?40:0);
  for(const i of o.casas){
    const c=CASAS_MAGNATA[i];let x=e.hip[i]?c.preco*.5:c.preco;
    if(c.g){
      const outros=casasDoGrupo(c.g).filter(k=>k!==i),meus=outros.filter(k=>donoDe(e,k)===j||(ganhando&&o.casas.includes(k))).length;
      if(meus===outros.length)x*=2.4;else if(meus)x*=1.35;
    }else if(c.x==="transp")x*=1+.2*qtdDoTipo(e,j,"transp");
    v+=x;
  }
  return v;
}

JOGOS.magnata={
  id:"magnata",nome:"Magnata",icone:"🏙️",min:2,max:6,
  resumo:"Compre destinos do Brasil, construa casas e hotéis, negocie com todo mundo e não vá à falência.",
  opcoes:[
    {id:"rodadas",nome:"Duração",valores:[[0,"Até sobrar um"],[15,"15 rodadas (rápida)"],[30,"30 rodadas"]],padrao:0},
    {id:"dinheiro",nome:"Dinheiro inicial",valores:[[1500,"R$ 1.500"],[2000,"R$ 2.000"],[1000,"R$ 1.000 (difícil)"]],padrao:1500},
    {id:"leilao",nome:"Quem não compra",valores:[["sim","Vai a leilão"],["nao","Fica no banco"]],padrao:"sim"},
    {id:"pote",nome:"Dia de Folga",valores:[["nao","Só descansa"],["sim","Leva o pote de multas"]],padrao:"nao"}
  ],
  novo(e){
    const n=e.jogadores.length,z=()=>e.jogadores.map(()=>0);
    e.din=e.jogadores.map(()=>e.opcoes.dinheiro);e.pos=z();e.preso=z();e.livre=e.jogadores.map(()=>[]);
    e.dono=CASAS_MAGNATA.map(()=>-1);e.nivel=CASAS_MAGNATA.map(()=>0);e.hip=CASAS_MAGNATA.map(()=>0);
    e.baralho={surpresa:[],correio:[]};e.livreFora={surpresa:false,correio:false};
    e.pote=0;e.dobra=0;e.deNovo=false;e.dados=null;e.divida=null;e.leilao=null;e.troca=null;e.propostas=0;
    e.vez=sortear(e,n);e.fase="rolar";evento(e,"vez",{j:e.vez});
  },
  vez:e=>e.fase==="leilao"?e.leilao.vez:e.fase==="troca"?e.troca.para:e.vez,
  agir(e,j,a){
    const f=e.fase,c=inteiro(a.c)?CASAS_MAGNATA[a.c]:null;
    if(["construir","vender","hipotecar","resgatar"].includes(a.t)&&!c)return "Escolha um terreno.";
    switch(a.t){
      case "rolar":{
        if(f!=="rolar")return "Agora não é hora de jogar os dados.";
        const x=dado(e),y=dado(e),dobra=x===y;e.dados=[x,y];
        evento(e,"dados",{j,a:x,b:y});
        if(e.preso[j]){
          if(dobra){e.preso[j]=0;evento(e,"solto",{j,como:"tirou dados iguais"})}
          else if(e.preso[j]>=3){
            e.preso[j]=0;
            // Terceira tentativa: paga e anda. Sem dinheiro, resolve a dívida e anda na próxima vez.
            if(!cobrar(e,j,FIANCA,-1,"fiança"))return null;
            evento(e,"solto",{j,como:"pagou a fiança"});
          }else{e.preso[j]++;e.deNovo=false;e.fase="livre";evento(e,"continuaPreso",{j});return null}
          e.deNovo=false;
        }else{
          e.dobra=dobra?e.dobra+1:0;e.deNovo=dobra;
          if(e.dobra===3){evento(e,"tresDobras",{j});prender(e,j);return null}
        }
        andar(e,j,x+y);chegar(e,j,x+y);return null;
      }
      case "fianca":
        if(f!=="rolar"||!e.preso[j])return "Você não está no Xadrez.";
        if(e.din[j]<FIANCA)return "Dinheiro insuficiente.";
        cobrar(e,j,FIANCA,-1,"fiança");e.preso[j]=0;evento(e,"solto",{j,como:"pagou a fiança"});return null;
      case "usarLivre":
        if(f!=="rolar"||!e.preso[j])return "Você não está no Xadrez.";
        if(!e.livre[j].length)return "Você não tem essa carta.";
        devolverLivre(e,j);e.preso[j]=0;evento(e,"solto",{j,como:"usou a carta"});return null;
      case "comprar":{
        if(f!=="comprar")return "Nada para comprar agora.";
        const i=e.pos[j],k=CASAS_MAGNATA[i];
        if(e.din[j]<k.preco)return "Dinheiro insuficiente.";
        e.din[j]-=k.preco;e.dono[i]=j;e.fase="livre";evento(e,"compra",{j,c:i,v:k.preco});return null;
      }
      case "naoComprar":
        if(f!=="comprar")return "Nada para recusar agora.";
        if(e.opcoes.leilao==="sim")abrirLeilao(e,e.pos[j]);else e.fase="livre";
        return null;
      case "lance":{
        if(f!=="leilao")return "Não há leilão agora.";
        if(!inteiro(a.v)||a.v<e.leilao.lance+LANCE_MIN)return `O lance mínimo é ${reais(e.leilao.lance+LANCE_MIN)}.`;
        if(a.v>e.din[j])return "Dinheiro insuficiente.";
        e.leilao.lance=a.v;e.leilao.lider=j;evento(e,"lance",{j,v:a.v});seguirLeilao(e,false);return null;
      }
      case "desistir":
        if(f!=="leilao")return "Não há leilão agora.";
        evento(e,"desiste",{j});seguirLeilao(e,true);return null;
      case "construir":{
        if(f!=="rolar"&&f!=="livre")return "Agora não dá para construir.";
        const m=podeConstruir(e,j,a.c);if(m)return m;
        e.din[j]-=GRUPOS_MAGNATA[c.g].obra;e.nivel[a.c]++;evento(e,"constroi",{j,c:a.c,nivel:e.nivel[a.c]});return null;
      }
      case "vender":{
        if(!["rolar","livre","divida"].includes(f))return "Agora não dá para vender.";
        const m=podeVender(e,j,a.c);if(m)return m;
        e.din[j]+=GRUPOS_MAGNATA[c.g].obra/2;e.nivel[a.c]--;evento(e,"vende",{j,c:a.c,nivel:e.nivel[a.c]});return null;
      }
      case "hipotecar":{
        if(!["rolar","livre","divida"].includes(f))return "Agora não dá para hipotecar.";
        const m=podeHipotecar(e,j,a.c);if(m)return m;
        e.din[j]+=valorHipoteca(c);e.hip[a.c]=1;evento(e,"hipoteca",{j,c:a.c});return null;
      }
      case "resgatar":{
        if(f!=="rolar"&&f!=="livre")return "Agora não dá para resgatar.";
        const m=podeResgatar(e,j,a.c);if(m)return m;
        e.din[j]-=custoResgate(c);e.hip[a.c]=0;evento(e,"resgata",{j,c:a.c});return null;
      }
      case "propor":{
        if(!["rolar","livre","divida"].includes(f))return "Agora não dá para negociar.";
        if(!inteiro(a.para)||a.para===j||!e.jogadores[a.para]||e.jogadores[a.para].fora)return "Escolha com quem negociar.";
        if(e.propostas>=4)return "Limite de 4 propostas por vez.";
        const dou=lerOferta(e,j,a.dou),quero=lerOferta(e,a.para,a.quero);
        if(!dou||!quero)return "Proposta inválida: confira valores e terrenos (grupo com obra não se negocia).";
        if(!dou.din&&!dou.casas.length&&!dou.livre&&!quero.din&&!quero.casas.length&&!quero.livre)return "A proposta está vazia.";
        e.propostas++;e.troca={de:j,para:a.para,dou,quero,volta:f};e.fase="troca";
        evento(e,"propoe",{j,para:a.para});return null;
      }
      case "aceitar":case "recusar":{
        if(f!=="troca")return "Não há proposta.";
        const t=e.troca;e.troca=null;e.fase=t.volta;
        if(a.t==="aceitar"){passarOferta(e,t.de,t.para,t.dou);passarOferta(e,t.para,t.de,t.quero);evento(e,"negocio",{j:t.de,com:t.para,dou:t.dou,quero:t.quero})}
        else evento(e,"recusa",{j:t.para,de:t.de});
        return null;
      }
      case "pagar":{
        if(f!=="divida")return "Você não deve nada.";
        const d=e.divida;if(e.din[j]<d.v)return `Faltam ${reais(d.v-e.din[j])}.`;
        e.divida=null;e.fase="livre";cobrar(e,j,d.v,d.credor,d.motivo,d.cada);return null;
      }
      case "falir":
        if(f!=="divida")return "Você não está em dívida.";
        falir(e,j);return null;
      case "fim":
        if(f!=="livre")return "Termine a jogada antes.";
        if(e.deNovo&&!e.preso[j]){e.deNovo=false;e.fase="rolar";evento(e,"denovo",{j});return null}
        magnataPassar(e);return null;
    }
    return "Jogada inválida.";
  },
  robo(e,j){
    const f=e.fase,meus=CASAS_MAGNATA.map((_,i)=>i).filter(i=>donoDe(e,i)===j),reserva=150+Math.min(250,e.rodada*12);
    if(f==="comprar"){
      const c=CASAS_MAGNATA[e.pos[j]],v=valorParaRobo(e,j,{din:0,casas:[e.pos[j]]},true);
      return e.din[j]>=c.preco&&(e.din[j]-c.preco>=60||v>c.preco*1.3)?{t:"comprar"}:{t:"naoComprar"};
    }
    if(f==="leilao"){
      const l=e.leilao,c=CASAS_MAGNATA[l.c],teto=Math.min(e.din[j]-60,valorParaRobo(e,j,{din:0,casas:[l.c]},true)*.85);
      const passo=Math.max(LANCE_MIN,Math.round(c.preco/100)*10),v=l.lance+(l.lance+passo<=teto?passo:LANCE_MIN);
      return v<=teto?{t:"lance",v}:{t:"desistir"};
    }
    if(f==="troca"){
      const t=e.troca;return valorParaRobo(e,j,t.dou,true)>valorParaRobo(e,j,t.quero,false)*1.12&&e.din[j]-t.quero.din>=0?{t:"aceitar"}:{t:"recusar"};
    }
    if(f==="divida"){
      if(e.din[j]>=e.divida.v)return{t:"pagar"};
      const soltos=meus.filter(i=>!podeHipotecar(e,j,i)).sort((a,b)=>valorParaRobo(e,j,{din:0,casas:[a]},false)-valorParaRobo(e,j,{din:0,casas:[b]},false));
      if(soltos.length)return{t:"hipotecar",c:soltos[0]};
      const obra=meus.filter(i=>!podeVender(e,j,i));
      return obra.length?{t:"vender",c:obra[0]}:{t:"falir"};
    }
    // Obras primeiro onde o aluguel cresce mais, sem ficar sem caixa.
    const obra=meus.filter(i=>!podeConstruir(e,j,i)&&e.din[j]-GRUPOS_MAGNATA[CASAS_MAGNATA[i].g].obra>=reserva)
      .sort((a,b)=>aluguelNoNivel(CASAS_MAGNATA[b],e.nivel[b]+1)/GRUPOS_MAGNATA[CASAS_MAGNATA[b].g].obra-aluguelNoNivel(CASAS_MAGNATA[a],e.nivel[a]+1)/GRUPOS_MAGNATA[CASAS_MAGNATA[a].g].obra);
    if(obra.length&&!(f==="rolar"&&e.preso[j]))return{t:"construir",c:obra[0]};
    if(f==="rolar"){
      if(e.preso[j]&&e.rodada<20){if(e.livre[j].length)return{t:"usarLivre"};if(e.din[j]>reserva+FIANCA)return{t:"fianca"}}
      return{t:"rolar"};
    }
    const volta=meus.filter(i=>!podeResgatar(e,j,i)&&e.din[j]-custoResgate(CASAS_MAGNATA[i])>=reserva*2);
    if(volta.length)return{t:"resgatar",c:volta[0]};
    // De vez em quando propõe comprar o terreno que falta para fechar um grupo.
    if(!e.propostas&&e.rodada>3&&(e.rodada+j)%3===0)for(const g of Object.keys(GRUPOS_MAGNATA)){
      const l=casasDoGrupo(g),falta=l.filter(i=>donoDe(e,i)!==j);
      if(falta.length!==1||donoDe(e,falta[0])<0||!podeNegociar(e,donoDe(e,falta[0]),falta[0]))continue;
      const din=Math.round(CASAS_MAGNATA[falta[0]].preco*1.6/10)*10;
      if(e.din[j]-din>=reserva)return{t:"propor",para:donoDe(e,falta[0]),dou:{din,casas:[]},quero:{din:0,casas:[falta[0]]}};
    }
    return{t:"fim"};
  },
  publico(e){const{rng,baralho,...p}=e;return p},
  segredo:()=>null,
  placar(e){
    return e.jogadores.map((p,j)=>({j,pontos:p.fora?-1:patrimonio(e,j),valor:reais(e.din[j]),detalhe:p.fora?"faliu":`total ${reais(patrimonio(e,j))}`})).sort((a,b)=>b.pontos-a.pontos);
  },
  texto(ev,e){
    const n=j=>e.jogadores[j].nome,c=i=>CASAS_MAGNATA[i].nome;
    switch(ev.t){
      case "dados":return `${n(ev.j)} tirou ${ev.a} + ${ev.b}.`;
      case "compra":return `🏷️ ${n(ev.j)} comprou ${c(ev.c)} por ${reais(ev.v)}.`;
      case "paga":return `💸 ${n(ev.j)} pagou ${reais(ev.v)}${ev.para>=0?` a ${n(ev.para)}`:ev.para==="todos"?" a todos":""} (${ev.motivo}).`;
      case "ganha":return `💰 ${n(ev.j)} recebeu ${reais(ev.v)} (${ev.motivo}).`;
      case "carta":return `${ev.b==="surpresa"?"🎁":"✉️"} ${n(ev.j)}: ${ev.txt}`;
      case "preso":return `🚔 ${n(ev.j)} foi para o Xadrez.`;
      case "solto":return `${n(ev.j)} saiu do Xadrez (${ev.como}).`;
      case "continuaPreso":return `${n(ev.j)} continua no Xadrez.`;
      case "tresDobras":return `${n(ev.j)} tirou três duplas seguidas: excesso de velocidade!`;
      case "leilao":return `🔨 Leilão: ${c(ev.c)}!`;
      case "lance":return `🔨 ${n(ev.j)} ofereceu ${reais(ev.v)}.`;
      case "arremate":return `🔨 ${n(ev.j)} arrematou ${c(ev.c)} por ${reais(ev.v)}.`;
      case "semLance":return `Ninguém quis ${c(ev.c)}.`;
      case "constroi":return `🏗️ ${n(ev.j)} construiu em ${c(ev.c)}: ${NIVEL_NOME[ev.nivel]}.`;
      case "vende":return `${n(ev.j)} vendeu uma obra em ${c(ev.c)}.`;
      case "hipoteca":return `🏦 ${n(ev.j)} hipotecou ${c(ev.c)}.`;
      case "resgata":return `🏦 ${n(ev.j)} resgatou ${c(ev.c)}.`;
      case "propoe":return `🤝 ${n(ev.j)} fez uma proposta a ${n(ev.para)}.`;
      case "negocio":return `🤝 ${n(ev.j)} e ${n(ev.com)} fecharam negócio.`;
      case "recusa":return `${n(ev.j)} recusou a proposta.`;
      case "divida":return `⚠️ ${n(ev.j)} deve ${reais(ev.v)} (${ev.motivo}).`;
      case "faliu":return `📉 ${n(ev.j)} faliu.`;
      case "fim":return `🏆 ${ev.ganhadores.map(n).join(" e ")} venceu!`;
    }
    return "";
  }
};
