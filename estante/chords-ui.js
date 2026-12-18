"use strict";
/*
 * Acordes na tela: cada cifra da letra vira um alvo de toque, o dicionário da
 * música mostra os desenhos no violão, no ukulele ou no teclado, e o controle
 * de Tom passa a dizer o nome do tom ("A", "Bm +2") em vez de só um número.
 *
 * A teoria (ler a cifra, achar o tom, montar o desenho) está em chords.js.
 * Aqui é só desenhar e decidir quando abrir.
 *
 * Princípio 11 continua valendo: tocar na letra com a rolagem ou a sincronia
 * andando só pausa. O desenho do acorde só abre com a música parada — no
 * palco, encostar o dedo numa cifra por acidente não pode cobrir a letra.
 */
const CHORD_INSTRUMENTS=[["guitar","Violão"],["ukulele","Ukulele"],["keyboard","Teclado"]];

// Linha de cifra com cada acorde num <span>: o espaçamento (white-space:pre)
// continua o mesmo, só ganha o alvo de toque.
function fillChordLine(el,text){
  el.textContent="";
  String(text).split(/(\s+)/).forEach(part=>{
    if(!part)return;
    if(/\S/.test(part)&&EstanteChords.parseChord(part)){
      const tok=document.createElement("span");tok.className="chordTok";tok.dataset.chord=part;tok.textContent=part;el.appendChild(tok);
    }else el.appendChild(document.createTextNode(part));
  });
}

// Acordes escritos na letra (sem transpor), na ordem em que aparecem.
function chordsInLines(lines){
  const out=[];
  (lines||[]).forEach(l=>{if(l.type!=="chord")return;String(l.text).split(/\s+/).forEach(t=>{if(t&&EstanteChords.parseChord(t))out.push(t)})});
  return out;
}
function chordsInSong(song){
  if(!song)return[];
  const text=song.lyrics||(song.synced?parseLRC(song.synced).map(x=>x.text).join("\n"):"");
  return chordsInLines(String(text).split(/\r?\n/).map(classify));
}
// Tom original da letra (como veio da fonte), pelas cifras.
let currentKeyInfo=null;
function detectSongKey(){currentKeyInfo=EstanteChords.detectKey(chordsInLines(state.lines));return currentKeyInfo}
// Tom em que a música soa com a transposição escolhida: é o que a banda ouve.
function soundingKey(){return currentKeyInfo?EstanteChords.shiftKey(currentKeyInfo,state.key||0):null}
// Nome do tom de uma música salva, para a impressão e a lista.
function songKeyName(song){
  const info=EstanteChords.detectKey(chordsInSong(song));
  return info?EstanteChords.shiftKey(info,song.key||0).name:"";
}
function keyLabel(){
  const k=state.key||0,sounding=soundingKey();
  if(!sounding)return(k>0?"+":"")+k;
  return k?`${sounding.name} ${k>0?"+":""}${k}`:sounding.name;
}
function updateKeyTitle(){
  const out=$("keyOut"),sounding=soundingKey();if(!out)return;
  out.title=sounding?`Tom ${sounding.name} (${EstanteChords.solfege(sounding.name)})${currentKeyInfo&&state.key?` · original ${currentKeyInfo.name}`:""}`:"Transposição em semitons";
}

// Linha de detalhes abaixo do artista: tom, BPM, compasso, capo, duração.
function renderSongFacts(){
  const el=$("songFacts"),song=state.current;if(!el)return;
  if(!song){el.hidden=true;return}
  const facts=[],sounding=soundingKey();
  if(sounding)facts.push(`Tom ${sounding.name}`);
  if(song.bpm)facts.push(`${song.bpm} BPM`);
  if(song.meter)facts.push(song.meter);
  if(state.capo)facts.push(`Capo ${state.capo}`);
  if(song.duration)facts.push(fmt(song.duration));
  el.textContent=facts.join(" · ");el.hidden=!facts.length;
}

/* ---------- desenhos ---------- */
function chordSvgEscape(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function fretDiagramSvg(v,strings){
  const n=strings,W=n===6?96:72,gap=(W-16)/(n-1),top=22,fretH=17,rows=4,left=8;
  const pos=v.position;
  let s=`<svg class="chordSvg" viewBox="0 0 ${W+18} ${top+rows*fretH+8}" role="img" aria-hidden="true">`;
  if(pos===1)s+=`<rect x="${left}" y="${top-3}" width="${W-16}" height="3" fill="currentColor"/>`;
  else s+=`<text x="${W+2}" y="${top+fretH*.7}" font-size="10" fill="currentColor">${pos}ª</text>`;
  for(let r=0;r<=rows;r++)s+=`<line x1="${left}" x2="${left+W-16}" y1="${top+r*fretH}" y2="${top+r*fretH}" stroke="currentColor" stroke-opacity=".45"/>`;
  for(let i=0;i<n;i++)s+=`<line x1="${left+i*gap}" x2="${left+i*gap}" y1="${top}" y2="${top+rows*fretH}" stroke="currentColor" stroke-opacity=".7"/>`;
  // Pestana: a casa mais baixa pressionada em várias cordas seguidas até a aguda.
  const fretted=v.frets.filter(f=>f!=null&&f>0),low=fretted.length?Math.min(...fretted):0;
  const barreFrom=v.frets.findIndex(f=>f===low);
  const barre=low>0&&v.frets.filter(f=>f===low).length>1&&v.frets.slice(barreFrom).every(f=>f==null||f>=low);
  if(barre){const last=v.frets.length-1-[...v.frets].reverse().findIndex(f=>f===low);const y=top+(low-pos+.5)*fretH;s+=`<rect x="${left+barreFrom*gap-5}" y="${y-5}" width="${(last-barreFrom)*gap+10}" height="10" rx="5" fill="var(--accent)"/>`}
  v.frets.forEach((f,i)=>{
    const x=left+i*gap;
    if(f==null)s+=`<text x="${x}" y="${top-7}" font-size="10" text-anchor="middle" fill="currentColor" fill-opacity=".7">×</text>`;
    else if(f===0)s+=`<circle cx="${x}" cy="${top-10}" r="3.2" fill="none" stroke="currentColor"/>`;
    else if(!(barre&&f===low))s+=`<circle cx="${x}" cy="${top+(f-pos+.5)*fretH}" r="5.2" fill="var(--accent)"/>`;
  });
  return s+"</svg>";
}
function keyboardSvg(info){
  const start=info.notes[0]<48?36:48,white=[0,2,4,5,7,9,11],whites=[];
  for(let n=start;n<start+24;n++)if(white.includes(n%12))whites.push(n);
  const w=11,h=48,on=new Set(info.notes);
  let s=`<svg class="chordSvg keys" viewBox="0 0 ${whites.length*w+2} ${h+2}" role="img" aria-hidden="true">`;
  whites.forEach((n,i)=>{s+=`<rect x="${1+i*w}" y="1" width="${w}" height="${h}" rx="2" fill="${on.has(n)?"var(--accent)":"var(--paper,#fff)"}" stroke="currentColor" stroke-opacity=".5"/>`});
  whites.forEach((n,i)=>{const b=n+1;if(white.includes(b%12)||b>=start+24)return;s+=`<rect x="${1+i*w+w*.65}" y="1" width="${w*.7}" height="${h*.6}" rx="1.5" fill="${on.has(b)?"var(--accent)":"currentColor"}"/>`});
  return s+"</svg>";
}
// Desenho de um acorde para o instrumento escolhido. Os nomes da letra já
// vêm com o capo descontado (são as formas que a mão faz); o teclado não tem
// capo, então toca o acorde que soa.
function chordDiagramHtml(name,instrument){
  if(instrument==="keyboard"){
    const sounding=transposeLine(name,state.capo||0).trim();
    const info=EstanteChords.keyboardNotes(sounding);
    return info?{svg:keyboardSvg(info),name:sounding,simplified:false}:null;
  }
  const v=EstanteChords.voicing(name,instrument);
  return v?{svg:fretDiagramSvg(v,instrument==="guitar"?6:4),name,simplified:v.simplified}:null;
}
function chordCardHtml(name,instrument){
  const parsed=EstanteChords.parseChord(name),d=chordDiagramHtml(name,instrument);
  const label=parsed?parsed.label+(parsed.bass>=0?` com baixo em ${parsed.bassName}`:""):"";
  return`<figure class="chordCard"><figcaption><b>${chordSvgEscape(d?d.name:name)}</b><small>${chordSvgEscape(label)}</small></figcaption>${d?d.svg:`<p class="chordMissing">Sem desenho</p>`}${d&&d.simplified?`<small class="chordSimplified">forma simplificada</small>`:""}</figure>`;
}
function chordInstrument(){const i=toolPref("chordInstrument","guitar");return CHORD_INSTRUMENTS.some(x=>x[0]===i)?i:"guitar"}

/* ---------- dicionário da música ---------- */
function renderChordsDialog(){
  const inst=chordInstrument();
  $("chordTabs").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.instrument===inst));
  const shift=chordShift(),seen=new Set(),names=[];
  chordsInLines(state.lines).forEach(c=>{const shown=transposeLine(c,shift).trim();if(!seen.has(shown)){seen.add(shown);names.push(shown)}});
  const sounding=soundingKey();
  const parts=[];
  if(sounding)parts.push(`Tom: <b>${sounding.name}</b> (${EstanteChords.solfege(sounding.name)})`);
  if(currentKeyInfo&&state.key)parts.push(`original em ${currentKeyInfo.name}`);
  if(state.capo&&sounding&&inst!=="keyboard")parts.push(`capo na ${state.capo}ª casa, formas de ${EstanteChords.shiftKey(sounding,-state.capo).name}`);
  $("chordsKey").innerHTML=parts.join(" · ")||"Sem cifras nesta letra.";
  $("chordsGrid").innerHTML=names.length?names.map(n=>chordCardHtml(n,inst)).join(""):`<p class="chordMissing">Esta letra não tem linhas de cifra. Use <b>Editar letra</b> para escrever os acordes acima dos versos.</p>`;
}
function openChordsDialog(){if(!state.current)return;renderChordsDialog();$("chordsDialog").showModal()}

/* ---------- toque na cifra ---------- */
let toqueParouMusica=false;
function closeChordPop(){const pop=$("chordPop");if(pop)pop.hidden=true}
function openChordPop(tok){
  const pop=$("chordPop"),inst=chordInstrument();
  pop.innerHTML=chordCardHtml(tok.dataset.chord,inst);
  const all=document.createElement("button");all.type="button";all.textContent="Todos os acordes";
  all.onclick=()=>{closeChordPop();openChordsDialog()};pop.appendChild(all);
  pop.hidden=false;
  const r=tok.getBoundingClientRect(),pw=pop.offsetWidth,ph=pop.offsetHeight;
  const left=Math.max(8,Math.min(innerWidth-pw-8,r.left+r.width/2-pw/2));
  const below=r.bottom+8+ph<innerHeight;
  pop.style.left=left+"px";pop.style.top=(below?r.bottom+8:Math.max(8,r.top-ph-8))+"px";
}
$("paperViewport").addEventListener("pointerdown",()=>{toqueParouMusica=state.scrolling||state.syncing||state.karaoke||EstanteBacking.isFollowing()},true);
$("paperViewport").addEventListener("click",e=>{
  const tok=e.target.closest&&e.target.closest(".chordTok");
  if(!tok||document.body.classList.contains("selectingLyrics"))return;
  if(toqueParouMusica||state.scrolling||state.syncing||state.karaoke){toqueParouMusica=false;return}
  e.stopPropagation();openChordPop(tok);
},true);
document.addEventListener("pointerdown",e=>{const pop=$("chordPop");if(pop&&!pop.hidden&&!pop.contains(e.target)&&!(e.target.closest&&e.target.closest(".chordTok")))closeChordPop()});
$("paperViewport").addEventListener("scroll",closeChordPop,{passive:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeChordPop()});

$("chordsBtn").onclick=openChordsDialog;
$("chordTabs").addEventListener("click",e=>{const b=e.target.closest("button[data-instrument]");if(!b)return;setToolPref("chordInstrument",b.dataset.instrument);renderChordsDialog()});

// Depois de desenhar a letra: descobre o tom e atualiza o cabeçalho.
window.addEventListener("estante:paper-rendered",()=>{
  detectSongKey();closeChordPop();
  $("chordsBtn").disabled=!state.current;
  $("keyOut").textContent=keyLabel();updateKeyTitle();renderSongFacts();
});
window.addEventListener("estante:controls-updated",()=>{updateKeyTitle();renderSongFacts()});
