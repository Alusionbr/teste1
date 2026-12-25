"use strict";
/*
 * Partidas neste aparelho, só com cliques nos botões do painel, até alguém vencer.
 *   python3 -m http.server 8790     (na raiz do repositório)
 *   node jogos/tests/navegador-partida.js [ludo|conquista|magnata|toque]
 * "toque" abre o tabuleiro 3D e joga tocando nele.
 */
const{chromium}=require("playwright"),assert=require("node:assert/strict");
const BASE=process.env.BASE||"http://127.0.0.1:8790/jogos/",quais=process.argv[2]?[process.argv[2]]:["ludo","conquista","magnata","toque"];
async function abrir(b,tamanho,controle){
  const c=await b.newContext({viewport:tamanho,serviceWorkers:"block"}),p=await c.newPage(),erros=[];
  p.on("pageerror",e=>erros.push(e.stack));p.on("console",m=>{if(m.type()==="error")erros.push(m.text())});
  await p.addInitScript(k=>localStorage.setItem("jogos:prefs",JSON.stringify({nome:"Ana",velocidade:4,som:false,qualidade:"baixa",controle:k})),controle);
  await p.goto(BASE);return{p,erros};
}
async function partida(b,id){
  const{p,erros}=await abrir(b,{width:390,height:780},true);
  await p.click(`.jogoCard[data-jogo=${id}]`);await p.click("#lugares li:nth-child(2) [data-tirar]");await p.click("#btnMaisAqui");await p.click("#btnMaisAqui");
  // Jogando ao acaso, uma partida sem limite pode não acabar nunca: usa o limite de rodadas.
  if(id!=="ludo")await p.evaluate(n=>Mesa.opcao("rodadas",n),{magnata:30,conquista:15}[id]);
  await p.click("#btnComecar");assert.equal(await p.evaluate(()=>UI.tela),"jogo");
  // Joga dentro da página para ser rápido; cada passo é um clique ou uma escolha em lista.
  const r=await p.evaluate(()=>{
    const acaso={rng:7},sorte=n=>sortear(acaso,n),usados={},corpo=document.getElementById("painelCorpo"),aviso=document.getElementById("aviso"),avisos=new Set();
    const peso={peca:9,por:9,atacar:9,ate:9,ocupar:9,mover:3,passar:1,fimAtaque:1,rolar:7,comprar:9,naoComprar:1,lance:2,desistir:3,fim:7,aceitar:2,recusar:2,pagar:9,construir:9,falir:1,hipotecar:2,vender:2,resgatar:1,trocar:20,sugerir:20,carta:0,aba:1,propor:4,marcar:3,marcarLivre:1,fecharAba:1,fianca:3,usarLivre:9,ver:0,meusTerrenos:0};
    let k=0;
    for(;k<60000&&Mesa.dados.partida.vencedor===null;k++){
      const lista=[...corpo.querySelectorAll("select[data-c]")].filter(x=>x.options.length>1&&(x.value===""||sorte(12)===0));
      const livres=corpo.querySelector("button[data-a]:not(:disabled):not(.cartinha)");
      if(lista.length&&(sorte(3)||!livres)){const x=lista[sorte(lista.length)];x.value=x.options[1+sorte(x.options.length-1)]?.value??x.value;x.dispatchEvent(new Event("change",{bubbles:true}));usados["lista-"+x.dataset.c]=1;continue}
      const din=corpo.querySelector("input[type=number]");if(din&&!din.value&&sorte(2)){din.value=10*sorte(12);din.dispatchEvent(new Event("change",{bubbles:true}));usados.dinheiro=1}
      const l=[...corpo.querySelectorAll("button[data-a]:not(:disabled)")].flatMap(b=>Array(peso[b.dataset.a]??1).fill(b));
      if(!l.length)return{travou:corpo.innerHTML,fase:Mesa.dados.partida.fase};
      const b=l[sorte(l.length)];usados[b.dataset.a]=(usados[b.dataset.a]||0)+1;b.click();
      if(aviso.textContent)avisos.add(aviso.textContent),aviso.textContent="";
    }
    return{k,usados,avisos:[...avisos],rodada:Mesa.dados.partida.rodada,venceu:Mesa.dados.partida.vencedor};
  });
  assert.ok(!r.travou,`${id} travou em ${r.fase}: ${r.travou}`);assert.ok(r.venceu,`${id} não terminou: ${r.k} cliques, rodada ${r.rodada}, ${JSON.stringify(r.usados)}`);
  await p.waitForSelector("#dlgFim[open]");assert.match(await p.textContent("#fimTitulo"),/venceu/);
  await p.click("#btnRevanche");await p.waitForFunction(()=>UI.visto&&UI.visto.vencedor===null&&!document.getElementById("dlgFim").open);
  assert.deepEqual(erros,[]);
  console.log(`ok  ${id}: ${r.k} cliques, ${r.rodada} rodadas. Usou: ${Object.keys(r.usados).join(", ")}${r.avisos.length?"\n    avisos: "+r.avisos.join(" | "):""}`);
}
async function toque(b){
  const{p,erros}=await abrir(b,{width:640,height:480},false);
  const clicar=async(cond,ponto)=>{for(let k=0;k<12;k++){const q=await p.evaluate(ponto);if(q)await p.mouse.click(q.x,q.y);await p.waitForTimeout(250);if(await p.evaluate(cond))return true}return false};
  await p.click(".jogoCard[data-jogo=conquista]");await p.click("#btnComecar");
  await p.waitForFunction(()=>UI.visto&&Mesa.daVez()===0&&!Palco.ocupado,null,{timeout:25000});
  await p.evaluate(()=>Palco.seguir(false));
  const alvo=()=>{const t=TERR[territoriosDe(UI.visto,0)[0]];return Palco.motor.projetar([t.x/1000-.53,.17,t.y/1000+.68])};
  assert.ok(await clicar(()=>!!document.querySelector("[data-c=de]").value,alvo),"tocar no território escolhe na lista");
  const i=await p.evaluate(()=>+document.querySelector("[data-c=de]").value);assert.equal(i,await p.evaluate(()=>territoriosDe(UI.visto,0)[0]));
  const antes=await p.evaluate(()=>UI.visto.n);await p.click("[data-a=por]");await p.waitForFunction(n=>UI.visto.n>n,antes,{timeout:20000});
  console.log("ok  toque no mapa 3D escolheu o território certo e o botão posicionou");
  await p.evaluate(()=>{Mesa.voltarAoPreparo();Mesa.trocarJogo("magnata");Mesa.comecar()});await p.waitForFunction(()=>UI.visto&&UI.visto.jogo==="magnata");
  // Espera a câmera chegar: tocar com ela andando cai na casa ao lado.
  await p.waitForFunction(()=>{const c=Palco.camera;return Math.abs(c.dist-c.m.dist)<.05&&Math.abs(c.az-c.m.az)<.005},null,{timeout:25000});
  // Uma casa que não esteja embaixo do painel.
  await p.evaluate(()=>{window.CASA=CASAS_MAGNATA.findIndex((c,i)=>{const l=magLugar(i),q=Palco.motor.projetar([l.x,.3,l.z]);return c.x==="terra"&&document.elementFromPoint(q.x,q.y)===document.getElementById("tela3d")})});
  assert.ok(await clicar(()=>document.getElementById("dlgInfo").open,()=>{const l=magLugar(CASA);return Palco.motor.projetar([l.x,.3,l.z])}),"tocar na casa abre a ficha");
  assert.equal(await p.evaluate(()=>document.getElementById("infoCorpo").textContent.includes(CASAS_MAGNATA[CASA].nome)),true);
  assert.deepEqual(erros,[]);console.log("ok  toque na casa do Magnata abriu a ficha certa");
}
(async()=>{
  const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]});
  const r=await Promise.allSettled(quais.map(x=>x==="toque"?toque(b):partida(b,x)));
  r.forEach((x,i)=>{if(x.status==="rejected"){console.error("FALHOU",quais[i],x.reason);process.exitCode=1}});
  if(!process.exitCode)console.log("TUDO CERTO");await b.close();
})();
