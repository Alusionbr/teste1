-- Estorno no cartão, sobra de fatura, receita prevista, dívida de fatura e
-- proteção contra edição ao mesmo tempo.
--
-- Só ACRESCENTA: nenhuma linha existente é alterada ou apagada aqui.
-- Antes de aplicar, rode supabase/seguranca/1-copia.sql. Depois, 2-conferir.sql.
-- Para voltar: supabase/seguranca/3-voltar.sql.

-- 1. Colunas novas. As linhas antigas ficam com updated_at nulo e invoice_debt falso.
alter table public.fin_entries add column updated_at timestamptz;
alter table public.fin_entries add column invoice_debt boolean not null default false;
alter table public.fin_recurring add column kind text not null default 'expense'
  constraint fin_recurring_kind_check check (kind in ('expense','income'));

-- 2. Tipos novos: estorno (devolve gasto) e crédito (sobra paga em outra fatura).
alter table public.fin_entries drop constraint fin_entries_kind_check;
alter table public.fin_entries add constraint fin_entries_kind_check
  check (kind in ('expense','income','transfer','card_payment','debt_payment','card_refund','card_credit'));
alter table public.fin_entries drop constraint fin_entries_check;
alter table public.fin_entries add constraint fin_entries_check
  check (payment <> 'card' or (kind in ('expense','card_refund','card_credit') and card_id is not null));
alter table public.fin_entries add constraint fin_entries_card_return_check
  check (kind not in ('card_refund','card_credit') or
    (payment = 'card' and invoice_month is not null and installments = 1 and account_id is null and status <> 'pending'));
alter table public.fin_entries add constraint fin_entries_invoice_debt_check
  check (not invoice_debt or (kind = 'expense' and payment = 'card'));
-- A sobra de uma fatura só pode ser levada uma vez.
create unique index fin_card_credit_once on public.fin_entries(source_ref) where kind = 'card_credit';

-- 3. Versão do lançamento: muda a cada alteração e permite perceber edição ao mesmo tempo.
create function fin_private.touch_entry() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function fin_private.touch_entry() from public, anon, authenticated;
create trigger touch before update on public.fin_entries
  for each row execute function fin_private.touch_entry();

-- 4. Histórico com antes e depois. Segue a privacidade do próprio lançamento:
--    o administrador não enxerga por aqui um gasto pessoal que não foi compartilhado.
create table public.fin_entry_history(
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.fin_homes(id),
  entry_id uuid not null,
  actor_id uuid,
  action text not null check (action in ('UPDATE','DELETE')),
  before jsonb not null,
  after jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index fin_entry_history_entry on public.fin_entry_history(home_id, entry_id, created_at desc);
alter table public.fin_entry_history enable row level security;
revoke all on public.fin_entry_history from public, anon, authenticated;
grant select on public.fin_entry_history to authenticated;
create policy visible on public.fin_entry_history for select to authenticated using (
  fin_private.entry_visible(home_id, (before->>'owner_id')::uuid, (before->>'shared')::boolean, before->>'area')
  and (after is null or
    fin_private.entry_visible(home_id, (after->>'owner_id')::uuid, (after->>'shared')::boolean, after->>'area')));

create function fin_private.record_entry_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then return null; end if;
  insert into public.fin_entry_history(home_id, entry_id, actor_id, action, before, after)
  values (old.home_id, old.id, (select auth.uid()), tg_op, to_jsonb(old), case when tg_op = 'UPDATE' then to_jsonb(new) end);
  return null;
end $$;
revoke all on function fin_private.record_entry_history() from public, anon, authenticated;
create trigger history after update or delete on public.fin_entries
  for each row execute function fin_private.record_entry_history();

-- 5. Gerar o mês: aceita receita prevista e pula o que quem gera não pode ver.
--    Antes, uma despesa pessoal não compartilhada de outra pessoa derrubava a geração inteira.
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
    r.kind,r.category,r.area,'pending','cash',r.id,m
  from public.fin_recurring r
  where r.home_id=h and r.start_month<=m
    and exists(select 1 from public.fin_members member where member.home_id=r.home_id and member.user_id=r.owner_id and member.active)
    and (r.owner_id=(select auth.uid()) or fin_private.admin(h))
    and fin_private.entry_visible(r.home_id,r.owner_id,
      r.shared or (r.owner_id<>(select auth.uid()) and r.area in ('household','business')),r.area)
  on conflict(recurring_id,recurring_month) where recurring_id is not null do nothing;
  get diagnostics count_inserted=row_count;
  return count_inserted;
end $$;
