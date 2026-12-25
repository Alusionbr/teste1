import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const A = "00000000-0000-4000-8000-000000000001", B = "00000000-0000-4000-8000-000000000002";
const H = "00000000-0000-4000-8000-000000000003", C = "00000000-0000-4000-8000-000000000004";
const uid = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
const NOVA = "20261225120000_card_refund_expected_income_history.sql";
const pasta = new URL("../supabase/migrations/", import.meta.url);
const sql = (nome, base = pasta) => readFileSync(new URL(nome, base), "utf8");
const seguranca = (nome) => sql(nome, new URL("../supabase/seguranca/", import.meta.url));

test("a etapa só acrescenta: nada que já existia muda, e dá para voltar", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;`);
  for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".sql") && n < NOVA).sort()) await db.exec(sql(nome));
  const como = (id) => db.exec(`reset role;set request.jwt.claim.sub='${id}';set role authenticated;`);
  const dono = () => db.exec("reset role;set request.jwt.claim.sub=''");
  const linhas = async (q) => (await db.query(q)).rows;
  const incluir = (o) => {
    const e = { home_id: H, owner_id: A, shared: true, description: "Teste", amount_cents: 1000, date: "2026-12-05",
      kind: "expense", category: "Outros", area: "household", status: "paid", payment: "cash", ...o };
    return db.query(`insert into fin_entries(${Object.keys(e)}) values(${Object.keys(e).map((_, i) => "$" + (i + 1))})`, Object.values(e));
  };
  await db.exec(`insert into auth.users values('${A}'),('${B}');insert into fin_homes(id,name,owner_id) values('${H}','Teste','${A}');insert into fin_members(home_id,user_id,display_name,role,permissions) values('${H}','${A}','Admin','admin','{}'),('${H}','${B}','Membro','member','{"entries":true,"payments":true,"cards":true}');`);
  await como(A);
  await db.exec(`insert into fin_cards(id,home_id,owner_id,shared,name,closing_day,due_day) values('${C}','${H}','${A}',true,'Cartão',10,17);
    insert into fin_accounts(id,home_id,owner_id,shared,name,area,opening_cents,balance_date) values('${uid(50)}','${H}','${A}',true,'Conta','household',100000,'2026-12-01'),('${uid(51)}','${H}','${A}',true,'Outra','household',5000,'2026-12-01');
    insert into fin_debts(id,home_id,owner_id,shared,name,creditor,balance_cents,area) values('${uid(52)}','${H}','${A}',true,'Dívida','Banco',90000,'household');
    insert into fin_recurring(id,home_id,owner_id,shared,name,amount_cents,category,area,day,start_month) values('${uid(60)}','${H}','${A}',true,'Aluguel',80000,'Moradia','household',5,'2026-12');`);
  await incluir({ id: uid(1), account_id: uid(50) });
  await incluir({ id: uid(2), payment: "card", card_id: C, installments: 3 });
  await incluir({ id: uid(3), kind: "income", account_id: uid(50) });
  await incluir({ id: uid(4), kind: "transfer", account_id: uid(50), target_account_id: uid(51) });
  await incluir({ id: uid(5), kind: "card_payment", card_id: C, invoice_month: "2026-12", account_id: uid(50) });
  await incluir({ id: uid(6), kind: "debt_payment", debt_id: uid(52), account_id: uid(50) });
  await incluir({ id: uid(7), status: "pending", due_date: "2026-12-20" });
  await db.query(`select fin_plan_month('${H}','2026-12')`);
  await como(B);
  await incluir({ id: uid(8), owner_id: B, area: "personal", shared: false, description: "Presente surpresa" });
  await db.exec(`insert into fin_recurring(id,home_id,owner_id,shared,name,amount_cents,category,area,day,start_month) values('${uid(61)}','${H}','${B}',false,'Curso',5000,'Educação','personal',5,'2027-01')`);

  const retrato = async () => {
    await dono();
    const tabelas = (await linhas("select tablename from pg_tables where schemaname='public' and tablename like 'fin\\_%' order by 1")).map((r) => r.tablename);
    const r = {};
    for (const nome of tabelas) r[nome] = (await linhas(`select to_jsonb(x) j from public.${nome} x order by to_jsonb(x)::text`)).map((l) => l.j);
    return r;
  };
  const saldos = async () => { await como(A); return linhas(`select id,current_balance_cents from fin_account_overview('${H}') order by id`); };
  const antes = await retrato(), saldosAntes = await saldos();
  assert.equal(antes.fin_entries.length, 9);

  // A falha antiga: uma fixa pessoal de outra pessoa derruba a geração de janeiro inteira.
  await assert.rejects(db.query(`select fin_plan_month('${H}','2027-01')`), /row-level security/);

  await dono();
  await db.exec(seguranca("1-copia.sql"));
  await assert.rejects(db.exec(seguranca("1-copia.sql")), /already exists/, "nunca troca uma cópia existente");
  await db.exec("rollback");
  await db.exec(sql(NOVA));
  const conferencia = (await db.exec(seguranca("2-conferir.sql"))).at(-1).rows;
  assert.equal(conferencia.length, Object.keys(antes).length, "todas as tabelas foram copiadas");
  for (const l of conferencia) assert.deepEqual([l.diferentes, l.sumiram].map(Number), [0, 0], l.tabela);
  assert.equal(Number(conferencia.find((l) => l.tabela === "fin_entries").na_copia), 9);
  assert.deepEqual(await saldos(), saldosAntes);
  await assert.rejects(db.query("select * from fin_copia_20261225.fin_entries"), /permission denied/, "o app não lê a cópia");

  await t.test("geração do mês pula o que é privado de outra pessoa", async () => {
    await como(A);
    await db.exec(`insert into fin_recurring(id,home_id,owner_id,shared,name,amount_cents,category,area,day,start_month,kind) values('${uid(62)}','${H}','${A}',true,'Salário',500000,'Salário','household',31,'2027-02','income')`);
    assert.equal((await linhas(`select fin_plan_month('${H}','2027-01') n`))[0].n, 1);
    assert.equal((await linhas(`select fin_plan_month('${H}','2027-02') n`))[0].n, 2);
    const [salario] = await linhas(`select kind,status,date::text d from fin_entries where recurring_id='${uid(62)}'`);
    assert.deepEqual(salario, { kind: "income", status: "pending", d: "2027-02-28" });
    await como(B);
    assert.equal((await linhas(`select fin_plan_month('${H}','2027-01') n`))[0].n, 1, "a própria pessoa gera a dela");
  });

  await t.test("estorno e crédito exigem cartão e fatura, e não mexem no saldo", async () => {
    const base = await saldos();
    await incluir({ id: uid(20), kind: "card_refund", payment: "card", card_id: C, invoice_month: "2027-01" });
    await incluir({ id: uid(21), kind: "card_credit", payment: "card", card_id: C, invoice_month: "2027-01", source_ref: `credito:${C}:2026-12` });
    await assert.rejects(incluir({ kind: "card_credit", payment: "card", card_id: C, invoice_month: "2027-02", source_ref: `credito:${C}:2026-12` }), /fin_card_credit_once/);
    await assert.rejects(incluir({ kind: "card_refund", payment: "card", card_id: C }), /card_return_check/);
    await assert.rejects(incluir({ kind: "card_refund", payment: "cash", card_id: C, invoice_month: "2027-01" }), /card_return_check/);
    await assert.rejects(incluir({ kind: "income", payment: "card", card_id: C }), /fin_entries_check/);
    await assert.rejects(incluir({ invoice_debt: true }), /invoice_debt_check/);
    assert.deepEqual(await saldos(), base);
  });

  await t.test("edição ao mesmo tempo: a segunda gravação não encontra a versão antiga", async () => {
    await como(A);
    const um = await db.query(`update fin_entries set description='Um' where id='${uid(1)}' and updated_at is null returning updated_at::text u`);
    assert.equal(um.rows.length, 1);
    assert.equal((await db.query(`update fin_entries set description='Dois' where id='${uid(1)}' and updated_at is null returning id`)).rows.length, 0);
    assert.equal((await db.query(`update fin_entries set description='Dois' where id='${uid(1)}' and updated_at='${um.rows[0].u}' returning id`)).rows.length, 1);
  });

  await t.test("histórico guarda antes e depois sem revelar gasto pessoal", async () => {
    const historico = (id) => linhas(`select action,before->>'description' de,after->>'description' para,actor_id from fin_entry_history where entry_id='${id}' order by created_at`);
    assert.deepEqual((await historico(uid(1))).map((h) => [h.de, h.para, h.actor_id]), [["Teste", "Um", A], ["Um", "Dois", A]]);
    await como(B);
    await db.exec(`update fin_entries set amount_cents=2000 where id='${uid(8)}';update fin_entries set shared=true where id='${uid(8)}'`);
    assert.equal((await historico(uid(8))).length, 2);
    await como(A);
    assert.equal((await historico(uid(8))).length, 0, "nem depois de compartilhado o passado privado aparece");
    await assert.rejects(db.exec("delete from fin_entry_history"), /permission denied/);
    await assert.rejects(db.exec("update fin_entry_history set action='DELETE'"), /permission denied/);
    await db.exec(`delete from fin_entries where id='${uid(7)}'`);
    assert.equal((await historico(uid(7))).at(-1).action, "DELETE");
  });

  await t.test("voltar tira só o que é novo e guarda uma cópia", async () => {
    await como(A);
    await db.exec(`update fin_entries set invoice_debt=true where id='${uid(2)}'`);
    await dono();
    const meio = (await linhas("select to_jsonb(e)-'updated_at'-'invoice_debt' j from fin_entries e where kind not in ('card_refund','card_credit') order by id")).map((l) => l.j);
    await db.exec(seguranca("3-voltar.sql"));
    const depois = (await linhas("select to_jsonb(e) j from fin_entries e order by id")).map((l) => l.j);
    const semLigacao = (l) => l.recurring_id === uid(62) ? { ...l, recurring_id: null, recurring_month: null } : l;
    assert.deepEqual(depois, meio.map(semLigacao));
    assert.equal((await linhas("select * from fin_copia_20261225.volta_lancamentos")).length, 4);
    // O que ninguém mexeu está idêntico ao retrato de antes da migração.
    const mexidos = [uid(1), uid(7), uid(8)];
    for (const linha of antes.fin_entries.filter((l) => !mexidos.includes(l.id))) assert.deepEqual(depois.find((l) => l.id === linha.id), linha);
    const colunas = await linhas("select column_name from information_schema.columns where table_schema='public' and table_name='fin_entries' and column_name in ('updated_at','invoice_debt')");
    assert.equal(colunas.length, 0);
    await como(A);
    await incluir({ id: uid(30) });
    await assert.rejects(incluir({ kind: "card_refund", payment: "card", card_id: C, invoice_month: "2027-01" }), /check/);
    await dono();
    await db.exec(sql(NOVA));
  });
});
