"use strict";
// Regras específicas, montadas à mão, e jogadas malformadas (o celular pode mandar qualquer coisa).
const test=require("node:test"),assert=require("node:assert/strict");
const carregar=require("./carregar.js");
const G=carregar(["JOGOS","CORES","novaPartida","jogar","TERR","TERR_IDX","VIZ","DO_CONT","territoriosDe","trocaValida","reforcoDe","cumpriu","ludoOpcoes","CASAS_MAGNATA","GRUPOS_MAGNATA","casasDoGrupo","aluguel","aluguelNoNivel","chegar","podeSair","valorDaTroca"]);
const nova=(id,n=3,op={},s=5)=>G.novaPartida(id,Array.from({length:n},(_,i)=>({nome:"J"+i,cor:G.CORES[i].id})),op,s);
const iguais=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);

test("mapa: vizinhança é de mão dupla e o mundo é todo ligado",()=>{
  G.VIZ.forEach((v,i)=>{assert.ok(v.length>0);v.forEach(k=>assert.ok(G.VIZ[k].includes(i),`${G.TERR[i].id} e ${G.TERR[k].id}`))});
  const vistos=new Set([0]),fila=[0];while(fila.length)for(const k of G.VIZ[fila.pop()])if(!vistos.has(k)){vistos.add(k);fila.push(k)}
  assert.equal(vistos.size,48);
});
test("conquista: reforço conta territórios e continentes",()=>{
  const e=nova("conquista",2);e.donos.fill(1);G.DO_CONT.as.forEach(i=>e.donos[i]=0);
  assert.equal(G.reforcoDe(e,0),3+3,"mínimo 3 mais o bônus da América do Sul");
});
test("conquista: troca de cartas",()=>{
  const c=(...s)=>s.map(x=>({c:0,s:x}));
  for(const boa of[[0,0,0],[0,1,2],[3,0,0],[3,0,1],[3,3,2]])assert.ok(G.trocaValida(c(...boa)),boa.join());
  for(const ruim of[[0,0,1],[2,2,0]])assert.ok(!G.trocaValida(c(...ruim)),ruim.join());
  iguais([0,1,5,6].map(G.valorDaTroca),[4,6,15,20]);
});
test("conquista: cinco cartas obrigam a trocar e ninguém ataca na primeira rodada",()=>{
  const e=nova("conquista",3),j=e.vez,meu=G.territoriosDe(e,j)[0];
  e.cartas[j]=[0,1,2,0,1].map(s=>({c:-1,s}));
  assert.match(G.jogar(e,j,{t:"por",em:meu,q:1}),/troque três/);
  assert.equal(G.jogar(e,j,{t:"trocar",c:[0,1,2]}),null);
  assert.equal(G.jogar(e,j,{t:"por",em:meu,q:e.reforcos}),null);
  assert.notEqual(e.vez,j,"primeira rodada passa direto");
});
test("conquista: tropa que chegou não anda de novo",()=>{
  const e=nova("conquista",2);const[a]=[0],b=G.VIZ[0][0],c=G.VIZ[b].find(k=>k!==a);
  e.donos.fill(e.vez);e.donos[47]=1-e.vez;if([a,b,c].includes(47))return;
  e.objetivos[e.vez]={x:"total"};e.fase="mover";e.tropas[a]=5;e.tropas[b]=1;
  assert.equal(G.jogar(e,e.vez,{t:"mover",de:a,para:b,q:4}),null);
  assert.equal(G.podeSair(e,b),1,"só quem já estava pode sair, e chegou gente para ficar no lugar");
  assert.match(G.jogar(e,e.vez,{t:"mover",de:b,para:c,q:2}),/não podem sair/);
});
test("conquista: estado público não entrega cartas, objetivo nem sorteio",()=>{
  const p=G.JOGOS.conquista.publico(nova("conquista"));
  for(const k of["rng","monte","descarte","cartas","objetivos"])assert.ok(!(k in p),k);
});
test("magnata: aluguel dobra com o grupo, zera na hipoteca e cresce com obra",()=>{
  const e=nova("magnata",2),g=Object.keys(G.GRUPOS_MAGNATA)[0],l=G.casasDoGrupo(g),c=G.CASAS_MAGNATA[l[0]],base=G.aluguelNoNivel(c,0);
  e.dono[l[0]]=0;assert.equal(G.aluguel(e,l[0],7),base);
  l.forEach(i=>e.dono[i]=0);assert.equal(G.aluguel(e,l[0],7),base*2);
  e.nivel[l[0]]=2;assert.equal(G.aluguel(e,l[0],7),G.aluguelNoNivel(c,2));
  e.nivel[l[0]]=0;e.hip[l[0]]=1;assert.equal(G.aluguel(e,l[0],7),0);
});
test("magnata: dívida segura a vez, e falir entrega tudo ao credor",()=>{
  const e=nova("magnata",3),j=e.vez,k=(j+1)%3,terra=G.CASAS_MAGNATA.findIndex(c=>c.x==="terra"),meu=G.CASAS_MAGNATA.findIndex(c=>c.x==="transp");
  e.dono[terra]=k;e.nivel[terra]=5;e.dono[meu]=j;e.din[j]=1;e.pos[j]=terra;G.chegar(e,j,4);
  assert.equal(e.fase,"divida");assert.match(G.jogar(e,j,{t:"fim"}),/Termine/);assert.match(G.jogar(e,j,{t:"pagar"}),/Faltam/);
  assert.equal(G.jogar(e,j,{t:"falir"}),null);
  assert.ok(e.jogadores[j].fora);assert.equal(e.dono[meu],k);assert.equal(e.din[k],1501);assert.notEqual(e.vez,j);
});
test("magnata: troca aceita muda dono e dinheiro; grupo com obra não se negocia",()=>{
  const e=nova("magnata",2),j=e.vez,k=1-j,i=G.CASAS_MAGNATA.findIndex(c=>c.x==="terra");e.dono[i]=k;
  assert.equal(G.jogar(e,j,{t:"propor",para:k,dou:{din:300},quero:{casas:[i]}}),null);
  assert.equal(G.JOGOS.magnata.vez(e),k);assert.equal(G.jogar(e,k,{t:"aceitar"}),null);
  assert.equal(e.dono[i],j);iguais([e.din[j],e.din[k]],[1200,1800]);assert.equal(e.fase,"rolar");
  e.nivel[i]=1;assert.match(G.jogar(e,j,{t:"propor",para:k,dou:{casas:[i]},quero:{din:10}}),/inválida/);
});
test("leilão: quem fica por último leva pelo próprio lance",()=>{
  const e=nova("magnata",3),j=e.vez,i=G.CASAS_MAGNATA.findIndex(c=>c.x==="terra");e.pos[j]=i;G.chegar(e,j,4);
  assert.equal(G.jogar(e,j,{t:"naoComprar"}),null);
  const v=()=>G.JOGOS.magnata.vez(e),a=v();assert.equal(G.jogar(e,a,{t:"lance",v:40}),null);
  assert.match(G.jogar(e,v(),{t:"lance",v:45}),/mínimo/);
  assert.equal(G.jogar(e,v(),{t:"desistir"}),null);assert.equal(G.jogar(e,v(),{t:"desistir"}),null);
  assert.equal(e.dono[i],a);assert.equal(e.din[a],1460);assert.equal(e.vez,j);assert.equal(e.fase,"livre");
});
test("ludo: só sai da base com 6",()=>{
  const e=nova("ludo",2);for(let d=1;d<=5;d++)assert.equal(G.ludoOpcoes(e,0,d).length,0);
  assert.ok(G.ludoOpcoes(e,0,6).length>0);
});
test("jogada repetida ou atrasada é recusada pelo número",()=>{
  const e=nova("ludo",2),j=e.vez,n=e.n;assert.equal(G.jogar(e,j,{t:"rolar"},n),null);
  assert.match(G.jogar(e,j,{t:"rolar"},n),/já mudou/);
});
test("jogadas malucas nunca quebram a mesa nem mudam o estado",()=>{
  const lixo=[null,undefined,-1,1e9,1.5,"3","__proto__",{},[],[0,0,0],NaN,true,[1,"2"],{din:-5},{din:1e9},{casas:["1",-1]},{livre:1}];
  let semente=9;const r=n=>(semente=(semente*1103515245+12345)&0x7fffffff)%n;
  const tipos={ludo:["rolar","mover"],conquista:["trocar","por","atacar","ocupar","mover"],magnata:["lance","construir","vender","hipotecar","resgatar","propor"]};
  for(const id of Object.keys(tipos)){
    const e=nova(id,3),J=G.JOGOS[id];
    for(let k=0;k<4000&&e.vencedor===null;k++){
      const j=J.vez(e),a={t:tipos[id][r(tipos[id].length)]};
      for(const c of["p","c","em","q","de","para","v","dou","quero","ate"])if(r(3))a[c]=lixo[r(lixo.length)];
      const antes=JSON.stringify(e),erro=G.jogar(e,j,a);
      if(erro)assert.equal(JSON.stringify(e),antes,`recusou mas mudou: ${JSON.stringify(a)}`);
      assert.ok(!/NaN|null,null,null,null/.test(JSON.stringify(e.din||e.tropas||e.pecas)));
      if(k%2)G.jogar(e,J.vez(e),J.robo(e,J.vez(e)));
    }
  }
});
