-- Remove tudo que 001_mesa.sql criou. Não toca nos outros aplicativos.
drop function if exists public.jogos_mesa_abrir(text, text);
drop function if exists public.jogos_host_sync(text, text, jsonb, bigint);
drop function if exists public.jogos_mesa_ver(text, text, text, integer);
drop function if exists public.jogos_comando(text, text, text, text, jsonb);
drop function if exists public.jogos_mesa_fechar(text, text);
drop function if exists public.jogos_valida(text, text);
drop schema if exists jogos cascade;
