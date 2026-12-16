import assert from "node:assert/strict";
import test from "node:test";
import { demoData } from "./demo.ts";
import { addMonths, invoiceMonth } from "../logic.ts";
import { financialSeries, financialTotals, spendingGroups } from "./insights.ts";
import { invoiceMismatches, purchaseCycle, cycleDueDate, invoiceTitle, invoiceDates, cycleForDueMonth, cycleChoices, similarEntries,
  forecast,
  recommendations,
  invoice,
  invoiceInstallments,
  balance,
  metrics,
  financialOverview,
  monthPicture,
  validateEntry,
  normalizeCardStatus,
  negativeBalance,
} from "./model.ts";
test("pantry forecast estimates consumption without mutating counted stock", () => {
  const p = demoData().pantry[0];
  p.quantity = 3;
  p.daily_use = 0.5;
  p.updated_at = "2026-10-01T12:00:00Z";
  assert.deepEqual(forecast(p, "2026-10-04"), { stock: 1.5, days: 3 });
  assert.equal(p.quantity, 3);
  p.daily_use = 0;
  assert.equal(forecast(p, "2026-10-04").days, null);
});
test("shopping suggestions avoid duplicates and restock consumption horizon", () => {
  const d = demoData();
  d.pantry[0].quantity = 0;
  d.pantry[0].daily_use = 0.5;
  const items = recommendations(d.pantry, [], 14);
  assert.equal(items.find((i) => i.p.id === d.pantry[0].id)!.quantity, 7);
  assert.equal(
    recommendations(d.pantry, [
      {
        id: "s",
        home_id: d.home.id,
        name: "Rice",
        pantry_id: d.pantry[0].id,
        quantity: 1,
        unit: "kg",
        estimate_cents: 0,
        bought: false,
      },
    ]).some((i) => i.p.id === d.pantry[0].id),
    false,
  );
});
test("card payment updates invoice and account without double counting expenses", () => {
  const d = demoData(),
    c = d.cards[0],
    date = d.entries[0].date,
    m = date.slice(0, 7);
  const before = metrics(d, m).spend;
  const f = invoice(d, c, m);
  const opening = balance(d, d.accounts[0]);
  d.entries.push({
    ...d.entries[0],
    id: "payment",
    kind: "card_payment",
    amount_cents: 10000,
    card_id: c.id,
    invoice_month: m,
    date: d.accounts[0].balance_date! + "",
    description: "Payment",
  });
  assert.equal(metrics(d, m).spend, before);
  assert.equal(invoice(d, c, m).paid, 10000);
  assert.equal(invoice(d, c, m).remaining, Math.max(0, f.total - 10000));
  assert.equal(balance(d, d.accounts[0]), opening);
});
test("invoice alignment adds later purchases, excludes prior ones, and subtracts payments", () => {
  const d = demoData();
  const card = d.cards[0];
  const month = "2026-11";
  const purchase = d.entries.find((entry) => entry.payment === "card")!;
  const before = { ...purchase, id: "before-cut", card_id: card.id, date: "2026-10-05", first_invoice_month: month, amount_cents: 30000, installments: 1 };
  const after = { ...before, id: "after-cut", date: "2026-10-12", amount_cents: 10000 };
  const payment = { ...before, id: "payment-after-cut", kind: "card_payment" as const,
    payment: "cash" as const, invoice_month: month, amount_cents: 25000 };
  d.entries = [before, after, payment];
  d.invoice_alignments = [{ id: "alignment", home_id: d.home.id, owner_id: card.owner_id,
    card_id: card.id, invoice_month: month, cutoff_on: "2026-10-10", total_cents: 70000,
    active: true, note: "", created_at: "2026-10-10T12:00:00Z" }];
  assert.deepEqual([invoice(d, card, month).total, invoice(d, card, month).remaining,
    invoice(d, card, month).untracked], [80000, 55000, 40000]);
  d.invoice_alignment_exceptions.push({ id: "exception", home_id: d.home.id,
    owner_id: card.owner_id, alignment_id: "alignment", entry_id: before.id, count_after: true });
  assert.equal(invoice(d, card, month).total, 110000);
});
test("invoice detail includes only the exact installment for the selected month", () => {
  const d = demoData();
  const card = d.cards[0];
  const purchase = {
    ...d.entries[0],
    id: "cent-installments",
    kind: "expense" as const,
    payment: "card" as const,
    card_id: card.id,
    date: "2026-12-01",
    amount_cents: 10001,
    installments: 3,
    status: "paid" as const,
  };
  d.entries = [purchase];
  const firstMonth = invoiceMonth(purchase.date, card.closing_day);
  const months = [firstMonth, addMonths(firstMonth, 1), addMonths(firstMonth, 2)];
  const lines = months.map((selected) => invoiceInstallments(d.entries, card, selected));
  assert.deepEqual(lines.map((monthLines) => monthLines.length), [1, 1, 1]);
  assert.deepEqual(lines.map(([line]) => line.number), [1, 2, 3]);
  assert.deepEqual(lines.map(([line]) => line.amount_cents), [3334, 3334, 3333]);
  assert.equal(lines.flat().reduce((sum, line) => sum + line.amount_cents, 0), 10001);
  assert.deepEqual(invoiceInstallments(d.entries, card, addMonths(firstMonth, 3)), []);
});

test("invoice detail ignores incomplete purchase dates", () => {
  const d = demoData();
  const card = d.cards[0];
  const purchase = d.entries.find((entry) => entry.payment === "card")!;
  assert.deepEqual(
    invoiceInstallments([{ ...purchase, date: "2026-" }], card, "2026-10"),
    [],
  );
});
test("reviewed entries alone enter totals; unknown opening balance remains unknown", () => {
  const d = demoData(),
    m = d.entries[0].date.slice(0, 7),
    before = metrics(d, m).spend;
  d.entries.push({
    ...d.entries[1],
    id: "pending",
    status: "pending_review",
    amount_cents: 50000,
  });
  assert.equal(metrics(d, m).spend, before);
  d.accounts[0].opening_cents = null;
  assert.equal(balance(d, d.accounts[0]), null);
});
test("transfer and card payment require valid targets", () => {
  const e = demoData().entries[0];
  assert.throws(() =>
    validateEntry({ ...e, kind: "transfer", target_account_id: e.account_id }),
  );
  assert.throws(() =>
    validateEntry({ ...e, kind: "card_payment", card_id: null }),
  );
  assert.throws(() => validateEntry({ ...e, installments: 49 }));
});

test("analysis separates purchases, actual cash and transfers across periods", () => {
  const d = demoData();
  const sample = d.entries[0];
  d.entries = [
    { ...sample, id: "income", kind: "income", payment: "cash", status: "paid", amount_cents: 100000, date: "2026-09-02" },
    { ...sample, id: "card", kind: "expense", payment: "card", status: "paid", amount_cents: 40000, category: "Saúde", subcategory: "Vacinas", date: "2026-09-03" },
    { ...sample, id: "cash", kind: "expense", payment: "cash", status: "pending", amount_cents: 15000, category: "Saúde", subcategory: "Consulta", date: "2026-09-04" },
    { ...sample, id: "bill", kind: "card_payment", payment: "cash", status: "paid", amount_cents: 20000, date: "2026-10-02" },
    { ...sample, id: "transfer", kind: "transfer", payment: "cash", status: "paid", amount_cents: 30000, date: "2026-10-03" },
    { ...sample, id: "review", kind: "expense", payment: "cash", status: "pending_review", amount_cents: 50000, date: "2026-10-03" },
  ];
  assert.deepEqual(financialTotals(d.entries, "2026-09"), { received: 100000, paid: 0, spending: 55000 });
  assert.deepEqual(financialTotals(d.entries, "2026-10"), { received: 0, paid: 20000, spending: 0 });
  assert.deepEqual(financialTotals(d.entries, "2026"), { received: 100000, paid: 20000, spending: 55000 });
  assert.deepEqual(spendingGroups(d, "2026-09"), [{ name: "Saúde", total: 55000,
    subcategories: [["Vacinas", 40000], ["Consulta", 15000]] }]);
  assert.equal(financialSeries(d, "2026-10", "monthly").length, 12);
  assert.deepEqual(financialSeries(d, "2026-10", "yearly").at(-1),
    { key: "2026", label: "2026", received: 100000, paid: 20000, spending: 55000 });
});

test("financial overview separates consumption from financial movements", () => {
  const d = demoData(),
    m = d.entries[0].date.slice(0, 7),
    account = d.accounts[0];
  const personalExpense = d.entries.find((e) => e.area === "personal" && e.kind === "expense")!;
  d.entries.push(
    {
      ...personalExpense,
      id: "business-expense",
      area: "business",
      amount_cents: 20000,
      description: "Business",
    },
    {
      ...personalExpense,
      id: "payment-flow",
      kind: "debt_payment",
      debt_id: "debt",
      area: "household",
      amount_cents: 30000,
      description: "Debt payment",
    },
    {
      ...personalExpense,
      id: "internal-flow",
      kind: "transfer",
      payment: "cash",
      account_id: account.id,
      target_account_id: "target",
      category: "Transferência interna",
      amount_cents: 40000,
      description: "Transfer",
    },
  );
  const o = financialOverview(d, m);
  assert.equal(o.business, 20000);
  assert.equal(o.payments, 30000);
  assert.equal(o.internalTransfers, 40000);
  assert.equal(o.spend, metrics(d, m).spend);
  assert.equal(o.result, o.income - o.spend);
});
test("monthly picture keeps purchases, due amounts and account outflows distinct", () => {
  const d = demoData();
  const card = d.cards[0];
  const base = d.entries[0];
  d.entries = [
    { ...base, id: "purchase", kind: "expense", payment: "card", card_id: card.id,
      date: "2026-12-11", due_date: null, amount_cents: 10001, installments: 1, status: "paid" },
    { ...base, id: "cash-pending", kind: "expense", payment: "cash", card_id: null,
      date: "2026-12-15", due_date: "2027-01-20", amount_cents: 1234, status: "pending" },
    { ...base, id: "settlement", kind: "card_payment", payment: "cash", card_id: card.id,
      invoice_month: "2027-01", date: "2027-01-05", amount_cents: 5000, status: "paid" },
    { ...base, id: "internal", kind: "transfer", payment: "cash", card_id: null,
      date: "2027-01-09", amount_cents: 2000, status: "paid" },
  ];
  assert.equal(monthPicture(d, "2026-12").purchased, 11235);
  assert.deepEqual(monthPicture(d, "2027-01"), {
    purchased: 0, cashDue: 1234, cardDue: 5001, due: 6235, cashOut: 5000,
  });
});


test("invoice closing boundary preserves current competence over year change", () => {
  const d = demoData(), card = { ...d.cards[0], closing_day: 20 };
  const base = { ...d.entries[0], kind: "expense" as const, payment: "card" as const,
    card_id: card.id, installments: 4, amount_cents: 80000, status: "paid" as const };
  const atClosing = { ...base, id: "closing", date: "2026-12-20" };
  const afterClosing = { ...base, id: "after", date: "2026-12-21" };
  assert.equal(invoiceInstallments([atClosing], card, "2026-12")[0].number, 1);
  assert.deepEqual(invoiceInstallments([afterClosing], card, "2026-12"), []);
  assert.equal(invoiceInstallments([afterClosing], card, "2027-01")[0].number, 1);
  assert.equal(invoiceInstallments([afterClosing], card, "2027-04")[0].number, 4);
  for (const invalid of ["", "2026-", "2026-02-30", "2026-13-01"]) {
    assert.deepEqual(invoiceInstallments([{ ...base, date: invalid }], card, "2026-12"), []);
    assert.throws(() => validateEntry({ ...base, date: invalid }));
  }
  assert.deepEqual(invoiceInstallments([atClosing], card, "2026-13"), []);
  const reviewed = { ...atClosing, status: "pending_review" as const };
  assert.deepEqual(invoiceInstallments([reviewed], card, "2026-12"), []);
});

test("saved first invoice stays fixed when the card closing day changes", () => {
  const d = demoData();
  const card = { ...d.cards[0], closing_day: 20 };
  const purchase = {
    ...d.entries[0], id: "frozen", kind: "expense" as const,
    payment: "card" as const, card_id: card.id, date: "2026-12-11",
    amount_cents: 10001, installments: 3, status: "paid" as const,
    first_invoice_month: "2027-01",
  };
  assert.equal(invoiceInstallments([purchase], card, "2027-01")[0].amount_cents, 3334);
  assert.equal(invoiceInstallments([purchase], card, "2027-03")[0].amount_cents, 3333);
  assert.deepEqual(invoiceInstallments([purchase], card, "2026-12"), []);
  assert.throws(() => validateEntry({ ...purchase, first_invoice_month: "2026-11" }));
});

test("fatura pelo vencimento: cartão que fecha dia 26 e vence dia 01 (BV/Americanas)", () => {
  const card = { closing_day: 26, due_day: 1 };
  // Compra de 23/11 cai no ciclo que fecha em 26/11 e vence em 01/12.
  assert.equal(purchaseCycle(card, "2026-11-23"), "2026-11");
  assert.equal(cycleDueDate(card, "2026-11"), "2026-12-01");
  assert.equal(invoiceTitle(card, "2026-11"), "Fatura de dezembro/2026");
  assert.equal(invoiceDates(card, "2026-11"), "vence 01/12/2026 · fecha 26/11");
  // Quem escolhe "dezembro" na tela de cartões vê o ciclo de novembro.
  assert.equal(cycleForDueMonth(card, "2026-12"), "2026-11");
  // Compra depois do fechamento vai para a fatura de janeiro.
  assert.equal(cycleDueDate(card, purchaseCycle(card, "2026-11-27")), "2027-01-01");
});

test("fatura pelo vencimento: cartão que fecha e vence no mesmo mês", () => {
  const card = { closing_day: 10, due_day: 19 };
  assert.equal(cycleForDueMonth(card, "2026-12"), "2026-12");
  assert.equal(cycleDueDate(card, "2026-12"), "2026-12-19");
  assert.deepEqual(cycleChoices("2026-12", 1, 1), ["2026-11", "2026-12", "2027-01"]);
});

test("aviso de lançamento parecido", () => {
  const base = { kind: "expense", payment: "card", card_id: "c1", amount_cents: 16500, date: "2026-10-24" } as const;
  const entries = [{ ...base, id: "a" }, { ...base, id: "b", card_id: "c2" }] as unknown as Parameters<typeof similarEntries>[0];
  assert.deepEqual(similarEntries(entries, { ...base, id: "novo" }).map((item) => item.id), ["a"]);
  assert.equal(similarEntries(entries, { ...base, id: "a" }).length, 0);
});

test("conferência: acha compra retroativa gravada na fatura errada (Farmácia de 30/08 no BV)", () => {
  const card = { id: "bv", name: "Bv", closing_day: 26, due_day: 1 } as unknown as Parameters<typeof invoiceMismatches>[0]["cards"][number];
  const entry = (id: string, date: string, first: string | null) => ({ id, kind: "expense", payment: "card", card_id: "bv", date, first_invoice_month: first }) as unknown as Parameters<typeof invoiceMismatches>[0]["entries"][number];
  const found = invoiceMismatches({ cards: [card], entries: [entry("farmacia", "2026-08-30", "2026-11"), entry("certa", "2026-10-10", "2026-10"), entry("auto", "2026-10-10", null)] });
  assert.deepEqual(found.map((item) => [item.entry.id, item.current, item.byDate]), [["farmacia", "2026-11", "2026-09"]]);
  // pela data, a Farmácia vence em 01/10/2026 ("mês 10")
  assert.equal(cycleDueDate(card, found[0].byDate), "2026-10-01");
});

test("conferência: contas vencidas seguem a mesma regra do Ajudante", () => {
  const d = demoData();
  const base = d.entries[0];
  d.entries = [
    // conta a pagar sem vencimento: usa a própria data
    { ...base, id: "sem-vencimento", kind: "expense", payment: "cash", card_id: null,
      date: "2026-12-01", due_date: null, amount_cents: 1000, status: "pending" },
    // conta a pagar com vencimento passado
    { ...base, id: "vencida", kind: "expense", payment: "cash", card_id: null,
      date: "2026-11-20", due_date: "2026-12-05", amount_cents: 2000, status: "pending" },
    // conta que ainda vai vencer
    { ...base, id: "futura", kind: "expense", payment: "cash", card_id: null,
      date: "2026-12-01", due_date: "2026-12-20", amount_cents: 3000, status: "pending" },
    // compra no cartão marcada "a pagar" por engano: já está na fatura, não é conta vencida
    { ...base, id: "cartao", kind: "expense", payment: "card", card_id: d.cards[0].id,
      date: "2026-11-01", due_date: "2026-11-10", amount_cents: 4000, status: "pending" },
    // receita prevista não é conta a pagar
    { ...base, id: "receita", kind: "income", payment: "cash", card_id: null,
      date: "2026-11-01", due_date: "2026-11-05", amount_cents: 5000, status: "pending" },
  ];
  assert.deepEqual(metrics(d, "2026-12", "2026-12-10").overdue.map((e) => e.id).sort(), ["sem-vencimento", "vencida"]);
});

test("conferência: cartão arquivado ou unido não soma em \"A pagar\"", () => {
  const d = demoData();
  const [card] = d.cards;
  const base = d.entries[0];
  const archived = { ...card, id: "arquivado", archived_at: "2026-12-01T00:00:00Z", merged_into_id: card.id };
  d.cards = [card, archived];
  d.entries = [
    { ...base, id: "ativo", kind: "expense", payment: "card", card_id: card.id,
      date: "2026-12-11", due_date: null, amount_cents: 1000, installments: 1, status: "paid", first_invoice_month: null },
    { ...base, id: "velho", kind: "expense", payment: "card", card_id: archived.id,
      date: "2026-12-11", due_date: null, amount_cents: 9000, installments: 1, status: "paid", first_invoice_month: null },
  ];
  const cycle = purchaseCycle(card, "2026-12-11");
  const due = cycleDueDate(card, cycle).slice(0, 7);
  assert.equal(monthPicture(d, due).cardDue, 1000);
});

test("conferência: compra no cartão nunca fica \"a pagar\" sozinha", () => {
  assert.equal(normalizeCardStatus({ kind: "expense", payment: "card", status: "pending" }).status, "paid");
  assert.equal(normalizeCardStatus({ kind: "expense", payment: "card", status: "pending_review" }).status, "pending_review");
  assert.equal(normalizeCardStatus({ kind: "expense", payment: "cash", status: "pending" }).status, "pending");
});

test("conferência: avisa quando o saldo conhecido da conta fica negativo", () => {
  const d = demoData();
  const account = { ...d.accounts[0], opening_cents: 10000, balance_date: "2026-12-01" };
  delete (account as Record<string, unknown>).current_balance_cents;
  d.accounts = [account];
  const base = d.entries[0];
  d.entries = [
    { ...base, id: "pagamento", kind: "card_payment", payment: "cash", account_id: account.id,
      card_id: d.cards[0].id, invoice_month: "2026-11", date: "2026-12-04", amount_cents: 6000, status: "paid" },
  ];
  assert.equal(negativeBalance(d, account.id), null);
  d.entries.push({ ...d.entries[0], id: "outro", date: "2026-12-07", amount_cents: 7000 });
  assert.deepEqual(negativeBalance(d, account.id), { account, value: -3000 });
  assert.equal(negativeBalance(d, null), null);
});
