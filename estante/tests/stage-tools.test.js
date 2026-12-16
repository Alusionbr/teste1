"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const M=require("../metronome.js");
const S=require("../show-info.js");
const domain=require("../domain.js");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");

test("toque no ritmo acha o BPM e ignora um toque perdido",()=>{
  const at=(ms,n)=>Array.from({length:n},(_,i)=>i*ms);
  assert.equal(M.tapTempo(at(500,5)),120);
  assert.equal(M.tapTempo(at(750,4)),80);
  const tropeço=[0,500,1000,1180,1500,2000,2500];
  assert.ok(Math.abs(M.tapTempo(tropeço)-120)<=3,"um toque fora do tempo não puxa o andamento");
  assert.equal(M.tapTempo([0,500,1000,5000]),0,"pausa longa recomeça a contagem");
  assert.equal(M.tapTempo([0]),0);
  assert.equal(M.clampBpm(500),240);assert.equal(M.clampBpm(10),40);
});

test("compasso define quantos cliques e onde fica o acento",()=>{
  assert.deepEqual(M.meterPattern("4/4").clicks,[2,0,0,0]);
  assert.deepEqual(M.meterPattern("3/4").clicks,[2,0,0]);
  const seis=M.meterPattern("6/8");
  assert.equal(seis.perBeat,3,"6/8 conta em dois pulsos de três colcheias");
  assert.deepEqual(seis.clicks,[2,0,0,1,0,0]);
  assert.deepEqual(M.meterPattern("7/8").clicks,[2,0,1,0,1,0,0]);
  assert.deepEqual(M.meterPattern("qualquer").clicks,[2,0,0,0]);
});

test("agenda do show mostra dia, horário, local e quanto falta",()=>{
  const now=new Date(2026,11,16,15,0);
  const s={date:"2026-12-20",time:"21:00",venue:"Bar do Zé"};
  assert.equal(S.showLabel(s,now),"dom 20/12 · 21:00 · Bar do Zé · faltam 4 dias");
  assert.equal(S.daysUntil("2026-12-16",now),0);
  assert.equal(S.countdown(0),"é hoje");assert.equal(S.countdown(1),"amanhã");assert.equal(S.countdown(-1),"foi ontem");
  assert.equal(S.showLabel({date:"2026-12-01"},now),"ter 01/12","show antigo não fica contando dias");
  assert.equal(S.showLabel({venue:"Praça"},now),"Praça");
  assert.equal(S.showLabel({},now),"");
  assert.equal(S.daysUntil("20/12/2026",now),null);
});

test("lembrete de backup só aparece com mudança sem cópia e não insiste",()=>{
  const day=86400000,now=Date.UTC(2026,11,16);
  assert.equal(S.shouldNagBackup({songCount:0,now}),false,"sem música não há o que perder");
  assert.equal(S.shouldNagBackup({songCount:3,now}),true,"nunca exportou");
  assert.equal(S.shouldNagBackup({songCount:3,lastExport:now-5*day,now}),false);
  assert.equal(S.shouldNagBackup({songCount:3,lastExport:now-20*day,exportRevision:7,revision:7,now}),false,"nada mudou desde o backup");
  assert.equal(S.shouldNagBackup({songCount:3,lastExport:now-20*day,exportRevision:7,revision:9,now}),true);
  assert.equal(S.shouldNagBackup({songCount:3,lastExport:now-20*day,nagAt:now-day,now}),false,"no máximo a cada 3 dias");
  assert.match(S.backupMessage(now-20*day,now),/há 20 dias/);
});

test("BPM, compasso e agenda sobrevivem à normalização e as observações não vão no pacote",()=>{
  const song=domain.normalizeSong({title:"X",bpm:96,meter:"6/8"});
  assert.equal(song.bpm,96);assert.equal(song.meter,"6/8");
  assert.equal(domain.normalizeSong({title:"X",meter:"9/9"}).meter,undefined);
  const set=domain.normalizeSetlist({name:"Show",date:"2026-12-20",time:"21:00",venue:"Bar do Zé",showNotes:"contato do contratante",songs:[{title:"X",bpm:96,meter:"6/8"}]});
  assert.equal(set.time,"21:00");assert.equal(set.venue,"Bar do Zé");assert.equal(set.showNotes,"contato do contratante");
  assert.equal(domain.normalizeSetlist({time:"9h"}).time,"");
  const pkg=domain.packageSetlist(set,true);
  assert.equal(pkg.setlist.showNotes,undefined,"observações do show ficam no aparelho");
  assert.equal(pkg.setlist.songs[0].meter,"6/8");
});

test("telas novas estão ligadas: botões, diálogos, atalhos e ganchos",()=>{
  const html=read("index.html"),ui=read("ui.js"),player=read("player.js"),core=read("core.js");
  for(const id of["chordsBtn","chordsDialog","chordPop","songFacts","metroBtn","metroSettingsBtn","metroDialog","pedalBtn","pedalDialog","setlistDate","setlistTime","setlistVenue","setlistShowNotes","setlistShow"])
    assert.match(html,new RegExp(`id="${id}"`),id);
  const order=["chords.js","chords-ui.js","metronome.js","pedals.js","show-info.js","ui.js"].map(f=>html.indexOf(`src="./${f}?`));
  assert.ok(order.every(i=>i>0)&&order.every((v,i)=>!i||v>order[i-1]),"módulos novos carregam antes de ui.js");
  assert.match(ui,/pedalAction\(e\)/,"pedal ensinado passa antes dos atalhos padrão");
  assert.match(ui,/case"m":case"M":/,"M liga o metrônomo");
  assert.match(player,/estante:paper-rendered/);
  assert.match(player,/countInBeforeScroll\(\)/);
  assert.match(player,/stopMetronome\(\)/,"parar tudo também para o metrônomo");
  assert.match(player,/estante:exported/);
  assert.match(core,/tools:"estante:v4:tools"/);
});

test("tocar numa cifra com a música andando só pausa, não abre o desenho",()=>{
  const ui=read("chords-ui.js");
  assert.match(ui,/addEventListener\("pointerdown",\(\)=>\{toqueParouMusica=state\.scrolling\|\|state\.syncing/);
  assert.match(ui,/if\(toqueParouMusica\|\|state\.scrolling\|\|state\.syncing\|\|state\.karaoke\)/);
});
