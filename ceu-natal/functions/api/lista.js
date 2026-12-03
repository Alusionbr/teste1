/*
 * Cloudflare Pages Function: POST /api/lista
 * Grava inscrições da lista de espera no KV de binding "LISTA".
 *   chave: email:<email-normalizado>
 *   valor: JSON { email, nome, whatsapp, signo, origem,
 *                 consentimento:{aceito, em, versao},          // o primeiro, preservado
 *                 consentimentos:[{em, versao, origem}],         // histórico (no máx. HIST_MAX)
 *                 userAgent, criadoEm, atualizadoEm }
 * Não grava IP. Sem serviços de terceiros.
 */

const MAX_BYTES = 4096;
const HIST_MAX = 20;
/* Versão do texto de consentimento exibido em assets/js/lista-espera.js.
 * Definida AQUI (no servidor): mudou o texto lá, troque aqui. O valor enviado
 * pelo navegador é ignorado. */
export const VERSAO_CONSENTIMENTO = '2026-12-v1';
/* Envio mais rápido que isso parece robô, mas pode ser autopreenchimento:
 * não grava e pede para tentar de novo (não finge sucesso). */
const TEMPO_MINIMO_MS = 1500;

const SIGNOS = ['aries', 'touro', 'gemeos', 'cancer', 'leao', 'virgem', 'libra', 'escorpiao', 'sagitario', 'capricornio', 'aquario', 'peixes'];
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;

function json(dados, status = 200, extra = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra
    }
  });
}

function texto(v, max) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

export function normalizarEmail(v) {
  return texto(v, 300).toLowerCase();
}

/* Tipo de mídia exato: "application/json", com ou sem parâmetros (charset). */
export function ehJson(contentType) {
  return (contentType || '').split(';')[0].trim().toLowerCase() === 'application/json';
}

export function validar(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { erro: 'Dados inválidos.' };
  const email = normalizarEmail(d.email);
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return { erro: 'Confira o seu e-mail.' };
  if (d.consentimento !== true) return { erro: 'Para entrar na lista, é preciso marcar a autorização.' };

  const nome = texto(d.nome, 80);
  const zapBruto = texto(d.whatsapp, 25);
  const zap = zapBruto.replace(/\D/g, '');
  if (zapBruto && (zap.length < 10 || zap.length > 13)) return { erro: 'Confira o WhatsApp com DDD (ou deixe em branco).' };
  const signo = texto(d.signo, 20);
  if (signo && !SIGNOS.includes(signo)) return { erro: 'Signo inválido.' };

  return { ok: { email, nome, whatsapp: zap, signo, origem: texto(d.origem, 200) } };
}

/*
 * Junta a inscrição nova com a anterior (se houver):
 * - campo vazio no envio novo nunca apaga o que já estava gravado;
 * - o consentimento original (data e versão) é preservado;
 * - um novo consentimento entra no histórico só se a versão mudou
 *   (reenvio com a mesma versão não gera registro novo).
 */
export function mesclar(anterior, novo, agora, userAgent) {
  const a = anterior && typeof anterior === 'object' ? anterior : null;
  const evento = { em: agora, versao: VERSAO_CONSENTIMENTO, origem: novo.origem };

  let historico = a && Array.isArray(a.consentimentos) ? a.consentimentos.slice() : [];
  if (a && !historico.length && a.consentimento && a.consentimento.em) {
    // Registro antigo, sem histórico: o consentimento gravado vira o primeiro item.
    historico.push({ em: a.consentimento.em, versao: a.consentimento.versao || 'desconhecida', origem: a.origem || '' });
  }
  const ultimo = historico[historico.length - 1];
  if (!ultimo || ultimo.versao !== VERSAO_CONSENTIMENTO) historico.push(evento);
  if (historico.length > HIST_MAX) historico = [historico[0], ...historico.slice(-(HIST_MAX - 1))];

  const original = a && a.consentimento && a.consentimento.em
    ? a.consentimento
    : { aceito: true, em: agora, versao: VERSAO_CONSENTIMENTO };

  return {
    email: novo.email,
    nome: novo.nome || (a && a.nome) || '',
    whatsapp: novo.whatsapp || (a && a.whatsapp) || '',
    signo: novo.signo || (a && a.signo) || '',
    origem: (a && a.origem) || novo.origem,
    consentimento: original,
    consentimentos: historico,
    userAgent: (a && a.userAgent) || userAgent,
    criadoEm: (a && a.criadoEm) || agora,
    atualizadoEm: agora
  };
}

function mesmaOrigem(request) {
  const origem = request.headers.get('Origin');
  if (!origem) return true; // alguns navegadores não enviam em POST same-origin
  try { return new URL(origem).host === new URL(request.url).host; } catch { return false; }
}

/* Lê o corpo em fluxo e para assim que passar de max bytes (não depende do Content-Length). */
export async function lerCorpoLimitado(request, max) {
  if (!request.body) return '';
  const leitor = request.body.getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      try { await leitor.cancel(); } catch { /* ignora */ }
      return null;
    }
    partes.push(value);
  }
  const tudo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(tudo);
}

export async function onRequestPost({ request, env }) {
  if (!mesmaOrigem(request)) return json({ erro: 'Origem não permitida.' }, 403);
  if (!ehJson(request.headers.get('Content-Type'))) return json({ erro: 'Envie JSON.' }, 415);
  const declarado = Number(request.headers.get('Content-Length') || 0);
  if (declarado > MAX_BYTES) return json({ erro: 'Envio grande demais.' }, 413);

  let bruto;
  try { bruto = await lerCorpoLimitado(request, MAX_BYTES); } catch { return json({ erro: 'Não foi possível ler o envio.' }, 400); }
  if (bruto === null) return json({ erro: 'Envio grande demais.' }, 413);

  let dados;
  try { dados = JSON.parse(bruto); } catch { return json({ erro: 'Dados inválidos.' }, 400); }

  // Honeypot: campo invisível preenchido = robô. Responde "ok" para não ensinar o robô, sem gravar.
  if (dados && typeof dados.empresa === 'string' && dados.empresa.trim()) return json({ ok: true });

  // Rápido demais: pode ser robô ou autopreenchimento. Não grava e pede nova tentativa (sem fingir sucesso).
  const tempo = dados?.tempo;
  if (Number.isFinite(tempo) && tempo >= 0 && tempo < TEMPO_MINIMO_MS) {
    return json({ erro: 'Foi rápido demais. Confira os dados e toque em enviar de novo, por favor.', repetir: true }, 429);
  }

  const v = validar(dados);
  if (v.erro) return json({ erro: v.erro }, 400);

  if (!env || !env.LISTA) return json({ erro: 'A lista de espera está indisponível neste momento. Tente mais tarde.' }, 503);

  const agora = new Date().toISOString();
  const chave = 'email:' + v.ok.email;
  try {
    const anterior = await env.LISTA.get(chave, 'json');
    const registro = mesclar(anterior, v.ok, agora, texto(request.headers.get('User-Agent') || '', 160));
    await env.LISTA.put(chave, JSON.stringify(registro), { metadata: { criadoEm: registro.criadoEm, signo: registro.signo } });
  } catch {
    return json({ erro: 'Não conseguimos registrar agora. Tente de novo em alguns minutos.' }, 500);
  }
  return json({ ok: true });
}

export function onRequest({ request }) {
  // Outros métodos (o POST cai em onRequestPost, que tem prioridade).
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'POST', 'X-Content-Type-Options': 'nosniff' } });
  }
  return json({ erro: 'Método não permitido.' }, 405, { Allow: 'POST' });
}
