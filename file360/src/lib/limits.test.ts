import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitPixels } from "./image-tools.ts";
import { formatLimit, formatMinutes, limitsFor, mediaOutputBudget, profileFor } from "./limits.ts";

const MB = 1024 * 1024;
const windows = { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", deviceMemory: 8 };
const android = { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile", deviceMemory: 8 };
const iphone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1" };
const ipad = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", maxTouchPoints: 5 };
const mac = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", maxTouchPoints: 0 };

describe("limites por aparelho", () => {
  it("celular e computador fraco usam o perfil moderado", () => {
    for (const device of [android, iphone, ipad, { ...windows, deviceMemory: 4 }]) assert.equal(profileFor(device), "compact");
  });
  it("computador comum usa o perfil folgado, mesmo sem informar a memória", () => {
    assert.equal(profileFor(windows), "roomy");
    assert.equal(profileFor(mac), "roomy");
  });
  it("aceita a foto de 48 MP do iPhone, mas respeita o canvas do iOS", () => {
    const limits = limitsFor(iphone);
    assert.ok(limits.imagePixels >= 8064 * 6048);
    const size = fitPixels({ width: 8064, height: 6048 }, limits.outputPixels);
    assert.ok(size.width * size.height <= 16_777_216);
    assert.ok(Math.abs(size.width / size.height - 4 / 3) < 0.001);
  });
  it("o ZIP de todos os resultados sempre cabe no limite do ZIP", () => {
    for (const device of [windows, android]) {
      const limits = limitsFor(device);
      assert.ok(limits.batchOutputBytes <= limits.archiveBytes && limits.pdfOutputBytes <= limits.archiveBytes);
      assert.ok(limits.batchCount <= limits.archiveEntries && limits.pdfPages <= limits.archiveEntries);
    }
  });
});

describe("espaço para o resultado de mídia", () => {
  const limits = limitsFor(windows);
  it("usa o disco conforme o espaço livre, sem exigir o máximo", () => {
    assert.deepEqual(mediaOutputBudget(limits, 1000 * MB), { bytes: 900 * MB, toDisk: true });
    assert.equal(mediaOutputBudget(limits, 1e12).bytes, limits.mediaBytes);
  });
  it("cai para a memória sem disco ou com quase nada livre", () => {
    assert.deepEqual(mediaOutputBudget(limits, 0), { bytes: limits.mediaMemoryBytes, toDisk: false });
    assert.equal(mediaOutputBudget(limits, 50 * MB).toDisk, false);
  });
});

describe("texto do limite", () => {
  it("é curto e em português", () => {
    assert.equal(formatLimit(500 * MB), "500 MB");
    assert.equal(formatLimit(2048 * MB), "2 GB");
    assert.equal(formatLimit(1536 * MB), "1,5 GB");
    assert.equal(formatMinutes(10_800), "3 h");
    assert.equal(formatMinutes(1200), "20 min");
  });
});
