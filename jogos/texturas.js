"use strict";
/*
 * Texturas desenhadas na hora em <canvas> 2D: nada de imagem baixada, então o
 * app inteiro cabe no cache offline. Também guarda onde fica cada casa dos
 * tabuleiros, para o desenho e as peças 3D nunca discordarem.
 */
const FONTE='"Trebuchet MS","Segoe UI",system-ui,sans-serif';
function tela(l,a=l){const c=document.createElement("canvas");c.width=l;c.height=a;return[c,c.getContext("2d")]}
// Aleatório fixo: o cenário fica igual em todo aparelho e a cada abertura.
function acaso(semente){let s=semente>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^s>>>15,s|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function retRedondo(c,x,y,l,a,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+l,y,x+l,y+a,r);c.arcTo(x+l,y+a,x,y+a,r);c.arcTo(x,y+a,x,y,r);c.arcTo(x,y,x+l,y,r);c.closePath()}

function texMadeira(clara,escura,tabuas=4,semente=7){
  const[cv,c]=tela(1024),r=acaso(semente),h=1024/tabuas;
  for(let t=0;t<tabuas;t++){
    c.fillStyle=clara;c.fillRect(0,t*h,1024,h);
    c.globalAlpha=.1+r()*.22;c.fillStyle=escura;c.fillRect(0,t*h,1024,h);
    for(let k=0;k<70;k++){
      const y=t*h+r()*h,f=r()*6,am=2+r()*7;c.globalAlpha=.05+r()*.16;c.strokeStyle=escura;c.lineWidth=.6+r()*2.2;
      c.beginPath();for(let x=0;x<=1024;x+=32)c.lineTo(x,y+Math.sin(x/1024*Math.PI*2+f)*am);c.stroke();
    }
    c.globalAlpha=.75;c.fillStyle="#120a05";c.fillRect(0,t*h,1024,3);
  }
  c.globalAlpha=1;return cv;
}
// Faces do dado num atlas 3×2, na ordem das faces de Forma.caixaRedonda (+x,-x,+y,-y,+z,-z).
const FACES_DADO=[3,4,1,6,2,5];
function texDado(fundo,pinta){
  const[cv,c]=tela(768,512);
  const P={1:[[.5,.5]],2:[[.27,.27],[.73,.73]],3:[[.25,.25],[.5,.5],[.75,.75]],4:[[.27,.27],[.73,.27],[.27,.73],[.73,.73]],5:[[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]],6:[[.27,.22],[.73,.22],[.27,.5],[.73,.5],[.27,.78],[.73,.78]]};
  c.fillStyle=fundo;c.fillRect(0,0,768,512);
  FACES_DADO.forEach((v,f)=>{
    const x=f%3*256,y=(f/3|0)*256;
    P[v].forEach(([a,b])=>{
      const g=c.createRadialGradient(x+a*256-5,y+b*256-6,2,x+a*256,y+b*256,v===1?36:26);g.addColorStop(0,"#000");g.addColorStop(1,v===1?"#c3172b":pinta);
      c.fillStyle=g;c.beginPath();c.arc(x+a*256,y+b*256,v===1?36:26,0,7);c.fill();
    });
  });
  return cv;
}
// Etiqueta redonda com número (tropas) ou texto livre (nomes, valores que sobem).
function texNumero(n,hex,destaque=false){
  const[cv,c]=tela(128);
  c.fillStyle="rgba(0,0,0,.45)";c.beginPath();c.arc(64,68,56,0,7);c.fill();
  c.fillStyle=hex;c.beginPath();c.arc(64,62,54,0,7);c.fill();
  c.lineWidth=destaque?12:7;c.strokeStyle=destaque?"#fff27a":"#fff";c.stroke();
  c.fillStyle="#fff";c.strokeStyle="rgba(0,0,0,.65)";c.lineWidth=9;c.lineJoin="round";c.font=`800 ${n>99?48:n>9?64:74}px ${FONTE}`;c.textAlign="center";c.textBaseline="middle";
  c.strokeText(n,64,67);c.fillText(n,64,67);return cv;
}
function texTexto(txt,cor="#fff",fundo="rgba(10,12,22,.82)"){
  let[cv,c]=tela(8);const f=`800 54px ${FONTE}`;c.font=f;
  const l=Math.ceil(c.measureText(txt).width)+56;[cv,c]=tela(l,92);
  if(fundo){c.fillStyle=fundo;retRedondo(c,3,3,l-6,86,30);c.fill()}
  c.font=f;c.textAlign="center";c.textBaseline="middle";c.lineJoin="round";
  if(!fundo){c.strokeStyle="rgba(0,0,0,.7)";c.lineWidth=10;c.strokeText(txt,l/2,48)}
  c.fillStyle=cor;c.fillText(txt,l/2,48);return cv;
}
function texJanelas(){
  const[cv,c]=tela(512),r=acaso(31);c.fillStyle="#0b0d18";c.fillRect(0,0,512,512);
  const cores=["#ffd28a","#ffe7b8","#ffb765","#a9d2ff","#fff4dc"];
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){c.fillStyle=r()<.42?cores[r()*5|0]:"#1a2036";c.globalAlpha=.55+r()*.45;c.fillRect(x*32+7,y*32+6,18,20)}
  c.globalAlpha=1;return cv;
}
function texLivros(){
  const[cv,c]=tela(1024),r=acaso(12),cores=["#5b1f1f","#23415a","#2f4a2c","#6a4a1e","#40264d","#7a5b34","#1f2c3c","#803a20"];
  c.fillStyle="#170d07";c.fillRect(0,0,1024,1024);
  for(let p=0;p<4;p++){
    let x=14;const y=p*256;
    while(x<1005){
      const l=16+r()*26,a=150+r()*58;c.fillStyle=cores[r()*8|0];c.fillRect(x,y+232-a,l,a);
      c.fillStyle="rgba(255,210,120,.55)";c.fillRect(x+3,y+232-a*.85,l-6,3);c.fillRect(x+3,y+232-a*.2,l-6,3);
      c.fillStyle="rgba(0,0,0,.35)";c.fillRect(x+l-4,y+232-a,4,a);x+=l+1+(r()<.06?26:0);
    }
    c.fillStyle="#4a2c17";c.fillRect(0,y+232,1024,24);c.fillStyle="#6b4323";c.fillRect(0,y+232,1024,5);
  }
  c.fillStyle="#4a2c17";c.fillRect(0,0,14,1024);c.fillRect(1010,0,14,1024);
  return cv;
}

/* ------------------------------------------------------------------ Ludo */
const LUDO_TAM=20,LUDO_CELULA=LUDO_TAM/15;
const LUDO_TRILHA=(()=>{
  const l=[],reta=(l0,c0,l1,c1)=>{const n=Math.max(Math.abs(l1-l0),Math.abs(c1-c0));for(let k=0;k<=n;k++)l.push([l0+Math.sign(l1-l0)*k,c0+Math.sign(c1-c0)*k])};
  reta(6,1,6,5);reta(5,6,0,6);reta(0,7,0,7);reta(0,8,5,8);reta(6,9,6,14);reta(7,14,7,14);reta(8,14,8,9);reta(9,8,14,8);reta(14,7,14,7);reta(14,6,9,6);reta(8,5,8,0);reta(7,0,7,0);reta(6,0,6,0);
  return l;
})();
const LUDO_RETA=[k=>[7,1+k],k=>[1+k,7],k=>[7,13-k],k=>[13-k,7]];
const LUDO_CANTO=[[0,0],[0,9],[9,9],[9,0]];
const ludoXZ=([l,c])=>[(c-7)*LUDO_CELULA,(l-7)*LUDO_CELULA];
// Onde fica a peça i do quadrante q com avanço p.
function ludoLugar(q,p,i){
  if(p<0){const[l,c]=LUDO_CANTO[q];return ludoXZ([l+(i<2?1.55:3.45),c+(i%2?3.45:1.55)])}
  if(p<=50)return ludoXZ(LUDO_TRILHA[casaDaPista(q,p)]);
  if(p<=55)return ludoXZ(LUDO_RETA[q](p-51));
  const[x,z]=ludoXZ(LUDO_RETA[q](4.95));return[x+(q%2?(i-1.5)*.62:0),z+(q%2?0:(i-1.5)*.62)];
}
function texLudo(cores,pecas){
  const T=2048,k=T/15,[cv,c]=tela(T);
  c.fillStyle="#f6ead0";c.fillRect(0,0,T,T);
  const r=acaso(5);for(let i=0;i<2600;i++){c.fillStyle=r()<.5?"rgba(140,100,50,.05)":"rgba(255,255,255,.12)";c.fillRect(r()*T,r()*T,30+r()*160,1.5)}
  const casa=(l,co,cor)=>{c.fillStyle=cor;retRedondo(c,co*k+5,l*k+5,k-10,k-10,20);c.fill();c.lineWidth=4;c.strokeStyle="rgba(80,55,25,.5)";c.stroke()};
  const estrela=(l,co,cor)=>{c.fillStyle=cor;c.beginPath();for(let a=0;a<10;a++){const t=a*Math.PI/5-Math.PI/2,q=k*(a%2?.15:.34);c.lineTo((co+.5)*k+Math.cos(t)*q,(l+.5)*k+Math.sin(t)*q)}c.closePath();c.fill()};
  LUDO_TRILHA.forEach(([l,co],i)=>{casa(l,co,"#fffaf0");if(i%13===8)estrela(l,co,"#d9b36a")});
  LUDO_CANTO.forEach(([l,co],q)=>{
    const cor=cores[q]||"#b9ab90",x=co*k,y=l*k;
    const g=c.createLinearGradient(x,y,x+6*k,y+6*k);g.addColorStop(0,cor);g.addColorStop(1,cor+"cc");
    c.fillStyle="#f6ead0";c.fillRect(x+6,y+6,6*k-12,6*k-12);c.fillStyle=g;retRedondo(c,x+16,y+16,6*k-32,6*k-32,60);c.fill();
    c.fillStyle="#fffaf0";c.beginPath();c.arc(x+3*k,y+3*k,2.35*k,0,7);c.fill();c.lineWidth=8;c.strokeStyle="rgba(0,0,0,.14)";c.stroke();
    if(cores[q])for(let i=0;i<pecas;i++){const[px,pz]=ludoLugar(q,-1,i),X=(px/LUDO_TAM+.5)*T,Y=(pz/LUDO_TAM+.5)*T;c.fillStyle=cor+"55";c.beginPath();c.arc(X,Y,k*.62,0,7);c.fill();c.lineWidth=7;c.strokeStyle=cor;c.stroke()}
    const[sl,sc]=LUDO_TRILHA[ludoSaida(q)];casa(sl,sc,cor);estrela(sl,sc,"#fff");
    for(let i=0;i<5;i++){const[a,b]=LUDO_RETA[q](i);casa(a,b,cor)}
    // Triângulo do centro.
    const P=[[6,6],[9,6],[9,9],[6,9]],a=P[(q+3)%4],b=P[q];
    c.fillStyle=cor;c.beginPath();c.moveTo(7.5*k,7.5*k);c.lineTo(a[0]*k,a[1]*k);c.lineTo(b[0]*k,b[1]*k);c.closePath();c.fill();c.lineWidth=6;c.strokeStyle="#fffaf0";c.stroke();
  });
  c.fillStyle="#fffaf0";c.beginPath();c.arc(7.5*k,7.5*k,k*.42,0,7);c.fill();c.font=`${k*.55}px ${FONTE}`;c.textAlign="center";c.textBaseline="middle";c.fillText("👑",7.5*k,7.55*k);
  return cv;
}

/* --------------------------------------------------------------- Magnata */
const MAG_TAM=20,MAG_CANTO=2.75,MAG_CASA=(MAG_TAM-2*MAG_CANTO)/9;
// Centro da casa i, giro do lado e largura ao longo da borda.
function magLugar(i){
  const lado=i/10|0,k=i%10,canto=k===0,meio=MAG_TAM/2-MAG_CANTO/2;
  const s=canto?meio:MAG_TAM/2-MAG_CANTO-(k-.5)*MAG_CASA;
  const p=[[s,meio],[-meio,s],[-s,-meio],[meio,-s]][lado];
  return{x:p[0],z:p[1],lado,canto,larg:canto?MAG_CANTO:MAG_CASA};
}
// Do referencial da casa (x ao longo da borda, z para fora) para o tabuleiro.
function magPonto(i,dx,dz){const p=magLugar(i);return[[p.x+dx,p.z+dz],[p.x-dz,p.z+dx],[p.x-dx,p.z-dz],[p.x+dz,p.z-dx]][p.lado]}
function texMagnata(){
  const T=2048,k=T/MAG_TAM,[cv,c]=tela(T),r=acaso(9);
  const fundo=c.createRadialGradient(T/2,T/2,100,T/2,T/2,T*.7);fundo.addColorStop(0,"#1f8a7d");fundo.addColorStop(1,"#0f4f55");
  c.fillStyle="#f3efe2";c.fillRect(0,0,T,T);
  const m=MAG_CANTO*k;c.fillStyle=fundo;c.fillRect(m,m,T-2*m,T-2*m);
  // Miolo: raios de sol, silhueta de cidade e o nome.
  c.save();c.beginPath();c.rect(m,m,T-2*m,T-2*m);c.clip();c.translate(T/2,T/2);
  c.globalAlpha=.07;c.fillStyle="#fff";for(let i=0;i<24;i++){c.rotate(Math.PI/12);c.beginPath();c.moveTo(0,0);c.lineTo(-90,-1200);c.lineTo(90,-1200);c.fill()}
  c.globalAlpha=.2;c.fillStyle="#052b30";for(let x=-760;x<760;){const l=40+r()*60,a=90+r()*250;c.fillRect(x,470-a,l,a+300);x+=l+4}
  c.globalAlpha=1;c.rotate(-Math.PI/4*0);
  c.textAlign="center";c.textBaseline="middle";c.font=`900 210px ${FONTE}`;c.lineJoin="round";c.lineWidth=34;c.strokeStyle="#07363b";c.strokeText("MAGNATA",0,-20);
  const o=c.createLinearGradient(0,-120,0,90);o.addColorStop(0,"#fff3b8");o.addColorStop(.5,"#ffc83d");o.addColorStop(1,"#d98a12");c.fillStyle=o;c.fillText("MAGNATA",0,-20);
  c.font=`700 52px ${FONTE}`;c.fillStyle="#d8f5ec";c.fillText("destinos do Brasil",0,130);
  c.restore();
  c.lineWidth=8;c.strokeStyle="#0a3338";c.strokeRect(m,m,T-2*m,T-2*m);
  const quebrar=(t,max)=>{const w=t.split(" "),l=[];let s="";for(const p of w){if(s&&c.measureText(s+" "+p).width>max){l.push(s);s=p}else s=s?s+" "+p:p}l.push(s);return l};
  CASAS_MAGNATA.forEach((x,i)=>{
    const p=magLugar(i),l=p.larg*k,a=MAG_CANTO*k;
    c.save();c.translate((p.x+MAG_TAM/2)*k,(p.z+MAG_TAM/2)*k);c.rotate(p.lado*Math.PI/2);
    c.fillStyle={saida:"#d7f3df",prisao:"#e8dccb",folga:"#cdeefb",vaPreso:"#fbdcd8",carta:x.b==="surpresa"?"#fdeccb":"#dfe8fb",taxa:"#f7dfe6"}[x.x]||"#fbf8ee";
    c.fillRect(-l/2,-a/2,l,a);c.lineWidth=5;c.strokeStyle="#22403f";c.strokeRect(-l/2,-a/2,l,a);
    c.textAlign="center";c.textBaseline="middle";c.fillStyle="#1b2b2c";
    if(p.canto){
      c.rotate(-Math.PI/4);c.font=`110px ${FONTE}`;c.fillText(x.icone,0,-22);c.font=`800 31px ${FONTE}`;quebrar(x.nome,230).forEach((s,n)=>c.fillText(s,0,62+n*34));
      if(x.x==="saida"){c.font=`700 25px ${FONTE}`;c.fillText("receba R$ 200",0,98)}
    }else{
      if(x.g){c.fillStyle=GRUPOS_MAGNATA[x.g].cor;c.fillRect(-l/2+3,-a/2+3,l-6,a*.23);c.strokeRect(-l/2,-a/2,l,a*.23+3);c.fillStyle="#1b2b2c"}
      let f=27;c.font=`800 ${f}px ${FONTE}`;const maior=Math.max(...x.nome.split(" ").map(s=>c.measureText(s).width));if(maior>l-14){f=Math.floor(f*(l-14)/maior);c.font=`800 ${f}px ${FONTE}`}
      const linhas=quebrar(x.nome,l-12),y0=x.g?-a*.13:-a*.33;linhas.forEach((s,n)=>c.fillText(s,0,y0+n*(f+3)));
      if(x.icone){c.font=`78px ${FONTE}`;c.fillText(x.icone,0,a*.06)}
      if(x.preco||x.valor){c.font=`700 27px ${FONTE}`;c.fillText(reais(x.preco||x.valor),0,a*.4)}
    }
    c.restore();
  });
  return cv;
}
