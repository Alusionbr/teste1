"use strict";
/*
 * "Adicionar pelo nome" (tela): escolhe o vídeo de karaokê sozinho, busca a letra
 * sincronizada e já põe a música na playlist. É o que o campo único de Nova música
 * e o "Adicionar várias de uma vez" usam (ui.js liga os botões).
 *
 * A escolha pode errar: toda música adicionada aqui volta com "Trocar vídeo" e
 * "Tirar". Se nenhum vídeo toca fora do YouTube, nada entra na fila: letra sozinha
 * não pode ser apresentada como música pronta para tocar.
 */
const AUTO={};   // musicaId → {musica, item, video, alternativas, letra, jaExistia} da última adição

// Letra pela linha digitada. Com artista: busca exata (acharLetra); sem artista, a
// primeira da busca livre, que já vem com a sincronizada na frente. Falha vira null.
async function procurarLetraDaLinha(titulo,artista){
  try{
    if(artista){const x=await acharLetra({title:titulo,artist:artista});return x&&(x.synced||x.lyrics)?x:null}
    const lista=await buscarLetras(titulo);
    return lista.find(r=>r.synced||r.lyrics)||null;
  }catch{return null}
}

async function adicionarPeloNome({titulo,artista},{comLetra=true}={}){
  const ja=musicaParecida(titulo,artista);
  const precisaVideo=!(ja&&ja.playback),precisaLetra=comLetra&&!(ja&&temLetra(ja));
  const [letra,res]=await Promise.all([
    precisaLetra?procurarLetraDaLinha(titulo,artista):null,
    precisaVideo?resolverPlayback(`${titulo} ${artista}`.trim(),{chave:K.dados.prefs.keyYT,titulo,artista}).catch(erro=>({erro})):null
  ]);
  if(res&&res.erro)throw res.erro;
  const video=res&&res.video||null;
  if(precisaVideo&&!video)throw Error("Não achei um vídeo para tocar esta música. Escolha outra versão antes de adicionar à festa.");
  const playback=video?{tipo:"youtube",id:video.id,titulo:video.titulo,duracao:video.duracao||0}:null;
  // Letra sincronizada só se for da mesma gravação do vídeo; senão entra como texto sem tempo.
  const ajustada=ajustarLetraAoVideo(letra,video?video.duracao:(ja&&ja.playback&&ja.playback.duracao)||0);
  const comTexto=ajustada?{synced:ajustada.synced,lyrics:ajustada.lyrics}:{};
  let m;
  if(ja)m=editarMusica(ja.id,{...(playback?{playback}:{}),...(letra&&!temLetra(ja)?comTexto:{})});
  else m=criarMusica({
    title:!artista&&letra&&letra.title?letra.title:titulo,
    artist:artista||(letra?letra.artist:""),
    album:letra?letra.album:"",
    duration:ajustada&&ajustada.sincronizada&&letra.duration?letra.duration:(video?video.duracao:0)||(letra&&letra.duration)||0,
    ...comTexto,playback
  });
  const item=adicionarItem(garantirPlaylist(),m.id,"","");
  await salvarEstado();
  const alternativas=res?(res.alternativas||(res.erro&&res.erro.alternativas)||[]):[];
  const entrada={musica:m,item,video,alternativas,letra,letraAjustada:ajustada,jaExistia:!!ja,semVideo:precisaVideo&&!video,aviso:res&&res.aviso||""};
  AUTO[m.id]=entrada;
  return entrada;
}

/* ------------------------------------------------ preparar música sem playback */
// Música que está na playlist mas ainda não tem com o que tocar. "Áudio por fora" é escolha
// da família (audioExterno) e não conta.
const faltaPlayback=m=>!!m&&!m.playback&&!m.audioExterno;
const preparandoVideo=new Map();   // musicaId → promessa: palco e segundo plano não buscam duas vezes
function prepararVideoDaMusica(id){
  if(preparandoVideo.has(id))return preparandoVideo.get(id);
  const m=acharMusica(id);
  if(!faltaPlayback(m))return Promise.resolve();
  const p=(async()=>{
    const r=await resolverPlayback(`${m.title} ${m.artist}`.trim(),{chave:K.dados.prefs.keyYT,titulo:m.title,artista:m.artist,duracaoEsperada:m.duration});
    if(faltaPlayback(acharMusica(id))){
      editarMusica(id,{playback:{tipo:"youtube",id:r.video.id,titulo:r.video.titulo,duracao:r.video.duracao||0}});
      await salvarEstado();
    }
  })().finally(()=>preparandoVideo.delete(id));
  preparandoVideo.set(id,p);
  return p;
}
// Com a festa aberta, vai preparando as próximas músicas uma por vez, sem competir com a que
// está tocando (a conferência espera). O que falhar é tentado de novo na vez da música.
let preparandoResto=false;
async function prepararRestoDaFesta(){
  if(preparandoResto)return;
  preparandoResto=true;
  const tentadas=new Set();
  try{
    while(P.aberto&&P.modo==="festa"){
      const prox=P.itens.slice(P.indice+1).map(i=>acharMusica(i.musicaId)).find(m=>faltaPlayback(m)&&!tentadas.has(m.id));
      if(!prox)return;
      if(!await YouTubeBase.aguardarLivre(1500))continue;
      tentadas.add(prox.id);
      try{await prepararVideoDaMusica(prox.id)}catch{}
    }
  }finally{preparandoResto=false}
}

function htmlEntradaAuto(e){
  const m=e.musica,v=e.video;
  const letra=temSincronia(m)?`<span class="selo ok">✓ letra sincronizada</span>`:temLetra(m)?`<span class="selo meio">letra sem tempo${e.letraAjustada&&e.letraAjustada.descartouSincronia?" (gravação diferente do vídeo)":""}</span>`:`<span class="selo falta">sem letra</span>`;
  const dif=v&&e.letra&&e.letra.duration?diferencaDuracao(e.letra.duration,v.duracao):0;
  const linhaVideo=v
    ?`▶ ${esc(v.titulo)}${v.compartilhado?" · salvo pela comunidade":v.duracao?" · "+fmt(v.duracao):""}${v.duvida?` · <b>confira se é este mesmo</b>`:""}${dif?` · vídeo ${dif>0?"mais longo":"mais curto"} que a letra (${Math.abs(dif)} s)`:""}`
    :(m.playback?`▶ ${esc(m.playback.titulo||"playback já salvo")}`:"⚠ nenhum vídeo que toque aqui: use “Escolher vídeo”");
  return `<li class="autoItem" data-musica="${esc(m.id)}"><div class="autoTexto"><b>${esc(m.title)}</b><small>${esc(m.artist)}${e.jaExistia?" · já estava nas músicas":""}</small><small>${linhaVideo}</small><span class="selos">${letra}</span></div>
    <div class="autoAcoes"><button type="button" data-auto="trocar">${v||m.playback?"Trocar vídeo":"Escolher vídeo"}</button><button type="button" data-auto="tirar">Tirar</button></div>
    <ul class="lista videos autoVideos" hidden></ul></li>`;
}
function htmlFalhaAuto(texto,mensagem){
  return `<li class="autoItem falhou"><div class="autoTexto"><b>${esc(texto)}</b><small>${esc(mensagem)}</small></div></li>`;
}

// Troca o playback da música (já conferido que toca) e devolve a entrada atualizada.
async function trocarVideoDaEntrada(musicaId,video){
  const e=AUTO[musicaId];if(!e)return null;
  const m=editarMusica(musicaId,{playback:{tipo:"youtube",id:video.id,titulo:video.titulo,duracao:video.duracao||0}});
  await salvarEstado();
  const anterior=e.video;
  e.alternativas=[...(anterior&&anterior.id!==video.id?[anterior]:[]),...(e.alternativas||[]).filter(x=>x.id!==video.id)];
  e.musica=m;e.video={...video,duvida:false};e.semVideo=false;
  return e;
}

// Tira da playlist; a música some junto só se foi criada agora (as que já existiam ficam).
async function tirarEntrada(musicaId){
  const e=AUTO[musicaId];if(!e)return;
  removerItem(playlistAtiva(),e.item&&e.item.id);
  if(!e.jaExistia)await removerMusica(musicaId);
  delete AUTO[musicaId];
  await salvarEstado();
}
