"use strict";
/*
 * Navegar no app sem sair da sala (1.0.25): TV e celular em navegadores separados, com a
 * sala do Supabase simulada em memória. Cada cenário é independente e roda em paralelo.
 *   KARAOKE_URL=http://127.0.0.1:8765/ node karaoke/tests/browser-convidado.js [pasta-das-fotos]
 */
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
const BASE=process.env.KARAOKE_URL||"http://127.0.0.1:8765/",FOTOS=process.argv[2]||"";
function salaFalsa(){
  const salas=new Map();let seq=0;
  return{salas,rpc(fn,b){
    const s=salas.get(b.p_codigo);
    if(fn==="karaoke_sala_abrir"){if(!s)salas.set(b.p_codigo,{token:b.p_token,estado:{},versao:0,comandos:[],aparelhos:new Set()});return[200,{ok:true}]}
    if(fn==="karaoke_host_sync"){if(!s)return[400,{message:"sala nao encontrada"}];if(b.p_estado){s.estado=b.p_estado;s.versao++}return[200,{comandos:s.comandos.filter(c=>c.id>(b.p_depois||0)),aparelhos:s.aparelhos.size}]}
    if(fn==="karaoke_sala_ver"){if(!s)return[200,{existe:false}];s.aparelhos.add(b.p_device);return[200,{existe:true,versao:s.versao,tela_viva:true,estado:s.versao>b.p_versao?s.estado:null}]}
    if(fn==="karaoke_comando"){if(!s)return[400,{message:"sala fechada"}];s.comandos.push({id:++seq,nome:b.p_nome,tipo:b.p_tipo,dados:b.p_dados||{}});return[200,{ok:true}]}
    if(fn==="karaoke_sala_fechar"){salas.delete(b.p_codigo);return[200,null]}
    return[404,{message:"Could not find the function"}];
  }};
}
const cenarios=[];const cenario=(nome,fn)=>cenarios.push({nome,fn});
// TV com duas músicas "por fora" (sem depender do YouTube) e a sala aberta.
async function festa(novaPagina){
  const tv=await novaPagina({width:1280,height:720});
  await tv.evaluate(async()=>{
    Object.assign(prefs(),{contagem:0,aplausometro:false,avancoAuto:0});
    const p=criarPlaylist("Festa da casa");criarCantor({nome:"Tia Rosa",emoji:"🎤"});
    for(const t of ["Primeira da TV","Segunda da TV"])adicionarItem(p,criarMusica({title:t,audioExterno:true,duration:300}).id);
    renderTudo();await SalaHost.abrir();
  });
  return{tv,codigo:await tv.evaluate(()=>SalaHost.sala.codigo)};
}
async function entrar(cel,codigo,nome="Ana"){
  await cel.goto(BASE+"controle.html?sala="+codigo);
  await cel.fill("#ctNome",nome);await cel.click("#ctFormQuem button[type=submit]");
  await cel.waitForFunction(()=>typeof CT!=="undefined"&&CT.estado);
}
async function noApp(cel){
  await cel.click("#ctMeuApp");await cel.waitForFunction(()=>typeof K!=="undefined"&&K.pronto&&typeof CT!=="undefined"&&CT.estado);
}

cenario("barra em todas as abas, comanda a TV e volta ao controle",async({novaPagina})=>{
  const {tv,codigo}=await festa(novaPagina),cel=await novaPagina({width:390,height:844});
  await entrar(cel,codigo);await tv.click("#btnComecar");await tv.waitForFunction(()=>P.fase==="cantando"&&P.fonte.tocando());
  await noApp(cel);
  await cel.waitForFunction(()=>/Primeira da TV/.test(document.querySelector("#bsMusica").textContent));
  for(const a of ["playlist","musicas","familia","ajustes"]){await cel.click(`.abas [data-aba=${a}]`);assert.equal(await cel.isVisible("#barraSala"),true,a)}
  assert.equal(await cel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"a barra estourou a largura do celular");
  await cel.click(".abas [data-aba=playlist]");
  if(FOTOS){await cel.waitForTimeout(400);await cel.screenshot({path:path.join(FOTOS,"convidado.png")})}
  await cel.click("#bsTocar");await tv.waitForFunction(()=>!P.fonte.tocando());
  await cel.waitForFunction(()=>document.querySelector("#bsTocar").textContent==="▶");
  await tv.evaluate(()=>{prefs().permissoes=aplicarNivel(prefs().permissoes,"anfitriao")});
  await cel.waitForFunction(()=>document.querySelector("#bsTocar").disabled&&document.querySelector("#bsProxima").disabled);
  await tv.evaluate(()=>{prefs().permissoes=aplicarNivel(prefs().permissoes,"livre")});
  await cel.waitForFunction(()=>!document.querySelector("#bsProxima").disabled);
  await cel.click("#bsProxima");await tv.waitForFunction(()=>P.indice===1);
  assert.equal(await tv.isHidden("#barraSala"),true,"a própria tela não é convidada");
  await cel.click("#bsAbrir");await cel.waitForFunction(()=>location.pathname.endsWith("controle.html")&&typeof CT!=="undefined"&&CT.estado);
  assert.equal(await cel.isVisible("#ctPainel"),true,"voltou ao controle sem digitar nada");
  if(FOTOS)await cel.screenshot({path:path.join(FOTOS,"controle.png")});
});
cenario("enviar playlist: falha no meio não repete música; cantor de mesmo nome; arquivo vai sem o áudio",async({novaPagina,sala})=>{
  const {tv,codigo}=await festa(novaPagina),cel=await novaPagina({width:390,height:844});
  await entrar(cel,codigo);await noApp(cel);
  await tv.evaluate(()=>{prefs().rodizio=false});
  await cel.evaluate(async()=>{
    const p=criarPlaylist("Minhas"),rosa=criarCantor({nome:"tia rosa",emoji:"🎤"});
    adicionarItem(p,criarMusica({title:"A",playback:{tipo:"youtube",id:"VIDEOAAAA01",titulo:"A"}}).id,rosa.id);
    adicionarItem(p,criarMusica({title:"B",playback:{tipo:"arquivo",id:"a-x",titulo:"b.mp3"}}).id);
    adicionarItem(p,criarMusica({title:"C",synced:"[00:01.00]linha"}).id);
    await salvarEstado();renderTudo();
    const original=salaRpc;let n=0;window.salaRpc=(fn,d,t)=>fn==="karaoke_comando"&&++n===2?Promise.reject(Error("rede")):original(fn,d,t);
  });
  await cel.click("#btnEnviarSala");
  await cel.waitForFunction(()=>/Faltam 2/.test(document.querySelector("#enviarSalaStatus").textContent));
  assert.match(await cel.textContent("#btnEnviarSala"),/as 2 que faltam/);
  await cel.click("#btnEnviarSala");
  await cel.waitForFunction(()=>/^2 músicas enviadas/.test(document.querySelector("#enviarSalaStatus").textContent));
  await tv.waitForFunction(()=>playlistAtiva().itens.length===5);
  const fila=await tv.evaluate(()=>playlistAtiva().itens.slice(2).map(i=>{const m=acharMusica(i.musicaId);return[m.title,nomeCantor(i.cantorA),i.pedidoPor,m.playback?m.playback.tipo:"",!!m.synced]}));
  assert.deepEqual(fila,[["A","🎤 Tia Rosa","Ana","youtube",false],["B","Sem cantor","Ana","",false],["C","Sem cantor","Ana","",true]]);
  // tudo enviado: só manda de novo se a pessoa confirmar
  cel.once("dialog",d=>d.dismiss());await cel.click("#btnEnviarSala");await cel.waitForTimeout(300);
  assert.equal(sala.salas.get(codigo).comandos.filter(c=>c.tipo==="pedir_nova").length,3);
});
cenario("lista grande vai em blocos de 30",async({novaPagina,sala})=>{
  const {codigo}=await festa(novaPagina),cel=await novaPagina({width:390,height:844});
  await entrar(cel,codigo);await noApp(cel);
  await cel.evaluate(()=>{const p=criarPlaylist("Grande");for(let i=0;i<34;i++)adicionarItem(p,criarMusica({title:"M"+i}).id);renderTudo()});
  await cel.click("#btnEnviarSala");
  await cel.waitForFunction(()=>/Faltam 4/.test(document.querySelector("#enviarSalaStatus").textContent));
  assert.equal(sala.salas.get(codigo).comandos.filter(c=>c.tipo==="pedir_nova").length,30);
});
cenario("continua na sala ao recarregar; sair esquece; sala fechada avisa",async({novaPagina})=>{
  const {tv,codigo}=await festa(novaPagina),cel=await novaPagina({width:390,height:844});
  assert.equal(await cel.isHidden("#barraSala"),true,"sem sala não há barra");
  await entrar(cel,codigo);await noApp(cel);
  await cel.reload();await cel.waitForFunction(()=>typeof CT!=="undefined"&&CT.estado);
  assert.equal(await cel.isVisible("#barraSala"),true);
  cel.once("dialog",d=>d.accept());await cel.click("#bsSair");
  await cel.waitForFunction(()=>document.querySelector("#barraSala").hidden);
  await cel.reload();await cel.waitForFunction(()=>typeof K!=="undefined"&&K.pronto);await cel.waitForTimeout(300);
  assert.equal(await cel.isHidden("#barraSala"),true,"voltou para uma sala da qual saiu");
  await cel.goto(BASE+"controle.html?sala="+codigo);await cel.waitForFunction(()=>typeof CT!=="undefined"&&CT.estado);await noApp(cel);
  await tv.evaluate(()=>SalaHost.fechar());
  await cel.waitForFunction(()=>/fechada/.test(document.querySelector("#bsMusica").textContent));
  await cel.click("#bsSair");await cel.waitForFunction(()=>document.querySelector("#barraSala").hidden);
});
cenario("aparelho convidado que vira a tela perde a barra",async({novaPagina})=>{
  const {codigo}=await festa(novaPagina),cel=await novaPagina({width:390,height:844});
  await entrar(cel,codigo);await noApp(cel);
  await cel.evaluate(()=>SalaHost.abrir());
  await cel.waitForFunction(()=>document.querySelector("#barraSala").hidden&&!CT.codigo&&!CT.timer);
});

(async()=>{
  const browser=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});let falhas=0;
  const rodar=async({nome,fn})=>{
    const sala=salaFalsa(),ctxs=[],erros=[];
    const novaPagina=async viewport=>{
      const ctx=await browser.newContext({viewport,serviceWorkers:"block"});ctxs.push(ctx);
      await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.hostname.endsWith("supabase.co")){
          const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*"};
          if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
          const [status,corpo]=sala.rpc(u.pathname.split("/").pop(),JSON.parse(r.request().postData()||"{}"));
          return r.fulfill({status,contentType:"application/json",headers:cors,body:JSON.stringify(corpo)});
        }
        return u.hostname==="127.0.0.1"?r.continue():r.abort();
      });
      const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on("pageerror",e=>erros.push(e.message));
      await page.goto(BASE);await page.waitForFunction(()=>K.pronto);return page;
    };
    try{await fn({novaPagina,sala});assert.deepEqual(erros,[]);console.log("  ✓",nome)}
    catch(e){falhas++;console.log("  ✗",nome,"—",String(e.stack).split("\n").slice(0,9).join(" | "),erros.join(" / "))}
    finally{await Promise.all(ctxs.map(c=>c.close()))}
  };
  for(let i=0;i<cenarios.length;i+=3)await Promise.all(cenarios.slice(i,i+3).map(rodar));
  await browser.close();
  console.log(falhas?`FALHOU: ${falhas} de ${cenarios.length}.`:`OK — ${cenarios.length} cenários de convidado passaram.`);process.exitCode=falhas?1:0;
})();
