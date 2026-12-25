// Atualização em segundo plano, com um banco simulado (a demonstração não usa esse caminho).
// Sobe o próprio servidor local; nunca fala com o banco real.
import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { demoData, ADMIN } from "../src/family/demo.ts";

const BANCO = "https://banco-de-teste.supabase.co";
process.env.VITE_SUPABASE_URL = BANCO;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_teste";
const server = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { port: 5199, host: "127.0.0.1" }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({
  ...(process.env.FIN_CHROMIUM ? { executablePath: process.env.FIN_CHROMIUM } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const dados = demoData();
dados.accounts = dados.accounts.map((conta) => ({ ...conta, current_balance_cents: conta.opening_cents }));
for (const item of dados.entries) item.updated_at = null;
let versoes = 0;
let leitura = "ok", gravacao = "ok", linhas = 1, sessao = true;
const b64 = (valor) => Buffer.from(JSON.stringify(valor)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 36000;
const user = { id: ADMIN, aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const sessaoSalva = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ADMIN, exp, role: "authenticated" })}.x`, refresh_token: "r", token_type: "bearer", expires_in: 36000, expires_at: exp, user };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

const context = await browser.newContext({ viewport: { width: 1366, height: 599 } });
await context.addInitScript((s) => {
  localStorage.setItem("financeiro360-family-auth", JSON.stringify(s));
  const original = window.setInterval;
  window.setInterval = (fn, ms, ...resto) => { if (ms === 120000 && !window.__rodada) { window.__rodada = fn; return 0; } return original(fn, ms, ...resto); };
}, sessaoSalva);
const page = await context.newPage();
page.setDefaultTimeout(8000);
const erros = [];
page.on("pageerror", (e) => erros.push(e.message));
await page.route(`${BANCO}/**`, async (route) => {
  const req = route.request(), url = new URL(req.url()), nome = url.pathname.split("/").pop();
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
  await new Promise((fim) => setTimeout(fim, 40));
  if (nome === "user") {
    if (leitura === "sem-rede") return route.abort();
    return route.fulfill({ status: sessao ? 200 : 403, headers: cors, json: sessao ? user : { code: 403, error_code: "session_not_found", msg: "Session not found" } });
  }
  if (nome !== "fin_account_overview" && req.method() !== "GET") {
    if (gravacao === "sem-rede") return route.abort();
    const lista = dados[nome.replace("fin_", "")];
    if (req.method() === "POST") {
      const linha = JSON.parse(req.postData());
      if (lista.some((item) => item.id === linha.id))
        return route.fulfill({ status: 409, headers: cors, json: { code: "23505", message: `duplicate key value violates unique constraint "${nome}_pkey"` } });
      lista.push(linha);
      if (gravacao === "resposta-perdida") return route.abort();
      return route.fulfill({ status: 201, headers: cors, body: "" });
    }
    let mudou = linhas;
    if (nome === "fin_entries" && req.method() === "PATCH" && linhas) {
      // Como no banco: só altera se a versão pedida ainda for a gravada.
      const alvo = lista.find((item) => `eq.${item.id}` === url.searchParams.get("id"));
      const versao = url.searchParams.get("updated_at");
      mudou = versao === null || versao === (alvo.updated_at ? `eq.${alvo.updated_at}` : "is.null") ? 1 : 0;
      if (mudou) Object.assign(alvo, JSON.parse(req.postData()), { updated_at: `2026-12-24T10:00:0${++versoes}.123456+00:00` });
      if (gravacao === "resposta-perdida") return route.abort();
    }
    return route.fulfill({ status: 204, headers: { ...cors, "content-range": `*/${mudou}` }, body: "" });
  }
  if (leitura === "sem-rede") return route.abort();
  if (leitura === "oscila" && nome === "fin_goals") return route.fulfill({ status: 503, headers: cors, json: { message: "indisponível" } });
  let corpo = nome === "fin_account_overview" ? dados.accounts : nome === "fin_homes" ? [dados.home] : dados[nome.replace("fin_", "")] || [];
  if (nome === "fin_members" && url.searchParams.get("user_id")) corpo = corpo.filter((m) => m.user_id === ADMIN);
  const inicio = Number(url.searchParams.get("offset") || 0), limite = Number(url.searchParams.get("limit") || 1e6);
  return route.fulfill({ status: 200, headers: cors, json: corpo.slice(inicio, inicio + limite) });
});

const passo = (texto) => console.log("✓", texto);
const rodada = async () => {
  const travados = await page.evaluate(() => {
    window.__tela = document.querySelector("#app").firstElementChild;
    window.__rodada();
    return [...document.querySelectorAll("#app button")].filter((b) => b.disabled).length;
  });
  await page.waitForTimeout(500);
  return { travados, refeita: await page.evaluate(() => document.querySelector("#app").firstElementChild !== window.__tela) };
};
const ir = (destino) => page.evaluate((p) => {
  const select = document.querySelector('select[name="navigate"]');
  select.value = p; select.dispatchEvent(new Event("change", { bubbles: true }));
}, destino);
let centavos = 10;
const gastoRapido = async (descricao) => {
  await page.getByRole("button", { name: "Gasto rápido", exact: true }).first().click();
  const f = page.locator("#quick-expense-form");
  await f.locator('[name="description"]').fill(descricao);
  await f.locator('[name="amount"]').fill(`12,${++centavos}`);
  await f.locator('[name="category"]').selectOption({ index: 1 });
  await f.locator('[name="account_id"]').selectOption({ index: 1 });
  await f.locator('button[type="submit"]').first().click();
};
const quantos = (descricao) => dados.entries.filter((item) => item.description === descricao).length;

try {
  await page.goto("http://127.0.0.1:5199/");
  await page.locator(".app-shell").waitFor();

  assert.deepEqual(await rodada(), { travados: 0, refeita: false });
  passo("sem novidade: nenhum botão trava e a tela não é refeita");

  // Em todas as telas, uma novidade precisa conseguir entrar (nenhum campo parece "digitado" em repouso).
  const telas = await page.locator('select[name="navigate"] option').evaluateAll((itens) => itens.map((item) => item.value));
  for (const tela of telas) {
    await ir(tela);
    await page.evaluate(() => document.activeElement?.blur());
    dados.home.name = `Casa ${tela}`;
    assert.deepEqual(await rodada(), { travados: 0, refeita: true }, `a tela ${tela} não recebeu a novidade`);
  }
  passo(`novidade aparece sozinha nas ${telas.length} telas`);

  await ir("overview");
  await page.evaluate(() => { document.querySelectorAll("#app details").forEach((d) => { d.open = true; }); window.scrollTo(0, 500); });
  dados.home.name = "Casa rolada";
  assert.equal((await rodada()).refeita, true);
  assert.deepEqual(await page.evaluate(() => [Math.round(scrollY), [...document.querySelectorAll("#app details")].every((d) => d.open)]), [500, true]);
  passo("novidade mantém a rolagem e os blocos abertos");

  await ir("invoice-import");
  const texto = page.locator('[name="invoice_text"]');
  await texto.evaluate((campo) => { const d = campo.closest("details"); if (d) d.open = true; });
  await texto.fill("05/10/2026;Compra;76,89");
  dados.home.name = "Casa digitando";
  assert.equal((await rodada()).refeita, false);
  assert.equal(await texto.inputValue(), "05/10/2026;Compra;76,89");
  passo("texto digitado não se perde, mesmo com novidade no banco");

  await ir("overview");
  for (const falha of ["oscila", "sem-rede"]) {
    leitura = falha;
    // A checagem de acesso só acontece depois que as novas tentativas de leitura acabam.
    const checou = page.waitForRequest((r) => r.url().endsWith("/auth/v1/user"), { timeout: 20000 });
    assert.deepEqual(await rodada(), { travados: 0, refeita: false });
    await checou;
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.querySelector("#app").firstElementChild === window.__tela), true);
  }
  leitura = "ok";
  passo("falha de internet não desloga nem mexe na tela");

  // Clique durante a busca precisa funcionar na hora.
  await page.evaluate(() => { window.__rodada(); document.querySelector('[data-action="nav"][data-page="cards"]').click(); });
  assert.match(await page.locator("h1").innerText(), /Cart/);
  await page.waitForTimeout(500);
  await ir("overview");
  passo("clique durante a busca é atendido");

  const formulario = page.locator("#quick-expense-form");
  const oscilaDepois = page.waitForRequest((r) => r.method() === "POST" && r.url().includes("fin_entries")).then(() => { leitura = "oscila"; });
  await gastoRapido("Padaria oscilou");
  await oscilaDepois;
  await formulario.waitFor({ state: "detached" });
  assert.match(await page.locator("#app").innerText(), /não precisa salvar de novo/);
  assert.equal(quantos("Padaria oscilou"), 1);
  leitura = "ok";
  await page.waitForFunction(() => { window.__rodada(); return !/não precisa salvar de novo/.test(document.querySelector("#app").innerText); }, null, { polling: 500, timeout: 20000 });
  passo("gasto salvo com leitura falhando: fecha o formulário, avisa e não duplica");

  gravacao = "resposta-perdida";
  await gastoRapido("Resposta perdida");
  await page.locator("dialog .notice").waitFor();
  gravacao = "ok";
  await formulario.locator('button[type="submit"]').first().click();
  await formulario.waitFor({ state: "detached" });
  assert.equal(quantos("Resposta perdida"), 1);
  passo("resposta perdida no caminho: tentar de novo não duplica");

  await gastoRapido("Padaria oscilou 2"); await formulario.waitFor({ state: "detached" });
  await gastoRapido("Padaria oscilou 3"); await formulario.waitFor({ state: "detached" });
  assert.equal(quantos("Padaria oscilou 2") + quantos("Padaria oscilou 3"), 2);
  passo("gastos diferentes continuam entrando");

  linhas = 0;
  await ir("entries");
  await page.locator('[data-action="edit-entry"]').first().evaluate((botao) => botao.click());
  await page.locator('#entry-form button[type="submit"]').first().click();
  await page.locator("dialog .notice").waitFor();
  assert.match(await page.locator("dialog .notice").innerText(), /Nada foi salvo/);
  await page.locator('dialog [data-action="close"]').last().click();
  linhas = 1;
  passo("edição que o banco não aplicou é avisada");

  // Duas pessoas no mesmo lançamento: a segunda gravação não pode apagar a primeira em silêncio.
  const alvo = dados.entries.find((item) => item.id === "demo-rent");
  const editar = async (descricao) => {
    await page.locator(`[data-action="edit-entry"][data-id="${alvo.id}"]`).first().evaluate((botao) => botao.click());
    await page.locator('#entry-form [name="description"]').fill(descricao);
  };
  const salvar = () => page.locator('#entry-form button[type="submit"]').first().click();
  const fechado = () => page.locator("#entry-form").waitFor({ state: "detached" });
  await editar("Aluguel A"); await salvar(); await fechado();
  await editar("Aluguel B"); await salvar(); await fechado();
  assert.equal(alvo.description, "Aluguel B", "uma pessoa só edita quantas vezes quiser");
  await editar("Minha versão");
  Object.assign(alvo, { amount_cents: 777, updated_at: "2026-12-24T11:00:00.5+00:00" });
  await salvar();
  await page.locator("dialog .notice").waitFor();
  assert.match(await page.locator("dialog .notice").innerText(), /alterado por outra pessoa.*valor/);
  assert.deepEqual([alvo.description, alvo.amount_cents], ["Aluguel B", 777]);
  await salvar(); await fechado();
  assert.equal(alvo.description, "Minha versão", "salvar de novo, já avisado, vale a versão da pessoa");
  passo("edição ao mesmo tempo é avisada e não apaga a outra");

  await editar("Resposta caiu");
  gravacao = "resposta-perdida";
  await salvar();
  await page.locator("dialog .notice").waitFor();
  gravacao = "ok";
  await salvar(); await fechado();
  assert.equal(alvo.description, "Resposta caiu");
  passo("alteração com resposta perdida: tentar de novo não vira falso aviso de outra pessoa");

  dados.entry_history = [{ id: "h1", entry_id: alvo.id, actor_id: ADMIN, action: "UPDATE", created_at: "2026-12-24T10:00:00Z",
    before: { ...alvo, amount_cents: 165000 }, after: { ...alvo, amount_cents: 777 } }];
  await page.locator(`[data-action="entry-history"][data-id="${alvo.id}"]`).first().evaluate((botao) => botao.click());
  await page.locator(".entry-history").waitFor();
  assert.match(await page.locator(".entry-history").innerText(), /valor: R\$\s1\.650,00 → R\$\s7,77/);
  await page.locator('dialog [data-action="close"]').last().click();
  passo("histórico mostra antes e depois");

  sessao = false; leitura = "oscila";
  await rodada();
  await page.locator('input[type="password"]').waitFor({ timeout: 20000 });
  assert.match(await page.locator("#app").innerText(), /acesso expirou/);
  passo("sessão realmente expirada pede a senha");

  assert.deepEqual(erros, []);
  console.log("Atualização silenciosa: tudo certo.");
} finally {
  await browser.close();
  await server.close();
}
