import assert from "node:assert/strict";
import test from "node:test";
import { demoData } from "./demo.ts";
import type { Data, Debt, Entry } from "./model.ts";
import {
  comprasNoCartaoPorMes, comprometidoDoMes, dividasDoMes, gastosNoCartao, parcelamentosAtivos, proximasFaturas, resumoDoMes, vencimentoDaParcela,
} from "./acompanhamento.ts";

const HOJE = "2026-12-17";
function base(): Data {
  const data = demoData();
  data.entries = [];
  data.debts = [];
  data.invoice_alignments = [];
  data.invoice_alignment_exceptions = [];
  data.cards = [data.cards[0]]; // fecha dia 10, vence dia 17
  return data;
}
function entrada(data: Data, extra: Partial<Entry>): Entry {
  const item = {
    id: `e${data.entries.length}`, home_id: data.home.id, owner_id: data.cards[0].owner_id, shared: false,
    description: "Compra", amount_cents: 1000, date: "2026-12-01", due_date: null, kind: "expense", category: "Casa",
    area: "household", status: "paid", payment: "card", card_id: data.cards[0].id, account_id: null,
    target_account_id: null, debt_id: null, installments: 1, invoice_month: null, source_ref: null, ...extra,
  } as Entry;
  data.entries.push(item);
  return item;
}

test("parcelamentos ativos contam parcelas já faturadas e as que faltam", () => {
  const d = base();
  entrada(d, { description: "Geladeira", amount_cents: 60000, date: "2026-10-05", installments: 6 });
  entrada(d, { description: "À vista", amount_cents: 5000, date: "2026-12-02" });
  entrada(d, { description: "Terminou", amount_cents: 3000, date: "2026-03-02", installments: 3 });
  const lista = parcelamentosAtivos(d, HOJE);
  assert.equal(lista.length, 1);
  const item = lista[0];
  assert.equal(item.entry.description, "Geladeira");
  assert.equal(item.total, 6);
  assert.equal(item.jaFaturadas + item.restantes, 6);
  assert.equal(item.restanteCents, item.restantes * 10000);
  assert.equal(item.ultimoVencimento, "2027-03");
});

test("parcelamento ignora compra em revisão e cartão arquivado", () => {
  const d = base();
  entrada(d, { amount_cents: 60000, date: "2026-12-05", installments: 6, status: "pending_review" });
  assert.equal(parcelamentosAtivos(d, HOJE).length, 0);
  entrada(d, { amount_cents: 60000, date: "2026-12-05", installments: 6 });
  assert.equal(parcelamentosAtivos(d, HOJE).length, 1);
  d.cards[0].archived_at = "2026-12-01T00:00:00Z";
  assert.equal(parcelamentosAtivos(d, HOJE).length, 0);
});

test("próximas faturas separam parcelado de à vista", () => {
  const d = base();
  entrada(d, { amount_cents: 30000, date: "2026-11-02", installments: 3 });
  entrada(d, { amount_cents: 5000, date: "2026-11-03" });
  const meses = proximasFaturas(d, "2026-12", 4);
  assert.deepEqual(meses.map((m) => m.month), ["2026-12", "2027-01", "2027-02", "2027-03"]);
  for (const m of meses) assert.equal(m.parcelado + m.avista, m.total);
  assert.ok(meses.some((m) => m.parcelado === 10000));
  assert.ok(meses.every((m) => m.remaining <= m.total));
});

test("compras no cartão por mês usam o valor cheio no dia da compra", () => {
  const d = base();
  entrada(d, { amount_cents: 30000, date: "2026-11-02", installments: 3 });
  entrada(d, { amount_cents: 5000, date: "2026-12-03" });
  entrada(d, { amount_cents: 700, date: "2026-12-04", payment: "cash", card_id: null });
  const serie = comprasNoCartaoPorMes(d, "2026-12", 3);
  assert.deepEqual(serie.map((s) => s.month), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(serie.map((s) => s.total), [0, 30000, 5000]);
  assert.deepEqual(serie.map((s) => s.count), [0, 1, 1]);
});

test("resumo do mês anterior", () => {
  const d = base();
  entrada(d, { kind: "income", amount_cents: 500000, date: "2026-11-05", payment: "cash", card_id: null });
  entrada(d, { amount_cents: 20000, date: "2026-11-06", payment: "cash", card_id: null, category: "Mercado" });
  entrada(d, { amount_cents: 8000, date: "2026-11-07", category: "Lazer" });
  entrada(d, { kind: "card_payment", amount_cents: 12000, date: "2026-11-17", payment: "cash", card_id: d.cards[0].id });
  entrada(d, { kind: "debt_payment", amount_cents: 15000, date: "2026-11-20", payment: "cash", card_id: null });
  const r = resumoDoMes(d, "2026-11");
  assert.equal(r.received, 500000);
  assert.equal(r.paid, 20000 + 12000 + 15000);
  assert.equal(r.spending, 28000);
  assert.equal(r.faturasPagas, 12000);
  assert.equal(r.dividasPagas, 15000);
  assert.equal(r.sobrou, 500000 - 47000);
  assert.equal(r.categorias[0].name, "Mercado");
  assert.equal(resumoDoMes(d, "2026-09").temMovimento, false);
});

test("vencimento da parcela respeita fim de mês", () => {
  assert.equal(vencimentoDaParcela("2026-01-31", 0), "2026-01-31");
  assert.equal(vencimentoDaParcela("2026-01-31", 1), "2026-02-28");
  assert.equal(vencimentoDaParcela("2026-11-15", 2), "2027-01-15");
});

test("dívidas do próximo mês: parcela de empréstimo, parcela já paga e fatura", () => {
  const d = base();
  const emprestimo = {
    id: "d1", home_id: d.home.id, owner_id: d.cards[0].owner_id, shared: false, name: "Empréstimo", creditor: "Banco",
    balance_cents: 90000, due_date: null, area: "household", installment_count: 6, installment_cents: 15000,
    first_due_date: "2026-10-15",
  } as Debt;
  const avulsa = { ...emprestimo, id: "d2", name: "Dívida avulsa", installment_count: null, installment_cents: null,
    first_due_date: null, balance_cents: 40000, due_date: "2027-01-10" } as Debt;
  d.debts = [emprestimo, avulsa];
  entrada(d, { amount_cents: 20000, date: "2026-12-02" });
  const resultado = dividasDoMes(d, d.debts, "2027-01");
  assert.deepEqual(resultado.dividas.map((x) => [x.debt.name, x.number, x.cents]), [["Dívida avulsa", null, 40000], ["Empréstimo", 4, 15000]]);
  assert.equal(resultado.dividasCents, 55000);
  assert.equal(resultado.faturasCents, resultado.faturas.reduce((s, f) => s + f.cents, 0));
  assert.equal(resultado.total, resultado.faturasCents + resultado.dividasCents);
  assert.equal(resultado.saldoDevedor, 130000);
  // pagar a parcela 4 por inteiro tira a dívida do mês
  entrada(d, { kind: "debt_payment", amount_cents: 15000, date: "2027-01-12", payment: "cash", card_id: null, debt_id: "d1", debt_installment_number: 4 });
  const depois = dividasDoMes(d, d.debts, "2027-01");
  assert.deepEqual(depois.dividas.map((x) => x.debt.name), ["Dívida avulsa"]);
  // pagamento parcial deixa só o que falta
  d.entries[d.entries.length - 1].amount_cents = 5000;
  assert.equal(dividasDoMes(d, d.debts, "2027-01").dividas.find((x) => x.number === 4)!.cents, 10000);
});

test("gastos no cartão: por cartão, por categoria e fatia do mês", () => {
  const d = base();
  entrada(d, { amount_cents: 30000, date: "2026-12-02", category: "Mercado" });
  entrada(d, { amount_cents: 10000, date: "2026-12-03", category: "Lazer" });
  entrada(d, { amount_cents: 20000, date: "2026-12-04", payment: "cash", card_id: null, category: "Moradia" });
  entrada(d, { amount_cents: 9999, date: "2026-12-05", status: "pending_review" });
  const r = gastosNoCartao(d, "2026-12");
  assert.equal(r.total, 40000);
  assert.equal(r.count, 2);
  assert.equal(r.gastosDoMes, 60000);
  assert.deepEqual(r.categorias.map((c) => c.name), ["Mercado", "Lazer"]);
  assert.equal(r.porCartao[0].total, 40000);
});

test("comprometido do mês soma faturas, contas pendentes e parcelas de dívida", () => {
  const d = base();
  d.debts = [{ id: "d1", home_id: d.home.id, owner_id: d.cards[0].owner_id, shared: false, name: "Empréstimo", creditor: "Banco",
    balance_cents: 90000, due_date: null, area: "household", installment_count: 6, installment_cents: 15000, first_due_date: "2026-10-15" } as Debt];
  entrada(d, { amount_cents: 30000, date: "2026-11-02", installments: 3 });
  entrada(d, { amount_cents: 8000, date: "2027-01-05", payment: "cash", card_id: null, status: "pending", due_date: "2027-01-20" });
  const r = comprometidoDoMes(d, d.debts, "2027-01");
  assert.equal(r.dividas, 15000);
  assert.equal(r.contas, 8000);
  assert.equal(r.faturasParceladas, 10000);
  assert.equal(r.total, r.faturas + 8000 + 15000);
  assert.ok(r.faturas >= 10000);
});
