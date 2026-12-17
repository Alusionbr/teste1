// Matriz de lançamentos: tenta todas as combinações de tipo, forma de pagamento, parcelas, datas de
// fechamento e fim de mês, e confere regras que nunca podem quebrar (soma das parcelas, saldo, totais).
import assert from "node:assert/strict";
import test from "node:test";
import { demoData } from "./demo.ts";
import { addMonths } from "../logic.ts";
import {
  balance, cycleDueMonth, financialOverview, invoice, invoiceInstallments, metrics, monthPicture, purchaseCycle, validateEntry,
  type Card, type Data, type Entry,
} from "./model.ts";
import { financialTotals, spendingGroups } from "./insights.ts";
import { accountCashDelta, accountStatement } from "./account-statement.ts";
import { moneyRoutes } from "./money-routes.ts";
import {
  comprasNoCartaoPorMes, comprometidoDoMes, dividasDoMes, gastosNoCartao, parcelamentosAtivos, proximasFaturas, resumoDoMes,
} from "./acompanhamento.ts";

const ADMIN = { id: "00000000-0000-4000-8000-000000000001", role: "admin" as const };
let contador = 0;
function limpo(): Data {
  const d = demoData();
  d.entries = []; d.debts = []; d.invoice_alignments = []; d.invoice_alignment_exceptions = [];
  const base = d.cards[0];
  const mk = (id: string, closing_day: number, due_day: number): Card => ({ ...base, id, name: id, closing_day, due_day });
  d.cards = [mk("A", 10, 17), mk("B", 28, 5), mk("C", 30, 10)];
  return d;
}
function lanca(d: Data, extra: Partial<Entry>): Entry {
  const e = {
    id: `x${++contador}`, home_id: d.home.id, owner_id: ADMIN.id, shared: true, description: "Teste", amount_cents: 1000,
    date: "2026-06-15", due_date: null, kind: "expense", category: "Casa", area: "household", status: "paid", payment: "cash",
    card_id: null, account_id: "demo-account", target_account_id: null, debt_id: null, installments: 1, invoice_month: null,
    source_ref: null, ...extra,
  } as Entry;
  d.entries.push(e);
  return e;
}
const finito = (valor: unknown, onde: string) => assert.ok(typeof valor === "number" && Number.isSafeInteger(valor), `número inválido em ${onde}: ${String(valor)}`);

const VALORES = [1, 2, 99, 100, 10000, 10001, 99999, 123456789];
const PARCELAS = [1, 2, 3, 7, 12, 48];
const DATAS = ["2026-01-31", "2026-02-28", "2028-02-29", "2026-03-10", "2026-03-11", "2026-03-28", "2026-03-29", "2026-12-31", "2027-01-01"];

test("compra no cartão: a soma das parcelas é sempre o valor total, em qualquer combinação", () => {
  let casos = 0;
  for (const cartao of ["A", "B", "C"]) for (const valor of VALORES) for (const n of PARCELAS) for (const data of DATAS) for (const manual of [false, true]) {
    const d = limpo();
    const card = d.cards.find((c) => c.id === cartao)!;
    const primeira = manual ? addMonths(data.slice(0, 7), 1) : undefined;
    const e = lanca(d, { amount_cents: valor, date: data, payment: "card", card_id: cartao, account_id: null, installments: n, first_invoice_month: primeira });
    validateEntry(e);
    const first = primeira || purchaseCycle(card, data);
    let soma = 0;
    const numeros: number[] = [];
    for (let i = -1; i <= n + 1; i++) {
      const ciclo = addMonths(first, i);
      const linhas = invoiceInstallments(d.entries, card, ciclo);
      assert.ok(linhas.length <= 1, "uma parcela por fatura");
      for (const l of linhas) { soma += l.amount_cents; numeros.push(l.number); assert.ok(l.amount_cents >= 0); assert.equal(l.total, n); }
      const f = invoice(d, card, ciclo);
      assert.equal(f.total, linhas.reduce((s, l) => s + l.amount_cents, 0));
      assert.equal(f.remaining, f.total);
      assert.equal(f.paid, 0);
    }
    assert.equal(soma, valor, `soma das parcelas (${cartao} ${valor} ${n}x ${data})`);
    assert.deepEqual(numeros, Array.from({ length: n }, (_, i) => i + 1));
    // a diferença entre parcelas nunca passa de 1 centavo
    const cents = Array.from({ length: n }, (_, i) => invoiceInstallments(d.entries, card, addMonths(first, i))[0].amount_cents);
    assert.ok(Math.max(...cents) - Math.min(...cents) <= 1);
    // compra no cartão não mexe no saldo da conta
    const conta = d.accounts[0];
    assert.equal(balance(d, conta), balance({ ...d, entries: [] }, conta));
    assert.equal(accountCashDelta(e, conta.id), 0);
    casos++;
  }
  assert.equal(casos, 3 * VALORES.length * PARCELAS.length * DATAS.length * 2);
});

test("pagar fatura: exato quita, a mais vira crédito, pendente não conta, e não vira gasto de novo", () => {
  for (const cartao of ["A", "B", "C"]) for (const n of [1, 3, 12]) {
    const d = limpo();
    const card = d.cards.find((c) => c.id === cartao)!;
    lanca(d, { amount_cents: 30001, date: "2026-05-05", payment: "card", card_id: cartao, account_id: null, installments: n });
    const ciclo = purchaseCycle(card, "2026-05-05");
    const total = invoice(d, card, ciclo).total;
    assert.ok(total > 0);
    const gastoAntes = financialTotals(d.entries, "2026-05").spending;
    const pend = lanca(d, { kind: "card_payment", amount_cents: total, date: "2026-06-17", card_id: cartao, invoice_month: ciclo, status: "pending", category: "Fatura" });
    assert.equal(invoice(d, card, ciclo).remaining, total, "pagamento pendente não quita");
    pend.status = "paid";
    const f = invoice(d, card, ciclo);
    assert.equal(f.remaining, 0); assert.equal(f.overpaid, 0); assert.equal(f.paid, total);
    pend.amount_cents = total + 500;
    assert.equal(invoice(d, card, ciclo).overpaid, 500);
    assert.equal(invoice(d, card, ciclo).remaining, 0);
    pend.amount_cents = Math.max(1, total - 1);
    assert.equal(invoice(d, card, ciclo).remaining, total - pend.amount_cents);
    assert.equal(financialTotals(d.entries, "2026-05").spending, gastoAntes, "pagamento de fatura não é gasto");
    assert.equal(financialTotals(d.entries, "2026-06").spending, 0);
    // sai da conta no dia do pagamento
    assert.equal(accountCashDelta(pend, "demo-account"), -pend.amount_cents);
  }
});

test("todos os tipos de lançamento nos relatórios: números sempre inteiros e coerentes", () => {
  const d = limpo();
  d.debts = [{ id: "div", home_id: d.home.id, owner_id: ADMIN.id, shared: false, name: "Empréstimo", creditor: "Banco", balance_cents: 100000,
    due_date: null, area: "household", installment_count: 10, installment_cents: 10000, first_due_date: "2026-01-31" } as never];
  const contaB = { ...d.accounts[0], id: "conta-b", name: "Conta B" };
  d.accounts.push(contaB);
  const meses = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"];
  let esperadoGasto = 0;
  for (const mes of meses) {
    lanca(d, { kind: "income", amount_cents: 500000, date: `${mes}-05`, category: "Salário", area: "personal" });
    lanca(d, { amount_cents: 120000, date: `${mes}-06`, category: "Moradia" });
    lanca(d, { amount_cents: 33333, date: `${mes}-07`, category: "Mercado", payment: "card", card_id: "A", account_id: null, installments: 3 });
    lanca(d, { amount_cents: 9999, date: `${mes}-08`, category: "Lazer", payment: "card", card_id: "B", account_id: null });
    lanca(d, { amount_cents: 7000, date: `${mes}-09`, category: "Contas", status: "pending", due_date: `${addMonths(mes, 1)}-10` });
    lanca(d, { kind: "transfer", amount_cents: 20000, date: `${mes}-10`, category: "Transferência interna", target_account_id: "conta-b" });
    lanca(d, { kind: "card_payment", amount_cents: 15000, date: `${mes}-17`, card_id: "A", invoice_month: mes, category: "Fatura" });
    lanca(d, { kind: "debt_payment", amount_cents: 10000, date: `${mes}-28`, debt_id: "div", debt_installment_number: meses.indexOf(mes) + 1, category: "Empréstimo" });
    lanca(d, { amount_cents: 5555, date: `${mes}-20`, category: "Outros", status: "pending_review" });
    esperadoGasto += 120000 + 33333 + 9999 + 7000;
  }
  let gastoTotal = 0;
  for (const mes of [...meses, "2026-06", "2026-07", "2026-12"]) {
    const m = metrics(d, mes), o = financialOverview(d, mes), q = monthPicture(d, mes), t = financialTotals(d.entries, mes);
    for (const [nome, v] of Object.entries({ ...t, spend: m.spend, income: m.income, ov: o.spend, personal: o.personal, household: o.household, pay: o.payments,
      transf: o.transfers, comprado: q.purchased, devido: q.due, cartao: q.cardDue, contas: q.cashDue, saiu: q.cashOut })) finito(v, `${mes}/${nome}`);
    assert.equal(t.spending, m.spend, "gastos iguais em metrics e financialTotals");
    assert.equal(q.purchased, m.spend);
    assert.equal(q.due, q.cashDue + q.cardDue);
    assert.equal(spendingGroups(d, mes).reduce((s, g) => s + g.total, 0), t.spending);
    gastoTotal += t.spending;
    // visões novas
    const r = resumoDoMes(d, mes);
    assert.equal(r.spending, t.spending); assert.equal(r.received, t.received); assert.equal(r.paid, t.paid); assert.equal(r.sobrou, t.received - t.paid);
    const c = gastosNoCartao(d, mes);
    finito(c.total, "cartao"); assert.ok(c.total <= c.gastosDoMes);
    assert.equal(c.categorias.reduce((s, x) => s + x.total, 0) <= c.total, true);
    const k = comprometidoDoMes(d, d.debts, mes);
    assert.equal(k.total, k.faturas + k.contas + k.dividas);
    for (const v of [k.faturas, k.contas, k.dividas, k.total, k.faturasParceladas]) { finito(v, `comprometido ${mes}`); assert.ok(v >= 0); }
    const dv = dividasDoMes(d, d.debts, mes);
    assert.equal(dv.total, dv.faturasCents + dv.dividasCents);
    // rotas: total = soma dos grupos = soma das origens
    for (const escopo of [{ mode: "home" as const }, { mode: "account" as const, accountId: "demo-account" }]) {
      const mapa = moneyRoutes(d, ADMIN, { start: `${mes}-01`, end: `${mes}-31` }, escopo);
      finito(mapa.total, `mapa ${mes}`);
      assert.equal(mapa.groups.reduce((s, g) => s + g.cents, 0), mapa.total);
      assert.equal(mapa.sources.reduce((s, x) => s + x.cents, 0), mapa.total);
    }
  }
  assert.equal(gastoTotal, esperadoGasto, "cada compra conta uma vez, sem pagamento de fatura nem revisão pendente");
  for (const f of proximasFaturas(d, "2026-01", 14)) { finito(f.total, "faturas"); assert.ok(f.parcelado <= f.total && f.avista >= 0 && f.remaining <= f.total); }
  for (const s of comprasNoCartaoPorMes(d, "2026-12", 12)) finito(s.total, "compras");
  for (const p of parcelamentosAtivos(d, "2026-03-15")) { assert.ok(p.restantes > 0 && p.restantes <= p.total); assert.equal(p.jaFaturadas + p.restantes, p.total); assert.ok(p.restanteCents > 0); }
  // extratos: cada movimento aparece uma vez e o saldo corrente fecha com balance()
  for (const conta of d.accounts) {
    const ex = accountStatement(d, conta, { id: ADMIN.id, admin: true }, "2026-01-01", "2026-12-31")!;
    assert.ok(ex);
    for (const row of ex.rows) { finito(row.delta, "delta"); assert.ok(row.after === null || Number.isSafeInteger(row.after)); }
    if (conta.opening_cents !== null && ex.current !== null) assert.equal(ex.current, balance(d, conta), `extrato = saldo (${conta.name})`);
  }
  // transferência: o que sai de uma conta entra na outra
  const soma = d.accounts.reduce((s, a) => s + d.entries.filter((e) => e.kind === "transfer").reduce((n, e) => n + accountCashDelta(e, a.id), 0), 0);
  assert.equal(soma, 0);
});

test("validação: tudo o que o formulário não pode aceitar", () => {
  const d = limpo();
  const ok = () => lanca(d, {});
  const recusa = (extra: Partial<Entry>, texto = "") => assert.throws(() => validateEntry({ ...ok(), ...extra }), (e: Error) => e.message.length > 0 && e.message.includes(texto), JSON.stringify(extra));
  validateEntry(ok());
  recusa({ amount_cents: 0 }); recusa({ amount_cents: -100 }); recusa({ amount_cents: 1.5 }); recusa({ amount_cents: Number.MAX_SAFE_INTEGER + 2 }); recusa({ amount_cents: Number.NaN });
  recusa({ description: "" }); recusa({ description: "   " }); recusa({ description: "x".repeat(161) });
  recusa({ category: "" }); recusa({ category: " " }); recusa({ category: "x".repeat(81) });
  recusa({ date: "" }); recusa({ date: "2026-02-30" }); recusa({ date: "2026-13-01" }); recusa({ date: "15/06/2026" }); recusa({ due_date: "2026-02-31" });
  recusa({ installments: 0 }); recusa({ installments: 49 }); recusa({ installments: 1.5 }); recusa({ installments: Number.NaN });
  recusa({ payment: "card", card_id: null, kind: "expense" }, "cartão");
  recusa({ payment: "card", card_id: "A", kind: "income" }, "cartão");
  recusa({ payment: "card", card_id: "A", kind: "expense", first_invoice_month: "2026-05", date: "2026-06-15" }, "primeira fatura");
  recusa({ payment: "card", card_id: "A", kind: "expense", first_invoice_month: "2026-13" }, "primeira fatura");
  recusa({ kind: "card_payment", card_id: null, invoice_month: "2026-06" }, "fatura");
  recusa({ kind: "card_payment", card_id: "A", invoice_month: null }, "fatura");
  recusa({ kind: "card_payment", card_id: "A", invoice_month: "2026-6" }, "fatura");
  recusa({ kind: "transfer", account_id: "demo-account", target_account_id: null }, "duas contas");
  recusa({ kind: "transfer", account_id: "demo-account", target_account_id: "demo-account" }, "duas contas");
  recusa({ kind: "debt_payment", debt_id: null }, "dívida");
  recusa({ kind: "expense", debt_installment_number: 1 }, "parcela");
  recusa({ kind: "debt_payment", debt_id: "d", debt_installment_number: 0 }, "parcela");
  recusa({ kind: "debt_payment", debt_id: "d", debt_installment_number: 361 }, "parcela");
  recusa({ kind: "debt_payment", debt_id: "d", debt_installment_number: 1.5 }, "parcela");
  // e o que precisa passar
  for (const extra of [{ installments: 48 }, { amount_cents: 1 }, { date: "2028-02-29" }, { first_invoice_month: null },
    { kind: "income" as const }, { kind: "transfer" as const, account_id: "demo-account", target_account_id: "outra" },
    { kind: "debt_payment" as const, debt_id: "d", debt_installment_number: 360 }, { description: "x".repeat(160) }])
    validateEntry({ ...ok(), ...extra });
});

test("compra na virada do dia de fechamento cai na fatura certa", () => {
  const d = limpo();
  const a = d.cards.find((c) => c.id === "A")!; // fecha dia 10, vence dia 17 do mesmo mês
  assert.equal(purchaseCycle(a, "2026-03-10"), "2026-03");
  assert.equal(purchaseCycle(a, "2026-03-11"), "2026-04");
  assert.equal(cycleDueMonth(a, "2026-03"), "2026-03");
  const b = d.cards.find((c) => c.id === "B")!; // fecha 28, vence dia 5 do mês seguinte
  assert.equal(purchaseCycle(b, "2026-12-28"), "2026-12");
  assert.equal(purchaseCycle(b, "2026-12-29"), "2027-01");
  assert.equal(cycleDueMonth(b, "2026-12"), "2027-01");
  assert.equal(cycleDueMonth(b, "2027-01"), "2027-02");
});
