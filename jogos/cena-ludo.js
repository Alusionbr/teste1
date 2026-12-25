"use strict";
/* Cena do Ludo: tabuleiro no piquenique, peões de madeira laqueada. */
CENAS.ludo=(()=>{
  let m,pecas=[],pos=[],aneis=[],marcadas=[],estado=null,malhaPeao,malhaAnel;
  const ALTO=.06;
  function peao(){
    return new Forma().torno([[0,0],[.46,0],[.5,.07],[.48,.17],[.3,.28],[.2,.55],[.17,.82],[.3,.9],[.31,.96],[.17,1.02],[0,1.02]],26,.5).em([0,1.28,0]).esfera(.31,20);
  }
  const cor=(e,j)=>corLinear(CORES.find(c=>c.id===e.jogadores[j].cor).hex);
  // Peças na mesma casa se afastam para todas aparecerem.
  function lugares(e){
    const grupos=new Map();
    e.pecas.forEach((l,j)=>l.forEach((p,i)=>{
      const[x,z]=ludoLugar(e.quadrante[j],p,i),k=x.toFixed(2)+z.toFixed(2);
      if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push([j,i,x,z]);
    }));
    const r=e.pecas.map(l=>l.map(()=>null));
    for(const g of grupos.values())g.forEach(([j,i,x,z],n)=>{
      const a=n/g.length*Math.PI*2+.6,d=g.length>1?.33:0;r[j][i]={p:[x+Math.cos(a)*d,ALTO,z+Math.sin(a)*d],e:g.length>2?.72:g.length>1?.82:1};
    });
    return r;
  }
  const pular=(o,ate,alto,seg)=>{const de=o.pos.slice();return Palco.tween(seg,k=>{const s=suave(k);o.pos=[de[0]+(ate[0]-de[0])*s,de[1]+(ate[1]-de[1])*s+Math.sin(k*Math.PI)*alto,de[2]+(ate[2]-de[2])*s];o.esc=[1-.1*Math.sin(k*Math.PI),1+.16*Math.sin(k*Math.PI),1-.1*Math.sin(k*Math.PI)]})};
  return{
    cenario:"jardim",camera:{az:.35,el:.86,dist:30,alvo:[0,0,0],min:9,max:46,limite:[10,10],arrasto:"girar"},
    montar(e){
      m=Palco.motor;pecas=[];pos=[];aneis=[];marcadas=[];
      const cores=[];e.quadrante.forEach((q,j)=>{cores[q]=CORES.find(c=>c.id===e.jogadores[j].cor).hex});
      const mold=new Forma().cor("#7b3f1d").em([0,-.18,0]).caixaRedonda(21.6,.46,21.6,.2,3);
      const L=LUDO_TAM/2;
      for(const[x,z,l,p]of[[0,L+.32,21.3,.55],[0,-L-.32,21.3,.55],[L+.32,0,.55,21.3],[-L-.32,0,.55,21.3]])mold.cor("#9b5526").em([x,.1,z]).caixaRedonda(l,.34,p,.13,3);
      m.objetos.push({malha:m.malha(mold),rug:.26});
      const topo=new Forma().quad([-L,ALTO,L],[L,ALTO,L],[L,ALTO,-L],[-L,ALTO,-L],[0,1,0],[0,1,1,1,1,0,0,0]);
      m.objetos.push({malha:m.malha(topo),tex:Palco.tex("tabuleiro",()=>texLudo(cores,e.opcoes.pecas)),rug:.62,sombra:false});
      malhaPeao=m.malha(peao());malhaAnel=m.malha(new Forma().torno([[.56,0],[.74,0],[.74,.05],[.56,.05],[.56,0]],32,2));
      e.pecas.forEach((l,j)=>{pecas[j]=l.map(()=>{const o={malha:malhaPeao,pos:[0,0,0],cor:cor(e,j),rug:.2,esc:1};m.objetos.push(o);return o})});
    },
    atualizar(e){
      estado=e;const l=lugares(e);
      pecas.forEach((g,j)=>g.forEach((o,i)=>{const{p,e:s}=l[j][i];if(V.tam(V.sub(o.pos,p))>.02||o.esc!==s){const de=o.pos.slice();Palco.tween(.18,k=>{o.pos=V.mix(de,p,k);o.esc=s})}}));
      if(e.vencedor===null)Palco.abrir();
    },
    async animar(ev,e){
      switch(ev.t){
        case "dado":{
          const l=ludoLugar(e.quadrante[ev.j],-1,0);Palco.focar([l[0]*.2,0,l[1]*.2],.85);
          await Palco.rolar([{v:ev.d,cor:"branco"}],[0,ALTO,0],1.7);if(ev.d===6)Palco.letreiroSobe("6!",[0,2.4,0],"#ffe27a");return;
        }
        case "anda":{
          const o=pecas[ev.j][ev.p],q=e.quadrante[ev.j];o.esc=1;
          const passos=ev.de<0?[0]:Array.from({length:ev.para-ev.de},(_,k)=>ev.de+k+1);
          for(const p of passos){const[x,z]=ludoLugar(q,p,ev.p);Palco.focar([x,0,z],.6);Som.tocar("passo");await pular(o,[x,ALTO,z],ev.de<0?2.4:.75,ev.de<0?.42:.2)}
          return;
        }
        case "captura":{
          const o=pecas[ev.de][ev.p],[x,z]=ludoLugar(e.quadrante[ev.de],-1,ev.p);
          Som.tocar("captura");Palco.explosao([o.pos[0],.7,o.pos[2]],o.cor,34,3);Palco.abrir();await pular(o,[x,ALTO,z],6.5,.85);return;
        }
        case "chegou":Som.tocar("conquista");Palco.confete([0,1,0],[cor(e,ev.j).map(c=>c*2),[2,1.6,.4],[1.5,1.5,1.5]],70);await Palco.esperar(.5);return;
        case "vez":Palco.limparDados();return;
        case "fim":Som.tocar("vitoria");Palco.abrir();for(let i=0;i<4;i++){Palco.confete([(i-1.5)*5,1,0],CORES.map(c=>corLinear(c.hex).map(x=>x*1.8)),110);await Palco.esperar(.45)}return;
      }
    },
    toque(r){
      let melhor=null,d=.95;const p=r.noPlano(.75);if(!p||!estado)return null;
      pecas.forEach((g,j)=>g.forEach((o,i)=>{const x=Math.hypot(o.pos[0]-p[0],o.pos[2]-p[2])-(marcadas.some(k=>k.j===j&&k.p===i)?.35:0);if(x<d){d=x;melhor={t:"peca",j,p:i}}}));
      return melhor;
    },
    destacar(d){
      marcadas=d.pecas||[];aneis.forEach(a=>Palco.tirar(m.objetos,a));aneis=[];pecas.forEach(g=>g.forEach(o=>{o.realce=null}));
      marcadas.forEach(({j,p})=>{const a={malha:malhaAnel,pos:[0,0,0],cor:[1,.85,.2],brilho:3,sombra:false,peca:pecas[j][p]};m.objetos.push(a);aneis.push(a)});
    },
    quadro(t){
      const k=.5+.5*Math.sin(t*5);
      for(const a of aneis){a.pos=[a.peca.pos[0],ALTO+.02,a.peca.pos[2]];a.esc=1+k*.14;a.peca.realce=[k*.35,k*.3,k*.08]}
    }
  };
})();
