# Acompanhamento de cartões e dívidas

Telas de **leitura** que ajudam a enxergar para onde vai o dinheiro. Nenhuma delas grava dados, muda cálculo, banco, Auth ou RLS: tudo é montado a partir de funções que o app já usava (`invoice`, `purchaseCycle`, `debtRemaining`, `spendingGroups`).

## O que aparece

**Cartões e faturas** (painel "Acompanhe o cartão", acima dos cartões):

- *Comprado no cartão por mês*: valor cheio das compras no dia em que foram feitas, últimos 6 meses.
- *Próximas faturas*: 6 meses pelo mês de vencimento, com a parte parcelada separada da parte à vista. Tocar no mês abre as faturas dele.
- *Parcelamentos em andamento*: cada compra parcelada com parcela atual, quantas faltam, valor por mês, quanto ainda falta pagar e em que mês termina. Respeita os filtros de cartão da tela.

**Início** (quatro painéis antes da "Previsão conhecida"):

- *Gastos no cartão no mês* (painel "Cartões de crédito"): total comprado no cartão no mês, fatia dos gastos lançados, cada cartão com quantas compras e a fatura que vence no mês, e as 5 categorias que mais pesaram no cartão.
- *Já comprometido neste mês e no próximo*: faturas de cartão a pagar (com a parte que são parcelas), contas pendentes e parcelas de dívidas. Só entra o que já está lançado e ainda não foi pago; gastos futuros não entram.
- *Como foi o mês anterior*: entrou, saiu das contas, sobrou ou faltou, gastos lançados, faturas e dívidas pagas e as 3 categorias que mais pesaram. "Sobrou" = entrou menos o que saiu das contas.
- *Dívidas do próximo mês*: faturas de cartão ainda abertas que vencem no mês, parcelas de empréstimos/dívidas ainda não pagas (parcial conta só o que falta) e o saldo devedor cadastrado.

Aviso importante: a "Previsão conhecida" que já existia **não inclui parcelas de dívidas**. O painel novo mostra isso separado e não altera o total da previsão.

## Arquivos

- `src/family/acompanhamento.ts` (+ `.test.ts`): funções puras `parcelamentosAtivos`, `proximasFaturas`, `comprasNoCartaoPorMes`, `resumoDoMes`, `gastosNoCartao`, `comprometidoDoMes`, `dividasDoMes`, `vencimentoDaParcela`.
- `src/family/acompanhamento.css`: estilos dos painéis (usam as variáveis `--e-*` dos estilos visuais, com reserva para o visual original).
- `src/family/app.ts`: funções `cardsTrack` (Cartões) e `overviewTrack` (Início) e a ação `cards-go-month`.
- `src/family/demo.ts`: a demonstração ganhou dados fictícios (um empréstimo de exemplo e lançamentos do mês anterior) para testar.
- `tests/acompanhamento-browser.mjs` (`npm run test:acompanhamento`): testa os 5 estilos em 1440px e 390px só com dados da demonstração.

## Como continuar

- Regra de parcela "restante": conta as parcelas das faturas ainda não fechadas (a aberta e as futuras). Para mudar isso, edite `parcelamentosAtivos`.
- Possíveis próximos passos (precisam de autorização, pois mexem em cálculo): incluir parcelas de dívidas na previsão do próximo mês e mostrar limite usado do cartão.
