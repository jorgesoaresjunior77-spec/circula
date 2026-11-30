-- Rodada 30/11/2026 (E2): biblioteca de recados.
-- • Sem cadastro manual no Painel: a biblioteca fica aqui, grande e variada (motivação, alimentação saudável,
--   autocuidado, emagrecimento saudável, bem-estar, disciplina, autoestima, hábitos, reflexão, qualidade de
--   vida e participação na comunidade). Textos escritos uma vez, a pedido da usuária; nada é gerado na hora.
-- • Três remetentes: Marluce, Círcula e Fluir & Florescer (signer), identificados no título da publicação.
-- • Dois ambientes com horários próprios: Feed (5h) e Círculos (4h) — coluna "place".
-- • Sorteio que evita repetição: entre as mensagens daquele remetente e ambiente, sai uma das que estão há
--   mais tempo sem aparecer (last_used_at), sorteada.
begin;

alter table public.daily_morning_messages add column if not exists place text not null default 'feed';
alter table public.daily_morning_messages drop constraint if exists daily_morning_messages_place_check;
alter table public.daily_morning_messages add constraint daily_morning_messages_place_check check (place in ('feed', 'circulos'));
alter table public.daily_morning_messages add column if not exists last_used_at timestamptz;

-- os recados dos Círculos (voz antiga "circulos") passam a ser da Marluce, no ambiente Círculos
update public.daily_morning_messages set signer = 'marluce', place = 'circulos' where signer = 'circulos';

insert into public.daily_morning_messages (body, signer, place, active)
select v.body, v.signer, v.place, true
from (values
  -- ================= FEED · Marluce =================
  ('Bom dia, minhas queridas! 🌸 Comer bem não é fazer dieta perfeita: é escolher melhor, um prato de cada vez. Vamos juntas hoje?', 'marluce', 'feed'),
  ('Bom dia! ☀️ Um prato colorido é um prato cheio de nutrientes. Que tal colocar uma cor nova na sua refeição de hoje?', 'marluce', 'feed'),
  ('Bom dia, flores! 💧 Antes do café, um copo de água. É um gesto simples que o seu corpo agradece.', 'marluce', 'feed'),
  ('Bom dia! 🌿 Emagrecer com saúde é constância, não pressa. Respeite o seu tempo e celebre cada pequena mudança.', 'marluce', 'feed'),
  ('Bom dia, minhas lindas! 🍎 Ter frutas à vista na cozinha facilita as boas escolhas. Deixe uma fruteira bonita por perto hoje.', 'marluce', 'feed'),
  ('Bom dia! 🌷 Coma devagar, mastigue bem e preste atenção no sabor. Comer com calma também é cuidado.', 'marluce', 'feed'),
  ('Bom dia, queridas! 🥗 Metade do prato com verduras e legumes: uma regra simples que ajuda muito no dia a dia.', 'marluce', 'feed'),
  ('Bom dia! 💛 Você não precisa ser perfeita, precisa ser persistente. Um passo de cada vez, com carinho por você.', 'marluce', 'feed'),
  ('Bom dia, flores! 😴 Dormir bem também ajuda a comer melhor. Hoje, tente deitar um pouquinho mais cedo.', 'marluce', 'feed'),
  ('Bom dia! 🚶‍♀️ Movimento é remédio para o corpo e para a mente. Dez minutos de caminhada já contam.', 'marluce', 'feed'),
  ('Bom dia, minhas queridas! 🍽️ Planejar as refeições da semana evita a correria e as escolhas por impulso. Bora organizar?', 'marluce', 'feed'),
  ('Bom dia! 🌼 Olhe para o seu corpo com gratidão. Ele te leva a todos os lugares, todos os dias.', 'marluce', 'feed'),
  ('Bom dia! 🫖 Um chá sem açúcar à tarde pode ser um momento de pausa e de cuidado. Experimente hoje.', 'marluce', 'feed'),
  ('Bom dia, queridas! 🥚 Proteína no café da manhã ajuda a ter mais saciedade ao longo do dia. Que tal incluir?', 'marluce', 'feed'),
  ('Bom dia! 🌱 Disciplina é lembrar do que você quer de verdade, mesmo nos dias sem vontade. Você consegue.', 'marluce', 'feed'),
  ('Bom dia, flores! 🛒 Lista de compras pronta é meio caminho andado para uma alimentação mais saudável.', 'marluce', 'feed'),
  ('Bom dia! ✨ Comparar-se com os outros rouba a sua alegria. Compare-se só com quem você foi ontem.', 'marluce', 'feed'),
  ('Bom dia, minhas lindas! 🥑 Gordura boa também faz parte: azeite, castanhas e abacate, sempre na medida certa.', 'marluce', 'feed'),
  ('Bom dia! 🌸 Escute a sua fome: comer quando tem fome e parar quando está satisfeita é um aprendizado diário.', 'marluce', 'feed'),
  ('Bom dia, queridas! 💪 Cada escolha saudável que você faz hoje é um presente para a sua saúde de amanhã.', 'marluce', 'feed'),
  ('Bom dia! 🍋 Água com limão, com hortelã ou com rodelas de fruta: deixe a hidratação mais gostosa.', 'marluce', 'feed'),
  ('Bom dia, flores! 🌻 Dia difícil não apaga a sua caminhada. Amanhã é um novo começo, e hoje ainda dá tempo.', 'marluce', 'feed'),
  ('Bom dia! 🥕 Lanche pronto na bolsa evita aquela fome que leva a escolhas apressadas. Já separou o seu?', 'marluce', 'feed'),
  ('Bom dia, minhas queridas! 💐 Autocuidado também é dizer não quando precisa e descansar sem culpa.', 'marluce', 'feed'),
  ('Bom dia! 🍚 Arroz, feijão e salada: o básico bem feito é muito saudável. Valorize a comida de verdade.', 'marluce', 'feed'),
  ('Bom dia, queridas! 🌿 Qualidade de vida se constrói nos detalhes: água, sono, movimento e boas companhias.', 'marluce', 'feed'),
  ('Bom dia! 💬 Me conta aqui no Feed: qual hábito saudável você está construindo este mês?', 'marluce', 'feed'),
  ('Bom dia, flores! 🌷 A sua autoestima não depende de um número na balança. Você é muito mais do que isso.', 'marluce', 'feed'),
  ('Bom dia! 🍓 Doce de vez em quando, com consciência e sem culpa, faz parte de uma relação leve com a comida.', 'marluce', 'feed'),
  ('Bom dia, minhas lindas! ☀️ Respire fundo, estique o corpo e escolha um pensamento bom para começar o dia.', 'marluce', 'feed'),
  -- ================= FEED · Círcula =================
  ('Bom dia! 🌸 Hoje é um ótimo dia para cuidar de você. Passe no Círcula, marque suas tarefas e diga oi para as meninas.', 'circula', 'feed'),
  ('Bom dia! 💧 Já marcou o primeiro copo de água do dia no app? Pequenos registros, grandes hábitos.', 'circula', 'feed'),
  ('Bom dia! 🌼 Reflexão do dia: o que você pode fazer hoje que a sua versão de daqui a um ano vai agradecer?', 'circula', 'feed'),
  ('Bom dia! 💬 Os Círculos estão cheios de conversas boas. Entre em um tema que combina com você e participe.', 'circula', 'feed'),
  ('Bom dia! 🌿 Bem-estar é feito de pausas. Reserve cinco minutos hoje só para respirar com calma.', 'circula', 'feed'),
  ('Bom dia! ✨ Lembrete do Círcula: você não está sozinha. Esta comunidade existe para caminhar junto com você.', 'circula', 'feed'),
  ('Bom dia! 🗓️ Comece o dia olhando a sua agenda no app. Dia organizado é dia mais leve.', 'circula', 'feed'),
  ('Bom dia! 🌻 Já passou no seu Jardim? Cada tarefa cumprida faz a sua flor crescer um pouquinho.', 'circula', 'feed'),
  ('Bom dia! 🙏 Que tal começar o dia com três gratidões? O Diário da Gratidão está esperando por você.', 'circula', 'feed'),
  ('Bom dia! 💛 Compartilhe no Feed uma vitória pequena de ontem. Ela pode inspirar outra mulher hoje.', 'circula', 'feed'),
  ('Bom dia! 🌷 Disciplina não é rigidez: é carinho com o seu objetivo. Siga no seu ritmo.', 'circula', 'feed'),
  ('Bom dia! 🍽️ Procurando ideia para o almoço? As receitas do Círcula estão a um toque de distância.', 'circula', 'feed'),
  ('Bom dia! 🌱 Hábitos saudáveis nascem da repetição. Repita hoje o que te fez bem ontem.', 'circula', 'feed'),
  ('Bom dia! ☀️ Qualidade de vida também é rir com as amigas. Mande uma mensagem carinhosa para alguém hoje.', 'circula', 'feed'),
  ('Bom dia! 🎧 Uma música boa muda o humor do dia. A Playlist do Círcula tem opções para começar bem.', 'circula', 'feed'),
  ('Bom dia! 💐 Autoestima se cultiva: fale com você com a mesma gentileza que fala com quem você ama.', 'circula', 'feed'),
  ('Bom dia! 🧘‍♀️ Corpo em movimento, mente mais leve. Que tal um treino rápido em casa hoje?', 'circula', 'feed'),
  ('Bom dia! 🌸 A comunidade fica mais rica com a sua voz. Comente, curta e participe das conversas de hoje.', 'circula', 'feed'),
  ('Bom dia! 📚 Um capítulo por dia também é autocuidado. Veja as Dicas de leitura do Círcula.', 'circula', 'feed'),
  ('Bom dia! 🌿 Reflexão: o que você precisa soltar para seguir mais leve esta semana?', 'circula', 'feed'),
  ('Bom dia! 💧 Hidratação, sono e movimento: o trio que sustenta o seu bem-estar. Como estão os três hoje?', 'circula', 'feed'),
  ('Bom dia! 🌼 Pequenas conquistas merecem ser celebradas. O que você vai celebrar hoje?', 'circula', 'feed'),
  ('Bom dia! ✨ Um novo dia, uma nova chance de cuidar de você com carinho. Estamos juntas!', 'circula', 'feed'),
  -- ================= FEED · Fluir & Florescer =================
  ('Bom dia, comunidade! 🌸 No Fluir & Florescer, cada uma tem o seu tempo. Hoje, foque no próximo passo.', 'fluir', 'feed'),
  ('Bom dia! 🌷 Florescer é perceber o quanto você já cresceu. Olhe para trás com orgulho e siga em frente.', 'fluir', 'feed'),
  ('Bom dia, meninas do Fluir! 💧 Água por perto durante o dia todo: o seu corpo agradece.', 'fluir', 'feed'),
  ('Bom dia! 🥗 Que tal montar hoje um prato bem colorido e compartilhar aqui com a comunidade?', 'fluir', 'feed'),
  ('Bom dia, comunidade! 🌿 Emagrecimento saudável é cuidado, não castigo. Trate o seu corpo com respeito.', 'fluir', 'feed'),
  ('Bom dia! 💛 Fluir é seguir mesmo quando o dia não é perfeito. Você está fazendo o seu melhor.', 'fluir', 'feed'),
  ('Bom dia, meninas! 🚶‍♀️ Combine uma caminhada com uma amiga esta semana. Juntas é mais gostoso.', 'fluir', 'feed'),
  ('Bom dia! 🌼 Disciplina hoje, leveza amanhã. Cada escolha conta, e você não está sozinha.', 'fluir', 'feed'),
  ('Bom dia, comunidade! 🍎 Frutas no lanche da tarde: prático, gostoso e nutritivo.', 'fluir', 'feed'),
  ('Bom dia! 😴 Sono também é parte do processo. Cuide das suas noites para viver dias melhores.', 'fluir', 'feed'),
  ('Bom dia, meninas do Fluir! 💬 Qual foi a sua maior conquista desta semana? Conta pra gente!', 'fluir', 'feed'),
  ('Bom dia! 🌸 Autoestima é se olhar com carinho em todas as fases. Você merece esse olhar.', 'fluir', 'feed'),
  ('Bom dia, comunidade! 🫶 Apoiar a outra também nos fortalece. Deixe uma palavra boa num post hoje.', 'fluir', 'feed'),
  ('Bom dia! 🍵 Uma pausa para um chá e para você mesma. Bem-estar também é desacelerar.', 'fluir', 'feed'),
  ('Bom dia, meninas! 🌻 O progresso nem sempre aparece na balança: repare na disposição, no sono e no humor.', 'fluir', 'feed'),
  ('Bom dia! 🥕 Organize os lanches do dia logo cedo. A fome chega, e você já está preparada.', 'fluir', 'feed'),
  ('Bom dia, comunidade! 💪 Constância vence a pressa. Um dia de cada vez, sempre juntas.', 'fluir', 'feed'),
  ('Bom dia! 🌷 Reflexão do dia: qual hábito pequeno faria a maior diferença na sua semana?', 'fluir', 'feed'),
  ('Bom dia, meninas do Fluir! ☀️ Que hoje você se sinta leve, cuidada e cheia de energia.', 'fluir', 'feed'),
  ('Bom dia! 🌸 Cuidar da alimentação é cuidar do seu futuro. Hoje é um ótimo dia para isso.', 'fluir', 'feed'),
  -- ================= CÍRCULOS · Marluce =================
  ('Bom dia, meninas! O que tem no café da manhã de vocês hoje? Quero ver ideias! ☕', 'marluce', 'circulos'),
  ('E aí, meninas, já beberam água hoje? Bora encher a garrafinha! 💧', 'marluce', 'circulos'),
  ('Bom dia, Círculo! Qual é a meta pequena de vocês para hoje? Eu começo: mais verdura no almoço. 🥗', 'marluce', 'circulos'),
  ('Meninas, bom dia! Como vocês estão cuidando de si mesmas esta semana? 💛', 'marluce', 'circulos'),
  ('Bom dia! Alguém tem uma receita saudável e rápida para compartilhar? 🍳', 'marluce', 'circulos'),
  ('E aí, meninas, quem vai se movimentar hoje? Caminhada, dança, alongamento, vale tudo! 🚶‍♀️', 'marluce', 'circulos'),
  ('Bom dia, Círculo! Uma palavra para o seu humor de hoje. Eu digo: esperança. 🌸', 'marluce', 'circulos'),
  ('Meninas, bom dia! Qual fruta não pode faltar na casa de vocês? 🍎', 'marluce', 'circulos'),
  ('Bom dia! Como foi o sono de vocês? Dormir bem faz toda a diferença. 😴', 'marluce', 'circulos'),
  ('E aí, meninas, qual pequena vitória vocês tiveram ontem? Celebrem aqui! 🎉', 'marluce', 'circulos'),
  ('Bom dia, Círculo! Que tal um desafio hoje: um copo de água antes de cada refeição? 💧', 'marluce', 'circulos'),
  ('Meninas, bom dia! O que vocês fazem para se sentir bem quando o dia está corrido? 🌿', 'marluce', 'circulos'),
  ('Bom dia! Quem aqui já organizou as marmitas da semana? Conta como faz! 🍱', 'marluce', 'circulos'),
  ('E aí, meninas, qual é o lanche preferido de vocês para a tarde? 🥕', 'marluce', 'circulos'),
  ('Bom dia, Círculo! Hoje é dia de se olhar com carinho. O que você admira em você? 💐', 'marluce', 'circulos'),
  -- ================= CÍRCULOS · Círcula =================
  ('Bom dia, Círculo! Qual é o assunto de hoje por aqui? Puxem a conversa! 💬', 'circula', 'circulos'),
  ('E aí, meninas, o que vocês estão planejando para o fim de semana? 🌿', 'circula', 'circulos'),
  ('Bom dia! Indiquem algo bom que descobriram esta semana: um lugar, um livro, uma série. 📌', 'circula', 'circulos'),
  ('Meninas, bom dia! Qual música está tocando na cabeça de vocês hoje? 🎶', 'circula', 'circulos'),
  ('Bom dia, Círculo! Como está o coração de vocês hoje? Aqui é espaço de acolhimento. 💗', 'circula', 'circulos'),
  ('E aí, meninas, qual hábito novo vocês querem começar este mês? 🌱', 'circula', 'circulos'),
  ('Bom dia! Uma gratidão de hoje, uma só. Quem começa? 🙏', 'circula', 'circulos'),
  ('Meninas, bom dia! O que deixaria o dia de hoje mais leve? ☀️', 'circula', 'circulos'),
  ('Bom dia, Círculo! Contem uma coisa que aprenderam esta semana. 💡', 'circula', 'circulos'),
  ('E aí, meninas, quem topa um desafio de 7 dias sem refrigerante? Bora juntas! 🥤', 'circula', 'circulos'),
  ('Bom dia! Qual é o momento preferido do dia de vocês? 🌅', 'circula', 'circulos'),
  ('Meninas, bom dia! Uma dica de autocuidado que funciona para vocês? 🧖‍♀️', 'circula', 'circulos'),
  -- ================= CÍRCULOS · Fluir & Florescer =================
  ('Bom dia, meninas do Fluir! Como está a hidratação de vocês hoje? 💧', 'fluir', 'circulos'),
  ('E aí, meninas, qual escolha saudável vocês vão fazer hoje? Contem aqui! 🥗', 'fluir', 'circulos'),
  ('Bom dia, Círculo! O que mudou em vocês desde que começaram a se cuidar mais? 🌷', 'fluir', 'circulos'),
  ('Meninas, bom dia! Uma frase que motiva vocês nos dias difíceis? 💪', 'fluir', 'circulos'),
  ('Bom dia! Quem vai caminhar hoje? Vamos combinar um horário e contar depois! 🚶‍♀️', 'fluir', 'circulos'),
  ('E aí, meninas, qual verdura vocês aprenderam a gostar com o tempo? 🥦', 'fluir', 'circulos'),
  ('Bom dia, Círculo! Disciplina é um dia de cada vez. Como está o seu hoje? 🌱', 'fluir', 'circulos'),
  ('Meninas, bom dia! Mostrem o prato do almoço de hoje, bem colorido! 📸', 'fluir', 'circulos'),
  ('Bom dia! Como vocês lidam com a vontade de doce? Troca de experiências aqui! 🍫', 'fluir', 'circulos'),
  ('E aí, meninas, qual foi a melhor sensação desta semana? 💛', 'fluir', 'circulos'),
  ('Bom dia, Círculo! Autoestima também é se arrumar para você mesma. Quem vai se mimar hoje? 💄', 'fluir', 'circulos'),
  ('Meninas, bom dia! Florescer leva tempo. Qual pequena mudança vocês já perceberam? 🌻', 'fluir', 'circulos')
) as v(body, signer, place)
where not exists (select 1 from public.daily_morning_messages d where d.body = v.body);

-- ---------------------------------------------------------------- Feed (5h): uma voz por dia, mensagem sorteada
create or replace function public.post_bom_dia_marluce()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_voices  text[] := array['marluce', 'circula', 'fluir'];
  v_titles  text[] := array['Bom dia da Nutri Marluce', 'Bom dia do Círcula', 'Bom dia do Fluir & Florescer'];
  v_day     integer;
  v_signer  text;
  v_title   text;
  v_msg     record;
  v_count   integer := 0;
  k         integer;
  i         integer;
  c record;
begin
  v_day := (extract(epoch from (now() at time zone 'America/Sao_Paulo')::date)::bigint / 86400)::integer;
  for k in 0..2 loop
    i := ((v_day + k) % 3) + 1;
    if exists (select 1 from public.daily_morning_messages where active and place = 'feed' and signer = v_voices[i]) then
      v_signer := v_voices[i];
      v_title := v_titles[i];
      exit;
    end if;
  end loop;
  if v_signer is null then return 0; end if;

  for c in select id, owner_id from public.communities where owner_id is not null loop
    if exists (
      select 1 from public.posts
      where community_id = c.id and circle_id is null and author_id = c.owner_id and title like 'Bom dia%'
        and (created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
    ) then
      continue;
    end if;
    -- sorteio entre as que estão há mais tempo sem aparecer (sem repetir em intervalos curtos)
    select id, body into v_msg from (
      select id, body from public.daily_morning_messages
      where active and place = 'feed' and signer = v_signer
      order by last_used_at nulls first, id
      limit greatest(1, (select count(*) / 3 from public.daily_morning_messages where active and place = 'feed' and signer = v_signer)::int)
    ) pool order by random() limit 1;
    insert into public.posts (community_id, author_id, content, title, post_type)
    values (c.id, c.owner_id, v_msg.body, v_title, 'standard');
    update public.daily_morning_messages set last_used_at = now() where id = v_msg.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_bom_dia_marluce() from public, anon, authenticated;

-- ---------------------------------------------------------------- Círculos (4h): voz e mensagem sorteadas por Círculo
create or replace function public.post_circulos_marluce()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_voices  text[] := array['marluce', 'circula', 'fluir'];
  v_titles  text[] := array['Bom dia da Nutri Marluce', 'Bom dia do Círcula', 'Bom dia do Fluir & Florescer'];
  v_count   integer := 0;
  v_i       integer;
  v_msg     record;
  c record;
begin
  for c in
    select cc.id, cc.community_id, m.owner_id
    from public.community_circles cc join public.communities m on m.id = cc.community_id
    where m.owner_id is not null
  loop
    if exists (
      select 1 from public.posts
      where circle_id = c.id and author_id = c.owner_id and (title like 'Bom dia%')
        and (created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
    ) then
      continue;
    end if;
    v_msg := null;
    -- voz sorteada entre as que têm recados para os Círculos
    select x.i into v_i from (
      select i from unnest(array[1, 2, 3]) as i
      where exists (select 1 from public.daily_morning_messages where active and place = 'circulos' and signer = v_voices[i])
      order by random() limit 1
    ) x;
    if v_i is null then return v_count; end if;
    select id, body into v_msg from (
      select id, body from public.daily_morning_messages
      where active and place = 'circulos' and signer = v_voices[v_i]
      order by last_used_at nulls first, id
      limit greatest(1, (select count(*) / 3 from public.daily_morning_messages where active and place = 'circulos' and signer = v_voices[v_i])::int)
    ) pool order by random() limit 1;
    insert into public.posts (community_id, circle_id, author_id, content, title, post_type)
    values (c.community_id, c.id, c.owner_id, v_msg.body, v_titles[v_i], 'standard');
    update public.daily_morning_messages set last_used_at = now() where id = v_msg.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.post_circulos_marluce() from public, anon, authenticated;

commit;

-- Rollback: os textos podem ficar; para voltar às funções anteriores, reaplicar
-- 20261230140000_incentivo_5h_tres_vozes.sql e 20261231150000_circulos_4h_marluce.sql.
