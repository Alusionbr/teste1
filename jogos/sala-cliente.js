"use strict";
/* Lado de quem entrou pelo código ou QR: lê o estado e pede jogadas. */
const Cliente=(()=>{
  const CHAVE="jogos:convidado";
  let codigo="",chave="",etiqueta="",versao=-1,estado=null,segredo=null,timer=0,rapidoAte=0,falhas=0,situacao="",recebido=0,vistas=new Set(),primeira=true,ultimaCifra="";
  const eu={aoEstado(){},aoSituacao(){},aoReagir(){}};
  const pedir=(tipo,dados={})=>mesaRpc("jogos_comando",{p_codigo:codigo,p_device:idDoAparelho(),p_nome:prefs.nome,p_tipo:tipo,p_dados:dados});
  function mudarSituacao(s){if(s!==situacao){situacao=s;eu.aoSituacao(s)}}
  async function consultar(){
    clearTimeout(timer);const meu=codigo;if(!meu)return;
    try{
      const r=await mesaRpc("jogos_mesa_ver",{p_codigo:meu,p_device:idDoAparelho(),p_nome:prefs.nome,p_versao:versao});
      if(codigo!==meu)return;falhas=0;
      if(!r||!r.existe){mudarSituacao("fechada")}
      else{
        if(r.estado&&r.estado.app==="mesa"){
          const x=r.estado,c=x.segredos&&x.segredos[etiqueta],t=c?c.d:"";
          if(t!==ultimaCifra){ultimaCifra=t;segredo=c?await decifrar(c,chave).catch(()=>null):null}
          versao=r.versao;estado=x;recebido=Date.now();
          for(const q of x.reacoes||[])if(!vistas.has(q.id)){vistas.add(q.id);if(!primeira)eu.aoReagir(q)}
          primeira=false;eu.aoEstado(x);
        }
        mudarSituacao(r.mesa_viva?"ok":"parada");
      }
    }catch{if(codigo!==meu)return;if(++falhas>=3)mudarSituacao("sem_rede")}
    if(!document.hidden)timer=setTimeout(consultar,Date.now()<rapidoAte?450:situacao==="fechada"?6000:1250);
  }
  async function entrar(cod,{nome,cor}){
    codigo=cod;versao=-1;estado=null;segredo=null;ultimaCifra="";primeira=true;situacao="";
    const g=lerLocal(CHAVE,{});chave=g.codigo===cod&&g.chave?g.chave:novaChave();etiqueta=await etiquetaDoAparelho(idDoAparelho());
    try{await pedir("entrar",{nome,cor,chave})}catch(e){codigo="";throw e}
    gravarLocal(CHAVE,{codigo,chave,em:Date.now()});rapidoAte=Date.now()+6000;consultar();
  }
  // Jogada: a mesa confere de novo; aqui só mandamos com o número do que estávamos vendo.
  async function fazer(a,n){try{await pedir("acao",{a,n});rapidoAte=Date.now()+5000;consultar();return ""}catch(e){return e.message}}
  function sair(avisar=true){if(avisar&&codigo)pedir("sair").catch(()=>{});clearTimeout(timer);codigo="";estado=null;segredo=null;gravarLocal(CHAVE,null)}
  document.addEventListener("visibilitychange",()=>{if(codigo&&!document.hidden)consultar()});
  return expor(eu,{entrar,fazer,sair,reagir:e=>pedir("reacao",{e}).catch(x=>notify(x.message)),
    guardada(){const g=lerLocal(CHAVE);return g&&CODIGO_MESA.test(g.codigo||"")&&Date.now()-g.em<12*36e5?g.codigo:""},
    get codigo(){return codigo},get estado(){return estado},get segredo(){return segredo},get etiqueta(){return etiqueta},get situacao(){return situacao},get recebido(){return recebido}});
})();
