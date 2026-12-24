import { categoryOf } from "../lib/files.ts";
import type { FileCategory } from "@/src/types";

export type ToolId = Exclude<FileCategory, "unknown">;
type FileLike = Pick<File, "name" | "type">;

/** Diz se a ferramenta consegue trabalhar com TODOS os arquivos escolhidos. */
export function toolAccepts(tool: ToolId, files: readonly FileLike[]): boolean {
  const categories = files.map(categoryOf);
  if (tool === "archive") return true;
  if (tool === "image") return categories.every((category) => category === "image");
  if (tool === "pdf") return categories.every((category) => category === "pdf" || category === "image");
  return files.length === 1 && categories[0] === "media";
}

/**
 * Escolhe a ferramenta pelo conteúdo. Respeita a que a pessoa abriu quando ela
 * serve; quando não serve, troca e explica o motivo em vez de falhar depois.
 */
export function routeFiles(files: readonly FileLike[], current: ToolId, explicit: boolean): { tool: ToolId; notice?: string } {
  if (!files.length || (explicit && toolAccepts(current, files))) return { tool: current };
  const fitting = (["image", "pdf", "media"] as const).find((tool) => toolAccepts(tool, files));
  if (fitting) return { tool: fitting };
  const categories = new Set(files.map(categoryOf));
  if (files.length === 1 && categories.has("archive")) return { tool: "archive" };
  if (categories.has("unknown")) {
    const unknown = files.filter((file) => categoryOf(file) === "unknown").map((file) => file.name);
    return { tool: "archive", notice: `Ainda não há conversão para ${unknown.slice(0, 2).map((name) => `“${name}”`).join(" e ")}${unknown.length > 2 ? ` e mais ${unknown.length - 2}` : ""}. Você pode compactar em ZIP.` };
  }
  if (categories.size === 1 && categories.has("media")) {
    return { tool: "archive", notice: "Vídeo e áudio são processados um por vez. Com vários juntos, dá para criar um ZIP; para converter, selecione só um." };
  }
  return { tool: "archive", notice: "São tipos diferentes de arquivo. Juntos, eles podem virar um ZIP; para converter, selecione um tipo de cada vez." };
}
