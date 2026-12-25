# CLAUDE.md — repositório de ferramentas

## Estrutura do repositório

Este repositório é um conjunto de ferramentas independentes que rodam no navegador. A raiz é a página de índice; cada ferramenta mora na própria pasta.

```txt
index.html            página de ferramentas (a primeira página)
hub/styles.css        visual da página de ferramentas
hub/tools.js          lista das ferramentas: array HUB_TOOLS
estante/              aplicativo de letras e cifras para palco (PWA)
controle360/          aplicativo de estoque, custos, vendas e consignado
parque/               mapa do Beto Carrero World com GPS, rotas e grupo (PWA)
karaoke/              karaokê da família: playlists, playback, letra sincronizada e controle pelo celular (PWA)
jogos/                jogos de tabuleiro em 3D com mesa pela internet: Conquista, Magnata e Ludo (PWA)
tools/make-icons.js   gera os ícones PNG do Estante com a zlib do Node
tools/make-park-data.js  converte o recorte do OpenStreetMap em parque/park-data.js
tools/make-karaoke-icons.js  gera os PNG do Karaokê a partir de karaoke/icon.svg (Playwright)
tools/make-conquista-map.js  gera jogos/mapa-conquista.js a partir do Natural Earth
tools/make-jogos-icons.js  gera os PNG da Mesa de Jogos (Playwright)
.github/workflows/    publica a raiz no GitHub Pages a cada push na main
```

Regras gerais:

- Uma ferramenta = uma pasta autossuficiente na raiz. Não misture arquivos de ferramentas diferentes.
- Publicar ferramenta nova = criar a pasta e acrescentar um objeto em `HUB_TOOLS` (`hub/tools.js`).
- Nada de servidor, login, banco externo ou biblioteca de terceiros: JavaScript puro, offline.
- Cada ferramenta guarda os dados no armazenamento local do navegador e oferece exportação.

As seções abaixo detalham cada ferramenta: **Controle360 Multi**, **Estante**, **Mapa do Parque**, **Karaokê em Casa** e **Mesa de Jogos**.

---

# Controle360 Multi (`controle360/`)

## Finalidade

Este projeto é um MVP local para controlar múltiplos negócios no mesmo sistema:

- estoque de matéria-prima, embalagens, produtos finais, kits, mercadorias e serviços;
- custo médio ponderado;
- ficha técnica / composição de produto;
- custo de produção;
- preço sugerido de venda por margem desejada e taxas;
- vendas com CMV e lucro bruto;
- pedidos pendentes, em preparo, prontos, despachados e concluídos;
- quadro Kanban de tarefas;
- consignado por cliente;
- clientes, fornecedores e relatórios.

O sistema deve continuar **sem dados de exemplo preenchidos**. Configurações padrão como unidades, tipos e status podem existir, mas não cadastrar produtos/clientes/fichas automaticamente.

---

## Contexto de uso

O usuário quer liberdade para trabalhar com vários negócios. Exemplos:

1. Essências aromáticas: matéria-prima, vidro, rótulo, caixa, tampa, lacre, embalagem, mão de obra e perda técnica.
2. Marmitas/alimentos: ingredientes, embalagem, produção, venda, canal e CMV.
3. Revenda/mercadorias: compra, custo médio, venda, estoque e consignado.
4. Serviços com materiais: pode usar produtos físicos e custo rateado.

Não crie lógica presa a um único nicho. Use nomes genéricos: produto, matéria-prima, embalagem, ficha técnica, pedido, venda, cliente, fornecedor, consignado.

---

## Princípios obrigatórios

### 1. Revisão humana fácil

- Código em arquivos pequenos e com nomes claros.
- Evitar abstração excessiva.
- Funções devem ter responsabilidade única.
- Não misturar regra de negócio com CSS.
- Não esconder cálculo importante em função sem nome claro.
- Não adicionar bibliotecas externas sem necessidade real.
- Preferir JavaScript puro no MVP.

### 2. Estoque nunca deve ser alterado sem movimentação

Toda alteração relevante no estoque físico deve gerar registro em `stockMovements`:

- compra: `entrada_compra`;
- produção: `saida_producao_insumo` e `entrada_producao_produto_final`;
- venda: `saida_venda`;
- envio consignado: `saida_envio_consignado`;
- devolução consignada: `entrada_devolucao_consignado`;
- ajustes futuros: `ajuste_manual` com motivo obrigatório.

### 3. Produto final deve ser calculável por ficha técnica

Um produto final ou kit pode consumir qualquer quantidade de:

- matéria-prima;
- embalagem;
- mercadoria comprada pronta;
- outro item físico, desde que não consuma ele mesmo.

A ficha técnica fica em `recipes`.

### 4. CMV deve usar custo no momento da venda

Venda direta usa `product.avgCost` no momento da venda.

Venda via consignado usa `costAtSend`, porque o estoque central já foi baixado no envio.

### 5. Consignado não é venda no envio

Envio consignado significa:

```txt
Estoque central -> estoque sob responsabilidade do cliente
```

A venda só acontece quando o cliente informa venda. O pagamento é outro evento.

---

## Estrutura de arquivos

```txt
controle360/
├── index.html
├── README.md
├── build-mobile.js
├── controle360-mobile.html
├── src/
│   ├── utils.js           # helpers puros: moeda, número, data, id, HTML escape
│   ├── state.js           # estado local, persistência e acesso aos dados
│   ├── calculations.js    # cálculos de custo, preço, CMV, consignado e métricas
│   ├── ui.js              # geradores de HTML reutilizáveis
│   └── app.js             # telas, eventos e fluxos de negócio
├── styles/
│   └── main.css
├── docs/
│   ├── regras-negocio.md
│   ├── modelo-dados.md
│   ├── fluxos-operacionais.md
│   └── roadmap.md
└── tests/
    └── checklist-manual.md
```

---

## Modelo de dados principal

O estado fica no LocalStorage em `controle360_multi_v2`.

Coleções principais:

- `businesses`
- `products`
- `clients`
- `suppliers`
- `purchases`
- `stockMovements`
- `recipes`
- `productions`
- `sales`
- `orders`
- `consignments`
- `consignmentEvents`
- `tasks`

Toda coleção operacional, exceto `businesses`, deve ter `businessId`.

---

## Campos importantes de produto

```js
{
  id,
  businessId,
  name,
  type,
  unit,
  currentStock,
  avgCost,
  salePrice,
  minStock,
  laborCostPerUnit,
  overheadCostPerUnit,
  lossPercent,
  targetMarginPercent,
  taxFeePercent,
  notes
}
```

Tipos aceitos no MVP:

- `materia_prima`
- `embalagem`
- `produto_final`
- `mercadoria`
- `kit`
- `servico`

---

## Fórmulas obrigatórias

### Custo médio ponderado

```txt
novo_custo_medio = (estoque_atual * custo_medio_atual + valor_nova_entrada) / (estoque_atual + quantidade_entrada)
```

### Custo de produto por ficha técnica

```txt
custo_materiais = soma(qtd_por_unidade * custo_medio_do_item)
base = custo_materiais + mao_de_obra_por_unidade + custo_fixo_rateado_por_unidade
perda = base * perda_percentual
custo_final_unidade = base + perda
```

### Preço sugerido

```txt
preco_sugerido = custo_final_unidade / (1 - margem_desejada - taxas_percentuais)
```

Exemplo: custo R$ 10, margem desejada 50%, taxa 5%:

```txt
preço = 10 / (1 - 0,50 - 0,05) = 22,22
```

### Venda

```txt
receita_bruta = quantidade * preco_unitario
receita_liquida = receita_bruta - desconto - taxa_fixa - taxa_percentual
cmv = quantidade * custo_unitario_no_momento
lucro_bruto = receita_liquida - cmv
margem = lucro_bruto / receita_liquida
```

---

## Regras para próximas alterações

Antes de alterar código:

1. Leia `controle360/docs/regras-negocio.md`.
2. Confira se a alteração afeta estoque, CMV, produção ou consignado.
3. Se afetar cálculo, altere primeiro `controle360/src/calculations.js`.
4. Se afetar estrutura de dados, atualize `controle360/docs/modelo-dados.md`.
5. Se criar novo fluxo, atualize `controle360/docs/fluxos-operacionais.md`.
6. Rode o checklist manual em `controle360/tests/checklist-manual.md`.

Não implemente recursos novos diretamente em `controle360/src/app.js` sem avaliar se a lógica pertence a `calculations.js` ou `state.js`.

---

## Não fazer

- Não preencher produtos, clientes ou fichas de exemplo.
- Não apagar histórico de movimentação ao corrigir estoque.
- Não misturar consignado com venda imediata.
- Não usar FIFO/LIFO nesta versão.
- Não adicionar login, servidor, Firebase ou banco externo antes de estabilizar o MVP local.
- Não transformar serviços em estoque físico.
- Não permitir estoque negativo sem uma regra explícita de ajuste futuro.

---

## Ideias aprovadas para evolução

Prioridade alta:

1. Edição de registros com trilha de auditoria.
2. Ajuste manual de estoque com motivo obrigatório.
3. Multi-item por venda e pedido.
4. Relatório de contas a receber e a pagar.
5. Impressão/geração de etiqueta ou lista de separação.
6. Conversão para IndexedDB para maior volume de dados.
7. Exportação CSV por módulo.

Prioridade média:

1. Múltiplas tabelas de preço por canal.
2. Lotes e validade.
3. Comissão de vendedor ou consignado.
4. Anexar comprovante/foto/nota fiscal.
5. Controle de entregas e rastreio.

Prioridade futura:

1. SQLite local com app desktop.
2. Firebase/Supabase para multi-dispositivo.
3. App iOS/Android.
4. Painel web com login.

---

## Estado atual do MVP

Funciona localmente abrindo `controle360/index.html` no navegador.

Persistência atual: LocalStorage.

Inclui:

- cadastro de negócios;
- cadastro de produtos e custos;
- clientes;
- fornecedores;
- compras com custo médio;
- ficha técnica;
- cálculo de custo e preço sugerido;
- produção com baixa de insumos;
- vendas com CMV;
- pedidos em Kanban;
- tarefas em Kanban;
- consignado com venda, devolução e pagamento;
- relatórios básicos;
- backup JSON.

---

## Atualização: exportação/importação e interface

### Novos arquivos

```txt
controle360/src/xlsx-lite.js     # motor .xlsx em JS puro (escreve ZIP "stored", lê com a API nativa de descompressão)
controle360/src/exportImport.js  # camada de domínio: Excel completo, CSV por módulo e JSON (exportar/importar)
```

### Regras

- `controle360/src/xlsx-lite.js` é genérico e sem regra de negócio: só converte `[{name, rows}]` em `.xlsx` e de volta. Não colocar lógica de negócio aqui.
- `controle360/src/exportImport.js` define o mapa `COLLECTIONS` (coleção → aba → ordem de colunas) e os rótulos em português. Ao adicionar um campo novo a uma coleção, inclua a chave em `fields` e, se for número, em `NUMERIC_KEYS`; se for data, em `DATE_KEYS`.
- Excel é backup **completo e reversível**: a aba `Backup_NAO_EDITAR` carrega `settings`, `meta` e `activeBusinessId`. As abas de dados são a fonte de verdade dos registros.
- Importação (Excel ou JSON) passa por `state.replaceState`, que normaliza o estado. Sempre pedir confirmação antes de substituir.
- Não adicionar biblioteca externa para Excel: o motor próprio mantém o projeto offline e revisável.

### Interface

- Cabeçalho e barra de abas fixos; abas roláveis no celular; toasts para sucesso/erro (`window.C360.app.toast`).
- `window.C360.app = { refresh, toast }` é o ponto de reentrada usado por `exportImport.js` após importar.

---

## Atualização: Sistema de ajuda contextual (tooltips)

### Objetivo

Fornecer explicações simples e em linguagem acessível ("para leigos") sobre termos técnicos e campos do sistema, sem sobrecarregar a interface.

### Implementação

**CSS** (`controle360/styles/main.css`):

- `.help[data-tip]`: ícone circular verde com letra "i", 16×16px, cursor `help`.
- `.help-tip`: balão fixo (position: fixed) com fundo escuro, max-width 280px, texto branco pequeno, transição de opacidade/visibilidade.
- Viewport clamping: tooltip responde automaticamente se não couber acima (aparece abaixo), com margem de 10px da borda.
- Responsivo em mobile: max-width ajustado para `min(280px, calc(100vw - 24px))`.

**JavaScript** (`controle360/src/app.js`):

- `ensureTip()`: cria ou retorna singleton `<div class="help-tip">`.
- `showTip(target)`: lê `data-tip` do elemento, posiciona tooltip acima (ou abaixo se sem espaço), torna visível.
- `hideTip()`: remove classe `.show` (animação de saída).
- `bindHelpTips()`: escuta `mouseover`, `mouseout`, `focusin`, `focusout`, `click`, `scroll`, `resize`.

**Texto de ajuda** (`controle360/src/ui.js`):

- Dicionário `HELP` com ~22 chaves em português.
- Chaves: `valorEstoque`, `alertasEstoque`, `receitaLiquida`, `lucroBruto`, `consignadoAberto`, `pedidosPendentes`, `margemDesejada`, `taxasPadrao`, `tipoProduto`, `estoqueInicial`, `custoMedioInicial`, `precoVendaManual`, `estoqueMinimo`, `maoDeObra`, `custoFixo`, `perdaTecnica`, `margemDesejadaProduto`, `taxasProduto`, `valorTotalCompra`, `fichaTecnica`, `qtdPorUnidade`, `precoSugerido`, `qtdProduzida`, `canal`, `descontoTotal`, `taxaFixaTotal`, `taxaPercentual`, `cmv`, `precoCombinado`, `statusInicial`, `consignado`, `qtdEnviada`, `precoCombinadoConsig`.
- Função `help(keyOrText)`: gera `<span class="help" data-tip="...">i</span>`.
- Função `fieldLabel(text, helpKey)`: rótulo + ícone na mesma linha.
- Função `metric(label, value, helpKey)`: métrica do dashboard com ícone opcional.
- Função `section(title, description, content, titleHelp, right)`: seção com ícone no título (opcional).

### Como usar

**Adicionar ajuda a um campo:**

```js
// Em renderXyz():
UI.fieldLabel('Margem desejada (%)', 'margemDesejada')
```

**Adicionar ajuda a uma métrica:**

```js
UI.metric('Receita líquida', U.money(value), 'receitaLiquida')
```

**Adicionar ajuda ao título de uma seção:**

```js
UI.section('Vendas', 'Registre vendas e calcule CMV', content, 'cmv')
```

**Adicionar uma nova chave de ajuda:**

1. Edite `HELP` em `controle360/src/ui.js`.
2. Use a chave em qualquer `help(keyOrText)`, `fieldLabel`, `metric`, ou `section`.
3. Pronto: não precisa recompilar ou regenerar o arquivo mobile (veja abaixo).

### Acessibilidade

- Ícones têm `tabindex="0"` → acessíveis por teclado.
- `role="button"` + `aria-label` com texto completo.
- Funciona em desktop (hover), mobile (tap), e teclado (Tab + Enter/Space).

---

## Build mobile: sincronizar versões

### Arquivo de build

```txt
controle360/build-mobile.js    # Node.js script que inline CSS e todos os .js em um único HTML
```

### Como usar

```bash
node controle360/build-mobile.js [caminho/de/saida/controle360-mobile.html]
# Padrão: controle360/controle360-mobile.html
```

### O que faz

1. Lê `controle360/index.html`, `controle360/styles/main.css` e todos os `controle360/src/*.js`.
2. Substitui `<link href="styles/main.css">` por `<style>...</style>` com conteúdo inline.
3. Substitui cada `<script src="src/X.js">` por `<script>...</script>` com conteúdo inline.
4. Verifica se nenhuma referência externa restou (error se encontrar).
5. Salva em um arquivo HTML único (auto-contido, ~124 KB).

### Quando atualizar

**Sempre que alterar:**

- `controle360/styles/main.css`
- Qualquer arquivo em `controle360/src/` (utils, state, calculations, ui, app, exportImport, etc.)

**Depois rode:**

```bash
node controle360/build-mobile.js
```

Isso regenera `controle360/controle360-mobile.html` com as mudanças. Ambas as versões (desktop = index.html + arquivos, mobile = arquivo único) ficam sincronizadas.

### Verificação

- ✅ Desktop: abrir `controle360/index.html` (carrega CSS e JS de arquivo).
- ✅ Mobile: abrir `controle360/controle360-mobile.html` (carrega tudo inline, funciona offline 100%).
- ✅ Console: nenhuma referência externa, nenhum erro 404.

---

# Estante (`estante/`)

## Finalidade

Leitor de letras e cifras para uso **no palco**. As decisões de projeto seguem essa prioridade: abrir rápido, funcionar sem internet, ser legível a um metro de distância e não exigir digitação durante o show.

Documentação de uso: `estante/README.md`. Roteiro de teste: `estante/checklist-manual.md`.

## Arquivos

```txt
estante/
├── index.html         # estrutura da tela e diálogos
├── styles.css         # visual, modo palco e folha de impressão
├── core.js            # estado, armazenamento, APP_VERSION e fontes de letra
├── search-engine.js   # busca inteligente: várias fontes, variações, ranking e busca local
├── acervo.js          # acervo do site: letras que moram no repositório
├── acervo.json        # conteúdo do acervo (vem vazio; ver estante/acervo.md)
├── library.js         # lista, ordem do repertório, LRC, cifras, transposição, seções
├── setlists.js        # vários repertórios: criar, trocar, migrar e persistir
├── song-prefs.js      # tom, capotraste, velocidade e anotações por música
├── autoscroll.js      # velocidade de rolagem calculada pela duração
├── player.js          # abrir música, desenhar letra, rolagem, sincronia, arquivos
├── song-edit.js       # editar a letra de uma música já aberta
├── print.js           # impressão da ordem do show
├── ui.js              # eventos da interface, atalhos e compartilhamento
├── search-ui.js       # formulário de busca e modos de fonte
├── offline.js         # registra o service worker e avisa de versão nova
├── sw.js              # cache do casco do app
├── manifest.webmanifest
└── icon.svg / icon-192.png / icon-512.png
```

Os scripts são carregados em ordem no `index.html`, sem módulos: cada arquivo declara funções globais. Ao criar um arquivo novo, inclua-o no `index.html` **e** na lista `SHELL` de `sw.js`.

## Princípios obrigatórios

### 1. Versão única

`APP_VERSION` em `core.js`, `VERSION` em `sw.js` e o `?v=` das tags do `index.html` precisam andar juntos. **Alterou qualquer arquivo do Estante, bumpe a versão nos três lugares** — senão o service worker continua servindo a versão antiga e a correção não chega ao aparelho.

### 2. Offline é requisito, não enfeite

O casco do app fica em cache; as fontes de letra e catálogo (LRCLIB, Vagalume, Deezer, Apple) nunca são cacheadas. Nenhum recurso externo (fonte, CDN, biblioteca) pode entrar na página: quebraria o uso sem internet.

### 3. O repertório é o dado sagrado

- Migração nunca apaga a chave antiga: grava a nova e deixa a velha como backup.
- `save()` avisa na tela quando o armazenamento enche; não engula o erro.
- Toda mudança de formato precisa continuar lendo os arquivos exportados anteriores.

### 4. Ajuste que pertence à música fica na música

Tom, capotraste, velocidade e anotações são por música. Preferências do aparelho (tamanho da letra, modo palco, fonte de busca, chave do Vagalume) são globais, em `KEYS.prefs`.

### 5. Gravar é caro: ajuste fino não grava a cada clique

`saveSetlists()` serializa **todos** os repertórios, com letra e tudo. Chamar isso a cada toque na pedaleira travava a rolagem no meio da música. Por isso:

- ajuste que se repete (tom, capotraste, velocidade) usa `saveSetlistsSoon()` / `updatePrefsSoon()`, que adiam a escrita por `saveSoon()` em `core.js`;
- `flushSaves()` fecha a conta em `pagehide` e ao esconder a aba;
- o que não pode se perder (adicionar, remover, mover, trocar de repertório, editar letra) continua gravando na hora;
- `persistCurrent(["campo"])` só atualiza os campos citados; sem argumento regrava a música inteira.

### 6. Importar nunca substitui sem perguntar

`importSetlist()` lê o arquivo, resume na tela (o que vem e o que seria apagado) e espera o usuário escolher **Adicionar** ou **Substituir**. Não voltar a escrever direto: uma importação por engano apaga o show inteiro.

### 7. `state.setlist` é o repertório ativo

`state.setlist` aponta para o array `songs` do repertório ativo — é a mesma referência, não uma cópia. Mexa nele com `push`/`splice`; para **substituir** a lista inteira use `setActiveSongs()`, senão a ligação com o repertório se perde e nada mais é salvo.

### 8. Uma fonte cair não pode travar a busca

O Vagalume fica fora do ar de vez em quando (erro 502/503/504 do próprio serviço, não do Estante). Por isso:

- toda chamada ao Vagalume **e ao LRCLIB** (busca e abertura de letra) passa por `fetchRetrying()` (`core.js`), que repete uma vez em erro passageiro do servidor (502/503/504) — nunca em 429, que significa "espere", não "tente de novo". Só a sondagem automática de `search-ui.js` usa `fetchSafe()` de propósito: ela mede a saúde da fonte, não pode mascarar a falha;
- `markSource()`/`sourceDown()` registram a saúde de cada fonte nesta sessão; os chips **Brasil** e **Trecho** (que dependem só do Vagalume) mostram um sinal quando ele caiu;
- a busca **Inteligente** é a mais resistente: combina LRCLIB, Vagalume, Deezer, Apple e MusicBrainz, então uma fonte fora do ar não a derruba;
- quando um modo específico falha por causa da fonte, a busca oferece um atalho de um toque para repetir na Inteligente (`search-ui.js`);
- fonte que falhou é **poupada por 20 s** (`SOURCE_COOLDOWN_MS` e `sourceCoolingDown()`, em `core.js`) e depois volta a ser consultada. **Nunca pule uma fonte só porque `sourceStatus[nome].ok===false`, sem prazo**: era isso que deixava um único 503 passageiro (inclusive o da sondagem de `search-ui.js`, que roda ao abrir e a cada 5 min) desligar LRCLIB e Vagalume pela sessão inteira, sobrando só os catálogos (Apple, Deezer, MusicBrainz), que identificam a música mas não têm letra;
- a tela "não achei a letra" (`renderMissingLyrics`, `player.js`) tem o botão **Tentar de novo**: chama `forgetSourceFailures()` (só envelhece a falha — `ok` continua falso até uma resposta real chegar, para os chips de modo não mudarem sem motivo) e reabre a mesma música. Quando alguma fonte está fora do ar, a tela avisa que pode ser instabilidade passageira.

Fontes de catálogo sem CORS para o navegador (Apple, Deezer) usam JSONP (`jsonp()` em `search-engine.js`) em vez de `fetch()` — a mesma técnica para as duas, sem biblioteca externa. LRCLIB, lyrics.ovh e MusicBrainz devolvem `access-control-allow-origin: *` e são chamadas por `fetch()` direto.

**Catálogo sem letra não é ganho automático.** Deezer, Apple e MusicBrainz não têm letra: acrescentá-los cria resultado que abre vazio. Eles valem porque devolvem álbum e duração exatos, o que faz o LRCLIB casar no `/api/get` e a lyrics.ovh acertar a grafia. Ao avaliar uma fonte nova, pergunte primeiro se ela traz letra ou se melhora a identificação — se não fizer nem uma coisa nem outra, não entra. O MusicBrainz aceita ~1 consulta por segundo: chamar só uma vez por busca, nunca dentro do laço de variações.

Antes de adicionar uma API, confira com `curl -D-` se ela devolve cabeçalho CORS. Já avaliadas e **descartadas**: ChartLyrics (fora do ar), Musixmatch e Genius (sem CORS e com chave obrigatória), TheAudioDB (campo de letra sempre vazio), lyrics.ovh/suggest (é o Deezer por baixo, redundante).

### 9. O que está no aparelho é procurado antes da rede

`searchLocal()` (repertório salvo) e `searchAcervo()` (`acervo.js`) rodam em toda busca, antes de qualquer fonte externa. Os dois procuram **dentro do texto da letra**, não só em título e artista — é a única busca por trecho que não depende do Vagalume, e a única que funciona offline. `withLocalFirst()` põe esses resultados na frente e descarta o duplicado que vier da rede: a versão do aparelho tem a letra corrigida e o tom marcado pelo usuário.

Ao abrir uma música sem letra, a ordem de reserva é: LRCLIB (gravação idêntica) → Vagalume (se houver chave) → acervo do site → **LRCLIB, mesma música em outra versão** → LiriQo → `lyrics.ovh`. O acervo vem antes da rede por ser conteúdo próprio e não precisar de conexão.

**Mesma música, outra versão** (`search-engine.js`: `coreTitle`, `sameArtist`, `sameSongOtherVersion`, `pickOtherVersion`, `applyOtherVersion`). O LRCLIB costuma ter só a gravação ao vivo ("Estamos de Pé - Ao Vivo"), e o catálogo mostra o título puro ("Estamos de Pé"). A conferência exata (`matchesLyricSong`) continua sendo a primeira; quando falha, compara o **núcleo** do título (sem "Ao Vivo", sem participação, sem o nome do artista repetido no fim) e o artista sem título honorífico ("Pr Marcus Salles" = "Marcus Salles"). Regras que não podem afrouxar:

- título **e** artista precisam bater — mesmo título de outro cantor nunca é aplicado sozinho;
- a sincronia só é aproveitada se a duração bate (±3 s): sincronia de outra gravação sairia fora do tempo;
- a duração da gravação escolhida continua valendo para a rolagem;
- `lyricNote`/`lyricSources` dizem de qual gravação a letra veio, e aparecem no rodapé.

Vem antes do LiriQo porque já está baixada (as linhas voltam no erro de `fetchLrclibSong`, em `e.rows`) e o LiriQo é lento e instável (17 s e várias falhas nas medições de 22/10/2026).

**Mesmo título, outro artista** (`findSameTitleOtherArtists`, `offerSameTitle` em `player.js`): regravação costuma ter a mesma letra, mas só o usuário sabe se é a mesma composição. A tela "não achei a letra" lista até 3 versões de outros artistas com o mesmo título; um toque aplica (sem sincronia) e grava no repertório. Nunca aplicar isso automaticamente.

A ordenação (`candidateScore`) também usa o núcleo do título: sem isso, a versão com letra ("… - Ao Vivo") ficava atrás de uma dúzia de gravações de catálogo sem letra.

### 10. O acervo do site é publicação, não cache

`acervo.json` é servido pelo GitHub Pages: o que entra ali fica publicado na internet. Letra de terceiros é obra protegida — exibir o que uma API devolve é diferente de redistribuir um acervo. Por isso o arquivo **vem vazio** e `estante/acervo.md` explica o que convém colocar (autoral, domínio público, tradicional, transcrições próprias). Não encher o acervo automaticamente com o que as APIs devolverem.

Como está no `SHELL` do `sw.js`, alterar `acervo.json` exige bump de versão — senão os aparelhos seguem com a cópia antiga.

### 11. Toque na letra sincronizada nunca reposiciona sozinho

Cada linha de uma letra `.lrc` é clicável. Um toque só **pausa** — igual à rolagem automática. Reposicionar o relógio exige **toque duplo** na mesma linha, dentro de `DOUBLE_TAP_MS` (`player.js`, `tapSyncLine`). Existe porque apoiar o dedo na tela para segurar o tablet é gesto comum no palco: sem essa trava, o toque sozinho saltava o tempo da música e ligava a sincronia por conta própria, no meio da apresentação.

### 12. Letra sincronizada tem cifra, transposição e seções como letra comum

`.lrc` passa pelo mesmo `classify()` da letra colada (`player.js`, `renderCurrentLyrics`): cifra, tom, capotraste e atalhos de seção funcionam igual, sincronizada ou não. `parseLRC` (`library.js`) remove só a marca de tempo e os cabeçalhos do formato (`[ar:]`, `[ti:]`, `[offset:]`, via `LRC_META`) — nunca apague tudo entre colchetes: isso levava junto o `[Refrão]` escrito na letra.

Pular para uma seção (`scrollToLine`, `library.js`) tem dois casos por causa da rolagem:

- com a sincronia ligada, mover o relógio (`seekSync`) em vez de só rolar a tela — senão a letra volta sozinha para onde a sincronia estava;
- com a rolagem automática ligada, saltar sem animação (`behavior:"auto"`) — o `"smooth"` briga com o `scrollTop` que o `tick()` escreve a cada quadro e o salto não acontece.

### 13. O link de compartilhamento pode levar a letra

`makeShareUrl()` (`ui.js`) é assíncrono e tem duas opções: **com as letras** (`comLetras:true`, campo `v:2`) leva `lyrics`, `synced`, `instrumental`, `source` e `notes` de cada música — o repertório recebido abre sem internet. **Só a ordem** manda título, artista, álbum, duração, tom e capotraste; quem recebe precisa buscar cada letra depois. Tom e capotraste vão nas duas formas — são dois números, e a banda precisa deles mesmo sem a letra.

O link usa `CompressionStream("deflate-raw")` quando o navegador tem (marca `#setlistz=`); sem isso, cai para JSON puro (`#setlist=`, igual ao formato antigo `v:1`, que continua sendo lido). É API nativa do navegador, não biblioteca externa — não adicionar uma para isso. Acima de `LINK_LONGO` (8000 caracteres) o diálogo avisa que aplicativos de mensagem costumam cortar o link ao colar, e sugere Exportar como alternativa.

### 14. Karaokê: o `<iframe>` é uma exceção com limites, não uma porta aberta

`karaoke.js` toca vídeo do YouTube com a letra por cima, para festa — modo à parte de Rolar/Sincro/Palco, nunca dois ligados juntos (`toggleScroll`/`toggleSync` recusam ligar com `state.karaoke` ativo; os três escreveriam no mesmo `scrollTop` ou no mesmo relógio).

Um `<iframe>` de outra origem **não** viola "nada de biblioteca externa nem CDN": é um documento à parte, com o JavaScript dele rodando no contexto dele, invisível para `sw.js` (que devolve toda origem estranha direto pra rede, sem cachear — princípio já existente). Mas a exceção tem uma borda exata:

- **O iframe só é criado por JS depois de um gesto do usuário** (`ensureFrame()`, chamado de `enterKaraoke()`), nunca como `<iframe src>` estático no `index.html` — isso acrescentaria rede ao primeiro carregamento e furaria o casco offline.
- **Nunca carregar `https://www.youtube.com/iframe_api`** nem qualquer script do Google na página. O protocolo `postMessage` é falado na mão — conferido lendo o `www-widgetapi.js` do próprio Google nesta sessão, não documentado oficialmente, mas estável na prática. Se um bug de sincronia parecer pedir a API oficial, a resposta certa é revisar `karaokeTime()`/`aplicarInfo()`, não adicionar o script.
- **A ausência do karaokê nunca pode degradar o resto do app.** Sem internet, sem vídeo escolhido, ou vídeo que recusa embutir: o app cai para Rolar/Sincro normal em um toque — nunca trava a música que já estava tocando.
- `postMessage` sempre com `targetOrigin` explícito (`https://www.youtube-nocookie.com`), nunca `"*"`; `ytOnMessage` confere origem **e** `e.source === iframe.contentWindow` antes de aceitar qualquer coisa.

**Um iframe só, para a sessão inteira**, reaproveitado por `loadVideoById` — não um por música. No iOS o gesto do usuário não atravessa iframe de outra origem: um elemento de mídia novo a cada troca exigiria toque a cada música, e encadear a fila ficaria impossível. `autoplayComprovado` registra, nesta sessão, se o navegador já deixou tocar por programa; só aí `aoTerminarMusica()` avança sozinho — sem essa prova, mostra "toque em › para a próxima" em vez de deixar a festa olhando uma tela muda.

**O relógio não é o `performance.now()` do app.** `infoDelivery` chega a cada ~250ms, não a cada quadro; `karaokeTime()` extrapola entre entregas com o mesmo teto de 1s que o próprio `getCurrentTime` do Google usa (conferido no código-fonte) — sem o teto, um iframe travado faria a letra disparar sozinha. `avaliarAnuncio()` compara a duração relatada com a duração real da música: durante um anúncio a duração bate diferente, e a letra congela em vez de correr durante o comercial.

```txt
tempoDaLetra = tempoDoVídeoExtrapolado − videoOffset − audioDelay
```

`videoOffset` (por música, salvo com `rememberSongPref`) corrige a introdução do upload do YouTube; `audioDelay` (do aparelho, em `estante:v2:prefs`) corrige o atraso da caixa Bluetooth. Os dois **subtraem** — os botões usam sinal, mas a mensagem sempre descreve o efeito ("letra atrasada/adiantada"): não dá pra exigir que alguém raciocine sobre convenção de sinal no meio da festa.

Sem `.lrc` (a maioria das músicas), `karaokeScrollPosition()` não destaca linha: rola pelo `scrollTop = progresso × scrollDistance()`, onde `progresso` vem da fração já tocada, não de velocidade — por ser posição, não acumula erro, e um salto no vídeo reposiciona a letra na hora. Um toque na tela abre uma janela de rolagem manual (`manualAte`) para o dedo não ser puxado de volta no quadro seguinte.

`stopAll()` (chamado por `openSong`, Escape, edição de letra) **pausa** o vídeo sem sair do modo karaokê — sair a cada troca de música apagaria o karaokê a cada música da fila. `openSong()` troca o vídeo **antes** do `await` da busca de letra (que pode esperar até 12s de rede): se ficasse atrás, o áudio da música anterior continuaria saindo da caixa com a tela já mostrando o título da próxima.

`state.karaoke` (modo) e `state.videoPlaying` (relógio andando) são campos separados de propósito: `videoPlaying` é espelho do que o player informa — nunca chute nosso — porque anúncio, buffer ou um toque dentro do próprio vídeo mudam o estado sem passar pelo app. Nenhum dos dois é persistido: modo de festa não deve voltar sozinho no dia seguinte.

### 15. Letra que a pessoa colou ou editou nunca fica só na tela

`submitPastedLyrics()` e `saveSongEdit()` (`song-edit.js`) gravam no repertório ativo: na própria música quando ela já está lá (nova revisão, desfazível em "Versões") e, senão, como item novo (`addUserSongToSetlist`). Não voltar a chamar `openSong({…})` com um objeto novo e solto: foi o que fazia a letra colada sumir ao trocar de música e a música original continuar sem letra.

`openSong()` (`player.js`) busca a letra numa **cópia de trabalho** (`work`) e só aplica na música (`Object.assign`) se o pedido ainda é o atual (`openSongRequest`). As fontes preenchem o objeto que recebem; sem a cópia, uma resposta atrasada sobrescrevia a letra colada nesse meio-tempo. A tela de espera (`renderSearching`) sempre tem **Colar minha letra** e **Cancelar busca**, e avisa após `SEARCH_SLOW_MS` (20 s) que está lenta — a cadeia de fontes soma esperas e podia deixar a tela parada por minutos.

### 16. A letra vem junto com o resultado da busca

Apple, Deezer e MusicBrainz identificam a gravação mas não têm letra; o resultado deles abria "Encontrei a música, mas não a letra". Por isso `enrichResultsWithLyrics()` (`search-engine.js`), chamada por `search-ui.js` logo depois de a lista aparecer, confere no LRCLIB (`/api/search?track_name=…&artist_name=…`) os primeiros `ENRICH_LIMIT` (12) resultados sem letra, 4 por vez, e preenche o próprio resultado. Regras:

- só o LRCLIB entra. Medido no navegador em 18/12/2026 (6 músicas): LRCLIB respondeu em ~0,3 s com letra nas 6; Vagalume, textyl, lyrist e simpmusic falham no navegador (CORS/fora do ar); lyrics.ovh (~5 s, 1 de 6) e LiriQo (~5 s, letra só dentro de `tracks`) ficam como reserva no clique, não na lista;
- título e artista precisam bater (`pickOtherVersion`); sincronia só se a duração confere (±3 s); outra gravação recebe a letra sem sincronia e com `lyricNote` (`applyOtherVersion`);
- cada acerto agenda uma reordenação (350 ms) — quem tem letra sobe; o resultado local continua na frente;
- a busca nova invalida a anterior (`ativo()`), e fonte em pausa (`sourceCoolingDown("lrclib")`) interrompe o trabalho em vez de insistir;
- nada é inventado: sem registro no LRCLIB, o resultado continua "buscar letra ao abrir".

Teste: `node estante/tests/browser-enrich.js` (servidor na porta 8765).

## Modelo de dados

```js
// localStorage["estante:v3:setlists"]
{ version:3, activeId, setlists:[ {id, name, date, songs:[música]} ] }

// cada música
{ title, artist, album, duration, lyrics, synced, instrumental, source, vagUrl,
  key,    // transposição em semitons
  capo,   // casa do capotraste (só afeta a exibição)
  speed,  // velocidade de rolagem desta música
  auto,   // true = velocidade calculada pela duração, ignorando speed
  notes,  // anotação de palco
  videoId,      // id do vídeo do YouTube usado no karaokê desta música
  videoOffset } // segundos: posição no VÍDEO onde a letra começa (introdução)
```

Outras chaves: `estante:v2:prefs` (preferências do aparelho — inclui `audioDelay`, o atraso da caixa Bluetooth, e `keyYT`, guardada só no aparelho como a do Vagalume) e `estante:v2:setlist` (formato antigo, mantido como backup após a migração).

Cifras exibidas = `transposeLine(linha, key - capo)`, via `chordShift()`.

Velocidade automática = `(fim da última linha − altura da tela) / (duration − LEAD_IN)`, em `autoscroll.js`. Medir pelo `scrollHeight` inclui os 55vh de preenchimento do papel e os créditos — deixava a velocidade 21% rápida demais. `atScrollEnd()` (`player.js`) usa a mesma medida, para a rolagem parar na última linha em vez de continuar para dentro do vazio.

O quadro da rolagem tem teto (`MAX_DT`, em `player.js`): `requestAnimationFrame` congela com a aba escondida e, sem limite, o primeiro quadro na volta cobrava todo o tempo ausente — 40 s viravam um salto de 720 px que costumava desligar a rolagem.

Rolagem, sincronia e karaokê dividem **um `requestAnimationFrame` só** (`raf`, em `core.js`) através de `startTick()`/`stopTickIfIdle()` (`player.js`): ninguém desliga o laço sem conferir se sobrou algum dos três precisando dele, e ninguém liga um segundo laço por cima de um que já roda. Antes do karaokê, rolagem e sincronia eram dois modos que nunca coexistiam e cada um podia cancelar o laço na saída sem checar nada; um terceiro interessado quebraria isso.

Wake lock precisa de `releaseAwake()`: pedir sem liberar deixa a tela acesa até a aba fechar. A guarda de quando liberar (`player.js`) e quando pedir de volta ao voltar à aba (`ui.js`, `visibilitychange`) é a mesma em três lugares: `state.stage||state.scrolling||state.syncing||state.karaoke`. Esquecer o karaokê em um dos três apaga a tela no meio da música ou deixa acesa a noite toda.

## Regras para próximas alterações

1. Cálculo de cifra, LRC, seções e ordenação do repertório ficam em `library.js`; ajuste por música em `song-prefs.js`; velocidade automática em `autoscroll.js`; edição de letra em `song-edit.js`; persistência de repertório em `setlists.js`; iframe, protocolo e relógio do karaokê em `karaoke.js`. Não empilhe lógica nova em `ui.js` — lá ficam só os eventos.
2. Alterou formato de dado? Atualize a migração, o export/import e o `estante/README.md`.
3. Bumpe a versão (princípio 1) e inclua arquivos novos no `SHELL` do `sw.js`.
4. Teste servindo por HTTP; service worker não roda em `file://`.
5. Rode `estante/checklist-manual.md` antes de publicar.

## Não fazer

- Não adicionar biblioteca externa, CDN ou fonte remota.
- Não cachear resposta das APIs de letra.
- Não guardar a chave do Vagalume nem a do YouTube fora do aparelho, nem enviá-las a outro serviço.
- Não apagar repertório do usuário em migração ou importação sem confirmação.
- Não transformar preferência do aparelho em ajuste por música (nem o contrário) — `audioDelay` é do aparelho, `videoOffset` é da música, e não é o mesmo engano ao contrário: um não deve nunca escrever no outro.
- Não carregar `iframe_api` do YouTube nem qualquer script de terceiro na página — o karaokê fala o protocolo `postMessage` na mão (princípio 14). Um bug de sincronia não é motivo para adicionar o script.

## Registro de correções

### 4.1.1 — "Nenhuma letra abre" quando as fontes oscilam

- **Sintoma:** a tela mostrava "Encontrei a música, mas não a letra" com LRCLIB (503), Vagalume e LiriQo como indisponíveis, e nenhuma música do catálogo abria.
- **Causa no código:** `searchLrclib` e `searchVagalumeAdvanced` pulavam a fonte para sempre depois de uma única falha (`ok===false`, sem prazo), e as chamadas ao LRCLIB não repetiam em erro passageiro. A sondagem de `search-ui.js` (ao abrir e a cada 5 min) bastava para acionar isso: um 503 momentâneo deixava só os catálogos, que não têm letra.
- **Correção:** prazo de 20 s para a fonte voltar a ser consultada (`sourceCoolingDown`), repetição do LRCLIB em erro passageiro (`fetchRetrying`) e botão **Tentar de novo** na tela sem letra (`forgetSourceFailures`). Detalhes no princípio 8.
- **Limite conhecido:** se LRCLIB, Vagalume, LiriQo e lyrics.ovh estiverem de fato fora do ar ao mesmo tempo, nenhuma letra nova abre — só as já salvas no aparelho, as do acervo e a colagem manual. O código não cria letra que nenhuma fonte devolve. Nova fonte só entra depois de conferir CORS com `curl -D-` e de responder às perguntas do princípio 8.
- **Como conferir as fontes:** `node estante/scripts/check-sources.mjs`, rodado de uma máquina com acesso livre à internet, mostra o estado de cada fonte e a versão publicada.
- **Testes:** `node --test estante/tests/*.test.js` (inclui `sources.test.js`, que simula as fontes e não usa rede nem navegador) e `node estante/tests/browser-smoke.js` com um servidor local na porta 8765 servindo a pasta `estante/`. O teste de navegador agora espera o diálogo de relato de bug fechar antes de seguir (antes dependia de a máquina ser lenta). `estante/tests/cache-upgrade.js` procura o Playwright num caminho fixo da máquina do autor; em outra máquina, ajuste o `require` da linha 4.

### 4.1.2 — "Estamos de Pé" achava a música mas não abria a letra

Diagnóstico feito no navegador, na versão publicada, com a internet real (22/10/2026):

- **Sintoma:** buscar "estamos de pé" trazia 35 resultados; os primeiros (Apple/Deezer) abriam "Encontrei a música, mas não a letra". Às vezes abria, às vezes não.
- **Causa 1 — título exato:** o LRCLIB tem a letra, com sincronia, como "Estamos de Pé - Ao Vivo" (Marcus Salles) e "Estamos de Pé (Ao Vivo)" (PIBB Music). A conferência exata recusava por causa do "Ao Vivo", e a letra só abria quando o LiriQo respondia — daí o "funciona, depois para".
- **Causa 2 — ordenação:** o primeiro resultado com letra era o 14º da lista.
- **Causa 3 — LRCLIB oscila:** a busca livre (`?q=`) devolveu 503 em ~1 de cada 4 consultas novas; repetir resolve. A busca por título (`?track_name=`) respondeu 200 em 12 de 12.
- **Fora do nosso alcance:** o Vagalume respondia, mas recusava chamadas do navegador ("Failed to fetch" com CORS; `no-cors` chegava). textyl e lyrist estavam fora do ar; popcat devolveu erro. Nenhuma fonte nova aberta e sem chave valeu a pena entrar.
- **Correção:** mesma música em outra versão (princípio 9), ordenação pelo núcleo do título, `lrclibFreeSearch()` (`core.js`: repete e cai para `?track_name=`) e a oferta de letra de outro artista na tela sem letra.
- **Conferido ao vivo, antes de publicar:** primeiro resultado passou a ser "Estamos de Pé - Ao Vivo" com letra e sincronia (54 linhas); o resultado de catálogo "Estamos de Pé — Marcus Salles (Acoustic Session)" abriu a letra do LRCLIB **com o LiriQo desligado de propósito**, sem sincronia por ter outra duração.
- **Testes:** `sources.test.js` ganhou os registros reais do LRCLIB para essa música como caso fixo (mesma versão, outro artista, outra duração, ordenação, 503 na busca livre).

### 4.3.1 — Letra colada sumia ao trocar de música

- **Sintoma (relato de uso no celular):** música sem letra → o app busca "um tempão", oferece colar a letra, a pessoa cola, a letra aparece, mas ao trocar de música ela some e a música continua sem letra.
- **Causa no código:** o envio do diálogo "Colar" (`ui.js`) chamava `openSong()` com um objeto novo (`source:"colado"`) que não estava em lista nenhuma e nunca era gravado. `saveSongEdit()` tinha o mesmo defeito para música aberta pela busca (fora do repertório). Além disso, as fontes mutavam a música diretamente, então uma resposta atrasada podia sobrescrever a letra colada.
- **Correção:** princípio 15. Colar/editar grava no repertório ativo; `openSong` trabalha numa cópia; a tela de busca ganhou **Colar minha letra** e **Cancelar busca** e o aviso de lentidão.
- **Testes:** `node estante/tests/browser-paste.js` (servidor local na porta 8765; reproduz o relato, o cancelamento e a resposta atrasada). `backing-browser.js` passou a usar o Chromium do Playwright quando `/usr/bin/chromium` não existe.
- **Limite conhecido:** a busca em si continua dependendo de LRCLIB/Vagalume/LiriQo/lyrics.ovh; quando todas estão lentas ou fora do ar, a saída é colar a letra.

### 4.3.2 — Busca já traz a letra

- **Pedido:** buscar a música e a letra já vir junto.
- **Causa:** resultados de catálogo (Apple/Deezer) não têm letra; a letra só era procurada ao clicar, passando por uma cadeia de fontes lentas.
- **Correção:** princípio 16. Medição das fontes feita no navegador real; só o LRCLIB serve para isso.
- **Limite conhecido:** música que o LRCLIB não tem continua dependendo do clique (LiriQo, lyrics.ovh) ou de colar a letra.

## Ideias para evolução

Prioridade alta:

1. Metrônomo com tap tempo e BPM por música (`AudioContext` com oscilador, sem arquivo de áudio, para não quebrar o offline).
2. Reordenar o repertório arrastando.
3. Mostrar o tom pelo nome da nota (`Sol → Lá`) em vez de `+2`, deduzindo o tom original das cifras.

Prioridade média:

1. Data e local no repertório, com agenda de shows.
2. Mapeamento configurável de pedaleira Bluetooth (modo "aprender a tecla").
3. Duas colunas para letras longas em tablet, ou encaixar a música inteira na tela.
4. Conversão para IndexedDB quando o repertório crescer.
5. Lembrete de backup: hoje o repertório vive só no `localStorage`.
6. Busca de vídeo do YouTube **dentro do app**, com chave da API do YouTube (100 buscas/dia grátis, mesmo modelo de chave só-no-aparelho do Vagalume) — hoje o karaokê só aceita link colado ou o atalho que abre a busca numa aba do YouTube.

---

# Mapa do Parque (`parque/`)

## Finalidade

Mapa do Beto Carrero World para usar **andando no parque**: GPS em tempo real, rota a pé, fila anotada, roteiro do dia e grupo sincronizado. Prioridades: abrir rápido com sinal ruim, funcionar offline, ler no sol e não exigir digitação.

Documentação de uso e de continuidade: `parque/README.md`.

## Arquivos

```txt
parque/
├── park-data.js   GERADO por tools/make-park-data.js (OSM, ODbL). Não editar à mão.
├── geo.js         GPS ↔ plano local em metros (x leste, y sul), distância, direção
├── store.js       localStorage "parque:v1", CATEGORIES, PIN_KINDS, APP_VERSION
├── route.js       roteador em grade de 3 m (A*): desvia de prédios/água, prefere caminhos conhecidos
├── map.js         SVG, câmera {cx, cy, s, rot}, gestos, rótulos sem sobreposição
├── gps.js         watchPosition suavizado pela precisão + bússola
├── group.js       grupo no Supabase por RPC (fetch puro); expõe GROUP.rpc
├── filas.js       fila ao vivo compartilhada (mediana da última hora)
├── oficial.js     lista OFICIAL de atrações: altura mínima, horários de show, área, disputado, ids OSM
├── lugares.js     catálogo único: oficial + OSM + marcações da comunidade (bebedouro, lixeira…)
├── show.js        "Hora do Show": sessões do dia e plano dos disputados por caminhada
├── dia.js         almoço (fase, restaurantes mais perto, aviso) e plano do dia simulado
├── trilhas.js     caminhos aprendidos: grava trajeto anônimo e alimenta route.js
├── ui.js          telas e eventos; só liga os módulos
├── sw.js          cache do casco (inclui park-data.js)
└── supabase/        001, 002, 003 (aplicar em ordem)
```

Scripts carregados em ordem no `index.html`, sem módulos. Arquivo novo entra no `index.html` **e** no `SHELL` do `sw.js`.

## Princípios

1. **Versão única**: `APP_VERSION` (`store.js`), `VERSION` (`sw.js`) e `?v=` do `index.html` andam juntos. Alterou qualquer arquivo, suba os três.
2. **Plano local em metros**: tudo no mapa é `{x, y}` em metros a partir de `PARK_DATA.origin`. GPS entra por `GEO.toXY`; o servidor guarda lat/lon e o cliente converte. Não misturar graus com metros.
3. **Rota honesta**: o OSM tem só ~100 trechos de caminho dentro do parque, então rota só por ruas desenhadas dava volta de 1 km ou linha reta atravessando prédio. `route.js` usa uma **grade de 3 m** com custo por célula: prédio e água bloqueiam (0); caminho aprendido 0,50; caminho de pedestre 0,55; via de serviço 0,70; rua local 0,90; chão aberto 1,00; fora do parque 1,50; rodovia 2,50. A* acha o menor custo. Origem e destino ficam livres num raio de 15 m e, se estiverem dentro de prédio grande (teatro, cinema), abre-se um corredor de ~9 m até o chão livre (corredor fino travava a saída). `kind` do resultado: `caminho` (≥ 60% sobre caminho conhecido), `estimada` (calculada pela grade) ou `reta` (sem solução razoável: > 3× a reta; a seta vira bússola). Caminhos aprendidos vêm de `trilhas.js` (GPS ≤ 20 m, velocidade de pedestre). Não afrouxar os limites sem conferir no mapa. O gerador (`tools/make-park-data.js`) separa as camadas `paths`, `services`, `aisles`, `roads`, `roadsMain`, `blocks` — blocos com mais de 15.000 m² são ignorados (quase sempre zona, não prédio).
3b. **Fonte de cada dado**: nome, altura mínima, horário de show e alimentação vêm só de `oficial.js` (lista oficial do parque, data anotada no topo; itens de fonte secundária levam `secundaria: true`). Posição de um item oficial, da mais confiável para a menos (`lugares.js`): (1) OSM, medido; (2) mediana das marcações da comunidade; (3) pista do texto oficial (`perto`, ex.: "ao lado do Raskapuska"); (4) centro das atrações medidas da mesma área (`AREAS`); (5) nada → "sem posição" com botão "Estou aqui agora". 3 e 4 são **aproximadas**: marcador tracejado, "≈" no nome e aviso. Palpites ficam escritos como PALPITE no texto. Nunca apresentar posição aproximada como medida e nunca inventar coordenada sem pista.
3c. **Ids**: atração oficial usa `of-…` (estável); lugares só do OSM usam `osm-…`; comunidade `c-<tipo>-<id>`. `STORE.migrarIdsOficiais()` move favoritos/visitas/filas/notas de `osm-` para `of-`.
4. **Não inventar dado de segurança**: altura mínima, horário e restrição de brinquedo só entram com fonte conferida.
5. **Grupo é opcional**: o mapa, o GPS e a rota funcionam sem rede. Exceção registrada à regra "nada de servidor": o grupo usa o Supabase do projeto `iowuejrpzoibyidiuvpt` (o mesmo do Financeiro360), sem biblioteca, por `fetch` em `/rest/v1/rpc/`.
6. **Gaveta própria e tabelas trancadas**: o banco é dividido com o futebol e o Financeiro360, então tudo do parque mora no schema `parque` (`parque.membros`, `parque.pinos`, `parque.filas`), que a API não expõe. RLS ligado, sem política, sem GRANT para `anon`. A única porta são as funções `SECURITY DEFINER` em `public`, todas com prefixo `parque_` (`parque_sync`, `parque_pin_set`, `parque_pin_del`, `parque_sair`, `parque_fila_set`, `parque_filas`). As do grupo validam o código (`^[A-Z0-9]{6,16}$`). Não criar tabela do parque em `public` nem abrir SELECT direto: seria publicar a posição de todo mundo.
6d. **Almoço e plano do dia** (`dia.js`): o pico de almoço 12:00–13:30 é heurística de visitantes, não dado do parque — a tela diz isso; a fila ao vivo manda. O plano é simulação: disputados antes do almoço e na janela do Hot Wheels Epic Show (13:30), outros à tarde, shows de fim de tarde fecham o dia, e um brinquedo que faria perder o show é trocado pelo show. Lugares `ver: true` (castelo, memorial, estação, ponte) não entram em plano nem em progresso; pagos à parte não são escolhidos sozinhos.
6c. **Comunidade e trilhas**: `parque.lugares` (marcações; a leitura nunca devolve `device_id`, e só o aparelho autor tira a sua com `parque_lugar_del`) e `parque.trilhas` (trechos `[[lat, lon], …]`, validados dentro do retângulo do parque). Limites diários por aparelho nas funções. Mapear caminhos pode ser desligado em Ajustes.
6b. **Fila ao vivo**: só lugares `osm-…` (iguais em todo aparelho) vão para `parque.filas`, um relato por aparelho (`STORE.deviceId()`, anônimo) por atração; a leitura é a mediana da última hora. Não enviar posição, nome nem grupo junto com a fila.
7. **Nada é apagado no servidor**: sair marca `active=false`, remover pino marca `removed=true`; a leitura filtra membros parados há mais de 3 h e pinos com mais de 24 h.
8. **Gravar posição é barato, redesenhar lista não**: listas e folha redesenham no máximo a cada 2,5 s (`throttledUiRefresh`), e nunca com um campo de texto em foco.

## Não fazer

- Não adicionar Leaflet, Mapbox, Google Maps ou tiles remotos: quebraria o offline e o "sem biblioteca".
- Não editar `park-data.js` à mão; ajuste `tools/make-park-data.js` e gere de novo.
- Não guardar posição do GPS no `localStorage` nem enviar ao servidor sem estar num grupo.
- Não usar a chave `service_role` no navegador; só a publishable.

---

# Karaokê em Casa (`karaoke/`)

## Finalidade

Karaokê para a **família**: playlists de músicas com **playback** (YouTube, YouTube Music, Spotify ou arquivo do aparelho) e a letra grande, sincronizada, enchendo na cor de quem canta. Uma tela central (TV, projetor, computador) é o palco; os celulares viram **controle remoto** pela sala no Supabase. Prioridades: legível de longe, não travar a festa quando uma fonte falha, nada de dado de exemplo.

Uso e guia de continuidade: `karaoke/README.md`. **Histórico, decisões, pendências e ideias de melhoria: `karaoke/CONTINUIDADE.md`** (leia antes de mexer). Roteiro de teste: `karaoke/checklist-manual.md`.

## Arquivos

```txt
karaoke/
├── index.html / styles.css     telas e palco
├── controle.html / controle.js página do celular
├── core.js          APP_VERSION, utilidades, rede, saúde das fontes, saveSoon, wake lock
├── storage.js       IndexedDB "karaoke" (dados + audio) com cópia no localStorage
├── estado.js        modelo de dados e normalização
├── lrc.js           PURO: LRC com tempo por palavra e dueto A/B/T; preenchimento da linha
├── links.js         PURO: links do YouTube/YouTube Music/Spotify
├── familia.js       cantores e rodízio (proximoCantor puro)
├── permissoes.js    PURO: permissões da sala (níveis, ações, silenciar nome, comando → ação)
├── biblioteca.js    músicas e áudio do aparelho
├── playlists.js     playlists, link compartilhado, backup
├── letras.js        LRCLIB → lyrics.ovh; oEmbed; busca do YouTube com chave opcional
├── fontes.js        interface comum de playback, relógio manual e <audio>
├── busca-youtube.js  busca de vídeos: chave oficial → Piped (INSTANCIAS_BUSCA), mapeamento, cooldown, escolha automática
├── auto-adicionar.js "Adicionar pelo nome": vídeo + letra + playlist, trocar e tirar (tela)
├── diagnostico.js   Ajustes → Diagnóstico: serviços, gravador do player, avisos (relatório copiável)
├── verificar-youtube.js  YouTubeBase: origens, erros, endereço e conferência de vídeo (tela e celular)
├── fonte-youtube.js / fonte-spotify.js  protocolos postMessage falados à mão
├── palco.js         fases vez → cantando → nota → fim; um requestAnimationFrame só
├── sincronia.js     gravar sincronia tocando
├── aplausometro.js  microfone → nota (notaDosAplausos pura)
├── placar.js        PURO: placar pessoal do Cantar sozinho (registrarNota, melhorNota)
├── convite-projeto.js / projeto.html / projeto.js  QR e página pública do projeto
├── qr.js            QR code em JS puro (byte, nível M, v1–10)
├── sala-cliente.js  quem está na sala sem ser a tela: CT, consulta, permissões, comandos (controle e app)
├── convidado.js     barra da sala em todas as abas do app; enviar playlist para a festa
├── sala.js / sala-host.js  cliente RPC do Supabase; tela da festa
├── telas.js / ui.js desenho / eventos
├── sw.js / offline.js / manifest.webmanifest / ícones
├── supabase/001_sala.sql    schema e funções da sala
├── supabase/teste_sala.sql  testa o SQL num Postgres comum, como anon
└── tests/           node --test (unidade, contrato, protocolos, QR) + browser-smoke.js (Playwright)
                     + browser-uso.js (38 cenários de uso real) + browser-fluxo.js + browser-festa.js + browser-convidado.js + browser-edicao.js + browser-arquivo.js + browser-projeto.js
                     + busca-real.js (serviços de busca vivos, internet real) + sala-real.js (sala contra o Supabase real, após aplicar o SQL)
```

Scripts sem módulo, em ordem no HTML. Arquivo novo entra na página **e** no `SHELL` do `sw.js`.

## Princípios

1. **Versão única**: `APP_VERSION` (`core.js`), `VERSION` (`sw.js`), `data-version` e `?v=` de `index.html` **e** `controle.html`. `tests/contracts.test.js` falha se divergirem.
2. **Fonte de playback tem interface comum** (`fontes.js`): `carregar/tocar/pausar/buscar/tempo/duracao/tocando/sinal/volume` e eventos `estado/fim/erro/bloqueado/previa/anuncio`. O palco não sabe de onde vem o som. Fonte nova = um adaptador novo, nada no palco.
3. **Relógio da letra**: `tempoDaLetra = fonte.tempo() − musica.offset − prefs.audioDelay/1000`. `offset` é da música; `audioDelay` é do aparelho; um nunca escreve no outro.
4. **Nenhum script de terceiro**: YouTube e Spotify por `<iframe>` criado por JS depois de um gesto, protocolo `postMessage` falado à mão (conferido no código oficial, documentado no README do app), `targetOrigin` explícito, conferência de `e.origin` **e** `e.source`. Nunca carregar `iframe_api` de nenhum dos dois. O teste de contrato procura isso.
5. **YouTube “só som”**: o iframe fica vivo atrás da camada da letra (`#palcoCobertura`); `display:none` faria o navegador pausar. Um iframe por sessão (iOS). Se o play não pega, `bloqueado` sobe o player para a frente até o primeiro toque.
6. **Extrapolação com teto de 1 s** entre as entregas do player: player mudo congela a letra. Anúncio do YouTube (duração diferente) congela a letra.
7. **Playback falhou não trava a festa**: erro mostra Trocar playback / Seguir sem playback (relógio manual) / Pular.
8. **Spotify tem limites que não são nossos** e a tela diz: prévia de 30 s sem login; primeiro play é toque no ▶ do Spotify (por isso `#spBox` fica visível).
9. **Sala = exceção registrada à regra “sem servidor”**, igual ao Mapa do Parque: projeto `iowuejrpzoibyidiuvpt`, schema `karaoke` (não exposto), RLS ligado sem política, sem GRANT para `anon`; única porta = funções `public.karaoke_*`. O token da sala fica só na tela; o celular só **pede** (`karaoke_comando`, lista fechada de tipos) e a tela **decide**. Dados da sala são passageiros (comandos 1 dia, salas 2 dias). Só chave publicável no navegador. A tela limita o que os celulares acrescentam (`MAX_*` em `sala-host.js`). Mexeu no SQL? Rode `supabase/teste_sala.sql` num Postgres local e, depois de aplicar no Supabase, `node karaoke/tests/sala-real.js`.
10. **Array da playlist é mexido no lugar** (`splice`): `P.itens` do palco aponta para o mesmo array; `filter` com reatribuição desligaria o palco da playlist.
11. **Microfone** só durante a medição do aplausômetro; nada gravado nem enviado. Ele não mede afinação e a tela não promete isso.
12. **Importar nunca substitui sem perguntar**; normalização (`normalizarDados`) descarta o que não presta sem lançar erro.
13. **Mensagem válida do player = iframe vivo**: `fonte-youtube.js` e `fonte-spotify.js` só enviam comandos depois de receber uma mensagem do player **ou** do evento `load` (o primeiro que vier). Depender só do `load` perde o `ready` do Spotify, que pode chegar antes dele.
14. **O oEmbed do YouTube não detecta vídeo bloqueado** (devolve 200). `FonteYouTube.verificar(id)` abre um player invisível e espera 1,5 s depois do "pronto", porque `onReady` e `onError 150` chegam no mesmo instante. Use-a ao escolher um vídeo; busca com chave já usa `videoEmbeddable=true`.
15. **Fim da prévia de 30 s do Spotify não é fim da música**: vira aviso (`erro` com `previa:true`), nunca `fim`. "Seguir sem playback" continua de onde estava.
16. **O ✕ do palco tem de ser alcançável em toda tela**: `#palcoTopo` (z-index 18) fica acima das camadas `.sobre` (15). `browser-uso.js` testa isso.
17. **Cantar sozinho é um sinalizador do palco (`P.solo`), não outro fluxo**: playlist em solo = `modo:"festa"` + `solo:true`; música avulsa = `modo:"solo"`. Sozinho não existe cantor: `cantoresDoItem` devolve vazio e `rotuloPalco` mostra “🎤 Você”. O placar (`K.dados.placar`, `placar.js`) só recebe nota medida de verdade e é dado do aparelho: vai no backup, nunca na sala nem no link de compartilhar. Nada de nota inventada nem faixa de exemplo.
18. **O celular põe/troca playback e toca, sem tipo novo de comando**: tudo é `pedir` com `dados.modo` (fila/seguir/agora/playback) e `dados.playback` opcional (youtube/spotify). A tela valida com `normalizarPlayback` e decide. **Playback `arquivo` nunca é trocado pelo celular** (o áudio mora só na tela). “Tocar agora” só interrompe nas listas ou no palco da festa. O celular confere o vídeo com `YouTubeBase.verificar` antes de enviar. Como não muda o SQL, não há migração a aplicar.
19. **Modo “só o vídeo do YouTube”** (`prefs.fundo === "tela"`, o padrão; só CSS: `#palco[data-fonte="youtube"][data-fundo="tela"]`): o vídeo ocupa o palco e a letra/cobertura do app somem, para vídeo de karaokê que já traz a letra; parado 4 s tocando, somem também as barras e só o player fica. Ligar/desligar a letra (`alternarLetra`, botão, tecla L, comando `pedir` com `modo:"letra"` do celular) **só troca camada de CSS**: nunca recriar nem redimensionar o iframe, senão o vídeo soluça. O player não é clicável (`pointer-events:none`, `controls=0`, `disablekb=1`, `fs=0`; exceção `body.liberandoYT`): título/logo do YouTube levariam a TV para fora da sala. Só vale para playback de YouTube; Spotify e arquivo seguem com a letra do app. Música pode entrar só com o link (título pelo oEmbed + `YouTubeBase.verificar`), na tela (`#formNovaLink`) e no celular (`#ctFormLink`, comando `pedir_nova` sem letra).
20. **Busca de vídeos** (`busca-youtube.js`): chave oficial (só no aparelho) → serviços Piped em paralelo, com cooldown de 20 s por instância (`markSource`/`sourceCoolingDown`, nunca para sempre). As instâncias vivem só em `INSTANCIAS_BUSCA`. **A busca é o caminho principal**: o editor (`buscarPlaybackNoEditor`) e o celular (`buscarPlaybackDaMusica`) já abrem listando os vídeos, com os de duração parecida (`diferencaDuracao`, `lrc.js`) primeiro; link colado e atalho para o site do YouTube ficam recolhidos num `<details>` (abre sozinho se a busca cair). **Resultado de Piped não garante embed**: quem escolhe sempre confere com `YouTubeBase.verificar`. Não raspar `youtube.com/results` (sem CORS e frágil), não criar servidor próprio de busca, e a chave nunca sai do aparelho.
21. **Adicionar pelo nome escolhe sozinho, mas nunca esconde a dúvida** (`resolverPlayback`, `busca-youtube.js`; `adicionarPeloNome`, `auto-adicionar.js`): a pontuação (`pontuarVideo`) é heurística pura e testada; o vencedor **sempre** passa por `YouTubeBase.verificar` (exceto com chave oficial, que já filtra embutíveis), e se o melhor é bloqueado cai para o seguinte (3 tentativas). Toda música adicionada assim volta com **Trocar vídeo** e **Tirar**; pontuação baixa vira “confira se é este mesmo” (`video.duvida`). Sem vídeo e sem letra nada é criado; com letra e sem vídeo a música entra sem playback. O lote (`lerListaDeMusicas`, máx. 30) resolve **uma linha por vez** (um player invisível por vez). **O acervo da família mora no aparelho e viaja por backup/link compartilhado; nunca commitar letras no repositório** (site público, obra protegida).
22. **Trava do cantor** (`sala-host.js`: `donosDaMusica`, `bloqueadoPara`, `mexeNaMusica`; `prefs.trava`, padrão ligada): só na fase `cantando`, os comandos que mexem **na música** (`alternar`, `proxima`, `anterior`, `adiantar`, `atrasar`, `volume`, `tocar_item`, `pedir` com `modo` `letra` ou `agora`) só valem se o nome do celular é o de `cantorA`/`cantorB` do item; comandos da **fila** (pedir, subir, tirar, playback) e as fases vez/nota/fim nunca são travados, e a tela/teclado também não. Item sem cantor não tem dono. **Quem decide é a tela**; o celular só desliga botões e avisa (`CT.travado`). A identidade é só o nome (família, não segurança). Estado publicado: `trava` e `agora.donos`.
23. **Letra por música** (`musica.letraDe`: `"video"`|`"app"`|`""`, `fundoEfetivo()` em `palco.js`): vale só para YouTube com letra; `prefs.fundo` continua sendo a base do aparelho e **nunca** é alterado por escolha de uma música. `alternarLetra()` grava na música (`P.musica=editarMusica(...)`) e só troca camada de CSS. Música pedida pelo celular recebe a letra da tela em segundo plano (`completarLetra`, uma por vez, sem travar a fila).

24. **`videoData.video_id` só filtra mensagem avulsa, nunca prende estado** (`fonte-youtube.js`, `aplicar`): o campo vem em poucas mensagens, e depois de `cueVideoById` chegam mensagens atrasadas do vídeo anterior. Mensagem de outro id é descartada **só aquela vez**; a próxima mensagem boa (com ou sem `videoData`) segue normal. Nunca `if(emAnuncio&&!id) return`: foi o que deixou o app sem ver o play (relógio parado e "demorou para responder"). O player falso dos testes precisa mandar `videoData` e mensagens atrasadas. Controles nativos do YouTube (`controls=1`) só no modo de recuperação.
25. **Conferência de vídeo não compete com a música** (`YouTubeBase.verificar`): uma por vez, cache de 15 min (só resposta firme, sem "incerto"), prazo de 5 s, espera enquanto a música toca nesta tela (`definirOcupado`, palco.js); o lote espera. `resolverPlayback` confere no máximo 2 salvos do catálogo em 6 s.
26. **Letra sincronizada só da mesma gravação** (`ajustarLetraAoVideo`, `lrc.js`, ±8 s; `playback.duracao` guarda a duração do vídeo): senão vira texto sem tempo. **Letra em dobro**: com a letra do app ligada, as legendas do YouTube são descarregadas (`FonteYouTube.legendas(false)`); `prefs.fundoV12` devolveu o padrão "só o vídeo" uma única vez.
27. **Permissões da sala** (`permissoes.js`, puro; `prefs.permissoes`): o anfitrião define, por ação (`pedir`, `fila`, `pular`, `tocar`, `playback`, `editar`), `todos`/`cantor`/`anfitriao`, além de silenciar nomes. **A tela decide**: `sala-host.js` consulta `podeFazer` em `aplicar()` para todo comando (exceto `entrar` com `transferir`, que tem aprovação própria); o celular só desliga botões e avisa antes de enviar (`pode`, `comando`). Mapa comando → ação só em `acaoDoComando`; comando novo precisa entrar ali. A identidade é o nome do celular (família, não segurança). `prefs.pularFila` morreu: é migrado em `normalizarPermissoes`.
28. **Convite de transferência** (`SalaHost.criarConvite`, `sala.js: linkAssumir/lerLinkAssumir`): segredo de 5 min, uso único, vai no `#` do link/QR (não passa pelo servidor do site) e dentro de `dados.transferir.convite`; a tela só aprova sozinha se for igual ao que ela gerou e não venceu, senão cai na aprovação manual. Sem SQL novo.
29. **A festa anda sozinha** (`palco.js`): toda tela que espera alguém na festa tem contagem (`iniciarAvanco`: aplausos `prefs.avancoAuto`, erro 30 s) e **⏸ Esperar**; diálogo aberto segura. Nunca no Cantar sozinho. Uma música sem vídeo não segura as outras: `carregarIndice` chama `procurarVideoDaVez`, e se não achar mostra erro e pula; **nunca** começa muda pelo relógio, a menos que a família tenha marcado `audioExterno`. Tela nova de espera segue a mesma regra.
30. **Fila em rodízio** (`posicaoNoRodizio`, `familia.js`, pura): decide só onde entra o pedido **novo**; não reordena o que existe nem toca em nada até `P.indice`. Dono do item = cantor ou `pedidoPor`. `pedidoPor` vai na troca de tela, nunca no link compartilhado.
31. **Publicar o estado da sala custa dados a todos os celulares** (cada versão nova baixa a biblioteca inteira): republicar só com novidade, salto na música, celular chegando ou a cada 30 s. A consulta vazia mantém a sala viva.
32. **Convidado = mesma regra nas duas páginas** (`sala-cliente.js`): controle e app usam o mesmo `comando`/`pode`; não duplicar consulta nem permissão. Cada página só define `CT.aoEstado`/`CT.aoSituacao`. Aparelho que é a tela (`SalaHost.sala`) nunca é convidado. Envio em lista passa por `enviarPedidos`: um por vez, para na primeira falha, e o que já foi aceito nunca é repetido.
33. **`P.musica` é a música como está tocando**: o `playback` dela só muda em `carregarIndice`. Quem editar a música da vez chama `atualizarMusicaDaVez(id)` (nunca recarrega o player) e, se o playback mudou, `playbackDaVezMudou(id)`. Todo `P.musica=editarMusica(...)` passa por `comPlaybackDaVez`, senão a tela acha que o vídeo novo já está tocando. Edição pelo celular muda só título, artista, `letraDe` e `offset`, sempre com Desfazer.
34. **Vídeo do aparelho é playback `arquivo` com `video:true`**: use `temVideoNoPalco(m)` (YouTube ou vídeo local) para decidir camadas e letra, nunca `tipo==="youtube"` sozinho. O arquivo mora só na tela: não vai em backup, link nem transferência, e a interface diz isso.
35. **Dois QR, lugares diferentes**: o da sala (`#palcoQR`, direita) aparece em vez, aplausos e fim; o do projeto (`convite-projeto.js`, esquerda) só no fim da playlist, nunca no Cantar sozinho, e nunca leva código de sala.

## Modelo de dados

```js
// IndexedDB "karaoke", gaveta "dados", chave "atual" (cópia em localStorage "karaoke:v1:dados")
{ version:1, activePlaylistId,
  cantores:[{id, nome, emoji, cor}],
  musicas:[{id, title, artist, album, duration, synced, lyrics,
            playback:{tipo:"youtube"|"spotify"|"arquivo", id, titulo, duracao, video?}|null, letraDe:"app"|"video"|"", offset, criadaEm}],
  playlists:[{id, nome, itens:[{id, musicaId, cantorA, cantorB}], atualizadaEm}],
  placar:[{musicaId, nota, em}],   // Cantar sozinho: no máximo 300; o melhor de cada música nunca sai
  prefs:{audioDelay, tamanho, fundo:"opaco"|"escuro"|"video"|"tela", contagem, aplausometro, avancoAuto, rodizio, conviteProjeto, permissoes:{nivel,acoes:{pedir,fila,pular,tocar,playback,editar},bloqueados:[]}, keyYT} }
// gaveta "audio": Blob do playback, chave "a-<musicaId>"
// localStorage "karaoke:sala" (tela): {codigo, token, depois}; "karaoke:controle:eu" (celular): {nome, emoji};
// "karaoke:convidado": {codigo, em}; "karaoke:convidado:envio": {codigo, playlistId, itens já aceitos}
```

## Não fazer

- Não carregar script do YouTube, do Spotify nem biblioteca de QR/áudio: tudo é JS puro.
- Não aplicar sincronia de outra gravação sem conferir a duração (±3 s), como no Estante.
- Não criar tabela do karaokê em `public` nem abrir SELECT direto.
- Não guardar a chave do YouTube fora do aparelho (nem no link, nem no backup).
- Não encher a biblioteca com músicas de exemplo.

---

# Mesa de Jogos (`jogos/`)

## Finalidade

Jogos de tabuleiro em 3D para jogar **juntos** (TV de tabuleiro, celulares de controle), **separados** (cada um na sua casa) ou num aparelho só, com robôs. Jogos: Conquista (territórios), Magnata (compra de destinos) e Ludo.

Uso: `jogos/README.md`. **Arquivos, decisões, como criar um jogo novo, pendências e ideias: `jogos/CONTINUIDADE.md`** (leia antes de mexer). Teste à mão: `jogos/checklist-manual.md`.

## Princípios

1. **Regras puras** em `regras-*.js`, com a interface de `regras-base.js` (`novo, vez, agir, robo, publico, segredo, placar, texto`). Nada de DOM, rede ou relógio ali. Mudou regra, rode `node --test jogos/tests/*.test.js`: os robôs jogam partidas inteiras.
2. **Versão única**: `APP_VERSION` (`core.js`), `VERSION` (`sw.js`), `data-version` e `?v=` do `index.html`. Arquivo novo entra no `index.html` **e** no `SHELL` do `sw.js`. `tests/contratos.test.js` confere.
3. **Quem abriu a mesa decide**: celulares só pedem (`jogos_comando`), e `Mesa.fazer` aplica as regras de novo, com `n` para recusar pedido velho.
4. **Segredos cifrados por aparelho** (AES-GCM); `publico()` nunca leva sorteio, monte, cartas ou objetivos.
5. **O painel espera a animação** (`visto` em `ui.js`): nunca mostrar o resultado antes de o dado parar.
6. **Tudo que se faz no tabuleiro também se faz pelos botões**: modo sem 3D e acessibilidade.
7. **Sala = exceção registrada à regra "sem servidor"**, como Karaokê e Parque: projeto `iowuejrpzoibyidiuvpt`, schema `jogos` não exposto, RLS sem política, só funções `public.jogos_*`, só chave publicável no navegador.
8. **Motor 3D próprio** (`motor.js`, WebGL2): nenhuma biblioteca, modelo, textura ou som de fora; tudo é gerado por código.

## Não fazer

- Não usar nome, tabuleiro, cartas ou arte de War, Banco Imobiliário ou Monopoly: são marcas registradas.
- Não editar `mapa-conquista.js` à mão; ajuste `tools/make-conquista-map.js`.
- Não juntar métodos e getters com `Object.assign`; use `expor()` (`core.js`).
- Não criar tabela em `public` nem abrir SELECT direto.
