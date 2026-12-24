import { UserError } from "./errors.ts";
import { formatLimit } from "./limits.ts";

type StorageManagerWithDirectory = StorageManager & {
  getDirectory?: () => Promise<FileSystemDirectoryHandle>;
};

export type PositionedChunk = {
  type: "write";
  data: Uint8Array<ArrayBuffer>;
  position: number;
};

export type TemporaryOutput = {
  writable: WritableStream<PositionedChunk>;
  getFile: () => Promise<File>;
  cleanup: () => Promise<void>;
};

const DIRECTORY_NAME = "file360-tmp";
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

type IterableDirectoryHandle = FileSystemDirectoryHandle & {
  entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
};

type WritableFile = {
  write: (chunk: PositionedChunk) => Promise<void>;
  close: () => Promise<void>;
  abort: (reason?: unknown) => Promise<void>;
};

function storageManager(): StorageManagerWithDirectory | null {
  if (typeof navigator === "undefined" || !navigator.storage) return null;
  return navigator.storage as StorageManagerWithDirectory;
}

const lockName = (filename: string) => `${DIRECTORY_NAME}/${filename}`;

/**
 * Espaço que um resultado temporário pode usar, em bytes. Zero quando o
 * navegador não grava em disco: o Safari antigo tem a pasta, mas não a escrita.
 */
export async function freeTemporaryBytes(): Promise<number> {
  const storage = storageManager();
  if (!storage?.getDirectory) return 0;
  if (typeof FileSystemFileHandle === "undefined" || !("createWritable" in FileSystemFileHandle.prototype)) return 0;
  try {
    const root = await storage.getDirectory();
    await removeLeftovers(await root.getDirectoryHandle(DIRECTORY_NAME, { create: true }));
    const { quota, usage } = await storage.estimate();
    return quota == null || usage == null ? 0 : Math.max(0, quota - usage);
  } catch {
    return 0;
  }
}

/**
 * Apaga resultados de abas que já fecharam. Cada resultado segura uma trava
 * enquanto a aba vive; sem trava, ninguém mais usa. Navegador sem essa API cai
 * na regra das 24 horas.
 */
async function removeLeftovers(directory: FileSystemDirectoryHandle): Promise<void> {
  const iterable = directory as IterableDirectoryHandle;
  if (typeof iterable.entries !== "function") return;
  const now = Date.now();
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  const held = locks && new Set((await locks.query()).held?.map((lock) => lock.name));
  for await (const [name] of iterable.entries()) {
    const createdAt = Number(/^job-(\d+)-/.exec(name)?.[1]);
    if (!Number.isFinite(createdAt)) continue;
    // Um minuto de folga: outra aba pode ter criado o arquivo e ainda não a trava.
    const abandoned = held ? !held.has(lockName(name)) && now - createdAt > 60_000 : now - createdAt > STALE_AFTER_MS;
    if (abandoned) await directory.removeEntry(name).catch(() => undefined);
  }
}

/** Segura a trava até `release`; o navegador a solta sozinho se a aba fechar. */
function holdLock(name: string): () => void {
  if (typeof navigator === "undefined" || !navigator.locks) return () => undefined;
  let release = () => undefined as void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  void navigator.locks.request(name, () => released).catch(() => undefined);
  return release;
}

export async function createTemporaryOutput(extension: string, maxBytes: number): Promise<TemporaryOutput> {
  const storage = storageManager();
  if (!storage?.getDirectory) throw new UserError("O navegador não oferece armazenamento temporário ampliado.");
  const root = await storage.getDirectory();
  const directory = await root.getDirectoryHandle(DIRECTORY_NAME, { create: true });
  return createTemporaryOutputInDirectory(directory, extension, maxBytes);
}

export async function createTemporaryOutputInDirectory(
  directory: FileSystemDirectoryHandle,
  extension: string,
  maxBytes: number,
): Promise<TemporaryOutput> {
  const safeExtension = /^[a-z0-9]{2,5}$/i.test(extension) ? extension.toLowerCase() : "bin";
  const filename = `job-${Date.now()}-${crypto.randomUUID()}.${safeExtension}`;
  const handle = await directory.getFileHandle(filename, { create: true });
  const fileWritable = await handle.createWritable() as WritableFile;
  const releaseLock = holdLock(lockName(filename));
  let largestEnd = 0;
  let writerSettled = false;
  let cleanupPromise: Promise<void> | null = null;

  const writable = new WritableStream<PositionedChunk>({
    async write(chunk) {
      largestEnd = Math.max(largestEnd, chunk.position + chunk.data.byteLength);
      if (largestEnd > maxBytes) {
        throw new UserError(`O resultado ultrapassou o limite de ${formatLimit(maxBytes)} deste aparelho.`);
      }
      await fileWritable.write(chunk);
    },
    async close() {
      if (writerSettled) return;
      try {
        await fileWritable.close();
      } catch (error) {
        await fileWritable.abort(error).catch(() => undefined);
        throw error;
      } finally {
        writerSettled = true;
      }
    },
    async abort(reason) {
      if (writerSettled) return;
      try {
        await fileWritable.abort(reason);
      } finally {
        writerSettled = true;
      }
    },
  });

  return {
    writable,
    getFile: () => handle.getFile(),
    cleanup: () => {
      cleanupPromise ??= (async () => {
        if (!writerSettled) {
          writerSettled = true;
          await fileWritable.abort(new DOMException("Saída temporária descartada.", "AbortError")).catch(() => undefined);
        }
        await directory.removeEntry(filename).catch(() => undefined);
        releaseLock();
      })();
      return cleanupPromise;
    },
  };
}
