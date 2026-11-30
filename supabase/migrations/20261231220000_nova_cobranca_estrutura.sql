-- =====================================================================================================
-- Rodada 30/11/2026 (E4): estrutura da nova cobrança do Círcula (Asaas).
-- REAPROVEITA: subscriptions (uma por membro em cada comunidade), billing_plans, payment_charges,
-- webhook_events (idempotente pelo id do evento), subscription_status_history, member_package_access,
-- asaas_customers e billing_customer_data. NÃO apaga nada: addon_subscriptions/addon_payments ficam como
-- histórico e deixam de receber contratações novas.
-- CRIA (pequenas): plan_prices (preço com vigência), plan_discounts (descontos configuráveis, PLACEHOLDER),
-- addon_catalog (avulsos), subscription_items (avulsos contratados com o Básico), subscription_checkouts
-- (contratação em aberto até o pagamento), billing_card_tokens (só o servidor), refund_requests,
-- payment_charge_events (histórico de cada cobrança) e billing_settings.
-- Tudo aditivo. Rollback no fim.
-- =====================================================================================================
begin;

-- ---------------------------------------------------------------- status novos
alter type public.subscription_status add value if not exists 'expired';
alter type public.subscription_status add value if not exists 'chargeback';

commit;
begin;

-- ---------------------------------------------------------------- configuração geral
create table if not exists public.billing_settings (
  id                      smallint primary key default 1 check (id = 1),
  renewal_notice_days     smallint not null default 10 check (renewal_notice_days between 7 and 15),
  regret_days             smallint not null default 7 check (regret_days between 7 and 30),
  trial_days              smallint not null default 21 check (trial_days between 1 and 60),
  anticipation_enabled    boolean not null default false,  -- antecipação: só a chave, sem uso automático nesta etapa
  updated_by              uuid references public.profiles (id) on delete set null,
  updated_at              timestamptz not null default now()
);
insert into public.billing_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------- preços com vigência
create table if not exists public.plan_prices (
  id                  uuid primary key default gen_random_uuid(),
  plan_family         text not null check (plan_family in ('basico', 'premium')),
  monthly_price_cents integer not null check (monthly_price_cents > 0),
  valid_from          timestamptz not null,
  valid_to            timestamptz,
  active              boolean not null default true,
  note                text,
  created_at          timestamptz not null default now(),
  check (valid_to is null or valid_to > valid_from)
);
create index if not exists plan_prices_lookup_idx on public.plan_prices (plan_family, valid_from);

insert into public.plan_prices (plan_family, monthly_price_cents, valid_from, valid_to, note)
select * from (values
  ('basico',  1490, '2026-01-01 00:00:00-03'::timestamptz, null::timestamptz, 'Básico mensal'),
  ('premium', 4990, '2026-01-01 00:00:00-03'::timestamptz, '2027-01-01 00:00:00-03'::timestamptz, 'Premium: preço de lançamento até 31/12/2026'),
  ('premium', 5990, '2027-01-01 00:00:00-03'::timestamptz, null::timestamptz, 'Premium a partir de 01/01/2027')
) as v(f, c, a, b, n)
where not exists (select 1 from public.plan_prices);

-- ---------------------------------------------------------------- descontos (configuráveis; valores iniciais = PLACEHOLDER)
create table if not exists public.plan_discounts (
  id              uuid primary key default gen_random_uuid(),
  plan_family     text not null check (plan_family in ('basico', 'premium', 'avulso')),
  period_months   smallint not null check (period_months in (1, 6, 12)),
  payment_method  text not null default 'qualquer' check (payment_method in ('qualquer', 'pix', 'boleto', 'cartao')),
  percent         numeric(5,2) not null check (percent >= 0 and percent < 100),
  valid_from      timestamptz,
  valid_to        timestamptz,
  is_placeholder  boolean not null default true,
  active          boolean not null default true,
  updated_at      timestamptz not null default now()
);
create unique index if not exists plan_discounts_unique_idx
  on public.plan_discounts (plan_family, period_months, payment_method) where active;

insert into public.plan_discounts (plan_family, period_months, payment_method, percent)
select * from (values
  -- desconto do período (todas as formas de pagamento): PLACEHOLDER, próximos dos valores de hoje
  ('basico',  6::smallint,  'qualquer', 16.00), ('basico',  12::smallint, 'qualquer', 33.00),
  ('premium', 6::smallint,  'qualquer', 20.00), ('premium', 12::smallint, 'qualquer', 35.00),
  ('avulso',  6::smallint,  'qualquer', 16.00), ('avulso',  12::smallint, 'qualquer', 33.00),
  -- desconto adicional por Pix ou boleto (à vista): PLACEHOLDER 0%
  ('basico',  1::smallint, 'pix', 0.00), ('basico',  6::smallint, 'pix', 0.00), ('basico',  12::smallint, 'pix', 0.00),
  ('premium', 1::smallint, 'pix', 0.00), ('premium', 6::smallint, 'pix', 0.00), ('premium', 12::smallint, 'pix', 0.00),
  ('basico',  1::smallint, 'boleto', 0.00), ('basico',  6::smallint, 'boleto', 0.00), ('basico',  12::smallint, 'boleto', 0.00),
  ('premium', 1::smallint, 'boleto', 0.00), ('premium', 6::smallint, 'boleto', 0.00), ('premium', 12::smallint, 'boleto', 0.00)
) as v(f, m, pm, pct)
where not exists (select 1 from public.plan_discounts);

-- ---------------------------------------------------------------- avulsos (saem do código)
create table if not exists public.addon_catalog (
  code                text primary key check (code ~ '^[a-z_]{2,40}$'),
  name                text not null check (char_length(name) between 2 and 80),
  description         text,
  monthly_price_cents integer not null check (monthly_price_cents > 0),
  active              boolean not null default true,
  sort                smallint not null default 100,
  updated_at          timestamptz not null default now()
);
insert into public.addon_catalog (code, name, monthly_price_cents, sort)
select v.code, v.name, coalesce(o.monthly_cents, v.cents), v.sort
from (values
  ('magazine', 'Círcula Magazine', 990, 1), ('receitas', 'Receitas', 790, 2), ('ebooks', 'Loja', 990, 3),
  ('help_nutri', 'Help Nutri', 990, 4), ('respiracao', 'Respiração', 590, 5), ('playlist', 'Playlist', 590, 6),
  ('wellness', 'Wellness', 590, 7), ('leitura', 'Dicas de Leitura', 590, 8), ('minha_lista', 'Lista de compras', 590, 9),
  ('meu_chef', 'Meu Chef', 890, 10), ('lista_inteligente', 'Lista de compras inteligente', 590, 11),
  ('exercicios', 'Se exercite em casa', 790, 12), ('series_filmes', 'Dicas de Séries e Filmes', 590, 13),
  ('viagens', 'Dicas de Viagem', 590, 14), ('carro', 'Carro em Dia', 450, 15), ('financas', 'Finanças', 990, 16),
  ('rachei', 'Rachei $', 490, 17), ('antes_de_tudo', 'Antes de Tudo', 490, 18), ('agua', 'Água', 490, 19),
  ('imc', 'IMC', 490, 20), ('calculadora', 'Calculadora', 490, 21), ('agenda', 'Agenda', 490, 22),
  ('relogio', 'Relógio do mundo', 490, 23), ('previsao', 'Previsão do tempo', 490, 24), ('diario', 'Diário da Gratidão', 490, 25),
  ('jardim', 'Meu Jardim', 490, 26), ('cidade', 'Na minha cidade', 490, 27), ('cotacoes', 'Cotações', 490, 28),
  ('mom', 'Mom', 980, 29), ('baby', 'Baby', 980, 30), ('casamento', 'Casamento', 1190, 31)
) as v(code, name, cents, sort)
left join public.product_price_overrides o on o.plan_key = v.code
on conflict (code) do nothing;

-- ---------------------------------------------------------------- assinatura: campos do novo modelo
alter table public.subscriptions add column if not exists plan_family text;
alter table public.subscriptions add column if not exists period_months smallint;
alter table public.subscriptions add column if not exists payment_method text;
alter table public.subscriptions add column if not exists installment_count smallint;
alter table public.subscriptions add column if not exists auto_renew boolean not null default true;
alter table public.subscriptions add column if not exists trial_started_at timestamptz;
alter table public.subscriptions add column if not exists contracted_at timestamptz;
alter table public.subscriptions add column if not exists renewal_notice_sent_at timestamptz;
alter table public.subscriptions add column if not exists cancel_requested_at timestamptz;
alter table public.subscriptions add column if not exists cancel_reason text;
alter table public.subscriptions add column if not exists asaas_installment_id text;
alter table public.subscriptions drop constraint if exists subscriptions_plan_family_check;
alter table public.subscriptions add constraint subscriptions_plan_family_check
  check (plan_family is null or plan_family in ('basico', 'premium'));
alter table public.subscriptions drop constraint if exists subscriptions_period_months_check;
alter table public.subscriptions add constraint subscriptions_period_months_check
  check (period_months is null or period_months in (1, 6, 12));
alter table public.subscriptions drop constraint if exists subscriptions_payment_method_check;
alter table public.subscriptions add constraint subscriptions_payment_method_check
  check (payment_method is null or payment_method in ('pix', 'boleto', 'cartao'));
create unique index if not exists subscriptions_asaas_installment_unique_idx
  on public.subscriptions (asaas_installment_id) where asaas_installment_id is not null;
create unique index if not exists subscriptions_asaas_subscription_unique_idx
  on public.subscriptions (asaas_subscription_id)
  where asaas_subscription_id is not null and asaas_subscription_id not like '\_\_provisioning\_\_%';
-- início do trial registrado (as assinaturas de hoje começaram o trial ao serem criadas)
update public.subscriptions set trial_started_at = created_at where trial_started_at is null and trial_ends_at is not null;

-- ---------------------------------------------------------------- avulsos contratados junto com o Básico
create table if not exists public.subscription_items (
  id                    uuid primary key default gen_random_uuid(),
  subscription_id       uuid not null references public.subscriptions (id) on delete cascade,
  addon_code            text not null references public.addon_catalog (code),
  quantity              smallint not null default 1 check (quantity = 1),
  unit_price_cents      integer not null check (unit_price_cents > 0),  -- valor contratado no período
  added_at              timestamptz not null default now(),
  removed_at            timestamptz
);
create unique index if not exists subscription_items_active_unique_idx
  on public.subscription_items (subscription_id, addon_code) where removed_at is null;

-- ---------------------------------------------------------------- contratação em aberto (até o pagamento)
create table if not exists public.subscription_checkouts (
  id                    uuid primary key default gen_random_uuid(),
  profile_id            uuid not null references public.profiles (id) on delete cascade,
  community_id          uuid not null references public.communities (id) on delete cascade,
  subscription_id       uuid references public.subscriptions (id) on delete set null,
  kind                  text not null default 'nova' check (kind in ('nova', 'renovacao')),
  plan_family           text not null check (plan_family in ('basico', 'premium')),
  period_months         smallint not null check (period_months in (1, 6, 12)),
  payment_method        text not null check (payment_method in ('pix', 'boleto', 'cartao')),
  installment_count     smallint not null default 1 check (installment_count between 1 and 12),
  addon_codes           text[] not null default '{}',
  breakdown             jsonb not null,           -- preços usados (plano, avulsos, descontos), congelados
  total_cents           integer not null check (total_cents > 0),
  asaas_payment_id      text unique,
  asaas_installment_id  text unique,
  asaas_subscription_id text unique,
  invoice_url           text,
  status                text not null default 'aberto' check (status in ('aberto', 'pago', 'cancelado', 'expirado', 'falhou')),
  created_at            timestamptz not null default now(),
  paid_at               timestamptz
);
create index if not exists subscription_checkouts_profile_idx on public.subscription_checkouts (profile_id, status);
-- no máximo uma contratação em aberto por pessoa e comunidade (evita cobrança duplicada)
create unique index if not exists subscription_checkouts_open_unique_idx
  on public.subscription_checkouts (profile_id, community_id) where status = 'aberto';

-- ---------------------------------------------------------------- token do cartão (só o servidor lê)
create table if not exists public.billing_card_tokens (
  id                  uuid primary key default gen_random_uuid(),
  profile_id          uuid not null references public.profiles (id) on delete cascade,
  asaas_customer_id   text not null,
  token               text not null,
  brand               text,
  last4               text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  created_at          timestamptz not null default now(),
  revoked_at          timestamptz,
  unique (profile_id, token)
);
alter table public.subscriptions add column if not exists card_token_id uuid references public.billing_card_tokens (id) on delete set null;

-- ---------------------------------------------------------------- cobranças: dados do novo modelo
alter table public.payment_charges add column if not exists checkout_id uuid references public.subscription_checkouts (id) on delete set null;
alter table public.payment_charges add column if not exists payment_method text;
alter table public.payment_charges add column if not exists installment_count smallint;
alter table public.payment_charges add column if not exists installment_number smallint;
alter table public.payment_charges add column if not exists asaas_installment_id text;
alter table public.payment_charges add column if not exists received_at timestamptz;
alter table public.payment_charges add column if not exists refunded_at timestamptz;
alter table public.payment_charges add column if not exists chargeback_at timestamptz;
alter table public.payment_charges add column if not exists status_reason text;
create index if not exists payment_charges_installment_idx on public.payment_charges (asaas_installment_id);

create table if not exists public.payment_charge_events (
  id                  uuid primary key default gen_random_uuid(),
  payment_charge_id   uuid references public.payment_charges (id) on delete set null,
  asaas_payment_id    text,
  event               text not null,
  reason             text,
  webhook_event_id    uuid,
  created_at          timestamptz not null default now()
);
create index if not exists payment_charge_events_charge_idx on public.payment_charge_events (payment_charge_id);

-- ---------------------------------------------------------------- pedidos de cancelamento e reembolso
create table if not exists public.refund_requests (
  id                  uuid primary key default gen_random_uuid(),
  subscription_id     uuid not null references public.subscriptions (id) on delete cascade,
  profile_id          uuid not null references public.profiles (id) on delete cascade,
  requested_at        timestamptz not null default now(),
  reason              text check (reason is null or char_length(reason) <= 1000),
  kind                text not null check (kind in ('arrependimento', 'cancelamento_renovacao')),
  status              text not null default 'solicitado' check (status in ('solicitado', 'reembolsado', 'sem_reembolso', 'falhou')),
  canceled_at         timestamptz,
  refund_amount_cents integer,
  asaas_reference     text,
  updated_at          timestamptz not null default now()
);
create index if not exists refund_requests_sub_idx on public.refund_requests (subscription_id);

-- ---------------------------------------------------------------- avisos do Asaas: situação do processamento
alter table public.webhook_events add column if not exists process_status text not null default 'processado';
alter table public.webhook_events drop constraint if exists webhook_events_process_status_check;
alter table public.webhook_events add constraint webhook_events_process_status_check
  check (process_status in ('recebido', 'processado', 'falhou'));
alter table public.webhook_events add column if not exists attempts smallint not null default 0;
alter table public.webhook_events add column if not exists last_error text;

-- ---------------------------------------------------------------- RLS e permissões
alter table public.billing_settings enable row level security;
alter table public.plan_prices enable row level security;
alter table public.plan_discounts enable row level security;
alter table public.addon_catalog enable row level security;
alter table public.subscription_items enable row level security;
alter table public.subscription_checkouts enable row level security;
alter table public.billing_card_tokens enable row level security;
alter table public.payment_charge_events enable row level security;
alter table public.refund_requests enable row level security;

-- preços, descontos, avulsos e configuração: todos leem (a tela calcula com eles); só o master edita
drop policy if exists billing_settings_read on public.billing_settings;
create policy billing_settings_read on public.billing_settings for select to authenticated using (true);
drop policy if exists billing_settings_master on public.billing_settings;
create policy billing_settings_master on public.billing_settings for update to authenticated using (public.is_master()) with check (public.is_master());
drop policy if exists plan_prices_read on public.plan_prices;
create policy plan_prices_read on public.plan_prices for select to authenticated using (true);
drop policy if exists plan_prices_master on public.plan_prices;
create policy plan_prices_master on public.plan_prices for all to authenticated using (public.is_master()) with check (public.is_master());
drop policy if exists plan_discounts_read on public.plan_discounts;
create policy plan_discounts_read on public.plan_discounts for select to authenticated using (true);
drop policy if exists plan_discounts_master on public.plan_discounts;
create policy plan_discounts_master on public.plan_discounts for all to authenticated using (public.is_master()) with check (public.is_master());
drop policy if exists addon_catalog_read on public.addon_catalog;
create policy addon_catalog_read on public.addon_catalog for select to authenticated using (true);
drop policy if exists addon_catalog_master on public.addon_catalog;
create policy addon_catalog_master on public.addon_catalog for all to authenticated using (public.is_master()) with check (public.is_master());
grant select on public.billing_settings, public.plan_prices, public.plan_discounts, public.addon_catalog to authenticated;
grant update on public.billing_settings to authenticated;
grant insert, update, delete on public.plan_prices, public.plan_discounts, public.addon_catalog to authenticated;

-- dados financeiros: a pessoa só LÊ o que é dela; escrita só pelo servidor (service role)
drop policy if exists subscription_items_own on public.subscription_items;
create policy subscription_items_own on public.subscription_items for select to authenticated
  using (exists (select 1 from public.subscriptions s where s.id = subscription_id and (s.profile_id = auth.uid() or public.is_master())));
drop policy if exists subscription_checkouts_own on public.subscription_checkouts;
create policy subscription_checkouts_own on public.subscription_checkouts for select to authenticated
  using (profile_id = auth.uid() or public.is_master());
drop policy if exists refund_requests_own on public.refund_requests;
create policy refund_requests_own on public.refund_requests for select to authenticated
  using (profile_id = auth.uid() or public.is_master());
drop policy if exists payment_charge_events_own on public.payment_charge_events;
create policy payment_charge_events_own on public.payment_charge_events for select to authenticated
  using (public.is_master());
grant select on public.subscription_items, public.subscription_checkouts, public.refund_requests, public.payment_charge_events to authenticated;
-- billing_card_tokens: nenhuma política e nenhum grant para o app (o token nunca chega ao navegador)
revoke all on public.billing_card_tokens from public, anon, authenticated;

-- ---------------------------------------------------------------- trial: 21 dias sempre (pedido de 30/11/2026)
create or replace function public.member_trial_length(p_at timestamp with time zone default now())
returns interval language sql stable set search_path to ''
as $$ select make_interval(days => coalesce((select trial_days from public.billing_settings where id = 1), 21)::int) $$;

commit;

-- Rollback (as tabelas novas não têm dados antigos):
-- drop table if exists public.payment_charge_events, public.refund_requests, public.subscription_items,
--   public.subscription_checkouts cascade; alter table public.subscriptions drop column card_token_id;
-- drop table if exists public.billing_card_tokens, public.addon_catalog, public.plan_discounts, public.plan_prices,
--   public.billing_settings;
-- alter table public.subscriptions drop column plan_family, drop column period_months, drop column payment_method,
--   drop column installment_count, drop column auto_renew, drop column trial_started_at, drop column contracted_at,
--   drop column renewal_notice_sent_at, drop column cancel_requested_at, drop column cancel_reason,
--   drop column asaas_installment_id;
-- alter table public.payment_charges drop column checkout_id, ... (colunas novas acima);
-- os valores 'expired' e 'chargeback' do enum não podem ser removidos (ficam sem uso).
-- member_trial_length: voltar ao texto de 20261227... (21 dias até 31/12/2026, 7 depois).
