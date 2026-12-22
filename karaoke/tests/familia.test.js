"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {proximoCantor,posicaoNoRodizio}=require("../familia.js");
const {normalizarDados}=require("../estado.js");
const c=[{id:"vo"},{id:"pai"},{id:"ana"}];

test("rodízio: começa pelo primeiro e segue quem cantou menos",()=>{
  assert.equal(proximoCantor(c,[]),"vo");
  assert.equal(proximoCantor(c,[{cantorA:"vo"}]),"pai");
  assert.equal(proximoCantor(c,[{cantorA:"vo"},{cantorA:"pai"}]),"ana");
  assert.equal(proximoCantor(c,[{cantorA:"vo"},{cantorA:"pai"},{cantorA:"ana"}]),"vo");
});
test("rodízio: dueto conta para os dois",()=>{
  assert.equal(proximoCantor(c,[{cantorA:"vo",cantorB:"pai"}]),"ana");
});
test("rodízio: sem família devolve vazio",()=>{assert.equal(proximoCantor([],[]),"")});

test("normalizar descarta lixo e item que aponta para música inexistente",()=>{
  const d=normalizarDados({cantores:[{id:"c1",nome:"Vó",cor:"#123456"},{id:"<x>",nome:"mal"}],musicas:[{id:"m1",title:"A"}],
    playlists:[{id:"p1",nome:"F",itens:[{id:"i1",musicaId:"m1",cantorA:"c1",cantorB:"c1"},{id:"i2",musicaId:"nada"}]}],prefs:{fundo:"neon",tamanho:999}});
  assert.equal(d.cantores.length,1);
  assert.deepEqual(d.playlists[0].itens,[{id:"i1",musicaId:"m1",cantorA:"c1",cantorB:""}]);
  assert.equal(d.activePlaylistId,"p1");
  assert.equal(d.prefs.fundo,"tela");assert.equal(d.prefs.tamanho,180);
  assert.deepEqual(normalizarDados(null).musicas,[]);
});

test("fundo antigo volta para só o vídeo uma única vez; depois vale a escolha", () => {
  const a = normalizarDados({ prefs: { fundo: "escuro" } });
  assert.equal(a.prefs.fundo, "tela");
  assert.equal(a.prefs.fundoV12, true);
  const b = normalizarDados({ prefs: { fundo: "escuro", fundoV12: true } });
  assert.equal(b.prefs.fundo, "escuro");
});
test("playback guarda a duração do vídeo; backup antigo sem ela continua válido", () => {
  const d = normalizarDados({ musicas: [
    { id: "m1", title: "A", playback: { tipo: "youtube", id: "dQw4w9WgXcQ", titulo: "v", duracao: 215 } },
    { id: "m2", title: "B", playback: { tipo: "youtube", id: "dQw4w9WgXcQ", titulo: "v" } },
    { id: "m3", title: "C", playback: { tipo: "youtube", id: "dQw4w9WgXcQ", duracao: -5 } }] });
  assert.equal(d.musicas[0].playback.duracao, 215);
  assert.equal(d.musicas[1].playback.duracao, 0);
  assert.equal(d.musicas[2].playback.duracao, 0);
});

test("sessão do YouTube é opt-in: sem conta por padrão e só booleano true habilita",()=>{
  for(const youtubeSessao of [undefined,false,"true",1]){
    assert.equal(normalizarDados({prefs:{youtubeSessao}}).prefs.youtubeSessao,false);
  }
  assert.equal(normalizarDados({prefs:{youtubeSessao:true}}).prefs.youtubeSessao,true);
});

// Fila como texto: cada letra é o dono de um item ("." = música da tela, sem cantor).
const enfileirarTodos=(fila,pedidos,inicio=0)=>{
  const f=[...fila];
  for(const d of pedidos)f.splice(posicaoNoRodizio(f,inicio,d,x=>x),0,d);
  return f.join("");
};
test("fila em rodízio: bloco de 30 não empurra os outros para o fim",()=>{
  const f=enfileirarTodos("","A".repeat(30)+"BBC");
  assert.equal(f.length,33);
  assert.equal(f.slice(0,5),"ABCAB");
  assert.equal(f.slice(5),"A".repeat(28));
});
test("fila em rodízio: músicas da tela sem cantor contam como uma pessoa só",()=>{
  assert.equal(enfileirarTodos("....","AB"),".AB...");
});
test("fila em rodízio: nada antes do início muda e pedidos da mesma pessoa ficam na ordem",()=>{
  assert.equal(enfileirarTodos("AAA","B",3),"AAAB");
  const f=["a1","a2","b1"];const p=posicaoNoRodizio(f,0,"b",x=>x[0]);
  assert.equal(p,3,"b2 não passa na frente de b1");
});
test("item guarda quem pediu; preferências novas têm padrão e limites",()=>{
  const d=normalizarDados({musicas:[{id:"m1",title:"A"}],playlists:[{id:"p1",itens:[{id:"i1",musicaId:"m1",pedidoPor:"Tia Carla"}]}]});
  assert.equal(d.playlists[0].itens[0].pedidoPor,"Tia Carla");
  assert.equal(d.prefs.avancoAuto,10);assert.equal(d.prefs.rodizio,true);
  const e=normalizarDados({prefs:{avancoAuto:0,rodizio:false}}).prefs;
  assert.equal(e.avancoAuto,0);assert.equal(e.rodizio,false);
  assert.equal(normalizarDados({prefs:{avancoAuto:999}}).prefs.avancoAuto,60);
});

test("backup preserva vídeo local sem alterar fontes antigas",()=>{
  const d=normalizarDados({musicas:[
    {id:"m1",title:"Vídeo local",playback:{tipo:"arquivo",id:"a-m1",video:true}},
    {id:"m2",title:"Áudio antigo",playback:{tipo:"arquivo",id:"a-m2"}},
    {id:"m3",title:"YouTube",playback:{tipo:"youtube",id:"dQw4w9WgXcQ",video:true}}
  ]});
  assert.equal(d.musicas[0].playback.video,true);
  assert.equal(d.musicas[1].playback.video,undefined);
  assert.equal(d.musicas[2].playback.video,undefined);
});
