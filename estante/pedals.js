"use strict";
/*
 * Pedaleira configurável.
 *
 * Pedais Bluetooth de virar página mandam teclas diferentes conforme o
 * modelo (Page Down, seta, Espaço, até letras). Os atalhos de sempre
 * continuam valendo; aqui o músico ensina ao Estante o que cada pedal faz:
 * toca em "Ensinar" ao lado da ação e pisa no pedal.
 *
 * O mapa é do aparelho (toolPref "pedalMap"), não da música: o pedal é o
 * mesmo em qualquer repertório. Tecla ensinada aqui tem prioridade sobre o
 * atalho padrão, menos no karaokê, que tem teclas próprias (ui.js).
 */
const PEDAL_ACTIONS=[
  ["scroll","Rolar / pausar",()=>toggleScroll()],
  ["next","Próxima música",()=>jumpSong(1)],
  ["prev","Música anterior",()=>jumpSong(-1)],
  ["pageDown","Descer meia tela",()=>$("paperViewport").scrollBy({top:$("paperViewport").clientHeight*.5,behavior:"smooth"})],
  ["pageUp","Subir meia tela",()=>$("paperViewport").scrollBy({top:-$("paperViewport").clientHeight*.5,behavior:"smooth"})],
  ["faster","Rolar mais rápido",()=>changeSpeed(2)],
  ["slower","Rolar mais devagar",()=>changeSpeed(-2)],
  ["sync","Sincronia (letra com tempo)",()=>toggleSync()],
  ["metro","Metrônomo",()=>toggleMetronome()],
  ["stage","Modo palco",()=>$("stageBtn").click()],
  ["top","Voltar ao topo",()=>$("topBtn").click()]
];
const KEY_NAMES={" ":"Espaço",ArrowUp:"↑",ArrowDown:"↓",ArrowLeft:"←",ArrowRight:"→",PageUp:"Page Up",PageDown:"Page Down",Enter:"Enter",Home:"Home",End:"End",Tab:"Tab",Backspace:"Apagar",AudioVolumeUp:"Volume +",AudioVolumeDown:"Volume −",MediaPlayPause:"Play/Pause",MediaTrackNext:"Próxima faixa",MediaTrackPrevious:"Faixa anterior"};
function pedalKey(e){return e.key.length===1?e.key.toLowerCase():e.key}
function pedalKeyName(key){return KEY_NAMES[key]||(key.length===1?key.toUpperCase():key)}
function pedalMap(){const m=toolPref("pedalMap",{});return m&&typeof m==="object"?m:{}}

// Chamado pelo keydown de ui.js. Devolve true quando a tecla era de um pedal
// ensinado e já foi tratada.
function pedalAction(e){
  if(e.ctrlKey||e.metaKey||e.altKey)return false;
  const map=pedalMap(),key=pedalKey(e);
  const id=Object.keys(map).find(action=>map[action]===key);if(!id)return false;
  const action=PEDAL_ACTIONS.find(a=>a[0]===id);if(!action)return false;
  e.preventDefault();action[2]();return true;
}

let pedalLearning=null;
function renderPedalDialog(){
  const map=pedalMap(),list=$("pedalList");list.textContent="";
  PEDAL_ACTIONS.forEach(([id,label])=>{
    const row=document.createElement("div");row.className="pedalRow"+(pedalLearning===id?" learning":"");
    const name=document.createElement("span");name.textContent=label;
    const key=document.createElement("kbd");key.textContent=pedalLearning===id?"Pise no pedal…":map[id]?pedalKeyName(map[id]):"padrão";
    if(!map[id]&&pedalLearning!==id)key.className="muted";
    const learn=document.createElement("button");learn.type="button";learn.textContent=pedalLearning===id?"Cancelar":"Ensinar";
    learn.onclick=()=>{pedalLearning=pedalLearning===id?null:id;renderPedalDialog()};
    const clear=document.createElement("button");clear.type="button";clear.textContent="×";clear.title="Voltar ao padrão";clear.setAttribute("aria-label",`Esquecer a tecla de ${label}`);clear.hidden=!map[id];
    clear.onclick=()=>{const m=pedalMap();delete m[id];setToolPref("pedalMap",m);renderPedalDialog()};
    row.append(name,key,learn,clear);list.appendChild(row);
    if(pedalLearning===id)requestAnimationFrame(()=>learn.focus());
  });
}
// Enquanto ensina, a próxima tecla é do pedal: não fecha o diálogo, não rola.
// Escuta no documento (captura): ao redesenhar a lista o botão tocado sai da
// tela e o foco cai no body, fora do diálogo — a tecla do pedal chega lá.
document.addEventListener("keydown",e=>{
  if(!pedalLearning||!$("pedalDialog").open)return;
  if(["Shift","Control","Alt","Meta"].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==="Escape"){pedalLearning=null;renderPedalDialog();return}
  const key=pedalKey(e),m=pedalMap();
  Object.keys(m).forEach(id=>{if(m[id]===key)delete m[id]}); // um pedal, uma ação
  m[pedalLearning]=key;setToolPref("pedalMap",m);
  const label=PEDAL_ACTIONS.find(a=>a[0]===pedalLearning)[1];
  pedalLearning=null;renderPedalDialog();
  $("pedalStatus").textContent=`${pedalKeyName(key)} agora faz: ${label}.`;
},true);
$("pedalDialog").addEventListener("close",()=>{pedalLearning=null});
$("pedalBtn").onclick=()=>{pedalLearning=null;$("pedalStatus").textContent="";renderPedalDialog();$("pedalDialog").showModal()};
$("pedalResetBtn").onclick=()=>{setToolPref("pedalMap",{});pedalLearning=null;renderPedalDialog();$("pedalStatus").textContent="Todos os pedais voltaram ao padrão."};
