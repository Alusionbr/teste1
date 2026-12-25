"use strict";
/* Efeitos sonoros sintetizados na hora (Web Audio): nenhum arquivo de áudio. */
const Som=(()=>{
  let ctx=null,saida=null,ligado=true,ruido=null;
  function acordar(){
    if(!ligado)return null;
    try{
      if(!ctx){
        const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;
        ctx=new A();saida=ctx.createGain();saida.gain.value=.5;const c=ctx.createDynamicsCompressor();saida.connect(c);c.connect(ctx.destination);
        ruido=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=ruido.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      }
      if(ctx.state==="suspended")ctx.resume().catch(()=>{});
    }catch{return null}
    return ctx;
  }
  function nota(f,ini,dur,{tipo="sine",vol=.2,ate=f}={}){
    const t=ctx.currentTime+ini,o=ctx.createOscillator(),g=ctx.createGain();
    o.type=tipo;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,ate),t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);g.connect(saida);o.start(t);o.stop(t+dur+.02);
  }
  function sopro(ini,dur,{f=1200,q=1,vol=.3,tipo="bandpass",ate=f}={}){
    const t=ctx.currentTime+ini,s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();
    s.buffer=ruido;s.loop=true;b.type=tipo;b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(Math.max(30,ate),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    s.connect(b);b.connect(g);g.connect(saida);s.start(t,Math.random()*.5);s.stop(t+dur+.02);
  }
  const SONS={
    dado(){sopro(0,.05,{f:2600,q:3,vol:.5});nota(240+Math.random()*120,0,.05,{tipo:"triangle",vol:.25})},
    passo(){nota(520+Math.random()*60,0,.07,{tipo:"triangle",vol:.16,ate:380})},
    moeda(){nota(1320,0,.1,{vol:.13});nota(1980,.07,.22,{vol:.13})},
    paga(){nota(620,0,.12,{vol:.13,ate:430});nota(410,.1,.2,{vol:.13,ate:280})},
    carta(){sopro(0,.16,{f:900,ate:4200,q:.8,vol:.22})},
    marreta(){for(const t of[0,.16]){sopro(t,.06,{f:700,q:2,vol:.5});nota(170,t,.09,{tipo:"square",vol:.12,ate:90})}},
    tiro(){sopro(0,.4,{f:900,ate:90,tipo:"lowpass",vol:.7});nota(120,0,.35,{vol:.4,ate:36})},
    conquista(){[392,523,659].forEach((f,i)=>nota(f,i*.09,.26,{tipo:"sawtooth",vol:.08}))},
    captura(){nota(700,0,.36,{tipo:"square",vol:.1,ate:120});sopro(.05,.25,{f:700,ate:200,vol:.25})},
    sirene(){for(let i=0;i<3;i++){nota(620,i*.34,.17,{tipo:"triangle",vol:.13,ate:860});nota(860,i*.34+.17,.17,{tipo:"triangle",vol:.13,ate:620})}},
    vez(){nota(659,0,.13,{vol:.13});nota(880,.11,.24,{vol:.13})},
    triste(){[392,349,311,262].forEach((f,i)=>nota(f,i*.2,.3,{tipo:"triangle",vol:.13}))},
    vitoria(){[523,659,784,1047,784,1047].forEach((f,i)=>{nota(f,i*.14,.34,{tipo:"sawtooth",vol:.07});nota(f/2,i*.14,.34,{tipo:"triangle",vol:.12})})}
  };
  return{
    tocar(n){if(ligado&&SONS[n]&&acordar())try{SONS[n]()}catch{}},
    acordar,get ligado(){return ligado},
    ligar(v){ligado=!!v;if(!v&&ctx)ctx.suspend().catch(()=>{})}
  };
})();
