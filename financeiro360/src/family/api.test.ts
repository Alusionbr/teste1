import assert from "node:assert/strict";
import { test } from "node:test";
import { isNetworkError } from "./api.ts";

test("falha de transporte não é confundida com recusa do banco", () => {
  for (const error of [
    { message: "TypeError: Failed to fetch", code: "" }, { message: "TypeError: NetworkError when attempting to fetch resource." },
    { message: "TypeError: Load failed" }, { name: "AuthRetryableFetchError", status: 0 }, { status: 503 }, { status: 429 },
  ]) assert.equal(isNetworkError(error), true, JSON.stringify(error));
  for (const error of [
    { code: "42501", message: "permission denied" }, { code: "23505", message: "duplicate key" },
    { name: "AuthSessionMissingError", status: 400, message: "Auth session missing!" }, { status: 403, message: "invalid JWT" },
  ]) assert.equal(isNetworkError(error), false, JSON.stringify(error));
});
