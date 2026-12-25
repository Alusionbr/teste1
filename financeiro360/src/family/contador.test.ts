import assert from "node:assert/strict";
import test from "node:test";
import { assistantPlan } from "./assistant.ts";
import { conferirMes, explicarMes, repetidosDoMes, type Explicacao, type GrupoId } from "./contador.ts";
import { demoData } from "./demo.ts";
import type { Data, Entry } from "./model.ts";

const base = { home_id: "h", owner_id: "u", shared: true };
const lanc = (id: string, extra: Partial<Entry> = {}): Entry => ({
  ...base, id, description: id, amount_cents: 10000, date: "2026-11-05", due_date: null, kind: "expense", category: "Mercado",
  area: "household", status: "paid", payment: "cash", card_id: null, account_id: "a", target_account_id: null, debt_id: null,
  installments: 1, invoice_month: null, source_ref: null, ...extra,
});
const receita = (id: string, extra: Partial<Entry> = {}) => lanc(id, { kind: "income", category: "Salário", area: "personal", ...extra });
const dados = (entries: Entry[], extra: Partial<Data> = {}): Data => ({ ...demoData(),
  cards: [{ ...base, id: "c", name: "Cartão", limit_cents: null, closing_day: 10, due_day: 17 }],
  accounts: [{ ...base, id: "a", name: "Conta", area: "household", opening_cents: 50000, balance_date: "2026-10-01" }],
  invoice_alignments: [], invoice_alignment_exceptions: [], debts: [], recurring: [], entries, ...extra });
const HOJE = "2026-12-20";
const conferir = (d: Data, month = "2026-11", extra: Partial<Parameters<typeof conferirMes>[2]> = {}) => {
  const plano = assistantPlan(d, HOJE);
  return conferirMes(d, month, { hoje: HOJE, vencidas: [...plano.obligations, ...plano.stale, ...plano.unconfirmed], podeCorrigir: () => true, ...extra });
};
const itens = (c: ReturnType<typeof conferirMes>, id: GrupoId) => c.grupos.find((g) => g.id === id)?.itens || [];
const texto = (e: Explicacao) => e.frases.map((f) => f.map((t) => typeof t === "string" ? t : `R$${t.cents / 100}`).join("")).join("\n");

test("contador: mês completo não tem nada a apontar", () => {
  const c = conferir(dados([receita("salario"), lanc("mercado")]));
  assert.equal(c.abertos, 0);
  assert.deepEqual(c.grupos, []);
  assert.equal(c.emOrdem.length, 7);
});
test("contador: mês terminado com gasto e sem receita é apontado; mês em andamento não", () => {
  assert.equal(itens(conferir(dados([lanc("mercado")])), "receita").length, 1);
  const atual = conferir(dados([lanc("mercado", { date: "2026-12-05" })]), "2026-12");
  assert.equal(itens(atual, "receita").length, 0);
  assert.ok(!atual.emOrdem.includes("Receita lançada"), "não diz que a receita está em ordem antes de o mês acabar");
});
test("contador: receita a receber ou em revisão não conta como recebida", () => {
  assert.equal(itens(conferir(dados([lanc("m"), receita("r", { status: "pending" })])), "receita").length, 1);
  assert.equal(itens(conferir(dados([lanc("m"), receita("r", { status: "pending_review" })])), "receita").length, 1);
});
test("contador: fatura e conta vencidas aparecem no mês do vencimento", () => {
  const d = dados([receita("r"), lanc("compra", { payment: "card", card_id: "c", account_id: null }), lanc("luz", { status: "pending", due_date: "2026-11-20" })]);
  assert.deepEqual(itens(conferir(d), "vencidas").map((i) => [i.obligation!.kind, i.cents]).sort(), [["bill", 10000], ["card", 10000]]);
  assert.equal(itens(conferir(d, "2026-12"), "vencidas").length, 0);
  const paga = lanc("pag", { kind: "card_payment", card_id: "c", invoice_month: "2026-11", date: "2026-11-17" });
  assert.deepEqual(itens(conferir({ ...d, entries: [...d.entries, paga] }), "vencidas").map((i) => i.obligation!.kind), ["bill"]);
});
test("contador: categoria a revisar, \"Outros\" e gasto sem conta caem no grupo certo", () => {
  const c = conferir(dados([receita("r"),
    lanc("t", { kind: "transfer", category: "Origem a confirmar", target_account_id: "b" }),
    lanc("f", { category: "Família — revisar" }), lanc("rev", { status: "pending_review" }),
    lanc("o", { category: "Outros" }), lanc("s", { account_id: null }), lanc("outros-nome", { category: "Outros cursos" })]));
  assert.deepEqual(itens(c, "origem").map((i) => i.titulo).sort(), ["f", "rev", "t"]);
  assert.deepEqual(itens(c, "outros").map((i) => i.titulo), ["o"]);
  assert.deepEqual(itens(c, "sem-conta").map((i) => i.titulo), ["s"]);
});
test("contador: repetido exige tudo igual; conta, valor ou descrição diferente não é cópia", () => {
  const par = [lanc("1", { description: "Pix João" }), lanc("2", { description: "pix joao " })];
  assert.deepEqual(repetidosDoMes(par).map((g) => g.length), [2]);
  for (const extra of [{ amount_cents: 1 }, { account_id: "b" }, { description: "x" }, { date: "2026-11-06" }, { owner_id: "z" }])
    assert.equal(repetidosDoMes([par[0], { ...par[1], ...extra }]).length, 0, JSON.stringify(extra));
});
test("contador: \"está certo\" tira o ponto e ele volta se o lançamento mudar", () => {
  const d = dados([receita("r"), lanc("o", { category: "Outros" })]);
  const chave = itens(conferir(d), "outros")[0].chave;
  const c = conferir(d, "2026-11", { confirmados: new Set([chave]) });
  assert.deepEqual([c.abertos, c.confirmados.length], [0, 1]);
  const mudou = dados([receita("r"), lanc("o", { category: "Outros", amount_cents: 99900 })]);
  assert.equal(conferir(mudou, "2026-11", { confirmados: new Set([chave]) }).abertos, 1);
});
test("contador: só aponta o que a pessoa pode corrigir", () => {
  const c = conferir(dados([receita("r"), lanc("o", { category: "Outros", owner_id: "outra" })]), "2026-11", { podeCorrigir: (r) => r.owner_id === "u" });
  assert.equal(c.abertos, 0);
});
test("contador: compra em outra fatura some quando já foi conferida", () => {
  const d = dados([receita("r"), lanc("x", { payment: "card", card_id: "c", account_id: null, first_invoice_month: "2026-12" })]);
  assert.equal(itens(conferir(d), "fatura").length, 1);
  assert.equal(itens(conferir(d, "2026-11", { faturasConferidas: new Set(["x"]) }), "fatura").length, 0);
});
test("contador: conta e dívida sem saldo são cadastro e não contam como ponto do mês", () => {
  const d = dados([receita("r")], { accounts: [{ ...base, id: "a", name: "Conta", area: "household", opening_cents: null, balance_date: null }],
    debts: [{ ...base, id: "d", name: "Empréstimo", creditor: "Banco", balance_cents: null, due_date: null, area: "household" }] });
  const c = conferir(d);
  assert.deepEqual([c.abertos, itens(c, "contas").length, itens(c, "dividas").length], [0, 1, 1]);
});
test("contador: explica entrada, saída, sobra e comparação com o mês anterior", () => {
  const e = explicarMes(dados([receita("r", { amount_cents: 100000 }), receita("v", { amount_cents: 20000, area: "business" }),
    lanc("aluguel", { amount_cents: 60000, category: "Moradia" }), lanc("compra", { payment: "card", card_id: "c", account_id: null, amount_cents: 15000 }),
    lanc("antigo", { date: "2026-10-31", amount_cents: 50000 })]), "2026-11", HOJE);
  assert.deepEqual([e.entrou, e.saiu, e.sobrou, e.gastos], [120000, 60000, 60000, 75000]);
  const t = texto(e);
  assert.match(t, /Em novembro\/2026, R\$200 do que entrou veio da Empresa\./);
  assert.match(t, /mais pesou nos gastos: Moradia \(R\$600\) e Mercado \(R\$150\)\./);
  assert.match(t, /Os gastos ficaram R\$250 acima de outubro\/2026\./);
  assert.match(t, /mais aumentou foi Moradia \(mais R\$600\) e o que mais diminuiu foi Mercado \(menos R\$350\)\./);
});
test("contador: mês em andamento compara só até o mesmo dia", () => {
  const e = explicarMes(dados([lanc("a", { date: "2026-12-05" }), lanc("b", { date: "2026-11-05", amount_cents: 4000 }), lanc("c", { date: "2026-11-28", amount_cents: 90000 })]), "2026-12", HOJE);
  assert.match(texto(e), /Os gastos ficaram R\$60 acima de novembro\/2026 até o dia 20\./);
});
test("contador: estorno abate, dívida antiga não é gasto e transferência não é resultado", () => {
  const cartao = { payment: "card" as const, card_id: "c", account_id: null };
  const e = explicarMes(dados([lanc("compra", cartao), lanc("volta", { ...cartao, kind: "card_refund", invoice_month: "2026-11", amount_cents: 3000 }),
    lanc("velha", { ...cartao, invoice_debt: true, amount_cents: 80000 }),
    lanc("t", { kind: "transfer", target_account_id: "b", category: "Origem a confirmar", amount_cents: 5000 })]), "2026-11", HOJE);
  assert.deepEqual([e.gastos, e.saiu, e.entrou], [7000, 0, 0]);
  assert.match(texto(e), /R\$50 em transferências sem origem definida/);
});
test("contador: mês vazio não inventa explicação", () => {
  const e = explicarMes(dados([]), "2026-11", HOJE);
  assert.deepEqual([e.temMovimento, e.frases.length], [false, 0]);
  assert.deepEqual(conferir(dados([])).emOrdem, []);
});
