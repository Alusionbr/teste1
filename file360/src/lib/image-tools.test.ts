import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  centeredCrop, fitWithin, flipRect, FULL_RECT, moveRect, orientedSize, planMontage,
  rectFromPoints, rectToPixels, redactionPixels, resizeRect, rotateRectClockwise, searchTargetSize,
} from "./image-tools.ts";

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`);

describe("recorte de imagem", () => {
  it("centraliza a proporção sem sair da imagem", () => {
    const size = { width: 1600, height: 1200 };
    assert.deepEqual(rectToPixels(centeredCrop(size, 1), size), { x: 200, y: 0, width: 1200, height: 1200 });
    assert.deepEqual(rectToPixels(centeredCrop(size, 16 / 9), size), { x: 0, y: 150, width: 1600, height: 900 });
  });
  it("troca largura e altura ao deitar a foto", () => {
    assert.deepEqual(orientedSize(1600, 1200, 90), { width: 1200, height: 1600 });
    assert.deepEqual(orientedSize(1600, 1200, 180), { width: 1600, height: 1200 });
  });
  it("quatro giros e dois espelhamentos voltam ao começo", () => {
    const rect = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    let turned = rect;
    for (let turn = 0; turn < 4; turn += 1) turned = rotateRectClockwise(turned);
    const flipped = flipRect(flipRect(rect));
    for (const key of ["x", "y", "width", "height"] as const) {
      near(turned[key], rect[key]);
      near(flipped[key], rect[key]);
    }
  });
  it("mover e redimensionar respeitam as bordas e a proporção", () => {
    assert.deepEqual(moveRect({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, 1, -1), { x: 0.5, y: 0, width: 0.5, height: 0.5 });
    const free = resizeRect({ x: 0.2, y: 0.2, width: 0.4, height: 0.4 }, "se", 5, 5);
    near(free.x + free.width, 1);
    near(free.y + free.height, 1);
    const locked = resizeRect({ x: 0.2, y: 0.2, width: 0.4, height: 0.4 }, "nw", -0.1, 0, 1);
    near(locked.width, locked.height);
    near(locked.x + locked.width, 0.6);
  });
  it("aceita arrastar em qualquer direção e prende fora da área", () => {
    assert.deepEqual(rectFromPoints(0.8, 2, 0.3, -1), { x: 0.3, y: 0, width: 0.5, height: 1 });
  });
  it("não amplia sem pedido", () => {
    assert.deepEqual(fitWithin({ width: 800, height: 600 }, { width: 1920, height: 1920 }), { width: 800, height: 600 });
    assert.deepEqual(fitWithin({ width: 800, height: 600 }, { width: 1600 }, true), { width: 1600, height: 1200 });
  });
});

describe("ocultação", () => {
  it("cobre sempre a mais, nunca a menos", () => {
    const covered = redactionPixels({ x: 0.1005, y: 0.1005, width: 0.2, height: 0.2 }, FULL_RECT, { width: 333, height: 333 })!;
    assert.ok(covered.x <= 0.1005 * 333);
    assert.ok(covered.x + covered.width >= 0.3005 * 333);
  });
  it("acompanha o recorte e some quando fica fora dele", () => {
    const crop = { x: 0.5, y: 0, width: 0.5, height: 1 };
    assert.equal(redactionPixels({ x: 0, y: 0, width: 0.2, height: 0.2 }, crop, { width: 100, height: 100 }), null);
    assert.deepEqual(redactionPixels({ x: 0.5, y: 0, width: 0.25, height: 0.5 }, crop, { width: 100, height: 100 }), { x: 0, y: 0, width: 51, height: 51 });
  });
});

describe("montagem", () => {
  const sizes = [{ width: 100, height: 100 }, { width: 200, height: 100 }, { width: 100, height: 50 }];
  it("empilha sem deformar", () => {
    const plan = planMontage(sizes, "vertical", 10);
    assert.deepEqual([plan.width, plan.height], [100, 220]);
    plan.cells.forEach((cell, index) => near(cell.width / cell.height, sizes[index].width / sizes[index].height));
  });
  it("centraliza a última imagem sozinha da grade", () => {
    const plan = planMontage(sizes, "grid", 0);
    assert.equal(plan.cells[2].x, 50);
  });
  it("respeita o teto de memória", () => {
    const plan = planMontage(Array.from({ length: 10 }, () => ({ width: 6000, height: 4000 })), "vertical", 0);
    assert.ok(plan.width * plan.height <= 12_100_000 && plan.height <= 8192);
  });
});

describe("tamanho máximo da imagem", () => {
  const encoder = (pixels: number) => {
    const calls: Array<[number, number]> = [];
    return { calls, encode: async (scale: number, quality: number) => { calls.push([scale, quality]); return { size: pixels * scale * scale * quality }; } };
  };
  it("para na primeira tentativa quando já cabe", async () => {
    const { calls, encode } = encoder(100);
    assert.equal((await searchTargetSize(encode, 1000)).reached, true);
    assert.equal(calls.length, 1);
  });
  it("nunca devolve maior que o alvo dizendo que coube", async () => {
    for (const target of [900, 500, 200, 50]) {
      const { calls, encode } = encoder(1000);
      const found = await searchTargetSize(encode, target);
      assert.equal(found.reached, true);
      assert.ok(found.result.size <= target);
      assert.ok(calls.length <= 8);
    }
  });
  it("assume quando não consegue e devolve o menor", async () => {
    let count = 0;
    const found = await searchTargetSize(async () => ({ size: 1000 - (count += 1) }), 10);
    assert.equal(found.reached, false);
    assert.equal(found.result.size, 1000 - count);
    assert.ok(count <= 8);
  });
});
