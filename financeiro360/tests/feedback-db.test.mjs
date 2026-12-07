import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const admin = "00000000-0000-4000-8000-000000000001";
const member = "00000000-0000-4000-8000-000000000002";
const home = "00000000-0000-4000-8000-000000000003";

test("relatos: cada um vê os seus, o administrador vê e resolve todos", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert,delete on storage.objects to authenticated;`);
  for (const file of ["20261004024051_family_app.sql", "20261207120000_family_feedback.sql"])
    await db.exec(readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
  await db.exec(`insert into auth.users values('${admin}'),('${member}');
    insert into fin_homes(id,name,owner_id) values('${home}','Home','${admin}');
    insert into fin_members(home_id,user_id,display_name,role) values
      ('${home}','${admin}','Admin','admin'),('${home}','${member}','Member','member');`);
  const asUser = (id) => db.exec(`reset role; set request.jwt.claim.sub='${id}'; set role authenticated;`);

  await asUser(member);
  await db.exec(`insert into fin_feedback(home_id,owner_id,kind,message,context)
    values('${home}','${member}','problem','O cartão BV mostra a fatura errada','{"page":"cards"}')`);
  await assert.rejects(db.exec(`insert into fin_feedback(home_id,owner_id,message) values('${home}','${admin}','em nome de outro')`));
  await assert.rejects(db.exec(`insert into fin_feedback(home_id,owner_id,message,status) values('${home}','${member}','já resolvido','done')`));
  await db.exec(`update fin_feedback set status='done'`);
  assert.equal((await db.query("select status from fin_feedback")).rows[0].status, "new", "membro não marca como resolvido");

  await asUser(admin);
  await db.exec(`insert into fin_feedback(home_id,owner_id,message) values('${home}','${admin}','Sugestão do admin')`);
  assert.equal((await db.query("select count(*)::int n from fin_feedback")).rows[0].n, 2);
  await db.exec(`update fin_feedback set status='done', resolution='Corrigido na versão nova' where owner_id='${member}'`);

  await asUser(member);
  assert.deepEqual((await db.query("select status, resolution from fin_feedback")).rows,
    [{ status: "done", resolution: "Corrigido na versão nova" }]);
});
