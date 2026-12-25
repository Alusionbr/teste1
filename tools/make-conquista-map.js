/*
 * make-conquista-map.js — gera jogos/mapa-conquista.js, o tabuleiro do jogo Conquista.
 *
 * Fonte: países da Natural Earth 1:110m (domínio público), pelo pacote "world-atlas".
 * O script junta os países em 48 territórios, corta os países grandes, amplia a Europa
 * (senão não cabe peça em cima dela), triangula e grava tudo já pronto para desenhar.
 *
 * Ferramenta só de desenvolvimento: o jogo não depende dela. Como usar:
 *   mkdir /tmp/mapa && cd /tmp/mapa
 *   npm i world-atlas topojson-client polygon-clipping earcut@2
 *   NODE_PATH=/tmp/mapa/node_modules node <repo>/tools/make-conquista-map.js
 */
"use strict";
const fs = require("fs"), path = require("path");
const topo = require("topojson-client"), pc = require("polygon-clipping"), earcut = require("earcut");
const mundo = require("world-atlas/countries-110m.json");

const caixa = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const TUDO = caixa(-181, -91, 200, 91);
// Cada território: [id, nome, continente, [[países, recorte opcional em lon/lat], ...]]
const T = [
  ["alasca", "Alasca", "an", [["840", caixa(-181, 50, -129, 80)]]],
  ["canada-o", "Canadá Ocidental", "an", [["124", caixa(-150, 40, -95, 85)]]],
  ["canada-l", "Canadá Oriental", "an", [["124", caixa(-95, 40, -50, 85)]]],
  ["groenlandia", "Groenlândia", "an", [["304"]]],
  ["eua-o", "Oeste Americano", "an", [["840", caixa(-128, 24, -98, 50)]]],
  ["eua-l", "Leste Americano", "an", [["840", caixa(-98, 24, -60, 50)]]],
  ["mexico", "México", "an", [["484"]]],
  ["caribe", "América Central e Caribe", "an", [["320 084 340 222 558 188 591 192 388 332 214 044 630"]]],
  ["gra-colombia", "Norte Sul-Americano", "as", [["170 862 218 328 740 250", caixa(-95, -10, -45, 15)]]],
  ["andes", "Andes", "as", [["604 068"]]],
  ["amazonia", "Amazônia", "as", [["076", caixa(-80, -12, -47, 10)]]],
  ["nordeste", "Nordeste", "as", [["076", caixa(-47, -15, -30, 10)]]],
  ["centro-sul", "Centro-Sul do Brasil", "as", [["076", [[[-80, -40], [-30, -40], [-30, -15], [-47, -15], [-47, -12], [-80, -12], [-80, -40]]]]]],
  ["cone-sul", "Cone Sul", "as", [["032 152 858 600"]]],
  ["islandia", "Islândia", "eu", [["352"]]],
  ["britania", "Ilhas Britânicas", "eu", [["826 372"]]],
  ["escandinavia", "Escandinávia", "eu", [["578 752 246 208", caixa(0, 50, 35, 72)]]],
  ["iberia", "Península Ibérica", "eu", [["724 620"]]],
  ["franca", "França e Países Baixos", "eu", [["250 056 528 442 756", caixa(-10, 40, 12, 60)]]],
  ["europa-c", "Europa Central", "eu", [["276 616 203 040 348 703"]]],
  ["mediterraneo", "Itália e Bálcãs", "eu", [["380 300 008 807 688 070 191 705 499 100", TUDO], [null, "Kosovo"]]],
  ["europa-l", "Leste Europeu", "eu", [["804 112 498 642 440 428 233"], ["643", caixa(32, 44, 36.62, 46.4)]]],
  ["russia", "Rússia Europeia", "eu", [["643", [[[19, 53], [30, 80], [50, 80], [50, 40], [36.62, 40], [36.62, 50], [19, 53]]]]]],
  ["magreb", "Magreb", "af", [["504 012 788 732"]]],
  ["egito", "Egito e Líbia", "af", [["818 434"]]],
  ["africa-o", "África Ocidental", "af", [["478 686 270 624 324 694 430 384 466 854 288 768 204 562 566"]]],
  ["africa-l", "Chifre e África Oriental", "af", [["729 728 231 232 262 706 404 800 834 646 108"], [null, "Somaliland"]]],
  ["congo", "Congo", "af", [["120 140 148 266 178 180 226"]]],
  ["africa-s", "África do Sul", "af", [["710 516 072 716 508 894 454 024 426 748"]]],
  ["madagascar", "Madagascar", "af", [["450"]]],
  ["turquia", "Turquia e Cáucaso", "ai", [["792 268 051 031 196"], [null, "N. Cyprus"]]],
  ["oriente-m", "Oriente Médio", "ai", [["760 422 376 275 400 368 682 887 512 784 634 414"]]],
  ["persia", "Pérsia e Indo", "ai", [["364 004 586"]]],
  ["asia-c", "Ásia Central", "ai", [["398 860 795 417 762"]]],
  ["india", "Índia", "ai", [["356 524 064 050 144"]]],
  ["sudeste", "Sudeste Asiático", "ai", [["104 764 418 116 704"], ["458", caixa(99, 0, 105, 8)]]],
  ["planalto", "Planalto Asiático", "ai", [["156", caixa(70, 15, 102, 55)]]],
  ["asia-l", "Ásia Oriental", "ai", [["156", caixa(102, 15, 136, 55)], ["158"]]],
  ["mongolia", "Mongólia", "ai", [["496"]]],
  ["japao", "Japão e Coreia", "ai", [["392 410 408"]]],
  ["urais", "Urais", "ai", [["643", caixa(50, 40, 78, 80)]]],
  ["siberia", "Sibéria", "ai", [["643", caixa(78, 40, 112, 82)]]],
  ["extremo-o", "Extremo Oriente", "ai", [["643", caixa(112, 40, 200, 82)]]],
  ["indonesia", "Indonésia e Filipinas", "oc", [["360 626 096 608", caixa(90, -15, 131, 22)], ["458", caixa(108, 0, 122, 8)]]],
  ["nova-guine", "Nova Guiné", "oc", [["598"], ["360", caixa(131, -15, 142, 5)]]],
  ["australia-o", "Austrália Ocidental", "oc", [["036", caixa(110, -45, 134, -8)]]],
  ["australia-l", "Austrália Oriental", "oc", [["036", caixa(134, -45, 156, -8)]]],
  ["nova-zelandia", "Nova Zelândia", "oc", [["554"]]],
];
// Rotas marítimas: vizinhos que não encostam por terra.
const MAR = `alasca extremo-o|groenlandia canada-l|groenlandia islandia|islandia britania|islandia escandinavia|britania franca|britania escandinavia
caribe eua-l|caribe gra-colombia|nordeste africa-o|iberia magreb|mediterraneo egito|mediterraneo turquia|mediterraneo magreb|egito turquia
madagascar africa-s|madagascar africa-l|oriente-m africa-l|japao extremo-o|japao asia-l|sudeste indonesia|indonesia nova-guine|india indonesia
nova-guine australia-l|indonesia australia-o|nova-zelandia australia-l|escandinavia europa-c`.split(/[|\n]/).map(s => s.split(" "));

/* Projeção: retangular com os polos estreitados + lente de aumento sobre a Europa. */
function projetar([lon, lat]) {
  let x = lon * (1 - 0.0000235 * lat * lat) / 18, y = -lat * (lat > 0 ? 1.04 - 0.0022 * lat : 1) / 14.5;
  const lente = (cx, cy, s, f) => { const dx = x - cx, dy = y - cy, k = f * Math.exp(-(dx * dx + dy * dy) / (s * s)); x += dx * k; y += dy * k; };
  lente(0.85, -3.25, 2.1, 0.62);
  lente(-4.6, -0.95, 1.3, 0.35);
  return [x, y];
}
const paises = topo.feature(mundo, mundo.objects.countries).features;
function multi(f) {
  let g = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  if (f.id === "643") g = g.map(p => p.map(a => a.some(q => q[0] < -160) ? a.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : a));
  return g;
}
function geometria([ids, corte]) {
  const fs_ = ids === null ? paises.filter(p => p.properties.name === corte) : ids.split(" ").flatMap(id => paises.filter(p => p.id === id));
  if (!fs_.length) throw Error("sem país: " + ids + " " + corte);
  const g = pc.union(...fs_.map(multi));
  return ids !== null && corte ? pc.intersection(g, [corte]) : g;
}
const area = a => { let s = 0; for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += a[j][0] * a[i][1] - a[i][0] * a[j][1]; return s / 2; };
const dentro = (p, a) => { let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > p[1]) !== (a[j][1] > p[1]) && p[0] < (a[j][0] - a[i][0]) * (p[1] - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d; return d; };
const distBorda = (p, a) => { let m = 1e9; for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const [x1, y1] = a[j], [x2, y2] = a[i], dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy)); } return m; };
const R = n => Math.round(n * 1000);

const saida = [], vert = new Map();
for (const [id, nome, cont, partes] of T) {
  const g = pc.union(...partes.map(geometria));
  let polys = g.map(p => p.map(a => a.slice(0, -1).map(projetar))).filter(p => Math.abs(area(p[0])) > 0.006);
  polys.sort((a, b) => Math.abs(area(b[0])) - Math.abs(area(a[0])));
  // Ponto mais "dentro" do maior pedaço: é onde a tropa fica.
  const a0 = polys[0][0], xs = a0.map(p => p[0]), ys = a0.map(p => p[1]);
  let melhor = [0, 0, -1];
  for (let i = 1; i < 60; i++) for (let j = 1; j < 60; j++) {
    const p = [Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 60, Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * j / 60];
    if (dentro(p, a0)) { const d = distBorda(p, a0); if (d > melhor[2]) melhor = [...p, d]; }
  }
  const pecas = polys.map(p => {
    const aneis = p.map((a, k) => (area(a) > 0) === (k === 0) ? a : a.slice().reverse());
    const buracos = []; let n = 0; aneis.forEach((a, k) => { if (k) buracos.push(n); n += a.length; });
    const plano = aneis.flat();
    for (const q of plano) { const k = R(q[0]) + "," + R(q[1]); if (!vert.has(k)) vert.set(k, new Set()); vert.get(k).add(id); }
    return { a: aneis.map(a => a.flatMap(q => [R(q[0]), R(q[1])])), t: earcut(plano.flat(), buracos.length ? buracos : null) };
  });
  saida.push({ id, nome, cont, x: R(melhor[0]), y: R(melhor[1]), r: R(melhor[2]), viz: [], pecas });
}
// Vizinhos por terra: dividem dois ou mais vértices de fronteira.
const pares = new Map();
for (const s of vert.values()) { const l = [...s]; for (const a of l) for (const b of l) if (a < b) pares.set(a + " " + b, (pares.get(a + " " + b) || 0) + 1); }
const por = Object.fromEntries(saida.map(t => [t.id, t]));
const ligar = (a, b) => { if (!por[a] || !por[b]) throw Error("rota " + a + " " + b); if (!por[a].viz.includes(b)) { por[a].viz.push(b); por[b].viz.push(a); } };
for (const [k, n] of pares) if (n >= 2) ligar(...k.split(" "));
// Fronteiras retas: cada lado tem os seus vértices, então a conta acima não as enxerga.
ligar("canada-o", "eua-o"); ligar("amazonia", "nordeste");
MAR.forEach(([a, b]) => ligar(a, b));
saida.forEach(t => t.viz.sort());

const destino = process.argv[2] || path.join(__dirname, "..", "jogos", "mapa-conquista.js");
fs.writeFileSync(destino, `"use strict";
/*
 * GERADO por tools/make-conquista-map.js — não editar à mão.
 * Contornos: Natural Earth 1:110m (domínio público). Coordenadas em milésimos de
 * unidade do tabuleiro: x para o leste, y para o sul.
 *   a: anéis [x,y,x,y…] (o primeiro é o contorno)   t: triângulos (índices)
 *   x,y: onde a tropa fica   r: folga até a fronteira   viz: vizinhos   mar: rotas marítimas
 */
const MAPA_CONQUISTA={mar:${JSON.stringify(MAR)},territorios:[
${saida.map(t => JSON.stringify(t)).join(",\n")}
]};
if(typeof module!=="undefined")module.exports=MAPA_CONQUISTA;
`);
console.log(saida.length, "territórios,", fs.statSync(destino).size, "bytes");
for (const t of saida) console.log(t.id.padEnd(14), "folga", (t.r / 1000).toFixed(2), "viz:", t.viz.join(" "));
