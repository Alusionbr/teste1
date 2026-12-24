import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const A = "00000000-0000-4000-8000-000000000001", B = "00000000-0000-4000-8000-000000000002";
const H = "00000000-0000-4000-8000-000000000003", R1 = "00000000-0000-4000-8000-000000000004", R2 = "00000000-0000-4000-8000-000000000005";
const ID = "00000000-0000-4000-8000-000000000006";

test("despesa fixa registrada pelo Ajudante não é gerada de novo nem gravada duas vezes", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;`);
  const pasta = new URL("../supabase/migrations/", import.meta.url);
  for (const nome of readdirSync(pasta).filter((item) => item.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(nome, pasta), "utf8"));
  await db.exec(`insert into auth.users values('${A}'),('${B}');insert into fin_homes(id,name,owner_id) values('${H}','Teste','${A}');insert into fin_members(home_id,user_id,display_name,role,permissions) values('${H}','${A}','Admin','admin','{}'),('${H}','${B}','Membro','member','{"entries":true,"payments":true}');`);
  const como = (id) => db.exec(`reset role;set request.jwt.claim.sub='${id}';set role authenticated;`);
  const incluir = (dono, fixa, id = "gen_random_uuid()") => db.exec(`insert into fin_entries(id,home_id,owner_id,shared,description,amount_cents,date,due_date,kind,category,area,status,payment,installments,recurring_id,recurring_month) values(${id},'${H}','${dono}',true,'Fixa',80000,'2026-12-05','2026-12-05','expense','Moradia','household','paid','cash',1,'${fixa}','2026-12')`);
  await como(A);
  await db.exec(`insert into fin_recurring(id,home_id,owner_id,shared,name,amount_cents,category,area,day,start_month) values('${R1}','${H}','${A}',true,'Aluguel',80000,'Moradia','household',5,'2026-12')`);
  await incluir(A, R1, `'${ID}'`);
  // Mesma inclusão reenviada: o banco recusa pela chave, e o app reconhece o nome dela.
  await assert.rejects(incluir(A, R1, `'${ID}'`), /fin_entries_pkey/);
  // Outra pessoa/aparelho respondendo a mesma despesa: recusada pela regra de uma por mês.
  await assert.rejects(incluir(A, R1), /fin_recurring_once/);
  await db.query(`select fin_plan_month('${H}','2026-12')`);
  // Membro da família, com despesa pessoal só dele.
  await como(B);
  await db.exec(`insert into fin_recurring(id,home_id,owner_id,shared,name,amount_cents,category,area,day,start_month) values('${R2}','${H}','${B}',false,'Curso',5000,'Educação','personal',5,'2026-12')`);
  await incluir(B, R2);
  await db.query(`select fin_plan_month('${H}','2026-12')`);
  await db.exec("reset role");
  assert.equal((await db.query("select * from fin_entries")).rows.length, 2);
});
