"use strict";
/*
 * Painel de cada jogo: os botões de quem está na vez. Só desenha e traduz toques em
 * jogadas; quem decide se vale são as regras (regras-*.js).
 *
 *   html(c)          c = {e, j, minha, segredo, u}   u = rascunho local desta etapa
 *   destaques(c)     o que acender no tabuleiro (vai para Palco.destacar)
 *   tocou(c,alvo)    toque no tabuleiro → jogada, ou null
 *   clique(c,nome,ds) botão com data-a="nome" → jogada, ou null
 *   mudou(c,nome,v)  campo com data-c="nome"
 *
 * Tudo que se escolhe tocando no tabuleiro também se escolhe por lista: o painel
 * funciona sozinho no celular em modo controle, sem 3D.
 */
const PAINEIS={};
const btn=(a,txt,{cls="",ds={},off=false}={})=>`<button type="button" class="${cls}" data-a="${a}"${Object.entries(ds).map(([k,v])=>` data-${k}="${esc(v)}"`).join("")}${off?" disabled":""}>${txt}</button>`;
const opcaoHtml=(v,txt,sel)=>`<option value="${esc(v)}"${sel?" selected":""}>${esc(txt)}</option>`;
const pastilha=(e,j)=>`<i class="pino" style="--cor:${corHex(e.jogadores[j].cor)}"></i>`;

/* ------------------------------------------------------------------- Ludo */
PAINEIS.ludo={
  html({e,j}){
    if(e.fase==="rolar")return `<h3>Sua vez!</h3>${btn("rolar","🎲 Jogar o dado",{cls:"grande"})}`;
    const nome=p=>p<0?"sair da base":p>50?"na reta final":`casa ${p+1}`;
    return `<h3>Você tirou <b class="tirou">${e.dado}</b>. Qual peça anda?</h3><div class="linha">${ludoOpcoes(e,j,e.dado).map((i,k)=>btn("peca",`Peça ${i+1}<small>${nome(e.pecas[j][i])}</small>`,{ds:{p:i}})).join("")}</div>`;
  },
  destaques:({e,j})=>e.fase==="mover"?{pecas:ludoOpcoes(e,j,e.dado).map(p=>({j,p}))}:{},
  tocou({e,j},a){return e.fase==="mover"&&a.t==="peca"&&a.j===j&&ludoOpcoes(e,j,e.dado).includes(a.p)?{t:"mover",p:a.p}:null},
  clique(_,n,ds){return n==="rolar"?{t:"rolar"}:n==="peca"?{t:"mover",p:+ds.p}:null}
};

/* -------------------------------------------------------------- Conquista */
PAINEIS.conquista=(()=>{
  const tem=(e,i)=>`${TERR[i].nome} (${e.tropas[i]})`;
  const ordem=l=>l.slice().sort((a,b)=>TERR[a].nome.localeCompare(TERR[b].nome));
  const lista=(nome,rot,l,sel,txt)=>`<label class="campo"><span>${rot}</span><select data-c="${nome}">${opcaoHtml("","Toque no mapa ou escolha…",sel===undefined)}${ordem(l).map(i=>opcaoHtml(i,txt(i),i===sel)).join("")}</select></label>`;
  const atacantes=(e,j)=>territoriosDe(e,j).filter(i=>e.tropas[i]>1&&VIZ[i].some(k=>e.donos[k]!==j));
  const inimigos=(e,j,i)=>VIZ[i].filter(k=>e.donos[k]!==j);
  const saidas=(e,j)=>territoriosDe(e,j).filter(i=>podeSair(e,i)>0&&VIZ[i].some(k=>e.donos[k]===j));
  const amigos=(e,j,i)=>VIZ[i].filter(k=>e.donos[k]===j);
  const regua=(min,max,v)=>`<label class="campo regua"><span>Tropas: <b data-valor>${v}</b></span><input type="range" min="${min}" max="${max}" value="${v}" data-c="q"></label>`;
  function mao({e,segredo,u}){
    const c=segredo&&segredo.cartas||[];if(!c.length)return "";
    const sel=u.cartas||[],pode=sel.length===3&&trocaValida(sel.map(i=>c[i])),sug=acharTroca(c);
    return `<div class="mao">${c.map((x,i)=>`<button type="button" class="cartinha${sel.includes(i)?" sel":""}" data-a="carta" data-i="${i}" title="${x.c>=0?esc(TERR[x.c].nome):"Coringa"}"><b>${SIMBOLOS[x.s]}</b><small>${x.c>=0?esc(TERR[x.c].nome):"Coringa"}</small></button>`).join("")}</div>
      ${e.fase==="reforco"?(pode?btn("trocar",`🃏 Trocar por ${e.proximaTroca} tropas`,{cls:"ouro"}):sug?btn("sugerir",`🃏 Você tem uma troca (+${e.proximaTroca})`):""):""}`;
  }
  return{
    html(c){
      const{e,j,u,segredo}=c;let h="";
      if(e.fase==="reforco"){
        const obrig=segredo&&segredo.cartas.length>=5,q=clamp(u.q||e.reforcos,1,e.reforcos);
        h=`<h3>Posicione <b>${e.reforcos}</b> ${e.reforcos===1?"tropa":"tropas"}</h3>`;
        if(obrig)h+=`<p class="dica">Você tem ${segredo.cartas.length} cartas: troque três antes de posicionar.</p>`;
        else h+=`${lista("de","Território",territoriosDe(e,j),u.de,i=>tem(e,i))}${e.reforcos>1?regua(1,e.reforcos,q):""}
          ${btn("por",u.de===undefined?"Escolha um território seu":`🪖 Colocar em ${esc(TERR[u.de].nome)}`,{cls:"grande",off:u.de===undefined})}`;
        if(!e.jaJogou[j])h+=`<p class="dica">Na primeira rodada ninguém ataca, só posiciona.</p>`;
        h+=mao(c);
      }else if(e.fase==="ataque"){
        h=`<h3>Ataque ou encerre</h3>${lista("de","De",atacantes(e,j),u.de,i=>tem(e,i))}`;
        if(u.de!==undefined)h+=lista("para","Contra",inimigos(e,j,u.de),u.para,i=>`${tem(e,i)} de ${e.jogadores[e.donos[i]].nome}`);
        if(u.para!==undefined)h+=`<div class="linha">${btn("atacar",`⚔️ Atacar<small>${Math.min(3,e.tropas[u.de]-1)} dados contra ${Math.min(e.opcoes.defesa,e.tropas[u.para])}</small>`,{cls:"perigo"})}${e.tropas[u.de]>4?btn("ate","💥 Até o fim<small>para com 3 tropas</small>",{cls:"perigo"}):""}</div>`;
        h+=`<div class="linha">${btn("fimAtaque","🚶 Mover tropas")}${btn("passar","✅ Passar a vez")}</div>${mao(c)}`;
      }else if(e.fase==="ocupar"){
        const o=e.ocupar,q=clamp(u.q||o.max,o.min,o.max);
        h=`<h3>🚩 ${esc(TERR[o.para].nome)} é seu!</h3>${regua(o.min,o.max,q)}${btn("ocupar","Levar as tropas",{cls:"grande"})}`;
      }else if(e.fase==="mover"){
        h=`<h3>Mova tropas entre vizinhos seus</h3>${lista("de","De",saidas(e,j),u.de,i=>`${TERR[i].nome} (até ${podeSair(e,i)})`)}`;
        if(u.de!==undefined)h+=lista("para","Para",amigos(e,j,u.de),u.para,i=>tem(e,i));
        if(u.para!==undefined){const m=podeSair(e,u.de);h+=`${m>1?regua(1,m,clamp(u.q||m,1,m)):""}${btn("mover","🚶 Mover")}`}
        h+=btn("passar","✅ Passar a vez",{cls:"grande"});
      }
      return h;
    },
    destaques({e,j,u}){
      const de=u.de;
      if(e.fase==="reforco")return{terr:territoriosDe(e,j),sel:de};
      if(e.fase==="ataque")return de===undefined?{terr:atacantes(e,j)}:{terr:inimigos(e,j,de),sel:de,alvo:u.para};
      if(e.fase==="mover")return de===undefined?{terr:saidas(e,j)}:{terr:amigos(e,j,de),sel:de,alvo:undefined};
      return e.fase==="ocupar"?{sel:e.ocupar.para}:{};
    },
    tocou({e,j,u},a){
      if(a.t!=="terr")return null;const i=a.i;
      if(e.fase==="reforco"){if(e.donos[i]===j)u.de=i}
      else if(e.fase==="ataque"){
        if(e.donos[i]===j){u.de=atacantes(e,j).includes(i)&&u.de!==i?i:undefined;u.para=undefined}
        else if(u.de!==undefined&&VIZ[u.de].includes(i))u.para=i;
      }else if(e.fase==="mover"){
        if(e.donos[i]!==j||u.de===i){u.de=u.para=undefined}
        else if(u.de!==undefined&&VIZ[u.de].includes(i)){u.para=i;u.q=undefined}
        else{u.de=saidas(e,j).includes(i)?i:undefined;u.para=u.q=undefined}
      }
      return null;
    },
    mudou({u},n,v){
      if(n==="q"){u.q=+v;return false}
      u[n]=v===""?undefined:+v;if(n==="de")u.para=u.q=undefined;return true;
    },
    clique({e,u,segredo},n,ds){
      switch(n){
        case "carta":{const i=+ds.i,l=u.cartas||[];u.cartas=l.includes(i)?l.filter(x=>x!==i):[...l,i].slice(-3);return null}
        case "sugerir":u.cartas=acharTroca(segredo.cartas);return null;
        case "trocar":{const c=u.cartas;u.cartas=[];return{t:"trocar",c}}
        case "por":return{t:"por",em:u.de,q:clamp(u.q||e.reforcos,1,e.reforcos)};
        case "atacar":return{t:"atacar",de:u.de,para:u.para};
        case "ate":return{t:"atacar",de:u.de,para:u.para,ate:true};
        case "ocupar":{const o=e.ocupar;return{t:"ocupar",q:clamp(u.q||o.max,o.min,o.max)}}
        case "mover":{const m=podeSair(e,u.de);return{t:"mover",de:u.de,para:u.para,q:clamp(u.q||m,1,m)}}
        case "fimAtaque":case "passar":return{t:n};
      }
      return null;
    },
    // Depois de atacar, a mesma origem e o mesmo alvo continuam escolhidos enquanto valerem.
    limpar({e,j,u}){
      if(u.de!==undefined&&(e.donos[u.de]!==j||(e.fase==="ataque"&&e.tropas[u.de]<2)||(e.fase==="mover"&&!podeSair(e,u.de))))u.de=undefined;
      if(u.de===undefined||(e.fase==="ataque"&&u.para!==undefined&&e.donos[u.para]===j))u.para=undefined;
      if(e.fase!=="ataque"){u.para=e.fase==="mover"?u.para:undefined;u.q=undefined}
    }
  };
})();

/* ---------------------------------------------------------------- Magnata */
function fichaCasa(e,i){
  const c=CASAS_MAGNATA[i],d=donoDe(e,i);
  if(!compravel(c))return `<div class="ficha"><h3>${c.icone} ${esc(c.nome)}</h3><p>${{saida:"Receba R$ 200 sempre que passar ou parar aqui.",prisao:"Só visitando, a menos que tenham prendido você.",folga:e.opcoes.pote==="sim"?`Quem parar aqui leva o pote: ${reais(e.pote)}.`:"Descanse. Nada acontece.",vaPreso:"Quem para aqui vai direto para o Xadrez.",carta:"Tire uma carta.",taxa:`Pague ${reais(c.valor||0)}.`}[c.x]}</p></div>`;
  const tab=c.x==="terra"?`<table>${FATOR_ALUGUEL.map((_,n)=>`<tr${e.nivel[i]===n&&d>=0?' class="agora"':""}><td>${n?NIVEL_NOME[n]:"Só o terreno"}</td><td>${reais(aluguelNoNivel(c,n))}</td></tr>`).join("")}</table><p class="dica">Com o grupo todo, o terreno vazio cobra o dobro. Cada obra custa ${reais(GRUPOS_MAGNATA[c.g].obra)}.</p>`:
    c.x==="transp"?`<table>${[1,2,3,4].map(n=>`<tr><td>${contarPalavra(n,"transporte","transportes")}</td><td>${reais(25*2**(n-1))}</td></tr>`).join("")}</table>`:`<p>O aluguel é a soma dos dados × 4, ou × 10 para quem tem os dois serviços.</p>`;
  return `<div class="ficha"><h3 style="--grupo:${c.g?GRUPOS_MAGNATA[c.g].cor:"#39424f"}">${c.icone||""} ${esc(c.nome)}<small>${c.g?GRUPOS_MAGNATA[c.g].nome:c.x==="transp"?"Transporte":"Serviço"}</small></h3>
    <p><b>${reais(c.preco)}</b> · ${d<0?"à venda":`${pastilha(e,d)} ${esc(e.jogadores[d].nome)}${e.hip[i]?" · hipotecado":""}`}</p>${tab}</div>`;
}
PAINEIS.magnata=(()=>{
  const nome=i=>CASAS_MAGNATA[i].nome,cor=i=>CASAS_MAGNATA[i].g?GRUPOS_MAGNATA[CASAS_MAGNATA[i].g].cor:"#6b7686";
  const meus=(e,j)=>CASAS_MAGNATA.map((_,i)=>i).filter(i=>donoDe(e,i)===j);
  const oferta=(e,o)=>{const l=[];if(o.din)l.push(reais(o.din));o.casas.forEach(i=>l.push(`<span class="terra" style="--grupo:${cor(i)}">${esc(nome(i))}${e.hip[i]?" (hip.)":""}</span>`));if(o.livre)l.push("carta para sair do Xadrez");return l.join(" + ")||"nada"};
  // Lista dos terrenos com o que dá para fazer em cada um.
  function terrenos({e,j}){
    const l=meus(e,j);if(!l.length)return `<p class="dica">Você ainda não tem terrenos.</p>`;
    return `<ul class="terrenos">${l.map(i=>{
      const c=CASAS_MAGNATA[i],a=[];
      if(!podeConstruir(e,j,i)&&e.fase!=="divida")a.push(btn("construir",`🏗️ ${reais(GRUPOS_MAGNATA[c.g].obra)}`,{ds:{i}}));
      if(!podeVender(e,j,i))a.push(btn("vender",`Vender obra +${reais(GRUPOS_MAGNATA[c.g].obra/2)}`,{ds:{i}}));
      if(!podeHipotecar(e,j,i))a.push(btn("hipotecar",`Hipotecar +${reais(valorHipoteca(c))}`,{ds:{i}}));
      if(!podeResgatar(e,j,i)&&e.fase!=="divida")a.push(btn("resgatar",`Resgatar ${reais(custoResgate(c))}`,{ds:{i}}));
      return `<li><button type="button" class="terra" style="--grupo:${cor(i)}" data-a="ver" data-i="${i}">${esc(c.nome)}</button><span>${e.hip[i]?"🏦":e.nivel[i]===5?"🏨":"🏠".repeat(e.nivel[i])}</span><div>${a.join("")}</div></li>`}).join("")}</ul>`;
  }
  function negociar({e,j,u}){
    const t=u.troca,outros=vivos(e).filter(k=>k!==j);if(t.para===undefined||!outros.includes(t.para))t.para=outros[0];
    const lado=(k,q,rot)=>{
      const l=meus(e,k).filter(i=>podeNegociar(e,k,i));
      return `<fieldset><legend>${rot}</legend><label class="campo"><span>Dinheiro (tem ${reais(e.din[k])})</span><input type="number" inputmode="numeric" min="0" max="${e.din[k]}" step="10" value="${t[q].din||""}" placeholder="0" data-c="din-${q}"></label>
        <div class="escolhas">${l.map(i=>btn("marcar",esc(nome(i)),{cls:"terra"+(t[q].casas.includes(i)?" sel":""),ds:{q,i}}).replace("<button",`<button style="--grupo:${cor(i)}"`)).join("")||"<small>Nenhum terreno negociável.</small>"}${e.livre[k].length?btn("marcarLivre","🔓 Carta do Xadrez",{cls:t[q].livre?"sel":"",ds:{q}}):""}</div></fieldset>`;
    };
    return `<h3>🤝 Negociar</h3><label class="campo"><span>Com</span><select data-c="com">${outros.map(k=>opcaoHtml(k,e.jogadores[k].nome,k===t.para)).join("")}</select></label>
      ${lado(j,"dou","Eu dou")}${lado(t.para,"quero","Eu quero")}<div class="linha">${btn("propor","Enviar proposta",{cls:"ouro"})}${btn("fecharAba","Cancelar")}</div>`;
  }
  const extras=({e,j,u})=>`<div class="linha">${btn("aba",`🏘️ Meus terrenos (${meus(e,j).length})`,{ds:{v:"terrenos"},cls:u.aba==="terrenos"?"sel":""})}${vivos(e).length>1&&e.propostas<4?btn("aba","🤝 Negociar",{ds:{v:"troca"}}):""}</div>`;
  return{
    html(c){
      const{e,j,u}=c;
      if(u.aba==="troca"&&["rolar","livre","divida"].includes(e.fase))return negociar(c);
      const aba=u.aba==="terrenos"?terrenos(c):"";
      switch(e.fase){
        case "rolar":{
          if(!e.preso[j])return `<h3>Sua vez!</h3>${btn("rolar","🎲 Jogar os dados",{cls:"grande"})}${extras(c)}${aba}`;
          return `<h3>🚔 Você está no Xadrez</h3><p class="dica">Tentativa ${e.preso[j]} de 3: tire dois dados iguais, ou saia agora.</p>${btn("rolar","🎲 Tentar a dupla",{cls:"grande"})}<div class="linha">${btn("fianca",`Pagar ${reais(FIANCA)}`,{off:e.din[j]<FIANCA})}${e.livre[j].length?btn("usarLivre","🔓 Usar a carta"):""}</div>${extras(c)}${aba}`;
        }
        case "comprar":{
          const i=e.pos[j],k=CASAS_MAGNATA[i];
          return `<h3>${k.icone||"📍"} ${esc(k.nome)} está à venda</h3><div class="linha">${btn("comprar",`Comprar por ${reais(k.preco)}`,{cls:"ouro grande",off:e.din[j]<k.preco})}${btn("naoComprar",e.opcoes.leilao==="sim"?"🔨 Mandar a leilão":"Não quero")}</div>${e.din[j]<k.preco?`<p class="dica">Você tem ${reais(e.din[j])}.</p>`:""}${fichaCasa(e,i)}`;
        }
        case "leilao":{
          const l=e.leilao,b=l.lance;
          return `<h3>🔨 Leilão: ${esc(nome(l.c))}</h3><p>Preço de tabela ${reais(CASAS_MAGNATA[l.c].preco)}. ${l.lider>=0?`Maior lance: <b>${reais(b)}</b>, de ${esc(e.jogadores[l.lider].nome)}.`:"Ninguém deu lance ainda."}</p>
            <div class="linha">${[10,50,100].map(x=>btn("lance",`${reais(b+x)}`,{cls:"ouro",ds:{v:b+x},off:e.din[j]<b+x})).join("")}${btn("desistir","Desistir")}</div><p class="dica">Você tem ${reais(e.din[j])}.</p>`;
        }
        case "troca":{
          const t=e.troca;
          return `<h3>🤝 Proposta de ${esc(e.jogadores[t.de].nome)}</h3><p>Você recebe: <b>${oferta(e,t.dou)}</b></p><p>Você entrega: <b>${oferta(e,t.quero)}</b></p><div class="linha">${btn("aceitar","✅ Aceitar",{cls:"ouro"})}${btn("recusar","Recusar",{cls:"perigo"})}</div>`;
        }
        case "divida":{
          const d=e.divida,falta=d.v-e.din[j],max=e.din[j]+levantavel(e,j);
          return `<h3>⚠️ Você deve ${reais(d.v)}</h3><p>${esc(d.motivo)}. ${falta>0?`Faltam <b>${reais(falta)}</b>: venda obras, hipoteque ou negocie.`:"Você já consegue pagar."}</p>
            ${btn("pagar",`Pagar ${reais(d.v)}`,{cls:"grande ouro",off:falta>0})}${terrenos(c)}<div class="linha">${e.propostas<4&&meus(e,j).length?btn("aba","🤝 Negociar",{ds:{v:"troca"}}):""}${falta>0?btn("falir",u.falir?"Toque de novo para falir":"📉 Declarar falência",{cls:"perigo"}):""}</div>${max<d.v?`<p class="dica">Vendendo tudo você chega a ${reais(max)}.</p>`:""}`;
        }
        case "livre":return `<h3>${e.deNovo?"Dados iguais: jogue de novo!":"Tudo certo por aqui"}</h3>${btn("fim",e.deNovo?"🎲 Continuar":"✅ Passar a vez",{cls:"grande"})}${extras(c)}${aba}`;
      }
      return "";
    },
    destaques:({e,j,u})=>u.aba==="terrenos"?{casas:meus(e,j)}:e.fase==="comprar"?{casas:[e.pos[j]]}:e.fase==="leilao"?{casas:[e.leilao.c]}:e.fase==="troca"?{casas:[...e.troca.dou.casas,...e.troca.quero.casas]}:{},
    tocou:()=>null,
    mudou({e,u},n,v){
      if(n==="com"){u.troca.para=+v;u.troca.quero={din:0,casas:[],livre:0};return true}
      if(n==="din-dou"||n==="din-quero"){u.troca[n.slice(4)].din=Math.max(0,Math.floor(+v||0));return false}
      return false;
    },
    clique({e,u},n,ds){
      switch(n){
        case "aba":u.aba=u.aba===ds.v?"":ds.v;if(ds.v==="troca")u.troca={dou:{din:0,casas:[],livre:0},quero:{din:0,casas:[],livre:0}};return null;
        case "fecharAba":u.aba="";return null;
        case "marcar":{const l=u.troca[ds.q].casas,i=+ds.i,k=l.indexOf(i);k<0?l.push(i):l.splice(k,1);return null}
        case "marcarLivre":u.troca[ds.q].livre^=1;return null;
        case "propor":{const t=u.troca;u.aba="";return{t:"propor",para:t.para,dou:t.dou,quero:t.quero}}
        case "falir":if(!u.falir){u.falir=true;return null}return{t:"falir"};
        case "lance":return{t:"lance",v:+ds.v};
        case "construir":case "vender":case "hipotecar":case "resgatar":return{t:n,c:+ds.i};
        case "rolar":case "fianca":case "usarLivre":case "comprar":case "naoComprar":case "desistir":case "aceitar":case "recusar":case "pagar":case "fim":return{t:n};
      }
      return null;
    },
    limpar({u}){u.falir=false;if(u.aba==="troca")u.aba=""}
  };
})();

/* ------------------------------------------------------------ como se joga */
const COMO_JOGAR={
  ludo:["Tire 6 para tirar uma peça da base. Tirou 6, joga de novo; três seguidos, perde a vez.","Parou em cima de um adversário? Ele volta para a base e você joga de novo.","Nas casas com estrela e nas saídas coloridas ninguém é capturado.","Dê a volta no tabuleiro, suba a reta da sua cor e chegue ao centro com o número exato.","Vence quem levar todas as peças ao centro."],
  conquista:["Cada vez tem três etapas: posicionar o reforço, atacar e mover tropas.","Reforço: metade dos seus territórios (mínimo 3), mais o bônus de cada continente inteiro.","Ataque um vizinho com 2 tropas ou mais. São até 3 dados; compara maior com maior, e empate é da defesa.","Conquistou algo na vez? Ganha uma carta. Três iguais ou três diferentes viram tropas, cada vez mais.","Ao mover, tropa que acabou de chegar não anda de novo.","Pontinhos no mar ligam territórios vizinhos. Alasca e Extremo Oriente também são vizinhos.","Vence quem cumprir o objetivo secreto primeiro."],
  magnata:["Jogue os dados e ande. Parou num destino sem dono? Compre, ou ele vai a leilão.","Parou no destino dos outros? Pague o aluguel.","Com o grupo de cor completo você constrói casas, sempre por igual, até o hotel.","Dados iguais jogam de novo; três vezes seguidas, Xadrez.","Precisa de dinheiro? Venda obras, hipoteque ou negocie com os outros.","Cada volta completa rende R$ 200.","Vence quem sobrar, ou quem tiver o maior patrimônio se a partida tiver limite de rodadas."]
};
