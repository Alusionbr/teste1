import assert from "node:assert/strict";
import test from "node:test";
import { allocate, assistantPlan, compareObligations, type Obligation } from "./assistant.ts";
import type { Account, Data, Entry } from "./model.ts";

const base = { home_id: "h", owner_id: "u", shared: true };
const account = (id: string, cents: number): Account =>
  ({ ...base, id, name: id, area: "household", opening_cents: cents, balance_date: "2026-12-01" });
const purchase = (id: string, card_id: string, date: string, amount_cents: number): Entry => ({
  ...base, id, description: id, amount_cents, date, due_date: null, kind: "expense", category: "Casa",
  area: "household", status: "paid", payment: "card", card_id, account_id: null, target_account_id: null,
  debt_id: null, installments: 1, invoice_month: null, source_ref: null,
});
function data(entries: Entry[], accounts: Account[]): Data {
  return {
    home: { id: "h", name: "Casa", owner_id: "u", budget_cents: 0 }, members: [], accounts,
    account_balance_checks: [], invoice_alignments: [], invoice_alignment_exceptions: [], category_presets: [],
    cards: [
      { ...base, id: "bv", name: "BV", limit_cents: null, closing_day: 26, due_day: 1 },
      { ...base, id: "itau", name: "Itaú", limit_cents: null, closing_day: 10, due_day: 19 },
    ],
    entries, debts: [], goals: [], pantry: [], shopping: [], documents: [], audit: [], recurring: [], reminders: [],
  };
}

test("ajudante lista a fatura da BV que vence em 01/01 e a do Itaú de 19/12", () => {
  const plan = assistantPlan(data([
    purchase("mercado", "bv", "2026-12-03", 30000),
    purchase("farmacia", "itau", "2026-12-05", 10000),
  ], [account("nubank", 50000)]), "2026-12-07");
  assert.deepEqual(plan.obligations.map((item) => [item.card_id, item.due, item.amount_cents]),
    [["itau", "2026-12-19", 10000], ["bv", "2027-01-01", 30000]]);
  assert.equal(plan.missing, 0);
  assert.equal(plan.accounts[0].reserved, 40000);
  assert.equal(plan.accounts[0].free, 10000);
});

test("fatura vencida vem primeiro e falta dinheiro aparece claramente", () => {
  const plan = assistantPlan(data([
    purchase("antiga", "bv", "2026-11-20", 20000), // venceu em 01/12
    purchase("nova", "itau", "2026-12-05", 10000),
  ], [account("conta", 15000)]), "2026-12-07");
  assert.equal(plan.obligations[0].overdue, true);
  assert.equal(plan.allocations[0].covered, 15000);
  assert.equal(plan.missing, 15000);
  assert.ok(plan.tips.some((tip) => tip.tone === "danger"));
});

test("entrada simulada de dinheiro cobre o que faltava", () => {
  const d = data([purchase("nova", "itau", "2026-12-05", 10000)], [account("conta", 2000)]);
  assert.equal(assistantPlan(d, "2026-12-07").missing, 8000);
  assert.equal(assistantPlan(d, "2026-12-07", { simulation: { account_id: "conta", cents: 8000 } }).missing, 0);
});

test("fatura muito antiga sem pagamento vai para confirmação, não para o plano", () => {
  const plan = assistantPlan(data([purchase("velha", "bv", "2026-08-10", 5000)], []), "2026-12-07");
  assert.equal(plan.obligations.length, 0);
  assert.equal(plan.stale.length, 1);
});

test("a conta que paga sozinha e sobra menos é a escolhida", () => {
  const ob = { key: "x", kind: "card", title: "x", detail: "", due: "2026-12-10", days: 3, amount_cents: 1000, overdue: false } as Obligation;
  const [result] = allocate([ob], [{ account: account("grande", 90000), cents: 90000 }, { account: account("pequena", 1200), cents: 1200 }]);
  assert.equal(result.sources[0].account.id, "pequena");
  assert.ok(compareObligations({ ...ob, overdue: true, kind: "bill" }, { ...ob, due: "2026-01-01" }) < 0);
});
