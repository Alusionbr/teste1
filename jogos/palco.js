"use strict";
/*
 * Palco: liga o motor 3D ao jogo. Cuida da câmera, das animações, dos dados e do
 * toque. Cada jogo tem uma cena em CENAS[id] (cena-*.js):
 *
 *   cenario         nome em CENARIOS
 *   camera          {az,el,dist,alvo,min,max,limite,arrasto:"girar"|"mover"}
 *   montar(e)       cria os objetos da partida
 *   atualizar(e)    põe tudo no lugar do estado, sem animar
 *   animar(ev,e)    anima um evento (async); o que não anima não precisa existir
 *   toque(raio)     o que foi tocado: {t:"terr",i} | {t:"casa",i} | {t:"peca",j,p} | null
 *   destacar(d)     marca o que pode ser tocado agora
 *   quadro(t,dt)    movimento contínuo (opcional)
 *
 * receber(e) anima os eventos novos na ordem e só DEPOIS avisa aoAssentar(e): o
 * painel não pode contar o resultado antes de o dado parar.
 */
const CENAS={};
const Palco=(()=>{
  let m=null,cena=null,jogo="",canvas=null,quadroId=0,t0=0,tAnt=0,fila=[],animando=false,ultimoEv=0,assentado=null,geracao=0;
  let velocidade=1,seguir=true,ultimoToque=-1e9,lento=0,medidos=0;
  const cam={az:.5,el:.9,dist:30,alvo:[0,0,0],m:{az:.5,el:.9,dist:30,alvo:[0,0,0]}};
  let desvio=[0,0];
  const tweens=new Set(),texCache=new Map();

  /* ---------------------------------------------------------- animação */
  const agora=()=>performance.now()/1000;
  function tween(seg,fn){
    return new Promise(r=>{
      const g=geracao,d=seg/velocidade;
      if(d<=0||document.hidden){fn(1);r();return}
      tweens.add({ini:agora(),d,fn,r,g});
    });
  }
  const esperar=s=>tween(s,()=>{});
  function passarTweens(){
    const t=agora();
    for(const w of[...tweens]){
      if(w.g!==geracao){tweens.delete(w);w.r();continue}
      const k=Math.min(1,(t-w.ini)/w.d);w.fn(k);if(k>=1){tweens.delete(w);w.r()}
    }
  }
  // Aba escondida congela o requestAnimationFrame: termina tudo na hora para a mesa não parar.
  function terminarTweens(){for(const w of[...tweens]){tweens.delete(w);if(w.g===geracao)w.fn(1);w.r()}}

  /* ------------------------------------------------------------ texturas */
  function tex(chave,criar){
    let x=texCache.get(chave);
    if(!x){x=m.textura(criar());texCache.set(chave,x);if(texCache.size>260){const[k,v]=texCache.entries().next().value;if(!m.letreiros.some(l=>l.tex===v)){v.soltar();texCache.delete(k)}}}
    return x;
  }
  function letreiroSobe(txt,p,cor="#fff",fundo){
    const l={tex:tex("t"+txt+cor+fundo,()=>texTexto(txt,cor,fundo)),pos:p.slice(),tam:.9,fixo:.05,opac:1,porCima:true};m.letreiros.push(l);
    tween(1.9,k=>{l.pos=[p[0],p[1]+k*2.6,p[2]];l.opac=k<.65?1:1-(k-.65)/.35}).then(()=>tirar(m.letreiros,l));
  }
  const tirar=(l,x)=>{const i=l.indexOf(x);if(i>=0)l.splice(i,1)};
  function explosao(p,cor,n=46,forca=4){
    for(let i=0;i<n;i++){const a=Math.random()*7,b=Math.random()*1.4,f=forca*(.3+Math.random());
      m.particula({p:p.slice(),v:[Math.cos(a)*Math.cos(b)*f,Math.sin(b)*f*1.1,Math.sin(a)*Math.cos(b)*f],cor:i%3?[.95,.2,.02]:[cor[0]*1.6,cor[1]*1.6,cor[2]*1.6],tam:.05+Math.random()*.12,vida:.4+Math.random()*.7,peso:5,atrito:1.4,luz:true})}
    for(let i=0;i<14;i++)m.particula({p:V.soma(p,[Math.random()-.5,.1,Math.random()-.5].map(x=>x*.5)),v:[(Math.random()-.5)*.7,.5+Math.random()*.9,(Math.random()-.5)*.7],cor:[.09,.08,.075],tam:.3,cresce:2.2,vida:1.1+Math.random()*.8,atrito:.8,opac:.45});
  }
  function confete(p,cores,n=150){
    for(let i=0;i<n;i++){const a=Math.random()*7,f=2+Math.random()*7;m.particula({p:p.slice(),v:[Math.cos(a)*f*.6,6+Math.random()*9,Math.sin(a)*f*.6],cor:cores[i%cores.length],tam:.13+Math.random()*.14,vida:2.2+Math.random()*2,peso:7,atrito:.9})}
  }

  /* --------------------------------------------------------------- dados */
  let malhaDado=null,dadosNaMesa=[];
  function limparDados(){dadosNaMesa.forEach(d=>tirar(m.objetos,d));dadosNaMesa=[]}
  // valores: [{v,cor:"branco"|"vermelho"|"preto"}]; caem em volta de `centro`.
  async function rolar(valores,centro=[0,0,0],tam=1.25){
    limparDados();
    if(!malhaDado)malhaDado=m.malha(new Forma().caixaRedonda(1,1,1,.17,4,f=>[f%3/3,(f/3|0)/2,(f%3+1)/3,((f/3|0)+1)/2]));
    const T={branco:["#fbf6ea","#161616"],vermelho:["#d3202f","#fff"],preto:["#20242e","#fff"]},lado=Math.random()*Math.PI*2;
    const NOR=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    await Promise.all(valores.map(async(x,i)=>{
      const col=x.linha!==undefined?x.pos:i-(valores.length-1)/2,lin=(x.linha||0)*tam*1.7;
      const fim=[centro[0]+col*tam*1.55+(Math.random()-.5)*.25,centro[1]+tam/2,centro[2]+lin+(Math.random()-.5)*.3];
      const giro=giroY((Math.random()-.5)*.7),qf=Q.vezes(giro,Q.deAte(NOR[FACES_DADO.indexOf(x.v)],[0,1,0])),eixo=V.norma([Math.random()-.5,Math.random()*.4,Math.random()-.5]),voltas=9+Math.random()*7;
      const ini=[centro[0]+Math.cos(lado)*11+(Math.random()-.5)*2,centro[1]+7+Math.random()*2,centro[2]+Math.sin(lado)*11+(Math.random()-.5)*2];
      const o={malha:malhaDado,tex:tex("dado"+x.cor,()=>texDado(...T[x.cor])),pos:ini,rot:qf,esc:tam,rug:.22,dado:true};
      m.objetos.push(o);dadosNaMesa.push(o);
      let quique=0;
      await tween(1.15+i*.07,k=>{
        const s=1-Math.pow(1-k,2.3),q=[[0,.42,ini[1]-fim[1]],[.42,.72,2.2],[.72,.9,.7],[.9,1,.14]].findIndex(([a,b])=>k>=a&&k<=b);
        const[a,b,h]=[[0,.42,ini[1]-fim[1]],[.42,.72,2.2],[.72,.9,.7],[.9,1,.14]][Math.max(0,q)],u=(k-a)/(b-a);
        const y=q===0?h*(1-u*u):h*4*u*(1-u);
        if(q>quique){quique=q;Som.tocar("dado")}
        o.pos=[ini[0]+(fim[0]-ini[0])*s,fim[1]+Math.max(0,y),ini[2]+(fim[2]-ini[2])*s];
        o.rot=Q.vezes(Q.eixo(eixo,voltas*Math.pow(1-k,1.7)),qf);
      });
    }));
    await esperar(.3);
  }

  /* -------------------------------------------------------------- câmera */
  const larguraUtil=()=>canvas.clientWidth/Math.max(1,canvas.clientHeight);
  // Tela em pé: afasta para o tabuleiro inteiro caber na largura.
  function distBase(){const a=larguraUtil(),c=cena.camera;return c.dist*Math.max(1,(c.aspecto||1.25)/a)}
  function camInicial(ja){const c=cena.camera,d=distBase();Object.assign(cam.m,{az:c.az,el:c.el,dist:d,alvo:c.alvo.slice()});if(ja)Object.assign(cam,{az:c.az-.9,el:Math.min(1.35,c.el+.25),dist:d*1.5,alvo:c.alvo.slice()})}
  // Aproxima de um ponto, a menos que a pessoa esteja mexendo na câmera.
  function focar(p,zoom=.55){if(!seguir||!cena||agora()-ultimoToque<5)return;cam.m.alvo=[p[0],0,p[2]];cam.m.dist=distBase()*zoom}
  function abrir(){if(!cena||agora()-ultimoToque<5)return;const c=cena.camera;cam.m.alvo=c.alvo.slice();cam.m.dist=distBase()}
  function moverCamera(dt){
    const k=1-Math.exp(-dt*4.2),c=cena.camera;
    cam.m.el=clamp(cam.m.el,.28,1.5);cam.m.dist=clamp(cam.m.dist,c.min,Math.max(c.max,distBase()*1.25));
    const L=c.limite;cam.m.alvo=[clamp(cam.m.alvo[0],-L[0],L[0]),0,clamp(cam.m.alvo[2],-L[1],L[1])];
    for(const x of["az","el","dist"])cam[x]+=(cam.m[x]-cam[x])*k;
    cam.alvo=V.mix(cam.alvo,cam.m.alvo,k);
    desvio=desvio.map((v,i)=>v+(eu.desvio[i]-v)*k);m.camera.desvio=desvio;
    const ce=Math.cos(cam.el);
    m.camera.alvo=cam.alvo;m.camera.olho=V.soma(cam.alvo,[Math.sin(cam.az)*ce*cam.dist,Math.sin(cam.el)*cam.dist,Math.cos(cam.az)*ce*cam.dist]);
  }
  function ligarGestos(){
    const dedos=new Map();let mexeu=0,ini=null,pinca=0,ang=0,meio=null;
    const mover=(dx,dy)=>{const e=cam.dist*.0016,s=Math.sin(cam.az),c=Math.cos(cam.az);cam.m.alvo=[cam.m.alvo[0]-(dx*c+dy*s)*e,0,cam.m.alvo[2]-(-dx*s+dy*c)*e]};
    const girar=(dx,dy)=>{cam.m.az-=dx*.006;cam.m.el+=dy*.005};
    canvas.addEventListener("contextmenu",e=>e.preventDefault());
    canvas.addEventListener("pointerdown",e=>{
      Som.acordar();try{canvas.setPointerCapture(e.pointerId)}catch{}
      dedos.set(e.pointerId,[e.clientX,e.clientY]);
      if(dedos.size===1){mexeu=0;ini=e}else{mexeu=99;pinca=0}
    });
    canvas.addEventListener("pointermove",e=>{
      const a=dedos.get(e.pointerId);if(!a||!cena)return;
      const dx=e.clientX-a[0],dy=e.clientY-a[1];dedos.set(e.pointerId,[e.clientX,e.clientY]);
      if(dedos.size===1){
        mexeu+=Math.abs(dx)+Math.abs(dy);if(mexeu<9)return;ultimoToque=agora();
        const outro=e.buttons===2||e.shiftKey;(cena.camera.arrasto==="mover")!==outro?mover(dx,dy):girar(dx,dy);
      }else if(dedos.size===2){
        ultimoToque=agora();
        const[p,q]=[...dedos.values()],d=Math.hypot(p[0]-q[0],p[1]-q[1]),g=Math.atan2(q[1]-p[1],q[0]-p[0]),c=[(p[0]+q[0])/2,(p[1]+q[1])/2];
        if(pinca){
          cam.m.dist*=pinca/d;let da=g-ang;if(da>Math.PI)da-=2*Math.PI;if(da<-Math.PI)da+=2*Math.PI;cam.m.az+=da;
          cena.camera.arrasto==="mover"?girar(0,c[1]-meio[1]):mover(c[0]-meio[0],c[1]-meio[1]);
        }
        pinca=d;ang=g;meio=c;
      }
    });
    const solta=e=>{
      if(!dedos.delete(e.pointerId))return;pinca=0;
      if(e.type==="pointerup"&&!dedos.size&&mexeu<9&&cena&&ini){const r=canvas.getBoundingClientRect();eu.aoTocar(cena.toque(m.raio(e.clientX-r.left,e.clientY-r.top)))}
    };
    canvas.addEventListener("pointerup",solta);canvas.addEventListener("pointercancel",solta);
    canvas.addEventListener("wheel",e=>{e.preventDefault();ultimoToque=agora();cam.m.dist*=Math.exp(clamp(e.deltaY,-120,120)*.0012)},{passive:false});
  }

  /* ------------------------------------------------------- fila de eventos */
  async function escoar(){
    if(animando)return;animando=true;const g=geracao;
    try{
      while(fila.length&&g===geracao){
        const e=fila.shift(),novos=e.ev.filter(x=>x.s>ultimoEv);
        // Chegou muita coisa de uma vez (voltou depois de um tempo): mostra só o fim.
        const lista=novos.length>16?novos.slice(-3):novos;
        for(const ev of lista){
          if(g!==geracao)break;
          eu.aoEvento(ev,e);
          if(m&&cena&&!document.hidden)try{await cena.animar(ev,e)}catch(x){console.error(x)}
        }
        if(g!==geracao)break;
        ultimoEv=e.es;assentado=e;
        if(m&&cena)cena.atualizar(e);
        if(!fila.length)eu.aoAssentar(e);
      }
    }finally{if(g===geracao){animando=false;if(fila.length)escoar()}}
  }
  function receber(e,{direto=false}={}){
    if(direto||!assentado||assentado.partida!==e.partida){
      geracao++;fila=[];ultimoEv=e.es;assentado=e;animando=false;
      if(m){montar(e);cena.atualizar(e)}
      eu.aoAssentar(e);return;
    }
    fila.push(e);escoar();
  }
  function montar(e){
    m.soltarTudo();malhaDado=null;dadosNaMesa=[];texCache.forEach(t=>t.soltar());texCache.clear();
    jogo=e.jogo;cena=CENAS[jogo];CENARIOS[cena.cenario](m);cena.montar(e);camInicial(true);
  }

  /* --------------------------------------------------------------- quadro */
  function quadro(){
    quadroId=requestAnimationFrame(quadro);
    if(!m||!cena||!canvas.clientWidth)return;
    const t=agora()-t0,dt=t-tAnt;
    // Nada acontecendo: 30 quadros por segundo bastam e a bateria agradece.
    const parado=!tweens.size&&!m.particulas&&Math.abs(cam.dist-cam.m.dist)<.02&&Math.abs(cam.az-cam.m.az)<.001&&V.tam(V.sub(cam.alvo,cam.m.alvo))<.01;
    if(parado&&dt<.031)return;
    tAnt=t;passarTweens();moverCamera(Math.min(dt,.05));
    if(cena.quadro)cena.quadro(t,Math.min(dt,.05));
    m.desenhar(t);
    // Aparelho lento: baixa a qualidade um degrau por vez, sem perguntar.
    if(!parado&&!document.hidden&&prefs.qualidade==="auto"){medidos++;if(dt>.042)lento++;if(medidos>=70){if(lento>42)baixarQualidade();medidos=lento=0}}
  }
  const DEGRAUS=[{escala:2,sombra:2048,brilho:true},{escala:1.5,sombra:2048,brilho:true},{escala:1.25,sombra:1024,brilho:false},{escala:1,sombra:1024,brilho:false},{escala:.75,sombra:0,brilho:false}];
  let degrau=0;
  function aplicarDegrau(n){degrau=clamp(n,0,DEGRAUS.length-1);const d=DEGRAUS[degrau];if(m)Object.assign(m.qualidade,{escala:Math.min(d.escala,devicePixelRatio||1),sombra:d.sombra,brilho:d.brilho&&!!m.gl.getExtension("EXT_color_buffer_float")})}
  function baixarQualidade(){if(degrau<DEGRAUS.length-1)aplicarDegrau(degrau+1)}

  const eu={
    desvio:[0,0],   // para onde empurrar o tabuleiro na tela (−1 a 1), por causa do painel
    aoTocar(){},aoEvento(){},aoAssentar(){},
    // Devolve false quando o aparelho não consegue desenhar em 3D (o painel continua funcionando).
    iniciar(cv){
      canvas=cv;
      try{m=criarMotor(cv)}catch(e){console.warn(e);m=null;return false}
      t0=agora();ligarGestos();quadro();
      cv.addEventListener("webglcontextlost",e=>{e.preventDefault();m=null;cena=null});
      cv.addEventListener("webglcontextrestored",()=>{try{TEX_CENARIO_limpar();texCache.clear();m=criarMotor(cv);if(assentado)montar(assentado),cena.atualizar(assentado)}catch(e){console.warn(e)}});
      return true;
    },
    receber,rolar,limparDados,tween,esperar,tex,letreiroSobe,explosao,confete,focar,abrir,tirar,
    destacar(d){if(m&&cena)cena.destacar(d)},
    velocidade(v){velocidade=v},seguir(v){seguir=v;if(!v&&cena)abrir()},
    qualidade(q){aplicarDegrau({auto:0,alta:0,media:2,baixa:4}[q]??0)},
    recentrar(){if(cena){ultimoToque=-1e9;camInicial(false)}},
    sair(){geracao++;fila=[];assentado=null;animando=false;cena=null;if(m)m.soltarTudo()},
    get motor(){return m},get camera(){return cam},get ocupado(){return animando||fila.length>0},get estado(){return assentado},get tem3D(){return!!m},get degrau(){return degrau}
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)terminarTweens()});
  return eu;
})();
function TEX_CENARIO_limpar(){for(const k of Object.keys(TEX_CENARIO))delete TEX_CENARIO[k]}
