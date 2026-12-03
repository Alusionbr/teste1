// Verificação rápida do site estático (na pasta ceu-natal): node scripts/verificar.mjs
// - links e recursos internos (href/src) que apontam para arquivos inexistentes
// - âncoras #id inexistentes na mesma página
// - textos de fase de testes e scripts proibidos nas páginas públicas
// - noindex / canonical nas páginas públicas
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PRIVADAS = new Set(['mapa.html', 'compatibilidade-mapa.html', '404.html']);
const PROIBIDOS = [/durante os testes/i, /\bpiloto\b/i, /grátis durante/i, /\btestes\b/i, /telegram/i, /\/api\/acesso/, /acesso\.js/];

function htmls(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (['scripts', 'functions', 'node_modules', 'assets'].includes(n)) return [];
    return statSync(p).isDirectory() ? htmls(p) : n.endsWith('.html') ? [p] : [];
  });
}

let erros = 0;
const falha = (m) => { erros++; console.log('✗ ' + m); };

for (const arq of htmls(RAIZ)) {
  const rel = relative(RAIZ, arq);
  const html = readFileSync(arq, 'utf8');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const url = rel === '404.html' ? m[1].replace(/^\//, '') || 'index.html' : m[1];
    if (/^(https?:|mailto:|data:|tel:)/.test(url)) continue;
    if (url.startsWith('/')) { falha(`${rel}: caminho absoluto ${url}`); continue; }
    const [caminho, ancora] = url.split('#');
    if (!caminho) { if (ancora && !ids.has(ancora)) falha(`${rel}: âncora #${ancora} inexistente`); continue; }
    const destino = resolve(dirname(arq), caminho.split('?')[0]);
    const alvo = existsSync(destino) && statSync(destino).isDirectory() ? join(destino, 'index.html') : destino;
    if (!existsSync(alvo)) { falha(`${rel}: ${url} não existe`); continue; }
    if (ancora && alvo.endsWith('.html')) {
      const outro = readFileSync(alvo, 'utf8');
      if (!new RegExp(`\\sid="${ancora}"`).test(outro)) falha(`${rel}: ${url} aponta para âncora inexistente`);
    }
  }
  // data-scripts do carregador
  for (const m of html.matchAll(/data-scripts="([^"]+)"/g)) {
    for (const s of m[1].split(/\s+/)) if (!existsSync(join(RAIZ, 'assets/js', s))) falha(`${rel}: data-scripts ${s} não existe`);
  }
  if (PRIVADAS.has(rel)) continue;
  const visivel = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const re of PROIBIDOS) if (re.test(visivel)) falha(`${rel}: contém ${re}`);
  if (/noindex/.test(html)) falha(`${rel}: tem noindex`);
  if (!/<link rel="canonical" href="https:\/\/ceunatal\.com\.br\//.test(html)) falha(`${rel}: sem canonical`);
  if (!/<meta name="description"/.test(html)) falha(`${rel}: sem description`);
  for (const s of html.matchAll(/<script src="[^"]+"(?![^>]*defer)[^>]*>/g)) falha(`${rel}: script sem defer: ${s[0]}`);
}

// títulos e descriptions únicos
const vistos = new Map();
for (const arq of htmls(RAIZ)) {
  const html = readFileSync(arq, 'utf8');
  for (const re of [/<title>([^<]+)<\/title>/, /<meta name="description" content="([^"]+)"/]) {
    const v = (html.match(re) || [])[1];
    if (!v) continue;
    if (vistos.has(v)) falha(`duplicado em ${relative(RAIZ, arq)} e ${vistos.get(v)}: ${v.slice(0, 60)}`);
    vistos.set(v, relative(RAIZ, arq));
  }
}

console.log(erros ? `\n${erros} problema(s).` : 'Tudo certo: links internos, textos e metadados conferidos.');
process.exit(erros ? 1 : 0);
