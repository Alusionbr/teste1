"use strict";
/*
 * Mesa: o aparelho que manda na partida. Guarda os lugares, aplica as jogadas,
 * joga pelos robôs, conta o tempo e grava tudo para sobreviver a um recarregar.
 *
 * Lugar: {id,nome,cor,tipo:"aqui"|"celular"|"robo",device,etiqueta,chave,auto,aberto}
 *   auto    = ausente; o robô joga por ele até a pessoa voltar a mexer
 *   aberto  = a próxima pessoa sem lugar que entrar na sala assume este
 */
const Mesa=(()=>{
  const CHAVE="jogos:mesa",REACOES=["👏","😂","😱","😡","🍀","🔥","🤝","👋"];
  let d=null,robo=0,prazo=0,prazoDe="",reacoes=[];
  const eu={aoMudar(){},aoReagir(){}};
  const jogo=()=>JOGOS[d.jogo];
  const estado=()=>d&&d.partida;
  const gravar=()=>gravarLocal(CHAVE,d);
  function mudou(){gravar();eu.aoMudar()}
  const corLivre=pref=>{const u=new Set(d.assentos.map(a=>a.cor));return pref&&!u.has(pref)&&CORES.some(c=>c.id===pref)?pref:CORES.find(c=>!u.has(c.id)).id};
  const NOMES_ROBO=["Robô Zeca","Robô Dora","Robô Tião","Robô Nina","Robô Beto","Robô Lia"];

  function criar(id){
    d={v:1,jogo:id,opcoes:opcoesDoJogo(JOGOS[id]),limite:0,fase:"preparo",assentos:[],partida:null};
    sentar("aqui",prefs.nome||"Você",prefs.cor);sentar("robo");
    mudou();
  }
  function trocarJogo(id){d.jogo=id;d.opcoes=opcoesDoJogo(JOGOS[id]);while(d.assentos.length>JOGOS[id].max){const i=d.assentos.findLastIndex(a=>a.tipo==="robo");d.assentos.splice(i<0?d.assentos.length-1:i,1)}mudou()}
  function sentar(tipo,nome,cor,extra={}){
    if(d.assentos.length>=jogo().max)return null;
    const usados=new Set(d.assentos.map(a=>a.nome));
    const a={id:uid("l"),nome:String(nome||(tipo==="robo"?NOMES_ROBO.find(n=>!usados.has(n)):`Jogador ${d.assentos.length+1}`)).slice(0,18),cor:corLivre(cor),tipo,...extra};
    d.assentos.push(a);return a;
  }
  function editarLugar(id,campos){
    const a=d.assentos.find(x=>x.id===id);if(!a)return;
    if(campos.nome!==undefined)a.nome=String(campos.nome).trim().slice(0,18)||a.nome;
    if(campos.cor){const o=d.assentos.find(x=>x.cor===campos.cor);if(o)o.cor=a.cor;a.cor=campos.cor}
    mudou();
  }
  function levantar(id){d.assentos=d.assentos.filter(a=>a.id!==id);mudou()}
  function podeComecar(){
    const j=jogo(),n=d.assentos.length;
    return n<j.min?`${j.nome} precisa de pelo menos ${j.min} jogadores.`:"";
  }
  function comecar(){
    const m=podeComecar();if(m)return m;
    d.partida=novaPartida(d.jogo,d.assentos,d.opcoes,crypto.getRandomValues(new Uint32Array(1))[0]);
    d.partida.partida=uid("p");d.fase="jogando";d.assentos.forEach(a=>{a.auto=false;a.aberto=false});prazoDe="";
    mudou();return "";
  }
  function voltarAoPreparo(){d.partida=null;d.fase="preparo";d.assentos.forEach(a=>{a.auto=false;a.aberto=false});mudou()}
  function desfazer(){clearTimeout(robo);d=null;gravar();eu.aoMudar()}

  // Toda jogada passa por aqui, venha da tela, do celular ou do robô.
  function fazer(j,a,n){
    if(!estado())return "Não há partida.";
    const erro=jogar(d.partida,j,a,n);
    if(!erro)mudou();
    return erro;
  }
  const daVez=()=>estado()&&estado().vencedor===null?jogo().vez(estado()):-1;

  /* -------------------------------------------------------- robô e relógio */
  function tique(){
    if(!d||d.fase!=="jogando"||!estado()||estado().vencedor!==null)return;
    const j=daVez(),a=d.assentos[j],chave=j+"/"+estado().rodada+"/"+estado().vez+"/"+(estado().fase==="leilao"||estado().fase==="troca"?estado().n:"");
    if(chave!==prazoDe){prazoDe=chave;prazo=d.limite?Date.now()+d.limite*1000:0;a.vencido=false}
    if(prazo&&Date.now()>prazo&&a.tipo!=="robo"&&!a.vencido){a.vencido=true;eu.aoMudar()}
    // O robô espera a animação acabar: a mesa inteira acompanha a jogada.
    if((a.tipo==="robo"||a.auto||a.vencido)&&!robo&&!Palco.ocupado)robo=setTimeout(()=>{
      robo=0;if(!d||daVez()!==j||Palco.ocupado)return;
      let x;try{x=jogo().robo(estado(),j)}catch(e){console.error(e)}
      const erro=x?fazer(j,x):"sem jogada";
      if(erro){console.error("robô:",erro,x);const f=saida(estado());if(f)fazer(j,f)}
    },(document.hidden?60:650)/prefs.velocidade);
  }
  // Rede de segurança: jogada que sempre destrava a vez, se o robô falhar.
  function saida(e){return{rolar:{t:"rolar"},livre:{t:"fim"},comprar:{t:"naoComprar"},leilao:{t:"desistir"},troca:{t:"recusar"},divida:{t:"falir"},ataque:{t:"passar"},mover:{t:"passar"}}[e.fase]||null}
  setInterval(tique,250);

  /* --------------------------------------------------- pedidos dos celulares */
  const texto=(v,n)=>String(v??"").replace(/[\u0000-\u001f]/g,"").trim().slice(0,n);
  async function receber(c){
    const x=c.dados||{},i=d.assentos.findIndex(a=>a.device===c.device),a=d.assentos[i];
    switch(c.tipo){
      case "entrar":{
        const chave=/^[A-Za-z0-9+/]{43}=$/.test(x.chave||"")?x.chave:"",nome=texto(x.nome,18)||"Convidado",etiqueta=await etiquetaDoAparelho(c.device);
        if(a){if(chave)a.chave=chave;a.auto=false;if(d.fase==="preparo"){a.nome=nome;if(x.cor&&!d.assentos.some(o=>o!==a&&o.cor===x.cor)&&CORES.some(k=>k.id===x.cor))a.cor=x.cor}mudou();return}
        const extra={device:c.device,etiqueta,chave};
        if(d.fase==="preparo"){
          // Mesa cheia: quem chega fica no lugar de um robô.
          if(d.assentos.length>=jogo().max){const r=d.assentos.findLastIndex(o=>o.tipo==="robo");if(r<0)return;d.assentos.splice(r,1)}
          sentar("celular",nome,x.cor,extra);notify(`👋 ${nome} sentou à mesa.`,true);mudou();return;
        }
        const l=d.assentos.find(o=>o.aberto);
        if(l){Object.assign(l,extra,{tipo:"celular",nome,aberto:false,auto:false});d.partida.jogadores[d.assentos.indexOf(l)].nome=nome;notify(`👋 ${nome} assumiu um lugar.`,true);mudou()}
        else notify(`${nome} está assistindo.`,true);
        return;
      }
      case "sair":if(!a)return;if(d.fase==="preparo")d.assentos.splice(i,1);else a.auto=true;notify(`${a.nome} saiu da mesa.`);mudou();return;
      case "acao":if(!a||d.fase!=="jogando"||!inteiro(x.n))return;a.auto=false;a.vencido=false;fazer(i,x.a,x.n);return;
      case "reacao":if(REACOES.includes(x.e))reagir(x.e,a?a.nome:texto(c.nome,18)||"Convidado");return;
    }
  }
  function reagir(e,nome){const r={id:uid("r"),e,nome};reacoes=[...reacoes,r].slice(-6);eu.aoReagir(r);SalaHost.publicarJa()}

  // O que a sala inteira pode ver. Os segredos vão à parte, cifrados (sala-host.js).
  function publico(){
    return{v:1,app:"mesa",jogo:d.jogo,opcoes:d.opcoes,fase:d.fase,limite:d.limite,prazo:prazo?Math.max(0,Math.round((prazo-Date.now())/1000)):0,
      assentos:d.assentos.map(a=>({nome:a.nome,cor:a.cor,tipo:a.tipo,auto:!!a.auto,aberto:!!a.aberto,etiqueta:a.etiqueta||""})),
      partida:d.partida?jogo().publico(d.partida):null,reacoes};
  }
  expor(eu,{
    REACOES,criar,trocarJogo,sentar(t,n){const a=sentar(t,n);mudou();return a},editarLugar,levantar,podeComecar,comecar,voltarAoPreparo,desfazer,fazer,receber,publico,reagir,
    opcao(k,v){d.opcoes=opcoesDoJogo(jogo(),{...d.opcoes,[k]:v});mudou()},
    limite(v){d.limite=v;prazoDe="";mudou()},
    ausente(id,v){const a=d.assentos.find(x=>x.id===id);if(a){a.auto=v;mudou()}},
    abrirLugar(id,v){const a=d.assentos.find(x=>x.id===id);if(a){a.aberto=v;if(v)a.auto=true;mudou()}},
    retomar(){const x=lerLocal(CHAVE);if(!x||x.v!==1||!JOGOS[x.jogo]||!Array.isArray(x.assentos))return false;d=x;return true},
    get dados(){return d},get prazo(){return prazo},daVez
  });
  return eu;
})();
