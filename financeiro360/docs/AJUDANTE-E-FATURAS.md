# Faturas pelo vencimento, correção rápida e Ajudante de contas

Data: 07/12/2026. Estado: implementado e testado (unidade, banco e navegador em modo demonstração). Sem migração de banco.

## O problema que motivou a mudança

O cartão **BV** (e também o **Americanas**) fecha no dia 26 e vence no dia 01 do mês seguinte. Internamente, o app identifica cada fatura pelo **mês em que ela fecha** (campos `first_invoice_month` e `invoice_month`, formato `AAAA-MM`). A tela mostrava esse mês cru:

- Na tela de cartões, escolher **dezembro** mostrava a fatura que fecha em 26/12 e **vence em 01/01**. A fatura que vence em **01/12** só aparecia escolhendo **novembro**. Resultado: "não consigo ver nem alterar a fatura de dezembro da BV".
- Ao lançar uma compra, o campo "Primeira fatura" pedia um mês. Quem escolhia "dezembro" pensando no vencimento colocava a compra na fatura de **janeiro**. Exemplo real de 07/12/2026: duas "Taxa" de 23/11 no cartão Americanas foram para a fatura que vence em 01/01/2027, quando pela data deveriam estar na de 01/12/2026.
- Não havia botão para tirar uma compra da fatura errada sem abrir o formulário completo, e nada avisava quando o mesmo gasto era lançado de novo (há um "Show Bluey e Bingo" de R$ 165,00 de 24/10 lançado duas vezes no Americanas, em faturas diferentes).

Os dados existentes **não foram alterados**. Com a tela nova, quem lançou consegue conferir e corrigir com um toque.

## Regra nova (vale para todas as telas)

> A fatura é sempre mostrada pelo **mês em que vence**, como no app do banco. O ciclo interno (mês de fechamento) continua igual no banco de dados.

Funções puras em `src/family/model.ts` (testadas em `model.test.ts`):

| Função | O que faz |
| --- | --- |
| `cycleDueMonth(card, ciclo)` | mês em que vence a fatura do ciclo |
| `cycleForDueMonth(card, mêsDoVencimento)` | ciclo da fatura que vence naquele mês |
| `cycleDueDate` / `cycleClosingDate` | datas completas de vencimento e fechamento |
| `invoiceTitle(card, ciclo)` | "Fatura de dezembro/2026" (pelo vencimento) |
| `invoiceDates(card, ciclo)` | "vence 01/12/2026 · fecha 26/11" |
| `purchaseCycle(card, data)` | ciclo automático de uma compra |
| `similarEntries(lançamentos, novo)` | lançamentos iguais (tipo, valor, data, cartão/conta) para avisar duplicata |

Regra para quem continuar: **nunca exiba `first_invoice_month`/`invoice_month` diretamente**. Use `invoiceTitle`/`invoiceDates`. Na tela de cartões, a variável global `month` significa "mês do vencimento"; converta com `selectedCycle(card)` antes de chamar `invoice()` ou `invoiceInstallments()`.

## O que mudou na tela

**Cartões e faturas**
- Título "Faturas que vencem em dezembro/2026" e botões ‹ mês anterior / próximo mês ›.
- Cada cartão mostra uma faixa com as últimas faturas (paga, em aberto, vencida, sem compras). Um toque abre a fatura.
- A lista de compras da fatura abre sozinha (até 12 compras) e cada compra tem **Editar**, **‹ Fatura anterior**, **Próxima fatura ›** e **Excluir**. Mover leva a compra (e as parcelas seguintes) um ciclo para trás ou para frente.

**Organização do painel de cada cartão** (`cardPanel()` em `app.ts`, visual em `src/family/cards.css`), de cima para baixo:
1. Nome, titular, dias de fechamento e vencimento, e selo de situação (Vencida, Em aberto, Paga, Sem compras).
2. Valor a pagar em destaque, com a data limite; ao lado, total e já pago.
3. Botão principal "Registrar pagamento" (só aparece se falta pagar).
4. Faixa do histórico de faturas e a linha "Compras de hoje entram…".
5. Lista de compras com correção rápida.
6. "Mais opções do cartão" recolhido: alinhar com o valor do banco, editar, unir duplicado, arquivar, excluir e compartilhar.

Ordem dos cartões: vencidas primeiro, depois em aberto, pagas e, por fim, os sem compras no mês. Os sem compras viram uma lista compacta ("N cartões sem compras…"), e o botão "Abrir" mostra o painel completo. Os filtros ficam recolhidos em "Filtrar cartões".

**Formulários**
- "Em qual fatura entra?" virou uma lista: "Automática: Fatura de dezembro/2026 (vence 01/12/2026 · fecha 26/11)" e as próximas. A lista se atualiza quando muda o cartão ou a data.
- "Qual fatura você pagou?" mostra as faturas pelo vencimento com quanto falta em cada uma.
- Alinhar fatura e Importar fatura também usam o vencimento.
- Depois de salvar, a mensagem diz em qual fatura a compra entrou.
- Ao salvar um gasto igual a outro já existente (mesmo valor, data e cartão/conta), o app pergunta antes. A orientação é usar "Editar" no lançamento existente.

## Ajudante de contas (menu "Ajudante")

Não é inteligência artificial: são regras fixas em `src/family/assistant.ts` (testadas em `assistant.test.ts`). A tela fica em `assistantPage()` dentro de `app.ts` e o visual em `src/family/assistant.css`.

O que mostra:
1. **Anel de cobertura**: quanto do que vence nas próximas 5 semanas o dinheiro conhecido cobre; quanto falta ou sobra; quanto falta pagar para fechar o mês.
2. **Dicas** com cor (vencida, vence em breve, falta dinheiro, sobra, contas sem saldo).
3. **Simulador "Entrou dinheiro?"**: digita valor e conta e vê na hora como o plano muda. Nada é gravado; o botão "Registrar essa entrada" abre o formulário de receita já preenchido.
4. **Ordem de pagamento**: cada fatura/conta com data, barra de cobertura e "Pagar com <conta> · valor". Botões Pagar, Ver compras e "Já paguei".
5. **Quanto deixar em cada conta**: reservar x livre por conta.
6. **Antigas sem pagamento registrado** (mais de 45 dias): ficam fora do plano e podem ser confirmadas com "Já paguei".

Regras de prioridade:
1. Fatura de cartão vencida.
2. Conta a pagar vencida.
3. O que vence primeiro; no mesmo dia, cartão → boleto → despesa fixa prevista.
4. Para cada item, a conta que paga sozinha e sobra menos; se nenhuma paga sozinha, junta das maiores.
5. Só usa saldos informados. Não inventa juros.

"Já paguei" registra um pagamento de fatura **sem conta vinculada** (não mexe em saldo), para faturas pagas fora do app. Para contas a pagar, só muda o estado para pago.

Observação sobre os dados reais em 07/12/2026: nenhum pagamento de fatura havia sido registrado no app. Por isso o Ajudante mostra faturas antigas na seção de confirmação. Basta tocar em "Já paguei" nas que já foram quitadas.

## Como testar

```sh
npm test               # unidade, inclui model.test.ts e assistant.test.ts
npm run test:db        # banco em PGlite
npm run typecheck
npm run dev            # e, em outro terminal:
npm run test:faturas   # navegador: ajudante, simulador, histórico, mover compra, pagamento
```

`tests/browser-smoke.mjs` já estava desatualizado antes desta mudança: ele procura o título "Seu mês, sem complicação.", e a tela inicial hoje diz "Acompanhe seu dinheiro.".

## Próximos passos sugeridos

- Aviso no Início com a próxima fatura e o que falta no mês, levando ao Ajudante.
- Dia do salário (receita recorrente) para o Ajudante dizer "até o próximo salário".
- Dívidas com data de parcela entrarem na ordem de pagamento (hoje nenhuma dívida cadastrada tem data).
- Atualizar `tests/browser-smoke.mjs` para os textos atuais da tela inicial.

## Relatos, correção com motivo e conferência (07/12/2026, segunda entrega)

### Lógica parecida com a do Mobills
- Estados da fatura: **Aberta** (ainda recebe compras), **Fechada** (já fechou e ainda não venceu), **Vencida**, **Paga**, **Futura** (só parcelas de meses seguintes) e **Sem compras**. Função `invoiceState()` em `app.ts`.
- O mês no topo de todas as telas virou "‹ Dez 2026 ›" em português. O campo nativo do navegador aparecia em inglês.
- Regra da compra retroativa: a fatura é decidida pela **data da compra** (fecha dia 26: compra de 30/08 → fatura que vence 01/10). Para outra fatura, a pessoa escolhe e explica o motivo.

### Botão flutuante "Relatar"
- Fica em todas as telas (no celular, acima da barra de baixo). Abre o diálogo com três tipos: "Algo está errado", "Sugestão de melhoria" e "Dúvida".
- Junto do texto vai, automaticamente: tela, mês, cartão filtrado, último aviso mostrado, tamanho da tela, nome de quem relatou e horário.
- A pessoa vê os próprios relatos com a situação (Recebido, Em análise, Resolvido, Não será feito) e a resposta. O administrador vê todos e muda a situação, escrevendo a resposta.
- Código: `src/family/feedback.ts`; visual em `src/family/feedback.css`.
- Tabela: `public.fin_feedback`, migração `supabase/migrations/20261207120000_family_feedback.sql`, testada em `tests/feedback-db.test.mjs`. RLS: cada um lê os próprios relatos, o administrador lê todos e só ele resolve.
- **Aplicada em produção em 07/12/2026** (projeto `iowuejrpzoibyidiuvpt`). Testes feitos lá: RLS ligado, quatro políticas, sem acesso para `anon`, e gravação como membro (desfeita em seguida). Se o banco ficar fora do ar, o relato vai para uma fila no aparelho (`localStorage`, chave `fin-feedback-fila`) e é reenviado ao abrir o app, a cada 2 minutos e quando a internet volta.

### Correção de fatura com motivo
- Em cada compra da fatura: **Mudar fatura…** abre o diálogo. Ele mostra a data da compra (editável), a lista de faturas pelo vencimento com as etiquetas "pela data da compra" e "está aqui hoje", motivos prontos para tocar e um campo livre.
- **No computador:** arrastar a compra até outro mês da faixa de faturas abre o mesmo diálogo, já com o mês escolhido.
- As setas ‹ › continuam valendo para mover com um toque.
- **Toda correção grava um relato do tipo `correction`.** O `context` leva: compra, valor, data, cartão, fechamento e vencimento, de qual vencimento para qual, o vencimento pela data da compra e por onde foi feita (`dialog`, `arrows`, `review`, `review-keep`, `drag-or-review`). Esse é o histórico para descobrir onde a regra não bate com o banco.

### Conferir compras fora da data
- `invoiceMismatches()` em `model.ts` lista as compras cuja fatura gravada é diferente da fatura pela data da compra.
- O aviso aparece na tela de cartões e no diálogo de relatos. Para cada compra: "Usar a data da compra", "Escolher outra…" ou "Está certo" (com motivo). Por cartão: "Usar a data da compra em todas".
- O que a pessoa confirmou ou moveu de propósito sai da lista. **Limite:** essa lista de confirmadas fica no aparelho (`fin-conferencia-ok`). Melhoria futura: guardar no banco.
- Dados reais em 07/12/2026: 40 compras estavam nessa situação (BV, Americanas, Itaú Ponto Frio, Nubank, Sam's e Riachuelo), quase todas lançadas de uma vez em 05/11 e 17/11 com a fatura de novembro forçada. Nada foi alterado direto no banco: a correção é feita pela tela, e cada uma fica registrada com motivo.

### Como ler os relatos (para quem for continuar)
```sql
select created_at, kind, status, message, context->>'description' as compra,
       context->>'from_due' as de, context->>'to_due' as para, context->>'by_purchase_date_due' as pela_data
from public.fin_feedback order by created_at desc;
```

### Lançar vários de uma vez
- O botão **Lançar vários** fica na tela de cartões e na tela Dinheiro. Também há um atalho no topo do formulário de novo gasto.
- Cada linha tem data, descrição, valor total, "Pagou com" (qualquer cartão ou conta), parcelas (só no cartão) e categoria.
- Botões por linha: Repetir linha (copia tudo para lançar a mesma compra com outra data) e Tirar linha. "Adicionar linha" herda a data, o cartão e a categoria da linha anterior.
- Embaixo de cada linha aparece, em tempo real, a fatura em que a compra vai cair ("→ Fatura de dezembro/2026 (vence 01/12/2026)") e, em laranja, o aviso de duplicata: igual a um lançamento já salvo (mesmo valor, data e cartão/conta) ou a outra linha da lista.
- Ao salvar com duplicatas, o app pergunta: OK salva tudo; Cancelar salva só as que não são repetidas.
- Código: `batchModal()`, `syncBatch()` e o envio do `#batch-form` em `app.ts`; visual em `feedback.css`.
