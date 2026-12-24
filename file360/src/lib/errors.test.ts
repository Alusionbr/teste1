import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { friendlyError, isAbort, UserError } from "./errors.ts";

describe("mensagens de erro", () => {
  it("mostra a mensagem escrita para a pessoa", () => {
    assert.equal(friendlyError(new UserError("Escolha um PDF."), "padrão"), "Escolha um PDF.");
  });
  it("traduz falhas conhecidas das bibliotecas", () => {
    assert.match(friendlyError(new Error("The source image could not be decoded."), "x"), /imagem válida/);
    assert.match(friendlyError(new Error("Failed to parse PDF document"), "x"), /PDF válido/);
    assert.match(friendlyError(new DOMException("cheio", "QuotaExceededError"), "x"), /espaço livre/);
  });
  it("não vaza texto técnico desconhecido", () => {
    assert.equal(friendlyError(new TypeError("a.b is not a function"), "Não deu certo."), "Não deu certo.");
    assert.equal(friendlyError("qualquer", "Não deu certo."), "Não deu certo.");
  });
  it("reconhece cancelamento", () => {
    assert.equal(isAbort(new DOMException("x", "AbortError")), true);
    assert.equal(isAbort(new Error("AbortError")), false);
  });
});
