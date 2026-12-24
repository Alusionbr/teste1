import assert from "node:assert/strict";
import test from "node:test";
import { telaAuditoria, type Contexto } from "./auditoria-tela.ts";
import { demoData } from "./demo.ts";
import { brl, today } from "./model.ts";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const contexto = (over: Partial<Contexto> = {}): Contexto => ({
  hoje: today(),
  mes: today().slice(0, 7),
  periodo: "3m",
  nomeMes: (m) => m,
  esc,
  brl,
  button: (acao, texto, tipo = "primary", extra = "") => `<button class="${tipo}" data-action="${acao}" ${extra}>${texto}</button>`,
  icon: () => "<svg></svg>",
  nome: () => "Pessoa",
  podeEditar: () => true,
  ...over,
});

test("a tela de auditoria desenha todas as seções com os dados da demonstração", () => {
  const html = telaAuditoria(demoData(), contexto());
  for (const trecho of ["Auditoria e insights", "INSIGHTS", "INCONSISTÊNCIAS", "DIAS DA SEMANA", "PAGAMENTOS DIVIDIDOS", "OBSERVAÇÕES", "Como as regras funcionam"])
    assert.ok(html.includes(trecho), `falta “${trecho}”`);
  assert.ok(html.includes('data-action="audit-period"'));
  assert.ok(/segunda[\s\S]*domingo/.test(html), "a semana começa na segunda e termina no domingo");
});

test("a tela escapa o texto dos lançamentos e esconde Editar sem permissão", () => {
  const data = demoData();
  data.entries.push({ ...data.entries.find((e) => e.kind === "expense")!, id: "x", description: "<b>Teste</b> (metade é da tia)", date: today(), amount_cents: 1000 });
  const comEditar = telaAuditoria(data, contexto());
  assert.ok(comEditar.includes("&lt;b&gt;Teste&lt;/b&gt;"));
  assert.ok(!comEditar.includes("<b>Teste</b>"));
  assert.ok(comEditar.includes('data-action="edit-entry"'));
  const semEditar = telaAuditoria(data, contexto({ podeEditar: () => false }));
  assert.ok(!semEditar.includes('data-action="edit-entry"'));
});

test("a tela funciona sem nenhum lançamento", () => {
  const data = demoData();
  data.entries = [];
  data.recurring = [];
  const html = telaAuditoria(data, contexto({ periodo: "all" }));
  assert.ok(html.includes("Nenhuma inconsistência encontrada"));
  assert.ok(html.includes("Sem gastos de consumo no período"));
});
