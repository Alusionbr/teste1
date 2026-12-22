"use strict";
/*
 * Quais serviços de busca de vídeo estão vivos agora? Usa a internet de verdade, então
 * não roda na CI. Serviço público some sem avisar: rode quando a busca começar a falhar.
 *
 *   node karaoke/tests/busca-real.js                       mede os de INSTANCIAS_BUSCA
 *   node karaoke/tests/busca-real.js https://outro.servico mede também os candidatos
 *
 * Só serve para o app o que devolver vídeos E `access-control-allow-origin`.
 */
const {INSTANCIAS_BUSCA,mapearPiped}=require("../busca-youtube.js");
const SITE="https://alusionbr.github.io";
global.miniaturaYouTube=()=>"";
async function medir(base){
  const inicio=Date.now(),tempo=()=>`${Date.now()-inicio} ms`;
  try{
    const r=await fetch(`${base}/search?${new URLSearchParams({q:"evidências karaokê",filter:"videos"})}`,{headers:{Origin:SITE},signal:AbortSignal.timeout(10000)});
    if(!r.ok)return{base,ok:false,texto:`status ${r.status} em ${tempo()}`};
    const cors=r.headers.get("access-control-allow-origin"),n=mapearPiped(await r.json()).length;
    return{base,ok:n>0&&(cors==="*"||cors===SITE),texto:`${n} vídeos, CORS ${cors||"ausente"}, ${tempo()}`};
  }catch(e){return{base,ok:false,texto:`${e.name}: ${e.message} em ${tempo()}`}}
}
(async()=>{
  const r=await Promise.all([...INSTANCIAS_BUSCA,...process.argv.slice(2)].map(b=>medir(b.replace(/\/$/,""))));
  r.forEach(x=>console.log(x.ok?"✓":"✗",x.base,"—",x.texto));
  if(!r.some(x=>x.ok)){console.log("Nenhum serviço respondeu: a busca só funciona com a chave do YouTube.");process.exitCode=1}
})();
