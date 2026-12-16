import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, MEMBER, demoData } from "./demo.ts";
import { accountStatement, debtRemaining } from "./account-statement.ts";
import type { Entry } from "./model.ts";

test("extrato separa os fluxos e não desconta cartão, não vinculados, pendências ou saldo-base duas vezes", () => {
  const data = demoData();
  const account = { ...data.accounts[0], opening_cents: 10000, balance_date: "2026-12-03" };
  const seed = { ...data.entries[0], account_id: account.id, date: "2026-12-04", amount_cents: 100, created_at: undefined };
  const item = (id: string, change: Partial<Entry> = {}) => ({ ...seed, id, ...change });
  data.entries = [
    item("base", { date:"2026-12-03", amount_cents: 500 }),
    item("receipt", { amount_cents: 3000 }),
    item("transfer-in", { kind:"transfer", account_id:"other", target_account_id: account.id, amount_cents:500 }),
    item("transfer-out", { kind:"transfer", target_account_id:"other", amount_cents:300 }),
    item("card-purchase", { kind:"expense", payment:"card", amount_cents:2000 }),
    item("card-invoice", { kind:"card_payment", amount_cents:2000 }),
    item("pending", { status:"pending", amount_cents:900 }),
    item("unlinked", { account_id:null, amount_cents:5000 }),
  ];
  const view = accountStatement(data, account, {id:ADMIN, admin:true}, "2026-12-01", "2026-12-31")!;
  assert.equal(view.incoming, 4000);
  assert.equal(view.outgoing, 2300);
  assert.equal(view.current, 11200);
  assert.equal(view.rows[0].after, 11200);
  assert.equal(view.rows.find((x)=>x.entry.id==="base")?.after, null);
  assert.equal(view.rows.length, 5);
});

test("extrato não abre conta de outra pessoa para membro, mesmo que cartão de saldo esteja compartilhado", () => {
  const data = demoData();
  const account = { ...data.accounts[0], shared:true, share_balance:true };
  const wife = { ...account, id:"wife-account", owner_id:MEMBER };
  const date = "2026-12-01";
  assert.equal(accountStatement(data, account, {id:MEMBER, admin:false}, date, "2026-12-31"), null);
  assert.ok(accountStatement(data, wife, {id:ADMIN, admin:true}, date, "2026-12-31"));
  assert.ok(accountStatement(data, wife, {id:MEMBER, admin:false}, date, "2026-12-31"));
  assert.equal(accountStatement(data, wife, {id:"", admin:false}, date, "2026-12-31"), null);
});

test("dívida não mistura compras de cartão nem pagamentos sem vínculo", () => {
  const d = demoData();
  const debt = { ...d.accounts[0], id:"debt", name:"Cheque especial exemplo", creditor:"Banco", balance_cents:10000, due_date:null };
  const e = { ...d.entries[0], amount_cents:2000, debt_id:"debt", kind:"debt_payment" as const };
  assert.equal(debtRemaining(debt, [e, {...e,debt_id:null}, {...e,kind:"card_payment"}, {...e,status:"pending"}]), 8000);
});


test("último movimento visível independe do filtro do painel e não conta pendências", () => {
  const data = demoData();
  const base = { ...data.entries[0], account_id: data.accounts[0].id, date: "2026-12-06" };
  data.entries = [
    { ...base, id: "last" },
    { ...base, id: "pending", date: "2026-12-10", status: "pending" },
    { ...base, id: "not-linked", date: "2026-12-12", account_id: null },
    { ...base, id: "private-elsewhere", date: "2026-12-15", account_id: "other-account" },
  ];
  const result = accountStatement(data, data.accounts[0], { id: ADMIN, admin: true }, "2026-11-01", "2026-11-30")!;
  assert.equal(result.rows.length, 0);
  assert.equal(result.lastVisibleMovementDate, "2026-12-06");
  data.entries = [];
  assert.equal(accountStatement(data, data.accounts[0], { id: ADMIN, admin: true }, "2026-12-01", "2026-12-31")!.lastVisibleMovementDate, null);
});
