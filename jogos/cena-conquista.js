"use strict";
/* Cena do Conquista: mapa em relevo sobre o mar, na mesa da sala de guerra. */
CENAS.conquista=(()=>{
  const ALT=.17,U=1000,CZ=.68,CX=-.53;   // o mapa é centrado na moldura
  const P2=t=>[t.x/U+CX,t.y/U+CZ];
  let m,terr=[],tropas=[],num=[],dono=[],qtd=[],alvoElev=[],marcas={terr:[]},malhas={};
  const corDe=(e,j)=>CORES.find(c=>c.id===e.jogadores[j].cor);
  const escala=i=>clamp(TERR[i].r/U*1.1,.24,.38);

  function malhaTerritorio(t){
    const f=new Forma();
    for(const p of t.pecas){
      const pts=[];p.a.forEach(a=>{for(let i=0;i<a.length;i+=2)pts.push([a[i]/U+CX,a[i+1]/U+CZ])});
      f.cor([1,1,1]);const b=f.n;pts.forEach(([x,z])=>f.vert([x,ALT,z],[0,1,0]));
      for(let i=0;i<p.t.length;i+=3){
        const[a,c,d]=[p.t[i],p.t[i+1],p.t[i+2]],s=(pts[c][0]-pts[a][0])*(pts[d][1]-pts[a][1])-(pts[c][1]-pts[a][1])*(pts[d][0]-pts[a][0]);
        s<0?f.tri(b+a,b+c,b+d):f.tri(b+a,b+d,b+c);
      }
      let k=0;
      for(const a of p.a){
        const n=a.length/2;
        for(let i=0;i<n;i++){
          const q=pts[k+i],w=pts[k+(i+1)%n],dx=w[0]-q[0],dz=w[1]-q[1],l=Math.hypot(dx,dz)||1,nx=dz/l,nz=-dx/l;
          f.cor([.42,.38,.36]).quad([w[0],-.05,w[1]],[q[0],-.05,q[1]],[q[0],ALT,q[1]],[w[0],ALT,w[1]],[nx,0,nz]);
          // Fio de fronteira, um tico acima do relevo.
          const h=.021,ex=dx/l*h,ez=dz/l*h;f.cor([.05,.04,.05]).quad([q[0]-nx*h*2.1-ex,ALT+.004,q[1]-nz*h*2.1-ez],[q[0]-ex,ALT+.004,q[1]-ez],[w[0]+ex,ALT+.004,w[1]+ez],[w[0]-nx*h*2.1+ex,ALT+.004,w[1]-nz*h*2.1+ez],[0,1,0]);
        }
        k+=n;
      }
    }
    return f;
  }
  // Faixa clara na água, na cor do continente, e pontinhos nas rotas marítimas.
  function malhaCosta(){
    const f=new Forma();
    for(const t of TERR){
      f.cor(CONTINENTES[t.cont].cor,.55);
      for(const p of t.pecas)for(const a of p.a){const n=a.length/2;for(let i=0;i<n;i++){
        const q=[a[i*2]/U+CX,a[i*2+1]/U+CZ],k=(i+1)%n,w=[a[k*2]/U+CX,a[k*2+1]/U+CZ],dx=w[0]-q[0],dz=w[1]-q[1],l=Math.hypot(dx,dz)||1,nx=dz/l*.085,nz=-dx/l*.085,ex=dx/l*.04,ez=dz/l*.04;
        f.quad([q[0]-ex,.012,q[1]-ez],[q[0]+nx-ex,.012,q[1]+nz-ez],[w[0]+nx+ex,.012,w[1]+nz+ez],[w[0]+ex,.012,w[1]+ez],[0,1,0]);
      }}
    }
    f.cor("#f7e3b0",.9);
    const pontos=t=>t.pecas.flatMap(p=>{const a=p.a[0],l=[];for(let i=0;i<a.length;i+=2)l.push([a[i]/U+CX,a[i+1]/U+CZ]);return l});
    const linha=(a,b)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(d/.2));for(let i=0;i<=n;i++)f.em([a[0]+(b[0]-a[0])*i/n,.02,a[1]+(b[1]-a[1])*i/n]).cilindro(.045,.045,.02,8)};
    for(const[x,y]of MAPA_CONQUISTA.mar){
      const a=pontos(TERR[TERR_IDX[x]]),b=pontos(TERR[TERR_IDX[y]]);
      if(x==="alasca"){const p=a.reduce((s,q)=>q[0]<s[0]?q:s),q=b.reduce((s,w)=>w[0]>s[0]?w:s);linha(p,[-9.5,p[1]-.15]);linha(q,[9.5,q[1]-.15]);continue}
      let m0=1e9,A,B;for(const p of a)for(const q of b){const d=(p[0]-q[0])**2+(p[1]-q[1])**2;if(d<m0){m0=d;A=p;B=q}}
      linha(A,B);
    }
    return f;
  }
  function soldado(f,x,z,e=1){
    f.em([x,0,z],giroY(.3),e).torno([[0,0],[.4,0],[.42,.08],[.32,.13],[.15,.16],[.17,.5],[.3,.92],[.26,1.06],[.1,1.12],[0,1.12]],16,.5);
    f.em([x,1.27*e,z],[0,0,0,1],e).esfera(.2,14);
    f.em([x,1.3*e,z],[0,0,0,1],e).torno([[.3,0],[.31,.04],[.23,.07],[.2,.17],[.1,.25],[0,.27]],16,.5);
    f.em([x+.27*e,.35*e,z+.12*e],Q.eixo([0,0,1],-.12),e).cilindro(.03,.03,1.15,6);
  }
  function tanque(){
    const f=new Forma();
    for(const z of[-.42,.42])f.em([0,.26,z]).caixaRedonda(1.7,.5,.32,.2,3);
    f.em([0,.6,0]).caixaRedonda(1.55,.36,.85,.12,3).em([-.1,.92,0]).caixaRedonda(.85,.36,.68,.14,3);
    f.em([.2,.95,0],Q.eixo([0,0,1],-Math.PI/2+.1)).cilindro(.075,.06,1.15,10);return f;
  }
  const modelo=n=>n>=8?"tanque":n>=5?"trio":n>=3?"dupla":"um";
  function porNumero(i){
    const n=qtd[i],hex=dono[i].hex,sel=marcas.sel===i;
    num[i].tex=Palco.tex(`n${n}|${hex}|${sel}`,()=>texNumero(n,hex,sel));
    tropas[i].malha=malhas[modelo(n)];tropas[i].cor=corLinear(hex).map(x=>x*.42+.012);tropas[i].visivel=n>0;num[i].visivel=n>0;
  }
  function pintar(i,forca=1){terr[i].cor=corLinear(dono[i].hex).map(x=>(x*.72+.035)*forca)}
  const centro=(i,h=0)=>{const[x,z]=P2(TERR[i]);return[x,ALT+h,z]};
  async function pularTropa(i){const o=tropas[i];await Palco.tween(.3,k=>{o.pulo=Math.sin(k*Math.PI)*.32});o.pulo=0}

  return{
    cenario:"biblioteca",camera:{az:0,el:1.02,dist:18.4,alvo:[0,0,.25],min:4,max:26,limite:[9,5],arrasto:"mover",aspecto:1.65},
    montar(e){
      m=Palco.motor;terr=[];tropas=[];num=[];marcas={terr:[]};
      const f=(...l)=>{const x=new Forma();l.forEach(a=>soldado(x,...a));return m.malha(x)};
      malhas={um:f([0,0]),dupla:f([-.38,.05],[.4,-.05]),trio:f([-.5,.2],[.5,.2],[0,-.4]),tanque:m.malha(tanque())};
      m.objetos.push({malha:m.malha(malhaCosta()),rug:.7,sombra:false});
      TERR.forEach((t,i)=>{
        dono[i]=corDe(e,e.donos[i]);qtd[i]=e.tropas[i];alvoElev[i]=0;
        terr[i]={malha:m.malha(malhaTerritorio(t)),pos:[0,0,0],tipo:1,rug:.82};m.objetos.push(terr[i]);
        tropas[i]={malha:malhas.um,pos:centro(i),esc:escala(i),rug:.38,metal:.05,pulo:0};m.objetos.push(tropas[i]);
        num[i]={pos:centro(i,1),tam:.4,tex:null};m.letreiros.push(num[i]);
        porNumero(i);pintar(i);
      });
    },
    atualizar(e){
      TERR.forEach((_,i)=>{const d=corDe(e,e.donos[i]);if(dono[i]!==d||qtd[i]!==e.tropas[i]){dono[i]=d;qtd[i]=e.tropas[i];porNumero(i);pintar(i)}});
      if(e.fase==="reforco"||e.vencedor!==null)Palco.abrir();
    },
    async animar(ev,e){
      switch(ev.t){
        case "vez":Palco.limparDados();Som.tocar("vez");return;
        case "por":{
          qtd[ev.em]+=ev.q;const o=tropas[ev.em];Palco.focar(centro(ev.em),.72);
          await Palco.tween(.4,k=>{o.pulo=(1-k*k)*2.2});o.pulo=0;porNumero(ev.em);Som.tocar("passo");
          Palco.letreiroSobe("+"+ev.q,centro(ev.em,.6),"#b8ffb0");await Palco.esperar(.28);return;
        }
        case "batalha":{
          const a=centro(ev.de,.3),b=centro(ev.para,.2);
          // Alasca e Extremo Oriente são vizinhos pela borda do mapa.
          const longe=Math.abs(a[0]-b[0])>12,meio=longe?b:V.mix(a,b,.5);
          marcas.sel=undefined;alvoElev[ev.de]=.12;alvoElev[ev.para]=.12;
          Palco.focar(meio,.5);await Palco.esperar(.3);
          const lado=meio[2]>1.5?-1.7:1.35,d=[...ev.a.map((v,i)=>({v,cor:"vermelho",linha:0,pos:i-(ev.a.length-1)/2})),...ev.d.map((v,i)=>({v,cor:"preto",linha:1,pos:i-(ev.d.length-1)/2}))];
          await Palco.rolar(d,[meio[0],ALT,meio[2]+lado],.46);
          const tiros=Math.min(4,ev.pa+ev.pd+1);
          await Promise.all(Array.from({length:tiros},async(_,i)=>{
            await Palco.esperar(i*.13);Som.tocar("tiro");
            const ida=i%2===0,de=ida?a:b,para=ida?b:a,h=1+Math.random()*.6;
            if(!longe){const o={malha:malhas.bala||(malhas.bala=m.malha(new Forma().cor("#ffcf70",9).esfera(.06,8))),pos:de,sombra:false};m.objetos.push(o);await Palco.tween(.34,k=>{o.pos=V.mix(de,para,k);o.pos[1]+=Math.sin(k*Math.PI)*h});Palco.tirar(m.objetos,o)}
            Palco.explosao([para[0]+(Math.random()-.5)*.3,para[1],para[2]+(Math.random()-.5)*.3],[1,.5,.2],26,1.9);
          }));
          qtd[ev.de]-=ev.pa;qtd[ev.para]-=ev.pd;porNumero(ev.de);porNumero(ev.para);
          if(ev.pa)Palco.letreiroSobe("−"+ev.pa,centro(ev.de,.6),"#ff9c94");if(ev.pd)Palco.letreiroSobe("−"+ev.pd,centro(ev.para,.6),"#ff9c94");
          await Palco.esperar(.55);alvoElev[ev.de]=alvoElev[ev.para]=0;return;
        }
        case "conquista":{
          Som.tocar("conquista");const t=terr[ev.para],de=t.cor.slice();dono[ev.para]=corDe(e,ev.j);pintar(ev.para);const ate=t.cor.slice();
          alvoElev[ev.para]=.25;await Palco.tween(.5,k=>{t.cor=V.mix(de,ate,k);t.realce=[1,.9,.6].map(x=>x*Math.sin(k*Math.PI)*.9)});t.realce=null;alvoElev[ev.para]=0;
          porNumero(ev.para);return;
        }
        case "move":{
          qtd[ev.de]-=ev.q;porNumero(ev.de);const o={malha:malhas[modelo(ev.q)],esc:escala(ev.de),cor:tropas[ev.de].cor,rug:.38,metal:.05,pos:centro(ev.de)};
          m.objetos.push(o);const a=centro(ev.de),b=centro(ev.para);Som.tocar("passo");
          if(Math.abs(a[0]-b[0])<12)await Palco.tween(.55,k=>{o.pos=V.mix(a,b,suave(k));o.pos[1]+=Math.abs(Math.sin(k*Math.PI*3))*.22});
          Palco.tirar(m.objetos,o);qtd[ev.para]+=ev.q;porNumero(ev.para);await pularTropa(ev.para);return;
        }
        case "troca":Som.tocar("carta");Palco.letreiroSobe(`+${ev.v} tropas`,[0,2,0],"#ffe27a");await Palco.esperar(.8);return;
        case "elimina":Som.tocar("triste");Palco.letreiroSobe(`${e.jogadores[ev.def].nome} eliminado`,[0,2,0],"#ff9c94");await Palco.esperar(1.2);return;
        case "fim":Som.tocar("vitoria");Palco.abrir();Palco.limparDados();for(let i=0;i<4;i++){Palco.confete([(i-1.5)*4,1,0],CORES.map(c=>corLinear(c.hex).map(x=>x*1.8)),100);await Palco.esperar(.45)}return;
      }
    },
    toque(r){
      const p=r.noPlano(ALT);if(!p)return null;
      const x=(p[0]-CX)*U,y=(p[2]-CZ)*U;
      let i=TERR.findIndex(t=>t.pecas.some(q=>{const a=q.a[0];let d=false;for(let k=0,j=a.length-2;k<a.length;j=k,k+=2)if((a[k+1]>y)!==(a[j+1]>y)&&x<(a[j]-a[k])*(y-a[k+1])/(a[j+1]-a[k+1])+a[k])d=!d;return d}));
      // Ilha pequena: vale tocar perto do número.
      if(i<0){let d=620;TERR.forEach((t,k)=>{const e=Math.hypot(t.x-x,t.y-y);if(e<d){d=e;i=k}})}
      return i<0?null:{t:"terr",i};
    },
    destacar(d){
      const antes=marcas.sel;marcas={terr:d.terr||[],sel:d.sel,alvo:d.alvo};
      TERR.forEach((_,i)=>{const on=marcas.terr.includes(i),s=marcas.sel===i;alvoElev[i]=s?.2:on?.05:0;terr[i].realce=null;pintar(i,marcas.terr.length&&!on&&!s?.5:1)});
      [antes,marcas.sel].forEach(i=>{if(i!==undefined)porNumero(i)});
    },
    quadro(t,dt){
      const k=.5+.5*Math.sin(t*4),perto=Palco.camera.dist;
      const tam=clamp(perto*.027,.2,.62);
      TERR.forEach((_,i)=>{
        const o=terr[i];o.pos[1]+=(alvoElev[i]-o.pos[1])*Math.min(1,dt*9);
        const y=o.pos[1],c=centro(i);tropas[i].pos=[c[0],c[1]+y+tropas[i].pulo,c[2]];
        num[i].tam=tam*(marcas.sel===i?1.25:1);num[i].pos=[c[0],c[1]+y+tropas[i].pulo+escala(i)*1.75+tam*.42,c[2]];
        if(marcas.alvo===i)o.realce=[.5+k*.6,.08,.05];else if(marcas.sel===i)o.realce=[.32,.28,.12];else if(marcas.terr.includes(i))o.realce=[.1+k*.16,.1+k*.14,.05+k*.05];
      });
    }
  };
})();
