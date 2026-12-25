-- Caminho de volta: desfaz a migração 20261225120000 sem apagar o que foi lançado antes ou depois.
-- O que a versão anterior não entende (estorno, crédito, receita fixa, marca de dívida, histórico)
-- vai para a gaveta fin_copia_20261225, em tabelas "volta_*", para poder ser lançado de outro jeito.
-- Ordem: primeiro publicar a versão anterior do app, depois rodar este arquivo inteiro.
begin;
lock table public.fin_entries, public.fin_recurring in access exclusive mode;
create table fin_copia_20261225.volta_lancamentos as
  select * from public.fin_entries where kind in ('card_refund','card_credit') or invoice_debt
    or recurring_id in (select id from public.fin_recurring where kind='income');
create table fin_copia_20261225.volta_fixas as select * from public.fin_recurring where kind='income';
create table fin_copia_20261225.volta_historico as table public.fin_entry_history;
create table fin_copia_20261225.volta_comprovantes as
  select id, entry_id from public.fin_documents where entry_id in
    (select id from public.fin_entries where kind in ('card_refund','card_credit'));
do $$ declare t text; begin
  foreach t in array array['volta_lancamentos','volta_fixas','volta_historico','volta_comprovantes'] loop
    execute format('alter table fin_copia_20261225.%I enable row level security', t);
    execute format('revoke all on fin_copia_20261225.%I from public, anon, authenticated', t);
  end loop;
end $$;

drop trigger history on public.fin_entries;
drop trigger touch on public.fin_entries;
alter table public.fin_entries disable trigger user;
alter table public.fin_recurring disable trigger user;
alter table public.fin_documents disable trigger user;
-- O comprovante de um estorno continua guardado, só deixa de estar ligado a ele.
update public.fin_documents set entry_id=null where id in (select id from fin_copia_20261225.volta_comprovantes);
delete from public.fin_entries where kind in ('card_refund','card_credit');
-- A receita já gerada continua lançada; só perde a ligação com a receita fixa.
update public.fin_entries set recurring_id=null, recurring_month=null
  where recurring_id in (select id from public.fin_recurring where kind='income');
delete from public.fin_recurring where kind='income';
alter table public.fin_entries enable trigger user;
alter table public.fin_recurring enable trigger user;
alter table public.fin_documents enable trigger user;

drop function fin_private.record_entry_history();
drop function fin_private.touch_entry();
drop table public.fin_entry_history;
drop index public.fin_card_credit_once;
alter table public.fin_entries drop constraint fin_entries_card_return_check;
alter table public.fin_entries drop constraint fin_entries_invoice_debt_check;
alter table public.fin_entries drop constraint fin_entries_check;
alter table public.fin_entries add constraint fin_entries_check
  check (payment <> 'card' or (kind = 'expense' and card_id is not null));
alter table public.fin_entries drop constraint fin_entries_kind_check;
alter table public.fin_entries add constraint fin_entries_kind_check
  check (kind in ('expense','income','transfer','card_payment','debt_payment'));
alter table public.fin_entries drop column updated_at;
alter table public.fin_entries drop column invoice_debt;
alter table public.fin_recurring drop column kind;

create or replace function public.fin_plan_month(h uuid,m text)
returns int language plpgsql security invoker set search_path=''
as $$
declare count_inserted int;
begin
  if m !~ '^\d{4}-(0[1-9]|1[0-2])$' or not fin_private.allowed(h,'entries') then
    raise exception 'Invalid month or permission';
  end if;
  insert into public.fin_entries(home_id,owner_id,shared,description,amount_cents,date,due_date,kind,category,area,status,payment,recurring_id,recurring_month)
  select r.home_id,r.owner_id,
    case when r.owner_id=(select auth.uid()) then r.shared
         when r.area in ('household','business') then true else r.shared end,
    r.name,r.amount_cents,
    (m||'-01')::date + (least(r.day,extract(day from ((m||'-01')::date+interval '1 month - 1 day'))::int)-1),
    (m||'-01')::date + (least(r.day,extract(day from ((m||'-01')::date+interval '1 month - 1 day'))::int)-1),
    'expense',r.category,r.area,'pending','cash',r.id,m
  from public.fin_recurring r
  where r.home_id=h and r.start_month<=m
    and exists(select 1 from public.fin_members member where member.home_id=r.home_id and member.user_id=r.owner_id and member.active)
    and (r.owner_id=(select auth.uid()) or fin_private.admin(h))
  on conflict(recurring_id,recurring_month) where recurring_id is not null do nothing;
  get diagnostics count_inserted=row_count;
  return count_inserted;
end $$;
commit;
