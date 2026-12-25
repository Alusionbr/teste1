"use strict";
/* Lado de quem abriu a mesa: publica o estado e entrega à Mesa os pedidos que chegam. */
const SalaHost=(()=>{
  const CHAVE="jogos:sala",BATIMENTO=30000;
  let s=null,timer=0,ocupado=false,ultimo="",enviado=0,aparelhos=0,falhas=0;
  const cifras=new Map();   // etiqueta → {txt,chave,x}: só cifra de novo quando o segredo muda
  const eu={aoMudar(){}};
  const gravar=()=>gravarLocal(CHAVE,s);
  async function segredos(){
    const e=Mesa.dados.partida,r={};if(!e)return r;
    for(let j=0;j<Mesa.dados.assentos.length;j++){
      const a=Mesa.dados.assentos[j],x=a.chave&&a.tipo==="celular"?JOGOS[e.jogo].segredo(e,j):null;if(!x)continue;
      const txt=JSON.stringify(x);let c=cifras.get(a.etiqueta);
      if(!c||c.txt!==txt||c.chave!==a.chave){c={txt,chave:a.chave,x:await cifrar(x,a.chave)};cifras.set(a.etiqueta,c)}
      r[a.etiqueta]=c.x;
    }
    return r;
  }
  async function ciclo(){
    if(!s||ocupado||!Mesa.dados)return;ocupado=true;const minha=s;
    try{
      const p={...Mesa.publico(),segredos:await segredos()},{prazo,...sem}=p,txt=JSON.stringify(sem);
      // Republicar custa dados a todos os celulares: só com novidade ou a cada 30 s.
      const enviar=txt!==ultimo||Date.now()-enviado>BATIMENTO;
      const r=await mesaRpc("jogos_host_sync",{p_codigo:s.codigo,p_token:s.token,p_estado:enviar?p:null,p_depois:s.depois||0});
      if(s!==minha)return;
      if(enviar){ultimo=txt;enviado=Date.now()}
      falhas=0;aparelhos=Number(r&&r.aparelhos)||0;
      for(const c of(r&&r.comandos)||[]){s.depois=c.id;try{await Mesa.receber(c)}catch(e){console.error(e)}}
      if(r&&r.comandos&&r.comandos.length){gravar();setTimeout(ciclo,0)}
    }catch(e){
      falhas++;
      if(/token|mesa nao encontrada/.test(e.bruto||"")){notify("A sala foi encerrada. A partida continua neste aparelho.");parar();s=null;gravar()}
      else if(falhas===4)notify("A sala está sem internet. Os outros aparelhos voltam quando a conexão voltar.");
    }finally{ocupado=false;eu.aoMudar()}
  }
  function iniciar(){clearInterval(timer);ultimo="";timer=setInterval(ciclo,1100);ciclo()}
  function parar(){clearInterval(timer);timer=0}
  async function abrir(){
    for(let k=0;k<4;k++){
      const n={codigo:novoCodigoMesa(),token:hexAleatorio(20),depois:0};
      try{await mesaRpc("jogos_mesa_abrir",{p_codigo:n.codigo,p_token:n.token});s=n;gravar();iniciar();eu.aoMudar();return}
      catch(e){if(!/codigo em uso/.test(e.bruto||"")||k===3)throw e}
    }
  }
  async function retomar(){
    const x=lerLocal(CHAVE);if(!x||!CODIGO_MESA.test(x.codigo||"")||!/^[a-f0-9]{32,64}$/.test(x.token||""))return;
    s=x;eu.aoMudar();
    try{await mesaRpc("jogos_mesa_abrir",{p_codigo:s.codigo,p_token:s.token});iniciar()}
    catch(e){if(e.rede)iniciar();else{s=null;gravar()}}
    eu.aoMudar();
  }
  async function fechar(){const x=s;parar();s=null;cifras.clear();gravar();eu.aoMudar();if(x)try{await mesaRpc("jogos_mesa_fechar",{p_codigo:x.codigo,p_token:x.token})}catch{}}
  return expor(eu,{abrir,retomar,fechar,publicarJa(){if(s)setTimeout(ciclo,0)},get codigo(){return s?s.codigo:""},get aparelhos(){return aparelhos},get semRede(){return falhas>=3}});
})();
