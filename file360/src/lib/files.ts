import { UserError } from "./errors.ts";
import type { FileCategory } from "@/src/types";

export const LIMITS = {
  imageBytes: 25 * 1024 * 1024,
  imagePixels: 24_000_000,
  heicBytes: 20 * 1024 * 1024,
  batchCount: 100,
  batchBytes: 250 * 1024 * 1024,
  batchOutputBytes: 100 * 1024 * 1024,
  pdfBytes: 25 * 1024 * 1024,
  pdfPages: 100,
  pdfOutputBytes: 100 * 1024 * 1024,
  mediaBytes: 100 * 1024 * 1024,
  mediaSeconds: 5 * 60,
  mediaExtendedBytes: 500 * 1024 * 1024,
  mediaExtendedSeconds: 20 * 60,
  gifInputBytes: 250 * 1024 * 1024,
  gifSeconds: 12,
  gifOutputBytes: 50 * 1024 * 1024,
  archiveBytes: 100 * 1024 * 1024,
  archiveEntries: 500,
  extractedBytes: 250 * 1024 * 1024,
} as const;

const imageExtensions = new Set(["jpg", "jpeg", "png", "webp", "avif", "heic", "heif", "gif", "bmp"]);
const videoExtensions = new Set(["mp4", "m4v", "mov", "webm", "mkv", "ogv", "ts", "avi", "3gp"]);
const audioExtensions = new Set(["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "oga"]);
const archiveExtensions = new Set(["zip", "gz", "gzip"]);

export function extensionOf(name: string): string {
  const value = name.split(".").pop()?.toLowerCase() ?? "";
  return value === name.toLowerCase() ? "" : value;
}

export function baseName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

type FileLike = Pick<File, "name" | "type">;

export function isImageFile(file: FileLike): boolean {
  return (file.type.startsWith("image/") && file.type !== "image/svg+xml") || imageExtensions.has(extensionOf(file.name));
}

export function isPdfFile(file: FileLike): boolean {
  return file.type === "application/pdf" || extensionOf(file.name) === "pdf";
}

export function isVideoFile(file: FileLike): boolean {
  return file.type.startsWith("video/") || videoExtensions.has(extensionOf(file.name));
}

export function isAudioFile(file: FileLike): boolean {
  return file.type.startsWith("audio/") || (!isVideoFile(file) && audioExtensions.has(extensionOf(file.name)));
}

export function isArchiveFile(file: FileLike): boolean {
  return /^application\/(x-)?(zip|zip-compressed|gzip)$/.test(file.type) || archiveExtensions.has(extensionOf(file.name));
}

export function categoryOf(file: FileLike): FileCategory {
  if (isPdfFile(file)) return "pdf";
  if (isImageFile(file)) return "image";
  if (isVideoFile(file) || isAudioFile(file)) return "media";
  if (isArchiveFile(file)) return "archive";
  return "unknown";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${unit}`;
}

export type SizeComparison = { trend: "smaller" | "larger" | "same"; headline: string; detail: string };

/** Compara antes e depois sem esconder quando o resultado ficou maior. */
export function compareSizes(before: number, after: number): SizeComparison | null {
  if (!(before > 0) || !(after > 0)) return null;
  const detail = `${formatBytes(before)} → ${formatBytes(after)}`;
  const change = Math.round((after / before - 1) * 100);
  if (change < 0) return { trend: "smaller", headline: `${-change}% menor`, detail };
  if (change === 0) return { trend: "same", headline: "Mesmo tamanho", detail };
  const growth = after / before >= 3 ? `${(after / before).toFixed(1).replace(".", ",")}× maior` : `${change}% maior`;
  return { trend: "larger", headline: growth, detail: `${detail}. O original já era compacto; para reduzir, escolha um tamanho máximo ou menos qualidade.` };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function safeFilename(name: string, fallback = "arquivo"): string {
  const normalized = name
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 180);
  return normalized || fallback;
}

export function resultFilename(base: string, originalName: string): string {
  const extension = extensionOf(originalName);
  const safeBase = safeFilename(base, "arquivo");
  return extension ? `${safeBase}.${extension}` : safeBase;
}

/** "Ferias 2026", 12 → ["Ferias 2026-01", …, "Ferias 2026-12"] */
export function sequenceNames(prefix: string, count: number): string[] {
  const base = safeFilename(prefix, "arquivo");
  const digits = Math.max(2, String(count).length);
  return Array.from({ length: count }, (_, index) => `${base}-${String(index + 1).padStart(digits, "0")}`);
}

export function uniqueName(name: string, existing: Set<string>): string {
  const safe = safeFilename(name);
  if (!existing.has(safe.toLowerCase())) {
    existing.add(safe.toLowerCase());
    return safe;
  }
  const ext = extensionOf(safe);
  const stem = baseName(safe);
  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${stem}-${index}${ext ? `.${ext}` : ""}`;
    if (!existing.has(candidate.toLowerCase())) {
      existing.add(candidate.toLowerCase());
      return candidate;
    }
  }
  throw new UserError("Não foi possível criar um nome de arquivo único.");
}

export function assertWithin(value: number, limit: number, message: string): void {
  if (value > limit) throw new UserError(message);
}

export function totalBytes(files: File[]): number {
  return files.reduce((sum, file) => sum + file.size, 0);
}
