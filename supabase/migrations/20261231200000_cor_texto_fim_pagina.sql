-- Rodada 30/11/2026 (E2): cor dos textos do fim da página (de "Termos de Uso" até a última frase),
-- escolhida no Painel conforme a imagem de fundo: 'branco' (imagem escura) ou 'preto' (imagem clara).
-- null = como é hoje (cores do tema).
alter table public.home_decor add column if not exists end_text_color text;
alter table public.home_decor drop constraint if exists home_decor_end_text_color_check;
alter table public.home_decor add constraint home_decor_end_text_color_check
  check (end_text_color is null or end_text_color in ('branco', 'preto'));
-- Rollback: alter table public.home_decor drop column end_text_color;
