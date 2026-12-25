"use strict";
/*
 * Motor 3D em WebGL2 puro (sem biblioteca), só com o que os tabuleiros usam:
 * luz do sol com sombra, três lâmpadas, reflexo do céu, água, terreno, letreiros
 * que olham para a câmera, partículas e brilho (bloom).
 *
 *   const m=criarMotor(canvas)            lança erro se o aparelho não tem WebGL2
 *   m.malha(forma) / m.textura(canvas2d)  sobem os dados para a placa de vídeo
 *   m.objetos / m.letreiros               listas desenhadas a cada quadro
 *   m.ambiente                            luzes, céu e névoa
 *   m.desenhar(t) · m.raio(x,y) · m.projetar(p)
 *
 * Tipos de superfície (obj.tipo): 0 comum · 1 terreno · 2 água · 3 grama.
 */
const TETO_TEXTURA=2048;
function criarMotor(canvas){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:false,powerPreference:"high-performance"});
  if(!gl)throw Error("Este aparelho não tem WebGL 2.");
  const aniso=gl.getExtension("EXT_texture_filter_anisotropic"),hdr=gl.getExtension("EXT_color_buffer_float");

  /* ---------------------------------------------------------- sombreadores */
  const RUIDO=`
float azar(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ruido(p);p=p*2.03+7.1;a*=.5;}return s;}`;
  const CEU=`
uniform vec3 uCeuAlto,uCeuBaixo,uChao,uSolDir,uSolCor;
vec3 ceu(vec3 d,float r){
 float h=d.y;vec3 c=h>0.?mix(uCeuBaixo,uCeuAlto,pow(clamp(h,0.,1.),.55)):mix(uCeuBaixo,uChao,clamp(-h*(3.-2.*r)*2.,0.,1.));
 float s=max(dot(d,uSolDir),0.);
 return c+uSolCor*(pow(s,mix(600.,8.,r))*mix(1.6,.12,r)+pow(s,6.)*.05);}`;
  const TOM=`
uniform float uHdr;
vec3 tom(vec3 c){if(uHdr>.5)return c;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}`;
  const VS=`#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec4 aC;
uniform mat4 uM,uVP,uLuzVP;out vec3 vP,vN;out vec2 vU;out vec4 vC;out vec4 vS;
void main(){vec4 p=uM*vec4(aP,1.);vP=p.xyz;mat3 m=mat3(uM);
 vN=m*(aN/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
 vU=aU;vC=aC;vS=uLuzVP*vec4(p.xyz+normalize(vN)*.045,1.);gl_Position=uVP*p;}`;
  const FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vP,vN;in vec2 vU;in vec4 vC;in vec4 vS;out vec4 cor;
uniform vec4 uCor,uMat;uniform vec3 uOlho,uNevoa;uniform float uDens,uT,uTemTex,uTemSombra,uOpac,uAmb;
uniform vec3 uLampP[3],uLampC[3];uniform vec3 uRealce;
uniform sampler2D uTex;uniform sampler2DShadow uSombra;
${RUIDO}${CEU}${TOM}
float sombra(vec3 n){if(uTemSombra<.5)return 1.;vec3 p=vS.xyz/vS.w*.5+.5;
 if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
 float px=1.2/float(textureSize(uSombra,0).x),s=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture(uSombra,vec3(p.xy+vec2(x,y)*px,p.z-.0012));
 return s/9.;}
vec3 luz(vec3 n,vec3 v,vec3 l,vec3 c,vec3 base,vec3 f0,float r,float metal){
 float nl=max(dot(n,l),0.);if(nl<=0.)return vec3(0.);
 vec3 h=normalize(v+l);float nh=max(dot(n,h),0.),nv=max(dot(n,v),.001),a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159*d*d),k=(r+1.)*(r+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
 vec3 F=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.);
 return ((1.-F)*(1.-metal)*base/3.14159+min(D*G,40.)*F)*c*nl;}
void main(){
 vec3 n=normalize(vN),v=normalize(uOlho-vP);
 vec4 t=uTemTex>.5?texture(uTex,vU):vec4(1.);
 vec3 base=uCor.rgb*vC.rgb*t.rgb;float r=uMat.x,metal=uMat.y,brilho=uMat.z+vC.a,op=uOpac*uCor.a*t.a;int tipo=int(uMat.w+.5);
 if(op<.01)discard;
 if(tipo==1){
  vec2 q=vP.xz*2.3;float e=.06,h=fbm(q),hx=fbm(q+vec2(e,0.)),hz=fbm(q+vec2(0.,e));
  if(n.y>.5){n=normalize(n+vec3(h-hx,0.,h-hz)/e*.34);base*=mix(.66,1.34,smoothstep(.25,.72,h));base=mix(base,base*vec3(.82,.95,.7),smoothstep(.45,.7,fbm(q*.6+9.))*.5);}
 }else if(tipo==2){
  vec2 q=vP.xz*3.1;float e=.07;
  #define ONDA(p) (fbm(p+vec2(uT*.09,uT*.05))+.6*fbm(p*1.9-vec2(uT*.07,-uT*.11)))
  float h=ONDA(q);n=normalize(vec3((h-ONDA(q+vec2(e,0.)))*.8,1.,(h-ONDA(q+vec2(0.,e)))*.8));
  base*=mix(.72,1.22,smoothstep(.5,1.1,h))*mix(.75,1.2,fbm(vP.xz*.35+3.));base+=vec3(.2,.3,.34)*smoothstep(1.12,1.3,h)*.1;
 }else if(tipo==3){
  float h=fbm(vP.xz*.55),g=ruido(vP.xz*17.);base*=mix(.62,1.25,h)*mix(.8,1.15,g);n=normalize(n+vec3(g-.5,0.,ruido(vP.zx*19.)-.5)*.35);
 }
 vec3 f0=mix(vec3(.04),base,metal);
 vec3 c=luz(n,v,uSolDir,uSolCor*3.14159*sombra(n),base,f0,r,metal);
 for(int i=0;i<3;i++){vec3 d=uLampP[i]-vP;float d2=dot(d,d);c+=luz(n,v,d/sqrt(d2),uLampC[i]*3.14159/(1.+d2*.05),base,f0,r,metal);}
 float nv=max(dot(n,v),0.);
 vec3 F=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.);
 vec3 amb=mix(uChao,mix(uCeuBaixo,uCeuAlto,.6),n.y*.5+.5);
 c+=(amb*base*(1.-metal)*(1.-F)+ceu(reflect(-v,n),r)*F)*uAmb;
 c+=base*brilho+uRealce*(.35+.65*pow(1.-nv,2.));
 float f=1.-exp(-pow(length(uOlho-vP)*uDens,2.));c=mix(c,uNevoa,f);
 cor=vec4(tom(c),op);}`;
  const VS_S=`#version 300 es
layout(location=0)in vec3 aP;uniform mat4 uM,uVP;void main(){gl_Position=uVP*uM*vec4(aP,1.);}`;
  const FS_S=`#version 300 es
precision mediump float;void main(){}`;
  const VS_C=`#version 300 es
out vec2 vQ;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vQ=p;gl_Position=vec4(p,.9999,1.);}`;
  const FS_C=`#version 300 es
precision highp float;in vec2 vQ;out vec4 cor;uniform mat4 uInv;uniform vec3 uOlho,uNuvem;uniform float uT,uEstrelas,uQtdNuvem;
${RUIDO}${CEU}${TOM}
void main(){vec4 a=uInv*vec4(vQ,1.,1.);vec3 d=normalize(a.xyz/a.w-uOlho);vec3 c=ceu(d,.02);
 if(d.y>0.){vec2 p=d.xz/(d.y+.12);
  float n=smoothstep(1.-uQtdNuvem,1.25-uQtdNuvem*.5,fbm(p*1.3+uT*.006)+.35*fbm(p*4.+uT*.01));c=mix(c,uNuvem,n*smoothstep(0.,.2,d.y)*.85);
  vec2 g=vec2(atan(d.z,d.x)*60.,d.y*75.),i=floor(g);float e=azar(i);
  if(e>.93){float b=smoothstep(.35,0.,length(fract(g)-.5));c+=vec3(.9,.95,1.)*b*uEstrelas*(.5+.5*sin(uT*2.+e*400.))*smoothstep(.05,.3,d.y);}}
 cor=vec4(tom(c),1.);}`;
  const VS_L=`#version 300 es
uniform mat4 uVP;uniform vec3 uP,uDir,uAlto;uniform vec2 uTam;out vec2 vU;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vU=vec2(q.x,1.-q.y);q-=.5;gl_Position=uVP*vec4(uP+uDir*q.x*uTam.x+uAlto*q.y*uTam.y,1.);}`;
  const FS_L=`#version 300 es
precision mediump float;in vec2 vU;out vec4 cor;uniform sampler2D uTex;uniform float uOpac;${TOM}
void main(){vec4 t=texture(uTex,vU);if(t.a<.02)discard;cor=vec4(tom(t.rgb),t.a*uOpac);}`;
  const VS_P=`#version 300 es
layout(location=0)in vec4 aP;layout(location=1)in vec4 aC;uniform mat4 uVP;uniform float uEsc;out vec4 vC;
void main(){gl_Position=uVP*vec4(aP.xyz,1.);gl_PointSize=clamp(aP.w*uEsc/gl_Position.w,1.,90.);vC=aC;}`;
  const FS_P=`#version 300 es
precision mediump float;in vec4 vC;out vec4 cor;${TOM}
void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.18,d);if(a<.01)discard;cor=vec4(tom(vC.rgb),vC.a*a);}`;
  const FS_B=`#version 300 es
precision highp float;in vec2 vQ;out vec4 cor;uniform sampler2D uTex;uniform vec2 uPasso;uniform float uCorte;
void main(){vec2 u=vQ*.5+.5;vec3 s=vec3(0.);float p[5]=float[](.227,.194,.121,.054,.016);
 for(int i=-4;i<=4;i++){vec3 c=min(texture(uTex,u+uPasso*float(i)*1.4).rgb,vec3(12.));if(uCorte>0.)c*=smoothstep(uCorte,uCorte*2.2,max(c.r,max(c.g,c.b)));s+=c*p[abs(i)];}
 cor=vec4(s,1.);}`;
  const FS_F=`#version 300 es
precision highp float;in vec2 vQ;out vec4 cor;uniform sampler2D uTex,uB1,uB2;uniform float uForca;
void main(){vec2 u=vQ*.5+.5;vec3 c=texture(uTex,u).rgb+(texture(uB1,u).rgb*.6+texture(uB2,u).rgb*.9)*uForca;
 c*=1.-.28*pow(length(vQ)*.72,2.6);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
 float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);cor=vec4(c+(g-.5)/160.,1.);}`;

  function programa(vs,fs){
    const p=gl.createProgram();
    for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);
      if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error("Sombreador: "+gl.getShaderInfoLog(h));
      gl.attachShader(p,h);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error("Programa: "+gl.getProgramInfoLog(p));
    const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;
    for(let i=0;i<n;i++){const nome=gl.getActiveUniform(p,i).name;u[nome.replace("[0]","")]=gl.getUniformLocation(p,nome)}
    return{p,u};
  }
  const P={geral:programa(VS,FS),sombra:programa(VS_S,FS_S),ceu:programa(VS_C,FS_C),letreiro:programa(VS_L,FS_L),particula:programa(VS_P,FS_P),borrar:programa(VS_C,FS_B),fim:programa(VS_C,FS_F)};
  const vazio=gl.createVertexArray();

  /* ------------------------------------------------------------- recursos */
  function malha(f){
    const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(f.v),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(f.i),gl.STATIC_DRAW);
    [[0,3,0],[1,3,12],[2,2,24],[3,4,32]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,48,o)});
    gl.bindVertexArray(null);
    return{vao,n:f.i.length,soltar(){gl.deleteVertexArray(vao);gl.deleteBuffer(vb);gl.deleteBuffer(ib)}};
  }
  function textura(fonte,{repetir=false}={}){
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,fonte);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    const m=repetir?gl.REPEAT:gl.CLAMP_TO_EDGE;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,m);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,m);
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8);
    return{t,l:fonte.width,a:fonte.height,soltar(){gl.deleteTexture(t)}};
  }

  /* ------------------------------------------------ alvos fora da tela */
  let sombraTam=0,sombraFb=null,sombraTex=null;
  function prepararSombra(n){
    if(sombraTam===n)return;
    if(sombraFb){gl.deleteFramebuffer(sombraFb);gl.deleteTexture(sombraTex);sombraFb=sombraTex=null}
    sombraTam=n;if(!n)return;
    sombraTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,sombraTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,n,n,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
    sombraFb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,sombraFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,sombraTex,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  let alvo=null;
  function alvoCor(l,a){
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,l,a,0,gl.RGBA,gl.HALF_FLOAT,null);
    [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
    const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    return{t,f,l,a};
  }
  function soltarAlvo(){
    if(!alvo)return;
    gl.deleteFramebuffer(alvo.ms);gl.deleteRenderbuffer(alvo.rc);gl.deleteRenderbuffer(alvo.rd);
    [alvo.cena,...alvo.b].forEach(x=>{gl.deleteTexture(x.t);gl.deleteFramebuffer(x.f)});alvo=null;
  }
  function prepararAlvo(l,a){
    if(alvo&&alvo.l===l&&alvo.a===a)return true;
    soltarAlvo();
    const n=Math.min(4,...(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[0]).slice(0,1));
    const ms=gl.createFramebuffer(),rc=gl.createRenderbuffer(),rd=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,rc);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA16F,l,a);
    gl.bindRenderbuffer(gl.RENDERBUFFER,rd);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,l,a);
    gl.bindFramebuffer(gl.FRAMEBUFFER,ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rc);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rd);
    const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    const d=k=>[Math.max(1,l>>k),Math.max(1,a>>k)];
    alvo={l,a,ms,rc,rd,cena:alvoCor(l,a),b:[alvoCor(...d(2)),alvoCor(...d(2)),alvoCor(...d(4)),alvoCor(...d(4))]};
    if(!ok){soltarAlvo();eu.qualidade.brilho=false}
    return ok;
  }

  /* ------------------------------------------------------------ partículas */
  const MAX_P=1400,parts=[],bufP=new Float32Array(MAX_P*8),vbP=gl.createBuffer(),vaoP=gl.createVertexArray();
  gl.bindVertexArray(vaoP);gl.bindBuffer(gl.ARRAY_BUFFER,vbP);gl.bufferData(gl.ARRAY_BUFFER,bufP.byteLength,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);gl.bindVertexArray(null);
  // p: {p,v,cor:[r,g,b],tam,vida,peso,atrito,luz}
  function particula(p){if(parts.length<MAX_P)parts.push({idade:0,peso:0,atrito:0,luz:false,...p})}
  function moverParticulas(dt){
    for(let i=parts.length-1;i>=0;i--){
      const p=parts[i];p.idade+=dt;if(p.idade>=p.vida){parts[i]=parts[parts.length-1];parts.pop();continue}
      const f=Math.max(0,1-p.atrito*dt);p.v=[p.v[0]*f,p.v[1]*f-p.peso*dt,p.v[2]*f];p.p=V.soma(p.p,V.vezes(p.v,dt));
      if(p.peso&&p.p[1]<.05){p.p[1]=.05;p.v=[p.v[0]*.6,-p.v[1]*.3,p.v[2]*.6]}
    }
  }

  /* --------------------------------------------------------------- quadro */
  const eu={
    gl,canvas,malha,textura,particula,objetos:[],letreiros:[],
    camera:{olho:[0,12,14],alvo:[0,0,0],fov:.72},
    qualidade:{escala:Math.min(devicePixelRatio||1,2),sombra:2048,brilho:!!hdr},
    ambiente:{solDir:V.norma([.4,.8,.3]),solCor:[2,1.9,1.7],ceuAlto:[.2,.4,.8],ceuBaixo:[.7,.8,.9],chao:[.2,.18,.15],nevoa:[.6,.7,.8],dens:.006,amb:1,estrelas:0,nuvens:0,nuvemCor:[1,1,1],lampadas:[],brilho:.5,raioSombra:14},
    soltarTudo(){for(const o of new Set(eu.objetos.map(o=>o.malha)))o.soltar();eu.objetos.length=0;eu.letreiros.length=0;parts.length=0},
    get particulas(){return parts.length}
  };
  let vp=M.id(),inv=M.id(),ultimo=0;
  const modelo=o=>o.mat||M.trs(o.pos||[0,0,0],o.rot||[0,0,0,1],o.esc??1,o._m||(o._m=new Float32Array(16)));

  function comuns(u,t,emHdr){
    const a=eu.ambiente;
    gl.uniform3fv(u.uCeuAlto,a.ceuAlto);gl.uniform3fv(u.uCeuBaixo,a.ceuBaixo);gl.uniform3fv(u.uChao,a.chao);gl.uniform3fv(u.uSolDir,a.solDir);gl.uniform3fv(u.uSolCor,a.solCor);
    gl.uniform3fv(u.uOlho,eu.camera.olho);gl.uniform1f(u.uT,t);gl.uniform1f(u.uHdr,emHdr?1:0);
  }
  eu.redimensionar=()=>{
    const e=eu.qualidade.escala,l=Math.max(1,Math.round(canvas.clientWidth*e)),a=Math.max(1,Math.round(canvas.clientHeight*e));
    if(canvas.width!==l||canvas.height!==a){canvas.width=l;canvas.height=a;return true}
    return false;
  };
  eu.atualizarCamera=()=>{
    const c=eu.camera,asp=canvas.width/canvas.height||1;
    const pr=M.perspectiva(c.fov,asp,.3,400);
    // Desloca o centro da imagem para a parte da tela que o painel não cobre.
    if(c.desvio){pr[8]=-c.desvio[0];pr[9]=-c.desvio[1]}
    vp=M.vezes(pr,M.olhar(c.olho,c.alvo));inv=M.inversa(vp);
  };
  eu.desenhar=t=>{
    if(gl.isContextLost())return;
    const dt=Math.min(.05,Math.max(0,t-ultimo));ultimo=t;
    eu.redimensionar();eu.atualizarCamera();moverParticulas(dt);
    const l=canvas.width,a=canvas.height,amb=eu.ambiente,q=eu.qualidade;
    const vis=eu.objetos.filter(o=>o.visivel!==false);
    for(const o of vis)o._mm=modelo(o);

    // 1. O que o sol enxerga vira o mapa de sombra.
    prepararSombra(q.sombra);
    const luzVP=M.vezes(M.orto(amb.raioSombra,1,90),M.olhar(V.vezes(amb.solDir,45),[0,0,0],Math.abs(amb.solDir[1])>.98?[0,0,1]:[0,1,0]));
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);
    if(q.sombra){
      gl.bindFramebuffer(gl.FRAMEBUFFER,sombraFb);gl.viewport(0,0,q.sombra,q.sombra);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.sombra.p);gl.uniformMatrix4fv(P.sombra.u.uVP,false,luzVP);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,3);
      for(const o of vis)if(o.sombra!==false&&(o.opac??1)>.6){gl.uniformMatrix4fv(P.sombra.u.uM,false,o._mm);gl.bindVertexArray(o.malha.vao);gl.drawElements(gl.TRIANGLES,o.malha.n,gl.UNSIGNED_INT,0)}
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // 2. Cena, direto na tela ou num alvo de alta faixa (para o brilho).
    const emHdr=q.brilho&&prepararAlvo(l,a);
    gl.bindFramebuffer(gl.FRAMEBUFFER,emHdr?alvo.ms:null);gl.viewport(0,0,l,a);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
    const u=P.geral.u;gl.useProgram(P.geral.p);comuns(u,t,emHdr);
    gl.uniformMatrix4fv(u.uVP,false,vp);gl.uniformMatrix4fv(u.uLuzVP,false,luzVP);
    gl.uniform3fv(u.uNevoa,amb.nevoa);gl.uniform1f(u.uDens,amb.dens);gl.uniform1f(u.uAmb,amb.amb);gl.uniform1f(u.uTemSombra,q.sombra?1:0);
    const lp=new Float32Array(9),lc=new Float32Array(9);amb.lampadas.slice(0,3).forEach((x,i)=>{lp.set(x.p,i*3);lc.set(x.c,i*3)});
    gl.uniform3fv(u.uLampP,lp);gl.uniform3fv(u.uLampC,lc);
    gl.uniform1i(u.uTex,0);gl.uniform1i(u.uSombra,1);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,sombraTex);gl.activeTexture(gl.TEXTURE0);
    const pintar=o=>{
      gl.uniformMatrix4fv(u.uM,false,o._mm);
      const c=o.cor||[1,1,1],r=o.realce||[0,0,0];
      gl.uniform4f(u.uCor,c[0],c[1],c[2],1);gl.uniform4f(u.uMat,o.rug??.6,o.metal||0,o.brilho||0,o.tipo||0);
      gl.uniform3f(u.uRealce,r[0],r[1],r[2]);gl.uniform1f(u.uOpac,o.opac??1);
      gl.uniform1f(u.uTemTex,o.tex?1:0);gl.bindTexture(gl.TEXTURE_2D,o.tex?o.tex.t:null);
      gl.bindVertexArray(o.malha.vao);gl.drawElements(gl.TRIANGLES,o.malha.n,gl.UNSIGNED_INT,0);
    };
    const transp=[];
    for(const o of vis)(o.opac??1)<1||o.transparente?transp.push(o):pintar(o);

    gl.useProgram(P.ceu.p);comuns(P.ceu.u,t,emHdr);gl.uniformMatrix4fv(P.ceu.u.uInv,false,inv);
    gl.uniform1f(P.ceu.u.uEstrelas,amb.estrelas);gl.uniform1f(P.ceu.u.uQtdNuvem,amb.nuvens);gl.uniform3fv(P.ceu.u.uNuvem,amb.nuvemCor);
    gl.depthFunc(gl.LEQUAL);gl.bindVertexArray(vazio);gl.drawArrays(gl.TRIANGLES,0,3);

    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    if(transp.length){gl.useProgram(P.geral.p);transp.forEach(pintar)}

    // 3. Letreiros virados para a câmera, do mais longe para o mais perto.
    const c=eu.camera,fr=V.norma(V.sub(c.olho,c.alvo)),dir=V.norma(V.cruz([0,1,0],fr)),alto=V.cruz(fr,dir),ul=P.letreiro.u;
    const ls=eu.letreiros.filter(x=>x.visivel!==false&&(x.opac??1)>.01);
    if(ls.length){
      gl.useProgram(P.letreiro.p);gl.uniformMatrix4fv(ul.uVP,false,vp);gl.uniform3fv(ul.uDir,dir);gl.uniform3fv(ul.uAlto,alto);gl.uniform1i(ul.uTex,0);gl.uniform1f(ul.uHdr,emHdr?1:0);
      gl.bindVertexArray(vazio);gl.disable(gl.CULL_FACE);
      ls.sort((x,y)=>V.ponto(x.pos,fr)-V.ponto(y.pos,fr));
      for(const x of ls){
        if(x.porCima)gl.disable(gl.DEPTH_TEST);
        const esc=x.fixo?V.tam(V.sub(c.olho,x.pos))*x.fixo:1;
        gl.uniform3fv(ul.uP,V.soma(x.pos,V.vezes(fr,.15)));gl.uniform2f(ul.uTam,x.tam*esc*x.tex.l/x.tex.a,x.tam*esc);gl.uniform1f(ul.uOpac,x.opac??1);
        gl.bindTexture(gl.TEXTURE_2D,x.tex.t);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
        if(x.porCima)gl.enable(gl.DEPTH_TEST);
      }
      gl.enable(gl.CULL_FACE);
    }
    if(parts.length){
      parts.sort((x,y)=>x.luz-y.luz);
      parts.forEach((p,i)=>{const f=1-p.idade/p.vida;bufP.set([...p.p,p.tam*(p.cresce?1+p.cresce*(1-f):1),...p.cor,Math.min(1,f*2)*(p.opac??1)],i*8)});
      gl.useProgram(P.particula.p);gl.uniformMatrix4fv(P.particula.u.uVP,false,vp);gl.uniform1f(P.particula.u.uEsc,a/Math.tan(c.fov/2)*.5);gl.uniform1f(P.particula.u.uHdr,emHdr?1:0);
      gl.bindBuffer(gl.ARRAY_BUFFER,vbP);gl.bufferSubData(gl.ARRAY_BUFFER,0,bufP,0,parts.length*8);gl.bindVertexArray(vaoP);
      const n=parts.filter(p=>!p.luz).length;
      if(n)gl.drawArrays(gl.POINTS,0,n);
      if(parts.length>n){gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.drawArrays(gl.POINTS,n,parts.length-n)}
    }
    gl.depthMask(true);gl.disable(gl.BLEND);

    // 4. Brilho: borra só o que passou do branco e soma de volta.
    if(emHdr){
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,alvo.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,alvo.cena.f);gl.blitFramebuffer(0,0,l,a,0,0,l,a,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      const ub=P.borrar.u;gl.useProgram(P.borrar.p);gl.uniform1i(ub.uTex,0);gl.bindVertexArray(vazio);
      const passo=(de,para,x,y,corte)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,para.f);gl.viewport(0,0,para.l,para.a);gl.bindTexture(gl.TEXTURE_2D,de.t);gl.uniform2f(ub.uPasso,x/para.l,y/para.a);gl.uniform1f(ub.uCorte,corte);gl.drawArrays(gl.TRIANGLES,0,3)};
      const[b0,b1,b2,b3]=alvo.b;
      passo(alvo.cena,b0,1,0,1.05);passo(b0,b1,0,1,0);passo(b1,b2,1,0,0);passo(b2,b3,0,1,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,l,a);gl.useProgram(P.fim.p);
      [alvo.cena,b1,b3].forEach((x,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x.t)});gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(P.fim.u.uTex,0);gl.uniform1i(P.fim.u.uB1,1);gl.uniform1i(P.fim.u.uB2,2);gl.uniform1f(P.fim.u.uForca,amb.brilho);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    }
    gl.bindVertexArray(null);
  };
  // Raio que sai da câmera e passa pelo ponto da tela (px de CSS, relativos ao canvas).
  eu.raio=(x,y)=>{
    const nx=x/canvas.clientWidth*2-1,ny=1-y/canvas.clientHeight*2,p=M.aplicar(inv,[nx,ny,1]);
    const o=eu.camera.olho,d=V.norma(V.sub([p[0]/p[3],p[1]/p[3],p[2]/p[3]],o));
    return{o,d,noPlano:h=>{const k=(h-o[1])/d[1];return k>0?V.soma(o,V.vezes(d,k)):null}};
  };
  eu.projetar=p=>{const q=M.aplicar(vp,p);return q[3]<=0?null:{x:(q[0]/q[3]*.5+.5)*canvas.clientWidth,y:(.5-q[1]/q[3]*.5)*canvas.clientHeight}};
  return eu;
}
