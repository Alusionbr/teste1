import assert from "node:assert/strict";
import test from "node:test";
import {
  agruparAchados,
  dataComSemana,
  divisaoDoLancamento,
  ehConsumo,
  gastosPorDiaDaSemana,
  inconsistencias,
  insights,
  lerValor,
  observacoesDoLancamento,
  periodoAuditoria,
  proximoDiaUtil,
  quemPagouACasa,
} from "./auditoria.ts";
import type { Card, Data, Entry, Recurring } from "./model.ts";

let seq = 0;
const gasto = (over: Partial<Entry> & { recurring_id?: string; recurring_month?: string } = {}): Entry => ({
  id: `e${++seq}`,
  home_id: "casa",
  owner_id: "admin",
  shared: true,
  description: "Padaria",
  payee: null,
  amount_cents: 2000,
  date: "2026-12-05",
  due_date: null,
  kind: "expense",
  category: "Mercado",
  subcategory: null,
  area: "household",
  status: "paid",
  payment: "cash",
  card_id: null,
  account_id: "conta",
  target_account_id: null,
  debt_id: null,
  installments: 1,
  invoice_month: null,
  first_invoice_month: null,
  source_ref: null,
  ...over,
});

const cartao: Card = { id: "card", home_id: "casa", owner_id: "admin", shared: true, name: "Cartão Azul", limit_cents: null, closing_day: 3, due_day: 10 };

const base = (entries: Entry[], extra: Partial<Data> = {}): Data => ({
  home: { id: "casa", name: "Casa", owner_id: "admin", budget_cents: 0 },
  members: [
    { home_id: "casa", user_id: "admin", display_name: "Beto", role: "admin", active: true, permissions: {} as never, password_change_required: false },
    { home_id: "casa", user_id: "esposa", display_name: "Ana", role: "member", active: true, permissions: {} as never, password_change_required: false },
  ],
  accounts: [{ id: "conta", home_id: "casa", owner_id: "admin", shared: true, name: "Conta", area: "household", opening_cents: null, balance_date: null }],
  account_balance_checks: [],
  cards: [cartao],
  invoice_alignments: [],
  invoice_alignment_exceptions: [],
  category_presets: [],
  entries,
  debts: [],
  goals: [],
  pantry: [],
  shopping: [],
  documents: [],
  audit: [],
  recurring: [],
  reminders: [],
  ...extra,
});

const dezembro = { start: "2026-12-01", end: "2026-12-31" };

test("mostra o dia da semana junto da data", () => {
  assert.equal(dataComSemana("2026-12-24"), "qui, 24/12/2026");
  assert.equal(dataComSemana("2026-12-27"), "dom, 27/12/2026");
  assert.equal(dataComSemana("errada"), "errada");
});

test("vencimento no fim de semana passa para segunda", () => {
  assert.equal(proximoDiaUtil("2026-12-27"), "2026-12-28");
  assert.equal(proximoDiaUtil("2026-12-26"), "2026-12-28");
  assert.equal(proximoDiaUtil("2026-12-24"), "2026-12-24");
});

test("período de 3 meses termina no fim do mês escolhido", () => {
  assert.deepEqual(periodoAuditoria("3m", "2026-12", []), { start: "2026-10-01", end: "2026-12-31" });
  assert.deepEqual(periodoAuditoria("month", "2026-02", []), { start: "2026-02-01", end: "2026-02-28" });
});

test("gastos por dia da semana separam o consumo e comparam pela quantidade de dias", () => {
  const rows = [
    gasto({ date: "2026-12-05", amount_cents: 10000, category: "Mercado" }), // sábado
    gasto({ date: "2026-12-12", amount_cents: 5000, category: "Lazer" }), // sábado
    gasto({ date: "2026-12-07", amount_cents: 3000 }), // segunda
    gasto({ date: "2026-12-07", amount_cents: 900000, description: "Parcelamento cartão", subcategory: null, category: "Dívidas" }),
    gasto({ date: "2026-12-08", amount_cents: 4000, kind: "card_payment", category: "Fatura" }),
  ];
  const dias = gastosPorDiaDaSemana(rows, dezembro);
  assert.equal(dias[0].nome, "segunda");
  const sabado = dias.find((d) => d.dia === 6)!;
  assert.equal(sabado.total, 15000);
  assert.equal(sabado.quantidade, 2);
  assert.equal(sabado.ocorrencias, 4);
  assert.equal(sabado.mediaPorDia, 3750);
  assert.equal(sabado.categoriaPrincipal, "Mercado");
  assert.equal(dias.find((d) => d.dia === 1)!.total, 3000, "dívida e pagamento de fatura ficam fora");
  assert.ok(Math.abs(dias.reduce((s, d) => s + d.parte, 0) - 1) < 1e-9);
});

test("juros, anuidade e sobra de fatura não contam como consumo", () => {
  assert.equal(ehConsumo(gasto({ description: "Juros", category: "Taxas bancárias" })), false);
  assert.equal(ehConsumo(gasto({ description: "Anuidade", category: "Impostos" })), false);
  assert.equal(ehConsumo(gasto({ description: "Juros + Sobra do mês anterior", category: "Dívidas" })), false);
  assert.equal(ehConsumo(gasto({ description: "Atacadão" })), true);
  assert.equal(ehConsumo(gasto({ status: "pending_review" })), false);
});

test("junta as observações escritas entre parênteses, depois de obs: e no campo de onde foi", () => {
  assert.deepEqual(observacoesDoLancamento(gasto({ description: "Streaming (metade é do meu irmão)" })), ["metade é do meu irmão"]);
  assert.deepEqual(observacoesDoLancamento(gasto({ description: "Gás obs: troca do botijão" })), ["troca do botijão"]);
  assert.deepEqual(observacoesDoLancamento(gasto({ payee: "R$40,00 (valor que ficou do mês anterior)" })), ["R$40,00 (valor que ficou do mês anterior)"]);
  assert.deepEqual(observacoesDoLancamento(gasto({ payee: "Atacadão" })), [], "nome de loja não é observação");
});

test("lê os valores escritos em reais", () => {
  assert.equal(lerValor("508,44"), 50844);
  assert.equal(lerValor("1.250,00"), 125000);
  assert.equal(lerValor("55"), 5500);
  assert.equal(lerValor("abc"), null);
});

test("divisão: metade é de outra pessoa", () => {
  const d = divisaoDoLancamento(gasto({ description: "Streaming (Metade é da minha tia)", amount_cents: 7190 }))!;
  assert.equal(d.outros_cents, 3595);
  assert.equal(d.casa_cents, 3595);
  assert.equal(d.quem, "tia");
  assert.equal(d.soma_ok, true);
});

test("divisão: valor escrito na observação é a parte de quem foi citado", () => {
  const a = divisaoDoLancamento(gasto({ description: "Show infantil (R$55 Vó e Lia)", amount_cents: 16500 }))!;
  assert.equal(a.outros_cents, 5500);
  assert.equal(a.casa_cents, 11000);
  assert.equal(a.quem, "Vó e Lia");
  const b = divisaoDoLancamento(gasto({ description: "Impressora (R$508,44 parte da minha mãe)", amount_cents: 101688 }))!;
  assert.equal(b.outros_cents, 50844);
  assert.equal(b.quem, "mãe");
});

test("divisão: dividido entre 3 deixa um terço para a casa", () => {
  const d = divisaoDoLancamento(gasto({ description: "Churrasco (dividido entre 3)", amount_cents: 9000 }))!;
  assert.equal(d.casa_cents, 3000);
  assert.equal(d.outros_cents, 6000);
});

test("sobra do mês anterior escrita com R$ não vira divisão", () => {
  assert.equal(divisaoDoLancamento(gasto({ description: "Juros + Sobra", payee: "R$962,41 (valor que não foi pago no mês anterior)", amount_cents: 137585 })), null);
  assert.equal(divisaoDoLancamento(gasto({ description: "Padaria" })), null);
});

test("divisão que não soma vira inconsistência", () => {
  const data = base([gasto({ description: "Presente (R$500 parte do Leo)", amount_cents: 30000 })]);
  const achados = inconsistencias(data, dezembro, "2026-12-24");
  assert.ok(achados.some((a) => a.tipo === "divisao"));
});

test("simula meio a meio dos gastos da casa entre quem pagou", () => {
  const data = base([
    gasto({ owner_id: "admin", amount_cents: 30000 }),
    gasto({ owner_id: "esposa", amount_cents: 10000 }),
    gasto({ owner_id: "esposa", amount_cents: 5000, area: "personal" }),
  ]);
  const r = quemPagouACasa(data, dezembro);
  assert.equal(r.total, 40000);
  assert.equal(r.metade, 20000);
  assert.equal(r.pessoas[0].nome, "Beto");
  assert.equal(r.diferenca, 10000);
});

test("acha repetidos com centavo de diferença e entre cartões", () => {
  const data = base([
    gasto({ description: "Roupas", amount_cents: 13985, date: "2026-12-10" }),
    gasto({ description: "Loja de roupa", amount_cents: 13986, date: "2026-12-10" }),
    gasto({ description: "Pijama", amount_cents: 7878, date: "2026-12-11", payment: "card", card_id: "card", account_id: null }),
    gasto({ description: "Pijama", amount_cents: 7878, date: "2026-12-11", payment: "card", card_id: "outro", account_id: null }),
    gasto({ description: "Delivery Bom", amount_cents: 6464, date: "2026-12-01" }),
    gasto({ description: "Delivery bom", amount_cents: 6464, date: "2026-12-20" }),
  ]);
  const rep = inconsistencias(data, dezembro, "2026-12-24").filter((a) => a.tipo === "repetido");
  assert.equal(rep.length, 3);
  assert.equal(rep.filter((a) => a.nivel === "media").length, 2);
  assert.equal(rep.filter((a) => a.nivel === "baixa").length, 1);
});

test("assinatura mensal com o mesmo valor não é repetida", () => {
  const data = base([
    gasto({ description: "Netflix", subcategory: "Streaming", amount_cents: 4490, date: "2026-11-21" }),
    gasto({ description: "Netflix", subcategory: "Streaming", amount_cents: 4490, date: "2026-12-21" }),
  ]);
  assert.equal(inconsistencias(data, { start: "2026-11-01", end: "2026-12-31" }, "2026-12-24").filter((a) => a.tipo === "repetido").length, 0);
});

test("aponta categoria vazia, categoria provável errada, ruído do PDF e falta de conta", () => {
  const data = base([
    gasto({ id: "a", description: "Cabo", category: "Outros" }),
    gasto({ id: "b", description: "Vacina do filho", category: "Mercado" }),
    gasto({ id: "c", description: "MERCADO X <PARSED TEXT FOR PAGE: 4 / 9> 123456-0" }),
    gasto({ id: "d", description: "Camisa", category: "Roupas", account_id: null }),
  ]);
  const ids = inconsistencias(data, dezembro, "2026-12-24").map((a) => a.id);
  assert.ok(ids.includes("categoria:a"));
  assert.ok(ids.includes("categoria:b"));
  assert.ok(ids.includes("descricao:c"));
  assert.ok(ids.includes("conta:d"));
});

test("valor fora do normal para a categoria", () => {
  const data = base([
    ...[1500, 1800, 2000, 2200].map((v) => gasto({ category: "Outros gastos", amount_cents: v * 10 })),
    gasto({ id: "grande", description: "Transferência ao parente", category: "Outros gastos", amount_cents: 469466 }),
  ]);
  assert.ok(inconsistencias(data, dezembro, "2026-12-24").some((a) => a.id === "valor:grande"));
});

test("conta a pagar vencida e data futura marcada como paga", () => {
  const data = base([
    gasto({ id: "v", description: "Colégio", status: "pending", due_date: "2026-12-10" }),
    gasto({ id: "f", description: "Pix", date: "2026-12-30", status: "paid" }),
  ]);
  const achados = inconsistencias(data, dezembro, "2026-12-24");
  assert.equal(achados.find((a) => a.id === "vencido:v")?.nivel, "alta");
  assert.ok(achados.some((a) => a.id === "data:f"));
  assert.equal(achados[0].nivel, "alta", "os mais graves vêm primeiro");
});

test("fatura vencida sem pagamento, paga com atraso e paga a mais", () => {
  const compra = gasto({ id: "compra", description: "Atacadão", payment: "card", card_id: "card", account_id: null, amount_cents: 50000, date: "2026-11-20", first_invoice_month: "2026-12" });
  const semPagamento = base([compra]);
  const vencida = inconsistencias(semPagamento, dezembro, "2026-12-24").find((a) => a.tipo === "fatura");
  assert.equal(vencida?.nivel, "alta");
  assert.equal(vencida?.valor_cents, 50000);

  const atrasado = base([compra, gasto({ kind: "card_payment", card_id: "card", invoice_month: "2026-12", amount_cents: 50000, date: "2026-12-22", category: "Fatura" })]);
  const lista = inconsistencias(atrasado, dezembro, "2026-12-24").filter((a) => a.tipo === "fatura");
  assert.equal(lista.length, 1);
  assert.match(lista[0].titulo, /12 dia\(s\) depois/);

  const aMais = base([compra, gasto({ kind: "card_payment", card_id: "card", invoice_month: "2026-12", amount_cents: 60000, date: "2026-12-09", category: "Fatura" })]);
  assert.ok(inconsistencias(aMais, dezembro, "2026-12-24").some((a) => a.id.startsWith("fatura-mais:")));
});

test("conta fixa lançada pelo gerador do banco (recurring_id) não aparece como faltando", () => {
  const fixa: Recurring = { id: "aluguel", home_id: "casa", owner_id: "admin", shared: true, name: "Aluguel", amount_cents: 70000, category: "Moradia", area: "household", day: 15, start_month: "2026-12" };
  const semLancamento = base([], { recurring: [fixa] });
  assert.equal(inconsistencias(semLancamento, dezembro, "2026-12-24").filter((a) => a.tipo === "fixa").length, 1);
  const pelaColuna = base([gasto({ description: "Aluguel", recurring_id: "aluguel", recurring_month: "2026-12", status: "pending", due_date: "2026-12-30" })], { recurring: [fixa] });
  assert.equal(inconsistencias(pelaColuna, dezembro, "2026-12-24").filter((a) => a.tipo === "fixa").length, 0);
  const antesDoDia = base([], { recurring: [fixa] });
  assert.equal(inconsistencias(antesDoDia, dezembro, "2026-12-10").filter((a) => a.tipo === "fixa").length, 0);
});

test("conta com saldo negativo", () => {
  const data = base([], { accounts: [{ id: "neg", home_id: "casa", owner_id: "admin", shared: true, name: "Corrente", area: "household", opening_cents: null, balance_date: null, current_balance_cents: -512000 }] });
  assert.equal(inconsistencias(data, dezembro, "2026-12-24").find((a) => a.tipo === "saldo")?.valor_cents, 512000);
});

test("agrupa por tipo com o nível mais grave do grupo", () => {
  const data = base([
    gasto({ description: "Cabo", category: "Outros" }),
    gasto({ description: "Vacina", category: "Mercado" }),
  ]);
  const grupos = agruparAchados(inconsistencias(data, dezembro, "2026-12-24"));
  const categoria = grupos.find((g) => g.tipo === "categoria")!;
  assert.equal(categoria.itens.length, 2);
  assert.equal(categoria.nivel, "media");
});

test("insights trazem números e separam consumo de dívida", () => {
  const data = base([
    gasto({ amount_cents: 10000, category: "Mercado" }),
    gasto({ description: "Juros", category: "Taxas bancárias", amount_cents: 2000 }),
    gasto({ description: "Parcelamento cartão", category: "Dívidas", amount_cents: 50000 }),
  ]);
  const lista = insights(data, dezembro, "2026-12-24");
  const primeiro = lista.find((i) => i.titulo.startsWith("Gasto lançado"))!;
  assert.match(primeiro.texto, /R\$\s100,00/);
  assert.ok(lista.some((i) => i.titulo === "Juros e taxas"));
  assert.ok(lista.some((i) => /dia que mais gasta/.test(i.titulo)));
  assert.ok(lista.some((i) => i.titulo === "Sem entradas lançadas"));
});
