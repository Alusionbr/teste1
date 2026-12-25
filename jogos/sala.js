"use strict";
/*
 * Sala da mesa — cliente do Supabase sem biblioteca (fetch em /rest/v1/rpc/).
 * Mesmo desenho da sala do Karaokê: quem abriu a mesa manda na partida e publica
 * o estado; os outros aparelhos só PEDEM jogadas. Tabelas no schema "jogos", que a
 * API não expõe; a única porta são as funções public.jogos_* (supabase/001_mesa.sql).
 *
 * A chave aqui é a PUBLICÁVEL, feita para ficar no navegador. Nunca pôr a service_role.
 */
const MESA_URL="https://iowuejrpzoibyidiuvpt.supabase.co";
const MESA_CHAVE="sb_publishable_RJisxh4p6IAXX_nPVtkMeQ__-QcfB8p";
const MESA_ALFABETO="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sem 0/O e 1/I: fácil de ditar
const CODIGO_MESA=/^[A-Z0-9]{6}$/;

async function mesaRpc(fn,corpo,limite=9000){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),limite);
  let r,dados=null;
  try{
    r=await fetch(`${MESA_URL}/rest/v1/rpc/${fn}`,{method:"POST",signal:ctrl.signal,headers:{apikey:MESA_CHAVE,Authorization:"Bearer "+MESA_CHAVE,"Content-Type":"application/json"},body:JSON.stringify(corpo)});
    const t=await r.text();try{dados=t?JSON.parse(t):null}catch{}
  }catch{throw Object.assign(Error("Sem conexão com a sala. Confira a internet."),{rede:true})}
  finally{clearTimeout(timer)}
  if(!r.ok){const bruto=(dados&&dados.message)||`erro ${r.status}`;throw Object.assign(Error(traduzirErroMesa(bruto)),{bruto,status:r.status,rede:r.status>=500})}
  return dados;
}
function traduzirErroMesa(m){
  if(/codigo em uso/.test(m))return "Esse código já está em uso.";
  if(/mesa fechada|mesa nao encontrada/.test(m))return "Essa mesa não está aberta. Confira o código.";
  if(/token/.test(m))return "Este aparelho perdeu a chave da mesa. Abra uma sala nova.";
  if(/muitos comandos/.test(m))return "Calma! Muitas jogadas seguidas. Espere um pouquinho.";
  if(/Could not find the function|PGRST202/.test(m))return "As salas pela internet ainda não foram ativadas no servidor (jogos/supabase/001_mesa.sql). Dá para jogar neste aparelho.";
  return "Falha na sala: "+m;
}
const novoCodigoMesa=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(b=>MESA_ALFABETO[b%MESA_ALFABETO.length]).join("");
const linkDaMesa=codigo=>`${location.href.split("#")[0].split("?")[0].replace(/index\.html$/,"")}?mesa=${codigo}`;

/*
 * Segredos (cartas e objetivo) viajam no estado da sala, que todos baixam. Por isso
 * vão cifrados com uma chave que cada aparelho cria e manda só para quem abriu a mesa.
 */
const b64={de:b=>btoa(String.fromCharCode(...b)),para:s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
const chaveAes=(txt,uso)=>crypto.subtle.importKey("raw",b64.para(txt),"AES-GCM",false,[uso]);
const novaChave=()=>b64.de(crypto.getRandomValues(new Uint8Array(32)));
async function cifrar(obj,chave){const iv=crypto.getRandomValues(new Uint8Array(12)),d=await crypto.subtle.encrypt({name:"AES-GCM",iv},await chaveAes(chave,"encrypt"),new TextEncoder().encode(JSON.stringify(obj)));return{i:b64.de(iv),d:b64.de(new Uint8Array(d))}}
async function decifrar(x,chave){return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:b64.para(x.i)},await chaveAes(chave,"decrypt"),b64.para(x.d))))}
