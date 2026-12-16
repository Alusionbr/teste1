import { balance, type Account, type Data, type Debt, type Entry } from "./model.ts";

export type AccountViewer = { id: string; admin: boolean };

export function canViewAccountStatement(account: Account, viewer: AccountViewer) {
  return Boolean(viewer.id) && (account.owner_id === viewer.id || viewer.admin);
}

export function accountCashDelta(entry: Entry, accountId: string): number {
  if (entry.status !== "paid") return 0;
  if (entry.kind === "transfer") {
    return (entry.target_account_id === accountId ? entry.amount_cents : 0)
      - (entry.account_id === accountId ? entry.amount_cents : 0);
  }
  if (entry.payment === "card" || entry.account_id !== accountId) return 0;
  return entry.kind === "income" ? entry.amount_cents : -entry.amount_cents;
}

export function accountStatement(data: Data, account: Account, viewer: AccountViewer, start: string, end: string) {
  if (!canViewAccountStatement(account, viewer)) return null;
  const movements = data.entries
    .filter((entry) => entry.home_id === account.home_id && (viewer.admin || entry.owner_id === viewer.id))
    .map((entry) => ({ entry, delta: accountCashDelta(entry, account.id) }))
    .filter(({ delta }) => delta !== 0 && Number.isSafeInteger(delta))
    .sort((a, b) => a.entry.date.localeCompare(b.entry.date)
      || (a.entry.created_at ?? "").localeCompare(b.entry.created_at ?? "")
      || a.entry.id.localeCompare(b.entry.id));
  let running = account.opening_cents !== null && account.balance_date ? account.opening_cents : null;
  const rows = movements.map(({ entry, delta }) => {
    const inBase = !!account.balance_date && entry.date <= account.balance_date;
    if (running !== null && !inBase) running += delta;
    return { entry, delta, inBase, after: inBase ? null : running };
  }).filter(({ entry }) => start <= entry.date && entry.date <= end).reverse();
  return {
    rows,
    lastVisibleMovementDate: movements.at(-1)?.entry.date ?? null,
    incoming: rows.reduce((n, line) => n + Math.max(0, line.delta), 0),
    outgoing: rows.reduce((n, line) => n + Math.max(0, -line.delta), 0),
    current: balance(data, account),
  };
}

export function debtRemaining(debt: Debt, entries: Entry[]) {
  if (debt.balance_cents === null) return null;
  const paid = entries.filter((e) => e.home_id === debt.home_id && e.debt_id === debt.id && e.kind === "debt_payment" && e.status === "paid")
    .reduce((total, e) => total + e.amount_cents, 0);
  return Math.max(0, debt.balance_cents - paid);
}
