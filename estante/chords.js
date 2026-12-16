"use strict";
/*
 * Teoria de acordes do Estante: ler o nome da cifra, descobrir o tom da
 * música e montar o desenho do acorde no violão, no ukulele e no teclado.
 *
 * Não depende do DOM nem de nada da página: roda igual no navegador e nos
 * testes (node --test). Desenhar na tela fica em chords-ui.js.
 *
 * Cifra brasileira é a regra, não a exceção: "7M", "m7(b5)", "7(9)", "D4",
 * "Bº" e "5+" aparecem mais que "maj7" ou "sus4". Cada nome lido aqui vira um
 * conjunto de intervalos. O desenho do violão sai de uma tabela conferida (os
 * testes checam nota por nota) e, quando a tabela não cobre, de uma busca que
 * só aceita posições com as notas do acorde.
 */
(function(root){
  const SHARP=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
  const FLAT=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
  const SOLFEGE={C:"Dó",D:"Ré",E:"Mi",F:"Fá",G:"Sol",A:"Lá",B:"Si"};
  // Tons que se escrevem com bemol.
  const FLAT_MAJOR=new Set([5,10,3,8,1]);     // F Bb Eb Ab Db (Gb sai como F#)
  const FLAT_MINOR=new Set([2,7,0,5,10,3]);   // Dm Gm Cm Fm Bbm Ebm

  const mod12=n=>((n%12)+12)%12;
  function noteIndex(name){let i=SHARP.indexOf(name);if(i<0)i=FLAT.indexOf(name);return i}
  function noteName(index,flat){return(flat?FLAT:SHARP)[mod12(index)]}
  function keyName(rootIndex,minor){
    const flat=(minor?FLAT_MINOR:FLAT_MAJOR).has(mod12(rootIndex));
    return noteName(rootIndex,flat)+(minor?"m":"");
  }
  // "F#m" -> "Fá sustenido menor"
  function solfege(name){
    const m=String(name||"").match(/^([A-G])([#b]?)(m?)$/);if(!m)return"";
    return SOLFEGE[m[1]]+(m[2]==="#"?" sustenido":m[2]==="b"?" bemol":"")+(m[3]?" menor":" maior");
  }

  const SHAPE_INTERVALS={"":[0,4,7],m:[0,3,7],"7":[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],mmaj7:[0,3,7,11],sus4:[0,5,7],sus2:[0,2,7],"7sus4":[0,5,7,10],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],aug:[0,4,8],"6":[0,4,7,9],m6:[0,3,7,9],"9":[0,4,7,10,14],m9:[0,3,7,10,14],add9:[0,4,7,14],"69":[0,4,7,9,14],"5":[0,7]};
  const SHAPE_LABEL={"":"maior",m:"menor","7":"com sétima",m7:"menor com sétima",maj7:"com sétima maior",mmaj7:"menor com sétima maior",sus4:"com quarta",sus2:"com segunda","7sus4":"com sétima e quarta",dim:"diminuto",dim7:"diminuto com sétima",m7b5:"meio-diminuto",aug:"aumentado","6":"com sexta",m6:"menor com sexta","9":"com sétima e nona",m9:"menor com sétima e nona",add9:"com nona","69":"com sexta e nona","5":"quinta (power chord)"};

  /*
   * Lê o que vem depois da nota ("m7(b5)", "7M", "4", "º") e devolve os
   * intervalos em semitons a partir da tônica, mais a "forma base" usada
   * para escolher o desenho. Devolve null se sobrar algo que não é cifra.
   */
  function quality(suffix){
    let s=String(suffix||"").replace(/\s+/g,"");
    const ext=[];
    s=s.replace(/\(([^)]*)\)/g,(_,inner)=>{inner.split(/[,/]/).forEach(x=>{if(x)ext.push(x)});return""});
    s=s.replace(/\/(\d+)/g,(_,x)=>{ext.push(x);return""}); // "6/9": a barra aqui não é baixo
    const take=re=>{const m=s.match(re);if(!m)return null;s=s.slice(m[0].length);return m};
    let minor=false,fifth=7,seventh=null,sixth=false,sus=null,power=false;
    const add=new Set();
    if(take(/^ø7?/)){minor=true;fifth=6;seventh=10}
    else if(take(/^(?:dim7|°7|º7|o7)/)){minor=true;fifth=6;seventh=9}
    else if(take(/^[°º]/)){minor=true;fifth=6;seventh=9} // no Brasil "Bº" é a tétrade
    else if(take(/^dim/)){minor=true;fifth=6}
    else if(take(/^(?:min|mi|m)(?!aj)/))minor=true;
    if(take(/^(?:aug|\+)/))fifth=8;
    if(take(/^(?:maj7|Maj7|M7|7M|7\+|Δ7?)/))seventh=11;
    else if(take(/^(?:maj|Maj|M)(?=$|[0-9])/)){/* "CM" = C maior */}
    else if(take(/^7/))seventh=seventh??10;
    else if(take(/^9/)){seventh=10;add.add(14)}
    else if(take(/^11/)){seventh=10;add.add(14);add.add(17)}
    else if(take(/^13/)){seventh=10;add.add(14);add.add(21)}
    if(seventh===11&&take(/^9/))add.add(14);
    if(take(/^6/)){sixth=true;if(take(/^9/))add.add(14)}
    if(take(/^5\+/))fifth=8;
    else if(take(/^5$/))power=true;
    if(take(/^(?:sus2|2)/))sus=2;
    else if(take(/^(?:sus4|sus|4)/))sus=5;
    if(take(/^add(?:9|2)/))add.add(14);
    if(take(/^add(?:11|4)/))add.add(17);
    let alt;while((alt=take(/^([b#+-])(5|9|11|13)/)))ext.push(alt[1]+alt[2]); // C7b9, G7#5
    if(s.length)return null;
    for(const raw of ext){
      const e=raw.replace(/^\+/,"#").replace(/^-/,"b");
      if(e==="7M"||e==="maj7"||e==="M7")seventh=11;
      else if(e==="7")seventh=seventh??10;
      else if(e==="6")sixth=true;
      else if(e==="9"||e==="2")add.add(14);
      else if(e==="b9")add.add(13);
      else if(e==="#9")add.add(15);
      else if(e==="4")sus=sus??5;
      else if(e==="11")add.add(17);
      else if(e==="#11")add.add(18);
      else if(e==="13")add.add(21);
      else if(e==="b13")add.add(20);
      else if(e==="b5")fifth=6;
      else if(e==="#5"||e==="5+")fifth=8;
      else return null;
    }
    const intervals=power?[0,7]:[0,sus??(minor?3:4),fifth];
    if(sixth)intervals.push(9);
    if(seventh!=null)intervals.push(seventh);
    [...add].sort((a,b)=>a-b).forEach(x=>intervals.push(x));
    return{minor:!power&&minor&&sus==null,intervals,shape:shapeKey({minor,fifth,seventh,sixth,sus,power,add})};
  }
  function shapeKey(q){
    if(q.power)return"5";
    if(q.fifth===6&&q.seventh===9)return"dim7";
    if(q.fifth===6&&q.seventh===10&&q.minor)return"m7b5";
    if(q.fifth===6&&q.minor)return"dim";
    if(q.fifth===8&&q.seventh==null&&!q.minor)return"aug";
    if(q.sus===5)return q.seventh===10?"7sus4":"sus4";
    if(q.sus===2)return"sus2";
    if(q.minor){
      if(q.seventh===11)return"mmaj7";
      if(q.seventh===10)return q.add.has(14)?"m9":"m7";
      return q.sixth?"m6":"m";
    }
    if(q.seventh===11)return"maj7";
    if(q.seventh===10)return q.add.has(14)?"9":"7";
    if(q.sixth)return q.add.has(14)?"69":"6";
    return q.add.has(14)?"add9":"";
  }
  const sameSet=(a,b)=>{const x=new Set(a),y=new Set(b);return x.size===y.size&&[...x].every(v=>y.has(v))};

  function parseChord(name){
    const text=String(name||"").trim();
    const m=text.match(/^([A-G])([#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
    if(!m)return null;
    const rootIndex=noteIndex(m[1]+m[2]);if(rootIndex<0)return null;
    const q=quality(m[3]);if(!q)return null;
    const bass=m[4]?noteIndex(m[4]):-1;
    const pcs=[...new Set(q.intervals.map(i=>mod12(rootIndex+i)))];
    const simplified=!sameSet(q.intervals.map(mod12),SHAPE_INTERVALS[q.shape].map(mod12));
    return{name:text,root:rootIndex,rootName:m[1]+m[2],suffix:m[3],bass,bassName:m[4]||"",minor:q.minor,intervals:q.intervals,pcs,shape:q.shape,simplified,label:SHAPE_LABEL[q.shape]||""};
  }
  // Mesmo acorde, só que com as notas da forma base (sem as tensões).
  function baseOf(chord){return{...chord,pcs:SHAPE_INTERVALS[chord.shape].map(i=>mod12(chord.root+i)),simplified:false}}

  /*
   * Tom da música pelas cifras. Cada acorde vota nos 24 tons: soma quando é
   * grau natural do tom, mais quando é o acorde do próprio tom ou a
   * dominante. O primeiro e o último acorde pesam mais, porque a música
   * costuma começar e terminar em casa.
   */
  const MAJOR_DEGREES=[[0,"M"],[2,"m"],[4,"m"],[5,"M"],[7,"M"],[9,"m"],[11,"d"]];
  const MINOR_DEGREES=[[0,"m"],[2,"d"],[3,"M"],[5,"m"],[7,"M"],[7,"m"],[8,"M"],[10,"M"]];
  function chordKind(c){return c.shape==="dim"||c.shape==="m7b5"||c.shape==="dim7"?"d":c.minor?"m":"M"}
  function detectKey(names){
    const chords=(names||[]).map(n=>typeof n==="string"?parseChord(n):n).filter(Boolean);
    if(!chords.length)return null;
    const counts=new Map();
    chords.forEach(c=>{const k=c.root+chordKind(c);counts.set(k,(counts.get(k)||0)+1)});
    let best=null;
    for(let tonic=0;tonic<12;tonic++)for(const minor of[false,true]){
      const degrees=minor?MINOR_DEGREES:MAJOR_DEGREES;let score=0;
      chords.forEach((c,i)=>{
        const rel=mod12(c.root-tonic),kind=chordKind(c);
        const fits=degrees.some(([d,k])=>d===rel&&(k===kind||(k==="d"&&kind==="m")));
        let w=fits?1:-.6;
        if(fits&&rel===0)w+=1.2;
        if(fits&&rel===7)w+=.4;
        if(i===0||i===chords.length-1)w*=fits&&rel===0?2:1.2;
        score+=w;
      });
      score+=(counts.get(tonic+(minor?"m":"M"))||0)*.3;
      if(!best||score>best.score+1e-9)best={root:tonic,minor,score};
    }
    return{root:best.root,minor:best.minor,name:keyName(best.root,best.minor)};
  }

  /*
   * Instrumentos: cordas da mais grave para a mais aguda, em MIDI.
   * Violão E2 A2 D3 G3 B3 E4; ukulele G4 C4 E4 A4 (afinação padrão).
   * null = corda abafada.
   */
  const INSTRUMENTS={
    guitar:{label:"Violão",tuning:[40,45,50,55,59,64],minStrings:3,bassMatters:true},
    ukulele:{label:"Ukulele",tuning:[67,60,64,69],minStrings:4,bassMatters:false}
  };
  const x=null;
  const GUITAR_OPEN={
    C:[x,3,2,0,1,0],D:[x,x,0,2,3,2],G:[3,2,0,0,0,3],Dm:[x,x,0,2,3,1],
    C7:[x,3,2,3,1,0],D7:[x,x,0,2,1,2],G7:[3,2,0,0,0,1],B7:[x,2,1,2,0,2],Dm7:[x,x,0,2,1,1],
    Cmaj7:[x,3,2,0,0,0],Dmaj7:[x,x,0,2,2,2],Fmaj7:[x,x,3,2,1,0],Gmaj7:[3,2,0,0,0,2],
    Dsus4:[x,x,0,2,3,3],Dsus2:[x,x,0,2,3,0],Cadd9:[x,3,2,0,3,0],Gsus4:[3,x,0,0,1,3],
    "D/F#":[2,0,0,2,3,2],"G/B":[x,2,0,0,0,3],"C/G":[3,3,2,0,1,0],"C/E":[0,3,2,0,1,0],"Am/G":[3,0,2,2,1,0],
    "C/B":[x,2,2,0,1,0],"G/F#":[2,2,0,0,0,3],"D/A":[x,0,0,2,3,2],"E/G#":[4,2,2,1,0,0],"A/C#":[x,4,2,2,2,0],"Em/D":[x,x,0,0,0,0]
  };
  // Formas móveis: casas a partir da tônica na 6ª corda (forma de Mi) ou na
  // 5ª (forma de Lá). Com a tônica solta viram os acordes abertos de Mi e Lá.
  const SHAPE_E={"":[0,2,2,1,0,0],m:[0,2,2,0,0,0],"7":[0,2,0,1,0,0],m7:[0,2,0,0,0,0],maj7:[0,x,1,1,0,x],mmaj7:[0,2,1,0,0,0],sus4:[0,2,2,2,0,0],"7sus4":[0,2,0,2,0,0],"6":[0,2,2,1,2,0],m6:[0,2,2,0,2,0],"9":[0,2,0,1,0,2],m9:[0,2,0,0,0,2],add9:[0,2,2,1,0,2],aug:[0,3,2,1,1,0],dim:[0,1,2,0,x,x],dim7:[0,x,-1,0,-1,0],m7b5:[0,1,2,0,3,0],"5":[0,2,2,x,x,x]};
  const SHAPE_A={"":[x,0,2,2,2,0],m:[x,0,2,2,1,0],"7":[x,0,2,0,2,0],m7:[x,0,2,0,1,0],maj7:[x,0,2,1,2,0],mmaj7:[x,0,2,1,1,0],sus4:[x,0,2,2,3,0],sus2:[x,0,2,2,0,0],"7sus4":[x,0,2,0,3,0],"6":[x,0,2,2,2,2],m6:[x,0,2,2,1,2],dim:[x,0,1,2,1,x],dim7:[x,0,1,-1,1,x],m7b5:[x,0,1,0,1,x],aug:[x,0,3,2,2,1],"9":[x,0,-1,0,0,0],m9:[x,0,-2,0,0,0],"69":[x,0,-1,-1,0,0],"5":[x,0,2,2,x,x]};
  const UKE_OPEN={
    C:[0,0,0,3],C7:[0,0,0,1],Cm:[0,3,3,3],Cm7:[3,3,3,3],Cmaj7:[0,0,0,2],Csus4:[0,0,1,3],
    D:[2,2,2,0],D7:[2,2,2,3],Dm:[2,2,1,0],Dm7:[2,2,1,3],Dmaj7:[2,2,2,4],Dsus4:[0,2,3,0],
    E:[1,4,0,2],E7:[1,2,0,2],Em:[0,4,3,2],Em7:[0,2,0,2],
    F:[2,0,1,0],F7:[2,3,1,0],Fm:[1,0,1,3],Fmaj7:[2,4,1,3],
    G:[0,2,3,2],G7:[0,2,1,2],Gm:[0,2,3,1],Gm7:[0,2,1,1],Gmaj7:[0,2,2,2],Gsus4:[0,2,3,3],
    A:[2,1,0,0],A7:[0,1,0,0],Am:[2,0,0,0],Am7:[0,0,0,0],Amaj7:[1,1,0,0],Asus4:[2,2,0,0],
    B:[4,3,2,2],B7:[2,3,2,2],Bm:[4,2,2,2],Bm7:[2,2,2,2],
    Bb:[3,2,1,1],Bb7:[1,2,1,1],Bbm:[3,1,1,1]
  };

  function soundingNotes(frets,tuning){return frets.map((f,i)=>f==null?null:tuning[i]+f)}
  // A digitação toca só notas do acorde, cobre as essenciais (a quinta pode
  // faltar em tétrade) e, no violão, põe no baixo a tônica ou a nota pedida.
  function validVoicing(frets,chord,instrument){
    const notes=soundingNotes(frets,instrument.tuning).filter(n=>n!=null);
    if(notes.length<instrument.minStrings)return false;
    const allowed=new Set(chord.pcs.concat(chord.bass>=0?[chord.bass]:[]));
    if(!notes.every(n=>allowed.has(mod12(n))))return false;
    const have=new Set(notes.map(mod12));
    const fifth=mod12(chord.root+7);
    let needed=chord.pcs.filter(pc=>!(pc===fifth&&chord.pcs.length>3));
    if(needed.length>instrument.tuning.length)needed=needed.slice(0,instrument.tuning.length);
    if(!needed.every(pc=>have.has(pc)))return false;
    if(instrument.bassMatters){
      const low=Math.min(...notes);
      if(mod12(low)!==(chord.bass>=0?chord.bass:chord.root))return false;
    }
    return true;
  }
  function movable(shape,stringIndex,chordRoot){
    const offsets=(stringIndex===0?SHAPE_E:SHAPE_A)[shape];if(!offsets)return null;
    let base=mod12(chordRoot-(stringIndex===0?4:9));
    const lowest=Math.min(...offsets.filter(o=>o!=null));
    if(base+lowest<0)base+=12;
    return offsets.map(o=>o==null?null:base+o);
  }
  function fingersNeeded(frets){
    const fretted=frets.filter(f=>f!=null&&f>0);if(!fretted.length)return 0;
    const low=Math.min(...fretted),atLow=fretted.filter(f=>f===low).length;
    return fretted.length-(atLow>1?atLow-1:0);
  }
  function playable(frets){
    const fretted=frets.filter(f=>f!=null&&f>0);
    if(fretted.length&&Math.max(...fretted)-Math.min(...fretted)>3)return false;
    // Corda abafada só nas pontas: abafar no meio é difícil de tocar limpo.
    const first=frets.findIndex(f=>f!=null);let last=frets.length-1;while(last>=0&&frets[last]==null)last--;
    if(first<0)return false;
    for(let i=first;i<=last;i++)if(frets[i]==null)return false;
    return fingersNeeded(frets)<=4;
  }
  function voicingScore(frets){
    const fretted=frets.filter(f=>f!=null&&f>0);
    const low=fretted.length?Math.min(...fretted):0,span=fretted.length?Math.max(...fretted)-low:0;
    return low*3+span*2+frets.filter(f=>f==null).length*1.5+fingersNeeded(frets);
  }
  // Busca numa janela de 4 casas, só para o que as tabelas não têm.
  function searchVoicing(chord,instrument){
    const n=instrument.tuning.length;let best=null;
    for(let pos=0;pos<=11;pos++){
      const opts=[null,0];for(let f=Math.max(1,pos);f<=pos+3;f++)opts.push(f);
      const frets=new Array(n);
      const walk=i=>{
        if(i===n){
          if(playable(frets)&&validVoicing(frets,chord,instrument)){
            const s=voicingScore(frets);if(!best||s<best.score)best={frets:frets.slice(),score:s};
          }
          return;
        }
        for(const f of opts){frets[i]=f;walk(i+1)}
      };
      walk(0);
      if(best&&pos>=2)break;
    }
    return best?best.frets:null;
  }

  function suffixOf(shape){return shape}
  function tableCandidates(chord,instrumentId){
    const names=[false,true].map(flat=>noteName(chord.root,flat)+suffixOf(chord.shape)+(chord.bass>=0?"/"+noteName(chord.bass,flat):""));
    const table=instrumentId==="guitar"?GUITAR_OPEN:UKE_OPEN;
    const list=names.filter(n=>table[n]).map(n=>table[n]);
    if(instrumentId==="guitar"&&(chord.bass<0||chord.bass===chord.root)){
      [movable(chord.shape,0,chord.root),movable(chord.shape,1,chord.root)]
        .filter(Boolean).sort((a,b)=>voicingScore(a)-voicingScore(b)).forEach(v=>list.push(v));
    }
    return list;
  }
  const cache=new Map();
  /*
   * Desenho do acorde. Tenta, nesta ordem: tabela com todas as notas, busca
   * com todas as notas, e só então a forma base (simplified=true, a tela
   * avisa que é uma versão simplificada).
   */
  function voicing(name,instrumentId="guitar"){
    const key=instrumentId+"|"+name;if(cache.has(key))return cache.get(key);
    const chord=typeof name==="string"?parseChord(name):name;
    const instrument=INSTRUMENTS[instrumentId];
    let frets=null,simplified=false;
    if(chord&&instrument){
      const candidates=tableCandidates(chord,instrumentId);
      frets=candidates.find(v=>validVoicing(v,chord,instrument)&&fingersNeeded(v)<=4)||null;
      if(!frets)frets=searchVoicing(chord,instrument);
      if(!frets&&chord.simplified){
        const base=baseOf(chord);simplified=true;
        frets=candidates.find(v=>validVoicing(v,base,instrument)&&fingersNeeded(v)<=4)||searchVoicing(base,instrument);
      }
      if(!frets&&chord.bass>=0){
        const noBass={...baseOf(chord),bass:-1};simplified=true;
        frets=tableCandidates(noBass,instrumentId).find(v=>validVoicing(v,noBass,instrument))||searchVoicing(noBass,instrument);
      }
    }
    const result=frets?{frets,simplified,instrument:instrumentId,position:diagramPosition(frets)}:null;
    cache.set(key,result);return result;
  }
  // Casa mostrada no topo do diagrama: 1 se tudo cabe nas 4 primeiras casas.
  function diagramPosition(frets){
    const f=frets.filter(v=>v!=null&&v>0);if(!f.length)return 1;
    return Math.max(...f)<=4?1:Math.min(...f);
  }
  // Teclado: baixo (se houver) uma oitava abaixo, acorde a partir de C3.
  function keyboardNotes(name){
    const chord=typeof name==="string"?parseChord(name):name;if(!chord)return null;
    const notes=chord.intervals.map(i=>48+chord.root+i);
    if(chord.bass>=0&&chord.bass!==chord.root)notes.unshift(36+chord.bass);
    return{notes,root:chord.root,bass:chord.bass};
  }
  // Nome do tom depois de subir/descer semitons, com a grafia que o tom usa.
  function shiftKey(keyInfo,semitones){
    if(!keyInfo)return null;
    const rootIndex=mod12(keyInfo.root+semitones);
    return{root:rootIndex,minor:keyInfo.minor,name:keyName(rootIndex,keyInfo.minor)};
  }

  const api={SHARP,FLAT,INSTRUMENTS,GUITAR_OPEN,UKE_OPEN,SHAPE_E,SHAPE_A,SHAPE_INTERVALS,noteIndex,noteName,keyName,solfege,parseChord,detectKey,shiftKey,voicing,validVoicing,playable,keyboardNotes,soundingNotes,movable,fingersNeeded,_clearCache:()=>cache.clear()};
  root.EstanteChords=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
