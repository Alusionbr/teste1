import assert from "node:assert/strict";
import test from "node:test";
import { conflictMessage, entryChanges } from "./api.ts";
import { assistantPlan } from "./assistant.ts";
import { gastosNoCartao, resumoDoMes } from "./acompanhamento.ts";
import { demoData } from "./demo.ts";
import { financialTotals, spendingGroups } from "./insights.ts";
import { balance, creditRef, invoice, isOverdueBill, metrics, monthPicture, validateEntry, type Data, type Entry, type Recurring } from "./model.ts";

const base = { home_id: "h", owner_id: "u", shared: true };
const entry = (id: string, extra: Partial<Entry>): Entry => ({
  ...base, id, description: id, amount_cents: 10000, date: "2026-12-05", due_date: null, kind: "expense", category: "Mercado",
  area: "household", status: "paid", payment: "card", card_id: "c", account_id: null, target_account_id: null, debt_id: null,
  installments: 1, invoice_month: null, source_ref: null, ...extra,
});
const refund = (id: string, extra: Partial<Entry> = {}) => entry(id, { kind: "card_refund", invoice_month: "2026-12", amount_cents: 3000, ...extra });
const payment = (cents: number) => entry("pag", { kind: "card_payment", payment: "cash", invoice_month: "2026-12", amount_cents: cents });
function data(entries: Entry[], extra: Partial<Data> = {}): Data {
  return { ...demoData(), cards: [{ ...base, id: "c", name: "Cartão", limit_cents: null, closing_day: 10, due_day: 17 }],
    accounts: [{ ...base, id: "a", name: "Conta", area: "household", opening_cents: 50000, balance_date: "2026-12-01" }],
    invoice_alignments: [], invoice_alignment_exceptions: [], debts: [], recurring: [], entries, ...extra };
}
const card = (d: Data) => d.cards[0];

test("estorno abate da fatura e dos gastos da categoria, sem mexer no saldo", () => {
  const d = data([entry("compra", {}), refund("volta")]);
  const f = invoice(d, card(d), "2026-12");
  assert.deepEqual([f.total, f.remaining, f.returns, f.overpaid], [7000, 7000, 3000, 0]);
  assert.equal(financialTotals(d.entries, "2026-12").spending, 7000);
  assert.equal(financialTotals(d.entries, "2026-12").received, 0);
  assert.deepEqual(spendingGroups(d, "2026-12").map((g) => [g.name, g.total]), [["Mercado", 7000]]);
  assert.equal(metrics(d, "2026-12").spend, 7000);
  assert.equal(monthPicture(d, "2026-12").purchased, 7000);
  assert.equal(resumoDoMes(d, "2026-12").spending, 7000);
  assert.deepEqual([gastosNoCartao(d, "2026-12").total, gastosNoCartao(d, "2026-12").count], [7000, 1]);
  assert.equal(balance(d, d.accounts[0]), 50000);
});
test("estorno em revisão ainda não abate", () => {
  const d = data([entry("compra", {}), refund("volta", { status: "pending_review" })]);
  assert.equal(invoice(d, card(d), "2026-12").total, 10000);
  assert.equal(financialTotals(d.entries, "2026-12").spending, 10000);
});
test("estorno maior que a fatura vira sobra, nunca fatura negativa", () => {
  const d = data([refund("volta")]);
  const f = invoice(d, card(d), "2026-12");
  assert.deepEqual([f.total, f.remaining, f.overpaid], [0, 0, 3000]);
});
test("fatura alinhada com o banco só abate estorno posterior ao alinhamento", () => {
  const alignment = { id: "al", home_id: "h", owner_id: "u", card_id: "c", invoice_month: "2026-12", cutoff_on: "2026-12-06", total_cents: 20000, note: "", active: true, created_at: "" };
  const d = data([entry("compra", {}), refund("antes"), refund("depois", { date: "2026-12-07", amount_cents: 500 })], { invoice_alignments: [alignment] });
  assert.equal(invoice(d, card(d), "2026-12").total, 19500);
});
test("pagar a mais não muda a fatura seguinte até a pessoa levar a sobra", () => {
  const rows = [entry("compra", {}), payment(15000), entry("jan", { date: "2026-12-15" })];
  let d = data(rows);
  assert.equal(invoice(d, card(d), "2026-12").overpaid, 5000);
  assert.equal(invoice(d, card(d), "2027-01").remaining, 10000, "nada automático");
  d = data([...rows, entry("sobra", { kind: "card_credit", amount_cents: 5000, invoice_month: "2027-01", source_ref: creditRef("c", "2026-12"), category: "Fatura" })]);
  assert.equal(invoice(d, card(d), "2026-12").overpaid, 0, "a sobra saiu daqui");
  assert.equal(invoice(d, card(d), "2027-01").remaining, 5000);
  assert.equal(financialTotals(d.entries, "2026-12").spending, 20000, "sobra não é estorno: o gasto continua");
  assert.equal(financialTotals(d.entries, "2026-12").paid, 15000);
});
test("dívida antiga de fatura entra na fatura e fica fora dos gastos", () => {
  const d = data([entry("compra", {}), entry("rolado", { invoice_debt: true, amount_cents: 90000, category: "Dívidas" })]);
  assert.equal(invoice(d, card(d), "2026-12").total, 100000);
  assert.equal(financialTotals(d.entries, "2026-12").spending, 10000);
  assert.deepEqual(spendingGroups(d, "2026-12").map((g) => g.name), ["Mercado"]);
  assert.equal(gastosNoCartao(d, "2026-12").gastosDoMes, 10000);
});
test("receita prevista aparece separada e nunca cobre conta sozinha", () => {
  const salary: Recurring = { ...base, id: "sal", name: "Salário", amount_cents: 200000, category: "Salário", area: "household", day: 30, start_month: "2026-12", kind: "income" };
  const bill = entry("aluguel", { payment: "cash", card_id: null, status: "pending", due_date: "2026-12-28", amount_cents: 80000 });
  const late = entry("freela", { kind: "income", payment: "cash", card_id: null, status: "pending", date: "2026-12-10" });
  const d = data([bill, late], { recurring: [salary] });
  const plan = assistantPlan(d, "2026-12-24");
  assert.deepEqual(plan.expected.map((i) => [i.title, i.due, i.late]), [["freela", "2026-12-10", true], ["Salário", "2026-12-30", false]]);
  assert.equal(plan.expectedTotal, 200000);
  assert.equal(plan.missing, 30000);
  assert.equal(plan.unconfirmed.length, 0, "receita fixa não vira conta a pagar");
  assert.ok(plan.tips.some((tip) => /previstos para entrar/.test(tip.text)));
  assert.equal(isOverdueBill("2026-12-24")(late), false);
  assert.equal(financialTotals(d.entries, "2026-12").received, 0);
  const launched = entry("sal-dez", { kind: "income", payment: "cash", card_id: null, date: "2026-12-30", recurring_id: "sal", recurring_month: "2026-12" });
  assert.equal(assistantPlan(data([launched], { recurring: [salary] }), "2026-12-24").expected.length, 0);
});
test("validação: estorno precisa de cartão e fatura", () => {
  assert.doesNotThrow(() => validateEntry(refund("ok")));
  assert.throws(() => validateEntry(refund("sem fatura", { invoice_month: null })), /fatura/);
  assert.throws(() => validateEntry(refund("sem cartão", { card_id: null })), /cartão/);
  assert.throws(() => validateEntry(refund("com conta", { account_id: "a" })), /conta/);
  assert.throws(() => validateEntry(entry("pix", { payment: "cash", card_id: null, invoice_debt: true })), /dívida antiga/);
});
test("aviso de edição ao mesmo tempo diz o que mudou", () => {
  const before = entry("x", { updated_at: null });
  const now = { ...before, amount_cents: 5, category: "Casa", updated_at: "2026-12-24T10:00:00Z" };
  assert.deepEqual(entryChanges(before, now).map((c) => c.name), ["valor", "categoria"]);
  assert.match(conflictMessage(before, now), /valor, categoria/);
  assert.deepEqual(entryChanges(before, { ...before, invoice_debt: false }), []);
});
