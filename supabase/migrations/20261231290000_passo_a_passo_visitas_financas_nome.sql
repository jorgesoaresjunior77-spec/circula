-- Rodada 01/12/2026 (madrugada). Aditiva e idempotente. Rollback no rodapé.
--  1. profiles.financas_nome: cada membro dá um nome para a própria tela de Finanças.
--  2. my_recent_profile_visitors(): quem visitou o MEU perfil nas últimas 24 horas (foto e nome),
--     usando a tabela profile_visits que já existe (nada de tabela nova).
--  3. post_passo_a_passo(): a cada 2 dias, à meia-noite de Brasília, o Feed de cada comunidade recebe
--     o "Passo a passo do Círcula" com UM guia, na ordem, e recomeça quando acaba. O texto é fixo
--     (o mesmo de src/lib/passoAPasso.ts); o botão abre o guia com figuras (cta_nav = 'passo:<guia>').
begin;

-- 1 ------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists financas_nome text;
alter table public.profiles drop constraint if exists profiles_financas_nome_check;
alter table public.profiles add constraint profiles_financas_nome_check
  check (financas_nome is null or char_length(btrim(financas_nome)) between 1 and 40);

-- 2 ------------------------------------------------------------------------------------------
create or replace function public.my_recent_profile_visitors()
returns table (visitor_id uuid, full_name text, avatar_url text, visited_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select v.visitor_id, p.full_name, p.avatar_url, max(v.created_at) as visited_at
  from public.profile_visits v
  join public.profiles p on p.id = v.visitor_id
  where v.profile_id = (select auth.uid())
    and v.created_at > now() - interval '24 hours'
  group by v.visitor_id, p.full_name, p.avatar_url
  order by max(v.created_at) desc
  limit 30
$$;
revoke all on function public.my_recent_profile_visitors() from public, anon;
grant execute on function public.my_recent_profile_visitors() to authenticated;

-- 3 ------------------------------------------------------------------------------------------
create or replace function public.post_passo_a_passo()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_hoje  date := (now() at time zone 'America/Sao_Paulo')::date;
  v_dias  integer := v_hoje - date '2026-12-02';
  v_total integer;
  v_guia  record;
  v_count integer := 0;
  c       record;
begin
  -- dia sim, dia não (a contagem começa em 02/12/2026)
  if v_dias < 0 or v_dias % 2 <> 0 then
    return 0;
  end if;

  create temporary table if not exists _guias (ord integer, slug text, body text, label text) on commit drop;
  truncate _guias;
  insert into _guias (ord, slug, body, label) values
    (0, 'navegar', '🧭 Passo a passo: como andar pelo Círcula sem se perder. Veja o menu de baixo, o botão Voltar e como atualizar a página puxando a tela para baixo.', 'Ver o passo a passo'),
    (1, 'feed', '📸 Passo a passo: como publicar uma mensagem ou uma foto no Feed e comentar nas publicações das outras meninas.', 'Ver o passo a passo'),
    (2, 'perfil', '🪪 Passo a passo: como colocar a sua foto, a capa e um pouco sobre você no seu perfil. E agora dá para ver quem visitou o seu perfil nas últimas 24 horas!', 'Ver o passo a passo'),
    (3, 'sino', '🔔 Passo a passo: o que é o sino no alto da página inicial e como ver os seus avisos.', 'Ver o passo a passo'),
    (4, 'agua', '💧 Passo a passo: como usar a Água para acompanhar quanto você bebe no dia.', 'Ver o passo a passo'),
    (5, 'agenda', '📅 Passo a passo: como anotar compromissos na Agenda do Círcula e ver os feriados do mês.', 'Ver o passo a passo'),
    (6, 'imc', '⚖️ Passo a passo: como calcular o IMC e registrar o seu peso na Minha evolução.', 'Ver o passo a passo'),
    (7, 'circulos', '💬 Passo a passo: como entrar num Círculo, seguir e conversar com quem gosta do mesmo tema que você.', 'Ver o passo a passo'),
    (8, 'receitas', '🍽️ Passo a passo: como abrir uma receita e mandar os ingredientes direto para a sua lista de compras.', 'Ver o passo a passo'),
    (9, 'lista', '🛒 Passo a passo: como usar a Lista de Compras e o modo supermercado na hora de fazer as compras.', 'Ver o passo a passo'),
    (10, 'cardapio', '👩‍🍳 Passo a passo: como o Meu Chef monta o cardápio do seu encontro e leva tudo para a lista de compras.', 'Ver o passo a passo'),
    (11, 'exercicios', '🏋️‍♀️ Passo a passo: como montar um treino curtinho para fazer em casa no Se exercite.', 'Ver o passo a passo'),
    (12, 'diario', '🙏 Passo a passo: como escrever as suas gratidões no Diário. Só você vê o que escreve.', 'Ver o passo a passo'),
    (13, 'jardim', '🌻 Passo a passo: como fazer o desafio do dia e ver a sua flor crescer no Meu Jardim.', 'Ver o passo a passo'),
    (14, 'financas', '💰 Passo a passo: como anotar gastos e ganhos na Finanças, lançar compras parceladas e dar um nome para a sua tela.', 'Ver o passo a passo'),
    (15, 'cidade', '📍 Passo a passo: como encontrar e indicar lugares e profissionais na Minha cidade.', 'Ver o passo a passo'),
    (16, 'eventos', '🎉 Passo a passo: como ver os próximos Eventos da comunidade e confirmar a sua presença.', 'Ver o passo a passo'),
    (17, 'loja', '🛍️ Passo a passo: como encontrar e ler os e-books da Loja aqui mesmo no app.', 'Ver o passo a passo'),
    (18, 'help-nutri', '🩺 Passo a passo: como mandar a sua dúvida para a nutricionista pelo Help Nutri.', 'Ver o passo a passo'),
    (19, 'convite', '💌 Passo a passo: como convidar uma amiga para o Círcula pelo WhatsApp.', 'Ver o passo a passo'),
    (20, 'respiracao', '🌬️ Passo a passo: como fazer um exercício de respiração em poucos minutos.', 'Ver o passo a passo'),
    (21, 'tempo', '🌤️ Passo a passo: como ver a previsão do tempo da sua cidade, hora a hora.', 'Ver o passo a passo'),
    (22, 'planos', '✨ Passo a passo: como ver o que cada plano do Círcula libera e como assinar.', 'Ver o passo a passo'),
    (23, 'ajuda', '❓ Passo a passo: como encontrar a resposta para as suas dúvidas na Central de Ajuda.', 'Ver o passo a passo');

  select count(*) into v_total from _guias;
  select * into v_guia from _guias where ord = (v_dias / 2) % v_total;

  for c in
    select m.id as community_id, m.owner_id from public.communities m where m.owner_id is not null
  loop
    if exists (
      select 1 from public.posts p
      where p.community_id = c.community_id and p.circle_id is null
        and p.title = 'Passo a passo do Círcula'
        and (p.created_at at time zone 'America/Sao_Paulo')::date = v_hoje
    ) then
      continue;
    end if;
    insert into public.posts (community_id, circle_id, author_id, content, title, post_type, cta_nav, cta_label)
    values (c.community_id, null, c.owner_id,
            v_guia.body || E'\n\nToque no botão abaixo e veja com calma, com figuras, passo a passo.',
            'Passo a passo do Círcula', 'standard', 'passo:' || v_guia.slug, v_guia.label);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_passo_a_passo() from public, anon, authenticated;

-- meia-noite em Brasília = 03h UTC
select cron.unschedule('passo-a-passo') where exists (select 1 from cron.job where jobname = 'passo-a-passo');
select cron.schedule('passo-a-passo', '0 3 * * *', 'select public.post_passo_a_passo()');

commit;
-- Rollback:
--   select cron.unschedule('passo-a-passo');
--   drop function public.post_passo_a_passo(); drop function public.my_recent_profile_visitors();
--   alter table public.profiles drop constraint profiles_financas_nome_check; alter table public.profiles drop column financas_nome;
