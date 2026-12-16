'use strict';
/*
 * Teste de ponta a ponta do Controle360 num navegador simulado (jsdom).
 * Preenche os formulários de verdade, clica nos botões e confere estoque,
 * custo médio, vendas e consignado no estado salvo.
 *
 * Rodar (uma vez: npm i --no-save jsdom@26):
 *   node controle360/tests/fluxos.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://localhost/controle360/', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
const { document } = window;

/* respostas das caixas de diálogo do navegador */
const alertas = [];
const respostas = [];
/* o jsdom não traz structuredClone; os navegadores atuais trazem */
window.structuredClone = (valor) => structuredClone(valor);
window.TextEncoder = TextEncoder;
window.TextDecoder = TextDecoder;
window.alert = (msg) => alertas.push(String(msg));
window.confirm = () => true;
window.prompt = () => (respostas.length ? respostas.shift() : null);

for (const arquivo of ['utils.js', 'state.js', 'calculations.js', 'ui.js', 'xlsx-lite.js', 'exportImport.js', 'app.js']) {
  window.eval(fs.readFileSync(path.join(raiz, 'src', arquivo), 'utf8'));
}

const S = window.C360.state;
const estado = () => S.getState();
const doNegocio = (lista) => estado()[lista].filter((item) => item.businessId === estado().activeBusinessId);
const produto = (nome) => estado().products.find((p) => p.name === nome);
const perto = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: esperado ${b}, veio ${a}`);
const hoje = '2026-12-16';

function aba(nome) {
  const botao = document.querySelector(`.tab-button[data-tab="${nome}"]`);
  assert.ok(botao, `aba ${nome} existe`);
  botao.click();
}

function enviar(idForm, valores) {
  const form = document.getElementById(idForm);
  assert.ok(form, `formulário ${idForm} aparece na tela`);
  for (const [nome, valor] of Object.entries(valores)) {
    const campo = form.elements.namedItem(nome);
    assert.ok(campo, `campo ${nome} existe em ${idForm}`);
    if (campo.tagName === 'SELECT') {
      assert.ok([...campo.options].some((o) => o.value === String(valor)), `opção ${valor} existe em ${idForm}.${nome}`);
    }
    campo.value = String(valor);
  }
  const antes = alertas.length;
  form.requestSubmit();
  return alertas.length > antes ? alertas[alertas.length - 1] : null;
}

function clicar(acao, id) {
  const botao = document.querySelector(`[data-action="${acao}"][data-id="${id}"]`);
  assert.ok(botao, `botão ${acao} aparece`);
  const antes = alertas.length;
  botao.click();
  return alertas.length > antes ? alertas[alertas.length - 1] : null;
}

function semErro(msg, onde) {
  assert.equal(msg, null, `${onde} não devia dar erro, deu: ${msg}`);
}

/* 1. negócio */
aba('negocios');
semErro(enviar('businessForm', { name: 'Velas da Casa', defaultTargetMargin: '40', defaultFeePercent: '5' }), 'cadastro do negócio');
assert.equal(estado().businesses.length, 1);
assert.ok(estado().activeBusinessId, 'negócio novo fica ativo');

/* 2. produtos */
aba('produtos');
semErro(enviar('productForm', { name: 'Cera', type: 'materia_prima', unit: 'g', currentStock: '0', avgCost: '0', minStock: '100' }), 'produto Cera');
semErro(enviar('productForm', { name: 'Pote', type: 'embalagem', unit: 'un', currentStock: '0', avgCost: '0' }), 'produto Pote');
semErro(enviar('productForm', { name: 'Vela', type: 'produto_final', unit: 'un', currentStock: '0', avgCost: '0', laborCostPerUnit: '2', lossPercent: '0', salePrice: '30' }), 'produto Vela');
semErro(enviar('productForm', { name: 'Aula', type: 'servico', unit: 'un', currentStock: '0', avgCost: '0', minStock: '5', salePrice: '80' }), 'serviço Aula');
assert.equal(doNegocio('products').length, 4);
assert.equal(produto('Vela').targetMarginPercent, 40, 'margem padrão do negócio vem para o produto');

/* 3. compras e custo médio */
aba('compras');
semErro(enviar('purchaseForm', { productId: produto('Cera').id, quantity: '1000', totalCost: '50', date: hoje }), 'compra de cera');
semErro(enviar('purchaseForm', { productId: produto('Cera').id, quantity: '1000', totalCost: '70', date: hoje }), 'segunda compra de cera');
semErro(enviar('purchaseForm', { productId: produto('Pote').id, quantity: '10', totalCost: '40', date: hoje }), 'compra de potes');
assert.equal(produto('Cera').currentStock, 2000);
perto(produto('Cera').avgCost, 0.06, 'custo médio da cera');
assert.equal(doNegocio('purchases').length, 3);
assert.ok(enviar('purchaseForm', { productId: produto('Pote').id, quantity: '0', totalCost: '10', date: hoje }), 'compra com quantidade zero é recusada');

/* 4. ficha técnica */
aba('fichas');
semErro(enviar('recipeForm', { finalProductId: produto('Vela').id, inputProductId: produto('Cera').id, quantityPerUnit: '200' }), 'ficha cera');
semErro(enviar('recipeForm', { finalProductId: produto('Vela').id, inputProductId: produto('Pote').id, quantityPerUnit: '1' }), 'ficha pote');
assert.match(enviar('recipeForm', { finalProductId: produto('Vela').id, inputProductId: produto('Cera').id, quantityPerUnit: '150' }) || '', /já existe/, 'item repetido na ficha é recusado');
assert.equal(doNegocio('recipes').length, 2);

/* 5. produção */
aba('producao');
assert.match(enviar('productionForm', { finalProductId: produto('Vela').id, quantity: '20', date: hoje }) || '', /insuficiente/, 'produção sem insumo suficiente é recusada');
assert.equal(produto('Cera').currentStock, 2000, 'produção recusada não mexe no estoque');
semErro(enviar('productionForm', { finalProductId: produto('Vela').id, quantity: '5', date: hoje }), 'produção de 5 velas');
assert.equal(produto('Vela').currentStock, 5);
assert.equal(produto('Cera').currentStock, 1000);
assert.equal(produto('Pote').currentStock, 5);
/* custo por vela: 200 g x 0,06 + 1 pote x 4 + mão de obra 2 = 18 */
perto(produto('Vela').avgCost, 18, 'custo médio da vela produzida');

/* 6. venda */
aba('vendas');
assert.match(enviar('saleForm', { productId: produto('Vela').id, quantity: '9', unitPrice: '30', date: hoje }) || '', /insuficiente/, 'venda acima do estoque é recusada');
semErro(enviar('saleForm', { productId: produto('Vela').id, quantity: '2', unitPrice: '30', discount: '0', fixedFees: '0', feePercent: '10', date: hoje }), 'venda de 2 velas');
const venda = doNegocio('sales')[0];
perto(venda.netRevenue, 54, 'receita líquida');
perto(venda.cogs, 36, 'CMV da venda');
perto(venda.grossProfit, 18, 'lucro da venda');
assert.equal(produto('Vela').currentStock, 3);
semErro(enviar('saleForm', { productId: produto('Aula').id, quantity: '1', unitPrice: '80', date: hoje }), 'venda de serviço sem estoque');
assert.equal(produto('Aula').currentStock, 0, 'serviço não mexe em estoque');

/* 7. cliente, pedido e conversão em venda */
aba('clientes');
semErro(enviar('clientForm', { name: 'Loja da Praça' }), 'cliente');
const cliente = doNegocio('clients')[0];
aba('pedidos');
semErro(enviar('orderForm', { clientId: cliente.id, productId: produto('Vela').id, quantity: '1', unitPrice: '32' }), 'pedido');
const pedido = doNegocio('orders')[0];
semErro(clicar('convert-order-sale', pedido.id), 'converter pedido em venda');
assert.ok(estado().orders[0].convertedSaleId, 'pedido guarda a venda gerada');
assert.equal(produto('Vela').currentStock, 2);
assert.equal(doNegocio('sales').length, 3);

/* 8. consignado: envia, cliente vende, devolve e paga */
aba('consignado');
semErro(enviar('consignmentForm', { clientId: cliente.id, productId: produto('Vela').id, quantitySent: '2', unitPrice: '30', date: hoje }), 'envio consignado');
assert.equal(produto('Vela').currentStock, 0);
const consig = () => doNegocio('consignments')[0];
respostas.push('1');
semErro(clicar('consign-sell', consig().id), 'cliente vendeu 1');
assert.equal(consig().quantitySold, 1);
assert.equal(produto('Vela').currentStock, 0, 'venda do consignado não tira de novo do estoque');
respostas.push('5');
assert.match(clicar('consign-return', consig().id) || '', /maior/, 'devolução acima do que está com o cliente é recusada');
respostas.push('1');
semErro(clicar('consign-return', consig().id), 'devolução de 1');
assert.equal(produto('Vela').currentStock, 1, 'devolução volta para o estoque');
perto(window.C360.calc.consignmentOpenAmount(consig()), 30, 'valor em aberto');
respostas.push('30');
semErro(clicar('consign-pay', consig().id), 'pagamento do consignado');
perto(window.C360.calc.consignmentOpenAmount(consig()), 0, 'nada em aberto após pagar');

/* 9. painel */
const m = window.C360.calc.businessMetrics(estado());
assert.equal(m.lowStockCount, 0, 'cera acima do mínimo e serviço não contam como alerta de estoque');
assert.equal(m.pendingOrders, 0);

/* 10. todas as abas abrem sem erro com dados */
for (const nome of ['negocios', 'produtos', 'clientes', 'fornecedores', 'compras', 'fichas', 'producao', 'vendas', 'pedidos', 'consignado', 'tarefas', 'relatorios', 'dados']) {
  aba(nome);
  assert.ok(document.getElementById('view').innerHTML.length > 50, `aba ${nome} desenha conteúdo`);
}

/* 11. os dados continuam depois de recarregar */
const salvo = JSON.parse(window.localStorage.getItem('controle360_multi_v2'));
assert.equal(salvo.products.length, 4, 'dados ficam salvos no navegador');

console.log('ok: fluxos do Controle360 passaram');
