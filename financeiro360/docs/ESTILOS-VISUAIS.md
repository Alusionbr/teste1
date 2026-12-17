# Estilos visuais do Financeiro360

Documento de continuidade, para quem for dar seguimento ao trabalho (pessoa ou ferramenta).

## O que existe

Cada pessoa escolhe o estilo do app com 1 clique. São quatro estilos novos, mais o visual anterior como saída de emergência.

| Estilo | Característica | Cor de destaque padrão |
|---|---|---|
| **Calmo** (padrão no primeiro acesso) | Limpo e leve, botões em pílula, fonte Instrument Sans | Índigo `#4338ca` |
| Caderno | Papel quente, títulos com serifa (Fraunces), marca-texto no menu ativo | Azul tinta `#1f3f73` |
| Feira | Cores fortes, contorno grosso e sombra dura, Bricolage Grotesque | Terracota `#c2441c` |
| Noturno | Escuro, números em fonte monoespaçada (Geist Mono) | Âmbar `#e6b04a` |
| Visual anterior | Mantém a aparência de antes e segue Perfil → Aparência → Tema | (a de antes) |

Onde trocar:
- **Barra do topo:** 4 bolinhas coloridas (telas largas) ou um botão de paleta que alterna entre os estilos (celular).
- **Perfil → Aparência → "Estilo do app":** cartões com prévia, cor de destaque (8 cores prontas + "Outra cor") e o botão "Voltar ao visual anterior".

A cor de destaque é lembrada **por estilo**: quem trocar de estilo e voltar reencontra a cor que tinha escolhido. Se a cor escolhida for clara ou escura demais, o app ajusta o tom sozinho para o texto continuar legível (contraste mínimo de 4,5:1).

## Onde está o código

Tudo fica em `financeiro360/src/family/`:

- `estilos.ts`: lógica pura, sem tela. Lista de estilos, cores sugeridas, cálculo de contraste, leitura e gravação da escolha, aplicação no `<html>`.
- `estilos.test.ts`: testes unitários (`npm test`).
- `estilos.css`: variáveis de cada estilo (`--e-*`), ligação delas com as variáveis antigas do app (`--green`, `--ink`, `--f360-*`), ajustes por componente e visual do seletor. É importada **por último** em `app.ts` para ganhar das camadas anteriores.
- `fontes/`: fontes `.woff2` hospedadas no próprio app (licença OFL, ver `fontes/LICENCAS.md`). Assim o app não depende de servidor externo e funciona offline.
- `app.ts`: `seletorEstilo()` (barra do topo), `estiloSettings()` (Perfil), `mudarAparencia()`, os cliques `set-style`, `cycle-style`, `set-accent`, `reset-accent` e o evento `change` do campo `#estilo-cor-livre`. Em `render()`, a escolha é aplicada no `<html>` com `data-estilo` e `data-estilo-ativo`.
- `public/sw.js`: o cache agora inclui `.woff2` (`fin-family-shell-v3`).
- `tests/estilos-browser.mjs`: teste de navegador (`npm run test:estilos`).

## Como a escolha é guardada

Fica no **navegador do aparelho** (`localStorage`):
- `fin360.estilo`: última escolha feita (vale antes de entrar na conta);
- `fin360.estilo:<id do usuário>`: escolha de cada pessoa, que tem prioridade.

Ordem de leitura: da pessoa, depois a geral, depois o padrão (Calmo). Se o armazenamento do navegador estiver bloqueado, o app continua no padrão sem dar erro.

**Limitação conhecida:** a escolha não acompanha a pessoa entre aparelhos. A coluna `palette` da tabela `fin_preferences` só aceita `forest`, `ocean` e `plum` (restrição `CHECK`). Para sincronizar entre aparelhos seria preciso uma migração (por exemplo, uma coluna nova `estilo` e `estilo_cor`). Isso mexe no banco e só deve ser feito com autorização do dono do projeto.

## Como o estilo se encaixa no tema claro/escuro

- Calmo, Caderno e Feira forçam `data-theme="light"`; Noturno força `data-theme="dark"`. Assim as regras escuras antigas servem de rede de segurança no Noturno.
- No "Visual anterior", vale o que está em Perfil → Aparência → Tema.
- O reforço de especificidade `:root[data-estilo-ativo][data-estilo]` no fim de `estilos.css` existe porque o visual anterior tem regras do tema escuro com cores fixas (azul) que ganhariam das nossas.

## Como mexer

- **Mudar uma cor padrão de estilo:** edite `--e-accent` do estilo em `estilos.css` e o campo `cor` em `estiloInfo` (`estilos.ts`), para a bolinha e os cartões ficarem iguais.
- **Adicionar uma cor sugerida:** inclua em `coresSugeridas` (`estilos.ts`). O teste confere o contraste.
- **Criar um estilo novo:** adicione o id em `estilos`, preencha `estiloInfo`, crie o bloco `:root[data-estilo="novo"]` com todas as variáveis `--e-*` e, se quiser, um trecho "sabor" no fim do arquivo. Depois rode os testes.
- **Mapa de rotas:** nos estilos novos as fitas ficam neutras e só a rota escolhida usa a cor de destaque (regras no fim de `estilos.css`, depois de "mapa de rotas").

## Animações do mapa de rotas

Em `money-routes.ts` e `money-routes.css`:
- as fitas têm pontas arredondadas e se desenham da esquerda para a direita ao abrir;
- ao escolher uma rota (clicando no destino **ou na própria fita**), um brilho percorre a fita uma única vez (`path.flow`, removido no fim da animação);
- passar o mouse numa fita mostra a dica "origem → destino · valor" e passar sobre um destino pré-visualiza as fitas dele (`path.peek`);
- cada fita tem uma área de clique invisível mais larga (`path.hit`); a dica não substitui o teclado, que continua usando os botões de destino;
- tudo é desligado com a preferência "reduzir movimento" do aparelho; no estilo Noturno o brilho não aparece.
Teste: `npm run test:mapa-animacoes`.

## Detalhe no próprio lugar: Saldos e dívidas (feito)

Ao tocar em uma conta em "Saldos e dívidas" (ou no botão "Detalhes"), o detalhe abre ali mesmo, sem trocar de página. Cada estilo abre de um jeito:

- **Caderno** e visual original: a folha se desdobra por baixo dos cartões.
- **Calmo**: painel lateral que entra pela direita (em telas até 700px vira folha que sobe de baixo).
- **Feira**: folha de baixo com mola, contorno grosso e fundo escurecido.
- **Noturno**: o painel troca a lista de contas, com brilho âmbar (em telas até 700px vira folha de baixo).

Conteúdo: saldo calculado, gráfico simples da evolução do saldo no período (ou aviso quando só há um dia de movimento), barra "entrou / saiu", os 5 últimos movimentos e o botão "Ver extrato completo". É só leitura: usa os mesmos dados e contas do extrato, não grava nada.

Arquivos:

- `src/family/detalhe-saldo.ts` (+ `.test.ts`): funções puras `serieSaldo`, `caminhoLinha` e `parteEntradas`.
- `src/family/detalhe-saldo.css`: base do painel e animações (todas desligadas com "reduzir movimento").
- `src/family/estilos.css`: bloco "detalhe da conta: cada estilo abre de um jeito".
- `src/family/app.ts`: função `accountDetailPanel`, estado `accountDetail*`, ações `account-detail` / `close-account-detail` e tecla Esc para fechar; o foco vai para o painel ao abrir e volta ao cartão ao fechar.
- `tests/detalhe-saldo-browser.mjs` (`npm run test:detalhe-saldo`): testa os 5 estilos em 1440px, 390px e com movimento reduzido.

## Ainda não implementado

O mesmo detalhe no próprio lugar para cartões e faturas (com ações como "Já paguei") e os efeitos de marca (traço duplo ao pagar no Caderno, carimbo PAGO na Feira, aviso com "Desfazer" no Calmo, brilho âmbar no Noturno). As ações de pagamento gravam dados, então precisam de autorização do dono do projeto e devem ser feitas tela por tela.

## Como desligar tudo

Para voltar ao visual de antes para todo mundo: remova a linha `import "./estilos.css";` de `app.ts`. O app continua funcionando, só sem os estilos novos. Para uma pessoa só: Perfil → Aparência → "Voltar ao visual anterior".

## Como validar

```
npm run typecheck
npm test
npm run build -- --base /teste1/financeiro360/
npm run dev -- --port 5174          # em outro terminal
FIN_CHROMIUM=/caminho/do/chrome npm run test:estilos
FIN_CHROMIUM=/caminho/do/chrome npm run test:mapa-animacoes
```

Para gerar capturas de tela de cada estilo (desktop e celular): `FIN_CAPTURAS=/pasta npm run test:estilos`. O teste usa só os dados fictícios do modo demonstração. Nunca teste com dados reais.

## Cuidados

- Não mexer em dados, cálculos, login, permissões ou tabelas por causa de estilo: é uma camada só de aparência.
- Qualquer trecho novo de tela deve usar as variáveis (`var(--e-paper)`, `var(--e-ink)`, `var(--e-accent)` etc.) em vez de cores fixas, senão ele aparece errado em algum estilo, principalmente no Noturno.
- Alvos de toque de pelo menos 44 px no celular e foco visível por teclado.
