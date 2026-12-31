# File360

Ferramenta local para converter imagens e mídia, organizar PDFs e compactar arquivos. Não usa login, banco de dados, Supabase ou upload. As bibliotecas pesadas são carregadas apenas quando uma operação precisa delas.

Solte, cole ou escolha os arquivos: o File360 reconhece o tipo e abre a ferramenta certa. Também dá para escrever o que precisa ("esconder CPF", "tirar som", "foto menor") na busca. Depois do processamento é possível ver a prévia, comparar o tamanho antes e depois, renomear, baixar, compartilhar e ajustar de novo sem escolher o original outra vez.

## O que ele faz

- **Imagem:** lote de até 500 (200 no celular); converter (JPG, PNG, WebP, HEIC de entrada), tamanho máximo em KB, dimensão exata, recorte livre ou por proporção (1:1, 3:4, 4:5, 9:16, 16:9), girar, espelhar, tarja preta que apaga a informação do arquivo e montagem de 2 a 10 imagens. Localização e outros metadados são removidos.
- **PDF:** juntar PDFs e fotos no mesmo arquivo, organizar páginas por miniatura (ordem, giro, exclusão, intervalo), separar, converter páginas em JPG/PNG, folha A4 com margem para fotos. PDF com senha pode ser aberto e salvo como imagens.
- **Vídeo e áudio:** converter, cortar, girar, enquadrar (preencher ou encaixar), tamanho máximo em MB, volume, entrada e saída suaves, tirar o som, extrair áudio, foto de um instante e GIF.
- **Compactar:** ZIP com ou sem senha (AES-256), abrir ZIP/GZIP e extrair só o que interessa.
- **Sem internet:** depois da primeira visita, abre e funciona offline; pode ser instalado na tela inicial.

## Executar

```bash
pnpm install
pnpm dev
```

Abra `http://localhost:3000`. Para validar a entrega:

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm test:browser   # abre o site gerado no Chromium e confere os arquivos baixados
```

`test:browser` precisa do Playwright com Chromium instalado na máquina (`npm i -g playwright && playwright install chromium`).

## Limites desta versão

O app reconhece o aparelho. **Celular** vale também para tablet e computador com até 4 GB de memória.

| | Computador | Celular |
|---|---|---|
| Imagem aberta | 200 MB e 120 megapixels | 80 MB e 50 megapixels |
| Imagem gravada | 120 megapixels | 24 megapixels (16,7 no iPhone/iPad); acima disso reduz e avisa |
| HEIC | 80 MB | 40 MB |
| Lote de imagens | 500 arquivos, 2 GB | 200 arquivos, 500 MB |
| PDF | 300 MB, 1000 páginas | 80 MB, 300 páginas |
| PDF para imagens | 200 páginas por vez | 60 páginas por vez |
| Vídeo e áudio | 4 GB, 3 h | 2 GB, 1 h |
| GIF | trecho de 30 s, saída de 200 MB | trecho de 15 s, saída de 60 MB |
| ZIP e GZIP | 2 GB, 3000 itens; 4 GB extraídos | 500 MB, 1000 itens; 1 GB extraído |

- O **resultado** de vídeo e áudio usa até 90% do espaço livre que o navegador oferece. Sem gravação em disco (Safari antigo), ele fica na memória: até 500 MB no computador e 150 MB no celular. A entrada não muda, porque é lida em partes.
- GIF: maior lado de até 720 px e 5–12 FPS.
- ZIP com senha usa AES-256: 7-Zip, WinRAR e Keka abrem; o descompactador do Windows pode não abrir.
- Tamanho máximo (imagem e vídeo) é uma busca, não uma promessa: quando não dá para chegar, o app avisa.

Todos os números ficam em `src/lib/limits.ts` e protegem o aparelho contra falta de memória. A cobertura de codecs de mídia varia entre navegador e sistema operacional; a interface mostra o perfil realmente disponível no aparelho.

## Validação

- **Unidade** (`pnpm test`): catálogo e busca de ações, destino dos arquivos, geometria do recorte e da tarja, montagem, tamanho máximo, enquadramento, volume, páginas de PDF, orientação da foto, mensagens de erro, limites, GIF, OPFS e compartilhamento.
- **Navegador** (`pnpm test:browser`): 13 casos de uso no Chromium, conferindo o conteúdo do arquivo baixado (cores, ordem das páginas, áudio presente, senha), o uso sem internet e a largura no celular.
- **Ainda não homologado em aparelho real:** iPhone/Safari e Android/Chrome. Roteiro em [`docs/CONTINUIDADE.md`](docs/CONTINUIDADE.md).

## Publicação

O `next.config.ts` usa exportação estática. O workflow da raiz define `NEXT_PUBLIC_BASE_PATH=/teste1/file360`, gera `file360/out` e copia o resultado para `/file360/` no artefato do GitHub Pages, preservando as outras ferramentas.

Para continuar o projeto, comece por [`docs/CONTINUIDADE.md`](docs/CONTINUIDADE.md). As decisões e a evolução planejada ficam em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) e [`docs/EXPANSAO-MOBILE-SOL.md`](docs/EXPANSAO-MOBILE-SOL.md).
