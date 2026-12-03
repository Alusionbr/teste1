# Céu Natal: lançamento sem o mapa astral

Versão de dezembro de 2026. O site vai ao ar **sem a calculadora do mapa**. O código do cálculo continua no repositório, desligado por uma flag.

## O que mudou

**Páginas públicas (indexáveis):**

| Página | Conteúdo |
|---|---|
| `index.html` | Landing nova: o que é o Céu Natal; "seu signo sozinho não conta a história" (Sol, Lua e Ascendente); resumo do céu do dia; os 12 signos; lista de espera; FAQ (com `FAQPage`). |
| `ceu-do-dia.html` | Fase da Lua, signo da Lua, Sol, retrógrados, aspectos próximos ao meio-dia (orbe de até 1° na observação das 12h de Brasília), tabela de posições e orientação curta para cada signo. Tem seletor de data. É a **única** página pública que carrega `astronomy.browser.min.js`. |
| `signos/index.html` + 12 páginas | Textos originais (cerca de 350 a 390 palavras cada) com datas, elemento, modalidade, regente, traços, amor, trabalho, sombra e "por que seu Sol não basta". Breadcrumb visível, JSON-LD `Article` + `BreadcrumbList`, links para o signo anterior e o próximo e para todos os outros. |
| `compatibilidade.html` | Página "em breve" com lista de espera. |
| `privacidade.html`, `termos.html` | Reescritas para esta versão (LGPD, lista de espera, sem vendas). |

**Páginas guardadas (com `noindex`, fora do sitemap e sem link no menu):**

- `mapa.html`: a calculadora original (formulário, roda e resultado), atrás de `CONFIG.mapaAtivo`.
- `compatibilidade-mapa.html`: a compatibilidade original por mapa (sinastria), atrás de `CONFIG.compatAtiva`.

Com a flag em `false`, essas páginas mostram "em breve" e a lista de espera, e **não carregam** os scripts de cálculo (o `carregar-mapa.js` só injeta os scripts se a flag estiver ligada).

**Arquivos novos:**

- `assets/js/lista-espera.js`: formulário reutilizável. Basta colocar `<div data-lista-espera data-origem="nome-da-pagina"></div>` em qualquer página e carregar o script (`data-signo="leao"` pré-seleciona o signo).
- `assets/js/site.js`: ano do rodapé, e-mail de contato e blocos `data-se` / `data-se-nao` que dependem das flags.
- `assets/js/lua-resumo.js`: estimativa leve da fase da Lua para a home, sem biblioteca.
- `assets/js/ceu-do-dia-pagina.js`: desenha a página Céu do dia usando o `ceu-do-dia.js` que já existia.
- `assets/js/carregar-mapa.js`: carrega os scripts pesados só com a flag ligada.
- `functions/api/lista.js`: Cloudflare Pages Function da lista de espera.
- `assets/img/icon.svg`, `icon-180/192/512.png` e `og.png` (1200×630), gerados por `scripts/gerar-imagens.py` (Pillow).
- `assets/fonts/*.woff2`: recorte latino das fontes (fontTools). O Fraunces foi fixado em pesos de 400 a 700. Os TTF continuam como reserva no `@font-face`.
- `manifest.webmanifest`, `404.html`, `_headers` (cabeçalhos de segurança e cache do Cloudflare).
- `scripts/signos-dados.mjs` + `scripts/gerar-signos.mjs`: fonte dos textos e gerador das páginas de signos.
- `scripts/verificar.mjs`: confere links internos, âncoras, textos proibidos, `noindex`, canonical, `defer` e títulos/descrições duplicados.

**Alterados:** `assets/js/config.js` (flags e `apiLista`), `assets/css/style.css` (WOFF2, menu rolável no celular, formulário, signos, céu do dia), `robots.txt`, `sitemap.xml`. Em `app.js`/`compat.js` houve ajustes mínimos: `Acesso` passou a ser opcional, a inicialização funciona mesmo depois do `DOMContentLoaded` e os links apontam para `mapa.html`/`compatibilidade-mapa.html`. O cálculo não mudou.

**Removido das páginas públicas:** textos de "testes", "piloto" e "grátis durante os testes"; menções ao bot do Telegram e a `/api/acesso`. O `acesso.js` não é carregado em nenhuma página (o arquivo continua no repositório). Também saíram o banner de cookies e os blocos de anúncio das páginas públicas.

## Como religar o mapa

Pendências antes de reativar as calculadoras:

- [ ] **Casas em latitudes polares (`astro.js`).** Validar a ordem circular e a soma dos arcos das cúspides. Se a geometria for inválida, omitir as casas e avisar a pessoa.
- [ ] **Hora local repetida na sinastria.** Permitir que cada pessoa escolha a primeira ou a segunda ocorrência no caso de mudança de horário. Informar separadamente quando a hora local nunca ocorreu.

1. Em `assets/js/config.js`: `mapaAtivo:true` (e `compatAtiva:true` para a compatibilidade).
   - A home passa a mostrar o link "Fazer meu mapa agora" (`data-se="mapaAtivo"`).
   - `compatibilidade.html` passa a mostrar o botão para `compatibilidade-mapa.html`.
   - `mapa.html` e `compatibilidade-mapa.html` passam a carregar os scripts e mostrar o formulário.
2. Quando quiser que o Google indexe: remova `<meta name="robots" content="noindex, follow">` de `mapa.html` / `compatibilidade-mapa.html`, acrescente `canonical`/`og:*` e inclua as URLs (`https://ceunatal.com.br/mapa` etc.) no `sitemap.xml`. Ponha "Mapa" no menu das páginas (e em `scripts/gerar-signos.mjs`).
3. Atualize **antes** a Política de Privacidade (o mapa trata data, hora e cidade de nascimento) e os Termos (método de cálculo e casas).
4. Se voltar a usar anúncios ou a busca de cidades por servidor, ajuste a `Content-Security-Policy` em `_headers` (hoje só permite o próprio domínio).

## Entrega do mapa

Resultado do mapa redesenhado para quando a flag voltar. Continua escondido no lançamento (`mapaAtivo:false`). **A matemática não mudou** (`astro.js`, `sinastria.js` e `validacao.js` não foram tocados).

**Arquivos:**

- `assets/js/app.js`: só a parte de desenho foi reescrita. O formulário, a chamada a `calcularMapa` e o CSV continuam iguais.
- `assets/js/imagem-stories.js` (novo): gera a PNG de Stories num `<canvas>`.
- `assets/css/mapa.css` (novo): tema do resultado, a compatibilidade e a impressão. É carregado **só** por `mapa.html` e `compatibilidade-mapa.html`. O bloco antigo do "atlas claro" saiu do `style.css`, então as páginas públicas ficaram mais leves.
- `assets/js/compat.js`: só a marcação do resultado mudou. O link "Fazer meu mapa" aparece apenas com `mapaAtivo:true`.
- `assets/js/lista-espera.js`: agora expõe `ListaEspera.montar(el)`, usado pela chamada final do resultado. A função é idempotente.

**Ordem do resultado (`mapa.html`):**

1. **Cabeçalho:** marca (aparece só na impressão), nome (ou "Seu céu de nascimento"), Data, Hora e Cidade.
2. **Big 3:** três cartões com o glifo do signo, o signo, um chip de elemento, a modalidade, o grau e a casa, mais duas frases de `interpretacoes.js`. Sem a hora, o terceiro cartão vira "Precisa da hora".
3. **Ações:** "Baixar imagem para Stories", "Salvar em PDF", "Compartilhar", a caixa "Mostrar meu nome na imagem" e o link "Corrigir dados".
4. **Roda (SVG):**
   - viewBox de 680, anel de signos com as cores dos elementos e régua de 5°;
   - glifos de 30 unidades (cerca de 14 px num celular de 360 px), com 11° de espaço mínimo entre planetas, agrupamentos recentralizados e linha-guia;
   - marca "R" de retrógrado e eixos ASC/DSC/MC/FC;
   - aspectos: trígono contínuo e sextil tracejado em azul, tensos em coral;
   - legenda de elementos, aspectos e casas, ao lado do painel "Selecionado".
5. **Tabela de posições:** Ponto, Signo, Grau e Casa.
6. **Elementos e modalidades:** barras empilhadas com legenda e porcentagem.
7. **Capítulos em acordeão** (`<details>`): Planetas (aberto), Casas, Aspectos e Dados do cálculo (com o CSV). Texto em 1,05 rem, altura de linha 1,75 e no máximo 70 caracteres por linha.
8. **Chamada final "Quero o mapa completo":** abre a lista de espera ali mesmo, com `data-origem="mapa-resultado"` e o signo solar já marcado.

**Cores (tema `#0d1030` e `#e8c26a` em todo o site):**

| Uso | Cor |
|---|---|
| Texto | `#f4f1e8` (17:1) |
| Texto secundário | `#c3c7e0` (10,6:1) |
| Fogo | `#ff9b7d` |
| Terra | `#97dba3` |
| Ar | `#9fe1ea` |
| Água | `#a5b8ff` |

Os quatro elementos passam de 8:1. Na impressão entram versões escuras, todas acima de 4,5:1 sobre branco.

**Imagem para Stories:** PNG de 1080 × 1920 com a marca, "Meu Big 3 no mapa astral", o nome (opcional), três cartões (Sol, Lua e Ascendente, ou "Precisa da hora") e `ceunatal.com.br`. Os textos ficam entre y = 250 e y = 1626, fora das faixas que o Instagram cobre. Nada vai para servidor. No celular (`pointer: coarse`), a imagem abre a folha de compartilhar (`navigator.share` com arquivo). No computador, ela é baixada como `ceu-natal-big3.png`. A CSP atual já serve, porque o download usa uma URL `blob:` num link e não precisa de `img-src`.

**Impressão / PDF:**

- A primeira página é uma capa: marca, nome, dados, Big 3 e `ceunatal.com.br`.
- Depois vêm a roda, a legenda, a tabela, o equilíbrio e os capítulos, todos abertos pelo `beforeprint`.
- A única quebra de página forçada é a da capa. Os blocos pequenos usam `break-inside: avoid`, e as leituras ficam em duas colunas.
- Botões, painel "Selecionado", chamada final e formulário não aparecem.

**Compatibilidade (`compatibilidade-mapa.html`):** o resultado tem o mesmo tema. A nota fica em branco (`#fff`) e grande, com "de 100" embaixo, no centro de um anel dourado. Antes ela era dourado-claro sobre o fundo claro do resultado e ficava quase ilegível. As áreas aparecem em barras rotuladas (`role="img"`) e os destaques em cartões.

**Correção de desenho (não é cálculo):** a roda antiga girava no sentido horário, então o MC ficava embaixo e as casas 1 a 3 acima do horizonte, como num espelho. Agora o zodíaco gira no sentido anti-horário a partir do ASC à esquerda, que é a convenção. A mudança foi só na função `ang()` do desenho. As longitudes e as casas calculadas são as mesmas.

**Observações sobre o cálculo (nada foi alterado):**

- A lista de aspectos inclui o par Ascendente × Meio do Céu, que quase sempre dá quadratura por construção. Fica para decisão editorial: talvez esconder esse par.
- O Nodo Norte não entra no equilíbrio de elementos (por design). O nó médio sempre retrograda, e o sistema não o marca como "R" (também por design).

**Como foi testado:**

- O `app.js`, o `compat.js` e o `imagem-stories.js` reais rodaram no Node com um DOM e um canvas simulados, em quatro mapas: com hora, sem hora, nome com HTML e um agrupamento de planetas em Capricórnio.
- Conferido nesses testes: nenhum `NaN`, nome escapado, 11 planetas, distância mínima de 40 unidades entre glifos (o mínimo seria 36) e textos do Stories dentro da área segura.
- A roda foi rasterizada com Pillow em 680 px e em 333 px (largura de celular) para conferência visual.
- Depois do teste, as flags voltaram para `false`, e os arquivos temporários e o servidor local foram removidos.
- **Não foi possível abrir num navegador real** (o Chrome headless pede uma aprovação indisponível). Antes de religar, confira no celular e no computador:
  - [ ] a roda e a legenda em 360 px;
  - [ ] a PNG gerada (sobretudo os glifos dos signos, que dependem das fontes de símbolos do aparelho);
  - [ ] "Salvar em PDF" no Chrome e no Safari (capa e páginas seguintes);
  - [ ] a lista de espera aberta pela chamada final;
  - [ ] a compatibilidade.

## Cloudflare Pages: publicar e configurar o KV `LISTA`

1. **Projeto Pages** conectado ao repositório: *Root directory* = `ceu-natal`, sem comando de build, *Build output directory* = `.` (a raiz da pasta). A pasta `functions/` precisa ficar dentro do *Root directory*, como está.
2. **Criar o namespace KV:** Painel Cloudflare → *Storage & Databases* → *Workers KV* → *Create namespace* (ex.: `ceunatal-lista`).
   Pela linha de comando: `npx wrangler kv namespace create ceunatal-lista`.
3. **Ligar o binding:** projeto Pages → *Settings* → *Bindings* → *Add* → *KV namespace*. Nome da variável: **`LISTA`**, namespace: `ceunatal-lista`. Faça isso em **Production** (e em Preview, se quiser testar). Depois, faça um novo deploy.
4. **Domínio:** *Custom domains* → `ceunatal.com.br` (e `www`, com redirecionamento para o domínio sem `www`).
5. **Proteção contra abuso (recomendado):** em *Security* → *WAF* → *Rate limiting rules*, limite `POST /api/lista` (ex.: 5 requisições por minuto por IP). A função não grava IP; o limite fica a cargo do Cloudflare.
6. **Teste:** inscreva-se pelo site e confira a chave `email:<seu e-mail>` no painel do KV.

O formulário envia para `CONFIG.apiLista` (`/api/lista`, a partir da raiz do domínio). No GitHub Pages (`*.github.io`), `CONFIG.apiLista` fica vazio e o formulário dá lugar à mensagem “A lista de espera estará disponível em breve.”

### Formato gravado

Chave `email:<email em minúsculas>`. Valor (JSON):

```json
{ "email": "ana@exemplo.com", "nome": "Ana", "whatsapp": "11912345678", "signo": "leao",
  "origem": "home", "consentimento": { "aceito": true, "em": "2026-12-03T12:00:00.000Z", "versao": "2026-12-v1" },
  "consentimentos": [{ "em": "2026-12-03T12:00:00.000Z", "versao": "2026-12-v1", "origem": "home" }],
  "userAgent": "Mozilla/5.0 … (até 160 caracteres)", "criadoEm": "…", "atualizadoEm": "…" }
```

Uma nova inscrição com o mesmo e-mail preserva `criadoEm`, o consentimento original e os campos opcionais que chegarem vazios. O histórico registra mudanças de versão e guarda até 20 eventos, incluindo sempre o primeiro. O KV admite leituras defasadas e gravações concorrentes para o mesmo e-mail. A confirmação de titularidade e a atualização atômica de inscrições ficam pendentes.

A função aceita `application/json` com até 4 KiB. O e-mail deve ser válido e `consentimento` deve ser `true`. O campo invisível `empresa` preenchido aciona o honeypot. Um envio em menos de 1,5 s recebe 429 e uma mensagem para tentar novamente. Sem o binding `LISTA`, a função responde 503.

Se mudar o texto do consentimento, troque `VERSAO_CONSENTIMENTO` em `functions/api/lista.js`.

## Como exportar a lista

Com o [wrangler](https://developers.cloudflare.com/workers/wrangler/) autenticado (`npx wrangler login`) e o ID do namespace (painel do KV):

```bash
# 1) substituir pelo ID do namespace e listar as chaves
lista_namespace="ID_DO_NAMESPACE"
npx wrangler kv key list --namespace-id "$lista_namespace" --remote > chaves.json

# 2) baixar cada registro em JSON Lines
node -e '
const {execFileSync}=require("child_process");
const ids=require("./chaves.json").map(k=>k.name);
for (const k of ids) process.stdout.write(execFileSync("npx",["wrangler","kv","key","get",k,"--namespace-id",process.argv[1],"--remote"]).toString().trim()+"\n");
' "$lista_namespace" > lista.jsonl

# 3) (opcional) CSV
node -e '
const l=require("fs").readFileSync("lista.jsonl","utf8").split("\n").filter(s=>s.trim()).map(JSON.parse);
const c=v=>{
  const texto=String(v??"");
  const seguro=/^(?:\s*[=+@-]|[\t\r\n])/.test(texto)?String.fromCharCode(39)+texto:texto;
  return "\""+seguro.replace(/"/g,"\"\"")+"\"";
};
console.log("email,nome,whatsapp,signo,origem,consentimento_em,versao,criado_em");
for(const r of l)console.log([r.email,r.nome,r.whatsapp,r.signo,r.origem,r.consentimento?.em,r.consentimento?.versao,r.criadoEm].map(c).join(","));
' > lista.csv
```

Guarde as exportações em local protegido: elas contêm dados pessoais. Para **excluir** alguém (pedido do titular): `npx wrangler kv key delete "email:<email>" --namespace-id <ID> --remote`.

## Manutenção

- Textos dos signos: edite `scripts/signos-dados.mjs` e rode `node scripts/gerar-signos.mjs` (na pasta `ceu-natal`).
- Imagens: `python3 scripts/gerar-imagens.py` (precisa de Pillow).
- Antes de publicar: `node scripts/verificar.mjs`.
- Teste local: `python3 -m http.server 8000 --directory ceu-natal` e abra `http://localhost:8000/`.
- Analytics: há um comentário "Ponto de inserção de analytics" no `<head>` das páginas e um em `assets/js/site.js`. Se for ativar, faça isso só com consentimento e depois de atualizar a privacidade e a CSP.

## Observações sobre URLs

- Todos os links internos são **relativos** (funciona na raiz do Cloudflare e em `/teste1/ceu-natal/` no GitHub Pages). A página `404.html` usa links a partir da raiz e aplica o prefixo `/teste1/ceu-natal` na prévia conhecida do GitHub Pages. Para o GitHub Pages exibir essa página automaticamente em URLs inexistentes, coloque o arquivo na raiz da fonte de publicação. Esta revisão mantém o arquivo em `ceu-natal/`. [Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)
- O Cloudflare Pages remove o `.html` das URLs (`/signos/aries.html` → `/signos/aries`). Por isso o `canonical`, o `og:url` e o `sitemap.xml` usam a forma **sem** `.html`.
- `/api/lista` é caminho absoluto da raiz por definição (está em `CONFIG.apiLista`).

## Pendências

- [ ] Preencher **`[NOME/CNPJ DO RESPONSÁVEL]`** em `privacidade.html` e `termos.html`.
- [ ] Preencher `emailContato` em `assets/js/config.js`. Ele substitui automaticamente o marcador `[E-MAIL DE CONTATO]` nas duas páginas. Sem e-mail, o titular não tem como exercer os direitos LGPD: **obrigatório antes de divulgar**.
- [ ] Criar o KV e o binding `LISTA` no Cloudflare (seção acima) e testar uma inscrição real.
- [ ] Regra de rate limiting no WAF para `POST /api/lista`.
- [ ] Definir como o aviso será enviado (por enquanto a lista só é guardada; o envio de e-mail não faz parte desta versão) e oferecer um link de descadastro em cada envio.
- [ ] Enviar o `sitemap.xml` ao Google Search Console depois que o domínio estiver no ar.
- [ ] Revisão editorial humana dos textos dos signos e das orientações do céu do dia.
- [ ] Implementar confirmação de titularidade por e-mail (dupla confirmação) antes de ativar ou alterar inscrições, quando houver um serviço de envio. Garantir atualização atômica por e-mail nesse fluxo.
- [ ] Não foi possível abrir as páginas num navegador real neste ambiente (o Chrome headless exigiria uma aprovação indisponível). As páginas foram servidas por `python3 -m http.server` e conferidas por HTTP. Os scripts passaram por `node --check`, e a renderização do céu do dia e do formulário foi testada num DOM simulado. Vale passar no celular antes de divulgar: menu rolável, formulário e céu do dia.
