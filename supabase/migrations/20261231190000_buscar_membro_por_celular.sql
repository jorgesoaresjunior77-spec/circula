-- Rodada 30/11/2026 (E1): o acesso é pelo celular. A nutri adiciona uma membro existente pelo celular
-- (antes era pelo e-mail). A busca por e-mail continua existindo para não quebrar nada.
create or replace function public.find_member_by_phone(p_community_id uuid, p_phone text)
returns table (id uuid, full_name text)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if not exists (select 1 from public.communities c where c.id = p_community_id and c.owner_id = auth.uid()) then
    raise exception 'not authorized';
  end if;
  if length(v_digits) = 13 and left(v_digits, 2) = '55' then
    v_digits := substr(v_digits, 3);
  end if;
  return query
    select p.id, p.full_name
    from public.login_phones lp
    join public.profiles p on p.id = lp.profile_id
    where lp.phone = v_digits and p.role = 'member'
    limit 1;
end;
$$;
revoke all on function public.find_member_by_phone(uuid, text) from public, anon;
grant execute on function public.find_member_by_phone(uuid, text) to authenticated;
-- Rollback: drop function public.find_member_by_phone(uuid, text);
