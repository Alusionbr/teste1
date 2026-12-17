// Teste do detalhe de conta no Início (Saldos e dívidas), nos quatro estilos e no visual anterior.
// Usa só os dados fictícios da demonstração. FIN_CAPTURAS=/pasta gera capturas de tela.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({ ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const capturas = process.env.FIN_CAPTURAS; if (capturas) mkdirSync(capturas, { recursive: true });
try {
  for (const [largura, reduzido] of [[1440, false], [390, false], [1440, true]]) {
    const p = await browser.newPage({ viewport: { width: largura, height: 900 }, reducedMotion: reduzido ? "reduce" : "no-preference" });
    p.setDefaultTimeout(6000);
    const erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(url);
    await p.getByRole("button", { name: "Explorar demonstração" }).click();
    await p.locator(".account-cash-card").first().waitFor();
    const trocar = async (id) => {
      if (id === "original") { await p.evaluate(() => localStorage.setItem("fin360.estilo", JSON.stringify({ estilo: "original", cores: {} }))); await p.reload(); await p.getByRole("button", { name: "Explorar demonstração" }).click(); await p.locator(".account-cash-card").first().waitFor(); return; }
      if (largura >= 1101) await p.locator(`.estilo-dot[data-id="${id}"]`).click();
      else for (let i = 0; i < 5 && (await p.evaluate(() => document.documentElement.dataset.estilo)) !== id; i++) await p.locator(".estilo-cycle:visible").click();
    };
    for (const id of ["calmo", "caderno", "feira", "noturno", "original"]) {
      await trocar(id);
      const botao = p.locator('button[data-action="account-detail"]').first();
      const conta = await botao.getAttribute("data-id");
      assert.equal(await p.locator("#account-detail").count(), 0);
      await botao.scrollIntoViewIfNeeded();
      await botao.click();
      const painel = p.locator("#account-detail");
      await painel.waitFor();
      assert.equal(await painel.getAttribute("role"), "region");
      assert.equal(await p.evaluate(() => document.activeElement?.id), "account-detail", `foco no painel (${id})`);
      assert.equal(await p.locator('button[data-action="account-detail"][aria-expanded="true"]').count(), 1);
      assert.equal(await painel.locator(".account-detail-sheet h4").innerText() !== "", true);
      assert.equal(await painel.locator(".account-detail-chart, .account-detail-empty").count(), 1);
      assert.equal(await painel.locator(".account-detail-split").count(), 1);
      await p.waitForTimeout(reduzido ? 100 : 750);
      if (capturas && !reduzido) await p.screenshot({ path: `${capturas}/detalhe-${id}-${largura}.png` });
      // movimento reduzido: nenhuma animação do painel rodando
      if (reduzido) assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.("#account-detail")).length), 0);
      // Esc fecha e devolve o foco ao botão da conta
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("#account-detail").count(), 0);
      assert.equal(await p.evaluate((c) => { const a = document.activeElement; return a?.dataset?.action === "account-detail" && a.dataset.id === c; }, conta), true, `foco volta (${id})`);
      // abrir de novo pelo cartão e fechar pelo botão Fechar
      await p.locator('button[data-action="account-detail"]').first().click();
      await p.locator("#account-detail").waitFor();
      await p.locator('#account-detail .account-detail-sheet button[data-action="close-account-detail"]').click();
      assert.equal(await p.locator("#account-detail").count(), 0);
    }
    // valores ocultos também valem dentro do detalhe
    await trocar("calmo");
    await p.locator('button[data-action="account-detail"]').first().click();
    await p.locator("#account-detail").waitFor();
    await p.evaluate(() => document.documentElement.setAttribute("data-hide-values", "true"));
    assert.match(await p.locator("#account-detail .account-detail-total .private-amount").first().evaluate((e) => getComputedStyle(e).filter), /blur/);
    // "Ver extrato completo" continua levando ao extrato
    await p.evaluate(() => document.documentElement.removeAttribute("data-hide-values"));
    await p.locator('#account-detail [data-action="account-statement"]').click();
    await p.locator(".account-statement").first().waitFor();
    assert.equal(await p.locator("#account-detail").count(), 0);
    assert.deepEqual(erros, []);
    await p.close();
  }
  console.log("detalhe-saldo: ok");
} finally { await browser.close(); }
