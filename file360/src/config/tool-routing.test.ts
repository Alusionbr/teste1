import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { searchActions } from "./action-search.ts";
import { routeFiles } from "./tool-routing.ts";

const file = (name: string, type = "") => ({ name, type });
const photo = file("foto.jpg", "image/jpeg");
const pdf = file("conta.pdf", "application/pdf");
const video = file("clip.mp4", "video/mp4");

describe("destino dos arquivos", () => {
  it("escolhe pela categoria mesmo com outra aba aberta", () => {
    assert.equal(routeFiles([pdf], "image", false).tool, "pdf");
    assert.equal(routeFiles([pdf], "image", true).tool, "pdf");
    assert.equal(routeFiles([video], "pdf", false).tool, "media");
    assert.equal(routeFiles([file("a.zip")], "image", false).tool, "archive");
  });
  it("respeita a ferramenta escolhida quando ela serve", () => {
    assert.equal(routeFiles([photo], "pdf", true).tool, "pdf");
    assert.equal(routeFiles([photo], "archive", true).tool, "archive");
  });
  it("PDF e foto juntos vão para o PDF", () => {
    assert.equal(routeFiles([pdf, photo], "image", false).tool, "pdf");
  });
  it("explica quando só dá para compactar", () => {
    const unknown = routeFiles([file("texto.docx")], "image", false);
    assert.equal(unknown.tool, "archive");
    assert.match(unknown.notice!, /texto\.docx/);
    assert.match(routeFiles([video, video], "media", true).notice!, /um por vez/);
  });
});

describe("busca por intenção", () => {
  const first = (query: string, files = [] as ReturnType<typeof file>[]) => searchActions(query, files)[0]?.id;
  it("entende frases do dia a dia", () => {
    assert.equal(first("esconder CPF"), "redact-image");
    assert.equal(first("tirar som do vídeo"), "remove-video-audio");
    assert.equal(first("juntar pdf"), "merge-pdf");
    assert.equal(first("foto de iphone"), "heic-to-jpg");
    assert.equal(first("descompactar"), "extract-zip");
  });
  it("só oferece o que serve para o arquivo escolhido", () => {
    assert.ok(searchActions("juntar", [pdf]).every((action) => action.category !== "image"));
  });
  it("não inventa resultado", () => {
    assert.deepEqual(searchActions("xyzxyz"), []);
    assert.deepEqual(searchActions("   "), []);
  });
});
