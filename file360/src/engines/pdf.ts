import { degrees, PDFDocument } from "pdf-lib";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { artifactFromBlob } from "@/src/lib/download";
import { UserError } from "@/src/lib/errors";
import { baseName, isImageFile, safeFilename } from "@/src/lib/files";
import { formatLimit, getLimits } from "@/src/lib/limits";
import { placeImageOnPage, type PageOptions } from "@/src/lib/pdf-layout";
import { imageForPdf } from "@/src/engines/images";
import type { Artifact, ProgressUpdate } from "@/src/types";

export type ImagePageOptions = PageOptions & { compact: boolean };
export const DEFAULT_PAGE_OPTIONS: ImagePageOptions = { size: "a4", orientation: "auto", marginMm: 0, compact: true };

/** Uma página do resultado: de qual arquivo, qual página e quanto girar. */
export type PageRef = { file: number; page: number; rotate: number };

/** O PDF abre só com senha; a tela pede e tenta de novo. */
export class PdfPasswordError extends UserError {
  readonly wrong: boolean;
  constructor(wrong: boolean) {
    super(wrong ? "Senha incorreta." : "Este PDF pede senha para abrir.");
    this.name = "PdfPasswordError";
    this.wrong = wrong;
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
}

function assertPdfOutputSize(bytes: { byteLength: number }) {
  const limit = getLimits().pdfOutputBytes;
  if (bytes.byteLength > limit) throw new UserError(`O resultado passou de ${formatLimit(limit)}, o limite deste aparelho. Use menos páginas por vez.`);
}

function assertPdfInputSize(file: File) {
  const limit = getLimits().pdfBytes;
  if (file.size > limit) throw new UserError(`Neste aparelho, cada PDF vai até ${formatLimit(limit)}.`);
}

function assertPageCount(pages: number) {
  const limit = getLimits().pdfPages;
  if (pages > limit) throw new UserError(`Neste aparelho dá para trabalhar com até ${limit} páginas por vez.`);
}

const isEncryptedError = (error: unknown) => error instanceof Error && /encrypt/i.test(error.message);

async function loadPdf(file: File, signal?: AbortSignal): Promise<PDFDocument> {
  throwIfAborted(signal);
  assertPdfInputSize(file);
  try {
    const document = await PDFDocument.load(await file.arrayBuffer());
    throwIfAborted(signal);
    assertPageCount(document.getPageCount());
    return document;
  } catch (error) {
    if (isEncryptedError(error)) throw new UserError(`“${file.name}” está protegido. Ele só pode ser exportado como imagens.`);
    throw error;
  }
}

/** Abre no leitor PDF.js, que desenha páginas e entende PDFs com senha. */
export async function openPdfReader(file: File, password?: string): Promise<{ document: PDFDocumentProxy; close: () => Promise<void> }> {
  assertPdfInputSize(file);
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  // Fontes padrão, mapas de caracteres e decoders de digitalização (JBIG2 e
  // JPEG 2000) ficam no próprio site; ver scripts/prepare-assets.mjs.
  const assets = new URL(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/pdfjs/`, window.location.origin).toString();
  const task: PDFDocumentLoadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    password,
    standardFontDataUrl: `${assets}standard_fonts/`,
    cMapUrl: `${assets}cmaps/`,
    cMapPacked: true,
    wasmUrl: `${assets}wasm/`,
    iccUrl: `${assets}iccs/`,
  });
  try {
    return { document: await task.promise, close: () => task.destroy() };
  } catch (error) {
    await task.destroy().catch(() => undefined);
    if (error instanceof Error && error.name === "PasswordException") throw new PdfPasswordError(Boolean(password));
    throw error;
  }
}

/**
 * `locked`: o PDF tem proteção (senha para abrir ou restrição de edição). Nesse
 * caso só a exportação em imagens funciona, porque o pdf-lib não descriptografa.
 */
export async function inspectPdf(file: File, signal?: AbortSignal, password?: string): Promise<{ pages: number; locked: boolean }> {
  throwIfAborted(signal);
  assertPdfInputSize(file);
  try {
    const document = await PDFDocument.load(await file.arrayBuffer());
    throwIfAborted(signal);
    assertPageCount(document.getPageCount());
    return { pages: document.getPageCount(), locked: false };
  } catch (error) {
    if (!isEncryptedError(error)) throw error;
  }
  const reader = await openPdfReader(file, password);
  const pages = reader.document.numPages;
  await reader.close();
  throwIfAborted(signal);
  return { pages, locked: true };
}

/** Páginas de cada arquivo na ordem da lista; imagem conta como uma página. */
export async function listPages(files: File[], signal?: AbortSignal): Promise<PageRef[]> {
  const pages: PageRef[] = [];
  for (const [index, file] of files.entries()) {
    const count = isImageFile(file) ? 1 : (await loadPdf(file, signal)).getPageCount();
    for (let page = 0; page < count; page += 1) pages.push({ file: index, page, rotate: 0 });
    assertPageCount(pages.length);
  }
  return pages;
}

/** Monta um PDF novo a partir de PDFs e imagens, na ordem e no giro pedidos. */
export async function buildPdf(
  files: File[],
  pages: PageRef[],
  options: ImagePageOptions,
  name: string,
  onProgress?: (update: ProgressUpdate) => void,
  signal?: AbortSignal,
): Promise<Artifact> {
  if (!pages.length) throw new UserError("Mantenha pelo menos uma página.");
  assertPageCount(pages.length);
  const limits = getLimits();
  const used = new Set(pages.map((page) => page.file));
  const usedFiles = files.filter((_, index) => used.has(index));
  const bytesOf = (list: File[]) => list.reduce((sum, file) => sum + file.size, 0);
  if (bytesOf(usedFiles.filter((file) => !isImageFile(file))) > limits.pdfBytes) throw new UserError(`Neste aparelho, os PDFs somados vão até ${formatLimit(limits.pdfBytes)}.`);
  if (bytesOf(usedFiles.filter(isImageFile)) > limits.batchBytes) throw new UserError(`Neste aparelho, as imagens somadas vão até ${formatLimit(limits.batchBytes)}.`);

  const output = await PDFDocument.create();
  const sources = new Map<number, PDFDocument>();
  let embeddedBytes = 0;
  for (const [position, ref] of pages.entries()) {
    throwIfAborted(signal);
    const file = files[ref.file];
    onProgress?.({ value: position / pages.length, label: `Página ${position + 1} de ${pages.length}: ${file.name}` });
    if (isImageFile(file)) {
      const input = await imageForPdf(file, options.compact, signal);
      embeddedBytes += input.bytes.byteLength;
      if (embeddedBytes > limits.pdfOutputBytes) throw new UserError(`O PDF passaria de ${formatLimit(limits.pdfOutputBytes)}. Use fotos otimizadas ou menos imagens.`);
      const image = input.mime === "image/png" ? await output.embedPng(input.bytes) : await output.embedJpg(input.bytes);
      const place = placeImageOnPage(image.width, image.height, options);
      const page = output.addPage([place.pageWidth, place.pageHeight]);
      page.drawImage(image, { x: place.x, y: place.y, width: place.width, height: place.height });
      if (ref.rotate) page.setRotation(degrees(ref.rotate));
      continue;
    }
    let source = sources.get(ref.file);
    if (!source) {
      source = await loadPdf(file, signal);
      sources.set(ref.file, source);
    }
    if (ref.page < 0 || ref.page >= source.getPageCount()) throw new UserError("A seleção contém uma página inexistente.");
    const [page] = await output.copyPages(source, [ref.page]);
    if (ref.rotate) page.setRotation(degrees((page.getRotation().angle + ref.rotate) % 360));
    output.addPage(page);
  }
  const bytes = await output.save({ useObjectStreams: true });
  throwIfAborted(signal);
  assertPdfOutputSize(bytes);
  const artifact = artifactFromBlob(name, new Blob([bytes as BlobPart], { type: "application/pdf" }), `${pages.length} página${pages.length > 1 ? "s" : ""}`);
  return { ...artifact, inputBytes: bytesOf(usedFiles) };
}

export async function splitPdfPages(file: File, pageIndexes: number[], signal?: AbortSignal, onProgress?: (update: ProgressUpdate) => void): Promise<Artifact[]> {
  const source = await loadPdf(file, signal);
  const result: Artifact[] = [];
  let outputBytes = 0;
  for (const [index, pageIndex] of pageIndexes.entries()) {
    throwIfAborted(signal);
    onProgress?.({ value: index / pageIndexes.length, label: `Separando página ${pageIndex + 1}` });
    // Devolve a vez para a tela atualizar e o botão Cancelar funcionar.
    if (index % 5 === 0) await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    if (pageIndex < 0 || pageIndex >= source.getPageCount()) throw new UserError("A seleção contém uma página inexistente.");
    const output = await PDFDocument.create();
    const [page] = await output.copyPages(source, [pageIndex]);
    output.addPage(page);
    const bytes = await output.save({ useObjectStreams: true });
    outputBytes += bytes.byteLength;
    assertPdfOutputSize({ byteLength: outputBytes });
    result.push(
      artifactFromBlob(
        `${safeFilename(baseName(file.name))}-pagina-${pageIndex + 1}.pdf`,
        new Blob([bytes as BlobPart], { type: "application/pdf" }),
        `Página ${pageIndex + 1}`,
      ),
    );
  }
  return result;
}

/** Desenha uma miniatura; a largura é em pixels do canvas. */
export async function renderPdfThumbnail(document: PDFDocumentProxy, pageIndex: number, canvas: HTMLCanvasElement, width: number): Promise<void> {
  const page = await document.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / Math.max(base.width, base.height) });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  page.cleanup();
}

export async function pdfToImages(
  file: File,
  pageIndexes: number[],
  format: "jpeg" | "png",
  dpi: number,
  signal: AbortSignal,
  onProgress?: (update: ProgressUpdate) => void,
  password?: string,
): Promise<Artifact[]> {
  const limits = getLimits();
  if (pageIndexes.length > limits.pdfImagePages) throw new UserError(`Exporte no máximo ${limits.pdfImagePages} páginas por vez. Informe um intervalo, como 1-${limits.pdfImagePages}.`);
  throwIfAborted(signal);
  const reader = await openPdfReader(file, password);
  const canvas = window.document.createElement("canvas");
  try {
    const artifacts: Artifact[] = [];
    let outputBytes = 0;
    for (const [index, pageIndex] of pageIndexes.entries()) {
      throwIfAborted(signal);
      const pageNumber = pageIndex + 1;
      if (pageNumber < 1 || pageNumber > reader.document.numPages) throw new UserError(`A página ${pageNumber} não existe.`);
      onProgress?.({ value: index / pageIndexes.length, label: `Exportando página ${pageNumber}` });
      const page = await reader.document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: dpi / 72 });
      if (viewport.width * viewport.height > 9_000_000) throw new UserError(`A página ${pageNumber} é grande demais nessa definição. Escolha uma menor.`);
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const renderTask = page.render({ canvas, viewport, background: "#ffffff" });
      const abortRender = () => renderTask.cancel();
      signal.addEventListener("abort", abortRender, { once: true });
      try {
        await renderTask.promise;
      } catch (error) {
        throwIfAborted(signal);
        throw error;
      } finally {
        signal.removeEventListener("abort", abortRender);
      }
      const mime = format === "jpeg" ? "image/jpeg" : "image/png";
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((value) => (value ? resolve(value) : reject(new UserError("Falha ao exportar a página."))), mime, 0.9),
      );
      outputBytes += blob.size;
      if (outputBytes > limits.pdfOutputBytes) throw new UserError(`As imagens geradas passaram de ${formatLimit(limits.pdfOutputBytes)}. Exporte menos páginas por vez.`);
      artifacts.push(
        artifactFromBlob(
          `${safeFilename(baseName(file.name))}-pagina-${pageNumber}.${format === "jpeg" ? "jpg" : "png"}`,
          blob,
          `${canvas.width} × ${canvas.height}`,
        ),
      );
      page.cleanup();
    }
    return artifacts;
  } finally {
    canvas.width = 1;
    canvas.height = 1;
    await reader.close();
  }
}
