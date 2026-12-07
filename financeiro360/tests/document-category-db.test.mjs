import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("categorias preservam documentos existentes e rejeitam valores inválidos", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec("create table public.fin_documents (id integer primary key); insert into public.fin_documents values (1)");
  await db.exec(readFileSync(new URL("../supabase/migrations/20261207134637_document_category.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/20261207135341_document_subcategory.sql", import.meta.url), "utf8"));
  assert.equal((await db.query("select category from public.fin_documents where id = 1")).rows[0].category, null);
  await db.query("insert into public.fin_documents (id, category) values (2, $1)", ["Empréstimos"]);
  assert.equal((await db.query("select category from public.fin_documents where id = 2")).rows[0].category, "Empréstimos");
  await db.query("update public.fin_documents set subcategory = $1 where id = 2", ["Financiamento"]);
  assert.equal((await db.query("select subcategory from public.fin_documents where id = 2")).rows[0].subcategory, "Financiamento");
  assert.equal((await db.query("select subcategory from public.fin_documents where id = 1")).rows[0].subcategory, null);
  await assert.rejects(db.query("insert into public.fin_documents (id, category) values (3, $1)", ["  "]));
});
