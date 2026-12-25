// Estorno, sobra de fatura, dívida antiga e receita prevista, com os dados fictícios da demonstração.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.LARGURA || 1366), height: 900 } });
page.setDefaultTimeout(6000);
const erros = [];
page.on("pageerror", (e) => erros.push(e.message));
page.on("dialog", (d) => d.accept());
const acao = (nome, dados = {}) => page.evaluate(([a, d]) => {
  const b = document.createElement("button");
  Object.assign(b.dataset, { action: a }, d); document.querySelector("#app").appendChild(b); b.click();
}, [nome, dados]);
const ir = (destino) => acao("nav", { page: destino });
const foto = async (nome) => { if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/${nome}.png`, fullPage: true }); };
const num = (t) => Number(t.replace(/[^\d,]/g, "").replace(",", ""));
const form = page.locator("#entry-form");
const preencher = async (campos) => { for (const [nome, valor] of Object.entries(campos)) {
  const c = form.locator(`[name="${nome}"]`);
  if (await c.evaluate((e) => e.tagName) === "SELECT") await c.selectOption(valor); else await c.fill(valor);
} };
const salvar = async (f = form) => { await f.locator('button[type="submit"]').first().click(); await f.waitFor({ state: "detached" }); };
const painel = () => page.locator(".card-panel", { hasText: "Meu cartão" });
const total = async () => num(await painel().locator(".card-due dl dd").first().innerText());
const gastos = async () => { await acao("open-invoice", { month: "2026-12" }); await ir("entries"); return num(await page.locator(".entry-overview strong").first().innerText()); };
try {
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00-03:00"));
  await page.goto(process.env.FIN_TEST_URL || "http://127.0.0.1:5174");
  await page.getByRole("button", { name: "Explorar demonstração" }).click();
  const gastosAntes = await gastos();
  await ir("cards");
  // Vai para a fatura que recebe as compras de hoje (vence em janeiro).
  await acao("open-invoice", { month: "2027-01" });
  const antes = await total(), cartao = await painel().locator('[data-action="card-refund"]').getAttribute("data-id");

  await acao("card-refund", { id: cartao });
  assert.equal(await form.locator('[name="invoice_month"]').inputValue(), "2027-01");
  assert.equal(await form.locator('[data-entry-field="account"]').isHidden(), true);
  await foto("estorno-form");
  await preencher({ amount: "10,00", category: { index: 1 } });
  await salvar();
  assert.match(await page.locator("#app").innerText(), /Estorno salvo na fatura de janeiro\/2027/);
  assert.equal(await total(), antes - 1000);
  await foto("estorno-cartao");
  // Editar mantém tipo, cartão e fatura.
  await painel().locator('.card-returns [data-action="edit-entry"]').first().click();
  assert.deepEqual(await form.locator('[name="kind"], [name="invoice_month"]').evaluateAll((l) => l.map((c) => c.value)), ["card_refund", "2027-01"]);
  await preencher({ amount: "15,00" });
  await salvar();
  assert.equal(await total(), antes - 1500);
  assert.equal(await gastos(), gastosAntes - 1500);

  // Dívida antiga: soma na fatura, não nos gastos.
  await acao("add-entry");
  await preencher({ payment: "card", card_id: cartao, amount: "200,00", description: "Saldo rolado", category: { index: 1 } });
  await form.locator('[name="invoice_debt"]').check();
  await foto("divida-form");
  await salvar();
  assert.equal(await gastos(), gastosAntes - 1500);
  await ir("cards"); await acao("open-invoice", { month: "2027-01" });
  assert.equal(await total(), antes - 1500 + 20000);
  await painel().locator(".invoice-line", { hasText: "Saldo rolado" }).locator('[data-action="edit-entry"]').click();
  assert.equal(await form.locator('[name="invoice_debt"]').isChecked(), true);
  await form.locator('[name="invoice_debt"]').uncheck();
  await salvar();
  assert.equal(await gastos(), gastosAntes - 1500 + 20000, "desmarcar volta a contar como gasto");

  // Pagar a mais e levar a sobra.
  await ir("cards"); await acao("open-invoice", { month: "2027-01" });
  const aPagar = await total();
  await acao("card-payment", { id: cartao });
  await preencher({ amount: ((aPagar + 5000) / 100).toFixed(2).replace(".", ",") });
  if (!await form.locator('[name="account_id"]').inputValue()) await preencher({ account_id: { index: 1 } });
  await salvar();
  assert.match(await painel().innerText(), /Sobraram R\$\s50,00/);
  await foto("sobra");
  await acao("open-invoice", { month: "2027-02" });
  const fevereiro = await total();
  await acao("open-invoice", { month: "2027-01" });
  await painel().getByRole("button", { name: "Levar sobra" }).click();
  await page.waitForTimeout(200);
  assert.doesNotMatch(await painel().innerText(), /Sobraram/);
  await acao("open-invoice", { month: "2027-02" });
  assert.equal(await total(), Math.max(0, fevereiro - 5000));
  assert.match(await painel().innerText(), /Sobra da fatura de janeiro\/2027/);
  // Editar um pagamento com a tela em outro mês não troca a fatura dele.
  await acao("open-invoice", { month: "2026-12" });
  await ir("entries");
  const pagamento = await page.locator(".money-record", { hasText: "Pagamento de fatura" }).first().locator('[data-action="edit-entry"]').getAttribute("data-id");
  await ir("cards"); await acao("open-invoice", { month: "2026-11" });
  await acao("edit-entry", { id: pagamento });
  assert.equal(await form.locator('[name="invoice_month"]').inputValue(), "2027-01");
  await page.locator('dialog [data-action="close"]').last().click();

  // Receita prevista.
  await ir("planning");
  await acao("add-recurring-income");
  const fixa = page.locator("#recurring-form");
  await fixa.locator('[name="name"]').fill("Salário teste"); await fixa.locator('[name="amount"]').fill("3.000,00");
  await fixa.locator('[name="day"]').fill("5"); await fixa.locator('[name="start_month"]').fill("2026-12");
  await salvar(fixa);
  assert.match(await page.locator("#app").innerText(), /Receita prevista · dia 5/);
  await ir("overview");
  assert.match(await page.locator(".next-forecast").innerText(), /Dinheiro previsto para entrar\s*R\$\s3\.000,00/);
  await ir("assistant");
  const previstas = page.locator(".aj-expected article");
  assert.equal(await previstas.count(), 2);
  assert.equal(await page.locator(".aj-unconfirmed").count(), 0);
  await foto("ajudante");
  await previstas.first().getByRole("button", { name: "Já recebi" }).click();
  await page.waitForTimeout(200);
  assert.equal(await previstas.count(), 1);
  await ir("planning");
  await page.locator('[data-action="plan-month"]').first().click(); await page.waitForTimeout(200);
  await ir("assistant");
  assert.equal(await previstas.count(), 1, "gerar o mês não repete a receita confirmada");
  assert.deepEqual(erros, []);
  console.log("abatimentos-browser: ok");
} finally { await browser.close(); }
