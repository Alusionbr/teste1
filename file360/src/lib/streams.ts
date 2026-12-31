import { UserError } from "./errors.ts";

const BLOCK_BYTES = 32 * 1024 * 1024;

export async function streamToBlobWithLimit(
  stream: ReadableStream<Uint8Array>,
  limit: number,
  signal?: AbortSignal,
  type = "application/octet-stream",
): Promise<Blob> {
  if (!Number.isFinite(limit) || limit < 0) throw new UserError("O limite de saída é inválido.");
  const reader = stream.getReader();
  // Junta em blocos: o navegador pode levar um Blob para o disco, mas não uma
  // lista de pedaços presa na memória da página.
  let chunks: ArrayBuffer[] = [];
  const blocks: Blob[] = [];
  let pending = 0;
  let total = 0;
  const abortRead = () => void reader.cancel(signal?.reason).catch(() => undefined);
  signal?.addEventListener("abort", abortRead, { once: true });

  try {
    while (true) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      const { value, done } = await reader.read();
      if (signal?.aborted) throw signal.reason ?? new DOMException("Processamento cancelado.", "AbortError");
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        throw new UserError("A saída ultrapassou o limite local permitido.");
      }
      const copy = new Uint8Array(value.byteLength);
      copy.set(value);
      chunks.push(copy.buffer);
      pending += value.byteLength;
      if (pending >= BLOCK_BYTES) {
        blocks.push(new Blob(chunks));
        chunks = [];
        pending = 0;
      }
    }
    return new Blob([...blocks, ...chunks], { type });
  } finally {
    signal?.removeEventListener("abort", abortRead);
    if (signal?.aborted || total > limit) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
