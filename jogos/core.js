"use strict";
/*
 * Núcleo da Mesa de Jogos: versão, utilidades, preferências do aparelho e avisos.
 *
 * APP_VERSION anda junto com VERSION (sw.js), com o data-version e com os ?v= do
 * index.html. Alterou qualquer arquivo, suba todos: tests/contratos.test.js confere.
 */
const APP_VERSION="1.0.0";
const $=id=>document.getElementById(id);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hexAleatorio=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,"0")).join("");
const uid=p=>`${p}-${hexAleatorio(8)}`;
const corHex=id=>(CORES.find(c=>c.id===id)||CORES[0]).hex;

// Junta métodos e getters num objeto. (Object.assign copiaria o VALOR do getter, congelado.)
const expor=(alvo,partes)=>Object.defineProperties(alvo,Object.getOwnPropertyDescriptors(partes));

/* ------------------------------------------------- guardado neste aparelho */
function lerLocal(chave,padrao=null){try{const v=JSON.parse(localStorage.getItem(chave)||"null");return v===null?padrao:v}catch{return padrao}}
let avisouCheio=false;
function gravarLocal(chave,v){
  try{v===null?localStorage.removeItem(chave):localStorage.setItem(chave,JSON.stringify(v));return true}
  catch(e){if(!avisouCheio){avisouCheio=true;notify("O navegador não deixou guardar a partida neste aparelho. Se fechar a página, ela se perde.")}return false}
}
const PREFS_PADRAO={nome:"",cor:"",som:true,qualidade:"auto",velocidade:1,seguir:true,controle:false};
const prefs={...PREFS_PADRAO,...lerLocal("jogos:prefs",{})};
function mudarPrefs(p){Object.assign(prefs,p);gravarLocal("jogos:prefs",prefs)}
// Id anônimo do aparelho: só separa um celular do outro. Nunca é publicado na sala.
function idDoAparelho(){let id=lerLocal("jogos:aparelho","");if(!/^[a-z0-9-]{8,40}$/.test(id)){id="ap-"+hexAleatorio(12);gravarLocal("jogos:aparelho",id)}return id}
// O que aparece na sala no lugar do id: ninguém consegue se passar por outro olhando o estado.
async function etiquetaDoAparelho(id){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("jogos:"+id));return[...new Uint8Array(h)].slice(0,6).map(b=>b.toString(16).padStart(2,"0")).join("")}

/* ------------------------------------------------------------------ avisos */
let avisoTimer=0;
function notify(msg,ok=false,acao=null){
  const host=$("aviso");if(!host)return;
  host.textContent="";clearTimeout(avisoTimer);if(!msg)return;
  const b=document.createElement("div");b.className="aviso"+(ok?" ok":"");b.setAttribute("role",ok?"status":"alert");b.textContent=msg;
  if(acao){const x=document.createElement("button");x.type="button";x.textContent=acao.label;x.onclick=()=>{host.textContent="";acao.run()};b.append(" ",x)}
  host.append(b);avisoTimer=setTimeout(()=>{host.textContent=""},acao?9000:ok?3200:5200);
}

/* -------------------------------------------------------- tela sempre acesa */
let wakeLock=null;
async function manterAcesa(){if(wakeLock||!("wakeLock" in navigator)||document.hidden)return;try{wakeLock=await navigator.wakeLock.request("screen");wakeLock.addEventListener("release",()=>{wakeLock=null})}catch{}}
function deixarApagar(){if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null}}
