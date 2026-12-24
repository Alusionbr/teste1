import { artifactFromBlob } from "@/src/lib/download";
import { friendlyError, isAbort, UserError } from "@/src/lib/errors";
import { baseName, extensionOf, formatBytes, safeFilename } from "@/src/lib/files";
import { formatLimit, getLimits } from "@/src/lib/limits";
import { detectPdfEmbeddableImage, jpegOrientation } from "@/src/lib/file-signatures";
import {
  centeredCrop,
  fitPixels, fitWithin,
  FULL_RECT,
  orientedSize,
  planMontage,
  rectToPixels,
  redactionPixels,
  searchTargetSize,
  type MontageLayout,
  type Rect,
  type Rotation,
  type Size,
} from "@/src/lib/image-tools";
import type { Artifact, ProgressUpdate } from "@/src/types";

export type ImageFormat = "jpeg" | "png" | "webp";

export type ImageOptions = {
  /** "original" mantém JPG, PNG e WebP; os demais formatos viram JPG. */
  format: ImageFormat | "original";
  maxEdge?: number;
  /** Caixa em pixels; a imagem cabe dentro dela sem deformar. */
  box?: { width?: number; height?: number };
  allowUpscale?: boolean;
  quality: number;
  /** Tamanho máximo do arquivo. Só vale para JPG e WebP. */
  targetBytes?: number;
  rotate: Rotation;
  flipHorizontal: boolean;
  /** Recorte normalizado sobre a imagem orientada; tem prioridade sobre `cropAspect`. */
  crop?: Rect;
  cropAspect?: number;
  redactions?: Rect[];
  background: string;
};

const mimeByFormat: Record<ImageFormat, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const extensionByFormat: Record<ImageFormat, string> = { jpeg: "jpg", png: "png", webp: "webp" };

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
}

export function resolveFormat(file: Pick<File, "name" | "type">, format: ImageOptions["format"]): ImageFormat {
  if (format !== "original") return format;
  const extension = extensionOf(file.name);
  if (file.type === "image/png" || extension === "png") return "png";
  if (file.type === "image/webp" || extension === "webp") return "webp";
  return "jpeg";
}

let webpSupport: boolean | undefined;
/** O Safari lê WebP, mas pode não gravar; nesse caso a tela sugere JPG. */
export function canExportWebp(): boolean {
  if (webpSupport === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    webpSupport = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  }
  return webpSupport;
}

async function decodeImage(file: File): Promise<ImageBitmap> {
  const ext = extensionOf(file.name);
  if (ext === "heic" || ext === "heif" || file.type === "image/heic" || file.type === "image/heif") {
    if (file.size > getLimits().heicBytes) throw new UserError(`Neste aparelho, HEIC vai até ${formatLimit(getLimits().heicBytes)}.`);
    // O Safari abre HEIC sozinho, com muito menos memória que o decoder extra.
    const native = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
    if (native) return native;
    const { heicTo } = await import("heic-to");
    const result = await heicTo({ blob: file, type: "bitmap" });
    if (!(result instanceof ImageBitmap)) throw new UserError("O decoder HEIC não retornou uma imagem utilizável.");
    return result;
  }
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

async function openBitmap(file: File, signal?: AbortSignal): Promise<ImageBitmap> {
  const limits = getLimits();
  if (file.size > limits.imageBytes) throw new UserError(`Neste aparelho, cada imagem vai até ${formatLimit(limits.imageBytes)}.`);
  const bitmap = await decodeImage(file);
  try {
    throwIfAborted(signal);
    if (bitmap.width * bitmap.height > limits.imagePixels) {
      throw new UserError(`A imagem tem ${Math.round((bitmap.width * bitmap.height) / 1e6)} megapixels. Neste aparelho dá para abrir até ${limits.imagePixels / 1e6}.`);
    }
    return bitmap;
  } catch (error) {
    bitmap.close();
    throw error;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new UserError("O navegador não conseguiu gerar a imagem. Tente dimensões menores."));
        else if (blob.type !== mime) reject(new UserError(`Este navegador não consegue exportar ${mime.split("/")[1].toUpperCase()}. Escolha JPG ou PNG.`));
        else resolve(blob);
      },
      mime,
      quality,
    );
  });
}

type DrawPlan = { rotate: Rotation; flipHorizontal: boolean; crop: Rect; redactions?: Rect[]; background?: string };

/**
 * Única transformação geométrica do editor: gira → espelha → recorta → escala →
 * oculta. A prévia (`renderPreview`) e a exportação passam por aqui.
 */
function drawTransformed(canvas: HTMLCanvasElement, source: CanvasImageSource, sourceSize: Size, plan: DrawPlan, output: Size, alpha: boolean) {
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext("2d", { alpha });
  if (!context) throw new UserError("Canvas 2D não está disponível neste navegador.");
  if (plan.background) {
    context.fillStyle = plan.background;
    context.fillRect(0, 0, output.width, output.height);
  }
  const oriented = orientedSize(sourceSize.width, sourceSize.height, plan.rotate);
  const crop = rectToPixels(plan.crop, oriented);
  context.imageSmoothingQuality = "high";
  context.save();
  context.scale(output.width / crop.width, output.height / crop.height);
  context.translate(-crop.x, -crop.y);
  context.translate(oriented.width / 2, oriented.height / 2);
  context.scale(plan.flipHorizontal ? -1 : 1, 1);
  context.rotate((plan.rotate * Math.PI) / 180);
  context.drawImage(source, -sourceSize.width / 2, -sourceSize.height / 2, sourceSize.width, sourceSize.height);
  context.restore();
  context.fillStyle = "#000000";
  for (const redaction of plan.redactions ?? []) {
    const box = redactionPixels(redaction, plan.crop, output);
    if (box) context.fillRect(box.x, box.y, box.width, box.height);
  }
}

export type PreviewSource = { canvas: HTMLCanvasElement; width: number; height: number };

/** Versão reduzida para a tela; `width`/`height` são os do arquivo original. */
export async function loadPreviewSource(file: File, signal?: AbortSignal, maxEdge = 1400): Promise<PreviewSource> {
  const bitmap = await openBitmap(file, signal);
  try {
    const canvas = document.createElement("canvas");
    const size = { width: bitmap.width, height: bitmap.height };
    drawTransformed(canvas, bitmap, size, { rotate: 0, flipHorizontal: false, crop: FULL_RECT }, fitWithin(size, { width: maxEdge, height: maxEdge }), true);
    return { canvas, ...size };
  } finally {
    bitmap.close();
  }
}

export function renderPreview(target: HTMLCanvasElement, source: PreviewSource, rotate: Rotation, flipHorizontal: boolean) {
  const size = { width: source.canvas.width, height: source.canvas.height };
  drawTransformed(target, source.canvas, size, { rotate, flipHorizontal, crop: FULL_RECT }, orientedSize(size.width, size.height, rotate), true);
}

/** Dimensões que sairão no arquivo; a tela usa a mesma conta da exportação. */
export function outputSize(source: Size, options: Pick<ImageOptions, "rotate" | "crop" | "cropAspect" | "maxEdge" | "box" | "allowUpscale">): Size {
  const oriented = orientedSize(source.width, source.height, options.rotate);
  const crop = options.crop ?? (options.cropAspect ? centeredCrop(oriented, options.cropAspect) : FULL_RECT);
  const area = rectToPixels(crop, oriented);
  const box = options.box ?? { width: options.maxEdge, height: options.maxEdge };
  return fitPixels(fitWithin(area, box, options.allowUpscale), getLimits().outputPixels);
}

export async function transformImage(file: File, options: ImageOptions, signal?: AbortSignal): Promise<Artifact> {
  const bitmap = await openBitmap(file, signal);
  const canvas = document.createElement("canvas");
  try {
    const format = resolveFormat(file, options.format);
    const mime = mimeByFormat[format];
    const source = { width: bitmap.width, height: bitmap.height };
    const oriented = orientedSize(source.width, source.height, options.rotate);
    const crop = options.crop ?? (options.cropAspect ? centeredCrop(oriented, options.cropAspect) : FULL_RECT);
    const full = outputSize(source, options);

    let drawn = { width: 0, height: 0 };
    const encode = async (scale: number, quality: number) => {
      throwIfAborted(signal);
      const size = { width: Math.max(1, Math.round(full.width * scale)), height: Math.max(1, Math.round(full.height * scale)) };
      if (size.width !== drawn.width || size.height !== drawn.height) {
        drawTransformed(
          canvas,
          bitmap,
          source,
          { rotate: options.rotate, flipHorizontal: options.flipHorizontal, crop, redactions: options.redactions, background: format === "jpeg" ? options.background : undefined },
          size,
          format !== "jpeg",
        );
        drawn = size;
      }
      const blob = await canvasToBlob(canvas, mime, quality);
      throwIfAborted(signal);
      return { blob, size: blob.size, dimensions: size };
    };

    // `outputSize` já reduziu ao que o aparelho grava; aqui só avisa.
    let note = full.width * full.height > getLimits().outputPixels * 0.999 ? " · reduzida ao máximo deste aparelho" : "";
    let encoded;
    if (options.targetBytes && format !== "png") {
      const search = await searchTargetSize(encode, options.targetBytes);
      encoded = search.result;
      if (!search.reached) note = ` · não coube em ${formatBytes(options.targetBytes)}; este é o menor resultado`;
      else if (search.scale < 1) note = " · dimensões reduzidas para caber";
    } else {
      encoded = await encode(1, options.quality / 100);
    }
    const name = `${safeFilename(baseName(file.name))}.${extensionByFormat[format]}`;
    return {
      ...artifactFromBlob(name, encoded.blob, `${encoded.dimensions.width} × ${encoded.dimensions.height}${note}`),
      inputBytes: file.size,
    };
  } finally {
    bitmap.close();
    // Devolve a memória do canvas na hora; o iOS demora a coletar.
    canvas.width = 1;
    canvas.height = 1;
  }
}

export async function transformImageBatch(
  files: File[],
  options: ImageOptions,
  signal: AbortSignal,
  onProgress: (update: ProgressUpdate) => void,
): Promise<{ artifacts: Artifact[]; errors: string[] }> {
  const limits = getLimits();
  if (files.length > limits.batchCount) throw new UserError(`Neste aparelho, o lote aceita até ${limits.batchCount} imagens.`);
  const inputBytes = files.reduce((total, file) => total + file.size, 0);
  if (inputBytes > limits.batchBytes) throw new UserError(`Neste aparelho, o lote vai até ${formatLimit(limits.batchBytes)}. Faça em partes.`);
  const artifacts: Artifact[] = [];
  const errors: string[] = [];
  let outputBytes = 0;

  for (let index = 0; index < files.length; index += 1) {
    throwIfAborted(signal);
    const file = files[index];
    onProgress({ value: index / files.length, label: `Processando ${index + 1} de ${files.length}: ${file.name}` });
    try {
      const artifact = await transformImage(file, options, signal);
      if (outputBytes + artifact.blob.size > limits.batchOutputBytes) {
        throw new UserError(`os resultados somados passaram de ${formatLimit(limits.batchOutputBytes)}. Faça em partes.`);
      }
      outputBytes += artifact.blob.size;
      artifacts.push(artifact);
    } catch (error) {
      if (signal.aborted || isAbort(error)) throw error;
      errors.push(`${file.name}: ${friendlyError(error, "não foi possível processar esta imagem.")}`);
    }
  }
  onProgress({ value: 1, label: `${artifacts.length} imagem(ns) concluída(s)` });
  return { artifacts, errors };
}

export const MONTAGE_MAX_FILES = 10;

export type MontageOptions = { layout: MontageLayout; gap: number; background: string; format: ImageFormat; quality: number };

/** Junta imagens numa só. Uma imagem decodificada por vez, para poupar memória. */
export async function montageImages(
  files: File[],
  options: MontageOptions,
  signal: AbortSignal,
  onProgress: (update: ProgressUpdate) => void,
): Promise<Artifact> {
  if (files.length < 2) throw new UserError("Selecione pelo menos duas imagens para juntar.");
  if (files.length > MONTAGE_MAX_FILES) throw new UserError(`Junte no máximo ${MONTAGE_MAX_FILES} imagens por vez.`);
  const sizes: Size[] = [];
  for (const [index, file] of files.entries()) {
    onProgress({ value: index / files.length / 2, label: `Medindo ${file.name}` });
    const bitmap = await openBitmap(file, signal);
    sizes.push({ width: bitmap.width, height: bitmap.height });
    bitmap.close();
  }
  const plan = planMontage(sizes, options.layout, options.gap);
  const canvas = document.createElement("canvas");
  canvas.width = plan.width;
  canvas.height = plan.height;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new UserError("Canvas 2D não está disponível neste navegador.");
    context.fillStyle = options.background;
    context.fillRect(0, 0, plan.width, plan.height);
    context.imageSmoothingQuality = "high";
    for (const [index, file] of files.entries()) {
      onProgress({ value: 0.5 + index / files.length / 2, label: `Juntando ${file.name}` });
      const bitmap = await openBitmap(file, signal);
      const cell = plan.cells[index];
      context.drawImage(bitmap, cell.x, cell.y, cell.width, cell.height);
      bitmap.close();
    }
    const blob = await canvasToBlob(canvas, mimeByFormat[options.format], options.quality / 100);
    throwIfAborted(signal);
    return artifactFromBlob(`imagens-juntas.${extensionByFormat[options.format]}`, blob, `${files.length} imagens · ${plan.width} × ${plan.height}`);
  } finally {
    canvas.width = 1;
    canvas.height = 1;
  }
}

/** Em 2200 px uma folha A4 fica perto de 190 DPI: nítida para ler e imprimir. */
const PDF_BALANCED_EDGE = 2200;

export async function imageForPdf(file: File, compact: boolean, signal?: AbortSignal): Promise<{ bytes: Uint8Array; mime: "image/jpeg" | "image/png" }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  throwIfAborted(signal);
  const detected = detectPdfEmbeddableImage(bytes);
  const upright = detected !== "image/jpeg" || jpegOrientation(bytes) === 1;
  if (detected && upright && (!compact || bytes.byteLength < 600 * 1024)) return { bytes, mime: detected };
  const artifact = await transformImage(file, {
    format: "jpeg",
    maxEdge: compact ? PDF_BALANCED_EDGE : 5000,
    quality: compact ? 82 : 94,
    rotate: 0,
    flipHorizontal: false,
    background: "#ffffff",
  }, signal);
  // Reencodar pode até engordar um arquivo já enxuto; aí o original é melhor.
  if (detected && upright && artifact.blob.size >= bytes.byteLength) return { bytes, mime: detected };
  return { bytes: new Uint8Array(await artifact.blob.arrayBuffer()), mime: "image/jpeg" };
}
