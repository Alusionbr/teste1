// Teste de navegador dos estilos visuais (usa só os dados fictícios da demonstração).
// Uso: npm run test:estilos   (com o servidor local em FIN_TEST_URL, padrão http://127.0.0.1:5174)
// Para gerar capturas de tela: FIN_CAPTURAS=/pasta/qualquer npm run test:estilos
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

const browser = await chromium.launch({ ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const capturas = process.env.FIN_CAPTURAS;
if (capturas) mkdirSync(capturas, { recursive: true });
const nav = (p, nome) => p.locator(`[data-action="nav"][data-page="${nome}"]:visible`).first().click();
const raiz = (p, attr) => p.evaluate((a) => document.documentElement.dataset[a], attr);
const css = (p, sel, prop) => p.locator(sel).first().evaluate((el, pr) => getComputedStyle(el)[pr], prop);

try {
  for (const largura of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width: largura, height: 900 }, reducedMotion: "reduce" });
    p.setDefaultTimeout(6000);
    const erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(url);
    await p.getByRole("button", { name: "Explorar demonstração" }).click();
    await p.locator(".topbar").waitFor();

    // primeiro acesso: Calmo é o padrão
    assert.equal(await raiz(p, "estilo"), "calmo");
    assert.equal(await raiz(p, "estiloAtivo"), "sim");
    assert.equal(await css(p, ".primary", "borderRadius") !== "0px", true);

    const trocar = async (id, nome) => {
      if (largura >= 1101) await p.locator(`.estilo-dot[data-id="${id}"]`).click();
      else { for (let i = 0; i < 4 && (await raiz(p, "estilo")) !== id; i++) await p.locator(".estilo-cycle:visible").click(); }
      assert.equal(await raiz(p, "estilo"), id, `estilo ${nome}`);
    };

    for (const [id, nome] of [["caderno", "Caderno"], ["feira", "Feira"], ["noturno", "Noturno"], ["calmo", "Calmo"]]) {
      await trocar(id, nome);
      await nav(p, "overview");
      if (capturas) { await p.waitForTimeout(500); await p.screenshot({ path: `${capturas}/${id}-${largura}-inicio.png`, fullPage: true }); }
      await nav(p, "entries");
      if (capturas) await p.screenshot({ path: `${capturas}/${id}-${largura}-dinheiro.png` });
      if (id === "noturno") assert.equal(await raiz(p, "theme"), "dark");
      else assert.equal(await raiz(p, "theme"), "light");
    }

    // a escolha é lembrada ao recarregar
    await trocar("feira", "Feira");
    await p.reload();
    if (!(await p.locator(".topbar").count())) await p.getByRole("button", { name: "Explorar demonstração" }).click();
    await p.locator(".topbar").waitFor();
    assert.equal(await raiz(p, "estilo"), "feira");

    // Perfil → Aparência: cartões de estilo, cor de destaque e visual anterior
    await trocar("calmo", "Calmo");
    await nav(p, "settings").catch(async () => { await p.locator('[data-action="nav"][data-page="settings"]').first().click(); });
    const cartoes = p.locator(".estilo-card");
    if (!(await cartoes.count())) { const aba = p.getByRole("button", { name: /Aparência/ }).first(); if (await aba.count()) await aba.click(); }
    await cartoes.first().waitFor();
    assert.equal(await cartoes.count(), 4);
    await p.locator('.estilo-card[data-id="caderno"]').click();
    assert.equal(await raiz(p, "estilo"), "caderno");
    assert.equal(await p.locator('.estilo-card[aria-pressed="true"]').count(), 1);
    await p.locator('.cor-chip[data-hex="#6a43d6"]').click();
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--e-accent")), "#6a43d6");
    assert.equal(await p.locator('.cor-chip[aria-pressed="true"]').count(), 1);
    // cor livre muito clara: o app precisa deixar o texto do destaque legível
    await p.locator("#estilo-cor-livre").evaluate((el) => { el.value = "#f5e663"; el.dispatchEvent(new Event("change", { bubbles: true })); });
    const sobre = await p.evaluate(() => document.documentElement.style.getPropertyValue("--e-on-accent"));
    assert.match(sobre, /^#/);
    // trocar de estilo e voltar restaura a cor do Caderno
    await p.locator('.estilo-card[data-id="feira"]').click();
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--e-accent")), "");
    await p.locator('.estilo-card[data-id="caderno"]').click();
    assert.notEqual(await p.evaluate(() => document.documentElement.style.getPropertyValue("--e-accent")), "");
    await p.getByRole("button", { name: "Usar a cor do estilo" }).click();
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--e-accent")), "");
    if (capturas) await p.screenshot({ path: `${capturas}/aparencia-${largura}.png`, fullPage: true });
    await p.getByRole("button", { name: "Voltar ao visual anterior" }).click();
    assert.equal(await raiz(p, "estiloAtivo"), undefined);
    assert.equal(await raiz(p, "estilo"), "original");

    // nada de erro de script em todo o percurso
    assert.deepEqual(erros, []);
    await p.close();
  }
  console.log("estilos: ok");
} finally {
  await browser.close();
}
