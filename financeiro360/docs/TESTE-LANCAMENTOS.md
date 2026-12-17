# Teste dos lançamentos

Este documento explica como os lançamentos (gastos, receitas, contas a pagar, transferências, pagamento de fatura e de dívida) são testados e o que foi encontrado na revisão de 17/12/2026.

## Como rodar

```bash
cd financeiro360
npm test                    # testes de lógica (inclui a matriz de lançamentos)
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:lancamentos   # teste de ponta a ponta no navegador
```

O teste de navegador usa só o botão "Explorar demonstração" (dados fictícios e temporários). Nunca rode contra a conta real. O servidor local precisa estar no ar (`npx vite --port 5174 --host 127.0.0.1`) ou aponte `FIN_TEST_URL` para outro endereço.

## O que a matriz de lógica cobre (`src/family/lancamentos-matriz.test.ts`)

- Compra no cartão em 3 cartões diferentes (fecha dia 10, 28 e 30), 8 valores, 6 quantidades de parcelas (1 a 48), 9 datas de borda (fim de mês, ano bissexto, virada de ano) e fatura automática ou escolhida à mão: são 2.592 combinações. Em todas, a soma das parcelas é o valor total, a diferença entre parcelas é de no máximo 1 centavo, há uma parcela por fatura e a compra no cartão não mexe no saldo da conta.
- Pagar fatura: valor exato quita, valor maior vira crédito, pagamento pendente não conta, e pagar fatura não vira gasto.
- Todos os tipos juntos em 5 meses: gasto total, recebido, pago, "comprado", "devido", "comprometido", mapa de rotas e extratos dão números inteiros, coerentes entre si e sem contar nada duas vezes. Em revisão não entra nos gastos; conta a pagar entra nos gastos e não sai da conta.
- Transferência: o que sai de uma conta entra na outra (a soma dos efeitos é zero).
- Validação: tudo o que o formulário não pode aceitar (valor zero, negativo ou quebrado, descrição vazia ou longa, data inválida, parcelas fora de 1 a 48, cartão ou conta faltando, transferência para a mesma conta, parcela de dívida fora de 1 a 360).
- Virada do dia de fechamento: dia 10 ainda é a fatura do mês, dia 11 vai para a seguinte.

## O que o teste de navegador cobre (`tests/lancamentos-browser.mjs`)

Pelos formulários de verdade, conferindo Dinheiro, Contas, Cartões e Início:

1. Gasto no Pix, no cartão à vista, parcelado informando o total e parcelado informando o valor de cada parcela.
2. Conta a pagar (marcar como paga depois), receita, pagamento de fatura (parcial e total), pagamento de parcela de empréstimo e transferência entre contas.
3. Erros de validação (valor vazio, zero, letras, descrição vazia, data vazia, sem categoria, parcelas 0 e 49): nada é salvo.
4. Aviso de lançamento repetido (recusar não salva).
5. Editar valor e descrição, trocar Pix por cartão, excluir.
6. Datas de fechamento (dia 10 e dia 11), parcelamento com centavos, escolher a fatura à mão, "Próxima fatura ›" e "‹ Fatura anterior", "Mudar fatura…", mudar de 3 para 6 parcelas, excluir compra parcelada.
7. "Lançar vários de uma vez" (linha incompleta é recusada, depois salva), lançamento em revisão e confirmação, gasto rápido no cartão.
8. Nenhuma tela mostra `NaN`, `undefined` ou `Infinity` e a página não dá erro.

## O que foi encontrado

**Corrigido.** O aviso "Já existe um lançamento parecido" não aparecia quando a compra parcelada era digitada pelo valor de cada parcela (por exemplo 3 × R$ 100,00). O aviso comparava R$ 100,00 com o total salvo (R$ 300,00) e deixava passar a repetição. Agora a comparação usa o mesmo total que será salvo (arquivo `src/family/app.ts`, no envio do formulário de lançamento).

**Para decidir (não alterei, mexe em visibilidade):**

1. Quem é administrador e lança um gasto da casa pelo formulário completo ("Lar / família") deixa o lançamento privado. Já o gasto rápido e o "Lançar vários" deixam o gasto da casa compartilhado com a família. O texto do documento `FAMILY-OPERATIONS.md` diz que o administrador decide compartilhar, então o formulário completo pode estar certo, mas os três caminhos se comportam de forma diferente. Decidir se o padrão do administrador para "Lar / família" deve ser compartilhado nos três.
2. No pagamento de fatura e de parcela de empréstimo, o campo "Conta usada" começa em "Sem conta vinculada". Se a pessoa não escolher a conta, o pagamento entra em "Saiu das contas", mas o saldo de nenhuma conta diminui. Vale pensar em sugerir a conta do titular por padrão.
3. No "Lançar vários", se uma linha falhar ao salvar no servidor, as anteriores já foram salvas e o formulário continua aberto. Só acontece com erro de rede ou de permissão.

## Regras de saldo que podem parecer erro, mas são de propósito

- O saldo-base de uma conta já inclui tudo o que aconteceu até a data dele. Um lançamento feito no mesmo dia do saldo-base não muda o saldo. Ao criar uma conta nova, use uma data de alguns dias antes.
- O mês de referência é global. Ao pagar fatura na tela de Cartões, o app leva você ao mês de vencimento dessa fatura.
- Pagamento de fatura e pagamento de principal não são gastos: o gasto é contado na compra, uma vez só.

## Como continuar

Quem for mexer nos lançamentos deve rodar `npm test` e `npm run test:lancamentos` antes de abrir PR. Para cobrir um caso novo, acrescente uma linha na matriz (`lancamentos-matriz.test.ts`) ou um passo no teste de navegador, usando a função `compra`, `falta` (valor que falta de uma fatura) ou `preencher`, que já existem no arquivo.
