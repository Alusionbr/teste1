/**
 * Geometria do editor de imagens. Tudo aqui é puro e testado.
 *
 * Recorte e ocultações são retângulos NORMALIZADOS (0 a 1) medidos sobre a
 * imagem já orientada: primeiro gira, depois espelha. Prévia e exportação usam
 * as mesmas contas, por isso o que aparece na tela é o que sai no arquivo.
 */
export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Rotation = 0 | 90 | 180 | 270;
export type Corner = "nw" | "ne" | "sw" | "se";

export const FULL_RECT: Rect = { x: 0, y: 0, width: 1, height: 1 };
export const MIN_RECT_SIDE = 0.03;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function orientedSize(width: number, height: number, rotate: Rotation): Size {
  return rotate === 90 || rotate === 270 ? { width: height, height: width } : { width, height };
}

/** Maior recorte centralizado com a proporção pedida (largura ÷ altura). */
export function centeredCrop(size: Size, aspect: number): Rect {
  const normalized = (aspect * size.height) / size.width;
  const width = Math.min(1, normalized);
  const height = Math.min(1, 1 / normalized);
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

export function rectToPixels(rect: Rect, size: Size): Rect {
  const x = clamp(Math.round(rect.x * size.width), 0, size.width - 1);
  const y = clamp(Math.round(rect.y * size.height), 0, size.height - 1);
  return {
    x,
    y,
    width: clamp(Math.round(rect.width * size.width), 1, size.width - x),
    height: clamp(Math.round(rect.height * size.height), 1, size.height - y),
  };
}

/** Cabe na caixa pedida sem deformar. Só amplia quando isso é pedido. */
export function fitWithin(size: Size, box: { width?: number; height?: number }, allowUpscale = false): Size {
  const ratios = [
    box.width && box.width > 0 ? box.width / size.width : Infinity,
    box.height && box.height > 0 ? box.height / size.height : Infinity,
  ];
  let scale = Math.min(...ratios);
  if (!Number.isFinite(scale)) scale = 1;
  if (!allowUpscale) scale = Math.min(1, scale);
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/** Reduz, sem deformar, até caber no total de pixels que o aparelho grava. */
export function fitPixels(size: Size, maxPixels: number): Size {
  const pixels = size.width * size.height;
  if (pixels <= maxPixels) return size;
  const scale = Math.sqrt(maxPixels / pixels);
  return { width: Math.max(1, Math.floor(size.width * scale)), height: Math.max(1, Math.floor(size.height * scale)) };
}

/** Acompanha um giro de 90° no sentido horário da imagem. */
export function rotateRectClockwise(rect: Rect): Rect {
  return { x: 1 - rect.y - rect.height, y: rect.x, width: rect.height, height: rect.width };
}

export function flipRect(rect: Rect): Rect {
  return { ...rect, x: 1 - rect.x - rect.width };
}

export function moveRect(rect: Rect, dx: number, dy: number): Rect {
  return { ...rect, x: clamp(rect.x + dx, 0, 1 - rect.width), y: clamp(rect.y + dy, 0, 1 - rect.height) };
}

/** `ratio` é largura ÷ altura já em unidades normalizadas; sem ele, livre. */
export function resizeRect(rect: Rect, corner: Corner, dx: number, dy: number, ratio?: number): Rect {
  const west = corner.endsWith("w");
  const north = corner.startsWith("n");
  const anchorX = west ? rect.x + rect.width : rect.x;
  const anchorY = north ? rect.y + rect.height : rect.y;
  const maxWidth = west ? anchorX : 1 - anchorX;
  const maxHeight = north ? anchorY : 1 - anchorY;
  let width = clamp(rect.width + (west ? -dx : dx), MIN_RECT_SIDE, maxWidth);
  let height = clamp(rect.height + (north ? -dy : dy), MIN_RECT_SIDE, maxHeight);
  if (ratio) {
    width = Math.min(Math.max(width, height * ratio), maxWidth, maxHeight * ratio);
    height = width / ratio;
  }
  return { x: west ? anchorX - width : anchorX, y: north ? anchorY - height : anchorY, width, height };
}

/** Retângulo entre dois pontos, preso aos limites da imagem. */
export function rectFromPoints(ax: number, ay: number, bx: number, by: number): Rect {
  const [x1, x2] = [clamp(Math.min(ax, bx), 0, 1), clamp(Math.max(ax, bx), 0, 1)];
  const [y1, y2] = [clamp(Math.min(ay, by), 0, 1), clamp(Math.max(ay, by), 0, 1)];
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/**
 * Ocultação em pixels do arquivo final. Arredonda sempre para FORA: meio pixel
 * a menos deixaria uma borda do conteúdo escondido vazar pela suavização.
 */
export function redactionPixels(redaction: Rect, crop: Rect, output: Size): Rect | null {
  const left = Math.floor(((redaction.x - crop.x) / crop.width) * output.width) - 1;
  const top = Math.floor(((redaction.y - crop.y) / crop.height) * output.height) - 1;
  const right = Math.ceil(((redaction.x + redaction.width - crop.x) / crop.width) * output.width) + 1;
  const bottom = Math.ceil(((redaction.y + redaction.height - crop.y) / crop.height) * output.height) + 1;
  const x = clamp(left, 0, output.width);
  const y = clamp(top, 0, output.height);
  const width = clamp(right, 0, output.width) - x;
  const height = clamp(bottom, 0, output.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

export type MontageLayout = "vertical" | "horizontal" | "grid";
export type MontagePlan = Size & { cells: Rect[] };

const MONTAGE_MAX_PIXELS = 12_000_000;
const MONTAGE_MAX_EDGE = 8192;

/** Posições em pixels de cada imagem. Nenhuma é deformada nem cortada. */
export function planMontage(sizes: Size[], layout: MontageLayout, gap: number): MontagePlan {
  const cells: Rect[] = [];
  let width: number;
  let height: number;
  if (layout === "horizontal") {
    const rowHeight = Math.min(...sizes.map((size) => size.height));
    let x = 0;
    for (const size of sizes) {
      const cellWidth = (size.width * rowHeight) / size.height;
      cells.push({ x, y: 0, width: cellWidth, height: rowHeight });
      x += cellWidth + gap;
    }
    width = x - gap;
    height = rowHeight;
  } else {
    const columns = layout === "grid" ? 2 : 1;
    const columnWidth = Math.min(...sizes.map((size) => size.width));
    let y = 0;
    for (let index = 0; index < sizes.length; index += columns) {
      const row = sizes.slice(index, index + columns).map((size) => (size.height * columnWidth) / size.width);
      const rowHeight = Math.max(...row);
      row.forEach((cellHeight, column) => {
        // Última linha com uma imagem só: centraliza em vez de deixar um buraco.
        const alone = columns === 2 && row.length === 1;
        const x = alone ? (columnWidth + gap) / 2 : column * (columnWidth + gap);
        cells.push({ x, y: y + (rowHeight - cellHeight) / 2, width: columnWidth, height: cellHeight });
      });
      y += rowHeight + gap;
    }
    width = columnWidth * columns + gap * (columns - 1);
    height = y - gap;
  }
  const scale = Math.min(1, MONTAGE_MAX_EDGE / Math.max(width, height), Math.sqrt(MONTAGE_MAX_PIXELS / (width * height)));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    cells: cells.map((cell) => ({ x: cell.x * scale, y: cell.y * scale, width: cell.width * scale, height: cell.height * scale })),
  };
}

export type SizedResult = { size: number };

const MAX_ENCODES = 8;
const TOP_QUALITY = 0.92;
const LOW_QUALITY = 0.45;

/**
 * Procura a melhor qualidade que caiba em `targetBytes`: no máximo 8
 * codificações e 3 patamares de dimensão. Se não couber, devolve o menor
 * resultado visto com `reached: false`; quem chama avisa, nunca promete.
 */
export async function searchTargetSize<T extends SizedResult>(
  encode: (scale: number, quality: number) => Promise<T>,
  targetBytes: number,
): Promise<{ result: T; reached: boolean; scale: number }> {
  let encodes = 0;
  let smallest: { result: T; scale: number } | undefined;
  let scale = 1;
  const attempt = async (quality: number) => {
    encodes += 1;
    const result = await encode(scale, quality);
    if (!smallest || result.size < smallest.result.size) smallest = { result, scale };
    return result;
  };
  const top = await attempt(TOP_QUALITY);
  if (top.size <= targetBytes) return { result: top, reached: true, scale };

  for (let tier = 0; tier < 3 && encodes < MAX_ENCODES; tier += 1) {
    const low = await attempt(LOW_QUALITY);
    if (low.size <= targetBytes) {
      let best = low;
      let from = LOW_QUALITY;
      let to = TOP_QUALITY;
      for (let step = 0; step < 3 && encodes < MAX_ENCODES; step += 1) {
        const quality = (from + to) / 2;
        const candidate = await attempt(quality);
        if (candidate.size <= targetBytes) {
          best = candidate;
          from = quality;
        } else to = quality;
      }
      return { result: best, reached: true, scale };
    }
    // Bytes acompanham a área: estima a próxima dimensão em vez de chutar.
    scale = Math.max(0.05, scale * Math.min(0.85, Math.sqrt(targetBytes / low.size) * 0.95));
  }
  return { result: smallest!.result, reached: false, scale: smallest!.scale };
}
