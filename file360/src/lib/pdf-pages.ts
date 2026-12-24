/** Estado do organizador de PDF: puro, sem depender da tela. */
import { parsePageRanges } from "./ranges.ts";

export type OrganizerPage = { id: string; file: number; page: number; rotate: number; excluded: boolean };

export function toOrganizerPages(pages: ReadonlyArray<{ file: number; page: number; rotate: number }>): OrganizerPage[] {
  return pages.map((page) => ({ ...page, id: `${page.file}-${page.page}`, excluded: false }));
}

export function movePage(pages: OrganizerPage[], from: number, to: number): OrganizerPage[] {
  if (from === to || from < 0 || to < 0 || from >= pages.length || to >= pages.length) return pages;
  const next = [...pages];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * "3, 1-2" deixa só essas páginas, nessa ordem. As outras vão para o fim como
 * excluídas, para dar para voltar atrás. A numeração é a posição atual na grade.
 */
export function keepRange(pages: OrganizerPage[], range: string): OrganizerPage[] {
  const chosen = parsePageRanges(range, pages.length);
  const kept = new Set(chosen);
  return [
    ...chosen.map((index) => ({ ...pages[index], excluded: false })),
    ...pages.filter((_, index) => !kept.has(index)).map((page) => ({ ...page, excluded: true })),
  ];
}

/** Número de cada página no PDF novo; as excluídas ficam sem número. */
export function pagePositions(pages: readonly OrganizerPage[]): Array<number | null> {
  let included = 0;
  return pages.map((page) => (page.excluded ? null : (included += 1)));
}
