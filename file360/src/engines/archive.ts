import { BlobReader, BlobWriter, ZipReader, ZipWriter } from "@zip.js/zip.js";
import { artifactFromBlob } from "@/src/lib/download";
import { UserError } from "@/src/lib/errors";
import { baseName, extensionOf, LIMITS, safeFilename, uniqueName } from "@/src/lib/files";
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
  if (files.length > LIMITS.archiveEntries) throw new UserError("O ZIP aceita até 500 itens nesta versão.");
  const inputBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (inputBytes > LIMITS.archiveBytes) {
    throw new UserError("Os arquivos somados excedem o limite local de 100 MB.");
  }
  // Com senha usa AES-256. A cifra antiga do ZIP abre em mais programas, mas é
  // quebrável em minutos: não seria honesto chamar aquilo de proteção.
  const writer = new ZipWriter(new BlobWriter("application/zip"), options.password ? { password: options.password, encryptionStrength: 3 } : {});
  const names = new Set<string>();
  try {
    for (let index = 0; index < files.length; index += 1) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      const file = files[index];
      const name = uniqueName(file.name, names);
      await writer.add(name, new BlobReader(file), { level: 6, signal });
      onProgress?.({ value: (index + 1) / files.length, label: `Compactando ${file.name}` });
    }
    const blob = await writer.close();
    if (blob.size > LIMITS.archiveBytes) throw new UserError("O ZIP gerado ultrapassou o limite local de 100 MB.");
    const detail = `${files.length} ${files.length > 1 ? "itens" : "item"}${options.password ? " · protegido por senha" : ""}`;
    return { ...artifactFromBlob(`${safeFilename(options.name ?? "", "file360-arquivos")}.zip`, blob, detail), inputBytes };
  } catch (error) {
    await writer.close().catch(() => undefined);
    throw error;
  }
}

export type ZipItem = { index: number; path: string; size: number; encrypted: boolean; blocked?: string };

/** Lê só o índice do ZIP: nada é extraído até a pessoa escolher. */
export async function listZip(file: File): Promise<ZipItem[]> {
  if (file.size > LIMITS.archiveBytes) throw new UserError("O ZIP excede o limite local de 100 MB.");
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    if (entries.length > LIMITS.archiveEntries) throw new UserError("O ZIP contém mais de 500 itens.");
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
      if (entry.uncompressedSize > LIMITS.extractedBytes) blocked = "Grande demais";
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
  if (file.size > LIMITS.archiveBytes) throw new UserError("O ZIP excede o limite local de 100 MB.");
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    if (entries.length > LIMITS.archiveEntries) throw new UserError("O ZIP contém mais de 500 itens.");
    const chosen = entries.filter((entry, index) => !entry.directory && (!options.only || options.only.has(index)));
    if (!chosen.length) throw new UserError("Escolha pelo menos um arquivo para extrair.");
    const artifacts: Artifact[] = [];
    let extractedBytes = 0;
    const names = new Set<string>();
    for (const [index, entry] of chosen.entries()) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      if (entry.directory) continue;
      const safePath = safeArchivePath(entry.filename);
      if (!safePath) continue;
      if (entry.encrypted && !options.password) throw new UserError("Este ZIP está protegido. Informe a senha para extrair.");
      const remainingBytes = LIMITS.extractedBytes - extractedBytes;
      if (entry.uncompressedSize > remainingBytes) throw new UserError("O conteúdo escolhido ultrapassa 250 MB. Extraia menos itens por vez.");
      onProgress?.({ value: index / chosen.length, label: `Extraindo ${safePath}` });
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
            if (writtenBytes > remainingBytes && !localAbort.signal.aborted) {
              limitError = new UserError("O conteúdo extraído ultrapassa 250 MB; possível arquivo-bomba.");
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
      if (extractedBytes > LIMITS.extractedBytes) throw new UserError("O conteúdo extraído ultrapassa 250 MB; possível arquivo-bomba.");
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
  if (file.size > LIMITS.archiveBytes) throw new UserError("O arquivo excede o limite local de 100 MB.");
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  const blob = await streamToBlobWithLimit(stream, LIMITS.archiveBytes, signal, "application/gzip");
  return { ...artifactFromBlob(`${safeFilename(file.name)}.gz`, blob), inputBytes: file.size };
}

export async function extractGzip(file: File, signal?: AbortSignal): Promise<Artifact> {
  if (!("DecompressionStream" in window)) throw new UserError("Este navegador não oferece extração GZIP nativa.");
  if (file.size > LIMITS.archiveBytes) throw new UserError("O GZIP excede o limite local de 100 MB.");
  const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
  const blob = await streamToBlobWithLimit(stream, LIMITS.extractedBytes, signal);
  return artifactFromBlob(safeFilename(baseName(file.name), "arquivo-extraido"), blob);
}
