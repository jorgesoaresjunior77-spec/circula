-- 02/12/2026: Tabelinha de Menstruação e Calculadora de Alimentos. Aditiva e idempotente.
-- Tudo PESSOAL: cada mulher só vê e mexe nos próprios registros (nem a profissional vê).
--  1. menstrual_periods  — início (e fim) de cada menstruação.
--  2. menstrual_day_logs — como ela está no dia: fluxo, sintomas e humor.
--  3. food_diary         — o que comeu, por refeição (alimento da TACO, gramas e números já calculados).
--  4. food_day_results   — o resultado do botão "Calcular meu dia" (histórico).
--  5. profiles.altura_cm / profiles.atividade — para estimar o gasto do dia (o peso vem de weight_entries, o do IMC).
begin;

create table if not exists public.menstrual_periods (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  start_on    date not null,
  end_on      date,
  created_at  timestamptz not null default now(),
  constraint menstrual_periods_one_start unique (profile_id, start_on),
  constraint menstrual_periods_end_check check (end_on is null or (end_on >= start_on and end_on <= start_on + 20))
);

create table if not exists public.menstrual_day_logs (
  profile_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day         date not null,
  flow        text check (flow is null or flow in ('leve', 'medio', 'intenso')),
  symptoms    text[] not null default '{}' check (cardinality(symptoms) <= 20),
  mood        text check (mood is null or char_length(mood) <= 30),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, day)
);

create table if not exists public.food_diary (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day         date not null,
  meal        text not null check (meal in ('cafe', 'lanche_manha', 'almoco', 'lanche_tarde', 'jantar', 'ceia')),
  food_id     integer not null,
  food_name   text not null check (char_length(food_name) <= 120),
  measure     text check (measure is null or char_length(measure) <= 60),
  grams       numeric(7, 1) not null check (grams > 0 and grams <= 5000),
  kcal        numeric(7, 1) not null default 0,
  protein     numeric(6, 1) not null default 0,
  carbs       numeric(6, 1) not null default 0,
  fat         numeric(6, 1) not null default 0,
  fiber       numeric(6, 1) not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists food_diary_profile_day_idx on public.food_diary (profile_id, day);

create table if not exists public.food_day_results (
  profile_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day          date not null,
  kcal         numeric(7, 1) not null,
  target_kcal  numeric(7, 1),
  protein      numeric(6, 1) not null default 0,
  carbs        numeric(6, 1) not null default 0,
  fat          numeric(6, 1) not null default 0,
  fiber        numeric(6, 1) not null default 0,
  status       text check (status is null or char_length(status) <= 30),
  calculated_at timestamptz not null default now(),
  primary key (profile_id, day)
);

alter table public.profiles add column if not exists altura_cm smallint;
alter table public.profiles drop constraint if exists profiles_altura_cm_check;
alter table public.profiles add constraint profiles_altura_cm_check check (altura_cm is null or altura_cm between 100 and 230);
alter table public.profiles add column if not exists atividade text;
alter table public.profiles drop constraint if exists profiles_atividade_check;
alter table public.profiles add constraint profiles_atividade_check check (atividade is null or atividade in ('pouca', 'media', 'muita'));

do $$
declare t text;
begin
  foreach t in array array['menstrual_periods', 'menstrual_day_logs', 'food_diary', 'food_day_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()))', t || '_own', t);
    execute format('revoke all on table public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

commit;
-- Rollback:
--   drop table public.food_day_results, public.food_diary, public.menstrual_day_logs, public.menstrual_periods;
--   alter table public.profiles drop column altura_cm, drop column atividade;
