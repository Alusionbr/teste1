"use strict";
/*
 * Metrônomo, BPM por música e contagem antes de rolar.
 *
 * O som sai do próprio navegador (AudioContext + oscilador): nada de arquivo,
 * nada de biblioteca, funciona sem internet. O agendamento segue o padrão
 * "olhar adiante": a cada 25 ms marca as batidas dos próximos 120 ms no
 * relógio do áudio. setInterval sozinho atrasa quando a aba pesa; o relógio
 * do áudio não.
 *
 * BPM e compasso ficam no arranjo (persistCurrent), como tom e capo: abrir a
 * música no próximo show já traz o andamento certo. O volume, o último BPM
 * usado e a contagem são do aparelho (toolPref).
 *
 * A parte pura (tap tempo, acentos do compasso) é exportada para os testes.
 */
(function(root){
  const METERS=["2/4","3/4","4/4","5/4","6/8","7/8","12/8"];
  // Batidas por compasso e força de cada uma: 2 = cabeça do compasso,
  // 1 = início de grupo (6/8 em dois de três; 7/8 em 2+2+3), 0 = fraca.
  // Em 6/8 e 12/8 o BPM é da semínima pontuada (o pulso que se conta),
  // e o clique sai em cada colcheia.
  function meterPattern(meter){
    switch(meter){
      case"2/4":return{clicks:[2,0],perBeat:1};
      case"3/4":return{clicks:[2,0,0],perBeat:1};
      case"5/4":return{clicks:[2,0,0,1,0],perBeat:1};
      case"6/8":return{clicks:[2,0,0,1,0,0],perBeat:3};
      case"7/8":return{clicks:[2,0,1,0,1,0,0],perBeat:1};
      case"12/8":return{clicks:[2,0,0,1,0,0,1,0,0,1,0,0],perBeat:3};
      default:return{clicks:[2,0,0,0],perBeat:1};
    }
  }
  const clampBpm=b=>Math.max(40,Math.min(240,Math.round(Number(b)||0)));
  // Toque no ritmo: média dos últimos intervalos, descartando o que destoa
  // (um toque perdido não pode puxar o andamento). Pausa maior que 2 s
  // recomeça a contagem.
  function tapTempo(times){
    const recent=[];
    for(let i=times.length-1;i>0&&recent.length<6;i--){const d=times[i]-times[i-1];if(d>2000)break;recent.push(d)}
    if(!recent.length)return 0;
    const sorted=recent.slice().sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];
    const kept=recent.filter(d=>Math.abs(d-median)<=median*.25);
    const avg=kept.reduce((a,b)=>a+b,0)/kept.length;
    return clampBpm(60000/avg);
  }
  const api={METERS,meterPattern,tapTempo,clampBpm};
  root.EstanteMetronome=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);

if(typeof document!=="undefined"){
  const M=globalThis.EstanteMetronome;
  const metro={ctx:null,timer:null,nextTime:0,step:0,running:false,bpm:100,meter:"4/4",onDone:null,remaining:Infinity,taps:[]};

  function metroBpm(){return M.clampBpm(state.current&&state.current.bpm||toolPref("metroBpm",100))}
  function metroMeter(){const m=state.current&&state.current.meter;return M.METERS.includes(m)?m:toolPref("metroMeter","4/4")}
  function audio(){
    if(!metro.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;metro.ctx=new AC()}
    if(metro.ctx.state==="suspended")metro.ctx.resume();
    return metro.ctx;
  }
  function click(time,strength,index){
    const ctx=metro.ctx,osc=ctx.createOscillator(),gain=ctx.createGain();
    const vol=Math.max(0,Math.min(1,toolPref("metroVolume",70)/100));
    osc.frequency.value=strength===2?1568:strength===1?1175:880;osc.type="sine";
    gain.gain.setValueAtTime(0.0001,time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol*(strength===2?1:.65)),time+0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001,time+0.05);
    osc.connect(gain).connect(ctx.destination);osc.start(time);osc.stop(time+0.06);
    const delay=Math.max(0,(time-ctx.currentTime)*1000);
    setTimeout(()=>flash(strength,index),delay);
  }
  // Pisca o LED do pedal e a bolinha da batida no diálogo.
  function flash(strength,index){
    const b=$("metroBtn");if(!b)return;
    b.classList.remove("beat","downbeat");void b.offsetWidth;b.classList.add(strength===2?"downbeat":"beat");
    const dots=$("metroDots");
    if(dots)[...dots.children].forEach((d,k)=>d.classList.toggle("on",k===index));
  }
  function schedule(){
    const ctx=metro.ctx,pattern=M.meterPattern(metro.meter);
    const interval=60/metro.bpm/pattern.perBeat;
    while(metro.nextTime<ctx.currentTime+0.12){
      if(metro.remaining<=0){
        const done=metro.onDone,at=metro.nextTime;stopMetronome();
        if(done)setTimeout(done,Math.max(0,(at-ctx.currentTime)*1000));
        return;
      }
      const index=metro.step%pattern.clicks.length;
      click(metro.nextTime,pattern.clicks[index],index);
      metro.nextTime+=interval;metro.step++;metro.remaining--;
    }
  }
  function startMetronome(opts={}){
    const ctx=audio();if(!ctx){notify("Este navegador não tem áudio para o metrônomo.");return false}
    stopMetronome();
    metro.bpm=M.clampBpm(opts.bpm||metroBpm());metro.meter=opts.meter||metroMeter();
    metro.step=0;metro.remaining=opts.clicks||Infinity;metro.onDone=opts.onDone||null;
    metro.nextTime=ctx.currentTime+0.06;metro.running=true;
    metro.timer=setInterval(schedule,25);schedule();renderMetroState();return true;
  }
  function stopMetronome(){
    if(metro.timer)clearInterval(metro.timer);
    metro.timer=null;metro.running=false;metro.onDone=null;
    document.body.classList.remove("countingIn");renderMetroState();
  }
  function toggleMetronome(){if(metro.running)stopMetronome();else startMetronome()}
  // Contagem antes de rolar: 1 ou 2 compassos no andamento da música.
  // Tocar em Rolar de novo durante a contagem cancela.
  let pularContagem=false;
  function countInBeforeScroll(){
    if(pularContagem){pularContagem=false;return false}
    if(document.body.classList.contains("countingIn")){stopMetronome();notify("Contagem cancelada.",true);return true}
    const bars=Number(toolPref("countIn",0));
    if(!bars||metro.running)return false;
    const pattern=M.meterPattern(metroMeter());
    const ok=startMetronome({clicks:bars*pattern.clicks.length,onDone:()=>{pularContagem=true;toggleScroll()}});
    if(ok)document.body.classList.add("countingIn");
    return ok;
  }
  function renderMetroState(){
    const b=$("metroBtn");if(!b)return;
    b.classList.toggle("on",metro.running&&!document.body.classList.contains("countingIn"));
    const label=b.querySelector("b");if(label)label.textContent=metro.running?`${metro.bpm} BPM`:"Metrônomo";
    b.title=metro.running?`Metrônomo em ${metro.bpm} BPM (${metro.meter}). Toque para parar.`:"Metrônomo";
    if($("metroStartBtn"))$("metroStartBtn").textContent=metro.running?"Parar":"Tocar";
  }

  /* ---------- diálogo ---------- */
  let dlgBpm=100,dlgMeter="4/4";
  function renderMetroDialog(){
    $("metroBpmOut").textContent=dlgBpm;
    $("metroMeter").value=dlgMeter;
    $("metroVolume").value=toolPref("metroVolume",70);
    $("metroCountIn").value=String(toolPref("countIn",0));
    const pattern=M.meterPattern(dlgMeter),dots=$("metroDots");dots.textContent="";
    pattern.clicks.forEach(s=>{const d=document.createElement("i");if(s===2)d.className="strong";else if(s===1)d.className="mid";dots.appendChild(d)});
    const song=state.current;
    $("metroSaveBtn").disabled=!song;
    $("metroSongInfo").textContent=!song?"Abra uma música para guardar o andamento nela.":song.bpm?`Guardado nesta música: ${song.bpm} BPM${song.meter?` · ${song.meter}`:""}.`:"Esta música ainda não tem BPM guardado.";
    renderMetroState();
  }
  function applyDialogTempo(){
    setToolPref("metroBpm",dlgBpm);setToolPref("metroMeter",dlgMeter);
    if(metro.running)startMetronome({bpm:dlgBpm,meter:dlgMeter});
    renderMetroDialog();
  }
  function openMetroDialog(){dlgBpm=metroBpm();dlgMeter=metroMeter();metro.taps=[];renderMetroDialog();$("metroDialog").showModal()}
  $("metroBtn").onclick=toggleMetronome;
  $("metroSettingsBtn").onclick=openMetroDialog;
  document.querySelectorAll("[data-bpm]").forEach(b=>b.onclick=()=>{dlgBpm=M.clampBpm(dlgBpm+Number(b.dataset.bpm));applyDialogTempo()});
  $("metroTapBtn").onclick=()=>{
    const now=performance.now();metro.taps.push(now);metro.taps=metro.taps.slice(-8);
    const bpm=M.tapTempo(metro.taps);if(bpm){dlgBpm=bpm;applyDialogTempo()}else $("metroBpmOut").textContent="…";
  };
  $("metroMeter").onchange=e=>{dlgMeter=e.target.value;applyDialogTempo()};
  $("metroVolume").oninput=e=>setToolPref("metroVolume",Number(e.target.value));
  $("metroCountIn").onchange=e=>setToolPref("countIn",Number(e.target.value));
  $("metroStartBtn").onclick=()=>{if(metro.running)stopMetronome();else startMetronome({bpm:dlgBpm,meter:dlgMeter})};
  $("metroSaveBtn").onclick=()=>{
    const song=state.current;if(!song)return;
    song.bpm=dlgBpm;song.meter=dlgMeter;
    if(currentIsSaved()){persistCurrent(["bpm","meter"]);notify(`Andamento guardado: ${dlgBpm} BPM, ${dlgMeter}.`,true)}
    else notify("Andamento aplicado. Adicione a música ao repertório para ele ficar guardado.",true);
    renderMetroDialog();
    window.dispatchEvent(new Event("estante:controls-updated"));
  };
  $("metroDialog").addEventListener("close",()=>{if(!metro.running)return;renderMetroState()});

  Object.assign(globalThis,{startMetronome,stopMetronome,toggleMetronome,countInBeforeScroll,openMetroDialog});
}
