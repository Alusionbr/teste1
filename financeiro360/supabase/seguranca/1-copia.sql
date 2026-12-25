-- Passo 1, ANTES da migração: copia todas as tabelas fin_* para uma gaveta fechada.
-- A gaveta não é exposta pela API e ninguém do app consegue ler: só quem administra o banco.
-- Se a gaveta já existir, o comando para com erro, para nunca trocar uma cópia boa.
begin;
create schema fin_copia_20261225;
revoke all on schema fin_copia_20261225 from public, anon, authenticated;
do $$ declare t text; begin
  -- Trava gravações durante a cópia: todas as tabelas ficam do mesmo instante.
  for t in select tablename from pg_tables where schemaname='public' and tablename like 'fin\_%' order by 1 loop
    execute format('lock table public.%I in share mode', t);
  end loop;
  for t in select tablename from pg_tables where schemaname='public' and tablename like 'fin\_%' order by 1 loop
    execute format('create table fin_copia_20261225.%I as table public.%I', t, t);
    execute format('alter table fin_copia_20261225.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema fin_copia_20261225 from public, anon, authenticated;
commit;
