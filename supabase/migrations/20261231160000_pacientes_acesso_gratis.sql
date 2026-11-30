-- Rodada 29/11/2026 (parte 4): Painel → Assinaturas.
-- A Marluce procura a membro pelo nome e libera acesso 100% grátis (ilimitado), sem precisar de código.
-- Uma lista mostra só essas pessoas, para ela tirar o privilégio quando quiser.
-- O acesso liberado à mão (granted_by preenchido) nunca sai sozinho: webhook e varredura só mexem no que
-- foi pago (regra de 26/11/2026).
begin;

create or replace function public.grant_free_access(p_community uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not (public.owns_community(p_community) or public.is_master()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.community_members where community_id = p_community and profile_id = p_profile
  ) then
    raise exception 'not_in_community' using errcode = 'P0002';
  end if;

  update public.community_members set status = 'active'
  where community_id = p_community and profile_id = p_profile and status = 'pending';

  insert into public.member_package_access (community_id, profile_id, package, granted_by)
  values (p_community, p_profile, 'premium', v_uid)
  on conflict (community_id, profile_id, package) do update set granted_by = excluded.granted_by;

  -- a assinatura base (sem cobrança no Asaas) fica ativa para sempre
  update public.subscriptions
  set status = 'active', current_period_end = '2099-12-31 23:59:59+00'
  where subject = 'community' and profile_id = p_profile and community_id = p_community
    and status <> 'canceled' and asaas_subscription_id is null;
end;
$fn$;

create or replace function public.revoke_free_access(p_community uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not (public.owns_community(p_community) or public.is_master()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from public.member_package_access
  where community_id = p_community and profile_id = p_profile and package = 'premium' and granted_by is not null;

  -- a assinatura "para sempre" volta a precisar de pagamento (a membro assina pelo app, em Planos)
  update public.subscriptions
  set status = 'blocked', current_period_end = now()
  where subject = 'community' and profile_id = p_profile and community_id = p_community
    and asaas_subscription_id is null and current_period_end >= '2099-01-01';
end;
$fn$;

create or replace function public.list_free_access(p_community uuid)
returns table (profile_id uuid, full_name text, avatar_url text, granted_at timestamptz, granted_by_name text)
language plpgsql
stable
security definer
set search_path to ''
as $fn$
begin
  if not (public.owns_community(p_community) or public.is_master()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.profile_id, p.full_name, p.avatar_url, a.created_at, g.full_name
    from public.member_package_access a
    join public.profiles p on p.id = a.profile_id
    left join public.profiles g on g.id = a.granted_by
    where a.community_id = p_community and a.package = 'premium' and a.granted_by is not null
    order by p.full_name;
end;
$fn$;

revoke all on function public.grant_free_access(uuid, uuid) from public, anon;
revoke all on function public.revoke_free_access(uuid, uuid) from public, anon;
revoke all on function public.list_free_access(uuid) from public, anon;
grant execute on function public.grant_free_access(uuid, uuid) to authenticated;
grant execute on function public.revoke_free_access(uuid, uuid) to authenticated;
grant execute on function public.list_free_access(uuid) to authenticated;

-- Códigos desativados são apagados (o gerador de códigos saiu do Painel).
delete from public.access_codes where revoked_at is not null;

commit;
