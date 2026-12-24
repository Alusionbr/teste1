import { isToolActionSuggested, TOOL_ACTIONS, type ToolAction } from "./tool-actions.ts";

const STOP_WORDS = new Set(["a", "o", "as", "os", "um", "uma", "de", "do", "da", "dos", "das", "em", "no", "na", "para", "pra", "pro", "por", "com", "e", "meu", "minha", "quero", "como"]);
const CATEGORY_WORDS: Record<ToolAction["category"], string> = {
  image: "imagem foto figura print",
  pdf: "pdf documento",
  media: "video audio som musica",
  archive: "arquivo zip pacote",
};

export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9:]+/g, " ").trim();
}

function wordScore(token: string, text: string): number {
  let best = 0;
  for (const word of text.split(" ")) {
    if (word === token) return 3;
    // Prefixo nos dois sentidos cobre plural e flexão: "videos", "junta".
    if (token.length >= 3 && (word.startsWith(token) || (word.length >= 4 && token.startsWith(word)))) best = 2;
  }
  return best;
}

/** Ações que atendem a uma frase como "foto menor" ou "tirar som do vídeo". */
export function searchActions(query: string, files: readonly Pick<File, "name" | "type">[] = [], limit = 6): ToolAction[] {
  const words = normalizeText(query).split(" ").filter(Boolean);
  const meaningful = words.filter((word) => !STOP_WORDS.has(word));
  const tokens = meaningful.length ? meaningful : words;
  if (!tokens.length) return [];
  return TOOL_ACTIONS
    .filter((action) => !files.length || isToolActionSuggested(action, files))
    .map((action, order) => {
      const name = normalizeText(action.name);
      const synonyms = normalizeText(action.synonyms.join(" "));
      const context = `${CATEGORY_WORDS[action.category]} ${normalizeText(`${action.inputTypes.join(" ")} ${action.initialConfig.format ?? ""}`)}`;
      let score = 0;
      let matched = 0;
      for (const token of tokens) {
        const points = Math.max(wordScore(token, name) * 3, wordScore(token, synonyms) * 2, wordScore(token, context));
        if (points) matched += 1;
        score += points;
      }
      const phrase = action.synonyms.some((synonym) => normalizeText(synonym).includes(tokens.join(" "))) ? 4 : 0;
      return { action, order, score: score + phrase, coverage: matched / tokens.length };
    })
    .filter(({ coverage }) => coverage > 0.5 || (tokens.length === 2 && coverage === 0.5))
    .sort((a, b) => b.coverage - a.coverage || b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(({ action }) => action);
}
