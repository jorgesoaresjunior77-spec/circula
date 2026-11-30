-- Rodada 29/11/2026 (parte 3).
-- 1) Postagem da Nutri Marluce todos os dias às 4h (Brasília) em TODOS os Círculos.
--    Só mensagens cadastradas (voz "circulos" do Painel → Agenda → Incentivo das 5h); nada é gerado na hora.
--    Os textos abaixo foram escritos uma vez, a pedido da usuária em 29/11/2026, e ficam editáveis no Painel.
-- 2) Mais recados para o incentivo das 5h no Feed (as três vozes).
begin;

alter table public.daily_morning_messages drop constraint if exists daily_morning_messages_signer_check;
alter table public.daily_morning_messages add constraint daily_morning_messages_signer_check
  check (signer in ('marluce', 'circula', 'fluir', 'circulos'));

insert into public.daily_morning_messages (body, signer, active)
select v.body, 'circulos', true
from (values
  ('E aí, meninas, o que vamos fazer hoje? 💛'),
  ('Bom dia, meninas! Qual é o plano de hoje? Contem aqui pra gente. 🌸'),
  ('E aí, meninas, como vocês acordaram hoje? Conta aqui embaixo! ☀️'),
  ('Bom dia! Qual é a primeira coisa boa que você vai fazer por você hoje? 🌷'),
  ('Meninas, bom dia! Alguém aí já tomou o primeiro copo de água? 💧'),
  ('E aí, meninas, qual é a novidade de hoje? Quero saber de vocês! ✨'),
  ('Bom dia, Círculo! Quem topa contar uma pequena vitória de ontem? 🌼'),
  ('E aí, meninas, que tal combinarmos uma coisa leve para hoje? Eu começo: uma caminhada curtinha. E vocês? 🚶‍♀️'),
  ('Bom dia! Qual música está tocando na cabeça de vocês hoje? 🎶'),
  ('Meninas, bom dia! O que não pode faltar no dia de hoje? ☕'),
  ('E aí, meninas, qual é o desafio de hoje? Vamos juntas! 💪'),
  ('Bom dia, flores! Uma palavra para descrever como você está hoje? 🌺'),
  ('E aí, meninas, o que vocês estão planejando para o fim de semana? 🌿'),
  ('Bom dia! Quem aqui vai se dar um momento de pausa hoje? Contem como vai ser. 🍃'),
  ('Meninas, bom dia! Qual foi a melhor dica que vocês aprenderam esta semana? 💡'),
  ('E aí, meninas, qual é o assunto de hoje no nosso Círculo? Puxem a conversa! 💬'),
  ('Bom dia! O que deixaria o dia de hoje mais leve para você? 🌸'),
  ('E aí, meninas, alguém tem uma indicação boa para compartilhar hoje? 📌'),
  ('Bom dia, Círculo! Como está o coração de vocês hoje? 💗'),
  ('Meninas, bom dia! Vamos fazer deste dia um dia bom? Me contem o primeiro passo. 🌞')
) as v(body)
where not exists (select 1 from public.daily_morning_messages d where d.body = v.body);

insert into public.daily_morning_messages (body, signer, active)
select v.body, v.signer, true
from (values
  ('Bom dia, minhas queridas! 🌸 Hoje o convite é olhar para o prato com carinho: cores, calma e sem culpa. Conte comigo e com a comunidade Fluir & Florescer aqui no Círcula.', 'marluce'),
  ('Bom dia! ☀️ Cuidar de si não é egoísmo, é necessidade. Separe um tempinho só seu hoje e venha contar como foi no Círcula. 💛', 'marluce'),
  ('Bom dia, flores! 🌷 Água por perto, respiração tranquila e um passo de cada vez. Estou aqui com vocês na comunidade Fluir & Florescer.', 'marluce'),
  ('Bom dia! 🌿 Hoje, faça uma refeição sentada, sem pressa e sem tela. Parece pouco, mas faz diferença. Me conta depois aqui no Círcula!', 'marluce'),
  ('Bom dia, minhas lindas! 🌼 Não existe dia perdido: existe recomeço. Vamos juntas no seu ritmo, na comunidade Fluir & Florescer.', 'marluce'),
  ('Bom dia! 💧 Já pensou em deixar uma garrafinha de água à vista hoje? É um lembrete gentil para o seu corpo. Participe do Círcula e conte pra gente.', 'marluce'),
  ('Bom dia, queridas! 🍃 Movimento também é cuidado: uma caminhada, uma dança na sala, um alongamento. Escolha o seu e compartilhe no Círcula.', 'marluce'),
  ('Bom dia! 🌻 O que você faz todos os dias importa mais do que o que faz de vez em quando. Pequenos hábitos, grandes caminhos. Estou com você!', 'marluce'),
  ('Bom dia! ☀️ O Círcula é o seu cantinho de cuidado: marque suas tarefas, passe nos Círculos e diga oi para as outras meninas. 🌸', 'circula'),
  ('Bom dia! 🌷 Hoje é um ótimo dia para registrar sua gratidão no Diário. Três coisas boas, só isso. 💛', 'circula'),
  ('Bom dia! 💧 Lembrete do Círcula: beba água e marque seus copos no app. Seu corpo agradece. ✨', 'circula'),
  ('Bom dia! 🌼 Já passou no seu Jardim hoje? Cada tarefa cumprida faz a sua flor crescer. 🌱', 'circula'),
  ('Bom dia! 💬 Os Círculos estão esperando por você: entre, comente e faça uma amiga nova hoje.', 'circula'),
  ('Bom dia! 🗓️ Confira a sua agenda no Círcula e comece o dia com tudo organizado e leve.', 'circula'),
  ('Bom dia! 🌿 No Círcula, ninguém caminha sozinha. Compartilhe uma pequena conquista hoje e inspire outra mulher.', 'circula'),
  ('Bom dia, comunidade! 🌸 No Fluir & Florescer, cada uma tem o seu tempo. Hoje, celebre o seu progresso, por menor que pareça.', 'fluir'),
  ('Bom dia! 🌷 Que tal começar o dia com um café da manhã com calma? Conte na comunidade Fluir & Florescer o que você preparou.', 'fluir'),
  ('Bom dia, meninas do Fluir! ☀️ Hoje é dia de se olhar com gentileza. Você está fazendo o seu melhor, e isso basta.', 'fluir'),
  ('Bom dia! 🍃 Fluir é seguir em frente sem se cobrar demais. Florescer é perceber o quanto você já cresceu. Bom dia para nós!', 'fluir'),
  ('Bom dia, comunidade! 💛 Compartilhe hoje uma dica que te ajuda na rotina. Juntas a gente aprende mais.', 'fluir'),
  ('Bom dia! 🌼 Um dia de cada vez, com leveza e com apoio. A comunidade Fluir & Florescer está aqui por você.', 'fluir')
) as v(body, signer)
where not exists (select 1 from public.daily_morning_messages d where d.body = v.body);

-- A voz "circulos" não entra no rodízio do Feed das 5h (post_bom_dia_marluce usa só marluce/circula/fluir).
create or replace function public.post_circulos_marluce()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_day   integer;
  v_total integer;
  v_msg   text;
  v_count integer := 0;
  c record;
begin
  v_day := (extract(epoch from (now() at time zone 'America/Sao_Paulo')::date)::bigint / 86400)::integer;
  select count(*) into v_total from public.daily_morning_messages where active and signer = 'circulos';
  if v_total = 0 then return 0; end if;

  for c in
    select cc.id, cc.community_id, m.owner_id, (row_number() over (order by cc.created_at, cc.id) - 1)::integer as n
    from public.community_circles cc
    join public.communities m on m.id = cc.community_id
    where m.owner_id is not null
  loop
    -- cada Círculo recebe uma mensagem diferente no mesmo dia; uma postagem por Círculo por dia
    select body into v_msg
    from (
      select body, row_number() over (order by id) - 1 as k
      from public.daily_morning_messages where active and signer = 'circulos'
    ) x
    where x.k = (v_day + c.n) % v_total;

    if not exists (
      select 1 from public.posts
      where circle_id = c.id and author_id = c.owner_id and title = 'Bom dia, meninas'
        and (created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
    ) then
      insert into public.posts (community_id, circle_id, author_id, content, title, post_type)
      values (c.community_id, c.id, c.owner_id, v_msg, 'Bom dia, meninas', 'standard');
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_circulos_marluce() from public, anon, authenticated;

-- 4h em Brasília = 7h UTC
select cron.unschedule('circulos-marluce') where exists (select 1 from cron.job where jobname = 'circulos-marluce');
select cron.schedule('circulos-marluce', '0 7 * * *', 'select public.post_circulos_marluce()');

commit;
