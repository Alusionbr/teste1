-- Teste de 001_mesa.sql num Postgres comum (não rode no Supabase). Preparação:
--   createdb jogos_teste
--   psql jogos_teste -c "create role anon nologin; create role authenticated nologin;"
--   psql jogos_teste -v ON_ERROR_STOP=1 -f jogos/supabase/001_mesa.sql
--   psql jogos_teste -v ON_ERROR_STOP=1 -q -f jogos/supabase/teste_mesa.sql
-- Termina com "TUDO CERTO"; qualquer falha interrompe com o nome do caso.
create or replace function pg_temp.recusa(p_caso text, p_sql text, p_erro text) returns void language plpgsql as $$
declare falhou boolean := false; msg text;
begin
  begin execute p_sql; exception when others then falhou := true; msg := sqlerrm; end;
  if not falhou then raise exception 'FALHOU: % — deveria ser recusado', p_caso; end if;
  if msg !~ p_erro then raise exception 'FALHOU: % — erro inesperado: %', p_caso, msg; end if;
end $$;
create or replace function pg_temp.vale(p_caso text, p_ok boolean) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'FALHOU: %', p_caso; end if; end $$;
grant usage on schema public to anon;
set role anon;
select pg_temp.vale('abre', (public.jogos_mesa_abrir('ABC234', repeat('a', 32))->>'ok')::boolean);
select pg_temp.vale('retoma com o mesmo token', (public.jogos_mesa_abrir('ABC234', repeat('a', 32))->>'ok')::boolean);
select pg_temp.recusa('token de outra pessoa', $$select public.jogos_mesa_abrir('ABC234', repeat('b', 32))$$, 'codigo em uso');
select pg_temp.recusa('token curto', $$select public.jogos_mesa_abrir('ABC235', 'abc')$$, 'token invalido');
select pg_temp.recusa('codigo com lixo', $$select public.jogos_mesa_abrir('A; drop', repeat('a', 32))$$, 'codigo de mesa invalido');
select pg_temp.vale('entrar', (public.jogos_comando('ABC234', 'ap-celular1', 'Bia', 'entrar', '{"nome":"Bia"}')->>'ok')::boolean);
select pg_temp.recusa('tipo fora da lista', $$select public.jogos_comando('ABC234', 'ap-celular1', 'Bia', 'apagar', '{}')$$, 'comando invalido');
select pg_temp.recusa('sem aparelho', $$select public.jogos_comando('ABC234', null, 'Bia', 'entrar', '{}')$$, 'aparelho invalido');
select pg_temp.recusa('comando gigante', $$select public.jogos_comando('ABC234', 'ap-celular1', 'Bia', 'acao', jsonb_build_object('x', repeat('z', 5000)))$$, 'grande demais');
select pg_temp.recusa('mesa que nao existe', $$select public.jogos_comando('ZZZ999', 'ap-celular1', 'Bia', 'entrar', '{}')$$, 'mesa fechada');
select pg_temp.vale('ver sem novidade ainda traz a primeira versao', (public.jogos_mesa_ver('ABC234', 'ap-celular1', 'Bia', -1)->>'existe')::boolean);
select pg_temp.vale('ver mesa inexistente', not (public.jogos_mesa_ver('ZZZ999', 'ap-celular1', 'Bia', -1)->>'existe')::boolean);
select pg_temp.vale('host publica e recebe o pedido', json_array_length(public.jogos_host_sync('ABC234', repeat('a', 32), '{"app":"mesa"}', 0)->'comandos') = 1);
select pg_temp.vale('host conta o aparelho', (public.jogos_host_sync('ABC234', repeat('a', 32), null, 999)->>'aparelhos')::int = 1);
select pg_temp.vale('estado chega ao celular', public.jogos_mesa_ver('ABC234', 'ap-celular1', 'Bia', 0)->'estado'->>'app' = 'mesa');
select pg_temp.vale('sem versao nova nao baixa de novo', public.jogos_mesa_ver('ABC234', 'ap-celular1', 'Bia', 1)->>'estado' is null);
select pg_temp.recusa('publicar sem o token', $$select public.jogos_host_sync('ABC234', repeat('b', 32), '{"x":1}', 0)$$, 'token incorreto');
select pg_temp.recusa('estado gigante', $$select public.jogos_host_sync('ABC234', repeat('a', 32), jsonb_build_object('x', repeat('z', 110000)), 0)$$, 'estado grande demais');
select pg_temp.recusa('ler a tabela direto', $$select * from jogos.mesas$$, 'permission denied');
select pg_temp.recusa('escrever na tabela direto', $$insert into jogos.comandos (codigo, device_id, tipo) values ('ABC234', 'x', 'acao')$$, 'permission denied');
select pg_temp.recusa('chamar a funcao interna', $$select public.jogos_valida('ABC234', null)$$, 'permission denied');
do $$ begin for i in 1..89 loop perform public.jogos_comando('ABC234', 'ap-celular1', 'Bia', 'reacao', '{}'); end loop; end $$;
select pg_temp.recusa('ritmo limitado', $$select public.jogos_comando('ABC234', 'ap-celular1', 'Bia', 'reacao', '{}')$$, 'muitos comandos');
select public.jogos_mesa_fechar('ABC234', repeat('b', 32));
select pg_temp.vale('fechar exige o token', (public.jogos_mesa_ver('ABC234', 'ap-celular1', 'Bia', -1)->>'existe')::boolean);
select public.jogos_mesa_fechar('ABC234', repeat('a', 32));
select pg_temp.vale('fechou de verdade', not (public.jogos_mesa_ver('ABC234', 'ap-celular1', 'Bia', -1)->>'existe')::boolean);
reset role;
select pg_temp.vale('nada sobra', (select count(*) from jogos.comandos) + (select count(*) from jogos.aparelhos) = 0);
\echo TUDO CERTO
