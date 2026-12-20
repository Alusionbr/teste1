const {abrir,t,fim,espera}=require('./util');
const GROK=`**ASSUNTO:** Palmeiras eliminado pelo Toluca no Mundial
POR QUE É DO DIA: jogo de ontem
FONTE E HORA DA CONFERÊNCIA: ge.globo, 15/12 às 21h
GANCHO A (fato): Três chutes no gol em 90 minutos.
GANCHO B (virada): O Palmeiras dominou e mesmo assim caiu.
NARRAÇÃO E CENAS:
0–3 s | narração: O Palmeiras chutou três vezes no gol. | texto na tela: 3 chutes | cena: torcida de costas no estádio
3–7 s | narração: Teve a bola por setenta minutos. | texto na tela: — | cena: banco de reservas vazio
7–12 s | narração: Mas o Toluca precisou de uma chance só. | texto na tela: … | cena: chuteiras no vestiário
12–17 s | narração: E foi assim que o sonho acabou cedo. | texto na tela: … | cena: bola parada na grama
17–20 s | narração: Foi culpa do técnico ou do elenco? | texto na tela: … | cena: mãos na grade
NÚMERO DE PALAVRAS DA NARRAÇÃO: 38
PERGUNTA FINAL (duas opções): técnico ou elenco?
LEGENDA DO POST (curta): Três chutes e fim de linha. Técnico ou elenco?
HORÁRIO SUGERIDO: 19h30
O QUE CONFERIR ANTES DE POSTAR: número de chutes`;
(async()=>{
const w=await abrir('estudio.html');const V=w.V;
t('sem erros',w.__errs.length===0);if(w.__errs.length)console.log(w.__errs);
const fut={palMin:40,palMax:50,tipo:'futebol'},sh={palMin:30,palMax:60,tipo:'shopee',fecho:'Toca no carrinho laranja e garante o seu.'};
const bom='O Palmeiras perdeu por 2 a 1 para o Toluca. A torcida lotou o estádio mesmo assim. O time dominou a posse durante quase todo o jogo. Mas faltou um atacante para empurrar a bola. Agora o técnico está pressionado pela diretoria. Você trocaria o técnico ou o elenco?';
const r1=V.checar(fut,bom,'torcida de costas\nbanco vazio','Texto curto');
t('bom sem erros',!r1.some(x=>x[0]==='bad'));if(r1.some(x=>x[0]==='bad'))console.log(r1);
const r2=V.checar(fut,'Há 45 anos o Flamengo ganhou. E se fosse hoje?','um gol de cabeça e a comemoração','Feito com IA. Comenta aí');
const tx=r2.map(x=>x[1]).join(' | ');
t('poucas palavras',/mínimo é 40/.test(tx));t('abertura data',/data/.test(tx));t('pergunta sem ou',/duas opções/.test(tx));
t('cena proibida gol e comemoração',/gol/.test(tx)&&/comemoração/.test(tx));t('legenda IA',/cita IA/.test(tx));t('comenta aí',/Comenta aí/.test(tx));
t('goleiro não é gol',!V.checar(fut,bom,'goleiro parado','').some(x=>x[0]==='bad'));
const r3=V.checar(sh,'Sua porta abre com a digital em um segundo. Custa só R$ 99,90 e é garantido.','','');
const t3=r3.map(x=>x[1]).join('|');t('falta fecho',/Falta o fecho/.test(t3));t('preço',/preço/.test(t3));t('promessa',/promessa/.test(t3));
t('shopee ok',!V.checar(sh,'Esqueceu a chave de novo? Essa fechadura abre com a sua digital. Também aceita senha e cartão. A instalação é simples e cabe na porta comum. Toca no carrinho laranja e garante o seu.','','').some(x=>x[0]==='bad'));
t('aposta',V.checar(fut,bom,'','Qual a odd desse jogo?').some(x=>/aposta/.test(x[1])));
const g=V.grok(GROK);
t('grok titulo',g.titulo==='Palmeiras eliminado pelo Toluca no Mundial');t('grok gancho A',g.ganchoA.startsWith('Três chutes'));
t('grok narração 5 frases',g.narracao.split('. ').length>=4&&g.narracao.endsWith('elenco?'));t('grok cenas',g.cenas.split('\n').length===5&&g.cenas.startsWith('0–3s: torcida'));
t('grok legenda',g.legenda.startsWith('Três chutes'));t('grok hora',g.hora==='19:30');t('grok notas fonte',g.notas.includes('ge.globo'));
t('preencher',V.preencher('A {titulo} B {hashtags} {x}',{titulo:'T'},{hashtags:'#h'})==='A T B #h {x}');
// interface
t('botão seed',!!w.$('#bSeed'));w.clk('#bSeed');await espera();
await w.ir('fila');t('7 posts',w.$$('#listaFila .post').length===7);
w.set('#busca','pipoqueira');t('busca',w.$$('#listaFila .post').length===1);w.set('#busca','');
w.clk(w.$('#listaFila [data-feito]'));await espera();t('etapa marcada',w.$('#listaFila .post .meta').textContent.includes('1 de 6'));
// editor
w.clk(w.$('#listaFila [data-abrir]'));await espera();t('editor abre',!!w.$('#fe'));
w.set('#eN','Esqueceu a chave de novo? Essa fechadura abre com a digital.');await espera();t('verificador no editor',w.$('#eRes').textContent.includes('Falta o fecho'));
t('etapa 1 marcada no editor',w.$$('#eE input')[0].checked);
w.clk(w.$('[data-cp="tplPauta"]'));await espera();t('copiou pedido',w.__copiado&&w.__copiado.includes('Fechadura'));
w.clk(w.$('[data-cp="legenda"]'));await espera();t('copiou legenda com hashtag',w.__copiado.includes('#achadinhos'));
w.set('#eC','entrelinhas');await espera();t('troca etapas',w.$('#eE').textContent.includes('Muse'));
w.set('#eC','shopee');w.$('#fe').dispatchEvent(new w.Event('submit',{cancelable:true}));await espera();t('fechou',!w.$('#fe'));
// novo pelo grok
await w.ir('roteiro');w.set('#gCanal','entrelinhas');w.set('#gTxt',GROK);w.clk('#gLer');await espera();
t('editor do grok',w.$('#eT')&&w.$('#eT').value.includes('Palmeiras'));t('verif grok',w.$('#eRes').textContent.includes('Termina com pergunta'));
w.clk(w.$('#fe [data-fechar]'));await espera();
w.set('#vCanal','entrelinhas');w.set('#vNar','Fala torcedor, hoje vamos falar de futebol.');await espera();t('verif aba',w.$('#vRes').textContent.includes('saudação'));
w.set('#gTxt','qualquer coisa');w.clk('#gLer');await espera();t('grok inválido',w.$$('.toast').some(x=>x.textContent.includes('formato')));
// hoje & foco
await w.ir('hoje');t('post do grok hoje',w.$('#listaHoje').textContent.includes('Palmeiras'));
w.clk(w.$('#listaHoje [data-foco]'));await espera(600);t('timer',/2[45]:\d\d/.test(w.$('#fT').textContent));
const et0=w.$('#fEt').textContent;w.clk('#fP');const a=w.$('#fT').textContent;await espera(1200);t('pausado',w.$('#fT').textContent===a);
w.clk('#fOk');await espera();t('etapa avançou',w.$('#fEt').textContent!==et0);w.clk(w.$('.ov [data-fechar]'));
// semana
await w.ir('semana');t('semana 7 dias',w.$$('#sem .dia').length>=7);w.clk('#semProx');t('semana muda',w.$('#semT').textContent.length>0);
// ajustes
await w.ir('ajustes');const f=w.$('form[data-canal="entrelinhas"]');f.elements.palMin.value='45';f.dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));await espera();
t('canal salvo',JSON.parse(w.localStorage.getItem('estudio:canais')).entrelinhas.palMin===45);
t('regra nova usada',V.checar({palMin:45,palMax:50,tipo:'futebol'},bom,'','').length>0);
w.clk(w.$('[data-padrao="entrelinhas"]'));w.clk('#cfOk');await espera();t('padrão volta',!JSON.parse(w.localStorage.getItem('estudio:canais')).entrelinhas);
w.clk('#bSemana');await espera();t('semana texto',w.__copiado.includes('Semana de'));
w.clk('#bCopiar');await espera();t('backup',w.__copiado.includes('"posts"'));
// editar duplicar excluir
await w.ir('fila');w.set('#fSit','');w.clk(w.$('#listaFila [data-abrir]'));await espera();w.clk('#eDup');await espera();t('duplicar abre novo',w.$('#eT').value.endsWith('(cópia)'));
w.$('#fe').dispatchEvent(new w.Event('submit',{cancelable:true}));await espera();t('9 posts',w.$$('#listaFila .post').length===9);
w.clk(w.$('#listaFila [data-abrir]'));await espera();w.clk('#eDel');w.clk('#cfOk');await espera();t('8 posts',w.$$('#listaFila .post').length===8);
t('sem erros no fim',w.__errs.length===0);if(w.__errs.length)console.log(w.__errs);
fim();process.exit()})();
