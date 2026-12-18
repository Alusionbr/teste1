"use strict";
/*
 * Letra colada ou editada pelo usuário nunca pode se perder.
 *
 * Relato de uso real: a música não tinha letra em nenhuma fonte, o app ofereceu
 * "Colar minha letra", a pessoa colou, a letra apareceu — e sumiu ao trocar de
 * música (a música original continuava sem letra e repetia a busca demorada).
 *
 * Rodar com um servidor local servindo a pasta estante/ na porta 8765:
 *   (cd estante && python3 -m http.server 8765) &
 *   node estante/tests/browser-paste.js
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright");
const browserCandidates=[
  process.env.ESTANTE_BROWSER,
  process.platform==="win32"&&path.join(process.env.ProgramFiles||"C:/Program Files","Google","Chrome","Application","chrome.exe"),
  process.platform==="win32"&&path.join(process.env["ProgramFiles(x86)"]||"C:/Program Files (x86)","Microsoft","Edge","Application","msedge.exe"),
  "/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);
const installedBrowser=browserCandidates.find(fs.existsSync);
const URL_APP=process.env.ESTANTE_URL||"http://127.0.0.1:8765/";
let browser;

(async()=>{
  browser=await chromium.launch({headless:true,...(installedBrowser?{executablePath:installedBrowser}:{})});
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  // Nenhuma fonte devolve letra: é o cenário do relato.
  await context.route("https://lrclib.net/api/**",route=>route.fulfill({json:[]}));
  await context.route("https://api.vagalume.com.br/**",route=>route.fulfill({json:{response:{docs:[]}}}));
  await context.route("https://api.lyrics.ovh/**",route=>route.fulfill({status:404,json:{}}));
  await context.route("https://api.liriqo-alfarrizi.my.id/**",route=>route.fulfill({status:404,json:{}}));
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(URL_APP,{waitUntil:"networkidle"});
  await page.waitForFunction(()=>typeof state!=="undefined"&&state.workspace&&state.setlists.length);

  // 1. Música do catálogo, sem letra, aberta pela lista de resultados.
  await page.evaluate(()=>{
    state.results=[{title:"Na Terra Como no Céu",artist:"Banda Teste",source:"Deezer",sources:["Deezer"]}];
    state.tab="results";renderList();
  });
  await page.click("#list .songItem");
  await page.waitForSelector(".missingActions button");

  // 2. Cola a letra pelo botão da tela "sem letra".
  await page.click(".missingActions button:has-text('Colar minha letra')");
  assert.equal(await page.inputValue("#pasteTitle"),"Na Terra Como no Céu");
  await page.fill("#pasteText","A atmosfera já mudou\nTeu espírito está aqui");
  await page.click("#pasteOpen");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("A atmosfera já mudou"));

  // 3. A letra colada ficou gravada no repertório (não só na tela).
  const saved=await page.evaluate(()=>state.setlist.filter(x=>x.kind!=="note").map(x=>({title:x.title,artist:x.artist,lyrics:x.lyrics,source:x.source})));
  assert.equal(saved.length,1,"a letra colada deve entrar no repertório ativo");
  assert.equal(saved[0].title,"Na Terra Como no Céu");
  assert.equal(saved[0].artist,"Banda Teste");
  assert.match(saved[0].lyrics,/Teu espírito está aqui/);

  // 4. Trocar de música e voltar: a letra continua lá, sem nova busca.
  await page.evaluate(()=>{
    const outra=storedSong({title:"Outra Canção",artist:"Banda",lyrics:"Texto da outra"});
    outra.id=EstanteDomain.uid("item");state.setlist.push(outra);saveSetlists();renderList();
    state.currentIndex=1;openSong(state.setlist[1]);
  });
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Texto da outra"));
  await page.evaluate(()=>{state.currentIndex=0;openSong(state.setlist[0])});
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Teu espírito está aqui"));
  assert.equal(await page.locator(".missingActions").count(),0,"não deve voltar à tela de 'sem letra'");

  // 5. Fechar e abrir o app de novo: continua salva.
  await page.evaluate(()=>EstanteStorage.flush());
  await page.reload({waitUntil:"networkidle"});
  await page.waitForFunction(()=>typeof state!=="undefined"&&state.workspace&&state.setlists.length);
  const depois=await page.evaluate(()=>state.setlist.filter(x=>x.kind!=="note").map(x=>x.title+"|"+(x.lyrics||"").length));
  assert.deepEqual(depois,["Na Terra Como no Céu|"+"A atmosfera já mudou\nTeu espírito está aqui".length,"Outra Canção|14"]);

  // 6. Música colada do zero (botão "Colar letra" da barra lateral) também fica.
  await page.click("#pasteBtn");
  await page.fill("#pasteTitle","Minha música");
  await page.fill("#pasteArtist","Eu");
  await page.fill("#pasteText","[Refrão]\nC G\nLetra própria");
  await page.click("#pasteOpen");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Letra própria"));
  assert.ok(await page.evaluate(()=>state.setlist.some(x=>x.title==="Minha música"&&/Letra própria/.test(x.lyrics))),"letra colada do zero deve entrar no repertório");

  // 7. Editar a letra de música aberta da busca (fora do repertório) também fica.
  await page.evaluate(()=>{
    state.results=[{title:"Veio da busca",artist:"Alguém",lyrics:"Letra velha",source:"LRCLIB"}];
    state.tab="results";renderList();
  });
  await page.click("#list .songItem");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Letra velha"));
  await page.click("#editBtn");
  await page.fill("#editText","Letra corrigida pela pessoa");
  await page.click("#editForm footer button.accent");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Letra corrigida"));
  assert.ok(await page.evaluate(()=>state.setlist.some(x=>x.title==="Veio da busca"&&/corrigida/.test(x.lyrics))),"edição de música da busca deve ser gravada");

  // 8. Busca lenta: a tela de espera tem saída (colar ou cancelar), e uma
  // resposta que chega atrasada nunca sobrescreve a letra que a pessoa colou.
  let liberar;const portao=new Promise(r=>{liberar=r});
  await context.route(/lrclib\.net\/api\/.*Lenta/,async route=>{
    await portao;
    await route.fulfill({json:[{trackName:"Corrida Lenta",artistName:"Alguém",albumName:"X",duration:200,plainLyrics:"Letra que veio atrasada da internet",syncedLyrics:"",instrumental:false}]});
  });
  await page.evaluate(()=>{
    state.results=[{title:"Corrida Lenta",artist:"Alguém",source:"Deezer",sources:["Deezer"]},{title:"Cancelar Lenta",artist:"Outro",source:"Deezer",sources:["Deezer"]}];
    state.tab="results";renderList();
  });
  // 8a. cancelar
  await page.locator("#list .songItem",{hasText:"Cancelar Lenta"}).click();
  await page.waitForSelector(".missingActions button:has-text('Cancelar busca')");
  assert.deepEqual(await page.locator(".missingActions button").allTextContents(),["Colar minha letra","Cancelar busca"]);
  await page.click(".missingActions button:has-text('Cancelar busca')");
  await page.waitForSelector(".missingActions button:has-text('Tentar de novo')");
  assert.match(await page.textContent("#paper"),/Busca cancelada/);
  // 8b. colar enquanto a busca ainda corre
  await page.locator("#list .songItem",{hasText:"Corrida Lenta"}).click();
  await page.waitForSelector(".missingActions button:has-text('Colar minha letra')");
  await page.click(".missingActions button:has-text('Colar minha letra')");
  await page.fill("#pasteText","Minha letra manual");
  await page.click("#pasteOpen");
  await page.waitForFunction(()=>document.querySelector("#paper").textContent.includes("Minha letra manual"));
  liberar();
  await page.waitForTimeout(600);
  assert.match(await page.textContent("#paper"),/Minha letra manual/,"resposta atrasada não pode trocar a letra colada");
  assert.ok(await page.evaluate(()=>state.setlist.some(x=>x.title==="Corrida Lenta"&&x.lyrics==="Minha letra manual")),"o repertório mantém a letra colada");
  assert.ok(await page.evaluate(()=>!state.setlist.some(x=>/atrasada/.test(x.lyrics||""))),"nada da resposta atrasada foi gravado");

  assert.deepEqual(errors,[],"sem erros de JavaScript na página");
  console.log("browser-paste: ok");
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(browser)await browser.close()});
