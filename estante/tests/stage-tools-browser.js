"use strict";
/*
 * Teste de navegador das ferramentas de palco (4.4.0): acordes tocáveis,
 * dicionário, tom pelo nome, metrônomo com contagem, pedaleira ensinada e
 * agenda do show. Roda como o browser-smoke.js (servidor local na porta
 * 8765 servindo estante/). Com ESTANTE_SHOTS=<pasta>, salva capturas de tela.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {chromium}=require("playwright");
const browserCandidates=[process.env.ESTANTE_BROWSER,"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
const installedBrowser=browserCandidates.find(fs.existsSync);
const shots=process.env.ESTANTE_SHOTS||"";
if(shots)fs.mkdirSync(shots,{recursive:true});
const shot=async(page,name)=>{if(shots)await page.screenshot({path:path.join(shots,name+".png")})};
let browser;

const LYRICS=["[Intro]","G  D/F#  Em  C","","[Primeira]","G            D/F#","Quando a noite chega devagar","Em           C","A cidade inteira faz silêncio","Am7     D4   D","E eu fico aqui","","[Refrão]","C    G/B   Am7  D","Canta comigo","C7M  D    G","Até o fim",
  // Linhas sem cifra para a página ter altura de rolagem de verdade.
  ...Array.from({length:30},(_,i)=>i%4===3?"":"Verso de enchimento número "+(i+1))].join("\n");

(async()=>{
  browser=await chromium.launch({headless:true,args:["--autoplay-policy=no-user-gesture-required"],...(installedBrowser?{executablePath:installedBrowser}:{})});
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  await context.addInitScript(lyrics=>{
    if(sessionStorage.getItem("seeded"))return;sessionStorage.setItem("seeded","1");
    localStorage.setItem("estante:v3:setlists",JSON.stringify({version:3,activeId:"show",setlists:[{id:"show",name:"Bar do Zé",songs:[
      {title:"Canção de teste",artist:"Banda",lyrics,bpm:96,duration:200},
      {title:"Segunda",artist:"Banda",lyrics:"A E\nOutra letra"}
    ]}]}));
    localStorage.setItem("estante:v4:tools",JSON.stringify({lastExport:Date.now()}));
  },LYRICS);
  await context.route("https://lrclib.net/api/**",route=>route.fulfill({json:[]}));
  await context.route("https://api.vagalume.com.br/**",route=>route.fulfill({json:{response:{docs:[]}}}));
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(message.text())});
  await page.goto("http://127.0.0.1:8765/",{waitUntil:"networkidle"});
  await page.waitForFunction(()=>typeof state!=="undefined"&&state.workspace&&state.setlist.length===2);
  await page.evaluate(()=>{state.currentIndex=0;return openSong(state.setlist[0])});
  await page.waitForFunction(()=>document.querySelectorAll("#paper .chordTok").length>=10);

  // Tom pelo nome e linha de detalhes.
  assert.equal(await page.locator("#keyOut").textContent(),"G");
  assert.match(await page.locator("#songFacts").textContent(),/Tom G · 96 BPM · 3:20/);
  assert.equal(await page.locator("#chordsBtn").isDisabled(),false);
  await shot(page,"01-letra-com-tom");

  // Tocar numa cifra parada abre o desenho.
  await page.locator('#paper .chordTok[data-chord="D/F#"]').first().click();
  await page.waitForSelector("#chordPop:not([hidden]) svg");
  assert.match(await page.locator("#chordPop").textContent(),/D\/F#.*baixo em F#/);
  await shot(page,"02-toque-na-cifra");
  await page.mouse.click(5,450);
  assert.equal(await page.locator("#chordPop").isHidden(),true);

  // Transpor: nome do tom e cifras acompanham.
  await page.click('[data-key="1"]');await page.click('[data-key="1"]');
  assert.equal(await page.locator("#keyOut").textContent(),"A +2");
  assert.ok(await page.locator('#paper .chordTok[data-chord="E/G#"]').count()>0);
  assert.match(await page.locator("#songFacts").textContent(),/Tom A/);

  // Capo: o tom que soa continua A, as formas descem para G.
  await page.click('[data-capo="1"]');await page.click('[data-capo="1"]');
  assert.equal(await page.locator("#keyOut").textContent(),"A +2");
  assert.ok(await page.locator('#paper .chordTok[data-chord="D/F#"]').count()>0,"com capo 2 a mão volta a fazer as formas de G");

  // Dicionário da música.
  await page.click("#chordsBtn");
  await page.waitForSelector("#chordsDialog[open] .chordCard svg");
  const cards=await page.locator("#chordsGrid .chordCard").count();
  assert.equal(cards,9,"um desenho por acorde diferente");
  assert.match(await page.locator("#chordsKey").textContent(),/Tom: A \(Lá maior\).*original em G.*capo na 2ª casa, formas de G/);
  await shot(page,"03-dicionario-violao");
  await page.click('#chordTabs [data-instrument="keyboard"]');
  assert.match(await page.locator("#chordsGrid").textContent(),/E\/G#/,"teclado mostra o acorde que soa, sem capo");
  await shot(page,"04-dicionario-teclado");
  await page.click('#chordTabs [data-instrument="ukulele"]');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("estante:v4:tools")).chordInstrument),"ukulele");
  await page.click("#chordsDialog footer .accent");
  await page.click('[data-capo="-1"]');await page.click('[data-capo="-1"]');

  // Com a rolagem andando, tocar na cifra só pausa.
  await page.click("#scrollBtn");
  assert.equal(await page.evaluate(()=>state.scrolling),true);
  await page.locator("#paper .chordTok").nth(3).click();
  assert.equal(await page.evaluate(()=>state.scrolling),false,"o toque pausou");
  assert.equal(await page.locator("#chordPop").isHidden(),true,"e não abriu desenho por cima da letra");

  // Metrônomo: diálogo, toque no ritmo, guardar na música, contagem.
  await page.click("#metroSettingsBtn");
  await page.waitForSelector("#metroDialog[open]");
  assert.equal(await page.locator("#metroBpmOut").textContent(),"96","abre no BPM da música");
  for(let i=0;i<5;i++){await page.click("#metroTapBtn");await page.waitForTimeout(500)}
  const tapped=Number(await page.locator("#metroBpmOut").textContent());
  assert.ok(tapped>=105&&tapped<=125,`toque a cada 0,5 s ≈ 120 BPM (deu ${tapped})`);
  await page.click('[data-bpm="-5"]');
  await page.selectOption("#metroMeter","3/4");
  await page.selectOption("#metroCountIn","1");
  await page.click("#metroSaveBtn");
  const saved=await page.evaluate(()=>({bpm:state.current.bpm,meter:state.current.meter,stored:state.setlist[0].bpm}));
  assert.equal(saved.meter,"3/4");assert.equal(saved.bpm,tapped-5);assert.equal(saved.stored,tapped-5);
  await page.click("#metroStartBtn");
  await page.waitForFunction(()=>document.querySelector("#metroDots .on"));
  await shot(page,"05-metronomo");
  await page.click("#metroStartBtn");
  await page.click("#metroDialog footer .accent");
  await page.click("#scrollBtn");
  assert.equal(await page.evaluate(()=>document.body.classList.contains("countingIn")),true,"conta antes de rolar");
  assert.equal(await page.evaluate(()=>state.scrolling),false);
  await page.waitForFunction(()=>state.scrolling===true,null,{timeout:6000});
  assert.equal(await page.evaluate(()=>document.body.classList.contains("countingIn")),false);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(()=>state.scrolling),false);

  // Pedaleira: ensinar "k" como próxima música.
  await page.click(".sidebarExtras summary");
  await page.click("#pedalBtn");
  await page.waitForSelector("#pedalDialog[open]");
  await page.locator(".pedalRow",{hasText:"Próxima música"}).getByRole("button",{name:"Ensinar"}).click();
  await page.keyboard.press("k");
  assert.match(await page.locator("#pedalStatus").textContent(),/K agora faz: Próxima música/);
  await shot(page,"06-pedaleira");
  await page.click("#pedalDialog footer .accent");
  await page.keyboard.press("k");
  await page.waitForFunction(()=>state.current&&state.current.title==="Segunda");

  // Agenda do show.
  await page.evaluate(()=>{state.tab="setlist";renderList()});
  await page.click("#setlistRename");
  const inThree=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+3);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`});
  await page.fill("#setlistDate",inThree);
  await page.fill("#setlistTime","21:00");
  await page.fill("#setlistVenue","Bar do Zé");
  await page.fill("#setlistShowNotes","Passagem de som às 19h");
  await page.click("#setlistForm footer .accent");
  assert.match(await page.locator("#setlistShow").textContent(),/21:00 · Bar do Zé · faltam 3 dias/);
  assert.match(await page.locator("#setlistSelect").textContent(),/Bar do Zé \(2\) · /);
  assert.equal(await page.evaluate(()=>activeSetlist().venue),"Bar do Zé");
  await shot(page,"07-agenda-do-show");

  // Celular: Acordes fica em "Mais", metrônomo em "Ajustes", sem rolagem lateral.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{closeSidebar();state.currentIndex=0;return openSong(state.setlist[0])});
  await page.waitForFunction(()=>document.querySelectorAll("#paper .chordTok").length>=10);
  assert.equal(await page.locator("#chordsBtn").isVisible(),false);
  await page.click("#transportMoreBtn");
  assert.equal(await page.locator("#metroBtn").isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await shot(page,"08-celular-ajustes");
  await page.click("#transportMoreBtn");
  await page.click("#headerMoreBtn");
  await page.click("#chordsBtn");
  await page.waitForSelector("#chordsDialog[open] .chordCard svg");
  await shot(page,"09-celular-acordes");

  const unexpected=errors.filter(m=>m!=="Failed to load resource: net::ERR_FAILED");
  assert.equal(unexpected.length,0,unexpected.join("\n"));
  console.log("ferramentas de palco: ok");
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
