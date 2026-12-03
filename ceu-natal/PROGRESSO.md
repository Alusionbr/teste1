# Céu Natal — Progresso

Checklist para o agente e para o José. Atualize neste arquivo; o leitor não marca daqui. Datas no horário de Brasília. Não coloque CPF, data de nascimento, senhas ou tokens.

Guia de negócio: [Céu Natal – Guia para vender dentro da lei (dez/2026)](https://docs.google.com/document/d/1nYCdA4gVMzgxHGWBJfPMLGEW0yxXIvZiUBZH9Jh3Yi0/edit?usp=drivesdk)

## Já feito (até 3/12/2026)

- [x] Site provisório no ar, sem o mapa — prévia https://ceu-natal.josephalusion.workers.dev
- [x] Home, Céu do dia, 12 signos e lista de espera no código da branch `ceu-natal-lancamento-sem-mapa`
- [x] Entrega do mapa redesenhada no código, com a flag desligada
- [x] `privacidade.html` e `termos.html` reescritos, ainda com marcadores de responsável e e-mail
- [x] Guia de negócio no Drive (MEI, pagamentos, exterior, domínio)
- [x] Este harness (`AGENTS.md`, `CLAUDE.md`, `PROGRESSO.md`)

## Espera o José

- [ ] Incluir “Astrólogo(a) independente” (CNAE 9609-2/99) no MEI e baixar o CCMEI — Portal do Empreendedor, conta gov.br
- [ ] Abrir Conta Negócio no Mercado Pago com o CNPJ do MEI e, quando quiser a integração, entregar as chaves de teste (não colar aqui)
- [ ] Cadastrar-se no Emissor Nacional de NFS-e
- [ ] Apontar o DNS de ceunatal.com.br no Registro.br para `bonnie.ns.cloudflare.com` e `zahir.ns.cloudflare.com`
- [ ] Passar o nome ou razão social, o CNPJ a exibir no site e o e-mail de contato (para privacidade, termos e `CONFIG.emailContato`)
- [ ] Conferir a prévia no celular
- [ ] Ok para merge do PR, quando a revisão terminar

## O agente pode seguir

- [ ] Conferir e, se faltar, commitar os 6 binários (WOFF2 e ícones/og)
- [ ] Preencher textos legais assim que o contato chegar
- [ ] Confirmar KV `LISTA` e um envio de teste da lista de espera
- [ ] Integrar Mercado Pago (sandbox, Pix e cartão) quando as chaves de teste chegarem; manter flag de produção desligada
- [ ] Ligar o domínio no Cloudflare depois do DNS
- [ ] Preparar verificação do Search Console (sitemap já existe; arquivo de verificação só com o token do José)
- [ ] Rodar `node scripts/verificar.mjs` e anotar o resultado

## Fora de escopo até pedido

- [ ] Religar o mapa
- [ ] Stripe, assinatura e venda em dólar
- [ ] Redes sociais e divulgação
