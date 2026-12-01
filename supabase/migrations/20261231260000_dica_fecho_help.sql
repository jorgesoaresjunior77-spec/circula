-- 01/12/2026: toda Dica do Círcula (18h, no Feed e nos Círculos) termina com o convite para a página Help.
begin;
create or replace function public.post_feature_tips()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_count integer := 0;
  v_tip   record;
  c       record;
begin
  -- uma postagem por lugar (Feed de cada comunidade e cada Círculo), por dia
  for c in
    select m.id as community_id, null::uuid as circle_id, m.owner_id
    from public.communities m where m.owner_id is not null
    union all
    select cc.community_id, cc.id, m.owner_id
    from public.community_circles cc join public.communities m on m.id = cc.community_id
    where m.owner_id is not null
  loop
    if exists (
      select 1 from public.posts p
      where p.community_id = c.community_id
        and p.circle_id is not distinct from c.circle_id
        and p.title = 'Dica do Círcula'
        and (p.created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
    ) then
      continue;
    end if;

    -- sorteio entre as dicas menos usadas (não repete até passar por todas)
    select id, body, nav_key, cta_label into v_tip
    from public.app_feature_tips
    where active
    order by used_count, random()
    limit 1;
    if v_tip.id is null then return v_count; end if;

    insert into public.posts (community_id, circle_id, author_id, content, title, post_type, cta_nav, cta_label)
    values (c.community_id, c.circle_id, c.owner_id, rtrim(v_tip.body) || E'

Tem mais dúvidas? Entre na página Help!!!', 'Dica do Círcula', 'standard', v_tip.nav_key, v_tip.cta_label);
    update public.app_feature_tips set used_count = used_count + 1, last_used_at = now() where id = v_tip.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_feature_tips() from public, anon, authenticated;
commit;
-- Rollback: reaplicar post_feature_tips de 20261231170000 (sem a frase final).
