// Despesa fixa cujo dia passou: a pergunta do Ajudante, com os dados fictícios da demonstração.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
page.setDefaultTimeout(6000);
const erros = [];
page.on("pageerror", (e) => erros.push(e.message));
page.on("dialog", (d) => d.accept());
const ir = (destino) => page.evaluate((p) => {
  const s = document.querySelector('select[name="navigate"]');
  s.value = p; s.dispatchEvent(new Event("change", { bubbles: true }));
}, destino);
const cadastrar = async (nome, valor) => {
  await ir("planning");
  await page.locator('[data-action="add-recurring"]').first().click();
  const f = page.locator("#recurring-form");
  await f.locator('[name="name"]').fill(nome);
  await f.locator('[name="amount"]').fill(valor);
  await f.locator('[name="day"]').fill("5");
  await f.locator('button[type="submit"]').first().click();
  await f.waitFor({ state: "detached" });
};
try {
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00-03:00"));
  await page.goto(url);
  await page.getByRole("button", { name: "Explorar demonstração" }).click();
  await cadastrar("Aluguel teste", "800,00");
  await cadastrar("Internet teste", "100,00");
  await ir("overview");
  assert.match(await page.locator('[data-widget="insights"]').innerText(), /2 despesa\(s\) fixa\(s\) sem registro/);
  await ir("assistant");
  const bloco = page.locator(".aj-unconfirmed"), linha = (nome) => bloco.locator("article", { hasText: nome });
  assert.equal(await bloco.locator("article").count(), 2);
  await linha("Aluguel teste").getByRole("button", { name: "Já paguei" }).click();
  await linha("Aluguel teste").waitFor({ state: "detached" });
  await linha("Internet teste").getByRole("button", { name: "Ainda não paguei" }).click();
  await bloco.waitFor({ state: "detached" });
  const plano = await page.locator("#app").innerText();
  assert.match(plano, /Internet teste/);
  // O aluguel de dezembro foi pago; o de janeiro continua previsto, uma vez só.
  assert.equal(await page.locator(".aj-item", { hasText: "Aluguel teste" }).count(), 1);
  // Gerar o mês depois disso não repete o que já foi respondido.
  await ir("planning");
  await page.locator('[data-action="plan-month"]').first().click();
  await page.waitForTimeout(300);
  await ir("assistant");
  assert.equal(await page.locator(".aj-item", { hasText: "Internet teste" }).filter({ hasText: "05/12/2026" }).count(), 1);
  assert.equal(await page.locator(".aj-unconfirmed").count(), 0);
  assert.deepEqual(erros, []);
  console.log("despesas-fixas-browser: ok");
} finally { await browser.close(); }
