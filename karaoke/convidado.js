"use strict";
/*
 * App inteiro dentro da sala: quem entrou pelo celular pode usar as próprias playlists,
 * músicas e ajustes sem sair da festa. A barra fica em todas as abas, com a música atual,
 * ⏯ ⏭ (conforme a permissão) e a volta ao controle. "Enviar para a sala" manda a playlist
 * daqui para a fila da festa.
 *
 * Se este aparelho é a própria tela da festa, nada disto aparece.
 */
const Convidado=(()=>{
  const CHAVE_ENVIO="karaoke:convidado:envio",MAX_ENVIO=30;
  let enviando=false,texto="";
  const ehTela=()=>!!SalaHost.sala;
  const ativo=()=>!!CT.codigo&&!ehTela();

  function entrar(codigo){
    pararConsulta();
    Object.assign(CT,{codigo,eu:lerEu(),versao:-1,estado:null,falhas:0,situacao:""});
    render();if(!document.hidden)iniciarConsulta();
  }
  function sair(){
    pararConsulta();esquecerSalaConvidado();
    try{localStorage.removeItem(CHAVE_ENVIO)}catch{}
    CT.codigo="";CT.estado=null;texto="";render();
  }
  function iniciar(){
    CT.aoEstado=render;CT.aoSituacao=()=>{if(CT.situacao==="fechada")pararConsulta();render()};
    const codigo=lerSalaConvidado();
    if(codigo&&lerEu()&&!ehTela())entrar(codigo);else render();
  }

  /* ------------------------------------------------------------- barra */
  function linha(){
    const e=CT.estado;
    if(CT.situacao==="fechada")return "Esta sala foi fechada.";
    if(!e)return CT.situacao==="sem_conexao"?"Sem conexão com a sala.":"Conectando…";
    if(e.erro)return "⚠️ "+e.erro;
    if(e.agora)return `${e.agora.title}${e.agora.quem?" · "+e.agora.quem:""}`;
    return e.fila.length?`${e.fila.length} música${e.fila.length>1?"s":""} na fila`:"Fila vazia";
  }
  function render(){
    if(CT.codigo&&ehTela()){sair();return}   // este aparelho virou a tela: a barra não faz sentido
    const on=ativo(),e=CT.estado,fechada=CT.situacao==="fechada";
    $("barraSala").hidden=!on;document.body.classList.toggle("naSala",on);
    $("enviarSala").hidden=!on||fechada;
    if(!on)return;
    $("bsSala").textContent=`${{ok:"🟢",tela_parada:"🟠",sem_conexao:"🔴",fechada:"⚫"}[CT.situacao]||"⚪"} Sala ${CT.codigo}${CT.situacao==="tela_parada"?" · a tela não responde":""}`;
    $("bsMusica").textContent=linha();
    const tocavel=!!(e&&e.palco)&&!fechada;
    $("bsTocar").hidden=$("bsProxima").hidden=!tocavel;
    if(tocavel){
      const espera=["vez","nota","fim"].includes(e.fase);
      $("bsTocar").textContent=e.tocando?"⏸":"▶";
      $("bsTocar").dataset.cmd=espera?"comecar":"alternar";
      $("bsTocar").setAttribute("aria-label",espera?"Começar na tela da festa":e.tocando?"Pausar na tela da festa":"Tocar na tela da festa");
      $("bsTocar").disabled=!pode("tocar");
      $("bsProxima").disabled=!pode("pular")&&e.fase!=="nota";
    }
    $("bsAbrir").hidden=fechada;$("bsAbrir").href=linkControle(CT.codigo);
    renderEnvio();
  }

  /* --------------------------------------------- enviar playlist à sala */
  // Itens já aceitos pela sala: tentar de novo (ou acrescentar músicas) manda só o que falta.
  function lerEnviados(playlistId){
    try{const x=JSON.parse(localStorage.getItem(CHAVE_ENVIO)||"null");return x&&x.codigo===CT.codigo&&x.playlistId===playlistId&&Array.isArray(x.itens)?new Set(x.itens):new Set()}catch{return new Set()}
  }
  function gravarEnviados(playlistId,itens){try{localStorage.setItem(CHAVE_ENVIO,JSON.stringify({codigo:CT.codigo,playlistId,itens:[...itens]}))}catch{}}
  function pendentes(p){const ja=lerEnviados(p.id);return p.itens.filter(i=>!ja.has(i.id)&&acharMusica(i.musicaId))}
  function renderEnvio(){
    const p=playlistAtiva(),n=p?p.itens.length:0,faltam=p?pendentes(p).length:0,b=$("btnEnviarSala");
    b.disabled=enviando||!n||!CT.estado||!pode("pedir");
    b.textContent=enviando?"📤 Enviando…":n&&faltam&&faltam<n?`📤 Enviar as ${faltam} que faltam para a sala`:"📤 Enviar esta playlist para a sala";
    $("enviarSalaStatus").textContent=CT.estado&&!pode("pedir")?"O anfitrião não liberou pedidos para você.":texto;
  }
  // O cantor daqui vira o cantor de mesmo nome da festa; sem ele, vale quem está pedindo.
  function cantorNaSala(id){
    const c=acharCantor(id);if(!c)return "";
    const la=(CT.estado&&CT.estado.cantores||[]).find(x=>fold(x.nome)===fold(c.nome));
    return la?la.id:"";
  }
  function montarPedido(i){
    const m=acharMusica(i.musicaId),pb=m.playback&&m.playback.tipo!=="arquivo"?m.playback:null;   // o áudio do aparelho não viaja
    return{title:m.title,artist:m.artist,duration:m.duration,synced:(m.synced||"").slice(0,30000),lyrics:m.synced?"":(m.lyrics||"").slice(0,30000),
      ...(pb?{playback:pb}:{}),cantorId:cantorNaSala(i.cantorA),cantorB:cantorNaSala(i.cantorB)};
  }
  async function enviar(){
    const p=playlistAtiva();if(!p||enviando||!ativo())return;
    let ja=lerEnviados(p.id),lista=pendentes(p);
    if(!lista.length){
      if(!confirm("Esta playlist já foi enviada para a sala. Enviar tudo de novo?"))return;
      ja=new Set();gravarEnviados(p.id,ja);lista=pendentes(p);
    }
    const agora=lista.slice(0,MAX_ENVIO);
    const semVideo=agora.filter(i=>{const m=acharMusica(i.musicaId);return !m.playback||m.playback.tipo==="arquivo"}).length;
    enviando=true;texto="";renderEnvio();
    try{
      const n=await enviarPedidos(agora,montarPedido,(i,k)=>{ja.add(i.id);gravarEnviados(p.id,ja);$("enviarSalaStatus").textContent=`Enviando ${k} de ${agora.length}…`});
      const faltam=lista.length-n;
      texto=`${n} música${n===1?"":"s"} enviada${n===1?"":"s"} para a sala.`+(faltam?` Faltam ${faltam}: toque de novo para enviar só essas.`:"")+(n&&semVideo?` ${semVideo} sem vídeo do YouTube: a tela da festa vai procurar.`:"");
    }finally{enviando=false;render()}
  }

  $("bsTocar").addEventListener("click",e=>comando(e.currentTarget.dataset.cmd||"alternar"));
  $("bsProxima").addEventListener("click",()=>comando("proxima"));
  $("bsSair").addEventListener("click",()=>{if(CT.situacao==="fechada"||confirm("Sair da sala neste aparelho? Suas músicas e playlists continuam aqui."))sair()});
  $("btnEnviarSala").addEventListener("click",enviar);
  return{iniciar,entrar,sair,render,enviar};
})();
