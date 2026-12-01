-- 01/12/2026: título de cada lançamento das Finanças (ex.: "Conta de luz"), opcional.
alter table public.fin_lancamentos add column if not exists titulo text;
alter table public.fin_lancamentos drop constraint if exists fin_lancamentos_titulo_check;
alter table public.fin_lancamentos add constraint fin_lancamentos_titulo_check check (titulo is null or char_length(titulo) <= 80);
-- Rollback: alter table public.fin_lancamentos drop column titulo;
