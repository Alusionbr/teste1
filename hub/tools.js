"use strict";
/*
 * Lista das ferramentas do laboratório.
 * Para publicar uma ferramenta nova, acrescente um objeto aqui.
 *   name    nome curto que aparece no card
 *   tagline uma linha dizendo para que serve
 *   href    caminho relativo da pasta da ferramenta
 *   tags    palavras-chave exibidas como etiquetas
 *   status  "ativo" | "rascunho"
 */
const HUB_TOOLS = [
  {
    name: "Reino Pixel — Vale de Arvandor",
    tagline: "RPG 2D com mapa medieval explorável, missão dos cristais, personagens e editor de terreno.",
    href: "./reino-pixel/",
    tags: ["jogo", "RPG", "pixel art", "editor de mapa", "celular"],
    status: "ativo"
  },
  {
    name: "Neo Blocks",
    tagline: "Arcade futurista de blocos neon com 8 modos jogáveis, controles por toque, pontuação e recordes locais.",
    href: "./neo-blocks/",
    tags: ["jogo", "arcade", "neon", "celular"],
    status: "ativo"
  },
  {
    name: "Estante",
    tagline: "Letras e cifras no palco: busca em várias fontes, repertório offline, rolagem automática, sincronia e transposição.",
    href: "./estante/",
    tags: ["música", "palco", "offline", "instalável"],
    status: "ativo"
  },
  {
    name: "Karaokê em Casa",
    tagline: "Playlists de karaokê para a família com playback do YouTube, Spotify ou do aparelho, letra no estilo karaokê e controle pelo celular.",
    href: "./karaoke/",
    tags: ["música", "karaokê", "família", "instalável"],
    status: "ativo"
  },
  {
    name: "Quintal do Tesouro",
    tagline: "Aventura 2D com a raposa: cave, pule, use dinamite e ache tesouros. Teclado, controle ou toque, com progresso salvo no aparelho.",
    href: "./quintal-do-tesouro/",
    tags: ["jogo", "aventura", "2D", "celular"],
    status: "ativo"
  },
  {
    name: "Xadrez 3D",
    tagline: "Partida de xadrez em tabuleiro 3D contra a máquina, com câmera giratória. Precisa de internet para carregar.",
    href: "./xadrez3d/",
    tags: ["jogo", "xadrez", "3D"],
    status: "ativo"
  },
  {
    name: "Mapa do Parque",
    tagline: "Beto Carrero World com GPS em tempo real, rota a pé, filas, roteiro do dia e grupo sincronizado para não se perder.",
    href: "./parque/",
    tags: ["mapa", "GPS", "grupo", "offline", "instalável"],
    status: "ativo"
  },
  {
    name: "Controle360 Multi",
    tagline: "Estoque, ficha técnica, custo médio, produção, vendas com CMV, pedidos, tarefas e consignado para vários negócios.",
    href: "./controle360/",
    tags: ["gestão", "estoque", "CMV", "offline"],
    status: "ativo"
  },
  {
    name: "Céu Natal",
    tagline: "Calcule seu mapa astral e veja a compatibilidade com cálculos feitos no navegador.",
    href: "./ceu-natal/",
    tags: ["astrologia", "mapa astral", "compatibilidade", "local"],
    status: "ativo"
  },
  {
    name: "File360",
    tagline: "Converta imagens e mídia, organize PDFs e compacte arquivos sem enviar nada para um servidor.",
    href: "./file360/",
    tags: ["arquivos", "conversão", "privacidade", "local"],
    status: "ativo"
  },
  {
    name: "Maquete 3D da casa",
    tagline: "Gire a maquete da casa e compare a hidro nos fundos com a opção no segundo andar.",
    href: "./maquete-3d/",
    tags: ["3D", "planta", "hidromassagem"],
    status: "ativo"
  }
];

function toolCard(tool) {
  const card = document.createElement("a");
  card.className = "card" + (tool.status === "rascunho" ? " draft" : "");
  card.href = tool.href;
  const title = document.createElement("h2");
  title.textContent = tool.name;
  card.appendChild(title);
  const tagline = document.createElement("p");
  tagline.textContent = tool.tagline;
  card.appendChild(tagline);
  if (tool.tags && tool.tags.length) {
    const tags = document.createElement("div");
    tags.className = "tags";
    tool.tags.forEach(t => {
      const tag = document.createElement("span");
      tag.textContent = t;
      tags.appendChild(tag);
    });
    card.appendChild(tags);
  }
  const open = document.createElement("span");
  open.className = "open";
  open.textContent = tool.status === "rascunho" ? "Em construção" : "Abrir";
  card.appendChild(open);
  return card;
}
function renderTools() {
  const grid = document.getElementById("tools");
  if (!grid) return;
  grid.textContent = "";
  HUB_TOOLS.forEach(tool => grid.appendChild(toolCard(tool)));
  const slot = document.createElement("div");
  slot.className = "card placeholder";
  slot.innerHTML = "<h2>Próxima ferramenta</h2><p>Crie uma pasta na raiz do repositório e acrescente uma linha em <code>hub/tools.js</code>.</p>";
  grid.appendChild(slot);
}
renderTools();
