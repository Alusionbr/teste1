import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { A4, placeImageOnPage } from "./pdf-layout.ts";
import { keepRange, movePage, pagePositions, toOrganizerPages } from "./pdf-pages.ts";

describe("imagem na página", () => {
  it("A4 automático acompanha a foto e fica dentro da margem", () => {
    for (const [width, height] of [[4000, 3000], [3000, 4000]]) {
      const page = placeImageOnPage(width, height, { size: "a4", orientation: "auto", marginMm: 10 });
      assert.equal(page.pageWidth > page.pageHeight, width > height);
      assert.ok(page.x >= 28.3 && page.y >= 28.3);
      assert.ok(Math.abs(page.width / page.height - width / height) < 1e-6);
    }
  });
  it("orientação escolhida vale mais que a da foto", () => {
    const page = placeImageOnPage(4000, 3000, { size: "a4", orientation: "portrait", marginMm: 0 });
    assert.equal(page.pageWidth, A4.width);
  });
  it("tamanho da imagem não amplia foto pequena", () => {
    const page = placeImageOnPage(100, 50, { size: "image", orientation: "auto", marginMm: 0 });
    assert.deepEqual([page.pageWidth, page.pageHeight], [100, 50]);
  });
});

describe("organizador de páginas", () => {
  const pages = toOrganizerPages([0, 1, 2, 3].map((page) => ({ file: 0, page, rotate: 0 })));
  const order = (list: typeof pages) => list.filter((page) => !page.excluded).map((page) => page.page);
  it("move sem alterar a lista original e ignora posição inválida", () => {
    assert.deepEqual(order(movePage(pages, 0, 2)), [1, 2, 0, 3]);
    assert.deepEqual(order(pages), [0, 1, 2, 3]);
    assert.equal(movePage(pages, 0, -1), pages);
  });
  it("mantém o intervalo na ordem escrita e guarda o resto", () => {
    const kept = keepRange(pages, "3, 1-2");
    assert.deepEqual(order(kept), [2, 0, 1]);
    assert.equal(kept.length, 4);
    assert.equal(kept[3].excluded, true);
  });
  it("numera só o que vai para o PDF", () => {
    assert.deepEqual(pagePositions(pages.map((page) => ({ ...page, excluded: page.page === 1 }))), [1, null, 2, 3]);
  });
  it("recusa página que não existe", () => {
    assert.throws(() => keepRange(pages, "9"));
  });
});
