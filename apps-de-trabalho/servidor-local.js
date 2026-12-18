#!/usr/bin/env node
/*
  Achadinhos — servidor local
  ----------------------------
  Roda só no computador de quem usa (endereço 127.0.0.1) e faz a ponte entre a página
  achadinhos.html e a Open API de afiliados da Shopee Brasil.

  - O AppID e a senha da API ficam no arquivo .env desta pasta, que não vai para o Git.
  - A senha nunca volta para a página, nunca aparece no terminal e nunca entra em log.
  - Sem bibliotecas: só Node 18 ou mais novo.

  Como usar: node servidor-local.js   (ou dois cliques em "Abrir Achadinhos.bat" no Windows)
  Depois abra http://localhost:3210
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PASTA = __dirname;
const ARQ_ENV = path.join(PASTA, '.env');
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

function credenciais() {
  const e = lerEnv();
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
  const txt = '# Chave da Open API de afiliados da Shopee. Não envie este arquivo para ninguém.\n' +
    'SHOPEE_APP_ID=' + appId + '\nSHOPEE_SENHA=' + senha + '\n';
  fs.writeFileSync(arq, txt, { encoding: 'utf8', mode: 0o600 });
}

function apagarChave(arq = ARQ_ENV) {
  if (fs.existsSync(arq)) fs.unlinkSync(arq);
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

function responder(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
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
  if (req.method === 'GET' && rota === '/api/status') return responder(res, 200, { configurado: !!credenciais() });
  if (req.method !== 'POST') return responder(res, 405, { erro: 'Método não aceito.' });
  // Pedidos de outros sites não conseguem mandar este cabeçalho sem a liberação que este servidor nunca dá.
  if (req.headers['x-achadinhos'] !== '1' || !/application\/json/.test(req.headers['content-type'] || '')) return responder(res, 403, { erro: 'Pedido recusado.' });
  let corpo;
  try { corpo = await lerCorpo(req); } catch (e) { return responder(res, 400, { erro: 'Pedido inválido.' }); }
  try {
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

function servirPagina(res, rota) {
  const nome = rota === '/' ? 'index.html' : rota.slice(1);
  if (!PAGINAS.includes(nome) || !fs.existsSync(path.join(PASTA, nome))) { res.writeHead(404); return res.end('Página não encontrada'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
  fs.createReadStream(path.join(PASTA, nome)).pipe(res);
}

function criarServidor() {
  return http.createServer((req, res) => {
    if (!hostLocal(req) || !origemLocal(req)) { res.writeHead(403); return res.end('Acesso só pelo próprio computador.'); }
    const rota = new URL(req.url, 'http://localhost').pathname;
    if (rota.startsWith('/api/')) return rotaApi(req, res, rota);
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    return servirPagina(res, rota);
  });
}

if (require.main === module) {
  const v = Number(process.versions.node.split('.')[0]);
  if (v < 18) { console.log('Este servidor precisa do Node 18 ou mais novo. Versão atual: ' + process.versions.node); process.exit(1); }
  criarServidor().listen(PORTA, '127.0.0.1', () => {
    console.log('Achadinhos aberto em http://localhost:' + PORTA + '/achadinhos.html');
    console.log(credenciais() ? 'Chave da API encontrada.' : 'Chave da API ainda não configurada. Configure pela própria página, na aba Configurar.');
    console.log('Para fechar, aperte Ctrl+C ou feche esta janela.');
  });
}

module.exports = { assinar, cabecalhoAutorizacao, consultaProdutos, consultaLink, consultaRelatorio, linkPermitido, limparSubIds, validarChave, lerEnv, salvarChave, apagarChave, mensagemErro, relatorio, criarServidor, chamarShopee, PORTA };
