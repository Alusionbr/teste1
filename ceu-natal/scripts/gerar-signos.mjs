// Gera signos/index.html e signos/<slug>.html a partir de scripts/signos-dados.mjs.
// Uso (na pasta ceu-natal): node scripts/gerar-signos.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIGNOS } from './signos-dados.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ceunatal.com.br';
const PUBLICADO = '2026-12-03';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');

function cabeca({ titulo, descricao, url, ogTitulo, ld }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${esc(titulo)}</title>
  <meta name="description" content="${esc(descricao)}">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#0d1030">
  <meta property="og:type" content="article">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Céu Natal">
  <meta property="og:title" content="${esc(ogTitulo)}">
  <meta property="og:description" content="${esc(descricao)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/assets/img/og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../assets/img/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../assets/img/icon-180.png">
  <link rel="manifest" href="../manifest.webmanifest">
  <link rel="stylesheet" href="../assets/css/style.css">
  <!-- Ponto de inserção de analytics: desativado no lançamento (ver LEIA-ME-LANCAMENTO.md). -->
  <script type="application/ld+json">
${jsonLd(ld)}
  </script>
</head>
<body>
  <a class="pular" href="#conteudo">Pular para o conteúdo</a>
  <div class="estrelas" aria-hidden="true"></div>

  <header class="cabecalho">
    <a href="../index.html" class="logo"><span class="logo-icone" aria-hidden="true">✦</span> Céu Natal</a>
    <nav aria-label="Principal">
      <a href="../ceu-do-dia.html">Céu do dia</a>
      <a href="index.html" aria-current="page">Signos</a>
      <a href="../compatibilidade.html">Compatibilidade</a>
      <a href="#lista" class="nav-destaque">Lista de espera</a>
    </nav>
  </header>
`;
}

function rodape() {
  return `
  <footer class="rodape">
    <p><strong>Céu Natal</strong> · Astrologia para autoconhecimento</p>
    <p><a href="../index.html">Início</a> · <a href="../ceu-do-dia.html">Céu do dia</a> · <a href="index.html">Signos</a> · <a href="../privacidade.html">Privacidade</a> · <a href="../termos.html">Termos de uso</a></p>
    <p class="nota">Conteúdo de entretenimento e autoconhecimento. Não substitui orientação médica, psicológica, jurídica ou financeira.</p>
    <p class="nota">© <span data-ano></span> Céu Natal.</p>
  </footer>

  <script src="../assets/js/config.js" defer></script>
  <script src="../assets/js/site.js" defer></script>
  <script src="../assets/js/lista-espera.js" defer></script>
</body>
</html>
`;
}

function grade(atual) {
  return `<ul class="grade-signos">
${SIGNOS.map((s) => `        <li><a href="${s.slug}.html"${s.slug === atual ? ' aria-current="page"' : ''}><b><span aria-hidden="true">${s.simbolo}</span> ${s.nome}</b><span>${s.curtas}</span></a></li>`).join('\n')}
      </ul>`;
}

function listaEspera(origem, slug, titulo, texto) {
  return `    <section class="cartao lista-espera" id="lista" aria-labelledby="t-lista">
      <p class="sobretitulo centro">Lista de espera</p>
      <h2 id="t-lista">${titulo}</h2>
      <p>${texto}</p>
      <div data-lista-espera data-origem="${origem}"${slug ? ` data-signo="${slug}"` : ''}><noscript><p class="nota">Ative o JavaScript para entrar na lista de espera.</p></noscript></div>
    </section>`;
}

function paginaSigno(s, i) {
  const url = `${SITE}/signos/${s.slug}`;
  const ant = SIGNOS[(i + 11) % 12];
  const prox = SIGNOS[(i + 1) % 12];
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: `Signo de ${s.nome}: traços, amor, trabalho e desafios`,
        description: s.descricao,
        inLanguage: 'pt-BR',
        datePublished: PUBLICADO,
        dateModified: PUBLICADO,
        mainEntityOfPage: url,
        image: `${SITE}/assets/img/og.png`,
        author: { '@type': 'Organization', name: 'Céu Natal', url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: 'Céu Natal', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/assets/img/icon-512.png` } }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Signos', item: `${SITE}/signos/` },
          { '@type': 'ListItem', position: 3, name: s.nome, item: url }
        ]
      }
    ]
  };
  return cabeca({
    titulo: `${s.nome} (${s.curtas}): traços, amor e trabalho | Céu Natal`,
    descricao: s.descricao,
    url,
    ogTitulo: `Signo de ${s.nome} | Céu Natal`,
    ld
  }) + `
  <main id="conteudo">
    <nav class="migalhas" aria-label="Você está em"><ol><li><a href="../index.html">Início</a></li><li><a href="index.html">Signos</a></li><li aria-current="page">${s.nome}</li></ol></nav>

    <article class="cartao conteudo artigo estreito">
      <p class="sobretitulo"><span aria-hidden="true">${s.simbolo}</span> Signo solar · ${s.datas}</p>
      <h1>${s.nome}</h1>
      <p>${s.intro}</p>
      <dl class="ficha">
        <div><dt>Datas</dt><dd>${s.datas}</dd></div>
        <div><dt>Elemento</dt><dd>${s.elemento}</dd></div>
        <div><dt>Modalidade</dt><dd>${s.modalidade}</dd></div>
        <div><dt>Regente</dt><dd>${s.regente}</dd></div>
      </dl>
      <p class="nota">As datas são aproximadas: a entrada do Sol em cada signo pode variar um dia conforme o ano e o horário do nascimento.</p>

      <h2>Traços de ${s.nome}</h2>
      <p>${s.tracos}</p>

      <h2>${s.nome} no amor</h2>
      <p>${s.amor}</p>

      <h2>${s.nome} no trabalho</h2>
      <p>${s.trabalho}</p>

      <h2>Sombra e desafio</h2>
      <p>${s.sombra}</p>

      <h2>Por que o seu Sol não basta</h2>
      <p>${s.solNaoBasta}</p>
      <p>O Sol mostra a essência; a <strong>Lua</strong> fala das emoções e do que traz segurança; o <strong>Ascendente</strong> descreve o jeito de chegar e encarar o novo. Os três juntos contam uma história bem mais parecida com você.</p>

      <div class="vizinhos">
        <a href="${ant.slug}.html">← ${ant.nome}</a>
        <a href="${prox.slug}.html">${prox.nome} →</a>
      </div>
    </article>

${listaEspera('signo-' + s.slug, s.slug, 'Descubra sua Lua e seu Ascendente', `O mapa completo do Céu Natal vai mostrar como o seu Sol em ${s.nome} conversa com o resto do seu céu. Entre na lista e receba o aviso do lançamento.`)}

    <section class="cartao conteudo">
      <h2>Outros signos</h2>
      ${grade(s.slug)}
    </section>
  </main>
` + rodape();
}

function indice() {
  const url = `${SITE}/signos/`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', name: 'Os 12 signos do zodíaco', url, inLanguage: 'pt-BR',
        hasPart: SIGNOS.map((s) => ({ '@type': 'Article', headline: `Signo de ${s.nome}`, url: `${SITE}/signos/${s.slug}` }))
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Signos', item: url }
        ]
      }
    ]
  };
  const porElemento = ['Fogo', 'Terra', 'Ar', 'Água'].map((el) =>
    `<div class="bloco"><h3>${el}</h3><p>${SIGNOS.filter((s) => s.elemento === el).map((s) => `<a href="${s.slug}.html">${s.nome}</a>`).join(', ')}</p></div>`).join('\n        ');
  return cabeca({
    titulo: 'Os 12 signos do zodíaco: datas, elementos e características | Céu Natal',
    descricao: 'Conheça os 12 signos do zodíaco: datas, elemento, modalidade, regente, amor, trabalho e desafios de cada um, e por que Lua e Ascendente completam a leitura.',
    url,
    ogTitulo: 'Os 12 signos do zodíaco | Céu Natal',
    ld
  }).replace('<meta property="og:type" content="article">', '<meta property="og:type" content="website">') + `
  <main id="conteudo">
    <nav class="migalhas" aria-label="Você está em"><ol><li><a href="../index.html">Início</a></li><li aria-current="page">Signos</li></ol></nav>

    <section class="hero hero-curto">
      <p class="sobretitulo">Os 12 signos</p>
      <h1>Qual é o seu <em>signo solar?</em></h1>
      <p class="lead">O signo solar é definido pelo lugar do Sol no dia em que você nasceu. Escolha o seu para ler sobre traços, amor, trabalho e desafios.</p>
    </section>

    <section class="cartao conteudo">
      ${grade('')}
      <p class="nota">Datas aproximadas: a entrada do Sol em cada signo pode variar um dia conforme o ano. Se você nasceu perto da troca, o mapa completo tira a dúvida.</p>
    </section>

    <section class="cartao conteudo">
      <h2>Os quatro elementos</h2>
      <p>Cada signo pertence a um elemento, que descreve o seu “temperamento” básico: o fogo age, a terra concretiza, o ar pensa e conecta, a água sente.</p>
      <div class="grade-3">
        ${porElemento}
      </div>
      <h2>As três modalidades</h2>
      <p>Os signos <strong>cardinais</strong> (Áries, Câncer, Libra e Capricórnio) iniciam; os <strong>fixos</strong> (Touro, Leão, Escorpião e Aquário) sustentam; os <strong>mutáveis</strong> (Gêmeos, Virgem, Sagitário e Peixes) adaptam e fazem a transição.</p>
      <h2>Seu signo sozinho não conta a história</h2>
      <p>O signo solar é só um dos pontos do mapa. A Lua mostra o mundo emocional e o Ascendente, o jeito de chegar. É por isso que duas pessoas do mesmo signo podem ser tão diferentes.</p>
    </section>

${listaEspera('signos', '', 'Avise-me quando o mapa completo sair', 'Sol, Lua, Ascendente e planetas, explicados com clareza. Entre na lista de espera e receba o aviso do lançamento.')}
  </main>
` + rodape();
}

mkdirSync(join(RAIZ, 'signos'), { recursive: true });
writeFileSync(join(RAIZ, 'signos', 'index.html'), indice());
SIGNOS.forEach((s, i) => writeFileSync(join(RAIZ, 'signos', `${s.slug}.html`), paginaSigno(s, i)));
console.log(`Gerados: signos/index.html + ${SIGNOS.length} páginas.`);
