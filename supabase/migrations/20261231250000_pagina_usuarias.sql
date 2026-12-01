-- 01/12/2026: Painel → Usuárias. Lista organizada de todas as mulheres da comunidade (só a dona e o master veem),
-- com o plano que cada uma tem no momento, a idade e quem marcou "Sou paciente da Nutri" e aguarda vínculo.
-- O aviso do sino de "Sou paciente" passa a apontar para esta página.
begin;

create or replace function public.list_community_users(p_community uuid)
returns table (
  profile_id      uuid,
  full_name       text,
  avatar_url      text,
  birth_date      date,
  plano           text,   -- etiqueta: 'Acesso grátis' | 'Premium' | 'Básico' | 'Teste grátis' | 'Sem plano'
  plano_detalhe   text,   -- ex.: 'anual', 'até 20/12/2026'
  plano_ordem     int,
  pediu_paciente  boolean,
  joined_at       timestamptz
)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not (public.owns_community(p_community) or public.is_master()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with m as (
    select cm.profile_id, cm.joined_at from public.community_members cm
    where cm.community_id = p_community and cm.status in ('active', 'blocked', 'pending')
  ),
  s as (
    select distinct on (x.profile_id) x.* from public.subscriptions x
    where x.subject = 'community' and x.community_id = p_community
    order by x.profile_id, x.created_at desc
  )
  select
    p.id,
    p.full_name,
    p.avatar_url,
    p.birth_date,
    case
      when exists (select 1 from public.member_package_access a where a.community_id = p_community and a.profile_id = p.id and a.package = 'premium' and a.granted_by is not null) then 'Acesso grátis'
      when s.status in ('active', 'past_due') and s.plan_family = 'premium' then 'Premium'
      when exists (select 1 from public.member_package_access a where a.community_id = p_community and a.profile_id = p.id and a.package = 'premium') then 'Premium'
      when s.status in ('active', 'past_due') then 'Básico'
      when s.status = 'trial' and s.trial_ends_at > now() then 'Teste grátis'
      else 'Sem plano'
    end,
    case
      when s.status = 'trial' and s.trial_ends_at > now() then 'até ' || to_char(s.trial_ends_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
      when s.status in ('active', 'past_due') and s.period_months = 12 then 'anual'
      when s.status in ('active', 'past_due') and s.period_months = 6 then 'semestral'
      when s.status in ('active', 'past_due') and s.period_months = 1 then 'mensal'
      when s.status = 'past_due' then 'pagamento em atraso'
      else null
    end,
    case
      when exists (select 1 from public.member_package_access a where a.community_id = p_community and a.profile_id = p.id and a.package = 'premium' and a.granted_by is not null) then 1
      when s.status in ('active', 'past_due') and s.plan_family = 'premium' then 2
      when exists (select 1 from public.member_package_access a where a.community_id = p_community and a.profile_id = p.id and a.package = 'premium') then 2
      when s.status in ('active', 'past_due') then 3
      when s.status = 'trial' and s.trial_ends_at > now() then 4
      else 5
    end,
    exists (select 1 from public.nutri_link_requests r where r.profile_id = p.id and r.community_id = p_community and r.status = 'pendente'),
    m.joined_at
  from m
  join public.profiles p on p.id = m.profile_id
  left join s on s.profile_id = p.id
  where p.role = 'member';
end;
$$;
revoke all on function public.list_community_users(uuid) from public, anon;
grant execute on function public.list_community_users(uuid) to authenticated;

-- O aviso de "Sou paciente" orienta para a página nova.
create or replace function public.request_nutri_link()
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_comm uuid; v_id uuid; v_owner uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'not_authorized' using errcode = '42501'; end if;
  if exists (select 1 from public.nutri_patients where linked_profile_id = auth.uid() and status = 'ativo') then return null; end if;
  select cm.community_id into v_comm from public.community_members cm
   where cm.profile_id = auth.uid() order by cm.joined_at desc nulls last limit 1;
  if v_comm is null then return null; end if;
  insert into public.nutri_link_requests (profile_id, community_id) values (auth.uid(), v_comm)
  on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  select owner_id into v_owner from public.communities where id = v_comm;
  select full_name into v_name from public.profiles where id = auth.uid();
  perform public.nutri_notify(v_owner, 'nutri_link', 'Nova paciente pedindo vínculo',
    coalesce(v_name, 'Uma participante') || ' marcou "Sou paciente da Nutri". Toque aqui para ver em Usuárias e dar o acesso.', v_comm);
  return v_id;
end $$;
revoke all on function public.request_nutri_link() from public, anon;
grant execute on function public.request_nutri_link() to authenticated;

commit;
-- Rollback: drop function public.list_community_users(uuid); (request_nutri_link volta ao texto de 20261128120000)
