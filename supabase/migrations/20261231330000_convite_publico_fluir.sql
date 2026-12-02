-- 02/12/2026: o cadastro de profissional saiu da tela de login. Quem não tem conta toca em
-- "Entre na comunidade Fluir & Florescer" e recebe o convite ativo da comunidade (o mesmo link que as membros
-- compartilham), caindo no cadastro de participante. Só devolve o token do link ativo; se a dona desativar o
-- link, devolve null e o botão avisa. Aditiva.
begin;

create or replace function public.public_community_invite_token()
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select l.token
  from public.community_invite_links l
  join public.communities c on c.id = l.community_id
  where c.slug = 'fluir-florescer' and l.revoked_at is null
  order by l.created_at desc
  limit 1;
$$;

revoke all on function public.public_community_invite_token() from public;
grant execute on function public.public_community_invite_token() to anon, authenticated;

commit;
-- Rollback: drop function public.public_community_invite_token();
