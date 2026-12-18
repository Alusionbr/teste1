"use strict";
function renderMissingLyrics(song,message,cancelada=false){
  const catalogSources=(song.sources||[]).some(source=>["Apple","Deezer","MusicBrainz"].includes(source))||["Apple","Deezer","MusicBrainz"].includes(song.source);
  const title=cancelada?"Busca cancelada.":catalogSources?"Encontrei a música, mas não a letra.":"Não consegui abrir esta letra.";
  const down=[sourceDown("lrclib")?` LRCLIB indisponível${sourceStatus.lrclib.detail?` (${sourceStatus.lrclib.detail})`:""}.`:"",sourceDown("vagalume")?" O Vagalume está indisponível no momento.":"",sourceDown("liriqo")?" LiriQo indisponível no momento.":""] .join("");
  // Fonte fora do ar costuma ser passageira: avisa e oferece repetir sem o
  // usuário ter de refazer a busca do zero.
  const passageira=down?" Pode ser instabilidade passageira: toque em “Tentar de novo”.":"";
  const isJubilo=/jubil|tribo de juda/.test(fold(song.title));
  const isMedley=/[\/]|\b(?:medley|mashup|pot-pourri)\b/i.test(song.title||"");
  const hint=isJubilo?(isMedley?"Este resultado é o medley pedido, mas nenhuma fonte de texto retornou sua letra.":"Se você procura a combinação com “Ele é o Leão da Tribo de Judá”, escolha um resultado marcado como medley."):"Tente outra versão ou cole uma letra sua.";
  const detail=cancelada?"Você interrompeu a busca desta letra. Toque em “Tentar de novo” para procurar outra vez ou cole a sua letra.":catalogSources
    ?`O catálogo identifica a gravação, mas não fornece letra. As fontes de texto consultadas não encontraram esta versão.${down}${passageira} ${hint}`
    :`${message||"Nenhuma fonte devolveu texto para esta versão."}${down}${passageira}`;
  const paper=$("paper");paper.innerHTML=`<div class="emptyPaper"><b>${esc(title)}</b><small>${esc(detail)}</small></div>`;
  const actions=document.createElement("div");actions.className="missingActions";
  const again=document.createElement("button");again.type="button";again.textContent="Tentar de novo";
  again.onclick=()=>{forgetSourceFailures();openSong(song)};
  const retry=document.createElement("button");retry.type="button";retry.textContent="Buscar outras versões";
  retry.onclick=()=>{$("searchInput").value=song.title||"";state.source="smart";$("searchForm").requestSubmit();if(matchMedia("(max-width:900px)").matches)toggleSidebar()};
  const paste=document.createElement("button");paste.type="button";paste.textContent="Colar minha letra";
  paste.onclick=()=>openPasteDialog(song);
  actions.append(again,retry,paste);paper.querySelector(".emptyPaper").appendChild(actions);
  offerSameTitle(song,paper.querySelector(".emptyPaper"));
  const links=[],vagUrl=safeUrl(song.vagUrl),catalogUrl=safeUrl(song.catalogUrl);if(vagUrl)links.push(`<a href="${esc(vagUrl)}" target="_blank" rel="noopener">Ver no Vagalume</a>`);if(catalogUrl)links.push(`<a href="${esc(catalogUrl)}" target="_blank" rel="noopener">Ver referência da faixa</a>`);$("credits").innerHTML=links.join(" · ")
}
/*
 * Regravação de outro artista: oferece, sem aplicar sozinho, a letra das
 * versões com o mesmo título que o LRCLIB conhece. Um toque usa a letra, grava
 * no repertório e mostra no rodapé de quem ela veio.
 */
async function offerSameTitle(song,box){
  const pedido=openSongRequest;
  let opcoes=[];try{opcoes=await findSameTitleOtherArtists(song)}catch{}
  if(!opcoes.length||pedido!==openSongRequest||state.current!==song||!box.isConnected)return;
  const area=document.createElement("div");area.className="missingActions sameTitle";
  const dica=document.createElement("small");dica.textContent="Se for regravação da mesma música, use a letra de outra versão:";
  area.appendChild(dica);
  opcoes.forEach(x=>{
    const b=document.createElement("button");b.type="button";b.textContent=`Letra de ${x.artistName}`;b.title=`${x.trackName} — ${x.artistName}`;
    b.onclick=()=>{if(state.current!==song)return;applyOtherVersion(song,x,true);persistCurrent();renderCurrentLyrics();updateSaveButton();renderCredits(song);notify(`Letra de ${x.artistName} aplicada. Confira se é a mesma composição.`,true)};
    area.appendChild(b);
  });
  box.appendChild(area);
}
function renderCredits(song){
  const vagUrl=safeUrl(song.vagUrl);
  if(song.instrumental)$("credits").textContent="Faixa instrumental.";else if(song.lyricNote)$("credits").textContent=`${song.lyricNote} Fontes: ${(song.lyricSources||[]).join("; ")} via ${song.source}. Direitos reservados aos autores e editoras.`;else if(vagUrl&&song.source==="Vagalume")$("credits").innerHTML=`Letra publicada por <a href="${esc(vagUrl)}" target="_blank" rel="noopener">Vagalume</a>. Direitos reservados aos autores e editoras.`;else $("credits").textContent=`Letra obtida em ${song.source||"conteúdo colado"}. Direitos reservados aos autores e editoras.`;
}
let openSongRequest=0;
// Depois deste prazo a tela de busca avisa que está lenta.
const SEARCH_SLOW_MS=20000;
// Tela de espera da letra. Nunca fica sem saída: dá para colar a própria letra
// ou cancelar a busca a qualquer momento.
function renderSearching(song,slow){
  const paper=$("paper");
  paper.innerHTML=`<div class="emptyPaper"><b>${slow?"A busca está demorando…":"Buscando a melhor versão…"}</b><small>${slow?"As fontes de letra estão lentas agora. Espere mais um pouco, cancele ou cole a sua letra.":"Consultando as fontes disponíveis."}</small></div>`;
  const actions=document.createElement("div");actions.className="missingActions";
  const paste=document.createElement("button");paste.type="button";paste.textContent="Colar minha letra";paste.onclick=()=>openPasteDialog(song);
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cancelar busca";
  cancel.onclick=()=>{openSongRequest++;renderMissingLyrics(song,"",true)};
  actions.append(paste,cancel);paper.querySelector(".emptyPaper").appendChild(actions);
}
async function openSong(song){
  const requestId=++openSongRequest;
  if(typeof window.setLyricsSelectionMode==="function"&&document.body.classList.contains("selectingLyrics"))window.setLyricsSelectionMode(false);
  stopAll();state.current=song;state.lines=[];state.lrc=[];lastActive=-1;$("songTitle").textContent=song.title||"Sem título";$("songArtist").textContent=(song.artist||"SEM ARTISTA").toUpperCase();$("paperViewport").scrollTop=0;$("credits").textContent="";$("syncBtn").disabled=true;$("keyControl").hidden=true;$("capoControl").hidden=true;$("sectionBar").hidden=true;applySongPrefs(song);updateControls();updateSaveButton();
  // Troca o vídeo já aqui, antes da busca de letra que pode esperar até 12s de
  // rede: se ficasse atrás do await, o som da música anterior continuaria saindo
  // da caixa enquanto a tela já mostrava o título da próxima.
  karaokeOnSongChange();
  EstanteBacking.onSongChange();
  if(!song.lyrics&&!song.synced){
    renderSearching(song,false);
    // A cadeia de fontes soma esperas (LRCLIB, Vagalume, LiriQo, lyrics.ovh, cada
    // uma com repetição) e podia deixar a tela parada por minutos. Passado o
    // prazo, avisa e mantém as saídas visíveis; se a letra chegar depois, ela
    // ainda aparece sozinha.
    const slowTimer=setTimeout(()=>{if(requestId===openSongRequest&&state.current===song&&!song.lyrics&&!song.synced)renderSearching(song,true)},SEARCH_SLOW_MS);
    // As fontes preenchem a música que recebem. Trabalhar numa cópia impede que
    // uma resposta atrasada (busca cancelada, letra colada nesse meio-tempo)
    // sobrescreva o que a pessoa fez com esta música.
    const work={...song};
    const tryVagalume=song.vagId&&state.keyVag&&!sourceCoolingDown("vagalume");
    const keepLinks=()=>{if(work.vagId&&!song.vagId)song.vagId=work.vagId;if(work.vagUrl&&!song.vagUrl)song.vagUrl=work.vagUrl};
    try{if(tryVagalume)await fetchVagalume(work);else await fetchLrclibSong(work)}catch(first){
      clearTimeout(slowTimer);
      if(requestId!==openSongRequest)return;
      if(tryVagalume){try{await fetchLrclibSong(work);if(requestId!==openSongRequest)return;notify(`O Vagalume não respondeu; carreguei uma versão de ${work.source||"outra fonte"}.`,true)}catch{if(requestId===openSongRequest){keepLinks();renderMissingLyrics(song,first.message)}return}}else{keepLinks();renderMissingLyrics(song,first.message);return}
    }
    clearTimeout(slowTimer);
    if(requestId!==openSongRequest)return;
    Object.assign(song,work);
    persistCurrent();
  }
  if(requestId!==openSongRequest)return;
  renderCurrentLyrics();updateSaveButton();renderCredits(song);
}
// Redesenha a letra da música aberta a partir do que está em state.current.
// Serve para abrir a música e também depois de editar a letra, sem consultar a
// rede de novo.
function renderCurrentLyrics(){
  const song=state.current;if(!song)return;
  state.lrc=song.synced?parseLRC(song.synced):[];
  // Letra sincronizada passa pelo mesmo classify() da letra comum: sem isso,
  // toda linha do .lrc virava "lyric" e a música perdia cifra, transposição,
  // capotraste e atalhos de seção só por ser temporizada.
  state.lines=state.lrc.length?state.lrc.map(x=>classify(x.text)):(song.lyrics||"").split(/\r?\n/).map(classify);
  renderPaper();
  $("syncBtn").disabled=state.karaoke||EstanteBacking.isFollowing()||!state.lrc.length;
  const temCifra=state.lines.some(x=>x.type==="chord");
  $("keyControl").hidden=!temCifra;$("capoControl").hidden=!temCifra;
  renderSectionBar();
  applyAutoSpeed();
}
function renderPaper(){const p=$("paper");p.className="paper"+(state.lrc.length?" synced":"");p.innerHTML="";if(!state.lines.length){p.innerHTML='<div class="emptyPaper">Sem letra disponível para esta versão.</div>';return}state.lines.forEach((l,i)=>{const d=document.createElement("div");d.className="lineLyric "+(l.type==="chord"?"chord":l.type==="section"?"section":l.type==="blank"?"blank":"");d.dataset.i=i;d.textContent=l.type==="chord"?transposeLine(l.text,chordShift()):l.text;if(state.lrc.length)d.onclick=()=>tapSyncLine(i);p.appendChild(d)})}

/*
 * Toque na letra sincronizada.
 *
 * Cada linha era um botão de reposicionar sem confirmação: apoiar o dedo para
 * segurar o tablet saltava o tempo da música e, com a sincronia desligada,
 * ligava ela sozinha. Perder o lugar por encostar na tela é falha de palco.
 *
 * Agora o toque simples só pausa — a mesma reação que a rolagem já tinha, e
 * quem encostou sem querer só precisa apertar Sincro de novo. Reposicionar
 * exige toque duplo, que é deliberado e não sai por acidente.
 *
 * O pointerdown do viewport (ui.js) é quem pausa, e chega antes deste clique;
 * pausouNoToque conta isso aqui para a dica não aparecer por cima da pausa.
 */
const DOUBLE_TAP_MS=400;
let pausouNoToque=false,ultimaLinhaTocada=-1,ultimoToqueEm=0,ultimaDicaEm=-Infinity;
function tapSyncLine(i){
  if(document.body.classList.contains("selectingLyrics"))return;
  const agora=performance.now();
  const duplo=i===ultimaLinhaTocada&&(agora-ultimoToqueEm)<DOUBLE_TAP_MS;
  ultimaLinhaTocada=i;ultimoToqueEm=agora;
  if(duplo){ultimaLinhaTocada=-1;seekSync(i);return}
  if(pausouNoToque){pausouNoToque=false;return}
  if(agora-ultimaDicaEm<4000)return;
  ultimaDicaEm=agora;
  notify("Toque duas vezes na linha para tocar a partir dela.",true);
}

/*
 * O laço de animação tem vários interessados e uma variável só.
 *
 * `raf` guarda um handle só, e rolagem e sincronia sempre puderam cancelá-lo na
 * saída porque eram dois modos que nunca rodavam juntos — cada um chamava
 * stopAll() no outro. Com o karaokê são três, e aí cancelar direto quebra:
 * ligar e desligar a rolagem durante o karaokê matava o laço do karaokê e a
 * letra congelava com o vídeo tocando.
 *
 * Agora ninguém desliga o laço sem antes conferir se sobrou alguém precisando
 * dele, e ninguém liga um segundo laço por cima de um que já roda (dois laços
 * fariam a rolagem andar no dobro da velocidade).
 */
function startTick(){if(raf)return;lastFrame=performance.now();tick()}
function stopTickIfIdle(){if(state.scrolling||state.syncing||state.karaoke)return;if(raf)cancelAnimationFrame(raf);raf=null}

// karaokeStop() só pausa o vídeo — não apaga state.karaoke. stopAll() roda a
// cada troca de música (openSong chama primeiro que tudo); se derrubasse o
// modo, o karaokê se desligaria sozinho a cada música da fila.
function stopAll(){EstanteBacking.stop();state.scrolling=false;state.syncing=false;stopTickIfIdle();lastActive=-1;syncOffset=0;pixelRest=0;$("paper").querySelectorAll(".active,.past").forEach(x=>x.classList.remove("active","past"));updateControls();releaseAwake();karaokeStop()}
// Nenhum dos dois liga durante o karaokê: os três escreveriam no mesmo
// scrollTop (ou no mesmo relógio) ao mesmo tempo — Rolar por velocidade,
// Sincro pelo relógio interno, karaokê pelo relógio do vídeo.
function toggleScroll(){if(state.karaoke||EstanteBacking.isFollowing())return;if(state.syncing)toggleSync();state.scrolling=!state.scrolling;if(state.scrolling){highlightVisibleLine();keepAwake();startTick()}else{stopTickIfIdle();releaseAwake()}updateControls()}
function toggleSync(){if(state.karaoke||EstanteBacking.isFollowing())return;if(!state.lrc.length)return;if(state.scrolling)toggleScroll();state.syncing=!state.syncing;if(state.syncing){keepAwake();syncStart=performance.now()-syncOffset*1000;startTick()}else{stopTickIfIdle();releaseAwake()}updateControls()}
// No karaokê o relógio é o do vídeo, não o interno (syncStart): reposicionar
// tem de mandar o comando pro player, senão os dois relógios divergem — a
// letra volta para onde a sincronia interna estava, o vídeo continua de onde já
// estava.
function seekSync(i){if(!state.lrc[i])return;if(EstanteBacking.isFollowing()){EstanteBacking.seekLyric(state.lrc[i].t);return;}if(state.karaoke){karaokeSeek(state.lrc[i].t);highlight(i);return}syncOffset=state.lrc[i].t;syncStart=performance.now()-syncOffset*1000;highlight(i);if(!state.syncing)toggleSync()}
function setHighlight(i,follow){if(i===lastActive)return;lastActive=i;const nodes=$("paper").children;[...nodes].forEach((n,k)=>{n.classList.toggle("active",k===i);n.classList.toggle("past",k<i)});const n=nodes[i];if(follow&&n)$("paperViewport").scrollTo({top:Math.max(0,n.offsetTop-$("paperViewport").clientHeight*.38),behavior:"smooth"})}
function highlight(i){setHighlight(i,true)}
// Na rolagem livre, o foco visual da janela marca o trecho atual.
function highlightVisibleLine(){const nodes=[...$("paper").children];if(!nodes.length)return;const viewport=$("paperViewport");const focus=viewport.scrollTop+viewport.clientHeight*.38;let i=0;for(let k=0;k<nodes.length;k++){if(nodes[k].offsetTop<=focus)i=k;else break}while(i>0&&state.lines[i]?.type==="blank")i--;setHighlight(i,false)}
/*
 * Um quadro nunca vale mais que MAX_DT.
 *
 * requestAnimationFrame congela quando a aba some. Sem teto, o primeiro quadro
 * na volta trazia todo o tempo ausente de uma vez: 40 segundos olhando uma
 * notificação viravam um salto de 720 px, que muitas vezes batia no fim da
 * letra e desligava a rolagem sozinha. Voltar ao app no meio da música e achar
 * a letra no fim, parada, é falha de palco.
 */
const MAX_DT=0.1;
function tick(){raf=requestAnimationFrame(tick);const now=performance.now(),dt=Math.min((now-lastFrame)/1000,MAX_DT);lastFrame=now;if(state.scrolling){pixelRest+=state.speed*dt;const px=Math.floor(pixelRest);if(px){pixelRest-=px;$("paperViewport").scrollTop+=px;if(atScrollEnd())toggleScroll()}highlightVisibleLine()}if(state.syncing){syncOffset=(now-syncStart)/1000;let i=-1;for(let k=0;k<state.lrc.length;k++){if(state.lrc[k].t<=syncOffset)i=k;else break}if(i>=0)highlight(i)}
  // O relógio aqui não é o nosso (now-syncStart): é o do vídeo, extrapolado em
  // karaoke.js entre as entregas do player. Com .lrc, a varredura linear que
  // acha a linha é a MESMA de cima — só a origem do tempo muda. Sem .lrc (a
  // maioria das músicas), quem decide a posição é karaokeScrollPosition().
  if(state.karaoke){karaokeWatchdog();const kt=karaokeLyricTime();if(state.lrc.length){let i=-1;for(let k=0;k<state.lrc.length;k++){if(state.lrc[k].t<=kt)i=k;else break}if(i>=0)highlight(i)}else karaokeScrollPosition(kt)}}
/*
 * Fim da rolagem = a última linha chegou ao rodapé da tela.
 *
 * Usa a mesma medida de scrollDistance() (autoscroll.js), e não o scrollHeight:
 * abaixo da última linha só existe o preenchimento de 55vh e os créditos. Parar
 * no scrollHeight faria a letra continuar subindo depois do último verso, até
 * sumir por cima — justamente no fim da música, quando você quer vê-la.
 *
 * A folga é de 4px: com 2px, zoom fracionário ou devicePixelRatio quebrado
 * faziam o alvo nunca ser alcançado e a rolagem ficava presa rodando no fim.
 */
function atScrollEnd(){return $("paperViewport").scrollTop>=scrollDistance()-4}

// Exporta o workspace v4 completo. A chave "setlist" continua saindo com o
// repertório ativo para que arquivos novos ainda abram em versões antigas.
function exportSetlist(){
  const data=workspaceSnapshot();data.exportedAt=new Date().toISOString();data.setlist=state.setlist;
  const a=document.createElement("a"),blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  a.href=URL.createObjectURL(blob);a.download=`estante-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
/*
 * Importação. Aceita workspace v4, pacote compartilhado e os formatos antigos
 * (um repertório só ou um array puro de músicas).
 *
 * Nunca escreve direto: até a versão anterior, importar substituía todos os
 * repertórios do aparelho em silêncio — bastava tocar em Importar por engano
 * para perder o show inteiro. Agora o arquivo é lido, resumido na tela, e só
 * então o usuário escolhe adicionar ou substituir.
 */
let incomingImport=null;
function importSetlist(file){const r=new FileReader();r.onload=()=>{try{
  const d=JSON.parse(r.result);
  if(d&&Array.isArray(d.setlists)&&d.setlists.length)askImportMode(d.setlists.map(normalizeSetlist),d.activeId,d);
  else if(d&&d.kind==="estante-setlist"&&d.setlist&&Array.isArray(d.setlist.songs))askImportMode([normalizeSetlist(d.setlist)],d.setlist.id,d);
  else{
    const raw=Array.isArray(d)?d:(d.setlist||d.repertorio);if(!Array.isArray(raw))throw 0;
    askImportMode([makeSetlist("Repertório importado",raw.map(normalizeSong))],"");
  }
}catch{notify("Arquivo de repertório inválido.")}};r.readAsText(file)}

function askImportMode(setlists,activeId,workspace=null){
  incomingImport={setlists,activeId,workspace};
  const musicas=setlists.reduce((t,s)=>t+s.songs.filter(x=>x.kind!=="note").length,0);
  const aqui=state.setlists.length,musicasAqui=state.setlists.reduce((t,s)=>t+s.songs.length,0);
  $("importSummary").textContent=`O arquivo tem ${setlists.length} repertório${setlists.length===1?"":"s"} e ${musicas} música${musicas===1?"":"s"}: ${setlists.map(s=>s.name).slice(0,3).join(", ")}${setlists.length>3?"…":""}.`;
  $("importWarning").textContent=`Substituir apaga o que está neste aparelho: ${aqui} repertório${aqui===1?"":"s"} e ${musicasAqui} música${musicasAqui===1?"":"s"}.`;
  $("importDialog").showModal();
}
function finishImport(mode){
  if(!incomingImport)return;
  const{setlists,activeId,workspace}=incomingImport;
  if(mode==="replace"){
    const migrated=EstanteDomain.migrate(workspace||{setlists,activeId});
    state.setlists=migrated.setlists;state.library=migrated.library;state.trash=migrated.trash;state.sessions=migrated.sessions;
    state.projects=migrated.projects.map(EstanteBeats.normalize).filter(Boolean);
    state.activeSetlistId=state.setlists.some(s=>s.id===migrated.activeId)?migrated.activeId:state.setlists[0].id;
  }else{
    // Entram como repertórios novos, com id próprio para não colidir com os que
    // já estão no aparelho.
    const projectIds=new Map();
    if(Array.isArray(workspace?.projects))workspace.projects.slice(0,250).map(EstanteBeats.normalize).filter(Boolean).forEach(project=>{
      if(state.projects.length>=250)return;
      const id=EstanteDomain.uid("beat");
      projectIds.set(project.id,id);
      state.projects.push({...project,id});
    });
    setlists.forEach(setlist=>{
      setlist.id=newSetlistId();
      setlist.songs.forEach(item=>{
        item.id=EstanteDomain.uid("item");
        const snapshots=[item,...(item.history||[]).map(entry=>entry.snapshot)];
        snapshots.forEach(song=>{
          if(song.backing?.kind==="project"&&projectIds.has(song.backing.id))song.backing.id=projectIds.get(song.backing.id);
        });
      });
      state.setlists.push(setlist);
    });
    state.activeSetlistId=setlists[0].id;
    state.library=EstanteDomain.rebuildLibrary(state.setlists,state.library);
  }
  stopAll();state.currentIndex=-1;bindActiveSetlist();saveSetlists();
  state.tab="setlist";renderList();updateSaveButton();$("importDialog").close();
  notify(mode==="replace"
    ?`Repertórios substituídos: ${state.setlists.length} no aparelho.`
    :`Adicionado${setlists.length===1?"":"s"} ${setlists.length} repertório${setlists.length===1?"":"s"}. Agora são ${state.setlists.length}.`,true);
  incomingImport=null;
}
async function fullscreen(){
  try{
    if(document.documentElement.requestFullscreen){
      if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();
      return;
    }
  }catch{}
  const sidebar=$("sidebar"),app=document.querySelector(".app"),on=document.body.dataset.wide==="on";
  if(on){delete document.body.dataset.wide;sidebar.style.display="";app.style.gridTemplateColumns="";$("fullscreenBtn").textContent="Tela cheia"}
  else{document.body.dataset.wide="on";sidebar.style.display="none";app.style.gridTemplateColumns="1fr";$("fullscreenBtn").textContent="Sair tela"}
}
/*
 * Manter a tela acesa enquanto a música está em uso.
 *
 * A guarda `!wakeLock` sozinha não bastava: ela é conferida ANTES do await, e
 * duas chamadas próximas (voltar para a aba + apertar Rolar) pediam dois locks
 * — o primeiro ficava órfão, sem referência para liberar. Por isso a trava
 * `pedindoWakeLock`, marcada antes de esperar.
 */
let pedindoWakeLock=false;
async function keepAwake(){
  if(!("wakeLock"in navigator)||wakeLock||pedindoWakeLock)return;
  pedindoWakeLock=true;
  try{
    const lock=await navigator.wakeLock.request("screen");
    // Enquanto esperávamos, o motivo de manter acesa pode ter acabado.
    if(!state.stage&&!state.scrolling&&!state.syncing&&!state.karaoke){await lock.release().catch(()=>{});return}
    wakeLock=lock;wakeLock.addEventListener("release",()=>wakeLock=null);
  }catch{}
  finally{pedindoWakeLock=false}
}
// Não havia release() em lugar nenhum: a tela seguia acesa até fechar a aba,
// queimando bateria muito depois do show acabar.
function releaseAwake(){
  if(!wakeLock||state.stage||state.scrolling||state.syncing||state.karaoke)return;
  const lock=wakeLock;wakeLock=null;
  try{lock.release()}catch{}
}
