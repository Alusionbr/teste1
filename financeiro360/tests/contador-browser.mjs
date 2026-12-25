// Teste da tela Contador, só com os dados fictícios da demonstração.
// FIN_CHROMIUM=/caminho/do/chrome  FIN_CAPTURAS=/pasta gera capturas de tela.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({ ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const capturas = process.env.FIN_CAPTURAS; if (capturas) mkdirSync(capturas, { recursive: true });
const semRolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const abrir = async (largura, estilo) => {
  const p = await browser.newPage({ viewport: { width: largura, height: 900 } });
  p.setDefaultTimeout(6000);
  const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(url);
  await p.evaluate((id) => localStorage.setItem("fin360.estilo", JSON.stringify({ estilo: id, cores: {} })), estilo);
  await p.reload();
  await p.getByRole("button", { name: "Explorar demonstração" }).click();
  await p.locator(".app-shell").waitFor();
  return { p, erros };
};
const grupo = (p, titulo) => p.locator(".contador-grupo", { hasText: titulo });
const pontos = async (p) => Number((await p.locator("#contador-conferir").innerText()).match(/^\d+/)?.[0] || 0);
const mesAnterior = (p) => p.getByRole("button", { name: "Mês anterior", exact: true }).click();
try {
  const casos = [1440, 390].flatMap((largura) => ["calmo", "caderno", "feira", "noturno", "original"].map((estilo) => ({ largura, estilo })));
  const testar = async ({ largura, estilo }) => {
    const { p, erros } = await abrir(largura, estilo);
    const onde = `(${estilo}/${largura})`;
    // O Início leva direto ao mês anterior no Contador.
    await p.getByRole("button", { name: "Conferir no Contador" }).click();
    await p.locator(".contador").waitFor();
    assert.match(await p.locator(".contador-numeros").innerText(), /Entrou\s+R\$\s6\.500,00[\s\S]*Sobrou/i, `mostra os totais ${onde}`);
    assert.match(await p.locator(".contador-frases").innerText(), /O que mais pesou nos gastos: Moradia/, `explica os gastos ${onde}`);
    assert.ok(await semRolagemLateral(p), `sem rolagem lateral no mês anterior ${onde}`);
    if (capturas) await p.screenshot({ path: `${capturas}/anterior-${estilo}-${largura}.png`, fullPage: true });
    // Mês em andamento
    await p.getByRole("button", { name: "Próximo mês", exact: true }).click();
    assert.match(await p.locator(".contador").innerText(), /MÊS EM ANDAMENTO/i);
    assert.ok(await pontos(p) >= 1, `há pontos no mês atual ${onde}`);
    assert.ok(await semRolagemLateral(p), `sem rolagem lateral no mês atual ${onde}`);
    if (capturas) await p.screenshot({ path: `${capturas}/atual-${estilo}-${largura}.png`, fullPage: true });
    // Três meses atrás: só uma compra, sem receita e em fatura diferente da data
    await mesAnterior(p); await mesAnterior(p); await mesAnterior(p);
    assert.equal(await grupo(p, "Receita do mês").count(), 1);
    assert.equal(await grupo(p, "Compras em fatura diferente da data").count(), 1);
    const antes = await pontos(p);
    await grupo(p, "Receita do mês").getByRole("button", { name: "Está certo" }).click();
    assert.equal(await pontos(p), antes - 1, `"Está certo" tira o ponto ${onde}`);
    await p.getByText(/Você confirmou que/).click();
    await p.getByRole("button", { name: "Voltar a conferir" }).click();
    assert.equal(await pontos(p), antes, `"Voltar a conferir" devolve o ponto ${onde}`);
    // Corrigir abre o formulário que o app já usa
    await grupo(p, "Receita do mês").getByRole("button", { name: "Lançar receita" }).click();
    await p.locator("dialog").waitFor();
    assert.match(await p.locator("#modal-title").innerText(), /Registrar receita/);
    await p.locator("dialog .close").click();
    assert.equal(await p.locator(".contador").count(), 1, "continua no Contador depois de fechar");
    assert.deepEqual(erros, [], `sem erros de script ${onde}`);
    await p.close();
  };
  // De três em três: mais rápido, sem sobrecarregar o computador.
  for (let i = 0; i < casos.length; i += 3) await Promise.all(casos.slice(i, i + 3).map(testar));
  // A esposa não vê no Contador valores particulares do administrador.
  const { p, erros } = await abrir(390, "calmo");
  await p.getByRole("button", { name: "Ver como esposa" }).click();
  await p.locator('select[name="navigate"]').selectOption("accountant");
  await p.locator(".contador").waitFor();
  await mesAnterior(p);
  assert.doesNotMatch(await p.locator(".contador").innerText(), /6\.500,00|Empréstimo de exemplo|Conta pessoal/);
  assert.deepEqual(erros, []);
  console.log("contador: ok");
} finally { await browser.close(); }
