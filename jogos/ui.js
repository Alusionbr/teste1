"use strict";
/*
 * Telas e eventos. Liga a mesa (deste aparelho ou da sala) ao palco 3D e ao painel.
 *
 * O que está na tela é sempre `visto`: o último estado cuja animação já terminou.
 * O painel nunca se adianta ao tabuleiro, senão contaria o resultado do dado.
 */
const UI=(()=>{
  let tela="",visto=null,rascunho={},rascunhoDe="",enviando=false,enviado="",vitrine="",avisouVez="",lugares="";
  const convidado=()=>!!Cliente.codigo;
  const copia=x=>JSON.parse(JSON.stringify(x));
  // A mesma visão da mesa, venha daqui ou da sala.
  function mesa(){
    if(convidado())return Cliente.estado;
    const d=Mesa.dados;return d&&{...d,partida:d.partida};
  }
  function meus(){
    const m=mesa();if(!m)return[];
    return m.assentos.map((a,j)=>(convidado()?a.etiqueta===Cliente.etiqueta:a.tipo==="aqui")?j:-1).filter(j=>j>=0);
  }
  const vezDe=e=>e.vencedor===null?JOGOS[e.jogo].vez(e):-1;
  const semTabuleiro=()=>!Palco.tem3D||prefs.controle;

  /* --------------------------------------------------------------- telas */
  function irPara(t){
    if(t===tela)return;tela=t;document.body.dataset.tela=t;
    if(t!=="jogo"){$("cartaMesa").hidden=true;Palco.desvio=[0,0];deixarApagar()}else manterAcesa();
    $("btnVoltar").hidden=t==="inicio";
    window.scrollTo(0,0);
  }
  // Na entrada e no preparo, o tabuleiro de fundo mostra uma partida pela metade.
  function mostrarVitrine(id){
    document.body.dataset.jogo=id;
    if(vitrine===id&&Palco.estado)return;vitrine=id;
    if(semTabuleiro())return;
    const J=JOGOS[id],e=novaPartida(id,CORES.slice(0,4).map(c=>({nome:c.nome,cor:c.id})),{},20+id.length);
    for(let k=0;k<({ludo:90,magnata:420,conquista:26})[id]&&e.vencedor===null;k++)jogar(e,J.vez(e),J.robo(e,J.vez(e)));
    e.fase="vitrine";e.partida="vitrine-"+id;Palco.receber(copia(J.publico(e)),{direto:true});
  }

  // `enviado` evita repetir para o palco um estado que ele já recebeu.
  function sincronizar(){
    const m=mesa();
    atualizarSala();
    if(!m){if(tela==="jogo"||tela==="preparo"||tela==="espera"){irPara("inicio");desenharInicio()}return}
    document.body.dataset.jogo=m.jogo;
    if(m.fase==="jogando"&&m.partida){
      vitrine="";irPara("jogo");$("titulo").textContent=JOGOS[m.jogo].nome;
      const e=convidado()?m.partida:copia(JOGOS[m.jogo].publico(m.partida));
      if(!visto||visto.partida!==e.partida){$("historico").textContent="";if($("dlgFim").open)$("dlgFim").close()}
      const novo=!visto||visto.partida!==e.partida||visto.n!==e.n||visto.es!==e.es;
      if(semTabuleiro()){
        if(novo){const novos=visto&&visto.partida===e.partida?e.ev.filter(x=>x.s>visto.es):[];
        novos.slice(-12).forEach(ev=>aoEvento(ev,e));assentou(e)}
      }else if(!Palco.estado||Palco.estado.partida!==e.partida||enviado!==e.n+"/"+e.es){enviado=e.n+"/"+e.es;Palco.receber(e)}
      // Alguém entrou, saiu ou ficou ausente: o painel muda mesmo sem jogada nova.
      const l=JSON.stringify([m.assentos,meus()]);
      if(visto&&l!==lugares)desenharJogo();
      lugares=l;
    }else{
      visto=null;enviado="";mostrarVitrine(m.jogo);
      if(convidado()){irPara("espera");desenharEspera()}else{irPara("preparo");desenharPreparo()}
    }
  }

  /* -------------------------------------------------------------- início */
  function desenharInicio(){
    $("titulo").textContent="Mesa de Jogos";
    $("listaJogos").innerHTML=Object.values(JOGOS).map(J=>`<button type="button" class="jogoCard" data-jogo="${J.id}"><span class="arte">${J.icone}</span><b>${J.nome}</b><small>${J.resumo}</small><em>${J.min} a ${J.max} jogadores</em></button>`).join("");
    const d=Mesa.dados;$("btnContinuar").hidden=!(d&&d.fase==="jogando");
    if(d&&d.fase==="jogando")$("btnContinuar").textContent=`▶ Continuar ${JOGOS[d.jogo].nome}`;
    mostrarVitrine(vitrine||"magnata");
  }

  /* ------------------------------------------------------------- preparo */
  const ROTULO={aqui:"neste aparelho",celular:"no próprio aparelho",robo:"robô"};
  function desenharPreparo(){
    const d=Mesa.dados,J=JOGOS[d.jogo];
    $("titulo").textContent=J.nome;$("prepNome").textContent=`${J.icone} ${J.nome}`;$("prepResumo").textContent=J.resumo;
    if(!$("lugares").contains(document.activeElement)||document.activeElement.tagName!=="INPUT")
      $("lugares").innerHTML=d.assentos.map(a=>`<li><button type="button" class="pino grandePino" style="--cor:${corHex(a.cor)}" data-cor-de="${a.id}" aria-label="Trocar a cor de ${esc(a.nome)}"></button>
        ${a.tipo==="celular"?`<b>${esc(a.nome)}</b>`:`<input data-nome-de="${a.id}" value="${esc(a.nome)}" maxlength="18" aria-label="Nome do jogador">`}<small>${ROTULO[a.tipo]}</small><button type="button" class="redondo" data-tirar="${a.id}" aria-label="Tirar ${esc(a.nome)}">×</button></li>`).join("");
    const cheia=d.assentos.length>=J.max;$("btnMaisAqui").disabled=$("btnMaisRobo").disabled=cheia;
    $("opcoes").innerHTML=[...J.opcoes.map(o=>({...o,v:d.opcoes[o.id]})),{id:"limite",nome:"Tempo por jogada",valores:[[0,"Sem limite"],[90,"1 minuto e meio"],[45,"45 segundos"]],v:d.limite}]
      .map(o=>`<label class="campo"><span>${o.nome}</span><select data-op="${o.id}">${o.valores.map(([v,t],k)=>`<option value="${k}"${v===o.v?" selected":""}>${t}</option>`).join("")}</select></label>`).join("");
    const m=Mesa.podeComecar();$("btnComecar").disabled=!!m;$("btnComecar").textContent=m||"Começar a partida";
  }
  function desenharEspera(){
    const m=Cliente.estado;if(!m)return;const J=JOGOS[m.jogo],eu=meus()[0];
    $("titulo").textContent=J.nome;
    $("espTitulo").textContent=eu===undefined?"Procurando um lugar para você…":"Você está na mesa!";
    $("espTexto").textContent=eu===undefined?"Se a mesa estiver cheia, você assiste à partida daqui.":`${J.icone} ${J.nome}. Quem abriu a mesa começa a partida.`;
    $("espLugares").innerHTML=m.assentos.map((a,j)=>`<li><i class="pino" style="--cor:${corHex(a.cor)}"></i><b>${esc(a.nome)}</b><small>${j===eu?"você":a.tipo==="robo"?"robô":""}</small></li>`).join("");
  }

  /* ---------------------------------------------------------------- jogo */
  // Contexto do painel: o lugar que eu controlo agora e o que só ele pode ver.
  function contexto(){
    const e=visto,l=meus(),v=vezDe(e),j=l.includes(v)?v:l.length===1?l[0]:-1;
    const segredo=j<0?null:convidado()?Cliente.segredo:JOGOS[e.jogo].segredo(Mesa.dados.partida,j);
    return{e,j,minha:j>=0&&j===v,segredo,u:rascunho};
  }
  function aoEvento(ev,e){
    const txt=JOGOS[e.jogo].texto(ev,e);
    if(txt){const p=document.createElement("p");p.textContent=txt;const h=$("historico");h.append(p);while(h.children.length>40)h.firstChild.remove();h.scrollTop=h.scrollHeight}
    if(ev.t==="carta"&&ev.txt)mostrarCarta(ev);
    if(ev.t==="fim"){clearTimeout(aoEvento.fim);aoEvento.fim=setTimeout(()=>mostrarFim(),semTabuleiro()?300:2600)}
  }
  function mostrarCarta(ev){
    const c=$("cartaMesa");c.dataset.b=ev.b;$("cartaTitulo").textContent=ev.b==="surpresa"?"🎁 Surpresa":"✉️ Correio";$("cartaTexto").textContent=ev.txt;
    c.hidden=true;void c.offsetWidth;c.hidden=false;clearTimeout(mostrarCarta.t);mostrarCarta.t=setTimeout(()=>{c.hidden=true},3900);
  }
  function assentou(e){
    if(e.fase==="vitrine")return;
    visto=e;enviando=false;desenharJogo();
  }
  function desenharJogo(){
    const e=visto;if(!e||tela!=="jogo")return;
    const v=vezDe(e),m=mesa(),l=meus();
    $("placar").innerHTML=e.jogadores.map((p,j)=>{
      const x=JOGOS[e.jogo].placar(e).find(q=>q.j===j),a=m.assentos[j]||{};
      return `<li class="${j===v?"vez":""}${p.fora?" fora":""}" style="--cor:${corHex(p.cor)}"><b>${esc(p.nome)}</b><span>${x.valor}</span><small>${a.auto&&a.tipo!=="robo"?"ausente":x.detalhe}${l.includes(j)&&(convidado()||l.length===1)?" · você":""}</small></li>`}).join("");
    const c=contexto(),P=PAINEIS[e.jogo],marca=[e.partida,v,e.fase,c.j].join("/");
    if(marca!==rascunhoDe){const mesmaVez=rascunhoDe.split("/").slice(0,2).join()===[e.partida,v].join();rascunhoDe=marca;rascunho=mesmaVez?{aba:rascunho.aba}:{};c.u=rascunho}
    if(P.limpar)P.limpar(c);
    desenharPainel(c);
    const k=e.partida+"/"+v+"/"+e.rodada+"/"+(e.fase==="leilao"||e.fase==="troca");
    if(c.minha&&avisouVez!==k){avisouVez=k;if(navigator.vibrate)try{navigator.vibrate(60)}catch{}if(semTabuleiro())Som.tocar("vez")}
  }
  function desenharTopoPainel(){
    const e=visto,v=vezDe(e),m=mesa(),a=v>=0?m.assentos[v]:null;
    $("deQuem").innerHTML=v<0?"Fim de partida":`${pastilha(e,v)} ${contexto().minha?(meus().length>1?`Vez de ${esc(e.jogadores[v].nome)}`:"Sua vez"):`Vez de ${esc(e.jogadores[v].nome)}`}${a&&a.tipo==="robo"?" 🤖":""}${e.rodada?` · rodada ${e.rodada}${e.opcoes.rodadas?` de ${e.opcoes.rodadas}`:""}`:""}`;
  }
  function desenharPainel(c=contexto()){
    const e=visto,P=PAINEIS[e.jogo],corpo=$("painelCorpo"),v=vezDe(e);
    desenharTopoPainel();
    document.body.classList.toggle("minhaVez",c.minha);
    let h;
    if(e.vencedor!==null)h=`<button type="button" class="ouro grande" data-a="fimDeJogo">🏆 Ver o resultado</button>`;
    else if(c.minha)h=enviando?`<p class="dica">Enviando a jogada…</p>`:P.html(c);
    else{
      const a=mesa().assentos[v];
      h=`<p class="dica">${a.tipo==="robo"?"O robô está pensando.":a.auto?"Ausente: o robô joga por essa pessoa.":a.tipo==="celular"&&!convidado()?`Esperando ${esc(e.jogadores[v].nome)} jogar no próprio aparelho.`:"Acompanhe a jogada."}</p>`;
      if(e.jogo==="magnata"&&c.j>=0)h+=`<div class="linha">${btn("meusTerrenos",`🏘️ Meus terrenos (${CASAS_MAGNATA.filter((_,i)=>donoDe(e,i)===c.j).length})`)}</div>`;
      if(e.jogo==="conquista"&&c.segredo&&c.segredo.cartas.length)h+=`<p class="dica">Suas cartas: ${c.segredo.cartas.map(x=>SIMBOLOS[x.s]).join(" ")}</p>`;
    }
    const rol=corpo.scrollTop,foco=document.activeElement&&corpo.contains(document.activeElement)&&document.activeElement.dataset.c;
    corpo.innerHTML=h;corpo.scrollTop=rol;
    if(foco){const x=corpo.querySelector(`[data-c="${foco}"]`);if(x)x.focus()}
    abrirEspaco();
    $("segredos").hidden=!(c.segredo&&c.segredo.objetivo)||e.vencedor!==null;esconderSegredo();
    if(!semTabuleiro())Palco.destacar(c.minha&&!enviando&&e.vencedor===null?P.destaques(c):{});
    $("cantoQR").hidden=!(SalaHost.codigo&&!convidado()&&!meus().length);
  }
  // O painel cobre um pedaço do tabuleiro: empurra a imagem para o lado que sobra.
  function abrirEspaco(){
    const r=$("painel").getBoundingClientRect(),l=innerWidth,a=innerHeight;
    Palco.desvio=tela!=="jogo"?[0,0]:l>760?[r.height>a*.4?-r.width/l*.45:0,0]:[0,clamp(r.height/a*.75-.2,0,.3)];
  }
  async function jogada(a){
    if(!a){desenharPainel();return}
    if(!visto||enviando)return;const c=contexto();if(!c.minha)return;
    Som.acordar();
    if(!convidado()){const erro=Mesa.fazer(c.j,a,visto.n);if(erro){notify(erro);desenharPainel()}return}
    enviando=true;desenharPainel();const n=visto.n,erro=await Cliente.fazer(a,n);
    if(erro){enviando=false;notify(erro);desenharPainel();return}
    // Pedido recusado pela mesa não muda o estado: devolve os botões depois de um tempo.
    setTimeout(()=>{if(enviando&&visto&&visto.n===n){enviando=false;desenharPainel()}},6000);
  }
  function mostrarFim(){
    const m=mesa();if(!m||!m.partida||m.partida.vencedor===null||!m.partida.vencedor.length)return;
    const e=m.partida,J=JOGOS[e.jogo],pub=convidado()?e:J.publico(e);
    $("fimTitulo").textContent=`🏆 ${e.vencedor.map(j=>e.jogadores[j].nome).join(" e ")} venceu!`;
    const l=J.placar(pub);l.sort((a,b)=>e.vencedor.includes(b.j)-e.vencedor.includes(a.j));
    $("fimLista").innerHTML=l.map(x=>`<li>${pastilha(e,x.j)}<b>${esc(e.jogadores[x.j].nome)}</b><span>${x.valor}</span><small>${x.detalhe}${pub.objetivos?`<br>🎯 ${esc(textoObjetivo(pub.objetivos[x.j],e))}`:""}</small></li>`).join("");
    $("btnRevanche").hidden=$("btnOutro").hidden=convidado();
    if(!$("dlgFim").open)$("dlgFim").showModal();
  }
  function info(html){$("infoCorpo").innerHTML=html;if(!$("dlgInfo").open)$("dlgInfo").showModal()}
  function esconderSegredo(){$("segredoTexto").hidden=true}

  function aoTocar(alvo){
    if(tela!=="jogo"||!visto||!alvo)return;
    const c=contexto(),P=PAINEIS[visto.jogo];
    if(c.minha&&!enviando){const a=P.tocou(c,alvo);if(a)return jogada(a);desenharPainel(c)}
    if(alvo.t==="casa")info(fichaCasa(visto,alvo.i));
    else if(alvo.t==="terr"&&!c.minha){const t=TERR[alvo.i];notify(`${t.nome} (${CONTINENTES[t.cont].nome}): ${contarPalavra(visto.tropas[alvo.i],"tropa","tropas")} de ${visto.jogadores[visto.donos[alvo.i]].nome}.`,true)}
  }

  /* ---------------------------------------------------------------- sala */
  function atualizarSala(){
    const c=SalaHost.codigo;
    $("btnSala").hidden=!c&&!convidado();
    $("btnSala").textContent=convidado()?`🔗 ${Cliente.codigo}${{parada:" · mesa parada",sem_rede:" · sem internet",fechada:" · encerrada"}[Cliente.situacao]||""}`:`📱 ${c}${SalaHost.semRede?" · sem internet":SalaHost.aparelhos?` · ${SalaHost.aparelhos}`:""}`;
    $("btnAbrirSala").textContent=c?`📱 Mesa ${c}: mostrar o convite`:"Abrir a mesa pela internet";
    $("salaCodigo").textContent=c;$("qrCantoCodigo").textContent=c;
    if(c&&atualizarSala.c!==c){atualizarSala.c=c;for(const id of["qrSala","qrCanto"])try{QR.desenhar($(id),linkDaMesa(c))}catch(e){console.error(e)}}
  }
  async function abrirSala(){
    if(!SalaHost.codigo){
      $("btnAbrirSala").disabled=true;
      try{await SalaHost.abrir()}catch(e){notify(e.message);return}finally{$("btnAbrirSala").disabled=false}
    }
    atualizarSala();$("dlgSala").showModal();
  }
  let corEscolhida="";
  function pedirEntrada(codigo=""){
    $("entCodigo").value=codigo;$("entNome").value=prefs.nome;$("entErro").textContent="";corEscolhida=prefs.cor||CORES[Math.random()*CORES.length|0].id;
    $("entCores").innerHTML=CORES.map(c=>`<button type="button" class="pino grandePino${c.id===corEscolhida?" sel":""}" style="--cor:${c.hex}" data-cor="${c.id}" aria-label="${c.nome}" aria-pressed="${c.id===corEscolhida}"></button>`).join("");
    $("dlgEntrar").showModal();(codigo?$("entNome"):$("entCodigo")).focus();
  }
  async function entrarNaMesa(codigo,nome,cor){
    mudarPrefs({nome,cor});
    if(SalaHost.codigo)await SalaHost.fechar();
    await Cliente.entrar(codigo,{nome,cor});visto=null;irPara("espera");$("espTitulo").textContent="Entrando na mesa…";$("espLugares").textContent="";$("espTexto").textContent="";
    history.replaceState(null,"","?mesa="+codigo);
  }
  function sairDaMesa(){Cliente.sair();history.replaceState(null,"",location.pathname);visto=null;Palco.sair();vitrine="";irPara("inicio");desenharInicio();atualizarSala()}

  /* ---------------------------------------------------------------- menu */
  function abrirMenu(){
    $("pSom").checked=prefs.som;$("pSeguir").checked=prefs.seguir;$("pControle").checked=prefs.controle;$("pVelocidade").value=String(prefs.velocidade);$("pQualidade").value=prefs.qualidade;
    const jogando=tela==="jogo",d=Mesa.dados;
    $("btnEncerrar").hidden=!jogando;$("btnEncerrar").textContent=convidado()?"Sair da mesa":"Encerrar a partida";$("btnEncerrar").dataset.certeza="";
    $("btnRegras").hidden=tela==="inicio";
    // Quem abriu a mesa cuida de quem sumiu.
    $("menuLugares").innerHTML=jogando&&!convidado()?`<ul class="lugaresMenu">${d.assentos.map((a,j)=>d.partida.jogadores[j].fora?"":`<li><i class="pino" style="--cor:${corHex(a.cor)}"></i><b>${esc(d.partida.jogadores[j].nome)}</b>${a.tipo==="robo"?"":btn("ausente",a.auto?"Voltou":"Robô joga por ele",{ds:{id:a.id,v:a.auto?0:1}})}${SalaHost.codigo&&a.tipo!=="aqui"?btn("abrirLugar",a.aberto?"Esperando alguém…":"Dar o lugar",{ds:{id:a.id,v:a.aberto?0:1}}):""}</li>`).join("")}</ul>`:"";
    if(!$("dlgMenu").open)$("dlgMenu").showModal();
  }
  function aplicarPrefs(){
    Som.ligar(prefs.som);Palco.velocidade(prefs.velocidade);Palco.seguir(prefs.seguir);Palco.qualidade(prefs.qualidade);
    document.body.classList.toggle("sem3d",prefs.controle||!Palco.tem3D);
  }
  function telaCheia(){const e=document.documentElement;document.fullscreenElement?document.exitFullscreen():e.requestFullscreen?e.requestFullscreen().catch(()=>{}):notify("Neste aparelho, use Adicionar à Tela de Início para jogar em tela cheia.",true)}
  function reacaoNaTela(r){const p=document.createElement("span");p.innerHTML=`<b>${esc(r.e)}</b><small>${esc(r.nome)}</small>`;p.style.left=10+Math.random()*75+"%";$("reacoes").append(p);setTimeout(()=>p.remove(),3600)}

  /* -------------------------------------------------------------- eventos */
  const ao=(id,ev,fn)=>$(id).addEventListener(ev,fn);
  function ligar(){
    ao("listaJogos","click",e=>{const b=e.target.closest("[data-jogo]");if(!b)return;Som.acordar();const id=b.dataset.jogo;
      if(Mesa.dados&&Mesa.dados.fase==="jogando"&&!confirm("Há uma partida guardada neste aparelho. Começar outra apaga essa. Continuar?"))return;
      if(Mesa.dados&&SalaHost.codigo){Mesa.voltarAoPreparo();Mesa.trocarJogo(id)}else Mesa.criar(id)});
    ao("listaJogos","pointerover",e=>{const b=e.target.closest("[data-jogo]");if(b&&e.pointerType==="mouse"){clearTimeout(ligar.t);ligar.t=setTimeout(()=>{if(tela==="inicio")mostrarVitrine(b.dataset.jogo)},260)}});
    ao("btnContinuar","click",()=>{Som.acordar();sincronizar()});
    ao("btnEntrar","click",()=>pedirEntrada());
    ao("btnVoltar","click",()=>{
      if(convidado())return tela==="jogo"?abrirMenu():sairDaMesa();
      if(tela==="preparo"){SalaHost.fechar();Mesa.desfazer();irPara("inicio");desenharInicio()}
      else if(tela==="jogo"){visto=null;Palco.sair();vitrine="";irPara("inicio");desenharInicio()}
    });
    ao("btnMenu","click",abrirMenu);ao("btnSala","click",()=>convidado()?notify(`Você está na mesa ${Cliente.codigo}.`,true):$("dlgSala").showModal());
    ao("btnAbrirSala","click",abrirSala);
    ao("btnFecharSala","click",async()=>{$("dlgSala").close();await SalaHost.fechar();notify("Sala fechada.",true);sincronizar()});
    ao("btnCopiar","click",async()=>{const url=linkDaMesa(SalaHost.codigo);try{if(navigator.share)await navigator.share({title:"Mesa de Jogos",text:`Venha jogar! Código ${SalaHost.codigo}`,url});else{await navigator.clipboard.writeText(url);notify("Link copiado.",true)}}catch(e){if(e.name!=="AbortError")notify(url,true)}});
    ao("btnMaisAqui","click",()=>Mesa.sentar("aqui"));ao("btnMaisRobo","click",()=>Mesa.sentar("robo"));
    ao("lugares","click",e=>{
      const t=e.target.closest("[data-tirar]"),c=e.target.closest("[data-cor-de]");
      if(t)Mesa.levantar(t.dataset.tirar);
      if(c){const a=Mesa.dados.assentos.find(x=>x.id===c.dataset.corDe),k=CORES.findIndex(x=>x.id===a.cor);Mesa.editarLugar(a.id,{cor:CORES[(k+1)%CORES.length].id})}
    });
    ao("lugares","change",e=>{const id=e.target.dataset.nomeDe;if(!id)return;const primeiro=Mesa.dados.assentos.find(a=>a.tipo==="aqui");e.target.blur();if(primeiro&&primeiro.id===id&&e.target.value.trim())mudarPrefs({nome:e.target.value.trim()});Mesa.editarLugar(id,{nome:e.target.value})});
    ao("opcoes","change",e=>{const id=e.target.dataset.op,k=+e.target.value;id==="limite"?Mesa.limite([0,90,45][k]):Mesa.opcao(id,JOGOS[Mesa.dados.jogo].opcoes.find(o=>o.id===id).valores[k][0])});
    ao("btnComecar","click",()=>{Som.acordar();const m=Mesa.comecar();if(m)notify(m)});
    ao("btnSairMesa","click",sairDaMesa);

    ao("painelCorpo","click",e=>{
      const b=e.target.closest("[data-a]");if(!b||!visto)return;const n=b.dataset.a,c=contexto();
      if(n==="fimDeJogo")return mostrarFim();
      if(n==="ver")return info(fichaCasa(visto,+b.dataset.i));
      if(n==="meusTerrenos")return info(`<h2>🏘️ Meus terrenos</h2><ul class="terrenos">${CASAS_MAGNATA.map((x,i)=>donoDe(visto,i)===c.j?`<li><span class="terra" style="--grupo:${x.g?GRUPOS_MAGNATA[x.g].cor:"#6b7686"}">${esc(x.nome)}</span><span>${visto.hip[i]?"🏦":visto.nivel[i]===5?"🏨":"🏠".repeat(visto.nivel[i])}</span></li>`:"").join("")||"<li>Nenhum ainda.</li>"}</ul>`);
      if(c.minha)jogada(PAINEIS[visto.jogo].clique(c,n,b.dataset));
    });
    ao("painelCorpo","change",e=>{const n=e.target.dataset.c;if(!n||!visto)return;const P=PAINEIS[visto.jogo];if(P.mudou&&P.mudou(contexto(),n,e.target.value))desenharPainel()});
    ao("painelCorpo","input",e=>{if(e.target.type!=="range")return;rascunho.q=+e.target.value;const v=e.target.closest(".campo").querySelector("[data-valor]");if(v)v.textContent=e.target.value});

    const mostrar=()=>{const c=contexto();if(!c.segredo||!c.segredo.objetivo)return;$("segredoTexto").textContent=textoObjetivo(c.segredo.objetivo,visto);$("segredoTexto").hidden=false};
    ao("btnSegredo","pointerdown",mostrar);["pointerup","pointerleave","pointercancel","blur"].forEach(x=>ao("btnSegredo",x,esconderSegredo));
    ao("btnSegredo","contextmenu",e=>e.preventDefault());
    ao("btnSegredo","keydown",e=>{if((e.key==="Enter"||e.key===" ")&&!e.repeat){e.preventDefault();mostrar()}});ao("btnSegredo","keyup",esconderSegredo);

    $("barraReacoes").innerHTML=Mesa.REACOES.map(r=>`<button type="button" data-r="${r}" aria-label="Reagir com ${r}">${r}</button>`).join("");
    ao("barraReacoes","click",e=>{const r=e.target.dataset.r;if(r)convidado()?Cliente.reagir(r):Mesa.reagir(r,prefs.nome||"Mesa")});

    ao("entCores","click",e=>{const c=e.target.dataset.cor;if(!c)return;corEscolhida=c;[...$("entCores").children].forEach(b=>{b.classList.toggle("sel",b.dataset.cor===c);b.setAttribute("aria-pressed",b.dataset.cor===c)})});
    ao("formEntrar","submit",async e=>{
      e.preventDefault();const cod=$("entCodigo").value.trim().toUpperCase(),nome=$("entNome").value.trim();
      if(!CODIGO_MESA.test(cod)){$("entErro").textContent="O código tem 6 letras ou números.";return}
      if(!nome){$("entErro").textContent="Escreva o seu nome.";return}
      Som.acordar();$("entIr").disabled=true;$("entErro").textContent="";
      try{await entrarNaMesa(cod,nome,corEscolhida);$("dlgEntrar").close()}catch(x){$("entErro").textContent=x.message}finally{$("entIr").disabled=false}
    });

    ao("pSom","change",e=>{mudarPrefs({som:e.target.checked});aplicarPrefs()});ao("pSeguir","change",e=>{mudarPrefs({seguir:e.target.checked});aplicarPrefs()});
    ao("pControle","change",e=>{mudarPrefs({controle:e.target.checked});aplicarPrefs();Palco.sair();enviado=vitrine="";tela==="jogo"?sincronizar():mostrarVitrine(document.body.dataset.jogo)});
    ao("pVelocidade","change",e=>{mudarPrefs({velocidade:+e.target.value});aplicarPrefs()});ao("pQualidade","change",e=>{mudarPrefs({qualidade:e.target.value});aplicarPrefs()});
    ao("btnRegras","click",()=>{const id=document.body.dataset.jogo;info(`<h2>${JOGOS[id].icone} Como se joga ${JOGOS[id].nome}</h2><ul class="regras">${COMO_JOGAR[id].map(x=>`<li>${x}</li>`).join("")}</ul>`)});
    ao("btnCamera","click",()=>{Palco.recentrar();$("dlgMenu").close()});ao("btnTelaCheia","click",telaCheia);
    ao("btnEncerrar","click",e=>{
      if(!e.target.dataset.certeza){e.target.dataset.certeza="1";e.target.textContent="Toque de novo para confirmar";return}
      $("dlgMenu").close();convidado()?sairDaMesa():(Mesa.voltarAoPreparo());
    });
    ao("menuLugares","click",e=>{const b=e.target.closest("[data-a]");if(!b)return;(b.dataset.a==="ausente"?Mesa.ausente:Mesa.abrirLugar)(b.dataset.id,b.dataset.v==="1");abrirMenu()});
    ao("btnRevanche","click",()=>{$("dlgFim").close();const m=Mesa.comecar();if(m)notify(m)});
    ao("btnOutro","click",()=>{$("dlgFim").close();Mesa.voltarAoPreparo();if(!SalaHost.codigo){Mesa.desfazer()}else{irPara("inicio");desenharInicio()}});
    document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d||e.target.closest("[data-fechar]"))d.close()}));
    document.addEventListener("keydown",e=>{
      if(tela!=="jogo"||document.querySelector("dialog[open]")||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
      if((e.key===" "||e.key==="Enter")&&e.target===document.body){const b=$("painelCorpo").querySelector(".grande:not(:disabled)");if(b){e.preventDefault();b.click()}}
    });
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&tela==="jogo")manterAcesa()});
    // Relógio da jogada.
    setInterval(()=>{
      const m=mesa(),r=$("relogio");if(!m||tela!=="jogo"||!m.limite||!visto||visto.vencedor!==null){r.hidden=true;return}
      const s=convidado()?m.prazo-(Date.now()-Cliente.recebido)/1000:(Mesa.prazo-Date.now())/1000;
      r.hidden=!(s>0);r.textContent=`⏱ ${Math.ceil(s)}s`;r.classList.toggle("acabando",s<10);
    },500);
  }

  function iniciar(){
    const ok=Palco.iniciar($("tela3d"));
    Palco.aoTocar=aoTocar;Palco.aoEvento=aoEvento;Palco.aoAssentar=assentou;
    ligar();aplicarPrefs();
    if(!ok)notify("Este aparelho não mostra o tabuleiro em 3D, mas dá para jogar pelos botões.");
    Mesa.aoMudar=()=>{if(!convidado()&&(tela!=="inicio"||!Mesa.dados||Mesa.dados.fase==="preparo"))sincronizar();SalaHost.publicarJa()};
    Mesa.aoReagir=reacaoNaTela;Cliente.aoReagir=reacaoNaTela;
    SalaHost.aoMudar=()=>{atualizarSala();if(tela==="jogo"&&visto)$("cantoQR").hidden=!(SalaHost.codigo&&!meus().length)};
    Cliente.aoEstado=sincronizar;
    Cliente.aoSituacao=s=>{atualizarSala();if(s==="parada")notify("A mesa parou: quem abriu está com a página fechada ou sem internet. A partida continua quando voltar.");if(s==="fechada")notify("Essa mesa foi encerrada.",false,{label:"Sair",run:sairDaMesa})};
    irPara("inicio");
    const cod=(new URLSearchParams(location.search).get("mesa")||"").toUpperCase(),g=Cliente.guardada();
    Mesa.retomar();desenharInicio();
    if(CODIGO_MESA.test(cod)){
      if(g===cod&&prefs.nome)entrarNaMesa(cod,prefs.nome,prefs.cor).catch(e=>{notify(e.message);pedirEntrada(cod)});else pedirEntrada(cod);
    }else if(Mesa.dados){SalaHost.retomar();if(Mesa.dados.fase==="preparo")sincronizar()}
    atualizarSala();
  }
  return{iniciar,sincronizar,get visto(){return visto},get tela(){return tela},aoTocar};
})();
UI.iniciar();
