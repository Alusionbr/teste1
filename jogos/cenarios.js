"use strict";
/*
 * O mundo em volta de cada tabuleiro. Cada cenário ajusta m.ambiente e acrescenta
 * a decoração em poucas malhas grandes (uma chamada de desenho cada).
 *   terraco  Magnata   cobertura de um prédio ao entardecer, com a cidade acesa em volta
 *   biblioteca Conquista  sala de guerra à luz de velas, com estantes
 *   jardim   Ludo      piquenique num gramado, com árvores e bandeirinhas
 */
const giroY=a=>Q.eixo([0,1,0],a);
const TEX_CENARIO={};
function texCenario(m,nome,criar){return TEX_CENARIO[nome]||(TEX_CENARIO[nome]=m.textura(criar(),{repetir:true}))}
function varal(f,ps,cores,luz){
  for(let k=0;k<ps.length-1;k++)for(let i=0;i<=14;i++){
    const t=i/14,p=V.mix(ps[k],ps[k+1],t);p[1]-=Math.sin(t*Math.PI)*1.7;
    if(i<14){const t2=(i+1)/14,q=V.mix(ps[k],ps[k+1],t2);q[1]-=Math.sin(t2*Math.PI)*1.7;const d=V.sub(q,p);f.cor("#14110f").em(p,Q.deAte([0,1,0],V.norma(d)),1).cilindro(.035,.035,V.tam(d),5)}
    if(i>0&&i<14)luz?f.cor(cores[i%cores.length],luz).em([p[0],p[1]-.2,p[2]]).esfera(.17,8):
      f.cor(cores[i%cores.length]).em(p,Q.deAte([1,0,0],V.norma([ps[k+1][0]-ps[k][0],0,ps[k+1][2]-ps[k][2]]))).tri(f.vert([-.42,0,0],[0,0,1]),f.vert([0,-.95,0],[0,0,1]),f.vert([.42,0,0],[0,0,1])).tri(f.vert([-.42,0,0],[0,0,-1]),f.vert([.42,0,0],[0,0,-1]),f.vert([0,-.95,0],[0,0,-1]));
  }
}
const CENARIOS={
  terraco(m){
    Object.assign(m.ambiente,{solDir:V.norma([-.78,.62,.16]),solCor:[1.55,.92,.6],ceuAlto:[.035,.05,.17],ceuBaixo:[.86,.33,.24],chao:[.07,.05,.09],nevoa:[.42,.18,.2],dens:.0062,amb:.85,estrelas:1,nuvens:.42,nuvemCor:[.62,.24,.26],brilho:.75,raioSombra:15,
      lampadas:[{p:[0,11,0],c:[1.5,1.05,.62]},{p:[-13,7,12],c:[1.1,.62,.3]},{p:[13,7,12],c:[1.1,.62,.3]}]});
    const r=acaso(77),pred=new Forma(),topo=new Forma();
    for(let k=0;k<230;k++){
      const a=r()*Math.PI*2,d=48+Math.pow(r(),.8)*120,l=7+r()*9,p=7+r()*9,h=22+r()*34+(d>80?r()*22:0),y=-52;
      const u=Math.max(1,Math.round(l/9*2))/4,v=h/18/2;
      pred.cor("#ffffff").em([Math.cos(a)*d,y,Math.sin(a)*d],giroY(r()*.6)).caixa(l,h,p,[0,0,u,0,u,v,0,v]);
      topo.cor("#1b1a26").em([Math.cos(a)*d,y+h,Math.sin(a)*d],giroY(0)).caixa(l*.4,1.2+r()*2,p*.4);
      if(r()<.16){topo.cor("#30303c").em([Math.cos(a)*d,y+h,Math.sin(a)*d]).cilindro(.12,.05,7,5);topo.cor("#ff3a30",7).em([Math.cos(a)*d,y+h+7.2,Math.sin(a)*d]).esfera(.34,6)}
    }
    m.objetos.push({malha:m.malha(pred),tex:texCenario(m,"janelas",texJanelas),rug:.35,brilho:1.5,sombra:false},{malha:m.malha(topo),rug:.8,sombra:false});
    const deck=new Forma().em([0,-7.4,0]);deck.quad([-27,0,24],[27,0,24],[27,0,-24],[-27,0,-24],[0,1,0],[0,0,5,0,5,4.5,0,4.5]);
    m.objetos.push({malha:m.malha(deck),tex:texCenario(m,"madeiraDeck",()=>texMadeira("#8a5a38","#3a2113",6,3)),rug:.55});
    const f=new Forma();
    // Parapeito, mesa, plantas, luminárias.
    for(const[x,z,l,p]of[[0,24,54,.5],[0,-24,54,.5],[27,0,.5,48],[-27,0,.5,48]]){f.cor("#22252f").em([x,-7.4,z]).caixa(l,.5,p);f.cor("#c79a55").em([x,-3.7,z]).caixa(l,.22,p*1.2)}
    for(let k=-26;k<=26;k+=2)for(const z of[24,-24])f.cor("#343846").em([k,-7,z]).cilindro(.07,.07,3.4,6);
    for(let k=-23;k<=23;k+=2)for(const x of[27,-27])f.cor("#343846").em([x,-7,k]).cilindro(.07,.07,3.4,6);
    f.cor("#2a1c14").em([0,-7.4,0]).torno([[5,0],[5,.4],[1.2,1],[1,6.2],[4,6.6]],28);
    for(const[x,z]of[[-22,-19],[22,-19],[-22,19],[22,19]]){
      f.cor("#b5613a").em([x,-7.4,z]).torno([[1.3,0],[1.9,2.4],[2.1,2.4],[2.1,2.8],[1.6,2.8],[0,2.5]],18);
      for(let k=0;k<26;k++){const a=r()*7,b=.5+r()*.8;f.cor(["#2f6b3c","#3c8248","#25573a"][k%3]).em([x,-4.8,z],Q.vezes(giroY(a),Q.eixo([0,0,1],-b)),[.34,2.4+r()*1.8,.1]).esfera(1,8)}
    }
    const ps=[[-25,6,22],[25,6,22],[25,6,-22],[-25,6,-22],[-25,6,22]];
    ps.slice(0,4).forEach(p=>f.cor("#1c1e27").em([p[0],-7.4,p[2]]).cilindro(.16,.12,13.6,8));
    varal(f,ps,["#ffce7a","#ffb35a","#ffe1a8"],7);
    m.objetos.push({malha:m.malha(f),rug:.5});
    const mesa=new Forma().torno([[0,-1.05],[15.4,-1.05],[15.9,-.8],[15.9,-.55],[15.4,-.42]],64);mesa.disco(15.4,-.42,64,2.2);
    m.objetos.push({malha:m.malha(mesa),tex:texCenario(m,"madeiraMesa",()=>texMadeira("#7a4526","#2b140a",5,8)),rug:.5});
  },
  biblioteca(m){
    Object.assign(m.ambiente,{solDir:V.norma([.35,.86,.38]),solCor:[1.25,1.08,.86],ceuAlto:[.10,.075,.055],ceuBaixo:[.13,.085,.05],chao:[.05,.03,.02],nevoa:[.028,.018,.012],dens:.0085,amb:1.15,estrelas:0,nuvens:0,brilho:.7,raioSombra:14,
      lampadas:[{p:[-12.6,3.4,-6.8],c:[1.9,1.0,.42]},{p:[12.6,3.4,-6.8],c:[1.9,1.0,.42]},{p:[0,9,9],c:[.95,.75,.52]}]});
    const par=new Forma();
    for(let k=0;k<8;k++){const a=k*Math.PI/4;par.em([0,-14,0],giroY(a));par.quad([-18,0,-42],[18,0,-42],[18,34,-42],[-18,34,-42],[0,0,1],[0,0,2.4,0,2.4,2.2,0,2.2])}
    m.objetos.push({malha:m.malha(par),tex:texCenario(m,"livros",texLivros),rug:.75,sombra:false,cor:[1.3,1.2,1.1]});
    const piso=new Forma().disco(46,-14,48,9);m.objetos.push({malha:m.malha(piso),tex:texCenario(m,"madeiraPiso",()=>texMadeira("#5a3520","#1c0d06",6,4)),rug:.4,sombra:false});
    const mesa=new Forma().torno([[0,-1.3],[17.2,-1.3],[17.7,-1],[17.7,-.55],[17.2,-.4]],72);mesa.disco(17.2,-.4,72,2.4);
    m.objetos.push({malha:m.malha(mesa),tex:texCenario(m,"madeiraGuerra",()=>texMadeira("#6b3f22","#22100a",5,15)),rug:.3});
    const f=new Forma(),r=acaso(3);
    f.cor("#3a2114").em([0,-14,0]).torno([[7,0],[7,.6],[2,1.6],[1.6,11],[6,12.7]],28);
    for(const[x,z,h]of[[-12.6,-6.8,2.4],[12.6,-6.8,2.4],[-13.6,-5.6,1.5],[13.5,-5.5,1.7]]){
      f.cor("#b98a3c").em([x,-.4,z]).torno([[.75,0],[.8,.12],[.35,.2],[.42,.34],[0,.34]],18);
      f.cor("#efe3c4").em([x,-.1,z]).torno([[.27,0],[.27,h],[.2,h+.05],[0,h-.03]],14);
      f.cor("#ffb347",14).em([x,h+.32,z],[0,0,0,1],[.09,.24,.09]).esfera(1,10);
    }
    for(let k=0;k<14;k++){const a=k*.45,d=.4+k*.02;f.cor("#d5a53c").em([-13.6+Math.cos(a)*d*(k%4),-.4+(k%3)*.07,5+Math.sin(a)*d*(k%3)]).cilindro(.3,.3,.07,16)}
    const livro=(x,y,z,g,cor,l=2.4,p=3.2)=>{f.cor(cor).em([x,y,z],giroY(g)).caixa(l,.5,p);f.cor("#e9dcc0").em([x+.05,y+.06,z],giroY(g)).caixa(l*1.01,.38,p*.94)};
    livro(13.8,-.4,3.4,.3,"#5b1f1f");livro(13.7,.12,3.5,-.15,"#23415a",2.1,2.9);livro(13.9,.64,3.3,.5,"#2f4a2c",1.8,2.6);
    f.cor("#efe0b6").em([-6.6,-.12,8],Q.vezes(giroY(.35),Q.eixo([0,0,1],Math.PI/2))).cilindro(.26,.26,4.4,14);f.cor("#a02c22").em([-8.6,-.12,8.75],Q.vezes(giroY(.35),Q.eixo([0,0,1],Math.PI/2))).cilindro(.29,.29,.35,14);
    // Luneta de latão.
    const luneta=Q.vezes(giroY(-.5),Q.eixo([0,0,1],-Math.PI/2));f.cor("#c08a35").em([5.2,.02,7.9],luneta).torno([[0,0],[.42,0],[.42,2],[.36,2],[.36,3.6],[.28,3.6],[.28,4.8],[.33,4.8],[.33,5],[0,5]],18);
    m.objetos.push({malha:m.malha(f),rug:.38,metal:.12});
    // Moldura de latão do mapa.
    const w=new Forma();const L=19.7,A=10.6;
    for(const[x,z,l,p]of[[0,A/2,L+.5,.5],[0,-A/2,L+.5,.5],[L/2,0,.5,A+.5],[-L/2,0,.5,A+.5]]){w.cor("#9c6a2a").em([x,-.4,z]).caixa(l,.62,p);w.cor("#e0b055").em([x,.22,z]).caixa(l-.18,.05,p-.18)}
    for(const x of[-L/2,L/2])for(const z of[-A/2,A/2])w.cor("#e0b055").em([x,.2,z]).torno([[.5,0],[.5,.12],[.2,.2],[.26,.42],[0,.52]],18);
    m.objetos.push({malha:m.malha(w),rug:.3,metal:.85});
    const agua=new Forma().quad([-L/2,0,A/2],[L/2,0,A/2],[L/2,0,-A/2],[-L/2,0,-A/2],[0,1,0]);
    m.objetos.push({malha:m.malha(agua),tipo:2,cor:[.045,.17,.27],rug:.42});
  },
  jardim(m){
    Object.assign(m.ambiente,{solDir:V.norma([-.5,.72,.42]),solCor:[1.75,1.55,1.22],ceuAlto:[.06,.20,.55],ceuBaixo:[.42,.60,.78],chao:[.09,.12,.05],nevoa:[.45,.62,.78],dens:.0045,amb:.62,estrelas:0,nuvens:.55,nuvemCor:[1.05,1.05,1.08],brilho:.12,raioSombra:21,lampadas:[]});
    const r=acaso(21);
    const chao=new Forma().disco(210,-8,64);m.objetos.push({malha:m.malha(chao),tipo:3,cor:[.115,.27,.05],rug:.95});
    const morro=new Forma();for(let k=0;k<13;k++){const a=k/13*Math.PI*2+r()*.3,d=130+r()*30;morro.cor(k%2?"#5d8f43":"#4c7f3e").em([Math.cos(a)*d,-16,Math.sin(a)*d],giroY(a),[44+r()*24,20+r()*20,44]).esfera(1,18)}
    m.objetos.push({malha:m.malha(morro),rug:1,sombra:false});
    const arv=new Forma(),verdes=["#3f7d33","#5a9a3c","#2f6b33","#7bab42"];
    for(let k=0;k<46;k++){
      const a=r()*Math.PI*2,d=31+r()*70,x=Math.cos(a)*d,z=Math.sin(a)*d,h=.8+r()*.8;
      arv.cor("#6a4527").em([x,-8,z],giroY(r()*6),h).torno([[.9,0],[.55,2.5],[.45,7]],8);
      if(r()<.3)for(let i=0;i<4;i++)arv.cor(verdes[(k+i)%2*2]).em([x,-8+h*(3.6+i*2.6),z],giroY(r()*6),h).torno([[0,0],[4.2-i*.85,0],[0,4.4-i*.4]],10);
      else for(let i=0;i<5;i++)arv.cor(verdes[(k+i)%4]).em([x+(r()-.5)*5*h,-8+h*(7.5+r()*3.6),z+(r()-.5)*5*h],giroY(r()*6),[h*(2.4+r()*1.2),h*(2+r()),h*(2.4+r()*1.2)]).esfera(1,10);
    }
    for(let k=0;k<210;k++){const a=r()*7,d=17+r()*34,x=Math.cos(a)*d,z=Math.sin(a)*d;arv.cor("#3d7a2c").em([x,-8,z]).cilindro(.05,.04,.8,4);arv.cor(["#ff6f91","#ffd23f","#ffffff","#b86bff","#ff8c42"][k%5]).em([x,-7.15,z],[0,0,0,1],[.26,.16,.26]).esfera(1,7)}
    m.objetos.push({malha:m.malha(arv),rug:.9});
    const f=new Forma(),ps=[];
    for(let k=0;k<6;k++){const a=k/6*Math.PI*2+.5,p=[Math.cos(a)*24,6.4,Math.sin(a)*24];ps.push(p);f.cor("#d8c3a0").em([p[0],-8,p[2]]).cilindro(.22,.17,14.6,8)}
    ps.push(ps[0]);varal(f,ps,["#e5383b","#ffc21a","#2f7bff","#23b26d","#ff7a1a","#9b51e0"],0);
    for(const x of[-9,9]){f.cor("#8a5c34").em([x,-8,-7],Q.eixo([1,0,0],.25)).caixa(1,7.4,1);f.cor("#8a5c34").em([x,-8,7],Q.eixo([1,0,0],-.25)).caixa(1,7.4,1)}
    // Jarra e copos de limonada.
    f.cor("#ffe27a").em([13,-.42,-8]).torno([[0,0],[1,0],[1.15,1],[.9,2.4],[1,2.7],[.85,2.7],[0,2.2]],20);
    for(const[x,z]of[[12.3,-4.6],[-12.6,6.4],[13.3,5.6]]){f.cor("#ffe9a0").em([x,-.42,z]).torno([[0,0],[.46,0],[.6,1.3],[.5,1.3],[0,1.05]],16);f.cor("#ff5a5f").em([x+.2,.3,z],Q.eixo([0,0,1],-.25)).cilindro(.06,.06,1.7,6)}
    m.objetos.push({malha:m.malha(f),rug:.55});
    const mesa=new Forma();for(let k=0;k<5;k++)mesa.em([0,-1.1,(k-2)*4.9]).caixa(32,.68,4.8,[0,k*.2,2,k*.2,2,k*.2+.05,0,k*.2+.05]);
    mesa.em([0,0,0]);for(let k=0;k<5;k++){const z=(k-2)*4.9;mesa.quad([-16,-.419,z+2.4],[16,-.419,z+2.4],[16,-.419,z-2.4],[-16,-.419,z-2.4],[0,1,0],[k*.31,k*.2,2+k*.31,k*.2,2+k*.31,k*.2+.19,k*.31,k*.2+.19])}
    m.objetos.push({malha:m.malha(mesa),tex:texCenario(m,"madeiraClara",()=>texMadeira("#c79560","#7a4a22",5,6)),rug:.6});
  }
};
