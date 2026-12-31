import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findToolAction, isToolActionAvailable, isToolActionSuggested, TOOL_ACTIONS } from "./tool-actions.ts";

describe("catálogo de ações", () => {
  it("mantém ids e rotas únicos", () => {
    assert.equal(new Set(TOOL_ACTIONS.map((action) => action.id)).size, TOOL_ACTIONS.length);
    const routes = TOOL_ACTIONS.flatMap((action) => action.route ? [`${action.route.group}/${action.route.slug}`] : []);
    assert.equal(new Set(routes).size, routes.length);
  });

  it("não oferece ações incompatíveis com a entrada", () => {
    const removeAudio = findToolAction("remove-video-audio")!;
    assert.equal(isToolActionAvailable(removeAudio, [{ name: "clip.mp4", type: "video/mp4" }]), true);
    assert.equal(isToolActionAvailable(removeAudio, [{ name: "voz.mp3", type: "audio/mpeg" }]), false);
  });

  it("não sugere HEIC para quem já tem um JPG", () => {
    const heic = findToolAction("heic-to-jpg")!;
    assert.equal(isToolActionSuggested(heic, [{ name: "foto.jpg", type: "image/jpeg" }]), false);
    assert.equal(isToolActionSuggested(heic, [{ name: "IMG_1.HEIC", type: "" }]), true);
  });

  it("destaca pelo menos um objetivo por categoria", () => {
    const featured = TOOL_ACTIONS.filter((action) => action.featured);
    assert.deepEqual(new Set(featured.map((action) => action.category)), new Set(["image", "pdf", "media", "archive"]));
    assert.ok(featured.length <= 10);
  });
});
