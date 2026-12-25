// Ajudante de vencimentos — regras fixas, sem inteligência artificial.
//
// Responde quatro perguntas com os dados que a pessoa já pode ver:
//   1. O que vence (ou já venceu) e quanto falta pagar?
//   2. Quanto dinheiro conhecido existe nas contas?
//   3. De qual conta sai cada pagamento, na ordem certa?
//   4. Quanto falta para fechar o mês?
//
// Ordem de prioridade (sempre explicada na tela):
//   a) fatura de cartão vencida  (atraso no cartão costuma ser a dívida mais cara)
//   b) conta a pagar vencida
//   c) o que vence primeiro
//   d) no mesmo dia: cartão, boleto, parcela de dívida e despesa fixa prevista
//
// Escolha da conta: a conta que paga tudo sozinha e sobra menos (evita espalhar
// pequenos saldos); se nenhuma paga sozinha, usa as maiores primeiro.
// Nenhuma taxa de juros é inventada: o app não conhece os contratos.
import {
  addMonths,
} from "../logic.ts";
import {
  balance,
  cycleChoices,
  cycleDueDate,
  invoice,
  invoiceDates,
  invoiceTitle,
  purchaseCycle,
  recurringLaunched,
  type Account,
  type Card,
  type Data,
  type Entry,
} from "./model.ts";
import { parcelasEmAberto } from "./acompanhamento.ts";

export type ObligationKind = "card" | "bill" | "debt" | "fixed";
export interface Obligation {
  key: string;
  kind: ObligationKind;
  title: string;
  detail: string;
  due: string;
  days: number;
  amount_cents: number;
  overdue: boolean;
  card_id?: string;
  cycle?: string;
  entry_id?: string;
  debt_id?: string;
  recurring_id?: string;
}
/** Dinheiro que ainda vai entrar. Nunca é usado para dizer que uma conta está coberta. */
export interface ExpectedIncome {
  key: string;
  title: string;
  due: string;
  days: number;
  amount_cents: number;
  late: boolean;
  entry_id?: string;
  recurring_id?: string;
}
export interface Source { account: Account; cents: number }
export interface Allocation { obligation: Obligation; sources: Source[]; covered: number; missing: number }
export interface AccountMoney { account: Account; cents: number; reserved: number; free: number }
export interface Simulation { account_id: string; cents: number }
export interface AssistantPlan {
  date: string;
  horizon: string;
  obligations: Obligation[];
  stale: Obligation[];
  /** Despesas fixas cujo dia passou sem lançamento: fora dos totais até a pessoa confirmar. */
  unconfirmed: Obligation[];
  /** Receitas previstas até o fim do período, inclusive as que passaram do dia sem confirmação. */
  expected: ExpectedIncome[];
  expectedTotal: number;
  allocations: Allocation[];
  accounts: AccountMoney[];
  unknownAccounts: Account[];
  available: number;
  totalDue: number;
  covered: number;
  missing: number;
  month: { due: number; paid: number; remaining: number; missing: number; end: string };
  tips: Tip[];
}
export interface Tip { tone: "danger" | "warning" | "info" | "good"; text: string }

const DAY = 86400000;
const STALE_DAYS = 45;
const kindOrder: Record<ObligationKind, number> = { card: 0, bill: 1, debt: 2, fixed: 3 };
const br = (iso: string) => iso.split("-").reverse().join("/");
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / DAY);
const addDays = (iso: string, days: number) =>
  new Date(Date.parse(iso + "T12:00:00Z") + days * DAY).toISOString().slice(0, 10);
const endOfMonth = (iso: string) => {
  const [year, month] = iso.split("-").map(Number);
  return `${iso.slice(0, 7)}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
};
const recurrenceDay = (month: string, day: number) => {
  const [year, index] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
};

/** Ordena: vencidas primeiro (cartão antes), depois por data, depois cartão → boleto → fixa. */
export function compareObligations(a: Obligation, b: Obligation) {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
  if (a.overdue && a.kind !== b.kind) return kindOrder[a.kind] - kindOrder[b.kind];
  return a.due.localeCompare(b.due) || kindOrder[a.kind] - kindOrder[b.kind] || b.amount_cents - a.amount_cents;
}

function cardObligations(data: Data, card: Card, date: string): Obligation[] {
  const current = purchaseCycle(card, date);
  // Volta até a primeira fatura com compra ou ajuste: fatura antiga sem pagamento não pode sumir da lista.
  const oldest = [
    ...data.entries.filter((entry) => entry.card_id === card.id && entry.kind === "expense" && entry.payment === "card")
      .map((entry) => entry.first_invoice_month || purchaseCycle(card, entry.date)),
    ...data.invoice_alignments.filter((item) => item.card_id === card.id && item.active).map((item) => item.invoice_month),
  ].reduce((first, cycle) => cycle < first ? cycle : first, current);
  const [y, m] = current.split("-").map(Number), [oy, om] = oldest.split("-").map(Number);
  return cycleChoices(current, Math.max(4, (y - oy) * 12 + m - om), 1).map((cycle) => {
    const due = cycleDueDate(card, cycle);
    const remaining = invoice(data, card, cycle).remaining;
    return {
      key: `card:${card.id}:${cycle}`, kind: "card" as const,
      title: `${card.name} · ${invoiceTitle(card, cycle)}`,
      detail: invoiceDates(card, cycle), due, days: daysBetween(date, due),
      amount_cents: remaining, overdue: due < date, card_id: card.id, cycle,
    };
  }).filter((item) => item.amount_cents > 0);
}

function billObligations(entries: Entry[], date: string): Obligation[] {
  return entries.filter((entry) => entry.kind === "expense" && entry.payment === "cash" && entry.status === "pending")
    .map((entry) => {
      const due = entry.due_date || entry.date;
      return {
        key: `bill:${entry.id}`, kind: "bill" as const, title: entry.description,
        detail: `${entry.category} · vence ${br(due)}`, due, days: daysBetween(date, due),
        amount_cents: entry.amount_cents, overdue: due < date, entry_id: entry.id,
      };
    });
}

function debtObligations(data: Data, date: string): Obligation[] {
  return parcelasEmAberto(data, data.debts).map((item) => ({
    key: `debt:${item.debt.id}:${item.number ?? "unica"}`, kind: "debt" as const, title: item.debt.name,
    detail: `${item.number ? `Parcela ${item.number} de ${item.total}` : "Dívida"} · vence ${br(item.date)}`,
    due: item.date, days: daysBetween(date, item.date), amount_cents: item.cents, overdue: item.date < date, debt_id: item.debt.id,
  }));
}

/** Despesas fixas ainda sem lançamento, do mês anterior ao próximo. */
function fixedObligations(data: Data, date: string): Obligation[] {
  const current = date.slice(0, 7);
  return data.recurring.flatMap((item) => [addMonths(current, -1), current, addMonths(current, 1)]
    .filter((month) => item.kind !== "income" && item.start_month <= month && !recurringLaunched(data.entries, item.id, month))
    .map((month) => {
      const due = recurrenceDay(month, item.day);
      return {
        key: `fixed:${item.id}:${month}`, kind: "fixed" as const, title: item.name,
        detail: `Despesa fixa · vence ${br(due)}`, due, days: daysBetween(date, due),
        amount_cents: item.amount_cents, overdue: due < date, recurring_id: item.id,
      };
    }));
}

/** Receitas a receber: as lançadas como "a receber" e as fixas ainda sem lançamento. */
export function expectedIncome(data: Pick<Data, "entries" | "recurring">, date: string, horizon: string): ExpectedIncome[] {
  const current = date.slice(0, 7);
  const launched = data.entries.filter((entry) => entry.kind === "income" && entry.status === "pending").map((entry) => ({
    key: `income:${entry.id}`, title: entry.description, due: entry.due_date || entry.date, amount_cents: entry.amount_cents, entry_id: entry.id }));
  const planned = data.recurring.filter((item) => item.kind === "income").flatMap((item) =>
    [addMonths(current, -1), current, addMonths(current, 1)]
      .filter((month) => item.start_month <= month && !recurringLaunched(data.entries, item.id, month))
      .map((month) => ({ key: `income-fixed:${item.id}:${month}`, title: item.name, due: recurrenceDay(month, item.day),
        amount_cents: item.amount_cents, recurring_id: item.id })));
  return [...launched, ...planned].filter((item) => item.due <= horizon)
    .map((item) => ({ ...item, days: daysBetween(date, item.due), late: item.due < date }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title, "pt-BR"));
}

/** Distribui o dinheiro conhecido pelas obrigações, na ordem de prioridade. */
export function allocate(obligations: Obligation[], money: { account: Account; cents: number }[]) {
  const left = new Map(money.map((item) => [item.account.id, Math.max(0, item.cents)]));
  const byId = new Map(money.map((item) => [item.account.id, item.account]));
  return obligations.map((obligation): Allocation => {
    let need = obligation.amount_cents;
    const sources: Source[] = [];
    const fits = [...left].filter(([, cents]) => cents >= need).sort((a, b) => a[1] - b[1]);
    const order = fits.length ? [fits[0]] : [...left].filter(([, cents]) => cents > 0).sort((a, b) => b[1] - a[1]);
    for (const [id, cents] of order) {
      if (need <= 0) break;
      const take = Math.min(cents, need);
      if (take <= 0) continue;
      sources.push({ account: byId.get(id)!, cents: take });
      left.set(id, cents - take);
      need -= take;
    }
    return { obligation, sources, covered: obligation.amount_cents - need, missing: need };
  });
}

export function assistantPlan(data: Data, date: string, options: { horizonDays?: number; simulation?: Simulation | null } = {}): AssistantPlan {
  const horizon = addDays(date, options.horizonDays ?? 35);
  const monthEnd = endOfMonth(date);
  const staleLimit = addDays(date, -STALE_DAYS);
  const visible = data.entries.filter((entry) => entry.status !== "pending_review");
  const fixed = fixedObligations(data, date);
  const unconfirmed = fixed.filter((item) => item.overdue).sort(compareObligations);
  const all = [
    ...data.cards.filter((card) => !card.archived_at).flatMap((card) => cardObligations({ ...data, entries: visible }, card, date)),
    ...billObligations(visible, date),
    ...debtObligations({ ...data, entries: visible }, date),
    ...fixed.filter((item) => !item.overdue),
  ];
  // Muito antigas e sem pagamento registrado: provavelmente pagas fora do app. Pedem confirmação.
  const stale = all.filter((item) => item.overdue && item.due < staleLimit).sort(compareObligations);
  const obligations = all.filter((item) => !(item.overdue && item.due < staleLimit) && item.due <= horizon).sort(compareObligations);

  const known = data.accounts.map((account) => ({ account, cents: balance(data, account) }));
  const unknownAccounts = known.filter((item) => item.cents === null).map((item) => item.account);
  const money = known.filter((item): item is { account: Account; cents: number } => item.cents !== null)
    .map((item) => ({ ...item, cents: item.cents + (options.simulation?.account_id === item.account.id ? options.simulation.cents : 0) }));
  const allocations = allocate(obligations, money);
  const reserved = new Map<string, number>();
  allocations.forEach((item) => item.sources.forEach((source) =>
    reserved.set(source.account.id, (reserved.get(source.account.id) || 0) + source.cents)));
  const accounts = money.map((item) => ({ ...item, reserved: reserved.get(item.account.id) || 0,
    free: Math.max(0, item.cents) - (reserved.get(item.account.id) || 0) }))
    .sort((a, b) => b.cents - a.cents);
  const available = accounts.reduce((sum, item) => sum + Math.max(0, item.cents), 0);
  const totalDue = obligations.reduce((sum, item) => sum + item.amount_cents, 0);
  const covered = allocations.reduce((sum, item) => sum + item.covered, 0);
  const monthAllocations = allocations.filter((item) => item.obligation.due <= monthEnd);
  const monthStart = date.slice(0, 7);
  const paid = visible.filter((entry) => entry.status === "paid" && entry.date.startsWith(monthStart) &&
    (entry.kind === "card_payment" || entry.kind === "debt_payment" ||
      (entry.kind === "expense" && entry.payment === "cash" && !!entry.due_date && entry.due_date.startsWith(monthStart))))
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const month = {
    due: monthAllocations.reduce((sum, item) => sum + item.obligation.amount_cents, 0),
    paid,
    remaining: monthAllocations.reduce((sum, item) => sum + item.obligation.amount_cents, 0),
    missing: monthAllocations.reduce((sum, item) => sum + item.missing, 0),
    end: monthEnd,
  };
  const expected = expectedIncome({ ...data, entries: visible }, date, horizon);
  const expectedTotal = expected.filter((item) => !item.late).reduce((sum, item) => sum + item.amount_cents, 0);
  const plan: AssistantPlan = { date, horizon, obligations, stale, unconfirmed, expected, expectedTotal, allocations, accounts, unknownAccounts,
    available, totalDue, covered, missing: totalDue - covered, month, tips: [] };
  plan.tips = assistantTips(plan);
  return plan;
}

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function assistantTips(plan: AssistantPlan): Tip[] {
  const tips: Tip[] = [];
  const lateCards = plan.obligations.filter((item) => item.overdue && item.kind === "card");
  const lateBills = plan.obligations.filter((item) => item.overdue && item.kind !== "card");
  if (lateCards.length)
    tips.push({ tone: "danger", text: `${lateCards.length === 1 ? "Uma fatura de cartão está vencida" : `${lateCards.length} faturas de cartão estão vencidas`} (${money(lateCards.reduce((s, i) => s + i.amount_cents, 0))}). Cartão atrasado costuma cobrar juros e multa altos: pague primeiro. Se ela já foi paga, toque em “Já paguei”.` });
  if (lateBills.length)
    tips.push({ tone: "warning", text: `${lateBills.length} conta(s) ou parcela(s) passaram do vencimento. Confira se já foram pagas e registre o pagamento para o plano ficar certo.` });
  const soon = plan.obligations.find((item) => !item.overdue && item.days <= 3);
  if (soon)
    tips.push({ tone: "warning", text: `${soon.title} vence ${soon.days === 0 ? "hoje" : soon.days === 1 ? "amanhã" : `em ${soon.days} dias`} (${money(soon.amount_cents)}).` });
  if (plan.missing > 0) {
    const first = plan.allocations.find((item) => item.missing > 0);
    tips.push({ tone: "danger", text: `Faltam ${money(plan.missing)} para cobrir tudo até ${br(plan.horizon)}. O primeiro aperto é ${first ? `${first.obligation.title}, em ${br(first.obligation.due)}` : "logo"}. Se não der para pagar tudo, siga a ordem da lista: evite pagar só parte de uma fatura, porque o resto vira rotativo.` });
    if (plan.expectedTotal > 0)
      tips.push({ tone: "info", text: `Há ${money(plan.expectedTotal)} previstos para entrar até ${br(plan.horizon)}. ${plan.expectedTotal >= plan.missing ? "Se entrarem, cobrem o que falta" : `Mesmo assim faltariam ${money(plan.missing - plan.expectedTotal)}`}. Confira se chegam antes de cada vencimento.` });
  } else if (plan.totalDue > 0)
    tips.push({ tone: "good", text: `O dinheiro conhecido cobre tudo até ${br(plan.horizon)}. Deixe reservado o valor indicado em cada conta.` });
  const free = plan.accounts.reduce((sum, item) => sum + Math.max(0, item.free), 0);
  if (plan.missing <= 0 && free > 0)
    tips.push({ tone: "info", text: `Depois das reservas sobram ${money(free)}. Pode virar meta ou caixinha — ou adiantar a próxima fatura.` });
  if (plan.unknownAccounts.length)
    tips.push({ tone: "info", text: `${plan.unknownAccounts.length} conta(s) sem saldo informado não entram na conta. Confira o saldo em “Contas e dívidas” para o plano ficar mais preciso.` });
  if (plan.unconfirmed.length)
    tips.push({ tone: "warning", text: `${plan.unconfirmed.length} despesa(s) fixa(s) passaram do dia sem nenhum registro (${money(plan.unconfirmed.reduce((sum, item) => sum + item.amount_cents, 0))}). Diga abaixo se já foram pagas.` });
  const lateIncome = plan.expected.filter((item) => item.late);
  if (lateIncome.length)
    tips.push({ tone: "info", text: `${lateIncome.length} receita(s) prevista(s) passaram do dia sem confirmação (${money(lateIncome.reduce((sum, item) => sum + item.amount_cents, 0))}). Diga abaixo se o dinheiro entrou.` });
  if (plan.stale.length)
    tips.push({ tone: "info", text: `${plan.stale.length} fatura(s) ou conta(s) antiga(s) estão sem pagamento registrado. Confirme abaixo para elas pararem de aparecer.` });
  return tips;
}
