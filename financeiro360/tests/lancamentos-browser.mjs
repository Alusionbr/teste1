// Teste de ponta a ponta dos lançamentos, só com os dados fictícios da demonstração.
// Cria, edita e exclui cada tipo pelos formulários de verdade e confere Dinheiro, Cartões e Início.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const num = (texto) => {
  const m = String(texto).replace(/\s/g, "").match(/(-?)R\$(-?)([\d.]+),(\d{2})/);
  assert.ok(m, `valor não encontrado em: ${texto}`);
  return (m[1] || m[2] ? -1 : 1) * Number(m[3].replace(/\./g, "") + m[4]);
};
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(5000);
const erros = [];
page.on("pageerror", (e) => erros.push(e.message));
const dialogos = [];
let respostaDialogo = true;
page.on("dialog", async (d) => { dialogos.push(d.message()); respostaDialogo ? await d.accept() : await d.dismiss(); });
await page.route("**/*", (route) => new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort());
await page.goto(url);
await page.getByRole("button", { name: "Explorar demonstração" }).click();

const ir = async (destino) => {
  await page.evaluate((p) => {
    const b = document.createElement("button");
    b.dataset.action = "nav"; b.dataset.page = p;
    document.querySelector("#app").appendChild(b); b.click();
  }, destino);
  await page.waitForTimeout(100);
};
// abre qualquer formulário pelo mesmo caminho dos botões da tela
const abrir = async (acao, id = "") => {
  await page.evaluate(([a, i]) => {
    const b = document.createElement("button");
    b.dataset.action = a; if (i) b.dataset.id = i; b.id = "abrir-teste";
    document.querySelector("#app").appendChild(b); b.click();
  }, [acao, id]);
  await page.locator("dialog form").first().waitFor();
};
const form = () => page.locator("dialog form").first();
const campo = (nome) => form().locator(`[name="${nome}"]`);
const salvar = async () => { await form().locator('button[type="submit"]').first().click(); await page.waitForTimeout(150); };
const fechaSeAberto = async () => { if (await page.locator("dialog").count()) { await page.locator('dialog [data-action="close"]').last().click(); await page.waitForTimeout(60); } };
const aviso = async () => (await page.locator("dialog .notice").count()) ? (await page.locator("dialog .notice").first().innerText()) : "";

async function preencher(v) {
  if (v.kind) await campo("kind").selectOption(v.kind);
  if (v.payment) await campo("payment").selectOption(v.payment);
  if (v.card_id) await campo("card_id").selectOption(v.card_id);
  if (v.date !== undefined) await campo("date").fill(v.date);
  if (v.amount !== undefined) await campo("amount").fill(v.amount);
  if (v.installments !== undefined) await campo("installments").fill(String(v.installments));
  if (v.basis) await campo("installment_basis").selectOption(v.basis);
  if (v.first_invoice_month) await campo("first_invoice_month").selectOption(v.first_invoice_month);
  if (v.description !== undefined) await campo("description").fill(v.description);
  if (v.category !== undefined) await campo("category").selectOption(v.category);
  if (v.area) await campo("area").selectOption(v.area);
  if (v.status) { await form().locator("details").evaluateAll((d) => d.forEach((x) => { x.open = true; })); await campo("status").selectOption(v.status); }
  if (v.account_id !== undefined && v.payment !== "card") await campo("account_id").selectOption(v.account_id);
  if (v.target_account_id !== undefined) await campo("target_account_id").selectOption(v.target_account_id);
  if (v.debt_id !== undefined) await campo("debt_id").selectOption(v.debt_id);
  if (v.invoice_month) await campo("invoice_month").selectOption(v.invoice_month);
}

// leituras na tela
async function dinheiro() {
  // o mês de referência é global e pode ter mudado (ex.: depois de pagar fatura na tela de cartões): volta para o mês atual
  await page.evaluate(() => { const b = document.createElement("button"); b.dataset.action = "shift-month"; b.dataset.dir = "0"; document.querySelector("#app").appendChild(b); b.click(); });
  await ir("entries");
  const caixas = await page.locator(".entry-overview > div").allInnerTexts();
  const pega = (rotulo) => num(caixas.find((t) => t.includes(rotulo)));
  return { gastos: pega("Gastos lançados"), entrou: pega("Entrou"), saiu: pega("Saiu das contas") };
}
async function saldoConta() {
  await ir("overview");
  const bloco = page.locator(".account-cash-card").filter({ hasText: "Conta pessoal" }).first();
  return num(await bloco.locator("strong").first().innerText());
}
async function linhasDe(texto) {
  await page.evaluate(() => { const b = document.createElement("button"); b.dataset.action = "shift-month"; b.dataset.dir = "0"; document.querySelector("#app").appendChild(b); b.click(); });
  await ir("entries"); await page.locator('input[name="search"]').fill(texto); await page.waitForTimeout(80); return page.locator(".entry-list, .entry-panel").first().innerText(); }
const limparBusca = async () => { await page.locator('input[name="search"]').fill(""); };

const hoje = hojeIso();
const antes0 = await dinheiro();
const saldo0 = await saldoConta();

// 1) Gasto no Pix: sai da conta
await ir("overview");
await abrir("add-entry");
await preencher({ kind: "expense", payment: "cash", amount: "100,00", description: "LT pix 100", date: hoje, category: "Mercado", account_id: "demo-account" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou o gasto Pix: ${await aviso()}`);
let d1 = await dinheiro();
assert.equal(d1.gastos - antes0.gastos, 10000, "gasto Pix entra em Gastos lançados");
assert.equal(d1.saiu - antes0.saiu, 10000, "gasto Pix sai da conta");
assert.equal(await saldoConta(), saldo0 - 10000, "saldo da conta cai o valor do Pix");

// 2) Gasto no cartão à vista: conta no gasto, não mexe no saldo, não conta como saída da conta
await ir("overview");
await abrir("add-entry");
await preencher({ kind: "expense", payment: "card", card_id: "demo-card", amount: "50,00", description: "LT cartao avista", date: hoje, category: "Lazer" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou gasto no cartão: ${await aviso()}`);
let d2 = await dinheiro();
assert.equal(d2.gastos - d1.gastos, 5000);
assert.equal(d2.saiu - d1.saiu, 0, "compra no cartão não sai da conta antes de pagar a fatura");
assert.equal(await saldoConta(), saldo0 - 10000);

// 3) Cartão parcelado em 3x, informando o total
await ir("overview");
await abrir("add-entry");
await preencher({ kind: "expense", payment: "card", card_id: "demo-card", amount: "300,00", installments: 3, basis: "total", description: "LT cartao 3x total", date: hoje, category: "Lazer" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou 3x: ${await aviso()}`);
let d3 = await dinheiro();
assert.equal(d3.gastos - d2.gastos, 30000, "parcelado: o total da compra entra uma vez só");

// 4) Cartão parcelado em 3x, informando o valor de cada parcela (100 x 3 = 300)
await ir("overview");
await abrir("add-entry");
await preencher({ kind: "expense", payment: "card", card_id: "demo-card", amount: "100,00", installments: 3, basis: "each", description: "LT cartao 3x cada", date: hoje, category: "Lazer" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou 3x cada: ${await aviso()}`);
let d4 = await dinheiro();
assert.equal(d4.gastos - d3.gastos, 30000, "parcela informada × 3 = total");

// 5) Conta a pagar: aparece como pendente e não sai da conta
await ir("overview");
await abrir("add-payable");
await preencher({ amount: "80,00", description: "LT conta a pagar", date: hoje, category: "Contas da casa" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a conta a pagar: ${await aviso()}`);
let d5 = await dinheiro();
assert.equal(d5.saiu - d4.saiu, 0, "conta a pagar ainda não saiu da conta");
assert.match(await linhasDe("LT conta a pagar"), /LT conta a pagar/);
await limparBusca();

// 6) Receita
await ir("overview");
await abrir("add-income");
await preencher({ amount: "1000,00", description: "LT receita", date: hoje, category: "Salário", account_id: "demo-account" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a receita: ${await aviso()}`);
let d6 = await dinheiro();
assert.equal(d6.entrou - d5.entrou, 100000);
assert.equal(d6.gastos - d5.gastos, 0, "receita não é gasto");
assert.equal(await saldoConta(), saldo0 - 10000 + 100000);

// 7) Pagamento de fatura: baixa a fatura e o saldo, sem virar gasto
// o cartão de demonstração fecha dia 10 e vence dia 17 do mesmo mês: a compra de hoje cai na fatura do mês seguinte quando passou do dia 10
const [ano, mes, dia] = hoje.split("-").map(Number);
const mesFatura = dia > 10 ? new Date(Date.UTC(ano, mes, 1)).toISOString().slice(0, 7) : hoje.slice(0, 7);
await ir("cards");
await page.evaluate((m) => { const b = document.createElement("button"); b.dataset.action = "cards-go-month"; b.dataset.month = m; document.querySelector("#app").appendChild(b); b.click(); }, mesFatura);
await page.waitForTimeout(150);
const textoCartoes0 = await page.locator("main").innerText();
await abrir("card-payment", "demo-card");
assert.equal(await campo("invoice_month").inputValue(), mesFatura);
const valorSugerido = await campo("amount").inputValue();
assert.ok(valorSugerido && num(`R$ ${valorSugerido}`) > 0, "o formulário sugere o valor que falta da fatura");
const faturaSugerida = num(`R$ ${valorSugerido}`);
assert.equal(await campo("account_id").inputValue(), "demo-account", "com uma única conta, o pagamento de fatura já vem com ela escolhida");
await campo("amount").fill("40,00");
await campo("date").fill(hoje);
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou pagamento de fatura: ${await aviso()}`);
let d7 = await dinheiro();
assert.equal(d7.saiu - d6.saiu, 4000, "pagamento de fatura sai da conta");
assert.equal(d7.gastos - d6.gastos, 0, "pagamento de fatura não é gasto");
assert.equal(await saldoConta(), saldo0 - 10000 + 100000 - 4000);
await ir("cards");
const textoCartoes1 = await page.locator("main").innerText();
assert.notEqual(textoCartoes1, textoCartoes0, "a tela de cartões muda depois de pagar a fatura");
assert.ok(faturaSugerida >= 4000);

// 8) Pagamento de dívida (parcela do empréstimo fictício)
await abrir("debt-payment", "demo-debt");
assert.equal(num(`R$ ${await campo("amount").inputValue()}`), 25000, "sugere o valor da parcela");
await campo("date").fill(hoje);
assert.equal(await campo("account_id").inputValue(), "demo-account", "o pagamento de parcela também já vem com a conta");
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou pagamento de dívida: ${await aviso()}`);
let d8 = await dinheiro();
assert.equal(d8.saiu - d7.saiu, 25000);
assert.equal(d8.gastos - d7.gastos, 0, "pagamento de principal não é gasto");

// 9) Transferência: precisa de duas contas diferentes
await ir("accounts");
await abrir("add-account");
await campo("name").fill("LT conta B");
await campo("area").selectOption("personal");
await campo("opening").fill("0,00");
// o saldo-base já inclui o que aconteceu até a data dele: abre a conta alguns dias antes
const antes = new Date(); antes.setDate(antes.getDate() - 3);
await campo("date").fill(`${antes.getFullYear()}-${String(antes.getMonth() + 1).padStart(2, "0")}-${String(antes.getDate()).padStart(2, "0")}`);
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não criou a conta B: ${await aviso()}`);
await abrir("transfer");
await campo("amount").fill("200,00");
await campo("date").fill(hoje);
await campo("account_id").selectOption("demo-account");
const outras = await campo("target_account_id").locator("option").evaluateAll((o) => o.map((x) => ({ v: x.value, t: x.textContent })));
const destino = outras.find((o) => o.t.includes("LT conta B"));
assert.ok(destino, "a conta B aparece como destino");
await campo("target_account_id").selectOption(destino.v);
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a transferência: ${await aviso()}`);
let d9 = await dinheiro();
assert.equal(d9.gastos - d8.gastos, 0, "transferência não é gasto");
assert.equal(d9.entrou - d8.entrou, 0, "transferência não é receita");
assert.equal(await saldoConta(), saldo0 - 10000 + 100000 - 4000 - 25000 - 20000, "sai da conta de origem");
const saldoB = await (async () => { await ir("overview"); return num(await page.locator(".account-cash-card").filter({ hasText: "LT conta B" }).first().locator("strong").first().innerText()); })();
assert.equal(saldoB, 20000, "entra na conta de destino");

// 9b) com duas contas não há como adivinhar: a conta começa vazia e o pagamento só salva depois de escolher
await abrir("debt-payment", "demo-debt");
assert.equal(await campo("account_id").inputValue(), "", "com duas contas a escolha fica com a pessoa");
await campo("amount").fill("10,00");
await campo("date").fill(hoje);
await salvar();
assert.equal(await page.locator("dialog").count(), 1, "não salva sem escolher a conta");
assert.match(await aviso(), /Escolha de qual conta/);
await fechaSeAberto();

// 10) Erros de validação: nada pode ser salvo
const total = async () => { await ir("entries"); return Number((await page.locator(".entry-search span").innerText()).match(/\d+/)[0]); };
const antesN = await total();
const tenta = async (valores, esperado, abrirComo = "add-entry") => {
  await abrir(abrirComo);
  await preencher({ kind: "expense", payment: "cash", amount: "10,00", description: "LT invalido", date: hoje, category: "Outros", account_id: "demo-account", ...valores });
  await salvar();
  const msg = await aviso();
  const aberto = await page.locator("dialog").count();
  await fechaSeAberto();
  assert.ok(aberto === 1, `não devia ter salvo (${JSON.stringify(valores)})`);
  if (esperado) assert.match(msg, esperado, JSON.stringify(valores));
};
await ir("overview");
await tenta({ amount: "0,00" });
await tenta({ amount: "" });
await tenta({ amount: "abc" });
await tenta({ description: "" });
await tenta({ description: "   " });
await tenta({ date: "" });
await tenta({ category: "" });
await tenta({ payment: "card", card_id: "demo-card", installments: 0, amount: "10,00" });
await tenta({ payment: "card", card_id: "demo-card", installments: 49, amount: "10,00" });
assert.equal(await total(), antesN, "nenhum lançamento inválido foi salvo");

// 11) Aviso de duplicidade: recusar não salva, aceitar salva
await ir("overview");
respostaDialogo = false;
await abrir("add-entry");
await preencher({ kind: "expense", payment: "cash", amount: "100,00", description: "LT pix 100 repetido", date: hoje, category: "Mercado", account_id: "demo-account" });
await salvar();
assert.ok(dialogos.some((t) => t.includes("Já existe")), "avisa que já existe um lançamento parecido");
await fechaSeAberto();
assert.equal(await total(), antesN, "ao recusar o aviso nada é salvo");
respostaDialogo = true;

// 12) Editar: valor e descrição mudam, e os totais acompanham
await ir("entries");
await page.locator('input[name="search"]').fill("LT pix 100");
await page.locator('[data-action="edit-entry"]').first().evaluate((e) => e.click());
await form().waitFor();
await campo("amount").fill("120,00");
await campo("description").fill("LT pix editado");
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a edição: ${await aviso()}`);
const d10 = await dinheiro();
assert.equal(d10.gastos - d9.gastos, 2000, "editar de 100 para 120 soma 20 no gasto");
assert.equal(d10.saiu - d9.saiu, 2000);

// 13) Mudar a forma de pagamento de Pix para cartão ao editar: sai da conta e vai para a fatura
await ir("entries");
await page.locator('input[name="search"]').fill("LT pix editado");
await page.locator('[data-action="edit-entry"]').first().evaluate((e) => e.click());
await form().waitFor();
await campo("payment").selectOption("card");
await campo("card_id").selectOption("demo-card");
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a troca para cartão: ${await aviso()}`);
const d11 = await dinheiro();
assert.equal(d11.saiu - d10.saiu, -12000, "ao virar compra no cartão, deixa de sair da conta");
assert.equal(d11.gastos - d10.gastos, 0, "o gasto continua o mesmo");

// 14) Excluir: o gasto some dos totais
await ir("entries");
await page.locator('input[name="search"]').fill("LT pix editado");
await page.locator('[data-action="delete"]').first().evaluate((e) => e.click());
await page.waitForTimeout(150);
const d12 = await dinheiro();
assert.equal(d12.gastos - d11.gastos, -12000, "excluir tira o gasto dos totais");

// ---------- Parte 2: faturas, datas de fechamento e correções (usa 2028 para não misturar com a demonstração) ----------
const irMes = async (m) => page.evaluate((x) => { const b = document.createElement("button"); b.dataset.action = "cards-go-month"; b.dataset.month = x; document.querySelector("#app").appendChild(b); b.click(); }, m);
// lê "falta R$ …" da fatura do ciclo, no mesmo seletor que o formulário de pagamento mostra ao usuário
async function falta(cartao, ciclo) {
  await ir("cards");
  await irMes(ciclo); // o cartão demo-card vence no mesmo mês em que a fatura fecha
  await page.waitForTimeout(100);
  await abrir("card-payment", cartao);
  const texto = await campo("invoice_month").locator(`option[value="${ciclo}"]`).innerText();
  await fechaSeAberto();
  if (/sem compras/.test(texto)) return 0;
  const m = texto.match(/falta\s+(R\$\s*[\d.,]+)/);
  assert.ok(m, `rótulo inesperado: ${texto}`);
  return num(m[1]);
}
async function idDe(descricao, mes) {
  await ir("entries");
  if (mes) await irMes(mes);
  else await page.evaluate(() => { const b = document.createElement("button"); b.dataset.action = "shift-month"; b.dataset.dir = "0"; document.querySelector("#app").appendChild(b); b.click(); });
  await ir("entries");
  await page.locator('input[name="search"]').fill(descricao);
  await page.waitForTimeout(100);
  const id = await page.locator('[data-action="edit-entry"]').first().getAttribute("data-id");
  assert.ok(id, `lançamento não encontrado: ${descricao}`);
  return id;
}
async function compra(v) {
  await abrir("add-entry");
  await preencher({ kind: "expense", payment: "card", card_id: "demo-card", category: "Lazer", ...v });
  await salvar();
  assert.equal(await page.locator("dialog").count(), 0, `não salvou ${v.description}: ${await aviso()}`);
}

const base = { c05: await falta("demo-card", "2028-05"), c06: await falta("demo-card", "2028-06"), c07: await falta("demo-card", "2028-07"), c08: await falta("demo-card", "2028-08"), c09: await falta("demo-card", "2028-09") };
assert.deepEqual(Object.values(base), [0, 0, 0, 0, 0], "ciclos de 2028 começam vazios");

// A) a virada do fechamento: dia 10 ainda é a fatura do mês, dia 11 já é a seguinte
await compra({ amount: "100,00", description: "LT dia 10", date: "2028-05-10" });
await compra({ amount: "50,00", description: "LT dia 11", date: "2028-05-11" });
assert.equal(await falta("demo-card", "2028-05"), 10000, "compra no dia do fechamento fica na fatura que fecha");
assert.equal(await falta("demo-card", "2028-06"), 5000, "compra no dia seguinte vai para a próxima fatura");

// B) parcelamento com centavos que não dividem: a soma fecha e a diferença entre parcelas é de no máximo 1 centavo
await compra({ amount: "100,01", installments: 3, basis: "total", description: "LT 3x centavos", date: "2028-05-20" });
const b06 = await falta("demo-card", "2028-06"), b07 = await falta("demo-card", "2028-07"), b08 = await falta("demo-card", "2028-08");
const parcelas = [b06 - 5000, b07, b08];
assert.equal(parcelas.reduce((a, b) => a + b, 0), 10001, "a soma das parcelas é o total da compra");
assert.ok(Math.max(...parcelas) - Math.min(...parcelas) <= 1, `parcelas desiguais: ${parcelas}`);

// C) escolher manualmente em qual fatura entra
const v08 = await falta("demo-card", "2028-08");
await compra({ amount: "60,00", description: "LT fatura escolhida", date: "2028-05-20", first_invoice_month: "2028-08" });
assert.equal(await falta("demo-card", "2028-08"), v08 + 6000, "a compra foi para a fatura escolhida");
assert.equal(await falta("demo-card", "2028-06"), b06, "e não ficou na fatura pela data");

// D) um toque em “Próxima fatura ›” leva a compra para a seguinte; “‹ Fatura anterior” desfaz
const idC = await idDe("LT fatura escolhida", "2028-05");
const mover = (dir) => page.evaluate(([i, d]) => { const b = document.createElement("button"); b.dataset.action = "move-invoice"; b.dataset.id = i; b.dataset.dir = d; document.querySelector("#app").appendChild(b); b.click(); }, [idC, dir]);
await mover("1");
await page.waitForTimeout(200);
assert.equal(await falta("demo-card", "2028-08"), v08, "saiu da fatura de agosto");
assert.equal(await falta("demo-card", "2028-09"), 6000, "entrou na de setembro");
await mover("-1");
await page.waitForTimeout(200);
assert.equal(await falta("demo-card", "2028-08"), v08 + 6000, "voltou para agosto");
assert.equal(await falta("demo-card", "2028-09"), 0);

// E) “Mudar fatura…” pelo formulário próprio
await abrir("fix-entry", idC);
await page.locator('#fix-entry-form input[name="cycle"][value="2028-07"]').check();
await form().locator('button[type="submit"]').first().click();
await page.waitForTimeout(200);
assert.equal(await page.locator("dialog").count(), 0, `não salvou a correção de fatura: ${await aviso()}`);
assert.equal(await falta("demo-card", "2028-08"), v08);
assert.equal(await falta("demo-card", "2028-07"), b07 + 6000);
// o formulário nunca oferece fatura anterior ao mês da compra
await abrir("fix-entry", idC);
const opcoes = await page.locator('#fix-entry-form input[name="cycle"]').evaluateAll((e) => e.map((x) => x.value));
assert.ok(opcoes.length > 1 && opcoes.every((c) => c >= "2028-05"), `faturas oferecidas: ${opcoes}`);
await fechaSeAberto();

// F) editar parcelas de 3 para 6 refaz a divisão, sem perder nem criar dinheiro
const idB = await idDe("LT 3x centavos", "2028-05");
await page.evaluate((i) => { const b = document.createElement("button"); b.dataset.action = "edit-entry"; b.dataset.id = i; document.querySelector("#app").appendChild(b); b.click(); }, idB);
await form().waitFor();
assert.equal(await campo("installments").inputValue(), "3");
await campo("installments").fill("6");
await campo("installment_basis").selectOption("total");
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou a edição de parcelas: ${await aviso()}`);
const somaFaturas = async (ciclos) => { let t = 0; for (const c of ciclos) t += await falta("demo-card", c); return t; };
const meses2028 = ["2028-05", "2028-06", "2028-07", "2028-08", "2028-09", "2028-10", "2028-11"];
const totalDepois = await somaFaturas(meses2028);
assert.equal(totalDepois, 10000 + 5000 + 10001 + 6000, "a soma de todas as faturas de 2028 é a soma das compras (100 + 50 + 100,01 + 60)");

// G) excluir uma compra parcelada tira todas as parcelas
await idDe("LT 3x centavos", "2028-05");
await page.locator('[data-action="delete"]').first().evaluate((e) => e.click());
await page.waitForTimeout(200);
assert.equal(await somaFaturas(meses2028), 10000 + 5000 + 6000, "sem a compra parcelada, sobram só as outras");

// H) pagamento parcial e depois total da fatura de 2028-05
await ir("cards");
await irMes("2028-05");
await abrir("card-payment", "demo-card");
await campo("amount").fill("30,00");
await campo("date").fill(hoje);
await campo("account_id").selectOption("demo-account");
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou pagamento parcial: ${await aviso()}`);
assert.equal(await falta("demo-card", "2028-05"), 7000, "pagamento parcial abate só o que foi pago");
await abrir("card-payment", "demo-card");
assert.equal(num(`R$ ${await campo("amount").inputValue()}`), 7000, "o próximo pagamento sugere o que sobrou");
await campo("date").fill(hoje);
await campo("account_id").selectOption("demo-account");
await salvar();
assert.equal(await falta("demo-card", "2028-05"), 0, "fatura quitada");

// I) lançar vários de uma vez: linhas válidas salvam, linha incompleta é recusada sem salvar nada
await ir("entries");
await abrir("open-batch");
await page.locator("#batch-form").waitFor();
const linhas = page.locator("#batch-form .batch-row");
const linhaN = async (n, v) => {
  const l = linhas.nth(n);
  if (v.date) await l.locator('[name="b_date"]').fill(v.date);
  if (v.description !== undefined) await l.locator('[name="b_description"]').fill(v.description);
  if (v.amount !== undefined) await l.locator('[name="b_amount"]').fill(v.amount);
  if (v.category) await l.locator('[name="b_category"]').selectOption(v.category);
};
await linhaN(0, { date: hoje, description: "LT lote A", amount: "11,00", category: "Outros" });
await linhaN(1, { date: hoje, description: "LT lote B", amount: "", category: "Outros" }); // sem valor: inválida
const dialogosAntes = dialogos.length;
await page.locator('#batch-form button[type="submit"]').click();
await page.waitForTimeout(200);
assert.ok(dialogos.length > dialogosAntes && /Confira a linha/.test(dialogos.at(-1)), "avisa qual linha está incompleta");
assert.equal(await page.locator("#batch-form").count(), 1, "o formulário continua aberto");
await linhaN(1, { amount: "22,00" });
await page.locator('#batch-form button[type="submit"]').click();
await page.waitForTimeout(250);
assert.equal(await page.locator("dialog").count(), 0, `não salvou o lote: ${await aviso()}`);
await linhasDe("LT lote");
const textoLote = await page.locator("main").evaluate((m) => m.textContent);
assert.match(textoLote, /LT lote A[\s\S]*LT lote B|LT lote B[\s\S]*LT lote A/);
assert.equal((textoLote.match(/Privado/g) || []).length, 2, "os lançamentos do administrador feitos em lote ficam privados até ele compartilhar");
assert.doesNotMatch(textoLote, /Compartilhado/);
await limparBusca();

// J) em revisão não entra nos totais até confirmar; conta a pagar vira paga ao confirmar
const antesRev = await dinheiro();
await ir("overview");
await abrir("add-entry");
await preencher({ kind: "expense", payment: "cash", amount: "33,00", description: "LT em revisao", date: hoje, category: "Outros", status: "pending_review", account_id: "demo-account" });
await salvar();
assert.equal(await page.locator("dialog").count(), 0, `não salvou em revisão: ${await aviso()}`);
const comRev = await dinheiro();
assert.equal(comRev.gastos - antesRev.gastos, 0, "lançamento em revisão ainda não entra nos gastos");
const idRev = await idDe("LT em revisao");
await page.evaluate((i) => { const b = document.createElement("button"); b.dataset.action = "confirm-entry"; b.dataset.id = i; document.querySelector("#app").appendChild(b); b.click(); }, idRev);
await page.waitForTimeout(250);
const pos = await dinheiro();
assert.equal(pos.gastos - comRev.gastos, 3300, "ao confirmar, entra nos gastos");
assert.equal(pos.saiu - comRev.saiu, 3300, "e sai da conta");
const idPag = await idDe("LT conta a pagar");
const antesPaga = await dinheiro();
await page.evaluate((i) => { const b = document.createElement("button"); b.dataset.action = "paid"; b.dataset.id = i; document.querySelector("#app").appendChild(b); b.click(); }, idPag);
await page.waitForTimeout(250);
const depoisPaga = await dinheiro();
assert.equal(depoisPaga.saiu - antesPaga.saiu, 8000, "ao marcar como paga, a conta a pagar sai da conta");
assert.equal(depoisPaga.gastos - antesPaga.gastos, 0, "e não vira um gasto novo");

// K) gasto rápido no cartão e no Pix
await ir("overview");
await page.getByRole("button", { name: "Gasto rápido", exact: true }).first().click();
const q = page.locator("#quick-expense-form");
await q.locator('[name="description"]').fill("LT rapido cartao");
await q.locator('[name="amount"]').fill("25,00");
await q.locator('[name="category"]').selectOption("Saúde");
await q.locator('[name="payment"]').selectOption("card");
await q.locator('[name="card_id"]').selectOption("demo-card");
const antesQ = await dinheiro();
await ir("overview");
await page.getByRole("button", { name: "Gasto rápido", exact: true }).first().click();
await q.locator('[name="description"]').fill("LT rapido cartao");
await q.locator('[name="amount"]').fill("25,00");
await q.locator('[name="category"]').selectOption("Saúde");
await q.locator('[name="payment"]').selectOption("card");
await q.locator('[name="card_id"]').selectOption("demo-card");
await q.locator('button[type="submit"]').first().click();
await page.waitForTimeout(250);
assert.equal(await page.locator("dialog").count(), 0, `não salvou o gasto rápido: ${await aviso()}`);
const depoisQ = await dinheiro();
assert.equal(depoisQ.gastos - antesQ.gastos, 2500);
assert.equal(depoisQ.saiu - antesQ.saiu, 0);

// L) aviso de repetido também vale para parcelado informando o valor de cada parcela
{
  const dataRep = "2028-05-22";
  const criar = async () => {
    await abrir("add-entry");
    await preencher({ kind: "expense", payment: "card", card_id: "demo-card", amount: "100,00", installments: 3, basis: "each", description: "LT parcela cada", date: dataRep, category: "Lazer" });
    await salvar();
    await fechaSeAberto();
  };
  respostaDialogo = false;
  await ir("overview");
  await criar();
  const antesDup = dialogos.length;
  await criar();
  assert.ok(dialogos.length > antesDup && /Já existe/.test(dialogos.at(-1)), "a segunda compra igual (3 × 100) deve avisar que já existe");
  respostaDialogo = true;
  await idDe("LT parcela cada", "2028-05");
  assert.equal(await page.locator('[data-action="edit-entry"]').count(), 1, "ao recusar o aviso, só uma compra fica salva");
  await page.locator('[data-action="delete"]').first().evaluate((e) => e.click());
  await page.waitForTimeout(150);
}

// 15) Olhando o Início e os Cartões depois de tudo: nada de NaN, undefined ou valor negativo estranho
for (const destino of ["overview", "cards", "entries", "accounts", "analysis", "calendar"]) {
  await ir(destino);
  const texto = await page.locator("main").innerText();
  assert.doesNotMatch(texto, /NaN|undefined|Infinity|\[object/, `texto estranho em ${destino}`);
}
assert.deepEqual(erros, [], `erros na página: ${erros.join("; ")}`);
await browser.close();
console.log("lancamentos-browser: ok");
