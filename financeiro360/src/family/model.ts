import {
  invoiceMonth,
  installmentAmount,
  addMonths,
  parseMoney,
  validIsoDate,
} from "../logic.ts";
export { parseMoney, validIsoDate };
export type Permission =
  | "entries"
  | "cards"
  | "payments"
  | "documents"
  | "pantry"
  | "shopping";
export const permissions: Record<Permission, string> = {
  entries: "Registrar e editar seus gastos",
  cards: "Cadastrar seus cartões e contas",
  payments: "Informar pagamentos",
  documents: "Anexar comprovantes e faturas",
  pantry: "Atualizar a despensa",
  shopping: "Organizar e concluir compras",
};
export interface Member {
  home_id: string;
  user_id: string;
  display_name: string;
  role: "admin" | "member";
  active: boolean;
  permissions: Record<Permission, boolean>;
  password_change_required: boolean;
}
export interface Home {
  id: string;
  name: string;
  owner_id: string;
  budget_cents: number;
}
export interface RecordBase {
  id: string;
  home_id: string;
  owner_id: string;
  shared: boolean;
  created_at?: string;
}
export interface Account extends RecordBase {
  name: string;
  area: string;
  opening_cents: number | null;
  balance_date: string | null;
  share_balance?: boolean;
  current_balance_cents?: number | null;
}
export interface AccountBalanceCheck {
  id: string;
  home_id: string;
  owner_id: string;
  account_id: string;
  previous_cents: number | null;
  previous_date: string | null;
  balance_cents: number | null;
  balance_date: string | null;
  created_at: string;
}
export interface Card extends RecordBase {
  name: string;
  limit_cents: number | null;
  closing_day: number;
  due_day: number;
  archived_at?: string | null;
  merged_into_id?: string | null;
}
export interface Entry extends RecordBase {
  updated_at?: string | null;
  description: string;
  payee?: string | null;
  amount_cents: number;
  date: string;
  due_date: string | null;
  kind: "expense" | "income" | "card_payment" | "transfer" | "debt_payment" | "card_refund" | "card_credit";
  category: string;
  subcategory?: string | null;
  area: string;
  status: "paid" | "pending" | "pending_review";
  payment: "cash" | "card";
  card_id: string | null;
  account_id: string | null;
  target_account_id: string | null;
  debt_id: string | null;
  debt_installment_number?: number | null;
  installments: number;
  invoice_month: string | null;
  first_invoice_month?: string | null;
  source_ref: string | null;
  recurring_id?: string | null;
  recurring_month?: string | null;
  /** Parcelamento ou saldo rolado de fatura antiga: entra na fatura, mas não é gasto novo do mês. */
  invoice_debt?: boolean;
}
export interface Debt extends RecordBase {
  name: string;
  creditor: string;
  balance_cents: number | null;
  due_date: string | null;
  area: string;
  installment_count?: number | null;
  installment_cents?: number | null;
  first_due_date?: string | null;
}
export interface InvoiceAlignment {
  id: string;
  home_id: string;
  owner_id: string;
  card_id: string;
  invoice_month: string;
  cutoff_on: string;
  total_cents: number;
  note: string;
  active: boolean;
  created_at: string;
}
export interface InvoiceAlignmentException {
  id: string;
  home_id: string;
  owner_id: string;
  alignment_id: string;
  entry_id: string;
  count_after: boolean;
}
export interface CategoryPreset extends RecordBase {
  category: string;
  subcategory: string | null;
}
export interface Goal extends RecordBase {
  name: string;
  target_cents: number;
  saved_cents: number;
  due_date: string | null;
}
export interface Pantry {
  id: string;
  home_id: string;
  name: string;
  unit: string;
  quantity: number;
  minimum: number;
  daily_use: number;
  price_cents: number;
  expires_on: string | null;
  updated_at: string;
}
export interface Shopping {
  id: string;
  home_id: string;
  name: string;
  pantry_id: string | null;
  quantity: number;
  unit: string;
  estimate_cents: number;
  bought: boolean;
}
export interface Document extends RecordBase {
  name: string;
  category: string | null;
  subcategory: string | null;
  path: string;
  entry_id: string | null;
  card_id: string | null;
  mime: string;
  size: number;
}
export interface Audit {
  id: string;
  actor_id: string;
  action: string;
  table_name: string;
  record_id?: string | null;
  created_at: string;
}
export interface Recurring extends RecordBase {
  name: string;
  amount_cents: number;
  category: string;
  area: string;
  day: number;
  start_month: string;
  kind?: "expense" | "income";
}
/** Uma gravação antiga de um lançamento, guardada pelo banco a cada alteração. */
export interface EntryHistory {
  id: string;
  entry_id: string;
  actor_id: string | null;
  action: "UPDATE" | "DELETE";
  before: Partial<Entry>;
  after: Partial<Entry> | null;
  created_at: string;
}
export interface Reminder {
  id: string;
  home_id: string;
  owner_id: string;
  title: string;
  due_on: string | null;
  recurrence: "once" | "weekly" | "monthly" | "yearly";
  kind: "reminder" | "due_date" | "post_it";
  note: string;
  color: "yellow" | "blue" | "pink" | "green";
  completed: boolean;
  created_at?: string;
}
export interface Data {
  home: Home;
  members: Member[];
  accounts: Account[];
  account_balance_checks: AccountBalanceCheck[];
  cards: Card[];
  invoice_alignments: InvoiceAlignment[];
  invoice_alignment_exceptions: InvoiceAlignmentException[];
  category_presets: CategoryPreset[];
  entries: Entry[];
  debts: Debt[];
  goals: Goal[];
  pantry: Pantry[];
  shopping: Shopping[];
  documents: Document[];
  audit: Audit[];
  recurring: Recurring[];
  reminders: Reminder[];
}
export function entryVisibleTo(
  entry: Entry,
  viewerId: string,
  viewerRole: Member["role"],
  members: Member[],
) {
  return entry.owner_id === viewerId || entry.shared ||
    (viewerRole === "admin" && members.some((member) => member.user_id === entry.owner_id && member.role === "admin"));
}
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const brl = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function forecast(p: Pantry, date = today()) {
  const elapsed = Math.max(
    0,
    Math.floor(
      (Date.parse(date + "T12:00:00Z") - Date.parse(p.updated_at)) / 86400000,
    ),
  );
  const stock = Math.max(0, p.quantity - elapsed * p.daily_use);
  return {
    stock,
    days: p.daily_use > 0 ? Math.floor(stock / p.daily_use) : null,
  };
}
export function recommendations(
  items: Pantry[],
  existing: Shopping[],
  days = 14,
  date = today(),
) {
  return items
    .filter((p) => !existing.some((s) => !s.bought && s.pantry_id === p.id))
    .map((p) => {
      const f = forecast(p, date);
      const target = Math.max(p.minimum, p.daily_use * days);
      return {
        p,
        quantity: Math.ceil(Math.max(0, target - f.stock) * 100) / 100,
      };
    })
    .filter((x) => x.quantity > 0);
}
export function installments(e: Entry, c: Card, month: string) {
  return invoiceInstallments([e], c, month)[0]?.amount_cents || 0;
}

export interface InvoiceInstallment {
  entry: Entry;
  number: number;
  total: number;
  amount_cents: number;
}

export function invoiceInstallments(entries: Entry[], c: Card, month: string) {
  const lines: InvoiceInstallment[] = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return lines;
  for (const e of entries) {
    if (
      e.kind !== "expense" ||
      e.payment !== "card" ||
      e.card_id !== c.id ||
      e.status === "pending_review" ||
      !validIsoDate(e.date) ||
      !Number.isInteger(e.installments) ||
      e.installments < 1
    )
      continue;
    const first = e.first_invoice_month || invoiceMonth(e.date, c.closing_day);
    for (let i = 0; i < e.installments; i++)
      if (addMonths(first, i) === month)
        lines.push({
          entry: e,
          number: i + 1,
          total: e.installments,
          amount_cents: installmentAmount(e.amount_cents, e.installments, i),
        });
  }
  return lines;
}
// ---------------------------------------------------------------------------
// Faturas pela DATA DE VENCIMENTO
//
// Internamente cada fatura é identificada pelo "ciclo" = mês (AAAA-MM) em que
// ela FECHA (campos first_invoice_month e invoice_month no banco). Quem usa o
// app pensa na fatura pelo mês em que ela VENCE. Para cartões que vencem no
// mês seguinte ao fechamento (ex.: BV e Americanas: fecha dia 26, vence dia 01)
// os dois meses são diferentes. Toda tela deve mostrar a fatura pelo vencimento
// usando as funções abaixo; nunca exibir o ciclo cru como "mês da fatura".
// ---------------------------------------------------------------------------
type CardDays = Pick<Card, "closing_day" | "due_day">;
const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dueInNextMonth = (card: CardDays) => card.due_day <= card.closing_day;
function dayOf(month: string, day: number) {
  const [year, index] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}
const br = (iso: string) => iso.split("-").reverse().join("/");
/** Mês em que vence a fatura do ciclo informado. */
export function cycleDueMonth(card: CardDays, cycle: string) {
  return dueInNextMonth(card) ? addMonths(cycle, 1) : cycle;
}
/** Ciclo (mês de fechamento) da fatura que vence no mês informado. */
export function cycleForDueMonth(card: CardDays, dueMonth: string) {
  return dueInNextMonth(card) ? addMonths(dueMonth, -1) : dueMonth;
}
export function cycleDueDate(card: CardDays, cycle: string) {
  return dayOf(cycleDueMonth(card, cycle), card.due_day);
}
export function cycleClosingDate(card: CardDays, cycle: string) {
  return dayOf(cycle, card.closing_day);
}
export function monthName(month: string) {
  const [year, index] = month.split("-").map(Number);
  return `${MONTH_NAMES[index - 1]}/${year}`;
}
/** Ex.: "Fatura de dezembro/2026". */
export function invoiceTitle(card: CardDays, cycle: string) {
  return `Fatura de ${monthName(cycleDueMonth(card, cycle))}`;
}
/** Ex.: "vence 01/12/2026 · fecha 26/11". */
export function invoiceDates(card: CardDays, cycle: string) {
  return `vence ${br(cycleDueDate(card, cycle))} · fecha ${br(cycleClosingDate(card, cycle)).slice(0, 5)}`;
}
/** Ciclo em que cai uma compra feita na data informada (sem ajuste manual). */
export function purchaseCycle(card: CardDays, date: string) {
  return invoiceMonth(date, card.closing_day);
}
/** Ciclos vizinhos para escolher a fatura num formulário. */
export function cycleChoices(center: string, before = 2, after = 3) {
  return Array.from({ length: before + after + 1 }, (_, index) => addMonths(center, index - before));
}
/**
 * Lançamentos parecidos já cadastrados: mesmo tipo, mesmo valor, mesma data e
 * mesmo cartão/conta. Serve para avisar antes de salvar uma duplicata.
 */
export function similarEntries(entries: Entry[], candidate: Pick<Entry, "id" | "kind" | "amount_cents" | "date" | "card_id" | "payment">) {
  return entries.filter((item) => item.id !== candidate.id && item.kind === candidate.kind &&
    item.amount_cents === candidate.amount_cents && item.date === candidate.date &&
    (candidate.payment === "card" ? item.card_id === candidate.card_id : item.payment === candidate.payment));
}

/**
 * Compras no cartão cuja fatura gravada é diferente da fatura pela data da compra.
 * São candidatas a conferência: podem estar certas (o banco cobrou depois) ou ter
 * sido lançadas na fatura errada. Quem decide é a pessoa, na tela "Conferir".
 */
export function invoiceMismatches(data: Pick<Data, "entries" | "cards">) {
  return data.entries.flatMap((entry) => {
    if (entry.kind !== "expense" || entry.payment !== "card" || !entry.first_invoice_month) return [];
    const card = data.cards.find((item) => item.id === entry.card_id);
    if (!card || card.archived_at) return [];
    const byDate = purchaseCycle(card, entry.date);
    return entry.first_invoice_month === byDate ? [] : [{ entry, card, current: entry.first_invoice_month, byDate }];
  }).sort((a, b) => a.card.name.localeCompare(b.card.name) || a.entry.date.localeCompare(b.entry.date));
}
/**
 * Quanto o lançamento pesa nos gastos: compra soma, estorno devolve, e dívida
 * antiga de fatura não conta (já foi gasto quando a compra original aconteceu).
 */
export function spendValue(entry: Pick<Entry, "kind" | "amount_cents" | "invoice_debt">) {
  if (entry.kind === "card_refund") return -entry.amount_cents;
  return entry.kind === "expense" && !entry.invoice_debt ? entry.amount_cents : 0;
}
export const sumSpending = (entries: Entry[]) => entries.reduce((sum, entry) => sum + spendValue(entry), 0);
/** Estornos e sobras de outra fatura que abatem desta. */
export function invoiceReturns(entries: Entry[], card: Card, month: string) {
  return entries.filter((entry) => (entry.kind === "card_refund" || entry.kind === "card_credit") &&
    entry.card_id === card.id && entry.invoice_month === month && entry.status !== "pending_review");
}
/** Marca que liga a sobra levada à fatura de origem. */
export const creditRef = (cardId: string, month: string) => `credito:${cardId}:${month}`;
export function invoice(data: Data, c: Card, month: string) {
  const lines = invoiceInstallments(data.entries, c, month);
  const listed = lines.reduce(
    (sum, line) => sum + line.amount_cents,
    0,
  );
  const alignment = data.invoice_alignments?.find((item) => item.card_id === c.id && item.invoice_month === month && item.active);
  const exceptions = new Map(data.invoice_alignment_exceptions?.filter((item) => item.alignment_id === alignment?.id).map((item) => [item.entry_id, item.count_after]) || []);
  const added = alignment ? lines.filter((line) => exceptions.get(line.entry.id) ?? line.entry.date > alignment.cutoff_on)
    .reduce((sum, line) => sum + line.amount_cents, 0) : 0;
  const included = alignment ? lines.filter((line) => !(exceptions.get(line.entry.id) ?? line.entry.date > alignment.cutoff_on))
    .reduce((sum, line) => sum + line.amount_cents, 0) : 0;
  // Fatura alinhada: o valor do banco já inclui os abatimentos feitos até a data do alinhamento.
  const returns = invoiceReturns(data.entries, c, month).filter((entry) => !alignment || entry.date > alignment.cutoff_on)
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const net = (alignment ? alignment.total_cents + added : listed) - returns;
  const total = Math.max(0, net);
  const paid = data.entries
    .filter(
      (e) =>
        e.kind === "card_payment" &&
        e.card_id === c.id &&
        e.invoice_month === month &&
        e.status === "paid",
    )
    .reduce((s, e) => s + e.amount_cents, 0);
  const movedOut = data.entries.filter((entry) => entry.kind === "card_credit" && entry.card_id === c.id &&
    entry.status !== "pending_review" && !!entry.source_ref?.startsWith("credito:") && entry.source_ref.endsWith(`:${month}`))
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  return { total, paid, remaining: Math.max(0, total - paid), listed, added, included, returns,
    untracked: alignment ? alignment.total_cents - included : 0, alignment,
    overpaid: Math.max(0, paid - net - movedOut) };
}
export function balance(data: Data, a: Account) {
  if ("current_balance_cents" in a) return a.current_balance_cents ?? null;
  if (a.opening_cents === null || !a.balance_date) return null;
  return data.entries
    .filter((e) => e.status === "paid" && e.date > a.balance_date!)
    .reduce((s, e) => {
      if (e.kind === "transfer")
        return (
          s +
          (e.target_account_id === a.id ? e.amount_cents : 0) -
          (e.account_id === a.id ? e.amount_cents : 0)
        );
      if (e.account_id !== a.id || e.payment === "card") return s;
      return s + (e.kind === "income" ? e.amount_cents : -e.amount_cents);
    }, a.opening_cents);
}
export function metrics(data: Data, month: string, date = today()) {
  const valid = data.entries.filter((e) => e.status !== "pending_review");
  const current = valid.filter((e) => e.date.startsWith(month));
  const expenses = current.filter((e) => spendValue(e) !== 0);
  const spend = sumSpending(expenses);
  const income = current
    .filter((e) => e.kind === "income" && e.status === "paid")
    .reduce((s, e) => s + e.amount_cents, 0);
  const home = sumSpending(expenses.filter((e) => e.area === "household"));
  const categories = new Map<string, number>();
  expenses.forEach((e) =>
    categories.set(
      e.category,
      (categories.get(e.category) || 0) + spendValue(e),
    ),
  );
  return {
    spend,
    income,
    home,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
    // Mesma regra do Ajudante: só contas a pagar (fora do cartão) contam como vencidas,
    // e a conta sem vencimento usa a própria data.
    overdue: valid.filter(isOverdueBill(date)),
    pending: data.entries.filter((e) => e.status === "pending_review"),
    cash: current
      .filter(
        (e) =>
          e.status === "paid" && e.payment === "cash" && e.kind !== "transfer",
      )
      .reduce(
        (s, e) => s + (e.kind === "income" ? e.amount_cents : -e.amount_cents),
        0,
      ),
  };
}
export function financialOverview(data: Data, month: string) {
  const current = data.entries.filter(
    (e) => e.date.startsWith(month) && e.status !== "pending_review",
  );
  const expenses = current.filter((e) => spendValue(e) !== 0);
  const sum = (rows: Entry[]) =>
    rows.reduce((total, e) => total + e.amount_cents, 0);
  const byArea = (area: string) =>
    sumSpending(expenses.filter((e) => e.area === area));
  const payments = current.filter(
    (e) => e.kind === "card_payment" || e.kind === "debt_payment",
  );
  const transfers = current.filter((e) => e.kind === "transfer");
  const investments = transfers.filter((e) =>
    /investimento|renan/i.test(e.category),
  );
  const internalTransfers = transfers.filter((e) =>
    /transferência interna|estorno de transferência/i.test(e.category),
  );
  const unresolvedRows = data.entries.filter(
    (e) =>
      e.date.startsWith(month) &&
      (e.status === "pending_review" || /revisar|confirmar/i.test(e.category)),
  );
  const income = sum(current.filter((e) => e.kind === "income" && e.status === "paid"));
  const spend = sumSpending(expenses);
  const knownBalances = data.accounts
    .map((account) => ({ account, value: balance(data, account) }))
    .filter(
      (
        item,
      ): item is { account: Account; value: number } => item.value !== null,
    );
  return {
    personal: byArea("personal"),
    household: byArea("household"),
    business: byArea("business"),
    payments: sum(payments),
    transfers: sum(transfers),
    internalTransfers: sum(internalTransfers),
    investments: sum(investments),
    unresolved: sum(unresolvedRows),
    unresolvedCount: unresolvedRows.length,
    income,
    spend,
    result: income - spend,
    knownBalance: knownBalances.reduce((total, item) => total + item.value, 0),
    knownAccountCount: knownBalances.length,
  };
}

/** Contas a pagar fora do cartão com vencimento (ou data, se não tiver) antes de `date`. */
export function isOverdueBill(date: string) {
  return (e: Entry) => e.kind === "expense" && e.payment === "cash" &&
    e.status === "pending" && (e.due_date || e.date) < date;
}

/** Cartões em uso: arquivados ou unidos a outro não entram em totais. */
export function activeCards(data: Pick<Data, "cards">) {
  return data.cards.filter((card) => !card.archived_at);
}

/**
 * Compra no cartão não fica "a pagar" sozinha: quem se paga é a fatura.
 * Só "Em revisão" é mantido, porque tira o lançamento dos totais até confirmar.
 */
export function normalizeCardStatus<T extends Pick<Entry, "kind" | "payment" | "status">>(entry: T): T {
  if (entry.kind === "expense" && entry.payment === "card" && entry.status === "pending")
    return { ...entry, status: "paid" };
  return entry;
}

/**
 * Saldo conhecido que ficou negativo depois de um pagamento ou gasto.
 * Serve de aviso: quase sempre é conta errada no lançamento ou saldo desatualizado.
 */
export function negativeBalance(data: Data, accountId: string | null | undefined) {
  const account = accountId ? data.accounts.find((item) => item.id === accountId) : undefined;
  if (!account) return null;
  const value = balance(data, account);
  return value !== null && value < 0 ? { account, value } : null;
}

/**
 * A despesa fixa já virou lançamento neste mês? O banco grava recurring_id e
 * recurring_month; source_ref "recurring:…" só existe em registros antigos da demonstração.
 */
export function recurringLaunched(entries: Entry[], recurringId: string, month: string) {
  return entries.some((entry) => (entry.recurring_id === recurringId && entry.recurring_month === month) ||
    entry.source_ref === `recurring:${recurringId}:${month}`);
}

export function monthPicture(data: Data, month: string) {
  const visible = data.entries.filter((e) => e.status !== "pending_review");
  const purchased = sumSpending(visible.filter((e) => e.date.startsWith(month)));
  const cashDue = visible
    .filter((e) => e.kind === "expense" && e.payment === "cash" &&
      e.status === "pending" && (e.due_date || e.date).startsWith(month))
    .reduce((sum, e) => sum + e.amount_cents, 0);
  const cardDue = activeCards(data).reduce((sum, card) => {
    return sum + invoice(data, card, cycleForDueMonth(card, month)).remaining;
  }, 0);
  const cashOut = visible
    .filter((e) => e.status === "paid" && e.payment === "cash" &&
      e.date.startsWith(month) &&
      (e.kind === "expense" || e.kind === "card_payment" || e.kind === "debt_payment"))
    .reduce((sum, e) => sum + e.amount_cents, 0);
  return { purchased, due: cashDue + cardDue, cashDue, cardDue, cashOut };
}

export function validateEntry(e: Entry) {
  if (
    !e.description.trim() ||
    e.description.length > 160 ||
    !e.category.trim() ||
    e.category.length > 80 ||
    (e.subcategory != null && e.subcategory.length > 80) ||
    (e.payee != null && e.payee.length > 160) ||
    !Number.isSafeInteger(e.amount_cents) ||
    e.amount_cents <= 0 ||
    !validIsoDate(e.date) ||
    (e.due_date && !validIsoDate(e.due_date)) ||
    !Number.isInteger(e.installments) ||
    e.installments < 1 ||
    e.installments > 48
  )
    throw Error("Confira descrição, valor, data e parcelas.");
  if (e.kind === "card_refund" || e.kind === "card_credit") {
    if (!e.card_id || !e.invoice_month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.invoice_month))
      throw Error("Selecione o cartão e a fatura em que o valor entra.");
    if (e.payment !== "card" || e.account_id || e.installments !== 1 || e.status === "pending")
      throw Error("Estorno ou crédito de fatura não usa conta, parcelas nem fica a pagar.");
  }
  if (e.invoice_debt && (e.kind !== "expense" || e.payment !== "card"))
    throw Error("Só compra no cartão pode ser marcada como dívida antiga de fatura.");
  if (e.payment === "card" && (!["expense", "card_refund", "card_credit"].includes(e.kind) || !e.card_id))
    throw Error("Compra no cartão exige um cartão cadastrado.");
  if (e.first_invoice_month &&
      (!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.first_invoice_month) ||
        e.first_invoice_month < e.date.slice(0, 7)))
    throw Error("A primeira fatura deve ser no mês da compra ou depois.");
  if (
    e.kind === "card_payment" &&
    (!e.card_id ||
      !e.invoice_month ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.invoice_month))
  )
    throw Error("Selecione o cartão e o mês da fatura.");
  if (
    e.kind === "transfer" &&
    (!e.account_id ||
      !e.target_account_id ||
      e.account_id === e.target_account_id)
  )
    throw Error("Transferência exige duas contas diferentes.");
  if (e.kind === "debt_payment" && !e.debt_id)
    throw Error("Selecione a dívida.");
  if (e.debt_installment_number != null &&
    (e.kind !== "debt_payment" || !Number.isInteger(e.debt_installment_number) || e.debt_installment_number < 1 || e.debt_installment_number > 360))
    throw Error("Selecione uma parcela válida deste empréstimo.");
  return e;
}
