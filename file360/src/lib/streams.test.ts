import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { streamToBlobWithLimit } from "./streams.ts";

function chunks(...values: number[][]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      values.forEach((value) => controller.enqueue(new Uint8Array(value)));
      controller.close();
    },
  });
}

describe("streamToBlobWithLimit", () => {
  it("aceita saída igual ao limite", async () => {
    const blob = await streamToBlobWithLimit(chunks([1, 2], [3, 4]), 4);
    assert.equal(blob.size, 4);
  });

  it("junta em blocos sem trocar a ordem", async () => {
    const block = 20 * 1024 * 1024;
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        if (sent > 4) controller.close();
        else controller.enqueue(new Uint8Array(block).fill(sent));
      },
    });
    const bytes = new Uint8Array(await (await streamToBlobWithLimit(stream, block * 4)).arrayBuffer());
    assert.deepEqual([0, 1, 2, 3].map((index) => bytes[index * block]), [1, 2, 3, 4]);
    assert.equal(bytes.length, block * 4);
  });

  it("interrompe quando os bytes reais excedem o limite", async () => {
    await assert.rejects(
      streamToBlobWithLimit(chunks([1, 2, 3], [4]), 3),
      /ultrapassou o limite local/,
    );
  });

  it("interrompe a leitura ao cancelar", async () => {
    const abort = new AbortController();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]));
      },
    });
    const pending = streamToBlobWithLimit(stream, 10, abort.signal);
    abort.abort(new DOMException("cancelado", "AbortError"));
    await assert.rejects(pending, (error: unknown) => error instanceof DOMException && error.name === "AbortError");
  });
});
