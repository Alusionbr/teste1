# Ferramentas

Repositório de ferramentas que rodam direto no navegador: sem servidor, sem login e sem banco de dados externo. Cada pasta é um aplicativo independente e a primeira página (`index.html`) é o índice que leva a todos.

Publicado pelo GitHub Pages a partir da raiz: <https://alusionbr.github.io/teste1/>

## Ferramentas

| Ferramenta | Pasta | Para que serve |
|---|---|---|
| **Fliperama Neon** | [`fliperama/`](fliperama/) | Cinco jogos de arcade originais (Neo Blocks, Encaixe 8×8, Chuva de Cristais, Serpente Neon e Ricochete) para celular e computador, com recordes guardados no aparelho e modo sem internet. Instalável no celular. |
| **Reino Pixel** | [`reino-pixel/`](reino-pixel/) | RPG 2D com mapa medieval, missão dos cristais e editor de terreno. |
| **Estante** | [`estante/`](estante/) | Letras e cifras no palco: busca em várias fontes, repertórios offline, rolagem automática, sincronia, transposição e impressão da ordem do show. Instalável no celular. |
| **Karaokê em Casa** | [`karaoke/`](karaoke/) | Karaokê para a família: playlists com playback do YouTube, YouTube Music, Spotify ou arquivo do aparelho, letra sincronizada no estilo karaokê, vez de cada cantor, dueto, aplausômetro e controle pelo celular (tela da festa na TV ou projetor). |
| **Controle360 Multi** | [`controle360/`](controle360/) | Estoque, ficha técnica, custo médio, produção, vendas com CMV, pedidos, tarefas e consignado para vários negócios. |
| **File360** | [`file360/`](file360/) | Imagens em lote, PDFs, vídeo, áudio, ZIP e GZIP processados localmente, sem conta nem upload. |
| **Mapa do Parque** | [`parque/`](parque/) | Parque de diversões com GPS em tempo real, rota a pé, filas, roteiro do dia e grupo sincronizado. |
| **Céu Natal** | [`ceu-natal/`](ceu-natal/) | Mapa astral e compatibilidade calculados no navegador. |

Cada ferramenta tem o seu próprio README com detalhes de uso.

## Como abrir

- **Publicado:** abra o endereço acima e escolha a ferramenta.
- **Local:** clone o repositório e sirva a pasta por HTTP, por exemplo `python3 -m http.server`, depois abra `http://localhost:8000`.

Abrir os arquivos direto pelo `file://` funciona para o Controle360 e para o Fliperama, mas o Estante e o Fliperama perdem o modo sem internet: o navegador só aceita service worker em `http`/`https`.

## Estrutura

```txt
index.html          página de ferramentas (a primeira página)
hub/styles.css      visual da página de ferramentas
hub/tools.js        lista das ferramentas (HUB_TOOLS)
estante/            aplicativo de letras e cifras
karaoke/            karaokê da família (tela da festa + controle pelo celular)
fliperama/          Fliperama Neon (entrada, jogos e biblioteca comum em fliperama/comum/)
neo-blocks/         só redireciona o endereço antigo para fliperama/neo-blocks/
controle360/        aplicativo de estoque e custos
file360/             ferramenta local de arquivos (Next.js exportado estaticamente)
tools/make-icons.js gerador dos ícones PNG do Estante (Node puro)
tools/make-karaoke-icons.js  gera os PNG do Karaokê a partir do icon.svg
```

## Publicar uma ferramenta nova

1. Crie uma pasta na raiz com o `index.html` da ferramenta.
2. Acrescente um objeto em `HUB_TOOLS`, dentro de `hub/tools.js`.
3. Faça commit na branch `main`: o GitHub Actions publica a raiz automaticamente.

## Dados e backup

Cada ferramenta guarda os dados no armazenamento local do próprio navegador. Limpar os dados do navegador apaga tudo — use as opções de exportação de cada uma para manter backup.
