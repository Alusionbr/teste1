'use strict';
/*
 * Testes dos cálculos do Controle360 (custo médio, ficha técnica, venda, consignado).
 * Rodar: node --test controle360/tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/* Os arquivos do app são scripts de navegador que penduram tudo em window.C360. */
function carregar() {
  const contexto = { window: {}, Intl, Number, String, Math, Object };
  vm.createContext(contexto);
  for (const arquivo of ['utils.js', 'calculations.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', arquivo), 'utf8'), contexto, { filename: arquivo });
  }
  return contexto.window.C360;
}
const C360 = carregar();
const { number } = C360.utils;
const calc = C360.calc;
const perto = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} esperado ${b}, veio ${a}`);

test('number entende vírgula, milhar com ponto e valores vazios', () => {
  assert.equal(number('12,5'), 12.5);
  assert.equal(number('1.234,56'), 1234.56);
  assert.equal(number('7.5'), 7.5);
  assert.equal(number(' 3 '), 3);
  assert.equal(number(''), 0);
  assert.equal(number(null), 0);
  assert.equal(number('abc', 9), 9);
  assert.equal(number(Infinity), 0);
});

test('custo médio ponderado soma o valor atual com a compra', () => {
  perto(calc.weightedAverageCost(10, 2, 10, 40), 3);
  perto(calc.weightedAverageCost(0, 0, 5, 50), 10);
  perto(calc.weightedAverageCost('4', '2,5', '6', '30'), 4);
});

test('custo médio ignora estoque negativo e não divide por zero', () => {
  perto(calc.weightedAverageCost(-3, 99, 5, 25), 5);
  assert.equal(calc.weightedAverageCost(0, 0, 0, 0), 0);
});

function estadoComFicha(final) {
  return {
    products: [
      { id: 'final', ...final },
      { id: 'fragrancia', avgCost: 0.5 },
      { id: 'vidro', avgCost: 3 },
    ],
    recipes: [
      { finalProductId: 'final', inputProductId: 'fragrancia', quantityPerUnit: 20 },
      { finalProductId: 'final', inputProductId: 'vidro', quantityPerUnit: 1 },
    ],
  };
}

test('ficha técnica soma materiais, mão de obra, custo fixo e perda', () => {
  const r = calc.calculateRecipeCost('final', estadoComFicha({ laborCostPerUnit: 2, overheadCostPerUnit: 1, lossPercent: 10 }));
  perto(r.materialsCost, 13);
  perto(r.baseCost, 16);
  perto(r.lossCost, 1.6);
  perto(r.totalCostPerUnit, 17.6);
});

test('preço sugerido cobre margem e taxas sobre o preço de venda', () => {
  const r = calc.calculateRecipeCost('final', estadoComFicha({ targetMarginPercent: 40, taxFeePercent: 10 }));
  perto(r.totalCostPerUnit, 13);
  perto(r.suggestedSalePrice, 26);
  /* vendendo pelo sugerido, a margem real é a pedida */
  perto(r.marginAtSelectedPrice, 0.4);
});

test('preço manual tem prioridade sobre o sugerido', () => {
  const r = calc.calculateRecipeCost('final', estadoComFicha({ salePrice: 20, taxFeePercent: 10 }));
  perto(r.selectedSalePrice, 20);
  perto(r.grossProfitAtSelectedPrice, 20 - 2 - 13);
});

test('margem mais taxas perto de 100% não gera preço absurdo', () => {
  const r = calc.calculateRecipeCost('final', estadoComFicha({ targetMarginPercent: 90, taxFeePercent: 9 }));
  assert.equal(r.suggestedSalePrice, 0);
});

test('ficha com insumo apagado conta custo zero para ele', () => {
  const e = estadoComFicha({});
  e.products = e.products.filter((p) => p.id !== 'vidro');
  const r = calc.calculateRecipeCost('final', e);
  perto(r.materialsCost, 10);
  assert.equal(r.items.length, 2);
});

test('venda calcula receita líquida, CMV, lucro e margem', () => {
  const m = calc.saleMath({ quantity: 3, unitPrice: 50, discount: 10, fixedFees: 5, feePercent: 10, unitCost: 20 });
  perto(m.grossRevenue, 150);
  perto(m.percentFees, 15);
  perto(m.netRevenue, 120);
  perto(m.cogs, 60);
  perto(m.grossProfit, 60);
  perto(m.margin, 0.5);
});

test('venda com receita líquida zerada não quebra a margem', () => {
  const m = calc.saleMath({ quantity: 1, unitPrice: 10, discount: 10, unitCost: 4 });
  assert.equal(m.margin, 0);
  perto(m.grossProfit, -4);
});

test('consignado: em aberto e saldo com o cliente', () => {
  const c = { quantitySent: 10, quantitySold: 4, quantityReturned: 2, unitPrice: 15, amountPaid: 20 };
  perto(calc.consignmentOpenAmount(c), 40);
  perto(calc.consignmentAvailableWithClient(c), 4);
  perto(calc.consignmentOpenAmount({ ...c, amountPaid: 100 }), 0);
});

test('indicadores contam só o negócio ativo e ignoram estoque de serviço', () => {
  const s = {
    activeBusinessId: 'a',
    products: [
      { businessId: 'a', currentStock: 5, avgCost: 2, minStock: 5 },
      { businessId: 'a', currentStock: 10, avgCost: 1, minStock: 0 },
      { businessId: 'a', type: 'servico', currentStock: 0, avgCost: 0, minStock: 3 },
      { businessId: 'b', currentStock: 100, avgCost: 100, minStock: 200 },
    ],
    sales: [{ businessId: 'a', netRevenue: 100, grossProfit: 40 }, { businessId: 'b', netRevenue: 999, grossProfit: 999 }],
    consignments: [{ businessId: 'a', quantitySold: 2, unitPrice: 10, amountPaid: 5 }],
    orders: [{ businessId: 'a', status: 'pendente' }, { businessId: 'a', status: 'concluido' }, { businessId: 'b', status: 'pendente' }],
  };
  const m = calc.businessMetrics(s);
  perto(m.stockValue, 20);
  assert.equal(m.lowStockCount, 1);
  perto(m.netRevenue, 100);
  perto(m.grossProfit, 40);
  perto(m.consignmentsOpen, 15);
  assert.equal(m.pendingOrders, 1);
  assert.equal(calc.businessMetrics({ activeBusinessId: null }).stockValue, 0);
});
