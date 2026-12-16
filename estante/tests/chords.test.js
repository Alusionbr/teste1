"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const C=require("../chords.js");

const pcsOf=(frets,tuning)=>C.soundingNotes(frets,tuning).filter(n=>n!=null).map(n=>n%12);

test("lê cifra brasileira e a internacional como o mesmo acorde",()=>{
  const same=[["C7M","Cmaj7"],["Am7(b5)","Am7b5"],["Bº","Bdim7"],["D4","Dsus4"],["G7(4)","G7sus4"],["C5+","Caug"],["E7(9)","E9"],["C6(9)","C69"],["Am(7M)","AmM7"]];
  for(const[br,intl]of same){
    const a=C.parseChord(br),b=C.parseChord(intl);
    assert.ok(a,br);assert.ok(b,intl);
    assert.deepEqual(new Set(a.pcs),new Set(b.pcs),`${br} = ${intl}`);
    assert.equal(a.shape,b.shape,`${br} e ${intl} usam o mesmo desenho`);
  }
  assert.deepEqual(C.parseChord("C").pcs,[0,4,7]);
  assert.deepEqual(C.parseChord("F#m").pcs,[6,9,1]);
  assert.equal(C.parseChord("A7/C#").bassName,"C#");
  assert.equal(C.parseChord("D/F#").bass,6);
  assert.equal(C.parseChord("G7(13)").simplified,true,"tensão fora da forma base é marcada");
  for(const bad of ["H","Refrão","x2","Cxyz","(2x)"])assert.equal(C.parseChord(bad),null,bad);
});

test("tabelas de violão e ukulele tocam só notas do acorde, com o baixo certo",()=>{
  const g=C.INSTRUMENTS.guitar,u=C.INSTRUMENTS.ukulele;
  for(const[name,frets]of Object.entries(C.GUITAR_OPEN)){
    const chord=C.parseChord(name);assert.ok(chord,name);
    assert.ok(C.validVoicing(frets,chord,g),`violão ${name} ${JSON.stringify(frets)} toca ${pcsOf(frets,g.tuning)}`);
  }
  for(const[name,frets]of Object.entries(C.UKE_OPEN)){
    const chord=C.parseChord(name);assert.ok(chord,name);
    assert.ok(C.validVoicing(frets,chord,u),`ukulele ${name} ${JSON.stringify(frets)}`);
  }
});

test("formas móveis de Mi e de Lá funcionam em todas as 12 tônicas",()=>{
  const g=C.INSTRUMENTS.guitar;
  for(const table of[C.SHAPE_E,C.SHAPE_A])for(const shape of Object.keys(table))for(let root=0;root<12;root++){
    const name=C.SHARP[root]+(shape==="mmaj7"?"m(7M)":shape==="m7b5"?"m7(b5)":shape==="69"?"6(9)":shape==="5"?"5":shape);
    const chord=C.parseChord(name);assert.ok(chord,name);
    const frets=C.movable(shape,table===C.SHAPE_E?0:1,root);
    assert.ok(frets.every(f=>f==null||f>=0),`${name} sem casa negativa`);
    assert.ok(C.validVoicing(frets,chord,g),`${name} na forma de ${table===C.SHAPE_E?"Mi":"Lá"}: ${JSON.stringify(frets)}`);
  }
});

test("todo acorde comum tem desenho válido nos dois instrumentos de corda",()=>{
  const suffixes=["","m","7","m7","7M","m7(b5)","º","4","7(4)","9","7(9)","m6","6","add9","sus2","5+","dim"];
  for(let root=0;root<12;root++)for(const suffix of suffixes){
    const name=C.FLAT[root]+suffix,chord=C.parseChord(name);
    for(const inst of["guitar","ukulele"]){
      const v=C.voicing(name,inst);
      assert.ok(v,`${name} no ${inst}`);
      const target=v.simplified?{...chord,pcs:C.SHAPE_INTERVALS[chord.shape].map(i=>(chord.root+i)%12)}:chord;
      assert.ok(C.validVoicing(v.frets,target,C.INSTRUMENTS[inst]),`${name} no ${inst}: ${JSON.stringify(v.frets)}`);
      if(inst==="guitar")assert.ok(C.fingersNeeded(v.frets)<=4,`${name} cabe em quatro dedos`);
    }
  }
});

test("acordes abertos de sempre saem no desenho que todo violonista conhece",()=>{
  const open={C:[null,3,2,0,1,0],G:[3,2,0,0,0,3],D:[null,null,0,2,3,2],A:[null,0,2,2,2,0],E:[0,2,2,1,0,0],Am:[null,0,2,2,1,0],Em:[0,2,2,0,0,0],Dm:[null,null,0,2,3,1],F:[1,3,3,2,1,1],"D/F#":[2,0,0,2,3,2]};
  for(const[name,frets]of Object.entries(open))assert.deepEqual(C.voicing(name).frets,frets,name);
});

test("baixo invertido sem desenho próprio cai na forma sem baixo e avisa",()=>{
  const v=C.voicing("Bbm7/Ab");
  assert.ok(v);
  const chord=C.parseChord("Bbm7/Ab");
  const low=Math.min(...C.soundingNotes(v.frets,C.INSTRUMENTS.guitar.tuning).filter(n=>n!=null));
  assert.ok(low%12===chord.bass||v.simplified,"ou o baixo é o pedido, ou o desenho é marcado como simplificado");
});

test("descobre o tom pelas cifras e escreve com a grafia do tom",()=>{
  assert.equal(C.detectKey(["G","D","Em","C","G"]).name,"G");
  assert.equal(C.detectKey(["Am","F","C","G","Am"]).name,"Am");
  assert.equal(C.detectKey(["F","Bb","C7","F"]).name,"F");
  assert.equal(C.detectKey(["Em","C","G","D","Em"]).name,"Em");
  assert.equal(C.detectKey(["Dm","Gm","A7","Dm"]).name,"Dm");
  assert.equal(C.detectKey(["E","B7","A","E"]).name,"E");
  assert.equal(C.detectKey(["Eb","Ab","Bb7","Eb"]).name,"Eb");
  assert.equal(C.detectKey([]),null);
  assert.equal(C.shiftKey({root:9,minor:true},1).name,"Bbm");
  assert.equal(C.shiftKey({root:7,minor:false},-1).name,"F#");
  assert.equal(C.solfege("F#m"),"Fá sustenido menor");
  assert.equal(C.solfege("Bb"),"Si bemol maior");
});

test("teclado põe o baixo uma oitava abaixo do acorde",()=>{
  const k=C.keyboardNotes("C/E");
  assert.equal(k.notes[0]%12,4);assert.ok(k.notes[0]<k.notes[1]);
  assert.deepEqual(C.keyboardNotes("Am").notes.map(n=>n%12),[9,0,4]);
});
