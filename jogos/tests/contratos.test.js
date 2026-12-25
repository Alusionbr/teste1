"use strict";
// Acordos entre os arquivos: versão única, casco completo, nada de fora, chave certa, ids.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const raiz=path.join(__dirname,".."),ler=a=>fs.readFileSync(path.join(raiz,a),"utf8");
const js=fs.readdirSync(raiz).filter(a=>a.endsWith(".js")),html=ler("index.html"),sw=ler("sw.js");
const versao=ler("core.js").match(/APP_VERSION="([^"]+)"/)[1];

test("versão única em core.js, sw.js e index.html",()=>{
  assert.equal(sw.match(/VERSION = "([^"]+)"/)[1],versao);
  assert.equal(html.match(/data-version="([^"]+)"/)[1],versao);
  const vs=[...html.matchAll(/\?v=([\d.]+)"/g)].map(m=>m[1]);
  assert.ok(vs.length>20);assert.ok(vs.every(v=>v===versao));
});
test("todo script está na página e no casco offline, e tudo do casco existe",()=>{
  const casco=[...sw.match(/SHELL = \[([\s\S]*?)\]/)[1].matchAll(/"\.\/([^"]*)"/g)].map(m=>m[1]);
  for(const a of casco)if(a)assert.ok(fs.existsSync(path.join(raiz,a)),a);
  for(const a of js.filter(a=>a!=="sw.js")){assert.ok(html.includes(`src="./${a}?v=`),a+" no index.html");assert.ok(casco.includes(a),a+" no SHELL")}
  assert.ok(casco.includes("styles.css"));
});
test("nada de biblioteca, fonte ou imagem de fora: só a sala fala com outra origem",()=>{
  for(const a of[...js,"index.html","styles.css","manifest.webmanifest"]){
    const urls=(ler(a).match(/https?:\/\/[^\s"'`)]+/g)||[]).filter(u=>!u.startsWith("http://www.w3.org/"));
    assert.ok(a==="sala.js"?urls.every(u=>u==="https://iowuejrpzoibyidiuvpt.supabase.co"):!urls.length,a+": "+urls);
  }
});
test("só a chave publicável vai para o navegador",()=>{
  for(const a of js){const s=ler(a);assert.ok(!/sb_secret_|eyJhbGciOi/.test(s),a)}
  assert.match(ler("sala.js"),/sb_publishable_/);
});
test("todo id usado no código existe na página",()=>{
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  for(const a of js)for(const m of ler(a).matchAll(/(?<!\w)(?:\$|ao)\("([A-Za-z][\w]*)"/g))assert.ok(ids.has(m[1]),`${a}: #${m[1]}`);
});
test("SQL: funções e tipos de comando batem com o cliente",()=>{
  const sql=ler("supabase/001_mesa.sql"),desfazer=ler("supabase/desfazer_001.sql");
  const usadas=new Set(js.flatMap(a=>[...ler(a).matchAll(/mesaRpc\("(\w+)"/g)].map(m=>m[1])));
  assert.equal(usadas.size,5);
  for(const f of usadas){assert.match(sql,new RegExp(`function public\\.${f}\\(`,"i"),f);assert.ok(desfazer.includes(f),"desfazer apaga "+f)}
  for(const t of["entrar","sair","acao","reacao"])assert.ok(sql.includes(`'${t}'`),t);
  assert.ok(!/create table (if not exists )?public\./i.test(sql),"nenhuma tabela em public");
});
test("todo jogo tem regras, cena, painel e explicação",()=>{
  for(const id of["ludo","conquista","magnata"]){
    assert.ok(ler(`regras-${id}.js`).includes(`JOGOS.${id}=`));assert.ok(ler(`cena-${id}.js`).includes(`CENAS.${id}=`));
    assert.ok(ler("paineis.js").includes(`PAINEIS.${id}=`));assert.match(ler("paineis.js"),new RegExp(`\\n  ${id}:\\[`));
  }
});
