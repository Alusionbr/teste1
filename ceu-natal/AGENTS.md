# Céu Natal — Harness para Claude e Codex

Instruções para o agente executar sozinho o que for código e preparação do site. Leia este arquivo no começo da sessão. Atualize `PROGRESSO.md` ao terminar cada item. Não invente dados pessoais.

Guia de negócio (MEI, pagamentos, exterior, domínio): [Céu Natal – Guia para vender dentro da lei (dez/2026)](https://docs.google.com/document/d/1nYCdA4gVMzgxHGWBJfPMLGEW0yxXIvZiUBZH9Jh3Yi0/edit?usp=drivesdk). Detalhes técnicos do lançamento: `LEIA-ME-LANCAMENTO.md`.

## Objetivo

Deixar o site provisório do Céu Natal pronto para divulgar e, quando José autorizar, receber pagamento de relatórios digitais (Pix e cartão pelo Mercado Pago). O mapa astral permanece desligado (`mapaAtivo: false`, `compatAtiva: false` em `assets/js/config.js`) até ordem expressa.

## Contexto

- Projeto: Céu Natal, site de astrologia (conteúdo gratuito agora; relatórios pagos depois).
- Dono: José. Fale com ele como José. Responda em português do Brasil.
- Repositório: `Alusionbr/teste1`, pasta `ceu-natal`.
- Branch de trabalho: `ceu-natal-lancamento-sem-mapa`. Nunca commitar em `main`.
- Prévia no ar: https://ceu-natal.josephalusion.workers.dev
- Domínio final: `ceunatal.com.br` (já registrado no Registro.br; DNS ainda não aponta para o Cloudflare).
- Contas, só pelo nome: Cloudflare e Registro.br = `josephalusion`. GitHub = `Alusionbr`.
- Checkout escolhido para o início: Mercado Pago (Conta Negócio / Pix e cartão). Stripe fica para depois, quando houver assinatura ou cartão de fora.
- Pendências já conhecidas: preencher responsável e e-mail em `privacidade.html`, `termos.html` e `CONFIG.emailContato`; 6 binários (fontes WOFF2 e ícones) podem faltar no Git; lista de espera precisa do KV `LISTA` no Pages de produção.

## Regras rígidas

1. Nunca commitar em `main`. Trabalhe só em `ceu-natal-lancamento-sem-mapa` (ou numa branch derivada dela) e abra ou atualize um PR.
2. Não faça merge sem o ok explícito do José.
3. Não altere outros projetos deste monorepo (`karaoke`, `controle360`, `estante`, `hub`, `xadrez3d`, etc.).
4. Não grave CPF, data de nascimento, senhas, tokens, chaves de API ou segredos em arquivo, commit, log ou `PROGRESSO.md`. Chaves vão em variável de ambiente ou em Cloudflare Secrets / bindings. `assets/js/config.js` é público: nunca coloque token aí.
5. Não compre nada, não contrate plano pago, não use API paga. Use a conta e a assinatura que já existem.
6. Não complete login, 2FA, Pix, pagamento ou formulário governamental. Isso é só do José.
7. Não ligue o mapa (`mapaAtivo` / `compatAtiva`) sem o José pedir.
8. Não invente nome, CNPJ, e-mail ou telefone. Só preencha o que ele entregar.
9. Preserve o cálculo astrológico (`astro.js`, `sinastria.js`, `validacao.js`) a menos que a tarefa peça mudança explícita.
10. Isto não substitui contador. Dúvida de imposto ou venda para o exterior: pare e pergunte.

## Quem faz o quê

### Só o José (o agente prepara o passo a passo e para)

- Entrar no gov.br, alterar o MEI (incluir “Astrólogo(a) independente”, CNAE 9609-2/99) e baixar o CCMEI.
- Abrir ou configurar conta bancária PJ e a Conta Negócio do Mercado Pago (e, depois, Stripe).
- Qualquer ato com CPF, pagamento, cartão ou Pix.
- Trocar os servidores DNS no Registro.br para `bonnie.ns.cloudflare.com` e `zahir.ns.cloudflare.com`.
- Qualquer login novo ou 2FA (gov.br, Mercado Pago, Google Search Console, Cloudflare se a sessão expirar).
- Informar o nome ou razão social que vai no site, o CNPJ a exibir e o e-mail de contato.
- Aprovar o PR e o merge.

### O agente pode fazer sozinho (depois de ter o que falta)

- Código na pasta `ceu-natal`: checkout Mercado Pago (Pix e cartão), entrega após pagamento, testes, SEO, textos legais quando o contato já tiver sido dado.
- Subir binários que faltarem (`assets/fonts/*.woff2`, `assets/img/og.png`, `icon-180/192/512.png`), gerando-os com `python3 scripts/gerar-imagens.py` se preciso.
- Depois que o DNS estiver apontado: ligar o domínio customizado no Cloudflare Pages/Workers da conta já autenticada. Não faça login novo.
- Preparar o Search Console: `sitemap.xml` e `robots.txt` já existem; deixe o arquivo de verificação pronto quando José passar o token, mas a propriedade no Google é dele.
- Rodar `node scripts/verificar.mjs` e testes locais. Não use Chrome headless se o ambiente pedir aprovação indisponível.
- Atualizar este harness e o `PROGRESSO.md`.

## Tarefas em ordem

Marque em `PROGRESSO.md`. Critério de pronto = o que está em **Pronto quando**. Se um item depender do José, deixe o rascunho e a instrução curta; não invente o dado.

### 0. Orientação e branch

- Confirmar que a branch é `ceu-natal-lancamento-sem-mapa` e que `mapaAtivo` e `compatAtiva` estão `false`.
- **Pronto quando:** working tree limpa na branch certa; nenhum arquivo de outro projeto no diff.

### 1. Binários no repositório

- Conferir se `assets/fonts/fraunces.woff2`, `manrope.woff2`, `assets/img/og.png`, `icon-180.png`, `icon-192.png` e `icon-512.png` estão no Git. Se faltarem, gerar e commitar na branch.
- **Pronto quando:** os seis arquivos existem no commit da branch e a prévia carrega fonte e `og:image` sem 404.

### 2. Textos legais e contato (espera o José)

- Quando José passar nome/razão social, CNPJ a exibir e e-mail de contato: preencher `[NOME/CNPJ DO RESPONSÁVEL]` em `privacidade.html` e `termos.html`, e `emailContato` em `assets/js/config.js` (o script já substitui `[E-MAIL DE CONTATO]`).
- Incluir o aviso de astrologia (entretenimento e autoconhecimento; não substitui aconselhamento; não promete resultado) no rodapé e na página de compra, quando esta existir.
- Incluir preço total, prazo de entrega e direito de arrependimento de 7 dias nos termos, quando a venda começar.
- **Pronto quando:** não resta marcador `[...]`; o e-mail aparece no site; `node scripts/verificar.mjs` passa. Sem os dados, pare e liste o que falta.

### 3. Lista de espera no ambiente de produção

- Confirmar o binding KV `LISTA` no projeto Pages/Workers e testar uma inscrição na prévia (use um e-mail de teste, não grave a lista em arquivo do repositório).
- Se ainda não houver, pedir ao José para autorizar a criação do namespace e o binding (sem plano pago). Rate limit de `POST /api/lista` no WAF é recomendado; só aplique se a sessão Cloudflare já estiver autenticada e ele tiver ok.
- **Pronto quando:** um POST de teste grava a chave `email:...` no KV e o honeypot / envio rápido continua bloqueado.

### 4. Checkout Mercado Pago (Pix e cartão)

Só comece a integração depois que José disser que a Conta Negócio está aberta e entregar as credenciais de **teste** (Access Token / Public Key de *test*). Produção só com ok dele.

- Criar o fluxo no servidor (Pages Function ou Worker), nunca no front com token secreto.
- Guardar `MP_ACCESS_TOKEN` e afins em Cloudflare Secrets. Expor no front só a chave pública, se a documentação do Checkout Pro / Brick exigir.
- Preferir Checkout Pro ou Preference com Pix e cartão. Não implemente assinatura agora.
- Depois do pagamento aprovado (webhook assinado + consulta à API): liberar o que a versão atual puder entregar. Enquanto o mapa estiver desligado, não ligue a calculadora para “completar” a compra. Se a venda ainda não estiver autorizada, deixe o código atrás de flag (`pagamentoAtivo` ou similar, padrão `false`).
- Não logue payload com dados do pagador além do id da transação.
- **Pronto quando:** em sandbox, uma compra de teste via Pix e outra via cartão aprovam, o webhook confirma, o segredo não aparece no Git e a flag de produção permanece desligada até o ok.

### 5. Domínio, depois do DNS

- José aponta no Registro.br os DNS para `bonnie.ns.cloudflare.com` e `zahir.ns.cloudflare.com`.
- O agente, com a conta Cloudflare já autenticada, liga `ceunatal.com.br` (e `www` redirecionando para o domínio sem www) no projeto. Ativa HTTPS. Confere se a prévia antiga continua no ar.
- **Pronto quando:** `https://ceunatal.com.br` abre o site, o certificado vale e a lista de espera responde em `/api/lista`.

### 6. Search Console (preparação)

- Manter `sitemap.xml` e `robots.txt` com as URLs canônicas `https://ceunatal.com.br/...` (sem `.html`).
- Se José passar o token ou o arquivo de verificação do Google, coloque-o na raiz de `ceu-natal` e faça o deploy. A propriedade e a confirmação no Google são dele.
- **Pronto quando:** o sitemap está acessível no domínio final e o arquivo ou meta de verificação está no ar, se ele tiver pedido.

### 7. Testes antes de divulgar

- `node scripts/verificar.mjs`
- Teste local: `python3 -m http.server 8000 --directory ceu-natal`
- Conferir no celular (pedir ao José se não houver navegador): menu, lista de espera, Céu do dia, páginas de signos, privacidade e termos.
- **Pronto quando:** o script de verificação passa e os buracos conhecidos (contato, DNS, binários) estão resolvidos ou listados em `PROGRESSO.md`.

### 8. Fora de escopo até o José pedir

Redes sociais, anúncios, religar o mapa, Stripe, venda em dólar, transferência do domínio para o CNPJ, merge para `main`.

## Como verificar

| Área | Como conferir |
|---|---|
| Branch e escopo | `git status` e `git branch`; o diff só toca `ceu-natal/` |
| Flags | `assets/js/config.js`: mapa e compatibilidade `false` |
| Verificação estática | `node scripts/verificar.mjs` (na pasta `ceu-natal`) |
| Lista de espera | POST válido grava no KV; honeypot e envio rápido não gravam |
| Pagamento | Só sandbox; webhook verifica assinatura; segredo ausente do Git (`git grep` por `APP_USR-`, `TEST-`, `access_token`) |
| Domínio | HTTPS em `ceunatal.com.br`; `/sitemap.xml` e `/api/lista` respondem |
| Segredos | Nenhuma chave em `config.js`, HTML ou commits |

## Como registrar o progresso

Edite `PROGRESSO.md` no mesmo PR:

- Marque `[x]` só no que estiver realmente pronto, com data (horário de Brasília) e uma linha do que foi feito.
- O que espera o José fica `[ ]` com “espera: …” e a instrução curta.
- Se algo falhar, anote o erro sem colar segredo, token ou dado pessoal.
- Não apague o histórico das linhas já concluídas.

## Modelo de sessão

1. Ler `AGENTS.md`, `PROGRESSO.md` e, se a tarefa for de site, `LEIA-ME-LANCAMENTO.md`.
2. Dizer qual item da lista vai executar e o que ainda depende do José.
3. Implementar o menor passo correto, testar, commitar na branch, atualizar `PROGRESSO.md`.
4. Parar e perguntar quando faltar dado, login, dinheiro ou aprovação de merge.
