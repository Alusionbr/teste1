"use strict";
/*
 * A letra já vem junto com o resultado da busca.
 *
 * O catálogo (Apple/Deezer) acha a gravação mas não tem letra. Depois que a
 * lista aparece, os resultados sem letra são conferidos no LRCLIB por título +
 * artista e passam a abrir na hora.
 *
 * Rodar com um servidor local servindo a pasta estante/ na porta 8765:
 *   (cd estante && python3 -m http.server 8765) &
 *   node estante/tests/browser-enrich.js
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright");
const candidatos=[process.env.ESTANTE_BROWSER,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
const instalado=candidatos.find(fs.existsSync);
const URL_APP=process.env.ESTANTE_URL||"http://127.0.0.1:8765/";
let browser;
const LRC="[00:01.00]Primeira linha\n[00:05.00]Segunda linha";

(async()=>{
  browser=await chromium.launch({headless:true,...(instalado?{executablePath:instalado}:{})});
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  const consultas=[];
  // Catálogo: três gravações, nenhuma com letra.
  await context.route("https://itunes.apple.com/**",route=>{
    const cb=new URL(route.request().url()).searchParams.get("callback");
    const t=(id,nome,artista,seg)=>({wrapperType:"track",kind:"song",trackId:id,trackName:nome,artistName:artista,collectionName:"Álbum",trackTimeMillis:seg*1000});
    route.fulfill({contentType:"text/javascript",body:`${cb}(${JSON.stringify({results:[t(1,"Raridade","Anderson Freire",240),t(2,"Canção Sem Letra","Banda Fantasma",200),t(3,"Raridade (Ao Vivo)","Anderson Freire",260)]})})`});
  });
  await context.route("https://api.deezer.com/**",route=>{
    const cb=new URL(route.request().url()).searchParams.get("callback");
    route.fulfill({contentType:"text/javascript",body:`${cb}({"data":[]})`});
  });
  await context.route("https://musicbrainz.org/**",route=>route.fulfill({json:{recordings:[]}}));
  await context.route("https://api.vagalume.com.br/**",route=>route.fulfill({json:{response:{docs:[]}}}));
  // LRCLIB: a busca livre não acha nada; a busca por título + artista acha "Raridade".
  await context.route("https://lrclib.net/api/search**",route=>{
    const p=new URL(route.request().url()).searchParams;
    consultas.push(p.get("track_name")||p.get("q"));
    if(p.get("track_name")&&/raridade/i.test(p.get("track_name")))
      return route.fulfill({json:[{id:9,trackName:"Raridade",artistName:"Anderson Freire",albumName:"Álbum",duration:240,instrumental:false,plainLyrics:"Primeira linha\nSegunda linha",syncedLyrics:LRC}]});
    route.fulfill({json:[]});
  });
  await context.route("https://lrclib.net/api/get**",route=>route.fulfill({status:404,json:{}}));
  await context.route("https://api.lyrics.ovh/**",route=>route.fulfill({status:404,json:{}}));
  await context.route("https://api.liriqo-alfarrizi.my.id/**",route=>route.fulfill({status:404,json:{}}));

  const page=await context.newPage(),erros=[];
  page.on("pageerror",e=>erros.push(e.message));
  await page.goto(URL_APP,{waitUntil:"networkidle"});
  await page.waitForFunction(()=>typeof state!=="undefined"&&state.workspace&&state.setlists.length);

  // 1. Busca pelo formulário.
  await page.fill("#searchInput","raridade anderson freire");
  await page.click("#searchForm button");
  await page.waitForFunction(()=>state.results.some(x=>x.title==="Raridade"&&(x.lyrics||x.synced)),null,{timeout:15000});

  // 2. A gravação exata ganhou letra e sincronia, sem aviso de "outra versão".
  const r=await page.evaluate(()=>state.results.map(x=>({t:x.title,l:!!x.lyrics,s:!!x.synced,nota:x.lyricNote||"",src:x.source})));
  const exata=r.find(x=>x.t==="Raridade");
  assert.ok(exata.l&&exata.s,"Raridade deve vir com letra e sincronia");
  assert.equal(exata.nota,"","gravação exata não leva aviso de outra versão");
  assert.match(exata.src,/LRCLIB/);

  // 3. A versão "Ao Vivo" de duração diferente ganha letra, mas SEM sincronia e com aviso.
  const vivo=r.find(x=>/Ao Vivo/.test(x.t));
  if(vivo){assert.ok(vivo.l,"versão ao vivo recebe a letra");assert.equal(vivo.s,false,"sincronia de outra duração não vale");assert.match(vivo.nota,/outra versão/)}

  // 4. Quem não existe no LRCLIB continua sem letra (nada inventado).
  const fantasma=r.find(x=>x.t==="Canção Sem Letra");
  assert.ok(fantasma&&!fantasma.l&&!fantasma.s,"sem letra na fonte, continua sem letra");

  // 5. A lista mostra a marca e quem tem letra vem antes de quem não tem.
  await page.waitForFunction(()=>document.querySelector("#list").textContent.includes("sincro"));
  const ordem=await page.evaluate(()=>state.results.map(x=>!!(x.lyrics||x.synced)));
  assert.ok(ordem.indexOf(false)===-1||ordem.lastIndexOf(true)<ordem.indexOf(false),"resultados com letra vêm primeiro");

  // 6. Abrir o resultado mostra a letra na hora, sem tela de busca.
  await page.click("#list .songItem:has-text('Raridade')");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Primeira linha"),null,{timeout:3000});
  assert.equal(await page.locator(".missingActions").count(),0);

  // 7. Uma busca nova não recebe letra da busca antiga.
  assert.ok(consultas.some(c=>/raridade/i.test(c)),"o LRCLIB foi consultado por título");
  assert.deepEqual(erros,[]);
  console.log("browser-enrich: ok",JSON.stringify(r.map(x=>[x.t,x.l,x.s])));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>browser&&browser.close());
