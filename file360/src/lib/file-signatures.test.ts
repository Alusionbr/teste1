import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectPdfEmbeddableImage, jpegOrientation } from "./file-signatures.ts";

describe("assinaturas de imagem", () => {
  it("detecta o conteúdo mesmo quando o nome ou MIME mentem", () => {
    assert.equal(detectPdfEmbeddableImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectPdfEmbeddableImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  });

  it("não classifica bytes desconhecidos", () => {
    assert.equal(detectPdfEmbeddableImage(new Uint8Array([1, 2, 3, 4])), null);
  });
});


describe("orientação da foto", () => {
  const exif = (value: number, little: boolean) => {
    const bytes = new Uint8Array(2 + 2 + 2 + 6 + 8 + 2 + 12);
    const view = new DataView(bytes.buffer);
    view.setUint16(0, 0xffd8);
    view.setUint16(2, 0xffe1);
    view.setUint16(4, bytes.length - 4);
    view.setUint32(6, 0x45786966);
    view.setUint16(12, little ? 0x4949 : 0x4d4d);
    view.setUint16(14, 42, little);
    view.setUint32(16, 8, little);
    view.setUint16(20, 1, little);
    view.setUint16(22, 0x0112, little);
    view.setUint16(24, 3, little);
    view.setUint32(26, 1, little);
    view.setUint16(30, value, little);
    return bytes;
  };
  it("lê o EXIF nas duas ordens de bytes", () => {
    assert.equal(jpegOrientation(exif(6, true)), 6);
    assert.equal(jpegOrientation(exif(8, false)), 8);
  });
  it("assume normal quando falta ou está quebrado", () => {
    assert.equal(jpegOrientation(exif(99, true)), 1);
    assert.equal(jpegOrientation(new Uint8Array([0xff, 0xd8])), 1);
    assert.equal(jpegOrientation(exif(6, true).slice(0, 24)), 1);
  });
});
