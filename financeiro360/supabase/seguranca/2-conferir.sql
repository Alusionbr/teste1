-- Passo 2, LOGO DEPOIS da migração: compara cada linha com a cópia, coluna por coluna.
-- "diferentes" e "sumiram" precisam ser 0 em todas as tabelas. Não mostra nenhum dado.
-- (Se alguém usar o app entre o passo 1 e este, a alteração dessa pessoa aparece aqui.)
create function pg_temp.conferir() returns table(tabela text, na_copia bigint, diferentes bigint, sumiram bigint)
language plpgsql as $$
declare t text; chave text;
begin
  for t in select tablename from pg_tables where schemaname='fin_copia_20261225' and tablename like 'fin\_%' order by 1 loop
    select string_agg(format('c.%1$I = p.%1$I', a.attname), ' and ') into chave
      from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
      where i.indrelid=format('public.%I', t)::regclass and i.indisprimary;
    tabela := t;
    -- to_jsonb(p) @> to_jsonb(c): tudo que existia na cópia continua igual; coluna nova não conta.
    execute format('select count(*), count(*) filter (where p.home is not null and not p.j @> to_jsonb(c)), count(*) filter (where p.home is null)
      from fin_copia_20261225.%1$I c left join lateral (select true as home, to_jsonb(p) as j from public.%1$I p where %2$s) p on true', t, chave)
      into na_copia, diferentes, sumiram;
    return next;
  end loop;
end $$;
select * from pg_temp.conferir();
