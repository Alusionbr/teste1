# Fliperama Neon

Cinco jogos de arcade originais que rodam direto no navegador, no celular e no computador. Sem anúncios, sem compras, sem cadastro e sem servidor. Os recordes ficam guardados no próprio aparelho.

**Jogar:** https://alusionbr.github.io/teste1/fliperama/

| Máquina | Pasta | Gênero | Modos |
|---|---|---|---|
| **Neo Blocks** | `neo-blocks/` | blocos que caem | Clássico, Tempo, Turbo, Sobrevivência, Puzzle, Laboratório, Gravidade, Zen |
| **Encaixe 8×8** | `encaixe/` | quebra-cabeça de peças | Clássico, Relógio |
| **Chuva de Cristais** | `cristais/` | combine três | Clássico, Turbo |
| **Serpente Neon** | `serpente/` | cobrinha | Clássico, Sem bordas, Labirinto |
| **Ricochete** | `ricochete/` | quebra-tijolos | Campanha, Uma vida |

O endereço antigo `/neo-blocks/` continua funcionando: a pasta `neo-blocks/` na raiz do repositório só redireciona para `fliperama/neo-blocks/`.

## Controles

- **Celular:** botões grandes embaixo da tela (seguram para repetir), deslizar o dedo na Serpente, arrastar peças no Encaixe e arrastar a raquete no Ricochete.
- **Computador:** setas (e WASD na Serpente, no Ricochete e nos Cristais); Espaço para a ação principal; P ou Esc pausa; Enter começa. Cada jogo mostra as teclas embaixo da tela e no botão de ajuda (?).
- O jogo pausa sozinho quando a aba perde o foco.

## Instalar e jogar sem internet

A entrada tem manifesto e service worker (`sw.js`). No celular, “Adicionar à tela inicial” instala o fliperama como app, e depois da primeira visita ele abre sem internet. O service worker só funciona em `http`/`https`; abrindo pelo `file://` os jogos rodam, mas sem o modo offline.

## Como está organizado

```txt
fliperama/
  index.html, entrada.css, entrada.js   página de entrada com as máquinas e os recordes
  manifest.webmanifest, sw.js           instalação e modo sem internet
  icone.svg, icone-192.png, icone-512.png
  gerar-icones.js                       gera os PNG (node fliperama/gerar-icones.js)
  comum/fliperama.js                    biblioteca comum (window.Fliperama)
  comum/fliperama.css                   visual comum dos jogos novos
  <jogo>/index.html                     tela do jogo
  <jogo>/nucleo.js                      regras puras, sem tela (testáveis no Node)
  <jogo>/jogo.js                        desenho, sons e controles
  neo-blocks/                           o jogo original, com estrutura própria
  testes/                               testes automáticos
```

### Biblioteca comum (`comum/fliperama.js`)

`Fliperama.partida(cfg)` cuida de tudo que se repete: laço de tempo fixo, painel de início/pausa/fim, troca de modo, placar, recorde por modo, pausa automática, som e teclado. Cada jogo passa:

- `id`, `nome`, `modos` (`{chave: {nome, descricao}}`), `instrucao`;
- `teclas` (`{código da tecla: ação}`), `repetir` (ações que repetem ao segurar);
- `preparar(modo)`, `passo(dt)`, `desenhar(dt)`, `agir(acao, fase)`.

Recordes: `localStorage["fliperama:recorde:<jogo>:<modo>"]`. O Neo Blocks guarda nas chaves antigas `neo_blocks_best_<modo>`, que a entrada também lê.

## Testes

```bash
# regras dos jogos (Node 22, sem dependências)
node --test fliperama/testes/*.test.js

# lista do modo sem internet
node fliperama/testes/offline.js

# abre a entrada e cada jogo, joga um pouco de cada modo e falha em qualquer erro
npm install --prefix /tmp/fliperama-teste jsdom@26
NODE_PATH=/tmp/fliperama-teste/node_modules node fliperama/testes/telas.js
```

O GitHub Actions (`.github/workflows/fliperama-check.yml`) roda os três em todo PR que mexe no fliperama.

## Para continuar o trabalho

1. **Regras do projeto:** tudo em português do Brasil; nada de anúncios, compras ou login; nenhum nome, personagem ou visual de jogo comercial existente; commits em nome do dono do repositório.
2. **Publicação:** o GitHub Pages publica a branch `main` inteira. Trabalhe numa branch, abra PR e só faça merge com o “sim” do dono.
3. **Jogo novo:** copie a pasta de um jogo parecido (`serpente/` é o modelo mais simples), troque `nucleo.js` e `jogo.js`, acrescente a máquina na lista `MAQUINAS` de `entrada.js`, os arquivos na lista `ARQUIVOS` do `sw.js` (e aumente `VERSAO`), e escreva um `testes/<jogo>.test.js`. O `testes/offline.js` acusa se faltar algum arquivo no `sw.js`.
4. **Mudou qualquer arquivo listado no `sw.js`?** Aumente `VERSAO` (por exemplo `fliperama-v2`), senão quem já instalou continua vendo a versão antiga até o service worker atualizar sozinho.
5. **Antes de abrir PR:** rode os três testes acima e teste no celular (tela em pé) e no computador.

## Ideias para depois

- Mais máquinas: corrida de obstáculos, defesa contra naves, labirinto com fantasmas próprios, pinball simples.
- Placar das últimas partidas e estatísticas por jogo.
- Opção de vibração no celular e de alto contraste.
- Desafio do dia (mesma semente de sorteio para todos).
