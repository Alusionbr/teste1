"use strict";
/*
 * Sala com aparelhos de verdade (navegadores separados) e o banco simulado na memória.
 *   python3 -m http.server 8790        (na raiz do repositório)
 *   node jogos/tests/navegador-sala.js
 *   MESA_PSQL=jogos_teste node jogos/tests/navegador-sala.js   (usa o SQL de verdade, num
 *   Postgres local com 001_mesa.sql aplicado; conexão pelas variáveis PGHOST, PGPORT, PGUSER)
 * Confere: entrar pelo link, sentar, jogar pelos botões, segredo só para o dono, reação,
 * recarregar celular e anfitrião, sair, ausente, assumir lugar e fim da sala.
 */
const{chromium}=require("playwright"),assert=require("node:assert/strict"),{spawn}=require("node:child_process");
const BASE=process.env.BASE||"http://127.0.0.1:8790/jogos/";
const salas=new Map();
let proximo=0,caiu=false,recusados=0;
// Mesmo contrato de supabase/001_mesa.sql.
function banco(fn,p){
  const s=salas.get(p.p_codigo),erro=m=>{throw Error(m)};
  switch(fn){
    case "jogos_mesa_abrir":if(s&&s.token!==p.p_token)erro("codigo em uso");if(!s)salas.set(p.p_codigo,{token:p.p_token,estado:null,versao:0,comandos:[],aparelhos:new Set()});return{ok:true};
    case "jogos_host_sync":if(!s)erro("mesa nao encontrada");if(s.token!==p.p_token)erro("token incorreto");
      if(p.p_estado){assert.ok(JSON.stringify(p.p_estado).length<100000,"estado cabe na sala");s.estado=p.p_estado;s.versao++}
      return{versao:s.versao,aparelhos:s.aparelhos.size,comandos:s.comandos.filter(c=>c.id>p.p_depois)};
    case "jogos_mesa_ver":if(!s)return{existe:false};s.aparelhos.add(p.p_device);
      return{existe:true,mesa_viva:true,versao:s.versao,estado:s.versao>p.p_versao?s.estado:null};
    case "jogos_comando":if(!s)erro("mesa fechada");s.comandos.push({id:++proximo,device:p.p_device,nome:p.p_nome,tipo:p.p_tipo,dados:p.p_dados});return{ok:true};
    case "jogos_mesa_fechar":if(s&&s.token===p.p_token)salas.delete(p.p_codigo);return{ok:true};
  }
  erro("funcao desconhecida "+fn);
}
// Mesma chamada, no Postgres local, com o papel que o navegador tem no Supabase.
function bancoSql(fn,p){
  assert.match(fn,/^jogos_[a-z_]+$/);
  const v=x=>x===null||x===undefined?"null":typeof x==="number"?String(x):typeof x==="string"?`'${x.replace(/'/g,"''")}'`:`'${JSON.stringify(x).replace(/'/g,"''")}'::jsonb`;
  const q=`set role anon; select public.${fn}(${Object.entries(p).map(([k,x])=>k+"=>"+v(x)).join(",")});`;
  return new Promise((ok,nao)=>{const c=spawn("psql",[process.env.MESA_PSQL,"-qAt","-v","ON_ERROR_STOP=1"]);let o="",e="";c.stdout.on("data",d=>o+=d);c.stderr.on("data",d=>e+=d);
    c.on("close",n=>{if(n)nao(Error((e.match(/ERROR:\s+(.*)/)||[0,e])[1]));else{const r=JSON.parse(o.trim()||"null");if(p.p_estado)salas.set(p.p_codigo,{estado:p.p_estado});ok(r)}});c.stdin.end(q)});
}
const erros=[];
async function aparelho(b,nome,largura=390){
  const c=await b.newContext({viewport:{width:largura,height:780},serviceWorkers:"block"}),p=await c.newPage();
  p.on("pageerror",e=>erros.push(nome+": "+e.stack));p.on("console",m=>{if(m.type()==="error"&&!/ERR_FAILED|Failed to load/.test(m.text()))erros.push(nome+": "+m.text())});
  // Só os botões: o tabuleiro 3D deixaria o teste lento sem placa de vídeo.
  await c.addInitScript(n=>{if(!localStorage.getItem("jogos:prefs"))localStorage.setItem("jogos:prefs",JSON.stringify({nome:n,velocidade:4,som:false,controle:true}))},nome);
  await c.route("**/rest/v1/rpc/*",async r=>{
    if(caiu){recusados++;return r.abort()}
    const cab={"access-control-allow-origin":"*","access-control-allow-headers":"*","content-type":"application/json"};
    if(r.request().method()==="OPTIONS")return r.fulfill({status:200,headers:cab});
    try{r.fulfill({status:200,headers:cab,body:JSON.stringify(await(process.env.MESA_PSQL?bancoSql:banco)(r.request().url().split("/").pop(),r.request().postDataJSON()))})}
    catch(e){r.fulfill({status:400,headers:cab,body:JSON.stringify({message:e.message})})}
  });
  return p;
}
const ate=(p,f,a,t=12000)=>p.waitForFunction(f,a,{timeout:t});
// Aperta o que o painel oferecer, como uma pessoa faria.
async function jogarPeloPainel(p){
  return p.evaluate(()=>{
    const c=document.getElementById("painelCorpo");if(!document.body.classList.contains("minhaVez"))return "";
    const livre=[...c.querySelectorAll("button[data-a]:not(:disabled)")],q=n=>livre.find(b=>b.dataset.a===n);
    for(const s of c.querySelectorAll("select[data-c]"))if(s.value===""&&s.options.length>1&&s.dataset.c!=="com"&&!q("passar")){s.value=s.options[1].value;s.dispatchEvent(new Event("change",{bubbles:true}));return "escolheu "+s.dataset.c}
    for(const n of["trocar","sugerir","rolar","peca","por","ocupar","atacar","passar","comprar","naoComprar","desistir","recusar","pagar","fim"]){const b=q(n);if(b){b.click();return n}}
    const f=q("hipotecar")||q("vender")||q("falir");if(f){f.click();return f.dataset.a}
    return "";
  });
}
async function entrar(p,cod,nome){await p.goto(BASE+"?mesa="+cod);await p.fill("#entNome",nome);await p.click("#entIr")}

(async()=>{
  const b=await chromium.launch();
  try{
    const[tv,ana,bia]=await Promise.all([aparelho(b,"TV",1280),aparelho(b,"Ana"),aparelho(b,"Bia")]);
    await tv.goto(BASE);await tv.click(".jogoCard[data-jogo=conquista]");
    // A TV só mostra: tira os dois lugares iniciais.
    for(let k=0;k<2;k++)await tv.click("#lugares [data-tirar]");
    assert.match(await tv.textContent("#btnComecar"),/pelo menos 2/);
    await tv.click("#btnAbrirSala");await tv.waitForSelector("#dlgSala[open]");
    const cod=(await tv.textContent("#salaCodigo")).trim();assert.match(cod,/^[A-Z2-9]{6}$/);
    await tv.click("#dlgSala [data-fechar]");
    await Promise.all([entrar(ana,cod,"Ana"),entrar(bia,cod,"Bia")]);
    await ate(tv,()=>Mesa.dados.assentos.length===2);await Promise.all([ana,bia].map(p=>ate(p,()=>/Você está na mesa/.test(espTitulo.textContent))));
    await tv.click("#btnMaisRobo");await tv.click("#btnComecar");
    await Promise.all([ana,bia].map(p=>ate(p,()=>UI.tela==="jogo"&&!!UI.visto)));
    console.log("ok  dois celulares entraram e a partida começou");
    assert.equal(await tv.isVisible("#cantoQR"),true,"a TV mostra o QR");

    // Segredo: cada celular abre só o seu, e nada vai aberto na sala.
    const obj=p=>p.evaluate(()=>JSON.stringify(Cliente.segredo&&Cliente.segredo.objetivo));
    const[oa,ob]=[await obj(ana),await obj(bia)],certos=await tv.evaluate(()=>Mesa.dados.partida.objetivos.map(o=>JSON.stringify(o)));
    const lugar=await tv.evaluate(()=>Mesa.dados.assentos.map(a=>a.nome));
    assert.equal(oa,certos[lugar.indexOf("Ana")]);assert.equal(ob,certos[lugar.indexOf("Bia")]);
    const bruto=JSON.stringify(salas.get(cod).estado);
    for(const k of['"objetivo":{','"objetivos"','"cartas":','"chave"','"device"','"rng"','"monte"'])assert.ok(!bruto.includes(k),"vazou "+k);
    const id=await ana.evaluate(()=>idDoAparelho());assert.ok(!bruto.includes(id),"id do aparelho não aparece");
    assert.equal(await bia.evaluate(async()=>{const x=Cliente.estado.segredos,outra=Object.keys(x).find(k=>k!==Cliente.etiqueta);try{await decifrar(x[outra],JSON.parse(localStorage["jogos:convidado"]).chave);return "abriu"}catch{return "fechado"}}),"fechado");
    console.log("ok  objetivo secreto só abre no aparelho do dono");

    async function rodar(seg,pronto){const fim=Date.now()+seg*1000,feitas={Ana:new Set(),Bia:new Set()};
      while(Date.now()<fim&&!(await pronto(feitas))){for(const[n,p]of[["Ana",ana],["Bia",bia]]){const r=await jogarPeloPainel(p);if(r)feitas[n].add(r)}await ana.waitForTimeout(120)}
      return feitas}
    let f=await rodar(45,async x=>x.Ana.has("passar")&&x.Bia.has("passar"));
    assert.ok(f.Ana.has("por")&&f.Bia.has("passar"),"os dois jogaram: "+[...f.Ana]+" / "+[...f.Bia]);
    assert.equal(await tv.evaluate(()=>document.getElementById("aviso").textContent.includes("inválida")),false);
    console.log("ok  Ana e Bia jogaram pelos próprios botões:",[...new Set([...f.Ana,...f.Bia])].join(", "));

    // Pedido fora da vez, repetido ou de quem não está na mesa não muda nada.
    const intruso=await tv.evaluate(async()=>{const n=Mesa.dados.partida.n,t=JSON.stringify(Mesa.dados.partida);await Mesa.receber({device:"ap-estranho0",tipo:"acao",dados:{a:{t:"passar"},n}});
      const outro=Mesa.dados.assentos.find((a,j)=>j!==Mesa.daVez()&&a.tipo==="celular");await Mesa.receber({device:outro.device,tipo:"acao",dados:{a:{t:"passar"},n}});await Mesa.receber({device:outro.device,tipo:"acao",dados:null});return t===JSON.stringify(Mesa.dados.partida)});
    assert.ok(intruso);console.log("ok  pedidos indevidos são ignorados");

    await ana.evaluate(()=>Cliente.reagir("🔥"));await ate(bia,()=>document.getElementById("reacoes").textContent.includes("Ana"));
    console.log("ok  reação de Ana apareceu para Bia");

    await ana.reload();await ate(ana,()=>UI.tela==="jogo"&&!!Cliente.segredo);assert.equal(await obj(ana),oa);
    const antes=await tv.evaluate(()=>Mesa.dados.partida.partida);await tv.reload();await tv.click("#btnContinuar");
    await ate(tv,()=>UI.tela==="jogo");assert.equal(await tv.evaluate(()=>Mesa.dados.partida.partida),antes);assert.equal(await tv.evaluate(()=>SalaHost.codigo),cod);
    console.log("ok  celular e anfitrião recarregaram e a partida continuou");

    caiu=true;await ate(ana,()=>Cliente.situacao==="sem_rede",null,30000);caiu=false;await ate(ana,()=>Cliente.situacao==="ok");assert.ok(recusados>0);
    console.log("ok  a internet caiu e voltou");

    // Ana sai: o robô assume; depois outra pessoa pega o lugar.
    await ana.evaluate(()=>{const b=document.getElementById("btnEncerrar");document.getElementById("btnMenu").click();b.click();b.click()});
    await ate(tv,()=>Mesa.dados.assentos.find(a=>a.nome==="Ana").auto);await ate(bia,()=>placar.textContent.includes("ausente"));
    await tv.click("#btnMenu");await tv.click("#menuLugares li:has-text('Ana') [data-a=abrirLugar]");await tv.click("#dlgMenu [data-fechar]");
    const caio=await aparelho(b,"Caio");await entrar(caio,cod,"Caio");
    await ate(caio,()=>UI.tela==="jogo"&&!!Cliente.segredo);assert.equal(await obj(caio),oa,"assumiu o lugar com o mesmo objetivo");
    console.log("ok  Ana saiu, o robô segurou e Caio assumiu o lugar");

    // Revanche em outro jogo, com a mesma turma.
    for(const jogo of["magnata","ludo"]){
      await tv.evaluate(j=>{Mesa.voltarAoPreparo();Mesa.trocarJogo(j);Mesa.comecar()},jogo);
      await Promise.all([caio,bia].map(p=>ate(p,j=>UI.visto&&UI.visto.jogo===j,jogo)));
      const vistos=new Set(),fim=Date.now()+14000;while(Date.now()<fim&&!(vistos.has("rolar")&&vistos.size>2)){for(const p of[caio,bia]){const r=await jogarPeloPainel(p);if(r)vistos.add(r)}await bia.waitForTimeout(120)}
      assert.ok(vistos.has("rolar"),jogo+": "+[...vistos]);console.log("ok  "+jogo+" na mesma sala:",[...vistos].join(", "));
    }
    await tv.evaluate(()=>SalaHost.fechar());await ate(bia,()=>Cliente.situacao==="fechada");
    console.log("ok  sala fechada avisa os celulares");
    assert.deepEqual(erros,[]);console.log("TUDO CERTO");
  }catch(e){console.error("FALHOU",e);console.error(erros.join("\n"));process.exitCode=1}
  finally{await b.close()}
})();
