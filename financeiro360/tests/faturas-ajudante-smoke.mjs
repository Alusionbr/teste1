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
    page.on("dialog", (dialog) => { if (!dialog.message().includes("repetidas")) dialog.accept(); });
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
      await page.getByText(/agora está na fatura de/).first().waitFor();
    }
    if (process.env.FIN_TEST_ARTIFACTS) await page.screenshot({ path: `${process.env.FIN_TEST_ARTIFACTS}/cartoes-${viewport.width}.png`, fullPage: true });
    // Pagamento: lista as faturas pelo vencimento.
    await page.locator('.cards-intro [data-action="shift-month"][data-dir="1"]').click();
    await page.locator('.card-primary [data-action="card-payment"]').first().click();
    assert.match((await page.locator('select[name="invoice_month"] option').allInnerTexts()).join(" "), /Fatura de .* \(vence /);
    await page.keyboard.press("Escape");
    // Mês anterior e volta para este mês.
    await page.locator('.cards-intro [data-action="shift-month"][data-dir="-1"]').click();
    await page.locator('.cards-intro [data-action="shift-month"][data-dir="-1"]').click();
    await page.locator('.cards-intro [data-action="shift-month"][data-dir="0"]').click();
    // Cartão sem compras fica numa linha compacta e abre com um toque.
    const quiet = page.locator('[data-action="focus-card"]').first();
    if (await quiet.count()) {
      await page.locator(".cards-quiet summary").click();
      await quiet.click();
      assert.equal(await page.locator(".card-panel").count(), 1);
      await page.locator('[data-action="clear-card-filters"]').click();
    }
    // Lançar vários: mostra a fatura de cada linha e marca duplicata antes de salvar.
    await page.locator('.cards-intro [data-action="open-batch"]').click();
    const rows = page.locator(".batch-row");
    for (const i of [0, 2]) {
      await rows.nth(i).locator('[name="b_description"]').fill("Farmácia");
      await rows.nth(i).locator('[name="b_amount"]').fill("42,44");
      await rows.nth(i).locator('[name="b_category"]').selectOption({ index: 1 });
    }
    assert.match(await rows.nth(0).locator(".batch-hint").innerText(), /Fatura de .* \(vence /);
    assert.equal(await page.locator(".batch-row.is-duplicate").count(), 1);
    page.once("dialog", (dialog) => dialog.dismiss()); // "Cancelar" = salvar só as que não são repetidas
    await page.locator('#batch-form button[type="submit"]').click();
    await page.getByText(/1 lançamento salvo \(1 repetido/).first().waitFor();

    // Relatar problema pelo botão flutuante.
    await page.locator(".feedback-fab").click();
    await page.locator('#feedback-form textarea[name="message"]').fill("Teste: a fatura do cartão que vence dia 01 aparece no mês errado.");
    await page.locator('#feedback-form button[type="submit"]').click();
    await page.getByText(/Relato enviado/).first().waitFor();
    assert.ok(await page.locator(".fb-item").count() >= 1, "o relato aparece na lista");
    await page.locator('dialog [data-action="close"]').first().click();

    // Conferir: compra retroativa na fatura errada é corrigida com um toque.
    await nav("cards");
    await page.locator('.review-banner [data-action="open-review"]').click();
    assert.ok(await page.locator(".review-row").count() >= 1);
    await page.locator('[data-action="review-apply"]').first().click();
    await page.getByText(/agora está na fatura de/).first().waitFor();
    assert.equal(await page.locator(".review-banner").count(), 0, "depois de corrigir, o aviso some");

    // Mudar fatura com motivo (diálogo), a partir da lista de compras.
    const fixButton = page.locator('[data-action="fix-entry"]').first();
    if (await fixButton.count()) {
      await fixButton.click();
      await page.locator('#fix-entry-form .fix-option').nth(1).click();
      await page.locator('[data-action="fix-reason"]').first().click();
      assert.match(await page.locator('#fix-entry-form [name="reason"]').inputValue(), /banco/);
      await page.locator('#fix-entry-form button[type="submit"]').click();
      await page.getByText(/ está na fatura de /).first().waitFor();
    }
    if (viewport.width > 1000) {
      // Arrastar a compra até outro mês abre o mesmo diálogo, já com o mês escolhido.
      await page.locator('.cards-intro [data-action="shift-month"][data-dir="0"]').click().catch(() => {});
      const row = page.locator(".invoice-line[draggable=true]").first();
      if (await row.count()) {
        const chip = page.locator(".card-panel").first().locator(".invoice-chip:not(.is-current)").first();
        await row.dragTo(chip);
        await page.locator("#fix-entry-form").waitFor();
        await page.locator('dialog [data-action="close"]').first().click();
      }
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("ok: ajudante, simulador, histórico de faturas, mover compra e pagamento por vencimento");
} finally {
  await browser.close();
}
