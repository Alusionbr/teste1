"use strict";
/*
 * "A festa não para" (1.0.24): cada cenário abre o próprio navegador limpo, então um não
 * depende do outro e todos rodam ao mesmo tempo. YouTube falso; nenhuma rede de verdade.
 *   KARAOKE_URL=http://127.0.0.1:8765/ node karaoke/tests/browser-festa.js
 */
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const BASE=process.env.KARAOKE_URL||"http://127.0.0.1:8765/";
// Vídeo com id começando em CURTO acaba em 1 s; BLOQUEADO recusa com erro 150.
const PLAYER=`<script>
let id=location.pathname.split('/').pop(),state=5,t=0;
const send=(event,info)=>parent.postMessage(JSON.stringify({event,info}),'*');
const dur=()=>id.startsWith('CURTO')?1:180;
const info=()=>{if(id.startsWith('BLOQUEADO'))return send('onError',150);send('infoDelivery',{videoData:{video_id:id},playerState:state,currentTime:t,duration:dur()})};
addEventListener('message',e=>{let m;try{m=JSON.parse(e.data)}catch{return}
 if(m.event==='listening'){send('onReady');info()}
 if(m.func==='playVideo'){state=1;info()}
 if((m.func==='pauseVideo'||m.func==='stopVideo')&&!id.startsWith('BLOQUEADO')){state=2;info()}
 if(m.func==='seekTo'){t=m.args[0];info()}
 if(m.func==='cueVideoById'){id=m.args[0];t=0;state=5;info()}
});setInterval(()=>{if(state===1){t+=.25;if(t>=dur())state=0;info()}},250);
</script>`;
const cenarios=[];
const cenario=(nome,fn)=>cenarios.push({nome,fn});
// Monta a playlist direto nos dados: [título, id do vídeo ou "" (sem vídeo)].
const montar=(page,musicas,extra={})=>page.evaluate(([ms,ex])=>{
  Object.assign(prefs(),{contagem:0,aplausometro:false,avancoAuto:2,...ex});
  const p=criarPlaylist("Festa");
  for(const [title,id] of ms)adicionarItem(p,criarMusica({title,playback:id?{tipo:"youtube",id,titulo:title,duracao:180}:null}).id,"","");
  renderTudo();
},[musicas,extra]);
const titulo=page=>page.evaluate(()=>P.musica&&P.musica.title);
const titulosDaFila=page=>page.evaluate(()=>playlistAtiva().itens.map(i=>acharMusica(i.musicaId).title));

cenario("música sem vídeo não segura a festa: a primeira toca e a seguinte é preparada",async page=>{
  await montar(page,[["Pronta","CURTOAAAA01"],["Sem vídeo",""]]);
  await page.evaluate(()=>{window.resolverPlayback=async()=>({video:{id:"VIDEOBBBB02",titulo:"Achado",duracao:180},alternativas:[]})});
  await page.click("#btnComecar");
  await page.waitForFunction(()=>P.musica.title==="Pronta"&&FonteYouTube.tocando());
  await page.waitForFunction(()=>P.musica.title==="Sem vídeo"&&FonteYouTube.tocando(),null,{timeout:12000});
});
cenario("sem vídeo na vez dela: avisa e pula sozinha",async page=>{
  await montar(page,[["Impossível",""],["Toca","VIDEOAAAA01"]]);
  await page.evaluate(()=>{window.resolverPlayback=async()=>{throw Error("Nenhum vídeo encontrado.")}});
  await page.click("#btnComecar");
  await page.waitForSelector("#palcoErro:not([hidden])");
  assert.match(await page.textContent("#erroTexto"),/Impossível/);
  assert.equal(await page.evaluate(()=>P.fonte.tocando()),false,"não pode cantar muda pelo relógio");
  assert.match(await page.textContent("#erroAvanco"),/em \d+ s/);
  await page.evaluate(()=>{Avanco.resta=1});
  await page.waitForFunction(()=>P.musica.title==="Toca"&&FonteYouTube.tocando());
  assert.equal(await page.isHidden("#erroAvanco"),true);
});
cenario("aplausos seguem sozinhos, mas esperam quando pedem; no fim um pedido retoma a festa",async page=>{
  await montar(page,[["Um","CURTOAAAA01"],["Dois","CURTOBBBB02"]],{avancoAuto:2});
  await page.click("#btnComecar");
  await page.waitForSelector("#notaAvanco:not([hidden])",{timeout:12000});
  await page.waitForFunction(()=>P.musica.title==="Dois");
  await page.waitForSelector("#notaAvanco:not([hidden])",{timeout:12000});
  await page.click("#notaEsperar");await page.waitForTimeout(2600);
  assert.equal(await page.evaluate(()=>P.fase),"nota","Esperar não segurou");
  await page.click("#notaProxima");await page.waitForSelector("#palcoFim:not([hidden])");
  await page.evaluate(()=>SalaHost.aplicar({tipo:"pedir_nova",nome:"Ana",dados:{title:"Três",artist:"",playback:{tipo:"youtube",id:"VIDEOCCCC03",titulo:"Três"}}}));
  await page.waitForFunction(()=>P.musica.title==="Três"&&FonteYouTube.tocando());
  await page.evaluate(()=>{carregarIndice(P.itens.length);SalaHost.aplicar({tipo:"comecar",nome:"Ana",dados:{}})});
  assert.equal(await titulo(page),"Um","Começar no fim deveria recomeçar a playlist");
});
cenario("medir aplausos para a contagem e ela volta depois da nota",async page=>{
  await montar(page,[["Um","VIDEOAAAA01"],["Dois","VIDEOBBBB02"]],{aplausometro:true,avancoAuto:3});
  await page.evaluate(()=>{window.__fim=null;Aplausometro.medir=()=>new Promise(r=>{window.__fim=()=>r({nota:80,estrelas:4,frase:"Boa"})})});
  await page.click("#btnComecar");await page.waitForFunction(()=>FonteYouTube.tocando());
  await page.evaluate(()=>mostrarNota());await page.click("#notaMedir");
  assert.equal(await page.isHidden("#notaAvanco"),true);
  await page.waitForTimeout(3500);
  assert.equal(await page.evaluate(()=>P.fase),"nota","trocou de música no meio da medição");
  await page.evaluate(()=>window.__fim());
  await page.waitForFunction(()=>P.musica.title==="Dois");
});
cenario("vídeo bloqueado pula sozinho; mexer na tela recomeça a contagem; Cantar sozinho espera",async page=>{
  await montar(page,[["Ruim","BLOQUEADO01"],["Boa","VIDEOAAAA01"]]);
  await page.click("#btnComecar");await page.waitForSelector("#erroAvanco:not([hidden])",{timeout:8000});
  await page.evaluate(()=>{Avanco.resta=3});await page.keyboard.press("ArrowDown");
  assert.ok(await page.evaluate(()=>Avanco.resta)>20,"mexer não renovou a contagem");
  await page.evaluate(()=>{Avanco.resta=1});
  await page.waitForFunction(()=>P.musica.title==="Boa"&&FonteYouTube.tocando());
  await page.click("#palcoSair");await page.click("#btnSolo");
  await page.waitForSelector("#palcoErro:not([hidden])",{timeout:8000});
  assert.equal(await page.isHidden("#erroAvanco"),true,"sozinho não pode pular por conta própria");
});
cenario("pedidos se revezam por pessoa; desligado vale a chegada; a música atual não muda",async page=>{
  await montar(page,[["Tela 1","VIDEOAAAA01"],["Tela 2","VIDEOBBBB02"],["Tela 3","VIDEOCCCC03"]]);
  await page.click("#btnComecar");await page.waitForFunction(()=>FonteYouTube.tocando());
  const pedir=(nome,n)=>page.evaluate(([nome,n])=>SalaHost.aplicar({tipo:"pedir_nova",nome,dados:{title:`${nome} ${n}`,playback:{tipo:"youtube",id:"VIDEODDDD04",titulo:"x"}}}),[nome,n]);
  for(const n of [1,2,3])await pedir("Ana",n);
  await pedir("Beto",1);
  assert.deepEqual(await titulosDaFila(page),["Tela 1","Tela 2","Ana 1","Beto 1","Tela 3","Ana 2","Ana 3"]);
  assert.equal(await titulo(page),"Tela 1");
  assert.equal(await page.evaluate(()=>P.itens===playlistAtiva().itens),true,"o palco se soltou da playlist");
  await page.evaluate(()=>{prefs().rodizio=false});await pedir("Beto",2);
  assert.equal((await titulosDaFila(page)).at(-1),"Beto 2");
  // quem pediu não vai no link compartilhado, só na troca de tela
  const [link,troca]=await page.evaluate(()=>[JSON.stringify(pacotePlaylist(playlistAtiva(),true)),JSON.stringify(pacotePlaylist(playlistAtiva(),true,true))]);
  assert.ok(!/"p":"Ana"/.test(link)&&/"p":"Ana"/.test(troca));
});
cenario("a tela só republica o estado quando muda, quando a música pula ou quando chega celular",async page=>{
  await page.evaluate(()=>{window.__pub=[];window.__ap=1;window.salaRpc=async(fn,d)=>{if(fn==="karaoke_host_sync")window.__pub.push(d.p_estado);return{ok:true,aparelhos:window.__ap,comandos:[]}}});
  await montar(page,[["Um","VIDEOAAAA01"]]);
  await page.evaluate(()=>SalaHost.abrir());
  await page.click("#btnComecar");await page.waitForFunction(()=>FonteYouTube.tocando());
  await page.waitForTimeout(4000);
  const n=()=>page.evaluate(()=>({todas:window.__pub.length,cheias:window.__pub.filter(Boolean).length}));
  const a=await n();await page.waitForTimeout(5000);const b=await n();
  assert.ok(b.todas>a.todas,"a sala deixou de consultar");assert.equal(b.cheias,a.cheias,"republicou sem novidade");
  await page.evaluate(()=>P.fonte.buscar(90));await page.waitForTimeout(2200);
  const c=await n();assert.ok(c.cheias>b.cheias,"o pulo na música não chegou aos celulares");
  await page.evaluate(()=>{window.__ap=2});await page.waitForTimeout(3600);
  assert.ok((await n()).cheias>c.cheias,"o celular que chegou não recebeu a posição");
});

(async()=>{
  const browser=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});
  let falhas=0;
  const rodar=async({nome,fn})=>{
    const ctx=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:"block"}),erros=[];
    try{
      await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(/youtube/.test(u.hostname)&&u.pathname.startsWith("/embed/"))return r.fulfill({contentType:"text/html",body:PLAYER});
        return u.hostname==="127.0.0.1"?r.continue():r.abort();
      });
      const page=await ctx.newPage();page.on("pageerror",e=>erros.push(e.message));
      await page.goto(BASE);await page.waitForFunction(()=>K.pronto);
      await fn(page);assert.deepEqual(erros,[]);console.log("  ✓",nome);
    }catch(e){falhas++;console.log("  ✗",nome,"—",String(e.message).split("\n").slice(0,6).join(" | "),erros.join(" / "))}
    finally{await ctx.close()}
  };
  for(let i=0;i<cenarios.length;i+=4)await Promise.all(cenarios.slice(i,i+4).map(rodar));
  await browser.close();
  console.log(falhas?`FALHOU: ${falhas} de ${cenarios.length}.`:`OK — ${cenarios.length} cenários da festa passaram.`);
  process.exitCode=falhas?1:0;
})();
