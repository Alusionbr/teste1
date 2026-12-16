# Conferência da lógica (dezembro de 2026)

Revisão das contas do app sem mudar telas: faturas, saldos, pagamentos e vencimentos.
O jeito de usar continua o mesmo.

## O que foi conferido e está certo

- **Faturas pelo vencimento:** o total de cada fatura bate com a soma das compras e parcelas do ciclo,
  e os pagamentos registrados quitam a fatura certa. A regra do cliente (`purchaseCycle` / `invoiceMonth`)
  é a mesma do gatilho do banco (`set_invoice_start`).
- **Saldo das contas:** a conta do app (`balance`) é a mesma da função do banco (`fin_account_overview`):
  saldo informado + movimentos pagos depois da data do saldo. Transferências entram e saem; compras no
  cartão não mexem no saldo; pagamento de fatura sai da conta escolhida.
- **Ajudante:** ordem das contas, faturas vencidas, despesas fixas e uso do saldo conhecido seguem as regras de
  `docs/AJUDANTE-E-FATURAS.md`.

## O que foi corrigido

1. **"Contas vencidas" no Início** agora usa a mesma regra do Ajudante: só contas a pagar fora do cartão,
   e a conta sem data de vencimento usa a própria data. Antes, uma compra no cartão marcada "a pagar"
   aparecia como conta vencida (ela já está na fatura) e uma conta sem vencimento nunca aparecia.
   Função: `isOverdueBill` em `src/family/model.ts`.
2. **Cartão arquivado ou unido a outro** não soma mais em "A pagar neste mês" nem na previsão do próximo mês.
   O Ajudante e a tela de cartões já ignoravam esses cartões. Função: `activeCards`.
3. **Compra no cartão não fica "a pagar" sozinha:** ao salvar, uma compra no cartão com situação "A pagar"
   vira "No cartão" (quem se paga é a fatura). "Em revisão" continua valendo. Função: `normalizeCardStatus`,
   aplicada em `api.save`. Na lista de lançamentos, essas compras mostram "No cartão" e não têm mais o botão
   "Marcar pago", que não fazia nada com a fatura.
4. **Aviso de saldo negativo:** depois de salvar um pagamento, gasto ou transferência que sai de uma conta,
   ou de marcar uma conta como paga, o app avisa quando o saldo conhecido daquela conta fica negativo.
   Não bloqueia nada, só pede para conferir se saiu mesmo dessa conta ou atualizar o saldo.
   Função: `negativeBalance`. Com "Ocultar valores" ligado, o aviso não mostra o número.

## Ajuste pequeno de uso

- **Gasto rápido lembra como foi pago da última vez** (Pix/débito ou qual cartão), neste aparelho.
  Menos escolhas a cada lançamento. Fica só no `localStorage` (`fin-gasto-rapido-ultimo`), sem migração.

## Sem migração

Nenhuma mudança no banco. Não há SQL para aplicar.

## Como testar

```bash
cd financeiro360
npm ci
npm test            # testes de regra, incluindo os novos "conferência: ..."
npm run test:db     # banco local (PGlite)
npm run typecheck
npm run build -- --base /teste1/financeiro360/
```

No navegador (modo demonstração ou com a conta real):

1. Lance uma compra no cartão e escolha "A pagar" em Situação. Ao salvar, ela aparece como "No cartão".
2. Lance um pagamento de fatura saindo de uma conta com saldo menor que o valor. Aparece o aviso de saldo negativo.
3. Abra o Gasto rápido, salve com um cartão e abra de novo: o cartão já vem escolhido.
4. Arquive um cartão com fatura em aberto: "A pagar neste mês" no Início diminui.

## Para continuar (outra pessoa ou outra ferramenta)

- Antes de mexer, leia os comentários e o histórico dos documentos do Financeiro360 no Drive (pasta "Controle Financeiro").
- Regras de negócio ficam em `src/family/model.ts` e `src/family/assistant.ts`; a tela em `src/family/app.ts`.
- Toda regra nova ganha teste em `src/family/model.test.ts` ou `assistant.test.ts`.
- Dados reais nunca vão para o repositório.
- Publicar na `main` dispara o deploy do GitHub Pages: só com o "sim" do dono.
