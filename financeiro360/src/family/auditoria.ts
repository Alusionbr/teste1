// ---------------------------------------------------------------------------
// Auditoria e insights
//
// Tudo aqui é regra fixa e explicável: cada aviso diz qual regra disparou e por
// quê. Nada é gravado no banco; as funções só leem os dados que a pessoa já
// pode ver. A tela "Auditoria e insights" (app.ts) apenas desenha o resultado.
// ---------------------------------------------------------------------------
import { addMonths } from "../logic.ts";
import {
  balance,
  cycleDueDate,
  invoice,
  type Account,
  type Card,
  type Data,
  type Entry,
} from "./model.ts";

export type Nivel = "alta" | "media" | "baixa";

export interface Periodo {
  start: string;
  end: string;
}

export interface Achado {
  id: string;
  nivel: Nivel;
  tipo: TipoAchado;
  titulo: string;
  motivo: string;
  sugestao: string;
  valor_cents: number;
  entries: Entry[];
}

export type TipoAchado =
  | "repetido"
  | "categoria"
  | "descricao"
  | "conta"
  | "data"
  | "valor"
  | "vencido"
  | "revisao"
  | "divisao"
  | "fatura"
  | "fixa"
  | "saldo"
  | "divida";

export const tiposAchado: Record<TipoAchado, string> = {
  vencido: "Contas a pagar vencidas",
  fatura: "Faturas que não fecham",
  fixa: "Contas fixas não lançadas",
  repetido: "Possíveis lançamentos repetidos",
  divida: "Dívida antiga contada como gasto",
  saldo: "Contas com saldo negativo",
  valor: "Valores fora do normal",
  divisao: "Divisões que não somam",
  data: "Datas estranhas",
  conta: "Sem conta de origem",
  categoria: "Categoria que parece errada",
  revisao: "Lançamentos em revisão",
  descricao: "Descrições que não dizem o que foi",
};

const pesoNivel: Record<Nivel, number> = { alta: 0, media: 1, baixa: 2 };

// ---------------------------------------------------------------------------
// Datas e dias da semana
// ---------------------------------------------------------------------------
export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const meioDia = (iso: string) => new Date(`${iso}T12:00:00Z`);
const valida = (iso: string | null | undefined): iso is string =>
  !!iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(meioDia(iso).getTime());

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(iso: string) {
  return meioDia(iso).getUTCDay();
}

/** Ex.: "qua, 24/12/2026". Usado em toda lista que mostra data de lançamento. */
export function dataComSemana(iso: string) {
  if (!valida(iso)) return iso;
  return `${DIAS_CURTOS[diaDaSemana(iso)]}, ${iso.split("-").reverse().join("/")}`;
}

export function diasEntre(a: string, b: string) {
  return Math.round((meioDia(b).getTime() - meioDia(a).getTime()) / 86400000);
}

function somarDias(iso: string, dias: number) {
  const d = meioDia(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Vencimento que cai no fim de semana passa para a segunda-feira. */
export function proximoDiaUtil(iso: string) {
  const dia = diaDaSemana(iso);
  return dia === 6 ? somarDias(iso, 2) : dia === 0 ? somarDias(iso, 1) : iso;
}

export function periodoAuditoria(tipo: "month" | "3m" | "all", mes: string, entries: Entry[]): Periodo {
  const fimDoMes = (m: string) => {
    const [ano, idx] = m.split("-").map(Number);
    return `${m}-${String(new Date(Date.UTC(ano, idx, 0)).getUTCDate()).padStart(2, "0")}`;
  };
  if (tipo === "month") return { start: `${mes}-01`, end: fimDoMes(mes) };
  if (tipo === "3m") return { start: `${addMonths(mes, -2)}-01`, end: fimDoMes(mes) };
  const datas = entries.map((e) => e.date).filter(valida).sort();
  return { start: datas[0] || `${mes}-01`, end: datas[datas.length - 1] || fimDoMes(mes) };
}

const noPeriodo = (e: Entry, p: Periodo) => e.date >= p.start && e.date <= p.end;

// ---------------------------------------------------------------------------
// O que é "gasto do dia a dia"
// ---------------------------------------------------------------------------
const DIVIDA_TEXTO = /sobra do m[eê]s|saldo anterior|valor pendente do m[eê]s|parcelamento (de |do )?(cart[aã]o|fatura)|refinanc|renegoci/i;
const CATEGORIA_DIVIDA = /^(d[ií]vidas?|taxas? banc[aá]rias?|juros|encargos?)$/i;

/** Dívida antiga relançada (sobra de fatura, parcelamento de fatura). */
export function ehDividaRelancada(e: Entry) {
  return e.kind === "expense" && DIVIDA_TEXTO.test(`${e.description} ${e.subcategory || ""} ${e.payee || ""}`);
}

/** Juros, anuidades e tarifas: dinheiro que sai sem virar compra. */
export function ehCustoFinanceiro(e: Entry) {
  return e.kind === "expense" && !ehDividaRelancada(e) && (CATEGORIA_DIVIDA.test(e.category.trim()) ||
    /^(juros|anuidade|tarifa|iof|multa)\b/i.test(e.description.trim()) || /^juros$/i.test(e.subcategory || ""));
}

/** Gasto que conta como consumo: compra real, fora dívida, juros e taxas. */
export function ehConsumo(e: Entry) {
  return e.kind === "expense" && e.status !== "pending_review" && !ehDividaRelancada(e) && !ehCustoFinanceiro(e);
}

// ---------------------------------------------------------------------------
// Gastos por dia da semana
// ---------------------------------------------------------------------------
export interface LinhaDiaSemana {
  dia: number;
  nome: string;
  total: number;
  quantidade: number;
  /** Quantas vezes esse dia da semana existe no período (para comparar justo). */
  ocorrencias: number;
  mediaPorDia: number;
  parte: number;
  categoriaPrincipal: string | null;
  maiorGasto: Entry | null;
}

function ocorrenciasDoDia(p: Periodo) {
  const contagem = [0, 0, 0, 0, 0, 0, 0];
  if (!valida(p.start) || !valida(p.end) || p.end < p.start) return contagem;
  const dias = diasEntre(p.start, p.end);
  const inicio = diaDaSemana(p.start);
  for (let i = 0; i <= dias; i++) contagem[(inicio + i) % 7]++;
  return contagem;
}

/** Linhas de segunda a domingo, como a semana do app. */
export function gastosPorDiaDaSemana(entries: Entry[], p: Periodo): LinhaDiaSemana[] {
  const linhas = entries.filter((e) => ehConsumo(e) && valida(e.date) && noPeriodo(e, p));
  const total = linhas.reduce((s, e) => s + e.amount_cents, 0);
  const ocorr = ocorrenciasDoDia(p);
  return [1, 2, 3, 4, 5, 6, 0].map((dia) => {
    const doDia = linhas.filter((e) => diaDaSemana(e.date) === dia);
    const soma = doDia.reduce((s, e) => s + e.amount_cents, 0);
    const porCategoria = new Map<string, number>();
    doDia.forEach((e) => porCategoria.set(e.category, (porCategoria.get(e.category) || 0) + e.amount_cents));
    const categoria = [...porCategoria].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const maior = doDia.reduce<Entry | null>((m, e) => (!m || e.amount_cents > m.amount_cents ? e : m), null);
    return {
      dia,
      nome: DIAS_SEMANA[dia],
      total: soma,
      quantidade: doDia.length,
      ocorrencias: ocorr[dia],
      mediaPorDia: ocorr[dia] ? Math.round(soma / ocorr[dia]) : 0,
      parte: total ? soma / total : 0,
      categoriaPrincipal: categoria,
      maiorGasto: maior,
    };
  });
}

// ---------------------------------------------------------------------------
// Observações escritas nos lançamentos
// ---------------------------------------------------------------------------
export interface Observacao {
  entry: Entry;
  textos: string[];
}

const PAYEE_E_NOTA = /R\$|[(]|\bvalor\b|\bparte\b|\bmetade\b|\bn[aã]o\b|\bpaguei\b|\bdevolv/i;

/**
 * O banco não tem campo de observação: as pessoas escrevem o recado entre
 * parênteses na descrição, depois de "obs:" ou no campo "onde/quem". Esta regra
 * junta esses recados para ninguém precisar abrir lançamento por lançamento.
 */
export function observacoesDoLancamento(e: Entry) {
  const textos: string[] = [];
  for (const m of e.description.matchAll(/\(([^)]+)\)/g)) textos.push(m[1].trim());
  const obs = e.description.match(/\b(?:obs|observa[cç][aã]o|nota)\s*[:\-]\s*(.+)$/i);
  if (obs) textos.push(obs[1].trim());
  const payee = (e.payee || "").trim();
  if (payee && (PAYEE_E_NOTA.test(payee) || payee.split(/\s+/).length >= 5)) textos.push(payee);
  return [...new Set(textos.filter(Boolean))];
}

export function observacoes(entries: Entry[], p?: Periodo): Observacao[] {
  return entries
    .filter((e) => !p || noPeriodo(e, p))
    .map((entry) => ({ entry, textos: observacoesDoLancamento(entry) }))
    .filter((o) => o.textos.length)
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
}

// ---------------------------------------------------------------------------
// Pagamentos divididos
// ---------------------------------------------------------------------------
export interface Divisao {
  entry: Entry;
  /** Parte que é de outra pessoa (fora da casa). */
  outros_cents: number;
  /** Parte que fica para a casa. */
  casa_cents: number;
  quem: string;
  regra: string;
  soma_ok: boolean;
}

const PESSOA = /\b(m[aã]e|pai|irm[aã]o?|av[oó]|tia|tio|sogr[ao]|amig[ao]|prim[ao]|cunhad[ao]|filh[ao]|vizinh[ao])\b/i;
const NAO_E_DIVISAO = /n[aã]o foi pago|m[eê]s anterior|juros|sobra|pendente|parcela/i;

export function lerValor(texto: string) {
  const limpo = texto.replace(/\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(limpo)) return null;
  const normal = /,/.test(limpo) ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const valor = Math.round(Number(normal) * 100);
  return Number.isFinite(valor) ? valor : null;
}

function limparQuem(texto: string) {
  return texto
    .replace(/^(?:é|e|são|sao|parte|da|do|de|das|dos|pra|para)\s+/gi, "")
    .replace(/^(?:é|e|parte|da|do|de|das|dos|pra|para)\s+/gi, "")
    .replace(/^(?:minha|meu)\s+/i, "")
    .replace(/[).,;]+$/, "")
    .trim();
}

/**
 * Lê a divisão escrita no lançamento. Regras, na ordem:
 * 1. "metade", "meio a meio", "50%"  → metade é de outra pessoa.
 * 2. "dividido entre 3"               → a casa fica com 1/3.
 * 3. "R$ 55 Mãe e Bia", "R$508,44 parte da minha mãe" → esse valor é de outra pessoa.
 */
export function divisaoDoLancamento(e: Entry): Divisao | null {
  if (e.kind !== "expense") return null;
  const textos = observacoesDoLancamento(e);
  const tudo = [e.description, ...textos].join(" ");
  const total = e.amount_cents;
  const quemDe = (texto: string) => {
    const m = texto.match(/\b(?:é|e)?\s*d[aeo]s?\s+((?:minha|meu)\s+)?([\p{L} ]{2,40})/iu);
    return m ? limparQuem(m[2]) : "outra pessoa";
  };
  const resultado = (outros: number, quem: string, regra: string): Divisao => ({
    entry: e,
    outros_cents: outros,
    casa_cents: total - outros,
    quem: quem || "outra pessoa",
    regra,
    soma_ok: outros > 0 && outros < total,
  });

  const metade = tudo.match(/metade[^()]*|meio a meio[^()]*|50\s*%[^()]*/i);
  if (metade) return resultado(Math.round(total / 2), quemDe(metade[0]), "Metade é de outra pessoa");

  const partes = tudo.match(/dividid[oa]s?\s+(?:por|entre|em)\s+(\d{1,2})|rachad[oa]s?\s+(?:por|entre|em)\s+(\d{1,2})/i);
  if (partes) {
    const n = Number(partes[1] || partes[2]);
    if (n >= 2) return resultado(total - Math.round(total / n), "outras pessoas", `Dividido entre ${n}: a casa fica com 1/${n}`);
  }

  for (const texto of textos) {
    if (NAO_E_DIVISAO.test(texto)) continue;
    const m = texto.match(/R\$\s*([\d.,]+)\s*(.*)$/i);
    if (!m) continue;
    const valor = lerValor(m[1]);
    const resto = m[2].trim();
    if (valor === null) continue;
    const temPessoa = PESSOA.test(resto) || /\bparte\b/i.test(resto) || /^[\p{Lu}]/u.test(resto);
    if (!temPessoa) continue;
    return resultado(valor, limparQuem(resto), `R$ escrito na observação é de ${limparQuem(resto) || "outra pessoa"}`);
  }
  return null;
}

export function divisoes(entries: Entry[], p?: Periodo) {
  return entries
    .filter((e) => !p || noPeriodo(e, p))
    .map(divisaoDoLancamento)
    .filter((d): d is Divisao => !!d)
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
}

export interface QuemPagou {
  owner_id: string;
  nome: string;
  total: number;
}

/**
 * Quem pagou os gastos da casa no período (só consumo, só o que a pessoa vê).
 * Serve para simular uma divisão meio a meio; não grava nada.
 */
export function quemPagouACasa(data: Pick<Data, "entries" | "members">, p: Periodo) {
  const linhas = data.entries.filter((e) => ehConsumo(e) && e.area === "household" && noPeriodo(e, p));
  const mapa = new Map<string, number>();
  linhas.forEach((e) => mapa.set(e.owner_id, (mapa.get(e.owner_id) || 0) + e.amount_cents));
  const pessoas: QuemPagou[] = [...mapa].map(([owner_id, total]) => ({
    owner_id,
    nome: data.members.find((m) => m.user_id === owner_id)?.display_name || "Outra pessoa",
    total,
  })).sort((a, b) => b.total - a.total);
  const total = pessoas.reduce((s, x) => s + x.total, 0);
  const metade = Math.round(total / 2);
  return { pessoas, total, metade, diferenca: pessoas.length >= 2 ? pessoas[0].total - metade : 0 };
}

// ---------------------------------------------------------------------------
// Inconsistências
// ---------------------------------------------------------------------------
const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/<[^>]*>/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const PALAVRAS_VAZIAS = new Set(["compra", "compras", "pagamento", "mercado", "outros", "para", "com", "loja", "lojas"]);
function palavras(texto: string) {
  return normalizar(texto.replace(/\([^)]*\)/g, " ")).split(" ")
    .filter((p) => p.length >= 4 && !PALAVRAS_VAZIAS.has(p)).map((p) => p.slice(0, 5));
}
/** Duas descrições têm ao menos uma palavra importante em comum (comparando o começo da palavra). */
function descricoesParecidas(a: Entry, b: Entry) {
  const x = new Set(palavras(a.description));
  return palavras(b.description).some((p) => x.has(p));
}
/** Linhas diferentes do mesmo extrato importado nunca são repetidas: cada linha é um movimento do banco. */
function mesmoExtrato(a: Entry, b: Entry) {
  const origem = (e: Entry) => (e.source_ref || "").match(/^([a-z-]+):\d{4}-\d{2}-\d{2}:/)?.[1];
  const x = origem(a), y = origem(b);
  return !!x && x === y && a.source_ref !== b.source_ref;
}

const ehAssinatura = (e: Entry) =>
  /stream|assinatura/i.test(`${e.category} ${e.subcategory || ""}`) ||
  /netflix|spotify|hbo|prime|disney|globoplay|deezer|youtube|apple/i.test(e.description);

const ehFixa = (e: Entry & { recurring_id?: string | null }) =>
  !!e.recurring_id || (e.source_ref || "").startsWith("recurring:");

function repetidos(entries: Entry[]): Achado[] {
  const gastos = entries.filter((e) => e.kind === "expense" && e.status !== "pending_review" && valida(e.date) &&
    !ehFixa(e) && e.amount_cents >= 1000)
    .sort((a, b) => a.date.localeCompare(b.date) || a.amount_cents - b.amount_cents);
  const achados: Achado[] = [];
  const vistos = new Set<string>();
  for (let i = 0; i < gastos.length; i++) {
    for (let j = i + 1; j < gastos.length; j++) {
      const a = gastos[i], b = gastos[j];
      const dias = diasEntre(a.date, b.date);
      if (dias > 35) break;
      const diferenca = Math.abs(a.amount_cents - b.amount_cents);
      const chave = [a.id, b.id].sort().join("|");
      if (vistos.has(chave) || mesmoExtrato(a, b)) continue;
      const parecidas = descricoesParecidas(a, b);
      let nivel: Nivel | null = null;
      let motivo = "";
      const mesmoCartao = !!a.card_id && a.card_id === b.card_id;
      if (dias <= 1 && diferenca <= 5 && (parecidas || mesmoCartao)) {
        nivel = "media";
        motivo = diferenca === 0
          ? `Mesmo valor ${dias === 0 ? "no mesmo dia" : "em dias seguidos"}${a.card_id && b.card_id && a.card_id !== b.card_id ? ", em cartões diferentes" : ""}.`
          : `Valores com ${diferenca} centavo(s) de diferença ${dias === 0 ? "no mesmo dia" : "em dias seguidos"}.`;
      } else if (diferenca === 0 && parecidas && !ehAssinatura(a) && !ehAssinatura(b) && !ehCustoFinanceiro(a) && !ehCustoFinanceiro(b)) {
        nivel = "baixa";
        motivo = `Mesmo valor e descrição parecida com ${dias} dia(s) de distância. Pode ser compra repetida de propósito.`;
      }
      if (!nivel) continue;
      vistos.add(chave);
      achados.push({
        id: `repetido:${chave}`,
        nivel,
        tipo: "repetido",
        titulo: `“${a.description}” e “${b.description}”`,
        motivo,
        sugestao: "Confira na fatura ou no extrato. Se for a mesma compra, exclua um dos dois.",
        valor_cents: Math.min(a.amount_cents, b.amount_cents),
        entries: [a, b],
      });
    }
  }
  return achados;
}

const CATEGORIA_VAZIA = /^(|outros?|sem categoria|geral|diversos|revisar|.*\brevisar\b.*|.*\bconfirmar\b.*)$/i;
const DESCRICAO_GENERICA = /^(compras?|outros?|mercado|casa|lazer|taxa|pix|pagamento|gasto|despesa|diversos)$/;

const CATEGORIA_ESPERADA: Array<{ palavra: RegExp; categoria: RegExp; nome: string }> = [
  { palavra: /vacina|farm[aá]cia|drogaria|rem[eé]dio|consulta|exame|dentista/i, categoria: /sa[uú]de|farm|medic|rem[eé]dio/i, nome: "Saúde" },
  { palavra: /^anuidade|tarifa banc/i, categoria: /taxa|tarif|banc|anuidade/i, nome: "Taxas bancárias" },
  { palavra: /^juros\b|\biof\b|^multa\b/i, categoria: /d[ií]vida|juro|taxa|encargo/i, nome: "Dívidas ou Taxas bancárias" },
  { palavra: /netflix|spotify|\bhbo\b|prime video|disney|globoplay|deezer/i, categoria: /stream|assinatura|lazer|entreten/i, nome: "Assinaturas / Streaming" },
  { palavra: /combust[ií]vel|gasolina|etanol|\bposto\b/i, categoria: /transport|carro|combust|ve[ií]c|autom/i, nome: "Transporte" },
];

function porLancamento(entries: Entry[], hoje: string): Achado[] {
  const achados: Achado[] = [];
  const add = (e: Entry, tipo: TipoAchado, nivel: Nivel, titulo: string, motivo: string, sugestao: string, valor = e.amount_cents) =>
    achados.push({ id: `${tipo}:${e.id}`, nivel, tipo, titulo, motivo, sugestao, valor_cents: valor, entries: [e] });

  for (const e of entries) {
    const texto = `${e.category} ${e.subcategory || ""}`;
    if (e.status === "pending" && (e.due_date || e.date) < hoje)
      add(e, "vencido", "alta", e.description, `Está “a pagar” e venceu em ${dataComSemana(e.due_date || e.date)}.`,
        "Se já pagou, toque em Marcar pago. Se não, ela entra na ordem do Ajudante.");
    if (e.status === "pending_review")
      add(e, "revisao", "media", e.description, "Está em revisão e fica fora de todos os totais até alguém confirmar.",
        "Abra, confira categoria e valor e toque em Confirmar lançamento.");
    if (e.kind === "expense" && CATEGORIA_VAZIA.test(e.category.trim()))
      add(e, "categoria", "media", e.description, `A categoria “${e.category || "vazia"}” não diz para onde foi o dinheiro.`,
        "Escolha uma categoria de verdade para o gasto aparecer certo nas análises.");
    if (e.kind === "expense") {
      const regra = CATEGORIA_ESPERADA.find((r) => r.palavra.test(e.description) && !r.categoria.test(texto));
      if (regra)
        add(e, "categoria", "baixa", e.description, `A descrição fala de ${regra.nome.toLowerCase()}, mas está em “${e.category}”.`,
          `Mude para ${regra.nome}, se fizer sentido.`);
    }
    const desc = normalizar(e.description);
    if (e.kind === "expense" && (DESCRICAO_GENERICA.test(desc) || desc === normalizar(e.category)) && !e.payee)
      add(e, "descricao", "baixa", e.description, "A descrição repete a categoria e não diz onde foi a compra.",
        "Escreva a loja ou o que foi comprado, ou preencha o campo de onde foi.");
    if (/<parsed text|page:\s*\d+|\d{6,}-\d\b/i.test(e.description))
      add(e, "descricao", "baixa", e.description.replace(/<[^>]*>/g, "").trim(), "A descrição tem pedaços do PDF do extrato.",
        "Edite e deixe só o nome da loja.");
    if (e.status === "paid" && e.payment === "cash" && (e.kind === "expense" || e.kind === "card_payment" || e.kind === "debt_payment") && !e.account_id &&
      !/anotado depois/i.test(e.description))
      add(e, "conta", "media", e.description, "Foi pago, mas não diz de qual conta saiu. O saldo da conta não fecha sem isso.",
        "Toque em Editar e escolha a conta de onde saiu o dinheiro.");
    if (valida(e.date) && e.date > hoje && e.status === "paid" && e.payment !== "card")
      add(e, "data", "media", e.description, `Está como pago, mas a data é futura (${dataComSemana(e.date)}).`,
        "Confira a data. Se ainda vai pagar, mude para a pagar.");
    if (!valida(e.date) || e.date < "2015-01-01")
      add(e, "data", "alta", e.description, `A data “${e.date}” parece digitada errada.`, "Corrija a data da compra.");
    if (e.due_date && valida(e.due_date) && e.due_date < e.date && e.kind === "expense")
      add(e, "data", "baixa", e.description, "O vencimento é antes da data da compra.", "Confira as duas datas.");
    if (ehDividaRelancada(e))
      add(e, "divida", "media", e.description, "O texto indica sobra ou parcelamento de fatura: é dívida antiga, não compra nova. Hoje entra como gasto do mês.",
        "Não apague. Na hora de avaliar o mês, olhe o número de consumo, que já separa este valor.");
  }
  return achados;
}

function mediana(valores: number[]) {
  const v = [...valores].sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
}

function valoresForaDoNormal(entries: Entry[]): Achado[] {
  const gastos = entries.filter(ehConsumo);
  const porCategoria = new Map<string, number[]>();
  gastos.forEach((e) => porCategoria.set(e.category, [...(porCategoria.get(e.category) || []), e.amount_cents]));
  return gastos.flatMap((e) => {
    const valores = porCategoria.get(e.category) || [];
    const meio = mediana(valores);
    if (valores.length < 4 || e.amount_cents < 100000 || e.amount_cents < meio * 5) return [];
    return [{
      id: `valor:${e.id}`,
      nivel: "media" as Nivel,
      tipo: "valor" as TipoAchado,
      titulo: e.description,
      motivo: `É ${Math.round(e.amount_cents / Math.max(1, meio))} vezes o gasto comum em “${e.category}” (normalmente perto de ${(meio / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`,
      sugestao: "Confira se o valor está certo e se é mesmo uma compra (e não dinheiro passado para alguém).",
      valor_cents: e.amount_cents,
      entries: [e],
    }];
  });
}

function divisoesQueNaoSomam(entries: Entry[]): Achado[] {
  return divisoes(entries).filter((d) => !d.soma_ok).map((d) => ({
    id: `divisao:${d.entry.id}`,
    nivel: "media" as Nivel,
    tipo: "divisao" as TipoAchado,
    titulo: d.entry.description,
    motivo: `A parte de ${d.quem} (${(d.outros_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) não cabe no total de ${(d.entry.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`,
    sugestao: "Corrija o valor escrito na observação ou o valor do lançamento.",
    valor_cents: d.outros_cents,
    entries: [d.entry],
  }));
}

/** Ciclos de cada cartão desde a primeira compra até o mês de hoje. */
function ciclosDoCartao(data: Data, card: Card, hoje: string) {
  const datas = data.entries.filter((e) => e.card_id === card.id && valida(e.date)).map((e) => e.first_invoice_month || e.invoice_month || e.date.slice(0, 7)).sort();
  if (!datas.length) return [];
  const ciclos: string[] = [];
  for (let c = datas[0].slice(0, 7); c <= hoje.slice(0, 7) && ciclos.length < 36; c = addMonths(c, 1)) ciclos.push(c);
  return ciclos;
}

function faturas(data: Data, hoje: string): Achado[] {
  const achados: Achado[] = [];
  for (const card of data.cards.filter((c) => !c.archived_at && !c.merged_into_id)) {
    for (const ciclo of ciclosDoCartao(data, card, hoje)) {
      const vence = cycleDueDate(card, ciclo);
      const f = invoice(data, card, ciclo);
      const pagamentos = data.entries.filter((e) => e.kind === "card_payment" && e.card_id === card.id && e.invoice_month === ciclo && e.status === "paid");
      if (f.total > 0 && f.remaining > 0 && proximoDiaUtil(vence) < hoje)
        achados.push({
          id: `fatura:${card.id}:${ciclo}`,
          nivel: "alta",
          tipo: "fatura",
          titulo: `${card.name} · venceu ${dataComSemana(vence)}`,
          motivo: f.paid
            ? `Pagaram ${brlTexto(f.paid)} de ${brlTexto(f.total)}. Faltam ${brlTexto(f.remaining)}.`
            : `Fatura de ${brlTexto(f.total)} sem nenhum pagamento lançado.`,
          sugestao: "Se já pagou, use Já paguei no Ajudante ou lance o pagamento em Cartões. Se não, veja a ordem sugerida no Ajudante.",
          valor_cents: f.remaining,
          entries: pagamentos,
        });
      if (f.overpaid > 0)
        achados.push({
          id: `fatura-mais:${card.id}:${ciclo}`,
          nivel: "media",
          tipo: "fatura",
          titulo: `${card.name} · pago a mais na fatura que vence ${dataComSemana(vence)}`,
          motivo: `Os pagamentos somam ${brlTexto(f.paid)}, mas as compras lançadas somam ${brlTexto(f.total)}. Sobram ${brlTexto(f.overpaid)}.`,
          sugestao: "Falta lançar alguma compra dessa fatura, ou o pagamento foi para a fatura errada.",
          valor_cents: f.overpaid,
          entries: pagamentos,
        });
      for (const pago of pagamentos) {
        const limite = proximoDiaUtil(vence);
        if (valida(pago.date) && pago.date > limite)
          achados.push({
            id: `fatura-atraso:${pago.id}`,
            nivel: "baixa",
            tipo: "fatura",
            titulo: `${card.name} · pago ${diasEntre(limite, pago.date)} dia(s) depois do vencimento`,
            motivo: `Venceu em ${dataComSemana(vence)} e o pagamento foi lançado em ${dataComSemana(pago.date)}. Atraso costuma gerar juros na próxima fatura.`,
            sugestao: "Se a data está certa, confira os juros da fatura seguinte.",
            valor_cents: pago.amount_cents,
            entries: [pago],
          });
      }
    }
  }
  return achados;
}

const brlTexto = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function contasFixas(data: Data, hoje: string): Achado[] {
  const mesAtual = hoje.slice(0, 7);
  const meses = [addMonths(mesAtual, -2), addMonths(mesAtual, -1), mesAtual];
  return data.recurring.flatMap((fixa) => meses.flatMap((mes) => {
    if (fixa.start_month > mes) return [];
    const lancada = data.entries.some((e) => {
      const ligada = e as Entry & { recurring_id?: string | null; recurring_month?: string | null };
      return (ligada.recurring_id === fixa.id && ligada.recurring_month === mes) || e.source_ref === `recurring:${fixa.id}:${mes}`;
    });
    if (lancada) return [];
    const [ano, idx] = mes.split("-").map(Number);
    const ultimo = new Date(Date.UTC(ano, idx, 0)).getUTCDate();
    const vence = `${mes}-${String(Math.min(fixa.day, ultimo)).padStart(2, "0")}`;
    if (vence >= hoje) return [];
    return [{
      id: `fixa:${fixa.id}:${mes}`,
      nivel: "alta" as Nivel,
      tipo: "fixa" as TipoAchado,
      titulo: `${fixa.name} · ${mes.split("-").reverse().join("/")}`,
      motivo: `É conta fixa de ${brlTexto(fixa.amount_cents)} (dia ${fixa.day}) e não há lançamento desse mês. Ela não aparece em nenhum total nem aviso.`,
      sugestao: "Se já pagou, lance como pago. Se não, gere as contas do mês em Planejamento.",
      valor_cents: fixa.amount_cents,
      entries: [],
    }];
  }));
}

function saldosNegativos(data: Data): Achado[] {
  return data.accounts.flatMap((conta: Account) => {
    const saldo = balance(data, conta);
    if (saldo === null || saldo >= 0) return [];
    return [{
      id: `saldo:${conta.id}`,
      nivel: "media" as Nivel,
      tipo: "saldo" as TipoAchado,
      titulo: conta.name,
      motivo: `O saldo calculado está em ${brlTexto(saldo)}. Se for cheque especial, ele cobra juros todo dia.`,
      sugestao: "Confira o saldo no banco e, se estiver negativo mesmo, trate como dívida na ordem de pagamento.",
      valor_cents: -saldo,
      entries: [],
    }];
  });
}

/** Todas as regras juntas. Só olha lançamentos do período, menos faturas, fixas e saldos, que olham o estado de hoje. */
export function inconsistencias(data: Data, p: Periodo, hoje: string): Achado[] {
  const doPeriodo = data.entries.filter((e) => noPeriodo(e, p) || !valida(e.date));
  const todos = [
    ...porLancamento(doPeriodo, hoje),
    ...repetidos(doPeriodo),
    ...valoresForaDoNormal(doPeriodo),
    ...divisoesQueNaoSomam(doPeriodo),
    ...faturas(data, hoje),
    ...contasFixas(data, hoje),
    ...saldosNegativos(data),
  ];
  const unicos = new Map<string, Achado>();
  todos.forEach((a) => { if (!unicos.has(a.id)) unicos.set(a.id, a); });
  return [...unicos.values()].sort((a, b) => pesoNivel[a.nivel] - pesoNivel[b.nivel] || b.valor_cents - a.valor_cents);
}

export function agruparAchados(achados: Achado[]) {
  const ordem = Object.keys(tiposAchado) as TipoAchado[];
  return ordem
    .map((tipo) => ({ tipo, nome: tiposAchado[tipo], itens: achados.filter((a) => a.tipo === tipo) }))
    .filter((g) => g.itens.length)
    .map((g) => ({ ...g, nivel: g.itens.reduce<Nivel>((n, a) => (pesoNivel[a.nivel] < pesoNivel[n] ? a.nivel : n), "baixa"),
      valor_cents: g.itens.reduce((s, a) => s + a.valor_cents, 0) }));
}

// ---------------------------------------------------------------------------
// Insights: frases curtas com números, sempre a partir das regras acima
// ---------------------------------------------------------------------------
export interface Insight {
  titulo: string;
  texto: string;
  tom: "atencao" | "neutro" | "bom";
}

export function resumoConsumo(entries: Entry[], p: Periodo) {
  const gastos = entries.filter((e) => e.kind === "expense" && e.status !== "pending_review" && noPeriodo(e, p));
  const soma = (rows: Entry[]) => rows.reduce((s, e) => s + e.amount_cents, 0);
  const consumo = gastos.filter(ehConsumo);
  return {
    lancado: soma(gastos),
    consumo: soma(consumo),
    divida: soma(gastos.filter(ehDividaRelancada)),
    custoFinanceiro: soma(gastos.filter(ehCustoFinanceiro)),
    noCartao: soma(gastos.filter((e) => e.payment === "card")),
    receitas: soma(entries.filter((e) => e.kind === "income" && e.status === "paid" && noPeriodo(e, p))),
  };
}

export function insights(data: Data, p: Periodo, hoje: string): Insight[] {
  const lista: Insight[] = [];
  const r = resumoConsumo(data.entries, p);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  if (r.lancado && r.consumo < r.lancado)
    lista.push({ titulo: "Gasto lançado não é tudo consumo",
      texto: `De ${brlTexto(r.lancado)} lançados, ${brlTexto(r.consumo)} (${pct(r.consumo, r.lancado)}%) são compras do dia a dia. O resto é dívida antiga relançada (${brlTexto(r.divida)}) e juros e taxas (${brlTexto(r.custoFinanceiro)}).`,
      tom: "atencao" });
  const mercado = data.entries.filter((e) => ehConsumo(e) && noPeriodo(e, p) && /mercado|supermerc|aliment/i.test(e.category))
    .reduce((s, e) => s + e.amount_cents, 0);
  if (r.custoFinanceiro && mercado)
    lista.push({ titulo: "Juros e taxas",
      texto: `Juros, anuidades e tarifas somam ${brlTexto(r.custoFinanceiro)}, o equivalente a ${pct(r.custoFinanceiro, mercado)}% do que foi gasto em mercado no período.`,
      tom: "atencao" });
  if (r.lancado)
    lista.push({ titulo: "Cartão de crédito",
      texto: `${pct(r.noCartao, r.lancado)}% dos gastos lançados foram no cartão. O dinheiro só sai da conta quando a fatura é paga.`,
      tom: "neutro" });
  const dias = gastosPorDiaDaSemana(data.entries, p);
  const top = [...dias].sort((a, b) => b.total - a.total)[0];
  if (top && top.total) {
    const fimDeSemana = dias.filter((d) => d.dia === 0 || d.dia === 6).reduce((s, d) => s + d.total, 0);
    lista.push({ titulo: `${top.nome[0].toUpperCase()}${top.nome.slice(1)} é o dia que mais gasta`,
      texto: `${brlTexto(top.total)} (${Math.round(top.parte * 100)}% do consumo)${top.maiorGasto && top.maiorGasto.amount_cents * 2 >= top.total
        ? `, metade ou mais vem de “${top.maiorGasto.description}” (${brlTexto(top.maiorGasto.amount_cents)} em ${dataComSemana(top.maiorGasto.date)})`
        : top.categoriaPrincipal ? `, puxado por ${top.categoriaPrincipal}` : ""}. Fim de semana: ${pct(fimDeSemana, r.consumo)}% do consumo.`,
      tom: "neutro" });
  }
  if (!r.receitas && r.lancado)
    lista.push({ titulo: "Sem entradas lançadas",
      texto: "Não há receita lançada no período. Sem as entradas, o app não consegue dizer se o mês fechou no azul.",
      tom: "atencao" });
  const div = divisoes(data.entries, p).filter((d) => d.soma_ok);
  if (div.length)
    lista.push({ titulo: "Partes de outras pessoas",
      texto: `${div.length} lançamento(s) têm parte de outra pessoa escrita na observação, somando ${brlTexto(div.reduce((s, d) => s + d.outros_cents, 0))} a receber ou a descontar.`,
      tom: "neutro" });
  const semConta = data.entries.filter((e) => noPeriodo(e, p) && e.status === "paid" && e.payment === "cash" &&
    (e.kind === "expense" || e.kind === "card_payment" || e.kind === "debt_payment") && !e.account_id).length;
  if (semConta)
    lista.push({ titulo: "Saldo das contas", texto: `${semConta} pagamento(s) sem conta de origem. Enquanto isso, o saldo das contas não fecha com o extrato.`, tom: "atencao" });
  if (!lista.some((i) => i.tom === "atencao") && inconsistencias(data, p, hoje).every((a) => a.nivel === "baixa"))
    lista.push({ titulo: "Tudo em ordem", texto: "Nenhum ponto de atenção alta ou média no período.", tom: "bom" });
  return lista;
}
