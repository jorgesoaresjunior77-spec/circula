-- Rodada 30/11/2026: "Dica do Círcula" todo dia às 18h (Brasília), no Feed e em cada Círculo.
-- Cada dica fala de UMA funcionalidade do app e traz um botão que leva direto a ela (posts.cta_nav).
-- As dicas são pré-cadastradas (escritas uma vez, a pedido da usuária em 30/11/2026) e sorteadas entre as
-- menos usadas, para não repetir: nada é gerado na hora (regra do Círcula).
begin;

alter table public.posts add column if not exists cta_nav text;
alter table public.posts add column if not exists cta_label text;
alter table public.posts drop constraint if exists posts_cta_check;
alter table public.posts add constraint posts_cta_check check (
  (cta_nav is null or char_length(cta_nav) <= 40) and (cta_label is null or char_length(cta_label) <= 40)
);

create table if not exists public.app_feature_tips (
  id          bigserial primary key,
  body        text not null check (char_length(body) between 10 and 600),
  nav_key     text not null check (char_length(nav_key) <= 40),
  cta_label   text not null check (char_length(cta_label) <= 40),
  active      boolean not null default true,
  used_count  integer not null default 0,
  last_used_at timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.app_feature_tips enable row level security;
drop policy if exists app_feature_tips_staff on public.app_feature_tips;
create policy app_feature_tips_staff on public.app_feature_tips for all to authenticated
  using (public.can_edit_morning_messages()) with check (public.can_edit_morning_messages());
grant select, insert, update, delete on table public.app_feature_tips to authenticated;
grant usage, select on sequence public.app_feature_tips_id_seq to authenticated;

insert into public.app_feature_tips (body, nav_key, cta_label)
select v.body, v.nav, v.label
from (values
  ('💧 Já bebeu água hoje? Na ferramenta Água você define a sua meta do dia e marca cada copo. O Círcula lembra você de se hidratar.', 'agua', 'Abrir a Água'),
  ('📅 Sabia que o Círcula tem agenda? Anote compromissos, lembretes e veja os feriados do mês, tudo num lugar só.', 'agenda', 'Abrir a Agenda'),
  ('⚖️ Quer acompanhar o seu IMC? Coloque o peso e a altura e veja o resultado explicado de um jeito simples.', 'imc', 'Calcular o IMC'),
  ('🌅 Antes de Tudo: uma lista de hábitos para começar a manhã com calma. Marque o que já fez e comece o dia mais leve.', 'antes-de-tudo', 'Abrir o Antes de Tudo'),
  ('🌍 No Relógio do mundo você vê a hora e o clima em qualquer cidade e ainda escolhe o modelo do seu relógio na página inicial.', 'relogio', 'Abrir o Relógio'),
  ('🌤️ A previsão do tempo segue a localização do seu celular. Toque e veja a semana inteira, hora a hora.', 'tempo', 'Ver a previsão'),
  ('💬 Os Círculos são grupos por tema: séries, viagens, corrida, maternidade e muito mais. Entre em um e diga oi!', 'circulos', 'Ver os Círculos'),
  ('📍 Na Minha cidade você encontra lojas, profissionais e eventos indicados por outras mulheres, com estrelas e comentários.', 'cidade', 'Abrir a Minha cidade'),
  ('⭐ Conhece um lugar ótimo na sua cidade? Cadastre na Minha cidade e ajude outras mulheres a encontrar.', 'cidade', 'Indicar um lugar'),
  ('🎉 Fique de olho nos Eventos da comunidade: encontros presenciais e online, com confirmação de presença.', 'eventos', 'Ver os Eventos'),
  ('🍽️ As Receitas da nutricionista estão em formato de revista, com ingredientes e modo de preparo. Escolha a de hoje!', 'receitas', 'Ver as Receitas'),
  ('🛒 Abriu uma receita? Toque em Adicionar ingredientes à minha lista e diga para quantas pessoas: o Círcula calcula as compras.', 'receitas', 'Escolher uma receita'),
  ('👩‍🍳 Vai receber visitas? O Meu Chef monta o cardápio do encontro com as receitas e leva tudo para a lista de compras.', 'cardapio', 'Abrir o Meu Chef'),
  ('🧾 A Lista de Compras tem modo supermercado: marque o que já pegou, veja o total e compare preços entre mercados.', 'lista', 'Abrir a Lista'),
  ('🏋️‍♀️ Se exercite em casa: escolha quanto tempo tem e o que quer trabalhar, e o treino é montado na hora, com a mulher em 3D mostrando o movimento.', 'exercicios', 'Começar um treino'),
  ('🙏 O Diário da Gratidão traz uma oração por dia e um espaço para as suas 5 gratidões. Só você vê o que escreve.', 'diario', 'Abrir o Diário'),
  ('🌻 No Meu Jardim, cada desafio cumprido faz a sua flor crescer. Já regou a sua hoje?', 'jardim', 'Ver o Meu Jardim'),
  ('📚 Dicas de leitura: livros escolhidos para inspirar, com resumo e o link para comprar.', 'leitura', 'Ver as Dicas de leitura'),
  ('🌬️ Um minuto para respirar: a Respiração guia você em exercícios curtos para acalmar o corpo e a mente.', 'respiracao', 'Respirar agora'),
  ('🎧 A Playlist do Círcula tem músicas para relaxar, se movimentar e começar o dia. Ouça no Spotify.', 'playlist', 'Abrir a Playlist'),
  ('🌿 O Wellness reúne matérias sobre bem-estar, sono, autocuidado e saúde da mulher.', 'wellness', 'Ler o Wellness'),
  ('🎬 Sem ideia do que assistir? As Dicas de Séries e Filmes têm filtro por gênero, plataforma e faixa etária.', 'series', 'Ver as dicas'),
  ('✈️ Planejando uma viagem? As Dicas de Viagem mostram destinos por estado e cidade, e para quem vai viajar.', 'viagens', 'Ver os destinos'),
  ('🚗 O Carro em Dia responde mais de 80 dúvidas sobre carro e tem a Tabela FIPE para ver o valor de um carro.', 'carro', 'Abrir o Carro em Dia'),
  ('💰 Na Finanças você anota gastos e ganhos, vê gráficos do mês e lança compras parceladas sem confusão.', 'financas', 'Abrir a Finanças'),
  ('🧮 Rachei: divida a conta do restaurante ou da viagem entre as amigas, com quem pagou o quê e quanto cada uma deve.', 'rachei', 'Abrir o Rachei'),
  ('📈 Nas Cotações você acompanha Dólar, Euro, Bitcoin e Ethereum e vê quanto cada um subiu em 7, 30 ou 90 dias.', 'cotacoes', 'Ver as Cotações'),
  ('🤰 Mom & Baby: a gestação semana a semana e um tira-dúvidas do bebê de 0 a 2 anos, com carinho e informação clara.', 'maternidade', 'Abrir Mom & Baby'),
  ('💍 Vai casar? O Casamento organiza convidados, confirmação de presença, lista de presentes, orçamento e checklist.', 'casamento', 'Abrir o Casamento'),
  ('🌸 Conheça os pacotes de emagrecimento do Fluir & Florescer e, se quiser, fale com a nutricionista pelo WhatsApp.', 'fluir', 'Ver o Fluir & Florescer'),
  ('💌 Chame uma amiga para o Círcula! Em Convide, você manda o convite pelo WhatsApp com uma mensagem pronta.', 'convite', 'Convidar uma amiga'),
  ('🪪 Já arrumou o seu perfil? Coloque foto, capa, fotos da galeria e conte um pouco sobre você.', 'perfil', 'Abrir o meu perfil'),
  ('🔖 Viu algo que quer guardar? Salve publicações e lugares e encontre tudo depois em Meus salvos.', 'salvos', 'Ver Meus salvos'),
  ('❓ Ficou com alguma dúvida sobre o app? A Central de Ajuda tem busca e respostas para tudo.', 'ajuda', 'Abrir a Ajuda'),
  ('🛍️ Na Loja estão os e-books e produtos digitais da nutricionista, para ler aqui mesmo no app.', 'loja', 'Ver a Loja'),
  ('✨ Com o Círcula Premium você leva todos os conteúdos e ferramentas numa assinatura só, com desconto.', 'planos', 'Conhecer o Premium'),
  ('📊 Sabia que dá para criar enquetes? No Feed ou num Círculo, toque em Enquete e deixe as meninas votarem.', 'feed', 'Criar uma enquete'),
  ('📸 Compartilhe o seu dia no Feed: uma foto, uma conquista, uma receita que deu certo. A comunidade adora!', 'feed', 'Ir para o Feed'),
  ('🗣️ Tem uma ideia ou achou algum problema no app? Conte pra gente em Encontrou algum problema?, no fim da página inicial.', 'feedback', 'Enviar uma sugestão'),
  ('📖 A Revista Círcula Magazine traz edições novas para ler virando as páginas com o dedo. Já viu a última?', 'inicio', 'Ver a revista'),
  ('🌙 Antes de dormir, que tal registrar três coisas boas do seu dia no Diário da Gratidão?', 'diario', 'Escrever no Diário'),
  ('💧 Dica rápida: deixe a sua meta de água no app e marque um copo agora. Pequenos hábitos fazem diferença.', 'agua', 'Marcar um copo'),
  ('🤝 Os Círculos ficam mais gostosos com você: entre em um tema que combina com você e puxe uma conversa.', 'circulos', 'Entrar num Círculo'),
  ('🏪 Tem um negócio? Na Minha cidade, toque em Este negócio é meu para reivindicar o cadastro e pedir destaque.', 'cidade', 'Abrir a Minha cidade'),
  ('🧑‍🍳 Receita favorita? Salve, monte a lista de compras e marque no modo supermercado na hora da compra.', 'lista', 'Abrir a Lista'),
  ('🧘‍♀️ Dia corrido? Um treino de 10 minutos em casa já ajuda. O Se exercite monta para você.', 'exercicios', 'Treinar 10 minutos'),
  ('🗓️ Feriado chegando? A Agenda mostra todos os feriados e pontos facultativos do ano.', 'agenda', 'Ver os feriados')
) as v(body, nav, label)
where not exists (select 1 from public.app_feature_tips t where t.body = v.body);

create or replace function public.post_feature_tips()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_count integer := 0;
  v_tip   record;
  c       record;
begin
  -- uma postagem por lugar (Feed de cada comunidade e cada Círculo), por dia
  for c in
    select m.id as community_id, null::uuid as circle_id, m.owner_id
    from public.communities m where m.owner_id is not null
    union all
    select cc.community_id, cc.id, m.owner_id
    from public.community_circles cc join public.communities m on m.id = cc.community_id
    where m.owner_id is not null
  loop
    if exists (
      select 1 from public.posts p
      where p.community_id = c.community_id
        and p.circle_id is not distinct from c.circle_id
        and p.title = 'Dica do Círcula'
        and (p.created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
    ) then
      continue;
    end if;

    -- sorteio entre as dicas menos usadas (não repete até passar por todas)
    select id, body, nav_key, cta_label into v_tip
    from public.app_feature_tips
    where active
    order by used_count, random()
    limit 1;
    if v_tip.id is null then return v_count; end if;

    insert into public.posts (community_id, circle_id, author_id, content, title, post_type, cta_nav, cta_label)
    values (c.community_id, c.circle_id, c.owner_id, v_tip.body, 'Dica do Círcula', 'standard', v_tip.nav_key, v_tip.cta_label);
    update public.app_feature_tips set used_count = used_count + 1, last_used_at = now() where id = v_tip.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_feature_tips() from public, anon, authenticated;

-- 18h em Brasília = 21h UTC
select cron.unschedule('dicas-do-circula') where exists (select 1 from cron.job where jobname = 'dicas-do-circula');
select cron.schedule('dicas-do-circula', '0 21 * * *', 'select public.post_feature_tips()');

commit;
