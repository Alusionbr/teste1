-- Mesa de Jogos — 001: sala da mesa (quem abriu manda; os outros aparelhos pedem jogadas).
--
-- Projeto Supabase compartilhado com o Karaokê, o Mapa do Parque e o Financeiro360.
-- Tudo daqui mora no schema "jogos", que a API NÃO expõe. RLS ligado, nenhuma
-- política e nenhum GRANT para anon: o navegador só fala com as funções
-- public.jogos_* (SECURITY DEFINER). Este arquivo não toca em nada dos outros apps.
--
-- Quem sabe o código (6 letras/números) pode ver o tabuleiro e pedir jogadas: é o
-- convite. Só quem tem o TOKEN (fica no aparelho que abriu) publica o estado e lê os
-- pedidos. Cartas e objetivos vão cifrados dentro do estado, com chave por aparelho.
--
-- Dado passageiro: pedidos com mais de 1 dia e mesas paradas há 3 dias são apagados.
-- Para desfazer tudo: supabase/desfazer_001.sql.

create schema if not exists jogos;
revoke all on schema jogos from public, anon, authenticated;

create table if not exists jogos.mesas (
  codigo        text primary key,
  token         text not null,
  estado        jsonb not null default '{}'::jsonb,
  versao        integer not null default 0,
  criada_em     timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create table if not exists jogos.comandos (
  id        bigint generated always as identity primary key,
  codigo    text not null references jogos.mesas(codigo) on delete cascade,
  device_id text not null,
  nome      text not null default '',
  tipo      text not null,
  dados     jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists comandos_mesa_id on jogos.comandos (codigo, id);
create index if not exists comandos_aparelho on jogos.comandos (device_id, criado_em);
create table if not exists jogos.aparelhos (
  codigo    text not null references jogos.mesas(codigo) on delete cascade,
  device_id text not null,
  visto_em  timestamptz not null default now(),
  primary key (codigo, device_id)
);
alter table jogos.mesas enable row level security;
alter table jogos.comandos enable row level security;
alter table jogos.aparelhos enable row level security;
revoke all on all tables in schema jogos from public, anon, authenticated;

create or replace function public.jogos_valida(p_codigo text, p_device text)
returns void language plpgsql immutable set search_path = '' as $fn$
begin
  if p_codigo is null or p_codigo !~ '^[A-Z0-9]{6}$' then raise exception 'codigo de mesa invalido'; end if;
  if p_device is not null and p_device !~ '^[a-zA-Z0-9-]{8,40}$' then raise exception 'aparelho invalido'; end if;
end; $fn$;

-- Quem manda: abre a mesa, ou retoma a sua com o mesmo token.
create or replace function public.jogos_mesa_abrir(p_codigo text, p_token text)
returns json language plpgsql security definer set search_path = '' as $fn$
declare atual text;
begin
  perform public.jogos_valida(p_codigo, null);
  if p_token is null or p_token !~ '^[a-f0-9]{32,64}$' then raise exception 'token invalido'; end if;
  delete from jogos.mesas where atualizada_em < now() - interval '3 days';
  insert into jogos.mesas (codigo, token) values (p_codigo, p_token) on conflict (codigo) do nothing;
  select token into atual from jogos.mesas where codigo = p_codigo;
  if atual <> p_token then raise exception 'codigo em uso'; end if;
  update jogos.mesas set atualizada_em = now() where codigo = p_codigo;
  return json_build_object('ok', true);
end; $fn$;

-- Quem manda, a cada ~1 s: publica o estado (quando mudou) e recebe os pedidos novos.
create or replace function public.jogos_host_sync(p_codigo text, p_token text, p_estado jsonb, p_depois bigint)
returns json language plpgsql security definer set search_path = '' as $fn$
declare v_token text;
begin
  perform public.jogos_valida(p_codigo, null);
  select token into v_token from jogos.mesas where codigo = p_codigo;
  if v_token is null then raise exception 'mesa nao encontrada'; end if;
  if v_token <> coalesce(p_token, '') then raise exception 'token incorreto'; end if;
  if p_estado is not null then
    if octet_length(p_estado::text) > 100000 then raise exception 'estado grande demais'; end if;
    update jogos.mesas set estado = p_estado, versao = versao + 1, atualizada_em = now() where codigo = p_codigo;
  else
    update jogos.mesas set atualizada_em = now() where codigo = p_codigo;
  end if;
  delete from jogos.comandos where codigo = p_codigo and criado_em < now() - interval '1 day';
  return json_build_object(
    'comandos', coalesce((select json_agg(json_build_object('id', c.id, 'device', c.device_id, 'nome', c.nome, 'tipo', c.tipo, 'dados', c.dados) order by c.id)
                          from (select * from jogos.comandos where codigo = p_codigo and id > coalesce(p_depois, 0) order by id limit 50) c), '[]'::json),
    'aparelhos', (select count(*) from jogos.aparelhos where codigo = p_codigo and visto_em > now() - interval '20 seconds')
  );
end; $fn$;

-- Os outros aparelhos: dizem que estão aqui e leem o estado, se mudou.
create or replace function public.jogos_mesa_ver(p_codigo text, p_device text, p_nome text, p_versao integer)
returns json language plpgsql security definer set search_path = '' as $fn$
declare v_versao integer; v_em timestamptz; v_estado jsonb;
begin
  perform public.jogos_valida(p_codigo, p_device);
  if p_device is null then raise exception 'aparelho invalido'; end if;
  select versao, atualizada_em, case when versao > coalesce(p_versao, -1) then estado end
    into v_versao, v_em, v_estado from jogos.mesas where codigo = p_codigo;
  if v_versao is null then return json_build_object('existe', false); end if;
  if (select count(*) from jogos.aparelhos where codigo = p_codigo) < 60 or exists (select 1 from jogos.aparelhos where codigo = p_codigo and device_id = p_device) then
    insert into jogos.aparelhos (codigo, device_id) values (p_codigo, p_device)
    on conflict (codigo, device_id) do update set visto_em = now();
  end if;
  return json_build_object('existe', true, 'versao', v_versao, 'mesa_viva', v_em > now() - interval '20 seconds', 'estado', v_estado);
end; $fn$;

-- Pede algo à mesa. Lista fechada de tipos; tamanho e ritmo limitados.
create or replace function public.jogos_comando(p_codigo text, p_device text, p_nome text, p_tipo text, p_dados jsonb)
returns json language plpgsql security definer set search_path = '' as $fn$
begin
  perform public.jogos_valida(p_codigo, p_device);
  if p_device is null then raise exception 'aparelho invalido'; end if;
  if p_tipo is null or p_tipo not in ('entrar', 'sair', 'acao', 'reacao') then raise exception 'comando invalido'; end if;
  if octet_length(coalesce(p_dados, '{}'::jsonb)::text) > 4000 then raise exception 'comando grande demais'; end if;
  if not exists (select 1 from jogos.mesas where codigo = p_codigo and atualizada_em > now() - interval '10 minutes') then raise exception 'mesa fechada'; end if;
  if (select count(*) from jogos.comandos where device_id = p_device and criado_em > now() - interval '1 minute') >= 90 then raise exception 'calma: muitos comandos seguidos'; end if;
  if (select count(*) from jogos.comandos where codigo = p_codigo and criado_em > now() - interval '1 minute') >= 600 then raise exception 'calma: muitos comandos seguidos'; end if;
  insert into jogos.comandos (codigo, device_id, nome, tipo, dados)
  values (p_codigo, p_device, left(coalesce(p_nome, ''), 18), p_tipo, coalesce(p_dados, '{}'::jsonb));
  return json_build_object('ok', true);
end; $fn$;

-- Quem manda: fecha a mesa e apaga tudo dela.
create or replace function public.jogos_mesa_fechar(p_codigo text, p_token text)
returns void language plpgsql security definer set search_path = '' as $fn$
begin
  perform public.jogos_valida(p_codigo, null);
  delete from jogos.mesas where codigo = p_codigo and token = coalesce(p_token, '');
end; $fn$;

revoke all on function public.jogos_valida(text, text) from public, anon, authenticated;
revoke all on function public.jogos_mesa_abrir(text, text) from public;
revoke all on function public.jogos_host_sync(text, text, jsonb, bigint) from public;
revoke all on function public.jogos_mesa_ver(text, text, text, integer) from public;
revoke all on function public.jogos_comando(text, text, text, text, jsonb) from public;
revoke all on function public.jogos_mesa_fechar(text, text) from public;
grant execute on function public.jogos_mesa_abrir(text, text) to anon, authenticated;
grant execute on function public.jogos_host_sync(text, text, jsonb, bigint) to anon, authenticated;
grant execute on function public.jogos_mesa_ver(text, text, text, integer) to anon, authenticated;
grant execute on function public.jogos_comando(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.jogos_mesa_fechar(text, text) to anon, authenticated;
