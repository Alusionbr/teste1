"use strict";
/* Cena do Magnata: tabuleiro na cobertura de um prédio, com a cidade em volta. */
CENAS.magnata=(()=>{
  let m,peoes=[],obras=[],bandeiras=[],hip=[],estado=null,malhas={},marcas={casas:[]},marcaObjs=[],posVis=[];
  const Y=.02;
  const hexDe=(e,j)=>CORES.find(c=>c.id===e.jogadores[j].cor).hex;

  /* ----------------------------------------------- peões: um desenho por lugar */
  const deitado=Q.eixo([0,0,1],-Math.PI/2);
  const PEOES=[
    f=>{ // carro
      f.em([0,.34,0]).caixaRedonda(1.35,.34,.72,.14,3).em([-.08,.62,0]).caixaRedonda(.72,.34,.62,.13,3);
      f.cor("#15161c");for(const x of[-.42,.42])for(const z of[-.36,.36])f.em([x,.2,z-.07],Q.eixo([1,0,0],Math.PI/2)).cilindro(.19,.19,.14,14);
      f.cor("#fff2c0",3);for(const z of[-.22,.22])f.em([.67,.37,z]).esfera(.07,8);
    },
    f=>{ // foguete
      f.em([0,.28,0]).torno([[0,0],[.2,0],[.33,.35],[.33,.85],[.2,1.3],[0,1.6]],20,.4);
      for(let k=0;k<3;k++)f.em([Math.cos(k*2.1)*.32,.1,Math.sin(k*2.1)*.32],giroY(-k*2.1)).caixa(.3,.55,.07);
      f.cor("#bfe6ff",.4).em([0,1.12,.28]).esfera(.12,10);f.cor("#ff9a2e",5).em([0,.06,0]).torno([[0,0],[.17,.24],[0,.26]],12);
    },
    f=>{ // barco
      f.em([0,0,0],[0,0,0,1],[1.45,1,.75]).torno([[0,0],[.3,0],[.5,.36],[.44,.36],[0,.3]],20,.3);
      f.cor("#8a5a30").em([0,.3,0]).cilindro(.045,.035,1.35,8);f.cor("#fffaf0");
      f.em().tri(f.vert([.06,.46,.02],[0,0,1]),f.vert([.62,.52,.02],[0,0,1]),f.vert([.06,1.55,.02],[0,0,1])).tri(f.vert([.06,.46,-.02],[0,0,-1]),f.vert([.06,1.55,-.02],[0,0,-1]),f.vert([.62,.52,-.02],[0,0,-1]));
      f.tri(f.vert([-.5,.5,.02],[0,0,1]),f.vert([-.06,.46,.02],[0,0,1]),f.vert([-.06,1.35,.02],[0,0,1])).tri(f.vert([-.5,.5,-.02],[0,0,-1]),f.vert([-.06,1.35,-.02],[0,0,-1]),f.vert([-.06,.46,-.02],[0,0,-1]));
    },
    f=>{ // avião
      f.em([-.75,.55,0],deitado).torno([[0,0],[.1,.02],[.2,.4],[.2,1.15],[.1,1.45],[0,1.52]],18,.4);
      f.em([.05,.52,0]).caixaRedonda(.4,.07,1.8,.03,2).em([-.66,.62,0]).caixaRedonda(.24,.06,.7,.03,2).em([-.68,.6,0]).caixa(.24,.42,.06);
      f.cor("#9aa3b2").em([0,0,0]).cilindro(.26,.2,.06,16).em([0,.05,0]).cilindro(.04,.04,.36,8);
    },
    f=>{ // coroa
      f.torno([[.44,0],[.5,0],[.52,.3],[.46,.3],[.44,0]],24,2);
      for(let k=0;k<8;k++){const a=k*Math.PI/4;f.em([Math.cos(a)*.49,.28,Math.sin(a)*.49],giroY(-a)).torno([[.13,0],[0,.5]],4);f.em([Math.cos(a)*.49,.82,Math.sin(a)*.49]).esfera(.075,8)}
      f.cor("#e0304a",.5);for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;f.em([Math.cos(a)*.52,.15,Math.sin(a)*.52]).esfera(.075,8)}
    },
    f=>{ // balão
      f.em([0,1.2,0],[0,0,0,1],[1,1.12,1]).esfera(.52,20);f.cor("#fffaf0");for(let k=0;k<4;k++)f.em([0,1.2,0],giroY(k*Math.PI/4),[1.01,1.13,.13]).esfera(.52,18);
      f.cor("#7a4a25").em([0,0,0]).caixaRedonda(.36,.3,.36,.05,2);f.cor("#d9c7a0");for(const x of[-.14,.14])for(const z of[-.14,.14])f.em([x,.1,z]).cilindro(.014,.014,.66,4);
    }
  ];
  function lugarPeao(i,j,todos){
    const p=magLugar(i),k=todos.indexOf(j),n=todos.length;
    const cols=p.canto?3:2,c=k%cols,l=k/cols|0,linhas=Math.ceil(n/cols);
    const dx=n===1?0:(c-(Math.min(n,cols)-1)/2)*(p.canto?.85:.78),dz=.45+(linhas===1?0:(l-(linhas-1)/2)*.72);
    const[x,z]=magPonto(i,dx,dz);return{p:[x,Y,z],e:n>2?.72:n>1?.82:1};
  }
  const giroLado=i=>giroY(Math.PI-(magLugar(i).lado*Math.PI/2));
  function arrumar(e,ja=false){
    const por=new Map();e.pos.forEach((i,j)=>{if(!e.jogadores[j].fora){if(!por.has(i))por.set(i,[]);por.get(i).push(j)}});
    e.pos.forEach((i,j)=>{
      const o=peoes[j];o.visivel=!e.jogadores[j].fora;if(!o.visivel)return;
      const l=lugarPeao(i,j,por.get(i)),de=o.pos.slice(),q=giroLado(i);posVis[j]=i;
      if(ja){o.pos=l.p;o.esc=l.e;o.rot=q}else if(V.tam(V.sub(de,l.p))>.02||o.esc!==l.e)Palco.tween(.22,k=>{o.pos=V.mix(de,l.p,k);o.esc=l.e;o.rot=q});
    });
  }
  function porObra(i,nivel,cai=false){
    (obras[i]||[]).forEach(o=>Palco.tirar(m.objetos,o));obras[i]=[];
    const w=magLugar(i).larg,q=giroY(-magLugar(i).lado*Math.PI/2),novo=(malha,dx)=>{const[x,z]=magPonto(i,dx,-MAG_CANTO*.385);const o={malha,pos:[x,Y,z],rot:q,rug:.35};m.objetos.push(o);obras[i].push(o);return o};
    if(nivel===5)novo(malhas.hotel,0);else for(let k=0;k<nivel;k++)novo(malhas.casa,(k-(nivel-1)/2)*w*.235);
    if(cai&&obras[i].length){const o=obras[i].at(-1);return Palco.tween(.45,k=>{o.pos=[o.pos[0],Y+(1-k*k)*5,o.pos[2]]}).then(()=>{const p=o.pos;for(let n=0;n<16;n++)m.particula({p:[p[0],.1,p[2]],v:[(Math.random()-.5)*3,Math.random(),(Math.random()-.5)*3],cor:[.5,.45,.38],tam:.2,cresce:1.6,vida:.6,atrito:3,opac:.5})})}
  }
  function porBandeira(i,e){
    const j=e.dono[i],b=bandeiras[i];
    if(j<0){if(b){b.forEach(o=>Palco.tirar(m.objetos,o));bandeiras[i]=null}}
    else if(!b||b.hex!==hexDe(e,j)){
      if(b)b.forEach(o=>Palco.tirar(m.objetos,o));
      const l=magLugar(i),q=giroY(-l.lado*Math.PI/2),[x,z]=magPonto(i,0,MAG_CANTO/2+.19),[a,c]=magPonto(i,l.larg*.36,MAG_CANTO/2+.19),cor=corLinear(hexDe(e,j));
      const n=[{malha:malhas.faixa,pos:[x,Y-.1,z],rot:q,cor,rug:.3},{malha:malhas.bandeira,pos:[a,Y,c],rot:q,cor,rug:.45}];n.hex=hexDe(e,j);m.objetos.push(...n);bandeiras[i]=n;
    }
    const h=!!e.hip[i];if(h&&!hip[i]){const[x,z]=magPonto(i,0,.2);hip[i]={malha:malhas.lona,pos:[x,Y+.012,z],rot:giroY(-magLugar(i).lado*Math.PI/2),cor:[.02,.02,.03],opac:.62,sombra:false};m.objetos.push(hip[i])}
    if(!h&&hip[i]){Palco.tirar(m.objetos,hip[i]);hip[i]=null}
  }
  async function andarAte(j,destino,seg,alto){
    const o=peoes[j],de=o.pos.slice(),l=lugarPeao(destino,j,[j]),q=giroLado(destino);o.esc=1;
    await Palco.tween(seg,k=>{const s=suave(k);o.pos=[de[0]+(l.p[0]-de[0])*s,Y+Math.sin(k*Math.PI)*alto,de[2]+(l.p[2]-de[2])*s];if(k>.5)o.rot=q});posVis[j]=destino;
  }
  function moedas(de,para,v){
    const n=clamp(Math.round(v/25),3,14);Som.tocar("paga");
    for(let i=0;i<n;i++){
      const o={malha:malhas.moeda,pos:de,rug:.25,metal:.9,cor:[1,.72,.2],rot:Q.id()},a=V.soma(de,[0,.8,0]),b=V.soma(para,[(Math.random()-.5)*.7,.3,(Math.random()-.5)*.7]);
      Palco.esperar(i*.05).then(()=>{m.objetos.push(o);const e=V.norma([Math.random(),Math.random(),Math.random()]);return Palco.tween(.65,k=>{o.pos=V.mix(a,b,suave(k));o.pos[1]+=Math.sin(k*Math.PI)*3;o.rot=Q.eixo(e,k*14)})}).then(()=>{Palco.tirar(m.objetos,o);if(i===0)Som.tocar("moeda")});
    }
    return Palco.esperar(.9);
  }
  const onde=j=>peoes[j].pos;
  return{
    cenario:"terraco",camera:{az:.42,el:.8,dist:30,alvo:[0,0,0],min:8,max:44,limite:[10,10],arrasto:"girar"},
    montar(e){
      m=Palco.motor;peoes=[];obras=[];bandeiras=[];hip=[];marcaObjs=[];marcas={casas:[]};
      const L=MAG_TAM/2;
      m.objetos.push({malha:m.malha(new Forma().cor("#0d2b30").em([0,-.22,0]).caixaRedonda(21.3,.42,21.3,.16,3)),rug:.25,metal:.2});
      m.objetos.push({malha:m.malha(new Forma().quad([-L,Y,L],[L,Y,L],[L,Y,-L],[-L,Y,-L],[0,1,0],[0,1,1,1,1,0,0,0])),tex:Palco.tex("tabuleiro",texMagnata),rug:.36,sombra:false});
      // Montes de cartas no miolo.
      const b=new Forma();
      for(const[x,z,c,d]of[[-4.3,-4.3,"#e39a1c","#ffd27a"],[4.3,4.3,"#2f63c9","#a9c6ff"]]){for(let k=0;k<7;k++)b.cor(k%2?"#f2ead8":"#d9cfb6").em([x+(k%3-1)*.03,Y+k*.07,z],giroY(Math.PI/4+(k%4-1.5)*.02)).caixa(3.1,.07,2);b.cor(c).em([x,Y+.49,z],giroY(Math.PI/4)).caixa(3.1,.08,2);b.cor(d,.3).em([x,Y+.57,z],giroY(Math.PI/4)).caixa(1.9,.01,1.1)}
      m.objetos.push({malha:m.malha(b),rug:.45});
      const casa=new Forma().cor("#2fae62").caixa(.33,.3,.44).cor("#1c7a43");casa.em([0,.3,0]).quad([-.21,0,.25],[0,.2,.25],[0,.2,-.25],[-.21,0,-.25]).quad([0,.2,.25],[.21,0,.25],[.21,0,-.25],[0,.2,-.25]);
      casa.tri(casa.vert([-.19,0,.22],[0,0,1]),casa.vert([.19,0,.22],[0,0,1]),casa.vert([0,.19,.22],[0,0,1])).tri(casa.vert([.19,0,-.22],[0,0,-1]),casa.vert([-.19,0,-.22],[0,0,-1]),casa.vert([0,.19,-.22],[0,0,-1]));
      casa.cor("#ffd98a",2.2).em([0,.07,.222]).caixa(.09,.15,.01);
      const hotel=new Forma().cor("#d2323f").caixa(1.05,.78,.5).cor("#8f1c29").em([0,.78,0]).caixa(1.13,.07,.58).cor("#d2323f").em([0,.85,0]).caixa(.6,.32,.36).cor("#8f1c29").em([0,1.17,0]).caixa(.66,.05,.42);
      hotel.cor("#ffdf96",2.6);for(let l=0;l<3;l++)for(let c=0;c<5;c++)for(const z of[.252,-.252])hotel.em([-.4+c*.2,.13+l*.22,z]).caixa(.09,.12,.01);
      const w=MAG_CASA;
      malhas={casa:m.malha(casa),hotel:m.malha(hotel),faixa:m.malha(new Forma().em([0,0,0]).caixaRedonda(w*.9,.28,.3,.08,3)),
        bandeira:m.malha((()=>{const f=new Forma().cor([.8,.8,.82]).cilindro(.03,.03,1.15,6).cor([1,1,1]);f.em([-.27,.72,0]).caixa(.52,.36,.03);return f})()),
        lona:m.malha(new Forma().quad([-w/2,0,1.1],[w/2,0,1.1],[w/2,0,-1.1],[-w/2,0,-1.1],[0,1,0])),moeda:m.malha(new Forma().em([0,-.03,0]).cilindro(.22,.22,.06,18)),
        marca:m.malha(new Forma().quad([-w/2,0,MAG_CANTO/2],[w/2,0,MAG_CANTO/2],[w/2,0,-MAG_CANTO/2],[-w/2,0,-MAG_CANTO/2],[0,1,0]))};
      e.jogadores.forEach((_,j)=>{const f=new Forma();PEOES[j](f.cor([1,1,1]));const o={malha:m.malha(f),cor:corLinear(hexDe(e,j)),rug:.2,metal:.35,pos:[0,0,0],rot:Q.id(),esc:1};peoes[j]=o;m.objetos.push(o)});
      arrumar(e,true);CASAS_MAGNATA.forEach((_,i)=>{porObra(i,e.nivel[i]);porBandeira(i,e)});
    },
    atualizar(e){
      estado=e;arrumar(e);CASAS_MAGNATA.forEach((_,i)=>{const n=e.nivel[i]===5?1:e.nivel[i],a=obras[i]||[];if(a.length!==n||(n===1&&(a[0].malha===malhas.hotel)!==(e.nivel[i]===5)))porObra(i,e.nivel[i]);porBandeira(i,e)});
      if(e.fase==="leilao"||e.fase==="troca"||e.vencedor!==null)Palco.abrir();
    },
    async animar(ev,e){
      switch(ev.t){
        case "vez":Palco.limparDados();Som.tocar("vez");Palco.focar(onde(ev.j),.72);await Palco.esperar(.25);return;
        case "dados":Palco.abrir();await Palco.rolar([{v:ev.a,cor:"branco"},{v:ev.b,cor:"branco"}],[0,Y,3.4],1.35);Palco.letreiroSobe(String(ev.a+ev.b),[0,2,3.4],ev.a===ev.b?"#ffe27a":"#fff");return;
        case "anda":{
          const n=Math.abs(ev.passos),s=Math.sign(ev.passos),seg=n>12?.1:.19;
          for(let k=1;k<=n;k++){const i=(ev.de+s*k+40)%40,l=magLugar(i);Palco.focar([l.x*.9,0,l.z*.9],.5);Som.tocar("passo");await andarAte(ev.j,i,seg,.55)}
          return;
        }
        case "preso":{Som.tocar("sirene");const l=magLugar(PRISAO);Palco.focar([l.x,0,l.z],.6);await andarAte(ev.j,PRISAO,1.1,5);return}
        case "carta":Som.tocar("carta");await Palco.esperar(3);return;
        case "compra":case "arremate":{Som.tocar("moeda");if(ev.t==="arremate")Som.tocar("marreta");const l=magLugar(ev.c);Palco.focar([l.x*.9,0,l.z*.9],.5);porBandeira(ev.c,e);const o=bandeiras[ev.c]&&bandeiras[ev.c][1];if(o)await Palco.tween(.4,k=>{o.pos=[o.pos[0],Y+(1-k*k)*4,o.pos[2]]});Palco.letreiroSobe("−"+reais(ev.v),[l.x,1,l.z],"#ffd9a0");await Palco.esperar(.4);return}
        case "paga":{const a=onde(ev.j),b=ev.para>=0?onde(ev.para):[0,0,0];Palco.letreiroSobe("−"+reais(ev.v),V.soma(a,[0,1,0]),"#ff9c94");if(ev.para>=0)Palco.letreiroSobe("+"+reais(ev.v),V.soma(b,[0,1,0]),"#b8ffb0");await moedas(a,b,ev.v);return}
        case "ganha":Palco.letreiroSobe("+"+reais(ev.v),V.soma(onde(ev.j),[0,1,0]),"#b8ffb0");await moedas([0,0,0],onde(ev.j),ev.v);return;
        case "constroi":{const l=magLugar(ev.c);Palco.focar([l.x*.9,0,l.z*.9],.42);await porObra(ev.c,ev.nivel,true);Som.tocar("marreta");await Palco.esperar(.25);return}
        case "vende":porObra(ev.c,ev.nivel);Som.tocar("moeda");return;
        case "leilao":case "propoe":Som.tocar(ev.t==="leilao"?"marreta":"carta");Palco.abrir();await Palco.esperar(.4);return;
        case "lance":Som.tocar("marreta");Palco.letreiroSobe(`${e.jogadores[ev.j].nome}: ${reais(ev.v)}`,[0,1.5,0],"#ffe27a");await Palco.esperar(.45);return;
        case "negocio":Som.tocar("moeda");await moedas(onde(ev.j),onde(ev.com),150);return;
        case "faliu":Som.tocar("triste");Palco.explosao(V.soma(onde(ev.j),[0,.5,0]),peoes[ev.j].cor,40,3);await Palco.esperar(1.1);return;
        case "fim":Som.tocar("vitoria");Palco.abrir();Palco.limparDados();for(let i=0;i<4;i++){Palco.confete([(i-1.5)*5,1,0],CORES.map(c=>corLinear(c.hex).map(x=>x*1.8)),110);await Palco.esperar(.45)}return;
      }
    },
    toque(r){
      const p=r.noPlano(Y);if(!p)return null;const L=MAG_TAM/2+.6;if(Math.abs(p[0])>L||Math.abs(p[2])>L)return null;
      let melhor=null,d=1.9;CASAS_MAGNATA.forEach((_,i)=>{const l=magLugar(i),x=l.lado%2?Math.abs(p[2]-l.z)/l.larg:Math.abs(p[0]-l.x)/l.larg,y=(l.lado%2?Math.abs(p[0]-l.x):Math.abs(p[2]-l.z))/MAG_CANTO;const n=Math.max(x,y);if(n<=.62&&n<d){d=n;melhor=i}});
      return melhor===null?null:{t:"casa",i:melhor};
    },
    destacar(d){
      marcaObjs.forEach(o=>Palco.tirar(m.objetos,o));marcaObjs=[];
      (d.casas||[]).forEach(i=>{const l=magLugar(i),o={malha:malhas.marca,pos:[l.x,Y+.02,l.z],rot:giroY(-l.lado*Math.PI/2),esc:[l.larg/MAG_CASA,1,1],cor:[1,.8,.15],brilho:1.2,opac:.35,sombra:false};m.objetos.push(o);marcaObjs.push(o)});
    },
    quadro(t){const k=.2+.22*(.5+.5*Math.sin(t*4));marcaObjs.forEach(o=>{o.opac=k})}
  };
})();
