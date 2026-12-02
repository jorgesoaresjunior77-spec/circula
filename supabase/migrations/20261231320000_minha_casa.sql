-- 02/12/2026: Minha Casa, avulso no formato e no preço do Carro em Dia (R$ 4,50 por mês), também no Círcula Premium
-- (que continua com o mesmo preço). Nova chave de imagem do card do menu: menu_casa. Aditiva.
begin;

do $$
declare
  v_def text;
begin
  -- member_package_access e addon_subscriptions: acrescenta 'casa' ao CHECK que já existe (sem perder nenhuma chave)
  select pg_get_constraintdef(oid) into v_def from pg_constraint where conname = 'member_package_access_package_check';
  if v_def not like '%''casa''%' then
    alter table public.member_package_access drop constraint member_package_access_package_check;
    execute 'alter table public.member_package_access add constraint member_package_access_package_check '
      || replace(v_def, '''calc_alimentos''::text]', '''calc_alimentos''::text, ''casa''::text]');
  end if;

  select pg_get_constraintdef(oid) into v_def from pg_constraint where conname = 'addon_subscriptions_plan_key_check';
  if v_def not like '%''casa''%' then
    alter table public.addon_subscriptions drop constraint addon_subscriptions_plan_key_check;
    execute 'alter table public.addon_subscriptions add constraint addon_subscriptions_plan_key_check '
      || replace(v_def, '''calc_alimentos''::text]', '''calc_alimentos''::text, ''casa''::text]');
  end if;

  -- community_card_images: a foto do card da Minha Casa
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
    where c.conrelid = 'public.community_card_images'::regclass and pg_get_constraintdef(c.oid) like '%menu_rachei%';
  if v_def is not null and v_def not like '%''menu_casa''%' then
    execute 'alter table public.community_card_images drop constraint ' || quote_ident((select conname from pg_constraint c
      where c.conrelid = 'public.community_card_images'::regclass and pg_get_constraintdef(c.oid) like '%menu_rachei%'));
    execute 'alter table public.community_card_images add constraint community_card_images_card_key_check '
      || replace(v_def, '''banner_fim_2''::text]', '''banner_fim_2''::text, ''menu_casa''::text]');
  end if;
end $$;

insert into public.addon_catalog (code, name, description, monthly_price_cents, sort) values
  ('casa', 'Minha Casa', 'Dúvidas e respostas sobre a casa: consertos, vazamentos, elétrica, instalações novas e reformas, com profissionais da sua cidade.', 450, 34)
on conflict (code) do nothing;

commit;
-- Rollback: delete from addon_catalog where code = 'casa'; apagar linhas com card_key 'menu_casa' e recriar os três CHECKs sem as chaves novas.
