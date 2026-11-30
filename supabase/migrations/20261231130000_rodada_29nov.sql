-- Rodada 29/11/2026.
-- 1) Help Nutri: a nutri (profissional) pode excluir uma conversa em que participa.
begin;

create or replace function public.delete_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'professional') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.conversation_participants
    where conversation_id = p_conversation_id and profile_id = v_uid
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from public.conversations where id = p_conversation_id;
end $$;

revoke all on function public.delete_conversation(uuid) from public, anon;
grant execute on function public.delete_conversation(uuid) to authenticated;


-- 2) Minha cidade: Casa e obras fica só para LOJAS (materiais de construção, tintas…); os
--    profissionais (pintor, eletricista, pedreiro…) vão para Serviços profissionais. O pintor
--    Bito já cadastrado vai junto com a categoria Pintor.
update public.city_categories set grupo = 'servicos'
where grupo = 'casa'
  and nome_normalizado not in (select public.city_normalize(n) from unnest(array[
    'Materiais de construção','Tintas','Ferragens','Madeireira','Pisos e revestimentos','Elétrica e iluminação',
    'Hidráulica','Móveis e decoração','Vidros e espelhos','Marmoraria','Cama, mesa e banho','Utilidades do lar'
  ]) as n);

insert into public.city_categories (nome, nome_normalizado, grupo, status)
select v.nome, public.city_normalize(v.nome), 'casa', 'ativa'
from unnest(array[
  'Materiais de construção','Tintas','Ferragens','Madeireira','Pisos e revestimentos','Elétrica e iluminação',
  'Hidráulica','Móveis e decoração','Vidros e espelhos','Marmoraria','Cama, mesa e banho','Utilidades do lar'
]) as v(nome)
where not exists (select 1 from public.city_categories c where c.nome_normalizado = public.city_normalize(v.nome));

update public.city_groups set descricao = 'Lojas de materiais de construção, tintas, ferragens e acabamentos.' where slug = 'casa';
update public.city_groups set descricao = 'Profissionais: pintor, eletricista, pedreiro, advocacia, contabilidade e mais.' where slug = 'servicos';

commit;
