# Atualização em segundo plano e contas do mês (dezembro de 2026)

## O problema

A cada 60 segundos o app baixava tudo, desabilitava os botões e redesenhava a tela, mesmo sem novidade. Cliques se perdiam, textos digitados fora das janelas sumiam e qualquer falha de internet encerrava a sessão.
Além disso, quando a gravação dava certo e a leitura seguinte falhava, o app mostrava erro. Quem salvava de novo criava um lançamento repetido.

## Como funciona agora

- `refreshQuietly()` em `src/family/app.ts` busca a cada 2 minutos, ao voltar para a aba e quando a internet volta. Não busca com a aba escondida, com janela aberta, durante uma gravação ou se houver algo digitado.
- `api.refresh(accept)` em `src/family/api.ts` compara os dados novos com os da tela. Sem diferença, nada é redesenhado. `accept` é consultado depois da resposta: se a pessoa começou a digitar ou salvar, a resposta é descartada.
- `loadTurn` numera as leituras. Uma resposta antiga nunca substitui uma mais nova.
- `keepView()` em `src/family/tela.ts` mantém rolagem, blocos abertos e foco ao redesenhar.
- A sessão só termina quando o servidor confirma a perda de acesso (`accessLost`). Falha de rede não conta (`isNetworkError`).

## Gravação

- Depois de gravar, `reload()` lê os dados. Se a leitura falhar ou passar de 4 segundos, a gravação continua valendo: o formulário fecha, um aviso explica e `outdated` pede nova leitura.
- Cada inclusão leva um id criado no aparelho. Se a resposta se perder, repetir com o mesmo conteúdo usa o mesmo id e o banco recusa a cópia.
- Alterar ou excluir confere quantas linhas mudaram. Zero linhas vira aviso, não "Alteração salva".

## Contas do mês

- **Despesa fixa:** `recurringLaunched()` reconhece o lançamento por `recurring_id` e `recurring_month`, como o banco grava. Acabou a contagem em dobro.
- **Despesa fixa sem registro:** se o dia passou, ela aparece no Ajudante com "Já paguei" e "Ainda não paguei". Fica fora do total até a resposta. Vale para o mês atual e o anterior.
- **Dívidas:** parcelas em aberto entram no Ajudante, em "A pagar neste mês" e na previsão. A regra é uma só: `parcelasEmAberto()` em `acompanhamento.ts`. Pagamento sem parcela vinculada não quita parcela.
- **Início:** o aviso de atraso usa o plano do Ajudante, com faturas de cartão e dívidas.
- **Fatura antiga sem pagamento:** continua na lista de antigas até alguém confirmar.

## Sem migração

Nada muda no banco. Para desfazer, basta reverter o commit.

## Testes

```bash
cd financeiro360
npm test && npm run test:db && npm run typecheck
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:atualizacao   # sobe servidor e banco simulado sozinho
npx vite --port 5174 --host 127.0.0.1 &
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:fixas
FIN_CHROMIUM=/usr/bin/google-chrome npm run test:lancamentos
```

`test:browser` e `test:faturas` já falhavam antes desta mudança: procuram textos e telas que não existem mais.

## Para continuar

1. Estorno no cartão e crédito de fatura paga a mais.
2. Receita prevista (salário) e dívida de fatura separada do gasto do mês.
3. Aviso quando duas pessoas editam o mesmo lançamento, e histórico com antes e depois.
4. `fin_plan_month` falha para o administrador quando outra pessoa tem despesa fixa pessoal não compartilhada: a regra de privacidade recusa a linha e nenhuma conta do mês é gerada. Falha anterior a esta mudança. A correção é pular essas linhas na função do banco.

Os itens 1 a 4 exigem mudança no banco: escrever a migração, testar em `tests/*-db.test.mjs` e aplicar só com o sim do dono. Dados reais nunca vão para o repositório.
