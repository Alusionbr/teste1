# Estorno, receita prevista e histórico de alterações

Etapa que muda o banco. Nenhum lançamento existente é alterado: as colunas novas entram vazias ou desligadas, e as contas de quem não usa os recursos novos continuam iguais.

## Regras

- **Estorno no cartão** (`card_refund`): abate da fatura escolhida e dos gastos da categoria. Não mexe no saldo das contas. Em revisão, ainda não conta. Em fatura alinhada com o banco, só conta se a data for posterior ao alinhamento.
- **Fatura paga a mais**: a tela mostra a sobra. Ela só passa para a fatura seguinte quando alguém toca em "Levar sobra para a próxima fatura" (`card_credit`). O banco aceita uma única passagem por fatura. Excluir o abatimento desfaz.
- **Dívida antiga de fatura** (`invoice_debt`): entra na fatura, mas não nos gastos do mês, porque as compras originais já foram contadas. Lançamentos antigos só mudam se alguém marcar a opção.
- **Receita prevista**: receita fixa (`fin_recurring.kind = 'income'`) ou receita com situação pendente. Aparece no Ajudante e na previsão, sempre separada: não entra no saldo nem cobre conta até "Já recebi".
- **Edição ao mesmo tempo**: `fin_entries.updated_at` é a versão da linha. Se outra pessoa gravou antes, o app avisa o que mudou e não grava. Salvar de novo vale a versão de quem foi avisado.
- **Histórico** (`fin_entry_history`): guarda antes e depois a partir da migração. Só vê quem pode ver o lançamento, e o app não consegue alterar nem apagar. "Ver alterações" aparece em lançamentos alterados desde então.
- **`fin_plan_month`**: pula despesa fixa particular de outra pessoa, em vez de falhar e não gerar nada.

## Como aplicar (só com o sim do dono)

1. Rodar `supabase/seguranca/1-copia.sql`: copia todas as tabelas `fin_*` para a gaveta fechada `fin_copia_20261225`.
2. Aplicar `supabase/migrations/20261225120000_card_refund_expected_income_history.sql`.
3. Rodar `supabase/seguranca/2-conferir.sql`. "diferentes" e "sumiram" precisam ser 0 em todas as tabelas.
4. Só então publicar o app. O app novo precisa das colunas novas para os recursos novos.

De preferência com ninguém lançando durante os passos 1 a 3.

## Como voltar

1. Publicar a versão anterior do app.
2. Rodar `supabase/seguranca/3-voltar.sql`. O que só existe nesta versão vai para as tabelas `volta_*` da gaveta, e nada lançado é perdido.

A gaveta contém dados reais e fica somente no banco. Só apagar com autorização do dono.

## Onde está

- Contas: `src/family/model.ts` (`invoice`, `spendValue`), `insights.ts`, `acompanhamento.ts`, `assistant.ts` (`expectedIncome`).
- Gravação e aviso de conflito: `src/family/api.ts` (`entryChanges`, `conflictMessage`, `history`).
- Telas: `src/family/app.ts` (`card-refund`, `carry-credit`, `recurring-income`, `income-received`, `entry-history`).

## Testes

```bash
npm test && npm run test:db && npm run typecheck
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:atualizacao
npx vite --port 5174 --host 127.0.0.1 &
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:abatimentos
LARGURA=390 FIN_CHROMIUM=/usr/bin/google-chrome npm run test:abatimentos   # celular
```

`tests/card-refund-history-db.test.mjs` cobre a migração, a cópia, a conferência e a volta.

## Para continuar

Telas novas, sem mudança no banco: "Livre para gastar" (saldo menos o que vence, sem contar receita prevista), limites por categoria e resumo do mês. Dados reais nunca vão para o repositório.
