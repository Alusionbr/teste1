// Teste de navegador do Ajudante e das faturas por vencimento (modo demonstração).
// Uso: npm run dev (porta 5173) e, em outro terminal, node tests/faturas-ajudante-smoke.mjs
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

const browser = await chromium.launch({
  ...(existsSync("/usr/bin/chromium") ? { executablePath: "/usr/bin/chromium" } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const errors = [];
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(process.env.FIN_TEST_URL || "http://localhost:5173");
    await page.getByRole("button", { name: "Explorar demonstração" }).click();
    const nav = (id) => page.evaluate((target) => document.querySelector(`.nav-item[data-page="${target}"]`).click(), id);

    await nav("assistant");
    await page.locator(".aj-hero").waitFor();
    assert.ok(await page.locator(".aj-item").count() > 0, "o ajudante deve listar o que vence");
    const account = await page.locator('select[name="sim_account"] option').nth(1).getAttribute("value");
    await page.selectOption('select[name="sim_account"]', account);
    await page.locator('input[name="sim_amount"]').pressSequentially("2500");
    assert.equal(await page.locator('input[name="sim_amount"]').inputValue(), "2500", "o campo não pode perder o foco ao digitar");
    assert.match(await page.locator(".aj-sim-result").innerText(), /entrada/i);

    await nav("cards");
    assert.match(await page.locator(".page-intro h2").innerText(), /^Faturas que vencem em /);
    assert.ok(await page.locator(".invoice-chip").count() >= 6, "cada cartão mostra o histórico de faturas");
    const move = page.locator('[data-action="move-invoice"][data-dir="1"]').first();
    if (await move.count()) {
      await move.click();
      await page.getByText(/agora está na fatura de/).waitFor();
    }
    if (process.env.FIN_TEST_ARTIFACTS) await page.screenshot({ path: `${process.env.FIN_TEST_ARTIFACTS}/cartoes-${viewport.width}.png`, fullPage: true });
    // Pagamento: lista as faturas pelo vencimento.
    await page.locator('[data-action="shift-month"][data-dir="1"]').click();
    await page.locator('.card-primary [data-action="card-payment"]').first().click();
    assert.match((await page.locator('select[name="invoice_month"] option').allInnerTexts()).join(" "), /Fatura de .* \(vence /);
    await page.keyboard.press("Escape");
    // Mês anterior e volta para este mês.
    await page.locator('[data-action="shift-month"][data-dir="-1"]').click();
    await page.locator('[data-action="shift-month"][data-dir="-1"]').click();
    await page.locator('[data-action="shift-month"][data-dir="0"]').click();
    // Cartão sem compras fica numa linha compacta e abre com um toque.
    const quiet = page.locator('[data-action="focus-card"]').first();
    if (await quiet.count()) {
      await page.locator(".cards-quiet summary").click();
      await quiet.click();
      assert.equal(await page.locator(".card-panel").count(), 1);
      await page.locator('[data-action="clear-card-filters"]').click();
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("ok: ajudante, simulador, histórico de faturas, mover compra e pagamento por vencimento");
} finally {
  await browser.close();
}
