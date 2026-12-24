// Visões de acompanhamento (só leitura): parcelamentos no cartão, próximas faturas,
// compras por mês, resumo do mês anterior e dívidas do próximo mês.
// Nada aqui grava dados nem muda regra de cálculo: tudo é montado a partir de
// `invoice`, `purchaseCycle` e `debtRemaining`, que já são usados pelo app.
import { addMonths, installmentAmount } from "../logic.ts";
import { debtRemaining } from "./account-statement.ts";
import { spendingGroups } from "./insights.ts";
import {
  cycleDueMonth,
  cycleForDueMonth,
  invoice,
  invoiceInstallments,
  monthPicture,
  purchaseCycle,
  validIsoDate,
  type Card,
  type Data,
  type Debt,
  type Entry,
} from "./model.ts";

export interface ParcelamentoAtivo {
  entry: Entry;
  card: Card;
  total: number;
  /** Parcelas de faturas que já fecharam. */
  jaFaturadas: number;
  /** Parcelas ainda por vir (fatura aberta e próximas). */
  restantes: number;
  parcelaCents: number;
  restanteCents: number;
  /** Mês de vencimento da primeira parcela que ainda falta e da última. */
  proximoVencimento: string;
  ultimoVencimento: string;
}

const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const activeCards = (data: Data) => data.cards.filter((card) => !card.archived_at);

/** Compras parceladas no cartão que ainda têm parcelas a vencer. */
export function parcelamentosAtivos(data: Data, hoje: string): ParcelamentoAtivo[] {
  const result: ParcelamentoAtivo[] = [];
  for (const card of activeCards(data)) {
    const aberto = purchaseCycle(card, hoje);
    for (const entry of data.entries) {
      if (entry.kind !== "expense" || entry.payment !== "card" || entry.card_id !== card.id) continue;
      if (entry.status === "pending_review" || !validIsoDate(entry.date)) continue;
      if (!Number.isInteger(entry.installments) || entry.installments < 2) continue;
      const first = entry.first_invoice_month || purchaseCycle(card, entry.date);
      if (!isMonth(first)) continue;
      let jaFaturadas = 0, restantes = 0, restanteCents = 0, proximo = "", parcelaCents = 0;
      for (let index = 0; index < entry.installments; index++) {
        const cycle = addMonths(first, index);
        const cents = installmentAmount(entry.amount_cents, entry.installments, index);
        if (cycle < aberto) { jaFaturadas++; continue; }
        restantes++;
        restanteCents += cents;
        if (!proximo) { proximo = cycleDueMonth(card, cycle); parcelaCents = cents; }
      }
      if (!restantes) continue;
      result.push({
        entry, card, total: entry.installments, jaFaturadas, restantes, parcelaCents, restanteCents,
        proximoVencimento: proximo,
        ultimoVencimento: cycleDueMonth(card, addMonths(first, entry.installments - 1)),
      });
    }
  }
  return result.sort((a, b) => b.restanteCents - a.restanteCents || a.entry.description.localeCompare(b.entry.description, "pt-BR"));
}

export interface FaturaDoMes {
  month: string;
  total: number;
  remaining: number;
  parcelado: number;
  avista: number;
}

/** Faturas de todos os cartões pelo mês de vencimento, a partir de `primeiroMes`. */
export function proximasFaturas(data: Data, primeiroMes: string, quantidade = 6): FaturaDoMes[] {
  return Array.from({ length: quantidade }, (_, index) => {
    const month = addMonths(primeiroMes, index);
    let total = 0, remaining = 0, parcelado = 0;
    for (const card of activeCards(data)) {
      const cycle = cycleForDueMonth(card, month);
      const fatura = invoice(data, card, cycle);
      total += fatura.total;
      remaining += fatura.remaining;
      parcelado += invoiceInstallments(data.entries, card, cycle)
        .filter((line) => line.total > 1)
        .reduce((sum, line) => sum + line.amount_cents, 0);
    }
    parcelado = Math.min(parcelado, total);
    return { month, total, remaining, parcelado, avista: total - parcelado };
  });
}

export interface CompraMensal { month: string; total: number; count: number }

/** Quanto foi comprado no cartão em cada mês (pelo dia da compra, valor cheio). */
export function comprasNoCartaoPorMes(data: Data, mesFinal: string, quantidade = 6): CompraMensal[] {
  const cartoes = new Set(activeCards(data).map((card) => card.id));
  return Array.from({ length: quantidade }, (_, index) => {
    const month = addMonths(mesFinal, index - (quantidade - 1));
    const rows = data.entries.filter((entry) => entry.kind === "expense" && entry.payment === "card" &&
      entry.status !== "pending_review" && entry.card_id !== null && cartoes.has(entry.card_id) && entry.date.startsWith(month));
    return { month, total: rows.reduce((sum, entry) => sum + entry.amount_cents, 0), count: rows.length };
  });
}

export interface MesAnterior {
  month: string;
  received: number;
  paid: number;
  spending: number;
  faturasPagas: number;
  dividasPagas: number;
  sobrou: number;
  categorias: Array<{ name: string; total: number }>;
  temMovimento: boolean;
}

/** Como foi um mês já fechado: entrou, saiu, gastos, pagamentos e principais categorias. */
export function resumoDoMes(data: Data, month: string): MesAnterior {
  const rows = data.entries.filter((entry) => entry.date.startsWith(month) && entry.status !== "pending_review");
  const soma = (lista: Entry[]) => lista.reduce((sum, entry) => sum + entry.amount_cents, 0);
  const received = soma(rows.filter((entry) => entry.kind === "income" && entry.status === "paid"));
  const paid = soma(rows.filter((entry) => entry.status === "paid" && entry.payment === "cash" &&
    ["expense", "card_payment", "debt_payment"].includes(entry.kind)));
  const spending = soma(rows.filter((entry) => entry.kind === "expense"));
  const faturasPagas = soma(rows.filter((entry) => entry.kind === "card_payment" && entry.status === "paid"));
  const dividasPagas = soma(rows.filter((entry) => entry.kind === "debt_payment" && entry.status === "paid"));
  return {
    month, received, paid, spending, faturasPagas, dividasPagas, sobrou: received - paid,
    categorias: spendingGroups(data, month).slice(0, 3),
    temMovimento: rows.length > 0,
  };
}

/** Data de vencimento da parcela `index` (0 = primeira), sem estourar o fim do mês. */
export function vencimentoDaParcela(primeiroVencimento: string, index: number) {
  const base = new Date(`${primeiroVencimento}T12:00:00Z`);
  const dia = base.getUTCDate();
  base.setUTCDate(1);
  base.setUTCMonth(base.getUTCMonth() + index);
  const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(dia, ultimo));
  return base.toISOString().slice(0, 10);
}

export interface ParcelaDeDivida {
  debt: Debt;
  /** null quando a dívida não tem calendário de parcelas, só uma data de vencimento. */
  number: number | null;
  total: number | null;
  date: string;
  cents: number;
}
export interface FaturaProxima { card: Card; cents: number }
export interface DividasDoMes {
  month: string;
  faturas: FaturaProxima[];
  dividas: ParcelaDeDivida[];
  faturasCents: number;
  dividasCents: number;
  total: number;
  saldoDevedor: number;
  saldoDesconhecido: number;
}

/** Parcelas de dívidas que ainda não foram pagas, em qualquer mês. Usada pelo Início e pelo Ajudante. */
export function parcelasEmAberto(data: Pick<Data, "entries">, dividas: Debt[]): ParcelaDeDivida[] {
  const parcelas: ParcelaDeDivida[] = [];
  for (const debt of dividas) {
    if (debt.installment_count && debt.first_due_date && debt.installment_cents) {
      for (let index = 0; index < debt.installment_count; index++) {
        const date = vencimentoDaParcela(debt.first_due_date, index);
        const number = index + 1;
        const pago = data.entries
          .filter((entry) => entry.kind === "debt_payment" && entry.debt_id === debt.id && entry.status === "paid" &&
            entry.debt_installment_number === number)
          .reduce((sum, entry) => sum + entry.amount_cents, 0);
        const cents = Math.max(0, debt.installment_cents - pago);
        if (cents > 0) parcelas.push({ debt, number, total: debt.installment_count, date, cents });
      }
    } else if (debt.due_date) {
      const restante = debtRemaining(debt, data.entries);
      if (restante && restante > 0) parcelas.push({ debt, number: null, total: null, date: debt.due_date, cents: restante });
    }
  }
  return parcelas;
}

/**
 * O que vence no mês: faturas de cartão ainda abertas e parcelas de dívidas/empréstimos
 * que não foram pagas. `dividas` já deve vir filtrada para o que a pessoa pode ver.
 */
export function dividasDoMes(data: Data, dividas: Debt[], month: string): DividasDoMes {
  const faturas = activeCards(data)
    .map((card) => ({ card, cents: invoice(data, card, cycleForDueMonth(card, month)).remaining }))
    .filter((item) => item.cents > 0);
  const parcelas = parcelasEmAberto(data, dividas).filter((item) => item.date.startsWith(month));
  parcelas.sort((a, b) => a.date.localeCompare(b.date) || a.debt.name.localeCompare(b.debt.name, "pt-BR"));
  const saldos = dividas.map((debt) => debtRemaining(debt, data.entries));
  const faturasCents = faturas.reduce((sum, item) => sum + item.cents, 0);
  const dividasCents = parcelas.reduce((sum, item) => sum + item.cents, 0);
  return {
    month, faturas, dividas: parcelas, faturasCents, dividasCents, total: faturasCents + dividasCents,
    saldoDevedor: saldos.reduce<number>((sum, value) => sum + (value ?? 0), 0),
    saldoDesconhecido: saldos.filter((value) => value === null).length,
  };
}

export interface GastoPorCartao { card: Card; total: number; count: number; fatura: number }
export interface GastosNoCartao {
  month: string;
  total: number;
  count: number;
  /** Todos os gastos lançados no mês (cartão ou não), para mostrar a fatia do cartão. */
  gastosDoMes: number;
  porCartao: GastoPorCartao[];
  categorias: Array<{ name: string; total: number }>;
}

/** Compras feitas no cartão durante o mês, por cartão e por categoria, com a fatura que vence no mesmo mês. */
export function gastosNoCartao(data: Data, month: string): GastosNoCartao {
  const validos = data.entries.filter((entry) => entry.kind === "expense" && entry.status !== "pending_review" && entry.date.startsWith(month));
  const cartoes = activeCards(data);
  const doCartao = validos.filter((entry) => entry.payment === "card" && entry.card_id !== null && cartoes.some((card) => card.id === entry.card_id));
  const porCategoria = new Map<string, number>();
  for (const entry of doCartao) {
    const nome = entry.category.trim() || "Sem categoria";
    porCategoria.set(nome, (porCategoria.get(nome) || 0) + entry.amount_cents);
  }
  const porCartao = cartoes.map((card) => {
    const linhas = doCartao.filter((entry) => entry.card_id === card.id);
    return {
      card, count: linhas.length,
      total: linhas.reduce((sum, entry) => sum + entry.amount_cents, 0),
      fatura: invoice(data, card, cycleForDueMonth(card, month)).remaining,
    };
  }).filter((item) => item.count > 0 || item.fatura > 0).sort((a, b) => b.total - a.total || a.card.name.localeCompare(b.card.name, "pt-BR"));
  return {
    month, count: doCartao.length,
    total: doCartao.reduce((sum, entry) => sum + entry.amount_cents, 0),
    gastosDoMes: validos.reduce((sum, entry) => sum + entry.amount_cents, 0),
    porCartao,
    categorias: [...porCategoria].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR")).slice(0, 5),
  };
}

export interface Comprometido {
  month: string;
  faturas: number;
  /** Parte das faturas do mês que vem de compras parceladas (já está dentro de `faturas` + o que foi pago). */
  faturasParceladas: number;
  contas: number;
  dividas: number;
  total: number;
}

/** O que já está comprometido para um mês: faturas a pagar, contas pendentes e parcelas de dívidas. */
export function comprometidoDoMes(data: Data, dividas: Debt[], month: string): Comprometido {
  const quadro = monthPicture(data, month);
  const parcelas = dividasDoMes(data, dividas, month);
  const faturas = proximasFaturas(data, month, 1)[0];
  return {
    month, faturas: quadro.cardDue, faturasParceladas: faturas.parcelado, contas: quadro.cashDue,
    dividas: parcelas.dividasCents, total: quadro.cardDue + quadro.cashDue + parcelas.dividasCents,
  };
}
