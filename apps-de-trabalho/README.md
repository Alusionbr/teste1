# Apps de trabalho

Quatro apps em HTML único (mais o `index.html` desta pasta, que lista os quatro), sem bibliotecas, que abrem direto no navegador (celular ou computador) e funcionam sem internet.

| App | Para que serve |
|---|---|
| **Estúdio de conteúdo** (`src/estudio.html`) | Fila única de posts para as páginas (Shopee Vídeo, Entre Linhas Futebol, O Brasil que Ninguém Conta, Pele de Pêssego Achadinhos, Loja Memórias em Cena), com etapas, meta do dia, semana, modo foco de 25 minutos, verificador de roteiro e leitura do roteiro no formato da pauta. |
| **Achadinhos da Shopee** (`src/achadinhos.html`) | Busca produtos pela Open API de afiliados da Shopee, ordena pela comissão que sobra na Shopee Vídeo e monta o kit do vídeo (3 ganchos, roteiro de 20 s, pedidos de imagem para o ChatGPT, movimento para o Flow ou Muse e legenda). Gera links curtos com marcação e mostra o que vendeu. Sem a chave, funciona com dados de exemplo. |
| **Shopee Vídeo** (`src/shopee.html`) | O que gravar hoje pela comissão e pelas vendas, aviso de comissão a conferir, intervalo de 2 horas e limite de vídeos por dia, resultados (visualizações, toques, pedidos) e metas de dias ativos. |
| **Calculadora de preço** (`src/precos.html`) | Quanto sobra por venda de cada kit no Mercado Livre, na Shopee e na venda direta, preço para sobrar um valor e vendas para bater a meta do mês. Taxas editáveis. |

## Como gerar e testar

```bash
cd apps-de-trabalho
npm install
python3 build.py
npm test
```

`python3 build.py` junta `src/common.css` e `src/common.js` em cada app e grava `estudio.html`, `shopee.html` e `precos.html` nesta pasta (o Achadinhos fica de fora: veja abaixo). São esses arquivos que o GitHub Pages publica, então rode o build e commite o resultado depois de mudar `src/`.

## Estrutura

- `src/common.css`: visual comum (Archivo, branco e preto, vermelho de destaque, modo escuro automático).
- `src/common.js`: utilidades, abas por `#nome`, janelas, cópia de texto e o módulo `Store` (dados no `localStorage`, backup e restauração em texto).
- `src/*.html`: um arquivo por app, com os marcadores `/*@COMMON_CSS*/` e `/*@COMMON_JS*/`.
- `testes/`: testes com jsdom. A lógica de cada app fica exposta para teste em `window.Calc` (preço), `window.Sh` (Shopee) e `window.V` (Estúdio) e `window.A` (Achadinhos). O servidor local tem testes próprios em `testes/servidor.test.js`.

## Dados

- Cada app guarda os dados no navegador onde foi aberto, com prefixo `precos`, `shopeevideo`, `estudio` e `achadinhos`.
- Cada app tem "Copiar backup" e "Restaurar" para levar os dados de um aparelho para outro.
- Os dados iniciais só entram pelos botões de carregar, com ids fixos. Nada é carregado sozinho ao abrir.
- Nenhum app guarda senha, token ou dado de cartão. Não coloque segredos neste repositório.

## Achadinhos e a API da Shopee

A Open API de afiliados pede uma senha e uma assinatura em cada chamada, então ela não pode ser chamada direto da página publicada. Por isso o Achadinhos é a única exceção à regra de "nada de servidor": ele usa o `servidor-local.js`, que roda **só no computador de casa** (Node 18 ou mais novo, sem nenhuma biblioteca).

1. Instale o Node.js (https://nodejs.org).
2. No Portal de afiliados da Shopee, menu **Abrir API**, peça o acesso em **Aplicar**. Quando a Shopee liberar, aparecem o AppID e a Senha.
3. Dê dois cliques em `Abrir Achadinhos.bat` (ou rode `npm run achadinhos`). Na primeira vez, a tela pede para **criar usuário e senha**. Depois, abra a aba **Configurar** para colar o AppID e a Senha da API. Eles ficam no arquivo `.env` desta pasta, que está no `.gitignore`. Também dá para copiar `.env.exemplo` para `.env` e preencher à mão.

Acesso só para quem tem login:

- O servidor escuta só em `127.0.0.1`, então nenhum outro aparelho abre a ferramenta.
- Todas as páginas e rotas `/api` servidas por ele pedem login. O `.env` guarda só o hash da senha com sal (scrypt), nunca a senha. Não existe senha padrão.
- A sessão vale 8 horas e termina ao fechar o servidor ou tocar em Sair. Depois de 5 senhas erradas, a entrada trava por 1 minuto.
- Esqueceu a senha: `Esqueci a senha.bat` (ou `npm run esqueci-a-senha`) apaga só o login, no próprio computador. A chave da API continua.
- A página de verdade é montada pelo servidor a partir de `src/achadinhos.html`. O `achadinhos.html` desta pasta, que o GitHub Pages publica, é só um aviso, sem busca, chave ou dados.
- `INSTRUCOES-ASSISTENTE.txt` tem o texto para colar nas instruções do assistente da Angélica no ChatGPT.

O que o servidor faz:

- Escuta só em `127.0.0.1:3210` e recusa pedidos de outro endereço ou de outro site.
- Serve só as páginas desta pasta e repassa à Shopee a busca de produtos (`productOfferV2`), o link curto (`generateShortLink`) e o relatório de conversões (`conversionReport`), assinando cada chamada com SHA256(AppID + horário + corpo + senha).
- Nunca devolve a senha para a página nem grava a senha em log.
- Depois do login, sem a chave da API configurada, a busca mostra só produtos de exemplo.

A fila do Shopee Vídeo e o Achadinhos usam o mesmo endereço quando abertos pelo servidor local, então o botão "Mandar para a fila" grava o produto direto na fila do app Shopee Vídeo.

## Regras de cálculo

- **Comissão na Shopee Vídeo** = preço × (taxa do cartão − 1,5 ponto), ou o valor em reais mostrado no Portal de afiliados.
- **Mercado Livre Clássico**: 12% + envio pela tabela de preço e peso; abaixo de R$ 19 o envio é no máximo metade do preço.
- **Shopee**: 20% + R$ 4,50 por item até R$ 79,99 (acima disso, conferir no painel).
- **Custos de partida**: folha A4 impressa R$ 1,65; embalagem R$ 1,20; mão de obra R$ 0,30 por minuto.

## Para continuar o trabalho

1. Rode `npm test` antes e depois de qualquer mudança.
2. Mantenha tudo em português do Brasil.
3. Nunca coloque o AppID ou a senha da API em código, commit ou documento. Eles ficam só no `.env` do computador.
4. Mudou uma regra de página ou taxa de loja? Atualize o padrão no app e o guia "Apps de trabalho – guia de uso e de continuidade" no Drive de trabalho.
