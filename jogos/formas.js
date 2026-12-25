"use strict";
/*
 * Construtor de malhas. Uma Forma acumula vários sólidos coloridos numa malha só
 * (menos chamadas de desenho). `em(p,q,e)` define onde o próximo sólido entra e
 * `cor(hex,brilho)` a cor dele; brilho > 0 faz a superfície emitir luz.
 */
class Forma{
  constructor(){this.v=[];this.i=[];this.n=0;this.c=[1,1,1,0];this.m=M.id()}
  cor(hex,brilho=0){this.c=[...(typeof hex==="string"?corLinear(hex):hex),brilho];return this}
  em(p=[0,0,0],q=[0,0,0,1],e=1){this.m=M.trs(p,q,e);return this}
  vert(p,n,u=0,v=0){
    const m=this.m,q=M.aplicar(m,p);
    // Normal com escala não uniforme: divide pelo quadrado do tamanho de cada eixo.
    const s=[0,4,8].map(k=>m[k]*m[k]+m[k+1]*m[k+1]+m[k+2]*m[k+2]||1),k=V.norma(M.aplicar(m,[n[0]/s[0],n[1]/s[1],n[2]/s[2]],0));
    this.v.push(q[0],q[1],q[2],k[0],k[1],k[2],u,v,this.c[0],this.c[1],this.c[2],this.c[3]);
    return this.n++;
  }
  tri(a,b,c){this.i.push(a,b,c);return this}
  // Quadrilátero plano, na ordem anti-horária de quem olha de frente.
  quad(a,b,c,d,n,uv=[0,0,1,0,1,1,0,1]){
    n=n||V.norma(V.cruz(V.sub(b,a),V.sub(c,a)));
    const i=[a,b,c,d].map((p,k)=>this.vert(p,n,uv[k*2],uv[k*2+1]));
    return this.tri(i[0],i[1],i[2]).tri(i[0],i[2],i[3]);
  }
  // Caixa apoiada em y=0.
  caixa(l,a,p,uv){
    const x=l/2,z=p/2;
    this.quad([-x,0,z],[x,0,z],[x,a,z],[-x,a,z],0,uv).quad([x,0,-z],[-x,0,-z],[-x,a,-z],[x,a,-z],0,uv);
    this.quad([x,0,z],[x,0,-z],[x,a,-z],[x,a,z],0,uv).quad([-x,0,-z],[-x,0,z],[-x,a,z],[-x,a,-z],0,uv);
    return this.quad([-x,a,z],[x,a,z],[x,a,-z],[-x,a,-z]).quad([-x,0,-z],[x,0,-z],[x,0,z],[-x,0,z]);
  }
  // Caixa de cantos arredondados centrada na origem. `atlas(face)` devolve [u0,v0,u1,v1].
  caixaRedonda(l,a,p,r,seg=5,atlas=null){
    const h=[l/2-r,a/2-r,p/2-r],eixos=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];
    // Mais pontos perto da borda, onde a curva acontece.
    const passos=[];for(let k=0;k<=seg;k++)passos.push(-1+k/seg*.35);for(let k=0;k<=seg;k++)passos.push(.65+k/seg*.35);
    const T=[l/2,a/2,p/2],n=passos.length;
    eixos.forEach(([f,u,v],face)=>{
      const uv=atlas?atlas(face):[0,0,1,1],b=this.n;
      for(const y of passos)for(const x of passos){
        const c=[0,1,2].map(k=>(f[k]+u[k]*x+v[k]*y)*T[k]),q=c.map((z,k)=>Math.max(-h[k],Math.min(h[k],z)));
        const d=V.norma(V.sub(c,q)),nn=V.tam(V.sub(c,q))<1e-6?f:d;
        this.vert(V.soma(q,V.vezes(nn,r)),nn,uv[0]+(uv[2]-uv[0])*(x+1)/2,uv[1]+(uv[3]-uv[1])*(1-y)/2);
      }
      for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){const i=b+y*n+x;this.tri(i,i+1,i+n+1).tri(i,i+n+1,i+n)}
    });
    return this;
  }
  // Sólido de revolução. Perfil: [[raio,y],…] de baixo para cima; `quina` separa normais.
  torno(perfil,seg=24,quina=.6){
    const nor=[];
    for(let k=0;k<perfil.length-1;k++){const[a,b]=[perfil[k],perfil[k+1]];nor.push(V.norma([b[1]-a[1],-(b[0]-a[0]),0]))}
    for(let k=0;k<perfil.length-1;k++){
      const lado=(x,y)=>x&&y&&V.ponto(x,y)>quina?V.norma(V.soma(x,y)):null;
      const n0=lado(nor[k-1],nor[k])||nor[k],n1=lado(nor[k],nor[k+1])||nor[k],b=this.n;
      for(let s=0;s<=seg;s++){
        const t=s/seg*Math.PI*2,c=Math.cos(t),d=Math.sin(t);
        this.vert([perfil[k][0]*c,perfil[k][1],perfil[k][0]*d],[n0[0]*c,n0[1],n0[0]*d],s/seg,k/(perfil.length-1));
        this.vert([perfil[k+1][0]*c,perfil[k+1][1],perfil[k+1][0]*d],[n1[0]*c,n1[1],n1[0]*d],s/seg,(k+1)/(perfil.length-1));
      }
      for(let s=0;s<seg;s++){const i=b+s*2;this.tri(i,i+1,i+3).tri(i,i+3,i+2)}
    }
    return this;
  }
  cilindro(r0,r1,a,seg=20){return this.torno([[0,0],[r0,0],[r1,a],[0,a]],seg)}
  esfera(r,seg=16){const p=[];for(let k=0;k<=seg/2;k++){const t=-Math.PI/2+k/(seg/2)*Math.PI;p.push([Math.max(0,Math.cos(t))*r,Math.sin(t)*r])}return this.torno(p,seg,-1)}
  // Disco no plano y, com uv de cima (para mesa redonda com textura).
  disco(r,y,seg=64,uv=1){
    const c=this.vert([0,y,0],[0,1,0],.5*uv,.5*uv);let ant=-1;
    for(let s=0;s<=seg;s++){const t=-s/seg*Math.PI*2,x=Math.cos(t),z=Math.sin(t),i=this.vert([x*r,y,z*r],[0,1,0],(x*.5+.5)*uv,(z*.5+.5)*uv);if(ant>=0)this.tri(c,ant,i);ant=i}
    return this;
  }
}
