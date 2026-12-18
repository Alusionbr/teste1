#!/usr/bin/env node
/*
  Achadinhos — servidor local
  ----------------------------
  Roda só no computador de quem usa (endereço 127.0.0.1) e faz a ponte entre a página
  achadinhos.html e a Open API de afiliados da Shopee Brasil.

  - O AppID e a senha da API ficam no arquivo .env desta pasta, que não vai para o Git.
  - A senha nunca volta para a página, nunca aparece no terminal e nunca entra em log.
  - A página tem login próprio: na primeira vez ela pede para criar usuário e senha.
    No .env fica só o "hash" da senha com sal (scrypt), nunca a senha.
  - Esqueceu a senha? No próprio computador: node servidor-local.js --apagar-login
    (ou "Esqueci a senha.bat"). Isso apaga só o login; a chave da Shopee continua.
  - Sem bibliotecas: só Node 18 ou mais novo.

  Como usar: node servidor-local.js   (ou dois cliques em "Abrir Achadinhos.bat" no Windows)
  Depois abra http://localhost:3210/entrar
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PASTA = __dirname;
const ARQ_ENV = process.env.ACHADINHOS_ENV || path.join(PASTA, '.env');
const PORTA = Number(process.env.PORTA || 3210);
const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const PAGINAS = ['index.html', 'achadinhos.html', 'shopee.html', 'estudio.html', 'precos.html'];

/* ---------- chave da API (.env) ---------- */

function lerEnv(arq = ARQ_ENV) {
  const out = {};
  if (!fs.existsSync(arq)) return out;
  for (const linha of fs.readFileSync(arq, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function escreverEnv(mudar, arq = ARQ_ENV) {
  const atual = lerEnv(arq);
  for (const k in mudar) { if (mudar[k] === null) delete atual[k]; else atual[k] = mudar[k]; }
  const linhas = ['# Achadinhos: chave da Open API da Shopee e login da página. Não envie este arquivo para ninguém.'];
  for (const k of Object.keys(atual)) linhas.push(k + '=' + atual[k]);
  if (Object.keys(atual).length === 0) { if (fs.existsSync(arq)) fs.unlinkSync(arq); return; }
  fs.writeFileSync(arq, linhas.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(arq, 0o600); } catch (e) { /* Windows */ }
}

function credenciais(arq = ARQ_ENV) {
  const e = lerEnv(arq);
  const appId = (e.SHOPEE_APP_ID || '').trim();
  const senha = (e.SHOPEE_SENHA || '').trim();
  return appId && senha ? { appId, senha } : null;
}

function validarChave(appId, senha) {
  if (!/^\d{4,20}$/.test(String(appId || ''))) return 'O AppID tem só números. Confira na página Abrir API do Portal.';
  if (!senha || /[\s"'=]/.test(String(senha)) || String(senha).length > 200) return 'A senha da API não parece certa. Copie de novo do Portal, sem espaços.';
  return '';
}

function salvarChave(appId, senha, arq = ARQ_ENV) {
  escreverEnv({ SHOPEE_APP_ID: appId, SHOPEE_SENHA: senha }, arq);
}

function apagarChave(arq = ARQ_ENV) {
  escreverEnv({ SHOPEE_APP_ID: null, SHOPEE_SENHA: null }, arq);
}

/* ---------- login da página ---------- */

function validarAcesso(usuario, senha) {
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(String(usuario || ''))) return 'O usuário precisa ter de 3 a 40 letras ou números, sem espaço nem acento.';
  const s = String(senha || '');
  if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (s.length > 200) return 'A senha está grande demais.';
  if (s.toLowerCase() === String(usuario).toLowerCase()) return 'A senha não pode ser igual ao usuário.';
  return '';
}

function hashSenha(senha, sal) {
  return crypto.scryptSync(String(senha), Buffer.from(sal, 'hex'), 64).toString('hex');
}

function acesso(arq = ARQ_ENV) {
  const e = lerEnv(arq);
  return e.ACESSO_USUARIO && e.ACESSO_SAL && e.ACESSO_HASH ? { usuario: e.ACESSO_USUARIO, sal: e.ACESSO_SAL, hash: e.ACESSO_HASH } : null;
}

function criarAcesso(usuario, senha, arq = ARQ_ENV) {
  const sal = crypto.randomBytes(16).toString('hex');
  escreverEnv({ ACESSO_USUARIO: String(usuario), ACESSO_SAL: sal, ACESSO_HASH: hashSenha(senha, sal) }, arq);
}

function conferirAcesso(usuario, senha, arq = ARQ_ENV) {
  const a = acesso(arq);
  if (!a) return false;
  const h = Buffer.from(hashSenha(senha, a.sal), 'hex');
  const certo = Buffer.from(a.hash, 'hex');
  const mesmoUsuario = String(usuario || '').toLowerCase() === a.usuario.toLowerCase();
  return h.length === certo.length && crypto.timingSafeEqual(h, certo) && mesmoUsuario;
}

function apagarAcesso(arq = ARQ_ENV) {
  escreverEnv({ ACESSO_USUARIO: null, ACESSO_SAL: null, ACESSO_HASH: null }, arq);
}

// Sessões ficam só na memória: fechar o servidor também encerra o login.
const DURACAO_SESSAO = 8 * 60 * 60 * 1000;
const sessoes = new Map();
const tentativas = { erros: 0, bloqueadoAte: 0 };

function abrirSessao(agora = Date.now()) {
  const id = crypto.randomBytes(32).toString('hex');
  sessoes.set(id, agora + DURACAO_SESSAO);
  return id;
}

function lerCookie(req, nome) {
  for (const parte of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return '';
}

function sessaoValida(req, agora = Date.now()) {
  const id = lerCookie(req, 'achadinhos_sessao');
  const fim = id && sessoes.get(id);
  if (!fim) return false;
  if (fim < agora) { sessoes.delete(id); return false; }
  return true;
}

function cookieSessao(id, maxAge) {
  return 'achadinhos_sessao=' + id + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge;
}

/* ---------- assinatura (documentação oficial: SHA256(AppID + Timestamp + Payload + Senha)) ---------- */

function assinar(appId, timestamp, payload, senha) {
  return crypto.createHash('sha256').update(String(appId) + String(timestamp) + payload + senha).digest('hex');
}

function cabecalhoAutorizacao(appId, timestamp, assinatura) {
  return 'SHA256 Credential=' + appId + ', Timestamp=' + timestamp + ', Signature=' + assinatura;
}

/* ---------- consultas GraphQL ---------- */

const texto = s => JSON.stringify(String(s)); // texto GraphQL com aspas e escapes
const inteiro = (v, min, max, padrao) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : padrao;
};
// Para página, quantidade e dias: valor fora da faixa vira o limite mais próximo.
const limitar = (v, min, max, padrao) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};

const ORDENS = { relevancia: 1, vendidos: 2, maiorPreco: 3, menorPreco: 4, comissao: 5 };

function consultaProdutos(f = {}) {
  const args = [];
  const busca = String(f.busca || '').trim().slice(0, 80);
  if (busca) args.push('keyword:' + texto(busca));
  const ordem = ORDENS[f.ordem] || (busca ? 1 : 5);
  if (ordem === 1 && !busca) args.push('sortType:5'); else args.push('sortType:' + ordem);
  const loja = inteiro(f.lojaId, 1, 9e15, 0); if (loja) args.push('shopId:' + loja);
  const item = inteiro(f.itemId, 1, 9e15, 0); if (item) args.push('itemId:' + item);
  const cat = inteiro(f.categoriaId, 1, 9e9, 0); if (cat) args.push('productCatId:' + cat);
  if (f.comissaoExtra) args.push('isAMSOffer:true');
  args.push('page:' + limitar(f.pagina, 1, 100, 1));
  args.push('limit:' + limitar(f.limite, 1, 50, 20));
  return '{productOfferV2(' + args.join(',') + '){nodes{itemId productName shopName shopId shopType ' +
    'priceMin priceMax priceDiscountRate ratingStar sales commissionRate sellerCommissionRate shopeeCommissionRate ' +
    'commission imageUrl productLink offerLink productCatIds periodStartTime periodEndTime} pageInfo{page limit hasNextPage}}}';
}

function linkPermitido(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' && /(^|\.)shopee\.com\.br$|(^|\.)shope\.ee$/.test(x.hostname);
  } catch (e) { return false; }
}

function limparSubIds(lista) {
  return (Array.isArray(lista) ? lista : []).map(s => String(s || '').toLowerCase().normalize('NFD')
    .replace(/[^a-z0-9]+/g, '').slice(0, 50)).filter(Boolean).slice(0, 5);
}

function consultaLink(url, subIds) {
  const s = limparSubIds(subIds);
  return 'mutation{generateShortLink(input:{originUrl:' + texto(url) + (s.length ? ',subIds:' + JSON.stringify(s) : '') + '}){shortLink}}';
}

function consultaRelatorio(inicio, fim, scrollId) {
  return '{conversionReport(purchaseTimeStart:' + inicio + ',purchaseTimeEnd:' + fim + ',limit:500' +
    (scrollId ? ',scrollId:' + texto(scrollId) : '') + '){nodes{purchaseTime conversionId utmContent buyerType device ' +
    'totalCommission netCommission orders{orderId orderStatus items{itemId itemName itemPrice qty actualAmount ' +
    'itemTotalCommission displayItemStatus imageUrl}}} pageInfo{hasNextPage scrollId}}}';
}

/* ---------- chamada à Shopee ---------- */

const ERROS = {
  10020: 'A Shopee recusou a chave (AppID, senha ou relógio do computador). Confira a chave e se a hora do computador está certa.',
  10030: 'Muitas consultas em pouco tempo. Espere alguns minutos e tente de novo.',
  10031: 'A Shopee negou o acesso a esta consulta.',
  10033: 'A conta de afiliado está congelada no Portal.',
  10035: 'Esta conta ainda não tem acesso à Open API. O pedido é feito no Portal, na página Abrir API.',
  11001: 'A Shopee não aceitou os filtros desta busca.',
  11002: 'A Shopee pediu para revisar a conta de afiliado vinculada.'
};

function mensagemErro(e) {
  const cod = e && e.extensions && Number(e.extensions.code);
  return ERROS[cod] || ('A Shopee respondeu com erro' + (cod ? ' ' + cod : '') + '. Tente de novo em instantes.');
}

async function chamarShopee(query, cred = credenciais(), agora = Date.now()) {
  if (!cred) { const e = new Error('Falta configurar a chave da API.'); e.status = 400; throw e; }
  const payload = JSON.stringify({ query });
  const ts = Math.floor(agora / 1000);
  const auth = cabecalhoAutorizacao(cred.appId, ts, assinar(cred.appId, ts, payload, cred.senha));
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  let r;
  try {
    r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: payload, signal: ctl.signal });
  } catch (err) {
    const e = new Error('Não consegui falar com a Shopee. Confira a internet do computador.'); e.status = 502; throw e;
  } finally { clearTimeout(t); }
  let j = null;
  try { j = await r.json(); } catch (err) { /* resposta sem JSON */ }
  if (!j) { const e = new Error('A Shopee respondeu de um jeito inesperado (HTTP ' + r.status + ').'); e.status = 502; throw e; }
  if (j.errors && j.errors.length) { const e = new Error(mensagemErro(j.errors[0])); e.status = 502; throw e; }
  return j.data;
}

async function relatorio(dias, chamar = chamarShopee, agora = Date.now()) {
  const d = limitar(dias, 1, 90, 30);
  const fim = Math.floor(agora / 1000);
  const inicio = fim - d * 86400;
  let nodes = [], scroll = '', voltas = 0;
  do {
    const dados = await chamar(consultaRelatorio(inicio, fim, scroll));
    const c = dados && dados.conversionReport;
    if (!c) break;
    nodes = nodes.concat(c.nodes || []);
    scroll = c.pageInfo && c.pageInfo.hasNextPage ? c.pageInfo.scrollId : '';
    voltas++;
  } while (scroll && voltas < 10);
  return { dias: d, inicio, fim, conversoes: nodes };
}

/* ---------- servidor HTTP ---------- */

function hostLocal(req) {
  const h = String(req.headers.host || '');
  return h === 'localhost:' + PORTA || h === '127.0.0.1:' + PORTA;
}

function origemLocal(req) {
  const o = req.headers.origin;
  return !o || o === 'http://localhost:' + PORTA || o === 'http://127.0.0.1:' + PORTA;
}

function responder(res, status, obj, extra = {}) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extra));
  res.end(JSON.stringify(obj));
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 20000) { req.destroy(); falha(new Error('grande')); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { falha(e); } });
    req.on('error', falha);
  });
}

async function rotaApi(req, res, rota) {
  if (req.method === 'GET' && rota === '/api/status') {
    const logado = sessaoValida(req);
    return responder(res, 200, { temLogin: !!acesso(), logado, configurado: logado ? !!credenciais() : undefined });
  }
  if (req.method !== 'POST') return responder(res, 405, { erro: 'Método não aceito.' });
  // Pedidos de outros sites não conseguem mandar este cabeçalho sem a liberação que este servidor nunca dá.
  if (req.headers['x-achadinhos'] !== '1' || !/application\/json/.test(req.headers['content-type'] || '')) return responder(res, 403, { erro: 'Pedido recusado.' });
  let corpo;
  try { corpo = await lerCorpo(req); } catch (e) { return responder(res, 400, { erro: 'Pedido inválido.' }); }
  try {
    if (rota === '/api/criar-acesso') {
      if (acesso()) return responder(res, 409, { erro: 'O login já foi criado. Para trocar, use "Esqueci a senha" no computador.' });
      const erro = validarAcesso(corpo.usuario, corpo.senha);
      if (erro) return responder(res, 400, { erro });
      criarAcesso(String(corpo.usuario).trim(), String(corpo.senha));
      return responder(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao(abrirSessao(), DURACAO_SESSAO / 1000) });
    }
    if (rota === '/api/entrar') {
      const agora = Date.now();
      if (tentativas.bloqueadoAte > agora) return responder(res, 429, { erro: 'Muitas tentativas erradas. Espere um minuto e tente de novo.' });
      if (!conferirAcesso(corpo.usuario, corpo.senha)) {
        tentativas.erros++;
        if (tentativas.erros >= 5) { tentativas.erros = 0; tentativas.bloqueadoAte = agora + 60000; }
        return responder(res, 401, { erro: 'Usuário ou senha não conferem.' });
      }
      tentativas.erros = 0;
      return responder(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao(abrirSessao(), DURACAO_SESSAO / 1000) });
    }
    if (rota === '/api/sair') {
      sessoes.delete(lerCookie(req, 'achadinhos_sessao'));
      return responder(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', 0) });
    }
    if (!sessaoValida(req)) return responder(res, 401, { erro: 'Entre com usuário e senha.', login: true });
    if (rota === '/api/chave') {
      const erro = validarChave(corpo.appId, corpo.senha);
      if (erro) return responder(res, 400, { erro });
      salvarChave(String(corpo.appId).trim(), String(corpo.senha).trim());
      return responder(res, 200, { configurado: true });
    }
    if (rota === '/api/chave/apagar') { apagarChave(); return responder(res, 200, { configurado: false }); }
    if (rota === '/api/produtos') {
      const d = await chamarShopee(consultaProdutos(corpo));
      const c = (d && d.productOfferV2) || { nodes: [], pageInfo: {} };
      return responder(res, 200, { produtos: c.nodes || [], pagina: c.pageInfo || {} });
    }
    if (rota === '/api/link') {
      if (!linkPermitido(corpo.url)) return responder(res, 400, { erro: 'Cole um link de produto da Shopee Brasil (https://shopee.com.br/...).' });
      const d = await chamarShopee(consultaLink(corpo.url, corpo.subIds));
      return responder(res, 200, { link: d && d.generateShortLink && d.generateShortLink.shortLink });
    }
    if (rota === '/api/relatorio') return responder(res, 200, await relatorio(corpo.dias));
    return responder(res, 404, { erro: 'Rota não existe.' });
  } catch (e) {
    return responder(res, e.status || 500, { erro: e.status ? e.message : 'Algo deu errado no servidor local.' });
  }
}

// O Achadinhos de verdade é montado aqui, na hora, a partir de src/. O achadinhos.html da pasta
// (o que o GitHub Pages publica) é só um aviso, sem busca, sem chave e sem dados.
function montarAchadinhos() {
  const ler = f => fs.readFileSync(path.join(PASTA, 'src', f), 'utf8');
  const css = ler('common.css'), js = ler('common.js');
  return ler('achadinhos.html').replace('/*@COMMON_CSS*/', () => css).replace('/*@COMMON_JS*/', () => js);
}

const PAGINA_ENTRAR = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Entrar no Achadinhos</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0e0e0e);--ink:light-dark(#111,#f2f2f2);--mut:light-dark(#5a5a5a,#a9a9a9);--line:light-dark(#dedede,#2c2c2c)}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:420px;margin:8vh auto;padding:24px 18px;border-top:8px solid #e4002b}
h1{font-size:30px;margin:0 0 6px}p{color:var(--mut);margin:0 0 18px}
label{display:block;font-weight:700;margin:12px 0 4px}
input{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border:2px solid var(--line);border-radius:6px;background:transparent;color:inherit}
button{margin-top:18px;width:100%;font:inherit;font-weight:800;min-height:46px;border:2px solid var(--ink);background:var(--ink);color:var(--bg);border-radius:6px;cursor:pointer}
#erro{color:#e4002b;font-weight:700;min-height:1.5em;margin-top:10px}small{color:var(--mut)}
</style></head><body><main>
<h1 id="tit">Achadinhos da Shopee</h1><p id="sub">Verificando…</p>
<form id="f" hidden autocomplete="off">
<label for="u">Usuário</label><input id="u" autocomplete="username" autocapitalize="none" required>
<label for="s">Senha</label><input id="s" type="password" required>
<div id="conf" hidden><label for="s2">Repita a senha</label><input id="s2" type="password"></div>
<button id="b">Entrar</button><div id="erro" role="alert"></div>
<small id="dica"></small>
</form></main>
<script>
(async()=>{
const $=s=>document.querySelector(s);let criar=false;
const st=await (await fetch('/api/status',{cache:'no-store'})).json();
if(st.logado){location.replace('/achadinhos.html');return}
criar=!st.temLogin;$('#f').hidden=false;
if(criar){$('#sub').textContent='Primeiro acesso: crie o usuário e a senha de quem pode usar o Achadinhos neste computador.';$('#conf').hidden=false;$('#s').autocomplete='new-password';$('#b').textContent='Criar acesso';$('#dica').textContent='Senha com pelo menos 8 caracteres. Guarde em lugar seguro.'}
else{$('#sub').textContent='Entre com o usuário e a senha deste computador.';$('#s').autocomplete='current-password';$('#dica').textContent='Esqueceu a senha? No computador, dê dois cliques em "Esqueci a senha.bat" e crie um acesso novo.'}
$('#f').onsubmit=async e=>{e.preventDefault();$('#erro').textContent='';
 if(criar&&$('#s').value!==$('#s2').value){$('#erro').textContent='As duas senhas não estão iguais.';return}
 const r=await fetch(criar?'/api/criar-acesso':'/api/entrar',{method:'POST',headers:{'Content-Type':'application/json','X-Achadinhos':'1'},body:JSON.stringify({usuario:$('#u').value.trim(),senha:$('#s').value})});
 const j=await r.json().catch(()=>({}));
 if(r.ok){location.replace('/achadinhos.html')}else{$('#erro').textContent=j.erro||'Não deu certo. Tente de novo.';$('#s').value='';if($('#s2'))$('#s2').value=''}};
})();
</script></body></html>`;

const CABECALHOS_PAGINA = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' };

function servirPagina(req, res, rota) {
  if (rota === '/entrar') { res.writeHead(200, CABECALHOS_PAGINA); return res.end(PAGINA_ENTRAR); }
  const nome = rota === '/' ? 'index.html' : rota.slice(1);
  if (!PAGINAS.includes(nome) || !fs.existsSync(path.join(PASTA, nome))) { res.writeHead(404); return res.end('Página não encontrada'); }
  // Todas as páginas servidas por aqui pedem login.
  if (!sessaoValida(req)) { res.writeHead(302, { Location: '/entrar', 'Cache-Control': 'no-store' }); return res.end(); }
  res.writeHead(200, CABECALHOS_PAGINA);
  if (nome === 'achadinhos.html') return res.end(montarAchadinhos());
  fs.createReadStream(path.join(PASTA, nome)).pipe(res);
}

function criarServidor() {
  return http.createServer((req, res) => {
    if (!hostLocal(req) || !origemLocal(req)) { res.writeHead(403); return res.end('Acesso só pelo próprio computador.'); }
    const rota = new URL(req.url, 'http://localhost').pathname;
    if (rota.startsWith('/api/')) return rotaApi(req, res, rota);
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    return servirPagina(req, res, rota);
  });
}

if (require.main === module && process.argv.includes('--apagar-login')) {
  apagarAcesso();
  console.log('Login do Achadinhos apagado. Na próxima vez que abrir a página, crie um usuário e uma senha novos.');
  console.log('A chave da API da Shopee continua salva.');
} else if (require.main === module) {
  const v = Number(process.versions.node.split('.')[0]);
  if (v < 18) { console.log('Este servidor precisa do Node 18 ou mais novo. Versão atual: ' + process.versions.node); process.exit(1); }
  criarServidor().listen(PORTA, '127.0.0.1', () => {
    console.log('Achadinhos aberto em http://localhost:' + PORTA + '/entrar');
    console.log(acesso() ? 'Login já criado.' : 'Primeiro acesso: a página vai pedir para criar usuário e senha.');
    console.log(credenciais() ? 'Chave da API encontrada.' : 'Chave da API ainda não configurada. Configure pela própria página, na aba Configurar.');
    console.log('Para fechar, aperte Ctrl+C ou feche esta janela.');
  });
}

module.exports = { montarAchadinhos, validarAcesso, hashSenha, acesso, criarAcesso, conferirAcesso, apagarAcesso, escreverEnv, sessoes, tentativas, abrirSessao, sessaoValida, credenciais, assinar, cabecalhoAutorizacao, consultaProdutos, consultaLink, consultaRelatorio, linkPermitido, limparSubIds, validarChave, lerEnv, salvarChave, apagarChave, mensagemErro, relatorio, criarServidor, chamarShopee, PORTA };
