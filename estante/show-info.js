"use strict";
/*
 * Agenda do show e lembrete de backup.
 *
 * Cada repertório pode ter data, horário, local e observações (camarim,
 * horário de passagem de som, contato do contratante). Isso aparece no
 * resumo do repertório ("sáb 20/12 · 21:00 · Bar do Zé · faltam 4 dias"),
 * na lista de repertórios e na impressão. Não vai no link compartilhado:
 * o link leva só as músicas.
 *
 * Backup: os repertórios moram só no aparelho (princípio 3, dado é
 * sagrado). Se o aparelho some, some o trabalho. O Estante lembra de
 * exportar quando há mudança sem backup há mais de 14 dias, no máximo uma
 * vez a cada 3 dias, e nunca exporta sozinho.
 */
(function(root){
  const DAY=86400000;
  const WEEKDAYS=["dom","seg","ter","qua","qui","sex","sáb"];
  function parseDate(text){
    const m=String(text||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;
    const d=new Date(+m[1],+m[2]-1,+m[3]);return isNaN(d)?null:d;
  }
  function startOfDay(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate())}
  function daysUntil(dateText,now=new Date()){
    const d=parseDate(dateText);if(!d)return null;
    return Math.round((startOfDay(d)-startOfDay(now))/DAY);
  }
  function countdown(days){
    if(days==null)return"";
    if(days===0)return"é hoje";
    if(days===1)return"amanhã";
    if(days>1)return`faltam ${days} dias`;
    if(days===-1)return"foi ontem";
    return`foi há ${-days} dias`;
  }
  function shortDate(dateText){
    const d=parseDate(dateText);if(!d)return"";
    return`${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;
  }
  // "sáb 20/12 · 21:00 · Bar do Zé · faltam 4 dias"
  function showLabel(setlist,now=new Date()){
    if(!setlist)return"";
    const parts=[];
    if(setlist.date)parts.push(shortDate(setlist.date));
    if(setlist.time)parts.push(setlist.time);
    if(setlist.venue)parts.push(setlist.venue);
    const days=daysUntil(setlist.date,now);
    if(days!=null&&days>=-1)parts.push(countdown(days));
    return parts.filter(Boolean).join(" · ");
  }
  function shouldNagBackup({songCount=0,lastExport=0,exportRevision=null,revision=null,nagAt=0,now=Date.now()}){
    if(!songCount)return false;
    if(revision!=null&&exportRevision!=null&&revision===exportRevision)return false;
    if(lastExport&&now-lastExport<14*DAY)return false;
    if(nagAt&&now-nagAt<3*DAY)return false;
    return true;
  }
  function backupMessage(lastExport,now=Date.now()){
    if(!lastExport)return"Seus repertórios só estão neste aparelho e ainda não têm cópia. Exporte um backup e guarde o arquivo em outro lugar.";
    const days=Math.floor((now-lastExport)/DAY);
    return`O último backup dos repertórios foi há ${days} dias e houve mudanças desde então.`;
  }
  const api={parseDate,daysUntil,countdown,shortDate,showLabel,shouldNagBackup,backupMessage};
  root.EstanteShow=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);

if(typeof document!=="undefined"){
  const S=globalThis.EstanteShow;
  function fillShowFields(setlist){
    $("setlistDate").value=setlist&&setlist.date||"";
    $("setlistTime").value=setlist&&setlist.time||"";
    $("setlistVenue").value=setlist&&setlist.venue||"";
    $("setlistShowNotes").value=setlist&&setlist.showNotes||"";
  }
  function applyShowFields(id){
    const s=state.setlists.find(x=>x.id===id);if(!s)return;
    s.date=$("setlistDate").value||"";
    s.time=$("setlistTime").value||"";
    s.venue=$("setlistVenue").value.trim().slice(0,80);
    s.showNotes=$("setlistShowNotes").value.trim().slice(0,1000);
    saveSetlists();
  }
  function renderSetlistShow(){
    const el=$("setlistShow");if(!el)return;
    const s=activeSetlist(),showing=state.tab==="setlist"||state.tab==="rehearsal";
    const label=showing?S.showLabel(s):"";
    el.hidden=!label;if(!label)return;
    el.textContent="";
    const days=S.daysUntil(s.date);
    const line=document.createElement("button");line.type="button";line.className="showLine"+(days!=null&&days>=0&&days<=2?" soon":"");
    line.textContent=label;line.title="Editar data, local e observações do show";
    line.onclick=()=>askSetlistName("rename","Editar repertório",s.name);
    el.appendChild(line);
    if(s.showNotes){const n=document.createElement("small");n.textContent=s.showNotes;el.appendChild(n)}
  }
  // Na lista de repertórios: "Bar do Zé (14) · sáb 20/12".
  function setlistOptionSuffix(s){const d=S.shortDate(s.date);return d?` · ${d}`:""}

  function markExported(){
    setToolPref("lastExport",Date.now());
    setToolPref("exportRevision",state.workspace?.revision??null);
  }
  function checkBackup(){
    const songCount=state.setlists.reduce((n,s)=>n+s.songs.filter(x=>x.kind!=="note").length,0);
    const info={songCount,lastExport:toolPref("lastExport",0),exportRevision:toolPref("exportRevision",null),revision:state.workspace?.revision??null,nagAt:toolPref("backupNagAt",0)};
    if(!S.shouldNagBackup(info))return;
    setToolPref("backupNagAt",Date.now());
    notify(S.backupMessage(info.lastExport),false,{label:"Exportar agora",run:()=>{exportSetlist();notify("Backup exportado. Guarde o arquivo fora deste aparelho.",true)}});
  }
  window.addEventListener("estante:exported",markExported);
  window.addEventListener("estante:prefs-loaded",()=>setTimeout(checkBackup,6000));

  Object.assign(globalThis,{fillShowFields,applyShowFields,renderSetlistShow,setlistOptionSuffix});
}
