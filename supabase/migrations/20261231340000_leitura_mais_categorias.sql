-- 07/12/2026: Dicas de Leitura ganha mais categorias de livros (14 novas, além das 7 que já existiam).
-- Só amplia a lista aceita pela coluna `theme`; nenhum livro cadastrado muda. Aditiva e reversível.
begin;

alter table public.reading_tips drop constraint if exists reading_tips_theme_check;
alter table public.reading_tips add constraint reading_tips_theme_check check (theme in (
  'longevidade', 'neurociencia', 'saude', 'desenvolvimento_pessoal',
  'inteligencia_emocional', 'habitos_comportamento', 'qualidade_de_vida',
  'alimentacao_nutricao', 'emagrecimento', 'saude_mental', 'espiritualidade',
  'relacionamentos', 'maternidade', 'mulher_feminilidade', 'financas_prosperidade',
  'produtividade_foco', 'sono_descanso', 'atividade_fisica', 'biografias',
  'romance_ficcao', 'infantil'
));

commit;
-- Rollback (só se nenhum livro usar as categorias novas): recriar reading_tips_theme_check com as 7 categorias originais
-- (longevidade, neurociencia, saude, desenvolvimento_pessoal, inteligencia_emocional, habitos_comportamento, qualidade_de_vida).
