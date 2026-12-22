"use strict";
/*
 * Editar com a música tocando, "a seguir" e QR da sala (1.0.26). Cenários independentes, em
 * paralelo, com YouTube e sala simulados.
 *   KARAOKE_URL=http://127.0.0.1:8765/ node karaoke/tests/browser-edicao.js [pasta-das-fotos]
 */
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
const BASE=process.env.KARAOKE_URL||"http://127.0.0.1:8765/",FOTOS=process.argv[2]||"";
const PLAYER=`<body style="background:#246"><script>
let id=location.pathname.split('/').pop(),state=5,t=0;
const send=(event,info)=>parent.postMessage(JSON.stringify({event,info}),'*');
const info=()=>{if(id.startsWith('BLOQUEADO'))return send('onError',150);send('infoDelivery',{videoData:{video_id:id},playerState:state,currentTime:t,duration:180})};
addEventListener('message',e=>{let m;try{m=JSON.parse(e.data)}catch{return}
 if(m.event==='listening'){send('onReady');info()}
 if(m.func==='playVideo'){state=1;info()}
 if((m.func==='pauseVideo'||m.func==='stopVideo')&&!id.startsWith('BLOQUEADO')){state=2;info()}
 if(m.func==='seekTo'){t=m.args[0];info()}
 if(m.func==='cueVideoById'){id=m.args[0];t=0;state=5;info()}
});setInterval(()=>{if(state===1){t+=.25;info()}},250);
</script>`;
const LRC="[00:01.00]primeiro verso\n[00:05.00]segundo verso";
const cenarios=[];const cenario=(nome,fn)=>cenarios.push({nome,fn});
async function festa(page,ids=["VIDEOAAAA01","VIDEOBBBB02"]){
  await page.evaluate(([ids,lrc])=>{
    Object.assign(prefs(),{contagem:0,aplausometro:false,avancoAuto:0,fundo:"escuro",fundoV12:true});
    const p=criarPlaylist("Festa"),ana=criarCantor({nome:"Ana",emoji:"👧"});
    ids.forEach((id,i)=>adicionarItem(p,criarMusica({title:"Música "+(i+1),artist:"Alguém",synced:lrc,duration:180,playback:{tipo:"youtube",id,titulo:"v"+i,duracao:180}}).id,i?ana.id:""));
    renderTudo();
  },[ids,LRC]);
  await page.click("#btnComecar");
}
const tocando=page=>page.waitForFunction(()=>P.fase==="cantando"&&P.fonte===FonteYouTube&&FonteYouTube.tocando()&&FonteYouTube.tempo()>.3);
const marcarFrame=page=>page.evaluate(()=>{window.__f=document.querySelector("#ytBox iframe");window.__t=FonteYouTube.tempo()});
const seguiuTocando=page=>page.evaluate(()=>document.querySelector("#ytBox iframe")===window.__f&&FonteYouTube.tocando()&&FonteYouTube.tempo()>=window.__t);
const pedir=(page,dados,nome="Beto")=>page.evaluate(([dados,nome])=>SalaHost.aplicar({tipo:"pedir",nome,dados}),[dados,nome]);

cenario("na TV: título, letra e ajuste entram na hora e o vídeo não para",async page=>{
  await festa(page);await tocando(page);await marcarFrame(page);
  await page.click("#palcoEditar");await page.waitForSelector("#dlgMusica[open]");
  assert.equal(await page.isVisible("#mApagar"),false,"apagar não pode aparecer no meio da festa");
  await page.fill("#mTitulo","Título certo");await page.fill("#mLetra","[00:00.10]verso corrigido");
  await page.keyboard.press("Tab");await page.click("#mSalvar");
  await page.waitForFunction(()=>/Título certo/.test(document.querySelector("#palcoTitulo").textContent)&&/verso corrigido/.test(document.querySelector("#linhaAtual").textContent));
  assert.equal(await seguiuTocando(page),true,"o vídeo parou ou foi recriado");
});
cenario("playback novo: vale na próxima vez ou em Aplicar agora",async page=>{
  await festa(page);await tocando(page);await marcarFrame(page);
  const trocar=id=>page.evaluate(async id=>{abrirEditor(P.musica.id);await definirPlaybackEditor({tipo:"youtube",id,titulo:"novo",duracao:180});document.querySelector("#dlgMusica").close()},id);
  await trocar("VIDEOCCCC03");
  await page.waitForSelector("#aviso button:has-text('Aplicar agora')");
  assert.equal(await seguiuTocando(page),true);
  assert.equal(await page.evaluate(()=>P.musica.playback.id),"VIDEOAAAA01","o que toca não pode mudar sozinho");
  await page.evaluate(()=>ajustarOffset(.25));
  assert.equal(await page.evaluate(()=>P.musica.playback.id+" "+acharMusica(P.musica.id).playback.id),"VIDEOAAAA01 VIDEOCCCC03","ajustar a letra perdeu um dos playbacks");
  await trocar("VIDEODDDD04");await page.click("#aviso button:has-text('Aplicar agora')");
  await page.waitForFunction(()=>P.musica.playback.id==="VIDEODDDD04"&&FonteYouTube.tocando());
  assert.equal(await page.evaluate(()=>document.querySelector("#ytBox iframe")===window.__f),true,"é sempre o mesmo iframe");
});
cenario("vídeo com erro: Trocar playback abre por cima e a música volta sozinha",async page=>{
  await festa(page,["BLOQUEADO01","VIDEOBBBB02"]);
  await page.waitForSelector("#palcoErro:not([hidden])");await page.click("#erroOutro");
  await page.waitForSelector("#dlgMusica[open]");
  assert.equal(await page.evaluate(()=>P.aberto),true,"trocar o vídeo fechou a festa");
  await page.evaluate(()=>definirPlaybackEditor({tipo:"youtube",id:"VIDEOCCCC03",titulo:"bom",duracao:180}));
  await page.click("#dlgMusica .dlgCabeca button");
  await page.waitForFunction(()=>P.musica.playback.id==="VIDEOCCCC03"&&FonteYouTube.tocando()&&document.querySelector("#palcoErro").hidden);
  assert.equal(await page.evaluate(()=>P.indice),0);
});
cenario("pelo celular: sem permissão não muda; com permissão entra na hora e dá para desfazer",async page=>{
  await festa(page);await tocando(page);await marcarFrame(page);
  const id=await page.evaluate(()=>P.musica.id);
  await pedir(page,{modo:"editar",musicaId:id,title:"Invadido"});
  assert.equal(await page.evaluate(()=>P.musica.title),"Música 1","editou sem permissão");
  await page.evaluate(()=>{prefs().permissoes=definirAcao(prefs().permissoes,"editar","todos")});
  await pedir(page,{modo:"editar",musicaId:id,title:"Nome novo",artist:"Alguém",letraDe:"video",offset:1.5});
  assert.deepEqual(await page.evaluate(()=>[P.musica.title,P.musica.letraDe,P.musica.offset,document.querySelector("#palco").dataset.fundo]),["Nome novo","video",1.5,"tela"]);
  assert.match(await page.textContent("#aviso"),/Beto mudou título, letra no palco, ajuste da letra/);
  await page.click("#aviso button:has-text('Desfazer')");
  assert.deepEqual(await page.evaluate(()=>[P.musica.title,P.musica.letraDe,P.musica.offset]),["Música 1","",0]);
  assert.equal(await seguiuTocando(page),true);
  assert.equal(await pedir(page,{modo:"editar",musicaId:id,title:"  ",offset:"x",letraDe:"nada",artist:"Alguém"}),false,"lixo não pode mudar a música");
});
cenario("celular: editar só aparece para quem pode e manda o comando certo",async page=>{
  await page.goto(BASE+"controle.html");await page.waitForFunction(()=>typeof CT!=="undefined"&&typeof mostrar==="function");
  await page.evaluate(()=>{
    window.__env=[];window.salaRpc=async(fn,d)=>{window.__env.push(d);return{ok:true}};
    CT.codigo="ABC234";CT.eu={nome:"Beto"};
    CT.estado={palco:"festa",fase:"cantando",indice:0,fila:[],cantores:[],musicas:[{id:"m1",title:"Errado",artist:"X",letra:2,pb:"youtube",of:.5}],agora:{musicaId:"m1",title:"Errado",artist:"X",offset:.5,donos:[],fonte:"youtube"},permissoes:aplicarNivel(null,"cantor")};
    mostrar("ctPainel");render();
  });
  assert.equal(await page.isHidden("#ctEditarAgora"),true);
  await page.evaluate(()=>{CT.estado.permissoes=aplicarNivel(null,"livre");render()});
  await page.click("#ctEditarAgora");assert.equal(await page.inputValue("#ctEdOffset"),"0.5");
  await page.fill("#ctEdTitulo","Certo");
  if(FOTOS){await page.waitForTimeout(300);await page.screenshot({path:path.join(FOTOS,"celular-editar.png")})}
  await page.click("#ctPnFormEditar button[type=submit]");await page.waitForFunction(()=>window.__env.length===1);
  assert.deepEqual(await page.evaluate(()=>window.__env[0].p_dados),{modo:"editar",musicaId:"m1",title:"Certo",artist:"X",letraDe:"",offset:.5});
});
cenario("a seguir aparece só no fim; QR da sala nas telas de espera",async page=>{
  await page.evaluate(()=>{window.salaRpc=async()=>({ok:true,aparelhos:0,comandos:[]});return SalaHost.abrir()});
  await festa(page);await tocando(page);
  assert.equal(await page.isHidden("#palcoSeguir"),true);assert.equal(await page.isHidden("#palcoQR"),true,"QR não pode cobrir a música");
  await page.evaluate(()=>P.fonte.buscar(165));
  await page.waitForSelector("#palcoSeguir:not([hidden])");
  assert.match(await page.textContent("#palcoSeguir"),/A seguir: 👧 Ana · Música 2/);
  if(FOTOS){await page.waitForTimeout(400);await page.screenshot({path:path.join(FOTOS,"seguir.png")})}
  await page.evaluate(()=>mostrarNota());await page.waitForSelector("#palcoQR:not([hidden])");
  assert.equal(await page.textContent("#palcoQRCodigo"),await page.evaluate(()=>SalaHost.sala.codigo));
  if(FOTOS){await page.waitForTimeout(400);await page.screenshot({path:path.join(FOTOS,"qr.png")})}
  await page.evaluate(()=>{prefs().contagem=5;proxima()});
  assert.equal(await page.isVisible("#palcoQR"),true);assert.equal(await page.isHidden("#palcoSeguir"),true);
  if(FOTOS){await page.waitForTimeout(400);await page.screenshot({path:path.join(FOTOS,"vez.png")})}
});

(async()=>{
  const browser=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});let falhas=0;
  const rodar=async({nome,fn})=>{
    const ctx=await browser.newContext({viewport:nome.startsWith("celular")?{width:390,height:844}:{width:1280,height:720},serviceWorkers:"block"}),erros=[];
    try{
      await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(/youtube/.test(u.hostname)&&u.pathname.startsWith("/embed/"))return r.fulfill({contentType:"text/html",body:PLAYER});
        return u.hostname==="127.0.0.1"?r.continue():r.abort();
      });
      const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on("pageerror",e=>erros.push(e.message));
      await page.goto(BASE);await page.waitForFunction(()=>K.pronto);
      await fn(page);assert.deepEqual(erros,[]);console.log("  ✓",nome);
    }catch(e){falhas++;console.log("  ✗",nome,"—",String(e.stack).split("\n").slice(0,8).join(" | "),erros.join(" / "))}
    finally{await ctx.close()}
  };
  for(let i=0;i<cenarios.length;i+=3)await Promise.all(cenarios.slice(i,i+3).map(rodar));
  await browser.close();
  console.log(falhas?`FALHOU: ${falhas} de ${cenarios.length}.`:`OK — ${cenarios.length} cenários de edição passaram.`);process.exitCode=falhas?1:0;
})();
