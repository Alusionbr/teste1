# Apps de trabalho

Três apps em HTML único (mais o `index.html` desta pasta, que lista os três), sem bibliotecas, que abrem direto no navegador (celular ou computador) e funcionam sem internet.

| App | Para que serve |
|---|---|
| **Estúdio de conteúdo** (`src/estudio.html`) | Fila única de posts para as páginas (Shopee Vídeo, Entre Linhas Futebol, O Brasil que Ninguém Conta, Pele de Pêssego Achadinhos, Loja Memórias em Cena), com etapas, meta do dia, semana, modo foco de 25 minutos, verificador de roteiro e leitura do roteiro no formato da pauta. |
| **Shopee Vídeo** (`src/shopee.html`) | O que gravar hoje pela comissão e pelas vendas, aviso de comissão a conferir, intervalo de 2 horas e limite de vídeos por dia, resultados (visualizações, toques, pedidos) e metas de dias ativos. |
| **Calculadora de preço** (`src/precos.html`) | Quanto sobra por venda de cada kit no Mercado Livre, na Shopee e na venda direta, preço para sobrar um valor e vendas para bater a meta do mês. Taxas editáveis. |

## Como gerar e testar

```bash
cd apps-de-trabalho
npm install
python3 build.py
npm test
```

`python3 build.py` junta `src/common.css` e `src/common.js` em cada app e grava `estudio.html`, `shopee.html` e `precos.html` nesta pasta. São esses arquivos que o GitHub Pages publica, então rode o build e commite o resultado depois de mudar `src/`.

## Estrutura

- `src/common.css`: visual comum (Archivo, branco e preto, vermelho de destaque, modo escuro automático).
- `src/common.js`: utilidades, abas por `#nome`, janelas, cópia de texto e o módulo `Store` (dados no `localStorage`, backup e restauração em texto).
- `src/*.html`: um arquivo por app, com os marcadores `/*@COMMON_CSS*/` e `/*@COMMON_JS*/`.
- `testes/`: testes com jsdom. A lógica de cada app fica exposta para teste em `window.Calc` (preço), `window.Sh` (Shopee) e `window.V` (Estúdio).

## Dados

- Cada app guarda os dados no navegador onde foi aberto, com prefixo `precos`, `shopeevideo` e `estudio`.
- Cada app tem "Copiar backup" e "Restaurar" para levar os dados de um aparelho para outro.
- Os dados iniciais só entram pelos botões de carregar, com ids fixos. Nada é carregado sozinho ao abrir.
- Nenhum app guarda senha, token ou dado de cartão. Não coloque segredos neste repositório.

## Regras de cálculo

- **Comissão na Shopee Vídeo** = preço × (taxa do cartão − 1,5 ponto), ou o valor em reais mostrado no Portal de afiliados.
- **Mercado Livre Clássico**: 12% + envio pela tabela de preço e peso; abaixo de R$ 19 o envio é no máximo metade do preço.
- **Shopee**: 20% + R$ 4,50 por item até R$ 79,99 (acima disso, conferir no painel).
- **Custos de partida**: folha A4 impressa R$ 1,65; embalagem R$ 1,20; mão de obra R$ 0,30 por minuto.

## Para continuar o trabalho

1. Rode `npm test` antes e depois de qualquer mudança.
2. Mantenha tudo em português do Brasil.
3. Mudou uma regra de página ou taxa de loja? Atualize o padrão no app e o guia "Apps de trabalho – guia de uso e de continuidade" no Drive de trabalho.
