/** Encaixe de uma imagem numa página de PDF. Medidas em pontos (1/72 pol). */
export type PageSize = "image" | "a4";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type PageOptions = { size: PageSize; orientation: PageOrientation; marginMm: number };
export type PagePlacement = { pageWidth: number; pageHeight: number; x: number; y: number; width: number; height: number };

export const A4 = { width: 595.28, height: 841.89 };
const mmToPoints = (mm: number) => (mm * 72) / 25.4;

export function placeImageOnPage(imageWidth: number, imageHeight: number, options: PageOptions): PagePlacement {
  const margin = mmToPoints(Math.max(0, options.marginMm));
  const landscape = options.size === "image" || options.orientation === "auto"
    ? imageWidth > imageHeight
    : options.orientation === "landscape";
  const boxWidth = landscape ? A4.height : A4.width;
  const boxHeight = landscape ? A4.width : A4.height;

  if (options.size === "image") {
    const scale = Math.min((boxWidth - margin * 2) / imageWidth, (boxHeight - margin * 2) / imageHeight, 1);
    const width = Math.max(1, imageWidth * scale);
    const height = Math.max(1, imageHeight * scale);
    return { pageWidth: width + margin * 2, pageHeight: height + margin * 2, x: margin, y: margin, width, height };
  }
  const scale = Math.min((boxWidth - margin * 2) / imageWidth, (boxHeight - margin * 2) / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { pageWidth: boxWidth, pageHeight: boxHeight, x: (boxWidth - width) / 2, y: (boxHeight - height) / 2, width, height };
}
