import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { audioGainAt, formatTimecode, hasAudioEffects, planBitrate, planVideoFrame } from "./media-tools.ts";
import { parseTimecode } from "./ranges.ts";

const base = { rotate: 0 as const, mode: "cover" as const, focal: 0.5, maxEdge: 1920 };

describe("enquadramento de vídeo", () => {
  it("sem proporção mantém o quadro e respeita o giro", () => {
    const plan = planVideoFrame(1920, 1080, { ...base, rotate: 90 });
    assert.deepEqual([plan.width, plan.height, plan.crop], [1080, 1920, undefined]);
  });
  it("preencher usa o ponto focal", () => {
    const at = (focal: number) => planVideoFrame(1920, 1080, { ...base, aspect: 9 / 16, focal }).crop!.left;
    assert.equal(at(0), 0);
    assert.equal(at(1), 1920 - 608);
    assert.ok(at(0.5) > at(0) && at(0.5) < at(1));
  });
  it("encaixar não corta nada", () => {
    const plan = planVideoFrame(1920, 1080, { ...base, aspect: 1, mode: "contain" });
    assert.equal(plan.crop, undefined);
    assert.deepEqual([plan.width, plan.height, plan.fit], [1920, 1920, "contain"]);
  });
});

describe("áudio", () => {
  it("entrada e saída suaves no trecho cortado", () => {
    const effects = { volume: 2, fadeIn: 1, fadeOut: 2 };
    assert.equal(audioGainAt(0, 10, effects), 0);
    assert.equal(audioGainAt(0.5, 10, effects), 1);
    assert.equal(audioGainAt(5, 10, effects), 2);
    assert.equal(audioGainAt(9, 10, effects), 1);
    assert.equal(audioGainAt(10, 10, effects), 0);
  });
  it("só processa quando algo mudou", () => {
    assert.equal(hasAudioEffects({ volume: 1, fadeIn: 0, fadeOut: 0 }), false);
    assert.equal(hasAudioEffects({ volume: 0.5, fadeIn: 0, fadeOut: 0 }), true);
  });
});

describe("tamanho máximo do vídeo", () => {
  it("a soma cabe no limite com folga", () => {
    const bytes = 16 * 1024 * 1024;
    const plan = planBitrate(bytes, 60, true);
    assert.ok(((plan.video + plan.audio) * 60) / 8 < bytes);
  });
  it("não gasta mais que o original", () => {
    assert.ok(planBitrate(100 * 1024 * 1024, 10, true, 1_000_000).video < 1_000_000);
  });
  it("recusa um alvo impossível em vez de gerar um vídeo ilegível", () => {
    assert.throws(() => planBitrate(1024 * 1024, 600, true), /trecho menor/);
  });
});

describe("tempo", () => {
  it("escreve no formato que o campo lê de volta", () => {
    assert.equal(formatTimecode(83.5), "1:23.5");
    for (const value of [0, 5, 59.99, 60, 100, 600, 3600, 3725.25]) assert.equal(parseTimecode(formatTimecode(value)), value);
  });
});
