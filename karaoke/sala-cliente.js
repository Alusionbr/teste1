"use strict";
/*
 * Quem está NA sala mas não é a tela da festa: consulta o estado que a tela publica,
 * confere as permissões e manda comandos. Usado pelo controle (controle.js) e pela
 * barra da sala dentro do app (convidado.js), para as duas páginas seguirem a mesma regra.
 *
 * Guarda no aparelho só o nome, o emoji e o código da última sala.
 */
const CT={codigo:"",eu:null,versao:-1,estado:null,recebidoEm:0,timer:0,telaViva:true,falhas:0,situacao:"",
  aoEstado(){},aoSituacao(){},   // cada página desenha do seu jeito
  painel:null,aba:"fila",resultados:[],escolhida:null};
const CHAVE_EU="karaoke:controle:eu",CHAVE_CONVIDADO="karaoke:convidado";
const CODIGO_SALA=/^[A-Z0-9]{6,12}$/;

function lerEu(){try{const e=JSON.parse(localStorage.getItem(CHAVE_EU)||"null");return e&&e.nome?e:null}catch{return null}}
function gravarEu(e){try{localStorage.setItem(CHAVE_EU,JSON.stringify(e))}catch{}}
// Sala em que este aparelho entrou como convidado. A tela da festa apaga salas em 2 dias.
function lerSalaConvidado(){
  try{
    const s=JSON.parse(localStorage.getItem(CHAVE_CONVIDADO)||"null");
    return s&&CODIGO_SALA.test(s.codigo)&&Date.now()-s.em<2*864e5?s.codigo:"";
  }catch{return ""}
}
function gravarSalaConvidado(codigo){try{localStorage.setItem(CHAVE_CONVIDADO,JSON.stringify({codigo,em:Date.now()}))}catch{}}
function esquecerSalaConvidado(){try{localStorage.removeItem(CHAVE_CONVIDADO)}catch{}}

/* ------------------------------------------------------------ permissões */
// O anfitrião (tela) define o que cada celular pode; a tela confere de novo ao receber.
// Aqui só desligamos os botões e avisamos antes de mandar um comando que seria recusado.
function permissoesDaSala(){
  const e=CT.estado;
  return e&&e.permissoes?e.permissoes:normalizarPermissoes(null,{pularFila:!!(e&&e.pularFila)});
}
function donosAgora(){const a=CT.estado&&CT.estado.agora;return a&&a.donos||[]}
function pode(acao){
  if(!CT.estado)return true;   // sem estado ainda: a tela decide
  return podeFazer(permissoesDaSala(),acao,{nome:CT.eu?CT.eu.nome:"",donos:donosAgora()});
}
async function comando(tipo,dados={}){
  const acao=acaoDoComando(tipo,dados,{fase:CT.estado?CT.estado.fase:""});
  if(acao&&!pode(acao)){notify("🔒 "+textoDaRecusa(permissoesDaSala(),acao,CT.eu?CT.eu.nome:""));return false}
  try{
    await salaRpc("karaoke_comando",{p_codigo:CT.codigo,p_device:idDoAparelho(),p_nome:CT.eu?CT.eu.nome:"",p_tipo:tipo,p_dados:dados});
    if(navigator.vibrate)navigator.vibrate(20);
    return true;
  }catch(e){notify(e.message);return false}
}

/* ------------------------------------------------------------- consultar */
// situacao: "ok" | "tela_parada" | "sem_conexao" | "fechada"
async function consultar(){
  const codigo=CT.codigo;if(!codigo)return;
  try{
    const r=await salaRpc("karaoke_sala_ver",{p_codigo:codigo,p_device:idDoAparelho(),p_nome:CT.eu?CT.eu.nome:"",p_versao:CT.versao});
    if(CT.codigo!==codigo)return;   // saiu ou trocou de sala enquanto a resposta vinha
    CT.falhas=0;
    if(!r||!r.existe){CT.situacao="fechada";CT.aoSituacao();return}
    CT.telaViva=!!r.tela_viva;CT.situacao=CT.telaViva?"ok":"tela_parada";
    if(r.estado){CT.estado=r.estado;CT.versao=r.versao;CT.recebidoEm=Date.now();CT.aoEstado()}
    CT.aoSituacao();
  }catch{
    if(CT.codigo!==codigo)return;
    if(++CT.falhas>=3){CT.situacao="sem_conexao";CT.aoSituacao()}
  }
}
function pararConsulta(){clearInterval(CT.timer);CT.timer=0}
function iniciarConsulta(){pararConsulta();consultar();CT.timer=setInterval(consultar,2000)}
document.addEventListener("visibilitychange",()=>{if(!CT.codigo)return;if(document.hidden)pararConsulta();else iniciarConsulta()});

/* ---------------------------------------------------------- enviar lista */
// Manda pedidos um por vez, na ordem, e para na primeira falha. `aoEnviar(item)` roda a cada
// pedido aceito: quem chama tira da lista de pendentes, e tentar de novo nunca repete música.
async function enviarPedidos(itens,montar,aoEnviar){
  let enviados=0;
  for(const item of itens){
    if(!await comando("pedir_nova",montar(item)))break;
    enviados++;aoEnviar(item,enviados);
  }
  return enviados;
}
