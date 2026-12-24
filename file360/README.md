# File360

Ferramenta local para converter imagens e mídia, organizar PDFs e compactar arquivos. Não usa login, banco de dados, Supabase ou upload. As bibliotecas pesadas são carregadas apenas quando uma operação precisa delas.

Solte, cole ou escolha os arquivos: o File360 reconhece o tipo e abre a ferramenta certa. Também dá para escrever o que precisa ("esconder CPF", "tirar som", "foto menor") na busca. Depois do processamento é possível ver a prévia, comparar o tamanho antes e depois, renomear, baixar, compartilhar e ajustar de novo sem escolher o original outra vez.

## O que ele faz

- **Imagem:** lote de até 100; converter (JPG, PNG, WebP, HEIC de entrada), tamanho máximo em KB, dimensão exata, recorte livre ou por proporção (1:1, 3:4, 4:5, 9:16, 16:9), girar, espelhar, tarja preta que apaga a informação do arquivo e montagem de 2 a 10 imagens. Localização e outros metadados são removidos.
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

- Imagens: até 25 MB e 24 MP; lote de até 100 arquivos e 250 MB de entrada.
- HEIC: até 20 MB, com decoder carregado sob demanda.
- PDF: até 25 MB e 100 páginas; PDF para imagem limitado a 30 páginas por execução.
- Vídeo/áudio: até 500 MB e 20 minutos quando o navegador oferece OPFS e ao menos 500 MB livres; fallback de 100 MB e 5 minutos nos demais casos. A saída ampliada é gravada temporariamente e removida após o uso.
- Vídeo para GIF: entrada de até 250 MB com armazenamento ampliado ou 100 MB no fallback, trecho de até 12 segundos, maior lado de até 720 px, 5–12 FPS e saída de até 50 MB.
- ZIP/GZIP: até 500 itens; extração total limitada a 250 MB. ZIP com senha usa AES-256: 7-Zip, WinRAR e Keka abrem; o descompactador do Windows pode não abrir.
- Tamanho máximo (imagem e vídeo) é uma busca, não uma promessa: quando não dá para chegar, o app avisa.

Os limites protegem principalmente celulares contra falta de memória. A cobertura de codecs de mídia varia entre navegador e sistema operacional; a interface mostra o perfil realmente disponível no aparelho.

## Validação

- **Unidade** (`pnpm test`): catálogo e busca de ações, destino dos arquivos, geometria do recorte e da tarja, montagem, tamanho máximo, enquadramento, volume, páginas de PDF, orientação da foto, mensagens de erro, limites, GIF, OPFS e compartilhamento.
- **Navegador** (`pnpm test:browser`): 11 casos de uso no Chromium, conferindo o conteúdo do arquivo baixado (cores, ordem das páginas, áudio presente, senha), o uso sem internet e a largura no celular.
- **Ainda não homologado em aparelho real:** iPhone/Safari e Android/Chrome. Roteiro em [`docs/CONTINUIDADE.md`](docs/CONTINUIDADE.md).

## Publicação

O `next.config.ts` usa exportação estática. O workflow da raiz define `NEXT_PUBLIC_BASE_PATH=/teste1/file360`, gera `file360/out` e copia o resultado para `/file360/` no artefato do GitHub Pages, preservando as outras ferramentas.

Para continuar o projeto, comece por [`docs/CONTINUIDADE.md`](docs/CONTINUIDADE.md). As decisões e a evolução planejada ficam em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) e [`docs/EXPANSAO-MOBILE-SOL.md`](docs/EXPANSAO-MOBILE-SOL.md).
