"use strict";
const legacySearchMusic=searchMusic;
const legacyFetchLrclibSong=fetchLrclibSong;
const SEARCH_HEADERS=LRCLIB_HEADERS;
const EDITION_WORDS=/\b(ao vivo|live|remaster(?:ed)?|remix|acoustic|acustic[oa]|karaoke|instrumental|official(?: audio| video)?|audio|video|lyrics?|letra|vers[aã]o|version|deluxe|edit|radio edit|bonus track)\b/gi;
const searchFold=fold; // mesma normaliza\u00e7\u00e3o usada para identificar m\u00fasicas (core.js)
function cleanEdition(s){return String(s||"").replace(/[\[(][^\])]*(?:ao vivo|live|remaster|remix|acoustic|acústic|official|video|audio|version|versão)[^\])]*[\])]/gi," ").replace(EDITION_WORDS," ").replace(/\s+/g," ").trim()}
function searchTokens(s){return new Set(searchFold(s).split(" ").filter(x=>x.length>1))}
/*
 * Mesma música, outra gravação.
 *
 * O LRCLIB guarda "Estamos de Pé - Ao Vivo", "Estamos de Pé (Ao Vivo) - Marcus
 * Salles" e "Estamos de Pé (Ao Vivo) (feat. Lucas Magno)"; o catálogo (Apple,
 * Deezer) mostra só "Estamos de Pé". A conferência exata recusava todas essas e
 * a letra, que estava lá, nunca abria. Aqui comparamos o NÚCLEO do título (sem
 * marca de edição, sem participação e sem o nome do artista repetido no fim) e
 * o artista sem título honorífico ("Pr Marcus Salles" = "Marcus Salles").
 *
 * Continua exigindo título E artista: "Estamos de Pé" de outro cantor é outra
 * música e nunca empresta a letra.
 */
const ARTIST_HONORIFICS=new Set(["pr","pra","pastor","pastora","ap","apostolo","apostola","bispo","bispa","missionario","missionaria","cantor","cantora","dj","mc"]);
function artistTokens(s){return new Set(searchFold(String(s||"").replace(/\s*[\(\[]?\b(?:feat\.?|ft\.?|part\.?|participação|participacao)\s.*$/i,"")).split(" ").filter(x=>x.length>1&&!ARTIST_HONORIFICS.has(x)))}
function sameArtist(a,b){
  const A=artistTokens(a),B=artistTokens(b);if(!A.size||!B.size)return false;
  const[menor,maior]=A.size<=B.size?[A,B]:[B,A];
  if(![...menor].every(x=>maior.has(x)))return false;
  // Um nome só ("Hungria") vale se for longo; senão "Davi" casaria com qualquer Davi.
  return menor.size>=2||[...menor][0].length>=5;
}
function coreTitle(title,artist){
  let t=cleanEdition(String(title||"").replace(/[\(\[]\s*(?:feat\.?|ft\.?|part\.?|participação|participacao|com)\s[^\)\]]*[\)\]]/gi," ").replace(/\s(?:feat\.?|ft\.?)\s.*$/i," "));
  // "Música - Artista": corta o fim só quando ele é o próprio artista (ou ficou
  // vazio depois de tirar "Ao Vivo"). "Medley - Parte 2" continua inteiro.
  const m=t.match(/^(.*\S)\s*[-–—|]\s*([^-–—|]*)$/);
  if(m){const resto=searchFold(m[2]);if(!resto||sameArtist(m[2],artist))t=m[1]}
  return t.replace(/[\s\-–—:|]+$/,"").trim();
}
function sameSongOtherVersion(record,song){
  return searchFold(coreTitle(record.trackName,record.artistName))===searchFold(coreTitle(song.title,song.artist))&&sameArtist(record.artistName,song.artist);
}
// Entre as versões da mesma música, prefere a de duração igual (a sincronia só
// vale para a mesma gravação), depois a que tem letra sincronizada.
function pickOtherVersion(rows,song){
  const cands=(rows||[]).filter(r=>r&&!r.instrumental&&(r.plainLyrics||r.syncedLyrics)&&sameSongOtherVersion(r,song));
  const perto=r=>song.duration&&r.duration?Math.abs(song.duration-r.duration)<=3:false;
  return cands.sort((a,b)=>(perto(b)-perto(a))||(!!b.syncedLyrics-!!a.syncedLyrics))[0]||null;
}
/*
 * Mesmo título, OUTRO artista — só por escolha do usuário.
 *
 * "Estamos de Pé" tem regravações (AtituD, Lagoinha Move, Felipe Casttro…) que
 * o LRCLIB não conhece, mas conhece a do Marcus Salles. Regravação costuma ter a
 * mesma letra, mas mesmo título de outro cantor também pode ser outra música —
 * então isto nunca é aplicado sozinho: a tela "não achei a letra" lista as
 * opções e quem decide é quem conhece a música.
 */
async function findSameTitleOtherArtists(song,limit=3){
  const nucleo=coreTitle(song.title,song.artist);if(!nucleo)return[];
  let r;try{r=await fetchRetrying(`https://lrclib.net/api/search?${new URLSearchParams({track_name:nucleo})}`,{headers:SEARCH_HEADERS})}catch{return[]}
  if(!r.ok)return[];
  const alvo=searchFold(nucleo),vistos=new Set(),saida=[];
  for(const x of await r.json()){
    if(!x||x.instrumental||!(x.plainLyrics||x.syncedLyrics))continue;
    if(searchFold(coreTitle(x.trackName,x.artistName))!==alvo||sameArtist(x.artistName,song.artist))continue;
    const quem=[...artistTokens(x.artistName)].join(" ");if(vistos.has(quem))continue;vistos.add(quem);
    saida.push(x);if(saida.length>=limit)break;
  }
  return saida;
}
function applyOtherVersion(song,x,outroArtista=false){
  if(outroArtista){
    Object.assign(song,{lyrics:x.plainLyrics||(x.syncedLyrics&&typeof parseLRC==="function"?parseLRC(x.syncedLyrics).map(l=>l.text).join("\n"):""),synced:"",duration:song.duration||x.duration||0,instrumental:false,source:"LRCLIB",
      lyricNote:`Letra de “${x.trackName}”, na voz de ${x.artistName}, escolhida por você para esta gravação de ${song.artist||"outro artista"} — confira se é a mesma composição.`,
      lyricSources:[`${x.trackName} — ${x.artistName}`]});
    return song;
  }
  const mesmaGravacao=!song.duration||(x.duration&&Math.abs(song.duration-x.duration)<=3);
  const plain=x.plainLyrics||(x.syncedLyrics&&typeof parseLRC==="function"?parseLRC(x.syncedLyrics).map(l=>l.text).join("\n"):"");
  Object.assign(song,{
    lyrics:plain,
    // Sincronia de outra gravação sairia fora do tempo: só fica se a duração bate.
    synced:mesmaGravacao?(x.syncedLyrics||""):"",
    duration:song.duration||x.duration||0,
    instrumental:false,source:"LRCLIB",
    lyricNote:`Letra da gravação “${x.trackName}”, de ${x.artistName}: é a mesma música em outra versão — confira repetições e trechos ao vivo.${mesmaGravacao||!x.syncedLyrics?"":" A sincronia ficou desligada porque a duração desta versão é diferente."}`,
    lyricSources:[`${x.trackName} — ${x.artistName}`]
  });
  return song;
}
function overlapScore(a,b){const A=searchTokens(a),B=searchTokens(b);if(!A.size||!B.size)return 0;let hit=0;A.forEach(x=>{if(B.has(x))hit++});return hit/Math.max(A.size,B.size)}
function titleSimilarity(a,b){
  const x=searchFold(a).replace(/ /g,""),y=searchFold(b).replace(/ /g,"");
  if(!x||!y||x.length>120||y.length>120)return 0;
  let previous=Array.from({length:y.length+1},(_,i)=>i);
  for(let i=1;i<=x.length;i++){
    const row=[i];
    for(let j=1;j<=y.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+(x[i-1]===y[j-1]?0:1));
    previous=row;
  }
  return 1-previous[y.length]/Math.max(x.length,y.length);
}
function candidateScore(m,q){
  const qf=searchFold(q),tf=searchFold(m.title),af=searchFold(m.artist),hay=(tf+" "+af).trim();
  // "Estamos de Pé - Ao Vivo" deve pontuar como "Estamos de Pé": sem isso a
  // versão do LRCLIB, que TEM letra, ficava atrás de uma dúzia de gravações de
  // catálogo sem letra.
  const core=coreTitle(m.title,m.artist),cf=searchFold(core),hayCore=(cf+" "+af).trim();
  let score=Math.max(overlapScore(q,hay),overlapScore(q,hayCore))*100;
  const titleMatch=Math.max(titleSimilarity(q,m.title),titleSimilarity(q,core));
  if(titleMatch>=.72)score+=titleMatch*100;
  if(hay===qf||hayCore===qf)score+=70;if(tf===qf||cf===qf)score+=55;if(hay.includes(qf)||qf.includes(hay)||qf.includes(hayCore))score+=25;
  // Dentro de resultados igualmente relevantes, texto disponível deve subir
  // acima de uma gravação que só existe no catálogo. Correspondência de artista
  // e título continua pesando mais para não destacar a letra da faixa errada.
  if(m.synced)score+=48;else if(m.lyrics)score+=36;
  if((m.sources||[]).includes("Vagalume"))score+=4;if((m.sources||[]).includes("Apple"))score+=3;if((m.sources||[]).includes("Deezer"))score+=2;if((m.sources||[]).includes("MusicBrainz"))score+=2;
  return score;
}
// Versões como "ao vivo", "acústica" e "remix" não são equivalentes.
// A busca antiga apagava essas marcas e podia juntar letra/duração de gravações
// diferentes. Só removemos ruído editorial e usamos álbum/duração quando há.
function songKey(m){
  const title=String(m.title||"").replace(/\b(official(?: audio| video)?|lyrics?|letra|video|audio)\b/gi," ");
  const artist=String(m.artist||"").replace(/\b(feat\.?|ft\.?|com)\b.*$/i,"");
  const album=searchFold(m.album||""),bucket=m.duration?Math.round(Number(m.duration)/5)*5:"";
  return `${searchFold(title)}|${searchFold(artist)}|${album}|${bucket}`;
}
function mergeSongs(rows,q){const map=new Map();for(const raw of rows){if(!raw||!raw.title)continue;const k=songKey(raw);const old=map.get(k);if(!old){const x={...raw,sources:[...(raw.sources||[raw.source].filter(Boolean))]};map.set(k,x);continue}const src=new Set([...(old.sources||[]),...(raw.sources||[raw.source].filter(Boolean))]);old.sources=[...src];for(const f of ["lyrics","synced","vagId","vagUrl","catalogUrl","appleId","album","duration","genre","bpm"]){if(!old[f]&&raw[f])old[f]=raw[f]}if((raw.synced||raw.lyrics)&&!(old.synced||old.lyrics)){old.lyrics=raw.lyrics||"";old.synced=raw.synced||""}}
  const all=[...map.values()];for(const m of all){m.source=m.sources.join(" + ");m._score=candidateScore(m,q)}return all.sort((a,b)=>b._score-a._score||String(a.title).localeCompare(String(b.title))).slice(0,35)}
function queryVariants(q){const out=[q];const clean=cleanEdition(q);if(searchFold(clean)!==searchFold(q)&&clean.length>2)out.push(clean);const noFeat=clean.replace(/\b(feat\.?|ft\.?|com)\b.*$/i,"").trim();if(noFeat.length>2&&!out.some(x=>searchFold(x)===searchFold(noFeat)))out.push(noFeat);const dash=q.split(/\s[-–—]\s/).map(x=>x.trim()).filter(x=>x.length>2);for(const x of dash)if(!out.some(v=>searchFold(v)===searchFold(x)))out.push(x);return out.slice(0,3)}
async function searchLrclib(q){if(sourceCoolingDown("lrclib"))return[];let r;try{r=await lrclibFreeSearch(q)}catch(e){markSource("lrclib",false,e.message);throw e}if(r.status===429){markSource("lrclib",false,429);return[]}if(!r.ok){markSource("lrclib",false,r.status);throw Error(`LRCLIB respondeu ${r.status}`)}markSource("lrclib",true);return(await r.json()).map(x=>({title:x.trackName||"Sem título",artist:x.artistName||"",album:x.albumName||"",duration:x.duration||0,lyrics:x.plainLyrics||"",synced:x.syncedLyrics||"",instrumental:!!x.instrumental,source:"LRCLIB",sources:["LRCLIB"],lrclibId:x.id||0}))}
async function searchVagalumeAdvanced(q,route="search.artmus"){
  if(sourceCoolingDown("vagalume"))return[];
  const key=state.keyVag?`&apikey=${encodeURIComponent(state.keyVag)}`:"";
  let r;try{r=await fetchRetrying(`https://api.vagalume.com.br/${route}?q=${encodeURIComponent(q)}&limit=10${key}`)}catch(e){markSource("vagalume",false,e.message);return[]}if(!r.ok){markSource("vagalume",false,r.status);return[]}markSource("vagalume",true);const d=await r.json();return((d.response&&d.response.docs)||[]).filter(x=>x.title).map(x=>({title:x.title,artist:x.band||"",album:"",duration:0,lyrics:"",synced:"",source:"Vagalume",sources:["Vagalume"],vagId:x.id||"",vagUrl:x.url?"https://www.vagalume.com.br"+x.url:""}))}
// Fontes por JSONP: a Apple e a Deezer não devolvem cabeçalho de CORS para
// fetch() direto do navegador, então o pedido vira uma tag <script> — a mesma
// técnica que já usávamos só para a Apple. Nenhuma das duas tem letra; entram
// só para achar a música certa (e a duração, que alimenta a rolagem automática)
// quando LRCLIB e Vagalume não conhecem essa versão.
function jsonp(src,callbackParam,timeout=8500){return new Promise(resolve=>{const cb=`estanteJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;const s=document.createElement("script");let done=false;const finish=data=>{if(done)return;done=true;clearTimeout(timer);try{delete window[cb]}catch{}s.remove();resolve(data)};window[cb]=finish;s.onerror=()=>finish(null);s.src=`${src}${src.includes("?")?"&":"?"}${callbackParam}=${cb}`;document.head.appendChild(s);const timer=setTimeout(()=>finish(null),timeout)})}
function searchItunes(q){return jsonp(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=BR&media=music&entity=song&limit=25`,"callback").then(data=>{markSource("itunes",!!data);return((data&&data.results)||[]).filter(x=>x.wrapperType==="track"&&x.kind==="song").map(x=>({title:x.trackName||"",artist:x.artistName||"",album:x.collectionName||"",genre:x.primaryGenreName||"",duration:x.trackTimeMillis?Math.round(x.trackTimeMillis/1000):0,lyrics:"",synced:"",source:"Apple",sources:["Apple"],catalogUrl:x.trackViewUrl||"",appleId:x.trackId||0}))})}
/*
 * MusicBrainz: catálogo aberto, sem chave e com CORS liberado para uso no
 * navegador.
 *
 * Não tem letra — entra por outro motivo. Ela conhece lançamento brasileiro,
 * regional e independente que Apple e Deezer não catalogam, e devolve o nome
 * do álbum e a duração exata da gravação. É isso que faz o LRCLIB casar no
 * /api/get (que exige álbum + duração) e a lyrics.ovh acertar a grafia do
 * artista. Ou seja: ajuda menos a "achar mais" e mais a identificar direito o
 * que já foi achado.
 *
 * O serviço pede no máximo uma consulta por segundo, então é chamada só uma
 * vez por busca — nunca dentro do laço de variações.
 */
async function searchMusicBrainz(q){
  const url=`https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(q)}&fmt=json&limit=12`;
  let r;try{r=await fetchSafe(url,{headers:{Accept:"application/json"}},10000)}catch{markSource("musicbrainz",false);return[]}
  if(!r.ok){markSource("musicbrainz",false,r.status);return[]}
  markSource("musicbrainz",true);
  const d=await r.json();
  return((d&&d.recordings)||[]).filter(x=>x&&x.title).map(x=>({
    title:x.title,
    artist:(x["artist-credit"]||[]).map(a=>a.name).filter(Boolean).join(", "),
    album:((x.releases||[])[0]||{}).title||"",
    duration:x.length?Math.round(x.length/1000):0,
    lyrics:"",synced:"",source:"MusicBrainz",sources:["MusicBrainz"],mbid:x.id||""
  }));
}
function searchDeezer(q){return jsonp(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=25&output=jsonp`,"callback").then(data=>{markSource("deezer",!!data&&!data.error);return((data&&data.data)||[]).map(x=>({title:x.title||"",artist:(x.artist&&x.artist.name)||"",album:(x.album&&x.album.title)||"",duration:x.duration||0,lyrics:"",synced:"",source:"Deezer",sources:["Deezer"],catalogUrl:x.link||"",deezerId:x.id||0}))})}
/*
 * Busca no que já está salvo neste aparelho: título, artista e o texto da letra.
 *
 * É a única busca que funciona sem internet, e a única que acha por trecho sem
 * depender do Vagalume — LRCLIB, Deezer e Apple só comparam título, artista e
 * álbum, nunca o conteúdo da letra. Como as músicas do repertório guardam a
 * letra inteira (inclusive as que você corrigiu na mão), procurar nelas por um
 * verso funciona sempre.
 */
function searchLocal(q){
  const alvo=searchFold(q);if(!alvo)return[];
  const achados=[],vistos=new Set();
  libraryItems().forEach(song=>{
    if(song.kind==="note")return;
    const cabeca=searchFold(`${song.title} ${song.artist}`);
    const corpo=searchFold(`${song.lyrics||""} ${song.synced||""}`);
    const noTitulo=cabeca.includes(alvo),naLetra=corpo.includes(alvo);
    if(!noTitulo&&!naLetra)return;
    const k=song.arrangementId||songIdentity(song);if(vistos.has(k))return;vistos.add(k);
    achados.push({...song,source:"Biblioteca",sources:["Biblioteca"],local:true,matchedLyrics:!noTitulo&&naLetra});
  });
  return achados;
}
// O que já está no aparelho vem primeiro: tem a letra baixada, as correções que
// você fez e o tom que você deixou marcado. O mesmo resultado vindo da rede é
// descartado para não aparecer duas vezes.
function withLocalFirst(locais,remotos){
  const vistos=new Set(locais.map(songIdentity));
  return[...locais,...(remotos||[]).filter(m=>!vistos.has(songIdentity(m)))];
}
async function smartSearchMusic(q){const variants=queryVariants(q),rows=[];const first=await Promise.allSettled([searchLrclib(q),searchVagalumeAdvanced(q),searchItunes(q),searchDeezer(q),searchMusicBrainz(q)]);first.forEach(x=>{if(x.status==="fulfilled")rows.push(...x.value)});let merged=mergeSongs(rows,q);
  // Uma busca pode juntar dois títulos de um medley. Catálogos frequentemente
  // ignoram a consulta completa e devolvem só o segundo título; nesse caso
  // procurar também o início resgata a gravação combinada. Só fazemos isso
  // quando nenhum título já corresponde bem à frase completa.
  const words=q.trim().split(/\s+/).filter(Boolean);
  if(words.length>=7&&!merged.some(x=>titleSimilarity(q,x.title)>=.78)){
    const prefix=words.slice(0,3).join(" ");
    const more=await Promise.allSettled([searchDeezer(prefix),searchItunes(prefix)]);
    more.forEach(x=>{if(x.status==="fulfilled")rows.push(...x.value)});
    merged=mergeSongs(rows,q);
  }
  if(merged.length<8&&variants.length>1){for(const v of variants.slice(1)){await new Promise(r=>setTimeout(r,300));try{rows.push(...await searchLrclib(v))}catch{}if(rows.length<60){try{rows.push(...await searchVagalumeAdvanced(v))}catch{}}merged=mergeSongs(rows,q);if(merged.length>=12)break}}
  if(merged.length<5){try{rows.push(...await searchVagalumeAdvanced(q,"search.excerpt"))}catch{}merged=mergeSongs(rows,q)}state.searchMeta={engine:"smart",count:merged.length,sources:[...new Set(merged.flatMap(x=>x.sources||[]))]};return merged}
searchMusic=async function(q){
  const requestedSource=state.source;
  if(requestedSource==="smart")return smartSearchMusic(q);
  try{return await legacySearchMusic(q)}catch(error){
    // Um modo com fonte exclusiva caiu: procure pelo que continua disponível.
    if(!["vagalume","lrclib"].includes(requestedSource)||error.source!==requestedSource)throw error;
    const alternatives=await smartSearchMusic(q);
    state.source="smart";state.searchMeta.fallbackFrom=requestedSource;updatePrefs();
    if(!alternatives.length)throw error;
    return alternatives;
  }
};
fetchLrclibSong=async function(song){
  if(song.title&&song.artist&&song.album&&song.duration){const qs=new URLSearchParams({track_name:song.title,artist_name:song.artist,album_name:song.album,duration:String(Math.round(song.duration))});try{const r=await fetchRetrying(`https://lrclib.net/api/get?${qs}`,{headers:SEARCH_HEADERS},15000);if(r.ok){const x=await r.json();
    // Só aceitar se veio texto de verdade. O LRCLIB responde 200 com
    // plainLyrics e syncedLyrics nulos em vários registros que não são
    // instrumentais; aceitar isso como sucesso abria a música EM BRANCO e
    // ainda impedia as reservas (Vagalume, acervo, lyrics.ovh) de rodarem,
    // porque a função retornava sem erro.
    if(x&&matchesLyricSong(x,song)&&(x.plainLyrics||x.syncedLyrics||x.instrumental)){
      Object.assign(song,{album:x.albumName||song.album||"",duration:x.duration||song.duration||0,lyrics:x.plainLyrics||"",synced:x.syncedLyrics||"",instrumental:!!x.instrumental,source:"LRCLIB"});
      return song;
    }
  }}catch{}}
  try{return await legacyFetchLrclibSong(song)}catch(first){
    // A mesma música em outra versão, procurada nas linhas que o LRCLIB já
    // devolveu. Se o título pedido tem marca de edição ("(Acústico)"), pergunta
    // de novo pelo nome limpo — uma consulta a mais, no máximo.
    let outraVersao=pickOtherVersion(first.rows,song);
    const limpo=coreTitle(song.title,song.artist);
    if(!outraVersao&&first.rows&&limpo&&searchFold(limpo)!==searchFold(song.title)){
      try{const qs=new URLSearchParams({track_name:limpo});if(song.artist)qs.set("artist_name",song.artist);const r=await fetchRetrying(`https://lrclib.net/api/search?${qs}`,{headers:SEARCH_HEADERS});if(r.ok)outraVersao=pickOtherVersion(await r.json(),song)}catch{}
    }
    if(state.keyVag&&!sourceCoolingDown("vagalume")){try{const hits=await searchVagalumeAdvanced(`${song.artist} ${song.title}`);const best=hits.sort((a,b)=>candidateScore(b,`${song.artist} ${song.title}`)-candidateScore(a,`${song.artist} ${song.title}`))[0];if(best){song.vagId=best.vagId;song.vagUrl=best.vagUrl;return await fetchVagalume(song)}}catch{}}
    // Reservas antes de desistir. Faixa achada só no catálogo (Apple ou Deezer)
    // abria com "encontrei a música, mas não a letra"; e sem chave do Vagalume
    // não havia mais nada a tentar.
    // O acervo do site vem primeiro: é conteúdo próprio, conferido, e responde
    // sem rede. Depois LiriQo e lyrics.ovh, que dispensam chave e aceitam CORS.
    try{const daCasa=await fetchFromAcervo(song);if(daCasa)return daCasa}catch{}
    // Antes do LiriQo: é a mesma base aberta e estável, já está baixada e abre
    // na hora. O LiriQo levou 17 s e falhou várias vezes nos testes de 22/10.
    if(outraVersao)return applyOtherVersion(song,outraVersao);
    try{const achou=await fetchLiriqoSong(song);if(achou)return achou}catch{}
    try{const achou=await fetchLyricsOvh(song);if(achou)return achou}catch{}
    throw first;
  }
};
// Uma fonte adicional com CORS. Aceitar somente metadados iguais evita que a
// busca do provedor associe uma letra de outra gravação a este resultado.
const liriqoCache=new Map(),liriqoPending=new Map();
async function fetchLiriqoExact(title,artist){
  const key=JSON.stringify([fold(title),fold(artist)]),cached=liriqoCache.get(key);
  if(cached&&Date.now()-cached.at<600000)return cached.text;
  if(liriqoPending.has(key))return liriqoPending.get(key);
  const request=requestLiriqoExact(title,artist).then(text=>{
    if(text){liriqoCache.delete(key);liriqoCache.set(key,{text,at:Date.now()});if(liriqoCache.size>50)liriqoCache.delete(liriqoCache.keys().next().value)}
    return text;
  }).finally(()=>liriqoPending.delete(key));
  liriqoPending.set(key,request);return request;
}
function liriqoText(track){
  if(typeof track?.plain==="string"&&track.plain.trim())return track.plain.trim();
  if(Array.isArray(track?.timed)){const text=track.timed.map(line=>typeof line?.text==="string"?line.text:"").filter(Boolean).join("\n");if(text)return text}
  if(typeof track?.lrc==="string")return parseLRC(track.lrc).map(line=>line.text).join("\n");
  return "";
}
async function requestLiriqoExact(title,artist){
  const attempts=[new URLSearchParams({title,artist}),new URLSearchParams({Q:title+" "+artist})];
  for(const params of attempts){
    let r;try{r=await fetchRetrying(`https://api.liriqo-alfarrizi.my.id/v1/lyrics?${params}`,{headers:{Accept:"application/json"}},25000)}catch(error){markSource("liriqo",false,error.message);throw error}
    if(!r.ok){markSource("liriqo",r.status===404,r.status);return null}
    markSource("liriqo",true);const d=await r.json();
    if(fold(cleanEdition(d.metadata?.title))!==fold(cleanEdition(title))||fold(d.metadata?.artist)!==fold(artist))continue;
    for(const track of [d.primary,...(Array.isArray(d.tracks)?d.tracks:[])]){
      if(!track)continue;
      if(track.title&&fold(cleanEdition(track.title))!==fold(cleanEdition(title)))continue;
      if(track.artist&&fold(track.artist)!==fold(artist))continue;
      const text=liriqoText(track);
      if(text.length>=40)return text.replace(/\r\n/g,"\n");
    }
  }
  return null;
}
async function fetchLiriqoSong(song){
  if(!song.title||!song.artist)return null;
  try{
    const exact=await fetchLiriqoExact(song.title,song.artist);
    if(exact){song.lyrics=exact;song.synced="";song.source="LiriQo";return song}
  }catch{}
  // Alguns medleys não têm transcrição da gravação completa. Para ensaio,
  // juntar duas gravações conhecidas é útil, mas a origem deve ficar explícita.
  const title=fold(song.title);
  if(!title.includes("jubilo")||!title.includes("leao")||!title.includes("tribo")||!title.includes("juda"))return null;
  const parts=[
    {title:"Ouve-se o Júbilo",artist:"Marcos Góes"},
    {title:"Ele É o Leão da Tribo de Judá",artist:"Corinhos Evangélicos"}
  ];
  try{
    const texts=await Promise.all(parts.map(part=>fetchLiriqoExact(part.title,part.artist)));
    if(texts.some(text=>!text))return null;
    song.lyrics=parts.map((part,i)=>`[${part.title} — ${part.artist}]\n${texts[i]}`).join("\n\n");
    song.synced="";
    song.source="LiriQo";
    song.lyricNote="Versão de ensaio montada de duas gravações; confira a ordem e as repetições do seu medley.";
    song.lyricSources=parts.map(part=>`${part.title} — ${part.artist}`);
    return song;
  }catch{return null}
}
// Só letra simples: nada de cifra nem de marcação de tempo. Serve para não
// deixar a música sem texto nenhum quando as outras fontes falham.
//
// Ela casa por nome exato, então erra com "Fulano feat. Sicrano" ou
// "Canção (Ao Vivo)". Por isso tenta também a versão limpa do nome — é a
// diferença entre achar e não achar em boa parte dos casos.
async function fetchLyricsOvh(song){
  if(!song.artist||!song.title)return null;
  const semFeat=String(song.artist).replace(/\s*(\(|\[)?\b(feat\.?|ft\.?|part\.?|participação)\b.*$/i,"").trim();
  const semEdicao=cleanEdition(song.title);
  const tentativas=[[song.artist,song.title]];
  if(semFeat&&semEdicao&&(semFeat!==song.artist||semEdicao!==song.title))tentativas.push([semFeat||song.artist,semEdicao||song.title]);
  for(const[art,tit]of tentativas){
    let r;try{r=await fetchSafe(`https://api.lyrics.ovh/v1/${encodeURIComponent(art)}/${encodeURIComponent(tit)}`,{headers:{Accept:"application/json"}},15000)}catch{continue}
    if(!r.ok)continue;
    let texto="";try{texto=String((await r.json()||{}).lyrics||"").trim()}catch{}
    if(!texto)continue;
    markSource("lyricsovh",true);
    song.lyrics=texto.replace(/\r\n/g,"\n");song.synced="";song.source="lyrics.ovh";
    return song;
  }
  markSource("lyricsovh",false);
  return null;
}
/*
 * A letra já vem junto com o resultado da busca.
 *
 * Apple, Deezer e MusicBrainz identificam a gravação mas não têm letra: o
 * resultado deles abria "Encontrei a música, mas não a letra". Depois que a
 * lista aparece, cada resultado sem letra entre os primeiros é conferido no
 * LRCLIB por título + artista (medido: ~0,3 s por consulta, 6 de 6 músicas com
 * letra). A mesma regra da abertura vale aqui: título e artista precisam bater
 * (pickOtherVersion) e a sincronia só fica se a duração confere (±3 s).
 *
 * Só o LRCLIB entra: medido no navegador, Vagalume, textyl, lyrist e
 * simpmusic recusam a chamada, e lyrics.ovh e LiriQo levam ~5 s e quase sempre
 * não acham — ficam só para o clique, como reserva.
 *
 * `ativo()` diz se a busca ainda é a atual; `aoMudar()` redesenha a lista.
 */
const ENRICH_LIMIT=12,ENRICH_PARALLEL=4;
function fillResultLyrics(song,pick){
  const exactTitle=searchFold(pick.trackName)===searchFold(song.title);
  const sameTake=!song.duration||(pick.duration&&Math.abs(song.duration-pick.duration)<=3);
  if(exactTitle&&sameTake){
    const plain=pick.plainLyrics||(pick.syncedLyrics&&typeof parseLRC==="function"?parseLRC(pick.syncedLyrics).map(l=>l.text).join("\n"):"");
    Object.assign(song,{lyrics:plain,synced:pick.syncedLyrics||"",duration:song.duration||pick.duration||0,instrumental:false,lrclibId:pick.id||0});
  }else applyOtherVersion(song,pick);
  song.sources=[...new Set([...(song.sources||[]),"LRCLIB"])];
  song.source=song.sources.join(" + ");
  return song;
}
async function enrichResultsWithLyrics(results,{ativo=()=>true,aoMudar=()=>{}}={}){
  const pending=results.slice(0,ENRICH_LIMIT).filter(s=>!s.local&&!s.acervo&&!s.instrumental&&!s.lyrics&&!s.synced&&s.title&&s.artist);
  let changed=0,next=0;
  async function worker(){
    while(next<pending.length){
      const song=pending[next++];
      if(!ativo()||sourceCoolingDown("lrclib"))return;
      const base=coreTitle(song.title,song.artist)||song.title;
      try{
        const qs=new URLSearchParams({track_name:base,artist_name:song.artist});
        const r=await fetchSafe(`https://lrclib.net/api/search?${qs}`,{headers:SEARCH_HEADERS},8000);
        if(!r.ok){markSource("lrclib",false,r.status);continue}
        markSource("lrclib",true);
        const pick=pickOtherVersion(await r.json(),song);
        if(!pick||!ativo()||song.lyrics||song.synced)continue;
        fillResultLyrics(song,pick);changed++;aoMudar(song);
      }catch(e){markSource("lrclib",false,e.message)}
    }
  }
  await Promise.all(Array.from({length:Math.min(ENRICH_PARALLEL,pending.length)},worker));
  return changed;
}
