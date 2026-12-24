/** Proporções prontas (largura ÷ altura) usadas em imagem e vídeo. */
export const ASPECTS = {
  "1:1": { value: 1, label: "Quadrado · 1:1" },
  "4:5": { value: 4 / 5, label: "Retrato · 4:5" },
  "3:4": { value: 3 / 4, label: "Documento · 3:4 (3×4)" },
  "9:16": { value: 9 / 16, label: "Vertical · 9:16" },
  "16:9": { value: 16 / 9, label: "Paisagem · 16:9" },
} as const;

export type AspectId = keyof typeof ASPECTS;

export function aspectValue(id: string | undefined): number | undefined {
  return id !== undefined && id in ASPECTS ? ASPECTS[id as AspectId].value : undefined;
}
