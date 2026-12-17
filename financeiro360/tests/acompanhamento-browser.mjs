// Teste do acompanhamento: Início (mês anterior, dívidas do próximo mês) e Cartões (compras, parcelas, próximas faturas).
// Usa só os dados fictícios da demonstração. FIN_CAPTURAS=/pasta gera capturas de tela.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({ ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const capturas = process.env.FIN_CAPTURAS; if (capturas) mkdirSync(capturas, { recursive: true });
const semRolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
try {
  for (const largura of [1440, 390]) {
    for (const id of ["calmo", "caderno", "feira", "noturno", "original"]) {
      const p = await browser.newPage({ viewport: { width: largura, height: 900 } });
      p.setDefaultTimeout(6000);
      const erros = []; p.on("pageerror", (e) => erros.push(e.message));
      await p.goto(url);
      await p.evaluate((estilo) => localStorage.setItem("fin360.estilo", JSON.stringify({ estilo, cores: {} })), id);
      await p.reload();
      await p.getByRole("button", { name: "Explorar demonstração" }).click();
      await p.locator(".account-cash-card").first().waitFor();

      // Início
      const bloco = p.locator(".overview-track").first(); const todos = p.locator(".overview-track");
      await bloco.waitFor();
      assert.equal(await todos.count(), 2);
      assert.equal(await todos.locator(".panel").count(), 4, `quatro painéis no Início (${id}/${largura})`);
      const texto = (await todos.allInnerTexts()).join("\n");
      assert.match(texto, /CARTÕES DE CRÉDITO/i);
      assert.match(texto, /COMPRADO NO CARTÃO EM/i, "gastos no cartão do mês");
      assert.match(texto, /Para onde foi o gasto do cartão/);
      assert.match(texto, /Já comprometido neste mês e no próximo/i);
      assert.equal((texto.match(/JÁ COMPROMETIDO/g) || []).length, 2, "este mês e próximo mês");
      assert.match(texto, /COMO FOI O MÊS ANTERIOR/i);
      assert.match(texto, /DÍVIDAS DO PRÓXIMO MÊS/i);
      assert.match(texto, /Empréstimo de exemplo · parcela 4 de 6/, "parcela do empréstimo fictício aparece");
      assert.match(texto, /A PAGAR EM/i);
      assert.ok(await todos.locator(".private-amount").count() > 0, "valores usam private-amount");
      assert.ok(await semRolagemLateral(p), `sem rolagem lateral no Início (${id}/${largura})`);
      if (capturas) { await bloco.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${capturas}/inicio-${id}-${largura}.png` }); }

      // Cartões
      await p.evaluate(() => document.querySelector('[data-action="nav"][data-page="cards"]').click());
      const painel = p.locator(".cards-track");
      await painel.waitFor();
      assert.ok(await painel.locator(".track-installs .track-install").count() >= 1, "há parcelamento em andamento");
      assert.match(await painel.innerText(), /Parcela \d+ de 3/);
      assert.equal(await painel.locator(".track-bars").count(), 2);
      assert.equal(await painel.locator(".track-bars").nth(1).locator("li").count(), 6);
      assert.ok(await semRolagemLateral(p), `sem rolagem lateral em Cartões (${id}/${largura})`);
      if (capturas) { await painel.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${capturas}/cartoes-${id}-${largura}.png` }); }
      // tocar no mês abre as faturas dele
      const titulo = () => p.locator(".cards-intro h2").innerText();
      const antes = await titulo();
      await painel.locator(".track-link").nth(2).click();
      await p.waitForFunction((t) => document.querySelector(".cards-intro h2")?.textContent !== t, antes);
      assert.notEqual(await titulo(), antes);
      assert.deepEqual(erros, [], `sem erros de script (${id}/${largura})`);
      await p.close();
    }
  }
  console.log("acompanhamento: ok");
} finally { await browser.close(); }
