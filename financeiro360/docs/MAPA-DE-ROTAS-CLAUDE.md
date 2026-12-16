# Continuidade: Mapa de rotas do Financeiro360

## Pedido do Beto

No início, logo depois do filtro de período, acima de **Saldos e dívidas**, colocar o cartão **“Pra onde foi o dinheiro?”**. Um clique abre o mapa ali mesmo, sem lotar a abertura. A prévia aprovada tem aparência de aplicativo real: visual sóbrio, sem brilho, sem cores demais e com animação curta ao desenhar as linhas. Só o caminho selecionado se destaca. Sem loop, respeitando redução de movimento. Deixar usável no celular e no computador.

- **Casa:** mostrar despesas compartilhadas confirmadas: à vista com conta autorizada, ou compras em cartões autorizados. Compra no cartão entra uma única vez pelo valor registrado, sem exigir conta de débito. Fatura, principal de dívida e transferência não entram como novas despesas.
- **Por conta:** mostrar as saídas confirmadas da conta selecionada, agrupadas por destino. Pagamento da fatura, transferência e principal têm rótulos próprios. A compra no cartão não baixa a conta; o pagamento, se vinculado, baixa uma vez na lógica original. Os totais de Casa e Por conta não precisam ser iguais.
- **Angélica:** nos dois filtros, só entram contas com acesso ao extrato e lançamentos já permitidos. Conta privada do Beto não aparece em seleção, caminhos, total, tooltip ou detalhes. Ver apenas um saldo compartilhado não concede acesso ao extrato. Não alargar acesso privado do membro para o admin.
- Usar a mesma semana/mês do painel, totais em centavos, indicação de recorte vazio e detalhes com data, origem e valor. Lançamento sem conta não ganha uma origem por suposição.

## Onde continuar

Repositório: `Alusionbr/teste1`, projeto `financeiro360`. Parta da versão efetivamente publicada, não recomece o layout do zero. Em `src/family/money-routes.ts` ficam o cálculo de leitura, filtros e controle da interação. `money-routes.css` tem o visual e movimento. `app.ts` monta o componente abaixo de saldos e dívidas. `src/family/money-routes.test.ts` e `tests/money-routes-browser.mjs` testam a separação dos fluxos. Prévia aprovada: arquivo **Financeiro360 - Mapa interativo.html**, enviado na conversa do Beto.

## Próxima melhoria sugerida ao Claude

Refine a hierarquia e o espaçamento, a leitura das linhas no celular e o foco de teclado. Preserve a entrada em um clique e uma só animação curta. Se fizer sentido, ofereça um resumo em lista para telas muito estreitas, com os mesmos dados autorizados. Entregue diff, capturas de celular e desktop e o que foi verificado. Não mexa em banco, RLS, dados reais, saldos-base, cálculos de fatura ou permissões; não publique sem autorização. O mapa é somente leitura e não é fonte oficial de saldo bancário. Não transforme despesas históricas em nova movimentação.

Validação: `npm run build`, `npm test`, `npm run test:db`. Em modo demonstração, execute `npm run test:mapa` e as regressões `npm run test:extrato` e `npm run test:gasto-rapido` (use `FIN_TEST_URL` para apontar ao servidor local e `FIN_CHROMIUM` se necessário). Valide mês/semana, zero, dados ocultos, perfis, cartão/fatura e transferência, sem usar contas reais. Separe sempre testes fictícios de produção.
