# Auditoria e insights

Tela "Auditoria e insights" (menu Mais seções, ou o botão em Análises). Só lê os dados que a conta pode ver; nunca grava nada sozinha. Para corrigir, cada item tem o botão Editar do próprio lançamento.

## Arquivos

- `src/family/auditoria.ts`: todas as regras, funções puras.
- `src/family/auditoria-tela.ts`: monta o HTML da tela, recebe as funções de desenho do app.
- `src/family/auditoria.css`: visual da tela.
- `src/family/auditoria.test.ts` e `auditoria-tela.test.ts`: testes (`npm test`).
- `app.ts`: só registra a página `auditoria`, o botão de período (`audit-period`) e mostra o dia da semana nas datas da lista de lançamentos (`dataComSemana`).

## Período

Mês, 3 meses (padrão) ou tudo, a partir do mês escolhido no topo. Faturas, contas fixas e saldos olham o estado de hoje, não o período.

## Regras

| Grupo | Nível | Quando dispara |
| --- | --- | --- |
| Contas a pagar vencidas | alta | Situação "a pagar" e vencimento antes de hoje |
| Faturas que não fecham | alta | Passou o vencimento (próximo dia útil) e falta valor. Olha todos os ciclos desde a primeira compra do cartão |
| | média | Pagamentos maiores que as compras lançadas da fatura |
| | baixa | Pagamento lançado depois do vencimento |
| Contas fixas não lançadas | alta | Despesa fixa dos últimos 3 meses sem lançamento do mês, depois do dia. Reconhece tanto `recurring_id`/`recurring_month` (gerador do banco) quanto `source_ref = recurring:id:mês` |
| Possíveis repetidos | média | Até 5 centavos de diferença, mesmo dia ou dia seguinte, e descrição com palavra em comum ou mesmo cartão |
| | baixa | Mesmo valor e descrição parecida em até 35 dias. Assinaturas, juros, anuidades e fixas ficam fora. Linhas diferentes do mesmo extrato importado nunca contam |
| Dívida antiga como gasto | média | Texto com "sobra do mês", "saldo anterior", "valor pendente do mês" ou "parcelamento de cartão/fatura" |
| Saldo negativo | média | Saldo calculado da conta abaixo de zero |
| Valor fora do normal | média | Acima de R$ 1.000 e pelo menos 5 vezes a mediana da categoria (com 4 ou mais gastos) |
| Divisão que não soma | média | A parte de outra pessoa é zero ou maior que o total |
| Datas estranhas | média/alta/baixa | Pago com data futura; data antes de 2015 ou inválida; vencimento antes da compra |
| Sem conta de origem | média | Pago em dinheiro/Pix/débito sem conta (menos "anotado depois", criado pelo Já paguei) |
| Categoria que parece errada | média | Categoria vazia, "Outros", "revisar" ou "confirmar" |
| | baixa | Palavra da descrição indica outra categoria (vacina → Saúde, anuidade → Taxas, Netflix → Streaming, combustível → Transporte) |
| Em revisão | média | Status em revisão (fora dos totais) |
| Descrições | baixa | Descrição igual à categoria ou genérica sem "onde foi"; restos do PDF importado |

## Consumo, dívida e custo financeiro

- Consumo = gastos, menos dívida antiga relançada, juros, anuidades e tarifas, e menos o que está em revisão.
- Os gastos por dia da semana usam só o consumo, pela data da compra, de segunda a domingo. A média divide pelo número de vezes que aquele dia aparece no período.

## Observações e divisões

O banco não tem campo de observação. A tela junta:

- texto entre parênteses na descrição: "Netflix (metade é da minha mãe)";
- texto depois de "obs:" ou "nota:";
- o campo "onde foi" quando tem R$, parênteses ou palavras como valor, parte, metade, não, paguei, devolvido.

Divisões lidas do texto, nesta ordem: "metade", "meio a meio" ou "50%"; "dividido entre N"; um valor em R$ seguido de quem paga a parte ("R$55 Mãe e Bia", "R$508,44 parte da minha mãe"). Texto sobre sobra, juros, parcela ou mês anterior não vira divisão.

"Quem pagou os gastos da casa" soma o consumo da área Casa por dono do lançamento e simula o meio a meio. É só simulação.

## Para continuar o trabalho

1. Rode `npm ci`, `npm test`, `npm run typecheck` e `npm run build -- --base /teste1/financeiro360/` dentro de `financeiro360/`.
2. Toda regra nova entra em `auditoria.ts` com um teste em `auditoria.test.ts` que falha antes e passa depois.
3. Dados reais nunca entram no repositório, que é público. Teste com dados fictícios.
4. Campos novos no banco (observação, divisão, tipo "dívida de fatura") exigem migração: só com o sim do dono do app.
5. Publicar na main só com o sim do dono do app.
