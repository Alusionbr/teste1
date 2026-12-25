"use strict";
/* Contas do 3D: vetores [x,y,z], quatérnios [x,y,z,w] e matrizes 4×4 por coluna. PURO. */
const V={
  soma:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  vezes:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],
  ponto:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cruz:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  tam:a=>Math.hypot(a[0],a[1],a[2]),
  norma(a){const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},
  mix:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
};
const Q={
  id:()=>[0,0,0,1],
  eixo(e,ang){const n=V.norma(e),s=Math.sin(ang/2);return[n[0]*s,n[1]*s,n[2]*s,Math.cos(ang/2)]},
  vezes:(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],
  // Menor giro que leva o vetor a até o vetor b (unitários).
  deAte(a,b){
    const d=V.ponto(a,b);
    if(d<-.9999)return Q.eixo(Math.abs(a[0])>.9?[0,1,0]:V.cruz(a,[1,0,0]),Math.PI);
    const c=V.cruz(a,b),q=[c[0],c[1],c[2],1+d],l=Math.hypot(...q);
    return q.map(x=>x/l);
  }
};
const M={
  id:()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),
  vezes(a,b,o=new Float32Array(16)){
    for(let c=0;c<4;c++)for(let l=0;l<4;l++)o[c*4+l]=a[l]*b[c*4]+a[4+l]*b[c*4+1]+a[8+l]*b[c*4+2]+a[12+l]*b[c*4+3];
    return o;
  },
  // Posição, giro e escala (número ou [x,y,z]).
  trs(p,q,e,o=new Float32Array(16)){
    const[x,y,z,w]=q,[sx,sy,sz]=typeof e==="number"?[e,e,e]:e;
    o[0]=(1-2*(y*y+z*z))*sx;o[1]=2*(x*y+z*w)*sx;o[2]=2*(x*z-y*w)*sx;o[3]=0;
    o[4]=2*(x*y-z*w)*sy;o[5]=(1-2*(x*x+z*z))*sy;o[6]=2*(y*z+x*w)*sy;o[7]=0;
    o[8]=2*(x*z+y*w)*sz;o[9]=2*(y*z-x*w)*sz;o[10]=(1-2*(x*x+y*y))*sz;o[11]=0;
    o[12]=p[0];o[13]=p[1];o[14]=p[2];o[15]=1;
    return o;
  },
  perspectiva(fov,asp,n,f){const t=1/Math.tan(fov/2),o=new Float32Array(16);o[0]=t/asp;o[5]=t;o[10]=(f+n)/(n-f);o[11]=-1;o[14]=2*f*n/(n-f);return o},
  orto(r,n,f){const o=new Float32Array(16);o[0]=1/r;o[5]=1/r;o[10]=-2/(f-n);o[14]=-(f+n)/(f-n);o[15]=1;return o},
  olhar(de,para,cima=[0,1,0]){
    const z=V.norma(V.sub(de,para)),x=V.norma(V.cruz(cima,z)),y=V.cruz(z,x);
    return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-V.ponto(x,de),-V.ponto(y,de),-V.ponto(z,de),1]);
  },
  inversa(m){
    const o=new Float32Array(16),a=m,b=[];
    b[0]=a[0]*a[5]-a[1]*a[4];b[1]=a[0]*a[6]-a[2]*a[4];b[2]=a[0]*a[7]-a[3]*a[4];b[3]=a[1]*a[6]-a[2]*a[5];b[4]=a[1]*a[7]-a[3]*a[5];b[5]=a[2]*a[7]-a[3]*a[6];
    b[6]=a[8]*a[13]-a[9]*a[12];b[7]=a[8]*a[14]-a[10]*a[12];b[8]=a[8]*a[15]-a[11]*a[12];b[9]=a[9]*a[14]-a[10]*a[13];b[10]=a[9]*a[15]-a[11]*a[13];b[11]=a[10]*a[15]-a[11]*a[14];
    const d=1/(b[0]*b[11]-b[1]*b[10]+b[2]*b[9]+b[3]*b[8]-b[4]*b[7]+b[5]*b[6]);
    o[0]=(a[5]*b[11]-a[6]*b[10]+a[7]*b[9])*d;o[1]=(a[2]*b[10]-a[1]*b[11]-a[3]*b[9])*d;o[2]=(a[13]*b[5]-a[14]*b[4]+a[15]*b[3])*d;o[3]=(a[10]*b[4]-a[9]*b[5]-a[11]*b[3])*d;
    o[4]=(a[6]*b[8]-a[4]*b[11]-a[7]*b[7])*d;o[5]=(a[0]*b[11]-a[2]*b[8]+a[3]*b[7])*d;o[6]=(a[14]*b[2]-a[12]*b[5]-a[15]*b[1])*d;o[7]=(a[8]*b[5]-a[10]*b[2]+a[11]*b[1])*d;
    o[8]=(a[4]*b[10]-a[5]*b[8]+a[7]*b[6])*d;o[9]=(a[1]*b[8]-a[0]*b[10]-a[3]*b[6])*d;o[10]=(a[12]*b[4]-a[13]*b[2]+a[15]*b[0])*d;o[11]=(a[9]*b[2]-a[8]*b[4]-a[11]*b[0])*d;
    o[12]=(a[5]*b[7]-a[4]*b[9]-a[6]*b[6])*d;o[13]=(a[0]*b[9]-a[1]*b[7]+a[2]*b[6])*d;o[14]=(a[13]*b[1]-a[12]*b[3]-a[14]*b[0])*d;o[15]=(a[8]*b[3]-a[9]*b[1]+a[10]*b[0])*d;
    return o;
  },
  aplicar(m,p,w=1){const[x,y,z]=p;return[m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w,m[3]*x+m[7]*y+m[11]*z+m[15]*w]}
};
// "#rrggbb" → cor linear, que é como a luz soma de verdade.
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
function corLinear(hex){const n=parseInt(hex.slice(1),16);return[linear((n>>16&255)/255),linear((n>>8&255)/255),linear((n&255)/255)]}
const suave=t=>t*t*(3-2*t);
