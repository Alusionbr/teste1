-- Relatos de problemas, dúvidas e sugestões feitos dentro do app (botão flutuante).
-- Cada pessoa vê os próprios relatos; o administrador vê todos e registra a solução.
create table public.fin_feedback (
 id uuid primary key default gen_random_uuid(),
 home_id uuid not null references public.fin_homes(id),
 owner_id uuid not null references auth.users(id),
 kind text not null default 'problem' check(kind in ('problem','suggestion','question','correction')),
 message text not null check(length(btrim(message)) between 3 and 4000),
 context jsonb not null default '{}'::jsonb check(pg_column_size(context) < 20000),
 status text not null default 'new' check(status in ('new','in_progress','done','wont_fix')),
 resolution text check(resolution is null or length(resolution) <= 4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index fin_feedback_home on public.fin_feedback(home_id, created_at desc);
alter table public.fin_feedback enable row level security;
revoke all on public.fin_feedback from public,anon,authenticated;
grant select,insert,update,delete on public.fin_feedback to authenticated;
create policy feedback_read on public.fin_feedback for select to authenticated
 using(fin_private.member(home_id) and (owner_id=auth.uid() or fin_private.admin(home_id)));
create policy feedback_add on public.fin_feedback for insert to authenticated
 with check(fin_private.member(home_id) and owner_id=auth.uid() and status='new' and resolution is null);
create policy feedback_resolve on public.fin_feedback for update to authenticated
 using(fin_private.admin(home_id)) with check(fin_private.admin(home_id));
create policy feedback_remove on public.fin_feedback for delete to authenticated
 using(fin_private.admin(home_id) or (owner_id=auth.uid() and status='new'));
create trigger feedback_identity before insert or update on public.fin_feedback
 for each row execute function fin_private.check_record();
create trigger feedback_audit after insert or update or delete on public.fin_feedback
 for each row execute function fin_private.audit_record();
