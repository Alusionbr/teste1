# Contador da casa

Tela que confere os lançamentos do mês e explica o resultado em frases. **Só leitura:** não muda lançamento, cálculo existente, banco, Auth ou RLS. Não há SQL para aplicar.

## O que aparece

- **Resultado do mês:** entrou, saiu das contas, sobrou ou faltou, gastos lançados, o que mais pesou e a comparação com o mês anterior.
- **Conferência:** pontos do mês, cada um com o botão que abre o formulário que o app já usa.
- **Cadastro:** contas sem saldo e dívidas sem saldo devedor. Vale para todos os meses.

Entradas: menu "Contador" e botão "Conferir no Contador" no painel do mês anterior, no Início.

## Regras (`src/family/contador.ts`)

| Grupo | Quando aponta |
| --- | --- |
| Receita do mês | Mês já terminado, com gasto e sem receita recebida |
| Vencidas sem pagamento | Vem do Ajudante (`assistantPlan`), pelo mês do vencimento |
| Sem origem ou destino | Em revisão, ou categoria com "revisar" ou "confirmar" |
| Repetidos | Dono, tipo, data, valor, conta, cartão, parcelas e descrição iguais |
| Gastos em "Outros" | Categoria Outros, Diversos ou Sem categoria |
| Pagos sem conta | Pago fora do cartão, sem conta vinculada |
| Fatura diferente da data | `invoiceMismatches`, menos os já confirmados em "Conferir compras fora da data" |

- Cada pessoa só recebe pontos do que pode corrigir.
- Mês em andamento: compara com o mês anterior até o mesmo dia e não cobra receita.
- "Está certo" fica no `localStorage`, por pessoa e por aparelho (`fin-contador-ok:<usuário>`). A chave inclui o conteúdo do lançamento: se ele mudar, o ponto volta. Vencidas e cadastro não têm "Está certo"; saem quando são resolvidas.
- O total usa `financialTotals`, a mesma conta do Início. Transferências e lançamentos em revisão não entram.

## Arquivos

- `src/family/contador.ts` e `contador.test.ts`: regras puras e testes.
- `src/family/contador.css`: visual da tela, com as variáveis `--e-*` dos estilos.
- `src/family/app.ts`: `accountantPage`, `contadorAcoes` e as ações `accountant-month`, `accountant-ok` e `accountant-undo`.
- `tests/contador-browser.mjs`: os 5 estilos em 1440px e 390px, mais a visão da esposa, só com dados fictícios.

## Testar

```bash
npm test && npm run typecheck
npx vite --port 5174 --host 127.0.0.1 &
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:contador
```

## Para continuar

1. Bater o saldo com o banco e fechar o mês. Precisa guardar o fechamento no banco: fazer cópia antes, testar a volta e só aplicar com o sim do dono.
2. Resultado da casa separado do da empresa.
3. Arquivo do período para enviar a um contador. O app não calcula impostos.

Para retirar a tela: tire `accountant` de `nav`, `primaryNav` e `views` em `app.ts`, e o botão "Conferir no Contador" de `overviewTrack`. Nenhum dado é afetado. Dados reais nunca vão para o repositório.
