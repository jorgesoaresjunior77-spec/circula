-- 01/12/2026: desempenho do banco (avisos do Supabase), sem mudar quem pode ver o quê.
-- 1) Regras de acesso (RLS) usavam auth.uid()/auth.jwt()/auth.role() direto, e o Postgres recalculava isso
--    em cada linha. Embrulhar em (select ...) faz calcular uma vez por consulta: mesma regra, mais rápido
--    no Feed, nas listas e no Painel.
-- 2) Chaves estrangeiras sem índice ganham índice (buscas por comunidade/perfil e exclusões em cascata).
-- Rollback: as regras ficam equivalentes; os índices podem ser removidos com drop index (nomes *_fkx).
begin;

do $$
declare
  r record;
  q text;
  w text;
  fn text;
begin
  for r in
    select schemaname, tablename, policyname, cmd, qual, with_check from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ 'auth\.(uid|jwt|role)\(\)' or coalesce(with_check, '') ~ 'auth\.(uid|jwt|role)\(\)')
  loop
    q := r.qual;
    w := r.with_check;
    foreach fn in array array['uid', 'jwt', 'role'] loop
      if q is not null then
        q := replace(q, 'SELECT auth.' || fn || '() AS ' || fn, '#K#');
        q := replace(q, 'auth.' || fn || '()', '(select auth.' || fn || '())');
        q := replace(q, '#K#', 'SELECT auth.' || fn || '() AS ' || fn);
      end if;
      if w is not null then
        w := replace(w, 'SELECT auth.' || fn || '() AS ' || fn, '#K#');
        w := replace(w, 'auth.' || fn || '()', '(select auth.' || fn || '())');
        w := replace(w, '#K#', 'SELECT auth.' || fn || '() AS ' || fn);
      end if;
    end loop;
    if q is not distinct from r.qual and w is not distinct from r.with_check then
      continue;
    end if;
    if r.cmd = 'INSERT' then
      execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, w);
    elsif w is null then
      execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q);
    elsif q is null then
      execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, w);
    else
      execute format('alter policy %I on %I.%I using (%s) with check (%s)', r.policyname, r.schemaname, r.tablename, q, w);
    end if;
  end loop;
end $$;

do $$
declare
  r record;
  idx text;
begin
  for r in
    select c.conrelid::regclass as tbl, cl.relname, c.conname,
           (select string_agg(quote_ident(a.attname), ', ' order by k.ord)
              from unnest(c.conkey) with ordinality k(attnum, ord)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) as cols
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    where c.contype = 'f' and n.nspname = 'public'
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (string_to_array(i.indkey::text, ' ')::int2[])[1:array_length(c.conkey, 1)] = c.conkey
      )
  loop
    idx := left(r.conname, 58) || '_fkx';
    execute format('create index if not exists %I on %s (%s)', idx, r.tbl, r.cols);
  end loop;
end $$;

commit;
