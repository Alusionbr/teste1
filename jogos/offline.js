"use strict";
/* Registra o service worker e avisa quando há versão nova. Não roda em file://. */
(()=>{
  if(!("serviceWorker" in navigator)||location.protocol==="file:")return;
  const avisar=w=>notify("Nova versão da Mesa de Jogos disponível.",true,{label:"Atualizar",run:()=>w.postMessage("skipWaiting")});
  const ja=!!navigator.serviceWorker.controller;let indo=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(ja&&!indo){indo=true;location.reload()}});
  addEventListener("load",async()=>{
    try{
      const r=await navigator.serviceWorker.register(`./sw.js?v=${APP_VERSION}`,{scope:"./",updateViaCache:"none"});
      if(r.waiting)avisar(r.waiting);
      r.addEventListener("updatefound",()=>{const w=r.installing;if(w)w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)avisar(w)})});
    }catch{}   // sem service worker o jogo funciona; só não abre sem internet
  });
})();
