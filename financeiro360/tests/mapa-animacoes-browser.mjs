// Teste das animações e interações do Mapa de rotas (dados fictícios da demonstração).
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
try {
  for (const [largura, reduzido] of [[1440, false], [1440, true], [390, false]]) {
    const p = await browser.newPage({ viewport: { width: largura, height: 900 }, reducedMotion: reduzido ? "reduce" : "no-preference" });
    p.setDefaultTimeout(6000);
    const erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(url);
    await p.getByRole("button", { name: "Explorar demonstração" }).click();
    const mapa = p.locator("[data-money-routes]");
    await mapa.getByRole("button", { name: "Abrir mapa", exact: true }).click();
    await mapa.locator("svg path.ribbon").first().waitFor({ state: "attached" });
    const fitas = await mapa.locator("svg path.ribbon").count();
    assert.equal(fitas > 0, true);
    assert.equal(await mapa.locator("svg path.hit").count(), fitas, "uma área de clique por fita");

    // dica ao passar o mouse
    const caixa = await mapa.locator("svg").evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await mapa.locator("svg path.hit").first().dispatchEvent("pointerenter", { clientX: caixa.x, clientY: caixa.y });
    const dica = mapa.locator(".money-routes-tip");
    assert.equal(await dica.isVisible(), true);
    assert.match(await dica.innerText(), /.+ → .+ · R\$\s/);
    await mapa.locator("svg path.hit").first().dispatchEvent("pointerleave");
    assert.equal(await dica.isVisible(), false);

    // clicar na fita escolhe a rota e faz o brilho passar uma vez
    const destino = await mapa.locator("svg path.hit").first().evaluate((el) => el.previousElementSibling.dataset.group);
    await mapa.locator("svg path.hit").first().dispatchEvent("click");
    assert.equal(await mapa.locator(`.money-routes-dest button[data-group="${destino}"]`).getAttribute("aria-pressed"), "true");
    assert.equal(await mapa.locator("svg path.selected").count() > 0, true);
    const brilhos = await mapa.locator("svg path.flow").count();
    if (reduzido) assert.equal(brilhos, 0, "sem brilho com movimento reduzido");
    else {
      assert.equal(brilhos > 0, true, "brilho ao escolher");
      await p.waitForTimeout(1300);
      assert.equal(await mapa.locator("svg path.flow").count(), 0, "o brilho passa uma só vez");
    }
    // a dica não atrapalha o teclado: os destinos continuam sendo botões
    await mapa.locator(".money-routes-dest button").first().focus();
    await p.keyboard.press("Enter");
    assert.equal(await mapa.locator(".money-routes-dest button[aria-pressed=true]").count(), 1);
    assert.deepEqual(erros, []);
    await p.close();
  }
  console.log("mapa-animacoes: ok");
} finally { await browser.close(); }
