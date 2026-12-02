-- 02/12/2026: Tabelinha de Menstruação (R$ 11,90 por mês) e Calculadora de Alimentos (R$ 6,90 por mês)
-- viram avulsos e entram no Círcula Premium (que continua com o mesmo preço). Aditiva.
begin;

do $$
declare
  v_def text;
begin
  -- member_package_access: acrescenta as duas chaves ao CHECK que já existe (sem perder nenhuma)
  select pg_get_constraintdef(oid) into v_def from pg_constraint where conname = 'member_package_access_package_check';
  if v_def not like '%''tabelinha''%' then
    alter table public.member_package_access drop constraint member_package_access_package_check;
    execute 'alter table public.member_package_access add constraint member_package_access_package_check '
      || replace(v_def, '''casamento''::text]', '''casamento''::text, ''tabelinha''::text, ''calc_alimentos''::text]');
  end if;

  select pg_get_constraintdef(oid) into v_def from pg_constraint where conname = 'addon_subscriptions_plan_key_check';
  if v_def not like '%''tabelinha''%' then
    alter table public.addon_subscriptions drop constraint addon_subscriptions_plan_key_check;
    execute 'alter table public.addon_subscriptions add constraint addon_subscriptions_plan_key_check '
      || replace(v_def, '''casamento''::text]', '''casamento''::text, ''tabelinha''::text, ''calc_alimentos''::text]');
  end if;
end $$;

insert into public.addon_catalog (code, name, description, monthly_price_cents, sort) values
  ('tabelinha', 'Tabelinha de Menstruação', 'Seu ciclo num anel colorido: a próxima menstruação, os dias férteis, as fases e como você está a cada dia.', 1190, 32),
  ('calc_alimentos', 'Calculadora de Alimentos', 'Tudo o que cada alimento tem e em que ele é campeão, o seu dia anotado por refeição e o cálculo do dia.', 690, 33)
on conflict (code) do nothing;

commit;
-- Rollback: delete from addon_catalog where code in ('tabelinha','calc_alimentos'); e recriar os dois CHECKs sem as chaves.
