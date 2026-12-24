# Continuidade do File360

Guia para quem for mexer no projeto. Leia antes de alterar qualquer coisa. Atualizado na versão 0.2.0.

## Regras que não podem quebrar

1. **Nada sai do aparelho.** Sem upload, conta, analytics, CDN ou servidor. Todo recurso (motores, fontes de PDF) é servido pela própria pasta publicada.
2. **Prévia = resultado.** Prévia e exportação usam as mesmas contas (`src/lib/image-tools.ts`, `src/lib/media-tools.ts`). Nunca calcule o enquadramento duas vezes.
3. **Não prometer o que não dá.** Se o tamanho máximo não foi atingido, o arquivo cresceu ou o áudio não pode ser mantido, a tela diz.
4. **Tarja substitui pixels** e arredonda para fora. Desfoque não protege informação e não deve ser oferecido como proteção.
5. **Perder o áudio principal é erro, não aviso.** `src/engines/media.ts` interrompe quando a faixa seria descartada.
6. **Mensagem em português.** Erro para a pessoa usa `UserError`; erro de biblioteca passa por `friendlyError` (`src/lib/errors.ts`). Nunca mostre `error.message` cru.
7. **Limites existem por causa da memória do celular** (`LIMITS`, em `src/lib/files.ts`). Não aumente sem medir em aparelho real.
8. **Motor pesado só carrega quando é usado.** Os estúdios entram por `dynamic()` em `File360App`, e pdf.js, mediabunny, codificadores, gifenc e heic-to por `import()` dentro do motor. Nada de `src/engines` pode ser importado por `File360App` nem pelo que ele carrega de cara.

## Onde fica cada coisa

```txt
app/                    rotas, metadados, estilos, manifesto do app instalável
components/File360App   recebe os arquivos, escolhe a ferramenta, mostra objetivos e busca
components/studios/     uma tela por ferramenta (Image, Pdf, Media, Archive)
components/ImageStage   prévia com recorte e tarja (toque, mouse e teclado)
components/PdfOrganizer grade de miniaturas do PDF
components/ResultPanel  prévia do resultado, antes/depois, nome, baixar, compartilhar
src/config/tool-actions catálogo de ações (nome, sinônimos, entrada, ajustes, rota)
src/config/tool-routing decide a ferramenta a partir dos arquivos
src/config/action-search busca por intenção
src/engines/            trabalho pesado: images, pdf, media, archive
src/lib/                contas puras, cada uma com seu .test.ts
scripts/                recursos do leitor de PDF e geração do service worker
tests/browser.mjs       regressão no navegador
```

Fluxo: `File360App` → `routeFiles` escolhe a ferramenta → o estúdio recebe `files` e `config` (ação escolhida) → chama o motor → `ResultPanel` recebe `Artifact[]`.

## Tarefas comuns

- **Nova ação rápida:** acrescente um item em `TOOL_ACTIONS`. Com `route`, ganha página própria. Se precisar abrir um ajuste novo, inclua o campo em `ToolActionConfig` e leia no estúdio.
- **Nova conta:** função pura em `src/lib` com teste. Esses arquivos são executados direto pelo Node: importe com caminho relativo e extensão `.ts`; `@/` só em `import type`.
- **Publicar:** o push na `main` aciona o GitHub Pages. A versão do cache offline é calculada do conteúdo (`scripts/generate-sw.mjs`); não há número para subir à mão. Quem já tem o app aberto recebe a versão nova ao fechar e abrir de novo.
- **`public/pdfjs` e `out` são gerados.** Não editar nem versionar.

## Decisões que parecem estranhas, mas têm motivo

- **AAC por `@mediabunny/aac-encoder`:** alguns navegadores não têm codificador AAC; sem ele o MP4 saía mudo. Só é baixado quando falta o nativo.
- **EXIF:** leitores de PDF ignoram a orientação da foto. O motor lê o campo e redesenha a foto antes de embutir.
- **WebP só aparece se o navegador exporta** (`canExportWebp`): o Safari pode devolver PNG com nome de WebP.
- **Fontes do pdf.js publicadas junto:** PDF sem fonte embutida saía com texto errado ou vazio.
- **Vários vídeos juntos vão para o ZIP:** vídeo é processado um por vez para não estourar a memória.
- **Sem compressão genérica de PDF:** exigiria transformar as páginas em imagem, perdendo o texto. Só as fotos adicionadas são otimizadas.

## Roteiro em aparelho real (pendente)

Fazer em um iPhone (Safari) e um Android (Chrome):

1. Foto da câmera → "Foto até 200 KB" → baixar e compartilhar.
2. HEIC → JPG e HEIC + PDF → PDF; conferir se nada fica deitado.
3. Recortar arrastando os cantos com o dedo; desenhar e apagar uma tarja.
4. Vídeo da câmera → MP4 até 16 MB; conferir imagem **e som**.
5. Vídeo → 9:16 e GIF.
6. Instalar na tela inicial, ativar o modo avião e repetir o item 1.

## Próximas ideias, em ordem de valor

1. Receber arquivos pelo "Compartilhar" do Android com o app instalado (`share_target`).
2. Texto, data e assinatura desenhada sobre o PDF.
3. Juntar áudios e juntar vídeos.
4. Lote de vídeo, um depois do outro.
5. Marca-d'água em imagem e PDF.
6. Reconhecer texto em foto (OCR): só vale se o motor couber no uso offline sem pesar a primeira visita.

## Registro da versão 0.2.0

Problemas encontrados usando a versão anterior no navegador e corrigidos: MP4 perdia o áudio sem avisar; foto de celular entrava deitada no PDF; prévia quebrava em "Ajustar novamente"; arquivo "reduzido" podia sair maior sem aviso; PDF e foto juntos falhavam com erro em inglês; arquivo sem suporte abria o editor de imagem; só dava para trocar os arquivos, não acrescentar; no celular a ferramenta ficava abaixo de um título enorme.
