import { BlobReader, BlobWriter, ZipReader, ZipWriter } from "@zip.js/zip.js";
import { artifactFromBlob } from "@/src/lib/download";
import { UserError } from "@/src/lib/errors";
import { baseName, extensionOf, safeFilename, uniqueName } from "@/src/lib/files";
import { formatLimit, getLimits, type Limits } from "@/src/lib/limits";
import { streamToBlobWithLimit } from "@/src/lib/streams";
import type { Artifact, ProgressUpdate } from "@/src/types";

function safeArchivePath(name: string): string {
  const normalized = name.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.split("/").some((part) => part === "..")) {
    throw new UserError(`Caminho inseguro no arquivo compactado: ${name}`);
  }
  return normalized
    .split("/")
    .filter((part) => part && part !== ".")
    .map((part) => safeFilename(part))
    .join("/");
}

// Tipos que a tela de resultado mostra ou compartilha; o resto sai genérico.
const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  pdf: "application/pdf", txt: "text/plain", csv: "text/csv", mp4: "video/mp4", webm: "video/webm",
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav",
};
const mimeOf = (path: string) => MIME_BY_EXTENSION[extensionOf(path)] ?? "application/octet-stream";

export async function createZip(
  files: File[],
  onProgress?: (update: ProgressUpdate) => void,
  signal?: AbortSignal,
  options: { name?: string; password?: string } = {},
): Promise<Artifact> {
  const limits = getLimits();
  if (files.length > limits.archiveEntries) throw new UserError(`Neste aparelho, o ZIP aceita até ${limits.archiveEntries} itens.`);
  const inputBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (inputBytes > limits.archiveBytes) throw new UserError(`Neste aparelho, os arquivos somados vão até ${formatLimit(limits.archiveBytes)}.`);
  // Com senha usa AES-256. A cifra antiga do ZIP abre em mais programas, mas é
  // quebrável em minutos: não seria honesto chamar aquilo de proteção.
  const writer = new ZipWriter(new BlobWriter("application/zip"), options.password ? { password: options.password, encryptionStrength: 3 } : {});
  const names = new Set<string>();
  let doneBytes = 0;
  try {
    for (let index = 0; index < files.length; index += 1) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      const file = files[index];
      const name = uniqueName(file.name, names);
      const report = (bytes: number) => onProgress?.({ value: inputBytes ? (doneBytes + bytes) / inputBytes : 1, label: `Compactando ${file.name}` });
      report(0);
      await writer.add(name, new BlobReader(file), { level: 6, signal, onprogress: async (bytes) => report(bytes) });
      doneBytes += file.size;
    }
    const blob = await writer.close();
    const detail = `${files.length} ${files.length > 1 ? "itens" : "item"}${options.password ? " · protegido por senha" : ""}`;
    return { ...artifactFromBlob(`${safeFilename(options.name ?? "", "file360-arquivos")}.zip`, blob, detail), inputBytes };
  } catch (error) {
    await writer.close().catch(() => undefined);
    throw error;
  }
}

export type ZipItem = { index: number; path: string; size: number; encrypted: boolean; blocked?: string };

function assertArchiveInput(file: File, limits: Limits) {
  if (file.size > limits.archiveBytes) throw new UserError(`Neste aparelho, o arquivo compactado vai até ${formatLimit(limits.archiveBytes)}.`);
}

function assertEntryCount(count: number, limits: Limits) {
  if (count > limits.archiveEntries) throw new UserError(`O ZIP tem ${count} itens; neste aparelho dá para abrir até ${limits.archiveEntries}.`);
}

/** Lê só o índice do ZIP: nada é extraído até a pessoa escolher. */
export async function listZip(file: File): Promise<ZipItem[]> {
  const limits = getLimits();
  assertArchiveInput(file, limits);
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    assertEntryCount(entries.length, limits);
    const items: ZipItem[] = [];
    entries.forEach((entry, index) => {
      if (entry.directory) return;
      let blocked: string | undefined;
      let path = entry.filename;
      try {
        path = safeArchivePath(entry.filename);
      } catch {
        blocked = "Caminho inseguro";
      }
      if (entry.uncompressedSize > limits.extractedBytes) blocked = "Grande demais";
      if (path) items.push({ index, path, size: entry.uncompressedSize, encrypted: entry.encrypted, blocked });
    });
    return items;
  } finally {
    await reader.close();
  }
}

export async function extractZip(
  file: File,
  onProgress?: (update: ProgressUpdate) => void,
  signal?: AbortSignal,
  options: { only?: ReadonlySet<number>; password?: string } = {},
): Promise<Artifact[]> {
  const limits = getLimits();
  assertArchiveInput(file, limits);
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    assertEntryCount(entries.length, limits);
    const chosen = entries.filter((entry, index) => !entry.directory && (!options.only || options.only.has(index)));
    if (!chosen.length) throw new UserError("Escolha pelo menos um arquivo para extrair.");
    const artifacts: Artifact[] = [];
    let extractedBytes = 0;
    const expectedBytes = chosen.reduce((sum, entry) => sum + entry.uncompressedSize, 0);
    const overLimit = `O conteúdo extraído passa de ${formatLimit(limits.extractedBytes)}, o limite deste aparelho. Extraia menos itens por vez.`;
    const names = new Set<string>();
    for (const [index, entry] of chosen.entries()) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      if (entry.directory) continue;
      const safePath = safeArchivePath(entry.filename);
      if (!safePath) continue;
      if (entry.encrypted && !options.password) throw new UserError("Este ZIP está protegido. Informe a senha para extrair.");
      const remainingBytes = limits.extractedBytes - extractedBytes;
      if (entry.uncompressedSize > remainingBytes) throw new UserError(overLimit);
      const report = (bytes: number) => onProgress?.({ value: expectedBytes ? Math.min(1, (extractedBytes + bytes) / expectedBytes) : index / chosen.length, label: `Extraindo ${safePath}` });
      report(0);
      const localAbort = new AbortController();
      const abortLocal = () => localAbort.abort(signal?.reason);
      signal?.addEventListener("abort", abortLocal, { once: true });
      let limitError: Error | undefined;
      let blob: Blob | undefined;
      try {
        blob = await entry.getData?.(new BlobWriter(mimeOf(safePath)), {
          signal: localAbort.signal,
          checkSignature: true,
          checkOverlappingEntry: true,
          password: entry.encrypted ? options.password : undefined,
          onprogress: (writtenBytes: number) => {
            report(writtenBytes);
            if (writtenBytes > remainingBytes && !localAbort.signal.aborted) {
              limitError = new UserError(overLimit);
              localAbort.abort(limitError);
            }
          },
        }) as Blob | undefined;
      } catch (error) {
        throw limitError ?? error;
      } finally {
        signal?.removeEventListener("abort", abortLocal);
      }
      if (!blob) continue;
      extractedBytes += blob.size;
      if (extractedBytes > limits.extractedBytes) throw new UserError(overLimit);
      const finalName = uniqueName(safePath.replaceAll("/", "-"), names);
      artifacts.push(artifactFromBlob(finalName, blob));
    }
    return artifacts;
  } finally {
    await reader.close();
  }
}

export async function createGzip(file: File, signal?: AbortSignal): Promise<Artifact> {
  if (!("CompressionStream" in window)) throw new UserError("Este navegador não oferece compactação GZIP nativa.");
  const limits = getLimits();
  assertArchiveInput(file, limits);
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  const blob = await streamToBlobWithLimit(stream, limits.archiveBytes * 1.01 + 1024, signal, "application/gzip");
  return { ...artifactFromBlob(`${safeFilename(file.name)}.gz`, blob), inputBytes: file.size };
}

export async function extractGzip(file: File, signal?: AbortSignal): Promise<Artifact> {
  if (!("DecompressionStream" in window)) throw new UserError("Este navegador não oferece extração GZIP nativa.");
  const limits = getLimits();
  assertArchiveInput(file, limits);
  const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
  const blob = await streamToBlobWithLimit(stream, limits.extractedBytes, signal);
  return artifactFromBlob(safeFilename(baseName(file.name), "arquivo-extraido"), blob);
}
