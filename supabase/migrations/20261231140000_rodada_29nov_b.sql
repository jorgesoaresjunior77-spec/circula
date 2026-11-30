-- Rodada 29/11/2026 (parte 2).
begin;

-- 1) Receitas: para quantas pessoas a receita foi escrita (base do cálculo da lista de compras).
alter table public.community_content add column if not exists servings smallint;
alter table public.community_content drop constraint if exists community_content_servings_check;
alter table public.community_content add constraint community_content_servings_check
  check (servings is null or servings between 1 and 50);

commit;
